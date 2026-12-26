/* ═══════════════════════════════════════════════════════════════════
   DRAKA DJ v1.3 — 드카게임즈 (Draka Games)
   2덱 터미널 + 믹서 + 단음 런치패드 4×4 + 루프 보드 12 + 마스터 리미터 + 리믹스 녹음.
   v1.3: 단음 패드 초저지연 직통 출력 — 패드만 전용 padBus 로 리미터(DynamicsCompressor 룩어헤드 6.0ms)와
         2x 오버샘플 안전단(2.9ms)을 우회해 최종 합산(sum)에서 만나고, WaveShaper oversample:'none' 소프트 클리퍼
         (룩어헤드 0.0ms, 천장 0.88 = −1.1dBFS)가 풀 스트레스에서도 0dB 클리핑 0샘플을 보장한다.
         터치: 16개 원샷 패드에 touchstart({passive:false}) 직접 바인딩(마우스는 pointerType!=='touch' pointerdown),
         playPad 는 패드별 캐시 Gain/Buffer 로 즉시 start(0, offset), 눌림 클래스는 같은 턴에 토글, 첫 제스처 워밍업.
   v1.2: 헤이!(여) 교체(영어 여성 "Hey!"), 1행 클랩은 v1.0 원본 그대로, 앞부분 무음 offset 5종.
   v1.1: 조그 스크래치/벤드 엔진 개선(역재생 버퍼·크로스페이드·관성), 루프 보드 분리, 마스터 리미터.
   외부 라이브러리 없음.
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

/* 런치패드 단음 패드 4×4 — 16칸 전부 원샷 (전부 CC0 실녹음, 출처: SOURCES.md)
   offset: 파일 앞부분의 들리지 않는 무음/프리롤(초)을 재생 시 건너뛰어 누르는 즉시 어택이 나오게 함.
   v1.3 실측 갱신(피크 대비 −41dB 이하 구간만 절단, 컷 지점 −48dB 이하·파형 단절 <0.002):
     heyf 8ms(−54.8dB 구간), airhorn 36ms(−48.0dB), scratch 10ms(−44.5dB), hey 6ms(−50.2dB),
     gclap 15ms(−55.7dB), basshit 8ms(−37.1dB, 타격 직전), snap 4ms(−33.5dB, 스냅 트랜지언트 직전) /
     kick·snare·clap·hat·openhat·crash·stab·tamb·riser 는 앞부분 무음 0ms 라 offset 없음. */
const PADS = [
  { id: 'kick',       label: '킥',        sub: 'KICK',     file: 'audio/pad-kick.mp3',       type: 'oneshot', tone: 1, trim: 1.00 },
  { id: 'snare',      label: '스네어',    sub: 'SNARE',    file: 'audio/pad-snare.mp3',      type: 'oneshot', tone: 1, trim: 0.92 },
  { id: 'clap',       label: '클랩',      sub: 'CLAP',     file: 'audio/pad-clap.mp3',       type: 'oneshot', tone: 1, trim: 1.18 },
  { id: 'hat',        label: '하이햇',    sub: 'HI-HAT',   file: 'audio/pad-hat.mp3',        type: 'oneshot', tone: 1, trim: 1.00 },
  { id: 'openhat',    label: '오픈햇',    sub: 'OPEN HAT', file: 'audio/pad-openhat.mp3',    type: 'oneshot', tone: 2, trim: 0.95 },
  { id: 'crash',      label: '크래시',    sub: 'CRASH',    file: 'audio/pad-crash.mp3',      type: 'oneshot', tone: 2, trim: 0.85 },
  { id: 'basshit',    label: '베이스',    sub: 'BASS HIT', file: 'audio/pad-basshit.mp3',    type: 'oneshot', tone: 2, trim: 1.00, offset: 0.008 },
  { id: 'stab',       label: '신스찹',    sub: 'STAB',     file: 'audio/pad-stab.mp3',       type: 'oneshot', tone: 2, trim: 1.00 },
  { id: 'snap',       label: '스냅',      sub: 'SNAP',     file: 'audio/pad-snap.mp3',    type: 'oneshot', tone: 3, trim: 1.00, offset: 0.004 },
  { id: 'tamb',       label: '탬버린',    sub: 'TAMB',     file: 'audio/pad-tamb.mp3',    type: 'oneshot', tone: 3, trim: 1.00 },
  { id: 'gclap',      label: '단체박수',  sub: 'GROUP',    file: 'audio/pad-gclap.mp3',   type: 'oneshot', tone: 3, trim: 1.00, offset: 0.015 },
  { id: 'heyf',       label: '헤이!(여)', sub: 'HEY! F',   file: 'audio/pad-hey-f.mp3',   type: 'oneshot', tone: 4, trim: 1.00, offset: 0.008 },
  { id: 'airhorn',    label: '에어혼',    sub: 'AIRHORN',  file: 'audio/pad-airhorn.mp3',    type: 'oneshot', tone: 4, trim: 0.95, offset: 0.036 },
  { id: 'scratch',    label: '스크래치',  sub: 'SCRATCH',  file: 'audio/pad-scratch.mp3',    type: 'oneshot', tone: 4, trim: 1.00, offset: 0.010 },
  { id: 'hey',        label: '헤이!(남)', sub: 'HEY! M',   file: 'audio/pad-hey.mp3',       type: 'oneshot', tone: 4, trim: 1.00, offset: 0.006 },
  { id: 'riser',      label: '라이저',    sub: 'RISER',    file: 'audio/pad-riser.mp3',      type: 'oneshot', tone: 4, trim: 0.90 },
];
const PAD_MAP = Object.fromEntries(PADS.map(p => [p.id, p]));
const PAD_KEYS = ['1', '2', '3', '4', 'q', 'w', 'e', 'r', 'a', 's', 'd', 'f', 'z', 'x', 'c', 'v'];

/* 루프 보드 — 120 BPM 정확한 마디 길이(2/4/8마디) CC0 실녹음 루프 12종 */
const LOOPS = [
  { id: 'loopdrums',  label: '드럼 루프',    sub: '4마디', file: 'audio/loop-drums.ogg',  trim: 1.00, bars: 4, tone: 3 },
  { id: 'loopkick',   label: '킥 루프',      sub: '4마디', file: 'audio/loop-kick.ogg',   trim: 0.95, bars: 4, tone: 3 },
  { id: 'loopbass',   label: '베이스 루프',  sub: '2마디', file: 'audio/loop-bass.ogg',   trim: 1.00, bars: 2, tone: 3 },
  { id: 'loopguitar', label: '펑크 기타',    sub: '4마디', file: 'audio/loop-guitar.ogg', trim: 1.05, bars: 4, tone: 3 },
  { id: 'looptamb',   label: '탬버린',       sub: '4마디', file: 'audio/loop-tamb.ogg',   trim: 1.00, bars: 4, tone: 3 },
  { id: 'loopperc',   label: '퍼커션',       sub: '4마디', file: 'audio/loop-perc.ogg',   trim: 1.00, bars: 4, tone: 3 },
  { id: 'loopclap',   label: '클랩 루프',    sub: '2마디', file: 'audio/loop-clap.ogg',   trim: 1.00, bars: 2, tone: 3 },
  { id: 'loopbreak',  label: '브레이크',     sub: '4마디', file: 'audio/loop-break.ogg',  trim: 1.00, bars: 4, tone: 3 },
  { id: 'looppiano',  label: '디스코 피아노', sub: '8마디', file: 'audio/loop-piano.ogg',  trim: 1.00, bars: 8, tone: 3 },
  { id: 'loopbrass',  label: '브라스 리프',  sub: '4마디', file: 'audio/loop-brass.ogg',  trim: 1.00, bars: 4, tone: 3 },
  { id: 'loopsynth',  label: '신스 아르프',  sub: '8마디', file: 'audio/loop-synth.ogg',  trim: 1.00, bars: 8, tone: 3 },
  { id: 'loopvox',    label: '보컬 루프',    sub: '4마디', file: 'audio/loop-vox.ogg',    trim: 1.00, bars: 4, tone: 3 },
];
const LOOP_MAP = Object.fromEntries(LOOPS.map(p => [p.id, p]));
const LP_BASE_BPM = 120; // 루프 샘플 원본 템포

