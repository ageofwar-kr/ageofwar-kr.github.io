// 시뮬레이션 코어 — 시계(고정틱), 일지, 속보, 미션, 상황, 별명, 통계, 타임라인(리플레이)
import { RNG } from './rng.js';
import { DAY_LEN, TICK, MAPS } from './data.js';
import { buildPool, decodePool, encodePool, giveNick, ALL_TAGS, newPersonFor } from './people.js';
import { CityWorld } from './world-city.js';
import { IslandWorld } from './world-island.js';
import { SubwayWorld } from './world-subway.js';

const WORLD_CLASS = { city: CityWorld, island: IslandWorld, subway: SubwayWorld };

export class Sim {
  constructor(hooks = {}) {
    this.hooks = hooks;
    this.entrySeq = 0;
    this.toastSeq = 0;
  }

  /** cfg: {mapId, seed, mode, moral, days, snapshot, replay} */
  reset(cfg) {
    this.mapId = cfg.mapId || 'city';
    this.seed = (cfg.seed >>> 0) || 1;
    this.mode = cfg.mode || 'hybrid';
    this.moral = cfg.moral !== false;
    this.totalDays = cfg.days || MAPS[this.mapId].days;
    this.presetName = cfg.presetName || MAPS[this.mapId].preset;

    this.rngWorld = new RNG((this.seed ^ 0x85ebca6b) >>> 0);
    this.rngSim = new RNG((this.seed ^ 0xc2b2ae35) >>> 0);

    if (cfg.snapshot && cfg.snapshot.length) this.people = decodePool(cfg.snapshot);
    else this.people = buildPool(this.mapId, new RNG((this.seed ^ 0x9e3779b1) >>> 0));
    this.initialMoral = this.moral; this.initialMode = this.mode;
    this.initialSnapshot = (cfg.snapshot && cfg.snapshot.length) ? cfg.snapshot : encodePool(this.people);
    this.initialDays = this.totalDays;

    this.time = 0; this.day = 1; this.ended = false; this.endInfo = null; this.acc = 0;
    this.journal = []; this.journalKeys = new Map();
    this.timeline = [];           // 유저 개입/미션/상황/편집 기록(리플레이용)
    this.replay = cfg.replay || null; // {timeline, idx}
    this.turningPoints = [];
    this.missions = [];
    this.missionSeq = 0;
    this.stats = { history: [] };
    this.counters = { rumorSpread: 0, conflicts: 0, conflictFreeDays: 0, betrayals: 0, thefts: 0, lies: 0, beliefs: 0, memes: 0, learns: 0, llmCalls: 0 };
    this.nickCount = 0;
    this.eventCooldown = {};
    this.dayEvents = 0;

    this.world = new WORLD_CLASS[this.mapId](this);
    this.world.init();
    // 초기 지표
    this.stats.history.push(this.snapshotStats());
  }

  // ---------- 시간 진행 ----------
  advance(simDelta) {
    this.acc = (this.acc || 0) + simDelta;
    let n = 0;
    while (this.acc >= TICK && n < 40) {
      this.acc -= TICK; n++;
      this.tick();
      if (this.ended) break;
    }
    if (n >= 40) this.acc = 0;
    return n;
  }

  tick() {
    if (this.ended) return;
    if (this.replay) this._applyReplayDue();
    const prevDay = this.day;
    this.world.tick(TICK);
    if (this.ended) return;
    this.time = Math.round((this.time + TICK) * 1000) / 1000;
    const d = Math.floor(this.time / DAY_LEN) + 1;
    if (d !== prevDay) { this.day = d; this._onNewDay(); }
  }

  _applyReplayDue() {
    const rp = this.replay;
    while (rp.idx < rp.timeline.length && rp.timeline[rp.idx].t <= this.time + 1e-6) {
      const e = rp.timeline[rp.idx++];
      try { this._applyAction(e.type, e.payload, true); } catch (err) { console.warn('replay apply', err); }
    }
  }

