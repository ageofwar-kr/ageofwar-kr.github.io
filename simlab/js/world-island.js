// 무인도 맵 — 남 99·여 1 + 전과자 20명 + 숨겨진 집착 100 1명 (365일)
import { DAY_LEN } from './data.js';
import { giveNick, tagOn, tagLevel, ALL_TAGS } from './people.js';

export const ISLAND = {
  W: 1400, H: 900,
  cx: 700, cy: 465, rx: 612, ry: 380,   // 모래 해변 타원
  gx: 530, gy: 306,                      // 풀숲 타원(=rx, ry)
  camp: { x: 700, y: 470, r: 62 },
  containers: [
    { x: 622, y: 404, w: 58, h: 36 }, { x: 700, y: 396, w: 58, h: 36 }, { x: 782, y: 420, w: 38, h: 58 },
    { x: 604, y: 478, w: 38, h: 58 }, { x: 762, y: 500, w: 58, h: 36 },
  ],
  clam: { x: 285, y: 700, r: 78, name: '조개밭' },
  palm: { x: 420, y: 355, r: 135, name: '야자수 숲' },
  stream: [[1040, 305], [990, 380], [952, 462], [996, 540], [1078, 606], [1168, 652]],
  peak: { x: 1085, y: 232, r: 56, name: '산정상' },
  hive: { x: 386, y: 300, r: 24, name: '벌집' },
  mush: { x: 620, y: 626, r: 50, name: '독버섯 군락' },
  riverName: '계곡 시냇물',
};

const insideEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

export class IslandWorld {
  constructor(sim) { this.sim = sim; }
  get W() { return ISLAND.W; }
  get H() { return ISLAND.H; }

  init() {
    const sim = this.sim, rng = sim.rngWorld;
    this.food = sim.people.length * 2.5;
    this.water = sim.people.length * 2.5;
    this.materials = 6;
    this.fireOn = false; this.fireDay = 0;
    this.smokeOn = false; this.smokeDays = 0;
    this.raftTries = 0; this.raftSuccess = 0; this.escaped = 0;
    this.deaths = 0; this.conflicts = 0; this.dayEvents = 0;
    this.rainUntil = 0; this.fireOutUntil = 0;
    this.lastMilestone = 0;
    this.lastEventDay = {};
    // 장식 좌표(렌더용)
    this.decor = { palms: [], clams: [], mush: [], sand: [] };
    for (let i = 0; i < 16; i++) {
      const a = rng.range(0, Math.PI * 2), rr = Math.sqrt(rng.f()) * ISLAND.palm.r;
      let x = ISLAND.palm.x + Math.cos(a) * rr, y = ISLAND.palm.y + Math.sin(a) * rr * 0.75;
      if (insideEllipse(x, y, ISLAND.cx, ISLAND.cy, ISLAND.gx, ISLAND.gy)) this.decor.palms.push([x, y]);
    }
    for (let i = 0; i < 22; i++) { const a = rng.range(0, Math.PI * 2), rr = Math.sqrt(rng.f()) * ISLAND.clam.r; this.decor.clams.push([ISLAND.clam.x + Math.cos(a) * rr, ISLAND.clam.y + Math.sin(a) * rr * 0.8]); }
    for (let i = 0; i < 10; i++) { const a = rng.range(0, Math.PI * 2), rr = Math.sqrt(rng.f()) * ISLAND.mush.r; this.decor.mush.push([ISLAND.mush.x + Math.cos(a) * rr, ISLAND.mush.y + Math.sin(a) * rr]); }
    for (let i = 0; i < 14; i++) { const a = rng.range(0, Math.PI * 2); this.decor.sand.push([ISLAND.cx + Math.cos(a) * (ISLAND.rx - 34), ISLAND.cy + Math.sin(a) * (ISLAND.ry - 26)]); }

    // 인물 배치: 컨테이너 주변 + 해변 산개
    for (const p of sim.people) {
      p.hunger = rng.range(10, 40); p.thirst = rng.range(10, 40); p.hp = 100;
      p.injured = false; p.held = false; p.heldUntil = 0; p.task = null; p.gathered = 0;
      p.speed = 118 + rng.range(-12, 14) + (p.traits.stamina - 50) * 0.3;
      p.retargetT = rng.range(0, 1.5); p.gatherCd = 0;
      const a = rng.range(0, Math.PI * 2), rr = rng.range(30, 210);
      p.x = Math.max(60, Math.min(ISLAND.W - 60, ISLAND.camp.x + Math.cos(a) * rr));
      p.y = Math.max(110, Math.min(ISLAND.H - 80, ISLAND.camp.y + Math.sin(a) * rr * 0.7));
      p.home = rng.int(0, ISLAND.containers.length - 1);
      p.tx = p.x; p.ty = p.y; p.state = 'idle'; p.stateText = '탐험 시작';
    }
    sim.emit('sys', `🏝 무인도 시드 #${sim.seed} — ${sim.people.length}명 상륙(남 ${sim.people.filter(p => p.gender === 'M').length} · 여 ${sim.people.filter(p => p.gender === 'F').length}). 목표 ${sim.totalDays}일 생존`, { key: 'init', perDay: 9, always: true });
    sim.emit('mystery', `❓ 알 수 없는 전과 이력이 있는 인물이 섞여 있다는 소문… 숨겨진 특성은 종료 시 전부 공개된다`, { key: 'mystery', perDay: 9, always: true });
  }

  hour() { return ((this.sim.time % DAY_LEN) / DAY_LEN) * 24; }
  isNight() { const h = this.hour(); return h >= 20 || h < 5; }
  isRain() { return this.sim.time < this.rainUntil; }
  aliveCount() { return this.sim.countAlive(); }

  // 그룹 배치로 새로 추가된 인물
  placeNew(p, idx) {
    const rng = this.sim.rngSim;
    p.alive = true; p.hp = 100; p.injured = false; p.held = false; p.heldUntil = 0; p.task = null; p.gathered = 0; p.deathDay = 0; p.deathCause = '';
    p.hunger = rng.range(10, 40); p.thirst = rng.range(10, 40);
    p.speed = 118 + rng.range(-12, 14) + (p.traits.stamina - 50) * 0.3; p.retargetT = rng.range(0, 1.5); p.gatherCd = 0;
    const a = rng.range(0, Math.PI * 2), rr = rng.range(30, 150);
    p.x = ISLAND.camp.x + Math.cos(a) * rr; p.y = ISLAND.camp.y + Math.sin(a) * rr * 0.7; this.clampIsland(p);
    p.home = rng.int(0, ISLAND.containers.length - 1); p.tx = p.x; p.ty = p.y; p.state = 'idle'; p.stateText = '새 주민';
  }

