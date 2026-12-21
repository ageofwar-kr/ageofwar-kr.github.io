/* 💥 연쇄 폭발 — 도파민 파괴 v1.0 | 드카게임즈 (Draka Games) */
(function () {
'use strict';
window.__BOOM_ERRORS = [];
window.addEventListener('error', function (e) { window.__BOOM_ERRORS.push(String(e.message || e.error || e)); });

var canvas = document.getElementById('gl');
var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
if ('sRGBEncoding' in THREE) { renderer.outputEncoding = THREE.sRGBEncoding; }
renderer.shadowMap.enabled = false;

var scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e16);
scene.fog = new THREE.Fog(0x0b0e16, 70, 150);

var camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 400);
var hemi = new THREE.HemisphereLight(0xbfd4ff, 0x1a1410, 0.95);
scene.add(hemi);
var sun = new THREE.DirectionalLight(0xfff1dd, 1.0);
sun.position.set(18, 34, 20);
scene.add(sun);
var rim = new THREE.DirectionalLight(0xff7a3d, 0.35);
rim.position.set(-20, 10, -18);
scene.add(rim);

/* ---------------- CANNON world ---------------- */
var world = new CANNON.World();
world.gravity.set(0, -22, 0);
world.broadphase = new CANNON.SAPBroadphase(world);
world.solver.iterations = 8;
world.allowSleep = true;
var physMat = new CANNON.Material('std');
world.addContactMaterial(new CANNON.ContactMaterial(physMat, physMat, { friction: 0.55, restitution: 0.12 }));
world.defaultContactMaterial.friction = 0.55;
world.defaultContactMaterial.restitution = 0.12;

var groundBody = new CANNON.Body({ mass: 0, material: physMat, shape: new CANNON.Plane() });
groundBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
world.addBody(groundBody);

/* ---------------- scene statics ---------------- */
var groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ color: 0x1b2233, roughness: 0.95 }));
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.position.y = 0;
scene.add(groundMesh);
var grid = new THREE.GridHelper(200, 50, 0x33405e, 0x232c42);
grid.position.y = 0.02;
scene.add(grid);
var riverMesh = new THREE.Mesh(new THREE.PlaneGeometry(31, 13), new THREE.MeshStandardMaterial({ color: 0x134a7a, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.85 }));
riverMesh.rotation.x = -Math.PI / 2;
riverMesh.position.set(0, 0.03, 0);
riverMesh.visible = false;
scene.add(riverMesh);

/* ---------------- materials ---------------- */
var BOXG = new THREE.BoxGeometry(1, 1, 1);
var SPHG = new THREE.SphereGeometry(1, 18, 12);
var CYLG = new THREE.CylinderGeometry(1, 1, 1, 18);
function mat(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.8, metalness: 0.1 }, o || {})); }
var MATS = {
  concrete: mat(0xb9b3a6, { roughness: 0.9 }),
  concreteDark: mat(0x6f7686, { roughness: 0.9 }),
  glass: mat(0x64d2ff, { roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.72, emissive: 0x0a3a55 }),
  steel: mat(0x8b97a8, { roughness: 0.35, metalness: 0.75 }),
  barrel: mat(0xe0261b, { roughness: 0.45, metalness: 0.35, emissive: 0x3a0600 }),
  powder: mat(0x8a4b25, { roughness: 0.8, metalness: 0.05 }),
  carA: mat(0x2f7de1, { roughness: 0.3, metalness: 0.6 }),
  carB: mat(0xf2c230, { roughness: 0.3, metalness: 0.6 }),
  carC: mat(0xe6ecf3, { roughness: 0.3, metalness: 0.6 }),
  pier: mat(0x7c8494, { roughness: 0.9 }),
  deck: mat(0xc9c4b8, { roughness: 0.85 }),
  wall: mat(0x9c9483, { roughness: 0.95 }),
  staticStone: mat(0x565d6b, { roughness: 0.95 }),
  ball: mat(0x30363f, { roughness: 0.25, metalness: 0.9 }),
  c4: mat(0x22262d, { roughness: 0.6, metalness: 0.3 }),
  meteor: new THREE.MeshBasicMaterial({ color: 0xff7a1a }),
  bomb: mat(0x3b3f47, { roughness: 0.4, metalness: 0.7 }),
  black: new THREE.MeshBasicMaterial({ color: 0x05030a })
};

/* ---------------- state ---------------- */
var things = [];
var projs = [];      // physics projectiles
var kin = [];        // kinematic shells / meteors / blackholes
var charges = [];
var pending = [];    // {t, fn}
var particles = [];
var rings = [];
var flashes = [];
var lightPool = [];
var shake = 0;
var soundOn = true;
var slowMo = false;
var stageName = 'tower';
var weapon = 'cannon';
var destroyedCount = 0;
var totalThings = 0;
var damage = 0;
var chainCombo = 0;
var chainTimer = 0;
var maxCombo = 0;
var ready = false;
var statsDirty = true;
var expLog = [];

var cam = { azim: 0, elev: 0.3, radius: 40, target: new THREE.Vector3(0, 5, 0), shakeV: new THREE.Vector3() };
var VIEWS = {
  front: { azim: 0, elev: 0.27, radius: 40, ty: 5 },
  side: { azim: 1.15, elev: 0.3, radius: 38, ty: 5 },
  aerial: { azim: 0.4, elev: 1.02, radius: 46, ty: 2 }
};

/* ---------------- audio ---------------- */
var actx = null, noiseBuf = null;
function ensureAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    actx = new AC();
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 1.2, actx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { actx = null; }
}
function boomSound(strength) {
  if (!soundOn || !actx) return;
  try {
    var t = actx.currentTime;
    var g = actx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.min(0.95, 0.55 * strength), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    g.connect(actx.destination);
    var src = actx.createBufferSource();
    src.buffer = noiseBuf;
    var lp = actx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 0.5);
    src.connect(lp); lp.connect(g); src.start(t); src.stop(t + 0.9);
    var o = actx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(26, t + 0.55);
    var og = actx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(Math.min(0.9, 0.6 * strength), t + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(og); og.connect(actx.destination); o.start(t); o.stop(t + 0.75);
  } catch (e) {}
}