/* 마스터 리미터 설정 — 덱·루프 버스가 겹쳐도 0dB 클리핑 방지 */
const LIMITER = { threshold: -2, knee: 6, ratio: 12, attack: 0.003, release: 0.1 };
/* 소프트 클립 커브: |x|≤0.68 은 그대로(투명), 그 이상은 0.88(−1.1dBFS) 로 부드럽게 조여 |y| ≤ 0.88 을 보장 */
function makeSoftClipCurve(n = 8193, a = 0.68, b = 0.88) {
  const c = new Float32Array(n); const p = (1 - a) / (b - a);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, ax = Math.abs(x), sg = x < 0 ? -1 : 1;
    let y;
    if (ax <= a) y = ax;
    else { const t = Math.min(1, (ax - a) / (1 - a)); y = a + (b - a) * (1 - Math.pow(1 - t, p)); }
    c[i] = sg * y;
  }
  return c;
}
/* v1.3 최종단 0.0ms 제로 레이턴시 리미터(AudioWorklet) — 덱·루프(6ms 리미터 경유)와 단음 패드 직통(padBus)이 합쳐진
   sum 을 룩어헤드 없이 샘플 단위로 조절한다. 소프트니 곡선(threshold −1dB · knee 4 · ratio 20 · attack 1ms · release 100ms)을
   쓰되 룩어헤드가 없어 패드 경로에 0.0ms 를 더한다. 뒤의 finalClip(WaveShaper oversample:'none')이 남은 트랜지언트를
   0.88 이하로 눌러 0dB 클리핑 0샘플을 보장한다. (AudioWorklet 미지원·로드 실패 시 sum→finalClip 직결로 자동 폴백) */
const ZLIM_PARAMS = { thrDb: -1, knee: 4, ratio: 20, attMs: 1.0, relMs: 100 };
const ZLIM_SRC = `
class DrakaZeroLatLimiter extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    this.thrDb = o.thrDb != null ? o.thrDb : -1;
    this.knee = o.knee != null ? o.knee : 4;
    this.ratio = o.ratio != null ? o.ratio : 20;
    this.slope = 1 - 1 / this.ratio;
    const sr = sampleRate;
    this.ea = 1 - Math.exp(-1 / (sr * ((o.attMs != null ? o.attMs : 1.0) / 1000)));
    this.er = 1 - Math.exp(-1 / (sr * ((o.relMs != null ? o.relMs : 100) / 1000)));
    this.ga = this.ea; this.gr = this.er;
    this.env = 0; this.g = 1;
  }
  process(inputs, outputs) {
    const inp = inputs[0], out = outputs[0];
    const in0 = inp && inp[0];
    if (!in0 || in0.length === 0) return true;
    const nCh = inp.length, outCh = out.length, n = in0.length;
    const thr = this.thrDb, knee = this.knee, slope = this.slope, half = knee / 2;
    for (let i = 0; i < n; i++) {
      let a = 0;
      for (let c = 0; c < nCh; c++) { const v = inp[c][i]; const av = v < 0 ? -v : v; if (av > a) a = av; }
      this.env += (a > this.env ? this.ea : this.er) * (a - this.env);
      const over = 20 * Math.log10(this.env > 1e-9 ? this.env : 1e-9) - thr;
      let grDb;
      if (over <= -half) grDb = 0;
      else if (over >= half) grDb = -over * slope;
      else grDb = -slope * (over + half) * (over + half) / (2 * knee);
      const gt = over <= -half ? 1 : Math.pow(10, grDb / 20);
      this.g += (gt < this.g ? this.ga : this.gr) * (gt - this.g);
      const g = this.g;
      for (let c = 0; c < outCh; c++) out[c][i] = inp[c < nCh ? c : nCh - 1][i] * g;
    }
    return true;
  }
}
registerProcessor('draka-zlim', DrakaZeroLatLimiter);
`;
function setupZeroLatLimiter(ctx) {
  if (!ctx.audioWorklet || !ctx.audioWorklet.addModule || typeof AudioWorkletNode !== 'function') return Promise.resolve(false);
  try {
    const url = URL.createObjectURL(new Blob([ZLIM_SRC], { type: 'application/javascript' }));
    return ctx.audioWorklet.addModule(url).then(() => {
      const node = new AudioWorkletNode(ctx, 'draka-zlim', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: ZLIM_PARAMS });
      A.zlim = node;
      try { A.sum.disconnect(A.finalClip); } catch (e) {}
      A.sum.connect(node); node.connect(A.finalClip);
      return true;
    }).catch((e) => { console.warn('[dj] zero-latency limiter module failed — WaveShaper finalClip fallback', e && e.message || e); return false; });
  } catch (e) { console.warn('[dj] zero-latency limiter setup failed', e && e.message || e); return Promise.resolve(false); }
}
/* ───────────────────────── audio core ───────────────────────── */
const A = {
  ctx: null, master: null, limiter: null, safety: null, sum: null, zlim: null, zlimPromise: null, finalClip: null, masterAnalyser: null, masterBuf: null, recDest: null, padVol: null, padBus: null,
  buffers: new Map(), loading: new Map(), pads: new Map(), voices: new Map(), warm: false,
};
/* v1.3 라우팅 (단음 패드 직통 출력):
     덱 A/B ─xf→ master ─→ DynamicsCompressor 리미터(룩어헤드 6.0ms) ─→ WaveShaper 안전단(2x, 2.9ms) ─┐
     루프 12 ─padVol→ master ─┘ (같은 리미터 경유 — 루프는 마디 정렬이라 지연 무관)                          ├→ sum → zlim(AudioWorklet 0.0ms 리미터) → finalClip(WaveShaper oversample:'none', 0.0ms) → masterAnalyser → destination / recDest / PCM tap
     단음 패드 16 ─패드별 캐시 Gain→ padBus ─────────────────────────────────────────────────────────────┘
   zlim 은 룩어헤드 없이 샘플 단위로 이득을 줄이고(스트레스 실측 RMS −8.6 dB · 크레스트 7.5 dB 로 v1.2 의 −7.7 dB · 6.8 dB 와 비슷), finalClip 은
   oversample:'none'(룩어헤드 0샘플)이라 패드 경로에 지연을 전혀 더하지 않으면서 |x|≥1 입력까지 모두 0.88 이하로 눕혀
   풀 스트레스(덱2+루프12+패드 연타)에서도 0dB 클리핑 0샘플을 보장한다.
   (v1.2 실험: 패드를 2x 안전단에 직결하면 2x 오버샘플 링잉으로 0dB 클리핑 71~83샘플 → v1.3 은 0ms 'none' 커브 + 0ms zlim 로 해결) */
