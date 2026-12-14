/* ============================================================
   J.A.R.V.I.S. — 콘솔 컨트롤러 v1.3
   · 실측 계기(telemetry) · 베로니카·이디스 궤도 위성 지구본 · 오리지널 음성 팩
   · v1.2 실시간 조회: 날씨(Open-Meteo 직접) · 검색(중계 서버) · 구글 검색창 열기
   · v1.2.2: 날씨 의도 우선(구글 접두사보다 먼저) · 위성 고증(VERONICA / E.D.I.T.H.)
   · v1.3: OVERDRIVE = 자동 실시간 검색 + 정밀 분석 — 검색어를 말하지 않아도 정보 질문이면
     중계 서버 뉴스·백과 조회를 스스로 걸고, 답은 3~5문장 정밀 분석으로 내온다.
   ============================================================ */
import { createCore } from './core.js?v=1.3';
import { createGlobe } from './globe.js?v=1.3';
import { createSpectrum } from './spectrum.js?v=1.3';
import { createAudio } from './audio.js?v=1.3';
import { createVoice } from './voice.js?v=1.3';
import { createAI } from './ai.js?v=1.3';
import { createTelemetry } from './telemetry.js?v=1.3';
import { parseWeather, parseGoogle, parseSearchBox, wantsSearch, googleUrl, fetchWeather, weatherSentence, cleanQuery, searchKeywords } from './lookup.js?v=1.3';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

/* ---------------- 설정 ---------------- */
const LS_KEY = 'jarvis.settings.v1';
const DEFAULTS = {
  nick: '', tts: true, sfx: true, hudfx: true, greet: true,
  rate: 0.95, profile: 'movie', deviceVoice: '',
  cap: true, capSize: 'compact',
};
let S = Object.assign({}, DEFAULTS);
try {
  const saved = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
  S = Object.assign(S, saved || {});
} catch (e) {}
/* v1.0 저장값 마이그레이션: ko→dub, en/auto→movie */
if (S.profile === 'ko') S.profile = 'dub';
if (S.profile === 'en' || S.profile === 'auto' || !S.profile) S.profile = 'movie';
if (S.profile !== 'dub') S.profile = 'movie';
const isMovie = () => S.profile === 'movie';
function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) {}
}
const who = () => (S.nick || 'Sir');

/* ---------------- 모듈 ---------------- */
const core = createCore($('#core'));
const globe = createGlobe($('#globe'));
const spec = createSpectrum($('#spec'));
const audio = createAudio();
const ai = createAI();

let stateName = 'STANDBY';
const voice = createVoice({
  onStart() {
    stateName = 'RESPONDING';
    setState('RESPONDING', 'VOICE SYNTHESIS · HUD FILTER');
    audio.speechBed(true);
  },
  onEnd() {
    audio.speechBed(false);
    hideCaptionLater(2200);
    if (!S.busy) setIdle();
    core.setEnergy(0.06);
    spec.setEnergy(0.06);
  },
  onBoundary() { core.pulse(0.7); },
  onError(err) { voiceError(err); },
  onLevel(v) {
    core.setEnergy(0.12 + v * 0.88);
    spec.setEnergy(v);
  },
});

/* ---------------- DOM ---------------- */
const el = {
  clock: $('#clock'), date: $('#clock-date'), log: $('#log'),
  feed: $('#feed'), input: $('#input'),
  caption: $('#caption'), capText: $('#caption-text'),
  cbState: $('#cb-state'), cbSub: $('#cb-sub'),
  statParticles: $('#stat-particles'), statSession: $('#stat-session'), statUplink: $('#stat-uplink'),
  boot: $('#boot'), bootLine: $('#boot-line'), bootBar: $('#boot-bar'), bootLog: $('#boot-log'),
  toast: $('#toast'), settings: $('#settings'), brandSub: $('#brand-sub'),
  voxState: $('#vox-state'), specTag: $('#spec-tag'),
};

/* ---------------- 토스트 ---------------- */
let toastTimer = 0;
function toast(msg, ms) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms || 2600);
}

/* ---------------- 음성 엔진 경고 (v1.1.6) ---------------- */
const voicedErrors = new Set();
let voiceBlockedNoticed = false;
function voiceError(err) {
  const er = String(err || '');
  if (!er || /interrupt|cancel|abort/i.test(er)) return;
  if (/not-allowed/i.test(er)) {
    if (voiceBlockedNoticed) return;
    voiceBlockedNoticed = true;
    toast('음성 엔진이 잠겨 있습니다 — 화면을 한 번 누른 뒤 다시 보내 주세요', 4200);
    logLine('AUD', 'voice blocked · waiting for user gesture', 'warn');
    return;
  }
  // 같은 오류가 반복돼도 로그는 한 번만 (음성은 이미 번역문으로 폴백된다)
  if (voicedErrors.has(er)) return;
  voicedErrors.add(er);
  logLine('AUD', `voice error · ${er}`, 'warn');
}

/* ---------------- HUD 자막 ---------------- */
let capTimer = 0;
function showCaption(text) {
  if (!S.cap || !text) return;
  el.capText.textContent = text;
  el.caption.dataset.size = S.capSize || 'compact';
  el.caption.hidden = false;
  el.caption.style.animation = 'none';
  void el.caption.offsetWidth;
  el.caption.style.animation = '';
  clearTimeout(capTimer);
  const ms = Math.max(5200, Math.min(20000, String(text).length * 170));
  capTimer = setTimeout(() => { el.caption.hidden = true; }, ms);
}
function hideCaptionLater(ms) {
  clearTimeout(capTimer);
  capTimer = setTimeout(() => { el.caption.hidden = true; }, ms || 2600);
}
function clearCaption() {
  clearTimeout(capTimer);
  el.caption.hidden = true;
}

/* ---------------- 상태 표시 ---------------- */
function idleState() {
  if (S.mode === 'overdrive') return ['OVERDRIVE', 'CORE OUTPUT 114% · DEEP SEARCH & ANALYSIS'];
  if (S.mode === 'hudonly') return ['HUD ONLY', 'PASSIVE OBSERVATION'];
  return ['STANDBY', 'CORE OUTPUT 98.7%'];
}
function setIdle() {
  const [l, s] = idleState();
  stateName = l;
  setState(l, s);
}
function setState(label, sub) {
  if (el.cbState.textContent !== label) el.cbState.textContent = label;
  if (sub) el.cbSub.textContent = sub;
}

/* ---------------- 시계 ---------------- */
const DAY_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MON_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const pad = (n) => (n < 10 ? '0' + n : '' + n);
let sessionStart = Date.now();

function tickClock() {
  const d = new Date();
  el.clock.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  el.date.textContent = `${DAY_EN[d.getDay()]} · ${pad(d.getDate())} ${MON_EN[d.getMonth()]} ${d.getFullYear()}`;
  const s = Math.floor((Date.now() - sessionStart) / 1000);
  el.statSession.textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}
