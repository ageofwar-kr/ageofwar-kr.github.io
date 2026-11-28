/* ===== 그랜드 오케스트라 — audio.js =====
   Web Audio 오케스트라 신디사이저 + 콘서트홀 리버브 + 다중 파트 시퀀서 */
import { chordTones, noteToMidi, midiToFreq } from './data.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

/* ── 공통 헬퍼 ── */
function gainNode(ctx, dest, v = 1) {
  const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g;
}
function setEnv(param, t, peak, attack, hold, release) {
  param.cancelScheduledValues(t);
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  param.setTargetAtTime(Math.max(0.0002, peak), t + attack, Math.max(0.02, hold));
  param.setTargetAtTime(0.0001, t + attack + Math.max(0.02, hold) + 0.01, release / 3);
}
function osc(ctx, type, freq, t) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); return o;
}
function vibrato(ctx, oscs, freq, depthCents, t, dur) {
  const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.setValueAtTime(freq, t);
  const gg = ctx.createGain();
  gg.gain.setValueAtTime(0, t);
  gg.gain.linearRampToValueAtTime(depthCents, t + Math.min(0.35, dur * 0.4));
  lfo.connect(gg);
  oscs.forEach(o => gg.connect(o.detune));
  lfo.start(t); lfo.stop(t + dur + 1.4);
}
function noiseBurst(ctx, dest, t, dur, freq, q, peak) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
  const g = ctx.createGain(); g.gain.value = peak;
  src.connect(bp); bp.connect(g); g.connect(dest);
  src.start(t); src.stop(t + dur + 0.02);
}

