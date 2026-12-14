/* ============================================================
   J.A.R.V.I.S. — 좌측 GLOBAL LINK 지구본
   와이어프레임 구체 + 도시 노드 + 대권 비행 경로
   ============================================================ */
import * as THREE from './three.module.js';

const CITIES = [
  { n: 'SEL', lat: 37.5, lon: 127.0 },
  { n: 'TYO', lat: 35.7, lon: 139.7 },
  { n: 'SIN', lat: 1.35, lon: 103.8 },
  { n: 'DXB', lat: 25.2, lon: 55.3 },
  { n: 'LON', lat: 51.5, lon: -0.12 },
  { n: 'NYC', lat: 40.7, lon: -74.0 },
  { n: 'SAO', lat: -23.5, lon: -46.6 },
  { n: 'SYD', lat: -33.9, lon: 151.2 },
  { n: 'MOW', lat: 55.8, lon: 37.6 },
  { n: 'LAX', lat: 34.0, lon: -118.2 },
  { n: 'JNB', lat: -26.2, lon: 28.0 },
  { n: 'BOM', lat: 19.0, lon: 72.9 },
];

const ROUTES = [
  [0, 4], [0, 1], [0, 5], [4, 5], [1, 7], [2, 3], [3, 4],
  [5, 6], [6, 8], [9, 1], [10, 3], [11, 2], [0, 7],
];

function llToVec(lat, lon, r) {
  const phi = (90 - lat) * Math.PI / 180;
  const theta = (lon + 180) * Math.PI / 180;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
}