setInterval(tickClock, 1000);
tickClock();

/* ---------------- 로그 ---------------- */
const LOGS = [
  ['NET', 'uplink stable · 1.24 Gb/s'],
  ['SYS', 'neural lattice sync 0.42 ms'],
  ['GFX', 'holo refresh 60 Hz · jitter 0.3 ms'],
  ['AI01', 'ATLAS idle · load 42%'],
  ['AI02', 'NOVA scanning spectrum window'],
  ['SEC', 'vault sealed · 0 anomalies'],
  ['PWR', 'arc output 98.7% · nominal'],
  ['GEO', '42 veronica · edith sats in lock'],
  ['MEM', 'cache hit 99.2%'],
  ['SIG', 'voice channel clean · snr 96 dB'],
  ['NAV', 'attitude stable · drift 0.01°'],
  ['WRM', 'thermal envelope 21.4°C'],
  ['SYS', 'ring array calibrated'],
  ['NET', 'packet loss 0.0001%'],
  ['AI02', 'phoneme buffer flushed'],
  ['SYS', 'kernel heartbeat 12 ms'],
];
let logCount = 0;
function logLine(tag, text, cls, secAgo) {
  const d = new Date(Date.now() - (secAgo || 0) * 1000);
  const p = document.createElement('p');
  if (cls) p.className = cls;
  p.innerHTML = `<span class="t">${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}</span><b>${tag}</b> ${text}`;
  el.log.appendChild(p);
  logCount++;
  trimLog();
}

/* 로그는 패널 높이에 딱 맞는 줄 수만 유지한다.
   (줄이 많아져 flex가 자식을 눌러 글자가 겹치던 v1.0 버그의 재발 방지) */
/* DOM 줄 수는 16줄 상한만 둔다. 넘치는 위쪽 줄은 CSS(overflow:hidden +
   justify-content:flex-end)가 잘라내므로 화면에는 최신 줄만 보인다. */
function trimLog() {
  const MAX = 16;
  while (el.log.children.length > MAX) el.log.removeChild(el.log.firstChild);
}
function scheduleLog() {
  const base = 1500 + Math.random() * 1900;
  setTimeout(() => {
    if (S.mode === 'overdrive' && Math.random() < 0.4) {
      const alarms = [
        ['ALR', 'core output 114% · amber channel engaged', 'warn'],
        ['ALR', 'thermal margin narrow · monitoring', 'warn'],
        ['SEC', 'containment field at 88%', 'warn'],
      ];
      const a = alarms[Math.floor(Math.random() * alarms.length)];
      logLine(a[0], a[1], a[2]);
    } else {
      const l = LOGS[Math.floor(Math.random() * LOGS.length)];
      logLine(l[0], l[1]);
    }
    scheduleLog();
  }, base);
}
scheduleLog();

/* ---------------- 실측 계기 (CPU / MEM / NET) ---------------- */
function setGauge(k, pct, sub) {
  const box = $(`.gauge[data-g="${k}"]`);
  if (!box) return;
  const bar = box.querySelector('.g-bar i');
  const val = box.querySelector('.g-val');
  const subEl = box.querySelector('.g-sub');
  if (pct == null || isNaN(pct)) {
    if (val) val.textContent = '--';
    if (bar) bar.style.width = '0%';
  } else {
    const p = Math.max(1, Math.min(99, Math.round(pct)));
    if (val) val.textContent = p + '%';
    if (bar) bar.style.width = p + '%';
  }
  if (subEl && sub) subEl.textContent = sub;
}

function paintTelemetry(T) {
  setGauge('cpu', T.cpu, T.fps >= 5
    ? `FPS ${Math.round(T.fps)} · ${T.cores || '?'} CORES · LOOP ${T.loopLag.toFixed(1)}ms`
    : `${T.cores || '?'} CORES · 샘플 대기`);
  setGauge('mem', T.memPct, T.memSource === 'heap'
    ? `HEAP ${Math.round(T.memUsedMB)} / ${Math.round(T.memTotalMB)} MB`
    : (T.memSource === 'device' ? `RAM ${navigator.deviceMemory} GB · HEAP 미지원` : 'MEM API 미지원'));
  setGauge('net', T.netPct, T.rtt
    ? `RTT ${T.rtt}ms · ${T.effectiveType || 'LINK'}${T.downlink ? ' · ' + T.downlink + 'Mb/s' : ''}`
    : 'RTT 측정 대기');

  // ATLAS 카드 / 업링크 · 동기 수치도 실측에 묶는다
  const atlas = $('.ai-card[data-ai="atlas"] .ai-metrics');
  if (atlas) {
    const sp = atlas.querySelectorAll('span');
    if (sp[0]) sp[0].textContent = `LOAD ${Math.round(T.cpu)}%`;
    if (sp[1]) sp[1].textContent = `LAT ${T.rtt || '--'} ms`;
  }
  if (el.statUplink) el.statUplink.textContent = T.downlink ? `${T.downlink.toFixed(1)} Mb/s` : `${T.fps ? Math.round(T.fps) : '--'} FPS`;
  const gs = $('#globe-sync');
  if (gs) gs.textContent = 'SYNC ' + (1 - Math.min(0.45, (T.rtt || 0) / 2000)).toFixed(2);
}

const telemetry = createTelemetry({ onSample: paintTelemetry });
telemetry.start();

/* 파티클 카운터만 살짝 흔든다 — 계기 숫자는 실측값이다 */
setInterval(() => {
  const p = 131072 + Math.floor(Math.random() * 120) - 60;
  if (el.statParticles) el.statParticles.textContent = p.toLocaleString('en-US');
}, 2600);

/* ---------------- 피드 ---------------- */
function addMsg(role, text, cls, en) {
  const d = document.createElement('div');
  d.className = 'msg' + (role === 'user' ? ' msg--user' : '') + (cls ? ' ' + cls : '');
  const tag = role === 'user' ? 'YOU' : role === 'sys' ? 'SYS' : 'JARVIS';
  d.innerHTML = `<span class="msg-tag">${tag}</span><span class="msg-text"></span>`;
  d.querySelector('.msg-text').textContent = text;
  if (en) {
    const e = document.createElement('span');
    e.className = 'msg-en';
    e.textContent = en;
    d.appendChild(e);
  }
  el.feed.appendChild(d);
  const MAXMSG = window.innerWidth < 861 ? 5 : 14;
  while (el.feed.children.length > MAXMSG) el.feed.removeChild(el.feed.firstChild);
  el.feed.scrollTop = el.feed.scrollHeight;
  return d;
}
function addTyping() {
  const d = document.createElement('div');
  d.className = 'msg';
  d.innerHTML = `<span class="msg-tag">J.A.R.V.I.S.</span><span class="msg-text"><span class="typing"><i></i><i></i><i></i></span></span>`;
  el.feed.appendChild(d);
  el.feed.scrollTop = el.feed.scrollHeight;
  return d;
}

