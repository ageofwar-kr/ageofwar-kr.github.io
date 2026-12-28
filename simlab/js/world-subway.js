// 지하철역(여의나루역) 맵 — 핵폭탄 서울 312명 100일
// 방사능 7-10 법칙 · 배수 펌프 정지 침수(B5→B4→B2→B1) · 자전거 발전기 · 정찰대 노크 · 남쪽 터널 탈출 · 라디오 송신
import { DAY_LEN } from './data.js';
import { giveNick, tagOn, makePerson } from './people.js';
import { RNG } from './rng.js';

export const SUBWAY = {
  W: 1400, H: 880,
  surface: { y: 0, h: 64 },
  floors: [
    { id: 'B1', y: 66, h: 148, name: 'B1', label: '대합실·출구', rooms: [
      { name: '출구 계단', x: 40, w: 110, kind: 'stairs' }, { name: '화장실', x: 170, w: 150, kind: 'wc' },
      { name: '보관함', x: 340, w: 200, kind: 'locker' }, { name: '대합실', x: 560, w: 640, kind: 'hall' }, { name: '출구 계단', x: 1250, w: 110, kind: 'stairs' }] },
    { id: 'B2', y: 226, h: 146, name: 'B2', label: '개찰구·병실', rooms: [
      { name: '개찰구', x: 40, w: 220, kind: 'gate' }, { name: '병실', x: 290, w: 280, kind: 'clinic' },
      { name: '수유실', x: 600, w: 170, kind: 'nursery' }, { name: '통로', x: 790, w: 470, kind: 'hall' }, { name: '계단', x: 1270, w: 100, kind: 'stairs' }] },
    { id: 'B3', y: 384, h: 108, name: 'B3', label: '비공개 설비층', sealed: true, rooms: [{ name: '비공개 설비층', x: 40, w: 1320, kind: 'sealed' }] },
    { id: 'B4', y: 504, h: 144, name: 'B4', label: '환승·대피층', rooms: [
      { name: '대피소', x: 40, w: 560, kind: 'hall' }, { name: '자전거 발전기', x: 640, w: 260, kind: 'bike' }, { name: '환승 통로', x: 920, w: 440, kind: 'hall' }] },
    { id: 'B5', y: 660, h: 210, name: 'B5', label: '승강장·선로', rooms: [
      { name: '남쪽 터널', x: 0, w: 70, kind: 'tunnel' }, { name: '승강장', x: 70, w: 1260, kind: 'platform' },
      { name: '북쪽 터널', x: 1330, w: 70, kind: 'tunnel' }, { name: '선로', x: 70, w: 1260, kind: 'track' }] },
  ],
  FLOOR: { B1: { y: 66, h: 148 }, B2: { y: 226, h: 146 }, B3: { y: 384, h: 108 }, B4: { y: 504, h: 144 }, B5: { y: 660, h: 210 } },
  floodStart: { B5: 0, B4: 4, B2: 8, B1: 12 },
  nextUp: { B5: 'B4', B4: 'B2', B2: 'B1', B1: null },
  bikeRoom: { x: 640, w: 260, y: 504, h: 144 },
  clinicRoom: { x: 290, w: 280, y: 226, h: 146 },
};

const FLOORS = SUBWAY.floors;

export class SubwayWorld {
  constructor(sim) { this.sim = sim; }
  get W() { return SUBWAY.W; }
  get H() { return SUBWAY.H; }

  init() {
    const sim = this.sim, rng = sim.rngWorld;
    const n = sim.people.length;
    this.food = n * 18; this.water = n * 22;
    this.battery = 92; this.blackout = false; this.powerOutUntil = 0;
    this.level = 0; this.pumpOff = false; this.pumpStopDay = 12; this.floodMul = 1;
    this.flooded = { B5: false, B4: false, B2: false, B1: false };
    this.radClock = 0;                         // 핵 폭발 시각(시뮬 시간)
    this.injuredCount = 0; this.deaths = 0; this.escaped = 0;
    this.expedition = null; this.radMilestone = 0;
    this.knock = null; this.nextKnockT = DAY_LEN * 16; this.knockCount = 0; this.locked = false;
    this.radioSent = 0; this.rescueAt = 0;
    this.tunnelTries = 0; this.lastMilestone = 0; this.dayDeaths = 0;
    this.peddlers = []; this.dayLog = { exp: 0 };
    // 인물 배치
    const byFloor = {};
    for (const p of sim.people) {
      const fl = SUBWAY.FLOOR[p.floor] ? p.floor : 'B1';
      p.floor = fl; p.hp = 100; p.injured = false; p.gathered = 0; p.pedaling = false; p.state = '대기'; p.stateText = '대기';
      p.retargetT = rng.range(0, 2); p.speed = 34 + rng.range(-5, 6);
      this.placeOnFloor(p, fl, rng, true);
    }
    this.assignPeddlers(rng);
    sim.emit('sys', `🚇 여의나루역 시드 #${sim.seed} — ${n}명 대피 · 식량 ${Math.round(this.food)}인분 · 물 ${Math.round(this.water)}인분 · 방사능 ${Math.round(this.rad())} (B1 ${this.countFloor('B1')} · B2 ${this.countFloor('B2')} · B4 ${this.countFloor('B4')} · B5 ${this.countFloor('B5')})`, { key: 'init', perDay: 9, always: true });
    sim.emit('sys', '☢️ 핵폭탄 서울 — 방사능 7-10 법칙(R = 1000 × (t/1h)^-1.2) 감쇠 시작. 1시간 1000 → 7시간 ~100 → 2일 ~10 → 14일 ~1', { key: 'rad0', perDay: 9, always: true });
  }