/* ── 악기별 보이스 ── */
const VOICE = {
  violin(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2100 + vel * 2200; lp.Q.value = 0.9;
    const g = gainNode(ctx, out, 0); lp.connect(g);
    const a = osc(ctx, 'sawtooth', f, t), b = osc(ctx, 'sawtooth', f, t);
    b.detune.value = 7; a.detune.value = -6;
    a.connect(lp); b.connect(lp);
    setEnv(g.gain, t, 0.16 * vel, 0.09, Math.min(0.05, dur), 0.42);
    vibrato(ctx, [a, b], 5.3, 9, t, dur);
    const end = t + dur + 0.5; a.start(t); b.start(t); a.stop(end); b.stop(end);
  },
  cello(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1150 + vel * 900; lp.Q.value = 1.1;
    const g = gainNode(ctx, out, 0); lp.connect(g);
    const a = osc(ctx, 'sawtooth', f, t), b = osc(ctx, 'sawtooth', f, t);
    b.detune.value = -8; a.detune.value = 5;
    a.connect(lp); b.connect(lp);
    setEnv(g.gain, t, 0.19 * vel, 0.1, Math.min(0.06, dur), 0.5);
    vibrato(ctx, [a, b], 4.7, 10, t, dur);
    const end = t + dur + 0.6; a.start(t); b.start(t); a.stop(end); b.stop(end);
  },
  flute(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const g = gainNode(ctx, out, 0);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6200; lp.connect(g);
    const a = osc(ctx, 'sine', f, t), b = osc(ctx, 'triangle', f * 2, t);
    const bg = ctx.createGain(); bg.gain.value = 0.12; b.connect(bg); bg.connect(lp);
    a.connect(lp);
    setEnv(g.gain, t, 0.17 * vel, 0.05, Math.min(0.05, dur), 0.35);
    vibrato(ctx, [a, b], 5.6, 7, t, dur);
    noiseBurst(ctx, out, t, 0.06, 3200, 1.2, 0.05 * vel);
    const end = t + dur + 0.4; a.start(t); b.start(t); a.stop(end); b.stop(end);
  },
  oboe(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1050 + f * 0.25; bp.Q.value = 2.6;
    const g = gainNode(ctx, out, 0);
    const a = osc(ctx, 'sawtooth', f, t);
    a.connect(bp); bp.connect(g);
    setEnv(g.gain, t, 0.2 * vel, 0.06, Math.min(0.04, dur), 0.32);
    vibrato(ctx, [a], 5.0, 6, t, dur);
    const end = t + dur + 0.35; a.start(t); a.stop(end);
  },
  clarinet(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1900; lp.Q.value = 0.8;
    const g = gainNode(ctx, out, 0);
    const a = osc(ctx, 'square', f, t); a.connect(lp); lp.connect(g);
    setEnv(g.gain, t, 0.11 * vel, 0.05, Math.min(0.05, dur), 0.3);
    vibrato(ctx, [a], 4.4, 6, t, dur);
    const end = t + dur + 0.32; a.start(t); a.stop(end);
  },
  trumpet(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.linearRampToValueAtTime(4200 + vel * 1800, t + 0.07);
    lp.frequency.setTargetAtTime(2600, t + 0.12, 0.3);
    const g = gainNode(ctx, out, 0); lp.connect(g);
    const a = osc(ctx, 'sawtooth', f, t), b = osc(ctx, 'square', f, t);
    b.detune.value = 4;
    const bg = gainNode(ctx, lp, 0.35);
    a.connect(lp); b.connect(bg);
    setEnv(g.gain, t, 0.14 * vel, 0.035, Math.min(0.04, dur), 0.3);
    vibrato(ctx, [a, b], 5.2, 5, t, dur);
    const end = t + dur + 0.35; a.start(t); b.start(t); a.stop(end); b.stop(end);
  },
  horn(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1250; lp.Q.value = 0.7;
    const g = gainNode(ctx, out, 0); lp.connect(g);
    const a = osc(ctx, 'triangle', f, t), b = osc(ctx, 'sawtooth', f, t);
    const bg = gainNode(ctx, lp, 0.3); b.connect(bg);
    a.connect(lp);
    setEnv(g.gain, t, 0.19 * vel, 0.13, Math.min(0.06, dur), 0.45);
    vibrato(ctx, [a, b], 4.6, 7, t, dur);
    const end = t + dur + 0.55; a.start(t); b.start(t); a.stop(end); b.stop(end);
  },
  harp(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const g = gainNode(ctx, out, 0);
    [1, 2, 3].forEach((k, i) => {
      const o = osc(ctx, 'sine', f * k, t);
      const gg = gainNode(ctx, g, [1, 0.35, 0.14][i] * 0.13 * vel);
      o.connect(gg);
      o.start(t); o.stop(t + 2.2);
      gg.gain.setValueAtTime([1, 0.35, 0.14][i] * 0.13 * vel, t);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 1.4 / k);
    });
  },
  piano(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const g = gainNode(ctx, out, 0);
    [1, 2.003, 3.01, 4.02].forEach((k, i) => {
      const o = osc(ctx, 'sine', f * k, t);
      const p = [1, 0.4, 0.2, 0.1][i] * 0.1 * vel;
      const gg = gainNode(ctx, g, p);
      o.connect(gg); o.start(t); o.stop(t + 2.6);
      gg.gain.setValueAtTime(p, t);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(2.4, 1.8 / Math.sqrt(k)));
    });
    noiseBurst(ctx, out, t, 0.02, 2500, 1, 0.03 * vel);
  },
  timpani(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const g = gainNode(ctx, out, 0);
    const o = osc(ctx, 'sine', f * 1.45, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    o.connect(g);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.4 * vel, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o.start(t); o.stop(t + 1.6);
    noiseBurst(ctx, out, t, 0.1, 220, 0.7, 0.22 * vel);
  },
  contrabass(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 0.8;
    const g = gainNode(ctx, out, 0); lp.connect(g);
    const a = osc(ctx, 'sawtooth', f, t), b = osc(ctx, 'sine', f, t);
    a.connect(lp); b.connect(lp);
    setEnv(g.gain, t, 0.28 * vel, 0.09, Math.min(0.06, dur), 0.4);
    const end = t + dur + 0.5; a.start(t); b.start(t); a.stop(end); b.stop(end);
  },
  /* ── 병맛 ── */
  chicken(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 2.2;
    const g = gainNode(ctx, out, 0); bp.connect(g);
    const o = osc(ctx, 'sawtooth', f * 0.55, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.05);
    o.frequency.exponentialRampToValueAtTime(f * 0.95, t + 0.16);
    o.connect(bp);
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 18;
    const lg = ctx.createGain(); lg.gain.value = 30; lfo.connect(lg); lg.connect(o.detune);
    lfo.start(t); lfo.stop(t + 1.2);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.2 * vel, t + 0.01);
    g.gain.setTargetAtTime(0.0001, t + 0.12, 0.05);
    o.start(t); o.stop(t + (dur > 0.35 ? 0.9 : 0.4));
    if (dur > 0.35) {
      const o2 = osc(ctx, 'sawtooth', f * 0.8, t + 0.22);
      o2.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.28);
      o2.frequency.exponentialRampToValueAtTime(f * 0.75, t + 0.42);
      const g2 = gainNode(ctx, bp, 0); o2.connect(g2);
      g2.gain.setValueAtTime(0.0001, t + 0.22);
      g2.gain.linearRampToValueAtTime(0.16 * vel, t + 0.23);
      g2.gain.setTargetAtTime(0.0001, t + 0.34, 0.05);
      o2.start(t + 0.22); o2.stop(t + 0.6);
    }
  },
  potlid(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi) * 6;
    const g = gainNode(ctx, out, 0);
    [1, 2.76, 5.41, 8.93, 11.7].forEach((k, i) => {
      const o = osc(ctx, 'sine', f * k * rnd(0.995, 1.005), t);
      const p = [0.09, 0.07, 0.05, 0.035, 0.025][i] * vel;
      const gg = gainNode(ctx, g, p);
      o.connect(gg); o.start(t); o.stop(t + 1.2);
      gg.gain.setValueAtTime(p, t);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.9 / Math.sqrt(k));
    });
    noiseBurst(ctx, out, t, 0.09, 4200, 0.8, 0.09 * vel);
  },
  recorder(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const crackCents = Math.random() < 0.45 ? rnd(35, 85) * (Math.random() < 0.5 ? -1 : 1) : 0;
    const g = gainNode(ctx, out, 0);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; lp.connect(g);
    const a = osc(ctx, 'triangle', f, t), b = osc(ctx, 'sine', f * 2, t);
    if (crackCents) {
      a.detune.setValueAtTime(crackCents, t);
      a.detune.linearRampToValueAtTime(crackCents * 0.15, t + 0.18);
    }
    const bg = gainNode(ctx, lp, 0.15); b.connect(bg); a.connect(lp);
    setEnv(g.gain, t, 0.16 * vel, 0.04, Math.min(0.05, dur), 0.3);
    vibrato(ctx, [a, b], 7.2, 22, t, dur);
    noiseBurst(ctx, out, t, 0.05, 2400, 1.4, 0.04 * vel);
    const end = t + dur + 0.35; a.start(t); b.start(t); a.stop(end); b.stop(end);
  },
  triangle(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi) * 4;
    const g = gainNode(ctx, out, 0);
    [1, 2.76, 5.4].forEach((k, i) => {
      const o = osc(ctx, 'sine', f * k, t);
      const p = [0.08, 0.045, 0.02][i] * vel;
      const gg = gainNode(ctx, g, p);
      o.connect(gg); o.start(t); o.stop(t + 3);
      gg.gain.setValueAtTime(p, t);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 / k);
    });
  },
  fanchoir(ctx, out, midi, t, dur, vel) {
    const f = midiToFreq(midi);
    const g = gainNode(ctx, out, 0);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 780; f1.Q.value = 3.2;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1180; f2.Q.value = 4.0;
    f1.connect(g); f2.connect(g);
    const oscs = [];
    for (let i = 0; i < 3; i++) {
      const o = osc(ctx, 'sawtooth', f, t);
      o.detune.value = (i - 1) * 11;
      o.connect(f1); o.connect(f2);
      oscs.push(o);
    }
    const trem = ctx.createOscillator(); trem.type = 'sine'; trem.frequency.value = 5.6;
    const tg = ctx.createGain(); tg.gain.value = 0.35;
    trem.connect(tg); tg.connect(g.gain);
    trem.start(t); trem.stop(t + dur + 1.4);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05 * vel, t + 0.6);
    g.gain.setTargetAtTime(0.0001, t + Math.max(0.3, dur), 0.45);
    const end = t + dur + 1.3; oscs.forEach(o => { o.start(t); o.stop(end); });
  },
};