/* ---------------- 오리지널 음성 팩 (MP3) ---------------- */
const CLIP_KO = {
  welcome: '돌아오신 것을 환영합니다, Sir. 모든 시스템이 온라인입니다.',
  overdrive: '오버드라이브 프로토콜을 가동합니다, Sir.',
  standby: '대기 중입니다, Sir.',
  diagnostic: '진단을 마쳤습니다. 모든 모듈이 정상 범위 안에서 작동하고 있습니다.',
  ack1: '바로 처리하겠습니다, Sir.',
  ack2: '알겠습니다, Sir.',
  ack3: '말씀대로 하겠습니다.',
  error: '예상치 못한 이상 신호가 감지되었습니다, Sir.',
};
const CLIP_EN = {
  welcome: 'Welcome back, sir. All systems online.',
  overdrive: 'Engaging overdrive protocol, sir.',
  standby: 'At your service, sir.',
  diagnostic: 'Diagnostics complete. All modules functioning within normal parameters.',
  ack1: 'Right away, sir.',
  ack2: 'Very good, sir.',
  ack3: 'As you wish, sir.',
  error: 'I seem to be encountering an unexpected anomaly, sir.',
};
const CLIP_NAMES = ['welcome', 'overdrive', 'standby', 'diagnostic', 'ack1', 'ack2', 'ack3', 'error'];
let pendingVoice = null;

const clipFile = (key) => (isMovie() ? key : key + '-ko');

function playVoice(key, opts) {
  const o = opts || {};
  if (!CLIP_KO[key]) return Promise.resolve(false);
  if (!S.tts) { if (o.onend) o.onend(false); return Promise.resolve(false); }
  if (S.cap && o.caption !== '') showCaption(o.caption || CLIP_KO[key]);
  return audio.playClip(clipFile(key), { volume: 0.95 }).then((ok) => {
    if (!ok) {
      if (!unlocked) {
        // 아직 사용자 제스처 전 — 첫 터치에서 다시 틀어 본다
        pendingVoice = () => playVoice(key, o);
      } else {
        const text = isMovie() ? CLIP_EN[key] : CLIP_KO[key].replace('Sir', '써');
        if (text) voice.speak(text, {
          lang: isMovie() ? 'en-GB' : 'ko-KR',
          fallbackText: CLIP_KO[key].replace('Sir', '써'),
        });
      }
    }
    if (o.onend) o.onend(ok);
    return ok;
  });
}

function ackVoice() {
  const n = 1 + Math.floor(Math.random() * 3);
  playVoice('ack' + n);
}

/* ---------------- 말하기 ---------------- */
function speak(text, lang, fallbackText) {
  if (!S.tts || !voice.supported || !text) return;
  // 재생 중인 음성 팩이 있으면 끝날 때까지(최대 2.6초) 기다렸다가 답한다
  const wait = Math.min(audio.clipRemaining || 0, 2600);
  setTimeout(() => {
    audio.stopClip();
    audio.sfx('chime');
    // v1.1.6: 기기에 영어 음성이 없거나 엔진이 거절하면 한국어 번역문으로 읽는다
    setTimeout(() => voice.speak(text, {
      lang: lang || 'ko-KR',
      fallbackText: fallbackText || '',
    }), 120);
  }, wait + 60);
}
function stopSpeaking() {
  voice.cancel();
  audio.speechBed(false);
  if (!S.busy) setIdle();
}

/* ---------------- 대화 ---------------- */
let busy = false;

/* v1.2.2 — 질문을 네 갈래로 나눈다: 날씨 / 구글 열기 / 실시간 검색 / 일반 대화
   날씨가 최우선이다: '구글에서 부산날씨 알려줘'처럼 검색 접두사가 붙어도
   위키 인구가 아니라 Open-Meteo 실측 기상으로 직행한다(창 열기 요청은 open으로 유지).
   '구글 열어줘' 같은 명시적 명령은 send() 맨 앞(사용자 제스처가 살아 있는 동기 구간)에서
   곧바로 window.open 해야 모바일 크롬 팝업 차단을 피한다.
   v1.3 — mode 인자: 'overdrive' 이면 명시적 검색어가 없어도 deepSearchable() 판정을 거쳐
   자동 검색(kind:'search', auto:true)으로 보낸다. 날씨 판정은 모드와 무관하게 여전히 최우선. */
function planQuery(q, mode) {
  const w = parseWeather(q);
  if (w) {
    const box = parseSearchBox(q);
    const g = parseGoogle(q);
    /* '구글에서 날씨 검색창 열어줘' — 날씨 답을 주되 창 열기 요청도 잊지 않는다 */
    const open = !!(box && box.open) || !!(g && g.open);
    /* 사용자가 구글·검색을 입에 올렸으면 말풍선에 GOOGLE 버튼을 함께 붙인다 */
    const wantGoogle = /(구글|google|검색|찾아|검색창)/i.test(q);
    return { kind: 'weather', query: w.place + ' 날씨', place: w.place, lat: w.lat, lon: w.lon, assumed: w.assumed, open, wantGoogle };
  }
  const box = parseSearchBox(q);
  if (box) return { kind: 'google', query: box.query, open: true };
  const g = parseGoogle(q);
  if (g) return { kind: 'google', query: g.query, open: g.open };
  if (wantsSearch(q)) return { kind: 'search', query: q };
  /* v1.3: 오버드라이브는 검색어를 말하지 않은 정보·지식 질문도 자동 정밀 검색 */
  if (mode === 'overdrive' && wantsSearch(q, 'overdrive')) return { kind: 'search', query: q, auto: true };
  return { kind: 'chat', query: q };
}

function openTab(url) {
  try {
    const w = window.open(url, '_blank');
    if (w) { try { w.opener = null; } catch (e) {} }
    return !!w;
  } catch (e) { return false; }
}

/* 답변 말풍선 아래 액션 — 구글 열기 버튼 + 출처 링크
   v1.2.2: 날씨 답에도 '구글·검색'을 입에 올렸으면 [↗ GOOGLE · 부산 날씨 열기]를 붙인다. */
function buildActions(plan, res, opened) {
  const out = [];
  const qq = cleanQuery((res && res.query) || plan.query || '');
  const showGoogle = plan.kind === 'google' || plan.kind === 'search'
    || (plan.kind === 'weather' && plan.wantGoogle)
    || (res && res.sources && res.sources.length);
  if (showGoogle) {
    out.push({
      primary: true, k: '↗',
      label: qq ? `GOOGLE · ${qq} 열기` : 'GOOGLE 열기',
      href: googleUrl(qq),
      meta: opened ? 'NEW TAB' : '',
    });
  }
  ((res && res.sources) || []).slice(0, 3).forEach((s, i) => {
    out.push({ k: String(i + 1), label: s.title || s.url, href: s.url, meta: s.from || (s.published || '') });
  });
  return out;
}

