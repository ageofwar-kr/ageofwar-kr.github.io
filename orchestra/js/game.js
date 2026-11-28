/* ===== 그랜드 오케스트라 — game.js =====
   상태·성장·지휘 판정·공연 루프·저장·UI */
import { PARTS, PART_BY_ID, PIECES, PIECE_BY_ID, HALLS, ROLE_LABEL } from './data.js';
import { OrchestraAudio, Sequencer } from './audio.js';
import { Stage } from './scene.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'grandOrchestra.v1.0';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (n) => Math.round(n).toLocaleString('ko-KR');

/* ── 상태 ── */
function defaultState() {
  const parts = {};
  PARTS.forEach(p => { if (p.start) parts[p.id] = { members: p.start, on: true, boost: 1, solo: false }; });
  return {
    v: 1, gold: 220, fame: 0, hall: 0, parts,
    pieces: ['fate'], piece: 'fate', bpm: {}, dyn: 58, best: {}, shows: 0, tutorial: false,
  };
}
function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return base;
    const merged = { ...base, ...s };
    merged.parts = { ...base.parts, ...(s.parts || {}) };
    // 잠금 상태 보정
    Object.keys(merged.parts).forEach(id => {
      const p = merged.parts[id]; if (!p || !PART_BY_ID[id]) { delete merged.parts[id]; return; }
      p.members = clamp(parseInt(p.members, 10) || 1, 1, PART_BY_ID[id].max);
      p.boost = clamp(parseInt(p.boost, 10) || 1, 1, 3);
      p.on = p.on !== false; p.solo = !!p.solo;
    });
    merged.pieces = Array.isArray(merged.pieces) && merged.pieces.length ? merged.pieces.filter(id => PIECE_BY_ID[id]) : ['fate'];
    if (!merged.pieces.includes('fate')) merged.pieces.unshift('fate');
    if (!merged.pieces.includes(merged.piece)) merged.piece = merged.pieces[0];
    merged.gold = Math.max(0, Math.round(+merged.gold || 0));
    merged.fame = Math.max(0, Math.round(+merged.fame || 0));
    merged.hall = clamp(parseInt(merged.hall, 10) || 0, 0, HALLS.length - 1);
    merged.shows = Math.max(0, parseInt(merged.shows, 10) || 0);
    merged.best = merged.best && typeof merged.best === 'object' ? merged.best : {};
    return merged;
  } catch (e) { return base; }
}
let state = loadState();
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { }
  }, 250);
}

/* ── 오디오 / 무대 ── */
const audio = new OrchestraAudio();
let stage = null;
try {
  stage = new Stage($('stage'));
  stage.init();
  window.addEventListener('resize', () => stage.resize());
  if (window.ResizeObserver) new ResizeObserver(() => stage.resize()).observe($('stageWrap'));
} catch (e) {
  console.warn('3D init failed', e);
  stage = null;
  const w = $('stageWrap');
  const note = document.createElement('div');
  note.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;color:#c9b98c;font-size:13px;line-height:1.7';
  note.innerHTML = '이 브라우저에서는 3D 무대를 표시할 수 없습니다.<br>사운드와 게임 진행은 그대로 즐길 수 있어요.';
  w.appendChild(note);
}

/* ── 시퀀서 ── */
const visQ = [], beatQ = [];
const seq = new Sequencer(audio, {
  onNote: (e) => { if (visQ.length < 200) visQ.push(e); },
  onBeat: (e) => { if (beatQ.length < 40) beatQ.push(e); },
});

function liveParts() {
  return PARTS.filter(p => state.parts[p.id]).map(p => {
    const s = state.parts[p.id];
    return { id: p.id, on: s.on, unlocked: true, members: s.members, boost: s.boost, solo: s.solo };
  });
}
function stageParts() {
  return PARTS.map(p => {
    const s = state.parts[p.id];
    return { id: p.id, unlocked: !!s, members: s ? s.members : 0, on: s ? s.on : false, boost: s ? s.boost : 1, solo: s ? s.solo : false };
  });
}
function syncStage() { if (stage) stage.syncParts(stageParts()); }
function soloActive() { return liveParts().some(p => p.solo); }
function gainOf(p) {
  if (soloActive() && !p.solo) return 0;
  const b = p.boost >= 3 ? 1.7 : p.boost === 2 ? 1.32 : 1;
  return (0.42 + p.members * 0.085) * b;
}

/* ── 박자 시계 ── */
const beat = { last: 0, interval: 0.6, count: 0, bar: 0, beats: 4, idle: 0, nextIdle: 0, flash: 0 };
function nowT() { return audio.ctx ? audio.ctx.currentTime : performance.now() / 1000; }
function currentPiece() { return PIECE_BY_ID[state.piece] || PIECES[0]; }
function currentBpm() { return state.bpm[state.piece] || currentPiece().bpm; }

