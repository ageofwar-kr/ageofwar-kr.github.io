/* ═══════════════════════════════════════════════════════════════════
   DRAKA DJ v1.0 — 드카게임즈 (Draka Games)
   2덱 터미널 + 믹서 + 런치패드 + 리믹스 녹음. 외부 라이브러리 없음.
   ═══════════════════════════════════════════════════════════════════ */
(() => {
'use strict';

/* ───────────────────────── helpers ───────────────────────── */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmtTime = (t) => {
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60), s = t - m * 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
};
const fmtDur = (t) => { t = Math.max(0, t || 0); let m = Math.floor(t / 60), s = Math.round(t % 60); if (s === 60) { m++; s = 0; } return `${m}:${String(s).padStart(2, '0')}`; };
const tsStamp = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;

/* ───────────────────────── content data ───────────────────────── */
/* 덱 내장 트랙 — 전부 CC0 (출처: SOURCES.md) */
const TRACKS = [
  { id: 'funky-house', title: 'Funky House', genre: '하우스',   bpm: 128,    file: 'audio/track-funky-house.mp3', credit: 'Of Far Different Nature · CC0' },
  { id: 'oldskool',    title: 'Oldskool',    genre: '일렉트로', bpm: 120,    file: 'audio/track-oldskool.mp3',    credit: 'Of Far Different Nature · CC0' },
  { id: 'funky-disco', title: 'Funky Disco', genre: '디스코',   bpm: 110,    file: 'audio/track-funky-disco.mp3', credit: 'Fupi · CC0' },
  { id: 'lofi-hiphop', title: 'Lofi Hip-Hop', genre: '붐뱁',    bpm: 101.16, file: 'audio/track-lofi-hiphop.mp3', credit: 'omfgdude · CC0' },
];
const DEFAULT_TRACK_A = 'funky-house';
const DEFAULT_TRACK_B = 'oldskool';

/* 런치패드 4×4 — 원샷 12 + 루프 4 (루프는 120 BPM 기준, 전부 CC0 실녹음) */
const PADS = [
  { id: 'kick',       label: '킥',        sub: 'KICK',     file: 'audio/pad-kick.mp3',       type: 'oneshot', tone: 1, trim: 1.00 },
  { id: 'snare',      label: '스네어',    sub: 'SNARE',    file: 'audio/pad-snare.mp3',      type: 'oneshot', tone: 1, trim: 0.92 },
  { id: 'clap',       label: '클랩',      sub: 'CLAP',     file: 'audio/pad-clap.mp3',       type: 'oneshot', tone: 1, trim: 1.18 },
  { id: 'hat',        label: '하이햇',    sub: 'HI-HAT',   file: 'audio/pad-hat.mp3',        type: 'oneshot', tone: 1, trim: 1.00 },
  { id: 'openhat',    label: '오픈햇',    sub: 'OPEN HAT', file: 'audio/pad-openhat.mp3',    type: 'oneshot', tone: 2, trim: 0.95 },
  { id: 'crash',      label: '크래시',    sub: 'CRASH',    file: 'audio/pad-crash.mp3',      type: 'oneshot', tone: 2, trim: 0.85 },
  { id: 'basshit',    label: '베이스',    sub: 'BASS HIT', file: 'audio/pad-basshit.mp3',    type: 'oneshot', tone: 2, trim: 1.00 },
  { id: 'stab',       label: '신스찹',    sub: 'STAB',     file: 'audio/pad-stab.mp3',       type: 'oneshot', tone: 2, trim: 1.00 },
  { id: 'loopdrums',  label: '드럼 루프', sub: '4마디',    file: 'audio/loop-drums.ogg',     type: 'loop',    tone: 3, trim: 1.00, bars: 4 },
  { id: 'loopkick',   label: '킥 루프',   sub: '4마디',    file: 'audio/loop-kick.ogg',      type: 'loop',    tone: 3, trim: 0.95, bars: 4 },
  { id: 'loopbass',   label: '베이스 루프', sub: '2마디',  file: 'audio/loop-bass.ogg',      type: 'loop',    tone: 3, trim: 1.00, bars: 2 },
  { id: 'loopguitar', label: '펑크 기타', sub: '4마디',    file: 'audio/loop-guitar.ogg',    type: 'loop',    tone: 3, trim: 1.05, bars: 4 },
  { id: 'airhorn',    label: '에어혼',    sub: 'AIRHORN',  file: 'audio/pad-airhorn.mp3',    type: 'oneshot', tone: 4, trim: 0.95 },
  { id: 'scratch',    label: '스크래치',  sub: 'SCRATCH',  file: 'audio/pad-scratch.mp3',    type: 'oneshot', tone: 4, trim: 1.00 },
  { id: 'hey',        label: '헤이!',     sub: 'VOCAL',    file: 'audio/pad-hey.mp3',        type: 'oneshot', tone: 4, trim: 1.00 },
  { id: 'riser',      label: '라이저',    sub: 'RISER',    file: 'audio/pad-riser.mp3',      type: 'oneshot', tone: 4, trim: 0.90 },
];
const PAD_MAP = Object.fromEntries(PADS.map(p => [p.id, p]));
const PAD_KEYS = ['1', '2', '3', '4', 'q', 'w', 'e', 'r', 'a', 's', 'd', 'f', 'z', 'x', 'c', 'v'];
const LP_BASE_BPM = 120; // 루프 샘플 원본 템포

/* ───────────────────────── audio core ───────────────────────── */
const A = {
  ctx: null, master: null, masterAnalyser: null, masterBuf: null, recDest: null, padVol: null,
  buffers: new Map(), loading: new Map(), pads: new Map(),
};
const state = { volA: 0.82, volB: 0.82, xf: 0.5, padVol: 0.85, masterVol: 0.9 };

function ensureCtx() {
  if (A.ctx) return A.ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC({ latencyHint: 'interactive' });
  A.ctx = ctx;
  A.master = ctx.createGain(); A.master.gain.value = state.masterVol;
  A.masterAnalyser = ctx.createAnalyser(); A.masterAnalyser.fftSize = 1024; A.masterAnalyser.smoothingTimeConstant = 0.5;
  A.masterBuf = new Float32Array(A.masterAnalyser.fftSize);
  A.master.connect(A.masterAnalyser);
  A.masterAnalyser.connect(ctx.destination);
  try { A.recDest = ctx.createMediaStreamDestination(); A.master.connect(A.recDest); } catch (e) { A.recDest = null; }
  A.padVol = ctx.createGain(); A.padVol.gain.value = state.padVol; A.padVol.connect(A.master);
  return ctx;
}
function resumeCtx() {
  const ctx = ensureCtx();
  if (ctx.state === 'suspended') { ctx.resume().catch(() => {}); }
  return ctx;
}
function loadBuffer(url) {
  if (A.buffers.has(url)) return Promise.resolve(A.buffers.get(url));
  if (A.loading.has(url)) return A.loading.get(url);
  const ctx = ensureCtx();
  const p = fetch(url)
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url); return r.arrayBuffer(); })
    .then(ab => ctx.decodeAudioData(ab))
    .then(buf => { A.buffers.set(url, buf); return buf; });
  A.loading.set(url, p);
  return p;
}

/* ───────────────────────── deck ───────────────────────── */
class Deck {
  constructor(letter) {
    this.letter = letter;
    this.el = $('#deck' + letter);
    this.els = {
      sel: $('#trackSel' + letter), btnUpload: $('#btnUpload' + letter), file: $('#file' + letter),
      wave: $('#wave' + letter), waveLoad: $('#waveLoad' + letter),
      jog: $('#jog' + letter), timeNow: $('#time' + letter), timeTot: $('#dur' + letter), beat: $('#beat' + letter),
      play: $('#play' + letter), playIco: $('#playIco' + letter), cue: $('#cue' + letter), cueSet: $('#cueSet' + letter), cueLbl: $('#cueLbl' + letter),
      sync: $('#sync' + letter), syncLamp: $('#syncLamp' + letter), loop: $('#loop' + letter), loopLbl: $('#loopLbl' + letter),
      pitch: $('#pitch' + letter), pitchVal: $('#pitchVal' + letter), pitchReset: $('#pitchReset' + letter),
      bpmEff: $('#bpmEff' + letter), bpmInput: $('#bpmInput' + letter), trackGenre: $('#trackGenre' + letter),
      meter: $('#meter' + letter),
    };
    this.buffer = null; this.track = null; this.bpm = 120; this.pitch = 0; this.bend = 0;
    this.cuePoint = 0; this.loopBeats = 0; this.loopStart = 0; this.loopEnd = 0;
    this.playing = false; this.basePos = 0; this.baseTime = 0; this.playRate = 1; this.source = null;
    this.scratching = false; this.scratchSource = null; this.scratchPos = 0; this.scratchWasPlaying = false;
    this.cueHold = false; this.synced = false;
    this.wavePeaks = null; this.waveCache = null; this.waveDrag = false; this.waveWasPlaying = false;
    this.jogDrag = null; this.meterLevel = 0; this.meterSegs = [];
    this._lastTimeTxt = ''; this._lastBeatTxt = '';

    // audio nodes
    const ctx = ensureCtx();
    const n = this.n = {};
    n.low = ctx.createBiquadFilter();  n.low.type = 'lowshelf';  n.low.frequency.value = 120;
    n.mid = ctx.createBiquadFilter();  n.mid.type = 'peaking';   n.mid.frequency.value = 1000; n.mid.Q.value = 0.9;
    n.high = ctx.createBiquadFilter(); n.high.type = 'highshelf'; n.high.frequency.value = 4500;
    n.hp = ctx.createBiquadFilter();   n.hp.type = 'highpass';   n.hp.frequency.value = 20;  n.hp.Q.value = 0.7;
    n.lp = ctx.createBiquadFilter();   n.lp.type = 'lowpass';    n.lp.frequency.value = 20000; n.lp.Q.value = 0.7;
    n.vol = ctx.createGain(); n.vol.gain.value = 0;
    n.analyser = ctx.createAnalyser(); n.analyser.fftSize = 1024; n.analyser.smoothingTimeConstant = 0.4;
    n.xf = ctx.createGain(); n.xf.gain.value = 0;
    n.low.connect(n.mid); n.mid.connect(n.high); n.high.connect(n.hp); n.hp.connect(n.lp); n.lp.connect(n.vol);
    n.vol.connect(n.analyser); n.analyser.connect(n.xf); n.xf.connect(A.master);
    this.meterBuf = new Float32Array(n.analyser.fftSize);
    this.eq = { high: 0, mid: 0, low: 0, filter: 0 };
  }
  get duration() { return this.buffer ? this.buffer.duration : 0; }
  get beatDur() { return 60 / this.bpm; }
  get effBpm() { return this.bpm * (1 + this.pitch / 100); }
  normalRate() { return (1 + this.pitch / 100) * (1 + this.bend); }

