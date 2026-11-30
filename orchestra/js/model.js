/* ===== 그랜드 오케스트라 v2.1 — 단원/지휘자 모델 =====
   · 악기는 몸통 앞쪽 '실제 연주 위치'에 놓고, 두 관절 팔 IK로 손이 악기를 잡는다.
   · 손에 쥐는 도구(활·채·지휘봉)는 손 본에 붙여 팔을 따라 자연스럽게 움직인다.
   · 얼굴은 머리 구체 텍스처로 처리해 드로우콜을 늘리지 않는다.
   · 좌표 규칙: 몸 정면 = +Z, 위 = +Y. 오른손 = -X 쪽 팔(armL), 왼손 = +X 쪽 팔(armR).
     (정면에서 보면 +X 가 화면 오른쪽 = 연주자의 왼쪽)
   · 자세(POSES)는 'at'(몸 기준 목표점) + 'anchor'(악기 로컬 기준점)로 악기를 붙이고,
     손은 'Lloc/Rloc'(악기 로컬 좌표)로 악기 위에 정확히 얹는다.
*/
import * as THREE from './three.module.js?v=2.6';
import { PART_BY_ID } from './data.js?v=2.6';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const D2R = Math.PI / 180;
const DOWN = new THREE.Vector3(0, -1, 0);
const XAXIS = new THREE.Vector3(1, 0, 0);
const _bs = new THREE.Vector3();   // 활 스트로크 손 목표점 계산용

/* ── 재질 팔레트 ── */
export function makePalette() {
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
    glove: S(0xf2eee2, { roughness: 0.6 }),
  };
}

/* ── 얼굴 텍스처 (구체 UV의 앞면 u=0.25 위치에 눈·입을 그린다) ── */
let FACE_TEX = null;
function faceTexture() {
  if (FACE_TEX) return FACE_TEX;
  const W = 256, H = 128;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
  const cx = W * 0.25, eyeY = H * 0.40;
  x.fillStyle = '#2a1f1a';
  [-1, 1].forEach(s => {
    x.beginPath();
    x.ellipse(cx + s * 11, eyeY, 3.6, 4.6, 0, 0, Math.PI * 2);
    x.fill();
  });
  x.strokeStyle = 'rgba(60,44,34,.55)'; x.lineWidth = 1.6;
  [-1, 1].forEach(s => {
    x.beginPath(); x.moveTo(cx + s * 7, eyeY - 9); x.lineTo(cx + s * 15, eyeY - 10); x.stroke();
  });
  x.strokeStyle = 'rgba(120,70,60,.5)'; x.lineWidth = 1.8;
  x.beginPath(); x.moveTo(cx - 5, eyeY + 12); x.quadraticCurveTo(cx, eyeY + 14.5, cx + 5, eyeY + 12); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  FACE_TEX = t;
  return t;
}

/* ── 두 관절 팔 IK ────────────────────────────────────────────────
   어깨(arm.position)에서 목표 손 위치(target)까지 팔 길이 L1(위팔)·L2(아래팔)로
   닿게 만든다. pole 은 팔꿈치가 향할 대략의 방향(보통 아래·바깥). */
const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _dir = new THREE.Vector3();
function ikArm(arm, fore, L1, L2, target, pole) {
  const S = arm.position;
  const v = _v.copy(target).sub(S);
  let d = v.length();
  d = Math.max(0.1, Math.min(d, (L1 + L2) * 0.995));
  v.normalize();
  const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const A = Math.acos(cosA);
  const p = _p.copy(pole).sub(S);
  p.addScaledVector(v, -p.dot(v));
  if (p.lengthSq() < 1e-6) p.set(0, -1, -0.2);
  p.normalize();
  const dir1 = _dir.copy(v).multiplyScalar(Math.cos(A)).addScaledVector(p, Math.sin(A)).normalize();
  const q1 = new THREE.Quaternion().setFromUnitVectors(DOWN, dir1);
  arm.quaternion.copy(q1);
  const E = new THREE.Vector3().copy(S).addScaledVector(dir1, L1);
  const T = new THREE.Vector3().copy(S).addScaledVector(v, d);
  const dir2 = T.sub(E).normalize().applyQuaternion(q1.clone().invert());
  fore.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(DOWN, dir2));
  if (!arm.userData.base) { arm.userData.base = new THREE.Quaternion(); fore.userData.base = new THREE.Quaternion(); }
  arm.userData.base.copy(arm.quaternion);
  fore.userData.base.copy(fore.quaternion);
  arm.userData.reach = d / (L1 + L2);
}

/* 손에 쥔 도구가 향할 방향으로 아래팔을 비튼다 (활이 줄에 나란히 걸치도록)
   아래팔은 위팔 안에 들어 있으므로 월드 기준으로 회전시킨다. */
function aimForearm(fore, dirWorld) {
  fore.updateWorldMatrix(true, false);
  const qw = new THREE.Quaternion();
  fore.getWorldQuaternion(qw);
  const yW = new THREE.Vector3(0, -1, 0).applyQuaternion(qw);
  const d = dirWorld.clone().normalize();
  d.addScaledVector(yW, -d.dot(yW));
  if (d.lengthSq() < 1e-5) return;
  d.normalize();
  const xW = new THREE.Vector3(1, 0, 0).applyQuaternion(qw);
  const ang = Math.atan2(new THREE.Vector3().crossVectors(xW, d).dot(yW), xW.dot(d));
  // yW 는 아래팔의 -Y(손끝) 방향이므로 실제 회전축인 +Y 에는 반대 부호로 건다
  fore.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ang));
}

/* 손에 쥔 도구가 월드에서 정확히 dirWorld 를 향하도록 손목 회전을 푼다.
   (아래팔 축에 묶이지 않고 활·채·지휘봉을 원하는 방향으로 들 수 있다) */
function aimTool(handGroup, fore, dirWorld) {
  if (!handGroup || !dirWorld) return;
  fore.updateWorldMatrix(true, false);
  const qp = new THREE.Quaternion();
  fore.getWorldQuaternion(qp);
  const d = new THREE.Vector3(dirWorld[0], dirWorld[1], dirWorld[2]).normalize();
  const Rw = new THREE.Quaternion().setFromUnitVectors(XAXIS, d);
  handGroup.quaternion.copy(qp.invert().multiply(Rw));
}