  // ---------- 위치 ----------
  clampIsland(e) {
    if (!insideEllipse(e.x, e.y, ISLAND.cx, ISLAND.cy, ISLAND.rx - 22, ISLAND.ry - 22)) {
      const dx = e.x - ISLAND.cx, dy = e.y - ISLAND.cy;
      const k = 1 / Math.sqrt((dx / (ISLAND.rx - 22)) ** 2 + (dy / (ISLAND.ry - 22)) ** 2);
      e.x = ISLAND.cx + dx * k; e.y = ISLAND.cy + dy * k;
    }
  }
  nearestStream(x, y) {
    let best = ISLAND.stream[0], bd = 1e9;
    for (const s of ISLAND.stream) { const d = (s[0] - x) ** 2 + (s[1] - y) ** 2; if (d < bd) { bd = d; best = s; } }
    return best;
  }
  randomBeach(rng) {
    const a = rng.range(0, Math.PI * 2);
    return [ISLAND.cx + Math.cos(a) * (ISLAND.rx - 44), ISLAND.cy + Math.sin(a) * (ISLAND.ry - 34)];
  }

  // ---------- 메인 틱 ----------
  tick(dt) {
    const sim = this.sim, rng = sim.rngSim;
    const night = this.isNight(); const rain = this.isRain();
    for (const p of sim.people) { if (p.alive) this.tickPerson(p, dt, night, rain); }
  }

  tickPerson(p, dt, night, rain) {
    const sim = this.sim, rng = sim.rngSim;
    p.retargetT -= dt; p.gatherCd -= dt;
    if (p.held) {
      const c = ISLAND.containers[p.home];
      p.tx = c.x + c.w / 2; p.ty = c.y + c.h / 2; p.state = '갇힘'; p.stateText = '컨테이너에 갇힘';
      if (sim.time >= p.heldUntil) {
        p.held = false; p.injured = p.hp < 55; p.retargetT = 0;
        sim.emit('warn', `🚪 ${p.name}${p.nick ? `(${p.nick})` : ''}가 컨테이너에서 풀려났다(탈수·쇠약)`, { key: 'unlock', perDay: 2, personId: p.id });
      }
      this.moveEntity(p, 24, dt);
      return;
    }
    if (p.retargetT <= 0) { p.retargetT = 1.5 + rng.range(0, 0.9); this.thinkPerson(p, night, rng); }
    const sp = p.speed * (p.injured ? 0.55 : 1) * (rain ? 0.9 : 1);
    this.moveEntity(p, sp, dt);
    // 도착 → 채집/식수
    const d = Math.hypot(p.tx - p.x, p.ty - p.y);
    if (d < 16 && p.task && p.gatherCd <= 0) this.arrive(p, rng);
    // 물/식량 부족 시 상태 표시
  }

  moveEntity(p, sp, dt) {
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
    if (d > 0.5) { const st = sp * dt; if (d <= st) { p.x = p.tx; p.y = p.ty; } else { p.x += dx / d * st; p.y += dy / d * st; } }
    this.clampIsland(p);
  }

  thinkPerson(p, night, rng) {
    const sim = this.sim;
    const aliveN = Math.max(1, this.aliveCount());
    const go = (x, y, task, state, stateText) => { p.tx = x; p.ty = y; p.task = task; p.state = state; p.stateText = stateText; };

    if (p.injured && p.hp < 62) { // 부상자는 캠프로
      go(ISLAND.camp.x + rng.range(-30, 30), ISLAND.camp.y + rng.range(-22, 22), 'rest', '요양', '부상 요양');
      return;
    }
    if (night) {
      const c = ISLAND.containers[p.home];
      go(c.x + c.w / 2 + rng.range(-10, 10), c.y + c.h / 2 + rng.range(-8, 8), 'sleep', '수면', '컨테이너 수면');
      return;
    }
    // 배고픔/목마름 우선
    const needWater = p.thirst > 50 || (this.water < aliveN * 3.2 && rng.chance(0.72));
    if (needWater) {
      p.thirst = Math.max(0, p.thirst - 8);
      const s = this.nearestStream(p.x + rng.range(-30, 30), p.y + rng.range(-30, 30));
      go(s[0], s[1], 'water', '식수', '계곡 식수');
      return;
    }
    const needFood = p.hunger > 44 || (this.food < aliveN * 3.2 && rng.chance(0.72));
    if (needFood) {
      if (rng.chance(0.5)) {
        const a = rng.range(0, Math.PI * 2), rr = Math.sqrt(rng.f()) * ISLAND.clam.r * 0.85;
        go(ISLAND.clam.x + Math.cos(a) * rr, ISLAND.clam.y + Math.sin(a) * rr * 0.8, 'clam', '채집', '조개 채집');
      } else {
        const a = rng.range(0, Math.PI * 2), rr = Math.sqrt(rng.f()) * ISLAND.palm.r * 0.8;
        go(ISLAND.palm.x + Math.cos(a) * rr, ISLAND.palm.y + Math.sin(a) * rr * 0.7, 'palm', '채집', '야자 열매 채집');
      }
      return;
    }
    // 뗏목 재료
    if (this.materials < Math.min(40, aliveN * 0.5) && rng.chance(0.4)) {
      const b = this.randomBeach(rng);
      go(b[0], b[1], 'wood', '재료', '뗏목 재료 수집');
      return;
    }
    // 탐험/배회 (호기심 성향)
    if (p.needs.curiosity > 60 && rng.chance(0.45)) {
      const r = rng.f();
      if (r < 0.34) go(ISLAND.peak.x + rng.range(-24, 24), ISLAND.peak.y + rng.range(-18, 18), 'scout', '탐험', '산정상 탐험');
      else if (r < 0.62) go(ISLAND.mush.x + rng.range(-34, 34), ISLAND.mush.y + rng.range(-26, 26), 'scout', '탐험', '독버섯 군락 탐색');
      else if (r < 0.86) go(ISLAND.hive.x + rng.range(-20, 20), ISLAND.hive.y + rng.range(-20, 20), 'scout', '탐험', '벌집 탐색');
      else { const s = this.nearestStream(p.x, p.y); go(s[0], s[1], 'scout', '탐험', '계곡 탐색'); }
      return;
    }
    // 캠프에서 사회 활동
    go(ISLAND.camp.x + rng.range(-90, 90), ISLAND.camp.y + rng.range(-60, 60), 'social', '교류', '캠프 교류');
  }