  _onNewDay() {
    this.dayEvents = 0;
    // 통계 기록
    this.stats.history.push(this.snapshotStats());
    if (this.stats.history.length > 400) this.stats.history.shift();
    this.world.onNewDay();
    this.evaluateMissions();
    if (this.day > this.totalDays && !this.ended) this.finish('completed');
    if (this.hooks.onDay) this.hooks.onDay(this);
  }

  // ---------- 일지/속보/전환점 ----------
  emit(kind, text, opts = {}) {
    if (!text) return;
    const day = this.day;
    const key = opts.key || (kind + '|' + text);
    const last = this.journalKeys.get(key);
    const perDay = opts.perDay ?? 2;
    if (!opts.always && last && last.day === day && last.n >= perDay) return;
    this.journalKeys.set(key, { day, n: last && last.day === day ? last.n + 1 : 1 });
    if (this.journalKeys.size > 800) { this.journalKeys.clear(); this.journalKeys.set(key, { day, n: 1 }); }
    const entry = {
      id: ++this.entrySeq, t: this.time, day, kind: kind || 'info', text,
      personId: opts.personId ?? null, focus: opts.focus || null,
    };
    this.journal.push(entry);
    if (this.journal.length > 600) this.journal.shift();
    if (opts.toast) this.toast(text, { kind, personId: opts.personId, focus: opts.focus, title: opts.title, cooldownKey: opts.cooldownKey });
    if (opts.weight) this.addTurning(text, opts.weight);
    if (this.hooks.onJournal) this.hooks.onJournal(entry);
  }

  toast(text, opts = {}) {
    const t = { id: ++this.toastSeq, text, kind: opts.kind || 'info', personId: opts.personId ?? null, focus: opts.focus || null, title: opts.title || '', cooldownKey: opts.cooldownKey || '', wall: Date.now() };
    if (this.hooks.onToast) this.hooks.onToast(t);
  }

  addTurning(text, weight = 1) {
    const last = this.turningPoints[this.turningPoints.length - 1];
    if (last && last.day === this.day && last.text === text) return;
    this.turningPoints.push({ day: this.day, time: this.time, text, weight });
    if (this.turningPoints.length > 120) { // 중요도 기준 정리
      this.turningPoints.sort((a, b) => b.weight - a.weight);
      this.turningPoints.length = 90;
    }
  }

  onNick(p, nick, reason) {
    this.nickCount++;
    this.emit('nick', `🪪 별명 획득: ${p.name} → ‘${nick}’ (${reason})`, { key: 'nick|' + p.id, perDay: 3, personId: p.id, always: true, weight: 1.2 });
    if (this.hooks.onPersonChange) this.hooks.onPersonChange(p);
  }

  // ---------- 인물 도우미 ----------
  alive() { return this.people.filter(p => p.alive); }
  findPerson(id) { return this.people.find(p => p.id === id) || null; }
  countAlive() { let n = 0; for (const p of this.people) if (p.alive) n++; return n; }
  /** 도덕 제약에 따른 위험 행동 배율(ON=1, OFF=3.2) */
  moralMul() { return this.moral ? 1 : 3.2; }

  // ---------- 유저 액션(타임라인 기록) ----------
  act(type, payload) {
    if (this.ended) return;
    this.timeline.push({ t: this.time, type, payload });
    this._applyAction(type, payload, false);
  }

  _applyAction(type, payload, isReplay) {
    if (type === 'event') this.world.situation(payload.id, payload);
    else if (type === 'mission') this.addMission(payload, isReplay);
    else if (type === 'moral') this.setMoral(payload.value, isReplay);
    else if (type === 'intervention') this.world.action(payload.name, payload.arg, isReplay);
    else if (type === 'personEdit') this._applyPersonEdit(payload.id, payload.patch);
    else if (type === 'mode') { this.mode = payload.value; if (this.hooks.onMode) this.hooks.onMode(this.mode); }
    else if (type === 'days') { this.totalDays = payload.value; }
    else if (type === 'groupBatch') this._applyGroupBatch(payload);
  }