/* ---------------- particles ---------------- */
var PTEX = (function () {
  var c = document.createElement('canvas'); c.width = c.height = 64;
  var g = c.getContext('2d');
  var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  var tx = new THREE.CanvasTexture(c);
  return tx;
})();
function makePool(max, size, additive) {
  var geo = new THREE.BufferGeometry();
  var pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
  for (var i = 0; i < max; i++) pos[i * 3 + 1] = -999;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  var m = new THREE.PointsMaterial({ size: size, map: PTEX, alphaTest: 0.02, vertexColors: true, transparent: true, opacity: additive ? 0.95 : 0.55, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  var pts = new THREE.Points(geo, m);
  pts.frustumCulled = false;
  scene.add(pts);
  return { geo: geo, pos: pos, col: col, max: max, list: [], cursor: 0 };
}
var firePool = makePool(520, 1.15, true);
var smokePool = makePool(360, 2.1, false);
var shardPool = makePool(280, 0.5, true);
var pools = [firePool, smokePool, shardPool];

function emit(pool, x, y, z, vx, vy, vz, life, r, g, b) {
  var p = pool.list[pool.cursor % pool.max];
  if (!p) { p = {}; pool.list[pool.cursor % pool.max] = p; }
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.max = life; p.r = r; p.g = g; p.b = b;
  pool.cursor++;
}
function updatePool(pool, dt, gravity, drag) {
  var pos = pool.pos, col = pool.col, n = 0;
  for (var i = 0; i < pool.max; i++) {
    var p = pool.list[i];
    if (!p) { pos[i * 3 + 1] = -999; continue; }
    p.life -= dt;
    if (p.life <= 0) { pool.list[i] = null; pos[i * 3 + 1] = -999; continue; }
    p.vy -= gravity * dt; p.vx *= drag; p.vz *= drag; p.vy *= drag;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.05) { p.y = 0.05; p.vy = -p.vy * 0.3; p.vx *= 0.6; p.vz *= 0.6; }
    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    var k = Math.max(0, p.life / p.max);
    col[i * 3] = p.r * k; col[i * 3 + 1] = p.g * k; col[i * 3 + 2] = p.b * k;
    n++;
  }
  pool.geo.attributes.position.needsUpdate = true;
  pool.geo.attributes.color.needsUpdate = true;
}

function burst(x, y, z, scale, kind) {
  var i, a, sp, up;
  var nf = Math.round(26 * scale), ns = Math.round(14 * scale);
  for (i = 0; i < nf; i++) {
    a = Math.random() * Math.PI * 2; sp = (2 + Math.random() * 9) * scale; up = (1 + Math.random() * 9) * scale;
    emit(firePool, x + Math.cos(a) * 0.4, y + Math.random() * 0.6, z + Math.sin(a) * 0.4, Math.cos(a) * sp, up, Math.sin(a) * sp,
      0.3 + Math.random() * 0.55, 1.0, 0.35 + Math.random() * 0.45, 0.05);
  }
  for (i = 0; i < ns; i++) {
    a = Math.random() * Math.PI * 2; sp = (1 + Math.random() * 4) * scale; up = (1.5 + Math.random() * 5) * scale;
    var c = 0.28 + Math.random() * 0.25;
    emit(smokePool, x + (Math.random() - 0.5) * 1.2, y + Math.random(), z + (Math.random() - 0.5) * 1.2, Math.cos(a) * sp, up, Math.sin(a) * sp,
      0.9 + Math.random() * 0.9, c, c, c + 0.03);
  }
  if (kind === 'glass') {
    for (i = 0; i < 14; i++) {
      a = Math.random() * Math.PI * 2; sp = 2 + Math.random() * 7;
      emit(shardPool, x, y, z, Math.cos(a) * sp, 2 + Math.random() * 7, Math.sin(a) * sp, 0.5 + Math.random() * 0.4, 0.45, 0.9, 1.0);
    }
  } else {
    for (i = 0; i < Math.round(10 * scale); i++) {
      a = Math.random() * Math.PI * 2; sp = 3 + Math.random() * 9;
      emit(shardPool, x, y, z, Math.cos(a) * sp, 3 + Math.random() * 9, Math.sin(a) * sp, 0.5 + Math.random() * 0.5, 1.0, 0.62, 0.2);
    }
  }
}

function ring(x, y, z, maxR, color) {
  var m = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 40), new THREE.MeshBasicMaterial({ color: color || 0xffa040, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, Math.max(0.15, y), z);
  scene.add(m);
  rings.push({ m: m, t: 0, dur: 0.55, maxR: maxR });
}

function flashLight(x, y, z, intensity, dist) {
  var L = lightPool.pop();
  if (!L) { L = new THREE.PointLight(0xff8a3d, 0, 40); scene.add(L); }
  L.position.set(x, y, z); L.intensity = intensity; L.distance = dist || 36; L.visible = true;
  flashes.push({ L: L, t: 0, dur: 0.4, max: intensity });
}

/* ---------------- things ---------------- */
function addThing(o) {
  var matr = MATS[o.kind] || MATS.concrete;
  var isCyl = o.shape === 'cyl';
  var mesh = new THREE.Mesh(isCyl ? CYLG : BOXG, matr);
  if (isCyl) mesh.scale.set(o.w / 2, o.h, o.w / 2); else mesh.scale.set(o.w, o.h, o.d);
  mesh.position.set(o.x, o.y, o.z);
  if (o.rotY) mesh.rotation.y = o.rotY;
  scene.add(mesh);

  var body = new CANNON.Body({ mass: o.mass, material: physMat });
  body.addShape(new CANNON.Box(new CANNON.Vec3(o.w / 2, o.h / 2, o.d / 2)));
  body.position.set(o.x, o.y, o.z);
  if (o.rotY) body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), o.rotY);
  body.linearDamping = 0.03; body.angularDamping = 0.08;
  body.allowSleep = true; body.sleepSpeedLimit = 0.45; body.sleepTimeLimit = 0.35;
  world.addBody(body);

  var t = {
    kind: o.kind, mesh: mesh, body: body, mass: o.mass, value: o.value || 0,
    destroyed: false, exploded: false, removed: false,
    hw: o.w / 2, hh: o.h / 2, hd: o.d / 2,
    home: new THREE.Vector3(o.x, o.y, o.z),
    isBarrel: o.kind === 'barrel' || o.kind === 'powder'
  };
  body.__thing = t;
  things.push(t);
  return t;
}

