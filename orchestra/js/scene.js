/* ===== 그랜드 오케스트라 v2.1 — scene.js =====
   Three.js 콘서트홀 · 넓은 직사각 계단식 본 무대 + 가운데 둥근 돌출 무대 ·
   무대 앞 통로로 분리된 직사각 객석 · 3D 단원 · 조명/이펙트 · 카메라 */
import * as THREE from './three.module.js?v=2.4';
import { PART_BY_ID, PARTS } from './data.js?v=2.4';
import { makePalette, buildCharacter } from './model.js?v=2.4';

const D2R = Math.PI / 180;
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m4 = new THREE.Matrix4();
const _v3a = new THREE.Vector3();
const _sv3 = new THREE.Vector3(1, 1, 1);
const _qa = new THREE.Quaternion();
const _ea = new THREE.Euler();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ── 콘서트홀 치수 ─────────────────────────────────────────────
   원재님 스케치 그대로: 위쪽에 넓고 당당한 직사각 본 무대,
   그 앞 가운데로 부드럽게 이어진 둥근 돌출 무대(에이프런),
   아래쪽에 통로 간격을 두고 깔끔하게 분리된 객석.
   x = 좌우, z = 앞뒤(무대 안쪽이 0에 가깝고 객석 쪽이 음수), y = 높이 */
const STAGE = {
  halfW: 13.0,     // 본 무대 반폭(총 26m)
  back: -1.10,     // 본 무대 뒤 경계
  front: -11.30,   // 본 무대 앞 경계
  deck: 0.95,      // 본 무대 바닥 높이
  apronR: 3.40,    // 가운데 돌출(반원) 무대 반지름
  apronZ: -11.30,  // 돌출 무대 중심 = 본 무대 앞 경계선
  rim: 0.95,       // 단원이 설 수 있는 좌우 한계(가장자리 여유)
};
const CONDUCTOR_Z = -13.55;   // 돌출 무대 위 지휘대(객석과 가장 가까운 곳)
/* 단별 높이·깊이 — 뒤로 갈수록 한 단씩 올라가는 계단형 무대 */
const TIERS = [
  { z: -10.15, y: 0.95, front: -11.30 },   // 1단 현악
  { z: -8.55, y: 1.32, front: -9.35 },     // 2단 목관
  { z: -7.15, y: 1.69, front: -7.95 },     // 3단 금관·특수
  { z: -5.70, y: 2.06, front: -6.55 },     // 4단 타악·건반
];
/* 합창단석 3줄(7+5+4=16명) — 4단 뒤에 한 단 더 올린다 */
const CHOIR_ROWS = [
  { z: -4.02, y: 2.43, n: 7 },
  { z: -2.94, y: 2.80, n: 5 },
  { z: -1.88, y: 3.17, n: 4 },
];
/* 무대 기둥(단) 단계 — 앞 경계선과 윗면 높이 */
const STAGE_STEPS = [
  { front: -9.35, y: 1.32 },
  { front: -7.95, y: 1.69 },
  { front: -6.55, y: 2.06 },
  { front: -4.60, y: 2.43 },
  { front: -3.40, y: 2.80 },
  { front: -2.30, y: 3.17 },
];
const PART_GAP = 0.5;    // 파트 블록 사이 여유
/* 파트별 배치 — [단 번호, 1인당 좌우 폭, 같은 단 안 왼→오 순서]
   악기 폭(하프·피아노·팀파니)을 반영해 서로 절대 겹치지 않게 잡는다. */
const SLOT = {
  harp: [0, 1.55, 0], violin: [0, 0.98, 1], cello: [0, 1.04, 2],
  flute: [1, 0.90, 0], oboe: [1, 0.86, 1], clarinet: [1, 0.90, 2], recorder: [1, 0.86, 3],
  contrabass: [2, 1.06, 0], horn: [2, 1.00, 1], trumpet: [2, 0.98, 2], fanchoir: [2, 0.96, 3],
  piano: [3, 2.60, 1], timpani: [3, 1.32, 0], potlid: [3, 1.00, 2], triangle: [3, 0.82, 3], chicken: [3, 0.88, 4],
};

