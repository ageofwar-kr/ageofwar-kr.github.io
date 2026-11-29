/* ===== 그랜드 오케스트라 v1.1 — audio.js =====
   콘서트홀 오케스트라 합주 엔진 (Web Audio)
   · 앙상블 디튠(파트당 5성부) + 바디 공명 + 완만한 활 어택/긴 서스테인
   · 톱니파 대신 배음 세기를 조절한 커스텀 파형으로 고역 찌걱임 제거
   · 콘서트홀 컨볼루션 리버브 · 마스터 EQ(2~4kHz 억제, 중저역 보강) · 컴프/리미터 */
import { chordTones, noteToMidi, midiToFreq, PART_BY_ID } from './data.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

/* ── 커스텀 파형(배음 진폭표) ─────────────────────────────────────────
   소스 단계에서 고역 배음을 깎아 두면, 로우패스로 억지로 눌렀을 때 생기는
   "뚝뚝 끊기고 얇은" 소리 대신 두께가 남는다. */
const H = {
  string:  [1, .56, .40, .27, .20, .155, .122, .098, .080, .066, .055, .046, .039, .033, .028, .024],
  violin:  [1, .50, .38, .26, .19, .148, .118, .094, .076, .062, .051, .042, .035, .029, .024, .020],
  cello:   [1, .60, .44, .30, .23, .18, .145, .118, .096, .079, .065, .054, .045, .038, .032, .027],
  brass:   [1, .66, .46, .34, .26, .205, .165, .134, .110, .090, .074, .061, .050, .041, .034, .028],
  horn:    [1, .44, .30, .20, .145, .108, .082, .063, .049, .038, .030, .024, .019, .015, .012, .010],
  flute:   [1, .17, .055, .022, .010, .005, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  oboe:    [1, .48, .52, .30, .24, .152, .118, .078, .058, .042, .030, .022, .016, .012, .009, .007],
  clarinet:[1, .03, .40, .02, .21, .02, .125, .01, .080, .008, .052, .006, .035, .004, .024, .003],
  choir:   [1, .58, .24, .46, .30, .17, .115, .078, .052, .035, .024, .016, .011, .008, .006, .004],
};
const WAVES = new WeakMap();
function waveFor(ctx, name) {
  let m = WAVES.get(ctx);
  if (!m) { m = {}; WAVES.set(ctx, m); }
  if (m[name]) return m[name];
  const t = H[name] || H.string;
  const real = new Float32Array(t.length + 1);
  const imag = new Float32Array(t.length + 1);
  for (let i = 0; i < t.length; i++) imag[i + 1] = t[i];
  const w = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  m[name] = w;
  return w;
}

function gainNode(ctx, dest, v = 1) {
  const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g;
}
function biquad(ctx, type, freq, q = 0.8, gain = 0) {
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q; f.gain.value = gain;
  return f;
}
function noiseBuffer(ctx, dur, shape = 2) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, shape);
  return buf;
}
function noiseBurst(ctx, dest, t, dur, freq, q, peak) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, dur, 2);
  const bp = biquad(ctx, 'bandpass', freq, q);
  const g = gainNode(ctx, dest, peak);
  src.connect(bp); bp.connect(g);
  src.start(t); src.stop(t + dur + 0.02);
}

/* ── 관현악 섹션 보이스(공통 엔진) ───────────────────────────────────
   여러 오실레이터를 살짝 어긋나게 겹쳐 "여러 명이 같이 켜는" 두께를 만들고,
   어택을 40~110ms로 늘여 뚝 끊기는 삐빅감을 없앤다. 서스테인은 아주 완만하게만
   감쇠시켜 음이 이어지게 한다. */