  posNow() {
    const dur = this.duration;
    if (this.scratching) return clamp(this.scratchPos, 0, dur);
    if (!this.playing) return clamp(this.basePos, 0, dur);
    let raw = this.basePos + (A.ctx.currentTime - this.baseTime) * this.playRate;
    if (this.loopBeats > 0 && this.loopEnd > this.loopStart) {
      const L = this.loopEnd - this.loopStart;
      if (raw >= this.loopEnd) raw = this.loopStart + ((raw - this.loopStart) % L);
    }
    return clamp(raw, 0, dur);
  }
  _killSource() {
    if (this.source) { const s = this.source; this.source = null; s.onended = null; try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} }
  }
  _startSourceAt(pos) {
    const ctx = A.ctx; this._killSource();
    if (!this.buffer) return;
    const s = ctx.createBufferSource(); s.buffer = this.buffer;
    s.playbackRate.value = this.normalRate();
    if (this.loopBeats > 0 && this.loopEnd > this.loopStart) { s.loop = true; s.loopStart = this.loopStart; s.loopEnd = this.loopEnd; }
    s.connect(this.n.low);
    s.onended = () => { if (this.source === s) { this.source = null; if (this.playing && !this.scratching) this._onNaturalEnd(); } };
    s.start(0, clamp(pos, 0, Math.max(0, this.duration - 0.002)));
    this.source = s;
  }
  _onNaturalEnd() { this.playing = false; this.basePos = this.duration; this.updateTransportUI(); }
  play() {
    if (!this.buffer) { toast('트랙을 아직 불러오는 중이에요'); return; }
    if (this.playing) return;
    resumeCtx();
    let pos = this.basePos;
    if (pos >= this.duration - 0.05 || pos < 0) pos = 0;
    this.basePos = pos; this.baseTime = A.ctx.currentTime; this.playing = true;
    this._startSourceAt(pos);
    this.updateTransportUI();
  }
  pause() {
    if (!this.playing) return;
    const pos = this.posNow();
    this.playing = false; this.basePos = pos;
    this._killSource();
    this.updateTransportUI();
  }
  togglePlay() { this.playing ? this.pause() : this.play(); }
  seek(pos) {
    if (!this.buffer) return;
    pos = clamp(pos, 0, Math.max(0, this.duration - 0.01));
    if (this.loopBeats > 0 && (pos < this.loopStart - 0.001 || pos >= this.loopEnd - 0.001)) this.setLoop(0, true);
    if (this.scratching) { this.scratchPos = pos; return; }
    if (this.playing) { this.basePos = pos; this.baseTime = A.ctx.currentTime; this._startSourceAt(pos); }
    else { this.basePos = pos; }
  }
  _setRate(newRate) {
    const ctx = A.ctx;
    if (this.playing && !this.scratching) {
      const now = ctx.currentTime; const pos = this.posNow();
      this.basePos = pos; this.baseTime = now; this.playRate = newRate;
      if (this.source) this.source.playbackRate.setTargetAtTime(newRate, now, 0.012);
    } else { this.playRate = newRate; }
  }
  _syncRate() {
    const r = this.normalRate();
    this._setRate(r);
    this.updateBpmUI();
  }
  _syncUI() {
    this.els.sync.classList.toggle('on', this.synced);
    this.els.syncLamp.classList.toggle('on', this.synced);
  }
  setPitch(pct, fromUser = true) {
    this.pitch = clamp(pct, -16, 16);
    if (fromUser) { this.synced = false; this._syncUI(); }
    this._syncRate();
  }
  setBpm(bpm) {
    bpm = clamp(Number(bpm) || 0, 40, 220);
    this.bpm = bpm;
    if (this.loopBeats > 0) this.setLoop(0, true);
    this.els.bpmInput.value = (Math.round(bpm * 10) / 10);
    this.updateBpmUI();
    this.updateTrackUI();
  }
  /* ── loop ── */
  cycleLoop() {
    const next = this.loopBeats === 0 ? 4 : (this.loopBeats === 4 ? 8 : 0);
    this.setLoop(next);
  }
  setLoop(beats, silent = false) {
    if (!this.buffer) return;
    if (beats > 0) {
      const bd = this.beatDur; const cur = this.posNow();
      let sBeat = Math.floor(cur / bd + 0.02);
      let s = sBeat * bd, e = s + beats * bd;
      if (e > this.duration - 0.02) { e = this.duration - 0.02; s = Math.max(0, e - beats * bd); }
      this.loopBeats = beats; this.loopStart = s; this.loopEnd = e;
      if (this.playing) { const p = clamp(cur, s, e - 0.001); this.basePos = p; this.baseTime = A.ctx.currentTime; this._startSourceAt(p); }
      else if (cur < s || cur >= e) this.basePos = s;
    } else {
      const wasLoop = this.loopBeats > 0;
      let cur = wasLoop ? this.posNow() : this.basePos;
      this.loopBeats = 0; this.loopStart = 0; this.loopEnd = 0;
      if (this.playing) { this.basePos = cur; this.baseTime = A.ctx.currentTime; this._startSourceAt(cur); }
    }
    this.updateTransportUI();
    if (!silent) toast(beats > 0 ? `LOOP ${beats}박 켜짐` : 'LOOP OFF');
  }
  /* ── sync ── */
  sync() {
    const other = decks[this.letter === 'A' ? 'B' : 'A'];
    if (!this.buffer || !other.buffer) return;
    const target = (other.effBpm / this.bpm - 1) * 100;
    const clamped = clamp(target, -16, 16);
    this.setPitch(clamped, false);
    this.els.pitch.value = clamped.toFixed(1);
    this.synced = true; this._syncUI();
    if (other.playing) {
      const myBeat = this.beatDur, ob = other.beatDur;
      const oPhase = (other.posNow() % ob) / ob;
      const cur = this.posNow();
      const myPhase = (cur % myBeat) / myBeat;
      let delta = (oPhase - myPhase) * myBeat;
      if (delta > myBeat / 2) delta -= myBeat;
      if (delta < -myBeat / 2) delta += myBeat;
      let np = cur + delta; while (np < 0) np += myBeat;
      this.seek(np);
      toast(`SYNC → ${other.letter}덱 ${other.effBpm.toFixed(1)} BPM에 맞춤 + 박자 정렬`);
    } else {
      toast(`SYNC → ${other.letter}덱 ${other.effBpm.toFixed(1)} BPM에 템포 맞춤`);
    }
    this.updateBpmUI(); this.updateTransportUI();
  }
  /* ── cue ── */
  cueDown() {
    if (!this.buffer) return;
    resumeCtx();
    if (this.playing) {
      this.pause(); this.seek(this.cuePoint); this.cueHold = false;
      this.updateTransportUI();
    } else {
      this.cueHold = true;
      this.els.cue.classList.add('holding');
      this.basePos = this.cuePoint; this.baseTime = A.ctx.currentTime; this.playing = true;
      this._startSourceAt(this.cuePoint);
      this.updateTransportUI();
    }
  }
  cueUp() {
    if (!this.cueHold) return;
    this.cueHold = false;
    this.els.cue.classList.remove('holding');
    this.playing = false; this.basePos = this.cuePoint;
    this._killSource();
    this.updateTransportUI();
  }
  setCuePoint(pos) {
    if (!this.buffer) return;
    this.cuePoint = clamp(pos != null ? pos : this.posNow(), 0, Math.max(0, this.duration - 0.05));
    this.els.cueLbl.textContent = fmtTime(this.cuePoint);
    toast(`⚑ 큐 포인트 저장: ${fmtTime(this.cuePoint)}`);
  }
  /* ── scratch / jog ── */
  _scratchBegin() {
    const ctx = A.ctx; if (!this.buffer) return;
    this.scratchWasPlaying = this.playing;
    this.scratchPos = clamp(this.posNow(), 0, this.duration);
    this.scratching = true;
    this._killSource();
    const s = ctx.createBufferSource(); s.buffer = this.buffer; s.playbackRate.value = 0.0001;
    s.connect(this.n.low);
    s.start(0, clamp(this.scratchPos, 0, Math.max(0, this.duration - 0.002)));
    this.scratchSource = s;
    this.updateTransportUI();
  }
  _scratchSet(rate) {
    const s = this.scratchSource; if (!s) return;
    try { s.playbackRate.setValueAtTime(rate, A.ctx.currentTime); } catch (e) {}
  }
  _scratchMove(desiredRate, dt) {
    const r = clamp(desiredRate, -3.5, 3.5);
    let np = this.scratchPos + r * dt;
    let applied = r;
    if (np < 0) { np = 0; applied = 0; }
    if (np > this.duration) { np = this.duration; applied = 0; }
    this.scratchPos = np;
    this._scratchSet(Math.abs(applied) < 0.06 ? 0 : applied);
  }
  _scratchEnd() {
    if (!this.scratching) return;
    if (this.scratchSource) { const s = this.scratchSource; this.scratchSource = null; try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} }
    this.scratching = false;
    const pos = clamp(this.scratchPos, 0, Math.max(0, this.duration - 0.01));
    this.basePos = pos;
    if (this.scratchWasPlaying) {
      this.baseTime = A.ctx.currentTime; this.playing = true; this._startSourceAt(pos);
    } else { this.playing = false; }
    this.scratchWasPlaying = false;
    this.updateTransportUI();
  }
  /* ── track loading ── */
  async loadTrack(trackId) {
    let t = customTracks.find(x => x.id === trackId) || TRACKS.find(x => x.id === trackId);
    if (!t) return;
    this.els.waveLoad.hidden = false;
    try {
      const buf = t.buffer || await loadBuffer(t.file);
      this._killSource();
      this.scratching = false; if (this.scratchSource) { try { this.scratchSource.stop(); } catch (e) {} this.scratchSource = null; }
      this.playing = false; this.loopBeats = 0; this.loopStart = this.loopEnd = 0; this.cuePoint = 0; this.bend = 0;
      this.buffer = buf; this.track = t; this.bpm = t.bpm;
      this.basePos = 0; this.baseTime = A.ctx.currentTime; this.playRate = this.normalRate();
      this.wavePeaks = computePeaks(buf, 1800);
      this.waveCache = null;
      this.synced = false; this._syncUI();
      this.els.sel.value = t.id;
      this.els.bpmInput.value = (Math.round(t.bpm * 10) / 10);
      this.updateTrackUI(); this.updateBpmUI(); this.updateTransportUI();
    } catch (err) {
      console.warn('[dj] track load failed', trackId, err);
      toast('음원을 불러오지 못했어요: ' + (t.title || trackId));
    } finally {
      this.els.waveLoad.hidden = true;
    }
  }
  updateTrackUI() {
    const t = this.track || {};
    this.els.trackGenre.textContent = t.genre || '—';
    this.els.timeTot.textContent = '/ ' + fmtTime(this.duration);
    this.els.cueLbl.textContent = fmtTime(this.cuePoint);
  }
  updateBpmUI() {
    this.els.bpmEff.textContent = this.effBpm.toFixed(1);
    const p = this.pitch;
    this.els.pitchVal.textContent = (p > 0 ? '+' : '') + p.toFixed(1) + '%';
    this.els.pitch.value = p.toFixed(1);
    this.els.beat.textContent = this.buffer ? '' : 'BAR –';
  }
  updateTransportUI() {
    const on = this.playing || this.scratching;
    this.els.play.classList.toggle('on', on);
    this.els.playIco.textContent = on ? '❚❚' : '▶';
    this.els.play.querySelector('.tl').textContent = on ? 'PAUSE' : 'PLAY';
    this.els.cue.classList.toggle('holding', this.cueHold);
    this.els.loop.classList.toggle('on', this.loopBeats > 0);
    this.els.loopLbl.textContent = this.loopBeats > 0 ? this.loopBeats + '박' : 'OFF';
  }
}