  // ---------- 그룹 한 방 배치(타임라인 기록) ----------
  applyGroupBatch(cfg) {
    const payload = { cfg: { ...cfg }, rows: [] };
    const need = Math.max(0, (cfg.total || this.people.length) - this.people.length);
    for (let i = 0; i < need; i++) {
      const p = newPersonFor(this, this.people.length + i);
      payload.rows.push(encodePool([p])[0]);
    }
    this.act('groupBatch', payload);
    return payload;
  }
  _applyGroupBatch(payload) {
    const { cfg, rows } = payload; const rng = this.rngSim;
    const total = Math.max(2, Math.min(600, cfg.total | 0));
    while (this.people.length > total) this.people.pop();
    for (const row of rows || []) {
      if (this.people.length >= total) break;
      const p = decodePool([row])[0]; p.id = this.people.length;
      p.nick = ''; p.nickReason = ''; p.llmThought = ''; p.llmLine = '';
      this.world.placeNew(p, p.id);
      this.people.push(p);
    }
    const n = this.people.length;
    // 성별 비율
    const maleN = Math.round(n * Math.max(0, Math.min(100, cfg.malePct ?? 50)) / 100);
    const ordG = rng.shuffle(this.people.map((_, i) => i));
    ordG.forEach((idx, k) => { this.people[idx].gender = k < maleN ? 'M' : 'F'; });
    // 직업 배치
    const jobN = Math.max(0, Math.min(n, cfg.jobN | 0));
    if (cfg.job && jobN > 0) {
      const ordJ = rng.shuffle(this.people.map((_, i) => i));
      for (let k = 0; k < jobN; k++) {
        const p = this.people[ordJ[k]]; p.job = cfg.job;
        if (this.mapId === 'city') p.role = p.job === '군인' ? 'soldier' : p.job === '경찰관' ? 'police' : 'civilian';
      }
    }
    // 숨김 태그 수량 배치
    const setHidden = (key, count) => {
      const c = Math.max(0, Math.min(n, count | 0));
      const ord = rng.shuffle(this.people.map((_, i) => i));
      for (let k = 0; k < n; k++) {
        const p = this.people[ord[k]]; const g = p.tags[key] || (p.tags[key] = { on: false, level: 50, hidden: false });
        if (k < c) {
          g.on = true; g.level = 100; g.hidden = true;
          if (key === 'obsess100') p.traits.obsession = 100;
          if (key === 'killer') { p.traits.aggression = Math.max(85, p.traits.aggression); p.traits.kindness = Math.min(30, p.traits.kindness); }
          if (key === 'traitor') { p.traits.honesty = Math.min(30, p.traits.honesty); p.traits.selfish = Math.max(70, p.traits.selfish); }
          if (key === 'thief') p.traits.honesty = Math.min(35, p.traits.honesty);
        } else { g.on = false; g.hidden = false; }
      }
    };
    if (cfg.excon !== undefined) setHidden('excon', cfg.excon);
    if (cfg.traitor !== undefined) setHidden('traitor', cfg.traitor);
    if (cfg.thief !== undefined) setHidden('thief', cfg.thief);
    if (cfg.killer !== undefined) setHidden('killer', cfg.killer);
    if (cfg.obsess100 !== undefined) setHidden('obsess100', cfg.obsess100);
    if (this.hooks.onPeopleChange) this.hooks.onPeopleChange();
    if (this.hooks.onGroupApplied) this.hooks.onGroupApplied(cfg);
    this.emit('sys', `🧩 그룹 배치: 총 ${n}명 · 남 ${maleN}/여 ${n - maleN}${cfg.job && jobN ? ` · ${cfg.job} ${jobN}명` : ''}${cfg.excon !== undefined ? ` · 전과자(숨김) ${cfg.excon}` : ''}${cfg.traitor !== undefined ? ` · 배신자 ${cfg.traitor}` : ''}${cfg.thief !== undefined ? ` · 도둑 ${cfg.thief}` : ''}${cfg.killer !== undefined ? ` · 위험인물 ${cfg.killer}` : ''}${cfg.obsess100 !== undefined ? ` · 집착100 ${cfg.obsess100}` : ''}`, { key: 'groupbatch', perDay: 9, always: true, toast: true, title: '그룹 배치', weight: 1.4 });
  }