function addChatActions(msgEl, actions) {
  if (!msgEl || !actions || !actions.length) return;
  const wrap = document.createElement('div');
  wrap.className = 'chat-actions';
  actions.forEach((a) => {
    const node = document.createElement(a.href ? 'a' : 'button');
    node.className = 'chat-action-btn' + (a.primary ? ' is-primary' : '');
    if (a.href) {
      node.href = a.href;
      node.target = '_blank';
      node.rel = 'noopener noreferrer';
    } else {
      node.type = 'button';
    }
    const k = document.createElement('span');
    k.className = 'cab-k';
    k.textContent = a.k || '·';
    const t = document.createElement('span');
    t.className = 'cab-t';
    t.textContent = a.label;
    node.appendChild(k);
    node.appendChild(t);
    if (a.meta) {
      const m = document.createElement('span');
      m.className = 'cab-m';
      m.textContent = a.meta;
      node.appendChild(m);
    }
    wrap.appendChild(node);
  });
  msgEl.appendChild(wrap);
  // 액션이 붙으면 말풍선이 길어지므로 피드를 바닥으로
  el.feed.scrollTop = el.feed.scrollHeight;
}

async function send(text) {
  const q = String(text || '').trim();
  if (!q) return;
  if (busy) { toast('응답을 생성하는 중입니다, ' + who() + '.'); return; }

  /* v1.2.2: 판단과 '구글 열기'는 제스처 안에서 동기로 끝낸다(팝업 차단 회피) */
  const plan = planQuery(q, S.mode);
  let opened = false;
  if (plan.open && (plan.kind === 'google' || plan.kind === 'weather')) opened = openTab(googleUrl(plan.query));

  busy = true;
  el.input.value = '';
  addMsg('user', q);
  // v1.1.6: '말씀대로 하겠습니다' 확인 멘트 대신 짧은 전송음만 — 자막·음성 혼선 제거
  // (모드 전환·진단 같은 명시적 명령에서만 시그니처 MP3 를 그대로 쓴다)
  try { voice.unlock(); } catch (e) {}
  audio.unlock();
  audio.sfx('scan');
  stateName = 'PROCESSING';
  const sub = plan.kind === 'google' ? 'GOOGLE QUERY LINK'
    : plan.kind === 'weather' ? 'WEATHER UPLINK · OPEN-METEO'
    : plan.kind === 'search' ? (plan.auto ? 'DEEP SEARCH · NEWS + WIKI · AUTO' : 'LIVE SEARCH · NEWS + WIKI')
    : 'NEURAL LINK · GEMINI UPLINK';
  setState('PROCESSING', sub);
  /* v1.3: 오버드라이브가 스스로 건 검색은 로그에 남긴다 — 기능이 켜져 있음이 보이도록 */
  if (plan.auto) logLine('NET', `auto deep search · ${String(plan.query).slice(0, 24)}`, 'hot');
  if (opened) { logLine('NET', 'google search opened in new tab'); toast('새 탭에서 구글 검색을 열었습니다', 2600); }
  core.setSpin(0.72);
  core.setEnergy(0.35);
  spec.setEnergy(0.42);
  el.voxState.textContent = 'TX';
  const typing = addTyping();
  const t0 = performance.now();
  // 대기 시간을 HUD에 그대로 보여준다(체감 지연을 숨기지 않는다)
  const tick = setInterval(() => {
    const el2 = (performance.now() - t0) / 1000;
    if (el2 > 18) setState('PROCESSING', `UPLINK SLOW ${el2.toFixed(0)}s · 로컬 폴백 대기`);
    else setState('PROCESSING', `${sub.split(' · ')[0]} · ${el2.toFixed(1)}s`);
  }, 400);

  let res = null;
  try {
    if (plan.kind === 'google' && !plan.query) {
      /* "구글 열어줘" — 검색어가 없으면 모델에 묻지 않고 바로 확인만 한다 */
      res = {
        text: opened
          ? `${who()}, 새 탭에서 구글을 열었습니다. 검색어를 말씀하시면 바로 찾아드리겠습니다.`
          : `${who()}, 구글 검색 링크를 준비했습니다. 아래 버튼을 누르면 열립니다.`,
        en: isMovie()
          ? (opened
            ? `${who()}, Google is open in a new tab. Name what you need and I will find it.`
            : `${who()}, the Google link is ready below. One press opens it.`)
          : '',
        source: 'action',
        query: '',
      };
    }
    if (!res && plan.kind === 'weather') {
      /* '내일·모레'를 물으면 그날 예보를 보고한다(오늘 실시간 수치로 답하지 않는다) */
      const dayIdx = /모레/.test(q) ? 2 : (/(내일|명일)/.test(q) ? 1 : 0);
      const dayLabel = dayIdx === 1 ? '내일' : dayIdx === 2 ? '모레' : '';
      const data = await fetchWeather(plan.lat, plan.lon);
      const w = data ? weatherSentence(plan.place, data, who(), dayIdx) : null;
      if (w) {
        res = {
          text: w.ko,
          en: isMovie() ? w.en : '',
          source: 'weather',
          query: plan.place + (dayLabel ? ' ' + dayLabel : '') + ' 날씨',
        };
        logLine('MET', `open-meteo · ${plan.place}${dayLabel ? ' ' + dayLabel : ''} ${w.t}°C · 강수 ${w.pop == null ? '--' : w.pop + '%'}`, null, 0);
      } else if (!plan.wantGoogle) {
        /* 기상 위성을 못 잡았으면 숫자를 지어내지 않고 솔직하게 보고한다 */
        res = {
          text: `${who()}, 기상 위성 응답이 지연되고 있습니다. 잠시 후 다시 물어 주시면 ${plan.place} 실측 기상으로 보고드리겠습니다.`,
          en: isMovie() ? `${who()}, the meteorological uplink is lagging. Ask again shortly and I will report ${plan.place} from live telemetry.` : '',
          source: 'weatherfail',
          query: plan.place + ' 날씨',
        };
      }
    }
    if (!res) {
      const needSearch = plan.kind === 'search' || plan.kind === 'google'
        || (plan.kind === 'weather' && plan.wantGoogle);
      /* v1.3: 실시간 검색에는 회화체 꼬리를 걷어낸 검색어를 넘긴다 —
         "엔비디아 최근 동향 어때" → "엔비디아 동향" (뉴스 0건 → 2건, 실측) */
      const sq = plan.kind === 'search' ? (searchKeywords(plan.query) || plan.query) : plan.query;
      res = await ai.ask(q, {
        nick: S.nick, mode: S.mode, bilingual: isMovie(),
        search: needSearch, searchQuery: sq,
      });
    }
  } catch (e) {
    res = { text: '통신 경로가 끊겼습니다. 로컬 코어로 답하겠습니다.', source: 'local' };
  }
  clearInterval(tick);
  typing.remove();
  busy = false;
  core.setEnergy(0.08);
  spec.setEnergy(0.05);
  el.voxState.textContent = 'IDLE';

  if (res && res.text) {
    const enLine = res.en && res.en !== res.text ? res.en : '';
    const msgEl = addMsg('ai', res.text, null, enLine);
    addChatActions(msgEl, buildActions(plan, res, opened));
    showCaption(res.text);
    const ms = Math.round(performance.now() - t0);
    if (res.source === 'local') {
      logLine('NET', 'uplink timeout → local core answered', 'warn');
      toast('외부 링크가 불안정해 로컬 코어가 답했습니다', 2400);
      if (S.tts) playVoice('error', { caption: '' });
    } else if (res.source === 'weather') {
      logLine('AI02', `met report delivered · ${(ms / 1000).toFixed(2)}s`);
    } else if (res.source === 'weatherfail') {
      logLine('MET', 'open-meteo timeout · no telemetry', 'warn');
      toast('기상 위성 응답이 없습니다 — 잠시 후 다시 시도해 주십시오', 2600);
    } else if (res.source === 'action') {
      logLine('NET', `google link ready · ${(ms / 1000).toFixed(2)}s`);
    } else {
      const m = res.model ? ' · ' + String(res.model).replace('gemini-', '').replace('flash-lite', 'lite') : '';
      const src = res.sources && res.sources.length ? ` · src ${res.sources.length}` : '';
      logLine('AI02', `reply delivered · ${(ms / 1000).toFixed(2)}s${m}${src}`, res.fallback ? 'warn' : null);
    }
    core.setSpin(S.mode === 'overdrive' ? 1 : 0.3);
    setState('STANDBY', `LAST REPLY ${(ms / 1000).toFixed(2)}s`);
    if (enLine) speak(enLine, 'en-GB', res.text);   // 영화 원작 모드: 영어 음성 (없으면 한국어 번역문)
    else speak(res.text, 'ko-KR');                  // 한국어 더빙: 발음 교정 음성
  }
  setTimeout(() => {
    if (!busy && !voice.speaking) {
      core.setSpin(baseSpin());
      setIdle();
    }
  }, 1200);
}
function baseSpin() {
  if (S.mode === 'overdrive') return 1.0;
  if (S.mode === 'voice') return 0.34;
  return 0.16;
}

