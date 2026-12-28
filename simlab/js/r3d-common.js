// 드카 시뮬연구소 v1.1 — 3D 렌더러 공용 유틸 (로컬 벤더 three.module.js r161 사용)
import * as THREE from '../vendor/three.module.js';
export { THREE };

export const K = 0.05;                 // 2D 월드 px → 3D 월드 단위 (20px = 1 unit)
export const FONT = "'Pretendard','Noto Sans CJK KR','Malgun Gothic',system-ui,sans-serif";
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const mapX = (x, W) => (x - W / 2) * K;
export const mapZ = (y, H) => (y - H / 2) * K;

export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

export function lam(color, opts) { return new THREE.MeshLambertMaterial({ color, ...(opts || {}) }); }
export function bas(color, opts) { return new THREE.MeshBasicMaterial({ color, ...(opts || {}) }); }
export function phong(color, opts) { return new THREE.MeshPhongMaterial({ color, ...(opts || {}) }); }

/** 바닥(y) 기준으로 세워지는 단위 박스 메시 */
export function ubox(mat, w, h, d, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(UNIT_BOX, mat);
  m.scale.set(w, h, d); m.position.set(x, y + h / 2, z);
  return m;
}

/** 캔버스 텍스트 → 스프라이트 라벨 (depthTest off → 3D에 묻히지 않음) */
export function labelSprite(text, o = {}) {
  const size = o.size ?? 1.0;
  const fs = o.fs ?? 34, padX = o.padX ?? 15, h = o.h ?? 54;
  const bg = o.bg ?? 'rgba(9,13,19,0.78)', fg = o.fg ?? '#eaf1fb', border = o.border ?? 'rgba(150,180,220,0.5)';
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = `800 ${fs}px ${FONT}`;
  const tw = Math.ceil(g.measureText(text).width);
  c.width = Math.max(40, tw + padX * 2); c.height = h;
  g.font = `800 ${fs}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillStyle = bg; g.beginPath(); g.roundRect(1, 1, c.width - 2, c.height - 2, 14); g.fill();
  g.strokeStyle = border; g.lineWidth = 2; g.stroke();
  g.fillStyle = fg; g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(size * c.width / c.height, size, 1);
  sp.renderOrder = 30; sp.userData.label = true; sp.userData.tex = tex;
  return sp;
}

/** 스프라이트 텍스트 갱신 (선택 라벨 등) */
export function setLabelText(sp, text, o = {}) {
  const size = sp.userData.size ?? (o.size ?? 1.0);
  const fs = 34, padX = 15, h = 54;
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  g.font = `800 ${fs}px ${FONT}`;
  const tw = Math.ceil(g.measureText(text).width);
  c.width = Math.max(40, tw + padX * 2); c.height = h;
  g.font = `800 ${fs}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillStyle = o.bg ?? 'rgba(9,13,19,0.86)'; g.beginPath(); g.roundRect(1, 1, c.width - 2, c.height - 2, 14); g.fill();
  g.strokeStyle = o.border ?? 'rgba(255,255,255,0.65)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = o.fg ?? '#ffffff'; g.fillText(text, c.width / 2, c.height / 2 + 2);
  const old = sp.material.map;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  sp.material.map = tex; sp.material.needsUpdate = true;
  if (old && old.dispose) old.dispose();
  sp.scale.set(size * c.width / c.height, size, 1);
}