function addStatic(x, y, z, w, h, d) {
  var mesh = new THREE.Mesh(BOXG, MATS.staticStone);
  mesh.scale.set(w, h, d); mesh.position.set(x, y, z); scene.add(mesh);
  var body = new CANNON.Body({ mass: 0, material: physMat, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)) });
  body.position.set(x, y, z); world.addBody(body);
  return { mesh: mesh, body: body };
}

function clearStage() {
  things.forEach(function (t) { scene.remove(t.mesh); if (!t.removed) { try { world.removeBody(t.body); } catch (e) {} } });
  things = [];
  projs.forEach(function (p) { scene.remove(p.mesh); try { world.removeBody(p.body); } catch (e) {} });
  projs = [];
  kin.forEach(function (k) { scene.remove(k.mesh); });
  kin = [];
  charges.forEach(function (c) { scene.remove(c.mesh); });
  charges = [];
  pending = [];
  statics.forEach(function (s) { scene.remove(s.mesh); try { world.removeBody(s.body); } catch (e) {} });
  statics = [];
  destroyedCount = 0; totalThings = 0; damage = 0; chainCombo = 0; chainTimer = 0; expLog = [];
  comboEl.classList.remove('show');
  statsDirty = true;
}
var statics = [];

/* ---------------- stages ---------------- */
function buildTower() {
  var cols = [-1.7, 0, 1.7];
  for (var L = 0; L < 11; L++) {
    for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) {
      var cx = cols[i], cz = cols[j];
      if (L >= 9 && Math.abs(cx) > 1 && Math.abs(cz) > 1) continue;
      var barrel = (L === 2 || L === 4 || L === 6 || L === 8 || L === 10) && ((i * 3 + j * 2 + L) % 4 === 0);
      if (barrel) addThing({ x: cx, y: 0.65 + L * 1.0, z: cz, w: 1.0, h: 1.3, d: 1.0, shape: 'cyl', kind: 'barrel', mass: 8, value: 2e8 });
      else addThing({ x: cx, y: 0.5 + L * 1.0, z: cz, w: 1.6, h: 1.0, d: 1.6, kind: L % 3 === 0 ? 'steel' : 'concrete', mass: 6, value: L % 3 === 0 ? 1.2e8 : 6e7 });
    }
  }
  for (var k = 0; k < 6; k++) {
    var a = k / 6 * Math.PI * 2;
    addThing({ x: Math.cos(a) * 4.6, y: 0.65, z: Math.sin(a) * 4.6, w: 1.0, h: 1.3, d: 1.0, shape: 'cyl', kind: 'barrel', mass: 8, value: 2e8 });
  }
}

function buildCity() {
  var blds = [
    { x: -8, z: -1, cols: 2, rows: 2, h: 10 },
    { x: 1, z: -2, cols: 2, rows: 2, h: 11 },
    { x: 9, z: -1, cols: 2, rows: 1, h: 8 }
  ];
  var carKinds = ['carA', 'carB', 'carC'];
  blds.forEach(function (b) {
    for (var L = 0; L < b.h; L++) for (var i = 0; i < b.cols; i++) for (var j = 0; j < b.rows; j++) {
      var x = b.x + (i - (b.cols - 1) / 2) * 2.0;
      var z = b.z + (j - (b.rows - 1) / 2) * 2.0;
      var y = 0.5 + L * 1.0;
      if (L === 0) addThing({ x: x, y: y, z: z, w: 2.0, h: 1.0, d: 2.0, kind: 'steel', mass: 14, value: 1.2e8 });
      else addThing({ x: x, y: y, z: z, w: 2.0, h: 1.0, d: 2.0, kind: 'glass', mass: 3, value: 2.5e7 });
    }
  });
  var carXs = [-12, -4.5, -0.5, 4.5, 8.5, 12.5];
  carXs.forEach(function (x, i) {
    addThing({ x: x, y: 0.45, z: 4.7 + (i % 2) * 0.5, w: 1.8, h: 0.9, d: 3.6, kind: carKinds[i % 3], mass: 25, value: 3e8 });
  });
  [[-6, 3.4], [-2.5, 6.2], [2.2, 3.6], [6.5, 6.0], [11, 3.5]].forEach(function (p) {
    addThing({ x: p[0], y: 0.65, z: p[1], w: 1.0, h: 1.3, d: 1.0, shape: 'cyl', kind: 'barrel', mass: 8, value: 2e8 });
  });
}