const state = { volA: 0.82, volB: 0.82, xf: 0.5, padVol: 0.85, masterVol: 0.9 };

function ensureCtx() {
  if (A.ctx) return A.ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC({ latencyHint: 'interactive' });
  A.ctx = ctx;
  A.master = ctx.createGain(); A.master.gain.value = state.masterVol;
  // 덱·루프 버스: master → DynamicsCompressor 리미터 → 소프트클립 안전단(2x)
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = LIMITER.threshold; lim.knee.value = LIMITER.knee; lim.ratio.value = LIMITER.ratio;
  lim.attack.value = LIMITER.attack; lim.release.value = LIMITER.release;
  A.limiter = lim;
  A.master.connect(lim);
  const shp = ctx.createWaveShaper();
  shp.curve = makeSoftClipCurve(); shp.oversample = '2x';
  A.safety = shp;
  lim.connect(shp);
  // v1.3 최종 합산 + 0.0ms 소프트 클리퍼: 덱·루프(리미터 경유)와 단음 패드 직통(padBus)이 여기서 합쳐진 뒤 최종 출력
  A.sum = ctx.createGain(); A.sum.gain.value = 1;
  A.finalClip = ctx.createWaveShaper();
  A.finalClip.curve = makeSoftClipCurve(); A.finalClip.oversample = 'none';   // 0.0ms 룩어헤드
  shp.connect(A.sum);
  A.sum.connect(A.finalClip);
  A.masterAnalyser = ctx.createAnalyser(); A.masterAnalyser.fftSize = 1024; A.masterAnalyser.smoothingTimeConstant = 0.5;
  A.masterBuf = new Float32Array(A.masterAnalyser.fftSize);
  A.finalClip.connect(A.masterAnalyser);
  A.masterAnalyser.connect(ctx.destination);
  try { A.recDest = ctx.createMediaStreamDestination(); A.finalClip.connect(A.recDest); } catch (e) { A.recDest = null; }
  // 루프 보드 버스: padVol → master → 리미터 → 안전단 (v1.2 그대로)
  A.padVol = ctx.createGain(); A.padVol.gain.value = state.padVol; A.padVol.connect(A.master);
  // v1.3 단음 패드 직통 버스: 리미터·2x 안전단을 거치지 않고 sum 으로 직행 (마스터 볼륨·패드 볼륨은 여기서 곱해 반영)
  A.padBus = ctx.createGain(); A.padBus.gain.value = state.padVol * state.masterVol; A.padBus.connect(A.sum);
  // 최종단 0.0ms 리미터(AudioWorklet) 비동기 장착 — 준비되면 sum→zlim→finalClip 으로 재배선
  A.zlimPromise = setupZeroLatLimiter(ctx);
  ctx.addEventListener('statechange', () => { if (ctx.state === 'running') warmupAudio(); });
  return ctx;
}
function resumeCtx() {
  const ctx = ensureCtx();
  if (ctx.state === 'suspended') { ctx.resume().catch(() => {}); }
  return ctx;
}
/* v1.3: 첫 제스처에서 AudioContext resume + 1샘플 무음 버퍼를 패드·마스터 파이프라인 양쪽으로 재생해 첫 타 딜레이 제거 */
function warmupAudio() {
  resumeCtx();
  if (A.warm || !A.ctx || A.ctx.state !== 'running') return;
  A.warm = true;
  try {
    const z = A.ctx.createBuffer(1, 1, A.ctx.sampleRate);
    const s1 = A.ctx.createBufferSource(); s1.buffer = z; s1.connect(A.padBus); s1.start(0);
    const s2 = A.ctx.createBufferSource(); s2.buffer = z; s2.connect(A.master); s2.start(0);
  } catch (e) { /* 워밍업 실패는 무시 */ }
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
/* 스크래치 역재생용 리버스 버퍼 만들기 (원본 길이·채널 그대로 뒤집기) */
function makeReverseBuffer(ctx, buf) {
  if (!buf) return null;
  try {
    const rev = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const src = buf.getChannelData(c), dst = rev.getChannelData(c), L = src.length;
      for (let i = 0; i < L; i++) dst[i] = src[L - 1 - i];
    }
    return rev;
  } catch (e) { console.warn('[dj] reverse buffer failed', e); return null; }
}