/* ── 지휘 판정 ── */
const perf = { active: false, mode: 'show', start: 0, duration: 45, strikes: 0, score: 0, perfect: 0, good: 0, heatSum: 0, heatN: 0, bars: 0, lastBar: -1, practiceGold: 0 };
let heat = 12;

function judgeStrike(t) {
  const interval = beat.interval || 0.6;
  let phase = (t - beat.last) % interval;
  if (phase < 0) phase += interval;
  const signed = phase <= interval / 2 ? phase : phase - interval;
  const d = Math.abs(signed);
  let verdict = 'miss', gain = 0;
  if (d <= interval * 0.16) { verdict = 'perfect'; gain = 6.5; }
  else if (d <= interval * 0.3) { verdict = 'perfect'; gain = 5.0; }
  else if (d <= interval * 0.45) { verdict = 'good'; gain = 2.6; }
  else { verdict = 'miss'; gain = 0.4; }
  heat = clamp(heat + gain, 0, 100);
  if (perf.active) {
    perf.strikes++;
    perf.score += verdict === 'perfect' ? 1 : verdict === 'good' ? 0.55 : 0.08;
    if (verdict === 'perfect') perf.perfect++;
    else if (verdict === 'good') perf.good++;
  }
  showJudge(verdict, signed, d);
  if (verdict === 'perfect' && audio.ctx) audio.ding('great');
  else if (verdict === 'good' && audio.ctx) audio.ding('ok');
  return verdict;
}

let judgeTimer = null;
function showJudge(verdict, signed, d) {
  const el = $('batonJudge');
  let text = '', cls = verdict;
  if (verdict === 'perfect') text = Math.abs(signed) < 0.05 ? '완벽!' : '정확!';
  else if (verdict === 'good') text = signed > 0 ? '좋아요' : '괜찮아요';
  else text = signed > 0 ? '조금 늦어요' : '조금 빨라요';
  el.textContent = text;
  el.className = 'baton-judge ' + cls;
  clearTimeout(judgeTimer);
  judgeTimer = setTimeout(() => { el.className = 'baton-judge'; }, 620);
}

/* ── 지휘봉 패드 ── */
(function baton() {
  const wrap = $('batonWrap'), cv = $('batonCanvas'), ctx = cv.getContext('2d');
  let active = false, startY = 0, lastY = 0, anchorY = 0, fired = false, downT = 0, lastFire = 0;
  const trail = [];
  let W = 1, H = 1, dpr = 1;
  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = wrap.clientWidth; H = wrap.clientHeight;
    cv.width = Math.max(1, W * dpr); cv.height = Math.max(1, H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(size).observe(wrap);
  setTimeout(size, 60); size();

  function fire() {
    fired = true;
    const t = nowT();
    ensureAudio();
    judgeStrike(t);
  }
  wrap.addEventListener('pointerdown', (e) => {
    active = true; fired = false; startY = lastY = anchorY = e.clientY; downT = performance.now();
    trail.length = 0; trail.push({ y: e.clientY, t: performance.now() });
    try { wrap.setPointerCapture && wrap.setPointerCapture(e.pointerId); } catch (err) { }
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!active) return;
    trail.push({ y: e.clientY, t: performance.now() });
    if (trail.length > 16) trail.shift();
    // 아래로 30px 이상 그으면 한 박 지휘 (이후 기준점을 옮겨 연속 스트로크도 인식)
    if (e.clientY - anchorY > 30 && performance.now() - lastFire > 120) {
      fire(); anchorY = e.clientY; lastFire = performance.now();
    }
    lastY = e.clientY;
  });
  wrap.addEventListener('pointerup', () => {
    if (active && !fired && performance.now() - downT < 300) fire();
    active = false; fired = false;
  });
  wrap.addEventListener('pointercancel', () => { active = false; fired = false; });

  function draw() {
    requestAnimationFrame(draw);
    const t = performance.now() / 1000;
    ctx.clearRect(0, 0, W, H);
    // 박자 펄스
    const ph = clamp(beat.flash, 0, 1);
    if (ph > 0) {
      const r = 18 + (1 - ph) * 46;
      const g = ctx.createRadialGradient(W / 2, H * 0.62, 0, W / 2, H * 0.62, r);
      g.addColorStop(0, `rgba(255,220,150,${0.28 * ph})`);
      g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // 지휘 궤적 안내(8자)
    ctx.strokeStyle = 'rgba(217,178,95,0.10)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = i / 64 * Math.PI * 2;
      const x = W / 2 + Math.sin(a) * Math.min(52, W * 0.16);
      const y = H / 2 + Math.sin(a * 2) * H * 0.30;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // 박자 눈금
    for (let k = 0; k < 4; k++) {
      const y = 14 + (H - 26) * k / 3;
      ctx.strokeStyle = k === 0 ? 'rgba(217,178,95,0.28)' : 'rgba(217,178,95,0.10)';
      ctx.beginPath(); ctx.moveTo(W / 2 - 26, y); ctx.lineTo(W / 2 + 26, y); ctx.stroke();
    }
    // 궤적
    if (trail.length > 1) {
      ctx.beginPath();
      trail.forEach((p, i) => { const x = W / 2 + Math.sin(i * 0.7 + t) * 12; if (i === 0) ctx.moveTo(x, p.y); else ctx.lineTo(x, p.y); });
      ctx.strokeStyle = 'rgba(255,225,160,0.85)';
      ctx.lineWidth = 2.2; ctx.shadowColor = 'rgba(255,210,120,0.9)'; ctx.shadowBlur = 12;
      ctx.stroke(); ctx.shadowBlur = 0;
    }
    // 지휘봉 머리
    const y = active ? lastY : H * 0.5 + Math.sin(t * 1.6) * H * 0.16;
    ctx.beginPath();
    ctx.arc(W / 2, y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9b6'; ctx.shadowColor = 'rgba(255,215,140,1)'; ctx.shadowBlur = 16; ctx.fill(); ctx.shadowBlur = 0;
  }
  draw();
})();

/* ── 오디오 보장 ── */
let audioStarting = null;
function ensureAudio() {
  if (audio.ctx && audio.ctx.state === 'running') return Promise.resolve(audio.ctx);
  if (!audioStarting) {
    audioStarting = audio.ensure().then(() => {
      audio.setDynamics(state.dyn / 100);
      audioStarting = null;
      return audio.ctx;
    }).catch(e => { audioStarting = null; throw e; });
  }
  return audioStarting;
}

/* ── 액션 ── */
function toast(msg, ms = 2200) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  $('toast').appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 400); }, ms);
}