/* ───────────────────────── waveform peaks & drawing ───────────────────────── */
function computePeaks(buffer, n) {
  const chs = []; for (let c = 0; c < buffer.numberOfChannels; c++) chs.push(buffer.getChannelData(c));
  const len = buffer.length, peaks = new Float32Array(n); let max = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * len / n), b = Math.max(a + 1, Math.floor((i + 1) * len / n));
    const step = Math.max(1, Math.floor((b - a) / 140));
    let sum = 0, cnt = 0, pk = 0;
    for (let c = 0; c < chs.length; c++) {
      const d = chs[c];
      for (let j = a; j < b; j += step) { const v = d[j]; sum += v * v; cnt++; const av = v < 0 ? -v : v; if (av > pk) pk = av; }
    }
    const rms = Math.sqrt(sum / Math.max(1, cnt));
    const val = rms * 0.86 + pk * 0.14;          // RMS 중심 + 피크 살짝 → 실제 음량 엔벨로프 모양
    peaks[i] = val; if (val > max) max = val;
  }
  if (max > 0) for (let i = 0; i < n; i++) peaks[i] = Math.pow(clamp(peaks[i] / max, 0, 1), 0.72) * 0.96;
  return peaks;
}
function buildWaveCache(d) {
  const cv = d.els.wave; const W = Math.max(2, Math.round(cv.clientWidth)), H = Math.max(2, Math.round(cv.clientHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2); const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
  const c = d.waveCache;
  if (c && c.pw === pw && c.ph === ph && c.src === d.wavePeaks && c.bpm === d.bpm && c.dur === d.duration) return c;
  const mk = (played) => {
    const off = document.createElement('canvas'); off.width = pw; off.height = ph;
    const g = off.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const peaks = d.wavePeaks; if (!peaks || !d.buffer) return off;
    const N = peaks.length, mid = H / 2, dur = d.duration;
    // bar grid
    const bar = 60 / d.bpm * 4;
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let t = bar; t < dur; t += bar) { const x = Math.round(t / dur * W); g.fillRect(x, 0, 1, H); }
    g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(0, mid, W, 1);
    // bars
    const grd = g.createLinearGradient(0, 0, 0, H);
    if (played) {
      if (d.letter === 'A') { grd.addColorStop(0, '#63e4f8'); grd.addColorStop(0.5, '#22b5cf'); grd.addColorStop(1, '#63e4f8'); }
      else { grd.addColorStop(0, '#ffc552'); grd.addColorStop(0.5, '#e08e0b'); grd.addColorStop(1, '#ffc552'); }
    } else {
      grd.addColorStop(0, '#46515f'); grd.addColorStop(0.5, '#556273'); grd.addColorStop(1, '#46515f');
    }
    g.fillStyle = grd;
    const amp = H * 0.47;
    for (let x = 0; x < W; x++) {
      const i0 = Math.floor(x / W * N), i1 = Math.max(i0 + 1, Math.floor((x + 1) / W * N));
      let m = 0; for (let i = i0; i < i1 && i < N; i++) if (peaks[i] > m) m = peaks[i];
      const h = Math.max(1, Math.pow(m, 2.0) * amp);
      g.fillRect(x, mid - h, 1, h * 2);
    }
    return off;
  };
  d.waveCache = { pw, ph, src: d.wavePeaks, bpm: d.bpm, dur: d.duration, normal: mk(false), played: mk(true) };
  return d.waveCache;
}
function drawWave(d) {
  const cv = d.els.wave; const W = cv.clientWidth, H = cv.clientHeight; if (W < 2 || H < 2) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2); const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, pw, ph);
  if (!d.wavePeaks || !d.buffer) return;
  const c = buildWaveCache(d);
  const dur = d.duration, pos = clamp(d.posNow(), 0, dur);
  // loop region
  if (d.loopBeats > 0 && d.loopEnd > d.loopStart) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x1 = d.loopStart / dur * W, x2 = d.loopEnd / dur * W;
    g.fillStyle = d.letter === 'A' ? 'rgba(53,214,240,0.15)' : 'rgba(255,178,36,0.15)';
    g.fillRect(x1, 0, x2 - x1, H);
    g.fillStyle = d.letter === 'A' ? '#35d6f0' : '#ffb224';
    g.fillRect(x1, 0, 1.5, H); g.fillRect(x2 - 1.5, 0, 1.5, H);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  g.drawImage(c.normal, 0, 0);
  const px = dur > 0 ? pos / dur * W : 0;
  const ppx = Math.round(px * dpr);
  if (ppx > 0) { g.save(); g.beginPath(); g.rect(0, 0, ppx, ph); g.clip(); g.drawImage(c.played, 0, 0); g.restore(); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // cue marker
  if (d.cuePoint > 0.001 && dur > 0) {
    const cx = d.cuePoint / dur * W;
    g.fillStyle = '#3ddc97'; g.fillRect(cx - 0.5, 0, 1, H);
    g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx + 8, 0); g.lineTo(cx, 8); g.closePath(); g.fill();
  }
  // playhead
  g.fillStyle = '#ffffff'; g.fillRect(px - 1, 0, 2, H);
  g.fillStyle = d.letter === 'A' ? '#7be7f7' : '#ffc552';
  g.beginPath(); g.moveTo(px - 4.5, 0); g.lineTo(px + 4.5, 0); g.lineTo(px, 6.5); g.closePath(); g.fill();
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/* ───────────────────────── jog wheel drawing ───────────────────────── */
function drawJog(d) {
  const cv = d.els.jog; const W = cv.clientWidth, H = cv.clientHeight; if (W < 4 || H < 4) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = Math.round(Math.min(W, H) * dpr);
  if (cv.width !== size || cv.height !== size) { cv.width = size; cv.height = size; }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 1;
  const accent = d.letter === 'A' ? '#35d6f0' : '#ffb224';
  const accentRgb = d.letter === 'A' ? '53,214,240' : '255,178,36';

  // outer metal ring (rim = pitch bend zone)
  let ring = g.createLinearGradient(0, 0, W, H);
  ring.addColorStop(0, '#3a4551'); ring.addColorStop(0.45, '#1b222a'); ring.addColorStop(0.7, '#252e38'); ring.addColorStop(1, '#46525f');
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = ring; g.fill();
  g.beginPath(); g.arc(cx, cy, R - 0.6, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1; g.stroke();

  // rim ticks (static)
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2; const r1 = R * 0.865, r2 = R * 0.93;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    g.strokeStyle = i % 10 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.13)'; g.lineWidth = i % 10 === 0 ? 1.6 : 1; g.stroke();
  }

  // inner platter
  const rIn = R * 0.80;
  g.beginPath(); g.arc(cx, cy, rIn, 0, Math.PI * 2); g.fillStyle = '#0b0f13'; g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 2; g.stroke();

  const angle = d.buffer ? (d.posNow() / (d.beatDur * 4)) * Math.PI * 2 : 0;
  g.save();
  g.beginPath(); g.arc(cx, cy, rIn - 1.5, 0, Math.PI * 2); g.clip();
  g.translate(cx, cy); g.rotate(angle);
  // rotating vinyl sheen
  let sheen = g.createLinearGradient(-rIn, -rIn, rIn, rIn);
  sheen.addColorStop(0, 'rgba(255,255,255,0)'); sheen.addColorStop(0.38, 'rgba(255,255,255,0.03)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.62, 'rgba(255,255,255,0.03)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen; g.fillRect(-rIn, -rIn, rIn * 2, rIn * 2);
  // groove rings
  g.strokeStyle = 'rgba(255,255,255,0.055)'; g.lineWidth = 1;
  for (let rr = rIn * 0.42; rr < rIn - 2; rr += rIn * 0.085) { g.beginPath(); g.arc(0, 0, rr, 0, Math.PI * 2); g.stroke(); }
  // accent notch (shows rotation clearly)
  g.strokeStyle = accent; g.lineWidth = Math.max(2, rIn * 0.075); g.lineCap = 'round';
  g.beginPath(); g.moveTo(rIn * 0.30, 0); g.lineTo(rIn * 0.90, 0); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = Math.max(1.4, rIn * 0.035);
  g.beginPath(); g.moveTo(-rIn * 0.30, 0); g.lineTo(-rIn * 0.62, 0); g.stroke();
  // small dots around
  g.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.5; g.beginPath(); g.arc(Math.cos(a) * rIn * 0.70, Math.sin(a) * rIn * 0.70, 1.5, 0, Math.PI * 2); g.fill(); }
  g.restore();

  // center cap
  g.beginPath(); g.arc(cx, cy, R * 0.235, 0, Math.PI * 2); g.fillStyle = '#1b222a'; g.fill();
  g.strokeStyle = accent; g.lineWidth = 2.2; g.globalAlpha = d.playing ? 0.95 : 0.45; g.stroke(); g.globalAlpha = 1;
  g.fillStyle = accent; g.font = `800 ${Math.round(R * 0.24)}px ${getComputedStyle(document.body).fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(d.letter, cx, cy + 1);

  // bend indicator arc
  if (d.jogDrag && d.jogDrag.mode === 'bend' && Math.abs(d.bend) > 0.0005) {
    g.beginPath(); g.arc(cx, cy, R - 2.5, -Math.PI / 2, -Math.PI / 2 + d.bend / 0.08 * Math.PI); g.strokeStyle = accent; g.lineWidth = 3; g.lineCap = 'round'; g.stroke();
  }
  // states
  if (d.playing) {
    g.beginPath(); g.arc(cx, cy, R - 1.2, 0, Math.PI * 2);
    g.strokeStyle = `rgba(${accentRgb},${0.5 + 0.28 * Math.sin(performance.now() / 280)})`; g.lineWidth = 2.4; g.stroke();
  }
  if (d.scratching) {
    g.beginPath(); g.arc(cx, cy, R - 3.4, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.stroke();
  }
  if (!d.buffer) {
    g.fillStyle = 'rgba(8,11,14,0.66)'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8b97a5'; g.font = `700 ${Math.round(R * 0.2)}px ${getComputedStyle(document.body).fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('로딩', cx, cy);
  }
}

