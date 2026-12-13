/* ============================================================
   J.A.R.V.I.S. — 두뇌 (Gemini 중계 + 로컬 폴백)
   기존 김치/도랏이 중계 서버를 그대로 호출한다(서버는 건드리지 않음).
   app:"kimchi" 로 보내되, ctx 로 자비스 콘솔 페르소나를 실어 보낸다.
   ============================================================ */

const PROXY = 'https://script.google.com/macros/s/AKfycbwnHX4qyLBYiK5Eg4kK6t31n1gZ3a9995VuxufJn3moUz85wZXYZ-SZJh1IuSZtJUG8/exec';
/* 기본 두뇌는 3.5-flash-lite (빠른 응답 ≈1.7초).
   3.8-flash는 2026-12-13 원재님 지시로 '일단 대기' — 아래 MODEL_PARKED에만 남겨 둔다.
   이유(실측): 3.8은 사고(thinking) 토큰이 출력 한도를 먹어 답이 문장 중간에서 잘리고(예: 21자),
   단순 질문에도 ≈20초가 걸린다. 서버 maxOutputTokens를 2048로 올려도 그대로였다.
   복귀하려면 ①서버 Kimchi.gs 3.8 요청에 thinkingConfig:{thinkingBudget:0} 추가·배포
   ②아래 MODEL_CHAIN을 [MODEL_PARKED, MODEL]로 바꾸고 MODEL을 MODEL_PARKED로. */
const MODEL = 'gemini-3.5-flash-lite';
const MODEL_PARKED = 'gemini-3.8-flash';   // 일단 대기 (사용 안 함)
const MODEL_CHAIN = [MODEL];               // 3.8 복귀 시: [MODEL_PARKED, MODEL]
const TIMEOUT = 22000;

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

function pad(n) { return n < 10 ? '0' + n : '' + n; }