function setPart(id, patch) {
  const p = state.parts[id]; if (!p) return;
  Object.assign(p, patch);
  save(); syncStage(); applyPartsToSeq(); renderPlay(); renderMembers(); renderStats();
}
function togglePart(id) { const p = state.parts[id]; if (p) setPart(id, { on: !p.on }); }
function toggleSolo(id) {
  const p = state.parts[id]; if (!p) return;
  const any = soloActive();
  if (!any) { PARTS.forEach(q => { if (state.parts[q.id]) state.parts[q.id].solo = (q.id === id); }); }
  else { p.solo = !p.solo; }
  save(); syncStage(); applyPartsToSeq(); renderPlay();
}
function cycleBoost(id) {
  const p = state.parts[id]; if (!p) return;
  setPart(id, { boost: p.boost >= 3 ? 1 : p.boost + 1 });
  applyPartsToSeq();
}
function applyPartsToSeq() { if (seq.running) seq.setParts(liveParts()); }

function memberCost(def, members) { return Math.round((def.cost ? def.cost * 0.52 : 78) * (0.8 + members * 0.62)); }

function unlockPart(id) {
  const def = PART_BY_ID[id]; if (!def || state.parts[id]) return;
  if (state.gold < def.cost) { toast('골드가 부족합니다.'); return; }
  state.gold -= def.cost;
  state.parts[id] = { members: 1, on: true, boost: 1, solo: false };
  save(); syncStage(); applyPartsToSeq(); renderAll();
  toast(`${def.name} 단원이 무대에 올랐습니다!`);
  if (audio.ctx) audio.ding('ok');
  if (stage) stage.note(id, 0.9);
}
function addMember(id) {
  const def = PART_BY_ID[id], p = state.parts[id];
  if (!def || !p) return;
  if (p.members >= def.max) { toast('이 파트는 최대 인원입니다.'); return; }
  const cost = memberCost(def, p.members);
  if (state.gold < cost) { toast('골드가 부족합니다.'); return; }
  state.gold -= cost; p.members++;
  save(); syncStage(); applyPartsToSeq(); renderAll();
  toast(`${def.name} +1 단원 (${p.members}/${def.max})`);
}
function selectPiece(id) {
  if (!state.pieces.includes(id)) { return; }
  if (perf.active) { stopPerformance(true); toast('공연을 중단하고 곡을 바꿨습니다.'); }
  state.piece = id;
  if (!state.bpm[id]) state.bpm[id] = PIECE_BY_ID[id].bpm;
  save(); renderAll(); applyPartsToSeq();
}
function unlockPiece(id) {
  const piece = PIECE_BY_ID[id]; if (!piece || state.pieces.includes(id)) return;
  if (state.fame < piece.fameReq) { toast(`명성 ${piece.fameReq} 필요`); return; }
  if (state.gold < piece.cost) { toast('골드가 부족합니다.'); return; }
  state.gold -= piece.cost; state.pieces.push(id);
  save(); renderAll(); toast(`『${piece.title}』 레퍼토리 해금!`);
}
function upgradeHall() {
  const next = HALLS[state.hall + 1];
  if (!next) { toast('이미 최고 등급 콘서트홀입니다.'); return; }
  if (state.fame < next.fameReq) { toast(`명성 ${next.fameReq} 필요`); return; }
  if (state.gold < next.cost) { toast('골드가 부족합니다.'); return; }
  state.gold -= next.cost; state.hall++;
  if (stage) { stage.setHall(state.hall); }
  save(); renderAll();
  toast(`${next.name}으로 이전했습니다!`);
  if (audio.ctx) audio.applause(0.8);
}

