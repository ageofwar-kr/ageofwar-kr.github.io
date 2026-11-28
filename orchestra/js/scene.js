/* ===== 그랜드 오케스트라 — scene.js =====
   Three.js 콘서트홀 · 반원 계단식 무대 · 3D 단원 · 조명/이펙트 · 카메라 */
import * as THREE from './three.module.js';
import { PART_BY_ID, PARTS } from './data.js';

const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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

/* ── 궤도 카메라(자체 구현) ── */
class OrbitCam {
  constructor(camera, dom) {
    this.camera = camera; this.dom = dom;
    this.target = new THREE.Vector3(0, 1.6, -5);
    this.tTarget = this.target.clone();
    this.radius = 32; this.tRadius = 32;
    this.theta = Math.PI; this.tTheta = Math.PI;
    this.phi = 1.32; this.tPhi = 1.32;
    this.drag = false; this.last = { x: 0, y: 0 }; this.pinch = 0;
    this.idle = 0; this.enabled = true;
    this._bind();
  }
  _bind() {
    const d = this.dom;
    const down = (e) => {
      if (!this.enabled) return;
      this.drag = true; this.idle = 0;
      this.last.x = e.clientX; this.last.y = e.clientY;
      d.setPointerCapture && d.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      if (!this.drag || !this.enabled) return;
      const dx = e.clientX - this.last.x, dy = e.clientY - this.last.y;
      this.last.x = e.clientX; this.last.y = e.clientY;
      this.tTheta -= dx * 0.006;
      this.tPhi = clamp(this.tPhi - dy * 0.005, 0.28, 1.52);
      this.idle = 0;
    };
    const up = () => { this.drag = false; };
    d.addEventListener('pointerdown', down);
    d.addEventListener('pointermove', move);
    d.addEventListener('pointerup', up);
    d.addEventListener('pointercancel', up);
    d.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.tRadius = clamp(this.tRadius + e.deltaY * 0.02, 5, 46);
      this.idle = 0;
    }, { passive: false });
    d.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && this.enabled) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        if (this.pinch) this.tRadius = clamp(this.tRadius * (this.pinch / Math.max(1, dist)), 5, 46);
        this.pinch = dist; e.preventDefault(); this.idle = 0;
      }
    }, { passive: false });
    d.addEventListener('touchend', () => { this.pinch = 0; });
  }
  snap() { this.radius = this.tRadius; this.theta = this.tTheta; this.phi = this.tPhi; this.target.copy(this.tTarget); }
  setFrom(pos, target) {
    this.tTarget.copy(target);
    const off = new THREE.Vector3().subVectors(pos, target);
    this.tRadius = off.length();
    this.tPhi = clamp(Math.acos(clamp(off.y / Math.max(0.001, this.tRadius), -1, 1)), 0.2, 1.5);
    this.tTheta = Math.atan2(off.x, off.z);
  }
  update(dt) {
    this.idle += dt;
    if (this.idle > 7 && !this.drag) this.tTheta += dt * 0.028;
    const k = 1 - Math.pow(0.000001, dt);
    this.radius += (this.tRadius - this.radius) * k;
    this.theta += (this.tTheta - this.theta) * k;
    this.phi += (this.tPhi - this.phi) * k;
    this.target.lerp(this.tTarget, k);
    const sp = Math.sin(this.phi), cp = Math.cos(this.phi);
    this.camera.position.set(
      this.target.x + this.radius * sp * Math.sin(this.theta),
      this.target.y + this.radius * cp,
      this.target.z + this.radius * sp * Math.cos(this.theta),
    );
    this.camera.lookAt(this.target);
  }
}

/* ── 재질 팔레트 ── */
function makePalette() {
  const S = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0.06, ...o });
  return {
    coat: S(0x252b3c, { roughness: 0.72, metalness: 0.02 }),
    coatSoft: S(0x1c1f29, { roughness: 0.7 }),
    trouser: S(0x14161f, { roughness: 0.7 }),
    shirt: S(0xf3efe3, { roughness: 0.55 }),
    skin: [S(0xdcb08c), S(0xcfa079), S(0xbd8d66), S(0xe3c0a0)],
    hair: [S(0x181310), S(0x2a1d14), S(0x3a2a1c), S(0x6b5540)],
    gold: S(0xd8b25c, { metalness: 0.95, roughness: 0.28 }),
    brass: S(0xc9a24a, { metalness: 0.92, roughness: 0.32 }),
    silver: S(0xc8ced8, { metalness: 0.9, roughness: 0.25 }),
    wood: S(0x8a4f26, { roughness: 0.55 }),
    woodDark: S(0x4c2b14, { roughness: 0.6 }),
    black: S(0x0a0b10, { roughness: 0.5 }),
    felt: S(0x262a34, { roughness: 0.95 }),
    ivory: S(0xf7f3e6, { roughness: 0.4 }),
    velvet: S(0x5c1026, { roughness: 0.95 }),
    reed: S(0xd9b57c, { roughness: 0.7 }),
    rubber: S(0xf0cf4a, { roughness: 0.45, emissive: 0x5a4300, emissiveIntensity: 0.25 }),
    beak: S(0xf08a2a, { roughness: 0.5 }),
    comb: S(0xd8322e, { roughness: 0.55 }),
  };
}