/* ── 악기: 원점이 악기 중심, +X 가 악기가 뻗는 방향 ── */
function buildInstrument(partId, pal) {
  const g = new THREE.Group();
  const hand = {};        // 손에 쥐는 도구 (오른손/왼손 본에 붙는다)
  const box = (w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
  };
  const cyl = (r1, r2, len, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 8) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
  };
  const sph = (r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m;
  };
  // 악기 몸통(바이올린·첼로 계열): 길이 X, 폭 Y, 두께 Z
  const bodyShape = (len, wide, mat) => {
    const s = new THREE.Shape();
    s.moveTo(0, -len / 2);
    s.bezierCurveTo(wide * 0.6, -len / 2, wide, -len / 6, wide, len / 8);
    s.bezierCurveTo(wide, len / 2.2, wide * 0.35, len / 2, 0, len / 2);
    s.bezierCurveTo(-wide * 0.35, len / 2, -wide, len / 2.2, -wide, len / 8);
    s.bezierCurveTo(-wide, -len / 6, -wide * 0.6, -len / 2, 0, -len / 2);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.055, bevelEnabled: true, bevelSize: 0.009, bevelThickness: 0.009, curveSegments: 6 });
    geo.center();
    const m = new THREE.Mesh(geo, mat);
    m.rotation.z = -Math.PI / 2;   // 길이를 +X 로
    g.add(m);
    return m;
  };
  // 현 4줄 (한 번의 드로우콜)
  const STRING_MAT = new THREE.LineBasicMaterial({ color: 0xe8e2cf, transparent: true, opacity: 0.85 });
  const strings = (len, spread, y0 = 0, z0 = 0.04) => {
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const yy = y0 + (i - 1.5) * spread;
      pts.push(new THREE.Vector3(-len / 2, yy, z0), new THREE.Vector3(len / 2, yy, z0));
    }
    return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), STRING_MAT);
  };

  switch (partId) {
    /* ── 현악기 ── */
    case 'violin': {
      bodyShape(0.38, 0.094, pal.wood);
      box(0.19, 0.028, 0.024, pal.woodDark, 0.275, 0, 0);          // 목
      sph(0.022, pal.woodDark, 0.375, 0, 0);                       // 줄감개
      box(0.028, 0.046, 0.02, pal.woodDark, 0.02, 0.0, 0.034);      // 브리지
      box(0.09, 0.042, 0.03, pal.black, -0.155, 0, -0.02);          // 턱받침
      g.add(strings(0.40, 0.011, 0, 0.038));                        // 현 4줄
      // f홀 2개 + 테일피스
      box(0.042, 0.009, 0.004, pal.black, -0.02, 0.024, 0.032, 0, 0, 0.35);
      box(0.042, 0.009, 0.004, pal.black, -0.02, -0.024, 0.032, 0, 0, -0.35);
      box(0.055, 0.018, 0.008, pal.black, -0.165, 0, 0.034);
      // 활 — 오른손(몸 기준 -X 쪽 팔)에 쥔다
      hand.L = new THREE.Group();
      const bowGrp = new THREE.Group();
      const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.50, 6), pal.ivory);
      bow.position.set(0.15, 0, 0); bow.rotation.z = Math.PI / 2; bowGrp.add(bow);
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.004, 0.010), pal.ivory);
      hair.position.set(0.15, -0.020, 0); bowGrp.add(hair);
      const frog = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.030, 0.020), pal.black);
      frog.position.set(-0.062, -0.010, 0); bowGrp.add(frog);
      return { group: g, kind: 'violin', hand, bow: bowGrp, bowGrip: 0.10, stringZ: 0.040, bowStrokeAmp: 0.105 };
    }
    case 'cello': {
      bodyShape(0.70, 0.135, pal.wood);
      box(0.32, 0.040, 0.034, pal.woodDark, 0.47, 0, 0);            // 목
      sph(0.028, pal.woodDark, 0.64, 0, 0);
      box(0.038, 0.065, 0.028, pal.woodDark, 0.055, 0, 0.048);
      box(0.20, 0.045, 0.045, pal.woodDark, -0.45, 0, 0.01);        // 엔드핀 (테일 쪽으로 뻗는다)
      cyl(0.014, 0.014, 0.12, pal.silver, -0.54, 0, 0.01, 0, 0, Math.PI / 2, 6);
      g.add(strings(0.72, 0.021, 0, 0.048));
      box(0.065, 0.011, 0.004, pal.black, -0.03, 0.042, 0.043, 0, 0, 0.3);
      box(0.065, 0.011, 0.004, pal.black, -0.03, -0.042, 0.043, 0, 0, -0.3);
      box(0.085, 0.028, 0.01, pal.black, -0.28, 0, 0.048);
      hand.L = new THREE.Group();
      const bowGrp = new THREE.Group();
      const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.62, 6), pal.ivory);
      bow.position.set(0.19, 0, 0); bow.rotation.z = Math.PI / 2; bowGrp.add(bow);
      const hairB = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.005, 0.012), pal.ivory);
      hairB.position.set(0.19, -0.024, 0); bowGrp.add(hairB);
      const frogB = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.032, 0.022), pal.black);
      frogB.position.set(-0.10, -0.012, 0); bowGrp.add(frogB);
      return { group: g, kind: 'cello', hand, bow: bowGrp, bowGrip: 0.13, stringZ: 0.050, bowStrokeAmp: 0.100 };
    }
    case 'contrabass': {
      bodyShape(0.90, 0.165, pal.woodDark);
      box(0.42, 0.048, 0.038, pal.woodDark, 0.60, 0, 0);
      sph(0.033, pal.woodDark, 0.81, 0, 0);
      box(0.055, 0.075, 0.045, pal.woodDark, 0.72, 0, 0);
      g.add(strings(0.94, 0.025, 0, 0.055));
      box(0.095, 0.032, 0.012, pal.black, -0.15, 0, 0.055);
      hand.L = new THREE.Group();
      const bowGrp = new THREE.Group();
      const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.58, 6), pal.ivory);
      bow.position.set(0.17, 0, 0); bow.rotation.z = Math.PI / 2; bowGrp.add(bow);
      const hairC = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.005, 0.012), pal.ivory);
      hairC.position.set(0.17, -0.024, 0); bowGrp.add(hairC);
      const frogC = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.032, 0.022), pal.black);
      frogC.position.set(-0.08, -0.012, 0); bowGrp.add(frogC);
      return { group: g, kind: 'cello', hand, bow: bowGrp, bowGrip: 0.11, stringZ: 0.058, bowStrokeAmp: 0.100 };
    }
    /* ── 목관 ── */
    case 'flute': {
      cyl(0.017, 0.017, 0.60, pal.silver, 0.06, 0, 0, 0, 0, Math.PI / 2, 12);
      cyl(0.022, 0.019, 0.05, pal.silver, 0.35, 0, 0, 0, 0, Math.PI / 2, 12);
      box(0.05, 0.028, 0.02, pal.silver, -0.22, 0.014, 0);          // 취구 판
      // 키 6개 — 은색 키와 검은 패드
      for (let i = 0; i < 6; i++) {
        cyl(0.011, 0.011, 0.008, pal.silver, -0.10 + i * 0.062, 0.014, 0, 0, 0, 0, 6);
        box(0.014, 0.006, 0.012, pal.black, -0.10 + i * 0.062, 0.020, 0);
      }
      cyl(0.009, 0.009, 0.30, pal.silver, 0.06, 0.006, 0.018, 0, 0, Math.PI / 2, 6);  // 키 로드
      return { group: g, kind: 'flute' };
    }
    case 'oboe': {
      cyl(0.011, 0.024, 0.42, pal.woodDark, 0, 0, 0, 0, 0, Math.PI / 2, 10);
      cyl(0.004, 0.009, 0.09, pal.reed, -0.255, 0.008, 0, 0, 0, Math.PI / 2, 6);
      cyl(0.026, 0.030, 0.03, pal.woodDark, 0.21, 0, 0, 0, 0, Math.PI / 2, 10);   // 벨
      for (let i = 0; i < 5; i++) cyl(0.008, 0.008, 0.008, pal.silver, -0.13 + i * 0.052, 0.017, 0, 0, 0, 0, 6);
      return { group: g, kind: 'wind' };
    }
    case 'clarinet': {
      cyl(0.018, 0.030, 0.52, pal.black, 0, 0, 0, 0, 0, Math.PI / 2, 12);
      cyl(0.030, 0.022, 0.09, pal.woodDark, -0.30, 0, 0, 0, 0, Math.PI / 2, 12);
      cyl(0.036, 0.030, 0.05, pal.black, 0.28, 0, 0, 0, 0, Math.PI / 2, 12);      // 벨
      cyl(0.005, 0.005, 0.04, pal.black, -0.35, 0, 0, 0, 0, Math.PI / 2, 5);      // 마우스피스
      box(0.05, 0.007, 0.012, pal.reed, -0.33, 0.008, 0);
      for (let i = 0; i < 6; i++) cyl(0.008, 0.008, 0.008, pal.silver, -0.20 + i * 0.06, 0.020, 0, 0, 0, 0, 6);
      return { group: g, kind: 'wind' };
    }
    case 'recorder': {
      cyl(0.020, 0.026, 0.40, pal.reed, 0, 0, 0, 0, 0, Math.PI / 2, 10);
      for (let i = 0; i < 5; i++) sph(0.007, pal.black, -0.02 + i * 0.055, 0.022, 0);
      return { group: g, kind: 'wind' };
    }
    /* ── 금관 ── */
    case 'trumpet': {
      cyl(0.016, 0.016, 0.36, pal.brass, 0, 0, 0, 0, 0, Math.PI / 2, 10);
      cyl(0.075, 0.018, 0.15, pal.brass, 0.26, 0, 0, 0, 0, -Math.PI / 2, 14);   // 나팔
      // 나팔관 안쪽 어둡게(깊이감)
      cyl(0.066, 0.066, 0.004, new THREE.MeshStandardMaterial({ color: 0x241a0c, roughness: 0.85, metalness: 0.25 }), 0.335, 0, 0, 0, 0, -Math.PI / 2, 14);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.005, 5, 16), pal.gold);
      rim.position.set(0.335, 0, 0); rim.rotation.y = Math.PI / 2; g.add(rim);
      box(0.10, 0.025, 0.025, pal.brass, -0.05, 0.03, 0);                       // 밸브 관
      for (let i = 0; i < 3; i++) {
        cyl(0.009, 0.009, 0.055, pal.gold, -0.10 + i * 0.045, 0.058, 0, 0, 0, 0, 8);
        sph(0.012, pal.ivory, -0.10 + i * 0.045, 0.088, 0);                     // 밸브 캡
      }
      box(0.16, 0.008, 0.016, pal.brass, -0.02, 0.012, 0.022, 0, 0, 0.04);      // 슬라이드
      box(0.10, 0.008, 0.016, pal.brass, -0.12, -0.012, 0.020, 0, 0, -0.03);    // 슬라이드 2
      box(0.07, 0.014, 0.014, pal.brass, -0.20, 0, 0);                          // 마우스피스
      return { group: g, kind: 'brass' };
    }
    case 'horn': {
      // 나팔관 고리가 몸 오른쪽으로 감기고 벨이 오른쪽 뒤 아래로 향한다
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 8, 22), pal.brass);
      t.rotation.y = Math.PI / 2; g.add(t);
      const rimH = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.006, 5, 20), pal.gold);
      rimH.position.set(0.105, 0, 0); rimH.rotation.y = Math.PI / 2; g.add(rimH);
      cyl(0.058, 0.03, 0.14, pal.brass, 0.10, 0, 0, 0, 0, -Math.PI / 2, 12);
      cyl(0.014, 0.014, 0.16, pal.brass, -0.10, 0, 0, 0, 0, Math.PI / 2, 8);
      for (let i = 0; i < 3; i++) cyl(0.008, 0.008, 0.045, pal.gold, -0.06 + i * 0.04, 0.045, 0, 0, 0, 0, 6);
      cyl(0.011, 0.011, 0.05, pal.gold, -0.16, -0.02, 0, 0, 0, Math.PI / 2, 6);  // 마우스피스
      return { group: g, kind: 'brass' };
    }
    /* ── v2.2 신규 5악기 ── */
    case 'snare': {
      // 스탠드 위 작은북 — 원점 = 드럼 가죽 중심, 스탠드는 아래로
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.15, 18), pal.silver);
      g.add(shell);
      const head = new THREE.Mesh(new THREE.CircleGeometry(0.168, 20), pal.ivory);
      head.rotation.x = -Math.PI / 2; head.position.y = 0.076; g.add(head);
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.165, 18), pal.ivory);
      bottom.rotation.x = Math.PI / 2; bottom.position.y = -0.076; g.add(bottom);
      [-1, 1].forEach(sd => {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.170, 0.009, 5, 20), pal.gold);
        hoop.rotation.x = Math.PI / 2; hoop.position.y = sd * 0.074; g.add(hoop);
      });
      // 조임 나사 6개
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        cyl(0.006, 0.006, 0.10, pal.silver, Math.cos(a) * 0.172, 0.02, Math.sin(a) * 0.172, 0, 0, 0, 5);
      }
      // 스탠드 — 가운데 기둥 + 세 다리 + 받침 고리
      cyl(0.014, 0.014, 0.62, pal.black, 0, -0.45, 0, 0, 0, 0, 6);
      for (let k = 0; k < 3; k++) {
        const a = k / 3 * Math.PI * 2 + 0.4;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.34, 5), pal.black);
        leg.position.set(Math.cos(a) * 0.11, -0.70, Math.sin(a) * 0.11);
        leg.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
        g.add(leg);
      }
      const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.012, 5, 20), pal.black);
      cradle.rotation.x = Math.PI / 2; cradle.position.y = -0.10; g.add(cradle);
      // 채 — 각 손에 하나
      const stick = () => {
        const h = new THREE.Group();
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.34, 6), pal.ivory);
        rod.position.x = 0.17; rod.rotation.z = Math.PI / 2; h.add(rod);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.015, 7, 6), pal.wood);
        tip.position.x = 0.34; h.add(tip);
        return h;
      };
      hand.R = stick(); hand.L = stick();
      return { group: g, kind: 'snare', hand };
    }
    case 'bassoon': {
      // 바순 — 길게 두 번 접힌 목관. 원점은 관 가운데, +X 가 벨 쪽
      cyl(0.028, 0.034, 1.02, pal.woodDark, 0.0, 0, 0, 0, 0, Math.PI / 2, 12);       // 앞관
      cyl(0.026, 0.030, 0.78, pal.woodDark, -0.06, 0, -0.055, 0, 0, Math.PI / 2, 12); // 뒤관
      sph(0.042, pal.woodDark, -0.44, 0, -0.028, 1.1, 1.5, 1.1);                     // 부트(아래 굽이)
      cyl(0.044, 0.052, 0.20, pal.woodDark, 0.50, 0.012, 0, 0, 0, Math.PI / 2, 12);  // 벨
      const bell = new THREE.Mesh(new THREE.TorusGeometry(0.053, 0.008, 5, 16), pal.gold);
      bell.position.set(0.60, 0.012, 0); bell.rotation.y = Math.PI / 2; g.add(bell);
      // 보컬(은빛 가는 관) — 입 쪽으로 살짝 휜다
      const bocal = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.20, 6), pal.silver);
      bocal.position.set(-0.50, 0.075, 0.02); bocal.rotation.z = 0.62; g.add(bocal);
      // 키와 손가락 구멍
      for (let i = 0; i < 8; i++) {
        cyl(0.010, 0.010, 0.008, pal.silver, -0.30 + i * 0.095, 0.030, 0, 0, 0, 0, 6);
        box(0.016, 0.006, 0.014, pal.silver, -0.30 + i * 0.095, 0.036, 0);
      }
      cyl(0.006, 0.006, 0.56, pal.silver, 0.06, 0.030, 0.022, 0, 0, Math.PI / 2, 5);
      return { group: g, kind: 'wind' };
    }
    case 'saxophone': {
      // 테너 색소폰 — 금빛 원추관 + 아래 굽이 + 앞으로 벌어진 벨
      const bodyT = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.052, 0.62, 14), pal.gold);
      bodyT.position.set(0.06, 0, 0); bodyT.rotation.z = Math.PI / 2; g.add(bodyT);
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.030, 8, 16, Math.PI), pal.gold);
      bow.position.set(-0.25, 0.0, 0); bow.rotation.set(Math.PI / 2, 0, 0); g.add(bow);
      const bellCone = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.088, 0.22, 16, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xd8b25c, metalness: 0.95, roughness: 0.26, side: THREE.DoubleSide }));
      bellCone.position.set(0.43, 0.02, 0.02); bellCone.rotation.z = -Math.PI / 2; g.add(bellCone);
      const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.008, 5, 20), pal.gold);
      bellRim.position.set(0.545, 0.02, 0.02); bellRim.rotation.y = Math.PI / 2; g.add(bellRim);
      // 마우스피스 · 리드
      cyl(0.014, 0.020, 0.11, pal.black, -0.36, 0.02, 0, 0, 0, Math.PI / 2, 8);
      box(0.05, 0.008, 0.014, pal.reed, -0.40, 0.026, 0);
      // 키 패드
      for (let i = 0; i < 7; i++) {
        cyl(0.014, 0.014, 0.010, pal.ivory, -0.14 + i * 0.072, 0.040, 0, 0, 0, 0, 8);
      }
      cyl(0.007, 0.007, 0.46, pal.gold, 0.06, 0.040, 0.024, 0, 0, Math.PI / 2, 5);
      return { group: g, kind: 'wind' };
    }
    case 'celesta': {
      // 첼레스타 — 작은 건반 악기. 연주자 쪽(+Z)에 건반, 뒤로 울림통
      box(0.92, 0.34, 0.56, pal.woodDark, 0, 0.60, 0.20);         // 울림통
      box(0.96, 0.05, 0.60, pal.woodDark, 0, 0.79, 0.20);         // 상판
      box(0.80, 0.055, 0.20, pal.woodDark, 0, 0.74, 0.47);        // 건반대
      box(0.78, 0.026, 0.17, pal.ivory, 0, 0.775, 0.47);          // 흰 건반
      for (let i = 0; i < 10; i++) box(0.016, 0.022, 0.075, pal.black, -0.34 + i * 0.0755, 0.792, 0.505);
      // 금장 장식 · 악보대
      box(0.86, 0.02, 0.03, pal.gold, 0, 0.66, -0.06);
      box(0.26, 0.016, 0.10, pal.woodDark, 0, 0.905, 0.54, -0.55, 0, 0);
      box(0.24, 0.12, 0.007, pal.ivory, 0, 0.95, 0.57, -0.42, 0, 0);
      // 다리 4개
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => {
        cyl(0.022, 0.024, 0.44, pal.woodDark, sx * 0.38, 0.22, 0.20 + sz * 0.22, 0, 0, 0, 8);
      }));
      return { group: g, kind: 'celesta' };
    }
    case 'trombone': {
      // 트롬본 — 고정관 + 앞뒤로 미끄러지는 슬라이드 + 나팔
      cyl(0.014, 0.014, 0.40, pal.brass, 0.10, 0.028, 0, 0, 0, Math.PI / 2, 10);   // 위쪽 고정관
      const bellCone = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.080, 0.26, 14, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.94, roughness: 0.28, side: THREE.DoubleSide }));
      bellCone.position.set(0.42, 0.012, 0); bellCone.rotation.z = -Math.PI / 2; g.add(bellCone);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.080, 0.007, 5, 18), pal.gold);
      rim.position.set(0.55, 0.012, 0); rim.rotation.y = Math.PI / 2; g.add(rim);
      // 마우스피스
      cyl(0.012, 0.016, 0.09, pal.gold, -0.34, 0.030, 0, 0, 0, Math.PI / 2, 8);
      box(0.05, 0.013, 0.013, pal.brass, -0.30, 0.030, 0);
      // 슬라이드 — 앞뒤로 움직이는 부분(두 관 + 크로스바)
      const slide = new THREE.Group();
      [0.055, -0.055].forEach(zz => {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 8), pal.brass);
        tube.position.set(-0.02, 0, zz); tube.rotation.z = Math.PI / 2; slide.add(tube);
      });
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.10, 0.15), pal.gold);
      cross.position.set(-0.32, 0, 0); slide.add(cross);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.11), pal.brass);
      brace.position.set(0.16, 0, 0); slide.add(brace);
      g.add(slide);
      // 밸브(트리거) 관 — 생김새만
      const trig = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.010, 5, 14), pal.brass);
      trig.position.set(-0.10, 0.055, 0.02); trig.rotation.y = Math.PI / 2; g.add(trig);
      return { group: g, kind: 'brass', slide };
    }
    /* ── 타현·건반 ── */
    case 'harp': {
      // 현이 연주자 쪽(-Z)을 향하도록 통째로 180° 돌려 만든다
      const h = new THREE.Group(); h.rotation.y = Math.PI; g.add(h);
      const hb = (w, ht, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, ht, d), mat);
        m.position.set(x, y, z); m.rotation.set(rx, ry, rz); h.add(m); return m;
      };
      // 받침
      hb(0.66, 0.06, 0.16, pal.gold, 0.01, -0.44, 0);
      // 기둥(연주자 쪽 수직 기둥)
      hb(0.05, 0.90, 0.06, pal.gold, -0.30, 0.015, 0, 0, 0, 0.02);
      // 울림통(비스듬한 사운드보드)
      hb(0.15, 0.90, 0.10, pal.wood, 0.02, 0.02, 0, 0, 0, -0.62);
      hb(0.05, 0.86, 0.03, pal.gold, 0.06, 0.02, 0.055, 0, 0, -0.62);
      // 목(넥) — 기둥 꼭대기에서 울림통 위로 휘는 곡선
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.026, 6, 22, 1.40), pal.gold);
      arc.position.set(0.01, 0.106, 0); arc.rotation.z = 0.87; h.add(arc);
      // 현 24줄 — 목과 울림통 사이를 잇는 부채꼴
      const hp = [];
      const yTop = (x) => 0.44 + 0.075 * Math.sin(Math.PI * (x + 0.30) / 0.56);
      const yBot = (x) => -0.34 + (x + 0.30) / 0.56 * 0.74;
      for (let i = 0; i < 24; i++) {
        const x = -0.27 + (i / 23) * 0.49;
        hp.push(new THREE.Vector3(x, yBot(x), 0.052), new THREE.Vector3(x, yTop(x), 0.052));
      }
      h.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(hp),
        new THREE.LineBasicMaterial({ color: 0xf8ecc8, transparent: true, opacity: 0.66 })));
      // 페달
      for (let i = -1; i <= 1; i++) hb(0.05, 0.02, 0.08, pal.gold, i * 0.12, -0.47, 0.04);
      return { group: g, kind: 'harp' };
    }
    case 'piano': {
      // 그랜드 피아노 — 원점은 연주자가 앉는 자리 바닥, 건반이 연주자(+Z) 쪽을 향한다
      box(1.44, 0.26, 0.86, pal.black, 0, 0.86, 1.02);                     // 몸통 (z 0.59~1.45)
      box(1.30, 0.09, 0.30, pal.black, 0, 0.665, 0.45);                    // 건반대 (z 0.30~0.60)
      box(1.24, 0.026, 0.22, pal.ivory, 0, 0.72, 0.44);                    // 흰 건반
      for (let i = 0; i < 15; i++) box(0.024, 0.030, 0.10, pal.black, -0.558 + i * 0.0797, 0.742, 0.50);
      box(0.10, 0.08, 0.30, pal.black, -0.66, 0.665, 0.45);                // 건반 옆 블록
      box(0.10, 0.08, 0.30, pal.black, 0.66, 0.665, 0.45);
      // 뚜껑 — 왼쪽 모서리를 경첩으로 들어 올린다
      box(1.42, 0.026, 0.84, pal.black, -0.05, 1.21, 1.02, 0, 0, 0.34);
      cyl(0.010, 0.010, 0.50, pal.black, 0.50, 1.00, 0.72, 0, 0, 0.85, 5);  // 뚜껑 지지대
      // 금장 하프 프레임
      box(1.16, 0.02, 0.05, pal.gold, 0, 1.00, 0.64);
      // 악보대
      box(0.36, 0.02, 0.14, pal.woodDark, 0, 0.94, 0.64, -0.45, 0, 0);
      box(0.34, 0.17, 0.01, pal.ivory, 0, 1.00, 0.69, -0.32, 0, 0);
      // 다리 3개
      cyl(0.045, 0.05, 0.72, pal.black, 0.62, 0.36, 0.72, 0, 0, 0, 8);
      cyl(0.045, 0.05, 0.72, pal.black, -0.62, 0.36, 0.72, 0, 0, 0, 8);
      cyl(0.045, 0.05, 0.72, pal.black, 0, 0.36, 1.32, 0, 0, 0, 8);
      // 페달
      box(0.14, 0.02, 0.10, pal.gold, 0, 0.10, 0.30);
      return { group: g, kind: 'piano' };
    }
    /* ── 타악 ── */
    case 'timpani': {
      // 두 개의 팀파니 — 원점은 바닥, 가죽면이 y=0.80 근처
      [-1, 1].forEach(sd => {
        const cx = sd * 0.34;
        const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), pal.brass);
        kettle.position.set(cx, 0, 0); kettle.rotation.x = Math.PI; g.add(kettle);
        const skin = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), pal.felt);
        skin.rotation.x = -Math.PI / 2; skin.position.set(cx, 0.005, 0); g.add(skin);
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.218, 0.011, 5, 18), pal.gold);
        hoop.position.set(cx, 0.004, 0); hoop.rotation.x = Math.PI / 2; g.add(hoop);
        // 받침 다리
        for (let k = 0; k < 3; k++) {
          const a = k / 3 * Math.PI * 2 + 0.5;
          cyl(0.012, 0.012, 0.30, pal.brass, cx + Math.cos(a) * 0.17, -0.30, Math.sin(a) * 0.17, 0, 0, 0, 5);
        }
        // 텐션 로드 6개
        const rods = [];
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          rods.push(new THREE.Vector3(cx + Math.cos(a) * 0.225, 0.0, Math.sin(a) * 0.225),
            new THREE.Vector3(cx + Math.cos(a) * 0.165, -0.20, Math.sin(a) * 0.165));
        }
        g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rods), pal.gold));
      });
      // 말렛 — 각 손에 쥐고 손끝에서 곧바로 내려꽂는다(aim 으로 방향 결정)
      const mallet = () => {
        const h = new THREE.Group();
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.30, 6), pal.ivory);
        stick.position.x = 0.15; stick.rotation.z = Math.PI / 2; h.add(stick);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.030, 8, 6), pal.felt);
        head.position.x = 0.31; h.add(head);
        return h;
      };
      hand.R = mallet(); hand.L = mallet();
      return { group: g, kind: 'timpani', hand };
    }
    case 'chicken': {
      const c = new THREE.Group();
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), pal.rubber);
      b.scale.set(1, 1.1, 1.45); c.add(b);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.085, 0.22, 8), pal.rubber);
      neck.position.set(0, 0.20, 0.13); neck.rotation.x = 0.45; c.add(neck);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), pal.rubber);
      hd.position.set(0, 0.31, 0.22); c.add(hd);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 6), pal.beak);
      beak.position.set(0, 0.30, 0.31); beak.rotation.x = Math.PI / 2; c.add(beak);
      const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), pal.comb);
      wattle.position.set(0, 0.25, 0.29); c.add(wattle);
      for (let i = 0; i < 3; i++) {
        const comb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), pal.comb);
        comb.position.set(0, 0.37 + (i === 1 ? 0.02 : 0), 0.20 - i * 0.04); c.add(comb);
      }
      c.scale.setScalar(0.45);
      g.add(c);
      return { group: g, kind: 'chicken', chook: c };
    }
    case 'potlid': {
      // 냄비 뚜껑 두 장 — 손잡이를 쥐고 안쪽으로 마주 보게 들어 서로 부딪힌다
      const lid = () => {
        const h = new THREE.Group();
        // 손은 손잡이를 쥐고, 뚜껑 판은 손 앞쪽(안쪽)에 선다 → 팔이 판을 뚫지 않는다
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.014, 20), pal.silver);
        disc.rotation.z = Math.PI / 2; disc.position.x = 0.075; h.add(disc);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.008, 5, 22), pal.silver);
        rim.rotation.y = Math.PI / 2; rim.position.x = 0.075; h.add(rim);
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.06, 8), pal.black);
        knob.rotation.z = Math.PI / 2; knob.position.x = 0.042; h.add(knob);
        return h;
      };
      hand.R = lid(); hand.L = lid();
      return { group: g, kind: 'potlid', hand };
    }
    case 'triangle': {
      // +X 쪽(연주자 왼손)에 실로 매달린 트라이앵글, 반대손에 채
      const tri = new THREE.Group();
      const mk = (a, b) => {
        const v = new THREE.Vector3().subVectors(b, a);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, v.length(), 5), pal.gold);
        m.position.copy(a).add(v.clone().multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
        return m;
      };
      const A = new THREE.Vector3(0, 0.10, 0), B = new THREE.Vector3(-0.075, -0.02, 0), C = new THREE.Vector3(0.075, -0.02, 0);
      tri.add(mk(A, B), mk(B, C), mk(C, A));
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.16, 4), pal.ivory);
      str.position.y = 0.18; tri.add(str);
      g.add(tri);
      hand.L = new THREE.Group();
      const beater = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.26, 5), pal.ivory);
      beater.position.set(0.11, 0, 0); beater.rotation.z = Math.PI / 2; hand.L.add(beater);
      return { group: g, kind: 'triangle', tri, hand };
    }
    /* ── 합창단: 두 손으로 받쳐 든 악보 폴더 ── */
    case 'choir': {
      const folder = new THREE.Group();
      const coverMat = new THREE.MeshStandardMaterial({ color: 0x14161f, roughness: 0.5, metalness: 0.1 });
      const pageMat = new THREE.MeshStandardMaterial({ color: 0xfbf6e6, roughness: 0.9 });
      [-1, 1].forEach(sd => {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.012), coverMat);
        panel.position.set(sd * 0.082, 0, 0);
        panel.rotation.y = sd * 0.12;
        folder.add(panel);
        const page = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.235, 0.006), pageMat);
        page.position.set(sd * 0.082, 0.005, 0.008);
        page.rotation.y = sd * 0.12;
        folder.add(page);
        for (let k = 0; k < 4; k++) {
          const ln = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.0016, 0.003), coverMat);
          ln.position.set(sd * 0.082, -0.055 + k * 0.037, 0.013);
          folder.add(ln);
        }
      });
      g.add(folder);
      return { group: g, kind: 'choir', folder };
    }
    case 'fanchoir': {
      // 바닥에 선 선풍기 — 머리가 연주자 얼굴 쪽(-Z)을 향한다
      const fan = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.23, 0.05, 14), pal.black);
      fan.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.02, 8), pal.black);
      pole.position.y = 0.53; fan.add(pole);
      const head = new THREE.Group(); head.position.y = 1.08; head.rotation.y = Math.PI; head.rotation.x = 0.18; fan.add(head);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.020, 6, 20), pal.silver);
      head.add(ring);
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.16, 0.14, 14), pal.black);
      back.rotation.x = Math.PI / 2; back.position.z = -0.10; head.add(back);
      const blades = new THREE.Group(); head.add(blades);
      for (let i = 0; i < 4; i++) {
        const bl = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), pal.silver);
        bl.scale.set(0.42, 1, 0.05);
        bl.position.set(Math.cos(i * Math.PI / 2) * 0.10, Math.sin(i * Math.PI / 2) * 0.10, 0.02);
        bl.rotation.z = i * Math.PI / 2; blades.add(bl);
      }
      g.add(fan);
      return { group: g, kind: 'fanchoir', blades, head };
    }
    default:
      return { group: g, kind: 'none' };
  }
}

