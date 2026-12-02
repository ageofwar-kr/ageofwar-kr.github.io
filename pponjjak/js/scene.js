/* ===== 뽕짝연주단 v1.1 — scene.js =====
   Three.js 콘서트홀 · 넓은 직사각 계단식 본 무대 + 가운데 둥근 돌출 무대 ·
   무대 앞 통로로 분리된 직사각 객석 · 3D 단원 · 조명/이펙트 · 카메라 */
import * as THREE from './three.module.js?v=1.2';
import { PART_BY_ID, PARTS } from './data.js?v=1.2';
import { makePalette, buildCharacter } from './model.js?v=1.2';
import {
  STAGE, TIERS, STAGE_STEPS, SLOT, PART_GAP, CONDUCTOR_Z, computeLayout,
} from './layout.js?v=1.2';
const D2R = Math.PI / 180;
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m4 = new THREE.Matrix4();
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();
const _v3d = new THREE.Vector3();
const _sv3 = new THREE.Vector3(1, 1, 1);
const _qa = new THREE.Quaternion();
const _ea = new THREE.Euler();
const _UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ── 콘서트홀 치수 · 배치 ──────────────────────────────────────
   원재님 스케치 그대로: 위쪽에 넓고 당당한 직사각 본 무대,
   그 앞 가운데로 부드럽게 이어 둥근 돌출 무대(에이프런),
   아래쪽에 통로 간격을 두고 깔끔하게 분리된 객석.
   v2.2: 파트가 22개로 늘어 무대 폭·깊이와 단 수를 넓혔다.
   치수와 배치 계산은 layout.js(순수 모듈)에 있고, 여기서는 그대로 쓴다. */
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

  /* ═══════════════ 공연장 5단계 ═══════════════
     theme: tent(읍내 장터 천막) → bus(관광버스 네온) → cabaret(밤무대 카바레)
            → festival(전국노래자랑 특설무대) → dome(돔 트로트 콘서트홀)
     모든 무대에 회전하는 미러볼·네온사인·스포트라이트가 있고, 등급이 오를수록
     미러볼이 커지고 조명·레이저·객석 규모가 늘어난다. */
  _hall(level) {
    const L = clamp(level, 0, 4);
    const looks = [
      { style: 'tent', wall: 0x3a2a18, gold: 0xd9a04e, bulb: 0xffc46a, neon: 0xff8a3c, seats: 4, bg: 0x120c14 },
      { style: 'bus', wall: 0x1a1230, gold: 0xf0c766, bulb: 0xff6ad5, neon: 0x62f0ff, seats: 6, bg: 0x0a0718 },
      { style: 'cabaret', wall: 0x3a0c20, gold: 0xe6c063, bulb: 0xffd08a, neon: 0xff4fa8, seats: 8, bg: 0x12060e },
      { style: 'festival', wall: 0x2a1a3c, gold: 0xffd873, bulb: 0xfff0c0, neon: 0xff9a3c, seats: 10, bg: 0x0b0a1c },
      { style: 'dome', wall: 0x141826, gold: 0xcfd8ea, bulb: 0xd8e6ff, neon: 0x8a6bff, seats: 12, bg: 0x05060c },
    ];
    const look = (this.hallLook = looks[L]);
    const theme = (this.hallStyle = look.style);
    this.scene.background = new THREE.Color(look.bg);
    this.scene.fog = new THREE.FogExp2(look.bg, L >= 3 ? 0.009 : 0.012);

    if (this.hallGroup) {
      this.scene.remove(this.hallGroup);
      this.hallGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      (this.hallTex || []).forEach(t => { try { t.dispose(); } catch (e) { } });
      this.hallTex = [];
      this.hallGroup = null;
    }
    const G = new THREE.Group(); this.hallGroup = G; this.scene.add(G);
    const gold = new THREE.MeshStandardMaterial({ color: look.gold, metalness: 0.95, roughness: 0.28 });
    const neonMat = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 3.2, roughness: 0.3, metalness: 0.0 });
    const velvet = (c) => new THREE.MeshStandardMaterial({ map: velvetTexture(c), color: 0xffffff, roughness: 0.94, side: THREE.BackSide });

    /* 바닥 — 장터는 흙바닥, 나머지는 쇼 무대 마룻바닥/카펫 */
    const floorTex = theme === 'tent' ? carpetTexture() : woodTexture();
    const floor = new THREE.Mesh(new THREE.CircleGeometry(34, 56),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95, color: theme === 'tent' ? 0x8a6a48 : 0xffffff }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.02, -5); floor.receiveShadow = true; G.add(floor);

    /* 외곽 벽 — 천막은 따뜻한 캔버스, 카바레는 벨벳, 돔은 어두운 아레나 */
    const wallColor = theme === 'tent' ? '#6a4a2a' : theme === 'cabaret' ? '#4a0c1e' : theme === 'bus' ? '#150f2c' : theme === 'festival' ? '#241634' : '#12161f';
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 30, 56, 1, true, 0, Math.PI * 2),
      theme === 'tent'
        ? new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.95, side: THREE.BackSide })
        : velvet(wallColor));
    wall.position.set(0, 13, -5); G.add(wall);

    /* 무대 뒤 배경 — 테마별 */
    this._venueBackdrop(G, look, theme, gold, neonMat);

    /* 무대 앞 프로시니엄 아치(장터는 나무 기둥, 돔은 철골 트러스) */
    this._venueFrame(G, look, theme, gold, neonMat);

    /* 미러볼 — 등급이 오를수록 커진다 */
    this._mirrorBall(L, look, G);

    /* 네온사인 */
    this._neonSet(G, look, theme, L);

    /* 스포트라이트 랙 */
    this._spotRig(G, look, theme, L);

    /* 테마 소품 */
    if (theme === 'tent') this._tentDecor(G, look);
    if (theme === 'bus') this._busDecor(G, look, neonMat);
    if (theme === 'cabaret') this._cabaretDecor(G, look, gold);
    if (theme === 'festival') this._festivalDecor(G, look, gold);
    if (theme === 'dome') this._domeDecor(G, look, neonMat);

    /* 관객석 */
    this._seats(look.seats, look);

    /* 홀 조명(샹들리에 대신 무대 조명) */
    this.chandelierLights = [];
    const rows = theme === 'dome' ? 4 : theme === 'tent' ? 1 : 2;
    for (let i = 0; i < rows; i++) {
      const x = (i - (rows - 1) / 2) * 8.2;
      const pl = new THREE.PointLight(look.bulb, 10 + L * 3, 34, 1.8);
      pl.position.set(x, 12.5 + (i % 2) * 1.4, -6);
      G.add(pl);
      this.chandelierLights.push(pl);
    }
    this._venueT = 0;
  }

  /* 테마별 무대 뒤 배경막 */
  _venueBackdrop(G, look, theme, gold, neonMat) {
    const backZ = 0.5;
    if (theme === 'tent') {
      // 장터 천막 — 줄무늬 캔버스
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const x = c.getContext('2d');
      for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#e8dcc0' : '#c0392b'; x.fillRect(i * 16, 0, 16, 256); }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      (this.hallTex || (this.hallTex = [])).push(tex);
      tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(6, 2);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(15.5, 15.5, 14, 40, 1, true, -1.15, 2.3),
        new THREE.MeshStandardMaterial({ map: tex, side: THREE.BackSide, roughness: 0.9 }));
      b.position.set(0, 7, backZ); G.add(b); this.backdrop = b;
      return;
    }
    const color = theme === 'cabaret' ? '#6d1226' : theme === 'bus' ? '#140f28' : theme === 'festival' ? '#241a3c' : '#10131b';
    const b = new THREE.Mesh(new THREE.CylinderGeometry(15.5, 15.5, 15, 40, 1, true, -1.15, 2.3),
      new THREE.MeshStandardMaterial({
        map: theme === 'cabaret' ? velvetTexture(color) : null, color: theme === 'cabaret' ? 0xffffff : new THREE.Color(color),
        side: THREE.BackSide, roughness: 0.9, emissive: new THREE.Color(color), emissiveIntensity: 0.35,
      }));
    b.position.set(0, 7.5, backZ); G.add(b); this.backdrop = b;
    // 벨벳 카바레 — 무대 위 금장 띠 (배경막 곡선을 따라)
    if (theme === 'cabaret') {
      for (let i = 0; i < 2; i++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(15.35, 0.07, 6, 60, 2.2), gold);
        t.position.set(0, 2.4 + i * 5.4, backZ + 0.05);
        t.rotation.x = Math.PI / 2; t.rotation.z = -1.15 + 0.05;
        G.add(t);
      }
    }
  }

  /* 프로시니엄 아치 / 철골 트러스 */
  _venueFrame(G, look, theme, gold, neonMat) {
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, metalness: 0.85, roughness: 0.4 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4426, roughness: 0.85 });
    const mat = theme === 'tent' ? wood : theme === 'dome' || theme === 'festival' ? iron : new THREE.MeshStandardMaterial({ color: look.gold, metalness: 0.85, roughness: 0.32 });
    [-1, 1].forEach(sd => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(theme === 'dome' ? 1.1 : 1.4, 13.0, 1.6), mat);
      col.position.set(sd * 14.6, 6.5, -11.6); G.add(col);
      if (theme === 'festival' || theme === 'dome') {
        // 트러스 사다리
        for (let k = 0; k < 9; k++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.2, 0.10), mat);
          bar.position.set(sd * 14.6 + (k % 2 ? 0.34 : -0.34), 1.2 + k * 1.35, -10.8);
          bar.rotation.z = k % 2 ? 0.5 : -0.5; G.add(bar);
        }
      }
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(30.0, 0.9, 1.3), mat);
    beam.position.set(0, 12.6, -11.6); G.add(beam);
    if (theme === 'festival' || theme === 'dome') {
      for (let i = -6; i <= 6; i++) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.4, 10), iron);
        lamp.position.set(i * 2.2, 12.1, -11.0); lamp.rotation.x = 0.7; G.add(lamp);
      }
    }
  }

  /* 회전 미러볼 */
  _mirrorBall(level, look, G) {
    const grp = new THREE.Group();
    const R = 1.15 + level * 0.18;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 22, 16),
      new THREE.MeshStandardMaterial({ color: 0xdfe6f2, metalness: 1.0, roughness: 0.09, envMapIntensity: 1.6, emissive: 0x3a4a6a, emissiveIntensity: 0.55 }));
    ball.position.set(-4.2, 9.4 + level * 0.25, -4.6);
    grp.add(ball);
    // 거울 조각 — 작은 판을 구 표면에 흩어 놓아 반짝임을 만든다
    const facets = 130;
    const fm = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1.0, roughness: 0.05, emissive: 0x8a7aff, emissiveIntensity: 0.25 });
    const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(R * 0.17, R * 0.17), fm, facets);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3();
    for (let i = 0; i < facets; i++) {
      const y = 1 - (i / (facets - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = i * 2.399963;
      v.set(Math.cos(th) * r, y, Math.sin(th) * r).multiplyScalar(R * 1.005);
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v.clone().normalize());
      m4.compose(v, q, new THREE.Vector3(1, 1, 1));
      inst.setMatrixAt(i, m4);
    }
    inst.position.copy(ball.position);
    grp.add(inst);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x9aa2b2, metalness: 0.9, roughness: 0.3 }));
    stem.position.set(-4.2, 11.3 + level * 0.25, -4.6); grp.add(stem);
    G.add(grp);
    this.mirrorBall = grp; this.mirrorBallMesh = ball; this.mirrorFacets = inst;
    // 미러볼이 뿌리는 반짝이는 점 조명
    this.ballLights = [];
    const n = 4 + level * 2;
    for (let i = 0; i < n; i++) {
      const pl = new THREE.PointLight(i % 2 ? look.neon : look.bulb, 6.5 + level, 26, 2.0);
      const a = i / n * Math.PI * 2;
      pl.position.set(Math.cos(a) * 8, 6 + (i % 3) * 2, -4 + Math.sin(a) * 6);
      G.add(pl);
      this.ballLights.push({ l: pl, a, sp: 0.25 + (i % 3) * 0.13 });
    }
  }

  /* 네온사인 — 캔버스에 글자를 그려 발광 판으로 */
  _neonSign(text, color, w, h, pos, rotY = 0, sub = '') {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
    const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    const col = '#' + new THREE.Color(color).getHexString();
    // 어두운 판 — 네온이 배경에 묻히지 않게
    const pad = 10, r = 26;
    x.fillStyle = 'rgba(8,4,14,0.78)';
    x.beginPath();
    x.moveTo(pad + r, pad); x.lineTo(c.width - pad - r, pad); x.quadraticCurveTo(c.width - pad, pad, c.width - pad, pad + r);
    x.lineTo(c.width - pad, c.height - pad - r); x.quadraticCurveTo(c.width - pad, c.height - pad, c.width - pad - r, c.height - pad);
    x.lineTo(pad + r, c.height - pad); x.quadraticCurveTo(pad, c.height - pad, pad, c.height - pad - r);
    x.lineTo(pad, pad + r); x.quadraticCurveTo(pad, pad, pad + r, pad);
    x.closePath(); x.fill();
    x.strokeStyle = col; x.globalAlpha = 0.85; x.lineWidth = 4; x.shadowColor = col; x.shadowBlur = 18; x.stroke(); x.globalAlpha = 1;
    x.shadowBlur = 0;
    x.font = `bold ${Math.round(c.height * 0.46)}px "Noto Sans KR", sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = col; x.shadowBlur = 26;
    x.fillStyle = col;
    x.fillText(text, c.width / 2, c.height * (sub ? 0.40 : 0.52));
    x.shadowBlur = 8; x.fillStyle = '#fffdf6';
    x.fillText(text, c.width / 2, c.height * (sub ? 0.40 : 0.52));
    if (sub) {
      x.font = `600 ${Math.round(c.height * 0.17)}px "Noto Sans KR", sans-serif`;
      x.fillStyle = '#fff2d0'; x.shadowBlur = 12;
      x.fillText(sub, c.width / 2, c.height * 0.78);
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    (this.hallTex || (this.hallTex = [])).push(tex);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide });
    const geo = new THREE.PlaneGeometry(w, h);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.y = rotY;
    this.hallGroup.add(mesh);
    // 반대쪽에서 볼 때도 글자가 뒤집혀 보이지 않게 뒤판을 하나 더 (앞면만 그리므로 한 장만 보인다)
    const back = new THREE.Mesh(geo, mat);
    back.position.copy(mesh.position);
    back.rotation.y = rotY + Math.PI;
    this.hallGroup.add(back);
    return mesh;
  }

  _neonSet(G, look, theme, L) {
    const sets = {
      tent: [['뽕짝연주단', look.neon, 6.4, 1.5, [0, 7.2, -1.2], 0, '오늘 밤 장터 공연'],
             ['아리랑', 0xffd24a, 3.4, 1.0, [-10.6, 5.4, -8.4], 0.55, ''],
             ['도라지', 0x7ce0a0, 3.2, 1.0, [10.6, 5.4, -8.4], -0.55, '']],
      bus: [['관광버스 뽕짝', look.neon, 7.2, 1.7, [0, 7.4, -1.0], 0, '고속도로 메들리'],
            ['네온', 0xff4fd8, 2.6, 1.0, [-10.8, 6.0, -8.2], 0.6, ''],
            ['짝!', 0x62f0ff, 2.2, 1.0, [10.8, 6.0, -8.2], -0.6, '']],
      cabaret: [['밤무대', look.neon, 6.0, 1.6, [0, 7.4, -0.8], 0, '디너쇼 카바레'],
                ['트로트', 0xffd28a, 3.6, 1.0, [-11.2, 5.8, -8.0], 0.6, ''],
                ['황금 마차', 0xffb04a, 4.2, 1.0, [11.2, 5.8, -8.0], -0.6, '']],
      festival: [['전국노래자랑', 0xffe066, 8.6, 1.9, [0, 7.6, -1.0], 0, '뽕짝연주단 특설무대'],
                 ['신명', 0xff8a3c, 3.0, 1.0, [-11.6, 6.0, -8.2], 0.62, ''],
                 ['한마당', 0x7ce0ff, 3.6, 1.0, [11.6, 6.0, -8.2], -0.62, '']],
      dome: [['뽕짝연주단', 0xc9a6ff, 9.4, 2.0, [0, 6.6, -1.6], 0, '트로트 콘서트'],
             ['DOME TOUR', 0x8a6bff, 6.0, 1.2, [0, 11.4, -6.2], 0, ''],
             ['아싸!', 0xff4fa8, 3.0, 1.2, [-12.0, 6.2, -8.0], 0.64, ''],
             ['좋다!', 0x62f0ff, 3.0, 1.2, [12.0, 6.2, -8.0], -0.64, '']],
    };
    (sets[theme] || sets.tent).forEach(([t, c, w, h, p, r, s]) => this._neonSign(t, c, w, h, p, r, s));
  }

  _spotRig(G, look, theme, L) {
    const iron = new THREE.MeshStandardMaterial({ color: 0x2c3038, metalness: 0.8, roughness: 0.45 });
    const n = 2 + L;
    this.spotCans = [];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 5.0;
      const y = 12.2;
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.62, 12), iron);
      can.position.set(x, y, -9.2); can.rotation.x = 0.95; G.add(can);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.30, 14), new THREE.MeshBasicMaterial({
        color: [0xffe0a0, 0xff6ad5, 0x62f0ff, 0xffab4a][i % 4], transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending,
      }));
      lens.position.set(x, y - 0.08, -8.9); lens.rotation.x = -0.95; G.add(lens);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7, 13, 16, 1, true), new THREE.MeshBasicMaterial({
        color: [0xffe0a0, 0xff6ad5, 0x62f0ff, 0xffab4a][i % 4], transparent: true, opacity: 0.045,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      cone.position.set(x, y - 6.4, -5.0); G.add(cone);
      this.spotCans.push({ cone, lens, x, ph: i * 1.7 });
    }
  }

  /* ── 테마 소품 ── */
  _tentDecor(G, look) {
    // 알전구 줄 — 무대 위를 가로지르는 전구선
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffc46a, emissiveIntensity: 2.6 });
    for (let row = 0; row < 3; row++) {
      const z = -2.0 - row * 2.6, y = 11.2 + row * 0.3;
      for (let i = -9; i <= 9; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), bulbMat);
        b.position.set(i * 1.5, y - Math.cos(i * 0.35) * 0.35, z);
        G.add(b);
      }
    }
    // 천막 기둥
    [-1, 1].forEach(sd => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 12.5, 8), new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.9 }));
      pole.position.set(sd * 16.5, 6.25, -4.0); G.add(pole);
    });
    // 만국기
    const flagCols = [0xe8453c, 0xf2c14e, 0x4aa3e0, 0x7ccf6a, 0xffffff];
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.02), new THREE.MeshStandardMaterial({ color: flagCols[i % flagCols.length], roughness: 0.8, side: THREE.DoubleSide }));
      m.position.set(-14 + i * 1.12, 9.9 - Math.abs(Math.sin(i * 0.5)) * 0.5, -0.35);
      m.rotation.z = Math.sin(i * 0.5) * 0.35;
      G.add(m);
    }
    // 짚단·나무 상자
    for (let i = 0; i < 6; i++) {
      const sd = i % 2 ? 1 : -1;
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.9), new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.95 }));
      box.position.set(sd * (17.4 + (i % 3) * 0.2), 0.4, -13 - (i % 3) * 1.4); G.add(box);
    }
    this.venueLabel = '장터 천막';
  }

  _busDecor(G, look, neonMat) {
    // 버스 차체 실루엣 — 무대 옆 벽면
    const body = new THREE.MeshStandardMaterial({ color: 0x2a2450, metalness: 0.4, roughness: 0.55 });
    [-1, 1].forEach(sd => {
      const bus = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.6, 9.0), body);
      bus.position.set(sd * 18.2, 2.2, -8.5); G.add(bus);
      // 창문 네온
      for (let i = 0; i < 5; i++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), neonMat(0x62f0ff));
        win.position.set(sd * 17.05, 3.1, -12 + i * 1.8); win.rotation.y = sd * Math.PI / 2;
        G.add(win);
      }
      // 바퀴
      [-3, 3].forEach(dz => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.28, 14), new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.9 }));
        w.position.set(sd * 17.9, 0.62, -8.5 + dz); w.rotation.z = Math.PI / 2; G.add(w);
      });
    });
    // 네온 튜브 장식
    for (let i = 0; i < 7; i++) {
      const tube = new THREE.Mesh(new THREE.TorusGeometry(1.1 + i * 0.12, 0.045, 6, 30, Math.PI), neonMat(i % 2 ? 0xff4fd8 : 0x62f0ff));
      tube.position.set(0, 11.8, -2.6 - i * 0.15);
      tube.rotation.z = Math.PI; G.add(tube);
    }
    this.venueLabel = '관광버스 네온';
  }

  _cabaretDecor(G, look, gold) {
    // 벨벳 커튼 — 무대 양옆
    [-1, 1].forEach(sd => {
      const cur = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 11.6, 18, 1, true, 0, Math.PI * 0.7),
        new THREE.MeshStandardMaterial({ map: velvetTexture('#6d1226'), color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide }));
      cur.position.set(sd * 12.4, 6.4, -10.0);
      cur.rotation.y = sd * 0.6; G.add(cur);
    });
    // 골드&마젠타 조명기둥
    for (let i = 0; i < 4; i++) {
      const sd = i % 2 ? 1 : -1;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 12, 12),
        new THREE.MeshStandardMaterial({ color: look.gold, metalness: 0.95, roughness: 0.25, emissive: 0x552a08, emissiveIntensity: 0.6 }));
      col.position.set(sd * 18.0, 6, -12 + (i >> 1) * 8); G.add(col);
    }
    // 원형 테이블 (디너쇼)
    for (let i = 0; i < 10; i++) {
      const a = -0.9 + i * 0.2;
      const r = 20.5;
      const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 14), new THREE.MeshStandardMaterial({ color: 0xf2e6cc, roughness: 0.6 }));
      tb.position.set(Math.cos(a) * r, 1.0, -6 + Math.sin(a) * -r * 0.5); G.add(tb);
    }
    this.venueLabel = '밤무대 카바레';
  }

  _festivalDecor(G, look, gold) {
    // 현수막
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#c8202c'; x.fillRect(0, 0, 1024, 128);
    x.fillStyle = '#ffe066'; x.font = 'bold 74px "Noto Sans KR", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('전국노래자랑 · 뽕짝연주단', 512, 68);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    (this.hallTex || (this.hallTex = [])).push(tex);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(22, 2.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
    banner.position.set(0, 13.4, -9.6); G.add(banner);
    // 발광 풍선/기둥
    for (let i = 0; i < 8; i++) {
      const sd = i % 2 ? 1 : -1;
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, 11.0, 8),
        new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb020, emissiveIntensity: 2.0, roughness: 0.4 }));
      lamp.position.set(sd * (14 + (i >> 1) * 2.2), 5.5, -6 - (i >> 2) * 5); G.add(lamp);
    }
    // 야외 조명탑
    for (let i = 0; i < 4; i++) {
      const sd = i % 2 ? 1 : -1;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 14, 8), new THREE.MeshStandardMaterial({ color: 0x4a4f5a, metalness: 0.7, roughness: 0.5 }));
      pole.position.set(sd * 22, 7, -18 - (i >> 1) * 6); G.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 0.4), new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffe8a0, emissiveIntensity: 2.4 }));
      head.position.set(sd * 22, 14.2, -18 - (i >> 1) * 6); G.add(head);
    }
    this.venueLabel = '전국노래자랑';
  }

  _domeDecor(G, look, neonMat) {
    // 돔 천장 — 반구 격자
    const dome = new THREE.Mesh(new THREE.SphereGeometry(30, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48),
      new THREE.MeshStandardMaterial({ color: 0x1a2030, roughness: 0.7, metalness: 0.3, side: THREE.BackSide }));
    dome.position.set(0, 0, -6); G.add(dome);
    const grid = new THREE.Mesh(new THREE.SphereGeometry(29.4, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.47),
      new THREE.MeshBasicMaterial({ color: 0x5f6bff, wireframe: true, transparent: true, opacity: 0.16 }));
    grid.position.set(0, 0, -6); G.add(grid);
    // 레이저 빔 — 회전
    const lasers = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const c = [0x8a6bff, 0x62f0ff, 0xff4fa8, 0xffe066][i % 4];
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 26, 5),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.rotation.z = Math.PI / 2;
      beam.rotation.y = i / 10 * Math.PI * 2;
      beam.position.set(0, 12.2, -6);
      lasers.add(beam);
    }
    lasers.position.set(0, 0, 0);
    G.add(lasers); this.lasers = lasers;
    // 대형 스크린
    const c2 = document.createElement('canvas'); c2.width = 512; c2.height = 256;
    const x2 = c2.getContext('2d');
    x2.fillStyle = '#0a0a14'; x2.fillRect(0, 0, 512, 256);
    x2.fillStyle = '#ff4fa8'; x2.font = 'bold 66px "Noto Sans KR", sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
    x2.shadowColor = '#ff4fa8'; x2.shadowBlur = 24; x2.fillText('뽕짝연주단', 256, 100);
    x2.fillStyle = '#8fe6ff'; x2.font = 'bold 38px "Noto Sans KR", sans-serif'; x2.fillText('TROT DOME TOUR', 256, 180);
    const stex = new THREE.CanvasTexture(c2); stex.colorSpace = THREE.SRGBColorSpace;
    (this.hallTex || (this.hallTex = [])).push(stex);
    [-1, 1].forEach(sd => {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), new THREE.MeshBasicMaterial({ map: stex }));
      scr.position.set(sd * 12.4, 8.6, -3.2); scr.rotation.y = -sd * 0.45; G.add(scr);
    });
    this.venueLabel = '돔 콘서트';
  }

  /* ── 객석 — 무대 앞 통로를 두고 분리된 직사각 객석 ──────────────
     · 홀 등급마다 줄 수만 늘고, 의자와 관객은 언제나 1:1로 정확히 앉는다.
     · 뒷줄로 갈수록 계단(레이크)이 올라가고, 그 계단 위에 의자를 놓아
       공중에 뜨는 의자가 하나도 없다.
     · 무대는 객석보다 +z 쪽에 있으므로, 관객은 전원 무대 정면(+z)을 똑바로 본다.
       등받이(+z에 두면 무대를 가린다)는 관객 뒤 = -z 쪽에 둔다. */
  _seats(rows, look = null) {
    if (this.seatGroup) { this.scene.remove(this.seatGroup); this.seatGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const G = new THREE.Group(); this.seatGroup = G; this.scene.add(G);
    const COLS = 21, PX = 1.06, PZ = 1.24, FRONT = -17.0, RAKE = 0.30;
    const total = rows * COLS;

    /* ── 관객석 계단(레이크): 앞줄이 가장 낮고 뒷줄이 한 단씩 높다 ── */
    const riserMat = new THREE.MeshStandardMaterial({ color: 0x241626, roughness: 0.96, metalness: 0.02 });
    const goldMat = new THREE.MeshStandardMaterial({ color: (look && look.gold) || 0xc7a04a, roughness: 0.34, metalness: 0.88 });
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
    const velvet = new THREE.MeshStandardMaterial({ color: 0x5a1430, roughness: 0.82, metalness: 0.03 });
    const velvetDeep = new THREE.MeshStandardMaterial({ color: 0x3a0d20, roughness: 0.88, metalness: 0.02 });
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
    /* 야광봉 — 관객 오른손에 쥐고 흔든다. 실제 응원봉 비율(손잡이 8.5cm + 발광관 21cm)로
       굵기·길이를 줄이고, 손잡이 끝이 팔 끝(손)에 정확히 닿게 배치한다. */
    const stickGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.20, 8);
    const stickMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const sticks = new THREE.InstancedMesh(stickGeo, stickMat, total);
    const gripGeo = new THREE.CylinderGeometry(0.0165, 0.016, 0.072, 8);
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x24222c, roughness: 0.55, metalness: 0.25 });
    const grips = new THREE.InstancedMesh(gripGeo, gripMat, total);
    const tipGeo = new THREE.SphereGeometry(0.019, 8, 6);
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const tips = new THREE.InstancedMesh(tipGeo, tipMat, total);
    [bodies, heads, hairs, shirts, arms, legs, sticks, grips, tips].forEach(mm => mm.instanceMatrix.setUsage(THREE.DynamicDrawUsage));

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
    const STICKC = [0x62f0ff, 0xff4fd8, 0xffe066, 0x8affa0, 0xc9a6ff, 0xff8a3c];
    for (let i = 0; i < total; i++) {
      const col = new THREE.Color(STICKC[i % STICKC.length]);
      sticks.setColorAt(i, col); tips.setColorAt(i, col);
    }
    [seatBack, seatCush, armL, armR].forEach(mm => { mm.instanceMatrix.needsUpdate = true; });
    [bodies, heads, hairs, shirts, arms, legs, sticks, grips, tips].forEach(mm => { if (mm.instanceColor) mm.instanceColor.needsUpdate = true; });
    G.add(seatBack, seatCush, armL, armR, bodies, heads, hairs, shirts, arms, legs, sticks, grips, tips);

    this.seatMeshes = { seats: seatBack, heads, bodies, hairs, shirts, arms, legs, sticks, grips, tips, rows, total };
    this.audience = people;
    this.audienceAll = people;
    this.pitGap = { apronFront: STAGE.apronZ - STAGE.apronR, seatsFront: FRONT + PZ / 2 };
    this._poseAudience(0, true);
  }

  /* 관객 자세 갱신 — 대부분은 좌우로 살랑살랑(sway), 일부는 박자에 맞춰 끄덕(nod)
     모든 좌표는 쿠션 윗면(y+0.12)을 기준으로 잡아 의자에서 떠 있는 사람이 없다. */
  _poseAudience(t, init) {
    const sm = this.seatMeshes; if (!sm) return;
    const { bodies, heads, hairs, shirts, arms, legs, sticks, grips, tips } = sm;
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
      // 팔 — 왼팔(index 0)은 무릎 위에 두거나 박수, 오른팔(index 1)은 응원봉을 쥐고 위로 든다.
      const clap = appl > 0.01 ? (Math.sin(t * 15 + pr.ph) * 0.5 + 0.5) : 0;
      const axA = 1.02 + clap * 0.55;
      const azA = 0.20 + clap * 0.10;
      pv.set(pr.x - 0.145 * s, base + (0.36 + breathe) * B, pr.z + 0.06 * B);
      qv.setFromEuler(_ea.set(axA, 0, azA));
      _m4.compose(pv, qv, sv); arms.setMatrixAt(pr.i * 2, _m4);

      /* 응원봉을 쥜 오른팔 — 어깨에서 손끝까지 직선으로 뻗어 올린다.
         손끝 좌표를 그대로 응원봉 손잡이 끝에 쓰기 때문에 봉이 공중에 뜨지 않는다. */
      const armLen = 0.284 * B;                              // 팔 캡슐 전체 길이
      const wave = Math.sin(t * (this.playing ? 2.7 : 1.2) + pr.ph);
      const wave2 = Math.sin(t * (this.playing ? 2.7 : 1.2) + pr.ph + 1.2);
      _v3b.set(pr.x + 0.150 * s, base + (0.510 + breathe) * B, pr.z + 0.045 * B);   // 어깨
      _v3c.set(0.20 + wave * 0.07, 0.93, 0.30 + wave2 * 0.05).normalize();          // 팔 방향
      pv.copy(_v3b).addScaledVector(_v3c, armLen * 0.5);
      qv.setFromUnitVectors(_UP, _v3c);
      _m4.compose(pv, qv, sv); arms.setMatrixAt(pr.i * 2 + 1, _m4);
      /* 야광봉 — 손잡이 끝을 오른손(팔 끝)에 정확히 맞추고, 손끝에서 위로 뻗는다 */
      if (sticks) {
        _v3d.copy(_v3b).addScaledVector(_v3c, armLen);                                 // 손끝
        const dx = 0.10 * wave2, dz = 0.07 + 0.05 * wave;
        const dl = Math.hypot(dx, 1, dz);
        const ux = dx / dl, uy = 1 / dl, uz = dz / dl;                                 // 봉 방향
        qv.setFromUnitVectors(_UP, _v3a.set(ux, uy, uz));
        sv.set(1, 1, 1);
        pv.set(_v3d.x + ux * 0.036, _v3d.y + uy * 0.036, _v3d.z + uz * 0.036);
        _m4.compose(pv, qv, sv); grips && grips.setMatrixAt(pr.i, _m4);
        pv.set(_v3d.x + ux * 0.167, _v3d.y + uy * 0.167, _v3d.z + uz * 0.167);
        _m4.compose(pv, qv, sv); sticks.setMatrixAt(pr.i, _m4);
        pv.set(_v3d.x + ux * 0.262, _v3d.y + uy * 0.262, _v3d.z + uz * 0.262);
        _m4.compose(pv, qv, sv); tips && tips.setMatrixAt(pr.i, _m4);
      }
    }
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    hairs.instanceMatrix.needsUpdate = true;
    shirts.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    legs.instanceMatrix.needsUpdate = true;
    if (sticks) sticks.instanceMatrix.needsUpdate = true;
    if (grips) grips.instanceMatrix.needsUpdate = true;
    if (tips) tips.instanceMatrix.needsUpdate = true;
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
     layout.js 의 computeLayout() 이 단마다 파트 블록을 악기 폭만큼 떼어
     왼→오로 나누고, 넘치는 블록은 이웃한 단으로 옮긴다.
     어떤 편성에서도 악기·단원이 서로 겹치지 않는다. */
  _layout(list) { return computeLayout(list); }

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
      const spots = layout.get(p.id) || [];
      /* 작은 화면에서는 눈에 보이는 단원 수를 줄여 그리기 부담을 낮춘다(소리는 그대로) */
      const cap = (this.vw || window.innerWidth) < 900 ? 2 : ((this.vw || window.innerWidth) < 1200 ? 3 : 12);
      const vis = Math.min(spots.length, cap);
      entry.chars.forEach((c, i) => {
        const s = spots[i] || spots[spots.length - 1];
        if (!s) return;
        c.root.visible = i < vis;
        c.root.position.set(s.x, s.y, s.z);
        const dx = 0 - s.x, dz = CONDUCTOR_Z - s.z;
        c.root.rotation.y = Math.atan2(dx, dz);
        const sc = def.id === 'piano' ? 0.90 : (def.id === 'shout' ? 1.16 : 1.24);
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

  /* ── 볼레로 적층: 아직 등장 차례가 아닌 파트는 무대 위에서 대기 자세 ── */
  setDormant(ids) {
    if (!ids) { this.dormantSet = null; return; }
    const next = new Set(ids);
    const prev = this.dormantSet;
    this.dormantSet = next;
    if (prev) next.forEach(id => { if (!prev.has(id)) this._wake(id); });
  }
  _wake(id) {
    const e = this.parts.get(id);
    if (!e || !e.chars.length) return;
    e.glow = 1;
    const c = e.chars[Math.floor(Math.random() * e.chars.length)];
    c.pulse = 1;
    this._spawnRing(c, e.def);
    this._spawnNote(c, 0.7, e.def);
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
    const c = clamp((count - 3) / 17, 0, 1);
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
      // 객석 뒤쪽에서 — 지금 무대에 올라온 단원 폭에 맞춰 화면을 잡는다.
      // (처음 10명일 때는 가까이, 단원이 늘면 자동으로 물러난다)
      let ext = 0;
      this.parts.forEach(e => e.chars.forEach(c => {
        if (c.root.visible !== false && c.homeX != null) ext = Math.max(ext, Math.abs(c.homeX));
      }));
      const halfW = clamp(ext + 4.5, 7.5, STAGE.halfW);
      T.set(0, 2.4, -9.8);
      dir.set(0, 0.45, -0.89).normalize();
      const pts = [
        P(-halfW, 0.3, STAGE.front), P(halfW, 0.3, STAGE.front),
        P(-halfW, 0.3, STAGE.back), P(halfW, 0.3, STAGE.back),
        P(0, 8.9, -1.6), P(-3.2, 2.2, CONDUCTOR_Z), P(3.2, 2.2, CONDUCTOR_Z),
        P(-Math.min(halfW, 11.4), 0.1, -17.0), P(Math.min(halfW, 11.4), 0.1, -17.0),
      ];
      // 회전 미러볼도 화면 안에 (뽕짝 쇼의 상징)
      if (this.mirrorBallMesh) {
        const bp = new THREE.Vector3();
        this.mirrorBallMesh.getWorldPosition(bp);
        pts.push(bp.clone().add(new THREE.Vector3(0, 0.75, 0)));
      }
      dist = this._fitPoints(pts, T, dir, 0.985);
    } else if (kind === 'over') {
      // 조감 — 4단 + 합창단석 + 지휘자 + 객석 앞줄까지 한눈에
      T.set(0, 1.6, -9.6);
      dir.set(0, 0.80, -0.60).normalize();
      const pts = [
        P(-STAGE.halfW - 0.4, 0.3, STAGE.front), P(STAGE.halfW + 0.4, 0.3, STAGE.front),
        P(-STAGE.halfW - 0.4, 0.3, STAGE.back), P(STAGE.halfW + 0.4, 0.3, STAGE.back),
        P(0, 5.5, -1.9), P(-11.4, 0.1, -17.0), P(11.4, 0.1, -17.0), P(0, 0.1, -18.8),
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

    // ── 미러볼 · 네온 · 레이저 · 스포트라이트 연출 ──
    if (this.mirrorBall) {
      this.mirrorBall.rotation.y = t * 0.35;
      if (this.mirrorBallMesh) this.mirrorBallMesh.rotation.y = -t * 0.2;
    }
    if (this.ballLights) {
      this.ballLights.forEach((b, i) => {
        const a = t * b.sp + b.a;
        b.l.position.set(Math.cos(a) * (6.5 + (i % 3) * 2.2), 5.5 + Math.sin(a * 1.3) * 3, -4 + Math.sin(a) * 6.2);
        b.l.intensity = (this.playing ? 7 : 3.2) + Math.sin(t * 3.1 + i) * 2.2 + (this.beatPhase || 0) * 2;
      });
    }
    if (this.lasers) this.lasers.rotation.y = t * 0.24;
    if (this.spotCans) {
      this.spotCans.forEach((s, i) => {
        s.cone.rotation.z = Math.sin(t * 0.7 + s.ph) * 0.16;
        if (s.lens) s.lens.material.opacity = 0.45 + (this.beatPhase || 0) * 0.45;
      });
    }

    // 단원 애니메이션
    this.parts.forEach((e, id) => {
      e.glow = Math.max(0, e.glow - dt * 1.4);
      const soloed = e.part && (e.part.solo || e.part.boost > 1);
      if (e.cone) {
        const dorm = !!(this.dormantSet && this.dormantSet.has(id));
        const target = (e.part && e.part.on && e.chars.length)
          ? (soloed ? 0.9 : 0.16 + grand * 0.14) * (dorm ? 0.22 : 1) : 0;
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
        const dorm = !!(this.dormantSet && this.dormantSet.has(id));
        switch (dorm ? 'idle' : c.style) {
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
          case 'snare': {
            // 스네어 — 두 손이 번갈아 채를 내려친다. beatPhase 에 맞춰 실제 박에 떨어진다
            const hit = Math.pow(clamp(this.beatPhase || 0, 0, 1), 1.5);
            const alt = ((this.maestroBeatIdx | 0) % 2) === 0;
            if (alt) { bx = -hit * 0.36; by = hit * 0.03; }
            else { ax = -hit * 0.36; ay = -hit * 0.03; }
            c.head.rotation.x = -0.02 + hit * 0.05;
            c.body.rotation.z = (alt ? -1 : 1) * hit * 0.022;
            break;
          }
          case 'slide': {
            // 트롬본 — 슬라이드가 앞뒤로 미끄러지며 금관 화음을 밀고 당긴다
            const s2 = Math.sin(t * (Math.PI / (bp * 2.0)) + ph);
            if (c.inst && c.inst.slide) c.inst.slide.position.x = s2 * 0.10;
            ax = -pul * 0.14 + Math.sin(t * 1.9 + ph) * 0.022;
            c.body.rotation.y = s2 * 0.022;
            c.head.rotation.x = -0.05 - pul * 0.04;
            break;
          }
          case 'strum': {
            // 기타 — 오른손이 줄을 위아래로 스트로크, 왼손은 지판을 짚는다
            const st = Math.sin(t * (Math.PI / (bp * 0.5)) + ph);
            bz = st * 0.16 * (0.4 + pul);
            bx = 0.10 + Math.abs(st) * 0.06;
            c.body.rotation.z = Math.sin(t * 1.1 + ph) * 0.03 + st * 0.012;
            c.body.rotation.y = Math.sin(t * 0.5 + ph) * 0.035;
            c.head.rotation.x = -0.06 + Math.sin(t * 1.5 + ph) * 0.02;
            break;
          }
          case 'drumkit': {
            // 전자드럼 — 8분음표로 두 손이 번갈아 패드를 친다
            const hit = Math.pow(clamp(this.beatPhase || 0, 0, 1), 1.4);
            const alt = ((this.maestroBeatIdx | 0) % 2) === 0;
            if (alt) { bx = -hit * 0.5; by = hit * 0.08; }
            else { ax = -hit * 0.5; ay = -hit * 0.08; }
            c.body.rotation.z = (alt ? -1 : 1) * hit * 0.02;
            c.head.rotation.x = 0.02 + hit * 0.05;
            break;
          }
          case 'shaker': {
            // 탬버린 — 왼손은 들고 흔들고, 오른손은 손목으로 친다
            const sh = Math.sin(t * (Math.PI / (bp * 0.5)) + ph);
            az = sh * 0.18 * (0.4 + pul);
            bx = -Math.abs(sh) * 0.16;
            c.body.rotation.z = sh * 0.03;
            c.head.rotation.y = Math.sin(t * 0.6 + ph) * 0.06;
            break;
          }
          case 'perc': {
            // 콩가·카우벨 — 두 손이 교대로 내려친다
            const hit2 = Math.pow(clamp(this.beatPhase || 0, 0, 1), 1.6);
            const alt2 = ((this.maestroBeatIdx | 0) % 2) === 0;
            if (alt2) { ax = -hit2 * 0.34; ay = hit2 * 0.05; }
            else { bx = -hit2 * 0.34; by = hit2 * 0.05; }
            c.body.rotation.z = Math.sin(t * 1.3 + ph) * 0.04;
            break;
          }
          case 'kkwang': {
            // 꽹과리 — 왼손으로 쇠를 들고 오른손 채로 깽—
            const k = Math.pow(clamp(this.beatPhase || 0, 0, 1), 1.3);
            ax = -k * 0.62; ay = k * 0.10;
            bz = Math.sin(t * 2.0 + ph) * 0.05;
            c.body.rotation.z = Math.sin(t * 1.2 + ph) * 0.035 + k * 0.03;
            c.head.rotation.x = -0.02 + k * 0.05;
            break;
          }
          case 'janggu': {
            // 장구 — 궁편과 채편을 번갈아
            const j = Math.pow(clamp(this.beatPhase || 0, 0, 1), 1.5);
            const alt3 = ((this.maestroBeatIdx | 0) % 2) === 0;
            if (alt3) { ax = -j * 0.42; ay = j * 0.05; }
            else { bx = -j * 0.42; by = j * 0.05; }
            c.body.rotation.z = Math.sin(t * 1.4 + ph) * 0.03;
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
