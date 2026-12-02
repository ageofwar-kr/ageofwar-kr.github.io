/* ===== 뽕짝연주단 v1.3 — game.js =====
   상태·성장·뽕짝 합주 편성·곡별 기본 편성·필수 악기 안내·설정 모달·
   반복/한 곡 연주·국악 감초 연출·무한 연주·즉시 자동저장·UI */
import { PARTS, PART_BY_ID, PIECES, PIECE_BY_ID, HALLS, ROLE_LABEL, FREE_PIECES } from './data.js?v=1.3';
import { OrchestraAudio, Sequencer } from './audio.js?v=1.3';
import { Stage } from './scene.js?v=1.3';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'pponjjakBand.v1.3';
const LEGACY_SAVE_KEYS = ['pponjjakBand.v1.2', 'pponjjakBand.v1.1', 'pponjjakBand.v1.0'];   // v1.0~v1.2 저장을 그대로 이어받는다
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (n) => Math.round(n).toLocaleString('ko-KR');

/* ── 상태 ── */
function defaultState() {
  const parts = {};
  PARTS.forEach(p => { if (p.start) parts[p.id] = { members: p.start, on: true, boost: 1, solo: false }; });
  return {
    v: 1, gold: 260, fame: 0, hall: 0, hallMax: 0, parts,
    pieces: [...FREE_PIECES, 'arirang'], piece: 'mujogeon', bpm: {}, dyn: 62, shows: 0, tutorial: false,
    inf: false, allPieces: false, goldBefore: null, fameBefore: null, piecesBefore: null,
    castAuto: true, casts: {},
    /* v2.3 설정 — 전체 음량·음소거·무대 잔향 */
    vol: 80, mute: false, reverb: 100,
    /* v2.3 재생 방식 — repeat: 한 곡 반복 / next: 한 곡 끝나면 다음 곡 */
    playMode: 'repeat',
  };
}
const pct = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? clamp(n, 0, 100) : d; };
function loadState() {
  const base = defaultState();
  try {
    // v1.1 저장과 호환 (v1.0 저장도 그대로 이어받는다)
    let raw = localStorage.getItem(SAVE_KEY);
    if (!raw) { for (const k of LEGACY_SAVE_KEYS) { raw = localStorage.getItem(k); if (raw) break; } }
    if (!raw) return base;
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return base;
    const merged = { ...base, ...s };
    merged.parts = { ...base.parts, ...(s.parts || {}) };
    Object.keys(merged.parts).forEach(id => {
      const p = merged.parts[id]; if (!p || !PART_BY_ID[id]) { delete merged.parts[id]; return; }
      p.members = clamp(parseInt(p.members, 10) || 1, 1, PART_BY_ID[id].max);
      p.boost = clamp(parseInt(p.boost, 10) || 1, 1, 3);
      p.on = p.on !== false; p.solo = !!p.solo;
    });
    merged.pieces = Array.isArray(merged.pieces) && merged.pieces.length ? merged.pieces.filter(id => PIECE_BY_ID[id]) : ['arirang'];
    if (!merged.pieces.includes('arirang')) merged.pieces.unshift('arirang');
    /* v1.3 — 예전 저장을 그대로 이어받는다. 레퍼토리에서 빠진 곡(사랑은 아무나 하나)은
       자동으로 걸러지고, 그 곡을 고른 상태였으면 첫 곡(무조건)으로 안전하게 넘어간다. */
    if (merged.piece === 'amuna') merged.piece = 'mujogeon';
    merged.pieces = [...new Set([...merged.pieces, ...FREE_PIECES])];
    if (!merged.pieces.includes(merged.piece)) merged.piece = merged.pieces[0];
    merged.gold = Math.max(0, Math.round(+merged.gold || 0));
    merged.fame = Math.max(0, Math.round(+merged.fame || 0));
    merged.hallMax = clamp(parseInt(merged.hallMax, 10) || 0, 0, HALLS.length - 1);
    merged.hall = clamp(parseInt(merged.hall, 10) || 0, 0, merged.hallMax);
    if (merged.hallMax < merged.hall) merged.hallMax = merged.hall;
    merged.shows = Math.max(0, parseInt(merged.shows, 10) || 0);
    merged.inf = !!merged.inf;
    merged.allPieces = !!merged.allPieces;
    merged.castAuto = merged.castAuto !== false;
    merged.vol = pct(merged.vol, 80);
    merged.reverb = pct(merged.reverb, 100);
    merged.mute = merged.mute === true;
    merged.playMode = merged.playMode === 'next' ? 'next' : 'repeat';
    merged.casts = (merged.casts && typeof merged.casts === 'object') ? merged.casts : {};
    Object.keys(merged.casts).forEach(id => {
      if (!PIECE_BY_ID[id] || !Array.isArray(merged.casts[id])) delete merged.casts[id];
    });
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
/* v2.0 — 대기 중인 디바운스 저장을 취소하고 곧바로 기록한다 (100% 즉시 저장) */
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { }
}
/* 창 닫기·새로고침·앱 전환 직전에도 마지막 상태를 남긴다 */
window.addEventListener('pagehide', saveNow);
window.addEventListener('beforeunload', saveNow);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });

/* ── 비밀 모드: 돈 무한 / 곡 전부 잠금해제 ── */
function hasGold(n) { return state.inf || state.gold >= n; }
function payGold(n) { if (!state.inf) state.gold -= n; }
function hasFame(n) { return state.inf || state.fame >= n; }
function setInfinite(on) {
  if (on && !state.inf) { state.goldBefore = state.gold; state.fameBefore = state.fame; }
  state.inf = !!on;
  if (!on && state.goldBefore != null) { state.gold = state.goldBefore; state.fame = state.fameBefore; }
  state.goldBefore = on ? state.goldBefore : null;
  saveNow(); renderAll();
}
function setAllPieces(on) {
  if (on && !state.allPieces) {
    state.piecesBefore = state.pieces.slice();
    state.pieces = PIECES.map(p => p.id);
  } else if (!on && state.allPieces) {
    const back = (state.piecesBefore || ['arirang']).filter(id => PIECE_BY_ID[id]);
    state.pieces = back.length ? back : ['arirang'];
    if (!state.pieces.includes('arirang')) state.pieces.unshift('arirang');
    if (!state.pieces.includes(state.piece)) state.piece = 'arirang';
    state.piecesBefore = null;
  }
  state.allPieces = !!on;
  saveNow(); renderAll(); applyPartsToSeq();
}

/* ── 오디오 / 무대 ── */
const audio = new OrchestraAudio();
/* v2.3 — 저장된 소리 설정을 오디오 엔진에 바로 입힌다 */
function applyAudioPrefs() {
  audio.setVolume(state.mute ? 0 : state.vol / 100);
  audio.setReverb(state.reverb / 100);
}
applyAudioPrefs();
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
  onNote: (e) => { if (visQ.length < 240) visQ.push(e); },
  onBeat: (e) => { if (beatQ.length < 60) beatQ.push(e); },
  onLayer: (e) => applyBoleroLayer(e),
  onPass: (e) => onPassEnd(e),
});