/* ───────────────────────── meters ───────────────────────── */
function buildMeter(el, n) {
  el.innerHTML = ''; const segs = [];
  for (let i = 0; i < n; i++) { const s = document.createElement('i'); s.className = 'seg'; el.appendChild(s); segs.push(s); }
  segs._lit = -1; segs._hot = -1; return segs;
}
function paintMeter(segs, level) {
  const n = segs.length; const lit = Math.round(clamp(level, 0, 1) * n);
  const hotStart = Math.round(n * 0.76);
  if (segs._lit === lit) return;
  for (let i = 0; i < n; i++) {
    const on = i < lit;
    const s = segs[i];
    if (s._on !== on) { s._on = on; s.classList.toggle('on', on); }
    const hot = on && i >= hotStart && i < n - 1;
    if (s._hot !== hot) { s._hot = hot; s.classList.toggle('hot', hot); }
    const clip = on && i === n - 1;
    if (s._clip !== clip) { s._clip = clip; s.classList.toggle('clip', clip); }
  }
  segs._lit = lit;
}

/* ───────────────────────── launchpad ───────────────────────── */
const LP = {
  sync: true, bpm: LP_BASE_BPM, start: 0, clockOn: false,
  loops: new Map(), padEls: {}, _lastStep: -1, _txt: '', hits: 0,
  pat: { events: [], playing: false, recording: false, recStartStep: 0, armStartTime: 0, recEndTime: 0, patStartStep: 0, lastSchedStep: 0, plays: 0 },
};
function lpStepDur() { return (60 / LP.bpm) / 4; }
function lpBarDur() { return lpStepDur() * 16; }
function lpEnsureClock() { ensureCtx(); if (!LP.clockOn) { LP.start = A.ctx.currentTime; LP.clockOn = true; } }
function lpNextBarTime() {
  const sd = lpStepDur(); const cur = (A.ctx.currentTime - LP.start) / sd;
  let st = Math.ceil(cur / 16) * 16;
  if (st < cur + 0.1) st += 16;
  return LP.start + st * sd;
}
function setLpBpm(newBpm) {
  if (Math.abs(newBpm - LP.bpm) < 0.01) return;
  const now = A.ctx.currentTime;
  const curStep = LP.clockOn ? (now - LP.start) / lpStepDur() : 0;
  LP.bpm = newBpm;
  LP.start = now - curStep * lpStepDur();
}
function updateLpTempo() {
  let target = LP_BASE_BPM;
  if (LP.sync) {
    const a = decks.A, b = decks.B;
    if (a.playing && a.buffer) target = a.effBpm; else if (b.playing && b.buffer) target = b.effBpm;
  }
  target = Math.round(target * 10) / 10;
  setLpBpm(target);
  const txt = LP.sync
    ? (Math.abs(target - LP_BASE_BPM) > 0.05 ? `${target.toFixed(1)} BPM · 덱 싱크` : `${LP_BASE_BPM} BPM · 기본`)
    : `${LP.bpm.toFixed(1)} BPM · 고정`;
  if (txt !== LP._txt) { LP._txt = txt; $('#lpBpmTxt').textContent = txt; }
}