/* ── 캐릭터 ── */
function limb(pal, r, len, mat) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, len, 8), mat || pal.coat);
  m.position.y = -len / 2; g.add(m);
  return g;
}
function buildCharacter(partId, pal, variant, opts = {}) {
  const part = PART_BY_ID[partId];
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const tone = pal.skin[variant % pal.skin.length];
  const hairM = pal.hair[variant % pal.hair.length];

  // 다리 (드로우콜 절약을 위해 한 덩어리)
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.62, 0.15), pal.trouser);
  legs.position.y = 0.31; body.add(legs);
  const shoes = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.24), pal.black);
  shoes.position.set(0, 0.035, 0.04); body.add(shoes);
  // 몸통(연미복)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.215, 0.62, 10), pal.coat);
  torso.position.y = 0.93; body.add(torso);
  const shirt = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.3), pal.shirt);
  shirt.position.set(0, 0.99, 0.19); body.add(shirt);
  // 연미(뒤 자락)
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.05), pal.coat);
  tail.position.set(0, 0.72, -0.16); tail.rotation.x = -0.15; body.add(tail);
  // 나비넥타이
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.035), part.family === 'special' ? pal.gold : pal.black);
  bow.position.set(0, 1.155, 0.19); body.add(bow);
  // 금장 라펠 (스포트라이트를 받아 실루엣이 살아나도록)
  [-1, 1].forEach(sd => {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.26, 0.03), pal.gold);
    lapel.position.set(sd * 0.075, 1.02, 0.195); lapel.rotation.z = sd * 0.22; body.add(lapel);
  });

  // 머리
  const head = new THREE.Group(); head.position.y = 1.38; body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), tone);
  head.add(skull);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.133, 12, 10), hairM);
  hair.scale.set(1.02, 0.86, 1.02); hair.position.y = 0.042; head.add(hair);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.126, 10, 8), hairM);
  hairBack.scale.set(1.0, 1.05, 0.6); hairBack.position.set(0, -0.01, -0.062); head.add(hairBack);

  // 팔 (어깨 피벗)
  const armL = new THREE.Group(); armL.position.set(-0.19, 1.14, 0); body.add(armL);
  const upperL = limb(pal, 0.048, 0.34, pal.coat); armL.add(upperL);
  const foreL = limb(pal, 0.042, 0.3, pal.coat); foreL.position.y = -0.34; upperL.add(foreL);

  const armR = new THREE.Group(); armR.position.set(0.19, 1.14, 0); body.add(armR);
  const upperR = limb(pal, 0.048, 0.34, pal.coat); armR.add(upperR);
  const foreR = limb(pal, 0.042, 0.3, pal.coat); foreR.position.y = -0.34; upperR.add(foreR);

  // 악기
  const inst = opts.bare ? { group: new THREE.Group(), kind: 'none' } : buildInstrument(partId, pal);
  const style = opts.bare ? 'conduct' : instrPose(partId, inst, armL, armR, head, body, pal);

  // 악보대(단원 앞)
  if (!opts.bare && !['piano', 'harp', 'timpani', 'potlid'].includes(partId) && variant % 2 === 0) {
    const stand = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 5), pal.black);
    pole.position.y = 0.39; stand.add(pole);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.025), pal.black);
    board.position.y = 0.8; board.rotation.x = -0.4; stand.add(board);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.18), new THREE.MeshStandardMaterial({ color: 0xcfc7b2, roughness: 0.95 }));
    sheet.position.set(0, 0.8, 0.018); sheet.rotation.x = -0.4; stand.add(sheet);
    stand.position.set(0.02, 0, 0.46);
    root.add(stand);
  }

  root.add(inst.group);
  return { root, body, head, armL, armR, inst, style, part, phase: Math.random() * Math.PI * 2, pulse: 0, glow: 0, seed: Math.random() };
}