/* ── 연주 자세 ────────────────────────────────────────────────────
   at    : 악기 로컬 anchor 점이 놓일 몸 좌표 (몸 정면 +Z, 어깨 y=1.14)
   anchor: 악기 로컬 기준점 (없으면 원점)
   dir   : 악기 로컬 +X 가 향할 방향, roll: 뻗는 축 기준 회전
   L / R : 손이 잡을 위치 — Lloc/Rloc 는 악기 로컬 좌표(자동 변환), L/R 은 몸 좌표 직접 지정
   handR/handL : 손에 쥔 도구의 손 기준 회전, aimR/aimL : 도구가 향할 방향
   style : 애니메이션 종류
   ※ 손 본 이름: R = +X 쪽(연주자 왼손), L = -X 쪽(연주자 오른손) */
const POSES = {
  violin: {
    at: [0.03, 1.195, 0.11], anchor: [-0.155, 0, -0.02], dir: [0.90, 0.24, 0.36], rollTo: [-0.42, 0.84, 0.34],
    Rloc: [0.27, 0, 0.02],
    L: [0.01, 1.15, 0.34],
    poleR: [0.42, 0.90, 0.06], poleL: [-0.42, 0.86, 0.10],
    toolL: [0.72, 0.36, -0.60], style: 'bow',
  },
  cello: {
    at: [0.16, 0.02, 0.44], anchor: [-0.54, 0, 0.01], dir: [0.18, 0.95, -0.25], roll: -0.2, scale: 1.05, sit: true,
    Rloc: [0.45, 0, 0.05],
    L: [-0.02, 0.78, 0.46],
    poleR: [0.42, 0.80, 0.02], poleL: [-0.42, 0.80, 0.10],
    toolL: [0.78, -0.17, -0.59], style: 'bow',
  },
  contrabass: {
    at: [0.26, 0.02, 0.42], anchor: [-0.475, 0, 0], dir: [0.22, 0.95, -0.22], roll: -0.2, scale: 1.15,
    Rloc: [0.42, 0, 0.05],
    L: [-0.02, 0.88, 0.44],
    poleR: [0.46, 0.82, 0.02], poleL: [-0.40, 0.86, 0.06],
    toolL: [0.90, 0.07, -0.42], style: 'bow',
  },
  flute: {
    at: [-0.01, 1.30, 0.10], anchor: [-0.22, 0.012, 0], dir: [-0.96, 0.0, 0.28], roll: 0.15,
    Rloc: [-0.06, 0.012, 0.005], Lloc: [0.18, 0.012, 0.005],
    poleR: [0.30, 0.86, 0.02], poleL: [-0.34, 0.86, 0.06],
    style: 'wind',
  },
  oboe: {
    at: [0.0, 1.318, 0.098], anchor: [-0.29, 0.006, 0], dir: [0.06, -0.62, 0.78], roll: 0.1,
    Rloc: [-0.12, 0.012, 0.004], Lloc: [0.02, 0.012, 0.004],
    poleR: [0.30, 0.84, 0.02], poleL: [-0.32, 0.84, 0.06],
    style: 'wind',
  },
  clarinet: {
    at: [0.0, 1.318, 0.098], anchor: [-0.36, 0.004, 0], dir: [0.05, -0.60, 0.80], roll: 0.1,
    Rloc: [-0.16, 0.014, 0.004], Lloc: [0.02, 0.014, 0.004],
    poleR: [0.30, 0.84, 0.02], poleL: [-0.32, 0.84, 0.06],
    style: 'wind',
  },
  recorder: {
    at: [0.0, 1.312, 0.096], anchor: [-0.19, 0.006, 0], dir: [0.05, -0.56, 0.83], roll: 0.1,
    Rloc: [-0.09, 0.014, 0.004], Lloc: [0.03, 0.014, 0.004],
    poleR: [0.30, 0.84, 0.02], poleL: [-0.32, 0.84, 0.06],
    style: 'wind',
  },
  trumpet: {
    at: [0.02, 1.315, 0.10], anchor: [-0.235, 0, 0], dir: [0.0, -0.13, 0.99], roll: 0,
    Lloc: [-0.055, 0.02, 0.0], Rloc: [-0.12, -0.03, 0.01],
    poleR: [0.32, 0.86, 0.02], poleL: [-0.34, 0.86, 0.06],
    style: 'brass',
  },
  horn: {
    at: [-0.02, 1.315, 0.095], anchor: [-0.17, -0.02, 0], dir: [-0.68, -0.55, 0.48], roll: 0.2, scale: 1.40,
    Lloc: [0.10, 0.0, 0.0], Rloc: [-0.04, 0.05, 0.02],
    poleR: [0.32, 0.86, 0.02], poleL: [-0.34, 0.86, 0.04],
    style: 'brass',
  },
  harp: {
    at: [-0.18, 0.02, 0.44], anchor: [0, -0.45, 0], dir: [0.99, 0.12, -0.06], roll: 0, scale: 1.02,
    Lloc: [0.08, 0.42, -0.06], Rloc: [0.02, 0.28, -0.06],
    poleR: [0.34, 0.76, 0.04], poleL: [-0.36, 0.78, 0.06],
    style: 'pluck',
  },
  piano: {
    pos: [0, 0, 0], dir: [1, 0, 0], roll: 0, sit: true,
    L: [-0.16, 0.72, 0.44], R: [0.16, 0.72, 0.44],
    poleR: [0.40, 0.68, 0.04], poleL: [-0.40, 0.68, 0.04],
    style: 'keys',
  },
  timpani: {
    at: [0, 0.68, 0.36], anchor: [0, 0, 0], dir: [1, 0, 0], roll: 0, scale: 1.0,
    L: [-0.28, 1.02, 0.34], R: [0.28, 1.02, 0.34],
    poleR: [0.40, 0.84, 0.06], poleL: [-0.40, 0.84, 0.06],
    toolR: [0.02, -0.95, 0.30], toolL: [-0.02, -0.95, 0.30], style: 'strike',
  },
  chicken: {
    at: [0.0, 0.96, 0.30], anchor: [0, 0.02, -0.02], dir: [1, 0, 0], roll: 0,
    L: [-0.15, 0.96, 0.30], R: [0.16, 0.98, 0.29],
    poleR: [0.42, 0.82, 0.02], poleL: [-0.42, 0.82, 0.02],
    style: 'squeeze',
  },
  potlid: {
    pos: [0, 0, 0], dir: [1, 0, 0], roll: 0,
    L: [-0.25, 1.03, 0.29], R: [0.25, 1.03, 0.29],
    poleR: [0.44, 0.84, 0.02], poleL: [-0.44, 0.84, 0.02],
    toolR: [-0.90, 0.18, 0.40], toolL: [0.90, 0.18, 0.40], style: 'strike',
  },
  triangle: {
    at: [0.20, 0.96, 0.30], anchor: [0, 0, 0], dir: [1, 0, 0], roll: 0,
    R: [0.20, 1.14, 0.30], L: [-0.02, 1.02, 0.34],
    poleR: [0.44, 0.88, 0.02], poleL: [-0.34, 0.84, 0.06],
    toolL: [0.94, -0.27, -0.21], style: 'ting',
  },
  fanchoir: {
    at: [-0.44, 0, 0.66], anchor: [0, 0, 0], dir: [1, 0, 0], roll: 0, scale: 1.0,
    L: [-0.22, 1.02, 0.24], R: [0.22, 1.02, 0.24],
    poleR: [0.48, 0.86, 0.0], poleL: [-0.50, 0.86, 0.02],
    style: 'choir',
  },
  /* ── v2.2 신규 5악기 자세 ── */
  snare: {
    at: [0, 0.74, 0.40], anchor: [0, 0, 0], dir: [1, 0, 0], roll: 0, scale: 1.0,
    L: [-0.15, 0.99, 0.38], R: [0.15, 0.99, 0.38],
    poleR: [0.40, 0.84, 0.04], poleL: [-0.40, 0.84, 0.04],
    toolR: [0.02, -0.94, 0.34], toolL: [-0.02, -0.94, 0.34], style: 'snare',
  },
  bassoon: {
    at: [0.12, 1.24, 0.12], anchor: [-0.52, 0.02, 0], dir: [0.30, -0.58, 0.76], roll: 0.12,
    Rloc: [-0.18, 0.03, 0.01], Lloc: [0.14, 0.03, 0.01],
    poleR: [0.32, 0.84, 0.02], poleL: [-0.34, 0.84, 0.06],
    style: 'wind',
  },
  saxophone: {
    at: [-0.02, 1.27, 0.12], anchor: [-0.30, 0.02, 0], dir: [0.14, -0.42, 0.90], roll: 0.10, scale: 0.96,
    Rloc: [-0.12, 0.03, 0.01], Lloc: [0.10, 0.03, 0.01],
    poleR: [0.32, 0.84, 0.02], poleL: [-0.34, 0.84, 0.06],
    style: 'brass',
  },
  celesta: {
    pos: [0, 0, 0], dir: [1, 0, 0], roll: 0, sit: true,
    L: [-0.16, 0.72, 0.50], R: [0.16, 0.72, 0.50],
    poleR: [0.40, 0.66, 0.04], poleL: [-0.40, 0.66, 0.04],
    style: 'keys',
  },
  trombone: {
    at: [0.02, 1.30, 0.15], anchor: [-0.28, 0.03, 0], dir: [0.02, -0.06, 0.99], roll: 0, scale: 0.94,
    Lloc: [-0.16, 0.0, 0.0], Rloc: [-0.34, 0.02, 0.01],
    poleR: [0.32, 0.86, 0.02], poleL: [-0.34, 0.86, 0.06],
    style: 'slide',
  },
  choir: {
    at: [0, 1.09, 0.26], anchor: [0, 0, 0], dir: [1, 0, 0], roll: -0.80,
    Lloc: [-0.16, -0.12, 0.01], Rloc: [0.16, -0.12, 0.01],
    poleR: [0.48, 0.80, 0.02], poleL: [-0.48, 0.80, 0.02],
    style: 'sing',
  },
};
const DEFAULT_POSE = {
  pos: [0, 1.05, 0.28], dir: [1, 0, 0], roll: 0,
  L: [-0.20, 1.08, 0.28], R: [0.20, 1.08, 0.28],
  poleL: [-0.44, 0.80, 0.02], poleR: [0.44, 0.80, 0.02], style: 'idle',
};