function section(ctx, out, midi, t, dur, vel, cfg) {
  const f = midiToFreq(midi);
  const peak = (cfg.peak || 0.16) * vel;
  const attack = clamp(cfg.attack || 0.07, 0.025, Math.max(0.03, dur * 0.75));
  const release = cfg.release || 0.42;
  const cut = cfg.cutoff || 2200;

  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass'; filt.Q.value = cfg.q ?? 0.75;
  filt.frequency.setValueAtTime(Math.min(cut * 0.48, 900), t);
  filt.frequency.linearRampToValueAtTime(cut, t + attack * 1.8);
  filt.frequency.setTargetAtTime(cut * 0.84, t + attack * 1.8, Math.max(0.5, dur * 1.5));
  const body = biquad(ctx, 'peaking', cfg.bodyFreq || 420, 0.85, cfg.bodyGain ?? 4.5);
  // 휴대폰 스피커에서 유독 쨍한 2.6~3.4kHz 띠를 파트 단계에서 미리 눌러 둔다
  const deHarsh = biquad(ctx, 'peaking', 2950, 1.05, cfg.harsh ?? -5);
  const g = ctx.createGain(); g.gain.value = 0.0001;
  filt.connect(body); body.connect(deHarsh); deHarsh.connect(g); g.connect(out);

  const w = waveFor(ctx, cfg.wave || 'string');
  const n = cfg.voices || 5;
  const spread = cfg.spread ?? 6;
  // 성부 가중치: 한 명(수석)이 중심을 잡고 주변이 살짝 겹친다.
  // 모두 같은 크기로 겹치면 느린 맥놀이로 음량이 크게 일렁여 '떨리는 신스'처럼 들린다.
  const wts = [];
  let wsq = 0;
  for (let i = 0; i < n; i++) { const v = Math.pow(0.62, i) * rnd(0.9, 1.1); wts.push(v); wsq += v * v; }
  const mix = gainNode(ctx, filt, 1 / Math.sqrt(wsq));
  const oscs = [];
  const stop = t + Math.max(dur, attack) + release * 2.4 + 0.06;
  for (let i = 0; i < n; i++) {
    const o = ctx.createOscillator();
    o.setPeriodicWave(w);
    o.frequency.setValueAtTime(f, t);
    const base = n > 1 ? (i === 0 ? rnd(-1.5, 1.5) : rnd(spread * 0.25, spread) * (Math.random() < 0.5 ? -1 : 1)) : 0;
    o.detune.setValueAtTime(base, t);
    const og = gainNode(ctx, mix, wts[i]);
    o.connect(og);
    oscs.push(o);
    const s0 = t + Math.min(0.02, dur * 0.16) * (i / Math.max(1, n - 1));
    o.start(s0); o.stop(stop);
    // 연주자마다 다른 비브라토(위상·속도·깊이) — 한 LFO를 공유하면 느린 맥놀이로
    // 음량이 크게 일렁이므로, 성부별로 따로 흔들어 자연스러운 합주 떨림을 만든다.
    if (cfg.vib) {
      const rate = (cfg.vibRate || 5.1) * rnd(0.9, 1.1);
      const lfo = ctx.createOscillator(); lfo.type = 'sine';
      lfo.frequency.setValueAtTime(rate, s0);
      const lg = ctx.createGain();
      lg.gain.setValueAtTime(Math.min(1.5, cfg.vib * 0.25), s0);
      lg.gain.linearRampToValueAtTime(cfg.vib * rnd(0.7, 1.25), s0 + Math.min(0.55, Math.max(0.2, dur * 0.7)));
      lfo.connect(lg); lg.connect(o.detune);
      lfo.start(s0 + rnd(0, 1 / rate)); lfo.stop(stop);
    }
  }
  // 저역 보강용 서브(옥타브 아래 사인) — 작은 스피커에서도 몸통이 느껴지게
  if (cfg.sub) {
    const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.setValueAtTime(f * 0.5, t);
    const sg = gainNode(ctx, mix, cfg.sub);
    s.connect(sg); s.start(t); s.stop(stop);
  }
  // 숨결/활 소음
  if (cfg.breath) noiseBurst(ctx, g, t, 0.16, cfg.breathFreq || 2400, 0.9, cfg.breath * vel);

  const p = g.gain;
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(peak * 0.62, t + attack * 0.55);
  p.linearRampToValueAtTime(peak, t + attack);
  // 긴 시간상수 서스테인(음이 끊기지 않고 이어지도록)
  p.setTargetAtTime(peak * 0.92, t + attack, Math.max(0.9, dur * 2.2));
  const rel = t + Math.max(dur, attack * 1.05);
  p.setTargetAtTime(0.0001, rel, release / 3.4);
  return { filt, g, f };
}