  setMoral(v, isReplay) {
    this.moral = !!v;
    this.emit('sys', this.moral ? '⚖️ 도덕 제약 ON — 배신·도둑질·독점·거짓말·냉혹한 선택 빈도가 낮아진다' : '⚖️ 도덕 제약 OFF — 배신·도둑질·독점·거짓말·냉혹한 생존 선택 빈도가 크게 증가한다', { key: 'moral', perDay: 5, always: true, toast: !isReplay, title: '도덕 제약', weight: 1.5 });
    if (this.hooks.onMoral) this.hooks.onMoral(this.moral);
  }

  _applyPersonEdit(id, patch) {
    const p = this.findPerson(id);
    if (!p) return;
    if (patch.name !== undefined) p.name = patch.name;
    if (patch.age !== undefined) p.age = Math.max(1, Math.min(120, patch.age | 0));
    if (patch.gender !== undefined) p.gender = patch.gender;
    if (patch.job !== undefined) p.job = patch.job;
    if (patch.needs) for (const k of Object.keys(patch.needs)) p.needs[k] = Math.max(1, Math.min(100, patch.needs[k] | 0));
    if (patch.traits) for (const k of Object.keys(patch.traits)) p.traits[k] = Math.max(1, Math.min(100, patch.traits[k] | 0));
    if (patch.tags) for (const k of Object.keys(patch.tags)) { const g = p.tags[k] || (p.tags[k] = { on: false, level: 50, hidden: false }); Object.assign(g, patch.tags[k]); }
    if (this.hooks.onPersonChange) this.hooks.onPersonChange(p);
    if (this.hooks.onPeopleChange) this.hooks.onPeopleChange();
  }

  /** 인물 편집(타임라인 기록 포함) */
  editPerson(id, patch) { this.act('personEdit', { id, patch }); }

  // ---------- 미션 ----------
  addMission(cfg, isReplay) {
    const m = {
      id: ++this.missionSeq, type: cfg.type, scope: cfg.scope || 'all', targetIds: cfg.targetIds || [],
      group: cfg.group || null, text: cfg.text || '', note: cfg.note || '',
      createdAtDay: this.day, progress: 0, status: 'active', result: '',
    };
    // 중복 방지(같은 타입·대상·텍스트가 이미 활성)
    const dup = this.missions.find(x => x.status === 'active' && x.type === m.type && x.text === m.text && x.scope === m.scope && JSON.stringify(x.targetIds) === JSON.stringify(m.targetIds));
    if (dup) return dup;
    this.missions.push(m);
    const scopeTxt = m.scope === 'all' ? '전체' : m.scope === 'group' ? ('집단:' + (this.groupLabel(m.group))) : ('인물 ' + m.targetIds.map(id => { const p = this.findPerson(id); return p ? p.name : '#' + id; }).join(', '));
    this.emit('mission', `🎯 미션 부여 [${scopeTxt}] ${this.missionLabel(m.type)}${m.type === 'custom' ? ' — ' + m.text : ''}`, { key: 'mission|' + m.id, perDay: 5, always: true, toast: !isReplay, title: '미션 부여', focus: m.targetIds.length ? { personId: m.targetIds[0] } : null });
    this.evaluateMissions();
    if (this.hooks.onMissions) this.hooks.onMissions(this.missions);
    return m;
  }

  missionLabel(type) {
    return ({ survive100: '100일 생존', monopolize: '자원 독점', protect: '특정 인물 보호', escape: '탈출구 찾기', order: '질서 유지', rumor: '소문 전파', custom: '직접 임무' })[type] || type;
  }
  groupLabel(g) {
    if (!g) return '—';
    if (g.by === 'job') return g.value + ' 직업군';
    if (g.by === 'tag') return g.value + ' 태그';
    return '집단';
  }
  groupMembers(g) {
    if (!g) return [];
    if (g.by === 'job') return this.people.filter(p => p.alive && p.job === g.value);
    if (g.by === 'tag') return this.people.filter(p => p.alive && p.tags[g.value] && p.tags[g.value].on);
    return [];
  }
  missionTargets(m) {
    if (m.scope === 'all') return this.alive();
    if (m.scope === 'group') return this.groupMembers(m.group);
    return m.targetIds.map(id => this.findPerson(id)).filter(Boolean);
  }