  // 그룹 배치로 새로 추가된 인물
  placeNew(p, idx) {
    const rng = this.sim.rngSim;
    p.alive = true; p.hp = 100; p.injured = false; p.gathered = 0; p.pedaling = false; p.deathDay = 0; p.deathCause = ''; p.state = '대기'; p.stateText = '새 주민';
    p.retargetT = rng.range(0, 2); p.speed = 34 + rng.range(-5, 6);
    this.placeOnFloor(p, 'B1', rng, true);
  }

  placeOnFloor(p, fl, rng, quiet = false) {
    const F = SUBWAY.FLOOR[fl];
    p.floor = fl;
    p.x = rng.range(120, 1280); p.y = F.y + rng.range(18, F.h - 16);
    p.tx = p.x; p.ty = p.y;
    if (!quiet) p.retargetT = rng.range(0.2, 1.2);
  }
  floorOf(p) { return FLOORS.find(f => f.id === p.floor) || FLOORS[0]; }
  countFloor(id) { let n = 0; for (const p of this.sim.people) if (p.alive && p.floor === id) n++; return n; }
  hour() { return ((this.sim.time % DAY_LEN) / DAY_LEN) * 24; }
  isNight() { const h = this.hour(); return h >= 22 || h < 6; }
  hoursSinceBomb() { return 1 + (this.sim.time - this.radClock) / DAY_LEN * 24; }
  /** 방사능 7-10 법칙 */
  rad() { const t = Math.max(1, this.hoursSinceBomb()); return 1000 * Math.pow(t, -1.2); }
  canGoOutside() { return this.rad() < 10; }

  // ---------- 메인 틱 ----------
  tick(dt) {
    const sim = this.sim, rng = sim.rngSim;
    const t = sim.time;
    // 정전/전력
    if (t < this.powerOutUntil) this.blackout = true;
    else if (this.blackout && this.battery > 8) this.blackout = false;

    // 침수 진행
    this.updateFlood(dt);

    // 탐색조 복귀
    if (this.expedition && t >= this.expedition.returnAt) this.resolveExpedition(rng);

    // 정찰대 노크 마감
    if (this.knock && !this.knock.answered && t >= this.knock.deadline) this.resolveKnock('silence', rng);

    // 구조/구조대 도착
    if (this.rescueAt && t >= this.rescueAt) {
      const alive = sim.countAlive();
      sim.addTurning(`D${sim.day}: 구조대 도착 — ${alive}명 구조!`, 3.2);
      sim.emit('good', `🚁 구조대 도착! 라디오 송신에 응답한 구조 헬기가 여의나루역 옥상에 내려섰다 — 생존자 ${alive}명 구조`, { key: 'rescue', perDay: 9, always: true, toast: true, title: '구조 성공', weight: 3.2 });
      sim.finish('rescued'); return;
    }

    // 인물 이동/활동
    for (const p of sim.people) { if (p.alive && p.state !== '외출') this.tickPerson(p, dt, rng); }
  }

  updateFlood(dt) {
    const sim = this.sim;
    const dayFrac = dt / DAY_LEN;
    if (sim.day >= this.pumpStopDay && !this.pumpOff) {
      this.pumpOff = true;
      sim.emit('hot', '🌊 배수 펌프 정지! B5 승강장부터 지하수가 차오르기 시작한다(B5 → B4 → B2 → B1, B4 이후 터널 넘침으로 감속)', { key: 'pumpoff', perDay: 9, always: true, toast: true, title: '배수 펌프 정지', weight: 2.6 });
      sim.addTurning(`D${sim.day}: 배수 펌프 정지 — 침수 시작`, 2.6);
    }
    if (!this.pumpOff) return;
    const rate = this.level < 4 ? 2.0 : this.level < 8 ? 0.55 : 0.06;
    this.level = Math.min(16.2, this.level + rate * this.floodMul * dayFrac);
    // 층별 완전 침수 판정
    for (const id of ['B5', 'B4', 'B2', 'B1']) {
      if (!this.flooded[id] && this.level >= SUBWAY.floodStart[id] + 4) this.floodFloor(id);
    }
  }

