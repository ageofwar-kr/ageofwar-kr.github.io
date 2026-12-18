/* 으업비트 v1.1 — Web Audio 효과음 엔진 (외부 음원 없이 합성) */
(function () {
  'use strict';
  var DK = window.DK = window.DK || {};

  var Sound = {
    ctx: null,
    master: null,
    enabled: true,
    noiseBuf: null,

    init: function () {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.55 : 0;
        this.master.connect(this.ctx.destination);
        var len = Math.floor(this.ctx.sampleRate * 1.0);
        var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        var d = buf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      } catch (e) { this.ctx = null; }
    },

    setEnabled: function (on) {
      this.enabled = !!on;
      if (this.master) {
        try { this.master.gain.value = this.enabled ? 0.55 : 0; } catch (e) {}
      }
    },

    _ok: function () { return !!(this.ctx && this.enabled); },

    tone: function (freq, start, dur, type, vol, freqEnd) {
      if (!this._ok()) return;
      try {
        var t0 = this.ctx.currentTime + (start || 0);
        var o = this.ctx.createOscillator();
        var g = this.ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(Math.max(20, freq), t0);
        if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.2), t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(this.master);
        o.start(t0); o.stop(t0 + dur + 0.04);
      } catch (e) {}
    },

    noise: function (start, dur, vol, filterType, freq, freqEnd) {
      if (!this._ok() || !this.noiseBuf) return;
      try {
        var t0 = this.ctx.currentTime + (start || 0);
        var src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        src.loop = true;
        var f = this.ctx.createBiquadFilter();
        f.type = filterType || 'lowpass';
        f.frequency.setValueAtTime(freq || 1200, t0);
        if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
        var g = this.ctx.createGain();
        g.gain.setValueAtTime(Math.max(0.0002, vol || 0.2), t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f); f.connect(g); g.connect(this.master);
        src.start(t0); src.stop(t0 + dur + 0.03);
      } catch (e) {}
    },

    /* --- 효과음 --- */
    click: function () {
      this.tone(1150, 0, 0.045, 'square', 0.045, 760);
    },

    open: function (side) {
      this.init();
      this.noise(0, 0.14, 0.22, 'lowpass', 700, 180);
      if (side === 'short') {
        this.tone(587, 0, 0.08, 'triangle', 0.2, 520);
        this.tone(392, 0.07, 0.15, 'triangle', 0.24, 330);
        this.tone(196, 0.07, 0.15, 'sawtooth', 0.06, 170);
      } else {
        this.tone(523, 0, 0.08, 'triangle', 0.2, 540);
        this.tone(784, 0.07, 0.15, 'triangle', 0.24, 830);
        this.tone(392, 0.07, 0.15, 'sawtooth', 0.05, 420);
      }
    },

    close: function () {
      this.init();
      this.tone(1046, 0, 0.07, 'sine', 0.18);
      this.tone(1318, 0.065, 0.16, 'sine', 0.2);
    },

    profit: function () {
      this.tone(880, 0, 0.06, 'triangle', 0.16);
      this.tone(1174, 0.055, 0.11, 'triangle', 0.18);
    },

    fanfare: function () {
      this.init();
      var self = this;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        self.tone(f, i * 0.085, 0.16, 'triangle', 0.24);
        self.tone(f * 2, i * 0.085, 0.12, 'sine', 0.08);
      });
      [1046.5, 1318.5, 1568.0, 2093.0].forEach(function (f) {
        self.tone(f, 0.37, 0.55, 'triangle', 0.16);
      });
      this.noise(0.37, 0.5, 0.08, 'highpass', 4500);
    },

    news: function () {
      this.tone(1318, 0, 0.08, 'sine', 0.2);
      this.tone(1760, 0.09, 0.16, 'sine', 0.22);
    },

    buy: function () {
      this.init();
      this.noise(0, 0.05, 0.16, 'highpass', 3000);
      this.tone(1568, 0.02, 0.1, 'sine', 0.2);
      this.tone(2093, 0.09, 0.22, 'sine', 0.2);
      this.tone(1568, 0.22, 0.35, 'sine', 0.12);
    },

    liquidate: function () {
      this.init();
      if (!this._ok()) return;
      try {
        var ctx = this.ctx;
        var t0 = ctx.currentTime;
        // 사이렌: 800 -> 250 -> 800 -> 160
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(820, t0);
        o.frequency.exponentialRampToValueAtTime(260, t0 + 0.32);
        o.frequency.exponentialRampToValueAtTime(820, t0 + 0.64);
        o.frequency.exponentialRampToValueAtTime(150, t0 + 1.15);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.03);
        g.gain.setValueAtTime(0.2, t0 + 0.9);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.3);
        var f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 2200;
        o.connect(f); f.connect(g); g.connect(this.master);
        o.start(t0); o.stop(t0 + 1.35);
      } catch (e) {}
      this.noise(0, 0.7, 0.42, 'lowpass', 320, 70);
      this.tone(85, 0.02, 0.75, 'sine', 0.5, 32);
      this.tone(62, 0.65, 0.6, 'sine', 0.34, 28);
    },

    bankrupt: function () {
      this.init();
      this.tone(392, 0, 0.2, 'triangle', 0.2);
      this.tone(329.6, 0.19, 0.22, 'triangle', 0.2);
      this.tone(261.6, 0.38, 0.28, 'triangle', 0.2);
      this.tone(196, 0.64, 0.55, 'triangle', 0.22, 150);
    },

    error: function () {
      this.tone(170, 0, 0.1, 'square', 0.09, 120);
      this.tone(140, 0.1, 0.12, 'square', 0.08, 100);
    }
  };

  DK.Sound = Sound;
})();