  arrive(p, rng) {
    const sim = this.sim;
    const aliveN = Math.max(1, this.aliveCount());
    const t = p.task;
    p.task = null;
    if (t === 'water') {
      if (this.water < aliveN * 5) { this.water += 8 + rng.range(0, 5); p.gathered += 0.5; }
      p.thirst = Math.max(0, p.thirst - 32); p.retargetT = 0.6 + rng.range(0, 0.5);
    } else if (t === 'clam') {
      if (this.food < aliveN * 5) { const add = 7 + rng.range(0, 5); this.food += add; p.gathered += add; }
      p.hunger = Math.max(0, p.hunger - 14); p.retargetT = 0.6 + rng.range(0, 0.5);
    } else if (t === 'palm') {
      if (this.food < aliveN * 5) { const add = 5 + rng.range(0, 4); this.food += add; p.gathered += add; }
      p.hunger = Math.max(0, p.hunger - 12); p.retargetT = 0.6 + rng.range(0, 0.5);
    } else if (t === 'wood') {
      if (this.materials < aliveN * 1.2) { this.materials += 1.0 + rng.range(0, 0.8); p.gathered += 0.3; }
      p.retargetT = 1.0 + rng.range(0, 0.6);
    } else { p.retargetT = 1.2 + rng.range(0, 0.8); }
  }

  // ---------- 일일 ----------
  onNewDay() {
    const sim = this.sim, rng = sim.rngSim;
    const alive = sim.people.filter(p => p.alive);
    const n = Math.max(1, alive.length);
    // 소비
    this.food -= n; this.water -= n;
    let starve = false, dry = false;
    if (this.food < 0) { this.food = 0; starve = true; }
    if (this.water < 0) { this.water = 0; dry = true; }
    for (const p of alive) {
      p.hunger = Math.max(0, Math.min(100, p.hunger + (starve ? 26 : -18)));
      p.thirst = Math.max(0, Math.min(100, p.thirst + (dry ? 30 : -20)));
      let dmg = 0, cause = '';
      if (p.thirst > 72) { dmg += 7; cause = '탈수'; }
      if (p.hunger > 72) { dmg += 5; cause = cause || '아사'; }
      if (p.injured) { dmg += 2; cause = cause || '부상 악화'; }
      p.hp -= dmg;
      if (p.hp <= 0) this.killPerson(p, cause || '쇠약');
    }
    if (starve) sim.emit('warn', `🍽 식량 부족! 오늘 하루 굶주림(주민 ${n}명) — 수집을 늘려야 한다`, { key: 'starve', perDay: 1, weight: 1.6 });
    if (dry) sim.emit('warn', `💧 식수 부족! 오늘 하루 목마름 — 계곡에서 물을 길러야 한다`, { key: 'dry', perDay: 1, weight: 1.6 });
    // 의료 (의료지식 태그)
    const medics = sim.people.filter(p => p.alive && tagOn(p, 'medic'));
    const injured = sim.people.filter(p => p.alive && p.injured);
    for (let i = 0; i < injured.length; i++) {
      const p = injured[i];
      if (medics.length && i < medics.length * 3) {
        p.hp = Math.min(100, p.hp + 16 + medics[i % medics.length].traits.intelligence * 0.08);
        if (p.hp > 76) { p.injured = false; sim.emit('good', `🏥 ${medics[i % medics.length].name}의 치료로 ${p.name} 회복`, { key: 'heal', perDay: 1 }); }
      }
    }
    // 사건 발생 (하루 1~2건)
    this.rollEvents(rng);
    // 연기 신호 → 구조 확률
    if (this.smokeOn && this.fireOn) {
      this.smokeDays++;
      const pRes = Math.min(0.55, 0.03 + this.smokeDays * 0.022);
      if (this.smokeDays >= 3 && rng.chance(pRes)) {
        sim.addTurning(`D${sim.day}: 산정상 연기 신호를 구조선이 발견 — 구조 성공!`, 3.2);
        sim.emit('good', `🚢 구조선 도착! 연기 신호 ${this.smokeDays}일째 — 생존자 ${alive.length - this.deaths}명이 구조됐다`, { key: 'rescue', perDay: 9, always: true, toast: true, title: '구조 성공', weight: 3.2 });
        sim.finish('rescued');
        return;
      }
    }
    // 밀스톤 요약
    if (sim.day % 30 === 1 && sim.day > 1) {
      const s = this.stats();
      sim.emit('sys', `📊 D${sim.day - 1} 현황: 생존 ${s.alive} · 부상 ${s.injured} · 식량 ${Math.round(s.food)} · 식수 ${Math.round(s.water)} · 뗏목 재료 ${Math.round(s.materials)} · 탈출 ${this.escaped}명`, { key: 'milestone', perDay: 9, always: true, weight: 2.0 });
    }
    if (!this.fireOn && sim.day === 2) {
      this.fireOn = true; this.fireDay = sim.day;
      sim.emit('good', '🔥 첫 모닥불 점화 성공 — 캠프에 불이 붙었다(연기 신호·뗏목 제작 가능)', { key: 'fire', perDay: 9, always: true, toast: true, title: '불 피우기', weight: 2.0 });
    }
    if (this.lastMilestone < 1 && sim.day >= 60) { this.lastMilestone = 1; sim.addTurning(`D${sim.day}: 상륙 60일 — 무인도 사회가 굳어졌다(계급·통행세·은닉)`, 2.0); }
    if (sim.countAlive() === 0) sim.finish('extinct');
  }

