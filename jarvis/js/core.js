/* ============================================================
   J.A.R.V.I.S. — 중앙 3D 홀로그램 코어
   파티클 구체 + 동심원 링 + 각도 눈금 + 에너지 코어 + 스캔 빔
   ============================================================ */
import * as THREE from './three.module.js';

const FOV = 42;

const BASE = {
  a: new THREE.Color('#f2feff'),
  b: new THREE.Color('#37d9ff'),
  c: new THREE.Color('#0a5f96'),
};
const ALERT = {
  a: new THREE.Color('#fff3d9'),
  b: new THREE.Color('#ffb03a'),
  c: new THREE.Color('#7a3200'),
};

function radialTexture(stops) {
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  stops.forEach(([p, c]) => grd.addColorStop(p, c));
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* 원호(점 배열) 지오메트리 */
function arcGeo(radius, from, to, seg) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const a = from + (to - from) * (i / seg);
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

/* 닫힌 원 지오메트리 (LineLoop 용) */
function circleGeo(radius, seg) {
  const pts = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

/* 코어 플레어 — 십자 스파이크가 있는 아크 리액터 발광 텍스처 */
function flareTexture() {
  const s = 256, c = s / 2;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(c, c, 0, c, c, c);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.06, 'rgba(232,253,255,.92)');
  rg.addColorStop(0.2, 'rgba(120,235,255,.32)');
  rg.addColorStop(0.55, 'rgba(0,190,255,.07)');
  rg.addColorStop(1, 'rgba(0,140,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, s, s);
  g.globalCompositeOperation = 'lighter';
  const spike = (rx, ry, alpha) => {
    g.save();
    g.translate(c, c);
    g.scale(rx, ry);
    const lg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    lg.addColorStop(0, `rgba(255,255,255,${alpha})`);
    lg.addColorStop(0.45, `rgba(150,240,255,${alpha * 0.35})`);
    lg.addColorStop(1, 'rgba(120,225,255,0)');
    g.fillStyle = lg;
    g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  spike(s * 0.5, 3.4, 0.95);
  spike(3.4, s * 0.5, 0.8);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* 대시 원호 — 여러 개의 짧은 호를 이어 붙인 LineSegments */
function dashedRingGeo(radius, dash, gap, total = Math.PI * 2, phase = 0) {
  const pts = [];
  const step = dash + gap;
  for (let a = 0; a < total; a += step) {
    const a0 = phase + a;
    const a1 = Math.min(a0 + dash, phase + total);
    const seg = Math.max(2, Math.round(dash * 10));
    for (let i = 0; i < seg; i++) {
      const t0 = a0 + (a1 - a0) * (i / seg);
      const t1 = a0 + (a1 - a0) * ((i + 1) / seg);
      pts.push(
        new THREE.Vector3(Math.cos(t0) * radius, 0, Math.sin(t0) * radius),
        new THREE.Vector3(Math.cos(t1) * radius, 0, Math.sin(t1) * radius)
      );
    }
  }
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  return g;
}

export function createCore(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: true, powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0.1, 5.6);

  const root = new THREE.Group();
  const pivot = new THREE.Group();       // 사용자 드래그 회전
  const spin = new THREE.Group();        // 자동 회전
  root.add(pivot);
  pivot.add(spin);
  scene.add(root);

  const small = window.innerWidth < 860;

  /* ---------------- 파티클 구체 ---------------- */
  const COUNT = small ? 7200 : 15000;
  const pos = new Float32Array(COUNT * 3);
  const sizes = new Float32Array(COUNT);
  const seeds = new Float32Array(COUNT);
  const golden = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < COUNT; i++) {
    const y = 1 - (i / (COUNT - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i;
    const lon = th;
    const lat = Math.asin(Math.max(-1, Math.min(1, y)));
    const warp = 1 + 0.055 * Math.sin(lon * 5 + 1.2) * Math.cos(lat * 4)
                  + 0.035 * Math.sin(lon * 11 - 0.6) * Math.sin(lat * 7 + 0.4);
    const shell = (i % 5 === 0 ? 1.02 + Math.random() * 0.14 : 0.955 + Math.random() * 0.08) * warp;
    pos[i * 3] = Math.cos(th) * r * shell;
    pos[i * 3 + 1] = y * shell;
    pos[i * 3 + 2] = Math.sin(th) * r * shell;
    sizes[i] = i % 41 === 0 ? 2.8 + Math.random() * 2.2 : 1.0 + Math.random() * 1.6;
    seeds[i] = Math.random();
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const dotTex = radialTexture([
    [0, 'rgba(255,255,255,1)'],
    [0.28, 'rgba(220,250,255,.92)'],
    [0.6, 'rgba(120,225,255,.32)'],
    [1, 'rgba(60,180,255,0)'],
  ]);

  const pMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uAlert: { value: 0 },
      uScale: { value: 600 },
      uTex: { value: dotTex },
      uA: { value: BASE.a.clone() },
      uB: { value: BASE.b.clone() },
      uC: { value: BASE.c.clone() },
      uAA: { value: ALERT.a.clone() },
      uAB: { value: ALERT.b.clone() },
      uAC: { value: ALERT.c.clone() },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */`
      attribute float aSize;
      attribute float aSeed;
      uniform float uTime, uPulse, uScale, uOpacity;
      uniform vec3 uA, uB, uC, uAA, uAB, uAC;
      uniform float uAlert;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float breathe = 1.0 + 0.022 * sin(uTime * 0.9 + aSeed * 6.2831);
        p *= breathe * (1.0 + uPulse * 0.05);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        float t = clamp((length(position) - 0.9) / 0.32, 0.0, 1.0);
        vec3 base = mix(uA, mix(uB, uC, t), t * 0.85);
        vec3 alert = mix(uAA, mix(uAB, uAC, t), t * 0.85);
        vColor = mix(base, alert, uAlert);
        float size = aSize * (uScale / -mv.z) * (1.0 + uPulse * 0.7);
        gl_PointSize = clamp(size, 0.8, 7.5);
        // 앞면은 밝게, 뒷면은 어둡게 → 구체의 부피감
        vec3 nrm = normalize(mat3(modelMatrix) * position);
        float facing = dot(nrm, normalize(cameraPosition - wp.xyz));
        float rim = pow(1.0 - abs(facing), 2.2);
        float vis = smoothstep(-0.35, 0.55, facing);
        // 가장자리(림)는 밝게, 정면은 옅게 — 안쪽이 안개처럼 뿌예지지 않고 중심 코어가 비치게
        vAlpha = (0.05 + 0.68 * rim + 0.20 * vis) * (0.55 + 0.45 * (1.0 - t)) * uOpacity;
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        if (t.a < 0.02) discard;
        gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
      }
    `,
  });

  const points = new THREE.Points(pGeo, pMat);
  spin.add(points);

  /* 아주 옅은 내부 구름 — 깊이감 */
  {
    const n = small ? 900 : 1800;
    const g = new THREE.BufferGeometry();
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const r = 0.35 + Math.random() * 0.6;
      arr[i * 3] = r * Math.sin(ph) * Math.cos(th);
      arr[i * 3 + 1] = r * Math.cos(ph);
      arr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const m = new THREE.PointsMaterial({
      size: 0.018, map: dotTex, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, color: 0x7fe9ff, sizeAttenuation: true,
    });
    const cloud = new THREE.Points(g, m);
    spin.add(cloud);
    var innerCloud = cloud;
  }

  /* ---------------- 동심원 링 ---------------- */
  const ringGroup = new THREE.Group();
  spin.add(ringGroup);

  const lineMat = (opacity, color) => new THREE.LineBasicMaterial({
    color: color || 0x39d5ff, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
  });

  function addRing(radius, opts) {
    const o = opts || {};
    const group = new THREE.Group();
    const g = dashedRingGeo(radius, o.dash || 0.20, o.gap || 0.06, Math.PI * 2, o.phase || 0);
    const line = new THREE.LineSegments(g, lineMat(o.opacity ?? 0.5, o.color));
    group.add(line);
    group.rotation.x = o.tiltX ?? -Math.PI / 2;
    group.rotation.z = o.tiltZ ?? 0;
    group.rotation.y = o.tiltY ?? 0;
    if (o.y) group.position.y = o.y;
    ringGroup.add(group);
    return { group, line };
  }

  const ringOuter = addRing(1.62, { dash: 0.05, gap: 0.09, opacity: 0.40, tiltX: -Math.PI / 2, phase: 0.02 });
  const ringA = addRing(1.44, { dash: 0.22, gap: 0.10, opacity: 0.30, tiltX: -Math.PI / 2 + 0.13, tiltZ: 0.1 });
  const ringB = addRing(1.30, { dash: 0.18, gap: 0.07, opacity: 0.30, tiltX: -Math.PI / 2 - 0.2, tiltZ: -0.16, phase: 0.4 });
  const ringC = addRing(1.13, { dash: 0.5, gap: 0.36, opacity: 0.30, tiltX: -Math.PI / 2 + 0.06, tiltZ: 0.28, phase: 1.1 });
  const ringArm1 = addRing(1.52, { dash: 0.42, gap: 1.5, opacity: 0.26, tiltX: -Math.PI / 2, tiltZ: 1.05 });
  const ringArm2 = addRing(1.52, { dash: 0.42, gap: 1.5, opacity: 0.26, tiltX: -Math.PI / 2, tiltZ: -1.05 });

  /* 각도 눈금 */
  {
    const inner = 1.655, pts = [];
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const big = i % 10 === 0, mid = i % 5 === 0;
      const len = big ? 0.075 : mid ? 0.045 : 0.022;
      pts.push(
        new THREE.Vector3(Math.cos(a) * inner, 0, Math.sin(a) * inner),
        new THREE.Vector3(Math.cos(a) * (inner + len), 0, Math.sin(a) * (inner + len))
      );
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const ticks = new THREE.LineSegments(g, lineMat(0.42));
    ticks.rotation.x = -Math.PI / 2;
    ringGroup.add(ticks);
    var tickLine = ticks;
  }

  /* ==================== 자이로 에너지 링 (v1.1.6) ====================
     레퍼런스처럼 구체를 감싸는 기울어진 아머릴리 링 — 얇은 발광 호가
     링 위를 돌아가며 겹치는 부분이 가산 혼합으로 영롱하게 빛난다. */
  const gyro = new THREE.Group();
  spin.add(gyro);
  const gyroRings = [];
  function addGyroRing(radius, o) {
    const outer = new THREE.Group();
    outer.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    const inner = new THREE.Group();       // 링 평면 안에서 호를 돌린다
    outer.add(inner);
    const faint = new THREE.LineLoop(circleGeo(radius, 160), lineMat(o.opacity ?? 0.10, o.color || 0x7fe4ff));
    const arc = new THREE.Line(arcGeo(radius, 0, o.sweep || 1.1, 64), lineMat(o.arcOpacity ?? 0.5, 0xe4fbff));
    inner.add(faint, arc);
    gyro.add(outer);
    gyroRings.push({ inner, speed: o.speed || 0.2 });
    return outer;
  }
  addGyroRing(1.34, { rx: Math.PI / 2, rz: 0.14, sweep: 1.05, speed: 0.34, opacity: 0.3, arcOpacity: 0.95 });
  addGyroRing(1.46, { rx: Math.PI / 2 - 0.30, rz: -0.52, sweep: 0.78, speed: -0.27, opacity: 0.24, arcOpacity: 0.78 });
  if (!small) addGyroRing(1.20, { rx: Math.PI / 2 + 0.24, rz: 0.92, sweep: 1.35, speed: 0.21, opacity: 0.2, arcOpacity: 0.66 });
  if (!small) addGyroRing(1.58, { rx: Math.PI / 2, rz: Math.PI / 2, sweep: 0.5, speed: -0.15, opacity: 0.16, arcOpacity: 0.5 });

  /* 궤도 노드 — 링을 따라 도는 작은 발광점 */
  const orbNodes = [];
  {
    const nodeTex = radialTexture([
      [0, 'rgba(255,255,255,1)'], [0.3, 'rgba(120,240,255,.9)'], [1, 'rgba(0,180,255,0)'],
    ]);
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: nodeTex, color: 0xbdf6ff, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      sp.scale.setScalar(0.12);
      const orbit = new THREE.Group();
      orbit.rotation.x = -Math.PI / 2 + (i - 1) * 0.35;
      orbit.rotation.z = (i - 1) * 0.7;
      orbit.add(sp);
      ringGroup.add(orbit);
      orbNodes.push({ sprite: sp, orbit, r: 1.44 - i * 0.12, speed: 0.5 + i * 0.22, phase: i * 2.1 });
    }
  }

  /* ---------------- 내부 에너지 코어 ---------------- */
  const coreMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uAlert: { value: 0 },
      uA: { value: new THREE.Color('#eafeff') },
      uB: { value: new THREE.Color('#31d6ff') },
      uAA: { value: new THREE.Color('#fff0cf') },
      uAB: { value: new THREE.Color('#ff9d1f') },
    },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        vP = position;
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime, uPulse, uAlert;
      uniform vec3 uA, uB, uAA, uAB;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      void main() {
        float fres = pow(1.0 - clamp(dot(vN, vV), 0.0, 1.0), 2.2);
        float flick = 0.86 + 0.14 * sin(uTime * 5.0 + hash(floor(vP * 9.0)) * 6.28);
        vec3 colA = mix(uA, uAA, uAlert);
        vec3 colB = mix(uB, uAB, uAlert);
        vec3 col = mix(colB, colA, fres * 0.85);
        float a = (0.06 + fres * 0.46) * flick * (1.0 + uPulse * 0.45);
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
      }
    `,
  });
  const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 48, 32), coreMat);
  spin.add(coreMesh);

  /* 홀로그램 껍질 — 실루엣에 또렷한 림 */
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(1.005, 72, 48),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
      uniforms: { uAlert: { value: 0 }, uPulse: { value: 0 } },
      vertexShader: `
        varying vec3 vN; varying vec3 vV;
        void main(){
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vN; varying vec3 vV; uniform float uAlert; uniform float uPulse;
        void main(){
          float f = abs(dot(normalize(vN), normalize(vV)));
          float rim = pow(1.0 - f, 4.6);
          vec3 c = mix(vec3(0.35, 0.92, 1.0), vec3(1.0, 0.68, 0.18), uAlert);
          gl_FragColor = vec4(c, rim * (0.22 + uPulse * 0.26));
        }`,
    })
  );
  spin.add(shell);

  const ico = new THREE.LineSegments(
    new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(0.46, 1)),
    new THREE.LineBasicMaterial({ color: 0x7feaff, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  spin.add(ico);

  /* 홀로그램 위경도 격자 — 3D 구체의 부피와 회전을 눈에 보이게 */
  {
    const pts = [];
    const R = 1.014, seg = 72;
    for (let k = 0; k < 8; k++) {
      const lon = (k / 8) * Math.PI * 2;
      for (let i = 0; i < seg; i++) {
        const t0 = -Math.PI / 2 + (i / seg) * Math.PI;
        const t1 = -Math.PI / 2 + ((i + 1) / seg) * Math.PI;
        pts.push(
          new THREE.Vector3(Math.cos(t0) * Math.cos(lon) * R, Math.sin(t0) * R, Math.cos(t0) * Math.sin(lon) * R),
          new THREE.Vector3(Math.cos(t1) * Math.cos(lon) * R, Math.sin(t1) * R, Math.cos(t1) * Math.sin(lon) * R)
        );
      }
    }
    [-0.72, -0.38, 0, 0.38, 0.72].forEach((sn) => {
      const lat = Math.asin(sn);
      const rr = Math.cos(lat) * R, y = Math.sin(lat) * R;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a0) * rr, y, Math.sin(a0) * rr),
                 new THREE.Vector3(Math.cos(a1) * rr, y, Math.sin(a1) * rr));
      }
    });
    const grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat(0.06, 0x8fe9ff));
    spin.add(grid);
    var sphereGrid = grid;
  }

  /* 내부 신경망 에너지 필라멘트 — 가산 혼합으로 흐르는 빛줄기 (드로우콜 1) */
  const filMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPulse: { value: 0 }, uAlert: { value: 0 } },
    vertexShader: /* glsl */`
      attribute float aT;
      attribute float aSeed;
      uniform float uTime;
      varying float vI;
      void main() {
        vI = pow(0.5 + 0.5 * sin(aT * 9.42 - uTime * 2.2 + aSeed * 6.2831), 3.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uAlert, uPulse;
      varying float vI;
      void main() {
        vec3 c = mix(vec3(0.72, 0.97, 1.0), vec3(1.0, 0.72, 0.26), uAlert);
        gl_FragColor = vec4(c, 0.05 + vI * (0.5 + uPulse * 0.35));
      }
    `,
  });
  {
    const pos = [], tv = [], sv = [];
    const N = small ? 7 : 11, seg = 40;
    for (let k = 0; k < N; k++) {
      const a0 = Math.random() * Math.PI * 2;
      const span = (0.55 + Math.random() * 0.7) * Math.PI;
      const ph = Math.random() * Math.PI;
      const seed = Math.random();
      const lift = 0.42 + Math.random() * 0.24;
      let prev = null;
      for (let i = 0; i <= seg; i++) {
        const u = i / seg;
        const ang = a0 + span * u;
        const lat = Math.sin(u * Math.PI * 2 + ph) * lift;
        const r = (0.62 + 0.34 * Math.sin(u * Math.PI)) * (1 + 0.06 * Math.sin(u * 17 + k));
        const v = new THREE.Vector3(
          Math.cos(ang) * Math.cos(lat) * r,
          Math.sin(lat) * r,
          Math.sin(ang) * Math.cos(lat) * r
        );
        if (prev) {
          pos.push(prev.x, prev.y, prev.z, v.x, v.y, v.z);
          tv.push((i - 1) / seg, i / seg);
          sv.push(seed, seed);
        }
        prev = v;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(tv, 1));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(sv, 1));
    const filLines = new THREE.LineSegments(g, filMat);
    spin.add(filLines);
    var filObject = filLines;
  }

  const innerGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture([
      [0, 'rgba(255,255,255,.62)'], [0.18, 'rgba(170,245,255,.38)'],
      [0.45, 'rgba(60,190,255,.14)'], [1, 'rgba(0,120,255,0)'],
    ]),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8,
  }));
  innerGlow.scale.setScalar(1.55);
  spin.add(innerGlow);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture([
      [0, 'rgba(200,250,255,.55)'], [0.22, 'rgba(90,230,255,.34)'],
      [0.5, 'rgba(20,160,255,.12)'], [1, 'rgba(0,120,255,0)'],
    ]),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9,
  }));
  halo.scale.setScalar(1.75);
  spin.add(halo);

  /* 아크 리액터 플라즈마 코어 — 고휘도 중심 + 십자 플레어 (레퍼런스의 시선 집중점) */
  const reactor = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture([
      [0, 'rgba(255,255,255,1)'], [0.10, 'rgba(224,251,255,.95)'],
      [0.30, 'rgba(0,229,255,.38)'], [0.62, 'rgba(0,150,255,.10)'], [1, 'rgba(0,120,255,0)'],
    ]),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95,
  }));
  reactor.scale.setScalar(0.34);
  spin.add(reactor);

  const flare = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flareTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8,
  }));
  flare.scale.set(0.58, 0.58, 1);
  spin.add(flare);

  /* ---------------- 기저 플랫폼 ---------------- */
  const baseGroup = new THREE.Group();
  baseGroup.position.y = -1.06;
  scene.add(baseGroup);
  {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.14, 64),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uAlert: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec2 vUv; uniform float uAlert;
          void main(){
            vec2 p = vUv - 0.5; float r = length(p) * 2.0;
            float ring = smoothstep(0.02, 0.0, abs(r - 0.78)) * 0.8;
            float glow = pow(1.0 - clamp(r, 0.0, 1.0), 3.2) * 0.30;
            float a = (glow + ring) * (1.0 - smoothstep(0.9, 1.0, r));
            vec3 c = mix(vec3(0.10,0.75,1.0), vec3(1.0,0.62,0.12), uAlert);
            gl_FragColor = vec4(c, a * 0.55);
          }`,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -0.02;
    baseGroup.add(disc);

    const bs = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialTexture([[0, 'rgba(190,248,255,.5)'], [0.5, 'rgba(0,180,255,.12)'], [1, 'rgba(0,120,255,0)']]),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7,
    }));
    bs.scale.set(3.3, 1.05, 1);
    baseGroup.add(bs);
    var floorGlow = bs;

    [0.80, 1.02, 1.20].forEach((r, i) => {
      const g = dashedRingGeo(r, i === 0 ? 0.06 : 0.14, i === 0 ? 0.04 : 0.1);
      const l = new THREE.LineSegments(g, lineMat(0.34 - i * 0.06));
      l.rotation.x = -Math.PI / 2;
      baseGroup.add(l);
    });

    /* v1.1.6: 동심원 광원 링 — 레퍼런스의 하단 홀로그램 투영 페데스탈 */
    var floorRings = [];
    [[0.34, 0.55, 0.03, 0.02], [0.52, 0.42, 0.09, 0.05], [0.68, 0.30, 0.02, 0.03],
     [0.90, 0.24, 0.15, 0.07], [1.10, 0.17, 0.05, 0.05]].forEach((cfg, i) => {
      const holder = new THREE.Group();
      holder.rotation.x = -Math.PI / 2;
      holder.position.y = 0.004 + i * 0.003;
      const l = new THREE.LineSegments(dashedRingGeo(cfg[0], cfg[2], cfg[3]),
        lineMat(cfg[1], i % 2 ? 0x73e6ff : 0xe2fbff));
      holder.add(l);
      baseGroup.add(holder);
      floorRings.push({ l, base: cfg[1], dir: i % 2 ? -1 : 1, spd: 0.05 + i * 0.016 });
    });

    // 방사형 스포크
    const sp = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      sp.push(new THREE.Vector3(Math.cos(a) * 0.80, 0, Math.sin(a) * 0.80),
        new THREE.Vector3(Math.cos(a) * 1.20, 0, Math.sin(a) * 1.20));
    }
    const sg = new THREE.BufferGeometry().setFromPoints(sp);
    baseGroup.add(new THREE.LineSegments(sg, lineMat(0.12)));
  }

  /* 빛 기둥 */
  {
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.86, 1.24, 48, 1, true),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uAlert: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec2 vUv; uniform float uTime; uniform float uAlert;
          void main(){
            float up = 1.0 - vUv.y;
            float a = pow(up, 2.4) * 0.14;
            a *= 0.75 + 0.25 * sin(vUv.y * 22.0 - uTime * 1.6);
            vec3 c = mix(vec3(0.12,0.78,1.0), vec3(1.0,0.6,0.12), uAlert);
            gl_FragColor = vec4(c, a);
          }`,
      })
    );
    beam.position.y = -0.54;
    scene.add(beam);
    var beamMesh = beam;
  }

  /* 스캔 링 (위아래로 훑는 얇은 원) */
  const scanRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.006, 8, 96),
    new THREE.MeshBasicMaterial({ color: 0xa9f4ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  scanRing.rotation.x = -Math.PI / 2;
  spin.add(scanRing);

  /* ---------------- 발화 파동 링 풀 ---------------- */
  const waves = [];
  {
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0x66e6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1.0, 96), waveMat.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      ring.position.y = -1.04;
      scene.add(ring);
      waves.push({ mesh: ring, life: 0 });
    }
  }
  let waveIdx = 0;
  function emitWave(strength) {
    const w = waves[waveIdx % waves.length];
    waveIdx++;
    w.life = 1;
    w.mesh.visible = true;
    w.mesh.scale.setScalar(1);
    w.mesh.material.opacity = 0.55 * strength;
    w.mesh.position.y = -1.04;
  }

  /* ---------------- 별 ---------------- */
  {
    const n = small ? 260 : 520;
    const g = new THREE.BufferGeometry();
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().setFromSphericalCoords(
        6 + Math.random() * 8, Math.acos(2 * Math.random() - 1), Math.random() * Math.PI * 2
      );
      a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z;
    }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.022, map: dotTex, color: 0x9fe9ff, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    })));
  }

  /* ---------------- 상태 ---------------- */
  const st = {
    energy: 0, target: 0,        // 0..1 발화/입력 에너지
    alert: 0, alertTarget: 0,
    spinRate: 0.12, spinTarget: 0.12,
    pulse: 0,
  };
  const pointer = { down: false, x: 0, y: 0, rx: 0, ry: 0, vx: 0, vy: 0, targetRx: 0, targetRy: 0 };
  let camZ = 5.6, camTarget = 5.6;

  /* 드래그 회전 */
  canvas.addEventListener('pointerdown', (e) => {
    pointer.down = true;
    pointer.x = e.clientX; pointer.y = e.clientY;
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
  });
  window.addEventListener('pointermove', (e) => {
    if (!pointer.down) return;
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    pointer.x = e.clientX; pointer.y = e.clientY;
    pointer.targetRy += dx * 0.006;
    pointer.targetRx += dy * 0.004;
    pointer.targetRx = Math.max(-1.1, Math.min(1.1, pointer.targetRx));
    pointer.vx = dx * 0.0006; pointer.vy = dy * 0.0004;
  });
  window.addEventListener('pointerup', () => { pointer.down = false; });
  window.addEventListener('pointercancel', () => { pointer.down = false; });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    camTarget = Math.max(3.8, Math.min(8.4, camTarget + e.deltaY * 0.0020));
  }, { passive: false });

  /* 모바일 핀치 줌 */
  let pinchDist = 0;
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinchDist) {
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      camTarget = Math.max(3.8, Math.min(8.4, camTarget * (pinchDist / d)));
      pinchDist = d;
      e.preventDefault();
    }
  }, { passive: false });
  canvas.addEventListener('touchend', () => { pinchDist = 0; }, { passive: true });

  /* ---------------- 리사이즈 ---------------- */
  let w = 1, h = 1, fitZ = 5.6;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, rect.width); h = Math.max(1, rect.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 520 ? 50 : FOV;
    camera.updateProjectionMatrix();
    // 하단 도크와 겹치지 않게 화면 중심을 위로 — 좁은 화면(폰)은 도크가 차지하는 비율이 커서 더 올린다
    camera.projectionMatrix.elements[9] = w < 520 ? -0.06 : 0.17;
    const vFov = camera.fov * Math.PI / 180;
    const fitR = w < 520 ? 1.84 : 1.66;
    const dz = fitR / Math.tan(vFov / 2);
    const dhz = dz / Math.max(0.6, camera.aspect);
    const nextFit = Math.max(dz, dhz) * 1.04;
    if (Math.abs(nextFit - fitZ) > 0.02 && Math.abs(camTarget - fitZ) < 0.3) {
      // 창 크기가 바뀌면 기본 구도로 다시 맞춘다(사용자가 줌한 상태면 유지)
      camTarget = nextFit; camZ = nextFit;
    }
    fitZ = nextFit;
    const dh = renderer.domElement.height;
    pMat.uniforms.uScale.value = dh * 0.0046;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  /* ---------------- 루프 ---------------- */
  const clock = new THREE.Clock();
  let t = 0, raf = 0, lastPulseAt = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;

    // 상태 스무딩
    st.energy += (st.target - st.energy) * Math.min(1, dt * 6);
    st.alert += (st.alertTarget - st.alert) * Math.min(1, dt * 3);
    st.spinRate += (st.spinTarget - st.spinRate) * Math.min(1, dt * 2.5);

    // 회전
    spin.rotation.y += st.spinRate * dt;
    ringGroup.rotation.y -= st.spinRate * 0.42 * dt;
    ringGroup.rotation.z = Math.sin(t * 0.12) * 0.05;

    // 드래그 관성
    pointer.targetRy += pointer.vx;
    pointer.targetRx += pointer.vy;
    pointer.vx *= 0.94; pointer.vy *= 0.94;
    pointer.ry += (pointer.targetRy - pointer.ry) * Math.min(1, dt * 8);
    pointer.rx += (pointer.targetRx - pointer.rx) * Math.min(1, dt * 8);
    pivot.rotation.y = pointer.ry;
    pivot.rotation.x = pointer.rx;

    camZ += (camTarget - camZ) * Math.min(1, dt * 5);
    camera.position.z = camZ;
    camera.lookAt(0, 0, 0);

    // 펄스
    const jitter = Math.sin(t * 1.7) * 0.04 + Math.sin(t * 3.3) * 0.02;
    const targetPulse = 0.06 + st.energy * 0.9 + (st.alert > 0.5 ? 0.18 : 0) + jitter;
    st.pulse += (targetPulse - st.pulse) * Math.min(1, dt * 7);

    // 유니폼
    pMat.uniforms.uTime.value = t;
    pMat.uniforms.uPulse.value = st.pulse;
    pMat.uniforms.uAlert.value = st.alert;
    coreMat.uniforms.uTime.value = t;
    coreMat.uniforms.uPulse.value = st.pulse;
    coreMat.uniforms.uAlert.value = st.alert;
    beamMesh.material.uniforms.uTime.value = t;
    beamMesh.material.uniforms.uAlert.value = st.alert;
    baseGroup.children[0].material.uniforms.uAlert.value = st.alert;
    halo.material.opacity = 0.09 + st.pulse * 0.18;
    innerGlow.material.opacity = 0.24 + st.pulse * 0.24;
    innerGlow.scale.setScalar(0.78 + st.pulse * 0.26);
    halo.scale.setScalar(1.06 + st.pulse * 0.28);
    coreMesh.scale.setScalar(1 + st.pulse * 0.14);

    ico.rotation.y += dt * (0.3 + st.spinRate);
    ico.rotation.x += dt * 0.12;
    ico.material.opacity = 0.09 + st.pulse * 0.22;
    shell.material.uniforms.uAlert.value = st.alert;
    shell.material.uniforms.uPulse.value = st.pulse;

    // v1.1.6: 자이로 링 · 내부 필라멘트 · 플라즈마 코어 · 바닥 투영 링
    gyroRings.forEach((r) => { r.inner.rotation.y += r.speed * dt; });
    filMat.uniforms.uTime.value = t;
    filMat.uniforms.uPulse.value = st.pulse;
    filMat.uniforms.uAlert.value = st.alert;
    reactor.material.opacity = 0.8 + st.pulse * 0.2;
    reactor.scale.setScalar(0.3 + st.pulse * 0.14);
    flare.material.opacity = 0.55 + st.pulse * 0.35;
    flare.material.rotation += dt * 0.06;
    flare.scale.setScalar(0.52 + st.pulse * 0.2);
    if (sphereGrid) sphereGrid.material.opacity = 0.05 + st.pulse * 0.06;
    floorRings.forEach((f, i) => {
      f.l.rotation.y += f.dir * f.spd * dt;
      f.l.material.opacity = f.base * (0.55 + 0.45 * Math.sin(t * (0.5 + i * 0.12) + i));
    });
    if (floorGlow) floorGlow.material.opacity = 0.55 + st.pulse * 0.3;

    // 스캔 링
    const sy = Math.sin(t * (0.55 + st.spinRate * 0.8)) * 0.92;
    scanRing.position.y = sy;
    scanRing.material.opacity = 0.10 + 0.26 * (1 - Math.abs(sy) / 1.1);
    scanRing.rotation.z += dt * 0.2;
    scanRing.scale.setScalar(1 + 0.06 * Math.sin(t * 1.3));

    // 궤도 노드
    orbNodes.forEach((n, i) => {
      const a = t * (0.35 + st.spinRate * 1.4) * (i % 2 ? -1 : 1) + n.phase;
      n.sprite.position.set(Math.cos(a) * n.r, 0, Math.sin(a) * n.r);
      n.sprite.material.opacity = 0.55 + 0.45 * Math.sin(t * 2 + i);
    });

    // 발화 파동
    if (st.energy > 0.45 && t - lastPulseAt > 0.42) {
      lastPulseAt = t;
      emitWave(0.6);
    }
    waves.forEach((wv) => {
      if (wv.life <= 0) return;
      wv.life -= dt * 0.75;
      const s = 1 + (1 - wv.life) * 1.5;
      wv.mesh.scale.setScalar(s);
      wv.mesh.material.opacity = Math.max(0, wv.life) * 0.42;
      wv.mesh.material.color.setRGB(
        0.38 + st.alert * 0.62, 0.88 - st.alert * 0.2, 1.0 - st.alert * 0.8
      );
      if (wv.life <= 0) wv.mesh.visible = false;
    });

    renderer.render(scene, camera);
  }
  frame();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else { clock.getDelta(); frame(); }
  });

  return {
    setEnergy(v) { st.target = Math.max(0, Math.min(1, v)); },
    setAlert(v) { st.alertTarget = Math.max(0, Math.min(1, v)); },
    setSpin(v) { st.spinTarget = v; },
    pulse(strength) { emitWave(strength || 1); st.target = Math.min(1, st.target + 0.35); },
    burst() { emitWave(1); },
    setOpacity(v) { pMat.uniforms.uOpacity.value = v; },
    info() {
      const r = renderer.info.render;
      return { calls: r.calls, triangles: r.triangles, points: r.points, lines: r.lines };
    },
    resize,
    /* 검증용 — 레이어를 하나씩 꺼 보며 화면 기여도를 확인한다 */
    debug(flags) {
      const f = flags || {};
      const set = (k, o) => { if (f[k] != null && o) o.visible = !!f[k]; };
      set('points', points); set('cloud', innerCloud); set('shell', shell); set('ico', ico);
      set('halo', halo); set('innerGlow', innerGlow); set('reactor', reactor); set('flare', flare);
      set('gyro', gyro); set('grid', sphereGrid); set('fil', filObject);
      set('rings', ringGroup); set('base', baseGroup); set('beam', beamMesh); set('scan', scanRing);
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
    },
  };
}
