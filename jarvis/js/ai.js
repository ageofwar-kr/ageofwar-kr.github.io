/* ============================================================
   J.A.R.V.I.S. — 두뇌 (Gemini 중계 + 로컬 폴백) · v1.3
   같은 중계 서버(dorati-smart-proxy)를 쓰지만 app:"jarvis" 로 보내
   서버가 JARVIS_SYSTEM(자비스 전용 프롬프트)을 주입하게 한다.
   v1.3: 오버드라이브 모드는 지침을 '정밀 분석'으로 분기 — 배경·핵심 수치·원인·전망을
   3~5문장으로 깊게 답하게 하고, 검색 자료가 있으면 [1] 근거를 달게 한다(CTX 380자 준수).
   v1.2.2: 위성 네트워크 고증 — 스타링크 → 베로니카(Veronica)·이디스(E.D.I.T.H.) 궤도 위성 42기.
   v1.2.1: app:"kimchi" → app:"jarvis" (김치 정체성이 섞여 '김치'로 자기소개하던 문제 수리).
   v1.2: search:true 로 보내면 중계 서버(Kimchi.gs)가 Google 뉴스 RSS·위키백과를
   조회해 프롬프트에 주입하고, 응답의 sources(출처 3개)를 함께 돌려준다.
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

/* 중계 서버(Kimchi.gs)가 ctx를 400자로 자르므로 380자 안쪽으로 압축해 쓴다(잘리면 지침 뒷부분이 사라진다).
   v1.1.5: 번역 지침 강화 — 영어는 영국 신사 톤 1~2문장, 한국어는 아이언맨 영화 자막 같은 격식체 의역,
   "슨상님"·"좋은 오후" 같은 직역 금지, 호칭(Sir 등)은 원어 그대로 유지. */
const CTX_MAX = 380;

function buildCtx(nick, mode, bilingual) {
  const who = nick || 'Sir';
  /* v1.3: 오버드라이브는 '정밀 분석' 프롬프트로 분기한다.
     같은 380자 안에서 기본 지침(동문서답 금지·기능 목록·환각 금지)을 유지하면서
     "배경·핵심 수치·원인·전망을 3~5문장" 요구를 넣는다. 서버의 검색 지침("2~4문장")보다
     이 지침이 우선한다는 한 줄을 반드시 넣어, 검색이 붙어도 답이 짧아지지 않게 한다.
     실측 길이: nick "Sir" · 한국어 245자 / 영한 병기 321자 (12자 호칭에서도 +16자로 380 이내). */
  if (mode === 'overdrive') {
    let s = `자비스 콘솔. 사용자 "${who}". 차분·위트, 이모지 금지. 지금 ${nowText()}(한국·OVR). `
      + `오버드라이브 정밀 분석: 동문서답 금지, 질문에 직접 답한다. `
      + `배경·핵심 수치·원인·전망을 3~5문장으로 깊이 분석하고, 검색 자료엔 [1] 근거를 단다. `
      + `검색 지침 "2~4문장"보다 이 지침이 우선. 인사·잡담은 1~2문장으로 짧게. `
      + `할 수 있는 일은 음성·계측·위성 42기·검색·날씨·진단으로 답한다. 미연동 일정 아는 척 금지.`;
    if (bilingual) {
      s += ` 형식: 영국식 영어 2~3문장 + " || " + 한국어 정밀 분석 3~5문장(자막체, 인사 "안녕하십니까"). 호칭 "${who}" 유지.`;
    }
    return s.slice(0, CTX_MAX);
  }
  const modeName = mode === 'voice' ? '음성' : '분석';
  /* v1.1.6: 동문서답 금지 + 실제 콘솔 기능을 명시.
     "할 수 있는 일"을 물으면 목록을 제대로 답하게 하고(줄글 요약 금지),
     영화 원작 모드의 "영어 || 한국어" 형식도 유지한다. (합계 380자 이내 — 중계 서버가 400자에서 자름)
     실측: 이 문구로 형식 준수 8/8 · 기능 목록 10/10. */
  let s = `자비스 3D 홀로그램 콘솔. 사용자 "${who}". 차분·위트, 이모지 금지. 지금 ${nowText()}(한국·${modeName}). `
    + `"모든 시스템 정상·지시 대기" 같은 동문서답 금지 — 질문에 직접 답한다. `
    + `할 수 있는 일을 물으면 음성·텍스트 대화, CPU/MEM/NET 계측, 베로니카·이디스 궤도 위성 42기, 실시간 검색·날씨, 오버드라이브, 진단을 답한다. `
    + `다른 비서 앱·미연동 일정 아는 척 금지. 실시간 자료가 주어지면 그것만 근거로 답한다. `;
  if (bilingual) {
    s += `형식: 영국식 영어 1~2문장 + " || " + 한국어(영화 자막체 의역, 인사는 "안녕하십니까"). 목록 질문은 영어 2~3문장까지. 호칭 "${who}" 그대로.`;
  }
  return s.slice(0, CTX_MAX);
}

