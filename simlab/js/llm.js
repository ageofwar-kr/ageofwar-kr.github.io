// Gemini 자동 폴백 체인 + 호출 카운터(localStorage) — 키는 이 기기에만 저장되고 서버로 보내지 않는다
import { GEMINI_CHAIN } from './data.js';

const LS_KEY = 'simlab.geminiKey';
const LS_COUNT = 'simlab.llmCount';
const LS_ACTIVE = 'simlab.llmActive';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

const pad = n => String(n).padStart(2, '0');
/** 한국 시간 17:00 리셋 기준 '하루' 키 */
export function dayKeyKST(now = Date.now()) {
  return new Date(now - 8 * 3600 * 1000).toISOString().slice(0, 10);
}
/** 다음 17:00 KST(리셋 시각) 타임스탬프 */
export function nextResetKST(now = Date.now()) {
  const kst = new Date(now + 9 * 3600 * 1000);
  const r = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(), 17 - 9, 0, 0));
  if (r.getTime() <= now) r.setUTCDate(r.getUTCDate() + 1);
  return r.getTime();
}

function loadJSON(k, fb) { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } }
function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 공간 부족 시 무시 */ } }

export class LLM {
  constructor() {
    this.unsupported = new Set();      // 세션 내 404/미지원 모델 skip
    this.rateLimitUntil = {};          // 모델별 429 백오프
    this.keyInvalid = false;
    this.lastActive = null;            // 마지막 성공 모델
    this.lastResult = null;            // {ok, model, attempts, rule}
    this.busy = false;
    this.minInterval = 4.0;            // 초
    this.lastCallAt = 0;
    this.enabled = true;               // 모드가 rules면 false
    this._resetCountIfNeeded();
    const saved = loadJSON(LS_ACTIVE, null);
    if (saved) this.lastActive = saved;
  }

  get key() { return (localStorage.getItem(LS_KEY) || '').trim(); }
  setKey(k) {
    if (k) localStorage.setItem(LS_KEY, k.trim()); else localStorage.removeItem(LS_KEY);
    this.keyInvalid = false; this.unsupported.clear(); this.rateLimitUntil = {};
  }

  _resetCountIfNeeded() {
    const today = dayKeyKST();
    let c = loadJSON(LS_COUNT, null);
    if (!c || c.day !== today) {
      c = { day: today, counts: {} };
      for (const m of GEMINI_CHAIN) c.counts[m] = { ok: 0, fail: 0 };
      saveJSON(LS_COUNT, c);
    }
    for (const m of GEMINI_CHAIN) if (!c.counts[m]) c.counts[m] = { ok: 0, fail: 0 };
    this.counts = c;
    return c;
  }
  _bump(model, field) {
    const c = this._resetCountIfNeeded();
    c.counts[model][field]++;
    saveJSON(LS_COUNT, c);
  }

