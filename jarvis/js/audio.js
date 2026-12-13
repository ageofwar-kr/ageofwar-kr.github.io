/* ============================================================
   J.A.R.V.I.S. — 오디오 엔진
   WebAudio 합성 효과음 + HUD 무전 필터 체인 + 마이크 분석기
   외부 음원 파일 없이 전부 실시간 합성한다.
   ============================================================ */

export function createAudio() {
  let ctx = null;
  let master = null;
  let analyser = null;        // 마스터 출력 탭 — MP3·효과음의 실제 파형
  let levelData = null;
  let hudIn = null;      // 효과음 → HUD 필터 체인 입력
  let wet = null;
  let enabled = true;
  let hudFx = true;
  let micStream = null;
  let micAnalyser = null;
  let micData = null;
  let bed = null;
  let noiseBuf = null;

  let allowed = false;
  function ensure() {
    if (ctx) return ctx, true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;

    // ---- HUD 무전 필터 체인 ----
    hudIn = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 80; hp.Q.value = 0.7;

    const pres = ctx.createBiquadFilter();
    pres.type = 'peaking'; pres.frequency.value = 3200; pres.Q.value = 1.1; pres.gain.value = 3.5;

    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf'; shelf.frequency.value = 7000; shelf.gain.value = -2;

    const conv = ctx.createConvolver();
    conv.buffer = impulse(1.1, 2.6);

    wet = ctx.createGain();
    wet.gain.value = 0.16;

    const dry = ctx.createGain();
    dry.gain.value = 1;

    hudIn.connect(hp);
    hp.connect(pres);
    pres.connect(shelf);
    shelf.connect(dry);
    shelf.connect(conv);
    conv.connect(wet);
    dry.connect(master);
    wet.connect(master);
    master.connect(ctx.destination);

    /* v1.1.7: 마스터 출력에 분석기를 물려 실제 음성 파형을 계기로 보낸다 */
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.72;
    levelData = new Uint8Array(analyser.fftSize);
    master.connect(analyser);
    return true;
  }

  /* 실제 출력 레벨 (RMS 0..1) */
  function level() {
    if (!analyser) return 0;
    if (!levelData || levelData.length !== analyser.fftSize) levelData = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(levelData);
    let sum = 0;
    for (let i = 0; i < levelData.length; i++) {
      const v = (levelData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / levelData.length) * 4.6);
  }

  /* 짧은 룸 리버브 임펄스 */
  function impulse(seconds, decay) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * 0.6;
      }
      // 초기 반사
      for (let k = 0; k < 6; k++) {
        const idx = Math.floor(rate * (0.01 + k * 0.013));
        if (idx < len) d[idx] += (Math.random() * 2 - 1) * 0.5 * Math.pow(0.72, k);
      }
    }
    return buf;
  }

  function noise(seconds) {
    if (!noiseBuf) {
      const rate = ctx.sampleRate;
      const len = Math.floor(rate * 2);
      noiseBuf = ctx.createBuffer(1, len, rate);
      const d = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.2;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    return src;
  }

  function out(node) {
    if (!ctx) return;
    if (hudFx) node.connect(hudIn); else node.connect(master);
  }

  function env(g, t0, a, d, peak) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  function tone({ type = 'sine', freq = 440, to = null, dur = 0.18, gain = 0.09, delay = 0, detune = 0 }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    if (detune) o.detune.value = detune;
    o.connect(g);
    out(g);
    env(g, t0, 0.012, dur, gain);
    o.start(t0);
    o.stop(t0 + dur + 0.06);
  }

  /* ---------------- 효과음 ---------------- */
  const SFX = {
    click() {
      tone({ type: 'triangle', freq: 1480, to: 1980, dur: 0.05, gain: 0.045 });
      tone({ type: 'sine', freq: 620, dur: 0.06, gain: 0.03 });
    },
    type() {
      tone({ type: 'sine', freq: 2100 + Math.random() * 300, dur: 0.025, gain: 0.012 });
    },
    scan() {
      tone({ type: 'sawtooth', freq: 260, to: 2400, dur: 0.34, gain: 0.030 });
      tone({ type: 'sine', freq: 1200, to: 2600, dur: 0.3, gain: 0.016, delay: 0.04 });
    },
    chime() {
      // 자비스 시그니처 2음 — 맑고 절제된 상승 비프
      tone({ type: 'sine', freq: 1174.7, dur: 0.5, gain: 0.055 });
      tone({ type: 'triangle', freq: 1174.7, dur: 0.4, gain: 0.018 });
      tone({ type: 'sine', freq: 1567.98, dur: 0.75, gain: 0.05, delay: 0.13 });
      tone({ type: 'triangle', freq: 3135.96, dur: 0.35, gain: 0.012, delay: 0.13 });
    },
    chimeDown() {
      tone({ type: 'sine', freq: 1567.98, dur: 0.4, gain: 0.04 });
      tone({ type: 'sine', freq: 1046.5, dur: 0.6, gain: 0.04, delay: 0.11 });
    },
    boot() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      // 상승 저음
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(48, t0);
      o.frequency.exponentialRampToValueAtTime(150, t0 + 1.5);
      o.connect(g); out(g);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.075, t0 + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);
      o.start(t0); o.stop(t0 + 2);

      // 공기 스캔 노이즈
      const n = noise();
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.setValueAtTime(300, t0);
      f.frequency.exponentialRampToValueAtTime(5200, t0 + 1.4);
      f.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.exponentialRampToValueAtTime(0.05, t0 + 0.7);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.7);
      n.connect(f); f.connect(ng); out(ng);
      n.start(t0); n.stop(t0 + 1.8);
    },
    power() {
      tone({ type: 'sine', freq: 320, to: 110, dur: 0.5, gain: 0.05 });
      tone({ type: 'triangle', freq: 880, to: 440, dur: 0.3, gain: 0.02 });
    },
    alert() {
      if (!ctx) return;
      [0, 0.26, 0.52].forEach((d) => {
        tone({ type: 'square', freq: 740, dur: 0.11, gain: 0.028, delay: d });
        tone({ type: 'square', freq: 560, dur: 0.11, gain: 0.022, delay: d + 0.12 });
      });
    },
    error() {
      tone({ type: 'square', freq: 220, to: 150, dur: 0.26, gain: 0.035 });
    },
    listen() {
      tone({ type: 'sine', freq: 1320, to: 1620, dur: 0.16, gain: 0.04 });
      tone({ type: 'sine', freq: 2640, dur: 0.1, gain: 0.01, delay: 0.02 });
    },
  };

  /* ============================================================
     음성 음원(MP3) 재생 — 오리지널 자비스 음성 팩
     WebAudio 합성음과 별개로 HTMLAudioElement 로 재생한다.
     (TTS 와 마찬가지로 '효과음' 토글에는 영향을 받지 않는다)
     ============================================================ */
  let clipEl = null;
  const liveNodes = [];     // 재생 중인 원소의 WebAudio 노드 (끝나면 정리)

  /* MP3 를 WebAudio 그래프에 물려 분석기·마스터로 보낸다 (실패하면 기존 방식 유지) */
  function routeClip(el, volume) {
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      const src = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, volume));
      src.connect(gain);
      gain.connect(master);
      liveNodes.push({ src, gain });
      while (liveNodes.length > 6) {
        const n = liveNodes.shift();
        try { n.src.disconnect(); n.gain.disconnect(); } catch (e) {}
      }
      el.volume = 1;   // WebAudio 경유 시 el.volume 은 무시된다
      return true;
    } catch (e) {
      return false;
    }
  }

  function prefetchClips(names) {
    if (!names || !names.length) return;
    /* v1.1.7: 재생은 매번 새 원소로 하므로, 미리 받아 HTTP 캐시만 데워 둔다 */
    names.forEach((n) => {
      try { fetch('audio/' + n + '.mp3', { cache: 'force-cache' }).catch(() => {}); } catch (e) {}
    });
  }

  function stopClip() {
    if (!clipEl) return;
    const a = clipEl;
    clipEl = null;
    try { a.onended = null; a.onerror = null; a.pause(); a.currentTime = 0; } catch (e) {}
  }

  function playClip(name, opts) {
    const o = opts || {};
    stopClip();
    return new Promise((resolve) => {
      let a;
      const vol = typeof o.volume === 'number' ? o.volume : 0.95;
      try {
        /* v1.1.7: 끝난 원소를 재사용하면 재생이 즉시 끝나는 경우가 있어 매번 새로 만든다 */
        a = new Audio('audio/' + name + '.mp3');
        a.preload = 'auto';
        a.volume = vol;
      } catch (e) { resolve(false); return; }
      /* v1.1.7: 실제 파형 계기를 위해 WebAudio 로 라우팅 */
      routeClip(a, vol);
      clipEl = a;
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        if (clipEl === a) clipEl = null;
        if (o.onend) { try { o.onend(ok); } catch (e) {} }
        resolve(ok);
      };
      a.onended = () => done(true);
      a.onerror = () => done(false);
      try { a.currentTime = 0; } catch (e) {}
      let p;
      try { p = a.play(); } catch (e) { done(false); return; }
      if (p && typeof p.catch === 'function') p.catch(() => done(false));
    });
  }

  /* 앰비언스 드론은 v1.1.1에서 제거 — 대기 중에는 완전 무음(정적) 유지 */

  /* TTS 발화 중 아주 옅은 통신 잡음 — HUD 질감 */
  function speechBed(on) {
    if (!ctx || !enabled) return;
    if (on) {
      if (bed) return;
      const n = noise();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      n.connect(bp); bp.connect(g); out(g);
      n.start();
      g.gain.exponentialRampToValueAtTime(0.012, ctx.currentTime + 0.3);
      bed = { n, g };
    } else if (bed) {
      const b = bed; bed = null;
      try {
        b.g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
        setTimeout(() => { try { b.n.stop(); } catch (e) {} }, 600);
      } catch (e) {}
    }
  }

  /* ---------------- 마이크 ---------------- */
  async function startMic() {
    if (!ensure()) throw new Error('no_web_audio');
    if (ctx.state === 'suspended') await ctx.resume();
    if (micAnalyser) return micAnalyser;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no_getusermedia');
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const src = ctx.createMediaStreamSource(micStream);
    micAnalyser = ctx.createAnalyser();
    micAnalyser.fftSize = 1024;
    micAnalyser.smoothingTimeConstant = 0.72;
    src.connect(micAnalyser);
    micData = new Uint8Array(micAnalyser.frequencyBinCount);
    return micAnalyser;
  }

  function stopMic() {
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
    }
    micAnalyser = null;
    micData = null;
  }

  function micLevel() {
    if (!micAnalyser) return 0;
    micAnalyser.getByteTimeDomainData(micData);
    let sum = 0;
    for (let i = 0; i < micData.length; i++) {
      const v = (micData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / micData.length) * 4.5);
  }

  return {
    unlock() {
      allowed = true;
      if (!ensure()) return false;
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    },
    setEnabled(v) {
      enabled = !!v;
      if (master) master.gain.value = enabled ? 0.9 : 0;
      if (!enabled) speechBed(false);
    },
    setHudFx(v) { hudFx = !!v; },
    sfx(name) {
      if (!enabled || !ctx || !allowed) return;
      if (ctx.state === 'suspended') ctx.resume();
      const f = SFX[name];
      if (f) { try { f(); } catch (e) {} }
    },
    playClip,
    stopClip,
    prefetchClips,
    get clipPlaying() { return !!clipEl; },
    get clipRemaining() {
      if (!clipEl) return 0;
      const d = clipEl.duration;
      if (!d || isNaN(d)) return 1500;
      return Math.max(0, (d - clipEl.currentTime) * 1000);
    },
    speechBed,
    startMic,
    stopMic,
    micLevel,
    level,
    getAnalyser() { return analyser; },
    getMicAnalyser() { return micAnalyser; },
    get state() { return ctx ? ctx.state : 'none'; },
    get enabled() { return enabled; },
  };
}
