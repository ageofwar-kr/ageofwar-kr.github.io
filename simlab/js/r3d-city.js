// 도시(3D) — AI 군대 vs 학습 좀비: 입체 빌딩·한강 물결·다리 봉쇄선·스타디움 사이렌·하수도 연기·InstancedMesh 군중
import { THREE, K, clamp, mapX, mapZ, lam, bas, ubox, labelSprite, waterMaterial, stripeTexture, Crowd, YawTrack, SmokeColumn, RainFX } from './r3d-common.js';
import { CITY } from './world-city.js';

const BLD = {
  jjim:     { h: 2.6, c: '#8a6238', roof: '#5f4124', sign: '#ff9a3d' },
  cvs:      { h: 1.9, c: '#3f7a5c', roof: '#2a4f3b', sign: '#5ee39a' },
  chicken:  { h: 1.9, c: '#8f4a30', roof: '#60301e', sign: '#ffb84a' },
  center:   { h: 2.9, c: '#4a5f7e', roof: '#31405a', sign: '#74b6ff' },
  hospital: { h: 4.4, c: '#7c9198', roof: '#5b6d74', sign: '#ff6b6b' },
  police:   { h: 3.5, c: '#3f5d8c', roof: '#2a3f66', sign: '#5aa9ff' },
  base:     { h: 2.2, c: '#3f5a3f', roof: '#2a3a2a', sign: '#8fe36a' },
};