/* 모델이 가끔 내는 직역·음역·오탈자를 한국어 쪽에서만 최소한으로 되돌린다(내용은 건드리지 않는다).
   v1.1.5 실측 사례: "안녕하십니까, 서."(Sir 음역), "안안녕하십니까", "좋은 오후입니다, Sir." */
function polishKo(ko, who, en) {
  let s = stripStray(ko);
  const latinWho = /^[\x20-\x7E]+$/.test(who);   // Sir·Jarvis처럼 영문 호칭일 때만 아래 음역 규칙을 쓴다
  const enHasWho = !!en && en.indexOf(who) >= 0;   // 영어 원문이 호칭으로 불렀는지
  s = s.replace(/안안녕|안녕안녕/g, '안녕');                     // 중복 음절
  // "좋은 오후입니다"·"오후 슨상님" 같은 직역 인사 → 영화 자막 인사
  s = s.replace(/^좋은\s*오후(?:입니다|이네요|예요|입니다만)?[,.]?\s*/, '안녕하십니까, ');
  s = s.replace(/^오후(?:입니다|이네요|예요)[,.]?\s*/, '안녕하십니까, ');
  s = s.replace(/^오후\s*슨상님[,.]?\s*/, '안녕하십니까, ');
  s = s.replace(/슨상님|주인님/g, who);                          // "오후 슨상님" 같은 직역 호칭
  if (latinWho && enHasWho) {
    // 호칭을 한국어로 바꿔 부른 경우(선생님)와 한글로 음역한 경우(서·써)를 원어로 되돌린다
    s = s.replace(/(^|,\s*)선생님(?=[,.!?\s]|$)/g, (m, pre) => `${pre}${who}`);
    s = s.replace(/(^|,\s*)(서|써)(?=[.,!?]|\s|$)/g, (m, pre) => `${pre}${who}`);
    // 영어 원문에 호칭이 있는데 한국어에 아예 빠졌으면 영화 자막처럼 첫 문장에 붙여 준다
    if (s.indexOf(who) < 0) s = attachVocative(s, who);
  }
  return s.trim();
}

/* v1.1.8: 모델이 문장 끝에 흘리는 엉뚱한 태그·한자/가나 토큰 제거.
   실측 사례: "안녕하십니까, Sir.</礼>" (원재님 제보 스크린샷), "</s>" 같은 닫는 태그.
   내용은 건드리지 않고, 응답에 섞인 태그·한자·히라가나·가타카나만 걷어낸 뒤 남은 공백/부호를 정리한다. */
export function stripStray(s) {
  let t = String(s || '');
  t = t.replace(/<\/?[^<>]{1,60}>/g, ' ');                              // </礼> </s> <br> 등 모든 태그
  t = t.replace(/[\u4E00-\u9FFF\u3040-\u30FF\uFF66-\uFF9F]+/g, ' ');    // 한자·히라가나·가타카나(반각 포함)
  t = t.replace(/[\u3001\u3002\u300C\u300D\u30FB\uFF01\uFF1F]/g, ' '); // 남은 일본식 문장부호
  t = t.replace(/[ \t\u00A0]{2,}/g, ' ');                              // 겹친 공백
  t = t.replace(/\s+([,.!?;:])/g, '$1');                               // 부호 앞 공백
  t = t.replace(/([,;:])\s*\1+/g, '$1');                              // 겹친 쉼표·콜론
  t = t.replace(/^[\s,;:.!?·\-\u2013\u2014]+/, '');                    // 문장 앞 찌꺼기
  t = t.replace(/[\s,;:·\-\u2013\u2014]+$/, '');                      // 문장 뒤 찌꺼기
  return t.trim();
}