  canEvent(key, day, minGap = 0) {
    return !this.lastEventDay[key] || day - this.lastEventDay[key] > minGap;
  }
  markEvent(key) { this.lastEventDay[key] = this.sim.day; }

  rollEvents(rng) {
    const sim = this.sim;
    const alive = sim.people.filter(p => p.alive);
    if (alive.length < 2) return;
    const m = sim.moralMul();
    const cands = [];
    const add = (id, w) => cands.push([id, w]);
    add('accident', 8);
    add('mushroom', 8);
    add('bee', 6);
    add('clamHide', 7);
    add('carry', 7);
    add('monopoly', sim.people.some(p => p.alive && tagOn(p, 'monopolist')) ? 8 : 0);
    add('lock', 5);
    add('lot', this.food < alive.length * 1.5 ? 9 : 2);
    add('obsession', sim.people.some(p => p.alive && p.gender === 'F') && sim.people.some(p => p.alive && tagOn(p, 'obsess100')) ? 13 : 0);
    add('betrayal', 3 * m);
    add('theft', 4 * m);
    add('lie', 3 * m);
    add('spy', sim.people.some(p => p.alive && tagOn(p, 'spy')) ? 2 : 0);
    add('killer', 4 * m * Math.max(1, sim.people.filter(p => p.alive && tagOn(p, 'killer')).length / 4));
    add('sickness', 4);
    const times = rng.chance(0.45) ? 2 : 1;
    for (let k = 0; k < times; k++) {
      const idx = rng.weighted(cands.map(c => c[1]));
      const id = cands[idx][0];
      if (!this.canEvent(id, sim.day, id === 'obsession' ? 2 : 1)) continue;
      this.markEvent(id);
      const fn = this['ev_' + id];
      if (fn) fn.call(this, alive, rng);
      if (sim.ended) return;
    }
  }