export function buildCity(sim, R) {
  const W = CITY.W, H = CITY.H;
  const X = x => mapX(x, W), Z = y => mapZ(y, H);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#16202e');
  scene.fog = new THREE.Fog('#16202e', 120, 250);
  const root = new THREE.Group(); scene.add(root);

  // ---------- 조명 ----------
  const hemi = new THREE.HemisphereLight('#cfe0ff', '#4a3a28', 1.05); scene.add(hemi);
  const amb = new THREE.AmbientLight('#8aa0c8', 0.3); scene.add(amb);
  const sun = new THREE.DirectionalLight('#ffe7c0', 1.3); sun.position.set(-45, 70, 40); scene.add(sun);

  // ---------- 지면 / 도로 ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 50), lam('#141a22'));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0; root.add(ground);
  const addFlat = (mat, w, d, x, z, y = 0.02) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); root.add(m); return m; };
  addFlat(lam('#1c222c'), 80, 28, 0, Z(280), 0.02);            // 북쪽 생활권
  addFlat(lam('#151a21'), 80, 17, 0, Z(830), 0.02);            // 남쪽 구시가지
  const roadMat = lam('#252d38');
  addFlat(roadMat, 80, 1.7, 0, Z(469), 0.035);                 // 북쪽 가로 도로
  addFlat(roadMat, 1.8, 28, X(760), Z(280), 0.036);            // 세로 도로
  addFlat(roadMat, 32, 1.3, X(530), Z(705), 0.035);            // 남쪽 도로
  addFlat(lam('#1b2430'), 80, 0.5, 0, Z(560), 0.04);           // 강북 제방
  root.add(ubox(lam('#34424f'), 80.6, 0.75, 0.45, 0, 0, Z(558)));
  root.add(ubox(lam('#34424f'), 80.6, 0.75, 0.45, 0, 0, Z(662)));

  // 도로 중앙 점선 (InstancedMesh)
  {
    const dashGeo = new THREE.BoxGeometry(0.55, 0.03, 0.14);
    const dashes = [];
    for (let x = -39; x <= 39; x += 1.6) dashes.push([x, 0.06, Z(469)]);
    for (let z = -24.5; z <= 2.5; z += 1.6) dashes.push([X(760), 0.06, z]);
    for (let x = -39; x <= -8; x += 1.6) dashes.push([x, 0.06, Z(705)]);
    const dm = new THREE.InstancedMesh(dashGeo, bas('#c9b660'), dashes.length);
    const d = new THREE.Object3D();
    dashes.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, Math.abs(p[0] - X(760)) < 0.01 ? Math.PI / 2 : 0, 0); d.updateMatrix(); dm.setMatrixAt(i, d.matrix); });
    root.add(dm);
  }

  // ---------- 한강 물결 ----------
  const riverMat = waterMaterial({ deep: [0.03, 0.20, 0.36], light: [0.10, 0.48, 0.68], amp: 0.16, freq: 1.2 });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(80, 5.0, 64, 8), riverMat);
  river.rotation.x = -Math.PI / 2; river.position.set(0, 0.56, Z(610)); root.add(river);
  const riverLabel = labelSprite('한강', { size: 0.9, fg: '#bfe4ff', bg: 'rgba(8,24,40,0.55)', border: 'rgba(120,190,230,0.35)' });
  riverLabel.position.set(X(90), 1.5, Z(610)); root.add(riverLabel);

  // ---------- 다리 + 봉쇄선 ----------
  {
    const deck = ubox(lam('#3a4656'), 4.0, 0.35, 8.9, 0, 1.05, Z(610)); root.add(deck);
    root.add(ubox(lam('#2c3644'), 3.2, 0.04, 8.7, 0, 1.4, Z(610)));
    for (const sx of [-1.95, 1.95]) root.add(ubox(lam('#55657a'), 0.14, 0.46, 8.9, sx, 1.36, Z(610)));
    for (const pz of [Z(585), Z(635)]) root.add(ubox(lam('#2a3442'), 3.4, 1.2, 0.5, 0, -0.35, pz));
  }
  const barricade = new THREE.Group(); root.add(barricade);
  {
    const stripeTex = stripeTexture({ w: 128, h: 64, c1: '#f5c542', c2: '#d9483b', stripe: 18 });
    const bm = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.66, 0.3), new THREE.MeshBasicMaterial({ map: stripeTex }));
    bm.position.set(0, 1.92, Z(642)); barricade.add(bm);
    for (const sx of [-1.85, 1.85]) barricade.add(ubox(lam('#2c3340'), 0.2, 1.15, 0.2, sx, 1.42, Z(642)));
    barricade.userData.beacons = [];
    for (const sx of [-1.85, 1.85]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), bas('#ff4d45'));
      b.position.set(sx, 2.76, Z(642)); barricade.add(b); barricade.userData.beacons.push(b);
    }
  }

  // ---------- 건물들 ----------
  for (const pl of CITY.places) {
    if (pl.kind === 'house' || pl.kind === 'alley' || pl.kind === 'sewer') continue;
    const b = BLD[pl.id] || { h: 2.4, c: '#4a5568', roof: '#333d4c', sign: '#9fb4d0' };
    const bw = pl.w * K, bd = pl.h * K, cx = X(pl.x + pl.w / 2), cz = Z(pl.y + pl.h / 2);
    root.add(ubox(lam(b.c), bw - 0.35, b.h, bd - 0.35, cx, 0.06, cz));
    root.add(ubox(lam(b.roof), bw - 0.08, 0.26, bd - 0.08, cx, 0.06 + b.h, cz));
    // 어두운 유리 스트립(정면) + 간판
    root.add(ubox(bas('#1f2a38'), bw * 0.78, 0.55, 0.05, cx, 0.06 + b.h * 0.18, cz + bd / 2 - 0.11));
    root.add(ubox(bas(b.sign), bw * 0.52, 0.32, 0.06, cx, 0.06 + b.h * 0.66, cz + bd / 2 - 0.1));
    if (pl.id === 'hospital') {
      root.add(ubox(bas('#ff5a5a'), 0.3, 1.0, 0.08, cx, 0.06 + b.h + 0.3, cz));
      root.add(ubox(bas('#ff5a5a'), 1.0, 0.3, 0.08, cx, 0.06 + b.h + 0.65, cz));
    }
    if (pl.id === 'base') {
      const truck = (tx, tz, rot) => { const g = new THREE.Group(); g.position.set(tx, 0.06, tz); g.rotation.y = rot; g.add(ubox(lam('#33482e'), 2.0, 0.75, 0.95, 0, 0.28, 0)); g.add(ubox(lam('#3f5a38'), 0.7, 0.62, 0.9, 1.3, 0.28, 0)); g.add(ubox(bas('#111'), 0.6, 0.25, 0.7, 1.3, 0.75, 0)); for (const wx of [-0.7, 0.7, 1.3]) for (const wz of [-0.52, 0.52]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 10), lam('#161a1e')); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.26, wz); g.add(w); } root.add(g); };
      truck(cx - 3.2, cz - 1.5, 0.15); truck(cx - 3.5, cz + 0.9, -0.1); truck(cx + 2.6, cz - 2.2, 1.3);
      // 모래주머니 + 철조망(콘체르티나)
      for (let i = 0; i < 9; i++) root.add(ubox(lam('#c9b48a'), 0.85, 0.42, 0.55, cx - 5.2 + i * 1.3, 0.06 + (i % 2) * 0.32, cz + 4.1 - (i % 2) * 0.2));
      for (let i = 0; i < 4; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 5, 14), lam('#9aa3ad')); ring.position.set(cx - 4.2 + i * 2.2, 0.62, cz + 4.9); ring.rotation.y = Math.PI / 2; root.add(ring); }
      // 초소
      for (const [px, pz] of [[cx - 5.6, cz - 3.4], [cx + 5.6, cz - 3.4]]) {
        root.add(ubox(lam('#2e3d2a'), 0.16, 3.0, 0.16, px, 0.06, pz));
        root.add(ubox(lam('#44583c'), 1.4, 0.18, 1.4, px, 3.06, pz));
        root.add(ubox(lam('#33452e'), 1.6, 0.25, 1.6, px, 3.9, pz));
        root.add(ubox(lam('#2e3d2a'), 0.16, 0.8, 0.16, px, 3.2, pz));
      }
    }
    const lb = labelSprite(pl.name, { size: 1.05 });
    lb.position.set(cx, 0.06 + b.h + 1.15, cz); root.add(lb);
  }

  // ---------- 주거지 집 16채 (창문 발광) ----------
  const winLitNight = bas('#ffd27a'), winLitDay = bas('#c7a25c'), winDark = bas('#232c38');
  const houseRefs = [];
  for (const h of sim.world.houses) {
    const cx = X(h.x + h.w / 2), cz = Z(h.y + h.h / 2), hw = h.w * K - 0.3, hd = h.h * K - 0.28, hh = h.north ? 2.9 : 2.25;
    const g = new THREE.Group(); g.position.set(cx, 0.06, cz); root.add(g);
    g.add(ubox(lam(h.north ? '#63584a' : '#3a3f48'), hw, hh, hd));
    g.add(ubox(lam(h.north ? '#453d31' : '#2b3038'), hw + 0.16, 0.24, hd + 0.16, 0, hh, 0));
    const wins = [];
    for (const side of [1, -1]) for (const wx of [-hw * 0.25, hw * 0.25]) for (const wy of [hh * 0.34, hh * 0.7]) {
      const win = ubox(winDark, 0.62, 0.48, 0.05, wx, wy, side * (hd / 2 + 0.01)); g.add(win); wins.push(win);
    }
    houseRefs.push({ wins, state: '' });
  }
  for (const [t, px, py, hy] of [['주거지 A', 225, 150, 3.9], ['주거지 B', 570, 150, 3.9], ['주거지 C', 235, 790, 3.35], ['주거지 D', 575, 790, 3.35], ['골목', 402, 200, 3.6], ['골목', 740, 200, 3.6]]) {
    const lb = labelSprite(t, { size: 0.85, fg: '#dfe7f2', bg: 'rgba(12,16,24,0.72)' });
    lb.position.set(X(px), hy, Z(py)); root.add(lb);
  }

  // ---------- 스타디움 (+ 사이렌 점멸 링) ----------
  const st = CITY.stadium, stx = X(st.cx), stz = Z(st.cy), srx = st.rx * K, srz = st.ry * K;
  {
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.9, 44, 1, true), lam('#4a5a6e', { side: THREE.DoubleSide }));
    wall.scale.set(srx, 1, srz); wall.position.set(stx, 0.06 + 0.95, stz); root.add(wall);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.055, 6, 44), bas('#8fa6c2'));
    rim.rotation.x = -Math.PI / 2; rim.scale.set(srx, srz, 1); rim.position.set(stx, 2.0, stz); root.add(rim);
    const field = new THREE.Mesh(new THREE.CircleGeometry(1, 40), lam('#20402e'));
    field.rotation.x = -Math.PI / 2; field.scale.set(srx * 0.8, srz * 0.76, 1); field.position.set(stx, 0.09, stz); root.add(field);
    const line = new THREE.Mesh(new THREE.CircleGeometry(1, 32), bas('#3d6a4e'));
    line.rotation.x = -Math.PI / 2; line.scale.set(srx * 0.18, srz * 0.2, 1); line.position.set(stx, 0.11, stz); root.add(line);
  }
  const sirenMat = bas('#ffd23f', { transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
  const sirenRing = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.16, 48), sirenMat);
  sirenRing.rotation.x = -Math.PI / 2; sirenRing.position.set(stx, 0.16, stz); sirenRing.visible = false; root.add(sirenRing);
  const stadiumLabel = labelSprite('스타디움', { size: 1.05 }); stadiumLabel.position.set(stx, 3.4, stz); root.add(stadiumLabel);

  // ---------- 하수도 (연기 + 오염 글로우) ----------
  const swx = X(CITY.sewer.x + CITY.sewer.w / 2), swz = Z(CITY.sewer.y + CITY.sewer.h / 2);
  addFlat(lam('#0a0d12'), 23.5, 10.5, swx, swz, 0.045);
  for (let i = 0; i < 6; i++) root.add(ubox(lam('#35404e'), 22.5, 0.14, 0.28, swx, 0.09, swz - 4.2 + i * 1.68));
  const glowMat = bas('#4dff9a', { transparent: true, opacity: 0.14, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(21, 9), glowMat); glow.rotation.x = -Math.PI / 2; glow.position.set(swx, 0.03, swz); root.add(glow);
  const sewerSmoke = new SmokeColumn(scene, { count: 10, color: '#93a2ae', size: 0.85 });
  const sewerLabel = labelSprite('하수도', { size: 0.95 }); sewerLabel.position.set(swx, 2.2, swz); root.add(sewerLabel);

  // ---------- 가로등 ----------
  const lampMat = bas('#5c5a50');
  for (let i = 0; i < 9; i++) {
    const lx = -36 + i * 9, lz = Z(492);
    root.add(ubox(lam('#2b323c'), 0.12, 2.5, 0.12, lx, 0.06, lz));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), lampMat); lamp.position.set(lx, 2.66, lz); root.add(lamp);
  }

  // ---------- 군중 (InstancedMesh) ----------
  const CAP = Math.max(120, sim.people.length + 160);
  const crowd = new Crowd(scene, { cap: CAP, ring: true });
  const yt = new YawTrack();
  const ZCAP = 1400;
  const zBody = new THREE.InstancedMesh(new THREE.BoxGeometry(0.54, 0.8, 0.4).translate(0, 0.4, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), ZCAP);
  const zHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.25, 8, 6).translate(0, 1.0, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), ZCAP);
  zBody.frustumCulled = false; zHead.frustumCulled = false;
  zBody.instanceMatrix.setUsage(THREE.DynamicDrawUsage); zHead.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(zBody); scene.add(zHead);
  const wcol = new THREE.Color(0xffffff);
  for (let i = 0; i < ZCAP; i++) { zBody.setColorAt(i, wcol); zHead.setColorAt(i, wcol); }
  const zDummy = new THREE.Object3D();

  const MEME_CAP = 64;
  const memeProps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), bas('#cfd6df'), MEME_CAP);
  memeProps.frustumCulled = false; memeProps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(memeProps);

  // ---------- 총구 트레이서 ----------
  const TMAX = 96;
  const tPos = new Float32Array(TMAX * 6), tCol = new Float32Array(TMAX * 6);
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  const tracers = new THREE.LineSegments(tGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }));
  tracers.frustumCulled = false; root.add(tracers);
  const tracerCols = new Map();
  const tc = new THREE.Color();
  const colorOf = (c) => { let v = tracerCols.get(c); if (!v) { tc.set(c); v = [tc.r, tc.g, tc.b]; tracerCols.set(c, v); } return v; };

  // ---------- 비 ----------
  const rain = new RainFX(scene, { spanX: 78, spanZ: 48, top: 24 });

  // ---------- 공통 선택 링/라벨은 Renderer3D가 그린다 ----------
  const pos = new Map();
  const SHIRTS = ['#d7deea', '#89a4c7', '#c9b79c', '#a7b3c4', '#e6dccb', '#6f8aa8'];
  const SKINS = ['#e9c4a0', '#d9a77c', '#f1d3b3'];
  const shirtOf = p => p.role === 'soldier' ? '#4f7c3b' : p.role === 'police' ? '#3d78cf' : SHIRTS[p.id % SHIRTS.length];
  const headOf = p => p.role === 'soldier' ? '#3a5a30' : p.role === 'police' ? '#243a5c' : SKINS[p.id % SKINS.length];

  let lastLight = '';
  function applyLight(sim) {
    const w = sim.world; const night = w.isNight(), bo = w.isBlackout();
    const key = (night ? 'n' : 'd') + (bo ? 'b' : '');
    if (key === lastLight) return; lastLight = key;
    if (night) {
      hemi.color.set('#40548f'); hemi.groundColor.set('#141a2a'); hemi.intensity = 1.0;
      sun.color.set('#8fa8e8'); sun.intensity = 0.58; amb.color.set('#4a5a8a'); amb.intensity = 0.5;
      scene.background.set('#0c1424'); scene.fog.color.set('#0c1424'); lampMat.color.set('#ffe6b0');
    } else {
      hemi.color.set('#cfe0ff'); hemi.groundColor.set('#4a3a28'); hemi.intensity = 1.05;
      sun.color.set('#ffe7c0'); sun.intensity = 1.3; amb.color.set('#8aa0c8'); amb.intensity = 0.3;
      scene.background.set('#16202e'); scene.fog.color.set('#16202e'); lampMat.color.set('#5c5a50');
    }
    if (bo) { hemi.intensity *= 0.4; sun.intensity *= 0.25; amb.intensity *= 0.45; scene.background.set('#05070c'); scene.fog.color.set('#05070c'); lampMat.color.set('#383a40'); }
    // 집 창문 재질
    for (let i = 0; i < houseRefs.length; i++) {
      const lit = w.houses[i] && w.houses[i].lit;
      const target = (lit && !bo) ? (night ? winLitNight : winLitDay) : winDark;
      const ref = houseRefs[i]; if (ref.state === target) continue; ref.state = target;
      for (const win of ref.wins) win.material = target;
    }
  }
  applyLight(sim);

  function updateCrowd(sim, t, dt, now) {
    const w = sim.world;
    pos.clear();
    crowd.begin();
    for (const p of sim.people) {
      if (!p.alive) continue;
      const wx = X(p.x), wz = Z(p.y);
      const m = yt.yaw(p.id, wx, wz, t);
      const y = 0.06 + m.bob;
      pos.set(p.id, [wx, y, wz]);
      crowd.add(p.id, wx, y, wz, 1.0, m.yaw, shirtOf(p), headOf(p), p.role === 'soldier');
    }
    crowd.end();
    // 좀비
    let k = 0, mp = 0;
    const zs = w.zombies;
    for (let i = 0; i < zs.length && k < ZCAP; i++) {
      const z = zs[i]; if (z.dead) continue;
      const wx = X(z.x), wz = Z(z.y);
      const s = z.learned ? 1.14 : 1.0;
      const bob = Math.sin(t * 8 + z.n * 1.3) * 0.045;
      const fx = z.tx - z.x, fz = z.ty - z.y;
      const yaw = (fx * fx + fz * fz) > 4 ? Math.atan2(fx, fz) : Math.sin(t * 2 + z.n) * 0.6;
      zDummy.position.set(wx, 0.06 + bob, wz); zDummy.rotation.set(0, yaw, z.learned ? 0.05 : 0.14); zDummy.scale.set(s, s, s); zDummy.updateMatrix();
      zBody.setMatrixAt(k, zDummy.matrix); zHead.setMatrixAt(k, zDummy.matrix);
      zBody.setColorAt(k, wcol.set(z.learned ? '#ffd23f' : '#e14b3d'));
      zHead.setColorAt(k, wcol.set(z.learned ? '#e3d27a' : '#a3b191'));
      k++;
      if (z.meme && mp < MEME_CAP) {
        zDummy.position.set(wx + 0.62, 1.32 + bob, wz + 0.15); zDummy.rotation.set(0.4, t + z.n, 0.2); zDummy.scale.set(1, 1, 1); zDummy.updateMatrix();
        memeProps.setMatrixAt(mp++, zDummy.matrix);
      }
    }
    zBody.count = k; zHead.count = k;
    zBody.instanceMatrix.needsUpdate = true; zHead.instanceMatrix.needsUpdate = true;
    if (zBody.instanceColor) zBody.instanceColor.needsUpdate = true;
    if (zHead.instanceColor) zHead.instanceColor.needsUpdate = true;
    memeProps.count = mp; memeProps.instanceMatrix.needsUpdate = true;
  }

  function updateFx(sim, t, dt, now) {
    const w = sim.world; const p2 = (now / 1000) % 2;
    riverMat.uniforms.uTime.value = t;
    // 트레이서
    const tr = w.tracers; const n = Math.min(TMAX, tr.length);
    for (let i = 0; i < n; i++) {
      const e = tr[i];
      tPos[i * 6] = X(e.x1); tPos[i * 6 + 1] = 1.05; tPos[i * 6 + 2] = Z(e.y1);
      tPos[i * 6 + 3] = X(e.x2); tPos[i * 6 + 4] = 1.15; tPos[i * 6 + 5] = Z(e.y2);
      const c = colorOf(e.color); const a = Math.max(0, Math.min(1, e.ttl / 0.16));
      tCol[i * 6] = c[0] * a; tCol[i * 6 + 1] = c[1] * a; tCol[i * 6 + 2] = c[2] * a;
      tCol[i * 6 + 3] = c[0] * a; tCol[i * 6 + 4] = c[1] * a; tCol[i * 6 + 5] = c[2] * a;
    }
    tGeo.setDrawRange(0, n * 2);
    tGeo.attributes.position.needsUpdate = true; tGeo.attributes.color.needsUpdate = true;
    // 다리 봉쇄선
    barricade.visible = !!w.bridgeBlocked;
    if (barricade.visible) {
      const on = p2 < 1;
      for (const b of barricade.userData.beacons) b.material.color.set(on ? '#ff5548' : '#4a1c18');
    }
    // 사이렌 링
    const siren = w.sirenActive();
    sirenRing.visible = siren;
    if (siren) {
      const k = 1 + ((t * 0.9) % 1) * 0.5;
      sirenRing.scale.set(srx * k, srz * k, 1);
      sirenMat.opacity = 0.25 + 0.6 * (1 - ((t * 0.9) % 1));
    }
    // 하수도
    sewerSmoke.update(t, true, swx, 0.5, swz, { rise: 5.5, spread: 2.4, speed: 0.22, alpha: 0.2 });
    glowMat.opacity = 0.1 + 0.08 * Math.sin(t * 2.2);
    // 비
    rain.update(dt, w.isRain(), 0);
    // 조명
    applyLight(sim);
  }

  return {
    scene,
    pos,
    hit: [crowd.body],
    hitIds: crowd.hitIds,
    updaters: [updateCrowd, updateFx],
    views: {
      aerial: { dist: 76, theta: 0.0, phi: 0.8, target: [0, 0, 3] },
      cinematic: { dist: 44, theta: 0.55, phi: 1.12, target: [-3, 1.4, 5] },
    },
    limits: { minDist: 14, maxDist: 170, x: 46, z: 32 },
  };
}
