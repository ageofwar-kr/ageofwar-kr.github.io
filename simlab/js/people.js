// 인물 생성·커스터마이징·별명·스냅샷(리플레이용)
import { RNG } from './rng.js';
import { NEEDS, TRAITS, TAGS, EXTRA_TAGS, SURNAMES, GIVEN, JOBS_COMMON, JOBS_ISLAND, JOBS_SUBWAY } from './data.js';

export const ALL_TAGS = [...TAGS, ...EXTRA_TAGS];

const clamp = (v, a = 1, b = 100) => Math.max(a, Math.min(b, Math.round(v)));

export function uniqueName(rng, used) {
  for (let i = 0; i < 80; i++) {
    const n = rng.pick(SURNAMES) + rng.pick(GIVEN);
    if (!used.has(n)) { used.add(n); return n; }
  }
  const n = rng.pick(SURNAMES) + rng.pick(GIVEN) + (used.size % 97);
  used.add(n);
  return n;
}

export function makePerson(rng, idx, used, opts = {}) {
  const gender = opts.gender || (rng.chance(0.5) ? 'M' : 'F');
  const needs = {}, traits = {}, tags = {};
  for (const n of NEEDS) needs[n.key] = rng.bell(55, 17);
  for (const t of TRAITS) traits[t.key] = rng.bell(45, 17);
  for (const t of ALL_TAGS) tags[t.key] = { on: false, level: 50, hidden: false };
  return {
    id: idx,
    name: opts.name || uniqueName(rng, used),
    age: opts.age || rng.int(19, 68),
    gender,
    job: opts.job || rng.pick(JOBS_COMMON),
    needs, traits, tags,
    alive: true, hp: 100, state: 'idle', stateText: '대기',
    nick: '', nickReason: '', llmThought: '', llmLine: '',
    deathDay: 0, deathCause: '',
    x: 0, y: 0, floor: 'B1', revealed: {},
  };
}

export function setTag(p, key, on = true, level = 100, hidden = false) {
  const g = p.tags[key] || (p.tags[key] = { on: false, level: 50, hidden: false });
  g.on = !!on; g.level = level; g.hidden = hidden;
  if (!on) return;
  // 성향 연동
  if (key === 'killer') { p.traits.aggression = Math.max(p.traits.aggression, 85); p.traits.kindness = Math.min(p.traits.kindness, 30); }
  if (key === 'obsess100') { p.traits.obsession = 100; p.needs.affection = Math.max(p.needs.affection, 85); }
  if (key === 'excon') { p.traits.aggression = clamp(p.traits.aggression + 15); p.traits.honesty = clamp(p.traits.honesty - 15); }
  if (key === 'traitor') { p.traits.honesty = Math.min(p.traits.honesty, 30); p.traits.selfish = Math.max(p.traits.selfish, 70); }
  if (key === 'thief') { p.traits.honesty = Math.min(p.traits.honesty, 35); }
  if (key === 'liar') { p.traits.honesty = Math.min(p.traits.honesty, 40); }
  if (key === 'monopolist') { p.traits.selfish = Math.max(p.traits.selfish, 75); }
  if (key === 'medic') { p.traits.intelligence = Math.max(p.traits.intelligence, 70); }
}

export function tagOn(p, key) { const g = p.tags[key]; return !!(g && g.on); }
export function tagLevel(p, key) { const g = p.tags[key]; return g && g.on ? g.level : 0; }
export function isHiddenTag(p, key) { const g = p.tags[key]; return !!(g && g.on && g.hidden && !p.revealed[key]); }