function attachVocative(s, who) {
  const t = String(s || '').trim();
  const i = t.search(/[.!?](\s|$)/);
  if (i < 0) return `${t}, ${who}`;
  const head = t.slice(0, i).replace(/[.!?]+$/, '');
  const tail = t.slice(i + 1).trim();
  return `${head}, ${who}.${tail ? ' ' + tail : ''}`;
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
    return `저는 JARVIS, Just A Rather Very Intelligent System입니다. ${who}의 콘솔을 관리하고, 명령을 듣고, 계기를 지키고 있습니다.`;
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

    async ask(text, { nick = '', mode = 'analysis', bilingual = false, search = false, searchQuery = '' } = {}) {
      const q = String(text || '').trim();
      if (!q) return { text: '', source: 'none' };
      const baseBody = {
        action: 'chat',
        app: 'jarvis',
        tone: 'formal',
        text: q,
        nick: (nick || '').slice(0, 12),
        ctx: buildCtx(nick, mode, bilingual),
        history: history.slice(-6),
      };
      if (search) {
        baseBody.search = true;
        baseBody.searchQuery = String(searchQuery || q).slice(0, 120);
      }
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
      const hasKo = (t) => /[가-힣]/.test(t);
      let reply = '';
      let usedModel = MODEL;
      let sources = [];
      let searchQ = '';
      for (const mdl of MODEL_CHAIN) {
        try {
          const j = await post(Object.assign({}, baseBody, { model: mdl }));
          if (usable(j)) {
            reply = String(j.reply).trim();
            usedModel = mdl;
            sources = Array.isArray(j.sources) ? j.sources.filter((s) => s && s.url).slice(0, 3) : [];
            if (j.search && j.search.query) searchQ = String(j.search.query);
            break;
          }
        } catch (e) {}
      }
      if (my !== seq) return { text: '', source: 'stale' };
      if (reply) {
        reply = stripStray(reply);   // v1.1.8: 태그·한자/가나 잔여물을 먼저 걷어낸다
        let ko = reply, en = '';
        if (bilingual) {
          const parts = reply.split(/\s*\|\|\s*/).map((x) => x.trim()).filter(Boolean);
          if (parts.length >= 2) {
            const a = parts[0], b = parts.slice(1).join(' ').trim();
            // 간혹 영어 칸/한국어 칸이 뒤바뀌어 오므로 언어를 보고 제자리에 놓는다
            if (hasKo(a) && !hasKo(b)) { ko = a; en = b; } else { en = a; ko = b; }
          } else if (parts.length === 1) {
            const one = parts[0];
            if (hasKo(one)) {
              // 구분자 없이 영어·한국어가 한 줄에 섞여 온 경우: 문장별로 갈라 영어는 영어 칸으로
              const sents = one.match(/[^.!?]+[.!?]*/g) || [one];
              const koOnly = sents.filter(hasKo).join(' ').trim();
              const enOnly = sents.filter((x) => !hasKo(x)).join(' ').trim();
              ko = koOnly || one; en = enOnly;
            } else { en = one; ko = one; }
          }
          // 영어 칸에 한글이 섞였으면 영어 음성 낭독에는 쓰지 않는다(한국어 음성으로 읽힌다)
          if (en && hasKo(en)) en = '';
          if (en) en = stripStray(en);
          ko = polishKo(ko, nick || 'Sir', en);
        }
        history.push({ r: 'u', t: q.slice(0, 160) }, { r: 'a', t: ko.slice(0, 160) });
        if (history.length > 12) history = history.slice(-12);
        return { text: ko, en, source: 'cloud', model: usedModel, fallback: usedModel !== MODEL, sources, query: searchQ };
      }
      return { text: localReply(q, nick), source: 'local' };
    },

    greeting(nick) {
      const who = nick || 'Sir';
      return `접속을 환영합니다, ${who}. 모든 시스템 온라인입니다.`;
    },
  };
}