/* ── 악기별 보이스 ── */
const VOICE = {
  violin(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'violin', voices: 6, spread: 12, attack: 0.085, release: 0.5,
      cutoff: 3400, q: 0.7, bodyFreq: 430, bodyGain: 4.5, harsh: -2.5,
      vib: 10, vibRate: 5.3, sub: 0.06, peak: 0.135,
    });
  },
  cello(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'cello', voices: 5, spread: 10, attack: 0.095, release: 0.55,
      cutoff: 1800, q: 0.8, bodyFreq: 260, bodyGain: 5.5, harsh: -2.5,
      vib: 10, vibRate: 4.9, sub: 0.08, peak: 0.15,
    });
  },
  contrabass(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'cello', voices: 4, spread: 8, attack: 0.1, release: 0.5,
      cutoff: 1100, q: 0.7, bodyFreq: 150, bodyGain: 5, harsh: -2,
      vib: 8, vibRate: 4.4, sub: 0.08, peak: 0.17,
    });
  },
  flute(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'flute', voices: 3, spread: 8, attack: 0.065, release: 0.38,
      cutoff: 4600, q: 0.6, bodyFreq: 780, bodyGain: 4.5, harsh: -2,
      vib: 9, vibRate: 5.6, peak: 0.10, breath: 0.018, breathFreq: 2200,
    });
  },
  oboe(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'oboe', voices: 3, spread: 7, attack: 0.06, release: 0.36,
      cutoff: 3500, q: 0.7, bodyFreq: 950, bodyGain: 4.5, harsh: -3,
      vib: 8, vibRate: 5.0, peak: 0.092, breath: 0.008, breathFreq: 2600,
    });
  },
  clarinet(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'clarinet', voices: 3, spread: 7, attack: 0.07, release: 0.36,
      cutoff: 3000, q: 0.6, bodyFreq: 620, bodyGain: 5.5, harsh: -2.5,
      vib: 7, vibRate: 4.5, peak: 0.10, breath: 0.009, breathFreq: 1900,
    });
  },
  trumpet(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'brass', voices: 4, spread: 8, attack: 0.045, release: 0.32,
      cutoff: 3600, q: 0.85, bodyFreq: 700, bodyGain: 4.5, harsh: -3,
      vib: 7, vibRate: 5.2, peak: 0.105, breath: 0.01, breathFreq: 1800,
    });
  },
  horn(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'horn', voices: 4, spread: 9, attack: 0.1, release: 0.45,
      cutoff: 2300, q: 0.7, bodyFreq: 350, bodyGain: 5.5, harsh: -2.5,
      vib: 8, vibRate: 4.7, sub: 0.06, peak: 0.135, breath: 0.008, breathFreq: 1400,
    });
  },
  harp(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const g = gainNode(ctx, out, 1);
    const lp = biquad(ctx, 'lowpass', 3600, 0.6); lp.connect(g);
    const parts = [[1, 0.46], [2, 0.2], [3, 0.09], [4, 0.05], [5.02, 0.026], [6.05, 0.014]];
    parts.forEach(([k, a], i) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f * k, t);
      const gg = gainNode(ctx, lp, 0);
      o.connect(gg);
      const p = a * vel;
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(p, t + 0.008);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 / Math.sqrt(k + 0.6));
      o.start(t); o.stop(t + 3.0);
    });
    // 손끝 소리
    noiseBurst(ctx, g, t, 0.03, 2200, 1.2, 0.012 * vel);
  },
  piano(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const g = gainNode(ctx, out, 1);
    const lp = biquad(ctx, 'lowpass', 4200, 0.55); lp.connect(g);
    const parts = [[1, 0.44], [2.003, 0.23], [3.01, 0.11], [4.02, 0.055], [5.04, 0.03], [6.1, 0.016], [7.2, 0.009]];
    parts.forEach(([k, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f * k, t);
      o.detune.setValueAtTime(rnd(-1.5, 1.5), t);
      const gg = gainNode(ctx, lp, 0);
      o.connect(gg);
      const p = a * vel;
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(p, t + 0.007);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.5, 3.4 / Math.sqrt(k)));
      o.start(t); o.stop(t + 3.6);
    });
    noiseBurst(ctx, g, t, 0.02, 1400, 0.9, 0.008 * vel);
  },
  timpani(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const g = gainNode(ctx, out, 1);
    const lp = biquad(ctx, 'lowpass', 850, 0.7); lp.connect(g);
    [[1, 0.30, 2.6], [1.5, 0.09, 1.6], [2.02, 0.07, 1.1], [2.98, 0.035, 0.8]].forEach(([k, a, dec]) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f * k * 1.05, t);
      o.frequency.exponentialRampToValueAtTime(f * k, t + 0.07);
      const gg = gainNode(ctx, lp, 0);
      o.connect(gg);
      const p = a * vel;
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(p, t + 0.014);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.start(t); o.stop(t + dec + 0.1);
    });
    // 막을 때리는 둔탁한 소리
    noiseBurst(ctx, g, t, 0.14, 150, 1.0, 0.09 * vel);
  },

  /* ── 병맛 스페셜 (합주 밸런스 안에서 귀 아프지 않게) ── */
  chicken(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const bp = biquad(ctx, 'bandpass', 880, 1.3);
    const lp = biquad(ctx, 'lowpass', 2800, 0.7);
    const g = gainNode(ctx, out, 0);
    bp.connect(lp); lp.connect(g);
    const o = ctx.createOscillator(); o.setPeriodicWave(waveFor(ctx, 'oboe'));
    o.frequency.setValueAtTime(f * 0.62, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.42, t + 0.06);
    o.frequency.exponentialRampToValueAtTime(f * 0.98, t + 0.19);
    o.connect(bp);
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 16;
    const lg = gainNode(ctx, o.detune, 22); lfo.connect(lg);
    lfo.start(t); lfo.stop(t + 1.2);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.115 * vel, t + 0.022);
    g.gain.setTargetAtTime(0.0001, t + Math.max(0.13, Math.min(dur, 0.3)), 0.09);
    o.start(t); o.stop(t + Math.max(0.5, dur + 0.5));
    if (dur > 0.35) {
      const o2 = ctx.createOscillator(); o2.setPeriodicWave(waveFor(ctx, 'oboe'));
      o2.frequency.setValueAtTime(f * 0.85, t + 0.24);
      o2.frequency.exponentialRampToValueAtTime(f * 1.22, t + 0.3);
      o2.frequency.exponentialRampToValueAtTime(f * 0.82, t + 0.44);
      const g2 = gainNode(ctx, bp, 0);
      o2.connect(g2);
      g2.gain.setValueAtTime(0.0001, t + 0.24);
      g2.gain.linearRampToValueAtTime(0.09 * vel, t + 0.26);
      g2.gain.setTargetAtTime(0.0001, t + 0.36, 0.08);
      o2.start(t + 0.24); o2.stop(t + 0.85);
    }
  },
  potlid(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi) * 3.2;
    const g = gainNode(ctx, out, 1);
    const lp = biquad(ctx, 'lowpass', 5200, 0.7); lp.connect(g);
    [[1, 0.075], [2.74, 0.045], [5.36, 0.026], [8.8, 0.014], [11.5, 0.008]].forEach(([k, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f * k * rnd(0.997, 1.003), t);
      const gg = gainNode(ctx, lp, 0);
      o.connect(gg);
      const p = a * vel;
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(p, t + 0.004);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.8 / Math.sqrt(k));
      o.start(t); o.stop(t + 1.1);
    });
    noiseBurst(ctx, g, t, 0.07, 3000, 0.8, 0.05 * vel);
  },
  recorder(ctx, out, midi, t, dur, vel) {
    const crackCents = Math.random() < 0.4 ? rnd(22, 48) * (Math.random() < 0.5 ? -1 : 1) : 0;
    const r = section(ctx, out, midi, t, dur, vel, {
      wave: 'flute', voices: 2, spread: 5, attack: 0.05, release: 0.3,
      cutoff: 3400, q: 0.6, bodyFreq: 900, bodyGain: 5, harsh: -3,
      vib: 12, vibRate: 6.6, peak: 0.1, breath: 0.014, breathFreq: 2600,
    });
    if (crackCents) {
      // 삑사리는 남기되, 짧게 미끄러져 코를 덜 찌르게
      r.g.gain.setValueAtTime(0.0001, t);
      r.g.gain.linearRampToValueAtTime(0.1 * vel * (1 - Math.min(0.35, Math.abs(crackCents) / 200)), t + 0.03);
    }
  },
  triangle(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi) * 2.0;
    const g = gainNode(ctx, out, 1);
    const lp = biquad(ctx, 'lowpass', 7200, 0.6); lp.connect(g);
    [[1, 0.055], [2.74, 0.028], [5.4, 0.012]].forEach(([k, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f * k, t);
      const gg = gainNode(ctx, lp, 0);
      o.connect(gg);
      const p = a * vel;
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(p, t + 0.006);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 2.4 / k);
      o.start(t); o.stop(t + 2.6);
    });
  },
  fanchoir(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'choir', voices: 5, spread: 12, attack: 0.55, release: 0.9,
      cutoff: 2400, q: 0.6, bodyFreq: 760, bodyGain: 7, harsh: -3,
      vib: 12, vibRate: 5.6, peak: 0.095, breath: 0.006, breathFreq: 1200,
    });
  },
};