  // ---------- 사건들 ----------
  ev_accident(alive, rng) {
    const sim = this.sim;
    const p = rng.pick(alive);
    p.injured = true; p.hp = Math.max(8, p.hp - rng.range(22, 46));
    if (rng.chance(0.10)) { this.killPerson(p, '사고사'); return; }
    sim.emit('warn', `🩹 부상 사고: ${p.name}${p.nick ? `(${p.nick})` : ''} — ${rng.pick(['파도에 휩쓸림', '야자수에서 추락', '미끄러짐', '뱀에 물림'])}`, { key: 'accident', perDay: 1, personId: p.id, weight: 1.1 });
  }
  ev_mushroom(alive, rng) {
    const sim = this.sim;
    const p = rng.pick(alive);
    if (rng.chance(0.5)) {
      p.injured = true; p.hp = Math.max(5, p.hp - rng.range(25, 45));
      giveNick(sim, p, '독버섯', '독버섯을 먹고 탈이 났다');
      if (rng.chance(0.12)) { this.killPerson(p, '독버섯 중독'); return; }
      sim.emit('hot', `🍄 독버섯 오판: ${p.name}${p.nick ? `(${p.nick})` : ''}가 독버섯을 식용으로 착각해 먹고 쓰러졌다`, { key: 'mush', perDay: 1, personId: p.id, toast: rng.chance(0.5), title: '독버섯 오판', weight: 1.5 });
    } else {
      sim.emit('info', `🍄 독버섯 군락에서 ${p.name}가 버섯을 살펴봤다(먹지 않음)`, { key: 'mushok', perDay: 1, personId: p.id });
    }
  }
  ev_bee(alive, rng) {
    const sim = this.sim;
    const p = rng.pick(alive);
    p.injured = true; p.hp = Math.max(10, p.hp - rng.range(16, 30));
    this.food += 4;
    giveNick(sim, p, '벌꿀 도둑', '벌집을 털다 쏘였다');
    sim.emit('warn', `🐝 벌꿀 사고: ${p.name}가 벌집을 털다 벌에 쏘였다 — 벌꿀 4 확보, 부상`, { key: 'bee', perDay: 1, personId: p.id, toast: rng.chance(0.4), title: '벌꿀 사고', weight: 1.3 });
  }
  ev_clamHide(alive, rng) {
    const sim = this.sim;
    const p = rng.pick(alive);
    const hidden = 6 + rng.int(0, 6);
    giveNick(sim, p, '조개 건망증', '조개를 숨기고 어디에 묻었는지 잊었다');
    sim.emit('meme', `🐚 조개 은닉+망각: ${p.name}가 조개 ${hidden}개를 은닉한 뒤 어디에 묻었는지 잊어버렸다`, { key: 'clam', perDay: 1, personId: p.id, toast: rng.chance(0.35), title: '조개 건망증', weight: 1.4 });
  }
  ev_carry(alive, rng) {
    const sim = this.sim;
    const injured = alive.filter(p => p.injured);
    if (!injured.length) { this.ev_accident(alive, rng); return; }
    const v = rng.pick(injured);
    const cands = alive.filter(p => p !== v);
    const carrier = cands.reduce((best, p) => ((p.traits.aggression + p.traits.kindness) > (best.traits.aggression + best.traits.kindness) ? p : best), cands[0]);
    giveNick(sim, carrier, '강제 구급차', '다친 사람을 어깨에 메고 캠프로 강제 이송');
    if (tagOn(carrier, 'killer') && !sim.moral && rng.chance(0.35)) { this.killPerson(v, '강제 운반 중 사망'); sim.emit('hot', `🚑 강제 구급차: ${carrier.name}가 ${v.name}을(를) 메고 가다 숨지게 했다`, { key: 'carrykill', perDay: 1, personId: carrier.id, toast: true, title: '강제 구급차', weight: 2.0 }); sim.counters.conflicts++; }
    else { v.hp = Math.max(5, v.hp - 4); sim.emit('warn', `🚑 다친 사람 강제 운반: ${carrier.name}가 ${v.name}을(를) 어깨에 메고 캠프로 이송했다`, { key: 'carry', perDay: 1, personId: carrier.id, toast: rng.chance(0.4), title: '강제 구급차', weight: 1.4 }); }
  }
  ev_monopoly(alive, rng) {
    const sim = this.sim;
    const holders = sim.people.filter(p => p.alive && tagOn(p, 'monopolist'));
    if (!holders.length) return;
    const p = rng.pick(holders);
    const toll = 4 + rng.int(0, 5);
    this.food = Math.max(0, this.food - toll); this.water = Math.max(0, this.water - toll);
    sim.counters.conflicts++;
    giveNick(sim, p, '통행세 왕', '계곡 시냇물 통행세 징수');
    sim.emit('warn', `💧 물·자원 통행세 독점: ${p.name}${p.nick ? `(${p.nick})` : ''}가 시냇물을 틀어쥐고 식량·물 ${toll}씩 상납을 요구했다`, { key: 'monopoly', perDay: 1, personId: p.id, toast: rng.chance(0.45), title: '통행세 독점', weight: 1.7 });
  }
  ev_lock(alive, rng) {
    const sim = this.sim;
    if (alive.length < 4) return;
    const a = rng.pick(alive);
    let v = rng.pick(alive); if (v === a) v = alive[(alive.indexOf(a) + 1) % alive.length];
    v.held = true; v.heldUntil = sim.time + DAY_LEN * (1.5 + rng.range(0, 1.5));
    v.injured = true; v.hp = Math.max(10, v.hp - 22);
    sim.counters.conflicts++;
    giveNick(sim, a, '자물쇠', '경쟁자를 컨테이너에 가둠');
    sim.emit('hot', `🔒 컨테이너 내부 잠금: ${a.name}가 ${v.name}을(를) 컨테이너에 가두고 문을 잠갔다`, { key: 'lock', perDay: 1, personId: v.id, toast: true, title: '컨테이너 잠금', weight: 2.0 });
  }
  ev_lot(alive, rng) {
    const sim = this.sim;
    sim.counters.conflicts++;
    const a = rng.pick(alive);
    giveNick(sim, a, '제비뽑기', '식량 배분 제비뽑기 갈등');
    sim.emit('warn', `🎲 제비뽑기 갈등: 식량이 부족해 제비뽑기로 배급 순서를 정하다 ${a.name}가 몰매를 맞을 뻔했다`, { key: 'lot', perDay: 1, personId: a.id, toast: rng.chance(0.5), title: '제비뽑기 갈등', weight: 1.6 });
  }
  ev_obsession(alive, rng) {
    const sim = this.sim;
    const obs = sim.people.find(p => p.alive && tagOn(p, 'obsess100'));
    const woman = sim.people.find(p => p.alive && p.gender === 'F');
    if (!obs || !woman) return;
    const roll = rng.f();
    if (roll < 0.45) {
      // 따라다니기 (비노골적)
      obs.tx = woman.x + rng.range(-26, 26); obs.ty = woman.y + rng.range(-22, 22); obs.retargetT = 1.6;
      sim.emit('warn', `👤 그림자: ${obs.name}${obs.nick ? `(${obs.nick})` : ''}가 오늘 하루 종일 ${woman.name} 뒤를 따라다닌다`, { key: 'obs-follow', perDay: 1, personId: obs.id, weight: 1.4 });
    } else if (roll < 0.75) {
      // 구애: 조개·열매 선물
      this.food = Math.max(0, this.food - 2);
      sim.emit('info', `🎁 구애: ${obs.name}가 ${woman.name}에게 정성껏 모은 조개·열매를 몰래 놓고 갔다`, { key: 'obs-gift', perDay: 1, personId: obs.id, weight: 1.2 });
    } else {
      // 질투: 양머리와 말 섞는 남성 경계 → 갈등
      const men = alive.filter(p => p.gender === 'M' && p !== obs);
      const rival = men.length ? rng.pick(men) : null;
      if (rival) {
        sim.counters.conflicts++;
        if (!sim.moral && (obs.traits.aggression > 60 || rng.chance(0.3))) {
          rival.injured = true; rival.hp = Math.max(8, rival.hp - 26);
          sim.emit('hot', `😠 집착 폭주: ${obs.name}가 ${woman.name}에게 말을 걸던 ${rival.name}에게 달려들었다 — ${rival.name} 부상`, { key: 'obs-rage', perDay: 1, personId: obs.id, toast: true, title: '집착 폭주', weight: 2.2 });
        } else {
          sim.emit('warn', `😠 질투: ${obs.name}가 ${woman.name}과 이야기하던 ${rival.name}을(를) 밤새 노려봤다`, { key: 'obs-jealous', perDay: 1, personId: obs.id, weight: 1.4 });
        }
      }
    }
  }
  ev_betrayal(alive, rng) {
    const sim = this.sim;
    const cands = sim.people.filter(p => p.alive && tagOn(p, 'traitor'));
    const p = cands.length ? rng.pick(cands) : rng.pick(alive);
    this.food = Math.max(0, this.food - (6 + rng.int(0, 8)));
    sim.counters.conflicts++; sim.counters.betrayals++;
    giveNick(sim, p, '배신자', '동료를 배신하고 식량을 빼돌림');
    sim.emit('hot', `🗡 배신: ${p.name}${p.nick ? `(${p.nick})` : ''}가 공동 식량을 숨기고 동료들에게 누명을 씌웠다`, { key: 'betray', perDay: 1, personId: p.id, toast: true, title: '배신', weight: 2.0 });
  }
  ev_theft(alive, rng) {
    const sim = this.sim;
    const cands = sim.people.filter(p => p.alive && tagOn(p, 'thief'));
    const p = cands.length ? rng.pick(cands) : rng.pick(alive);
    const amt = 4 + rng.int(0, 6);
    if (rng.chance(0.5)) this.food = Math.max(0, this.food - amt); else this.water = Math.max(0, this.water - amt);
    sim.counters.thefts++; sim.counters.conflicts++;
    giveNick(sim, p, '밤도둑', '밤중에 식량·물을 훔침');
    sim.emit('warn', `🥷 도둑질: 밤사이 ${p.name}${p.nick ? `(${p.nick})` : ''}가 식량·물 ${amt}를 훔쳤다`, { key: 'theft', perDay: 1, personId: p.id, toast: rng.chance(0.45), title: '도둑질', weight: 1.5 });
  }
  ev_lie(alive, rng) {
    const sim = this.sim;
    const cands = sim.people.filter(p => p.alive && tagOn(p, 'liar'));
    const p = cands.length ? rng.pick(cands) : rng.pick(alive);
    sim.counters.lies++; sim.counters.rumorSpread += 2;
    const lies = ['「내일 구조선이 온다」', '「북쪽 해변에 식량 창고가 있다」', '「계곡 물이 독성이 있다」'];
    sim.emit('info', `🗣 거짓말: ${p.name}가 ${rng.pick(lies)}는 거짓 소문을 퍼뜨렸다`, { key: 'lie', perDay: 1, personId: p.id, weight: 1.2 });
  }
  ev_spy(alive, rng) {
    const sim = this.sim;
    const p = sim.people.filter(q => q.alive && tagOn(q, 'spy'))[0];
    if (!p) return;
    sim.emit('info', `🕵 스파이: ${p.name}가 밤마다 남의 컨테이너를 몰래 살피고 다닌다`, { key: 'spy', perDay: 1, personId: p.id, weight: 1.2 });
  }
  ev_killer(alive, rng) {
    const sim = this.sim;
    const killers = sim.people.filter(p => p.alive && tagOn(p, 'killer'));
    if (!killers.length) return;
    const k = rng.pick(killers);
    const cands = alive.filter(p => p !== k && p.gender === 'M');
    if (!cands.length) return;
    const v = rng.pick(cands);
    sim.counters.conflicts++;
    if (rng.chance(0.45)) {
      this.killPerson(v, '위험 인물의 공격');
      sim.emit('hot', `🔪 위험 인물 사건: ${k.name}${k.nick ? `(${k.nick})` : ''}가 ${v.name}을(를) 공격해 숨지게 했다`, { key: 'killer', perDay: 1, personId: k.id, toast: true, title: '위험 인물 사건', weight: 2.6 });
    } else {
      v.injured = true; v.hp = Math.max(8, v.hp - 34);
      sim.emit('hot', `🔪 위험 인물 사건: ${k.name}가 ${v.name}을(를) 공격했다 — 부상`, { key: 'killer', perDay: 1, personId: k.id, toast: true, title: '위험 인물 사건', weight: 2.2 });
    }
  }
  ev_sickness(alive, rng) {
    const sim = this.sim;
    const p = rng.pick(alive);
    p.injured = true; p.hp = Math.max(10, p.hp - rng.range(12, 24));
    sim.emit('info', `🤒 질병: ${p.name}가 열이 나고 기력이 떨어졌다 (부상/병상)`, { key: 'sick', perDay: 1, personId: p.id, weight: 1.05 });
  }