  /** 모델 1개 호출. 반환: {ok, status, text, reason} */
  async _callModel(model, prompt, opts = {}) {
    const key = this.key;
    const ctrl = new AbortController();
    const timeout = opts.timeoutMs || 12000;
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(`${API_BASE}${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: opts.temperature ?? 0.9, maxOutputTokens: opts.maxOutputTokens ?? 320 },
        }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        let body = '';
        try { body = await res.text(); } catch { /* noop */ }
        const status = res.status;
        const reason = status === 429 ? '한도 초과(429)' : status === 404 ? '미지원 모델(404)' :
          (status === 400 && /not found|not supported|unsupported/i.test(body)) ? '미지원 모델(400)' :
          status === 403 || status === 401 ? '키 오류(' + status + ')' : 'HTTP ' + status;
        this._bump(model, 'fail');
        return { ok: false, status, reason };
      }
      const data = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
      if (!text) { this._bump(model, 'fail'); return { ok: false, status: 200, reason: '빈 응답' }; }
      this._bump(model, 'ok');
      return { ok: true, status: 200, text };
    } catch (e) {
      clearTimeout(timer);
      this._bump(model, 'fail');
      return { ok: false, status: 0, reason: e.name === 'AbortError' ? '시간 초과' : '네트워크 오류' };
    }
  }

  /** 폴백 체인 자동 호출: 앞 모델부터 시도 → 실패 시 다음 → 전부 실패하면 rule:true */
  async call(prompt, opts = {}) {
    this._resetCountIfNeeded();
    const now = Date.now();
    if (!this.enabled) return { ok: false, rule: true, model: null, attempts: [], reason: 'mode-rules' };
    if (!this.key) return { ok: false, rule: true, model: null, attempts: [], reason: 'no-key' };
    if (this.keyInvalid) return { ok: false, rule: true, model: null, attempts: [], reason: 'bad-key' };
    if (this.busy) return { ok: false, rule: true, model: null, attempts: [], reason: 'busy' };
    if (!opts.force && now - this.lastCallAt < this.minInterval * 1000) {
      return { ok: false, rule: true, model: null, attempts: [], reason: 'cooldown' };
    }
    this.busy = true;
    const attempts = [];
    let out = null;
    try {
      for (const model of GEMINI_CHAIN) {
        if (this.unsupported.has(model)) { attempts.push({ model, status: 'skip', reason: '세션 내 미지원' }); continue; }
        if (this.rateLimitUntil[model] && this.rateLimitUntil[model] > Date.now()) {
          attempts.push({ model, status: 429, reason: '한도 초과 백오프' }); continue;
        }
        const r = await this._callModel(model, prompt, opts);
        attempts.push({ model, status: r.ok ? 200 : r.status, reason: r.reason || '' });
        if (r.ok) { out = { ok: true, text: r.text, model, attempts }; break; }
        if (r.status === 404 || (r.status === 400 && /미지원/.test(r.reason))) this.unsupported.add(model);
        else if (r.status === 429) this.rateLimitUntil[model] = Date.now() + 60 * 1000;
        else if (r.status === 401 || r.status === 403) { this.keyInvalid = true; break; }
      }
    } finally {
      this.busy = false;
      this.lastCallAt = Date.now();
    }
    if (!out) {
      out = { ok: false, rule: true, model: null, attempts, reason: this.keyInvalid ? 'bad-key' : 'all-failed' };
    } else {
      this.lastActive = out.model;
      try { localStorage.setItem(LS_ACTIVE, out.model); } catch { /* noop */ }
    }
    this.lastResult = out;
    return out;
  }

  /** 수동 연결 테스트: 5개 모델을 각각 1회 두드려 결과 반환 */
  async testConnection() {
    this._resetCountIfNeeded();
    const results = [];
    if (!this.key) return { ok: false, reason: 'no-key', results };
    this.busy = true;
    this.keyInvalid = false;
    try {
      for (const model of GEMINI_CHAIN) {
        const r = await this._callModel(model, '핑. "pong" 한 단어만 답하라.', { maxOutputTokens: 8, timeoutMs: 8000 });
        if (r.ok) this.unsupported.delete(model);
        else if (r.status === 404) this.unsupported.add(model);
        if (r.status === 401 || r.status === 403) this.keyInvalid = true;
        results.push({ model, ok: r.ok, status: r.ok ? 200 : r.status, reason: r.reason || '연결됨', text: r.ok ? r.text.slice(0, 20) : '' });
      }
    } finally { this.busy = false; this.lastCallAt = Date.now(); }
    const firstOk = results.find(r => r.ok);
    if (firstOk) { this.lastActive = firstOk.model; try { localStorage.setItem(LS_ACTIVE, firstOk.model); } catch { /* noop */ } }
    this.lastResult = { ok: !!firstOk, model: firstOk ? firstOk.model : null, attempts: results };
    return { ok: !!firstOk, model: firstOk ? firstOk.model : null, results };
  }

  getStatus() {
    const c = this._resetCountIfNeeded();
    const now = Date.now();
    const counts = {};
    for (const m of GEMINI_CHAIN) {
      counts[m] = { ...c.counts[m], unsupported: this.unsupported.has(m), rateLimited: !!(this.rateLimitUntil[m] > now) };
    }
    return {
      hasKey: !!this.key, keyInvalid: this.keyInvalid, active: this.lastActive,
      counts, dayKey: c.day, nextResetAt: nextResetKST(), busy: this.busy,
      enabled: this.enabled, lastResult: this.lastResult,
      total: GEMINI_CHAIN.reduce((s, m) => s + c.counts[m].ok + c.counts[m].fail, 0),
    };
  }

  /** JSON 추출 유틸 */
  static parseJSON(text) {
    if (!text) return null;
    let t = text.trim();
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1].trim();
    const s = t.indexOf('{'), a = t.indexOf('[');
    let start = -1;
    if (s >= 0 && (a < 0 || s < a)) start = s; else if (a >= 0) start = a;
    if (start < 0) return null;
    const last = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (last <= start) return null;
    try { return JSON.parse(t.slice(start, last + 1)); } catch { return null; }
  }
}
