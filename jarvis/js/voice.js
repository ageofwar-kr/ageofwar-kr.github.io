/* ============================================================
   J.A.R.V.I.S. — 음성 엔진 (TTS)
   폴 베타니 오리지널 자비스 톤 분석을 반영한 프로파일:
   · 차분한 템포 0.95x · 중저음 피치 0.92 · 또박또박한 자음
   · en-GB British RP / 한국어 차분한 남성 음성 자동 선택
   ============================================================ */

const PROFILE = {
  ko: { lang: 'ko-KR', pitch: 0.92, rate: 0.95 },     // 한국어 더빙 모드
  movie: { lang: 'en-GB', pitch: 0.9, rate: 0.92 },   // 영화 원작 모드 (폴 베타니 톤 · 영국식)
  en: { lang: 'en-GB', pitch: 0.9, rate: 0.92 },
  auto: { lang: 'ko-KR', pitch: 0.92, rate: 0.95 },
};

/* ============================================================
   발음 교정 전처리 (Phonetic Normalizer)
   한국어 TTS 가 영어 낱말을 엉뚱하게 읽는 것을 원천 차단한다.
   예) Sir → "섭"  ⇒  "써"
       J.A.R.V.I.S. → "자비스" / CPU → "씨피유" / HUD → "허드"
   ============================================================ */
const PHONETIC = [
  [/J\.?\s?A\.?\s?R\.?\s?V\.?\s?I\.?\s?S\.?/gi, '자비스'],
  [/\bSir\b/gi, '써'],
  [/\bMadam\b/gi, '마담'],
  [/\bVERONICA\b/gi, '베로니카'],
  [/E\.?\s?D\.?\s?I\.?\s?T\.?\s?H\.?/gi, '이디스'],
  [/\bCPU\b/gi, '씨피유'],
  [/\bGPU\b/gi, '지피유'],
  [/\bMEM\b/gi, '메모리'],
  [/\bRAM\b/gi, '램'],
  [/\bNET\b/gi, '네트'],
  [/\bHUD\b/gi, '허드'],
  [/\bAI\b/gi, '에이아이'],
  [/\bAPI\b/gi, '에이피아이'],
  [/\bOS\b/gi, '오에스'],
  [/\bFPS\b/gi, '에프피에스'],
  [/\bRTT\b/gi, '알티티'],
  [/\bLTE\b/gi, '엘티이'],
  [/\b5G\b/gi, '파이브지'],
  [/\b4G\b/gi, '포지'],
  [/\bLEO\b/gi, '레오'],
  [/\bSATS?\b/gi, '새틀라이트'],
  [/\bISL\b/gi, '아이에스엘'],
  [/\bOK\b/g, '오케이'],
];

export function normalizeKo(text) {
  let s = String(text || '');
  for (const [re, to] of PHONETIC) s = s.replace(re, to);
  // 남은 영문 약어가 한국어 음성에 섞이지 않게 정리
  return s.replace(/\s+/g, ' ').trim();
}

const isKoLang = (l) => /^ko/i.test(String(l || ''));

const FEMALE = /female|여성|heami|heami|sunhi|zira|yuna|sora|kyuri|samantha|victoria|karen|moira|tessa|fiona|susan|hazel|aria|jenny|michelle/i;
const MALE = /male|남성|ryan|daniel|george|arthur|guy|alex|fred|oliver|thomas|james|david|mark|brian|christopher|eric|gordon/i;

function normLang(l) { return String(l || '').toLowerCase().replace('_', '-'); }

function scoreVoice(v, profile) {
  let s = 0;
  const name = v.name || '';
  const lang = normLang(v.lang);
  if (profile === 'en' || profile === 'movie') {
    if (lang.startsWith('en-gb')) s += 120;
    else if (lang.startsWith('en-au')) s += 70;
    else if (lang.startsWith('en')) s += 45;
  } else if (profile === 'ko') {
    if (lang.startsWith('ko')) s += 120;
    else if (lang.startsWith('en')) s += 8;
  } else {
    if (lang.startsWith('ko')) s += 60;
    else if (lang.startsWith('en-gb')) s += 30;
    else if (lang.startsWith('en')) s += 16;
  }
  if (MALE.test(name)) s += 26;
  if (FEMALE.test(name)) s -= 26;
  if (/premium|enhanced|natural|neural|wavenet/i.test(name)) s += 14;
  if (/google/i.test(name)) s += 9;
  if (v.localService) s += 6;
  if (v.default) s += 3;
  return s;
}