/* ── 볼레로 적층 연출 ─────────────────────────────────────────────
   새 악기가 합류할 때마다 무대의 대기 단원이 깨어나고, 화면에 단계가 뜬다. */
const layerState = { index: -1, count: 0, label: '', progress: 0, pieceId: null };
function applyBoleroLayer(e) {
  if (!e) return;
  layerState.index = e.index; layerState.count = e.count;
  layerState.label = e.label; layerState.progress = e.progress || 0;
  layerState.pieceId = state.piece;
  if (stage) {
    const active = new Set();
    const layers = currentPiece().layers || [];
    for (let i = 0; i <= e.index && i < layers.length; i++) (layers[i].parts || []).forEach(id => active.add(id));
    const dormant = [];
    PARTS.forEach(p => { if (state.parts[p.id] && !active.has(p.id)) dormant.push(p.id); });
    stage.setDormant(dormant);
  }
  renderPlayLayer();
  if (e.index > 0) toast(`🎼 ${e.label} 합류 — ${e.index + 1}/${e.count}겹`, 1900);
}

function liveParts() {
  return PARTS.filter(p => state.parts[p.id]).map(p => {
    const s = state.parts[p.id];
    return { id: p.id, role: p.role, on: s.on, unlocked: true, members: s.members, boost: s.boost, solo: s.solo };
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
  // 단원이 많을수록 합주 음량도 커진다
  return (0.52 + p.members * 0.062) * b;
}
function ensembleNow() {
  const on = liveParts().filter(p => p.on);
  return { count: on.length, members: on.reduce((a, p) => a + p.members, 0) };
}
function applyEnsemble() {
  const e = ensembleNow();
  if (stage) stage.setEnsemble(e.count, e.members);
  audio.setGrand(stage ? stage.grand : clamp((e.count - 3) / 17, 0, 1) * 0.55 + clamp((e.members - 5) / 32, 0, 1) * 0.45);
  return e;
}

/* ── 오디오 보장 / 샘플 준비 ── */
let audioStarting = null;
function ensureAudio() {
  if (audio.ctx && audio.ctx.state === 'running') return Promise.resolve(audio.ctx);
  if (!audioStarting) {
    audioStarting = audio.ensure().then(() => {
      audio.setDynamics(state.dyn / 100);
      applyEnsemble();
      audioStarting = null;
      return audio.ctx;
    }).catch(e => { audioStarting = null; throw e; });
  }
  return audioStarting;
}
let sampleJob = null;
function ensureSamples() {
  const ids = PARTS.filter(p => state.parts[p.id]).map(p => p.id);
  if (!ids.length) return Promise.resolve();
  if (!sampleJob) {
    sampleJob = audio.prepare(ids).catch(() => null).then(() => {
      sampleJob = null;
      window.__samplesReady = audio.sampleStats;
      // 준비하는 동안 새로 해금된 파트가 있으면 그것도 받아 둔다
      // (로딩 중에 해금하면 그 파트만 신스 소리로 남던 문제)
      const now = PARTS.filter(p => state.parts[p.id]).map(p => p.id);
      if (now.some(id => !ids.includes(id))) return ensureSamples();
    });
  }
  return sampleJob;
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
  // 파트 ON/OFF 를 직접 만졌으면 이 곡의 편성을 커스텀으로 기억한다
  if ('on' in patch && state.castAuto) rememberCast();
  saveNow(); syncStage(); applyPartsToSeq(); renderPlay(); renderMembers(); renderStats(); applyEnsemble();
}
function togglePart(id) { const p = state.parts[id]; if (p) setPart(id, { on: !p.on }); }
function toggleSolo(id) {
  const p = state.parts[id]; if (!p) return;
  const any = soloActive();
  if (!any) { PARTS.forEach(q => { if (state.parts[q.id]) state.parts[q.id].solo = (q.id === id); }); }
  else { p.solo = !p.solo; }
  saveNow(); syncStage(); applyPartsToSeq(); renderPlay(); applyEnsemble();
}
function cycleBoost(id) {
  const p = state.parts[id]; if (!p) return;
  setPart(id, { boost: p.boost >= 3 ? 1 : p.boost + 1 });
}
function applyPartsToSeq() { if (seq.running) seq.setParts(liveParts()); stageBeatParams(); }
function stageBeatParams() {
  if (stage) { stage.setBpm(currentBpm()); stage.setDynamics(state.dyn / 100); }
}

/* ── 곡별 기본 편성(v2.2) ─────────────────────────────────────────
   곡을 고르면 그 곡에 실제로 나오는 악기가 기본으로 켜진다.
   사용자가 파트를 직접 만지면 그 곡의 편성은 커스텀으로 기억된다. */
function pieceCast(id) {
  const piece = PIECE_BY_ID[id];
  const saved = state.casts && state.casts[id];
  if (Array.isArray(saved) && saved.length) return saved;
  return (piece && piece.cast) || [];
}
function currentOnIds() {
  return PARTS.filter(p => state.parts[p.id] && state.parts[p.id].on).map(p => p.id);
}
function rememberCast() {
  if (!state.casts) state.casts = {};
  state.casts[state.piece] = currentOnIds();
}
function applyCast(id, silent) {
  const cast = pieceCast(id);
  if (!cast.length) return;
  const set = new Set(cast);
  PARTS.forEach(p => { const s = state.parts[p.id]; if (s) s.on = set.has(p.id); });
  saveNow(); syncStage(); applyPartsToSeq(); renderAll(); applyEnsemble();
  if (!silent) {
    const onNow = PARTS.filter(p => state.parts[p.id] && state.parts[p.id].on).length;
    const locked = cast.filter(cid => !state.parts[cid]).length;
    toast(`『${PIECE_BY_ID[id].title}』 기본 편성 — ${onNow}파트 ON` + (locked ? ` · 미해금 ${locked}파트` : ''), 2400);
  }
}
function setCastAuto(on) {
  state.castAuto = !!on;
  saveNow();
  if (state.castAuto) { delete state.casts[state.piece]; applyCast(state.piece, true); }
  renderAll();
  toast(state.castAuto ? '곡을 고르면 그 곡의 기본 편성이 자동으로 켜집니다.' : '편성을 직접 고정합니다 — 지금 켜 둔 파트를 그대로 유지합니다.', 2400);
}
/* 현재 곡을 원래 기본 편성으로 되돌린다 (설정 모달) */
function restoreCast() {
  if (state.casts) delete state.casts[state.piece];
  applyCast(state.piece, false);
  settingsModal();
}
function memberCost(def, members) { return Math.round((def.cost ? def.cost * 0.52 : 78) * (0.8 + members * 0.62)); }

/* ── 필수 악기(v2.3) ─────────────────────────────────────────────
   곡마다 핵심 음색을 맡는 악기(piece.need)가 있다. 그 악기를 아직 사지 않았으면
   연주를 시작하지 않고 "악기를 먼저 구매하세요" 안내와 구매 목록을 보여 준다.
   · 시작 악기(바이올린·첼로·플루트·팀파니)만 필요한 곡은 처음부터 연주된다.
   · 비밀 설정의 '곡 전부 잠금해제'는 곡만 열고 악기는 열지 않으므로,
     필수 악기 안내는 그대로 동작한다(악기 구매 여부를 시험해 볼 수 있다). */
function pieceNeeds(id) { const p = PIECE_BY_ID[id]; return (p && p.need) || []; }
function missingNeeds(id) {
  return pieceNeeds(id).filter(pid => !state.parts[pid]).map(pid => PART_BY_ID[pid]).filter(Boolean);
}
/* "스네어 드럼 외 4개" 처럼 한 줄로 줄인 이름 */
function needSummary(id) {
  const miss = missingNeeds(id);
  if (!miss.length) return '';
  return miss.length > 1 ? `${miss[0].name} 외 ${miss.length - 1}개` : miss[0].name;
}
/* 단원 탭으로 가서 그 악기 카드를 강조 */
function gotoMember(partId) {
  switchTab('members');
  const el = $('member-' + partId);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1900);
}

/* "이 곡을 연주하려면 먼저 악기를 구매하세요!" — 미보유 필수 악기 목록과 구매 버튼 */
function gateModal(id) {
  const piece = PIECE_BY_ID[id] || currentPiece();
  const miss = missingNeeds(piece.id);
  if (!miss.length) return;
  const rows = miss.map(p => {
    const can = hasGold(p.cost);
    return `<div class="need-row">
      <span class="ne">${p.emoji}</span>
      <div class="nm"><b>${p.name}</b><s>◈ ${fmt(p.cost)}</s></div>
      <button class="btn" data-act="buyneed" data-part="${p.id}" ${can ? '' : 'disabled'}>구매</button>
    </div>`;
  }).join('');
  showModal(`
    <div style="font-size:10px;letter-spacing:.22em;color:var(--gold)">필수 악기</div>
    <h2 class="serif" style="font-size:20px;margin:5px 0 7px;line-height:1.35">이 곡을 연주하려면<br>먼저 악기를 구매하세요!</h2>
    <div class="lead" style="margin-bottom:11px">『${piece.title}』에 꼭 필요한 악기 <b style="color:var(--gold-2)">${miss.length}개</b>가 아직 없습니다.</div>
    ${rows}
    <div style="display:flex;gap:8px;margin-top:14px">
      <button class="btn gold" style="flex:1" data-act="goneed" data-part="${miss[0].id}">단원 탭에서 구매</button>
      <button class="btn ghost" data-act="close">닫기</button>
    </div>`);
}

/* ⚙️ 설정 — 소리 설정 + 곡 기본 편성 */
function settingsModal() {
  const piece = currentPiece();
  showModal(`
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
      <h2 class="serif" style="font-size:20px;margin:0">설정</h2>
      <button class="btn ghost" data-act="close" style="padding:5px 11px;font-size:11px">닫기</button>
    </div>
    <div class="sec-title" style="margin-top:16px"><b>소리</b></div>
    <div class="set-row">
      <div class="set-lbl"><span>전체 음량</span><b id="volVal">${state.mute ? '음소거' : state.vol + '%'}</b></div>
      <input type="range" id="volRange" min="0" max="100" value="${state.vol}" />
    </div>
    <div class="set-row">
      <div class="set-lbl"><span>무대 잔향</span><b id="revVal">${state.reverb}%</b></div>
      <input type="range" id="revRange" min="0" max="100" value="${state.reverb}" />
    </div>
    <div class="card" style="margin-bottom:6px;align-items:center">
      <div class="ce" style="font-size:17px">${state.mute ? '🔇' : '🔊'}</div>
      <div class="cm"><div class="ct">음소거</div><div class="cd">연주·효과음 전체를 끕니다.</div></div>
      <button class="sw ${state.mute ? 'on' : ''}" data-act="mute"><i></i><span>${state.mute ? 'ON' : 'OFF'}</span></button>
    </div>
    <div class="sec-title" style="margin-top:16px"><b>재생</b></div>
    <div class="seg">
      <button class="segbtn ${state.playMode === 'repeat' ? 'on' : ''}" data-act="playmode" data-mode="repeat">반복 연주</button>
      <button class="segbtn ${state.playMode === 'next' ? 'on' : ''}" data-act="playmode" data-mode="next">한 곡 연주</button>
    </div>
    <div class="cd" style="font-size:10.5px;color:var(--muted);margin:0 0 10px;line-height:1.5">
      ${state.playMode === 'repeat' ? '지금 곡을 끝없이 반복합니다.' : '한 곡이 끝나면 다음 곡으로 넘어갑니다.'}</div>
    <div class="sec-title" style="margin-top:16px"><b>편성</b></div>
    <div class="card" style="margin-bottom:8px;align-items:center">
      <div class="ce">🎯</div>
      <div class="cm"><div class="ct">곡 기본 편성</div><div class="cd">곡에 맞는 악기만 자동 선택</div></div>
      <button class="sw ${state.castAuto ? 'on' : ''}" data-act="castauto"><i></i><span>${state.castAuto ? '자동' : '고정'}</span></button>
    </div>
    <button class="btn ghost wide" data-act="castapply">『${piece.title}』 기본 편성으로 되돌리기</button>
  `);
}

function unlockPart(id) {
  const def = PART_BY_ID[id]; if (!def || state.parts[id]) return;
  if (!hasGold(def.cost)) { toast('골드가 부족합니다.'); return; }
  payGold(def.cost);
  const wish = pieceCast(state.piece);
  state.parts[id] = { members: 1, on: wish.length ? wish.includes(id) : true, boost: 1, solo: false };
  saveNow(); syncStage(); applyPartsToSeq(); renderAll(); applyEnsemble();
  ensureSamples();
  toast(`${def.name} 단원이 무대에 올랐습니다!`);
  if (audio.ctx) audio.ding('ok');
  if (stage) stage.note(id, 0.9);
}
function addMember(id) {
  const def = PART_BY_ID[id], p = state.parts[id];
  if (!def || !p) return;
  if (p.members >= def.max) { toast('이 파트는 최대 인원입니다.'); return; }
  const cost = memberCost(def, p.members);
  if (!hasGold(cost)) { toast('골드가 부족합니다.'); return; }
  payGold(cost); p.members++;
  saveNow(); syncStage(); applyPartsToSeq(); renderAll(); applyEnsemble();
  toast(`${def.name} +1 단원 (${p.members}/${def.max})`);
}
function selectPiece(id) {
  if (!state.pieces.includes(id)) return;
  // 곡을 바꾸기 전에 지금 편성을 이전 곡의 커스텀으로 남겨 둔다
  if (state.castAuto && state.piece !== id) rememberCast();
  const changed = state.piece !== id;
  state.piece = id;
  if (!state.bpm[id]) state.bpm[id] = PIECE_BY_ID[id].bpm;
  if (state.castAuto) applyCast(id, true);
  saveNow(); renderAll(); stageBeatParams();
  clearPassTimers();
  const miss = missingNeeds(id);
  if (perf.active && changed) {
    /* 필수 악기가 없으면 연주를 이어 가지 않고 안내를 띄운다 */
    if (miss.length) { haltPerformance(true); gateModal(id); }
    else switchPieceSmoothly(id);
  } else if (changed && miss.length) {
    toast(`『${PIECE_BY_ID[id].title}』 — ${needSummary(id)} 구매가 필요합니다`, 2600);
  }
}
function unlockPiece(id) {
  const piece = PIECE_BY_ID[id]; if (!piece || state.pieces.includes(id)) return;
  if (!hasFame(piece.fameReq)) { toast(`명성 ${piece.fameReq} 필요`); return; }
  if (!hasGold(piece.cost)) { toast('골드가 부족합니다.'); return; }
  payGold(piece.cost); state.pieces.push(id);
  saveNow(); renderAll(); toast(`『${piece.title}』 레퍼토리 해금!`);
}
/* 해금한 홀은 언제든 다시 옮겨 갈 수 있다 */
function applyHallScene() {
  if (!stage) return;
  stage.setHall(state.hall);
  stage.setView(stage._lastView || 'audience', true);
  applyEnsemble();
}
function upgradeHall() {
  const max = state.hallMax || 0;
  const next = HALLS[max + 1];
  if (!next) { toast('이미 최고 등급 무대입니다.'); return; }
  if (!hasFame(next.fameReq)) { toast(`명성 ${next.fameReq} 필요`); return; }
  if (!hasGold(next.cost)) { toast('골드가 부족합니다.'); return; }
  payGold(next.cost);
  state.hallMax = max + 1;
  state.hall = max + 1;
  if (stage) { stage.setHall(state.hall); }
  saveNow(); renderAll(); applyEnsemble();
  toast(`${next.name}(으)로 이전했습니다!`);
  if (audio.ctx) audio.applause(0.8);
}
function moveHall(i) {
  if (i === state.hall) return;
  if (i > (state.hallMax || 0)) { toast('아직 해금하지 않은 공연장입니다.'); return; }
  if (!HALLS[i]) return;
  state.hall = i;
  if (stage) stage.setHall(i);
  saveNow(); renderAll(); applyEnsemble();
  toast(`${HALLS[i].name}(으)로 옮겼습니다.`);
  if (audio.ctx) audio.ding('ok');
}

/* ── 연주 (멈출 때까지 계속) ── */
const perf = { active: false, start: 0, bars: 0, lastBar: -1 };
let fading = false, switching = false;
let switchTimer = 0, switchStartTimer = 0;
function nowT() { return audio.ctx ? audio.ctx.currentTime : performance.now() / 1000; }
function currentPiece() { return PIECE_BY_ID[state.piece] || PIECES[0]; }
function currentBpm() { return state.bpm[state.piece] || currentPiece().bpm; }

/* ── 재생 방식(v2.3) ───────────────────────────────────────────
   반복 연주(기본) = 지금처럼 그 곡을 끝없이 반복.
   한 곡 연주      = 한 바퀴(볼레로는 13겹 적층 1완주)를 끝내면 기존 전환 텀 이후
                    해금·필수 악기 조건이 맞는 다음 곡으로 넘어간다. */
let passTimer = 0, nextStartTimer = 0;
function clearPassTimers() {
  clearTimeout(passTimer); clearTimeout(nextStartTimer);
  passTimer = 0; nextStartTimer = 0;
}
/* 지금 곡 다음으로 연주할 수 있는 곡 — 연주 가능한 곡이 한 곡뿐이면 그 곡 */
function nextPlayablePiece() {
  const ok = PIECES.filter(p => state.pieces.includes(p.id) && !missingNeeds(p.id).length);
  if (!ok.length) return state.piece;
  const i = ok.findIndex(p => p.id === state.piece);
  if (i < 0) return ok[0].id;
  return ok[(i + 1) % ok.length].id;
}
function onPassEnd(e) {
  if (state.playMode !== 'next' || !perf.active || switching) return;
  const delay = Math.max(0, (e.time - (audio.ctx ? audio.ctx.currentTime : 0)) * 1000);
  clearTimeout(passTimer);
  passTimer = setTimeout(playNextPiece, delay + 30);
}
function playNextPiece() {
  if (!perf.active || switching) return;
  switching = true;
  const nextId = nextPlayablePiece();
  if (audio.ctx) audio.fade(0.0001, 0.34);
  passTimer = setTimeout(() => {
    seq.stop();
    visQ.length = 0; beatQ.length = 0;
    perf.active = false; updatePlayBtn();
    if (stage) { stage.setPlaying(false); stage.setDormant(null); }
    layerState.index = -1;
    state.shows++; saveNow(); renderAll();
    if (audio.ctx) audio.applause(0.55);
    if (stage) { stage.applaud(); for (let i = 0; i < 4; i++) stage.beat(1); }
    toast(`『${currentPiece().title}』 한 곡 끝 — 박수`, 2200);
  }, 380);
  // 기존 곡 전환 텀(3.5초)과 같은 호흡으로 다음 곡을 준비한다
  nextStartTimer = setTimeout(async () => {
    nextStartTimer = 0;
    state.piece = nextId;
    if (!state.bpm[nextId]) state.bpm[nextId] = PIECE_BY_ID[nextId].bpm;
    if (state.castAuto) applyCast(nextId, true);
    saveNow(); renderAll(); stageBeatParams();
    switching = false;
    await startPerformance();
    toast(`『${PIECE_BY_ID[nextId].title}』 — 다음 곡을 연주합니다`, 2200);
  }, 380 + 3500);
}

async function startPerformance() {
  if (perf.active) return;
  clearPassTimers();
  /* v2.3 — 필수 악기가 없으면 연주를 막고 구매 안내를 띄운다 */
  if (missingNeeds(state.piece).length) { gateModal(state.piece); return; }
  try { await ensureAudio(); } catch (e) { toast('이 브라우저에서 소리를 낼 수 없습니다.'); return; }
  if (!liveParts().some(p => p.on)) {
    if (state.parts.organ) { state.parts.organ.on = true; renderAll(); }
    else { toast('먼저 단원을 해금하세요.'); return; }
  }
  ensureSamples();
  const piece = currentPiece();
  perf.active = true; perf.start = nowT(); perf.bars = 0; perf.lastBar = -1;
  audio.setDynamics(state.dyn / 100);
  applyEnsemble();
  stageBeatParams();
  layerState.index = -1; layerState.count = 0; layerState.label = ''; layerState.pieceId = piece.id;
  if (stage && !piece.layered) stage.setDormant(null);
  seq.start(piece, currentBpm(), liveParts(), gainOf);
  if (stage) stage.setPlaying(true);
  renderPlayLayer();
  updatePlayBtn();
  $('stageHint').classList.add('hide');
  toast('연주 시작 — 멈출 때까지 계속됩니다', 2400);
}

function stopPerformance(silent = false) {
  clearPassTimers();
  if (!perf.active) return;
  haltPerformance(silent);
}

/* 연주 중지/전환 공통 — 0.35초 페이드아웃 후 스케줄러를 정리한다(뚝 끊김 없음) */
function haltPerformance(silent, after) {
  if (fading) return;
  fading = true;
  perf.active = false;
  if (audio.ctx) audio.fade(0.0001, 0.34);
  setTimeout(() => {
    seq.stop();
    visQ.length = 0; beatQ.length = 0;
    if (stage) { stage.setPlaying(false); stage.setDormant(null); }
    layerState.index = -1;
    renderPlay();
    updatePlayBtn();
    if (nowT() - perf.start > 20) { state.shows++; saveNow(); }
    if (!silent) {
      if (audio.ctx) audio.applause(0.5);
      if (stage) { stage.applaud(); for (let i = 0; i < 4; i++) stage.beat(1); }
      toast(`연주를 멈췄습니다 · ${ensembleNow().members}명 편성`, 2200);
    }
    fading = false;
    if (after) after();
  }, 360);
}

/* 곡 전환 — 페이드아웃 → 짧은 여백 → 새 곡 1마디 첫 박부터 */
function switchPieceSmoothly(id) {
  const piece = PIECE_BY_ID[id];
  if (!piece) return;
  if (!perf.active && !switching) return;
  // 연타 대응 — 이전 전환 타이머를 모두 취소하고 새 곡 기준으로 다시 예약한다
  clearTimeout(switchTimer); clearTimeout(switchStartTimer);
  const wasSwitching = switching;
  if (!switching) {
    switching = true;
    if (audio.ctx) audio.fade(0.0001, 0.32);
    switchTimer = setTimeout(() => {
      seq.stop();
      visQ.length = 0; beatQ.length = 0;
      perf.active = false; updatePlayBtn();
      if (stage) stage.setPlaying(false);
    }, 370);
  }
  // 페이드아웃이 끝나고 3.5초 쉼 — 홀에 여운이 남는 동안 다음 곡을 준비한다
  switchStartTimer = setTimeout(async () => {
    await startPerformance();
    switching = false;
    toast(`『${PIECE_BY_ID[state.piece].title}』 — 1마디부터 다시 연주합니다`, 1800);
  }, (wasSwitching ? 0 : 370) + 3500);
}

function floatGain(gold, fame) {
  const chip = $('goldChip');
  if (!chip) return;
  const el = document.createElement('span');
  el.className = 'gain-pop';
  el.textContent = `+${fmt(gold)}◈` + (fame ? ` +${fame}★` : '');
  chip.appendChild(el);
  setTimeout(() => el.remove(), 1700);
}

function updatePlayBtn() {
  const b = $('playBtn');
  if (perf.active) { b.textContent = '■ 연주 중지'; b.classList.add('stop'); }
  else { b.textContent = '▶ 연주 시작'; b.classList.remove('stop'); }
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
    <h2 class="serif">뽕짝연주단 안내</h2>
    <div class="lead">회전하는 미러볼 아래, 단원을 모아 나만의 뽕짝 쇼를 완성하세요.</div>
    <ul>
      <li><b>연주</b> — <b>연주 시작</b>을 누르면 <b>연주 중지</b>까지 곡이 계속 이어집니다. 연주 중에 곡·단원·무대를 바꿔도 멈추지 않고 바로 반영됩니다.</li>
      <li><b>단원</b> — 전자오르간·아코디언·일렉기타·베이스·전자드럼이 반주 뼈대를 세우고, 색소폰·트럼펫·트롬본·클라리넷·플루트가 간주를 채웁니다.</li>
      <li><b>쿵짝</b> — 1·3박 쿵(킥·베이스 근음) + 2·4박 짝(스네어·화음). 다이내믹을 올리면 무대 조명과 박수·추임새가 함께 뜨거워집니다.</li>
      <li><b>국악 감초</b> — 꽹과리·장구·북·태평소·해금을 더하면 민요 뽕짝이 신명 나게 살아납니다. 곡마다 필요한 악기가 다릅니다.</li>
      <li><b>곡 기본 편성</b> — 곡을 고르면 그 곡에 맞는 악기가 자동으로 켜집니다. 직접 만지면 그 곡의 커스텀 편성으로 기억됩니다(⚙️ 설정에서 자동/고정).</li>
      <li><b>필수 악기</b> — 곡마다 꼭 필요한 악기가 있습니다(예: 옹헤야 신명은 꽹과리·장구). 아직 없으면 연주 대신 구매 안내가 뜹니다.</li>
      <li><b>무대</b> — 읍내 장터 천막 → 관광버스 네온 → 밤무대 카바레 → 전국노래자랑 특설무대 → 돔 트로트 콘서트홀. 해금한 무대는 언제든 옮겨 갈 수 있습니다.</li>
      <li><b>⚙️ 설정</b> — 전체 음량·무대 잔향·음소거, 곡 기본 편성, 반복/한 곡 연주를 한곳에서 조정합니다.</li>
      <li><b>카메라</b> — 무대를 드래그해 회전, 휠·핀치로 확대. 상단의 객석/무대/조감 버튼으로 시점 전환.</li>
    </ul>
    <div style="display:flex;gap:8px">
      <button class="btn gold" style="flex:1" data-act="close">연주 시작</button>
      <button class="btn ghost" data-act="reset">진행 초기화</button>
    </div>
  `);
}

/* 비밀 패널 — 골드 배지를 5번 연타하면 열린다 */
function secretModal() {
  const row = (act, on, title, sub) => `
    <div class="card" style="align-items:center">
      <div class="cm"><div class="ct">${title}</div><div class="cd">${sub}</div></div>
      <button class="sw ${on ? 'on' : ''}" data-act="${act}"><i></i><span>${on ? 'ON' : 'OFF'}</span></button>
    </div>`;
  showModal(`
    <div style="font-size:10px;letter-spacing:.22em;color:var(--gold)">SECRET</div>
    <h2 class="serif" style="font-size:19px;margin:4px 0 12px">비밀 설정</h2>
    ${row('tog-inf', state.inf, '돈 무한', state.inf ? '골드·명성 ∞ · 해금 비용 없음' : '일반 골드·명성으로 동작 중')}
    ${row('tog-pieces', state.allPieces, '곡 전부 잠금해제', state.allPieces ? `레퍼토리 ${PIECES.length}곡 모두 열림` : '해금한 곡만 연주 가능')}
    <button class="btn ghost wide" data-act="close" style="margin-top:6px">닫기</button>
  `);
}

/* ── 렌더 ── */
function renderStats() {
  $('goldVal').textContent = state.inf ? '∞' : fmt(state.gold);
  $('fameVal').textContent = state.inf ? '∞' : fmt(state.fame);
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
  const g = $('goldChip'); if (g) g.classList.toggle('inf', state.inf);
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
      <div class="part-name">${p.name}${p.family === 'korean' ? '<span class="tag">국악</span>' : ''}</div>
      <div class="part-sub"><span class="dots">${dots}</span><span>${ROLE_LABEL[p.role] || ''}</span></div>
    </div>
    <div class="part-ctl">
      <button class="mini ${s.on ? 'on' : ''}" data-act="toggle" data-part="${p.id}" title="켜기/끄기">${s.on ? 'ON' : 'OFF'}</button>
      <button class="mini solo ${s.solo ? 'on' : ''}" data-act="solo" data-part="${p.id}" title="솔로">S</button>
      <button class="mini boost boost-${s.boost}" data-act="boost" data-part="${p.id}" title="강화">${boostTxt}</button>
    </div>
  </div>`;
}

/* 필수 악기 안내 카드 — 미보유 악기가 있으면 연주 탭 맨 위에 뜼다 */
function needCard() {
  const miss = missingNeeds(state.piece);
  if (!miss.length) return '';
  return `<div class="card need-card" style="margin-bottom:8px">
    <div class="ce" style="background:rgba(224,121,111,.14);border-color:rgba(224,121,111,.34);font-size:17px">🔒</div>
    <div class="cm"><div class="ct">필수 악기 ${miss.length}개 부족</div>
      <div class="cd">『${currentPiece().title}』 연주에는 ${needSummary(state.piece)}가 필요합니다.</div></div>
    <button class="btn" data-act="gatemodal">구매</button>
  </div>`;
}

/* 볼레로 적층 진행 패널 */
function layerPanel() {
  const piece = currentPiece();
  if (!piece.layered || !piece.layers) return '';
  const cur = (layerState.pieceId === piece.id) ? layerState.index : -1;
  const chips = piece.layers.map((L, i) => {
    const cls = i === cur ? 'now' : (cur >= 0 && i < cur ? 'on' : '');
    return `<span class="lchip ${cls}">${i + 1}. ${L.label}</span>`;
  }).join('');
  const txt = cur >= 0 ? `${cur + 1}/${piece.layers.length}겹 · 지금 ${piece.layers[cur].label} 합류` : `${piece.layers.length}겹으로 쌓입니다`;
  return `<div class="card" style="flex-direction:column;align-items:stretch;gap:8px;margin-bottom:8px">
    <div class="ct" style="font-size:13px;display:flex;justify-content:space-between;align-items:center">
      <span>🎼 볼레로 적층</span><span id="layerStatus" style="font-size:10.5px;color:var(--muted)">${txt}</span></div>
    <div class="layerbar" id="layerbar">${chips}</div>
    <div class="cd" style="font-size:10.5px">스네어의 리듬으로 시작해 마디마다 악기가 한 겹씩 쌓이고, 겹이 늘수록 자동으로 크레셴도됩니다.
      아직 차례가 아닌 단원은 무대에서 대기하고, 자기 차례가 오면 깨어나 연주합니다.</div>
  </div>`;
}
function renderPlayLayer() {
  const piece = currentPiece();
  if (!piece.layered) return;
  const bar = $('layerbar');
  if (!bar) { renderPlay(); return; }
  const cur = (layerState.pieceId === piece.id) ? layerState.index : -1;
  bar.innerHTML = piece.layers.map((L, i) => {
    const cls = i === cur ? 'now' : (cur >= 0 && i < cur ? 'on' : '');
    return `<span class="lchip ${cls}">${i + 1}. ${L.label}</span>`;
  }).join('');
  const st = $('layerStatus');
  if (st) st.textContent = cur >= 0 ? `${cur + 1}/${piece.layers.length}겹 · 지금 ${piece.layers[cur].label} 합류` : `${piece.layers.length}겹으로 쌓입니다`;
}

function renderPlay() {
  const korean = PARTS.filter(p => p.family === 'korean' && state.parts[p.id]);
  const classic = PARTS.filter(p => p.family !== 'korean' && state.parts[p.id]);
  const locked = PARTS.filter(p => !state.parts[p.id]);
  const e = ensembleNow();
  let html = '';
  html += needCard();
  html += layerPanel();
  html += `<div class="sec-title"><b>단원</b> ${classic.length + korean.length}개 · ${e.members}명</div>`;
  html += classic.map(partRow).join('');
  if (korean.length) {
    html += `<div class="sec-title" style="margin-top:14px"><b style="color:#f0a79f">국악 감초</b> 신명 나는 판</div>`;
    html += korean.map(partRow).join('');
  }
  if (locked.length) {
    html += `<div class="sec-title" style="margin-top:14px"><b>대기 중인 단원</b> ${locked.length}명</div>`;
    html += `<div class="card"><div class="ce">＋</div><div class="cm"><div class="ct">단원 더 모으기</div>
      <div class="cd">단원 탭에서 새 악기를 해금하고 무대를 채우세요.</div></div>
      <button class="btn" data-act="tab" data-tab="members">단원</button></div>`;
  }
  html += `<div class="lead" style="font-size:11px;color:var(--muted);margin-top:12px;line-height:1.6">
    연주는 <b style="color:var(--gold-2)">연주 중지</b>를 누를 때까지 이어집니다. 연주 중에도 파트를 바꿀 수 있어요.</div>`;
  $('tab-play').innerHTML = html;
}

function renderMembers() {
  const cards = PARTS.map(p => {
    const s = state.parts[p.id];
    if (!s) {
      const can = hasGold(p.cost);
      return `<div class="card locked" id="member-${p.id}">
        <div class="ce">${p.emoji}</div>
        <div class="cm"><div class="ct">${p.name}${p.family === 'korean' ? '<span class="tag">국악</span>' : ''}</div>
          <div class="cd">${p.desc}</div></div>
        <div style="text-align:right">
          <div class="price">◈ ${fmt(p.cost)}</div>
          <button class="btn" style="margin-top:6px" data-act="unlock" data-part="${p.id}" ${can ? '' : 'disabled'}>해금</button>
        </div>
      </div>`;
    }
    const full = s.members >= p.max;
    const cost = memberCost(p, s.members);
    return `<div class="card" id="member-${p.id}">
      <div class="ce">${p.emoji}</div>
      <div class="cm"><div class="ct">${p.name}${p.family === 'korean' ? '<span class="tag">국악</span>' : ''}</div>
        <div class="cd">${p.desc}</div></div>
      <div style="text-align:right">
        <div class="price">${s.members}/${p.max}명</div>
        <button class="btn" style="margin-top:6px" data-act="addmember" data-part="${p.id}" ${full || !hasGold(cost) ? 'disabled' : ''}>
          ${full ? '최대' : '+1 · ◈' + fmt(cost)}
        </button>
      </div>
    </div>`;
  }).join('');
  $('tab-members').innerHTML = `
    <div class="sec-title"><b>단원 해금 · 증원</b></div>
    <div class="lead" style="font-size:11px;color:var(--muted);margin:-2px 0 10px;line-height:1.6">
      인원이 늘수록 실제 섹션처럼 소리가 두터워지고 무대의 단원이 늘어납니다. 국악 단원도 스팽글 의상을 입고 스포트라이트를 받습니다.</div>
    ${cards}`;
}

function renderRepo() {
  const html = PIECES.map(p => {
    const owned = state.pieces.includes(p.id);
    const on = state.piece === p.id;
    const miss = missingNeeds(p.id);
    /* 미보유 필수 악기 배지 — 한눈에 "스네어 드럼 외 4개 구매 필요" */
    const badge = miss.length
      ? `<div class="needbadge">🔒 필요 악기: ${needSummary(p.id)} 구매 필요</div>` : '';
    if (owned) {
      return `<button class="piece ${on ? 'on' : ''}" data-act="piece" data-piece="${p.id}">
        <div class="pt"><span>${p.title}${p.layered ? ' <span class="tag" style="background:rgba(217,178,95,.18);color:var(--gold-2)">적층</span>' : ''}</span><span style="font-size:10.5px;color:var(--muted)">${p.bpm} BPM</span></div>
        <div class="ps">${p.sub} · ${p.key} · ${p.cast.length}파트${on ? ' · <b style="color:var(--gold-2)">연주 중</b>' : ''}</div>
        ${badge}
      </button>`;
    }
    const okFame = hasFame(p.fameReq), okGold = hasGold(p.cost);
    return `<div class="piece">
      <div class="pt"><span style="color:var(--muted)">${p.title}</span><span class="price">◈ ${fmt(p.cost)}</span></div>
      <div class="ps">${p.sub} · ${p.key} · ${p.cast.length}파트</div>
      ${badge}
      <div class="locks">${okFame ? '' : `명성 ${p.fameReq} 필요 · `}${okGold ? '' : '골드 부족'}</div>
      <div style="margin-top:8px"><button class="btn" data-act="unlockpiece" data-piece="${p.id}" ${okFame && okGold ? '' : 'disabled'}>레퍼토리 해금</button></div>
    </div>`;
  }).join('');
  $('tab-repo').innerHTML = `<div class="sec-title"><b>레퍼토리</b> ${state.pieces.length}/${PIECES.length}곡</div>${html}
    <div class="lead" style="font-size:11px;color:var(--muted);margin-top:8px;line-height:1.6">곡마다 조성·박자·템포가 다릅니다. 연주 중에 곡을 바꾸면 새 곡을 1마디 첫 박부터 다시 연주합니다.</div>`;
}

function renderHall() {
  const h = HALLS[state.hall];
  const hallMax = state.hallMax || 0;
  const next = HALLS[hallMax + 1];
  const rows = HALLS.map((x, i) => {
    const unlocked = i <= hallMax;
    const here = i === state.hall;
    return `<div class="card" style="${here ? 'border-color:rgba(242,215,149,.6);background:rgba(217,178,95,.1)' : unlocked ? '' : 'opacity:.45'}">
      <div class="ce">${here ? '🏛' : unlocked ? '✓' : '🔒'}</div>
      <div class="cm"><div class="ct">${x.name}</div><div class="cd">${x.sub} · 관객 ${fmt(x.cap)}석 · 규모 ×${x.mult.toFixed(2)}</div></div>
      ${unlocked && !here ? `<button class="btn ghost" data-act="hallgo" data-hall="${i}" style="padding:6px 10px;font-size:11px;white-space:nowrap">이동</button>` : here ? `<span style="font-size:10.5px;color:var(--gold);white-space:nowrap">연주 중</span>` : ''}
    </div>`;
  }).join('');
  let up = '';
  if (next) {
    const ok = hasFame(next.fameReq) && hasGold(next.cost);
    up = `<button class="btn gold wide" data-act="hallup" ${ok ? '' : 'disabled'} style="margin-top:6px">
      ${next.name} 해금 · ◈${fmt(next.cost)} / ★${next.fameReq}</button>
      ${ok ? '' : `<div class="lead" style="text-align:center;font-size:10.5px;margin:6px 0 0">${hasFame(next.fameReq) ? `골드 ${fmt(next.cost - state.gold)} 부족` : `명성 ${next.fameReq - state.fame} 부족`}</div>`}`;
  } else {
    up = `<div class="lead" style="text-align:center;font-size:11px">최고 등급 콘서트홀입니다.</div>`;
  }
  $('tab-hall').innerHTML = `<div class="sec-title"><b>무대</b> ${h.name}</div>
    <div class="card" style="flex-direction:column;align-items:flex-start;gap:4px">
      <div class="ct" style="font-size:14px">${h.name}</div>
      <div class="cd">관객 정원 ${fmt(h.cap)}석 · 공연 ${state.shows}회</div>
    </div>
    ${up}
    <div class="sec-title" style="margin-top:16px"><b>등급</b></div>${rows}`;
}

function renderAll() {
  renderStats(); renderPlay(); renderMembers(); renderRepo(); renderHall();
  syncStage(); applyEnsemble();
}

/* ── 이벤트 ── */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const id = el.dataset.part, pid = el.dataset.piece;
  switch (act) {
    case 'settings': settingsModal(); break;
    case 'mute':
      state.mute = !state.mute; saveNow(); applyAudioPrefs(); settingsModal();
      toast(state.mute ? '음소거했습니다.' : '소리를 켰습니다.');
      break;
    case 'castauto': setCastAuto(!state.castAuto); settingsModal(); break;
    case 'playmode':
      state.playMode = el.dataset.mode === 'next' ? 'next' : 'repeat';
      saveNow(); settingsModal();
      toast(state.playMode === 'next' ? '한 곡 연주 — 곡이 끝나면 다음 곡으로 넘어갑니다.' : '반복 연주 — 지금 곡을 끝없이 반복합니다.', 2400);
      break;
    case 'castapply': restoreCast(); break;
    case 'gatemodal': gateModal(state.piece); break;
    case 'goneed': closeModal(); gotoMember(id); break;
    case 'buyneed':
      unlockPart(id);
      if (missingNeeds(state.piece).length) gateModal(state.piece);
      else { closeModal(); toast(`『${currentPiece().title}』 연주 준비 완료!`, 2300); }
      break;
    case 'toggle': ensureAudio(); ensureSamples(); togglePart(id); break;
    case 'solo': ensureAudio(); ensureSamples(); toggleSolo(id); break;
    case 'boost': ensureAudio(); ensureSamples(); cycleBoost(id); break;
    case 'unlock': ensureAudio(); ensureSamples(); unlockPart(id); break;
    case 'addmember': addMember(id); break;
    case 'piece': ensureAudio(); ensureSamples(); selectPiece(pid); break;
    case 'unlockpiece': unlockPiece(pid); break;
    case 'hallup': upgradeHall(); break;
    case 'hallgo': moveHall(+el.dataset.hall); break;
    case 'tab': switchTab(el.dataset.tab); break;
    case 'close': closeModal(); break;
    case 'tog-inf': setInfinite(!state.inf); secretModal(); break;
    case 'tog-pieces': setAllPieces(!state.allPieces); secretModal(); break;
    case 'reset':
      if (confirm('진행 상황을 모두 지우고 처음부터 시작할까요?')) {
        localStorage.removeItem(SAVE_KEY);
        state = defaultState(); saveNow(); closeModal(); renderAll();
        toast('새로운 시즌을 시작합니다.');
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
$('setBtn').addEventListener('click', settingsModal);

/* 설정 모달의 음량·잔향 슬라이더 (모달은 필요할 때 새로 그려지지므로 위임으로 받는다) */
document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t || !t.id) return;
  if (t.id === 'volRange') {
    state.vol = clamp(parseInt(t.value, 10) || 0, 0, 100);
    if (state.mute && state.vol > 0) state.mute = false;   // 음량을 올리면 음소거가 풀린다
    applyAudioPrefs();
    const lv = $('volVal'); if (lv) lv.textContent = state.mute ? '음소거' : state.vol + '%';
    const mb = document.querySelector('[data-act="mute"]');
    if (mb) {
      mb.classList.toggle('on', state.mute);
      const sp = mb.querySelector('span'); if (sp) sp.textContent = state.mute ? 'ON' : 'OFF';
    }
    save();
  } else if (t.id === 'revRange') {
    state.reverb = clamp(parseInt(t.value, 10) || 0, 0, 100);
    audio.setReverb(state.reverb / 100);
    const lv = $('revVal'); if (lv) lv.textContent = state.reverb + '%';
    if (state.reverb <= 0) audio.setReverb(0);
    save();
  }
});
document.addEventListener('pointerdown', (e) => {
  const t = e.target;
  if (t && t.tagName === 'INPUT' && t.type === 'range') ensureAudio();
});