/* ---------------- 모드 ---------------- */
function setMode(m) {
  const prev = S.mode;
  S.mode = m;
  document.body.classList.toggle('overdrive', m === 'overdrive');
  document.body.classList.toggle('hudonly', m === 'hudonly');
  $$('.mode').forEach((b) => {
    const on = b.dataset.mode === m || (b.dataset.mode === 'analysis' && m === 'analysis');
    b.classList.toggle('is-active', on);
  });
  const alert = m === 'overdrive' ? 1 : 0;
  core.setAlert(alert);
  globe.setAlert(alert);
  spec.setAlert(alert);
  core.setSpin(baseSpin());
  if (m === 'overdrive') {
    el.brandSub.textContent = 'OVERDRIVE ENGAGED';
    setState('OVERDRIVE', 'CORE OUTPUT 114% · DEEP SEARCH & ANALYSIS');
    logLine('ALR', 'overdrive engaged by command', 'hot');
    logLine('ALR', 'overdrive armed · auto-search & deep analysis on', 'hot');
    audio.sfx('alert');
    playVoice('overdrive');
    toast('오버드라이브 — 자동 실시간 검색·정밀 분석 가동', 2800);
  } else if (m === 'hudonly') {
    el.brandSub.textContent = 'HUD ONLY';
    setState('HUD ONLY', 'PASSIVE OBSERVATION');
    logLine('SYS', 'hud only · interface collapsed');
    stopListening();
    toast('HUD ONLY — 화면을 누르면 돌아옵니다', 2600);
  } else if (m === 'voice') {
    el.brandSub.textContent = 'VOICE CHANNEL';
    setState('LISTENING', 'VOICE CHANNEL OPEN');
    startListening();
  } else {
    el.brandSub.textContent = 'SYSTEM ONLINE';
    setIdle();
    audio.sfx('chimeDown');
    if (prev === 'overdrive') playVoice('standby');
  }
}
$$('.mode').forEach((b) => b.addEventListener('click', () => {
  audio.unlock();
  audio.sfx('click');
  const m = b.dataset.mode;
  if (m === 'analysis') { stopListening(); setMode('analysis'); }
  else if (m === 'hudonly') setMode(S.mode === 'hudonly' ? 'analysis' : 'hudonly');
  else if (S.mode === m) { stopListening(); setMode('analysis'); }
  else setMode(m);
}));

/* ---------------- 음성 인식 ---------------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, levelTimer = 0;

async function startListening() {
  if (!SR) {
    toast('이 브라우저는 음성 인식을 지원하지 않습니다. 크롬·엣지를 써 주세요.', 3400);
    el.input.focus();
    setMode('analysis');
    return;
  }
  if (listening) return;
  audio.unlock();
  try {
    rec = new SR();
    rec.lang = S.profile === 'en' ? 'en-GB' : 'ko-KR';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    rec.onstart = async () => {
      listening = true;
      $('#btn-mic').classList.add('is-live');
      stateName = 'LISTENING';
      setState('LISTENING', 'MIC OPEN · 말씀하세요');
      el.voxState.textContent = 'RX';
      audio.sfx('listen');
      logLine('SIG', 'voice channel open · ko-KR');
      // 마이크 분석기(가능할 때만) — 실시간 파형 반응
      try {
        const an = await audio.startMic();
        spec.setAnalyser(an);
        clearInterval(levelTimer);
        levelTimer = setInterval(() => {
          const lv = audio.micLevel();
          core.setEnergy(0.08 + lv * 0.9);
          spec.setEnergy(lv);
        }, 90);
      } catch (e) {
        // 마이크 분석기를 못 열어도 음성 인식은 계속된다
      }
    };

    rec.onresult = (e) => {
      let interim = '', final = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) final += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (interim) el.input.value = interim;
      if (final) {
        el.input.value = '';
        stopListening();
        send(final.trim());
      }
    };

    rec.onerror = (e) => {
      const code = e.error || '';
      let msg = '음성 인식에 실패했습니다.';
      if (code === 'not-allowed' || code === 'service-not-allowed') msg = '마이크 권한이 필요합니다. 주소창의 자물쇠에서 허용해 주세요.';
      else if (code === 'no-speech') msg = '음성이 잡히지 않았습니다. 다시 시도해 주세요.';
      else if (code === 'audio-capture') msg = '마이크를 찾을 수 없습니다.';
      else if (code === 'network') msg = '음성 인식 서버에 연결하지 못했습니다.';
      toast(msg, 3600);
      logLine('SIG', 'voice error · ' + (code || 'unknown'), 'warn');
      stopListening();
      if (S.mode === 'voice') setMode('analysis');
    };

    rec.onend = () => { stopListening(); };

    rec.start();
  } catch (e) {
    toast('음성 인식을 시작하지 못했습니다.', 3000);
    stopListening();
  }
}

function stopListening() {
  listening = false;
  clearInterval(levelTimer);
  const mb = $('#btn-mic');
  if (mb) mb.classList.remove('is-live');
  try { if (rec) { rec.onend = null; rec.abort(); } } catch (e) {}
  rec = null;
  audio.stopMic();
  spec.setAnalyser(null);
  attachAudioMeter();          // 마이크를 닫으면 마스터 분석기로 복귀
  spec.setEnergy(0.05);
  core.setEnergy(0.06);
  el.voxState.textContent = 'IDLE';
  if (S.mode === 'voice') {
    setState('STANDBY', 'VOICE CHANNEL CLOSED');
    if (el.brandSub) el.brandSub.textContent = 'SYSTEM ONLINE';
    S.mode = 'analysis';
    $$('.mode').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === 'analysis'));
  }
}

$('#btn-mic').addEventListener('click', () => {
  audio.unlock();
  audio.sfx('click');
  if (listening) { stopListening(); toast('마이크를 닫았습니다'); }
  else startListening();
});

/* ---------------- 입력 ---------------- */
function submitInput() {
  const q = el.input.value.trim();
  if (!q) { el.input.focus(); return; }
  send(q);
}
$('#btn-send').addEventListener('click', () => { audio.unlock(); voice.unlock(); submitInput(); });
el.input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); audio.unlock(); voice.unlock(); submitInput(); }
  else if (e.key.length === 1) audio.sfx('type');
});
el.input.addEventListener('focus', () => audio.unlock());

