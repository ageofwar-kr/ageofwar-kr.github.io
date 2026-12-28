// UI — 헤더/뷰/설정 모달(4탭)/인물 패널/속보/통계/리포트/녹화/저장된 실험(재관전)
import { MAPS, SITUATIONS, MISSION_TYPES, MODES, NEEDS, TRAITS, GEMINI_CHAIN } from './data.js';
import { ALL_TAGS } from './people.js';
import { LLM, nextResetKST } from './llm.js';

const LS_EXP = 'simlab.experiments';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const fmtDate = ts => { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtHM = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const clampN = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v || 0)));
const ACT_LABEL = { toggleBridge: '다리 봉쇄', bridge: '다리 봉쇄', siren: '사이렌 유인', smoke: '연기 신호', raft: '뗏목 시도', radio: '라디오 송신', tunnel: '남쪽 터널 탈출', knock: '정찰대 노크 응답', accuse: '용의자 지목', curfew: '야간 통금', arm: '시민 무장' };

export class App {
  constructor({ sim, llm, renderer, r3d = null }) {
    this.sim = sim; this.llm = llm; this.renderer = renderer; this.r3d = r3d || null;
    this.cv = $('#cv'); this.cv3d = $('#cv3d');
    this.renderMode = '3d';
    this.state = {
      mapId: 'city', seed: 0, paused: false, speed: 1, view: 'sim',
      mode: 'hybrid', moral: true, daysByMap: { city: 100, island: 365, subway: 100 },
      selectedId: null, editId: null, settingsTab: 'exp', mScope: 'all',
      recording: false, recSec: 0, replaying: false, aliveOnly: true, search: '',
      lastTestLines: '',
    };
    this.records = this.loadRecords();
    this.currentRecordId = null;
    this.replayEndT = 0; this.replayHasResult = false;
    this.toastCooldown = {};
    this.panelOpen = false;
    this._lastHud = 0; this._lastDyn = 0;
    this._bind();
    if (this.r3d && this.r3d.ok) this.r3d.onPick = id => this.openPerson(id);
  }