/* ── 공연 ── */
async function startPerformance(mode = 'show') {
  if (perf.active) return;
  try { await ensureAudio(); } catch (e) { toast('이 브라우저에서 소리를 낼 수 없습니다.'); return; }
  const parts = liveParts();
  if (!parts.some(p => p.on)) {
    if (state.parts.violin) state.parts.violin.on = true;
    else { toast('먼저 단원을 해금하세요.'); return; }
  }
  const piece = currentPiece();
  if (perf.active) return;
  perf.active = true; perf.mode = mode; perf.start = nowT();
  perf.duration = mode === 'show' ? 45 : 0;
  perf.strikes = 0; perf.score = 0; perf.perfect = 0; perf.good = 0;
  perf.heatSum = 0; perf.heatN = 0; perf.bars = 0; perf.lastBar = -1; perf.practiceGold = 0;
  heat = Math.max(heat, 14);
  beat.last = nowT() + 0.12;
  beat.interval = 60 / currentBpm();
  beat.beats = piece.beats;
  audio.setDynamics(state.dyn / 100);
  seq.start(piece, currentBpm(), liveParts(), gainOf);
  if (stage) stage.setPlaying(true);
  updatePlayBtn();
  $('stageHint').classList.add('hide');
  if (mode === 'show') { /* 공연 모드 */ } else toast('자유 연습 — 마음껏 지휘해 보세요', 2600);
}

function stopPerformance(silent = false) {
  if (!perf.active) return;
  seq.stop();
  if (stage) stage.setPlaying(false);
  const elapsed = nowT() - perf.start;
  const wasShow = perf.mode === 'show';
  const acc = perf.strikes ? clamp(perf.score / perf.strikes, 0, 1) : 0;
  const heatAvg = perf.heatN ? perf.heatSum / perf.heatN : heat;
  perf.active = false;
  updatePlayBtn();
  if (silent) return;
  if (wasShow) finishShow(acc, heatAvg);
  else {
    toast(`연습 종료 · 정확도 ${Math.round(acc * 100)}% · 열기 ${Math.round(heatAvg)}`, 3200);
    if (perf.practiceGold > 0) toast(`연습 보상 +${perf.practiceGold} 골드`, 2600);
    renderAll();
  }
}

function finishShow(acc, heatAvg) {
  const q = acc * 0.72 + (heatAvg / 100) * 0.28;
  const stars = q >= 0.86 ? 5 : q >= 0.7 ? 4 : q >= 0.52 ? 3 : q >= 0.32 ? 2 : 1;
  const hallMult = HALLS[state.hall].mult;
  const starMult = 0.72 + stars * 0.13;
  const gold = Math.max(20, Math.round((42 + acc * 118 + heatAvg * 0.72) * hallMult * starMult));
  const fame = Math.max(1, Math.round(gold * 0.2 + stars * 2.2));
  state.gold += gold; state.fame += fame; state.shows++;
  const piece = currentPiece();
  const prev = state.best[piece.id] || 0;
  if (stars > prev) state.best[piece.id] = stars;
  save();
  if (audio.ctx) audio.applause(stars / 5);
  if (stage) { stage.applaud(); stage.setHeat(1); for (let i = 0; i < 6; i++) stage.beat(1); }
  renderAll();
  const starsHtml = [1, 2, 3, 4, 5].map(i => `<i data-s="${i}">★</i>`).join('');
  showModal(`
    <div style="text-align:center">
      <div style="font-size:10px;letter-spacing:.22em;color:var(--gold)">공연 종료 · ${HALLS[state.hall].name}</div>
      <h2 class="serif" style="margin-top:6px">${piece.title}</h2>
      <div class="result-stars">${starsHtml}</div>
      <div class="lead" style="margin-bottom:0">관객 기립 박수 · 정확도 ${Math.round(acc * 100)}% · 평균 열기 ${Math.round(heatAvg)}</div>
    </div>
    <div class="rew">
      <div><b>+${fmt(gold)}</b><span>골드</span></div>
      <div><b>+${fmt(fame)}</b><span>명성</span></div>
    </div>
    <button class="btn gold wide" data-act="close">감사합니다, 앙코르!</button>
  `);
  document.querySelectorAll('.result-stars i').forEach((el, i) => {
    setTimeout(() => { if (i < stars) el.classList.add('on'); }, 160 + i * 170);
  });
}