/* ---------------- 빠른 명령 ---------------- */
function runDiagnostic() {
  const T = telemetry.data;
  const cpu = Math.round(T.cpu || 0);
  const memPct = T.memPct == null ? '--' : Math.round(T.memPct) + '%';
  const heap = Math.round(T.memUsedMB || 0); 
  const rtt = T.rtt || '--';
  const ko = `진단을 마쳤습니다, ${who()}. 메인 스레드 부하 ${cpu}%, 힙 ${memPct}(${heap}MB), 링크 RTT ${rtt}ms. 모든 모듈이 정상 범위입니다.`;
  addMsg('user', '시스템 진단');
  addMsg('ai', ko, null, isMovie() ? CLIP_EN.diagnostic : '');
  logLine('SYS', `diagnostic · cpu ${cpu}% · heap ${heap}MB · rtt ${rtt}ms`);
  playVoice('diagnostic', { caption: ko });
  core.pulse(0.9);
  setState('STANDBY', 'DIAGNOSTIC COMPLETE');
}

$$('.chip').forEach((c) => c.addEventListener('click', () => {
  audio.unlock();
  voice.unlock();
  audio.sfx('click');
  const cmd = c.dataset.cmd;
  if (cmd === '구글 검색') {
    el.input.value = '구글에서 ';
    el.input.focus();
    toast('검색어를 이어서 입력하세요 — 예: 구글에서 삼성전자 검색해줘', 3400);
    return;
  }
  if (cmd === '오버드라이브') { setMode(S.mode === 'overdrive' ? 'analysis' : 'overdrive'); return; }
  if (cmd === '시스템 진단') { stopSpeaking(); runDiagnostic(); return; }
  if (cmd === '음성 대화 시작') {
    if (listening) stopListening();
    else { stopSpeaking(); setMode('voice'); }
    return;
  }
  stopSpeaking();
  send(cmd);
}));

/* ---------------- 설정 ---------------- */
const setEls = {
  nick: $('#set-nick'), profile: $('#set-voice-pick'), device: $('#set-device-voice'),
  tts: $('#set-tts'), hudfx: $('#set-hudfx'), sfx: $('#set-sfx'), greet: $('#set-greet'),
  rate: $('#set-rate'), rateLabel: $('#rate-label'), voiceNote: $('#voice-note'),
  cap: $('#set-cap'), capSize: $('#set-capsize'),
};

const voiceProfile = () => (S.profile === 'dub' ? 'ko' : 'movie');

function applySettings() {
  voice.setProfile(voiceProfile());
  voice.setRate(S.rate);
  voice.setDeviceVoice(S.deviceVoice);
  audio.setEnabled(S.sfx);
  audio.setHudFx(S.hudfx);
  $('#btn-sound').setAttribute('aria-pressed', S.sfx ? 'true' : 'false');
  if (el.input) el.input.placeholder = `명령을 입력하세요, ${who()}.`;
  setEls.rate.value = S.rate;
  if (setEls.cap) setEls.cap.setAttribute('aria-checked', S.cap ? 'true' : 'false');
  if (setEls.capSize) setEls.capSize.value = S.capSize || 'compact';
  if (!S.cap) clearCaption();
  updateVoicePanel();
  setEls.rateLabel.textContent = S.rate.toFixed(2) + 'x';
  ['tts', 'hudfx', 'sfx', 'greet', 'cap'].forEach((k) => {
    const b = setEls[k];
    if (b) b.setAttribute('aria-checked', S[k] ? 'true' : 'false');
  });
  setEls.nick.value = S.nick;
  setEls.profile.value = S.profile;
}

function fillVoiceSelect() {
  const sel = setEls.device;
  const list = (voice.allVoices ? voice.allVoices() : voice.listVoices())
    .slice()
    .sort((a, b) => (a.lang || '').localeCompare(b.lang || '') || (a.name || '').localeCompare(b.name || ''));
  sel.innerHTML = '<option value="">자동 선택</option>';
  list.slice(0, 24).forEach((v) => {
    const o = document.createElement('option');
    o.value = v.voiceURI;
    o.textContent = `${v.name} · ${v.lang}${v.localService ? '' : ' · online'}`;
    sel.appendChild(o);
  });
  if (S.deviceVoice) sel.value = S.deviceVoice;
  const cur = voice.currentVoice();
  setEls.voiceNote.textContent = cur
    ? `반복 인사·확인 대사는 음성 팩(MP3), 동적 답변은 ${cur}${isMovie() ? ' (영국식 영어 우선)' : ' (한국어 우선)'}`
    : '기기에 설치된 음성을 찾지 못했습니다. 크롬·엣지에서는 온라인 음성이 함께 표시됩니다.';
}