  floodFloor(id) {
    const sim = this.sim, rng = sim.rngSim;
    this.flooded[id] = true;
    const up = SUBWAY.nextUp[id];
    const on = sim.people.filter(p => p.alive && p.floor === id);
    let moved = 0, dead = 0;
    for (const p of on) {
      const refuse = up === null || rng.chance(0.07);
      if (refuse) { dead++; this.killPerson(p, '익사'); }
      else { this.placeOnFloor(p, up, rng); p.state = '대피'; p.stateText = `${up}로 대피`; moved++; }
    }
    sim.addTurning(`D${sim.day}: ${id} 완전 침수 — ${moved}명 ${up ? up + '로 대피' : '대피 불가'}${dead ? `, ${dead}명 익사` : ''}`, 2.9);
    sim.emit('hot', `🌊 ${id} 완전 침수! ${moved ? moved + '명이 ' + up + '(으)로 대피' : ''}${dead ? ` · 이동 거부 ${dead}명 익사` : ''} (수위 ${this.level.toFixed(1)}m)`, { key: 'flood-' + id, perDay: 9, always: true, toast: true, title: id + ' 침수', weight: 2.9 });
    if (up === null) { if (sim.countAlive() === 0) sim.finish('flooded'); return; }
    if (this.flooded.B2 && this.canGoOutside() && this.tunnelTries === 0) {
      sim.emit('sys', '🚇 B2까지 침수되고 방사능이 안전 수준까지 떨어졌다 — 생존자들이 남쪽 터널 탈출을 결행한다', { key: 'autoTunnel', perDay: 9, always: true, toast: true, title: '남쪽 터널 탈출 결행', weight: 2.4 });
      this.action('tunnel', null, false);
    }
  }

  tickPerson(p, dt, rng) {
    p.retargetT -= dt;
    const F = SUBWAY.FLOOR[p.floor];
    if (p.retargetT <= 0) {
      p.retargetT = 2.0 + rng.range(0, 1.6);
      if (p.injured && !this.blackout) { // 병실로
        p.tx = SUBWAY.clinicRoom.x + SUBWAY.clinicRoom.w / 2 + rng.range(-60, 60); p.ty = SUBWAY.clinicRoom.y + SUBWAY.clinicRoom.h / 2 + rng.range(-20, 20);
        p.state = '병상'; p.stateText = 'B2 병실';
        if (p.floor !== 'B2' && p.floor !== 'B1') this.placeOnFloor(p, 'B2', rng);
      } else if (p.pedaling && !this.blackout) {
        p.tx = SUBWAY.bikeRoom.x + rng.range(20, SUBWAY.bikeRoom.w - 20); p.ty = SUBWAY.bikeRoom.y + SUBWAY.bikeRoom.h - rng.range(20, 50);
        p.state = '발전'; p.stateText = '자전거 발전기';
        if (p.floor !== 'B4') this.placeOnFloor(p, 'B4', rng);
      } else if (this.isNight()) {
        p.tx = rng.range(140, 620); p.ty = F.y + rng.range(24, F.h - 20); p.state = '수면'; p.stateText = '수면';
      } else {
        p.tx = rng.range(120, 1280); p.ty = F.y + rng.range(20, F.h - 18);
        p.state = rng.pick(['대기', '이동', '대화', '식사']); p.stateText = p.state;
      }
    }
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
    if (d > 1) { const st = p.speed * dt * (p.injured ? 0.5 : 1); if (d <= st) { p.x = p.tx; p.y = p.ty; } else { p.x += dx / d * st; p.y += dy / d * st; } }
    p.x = Math.max(40, Math.min(1360, p.x));
    p.y = Math.max(F.y + 12, Math.min(F.y + F.h - 12, p.y));
  }

  assignPeddlers(rng) {
    const sim = this.sim;
    for (const p of sim.people) p.pedaling = false;
    const cands = sim.people.filter(p => p.alive && !p.injured && p.traits.stamina > 40).sort((a, b) => (b.traits.kindness + b.traits.stamina) - (a.traits.kindness + a.traits.stamina));
    this.peddlers = cands.slice(0, 6);
    for (const p of this.peddlers) p.pedaling = true;
  }

  // ---------- 탐색조 ----------
  resolveExpedition(rng) {
    const sim = this.sim; const ex = this.expedition; this.expedition = null;
    if (!ex) return;
    const members = ex.ids.map(id => sim.findPerson(id)).filter(p => p && p.alive);
    if (!members.length) return;
    const R = ex.rad;
    let gotFood = 0, gotWater = 0, inj = 0, lost = 0;
    for (const p of members) {
      p.state = '대기'; p.retargetT = 0;
      if (p.floor) this.placeOnFloor(p, p.floor, rng, true);
      const radSickP = Math.min(0.35, R * 0.03);           // 방사능 노출
      const hazardP = 0.04;
      if (rng.chance(hazardP)) { lost++; this.killPerson(p, '탐색 중 조난'); continue; }
      if (rng.chance(radSickP)) { p.injured = true; p.hp = Math.max(10, p.hp - rng.range(20, 40)); inj++; }
      gotFood += 22 + p.traits.intelligence * 0.30 + rng.range(0, 16);
      gotWater += 18 + p.traits.stamina * 0.30 + rng.range(0, 12);
      p.gathered += gotFood / members.length;
    }
    this.food += gotFood; this.water += gotWater; sim.counters.expeditions = (sim.counters.expeditions || 0) + 1;
    if (!members.some(p => p.alive)) return;
    const lead = members[0];
    giveNick(sim, lead, '탐색대장', '외출 탐색조 편성');
    sim.emit('good', `🚶 탐색조 귀환(외출 30분·R=${R.toFixed(1)}): 식량 +${Math.round(gotFood)} · 물 +${Math.round(gotWater)}${inj ? ` · 방사능 피폭 ${inj}명` : ''}${lost ? ` · 조난 ${lost}명` : ''}`, { key: 'exp', perDay: 2, always: true, toast: true, title: '탐색조 귀환', personId: lead.id, weight: 1.8 });
  }

