/* ===== 뽕짝연주단 v1.1 — layout.js =====
   무대 치수와 단원 배치 계산만 담은 순수 모듈 (Three.js·DOM 없음 → Node 로 겹침 검증 가능)

   · 5단 계단형 무대: 1단 앞(아코디언·기타·베이스) → 5단 뒤(탬버린·퍼커션·추임새)
   · 파트마다 1인당 좌우 폭(SLOT)을 잡아 두고, 한 단이 무대 폭을 넘으면 이웃 단으로 옮긴다.
     어떤 편성에서도 악기·단원 발자국이 겹치지 않는다.
   · 모든 단원은 지휘자(무대 앞 가운데) 쪽을 바라본다. 관객은 +z 방향에서 무대를 본다. */

const STAGE = {
  halfW: 16.5,     // 본 무대 반폭(총 33m)
  back: 0.0,       // 본 무대 뒤 경계
  front: -11.30,   // 본 무대 앞 경계
  deck: 0.95,      // 본 무대 바닥 높이
  apronR: 3.40,    // 가운데 돌출(반원) 무대 반지름
  apronZ: -11.30,  // 돌출 무대 중심 = 본 무대 앞 경계선
  rim: 0.95,       // 단원이 설 수 있는 좌우 한계(가장자리 여유)
};
const CONDUCTOR_Z = -13.55;

/* 단별 높이·깊이 — 뒤로 갈수록 한 단씩 올라가는 계단형 무대 */
const TIERS = [
  { z: -10.40, y: 0.95, front: -11.30 },   // 1단 — 아코디언·기타·베이스
  { z: -8.95, y: 1.32, front: -9.70 },     // 2단 — 전자오르간·스트링스·국악 선율
  { z: -7.35, y: 1.69, front: -8.15 },     // 3단 — 드럼·관악
  { z: -5.85, y: 2.06, front: -6.65 },     // 4단 — 피아노·국악 타악
  { z: -3.98, y: 2.43, front: -4.78 },     // 5단 — 탬버린·퍼커션·추임새
];
/* 무대 기둥(단) 단계 — 앞 경계선과 윗면 높이 */
const STAGE_STEPS = [
  { front: -9.70, y: 1.32 },
  { front: -8.15, y: 1.69 },
  { front: -6.65, y: 2.06 },
  { front: -4.78, y: 2.43 },
  { front: -3.45, y: 2.80 },
  { front: -2.20, y: 3.17 },
  { front: -1.55, y: 3.54 },
];
const PART_GAP = 0.7;

/* 파트별 배치 — [단 번호, 1인당 좌우 폭, 같은 단 안 왼→오 순서, 앞뒤 보정] */
const SLOT = {
  accordion: [0, 1.02, 1], eguitar: [0, 1.06, 2], bass: [0, 1.08, 3],
  organ: [1, 1.90, 0], strings: [1, 1.15, 1], haegeum: [1, 0.95, 2], taepyeongso: [1, 0.90, 3],
  edrums: [2, 2.10, 0], saxophone: [2, 0.96, 1], trumpet: [2, 0.95, 2], trombone: [2, 1.12, 3],
  clarinet: [2, 0.90, 4], flute: [2, 0.90, 5],
  piano: [3, 2.70, 0, 0], kkwang: [3, 0.92, 1], janggu: [3, 1.20, 2], buk: [3, 1.35, 3], harmonica: [3, 0.88, 4],
  tamb: [4, 0.90, 0], perc: [4, 1.45, 1], shout: [4, 1.05, 2],
};

/* 파트별 발자국 상자(m) — 무대 위에서 악기 + 연주자가 실제로 차지하는 XZ 영역
   w = 좌우 반폭, d = 앞뒤 반깊이, dz = 중심의 앞뒤 치우침 */