/* ── 절차적 텍스처 ── */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function woodTexture() {
  return canvasTex(512, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#7b4a24'); g.addColorStop(0.5, '#5e3618'); g.addColorStop(1, '#6b3f1e');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      const y = Math.random() * h;
      c.strokeStyle = `rgba(${30 + Math.random() * 40},${16 + Math.random() * 20},8,${0.12 + Math.random() * 0.2})`;
      c.lineWidth = 0.5 + Math.random() * 2.2;
      c.beginPath();
      for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin((x + i * 33) * 0.013) * (2 + Math.random() * 5));
      c.stroke();
    }
    for (let i = 0; i < 60; i++) {
      c.fillStyle = `rgba(255,220,170,${0.02 + Math.random() * 0.05})`;
      c.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2);
    }
  }, [1, 1]);
}
function velvetTexture(base = '#4a1020') {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = `rgba(0,0,0,${Math.random() * 0.22})`;
      c.fillRect(Math.random() * w, Math.random() * h, 1, 2 + Math.random() * 3);
    }
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(255,190,170,${Math.random() * 0.05})`;
      c.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    }
  }, [6, 3]);
}
function carpetTexture() {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#1a0d12'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = `rgba(${Math.random() * 90},${Math.random() * 30},${Math.random() * 40},0.5)`;
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }, [10, 10]);
}
function noteTexture(glyph) {
  return canvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = 'bold 96px Georgia, serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = 'rgba(255,214,130,0.95)'; c.shadowBlur = 18;
    c.fillStyle = '#ffe7ac';
    c.fillText(glyph, w / 2, h / 2 + 4);
  });
}
function radialTexture() {
  return canvasTex(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,235,190,0.95)');
    g.addColorStop(0.35, 'rgba(255,205,120,0.45)');
    g.addColorStop(1, 'rgba(255,180,90,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
}

/* ── 궤도 카메라(자체 구현) ─────────────────────────────────────────
   · 모든 움직임은 목표값(t…)으로만 바꾸고 매 프레임 지수 감쇠로 따라간다 → 부드러운 관성
   · 좌우 360° 무제한 회전, 상하는 바닥을 파고들지 않는 범위까지
   · 한 손가락/마우스 드래그 = 회전, 두 손가락 = 핀치 줌 + 팬, 휠 = 줌            */
class OrbitCam {
  constructor(camera, dom) {
    this.camera = camera; this.dom = dom;
    this.MIN_R = 1.15; this.MAX_R = 62;
    this.MIN_PHI = 0.12; this.MAX_PHI = 1.53;
    this.target = new THREE.Vector3(0, 1.6, -5);
    this.tTarget = this.target.clone();
    this.radius = 32; this.tRadius = 32;
    this.theta = Math.PI; this.tTheta = Math.PI;
    this.phi = 1.32; this.tPhi = 1.32;
    this.enabled = true;
    this.pts = new Map();
    this.dragging = false;
    this.idle = 0;
    this.vTheta = 0; this.vPhi = 0;
    this.lastMove = 0;
    this._bind();
  }
  _bind() {
    const d = this.dom;
    d.style.touchAction = 'none';
    d.style.cursor = 'grab';
    const pick = (e) => ({ x: e.clientX, y: e.clientY, t: e.pointerType || 'mouse' });
    const down = (e) => {
      if (!this.enabled) return;
      this.pts.set(e.pointerId, pick(e));
      this.idle = 0;
      this.dragging = true;
      this.vTheta = 0; this.vPhi = 0;
      try { d.setPointerCapture(e.pointerId); } catch (err) { }
      if (this.pts.size === 2) {
        const [p1, p2] = [...this.pts.values()];
        this.pinchDist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        this.pinchMid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      }
      d.style.cursor = 'grabbing';
    };
    const move = (e) => {
      if (!this.enabled || !this.pts.has(e.pointerId)) return;
      const prev = this.pts.get(e.pointerId);
      const cur = pick(e);
      this.pts.set(e.pointerId, cur);
      this.idle = 0;
      if (this.pts.size === 1) {
        const touch = cur.t === 'touch';
        const s = touch ? 0.0075 : 0.0058;   // 손가락이 조금 더 민감하게
        const dx = cur.x - prev.x, dy = cur.y - prev.y;
        const dTheta = -dx * s;
        const dPhi = -dy * (touch ? 0.0058 : 0.0046);
        this.tTheta += dTheta;
        this.tPhi = clamp(this.tPhi + dPhi, this.MIN_PHI, this.MAX_PHI);
        // 손을 떼면 이 속도로 살짝 더 미끄러진다
        this.vTheta = dTheta; this.vPhi = dPhi;
        this.lastMove = performance.now();
      } else if (this.pts.size >= 2) {
        const [p1, p2] = [...this.pts.values()];
        const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
        if (this.pinchDist > 0) {
          // 핀치 줌
          const ratio = this.pinchDist / Math.max(8, dist);
          this.tRadius = clamp(this.tRadius * ratio, this.MIN_R, this.MAX_R);
          // 두 손가락 팬
          const pdx = mid.x - this.pinchMid.x, pdy = mid.y - this.pinchMid.y;
          this._pan(pdx, pdy);
        }
        this.pinchDist = dist; this.pinchMid = mid;
      }
    };
    const up = (e) => {
      const p = this.pts.get(e.pointerId);
      this.pts.delete(e.pointerId);
      if (this.pts.size < 2) this.pinchDist = 0;
      if (this.pts.size === 0) {
        this.dragging = false;
        d.style.cursor = 'grab';
        // 관성: 최근에 움직였으면 그 방향으로 조금 더
        if (performance.now() - this.lastMove < 90) {
          this.tTheta += this.vTheta * 7;
          this.tPhi = clamp(this.tPhi + this.vPhi * 5, this.MIN_PHI, this.MAX_PHI);
        }
        this.vTheta = 0; this.vPhi = 0;
      }
      if (p === undefined) return;
    };
    d.addEventListener('pointerdown', down);
    d.addEventListener('pointermove', move);
    d.addEventListener('pointerup', up);
    d.addEventListener('pointercancel', up);
    d.addEventListener('lostpointercapture', up);
    d.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      const k = Math.exp(clamp(e.deltaY, -240, 240) * 0.0011);
      this.tRadius = clamp(this.tRadius * k, this.MIN_R, this.MAX_R);
      this.idle = 0;
    }, { passive: false });
    d.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /* 화면 기준 팬 (두 손가락 드래그 / 시선 이동) */
  _pan(dx, dy) {
    const k = this.radius * 0.0016;
    const st = Math.sin(this.theta), ct = Math.cos(this.theta);
    // 카메라 오른쪽·앞쪽(수평)
    const rx = -ct, rz = st;
    const fx = -st, fz = -ct;
    this.tTarget.x += (-dx * rx + dy * fx) * k;
    this.tTarget.z += (-dx * rz + dy * fz) * k;
    this.tTarget.x = clamp(this.tTarget.x, -20, 20);
    this.tTarget.z = clamp(this.tTarget.z, -34, 8);
    this.tTarget.y = clamp(this.tTarget.y, -0.5, 12);
  }
  snap() { this.radius = this.tRadius; this.theta = this.tTheta; this.phi = this.tPhi; this.target.copy(this.tTarget); }
  setFrom(pos, target) {
    this.tTarget.copy(target);
    const off = new THREE.Vector3().subVectors(pos, target);
    const r = Math.max(0.001, off.length());
    this.tRadius = clamp(r, this.MIN_R, this.MAX_R);
    this.tPhi = clamp(Math.acos(clamp(off.y / r, -1, 1)), this.MIN_PHI, this.MAX_PHI);
    // 현재 각도에서 가장 가까운 동등 각도로 (여러 바퀴 돌린 뒤에도 튀지 않게)
    let a = Math.atan2(off.x, off.z);
    a += Math.round((this.tTheta - a) / (Math.PI * 2)) * Math.PI * 2;
    this.tTheta = a;
  }
  update(dt) {
    this.idle += dt;
    // 한동안 건드리지 않으면 아주 천천히 무대를 훑는다
    if (this.idle > 10 && !this.dragging) this.tTheta += dt * 0.035;
    // 프레임레이트와 무관한 지수 감쇠 (부드러운 관성)
    const k = 1 - Math.exp(-dt * 8.5);
    const kr = 1 - Math.exp(-dt * 6.5);
    this.radius += (this.tRadius - this.radius) * kr;
    this.theta += (this.tTheta - this.theta) * k;
    this.phi += (this.tPhi - this.phi) * k;
    this.target.lerp(this.tTarget, k);
    const sp = Math.sin(this.phi), cp = Math.cos(this.phi);
    const y = this.target.y + this.radius * cp;
    this.camera.position.set(
      this.target.x + this.radius * sp * Math.sin(this.theta),
      Math.max(0.35, y),
      this.target.z + this.radius * sp * Math.cos(this.theta),
    );
    this.camera.lookAt(this.target);
  }
}

/* ── 무대 지오메트리 도우미 ──
   (x, sy) 평면에 모서리 둥근 직사각형을 만들고 rotateX(-90°)로 눕힌다.
   rotateX(-90°) 뒤 world z = -sy 이므로 무대 중심 z 를 지정해 붙이면 된다. */
function roundedRectSlab(halfW, halfD, r, thick, mat, segs = 10) {
  const s = new THREE.Shape();
  const W = halfW, D = halfD;
  s.moveTo(-W + r, -D);
  s.lineTo(W - r, -D); s.quadraticCurveTo(W, -D, W, -D + r);
  s.lineTo(W, D - r); s.quadraticCurveTo(W, D, W - r, D);
  s.lineTo(-W + r, D); s.quadraticCurveTo(-W, D, -W, D - r);
  s.lineTo(-W, -D + r); s.quadraticCurveTo(-W, -D, -W + r, -D);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: segs });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

/* ── 무대 클래스 ── */
export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ready = false;
    this.parts = new Map();
    this.hall = null;
    this.time = 0;
    this.heat = 0;
    this.beatPhase = 0;
    this.playing = false;
    this.notes = [];
    this.pending = [];
    this.tmp = new THREE.Vector3();
  }

  init() {
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.dprCap = (window.innerWidth || 1200) < 900 ? 1.5 : 1.75;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.dprCap));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.22;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = true; });
    this.canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.resize(); });
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070d);
    this.scene.fog = new THREE.FogExp2(0x05070d, 0.012);

    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 220);
    this.orbit = new OrbitCam(this.camera, this.canvas);
    this.pal = makePalette();
    this._env();
    this._lights();
    this._hall(0);
    this._stage();
    this._conductor();
    this._effects();
    this._audience();
    this.resize();
    this.setView('audience');
    this.ready = true;
    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this._frame());
  }

  _env() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#2a2233'); g.addColorStop(0.5, '#5a4020'); g.addColorStop(1, '#0a0a10');
    x.fillStyle = g; x.fillRect(0, 0, 256, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    const sph = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }));
    envScene.add(sph);
    const env = pmrem.fromScene(envScene, 0.04).texture;
    this.scene.environment = env;
    pmrem.dispose();
  }

  _lights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x51678f, 0x1a1010, 0.62));
    s.add(new THREE.AmbientLight(0x322b40, 0.36));
    const key = new THREE.SpotLight(0xffe3b0, 105, 60, 0.9, 0.8, 1.4);
    key.position.set(0, 17, -2);
    key.target.position.set(0, 0, -6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 4; key.shadow.camera.far = 45;
    key.shadow.bias = -0.0016;
    s.add(key, key.target);
    this.keyLight = key;
    const warmL = new THREE.PointLight(0xffb964, 24, 30, 1.7); warmL.position.set(-11, 7, -6); s.add(warmL);
    const warmR = new THREE.PointLight(0xffb964, 24, 30, 1.7); warmR.position.set(11, 7, -6); s.add(warmR);
    const rim = new THREE.PointLight(0x7f9de0, 14, 40, 1.9); rim.position.set(0, 9, 10); s.add(rim);
    const foot = new THREE.SpotLight(0xffe0b4, 18, 26, 1.0, 0.95, 1.4);
    foot.position.set(0, 1.2, 6.5); foot.target.position.set(0, 1.6, -6); s.add(foot, foot.target);
    // 객석 쪽에서 무대를 비추는 부드러운 채움광(단원 얼굴·연미복이 보이도록)
    const fill = new THREE.DirectionalLight(0xffd9b6, 0.55);
    fill.position.set(-6, 9, -18); s.add(fill);
    const fill2 = new THREE.DirectionalLight(0x9fb6e8, 0.30);
    fill2.position.set(9, 7, -6); s.add(fill2);
    // 객석 쪽에서 무대를 감싸는 정면 채움광 — 연미복 셔츠와 얼굴이 살아난다
    const front = new THREE.DirectionalLight(0xffe7c6, 0.95);
    front.position.set(0, 7.5, -26); front.target.position.set(0, 1.6, -6);
    s.add(front, front.target);
    // 무대 배경 쪽 림라이트 — 단원 실루엣을 살린다
    const rim2 = new THREE.SpotLight(0xffc98a, 22, 26, 1.0, 0.95, 1.6);
    rim2.position.set(0, 6.5, 9); rim2.target.position.set(0, 1.2, -5); s.add(rim2, rim2.target);
  }

  _hall(level) {
    const look = (this.hallLook = [
      { style: 'classic', wall: 0x3a1420, gold: 0xb08a44, seats: 3, chand: 1, trim: 2, bg: 0x0a0d18 },
      { style: 'classic', wall: 0x4a1424, gold: 0xc0973f, seats: 5, chand: 2, trim: 3, bg: 0x090c16 },
      { style: 'classic', wall: 0x5a1426, gold: 0xd3a94e, seats: 7, chand: 3, trim: 4, bg: 0x080a14 },
      { style: 'classic', wall: 0x6a1024, gold: 0xe6c063, seats: 9, chand: 4, trim: 5, bg: 0x070911 },
      { style: 'modern', wall: 0x1b222c, gold: 0xb9c6d6, seats: 11, chand: 5, trim: 6, bg: 0x05070c },
    ][clamp(level, 0, 4)]);
    this.hallStyle = look.style;
    if (this.hallGroup) {
      this.scene.remove(this.hallGroup);
      this.hallGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      this.hallGroup = null;
    }
    const G = new THREE.Group(); this.hallGroup = G; this.scene.add(G);
    const goldMat = new THREE.MeshStandardMaterial({ color: look.gold, metalness: 0.96, roughness: 0.3 });

    // 외벽 + 바닥 (현대 심포니 홀은 다크 차콜 대리석)
    const modern = look.style === 'modern';
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(34, 34, 30, 56, 1, true, 0, Math.PI * 2),
      new THREE.MeshStandardMaterial({
        map: modern ? velvetTexture('#161b22') : velvetTexture('#2a0f16'),
        color: 0xffffff, side: THREE.BackSide, roughness: modern ? 0.82 : 0.95,
      })
    );
    wall.position.set(0, 13, -5); G.add(wall);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(34, 56),
      new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.98 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.02, -5); floor.receiveShadow = true; G.add(floor);

    // 무대 뒤 붉은 벨벳 배경막
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(15.5, 15.5, 15, 40, 1, true, -1.15, 2.3),
      new THREE.MeshStandardMaterial({
        map: modern ? velvetTexture('#2c2419') : velvetTexture('#6d1226'),
        color: 0xffffff, side: THREE.BackSide, roughness: 0.9,
        emissive: modern ? 0x14161a : 0x1a0a10, emissiveIntensity: 0.5,
      })
    );
    back.position.set(0, 7.5, 0.5); G.add(back);
    this.backdrop = back;
    // 금장 트림
    for (let i = 0; i < look.trim; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(15.4 - i * 0.02, 0.09 + i * 0.01, 6, 60, 2.2), goldMat);
      t.position.set(0, 2.6 + i * 3.0, 0.5); t.rotation.x = Math.PI / 2; t.rotation.z = -1.15 + 0.05; G.add(t);
    }
    // 기둥
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.32;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 15, 12), new THREE.MeshStandardMaterial({ color: 0x8a6a33, metalness: 0.7, roughness: 0.45 }));
      col.position.set(Math.sin(a) * 17.4, 7.5, 1.5 + Math.cos(a) * 17.4);
      G.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.3, 0.95), goldMat);
      cap.position.copy(col.position); cap.position.y = 15.1; G.add(cap);
    }
    // 샹들리에
    const chand = look.chand;
    this.chandelierLights = [];
    for (let i = 0; i < chand; i++) {
      const x = (i - (chand - 1) / 2) * 7.6;
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.055, 6, 20), goldMat);
      ring.rotation.x = Math.PI / 2; g.add(ring);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4, 6), goldMat);
      stem.position.y = 1.8; g.add(stem);
      const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffd28a, emissiveIntensity: 2.2 });
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI * 2;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), bulbMat);
        b.position.set(Math.cos(a) * 0.85, 0.12, Math.sin(a) * 0.85); g.add(b);
      }
      g.position.set(x, 12.5, -4);
      G.add(g);
      const pl = new THREE.PointLight(0xffd9a0, 9 + i * 2, 26, 1.9);
      pl.position.set(x, 12.2, -4); G.add(pl);
      this.chandelierLights.push(pl);
    }
    // 발코니
    const balR = [25.5, 28.5, 31.5];
    for (let i = 0; i < Math.max(1, Math.min(3, 1 + level)); i++) {
      const rad = balR[i];
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.16, 6, 64, Math.PI * 1.5), goldMat);
      ring.position.set(0, 7.2 + i * 3.6, -4); ring.rotation.x = Math.PI / 2; ring.rotation.z = Math.PI * 0.75; G.add(ring);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.9, 64, 1, true, Math.PI * 0.62, Math.PI * 0.76),
        new THREE.MeshStandardMaterial({ color: 0x2a0f18, roughness: 0.9, side: THREE.DoubleSide }));
      band.position.set(0, 7.7 + i * 3.6, -4); G.add(band);
    }
    // 관객석 (레벨별 확장) — 새 직사각 객석
    this._seats(look.seats);
    // 무대 아치·기둥·조명 등 홀의 웅장함 연출
    this._grandeur(look, goldMat);
  }

  /* ── 홀의 웅장함: 무대 프로시니엄 아치·기둥·코브 조명 ──────────
     classic: 벨벳 오페라하우스 / modern: 다크 차콜·대리석·다크 우드 심포니 홀 */
  _grandeur(look, goldMat) {
    const G = this.hallGroup; if (!G) return;
    const modern = look.style === 'modern';
    const stone = new THREE.MeshStandardMaterial({
      color: modern ? 0x2b333e : 0x6b4a2c, roughness: modern ? 0.42 : 0.72, metalness: modern ? 0.22 : 0.25,
    });
    const marble = new THREE.MeshStandardMaterial({
      color: modern ? 0x39424e : 0x7a5a35, roughness: 0.3, metalness: 0.18,
    });
    const woodPanel = new THREE.MeshStandardMaterial({
      color: modern ? 0x3a2a1c : 0x5c3a22, roughness: 0.55, metalness: 0.08,
    });
    const trim = new THREE.MeshStandardMaterial({
      color: look.gold, metalness: modern ? 0.55 : 0.95, roughness: modern ? 0.45 : 0.28,
    });
    // 프로시니엄 아치 — 무대를 감싸는 기둥 두 개 + 상인방
    const colH = modern ? 13.2 : 12.4;
    [-1, 1].forEach(sd => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.5, colH, 1.8), stone);
      col.position.set(sd * 14.55, colH / 2, -11.6);
      G.add(col);
      // 기둥 홈(세로 라인)
      for (let k = 0; k < 3; k++) {
        const groove = new THREE.Mesh(new THREE.BoxGeometry(0.10, colH - 0.6, 0.06), trim);
        groove.position.set(sd * 14.55 + (k - 1) * 0.42, colH / 2, -10.72);
        G.add(groove);
      }
      // 기둥 머리·받침
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 2.15), marble);
      cap.position.set(sd * 14.55, colH - 0.18, -11.6); G.add(cap);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.30, 2.15), marble);
      foot.position.set(sd * 14.55, 0.15, -11.6); G.add(foot);
      // 무대 쪽 벽면 패널
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.35, colH - 1.0, 6.4), woodPanel);
      wing.position.set(sd * 13.95, (colH - 1.0) / 2, -4.4);
      G.add(wing);
    });
    // 상인방(아치 상단) + 금속 라인
    const beam = new THREE.Mesh(new THREE.BoxGeometry(32.4, 1.35, 1.6), stone);
    beam.position.set(0, colH + 0.35, -11.6);
    G.add(beam);
    const beamLine = new THREE.Mesh(new THREE.BoxGeometry(32.0, 0.10, 1.7), trim);
    beamLine.position.set(0, colH - 0.32, -11.6);
    G.add(beamLine);
    // 무대 위 어쿠스틱 캐노피(현대 홀) — 반사판과 코브 조명
    if (modern) {
      // 반사판 캐노피 — 위에서 내려다볼 때 시야를 가리지 않도록 링·리브 구조로
      const canopyRim = new THREE.Mesh(new THREE.TorusGeometry(11.4, 0.42, 8, 52), woodPanel);
      canopyRim.rotation.x = Math.PI / 2; canopyRim.position.set(0, 14.6, -6.4);
      G.add(canopyRim);
      // (조감 시야를 가리지 않도록 리브는 두지 않는다)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(11.0, 0.10, 6, 60), trim);
      ring.rotation.x = Math.PI / 2; ring.position.set(0, 14.36, -6.4); G.add(ring);
      const cove = new THREE.Mesh(new THREE.CylinderGeometry(10.4, 10.4, 0.10, 44, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xf2f6ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      cove.position.set(0, 14.34, -6.4); G.add(cove);
      const cl = new THREE.PointLight(0xdfe9ff, 26, 34, 1.9);
      cl.position.set(0, 13.6, -6.4); G.add(cl);
    } else {
      // 클래식 홀 — 천장 돔 링과 샹들리에 보강
      const dome = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.22, 8, 56), goldMat);
      dome.rotation.x = Math.PI / 2; dome.position.set(0, 16.6, -5.6); G.add(dome);
    }
    // 벽면 코브 조명 띠 — 홀 둘레를 감싸는 은은한 건축 조명
    const bandCol = modern ? 0xdfe9ff : 0xffd9a0;
    [-1, 1].forEach(sd => {
      for (let k = 0; k < 2; k++) {
        const r = 26.5 + k * 4.2;
        const strip = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 5, 64, Math.PI * 1.15),
          new THREE.MeshBasicMaterial({ color: bandCol, transparent: true, opacity: modern ? 0.42 : 0.30 }));
        strip.rotation.x = Math.PI / 2;
        strip.rotation.z = Math.PI * 0.42 + (sd > 0 ? 0 : Math.PI * 0.02);
        strip.position.set(0, 9.6 + k * 3.4, -4);
        G.add(strip);
      }
    });
    // 무대를 비추는 추가 스포트라이트(위에서 내리쬐는 빛줄기)
    const spots = [
      [-8.5, 13.0, -12.0, -7.0, 1.4, -7.0],
      [8.5, 13.0, -12.0, 7.0, 1.4, -7.0],
      [0, 14.2, -12.4, 0, 1.2, -5.0],
    ];
    spots.forEach(([x, y, z, tx, ty, tz]) => {
      const sp = new THREE.SpotLight(modern ? 0xe8f0ff : 0xffe3b0, 46, 34, 0.62, 0.75, 1.5);
      sp.position.set(x, y, z);
      sp.target.position.set(tx, ty, tz);
      G.add(sp, sp.target);
    });
  }

  /* ── 합창단 슬롯 — 합창단석 3줄(7+5+4=16명) ──
     악기석(4단)보다 한 단 더 높은 뒤쪽 계단이라 단원과 절대 겹치지 않는다. */
  choirSlots() {
    if (this._choirSlotCache) return this._choirSlotCache;
    const out = [];
    CHOIR_ROWS.forEach((row, ri) => {
      const sp = row.n > 5 ? 1.12 : 1.18;
      for (let i = 0; i < row.n; i++) {
        const x = (i - (row.n - 1) / 2) * sp;
        out.push({ x, y: row.y, z: row.z, ang: 0, ring: ri, choir: ri });
      }
    });
    this._choirSlotCache = out;
    return out;
  }

  /* ── 객석 — 무대 앞 통로를 두고 분리된 직사각 객석 ──────────────
     · 홀 등급마다 줄 수만 늘고, 의자와 관객은 언제나 1:1로 정확히 앉는다.
     · 뒷줄로 갈수록 계단(레이크)이 올라가고, 그 계단 위에 의자를 놓아
       공중에 뜨는 의자가 하나도 없다.
     · 무대는 객석보다 +z 쪽에 있으므로, 관객은 전원 무대 정면(+z)을 똑바로 본다.
       등받이(+z에 두면 무대를 가린다)는 관객 뒤 = -z 쪽에 둔다. */
  _seats(rows) {
    if (this.seatGroup) { this.scene.remove(this.seatGroup); this.seatGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const G = new THREE.Group(); this.seatGroup = G; this.scene.add(G);
    const COLS = 17, PX = 1.06, PZ = 1.24, FRONT = -17.0, RAKE = 0.30;
    const total = rows * COLS;

    /* ── 관객석 계단(레이크): 앞줄이 가장 낮고 뒷줄이 한 단씩 높다 ── */
    const riserMat = new THREE.MeshStandardMaterial({ color: 0x2a1218, roughness: 0.96, metalness: 0.02 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc7a04a, roughness: 0.34, metalness: 0.88 });
    for (let r0 = 1; r0 < rows; r0++) {
      const y = r0 * RAKE;
      const zFront = FRONT - (r0 - 0.5) * PZ;
      const zBack = FRONT - (rows - 0.5) * PZ - 0.7;
      const depth = Math.max(0.2, zFront - zBack);
      const box = new THREE.Mesh(new THREE.BoxGeometry(COLS * PX + 1.9, y, depth), riserMat);
      box.position.set(0, y / 2, (zFront + zBack) / 2);
      box.receiveShadow = true; G.add(box);
      const nose = new THREE.Mesh(new THREE.BoxGeometry(COLS * PX + 1.9, 0.035, 0.08), goldMat);
      nose.position.set(0, y - 0.018, zFront + 0.04);
      G.add(nose);
    }
    // 객석 좌우 난간(통로 쪽) — 무대와 분리된 느낌을 준다
    [-1, 1].forEach(sd => {
      const x = sd * (COLS * PX / 2 + 1.05);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, PZ * rows + 0.6),
        new THREE.MeshStandardMaterial({ color: 0x3a1420, roughness: 0.9 }));
      rail.position.set(x, 0.36 + (rows - 1) * RAKE * 0.5, FRONT - (rows - 1) * PZ / 2);
      G.add(rail);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, PZ * rows + 0.6), goldMat);
      top.position.set(x, 0.74 + (rows - 1) * RAKE * 0.5, FRONT - (rows - 1) * PZ / 2);
      G.add(top);
    });

    /* ── 좌석: 붉은 벨벳 등받이·쿠션 + 금장 팔걸이 ── */
    const velvet = new THREE.MeshStandardMaterial({ color: 0x6b1527, roughness: 0.82, metalness: 0.03 });
    const velvetDeep = new THREE.MeshStandardMaterial({ color: 0x4a0d1b, roughness: 0.88, metalness: 0.02 });
    const backGeo = new THREE.BoxGeometry(0.66, 0.62, 0.12);
    const cushGeo = new THREE.BoxGeometry(0.62, 0.12, 0.56);
    const armGeo = new THREE.BoxGeometry(0.05, 0.09, 0.54);
    const seatBack = new THREE.InstancedMesh(backGeo, velvet, total);
    const seatCush = new THREE.InstancedMesh(cushGeo, velvetDeep, total);
    const armL = new THREE.InstancedMesh(armGeo, goldMat, total);
    const armR = new THREE.InstancedMesh(armGeo, goldMat, total);

    /* ── 관객: 허벅지 · 몸통 · 셔츠 · 머리 · 머리카락 + 두 팔 ── */
    const legGeo = new THREE.BoxGeometry(0.22, 0.15, 0.40);
    const bodyGeo = new THREE.CapsuleGeometry(0.125, 0.20, 3, 10);
    const headGeo = new THREE.SphereGeometry(0.125, 12, 9);
    const hairGeo = new THREE.SphereGeometry(0.132, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const shirtGeo = new THREE.BoxGeometry(0.15, 0.10, 0.06);
    const armGeo2 = new THREE.CapsuleGeometry(0.042, 0.20, 2, 6);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.04 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.0 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.0 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.85 });
    const armMat2 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const legs = new THREE.InstancedMesh(legGeo, legMat, total);
    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, total);
    const heads = new THREE.InstancedMesh(headGeo, headMat, total);
    const hairs = new THREE.InstancedMesh(hairGeo, hairMat, total);
    const shirts = new THREE.InstancedMesh(shirtGeo, shirtMat, total);
    const arms = new THREE.InstancedMesh(armGeo2, armMat2, total * 2);
    [bodies, heads, hairs, shirts, arms, legs].forEach(mm => mm.instanceMatrix.setUsage(THREE.DynamicDrawUsage));

    const C = new THREE.Color();
    const rnd = (a, b) => a + Math.random() * (b - a);
    // 정장·드레스 색 (네이비·버건디·차콜·크림·딥그린·보라·브라운)
    const CLOTH = [0x1f2a44, 0x3a1420, 0x2b2b31, 0xe6dcc4, 0x17352a, 0x35203f, 0x3d2a1c,
      0x243a5e, 0x55202e, 0x1a1a20, 0xd8c9a6, 0x2e4636, 0x5a3b22, 0x8c2f3a];
    const SKIN = [0xf1cfae, 0xe8bd96, 0xd9a877, 0xc28a5c, 0xa86f45, 0x8a552f, 0xf6dcc2];
    const HAIR = [0x1b1512, 0x2c2018, 0x3c2a1c, 0x6b4a2a, 0x8d6a3f, 0x9c948a, 0x4a3a52, 0x1f1a22];
    const m = new THREE.Matrix4();
    const people = [];
    let i = 0;
    for (let r0 = 0; r0 < rows; r0++) {
      for (let c0 = 0; c0 < COLS; c0++) {
        const x = (c0 - (COLS - 1) / 2) * PX;
        const z = FRONT - r0 * PZ;
        const y = r0 * RAKE;
        // 의자 (등받이는 관객 뒤쪽 = -z, 무대 반대쪽 / 쿠션·무릎은 무대 +z 쪽)
        m.makeTranslation(x, y + 0.06, z);
        seatCush.setMatrixAt(i, m);
        m.makeTranslation(x, y + 0.44, z - 0.27);
        seatBack.setMatrixAt(i, m);
        m.makeTranslation(x - 0.36, y + 0.30, z + 0.01);
        armL.setMatrixAt(i, m);
        m.makeTranslation(x + 0.36, y + 0.30, z + 0.01);
        armR.setMatrixAt(i, m);
        // 앉은 사람 (전원 착석)
        const cloth = new THREE.Color(CLOTH[(c0 * 7 + r0 * 3) % CLOTH.length]);
        const skin = new THREE.Color(SKIN[(c0 * 5 + r0 * 2) % SKIN.length]);
        const hair = new THREE.Color(HAIR[(c0 * 3 + r0 * 5) % HAIR.length]);
        const style = ((c0 * 3 + r0) % 5 === 0) ? 'nod' : 'sway';
        const ph = Math.random() * Math.PI * 2;
        const rate = rnd(0.42, 0.62);
        const scale = rnd(0.94, 1.06);
        bodies.setColorAt(i, cloth);
        heads.setColorAt(i, skin);
        hairs.setColorAt(i, hair);
        shirts.setColorAt(i, C.set(0xf6f1e6));
        arms.setColorAt(i * 2, cloth);
        arms.setColorAt(i * 2 + 1, cloth);
        legs.setColorAt(i, cloth);
        people.push({ i, x, y, z, ph, rate, style, scale, seated: true });
        i++;
      }
    }
    [seatBack, seatCush, armL, armR].forEach(mm => { mm.instanceMatrix.needsUpdate = true; });
    [bodies, heads, hairs, shirts, arms, legs].forEach(mm => { if (mm.instanceColor) mm.instanceColor.needsUpdate = true; });
    G.add(seatBack, seatCush, armL, armR, bodies, heads, hairs, shirts, arms, legs);

    this.seatMeshes = { seats: seatBack, heads, bodies, hairs, shirts, arms, legs, rows, total };
    this.audience = people;
    this.audienceAll = people;
    this.pitGap = { apronFront: STAGE.apronZ - STAGE.apronR, seatsFront: FRONT + PZ / 2 };
    this._poseAudience(0, true);
  }

  /* 관객 자세 갱신 — 대부분은 좌우로 살랑살랑(sway), 일부는 박자에 맞춰 끄덕(nod)
     모든 좌표는 쿠션 윗면(y+0.12)을 기준으로 잡아 의자에서 떠 있는 사람이 없다. */
  _poseAudience(t, init) {
    const sm = this.seatMeshes; if (!sm) return;
    const { bodies, heads, hairs, shirts, arms, legs } = sm;
    const beat = this.maestroPeriod ? t / this.maestroPeriod : t * 1.6;
    const appl = this.applauseT > 0 ? clamp(this.applauseT / 1.6, 0, 1) : 0;
    const pv = _v3a, qv = _qa, sv = _sv3;
    const B = 1.25;                       // 관객 몸 크기(단원과 비슷한 비율)
    for (const pr of (this.audienceAll || [])) {
      const breathe = Math.sin(t * 1.2 + pr.ph) * 0.008;
      let roll = 0, yaw = 0, pitch = 0, lift = 0;
      if (pr.style === 'nod') {
        pitch = Math.sin(beat * Math.PI * 2 + pr.ph) * 0.085 * (this.playing ? 1 : 0.35);
        roll = Math.sin(t * 0.7 + pr.ph) * 0.02;
      } else {
        const w = Math.sin(t * pr.rate * 2 + pr.ph);
        roll = w * 0.075 * (this.playing ? 1 : 0.55);
        yaw = Math.sin(t * pr.rate * 1.3 + pr.ph * 1.7) * 0.05;
        pitch = Math.sin(t * pr.rate * 0.9 + pr.ph) * 0.025;
        lift = Math.abs(w) * 0.006;
      }
      const base = pr.y + 0.12;            // 쿠션 윗면
      const s = pr.scale * B;
      // 허벅지 — 쿠션 위에 놓인 무릎 (무대 +z 쪽으로 뻗는다)
      pv.set(pr.x, pr.y + 0.20, pr.z + 0.14);
      qv.identity(); sv.set(B, B, B);
      _m4.compose(pv, qv, sv); legs.setMatrixAt(pr.i, _m4);
      // 몸통
      pv.set(pr.x + Math.sin(roll) * 0.05 * B, base + (0.30 + breathe + lift) * B, pr.z + 0.02 * B);
      qv.setFromEuler(_ea.set(pitch * 0.4, yaw, roll));
      sv.set(s * 1.20, s * 0.94, s * 0.86);
      _m4.compose(pv, qv, sv); bodies.setMatrixAt(pr.i, _m4);
      // 셔츠 깃 (가슴 앞면 = 무대 +z 쪽)
      pv.set(pr.x + Math.sin(roll) * 0.08 * B, base + (0.47 + breathe) * B, pr.z + 0.11 * B);
      sv.set(B, B, B);
      _m4.compose(pv, qv, sv); shirts.setMatrixAt(pr.i, _m4);
      // 머리
      pv.set(pr.x + Math.sin(roll + yaw) * 0.115 * B, base + (0.63 + breathe + lift) * B, pr.z + 0.06 * B);
      qv.setFromEuler(_ea.set(pitch - 0.05, yaw * 1.3, roll * 1.15));
      sv.set(B, B, B);
      _m4.compose(pv, qv, sv); heads.setMatrixAt(pr.i, _m4);
      // 머리카락
      pv.set(pr.x + Math.sin(roll + yaw) * 0.118 * B, base + (0.655 + breathe + lift) * B, pr.z + 0.055 * B);
      _m4.compose(pv, qv, sv); hairs.setMatrixAt(pr.i, _m4);
      // 팔 — 평소엔 무릎 위에, 박수 칠 땐 앞(무대 +z)으로 올려 친다
      const clap = appl > 0.01 ? (Math.sin(t * 15 + pr.ph) * 0.5 + 0.5) : 0;
      const axA = 1.02 + clap * 0.55;
      const azA = 0.20 + clap * 0.10;
      pv.set(pr.x - 0.145 * s, base + (0.36 + breathe) * B, pr.z + 0.06 * B);
      qv.setFromEuler(_ea.set(axA, 0, azA));
      _m4.compose(pv, qv, sv); arms.setMatrixAt(pr.i * 2, _m4);
      pv.set(pr.x + 0.145 * s, base + (0.36 + breathe) * B, pr.z + 0.06 * B);
      qv.setFromEuler(_ea.set(axA, 0, -azA));
      _m4.compose(pv, qv, sv); arms.setMatrixAt(pr.i * 2 + 1, _m4);
    }
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    hairs.instanceMatrix.needsUpdate = true;
    shirts.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    legs.instanceMatrix.needsUpdate = true;
  }

  _stage() {
    if (this.stageGroup) { this.scene.remove(this.stageGroup); this.stageGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const G = new THREE.Group(); this.stageGroup = G; this.scene.add(G);
    const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.78, metalness: 0.02, color: 0x9c7852 });
    const wood2 = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.74, metalness: 0.02, color: 0xa8835c });
    const wood3 = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.76, metalness: 0.02, color: 0x8f6d4a });
    const darkWood = new THREE.MeshStandardMaterial({ color: 0x2a1409, roughness: 0.92, metalness: 0.02 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd8b25e, metalness: 0.95, roughness: 0.28 });
    const halfD = (STAGE.back - STAGE.front) / 2;
    const cz = (STAGE.back + STAGE.front) / 2;

    // ── 본 무대: 넓고 당당한 직사각(모서리 둥근) 바닥 ──
    const deck = roundedRectSlab(STAGE.halfW, halfD, 1.15, STAGE.deck, wood);
    deck.position.set(0, 0, cz);
    G.add(deck);
    // 무대 밑동(어두운 받침) — 무대가 땅에서 떠 보이지 않게
    const plinth = roundedRectSlab(STAGE.halfW + 0.05, halfD + 0.05, 1.18, 0.26, darkWood);
    plinth.position.set(0, 0, cz);
    G.add(plinth);

    // ── 계단형 단(2~4단 + 합창단석 3단) ──
    const stepMats = [wood2, wood3, wood2, wood3, wood2, wood3];
    STAGE_STEPS.forEach((s, i) => {
      const depth = STAGE.back - s.front;
      const box = new THREE.Mesh(new THREE.BoxGeometry(STAGE.halfW * 2 - 0.06, s.y, depth), stepMats[i % stepMats.length]);
      box.position.set(0, s.y / 2, (s.front + STAGE.back) / 2);
      box.receiveShadow = true; G.add(box);
      // 단 앞코 금장 마감
      const nose = new THREE.Mesh(new THREE.BoxGeometry(STAGE.halfW * 2 - 0.02, 0.045, 0.09), goldMat);
      nose.position.set(0, s.y - 0.022, s.front - 0.045);
      G.add(nose);
    });

    // ── 가운데 앞쪽 둥근 돌출 무대(에이프런) ──
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(STAGE.apronR, STAGE.apronR, STAGE.deck + 0.012, 56), wood);
    apron.position.set(0, (STAGE.deck + 0.012) / 2, STAGE.apronZ);
    apron.receiveShadow = true; G.add(apron);
    // 돌출 무대 앞 반원 금장 테두리
    const rim = new THREE.Mesh(new THREE.TorusGeometry(STAGE.apronR - 0.012, 0.055, 6, 62, Math.PI), goldMat);
    rim.position.set(0, STAGE.deck + 0.012, STAGE.apronZ);
    rim.rotation.x = -Math.PI / 2;
    G.add(rim);
    // 돌출 무대 밑동
    const apronPlinth = new THREE.Mesh(new THREE.CylinderGeometry(STAGE.apronR + 0.03, STAGE.apronR + 0.03, 0.26, 56), darkWood);
    apronPlinth.position.set(0, 0.13, STAGE.apronZ);
    G.add(apronPlinth);
    // 본 무대와 돌출 무대가 이어지는 자리의 미세한 단차 가리개
    const join = new THREE.Mesh(new THREE.BoxGeometry(STAGE.apronR * 2 - 0.1, 0.02, 0.5), wood2);
    join.position.set(0, STAGE.deck + 0.008, STAGE.apronZ + 0.22);
    G.add(join);

    // ── 지휘자 발밑 카펫 ──
    const carpet = new THREE.Mesh(new THREE.CircleGeometry(2.05, 44),
      new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.98, color: 0x7a1c2c }));
    carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, STAGE.deck + 0.016, CONDUCTOR_Z);
    G.add(carpet);

    // ── 무대 앞 통로(오케스트라 피트) 바닥 띠 — 무대와 객석을 또렷하게 분리 ──
    const pitFront = STAGE.apronZ - STAGE.apronR;      // 돌출 무대 앞 끝
    const pitBack = -17.0 + 0.62;                       // 객석 첫 줄 앞
    const pit = new THREE.Mesh(new THREE.BoxGeometry(STAGE.halfW * 2 + 2, 0.06, Math.max(0.5, pitBack - pitFront)),
      new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.98, color: 0x6a5a52 }));
    pit.position.set(0, 0.02, (pitFront + pitBack) / 2);
    pit.receiveShadow = true;
    G.add(pit);
  }

  /* ── 지휘자 (간지 담당) ──────────────────────────────────────────
     무대 앞 가운데 지휘대 위에서 연미복을 입고 지휘봉을 휘두른다.
     조작·판정은 없고, 템포와 다이내믹에 맞춰 몸짓이 살아난다. */
  _conductor() {
    if (this.conductorGroup) { this.scene.remove(this.conductorGroup); this.conductorGroup = null; }
    const G = new THREE.Group();
    G.position.set(0, STAGE.deck + 0.012, CONDUCTOR_Z);
    this.conductorGroup = G; this.scene.add(G);
    const pal = this.pal;
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x2b1509, roughness: 0.62, metalness: 0.05 });
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.74, 0.28, 22), woodMat);
    pod.position.y = 0.14; pod.receiveShadow = true; G.add(pod);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.022, 6, 28), pal.gold);
    rim.position.y = 0.285; rim.rotation.x = Math.PI / 2; G.add(rim);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.82, 0.05, 22), woodMat);
    base.position.y = 0.025; G.add(base);

    const ch = buildCharacter('violin', pal, 1, { bare: true });
    ch.root.position.y = 0.28;
    ch.root.scale.setScalar(1.46);
    ch.root.rotation.y = 0;                // 객석에 등을 보이고 단원을 마주본다
    G.add(ch.root);
    this.maestro = ch;

    // 지휘봉 — 오른손에 붙여 팔을 따라 움직인다
    const baton = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0035, 0.56, 6),
      new THREE.MeshStandardMaterial({ color: 0xf7f1e0, roughness: 0.35, emissive: 0x2a2418 }));
    stick.position.y = 0.28; baton.add(stick);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.10, 8), pal.black);
    grip.position.y = 0.03; baton.add(grip);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xfff6d6, emissive: 0xffcf74, emissiveIntensity: 3.0 }));
    tip.position.y = 0.57; baton.add(tip);
    baton.rotation.set(-0.55, 0, -0.10);
    baton.position.set(0, -0.30, 0.02);
    ch.foreR.add(baton);
    this.baton = baton; this.batonTip = tip;

    // 지휘자 스포트라이트 + 발밑 글로우
    const glow = new THREE.PointLight(0xffd9a0, 2.0, 5.5, 2);
    glow.position.set(0.2, 2.1, 0.5); G.add(glow);
    this.conductorGlow = glow;
    const halo = new THREE.Mesh(new THREE.CircleGeometry(1.15, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = 0.30; G.add(halo);
    this.conductorHalo = halo;

    const coneGeo = new THREE.ConeGeometry(1.15, 9.5, 18, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xffe6b8, transparent: true, opacity: 0.055, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(0, 5.0, 0.1); G.add(cone);
    this.conductorCone = cone;

    this.maestroPh = 0; this.maestroPeriod = 0.62; this.maestroBeatIdx = 0; this.maestroBeats = 4;
  }

  _audience() { /* 좌석 인원은 _seats에서 처리 */ }

  _effects() {
    // 음표 스프라이트 풀
    this.noteTex = [noteTexture('♪'), noteTexture('♫'), noteTexture('♩')];
    this.notePool = [];
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.noteTex[i % 3], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const sp = new THREE.Sprite(mat);
      sp.scale.setScalar(0.5); sp.visible = false;
      this.scene.add(sp);
      this.notePool.push({ sp, life: 0, max: 1, vy: 0, vx: 0 });
    }
    // 빛 파동 링
    this.ringPool = [];
    const ringGeo = new THREE.RingGeometry(0.45, 0.6, 32);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      const m = new THREE.Mesh(ringGeo, mat);
      m.rotation.x = -Math.PI / 2; m.visible = false;
      this.scene.add(m);
      this.ringPool.push({ m, life: 0, max: 1 });
    }
    // 반짝이(먼지)
    const N = 320;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = Math.random() * 14;
      pos[i * 3 + 2] = -Math.random() * 22 + 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(geo, new THREE.PointsMaterial({ map: radialTexture(), size: 0.16, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffdca8 }));
    this.scene.add(dust); this.dust = dust;
    // 스포트라이트 콘 (파트별)
    this.cones = new Map();
  }

  /* ── 무대 위 단원 배치 ──────────────────────────────────────────
     직사각 본 무대의 계단마다 한 줄씩, 파트 블록을 악기 폭만큼 떼어
     왼→오로 나눈다. 블록 폭의 합이 무대 폭을 넘으면 이웃한 단으로 옮겨
     어떤 편성에서도 악기·단원이 서로 겹치지 않는다. */
  _layout(list) {
    const halfLimit = STAGE.halfW - STAGE.rim;          // 좌우 배치 한계
    const width = (arr) => arr.reduce((a, q) => a + q.members * q.w, 0) + Math.max(0, arr.length - 1) * PART_GAP;

    const tiers = [[], [], [], []];
    list.forEach(p => {
      const conf = SLOT[p.id];
      if (!p.unlocked || !p.members || !conf) return;
      if (PART_BY_ID[p.id] && PART_BY_ID[p.id].chorus) return;
      tiers[conf[0]].push({ id: p.id, members: Math.min(p.members, 12), w: conf[1], ord: conf[2] });
    });

    // 넘치는 단은 가장 넓은 블록부터 여유 있는 이웃 단으로 내려보낸다
    for (let pass = 0; pass < 8; pass++) {
      let moved = false;
      for (let t = 0; t < tiers.length; t++) {
        let guard = 0;
        while (width(tiers[t]) > halfLimit * 2 && tiers[t].length > 1 && guard++ < 24) {
          const cand = tiers[t].slice().sort((a, b) => b.members * b.w - a.members * a.w);
          let done = false;
          for (const c of cand) {
            for (const nt of [t - 1, t + 1, t - 2, t + 2]) {
              if (nt < 0 || nt >= tiers.length) continue;
              if (width(tiers[nt]) + c.members * c.w + (tiers[nt].length ? PART_GAP : 0) <= halfLimit * 2) {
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
      const total = width(arr);
      let x = -total / 2;
      const tier = TIERS[t];
      arr.forEach(q => {
        const pos = [];
        for (let i = 0; i < q.members; i++) {
          const px = x + (i + 0.5) * q.w;
          // 가장자리로 갈수록 아주 살짝 뒤로 — 자연스러운 부채꼴 오케스트라 배치
          const zoff = Math.min(0.5, Math.abs(px) * 0.038);
          pos.push({ x: px, y: tier.y, z: tier.z - 0 + zoff, ang: 0, ring: t });
        }
        out.set(q.id, pos);
        x += q.members * q.w + PART_GAP;
      });
    });
    return out;
  }

  syncParts(list) {
    if (!this.ready) return;
    const layout = this._layout(list);
    list.forEach(p => {
      const def = PART_BY_ID[p.id];
      let entry = this.parts.get(p.id);
      const want = p.unlocked ? p.members : 0;
      if (!entry) {
        entry = { def, chars: [], group: new THREE.Group(), count: 0, glow: 0, cone: null };
        this.scene.add(entry.group);
        this.parts.set(p.id, entry);
      }
      while (entry.count < want) {
        const c = buildCharacter(p.id, this.pal, entry.count);
        entry.group.add(c.root);
        entry.chars.push(c);
        entry.count++;
      }
      while (entry.count > want) {
        const c = entry.chars.pop(); entry.group.remove(c.root); entry.count--;
      }
      entry.part = p;
      const spots = (def.chorus ? this.choirSlots() : layout.get(p.id)) || [];
      entry.chars.forEach((c, i) => {
        const s = spots[i] || spots[spots.length - 1];
        if (!s) return;
        c.root.position.set(s.x, s.y, s.z);
        const dx = 0 - s.x, dz = CONDUCTOR_Z - s.z;
        c.root.rotation.y = Math.atan2(dx, dz);
        const sc = def.id === 'piano' ? 1.06 : (def.chorus ? 1.16 : 1.24);
        c.root.scale.setScalar(sc);
        c.homeX = s.x; c.homeZ = s.z; c.homeY = s.y;
      });
      // 스포트라이트 콘: 파트 블록의 중심 위
      if (want > 0 && entry.chars.length) {
        let cx = 0, cz = 0, cy = 0;
        entry.chars.forEach(c => { cx += c.homeX; cz += c.homeZ; cy += c.homeY; });
        const n = entry.chars.length;
        cx /= n; cz /= n; cy /= n;
        if (!entry.cone) {
          const coneGeo = new THREE.ConeGeometry(1.5, 13, 18, 1, true);
          const coneMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
          entry.cone = new THREE.Mesh(coneGeo, coneMat);
          this.scene.add(entry.cone);
        }
        entry.cone.position.set(cx, cy + 6.2, cz + 0.4);
        const spread = 0.7 + Math.min(1.5, n * 0.12);
        entry.cone.scale.set(spread, 1, spread);
      }
      if (entry.cone) entry.cone.visible = want > 0;
    });
  }

  setActive(partId, active) {
    const e = this.parts.get(partId);
    if (e) e.active = active;
  }

  note(partId, vel) {
    const e = this.parts.get(partId);
    if (!e || !e.chars.length) return;
    e.glow = Math.min(1, e.glow + 0.55);
    const c = e.chars[Math.floor(Math.random() * e.chars.length)];
    c.pulse = 1;
    if (Math.random() < 0.85) this._spawnNote(c, vel, e.def);
    if (Math.random() < 0.34) this._spawnRing(c, e.def);
  }

  _spawnNote(c, vel, def) {
    const slot = this.notePool.find(n => n.life <= 0);
    if (!slot) return;
    const p = new THREE.Vector3();
    c.head.getWorldPosition(p);
    slot.sp.position.set(p.x + (Math.random() - 0.5) * 0.4, p.y + 0.35, p.z + 0.25);
    slot.sp.material.color.set(def.color);
    slot.sp.material.opacity = 0.9;
    slot.sp.visible = true;
    slot.sp.scale.setScalar(0.28 + vel * 0.34);
    slot.life = slot.max = 1.6 + Math.random() * 0.9;
    slot.vy = 0.55 + Math.random() * 0.5;
    slot.vx = (Math.random() - 0.5) * 0.35;
  }

  _spawnRing(c, def) {
    const slot = this.ringPool.find(r => r.life <= 0);
    if (!slot) return;
    const p = new THREE.Vector3();
    c.root.getWorldPosition(p);
    slot.m.position.set(p.x, p.y + 0.5, p.z);
    slot.m.material.color.set(def.color);
    slot.m.material.opacity = 0.5;
    slot.m.visible = true;
    slot.m.scale.setScalar(0.4);
    slot.life = slot.max = 1.1;
  }

  beat(strength = 1, beatIdx = null, beats = null) {
    this.beatPhase = 1;
    this.glowPulse = Math.max(this.glowPulse || 0, strength);
    // 지휘자 손짓을 실제 박에 맞춘다
    this.maestroPh = 0;
    if (beatIdx != null) this.maestroBeatIdx = beatIdx;
    if (beats != null) this.maestroBeats = beats;
    // 편성이 클수록 박마다 퍼지는 빛 파동이 많아진다
    const n = 1 + Math.round((this.grand || 0) * 3);
    if (this.playing) for (let i = 0; i < n; i++) this._spawnBeatRing(i, n);
  }

  _spawnBeatRing(i, n) {
    const slot = this.ringPool.find(r => r.life <= 0);
    if (!slot) return;
    const ang = (i / n) * Math.PI * 2;
    const rad = 2.4 + (this.grand || 0) * 3.6;
    slot.m.position.set(Math.cos(ang) * rad * 0.8, STAGE.deck + 0.08 + (this.grand || 0) * 0.5, -6.4 - Math.sin(ang) * 1.6);
    slot.m.material.color.set(i % 2 ? 0xffe6b0 : 0xffd58a);
    slot.m.material.opacity = 0.30 + (this.grand || 0) * 0.22;
    slot.m.visible = true;
    slot.m.scale.setScalar(0.5);
    slot.life = slot.max = 1.2 + (this.grand || 0) * 0.5;
  }

  setBpm(bpm) { this.maestroPeriod = 60 / clamp(bpm || 96, 40, 200); }

  setDynamics(v) { this.dyn = clamp(v, 0, 1); }

  /* 편성 규모 → 무대 연출 강도 (0~1) */
  setEnsemble(count, members) {
    this.ensCount = count; this.ensMembers = members;
    const c = clamp((count - 3) / 13, 0, 1);
    const m = clamp((members - 5) / 32, 0, 1);
    this.grand = clamp(c * 0.55 + m * 0.45, 0, 1);
    if (this.seatMeshes) {
      // 편성이 클수록 객석도 더 채워진다
      const want = 0.55 + this.grand * 0.45;
      if (this.audienceFill !== want) {
        this.audienceFill = want;
        if (this.dust) this.dust.material.size = 0.14 + this.grand * 0.1;
      }
    }
  }

  setHall(level) { if (!this.ready) return; this._hall(level); this._hallLevel = level; }

  setHeat(h) { this.heat = clamp(h, 0, 1); }

  setPlaying(p) { this.playing = p; if (p) this.maestroPh = 0; }

  applaud() {
    this.applauseT = 1.6;
    if (this.audioHook) this.audioHook();
  }

  /* 주어진 점들이 화면 안에 모두 들어오는 카메라 거리(수치 탐색) */
  _fitPoints(pts, target, dir, margin = 1.0) {
    const cam = this.camera;
    const v = new THREE.Vector3();
    const test = (d) => {
      cam.position.copy(target).addScaledVector(dir, d);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      let m = 0;
      for (const p of pts) { v.copy(p).project(cam); m = Math.max(m, Math.abs(v.x), Math.abs(v.y)); }
      return m;
    };
    let lo = 5, hi = 78;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      if (test(mid) > margin) lo = mid; else hi = mid;
    }
    return hi;
  }

  setView(kind, immediate) {
    if (!this.orbit) return;
    const T = new THREE.Vector3();
    const dir = new THREE.Vector3();
    let dist = 0;
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    if (kind === 'audience') {
      // 객석 뒤쪽에서 — 무대 전체 + 돌출 무대 위 지휘자 + 앞쪽 객석
      T.set(0, 2.6, -9.8);
      dir.set(0, 0.45, -0.89).normalize();
      const pts = [
        P(-STAGE.halfW - 0.4, 0.3, STAGE.front), P(STAGE.halfW + 0.4, 0.3, STAGE.front),
        P(-STAGE.halfW - 0.4, 0.3, STAGE.back), P(STAGE.halfW + 0.4, 0.3, STAGE.back),
        P(0, 5.5, -1.9), P(-3.6, 2.2, CONDUCTOR_Z), P(3.6, 2.2, CONDUCTOR_Z),
        P(-9.6, 0.1, -17.0), P(9.6, 0.1, -17.0),
      ];
      dist = this._fitPoints(pts, T, dir, 0.985);
    } else if (kind === 'over') {
      // 조감 — 4단 + 합창단석 + 지휘자 + 객석 앞줄까지 한눈에
      T.set(0, 1.6, -9.6);
      dir.set(0, 0.80, -0.60).normalize();
      const pts = [
        P(-STAGE.halfW - 0.4, 0.3, STAGE.front), P(STAGE.halfW + 0.4, 0.3, STAGE.front),
        P(-STAGE.halfW - 0.4, 0.3, STAGE.back), P(STAGE.halfW + 0.4, 0.3, STAGE.back),
        P(0, 5.5, -1.9), P(-9.6, 0.1, -17.0), P(9.6, 0.1, -17.0), P(0, 0.1, -18.8),
        P(-9.6, 0.1, -20.0), P(9.6, 0.1, -20.0),
      ];
      dist = this._fitPoints(pts, T, dir, 0.97);
    } else if (kind === 'stage') {
      // 무대 — 지휘자 어깨 너머로 악기·연주 자세를 가까이
      T.set(0, 2.0, -6.0);
      dir.set(0.20, 0.30, -0.93).normalize();
      dist = 17.5;
    } else return;
    const pos = T.clone().addScaledVector(dir, dist);
    this.orbit.setFrom(pos, T);
    if (immediate) { this.orbit.snap(); this.orbit.update(0.016); this.renderer.render(this.scene, this.camera); }
  }

  resize() {
    if (!this.renderer) return;
    const c = this.canvas.parentElement;
    const w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.vw = w; this.vh = h;
  }

  _frame() {
    const raw = this.clock ? this.clock.getDelta() : 0.016;
    this.frames = (this.frames || 0) + 1;
    this.fpsT = (this.fpsT || 0) + raw;
    if (this.fpsT > 1) { this.fps = this.frames / this.fpsT; this.frames = 0; this.fpsT = 0; }
    const dt = Math.min(0.05, raw);
    this.time += dt;
    // 성능 자동 조절: 프레임이 무거우면 해상도·그림자를 낮춘다
    if (!this.degraded) {
      this.slowFrames = (this.slowFrames || 0) + (raw > 0.033 ? 1 : -0.5);
      if (this.slowFrames > 26) {
        this.degraded = true;
        this.renderer.setPixelRatio(1);
        this.renderer.shadowMap.enabled = false;
        this.renderer.shadowMap.needsUpdate = true;
        this.scene.traverse(o => { if (o.isLight && o.shadow) o.castShadow = false; });
        this.resize();
      }
    }
    const t = this.time;
    if (this.orbit) this.orbit.update(dt);

    // 박자/열기에 따른 조명
    if (this.beatPhase > 0) this.beatPhase = Math.max(0, this.beatPhase - dt * 3.2);
    this.glowPulse = Math.max(0, (this.glowPulse || 0) - dt * 2.2);
    if (this.keyLight) this.keyLight.intensity = 96 + this.heat * 46 + Math.sin(t * 1.6) * 5;

    // ── 지휘자: 4박자의 실제 지휘 패턴 (내려-안-밖-올려) + 왼손 표현 ──
    if (this.maestro) {
      const ch = this.maestro;
      const period = this.maestroPeriod || 0.62;
      this.maestroPh += dt;
      let ph = this.maestroPh / period;
      if (ph > 1.6) ph = 1.6;
      const dyn = this.dyn == null ? 0.6 : this.dyn;
      const playing = this.playing;
      const amp = (playing ? 1 : 0.34) * (0.55 + dyn * 0.9);
      // 박마다 오른손 궤적 — 아래(이크투스)→안→밖→위
      const beats = (this.maestroBeats || 4) === 3 ? 3 : (this.maestroBeats === 2 ? 2 : 4);
      const PATHS = {
        4: [[-0.62, 0.02, 0.10], [-0.30, 0.20, -0.06], [-0.34, -0.20, 0.05], [0.16, 0.02, -0.04]],
        3: [[-0.60, 0.02, 0.10], [-0.22, -0.22, 0.02], [0.12, 0.16, -0.05]],
        2: [[-0.56, 0.04, 0.08], [0.10, -0.02, -0.04]],
      };
      const path = PATHS[beats] || PATHS[4];
      const idx = clamp(this.maestroBeatIdx | 0, 0, path.length - 1);
      const nxt = path[(idx + 1) % path.length];
      const cur = path[idx];
      // 이크투스는 빠르게 꺾고, 그 뒤는 천천히 정점으로 — ease-out 보간
      const p = clamp(ph, 0, 1);
      const ease = 1 - Math.pow(1 - p, 2.3);
      const lerp = (a, b) => a + (b - a) * ease;
      // 손목 유연성 — 목표 자세로 서서히 따라간다(급하게 튀지 않게)
      const tgtX = lerp(cur[0], nxt[0]) * amp;
      const tgtY = lerp(cur[1], nxt[1]) * amp;
      const tgtZ = lerp(cur[2], nxt[2]) * amp;
      const k = 1 - Math.exp(-dt * 12);
      const mR = ch._cR || (ch._cR = { x: tgtX, y: tgtY, z: tgtZ });
      mR.x += (tgtX - mR.x) * k; mR.y += (tgtY - mR.y) * k; mR.z += (tgtZ - mR.z) * k;
      ch.armR.quaternion.copy(ch.armR.userData.base).multiply(_q.setFromEuler(_e.set(mR.x, mR.y, mR.z)));
      // 오른팔 팔꿈치: 이크투스에서 살짝 펴지고 올라갈 때 접힌다
      const wR = -0.30 * amp * (1 - ease * 0.55) - mR.x * 0.22;
      ch.foreR.quaternion.copy(ch.foreR.userData.base).multiply(_q.setFromEuler(_e.set(wR, 0, mR.z * 0.35)));
      // 왼손: 감정 유도 — 크레센도에서 천천히 열리며 떠오른다
      const lT = t + 0.6;
      const lX = (-0.24 + Math.sin(lT * 0.9) * 0.10 + dyn * 0.22) * amp;
      const lY = (Math.sin(lT * 0.55) * 0.16 + (playing ? 0.04 : 0)) * amp;
      const lZ = (0.16 + Math.cos(lT * 0.7) * 0.06 + dyn * 0.10) * amp;
      const mL = ch._cL || (ch._cL = { x: lX, y: lY, z: lZ });
      mL.x += (lX - mL.x) * k; mL.y += (lY - mL.y) * k; mL.z += (lZ - mL.z) * k;
      ch.armL.quaternion.copy(ch.armL.userData.base).multiply(_q.setFromEuler(_e.set(mL.x, mL.y, mL.z)));
      if (ch.foreL) ch.foreL.quaternion.copy(ch.foreL.userData.base).multiply(_q.setFromEuler(_e.set(-0.18 * amp + Math.sin(t * 0.8) * 0.06 * amp, 0, 0)));
      // 상체 — 손이 가는 쪽으로 살짝 돌고 기운다
      const bY = (mR.y * 0.55 - 0.04) + Math.sin(t * 0.35) * 0.03 * amp;
      const bZ = (-mR.z * 0.22) + Math.sin(t * 0.5) * 0.015 * amp;
      const mb = ch._cB || (ch._cB = { y: bY, z: bZ });
      mb.y += (bY - mb.y) * k * 0.6; mb.z += (bZ - mb.z) * k * 0.6;
      ch.body.rotation.y = mb.y;
      ch.body.rotation.z = mb.z;
      ch.body.position.y = Math.sin(t * 1.4) * 0.010 * amp + (playing ? Math.sin(this.maestroPh / period * Math.PI) * 0.012 * amp : 0);
      // 고개 — 손끝을 따라간다
      const hY = clamp(mR.y * 1.2, -0.3, 0.3) + Math.sin(t * 0.27) * 0.10 * amp;
      const hX = -0.05 - mR.x * 0.10 + Math.sin(t * 0.61) * 0.025 * amp;
      const mh = ch._cH || (ch._cH = { x: hX, y: hY });
      mh.x += (hX - mh.x) * k * 0.7; mh.y += (hY - mh.y) * k * 0.7;
      ch.head.rotation.x = mh.x; ch.head.rotation.y = mh.y;
      if (this.batonTip) {
        this.batonTip.material.emissiveIntensity = 2.2 + this.beatPhase * 3.4 + amp * 0.6;
      }
      if (this.conductorGlow) {
        this.conductorGlow.intensity = 1.6 + amp * 1.4 + this.beatPhase * 2.2;
      }
      if (this.conductorHalo) {
        this.conductorHalo.material.opacity = 0.06 + amp * 0.10 + this.beatPhase * 0.08;
        this.conductorHalo.scale.setScalar(1 + this.beatPhase * 0.06);
      }
      if (this.conductorCone) {
        this.conductorCone.material.opacity = 0.035 + (this.heat || 0) * 0.06 + this.beatPhase * 0.02;
      }
    }

    // ── 무대 웅장함: 편성이 클수록 조명·먼지·빛 파동이 화려해진다 ──
    const grand = this.grand == null ? 0.25 : this.grand;
    if (this.chandelierLights) {
      this.chandelierLights.forEach((l, i) => {
        l.intensity = 7 + grand * 9 + Math.sin(t * 1.1 + i) * 1.2;
      });
    }
    if (this.keyLight) this.keyLight.intensity = 92 + this.heat * 40 + grand * 34 + Math.sin(t * 1.6) * 5;
    if (this.dust) this.dust.material.opacity = 0.32 + grand * 0.5;

    // 단원 애니메이션
    this.parts.forEach((e, id) => {
      e.glow = Math.max(0, e.glow - dt * 1.4);
      const soloed = e.part && (e.part.solo || e.part.boost > 1);
      if (e.cone) {
        const target = (e.part && e.part.on && e.chars.length) ? (soloed ? 0.9 : 0.16 + grand * 0.14) : 0;
        e.cone.material.opacity += (target * 0.055 - e.cone.material.opacity) * dt * 3;
        e.cone.rotation.y = t * 0.2;
      }
      e.chars.forEach((c) => {
        const ph = c.phase;
        c.pulse = Math.max(0, (c.pulse || 0) - dt * 2.6);
        const pul = c.pulse || 0;
        const amp = 0.5 + pul;
        c.body.position.y = Math.sin(t * 2.1 + ph) * 0.010 * amp;
        c.body.rotation.z = Math.sin(t * 1.5 + ph) * 0.018;
        c.body.rotation.x = 0;
        let ax = 0, ay = 0, az = 0, fx = 0, bx = 0, by = 0, bz = 0, fly = 0;
        const bp = this.maestroPeriod || 0.62;
        switch (c.style) {
          case 'bow': {
            // 현악기 — 활이 현을 '가로질러' 왔다갔다 긋는다.
            // 활은 악기에 붙어 있어 몸통을 뚫지 않고, 이동 축은 활의 길이 방향(악기 로컬 ±Y).
            const stroke = Math.sin(t * (Math.PI / (bp * 1.9)) + ph);
            const bowLift = Math.sin(t * (Math.PI / (bp * 3.8)) + ph * 1.7);
            if (c.inst && c.inst.bow) {
              const bw = c.inst.bow;
              if (c.inst.bowStroke) c.inst.bowStroke(stroke);
              else bw.position.y = (bw.userData.by0 || 0) + stroke * 0.10;
              // 활 자체는 아주 조금만 돌려 긋는 결을 준다(축 이동을 해치지 않을 만큼만)
              bw.quaternion.copy(bw.userData.q0 || bw.quaternion)
                .multiply(_q.setFromEuler(_e.set(stroke * 0.008, 0, stroke * 0.004 + bowLift * 0.003)));
            }
            // 오른팔은 활 손잡이를 따라 IK로 이미 같이 움직인다 — 여기서는 어깨의 결만
            ax = Math.sin(t * 1.3 + ph) * 0.025;
            c.body.rotation.z = Math.sin(t * 0.9 + ph) * 0.03 + stroke * 0.010;
            c.body.rotation.y = Math.sin(t * 0.42 + ph) * 0.035 + stroke * 0.020;
            c.head.rotation.y = Math.sin(t * 0.37 + ph) * 0.05 + stroke * 0.02;
            break;
          }
          case 'wind': {
            // 관악기 — 숨을 모아 불 때 상체가 살짝 앞으로, 길게 부는 동안 호흡이 흔들린다
            const breath = Math.sin(t * 1.9 + ph);
            c.head.rotation.x = -0.05 + breath * 0.03 + pul * 0.03;
            c.body.rotation.x = breath * 0.012 + pul * 0.02;
            c.body.rotation.z = Math.sin(t * 0.6 + ph) * 0.025;
            c.body.scale.y = 1 + breath * 0.004 + pul * 0.006;
            ax = Math.sin(t * 1.5 + ph) * 0.03 - pul * 0.04;
            bx = Math.sin(t * 1.7 + ph + 0.9) * 0.03;
            ay = Math.sin(t * 0.8 + ph) * 0.03;
            break;
          }
          case 'brass': {
            // 금관 — 악센트마다 벨을 살짝 쳐들고, 힘을 실을 때 뒤로 젖힌다
            ax = -pul * 0.16 + Math.sin(t * 2.2 + ph) * 0.025;
            az = pul * 0.05;
            c.head.rotation.x = -0.06 - pul * 0.05;
            c.body.rotation.x = -pul * 0.035 + Math.sin(t * 1.3 + ph) * 0.01;
            c.body.rotation.z = Math.sin(t * 0.7 + ph) * 0.02;
            break;
          }
          case 'strike': {
            // 팀파니 — 왼손/오른손 교대 타격
            const alt = ((this.maestroBeatIdx | 0) % 2) === 0;
            const hit = Math.pow(clamp(this.beatPhase || 0, 0, 1), 1.6);
            if (alt) { bx = -hit * 0.42; by = hit * 0.06; }
            else { ax = -hit * 0.42; ay = -hit * 0.06; }
            c.body.rotation.z = (alt ? -1 : 1) * hit * 0.03;
            c.head.rotation.x = hit * 0.06;
            break;
          }
          case 'pluck': {
            // 하프 — 두 손이 번갈아 줄을 뜯는다(아르페지오 물결)
            const w1 = Math.sin(t * (Math.PI / (bp * 0.9)) + ph);
            const w2 = Math.sin(t * (Math.PI / (bp * 0.9)) + ph + Math.PI);
            az = w1 * 0.10 * (0.5 + pul);
            bz = w2 * 0.10 * (0.5 + pul);
            fx = Math.max(0, w1) * 0.12; bx = Math.max(0, -w2) * 0.12;
            c.body.rotation.z = Math.sin(t * 0.8 + ph) * 0.03;
            c.body.rotation.y = Math.sin(t * 0.45 + ph) * 0.04;
            c.head.rotation.x = -0.10 + Math.sin(t * 1.4 + ph) * 0.03;
            break;
          }
          case 'keys': {
            // 피아노 — 양손이 다른 리듬으로 건반을 오간다
            ax = Math.sin(t * 3.1 + ph) * 0.06 - pul * 0.05;
            bx = Math.sin(t * 3.4 + ph + 1.9) * 0.06 - pul * 0.04;
            ay = pul * 0.05; by = -pul * 0.05;
            c.body.rotation.z = Math.sin(t * 1.2 + ph) * 0.025;
            c.head.rotation.x = -0.08 + Math.sin(t * 0.9 + ph) * 0.02;
            break;
          }
          case 'squeeze':
            az = pul * 0.20; bz = -pul * 0.20;
            if (c.inst.chook) c.inst.chook.rotation.z = Math.sin(t * 11) * 0.10 * (0.2 + pul);
            break;
          case 'ting':
            bx = -pul * 0.55; by = pul * 0.2;
            break;
          case 'choir':
            c.head.rotation.x = -0.22 + Math.sin(t * 4.6 + ph) * 0.06;
            c.body.rotation.x = Math.sin(t * 2.2 + ph) * 0.02;
            c.body.scale.y = 1 + Math.sin(t * 4.8 + ph) * 0.005;
            break;
          case 'sing': {
            // 합창단 — 감정을 싣고 좌우로 크게 살랑거린다
            const sway = Math.sin(t * 1.15 + ph);
            c.head.rotation.x = -0.14 + Math.sin(t * 2.4 + ph) * 0.05 + pul * 0.06;
            c.head.rotation.y = sway * 0.10;
            c.head.rotation.z = sway * 0.06;
            c.body.rotation.x = Math.sin(t * 1.7 + ph) * 0.018 - pul * 0.03;
            c.body.rotation.z = sway * 0.055;
            c.body.rotation.y = Math.sin(t * 0.6 + ph) * 0.04;
            c.body.scale.y = 1 + Math.sin(t * 3.2 + ph) * 0.006 + pul * 0.008;
            if (c.mouth) {
              const open = 0.45 + 0.55 * Math.max(pul, this.playing ? 0.35 + 0.3 * Math.sin(t * 9 + ph) : 0.15);
              c.mouth.scale.set(1.05, 0.35 + open * 0.9, 0.5);
            }
            break;
          }
          default: break;
        }
        c.armR.quaternion.copy(c.armR.userData.base).multiply(_q.setFromEuler(_e.set(ax, ay, az)));
        c.armL.quaternion.copy(c.armL.userData.base).multiply(_q.setFromEuler(_e.set(bx, by, bz)));
        if (fx) c.foreR.quaternion.copy(c.foreR.userData.base).multiply(_q.setFromEuler(_e.set(fx, 0, 0)));
        if (fly) c.foreL.quaternion.copy(c.foreL.userData.base).multiply(_q.setFromEuler(_e.set(fly, 0, 0)));
      });
      if (e.def.id === 'fanchoir' && e.chars.length) {
        e.chars.forEach(c => { if (c.inst.blades) c.inst.blades.rotation.z += dt * (2 + e.glow * 8); });
      }
    });

    // 음표/링 업데이트
    this.notePool.forEach(n => {
      if (n.life <= 0) return;
      n.life -= dt;
      n.sp.position.y += n.vy * dt;
      n.sp.position.x += n.vx * dt;
      const p = n.life / n.max;
      n.sp.material.opacity = Math.max(0, Math.min(1, p * 1.4)) * 0.9;
      if (n.life <= 0) n.sp.visible = false;
    });
    this.ringPool.forEach(r => {
      if (r.life <= 0) return;
      r.life -= dt;
      const p = 1 - r.life / r.max;
      r.m.scale.setScalar(0.4 + p * 3.2);
      r.m.material.opacity = Math.max(0, 0.45 * (1 - p));
      if (r.life <= 0) r.m.visible = false;
    });
    if (this.seatMeshes && (this.audienceAll && this.audienceAll.length)) {
      // 모바일 부담을 줄이려 30Hz 정도로만 갱신
      this._audT = (this._audT || 0) + dt;
      if (this._audT > 0.033) { this._audT = 0; this._poseAudience(t, false); }
    }
    // 거리 LOD — 멀리 있는 단원의 작은 소품(신발·악보대)은 그리지 않는다
    this._lodT = (this._lodT || 0) + dt;
    if (this._lodT > 0.25) {
      this._lodT = 0;
      const cp = this.camera.position;
      this.parts.forEach(e => e.chars.forEach(c => {
        if (!c.small || !c.small.length) return;
        const d = Math.hypot((c.homeX || 0) - cp.x, (c.homeZ || 0) - cp.z);
        const vis = d < 15;
        for (let k = 0; k < c.small.length; k++) if (c.small[k].visible !== vis) c.small[k].visible = vis;
      }));
    }
    if (this.dust) this.dust.rotation.y = t * 0.02;
    if (this.applauseT > 0) this.applauseT -= dt;

    this.renderer.render(this.scene, this.camera);
  }
}
