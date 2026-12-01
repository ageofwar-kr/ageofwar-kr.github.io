/* ===== 그랜드 오케스트라 v1.7 — audio.js =====
   실제 오케스트라 악기 샘플(MusyngKite 사운드폰트) 기반 합주 엔진 + 신스 폴백

   · 단원 수(1~6명)에 따라 실제 섹션처럼 겹쳐 연주한다:
     1명 = 단일 샘플(솔로) → 2~3명 = 디튠·타임 더블링 2겹 → 4명 이상 = 3겹 + 저역 보강
   · 콘서트홀 컨볼루션 리버브·파트별 스테레오 패닝·컴프/리미터 유지
   · 샘플을 아직 못 받았거나 재생이 실패하면 기존 신스 보이스로 즉시 대체(무음 없음)

   v1.5 레가토 개편
   · 레가토 테일: 음이 끝난 뒤에도 45~130ms 더 겹쳐 지수적으로 감쇠해 다음 음 어택과 크로스페이드
   · 어택 자동 조절: 음 길이에 비례(16분음표 8~13ms, 긴 음 24ms)
   · 선율 보호: 동시 발음 상한에 걸리면 반주를 비켜 세우고 선율은 절대 생략하지 않는다
   · 긴 음에서 샘플이 짧아도 뚝 끊기지 않게 샘플별 크로스페이드 루프 지점을 사용
*/
import { chordTones, noteToMidi, midiToFreq, PART_BY_ID } from './data.js?v=2.7';
import { SAMPLE_NOTES } from './samples.js?v=2.7';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

/* 동시에 울릴 수 있는 최대 발음 수 — 모바일 오디오 스레드가 밀리지 않는 선 */
const MAX_VOICES = 30;
const HARD_VOICES = 64;      // 선율 보호용 절대 상한(넘으면 겹 수만 줄인다)

/* 역할 → 발음 우선순위 (3=선율, 2=저음·리듬·합창, 1=반주) */
const ROLE_PRIO = {
  melody: 3, grandchoir: 3, cracks: 2, squeak: 2, bass: 2, subbass: 2, rhythm: 2, fanfare: 2,
  snare: 2, lowreed: 2, sax: 2, mallet: 2, slide: 2,
  arp: 2, choir: 1, harmony: 1, chordal: 1, clang: 1, ting: 1,
};
export function rolePriority(role) { return ROLE_PRIO[role] || 1; }

/* ── 파트 → 샘플 악기 ── */
const INSTR = {
  violin: 'violin', cello: 'cello', contrabass: 'contrabass', flute: 'flute',
  oboe: 'oboe', clarinet: 'clarinet', trumpet: 'trumpet', horn: 'horn',
  harp: 'harp', piano: 'piano', timpani: 'timpani', recorder: 'recorder',
  fanchoir: 'fanchoir', choir: 'choir',
  bassoon: 'bassoon', saxophone: 'saxophone', trombone: 'trombone', celesta: 'celesta', snare: 'snare',
  chicken: 'chicken', potlid: 'potlid', triangle: 'triangle',
};
/* 자연스럽게 길게 이어지는(루프가 필요한) 악기 */
const SUSTAIN = {
  violin: 1, cello: 1, contrabass: 1, flute: 1, oboe: 1, clarinet: 1,
  trumpet: 1, horn: 1, recorder: 1, fanchoir: 1, choir: 1,
  bassoon: 1, saxophone: 1, trombone: 1,
};
/* 병맛 단발 샘플: 파일 하나를 음높이만 바꿔 쓴다 */
const ONE_SHOT = { chicken: 'samples/special/chicken.wav', potlid: 'samples/special/potlid.wav', triangle: 'samples/special/triangle.wav' };
/* 병맛 단발 샘플의 기준 음높이 */
const ONE_SHOT_BASE = { chicken: 84, potlid: 54, triangle: 84 };

/* 파트별 좌우 배치(무대 각도 → 패닝) */
const PAN = {
  violin: -0.42, cello: 0.34, contrabass: 0.48, flute: -0.30, oboe: -0.16,
  clarinet: 0.14, horn: 0.30, trumpet: 0.42, harp: -0.50, piano: 0.0,
  timpani: 0.22, recorder: -0.36, fanchoir: -0.10, choir: 0.0,
  bassoon: 0.36, saxophone: 0.24, trombone: 0.34, celesta: -0.22, snare: 0.10,
  chicken: 0.38, potlid: 0.46, triangle: -0.44,
};
/* 파트별 리버브 비중 */
const WET = {
  timpani: 0.46, potlid: 0.40, fanchoir: 0.52, triangle: 0.50, piano: 0.34,
  harp: 0.62, horn: 0.38, violin: 0.34, cello: 0.34, contrabass: 0.30, choir: 0.58,
  flute: 0.42, bassoon: 0.38, saxophone: 0.36, trombone: 0.38, celesta: 0.52, snare: 0.34,
};

/* ── 샘플 재생 후처리 (v1.6 음색 교정) ──
   플루트: 사운드폰트 원음이 가진 2.5~4kHz의 얇고 찌르는 성분을 눌러 따뜻하게,
           고음의 치찰음도 부드럽게 깎고, 아주 옅은 비브라토를 더한다.
   하프:   플럭 어택의 중저역 딱딱함을 덜고, 몸통(저역)을 올려 콘서트 하프의 울림으로. */
const SAMPLE_FX = {
  flute: { lp: 5200, lpQ: 0.5, dip: [2700, 0.85, -2.8], hs: [6400, 0.6, -2.2], vibHz: 5.1, vibCents: 7 },
  harp: { lp: 7600, lpQ: 0.4, dip: [1450, 0.8, -1.6], ls: [240, 0.7, 1.9], hs: [5200, 0.6, -2.0] },
};

/* ── 커스텀 파형(신스 폴백용 배음 진폭표) ── */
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