  // ---------- 정찰대 노크 ----------
  spawnKnock(rng) {
    const sim = this.sim;
    if (this.knock || this.locked) return;
    this.knockCount++;
    const n = rng.int(4, 12);
    const good = rng.chance(0.62);
    this.knock = { n, good, askedDay: sim.day, deadline: sim.time + DAY_LEN * 1.5, answered: false, id: this.knockCount };
    sim.emit('hot', `🚪 정찰대 노크 — 문 밖에서 ${n}명이 철문을 두드린다. “문 좀 열어 주세요!” (응답 / 침묵 선택)`, { key: 'knock' + this.knockCount, perDay: 9, always: true, toast: true, title: '정찰대 노크', weight: 2.4 });
    sim.addTurning(`D${sim.day}: 정찰대 ${n}명 노크`, 2.4);
    if (sim.hooks.onKnock) sim.hooks.onKnock(this.knock);
  }
  resolveKnock(choice, rng) {
    const sim = this.sim; const k = this.knock; if (!k || k.answered) return;
    k.answered = true; k.choice = choice;
    if (choice === 'answer') {
      if (k.good) {
        // 입장 → 인물 추가
        const used = new Set(sim.people.map(p => p.name));
        const added = [];
        for (let i = 0; i < k.n; i++) {
          const r = new RNG((sim.seed ^ 0x7f4a7c15) + (this.knockCount * 131 + i) * 7919);
          const p = makePerson(r, sim.people.length, used, { job: r.pick(['회사원', '대학생', '택시 기사', '편의점 알바', '간호사', '건설 노동자']) });
          p.floor = 'B1'; p.hp = 70; p.injured = r.chance(0.2); p.gathered = 0; p.pedaling = false; p.retargetT = 0;
          const F = SUBWAY.FLOOR.B1; p.x = r.range(150, 1250); p.y = F.y + r.range(20, F.h - 20); p.tx = p.x; p.ty = p.y;
          sim.people.push(p); added.push(p);
        }
        giveNick(sim, added[0], '노크 응대반', '정찰대를 받아들임');
        sim.emit('good', `🚪 노크 응답 → 정찰대 ${k.n}명 입장! 건강한 생존자들이었다(식량·물 부담 증가, 인원 +${k.n})`, { key: 'knock-ans', perDay: 9, always: true, toast: true, title: '정찰대 입장', personId: added[0].id, weight: 2.3 });
        if (sim.hooks.onPeopleChange) sim.hooks.onPeopleChange();
      } else {
        // 약탈자
        const steal = Math.round(this.food * 0.15) + 20; this.food = Math.max(0, this.food - steal);
        sim.counters.conflicts++;
        const alive = sim.people.filter(p => p.alive);
        let inj = 0;
        for (let i = 0; i < Math.min(4, alive.length); i++) { const p = rng.pick(alive); if (!p.injured) { p.injured = true; inj++; } p.hp = Math.max(8, p.hp - 24); }
        sim.emit('hot', `🥷 노크 응답 → 정찰대인 줄 알았더니 약탈자 ${k.n}명! 식량 ${steal}인분을 빼앗기고 ${inj}명 부상`, { key: 'knock-bad', perDay: 9, always: true, toast: true, title: '약탈자 습격', weight: 2.6 });
      }
    } else {
      sim.emit('sys', `🚪 침묵 — 문 밖의 ${k.n}명이 한참을 기다리다 발길을 돌렸다 (노크 무시)`, { key: 'knock-sil', perDay: 9, always: true, toast: true, title: '침묵', weight: 1.6 });
    }
    this.knock.resolved = true;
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
    // 전력: 기본 소비 9, 발전기(페달러) 발전 2.4/day × 인원, 정전 중이면 0
    if (!this.blackout) {
      this.battery = Math.min(100, this.battery - 9 + this.peddlers.filter(p => p.alive && !p.injured).length * 2.4);
      if (this.battery <= 0) { this.battery = 0; this.blackout = true; sim.emit('hot', '🔌 배터리 방전 — 역내 정전! 자전거 발전기로 충전해야 불이 돌아온다', { key: 'battout', perDay: 9, always: true, toast: true, title: '정전', weight: 2.0 }); }
    }
    // 의료: 의료지식 보유자(의사·간호사·소방관)가 부상자 치료
    const medics = alive.filter(p => tagOn(p, 'medic'));
    const injured = alive.filter(p => p.injured);
    const healCap = medics.length * (this.blackout ? 3 : 5);
    for (let i = 0; i < injured.length && i < healCap; i++) {
      const p = injured[i];
      p.hp = Math.min(100, p.hp + 14 + (medics[i % medics.length].traits.intelligence - 50) * 0.1);
      if (p.hp > 78) { p.injured = false; }
    }
    this.injuredCount = injured.length;
    // HP/사망
    for (const p of alive) {
      let dmg = 0, cause = '';
      if (starve) { dmg += 6; cause = '아사'; }
      if (dry) { dmg += 8; cause = cause || '탈수'; }
      if (p.injured) { dmg += 2; cause = cause || '부상 악화'; }
      if (this.rad() > 30 && this.hoursSinceBomb() < 48) dmg += 0; // 초기 피폭은 방호됨(지하)
      p.hp -= dmg;
      if (p.hp <= 0) this.killPerson(p, cause || '쇠약');
    }
    if (starve) sim.emit('warn', `🍽 식량 부족! ${n}명이 오늘 굶었다 — 외출 탐색조로 식량을 조달해야 한다`, { key: 'starve', perDay: 1, weight: 1.6 });
    if (dry) sim.emit('warn', `💧 식수 부족! ${n}명이 목말라한다`, { key: 'dry', perDay: 1, weight: 1.6 });

    // 외출 탐색조 (R < 10 이면 하루 30분)
    if (this.canGoOutside() && !this.expedition && !this.flooded.B1) {
      const pool = sim.people.filter(p => p.alive && !p.injured && p.traits.stamina > 45 && p.state !== '외출');
      if (pool.length >= 3) {
        const size = Math.min(8, Math.max(4, Math.round(n * 0.025)));
        const pick = rng.shuffle(pool).sort((a, b) => (b.traits.stamina + b.needs.curiosity - b.traits.fear * 0.5) - (a.traits.stamina + a.needs.curiosity - a.traits.fear * 0.5)).slice(0, size);
        for (const p of pick) { p.state = '외출'; p.stateText = '외출 탐색(30분)'; }
        this.expedition = { ids: pick.map(p => p.id), returnAt: sim.time + DAY_LEN * (30 / 1440), rad: this.rad(), day: sim.day };
        if (sim.day % 3 === 1 || this.dayLog.exp++ === 0) sim.emit('info', `🚶 외출 탐색조 ${pick.length}명 출발 (R=${this.rad().toFixed(1)} < 10 · 1일 30분 제한)`, { key: 'expstart', perDay: 1 });
      }
    }
    // 방사능 마일스톤
    const R = this.rad();
    if (this.radMilestone < 1 && R < 100) { this.radMilestone = 1; sim.emit('sys', `☢️ 방사능 100 붕괴(7시간 법칙) — 이제 외출해도 견딜 수준에 가까워진다 (현재 R=${R.toFixed(1)})`, { key: 'rad100', perDay: 9, always: true, toast: true, title: '방사능 100', weight: 2.0 }); }
    if (this.radMilestone < 2 && R < 10) { this.radMilestone = 2; sim.emit('good', `☢️ 방사능 10 붕괴(2일 법칙) — 외출 허용! 탐색조가 매일 30분씩 지상으로 나간다`, { key: 'rad10', perDay: 9, always: true, toast: true, title: '방사능 10 · 외출 허용', weight: 2.4 }); sim.addTurning(`D${sim.day}: 방사능 10 이하 — 외출 탐색 시작`, 2.4); }
    if (this.radMilestone < 3 && R < 1) { this.radMilestone = 3; sim.emit('good', `☢️ 방사능 1 붕괴(14일 법칙) — 지상 공기 안전 수준`, { key: 'rad1', perDay: 9, always: true, weight: 2.0 }); }

    // 정찰대 노크 예약
    if (!this.locked && !this.knock && sim.day >= 12 && sim.time >= this.nextKnockT) {
      if (rng.chance(0.16)) { this.spawnKnock(rng); this.nextKnockT = sim.time + DAY_LEN * 12; }
      else this.nextKnockT = sim.time + DAY_LEN * 1;
    }
    // 발전기 담당자 재선정 + 간식 소모
    this.assignPeddlers(rng);
    for (const p of sim.people) if (p.alive && p.pedaling && p.floor !== 'B4' && !p.injured) p.retargetT = 0;

    // 도덕 OFF: 약탈/갈등
    if (rng.chance(0.03 * sim.moralMul())) {
      sim.counters.conflicts++; sim.counters.thefts++;
      const cand = rng.pick(alive); const steal = Math.round(this.food * 0.06) + 5; this.food = Math.max(0, this.food - steal);
      giveNick(sim, cand, '밤도둑', '역내 식량 창고 절도');
      sim.emit('warn', `🥷 식량 창고 절도: ${cand.name}${cand.nick ? `(${cand.nick})` : ''}가 식량 ${steal}인분을 빼돌렸다`, { key: 'theft', perDay: 1, personId: cand.id, weight: 1.5 });
    }

    // 밀스톤
    if (sim.day % 10 === 1 && sim.day > 1) {
      const s = this.stats();
      sim.emit('sys', `📊 D${sim.day - 1} 현황: 생존 ${s.alive} · 부상 ${s.injured} · 식량 ${s.food} · 물 ${s.water} · 전력 ${Math.round(this.battery)}%${this.blackout ? '(정전)' : ''} · 수위 ${this.level.toFixed(1)}m · 방사능 ${Math.round(s.rad)}`, { key: 'milestone', perDay: 9, always: true, weight: 2.0 });
    }
    if (this.lastMilestone < 1 && sim.day >= 30) { this.lastMilestone = 1; sim.addTurning(`D${sim.day}: 정전·침수 속에서 30일 버텼다`, 1.8); }
    if (sim.countAlive() === 0) sim.finish('extinct');
  }