function glowTexture() {
  const s = 64, cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(150,245,255,.85)');
  grd.addColorStop(1, 'rgba(0,180,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createGlobe(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  camera.position.set(0, 0.35, 3.15);
  camera.lookAt(0, 0, 0);

  const world = new THREE.Group();
  world.rotation.z = 0.28;
  scene.add(world);

  const spin = new THREE.Group();
  world.add(spin);

  const CYAN = new THREE.Color(0x5fdcff);

  /* --- 위경도 그리드 --- */
  const gridPts = [];
  const SEG = 64;
  for (let i = 1; i < 10; i++) {              // 위도선
    const lat = -90 + i * 18;
    for (let s = 0; s < SEG; s++) {
      const a0 = (s / SEG) * Math.PI * 2;
      const a1 = ((s + 1) / SEG) * Math.PI * 2;
      const p0 = new THREE.Vector3(0, 0, 0), p1 = new THREE.Vector3(0, 0, 0);
      const phi = (90 - lat) * Math.PI / 180, r = 1;
      p0.set(-r * Math.sin(phi) * Math.cos(a0), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(a0));
      p1.set(-r * Math.sin(phi) * Math.cos(a1), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(a1));
      gridPts.push(p0, p1);
    }
  }
  for (let i = 0; i < 18; i++) {              // 경도선
    const theta = (i / 18) * Math.PI * 2;
    for (let s = 0; s < 40; s++) {
      const l0 = -90 + (s / 40) * 180;
      const l1 = -90 + ((s + 1) / 40) * 180;
      const p0 = new THREE.Vector3(
        -Math.sin((90 - l0) * Math.PI / 180) * Math.cos(theta),
        Math.cos((90 - l0) * Math.PI / 180),
        Math.sin((90 - l0) * Math.PI / 180) * Math.sin(theta)
      );
      const p1 = new THREE.Vector3(
        -Math.sin((90 - l1) * Math.PI / 180) * Math.cos(theta),
        Math.cos((90 - l1) * Math.PI / 180),
        Math.sin((90 - l1) * Math.PI / 180) * Math.sin(theta)
      );
      gridPts.push(p0, p1);
    }
  }
  const gridGeo = new THREE.BufferGeometry().setFromPoints(gridPts);
  const gridMat = new THREE.LineBasicMaterial({
    color: 0x3fc9f5, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const grid = new THREE.LineSegments(gridGeo, gridMat);
  spin.add(grid);

  /* --- 적도 · 본초자오선 강조 (레퍼런스의 선명한 홀로그램 격자) --- */
  const eqPts = [], pmPts = [];
  for (let s = 0; s < 96; s++) {
    const a0 = (s / 96) * Math.PI * 2, a1 = ((s + 1) / 96) * Math.PI * 2;
    eqPts.push(new THREE.Vector3(Math.cos(a0), 0, Math.sin(a0)), new THREE.Vector3(Math.cos(a1), 0, Math.sin(a1)));
  }
  for (let s = 0; s < 48; s++) {
    const l0 = -90 + (s / 48) * 180, l1 = -90 + ((s + 1) / 48) * 180;
    pmPts.push(llToVec(l0, 0, 1.002), llToVec(l1, 0, 1.002));
  }
  const eqMat = new THREE.LineBasicMaterial({ color: 0x8ff2ff, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false });
  spin.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(eqPts), eqMat));
  spin.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pmPts), eqMat.clone()));

  /* --- 대륙 점 군집 — 홀로그램 지구본의 육지 --- */
  const LAND = [
    [25, 70, -168, -52], [8, 25, -105, -78], [-55, 12, -81, -35],
    [36, 71, -10, 40], [-35, 37, -18, 51], [12, 55, 40, 140],
    [8, 35, 68, 90], [-10, 20, 95, 140], [-39, -11, 113, 154],
    [60, 83, -55, -20], [30, 45, 129, 146], [5, 22, -92, -60],
  ];
  {
    const N = 3200;
    const arr = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const bx = LAND[i % LAND.length];
      // 가운데로 몰리는 분포 — 네모난 대륙이 아니라 덩어리로 보이게
      const rl = (Math.random() + Math.random()) / 2;
      const rn = (Math.random() + Math.random()) / 2;
      const lat = bx[0] + rl * (bx[1] - bx[0]);
      const lon = bx[2] + rn * (bx[3] - bx[2]);
      const v = llToVec(lat, lon, 1.004 + Math.random() * 0.005);
      arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z;
      const b = 0.45 + Math.random() * 0.55;
      col[i * 3] = 0.52 * b; col[i * 3 + 1] = 0.94 * b; col[i * 3 + 2] = 1.0 * b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    spin.add(new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.009, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    })));
  }

  /* --- 점 구름 (표면 질감) --- */
  {
    const n = 900, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().setFromSphericalCoords(1.005, Math.acos(2 * Math.random() - 1), Math.random() * Math.PI * 2);
      arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    spin.add(new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.011, map: glowTexture(), color: 0x7fe6ff, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    })));
  }

  /* --- 도시 노드 --- */
  const nodeTex = glowTexture();
  const nodeMat = new THREE.SpriteMaterial({
    map: nodeTex, color: 0xc8f8ff, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const nodes = CITIES.map((c) => {
    const sp = new THREE.Sprite(nodeMat.clone());
    sp.position.copy(llToVec(c.lat, c.lon, 1.005));
    sp.scale.setScalar(0.055);
    spin.add(sp);
    return sp;
  });

  /* --- 대권 경로 --- */
  const arcGroup = new THREE.Group();
  spin.add(arcGroup);
  const flights = [];
  ROUTES.forEach(([a, b], idx) => {
    const p0 = llToVec(CITIES[a].lat, CITIES[a].lon, 1.0);
    const p1 = llToVec(CITIES[b].lat, CITIES[b].lon, 1.0);
    const mid = p0.clone().add(p1).multiplyScalar(0.5).normalize().multiplyScalar(1.0 + p0.distanceTo(p1) * 0.32);
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const pts = curve.getPoints(48);
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0x53e0ff, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    arcGroup.add(new THREE.Line(geo, mat));

    const dot = new THREE.Sprite(nodeMat.clone());
    dot.scale.setScalar(0.045);
    dot.material.color.setHex(0xffffff);
    arcGroup.add(dot);
    flights.push({ curve, dot, t: Math.random(), speed: 0.09 + Math.random() * 0.09, idx });
  });

  /* ============================================================
     베로니카(Veronica) · 이디스(E.D.I.T.H.) 궤도 위성 편대
     4개 경사 궤도면(53°/70°/97.6°) · 위성 42기 · 고도 550km(반경 1.29배)
     · 점선 궤도 링 · 태양광 패널 반사 스파크 · 위성 간 레이저 링크(ISL)
     ============================================================ */
  const SAT_R = 1.22;
  const SAT_PLANES = [
    { inc: 53.0, node: 0, count: 12, speed: 0.26, dir: 1 },
    { inc: 53.0, node: 120, count: 10, speed: 0.26, dir: 1 },
    { inc: 70.0, node: 245, count: 10, speed: 0.22, dir: 1 },
    { inc: 97.6, node: 30, count: 10, speed: 0.30, dir: -1 },
  ];
  const SAT_TOTAL = SAT_PLANES.reduce((s, p) => s + p.count, 0);

  const satGroup = new THREE.Group();
  world.add(satGroup);

  function planeQuat(p) {
    const qNode = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.node * Math.PI) / 180);
    const qInc = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (p.inc * Math.PI) / 180);
    return qNode.multiply(qInc);
  }

  /* --- 점선 궤도 링 --- */
  {
    const pts = [];
    const v = new THREE.Vector3();
    SAT_PLANES.forEach((p) => {
      const q = planeQuat(p);
      const N = 110;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        v.set(Math.cos(a) * SAT_R, Math.sin(a) * SAT_R, 0).applyQuaternion(q);
        pts.push(v.x, v.y, v.z);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const ringMat = new THREE.PointsMaterial({
      size: 0.0125, map: glowTexture(), color: 0x57b6dd, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    satGroup.add(new THREE.Points(g, ringMat));
    satGroup.userData.ringMat = ringMat;
  }

  /* --- 위성 본체(점) + 태양광 패널 반사 스파크 --- */
  const satPos = new Float32Array(SAT_TOTAL * 3);
  const satCol = new Float32Array(SAT_TOTAL * 3);
  const panPos = new Float32Array(SAT_TOTAL * 3);
  const panCol = new Float32Array(SAT_TOTAL * 3);

  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.BufferAttribute(satPos, 3));
  bodyGeo.setAttribute('color', new THREE.BufferAttribute(satCol, 3));
  const bodyMat = new THREE.PointsMaterial({
    size: 0.042, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  satGroup.add(new THREE.Points(bodyGeo, bodyMat));

  /* 패널: 가로로 긴 광택 텍스처 */
  function sparkTexture() {
    const w = 96, h = 24, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.4, 'rgba(170,240,255,.55)');
    grd.addColorStop(1, 'rgba(0,150,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const panGeo = new THREE.BufferGeometry();
  panGeo.setAttribute('position', new THREE.BufferAttribute(panPos, 3));
  panGeo.setAttribute('color', new THREE.BufferAttribute(panCol, 3));
  const panMat = new THREE.PointsMaterial({
    size: 0.026, map: sparkTexture(), vertexColors: true, transparent: true, opacity: 0.42,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  satGroup.add(new THREE.Points(panGeo, panMat));

  /* --- 위성 간 레이저 링크(ISL) ---
     궤도 링을 따라 점선으로 깔고, 그 위를 레이저 펄스가 달린다.
     (위성을 잇는 긴 직선을 그으면 지구를 가로지르는 긁힌 자국처럼 보인다) --- */
  const ISL_PTS = 7;
  const islSegs = SAT_TOTAL - SAT_PLANES.length;   // 궤도면마다 앞뒤로 잇는다
  const islPos = new Float32Array(islSegs * ISL_PTS * 3);
  const islCol = new Float32Array(islSegs * ISL_PTS * 3);
  const islGeo = new THREE.BufferGeometry();
  islGeo.setAttribute('position', new THREE.BufferAttribute(islPos, 3));
  islGeo.setAttribute('color', new THREE.BufferAttribute(islCol, 3));
  const islMat = new THREE.PointsMaterial({
    size: 0.009, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  satGroup.add(new THREE.Points(islGeo, islMat));

  /* 위성 목록 */
  const sats = [];
  let satIdx = 0;
  const planeRanges = [];
  SAT_PLANES.forEach((p, pi) => {
    const q = planeQuat(p);
    const start = satIdx;
    for (let i = 0; i < p.count; i++) {
      sats.push({
        q,
        plane: pi,
        angle: (i / p.count) * Math.PI * 2 + pi * 0.7,
        speed: p.speed * p.dir,
        gap: (Math.PI * 2) / p.count,
        phase: Math.random() * Math.PI * 2,
        tilt: Math.random() * Math.PI,
        idx: satIdx,
      });
      satIdx++;
    }
    planeRanges.push({ start, count: p.count });
  });

  const _v = new THREE.Vector3();
  const _t = new THREE.Vector3();
  let satT = 0;
  function updateSats(dt) {
    satT += dt;
    const amber = alert;
    for (let i = 0; i < sats.length; i++) {
      const s = sats[i];
      s.angle += dt * s.speed;
      const a = s.angle;
      const ca = Math.cos(a), sa = Math.sin(a);
      _v.set(ca * SAT_R, sa * SAT_R, 0).applyQuaternion(s.q);
      satPos[i * 3] = _v.x; satPos[i * 3 + 1] = _v.y; satPos[i * 3 + 2] = _v.z;

      // 태양광 반사: 궤도 위치에 따라 밝기가 주기적으로 번쩍인다
      const glint = 0.35 + 0.65 * Math.max(0, Math.sin(satT * 1.9 + s.phase));
      const b = 0.35 + 0.65 * glint;
      satCol[i * 3] = b * (0.82 + amber * 0.18);
      satCol[i * 3 + 1] = b * (0.95 - amber * 0.22);
      satCol[i * 3 + 2] = b * (1 - amber * 0.55);

      // 패널 스파크: 진행 방향 뒤쪽으로 짧게 붙는다
      _t.set(-sa, ca, 0).applyQuaternion(s.q).multiplyScalar(0.009);
      panPos[i * 3] = _v.x + _t.x;
      panPos[i * 3 + 1] = _v.y + _t.y;
      panPos[i * 3 + 2] = _v.z + _t.z;
      const pk = Math.max(0, Math.sin(satT * 0.7 + s.tilt)) * 0.9 + 0.1;
      panCol[i * 3] = 0.45 * pk * (0.9 + amber * 0.1);
      panCol[i * 3 + 1] = 0.72 * pk * (0.95 - amber * 0.2);
      panCol[i * 3 + 2] = 0.9 * pk * (1 - amber * 0.5);
    }
    bodyGeo.attributes.position.needsUpdate = true;
    bodyGeo.attributes.color.needsUpdate = true;
    panGeo.attributes.position.needsUpdate = true;
    panGeo.attributes.color.needsUpdate = true;

    // ISL: 링을 따라 깔린 점선 + 그 위를 달리는 펄스
    let vi = 0;
    planeRanges.forEach((pr, pi) => {
      for (let k = 0; k < pr.count - 1; k++) {
        const s0 = sats[pr.start + k];
        const gap = s0.gap;
        const a0 = s0.angle + gap * 0.24;
        const span = gap * 0.52;
        // 이 링크를 따라 흐르는 펄스 위치(0~1) — 링크마다 위상이 다르다
        const ph = (satT * 0.55 + k * 0.29 + pi * 0.17) % 1;
        for (let j = 0; j < ISL_PTS; j++) {
          const u = j / (ISL_PTS - 1);
          const a = a0 + span * u;
          _v.set(Math.cos(a) * SAT_R, Math.sin(a) * SAT_R, 0).applyQuaternion(s0.q);
          const o = vi * 3;
          islPos[o] = _v.x; islPos[o + 1] = _v.y; islPos[o + 2] = _v.z;
          const d = (u - ph) / 0.16;
          const spark = Math.exp(-d * d);
          const inten = 0.02 + spark * 0.62;
          islCol[o] = inten * 0.38; islCol[o + 1] = inten * 0.88; islCol[o + 2] = inten;
          vi++;
        }
      }
    });
    islGeo.attributes.position.needsUpdate = true;
    islGeo.attributes.color.needsUpdate = true;
  }

  /* --- 대기광 --- */
  const atm = new THREE.Sprite(new THREE.SpriteMaterial({
    map: (() => {
      const s = 256, cv = document.createElement('canvas');
      cv.width = cv.height = s;
      const g = cv.getContext('2d');
      const grd = g.createRadialGradient(s / 2, s / 2, s * 0.28, s / 2, s / 2, s / 2);
      grd.addColorStop(0, 'rgba(0,180,255,0)');
      grd.addColorStop(0.62, 'rgba(30,190,255,.20)');
      grd.addColorStop(0.9, 'rgba(80,230,255,.07)');
      grd.addColorStop(1, 'rgba(0,120,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, s, s);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })(),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  atm.scale.setScalar(2.75);
  world.add(atm);

  /* 대기 프레넬 림 — 구체 윤곽을 따라 도는 입체 발광 */
  const atmRim = new THREE.Mesh(
    new THREE.SphereGeometry(1.035, 64, 48),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
      uniforms: { uAlert: { value: 0 } },
      vertexShader: `
        varying vec3 vN; varying vec3 vV;
        void main(){
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vN; varying vec3 vV; uniform float uAlert;
        void main(){
          float f = abs(dot(normalize(vN), normalize(vV)));
          float rim = pow(1.0 - f, 3.0);
          vec3 c = mix(vec3(0.28, 0.86, 1.0), vec3(1.0, 0.66, 0.2), uAlert);
          gl_FragColor = vec4(c, rim * 0.5);
        }`,
    })
  );
  world.add(atmRim);

  /* 지상 비콘 — 도시에서 퍼져 나가는 동심원 펄스 */
  const beaconTex = (() => {
    const s = 128, cv = document.createElement('canvas');
    cv.width = cv.height = s;
    const g = cv.getContext('2d');
    g.strokeStyle = 'rgba(210,252,255,.95)';
    g.lineWidth = 7;
    g.shadowColor = 'rgba(80,230,255,.9)';
    g.shadowBlur = 10;
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.36, 0, Math.PI * 2); g.stroke();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const beacons = [];
  [0, 2, 4, 5, 7, 11].forEach((ci, k) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: beaconTex, color: 0xd8fbff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
    }));
    sp.position.copy(llToVec(CITIES[ci].lat, CITIES[ci].lon, 1.012));
    sp.scale.setScalar(0.05);
    spin.add(sp);
    beacons.push({ sp, phase: k * 0.31 });
  });

  let alert = 0, alertTarget = 0;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const s = Math.min(w, h) / 300;
    world.scale.setScalar(Math.max(0.62, Math.min(1.25, s)));

    // 작은 화면(폰)에서는 위성·궤도 점이 더 잘 보이게 키운다
    const small = Math.min(w, h) < 240;
    if (bodyMat) bodyMat.size = small ? 0.055 : 0.042;
    if (panMat) panMat.size = small ? 0.062 : 0.05;
    const rm = satGroup.userData.ringMat;
    if (rm) rm.size = small ? 0.017 : 0.0125;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const clock = new THREE.Clock();
  let t = 0, raf = 0;
  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;
    alert += (alertTarget - alert) * Math.min(1, dt * 3);

    spin.rotation.y += dt * 0.22;
    gridMat.color.copy(CYAN).lerp(new THREE.Color(0xffa53a), alert);
    arcGroup.rotation.y = 0;
    updateSats(dt);

    flights.forEach((f) => {
      f.t += dt * f.speed;
      if (f.t > 1) f.t = 0;
      f.dot.position.copy(f.curve.getPoint(f.t));
      f.dot.material.opacity = 0.35 + 0.65 * Math.sin(f.t * Math.PI);
      f.dot.material.color.setRGB(0.75 + alert * 0.25, 0.97 - alert * 0.25, 1 - alert * 0.7);
    });
    nodes.forEach((n, i) => {
      const pulse = 0.75 + 0.25 * Math.sin(t * 2 + i * 1.7);
      n.scale.setScalar(0.05 * pulse + 0.008);
      n.material.opacity = 0.55 + 0.4 * pulse;
      n.material.color.setRGB(0.78 + alert * 0.22, 0.97 - alert * 0.15, 1 - alert * 0.6);
    });
    atm.material.opacity = 0.85 + 0.15 * Math.sin(t * 0.8);
    atmRim.material.uniforms.uAlert.value = alert;
    beacons.forEach((b) => {
      const u = (t * 0.4 + b.phase) % 1;
      b.sp.scale.setScalar(0.05 + u * 0.16);
      b.sp.material.opacity = (1 - u) * 0.55;
      b.sp.material.color.setRGB(0.8 + alert * 0.2, 0.98 - alert * 0.2, 1 - alert * 0.65);
    });

    renderer.render(scene, camera);
  }
  frame();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else { clock.getDelta(); frame(); }
  });

  return {
    setAlert(v) { alertTarget = Math.max(0, Math.min(1, v)); },
    debug(flags) {
      const kids = satGroup.children;
      if (flags.rings != null && kids[0]) kids[0].visible = !!flags.rings;
      if (flags.bodies != null && kids[1]) kids[1].visible = !!flags.bodies;
      if (flags.panels != null && kids[2]) kids[2].visible = !!flags.panels;
      if (flags.isl != null && kids[3]) kids[3].visible = !!flags.isl;
    },
    satCount: SAT_TOTAL,
    satSnapshot() { return sats.slice(0, 4).map((s) => ({ plane: s.plane, angle: +s.angle.toFixed(3) })); },
    resize,
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); },
  };
}