$('playBtn').addEventListener('click', () => {
  if (perf.active) stopPerformance();
  else startPerformance();
});

/* 골드 배지 5연타 → 비밀 패널 */
(() => {
  const chip = $('goldChip');
  if (!chip) return;
  let taps = [];
  chip.addEventListener('click', () => {
    const now = performance.now();
    taps = taps.filter(t => now - t < 2200);
    taps.push(now);
    if (taps.length >= 5) { taps = []; secretModal(); }
  });
})();

$('bpmRange').addEventListener('input', (e) => {
  const v = clamp(parseInt(e.target.value, 10) || 96, 50, 180);
  state.bpm[state.piece] = v; $('bpmVal').textContent = v; seq.setBpm(v); if (stage) stage.setBpm(v); save();
});
$('bpmUp').addEventListener('click', () => {
  const v = clamp(currentBpm() + 4, 50, 180);
  state.bpm[state.piece] = v; $('bpmRange').value = v; $('bpmVal').textContent = v; seq.setBpm(v); if (stage) stage.setBpm(v); saveNow();
});
$('bpmDown').addEventListener('click', () => {
  const v = clamp(currentBpm() - 4, 50, 180);
  state.bpm[state.piece] = v; $('bpmRange').value = v; $('bpmVal').textContent = v; seq.setBpm(v); if (stage) stage.setBpm(v); saveNow();
});
$('dynRange').addEventListener('input', (e) => {
  const v = clamp(parseInt(e.target.value, 10) || 0, 0, 100);
  state.dyn = v; $('dynVal').textContent = dynLabel(v);
  if (audio.ctx) audio.setDynamics(v / 100);
  if (stage) stage.setDynamics(v / 100);
  save();
});
document.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('pointerdown', () => ensureAudio()));