/* ── 신스 폴백 섹션 보이스 ── */
function section(ctx, out, midi, t, dur, vel, cfg) {
  const f = midiToFreq(midi);
  const peak = (cfg.peak || 0.16) * vel;
  // 어택도 음 길이에 비례 — 짧은 16분음파가 뭉개지거나 둔탁해지지 않게
  const attack = clamp(cfg.attack || 0.07, 0.006, Math.max(0.008, Math.min(dur * 0.22, 0.07)));
  const release = cfg.release || 0.42;
  const cut = cfg.cutoff || 2200;

  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass'; filt.Q.value = cfg.q ?? 0.75;
  filt.frequency.setValueAtTime(Math.min(cut * 0.48, 900), t);
  filt.frequency.linearRampToValueAtTime(cut, t + attack * 1.8);
  filt.frequency.setTargetAtTime(cut * 0.84, t + attack * 1.8, Math.max(0.5, dur * 1.5));
  const body = biquad(ctx, 'peaking', cfg.bodyFreq || 420, 0.85, cfg.bodyGain ?? 4.5);
  const deHarsh = biquad(ctx, 'peaking', 2950, 1.05, cfg.harsh ?? -5);
  const g = ctx.createGain(); g.gain.value = 0.0001;
  filt.connect(body); body.connect(deHarsh); deHarsh.connect(g); g.connect(out);

  const w = waveFor(ctx, cfg.wave || 'string');
  const n = cfg.voices || 5;
  const spread = cfg.spread ?? 6;
  const wts = [];
  let wsq = 0;
  for (let i = 0; i < n; i++) { const v = Math.pow(0.62, i) * rnd(0.9, 1.1); wts.push(v); wsq += v * v; }
  const mix = gainNode(ctx, filt, 1 / Math.sqrt(wsq));
  const stop = t + Math.max(dur, attack) + release * 2.4 + 0.06;
  for (let i = 0; i < n; i++) {
    const o = ctx.createOscillator();
    o.setPeriodicWave(w);
    o.frequency.setValueAtTime(f, t);
    const base = n > 1 ? (i === 0 ? rnd(-1.5, 1.5) : rnd(spread * 0.25, spread) * (Math.random() < 0.5 ? -1 : 1)) : 0;
    o.detune.setValueAtTime(base, t);
    const og = gainNode(ctx, mix, wts[i]);
    o.connect(og);
    const s0 = t + Math.min(0.02, dur * 0.16) * (i / Math.max(1, n - 1));
    o.start(s0); o.stop(stop);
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
  if (cfg.sub) {
    const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.setValueAtTime(f * 0.5, t);
    const sg = gainNode(ctx, mix, cfg.sub);
    s.connect(sg); s.start(t); s.stop(stop);
  }
  if (cfg.breath) noiseBurst(ctx, g, t, 0.16, cfg.breathFreq || 2400, 0.9, cfg.breath * vel);

  const p = g.gain;
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(peak * 0.62, t + attack * 0.55);
  p.linearRampToValueAtTime(peak, t + attack);
  p.setTargetAtTime(peak * 0.92, t + attack, Math.max(0.9, dur * 2.2));
  const rel = t + Math.max(dur, attack * 1.05) + Math.min(0.10, dur * 0.3);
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

  /* ── v2.2 신규 5악기 신스 폴백 (샘플을 못 받았을 때도 소리가 나게) ── */
  bassoon(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'clarinet', voices: 3, spread: 7, attack: 0.075, release: 0.38,
      cutoff: 1500, q: 0.7, bodyFreq: 320, bodyGain: 6, harsh: -3,
      vib: 6, vibRate: 4.2, sub: 0.05, peak: 0.125, breath: 0.012, breathFreq: 1500,
    });
  },
  saxophone(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'oboe', voices: 3, spread: 8, attack: 0.055, release: 0.34,
      cutoff: 3000, q: 0.8, bodyFreq: 800, bodyGain: 5.5, harsh: -3,
      vib: 9, vibRate: 5.4, peak: 0.10, breath: 0.014, breathFreq: 2100,
    });
  },
  trombone(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'brass', voices: 4, spread: 9, attack: 0.06, release: 0.36,
      cutoff: 2600, q: 0.8, bodyFreq: 520, bodyGain: 5.5, harsh: -3,
      vib: 6, vibRate: 4.8, peak: 0.115, breath: 0.009, breathFreq: 1500,
    });
  },
  celesta(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const g = gainNode(ctx, out, 1);
    const lp = biquad(ctx, 'lowpass', 6200, 0.5); lp.connect(g);
    [[1, 0.34], [2.01, 0.14], [3.02, 0.07], [4.03, 0.035], [5.05, 0.018], [6.1, 0.009]].forEach(([k, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f * k, t);
      const gg = gainNode(ctx, lp, 0);
      o.connect(gg);
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(a * vel, t + 0.005);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 2.1 / Math.sqrt(k + 0.5));
      o.start(t); o.stop(t + 2.4);
    });
  },
  snare(ctx, out, midi, t, dur, vel) {
    const g = gainNode(ctx, out, 1);
    const bp = biquad(ctx, 'bandpass', 2400, 0.9); bp.connect(g);
    noiseBurst(ctx, bp, t, 0.07, 2600, 1.0, 0.16 * vel);
    noiseBurst(ctx, bp, t + 0.005, 0.13, 1900, 0.8, 0.09 * vel);
    // 북통의 낮은 몸통 소리
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.05);
    const og = gainNode(ctx, g, 0);
    o.connect(og);
    og.gain.setValueAtTime(0.0001, t);
    og.gain.linearRampToValueAtTime(0.10 * vel, t + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.start(t); o.stop(t + 0.16);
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
      vib: 12, vibRate: 5.6, peak: 0.085, breath: 0.006, breathFreq: 1200,
    });
  },
  /* 신스 폴백 합창단 — 샘플을 못 받았을 때도 웅장한 '아—' 화음이 나가게 */
  choir(ctx, out, midi, t, dur, vel) {
    section(ctx, out, midi, t, dur, vel, {
      wave: 'choir', voices: 6, spread: 16, attack: 0.30, release: 0.85,
      cutoff: 2600, q: 0.6, bodyFreq: 700, bodyGain: 6, harsh: -3.5,
      vib: 10, vibRate: 4.8, peak: 0.105, breath: 0.014, breathFreq: 1700,
    });
  },
};