  killPerson(p, cause) {
    const sim = this.sim;
    if (!p.alive) return;
    p.alive = false; p.deathDay = sim.day; p.deathCause = cause; p.state = 'dead'; p.stateText = '사망 · ' + cause; p.pedaling = false;
    this.deaths++;
    sim.emit('hot', `💀 ${p.name}${p.nick ? `(${p.nick})` : ''} 사망 — ${cause} (D${sim.day})`, { key: 'death', perDay: 2, personId: p.id, weight: 1.3 });
    if (sim.countAlive() === 0) sim.finish('extinct');
    if (sim.hooks.onPersonChange) sim.hooks.onPersonChange(p);
  }

  // ---------- 개입 액션 ----------
  action(name, arg) {
    const sim = this.sim, rng = sim.rngSim;
    const alive = sim.people.filter(p => p.alive);
    switch (name) {
      case 'knock': {
        if (!this.knock || this.knock.answered) return false;
        this.resolveKnock(arg === 'answer' ? 'answer' : 'silence', rng);
        if (sim.hooks.onKnockResolved) sim.hooks.onKnockResolved();
        break;
      }
      case 'radio': {
        if (this.blackout) { sim.toast('📻 정전 중 — 라디오 송신에 전력이 필요하다', { kind: 'warn', cooldownKey: 'radio' }); return false; }
        if (this.battery < 15) { sim.toast('📻 배터리 부족 — 라디오 송신에 15% 필요', { kind: 'warn', cooldownKey: 'radio' }); return false; }
        if (this.rescueAt) { sim.toast('📻 이미 구조 신호를 보냈다 — 구조대가 이동 중이다', { kind: 'info', cooldownKey: 'radio' }); return false; }
        this.battery -= 15; this.radioSent++;
        const eta = 4 + rng.int(0, 4);
        this.rescueAt = sim.time + DAY_LEN * eta;
        const anyone = alive[0];
        if (anyone) giveNick(sim, anyone, '라디오 DJ', '라디오 구조 신호 송신');
        sim.emit('good', `📻 라디오 송신 성공 — 주파수 119.3MHz 구조 요청. 구조대 도착 예정: 약 ${eta}일 후 (전력 −15%)`, { key: 'radio', perDay: 9, always: true, toast: true, title: '라디오 송신', personId: anyone ? anyone.id : null, weight: 2.5 });
        sim.addTurning(`D${sim.day}: 📻 라디오 구조 신호 송신 — 구조 ETA ${eta}일`, 2.5);
        break;
      }
      case 'tunnel': {
        if (!alive.length) return false;
        const R = this.rad();
        const b5flood = this.level >= 4;
        const volN = Math.max(4, Math.min(alive.length, Math.round(alive.length * 0.18)));
        const vols = rng.shuffle([...alive]).sort((a, b) => (b.traits.leadership + b.traits.stamina + b.needs.safety) - (a.traits.leadership + a.traits.stamina + a.needs.safety)).slice(0, volN);
        const lead = vols[0];
        let pSucc = 0.72 - Math.min(0.55, R / 20) - (b5flood ? 0.3 : 0) + (lead.traits.leadership - 50) * 0.002;
        pSucc = Math.max(0.05, Math.min(0.92, pSucc));
        let esc = 0, dead = 0;
        for (const v of vols) {
          if (rng.chance(pSucc)) { esc++; v.alive = false; v.state = '탈출'; v.stateText = '남쪽 터널 탈출'; v.deathDay = sim.day; v.deathCause = '탈출'; }
          else { dead++; this.killPerson(v, b5flood ? '터널 익사' : '터널 방사능'); }
        }
        this.tunnelTries++; this.escaped += esc; sim.counters.escaped = (sim.counters.escaped || 0) + esc;
        if (esc) giveNick(sim, lead, '터널 탈출자', '남쪽 터널을 뚫고 탈출');
        sim.emit(esc ? 'good' : 'hot', `🚇 남쪽 터널 탈출 결행(${vols.length}명 · R=${R.toFixed(1)} · ${b5flood ? 'B5 침수' : 'B5 건조'}): 탈출 ${esc}명 · 조난 ${dead}명`, { key: 'tunnel' + this.tunnelTries, perDay: 9, always: true, toast: true, title: '남쪽 터널 탈출', personId: esc ? lead.id : null, weight: 3.0 });
        sim.addTurning(`D${sim.day}: 🚇 남쪽 터널 탈출 결행 — 탈출 ${esc}명 / 조난 ${dead}명`, 3.0);
        if (sim.hooks.onPeopleChange) sim.hooks.onPeopleChange();
        break;
      }
      default: return false;
    }
    return true;
  }