/* ── 오디오 엔진 ── */
export class OrchestraAudio {
  constructor() {
    this.ctx = null; this.master = null; this.rev = null; this.dry = null; this.wet = null;
    this.filter = null; this.comp = null; this.dyn = 0.55; this.ready = false;
  }
  async ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) { } } return this.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no-webaudio');
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16; this.comp.knee.value = 22; this.comp.ratio.value = 4;
    this.comp.attack.value = 0.006; this.comp.release.value = 0.24;
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 9000;
    this.master = ctx.createGain(); this.master.gain.value = 0.0;
    this.dry = ctx.createGain(); this.dry.gain.value = 0.86;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.5;
    this.rev = ctx.createConvolver();
    this.rev.buffer = this._impulse(ctx, 3.1, 2.5);
    const revLp = ctx.createBiquadFilter(); revLp.type = 'lowpass'; revLp.frequency.value = 5200;
    this.dry.connect(this.filter);
    this.rev.connect(revLp); revLp.connect(this.wet); this.wet.connect(this.filter);
    this.filter.connect(this.comp); this.comp.connect(this.master);
    this.master.connect(ctx.destination);
    this.ready = true;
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
      [0.019, 0.031, 0.047, 0.071, 0.093].forEach((sec, k) => {
        const idx = Math.floor(sec * rate) + ch * 37;
        if (idx < len) d[idx] += (k % 2 ? -1 : 1) * (0.5 - k * 0.07);
      });
    }
    return buf;
  }
  setDynamics(v) {
    this.dyn = clamp(v, 0, 1);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = 0.16 + this.dyn * 0.44;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(g, t, 0.08);
    this.filter.frequency.setTargetAtTime(2400 + this.dyn * 9000, t, 0.1);
    this.wet.gain.setTargetAtTime(0.32 + (1 - this.dyn) * 0.28, t, 0.2);
  }
  fade(level, dur = 0.2) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(level, t, dur / 3);
  }
  play(partId, midi, t, dur, vel = 1) {
    if (!this.ctx || !VOICE[partId]) return;
    const v = clamp(vel, 0.05, 1.4);
    const wetAmt = partId === 'timpani' || partId === 'potlid' ? 0.55 : partId === 'fanchoir' ? 0.8 : 0.36;
    const bus = this.ctx.createGain();
    const dryG = gainNode(this.ctx, this.dry, 1);
    const send = gainNode(this.ctx, this.rev, wetAmt);
    bus.connect(dryG); bus.connect(send);
    try { VOICE[partId](this.ctx, bus, midi, t, dur, v); } catch (e) { /* 무음 실패는 조용히 무시 */ }
  }
  applause(strength = 0.6) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.02;
    const n = Math.floor(26 + strength * 46);
    for (let i = 0; i < n; i++) {
      noiseBurst(ctx, this.dry, t + Math.random() * 2.2, rnd(0.03, 0.07), rnd(1800, 3600), 1.1, rnd(0.02, 0.075) * strength);
    }
    noiseBurst(ctx, this.dry, t, 2.0, 1400, 0.5, 0.05 * strength);
  }
  ding(kind = 'ok') {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const freqs = kind === 'ok' ? [880, 1320] : kind === 'great' ? [1174, 1568, 2349] : [523, 659];
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.03);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.03 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.03 + 0.5);
      o.connect(g); g.connect(this.dry); o.start(t + i * 0.03); o.stop(t + i * 0.03 + 0.55);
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
  melody: 1.0, harmony: 0.5, bass: 0.72, subbass: 0.6, arp: 0.42, chordal: 0.42,
  rhythm: 0.8, fanfare: 0.62, squeak: 0.62, clang: 0.55, ting: 0.5, cracks: 0.5, choir: 0.34,
};