function buildBridge() {
  riverMesh.visible = true;
  statics.push(addStatic(-15.5, 4, 0, 3, 8, 6));
  statics.push(addStatic(15.5, 4, 0, 3, 8, 6));
  [-9, 0, 9].forEach(function (x) {
    addThing({ x: x, y: 4, z: 0, w: 1.6, h: 8, d: 4.4, kind: 'pier', mass: 600, value: 2e9 });
  });
  for (var i = 0; i < 5; i++) {
    var x = -12.8 + i * 6.4;
    addThing({ x: x, y: 8.3, z: 0, w: 6.3, h: 0.6, d: 5.2, kind: 'deck', mass: 180, value: 1.5e9 });
  }
  var carKinds = ['carA', 'carB', 'carC', 'carA'];
  [-10, -3.2, 3.4, 10.2].forEach(function (x, i) {
    addThing({ x: x, y: 9.55, z: i % 2 ? 1.0 : -1.0, w: 3.2, h: 0.8, d: 1.6, kind: carKinds[i], mass: 25, value: 3e8 });
  });
  [-6.4, 0, 6.4].forEach(function (x) {
    addThing({ x: x, y: 9.25, z: 0, w: 1.0, h: 1.3, d: 1.0, shape: 'cyl', kind: 'barrel', mass: 8, value: 2e8 });
  });
  addThing({ x: -9, y: 9.0, z: -1.6, w: 1.0, h: 1.0, d: 1.0, kind: 'steel', mass: 12, value: 1.2e8 });
  addThing({ x: 9, y: 9.0, z: 1.6, w: 1.0, h: 1.0, d: 1.0, kind: 'steel', mass: 12, value: 1.2e8 });
}

function buildCastle() {
  // front/back walls (z = ±6) with gate gap on front
  for (var side = -1; side <= 1; side += 2) {
    for (var ix = 0; ix < 8; ix++) {
      if (side === 1 && (ix === 3 || ix === 4)) continue; // gate
      var x = -5.25 + ix * 1.5;
      for (var L = 0; L < 2; L++) addThing({ x: x, y: 0.5 + L, z: side * 6, w: 1.4, h: 1.0, d: 1.0, kind: 'wall', mass: 7, value: 8e7 });
    }
  }
  // side walls
  for (var sx = -1; sx <= 1; sx += 2) {
    for (var iz = 0; iz < 7; iz++) {
      var z = -4.5 + iz * 1.5;
      for (var L2 = 0; L2 < 2; L2++) addThing({ x: sx * 6, y: 0.5 + L2, z: z, w: 1.0, h: 1.0, d: 1.4, kind: 'wall', mass: 7, value: 8e7 });
    }
  }
  // corner towers
  [[-6, -6], [6, -6], [-6, 6], [6, 6]].forEach(function (c, ci) {
    for (var L3 = 0; L3 < 4; L3++) addThing({ x: c[0], y: 2.5 + L3, z: c[1], w: 1.6, h: 1.0, d: 1.6, kind: L3 === 3 ? 'powder' : 'concreteDark', mass: L3 === 3 ? 10 : 12, value: L3 === 3 ? 2.5e8 : 8e7 });
  });
  // powder barrels inside
  [[-3, -2.5], [0, -3.2], [3, -2.5], [-2.2, 0.6], [2.2, 0.6], [0, 0], [-3.4, 3.2], [3.4, 3.2]].forEach(function (p) {
    addThing({ x: p[0], y: 0.65, z: p[1], w: 1.0, h: 1.3, d: 1.0, shape: 'cyl', kind: 'powder', mass: 8, value: 2.5e8 });
  });
  // crates
  [[-1.2, 3.6], [1.2, 3.6], [0, 4.6], [-4.2, -4.2], [4.2, -4.2], [0, -4.8]].forEach(function (p) {
    addThing({ x: p[0], y: 0.5, z: p[1], w: 1.2, h: 1.0, d: 1.2, kind: 'concrete', mass: 6, value: 6e7 });
  });
  // satellite barrels outside gate
  [[-1.2, 8.6], [1.2, 8.6]].forEach(function (p) {
    addThing({ x: p[0], y: 0.65, z: p[1], w: 1.0, h: 1.3, d: 1.0, shape: 'cyl', kind: 'barrel', mass: 8, value: 2e8 });
  });
}

var STAGES = {
  tower: { build: buildTower, label: '🏗️ 드럼통 타워', view: 'front', r: 42, ty: 6 },
  city: { build: buildCity, label: '🏢 도심 빌딩가', view: 'front', r: 46, ty: 6.5 },
  bridge: { build: buildBridge, label: '🌉 대형 교량', view: 'side', r: 38, ty: 5 },
  castle: { build: buildCastle, label: '🏰 화약 성채', view: 'front', r: 34, ty: 3 }
};

function loadStage(name) {
  stageName = name;
  riverMesh.visible = false;
  clearStage();
  STAGES[name].build();
  totalThings = things.length;
  // settle & put to sleep
  for (var i = 0; i < 12; i++) world.step(1 / 60);
  things.forEach(function (t) { t.home.copy(t.body.position); t.body.velocity.set(0, 0, 0); t.body.angularVelocity.set(0, 0, 0); t.body.sleep(); t.mesh.position.copy(t.body.position); });
  destroyedCount = 0; damage = 0; chainCombo = 0; maxCombo = 0;
  setView(STAGES[name].view || 'front');
  cam.radius = STAGES[name].r; cam.target.y = STAGES[name].ty;
  setWeapon(weapon);
  statsDirty = true;
  ready = true;
}

/* ---------------- destruction ---------------- */
function fmtDamage(w) { return (w / 1e8).toFixed(1) + '억 원'; }

function updateStats() {
  document.getElementById('stRate').textContent = totalThings ? Math.round(destroyedCount / totalThings * 100) + '%' : '0%';
  document.getElementById('stDmg').textContent = fmtDamage(damage);
  document.getElementById('stCombo').textContent = 'x' + maxCombo;
}

function markDestroyed(t) {
  if (t.destroyed) return;
  t.destroyed = true;
  destroyedCount++;
  damage += t.value || 0;
  statsDirty = true;
}

function shatter(t) {
  markDestroyed(t);
  if (t.removed) return;
  t.removed = true;
  scene.remove(t.mesh);
  try { world.removeBody(t.body); } catch (e) {}
  burst(t.mesh.position.x, t.mesh.position.y, t.mesh.position.z, 1.0, 'glass');
}

var comboEl = document.getElementById('combo');
function showCombo(n) {
  comboEl.textContent = '🔥 x' + n + ' CHAIN!';
  comboEl.classList.remove('show');
  void comboEl.offsetWidth;
  comboEl.classList.add('show');
}

