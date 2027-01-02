/* ============================================================================
 * 레일D v1.0 — audio.js  (Web Audio API 오리지널 신스)
 *  - 오리지널 유로비트풍 BGM (150 BPM) : 4-on-floor 킥 · 베이스 · 리드 아르페지오
 *  - 철컥철컥 레일 조인트 · 드리프트 마찰 · 경적 · 건널목 땡땡 · 부스트 · 충격
 * ==========================================================================*/
(function () {
  'use strict';
  var A = {
    ctx: null, master: null, bgmBus: null, sfxBus: null, noiseBuf: null,
    sfxOn: true, bgmOn: true, bgmSteps: 0, sfxCalls: 0,
    _timer: null, _step: 0, _nextT: 0, _drift: null, _boostLoop: null
  };
  var BPM = 150, STEP = 60 / BPM / 4; // 16분음표 = 0.1s

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  function makeNoise(ctx) {
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    var s = 12345;
    for (var i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    return buf;
  }

  A.init = function () {
    if (A.ctx) { try { if (A.ctx.state === 'suspended') A.ctx.resume(); } catch (e) { } return true; }
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      var ctx = new Ctx();
      A.ctx = ctx;
      A.master = ctx.createGain(); A.master.gain.value = 0.62;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.16;
      A.master.connect(comp); comp.connect(ctx.destination);
      A.bgmBus = ctx.createGain(); A.bgmBus.gain.value = 0.5; A.bgmBus.connect(A.master);
      A.sfxBus = ctx.createGain(); A.sfxBus.gain.value = 0.85; A.sfxBus.connect(A.master);
      A.noiseBuf = makeNoise(ctx);
      // 연속 사운드(드리프트 마찰 / 부스트 굉음) 노드 준비
      setupLoops();
      if (A.bgmOn) startBgm();
      return true;
    } catch (e) { A.ctx = null; return false; }
  };

  function setupLoops() {
    var ctx = A.ctx;
    try {
      // 드리프트: 대역 통과 노이즈 + 낮은 톱니
      var src = ctx.createBufferSource(); src.buffer = A.noiseBuf; src.loop = true;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 1.1;
      var g = ctx.createGain(); g.gain.value = 0;
      src.connect(bp); bp.connect(g); g.connect(A.sfxBus); src.start();
      var osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 92;
      var og = ctx.createGain(); og.gain.value = 0; osc.connect(og); og.connect(A.sfxBus); osc.start();
      A._drift = { src: src, bp: bp, g: g, osc: osc, og: og };

      // 부스트: 노이즈 굉음 + 상승 톱니
      var bsrc = ctx.createBufferSource(); bsrc.buffer = A.noiseBuf; bsrc.loop = true;
      var bbp = ctx.createBiquadFilter(); bbp.type = 'bandpass'; bbp.frequency.value = 500; bbp.Q.value = 0.8;
      var bg = ctx.createGain(); bg.gain.value = 0;
      bsrc.connect(bbp); bbp.connect(bg); bg.connect(A.sfxBus); bsrc.start();
      var bosc = ctx.createOscillator(); bosc.type = 'sawtooth'; bosc.frequency.value = 70;
      var bog = ctx.createGain(); bog.gain.value = 0; bosc.connect(bog); bog.connect(A.sfxBus); bosc.start();
      A._boostLoop = { bp: bbp, g: bg, osc: bosc, og: bog };
    } catch (e) { }
  }

  /* ------------------------------ BGM ------------------------------ */
  var PROG = [
    { root: 45, arp: [69, 72, 76, 81], mel: [76, 0, 76, 0, 79, 0, 76, 0, 74, 0, 72, 0, 76, 0, 79, 0], chord: [57, 60, 64] }, // Am
    { root: 41, arp: [65, 69, 72, 77], mel: [72, 0, 72, 0, 74, 0, 72, 0, 69, 0, 72, 0, 74, 0, 77, 0], chord: [53, 57, 60] }, // F
    { root: 48, arp: [72, 76, 79, 84], mel: [79, 0, 79, 0, 76, 0, 79, 0, 81, 0, 79, 0, 76, 0, 84, 0], chord: [60, 64, 67] }, // C
    { root: 43, arp: [67, 71, 74, 79], mel: [74, 0, 74, 0, 76, 0, 79, 0, 83, 0, 81, 0, 79, 0, 81, 0], chord: [55, 59, 62] }  // G
  ];
  var BASS_PAT = [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 7, 12, 7];

  function envGain(t, peak, a, d, sustain, rel) {
    var g = A.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t + a + d);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + rel);
    return g;
  }

  function kick(t) {
    var ctx = A.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    o.connect(g); g.connect(A.bgmBus); o.start(t); o.stop(t + 0.2);
  }
  function snare(t) {
    var ctx = A.ctx;
    var s = ctx.createBufferSource(); s.buffer = A.noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.8;
    var g = ctx.createGain(); g.gain.setValueAtTime(0.42, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    s.connect(f); f.connect(g); g.connect(A.bgmBus); s.start(t, Math.random()); s.stop(t + 0.15);
    var o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    og.gain.setValueAtTime(0.25, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(og); og.connect(A.bgmBus); o.start(t); o.stop(t + 0.11);
  }
  function hat(t, open) {
    var ctx = A.ctx, s = ctx.createBufferSource(); s.buffer = A.noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
    var g = ctx.createGain(); var dur = open ? 0.13 : 0.035;
    g.gain.setValueAtTime(open ? 0.2 : 0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(A.bgmBus); s.start(t, Math.random()); s.stop(t + dur + 0.01);
  }
  function bass(t, freq) {
    var ctx = A.ctx, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.09); f.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.006); g.gain.exponentialRampToValueAtTime(0.06, t + 0.095);
    o.connect(f); f.connect(g); g.connect(A.bgmBus); o.start(t); o.stop(t + 0.11);
  }
  function arp(t, freq, accent) {
    var ctx = A.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = freq; o.detune.value = -7;
    o2.type = 'sawtooth'; o2.frequency.value = freq; o2.detune.value = 9;
    f.type = 'lowpass'; f.frequency.value = accent ? 3600 : 2200; f.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(accent ? 0.17 : 0.11, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(A.bgmBus); o.start(t); o2.start(t); o.stop(t + 0.1); o2.stop(t + 0.1);
  }
  function lead(t, freq) {
    var ctx = A.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = -10;
    o2.type = 'square'; o2.frequency.value = freq * 1.005; o2.detune.value = 8;
    f.type = 'lowpass'; f.frequency.value = 4200; f.Q.value = 2.5;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.13, t + 0.008); g.gain.exponentialRampToValueAtTime(0.04, t + 0.06); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(A.bgmBus); o.start(t); o2.start(t); o.stop(t + 0.12); o2.stop(t + 0.12);
  }
  function stab(t, chord) {
    var ctx = A.ctx;
    chord.forEach(function (n) {
      var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = midi(n + 12); o.detune.value = (Math.random() - 0.5) * 14;
      f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.5); f.Q.value = 1;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.085, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      o.connect(f); f.connect(g); g.connect(A.bgmBus); o.start(t); o.stop(t + 0.6);
    });
  }

  function scheduleStep(step, t) {
    var bar = Math.floor(step / 16) % 4, s = step % 16;
    var ch = PROG[bar];
    if (s === 0) stab(t, ch.chord);
    if (s % 4 === 0) kick(t);
    if (s === 4 || s === 12) snare(t);
    if (s % 2 === 0) hat(t, s % 4 === 2);
    bass(t, midi(ch.root + BASS_PAT[s]));
    if (s % 2 === 0 || step % 64 >= 48) arp(t, midi(ch.arp[s % 4] + (s % 8 === 6 ? 12 : 0)), s % 4 === 0);
    var mn = ch.mel[s];
    if (mn) lead(t, midi(mn));
    // 2마디마다 상승 스위프 필
    if (step % 32 === 28) {
      var ctx = A.ctx, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(2400, t + 0.4);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.36); g.gain.exponentialRampToValueAtTime(0.001, t + 0.41);
      o.connect(g); g.connect(A.bgmBus); o.start(t); o.stop(t + 0.42);
    }
  }

  function startBgm() {
    if (!A.ctx || A._timer) return;
    A._nextT = A.ctx.currentTime + 0.08;
    A._timer = setInterval(function () {
      try {
        if (!A.ctx || !A.bgmOn) return;
        if (A.ctx.state === 'suspended') return;
        var now = A.ctx.currentTime;
        if (A._nextT < now - 0.5) A._nextT = now + 0.05;
        while (A._nextT < now + 0.18) {
          scheduleStep(A._step, A._nextT);
          A._step++; A.bgmSteps++;
          A._nextT += STEP;
        }
      } catch (e) { }
    }, 40);
  }
  function stopTimer() { if (A._timer) { clearInterval(A._timer); A._timer = null; } }

  A.setBgm = function (on) {
    A.bgmOn = !!on;
    if (A.bgmBus) A.bgmBus.gain.setTargetAtTime(A.bgmOn ? 0.5 : 0, A.ctx.currentTime, 0.05);
    if (A.bgmOn) startBgm();
  };
  A.setSfx = function (on) {
    A.sfxOn = !!on;
    if (A.sfxBus) A.sfxBus.gain.setTargetAtTime(A.sfxOn ? 0.85 : 0, A.ctx.currentTime, 0.04);
  };

  /* ------------------------------ SFX ------------------------------ */
  function sfxOk() { return A.ctx && A.sfxOn && A.ctx.state !== 'closed'; }
  function noiseHit(t, dur, type, freq, q, gain, freqEnd) {
    var ctx = A.ctx, s = ctx.createBufferSource(); s.buffer = A.noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    var g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(A.sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  function tone(t, dur, type, f0, f1, gain) {
    var ctx = A.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.setValueAtTime(gain, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(A.sfxBus); o.start(t); o.stop(t + dur + 0.03);
  }

  // 철컥철컥 — 레일 조인트
  A.clack = function (intensity) {
    if (!sfxOk()) return; A.sfxCalls++;
    try {
      var t = A.ctx.currentTime + 0.005, k = 0.5 + 0.5 * Math.max(0, Math.min(1, intensity));
      noiseHit(t, 0.055, 'bandpass', 950, 3.5, 0.5 * k);
      tone(t, 0.06, 'square', 150, 90, 0.12 * k);
      noiseHit(t + 0.085, 0.055, 'bandpass', 800, 3.5, 0.42 * k);
      tone(t + 0.085, 0.06, 'square', 130, 80, 0.1 * k);
    } catch (e) { }
  };
  // 경적 빵-!
  A.horn = function () {
    if (!sfxOk()) return; A.sfxCalls++;
    try {
      var ctx = A.ctx, t = ctx.currentTime + 0.01, dur = 0.95;
      [415, 523, 622].forEach(function (f, i) {
        var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = -4;
        o2.type = 'square'; o2.frequency.value = f * 0.5; o2.detune.value = 5;
        lp.type = 'lowpass'; lp.frequency.value = 2100; lp.Q.value = 1.5;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(i === 0 ? 0.26 : 0.18, t + 0.035);
        g.gain.setValueAtTime(i === 0 ? 0.26 : 0.18, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(A.sfxBus); o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
      });
    } catch (e) { }
  };
  // 건널목 땡-땡
  A.crossingDing = function () {
    if (!sfxOk()) return; A.sfxCalls++;
    try {
      var t = A.ctx.currentTime + 0.005;
      for (var k = 0; k < 2; k++) {
        var tt = t + k * 0.26;
        tone(tt, 0.17, 'square', k === 0 ? 932 : 784, null, 0.15);
        tone(tt, 0.17, 'triangle', k === 0 ? 1864 : 1568, null, 0.06);
      }
    } catch (e) { }
  };
  // 부스트 시작
  A.boostStart = function () {
    if (!sfxOk()) return; A.sfxCalls++;
    try {
      var t = A.ctx.currentTime + 0.005;
      noiseHit(t, 1.15, 'bandpass', 380, 1.1, 0.55, 4200);
      tone(t, 1.25, 'sawtooth', 70, 520, 0.26);
      tone(t, 0.5, 'square', 880, 1760, 0.1);
    } catch (e) { }
  };
  // 탈선 쾅
  A.crash = function () {
    if (!sfxOk()) return; A.sfxCalls++;
    try {
      var t = A.ctx.currentTime + 0.005;
      noiseHit(t, 0.55, 'lowpass', 1400, 0.7, 0.9, 180);
      noiseHit(t, 0.22, 'bandpass', 3100, 2.2, 0.5);
      tone(t, 0.45, 'square', 190, 55, 0.32);
      tone(t + 0.08, 0.6, 'sawtooth', 320, 90, 0.16);
    } catch (e) { }
  };
  // 드리프트 시작 "끼이잉"
  A.driftStart = function () {
    if (!sfxOk()) return; A.sfxCalls++;
    try {
      var t = A.ctx.currentTime + 0.005;
      noiseHit(t, 0.34, 'bandpass', 2600, 5, 0.42, 1700);
      tone(t, 0.3, 'sawtooth', 780, 420, 0.14);
    } catch (e) { }
  };
  A.tally = function () { if (sfxOk()) A.sfxCalls++; };

  // 연속 루프 제어 (매 프레임 호출)
  A.updateLoops = function (o) {
    if (!A.ctx) return;
    try {
      var t = A.ctx.currentTime;
      if (A._drift) {
        var dg = (sfxOk() && o.drift) ? (o.driftCorrect ? 0.5 : 0.3) : 0;
        A._drift.g.gain.setTargetAtTime(dg, t, 0.04);
        A._drift.bp.frequency.setTargetAtTime(o.driftCorrect ? 2500 : 1500, t, 0.08);
        A._drift.og.gain.setTargetAtTime(dg * 0.5, t, 0.05);
        A._drift.osc.frequency.setTargetAtTime(o.driftCorrect ? 118 : 78, t, 0.08);
      }
      if (A._boostLoop) {
        var bg = (sfxOk() && o.boost) ? 0.55 : 0;
        A._boostLoop.g.gain.setTargetAtTime(bg, t, 0.07);
        A._boostLoop.og.gain.setTargetAtTime(bg * 0.5, t, 0.07);
        A._boostLoop.bp.frequency.setTargetAtTime(300 + 900 * (o.boostK || 0), t, 0.1);
        A._boostLoop.osc.frequency.setTargetAtTime(70 + 190 * (o.boostK || 0), t, 0.1);
      }
    } catch (e) { }
  };

  A.state = function () {
    return {
      ctx: !!A.ctx, ctxState: A.ctx ? A.ctx.state : 'none',
      bgmOn: A.bgmOn, sfxOn: A.sfxOn, bgmSteps: A.bgmSteps, sfxCalls: A.sfxCalls
    };
  };

  window.RailDAudio = A;
})();