/* ── 파트별 음량 균형 ── */
const TRIM = {
  violin: 1.05, cello: 1.0, contrabass: 1.05, flute: 0.98, oboe: 1.0, clarinet: 1.0,
  trumpet: 1.0, horn: 1.0, harp: 1.28, piano: 0.95, timpani: 1.0,
  bassoon: 1.06, saxophone: 1.15, trombone: 1.0, celesta: 1.55, snare: 1.05,
  chicken: 1.35, potlid: 1.25, triangle: 1.15, recorder: 1.05, fanchoir: 1.0, choir: 1.0,
};

/* ── 샘플 뱅크: 악기별 음원을 받아 디코드해 두고, 가장 가까운 음을 골라 쓴다 ── */
class SampleBank {
  constructor() {
    this.sets = {};          // inst → [{midi, buf}]
    this.loading = {};       // inst → Promise
    this.failed = {};
    this.stats = { total: 0, loaded: 0, failed: 0 };
  }
  has(inst) { return !!(this.sets[inst] && this.sets[inst].length); }
  /* 병맛 단발 샘플 */
  async loadOneShot(ctx, key, url) {
    if (this.sets[key] || this.loading[key]) return this.loading[key];
    this.loading[key] = (async () => {
      try {
        const r = await fetch(url, { cache: 'default' });
        if (!r.ok) throw new Error(r.status);
        const buf = await ctx.decodeAudioData(await r.arrayBuffer());
        this.sets[key] = [{ midi: ONE_SHOT_BASE[key] || 72, buf }];
        this.stats.loaded++;
      } catch (e) { this.failed[key] = String(e && e.message || e); this.stats.failed++; }
      this.stats.total++;
    })();
    return this.loading[key];
  }
  /* 악기 하나의 음원 묶음 */
  async loadSet(ctx, inst) {
    if (this.has(inst) || this.loading[inst]) return this.loading[inst];
    const notes = SAMPLE_NOTES[inst];
    if (!notes) return;
    this.loading[inst] = (async () => {
      const out = [];
      await Promise.all(notes.map(async (n) => {
        this.stats.total++;
        try {
          const r = await fetch(`samples/${inst}/${n.f || n.n}.mp3`, { cache: 'default' });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const buf = await ctx.decodeAudioData(await r.arrayBuffer());
          out.push({ midi: n.m, buf, ls: n.ls, le: n.le });
          this.stats.loaded++;
        } catch (e) {
          this.stats.failed++;
          this.failed[inst] = String(e && e.message || e);
        }
      }));
      out.sort((a, b) => a.midi - b.midi);
      if (out.length) this.sets[inst] = out;
    })();
    return this.loading[inst];
  }
  pick(inst, midi) {
    const arr = this.sets[inst];
    if (!arr || !arr.length) return null;
    let best = arr[0], bd = 1e9;
    for (let i = 0; i < arr.length; i++) {
      const d = Math.abs(arr[i].midi - midi);
      if (d < bd) { bd = d; best = arr[i]; }
    }
    return best;
  }
}