/* ── 메인 루프 ── */
let energy = 0.15;
function uiTick() {
  requestAnimationFrame(uiTick);
  const t = nowT();
  while (visQ.length && visQ[0].time <= t) {
    const e = visQ.shift();
    if (stage) stage.note(e.partId, clamp(e.vel, 0.2, 1.2));
  }
  while (beatQ.length && beatQ[0].time <= t) {
    const e = beatQ.shift();
    if (e.bar !== perf.lastBar) {
      perf.lastBar = e.bar;
      if (perf.active && e.beat === 0) perf.bars = (perf.bars || 0) + 1;
    }
    if (stage) stage.beat(1, e.beat, e.beats);
  }
  // 연주하는 동안 골드·명성이 쌓인다 (8마디마다) — 편성이 클수록 더 많이
  if (perf.active && perf.bars >= 8) {
    perf.bars = 0;
    const en = ensembleNow();
    const mult = HALLS[state.hall].mult;
    const gold = Math.round((en.members * 0.8 + en.count * 1.5) * mult);
    const fame = Math.round(mult);
    state.gold += gold; state.fame += fame;
    renderStats(); saveNow();
    floatGain(gold, fame);
  }
  // 무대 조명 밝기
  const e = ensembleNow();
  const target = 0.10 + e.count * 0.03 + clamp(e.members / 40, 0, 1) * 0.35 + (perf.active ? 0.26 : 0) + (soloActive() ? 0.06 : 0);
  energy += (clamp(target, 0, 1) - energy) * 0.02;
  if (stage) stage.setHeat(energy);
}