/* 개발용 — 리그에서 자세 값을 즉시 바꿔 볼 때 쓴다 */
export function overridePose(id, patch) {
  if (!POSES[id] || !patch) return POSES[id];
  Object.assign(POSES[id], patch);
  return POSES[id];
}

export function getPose(id) { return POSES[id]; }

/* ── 턱시도/연미복 텍스처 ─────────────────────────────────────────
   셔츠 V존·라펠·보타이·단추·앞여밈·뒷자락 라인을 몸통 하나의 텍스처에
   직접 그린다. 별도 판·박스를 덧붙이지 않아 뜨거나 겹치는 면이 없다.
   u = 0.5 가 몸 정면(가슴), u = 0 이 등 가운데. */
let TUX_MATS = null;
function tuxTexture(kind) {
  const W = 512, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const vy = (v) => (1 - v) * H;
  const cx = W * 0.5;
  // 새틴 턱시도 바탕 — 가슴 쪽이 살짝 밝고 옆구리는 깊은 검정
  const g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.00, '#0c0e14'); g.addColorStop(0.22, '#14171f');
  g.addColorStop(0.50, '#1b1f2b'); g.addColorStop(0.78, '#14171f');
  g.addColorStop(1.00, '#0c0e14');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // 세로 결(원단 광택)
  for (let i = 0; i < 90; i++) {
    const px = (i / 90) * W + (i % 3) * 1.5;
    x.strokeStyle = `rgba(150,170,210,${0.015 + (i % 5) * 0.004})`;
    x.lineWidth = 1;
    x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H); x.stroke();
  }
  // 어깨 하이라이트
  const sg = x.createLinearGradient(0, 0, 0, H * 0.20);
  sg.addColorStop(0, 'rgba(150,175,225,0.34)');
  sg.addColorStop(1, 'rgba(150,175,225,0)');
  x.fillStyle = sg; x.fillRect(0, 0, W, H * 0.20);

  // 드레스 셔츠 V존 (깃에서 가슴 아래로 좁아지는 삼각)
  x.fillStyle = '#f8f5ec';
  x.beginPath();
  x.moveTo(cx - 46, vy(0.955));
  x.lineTo(cx + 46, vy(0.955));
  x.lineTo(cx + 26, vy(0.735));
  x.lineTo(cx, vy(0.660));
  x.lineTo(cx - 26, vy(0.735));
  x.closePath(); x.fill();
  // 셔츠 단추 플래킷
  x.fillStyle = 'rgba(190,186,172,0.55)';
  x.fillRect(cx - 2, vy(0.900), 4, vy(0.700) - vy(0.900));

  // 새틴 라펠 (좌우 대칭, 어깨에서 가슴으로 흐르는 곡선)
  const lapel = (sd) => {
    x.beginPath();
    x.moveTo(cx + sd * 46, vy(0.955));
    x.lineTo(cx + sd * 104, vy(0.905));
    x.lineTo(cx + sd * 70, vy(0.775));
    x.lineTo(cx + sd * 26, vy(0.735));
    x.closePath();
    const lg = x.createLinearGradient(cx + sd * 20, 0, cx + sd * 88, 0);
    lg.addColorStop(0, 'rgba(38,45,62,0.95)');
    lg.addColorStop(1, 'rgba(14,17,23,0.98)');
    x.fillStyle = lg; x.fill();
    x.strokeStyle = 'rgba(168,188,225,0.35)'; x.lineWidth = 2.4; x.stroke();
  };
  lapel(-1); lapel(1);

  // 셔츠 깃 (검정 새틴 깃이 셔츠 위로 살짝)
  x.fillStyle = '#12151c';
  [-1, 1].forEach(sd => {
    x.beginPath();
    x.moveTo(cx + sd * 10, vy(0.982));
    x.lineTo(cx + sd * 44, vy(0.962));
    x.lineTo(cx + sd * 33, vy(0.905));
    x.lineTo(cx + sd * 10, vy(0.928));
    x.closePath(); x.fill();
  });

  // 보타이
  const by = vy(0.928);
  x.fillStyle = '#080a0f';
  x.beginPath(); x.moveTo(cx, by); x.lineTo(cx - 34, by - 13); x.lineTo(cx - 34, by + 13); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(cx, by); x.lineTo(cx + 34, by - 13); x.lineTo(cx + 34, by + 13); x.closePath(); x.fill();
  x.fillRect(cx - 6, by - 11, 12, 22);
  x.strokeStyle = 'rgba(190,205,235,0.30)'; x.lineWidth = 1.6;
  x.beginPath(); x.moveTo(cx - 32, by - 11); x.lineTo(cx - 6, by - 5); x.stroke();
  x.beginPath(); x.moveTo(cx + 32, by - 11); x.lineTo(cx + 6, by - 5); x.stroke();

  // 앞여밈(코트 자락) — 가슴 아래에서 아래로 흐르는 중심선
  x.strokeStyle = 'rgba(0,0,0,0.65)'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(cx, vy(0.690)); x.lineTo(cx, vy(0.03)); x.stroke();
  // 단추 두 개
  [0.610, 0.545].forEach(v => {
    const r = 5.2;
    const rg = x.createRadialGradient(cx - 1.5, vy(v) - 1.5, 0.5, cx, vy(v), r);
    rg.addColorStop(0, '#cfd8e6'); rg.addColorStop(1, '#5a6272');
    x.fillStyle = rg;
    x.beginPath(); x.arc(cx, vy(v), r, 0, Math.PI * 2); x.fill();
  });
  // 허리 솔기와 자락 밑단
  x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(0, vy(0.30)); x.lineTo(W, vy(0.30)); x.stroke();
  x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(0, vy(0.045), W, 10);
  // 등 가운데 트임(연미복 뒷자락 라인)
  x.strokeStyle = 'rgba(160,180,220,0.20)'; x.lineWidth = 3;
  [0, W].forEach(px => { x.beginPath(); x.moveTo(px, vy(0.46)); x.lineTo(px, vy(0.02)); x.stroke(); });
  // 어깨 솔기 라인
  x.strokeStyle = 'rgba(160,180,220,0.16)'; x.lineWidth = 2.5;
  [0.5 - 0.17, 0.5 + 0.17].forEach(u => {
    x.beginPath(); x.moveTo(u * W, vy(0.90)); x.lineTo(u * W * 1.0, vy(0.99)); x.stroke();
  });

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function tuxMaterial(variant) {
  if (!TUX_MATS) TUX_MATS = [];
  const k = variant % 3;
  if (!TUX_MATS[k]) {
    TUX_MATS[k] = new THREE.MeshStandardMaterial({
      map: tuxTexture(k), roughness: 0.50, metalness: 0.10,
      color: k === 2 ? 0xdfe2ea : 0xffffff,
    });
  }
  return TUX_MATS[k];
}