function buildPads() {
  const grid = $('#padGrid'); grid.innerHTML = '';
  PADS.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `pad tone-${p.tone}`; b.id = 'pad-' + p.id; b.dataset.pad = p.id;
    b.setAttribute('aria-label', `${p.label} (${p.sub}) — ${p.type === 'loop' ? '토글 루프' : '원샷'}`);
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<span class="pad-led"></span><span class="pad-label">${p.label}</span><span class="pad-sub">${p.sub}</span><span class="pad-key">${PAD_KEYS[i].toUpperCase()}</span><span class="pad-state">${p.type === 'loop' ? '' : ''}</span>`;
    grid.appendChild(b);
    LP.padEls[p.id] = b;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); padTrigger(p.id); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}
function padSpring(el) {
  if (el.animate) el.animate([{ transform: 'scale(.93)' }, { transform: 'scale(1.045)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 240, easing: 'cubic-bezier(.34,1.56,.64,1)' });
}
function padHitVisual(id) { const el = LP.padEls[id]; if (el) padSpring(el); }
function playPad(id, when = 0, fromPattern = false) {
  const ctx = A.ctx; const buf = A.pads.get(id); if (!buf) return null;
  const s = ctx.createBufferSource(); s.buffer = buf;
  const g = ctx.createGain(); g.gain.value = PAD_TRIM_(id);
  s.connect(g); g.connect(A.padVol);
  s.start(Math.max(0, when || 0));
  if (fromPattern) s.onended = () => { try { g.disconnect(); } catch (e) {} };
  return s;
}
function PAD_TRIM_(id) { return (PAD_MAP[id] && PAD_MAP[id].trim) || 1; }

function padTrigger(id) {
  const p = PAD_MAP[id]; if (!p) return;
  resumeCtx(); lpEnsureClock();
  if (p.type === 'oneshot') {
    if (!A.pads.has(id)) { toast('샘플을 아직 불러오는 중이에요'); return; }
    playPad(id, 0, false); LP.hits++;
    padHitVisual(id);
    if (LP.pat.recording) capturePatternHit(id);
  } else {
    toggleLoopPad(id);
  }
}
function toggleLoopPad(id) {
  const ctx = A.ctx; const now = ctx.currentTime;
  const cur = LP.loops.get(id);
  const el = LP.padEls[id];
  if (cur) {
    LP.loops.delete(id);
    const g = cur.gain, s = cur.source;
    if (cur.startTime > now + 0.02) {
      try { s.stop(); } catch (e) {} try { g.disconnect(); } catch (e) {}
    } else {
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(0.0001, now + 0.07);
        s.onended = () => { try { g.disconnect(); } catch (e) {} };
        s.stop(now + 0.09);
      } catch (e) {}
    }
    if (el) { el.classList.remove('lit', 'armed', 'beat-pulse'); el.setAttribute('aria-pressed', 'false'); el.querySelector('.pad-state').textContent = ''; }
    return;
  }
  const buf = A.pads.get(id); if (!buf) { toast('루프 샘플을 아직 불러오는 중이에요'); return; }
  const anyActive = LP.loops.size > 0 || LP.pat.playing || LP.pat.recording;
  let tStart;
  if (anyActive) { tStart = lpNextBarTime(); }
  else { LP.start = now; LP.clockOn = true; tStart = now + 0.025; }
  const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = buf.duration - 0.0005;
  s.playbackRate.value = LP.bpm / LP_BASE_BPM;
  const g = ctx.createGain(); const trim = PAD_TRIM_(id);
  g.gain.setValueAtTime(0.0001, tStart); g.gain.linearRampToValueAtTime(trim, tStart + 0.008);
  s.connect(g); g.connect(A.padVol);
  s.start(tStart);
  LP.loops.set(id, { source: s, gain: g, startTime: tStart });
  if (el) {
    el.setAttribute('aria-pressed', 'true');
    if (tStart > now + 0.05) { el.classList.add('armed'); el.classList.remove('lit'); el.querySelector('.pad-state').textContent = '대기'; }
    else { el.classList.add('lit'); el.classList.remove('armed'); el.querySelector('.pad-state').textContent = 'ON'; }
  }
  padSpring(el);
}
function capturePatternHit(id) {
  const p = LP.pat, now = A.ctx.currentTime, sd = lpStepDur();
  if (now < p.armStartTime - 0.02) return; // 아직 녹음 시작 전
  const step = Math.round((now - p.armStartTime) / sd);
  if (step < 0 || step >= 16) return;
  if (!p.events.some(e => e.step === step && e.id === id)) p.events.push({ step, id });
}
function patRecToggle() {
  resumeCtx(); lpEnsureClock();
  const p = LP.pat;
  if (p.recording) { finishPatternRec(); return; }
  const sd = lpStepDur(); const cur = (A.ctx.currentTime - LP.start) / sd;
  const st = Math.ceil(cur + 0.5);
  p.events = []; p.recording = true; p.playing = false;
  p.recStartStep = st; p.armStartTime = LP.start + st * sd; p.recEndTime = LP.start + (st + 16) * sd;
  updatePatUI();
  toast('● 16스텝 패턴 녹음 시작! 지금 패드를 두드려 보세요');
}
function finishPatternRec() {
  const p = LP.pat; if (!p.recording) return;
  p.recording = false;
  p.patStartStep = p.recStartStep + 16;
  p.lastSchedStep = p.patStartStep - 1;
  p.playing = p.events.length > 0;
  updatePatUI();
  if (p.playing) toast(`🥁 ${p.events.length}개 히트가 16스텝 패턴으로 반복 재생돼요!`);
  else toast('녹음된 패드가 없어요 — 패드를 두드린 뒤 다시 녹음해 보세요');
}
function patPlayToggle() {
  const p = LP.pat; if (!p.events.length) return;
  resumeCtx(); lpEnsureClock();
  if (p.playing) { p.playing = false; }
  else {
    const sd = lpStepDur(); const cur = (A.ctx.currentTime - LP.start) / sd;
    p.patStartStep = Math.ceil(cur + 0.5); p.lastSchedStep = p.patStartStep - 1; p.playing = true;
  }
  updatePatUI();
}
function patClear() {
  const p = LP.pat; p.events = []; p.playing = false; p.recording = false; updatePatUI();
}
function updatePatUI() {
  const p = LP.pat;
  const rec = $('#patRec'), play = $('#patPlay'), clr = $('#patClear');
  rec.classList.toggle('rec-on', p.recording);
  rec.textContent = p.recording ? '■ 녹음 마침' : '● 패턴 녹음';
  play.disabled = !p.events.length && !p.recording;
  play.classList.toggle('playing', p.playing);
  play.textContent = p.playing ? '■ 패턴 정지' : '▶ 패턴';
  clr.disabled = !p.events.length && !p.playing;
}

/* pattern + tempo + loop tick */
function schedulerTick() {
  if (!A.ctx) return;
  const now = A.ctx.currentTime;
  const p = LP.pat;
  updateLpTempo();
  if (p.recording && now >= p.recEndTime - 0.004) finishPatternRec();
  // loop playback rates follow LP.bpm
  if (LP.loops.size) {
    const target = LP.bpm / LP_BASE_BPM;
    for (const [, l] of LP.loops) {
      if (now >= l.startTime && Math.abs(l.source.playbackRate.value - target) > 0.002) l.source.playbackRate.setTargetAtTime(target, now, 0.06);
    }
  }
  // pattern scheduling (16-step loop locked to LP clock)
  if (p.playing && p.events.length) {
    const sd = lpStepDur();
    const limit = Math.floor((now + 0.13 - LP.start) / sd);
    if (p.lastSchedStep > limit + 2) p.lastSchedStep = limit; // tempo change recover
    while (p.lastSchedStep < limit) {
      p.lastSchedStep++;
      if (p.lastSchedStep < p.patStartStep) continue;
      const rel = (((p.lastSchedStep - p.patStartStep) % 16) + 16) % 16;
      const t = LP.start + p.lastSchedStep * sd;
      if (t < now - 0.06) continue;
      for (const e of p.events) {
        if (e.step === rel) {
          playPad(e.id, Math.max(t, now + 0.004), true);
          p.plays++;
          flashPadLater(e.id, t - now);
        }
      }
    }
  }
}
function flashPadLater(id, delaySec) {
  const ms = Math.max(0, delaySec * 1000);
  setTimeout(() => { const el = LP.padEls[id]; if (el) padSpring(el); }, ms);
}

/* ───────────────────────── recorder ───────────────────────── */
const REC = { active: false, mr: null, chunks: [], t0: 0, mime: '', takes: [], seq: 0, _lastTxt: '', pcm: null, pcmRate: 0 };
function setupPcmTap() {
  const ctx = A.ctx; if (A.pcmTap || !ctx.createScriptProcessor) return;
  try {
    const sp = ctx.createScriptProcessor(4096, 2, 2);
    A.pcmZero = ctx.createGain(); A.pcmZero.gain.value = 0;
    A.master.connect(sp); sp.connect(A.pcmZero); A.pcmZero.connect(ctx.destination);
    sp.onaudioprocess = (ev) => {
      if (!REC.active || !REC.pcm) return;
      const ib = ev.inputBuffer;
      for (let c = 0; c < 2; c++) {
        const src = ib.numberOfChannels > 1 ? ib.getChannelData(c) : ib.getChannelData(0);
        REC.pcm[c].push(new Float32Array(src));
      }
    };
    A.pcmTap = sp;
  } catch (e) { console.warn('[dj] pcm tap unavailable', e); }
}
function encodeWavFromChannels(chans, sr) {
  const numCh = chans.length, len = chans[0].length;
  const bytes = 44 + len * numCh * 2; const ab = new ArrayBuffer(bytes); const dv = new DataView(ab);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); ws(8, 'WAVE'); ws(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, numCh, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * numCh * 2, true);
  dv.setUint16(32, numCh * 2, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, len * numCh * 2, true);
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      let s = chans[c][i]; s = s < -1 ? -1 : (s > 1 ? 1 : s);
      dv.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true); off += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}
function pcmToWav(pcm, sr, maxSec) {
  if (!pcm || !pcm[0] || !pcm[0].length) return null;
  let len = 0; for (const a of pcm[0]) len += a.length;
  const cap = maxSec ? Math.floor(maxSec * sr) : len;
  if (len < sr * 0.25) return null;
  const take = Math.min(len, cap);
  const chans = [];
  for (let c = 0; c < 2; c++) {
    const full = new Float32Array(len); let o = 0; for (const a of pcm[c]) { full.set(a, o); o += a.length; }
    chans.push(full.subarray(len - take)); // 탭 큐에 쌓였던 녹음 이전 프레임은 잘라냄
  }
  return encodeWavFromChannels(chans, sr);
}
function pickRecMime() {
  if (!window.MediaRecorder) return '';
  const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  for (const m of list) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} }
  return '';
}
function startRec() {
  resumeCtx();
  if (!window.MediaRecorder || !A.recDest) { toast('이 브라우저는 녹음 기능을 지원하지 않아요'); return; }
  if (REC.active) return;
  if (!REC.mime) REC.mime = pickRecMime();
  let mr;
  try {
    const opts = {}; if (REC.mime) opts.mimeType = REC.mime;
    mr = new MediaRecorder(A.recDest.stream, opts);
  } catch (e) {
    try { mr = new MediaRecorder(A.recDest.stream); } catch (e2) { console.warn('[dj] recorder unavailable', e2); toast('녹음을 시작할 수 없어요'); return; }
  }
  REC.mr = mr; REC.chunks = []; REC.mime = mr.mimeType || REC.mime || 'audio/webm';
  mr.ondataavailable = (ev) => { if (ev.data && ev.data.size) REC.chunks.push(ev.data); };
  mr.onstop = () => { finalizeRec().catch(err => console.warn('[dj] finalize failed', err)); };
  mr.onerror = (ev) => { console.warn('[dj] recorder error', ev && ev.error); toast('녹음 중 오류가 났어요'); };
  try { mr.start(250); } catch (e) { console.warn('[dj] mr.start failed', e); toast('녹음을 시작할 수 없어요'); return; }
  REC.active = true; REC.t0 = performance.now(); REC.tEnd = 0; REC._lastTxt = '';
  REC.pcm = [[], []]; REC.pcmRate = A.ctx.sampleRate; setupPcmTap();
  updateRecUI();
  toast('● 녹음 시작! 덱과 런치패드를 자유롭게 섞어 보세요');
}
function stopRec() {
  if (!REC.active || !REC.mr) return;
  REC.active = false; updateRecUI();
  REC.tEnd = performance.now();
  if (A.pcmTap) { try { A.master.disconnect(A.pcmTap); } catch (e) {} try { A.pcmTap.disconnect(); } catch (e) {} A.pcmTap.onaudioprocess = null; A.pcmTap = null; }
  try { REC.mr.stop(); } catch (e) { console.warn('[dj] mr.stop failed', e); }
}
function updateRecUI() {
  const btn = $('#btnRec'), lbl = $('#recLbl');
  btn.classList.toggle('recording', REC.active);
  if (!REC.active) lbl.textContent = '녹음';
}
function encodeWav(buf) {
  const numCh = Math.min(2, buf.numberOfChannels || 1), sr = buf.sampleRate, len = buf.length;
  const bytes = 44 + len * numCh * 2; const ab = new ArrayBuffer(bytes); const dv = new DataView(ab);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); ws(8, 'WAVE'); ws(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, numCh, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * numCh * 2, true);
  dv.setUint16(32, numCh * 2, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, len * numCh * 2, true);
  const chs = []; for (let c = 0; c < numCh; c++) chs.push(buf.getChannelData(c));
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      let s = chs[c][i]; s = s < -1 ? -1 : (s > 1 ? 1 : s);
      dv.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true); off += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}
async function finalizeRec() {
  const blob = new Blob(REC.chunks, { type: REC.mime || 'audio/webm' }); REC.chunks = [];
  const pcm = REC.pcm; REC.pcm = null;
  const dur = ((REC.tEnd || performance.now()) - REC.t0) / 1000;
  if (blob.size < 1500 && !(pcm && pcm[0] && pcm[0].length)) { toast('녹음된 소리가 없어요 — 재생 중에 다시 시도해 보세요'); return; }
  const take = { id: 'take' + (++REC.seq), blob, dur, date: new Date(), mime: blob.type || 'audio/webm', url: URL.createObjectURL(blob), wav: null, wavUrl: null };
  // 1) PCM 탭으로 받은 원음을 바로 16비트 WAV로
  try {
    const w = pcmToWav(pcm, REC.pcmRate || A.ctx.sampleRate, dur + 0.02);
    if (w) { take.wav = w; take.wavUrl = URL.createObjectURL(w); }
  } catch (e) { console.warn('[dj] PCM WAV 생성 실패', e && e.message || e); }
  // 2) 실패 시 레코딩 파일을 디코딩해 WAV 변환 시도
  if (!take.wav && blob.size > 1500) {
    try {
      const ab = await blob.arrayBuffer();
      const ctx = ensureCtx();
      const decoded = await new Promise((res, rej) => { const pr = ctx.decodeAudioData(ab.slice(0), res, rej); if (pr && pr.catch) pr.catch(rej); });
      if (decoded && decoded.length > 0) { take.wav = encodeWav(decoded); take.wavUrl = URL.createObjectURL(take.wav); }
    } catch (e) { console.warn('[dj] WAV 변환 건너뜀', e && e.message || e); }
  }
  REC.takes.unshift(take);
  while (REC.takes.length > 6) { const old = REC.takes.pop(); try { URL.revokeObjectURL(old.url); if (old.wavUrl) URL.revokeObjectURL(old.wavUrl); } catch (e) {} }
  showRecModal(take);
}
function showRecModal(take) {
  const audio = $('#recAudio');
  audio.src = take.wavUrl || take.url;
  const num = take.id.replace('take', '');
  $('#recInfo').innerHTML = `테이크 ${num} · 길이 <b>${fmtDur(take.dur)}</b> · ${take.wav ? 'WAV <b>' + (take.wav.size / 1048576).toFixed(1) + 'MB</b> · ' : ''}원본 <b>${Math.max(1, Math.round(take.blob.size / 1024))}KB</b>`;
  const dlW = $('#dlWav'), dlM = $('#dlWebm'); const stamp = tsStamp(take.date);
  if (take.wav) { dlW.href = take.wavUrl; dlW.download = `draka-dj-v1.0-${stamp}.wav`; dlW.classList.remove('disabled'); dlW.setAttribute('download', `draka-dj-v1.0-${stamp}.wav`); }
  else { dlW.removeAttribute('href'); dlW.classList.add('disabled'); }
  const ext = /webm/.test(take.mime) ? 'webm' : (/ogg/.test(take.mime) ? 'ogg' : (/mp4/.test(take.mime) ? 'm4a' : 'webm'));
  dlM.href = take.url; dlM.download = `draka-dj-v1.0-${stamp}.${ext}`; dlM.textContent = `⬇ 원본(${ext.toUpperCase()}) 다운로드`;
  $('#recNote').textContent = take.wav
    ? 'WAV는 어디서나 바로 재생돼서 친구한테 공유하기 좋고, WebM 원본은 용량이 더 작아요.'
    : '이 브라우저에서는 WAV 변환이 안 돼서 원본 파일로 저장해요 (Chrome·삼성인터넷에서는 WAV도 가능).';
  const list = $('#recTakes'); list.innerHTML = '';
  REC.takes.forEach(tk => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'take-btn' + (tk === take ? ' active' : '');
    b.textContent = `테이크 ${tk.id.replace('take', '')} · ${fmtDur(tk.dur)}`;
    b.addEventListener('click', () => showRecModal(tk));
    list.appendChild(b);
  });
  openModal('modalRec');
}
$('#recAgain').addEventListener('click', () => { closeModal('modalRec'); setTimeout(startRec, 120); });

/* ───────────────────────── mixer faders / knobs ───────────────────────── */
function setupVFader(el, getter, setter, defVal) {
  let val = getter();
  const paint = () => { el.style.setProperty('--v', val.toFixed(3)); el.setAttribute('aria-valuenow', String(Math.round(val * 100))); el.setAttribute('aria-valuetext', Math.round(val * 100) + '%'); };
  const set = (v, fire = true) => { val = clamp(v, 0, 1); paint(); if (fire) setter(val); };
  const fromPointer = (e) => { const r = el.getBoundingClientRect(); const y = clamp((e.clientY - r.top) / r.height, 0, 1); set(1 - y); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (err) {} el._drag = true; fromPointer(e); });
  el.addEventListener('pointermove', (e) => { if (el._drag) fromPointer(e); });
  const up = () => { el._drag = false; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { set(val + 0.04); e.preventDefault(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { set(val - 0.04); e.preventDefault(); }
  });
  el.addEventListener('dblclick', () => set(defVal));
  paint();
  return { get value() { return val; }, set };
}
function makeKnob(container, spec, onChange) {
  const wrap = document.createElement('div'); wrap.className = 'knob-wrap';
  const label = document.createElement('div'); label.className = 'knob-label'; label.textContent = spec.label;
  const knob = document.createElement('div'); knob.className = 'knob'; knob.tabIndex = 0; knob.setAttribute('role', 'slider');
  knob.setAttribute('aria-label', spec.label); knob.setAttribute('aria-valuemin', String(spec.min)); knob.setAttribute('aria-valuemax', String(spec.max));
  const ind = document.createElement('div'); ind.className = 'ind'; knob.appendChild(ind);
  const valEl = document.createElement('div'); valEl.className = 'knob-val';
  wrap.append(label, knob, valEl); container.appendChild(wrap);
  const init = spec.init != null ? spec.init : 0;
  let v = init;
  const paint = () => {
    const t = (v - spec.min) / (spec.max - spec.min);
    knob.style.setProperty('--p', t.toFixed(4)); knob.style.setProperty('--deg', (-135 + t * 270).toFixed(1) + 'deg');
    valEl.textContent = spec.fmt(v); knob.setAttribute('aria-valuenow', String(Math.round(v * 100) / 100)); knob.setAttribute('aria-valuetext', spec.fmt(v));
  };
  const set = (nv, fire = true) => { v = clamp(nv, spec.min, spec.max); paint(); if (fire) onChange(v); };
  knob.addEventListener('pointerdown', (e) => { e.preventDefault(); try { knob.setPointerCapture(e.pointerId); } catch (err) {} knob._drag = { y: e.clientY, v }; knob.focus(); });
  knob.addEventListener('pointermove', (e) => {
    if (!knob._drag) return;
    const dy = knob._drag.y - e.clientY; const range = spec.max - spec.min;
    let nv = knob._drag.v + (dy / 150) * range * (e.shiftKey ? 0.25 : 1);
    if (spec.snap) nv = Math.round(nv / spec.snap) * spec.snap;
    set(nv);
  });
  const up = () => { knob._drag = null; };
  knob.addEventListener('pointerup', up); knob.addEventListener('pointercancel', up);
  knob.addEventListener('dblclick', () => set(init));
  knob.addEventListener('keydown', (e) => {
    const st = (spec.max - spec.min) / 40;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { set(v + st); e.preventDefault(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { set(v - st); e.preventDefault(); }
    else if (e.key === 'Home' || e.key === '0') { set(init); e.preventDefault(); }
  });
  paint();
  return { knob, get value() { return v; }, set };
}

/* ───────────────────────── EQ ───────────────────────── */
const EQ_SPECS = [
  { key: 'high', label: 'HIGH', min: -12, max: 12, step: 0.5, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB' },
  { key: 'mid',  label: 'MID',  min: -12, max: 12, step: 0.5, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB' },
  { key: 'low',  label: 'LOW',  min: -12, max: 12, step: 0.5, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB' },
  { key: 'filter', label: 'FILTER', min: -1, max: 1, step: 0.01, snap: 0.02, fmt: v => v === 0 ? 'OFF' : (v < 0 ? `LP ${Math.round(20000 * Math.pow(0.006, -v))}Hz` : `HP ${Math.round(20 * Math.pow(100, v))}Hz`) },
];
function applyEq(d, key, v) {
  const ctx = A.ctx, now = ctx.currentTime;
  d.eq[key] = v;
  if (key === 'high') d.n.high.gain.setTargetAtTime(v, now, 0.012);
  else if (key === 'mid') d.n.mid.gain.setTargetAtTime(v, now, 0.012);
  else if (key === 'low') d.n.low.gain.setTargetAtTime(v, now, 0.012);
  else if (key === 'filter') {
    let lp = 20000, hp = 20;
    if (v < 0) lp = 20000 * Math.pow(0.006, -v);
    else if (v > 0) hp = 20 * Math.pow(100, v);
    d.n.lp.frequency.setTargetAtTime(Math.min(20000, lp), now, 0.012);
    d.n.hp.frequency.setTargetAtTime(Math.max(10, hp), now, 0.012);
  }
}
function buildKnobs() {
  for (const k of ['A', 'B']) {
    const host = $('#knobs' + k); host.innerHTML = '';
    const d = decks[k];
    for (const spec of EQ_SPECS) {
      makeKnob(host, spec, (v) => applyEq(d, spec.key, v));
    }
  }
}

/* ───────────────────────── custom tracks / BPM ───────────────────────── */
const customTracks = []; let customSeq = 0;
function rebuildSelects() {
  for (const k of ['A', 'B']) {
    const sel = decks[k].els.sel; const cur = decks[k].track ? decks[k].track.id : '';
    sel.innerHTML = '';
    for (const t of TRACKS) { const o = document.createElement('option'); o.value = t.id; o.textContent = `${t.title} · ${t.genre} · ${Math.round(t.bpm)} BPM`; sel.appendChild(o); }
    for (const t of customTracks) { const o = document.createElement('option'); o.value = t.id; o.textContent = `📁 ${t.title} · 내 파일 · ${Math.round(t.bpm)} BPM`; sel.appendChild(o); }
    const up = document.createElement('option'); up.value = '__upload__'; up.textContent = '📁 내 음악 불러오기… (MP3/WAV/OGG/M4A)'; sel.appendChild(up);
    sel.value = cur;
  }
}
function updateOptionLabel(t) {
  for (const k of ['A', 'B']) {
    const sel = decks[k].els.sel; const o = sel.querySelector(`option[value="${t.id}"]`);
    if (o) o.textContent = t.custom ? `📁 ${t.title} · 내 파일 · ${Math.round(t.bpm)} BPM` : `${t.title} · ${t.genre} · ${Math.round(t.bpm)} BPM`;
  }
}
function estimateBpm(buffer) {
  try {
    const sr = buffer.sampleRate, ch = buffer.getChannelData(0);
    const step = Math.max(1, Math.floor(sr / 11025)); const dsr = sr / step;
    const n = Math.floor(ch.length / step); const ds = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; const o = i * step; for (let k = 0; k < step; k++) s += ch[o + k] || 0; ds[i] = s / step; }
    const win = Math.floor(dsr * 0.0232), hop = Math.floor(dsr * 0.0116);
    const frames = Math.max(1, Math.floor((n - win) / hop));
    if (frames < 200) return 0;
    const env = new Float32Array(frames); let prev = 0;
    for (let f = 0; f < frames; f++) {
      let e = 0; const o = f * hop; for (let j = 0; j < win; j++) { const v = ds[o + j] || 0; e += v * v; }
      e = Math.sqrt(e / win); const d = e - prev; env[f] = d > 0 ? d : 0; prev = e;
    }
    let mean = 0; for (let i = 0; i < frames; i++) mean += env[i]; mean /= frames;
    for (let i = 0; i < frames; i++) env[i] = Math.max(0, env[i] - mean);
    const fps = dsr / hop;
    const minLag = Math.floor(fps * 60 / 190), maxLag = Math.ceil(fps * 60 / 65);
    const ac = new Float32Array(maxLag + 2);
    for (let lag = minLag; lag <= maxLag; lag++) { let s = 0; for (let i = 0; i + lag < frames; i++) s += env[i] * env[i + lag]; ac[lag] = s / (frames - lag || 1); }
    let bestScore = -1, bestLag = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let sc = ac[lag]; if (lag * 2 <= maxLag) sc += 0.35 * ac[lag * 2];
      // gentle prior toward 85-150 BPM
      const bpm = 60 * fps / lag; const w = bpm >= 85 && bpm <= 155 ? 1.12 : 1;
      sc *= w;
      if (sc > bestScore) { bestScore = sc; bestLag = lag; }
    }
    if (!bestLag) return 0;
    let bpm = 60 * fps / bestLag;
    while (bpm < 78) bpm *= 2; while (bpm > 185) bpm /= 2;
    return Math.round(bpm * 10) / 10;
  } catch (e) { return 0; }
}
function decodeAudio(ab) {
  const ctx = ensureCtx();
  return new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
}
async function handleFile(deck, file) {
  if (!file) return;
  resumeCtx();
  toast(`음악을 불러오는 중… ${file.name}`);
  try {
    const ab = await file.arrayBuffer();
    const buf = await decodeAudio(ab);
    const bpm = estimateBpm(buf) || deck.bpm || 120;
    const id = 'user-' + (++customSeq);
    const title = (file.name.replace(/\.[^.]+$/, '') || '내 음악').slice(0, 30);
    const t = { id, title, genre: '내 파일', bpm, file: null, buffer: buf, custom: true, credit: '내 파일' };
    customTracks.push(t);
    rebuildSelects();
    await deck.loadTrack(id);
    toast(`📁 "${title}" 불러오기 완료 · BPM ${bpm.toFixed(1)} 추정 (BPM 칸에서 수정 가능)`);
  } catch (err) {
    console.warn('[dj] upload failed', err);
    toast('이 파일은 브라우저에서 재생할 수 없어요 (MP3·WAV·OGG·M4A 권장)');
  }
}

/* ───────────────────────── mixer wiring ───────────────────────── */
let faders = {};
function applyMixer() {
  const ctx = A.ctx, now = ctx.currentTime;
  const x = state.xf;
  const ga = Math.cos(x * Math.PI / 2), gb = Math.sin(x * Math.PI / 2);
  decks.A.n.xf.gain.setTargetAtTime(ga, now, 0.008);
  decks.B.n.xf.gain.setTargetAtTime(gb, now, 0.008);
  decks.A.n.vol.gain.setTargetAtTime(Math.pow(state.volA, 1.35), now, 0.008);
  decks.B.n.vol.gain.setTargetAtTime(Math.pow(state.volB, 1.35), now, 0.008);
  A.padVol.gain.setTargetAtTime(state.padVol, now, 0.008);
  A.master.gain.setTargetAtTime(state.masterVol, now, 0.008);
}
function setupMixer() {
  faders.volA = setupVFader($('#volA'), () => state.volA, v => { state.volA = v; applyMixer(); }, 0.82);
  faders.volB = setupVFader($('#volB'), () => state.volB, v => { state.volB = v; applyMixer(); }, 0.82);
  const xf = $('#crossfader');
  xf.value = state.xf;
  xf.addEventListener('input', () => { state.xf = parseFloat(xf.value); applyMixer(); });
  xf.addEventListener('dblclick', () => { xf.value = 0.5; state.xf = 0.5; applyMixer(); });
  const padVol = $('#padVol');
  padVol.addEventListener('input', () => { state.padVol = parseFloat(padVol.value); applyMixer(); });
  const mv = $('#masterVol');
  mv.addEventListener('input', () => { state.masterVol = parseFloat(mv.value); $('#masterVolVal').textContent = Math.round(state.masterVol * 100) + '%'; applyMixer(); });
  applyMixer();
}

/* ───────────────────────── deck wiring ───────────────────────── */
function wireDeck(d) {
  const e = d.els, L = d.letter;
  d.meterSegs = buildMeter(e.meter, 12);
  e.play.addEventListener('click', () => { resumeCtx(); d.togglePlay(); });
  e.cue.addEventListener('pointerdown', (ev) => { ev.preventDefault(); d.cueDown(); });
  e.cue.addEventListener('pointerup', () => d.cueUp());
  e.cue.addEventListener('pointercancel', () => d.cueUp());
  e.cue.addEventListener('pointerleave', () => { if (d.cueHold) d.cueUp(); });
  e.cue.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); d.cueDown(); } });
  e.cue.addEventListener('keyup', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') d.cueUp(); });
  e.cueSet.addEventListener('click', (ev) => { ev.stopPropagation(); d.setCuePoint(d.playing ? d.posNow() : d.basePos); });
  e.sync.addEventListener('click', () => { resumeCtx(); d.sync(); });
  e.loop.addEventListener('click', () => { resumeCtx(); d.cycleLoop(); });
  e.pitch.addEventListener('input', () => { d.setPitch(parseFloat(e.pitch.value), true); });
  e.pitch.addEventListener('dblclick', () => { e.pitch.value = 0; d.setPitch(0, true); });
  e.pitchReset.addEventListener('click', () => { e.pitch.value = 0; d.setPitch(0, true); });
  e.bpmInput.addEventListener('change', () => {
    const v = parseFloat(e.bpmInput.value);
    if (isFinite(v) && v >= 40 && v <= 220) { d.setBpm(v); if (d.track) { d.track.bpm = v; if (d.track.custom) d.track.userBpm = true; updateOptionLabel(d.track); } }
    else e.bpmInput.value = d.bpm;
  });
  e.sel.addEventListener('change', () => {
    if (e.sel.value === '__upload__') { e.sel.value = d.track ? d.track.id : TRACKS[0].id; e.file.click(); return; }
    d.loadTrack(e.sel.value);
  });
  e.btnUpload.addEventListener('click', () => e.file.click());
  e.file.addEventListener('change', () => { const f = e.file.files && e.file.files[0]; if (f) handleFile(d, f); e.file.value = ''; });

  /* waveform seek */
  const seekFromEvent = (ev) => {
    const r = e.wave.getBoundingClientRect();
    const x = clamp((ev.clientX - r.left) / r.width, 0, 1);
    d.seek(x * d.duration);
  };
  e.wave.addEventListener('pointerdown', (ev) => {
    if (!d.buffer) return;
    ev.preventDefault(); try { e.wave.setPointerCapture(ev.pointerId); } catch (err) {}
    d.waveDrag = true; d.waveWasPlaying = d.playing;
    if (d.playing) d.pause();
    seekFromEvent(ev);
  });
  e.wave.addEventListener('pointermove', (ev) => { if (d.waveDrag) seekFromEvent(ev); });
  const waveUp = () => {
    if (!d.waveDrag) return; d.waveDrag = false;
    if (d.waveWasPlaying && !d.playing) d.play();
    d.waveWasPlaying = false;
  };
  e.wave.addEventListener('pointerup', waveUp); e.wave.addEventListener('pointercancel', waveUp);

  /* jog wheel: inner = scratch, rim = pitch bend */
  e.jog.addEventListener('pointerdown', (ev) => {
    if (!d.buffer) return;
    ev.preventDefault(); resumeCtx();
    try { e.jog.setPointerCapture(ev.pointerId); } catch (err) {}
    const r = e.jog.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const dist = Math.hypot(ev.clientX - cx, ev.clientY - cy) / (Math.min(r.width, r.height) / 2);
    const mode = dist > 0.74 ? 'bend' : 'scratch';
    d.jogDrag = { mode, x: ev.clientX, id: ev.pointerId, lastT: performance.now() };
    e.jog.classList.add('dragging');
    if (mode === 'scratch') d._scratchBegin();
    else d.bend = 0;
  });
  e.jog.addEventListener('pointermove', (ev) => {
    const j = d.jogDrag; if (!j || ev.pointerId !== j.id) return;
    const nowMs = performance.now(); const dt = Math.max(0.004, (nowMs - j.lastT) / 1000);
    const dx = ev.clientX - j.x; j.x = ev.clientX; j.lastT = nowMs;
    const w = e.jog.getBoundingClientRect().width || 120;
    if (j.mode === 'scratch') {
      const secPerPx = (d.beatDur * 2) / w; // 조그 폭 전체 드래그 ≈ 2박
      d._scratchMove((dx * secPerPx) / dt, dt);
    } else {
      d.bend = clamp(d.bend + (dx / w) * 0.28, -0.08, 0.08);
      d._syncRate();
    }
  });
  const jogUp = (ev) => {
    const j = d.jogDrag; if (!j) return;
    d.jogDrag = null; e.jog.classList.remove('dragging');
    if (j.mode === 'scratch') d._scratchEnd();
    else { d.bend = 0; d._syncRate(); }
  };
  e.jog.addEventListener('pointerup', jogUp); e.jog.addEventListener('pointercancel', jogUp);
}

/* ───────────────────────── modals / toast / tabs ───────────────────────── */
let modalOpenCount = 0;
function openModal(id) { const m = $('#' + id); if (!m) return; if (!m.classList.contains('open')) { m.classList.add('open'); m.setAttribute('aria-hidden', 'false'); modalOpenCount++; } }
function closeModal(id) { const m = $('#' + id); if (!m) return; if (m.classList.contains('open')) { m.classList.remove('open'); m.setAttribute('aria-hidden', 'true'); modalOpenCount = Math.max(0, modalOpenCount - 1); } if (id === 'modalRec') { const a = $('#recAudio'); try { a.pause(); } catch (e) {} } }
function closeAllModals() { $$('.modal.open').forEach(m => closeModal(m.id)); }
let toastTimer = 0;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}
function setupModals() {
  document.addEventListener('click', (ev) => { const c = ev.target.closest('[data-close]'); if (c) closeModal(c.dataset.close); });
  $('#btnEq').addEventListener('click', () => openModal('modalEq'));
  $('#btnEq2').addEventListener('click', () => openModal('modalEq'));
  $('#btnHelp').addEventListener('click', () => openModal('modalHelp'));
}
function setupTabs() {
  const app = $('#app');
  $$('#mtabs button').forEach(b => b.addEventListener('click', () => {
    app.dataset.tab = b.dataset.tab;
    $$('#mtabs button').forEach(x => { const on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on)); });
  }));
}
function setupLauncher() {
  $('#lpSync').addEventListener('click', () => {
    LP.sync = !LP.sync; resumeCtx(); lpEnsureClock();
    if (!LP.sync) setLpBpm(LP_BASE_BPM);
    $('#lpSync').classList.toggle('sync-on', LP.sync);
    $('#lpSync').setAttribute('aria-pressed', String(LP.sync));
    $('#lpSyncTxt').textContent = LP.sync ? 'ON' : 'OFF';
    toast(LP.sync ? '런치패드 루프가 재생 중인 덱 템포를 따라가요' : `런치패드 템포 고정 ${LP_BASE_BPM} BPM`);
  });
  $('#patRec').addEventListener('click', patRecToggle);
  $('#patPlay').addEventListener('click', patPlayToggle);
  $('#patClear').addEventListener('click', patClear);
}

/* ───────────────────────── keyboard ───────────────────────── */
function isTyping(el) {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'SELECT' || tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') { const t = (el.type || 'text').toLowerCase(); return t !== 'range' && t !== 'button' && t !== 'checkbox'; }
  return false;
}
function setupKeys() {
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { closeAllModals(); return; }
    if (isTyping(document.activeElement)) return;
    const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    const padIdx = PAD_KEYS.indexOf(k);
    if (padIdx >= 0 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); padTrigger(PADS[padIdx].id); return; }
    switch (k) {
      case 'u': resumeCtx(); decks.A.togglePlay(); ev.preventDefault(); break;
      case 'i': decks.A.cueDown(); setTimeout(() => decks.A.cueUp(), 150); ev.preventDefault(); break;
      case 'o': resumeCtx(); decks.A.sync(); ev.preventDefault(); break;
      case 'p': resumeCtx(); decks.A.cycleLoop(); ev.preventDefault(); break;
      case '7': resumeCtx(); decks.B.togglePlay(); ev.preventDefault(); break;
      case '8': decks.B.cueDown(); setTimeout(() => decks.B.cueUp(), 150); ev.preventDefault(); break;
      case '9': resumeCtx(); decks.B.sync(); ev.preventDefault(); break;
      case '0': resumeCtx(); decks.B.cycleLoop(); ev.preventDefault(); break;
      case 'ArrowLeft': { const xf = $('#crossfader'); xf.value = String(clamp(parseFloat(xf.value) - 0.05, 0, 1)); xf.dispatchEvent(new Event('input')); ev.preventDefault(); break; }
      case 'ArrowRight': { const xf = $('#crossfader'); xf.value = String(clamp(parseFloat(xf.value) + 0.05, 0, 1)); xf.dispatchEvent(new Event('input')); ev.preventDefault(); break; }
    }
  });
}

/* ───────────────────────── init ───────────────────────── */
const decks = { A: new Deck('A'), B: new Deck('B') };
let DJ_READY = false;

$('#btnRec').addEventListener('click', () => { if (REC.active) stopRec(); else startRec(); });

wireDeck(decks.A); wireDeck(decks.B);
buildPads(); buildKnobs(); setupMixer(); setupLauncher(); setupModals(); setupTabs(); setupKeys();
rebuildSelects();
decks.A.updateTransportUI(); decks.B.updateTransportUI();
decks.A.updateBpmUI(); decks.B.updateBpmUI();

const preload = (async () => {
  const padJobs = PADS.map(p => loadBuffer(p.file).then(buf => { A.pads.set(p.id, buf); }).catch(err => console.warn('[dj] pad load failed', p.id, err)));
  await Promise.allSettled(padJobs);
  await Promise.allSettled([decks.A.loadTrack(DEFAULT_TRACK_A), decks.B.loadTrack(DEFAULT_TRACK_B)]);
  const rest = TRACKS.filter(t => t.id !== DEFAULT_TRACK_A && t.id !== DEFAULT_TRACK_B).map(t => loadBuffer(t.file).catch(err => console.warn('[dj] bg load failed', t.id, err)));
  await Promise.allSettled(rest);
  DJ_READY = true;
})();

/* ───────────────────────── main loop ───────────────────────── */
let masterLevel = 0;
function frame() {
  requestAnimationFrame(frame);
  const ctx = A.ctx; if (!ctx) return;
  const nowMs = performance.now();

  for (const k of ['A', 'B']) {
    const d = decks[k];
    const pos = d.posNow();
    const ts = fmtTime(pos);
    if (ts !== d._lastTimeTxt) { d._lastTimeTxt = ts; d.els.timeNow.textContent = ts; }
    let bt;
    if (d.buffer) {
      const bd = d.beatDur;
      const bar = Math.floor(pos / bd / 4) + 1, beat = Math.floor(pos / bd) % 4 + 1;
      bt = `BAR ${bar} · ${beat}`;
    } else bt = 'BAR –';
    if (bt !== d._lastBeatTxt) { d._lastBeatTxt = bt; d.els.beat.textContent = bt; }

    // real analyser level (RMS → dB → 0..1)
    d.n.analyser.getFloatTimeDomainData(d.meterBuf);
    let sum = 0; for (let i = 0; i < d.meterBuf.length; i++) { const v = d.meterBuf[i]; sum += v * v; }
    const rms = Math.sqrt(sum / d.meterBuf.length);
    const db = 20 * Math.log10(Math.max(rms, 1e-5));
    const lvl = clamp((db + 40) / 40, 0, 1);
    d.meterLevel = Math.max(lvl, d.meterLevel - 0.022);
    if (d.meterLevel < 0.004) d.meterLevel = 0;
    paintMeter(d.meterSegs, d.meterLevel);

    // scratch hold → silence when pointer stops
    if (d.scratching && d.jogDrag && nowMs - d.jogDrag.lastT > 45 && d.scratchSource) { try { d.scratchSource.playbackRate.setValueAtTime(0, ctx.currentTime); } catch (e) {} }

    drawWave(d); drawJog(d);
  }

  // master meter
  A.masterAnalyser.getFloatTimeDomainData(A.masterBuf);
  let ms = 0; for (let i = 0; i < A.masterBuf.length; i++) { const v = A.masterBuf[i]; ms += v * v; }
  const mrms = Math.sqrt(ms / A.masterBuf.length);
  const mdb = 20 * Math.log10(Math.max(mrms, 1e-5));
  const mlvl = clamp((mdb + 40) / 40, 0, 1);
  masterLevel = Math.max(mlvl, masterLevel - 0.02);
  if (masterLevel < 0.004) masterLevel = 0;
  paintMeter(masterSegs, masterLevel);

  if (modalOpenCount > 0) {
    const a = $('#eqMeterA'), b = $('#eqMeterB');
    if (a) a.style.width = Math.round(decks.A.meterLevel * 100) + '%';
    if (b) b.style.width = Math.round(decks.B.meterLevel * 100) + '%';
  }

  // launchpad beat dots + armed loops + loop pulse
  const dots = lpDots || (lpDots = $$('#lpBeats i'));
  if (LP.clockOn) {
    const sdf = (ctx.currentTime - LP.start) / lpStepDur();
    if (sdf >= 0) {
      const beatIdx = Math.floor(sdf / 4) % 4, inBeat = sdf % 4;
      for (let i = 0; i < 4; i++) {
        const o = i === beatIdx ? (1 - (inBeat / 4) * 0.45) : (i < beatIdx ? 0.32 : 0.13);
        dots[i].style.opacity = o.toFixed(2);
        dots[i].style.background = i === beatIdx ? '#ffb224' : '#232b34';
        dots[i].style.boxShadow = i === beatIdx ? '0 0 8px rgba(255,178,36,.9)' : 'inset 0 0 0 1px #35404c';
      }
      const step = Math.floor(sdf);
      if (step !== LP._lastStep) {
        LP._lastStep = step;
        if (step % 4 === 0 && LP.loops.size) {
          for (const [id] of LP.loops) { const el = LP.padEls[id]; if (el && el.classList.contains('lit') && el.animate) el.animate([{ filter: 'brightness(1.75)' }, { filter: 'brightness(1)' }], { duration: 240, easing: 'ease-out' }); }
        }
      }
    }
  }
  for (const [id, l] of LP.loops) {
    const el = LP.padEls[id]; if (!el) continue;
    if (ctx.currentTime >= l.startTime && el.classList.contains('armed')) { el.classList.remove('armed'); el.classList.add('lit'); el.querySelector('.pad-state').textContent = 'ON'; }
  }

  // record button timer
  if (REC.active) {
    const s = Math.floor((nowMs - REC.t0) / 1000);
    const txt = '정지 ' + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    if (txt !== REC._lastTxt) { REC._lastTxt = txt; $('#recLbl').textContent = txt; }
    if (s >= 300) { toast('5분 녹음 완료 — 자동으로 멈췄어요'); stopRec(); }
  }
}
let masterSegs = null, lpDots = null;
masterSegs = buildMeter($('#meterM'), 16);

requestAnimationFrame(frame);
setInterval(schedulerTick, 25);

/* ───────────────────────── test / debug API ───────────────────────── */
window.__DJ = {
  version: '1.0',
  get ready() { return DJ_READY; },
  deck: (l) => decks[l],
  get state() {
    const snap = (d) => ({
      playing: d.playing, scratching: d.scratching, pos: d.posNow(), dur: d.duration, bpm: d.bpm, effBpm: d.effBpm, pitch: d.pitch, bend: d.bend,
      track: d.track ? d.track.title : null, trackId: d.track ? d.track.id : null, genre: d.track ? d.track.genre : null,
      hasBuffer: !!d.buffer, peaks: d.wavePeaks ? d.wavePeaks.length : 0, loopBeats: d.loopBeats, loopStart: d.loopStart, loopEnd: d.loopEnd,
      cuePoint: d.cuePoint, meter: d.meterLevel, synced: d.synced,
      volGain: d.n.vol.gain.value, xfGain: d.n.xf.gain.value,
      eq: { low: d.n.low.gain.value, mid: d.n.mid.gain.value, high: d.n.high.gain.value, hp: d.n.hp.frequency.value, lp: d.n.lp.frequency.value, filter: d.eq.filter },
    });
    return {
      ctxState: A.ctx ? A.ctx.state : 'none',
      a: snap(decks.A), b: snap(decks.B),
      xf: state.xf, volA: state.volA, volB: state.volB, padVol: state.padVol, masterVol: state.masterVol,
      masterMeter: masterLevel,
      lp: { bpm: LP.bpm, sync: LP.sync, clockOn: LP.clockOn, loops: Array.from(LP.loops.keys()), patEvents: LP.pat.events.length, patPlaying: LP.pat.playing, patRecording: LP.pat.recording, patPlays: LP.pat.plays, hits: LP.hits },
      rec: { active: REC.active, takes: REC.takes.length, mime: REC.mime, lastTake: REC.takes[0] ? { dur: REC.takes[0].dur, size: REC.takes[0].blob.size, wav: !!REC.takes[0].wav, wavSize: REC.takes[0].wav ? REC.takes[0].wav.size : 0 } : null },
      padsLoaded: A.pads.size, buffersLoaded: A.buffers.size,
      modalOpen: modalOpenCount,
    };
  },
  triggerPad: (id) => padTrigger(id),
  openModal, closeModal,
  estimateBpmFromUrl: async (url) => { const buf = await loadBuffer(url); return estimateBpm(buf); },
  toast,
};
window.addEventListener('resize', () => { for (const k of ['A', 'B']) decks[k].waveCache = null; });

})();