/* ── 시작 ── */
state.bpm[state.piece] = state.bpm[state.piece] || currentPiece().bpm;
renderAll();
// 저장된 공연장(해금해 둔 홀)을 그대로 복원한다
if (stage && state.hall > 0) { stage.setHall(state.hall); }
if (stage) stage.setView('audience', true);
updatePlayBtn();
uiTick();
saveNow();
// 첫 화면에서 미리 샘플을 받아 둔다(무음 구간 없이 바로 연주)
setTimeout(() => { ensureSamples(); }, 900);

/* 테스트/디버그 훅 */
window.__pponjjak = {
  get state() { return state; }, audio, seq, perf, stage,
  startPerformance, stopPerformance, renderAll, selectPiece, togglePart, unlockPart, addMember,
  saveNow,
  addGold(n) { state.gold += n; renderAll(); saveNow(); },
  unlockAll() { PARTS.forEach(p => { if (!state.parts[p.id]) state.parts[p.id] = { members: 1, on: true, boost: 1, solo: false }; }); renderAll(); saveNow(); ensureSamples(); },
  setAllMembers(n) { Object.values(state.parts).forEach(p => { p.members = clamp(n, 1, 6); }); renderAll(); syncStage(); applyPartsToSeq(); applyEnsemble(); saveNow(); },
  maxAll() { Object.entries(state.parts).forEach(([id, p]) => { p.members = PART_BY_ID[id].max; }); renderAll(); syncStage(); applyPartsToSeq(); applyEnsemble(); saveNow(); },
  ensemble: ensembleNow,
  sampleDiag() { const ids = PARTS.filter(p => state.parts[p.id]).map(p => p.id); return { ids: ids.length, job: !!sampleJob, ready: window.__samplesReady || null, stats: audio.sampleStats, loading: Object.keys(audio.bank.loading), failed: audio.bank.failed }; },
  setInfinite, setAllPieces, secretModal,
  pieceCast, applyCast, setCastAuto, layerState, currentOnIds,
  /* v2.3 */
  pieceNeeds, missingNeeds, needSummary, gateModal, settingsModal, gotoMember, restoreCast, applyAudioPrefs,
  nextPlayablePiece, playNextPiece, onPassEnd,
  energyValue() { return energy; },
};