/* ── 파트별 음량 균형(합주에서 서로 묻히지 않게) ── */
const TRIM = {
  violin: 0.9, cello: 1.0, contrabass: 1.05, flute: 0.9, oboe: 1.7, clarinet: 1.15,
  trumpet: 1.95, horn: 1.0, harp: 0.9, piano: 0.8, timpani: 0.85,
  chicken: 1.9, potlid: 3.0, triangle: 3.4, recorder: 1.1, fanchoir: 1.2,
};

/* ── 오디오 엔진 ── */
export class OrchestraAudio {
  constructor() {
    this.ctx = null; this.master = null; this.rev = null; this.dry = null; this.wet = null;
    this.filter = null; this.comp = null; this.limit = null; this.dyn = 0.55; this.ready = false;
  }
  async ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) { } } return this.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no-webaudio');
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;

    // 신호 흐름: 파트 → (dry | 홀 리버브) → 톤/EQ → 컴프 → 리미터 → 마스터
    this.filter = biquad(ctx, 'lowpass', 9000, 0.55);          // 다이내믹에 따라 열리는 밝기
    const eqLow = biquad(ctx, 'lowshelf', 200, 0.7); eqLow.gain.value = 1.5;    // 중저역 보강
    const eqMid = biquad(ctx, 'peaking', 3200, 0.9); eqMid.gain.value = -2.5;   // 삥삥거리는 대역만 살짝 억제
    const eqHigh = biquad(ctx, 'highshelf', 7000, 0.6); eqHigh.gain.value = -0.5;
    this.eqMid = eqMid;

    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -20; this.comp.knee.value = 26; this.comp.ratio.value = 3;
    this.comp.attack.value = 0.008; this.comp.release.value = 0.26;

    this.limit = ctx.createDynamicsCompressor();
    this.limit.threshold.value = -3.5; this.limit.knee.value = 0; this.limit.ratio.value = 18;
    this.limit.attack.value = 0.002; this.limit.release.value = 0.12;

    this.master = ctx.createGain(); this.master.gain.value = 0.0;
    this.dry = ctx.createGain(); this.dry.gain.value = 0.84;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.36;
    this.rev = ctx.createConvolver();
    this.rev.buffer = this._impulse(ctx, 3.1, 2.6);
    const revLp = biquad(ctx, 'lowpass', 4200, 0.5);            // 홀 잔향 고역을 부드럽게

    this.dry.connect(this.filter);
    this.rev.connect(revLp); revLp.connect(this.wet); this.wet.connect(this.filter);
    this.filter.connect(eqLow); eqLow.connect(eqMid); eqMid.connect(eqHigh);
    eqHigh.connect(this.comp); this.comp.connect(this.limit);
    this.limit.connect(this.master); this.master.connect(ctx.destination);
    this.ready = true;
    this.setDynamics(this.dyn);
    return ctx;
  }
  _impulse(ctx, seconds, decay) {
    const rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const p = i / len;
        const env = Math.pow(1 - p, decay);
        d[i] = (Math.random() * 2 - 1) * env * (ch ? 0.9 : 1);
      }
      // 초기 반사음으로 홀감 강화
      [0.019, 0.031, 0.047, 0.071, 0.093, 0.127].forEach((sec, k) => {
        const idx = Math.floor(sec * rate) + ch * 37;
        if (idx < len) d[idx] += (k % 2 ? -1 : 1) * (0.46 - k * 0.06);
      });
    }
    return buf;
  }
  setDynamics(v) {
    this.dyn = clamp(v, 0, 1);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = 0.55 + this.dyn * 0.4;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(g, t, 0.08);
    this.filter.frequency.setTargetAtTime(4800 + this.dyn * 4000, t, 0.12);
    this.wet.gain.setTargetAtTime(0.30 + (1 - this.dyn) * 0.16, t, 0.2);
  }
  fade(level, dur = 0.2) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(level, t, dur / 3);
  }
  play(partId, midi, t, dur, vel = 1) {
    if (!this.ctx || !VOICE[partId]) return;
    const v = clamp(vel, 0.04, 1.3) * (TRIM[partId] ?? 0.9);
    const wetAmt = partId === 'timpani' ? 0.5 : partId === 'potlid' ? 0.42
      : partId === 'fanchoir' ? 0.6 : partId === 'triangle' ? 0.55 : 0.34;
    const bus = this.ctx.createGain();
    bus.connect(gainNode(this.ctx, this.dry, 1));
    bus.connect(gainNode(this.ctx, this.rev, wetAmt));
    try { VOICE[partId](this.ctx, bus, midi, t, dur, v); } catch (e) { (window.__audioErrs = window.__audioErrs || []).push(partId + ': ' + (e && e.message)); }
  }
  applause(strength = 0.6) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.02;
    const n = Math.floor(26 + strength * 44);
    for (let i = 0; i < n; i++) {
      noiseBurst(ctx, this.dry, t + Math.random() * 2.2, rnd(0.03, 0.07), rnd(1500, 3000), 1.1, rnd(0.018, 0.06) * strength);
    }
    noiseBurst(ctx, this.dry, t, 2.0, 1100, 0.5, 0.04 * strength);
  }
  ding(kind = 'ok') {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const freqs = kind === 'ok' ? [523, 784] : kind === 'great' ? [587, 880, 1319] : [392, 587];
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.04);
      g.gain.linearRampToValueAtTime(0.05, t + i * 0.04 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.04 + 0.55);
      o.connect(g); g.connect(this.dry); o.start(t + i * 0.04); o.stop(t + i * 0.04 + 0.6);
    });
  }
}

