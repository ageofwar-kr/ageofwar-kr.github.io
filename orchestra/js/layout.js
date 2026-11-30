/* ===== 그랜드 오케스트라 v2.2 — layout.js =====
   무대 치수와 파트 배치 계산만 따로 담은 순수 모듈.
   (Three.js·DOM 을 쓰지 않으므로 Node 검증 스크립트에서 그대로 불러 겹침을 수치로 확인할 수 있다)

   v2.2 무대 확장
   · 파트가 17 → 22개로 늘어 무대를 좌우 26m → 33m, 앞뒤도 한 단 더 깊게 넓혔다.
   · 단을 4개 → 5개로 늘리고, 깊은 악기(그랜드 피아노)는 맨 뒤 단에 두어
     뒤쪽 합창단석과도 부딪히지 않게 했다.
   · SLOT 의 [단 번호, 1인당 좌우 폭, 같은 단 안 순서] 로 배치하고,
     한 단이 무대 폭을 넘으면 이웃한 단으로 옮겨 어떤 편성에서도 겹치지 않는다. */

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

/* 단별 높이·깊이 — 뒤로 갈수록 한 단씩 올라가는 계단형 무대 (v2.2: 5단) */
const TIERS = [
  { z: -10.40, y: 0.95, front: -11.30 },   // 1단 현악
  { z: -8.95, y: 1.32, front: -9.70 },     // 2단 목관
  { z: -7.35, y: 1.69, front: -8.15 },     // 3단 금관
  { z: -5.85, y: 2.06, front: -6.65 },     // 4단 건반·타악
  { z: -3.98, y: 2.43, front: -4.78 },     // 5단 피아노·스페셜
];
/* 합창단석 3줄(7+5+4=16명) — 맨 뒤 단보다 한 단 더 올린다 */
const CHOIR_ROWS = [
  { z: -2.55, y: 2.80, n: 7 },
  { z: -1.85, y: 3.17, n: 5 },
  { z: -1.20, y: 3.54, n: 4 },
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

/* 파트별 배치 — [단 번호, 1인당 좌우 폭, 같은 단 안 왼→오 순서]
   악기 폭(하프·피아노·팀파니·첼레스타)을 반영해 서로 절대 겹치지 않게 잡는다. */
const SLOT = {
  harp: [0, 1.55, 0], violin: [0, 0.98, 1], cello: [0, 1.04, 2],
  flute: [1, 0.92, 0], oboe: [1, 0.88, 1], clarinet: [1, 0.92, 2], bassoon: [1, 1.18, 3], recorder: [1, 0.86, 4],
  contrabass: [2, 1.06, 0], horn: [2, 1.00, 1], trumpet: [2, 0.98, 2], trombone: [2, 1.10, 3], saxophone: [2, 0.96, 4],
  celesta: [3, 2.30, 0], timpani: [3, 1.32, 1], snare: [3, 1.20, 2],
  /* 피아노는 꼬리(1.45m)가 뒤 계단에 파묻히지 않도록 맨 뒤 단의 앞쪽으로 당겨 놓는다 */
  piano: [4, 2.90, 0, -0.74],
  chicken: [4, 0.92, 1], potlid: [4, 1.02, 2], triangle: [4, 0.84, 3], fanchoir: [4, 1.06, 4],
};

/* 파트별 발자국 상자(m) — 무대 위에서 악기 + 연주자가 실제로 차지하는 XZ 영역.
   w = 좌우 반폭, d = 앞뒤 반깊이, dz = 중심의 앞뒤 치우침(뒤로 뻗는 피아노 등) */
const PART_BOX = {
  violin: { w: 0.46, d: 0.34, dz: 0.10 }, cello: { w: 0.50, d: 0.36, dz: 0.10 },
  contrabass: { w: 0.51, d: 0.36, dz: 0.10 }, harp: { w: 0.74, d: 0.38, dz: 0.10 },
  flute: { w: 0.36, d: 0.30, dz: 0.12 }, oboe: { w: 0.34, d: 0.30, dz: 0.12 },
  clarinet: { w: 0.36, d: 0.30, dz: 0.12 }, bassoon: { w: 0.44, d: 0.34, dz: 0.14 },
  recorder: { w: 0.34, d: 0.30, dz: 0.12 }, saxophone: { w: 0.44, d: 0.34, dz: 0.16 },
  horn: { w: 0.44, d: 0.34, dz: 0.14 }, trumpet: { w: 0.44, d: 0.34, dz: 0.16 },
  trombone: { w: 0.52, d: 0.36, dz: 0.18 },
  piano: { w: 0.74, d: 0.72, dz: 0.10 }, celesta: { w: 0.52, d: 0.50, dz: 0.36 },
  timpani: { w: 0.62, d: 0.46, dz: 0.22 }, snare: { w: 0.46, d: 0.40, dz: 0.22 },
  choir: { w: 0.32, d: 0.30, dz: 0.10 },
  chicken: { w: 0.40, d: 0.36, dz: 0.14 }, potlid: { w: 0.44, d: 0.36, dz: 0.14 },
  triangle: { w: 0.34, d: 0.32, dz: 0.12 }, fanchoir: { w: 0.46, d: 0.56, dz: 0.42 },
};
/* 발자국 반경(원) — 참고 값(스포트라이트·간이 검사용) */
const PART_RADIUS = Object.fromEntries(Object.entries(PART_BOX).map(([k, b]) => [k, Math.max(b.w, d2(b))]));
function d2(b) { return b.d + Math.abs(b.dz); }

/* 한 단에 담기는 최대 폭 */
function tierWidth(arr) {
  return arr.reduce((a, q) => a + q.members * q.w, 0) + Math.max(0, arr.length - 1) * PART_GAP;
}

/* 파트 목록 → 파트별 좌표 배열
 list: [{ id, unlocked, members, ... }] */
export function computeLayout(list, opts = {}) {
  const halfLimit = (opts.halfW ?? STAGE.halfW) - STAGE.rim;
  const tiers = TIERS.map(() => []);
  list.forEach(p => {
    const conf = SLOT[p.id];
    if (!conf || !p.unlocked || !p.members) return;
    if (opts.isChorus && opts.isChorus(p.id)) return;
    const t = Math.min(conf[0], tiers.length - 1);
    tiers[t].push({ id: p.id, members: Math.min(p.members, 12), w: conf[1], ord: conf[2] });
  });

  // 넘치는 단은 가장 넓은 블록부터 여유 있는 이웃 단으로 내려보낸다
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

  // 블록을 가운데 정렬로 배치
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
        // 가장자리로 갈수록 아주 살짝 뒤로 — 자연스러운 부채꼴 오케스트라 배치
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

/* 발자국 상자가 겹치는 '서로 다른 파트' 쌍 — 0건이어야 한다.
   같은 파트 안의 이웃 단원은 섹션처럼 나란히 서는 것이므로 제외한다
   (그 간격은 SLOT 의 1인당 폭으로 이미 보장된다). */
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

/* 같은 파트 안 이웃 단원의 최소 간격 (SLOT 폭 확인용) */
export function samePartGaps(layout) {
  const out = [];
  layout.forEach((arr, id) => {
    for (let i = 1; i < arr.length; i++) out.push({ id, gap: +(arr[i].x - arr[i - 1].x).toFixed(3) });
  });
  return out;
}

/* 합창단 슬롯 */
export function choirSlots() {
  const out = [];
  CHOIR_ROWS.forEach((row, ri) => {
    const sp = row.n > 5 ? 1.12 : 1.18;
    for (let i = 0; i < row.n; i++) {
      const x = (i - (row.n - 1) / 2) * sp;
      out.push({ x, y: row.y, z: row.z, ang: 0, ring: ri, choir: ri });
    }
  });
  return out;
}

export { STAGE, TIERS, CHOIR_ROWS, STAGE_STEPS, SLOT, PART_GAP, PART_RADIUS, PART_BOX, CONDUCTOR_Z };