  // ---------- 상황 즉시 투하 ----------
  situation(id) {
    const sim = this.sim, rng = sim.rngSim;
    const alive = sim.people.filter(p => p.alive);
    const n = Math.max(1, alive.length);
    switch (id) {
      case 'nuke': {
        this.radClock = sim.time; this.radMilestone = 0;
        sim.emit('hot', '☢️ 핵 재폭발! 방사능이 다시 1000으로 치솟았다 — 7-10 법칙 감쇠를 처음부터 다시 시작', { key: 'nuke', perDay: 9, always: true, toast: true, title: '핵·방사능', weight: 3 });
        sim.addTurning(`D${sim.day}: ☢️ 핵 재폭발 — 방사능 1000 리셋`, 3);
        break;
      }
      case 'flood': {
        this.pumpOff = true; this.pumpStopDay = 0; this.floodMul = 2.5;
        sim.emit('hot', '🌊 지하수 급격히 유입! 배수 펌프 정지 상태에서 수위가 2.5배 속도로 차오른다', { key: 'floodev', perDay: 9, always: true, toast: true, title: '지하수 침수', weight: 2.8 });
        sim.addTurning(`D${sim.day}: 🌊 지하수 급유입 — 침수 가속`, 2.8);
        break;
      }
      case 'zombie': {
        let inj = 0, dead = 0;
        for (let i = 0; i < Math.min(14, alive.length); i++) { const p = rng.pick(alive); if (p.alive && !p.injured) { p.injured = true; p.hp = Math.max(10, p.hp - 28); inj++; } }
        sim.emit('hot', `🧟 원인 모를 감염 — 역 안에서 ${inj}명이 갑자기 쓰러졌다(격리·병실行)`, { key: 'zombieev', perDay: 9, always: true, toast: true, title: '좀비 바이러스', weight: 2.4 });
        break;
      }
      case 'army': {
        if (!this.rescueAt) { this.rescueAt = sim.time + DAY_LEN * 4; sim.emit('good', '🪖 군대 투입 — 구조 헬기가 출동했다. 약 4일 후 여의나루역 상공에 도착 예정', { key: 'army', perDay: 9, always: true, toast: true, title: '군대 투입', weight: 2.6 }); sim.addTurning(`D${sim.day}: 🪖 군 구조 헬기 출동 — ETA 4일`, 2.6); }
        else sim.emit('sys', '🪖 군대 투입 — 구조대가 이미 이동 중이다', { key: 'army2', perDay: 9, always: true, toast: true });
        break;
      }
      case 'bridge': {
        this.locked = !this.locked;
        sim.emit('sys', this.locked ? '⛔ 출구 철문 봉쇄 — 외부인의 출입을 차단했다(정찰대 노크 없음)' : '🟢 출구 철문 개방 — 외부인의 접근이 가능해졌다', { key: 'bridge', perDay: 9, always: true, toast: true, title: '출구 봉쇄', weight: 1.8 });
        break;
      }
      case 'siren': {
        sim.counters.conflicts++;
        for (let i = 0; i < Math.min(3, alive.length); i++) { const p = rng.pick(alive); p.injured = true; p.hp = Math.max(10, p.hp - 20); }
        sim.emit('warn', '📢 역내 사이렌 오작동 — 패닉에 빠진 주민 3명이 부상했다', { key: 'siren', perDay: 9, always: true, toast: true, title: '사이렌', weight: 1.8 });
        break;
      }
      case 'blackout': {
        this.battery = 0; this.blackout = true; this.powerOutUntil = sim.time + DAY_LEN * 2;
        sim.emit('hot', '🔌 정전 — 발전기 고장으로 2일간 역내 전원 차단(암흑)', { key: 'blackout', perDay: 9, always: true, toast: true, title: '정전', weight: 2.1 });
        break;
      }
      case 'rain': {
        this.level = Math.min(16.2, this.level + 0.9); this.water += n * 2;
        sim.emit('hot', `🌧 폭우 — 지상 빗물이 역으로 흘러들어 수위 +0.9m, 식수 +${n * 2}인분`, { key: 'rain', perDay: 9, always: true, toast: true, title: '폭우', weight: 2.2 });
        break;
      }
      case 'supply': {
        this.food += n * 4; this.water += n * 3; this.battery = Math.min(100, this.battery + 30);
        sim.emit('good', `📦 보급 투하 — 식량 +${n * 4} · 물 +${n * 3} · 배터리 +30%`, { key: 'supply', perDay: 9, always: true, toast: true, title: '보급 투하', weight: 2.2 });
        break;
      }
      case 'rumor': {
        sim.counters.lies++; sim.counters.rumorSpread += 3;
        sim.emit('warn', '🗣 거짓 소문:「식량이 내일이면 바닥난다」— 주민들이 패닉에 빠져 배급을 두 배로 요구했다(식수·식량 소모 증가)', { key: 'rumor', perDay: 9, always: true, toast: true, title: '거짓 소문', weight: 1.7 });
        this.food = Math.max(0, this.food - n); this.water = Math.max(0, this.water - n);
        break;
      }
      case 'theft': {
        const steal = Math.round(this.food * 0.08) + 10; this.food = Math.max(0, this.food - steal); sim.counters.thefts++; sim.counters.conflicts++;
        const thief = alive.length ? rng.pick(alive) : null; if (thief) giveNick(sim, thief, '밤도둑', '식량 도난');
        sim.emit('warn', `🥷 식량 도난 — 식량 ${steal}인분 소실${thief ? ` (범인 ${thief.name})` : ''}`, { key: 'theft', perDay: 9, always: true, toast: true, title: '식량 도난', personId: thief ? thief.id : null, weight: 1.7 });
        break;
      }
      default: sim.emit('sys', `상황 투하: ${id}`, { key: 'sit-' + id, perDay: 9, always: true, toast: true });
    }
  }