function updatePlayBtn() {
  const b = $('playBtn');
  if (perf.active) { b.textContent = perf.mode === 'show' ? '■ 공연 중지' : '■ 연습 종료'; b.classList.add('stop'); }
  else { b.textContent = perf.mode === 'show' ? '▶ 공연 시작' : '▶ 연습 시작'; b.classList.remove('stop'); }
}

/* ── 모달 ── */
function showModal(html) {
  $('sheet').innerHTML = html;
  $('modal').classList.add('show');
}
function closeModal() { $('modal').classList.remove('show'); }
$('modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

function helpModal() {
  showModal(`
    <h2 class="serif">지휘 안내</h2>
    <div class="lead">웅장한 3D 콘서트홀에서 단원을 모으고, 지휘봉으로 오케스트라를 이끄세요.</div>
    <ul>
      <li><b>지휘봉</b> — 아래 지휘대를 박자에 맞춰 아래로 그으면 판정이 뜹니다. 정확할수록 <b>열기</b>가 올라 관객 호응과 보상이 커집니다.</li>
      <li><b>템포·다이내믹</b> — BPM과 p~ff 셈여림을 실시간으로 바꿀 수 있습니다.</li>
      <li><b>파트</b> — 악기별 ON/OFF·솔로·강화(1~3단계)로 합주를 조합합니다.</li>
      <li><b>병맛 스페셜</b> — 고무 닭, 냄비 뚜껑 심벌즈, 삑사리 리코더, 혼신의 트라이앵글, 선풍기 콰이어까지. 진지한 클래식에 섞어보세요.</li>
      <li><b>성장</b> — 공연 보상(골드·명성)으로 단원 해금, 인원 증원, 레퍼토리, 콘서트홀 등급을 올립니다. 진행은 자동 저장됩니다.</li>
      <li><b>카메라</b> — 무대를 드래그해 회전, 휠·핀치로 확대. 상단의 객석/지휘자/조감 버튼으로 시점 전환.</li>
    </ul>
    <div style="display:flex;gap:8px">
      <button class="btn gold" style="flex:1" data-act="close">지휘 시작</button>
      <button class="btn ghost" data-act="reset">진행 초기화</button>
    </div>
  `);
}

/* ── 렌더 ── */
function renderStats() {
  $('goldVal').textContent = fmt(state.gold);
  $('fameVal').textContent = fmt(state.fame);
  $('hallVal').textContent = HALLS[state.hall].name;
  const p = currentPiece();
  $('npMood').textContent = p.mood;
  $('npTitle').textContent = p.title;
  $('npSub').textContent = p.sub;
  const bpm = currentBpm();
  $('bpmVal').textContent = bpm;
  $('bpmRange').value = bpm;
  $('dynRange').value = state.dyn;
  $('dynVal').textContent = dynLabel(state.dyn);
}
function dynLabel(v) {
  if (v < 22) return 'pp'; if (v < 40) return 'p'; if (v < 58) return 'mp';
  if (v < 74) return 'mf'; if (v < 90) return 'f'; return 'ff';
}

function partRow(p) {
  const s = state.parts[p.id];
  const dots = Array.from({ length: p.max }, (_, i) => `<i class="${i < s.members ? 'f' : ''}"></i>`).join('');
  const boostTxt = s.boost === 3 ? '최강' : s.boost === 2 ? '강화' : '보통';
  return `<div class="part-row ${s.on ? '' : 'off'} ${s.solo ? 'solo' : ''}">
    <div class="part-emoji">${p.emoji}</div>
    <div class="part-main">
      <div class="part-name">${p.name}${p.goofy ? '<span class="tag">B급</span>' : ''}</div>
      <div class="part-sub"><span class="dots">${dots}</span><span>${ROLE_LABEL[p.role] || ''}</span></div>
    </div>
    <div class="part-ctl">
      <button class="mini ${s.on ? 'on' : ''}" data-act="toggle" data-part="${p.id}" title="켜기/끄기">${s.on ? 'ON' : 'OFF'}</button>
      <button class="mini solo ${s.solo ? 'on' : ''}" data-act="solo" data-part="${p.id}" title="솔로">S</button>
      <button class="mini boost boost-${s.boost}" data-act="boost" data-part="${p.id}" title="강화">${boostTxt}</button>
    </div>
  </div>`;
}

function renderPlay() {
  const classic = PARTS.filter(p => !p.goofy && state.parts[p.id]);
  const goofy = PARTS.filter(p => p.goofy && state.parts[p.id]);
  const locked = PARTS.filter(p => !state.parts[p.id]);
  let html = '';
  html += `<div class="sec-title"><b>파트</b> ${classic.length + goofy.length}개 편성</div>`;
  html += classic.map(partRow).join('');
  if (goofy.length) {
    html += `<div class="sec-title" style="margin-top:14px"><b style="color:#f0a79f">병맛 스페셜</b> 진지한 턱시도</div>`;
    html += goofy.map(partRow).join('');
  }
  if (locked.length) {
    html += `<div class="sec-title" style="margin-top:14px"><b>대기 중인 단원</b> ${locked.length}명</div>`;
    html += `<div class="card"><div class="ce">＋</div><div class="cm"><div class="ct">단원 더 모으기</div>
      <div class="cd">단원 탭에서 새 악기를 해금하고 무대를 채우세요.</div></div>
      <button class="btn" data-act="tab" data-tab="members">단원</button></div>`;
  }
  html += `<div class="sec-title" style="margin-top:14px"><b>지휘 팁</b></div>
    <div class="card"><div class="ce">🎼</div><div class="cm"><div class="ct">박자에 맞춰 지휘하세요</div>
    <div class="cd">지휘대를 아래로 그을 때마다 판정이 뜹니다. 열기가 높을수록 관객 박수와 보상이 커집니다.</div></div></div>`;
  $('tab-play').innerHTML = html;
}

function renderMembers() {
  const cards = PARTS.map(p => {
    const s = state.parts[p.id];
    if (!s) {
      const can = state.gold >= p.cost;
      return `<div class="card locked">
        <div class="ce">${p.emoji}</div>
        <div class="cm"><div class="ct">${p.name}${p.goofy ? '<span class="tag">B급</span>' : ''}</div>
          <div class="cd">${p.desc}</div></div>
        <div style="text-align:right">
          <div class="price">◈ ${fmt(p.cost)}</div>
          <button class="btn" style="margin-top:6px" data-act="unlock" data-part="${p.id}" ${can ? '' : 'disabled'}>해금</button>
        </div>
      </div>`;
    }
    const full = s.members >= p.max;
    const cost = memberCost(p, s.members);
    return `<div class="card">
      <div class="ce">${p.emoji}</div>
      <div class="cm"><div class="ct">${p.name}${p.goofy ? '<span class="tag">B급</span>' : ''}</div>
        <div class="cd">${p.desc}</div></div>
      <div style="text-align:right">
        <div class="price">${s.members}/${p.max}명</div>
        <button class="btn" style="margin-top:6px" data-act="addmember" data-part="${p.id}" ${full || state.gold < cost ? 'disabled' : ''}>
          ${full ? '최대' : '+1 · ◈' + fmt(cost)}
        </button>
      </div>
    </div>`;
  }).join('');
  $('tab-members').innerHTML = `
    <div class="sec-title"><b>단원 해금 · 증원</b></div>
    <div class="lead" style="font-size:11px;color:var(--muted);margin:-2px 0 10px;line-height:1.6">
      인원이 늘수록 소리가 풍성해지고 무대의 단원이 늘어납니다. 병맛 단원도 똑같이 연미복을 입고 스포트라이트를 받습니다.</div>
    ${cards}`;
}

function renderRepo() {
  const html = PIECES.map(p => {
    const owned = state.pieces.includes(p.id);
    const on = state.piece === p.id;
    const best = state.best[p.id] || 0;
    if (owned) {
      return `<button class="piece ${on ? 'on' : ''}" data-act="piece" data-piece="${p.id}">
        <div class="pt"><span>${p.title}</span><span class="stars">${'★'.repeat(best)}${'☆'.repeat(5 - best)}</span></div>
        <div class="ps">${p.sub} · ${p.key} · ${p.bpm} BPM${on ? ' · <b style="color:var(--gold-2)">연주 중</b>' : ''}</div>
      </button>`;
    }
    const okFame = state.fame >= p.fameReq, okGold = state.gold >= p.cost;
    return `<div class="piece">
      <div class="pt"><span style="color:var(--muted)">${p.title}</span><span class="price">◈ ${fmt(p.cost)}</span></div>
      <div class="ps">${p.sub} · ${p.key}</div>
      <div class="locks">${okFame ? '' : `명성 ${p.fameReq} 필요 · `}${okGold ? '' : '골드 부족'}</div>
      <div style="margin-top:8px"><button class="btn" data-act="unlockpiece" data-piece="${p.id}" ${okFame && okGold ? '' : 'disabled'}>레퍼토리 해금</button></div>
    </div>`;
  }).join('');
  $('tab-repo').innerHTML = `<div class="sec-title"><b>레퍼토리</b> ${state.pieces.length}/${PIECES.length}곡</div>${html}
    <div class="lead" style="font-size:11px;color:var(--muted);margin-top:8px;line-height:1.6">곡마다 조성·박자·템포가 다릅니다. 병맛 단원을 켜면 같은 곡도 전혀 다른 공연이 됩니다.</div>`;
}

function renderHall() {
  const h = HALLS[state.hall], next = HALLS[state.hall + 1];
  const rows = HALLS.map((x, i) => `<div class="card" style="${i === state.hall ? 'border-color:rgba(242,215,149,.6);background:rgba(217,178,95,.1)' : i > state.hall ? 'opacity:.5' : ''}">
      <div class="ce">${i === state.hall ? '🏛' : i > state.hall ? '🔒' : '✓'}</div>
      <div class="cm"><div class="ct">${x.name}</div><div class="cd">${x.sub} · 관객 ${fmt(x.cap)}석 · 보상 ×${x.mult.toFixed(2)}</div></div>
    </div>`).join('');
  let up = '';
  if (next) {
    const ok = state.fame >= next.fameReq && state.gold >= next.cost;
    up = `<button class="btn gold wide" data-act="hallup" ${ok ? '' : 'disabled'} style="margin-top:6px">
      ${next.name}으로 이전 · ◈${fmt(next.cost)} / ★${next.fameReq}</button>
      ${ok ? '' : `<div class="lead" style="text-align:center;font-size:10.5px;margin:6px 0 0">${state.fame < next.fameReq ? `명성 ${next.fameReq - state.fame} 부족` : `골드 ${fmt(next.cost - state.gold)} 부족`}</div>`}`;
  } else {
    up = `<div class="lead" style="text-align:center;font-size:11px">최고 등급 콘서트홀입니다. 보상 ×${h.mult.toFixed(2)}</div>`;
  }
  $('tab-hall').innerHTML = `<div class="sec-title"><b>콘서트홀</b> ${h.name}</div>
    <div class="card" style="flex-direction:column;align-items:flex-start;gap:4px">
      <div class="ct" style="font-size:14px">${h.name}</div>
      <div class="cd">관객 정원 ${fmt(h.cap)}석 · 공연 보상 ×${h.mult.toFixed(2)} · 지금까지 공연 ${state.shows}회</div>
    </div>
    ${up}
    <div class="sec-title" style="margin-top:16px"><b>등급</b></div>${rows}`;
}

function renderAll() { renderStats(); renderPlay(); renderMembers(); renderRepo(); renderHall(); syncStage(); }

/* ── 이벤트 ── */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const id = el.dataset.part, pid = el.dataset.piece;
  switch (act) {
    case 'toggle': ensureAudio(); togglePart(id); break;
    case 'solo': ensureAudio(); toggleSolo(id); break;
    case 'boost': ensureAudio(); cycleBoost(id); break;
    case 'unlock': ensureAudio(); unlockPart(id); break;
    case 'addmember': addMember(id); break;
    case 'piece': ensureAudio(); selectPiece(pid); break;
    case 'unlockpiece': unlockPiece(pid); break;
    case 'hallup': upgradeHall(); break;
    case 'tab': switchTab(el.dataset.tab); break;
    case 'close': closeModal(); break;
    case 'reset':
      if (confirm('진행 상황을 모두 지우고 처음부터 시작할까요?')) {
        localStorage.removeItem(SAVE_KEY); state = defaultState(); closeModal(); renderAll(); toast('새로운 시즌을 시작합니다.');
      }
      break;
  }
});

