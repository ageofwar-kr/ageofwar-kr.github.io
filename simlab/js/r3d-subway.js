// 지하철역(3D) — 여의나루역 B1~B5 입체 단면 디오라마: 지상 폐허 서울 스카이라인·방사능 안개·차오르는 반투명 수위·자전거 발전기·정전 비상등·노크 표시
import { THREE, K, clamp, mapX, mapZ, lam, bas, ubox, labelSprite, setLabelText, waterMaterial, stripeTexture, Crowd, YawTrack } from './r3d-common.js';
import { SUBWAY } from './world-subway.js';

const FLOOR_Y = { B1: 0, B2: -9.2, B3: -17.2, B4: -24.4, B5: -33.6 };
const WALL_H = 2.6;
const SURFACE_Y = 6.4;

const ROOM_TINT = {
  hall: '#4a5260', stairs: '#544850', wc: '#4a5866', locker: '#4f5767', gate: '#4d5666', clinic: '#2f5658',
  nursery: '#564a61', bike: '#2b3f63', tunnel: '#07090d', platform: '#454d59', track: '#141920', sealed: '#10141a',
};

export function buildSubway(sim, R) {
  const W = SUBWAY.W, H = SUBWAY.H;
  const FX = x => mapX(x, W);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#16233a');
  scene.fog = new THREE.Fog('#16233a', 140, 300);
  const root = new THREE.Group(); scene.add(root);

  // 조명
  const hemi = new THREE.HemisphereLight('#b9d0f2', '#1a1c22', 0.95); scene.add(hemi);
  const amb = new THREE.AmbientLight('#93a6c8', 0.42); scene.add(amb);
  const sun = new THREE.DirectionalLight('#fff0d8', 1.15); sun.position.set(18, 44, 46); scene.add(sun);
  const core = new THREE.PointLight('#cfe4ff', 150, 90, 2); core.position.set(0, -14, 16); scene.add(core);

  const slabMat = lam('#464d59'), backMat = lam('#333a46'), partMat = lam('#3d4552');
  const waterMat = new THREE.MeshLambertMaterial({ color: '#2f86cc', transparent: true, opacity: 0.46, depthWrite: false });
  const emergMat = bas('#ff3b30', { transparent: true, opacity: 0.9 });
  const stepMat = lam('#59606c');

  // ---------- 지상(서울 폐허) ----------
  const surface = new THREE.Group(); surface.position.y = SURFACE_Y; root.add(surface);
  {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(70, 13), lam('#3b4049')); g.rotation.x = -Math.PI / 2; g.position.set(0, 0, -15.3); surface.add(g);
    surface.add(ubox(lam('#232a33'), 70.4, 0.5, 0.4, 0, -0.5, -8.9));
    const rivMat = waterMaterial({ deep: [0.05, 0.22, 0.36], light: [0.12, 0.46, 0.64], amp: 0.16, freq: 1.2 });
    const river = new THREE.Mesh(new THREE.PlaneGeometry(70, 3.1, 70, 4), rivMat);
    river.rotation.x = -Math.PI / 2; river.position.set(0, 0.04, -11.8); surface.add(river);
    // 폐허 스카이라인 (시드 고정 난수)
    let s = ((sim.seed || 1) * 2654435761) >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const cols = ['#5a6270', '#4c5462', '#6a7280', '#3f4754', '#737b88'];
    for (let i = 0; i < 38; i++) {
      const bx = -33 + i * 1.78 + rnd() * 0.6, bz = -20.5 + rnd() * 4.4, bh = 2.0 + rnd() * 6.5, bw = 1.1 + rnd() * 0.7, bd = 1.1 + rnd() * 0.7;
      const m = ubox(lam(cols[i % cols.length]), bw, bh, bd, bx, 0, bz);
      if (rnd() < 0.26) { m.rotation.z = (rnd() - 0.5) * 0.5; }
      surface.add(m);
      if (rnd() < 0.18) surface.add(ubox(bas('#ff7a2b'), bw * 0.45, 0.22, 0.06, bx, 0.5, bz + bd / 2 + 0.02));
    }
    // 출구 계단 통로 2개 (지상 ↔ B1)
    for (const ex of [97, 1303]) {
      const cx = FX(ex);
      for (const sx of [-1.55, 1.55]) surface.add(ubox(lam('#4a5260'), 0.22, SURFACE_Y, 2.4, cx + sx, -SURFACE_Y, -0.2));
      for (let i = 0; i < 12; i++) surface.add(ubox(stepMat, 2.9, 0.52, 0.42, cx, -SURFACE_Y + i * 0.52, 0.85 - i * 0.17));
      const roof = ubox(lam('#5a6370'), 3.5, 0.25, 2.7, cx, 0.1, -0.2); surface.add(roof);
    }
  }
  // 방사능 연동 하늘 + 버섯구름
  const cloud = new THREE.Group(); cloud.position.set(15, SURFACE_Y + 0.5, -19.5); root.add(cloud);
  let cloudMat = null;
  {
    cloudMat = bas('#ff8a3c', { transparent: true, opacity: 0.85 });
    const cap1 = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 10), cloudMat); cap1.position.y = 6.2; cap1.scale.set(1.25, 0.72, 1.25); cloud.add(cap1);
    const cap2 = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), cloudMat); cap2.position.set(-2.2, 5.4, 0.4); cloud.add(cap2);
    const cap3 = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10), cloudMat); cap3.position.set(2.4, 5.3, -0.3); cloud.add(cap3);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 4.8, 10), cloudMat); stem.position.y = 2.4; cloud.add(stem);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.8, 8, 20), cloudMat); ring.rotation.x = Math.PI / 2; ring.position.y = 1.1; ring.scale.set(1.3, 1.3, 0.6); cloud.add(ring);
  }
  const surfLabel = labelSprite('지상 · 서울 폐허', { size: 0.95, fg: '#ffd9b8', bg: 'rgba(40,16,10,0.7)', border: 'rgba(255,150,100,0.45)' });
  surfLabel.position.set(-22, SURFACE_Y + 5.4, -9.2); root.add(surfLabel);

  // ---------- 층별 단면 ----------
  const floorWater = [];
  const bikeWheels = [];
  const bikeLamps = [];
  const emergStrips = [];
  let knockBox = null, knockLabel = null, knockId = -1;

  for (const fl of SUBWAY.floors) {
    const fy = FLOOR_Y[fl.id];
    const depth = fl.h * K;
    const g = new THREE.Group(); g.position.y = fy; root.add(g);

    if (fl.sealed) {
      g.add(ubox(lam('#12161d'), 70.5, 0.9, depth, 0, -0.9, 0));
      const hatchTex = stripeTexture({ w: 256, h: 128, c1: '#252c37', c2: '#141922', stripe: 16 });
      hatchTex.repeat.set(6, 2);
      const hatch = new THREE.Mesh(new THREE.PlaneGeometry(69.6, depth - 0.2), bas('#ffffff', { map: hatchTex }));
      hatch.rotation.x = -Math.PI / 2; hatch.position.y = 0.02; g.add(hatch);
      g.add(ubox(partMat, 70.4, 1.7, 0.3, 0, 0, -depth / 2 + 0.15));
      for (const sx of [-35.05, 35.05]) g.add(ubox(partMat, 0.3, 1.7, depth, sx, 0, 0));
      const lb = labelSprite('B3 비공개 설비층 — 잠긴 해치', { size: 0.92, fg: '#b8c4d6', bg: 'rgba(10,13,18,0.85)' });
      lb.position.set(0, 1.7, 0); g.add(lb);
      emergStrips.push(ubox(emergMat, 6, 0.12, 0.06, -20, 1.35, -depth / 2 + 0.33)); g.add(emergStrips[emergStrips.length - 1]);
      continue;
    }

    // 바닥·벽·칸막이
    g.add(ubox(slabMat, 70.5, 0.5, depth, 0, -0.5, 0));
    g.add(ubox(backMat, 70.5, WALL_H, 0.3, 0, 0, -depth / 2 + 0.15));
    for (const sx of [-35.1, 35.1]) g.add(ubox(backMat, 0.3, WALL_H, depth, sx, 0, 0));
    const rooms = fl.rooms.filter(r => r.kind !== 'track');
    rooms.forEach((rm, idx) => {
      const x0 = FX(rm.x), x1 = FX(rm.x + rm.w), rw = x1 - x0, cx = (x0 + x1) / 2;
      if (idx > 0) g.add(ubox(partMat, 0.16, WALL_H * 0.84, depth - 0.3, x0, 0, 0));
      const tint = ROOM_TINT[rm.kind] || '#3a414b';
      const tintMesh = new THREE.Mesh(new THREE.PlaneGeometry(rw - 0.18, depth - 0.34), lam(tint));
      tintMesh.rotation.x = -Math.PI / 2; tintMesh.position.set(cx, 0.012, 0); g.add(tintMesh);

      // 방 종류별 소품
      if (rm.kind === 'stairs') {
        for (let i = 0; i < 7; i++) g.add(ubox(stepMat, rw * 0.72, 0.18 + i * 0.2, 0.7, cx, 0, depth / 2 - 0.7 - i * 0.55));
      } else if (rm.kind === 'wc') {
        for (let i = 0; i < 4; i++) g.add(ubox(lam('#6d7a88'), 1.3, 1.5, 1.5, cx - rw * 0.32 + i * (rw * 0.64 / 3), 0, -depth / 2 + 1.2));
      } else if (rm.kind === 'locker') {
        for (let i = 0; i < 9; i++) { g.add(ubox(lam(i % 2 ? '#7a8798' : '#66727f'), 0.85, 1.35, 0.5, cx - rw * 0.36 + i * (rw * 0.72 / 8), 0, -depth / 2 + 0.75)); g.add(ubox(lam('#5d6875'), 0.85, 1.35, 0.5, cx - rw * 0.36 + i * (rw * 0.72 / 8), 0, depth / 2 - 0.8)); }
      } else if (rm.kind === 'gate') {
        for (let i = 0; i < 6; i++) g.add(ubox(lam('#8fa3b8'), 0.4, 0.95, 0.8, cx - rw * 0.36 + i * (rw * 0.72 / 5), 0, 0));
      } else if (rm.kind === 'clinic') {
        for (let i = 0; i < 5; i++) { const bx = cx - rw * 0.36 + i * (rw * 0.72 / 4); g.add(ubox(lam('#cfe4e4'), 1.8, 0.4, 0.95, bx, 0, 0.9)); g.add(ubox(lam('#eef4f4'), 0.55, 0.16, 0.6, bx - 0.5, 0.4, 0.9)); }
      } else if (rm.kind === 'nursery') {
        g.add(ubox(lam('#c99bd8'), 1.7, 0.55, 1.0, cx, 0, 0.6)); g.add(ubox(lam('#d9c2e6'), 1.5, 0.14, 0.8, cx, 0.55, 0.6));
      } else if (rm.kind === 'bike') {
        for (let i = 0; i < 4; i++) {
          const bx = cx - rw * 0.34 + i * (rw * 0.68 / 3), bz = 1.2;
          const bg = new THREE.Group(); bg.position.set(bx, 0, bz); g.add(bg);
          for (const dx of [-0.46, 0.46]) {
            const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 14), lam('#c9d2dd'));
            wheel.position.set(dx, 0.42, 0); bg.add(wheel); bikeWheels.push(wheel);
          }
          bg.add(ubox(lam('#5b7fb0'), 0.09, 0.09, 0.5, 0, 0.42, 0));
          bg.add(ubox(lam('#5b7fb0'), 0.9, 0.07, 0.07, 0, 0.72, 0));
          bg.add(ubox(lam('#2a3340'), 0.5, 0.1, 0.34, -0.1, 0.86, 0));
          bg.add(ubox(lam('#8ea4be'), 0.07, 0.55, 0.07, 0.48, 0.72, 0));
          const lamp = ubox(bas('#2a3a34'), 0.3, 0.22, 0.1, 0.48, 1.28, 0); bg.add(lamp); bikeLamps.push(lamp);
        }
      } else if (rm.kind === 'hall' && fl.id === 'B4') {
        // 대피소 매트 (참고 영상처럼 알록달록한 돗자리)
        const matCols = ['#8a5fa8', '#3f8a6a', '#b8743a', '#4a7ab0', '#b04a6a', '#7a8a3f'];
        for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.9), lam(matCols[i % matCols.length])); m.rotation.x = -Math.PI / 2; m.position.set(x0 + 2.4 + (i % 4) * 3.1, 0.03, -1.6 + Math.floor(i / 4) * 2.6); g.add(m); }
      } else if (rm.kind === 'hall' && fl.id === 'B1') {
        // 대합실 기둥·벤치
        for (let i = 0; i < 5; i++) { g.add(ubox(lam('#525c6b'), 0.45, WALL_H, 0.45, cx - rw * 0.4 + i * (rw * 0.8 / 4), 0, -0.8)); }
        for (let i = 0; i < 4; i++) g.add(ubox(lam('#6b5b4a'), 2.6, 0.32, 0.6, cx - rw * 0.3 + i * (rw * 0.6 / 3), 0, 1.4));
      }
      // 방 라벨 (모바일 겹침 방지: 좁은 방은 생략)
      if (rm.kind !== 'stairs' && rw > 6.8) {
        const lb = labelSprite(rm.name, { size: 0.66, fs: 30, h: 48, padX: 12, fg: '#d3deec', bg: 'rgba(10,14,20,0.76)', border: 'rgba(130,155,190,0.4)' });
        lb.position.set(cx, 1.05, 0.4); g.add(lb);
      }
    });

    // B5 승강장·선로·터널
    if (fl.id === 'B5') {
      g.add(ubox(lam('#4a505c'), 69.4, 0.42, 4.4, 0, 0, -1.9));
      g.add(ubox(bas('#e3c542'), 69.2, 0.03, 0.2, 0, 0.43, 0.38));
      g.add(ubox(bas('#151a21'), 69.4, 0.02, 4.9, 0, 0.02, 2.6));
      for (const rz of [2.0, 3.4]) g.add(ubox(lam('#8f98a4'), 69.0, 0.12, 0.14, 0, 0.09, rz));
      const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.09, 1.7), lam('#3a3f47'), 64);
      const sd = new THREE.Object3D();
      for (let i = 0; i < 64; i++) { sd.position.set(-33.8 + i * 1.08, 0.07, 2.7); sd.updateMatrix(); sleepers.setMatrixAt(i, sd.matrix); }
      g.add(sleepers);
      for (const sx of [-33.4, 33.4]) g.add(ubox(lam('#05070a'), 3.3, 2.5, depth * 0.72, sx, 0, 1.0));
      const l1 = labelSprite('← 남쪽', { size: 0.7, fg: '#ffb0a0' }); l1.position.set(-33.2, 2.9, 1.0); g.add(l1);
      const l2 = labelSprite('북쪽 →', { size: 0.7, fg: '#ffb0a0' }); l2.position.set(33.2, 2.9, 1.0); g.add(l2);
    }

    // 층 라벨
    const flLabel = labelSprite(`${fl.name} ${fl.label}`, { size: 1.1, fg: '#ffffff', bg: 'rgba(12,16,24,0.86)', border: 'rgba(240,166,58,0.7)' });
    flLabel.position.set(-31.5, 2.6, depth / 2 + 1.1); g.add(flLabel);

    // 비상등 (정전 시 표시)
    for (const ex of [-24, 0, 24]) { const st = ubox(emergMat, 5, 0.13, 0.06, ex, 2.05, -depth / 2 + 0.33); g.add(st); emergStrips.push(st); }

    // 노크 표시 (B1 출구 계단)
    if (fl.id === 'B1') {
      knockBox = ubox(bas('#ffd23f', { transparent: true, opacity: 0.5 }), 3.3, 2.5, 0.18, FX(97), 0, depth / 2 - 0.12);
      knockBox.visible = false; g.add(knockBox);
      knockLabel = labelSprite('노크! 응답/침묵', { size: 0.8, fg: '#ffe08a', bg: 'rgba(42,36,18,0.92)', border: 'rgba(245,197,66,0.7)' });
      knockLabel.userData.size = 0.8;
      knockLabel.position.set(FX(97), 3.1, depth / 2 + 0.4); knockLabel.visible = false; g.add(knockLabel);
    }

    // 침수 수위 (반투명 물 박스)
    const wm = new THREE.Mesh(new THREE.BoxGeometry(69.8, 1, depth - 0.55), waterMat);
    wm.geometry.translate(0, 0.5, 0);
    wm.position.y = 0.04; wm.visible = false; g.add(wm);
    floorWater.push({ id: fl.id, mesh: wm });
  }

  // ---------- 군중 ----------
  const CAP = Math.max(140, sim.people.length + 140);
  const crowd = new Crowd(scene, { cap: CAP, ring: false });
  const yt = new YawTrack();
  const pos = new Map();
  const SHIRTS = ['#dce4ee', '#c9d3e0', '#a8bcd2', '#e2d3c0', '#9fb0c4', '#d6c9b8'];
  const SKINS = ['#e9c4a0', '#d9a77c', '#f1d3b3'];

  let lastKey = '';
  let lastRadK = -1;
  const bgClean = new THREE.Color('#14233c'), bgHot = new THREE.Color('#2c1c24');
  const skyClean = new THREE.Color('#b9d0f2'), skyHot = new THREE.Color('#d99a72');

  function applyState(sim) {
    const w = sim.world;
    const bo = !!w.blackout;
    if (lastKey !== (bo ? 'b' : 'd')) {
      lastKey = bo ? 'b' : 'd';
      if (bo) { hemi.intensity = 0.26; hemi.color.set('#7a4a5a'); sun.intensity = 0.18; amb.intensity = 0.2; amb.color.set('#8a4a50'); core.intensity = 8; }
      else { hemi.intensity = 0.95; hemi.color.copy(skyClean); sun.intensity = 1.15; amb.intensity = 0.42; amb.color.set('#93a6c8'); core.intensity = 150; }
      for (const st of emergStrips) st.visible = bo;
    }
    if (!bo) hemi.color.copy(skyClean).lerp(skyHot, lastRadK < 0 ? 0 : lastRadK);
    // 방사능 → 하늘·안개 색
    const rad = w.rad();
    const k = clamp((Math.log10(Math.max(0.1, rad)) + 1) / 4, 0, 1);
    if (Math.abs(k - lastRadK) > 0.015) {
      lastRadK = k;
      scene.background.copy(bgClean).lerp(bgHot, k);
      scene.fog.color.copy(scene.background);
      if (!bo) hemi.color.copy(skyClean).lerp(skyHot, k);
      cloud.visible = rad > 25;
    }
    cloudMat.opacity = 0.65 + 0.25 * Math.sin(sim.time * 1.7);
    cloud.scale.setScalar(0.9 + 0.1 * Math.sin(sim.time * 1.1));
  }
  applyState(sim);

  function updateCrowd(sim, t, dt, now) {
    const w = sim.world;
    pos.clear(); crowd.begin();
    for (const p of sim.people) {
      if (!p.alive) continue;
      let wx, wy, wz;
      if (p.state === '외출') {
        wx = FX(p.x) > 0 ? FX(1303) : FX(97); wz = -10.2 + ((p.id % 11) - 5) * 0.7; wy = SURFACE_Y + 0.02;
      } else {
        const F = SUBWAY.FLOOR[p.floor] || SUBWAY.FLOOR.B1;
        wx = FX(p.x); wz = (p.y - (F.y + F.h / 2)) * K; wy = (FLOOR_Y[p.floor] ?? 0) + 0.04;
      }
      const m = yt.yaw(p.id, wx, wz, t);
      pos.set(p.id, [wx, wy + m.bob, wz]);
      let body = p.state === '외출' ? '#7fb4e6' : SHIRTS[p.id % SHIRTS.length];
      if (p.injured) body = '#ff9d5c'; else if (p.pedaling && !w.blackout) body = '#8be38b';
      crowd.add(p.id, wx, wy + m.bob, wz, 0.86, m.yaw, body, SKINS[p.id % SKINS.length], false, null);
    }
    crowd.end();
  }

  function updateFx(sim, t, dt, now) {
    const w = sim.world; const p2 = (now / 1000) % 2;
    // 수위
    for (const fw of floorWater) {
      const st = SUBWAY.floodStart[fw.id];
      const f = st === undefined ? 0 : clamp((w.level - st) / 4, 0, 1);
      const wh = f * WALL_H * 0.92;
      fw.mesh.visible = wh > 0.03;
      if (fw.mesh.visible) { fw.mesh.scale.y = wh; fw.mesh.position.y = 0.04 + Math.sin(t * 2.4) * 0.015; }
    }
    // 자전거 발전기
    const active = !w.blackout && (w.peddlers || []).some(p => p.alive && !p.injured);
    const spd = active ? 8.5 : 0.35;
    for (const wh of bikeWheels) wh.rotation.z -= spd * dt;
    for (const lm of bikeLamps) lm.material.color.set(active ? '#4cd28a' : '#2a3a34');
    // 노크
    const k = w.knock && !w.knock.answered ? w.knock : null;
    if (knockBox) {
      knockBox.visible = !!k; knockLabel.visible = !!k && R.labelVis;
      if (k) {
        knockBox.material.opacity = 0.3 + 0.4 * Math.abs(Math.sin(p2 * Math.PI));
        if (knockId !== k.id) { knockId = k.id; setLabelText(knockLabel, `🚪 노크! ${k.n}명 — 응답/침묵`, { fg: '#ffe08a', bg: 'rgba(42,36,18,0.92)', border: 'rgba(245,197,66,0.7)' }); }
      }
    }
    // 비상등 깜빡임
    if (w.blackout) emergMat.opacity = p2 < 1 ? 0.95 : 0.35;
    // 지상 물결
    applyState(sim);
  }

  return {
    scene,
    pos,
    hit: [crowd.body],
    hitIds: crowd.hitIds,
    updaters: [updateCrowd, updateFx],
    views: {
      aerial: { dist: 92, theta: 0.0, phi: 0.72, target: [0, -9, 0] },
      cinematic: { dist: 46, theta: 0.35, phi: 1.18, target: [-2, -14, 0] },
    },
    limits: { minDist: 12, maxDist: 170, x: 44, z: 34 },
  };
}