/* ── 합창단 로브 텍스처 (앞여밈·금장 스톨을 옷감에 직접 그린다) ── */
let GOWN_MAT = null;
function gownTexture() {
  const W = 512, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const cx = W * 0.5;
  const g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#3d0b18'); g.addColorStop(0.5, '#661328'); g.addColorStop(1, '#3d0b18');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 700; i++) {
    x.fillStyle = `rgba(0,0,0,${Math.random() * 0.10})`;
    x.fillRect(Math.random() * W, Math.random() * H, 2, 3 + Math.random() * 6);
  }
  // 흰 앞여밈
  x.fillStyle = '#efe9db';
  x.fillRect(cx - 9, 0, 18, H);
  // 금장 스톨 두 줄
  [-1, 1].forEach(sd => {
    const sg = x.createLinearGradient(cx + sd * 14, 0, cx + sd * 34, 0);
    sg.addColorStop(0, '#8a6a2e'); sg.addColorStop(0.5, '#e6c67a'); sg.addColorStop(1, '#8a6a2e');
    x.fillStyle = sg;
    x.fillRect(cx + sd * 14 - (sd < 0 ? 20 : 0), 0, 20, H);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function gownMaterial() {
  if (!GOWN_MAT) GOWN_MAT = new THREE.MeshStandardMaterial({ map: gownTexture(), roughness: 0.66, metalness: 0.10 });
  return GOWN_MAT;
}

/* 지휘자 자세 (양팔을 앞으로, 오른손은 지휘봉) */
const CONDUCT_POSE = {
  pos: [0, 0, 0], dir: [1, 0, 0], roll: 0,
  L: [-0.34, 1.06, 0.36], R: [0.22, 1.30, 0.40],
  poleL: [-0.58, 0.80, 0.02], poleR: [0.52, 0.82, 0.02], style: 'conduct',
};

function limb(pal, r, len, mat) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, len, 7), mat || pal.coat);
  m.position.y = -len / 2; g.add(m);
  return g;
}