function instrPose(partId, inst, armL, armR, head, body, pal) {
  switch (partId) {
    case 'violin':
    case 'cello':
    case 'contrabass':
      armL.rotation.set(-0.95, 0, 0.75); armR.rotation.set(-1.1, 0, -0.5);
      if (partId !== 'violin') { inst.group.position.set(-0.06, 0.95, 0.2); }
      return 'bow';
    case 'flute':
      armL.rotation.set(-1.35, 0, 0.35); armR.rotation.set(-1.2, 0, -0.6);
      inst.group.position.set(0.05, 1.22, 0.24); inst.group.rotation.z = Math.PI / 2.1;
      return 'wind';
    case 'oboe':
    case 'clarinet':
    case 'recorder':
      armL.rotation.set(-1.4, 0, 0.3); armR.rotation.set(-1.3, 0, -0.35);
      inst.group.position.set(0.02, 1.12, 0.26);
      if (partId === 'recorder') inst.group.rotation.x = -0.25; else inst.group.rotation.x = -0.12;
      return 'wind';
    case 'trumpet':
    case 'horn':
      armL.rotation.set(-1.45, 0, 0.25); armR.rotation.set(-1.35, 0, -0.3);
      inst.group.position.set(0.02, 1.2, 0.22);
      return 'wind';
    case 'harp':
      inst.group.position.set(-0.55, 0, 0.35); inst.group.rotation.y = 0.25;
      armL.rotation.set(-1.5, 0, 0.5); armR.rotation.set(-1.3, 0, -0.2);
      return 'pluck';
    case 'piano':
      inst.group.position.set(0, 0, 0.42); inst.group.rotation.y = Math.PI;
      armL.rotation.set(-1.2, 0, 0.45); armR.rotation.set(-1.2, 0, -0.45);
      return 'keys';
    case 'timpani':
      inst.group.position.set(0.1, 0, 0.4);
      armL.rotation.set(-1.2, 0, 0.5); armR.rotation.set(-1.2, 0, -0.5);
      return 'strike';
    case 'chicken':
      inst.group.position.set(0, 1.15, 0.3); inst.group.rotation.z = 0.12;
      armL.rotation.set(-1.3, 0, 0.55); armR.rotation.set(-1.3, 0, -0.55);
      return 'squeeze';
    case 'potlid':
      inst.group.position.set(0.1, 0, 0.35);
      armL.rotation.set(-1.15, 0, 0.7); armR.rotation.set(-1.15, 0, -0.7);
      return 'strike';
    case 'triangle':
      inst.group.position.set(0, 0.5, 0.42);
      armR.rotation.set(-1.25, 0, -0.4);
      return 'ting';
    case 'fanchoir':
      inst.group.position.set(0, 0, 0.5);
      armL.rotation.set(-0.4, 0, 0.95); armR.rotation.set(-0.4, 0, -0.95);
      head.rotation.x = -0.18;
      return 'choir';
    default:
      return 'idle';
  }
}