  // ================= 시작 =================
  start() {
    const q = new URLSearchParams(location.search);
    const h = location.hash.replace('#', '');
    const mapId = MAPS[q.get('map') || h] ? (q.get('map') || h) : 'city';
    const seed = q.get('seed') ? (+q.get('seed') >>> 0) : Math.floor(Math.random() * 900000) + 100000;
    this.state.mode = q.get('mode') || 'hybrid';
    this.state.moral = q.get('moral') !== '0';
    this.renderMode = (q.get('rm') === '2d' || !this.r3d || !this.r3d.ok) ? '2d' : '3d';
    this.applyRenderMode();
    this.resetSim({ mapId, seed, paused: q.get('run') !== '1' ? false : false });
    this.last = performance.now(); this._lastHud = 0;
    const loop = (now) => { this.frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ================= 리셋 =================
  resetSim(opts = {}) {
    const s = this.sim;
    const mapId = opts.mapId || this.state.mapId;
    const seed = (opts.seed ?? this.state.seed) >>> 0 || 1;
    this.state.mapId = mapId; this.state.seed = seed;
    const days = opts.days ?? this.state.daysByMap[mapId] ?? MAPS[mapId].days;
    document.body.dataset.map = mapId;
    this.state.replaying = !!opts.replay; this.replayRecord = opts.record || null;
    this.replayEndT = opts.replayEndT || 0; this.replayHasResult = !!opts.replayHasResult;
    this.state.mode = opts.mode ?? this.state.mode;
    this.state.moral = opts.moral ?? this.state.moral;
    s.reset({ mapId, seed, mode: this.state.mode, moral: this.state.moral, days, snapshot: opts.snapshot || null, replay: opts.replay || null, presetName: MAPS[mapId].preset });
    this.llm.enabled = !this.state.replaying && s.mode !== 'rules';
    this.currentRecordId = null;
    this.state.selectedId = null; this.closePerson();
    this.state.editId = null; this.state.mScope = 'all';
    this.toastCooldown = {};
    $('#toasts').innerHTML = '';
    if (!opts.keepPaused) this.state.paused = false;
    this.state.view = this.state.view || 'sim';
    this.updateMapTabs();
    this.updateViewTabs();
    this.renderInterventions();
    this.renderJournal(true);
    this.renderMiniFeed();
    this.renderPeopleList();
    this.resizeCanvas();
    this.updateHUD();
    this.updateReplayBanner();
    if (this.isModalOpen('settingsModal')) this.renderSettings();
  }

  switchMap(mapId) {
    if (!MAPS[mapId] || mapId === this.sim.mapId) return;
    this.state.mapId = mapId;
    this.resetSim({ mapId, seed: this.state.seed });
    this.toastLocal(`${MAPS[mapId].icon} ${MAPS[mapId].title} — ${MAPS[mapId].preset}`);
  }

  newSeed(seed) {
    const sd = seed ?? (Math.floor(Math.random() * 900000) + 100000);
    this.resetSim({ seed: sd });
    this.toastLocal(`↻ 새 시드 #${sd}로 다시 시작`);
    return sd;
  }

  updateMapTabs() {
    $$('#mapTabs button').forEach(b => b.classList.toggle('on', b.dataset.map === this.sim.mapId));
  }

  // ================= 프레임 루프 =================
  frame(now) {
    const dt = Math.min(0.12, Math.max(0, (now - this.last) / 1000)); this.last = now;
    const s = this.sim;
    if (!this.state.paused && !s.ended) {
      s.advance(dt * this.state.speed);
      if (this.state.replaying && this.replayEndT && !this.replayHasResult && s.time >= this.replayEndT + 0.001) {
        this.state.paused = true;
        this.updateReplayBanner();
        this.toastLocal('▶ 재관전 — 기록된 시점까지 재생을 마쳤다');
      }
    }
    if (this.state.recording) { this.state.recSec = Math.floor((Date.now() - this.recStart) / 1000); }
    if (this.state.view === 'sim' && $('#view-sim').classList.contains('on')) {
      const ui = { selectedId: this.state.selectedId, recording: this.state.recording, recSec: this.state.recSec };
      if (this.renderMode === '3d' && this.r3d && this.r3d.ok) {
        if (this.r3d.cw < 60) this.resizeCanvas();
        this.r3d.render(s, ui);
      } else {
        if (!this.renderer.cw || this.renderer.cv.width !== Math.round(this.renderer.cw * this.renderer.dpr)) this.resizeCanvas();
        this.renderer.render(s, ui);
      }
      if (this.state.recording) this.updateRecBadge();
    }
    if (now - this._lastHud > 150) { this._lastHud = now; this.updateHUD(); }
    if (now - this._lastDyn > 700) { this._lastDyn = now; this.refreshDynamic(); }
  }

  resizeCanvas() {
    this.renderer.resize();
    this.renderer.fit(this.sim.mapId === 'city' ? 1600 : this.sim.mapId === 'island' ? 1400 : 1400, this.sim.mapId === 'city' ? 1000 : this.sim.mapId === 'island' ? 900 : 880);
    if (this.r3d && this.r3d.ok) this.r3d.resize();
  }

  // ================= 렌더 모드 (3D/2D) · 카메라 (v1.1) =================
  applyRenderMode() {
    const is3d = this.renderMode === '3d' && !!(this.r3d && this.r3d.ok);
    document.body.dataset.renderMode = is3d ? '3d' : '2d';
    $$('#renderSeg button').forEach(b => b.classList.toggle('on', b.dataset.rm === (is3d ? '3d' : '2d')));
    this.cv.classList.toggle('hidden', is3d);
    if (this.cv3d) this.cv3d.classList.toggle('hidden', !is3d);
    $$('#viewBar .cam-only').forEach(el => el.classList.toggle('dimmed', !is3d));
    this.resizeCanvas();
  }
  setRenderMode(m) {
    const want = m === '2d' ? '2d' : '3d';
    if (want === '3d' && !(this.r3d && this.r3d.ok)) { this.toastLocal('⚠️ 이 기기에서는 WebGL 3D를 사용할 수 없어 2D로 표시한다'); return; }
    if (this.renderMode === want) return;
    this.renderMode = want; this.applyRenderMode();
    this.toastLocal(want === '3d' ? '🧊 3D 뷰 — 드래그 회전 · 휠/핀치 줌 · 인물 클릭 선택' : '🗺️ 2D 단면도 뷰');
  }
  setCameraPreset(name) {
    if (!(this.r3d && this.r3d.ok)) return;
    this.r3d.setPresetView(name);
    $$('#camSeg button').forEach(b => b.classList.toggle('on', b.dataset.cam === name));
  }
  resetCamera() {
    if (!(this.r3d && this.r3d.ok)) return;
    this.r3d.resetCamera();
    $$('#camSeg button').forEach(b => b.classList.toggle('on', b.dataset.cam === 'aerial'));
    const bf = $('#btnFollow'); if (bf) bf.classList.remove('on');
  }
  toggleFollow() {
    if (!(this.r3d && this.r3d.ok)) return;
    const on = !this.r3d.follow; this.r3d.setFollow(on);
    const b = $('#btnFollow'); if (b) b.classList.toggle('on', on);
    if (on && this.state.selectedId == null) this.toastLocal('🎯 3D 인물을 클릭하면 카메라가 그 인물을 따라간다');
  }
  toggleLabels() {
    if (!(this.r3d && this.r3d.ok)) return;
    const on = this.r3d.toggleLabels();
    const b = $('#btnLabels'); if (b) b.classList.toggle('on', on);
  }
  activeCanvas() { return (this.renderMode === '3d' && this.r3d && this.r3d.ok) ? this.r3d.cv : this.cv; }
  updateRecBadge() {
    const b = $('#recBadge'); if (!b) return;
    if (!this.state.recording) { b.classList.add('hidden'); return; }
    const mm = String(Math.floor(this.state.recSec / 60)).padStart(2, '0'), ss = String(this.state.recSec % 60).padStart(2, '0');
    b.textContent = `● REC ${mm}:${ss}`; b.classList.remove('hidden');
  }
  isMobileToast() { return !!(window.matchMedia && window.matchMedia('(max-width: 560px)').matches); }

  refreshDynamic() {
    if (this.panelOpen && this.state.selectedId != null) this.renderPersonDyn();
    if (this.state.view === 'people' && $('#view-people').classList.contains('on')) this.renderPeopleList(true);
    if (this.state.view === 'stats' && $('#view-stats').classList.contains('on')) this.renderStats();
  }

  // ================= HUD =================
  updateHUD() {
    const s = this.sim, w = s.world; const st = w.stats ? w.stats() : {};
    const day = Math.min(s.day, s.totalDays);
    let chips = `<span class="chip acc">D<b>${s.ended ? '종료' : day}</b>/${s.totalDays}</span><span class="chip">생존 <b>${st.alive ?? s.countAlive()}</b></span>`;
    if (s.mapId === 'city') {
      chips += `<span class="chip">좀비 <b style="color:#ff6a5f">${st.red}</b> · 학습 <b>${st.learned}</b></span><span class="chip">사망 <b>${st.dead}</b></span>${st.zig ? '' : ''}`;
      chips += `<span class="chip">밈 <b>${st.memes}</b></span>`;
    } else if (s.mapId === 'island') {
      chips += `<span class="chip">식량 <b>${st.food}</b> · 물 <b>${st.water}</b></span><span class="chip">부상 <b>${st.injured}</b></span><span class="chip">탈출 <b>${st.escaped}</b></span><span class="chip">${st.fire ? '🔥 불' : '🌑 불꺼짐'}</span>`;
    } else {
      chips += `<span class="chip">☢ <b>${st.rad >= 100 ? Math.round(st.rad) : st.rad}</b></span><span class="chip">수위 <b>${st.level.toFixed(1)}m</b></span><span class="chip">식량 <b>${st.food}</b></span><span class="chip">${st.blackout ? '🔌 정전' : '💡 ' + st.power + '%'}</span>`;
    }
    const ch = $('#chips'); if (ch.dataset.sig !== chips) { ch.dataset.sig = chips; ch.innerHTML = chips; }

    const bp = $('#btnPlay'); bp.textContent = s.ended ? '🏁' : (this.state.paused ? '▶' : '⏸'); bp.title = this.state.paused ? '재생 (Space)' : '일시정지 (Space)';
    const bm = $('#btnMoral'); bm.textContent = s.moral ? '⚖️ 도덕 ON' : '⚖️ 도덕 OFF'; bm.className = 'moral-chip ' + (s.moral ? 'on' : 'off');
    $$('#speedSeg button').forEach(b => b.classList.toggle('on', +b.dataset.speed === this.state.speed));
    this.updateInterventions();
    this.updateKnockUI();
    this.updateLLMBadge();
    this.updateRecBtn();
    // 속보 닫기
  }

  updateRecBtn() {
    const b = $('#btnRec'); if (!b) return;
    if (this.state.recording) { const m = Math.floor(this.state.recSec / 60), sec = this.state.recSec % 60; b.classList.add('on'); b.innerHTML = `■ 정지 <span class="rec-t">${m}:${pad(sec)}</span>`; b.title = '녹화 정지 → 파일 다운로드'; }
    else { b.classList.remove('on'); b.innerHTML = '⏺<span class="rec-l"> 녹화</span>'; b.title = '캔버스 녹화 (WebM/MP4) — 정지 시 파일 다운로드'; }
  }

  updateLLMBadge() {
    const el = $('#llmBadge'); const s = this.sim, st = this.llm.getStatus();
    let txt, cls;
    if (this.state.replaying || s.mode === 'rules') { txt = '🚀 규칙 기반 100%'; cls = 'rule'; }
    else if (!st.hasKey) { txt = '규칙 기반 · 키 없음'; cls = 'rule'; }
    else if (st.keyInvalid) { txt = '⚠️ 키 오류 · 규칙 기반 전환'; cls = 'rule'; }
    else if (st.active) { txt = `🧠 ${st.active}${s.mode === 'elite' ? ' · 소수정예' : ' · 하이브리드'}`; cls = 'llm'; }
    else { txt = '규칙 기반 자동 전환'; cls = 'rule'; }
    if (el.textContent !== txt) el.textContent = txt;
    el.className = 'badge ' + cls;
  }

  // ================= 맵 개입 버튼 =================
  renderInterventions() {
    const s = this.sim, w = s.world; const box = $('#interventions');
    if (s.mapId === 'city') {
      box.innerHTML = `<button class="ctl ibtn" data-act="toggleBridge" title="다리 봉쇄 ON/OFF">⛔<span class="bl"> 다리 봉쇄</span> <b id="il-bridge">${w.bridgeBlocked ? 'ON' : 'OFF'}</b></button><button class="ctl ibtn" data-act="siren" title="스타디움 사이렌 유인 발동">📢<span class="bl"> 사이렌 유인</span></button>`;
    } else if (s.mapId === 'island') {
      box.innerHTML = `<button class="ctl ibtn" data-act="smoke" title="산정상 연기 신호 ON/OFF">💨<span class="bl"> 연기 신호</span> <b id="il-smoke">${w.smokeOn ? 'ON' : 'OFF'}</b></button><button class="ctl ibtn" data-act="raft" title="뗏목 제작·탈출 시도 (재료 20 필요)">🛶<span class="bl"> 뗏목 시도</span> <b id="il-raft">${Math.floor(w.materials)}</b></button>`;
    } else {
      box.innerHTML = `<button class="ctl ibtn" data-act="radio" title="라디오 구조 신호 송신 (전력 15%)">📻<span class="bl"> 라디오 송신</span></button><button class="ctl ibtn" data-act="tunnel" title="남쪽 터널 탈출 결행">🚇<span class="bl"> 남쪽 터널 탈출</span></button>`;
    }
  }
  updateInterventions() {
    const s = this.sim, w = s.world;
    const set = (id, txt) => { const el = $('#' + id); if (el && el.textContent !== txt) el.textContent = txt; };
    if (s.mapId === 'city') { set('il-bridge', w.bridgeBlocked ? 'ON' : 'OFF'); }
    else if (s.mapId === 'island') { set('il-smoke', w.smokeOn ? 'ON' : 'OFF'); set('il-raft', `${Math.floor(w.materials)}`); }
  }
  doIntervention(name, arg) {
    this.sim.act('intervention', { name, arg });
    this.updateHUD(); this.updateReplayBanner();
    if (this.isModalOpen('settingsModal')) this.renderSettings();
  }
  updateKnockUI() {
    const box = $('#knockBox'); const w = this.sim.world; const k = w.knock;
    if (k && !k.answered && !this.state.replaying) {
      if (box.classList.contains('hidden') || box.dataset.kn !== String(k.id)) {
        box.dataset.kn = String(k.id); box.classList.remove('hidden');
        box.innerHTML = `<span>🚪 정찰대 노크 ${k.n}명</span><button class="ans" data-k="answer">응답</button><button class="sil" data-k="silence">침묵</button>`;
      }
    } else if (!box.classList.contains('hidden')) { box.classList.add('hidden'); box.dataset.kn = ''; }
  }

  // ================= 뷰 전환 =================
  setView(v) {
    this.state.view = v;
    $$('#viewTabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    $$('.view').forEach(el => el.classList.toggle('on', el.id === 'view-' + v));
    if (v === 'sim') this.resizeCanvas();
    if (v === 'journal') this.renderJournal();
    if (v === 'people') this.renderPeopleList();
    if (v === 'stats') this.renderStats();
  }
  updateViewTabs() { this.setView(this.state.view || 'sim'); }

  togglePause() { if (this.sim.ended) return; this.state.paused = !this.state.paused; this.updateHUD(); }
  setSpeed(n) { this.state.speed = +n; $$('#speedSeg button').forEach(b => b.classList.toggle('on', +b.dataset.speed === +n)); }

  // ================= 일지 =================
  onJournal(entry) {
    if (this.state.view === 'journal') {
      const box = $('#journalList');
      box.insertAdjacentHTML('afterbegin', this.journalRow(entry));
      while (box.children.length > 240) box.lastChild.remove();
      $('#journalCount').textContent = `${this.sim.journal.length}건`;
    }
    this.renderMiniFeed();
    // LLM 하이브리드: 중요 사건이면 속마음 생성 시도(비동기, 실패 시 조용히 규칙 기반)
    this.maybeLLM(entry);
  }
  journalRow(e) {
    return `<div class="jrow ${esc(e.kind)} ${e.personId != null ? 'link' : ''}" data-pid="${e.personId ?? ''}" data-jid="${e.id}"><span class="jd">D${e.day}</span><span class="jt">${esc(e.text)}</span></div>`;
  }
  renderMiniFeed() {
    const box = $('#miniFeed'); if (!box) return;
    const arr = this.sim.journal.slice(-7).reverse();
    box.innerHTML = arr.map(e => this.journalRow(e)).join('') || '<div class="dim">아직 사건이 없다.</div>';
  }
  renderJournal() {
    const s = this.sim; const box = $('#journalList');
    const arr = s.journal.slice(-220).reverse();
    box.innerHTML = arr.map(e => this.journalRow(e)).join('') || '<div class="dim">아직 일지가 없다.</div>';
    $('#journalCount').textContent = `${s.journal.length}건 · 최신순`;
  }

  // ================= 인물 목록 =================
  renderPeopleList(skipSame = false) {
    const s = this.sim; const q = (this.state.search || '').trim().toLowerCase();
    const only = this.state.aliveOnly;
    let arr = s.people.filter(p => {
      if (only && !p.alive) return false;
      if (!q) return true;
      return (p.name + ' ' + p.nick + ' ' + p.job).toLowerCase().includes(q);
    });
    arr = arr.slice().sort((a, b) => (a.alive === b.alive ? (a.id - b.id) : (a.alive ? -1 : 1)));
    const shown = arr.slice(0, 400);
    const sig = `${q}|${only}|${shown.length}|${s.day}`;
    if (skipSame && box_sig === sig) return;
    box_sig = sig;
    $('#peopleList').innerHTML = shown.map(p => `<div class="prow ${p.alive ? '' : 'dead'}" data-pid="${p.id}"><span class="dot ${p.alive ? '' : 'dead'}"></span><span class="pnm">${esc(p.name)}</span>${p.nick ? `<span class="pnk">🪪 ${esc(p.nick)}</span>` : ''}<span class="pjb">${esc(p.job)} · ${p.gender === 'F' ? '여' : '남'} ${p.age}세</span><span class="pst">${p.alive ? esc(p.stateText || '') : '사망 · D' + p.deathDay}</span></div>`).join('') || '<div class="dim">해당하는 인물이 없다.</div>';
    $('#peopleCount').textContent = `${arr.length}명 / 전체 ${s.people.length}명`;
  }

  // ================= 인물 패널 =================
  openPerson(id) {
    const s = this.sim; const p = s.findPerson(id); if (!p) return;
    this.state.selectedId = id; this.panelOpen = true;
    const panel = $('#personPanel'); panel.classList.remove('hidden'); panel.dataset.pid = String(id);
    const acc = s.mapId === 'island' && s.world.accusable ? s.world.accusable() : [];
    panel.innerHTML = `
      <div class="pp-head">
        <div><div class="pp-nm">${esc(p.name)}</div><div class="pp-sub">${p.gender === 'F' ? '여' : '남'} · ${p.age}세 · ${esc(p.job)}${p.role ? ' · ' + ({ civilian: '시민', police: '경찰', soldier: '군인' }[p.role] || p.role) : ''}</div></div>
        <button class="pp-close" id="ppClose" title="닫기">✕</button>
      </div>
      <div id="ppDyn"></div>
      <div class="pp-btns"><button class="sbtn" id="ppEdit">✏️ 편집</button><button class="sbtn" id="ppMission">🎯 미션</button></div>
      ${acc.length ? `<div class="pp-sec"><h5>🔎 숨겨진 특성 — 용의자 지목</h5><div class="pp-acc"><select id="ppAccTag" class="inp small">${acc.map(t => `<option value="${t.key}">${esc(t.label)} (숨김 ${t.hiddenCount}/${t.count})</option>`).join('')}</select><button class="sbtn pri" id="ppAccuse">지목</button></div><div class="dim" id="ppAccOut" style="margin-top:3px">${esc(this.state.lastAccOut || '')}</div></div>` : ''}`;
    this.renderPersonDyn();
    // LLM: 인물 클릭 시 속마음 1줄
    this.llmForPerson(p);
  }
  closePerson() { this.panelOpen = false; this.state.selectedId = null; const p = $('#personPanel'); p.classList.add('hidden'); p.innerHTML = ''; }
  stateLabel(p) { return p.alive ? (p.stateText || p.state || '대기') : (p.deathCause ? `사망 · ${p.deathCause}` : '사망'); }
  renderPersonDyn() {
    const s = this.sim; const p = s.findPerson(this.state.selectedId); if (!p) return;
    const dyn = $('#ppDyn'); if (!dyn) return;
    const vis = ALL_TAGS.filter(t => { const g = p.tags[t.key]; return g && g.on && (!g.hidden || p.revealed[t.key]); });
    const bars = (obj, defs, max = 100) => defs.map(d => { const v = obj[d.key] || 0; return `<div class="mbar"><span class="ml">${d.label}</span><span class="mt"><i style="width:${v}%"></i></span><span class="mv">${v}</span></div>`; }).join('');
    const hpBar = p.hp < 100 ? `<div class="mbar"><span class="ml">체력(HP)</span><span class="mt"><i style="width:${Math.max(0, p.hp)}%;background:${p.hp < 40 ? '#ff5a4f' : '#4cd28a'}"></i></span><span class="mv">${Math.round(p.hp)}</span></div>` : '';
    dyn.innerHTML = `
      ${p.nick ? `<span class="pp-nick">🪪 ${esc(p.nick)} — ${esc(p.nickReason || '별명')}</span>` : ''}
      <div class="pp-st">${p.alive ? '🟢 생존' : '💀 사망 (D' + p.deathDay + ')'} · ${esc(this.stateLabel(p))}${p.floor ? ' · ' + p.floor + '층' : ''}${p.kills ? ' · 격퇴 ' + p.kills : ''}${p.gathered ? ' · 기여 ' + Math.round(p.gathered) : ''}${p.armed ? ' · 🔫 무장' : ''}${p.injured ? ' · 🩹 부상' : ''}</div>
      ${hpBar}
      ${vis.length ? `<div class="pp-tags">${vis.map(t => { const g = p.tags[t.key]; const rev = g.hidden && p.revealed[t.key]; return `<span class="ptag ${rev ? 'rev' : (['killer', 'traitor', 'thief', 'obsess100'].includes(t.key) ? 'warn' : '')}">${esc(t.label)} ${g.level}${rev ? ' · 공개' : ''}</span>`; }).join('')}</div>` : ''}
      ${p.llmThought ? `<div class="pp-llm">💭 ${esc(p.llmThought)}${p.llmLine ? `<br><span class="dim">— ${esc(p.llmLine)}</span>` : ''}</div>` : ''}
      <div class="pp-sec"><h5>욕구</h5>${bars(p.needs, NEEDS)}</div>
      <div class="pp-sec"><h5>성격·특징</h5>${bars(p.traits, TRAITS)}</div>`;
  }

  // ================= 속보 토스트 =================
  onToast(t) {
    if (this.state.replaying) return;
    const key = t.cooldownKey || t.kind || 'x'; const now = Date.now();
    if (this.toastCooldown[key] && now - this.toastCooldown[key] < 4500) return;
    this.toastCooldown[key] = now;
    const box = $('#toasts'); if (this.isMobileToast()) box.innerHTML = ''; const el = document.createElement('div');
    el.className = 'toast ' + (t.kind || 'info'); el.dataset.pid = t.personId ?? '';
    el.innerHTML = `<div class="tt">${t.title ? `<b>${esc(t.title)}</b>` : ''}${esc(t.text)}</div><button class="tx" title="닫기">✕</button>`;
    el.addEventListener('click', ev => { if (ev.target.closest('.tx')) { el.remove(); return; } this.focusToast(t); });
    box.prepend(el);
    while (box.children.length > (this.isMobileToast() ? 1 : 3)) box.lastChild.remove();
    setTimeout(() => el.remove(), this.isMobileToast() ? 5500 : 7000);
    this.lastToast = t;
  }
  toastLocal(text, kind = 'sys') { const box = $('#toasts'); if (this.isMobileToast()) box.innerHTML = ''; const el = `<div class="toast ${kind}"><div class="tt">${esc(text)}</div><button class="tx">✕</button></div>`; box.insertAdjacentHTML('afterbegin', el); const node = box.firstElementChild; node.addEventListener('click', ev => { if (ev.target.closest('.tx')) node.remove(); else node.remove(); }); while (box.children.length > (this.isMobileToast() ? 1 : 3)) box.lastChild.remove(); setTimeout(() => node.remove(), this.isMobileToast() ? 4500 : 4000); }
  focusToast(t) {
    const pid = t.personId ?? (t.focus && t.focus.personId);
    if (pid != null && this.sim.findPerson(pid)) { this.setView('sim'); this.openPerson(pid); this.flashPerson = { id: pid, until: Date.now() + 1500 }; }
  }

  // ================= 훅 =================
  onDay() {
    const s = this.sim;
    if (s.mode === 'elite') this.eliteLLM();
    if (this.state.view === 'stats' && $('#view-stats').classList.contains('on')) this.renderStats();
  }
  onPersonChange(p) { if (this.panelOpen && this.state.selectedId === p.id) this.renderPersonDyn(); }
  onPeopleChange() { this.llm.enabled = !this.state.replaying && this.sim.mode !== 'rules'; this.renderPeopleList(); if (this.isModalOpen('settingsModal') && this.state.settingsTab === 'people') this.renderSettings(); this.updateHUD(); }
  onGroupApplied() { this.renderPeopleList(); this.updateHUD(); }
  onMoral() { this.state.moral = this.sim.moral; this.updateHUD(); if (this.isModalOpen('settingsModal')) this.renderSettings(); }
  onKnock(k) {
    if (this.state.replaying) return;
    this.state.paused = true; this.updateHUD();
  }
  onEnd(rep, reason) {
    this.state.paused = true;
    if (!this.state.replaying) { this.saveExperiment(true); }
    this.showReport(rep);
    this.updateHUD();
  }

  // ================= LLM =================
  maybeLLM(entry) {
    const s = this.sim;
    if (this.state.replaying || s.mode !== 'hybrid' || !this.llm.key || this.llm.busy || this.llm.keyInvalid) return;
    if (!['hot', 'meme', 'good', 'learn'].includes(entry.kind)) return;
    if (entry.personId == null) return;
    if (Date.now() - this.llm.lastCallAt < this.llm.minInterval * 1000) return;
    const p = s.findPerson(entry.personId); if (!p) return;
    const prompt = `한국어 생존 시뮬레이션 관제 일지. 맵:${MAPS[s.mapId].name}, ${s.day}일차. 사건: "${entry.text}". 인물: ${p.name}(${p.job}${p.nick ? ', 별명 ' + p.nick : ''}). 이 인물의 속마음 1문장(60자 이내)만 JSON {"thought":"..."}로 답하라.`;
    this.llm.call(prompt, { maxOutputTokens: 140, timeoutMs: 10000 }).then(res => {
      if (!res.ok) { this.updateLLMBadge(); return; }
      const j = LLM.parseJSON(res.text);
      const th = (j && (j.thought || j.text)) || String(res.text || '').replace(/\s+/g, ' ').slice(0, 90);
      if (!th) return;
      p.llmThought = String(th).slice(0, 130); p.llmLine = res.model;
      s.counters.llmCalls++; s.emit('llm', `💭 ${p.name}의 속마음 [${res.model}]: ${p.llmThought}`, { key: 'llm|' + p.id, perDay: 2, personId: p.id });
      if (this.panelOpen && this.state.selectedId === p.id) this.renderPersonDyn();
      this.updateLLMBadge();
    }).catch(() => this.updateLLMBadge());
  }
  llmForPerson(p) {
    const s = this.sim;
    if (this.state.replaying || s.mode !== 'hybrid' || !this.llm.key || this.llm.busy || this.llm.keyInvalid) return;
    if (Date.now() - this.llm.lastCallAt < this.llm.minInterval * 1000) return;
    const prompt = `한국어 생존 시뮬레이션. 맵:${MAPS[s.mapId].name}, ${s.day}일차. 인물: ${p.name}(${p.job}, ${p.gender === 'F' ? '여' : '남'} ${p.age}세${p.nick ? ', 별명 ' + p.nick : ''}). 현재 상태: ${this.stateLabel(p)}. 이 인물의 속마음 1문장(60자 이내)만 JSON {"thought":"..."}로 답하라.`;
    this.llm.call(prompt, { maxOutputTokens: 140, timeoutMs: 10000 }).then(res => {
      if (!res.ok) { this.updateLLMBadge(); return; }
      const j = LLM.parseJSON(res.text); const th = (j && (j.thought || j.text)) || String(res.text || '').replace(/\s+/g, ' ').slice(0, 90);
      if (!th) return;
      p.llmThought = String(th).slice(0, 130); p.llmLine = res.model; s.counters.llmCalls++;
      if (this.panelOpen && this.state.selectedId === p.id) this.renderPersonDyn();
      this.updateLLMBadge();
    }).catch(() => this.updateLLMBadge());
  }
  eliteLLM() {
    const s = this.sim;
    if (this.state.replaying || !this.llm.key || this.llm.busy || this.llm.keyInvalid || s.day % 2 !== 0) return;
    if (Date.now() - this.llm.lastCallAt < this.llm.minInterval * 1000) return;
    const alive = s.alive().slice(0, 6); if (!alive.length) return;
    const list = alive.map(p => `${p.name}(${p.job}${p.nick ? '/' + p.nick : ''})`).join(', ');
    const recent = s.journal.slice(-3).map(e => e.text).join(' / ').slice(0, 200);
    const prompt = `한국어 생존 시뮬레이션(소수정예). 맵:${MAPS[s.mapId].name}, ${s.day}일차. 최근 사건: ${recent}. 인물: ${list}. 각 인물의 속마음 1줄을 JSON 배열 [{"name":"이름","thought":"..."}]로만 답하라(각 50자 이내).`;
    this.llm.call(prompt, { maxOutputTokens: 420, timeoutMs: 14000 }).then(res => {
      if (!res.ok) { this.updateLLMBadge(); return; }
      const arr = LLM.parseJSON(res.text);
      if (Array.isArray(arr)) { let n = 0; for (const it of arr.slice(0, 8)) { const p = alive.find(x => x.name === it.name); if (p && it.thought) { p.llmThought = String(it.thought).slice(0, 120); p.llmLine = res.model; n++; } } if (n) s.emit('llm', `🧠 소수정예 LLM 배치(${n}명) [${res.model}] 속마음 갱신`, { key: 'elitebatch', perDay: 1, weight: 1 }); }
      if (this.panelOpen) this.renderPersonDyn();
      this.updateLLMBadge();
    }).catch(() => this.updateLLMBadge());
  }
  async runConnTest() {
    this.state.lastTestLines = '🔌 연결 테스트 중… (모델 5개 순차 확인)';
    if (this.state.settingsTab === 'ai' && this.isModalOpen('settingsModal')) this.renderSettings();
    const res = await this.llm.testConnection();
    this.state.lastTestLines = res.results.map(r => `${r.ok ? '✅' : '❌'} ${r.model} — ${r.ok ? '연결됨 ' + esc(r.text || 'ok') : esc(r.reason)}`).join('\n') + (res.ok ? `\n→ 활성 모델: ${res.model}` : '\n→ 전부 실패/키 없음: 규칙 기반 자동 전환');
    this.lastTest = res;
    if (this.state.settingsTab === 'ai' && this.isModalOpen('settingsModal')) this.renderSettings();
    this.updateLLMBadge();
    return res;
  }

  // ================= 설정 모달 =================
  openSettings(tab) {
    if (tab) this.state.settingsTab = tab;
    $('#settingsModal').classList.remove('hidden');
    this.renderSettings();
  }
  isModalOpen(id) { return !$('#' + id).classList.contains('hidden'); }
  closeModals() { $$('.modal').forEach(m => m.classList.add('hidden')); }
  setSettingsTab(tab) { this.state.settingsTab = tab; $$('#stabBtns button').forEach(b => b.classList.toggle('on', b.dataset.stab === tab)); this.renderSettings(); }

  renderSettings() {
    const tab = this.state.settingsTab;
    $$('#stabBtns button').forEach(b => b.classList.toggle('on', b.dataset.stab === tab));
    const body = $('#settingsBody');
    if (tab === 'exp') body.innerHTML = this.expHTML();
    else if (tab === 'people') { body.innerHTML = this.peopleHTML(); this.renderPeList(); this.renderPeEditor(); }
    else if (tab === 'mission') body.innerHTML = this.missionHTML();
    else body.innerHTML = this.aiHTML();
    body.scrollTop = 0;
  }

  expHTML() {
    const s = this.sim, w = s.world, mapId = s.mapId;
    return `
    <div class="card2"><h4>맵 선택</h4><div class="mappick">${Object.values(MAPS).map(m => `<button class="mapopt ${m.id === mapId ? 'on' : ''}" data-mappick="${m.id}">${m.icon} ${m.title}<small>${esc(m.preset)} · ${m.days}일</small></button>`).join('')}</div></div>
    <div class="card2">
      <h4>시드 · 기간 · 프리셋</h4>
      <div class="row" style="margin-bottom:6px">
        <label>시드</label><input id="expSeed" class="inp f-in w120" type="number" min="1" value="${s.seed}">
        <button class="sbtn pri" id="expSeedApply">이 시드로 다시 시작</button>
        <button class="sbtn" id="expPresetApply">기본 프리셋 다시 적용</button>
      </div>
      <div class="row">
        <label>총 일수</label><input id="expDays" class="inp f-in" type="number" min="5" max="3650" value="${s.totalDays}">
        <button class="sbtn" id="expDaysApply">기간 적용</button>
        <span class="dim">현재 D${Math.min(s.day, s.totalDays)} · ${esc(s.presetName)}</span>
      </div>
    </div>
    ${mapId === 'city' ? `<div class="card2"><h4>🏙 도시 개입 (즉시 적용)</h4><div class="row">
      <button class="sbtn ${w.curfew ? 'pri' : ''}" data-exp-act="curfew">🌙 야간 통금 ${w.curfew ? 'ON' : 'OFF'}</button>
      <button class="sbtn ${w.armedAllowed ? 'pri' : ''}" data-exp-act="arm">🔫 시민 무장 허용 ${w.armedAllowed ? 'ON' : 'OFF'}</button>
      <button class="sbtn ${w.bridgeBlocked ? 'pri' : ''}" data-exp-act="bridge">⛔ 다리 봉쇄 ${w.bridgeBlocked ? 'ON' : 'OFF'}</button>
    </div><div class="dim" style="margin-top:4px">야간 통금: 밤에 집 소등·귀가 → 학습 좀비의 ‘어두운 집 습격’ 위험↑ · 시민 무장: 시민 일부에게 권총 지급</div></div>` : ''}
    ${mapId === 'island' ? `<div class="card2"><h4>🏝 무인도 규칙</h4><div class="dim">${esc(MAPS.island.desc)}</div></div>` : ''}
    ${mapId === 'subway' ? `<div class="card2"><h4>🚇 여의나루역 규칙</h4><div class="dim">${esc(MAPS.subway.desc)}</div></div>` : ''}
    <div class="note">💾 저장: 현재 기기 저장(localStorage) + 파일 JSON 내보내기/불러오기 지원 (공용 서버 저장/공유 링크는 추후 Firebase 연결 시 활성화).<br>🔑 Gemini API 키도 이 기기의 localStorage에만 저장되고 서버로 보내지 않습니다.</div>`;
  }

  // ---------- 인물 편집 ----------
  peopleHTML() {
    const s = this.sim;
    const jobs = [...new Set([...s.people.map(p => p.job), '군인', '경찰관', '의사', '간호사', '역무원'])];
    return `
    <div class="pe-wrap">
      <div class="pe-side">
        <input id="peSearch" class="inp small" type="search" placeholder="이름·별명·직업 검색" value="${esc(this.state.peSearch || '')}">
        <div id="peList"></div>
      </div>
      <div class="pe-editor" id="peEditor"></div>
    </div>
    <div class="card2" style="margin-top:8px">
      <h4>🧩 그룹 한 방 배치 · 프리셋 생성기</h4>
      <div class="row" style="margin-bottom:5px">
        <label>총 인원</label><input id="gbTotal" class="inp f-in" type="number" min="2" max="600" value="${s.people.length}">
        <label>남성 비율</label><input id="gbMale" class="inp f-in" type="number" min="0" max="100" value="50">%
        <label>직업</label><input id="gbJob" class="inp f-in w120" list="jobList" placeholder="예: 군인"><input id="gbJobN" class="inp f-in" type="number" min="0" value="0">명
      </div>
      <div class="row" style="margin-bottom:6px">
        <label>숨김 전과자</label><input id="gbExcon" class="inp f-in" type="number" min="0" placeholder="유지">명
        <label>숨김 배신자</label><input id="gbTraitor" class="inp f-in" type="number" min="0" placeholder="유지">명
        <label>숨김 도둑</label><input id="gbThief" class="inp f-in" type="number" min="0" placeholder="유지">명
        <label>숨김 위험인물</label><input id="gbKiller" class="inp f-in" type="number" min="0" placeholder="유지">명
        <label>숨김 집착100</label><input id="gbObsess" class="inp f-in" type="number" min="0" placeholder="유지">명
      </div>
      <div class="row"><button class="sbtn pri" id="gbApply">한 방에 적용</button><span class="dim">비워 둔 숨김 항목은 그대로 유지된다 · 인원을 늘리면 새 인물이 자동 배치된다</span></div>
      <datalist id="jobList">${jobs.map(j => `<option value="${esc(j)}"></option>`).join('')}</datalist>
    </div>`;
  }
  renderPeList() {
    const box = $('#peList'); if (!box) return;
    const s = this.sim; const q = (this.state.peSearch || '').trim().toLowerCase();
    let arr = s.people.filter(p => !q || (p.name + ' ' + p.nick + ' ' + p.job).toLowerCase().includes(q)).slice(0, 420);
    if (this.state.editId == null || !s.findPerson(this.state.editId)) this.state.editId = arr.length ? arr[0].id : null;
    box.innerHTML = arr.map(p => `<div class="pe-item ${p.id === this.state.editId ? 'on' : ''}" data-peid="${p.id}"><span class="nm">${esc(p.name)}</span><span class="nk">${p.nick ? esc(p.nick) : ''}</span><span class="dl">${p.alive ? '' : '💀'}</span></div>`).join('') || '<div class="dim">없음</div>';
  }
  renderPeEditor() {
    const box = $('#peEditor'); if (!box) return;
    const s = this.sim; const p = s.findPerson(this.state.editId);
    if (!p) { box.innerHTML = '<div class="dim">인물을 선택하세요.</div>'; return; }
    const sl = (group, def) => { const v = p[group][def.key] || 0; return `<div class="sl-row"><span class="sl-l">${def.label}</span><input type="range" min="1" max="100" value="${v}" data-pe="${group}:${def.key}"><span class="sl-v">${v}</span></div>`; };
    const tr = (t) => { const g = p.tags[t.key] || { on: false, level: 50, hidden: false }; return `<div class="tag-row ${g.on ? '' : 'off'}" data-tagrow="${t.key}"><input type="checkbox" data-tag-on="${t.key}" ${g.on ? 'checked' : ''} title="ON/OFF"><span class="tl" title="${esc(t.desc || '')}">${esc(t.label)}</span><input type="range" min="1" max="100" value="${g.level || 50}" data-tag-lv="${t.key}"><span class="tv">${g.level || 50}</span><label class="hl"><input type="checkbox" data-tag-hd="${t.key}" ${g.hidden ? 'checked' : ''}>숨김</label></div>`; };
    box.innerHTML = `
      <div class="card2">
        <div class="row">
          <input id="peName" class="inp" style="flex:1;min-width:100px" value="${esc(p.name)}" placeholder="이름(비우면 자동)" maxlength="20">
          <input id="peAge" class="inp f-in" type="number" min="1" max="120" value="${p.age}" title="나이">세
          <select id="peGender" class="inp"><option value="M" ${p.gender === 'M' ? 'selected' : ''}>남</option><option value="F" ${p.gender === 'F' ? 'selected' : ''}>여</option></select>
        </div>
        <div class="row" style="margin-top:5px">
          <label>직업</label><input id="peJob" class="inp f-in w120" list="jobList2" value="${esc(p.job)}">
          <span class="dim">#${p.id} · ${p.alive ? '생존' : '사망 D' + p.deathDay} · ${esc(this.stateLabel(p))}</span>
          <datalist id="jobList2"><option value="군인"></option><option value="경찰관"></option><option value="회사원"></option><option value="의사"></option><option value="간호사"></option><option value="역무원"></option><option value="주민센터 공무원"></option><option value="편의점 알바"></option><option value="치킨집 사장"></option></datalist>
        </div>
      </div>
      <div class="card2"><h4>욕구 1~100</h4><div class="sl-grid">${NEEDS.map(n => sl('needs', n)).join('')}</div></div>
      <div class="card2"><h4>성격·특징 1~100</h4><div class="sl-grid">${TRAITS.map(t => sl('traits', t)).join('')}</div></div>
      <div class="card2"><h4>개별 성향/태그 (ON/OFF · 강도 1~100 · 숨김)</h4>${ALL_TAGS.map(tr).join('')}</div>`;
  }
  applyPeChange(patch) { const id = this.state.editId; if (id == null) return; this.sim.editPerson(id, patch); }
  onSettingsInput(ev) {
    const el = ev.target;
    if (el.matches('input[type=range][data-pe]')) {
      const row = el.closest('.sl-row'); if (row) row.querySelector('.sl-v').textContent = el.value;
    } else if (el.matches('input[data-tag-lv]')) {
      const row = el.closest('.tag-row'); if (row) { row.querySelector('.tv').textContent = el.value; row.classList.remove('off'); const cb = row.querySelector('input[data-tag-on]'); if (cb) cb.checked = true; }
    } else if (el.id === 'peSearch') {
      this.state.peSearch = el.value; this.renderPeList();
    } else if (el.id === 'peopleSearch') { /* handled elsewhere */ }
  }
  onSettingsChange(ev) {
    const el = ev.target;
    if (el.matches('input[data-pe]')) {
      const [g, k] = el.dataset.pe.split(':'); this.applyPeChange({ [g]: { [k]: clampN(el.value, 1, 100) } });
    } else if (el.matches('input[data-tag-on]')) {
      const k = el.dataset.tagOn; const row = el.closest('.tag-row'); row.classList.toggle('off', !el.checked);
      const patch = { on: el.checked }; const lv = row.querySelector('input[data-tag-lv]'); if (el.checked && +lv.value === 50) { lv.value = 100; row.querySelector('.tv').textContent = '100'; patch.level = 100; }
      this.applyPeChange({ tags: { [k]: patch } });
    } else if (el.matches('input[data-tag-lv]')) {
      const k = el.dataset.tagLv; const row = el.closest('.tag-row'); const cb = row.querySelector('input[data-tag-on]'); if (cb && !cb.checked) { cb.checked = true; row.classList.remove('off'); }
      this.applyPeChange({ tags: { [k]: { level: clampN(el.value, 1, 100), on: true } } });
    } else if (el.matches('input[data-tag-hd]')) {
      this.applyPeChange({ tags: { [el.dataset.tagHd]: { hidden: el.checked } } });
    } else if (el.id === 'peName') { if (el.value.trim()) this.applyPeChange({ name: el.value.trim().slice(0, 20) }); }
    else if (el.id === 'peAge') { this.applyPeChange({ age: clampN(el.value, 1, 120) }); }
    else if (el.id === 'peGender') { this.applyPeChange({ gender: el.value }); }
    else if (el.id === 'peJob') { if (el.value.trim()) this.applyPeChange({ job: el.value.trim().slice(0, 20) }); }
  }
  onSettingsClick(ev) {
    const t = ev.target.closest('button, .pe-item'); if (!t) return;
    const s = this.sim, w = s.world;
    if (t.dataset.mappick) { this.switchMap(t.dataset.mappick); return; }
    if (t.dataset.peid !== undefined) { this.state.editId = +t.dataset.peid; this.renderPeList(); this.renderPeEditor(); return; }
    if (t.id === 'expSeedApply') { const v = +$('#expSeed').value; this.resetSim({ seed: (v >>> 0) || this.state.seed }); this.toastLocal(`시드 #${this.state.seed}로 다시 시작`); return; }
    if (t.id === 'expPresetApply') { this.state.daysByMap[this.state.mapId] = MAPS[this.state.mapId].days; this.resetSim({ days: MAPS[this.state.mapId].days }); this.toastLocal('기본 프리셋을 다시 적용했다'); return; }
    if (t.id === 'expDaysApply') { const v = clampN($('#expDays').value, 5, 3650); this.state.daysByMap[this.state.mapId] = v; s.act('days', { value: v }); this.toastLocal(`총 ${v}일로 조정`); this.renderSettings(); return; }
    if (t.dataset.expAct) { this.doIntervention(t.dataset.expAct); return; }
    if (t.id === 'gbApply') { this.applyGroupBatchFromUI(); return; }
    if (t.id === 'mApply') { this.applyMissionFromUI(); return; }
    if (t.dataset.scope) { this.state.mScope = t.dataset.scope; $$('#mScope button').forEach(b => b.classList.toggle('on', b.dataset.scope === this.state.mScope)); const g = $('#mGroup'), p = $('#mPerson'); if (g) g.classList.toggle('hidden', this.state.mScope !== 'group'); if (p) p.classList.toggle('hidden', this.state.mScope !== 'person'); return; }
    if (t.dataset.sit) { this.doIntervention2('event', { id: t.dataset.sit }); return; }
    if (t.dataset.mode) { this.setMode(t.dataset.mode); return; }
    if (t.id === 'aiKeySave') { const v = $('#aiKey').value.trim(); this.llm.setKey(v); this.toastLocal(v ? '🔑 Gemini API 키 저장됨 (이 기기에만)' : '키가 비어 있다'); this.renderSettings(); this.updateLLMBadge(); return; }
    if (t.id === 'aiKeyClear') { this.llm.setKey(''); this.toastLocal('🔑 Gemini API 키 삭제됨'); this.renderSettings(); this.updateLLMBadge(); return; }
    if (t.id === 'aiTest') { this.runConnTest(); return; }
  }
  doIntervention2(type, payload) { this.sim.act(type, payload); this.updateHUD(); if (this.state.settingsTab === 'mission') this.renderSettings(); }
  applyGroupBatchFromUI() {
    const gv = id => { const el = $('#' + id); return el && el.value !== '' ? clampN(el.value, 0, 9999) : undefined; };
    const cfg = { total: clampN($('#gbTotal').value, 2, 600), malePct: clampN($('#gbMale').value, 0, 100) };
    if ($('#gbJob').value.trim() && (+$('#gbJobN').value || 0) > 0) { cfg.job = $('#gbJob').value.trim().slice(0, 20); cfg.jobN = clampN($('#gbJobN').value, 0, 999); }
    for (const [k, id] of [['excon', 'gbExcon'], ['traitor', 'gbTraitor'], ['thief', 'gbThief'], ['killer', 'gbKiller'], ['obsess100', 'gbObsess']]) { const v = gv(id); if (v !== undefined) cfg[k] = Math.min(v, cfg.total); }
    this.sim.applyGroupBatch(cfg);
    this.state.editId = this.sim.people.length ? 0 : null;
    this.renderSettings();
  }
  setMode(id) {
    const s = this.sim;
    if (id === 'elite' && s.people.length > 20) { s.applyGroupBatch({ total: 12, malePct: 50 }); this.toastLocal('🧠 소수정예 풀-LLM — 인원을 12명으로 축소했다'); this.state.editId = 0; }
    s.act('mode', { value: id }); s.mode = id;
    this.state.mode = id;
    this.llm.enabled = !this.state.replaying && id !== 'rules';
    this.renderSettings(); this.updateHUD();
  }
  applyMissionFromUI() {
    const s = this.sim; const scope = this.state.mScope; const type = $('#mType').value;
    const text = ($('#mText').value || '').trim().slice(0, 80);
    const cfg = { type, scope, text: type === 'custom' ? (text || '직접 임무') : text, targetIds: [], group: null };
    if (scope === 'person') { const v = $('#mPerson').value; if (v === '') { this.toastLocal('특정 인물을 선택하세요'); return; } cfg.targetIds = [+v]; }
    if (scope === 'group') { const v = $('#mGroup').value; const [by, ...rest] = v.split(':'); cfg.group = { by, value: rest.join(':') }; }
    if (type === 'custom' && !text) cfg.text = '직접 임무';
    s.act('mission', cfg);
    this.updateHUD(); this.renderSettings();
  }

  // ---------- 미션·상황 ----------
  missionHTML() {
    const s = this.sim;
    const jobs = [...new Set(s.people.map(p => p.job))];
    const tagsOn = ALL_TAGS.filter(t => s.people.some(p => p.tags[t.key] && p.tags[t.key].on));
    const sc = this.state.mScope;
    return `
    <div class="card2">
      <h4>🎯 미션 부여</h4>
      <div class="row" style="margin-bottom:5px">
        <label>대상</label>
        <div class="seg" id="mScope"><button data-scope="all" class="${sc === 'all' ? 'on' : ''}">전체</button><button data-scope="group" class="${sc === 'group' ? 'on' : ''}">집단</button><button data-scope="person" class="${sc === 'person' ? 'on' : ''}">특정 인물</button></div>
        <select id="mGroup" class="inp ${sc === 'group' ? '' : 'hidden'}">${jobs.map(j => `<option value="job:${esc(j)}">직업 · ${esc(j)}</option>`).join('')}${tagsOn.map(t => `<option value="tag:${t.key}">태그 · ${esc(t.label)}</option>`).join('')}</select>
        <select id="mPerson" class="inp ${sc === 'person' ? '' : 'hidden'}">${s.people.map(p => `<option value="${p.id}">${esc(p.name)}${p.nick ? ' (' + esc(p.nick) + ')' : ''} · ${esc(p.job)}${p.alive ? '' : ' · 사망'}</option>`).join('')}</select>
      </div>
      <div class="row" style="margin-bottom:5px">
        <label>미션</label>
        <select id="mType" class="inp">${MISSION_TYPES.map(m => `<option value="${m.id}">${m.label}</option>`).join('')}</select>
        <input id="mText" class="inp" style="flex:1;min-width:120px" placeholder="임무 직접 입력(선택)" maxlength="80">
        <button class="sbtn pri" id="mApply">🎯 미션 부여</button>
      </div>
      <div class="dim">예: 전체 → 100일 생존 · 집단(군인) → 질서 유지 · 특정 인물 → 특정 인물 보호</div>
    </div>
    <div class="card2"><h4>진행 중 미션</h4><div id="mList">${this.missionListHTML()}</div></div>
    <div class="card2"><h4>⚡ 상황 즉시 투하</h4><div class="sit-grid">${SITUATIONS.map(x => `<button class="sit-btn" data-sit="${x.id}">${x.icon} ${esc(x.label)}<small>${esc(x.desc)}</small></button>`).join('')}</div></div>`;
  }
  missionListHTML() {
    const s = this.sim; const ms = s.missions.slice().reverse();
    if (!ms.length) return '<div class="dim">부여된 미션이 없다.</div>';
    return ms.map(m => { const tgt = m.scope === 'all' ? '전체' : m.scope === 'group' ? s.groupLabel(m.group) : m.targetIds.map(id => { const p = s.findPerson(id); return p ? p.name : '#' + id; }).join(', '); return `<div style="padding:5px 0;border-bottom:1px dashed var(--line)"><div class="mrow" style="border:0;padding:0"><span><b>${esc(s.missionLabel(m.type))}</b>${m.text && m.type === 'custom' ? ' — ' + esc(m.text) : (m.text ? ' · ' + esc(m.text) : '')} <span class="dim">[${esc(tgt)}]</span></span><span class="mst ${m.status}">${m.status === 'active' ? '진행 ' + m.progress + '%' : m.status === 'done' ? '달성' : '실패'}</span></div><div class="bar"><i style="width:${m.progress}%;background:${m.status === 'failed' ? '#ff5a4f' : m.status === 'done' ? '#4cd28a' : 'var(--acc)'}"></i></div>${m.result ? `<div class="dim" style="margin-top:2px">${esc(m.result)}</div>` : ''}</div>`; }).join('');
  }

  // ---------- 도덕·AI ----------
  aiHTML() {
    const s = this.sim; const st = this.llm.getStatus();
    const nr = nextResetKST();
    return `
    <div class="card2"><h4>실행 모드</h4><div class="mode-cards">${MODES.map(m => `<button class="mode-card ${s.mode === m.id ? 'on' : ''}" data-mode="${m.id}">${m.label}<small>${esc(m.desc)}</small></button>`).join('')}</div>
    <div class="dim" style="margin-top:5px">현재 모드: ${esc((MODES.find(m => m.id === s.mode) || {}).label || s.mode)} · 인원 ${s.people.length}명</div></div>
    <div class="card2">
      <h4>⚖️ 전체 도덕 제약</h4>
      <div class="row"><label class="toggle"><input type="checkbox" id="aiMoral" ${s.moral ? 'checked' : ''}><span>${s.moral ? 'ON' : 'OFF'}</span></label>
      <span class="dim">OFF 시 배신·도둑질·독점·거짓말·냉혹한 생존 선택·갈등 빈도가 실제 엔진 확률에서 크게 증가한다</span></div>
      <div class="note">게임 내 도덕 제약 기준이며 노골적 성적·자해·고어 표현은 제한됨</div>
    </div>
    <div class="card2">
      <h4>🔑 Gemini API 키 <span class="dim">— localStorage 저장 · 서버 전송 0건</span></h4>
      <div class="row">
        <input id="aiKey" class="inp" type="password" autocomplete="off" placeholder="${st.hasKey ? '저장됨 — 새 키를 입력하면 교체' : 'AIza… (비우면 규칙 기반으로 자동 동작)'}" style="flex:1;min-width:130px">
        <button class="sbtn pri" id="aiKeySave">저장</button>
        <button class="sbtn" id="aiKeyClear">삭제</button>
      </div>
      <div class="row" style="margin-top:6px">
        <span class="badge ${st.active ? 'llm' : 'rule'}" style="margin-left:0">${st.active ? '활성 모델: ' + esc(st.active) : (st.hasKey ? (st.keyInvalid ? '키 오류 · 규칙 기반 전환' : '규칙 기반 자동 전환') : '규칙 기반 (키 없음)')}</span>
        <button class="sbtn" id="aiTest">수동 연결 테스트</button>
        <span class="dim">호출 카운터 리셋: 매일 17:00 KST (다음 ${pad(new Date(nr).getHours())}:${pad(new Date(nr).getMinutes())})</span>
      </div>
      <div id="aiTestOut" class="dim" style="margin-top:5px;white-space:pre-wrap">${esc(this.state.lastTestLines || '')}</div>
      <div class="ai-chain" style="margin-top:6px">${GEMINI_CHAIN.map((m, i) => {
        const c = st.counts[m] || { ok: 0, fail: 0 };
        const isActive = st.active === m;
        const cls = isActive ? 'active' : (c.unsupported ? 'uns' : (c.rateLimited ? 'lim' : ''));
        const badge = isActive ? '활성' : (c.unsupported ? '미지원 skip' : (c.rateLimited ? '한도 초과(429)' : '대기'));
        return `<div class="ai-mrow ${cls}" data-model="${m}"><span class="mn">${i + 1}. ${m}</span><span class="mc">성공 ${c.ok} · 실패 ${c.fail}</span><span class="mc">오늘</span><span class="mb">${badge}</span></div>`;
      }).join('')}</div>
      <div class="note">폴백 순서: ${GEMINI_CHAIN.join(' → ')} → 전부 실패/한도(429)/키 미입력 시 규칙 기반 자동 전환. 배치 호출·압축 프롬프트로 호출 수를 줄인다.</div>
    </div>
    <div class="note">💾 현재 기기 저장 + 파일 JSON 내보내기 지원 (공용 서버 저장/공유 링크는 추후 Firebase 연결 시 활성화)</div>`;
  }

  onAiChange(ev) {
    const el = ev.target;
    if (el.id === 'aiMoral') { this.sim.act('moral', { value: el.checked }); this.state.moral = el.checked; this.updateHUD(); this.renderSettings(); }
  }

  // ================= 통계 =================
  renderStats() {
    const s = this.sim, w = s.world, st = w.stats(); const sid = s.mapId;
    const card = (l, v, acc) => `<div class="card"><div class="cl">${l}</div><div class="cv ${acc ? 'acc' : ''}">${v}</div></div>`;
    let cards = '';
    if (sid === 'city') cards = card('일차', `D${Math.min(s.day, s.totalDays)}`) + card('시민', st.civ) + card('경찰', st.pol) + card('군인', st.sol) + card('좀비(빨강)', st.red, true) + card('학습 좀비(노랑)', st.learned, true) + card('누적 사망', st.dead) + card('누적 학습', st.learns) + card('오학습 밈', st.memes) + card('학습·전파', st.spreads);
    else if (sid === 'island') cards = card('일차', `D${Math.min(s.day, s.totalDays)}/${s.totalDays}`) + card('생존', st.alive, true) + card('부상', st.injured) + card('식량', st.food) + card('식수', st.water) + card('뗏목 재료', st.materials) + card('탈출', st.escaped) + card('사망', st.dead) + card('갈등', st.conflicts) + card('모닥불', st.fire ? 'ON' : 'OFF');
    else cards = card('일차', `D${Math.min(s.day, s.totalDays)}`) + card('생존', st.alive, true) + card('부상', st.injured) + card('식량', st.food) + card('식수', st.water) + card('방사능 R', st.rad) + card('수위', st.level.toFixed(1) + 'm') + card('전력', st.blackout ? '정전' : st.power + '%') + card('탈출', st.escaped) + card('사망', st.dead);

    const tps = [...s.turningPoints].sort((a, b) => (b.weight - a.weight) || (a.time - b.time)).slice(0, 8);
    const ms = s.missions.slice().reverse();
    const series = w.series();
    const revInfo = sid === 'island' && w.accusable ? (() => { const acc = w.accusable(); return `<div class="sec"><h4>🔎 숨겨진 특성 추리</h4><div class="dim">${acc.map(a => `${esc(a.label)}: 숨김 ${a.hiddenCount}명 / 보유 ${a.count}명`).join(' · ')}</div></div>`; })() : '';
    $('#statsWrap').innerHTML = `
      <div class="cards">${cards}</div>
      <div class="sec"><h4>📈 시간별 추이 — ${esc(series.aLabel)} vs ${esc(series.bLabel)}${series.extra ? ' · ' + esc(series.extra.label) : ''}</h4><canvas id="chart"></canvas><div class="legend"><span><i style="background:var(--acc)"></i>${esc(series.aLabel)}</span><span><i style="background:var(--acc2)"></i>${esc(series.bLabel)}</span>${series.extra ? `<span><i style="background:#7f8fa4"></i>${esc(series.extra.label)}</span>` : ''}<span style="margin-left:auto">각 선은 자기 최대값 기준으로 정규화</span></div></div>
      <div class="sec"><h4>🎯 미션</h4>${ms.length ? ms.map(m => `<div class="mrow"><span><b>${esc(s.missionLabel(m.type))}</b>${m.text ? ' — ' + esc(m.text) : ''}</span><span class="mst ${m.status}">${m.status === 'active' ? '진행 ' + m.progress + '%' : m.status === 'done' ? '달성' : '실패'}</span></div>`).join('') : '<div class="dim">부여된 미션이 없다. ⚙️ 설정 → 미션·상황에서 부여.</div>'}</div>
      <div class="sec"><h4>⚡ 전환점 Top ${tps.length}</h4>${tps.length ? tps.map((t, i) => `<div class="tp"><b>#${i + 1} D${t.day}</b>${esc(t.text)}</div>`).join('') : '<div class="dim">아직 주요 전환점이 없다.</div>'}</div>
      ${revInfo}
      <div class="dim">시드 #${s.seed} · 모드 ${esc(s.mode)} · 도덕 제약 ${s.moral ? 'ON' : 'OFF'} · 개입 타임라인 ${s.timeline.length}건</div>`;
    const cv = $('#chart'); if (cv) this.drawChart(cv, s.stats.history, series);
  }
  drawChart(cv, hist, series) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = cv.getBoundingClientRect(); const w = Math.max(100, rect.width), h = Math.max(60, rect.height);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const css = getComputedStyle(document.body);
    const acc = css.getPropertyValue('--acc').trim() || '#ff5a4f', acc2 = css.getPropertyValue('--acc2').trim() || '#f5c542';
    const padL = 6, padR = 6, padT = 8, padB = 16;
    const iw = w - padL - padR, ih = h - padT - padB;
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const y = padT + ih * i / 4; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke(); }
    if (!hist || hist.length < 2) { ctx.fillStyle = '#8b97a8'; ctx.font = "700 11px 'Noto Sans CJK KR',sans-serif"; ctx.fillText('데이터 수집 중…', padL + 4, padT + 14); return; }
    const H = hist.slice(-200);
    const line = (key, color, dash) => {
      const vals = H.map(d => +d[key] || 0); const mx = Math.max(1, ...vals);
      ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.setLineDash(dash || []);
      ctx.beginPath();
      H.forEach((d, i) => { const x = padL + iw * i / (H.length - 1); const y = padT + ih * (1 - vals[i] / mx); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke(); ctx.setLineDash([]);
      return mx;
    };
    const mxa = line(series.aKey, acc), mxb = line(series.bKey, acc2);
    let mxc = 0; if (series.extra) mxc = line(series.extra.key, '#7f8fa4', [4, 4]);
    // 축 라벨
    ctx.fillStyle = '#8b97a8'; ctx.font = "700 10px 'Noto Sans CJK KR',sans-serif"; ctx.textBaseline = 'bottom';
    ctx.fillText(`D${H[0].day}`, padL, h - 2); ctx.textAlign = 'right'; ctx.fillText(`D${H[H.length - 1].day}`, w - padR, h - 2); ctx.textAlign = 'left';
    ctx.textBaseline = 'top'; ctx.fillStyle = acc; ctx.fillText(`${series.aLabel} ${Math.round(H[H.length - 1][series.aKey] || 0)} (최대 ${Math.round(mxa)})`, padL + 2, padT);
    ctx.fillStyle = acc2; ctx.fillText(`${series.bLabel} ${Math.round((H[H.length - 1][series.bKey] || 0) * 10) / 10} (최대 ${Math.round(mxb)})`, padL + 2, padT + 12);
    if (series.extra) { ctx.fillStyle = '#7f8fa4'; ctx.fillText(`${series.extra.label} ${Math.round((H[H.length - 1][series.extra.key] || 0) * 10) / 10} (최대 ${Math.round(mxc)})`, padL + 2, padT + 24); }
  }

  // ================= 종료 리포트 =================
  showReport(rep) {
    const b = $('#reportBody');
    const s = rep.summary || {};
    const cards = (l, v) => `<div class="card"><div class="cl">${l}</div><div class="cv">${v}</div></div>`;
    let sum = '';
    if (rep.mapId === 'city') sum = cards('최종 생존', s.alive) + cards('좀비 빨강', s.red) + cards('학습 노랑', s.learned) + cards('누적 사망', s.dead) + cards('누적 학습', s.learns) + cards('오학습 밈', s.memes);
    else if (rep.mapId === 'island') sum = cards('최종 생존', s.alive) + cards('사망', s.dead) + cards('탈출', s.escaped) + cards('식량', s.food) + cards('식수', s.water) + cards('갈등', s.conflicts);
    else sum = cards('역내 생존', s.alive) + cards('탈출', s.escaped) + cards('사망', s.dead) + cards('수위', (s.level ?? 0) + 'm') + cards('방사능', s.rad) + cards('식량', s.food);
    const tps = rep.turningPoints || [];
    const nts = rep.notable || [];
    const revs = rep.reveals || [];
    b.innerHTML = `
      <div class="rep-big"><span class="rb-t">${esc(rep.reasonText)}</span><span class="rb-s">${MAPS[rep.mapId].icon} ${esc(rep.presetName)} · 시드 #${rep.seed} · D${Math.min(rep.day, rep.totalDays)}/${rep.totalDays} · ${esc(rep.mode)} · 도덕 ${rep.moral ? 'ON' : 'OFF'}</span></div>
      <div class="rep-grid">${sum}</div>
      <div class="sec"><h4>⚡ 전환점 Top 5</h4>${tps.map((t, i) => `<div class="tp"><b>#${i + 1} D${t.day}</b>${esc(t.text)}</div>`).join('') || '<div class="dim">기록 없음</div>'}</div>
      <div class="sec"><h4>🌟 주목 인물 결말</h4>${nts.map(n => `<div class="mrow"><span><b>${esc(n.name)}</b>${n.nick ? ` <span style="color:var(--acc2)">🪪 ${esc(n.nick)}</span>` : ''} <span class="dim">${esc(n.job || '')}</span></span><span class="dim">${esc(n.note || '')}</span></div>`).join('') || '<div class="dim">기록 없음</div>'}</div>
      <div class="sec"><h4>🎭 숨김 정체 공개</h4>${revs.length ? revs.map(r => `<div class="mrow"><span><b>${esc(r.name)}</b> <span class="dim">${esc(r.job || '')}</span></span><span class="ptag warn">${esc(r.tag)} ${r.level}</span></div>`).join('') : '<div class="dim">숨겨진 특성이 없었다.</div>'}</div>
      <div class="sec"><h4>🎯 미션 결과</h4>${(rep.missions || []).map(m => `<div class="mrow"><span>${esc(m.label)}${m.text && m.label !== m.text ? ' — ' + esc(m.text) : ''}</span><span class="mst ${m.status}">${m.status === 'done' ? '달성' : m.status === 'failed' ? '실패' : '진행 ' + m.progress + '%'}</span></div>`).join('') || '<div class="dim">부여된 미션 없음</div>'}</div>
      <div class="note">${this.state.replaying ? '▶ 재관전으로 재생한 리포트다.' : '💾 종료 리포트가 자동으로 저장된 실험에 기록됐다 — 🗂️ 저장에서 언제든 같은 시드·개입으로 재관전할 수 있다.'}</div>
      <div class="rep-btns"><button class="sbtn pri" id="repNewSeed">🔄 새 시드로 다시 돌리기</button><button class="sbtn" id="repClose">닫기</button></div>`;
    $('#reportModal').classList.remove('hidden');
  }

  // ================= 녹화 =================
  toggleRecording() { if (this.state.recording) this.stopRecording(); else this.startRecording(); }
  startRecording() {
    const cv = this.activeCanvas();
    if (typeof MediaRecorder === 'undefined' || !cv.captureStream) { this.toastLocal('⚠️ 이 브라우저는 캔버스 녹화(MediaRecorder)를 지원하지 않는다'); return false; }
    try {
      const stream = cv.captureStream(30);
      const prefs = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
      const mime = prefs.find(m => MediaRecorder.isTypeSupported(m)) || '';
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 2500000 } : undefined);
      this.recChunks = []; this.recMime = rec.mimeType || mime || 'video/webm';
      rec.ondataavailable = e => { if (e.data && e.data.size) this.recChunks.push(e.data); };
      rec.onstop = () => {
        const blob = new Blob(this.recChunks, { type: this.recMime });
        const ext = this.recMime.includes('mp4') ? 'mp4' : 'webm';
        this.lastRecBlob = blob;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `draka-simlab-${this.sim.mapId}-${this.sim.seed}-${Date.now().toString(36)}.${ext}`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        this.toastLocal(`🎬 녹화 저장 완료 — ${ext.toUpperCase()} ${(blob.size / 1048576).toFixed(2)}MB 다운로드`);
        document.dispatchEvent(new CustomEvent('simlab:recorded', { detail: { size: blob.size, mime: this.recMime } }));
      };
      rec.start(500);
      this.mediaRec = rec; this.state.recording = true; this.recStart = Date.now(); this.state.recSec = 0;
      this.updateRecBtn();
      return true;
    } catch (err) { this.toastLocal('⚠️ 녹화 시작 실패: ' + err.message); return false; }
  }
  stopRecording() {
    if (!this.state.recording) return;
    this.state.recording = false;
    try { if (this.mediaRec && this.mediaRec.state !== 'inactive') this.mediaRec.stop(); } catch { /* noop */ }
    this.updateRecBtn();
    const rb = $('#recBadge'); if (rb) rb.classList.add('hidden');
  }

  // ================= 저장/재관전 (localStorage + JSON) =================
  loadRecords() { try { const a = JSON.parse(localStorage.getItem(LS_EXP) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }
  saveRecords() {
    const arr = this.records;
    for (let n = arr.length; n >= 1; n--) {
      try { localStorage.setItem(LS_EXP, JSON.stringify(arr.slice(0, n))); if (n < arr.length) this.records = arr.slice(0, n); return true; } catch { /* 용량 초과 → 오래된 것 삭제 후 재시도 */ }
    }
    try { localStorage.removeItem(LS_EXP); } catch { /* noop */ }
    return false;
  }
  buildRecord() {
    const s = this.sim; const st = s.snapshotStats();
    const rep = s.buildReport();
    return {
      id: this.currentRecordId || ('exp-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 900 + 100)),
      createdAt: Date.now(), title: `${MAPS[s.mapId].name} · ${s.presetName}`,
      mapId: s.mapId, seed: s.seed, days: s.totalDays, mode: s.mode, moral0: s.initialMoral ?? s.moral, presetName: s.presetName,
      snapshot: s.initialSnapshot || [], timeline: s.timeline.map(e => ({ t: e.t, type: e.type, payload: e.payload })),
      journal: s.journal.slice(-180).map(e => ({ day: e.day, kind: e.kind, text: e.text, personId: e.personId })),
      result: s.ended ? { reason: s.endInfo?.reason, reasonText: rep.reasonText, day: s.day, alive: st.alive, summary: st } : null,
      duration: s.time, dayAtSave: s.day,
    };
  }
  saveExperiment(auto = false) {
    if (this.state.replaying) { if (!auto) this.toastLocal('▶ 재관전 중에는 저장하지 않는다'); return null; }
    const rec = this.buildRecord();
    this.currentRecordId = rec.id;
    this.records = [rec, ...this.records.filter(r => r.id !== rec.id)].slice(0, 8);
    const ok = this.saveRecords();
    this.toastLocal(ok ? (auto ? '💾 종료 리포트를 저장된 실험에 자동 저장했다' : '💾 현재 실험 기록을 저장했다 — 🗂️ 저장에서 재관전 가능') : '⚠️ 저장 공간 부족 — 오래된 실험을 지우고 다시 시도하세요');
    if (this.isModalOpen('savedModal')) this.renderSaved();
    return rec;
  }
  deleteRecord(id) { this.records = this.records.filter(r => r.id !== id); if (this.currentRecordId === id) this.currentRecordId = null; this.saveRecords(); this.renderSaved(); }
  downloadJSON(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
  }
  exportCurrent() { const rec = this.buildRecord(); this.downloadJSON(`simlab-replay-${rec.mapId}-${rec.seed}.json`, rec); this.toastLocal('⬇ 현재 기록 JSON을 내보냈다'); }
  exportRecord(id) { const r = this.records.find(x => x.id === id); if (!r) return; this.downloadJSON(`simlab-replay-${r.mapId}-${r.seed}-${r.id}.json`, r); }
  importRecord(obj) {
    if (!obj || !MAPS[obj.mapId] || !Array.isArray(obj.snapshot) || !Array.isArray(obj.timeline)) throw new Error('리플레이 JSON 형식이 아니다');
    const rec = { ...obj, id: 'imp-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 900 + 100), createdAt: obj.createdAt || Date.now(), title: obj.title || `${MAPS[obj.mapId].name} · ${obj.presetName || MAPS[obj.mapId].preset}` };
    this.records = [rec, ...this.records.filter(r => r.id !== rec.id)].slice(0, 8);
    this.saveRecords(); if (this.isModalOpen('savedModal')) this.renderSaved();
    return rec;
  }
  openSaved() { $('#savedModal').classList.remove('hidden'); this.renderSaved(); }
  renderSaved() {
    const b = $('#savedBody'); const rs = this.records;
    b.innerHTML = `<div class="note" style="margin-top:0;margin-bottom:8px">현재 기기 저장 + 파일 내보내기 지원 (공용 서버 저장/공유 링크는 추후 Firebase 연결 시 활성화)</div>
      ${rs.length ? rs.map(r => `<div class="exp-row" data-exp="${esc(r.id)}">
        <div class="ex-main"><div class="ex-t">${esc(r.title)}</div><div class="ex-s">#${r.seed} · ${fmtDate(r.createdAt)} · ${r.result ? esc(r.result.reasonText) + ' (D' + r.result.day + ')' : '진행 중 D' + (r.dayAtSave || 1)} · 개입 ${r.timeline.length}건 · 일지 ${r.journal ? r.journal.length : 0}건</div></div>
        <div class="ex-btns"><button class="sbtn pri" data-exact="replay" data-id="${esc(r.id)}">▶ 재관전</button><button class="sbtn" data-exact="export" data-id="${esc(r.id)}">⬇ JSON</button><button class="sbtn" data-exact="delete" data-id="${esc(r.id)}">🗑 삭제</button></div></div>`).join('')
        : '<div class="dim">저장된 실험이 없다. 시뮬레이션 완료 시 자동 저장되거나, 하단 💾 기록 저장 버튼으로 저장된다.</div>'}
      <div class="note">리플레이 기록에는 시드·맵·초기 설정·인물 스냅샷·도덕 제약·개입/미션/상황 타임라인·핵심 사건 일지·결과 요약이 담긴다. 재관전은 같은 시드와 타임라인으로 시뮬을 다시 돌려 같은 결과를 재생한다.</div>`;
  }
  startReplay(id) {
    const rec = this.records.find(r => r.id === id); if (!rec) return false;
    this.closeModals(); this.stopRecording();
    this.state.mapId = rec.mapId; this.state.seed = rec.seed; this.state.mode = rec.mode; this.state.moral = rec.moral0 !== false;
    this.state.daysByMap[rec.mapId] = rec.days;
    this.resetSim({ mapId: rec.mapId, seed: rec.seed, days: rec.days, mode: rec.mode, moral: rec.moral0 !== false, snapshot: rec.snapshot, replay: { timeline: rec.timeline || [], idx: 0 }, replayEndT: rec.duration || 0, replayHasResult: !!rec.result, record: rec, keepPaused: false });
    this.llm.enabled = false;
    this.setSpeed(20); this.state.paused = false;
    this.setView('sim');
    this.updateReplayBanner();
    this.toastLocal(`▶ 재관전 시작 — ${rec.title} (#${rec.seed}) · 개입 ${rec.timeline.length}건 재생`);
    return true;
  }
  updateReplayBanner() {
    const b = $('#replayBanner'); const t = $('#replayText');
    if (!this.state.replaying) { b.classList.add('hidden'); return; }
    b.classList.remove('hidden');
    const rec = this.replayRecord; const s = this.sim;
    t.textContent = `▶ 재관전 중: ${rec ? rec.title : ''} #${s.seed} · D${Math.min(s.day, s.totalDays)} · 개입 ${s.replay ? Math.min(s.replay.idx, s.replay.timeline.length) + '/' + s.replay.timeline.length : 0}`;
  }
  stopReplay() { this.state.replaying = false; this.replayRecord = null; this.state.paused = false; this.setSpeed(1); this.updateReplayBanner(); this.resetSim({ mapId: this.state.mapId, seed: this.state.seed }); }

  // ================= 이벤트 바인딩 =================
  _bind() {
    $('#mapTabs').addEventListener('click', e => { const b = e.target.closest('button[data-map]'); if (b) this.switchMap(b.dataset.map); });
    $('#btnSeed').addEventListener('click', () => this.newSeed());
    $('#btnMoral').addEventListener('click', () => { this.sim.act('moral', { value: !this.sim.moral }); this.state.moral = this.sim.moral; this.updateHUD(); if (this.isModalOpen('settingsModal')) this.renderSettings(); });
    $('#btnPlay').addEventListener('click', () => this.togglePause());
    $('#speedSeg').addEventListener('click', e => { const b = e.target.closest('button[data-speed]'); if (b) this.setSpeed(+b.dataset.speed); });
    $('#viewTabs').addEventListener('click', e => { const b = e.target.closest('button[data-view]'); if (b) this.setView(b.dataset.view); });
    $('#btnSettings').addEventListener('click', () => this.openSettings());
    $('#btnSaved').addEventListener('click', () => this.openSaved());
    $('#stabBtns').addEventListener('click', e => { const b = e.target.closest('button[data-stab]'); if (b) this.setSettingsTab(b.dataset.stab); });
    $('#settingsBody').addEventListener('input', e => this.onSettingsInput(e));
    $('#settingsBody').addEventListener('change', e => { if (e.target.id === 'aiMoral') return this.onAiChange(e); this.onSettingsChange(e); });
    $('#settingsBody').addEventListener('click', e => this.onSettingsClick(e));
    $$('.mclose').forEach(b => b.addEventListener('click', () => $('#' + b.dataset.close).classList.add('hidden')));
    $$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.classList.add('hidden'); }));
    $('#interventions').addEventListener('click', e => { const b = e.target.closest('button[data-act]'); if (b) this.doIntervention(b.dataset.act); });
    $('#knockBox').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b) this.doIntervention('knock', b.dataset.k); });
    $('#btnRec').addEventListener('click', () => this.toggleRecording());
    const rseg = $('#renderSeg'); if (rseg) rseg.addEventListener('click', e => { const b = e.target.closest('button[data-rm]'); if (b && b.dataset.rm !== this.renderMode) this.setRenderMode(b.dataset.rm); });
    const cseg = $('#camSeg'); if (cseg) cseg.addEventListener('click', e => { const b = e.target.closest('button[data-cam]'); if (b) this.setCameraPreset(b.dataset.cam); });
    const bcr = $('#btnCamReset'); if (bcr) bcr.addEventListener('click', () => this.resetCamera());
    const blb = $('#btnLabels'); if (blb) blb.addEventListener('click', () => this.toggleLabels());
    const bfl = $('#btnFollow'); if (bfl) bfl.addEventListener('click', () => this.toggleFollow());
    $('#btnSaveRec').addEventListener('click', () => this.saveExperiment(false));
    $('#btnStopReplay').addEventListener('click', () => this.stopReplay());
    $('#btnExportCur').addEventListener('click', () => this.exportCurrent());
    $('#btnImport').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      try { const text = await f.text(); const rec = this.importRecord(JSON.parse(text)); this.toastLocal(`⬆ JSON 실험을 불러왔다 — ${rec.title}`); }
      catch (err) { this.toastLocal('⚠️ JSON 불러오기 실패: ' + err.message); }
      e.target.value = '';
    });
    $('#savedBody').addEventListener('click', e => {
      const b = e.target.closest('button[data-exact]'); if (!b) return;
      const id = b.dataset.id; const act = b.dataset.exact;
      if (act === 'replay') this.startReplay(id);
      else if (act === 'export') this.exportRecord(id);
      else if (act === 'delete') { if (b.dataset.confirm === '1') this.deleteRecord(id); else { b.dataset.confirm = '1'; b.textContent = '🗑 삭제 확인'; setTimeout(() => { if (b.isConnected) { b.dataset.confirm = ''; b.textContent = '🗑 삭제'; } }, 2500); } }
    });
    $('#reportBody').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'repNewSeed') { this.closeModals(); this.state.replaying = false; this.updateReplayBanner(); this.newSeed(); }
      else if (b.id === 'repClose') this.closeModals();
    });
    $('#journalList').addEventListener('click', e => { const r = e.target.closest('.jrow.link'); if (r && r.dataset.pid !== '') { this.openPerson(+r.dataset.pid); } });
    $('#miniFeed').addEventListener('click', e => { const r = e.target.closest('.jrow.link'); if (r && r.dataset.pid !== '') { this.openPerson(+r.dataset.pid); } });
    $('#peopleList').addEventListener('click', e => { const r = e.target.closest('.prow'); if (r) { this.openPerson(+r.dataset.pid); } });
    $('#peopleSearch').addEventListener('input', e => { this.state.search = e.target.value; box_sig = ''; this.renderPeopleList(); });
    $('#peopleAliveOnly').addEventListener('click', e => { this.state.aliveOnly = !this.state.aliveOnly; e.currentTarget.classList.toggle('on', this.state.aliveOnly); box_sig = ''; this.renderPeopleList(); });
    $('#personPanel').addEventListener('click', e => {
      if (e.target.closest('#ppClose')) { this.closePerson(); return; }
      if (e.target.closest('#ppEdit')) { const id = this.state.selectedId; this.state.editId = id; this.openSettings('people'); return; }
      if (e.target.closest('#ppMission')) { this.state.mScope = 'person'; this.openSettings('mission'); const sel = $('#mPerson'); if (sel) sel.value = String(this.state.selectedId); return; }
      if (e.target.closest('#ppAccuse')) {
        const id = this.state.selectedId; const tag = $('#ppAccTag') ? $('#ppAccTag').value : '';
        this.sim.act('intervention', { name: 'accuse', arg: { id, tag } });
        const p = this.sim.findPerson(id); const ok = !!(p && p.tags[tag] && p.tags[tag].on && p.revealed[tag]);
        this.state.lastAccOut = ok ? `✅ 적중! ${p.name}는 ‘${(ALL_TAGS.find(t => t.key === tag) || {}).label}’이었다` : `❌ 불일치 — ${p ? p.name : '?'}는 ‘${(ALL_TAGS.find(t => t.key === tag) || {}).label}’이(가) 아니다`;
        const o = $('#ppAccOut'); if (o) o.textContent = this.state.lastAccOut;
        this.renderPersonDyn();
        return;
      }
    });
    this.cv.addEventListener('click', e => {
      const r = this.cv.getBoundingClientRect(); const id = this.renderer.pick(this.sim, e.clientX - r.left, e.clientY - r.top);
      if (id != null) this.openPerson(id);
    });
    document.addEventListener('keydown', e => {
      if (e.target.matches('input, select, textarea')) return;
      if (e.code === 'Space') { e.preventDefault(); this.togglePause(); }
      else if (e.key === 'Escape') this.closeModals();
      else if ((e.key === 'r' || e.key === 'R') && this.renderMode === '3d' && !e.ctrlKey && !e.metaKey && !e.altKey) this.resetCamera();
    });
    window.addEventListener('resize', () => this.resizeCanvas());
  }
}

let box_sig = '';