function updateVoicePanel() {
  const prof = isMovie() ? 'BETTANY · EN-GB' : 'BETTANY · KO';
  const pv = $('#vm-profile'); if (pv) pv.textContent = prof;
  const vv = $('#vm-voice');
  if (vv) {
    const dev = voice.currentVoice();
    vv.textContent = isMovie() ? ('NEURAL MP3' + (dev ? ' + ' + dev.slice(0, 14) : '')) : (dev || '자동 선택');
  }
  const pp = $('#vm-pitch'); if (pp) pp.textContent = (isMovie() ? '0.90' : '0.92');
  const rr = $('#vm-rate'); if (rr) rr.textContent = S.rate.toFixed(2) + 'x';
  const ff = $('#vm-filter'); if (ff) ff.textContent = isMovie() ? 'CINEMA · OFF' : (S.hudfx ? 'HUD · ON' : 'HUD · OFF');
  const lg = $('#vm-lang'); if (lg) lg.textContent = isMovie() ? 'EN-GB' : 'KO-KR';
  const pb = $('.gauge[data-g="pitch"]'); if (pb) { pb.querySelector('.g-val').textContent = isMovie() ? '0.90' : '0.92'; }
  const tb = $('.gauge[data-g="tempo"]'); if (tb) {
    tb.querySelector('.g-val').textContent = S.rate.toFixed(2) + 'x';
    tb.querySelector('.g-bar i').style.width = Math.round((S.rate / 1.15) * 100) + '%';
  }
  const vm = $('#vm-state'); if (vm) vm.textContent = S.tts ? 'ARMED' : 'MUTED';
}

function openSettings() {
  audio.unlock();
  audio.sfx('click');
  el.settings.hidden = false;
  applySettings();
  fillVoiceSelect();
  setTimeout(() => setEls.nick.focus(), 60);
}
function closeSettings() {
  el.settings.hidden = true;
  audio.sfx('click');
}
$('#btn-settings').addEventListener('click', openSettings);
$('#settings-close').addEventListener('click', closeSettings);
el.settings.addEventListener('click', (e) => { if (e.target === el.settings) closeSettings(); });

setEls.nick.addEventListener('input', () => { S.nick = setEls.nick.value.trim(); save(); applySettings(); });
setEls.profile.addEventListener('change', () => {
  S.profile = setEls.profile.value; S.deviceVoice = ''; save(); applySettings(); fillVoiceSelect();
  audio.stopClip();
  toast(isMovie() ? '영화 원작 모드 · 폴 베타니 톤 영어 + 한국어 자막' : '한국어 자비스 · 발음 교정 더빙', 3000);
  if (S.tts) setTimeout(() => playVoice('standby'), 400);
});
setEls.device.addEventListener('change', () => {
  S.deviceVoice = setEls.device.value; save(); applySettings(); fillVoiceSelect();
});
['tts', 'hudfx', 'sfx', 'greet', 'cap'].forEach((k) => {
  setEls[k].addEventListener('click', () => {
    S[k] = !S[k]; save(); applySettings();
    if (k === 'sfx' && S.sfx) audio.sfx('click');
    if (k === 'tts' && !S.tts) stopSpeaking();
    if (k === 'hudfx') toast(S.hudfx ? 'HUD 무전 필터 켜짐' : 'HUD 무전 필터 꺼짐');
    if (k === 'cap') {
      toast(S.cap ? 'HUD 자막 켜짐' : 'HUD 자막 꺼짐', 1800);
      if (!S.cap) clearCaption();
      else showCaption(voice.currentVoice() ? '자막이 표시됩니다. 이렇게 코어 아래에 조용히 놓입니다.' : '자막이 표시됩니다.');
    }
  });
});
setEls.rate.addEventListener('input', () => {
  S.rate = parseFloat(setEls.rate.value);
  setEls.rateLabel.textContent = S.rate.toFixed(2) + 'x';
  voice.setRate(S.rate); save();
});

setEls.capSize.addEventListener('change', () => {
  S.capSize = setEls.capSize.value; save();
  el.caption.dataset.size = S.capSize;
  showCaption('자막 크기 — ' + (S.capSize === 'normal' ? '보통' : '작게'));
});

$('#btn-voice-test').addEventListener('click', () => {
  audio.unlock();
  audio.sfx('chime');
  audio.stopClip();
  setTimeout(() => {
    // 1) 음성 팩(MP3) → 2) 동적 답변용 기기 음성을 연달아 들려준다
    playVoice('welcome').then(() => {
      setTimeout(() => {
        if (!voice.supported) return;
        if (isMovie()) voice.speak('Testing voice channel, sir. All parameters nominal.', {
          lang: 'en-GB', fallbackText: '음성 채널을 점검합니다, 써. 모든 계수가 정상입니다.',
        });
        else voice.speak('음성 채널을 점검합니다, 써. 모든 계수가 정상입니다.', { lang: 'ko-KR' });
      }, 380);
    });
  }, 200);
});

$('#btn-clear').addEventListener('click', () => {
  ai.reset();
  el.feed.innerHTML = '';
  logLine('SYS', 'conversation buffer flushed');
  toast('대화를 초기화했습니다');
});

$('#btn-reboot').addEventListener('click', () => {
  closeSettings();
  runBoot(true);
});

$('#btn-sound').addEventListener('click', () => {
  S.sfx = !S.sfx; save(); applySettings();
  audio.unlock();
  if (S.sfx) audio.sfx('click');
  toast(S.sfx ? '사운드 켜짐' : '사운드 꺼짐', 1600);
});

/* ---------------- HUD ONLY 복귀 ---------------- */
$('#core-wrap').addEventListener('click', (e) => {
  if (S.mode !== 'hudonly') return;
  e.stopPropagation();
  setMode('analysis');
});

/* Esc 닫기 */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!el.settings.hidden) closeSettings();
    else if (S.mode === 'hudonly') setMode('analysis');
    else if (S.mode === 'overdrive') setMode('analysis');
  }
});

/* ---------------- 모바일 탭 ---------------- */
$$('.mtab').forEach((b) => b.addEventListener('click', () => {
  audio.unlock();
  audio.sfx('click');
  const tab = b.dataset.tab;
  $$('.mtab').forEach((x) => x.classList.toggle('is-active', x === b));
  const left = $('#col-left'), right = $('#col-right');
  if (tab === 'left') { left.classList.add('is-mobile-active'); right.classList.remove('is-mobile-active'); }
  else if (tab === 'right') { right.classList.add('is-mobile-active'); left.classList.remove('is-mobile-active'); }
  else { left.classList.remove('is-mobile-active'); right.classList.remove('is-mobile-active'); }
  /* v1.1.7: 숨어 있던 패널이 보이면 캔버스를 다시 잡아준다(모바일 탭 전환) */
  if (tab === 'right' || tab === 'left') {
    requestAnimationFrame(() => {
      try { if (tab === 'right') spec.resize(); else globe.resize(); } catch (e) {}
      setTimeout(() => { try { if (tab === 'right') spec.resize(); else globe.resize(); } catch (e) {} }, 160);
    });
  }
}));
if (window.matchMedia('(min-width: 861px)').matches) {
  $('#col-left').classList.add('is-mobile-active');
  $('#col-right').classList.add('is-mobile-active');
} else {
  $('#col-left').classList.add('is-mobile-active');
}