/** 물결 셰이더 (색은 sRGB 성분을 직접 전달) */
export function waterMaterial({ deep = [0.05, 0.27, 0.43], light = [0.16, 0.56, 0.72], amp = 1.0, freq = 1.0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uAmp: { value: amp }, uFreq: { value: freq },
      uDeep: { value: new THREE.Vector3(...deep) }, uLight: { value: new THREE.Vector3(...light) },
    },
    vertexShader: `
      uniform float uTime; uniform float uAmp; uniform float uFreq;
      varying float vW; varying vec2 vUv; varying vec3 vP;
      void main() {
        vUv = uv; vP = position;
        vec3 p = position;
        float w = sin(p.x * 0.34 * uFreq + uTime * 0.95) * 0.6
                + cos(p.y * 0.5 * uFreq + uTime * 0.75) * 0.4
                + sin((p.x + p.y) * 0.7 * uFreq + uTime * 1.5) * 0.16;
        p.z += w * uAmp;
        vW = w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uDeep; uniform vec3 uLight; uniform float uTime;
      varying float vW; varying vec2 vUv; varying vec3 vP;
      void main() {
        float band = sin(vP.x * 0.42 + vP.y * 0.30 + uTime * 0.55) * 0.5 + 0.5;
        float fine = sin(vP.x * 1.9 + uTime * 1.0 + vP.y * 1.4) * 0.5 + 0.5;
        float spark = smoothstep(0.94, 0.995, fine * band);
        vec3 c = mix(uDeep, uLight, clamp(0.42 + vW * 0.30 + band * 0.24, 0.0, 1.0));
        c += vec3(0.45, 0.65, 0.75) * spark * 0.30;
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: THREE.DoubleSide,
  });
}

/** 캔버스 텍스처 (사선 빗금/줄무늬 등) */
export function stripeTexture({ w = 128, h = 128, c1 = '#f5c542', c2 = '#d9483b', stripe = 20, vertical = false, diagonal = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = c2; g.fillRect(0, 0, w, h);
  g.fillStyle = c1;
  if (diagonal) {
    for (let i = -h; i < w + h; i += stripe * 2) {
      g.beginPath(); g.moveTo(i, h); g.lineTo(i + stripe, h); g.lineTo(i + stripe + h, 0); g.lineTo(i + h, 0); g.closePath(); g.fill();
    }
  } else if (vertical) {
    for (let x = 0; x < w; x += stripe * 2) g.fillRect(x, 0, stripe, h);
  } else {
    for (let y = 0; y < h; y += stripe * 2) g.fillRect(0, y, w, stripe);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** InstancedMesh 기반 군중 (몸통 박스 + 머리 구) — 310~500명 동시 렌더 대응 */
export class Crowd {
  constructor(scene, { cap = 800, bodyW = 0.58, bodyH = 0.84, bodyD = 0.42, headR = 0.27, headY = 1.1, ring = false, ringIn = 0.72, ringOut = 0.94, ringColor = '#ffd83a' } = {}) {
    this.cap = cap;
    const bodyGeo = new THREE.BoxGeometry(bodyW, bodyH, bodyD).translate(0, bodyH / 2, 0);
    const headGeo = new THREE.SphereGeometry(headR, 10, 8).translate(0, headY, 0);
    this.body = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), cap);
    this.head = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), cap);
    this.body.frustumCulled = false; this.head.frustumCulled = false;
    this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.head.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.body); scene.add(this.head);
    this.ring = null;
    if (ring) {
      const rg = new THREE.RingGeometry(ringIn, ringOut, 22).rotateX(-Math.PI / 2);
      this.ring = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }), cap);
      this.ring.frustumCulled = false; this.ring.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(this.ring);
    }
    this.dummy = new THREE.Object3D();
    this.hitIds = new Array(cap).fill(-1);
    this._col = new THREE.Color();
    this._white = new THREE.Color(0xffffff);
    for (let i = 0; i < cap; i++) {
      this.body.setColorAt(i, this._white); this.head.setColorAt(i, this._white);
      if (this.ring) this.ring.setColorAt(i, this._white);
    }
    this.n = 0;
  }
  begin() { this.n = 0; }
  /** 반환: 인스턴스 인덱스(초과 시 -1) */
  add(id, x, y, z, s, yaw, bodyColor, headColor, ringOn = false, ringColor = null) {
    const i = this.n++; if (i >= this.cap) return -1;
    const d = this.dummy;
    d.position.set(x, y, z); d.rotation.set(0, yaw, 0); d.scale.set(s, s, s); d.updateMatrix();
    this.body.setMatrixAt(i, d.matrix); this.head.setMatrixAt(i, d.matrix);
    this.body.setColorAt(i, this._col.set(bodyColor)); this.head.setColorAt(i, this._col.set(headColor));
    if (this.ring) {
      if (ringOn) { d.position.set(x, y + 0.05, z); d.rotation.set(0, 0, 0); d.scale.set(s, 1, s); d.updateMatrix(); this.ring.setColorAt(i, ringColor ? this._col.set(ringColor) : this._white); }
      else { d.position.set(x, -999, z); d.scale.set(0.0001, 0.0001, 0.0001); d.updateMatrix(); }
      this.ring.setMatrixAt(i, d.matrix);
    }
    this.hitIds[i] = id;
    return i;
  }
  end() {
    this.body.count = this.n; this.head.count = this.n;
    if (this.ring) this.ring.count = this.n;
    this.body.instanceMatrix.needsUpdate = true; this.head.instanceMatrix.needsUpdate = true;
    if (this.body.instanceColor) this.body.instanceColor.needsUpdate = true;
    if (this.head.instanceColor) this.head.instanceColor.needsUpdate = true;
    if (this.ring) { this.ring.instanceMatrix.needsUpdate = true; if (this.ring.instanceColor) this.ring.instanceColor.needsUpdate = true; }
  }
}

/** 이동 방향(yaw) 추적기 */
export class YawTrack {
  constructor() { this.m = new Map(); }
  yaw(id, x, z, t) {
    const p = this.m.get(id);
    if (!p) { this.m.set(id, { x, z, yaw: 0, moving: false, seed: (id * 1.7) % 6.283 }); return { yaw: 0, bob: 0, moving: false }; }
    const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
    if (d2 > 0.0009) { p.yaw = Math.atan2(dx, dz); p.moving = true; } else p.moving = false;
    p.x = x; p.z = z;
    return { yaw: p.yaw, bob: p.moving ? Math.sin(t * 9 + p.seed) * 0.05 : 0, moving: p.moving };
  }
}

/** 연기 퍼프 묶음 (부드럽게 상승·확산·소멸) */
export class SmokeColumn {
  constructor(scene, { count = 12, color = '#c9d0d8', size = 1.0 } = {}) {
    this.count = count; this.size = size;
    this.group = new THREE.Group(); scene.add(this.group);
    const geo = new THREE.SphereGeometry(0.5, 8, 6);
    this.puffs = [];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false });
      const m = new THREE.Mesh(geo, mat);
      this.group.add(m); this.puffs.push(m);
    }
    this.group.visible = false;
  }
  update(t, on, ox, oy, oz, { rise = 10, spread = 1.6, speed = 0.32, alpha = 0.55 } = {}) {
    this.group.visible = !!on;
    if (!on) return;
    for (let i = 0; i < this.count; i++) {
      const ph = (t * speed + i / this.count) % 1;
      const m = this.puffs[i];
      const sc = (0.6 + ph * 2.6) * this.size;
      m.position.set(ox + Math.sin(i * 2.3 + t * 1.3) * spread * ph + ph * 1.2, oy + ph * rise, oz + Math.cos(i * 1.7 + t * 1.1) * spread * ph);
      m.scale.setScalar(sc);
      m.material.opacity = alpha * (1 - ph) * Math.min(1, ph / 0.09);
    }
  }
}

/** 비 파티클 */
export class RainFX {
  constructor(scene, { count = 320, spanX = 70, spanZ = 44, top = 26, color = '#a9d4ff' } = {}) {
    this.count = count; this.top = top; this.spanX = spanX; this.spanZ = spanZ;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * spanX;
      pos[i * 3 + 1] = Math.random() * top;
      pos[i * 3 + 2] = (Math.random() - 0.5) * spanZ;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.16, transparent: true, opacity: 0.65, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.pos = pos;
  }
  update(dt, on, yBase = 0) {
    this.points.visible = !!on;
    if (!on) return;
    for (let i = 0; i < this.count; i++) {
      this.pos[i * 3 + 1] -= dt * 26;
      this.pos[i * 3] -= dt * 3.5;
      if (this.pos[i * 3 + 1] < yBase) { this.pos[i * 3 + 1] = this.top + Math.random() * 4; this.pos[i * 3] = (Math.random() - 0.5) * this.spanX; }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

/** 장면 전체 자원 해제 */
export function disposeScene(scene) {
  if (!scene) return;
  scene.traverse(o => {
    if (o.geometry && o.geometry !== UNIT_BOX) { try { o.geometry.dispose(); } catch { /* noop */ } }
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) {
      if (!m) continue;
      if (m.map && m.map.dispose) { try { m.map.dispose(); } catch { /* noop */ } }
      try { m.dispose(); } catch { /* noop */ }
    }
  });
}