function nowText() {
  const d = new Date();
  const h = d.getHours();
  const ampm = h < 12 ? '오전' : '오후';
  const h12 = h % 12 || 12;
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일 ${ampm} ${h12}시 ${pad(d.getMinutes())}분 ${pad(d.getSeconds())}초`;
}

let warmedAt = 0;
export function warmProxy() {
  if (Date.now() - warmedAt < 60000) return;
  warmedAt = Date.now();
  try { fetch(PROXY, { cache: 'no-store', mode: 'cors' }).catch(() => {}); } catch (e) {}
}

function buildCtx(nick, mode, bilingual) {
  const who = nick || 'Sir';
  const modeName = mode === 'overdrive' ? 'OVERDRIVE 경보 모드' : mode === 'voice' ? '음성 대화 모드' : '분석 모드';
  let s = `화면은 자비스(J.A.R.V.I.S.) 3D 홀로그램 콘솔 v1.1이다. 사용자를 "${who}"라고 부른다. `
    + `아이언맨 자비스처럼 차분하고 위트 있게, 핵심부터 1~3문장으로 보고하듯 답한다. 이모지·이모티콘은 쓰지 않는다. `
    + `"김치"라는 이름은 절대 쓰지 않는다. 일정·할 일 연동은 되어 있지 않으니 안다고 말하지 않는다. `
    + `지금은 ${nowText()} (한국 시간), ${modeName}. `;
  if (bilingual) {
    s += `답변 형식: 먼저 영국식 영어로 자비스처럼 1~2문장. 그 뒤 " || " 를 쓰고 같은 내용의 정확한 한국어 번역을 쓴다. 다른 말은 덧붙이지 않는다.`;
    return s.slice(0, 900);
  }
  return s.slice(0, 480);
}

/* ---------------- 로컬 폴백 (통신 실패 시에도 콘솔은 살아 있게) ---------------- */
function localReply(text, nick) {
  const t = String(text || '').toLowerCase();
  const who = nick || 'Sir';
  const has = (...keys) => keys.some((k) => t.includes(k));

  if (has('오버드라이브', 'overdrive')) {
    return '오버드라이브 프로토콜을 대기 상태로 두었습니다. 상단 OVERDRIVE를 누르시면 코어 출력을 끌어올리겠습니다.';
  }
  if (has('진단', '상태', '점검', '시스템', 'diagnos', 'status')) {
    return `${who}, 모든 계기 정상입니다. 코어 출력 98.7%, 신경 격자 지연 0.4밀리초, 링크 손실 0.0001%. 특이 징후는 없습니다.`;
  }
  if (has('브리핑', '일정', '오늘', '계획', 'brief')) {
    const d = new Date();
    return `${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일, 지금은 ${d.getHours()}시 ${pad(d.getMinutes())}분입니다. 외부 일정 연동은 아직 연결되지 않아, 오늘의 지시를 기다리고 있습니다.`;
  }
  if (has('몇 시', '시간', '시각', 'time')) {
    const d = new Date();
    return `현재 시각은 ${d.getHours()}시 ${pad(d.getMinutes())}분 ${pad(d.getSeconds())}초입니다, ${who}.`;
  }
  if (has('날짜', '며칠', '무슨 요일', 'date')) {
    const d = new Date();
    return `오늘은 ${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일입니다.`;
  }
  if (has('날씨', '기온', '비 와', 'weather')) {
    return '기상 위성과의 외부 링크가 이 세션에 열려 있지 않습니다. 날씨 정보는 연결 후 다시 보고드리겠습니다.';
  }
  if (has('자기소개', '누구', '이름이', '정체', 'who are you')) {
    return `저는 J.A.R.V.I.S., Just A Rather Very Intelligent System입니다. ${who}의 콘솔을 관리하고, 명령을 듣고, 계기를 지키고 있습니다.`;
  }
  if (has('음성', '마이크', '말해', 'voice')) {
    return '마이크 버튼을 누르면 음성으로 듣겠습니다. 음성 출력은 설정에서 끄실 수 있습니다.';
  }
  if (has('도움', '명령', '뭐 할 수', 'help')) {
    return '진단, 브리핑, 시각, 날씨, 오버드라이브, 음성 대화를 지원합니다. 아래 칩을 누르셔도 됩니다.';
  }
  if (has('고마워', '감사', 'thank')) {
    return '언제든지, ' + who + '. 제가 여기 있는 이유입니다.';
  }
  if (has('안녕', '반가', 'hello', 'hi ')) {
    return `좋은 하루입니다, ${who}. 모든 시스템 온라인. 무엇을 도와드릴까요?`;
  }
  const pool = [
    `기록해 두었습니다, ${who}. 필요한 다음 단계를 말씀해 주시면 바로 착수하겠습니다.`,
    `접수했습니다. 링크가 잠시 불안정하지만, 판단에 필요한 계기는 모두 살아 있습니다.`,
    `명확히 들었습니다, ${who}. 조금 더 구체적으로 지시해 주시면 코어에 걸어 두겠습니다.`,
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

function post(body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, TIMEOUT);
  return fetch(PROXY, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
    redirect: 'follow',
    cache: 'no-store',
    signal: ctrl.signal,
  })
    .then((r) => { if (!r.ok) throw new Error('http_' + r.status); return r.text(); })
    .then((t) => { clearTimeout(timer); try { return JSON.parse(t); } catch (e) { throw new Error('bad_json'); } })
    .catch((e) => { clearTimeout(timer); throw e; });
}

export function createAI() {
  let history = [];
  let seq = 0;

  return {
    warm: warmProxy,
    get historyLength() { return history.length; },
    reset() { history = []; },

    async ask(text, { nick = '', mode = 'analysis', bilingual = false } = {}) {
      const q = String(text || '').trim();
      if (!q) return { text: '', source: 'none' };
      const baseBody = {
        action: 'chat',
        app: 'kimchi',
        tone: 'formal',
        text: q,
        nick: (nick || '').slice(0, 12),
        ctx: buildCtx(nick, mode, bilingual),
        history: history.slice(-6),
      };
      warmProxy();
      const my = ++seq;
      // MODEL_CHAIN 순서대로 호출(지금은 3.5-flash-lite 단독). 응답이 비었거나 번역이 빠지면 다음 모델로 폴백
      const usable = (j) => {
        if (!j || !j.ok || !j.reply) return false;
        const r = String(j.reply).trim();
        if (!r) return false;
        if (bilingual && !/[가-힣]/.test(r)) return false;
        return true;
      };
      let reply = '';
      let usedModel = MODEL;
      for (const mdl of MODEL_CHAIN) {
        try {
          const j = await post(Object.assign({}, baseBody, { model: mdl }));
          if (usable(j)) { reply = String(j.reply).trim(); usedModel = mdl; break; }
        } catch (e) {}
      }
      if (my !== seq) return { text: '', source: 'stale' };
      if (reply) {
        let ko = reply, en = '';
        if (bilingual) {
          const parts = reply.split(/\s*\|\|\s*/);
          if (parts.length >= 2) { en = parts[0].trim(); ko = parts.slice(1).join(' ').trim(); }
          else if (!/[가-힣]/.test(reply)) { en = reply.trim(); ko = reply.trim(); }
        }
        history.push({ r: 'u', t: q.slice(0, 160) }, { r: 'a', t: ko.slice(0, 160) });
        if (history.length > 12) history = history.slice(-12);
        return { text: ko, en, source: 'cloud', model: usedModel, fallback: usedModel !== MODEL };
      }
      return { text: localReply(q, nick), source: 'local' };
    },

    greeting(nick) {
      const who = nick || 'Sir';
      return `접속을 환영합니다, ${who}. 모든 시스템 온라인입니다.`;
    },
  };
}