const PART_BOX = {
  organ: { w: 0.86, d: 0.52, dz: 0.28 }, accordion: { w: 0.50, d: 0.36, dz: 0.12 },
  eguitar: { w: 0.50, d: 0.38, dz: 0.14 }, bass: { w: 0.52, d: 0.38, dz: 0.12 },
  edrums: { w: 1.00, d: 0.58, dz: 0.24 }, piano: { w: 0.78, d: 0.60, dz: 0.06 },
  saxophone: { w: 0.44, d: 0.34, dz: 0.16 }, trumpet: { w: 0.44, d: 0.34, dz: 0.16 },
  trombone: { w: 0.52, d: 0.36, dz: 0.18 }, clarinet: { w: 0.36, d: 0.30, dz: 0.12 },
  flute: { w: 0.36, d: 0.30, dz: 0.12 }, strings: { w: 0.50, d: 0.34, dz: 0.12 },
  tamb: { w: 0.34, d: 0.30, dz: 0.10 }, perc: { w: 0.62, d: 0.42, dz: 0.20 },
  kkwang: { w: 0.36, d: 0.32, dz: 0.12 }, janggu: { w: 0.56, d: 0.40, dz: 0.20 },
  buk: { w: 0.60, d: 0.42, dz: 0.22 }, taepyeongso: { w: 0.36, d: 0.32, dz: 0.12 },
  haegeum: { w: 0.42, d: 0.32, dz: 0.12 }, harmonica: { w: 0.34, d: 0.30, dz: 0.10 },
  shout: { w: 0.42, d: 0.34, dz: 0.10 },
};
const PART_RADIUS = Object.fromEntries(Object.entries(PART_BOX).map(([k, b]) => [k, Math.max(b.w, b.d + Math.abs(b.dz))]));

function tierWidth(arr) {
  return arr.reduce((a, q) => a + q.members * q.w, 0) + Math.max(0, arr.length - 1) * PART_GAP;
}

export function computeLayout(list, opts = {}) {
  const halfLimit = (opts.halfW ?? STAGE.halfW) - STAGE.rim;
  const tiers = TIERS.map(() => []);
  list.forEach(p => {
    const conf = SLOT[p.id];
    if (!conf || !p.unlocked || !p.members) return;
    const t = Math.min(conf[0], tiers.length - 1);
    tiers[t].push({ id: p.id, members: Math.min(p.members, 12), w: conf[1], ord: conf[2] });
  });

  for (let pass = 0; pass < 10; pass++) {
    let moved = false;
    for (let t = 0; t < tiers.length; t++) {
      let guard = 0;
      while (tierWidth(tiers[t]) > halfLimit * 2 && tiers[t].length > 1 && guard++ < 24) {
        const cand = tiers[t].slice().sort((a, b) => b.members * b.w - a.members * a.w);
        let done = false;
        for (const c of cand) {
          const order = [t - 1, t + 1, t - 2, t + 2, t - 3, t + 3];
          for (const nt of order) {
            if (nt < 0 || nt >= tiers.length) continue;
            if (tierWidth(tiers[nt]) + c.members * c.w + (tiers[nt].length ? PART_GAP : 0) <= halfLimit * 2) {
              tiers[t] = tiers[t].filter(x => x !== c);
              tiers[nt].push(c);
              done = moved = true;
              break;
            }
          }
          if (done) break;
        }
        if (!done) break;
      }
    }
    if (!moved) break;
  }

  const out = new Map();
  tiers.forEach((arr, t) => {
    if (!arr.length) return;
    arr.sort((a, b) => a.ord - b.ord);
    const total = tierWidth(arr);
    let x = -total / 2;
    const tier = TIERS[t];
    arr.forEach(q => {
      const pos = [];
      for (let i = 0; i < q.members; i++) {
        const px = x + (i + 0.5) * q.w;
        const zoff = Math.min(0.35, Math.abs(px) * 0.026);
        const dz = (SLOT[q.id] && SLOT[q.id][3]) || 0;
        pos.push({ x: px, y: tier.y, z: tier.z + zoff + dz, ang: 0, ring: t });
      }
      out.set(q.id, pos);
      x += q.members * q.w + PART_GAP;
    });
  });
  return out;
}

/* 발자국 상자가 겹치는 '서로 다른 파트' 쌍 — 0건이어야 한다 */
export function footprintOverlaps(layout) {
  const pts = [];
  layout.forEach((arr, id) => arr.forEach(p => {
    const b = PART_BOX[id] || { w: 0.4, d: 0.34, dz: 0.1 };
    pts.push({ id, x: p.x, z: p.z, ...b });
  }));
  const pairs = [];
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j];
      if (a.id === b.id) continue;
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x - a.w, b.x - b.w);
      const az = a.z + a.dz, bz = b.z + b.dz;
      const oz = Math.min(az + a.d, bz + b.d) - Math.max(az - a.d, bz - b.d);
      if (ox > 0.001 && oz > 0.001) pairs.push({ a: a.id, b: b.id, ox: +ox.toFixed(3), oz: +oz.toFixed(3) });
    }
  }
  return pairs;
}

export function samePartGaps(layout) {
  const out = [];
  layout.forEach((arr, id) => {
    for (let i = 1; i < arr.length; i++) out.push({ id, gap: +(arr[i].x - arr[i - 1].x).toFixed(3) });
  });
  return out;
}

export { STAGE, TIERS, STAGE_STEPS, SLOT, PART_GAP, PART_RADIUS, PART_BOX, CONDUCTOR_Z };
