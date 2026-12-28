// 도시 맵 — AI 군대 vs 학습 좀비 (죽음으로 배우는 좀비 · 오학습 밈 · 다리 봉쇄 · 스타디움 사이렌)
import { DAY_LEN, MEME_PROPS } from './data.js';
import { giveNick } from './people.js';

export const CITY = {
  W: 1600, H: 1000,
  river: { x: 0, y: 560, w: 1600, h: 100 },
  bridge: { x: 760, y: 528, w: 80, h: 172 },
  stadium: { cx: 1400, cy: 190, rx: 168, ry: 100 },
  sewer: { x: 1060, y: 720, w: 480, h: 220, name: '하수도' },
  places: [
    { id: 'homeA', name: '주거지 A', x: 90, y: 90, w: 270, h: 180, kind: 'house' },
    { id: 'alley1', name: '골목', x: 372, y: 96, w: 60, h: 170, kind: 'alley' },
    { id: 'homeB', name: '주거지 B', x: 440, y: 90, w: 260, h: 180, kind: 'house' },
    { id: 'alley2', name: '골목', x: 712, y: 96, w: 56, h: 170, kind: 'alley' },
    { id: 'jjim', name: '찜질방', x: 80, y: 330, w: 150, h: 100, kind: 'poi' },
    { id: 'cvs', name: '편의점', x: 248, y: 340, w: 104, h: 80, kind: 'poi' },
    { id: 'chicken', name: '치킨집', x: 370, y: 340, w: 104, h: 80, kind: 'poi' },
    { id: 'center', name: '주민센터', x: 492, y: 328, w: 160, h: 104, kind: 'poi' },
    { id: 'hospital', name: '병원', x: 670, y: 300, w: 162, h: 132, kind: 'poi' },
    { id: 'police', name: '경찰서', x: 850, y: 300, w: 150, h: 122, kind: 'poi' },
    { id: 'base', name: '군부대', x: 1040, y: 280, w: 260, h: 172, kind: 'mil' },
    { id: 'sewer', name: '하수도', x: 1060, y: 720, w: 480, h: 220, kind: 'sewer' },
    { id: 'homeC', name: '주거지 C', x: 100, y: 730, w: 270, h: 210, kind: 'house' },
    { id: 'homeD', name: '주거지 D', x: 440, y: 730, w: 270, h: 210, kind: 'house' },
  ],
  houses: [
    // 북쪽 (안전 구역)
    { x: 110, y: 112, w: 92, h: 56, north: true }, { x: 218, y: 112, w: 92, h: 56, north: true },
    { x: 110, y: 192, w: 92, h: 56, north: true }, { x: 218, y: 192, w: 92, h: 56, north: true },
    { x: 452, y: 112, w: 92, h: 56, north: true }, { x: 560, y: 112, w: 92, h: 56, north: true },
    { x: 452, y: 192, w: 92, h: 56, north: true }, { x: 560, y: 192, w: 92, h: 56, north: true },
    // 남쪽 (구시가지 = 좀비 구역)
    { x: 122, y: 752, w: 100, h: 64, north: false }, { x: 248, y: 752, w: 100, h: 64, north: false },
    { x: 122, y: 852, w: 100, h: 64, north: false }, { x: 248, y: 852, w: 100, h: 64, north: false },
    { x: 462, y: 752, w: 100, h: 64, north: false }, { x: 590, y: 752, w: 100, h: 64, north: false },
    { x: 462, y: 852, w: 100, h: 64, north: false }, { x: 590, y: 852, w: 100, h: 64, north: false },
  ],
  dayPOIs: [[80, 330, 150, 100], [248, 340, 104, 80], [370, 340, 104, 80], [492, 328, 160, 104], [670, 300, 162, 132], [850, 300, 150, 122]],
};

const cellKey = (x, y) => ((x / 100) | 0) + ((y / 100) | 0) * 64;

export class CityWorld {
  constructor(sim) { this.sim = sim; }
  get W() { return CITY.W; }
  get H() { return CITY.H; }

  init() {
    const sim = this.sim, rng = sim.rngWorld;
    this.zombies = []; this.spawnQueue = []; this.tracers = [];
    this.zSeq = 0; this.kills = 0; this.deaths = 0; this.zombieDeaths = 0;
    this.dayLearns = 0; this.dayMeme = 0; this.learnTotal = 0;
    this.bridgeBlocked = true; this.curfew = false; this.armedAllowed = false;
    this.sirenUntil = 0; this.sirenWas = false; this.sirenUses = 0;
    this.rainUntil = 0; this.blackoutUntil = 0;
    this.lastMilestone = 0;
    this.houses = CITY.houses.map(h => ({ ...h, lit: rng.chance(0.5) }));
    this.northHouses = this.houses.map((h, i) => h.north ? i : -1).filter(i => i >= 0);
    this.southHouses = this.houses.map((h, i) => h.north ? -1 : i).filter(i => i >= 0);

    for (const p of sim.people) {
      p.role = p.job === '군인' ? 'soldier' : p.job === '경찰관' ? 'police' : 'civilian';
      p.kills = 0; p.ammo = 0; p.cd = 0; p.armed = false;
      p.speed = 56 + rng.range(-6, 6) + (p.traits.stamina - 50) * 0.12;
      p.retargetT = rng.range(0, 1.2); p.attackT = 0; p.resupplyT = 0;
      p.zTarget = null; p.tx = p.x; p.ty = p.y; p.mode = 'idle';
    }
    // 군인 배치
    const soldiers = sim.people.filter(p => p.role === 'soldier');
    soldiers.forEach((p, i) => {
      if (i < 30) { const b = CITY.places.find(q => q.id === 'base'); p.post = { x: rng.range(b.x + 10, b.x + b.w - 10), y: rng.range(b.y + 10, b.y + b.h - 10), r: 34 }; p.resupply = { x: 1170, y: 366 }; }
      else if (i < 40) { p.post = { x: rng.range(766, 834), y: rng.range(498, 548), r: 16 }; p.resupply = { x: 1170, y: 366 }; }
      else if (i < 52) { const a = rng.range(0, Math.PI * 2), rr = rng.range(10, CITY.stadium.ry * 0.7); p.post = { x: CITY.stadium.cx + Math.cos(a) * rr, y: CITY.stadium.cy + Math.sin(a) * rr * 0.8, r: 30 }; p.resupply = { x: 1170, y: 366 }; }
      else { p.post = { x: rng.range(640, 1220), y: rng.range(470, 525), r: 110 }; p.resupply = { x: 1170, y: 366 }; }
      p.x = p.post.x; p.y = p.post.y; p.tx = p.x; p.ty = p.y; p.ammo = 16; p.home = -1;
    });
    const police = sim.people.filter(p => p.role === 'police');
    for (const p of police) {
      p.post = { x: rng.range(852, 998), y: rng.range(302, 420), r: 46 };
      p.resupply = { x: 925, y: 362 };
      p.x = p.post.x; p.y = p.post.y; p.tx = p.x; p.ty = p.y; p.ammo = 10; p.home = -1;
    }
    // 시민 배치 — 북쪽 생활권
    for (const p of sim.people) {
      if (p.role !== 'civilian') continue;
      p.home = rng.pick(this.northHouses);
      const h = this.houses[p.home];
      p.x = h.x + rng.range(10, h.w - 10); p.y = h.y + rng.range(10, h.h - 10);
      p.tx = p.x; p.ty = p.y;
    }
    // 초기 좀비: 남쪽 200 + 북쪽 골목/하수구 30
    for (let i = 0; i < 200; i++) this.zombies.push(this.newZombie(rng.range(60, 1540), rng.range(690, 960), rng));
    for (let i = 0; i < 18; i++) this.zombies.push(this.newZombie(rng.range(372, 768), rng.range(100, 270), rng));

    sim.emit('sys', `🏙 도시 시드 #${sim.seed} — 시민 ${sim.people.filter(p => p.role === 'civilian').length} · 경찰 ${police.length} · 군인 ${soldiers.length} vs 좀비 ${this.zombies.length}`, { key: 'init', perDay: 9, always: true });
  }

