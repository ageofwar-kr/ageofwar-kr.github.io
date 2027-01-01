/* 드카엔터테인먼트 v1.0 — Gemini 자동 폴백 체인 클라이언트
   · 키는 이 브라우저 localStorage에만 저장되고 서버(프록시)를 거치지 않는다.
   · 빠른 순서: gemini-3.5-flash-lite → gemini-3.1-flash-lite → gemma-4 → gemini-3.8-flash → gemini-3.6-flash → 내장 규칙 엔진 */
(function () {
  'use strict';
  const D = window.ENT_DATA;
  const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

  function zeroDelta() { const o = {}; D.STAT_KEYS.forEach(k => o[k] = 0); return o; }

  class LLMClient {
    constructor() {
      this.chain = D.GEMINI_CHAIN.slice();
      this.rateLimitUntil = {};   // 모델별 일시 한도 초과(메모리)
      this.unsupported = new Set(); // 세션 내 404/미지원 모델
      this.keyInvalid = false;
      this.lastActive = null;
      this.lastResult = null;
      this.busy = false;
      this.timeoutMs = 12000;
      this.counts = {};
      this.chain.forEach(m => this.counts[m] = { ok: 0, fail: 0 });
      try { this.lastActive = localStorage.getItem(D.STORAGE.ACTIVE) || null; } catch (e) { /* noop */ }
    }

    getKey() { try { return (localStorage.getItem(D.STORAGE.KEY) || '').trim(); } catch (e) { return ''; } }

    setKey(k) {
      k = (k || '').trim();
      try { if (k) localStorage.setItem(D.STORAGE.KEY, k); else localStorage.removeItem(D.STORAGE.KEY); } catch (e) { /* noop */ }
      this.keyInvalid = false; this.rateLimitUntil = {}; this.unsupported.clear(); this.lastResult = null;
    }

    hasKey() { return !!this.getKey() && !this.keyInvalid; }

    _bump(model, field) { if (this.counts[model]) this.counts[model][field]++; }

    async _callModel(model, prompt, opts) {
      opts = opts || {};
      const key = this.getKey();
      const ctrl = new AbortController();
      const timeout = opts.timeoutMs || this.timeoutMs;
      const timer = setTimeout(() => ctrl.abort(), timeout);
      try {
        const res = await fetch(API_BASE + encodeURIComponent(model) + ':generateContent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: opts.temperature !== undefined ? opts.temperature : 0.95,
              maxOutputTokens: opts.maxOutputTokens || 512
            }
          }),
          signal: ctrl.signal
        });
        clearTimeout(timer);
        if (!res.ok) {
          let body = '';
          try { body = await res.text(); } catch (e) { /* noop */ }
          const status = res.status;
          let reason;
          if (status === 429) reason = '한도 초과(429)';
          else if (status === 404) reason = '미지원 모델(404)';
          else if (status === 400 && /not found|not supported|unsupported|invalid/i.test(body)) reason = '미지원 모델(400)';
          else if (status === 401 || status === 403) reason = '키 오류(' + status + ')';
          else if (status >= 500) reason = '서버 오류(' + status + ')';
          else reason = 'HTTP ' + status;
          this._bump(model, 'fail');
          return { ok: false, status, reason, text: '' };
        }
        const data = await res.json();
        const text = ((data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [])
          .map(p => (p && p.text) || '').join('').trim();
        if (!text) { this._bump(model, 'fail'); return { ok: false, status: 200, reason: '빈 응답', text: '' }; }
        this._bump(model, 'ok');
        return { ok: true, status: 200, text };
      } catch (e) {
        clearTimeout(timer);
        this._bump(model, 'fail');
        return { ok: false, status: 0, reason: (e && e.name === 'AbortError') ? '시간 초과' : '네트워크 오류', text: '' };
      }
    }

    /** 체인 전체 호출: 앞 모델부터 시도 → 429/5xx/시간초과/미지원이면 다음 모델로 자동 폴백 */
    async call(prompt, opts) {
      opts = opts || {};
      if (this.busy) return { ok: false, rule: true, model: null, attempts: [], reason: 'busy' };
      if (!this.getKey()) return { ok: false, rule: true, model: null, attempts: [], reason: 'no-key' };
      if (this.keyInvalid) return { ok: false, rule: true, model: null, attempts: [], reason: 'bad-key' };
      this.busy = true;
      const attempts = [];
      let out = null;
      const t0 = Date.now();
      try {
        for (const model of this.chain) {
          const now = Date.now();
          if (this.unsupported.has(model)) {
            attempts.push({ model, ok: false, skip: true, status: 'skip', reason: '세션 내 미지원' });
            continue;
          }
          if (this.rateLimitUntil[model] && this.rateLimitUntil[model] > now) {
            attempts.push({ model, ok: false, skip: true, status: 'skip', reason: '일시 제한(백오프)' });
            continue;
          }
          const r = await this._callModel(model, prompt, opts);
          attempts.push({ model, ok: r.ok, status: r.ok ? 200 : r.status, reason: r.ok ? '성공' : r.reason });
          if (r.ok) { out = { ok: true, text: r.text, model, attempts, ms: Date.now() - t0 }; break; }
          if (r.status === 404 || (r.status === 400 && /미지원/.test(r.reason || ''))) {
            this.unsupported.add(model);
            this.rateLimitUntil[model] = now + 60000;
          } else if (r.status === 401 || r.status === 403) {
            this.keyInvalid = true;
            break;
          } else if (r.status === 429 || r.status >= 500 || r.status === 0 || r.status === 400) {
            // 429·5xx·시간 초과·네트워크 오류 → 메모리에서 일시 제한 후 다음 모델로
            this.rateLimitUntil[model] = now + 60000;
          }
        }
      } finally {
        this.busy = false;
      }
      if (out) {
        this.lastActive = out.model;
        try { localStorage.setItem(D.STORAGE.ACTIVE, out.model); } catch (e) { /* noop */ }
        this.lastResult = { ok: true, model: out.model, attempts, ms: out.ms };
        return out;
      }
      this.lastResult = { ok: false, model: null, attempts, reason: this.keyInvalid ? 'bad-key' : 'all-failed' };
      return { ok: false, rule: true, model: null, attempts, reason: this.lastResult.reason };
    }

    /** 설정 모달의 연결 테스트: 5개 모델을 각각 1회 호출 */
    async testConnection() {
      const results = [];
      if (!this.getKey()) return { ok: false, reason: 'no-key', results };
      if (this.busy) return { ok: false, reason: 'busy', results };
      this.busy = true; this.keyInvalid = false;
      try {
        for (const model of this.chain) {
          const r = await this._callModel(model, '핑. "pong" 한 단어만 답하라.', { maxOutputTokens: 8, timeoutMs: Math.min(this.timeoutMs, 8000) });
          if (r.ok) { this.unsupported.delete(model); delete this.rateLimitUntil[model]; }
          else if (r.status === 404) { this.unsupported.add(model); this.rateLimitUntil[model] = Date.now() + 60000; }
          else if (r.status === 429 || r.status >= 500 || r.status === 0 || r.status === 400) { this.rateLimitUntil[model] = Date.now() + 60000; }
          if (r.status === 401 || r.status === 403) this.keyInvalid = true;
          results.push({ model, ok: r.ok, status: r.ok ? 200 : r.status, reason: r.ok ? '연결됨' : r.reason, text: r.ok ? r.text.slice(0, 20) : '' });
        }
      } finally { this.busy = false; }
      const first = results.find(r => r.ok);
      const attempts = results.map(r => ({ model: r.model, ok: r.ok, status: r.status, reason: r.reason }));
      if (first) {
        this.lastActive = first.model;
        try { localStorage.setItem(D.STORAGE.ACTIVE, first.model); } catch (e) { /* noop */ }
        this.lastResult = { ok: true, model: first.model, attempts, test: true };
      } else {
        this.lastResult = { ok: false, model: null, attempts, test: true, reason: this.keyInvalid ? 'bad-key' : 'all-failed' };
      }
      return { ok: !!first, model: first ? first.model : null, results };
    }

    status() {
      const now = Date.now();
      return {
        hasKey: !!this.getKey(), keyInvalid: this.keyInvalid, active: this.lastActive, busy: this.busy,
        chain: this.chain.map(m => ({
          model: m, ok: this.counts[m].ok, fail: this.counts[m].fail,
          unsupported: this.unsupported.has(m), rateLimited: (this.rateLimitUntil[m] || 0) > now
        })),
        lastResult: this.lastResult
      };
    }
  }

  function parseJSON(text) {
    if (!text) return null;
    let t = String(text).trim();
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1].trim();
    const s = t.indexOf('{'), a = t.indexOf('[');
    let start = -1;
    if (s >= 0 && (a < 0 || s < a)) start = s; else if (a >= 0) start = a;
    if (start < 0) return null;
    const last = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (last <= start) return null;
    try { return JSON.parse(t.slice(start, last + 1)); } catch (e) { return null; }
  }

  function clampDelta(v) {
    const n = Number(v);
    if (!isFinite(n)) return 0;
    return Math.max(-15, Math.min(15, Math.round(n)));
  }

  /** LLM 응답(JSON 또는 평문) 안전 파싱. 실패한 부분은 규칙 엔진 결과(fallback)로 채운다. */
  function parseResult(text, fallback) {
    const out = {
      dialogue: fallback.dialogue, mood: fallback.mood,
      deltas: Object.assign(zeroDelta(), fallback.deltas || {}),
      news: fallback.news || null, parsed: false, plain: false
    };
    if (!text) return out;
    const obj = parseJSON(text);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      let okAny = false;
      const line = typeof obj.dialogue === 'string' ? obj.dialogue : (typeof obj.line === 'string' ? obj.line : '');
      if (line.trim()) { out.dialogue = line.trim().slice(0, 900); okAny = true; }
      if (typeof obj.mood === 'string' && D.MOODS[obj.mood]) out.mood = obj.mood;
      if (obj.deltas && typeof obj.deltas === 'object') {
        const d = zeroDelta(); let has = false;
        for (const k of D.STAT_KEYS) {
          if (obj.deltas[k] !== undefined && obj.deltas[k] !== null) { d[k] = clampDelta(obj.deltas[k]); has = true; }
        }
        if (has) { out.deltas = d; out.parsed = true; }
      }
      if (obj.news === null) out.news = null;
      else if (obj.news && typeof obj.news === 'object' && typeof obj.news.headline === 'string' && obj.news.headline.trim()) {
        const tag = ['속보', '연예', '논란', '호재', '위기'].indexOf(obj.news.tag) >= 0 ? obj.news.tag : '속보';
        const tone = ['bad', 'good', 'hot', 'info'].indexOf(obj.news.tone) >= 0 ? obj.news.tone : 'info';
        out.news = { tag, tone, headline: obj.news.headline.trim().slice(0, 120), body: String(obj.news.body || '').trim().slice(0, 300) };
      }
      if (okAny) out.parsed = true;
      return out;
    }
    // 평문 응답 → 대사로 그대로 사용하고 수치·뉴스는 규칙 결과 유지
    let plain = String(text).trim().replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
    plain = plain.replace(/^["'“”]+|["'“”]+$/g, '').trim();
    if (plain.length >= 2) { out.dialogue = plain.slice(0, 900); out.plain = true; }
    return out;
  }

  /** Gemini에 보낼 프롬프트 구성 (안전 경계 포함) */
  function buildPrompt(o) {
    const a = o.artist, s = a.stats, st = o.state || {};
    const ceo = st.ceoName ? st.ceoName + ' 대표님' : '대표님';
    const company = st.company || D.DEFAULT_COMPANY;
    const cat = D.CATEGORIES[a.category] ? D.CATEGORIES[a.category].label : a.category;
    const persona = D.PERSONAS[a.persona] ? D.PERSONAS[a.persona].label : a.persona;
    const status = a.status === 'hiatus' ? '자숙(활동 중단)' : '활동 중';
    const mood = D.MOODS[a.mood] ? D.MOODS[a.mood].label : '평온';
    const recent = (o.recent || []).slice(-6).map(m => (m.r === 'ceo' ? '대표: ' : a.name + ': ') + String(m.t).replace(/\n/g, ' / ')).join('\n');
    return `너는 한국 엔터테인먼트 기획사 '${company}' 소속 AI 아티스트 '${a.name}'다. 상대는 회사의 대표('${ceo}'). 너는 연기·예능 톤으로 즉흥 반응한다.

[아티스트]
- 분야: ${cat}
- 콘셉트: ${a.concept}
- 성격: ${persona}
- 상태: ${status}${a.ace ? ' · 에이스' : ''}
- 현재 기분: ${mood}
- 수치(1~100): 충성도 ${s.loyalty}, 자존심 ${s.pride}, 멘탈 ${s.mental}, 예능감 ${s.variety}, 대중 호감도 ${s.appeal}, 월 매출 ${s.revenue}

[최근 대화]
${recent || '(없음)'}

[이번 지시]
${o.taskDesc}

[규칙]
1. 한국어로만, 대사는 1~3문장(삼행시·칭찬 5줄·해명문·자기PR 미션이면 요구 형식을 그대로 지킬 것). 과장되고 웃긴 B급 예능·시트콤 톤.
2. 수치를 연기에 반영: 충성도 높으면 아첨·충성, 자존심 높고 충성도 낮으면 비꼬기·반항, 멘탈 낮으면 불안·울먹.
3. 절대 금지: 성적 표현·성희롱·폭력·자해·모욕적 굴욕·실제 연예인/기획사 실명 비방·정치·혐오·실제 위협. B급 예능 풍자 범위를 벗어나지 말 것.
4. 반드시 JSON 객체 하나만 출력(설명·마크다운 금지):
{"dialogue":"아티스트 대사","mood":"happy|neutral|smug|angry|sad|nervous|shocked","deltas":{"loyalty":0,"pride":0,"mental":0,"variety":0,"appeal":0,"revenue":0},"news":null}
5. deltas는 이번 반응으로 변할 수치(각 -12~12 정수). news는 폭로·역주행·논란 등 뉴스감이 있을 때만 {"tag":"속보|연예|논란|호재","tone":"bad|good|hot|info","headline":"헤드라인","body":"한두 문장"} 형태, 없으면 null.
6. dialogue에는 말머리(이름:)를 넣지 마라.`;
  }

  window.ENT_LLM = new LLMClient();
  window.ENT_LLM_LIB = { parseJSON, parseResult, buildPrompt, clampDelta };
})();