// ---------------- 프리셋 인물 풀 ----------------
export function buildPool(mapId, rng) {
  const used = new Set();
  const people = [];
  const add = (opts) => { const p = makePerson(rng, people.length, used, opts); people.push(p); return p; };

  if (mapId === 'city') {
    for (let i = 0; i < 220; i++) {
      const p = add({ job: rng.pick(JOBS_COMMON) });
      if (rng.chance(0.10)) setTag(p, 'learner', true, rng.int(50, 90));
      if (rng.chance(0.08)) setTag(p, 'gossip', true, rng.int(40, 80));
      if (rng.chance(0.03)) setTag(p, 'thief', true, rng.int(50, 85));
      if (rng.chance(0.04)) setTag(p, 'liar', true, rng.int(40, 80));
      if (rng.chance(0.02)) setTag(p, 'monopolist', true, rng.int(50, 85));
      if (rng.chance(0.01)) setTag(p, 'killer', true, rng.int(70, 95), true);
    }
    for (let i = 0; i < 30; i++) {
      const p = add({ job: '경찰관', age: rng.int(24, 55) });
      if (rng.chance(0.20)) setTag(p, 'medic', true, rng.int(40, 70));
      if (rng.chance(0.15)) setTag(p, 'learner', true, 60);
    }
    for (let i = 0; i < 60; i++) {
      const p = add({ job: '군인', age: rng.int(20, 42) });
      if (rng.chance(0.15)) setTag(p, 'medic', true, rng.int(40, 70));
      if (rng.chance(0.40)) setTag(p, 'learner', true, rng.int(50, 85));
      p.traits.stamina = Math.max(p.traits.stamina, 60);
    }
    // 웃긴 초기 별명
    const clerk = people.find(p => p.job === '주민센터 공무원'); if (clerk) { clerk.nick = '번호표 주무관'; clerk.nickReason = '주민센터 창구 공무원'; }
    const exSoldier = people.find(p => p.job === '군인'); if (exSoldier) { exSoldier.nick = '전역 2일 병장'; exSoldier.nickReason = '제대 이틀 차 재입대'; }
    const cvs = people.find(p => p.job === '편의점 알바'); if (cvs) { cvs.nick = '야간 알바'; cvs.nickReason = '편의점 야간 근무'; }
    return people;
  }

  if (mapId === 'island') {
    for (let i = 0; i < 120; i++) {
      const job = rng.pick(JOBS_ISLAND);
      const p = add({ gender: i === 0 ? 'F' : 'M', job });
      p.age = rng.int(20, 58);
      if (['의사', '간호사'].includes(job) || rng.chance(0.05)) setTag(p, 'medic', true, rng.int(55, 95));
    }
    const woman = people[0];
    woman.name = '양머리';
    woman.nick = '양머리'; woman.nickReason = '무인도에 단 한 명뿐인 여성';
    woman.age = 26;
    woman.needs.social = 85; woman.needs.affection = 80;
    // 전과자 20명 (숨김)
    const idxs = rng.shuffle(people.map((_, i) => i).filter(i => i !== 0)).slice(0, 20);
    for (const i of idxs) setTag(people[i], 'excon', true, 100, true);
    // 숨겨진 집착 100 1명
    const rest = people.map((_, i) => i).filter(i => i !== 0 && !idxs.includes(i));
    const obs = people[rng.pick(rest)];
    setTag(obs, 'obsess100', true, 100, true);
    obs.traits.obsession = 100;
    obs.nick = '그림자'; obs.nickReason = '양머리 뒤를 항상 따라다님';
    // 웃긴 초기 별명 소량
    const f = people.find(p => p.job === '어부'); if (f) { f.nick = '바다 사나이'; f.nickReason = '어부 출신'; }
    return people;
  }

  // subway — 312명, 층 분배: B5 120 · B4 60 · B2 72 · B1 60
  const floors = [['B5', 120], ['B4', 60], ['B2', 72], ['B1', 60]];
  for (const [fl, n] of floors) {
    for (let i = 0; i < n; i++) {
      const job = rng.pick(JOBS_SUBWAY);
      const p = add({ job });
      p.floor = fl;
      if (['의사', '간호사', '소방관'].includes(job) || rng.chance(0.03)) setTag(p, 'medic', true, rng.int(55, 95));
      if (rng.chance(0.10)) setTag(p, 'learner', true, rng.int(50, 85));
      if (rng.chance(0.04)) setTag(p, 'gossip', true, 60);
      if (rng.chance(0.02)) setTag(p, 'thief', true, 60, true);
    }
  }
  const staff = people.find(p => p.job === '역무원'); if (staff) { staff.nick = '첫차 역무원'; staff.nickReason = '여의나루역 역무원'; }
  const eng = people.find(p => p.job === '기관사'); if (eng) { eng.nick = '막차 기관사'; eng.nickReason = '기관사 출신'; }
  return people;
}

// ---------------- 별명 ----------------
export function giveNick(sim, p, nick, reason) {
  if (!p || !p.alive || !nick) return;
  if (p.nick === nick) return;
  p.nick = nick; p.nickReason = reason || '';
  sim.onNick(p, nick, reason || '');
}

// ---------------- 스냅샷(리플레이 저장용) ----------------
export function encodePool(people) {
  return people.map(p => {
    const tags = ALL_TAGS.map(t => {
      const g = p.tags[t.key] || {};
      return (g.on ? 1 : 0) | ((clamp(g.level || 50) & 127) << 1) | (g.hidden ? 256 : 0);
    });
    return [p.name, p.age, p.gender === 'F' ? 1 : 0, p.job,
      ...NEEDS.map(n => clamp(p.needs[n.key])), ...TRAITS.map(t => clamp(p.traits[t.key])), ...tags,
      p.floor || ''];
  });
}

export function decodePool(snap) {
  const people = [];
  for (let i = 0; i < snap.length; i++) {
    const r = snap[i];
    const p = {
      id: i, name: r[0], age: r[1], gender: r[2] ? 'F' : 'M', job: r[3],
      needs: {}, traits: {}, tags: {},
      alive: true, hp: 100, state: 'idle', stateText: '대기',
      nick: '', nickReason: '', llmThought: '', llmLine: '',
      deathDay: 0, deathCause: '', x: 0, y: 0, floor: '', revealed: {},
    };
    let k = 4;
    for (const n of NEEDS) p.needs[n.key] = clamp(r[k++]);
    for (const t of TRAITS) p.traits[t.key] = clamp(r[k++]);
    for (const t of ALL_TAGS) {
      const c = r[k++] | 0;
      p.tags[t.key] = { on: !!(c & 1), level: (c >> 1) & 127, hidden: !!(c & 256) };
    }
    p.floor = r[k] || '';
    people.push(p);
  }
  return people;
}

// 새 인물 한 명 만들기(그룹 배치에서 인원 늘릴 때)
export function newPersonFor(sim, idx) {
  const used = new Set(sim.people.map(p => p.name));
  const mapJobs = sim.mapId === 'island' ? JOBS_ISLAND : sim.mapId === 'subway' ? JOBS_SUBWAY : JOBS_COMMON;
  const rng = new RNG((sim.seed ^ 0x51ed270b) + idx * 7919);
  const p = makePerson(rng, idx, used, { job: rng.pick(mapJobs) });
  if (sim.mapId === 'subway') p.floor = 'B1';
  return p;
}