/* ── 편곡: 파트 역할별 음표 생성 ── */
function melodyMap(piece) {
  const map = new Map();
  (piece.mel || []).forEach(([s, n, d]) => map.set(s, { midi: noteToMidi(n), dur: d }));
  return map;
}
const MAP_CACHE = new WeakMap();
function getMel(piece) {
  if (!MAP_CACHE.has(piece)) MAP_CACHE.set(piece, melodyMap(piece));
  return MAP_CACHE.get(piece);
}

const ROLE_GAIN = {
  melody: 1.12, harmony: 0.5, bass: 0.72, subbass: 0.45, arp: 0.40, chordal: 0.34,
  rhythm: 0.8, fanfare: 0.62, squeak: 0.58, clang: 0.5, ting: 0.45, cracks: 0.46, choir: 0.32,
};

/* 한 스텝(8분음표)에서 파트가 낼 음 목록 */
export function notesForStep(piece, step, part) {
  // 파트 상태 객체에 역할(role)이 빠져 있어도 악기 정의에서 되살린다(무음 방지)
  const role = part.role || (PART_BY_ID[part.id] && PART_BY_ID[part.id].role);
  const spb = piece.beats * 2;
  const bar = Math.floor(step / spb) % piece.bars;
  const sIB = step % spb;
  const chord = chordTones(piece.chords[bar]);
  const mel = getMel(piece);
  const m = mel.get(step);
  const rootOct = 3;
  const root = noteToMidi(chord.root + rootOct);
  const tones = chord.intervals.map(i => root + i);
  const accent = (piece.accent || []).includes(bar);
  const out = [];

  switch (role) {
    case 'melody':
      // 플루트: 낮은 음역의 선율만 한 옥타브 위로 겹쳐 밝기를 더하고,
      // 이미 높은 선율은 같은 자리에서 불어 고역이 쨍하게 튀지 않게 한다.
      if (m) out.push({ midi: m.midi < 67 ? m.midi + 12 : m.midi, dur: m.dur });
      break;
    case 'harmony':
      if (sIB % 2 === 0) {
        const idx = part.id === 'horn' ? 0 : part.id === 'oboe' ? 2 : 1;
        out.push({ midi: tones[Math.min(idx, tones.length - 1)], dur: 2 });
      }
      break;
    case 'bass':
      if (sIB === 0) out.push({ midi: noteToMidi(chord.root + '2'), dur: 4 });
      else if (sIB === 4) out.push({ midi: noteToMidi(chord.root + '2') + 7, dur: 2 });
      break;
    case 'subbass':
      if (sIB === 0) out.push({ midi: noteToMidi(chord.root + '1'), dur: 6 });
      break;
    case 'arp': {
      const seq = [0, 1, 2, 1, 3, 2, 1, 2];
      const idx = seq[sIB % seq.length] % tones.length;
      out.push({ midi: tones[idx] + 12, dur: 1 });
      break;
    }
    case 'chordal':
      if (sIB === 0) tones.forEach(md => out.push({ midi: md + 12, dur: spb }));
      break;
    case 'rhythm':
      if (sIB === 0) out.push({ midi: noteToMidi(chord.root + '2'), dur: 2, vel: 1.1 });
      else if (sIB === (piece.beats === 3 ? 3 : 4)) out.push({ midi: noteToMidi(chord.root + '2') + 7, dur: 1, vel: 0.8 });
      else if (accent && sIB === spb - 2) out.push({ midi: noteToMidi(chord.root + '2'), dur: 1, vel: 0.6 });
      break;
    case 'fanfare':
      if (accent && sIB === 0) out.push({ midi: (m ? m.midi : tones[2]) + 0, dur: 2, vel: 1.05 });
      else if (accent && sIB === 4) out.push({ midi: tones[2] + 12, dur: 1, vel: 0.85 });
      else if (sIB === 0 && bar % 2 === 0) out.push({ midi: tones[1] + 12, dur: 1, vel: 0.55 });
      break;
    case 'squeak':
      if (m && sIB % 2 === 0 && (bar + sIB) % 2 === 0) out.push({ midi: m.midi + 12, dur: Math.min(4, m.dur + 1), vel: 0.95 });
      break;
    case 'clang':
      if (sIB === 0 || sIB === 4) out.push({ midi: noteToMidi(chord.root + '3'), dur: 1, vel: accent ? 1.05 : 0.75 });
      break;
    case 'ting':
      if (accent && sIB === 0) out.push({ midi: 84, dur: 8, vel: 1.0 });
      break;
    case 'cracks':
      if (m && !accent) out.push({ midi: m.midi + 12, dur: m.dur, vel: 0.9 });
      break;
    case 'choir':
      if (sIB === 0) [0, 1, 2].forEach(i => out.push({ midi: tones[Math.min(i, tones.length - 1)] + 12, dur: spb, vel: 0.9 }));
      break;
    default: break;
  }
  const g = ROLE_GAIN[role] ?? 0.6;
  const boost = part.boost || 1;
  return out.map(n => ({ ...n, vel: (n.vel ?? 1) * g * boost }));
}