/* 한 스텝(8분음표)에서 파트가 낼 음 목록 */
export function notesForStep(piece, step, part) {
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
  const melDurSec = (d) => Math.max(0.12, d); // 스텝 수 (시퀀서가 변환)

  switch (part.role) {
    case 'melody':
      if (m) out.push({ midi: part.id === 'flute' ? (m.midi < 88 ? m.midi + 12 : m.midi) : m.midi, dur: m.dur });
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
      if (m && sIB % 2 === 0 && (bar + sIB) % 2 === 0) out.push({ midi: m.midi + 12, dur: Math.min(4, m.dur + 1), vel: 1.0 });
      break;
    case 'clang':
      if (sIB === 0 || sIB === 4) out.push({ midi: noteToMidi(chord.root + '3'), dur: 1, vel: accent ? 1.1 : 0.8 });
      break;
    case 'ting':
      if (accent && sIB === 0) out.push({ midi: 88, dur: 8, vel: 1.1 });
      break;
    case 'cracks':
      if (m && !accent) out.push({ midi: m.midi + 12, dur: m.dur, vel: 0.95 });
      break;
    case 'choir':
      if (sIB === 0) [0, 1, 2].forEach(i => out.push({ midi: tones[Math.min(i, tones.length - 1)] + 12, dur: spb, vel: 0.9 }));
      break;
    default: break;
  }
  const g = ROLE_GAIN[part.role] ?? 0.6;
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
    this.nextTime = ctx.currentTime + 0.12;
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
        const durSec = Math.max(0.12, n.dur * this.stepDur * 0.96);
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