export function createVoice({ onStart, onEnd, onBoundary, onLevel, onError } = {}) {
  const synth = window.speechSynthesis;
  const supported = !!synth;
  let voices = [];
  let profile = 'ko';
  let deviceVoiceURI = '';
  let pitch = 0.92;
  let rate = 0.95;
  let speaking = false;
  let token = 0;
  let queue = [];
  let levelTimer = null;
  let fallbackTimer = null;
  let guardTimer = null;      // cancel() 뒤 paused 로 굳는 크롬 버그 감시
  let lastError = '';         // 마지막 발화 오류(진단용)
  let unlocked = false;       // 사용자 제스처 안에서 엔진을 깨웠는지

  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices() || [];
  }
  if (synth) {
    loadVoices();
    synth.addEventListener('voiceschanged', loadVoices);
    // 일부 브라우저는 늦게 채운다
    setTimeout(loadVoices, 400);
    setTimeout(loadVoices, 1500);
  }

  function listVoices() {
    if (!voices.length) loadVoices();
    const p = PROFILE[profile] || PROFILE.ko;
    const matched = voices.slice().sort((a, b) => scoreVoice(b, profile) - scoreVoice(a, profile));
    if (p.lang) {
      const sameLang = matched.filter((v) => normLang(v.lang).startsWith(p.lang.slice(0, 2)));
      if (sameLang.length) return sameLang;
    }
    return matched;
  }

  function pickVoice() {
    if (!voices.length) loadVoices();
    if (deviceVoiceURI) {
      const hit = voices.find((v) => v.voiceURI === deviceVoiceURI);
      if (hit) return hit;
    }
    const list = listVoices();
    return list[0] || null;
  }

  /* 발화 언어에 맞는 음성을 고른다 — 한국어 음성에게 영어를 읽히지 않게 */
  function scoreFor(v, lang) {
    const l = normLang(lang), vl = normLang(v.lang);
    let s = 0;
    if (vl === l) s += 60;
    else if (vl.slice(0, 2) === l.slice(0, 2)) s += 30;
    if (l.startsWith('en') && vl.startsWith('en-gb')) s += 24;
    if (l.startsWith('en') && vl.startsWith('en-us')) s += 12;
    if (MALE.test(v.name)) s += 10;
    if (FEMALE.test(v.name)) s -= 10;
    if (/google|premium|enhanced|neural|natural/i.test(v.name)) s += 6;
    if (v.localService) s += 3;
    if (v.default) s += 2;
    return s;
  }
  function pickVoiceFor(lang) {
    if (!voices.length) loadVoices();
    const l = normLang(lang || '');
    if (!l) return pickVoice();
    if (deviceVoiceURI) {
      const hit = voices.find((v) => v.voiceURI === deviceVoiceURI);
      if (hit && normLang(hit.lang).slice(0, 2) === l.slice(0, 2)) return hit;
    }
    const pre = l.slice(0, 2);
    const pool = voices.filter((v) => normLang(v.lang).startsWith(pre));
    // 그 언어 음성이 없으면 다른 언어 음성을 억지로 붙이지 않는다 —
    // 엔진이 u.lang 대로 고르게 두고, 실패하면 번역문 폴백으로 넘어간다.
    if (!pool.length) return null;
    return pool.sort((a, b) => scoreFor(a, lang) - scoreFor(b, lang))[pool.length - 1];
  }

  function clean(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_#>`~]/g, '')
      .replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function chunk(text, max) {
    const parts = [];
    let rest = text;
    while (rest.length > max) {
      let cut = -1;
      const window = rest.slice(0, max);
      const m = window.match(/.*[.!?。？！\n,，·]\s*/);
      if (m && m[0].length > max * 0.4) cut = m[0].length;
      if (cut < 0) {
        const space = window.lastIndexOf(' ');
        cut = space > max * 0.5 ? space : max;
      }
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) parts.push(rest);
    return parts.filter(Boolean);
  }

  /* 말소리 엔벨로프 — TTS 경계 이벤트와 음절 리듬으로 파형·코어를 흔든다 */
  function runLevel() {
    stopLevel();
    let phase = 0;
    levelTimer = setInterval(() => {
      phase += 0.16;
      const syll = 0.5 + 0.28 * Math.sin(phase * 5.1) + 0.22 * Math.sin(phase * 11.7 + 1.3);
      const phrase = 0.55 + 0.45 * Math.sin(phase * 0.8);
      const v = Math.max(0, Math.min(1, syll * phrase + Math.random() * 0.12));
      if (onLevel) onLevel(v);
    }, 55);
  }
  function stopLevel() {
    if (levelTimer) clearInterval(levelTimer);
    levelTimer = null;
    if (onLevel) onLevel(0);
  }

  function burst() {
    if (!speaking) return;
    if (onLevel) onLevel(0.85 + Math.random() * 0.15);
    if (onBoundary) onBoundary();
  }

  /* ============================================================
     안드로이드 크롬 비동기 발화 대책 (v1.1.6)
     · unlock()  — 사용자 제스처 안에서 무음 발화로 엔진을 깨운다
     · resume()  — cancel() 뒤 paused 로 굳는 크롬 버그 해제
     · kick      — onstart 가 오지 않고 엔진이 놀면 1회 재발화
     · fallback  — 영어 음성이 없거나 onerror(언어 없음)면 한국어 번역문으로
     ============================================================ */
  function voiceAvailable(lang) {
    if (!voices.length) loadVoices();
    if (!voices.length) return true;        // 목록을 아직 못 받음 — 판단 보류
    const pre = normLang(lang).slice(0, 2);
    if (!pre) return true;
    return voices.some((v) => normLang(v.lang).startsWith(pre));
  }

  function startGuard() {
    stopGuard();
    guardTimer = setInterval(() => {
      if (!synth || !speaking) return;
      try { if (synth.paused) synth.resume(); } catch (e) {}
    }, 800);
  }
  function stopGuard() {
    if (guardTimer) clearInterval(guardTimer);
    guardTimer = null;
  }

  function speakChunks(parts, myToken, opts, state) {
    if (myToken !== token) return;
    if (!parts.length) { finish(); return; }
    const text = parts.shift();
    const u = new SpeechSynthesisUtterance(text);
    const p = PROFILE[profile] || PROFILE.ko;
    const lang = (opts && opts.lang) || p.lang || 'ko-KR';
    const v = pickVoiceFor(lang);
    if (v) u.voice = v;
    u.lang = v && normLang(v.lang).slice(0, 2) === normLang(lang).slice(0, 2) ? v.lang : lang;
    u.pitch = pitch;
    u.rate = rate;
    u.volume = 1;

    let advanced = false;
    let started = false;
    let kick = null;
    const next = () => {
      if (advanced) return;
      advanced = true;
      clearTimeout(kick);
      if (myToken !== token) return;
      speakChunks(parts, myToken, opts, state);
    };

    /* 언어·음성이 없어 엔진이 거절하면 한국어 번역문으로 한 번 다시 읽는다 */
    const toFallback = () => {
      if (!state || !state.fallback || advanced) return false;
      const fb = state.fallback;
      state.fallback = '';
      advanced = true;
      clearTimeout(kick);
      startSpeech(fb, { lang: 'ko-KR', fallbackText: '' }, 2);
      return true;
    };

    u.onstart = () => {
      started = true;
      clearTimeout(kick);
      if (onStart) onStart(text);
    };
    u.onboundary = (e) => {
      if (e && e.name && e.name !== 'word' && e.name !== 'sentence') return;
      burst();
    };
    u.onend = next;
    u.onerror = (e) => {
      const er = String((e && e.error) || 'unknown');
      lastError = er;
      // 사용자가 취소했거나 다음 발화로 교체된 경우는 오류가 아니다
      if (/interrupt|cancel|abort/i.test(er)) { next(); return; }
      if (onError) onError(er, lang);
      if (!isKoLang(lang) && /lang|voice|synthe/i.test(er) && toFallback()) return;
      next();
    };

    // onend 가 오지 않는 브라우저 대비
    const est = Math.max(1200, text.length * 145 / Math.max(0.7, rate));
    fallbackTimer = setTimeout(next, est + 2500);

    // 발화가 아예 시작되지 않고 엔진이 놀고 있으면 1회 다시 건다 (안드로이드 크롬 무음 대책)
    kick = setTimeout(() => {
      if (myToken !== token || started || advanced) return;
      try { if (synth.paused) synth.resume(); } catch (e) {}
      if (synth.speaking || synth.pending) return;
      if (state && state.kicked) return;
      if (state) state.kicked = true;
      try { synth.speak(u); } catch (e) { next(); }
    }, 1400);

    try {
      if (synth.paused) synth.resume();      // cancel 직후 paused 로 굳는 크롬 버그
      synth.speak(u);
    } catch (e) { next(); }
  }

  function startSpeech(rawText, opts, attempt) {
    const o = opts || {};
    const p = PROFILE[profile] || PROFILE.ko;
    let lang = (o.lang && String(o.lang)) || p.lang || 'ko-KR';
    let body = String(rawText || '');
    let fallbackText = String(o.fallbackText || '');
    // 기기에 요청 언어 음성이 아예 없으면 처음부터 번역문으로 읽는다
    if (!isKoLang(lang) && fallbackText && attempt === 1 && !voiceAvailable(lang)) {
      body = fallbackText;
      fallbackText = '';
      lang = 'ko-KR';
    }
    let t = clean(body);
    if (isKoLang(lang)) t = normalizeKo(t);
    if (!t) { if (onEnd) onEnd(); return false; }
    try { synth.cancel(); } catch (e) {}
    token++;
    const my = token;
    speaking = true;
    startGuard();
    runLevel();
    const state = { fallback: isKoLang(lang) ? '' : fallbackText, kicked: false };
    try { if (synth.paused) synth.resume(); } catch (e) {}
    speakChunks(chunk(t, 160), my, Object.assign({}, o, { lang }), state);
    return true;
  }

  function finish() {
    speaking = false;
    stopLevel();
    stopGuard();
    if (fallbackTimer) clearTimeout(fallbackTimer);
    fallbackTimer = null;
    if (onEnd) onEnd();
  }

  return {
    get supported() { return supported; },
    get speaking() { return speaking; },
    get voices() { if (!voices.length) loadVoices(); return voices; },
    listVoices,
    allVoices() { if (!voices.length) loadVoices(); return voices.slice(); },
    normalize: normalizeKo,
    setProfile(p) { profile = PROFILE[p] ? p : 'ko'; },
    setDeviceVoice(uri) { deviceVoiceURI = uri || ''; },
    setPitch(v) { pitch = Math.max(0.5, Math.min(1.6, v)); },
    setRate(v) { rate = Math.max(0.5, Math.min(1.6, v)); },
    currentVoice() { const v = pickVoice(); return v ? v.name : ''; },
    voiceAvailable,
    get unlocked() { return unlocked; },
    get lastError() { return lastError; },

    /* 첫 사용자 제스처에서 한 번 호출 — 안드로이드 크롬은 제스처 밖의 TTS 를 막는다 */
    unlock() {
      if (!synth) return false;
      try {
        if (synth.paused) synth.resume();
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        u.rate = 10;
        u.lang = 'ko-KR';
        u.onend = () => {};
        u.onerror = () => {};
        synth.speak(u);
        unlocked = true;
        return true;
      } catch (e) { return false; }
    },

    speak(text, opts) {
      if (!supported) { if (onEnd) onEnd(); return false; }
      return startSpeech(text, opts || {}, 1);
    },

    cancel(quiet) {
      token++;
      queue = [];
      stopGuard();
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = null;
      try { if (synth) synth.cancel(); } catch (e) {}
      if (speaking) {
        speaking = false;
        stopLevel();
        if (!quiet && onEnd) onEnd();
      }
    },
  };
}