var chainDepth = 0;
function explodeBarrel(t) {
  if (t.exploded) return;
  t.exploded = true;
  markDestroyed(t);
  var p = t.mesh.position.clone();
  t.removed = true;
  scene.remove(t.mesh);
  try { world.removeBody(t.body); } catch (e) {}
  // combo
  chainCombo++;
  chainTimer = 2.4;
  if (chainCombo > maxCombo) maxCombo = chainCombo;
  if (chainCombo >= 2) showCombo(chainCombo);
  statsDirty = true;
  chainDepth++;
  try {
    explode(p.x, p.y, p.z, { radius: t.kind === 'powder' ? 6.2 : 4.5, force: t.kind === 'powder' ? 66 : 50, scale: t.kind === 'powder' ? 1.6 : 1.2, skipCombo: true });
  } finally { chainDepth--; }
}

function schedule(t, fn) { pending.push({ t: t, fn: fn }); }

function explode(x, y, z, o) {
  var radius = o.radius, force = o.force, scale = o.scale || 1;
  expLog.push([Math.round(x*10)/10, Math.round(y*10)/10, Math.round(z*10)/10, radius]); if (expLog.length > 40) expLog.shift();
  // visuals
  burst(x, y, z, scale, 'fire');
  ring(x, y, z, radius * 1.25, o.ringColor || 0xffa040);
  flashLight(x, y + 1.2, z, 4.5 * scale, 24 + radius * 2);
  shake = Math.min(2.6, shake + 0.55 * scale);
  boomSound(Math.min(1.4, scale));
  for (var i = 0; i < things.length; i++) {
    var t = things[i];
    var b = t.body;
    var dx = b.position.x - x, dy = b.position.y - y, dz = b.position.z - z;
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > radius) continue;
    var fall = Math.max(0.12, 1 - d / radius);
    if (t.isBarrel) {
      if (!t.exploded && d < radius * 0.98) {
        (function (tt) { schedule(0.08 + Math.random() * 0.10, function () { explodeBarrel(tt); }); })(t);
      }
      continue;
    }
    if (t.removed) continue;
    if (t.kind === 'glass' && d < radius * 0.9) { shatter(t); continue; }
    if (!t.destroyed) markDestroyed(t);
    b.wakeUp();
    var inv = d > 0.01 ? 1 / d : 0;
    var nx = dx * inv, ny = dy * inv + 0.42, nz = dz * inv;
    var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    var mf = t.mass > 300 ? 0.32 : t.mass > 80 ? 0.5 : t.mass > 20 ? 0.8 : 1.0;
    var dv = force * fall * mf;
    var J = dv * b.mass;
    b.applyImpulse(new CANNON.Vec3(nx * J, ny * J, nz * J), new CANNON.Vec3((Math.random() - 0.5) * 0.4, 0.25, (Math.random() - 0.5) * 0.4));
  }
}

/* ---------------- weapons ---------------- */
function hitThingAt(x, y, z, r) {
  for (var i = 0; i < things.length; i++) {
    var t = things[i];
    if (t.removed) continue;
    var b = t.body.position;
    if (Math.abs(x - b.x) < t.hw + r && Math.abs(y - b.y) < t.hh + r && Math.abs(z - b.z) < t.hd + r) return t;
  }
  return null;
}
function removeProj(p) {
  scene.remove(p.mesh);
  try { world.removeBody(p.body); } catch (e) {}
  var idx = projs.indexOf(p);
  if (idx >= 0) projs.splice(idx, 1);
}

function spawnBall(start, vel, o) {
  var r = o.radius || 0.5;
  var mesh = new THREE.Mesh(SPHG, MATS[o.mat || 'ball']);
  mesh.scale.set(r, r, r); mesh.position.copy(start);
  scene.add(mesh);
  var body = new CANNON.Body({ mass: o.mass || 70, material: physMat, shape: new CANNON.Sphere(r) });
  body.position.set(start.x, start.y, start.z);
  body.velocity.set(vel.x, vel.y, vel.z);
  body.linearDamping = 0.0; body.allowSleep = false;
  world.addBody(body);
  var p = { body: body, mesh: mesh, type: o.type || 'ball', radius: r, expR: o.expR, force: o.force, scale: o.scale, life: 0, hit: false, trail: o.trail, prev: new THREE.Vector3(start.x, start.y, start.z) };
  body.__proj = p;
  projs.push(p);
  return p;
}

world.addEventListener('beginContact', function (e) {
  var a = e.bodyA, b = e.bodyB;
  if (a && a.__proj) a.__proj.hit = true;
  if (b && b.__proj) b.__proj.hit = true;
});

function fireAt(px, py, pz, ndc) {
  hideHint();
  ensureAudio();
  var point = new THREE.Vector3(px, Math.max(0.2, py), pz);
  var camPos = camera.position.clone();
  var right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);

  if (weapon === 'cannon') {
    var start = camPos.clone().addScaledVector(right, 0.9).add(new THREE.Vector3(0, -0.7, 0));
    var dir = point.clone().sub(start).normalize();
    dir.y += 0.05; dir.normalize();
    spawnBall(start, dir.multiplyScalar(92), { radius: 0.55, mass: 90, expR: 5.8, force: 60, scale: 1.15 });
    boomSound(0.35);
  } else if (weapon === 'c4') {
    if (charges.length >= 14) return;
    var m = new THREE.Mesh(BOXG, MATS.c4);
    m.scale.set(0.7, 0.35, 0.7);
    m.position.set(px, Math.max(0.2, py), pz);
    scene.add(m);
    charges.push({ mesh: m, pos: new THREE.Vector3(px, Math.max(0.2, py), pz) });
    updateBlastBtn();
  } else if (weapon === 'cluster') {
    // kinematic shell flies to point then splits into 6 bombs
    var sm = new THREE.Mesh(SPHG, MATS.bomb);
    sm.scale.set(0.35, 0.35, 0.35);
    sm.position.copy(camPos);
    scene.add(sm);
    kin.push({ type: 'shell', mesh: sm, from: camPos.clone(), to: point.clone(), t: 0, dur: 0.55 });
    boomSound(0.3);
  } else if (weapon === 'meteor') {
    var from = point.clone().add(new THREE.Vector3(4, 44, 9));
    var mm = new THREE.Mesh(SPHG, MATS.meteor);
    mm.scale.set(1.5, 1.5, 1.5);
    mm.position.copy(from);
    var glow = new THREE.PointLight(0xff7a1a, 3, 30); mm.add(glow);
    scene.add(mm);
    kin.push({ type: 'meteor', mesh: mm, from: from, to: point.clone(), t: 0, dur: 0.5 });
  } else if (weapon === 'blackhole') {
    var hm = new THREE.Mesh(SPHG, MATS.black);
    hm.scale.set(1.1, 1.1, 1.1);
    hm.position.copy(point);
    var halo = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.4, 36), new THREE.MeshBasicMaterial({ color: 0x9b59ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    hm.add(halo);
    scene.add(hm);
    kin.push({ type: 'hole', mesh: hm, pos: point.clone(), t: 0, dur: 2.0, tick: 0 });
  }
}

