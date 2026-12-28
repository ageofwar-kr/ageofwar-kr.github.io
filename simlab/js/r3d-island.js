// 무인도(3D) — 3D 지형 메쉬(모래·초지·산봉우리·계곡 시냇물)·바다 물결·야자수 숲·모닥불·연기 신호·컨테이너 캠프·양머리 여성 1명
import { THREE, K, clamp, smooth, mapX, mapZ, lam, bas, ubox, labelSprite, waterMaterial, Crowd, YawTrack, SmokeColumn, RainFX } from './r3d-common.js';
import { ISLAND } from './world-island.js';

export function buildIsland(sim, R) {
  const W = ISLAND.W, H = ISLAND.H;
  const X = x => mapX(x, W), Z = y => mapZ(y, H);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0e2638');
  scene.fog = new THREE.Fog('#0e2638', 130, 260);
  const root = new THREE.Group(); scene.add(root);

  // ---------- 조명 (따뜻한 골든아워) ----------
  const hemi = new THREE.HemisphereLight('#d8ecff', '#6a5a3a', 1.05); scene.add(hemi);
  const amb = new THREE.AmbientLight('#9fb6d0', 0.3); scene.add(amb);
  const sun = new THREE.DirectionalLight('#ffdfb0', 1.45); sun.position.set(40, 48, -26); scene.add(sun);

  // ---------- 지형 ----------
  const STREAM = [...ISLAND.stream, [1226, 688]];
  const distSeg = (px, py, ax, ay, bx, by) => {
    const vx = bx - ax, vy = by - ay; const t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy), 0, 1);
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  };
  const streamDist = (u, v) => { let d = 1e9; for (let i = 0; i < STREAM.length - 1; i++) d = Math.min(d, distSeg(u, v, STREAM[i][0], STREAM[i][1], STREAM[i + 1][0], STREAM[i + 1][1])); return d; };
  const ell = (u, v) => ((u - ISLAND.cx) / ISLAND.rx) ** 2 + ((v - ISLAND.cy) / ISLAND.ry) ** 2;
  function heightPx(u, v, sd = null) {
    if (sd === null) sd = streamDist(u, v);
    const e = ell(u, v);
    if (e >= 1) return -1.6;
    let h = 0.16 + 0.82 * smooth((1 - e) / 0.42);
    const dp = ((u - ISLAND.peak.x) / 235) ** 2 + ((v - ISLAND.peak.y) / 195) ** 2;
    h += 4.7 * Math.exp(-dp * 1.9);
    const dp2 = ((u - 400) / 290) ** 2 + ((v - 370) / 195) ** 2;
    h += 0.45 * Math.exp(-dp2 * 2.4);
    h += (Math.sin(u * 0.045) * Math.cos(v * 0.052) + Math.sin((u + v) * 0.02)) * 0.07;
    if (sd < 26) h = Math.min(h, 0.6) - 0.34 * (1 - sd / 26);
    else if (sd < 46) h -= 0.12 * (1 - (sd - 26) / 20);
    return h;
  }
  const heightAt = (wx, wz) => heightPx(wx / K + W / 2, wz / K + H / 2);

  const tGeo = new THREE.PlaneGeometry(70, 44, 180, 112);
  tGeo.rotateX(-Math.PI / 2);
  const tp = tGeo.attributes.position;
  const tCol = new Float32Array(tp.count * 3);
  const c3 = new THREE.Color();
  for (let i = 0; i < tp.count; i++) {
    const u = tp.getX(i) / K + W / 2, v = tp.getZ(i) / K + H / 2;
    const sd = streamDist(u, v), e = ell(u, v);
    let h = heightPx(u, v, sd);
    tp.setY(i, h);
    if (e >= 1) c3.set('#1c4f63');
    else if (sd < 21) c3.set('#46a3c6');
    else if (e > 0.50 || h < 0.42) c3.set(e > 0.82 ? '#d2b67e' : '#dcc48d');
    else if (h > 3.1) c3.set(h > 5.2 ? '#dfe6ee' : '#8c9199');
    else {
      const n = Math.sin(u * 0.035) * Math.cos(v * 0.042) * 0.5 + 0.5;
      c3.set(h > 2.1 ? '#69965a' : n > 0.62 ? '#458a45' : n > 0.32 ? '#3f8140' : '#3b7c3e');
    }
    tCol[i * 3] = c3.r; tCol[i * 3 + 1] = c3.g; tCol[i * 3 + 2] = c3.b;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  tGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(tGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  root.add(terrain);

  // 산정상 바위
  const peakY = heightPx(ISLAND.peak.x, ISLAND.peak.y);
  {
    const rock = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.6, 7), lam('#7d828a', { flatShading: true }));
    rock.position.set(X(ISLAND.peak.x), peakY + 0.9, Z(ISLAND.peak.y)); root.add(rock);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.0, 7), lam('#e8eef4', { flatShading: true }));
    cap.position.set(X(ISLAND.peak.x), peakY + 2.45, Z(ISLAND.peak.y)); root.add(cap);
  }

  // ---------- 바다 ----------
  const seaMat = waterMaterial({ deep: [0.04, 0.30, 0.44], light: [0.10, 0.46, 0.60], amp: 0.5, freq: 0.6 });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(170, 116, 64, 44), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.y = 0.0; root.add(sea);

  // ---------- 야자수 숲 (InstancedMesh) ----------
  {
    const palms = sim.world.decor?.palms || [];
    const trunkGeo = new THREE.CylinderGeometry(0.09, 0.18, 2.9, 6).translate(0, 1.45, 0);
    const leafGeo = new THREE.ConeGeometry(0.36, 2.3, 5).translate(0, 1.15, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, lam('#7a5632'), Math.max(1, palms.length));
    const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, palms.length * 6));
    trunks.frustumCulled = false; leaves.frustumCulled = false;
    const d = new THREE.Object3D(); const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler();
    let li = 0;
    palms.forEach(([px, py], i) => {
      const wx = X(px), wz = Z(py), wy = heightAt(wx, wz);
      const lean = Math.sin(i * 2.1) * 0.14, leanZ = Math.cos(i * 1.7) * 0.12, H0 = 2.5 + (i % 3) * 0.25;
      d.position.set(wx, wy - 0.05, wz); d.rotation.set(leanZ, i, lean); d.scale.set(1, H0 / 2.9, 1); d.updateMatrix();
      trunks.setMatrixAt(i, d.matrix);
      const topX = wx + Math.sin(lean) * H0 * -1, topZ = wz + Math.sin(leanZ) * H0;
      for (let k = 0; k < 6; k++) {
        const yaw = k * Math.PI / 3 + i * 0.7;
        q1.setFromEuler(e1.set(0, yaw, 0));
        q2.setFromEuler(e1.set(1.12 + (k % 2) * 0.12, 0, 0));
        q1.multiply(q2);
        d.position.set(wx + Math.sin(lean) * H0 * -1 * 0.5, wy + H0 - 0.08, wz + Math.sin(leanZ) * H0 * 0.5);
        d.quaternion.copy(q1); d.scale.set(1, 1.12, 1); d.updateMatrix();
        leaves.setMatrixAt(li, d.matrix);
        leaves.setColorAt(li, c3.set(k % 2 ? '#3f8f4a' : '#2f7440'));
        li++;
      }
    });
    trunks.count = palms.length; leaves.count = li;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    root.add(trunks); root.add(leaves);
  }

  // ---------- 조개밭 / 독버섯 / 벌집 ----------
  {
    const clams = sim.world.decor?.clams || [];
    const cm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 8, 6), lam('#efe3c8'), Math.max(1, clams.length));
    const d = new THREE.Object3D();
    clams.forEach(([px, py], i) => { const wx = X(px), wz = Z(py); d.position.set(wx, heightAt(wx, wz) + 0.07, wz); d.scale.set(1, 0.55, 1); d.rotation.set(0, i * 1.3, 0); d.updateMatrix(); cm.setMatrixAt(i, d.matrix); });
    cm.count = clams.length; cm.frustumCulled = false; root.add(cm);

    const mush = sim.world.decor?.mush || [];
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 0.44, 6).translate(0, 0.22, 0), lam('#efe9dc'), Math.max(1, mush.length));
    const caps = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 0.36, 8).translate(0, 0.14, 0), lam('#9b5de5'), Math.max(1, mush.length));
    mush.forEach(([px, py], i) => {
      const wx = X(px), wz = Z(py), wy = heightAt(wx, wz);
      d.position.set(wx, wy, wz); d.rotation.set(0, i, 0); d.scale.setScalar(1 + (i % 3) * 0.15); d.updateMatrix();
      stems.setMatrixAt(i, d.matrix);
      d.position.y = wy + 0.42; d.updateMatrix(); caps.setMatrixAt(i, d.matrix);
    });
    stems.count = mush.length; caps.count = mush.length; stems.frustumCulled = false; caps.frustumCulled = false;
    root.add(stems); root.add(caps);

    // 벌집
    const hx = X(ISLAND.hive.x), hz = Z(ISLAND.hive.y), hy = heightAt(hx, hz);
    root.add(ubox(lam('#6b4a2a'), 0.14, 2.1, 0.14, hx, hy, hz));
    const hive = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.0, 6), lam('#e6a83a'));
    hive.position.set(hx, hy + 1.85, hz); hive.rotation.z = Math.PI / 2 * 0.12; root.add(hive);
    const hiveStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.16, 6), lam('#a86a1c'));
    hiveStripe.position.set(hx, hy + 1.85, hz); hiveStripe.rotation.z = Math.PI / 2 * 0.12; root.add(hiveStripe);
  }

  // ---------- 컨테이너 캠프 ----------
  {
    const cols = ['#8c5a45', '#3f6f8f', '#7a8a5a', '#9a8a5f', '#6b7a8a'];
    ISLAND.containers.forEach((cc, i) => {
      const wx = X(cc.x + cc.w / 2), wz = Z(cc.y + cc.h / 2), wy = heightAt(wx, wz);
      const cw = cc.w * K - 0.15, cd = cc.h * K - 0.15, chh = 1.55;
      const g = new THREE.Group(); g.position.set(wx, wy, wz); root.add(g);
      g.add(ubox(lam(cols[i % cols.length]), cw, chh, cd));
      g.add(ubox(lam('#2c333d'), cw + 0.08, 0.1, cd + 0.08, 0, chh, 0));
      g.add(ubox(lam('#20262e'), cw * 0.42, chh * 0.82, 0.05, cw * 0.12, 0.12, cd / 2 + 0.01));
      g.add(ubox(lam('#c9cfd6'), 0.08, 0.28, 0.06, cw * 0.12 + cw * 0.16, 0.4, cd / 2 + 0.03));
    });
  }

  // ---------- 모닥불 ----------
  const campX = X(ISLAND.camp.x), campZ = Z(ISLAND.camp.y + 10), campY = heightAt(campX, campZ);
  const fireGroup = new THREE.Group(); fireGroup.position.set(campX, campY, campZ); root.add(fireGroup);
  {
    const stoneMat = lam('#8d9299', { flatShading: true });
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMat); st.position.set(Math.cos(a) * 0.85, 0.16, Math.sin(a) * 0.85); st.rotation.set(i, i * 2, 0); fireGroup.add(st); }
    const logMat = lam('#6b4426');
    for (let i = 0; i < 3; i++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.25, 6), logMat); lg.rotation.set(Math.PI / 2 - 0.12, i * 1.05, 0); lg.position.y = 0.24; fireGroup.add(lg); }
  }
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 7).translate(0, 0.62, 0), bas('#ff8a2b'));
  const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.8, 6).translate(0, 0.4, 0), bas('#ffd35c'));
  flameOuter.position.y = 0.25; flameInner.position.y = 0.28;
  fireGroup.add(flameOuter); fireGroup.add(flameInner);
  const fireLight = new THREE.PointLight('#ff9a3c', 30, 18, 1.8); fireLight.position.set(0, 1.4, 0); fireGroup.add(fireLight);
  const embersMat = bas('#ff7a2b', { transparent: true, opacity: 0.25, depthWrite: false });
  const emberGlow = new THREE.Mesh(new THREE.CircleGeometry(1.6, 20), embersMat); emberGlow.rotation.x = -Math.PI / 2; emberGlow.position.y = 0.06; fireGroup.add(emberGlow);

  // ---------- 연기 신호 (산정상) ----------
  const peakX = X(ISLAND.peak.x), peakZ = Z(ISLAND.peak.y);
  const smoke = new SmokeColumn(scene, { count: 14, color: '#e2e8ee', size: 1.7 });

  // ---------- 뗏목 (해변) ----------
  const raft = new THREE.Group(); root.add(raft);
  {
    const rx = X(1232), rz = Z(704), ry = Math.max(0.05, heightAt(rx, rz));
    raft.position.set(rx, ry, rz); raft.rotation.y = -0.5;
    for (let i = 0; i < 5; i++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.5, 7), lam(i % 2 ? '#7a5632' : '#8a6238')); lg.rotation.x = Math.PI / 2; lg.position.set(-0.5 + i * 0.27, 0.16, 0); raft.add(lg); }
    for (const zz of [-0.8, 0.8]) raft.add(ubox(lam('#5e3f22'), 1.6, 0.08, 0.16, 0, 0.28, zz));
    raft.add(ubox(lam('#6b4a2a'), 0.09, 2.0, 0.09, 0, 0.3, 0));
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.85), lam('#e9e2d2', { side: THREE.DoubleSide }));
    sail.position.set(0.4, 1.75, 0.02); sail.rotation.y = 0.3; raft.add(sail);
  }

  // ---------- 구역 라벨 ----------
  for (const [t, px, py, hy] of [
    ['조개밭', 285, 700, 1.6], ['야자수 숲', 420, 355, 4.6], ['계곡 시냇물', 960, 470, 1.6], ['산정상', 1085, 232, 8.6],
    ['벌집', 386, 300, 4.2], ['독버섯 군락', 620, 640, 1.6], ['컨테이너 캠프', 700, 440, 3.4], ['해변', 190, 600, 1.2], ['해변', 1215, 560, 1.2],
  ]) {
    const wx = X(px), wz = Z(py);
    const lb = labelSprite(t, { size: 0.86, fg: '#eef4fa', bg: 'rgba(12,16,24,0.72)' });
    lb.position.set(wx, hy, wz); root.add(lb);
  }

  // ---------- 군중 ----------
  const CAP = Math.max(140, sim.people.length + 140);
  const crowd = new Crowd(scene, { cap: CAP, ring: true });
  const yt = new YawTrack();
  const MARK_CAP = 64;
  const markers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), new THREE.MeshBasicMaterial({ color: 0xffffff }), MARK_CAP);
  markers.frustumCulled = false; markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const mcol = new THREE.Color(0xffffff);
  for (let i = 0; i < MARK_CAP; i++) markers.setColorAt(i, mcol);
  scene.add(markers);
  const mDummy = new THREE.Object3D();

  // ---------- 양머리 여성 (전용 메시) ----------
  const woman = new THREE.Group();
  let womanDress = null;
  {
    const dress = new THREE.Mesh(new THREE.ConeGeometry(0.54, 1.25, 10), lam('#ff7fae')); dress.position.y = 0.66; woman.add(dress); womanDress = dress; dress.userData.pid = -1;
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), lam('#ff8cb8')); torso.position.y = 1.34; woman.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), lam('#f2d2b4')); head.position.y = 1.76; woman.add(head);
    const hairMat = lam('#241c1a');
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat); hairTop.position.y = 1.82; woman.add(hairTop);
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.15), hairMat); bangs.position.set(0, 1.9, 0.22); woman.add(bangs);
    for (const sx of [-0.4, 0.4]) {
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), hairMat); tail.position.set(sx, 1.72, -0.02); tail.scale.set(0.9, 1.45, 0.9); woman.add(tail);
      const band = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), bas('#ffd23f')); band.position.set(sx * 0.72, 1.86, -0.02); woman.add(band);
    }
    woman.visible = false; scene.add(woman);
  }

  const rain = new RainFX(scene, { spanX: 68, spanZ: 44, top: 22 });
  const pos = new Map();
  const SHIRTS = ['#5b7a94', '#7a6a58', '#8a4a3a', '#4f6b4a', '#6a5a8a', '#b08a4a', '#3f5a6a', '#8a6a7a', '#c9b79c', '#4a6780'];
  const SKINS = ['#e9c4a0', '#d9a77c', '#f1d3b3'];

  let lastNight = null;
  function applyNight(sim) {
    const night = sim.world.isNight();
    if (night === lastNight) return; lastNight = night;
    if (night) {
      hemi.color.set('#3a4f8a'); hemi.groundColor.set('#101828'); hemi.intensity = 0.62;
      sun.color.set('#8aa4e0'); sun.intensity = 0.42; amb.intensity = 0.32;
      scene.background.set('#07111f'); scene.fog.color.set('#07111f'); scene.fog.near = 110; scene.fog.far = 230;
    } else {
      hemi.color.set('#d8ecff'); hemi.groundColor.set('#6a5a3a'); hemi.intensity = 1.05;
      sun.color.set('#ffdfb0'); sun.intensity = 1.45; amb.intensity = 0.3;
      scene.background.set('#0e2638'); scene.fog.color.set('#0e2638'); scene.fog.near = 130; scene.fog.far = 260;
    }
  }
  applyNight(sim);

  function updateCrowd(sim, t, dt, now) {
    const w = sim.world;
    pos.clear();
    crowd.begin();
    let womanP = null;
    for (const p of sim.people) {
      if (!p.alive) continue;
      if (p.gender === 'F') { womanP = p; continue; }
      const wx = X(p.x), wz = Z(p.y), wy = heightAt(wx, wz);
      const m = yt.yaw(p.id, wx, wz, t);
      pos.set(p.id, [wx, wy + m.bob, wz]);
      const danger = p.revealed && (p.revealed.obsess100 || p.revealed.killer || p.revealed.traitor || p.revealed.thief);
      let ringOn = false, ringColor = null;
      if (p.injured) { ringOn = true; ringColor = '#ff9d5c'; }
      else if (danger) { ringOn = true; ringColor = '#ff4d45'; }
      let body = p.held ? '#8a94a3' : SHIRTS[p.id % SHIRTS.length];
      crowd.add(p.id, wx, wy + m.bob, wz, 1.0, m.yaw, body, SKINS[p.id % SKINS.length], ringOn, ringColor);
    }
    crowd.end();
    // 여성 1명 (양머리) 전용 메시
    if (womanP) {
      const wx = X(womanP.x), wz = Z(womanP.y), wy = heightAt(wx, wz);
      const m = yt.yaw(womanP.id, wx, wz, t);
      pos.set(womanP.id, [wx, wy + m.bob, wz]);
      woman.visible = true; woman.position.set(wx, wy + m.bob, wz); woman.rotation.y = m.yaw; woman.scale.setScalar(1.18);
      if (womanDress) { womanDress.userData.pid = womanP.id; womanDress.material.color.set(womanP.held ? '#8a94a3' : '#ff7fae'); }
    } else woman.visible = false;
    // 숨김 해제(공개) 표식
    let mk = 0;
    for (const p of sim.people) {
      if (!p.alive || mk >= MARK_CAP) continue;
      const pp = pos.get(p.id); if (!pp) continue;
      const rev = p.revealed || {};
      let col = null;
      if (rev.obsess100 || rev.killer) col = '#ff4d45'; else if (rev.excon) col = '#b06cff'; else if (rev.traitor || rev.thief) col = '#ff9d3c';
      if (!col) continue;
      mDummy.position.set(pp[0], pp[1] + 1.95 + Math.sin(t * 4 + p.id) * 0.08, pp[2]); mDummy.rotation.set(0.4, t * 1.2, 0.4); mDummy.scale.setScalar(1); mDummy.updateMatrix();
      markers.setMatrixAt(mk, mDummy.matrix); markers.setColorAt(mk, mcol.set(col)); mk++;
    }
    markers.count = mk; markers.instanceMatrix.needsUpdate = true; if (markers.instanceColor) markers.instanceColor.needsUpdate = true;
  }

  function updateFx(sim, t, dt, now) {
    const w = sim.world;
    seaMat.uniforms.uTime.value = t;
    // 모닥불
    const fireOn = !!w.fireOn;
    fireGroup.visible = fireOn;
    fireLight.visible = fireOn;
    if (fireOn) {
      const f = 0.88 + 0.22 * Math.sin(t * 11.3) + 0.1 * Math.sin(t * 23.7 + 1.3);
      flameOuter.scale.set(0.9 + 0.12 * Math.sin(t * 9), f, 0.9 + 0.12 * Math.cos(t * 8));
      flameInner.scale.set(1, 0.85 + 0.2 * Math.sin(t * 13.7 + 0.7), 1);
      fireLight.intensity = 26 + 9 * Math.sin(t * 12.1) + 4 * Math.sin(t * 27.3);
      embersMat.opacity = 0.2 + 0.08 * Math.sin(t * 6.2);
    }
    // 연기 신호
    smoke.update(t, !!(w.smokeOn && w.fireOn), peakX, peakY + 1.2, peakZ, { rise: 12, spread: 2.0, speed: 0.26, alpha: 0.5 });
    // 뗏목
    raft.visible = true;
    if (w.raftTries > 0) raft.position.y += 0; // (정적 배치)
    rain.update(dt, w.isRain(), 0.2);
    applyNight(sim);
  }

  return {
    scene,
    pos,
    hit: [crowd.body, womanDress],
    hitIds: crowd.hitIds,
    updaters: [updateCrowd, updateFx],
    views: {
      aerial: { dist: 58, theta: 0.0, phi: 0.86, target: [0, 0.5, 0] },
      cinematic: { dist: 34, theta: 0.55, phi: 1.12, target: [0, 1.3, -1] },
    },
    limits: { minDist: 10, maxDist: 130, x: 42, z: 30 },
  };
}
