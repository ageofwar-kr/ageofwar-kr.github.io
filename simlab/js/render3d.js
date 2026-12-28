// 드카 시뮬연구소 v1.1 — Three.js 3D 렌더러 (자유 카메라·프리셋 뷰·Raycaster 인물 클릭·2D 폴백)
import { THREE, clamp, labelSprite, setLabelText, disposeScene } from './r3d-common.js';
import { buildCity } from './r3d-city.js';
import { buildIsland } from './r3d-island.js';
import { buildSubway } from './r3d-subway.js';

const BUILDERS = { city: buildCity, island: buildIsland, subway: buildSubway };

export class Renderer3D {
  constructor(canvas) {
    this.cv = canvas;
    this.ok = false; this.reason = '';
    this.dpr = 1; this.cw = 0; this.ch = 0;
    this.mapId = null; this._world = null;
    this.scene = null;
    this.pos = new Map();
    this.hitTargets = []; this.hitIds = [];
    this._updaters = [];
    this.views = {}; this.limits = { minDist: 12, maxDist: 170, x: 44, z: 32 };
    this.sph = { dist: 80, theta: 0, phi: 0.8 };
    this.target = new THREE.Vector3(0, 0, 0);
    this._goal = null;
    this.labelVis = true; this.follow = false;
    this.preset = 'aerial';
    this.selId = null;
    this._lastT = 0;
    this.onPick = null;
    this.raycaster = new THREE.Raycaster();
    this.cam = new THREE.PerspectiveCamera(40, 1.6, 0.5, 800);
    this._v = new THREE.Vector3();
    try {
      this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' });
      this.gl.outputColorSpace = THREE.SRGBColorSpace;
      this.gl.setPixelRatio(1);
      this.cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; this.reason = 'contextlost'; });
      this.ok = true;
      this._bindPointer();
    } catch (err) {
      this.ok = false; this.reason = String(err && err.message || err);
      console.warn('[render3d] WebGL 초기화 실패 — 2D로 폴백:', err);
    }
  }

  // ---------- 크기 ----------
  resize() {
    const r = this.cv.getBoundingClientRect();
    const cw = Math.max(50, Math.round(r.width)), ch = Math.max(50, Math.round(r.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cw = cw; this.ch = ch; this.dpr = dpr;
    if (this.ok) {
      const w = Math.round(cw * dpr), h = Math.round(ch * dpr);
      if (this.cv.width !== w || this.cv.height !== h) {
        this.gl.setPixelRatio(dpr);
        this.gl.setSize(cw, ch, false);
      }
      this.cam.aspect = cw / ch; this.cam.updateProjectionMatrix();
    }
  }
  fit() { /* 3D는 화면 비율에 맞춰 자동 */ }

  // ---------- 월드 빌드 ----------
  build(sim, mapId) {
    if (!this.ok) return;
    if (this.scene) { disposeScene(this.scene); this.scene = null; }
    const builder = BUILDERS[mapId] || BUILDERS.city;
    const res = builder(sim, this);
    this.mapId = mapId; this._world = sim.world;
    this.scene = res.scene;
    this.pos = res.pos;
    this.hitTargets = res.hit.filter(Boolean);
    this.hitIds = res.hitIds || [];
    this._updaters = res.updaters || [];
    this.views = res.views || {};
    this.limits = Object.assign({ minDist: 12, maxDist: 170, x: 44, z: 32 }, res.limits || {});
    // 선택 링/라벨
    this.selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.04, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
    this.selRing.renderOrder = 18; this.selRing.visible = false; this.selRing.frustumCulled = false;
    this.scene.add(this.selRing);
    this.selLabel = labelSprite('', { size: 1.2, bg: 'rgba(8,12,18,0.92)', border: 'rgba(255,255,255,0.7)' });
    this.selLabel.userData.sel = true; this.selLabel.visible = false; this.selLabel.userData.size = 1.2;
    this.scene.add(this.selLabel);
    this.selId = null;
    // 라벨 표시 상태 반영
    this._applyLabels();
    this.applyView('aerial', false);
  }

  // ---------- 카메라 ----------
  applyView(name, animate = true) {
    const v = this.views[name] || this.views.aerial; if (!v) return;
    this.preset = name;
    const t = v.target || [0, 0, 0];
    if (!animate) {
      this._goal = null;
      this.sph.dist = v.dist; this.sph.theta = v.theta; this.sph.phi = v.phi;
      this.target.set(t[0], t[1], t[2]);
    } else {
      // 세타 최단 회전
      let th = v.theta; while (th - this.sph.theta > Math.PI) th -= Math.PI * 2; while (th - this.sph.theta < -Math.PI) th += Math.PI * 2;
      this._goal = { dist: v.dist, theta: th, phi: v.phi, tx: t[0], ty: t[1], tz: t[2] };
    }
  }
  resetCamera() { this.follow = false; this.applyView('aerial', true); }
  setPresetView(name) { this.applyView(name, true); }
  setFollow(v) { this.follow = !!v; }
  toggleLabels(force) { this.labelVis = force === undefined ? !this.labelVis : !!force; this._applyLabels(); return this.labelVis; }
  _applyLabels() {
    if (!this.scene) return;
    this.scene.traverse(o => { if (o.userData && o.userData.label && !o.userData.sel) o.visible = this.labelVis; });
  }
  zoomBy(f) {
    this.sph.dist = clamp(this.sph.dist * f, this.limits.minDist, this.limits.maxDist);
    if (this._goal) this._goal.dist = clamp(this._goal.dist * f, this.limits.minDist, this.limits.maxDist);
  }
  panBy(dx, dy) {
    const f = this.sph.dist * 0.0013;
    const right = this._v.set(1, 0, 0).applyQuaternion(this.cam.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.cam.quaternion);
    this.target.addScaledVector(right, -dx * f).addScaledVector(up, dy * f);
    this.target.x = clamp(this.target.x, -this.limits.x, this.limits.x);
    this.target.z = clamp(this.target.z, -this.limits.z, this.limits.z);
    if (this._goal) { this._goal.tx = this.target.x; this._goal.ty = this.target.y; this._goal.tz = this.target.z; }
  }

  // ---------- 포인터 컨트롤 (회전·줌·팬·핀치·클릭) ----------
  _bindPointer() {
    const cv = this.cv;
    const pts = new Map();
    let drag = null, pinch = null;
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      try { cv.setPointerCapture(e.pointerId); } catch { /* noop */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, button: e.button, moved: 0, t: performance.now(), shift: e.shiftKey };
      else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; drag = null; }
    });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        if (d > 0 && pinch.d > 0) this.zoomBy(pinch.d / d);
        this.panBy(cx - pinch.cx, cy - pinch.cy);
        pinch = { d, cx, cy };
        return;
      }
      if (drag && e.pointerId === drag.id) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        drag.x = e.clientX; drag.y = e.clientY;
        if (drag.button === 2 || drag.button === 1 || drag.shift) this.panBy(dx, dy);
        else {
          this._goal = null;
          this.sph.theta -= dx * 0.0055;
          this.sph.phi = clamp(this.sph.phi - dy * 0.0045, 0.16, 1.46);
        }
      }
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (drag && drag.id === e.pointerId) {
        const wasClick = drag.moved < 8 && drag.button === 0 && performance.now() - drag.t < 650;
        drag = null;
        if (wasClick) this._click(e);
      }
      if (pts.size === 0) drag = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => {
      if (!this.ok) return;
      e.preventDefault(); this.zoomBy(Math.exp(e.deltaY * 0.0012));
    }, { passive: false });
  }
  _click(e) {
    if (!this.ok || !this.onPick) return;
    const r = this.cv.getBoundingClientRect();
    const id = this.pick(e.clientX - r.left, e.clientY - r.top);
    if (id != null) this.onPick(id);
  }

  // ---------- 레이캐스팅 피킹 (실패 시 화면 근접 투영 폴백) ----------
  raycastPick(sx, sy) {
    if (!this.ok || !this.cw || !this.hitTargets.length) return null;
    const nx = (sx / this.cw) * 2 - 1, ny = -(sy / this.ch) * 2 + 1;
    this.raycaster.setFromCamera({ x: nx, y: ny }, this.cam);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    for (const h of hits) {
      if (h.object && h.object.userData && h.object.userData.pid != null && h.object.userData.pid >= 0) return h.object.userData.pid;
      if (h.instanceId != null) { const pid = this.hitIds[h.instanceId]; if (pid != null && pid >= 0) return pid; }
    }
    return null;
  }
  pick(sx, sy) {
    if (!this.ok || !this.cw) return null;
    const rc = this.raycastPick(sx, sy);
    if (rc != null) return rc;
    let best = null, bd = 28 * 28;
    const v = this._v;
    for (const [id, p] of this.pos) {
      v.set(p[0], p[1] + 0.6, p[2]).project(this.cam);
      if (v.z > 1 || v.z < -1) continue;
      const px = (v.x * 0.5 + 0.5) * this.cw, py = (-v.y * 0.5 + 0.5) * this.ch;
      const d = (px - sx) ** 2 + (py - sy) ** 2;
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  // ---------- 프레임 ----------
  render(sim, ui = {}) {
    if (!this.ok) return;
    this.resize();
    if (!this.scene || this.mapId !== sim.mapId || this._world !== sim.world) this.build(sim, sim.mapId);
    const now = performance.now();
    const nowS = now / 1000;
    const t = sim.time;
    const dt = Math.min(0.1, Math.max(0, (now - this._lastT) / 1000 || 0.016));
    this._lastT = now;

    for (const fn of this._updaters) { try { fn(sim, t, dt, now); } catch (err) { if (!this._uerr) { this._uerr = true; console.error('[render3d] updater', err); } } }

    // 선택 링/라벨
    const sel = (ui.selectedId != null) ? this.pos.get(ui.selectedId) : null;
    if (sel) {
      if (this.selId !== ui.selectedId) {
        this.selId = ui.selectedId;
        const p = sim.findPerson(ui.selectedId);
        setLabelText(this.selLabel, p ? `${p.name}${p.nick ? ` · ${p.nick}` : ''}` : '', { fg: '#ffffff', bg: 'rgba(8,12,18,0.92)', border: 'rgba(255,255,255,0.7)' });
      }
      this.selRing.visible = true;
      this.selRing.position.set(sel[0], sel[1] + 0.08, sel[2]);
      this.selRing.scale.setScalar(1 + 0.12 * Math.sin(nowS * 5));
      this.selLabel.visible = this.labelVis;
      this.selLabel.position.set(sel[0], sel[1] + 2.4, sel[2]);
    } else { this.selRing.visible = false; this.selLabel.visible = false; this.selId = null; }

    // 카메라 추적
    if (this.follow && sel) {
      const k = 0.1;
      this.target.x += (sel[0] - this.target.x) * k;
      this.target.z += (sel[2] - this.target.z) * k;
      this.target.y += (sel[1] + 0.8 - this.target.y) * k;
      if (this._goal) { this._goal.tx = this.target.x; this._goal.ty = this.target.y; this._goal.tz = this.target.z; }
    }
    if (this._goal) {
      const g = this._goal; const k = 0.16;
      this.sph.dist += (g.dist - this.sph.dist) * k;
      this.sph.theta += (g.theta - this.sph.theta) * k;
      this.sph.phi += (g.phi - this.sph.phi) * k;
      this.target.x += (g.tx - this.target.x) * k;
      this.target.y += (g.ty - this.target.y) * k;
      this.target.z += (g.tz - this.target.z) * k;
      if (Math.abs(g.dist - this.sph.dist) < 0.08 && Math.abs(g.theta - this.sph.theta) < 0.003 && Math.abs(g.phi - this.sph.phi) < 0.003
        && Math.abs(g.tx - this.target.x) < 0.03 && Math.abs(g.ty - this.target.y) < 0.03 && Math.abs(g.tz - this.target.z) < 0.03) this._goal = null;
    }
    const sp = Math.sin(this.sph.phi), cp = Math.cos(this.sph.phi);
    this.cam.position.set(
      this.target.x + this.sph.dist * sp * Math.sin(this.sph.theta),
      this.target.y + this.sph.dist * cp,
      this.target.z + this.sph.dist * sp * Math.cos(this.sph.theta));
    this.cam.lookAt(this.target);
    this.cam.updateMatrixWorld();
    this.gl.render(this.scene, this.cam);
  }

  /** 테스트/디버그용 카메라 상태 */
  camState() {
    return { ok: this.ok, mapId: this.mapId, dist: +this.sph.dist.toFixed(2), theta: +this.sph.theta.toFixed(3), phi: +this.sph.phi.toFixed(3), tx: +this.target.x.toFixed(2), ty: +this.target.y.toFixed(2), tz: +this.target.z.toFixed(2), preset: this.preset, follow: this.follow, labels: this.labelVis, labelsCount: (() => { let n = 0; if (this.scene) this.scene.traverse(o => { if (o.userData && o.userData.label) n++; }); return n; })(), people: this.pos.size };
  }
}