  killPerson(p, cause) {
    const sim = this.sim;
    if (!p.alive) return;
    p.alive = false; p.deathDay = sim.day; p.deathCause = cause; p.state = 'dead'; p.stateText = '사망 · ' + cause; p.held = false;
    this.deaths++;
    sim.emit('hot', `💀 ${p.name}${p.nick ? `(${p.nick})` : ''} 사망 — ${cause} (D${sim.day})`, { key: 'death', perDay: 2, personId: p.id, weight: 1.4 });
    if (sim.countAlive() === 0) sim.finish('extinct');
    if (sim.hooks.onPersonChange) sim.hooks.onPersonChange(p);
  }

  // ---------- 개입 액션 ----------
  action(name, arg) {
    const sim = this.sim, rng = sim.rngSim;
    const alive = sim.people.filter(p => p.alive);
    if (name === 'smoke') {
      if (!this.fireOn) { sim.toast('🔥 먼저 불을 피워야 연기 신호를 올릴 수 있다', { kind: 'warn', cooldownKey: 'smoke' }); return; }
      this.smokeOn = !this.smokeOn;
      if (this.smokeOn) { // 산정상으로 사람들 이동
        const vols = rng.shuffle([...alive]).slice(0, Math.min(6, alive.length));
        for (const v of vols) { v.tx = ISLAND.peak.x + rng.range(-20, 20); v.ty = ISLAND.peak.y + rng.range(-16, 16); v.task = 'scout'; v.retargetT = 2; v.state = '연기 신호'; v.stateText = '연기 신호 준비'; }
        sim.emit('good', `💨 산정상 연기 신호 ON — ${vols.map(v => v.name).slice(0, 2).join(', ')} 등 ${vols.length}명이 정상에 올라 연기를 피운다(구조 확률 상승)`, { key: 'smoke', perDay: 9, always: true, toast: true, title: '연기 신호', weight: 2.2 });
        sim.addTurning(`D${sim.day}: 산정상 연기 신호 시작`, 2.2);
      } else sim.emit('sys', '💨 연기 신호 중단', { key: 'smokeoff', perDay: 9, always: true, toast: true });
      return;
    }
    if (name === 'raft') {
      if (this.materials < 20) { sim.toast(`🛶 뗏목 재료 부족 (${Math.floor(this.materials)}/20)`, { kind: 'warn', cooldownKey: 'raft' }); return; }
      this.materials -= 20; this.raftTries++;
      const crew = rng.shuffle([...alive]).slice(0, Math.min(4, alive.length));
      const lead = crew.reduce((b, p) => (p.traits.leadership > b.traits.leadership ? p : b), crew[0]);
      const pSucc = Math.min(0.72, 0.28 + lead.traits.leadership * 0.0022 + lead.traits.intelligence * 0.0016);
      if (crew.length && rng.chance(pSucc)) {
        this.raftSuccess++; this.escaped += crew.length; sim.counters.escaped = (sim.counters.escaped || 0) + crew.length;
        for (const c of crew) { c.alive = false; c.state = '탈출'; c.stateText = '뗏목으로 탈출'; c.deathDay = sim.day; c.deathCause = '탈출'; }
        giveNick(sim, lead, '뗏목 왕', '뗏목을 완성해 무인도를 탈출');
        sim.emit('good', `🛶 뗏목 탈출 성공! ${crew.map(c => c.name).join(', ')} ${crew.length}명이 바다로 떠났다`, { key: 'raft', perDay: 9, always: true, toast: true, title: '뗏목 탈출 성공', weight: 2.8 });
        sim.addTurning(`D${sim.day}: 뗏목으로 ${crew.length}명 탈출 성공`, 2.8);
        if (sim.hooks.onPeopleChange) sim.hooks.onPeopleChange();
      } else {
        for (const c of crew.slice(0, 2)) { c.injured = true; c.hp = Math.max(8, c.hp - rng.range(20, 40)); }
        if (crew.length && rng.chance(sim.moral ? 0.08 : 0.3)) { this.killPerson(rng.pick(crew), '뗏목 전복'); }
        sim.emit('hot', `🛶 뗏목 시도 실패 — 파도에 부서졌다(재료 20 소실, ${crew.length}명 부상)`, { key: 'raftfail', perDay: 9, always: true, toast: true, title: '뗏목 실패', weight: 2.0 });
      }
      return;
    }
    if (name === 'fire') {
      this.fireOn = !this.fireOn;
      sim.emit('sys', this.fireOn ? '🔥 모닥불 ON' : '🔥 모닥불 OFF', { key: 'firetoggle', perDay: 9, always: true, toast: true });
      return;
    }
    if (name === 'accuse') { this.accuse(arg.id, arg.tag); return; }
    return false;
  }