function updateBlastBtn() {
  var b = document.getElementById('blastBtn');
  b.textContent = '🔥 일괄 폭파 (' + charges.length + ')';
  b.classList.toggle('show', weapon === 'c4' && charges.length > 0);
}

function blastAll() {
  if (!charges.length) return;
  ensureAudio();
  var list = charges.slice();
  charges = [];
  updateBlastBtn();
  list.forEach(function (c, i) {
    schedule(i * 0.045, function () {
      scene.remove(c.mesh);
      explode(c.pos.x, c.pos.y, c.pos.z, { radius: 6.8, force: 82, scale: 1.5, ringColor: 0xff5722 });
    });
  });
}

/* ---------------- camera ---------------- */
function setView(name) {
  var v = VIEWS[name];
  cam.azim = v.azim; cam.elev = v.elev; cam.radius = v.radius; cam.target.set(0, v.ty, 0);
  document.querySelectorAll('.viewBtn').forEach(function (b) { b.classList.toggle('on', b.dataset.view === name); });
}
function updateCamera(dt) {
  var ce = Math.cos(cam.elev), se = Math.sin(cam.elev);
  var x = cam.target.x + cam.radius * ce * Math.sin(cam.azim);
  var y = cam.target.y + cam.radius * se;
  var z = cam.target.z + cam.radius * ce * Math.cos(cam.azim);
  if (y < 1.2) y = 1.2;
  shake *= Math.exp(-dt * 7.5);
  var s = shake;
  camera.position.set(x + (Math.random() - 0.5) * s, y + (Math.random() - 0.5) * s, z + (Math.random() - 0.5) * s);
  camera.lookAt(cam.target);
}

/* ---------------- input ---------------- */
var raycaster = new THREE.Raycaster();
function pickPoint(clientX, clientY) {
  var rect = canvas.getBoundingClientRect();
  var ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  var meshes = [];
  for (var i = 0; i < things.length; i++) if (!things[i].removed) meshes.push(things[i].mesh);
  meshes.push(groundMesh);
  var hits = raycaster.intersectObjects(meshes, false);
  if (hits.length && hits[0].distance < 140) {
    return { point: hits[0].point.clone(), ndc: ndc, hitThing: hits[0].object };
  }
  // intersect y=0 plane
  var t = -raycaster.ray.origin.y / raycaster.ray.direction.y;
  if (t > 0) return { point: raycaster.ray.at(t, new THREE.Vector3()), ndc: ndc };
  return { point: raycaster.ray.at(30, new THREE.Vector3()), ndc: ndc };
}

var down = null;
canvas.addEventListener('pointerdown', function (e) {
  down = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, drag: false, t: performance.now(), btn: e.button };
});

window.addEventListener('pointermove', function (e) {
  if (!down) return;
  var dx = e.clientX - down.sx, dy = e.clientY - down.sy;
  if (!down.drag && Math.sqrt(dx * dx + dy * dy) > 8) down.drag = true;
  if (down.drag) {
    cam.azim -= (e.clientX - down.x) * 0.007;
    cam.elev = Math.max(0.06, Math.min(1.45, cam.elev + (e.clientY - down.y) * 0.006));
    document.querySelectorAll('.viewBtn').forEach(function (b) { b.classList.remove('on'); });
  }
  down.x = e.clientX; down.y = e.clientY;
});

window.addEventListener('pointerup', function (e) {
  if (!down) return;
  var wasDrag = down.drag, btn = down.btn;
  down = null;
  if (wasDrag || btn === 2) return;
  var pick = pickPoint(e.clientX, e.clientY);
  fireAt(pick.point.x, pick.point.y, pick.point.z, pick.ndc);
});
window.addEventListener('pointercancel', function () { down = null; });
canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
canvas.addEventListener('wheel', function (e) {
  e.preventDefault();
  cam.radius = Math.max(14, Math.min(85, cam.radius * (1 + e.deltaY * 0.0012)));
}, { passive: false });

/* UI buttons */
document.querySelectorAll('.wpBtn').forEach(function (b) {
  b.addEventListener('click', function () { setWeapon(b.dataset.wp); });
});
function setWeapon(w) {
  weapon = w;
  document.querySelectorAll('.wpBtn').forEach(function (b) { b.classList.toggle('on', b.dataset.wp === w); });
  updateBlastBtn();
}
document.querySelectorAll('.stageBtn').forEach(function (b) {
  b.addEventListener('click', function () { loadStage(b.dataset.stage); syncStageBtns(); hideHint(); });
});
function syncStageBtns() {
  document.querySelectorAll('.stageBtn').forEach(function (b) { b.classList.toggle('on', b.dataset.stage === stageName); });
}
document.querySelectorAll('.viewBtn').forEach(function (b) {
  b.addEventListener('click', function () { setView(b.dataset.view); });
});
document.getElementById('btnReset').addEventListener('click', function () { loadStage(stageName); });
document.getElementById('btnSlow').addEventListener('click', function () {
  slowMo = !slowMo;
  document.getElementById('btnSlow').classList.toggle('on', slowMo);
});
document.getElementById('btnMute').addEventListener('click', function () {
  soundOn = !soundOn;
  var b = document.getElementById('btnMute');
  b.textContent = soundOn ? '🔊 소리' : '🔇 음소거';
  b.classList.toggle('on', !soundOn);
});
document.getElementById('blastBtn').addEventListener('click', function () { blastAll(); });