/* ── 시퀀서 ── */
export class Sequencer {
  constructor(audio, hooks = {}) {
    this.audio = audio; this.hooks = hooks;
    this.timer = null; this.piece = null; this.bpm = 100; this.step = 0;
    this.nextTime = 0; this.running = false; this.parts = []; this.gainOf = () => 1;
  }
  start(piece, bpm, parts, gainOf) {
    this.piece = piece; this.bpm = bpm; this.parts = parts; this.gainOf = gainOf || (() => 1);
    this.step = 0; this.running = true;
    const ctx = this.audio.ctx;
    this.nextTime = ctx.currentTime + 0.14;
    this.timer = setInterval(() => this._tick(), 25);
    if (this.hooks.onStart) this.hooks.onStart();
  }
  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.hooks.onStop) this.hooks.onStop();
  }
  setBpm(bpm) { this.bpm = clamp(bpm, 40, 200); }
  setParts(parts) { this.parts = parts; }
  get stepDur() { return 60 / this.bpm / 2; }
  _tick() {
    if (!this.running || !this.piece) return;
    const ctx = this.audio.ctx;
    const horizon = ctx.currentTime + 0.22;
    let guard = 0;
    while (this.nextTime < horizon && guard++ < 64) {
      this._scheduleStep(this.step, this.nextTime);
      this.nextTime += this.stepDur;
      this.step++;
    }
  }
  _scheduleStep(step, t) {
    const piece = this.piece;
    const spb = piece.beats * 2;
    const sIB = step % spb;
    // 파트별 음
    for (const part of this.parts) {
      if (!part.on || !part.unlocked) continue;
      const notes = notesForStep(piece, step, part);
      if (!notes.length) continue;
      const g = this.gainOf(part);
      notes.forEach(n => {
        const durSec = Math.max(0.14, n.dur * this.stepDur);
        this.audio.play(part.id, n.midi, t, durSec, n.vel * g);
        if (n.vel * g > 0.06) {
          this.hooks.onNote && this.hooks.onNote({ time: t, partId: part.id, vel: n.vel * g, midi: n.midi });
        }
      });
    }
    if (sIB % 2 === 0) {
      this.hooks.onBeat && this.hooks.onBeat({ time: t, step, bar: Math.floor(step / spb), beat: sIB / 2,
        barInPiece: Math.floor(step / spb) % piece.bars, beats: piece.beats });
    }
  }
}