document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
function switchTab(tab) {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  ['play', 'members', 'repo', 'hall'].forEach(t => $('tab-' + t).classList.toggle('hidden', t !== tab));
}

document.querySelectorAll('.views button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.views button').forEach(x => x.classList.toggle('on', x === b));
  if (stage) stage.setView(b.dataset.view);
}));

$('helpBtn').addEventListener('click', helpModal);

$('playBtn').addEventListener('click', () => {
  if (perf.active) stopPerformance();
  else startPerformance(perf.mode);
});

document.querySelectorAll('.mode-row button').forEach(b => b.addEventListener('click', () => {
  if (perf.active) return;
  perf.mode = b.dataset.mode;
  document.querySelectorAll('.mode-row button').forEach(x => x.classList.toggle('on', x === b));
  updatePlayBtn();
}));

$('bpmRange').addEventListener('input', (e) => {
  const v = clamp(parseInt(e.target.value, 10) || 96, 50, 180);
  state.bpm[state.piece] = v; $('bpmVal').textContent = v; seq.setBpm(v); save();
});
$('bpmUp').addEventListener('click', () => {
  const v = clamp(currentBpm() + 4, 50, 180);
  state.bpm[state.piece] = v; $('bpmRange').value = v; $('bpmVal').textContent = v; seq.setBpm(v); save();
});
$('bpmDown').addEventListener('click', () => {
  const v = clamp(currentBpm() - 4, 50, 180);
  state.bpm[state.piece] = v; $('bpmRange').value = v; $('bpmVal').textContent = v; seq.setBpm(v); save();
});
$('dynRange').addEventListener('input', (e) => {
  const v = clamp(parseInt(e.target.value, 10) || 0, 0, 100);
  state.dyn = v; $('dynVal').textContent = dynLabel(v);
  if (audio.ctx) audio.setDynamics(v / 100);
  save();
});