/* ---------------- 부팅 ---------------- */
const BOOT_LINES = [
  ['ARC', 'ARCLIGHT POWER BUS', 'OK'],
  ['SYS', 'NEURAL LATTICE', 'READY'],
  ['NET', 'VERONICA / E.D.I.T.H. · 42 SATS', 'LOCKED'],
  ['GFX', 'HOLO PROJECTOR', 'CALIBRATED'],
  ['AI', 'ATLAS / NOVA PAIR', 'ONLINE'],
  ['SEC', 'BIOMETRIC VAULT', 'SEALED'],
  ['AUD', 'VOICE SIGNATURE', 'BETTANY-92 · NEURAL'],
  ['JARVIS', 'SYSTEM ONLINE', ''],
];
let bootRunning = false, bootTimers = [];

function clearBoot() {
  bootTimers.forEach((t) => clearTimeout(t));
  bootTimers = [];
  bootRunning = false;
}

function runBoot(silent) {
  clearBoot();
  bootRunning = true;
  el.boot.classList.remove('is-done');
  el.bootLog.innerHTML = '';
  el.bootBar.style.width = '0%';
  el.bootLine.textContent = 'INITIALIZING JARVIS SYSTEMS...';

  const total = 1300;
  const started = performance.now();
  let idx = 0;
  const barTimer = setInterval(() => {
    const p = Math.min(100, ((performance.now() - started) / total) * 100);
    el.bootBar.style.width = p + '%';
    if (p >= 100) clearInterval(barTimer);
  }, 40);
  bootTimers.push(barTimer);

  const step = () => {
    if (!bootRunning) return;
    if (idx >= BOOT_LINES.length) return;
    const [tag, label, val] = BOOT_LINES[idx++];
    const li = document.createElement('li');
    li.innerHTML = `<b>${tag}</b> :: ${label} ${'.'.repeat(Math.max(2, 26 - label.length))} ${val}`;
    el.bootLog.appendChild(li);
    if (val) el.bootLog.scrollTop = el.bootLog.scrollHeight;
    bootTimers.push(setTimeout(step, 128));
  };
  step();

  bootTimers.push(setTimeout(() => {
    el.bootLine.textContent = 'ALL SYSTEMS ONLINE';
    audio.sfx('boot');
  }, 880));

  bootTimers.push(setTimeout(() => {
    el.boot.classList.add('is-done');
    bootRunning = false;
    sessionStart = Date.now();
    if (!silent) greet();
  }, total + 260));
}

function greet() {
  logLine('AI', 'JARVIS online · awaiting command');
  logLine('GEO', 'veronica / edith orbital grid · 42 sats in lock · isl armed');
  const g = ai.greeting(S.nick);
  showCaption(g);
  if (S.greet && S.tts) {
    setTimeout(() => {
      audio.sfx('chime');
      setTimeout(() => playVoice('welcome'), 180);
    }, 500);
  }
  if (isMovie()) {
    try {
      if (!localStorage.getItem('jarvis.v11.tip')) {
        localStorage.setItem('jarvis.v11.tip', '1');
        setTimeout(() => toast('영화 원작 모드 — 영어 음성 + 한국어 자막 · 설정에서 한국어 더빙으로 바꿀 수 있습니다', 5600), 1200);
      }
    } catch (e) {}
  }
}

el.boot.addEventListener('click', () => {
  if (bootRunning) {
    clearBoot();
    el.bootBar.style.width = '100%';
    el.boot.classList.add('is-done');
    bootRunning = false;
    greet();
  }
});

/* ---------------- 시작 ---------------- */
applySettings();
const SEED = [
  ['WRM', 'thermal envelope 21.4°C'],
  ['NAV', 'attitude stable · drift 0.01°'],
  ['MEM', 'cache hit 99.2%'],
  ['PWR', 'arc output stabilised 98.7%'],
  ['GEO', 'veronica / edith grid · 42 sats locked'],
  ['SYS', 'ring array calibrated · 120 ticks'],
  ['AI01', 'ATLAS online · load 42%'],
  ['AI02', 'NOVA online · spectrum armed'],
  ['SEC', 'biometric vault sealed'],
  ['AUD', 'voice signature loaded · bettany-92'],
  ['SYS', 'console bootstrap · v1.3'],
  ['NET', 'uplink established · gemini relay'],
  ['MET', 'weather uplink ready · open-meteo'],
];
SEED.forEach((x, i) => logLine(x[0], x[1], null, (SEED.length - i) * 6));
runBoot(false);

/* 첫 상호작용에서 오디오 활성화 */
let unlocked = false;
function firstGesture() {
  if (unlocked) return;
  unlocked = true;
  try { ai.warm && ai.warm(); } catch (e) {}
  // v1.1.6: 안드로이드 크롬은 사용자 제스처 밖에서 부른 TTS 를 막는다 — 여기서 엔진을 열어 둔다
  try { voice.unlock(); } catch (e) {}
  if (audio.unlock()) {
    audio.sfx('click');
    audio.prefetchClips(CLIP_NAMES.concat(CLIP_NAMES.map((n) => n + '-ko')));
    attachAudioMeter();
  }
  if (pendingVoice) {
    const p = pendingVoice;
    pendingVoice = null;
    setTimeout(p, 260);
  }
}
['pointerdown', 'keydown', 'touchstart'].forEach((ev) =>
  window.addEventListener(ev, firstGesture, { passive: true, once: false })
);

setTimeout(() => { updateVoicePanel(); }, 1200);
setTimeout(() => { updateVoicePanel(); }, 2500);

/* v1.1.7: SIGNAL SPECTRUM — 실제 출력 파형 연결
   MP3 음성 팩(시그니처·인사·진단)도 마스터 분석기를 통해 계기에 그대로 흔들린다 */
function attachAudioMeter() {
  const an = audio.getAnalyser ? audio.getAnalyser() : null;
  if (an) spec.setAnalyser(an);   // 같은 분석기면 내부에서 무시
}
let clipWasPlaying = false;
setInterval(() => {
  const playing = audio.clipPlaying;
  if (!playing) {
    if (clipWasPlaying) {
      clipWasPlaying = false;
      const idle = voice.speaking ? 0.45 : 0.06;
      spec.setEnergy(idle);
      core.setEnergy(idle);
    }
    return;
  }
  clipWasPlaying = true;
  attachAudioMeter();
  const lv = audio.level ? audio.level() : 0;
  spec.setEnergy(0.22 + lv * 1.15);
  core.setEnergy(0.12 + lv * 0.85);
}, 55);

/* 웹폰트/보이스 준비 후 셀렉트 갱신 */
if (window.speechSynthesis) {
  window.speechSynthesis.addEventListener('voiceschanged', () => { fillVoiceSelect(); });
}

/* 디버그 훅 (검증용) */
window.__jarvis = {
  send, setMode, state: () => S, core, spec, audio, voice, globe, telemetry,
  listen: startListening, stopListening,
  plan: planQuery, googleUrl, keywords: searchKeywords,
  clip: playVoice, normalizeKo: (t) => (voice.normalize ? voice.normalize(t) : t),
  logLines: () => Array.from(el.log.children).map((p) => { const r = p.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), text: p.textContent.slice(0, 40) }; }),
};