  newZombie(x, y, rng) {
    const z = { n: ++this.zSeq, x, y, tx: x, ty: y, speed: 50 + rng.range(-4, 8), learned: false, knowGun: false, knowBarricade: false, meme: null, memeReason: '', prey: null, spreadTarget: null, spreadLeft: 0, spreadCd: rng.range(0, 2), attackT: 0, barricadeT: 0, retargetT: rng.range(0, 1.2), dead: false, learnedDay: 0, hasTarget: false };
    return z;
  }

  // 그룹 배치로 새로 추가된 인물 배치(결정적: rngSim 사용)
  placeNew(p, idx) {
    const rng = this.sim.rngSim;
    p.role = p.job === '군인' ? 'soldier' : p.job === '경찰관' ? 'police' : 'civilian';
    p.kills = 0; p.ammo = 0; p.cd = 0; p.armed = false; p.hp = 100; p.alive = true; p.deathDay = 0; p.deathCause = '';
    p.speed = 56 + rng.range(-6, 6) + (p.traits.stamina - 50) * 0.12;
    p.retargetT = rng.range(0, 1.2); p.attackT = 0; p.resupplyT = 0; p.zTarget = null; p.threat = null;
    if (p.role === 'soldier') { p.post = { x: rng.range(1048, 1292), y: rng.range(288, 444), r: 40 }; p.resupply = { x: 1170, y: 366 }; p.x = p.post.x; p.y = p.post.y; p.ammo = 16; p.home = -1; }
    else if (p.role === 'police') { p.post = { x: rng.range(852, 998), y: rng.range(302, 420), r: 46 }; p.resupply = { x: 925, y: 362 }; p.x = p.post.x; p.y = p.post.y; p.ammo = 10; p.home = -1; }
    else { p.home = rng.pick(this.northHouses); const h = this.houses[p.home]; p.x = h.x + rng.range(10, h.w - 10); p.y = h.y + rng.range(10, h.h - 10); }
    p.tx = p.x; p.ty = p.y; p.state = 'idle'; p.stateText = '대기';
  }