/* ───────────────────────── deck ───────────────────────── */
class Deck {
  constructor(letter) {
    this.letter = letter;
    this.el = $('#deck' + letter);
    this.els = {
      sel: $('#trackSel' + letter), btnUpload: $('#btnUpload' + letter), file: $('#file' + letter),
      wave: $('#wave' + letter), waveLoad: $('#waveLoad' + letter),
      jog: $('#jog' + letter), jogWrap: $('#jogWrap' + letter), jogHint: $('#jogHint' + letter), timeNow: $('#time' + letter), timeTot: $('#dur' + letter), beat: $('#beat' + letter),
      play: $('#play' + letter), playIco: $('#playIco' + letter), cue: $('#cue' + letter), cueSet: $('#cueSet' + letter), cueLbl: $('#cueLbl' + letter),
      sync: $('#sync' + letter), syncLamp: $('#syncLamp' + letter), loop: $('#loop' + letter), loopLbl: $('#loopLbl' + letter),
      pitch: $('#pitch' + letter), pitchVal: $('#pitchVal' + letter), pitchReset: $('#pitchReset' + letter),
      bpmEff: $('#bpmEff' + letter), bpmInput: $('#bpmInput' + letter), trackGenre: $('#trackGenre' + letter),
      meter: $('#meter' + letter),
    };
    this.buffer = null; this.track = null; this.bpm = 120; this.pitch = 0; this.bend = 0; this.bendTarget = 0;
    this.cuePoint = 0; this.loopBeats = 0; this.loopStart = 0; this.loopEnd = 0;
    this.playing = false; this.basePos = 0; this.baseTime = 0; this.playRate = 1; this.source = null; this.sourceGain = null;
    this.scratching = false; this.scratch = null; this.scratchPos = 0; this.scratchWasPlaying = false; this.revBuffer = null;
    this.settle = null;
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
    // 스크래치 전용 버스: 턴테이블 느낌의 정돈된 톤(러블 컷 + 2.8kHz presence + 에어) 후 덱 EQ 체인으로
    n.scrHP = ctx.createBiquadFilter();  n.scrHP.type = 'highpass';  n.scrHP.frequency.value = 28;   n.scrHP.Q.value = 0.7;
    n.scrTone = ctx.createBiquadFilter(); n.scrTone.type = 'peaking'; n.scrTone.frequency.value = 2800; n.scrTone.Q.value = 0.9; n.scrTone.gain.value = 2.5;
    n.scrAir = ctx.createBiquadFilter(); n.scrAir.type = 'highshelf'; n.scrAir.frequency.value = 6500; n.scrAir.gain.value = 1.5;
    n.scrBus = ctx.createGain(); n.scrBus.gain.value = 0;
    n.scrHP.connect(n.scrTone); n.scrTone.connect(n.scrAir); n.scrAir.connect(n.scrBus); n.scrBus.connect(n.low);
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
  _killSource(fade = 0) {
    const s = this.source; if (!s) return;
    const g = this.sourceGain;
    this.source = null; this.sourceGain = null; s.onended = null;
    if (fade > 0 && A.ctx) {
      try {
        const now = A.ctx.currentTime;
        if (g) { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0.0001, now + fade); }
        s.stop(now + fade + 0.006);
        s.onended = () => { try { s.disconnect(); } catch (e) {} if (g) { try { g.disconnect(); } catch (e) {} } };
        return;
      } catch (e) { /* fall through to hard stop */ }
    }
    try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} if (g) { try { g.disconnect(); } catch (e) {} }
  }
  _startSourceAt(pos, opts) {
    const ctx = A.ctx, o = opts || {};
    if (this.source) this._killSource(o.fadeIn ? 0.009 : 0);
    if (!this.buffer) return;
    const s = ctx.createBufferSource(); s.buffer = this.buffer;
    s.playbackRate.value = o.rate != null ? o.rate : this.normalRate();
    if (this.loopBeats > 0 && this.loopEnd > this.loopStart) { s.loop = true; s.loopStart = this.loopStart; s.loopEnd = this.loopEnd; }
    const g = ctx.createGain();
    if (o.fadeIn) { const now = ctx.currentTime; g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(1, now + o.fadeIn); }
    s.connect(g); g.connect(this.n.low);
    s.onended = () => { try { g.disconnect(); } catch (e) {} if (this.source === s) { this.source = null; this.sourceGain = null; if (this.playing && !this.scratching) this._onNaturalEnd(); } };
    s.start(0, clamp(pos, 0, Math.max(0, this.duration - 0.002)));
    this.source = s; this.sourceGain = g;
  }
  _onNaturalEnd() { this.playing = false; this.basePos = this.duration; this.updateTransportUI(); }
  play() {
    if (!this.buffer) { toast('트랙을 아직 불러오는 중이에요'); return; }
    if (this.playing || this.scratching) return;
    resumeCtx();
    let pos = this.basePos;
    if (pos >= this.duration - 0.05 || pos < 0) pos = 0;
    this.basePos = pos; this.baseTime = A.ctx.currentTime; this.playing = true; this.settle = null;
    this._startSourceAt(pos, { fadeIn: 0.008 });
    this.updateTransportUI();
  }
  pause() {
    if (!this.playing) return;
    const pos = this.posNow();
    this.playing = false; this.basePos = pos; this.settle = null;
    this._killSource(0.008);
    this.updateTransportUI();
  }
  togglePlay() { this.playing ? this.pause() : this.play(); }
  seek(pos) {
    if (!this.buffer) return;
    pos = clamp(pos, 0, Math.max(0, this.duration - 0.01));
    if (this.loopBeats > 0 && (pos < this.loopStart - 0.001 || pos >= this.loopEnd - 0.001)) this.setLoop(0, true);
    if (this.scratching) { this.scratchPos = pos; return; }
    if (this.playing) { this.basePos = pos; this.baseTime = A.ctx.currentTime; this.settle = null; this._startSourceAt(pos, { fadeIn: 0.006 }); }
    else { this.basePos = pos; }
  }
  _setRate(newRate) {
    const ctx = A.ctx;
    if (this.playing && !this.scratching) {
      const now = ctx.currentTime; const pos = this.posNow();
      this.basePos = pos; this.baseTime = now; this.playRate = newRate;
      if (this.source) this.source.playbackRate.setTargetAtTime(newRate, now, 0.014);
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
      if (this.playing) { const p = clamp(cur, s, e - 0.001); this.basePos = p; this.baseTime = A.ctx.currentTime; this._startSourceAt(p, { fadeIn: 0.006 }); }
      else if (cur < s || cur >= e) this.basePos = s;
    } else {
      const wasLoop = this.loopBeats > 0;
      let cur = wasLoop ? this.posNow() : this.basePos;
      this.loopBeats = 0; this.loopStart = 0; this.loopEnd = 0;
      if (this.playing) { this.basePos = cur; this.baseTime = A.ctx.currentTime; this._startSourceAt(cur, { fadeIn: 0.006 }); }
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
      this._startSourceAt(this.cuePoint, { fadeIn: 0.006 });
      this.updateTransportUI();
    }
  }
  cueUp() {
    if (!this.cueHold) return;
    this.cueHold = false;
    this.els.cue.classList.remove('holding');
    this.playing = false; this.basePos = this.cuePoint;
    this._killSource(0.006);
    this.updateTransportUI();
  }
  setCuePoint(pos) {
    if (!this.buffer) return;
    this.cuePoint = clamp(pos != null ? pos : this.posNow(), 0, Math.max(0, this.duration - 0.05));
    this.els.cueLbl.textContent = fmtTime(this.cuePoint);
    toast(`⚑ 큐 포인트 저장: ${fmtTime(this.cuePoint)}`);
  }
  /* ── scratch / jog (v1.1: 역재생 버퍼 + 크로스페이드 + 관성 스무딩) ── */
  _scratchBegin() {
    const ctx = A.ctx; if (!this.buffer || !ctx || this.scratching) return;
    const now = ctx.currentTime;
    this.scratchWasPlaying = this.playing;
    this.scratchPos = clamp(this.posNow(), 0, this.duration);
    this.scratching = true; this.settle = null;
    this.bend = 0; this.bendTarget = 0;
    this._killSource(0.007);   // 재생 중이던 원음은 짧게 페이드아웃 → 딸깍임 없이 '판 잡는' 느낌
    if (!this.revBuffer || this.revBuffer.length !== this.buffer.length) this.revBuffer = makeReverseBuffer(ctx, this.buffer);
    this.scratch = { vel: 0, target: 0, dir: 0, active: null, fading: [], flips: 0, starts: 0, maxVel: 0 };
    const bus = this.n.scrBus.gain;
    try { bus.cancelScheduledValues(now); bus.setValueAtTime(0.0001, now); bus.linearRampToValueAtTime(1, now + 0.008); } catch (e) {}
    this.updateTransportUI();
  }
  _scratchStartSource(dir, now) {
    const ctx = A.ctx, n = this.n, s0 = this.scratch; if (!s0) return null;
    const buf = dir > 0 ? this.buffer : (this.revBuffer || this.buffer);
    const offset = dir > 0 ? this.scratchPos : Math.max(0, this.duration - this.scratchPos);
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = 0.0001;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(1, now + 0.012);
    src.connect(g); g.connect(n.scrHP);
    try { src.start(now, clamp(offset, 0, Math.max(0, buf.duration - 0.002))); } catch (e) {}
    return { dir, src, gain: g };
  }
  _scratchEnsureDir(dir, now) {
    const s = this.scratch; if (!s) return;
    if (s.active && s.active.dir === dir) return;
    if (s.active) {
      const old = s.active;
      try { old.gain.gain.cancelScheduledValues(now); old.gain.gain.setValueAtTime(old.gain.gain.value, now); old.gain.gain.linearRampToValueAtTime(0.0001, now + 0.014); } catch (e) {}
      try { old.src.stop(now + 0.03); } catch (e) {}
      old.src.onended = () => { try { old.src.disconnect(); old.gain.disconnect(); } catch (e) {} };
      s.fading.push(old);
      s.flips++;
    }
    const next = this._scratchStartSource(dir, now);
    if (next) { s.active = next; s.dir = dir; s.starts++; }
  }
  _scratchEnd() {
    const s = this.scratch; if (!s || !this.scratching) return;
    const ctx = A.ctx, now = ctx.currentTime;
    this.scratching = false;
    const releaseVel = clamp(s.vel, -3.0, 3.0);
    const bus = this.n.scrBus.gain;
    try { bus.cancelScheduledValues(now); bus.setValueAtTime(Math.max(0.0001, bus.value), now); bus.linearRampToValueAtTime(0.0001, now + 0.014); } catch (e) {}
    const stopAt = now + 0.035;
    const all = [s.active, ...s.fading].filter(Boolean);
    for (const o of all) {
      try { o.gain.gain.cancelScheduledValues(now); o.gain.gain.setValueAtTime(o.gain.gain.value, now); o.gain.gain.linearRampToValueAtTime(0.0001, now + 0.014); } catch (e) {}
      try { o.src.stop(stopAt); } catch (e) {}
      o.src.onended = () => { try { o.src.disconnect(); o.gain.disconnect(); } catch (e) {} };
    }
    this.scratch = null;
    const pos = clamp(this.scratchPos, 0, Math.max(0, this.duration - 0.01));
    this.basePos = pos;
    if (this.scratchWasPlaying) {
      const nr = this.normalRate();
      // 손을 떼면 관성(놓은 순간의 속도) → 스프링처럼 원래 재생 속도로 복귀
      let launch;
      if (releaseVel > 0.35) launch = clamp(releaseVel, 0.35, 2.6);
      else if (releaseVel < -0.35) launch = 0.05;      // 뒤로 감다 놓으면 모터가 다시 앞으로 감아 올림
      else launch = Math.min(nr, 0.55);                 // 멈춰 있다 놓으면 살짝 튀어나가듯
      launch = Math.max(0.05, launch);
      this.playing = true; this.baseTime = now; this.playRate = launch;
      this._startSourceAt(pos, { fadeIn: 0.012, rate: launch });
      this.settle = { rate0: launch, t0: now, tau: Math.abs(launch - nr) > 0.25 ? 0.16 : 0.11 };
    } else {
      this.playing = false;
    }
    this.scratchWasPlaying = false;
    this.updateTransportUI();
  }
  /* 매 프레임 호출: 스크래치 관성·벤드 스프링·손 뗀 뒤 속도 복귀 적분 */
  _tickMotion(dt) {
    const ctx = A.ctx, now = ctx.currentTime;
    const j = this.jogDrag;
    // 1) 스크래치: 속도 저역통과(관성) → 위치 적분 → 정/역 소스 크로스페이드
    const s = this.scratch;
    if (s && this.scratching) {
      const target = (j && j.mode === 'scratch' && (performance.now() - j.lastMoveT) < 70) ? s.target : 0;
      const tau = Math.abs(target) > 0.05 ? 0.05 : 0.085;   // 움직일 땐 빠르게, 멈출 땐 살짝 미끄러지게
      s.vel += (target - s.vel) * (1 - Math.exp(-dt / tau));
      if (Math.abs(s.vel) < 0.004) s.vel = 0;
      let v = clamp(s.vel, -4.4, 4.4);
      let np = this.scratchPos + v * dt;
      if (np <= 0) { np = 0; if (v < 0) { v = 0; s.vel *= 0.2; } }
      if (np >= this.duration) { np = this.duration; if (v > 0) { v = 0; s.vel *= 0.2; } }
      this.scratchPos = np;
      s.maxVel = Math.max(s.maxVel, Math.abs(v));
      if (Math.abs(v) > 0.04) {
        const dir = v > 0 ? 1 : -1;
        this._scratchEnsureDir(dir, now);
        if (s.active) s.active.src.playbackRate.setTargetAtTime(Math.max(0.0001, Math.abs(v)), now, 0.012);
      } else if (s.active) {
        try { s.active.src.playbackRate.setTargetAtTime(0.0001, now, 0.02); } catch (e) {}
      }
    }
    // 2) 피치 벤드: 목표값으로 부드럽게(놓으면 spring-back)
    const bending = j && j.mode === 'bend';
    if (this.bend !== this.bendTarget) {
      const tau = bending ? 0.035 : 0.11;
      let nb = this.bend + (this.bendTarget - this.bend) * (1 - Math.exp(-dt / tau));
      if (Math.abs(nb) < 0.0004 && this.bendTarget === 0) nb = 0;
      this.bend = nb;
      this._setRate(this.normalRate());
    }
    // 3) 손을 뗀 뒤: launch 속도 → 원래 재생 속도로 지수 복귀 (위치 적분 포함)
    if (this.settle && this.playing && !this.scratching) {
      const t = now - this.settle.t0;
      const nr = this.normalRate();
      const r = nr + (this.settle.rate0 - nr) * Math.exp(-t / this.settle.tau);
      if (Math.abs(r - this.playRate) > 1e-5) {
        const p = this.posNow(); this.basePos = p; this.baseTime = now; this.playRate = r;
        if (this.source) this.source.playbackRate.setTargetAtTime(r, now, 0.02);
      }
      if (t > this.settle.tau * 5) {
        const p = this.posNow(); this.basePos = p; this.baseTime = now; this.playRate = nr;
        if (this.source) this.source.playbackRate.setTargetAtTime(nr, now, 0.02);
        this.settle = null;
      }
    }
  }
  /* ── track loading ── */
  async loadTrack(trackId) {
    let t = customTracks.find(x => x.id === trackId) || TRACKS.find(x => x.id === trackId);
    if (!t) return;
    this.els.waveLoad.hidden = false;
    try {
      const buf = t.buffer || await loadBuffer(t.file);
      this._killSource(0.01);
      if (this.scratch) {
        const all = [this.scratch.active, ...this.scratch.fading].filter(Boolean);
        for (const o of all) { try { o.src.stop(); } catch (e) {} try { o.src.disconnect(); o.gain.disconnect(); } catch (e) {} }
        this.scratch = null;
      }
      this.scratching = false; this.settle = null;
      this.playing = false; this.loopBeats = 0; this.loopStart = this.loopEnd = 0; this.cuePoint = 0; this.bend = 0; this.bendTarget = 0;
      this.buffer = buf; this.track = t; this.bpm = t.bpm;
      this.revBuffer = null;
      try { this.n.scrBus.gain.cancelScheduledValues(A.ctx.currentTime); } catch (e) {}
      const myBuf = buf;
      setTimeout(() => { if (this.buffer === myBuf && A.ctx) this.revBuffer = makeReverseBuffer(A.ctx, myBuf); }, 40);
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
  // 잡은 모드 표시: 테두리(벤드)=앰버 림 글로우 · 안쪽(스크래치)=밝은 링 글로우 + 속도 아크
  const jm = d.jogDrag && d.jogDrag.mode;
  if (jm === 'bend') {
    g.save();
    g.beginPath(); g.arc(cx, cy, R - 1.6, 0, Math.PI * 2);
    g.strokeStyle = accent; g.lineWidth = 5; g.globalAlpha = 0.95;
    g.shadowColor = accent; g.shadowBlur = 18; g.stroke(); g.restore();
    g.beginPath(); g.arc(cx, cy, R - 9, 0, Math.PI * 2);
    g.strokeStyle = `rgba(${accentRgb},0.55)`; g.lineWidth = 2; g.stroke();
  } else if (jm === 'scratch' || (d.scratching && d.scratch)) {
    const vel = d.scratch ? d.scratch.vel : 0;
    g.save();
    g.beginPath(); g.arc(cx, cy, R * 0.80 - 2, 0, Math.PI * 2);
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.globalAlpha = 0.9;
    g.shadowColor = accent; g.shadowBlur = 20; g.stroke(); g.restore();
    // 속도 아크 (정방향 오른쪽 반원 · 역방향 왼쪽 반원)
    const mag = Math.min(1, Math.abs(vel) / 4);
    if (mag > 0.01) {
      const rA = (R * 0.80 - 2) * 0.58, span = Math.PI * mag;
      g.beginPath();
      if (vel > 0) g.arc(cx, cy, rA, -Math.PI / 2, -Math.PI / 2 + span);
      else g.arc(cx, cy, rA, Math.PI / 2, Math.PI / 2 - span, true);
      g.strokeStyle = d.letter === 'A' ? '#7be7f7' : '#ffd27a'; g.lineWidth = 4; g.lineCap = 'round'; g.stroke();
    }
  } else if (d.scratching) {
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
    b.type = 'button'; b.className = `pad tone-${p.tone}` + (p.label.length >= 4 ? ' long' : ''); b.id = 'pad-' + p.id; b.dataset.pad = p.id;
    b.setAttribute('aria-label', `${p.label} (${p.sub}) — 원샷`);
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<span class="pad-led"></span><span class="pad-label">${p.label}</span><span class="pad-sub">${p.sub}</span><span class="pad-key">${PAD_KEYS[i].toUpperCase()}</span><span class="pad-state"></span>`;
    grid.appendChild(b);
    LP.padEls[p.id] = b;
    // v1.3 모바일 입력 지연 극한 단축: 터치는 touchstart 직접 바인딩(pointerdown 보다 먼저/가깝게 도달, passive:false 로 preventDefault 가능)
    //  · touchstart → preventDefault() 로 후속 mousedown/click(호환 마우스 이벤트) 차단
    //  · pointerdown 은 pointerType !== 'touch' (마우스·펜·합성 테스트)만 처리 → 터치 더블 트리거 0건
    b.addEventListener('touchstart', (e) => { e.preventDefault(); padTrigger(p.id); }, { passive: false });
    b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; e.preventDefault(); padTrigger(p.id); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}
function buildLoops() {
  const grid = $('#loopGrid'); grid.innerHTML = '';
  LOOPS.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `pad loop-pad tone-${p.tone}` + (p.label.length >= 6 ? ' long' : ''); b.id = 'loop-' + p.id; b.dataset.loop = p.id;
    b.setAttribute('aria-label', `${p.label} (${p.sub} · 120 BPM 루프) — 누르면 다음 마디에 맞춰 돌고 다시 누르면 꺼짐`);
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<span class="pad-led"></span><span class="pad-label">${p.label}</span><span class="pad-sub">${p.sub}</span><span class="pad-state"></span>`;
    grid.appendChild(b);
    LP.padEls[p.id] = b;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); resumeCtx(); lpEnsureClock(); toggleLoopPad(p.id); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}
function padSpring(el) {
  if (el.animate) el.animate([{ transform: 'scale(.93)' }, { transform: 'scale(1.045)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 240, easing: 'cubic-bezier(.34,1.56,.64,1)' });
}
/* v1.3: 오디오 start 직후 같은 턴에 눌림 클래스를 토글(rAF 대기 없음) + 스프링 스케일 */
function padHitVisual(id) {
  const el = LP.padEls[id]; if (!el) return;
  el.classList.add('hit');
  clearTimeout(el._hitT); el._hitT = setTimeout(() => el.classList.remove('hit'), 90);
  padSpring(el);
}
/* v1.3 초경량 발음 경로: 패드별 GainNode(padBus 직결)·Buffer·offset 을 한 번만 만들어 캐시해 두고,
   매 타는 BufferSource 하나만 생성 → 캐시 Gain 에 연결 → start(0, offset) 로 끝낸다. (노드/DOM 재조회·할당 최소화) */
function padVoice(id) {
  const buf = A.pads.get(id); if (!buf) return null;
  let v = A.voices.get(id);
  if (!v) {
    const g = A.ctx.createGain(); g.gain.value = PAD_TRIM_(id); g.connect(A.padBus);
    const p = PAD_MAP[id];
    v = { buf, gain: g, offset: Math.min((p && p.offset) || 0, Math.max(0, buf.duration - 0.02)) };
    A.voices.set(id, v);
  }
  return v;
}
function fireVoice(v, when) {
  const s = A.ctx.createBufferSource(); s.buffer = v.buf;
  s.connect(v.gain);
  s.start(when > 0 ? when : 0, v.offset);
  return s;
}
function playPad(id, when = 0, fromPattern = false) {
  const v = padVoice(id); if (!v) return null;
  // 원샷은 마디 경계(quantize)를 기다리지 않고 즉시: start(0, offset)
  return fireVoice(v, when || 0);
}
function PAD_TRIM_(id) { return (PAD_MAP[id] && PAD_MAP[id].trim) || (LOOP_MAP[id] && LOOP_MAP[id].trim) || 1; }

function padTrigger(id) {
  const p = PAD_MAP[id]; if (!p) return;
  const ctx = A.ctx;
  if (ctx && ctx.state !== 'running') resumeCtx();
  if (p.type !== 'oneshot') { lpEnsureClock(); toggleLoopPad(id); return; }
  const v = A.voices.get(id) || padVoice(id);
  if (!v) { toast('샘플을 아직 불러오는 중이에요'); return; }
  if (!LP.clockOn && ctx) { LP.start = ctx.currentTime; LP.clockOn = true; }
  fireVoice(v, 0);          // ① 소리 먼저 (0 샘플 지연)
  LP.hits++;
  padHitVisual(id);         // ② 같은 턴에 눌림 클래스 토글 (1프레임도 오디오를 밀지 않음)
  if (LP.pat.recording) capturePatternHit(id);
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
    (A.finalClip || A.safety || A.limiter || A.master).connect(sp); sp.connect(A.pcmZero); A.pcmZero.connect(ctx.destination);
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
  if (A.pcmTap) { try { (A.finalClip || A.safety || A.limiter || A.master).disconnect(A.pcmTap); } catch (e) {} try { A.pcmTap.disconnect(); } catch (e) {} A.pcmTap.onaudioprocess = null; A.pcmTap = null; }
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
  if (take.wav) { dlW.href = take.wavUrl; dlW.download = `draka-dj-v1.3-${stamp}.wav`; dlW.classList.remove('disabled'); dlW.setAttribute('download', `draka-dj-v1.3-${stamp}.wav`); }
  else { dlW.removeAttribute('href'); dlW.classList.add('disabled'); }
  const ext = /webm/.test(take.mime) ? 'webm' : (/ogg/.test(take.mime) ? 'ogg' : (/mp4/.test(take.mime) ? 'm4a' : 'webm'));
  dlM.href = take.url; dlM.download = `draka-dj-v1.3-${stamp}.${ext}`; dlM.textContent = `⬇ 원본(${ext.toUpperCase()}) 다운로드`;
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
  A.padBus.gain.setTargetAtTime(state.padVol * state.masterVol, now, 0.008);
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

  /* jog wheel (v1.1): 안쪽 = 각도 기반 스크래치(중심 데드존 + 관성·역재생 크로스페이드), 테두리 = 피치 벤드 */
  const JOG_BEND_ZONE = 0.78;    // 중심에서 78% 넘게 바깥 = 테두리(벤드)
  const JOG_DEAD_R = 0.30;       // 중심 30% 이내는 각도 급변 방지 데드존
  const JOG_BEATS_PER_REV = 3.5; // 한 바퀴(2π) 돌리면 곡의 3.5박
  const jogHintDefault = '안쪽 스크래치 · 테두리 벤드';
  const jogGeom = (el, ev) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const R = Math.min(r.width, r.height) / 2;
    const dx = ev.clientX - cx, dy = ev.clientY - cy;
    return { dx, dy, R, dist: Math.hypot(dx, dy) / R, ang: Math.atan2(dy, dx) };
  };
  e.jog.addEventListener('pointerdown', (ev) => {
    if (!d.buffer) return;
    ev.preventDefault(); resumeCtx();
    try { e.jog.setPointerCapture(ev.pointerId); } catch (err) {}
    const g = jogGeom(e.jog, ev);
    const mode = g.dist > JOG_BEND_ZONE ? 'bend' : 'scratch';
    d.jogDrag = { mode, id: ev.pointerId, x: ev.clientX, ang: g.ang, dist: g.dist, lastMoveT: performance.now() };
    e.jog.classList.add('dragging');
    e.jogWrap.classList.toggle('scr', mode === 'scratch');
    e.jogWrap.classList.toggle('bnd', mode === 'bend');
    e.jogHint.textContent = mode === 'scratch' ? '✋ 스크래치 중 · 놓으면 복귀' : '↻ 피치 벤드 중 · 놓으면 복귀';
    if (mode === 'scratch') d._scratchBegin();
    else { d.settle = null; d.bendTarget = d.bend; }
  });
  e.jog.addEventListener('pointermove', (ev) => {
    const j = d.jogDrag; if (!j || ev.pointerId !== j.id) return;
    ev.preventDefault();
    const nowMs = performance.now();
    const dt = clamp((nowMs - j.lastMoveT) / 1000, 0.004, 0.06);
    j.lastMoveT = nowMs;
    const g = jogGeom(e.jog, ev);
    j.dist = g.dist;
    if (j.mode === 'scratch') {
      const s = d.scratch; if (!s) return;
      if (g.dist < JOG_DEAD_R) { j.ang = g.ang; s.target = 0; return; }   // 중심 데드존: 각도 급변 무시
      let dAng = g.ang - j.ang;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      j.ang = g.ang;
      if (Math.abs(dAng) > Math.PI * 0.9) return;  // 프레임 끊김 점프 방지
      const secPerRad = (d.beatDur * JOG_BEATS_PER_REV) / (Math.PI * 2);
      const inst = (dAng * secPerRad) / dt;         // 1.0 = 곡 원래 속도
      s.target = clamp(inst, -4.2, 4.2);
    } else {
      const w = e.jog.getBoundingClientRect().width || 120;
      const dxp = ev.clientX - j.x; j.x = ev.clientX;
      d.bendTarget = clamp(d.bendTarget + (dxp / w) * 0.30, -0.08, 0.08);
    }
  });
  const jogUp = (ev) => {
    const j = d.jogDrag; if (!j) return;
    if (ev && ev.pointerId != null && ev.pointerId !== j.id) return;
    d.jogDrag = null; e.jog.classList.remove('dragging');
    e.jogWrap.classList.remove('scr', 'bnd');
    e.jogHint.textContent = jogHintDefault;
    if (j.mode === 'scratch') d._scratchEnd();
    else { d.bendTarget = 0; }   // 스프링 복귀는 프레임(_tickMotion)이 부드럽게 처리
  };
  e.jog.addEventListener('pointerup', jogUp); e.jog.addEventListener('pointercancel', jogUp);
  e.jog.addEventListener('lostpointercapture', () => { if (d.jogDrag) jogUp(null); });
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
    const tab = b.dataset.tab;
    app.dataset.tab = tab;
    if (tab === 'L') setLpMode('pads');
    else if (tab === 'P') setLpMode('loops');
    $$('#mtabs button').forEach(x => { const on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on)); });
  }));
}
let LP_MODE = 'pads';
function setLpMode(mode) {
  LP_MODE = mode === 'loops' ? 'loops' : 'pads';
  $$('#lpMode .lp-mode-btn').forEach(b => { const on = b.dataset.lpmode === LP_MODE; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
  $('#lpViewPads').classList.toggle('active', LP_MODE === 'pads');
  $('#lpViewLoops').classList.toggle('active', LP_MODE === 'loops');
  const app = $('#app');
  if (app.dataset.tab === 'L' || app.dataset.tab === 'P') {
    app.dataset.tab = LP_MODE === 'loops' ? 'P' : 'L';
    $$('#mtabs button').forEach(x => { const on = x.dataset.tab === app.dataset.tab; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on)); });
  }
}
function setupLauncher() {
  $$('#lpMode .lp-mode-btn').forEach(b => b.addEventListener('click', () => setLpMode(b.dataset.lpmode)));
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
buildPads(); buildLoops(); buildKnobs(); setupMixer(); setupLauncher(); setupModals(); setupTabs(); setupKeys();
/* v1.3: 페이지의 첫 제스처(캡처 단계)에서 AudioContext 를 resume + 1샘플 무음 버퍼로 파이프라인 워밍업 — 첫 패드 탭 딜레이 제거 */
['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, warmupAudio, { capture: true, passive: true }));
rebuildSelects();
decks.A.updateTransportUI(); decks.B.updateTransportUI();
decks.A.updateBpmUI(); decks.B.updateBpmUI();

const preload = (async () => {
  const padJobs = [...PADS, ...LOOPS].map(p => loadBuffer(p.file).then(buf => { A.pads.set(p.id, buf); }).catch(err => console.warn('[dj] pad load failed', p.id, err)));
  await Promise.allSettled([A.zlimPromise || Promise.resolve(false), ...padJobs]);
  // v1.3: 16개 단음 패드의 캐시 보이스(Gain→padBus)를 미리 만들어 둠 — 첫 타격도 노드 생성 비용 0
  PADS.forEach(p => { if (A.pads.has(p.id)) padVoice(p.id); });
  await Promise.allSettled([decks.A.loadTrack(DEFAULT_TRACK_A), decks.B.loadTrack(DEFAULT_TRACK_B)]);
  const rest = TRACKS.filter(t => t.id !== DEFAULT_TRACK_A && t.id !== DEFAULT_TRACK_B).map(t => loadBuffer(t.file).catch(err => console.warn('[dj] bg load failed', t.id, err)));
  await Promise.allSettled(rest);
  DJ_READY = true;
})();

/* ───────────────────────── main loop ───────────────────────── */
let masterLevel = 0, _lastFrameMs = 0;
function frame() {
  requestAnimationFrame(frame);
  const ctx = A.ctx; if (!ctx) return;
  const nowMs = performance.now();
  const dt = _lastFrameMs ? clamp((nowMs - _lastFrameMs) / 1000, 0.001, 0.05) : 0.016;
  _lastFrameMs = nowMs;

  for (const k of ['A', 'B']) {
    const d = decks[k];
    d._tickMotion(dt);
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
function _padLeadMs(buf) {
  // 버퍼 앞부분에서 피크 대비 -40dB 를 처음 넘는 지점(ms) — 앞부분 무음/프리롤 실측용
  const n = buf.length; let pk = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) { const a = d[i] < 0 ? -d[i] : d[i]; if (a > pk) pk = a; } }
  const thr = pk * 0.01;
  for (let i = 0; i < n; i++) { for (let c = 0; c < buf.numberOfChannels; c++) { const a = buf.getChannelData(c)[i]; if ((a < 0 ? -a : a) > thr) return +(i / buf.sampleRate * 1000).toFixed(1); } }
  return null;
}
window.__DJ = {
  version: '1.3',
  get ready() { return DJ_READY; },
  deck: (l) => decks[l],
  limiter: () => (A.limiter ? { threshold: A.limiter.threshold.value, knee: A.limiter.knee.value, ratio: A.limiter.ratio.value, attack: A.limiter.attack.value, release: A.limiter.release.value, reduction: A.limiter.reduction } : null),
  nodes: () => ({ ctx: A.ctx, master: A.master, limiter: A.limiter, safety: A.safety, sum: A.sum, zlim: A.zlim, finalClip: A.finalClip, padVol: A.padVol, padBus: A.padBus, analyser: A.masterAnalyser, recDest: A.recDest, destination: A.ctx ? A.ctx.destination : null }),
  setLpMode: (m) => setLpMode(m),
  get lpMode() { return LP_MODE; },
  loops: () => LOOPS.map(p => ({ id: p.id, label: p.label, bars: p.bars, dur: A.pads.get(p.id) ? A.pads.get(p.id).duration : 0 })),
  pads: () => PADS.map(p => { const b = A.pads.get(p.id); return { id: p.id, label: p.label, sub: p.sub, dur: b ? b.duration : 0, trim: p.trim, offset: p.offset || 0, leadMs: b ? _padLeadMs(b) : null, channels: b ? b.numberOfChannels : 0, sr: b ? b.sampleRate : 0 }; }),
  latency: () => ({ ctxState: A.ctx ? A.ctx.state : 'none', sampleRate: A.ctx ? A.ctx.sampleRate : 0, baseLatencyMs: A.ctx ? +(A.ctx.baseLatency * 1000).toFixed(2) : null, outputLatencyMs: A.ctx ? +(A.ctx.outputLatency * 1000).toFixed(2) : null, padPath: 'padBuffer→padVoiceGain(캐시)→padBus→sum→zlim(AudioWorklet 0.0ms 리미터)→finalClip(WaveShaper oversample:none 0.0ms)→masterAnalyser→destination (+recDest/PCM tap)', limiterInPadPath: false, padRouteMs: 0, bypassed: ['DynamicsCompressor 룩어헤드 6.0ms', 'WaveShaper 2x 2.9ms'], finalClipOversample: A.finalClip ? A.finalClip.oversample : null, finalLimiter: A.zlim ? 'AudioWorklet draka-zlim (0.0ms)' : 'fallback: finalClip WaveShaper만', finalLimiterParams: ZLIM_PARAMS, padBusGain: A.padBus ? +A.padBus.gain.value.toFixed(4) : null, padOffsets: Object.fromEntries(PADS.map(p => [p.id, p.offset || 0])) }),
  get state() {
    const snap = (d) => ({
      playing: d.playing, scratching: d.scratching, sourceActive: !!d.source, pos: d.posNow(), dur: d.duration, bpm: d.bpm, effBpm: d.effBpm, pitch: d.pitch, bend: d.bend, bendTarget: d.bendTarget,
      track: d.track ? d.track.title : null, trackId: d.track ? d.track.id : null, genre: d.track ? d.track.genre : null,
      hasBuffer: !!d.buffer, peaks: d.wavePeaks ? d.wavePeaks.length : 0, loopBeats: d.loopBeats, loopStart: d.loopStart, loopEnd: d.loopEnd,
      cuePoint: d.cuePoint, meter: d.meterLevel, synced: d.synced,
      volGain: d.n.vol.gain.value, xfGain: d.n.xf.gain.value,
      scrBusGain: d.n.scrBus.gain.value, revReady: !!d.revBuffer,
      scratch: d.scratch ? { vel: d.scratch.vel, target: d.scratch.target, dir: d.scratch.dir, flips: d.scratch.flips, starts: d.scratch.starts, maxVel: d.scratch.maxVel } : null,
      settle: d.settle ? { rate0: d.settle.rate0, tau: d.settle.tau, t: A.ctx ? (A.ctx.currentTime - d.settle.t0) : 0 } : null,
      playRate: d.playRate,
      eq: { low: d.n.low.gain.value, mid: d.n.mid.gain.value, high: d.n.high.gain.value, hp: d.n.hp.frequency.value, lp: d.n.lp.frequency.value, filter: d.eq.filter },
    });
    return {
      ctxState: A.ctx ? A.ctx.state : 'none',
      a: snap(decks.A), b: snap(decks.B),
      xf: state.xf, volA: state.volA, volB: state.volB, padVol: state.padVol, masterVol: state.masterVol,
      masterMeter: masterLevel,
      lp: { bpm: LP.bpm, sync: LP.sync, clockOn: LP.clockOn, loops: Array.from(LP.loops.keys()), patEvents: LP.pat.events.length, patPlaying: LP.pat.playing, patRecording: LP.pat.recording, patPlays: LP.pat.plays, hits: LP.hits, mode: LP_MODE,
        loopInfo: Array.from(LP.loops.entries()).map(([id, l]) => ({ id, rel: Math.max(0, l.startTime - LP.start), barDur: lpBarDur(), stepDur: lpStepDur(), rate: l.source.playbackRate.value })) },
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
