/* ============================================================
   J.A.R.V.I.S. — 중앙 3D 홀로그램 코어  v1.1.7
   레퍼런스(유체 파동 구체 + 나침반 다이얼 + 앰버 세그먼트 + 투영 페데스탈)
   · 도메인 워프 FBM 유체 껍질(실크 리본) + 파동 입자 구름 + 표면 광점
   · 아나모픽 수평 렌즈 플레어 아크 코어
   · 각도 눈금(015…345) 나침반 다이얼 2겹 + 앰버 4칸 인디케이터 블록
   · 기울어진 궤도 고리 + 혜성 노드, 상단 방위각 눈금자
   · 바닥 홀로그램 풀 + 수직 투영 빔
   ============================================================ */
import * as THREE from './three.module.js';

const FOV = 42;
const TAU = Math.PI * 2;

const BASE = {
  a: new THREE.Color('#f2feff'),
  b: new THREE.Color('#45d6ff'),
  c: new THREE.Color('#073566'),
};
const ALERT = {
  a: new THREE.Color('#fff4dd'),
  b: new THREE.Color('#ffab3a'),
  c: new THREE.Color('#6b2500'),
};

/* ---------------- 텍스처 헬퍼 ---------------- */
function radialTexture(stops, size = 128) {
  const s = size;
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

/* 아나모픽 수평 플레어 — 가운데가 눈부시고 좌우로 날카롭게 뻗는 시안 렌즈 플레어 */
function streakTexture() {
  const W = 1024, H = 128;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  // 좌우로 뻗는 몸통
  const lg = g.createLinearGradient(0, 0, W, 0);
  lg.addColorStop(0.00, 'rgba(255,120,70,0)');
  lg.addColorStop(0.06, 'rgba(255,150,110,0.16)');
  lg.addColorStop(0.18, 'rgba(140,225,255,0.32)');
  lg.addColorStop(0.34, 'rgba(190,246,255,0.60)');
  lg.addColorStop(0.47, 'rgba(255,255,255,0.96)');
  lg.addColorStop(0.53, 'rgba(255,255,255,0.96)');
  lg.addColorStop(0.66, 'rgba(190,246,255,0.60)');
  lg.addColorStop(0.82, 'rgba(140,225,255,0.32)');
  lg.addColorStop(0.94, 'rgba(255,150,110,0.16)');
  lg.addColorStop(1.00, 'rgba(255,120,70,0)');
  g.fillStyle = lg;
  g.fillRect(0, 0, W, H);
  // 세로 마스크 — 얇은 띠
  g.globalCompositeOperation = 'destination-in';
  const vg = g.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0.00, 'rgba(0,0,0,0)');
  vg.addColorStop(0.34, 'rgba(0,0,0,0.10)');
  vg.addColorStop(0.46, 'rgba(0,0,0,0.55)');
  vg.addColorStop(0.50, 'rgba(0,0,0,1)');
  vg.addColorStop(0.54, 'rgba(0,0,0,0.55)');
  vg.addColorStop(0.66, 'rgba(0,0,0,0.10)');
  vg.addColorStop(1.00, 'rgba(0,0,0,0)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* 앰버 세그먼트 바 — 레퍼런스의 주황 4칸 인디케이터 */
function barTexture() {
  const W = 64, H = 128;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 0, H);
  lg.addColorStop(0.00, 'rgba(255,190,110,0)');
  lg.addColorStop(0.16, 'rgba(255,158,66,0.80)');
  lg.addColorStop(0.50, 'rgba(255,238,208,1)');
  lg.addColorStop(0.84, 'rgba(255,158,66,0.80)');
  lg.addColorStop(1.00, 'rgba(255,190,110,0)');
  g.fillStyle = lg;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in';
  const hg = g.createLinearGradient(0, 0, W, 0);
  hg.addColorStop(0, 'rgba(0,0,0,0)');
  hg.addColorStop(0.28, 'rgba(0,0,0,1)');
  hg.addColorStop(0.72, 'rgba(0,0,0,1)');
  hg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hg;
  g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------------- 나침반 다이얼 텍스처 ---------------- */
function dialTexture(S, cfg) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const c = S / 2;
  const P = S / 2 - 1;
  const K = S / 1024;
  const rad = (deg) => (deg * Math.PI) / 180 - Math.PI / 2;

  function draw() {
    g.clearRect(0, 0, S, S);
    g.lineCap = 'butt';

    (cfg.dashes || []).forEach((d) => {
      const n = Math.round(360 / d.step);
      g.strokeStyle = `rgba(${d.color || '150,236,255'},${d.alpha})`;
      g.lineWidth = d.w * K;
      for (let i = 0; i < n; i++) {
        const a0 = i * d.step + (d.offset || 0);
        g.beginPath();
        g.arc(c, c, d.r * P, rad(a0), rad(a0 + Math.min(d.len, d.step - 0.5)));
        g.stroke();
      }
    });

    (cfg.arcs || []).forEach((a) => {
      g.strokeStyle = `rgba(${a.color || '150,236,255'},${a.alpha})`;
      g.lineWidth = a.w * K;
      g.beginPath();
      g.arc(c, c, a.r * P, rad(a.from ?? 0), rad(a.to ?? 360));
      g.stroke();
    });

    (cfg.ticks || []).forEach((tk) => {
      const n = Math.round(360 / tk.step);
      for (let i = 0; i < n; i++) {
        const deg = +(i * tk.step).toFixed(4);
        const major = tk.major ? Math.abs(deg % tk.major) < 1e-4 : false;
        const mid = tk.mid ? Math.abs(deg % tk.mid) < 1e-4 : false;
        const len = (major ? (tk.lenMajor ?? 0.05) : mid ? (tk.lenMid ?? 0.03) : tk.len) * P;
        const w = (major ? (tk.wMajor ?? 2.4) : mid ? (tk.wMid ?? 1.6) : (tk.w ?? 1)) * K;
        const alpha = major ? (tk.alphaMajor ?? 0.8) : mid ? (tk.alphaMid ?? 0.5) : tk.alpha;
        g.strokeStyle = `rgba(${tk.color || '172,240,255'},${alpha})`;
        g.lineWidth = w;
        const r0 = tk.r * P;
        const a = rad(deg);
        g.beginPath();
        g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
        g.lineTo(c + Math.cos(a) * (r0 - len), c + Math.sin(a) * (r0 - len));
        g.stroke();
      }
    });

    (cfg.labels || []).forEach((lb) => {
      const n = Math.round(360 / lb.step);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        const deg = i * lb.step;
        const a = rad(deg);
        const rr = lb.r * P;
        g.save();
        g.translate(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
        g.rotate(a + Math.PI / 2);
        g.font = `${lb.weight || 600} ${Math.round((lb.size || 24) * K)}px Orbitron, "Chakra Petch", ui-monospace, monospace`;
        g.fillStyle = `rgba(${lb.color || '198,246,255'},${lb.alpha ?? 0.9})`;
        g.fillText(String(deg % 360).padStart(3, '0'), 0, 0);
        g.restore();
      }
    });
  }

  draw();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return { tex, redraw() { draw(); tex.needsUpdate = true; } };
}

/* 상단 방위각 눈금자 (285 … 000 … 075 + ▼) */
function rulerTexture() {
  const W = 1792, H = 224;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const yBase = H * 0.68;
  const span = 150;                  // 285° ~ 075°
  const x0 = 40, x1 = W - 40;
  const px = (deg) => x0 + ((deg - 285 + 360) % 360) / span * (x1 - x0);

  g.strokeStyle = 'rgba(150,232,255,0.55)';
  g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(x0, yBase); g.lineTo(x1, yBase); g.stroke();

  for (let d = 285; d <= 285 + span; d += 1) {
    const x = px(d);
    const major = d % 15 === 0;
    const mid = d % 5 === 0;
    const len = major ? 22 : mid ? 13 : 6;
    g.strokeStyle = `rgba(170,238,255,${major ? 0.85 : mid ? 0.5 : 0.28})`;
    g.lineWidth = major ? 2.2 : 1.1;
    g.beginPath(); g.moveTo(x, yBase); g.lineTo(x, yBase - len); g.stroke();
  }

  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = '600 30px Orbitron, "Chakra Petch", ui-monospace, monospace';
  for (let d = 285; d <= 285 + span; d += 15) {
    const x = px(d);
    g.fillStyle = `rgba(200,248,255,${d % 45 === 0 ? 0.95 : 0.7})`;
    g.fillText(String(d % 360).padStart(3, '0'), x, yBase + 40);
  }

  /* 중앙 000 마커 */
  const cx = px(360);
  g.fillStyle = 'rgba(255,190,110,0.95)';
  g.beginPath();
  g.moveTo(cx, 12); g.lineTo(cx - 13, 36); g.lineTo(cx + 13, 36);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,190,110,0.35)';
  g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(cx, 36); g.lineTo(cx, yBase - 26); g.stroke();

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

/* ---------------- 지오메트리 헬퍼 ---------------- */
function arcGeo(radius, from, to, seg) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const a = from + (to - from) * (i / seg);
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function circleGeo(radius, seg) {
  const pts = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function dashedRingGeo(radius, dash, gap, total = TAU, phase = 0) {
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
  return new THREE.BufferGeometry().setFromPoints(pts);
}

/* ---------------- 공용 GLSL: 밸류 노이즈 ---------------- */
const NOISE_GLSL = /* glsl */`
  float hash13(vec3 p3){
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float vnoise(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i);
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }
  float fbm(vec3 p){
    float a = 0.5, s = 0.0;
    s += a * vnoise(p); p *= 2.07; a *= 0.5;
    s += a * vnoise(p); p *= 1.95; a *= 0.5;
  #ifndef LOW
    s += a * vnoise(p); p *= 2.13; a *= 0.5;
  #endif
    return s;
  }
`;

export function createCore(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: true, powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0.1, 5.9);

  const root = new THREE.Group();
  const pivot = new THREE.Group();       // 사용자 드래그 회전 (구체)
  const spin = new THREE.Group();        // 자동 회전
  const hud = new THREE.Group();         // 다이얼 (드래그에 22%만 따라온다)
  const orbits = new THREE.Group();      // 바깥 궤도
  root.add(pivot, hud, orbits);
  pivot.add(spin);
  scene.add(root);

  const small = window.innerWidth < 860;
  const LOW = small;

  const dotTex = radialTexture([
    [0, 'rgba(255,255,255,1)'],
    [0.26, 'rgba(224,250,255,.94)'],
    [0.58, 'rgba(120,225,255,.30)'],
    [1, 'rgba(60,180,255,0)'],
  ]);

  /* ============================================================
     1. 유체 파동 구체
     ============================================================ */
  const fluidUniforms = (seed, opacity) => ({
    uTime: { value: 0 }, uPulse: { value: 0 }, uAlert: { value: 0 },
    uOpacity: { value: opacity }, uSeed: { value: seed },
    uA: { value: BASE.a.clone() }, uB: { value: BASE.b.clone() }, uC: { value: BASE.c.clone() },
    uAA: { value: ALERT.a.clone() }, uAB: { value: ALERT.b.clone() }, uAC: { value: ALERT.c.clone() },
  });

  function fluidMaterial(seed, opacity, low) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      defines: low ? { LOW: '' } : {},
      uniforms: fluidUniforms(seed, opacity),
      vertexShader: /* glsl */`
        varying vec3 vPos;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vPos = position;
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime, uPulse, uAlert, uOpacity, uSeed;
        uniform vec3 uA, uB, uC, uAA, uAB, uAC;
        varying vec3 vPos; varying vec3 vN; varying vec3 vV;
        ${NOISE_GLSL}
        void main() {
          vec3 p = normalize(vPos);
          float t = uTime;
          float lon = atan(p.z, p.x);
          float lat = asin(clamp(p.y, -1.0, 1.0));

          /* 굴러가는 난류 — 나선 리본의 진행을 흔든다 */
          vec3 s1 = vec3(p.x * 1.35, p.y * 0.55, p.z * 1.35);
          vec3 flow = vec3(0.0, t * 0.050, t * 0.020) + vec3(uSeed * 6.0);
          float turb = fbm(s1 * 1.6 + flow);
          float turb2 = fbm(s1 * 3.6 - flow * 0.7);

          /* 구체를 감아 도는 나선 리본 3겹 — 끝없이 이어지는 실크 */
          float ph1 = lon * 2.0 + lat * 3.4 + turb * 7.5 - t * 0.22;
          float ph2 = lon * -3.2 + lat * 1.7 + turb2 * 6.0 + t * 0.16;
          float ph3 = lon * 5.4 + lat * -2.4 + turb * 4.2 + t * 0.11;

          float s1w = 1.0 - abs(sin(ph1));
          float s2w = 1.0 - abs(sin(ph2));
          float r1 = pow(s1w, 9.0);
          float r2 = pow(s2w, 13.0) * 0.80;
          float r3 = pow(1.0 - abs(sin(ph3)), 20.0) * 0.55;
          float ribbon = max(r1, max(r2, r3));
          /* 리본을 감싸는 부드러운 빛무리 */
          float glowB = pow(s1w, 3.0) * 0.055 + pow(s2w, 3.4) * 0.040;

          /* 넓은 천의 주름 — 밝게 부푼 사와 깊게 진 골 */
          float sheet = smoothstep(0.34, 0.78, turb * 0.62 + turb2 * 0.52);
          float hollow = smoothstep(0.62, 0.30, turb * 0.7 + turb2 * 0.5);

          vec3 col = mix(uC * 2.4, uB, sheet * 0.95);
          col = mix(col, uA, clamp(ribbon * 0.92, 0.0, 1.0));

          float lit = max(0.0, dot(normalize(vN), normalize(vec3(-0.42, 0.48, 0.77))));
          float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.2);
          col += uB * (lit * lit * 0.30 + fres * 0.30);
          col += uA * pow(lit, 8.0) * 0.30;

          vec3 aCol = mix(uAC * 2.4, uAB, sheet * 0.95);
          aCol = mix(aCol, uAA, clamp(ribbon * 0.92, 0.0, 1.0));
          aCol += uAB * (lit * lit * 0.30 + fres * 0.30);
          aCol += uAA * pow(lit, 8.0) * 0.30;
          col = mix(col, aCol, uAlert);

          float shade = 0.42 + 0.72 * max(0.0, dot(p, normalize(vec3(-0.42, 0.48, 0.77))));
          float a = 0.012 + sheet * 0.115 + ribbon * 0.66 + glowB * 1.35 + fres * 0.085 + lit * 0.055;
          a *= (1.0 - 0.42 * hollow) * shade;
          a *= 1.0 + uPulse * 0.30;
          gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uOpacity);
        }
      `,
    });
  }

  const shellOuter = new THREE.Mesh(new THREE.SphereGeometry(1.0, LOW ? 64 : 96, LOW ? 48 : 64), fluidMaterial(0.0, 1.0, LOW));
  const shellInner = new THREE.Mesh(new THREE.SphereGeometry(0.955, LOW ? 48 : 72, LOW ? 36 : 48), fluidMaterial(0.37, 0.34, true));
  const shellCore = LOW ? null : new THREE.Mesh(new THREE.SphereGeometry(0.82, 56, 40), fluidMaterial(0.71, 0.24, true));
  shellOuter.renderOrder = 12;
  shellInner.renderOrder = 11;
  if (shellCore) shellCore.renderOrder = 10;
  spin.add(shellInner, shellOuter);
  if (shellCore) spin.add(shellCore);
  const fluidMats = [shellOuter, shellInner, shellCore].filter(Boolean).map((m) => m.material);

  /* --- 파동 입자 구름 --- */
  const P_COUNT = small ? 5200 : 11000;
  const pPos = new Float32Array(P_COUNT * 3);
  const pSize = new Float32Array(P_COUNT);
  const pSeed = new Float32Array(P_COUNT);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < P_COUNT; i++) {
    const y = 1 - (i / (P_COUNT - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i;
    const warp = 1.008 + 0.018 * Math.sin(th * 4.0 + 1.2) * Math.cos(y * 5.0);
    pPos[i * 3] = Math.cos(th) * r * warp;
    pPos[i * 3 + 1] = y * warp;
    pPos[i * 3 + 2] = Math.sin(th) * r * warp;
    pSize[i] = i % 37 === 0 ? 2.6 + Math.random() * 1.4 : 0.85 + Math.random() * 1.1;
    pSeed[i] = Math.random();
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));

  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uAlert: { value: 0 },
      uScale: { value: 600 }, uTex: { value: dotTex }, uOpacity: { value: 1 },
      uA: { value: BASE.a.clone() }, uB: { value: BASE.b.clone() },
      uAA: { value: ALERT.a.clone() }, uAB: { value: ALERT.b.clone() },
    },
    vertexShader: /* glsl */`
      attribute float aSize;
      attribute float aSeed;
      uniform float uTime, uPulse, uScale, uOpacity, uAlert;
      uniform vec3 uA, uB, uAA, uAB;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        /* 다층 사인 변위 — 표면이 물결처럼 일렁인다 */
        float w =
          sin(uTime * 0.76 + p.y * 3.4 + p.x * 2.2 + aSeed * 6.2831) * 0.55 +
          sin(uTime * 0.47 + p.z * 4.1 - p.x * 2.9 + aSeed * 3.1) * 0.45;
        p *= 1.0 + w * 0.028 + uPulse * 0.035;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        vec3 base = mix(uA, uB, 0.35 + 0.5 * aSeed);
        vColor = mix(base, mix(uAA, uAB, aSeed), uAlert);
        gl_PointSize = clamp(aSize * (uScale / -mv.z) * (1.0 + uPulse * 0.6), 0.7, 7.0);
        vec3 nrm = normalize(mat3(modelMatrix) * position);
        float facing = dot(nrm, normalize(cameraPosition - wp.xyz));
        float rim = pow(1.0 - abs(facing), 2.0);
        vAlpha = (0.035 + 0.40 * rim + 0.08 * smoothstep(-0.3, 0.6, facing))
               * (0.65 + 0.35 * sin(uTime * 1.4 + aSeed * 9.0)) * uOpacity;
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        if (t.a < 0.03) discard;
        gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
      }
    `,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.renderOrder = 14;
  spin.add(points);

  /* --- 실크 파동 스트랜드 (얇게 흐르는 띠) --- */
  const strandUniforms = {
    uTime: { value: 0 }, uPulse: { value: 0 }, uAlert: { value: 0 }, uOpacity: { value: 1 },
  };
  const strandMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: strandUniforms,
    vertexShader: /* glsl */`
      attribute float aU;
      attribute float aSeed;
      uniform float uTime, uPulse;
      varying float vU;
      varying float vSeed;
      varying float vI;
      varying vec3 vP;
      void main() {
        vec3 p = position;
        float wave = sin(uTime * 0.9 + aU * 7.0 + aSeed * 6.2831) * 0.012;
        p *= 1.0 + wave + uPulse * 0.02;
        vP = p;
        vU = aU;
        vSeed = aSeed;
        /* 스트랜드를 따라 흐르는 빛의 물결 */
        vI = pow(0.5 + 0.5 * sin(aU * 13.0 - uTime * 1.35 + aSeed * 6.2831), 2.6);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uAlert, uPulse, uOpacity;
      varying float vU;
      varying float vSeed;
      varying float vI;
      varying vec3 vP;
      void main() {
        vec3 c = mix(vec3(0.62, 0.94, 1.0), vec3(1.0, 0.72, 0.30), uAlert);
        /* 양 끝은 부드럽게 사라진다 */
        float ends = smoothstep(0.0, 0.16, vU) * smoothstep(1.0, 0.84, vU);
        float a = (0.014 + vI * 0.135) * ends * (1.0 + uPulse * 0.4);
        gl_FragColor = vec4(c, a * (0.5 + 0.5 * vSeed) * uOpacity);
      }
    `,
  });
  {
    const N = small ? 58 : 104;
    const M = small ? 64 : 96;
    const pos = [], us = [], seeds = [];
    for (let k = 0; k < N; k++) {
      const v0 = -1 + (2 * (k + 0.5)) / N;
      const lat0 = Math.asin(Math.max(-1, Math.min(1, v0)));
      const ph = k * 1.37;
      let prev = null;
      for (let i = 0; i <= M; i++) {
        const u = i / M;
        const lon = u * TAU + k * 0.21;
        const lat = lat0
          + 0.13 * Math.sin(lon * 3.0 + ph)
          + 0.07 * Math.sin(lon * 5.7 - ph * 1.7);
        const r = 1.004 + 0.008 * Math.sin(lon * 6.0 + ph);
        const v = new THREE.Vector3(
          Math.cos(lat) * Math.cos(lon) * r,
          Math.sin(lat) * r,
          Math.cos(lat) * Math.sin(lon) * r
        );
        if (prev) {
          pos.push(prev.x, prev.y, prev.z, v.x, v.y, v.z);
          us.push((i - 1) / M, i / M);
          seeds.push(Math.random(), Math.random());
        }
        prev = v;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(us, 1));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
    const strands = new THREE.LineSegments(g, strandMat);
    strands.renderOrder = 13;
    spin.add(strands);
    var strandObject = strands;
  }

  /* --- 표면 광점(star nodes) --- */
  const STARS = small ? 34 : 58;
  const sPos = new Float32Array(STARS * 3);
  const sSize = new Float32Array(STARS);
  const sSeed = new Float32Array(STARS);
  for (let i = 0; i < STARS; i++) {
    const th = Math.random() * TAU;
    const y = Math.random() * 2 - 1;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    sPos[i * 3] = Math.cos(th) * r * 1.005;
    sPos[i * 3 + 1] = y * 1.005;
    sPos[i * 3 + 2] = Math.sin(th) * r * 1.005;
    sSize[i] = 5.0 + Math.random() * 7.0;
    sSeed[i] = Math.random();
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  sGeo.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uAlert: { value: 0 },
      uScale: { value: 600 }, uTex: { value: dotTex },
      uA: { value: BASE.a.clone() }, uB: { value: BASE.b.clone() },
      uAA: { value: ALERT.a.clone() }, uAB: { value: ALERT.b.clone() },
    },
    vertexShader: /* glsl */`
      attribute float aSize;
      attribute float aSeed;
      uniform float uTime, uPulse, uScale, uAlert;
      uniform vec3 uA, uB, uAA, uAB;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        float tw = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * (1.1 + aSeed * 2.4) + aSeed * 20.0), 1.6);
        gl_PointSize = clamp(aSize * (uScale / -mv.z) * (0.7 + tw * 0.6) * (1.0 + uPulse * 0.5), 1.0, 12.0);
        vColor = mix(mix(uA, uB, aSeed * 0.5), mix(uAA, uAB, aSeed * 0.6), uAlert);
        vec3 nrm = normalize(mat3(modelMatrix) * position);
        float facing = dot(nrm, normalize(cameraPosition - wp.xyz));
        vAlpha = tw * (0.35 + 0.65 * smoothstep(-0.45, 0.75, facing));
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        if (t.a < 0.03) discard;
        gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
      }
    `,
  });
  const starNodes = new THREE.Points(sGeo, starMat);
  starNodes.renderOrder = 15;
  spin.add(starNodes);

  /* ============================================================
     2. 중앙 아크 코어 + 아나모픽 플레어
     ============================================================ */
  const glowTex = radialTexture([
    [0, 'rgba(200,250,255,.55)'], [0.22, 'rgba(90,230,255,.30)'],
    [0.5, 'rgba(20,160,255,.10)'], [1, 'rgba(0,120,255,0)'],
  ]);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    depthTest: false, opacity: 0.85,
  }));
  halo.scale.setScalar(1.85);
  halo.renderOrder = 16;

  /* 구체 바깥으로 번지는 옅은 시안 헤이즈 */
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture([
      [0, 'rgba(90,220,255,.20)'], [0.45, 'rgba(30,150,240,.10)'], [1, 'rgba(0,80,200,0)'],
    ]),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0.9,
  }));
  aura.scale.setScalar(3.4);
  aura.renderOrder = 9;
  scene.add(aura);

  const reactor = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture([
      [0, 'rgba(255,255,255,1)'], [0.09, 'rgba(226,252,255,.96)'],
      [0.26, 'rgba(0,229,255,.42)'], [0.58, 'rgba(0,150,255,.10)'], [1, 'rgba(0,120,255,0)'],
    ]),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0.95,
  }));
  reactor.scale.setScalar(0.30);
  reactor.renderOrder = 21;

  const streakTex = streakTexture();
  const flareWide = new THREE.Sprite(new THREE.SpriteMaterial({
    map: streakTex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, opacity: 0.55,
  }));
  flareWide.scale.set(4.1, 0.30, 1);
  flareWide.renderOrder = 20;

  const flareCore = new THREE.Sprite(new THREE.SpriteMaterial({
    map: streakTex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, opacity: 0.95,
  }));
  flareCore.scale.set(2.1, 0.115, 1);
  flareCore.renderOrder = 22;
  const spike = new THREE.Sprite(new THREE.SpriteMaterial({
    map: streakTex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, opacity: 0.5, rotation: Math.PI / 2,
  }));
  spike.scale.set(0.62, 0.07, 1);
  spike.renderOrder = 20;

  spin.add(halo, reactor, flareWide, flareCore, spike);

  /* ============================================================
     3. 나침반 다이얼 + 앰버 세그먼트
     ============================================================ */
  const cyan = (a) => a;
  const dialA = dialTexture(small ? 1024 : 2048, {
    dashes: [
      { r: 0.995, w: 3.0, alpha: 0.62, step: 3.0, len: 2.1 },
      { r: 0.905, w: 1.4, alpha: 0.26, step: 6.0, len: 3.4 },
    ],
    arcs: [{ r: 0.962, w: 0.9, alpha: 0.26 }],
    ticks: [
      { r: 0.985, step: 1.5, len: 0.020, lenMid: 0.034, lenMajor: 0.058,
        mid: 7.5, major: 45, alpha: 0.22, alphaMid: 0.44, alphaMajor: 0.85 },
      { r: 0.938, step: 1.0, len: 0.013, lenMid: 0.020, lenMajor: 0.030,
        mid: 5, major: 15, alpha: 0.10, alphaMid: 0.18, alphaMajor: 0.34 },
    ],
    labels: [{ r: 0.838, step: 15, size: 40, alpha: 0.90, weight: 500 }],
  });

  /* 베젤 링 — 눈금만 (글자 없음) */
  const dialB = dialTexture(small ? 1024 : 2048, {
    dashes: [{ r: 1.0, w: 2.0, alpha: 0.34, step: 9.0, len: 5.4 }],
    arcs: [{ r: 0.90, w: 0.8, alpha: 0.20 }],
    ticks: [
      { r: 0.94, step: 2.5, len: 0.018, lenMid: 0.030, lenMajor: 0.048,
        mid: 15, major: 45, alpha: 0.16, alphaMid: 0.30, alphaMajor: 0.56 },
      { r: 0.86, step: 5, len: 0.014, w: 1.0, alpha: 0.14 },
    ],
  });

  /* 구체 가장자리를 감싸는 미세 베젤 — 글자 없이 눈금만 */
  const dialC = dialTexture(small ? 1024 : 2048, {
    ticks: [{ r: 0.96, step: 3, len: 0.018, lenMid: 0.030, lenMajor: 0.046,
      mid: 15, major: 90, alpha: 0.20, alphaMid: 0.34, alphaMajor: 0.60 }],
    dashes: [{ r: 1.0, w: 1.4, alpha: 0.22, step: 12.0, len: 7.0 }],
  });

  function dialMesh(tex, R, opacity) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(R * 2, R * 2),
      new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, color: 0xbdf4ff,
      })
    );
    m.renderOrder = 30;
    return m;
  }

  const dialAMesh = dialMesh(dialA.tex, 1.58, 0.95);
  const dialBMesh = dialMesh(dialB.tex, 1.35, 0.60);
  const dialCMesh = dialMesh(dialC.tex, 1.13, 0.46);
  dialAMesh.rotation.set(0.10, 0.06, 0);
  dialBMesh.rotation.set(-0.17, -0.13, 0);
  dialCMesh.rotation.set(0.07, 0.04, 0);
  hud.add(dialAMesh, dialBMesh, dialCMesh);

  /* 얇은 라인 링 (다이얼 사이사이) */
  const lineMat = (opacity, color) => new THREE.LineBasicMaterial({
    color: color || 0x63e2ff, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  });
  const hudRings = [];
  function addHudRing(radius, opts) {
    const o = opts || {};
    const holder = new THREE.Group();
    const line = new THREE.LineSegments(
      dashedRingGeo(radius, o.dash ?? 0.05, o.gap ?? 0.05, TAU, o.phase ?? 0),
      lineMat(o.opacity ?? 0.4, o.color)
    );
    holder.add(line);
    holder.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    holder.renderOrder = 29;
    hud.add(holder);
    hudRings.push({ holder, line, speed: o.speed ?? 0.06, base: o.opacity ?? 0.4 });
    return holder;
  }
  addHudRing(1.72, { dash: 0.02, gap: 0.012, opacity: 0.24, rx: 0.14, speed: -0.05 });
  addHudRing(1.50, { dash: 0.12, gap: 0.05, opacity: 0.34, rx: -0.09, speed: 0.08 });
  addHudRing(1.18, { dash: 0.06, gap: 0.035, opacity: 0.28, rx: 0.2, ry: 0.1, speed: -0.1 });
  addHudRing(1.16, { dash: 0.30, gap: 0.16, opacity: 0.22, rx: -0.08, speed: 0.12 });

  /* 앰버 인디케이터 블록 (4칸 × 6군데) */
  const barTex = barTexture();
  const amberMat = new THREE.MeshBasicMaterial({
    map: barTex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: false, side: THREE.DoubleSide, color: 0xffb066,
  });
  const amberBlocks = [];
  function buildAmber() {
    const pos = [], uv = [], idx = [];
    const place = (deg, r, count, w, h, gap) => {
      const a = (deg * Math.PI) / 180 - Math.PI / 2;
      const cx = Math.cos(a), cy = Math.sin(a);
      const tx = -cy, ty = cx;
      for (let j = 0; j < count; j++) {
        const off = (j - (count - 1) / 2) * (w + gap);
        const bx = cx * r + tx * off;
        const by = cy * r + ty * off;
        const base = pos.length / 3;
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        corners.forEach(([su, sv]) => {
          pos.push(bx + tx * (su * w) / 2 + cx * (sv * h) / 2,
                   by + ty * (su * w) / 2 + cy * (sv * h) / 2, 0);
          uv.push((su + 1) / 2, (sv + 1) / 2);
        });
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };
    /* 레퍼런스처럼 여러 각도에 흩어 놓는다 */
    [[16, 1.43], [74, 1.25], [128, 1.49], [196, 1.30], [258, 1.46], [310, 1.26]]
      .forEach(([deg, r]) => place(deg, r, 4, 0.027, 0.078, 0.009));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, amberMat);
    mesh.renderOrder = 31;
    hud.add(mesh);
    amberBlocks.push(mesh);
    return mesh;
  }
  const amberMesh = buildAmber();

  /* ============================================================
     4. 궤도 고리 + 혜성 노드
     ============================================================ */
  const orbitDefs = [
    { r: 1.90, rx: 0.28, ry: 0.42, rz: 1.02, opacity: 0.34 },
    { r: 2.02, rx: -0.36, ry: 0.30, rz: -0.86, opacity: 0.26 },
    { r: 1.84, rx: 1.12, ry: 0.20, rz: 0.18, opacity: 0.22 },
  ];
  const orbitLines = [];
  {
    const pts = [];
    orbitDefs.forEach((d) => {
      const e = new THREE.Euler(d.rx, d.ry, d.rz);
      const m = new THREE.Matrix4().makeRotationFromEuler(e);
      const SEG = 160;
      for (let i = 0; i < SEG; i++) {
        const a0 = (i / SEG) * TAU;
        const a1 = ((i + 1) / SEG) * TAU;
        const v0 = new THREE.Vector3(Math.cos(a0) * d.r, 0, Math.sin(a0) * d.r).applyMatrix4(m);
        const v1 = new THREE.Vector3(Math.cos(a1) * d.r, 0, Math.sin(a1) * d.r).applyMatrix4(m);
        pts.push(v0, v1);
      }
    });
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const l = new THREE.LineSegments(g, lineMat(0.30, 0x4fd0ff));
    l.renderOrder = 32;
    orbits.add(l);
    orbitLines.push(l);
  }

  /* 혜성 — 궤도를 따라 미끄러지는 발광 노드 + 짧은 꼬리 */
  const comets = [];
  {
    const TRAIL = 14;
    const defs = [
      { idx: 0, speed: 0.34, phase: 0.6, color: 0xbdf6ff, amber: false, size: 0.10 },
      { idx: 1, speed: -0.26, phase: 2.4, color: 0xffc07a, amber: true, size: 0.085 },
      { idx: 2, speed: 0.19, phase: 4.1, color: 0x9df0ff, amber: false, size: 0.075 },
    ];
    defs.forEach((d) => {
      const def = orbitDefs[d.idx];
      const e = new THREE.Euler(def.rx, def.ry, def.rz);
      const m = new THREE.Matrix4().makeRotationFromEuler(e);
      const head = new THREE.Sprite(new THREE.SpriteMaterial({
        map: radialTexture([
          [0, 'rgba(255,255,255,1)'], [0.25, d.amber ? 'rgba(255,190,120,.85)' : 'rgba(160,240,255,.85)'],
          [0.6, d.amber ? 'rgba(255,140,60,.22)' : 'rgba(60,190,255,.20)'], [1, 'rgba(0,120,255,0)'],
        ]),
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
        color: d.color,
      }));
      head.scale.setScalar(d.size);
      head.renderOrder = 34;
      orbits.add(head);

      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3));
      tg.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(TRAIL * 2).map((_, i) => 1 - Math.floor(i / 2) / TRAIL), 1));
      const trail = new THREE.LineSegments(tg, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(d.amber ? '#ff9a44' : '#7fe6ff') }, uOpacity: { value: 1 } },
        vertexShader: `attribute float aT; varying float vT; void main(){ vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vT; void main(){ gl_FragColor = vec4(uColor, vT * vT * 0.55 * uOpacity); }`,
      }));
      trail.renderOrder = 33;
      orbits.add(trail);

      comets.push({ head, trail, m, r: def.r, speed: d.speed, phase: d.phase, TRAIL });
    });
  }

  /* ============================================================
     5. 상단 방위각 눈금자
     ============================================================ */
  const rulerPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.95, 2.95 * 224 / 1792),
    new THREE.MeshBasicMaterial({
      map: rulerTexture(), transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, color: 0xbfe9ff, opacity: 0.92,
    })
  );
  rulerPlane.position.set(0, 1.70, 0);
  rulerPlane.renderOrder = 35;
  rulerPlane.visible = !small;   // 폰처럼 좁은 화면에서는 눈금자가 뭉개져 생략
  scene.add(rulerPlane);

  /* ============================================================
     6. 바닥 홀로그램 투영 페데스탈
     ============================================================ */
  const FLOOR_Y = -1.62;

  /* 바닥 풀 */
  const poolMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uAlert: { value: 0 }, uPulse: { value: 0 },
      uA: { value: new THREE.Color('#d9fbff') },
      uB: { value: new THREE.Color('#37d6ff') },
      uAA: { value: new THREE.Color('#fff0d0') },
      uAB: { value: new THREE.Color('#ff9d2e') },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime, uAlert, uPulse;
      uniform vec3 uA, uB, uAA, uAB;
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float core = exp(-r * r * 22.0);
        float halo = exp(-r * r * 3.6) * 0.45;
        float ringA = smoothstep(0.035, 0.0, abs(r - 0.30));
        float ringB = smoothstep(0.028, 0.0, abs(r - 0.55));
        float ringC = smoothstep(0.022, 0.0, abs(r - 0.78));
        float ang = atan(p.y, p.x);
        float spokes = pow(0.5 + 0.5 * sin(ang * 48.0), 24.0) * smoothstep(1.0, 0.25, r) * 0.35;
        float edge = 1.0 - smoothstep(0.9, 1.0, r);
        vec3 c = mix(uB, uA, clamp(core * 1.6, 0.0, 1.0));
        c = mix(c, mix(uAB, uAA, core), uAlert);
        float a = (core * 0.68 + halo * 0.38 + (ringA * 0.62 + ringB * 0.40 + ringC * 0.26) + spokes * 1.2) * edge;
        a *= 1.0 + uPulse * 0.6;
        gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
      }
    `,
  });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.44, 96), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = FLOOR_Y;
  pool.renderOrder = 4;
  scene.add(pool);

  /* 바닥 동심원 세그먼트 링 */
  const floorRings = [];
  [[0.48, 0.10, 0.05, 0.55], [0.68, 0.16, 0.06, 0.46], [0.90, 0.05, 0.04, 0.40],
   [1.12, 0.14, 0.07, 0.33], [1.32, 0.04, 0.03, 0.26]].forEach((cfg, i) => {
    const holder = new THREE.Group();
    holder.rotation.x = -Math.PI / 2;
    holder.position.y = FLOOR_Y + 0.004 + i * 0.002;
    const l = new THREE.LineSegments(
      dashedRingGeo(cfg[0], cfg[1], cfg[2]),
      lineMat(cfg[3], i % 2 ? 0x6fe2ff : 0xd9fbff)
    );
    holder.add(l);
    holder.renderOrder = 5;
    scene.add(holder);
    floorRings.push({ holder, line: l, base: cfg[3], dir: i % 2 ? -1 : 1, spd: 0.045 + i * 0.02 });
  });

  /* 방사형 스포크 */
  {
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46),
               new THREE.Vector3(Math.cos(a) * 1.24, 0, Math.sin(a) * 1.24));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const sp = new THREE.LineSegments(g, lineMat(0.10));
    sp.rotation.x = 0;
    sp.position.y = FLOOR_Y + 0.003;
    sp.renderOrder = 5;
    scene.add(sp);
    var floorSpokes = sp;
  }

  /* 바닥 발광 (넓게 깔리는 옅은 빛) */
  const floorGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture([[0, 'rgba(150,240,255,.34)'], [0.42, 'rgba(0,180,255,.12)'], [1, 'rgba(0,120,255,0)']]),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9,
  }));
  floorGlow.scale.set(4.1, 1.8, 1);
  floorGlow.position.set(0, FLOOR_Y + 0.02, 0);
  floorGlow.renderOrder = 4;
  scene.add(floorGlow);

  /* 수직 투영 빔 */
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthTest: true,
    uniforms: {
      uTime: { value: 0 }, uAlert: { value: 0 }, uPulse: { value: 0 },
      uA: { value: new THREE.Color('#e9ffff') }, uB: { value: new THREE.Color('#26c9ff') },
      uAA: { value: new THREE.Color('#fff3d6') }, uAB: { value: new THREE.Color('#ff9c2c') },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime, uAlert, uPulse;
      uniform vec3 uA, uB, uAA, uAB;
      void main() {
        float up = vUv.y;                       // 0 = 바닥, 1 = 구체
        float core = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 3.0);
        float band = 0.82 + 0.18 * sin(up * 26.0 - uTime * 2.2);
        float fade = smoothstep(0.0, 0.22, up) * (1.0 - smoothstep(0.55, 1.0, up) * 0.55);
        float a = (0.06 + core * 0.30) * fade * band;
        a *= 1.0 + uPulse * 0.7;
        vec3 c = mix(uB, uA, core * 0.85);
        c = mix(c, mix(uAB, uAA, core), uAlert);
        gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
      }
    `,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.46, 0.70, 44, 1, true), beamMat);
  beam.position.y = FLOOR_Y + 0.35;
  beam.renderOrder = 6;
  scene.add(beam);

  /* 구체 하단 접점 발광 */
  const contact = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture([[0, 'rgba(220,252,255,.75)'], [0.3, 'rgba(70,215,255,.30)'], [1, 'rgba(0,140,255,0)']]),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0.85,
  }));
  contact.scale.set(1.0, 0.42, 1);
  contact.position.set(0, -0.99, 0);
  contact.renderOrder = 7;
  scene.add(contact);

  /* ---------------- 별 ---------------- */
  {
    const n = small ? 240 : 460;
    const g = new THREE.BufferGeometry();
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().setFromSphericalCoords(
        7 + Math.random() * 8, Math.acos(2 * Math.random() - 1), Math.random() * TAU
      );
      a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z;
    }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.02, map: dotTex, color: 0x9fe9ff, transparent: true, opacity: 0.35,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    })));
  }

  /* ---------------- 발화 파동 링 풀 ---------------- */
  const waves = [];
  {
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.97, 1.0, 96),
        new THREE.MeshBasicMaterial({
          color: 0x66e6ff, transparent: true, opacity: 0,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      ring.position.y = FLOOR_Y + 0.012;
      ring.renderOrder = 8;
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
  }

  /* ============================================================
     상태 / 인터랙션
     ============================================================ */
  const st = {
    energy: 0, target: 0,
    alert: 0, alertTarget: 0,
    spinRate: 0.12, spinTarget: 0.12,
    pulse: 0,
  };
  const pointer = { down: false, x: 0, y: 0, rx: 0, ry: 0, vx: 0, vy: 0, targetRx: 0, targetRy: 0 };
  let camZ = 5.9, camTarget = 5.9;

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
    camTarget = Math.max(4.0, Math.min(8.6, camTarget + e.deltaY * 0.0020));
  }, { passive: false });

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
      camTarget = Math.max(4.0, Math.min(8.6, camTarget * (pinchDist / d)));
      pinchDist = d;
      e.preventDefault();
    }
  }, { passive: false });
  canvas.addEventListener('touchend', () => { pinchDist = 0; }, { passive: true });

  /* ---------------- 리사이즈 ---------------- */
  let w = 1, h = 1, fitZ = 5.9, pixelCap = 2;
  const forceHQ = /[?&]hq=1/.test(location.search);
  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, rect.width); h = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, pixelCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 520 ? 50 : FOV;
    camera.updateProjectionMatrix();
    /* 구도를 살짝 위로 — 아래 도크 자리를 비켜 준다 */
    camera.projectionMatrix.elements[9] = w < 520 ? -0.30 : -0.15;

    const vFov = (camera.fov * Math.PI) / 180;
    const fitR = w < 520 ? 2.34 : 2.10;          // 다이얼 + 바닥 풀까지 담기는 반경
    const dz = fitR / Math.tan(vFov / 2);
    const dhz = dz / Math.max(0.6, camera.aspect);
    const nextFit = Math.max(dz, dhz) * 1.02;
    if (Math.abs(nextFit - fitZ) > 0.02 && Math.abs(camTarget - fitZ) < 0.3) {
      camTarget = nextFit; camZ = nextFit;
    }
    fitZ = nextFit;

    const dh = renderer.domElement.height;
    pMat.uniforms.uScale.value = dh * 0.0048;
    starMat.uniforms.uScale.value = dh * 0.0048;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  /* 웹폰트가 준비되면 다이얼 눈금 글씨를 다시 그린다 */
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      dialA.redraw();
      dialB.redraw();
      dialC.redraw();
    }).catch(() => {});
  }

  /* ---------------- 루프 ---------------- */
  const clock = new THREE.Clock();
  let t = 0, raf = 0, lastPulseAt = 0;

  /* 자동 화질 조절 — 느린 기기(구형 폰·소프트웨어 렌더링)에서는 셰이더를 가볍게 */
  let fpsAcc = 0, fpsFrames = 0, quality = 2, lastFpsCheck = 0;
  function monitorQuality(dt) {
    if (forceHQ) return;
    fpsAcc += dt; fpsFrames++;
    if (t - lastFpsCheck < 2.4) return;
    const measured = fpsFrames / Math.max(0.001, fpsAcc);
    lastFpsCheck = t; fpsAcc = 0; fpsFrames = 0;
    if (measured > 42 || quality <= 0) return;
    quality--;
    if (quality === 1) {
      fluidMats.forEach((m) => { if (!m.defines || !m.defines.LOW) { m.defines = { LOW: '' }; m.needsUpdate = true; } });
      pixelCap = 1.5;
    } else {
      pixelCap = 1;
      if (strandObject) strandObject.visible = false;
      points.visible = false;
    }
    resize();
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;
    monitorQuality(dt);

    st.energy += (st.target - st.energy) * Math.min(1, dt * 6);
    st.alert += (st.alertTarget - st.alert) * Math.min(1, dt * 3);
    st.spinRate += (st.spinTarget - st.spinRate) * Math.min(1, dt * 2.5);

    /* 구체 회전 */
    spin.rotation.y += st.spinRate * dt;
    spin.rotation.z = Math.sin(t * 0.11) * 0.03;

    /* 다이얼은 드래그의 22%만 따라온다 — 항상 정면에 가깝게 */
    pointer.targetRy += pointer.vx;
    pointer.targetRx += pointer.vy;
    pointer.vx *= 0.94; pointer.vy *= 0.94;
    pointer.ry += (pointer.targetRy - pointer.ry) * Math.min(1, dt * 8);
    pointer.rx += (pointer.targetRx - pointer.rx) * Math.min(1, dt * 8);
    pivot.rotation.y = pointer.ry;
    pivot.rotation.x = pointer.rx;
    hud.rotation.y = pointer.ry * 0.22 + Math.sin(t * 0.13) * 0.05;
    hud.rotation.x = pointer.rx * 0.20 + Math.sin(t * 0.09) * 0.03;
    hud.rotation.z = Math.sin(t * 0.07) * 0.035;

    camZ += (camTarget - camZ) * Math.min(1, dt * 5);
    camera.position.z = camZ;
    camera.lookAt(0, 0, 0);

    /* 펄스 */
    const jitter = Math.sin(t * 1.7) * 0.04 + Math.sin(t * 3.3) * 0.02;
    const targetPulse = 0.06 + st.energy * 0.85 + (st.alert > 0.5 ? 0.16 : 0) + jitter;
    st.pulse += (targetPulse - st.pulse) * Math.min(1, dt * 7);

    /* 공통 유니폼 */
    fluidMats.forEach((m, i) => {
      m.uniforms.uTime.value = t;
      m.uniforms.uPulse.value = st.pulse;
      m.uniforms.uAlert.value = st.alert;
    });
    pMat.uniforms.uTime.value = t;
    pMat.uniforms.uPulse.value = st.pulse;
    pMat.uniforms.uAlert.value = st.alert;
    starMat.uniforms.uTime.value = t;
    starMat.uniforms.uPulse.value = st.pulse;
    starMat.uniforms.uAlert.value = st.alert;
    strandUniforms.uTime.value = t;
    strandUniforms.uPulse.value = st.pulse;
    strandUniforms.uAlert.value = st.alert;
    poolMat.uniforms.uTime.value = t;
    poolMat.uniforms.uAlert.value = st.alert;
    poolMat.uniforms.uPulse.value = st.pulse;
    beamMat.uniforms.uTime.value = t;
    beamMat.uniforms.uAlert.value = st.alert;
    beamMat.uniforms.uPulse.value = st.pulse;

    /* 코어 · 플레어 */
    reactor.material.opacity = 0.82 + st.pulse * 0.18;
    reactor.scale.setScalar(0.27 + st.pulse * 0.12);
    flareCore.material.opacity = 0.50 + st.pulse * 0.30;
    flareCore.scale.set(2.0 + st.pulse * 0.9, 0.075 + st.pulse * 0.025, 1);
    flareWide.material.opacity = 0.26 + st.pulse * 0.26;
    flareWide.scale.set(3.9 + st.pulse * 0.7, 0.26 + st.pulse * 0.06, 1);
    spike.material.opacity = 0.28 + st.pulse * 0.22;
    halo.material.opacity = 0.55 + st.pulse * 0.30;
    halo.scale.setScalar(1.55 + st.pulse * 0.22);

    /* 다이얼 회전 */
    dialAMesh.rotation.z = t * 0.012;
    dialBMesh.rotation.z = -t * 0.020;
    dialCMesh.rotation.z = t * 0.030;
    hudRings.forEach((r) => { r.line.rotation.z = t * r.speed; });

    /* 앰버 블록 호흡 */
    amberMat.opacity = 0.72 + 0.16 * Math.sin(t * 1.6) + st.pulse * 0.2;

    /* 궤도 · 혜성 */
    orbits.rotation.y += dt * 0.05;
    orbits.rotation.z = Math.sin(t * 0.08) * 0.04;
    comets.forEach((c, ci) => {
      const a = t * c.speed + c.phase;
      const v = new THREE.Vector3(Math.cos(a) * c.r, 0, Math.sin(a) * c.r).applyMatrix4(c.m);
      c.head.position.copy(v);
      c.head.material.opacity = 0.6 + 0.4 * Math.sin(t * 2.0 + ci);
      const arr = c.trail.geometry.attributes.position.array;
      for (let i = 0; i < c.TRAIL; i++) {
        const aa = a - (i + 1) * 0.016 * Math.sign(c.speed);
        const p = new THREE.Vector3(Math.cos(aa) * c.r, 0, Math.sin(aa) * c.r).applyMatrix4(c.m);
        arr[i * 6] = p.x; arr[i * 6 + 1] = p.y; arr[i * 6 + 2] = p.z;
        arr[i * 6 + 3] = p.x; arr[i * 6 + 4] = p.y; arr[i * 6 + 5] = p.z;
      }
      /* 꼬리는 노드 뒤쪽으로 이어지도록 앞 점과 잇는다 */
      for (let i = 0; i < c.TRAIL; i++) {
        const aa = a - (i + 1) * 0.018 * Math.sign(c.speed);
        const ab = a - i * 0.018 * Math.sign(c.speed);
        const p0 = new THREE.Vector3(Math.cos(aa) * c.r, 0, Math.sin(aa) * c.r).applyMatrix4(c.m);
        const p1 = new THREE.Vector3(Math.cos(ab) * c.r, 0, Math.sin(ab) * c.r).applyMatrix4(c.m);
        arr[i * 6] = p0.x; arr[i * 6 + 1] = p0.y; arr[i * 6 + 2] = p0.z;
        arr[i * 6 + 3] = p1.x; arr[i * 6 + 4] = p1.y; arr[i * 6 + 5] = p1.z;
      }
      c.trail.geometry.attributes.position.needsUpdate = true;
    });

    /* 바닥 */
    floorRings.forEach((f, i) => {
      f.line.rotation.z += f.dir * f.spd * dt;
      f.line.material.opacity = f.base * (0.55 + 0.45 * Math.sin(t * (0.5 + i * 0.12) + i));
    });
    if (floorSpokes) floorSpokes.material.opacity = 0.07 + 0.04 * Math.sin(t * 0.6);
    floorGlow.material.opacity = 0.55 + st.pulse * 0.35;
    contact.material.opacity = 0.5 + st.pulse * 0.45;

    /* 발화 파동 */
    if (st.energy > 0.45 && t - lastPulseAt > 0.42) {
      lastPulseAt = t;
      emitWave(0.6);
    }
    waves.forEach((wv) => {
      if (wv.life <= 0) return;
      wv.life -= dt * 0.7;
      const s = 1 + (1 - wv.life) * 1.6;
      wv.mesh.scale.set(s, s, 1);
      wv.mesh.material.opacity = Math.max(0, wv.life) * 0.40;
      wv.mesh.material.color.setRGB(0.38 + st.alert * 0.62, 0.88 - st.alert * 0.2, 1.0 - st.alert * 0.8);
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
    setOpacity(v) { pMat.uniforms.uOpacity.value = v; strandUniforms.uOpacity.value = v; },
    info() {
      const r = renderer.info.render;
      return { calls: r.calls, triangles: r.triangles, points: r.points, lines: r.lines, quality, pixelCap };
    },
    resize,
    debug(flags) {
      const f = flags || {};
      const set = (k, o) => { if (f[k] != null && o) o.visible = !!f[k]; };
      set('sphere', shellOuter); set('inner', shellInner); set('core3d', shellCore);
      set('points', points); set('strands', strandObject); set('stars', starNodes);
      set('core', reactor); set('flare', flareCore); set('flareWide', flareWide);
      set('halo', halo); set('dials', hud); set('amber', amberMesh);
      set('orbits', orbits); set('ruler', rulerPlane); set('pool', pool);
      set('beam', beam); set('floorRings', floorRings[0].holder);
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
    },
  };
}