  // ---------- 그리드 ----------
  _buildGrids() {
    this.zgrid = new Map(); this.pgrid = new Map();
    for (const z of this.zombies) { if (z.dead) continue; const k = cellKey(z.x, z.y); let a = this.zgrid.get(k); if (!a) this.zgrid.set(k, a = []); a.push(z); }
    for (const p of this.sim.people) { if (!p.alive) continue; const k = cellKey(p.x, p.y); let a = this.pgrid.get(k); if (!a) this.pgrid.set(k, a = []); a.push(p); }
  }
  _nearZ(x, y, r) {
    const out = []; const c0x = ((x - r) / 100) | 0, c1x = ((x + r) / 100) | 0, c0y = ((y - r) / 100) | 0, c1y = ((y + r) / 100) | 0;
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) { const a = this.zgrid.get(cx + cy * 64); if (a) for (const z of a) out.push(z); }
    return out;
  }
  _nearP(x, y, r) {
    const out = []; const c0x = ((x - r) / 100) | 0, c1x = ((x + r) / 100) | 0, c0y = ((y - r) / 100) | 0, c1y = ((y + r) / 100) | 0;
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) { const a = this.pgrid.get(cx + cy * 64); if (a) for (const p of a) out.push(p); }
    return out;
  }

  // ---------- 시간/상태 ----------
  hour() { return ((this.sim.time % DAY_LEN) / DAY_LEN) * 24; }
  isNight() { const h = this.hour(); return h >= 19 || h < 6; }
  sirenActive() { return this.sim.time < this.sirenUntil; }
  isRain() { return this.sim.time < this.rainUntil; }
  isBlackout() { return this.sim.time < this.blackoutUntil; }

  // ---------- 이동 ----------
  waypoint(e, tx, ty) {
    const BR = 800, yN = 516, yS = 704;
    const zone = e.y < 552 ? 'N' : e.y > 668 ? 'S' : 'B';
    const tz = ty < 552 ? 'N' : ty > 668 ? 'S' : 'B';
    if (zone === 'B' || zone === tz) return [tx, ty];
    if (zone === 'N') { if (e.x > 752 && e.x < 848 && e.y > 470) return [BR, ty]; return [BR, yN]; }
    if (zone === 'S') { if (e.x > 752 && e.x < 848 && e.y < 720) return [BR, ty]; return [BR, yS]; }
    return [tx, ty];
  }
  moveEntity(e, tx, ty, sp, dt) {
    const [gx, gy] = this.waypoint(e, tx, ty);
    const dx = gx - e.x, dy = gy - e.y; const d = Math.hypot(dx, dy);
    if (d > 0.001) {
      const st = sp * dt;
      const py = e.y;
      if (d <= st) { e.x = gx; e.y = gy; } else { e.x += dx / d * st; e.y += dy / d * st; }
      // 강(560~660)은 다리(x 760~840)로만 통행
      if (e.y > 552 && e.y < 668 && !(e.x > 760 && e.x < 840)) {
        if (py <= 552) e.y = 552; else if (py >= 668) e.y = 668; else e.x = Math.max(761, Math.min(839, e.x));
      }
    }
    e.x = Math.max(14, Math.min(CITY.W - 14, e.x)); e.y = Math.max(14, Math.min(CITY.H - 14, e.y));
  }

  // ---------- 메인 틱 ----------
  tick(dt) {
    const sim = this.sim, rng = sim.rngSim;
    this._buildGrids();
    const night = this.isNight();
    const siren = this.sirenActive();
    if (siren !== this.sirenWas) {
      this.sirenWas = siren;
      if (!siren) sim.emit('sys', '📢 스타디움 사이렌 종료 — 살아남은 빨강 좀비들이 다시 흩어졌다', { key: 'sirenEnd', perDay: 9, always: true, weight: 1.5 });
    }
    const rain = this.isRain();
    const tnow = sim.time;

    // --- 군인/경찰 ---
    for (const p of sim.people) {
      if (!p.alive) continue;
      if (p.role === 'soldier') this.tickGuard(p, dt, 142, 0.48, 0.5, 16);
      else if (p.role === 'police') this.tickGuard(p, dt, 106, 0.40, 0.65, 10);
      else this.tickCivilian(p, dt, night, rain);
    }

    // --- 좀비 ---
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.dead) continue;
      this.tickZombie(z, dt, night, siren, rain);
    }
    // 스폰 대기열
    if (this.spawnQueue.length) {
      for (const q of this.spawnQueue) this.zombies.push(this.newZombie(q.x, q.y, rng));
      this.spawnQueue.length = 0;
    }
    if (this.zombies.length > 1200) this.zombies = this.zombies.filter(z => !z.dead || (z === this.zombies[this.zombies.length - 1]));
    // tracers 수명
    for (let i = this.tracers.length - 1; i >= 0; i--) { this.tracers[i].ttl -= dt; if (this.tracers[i].ttl <= 0) this.tracers.splice(i, 1); }
  }

  shoot(p, z, hitP, cause) {
    const sim = this.sim, rng = sim.rngSim;
    p.ammo--; p.cd = p.cdSet;
    this.tracers.push({ x1: p.x, y1: p.y, x2: z.x, y2: z.y, ttl: 0.16, color: p.role === 'soldier' ? '#9be37a' : p.role === 'police' ? '#6fb6ff' : '#f0c674' });
    let hit = hitP + (z.learned ? -0.16 : 0.06);
    if (rng.chance(hit)) this.killZombie(z, cause, p);
    if (this.tracers.length > 120) this.tracers.splice(0, this.tracers.length - 120);
  }

  tickGuard(p, dt, range, hitP, cdTime, maxAmmo) {
    const sim = this.sim, rng = sim.rngSim;
    p.cd -= dt; p.cdSet = cdTime;
    p.retargetT -= dt;
    // 탄약 보급
    if (p.ammo <= 0) {
      const rs = p.resupply; const d = Math.hypot(rs.x - p.x, rs.y - p.y);
      p.state = '보급'; p.stateText = '탄약 보급';
      if (d > 14) this.moveEntity(p, rs.x, rs.y, p.speed * 1.15, dt);
      else { p.resupplyT += dt; if (p.resupplyT > 1.2) { p.ammo = maxAmmo; p.resupplyT = 0; } }
      return;
    }
    if (p.retargetT <= 0 || (p.zTarget && p.zTarget.dead)) {
      p.retargetT = 0.42 + rng.range(0, 0.3);
      let best = null, bd = 1e9;
      for (const z of this._nearZ(p.x, p.y, range)) {
        if (z.dead) continue; const d = Math.hypot(z.x - p.x, z.y - p.y);
        if (d < range && d < bd) { bd = d; best = z; }
      }
      p.zTarget = best;
      if (!best) { // 순찰
        const a = rng.range(0, Math.PI * 2), rr = Math.sqrt(rng.f()) * p.post.r;
        p.tx = p.post.x + Math.cos(a) * rr; p.ty = p.post.y + Math.sin(a) * rr;
      }
    }
    const z = p.zTarget;
    if (z && !z.dead) {
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      p.state = '교전'; p.stateText = '좀비 사격';
      if (d > range * 0.94) {
        // 거리 유지: 사거리 안으로 들어오면 그 자리에서 사격, 멀면 추격(최대 160)
        const pd = Math.hypot(p.post.x - p.x, p.post.y - p.y);
        if (pd < p.post.r + 130) this.moveEntity(p, z.x, z.y, p.speed, dt);
        else this.moveEntity(p, p.post.x, p.post.y, p.speed, dt);
      }
      if (d <= range && p.cd <= 0 && p.ammo > 0) this.shoot(p, z, hitP, '총기');
    } else {
      p.state = '순찰'; p.stateText = '순찰';
      this.moveEntity(p, p.tx, p.ty, p.speed * 0.7, dt);
    }
  }

  tickCivilian(p, dt, night, rain) {
    const sim = this.sim, rng = sim.rngSim;
    p.cd -= dt; p.retargetT -= dt;
    if (p.retargetT <= 0) {
      p.retargetT = 1.5 + rng.range(0, 0.9);
      let best = null, bd = 96;
      for (const z of this._nearZ(p.x, p.y, 96)) { if (z.dead) continue; const d = Math.hypot(z.x - p.x, z.y - p.y); if (d < bd) { bd = d; best = z; } }
      p.threat = best; p.zTarget = null;
      if (best && p.armed && p.ammo > 0) {
        p.mode = 'fight'; p.zTarget = best; p.state = '민병대 교전'; p.stateText = '권총 사격';
        if (bd < 46) { const dx = p.x - best.x, dy = p.y - best.y, dd = Math.hypot(dx, dy) || 1; p.tx = Math.max(20, Math.min(CITY.W - 20, p.x + dx / dd * 80)); p.ty = Math.max(20, Math.min(552, p.y + dy / dd * 80)); }
        else { p.tx = p.x; p.ty = p.y; }
      } else if (best) {
        p.mode = 'flee'; p.state = '도주'; p.stateText = '도주';
        const dx = p.x - best.x, dy = p.y - best.y, dd = Math.hypot(dx, dy) || 1;
        p.tx = Math.max(20, Math.min(CITY.W - 20, p.x + dx / dd * 210)); p.ty = Math.max(20, Math.min(552, p.y + dy / dd * 210));
      } else {
        p.mode = 'roam';
        if (night && (this.curfew || p.traits.fear > 55)) {
          const h = this.houses[p.home];
          p.tx = h.x + h.w / 2 + rng.range(-14, 14); p.ty = h.y + h.h / 2 + rng.range(-10, 10);
          p.state = '통금'; p.stateText = this.curfew ? '야간 통금(귀가)' : '집에 은신';
        } else {
          const poi = rng.pick(night ? [[80, 330, 150, 100], [248, 340, 104, 80], [370, 340, 104, 80], [670, 300, 162, 132], [850, 300, 150, 122]] : CITY.dayPOIs);
          p.tx = rng.range(poi[0] + 8, poi[0] + poi[2] - 8); p.ty = rng.range(poi[1] + 8, poi[1] + poi[3] - 8);
          p.state = night ? '야간 활동' : '생활'; p.stateText = night ? '야간 활동' : '생활';
        }
      }
    }
    const z = p.zTarget;
    if (p.armed && z && !z.dead) {
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (d < 110 && p.ammo > 0) {
        p.tx = p.x; p.ty = p.y;
        if (p.cd <= 0) { p.cd = 0.85; p.cdSet = 0.85; this.shoot(p, z, 0.38, '민병대 총'); }
      } else if (d >= 110) p.zTarget = null;
    }
    const sp = p.speed * (p.mode === 'flee' ? 1.32 : 1) * (rain ? 0.9 : 1);
    this.moveEntity(p, p.tx, p.ty, sp, dt);
  }

  // ---------- 좀비 AI ----------
  tickZombie(z, dt, night, siren, rain) {
    const sim = this.sim, rng = sim.rngSim;
    // 봉쇄선 접촉 → 사살
    if (this.bridgeBlocked && z.y > 628 && z.y < 668 && z.x > 756 && z.x < 844) {
      z.barricadeT += dt;
      if (z.barricadeT > 0.5) { this.killZombie(z, '봉쇄선', null); return; }
    } else z.barricadeT = 0;

    z.retargetT -= dt; z.spreadCd -= dt;
    if (z.retargetT <= 0 || !z.hasTarget) { z.retargetT = 1.2 + rng.range(0, 0.7); this.zombieThink(z, night, siren); }
    if (z.prey && !z.prey.alive) z.prey = null;
    if (z.prey) {
      const d = Math.hypot(z.prey.x - z.x, z.prey.y - z.y);
      if (d > 620) z.prey = null; else { z.tx = z.prey.x; z.ty = z.prey.y; }
    }
    if (z.spreadTarget && (z.spreadTarget.dead || z.spreadTarget.learned)) z.spreadTarget = null;
    if (z.spreadTarget) { z.tx = z.spreadTarget.x; z.ty = z.spreadTarget.y; }

    const sp = (z.learned ? 60 : 54) * (night ? 1.18 : 1) * (rain ? 0.85 : 1) * (z.meme ? 0.88 : 1);
    this.moveEntity(z, z.tx, z.ty, sp, dt);

    // 포식
    if (z.prey && z.prey.alive) {
      const d = Math.hypot(z.prey.x - z.x, z.prey.y - z.y);
      if (d < 11) {
        z.attackT += dt;
        if (z.attackT > 1.3) { z.attackT = 0; this.bite(z, z.prey); }
      } else if (z.attackT > 0) z.attackT -= dt * 0.5;
    }
    // 소문 전파
    if (z.learned && z.spreadLeft > 0 && z.spreadCd <= 0 && z.spreadTarget) {
      const r = z.spreadTarget, d = Math.hypot(r.x - z.x, r.y - z.y);
      if (d < 15) {
        z.spreadLeft--; z.spreadCd = 0.9;
        if (rng.chance(0.4)) this.learnZombie(r, '소문');
      }
    }
  }

  zombieThink(z, night, siren) {
    const sim = this.sim, rng = sim.rngSim;
    z.prey = null; z.spreadTarget = null; z.hasTarget = false;
    const south = z.y > 660;

    if (!z.learned) {
      if (siren) { // 군집 유인 — 빨강 좀비만 사이렌에 끌린다
        const st = CITY.stadium; const a = rng.range(0, Math.PI * 2), rr = rng.range(0, st.ry * 0.8);
        z.tx = st.cx + Math.cos(a) * rr; z.ty = st.cy + Math.sin(a) * rr * 0.9; z.hasTarget = true; return;
      }
      const prey = this.findPrey(z, false);
      if (prey) { z.prey = prey; z.tx = prey.x; z.ty = prey.y; z.hasTarget = true; return; }
      this.wander(z, rng, south); return;
    }

    // --- 학습한 좀비(노랑) ---
    if (night) { // 야간: 어두운 집 분산 습격 (한 집에서 한 마리 잡으면 그날 밤은 물러난다)
      const h = (z.raidDoneDay === sim.day || (z.n + sim.day) % 5 !== 0) ? null : this.pickDarkHouse(z, rng);
      if (h) {
        const cx = h.x + rng.range(14, h.w - 14), cy = h.y + rng.range(14, h.h - 14);
        z.tx = cx; z.ty = cy; z.hasTarget = true;
        // 집 안에 사람이 있으면 포식 대상
        const inside = this._nearP(cx, cy, 60).filter(p => p.alive && p.x > h.x && p.x < h.x + h.w && p.y > h.y && p.y < h.y + h.h && p.role === 'civilian' && !p.armed);
        if (inside.length) { z.prey = inside[(z.n + sim.day) % inside.length]; z.tx = z.prey.x; z.ty = z.prey.y; }
        return;
      }
    }
    if (z.spreadLeft > 0) { // 낮: 다른 좀비 곁으로 이동해 소문 전파
      const r = this.findRed(z);
      if (r) { z.spreadTarget = r; z.tx = r.x; z.ty = r.y; z.hasTarget = true; return; }
    }
    const prey = this.findPrey(z, true); // 학습 좀비는 무장(군인·경찰·무장 시민)을 피한다
    if (prey) { z.prey = prey; z.tx = prey.x; z.ty = prey.y; z.hasTarget = true; return; }
    if (z.meme) { // 오학습 밈: 소품을 끌고 자기 구역을 배회
      this.wander(z, rng, south, 120); return;
    }
    this.wander(z, rng, south);
  }

  wander(z, rng, south, rad = 320) {
    // 봉쇄 중이고 남쪽이면 북쪽으로 넘어가려다 봉쇄선에서 배운다(학습 전)
    let minY = 20, maxY = 980;
    if (z.learned && this.bridgeBlocked) { minY = 680; maxY = 975; } // 학습한 좀비는 봉쇄선을 피한다
    else if (z.y > 668) { minY = 680; maxY = 975; if (!this.bridgeBlocked) { minY = 40; maxY = 975; } }
    else { maxY = 548; minY = 30; }
    z.tx = Math.max(20, Math.min(CITY.W - 20, z.x + rng.range(-rad, rad))); z.ty = Math.max(minY, Math.min(maxY, z.y + rng.range(-rad, rad)));
    z.hasTarget = true;
  }

  findPrey(z, learned) {
    const sim = this.sim;
    const nearP = this._nearP(z.x, z.y, 430);
    let best = null, bd = 1e9;
    const zSouth = z.y > 660;
    for (const p of nearP) {
      if (!p.alive) continue;
      if (learned && (p.role !== 'civilian' || p.armed)) continue;
      if (learned && this.bridgeBlocked && zSouth && p.y < 560) continue;
      const d = (p.x - z.x) ** 2 + (p.y - z.y) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  findRed(z) {
    let best = null, bd = 1e9;
    const zSouth = z.y > 660;
    for (const o of this._nearZ(z.x, z.y, 380)) {
      if (o === z || o.dead || o.learned) continue;
      if (this.bridgeBlocked && zSouth && o.y < 560) continue;
      const d = (o.x - z.x) ** 2 + (o.y - z.y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  pickDarkHouse(z, rng) {
    // 어두운 집 중 가까운 곳(분산 습격: 좀비 번호로 시작 인덱스를 흩는다)
    const dark = this.houses.filter(h => !h.lit);
    if (!dark.length) return null;
    const pool = (this.bridgeBlocked && z.y > 660) ? dark.filter(h => !h.north) : dark;
    const arr = pool.length ? pool : dark;
    let best = null, bd = 1e9;
    const off = z.n % arr.length;
    for (let i = 0; i < arr.length; i++) {
      const h = arr[(off + i) % arr.length];
      const d = Math.hypot(h.x + h.w / 2 - z.x, h.y + h.h / 2 - z.y) + (h.north === (z.y < 560) ? 0 : 0);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }

  // ---------- 학습/사망 ----------
  learnZombie(z, cause) {
    if (z.learned || z.dead) return;
    const sim = this.sim;
    z.learned = true; z.learnedDay = sim.day; z.spreadLeft = 1; z.learnedCause = cause;
    if (cause === '총기' || cause === '민병대 총') z.knowGun = true;
    if (cause === '봉쇄선') z.knowBarricade = true;
    this.learnTotal++; this.dayLearns++; sim.counters.learns++;
    if (cause === '소문') sim.counters.rumorSpread += 2; else sim.counters.rumorSpread += 1;
    sim.emit('learn', `🟡 학습 전환: 좀비 #${z.n} — ‘${cause}’을(를) 학습해 노랑으로 변했다`, { key: 'learn', perDay: 2, weight: 1.3 });
  }

  killZombie(z, cause, killer) {
    if (z.dead) return;
    const sim = this.sim, rng = sim.rngSim;
    z.dead = true; this.kills++; this.zombieDeaths++;
    if (killer) killer.kills = (killer.kills || 0) + 1;
    if (cause === '봉쇄선') sim.counters.beliefs++;
    // 목격 반경 200px — 좀비만 사인 학습
    const wit = this._nearZ(z.x, z.y, 200);
    const witnesses = [];
    for (const o of wit) {
      if (o === z || o.dead || o.learned) continue;
      const d = Math.hypot(o.x - z.x, o.y - z.y);
      if (d <= 200) witnesses.push(o);
    }
    // 사망 1건당: 학습 전환 최대 1마리(확률 판정은 1회), 오학습 밈 최대 1마리(10%)
    const doLearn = witnesses.length > 0 && rng.chance(cause === '봉쇄선' ? 0.5 : 0.32);
    const doMeme = witnesses.length > 0 && rng.chance(0.07);
    let learnedHere = 0, memeHere = 0;
    for (const o of witnesses) {
      if (o.dead || o.learned) continue;
      if (doMeme && memeHere < 1 && !o.meme) {
        memeHere++;
        o.meme = rng.pick(MEME_PROPS); o.memeReason = cause;
        sim.counters.memes++; this.dayMeme++;
        sim.emit('meme', `🤡 오학습 밈: 좀비 #${o.n}가 ‘${o.meme}’을(를) 생존 비법으로 잘못 학습해 끌고 다닌다`, { key: 'meme', perDay: 2, weight: 1.7 });
        if (rng.chance(0.35)) sim.toast(`🤡 오학습 밈: 좀비 #${o.n}가 ‘${o.meme}’을 생존 비법으로 학습!`, { kind: 'meme', title: '오학습 밈', cooldownKey: 'meme' });
      } else if (doLearn && learnedHere < 1 && !o.meme) {
        this.learnZombie(o, cause === '봉쇄선' ? '봉쇄선' : '총기'); learnedHere++;
      }
    }
    // 밈 전파: 밈 좀비가 죽으면 근처 좀비가 같은 소품을 따라 배운다
    if (z.meme) {
      let spread = 0;
      for (const o of witnesses) {
        if (o.dead || o.learned || o.meme) continue;
        if (rng.chance(0.3)) { o.meme = z.meme; o.memeReason = '밈 사망'; sim.counters.memes++; this.dayMeme++; spread++; }
        if (spread >= 1) break;
      }
      if (spread > 0) sim.emit('meme', `🤡 오학습 밈 전파: ‘${z.meme}’을(를) 배운 좀비 ${spread}마리 추가`, { key: 'memespread', perDay: 2, weight: 1.4 });
    }
    if (learnedHere >= 4) {
      sim.emit('learn', `🟡 대량 학습 전파: ${learnedHere}마리 좀비가 ‘${cause}’ 사망을 목격해 노랑으로 전환`, { key: 'masslearn', perDay: 1, always: true, toast: true, title: '대량 학습 전파', weight: 2.4 });
    }
    if (this.learnTotal === 1) {
      sim.emit('learn', `🟡 첫 학습 좀비 등장 — 좀비 #${witnesses[0]?.n ?? z.n}가 ‘${cause}’ 사망을 목격했다`, { key: 'firstlearn', perDay: 9, always: true, toast: true, title: '첫 학습 전환', weight: 2.2 });
    }
  }

  bite(z, prey) {
    const sim = this.sim, rng = sim.rngSim;
    this.killPerson(prey, '물림');
    if (prey.role === 'civilian' && rng.chance(0.72)) this.spawnQueue.push({ x: prey.x + rng.range(-6, 6), y: prey.y + rng.range(-6, 6) });
    z.prey = null; z.hasTarget = false;
    if (this.isNight()) z.raidDoneDay = sim.day; // 야간 습격은 한 마리 잡으면 그날 밤은 물러난다
    if (prey.nick === '전역 2일 병장' || (prey.role === 'soldier' && rng.chance(0.04))) sim.addTurning(`D${sim.day}: 군인 ${prey.name} 사망 — 좀비에게 ‘총기’ 학습을 허용`, 1.6);
  }

  killPerson(p, cause) {
    const sim = this.sim;
    if (!p.alive) return;
    p.alive = false; p.deathDay = sim.day; p.deathCause = cause; p.state = 'dead'; p.stateText = '사망 · ' + cause;
    this.deaths++;
    const tagTxt = (p.role === 'soldier' ? '군인 ' : p.role === 'police' ? '경찰 ' : '') + p.name + (p.nick ? `(${p.nick})` : '');
    sim.emit('hot', `💀 ${tagTxt} 사망 — ${cause} (D${sim.day})`, { key: 'death', perDay: 2, personId: p.id, weight: 1.15 });
    if (sim.countAlive() === 0) sim.finish('extinct');
    if (sim.hooks.onPersonChange) sim.hooks.onPersonChange(p);
  }

  // ---------- 일일 ----------
  onNewDay() {
    const sim = this.sim, rng = sim.rngSim;
    // 집 조명 갱신(통금=전부 소등, 검은 밤)
    const dark = this.isBlackout();
    for (const h of this.houses) h.lit = (this.curfew || dark) ? false : rng.chance(0.5);
    // 하수도에서 새 좀비 무리 유입(장기전 유지)
    if (sim.day > 4 && sim.day % 6 === 0) {
      const add = 14 + rng.int(0, 16);
      for (let i = 0; i < add; i++) this.spawnQueue.push({ x: rng.range(1080, 1520), y: rng.range(730, 935) });
      sim.emit('warn', `🧟 하수도에서 새 좀비 무리 ${add}마리 유입 — 구시가지에 다시 빨강 좀비가 불어난다`, { key: 'wave', perDay: 9, always: true, toast: rng.chance(0.5), title: '좀비 무리 유입', weight: 1.6 });
    }
    if (this.dayMeme >= 3) sim.emit('meme', `🤡 오늘 오학습 밈 ${this.dayMeme}건 — 좀비 사회에 엉뚱한 생존 비법이 유행 중`, { key: 'memesum', perDay: 1, weight: 1.3 });
    this.dayLearns = 0; this.dayMeme = 0;
    const nightRule = this.curfew ? '야간 통금 시행 중(집 안 소등 → 학습 좀비 습격 위험↑)' : '야간 통금 없음';

    if (sim.day % 10 === 1 && sim.day > 1) {
      const s = this.stats();
      const line = `📊 D${sim.day - 1} 현황: 생존 ${s.alive} · 좀비 빨강 ${s.red} · 학습 노랑 ${s.learned} · 누적 학습 ${this.learnTotal} · ${nightRule}`;
      sim.emit('sys', line, { key: 'milestone', perDay: 9, always: true, weight: 1.9 });
    }
    // 군대 AI 전술 적응(밀스톤)
    if (this.learnTotal >= 40 && this.lastMilestone < 1) { this.lastMilestone = 1; sim.addTurning(`D${sim.day}: 학습 좀비 40마리 돌파 — 군부대 AI, 스타디움 유인을 포기하고 봉쇄선 사수로 전환`, 2.6); sim.emit('sys', '🪖 군부대 AI 분석: 학습 좀비가 군집 유인을 무시한다 — 봉쇄선 사수·야간 순찰로 전술 전환', { key: 'mi1', perDay: 9, always: true, toast: true, title: '군대 AI 전술 전환', weight: 2.6 }); }
    if (this.learnTotal >= 120 && this.lastMilestone < 2) { this.lastMilestone = 2; sim.addTurning(`D${sim.day}: 학습 좀비 120마리 — 다리 봉쇄선이 무력화되기 시작`, 2.8); }
    // 도덕 제약 OFF: 약탈·소요 등 갈등
    const theftP = 0.05 * sim.moralMul();
    if (rng.chance(theftP)) {
      const civs = sim.people.filter(p => p.alive && p.role === 'civilian');
      if (civs.length) {
        const p = rng.pick(civs); sim.counters.conflicts++; sim.counters.thefts++;
        const soldiersNear = sim.people.filter(s => s.alive && s.role === 'soldier').slice(0, 8);
        for (const s of soldiersNear) s.ammo = Math.max(0, s.ammo - 2);
        giveNick(sim, p, '밤도둑', '군부대 실탄 상자를 훔침');
        sim.emit('warn', `🥷 도난: ${p.name}${p.nick ? `(${p.nick})` : ''}가 군부대 실탄을 훔쳐 갔다 — 병사 8명 탄약 감소`, { personId: p.id, weight: 1.4 });
      }
    }
    if (sim.countAlive() === 0) sim.finish('extinct');
  }

  // ---------- 개입 액션 ----------
  action(name, arg) {
    const sim = this.sim, rng = sim.rngSim;
    switch (name) {
      case 'bridge': case 'toggleBridge': {
        this.bridgeBlocked = arg === undefined ? !this.bridgeBlocked : !!arg;
        sim.emit('sys', this.bridgeBlocked ? '⛔ 다리 봉쇄 ON — 군인이 다리 북단 봉쇄선을 사수한다(좀비 통행 차단)' : '🟢 다리 봉쇄 OFF — 다리가 열렸다. 좀비가 북쪽 생활권으로 넘어올 수 있다', { key: 'bridge', perDay: 9, always: true, toast: true, title: '다리 봉쇄', weight: 2.1 });
        sim.addTurning(this.bridgeBlocked ? `D${sim.day}: 다리 봉쇄 ON` : `D${sim.day}: 다리 봉쇄 해제 — 좀비 북상 위험`, 2.1);
        break;
      }
      case 'siren': {
        if (this.sirenActive()) { sim.toast('📢 사이렌이 이미 울리고 있다', { kind: 'info', cooldownKey: 'siren' }); break; }
        this.sirenUntil = sim.time + DAY_LEN * 1.0; this.sirenUses++;
        sim.emit('good', '📢 스타디움 사이렌 유인 발동 — 빨강 좀비들이 스타디움으로 끌려간다(학습 좀비는 무시)', { key: 'siren', perDay: 9, always: true, toast: true, title: '사이렌 유인', weight: 2.3 });
        sim.addTurning(`D${sim.day}: 스타디움 사이렌 유인 발동`, 2.3);
        break;
      }
      case 'curfew': {
        this.curfew = arg === undefined ? !this.curfew : !!arg;
        sim.emit('sys', this.curfew ? '🌙 야간 통금 ON — 밤이 되면 시민 귀가·집 소등(학습 좀비 습격 위험↑)' : '🌙 야간 통금 OFF — 밤에도 시민 활동, 집 일부 점등', { key: 'curfew', perDay: 9, always: true, toast: true, title: '야간 통금', weight: 1.9 });
        break;
      }
      case 'arm': case 'toggleArm': {
        this.armedAllowed = arg === undefined ? !this.armedAllowed : !!arg;
        let n = 0;
        if (this.armedAllowed) for (const p of sim.people) { if (p.alive && p.role === 'civilian' && !p.armed && rng.chance(0.36)) { p.armed = true; p.ammo = 8; n++; } }
        sim.emit('sys', this.armedAllowed ? `🔫 시민 무장 허용 — 시민 ${n}명에게 권총 지급(민병대)` : '🔫 시민 무장 해제', { key: 'arm', perDay: 9, always: true, toast: true, title: '시민 무장', weight: 2.0 });
        if (this.armedAllowed) sim.addTurning(`D${sim.day}: 시민 무장 허용 — 민병대 ${n}명`, 2.0);
        break;
      }
      default: return false;
    }
    return true;
  }

  // ---------- 상황 즉시 투하 ----------
  situation(id, payload = {}) {
    const sim = this.sim, rng = sim.rngSim;
    switch (id) {
      case 'nuke': {
        let zk = 0, pk = 0;
        const zs = this.zombies.filter(z => !z.dead); const zc = Math.floor(zs.length * 0.18); for (let i = 0; i < zc; i++) { const z = rng.pick(zs); if (!z.dead) { z.dead = true; zk++; this.zombieDeaths++; } }
        const ps = sim.people.filter(p => p.alive && p.role === 'civilian'); const pc = Math.floor(ps.length * 0.06); for (let i = 0; i < pc; i++) { const p = rng.pick(ps); if (p.alive) { this.killPerson(p, '핵 폭발'); pk++; } }
        sim.emit('hot', `☢️ 핵 폭발(도시) — 좀비 ${zk}마리 소멸, 시민 ${pk}명 사망. 방사능 낙진이 도시를 덮었다`, { key: 'nuke', perDay: 9, always: true, toast: true, title: '핵 폭발', weight: 3 });
        sim.addTurning(`D${sim.day}: ☢️ 핵 폭발 — 도시 절반이 낙진에 오염`, 3);
        break;
      }
      case 'flood': {
        this.bridgeBlocked = true; this.rainUntil = sim.time + DAY_LEN * 3;
        for (const h of this.houses) h.lit = false;
        sim.emit('hot', '🌊 폭우로 한강이 범람 — 다리 봉쇄선이 물에 잠기고 남쪽 저지대가 침수됐다(집 전체 소등)', { key: 'flood', perDay: 9, always: true, toast: true, title: '지하수 침수', weight: 2.5 });
        break;
      }
      case 'zombie': {
        let n = 0;
        for (let i = 0; i < 36; i++) { const inSouth = i < 24; this.spawnQueue.push({ x: inSouth ? rng.range(80, 1500) : rng.range(372, 760), y: inSouth ? rng.range(700, 950) : rng.range(100, 260) }); n++; }
        sim.emit('hot', `🧟 좀비 바이러스 확산 — 좀비 ${n}마리가 하수도·골목에서 추가 발생!`, { key: 'zombie', perDay: 9, always: true, toast: true, title: '좀비 바이러스', weight: 2.6 });
        if (!this.zombies.length) this._buildGrids();
        break;
      }
      case 'army': {
        // 민간인 중 일부를 군인으로 전환 증원 + 탄약 보급
        const civs = sim.people.filter(p => p.alive && p.role === 'civilian');
        let n = 0;
        for (const p of rng.shuffle([...civs])) {
          if (n >= 24) break;
          p.role = 'soldier'; p.job = '군인'; p.ammo = 16; p.armed = false; p.home = -1;
          p.post = { x: rng.range(1048, 1292), y: rng.range(288, 444), r: 40 }; p.resupply = { x: 1170, y: 366 };
          p.x = p.post.x; p.y = p.post.y; p.tx = p.x; p.ty = p.y; p.hp = 100; n++;
        }
        for (const s of sim.people) if (s.alive && s.role === 'soldier') s.ammo = 16;
        sim.emit('good', `🪖 군대 투입 — 시민 ${n}명이 군인으로 편성되고 전 병력 실탄 재보급`, { key: 'army', perDay: 9, always: true, toast: true, title: '군대 투입', weight: 2.4 });
        break;
      }
      case 'bridge': this.action('bridge', payload.value); break;
      case 'siren': this.action('siren'); break;
      case 'blackout': this.blackoutUntil = sim.time + DAY_LEN * 2; for (const h of this.houses) h.lit = false;
        sim.emit('hot', '🔌 정전 — 도시 전역 암흑 2일. 모든 집이 어두워졌다(학습 좀비 습격↑)', { key: 'blackout', perDay: 9, always: true, toast: true, title: '정전', weight: 2.2 }); break;
      case 'rain': this.rainUntil = sim.time + DAY_LEN * 2;
        sim.emit('sys', '🌧 폭우 — 좀비 이동 둔화·시민 활동 위축 (2일간)', { key: 'rain', perDay: 9, always: true, toast: true, title: '폭우', weight: 1.5 }); break;
      case 'supply': {
        let n = 0;
        for (const p of sim.people) { if (p.alive && (p.role === 'soldier' || p.role === 'police')) { p.ammo = (p.role === 'soldier' ? 16 : 10); n++; } }
        sim.emit('good', `📦 보급 투하 — 군·경 ${n}명 실탄 재보급 완료`, { key: 'supply', perDay: 9, always: true, toast: true, title: '보급 투하', weight: 1.9 }); break;
      }
      case 'rumor': {
        sim.counters.lies++; sim.counters.rumorSpread += 3;
        const cands = sim.people.filter(p => p.alive && p.role === 'civilian'); const tgt = cands.length ? rng.pick(cands) : null;
        if (tgt) { tgt.tx = CITY.stadium.cx; tgt.ty = CITY.stadium.cy; tgt.mode = 'roam'; giveNick(sim, tgt, '소문통', '거짓 소문 유포'); }
        for (let i = 0; i < Math.min(12, cands.length); i++) { const c = rng.pick(cands); c.tx = CITY.stadium.cx + rng.range(-60, 60); c.ty = CITY.stadium.cy + rng.range(-40, 40); c.mode = 'roam'; }
        sim.emit('warn', `🗣 거짓 소문:「스타디움에 구원군이 왔다」— 시민들이 스타디움으로 몰려간다`, { key: 'rumor', perDay: 9, always: true, toast: true, title: '거짓 소문', weight: 1.8, personId: tgt ? tgt.id : null }); break;
      }
      case 'theft': {
        sim.counters.thefts++; sim.counters.conflicts++;
        const thieves = sim.people.filter(p => p.alive && p.tags.thief && p.tags.thief.on);
        const p = thieves.length ? rng.pick(thieves) : (sim.people.filter(x => x.alive).length ? rng.pick(sim.people.filter(x => x.alive)) : null);
        if (p) giveNick(sim, p, '밤도둑', '식량·실탄 도난');
        for (const s of sim.people) if (s.alive && s.role === 'soldier' && rng.chance(0.3)) s.ammo = Math.max(0, s.ammo - 3);
        sim.emit('warn', `🥷 식량·실탄 도난 사건${p ? ` — 범인 ${p.name}${p.nick ? `(${p.nick})` : ''}` : ''}`, { key: 'theft', perDay: 9, always: true, toast: true, title: '식량 도난', personId: p ? p.id : null, weight: 1.6 });
        break;
      }
      default: {
        // 이 맵에 없는 상황은 규칙 기반 기본 효과
        sim.emit('sys', `상황 투하: ${id} (도시에는 제한적 효과)`, { key: 'sit-' + id, perDay: 9, always: true, toast: true });
      }
    }
  }

  // ---------- 통계/미션/리포트 ----------
  stats() {
    const sim = this.sim;
    let alive = 0, civ = 0, pol = 0, sol = 0;
    for (const p of sim.people) { if (!p.alive) continue; alive++; if (p.role === 'soldier') sol++; else if (p.role === 'police') pol++; else civ++; }
    let red = 0, learned = 0, memes = 0;
    for (const z of this.zombies) { if (z.dead) continue; if (z.learned) learned++; else red++; if (z.meme) memes++; }
    return { kind: 'city', alive, civ, pol, sol, zombies: red + learned, red, learned, dead: this.deaths, kills: this.kills, learns: this.learnTotal, memes: sim.counters.memes, spreads: sim.counters.rumorSpread, zombiesMeme: memes };
  }
  series() { return { aLabel: '생존자', bLabel: '좀비', aKey: 'alive', bKey: 'zombies', extra: { label: '학습 좀비', key: 'learned' } }; }

  checkMission(m) {
    const sim = this.sim, st = this.stats();
    const targets = sim.missionTargets(m);
    switch (m.type) {
      case 'survive100': {
        const pct = Math.min(100, (sim.day - 1) / Math.min(100, sim.totalDays) * 100);
        if (sim.day > sim.totalDays) return { progress: 100, status: targets.some(p => p.alive) ? 'done' : 'failed', result: m.scope === 'all' ? `생존 ${st.alive}명` : `${targets.filter(p => p.alive).length}/${targets.length}명 생존` };
        return { progress: pct, status: 'active', result: `${sim.day - 1}일 경과` };
      }
      case 'monopolize': {
        const all = sim.people.filter(p => (p.kills || 0) > 0);
        const maxK = all.reduce((mx, p) => Math.max(mx, p.kills || 0), 0) || 1;
        const t = m.scope === 'person' ? targets[0] : (m.scope === 'group' ? targets[0] : [...sim.people].sort((a, b) => (b.kills || 0) - (a.kills || 0))[0]);
        if (!t) return { progress: 0, status: 'active', result: '대상 없음' };
        if (m.scope === 'all') { const share = maxK >= 1 ? 100 : 0; return { progress: Math.min(100, maxK / 14 * 100), status: maxK >= 14 ? 'done' : 'active', result: `최다 격퇴 ${t.name} ${t.kills}마리` }; }
        const k = t.kills || 0;
        return { progress: Math.min(100, k / 12 * 100), status: k >= 12 ? 'done' : (t.alive ? 'active' : 'failed'), result: `${t.name} ${k}마리 격퇴` };
      }
      case 'protect': {
        if (!targets.length) return { progress: 0, status: 'failed', result: '대상 소실' };
        const aliveT = targets.filter(p => p.alive);
        if (aliveT.length === 0 && sim.day > 1) return { progress: 0, status: 'failed', result: '보호 대상 전원 사망' };
        if (sim.day > sim.totalDays) return { progress: 100, status: 'done', result: `${aliveT.length}/${targets.length}명 생존` };
        return { progress: 10 + Math.min(80, (sim.day - 1) / sim.totalDays * 80), status: 'active', result: `${aliveT.length}/${targets.length}명 생존` };
      }
      case 'escape':
        return { progress: 0, status: 'active', result: '도시에는 탈출로가 없다(다리 봉쇄선이 유일한 길)' };
      case 'order': {
        const c = sim.counters.conflicts;
        if (c >= 6) return { progress: 0, status: 'failed', result: `갈등 ${c}건` };
        if (sim.day > 15 && c <= 1) return { progress: 100, status: 'done', result: `갈등 ${c}건 — 질서 유지` };
        if (sim.day > sim.totalDays) return { progress: 100, status: 'done', result: `갈등 ${c}건` };
        return { progress: Math.max(0, 100 - c * 14), status: 'active', result: `갈등 ${c}건` };
      }
      case 'rumor': {
        const n = sim.counters.rumorSpread;
        return { progress: Math.min(100, n / 12 * 100), status: n >= 12 ? 'done' : 'active', result: `학습·전파 ${n}회` };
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
      .map(p => ({ p, score: (p.kills || 0) * 3 + (p.nick ? 6 : 0) + (p.armed ? 3 : 0) + (p.role === 'soldier' ? 2 : 0) }))
      .sort((a, b) => b.score - a.score).map(x => ({ id: x.p.id, name: x.p.name, nick: x.p.nick, job: x.p.job, alive: true, note: `${x.p.role === 'soldier' ? '군인' : x.p.role === 'police' ? '경찰' : '시민'} · 격퇴 ${x.p.kills || 0}마리${x.p.armed ? ' · 민병대' : ''}` }));
  }
  endSummary() { return { summary: this.stats() }; }
}