function buildInstrument(partId, pal) {
  const g = new THREE.Group();
  const add = (mesh, x, y, z, rx, ry, rz) => {
    mesh.position.set(x || 0, y || 0, z || 0);
    if (rx) mesh.rotation.x = rx; if (ry) mesh.rotation.y = ry; if (rz) mesh.rotation.z = rz;
    g.add(mesh); return mesh;
  };
  const bodyShape = (len, wide, mat) => {
    const s = new THREE.Shape();
    s.moveTo(0, -len / 2);
    s.bezierCurveTo(wide * 0.6, -len / 2, wide, -len / 6, wide, len / 8);
    s.bezierCurveTo(wide, len / 2.2, wide * 0.35, len / 2, 0, len / 2);
    s.bezierCurveTo(-wide * 0.35, len / 2, -wide, len / 2.2, -wide, len / 8);
    s.bezierCurveTo(-wide, -len / 6, -wide * 0.6, -len / 2, 0, -len / 2);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, curveSegments: 8 });
    geo.center();
    return new THREE.Mesh(geo, mat);
  };

  switch (partId) {
    case 'violin': {
      const b = add(bodyShape(0.42, 0.105, pal.wood), 0.02, 1.16, 0.1, Math.PI / 2, 0, 0.5);
      const neck = add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.035), pal.woodDark), 0.19, 1.28, 0.02, 0, 0, 0.5);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), pal.woodDark), 0.27, 1.31, 0.0);
      const bow = add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 5), pal.ivory), 0.06, 1.08, 0.24, 0, 0, 1.15);
      return { group: g, kind: 'violin', bow };
    }
    case 'cello': {
      add(bodyShape(0.78, 0.15, pal.wood), 0, 0.78, 0.18, Math.PI / 2, 0, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), pal.woodDark), 0.0, 1.35, 0.18);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 5), pal.ivory), 0.06, 0.85, 0.32, 0, 0, 1.2);
      return { group: g, kind: 'cello' };
    }
    case 'contrabass': {
      add(bodyShape(1.0, 0.19, pal.woodDark), 0, 0.9, 0.2, Math.PI / 2, 0, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.5, 0.045), pal.woodDark), 0, 1.6, 0.2);
      return { group: g, kind: 'bass' };
    }
    case 'flute': {
      const tube = add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), pal.silver), 0, 0, 0, 0, 0, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.06, 8), pal.silver), 0, -0.33, 0);
      return { group: g, kind: 'flute', tube };
    }
    case 'oboe': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.026, 0.44, 7), pal.woodDark), 0, 0, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.01, 0.1, 5), pal.reed), 0, 0.26, 0);
      return { group: g, kind: 'oboe' };
    }
    case 'clarinet': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.56, 8), pal.black), 0, 0, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.1, 8), pal.woodDark), 0, -0.32, 0);
      return { group: g, kind: 'clarinet' };
    }
    case 'recorder': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.44, 8), pal.reed), 0, 0, 0);
      for (let i = 0; i < 5; i++) add(new THREE.Mesh(new THREE.SphereGeometry(0.008, 5, 5), pal.black), 0, 0.02 - i * 0.07, 0.024);
      return { group: g, kind: 'recorder' };
    }
    case 'trumpet': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), pal.brass), 0, 0, 0, Math.PI / 2, 0, 0);
      const bell = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.025, 0.16, 12, 1, true), pal.brass), 0, 0, -0.28, Math.PI / 2, 0, 0);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12), pal.brass), 0, -0.08, 0.06, Math.PI / 2, 0, 0);
      return { group: g, kind: 'trumpet', bell };
    }
    case 'horn': {
      const t = add(new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 7, 20), pal.brass), 0, 0, 0, Math.PI / 2, 0, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.03, 0.14, 10, 1, true), pal.brass), 0, 0.02, -0.16, Math.PI / 2, 0, 0);
      return { group: g, kind: 'horn', tube: t };
    }
    case 'harp': {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 6, 16, Math.PI * 0.85), pal.gold);
      frame.position.set(0, 0.9, 0); frame.rotation.z = -0.3; g.add(frame);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.16), pal.gold), -0.32, 0.45, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.2), pal.gold), 0, 0, 0);
      const pts = [];
      for (let i = 0; i < 12; i++) {
        const t2 = i / 11;
        pts.push(new THREE.Vector3(-0.3 + t2 * 0.6, 0.08, 0.02), new THREE.Vector3(-0.32 + t2 * 0.52, 1.0 - t2 * 0.12, 0.02));
      }
      const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xf6e6b8, transparent: true, opacity: 0.55 }));
      g.add(lines);
      return { group: g, kind: 'harp' };
    }
    case 'piano': {
      const caseGeo = new THREE.BoxGeometry(1.7, 0.28, 1.1);
      const c = add(new THREE.Mesh(caseGeo, pal.black), 0, 0.72, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.34), pal.ivory), 0, 0.86, 0.44);
      for (let i = 0; i < 12; i++) add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.16), pal.black), -0.66 + i * 0.12, 0.885, 0.38);
      const lid = add(new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.04, 1.05), pal.black), 0.02, 1.25, -0.06);
      lid.rotation.z = 0.5;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8), pal.black), 0.7, 0.3, -0.4);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8), pal.black), -0.7, 0.3, -0.4);
      return { group: g, kind: 'piano', lid };
    }
    case 'timpani': {
      [0, 1].forEach(i => {
        const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), pal.brass);
        kettle.position.set(i ? 0.42 : -0.35, 0.52, i ? 0.15 : -0.15);
        kettle.rotation.x = Math.PI; g.add(kettle);
        const skin = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), pal.skin[0]);
        skin.rotation.x = -Math.PI / 2; skin.position.set(kettle.position.x, 0.56, kettle.position.z); g.add(skin);
      });
      const mallets = new THREE.Group();
      [0, 1].forEach(i => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 5), pal.ivory);
        m.position.set(i ? 0.22 : -0.18, 0.9, 0.3); m.rotation.z = i ? -0.5 : 0.5; mallets.add(m);
        const h = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), pal.felt);
        h.position.set(i ? 0.32 : -0.28, 1.08, 0.3); mallets.add(h);
      });
      g.add(mallets);
      return { group: g, kind: 'timpani', mallets };
    }
    case 'chicken': {
      const c = new THREE.Group();
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), pal.rubber);
      b.scale.set(1, 1.15, 1.5); c.add(b);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.26, 8), pal.rubber);
      neck.position.set(0, 0.26, 0.16); neck.rotation.x = 0.4; c.add(neck);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), pal.rubber);
      hd.position.set(0, 0.4, 0.26); c.add(hd);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), pal.beak);
      beak.position.set(0, 0.39, 0.37); beak.rotation.x = Math.PI / 2; c.add(beak);
      const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), pal.comb);
      wattle.position.set(0, 0.33, 0.34); c.add(wattle);
      for (let i = 0; i < 3; i++) {
        const comb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), pal.comb);
        comb.position.set(0, 0.47 + (i === 1 ? 0.02 : 0), 0.24 - i * 0.045); c.add(comb);
      }
      [-1, 1].forEach(s => {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), pal.rubber);
        w.scale.set(0.6, 1, 1.3); w.position.set(s * 0.19, 0.02, -0.02); c.add(w);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), pal.beak);
        leg.position.set(s * 0.07, -0.26, 0.04); c.add(leg);
      });
      g.add(c);
      return { group: g, kind: 'chicken', chook: c };
    }
    case 'potlid': {
      const lidA = add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 20), pal.silver), -0.3, 0.85, 0.28, 0.5, 0, 0.4);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8), pal.black), -0.34, 0.93, 0.32);
      const lidB = add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 20), pal.silver), 0.32, 0.9, 0.3, -0.4, 0, -0.3);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), pal.black), 0.36, 0.97, 0.34);
      const pot = add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.3, 14), pal.silver), 0, 0.2, 0.4);
      return { group: g, kind: 'potlid', lidA, lidB };
    }
    case 'triangle': {
      const tri = new THREE.Group();
      const mat = pal.gold;
      const mk = (a, b) => {
        const v = new THREE.Vector3().subVectors(b, a);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, v.length(), 5), mat);
        m.position.copy(a).add(v.clone().multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
        return m;
      };
      const A = new THREE.Vector3(0, 0.34, 0), B = new THREE.Vector3(-0.18, 0, 0), C = new THREE.Vector3(0.18, 0, 0);
      tri.add(mk(A, B), mk(B, C), mk(C, A));
      tri.position.set(0, 0.6, 0);
      g.add(tri);
      const stand = add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.0, 8), pal.black), 0, 0.5, 0);
      const beater = add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 5), pal.ivory), 0.12, 0.78, 0.16, 0.7, 0, -0.5);
      return { group: g, kind: 'triangle', tri };
    }
    case 'fanchoir': {
      const fan = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.06, 14), pal.black); fan.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), pal.black);
      pole.position.y = 0.47; fan.add(pole);
      const headG = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 6, 18), pal.silver);
      headG.position.set(0, 1.0, 0); fan.add(headG);
      const blades = new THREE.Group(); blades.position.set(0, 1.0, 0);
      for (let i = 0; i < 4; i++) {
        const bl = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), pal.silver);
        bl.scale.set(0.35, 1, 0.08); bl.position.set(Math.cos(i * Math.PI / 2) * 0.16, Math.sin(i * Math.PI / 2) * 0.16, 0);
        bl.rotation.z = i * Math.PI / 2; blades.add(bl);
      }
      fan.add(blades);
      fan.rotation.y = Math.PI;
      g.add(fan);
      return { group: g, kind: 'fanchoir', blades };
    }
    default:
      return { group: g, kind: 'none' };
  }
}

