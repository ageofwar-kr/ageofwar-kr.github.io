/* ============================================================
   J.A.R.V.I.S. — 음성 엔진 (TTS)
   폴 베타니 오리지널 자비스 톤 분석을 반영한 프로파일:
   · 차분한 템포 0.95x · 중저음 피치 0.92 · 또박또박한 자음
   · en-GB British RP / 한국어 차분한 남성 음성 자동 선택
   ============================================================ */

const PROFILE = {
  ko: { lang: 'ko-KR', pitch: 0.92, rate: 0.95 },
  en: { lang: 'en-GB', pitch: 0.92, rate: 0.94 },
  auto: { lang: '', pitch: 0.92, rate: 0.95 },
};

const FEMALE = /female|여성|heami|heami|sunhi|zira|yuna|sora|kyuri|samantha|victoria|karen|moira|tessa|fiona|susan|hazel|aria|jenny|michelle/i;
const MALE = /male|남성|ryan|daniel|george|arthur|guy|alex|fred|oliver|thomas|james|david|mark|brian|christopher|eric|gordon/i;

function normLang(l) { return String(l || '').toLowerCase().replace('_', '-'); }

function scoreVoice(v, profile) {
  let s = 0;
  const name = v.name || '';
  const lang = normLang(v.lang);
  if (profile === 'en') {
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

export function createVoice({ onStart, onEnd, onBoundary, onLevel } = {}) {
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

  function speakChunks(parts, myToken, opts) {
    if (myToken !== token) return;
    if (!parts.length) { finish(); return; }
    const text = parts.shift();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) u.voice = v;
    const p = PROFILE[profile] || PROFILE.ko;
    const lang = (opts && opts.lang) || (v && v.lang) || p.lang || 'ko-KR';
    u.lang = lang;
    u.pitch = pitch;
    u.rate = rate;
    u.volume = 1;

    let advanced = false;
    const next = () => {
      if (advanced) return;
      advanced = true;
      if (myToken !== token) return;
      speakChunks(parts, myToken, opts);
    };

    u.onstart = () => { if (onStart) onStart(text); };
    u.onboundary = (e) => {
      if (e && e.name && e.name !== 'word' && e.name !== 'sentence') return;
      burst();
    };
    u.onend = next;
    u.onerror = next;
    // onend가 오지 않는 브라우저 대비
    const est = Math.max(1200, text.length * 145 / Math.max(0.7, rate));
    fallbackTimer = setTimeout(next, est + 2500);

    try { synth.speak(u); } catch (e) { next(); }
  }

  function finish() {
    speaking = false;
    stopLevel();
    if (fallbackTimer) clearTimeout(fallbackTimer);
    fallbackTimer = null;
    if (onEnd) onEnd();
  }

  return {
    get supported() { return supported; },
    get speaking() { return speaking; },
    get voices() { if (!voices.length) loadVoices(); return voices; },
    listVoices,
    setProfile(p) { profile = PROFILE[p] ? p : 'ko'; },
    setDeviceVoice(uri) { deviceVoiceURI = uri || ''; },
    setPitch(v) { pitch = Math.max(0.5, Math.min(1.6, v)); },
    setRate(v) { rate = Math.max(0.5, Math.min(1.6, v)); },
    currentVoice() { const v = pickVoice(); return v ? v.name : ''; },

    speak(text, opts) {
      if (!supported) { if (onEnd) onEnd(); return false; }
      const t = clean(text);
      if (!t) { if (onEnd) onEnd(); return false; }
      this.cancel(true);
      token++;
      const my = token;
      speaking = true;
      runLevel();
      speakChunks(chunk(t, 160), my, opts || {});
      return true;
    },

    cancel(quiet) {
      token++;
      queue = [];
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