var hintHidden = false;
function hideHint() { if (hintHidden) return; hintHidden = true; document.getElementById('hint').classList.add('hide'); }

/* ---------------- resize ---------------- */
function onResize() {
  var w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', function () { setTimeout(onResize, 150); });
onResize();

/* ---------------- loop ---------------- */
var last = performance.now();
var acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  var raw = Math.min(0.05, (now - last) / 1000);
  last = now;
  var ts = slowMo ? 0.25 : 1.0;
  var dt = raw * ts;

  // pending explosions
  for (var i = pending.length - 1; i >= 0; i--) {
    pending[i].t -= dt;
    if (pending[i].t <= 0) { var fn = pending[i].fn; pending.splice(i, 1); fn(); }
  }

  if (ready) world.step(1 / 60, dt, 3);

  // sync meshes + displacement destruction
  for (var j = 0; j < things.length; j++) {
    var t = things[j];
    if (t.removed) continue;
    var bp = t.body.position, bq = t.body.quaternion;
    t.mesh.position.set(bp.x, bp.y, bp.z);
    t.mesh.quaternion.set(bq.x, bq.y, bq.z, bq.w);
    if (!t.destroyed && t.kind !== 'glass') {
      var dx = bp.x - t.home.x, dy = bp.y - t.home.y, dz = bp.z - t.home.z;
      var sp = t.body.velocity.x * t.body.velocity.x + t.body.velocity.y * t.body.velocity.y + t.body.velocity.z * t.body.velocity.z;
      if (dx * dx + dy * dy + dz * dz > 1.44 || sp > 81) markDestroyed(t);
    }
    if (bp.y < -12 && !t.removed) { t.removed = true; scene.remove(t.mesh); try { world.removeBody(t.body); } catch (e) {} }
  }

  // physics projectiles
  for (var k = projs.length - 1; k >= 0; k--) {
    var p = projs[k];
    p.life += dt;
    p.mesh.position.copy(p.body.position);
    if (p.trail) {
      emit(firePool, p.body.position.x, p.body.position.y, p.body.position.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.35, 1.0, 0.45, 0.1);
      emit(smokePool, p.body.position.x, p.body.position.y, p.body.position.z, 0, 1, 0, 0.6, 0.3, 0.3, 0.32);
    }
    var cur = p.body.position, hitNow = p.life > 6, hx = cur.x, hy = Math.max(0.2, cur.y), hz = cur.z;
    if (!(p.hit && p.life > 0.03)) {
      var hx0 = p.prev.x, hy0 = p.prev.y, hz0 = p.prev.z;
      for (var ss = 0; ss <= 4; ss++) {
        var u2 = ss / 4;
        var sx2 = hx0 + (cur.x - hx0) * u2, sy2 = hy0 + (cur.y - hy0) * u2, sz2 = hz0 + (cur.z - hz0) * u2;
        var ht = hitThingAt(sx2, sy2, sz2, p.radius * 0.8);
        if (ht && ht !== p.owner) { hitNow = true; hx = sx2; hy = Math.max(0.2, sy2); hz = sz2; break; }
      }
      p.prev.set(cur.x, cur.y, cur.z);
    } else { hitNow = true; }
    if (cur.y < p.radius + 0.15) hitNow = true;
    if (hitNow) {
      removeProj(p);
      explode(hx, hy, hz, { radius: p.expR, force: p.force, scale: p.scale });
    }
  }

  // kinematic weapons
  for (var m = kin.length - 1; m >= 0; m--) {
    var K = kin[m];
    K.t += dt;
    var u = Math.min(1, K.t / K.dur);
    if (K.type === 'shell') {
      var e = u * u * (3 - 2 * u);
      K.mesh.position.lerpVectors(K.from, K.to, e);
      K.mesh.position.y += Math.sin(u * Math.PI) * 6;
      emit(smokePool, K.mesh.position.x, K.mesh.position.y, K.mesh.position.z, 0, 0.5, 0, 0.5, 0.35, 0.35, 0.38);
      if (u >= 1) {
        scene.remove(K.mesh); kin.splice(m, 1);
        var c = K.to;
        for (var bi = 0; bi < 6; bi++) {
          var a = bi / 6 * Math.PI * 2 + Math.random() * 0.4;
          var tx = c.x + Math.cos(a) * (1.6 + Math.random() * 3.2), tz = c.z + Math.sin(a) * (1.6 + Math.random() * 3.2);
          var bstart = new THREE.Vector3(tx, Math.max(8, c.y + 10 + Math.random() * 4), tz);
          var bproj = spawnBall(bstart, new THREE.Vector3((Math.random() - 0.5) * 2, -24, (Math.random() - 0.5) * 2), { radius: 0.4, mass: 40, expR: 4.6, force: 48, scale: 0.95, type: 'bomb' });
          bproj.hit = true; // explodes on reaching ground
        }
      }
    } else if (K.type === 'meteor') {
      var em = u * u;
      K.mesh.position.lerpVectors(K.from, K.to, em);
      K.mesh.rotation.x += dt * 7; K.mesh.rotation.y += dt * 5;
      for (var q = 0; q < 3; q++) {
        emit(firePool, K.mesh.position.x + (Math.random() - 0.5) * 1.6, K.mesh.position.y + (Math.random() - 0.5) * 1.6, K.mesh.position.z + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.45, 1.0, 0.5, 0.1);
        emit(smokePool, K.mesh.position.x, K.mesh.position.y, K.mesh.position.z, 0, 1.5, 0, 0.8, 0.22, 0.2, 0.2);
      }
      ring(K.mesh.position.x, 0.5, K.mesh.position.z, 7, 0xff6d00);
      if (u >= 1) {
        scene.remove(K.mesh); kin.splice(m, 1);
        shake = 2.6;
        explode(K.to.x, Math.max(0.6, K.to.y), K.to.z, { radius: 12.0, force: 110, scale: 2.4, ringColor: 0xff3d00 });
      }
    } else if (K.type === 'hole') {
      K.mesh.rotation.z += dt * 5;
      K.mesh.scale.setScalar(1.1 + Math.sin(K.t * 12) * 0.12 + u * 0.6);
      // pull
      var R = 17, strength = 70;
      for (var h = 0; h < things.length; h++) {
        var tt = things[h];
        if (tt.removed) continue;
        var vx = K.pos.x - tt.body.position.x, vy = K.pos.y - tt.body.position.y, vz = K.pos.z - tt.body.position.z;
        var dd = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (dd > R || dd < 0.3) continue;
        tt.body.wakeUp();
        var f = strength * (1 - dd / R) * (tt.mass > 200 ? 0.4 : 1.0) * dt;
        var dvx = vx / dd * f, dvy = vy / dd * f, dvz = vz / dd * f;
        tt.body.velocity.x += dvx; tt.body.velocity.y += dvy * 1.15; tt.body.velocity.z += dvz;
        if (!tt.destroyed && (dd < 2.6 || tt.isBarrel && dd < 3.2)) {
          if (tt.isBarrel) { schedule(0.02, (function (x) { return function () { explodeBarrel(x); }; })(tt)); }
          else markDestroyed(tt);
        }
      }
      if (Math.random() < 0.6) emit(shardPool, K.pos.x + (Math.random() - 0.5) * 6, K.pos.y + (Math.random() - 0.5) * 4, K.pos.z + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2, 0.3, 0.7, 0.35, 1.0);
      if (u >= 1) {
        scene.remove(K.mesh); kin.splice(m, 1);
        shake = 2.4;
        explode(K.pos.x, K.pos.y, K.pos.z, { radius: 11.0, force: 98, scale: 2.2, ringColor: 0xb388ff });
      }
    }
  }

  // particles
  updatePool(firePool, dt, 4, 0.985);
  updatePool(smokePool, dt, -1.2, 0.975);
  updatePool(shardPool, dt, 20, 0.995);

  // rings
  for (var r = rings.length - 1; r >= 0; r--) {
    var Rg = rings[r];
    Rg.t += raw / Rg.dur;
    if (Rg.t >= 1) { scene.remove(Rg.m); Rg.m.geometry.dispose(); Rg.m.material.dispose(); rings.splice(r, 1); continue; }
    var sc = 1 + Rg.t * Rg.maxR;
    Rg.m.scale.set(sc, sc, sc);
    Rg.m.material.opacity = 0.9 * (1 - Rg.t);
  }
  // flashes
  for (var f2 = flashes.length - 1; f2 >= 0; f2--) {
    var F = flashes[f2];
    F.t += raw / F.dur;
    if (F.t >= 1) { F.L.intensity = 0; F.L.visible = false; lightPool.push(F.L); flashes.splice(f2, 1); continue; }
    F.L.intensity = F.max * (1 - F.t);
  }
  // charges blink
  for (var c2 = 0; c2 < charges.length; c2++) {
    var ch = charges[c2];
    ch.mesh.scale.setScalar(0.7 + Math.sin(now * 0.012 + c2) * 0.08);
    ch.mesh.scale.y = 0.35;
    ch.mesh.rotation.y += dt * 1.5;
  }

  // chain combo timer
  if (chainTimer > 0) {
    chainTimer -= raw;
    if (chainTimer <= 0) { chainCombo = 0; }
  }
  if (statsDirty) { statsDirty = false; updateStats(); }

  updateCamera(raw);
  renderer.render(scene, camera);
}