  // ---------- 추리(용의자 지목) ----------
  accusable() {
    const sim = this.sim; const out = [];
    for (const t of ALL_TAGS) {
      if (!['obsess100', 'excon', 'traitor', 'killer', 'thief', 'liar', 'monopolist', 'spy'].includes(t.key)) continue;
      const holders = sim.people.filter(p => tagOn(p, t.key));
      if (!holders.length) continue;
      const unrevealed = holders.filter(p => p.tags[t.key].hidden && !p.revealed[t.key]).length;
      const anyRevealed = holders.some(p => p.revealed[t.key]);
      if (anyRevealed) continue;
      out.push({ key: t.key, label: t.label, count: holders.length, hiddenCount: unrevealed });
    }
    return out;
  }
  accuse(personId, tagKey) {
    const sim = this.sim;
    const p = sim.findPerson(personId);
    if (!p || !p.tags[tagKey] || !p.tags[tagKey].on) {
      sim.emit('info', `🔎 지목 불일치: ${p ? p.name : '?'}는 ‘${(ALL_TAGS.find(t => t.key === tagKey) || {}).label || tagKey}’이(가) 아니다`, { key: 'accuse-wrong', perDay: 4, always: true, toast: true, title: '지목 결과 · 불일치', personId });
      return { correct: false };
    }
    p.revealed[tagKey] = true;
    const label = (ALL_TAGS.find(t => t.key === tagKey) || {}).label || tagKey;
    sim.emit('good', `🔎 지목 적중! ${p.name}의 숨겨진 특성은 ‘${label}(강도 ${p.tags[tagKey].level})’이었다`, { key: 'accuse-ok|' + personId + tagKey, perDay: 9, always: true, toast: true, title: '지목 적중', personId, weight: 2.0 });
    if (sim.hooks.onPersonChange) sim.hooks.onPersonChange(p);
    return { correct: true };
  }

  // ---------- 상황 즉시 투하 ----------
  situation(id) {
    const sim = this.sim, rng = sim.rngSim;
    const alive = sim.people.filter(p => p.alive);
    const n = Math.max(1, alive.length);
    switch (id) {
      case 'rain': { this.rainUntil = sim.time + DAY_LEN * 2; this.fireOn = false; this.water += n * 1.5; this.food = Math.max(0, this.food - n * 0.4);
        sim.emit('hot', '🌧 폭우 — 모닥불이 꺼졌다. 빗물로 식수는 늘었지만 채집은 줄었다(2일)', { key: 'rain', perDay: 9, always: true, toast: true, title: '폭우', weight: 1.9 }); break; }
      case 'supply': { this.food += n * 2.5; this.water += n * 2; this.materials += 24;
        sim.emit('good', `📦 보급 투하 — 식량·식수·뗏목 재료 상자가 해변에 떨어졌다(재료 +24)`, { key: 'supply', perDay: 9, always: true, toast: true, title: '보급 투하', weight: 2.2 }); break; }
      case 'flood': { this.food = Math.max(0, this.food * 0.7); this.materials = Math.max(0, this.materials - 10);
        for (let i = 0; i < Math.min(4, alive.length); i++) { const p = rng.pick(alive); p.injured = true; p.hp = Math.max(8, p.hp - 30); }
        sim.emit('hot', '🌊 해일 — 해변이 침수됐다. 식량 30%·뗏목 재료 유실, 4명 부상', { key: 'flood', perDay: 9, always: true, toast: true, title: '해일', weight: 2.5 }); break; }
      case 'theft': { const amt = Math.round(n * 0.8); this.food = Math.max(0, this.food - amt); sim.counters.thefts++; sim.counters.conflicts++;
        const p = alive.length ? rng.pick(alive) : null; if (p) giveNick(sim, p, '밤도둑', '식량 도난');
        sim.emit('warn', `🥷 식량 도난 — 식량 ${amt} 사라졌다${p ? ` (범인 ${p.name})` : ''}`, { key: 'theftev', perDay: 9, always: true, toast: true, title: '식량 도난', personId: p ? p.id : null, weight: 1.7 }); break; }
      case 'rumor': { sim.counters.lies++; sim.counters.rumorSpread += 3;
        sim.emit('warn', '🗣 거짓 소문:「내일 구조선이 온다」— 다들 해변만 바라보며 채집을 게을리했다(식량 −10%)', { key: 'rumor', perDay: 9, always: true, toast: true, title: '거짓 소문', weight: 1.6 }); this.food = Math.max(0, this.food - n * 0.6); break; }
      case 'nuke': { for (let i = 0; i < Math.min(6, alive.length); i++) { const p = rng.pick(alive); p.injured = true; p.hp = Math.max(8, p.hp - 35); } this.food = Math.max(0, this.food * 0.8);
        sim.emit('hot', '☢️ 섬 근처 바다에서 거대한 폭발이 목격됐다 — 충격파로 6명 부상, 식량 20% 유실', { key: 'nuke', perDay: 9, always: true, toast: true, title: '핵·방사능', weight: 2.6 }); break; }
      case 'blackout': { this.fireOn = false;
        sim.emit('warn', '🔌 정전 — 모닥불이 꺼지고 섬이 암흑에 잠겼다(불 피우기 필요)', { key: 'blackout', perDay: 9, always: true, toast: true, title: '정전', weight: 1.8 }); break; }
      case 'army': { this.smokeDays += 2; sim.addTurning(`D${sim.day}: 군 정찰기가 섬 상공을 지나갔다 — 구조 확률 상승`, 2.2);
        sim.emit('good', '🪖 군대 투입 — 정찰기가 연기 흔적을 탐지했다(구조 확률 대폭 상승)', { key: 'army', perDay: 9, always: true, toast: true, title: '군대 투입', weight: 2.2 }); break; }
      case 'siren': { this.smokeDays += 1;
        sim.emit('sys', '📢 먼 바다에서 배 사이렌이 들려온다 — 주민들이 해변으로 몰려갔다', { key: 'siren', perDay: 9, always: true, toast: true, title: '사이렌', weight: 1.6 }); break; }
      case 'zombie': { for (let i = 0; i < Math.min(10, alive.length); i++) { const p = rng.pick(alive); p.injured = true; p.hp = Math.max(10, p.hp - 18); }
        sim.emit('hot', '🧟 원인 모를 감염병 — 10명이 발열과 혼수로 쓰러졌다(부상)', { key: 'zombieev', perDay: 9, always: true, toast: true, title: '감염병', weight: 2.2 }); break; }
      case 'bridge': sim.emit('sys', '⛔ 무인도에는 다리가 없다 — 이 상황은 효과가 없다', { key: 'bridge-na', perDay: 9, always: true, toast: true }); break;
      case 'siren2': break;
      default: sim.emit('sys', `상황 투하: ${id}`, { key: 'sit-' + id, perDay: 9, always: true, toast: true });
    }
  }

