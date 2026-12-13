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
    color: 0x3fc9f5, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const grid = new THREE.LineSegments(gridGeo, gridMat);
  spin.add(grid);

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

    renderer.render(scene, camera);
  }
  frame();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else { clock.getDelta(); frame(); }
  });

  return {
    setAlert(v) { alertTarget = Math.max(0, Math.min(1, v)); },
    resize,
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); },
  };
}