/* ---------------- boot ---------------- */
loadStage('tower');
syncStageBtns();
requestAnimationFrame(frame);

/* ---------------- test / debug hook ---------------- */
window.__BOOM = {
  get state() {
    return {
      ready: ready, stage: stageName, weapon: weapon, slow: slowMo, sound: soundOn,
      things: things.length, total: totalThings, destroyed: destroyedCount,
      alive: things.filter(function (t) { return !t.removed; }).length,
      rate: totalThings ? destroyedCount / totalThings : 0,
      damage: damage, dmgText: fmtDamage(damage), combo: chainCombo, maxCombo: maxCombo,
      projs: projs.length, kin: kin.length, charges: charges.length, pending: pending.length,
      cam: { azim: cam.azim, elev: cam.elev, radius: cam.radius },
      three: (window.THREE && THREE.REVISION) || null, cannon: !!window.CANNON,
      errors: window.__BOOM_ERRORS.slice(), expLog: expLog.slice()
    };
  },
  screenOf: function (x, y, z) {
    var v = new THREE.Vector3(x, y, z).project(camera);
    var rect = canvas.getBoundingClientRect();
    return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height, vis: v.z < 1 };
  },
  fireWorld: function (x, y, z) { fireAt(x, y, z); },
  explodeAt: function (x, y, z, r, f) { explode(x, y, z, { radius: r || 8, force: f || 80, scale: 2 }); },
  view: setView,
  dbg: function () { return { bodies: things.slice(0, 4).map(function (t) { return [t.kind, t.body.sleepState, t.body.type, t.body.allowSleep, Math.round(t.body.position.x * 10) / 10, Math.round(t.body.position.y * 10) / 10, Math.round(t.body.position.z * 10) / 10]; }), projs: projs.map(function (p) { return [p.body.sleepState, p.body.type, p.hit, Math.round(p.body.position.x*10)/10, Math.round(p.body.position.y*10)/10, Math.round(p.body.position.z*10)/10]; }) }; }
};
})();