  // ---------- 통계/미션/리포트 ----------
  stats() {
    const sim = this.sim;
    let alive = 0, injured = 0;
    for (const p of sim.people) if (p.alive) { alive++; if (p.injured) injured++; }
    return { kind: 'subway', alive, injured, food: Math.round(this.food), water: Math.round(this.water), level: +this.level.toFixed(2), rad: +this.rad().toFixed(2), power: Math.round(this.battery), blackout: this.blackout ? 1 : 0, dead: this.deaths, escaped: this.escaped, tunnel: this.tunnelTries, radio: this.radioSent };
  }
  series() { return { aLabel: '생존자', bLabel: '방사능', aKey: 'alive', bKey: 'rad', extra: { label: '수위(m)', key: 'level' } }; }

  checkMission(m) {
    const sim = this.sim, st = this.stats();
    const targets = sim.missionTargets(m);
    switch (m.type) {
      case 'survive100': {
        const pct = Math.min(100, (sim.day - 1) / sim.totalDays * 100);
        if (sim.day > sim.totalDays) return { progress: 100, status: targets.some(p => p.alive) ? 'done' : 'failed', result: `역내 생존 ${st.alive}명 · 탈출 ${st.escaped}명` };
        return { progress: pct, status: 'active', result: `${sim.day - 1}/${sim.totalDays}일` };
      }
      case 'monopolize': {
        const t = m.scope === 'person' ? targets[0] : [...sim.people].sort((a, b) => (b.gathered || 0) - (a.gathered || 0))[0];
        if (!t) return { progress: 0, status: 'active', result: '대상 없음' };
        const g = Math.round(t.gathered || 0);
        return { progress: Math.min(100, g / 100 * 100), status: g >= 100 ? 'done' : (t.alive ? 'active' : 'failed'), result: `${t.name} 조달 ${g}` };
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
        return { progress: this.canGoOutside() ? 50 : Math.min(45, 40 * (1 - this.rad() / 1000)), status: 'active', result: this.canGoOutside() ? '외출 가능 — 남쪽 터널 탈출 결행 준비' : `방사능 ${st.rad} — 외출 불가` };
      }
      case 'order': {
        const c = sim.counters.conflicts;
        if (c >= 6) return { progress: 0, status: 'failed', result: `갈등 ${c}건` };
        if (sim.day > 20 && c <= 1) return { progress: 100, status: 'done', result: `갈등 ${c}건` };
        return { progress: Math.max(0, 100 - c * 14), status: 'active', result: `갈등 ${c}건` };
      }
      case 'rumor': {
        const n = sim.counters.rumorSpread + sim.counters.lies;
        return { progress: Math.min(100, n / 8 * 100), status: n >= 8 ? 'done' : 'active', result: `소문 ${n}회` };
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
      .map(p => ({ p, score: (p.nick ? 8 : 0) + (p.gathered || 0) * 0.2 + (p.pedaling ? 3 : 0) + (tagOn(p, 'medic') ? 4 : 0) }))
      .sort((a, b) => b.score - a.score).slice(0, 6)
      .map(x => ({ id: x.p.id, name: x.p.name, nick: x.p.nick, job: x.p.job, alive: true, note: `${x.p.floor}층 · ${x.p.job}${x.p.nick ? ' · ' + x.p.nickReason : ''}` }));
  }
  endSummary() { return { summary: this.stats() }; }
}