  evaluateMissions() {
    if (!this.missions.length) return;
    let changed = false;
    for (const m of this.missions) {
      if (m.status !== 'active') continue;
      let r = { progress: 0, status: 'active', result: '' };
      try { r = this.world.checkMission(m) || r; } catch { /* noop */ }
      m.progress = Math.max(0, Math.min(100, Math.round(r.progress)));
      m.result = r.result || m.result;
      if (r.status === 'done' || r.status === 'failed') {
        m.status = r.status; changed = true;
        this.emit(r.status === 'done' ? 'good' : 'warn', `${r.status === 'done' ? '✅ 미션 달성' : '❌ 미션 실패'} — ${this.missionLabel(m.type)}${m.text && m.type === 'custom' ? ' (' + m.text + ')' : ''}${m.result ? ' · ' + m.result : ''}`, { key: 'mres|' + m.id, perDay: 5, always: true, toast: true, title: '미션 결과', weight: r.status === 'done' ? 2 : 1.4 });
      }
      if (this.ended && m.status === 'active') { m.status = r.status === 'done' ? 'done' : 'active'; }
    }
    if (changed && this.hooks.onMissions) this.hooks.onMissions(this.missions);
  }

  // ---------- 통계 ----------
  snapshotStats() { return Object.assign({ day: this.day, t: this.time }, this.world.stats()); }

  // ---------- 종료 ----------
  finish(reason) {
    if (this.ended) return;
    this.ended = true;
    this.endInfo = { reason, day: this.day, t: this.time, ...(this.world.endSummary ? this.world.endSummary() : {}) };
    this.evaluateMissions();
    const rep = this.buildReport();
    this.emit('sys', reason === 'completed' ? `🏁 ${this.totalDays}일 완료 — 시뮬레이션 종료` : `🏁 시뮬레이션 종료: ${rep.reasonText}`, { key: 'finish', perDay: 99, always: true, weight: 3 });
    if (this.hooks.onEnd) this.hooks.onEnd(rep, reason);
  }

  buildReport() {
    const w = this.world;
    const reasonText = ({ completed: `${this.totalDays}일 완료`, extinct: '전멸', rescued: '구조 성공', escaped: '탈출 성공', flooded: '침수로 종말', collapse: '붕괴' })[this.endInfo?.reason] || (this.endInfo?.reason || '종료');
    const summary = Object.assign({}, this.snapshotStats(), this.endInfo?.summary || {});
    // 전환점 Top 5
    const tps = [...this.turningPoints].sort((a, b) => (b.weight - a.weight) || (a.time - b.time)).slice(0, 5);
    // 주목 인물: 살아남은 사람 중 별명/태그/특성 상위 (전멸 시 별명 보유자로 대체)
    let notable = (w.notable ? w.notable() : []).slice(0, 6);
    if (!notable.length) notable = this.people.filter(p => p.nick).slice(0, 6).map(p => ({ id: p.id, name: p.name, nick: p.nick, job: p.job, alive: p.alive, note: (p.alive ? '생존 · ' : `사망 D${p.deathDay} · `) + (p.nickReason || '') }));
    // 숨김 정체 공개
    const reveals = [];
    for (const p of this.people) {
      for (const t of ALL_TAGS) {
        const g = p.tags[t.key];
        if (g && g.on && g.hidden && !p.revealed[t.key]) {
          p.revealed[t.key] = true;
          reveals.push({ id: p.id, name: p.name, tag: t.label, level: g.level, alive: p.alive, job: p.job });
        }
      }
    }
    return {
      mapId: this.mapId, seed: this.seed, presetName: this.presetName, reason: this.endInfo?.reason, reasonText,
      day: this.day, totalDays: this.totalDays, mode: this.mode, moral: this.moral,
      summary, turningPoints: tps, notable, reveals,
      missions: this.missions.map(m => ({ label: this.missionLabel(m.type), text: m.text, status: m.status, progress: m.progress, result: m.result })),
      statsHistory: this.stats.history.slice(-400),
    };
  }
}