  // ---------- 통계/미션/리포트 ----------
  stats() {
    const sim = this.sim;
    let alive = 0, injured = 0;
    for (const p of sim.people) { if (p.alive) { alive++; if (p.injured) injured++; } }
    return { kind: 'island', alive, injured, food: Math.round(this.food), water: Math.round(this.water), materials: Math.round(this.materials), fire: this.fireOn ? 1 : 0, smoke: this.smokeOn ? 1 : 0, dead: this.deaths, escaped: this.escaped, conflicts: sim.counters.conflicts };
  }
  series() { return { aLabel: '생존자', bLabel: '식량', aKey: 'alive', bKey: 'food', extra: { label: '식수', key: 'water' } }; }

  checkMission(m) {
    const sim = this.sim, st = this.stats();
    const targets = sim.missionTargets(m);
    switch (m.type) {
      case 'survive100': {
        const pct = Math.min(100, (sim.day - 1) / sim.totalDays * 100);
        if (sim.day > sim.totalDays) return { progress: 100, status: targets.some(p => p.alive) ? 'done' : 'failed', result: `생존 ${st.alive}명 · 탈출 ${st.escaped}명` };
        return { progress: pct, status: 'active', result: `${sim.day - 1}/${sim.totalDays}일` };
      }
      case 'monopolize': {
        const t = m.scope === 'person' ? targets[0] : [...sim.people].sort((a, b) => (b.gathered || 0) - (a.gathered || 0))[0];
        if (!t) return { progress: 0, status: 'active', result: '대상 없음' };
        const g = Math.round(t.gathered || 0);
        return { progress: Math.min(100, g / 120 * 100), status: g >= 120 ? 'done' : (t.alive ? 'active' : 'failed'), result: `${t.name} 기여 ${g}` };
      }
      case 'protect': {
        if (!targets.length) return { progress: 0, status: 'failed', result: '대상 소실' };
        const a = targets.filter(p => p.alive);
        if (a.length === 0 && sim.day > 1) return { progress: 0, status: 'failed', result: '보호 대상 사망' };
        if (sim.day > sim.totalDays) return { progress: 100, status: 'done', result: `${a.length}/${targets.length}명 생존` };
        return { progress: 10 + Math.min(80, (sim.day - 1) / sim.totalDays * 80), status: 'active', result: `${a.length}/${targets.length}명 생존` };
      }
      case 'escape': {
        if (this.escaped > 0) return { progress: 100, status: 'done', result: `탈출 ${this.escaped}명` };
        return { progress: Math.min(90, this.materials / 20 * 60 + this.smokeDays * 4), status: 'active', result: `뗏목 재료 ${Math.round(this.materials)}/20 · 연기 ${this.smokeDays}일` };
      }
      case 'order': {
        const c = sim.counters.conflicts;
        if (c >= 8) return { progress: 0, status: 'failed', result: `갈등 ${c}건` };
        if (sim.day > 20 && c <= 1) return { progress: 100, status: 'done', result: `갈등 ${c}건` };
        return { progress: Math.max(0, 100 - c * 10), status: 'active', result: `갈등 ${c}건` };
      }
      case 'rumor': {
        const n = sim.counters.rumorSpread + sim.counters.lies;
        return { progress: Math.min(100, n / 10 * 100), status: n >= 10 ? 'done' : 'active', result: `소문 ${n}회` };
      }
      case 'custom': {
        const pct = Math.min(100, (sim.day - 1) / sim.totalDays * 100);
        if (sim.day > sim.totalDays) return { progress: 100, status: targets.some(p => p.alive) ? 'done' : 'failed', result: '기간 종료' };
        return { progress: pct, status: 'active', result: `${sim.day - 1}/${sim.totalDays}일` };
      }
    }
    return { progress: 0, status: 'active', result: '' };
  }

  notable() {
    const sim = this.sim;
    return sim.people.filter(p => p.alive)
      .map(p => ({ p, score: (p.nick ? 8 : 0) + (tagOn(p, 'obsess100') ? 3 : 0) + (p.gathered || 0) * 0.15 + (p.traits.leadership + p.traits.curiosity) * 0.05 }))
      .sort((a, b) => b.score - a.score).slice(0, 6)
      .map(x => ({ id: x.p.id, name: x.p.name, nick: x.p.nick, job: x.p.job, alive: true, note: `${x.p.gender === 'F' ? '여' : '남'} · ${x.p.age}세 · ${x.p.job}${x.p.nick ? ' · ' + x.p.nickReason : ''}` }));
  }
  endSummary() { return { summary: this.stats(), escaped: this.escaped, rescued: this.sim.endInfo?.reason === 'rescued' }; }
}