/* ── 오디오 엔진 ── */
export class OrchestraAudio {
  constructor() {
    this.ctx = null; this.master = null; this.rev = null; this.dry = null; this.wet = null;
    this.filter = null; this.comp = null; this.limit = null; this.dyn = 0.55; this.ready = false;
    this.bank = new SampleBank();
    this.buses = {};
    this.grand = 0.25;
    /* v2.3 설정 모달 — 사용자가 고른 음량·잔향 (0~1) */
    this.vol = 1; this.revAmt = 1;
    this.stats = { skipped: {}, ducked: 0, played: 0, voices: 0 };
  }
  get sampleStats() {
    return { total: this.bank.stats.total, loaded: this.bank.stats.loaded, failed: this.bank.stats.failed,
             sets: Object.keys(this.bank.sets).length, failedKeys: Object.keys(this.bank.failed) };
  }
  get voiceStats() {
    const r = this._room(this.ctx ? this.ctx.currentTime : 0);
    return { active: r.count, skipped: { ...this.stats.skipped }, ducked: this.stats.ducked,
             played: this.stats.played, maxVoices: this.stats.maxVoices || 0 };
  }
  async ensure() {
    // 재생 준비는 사용자 제스처를 기다리지 않는다(resume 프라미스가 제스처까지 pending이라
    // 여기서 await 하면 샘플 디코드가 영원히 시작되지 않는다)
    if (this.ctx) {
      if (this.ctx.state === 'suspended') { try { this.ctx.resume().catch(() => { }); } catch (e) { } }
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no-webaudio');
    let ctx;
    try { ctx = new AC({ latencyHint: 'playback' }); }
    catch (e) { throw new Error('audio-blocked'); }
    this._buildGraph(ctx);
    return ctx;
  }
  /* 오디오 그래프 구성 — 실시간 ctx는 물론 검증용 OfflineAudioContext에도 그대로 붙일 수 있다 */
  _buildGraph(ctx) {
    this.ctx = ctx;

    // 신호 흐름: 파트 → (dry | 홀 리버브) → 톤/EQ → 컴프 → 리미터 → 마스터
    this.filter = biquad(ctx, 'lowpass', 12000, 0.55);
    // 저역(콘트라베이스·첼로·팀파니·호른·합창)의 깊이를 살짝 올리고,
    // 3kHz 대역은 덜어 77~97명이 겹쳐도 귀가 아프지 않게 한다.
    const eqLow = biquad(ctx, 'lowshelf', 175, 0.7); eqLow.gain.value = 2.6;
    const eqMid = biquad(ctx, 'peaking', 3200, 0.9); eqMid.gain.value = -1.8;
    const eqHigh = biquad(ctx, 'highshelf', 7800, 0.6); eqHigh.gain.value = 0.4;
    this.eqMid = eqMid;

    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -20; this.comp.knee.value = 20; this.comp.ratio.value = 2.6;
    this.comp.attack.value = 0.010; this.comp.release.value = 0.30;

    this.limit = ctx.createDynamicsCompressor();
    this.limit.threshold.value = -9.5; this.limit.knee.value = 4; this.limit.ratio.value = 20;
    this.limit.attack.value = 0.0015; this.limit.release.value = 0.10;

    this.master = ctx.createGain(); this.master.gain.value = 0.0;
    // 안전판 — 어떤 편성에서도 파형이 ±1 을 넘지 않게 부드럽게 눌러 준다
    this.softclip = ctx.createWaveShaper();
    const N = 2048, curve = new Float32Array(N), knee = 0.62;
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * 2 - 1;
      const a = Math.abs(x), sgn = x < 0 ? -1 : 1;
      curve[i] = a <= knee ? x : sgn * (knee + (0.985 - knee) * Math.tanh((a - knee) / (1 - knee) * 2.2));
    }
    this.softclip.curve = curve;
    this.softclip.oversample = '2x';
    this.dry = ctx.createGain(); this.dry.gain.value = 0.78;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.30 * this.revAmt;
    this.rev = ctx.createConvolver();
    this.rev.buffer = this._impulse(ctx, 3.6, 2.2);
    const revLp = biquad(ctx, 'lowpass', 5200, 0.5);

    this.dry.connect(this.filter);
    this.rev.connect(revLp); revLp.connect(this.wet); this.wet.connect(this.filter);
    this.filter.connect(eqLow); eqLow.connect(eqMid); eqMid.connect(eqHigh);
    eqHigh.connect(this.comp); this.comp.connect(this.limit);
    this.limit.connect(this.master); this.master.connect(this.softclip);
    this.softclip.connect(ctx.destination);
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
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - p, decay) * (ch ? 0.9 : 1);
      }
      [0.019, 0.031, 0.047, 0.071, 0.093, 0.127].forEach((sec, k) => {
        const idx = Math.floor(sec * rate) + ch * 37;
        if (idx < len) d[idx] += (k % 2 ? -1 : 1) * (0.46 - k * 0.06);
      });
    }
    return buf;
  }
  /* 파트 버스(패닝 + 리버브 송신) — 한 번만 만들어 재사용 */
  busFor(partId) {
    if (this.buses[partId]) return this.buses[partId];
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = (TRIM[partId] ?? 1) * 0.9;
    const pan = ctx.createStereoPanner();
    pan.pan.value = PAN[partId] ?? 0;
    g.connect(pan);
    pan.connect(this.dry);
    const wet = ctx.createGain();
    wet.gain.value = WET[partId] ?? 0.34;
    pan.connect(wet); wet.connect(this.rev);
    this.buses[partId] = g;
    return g;
  }

  /* ── 샘플 미리 받기 ── */
  async prepare(partIds) {
    await this.ensure();
    const ctx = this.ctx;
    const setKeys = new Set();
    partIds.forEach(id => {
      const inst = INSTR[id];
      if (!inst) return;
      if (ONE_SHOT[inst]) this.bank.loadOneShot(ctx, inst, ONE_SHOT[inst]);
      else setKeys.add(inst);
    });
    await Promise.all([...setKeys].map(k => this.bank.loadSet(ctx, k)));
    return this.sampleStats;
  }

  setDynamics(v) {
    this.dyn = clamp(v, 0, 1);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._applyMaster(t);
    this.filter.frequency.setTargetAtTime(5200 + this.dyn * 6800, t, 0.12);
    this._applyWet(t);
  }
  /* 편성 규모 → 홀 공간감 */
  setGrand(g) {
    this.grand = clamp(g, 0, 1);
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this._applyWet(t);
      // 편성이 클수록 홀 전체를 채우는 음량으로
      this._applyMaster(t);
    }
  }
  /* v2.3 — 전체 음량 (0~1). 마스터 게인에 바로 반영된다 */
  setVolume(v) {
    this.vol = clamp(v, 0, 1);
    if (this.ctx) this._applyMaster(this.ctx.currentTime);
    return this.vol;
  }
  /* v2.3 — 콘서트홀 잔향 세기 (0~1). 0이면 마른 소리, 1이면 기본 홀 울림 */
  setReverb(v) {
    this.revAmt = clamp(v, 0, 1);
    if (this.ctx) this._applyWet(this.ctx.currentTime);
    return this.revAmt;
  }
  _applyWet(t) {
    if (!this.ctx || !this.wet) return;
    const base = 0.30 + (1 - this.dyn) * 0.09 + this.grand * 0.23;
    this.wet.gain.setTargetAtTime(base * this.revAmt, t || this.ctx.currentTime, 0.22);
  }
  _applyMaster(t) {
    if (!this.ctx || !this.master) return;
    // 헤드룸 확보: 풀 편성 ff 에서도 피크가 0.5 언저리에 머물도록
    const g = (0.290 + this.dyn * 0.235) * (0.86 + this.grand * 0.26) * this.vol;
    this.master.gain.setTargetAtTime(g, t || this.ctx.currentTime, 0.15);
  }
  fade(level, dur = 0.2) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(level, t, dur / 3);
  }

  /* ── 음 하나 재생: 샘플이 있으면 샘플, 없으면 신스 ── */
  play(partId, midi, t, dur, vel = 1, members = 1, prio = 1) {
    if (!this.ctx) return;
    const inst = INSTR[partId];
    if (inst && this.bank.has(inst)) {
      try { this._playSample(partId, inst, midi, t, dur, vel, members, prio); return; } catch (e) {
        (window.__audioErrs = window.__audioErrs || []).push('sample:' + partId + ':' + (e && e.message));
      }
    }
    if (!VOICE[partId]) return;
    const tr = TRIM[partId] ?? 0.9;
    try { VOICE[partId](this.ctx, this.busFor(partId), midi, t, dur, clamp(vel, 0.04, 1.3) * tr); } catch (e) {
      (window.__audioErrs = window.__audioErrs || []).push(partId + ': ' + (e && e.message));
    }
  }

  /* ── 동시 발음 수 관리(모바일 버퍼 언더런 방지) ── */
  _room(now) {
    const v = this._voices || (this._voices = []);
    let w = 0;
    for (let i = 0; i < v.length; i++) if (v[i].end > now) v[w++] = v[i];
    v.length = w;
    return { list: v, count: w };
  }
  /* 자리가 모자랄 때 낮은 우선순위(반주) 음부터 조용히 비켜 세운다 — 선율은 절대 지우지 않는다 */
  _duck(room, want, alreadyCounted, now) {
    if (room.count <= want) return;
    let n = 0;
    const cand = room.list.filter(e => e.prio <= 1 && e.end > now + 0.05)
      .sort((a, b) => (a.prio - b.prio) || (b.end - a.end));
    for (const e of cand) {
      if (room.count <= want) break;
      try { e.duck(); } catch (err) { }
      const i = room.list.indexOf(e);
      if (i >= 0) { room.list.splice(i, 1); room.count--; n++; }
    }
    this.stats.ducked += n;
  }

  _playSample(partId, inst, midi, t, dur, vel, members, prio = 1) {
    const ctx = this.ctx, bank = this.bank;
    const hit = bank.pick(inst, midi);
    if (!hit) return false;
    const now = ctx.currentTime;
    const room = this._room(now);
    const p = prio || 1;
    if (room.count >= MAX_VOICES) {
      if (p >= 2) {
        // 선율·저음·리듬·합창은 생략하지 않는다 — 반주(1)를 잠시 비켜 세우고 자리를 만든다
        this._duck(room, MAX_VOICES - 1, now);
        if (room.count >= HARD_VOICES && p < 3) { this.stats.skipped[partId] = (this.stats.skipped[partId] || 0) + 1; return false; }
      } else {
        this.stats.skipped[partId] = (this.stats.skipped[partId] || 0) + 1;
        return false;
      }
    }

    const m = clamp(members || 1, 1, 12);
    const isS = !!SUSTAIN[inst];
    const fx = SAMPLE_FX[inst];
    const isHarp = inst === 'harp';
    // 단원 수 → 겹 수(최대 2겹). 노드를 늘리는 대신 리버브·EQ로 두께를 낸다
    const layers = (m >= 4 && p >= 2 && room.count < MAX_VOICES - 8 && room.count < HARD_VOICES) ? 2 : 1;
    const spreadCents = 3 + m * 1.6;
    const jitter = 0.004 + m * 0.002;
    const peak = clamp(vel, 0.03, 1.4);
    const v = peak / Math.sqrt(layers) * 0.82;
    const out = this.busFor(partId);
    const t0 = Math.max(t, now + 0.004);
    const rateBase = Math.pow(2, (midi - hit.midi) / 12);
    const bufDur = hit.buf.duration;
    const natural = bufDur / rateBase;
    // 지속 악기는 음 길이 그대로, 타현·타악은 샘플의 자연 감쇠까지
    // 하프는 짧은 음도 줄이 살아 있게 길게 울린다(콘서트 하프의 잔향)
    const hold = isHarp
      ? Math.max(0.36, Math.min(natural * 0.94, Math.max(dur * 1.9, 1.6)))
      : Math.max(0.10, Math.min(dur, isS ? 12 : Math.min(2.8, natural)));
    // 레가토 테일 — 음이 끝난 뒤에도 다음 음과 겹쳐 감쇠한다(뚝 끊김 제거)
    const over = isHarp ? 0.5 : (isS ? clamp(dur * 0.34, 0.045, 0.13) : clamp(dur * 0.16, 0.0, 0.05));
    // 어택은 음 길이에 비례: 16분음파는 8~13ms, 긴 음은 18~24ms
    const atk = isHarp ? 0.007 : clamp(dur * 0.12, 0.008, 0.024);
    const relTC = isHarp ? 0.34 : (isS ? clamp(0.05 + hold * 0.012, 0.05, 0.075) : clamp(0.06 + hold * 0.05, 0.07, 0.16));
    const needLoop = isS && natural < hold + over + 0.06;
    // v2.4 — samples.js 의 ls·le(초)를 그대로 쓴다. 루프 길이가 파형 주기의 정수배라
    //        디코드 지연이 있어도 이음매 위상이 어긋나지 않는다. 값이 없으면 기존 비율.
    const lp0 = clamp(hit.ls != null ? hit.ls : 0.42 * bufDur, 0, bufDur - 0.25);
    const lp1 = clamp(hit.le != null ? hit.le : 0.86 * bufDur, lp0 + 0.2, bufDur);

    for (let i = 0; i < layers; i++) {
      const src = ctx.createBufferSource();
      src.buffer = hit.buf;
      const cents = i === 0 ? rnd(-1.2, 1.2) : rnd(spreadCents * 0.5, spreadCents) * (i % 2 ? -1 : 1);
      const rate = rateBase * Math.pow(2, cents / 1200);
      src.playbackRate.value = rate;
      if (needLoop && lp1 > lp0 + 0.2) {
        src.loop = true;
        src.loopStart = lp0;
        src.loopEnd = lp1;
      }
      const g = ctx.createGain();
      const st = t0 + (i === 0 ? 0 : rnd(jitter * 0.4, jitter));
      const end = st + hold + over;
      // 부드러운 어택 → 누르는 동안 거의 일정 → 지수 릴리즈(다음 음과 크로스페이드)
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(v, st + atk);
      g.gain.setTargetAtTime(v * 0.97, st + atk, Math.max(0.55, hold * 1.8));
      if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(end);
      else g.gain.setValueAtTime(v * 0.95, end);
      g.gain.setTargetAtTime(0.00005, end, relTC);
      const stopAt = end + relTC * 4.2 + 0.04;
      const pn = ctx.createStereoPanner();
      pn.pan.value = clamp((PAN[partId] ?? 0) + (layers > 1 ? (i - 0.5) * 0.16 : 0), -1, 1);
      src.connect(g);
      // 악기별 음색 후처리 — 플루트의 얇은 고음·하프의 딱딱한 플럭을 다듬는다
      let post = g;
      if (fx) {
        const lp = biquad(ctx, 'lowpass', fx.lp, fx.lpQ); post.connect(lp); post = lp;
        if (fx.dip) { const d = biquad(ctx, 'peaking', fx.dip[0], fx.dip[1], fx.dip[2]); post.connect(d); post = d; }
        if (fx.ls) { const ls = biquad(ctx, 'lowshelf', fx.ls[0], fx.ls[1], fx.ls[2]); post.connect(ls); post = ls; }
        if (fx.hs) { const hs = biquad(ctx, 'highshelf', fx.hs[0], fx.hs[1], fx.hs[2]); post.connect(hs); post = hs; }
      }
      post.connect(pn); pn.connect(out);
      // 플루트: 아주 옅은 비브라토를 서서히 넣어 숨결처럼 노래하게
      if (fx && fx.vibCents) {
        try {
          const lfo = ctx.createOscillator(); lfo.type = 'sine';
          lfo.frequency.setValueAtTime(fx.vibHz * rnd(0.97, 1.03), st);
          const lg = ctx.createGain();
          lg.gain.setValueAtTime(0, st);
          lg.gain.linearRampToValueAtTime(fx.vibCents, st + Math.min(0.55, Math.max(0.18, hold * 0.5)));
          lfo.connect(lg); lg.connect(src.detune);
          lfo.start(st); lfo.stop(stopAt);
        } catch (e) { }
      }
      src.start(st);
      src.stop(stopAt);
      const rec = {
        end: stopAt, prio: p, partId,
        duck: () => {
          const tn = ctx.currentTime;
          try {
            if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(tn);
            else g.gain.cancelScheduledValues(tn);
            g.gain.setTargetAtTime(0.00005, tn, 0.014);
            src.stop(tn + 0.10);
          } catch (e) { }
        },
      };
      room.list.push(rec);
      room.count++;
      this.stats.played++;
      if (room.count > (this.stats.maxVoices || 0)) this.stats.maxVoices = room.count;
    }
    return true;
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

/* 플루트 옥타브 정리 — 곡의 선율이 높은 음역에 몰려 있으면 한 옥타브 내려
   플루트의 따뜻한 중음역(5옥타브)에서 노래하게 한다. 곡마다 한 번만 계산해
   같은 곡 안에서는 항상 같은 옥타브를 쓴다(음마다 튀지 않게). */
const FLUTE_OCT = new WeakMap();
function fluteOctave(piece) {
  let v = FLUTE_OCT.get(piece);
  if (v !== undefined) return v;
  const mel = piece.mel || [];
  let sum = 0, n = 0;
  for (const m of mel) { sum += noteToMidi(m[1]); n++; }
  const avg = n ? sum / n : 72;
  v = 0;
  while (avg + v > 76 && v > -12) v -= 12;
  while (avg + v < 60 && v < 12) v += 12;
  FLUTE_OCT.set(piece, v);
  return v;
}

const ROLE_GAIN = {
  melody: 1.12, harmony: 0.5, bass: 0.72, subbass: 0.45, arp: 0.54, chordal: 0.34,
  rhythm: 0.8, fanfare: 0.62, squeak: 0.58, clang: 0.5, ting: 0.45, cracks: 0.46, choir: 0.32,
  grandchoir: 0.42, snare: 0.80, lowreed: 0.56, sax: 0.62, mallet: 0.70, slide: 0.5,
};

/* 한 스텝(16분음표)에서 파트가 낼 음 목록 */
export function notesForStep(piece, step, part) {
  // 파트 상태 객체에 역할(role)이 빠져 있어도 악기 정의에서 되살린다(무음 방지)
  const role = part.role || (PART_BY_ID[part.id] && PART_BY_ID[part.id].role);
  const spb = piece.beats * 4;            // 4/4=16, 3/4=12 스텝
  const totalSteps = spb * piece.bars;    // 한 바퀴(전체 마디) 길이
  // 무한 반복 대응: 스텝을 곡 길이로 접어서 조회한다.
  // (예전에는 생 step으로 조회해 2바퀴째부터 멜로디가 통째로 사라졌다)
  const stepInPiece = ((step % totalSteps) + totalSteps) % totalSteps;
  const bar = Math.floor(stepInPiece / spb) % piece.bars;
  const sIB = stepInPiece % spb;
  const chord = chordTones(piece.chords[bar]);
  const mel = getMel(piece);
  const m = mel.get(stepInPiece);
  const root = noteToMidi(chord.root + '3');
  const tones = chord.intervals.map(i => root + i);
  const accent = (piece.accent || []).includes(bar);
  const halfBar = spb / 2;
  const out = [];

  switch (role) {
    case 'melody': {
      // 선율은 악보 그대로. 플루트만 곡의 음역에 맞춰 옥타브를 정해 부른다.
      if (m) {
        let md = m.midi;
        if (part.id === 'flute') {
          md += fluteOctave(piece);
          if (md < 55) md += 12;
          if (md > 93) md -= 12;
        }
        out.push({ midi: md, dur: m.dur });
      }
      break;
    }
    case 'harmony':
      if (sIB % 4 === 0) {
        const idx = part.id === 'horn' ? 0 : part.id === 'oboe' ? 2 : 1;
        out.push({ midi: tones[Math.min(idx, tones.length - 1)], dur: 4 });
      }
      break;
    case 'bass':
      if (sIB === 0) out.push({ midi: noteToMidi(chord.root + '2'), dur: 8 });
      else if (sIB === halfBar) out.push({ midi: noteToMidi(chord.root + '2') + 7, dur: 4 });
      break;
    case 'subbass':
      if (sIB === 0) out.push({ midi: noteToMidi(chord.root + '1'), dur: spb - 2 });
      break;
    case 'arp': {
      /* 실제 하프 주법 — 왼손 저음이 마디를 받치고, 오른손이 화음을 물결처럼 굴린다.
         같은 세기로 통통 튀던 8분음표 대신, 오르내리는 선과 여리게~부드러운 강약을 준다. */
      const idxs = [0, 1, 2, 1];
      const vel = [1.00, 0.68, 0.86, 0.60, 0.96, 0.66, 0.82, 0.58];
      if (sIB === 0) out.push({ midi: tones[0], dur: Math.min(10, spb - 2), vel: 1.0 });
      if (sIB % 2 === 0) {
        const k = sIB / 2;
        const oct = (k === 3 || k === 7) ? 24 : 12;
        out.push({ midi: tones[idxs[k % 4] % tones.length] + oct, dur: Math.max(4, 9 - k), vel: vel[k] });
      }
      break;
    }
    case 'chordal':
      if (sIB === 0) tones.forEach(md => out.push({ midi: md + 12, dur: halfBar }));
      break;
    case 'rhythm':
      if (sIB === 0) out.push({ midi: noteToMidi(chord.root + '2'), dur: 4, vel: 1.1 });
      else if (sIB === halfBar) out.push({ midi: noteToMidi(chord.root + '2') + 7, dur: 2, vel: 0.8 });
      else if (accent && sIB === spb - 4) out.push({ midi: noteToMidi(chord.root + '2'), dur: 2, vel: 0.6 });
      break;
    case 'fanfare':
      if (accent && sIB === 0) out.push({ midi: (m ? m.midi : tones[2]) + 0, dur: 4, vel: 1.05 });
      else if (accent && sIB === halfBar) out.push({ midi: tones[2] + 12, dur: 2, vel: 0.85 });
      else if (sIB === 0 && bar % 2 === 0) out.push({ midi: tones[1] + 12, dur: 2, vel: 0.55 });
      break;
    case 'squeak':
      if (m && sIB % 4 === 0 && (bar + sIB / 4) % 2 === 0) out.push({ midi: m.midi + 12, dur: Math.min(6, m.dur + 2), vel: 0.95 });
      break;
    case 'clang':
      if (sIB === 0 || sIB === halfBar) out.push({ midi: noteToMidi(chord.root + '3'), dur: 2, vel: accent ? 1.05 : 0.75 });
      break;
    case 'ting':
      if (accent && sIB === 0) out.push({ midi: 84, dur: 8, vel: 1.0 });
      break;
    case 'cracks':
      if (m && !accent) out.push({ midi: m.midi + 12, dur: m.dur, vel: 0.9 });
      break;
    case 'choir':
      if (sIB === 0) [0, 1, 2].forEach(i => out.push({ midi: tones[Math.min(i, tones.length - 1)] + 12, dur: 4, vel: 0.9 }));
      break;
    /* 정통 합창단: 마디마다 긴 화음을 깔고, 클라이맥스(악센트)에서는 선율을 한 옥타브 아래에서 함께 부른다 */
    case 'grandchoir': {
      if (sIB === 0) {
        const voice = [0, 1, 2];
        voice.forEach((vi, k) => {
          const md = tones[Math.min(vi, tones.length - 1)] + 12;
          out.push({ midi: md, dur: spb - 1, vel: 0.52 + k * 0.04 });
        });
        // 베이스 성부는 옥타브 아래로 두껍게
        out.push({ midi: tones[0] + 0, dur: spb - 1, vel: 0.44 });
      }
      if (m && sIB % 8 === 0 && (accent || bar % 4 === 0)) {
        out.push({ midi: m.midi - 12, dur: Math.min(8, Math.max(2, m.dur)), vel: 0.78 });
      }
      break;
    }
    /* ── v2.2 신규 역할 ── */
    case 'snare': {
      // 볼레로: 그 유명한 16분음표 리듬(4스텝마다 강세) / 다른 곡: 군고 행진 리듬
      if (piece.layered) {
        const acc = (sIB % 4 === 0) ? 1.12 : (sIB % 2 === 0 ? 0.86 : 0.60);
        out.push({ midi: 60 + Math.round((acc - 0.5) * 4), dur: 1, vel: acc });
      } else if (sIB === 0) out.push({ midi: 64, dur: 1, vel: 1.05 });
      else if (sIB % 4 === 0) out.push({ midi: 62, dur: 1, vel: 0.82 });
      else if (sIB % 2 === 0) out.push({ midi: 61, dur: 1, vel: 0.52 });
      break;
    }
    case 'lowreed': {
      // 바순 — 마디 뿌리 저음을 길게 깔고, 반마디에서 화음 3음을 받친다.
      // 가끔 주제 선율을 두 옥타브 아래에서 함께 노래한다.
      if (sIB === 0) out.push({ midi: Math.max(34, tones[0] - 12), dur: spb - 1, vel: 0.9 });
      else if (sIB === halfBar) out.push({ midi: Math.max(34, tones[1] - 12), dur: 4, vel: 0.7 });
      else if (sIB % 4 === 2) out.push({ midi: Math.max(34, tones[2] - 12), dur: 3, vel: 0.5 });
      if (m && sIB === 0 && bar % 2 === 0) {
        out.push({ midi: Math.max(36, m.midi - 24), dur: Math.min(6, Math.max(2, m.dur)), vel: 0.78 });
      }
      break;
    }
    case 'sax': {
      // 색소폰 — 테너 음역의 화음 + 살짝 늦게 따라오는 카운터 선율
      if (sIB % 4 === 0) out.push({ midi: tones[1], dur: 3, vel: 0.62 });
      else if (sIB % 4 === 2) out.push({ midi: tones[Math.min(2, tones.length - 1)], dur: 2, vel: 0.48 });
      if (m && sIB % 8 === 4) out.push({ midi: m.midi - 12, dur: 2, vel: 0.66 });
      break;
    }
    case 'mallet': {
      // 첼레스타 — 높은 음역의 반짝이는 아르페지오
      if (sIB % 2 === 0) {
        const k = (sIB / 2) % 4;
        const idx = [0, 1, 2, 1][k];
        out.push({ midi: Math.min(88, tones[idx % tones.length] + 24 + (k === 0 ? 12 : 0)), dur: 2, vel: k === 0 ? 0.46 : 0.32 });
      }
      break;
    }
    case 'slide': {
      // 트롬본 — 마디를 받치는 금관 화음, 악센트에서는 반마디에서 밀어 올린다
      if (sIB === 0) out.push({ midi: Math.max(46, tones[1] - 12), dur: spb - 2, vel: 0.85 });
      if (sIB === halfBar) out.push({ midi: Math.max(46, tones[2] - 12), dur: accent ? halfBar - 1 : 3, vel: accent ? 0.72 : 0.5 });
      break;
    }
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
    this.step = 0; this.running = true; this._lastLayer = -1;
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
  /* 연주 도중 곡 바꾸기: 다음 마디 첫 박에 갈아타고, 그 박을 새 곡의 step 0으로 삼는다 */
  setPiece(piece, bpm) {
    this.pendingPiece = piece;
    if (bpm) this.bpm = clamp(bpm, 40, 200);
  }
  get stepDur() { return 60 / this.bpm / 4; }   // 16분음표 스텝
  /* v2.3 — 한 바퀴(1완주) 길이. 볼레로는 13겹 적층이 다 쌓일 때까지가 한 바퀴다 */
  get passSteps() {
    const p = this.piece;
    if (!p) return 0;
    const spb = p.beats * 4;
    if (p.layered && p.layers && p.layers.length) return p.layers.length * (p.barsPerLayer || 4) * spb;
    return (p.bars || 8) * spb;
  }
  /* ── 볼레로식 적층 안내 ──────────────────────────────────────────
     piece.layers = [{ label, parts:[...] }, ...] 이면 barsPerLayer 마디마다
     새 악기가 한 겹씩 합류하고, 겹이 쌓일수록 음량도 커진다(자동 크레셴도).
     곡의 전체 바퀴(cycle)가 끝나면 다시 1겹(스네어)부터 시작한다. */
  _layerInfo(piece) {
    if (this._layerCache && this._layerCache.piece === piece) return this._layerCache;
    const layers = (piece && piece.layers) || null;
    let first = null;
    if (piece && piece.layered && layers && layers.length) {
      first = {};
      layers.forEach((L, i) => (L.parts || []).forEach(id => { if (first[id] == null) first[id] = i; }));
    }
    this._layerCache = { piece, layers, first };
    return this._layerCache;
  }
  _layerAt(piece, step, spb) {
    const info = this._layerInfo(piece);
    if (!info.first) return null;
    const bars = Math.floor(step / spb);
    const bpl = piece.barsPerLayer || 4;
    const cycle = info.layers.length * bpl;
    const phase = ((bars % cycle) + cycle) % cycle;
    const index = Math.min(info.layers.length - 1, Math.floor(phase / bpl));
    const t = info.layers.length > 1 ? index / (info.layers.length - 1) : 1;
    const L = info.layers[index];
    return { index, count: info.layers.length, label: L.label, parts: L.parts || [], first: info.first,
      gain: 0.55 + 0.85 * t, progress: phase / cycle };
  }
  _tick() {
    if (!this.running || !this.piece) return;
    const ctx = this.audio.ctx;
    // 탭이 멈춰 있었거나 메인 스레드가 밀렸으면, 밀린 음을 몰아치지 않고 현재 시각으로 당긴다
    // (밀린 스텝을 그대로 예약하면 모든 음이 '지금'에 몰려 화음처럼 뭉치고 그 뒤가 비는 '뚝' 현상이 생긴다)
    if (this.nextTime < ctx.currentTime - 0.12) {
      const skip = Math.ceil((ctx.currentTime - this.nextTime) / this.stepDur);
      this.step += skip;
      this.nextTime += skip * this.stepDur;
    }
    // 메인 스레드가 무거워도 끊기지 않도록 1초 앞까지 미리 예약한다
    const horizon = ctx.currentTime + 1.0;
    let guard = 0;
    while (this.nextTime < horizon && guard++ < 192) {
      this._scheduleStep(this.step, this.nextTime);
      this.nextTime += this.stepDur;
      this.step++;
    }
  }
  _scheduleStep(step, t) {
    if (this.pendingPiece && (step % (this.piece.beats * 4)) === 0) {
      this.piece = this.pendingPiece; this.pendingPiece = null;
      // 곡 전환 시 스텝을 0으로 되돌린다 — 곡이 길어 step > 128인 상태에서 넘어가도
      // 새 곡의 1마디 1박부터 멜로디가 나오게 하기 위함
      step = 0; this.step = 0;
    }
    const piece = this.piece;
    const spb = piece.beats * 4;
    /* v2.3 — 한 곡을 꾸같이 다 연주했으면 알린다(한 곡 연주 모드에서 다음 곡으로) */
    const ps = this.passSteps;
    if (ps && step > 0 && step % ps === 0 && this.hooks.onPass) this.hooks.onPass({ time: t, step, piece });
    const sIB = step % spb;
    const lay = this._layerAt(piece, step, spb);
    if (lay && this._lastLayer !== lay.index) {
      this._lastLayer = lay.index;
      if (this.hooks.onLayer) this.hooks.onLayer({ ...lay, time: t });
    }
    // 파트별 음
    for (const part of this.parts) {
      if (!part.on || !part.unlocked) continue;
      // 아직 등장 차례가 오지 않은 악기는 이 곡에서 조용히 기다린다
      if (lay && lay.first[part.id] != null && lay.index < lay.first[part.id]) continue;
      const notes = notesForStep(piece, step, part);
      if (!notes.length) continue;
      const g = this.gainOf(part) * (lay ? lay.gain : 1);
      if (g <= 0.001) continue;
      notes.forEach(n => {
        const durSec = Math.max(0.12, n.dur * this.stepDur);
        const role = part.role || (PART_BY_ID[part.id] && PART_BY_ID[part.id].role);
        this.audio.play(part.id, n.midi, t, durSec, n.vel * g, part.members || 1, rolePriority(role));
        if (n.vel * g > 0.06) {
          this.hooks.onNote && this.hooks.onNote({ time: t, partId: part.id, vel: n.vel * g, midi: n.midi });
        }
      });
    }
    if (sIB % 4 === 0) {
      this.hooks.onBeat && this.hooks.onBeat({ time: t, step, bar: Math.floor(step / spb), beat: sIB / 4,
        barInPiece: Math.floor(step / spb) % piece.bars, beats: piece.beats });
    }
  }
}