document.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('pointerdown', () => ensureAudio()));

/* ── 메인 루프 ── */
function uiTick() {
  requestAnimationFrame(uiTick);
  const t = nowT();
  // 예약된 시각이 지난 음표/박자 처리
  while (visQ.length && visQ[0].time <= t) {
    const e = visQ.shift();
    if (stage) stage.note(e.partId, clamp(e.vel, 0.2, 1.2));
  }
  while (beatQ.length && beatQ[0].time <= t) {
    const e = beatQ.shift();
    beat.last = e.time;
    beat.interval = seq.stepDur * 2;
    beat.count++;
    beat.beats = e.beats;
    beat.flash = 1;
    if (!perf.active) {
      perf.lastBar = e.bar;
    }
    if (e.bar !== perf.lastBar) {
      perf.lastBar = e.bar;
      if (perf.active && perf.mode === 'practice') {
        perf.bars++;
        if (perf.bars % 8 === 0) {
          perf.practiceGold += 6; state.gold += 6; save();
          toast('연습 보상 +6 골드', 1400);
        }
      }
    }
    if (stage) stage.beat(1);
    updateBeatLamp(e.beat);
  }
  // 연주 중이 아닐 때: 메트로놈
  if (!perf.active) {
    const interval = 60 / currentBpm();
    if (!beat.nextIdle) beat.nextIdle = t + interval;
    if (t >= beat.nextIdle) {
      beat.last = beat.nextIdle;
      beat.interval = interval;
      beat.nextIdle += interval;
      beat.count++;
      beat.flash = 1;
      if (stage) stage.beat(0.6);
      updateBeatLamp(beat.count % currentPiece().beats);
    }
  }
  beat.flash = Math.max(0, beat.flash - 0.06);

  // 열기
  const activeCount = liveParts().filter(p => p.on).length;
  let target = 6 + activeCount * 3.2;
  if (perf.active) {
    heat = clamp(heat + (target * 0.16 - 3.4) * (1 / 60), 0, 100);
    perf.heatSum += heat; perf.heatN++;
  } else {
    heat = clamp(heat + (target * 0.12 - 2.2) * (1 / 60), 0, 100);
  }
  $('heatFill').style.width = heat.toFixed(1) + '%';
  if (stage) stage.setHeat(heat / 100);

  // 공연 타이머
  if (perf.active) {
    const el = nowT() - perf.start;
    if (perf.mode === 'show') {
      const p = clamp(el / perf.duration, 0, 1);
      $('timerFill').style.width = (p * 100).toFixed(1) + '%';
      if (el >= perf.duration) stopPerformance();
    } else {
      $('timerFill').style.width = '100%';
    }
  } else {
    $('timerFill').style.width = '0%';
  }
}
function updateBeatLamp(b) {
  const row = $('beatRow'), n = currentPiece().beats;
  if (row.children.length !== n) {
    row.innerHTML = Array.from({ length: n }, () => '<i></i>').join('');
  }
  Array.from(row.children).forEach((el, i) => el.classList.toggle('on', i === ((b % n) + n) % n));
}

/* ── 시작 ── */
state.bpm[state.piece] = state.bpm[state.piece] || currentPiece().bpm;
renderAll();
updatePlayBtn();
updateBeatLamp(0);
uiTick();
save();

/* 테스트/디버그 훅 */
window.__orchestra = {
  get state() { return state; }, audio, seq, perf, stage,
  startPerformance, stopPerformance, judgeStrike, renderAll,
  addGold(n) { state.gold += n; renderAll(); save(); },
  unlockAll() { PARTS.forEach(p => { if (!state.parts[p.id]) state.parts[p.id] = { members: 1, on: true, boost: 1, solo: false }; }); renderAll(); save(); },
  heatValue() { return heat; },
};