/* ── 무대 ── */
function arcSlab(rIn, rOut, a0, a1, y, thick, mat, segs = 48) {
  const s = new THREE.Shape();
  const pt = (r, a) => [r * Math.sin(a), r * Math.cos(a)];
  s.moveTo(...pt(rOut, a0));
  const steps = segs;
  for (let i = 1; i <= steps; i++) s.lineTo(...pt(rOut, a0 + (a1 - a0) * i / steps));
  s.lineTo(...pt(rIn, a1));
  for (let i = steps - 1; i >= 0; i--) s.lineTo(...pt(rIn, a0 + (a1 - a0) * i / steps));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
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
    r.toneMappingExposure = 1.05;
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
    s.add(new THREE.HemisphereLight(0x42557a, 0x140c0c, 0.42));
    s.add(new THREE.AmbientLight(0x2a2436, 0.28));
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
    const fill2 = new THREE.DirectionalLight(0x9fb6e8, 0.22);
    fill2.position.set(9, 7, -6); s.add(fill2);
    // 무대 배경 쪽 림라이트 — 단원 실루엣을 살린다
    const rim2 = new THREE.SpotLight(0xffc98a, 22, 26, 1.0, 0.95, 1.6);
    rim2.position.set(0, 6.5, 9); rim2.target.position.set(0, 1.2, -5); s.add(rim2, rim2.target);
  }

  _hall(level) {
    const look = (this.hallLook = [
      { wall: 0x3a1420, gold: 0xb08a44, seats: 3, chand: 1, trim: 2, bg: 0x0a0d18 },
      { wall: 0x4a1424, gold: 0xc0973f, seats: 5, chand: 2, trim: 3, bg: 0x090c16 },
      { wall: 0x5a1426, gold: 0xd3a94e, seats: 7, chand: 3, trim: 4, bg: 0x080a14 },
      { wall: 0x6a1024, gold: 0xe6c063, seats: 9, chand: 4, trim: 5, bg: 0x070911 },
    ][clamp(level, 0, 3)]);
    if (this.hallGroup) {
      this.scene.remove(this.hallGroup);
      this.hallGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      this.hallGroup = null;
    }
    const G = new THREE.Group(); this.hallGroup = G; this.scene.add(G);
    const goldMat = new THREE.MeshStandardMaterial({ color: look.gold, metalness: 0.96, roughness: 0.3 });

    // 외벽 + 바닥
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(34, 34, 30, 56, 1, true, 0, Math.PI * 2),
      new THREE.MeshStandardMaterial({ map: velvetTexture('#2a0f16'), color: 0xffffff, side: THREE.BackSide, roughness: 0.95 })
    );
    wall.position.set(0, 13, -5); G.add(wall);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(34, 56),
      new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.98 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.02, -5); floor.receiveShadow = true; G.add(floor);

    // 무대 뒤 붉은 벨벳 배경막
    const back = new THREE.Mesh(
      new THREE.CylinderGeometry(15.5, 15.5, 15, 40, 1, true, -1.15, 2.3),
      new THREE.MeshStandardMaterial({ map: velvetTexture('#6d1226'), color: 0xffffff, side: THREE.BackSide, roughness: 0.9, emissive: 0x1a0a10, emissiveIntensity: 0.5 })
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
    // 관객석 (레벨별 확장)
    this._seats(look.seats);
  }

  _seats(rows) {
    if (this.seatGroup) { this.scene.remove(this.seatGroup); this.seatGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const G = new THREE.Group(); this.seatGroup = G; this.scene.add(G);
    const seatGeo = new THREE.BoxGeometry(0.62, 0.5, 0.62);
    const headGeo = new THREE.SphereGeometry(0.19, 7, 6);
    const bodyGeo = new THREE.BoxGeometry(0.42, 0.62, 0.34);
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x4a0f1d, roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x1a1416, roughness: 0.9 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0e0f15, roughness: 0.95 });
    const cols = 17;
    const total = rows * cols;
    const seats = new THREE.InstancedMesh(seatGeo, seatMat, total);
    const heads = new THREE.InstancedMesh(headGeo, headMat, total);
    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, total);
    const m = new THREE.Matrix4();
    const people = [];
    let i = 0;
    for (let r0 = 0; r0 < rows; r0++) {
      for (let c0 = 0; c0 < cols; c0++) {
        const spread = 1.36 + r0 * 0.12;
        const x = (c0 - (cols - 1) / 2) * spread;
        const z = -11.9 - r0 * 1.78;
        const y = r0 * 0.46;
        m.makeTranslation(x, y + 0.25, z); seats.setMatrixAt(i, m);
        m.makeTranslation(x, y + 0.82, z); bodies.setMatrixAt(i, m);
        m.makeTranslation(x, y + 1.32, z + 0.02); heads.setMatrixAt(i, m);
        if ((c0 + r0) % 3 !== 0) people.push({ x, y, z });
        i++;
      }
    }
    seats.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    bodies.instanceMatrix.needsUpdate = true;
    G.add(seats, heads, bodies);
    this.seatMeshes = { seats, heads, bodies, rows };
    this.peopleJitter = new Float32Array(total * 2);
    for (let k = 0; k < total * 2; k++) this.peopleJitter[k] = Math.random() * Math.PI * 2;
  }

  _stage() {
    if (this.stageGroup) { this.scene.remove(this.stageGroup); this.stageGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const G = new THREE.Group(); this.stageGroup = G; this.scene.add(G);
    const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.78, metalness: 0.02, color: 0x8f6d4a });
    const woodTop = wood.clone(); woodTop.map = woodTexture(); woodTop.map.repeat.set(3, 3);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.95, roughness: 0.32 });
    const tiers = [
      [1.1, 4.4, 0.0],
      [4.4, 6.6, 0.46],
      [6.6, 8.6, 0.92],
      [8.6, 9.3, 1.38],
    ];
    tiers.forEach(([ri, ro, y], idx) => {
      const slab = arcSlab(ri, ro, -1.28, 1.28, y, 0.44, idx === 0 ? wood : woodTop, 44);
      G.add(slab);
      const edge = new THREE.Mesh(new THREE.TorusGeometry(ro - 0.02, 0.05, 5, 44, 2.56), goldMat);
      edge.position.y = y + 0.42; edge.rotation.x = Math.PI / 2; edge.rotation.z = -1.28;
      G.add(edge);
    });
    // 무대 앞 가림막(어두운 목재)
    const front = arcSlab(1.05, 9.4, -1.32, 1.32, -0.9, 0.9, new THREE.MeshStandardMaterial({ color: 0x241108, roughness: 0.9 }), 44);
    G.add(front);
    // 무대 중앙 카펫
    const carpet = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.98, color: 0x8a2030 }));
    carpet.rotation.x = -Math.PI / 2; carpet.position.y = 0.445; G.add(carpet);

  }

  _conductor() {
    const G = new THREE.Group(); this.conductorGroup = G; this.scene.add(G);
    const pal = this.pal;
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.5, 16), new THREE.MeshStandardMaterial({ color: 0x2a1208, roughness: 0.8 }));
    pod.position.y = 0.25; pod.receiveShadow = true; G.add(pod);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.03, 5, 24), pal.gold);
    rail.rotation.x = Math.PI / 2; rail.position.y = 0.52; G.add(rail);

    const ch = buildCharacter('violin', pal, 0, { bare: true });
    ch.root.position.y = 0.5; ch.root.rotation.y = Math.PI;
    ch.root.scale.setScalar(1.08);
    G.add(ch.root);
    this.maestro = ch;

    // 지휘봉
    const baton = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.62, 6), new THREE.MeshStandardMaterial({ color: 0xf6f1e2, emissive: 0x2a2418 }));
    stick.position.y = 0.3; baton.add(stick);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: 0xfff3c8, emissive: 0xffcf74, emissiveIntensity: 2.4 }));
    tip.position.y = 0.62; baton.add(tip);
    baton.position.set(0.42, 1.85, 0.2);
    G.add(baton);
    this.baton = baton;
    this.batonTip = tip;
    this.conductorGlow = new THREE.PointLight(0xffd9a0, 1.2, 2.2, 2);
    this.conductorGlow.position.set(0.42, 1.9, 0.3);
    G.add(this.conductorGlow);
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

  /* 무대 위 단원 배치 */
  syncParts(list) {
    if (!this.ready) return;
    list.forEach(p => {
      const def = PART_BY_ID[p.id];
      let entry = this.parts.get(p.id);
      const want = p.unlocked ? p.members : 0;
      if (!entry) {
        entry = { def, chars: [], group: new THREE.Group(), count: 0, glow: 0, cone: null };
        entry.group.position.set(Math.sin(def.deg * D2R) * [3.8, 6.0, 8.0][def.row], [0.44, 0.9, 1.36][def.row], -Math.cos(def.deg * D2R) * [3.8, 6.0, 8.0][def.row]);
        entry.group.rotation.y = -def.deg * D2R;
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
      this.layout(p.id);
      entry.part = p;
      // 스포트라이트 콘
      if (want > 0 && !entry.cone) {
        const coneGeo = new THREE.ConeGeometry(1.15, 12, 20, 1, true);
        const coneMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.copy(entry.group.position); cone.position.y += 6; cone.position.z += 0.4;
        this.scene.add(cone); entry.cone = cone;
      }
      if (entry.cone) entry.cone.visible = want > 0;
    });
  }

  layout(partId) {
    const entry = this.parts.get(partId);
    if (!entry) return;
    const n = entry.chars.length;
    const def = entry.def;
    const step = n > 1 ? Math.min(0.42, 1.9 / n) : 0; // 라디안 간격
    entry.chars.forEach((c, i) => {
      const a = (i - (n - 1) / 2) * step;
      const r = (i % 2 === 0 ? 0.0 : 0.42);
      c.root.position.set(Math.sin(a) * r, 0, -Math.cos(a) * r + (i % 3 === 0 ? 0 : 0.32));
      c.root.rotation.y = a * 0.35 + (Math.random() - 0.5) * 0.14;
      if (def.id === 'piano') c.root.rotation.y = 0;
      c.root.scale.setScalar(def.id === 'piano' ? 1.05 : 1.32);
      c.baseY = 0;
    });
    // 무대 중앙을 바라보도록
    entry.group.rotation.y = -def.deg * D2R;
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

  beat(strength = 1) {
    this.beatPhase = 1;
    this.glowPulse = Math.max(this.glowPulse || 0, strength);
    if (this.baton) this.baton.rotation.z = 0.55 * strength;
  }

  setHall(level) { if (!this.ready) return; this._hall(level); this._hallLevel = level; }

  setHeat(h) { this.heat = clamp(h, 0, 1); }

  setPlaying(p) { this.playing = p; }

  applaud() {
    this.applauseT = 1.6;
    if (this.audioHook) this.audioHook();
  }

  setView(kind, immediate) {
    if (!this.orbit) return;
    const v = {
      conductor: [[0, 2.1, -0.8], [0, 1.1, -7.5]],
      audience: [[0, 5.1, -14.2], [0, 1.15, -4.2]],
      over: [[0, 17.5, -9.5], [0, 0.4, -4.2]],
    }[kind];
    if (!v) return;
    this.orbit.setFrom(new THREE.Vector3(v[0][0], v[0][1], v[0][2]), new THREE.Vector3(v[1][0], v[1][1], v[1][2]));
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
    const dt = Math.min(0.05, raw);
    this.time += dt;
    // 성능 자동 조절: 프레임이 무거우면 해상도·그림자를 낮춘다
    if (!this.degraded) {
      this.slowFrames = (this.slowFrames || 0) + (raw > 0.033 ? 1 : -0.5);
      if (this.slowFrames > 90) {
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
    if (this.conductorGlow) {
      const gt = 0.5 + this.heat * 1.1 + this.glowPulse * 1.4;
      this.conductorGlow.intensity += (gt - this.conductorGlow.intensity) * dt * 6;
    }
    if (this.baton) {
      this.baton.rotation.z += (Math.sin(t * (this.playing ? 2.2 : 1.1)) * 0.35 - this.baton.rotation.z) * dt * 6;
      this.baton.rotation.x = Math.sin(t * 1.7) * 0.12;
    }
    if (this.maestro) {
      this.maestro.armR.rotation.x = -0.7 + Math.sin(t * (this.playing ? 2.6 : 1.2)) * 0.4;
      this.maestro.armL.rotation.x = -0.5 + Math.cos(t * (this.playing ? 2.6 : 1.2)) * 0.25;
      this.maestro.body.rotation.z = Math.sin(t * 1.3) * 0.03;
      this.maestro.head.rotation.y = Math.sin(t * 0.7) * 0.2;
    }
    if (this.keyLight) this.keyLight.intensity = 96 + this.heat * 46 + Math.sin(t * 1.6) * 5;

    // 단원 애니메이션
    this.parts.forEach((e, id) => {
      e.glow = Math.max(0, e.glow - dt * 1.4);
      const soloed = e.part && (e.part.solo || e.part.boost > 1);
      if (e.cone) {
        const target = (e.part && e.part.on && e.chars.length) ? (soloed ? 1 : 0.22) : 0;
        e.cone.material.opacity += (target * 0.075 - e.cone.material.opacity) * dt * 3;
        e.cone.rotation.y = t * 0.2;
      }
      e.chars.forEach((c, i) => {
        const ph = c.phase;
        const amp = 0.5 + (c.pulse || 0);
        c.body.position.y = Math.sin(t * 2.1 + ph) * 0.012 * amp;
        c.body.rotation.z = Math.sin(t * 1.5 + ph) * 0.02;
        c.pulse = Math.max(0, (c.pulse || 0) - dt * 2.6);
        const pul = c.pulse || 0;
        switch (c.style) {
          case 'bow':
            c.armR.rotation.z = -0.55 + Math.sin(t * 7 + ph) * 0.28 * (0.3 + pul);
            c.armR.rotation.x = -1.05 - pul * 0.15;
            c.armL.rotation.x = -0.95 + Math.sin(t * 5.5 + ph) * 0.08;
            break;
          case 'wind':
            c.head.rotation.x = -0.05 + Math.sin(t * 3 + ph) * 0.03;
            c.body.rotation.x = Math.sin(t * 1.8 + ph) * 0.02;
            break;
          case 'strike':
            c.armR.rotation.x = -1.15 - pul * 0.7;
            c.armL.rotation.x = -1.15 - Math.max(0, pul - 0.4) * 0.7;
            break;
          case 'pluck':
            c.armL.rotation.z = 0.5 + Math.sin(t * 6 + ph) * 0.12;
            c.armR.rotation.z = -0.2 - pul * 0.4;
            break;
          case 'keys':
            c.armL.rotation.x = -1.15 + Math.sin(t * 8 + ph) * 0.05;
            c.armR.rotation.x = -1.15 + Math.cos(t * 8 + ph) * 0.05;
            break;
          case 'squeeze':
            c.armL.rotation.z = 0.55 - pul * 0.25;
            c.armR.rotation.z = -0.55 + pul * 0.25;
            if (c.inst.chook) c.inst.chook.rotation.z = Math.sin(t * 9) * 0.12 * (0.2 + pul);
            break;
          case 'ting':
            c.armR.rotation.x = -1.2 - pul * 0.5;
            break;
          case 'choir':
            c.head.rotation.x = -0.18 + Math.sin(t * 5.5 + ph) * 0.05;
            c.body.scale.y = 1 + Math.sin(t * 5.6 + ph) * 0.006;
            break;
          default: break;
        }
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
    if (this.dust) this.dust.rotation.y = t * 0.02;
    if (this.applauseT > 0) this.applauseT -= dt;

    this.renderer.render(this.scene, this.camera);
  }
}