const ARM_L1 = 0.34, ARM_L2 = 0.30;
const SIT_DROP = 0.17;

export function buildCharacter(partId, pal, variant, opts = {}) {
  const part = PART_BY_ID[partId] || { family: 'strings', color: '#d9b25f' };
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const tone = pal.skin[variant % pal.skin.length];
  const hairM = pal.hair[variant % pal.hair.length];
  const bare = !!opts.bare;
  const poseDef = bare ? CONDUCT_POSE : (POSES[partId] || DEFAULT_POSE);
  const sit = !!opts.sit || !!poseDef.sit;

  // 다리
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.62, 0.15), pal.trouser);
  legs.position.y = 0.31; body.add(legs);
  const shoes = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.07, 0.23), pal.black);
  shoes.position.set(0, 0.035, 0.04); body.add(shoes);
  shoes.userData.small = true;
  const smallBits = [shoes];
  // 몸통 — 턱시도/연미복 텍스처 하나로 라펠·셔츠 V존·보타이·단추까지 그린다
  // (별도 판·박스를 덧붙이지 않아 뜨거나 악기와 간섭하는 면이 없다)
  const coatPts = [
    [0.152, 0.600], [0.196, 0.640], [0.206, 0.700], [0.182, 0.800],
    [0.163, 0.900], [0.152, 0.990], [0.168, 1.070], [0.185, 1.140],
    [0.184, 1.190], [0.152, 1.232], [0.113, 1.254],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torsoMat = part.family === 'voice' ? gownMaterial() : tuxMaterial(variant);
  const torso = new THREE.Mesh(new THREE.LatheGeometry(coatPts, 24, Math.PI, Math.PI * 2), torsoMat);
  body.add(torso);
  // 등짝 어깨선이 뾰족하지 않게 살짝 덮는 어깨 캡
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), torsoMat);
  shoulders.position.y = 1.185; shoulders.scale.set(1.02, 0.72, 0.86); body.add(shoulders);

  // 머리 (얼굴 텍스처)
  const head = new THREE.Group(); head.position.y = 1.38; body.add(head);
  const faceMat = tone.clone();
  faceMat.map = faceTexture();
  faceMat.roughness = 0.72;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), faceMat);
  head.add(skull);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 10), hairM);
  hair.scale.set(1.02, 0.88, 1.02); hair.position.y = 0.046; head.add(hair);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.124, 10, 8), hairM);
  hairBack.scale.set(1.0, 1.02, 0.62); hairBack.position.set(0, -0.012, -0.062); head.add(hairBack);
  // 입 — 노래할 때 벌어진다(합창단만)
  let mouth = null;
  if (part.family === 'voice') {
    const mo = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x3d0f13, roughness: 0.55 }));
    mo.position.set(0, -0.042, 0.108);
    mo.scale.set(1.05, 0.5, 0.5);
    head.add(mo);
    mouth = mo;
  }

  // 팔 (어깨 → 팔꿈치 → 손)
  const armL = new THREE.Group(); armL.position.set(-0.19, 1.14, 0); body.add(armL);
  const upperL = limb(pal, 0.047, ARM_L1, pal.coat); armL.add(upperL);
  const foreL = limb(pal, 0.041, ARM_L2, pal.coat); foreL.position.y = -ARM_L1; upperL.add(foreL);
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), bare ? tone : pal.glove);
  handL.position.y = -ARM_L2; foreL.add(handL);

  const armR = new THREE.Group(); armR.position.set(0.19, 1.14, 0); body.add(armR);
  const upperR = limb(pal, 0.047, ARM_L1, pal.coat); armR.add(upperR);
  const foreR = limb(pal, 0.041, ARM_L2, pal.coat); foreR.position.y = -ARM_L1; upperR.add(foreR);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), bare ? tone : pal.glove);
  handR.position.y = -ARM_L2; foreR.add(handR);

  // 합창단 예복(긴 로브) — 다리 대신 바닥까지 내려오는 옷자락과 금장 스톨
  if (part.family === 'voice') {
    legs.visible = false;
    const gownMat = gownMaterial();
    const gown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.40, 1.22, 24, 1, false, Math.PI), gownMat);
    gown.position.y = 0.61; body.add(gown);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.395, 0.016, 6, 28), pal.gold);
    hem.position.y = 0.035; hem.rotation.x = Math.PI / 2; body.add(hem);
    // 앞여밈·금장 스톨은 로브 텍스처에 그려 넣었다 (떠 있는 판 없음)
    // 넓은 소매
    [upperL, upperR].forEach(u => { u.scale.set(1.32, 1.0, 1.32); u.children[0].material = gownMat; });
    [foreL, foreR].forEach(f => { f.scale.set(1.18, 1.0, 1.18); f.children[0].material = gownMat; });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.022, 6, 18), pal.ivory);
    collar.position.set(0, 1.20, 0.01); collar.rotation.x = Math.PI / 2; body.add(collar);
    // 어깨 망토 같은 금장 띠
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.30, 0.26, 16, 1, true), gownMat);
    cape.position.y = 1.10; body.add(cape);
  }

  // 의자에 앉는 자세(피아노) — 벤치·허벅지·정강이를 root 에 만든다
  if (sit) {
    body.position.y = -SIT_DROP;
    legs.visible = false; shoes.visible = false;
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x3a2410, roughness: 0.62 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.38), seatMat);
    seat.position.set(0, 0.435, 0.0); root.add(seat);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.32), pal.velvet);
    cushion.position.set(0, 0.475, 0.0); root.add(cushion);
    [-1, 1].forEach(sd => [-1, 1].forEach(sz => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), seatMat);
      leg.position.set(sd * 0.21, 0.21, sz * 0.14); root.add(leg);
    }));
    // 허벅지(앞으로 수평) · 정강이(아래로) · 신발
    [-1, 1].forEach(sd => {
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.14, 0.36), pal.trouser);
      thigh.position.set(sd * 0.082, 0.44, 0.15); root.add(thigh);
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.40, 0.12), pal.trouser);
      shin.position.set(sd * 0.082, 0.20, 0.31); root.add(shin);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.20), pal.black);
      shoe.position.set(sd * 0.082, 0.03, 0.36); root.add(shoe);
    });
  }

  // 악기
  const inst = bare ? { group: new THREE.Group(), kind: 'none', hand: {} } : buildInstrument(partId, pal);
  const pose = poseDef;

  // 자세 → 악기 배치 (at/anchor 방식 또는 pos 방식)
  const q = new THREE.Quaternion();
  const dirV = new THREE.Vector3(pose.dir[0], pose.dir[1], pose.dir[2]).normalize();
  q.setFromUnitVectors(XAXIS, dirV);
  if (pose.rollTo) {
    // 악기 판(현이 붙은 면)이 향할 방향을 직접 지정 — 바이올린은 현면이
    // 위·왼쪽(연주자 턱)을 향해, 활이 자연스럽게 수평으로 걸친다.
    const tgt = new THREE.Vector3(pose.rollTo[0], pose.rollTo[1], pose.rollTo[2]).normalize();
    tgt.addScaledVector(dirV, -tgt.dot(dirV)).normalize();
    const cur = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    cur.addScaledVector(dirV, -cur.dot(dirV)).normalize();
    const ang = Math.atan2(new THREE.Vector3().crossVectors(cur, tgt).dot(dirV), cur.dot(tgt));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(XAXIS, ang));
  } else if (pose.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(XAXIS, pose.roll));
  const sc = pose.scale || 1;
  const P = new THREE.Vector3();
  if (pose.at) {
    const an = new THREE.Vector3(pose.anchor ? pose.anchor[0] : 0, pose.anchor ? pose.anchor[1] : 0, pose.anchor ? pose.anchor[2] : 0);
    an.multiplyScalar(sc).applyQuaternion(q);
    P.set(pose.at[0], pose.at[1], pose.at[2]).sub(an);
  } else {
    P.set(pose.pos[0], pose.pos[1], pose.pos[2]);
  }
  inst.group.position.copy(P);
  inst.group.quaternion.copy(q);
  if (pose.scale) inst.group.scale.setScalar(pose.scale);
  root.add(inst.group);

  // 악기 로컬 좌표 → 몸 좌표
  const toBody = (loc) => new THREE.Vector3(loc[0], loc[1], loc[2]).multiplyScalar(sc).applyQuaternion(q).add(P);

  // 손에 쥔 도구를 손 본에 붙인다
  if (inst.hand) {
    if (inst.hand.R) {
      inst.hand.R.position.set(0, -ARM_L2, 0.02);
      if (pose.handR) inst.hand.R.rotation.set(pose.handR[0], pose.handR[1], pose.handR[2]);
      foreR.add(inst.hand.R);
    }
    if (inst.hand.L) {
      inst.hand.L.position.set(0, -ARM_L2, 0.02);
      if (pose.handL) inst.hand.L.rotation.set(pose.handL[0], pose.handL[1], pose.handL[2]);
      foreL.add(inst.hand.L);
    }
  }

  // 두 관절 IK 로 손을 악기 위치에 정확히 붙인다
  // (손 목표점은 바닥(root) 기준 좌표 — 앉은 자세는 몸이 0.17 내려가 있으므로 보정)
  const sitUp = sit ? SIT_DROP : 0;
  const L = pose.Lloc ? toBody(pose.Lloc) : new THREE.Vector3(pose.L[0], pose.L[1], pose.L[2]);
  const R = pose.Rloc ? toBody(pose.Rloc) : new THREE.Vector3(pose.R[0], pose.R[1], pose.R[2]);
  L.y += sitUp; R.y += sitUp;
  // 현악기 활 — 손이 아니라 악기에 붙여 현 위에 정확히 얹는다.
  // 팔이 어떻게 움직여도 활은 현과 나란히 미끄러질 뿐 악기 몸통을 뚫지 않는다.
  if (inst.bow) {
    const grip = inst.bowGrip, sz = inst.stringZ;
    const cand = [1, -1].map(sd => ({ sd, p: toBody([0, sd * grip, sz + 0.012]) }));
    const ref = L.clone(); ref.y -= sitUp;
    const pick = cand[0].p.distanceToSquared(ref) <= cand[1].p.distanceToSquared(ref) ? cand[0] : cand[1];
    // 활 로컬 +X → 악기 폭(±Y), 활 로컬 -Y(털) → 악기 +Z(현 쪽)
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, pick.sd, 0),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(-pick.sd, 0, 0),
    );
    const bq = new THREE.Quaternion().setFromRotationMatrix(basis);
    inst.bow.quaternion.copy(bq);
    inst.bow.position.set(0, 0, sz - 0.010);
    inst.bow.userData.by0 = 0;
    inst.bow.userData.q0 = bq.clone();
    inst.group.add(inst.bow);
    L.copy(pick.p); L.y += sitUp;      // 오른손은 활 손잡이(프로크)에
  }
  const poleL = new THREE.Vector3(pose.poleL[0], pose.poleL[1], pose.poleL[2]);
  const poleR = new THREE.Vector3(pose.poleR[0], pose.poleR[1], pose.poleR[2]);
  poleL.y += sitUp; poleR.y += sitUp;
  ikArm(armL, foreL, ARM_L1, ARM_L2, L, poleL);
  ikArm(armR, foreR, ARM_L1, ARM_L2, R, poleR);
  if (pose.aimR) { aimForearm(foreR, new THREE.Vector3(pose.aimR[0], pose.aimR[1], pose.aimR[2])); foreR.userData.base.copy(foreR.quaternion); }
  if (pose.aimL) { aimForearm(foreL, new THREE.Vector3(pose.aimL[0], pose.aimL[1], pose.aimL[2])); foreL.userData.base.copy(foreL.quaternion); }
  // 손에 쥔 도구의 월드 방향을 직접 지정 (활·채·뚜껑 등)
  if (inst.hand) {
    if (pose.toolR && inst.hand.R) aimTool(inst.hand.R, foreR, pose.toolR);
    if (pose.toolL && inst.hand.L) aimTool(inst.hand.L, foreL, pose.toolL);
  }

  // 활 스트로크 — 활의 길이 방향(악기 로컬 ±Y = 현을 가로지르는 방향)으로 활을 미끄러뜨린다.
  // (예전엔 악기 로컬 X — 현을 따라 위아래 — 로 움직여 활이 '걸레질'을 했다)
  // 활을 쥔 오른손도 손잡이를 따라 같이 당기고 밀도록, 같은 방향으로 IK 목표점을 옮겨 다시 잡는다.
  if (inst.bow) {
    const bowDirBody = new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize();
    const gripBase = L.clone();
    const ampLocal = inst.bowStrokeAmp || 0.10;
    inst.bowStroke = (s) => {
      inst.bow.position.y = (inst.bow.userData.by0 || 0) + s * ampLocal;
      _bs.copy(gripBase).addScaledVector(bowDirBody, s * ampLocal * sc);
      ikArm(armL, foreL, ARM_L1, ARM_L2, _bs, poleL);
    };
  }

  // 악보대 (일부 파트만, 낮게·작게) — 합창단은 악보를 손에 들고 부르므로 제외
  if (!bare && !sit && !['piano', 'harp', 'timpani', 'potlid', 'flute', 'contrabass', 'choir', 'fanchoir'].includes(partId) && variant % 2 === 0) {
    const stand = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.86, 5), pal.black);
    pole.position.y = 0.43; stand.add(pole);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.16), pal.black);
    foot.position.y = 0.01; stand.add(foot);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.20, 0.018), pal.black);
    board.position.y = 0.90; board.rotation.x = -0.35; stand.add(board);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.12), new THREE.MeshStandardMaterial({ color: 0x9c9482, roughness: 0.95 }));
    sheet.position.set(0, 0.898, 0.012); sheet.rotation.x = -0.35; stand.add(sheet);
    stand.position.set(0.30, 0, 0.40);
    stand.traverse(o => { if (o.isMesh) { o.userData.small = true; smallBits.push(o); } });
    root.add(stand);
  }

  if (bare) { head.rotation.y = -0.0; }

  return {
    root, body, head, armL, armR, foreL, foreR, handL, handR, inst, mouth, small: smallBits,
    style: pose.style, pose, part, phase: Math.random() * Math.PI * 2, pulse: 0, glow: 0, seed: Math.random(),
    bare, sit,
  };
}
