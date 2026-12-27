/* audio.js — Web Audio 실시간 오프로드 엔진음 / 변속 / 파열 / 충돌 / 화재 (전부 합성) */
(function(){
  'use strict';
  function makeDistCurve(k, n){
    n = n || 1024;
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++){
      const x = i * 2 / n - 1;
      c[i] = (1 + k) * x / (1 + k * Math.abs(x));
    }
    return c;
  }

  class OffroadAudio {
    constructor(){
      this.ctx = null;
      this.ready = false;
      this.vol = 0.7;
      this.state = { rpm: 850, throttle: 0, engineOn: false, speed: 0, mud: false, fire: 0, load: 0 };
      this._fireCrackle = 0;
      this._fireT = 0;
      this._extT = 0;
    }

    unlock(){
      if (this.ctx){
        if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch(e){} }
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this._build();
        this.ready = true;
      } catch(e){ console.warn('audio init failed', e); }
    }

    setVolume(v){ this.vol = Math.max(0, Math.min(1, v)); if (this.master) this.master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.05); }

    _build(){
      const ctx = this.ctx;
      // master -> limiter -> out
      this.master = ctx.createGain(); this.master.gain.value = this.vol;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 7; comp.attack.value = 0.004; comp.release.value = 0.22;
      this.master.connect(comp); comp.connect(ctx.destination);

      // shared noise buffer (2s white)
      const len = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      // ---- engine chain ----
      this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
      this.engGain.connect(this.master);

      const shaper = ctx.createWaveShaper(); shaper.curve = makeDistCurve(9); shaper.oversample = '2x';
      this.engLP = ctx.createBiquadFilter(); this.engLP.type = 'lowpass'; this.engLP.frequency.value = 400; this.engLP.Q.value = 1.4;
      const preGain = ctx.createGain(); preGain.gain.value = 0.55;
      preGain.connect(shaper); shaper.connect(this.engLP); this.engLP.connect(this.engGain);

      const mkOsc = (type, gain, detune) => {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = 55;
        if (detune) o.detune.value = detune;
        const g = ctx.createGain(); g.gain.value = gain;
        o.connect(g); g.connect(preGain); o.start();
        return o;
      };
      this.osc1 = mkOsc('sawtooth', 0.50, 0);      // main growl
      this.osc2 = mkOsc('square', 0.30, -12);      // sub harmonic
      this.osc3 = mkOsc('sawtooth', 0.14, 1207);   // exhaust rasp (octave up)
      this.osc4 = mkOsc('triangle', 0.22, 1900);   // turbo whine (very faint)

      // sub sine bypass
      this.sub = ctx.createOscillator(); this.sub.type = 'sine'; this.sub.frequency.value = 27;
      this.subG = ctx.createGain(); this.subG.gain.value = 0.55;
      this.sub.connect(this.subG); this.subG.connect(this.engGain); this.sub.start();

      // exhaust noise
      this.exh = ctx.createBufferSource(); this.exh.buffer = buf; this.exh.loop = true;
      this.exhF = ctx.createBiquadFilter(); this.exhF.type = 'bandpass'; this.exhF.frequency.value = 170; this.exhF.Q.value = 0.7;
      this.exhG = ctx.createGain(); this.exhG.gain.value = 0.0;
      this.exh.connect(this.exhF); this.exhF.connect(this.exhG); this.exhG.connect(preGain); this.exh.start();

      // ---- tire / ground rolling noise ----
      this.roll = ctx.createBufferSource(); this.roll.buffer = buf; this.roll.loop = true;
      this.rollF = ctx.createBiquadFilter(); this.rollF.type = 'bandpass'; this.rollF.frequency.value = 520; this.rollF.Q.value = 0.55;
      this.rollG = ctx.createGain(); this.rollG.gain.value = 0;
      this.roll.connect(this.rollF); this.rollF.connect(this.rollG); this.rollG.connect(this.master); this.roll.start();

      // ---- fire loop (crackle + roar) ----
      this.fireSrc = ctx.createBufferSource(); this.fireSrc.buffer = buf; this.fireSrc.loop = true; this.fireSrc.playbackRate.value = 1.7;
      this.fireF = ctx.createBiquadFilter(); this.fireF.type = 'bandpass'; this.fireF.frequency.value = 640; this.fireF.Q.value = 0.55;
      this.fireG = ctx.createGain(); this.fireG.gain.value = 0;
      this.fireSrc.connect(this.fireF); this.fireF.connect(this.fireG); this.fireG.connect(this.master); this.fireSrc.start();
      this.fireRoar = ctx.createBufferSource(); this.fireRoar.buffer = buf; this.fireRoar.loop = true; this.fireRoar.playbackRate.value = 0.55;
      this.fireRoarF = ctx.createBiquadFilter(); this.fireRoarF.type = 'lowpass'; this.fireRoarF.frequency.value = 240;
      this.fireRoarG = ctx.createGain(); this.fireRoarG.gain.value = 0;
      this.fireRoar.connect(this.fireRoarF); this.fireRoarF.connect(this.fireRoarG); this.fireRoarG.connect(this.master); this.fireRoar.start();

      // ---- extinguisher hiss ----
      this.extSrc = ctx.createBufferSource(); this.extSrc.buffer = buf; this.extSrc.loop = true; this.extSrc.playbackRate.value = 1.3;
      this.extF = ctx.createBiquadFilter(); this.extF.type = 'highpass'; this.extF.frequency.value = 1700;
      this.extG = ctx.createGain(); this.extG.gain.value = 0;
      this.extSrc.connect(this.extF); this.extF.connect(this.extG); this.extG.connect(this.master); this.extSrc.start();
    }

    /* called every frame with current engine state */
    update(s, dt){
      this.state = s;
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const rpm = s.rpm, thr = s.throttle;
      const f = Math.max(12, rpm / 60 * 4);       // V8 4-stroke firing frequency
      const f0 = (x, v) => { x.setTargetAtTime(v, t, 0.035); };
      f0(this.osc1.frequency, f);
      f0(this.osc2.frequency, f * 0.5);
      f0(this.osc3.frequency, f * 2.0);
      f0(this.osc4.frequency, f * 4.02);
      f0(this.sub.frequency, f * 0.5);
      f0(this.engLP.frequency, 260 + rpm * 0.42 + thr * 1100);
      const on = s.engineOn ? 1 : 0;
      const eg = on * (0.085 + 0.15 * thr + 0.035 * Math.min(1, rpm / 5000));
      f0(this.engGain.gain, eg);
      f0(this.exhG.gain, on * (0.09 + 0.14 * thr));
      f0(this.exhF.frequency, 120 + rpm * 0.085);

      // rolling
      const sp = Math.min(1, s.speed / 22);
      f0(this.rollG.gain, Math.min(0.22, sp * 0.15 + (s.mud ? 0.07 : 0)));
      f0(this.rollF.frequency, (s.mud ? 240 : 460) + Math.min(600, s.speed * 22));

      // fire
      this._fireT -= dt;
      if (this._fireT <= 0){
        this._fireT = 0.045 + Math.random() * 0.09;
        this._fireCrackle = Math.random() < 0.35 ? 1 : Math.random() * 0.55;
      }
      const fi = s.fire || 0;
      f0(this.fireG.gain, fi * (0.10 + 0.28 * this._fireCrackle));
      f0(this.fireRoarG.gain, fi * 0.34);

      // extinguisher hiss
      if (this._extT > 0){ this._extT -= dt; f0(this.extG.gain, 0.42); }
      else f0(this.extG.gain, 0);
    }

    /* ---------- one-shot helpers ---------- */
    _tone(freq, dur, type, gain, slideTo, delay){
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime + (delay || 0);
      const o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.05);
    }
    _noise(dur, type, freq, q, gain, slideTo, delay){
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime + (delay || 0);
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q || 0.8;
      if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    }

    click(){ this._tone(640, 0.045, 'triangle', 0.08, 420); }
    shiftClunk(){
      this._noise(0.075, 'bandpass', 1100, 1.4, 0.38);
      this._tone(120, 0.13, 'sine', 0.42, 55);
      this._tone(900, 0.03, 'square', 0.05, 300, 0.04);
    }
    gearGrind(){
      this._noise(0.32, 'highpass', 2400, 0.8, 0.22);
      this._tone(190, 0.22, 'sawtooth', 0.10, 120);
    }
    tirePop(){
      this._noise(0.22, 'lowpass', 2600, 0.5, 0.85, 500);
      this._tone(160, 0.32, 'sine', 0.85, 42);
      this._noise(0.55, 'highpass', 1400, 0.5, 0.28, 3200);
    }
    crash(str){
      str = Math.max(0.4, Math.min(2.2, str));
      this._noise(0.22 + 0.05 * str, 'bandpass', 430, 0.6, 0.28 + 0.14 * str, 160);
      this._tone(82, 0.32, 'sine', 0.45 + 0.12 * str, 36);
      this._noise(0.45, 'highpass', 2300, 0.9, 0.07 + 0.06 * str);
      this._tone(310, 0.18, 'square', 0.06 + 0.03 * str, 140, 0.01);
    }
    thud(str){
      str = Math.max(0.3, Math.min(2, str));
      this._tone(62, 0.3, 'sine', 0.36 + 0.18 * str, 34);
      this._noise(0.2, 'lowpass', 300, 0.5, 0.28 + 0.1 * str);
    }
    beep(urgent){
      this._tone(urgent ? 1040 : 880, 0.085, 'square', 0.085);
      this._tone(urgent ? 1040 : 880, 0.085, 'square', 0.085, null, 0.13);
      if (urgent) this._tone(1040, 0.085, 'square', 0.085, null, 0.26);
    }
    explosion(){
      this._noise(1.1, 'lowpass', 1200, 0.4, 0.95, 70);
      this._tone(58, 0.95, 'sawtooth', 0.55, 22);
      this._noise(0.7, 'bandpass', 320, 0.5, 0.5, 90, 0.03);
    }
    extinguish(){
      this._extT = 0.85;
      this._noise(0.8, 'highpass', 1800, 0.5, 0.35, 900);
    }
    splash(){
      this._noise(0.55, 'bandpass', 700, 0.5, 0.4, 300);
      this._noise(0.3, 'highpass', 2400, 0.6, 0.12);
    }
    repair(){
      this._tone(523, 0.1, 'triangle', 0.14);
      this._tone(659, 0.1, 'triangle', 0.14, null, 0.09);
      this._tone(880, 0.2, 'triangle', 0.15, null, 0.18);
      this._noise(0.18, 'bandpass', 1900, 1.2, 0.18, 900, 0.02);
    }
    ignite(){
      this._noise(0.5, 'lowpass', 600, 0.5, 0.5, 140);
      this._tone(150, 0.4, 'sawtooth', 0.18, 60);
    }
    stall(){
      this._tone(95, 0.5, 'sawtooth', 0.22, 30);
      this._noise(0.4, 'lowpass', 300, 0.6, 0.2);
    }
  }

  window.OffroadAudio = OffroadAudio;
})();
