/* ============================================================================
 * 레일D v1.0 — game.js
 *  3D 복선 드리프트 레일 레이싱 · 1:1 야간 라이벌 배틀
 *  - 열차 3종(통근형 / 순환형 / 고속 유선형) · 3량 편성 스플라인 추종
 *  - 복선 드리프트 · 풀 노치 부스트 · 탈선 위기 · 만화풍 컷인 · 3시점 카메라
 * ==========================================================================*/
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var THREE = window.THREE, WD = window.RailDWorld, AU = window.RailDAudio;
  if (!THREE || !WD) { return; }

  /* ------------------------------------------------------------------ *
   * 열차 설정 (오리지널 3종)
   * ------------------------------------------------------------------ */
  var TRAINS = [
    {
      id: 'commuter', name: '1호 통근형', tag: '밸런스 · 붉은/남색 라인', swatch: 'linear-gradient(180deg,#e9e3d3 0 34%,#d8402c 34% 48%,#e9e3d3 48% 74%,#213a6e 74%)',
      vmax: 54, accel: 8.8, brake: 17, gain: 1.00, safeV: 40, derailLimit: 0.55, boostMul: 1.34,
      livery: { body: '#e9e3d3', lower: '#213a6e', upper: '#d8402c', door: '#d6cfbd', glass: '#0d1524', glow: '#ffd58a', trim: '#232a36', name: '레일D 1호', doors: 3, nose: 'box' }
    },
    {
      id: 'loop', name: '2호 순환형', tag: '드리프트·가속 특화 · 초록 라인', swatch: 'linear-gradient(180deg,#2c8f4f 0 34%,#d8e84a 34% 46%,#2c8f4f 46% 76%,#15512c 76%)',
      vmax: 55, accel: 9.8, brake: 17, gain: 1.38, safeV: 40, derailLimit: 0.56, boostMul: 1.36,
      livery: { body: '#2c8f4f', lower: '#15512c', upper: '#d8e84a', door: '#267c44', glass: '#0c191b', glow: '#ffe9a8', trim: '#e8e2c4', name: '레일D 2호', doors: 2, nose: 'box' }
    },
    {
      id: 'express', name: '고속 유선형', tag: '최고속 특화 · 화이트/블루', swatch: 'linear-gradient(180deg,#eef3fa 0 36%,#39b6ff 36% 44%,#eef3fa 44% 72%,#1d5fd2 72%)',
      vmax: 60, accel: 10.6, brake: 16, gain: 0.88, safeV: 37, derailLimit: 0.42, boostMul: 1.32,
      livery: { body: '#eef3fa', lower: '#1d5fd2', upper: '#39b6ff', door: '#dfe8f5', glass: '#0a1630', glow: '#cfe9ff', trim: '#1d5fd2', name: '레일D EX', doors: 1, nose: 'cone' }
    }
  ];
  var rivalIdxFor = function (i) { return i === 0 ? 1 : 0; };

  /* ------------------------------------------------------------------ *
   * 상태
   * ------------------------------------------------------------------ */
  var settings = { sfx: 1, bgm: 1, quality: 'high' };
  try { var sv = JSON.parse(localStorage.getItem('raild-settings') || 'null'); if (sv) { settings.sfx = sv.sfx ? 1 : 0; settings.bgm = sv.bgm ? 1 : 0; settings.quality = sv.quality === 'low' ? 'low' : 'high'; } } catch (e) { }

  var state = {
    ready: false, screen: 'title', paused: false, cam: 0, simTime: 0,
    countdown: 0, goFlash: 0, raceTime: 0, result: null, autopilot: false, prevDiff: undefined, shake: 0
  };
  var CAM_NAMES = ['추격', '운전석', '시네마'];
  var trainIdx = 0;

  var P = { s: 95, v: 0, dist: 0, lane: -2, delta: 0, yaw: 0, roll: 0, gauge: 0, danger: 0, driftDir: 0, drifting: false, correct: false, prevCorrectSharp: false,
    derailT: 0, wobbleT: 0, boostT: 0, wasFull: false, topSpeed: 0, finished: false, finishTime: null, clackAcc: 0, bellTimer: 0, sparkAcc: 0,
    counts: { drift: 0, boost: 0, derail: 0 } };
  var R = { s: 95, v: 0, dist: 0, lane: 2, delta: 0, yaw: 0, roll: 0, driftDir: 0, drifting: false, finished: false, finishTime: null, sparkAcc: 0, top: 0 };
  var D = { s: 150, v: 44, lane: -2, delta: 0, yaw: 0, roll: 0, driftDir: 0, drifting: false, sparkAcc: 0 };

  var input = { accel: false, brake: false, dl: false, dr: false };
  var keys = {};
  var camState = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 62, init: false, snap: true };

  /* ------------------------------------------------------------------ *
   * 렌더러 · 월드
   * ------------------------------------------------------------------ */
  var canvas = $('gl');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: settings.quality === 'high', powerPreference: 'high-performance' });
  var world = WD.build(THREE, {});
  var scene = world.scene;
  var camera = new THREE.PerspectiveCamera(62, 1, 0.3, 5200);
  var L = world.L;
  var track = world.track;
  scene.add(camera);

  var pxRatio = 1;
  function applyQuality() {
    pxRatio = Math.min(window.devicePixelRatio || 1, settings.quality === 'high' ? 2 : 1);
    renderer.setPixelRatio(pxRatio);
    resize();
  }
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    var fx = $('fx'); var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    fx.width = Math.round(w * dpr); fx.height = Math.round(h * dpr);
    fxCtx = fx.getContext('2d');
    fxW = fx.width; fxH = fx.height;
  }
  var fxCtx = null, fxW = 0, fxH = 0;

  /* ------------------------------------------------------------------ *
   * 열차 리버리 텍스처 (오리지널 도색)
   * ------------------------------------------------------------------ */
  function mkCanvas(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'); draw(g, w, h);
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
    return t;
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function drawGlass(g, x, y, w, h, Lv) {
    var gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, Lv.glass); gr.addColorStop(0.45, Lv.glass); gr.addColorStop(0.62, Lv.glow); gr.addColorStop(1, Lv.glass);
    g.fillStyle = gr; rr(g, x, y, w, h, 5); g.fill();
    g.strokeStyle = 'rgba(10,12,18,.9)'; g.lineWidth = 3; rr(g, x, y, w, h, 5); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(x + 4, y + 4); g.lineTo(x + w * 0.45, y + 4); g.lineTo(x + w * 0.25, y + h - 4); g.lineTo(x + 4, y + h - 4); g.closePath(); g.fill();
  }
  function drawSide(g, w, h, flip, Lv, name) {
    g.save();
    if (flip) { g.translate(w, 0); g.scale(-1, 1); }
    g.fillStyle = Lv.body; g.fillRect(0, 0, w, h);
    // 지붕 머리 / 하부 스커트
    g.fillStyle = '#4b515e'; g.fillRect(0, 0, w, 9);
    g.fillStyle = '#14171e'; g.fillRect(0, h - 9, w, 9);
    // 하단 라인
    g.fillStyle = Lv.lower; g.fillRect(0, h - 42, w, 33);
    g.fillStyle = Lv.upper; g.fillRect(0, 30, w, 7);
    g.fillStyle = Lv.lower; g.fillRect(0, 40, w, 3);
    // 도어
    var doors = Lv.doors, dw = 64, centers = [];
    for (var i = 0; i < doors; i++) { centers.push(w * (i + 1) / (doors + 1)); }
    // 창문 (도어 사이 구간)
    var segs = [], prev = 34;
    centers.slice().sort(function (a, b) { return a - b; }).forEach(function (cx) {
      segs.push([prev, cx - dw / 2 - 8]); prev = cx + dw / 2 + 8;
    });
    segs.push([prev, w - 34]);
    segs.forEach(function (sg) {
      var len = sg[1] - sg[0]; if (len < 30) return;
      var n = Math.max(1, Math.round(len / 76)), ww = (len - (n - 1) * 9) / n;
      for (var k = 0; k < n; k++) drawGlass(g, sg[0] + k * (ww + 9), 50, ww, 50, Lv);
    });
    // 도어
    centers.forEach(function (cx) {
      g.fillStyle = Lv.door; rr(g, cx - dw / 2, 16, dw, h - 26, 4); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; rr(g, cx - dw / 2, 16, dw, h - 26, 4); g.stroke();
      g.fillStyle = Lv.lower; g.fillRect(cx - dw / 2, h - 42, dw, 33);
      g.fillStyle = Lv.upper; g.fillRect(cx - dw / 2, 30, dw, 7);
      drawGlass(g, cx - dw / 2 + 10, 52, dw - 20, 46, Lv);
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(cx - 1.5, 20, 3, h - 34);
    });
    g.restore();
    // 텍스트 (거울상 보정)
    g.save();
    g.font = '900 15px "Noto Sans CJK KR","Noto Sans KR",sans-serif'; g.textBaseline = 'middle';
    g.fillStyle = Lv.trim; g.textAlign = flip ? 'left' : 'right';
    g.fillText(name, flip ? 48 : w - 48, 20);
    g.restore();
  }
  function drawEnd(g, w, h, Lv, kind) {
    // kind: 'front' | 'tail'
    g.fillStyle = Lv.body; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4b515e'; g.fillRect(0, 0, w, 12);
    g.fillStyle = Lv.lower; g.fillRect(0, h - 52, w, 52);
    g.fillStyle = Lv.upper; g.fillRect(0, 46, w, 8);
    // 행선판
    g.fillStyle = '#07090e'; rr(g, 56, 20, 144, 30, 5); g.fill();
    g.fillStyle = '#ffb52e'; g.font = '900 24px "Noto Sans CJK KR",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(kind === 'front' ? Lv.name : '회송', w / 2, 36);
    // 앞유리
    if (Lv.nose === 'cone' && kind === 'front') {
      drawGlass(g, 26, 58, 204, 92, Lv);
    } else {
      drawGlass(g, 30, 60, 88, 84, Lv);
      drawGlass(g, 138, 60, 88, 84, Lv);
    }
    // 와이퍼
    g.strokeStyle = 'rgba(15,15,20,.9)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(74, 144); g.lineTo(44, 84); g.moveTo(182, 144); g.lineTo(152, 84); g.stroke();
    // 전조등 / 미등
    var cols = kind === 'front' ? ['#fffbe6', '#fff0a8', '#ffb400'] : ['#ffd0c8', '#ff3a22', '#a01008'];
    [52, 204].forEach(function (x) {
      var gr = g.createRadialGradient(x, 190, 2, x, 190, 26);
      gr.addColorStop(0, cols[0]); gr.addColorStop(0.42, cols[1]); gr.addColorStop(1, cols[2]);
      g.fillStyle = '#0c0f15'; g.beginPath(); g.arc(x, 190, 25, 0, Math.PI * 2); g.fill();
      g.fillStyle = gr; g.beginPath(); g.arc(x, 190, 19, 0, Math.PI * 2); g.fill();
    });
    // 범퍼
    g.fillStyle = '#14171e'; g.fillRect(0, h - 18, w, 18);
    g.fillStyle = Lv.trim; g.fillRect(w / 2 - 30, h - 30, 60, 10);
  }
  function buildLiveryTextures(cfg) {
    var Lv = cfg.livery;
    return {
      sideA: mkCanvas(1024, 176, function (g, w, h) { drawSide(g, w, h, false, Lv, Lv.name); }),
      sideB: mkCanvas(1024, 176, function (g, w, h) { drawSide(g, w, h, true, Lv, Lv.name); }),
      front: mkCanvas(256, 256, function (g, w, h) { drawEnd(g, w, h, Lv, 'front'); }),
      tail: mkCanvas(256, 256, function (g, w, h) { drawEnd(g, w, h, Lv, 'tail'); }),
      gang: mkCanvas(64, 64, function (g, w, h) {
        g.fillStyle = '#101319'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#1c212b'; for (var x = 0; x < w; x += 8) g.fillRect(x, 0, 3, h);
      })
    };
  }
  var LIVERY = TRAINS.map(buildLiveryTextures);

  /* ------------------------------------------------------------------ *
   * 열차 3량 편성 모델
   * ------------------------------------------------------------------ */
  var GEO = {
    body: new THREE.BoxGeometry(2.7, 2.86, 17.0),
    roof: new THREE.BoxGeometry(2.44, 0.2, 16.6),
    ac: new THREE.BoxGeometry(1.7, 0.26, 3.0),
    under: new THREE.BoxGeometry(2.3, 0.42, 16.4),
    bogie: new THREE.BoxGeometry(1.9, 0.46, 2.6),
    wheel: (function () { var g2 = new THREE.CylinderGeometry(0.46, 0.46, 0.16, 14); g2.rotateZ(Math.PI / 2); return g2; })(),
    gang: new THREE.BoxGeometry(2.46, 2.66, 0.55),
    pBase: new THREE.BoxGeometry(1.5, 0.1, 0.9),
    pArm: new THREE.BoxGeometry(0.07, 0.07, 2.1),
    pBar: new THREE.BoxGeometry(1.7, 0.07, 0.14),
    nose: (function () { var g2 = new THREE.CylinderGeometry(0.34, 1.37, 4.0, 16, 1); g2.rotateX(Math.PI / 2); g2.scale(1, 0.93, 1); return g2; })(),
    glassPlane: new THREE.PlaneGeometry(1.9, 0.8)
  };
  var MAT = {
    roof: new THREE.MeshLambertMaterial({ color: 0x7d8592 }),
    under: new THREE.MeshLambertMaterial({ color: 0x1b1e25 }),
    bogie: new THREE.MeshLambertMaterial({ color: 0x262a32 }),
    wheel: new THREE.MeshPhongMaterial({ color: 0x9aa3b3, shininess: 80, specular: 0xffffff }),
    gang: new THREE.MeshLambertMaterial({ color: 0x15181e }),
    panto: new THREE.MeshLambertMaterial({ color: 0x3a404c }),
    glassDark: new THREE.MeshBasicMaterial({ color: 0x0b1322 })
  };
  var glowSpriteMat = {
    head: new THREE.SpriteMaterial({ map: world.textures.glow, color: 0xfff0c4, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.95 }),
    tail: new THREE.SpriteMaterial({ map: world.textures.glow, color: 0xff2e18, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.95 })
  };

  function buildCar(cfg, typeIdx, role, rival) {
    var lv = LIVERY[typeIdx];
    var grp = new THREE.Group();
    var tintHex = rival ? 0xb9c4dd : 0xffffff;
    var em = rival ? 0x5c5c6a : 0x777777;
    function paint(tex) { return new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: rival ? 0.5 : 0.62, color: rival ? tintHex : 0xffffff }); }
    var sideR = paint(lv.sideA), sideL = paint(lv.sideB);
    var isLead = role === 'lead', isTail = role === 'tail';
    var bodyMats = [sideR, sideL, MAT.roof, MAT.under,
      isLead ? (cfg.livery.nose === 'cone' ? new THREE.MeshLambertMaterial({ color: cfg.livery.body }) : paint(lv.front)) : MAT.gang,
      isTail ? paint(lv.tail) : MAT.gang];
    var body = new THREE.Mesh(GEO.body, bodyMats);
    body.position.y = 2.15;
    grp.add(body);
    // 지붕 · 실내기 · 하부
    var roof = new THREE.Mesh(GEO.roof, MAT.roof); roof.position.set(0, 3.67, 0); grp.add(roof);
    var ac1 = new THREE.Mesh(GEO.ac, MAT.roof); ac1.position.set(0, 3.87, 3.2); grp.add(ac1);
    var ac2 = new THREE.Mesh(GEO.ac, MAT.roof); ac2.position.set(0, 3.87, -3.6); grp.add(ac2);
    var under = new THREE.Mesh(GEO.under, MAT.under); under.position.set(0, 0.6, 0); grp.add(under);
    // 연결부 캡
    [-8.55, 8.55].forEach(function (z) { if ((z > 0 && isLead) || (z < 0 && isTail)) return; var gg = new THREE.Mesh(GEO.gang, MAT.gang); gg.position.set(0, 2.05, z); grp.add(gg); });
    // 대차 · 차륜
    var wheels = [];
    [-5.3, 5.3].forEach(function (bz) {
      var bg = new THREE.Mesh(GEO.bogie, MAT.bogie); bg.position.set(0, 0.52, bz); grp.add(bg);
      [-0.95, 0.95].forEach(function (az) {
        [-0.72, 0.72].forEach(function (wx) {
          var wh = new THREE.Mesh(GEO.wheel, MAT.wheel); wh.position.set(wx, 0.46, bz + az); grp.add(wh); wheels.push(wh);
        });
      });
    });
    // 팬터그래프 (중간차)
    if (role === 'mid') {
      var pg = new THREE.Group(); pg.position.set(0, 3.76, 1.4);
      var pb = new THREE.Mesh(GEO.pBase, MAT.panto); pb.position.y = 0.05; pg.add(pb);
      var a1 = new THREE.Mesh(GEO.pArm, MAT.panto); a1.position.set(0, 0.52, -0.52); a1.rotation.x = 0.62; pg.add(a1);
      var a2 = new THREE.Mesh(GEO.pArm, MAT.panto); a2.position.set(0, 1.05, 0.0); a2.rotation.x = -0.72; pg.add(a2);
      var bar = new THREE.Mesh(GEO.pBar, MAT.panto); bar.position.set(0, 1.58, 0.62); pg.add(bar);
      grp.add(pg);
    }
    // 고속 유선형 노즈
    if (isLead && cfg.livery.nose === 'cone') {
      var nose = new THREE.Mesh(GEO.nose, new THREE.MeshLambertMaterial({ color: cfg.livery.body, emissive: 0x2a3242 }));
      nose.position.set(0, 1.95, 10.3); grp.add(nose);
      var stripe = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 2.4), new THREE.MeshBasicMaterial({ color: 0x1d5fd2 }));
      stripe.position.set(0, 1.2, 9.9); stripe.rotation.x = 0.1; grp.add(stripe);
      var ws = new THREE.Mesh(GEO.glassPlane, new THREE.MeshPhongMaterial({ color: 0x0a1630, shininess: 120, specular: 0x88bbff, emissive: 0x0a1a3a }));
      ws.position.set(0, 2.86, 9.95); ws.rotation.x = -0.62; grp.add(ws);
    }
    // 전조등 / 미등 글로우
    if (isLead) {
      var hz = cfg.livery.nose === 'cone' ? 11.8 : 8.72;
      [-0.82, 0.82].forEach(function (x) {
        var s = new THREE.Sprite(glowSpriteMat.head); s.position.set(x, cfg.livery.nose === 'cone' ? 1.25 : 1.48, hz); s.scale.set(3.6, 3.6, 1); grp.add(s);
      });
      var spot = new THREE.SpotLight(0xfff1d0, 2.3, 190, 0.36, 0.72, 1.0);
      spot.position.set(0, 1.9, 8.4); spot.target.position.set(0, 0.2, 64);
      grp.add(spot); grp.add(spot.target);
    }
    if (isTail) {
      [-0.82, 0.82].forEach(function (x) {
        var s = new THREE.Sprite(glowSpriteMat.tail); s.position.set(x, 1.42, -8.72); s.scale.set(2.4, 2.4, 1); grp.add(s);
      });
    }
    grp.userData.wheels = wheels;
    return grp;
  }

  function buildConsist(cfg, typeIdx, rival) {
    var grp = new THREE.Group();
    var cars = ['lead', 'mid', 'tail'].map(function (role) { var c = buildCar(cfg, typeIdx, role, rival); grp.add(c); return c; });
    grp.visible = false;
    scene.add(grp);
    return { group: grp, cars: cars, cfg: cfg, s: 0, lane: 0, carD: [0, 0, 0], sparkAcc: 0 };
  }
  var playerConsists = TRAINS.map(function (c, i) { return buildConsist(c, i, false); });
  var rivalConsists = TRAINS.map(function (c, i) { return buildConsist(c, i, true); });

  /* ------------------------------------------------------------------ *
   * 편성 배치 (스플라인 3량 추종)
   * ------------------------------------------------------------------ */
  var PITCH = 17.86, CAR_HALF = 8.5, TOFF = [1.0, 0.9, 0.74];
  var _o = {}, _rv = new THREE.Vector3(), _tv = new THREE.Vector3(), _uv = new THREE.Vector3(), _bm = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _qr = new THREE.Quaternion();
  var _pos = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0), _FORW = new THREE.Vector3(0, 0, 1);
  function placeConsist(cons, sHead, lane, ent, dt, wheelAdv) {
    cons.group.visible = true;
    for (var i = 0; i < 3; i++) {
      var sc = sHead - (CAR_HALF + i * PITCH);
      var targetD = lane + ent.delta * TOFF[i];
      if (dt > 0) cons.carD[i] += (targetD - cons.carD[i]) * (1 - Math.exp(-dt * (7.6 - i * 1.5)));
      else if (!cons.init) cons.carD[i] = targetD;
      world.sample(sc, _o);
      var d = cons.carD[i];
      _pos.set(_o.x + _o.rx * d, _o.y + (ent.lift || 0), _o.z + _o.rz * d);
      _rv.set(_o.rx, 0, _o.rz); _tv.set(_o.tx, _o.ty, _o.tz); _uv.copy(_tv).cross(_rv).normalize();
      _bm.makeBasis(_rv, _uv, _tv); cons.cars[i].quaternion.setFromRotationMatrix(_bm);
      _qy.setFromAxisAngle(_UP, (ent.yaw || 0) * (i === 0 ? 1 : i === 1 ? 0.82 : 0.62));
      _qr.setFromAxisAngle(_FORW, (ent.roll || 0) * (i === 0 ? 1 : i === 1 ? 0.86 : 0.66));
      cons.cars[i].quaternion.multiply(_qy).multiply(_qr);
      cons.cars[i].position.copy(_pos);
      var wh = cons.cars[i].userData.wheels;
      for (var w = 0; w < wh.length; w++) wh[w].rotation.x = wheelAdv;
    }
    if (dt > 0) cons.init = true;
  }

  /* ------------------------------------------------------------------ *
   * HUD · 컷인 · 토스트 DOM
   * ------------------------------------------------------------------ */
  var el = {
    hud: $('hud'), title: $('titleScreen'), result: $('resultScreen'), settings: $('settingsModal'),
    camLabel: $('camLabel'), cutin: $('cutin'), cutinText: $('cutinText'), countdown: $('countdown'),
    spdVal: $('spdVal'), gaugeFill: $('gaugeFill'), gaugeCol: $('gaugeCol'), gaugeLabel: $('gaugeLabel'),
    btnBoost: $('btnBoost'), progP: $('progP'), progR: $('progR'), lapText: $('lapText'), gapText: $('gapText'),
    warnCurve: $('warnCurve'), warnDanger: $('warnDanger'), dangerVig: $('dangerVig'), boostVig: $('boostVig'),
    toasts: $('toasts'), minimap: $('minimap')
  };
  var mmCtx = el.minimap.getContext('2d');
  var cutin = { on: false, t: 0, text: '', kind: '', count: 0, last: { drift: -9, overtake: -9, rival: -9 } };
  var CUTIN_PRI = { drift: 1, overtake: 2, rival: 2, boost: 3, derail: 4 };

  (function buildBurst() {
    // 만화풍 방사형 폭발 버스트 (오리지널 절차 생성: 검정 테두리 + 흰 버스트)
    function star(n, rx, ry, rOut, rIn, phase) {
      var pts = [];
      for (var i = 0; i < n * 2; i++) {
        var a = Math.PI * i / n + phase, rad = i % 2 === 0 ? rOut : rIn;
        pts.push((160 + Math.cos(a) * rad * rx).toFixed(1) + ',' + (44 + Math.sin(a) * rad * ry).toFixed(1));
      }
      return pts.join(' ');
    }
    $('ctBurstOuter').setAttribute('points', star(26, 158, 88, 1.0, 0.70, 0.05));
    $('ctBurst').setAttribute('points', star(26, 146, 80, 0.97, 0.68, 0.17));
    $('ctBurst2').setAttribute('points', star(26, 128, 70, 0.9, 0.66, 0.17));
  })();

  function toast(text, kind) {
    var d = document.createElement('div'); d.className = 'toast ' + (kind || ''); d.textContent = text;
    el.toasts.appendChild(d);
    setTimeout(function () { d.classList.add('out'); }, 1500);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2000);
  }
  function showCutin(text, kind, force) {
    if (cutin.on && cutin.t > 0.5 && !force && CUTIN_PRI[kind] < CUTIN_PRI[cutin.kind]) return false;
    cutin.text = text; cutin.kind = kind; cutin.t = 1.08; cutin.on = true; cutin.count++;
    el.cutinText.textContent = text;
    el.cutin.classList.remove('on', 'drift', 'boost', 'overtake', 'derail', 'rival');
    void el.cutin.offsetWidth;
    el.cutin.classList.add('on', kind);
    return true;
  }
  function syncCutinDom() {
    if (state.paused) {
      if (cutin.on) { el.cutin.style.animation = 'none'; el.cutin.style.opacity = '1'; el.cutin.style.transform = 'rotate(-4deg) scale(1)'; }
      else { el.cutin.style.opacity = '0'; el.cutin.style.animation = ''; el.cutin.style.transform = ''; }
    } else { el.cutin.style.animation = ''; el.cutin.style.opacity = ''; el.cutin.style.transform = ''; }
  }

  /* ------------------------------------------------------------------ *
   * 타이틀 열차 선택 카드
   * ------------------------------------------------------------------ */
  function renderTrainCards() {
    var cont = $('trainCards'); cont.innerHTML = '';
    TRAINS.forEach(function (t, i) {
      var b = document.createElement('button'); b.className = 'tcard' + (i === trainIdx ? ' sel' : ''); b.id = 'tcard' + i; b.type = 'button';
      b.innerHTML = '<div class="swatch" style="background:' + t.swatch + '"></div>' +
        '<div class="tn">' + t.name + '</div><div class="tt">' + t.tag + '</div>' +
        '<div class="tstat"><span>최고속</span><i><b style="width:' + Math.round(t.vmax / 70 * 100) + '%"></b></i></div>' +
        '<div class="tstat"><span>가속</span><i><b style="width:' + Math.round(t.accel / 11.5 * 100) + '%"></b></i></div>' +
        '<div class="tstat"><span>드리프트</span><i><b style="width:' + Math.round(t.gain / 1.45 * 100) + '%"></b></i></div>';
      b.addEventListener('click', function () { selectTrain(i); });
      cont.appendChild(b);
    });
  }
  function selectTrain(i) {
    trainIdx = Math.max(0, Math.min(TRAINS.length - 1, i));
    var cards = document.querySelectorAll('.tcard');
    for (var k = 0; k < cards.length; k++) cards[k].classList.toggle('sel', k === trainIdx);
    if (state.screen === 'title') { D.sparkAcc = 0; syncActiveConsists(); }
  }

  function syncActiveConsists() {
    playerConsists.forEach(function (c) { c.group.visible = false; });
    rivalConsists.forEach(function (c) { c.group.visible = false; });
    if (state.screen === 'title') { playerConsists[trainIdx].group.visible = true; }
    else { playerConsists[trainIdx].group.visible = true; rivalConsists[rivalIdxFor(trainIdx)].group.visible = true; }
  }

  /* ------------------------------------------------------------------ *
   * 입력
   * ------------------------------------------------------------------ */
  function bindHold(id, flag) {
    var b = $(id);
    function down(e) { e.preventDefault(); input[flag] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (er) { } }
    function up(e) { input[flag] = false; b.classList.remove('on'); }
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
  }
  bindHold('btnAccel', 'accel'); bindHold('btnBrake', 'brake'); bindHold('btnDL', 'dl'); bindHold('btnDR', 'dr');
  $('btnBoost').addEventListener('pointerdown', function (e) { e.preventDefault(); tryBoost(); });
  $('btnHorn').addEventListener('click', function () { AU.init(); AU.horn(); hamSfxCount(); });
  $('btnCam').addEventListener('click', function () { cycleCam(); });
  $('btnSettings').addEventListener('click', function () { toggleSettings(true); });
  $('btnSettingsClose').addEventListener('click', function () { toggleSettings(false); });
  $('btnStart').addEventListener('click', function () { startRace(); });
  $('btnRetry').addEventListener('click', function () { startRace(); });
  $('btnChange').addEventListener('click', function () { toTitle(); });
  function hamSfxCount() { AU.tally(); }

  window.addEventListener('keydown', function (e) {
    var c = e.code;
    if (c === 'KeyW' || c === 'ArrowUp') { input.accel = true; $('btnAccel').classList.add('on'); e.preventDefault(); }
    else if (c === 'KeyS' || c === 'ArrowDown') { input.brake = true; $('btnBrake').classList.add('on'); e.preventDefault(); }
    else if (c === 'KeyA' || c === 'ArrowLeft') { input.dl = true; $('btnDL').classList.add('on'); e.preventDefault(); }
    else if (c === 'KeyD' || c === 'ArrowRight') { input.dr = true; $('btnDR').classList.add('on'); e.preventDefault(); }
    else if (c === 'Space') { e.preventDefault(); if (!e.repeat) tryBoost(); }
    else if (c === 'KeyH') { if (!e.repeat) { AU.init(); AU.horn(); hamSfxCount(); } }
    else if (c === 'KeyC') { if (!e.repeat) cycleCam(); }
    else if (c === 'Escape') { toggleSettings(!el.settings.classList.contains('hidden')); }
    else if (c === 'Enter') { if (state.screen === 'title') startRace(); else if (state.screen === 'result') startRace(); }
  });
  window.addEventListener('keyup', function (e) {
    var c = e.code;
    if (c === 'KeyW' || c === 'ArrowUp') { input.accel = false; $('btnAccel').classList.remove('on'); }
    else if (c === 'KeyS' || c === 'ArrowDown') { input.brake = false; $('btnBrake').classList.remove('on'); }
    else if (c === 'KeyA' || c === 'ArrowLeft') { input.dl = false; $('btnDL').classList.remove('on'); }
    else if (c === 'KeyD' || c === 'ArrowRight') { input.dr = false; $('btnDR').classList.remove('on'); }
  });
  window.addEventListener('blur', function () { input.accel = input.brake = input.dl = input.dr = false; });

  function cycleCam() {
    state.cam = (state.cam + 1) % 3;
    el.camLabel.textContent = CAM_NAMES[state.cam];
    camState.snap = true;
  }

  function toggleSettings(open) {
    el.settings.classList.toggle('hidden', !open);
    syncSettingsUI();
  }
  function syncSettingsUI() {
    [['segSfx', settings.sfx], ['segBgm', settings.bgm]].forEach(function (pair) {
      var bs = $(pair[0]).children;
      for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-v') === String(pair[1]));
    });
    var bq = $('segQuality').children;
    for (var j = 0; j < bq.length; j++) bq[j].classList.toggle('on', bq[j].getAttribute('data-v') === settings.quality);
  }
  function applySettings() {
    try { localStorage.setItem('raild-settings', JSON.stringify(settings)); } catch (e) { }
    AU.setSfx(!!settings.sfx); AU.setBgm(!!settings.bgm);
    applyQuality(); syncSettingsUI();
  }
  $('segSfx').addEventListener('click', function (e) { var v = e.target.getAttribute('data-v'); if (v !== null) { AU.init(); settings.sfx = +v; applySettings(); } });
  $('segBgm').addEventListener('click', function (e) { var v = e.target.getAttribute('data-v'); if (v !== null) { AU.init(); settings.bgm = +v; applySettings(); } });
  $('segQuality').addEventListener('click', function (e) { var v = e.target.getAttribute('data-v'); if (v !== null) { settings.quality = v; applySettings(); } });

  /* ------------------------------------------------------------------ *
   * 부스트 · 탈선
   * ------------------------------------------------------------------ */
  function tryBoost() {
    if (state.screen !== 'race' || state.countdown > 0) return false;
    if (P.gauge < 100 || P.boostT > 0 || P.derailT > 0) return false;
    P.boostT = 3.4; P.gauge = 0; P.wasFull = false; P.counts.boost++;
    showCutin('풀 노치!!', 'boost', true);
    AU.boostStart(); state.shake = Math.max(state.shake, 0.55);
    el.btnBoost.classList.add('on'); setTimeout(function () { el.btnBoost.classList.remove('on'); }, 220);
    return true;
  }
  function doDerail() {
    P.derailT = 1.7; P.wobbleT = 0; P.counts.derail++; P.danger = 0;
    P.v *= 0.42; P.gauge *= 0.5; P.driftDir = 0; P.drifting = false; P.correct = false;
    showCutin('쾅!! 탈선 위기', 'derail', true);
    AU.crash(); state.shake = 1.0;
    burstSparks(P, 46);
    toast('탈선 위기! 쾅 — 속도 급감, 다시 추격!', 'danger');
  }

  /* ------------------------------------------------------------------ *
   * 스파크 방출
   * ------------------------------------------------------------------ */
  function burstSparks(ent, n) {
    var o = {};
    for (var i = 0; i < n; i++) {
      emSpark(ent, o, -1, true);
    }
  }
  function emSpark(ent, o, dir, burst) {
    var ci = Math.random() < 0.5 ? 2 : (Math.random() < 0.55 ? 1 : 0);
    var sE = ent.s - (ci * PITCH + 2.5 + Math.random() * 6.5);
    world.sample(sE, o);
    var side = Math.random() < 0.5 ? -1 : 1;
    var d = ent.lane + ent.delta * TOFF[ci] + side * (1.15 + Math.random() * 0.45);
    var x = o.x + o.rx * d, z = o.z + o.rz * d;
    var outSign = -dir; if (!dir) outSign = side;
    var back = (0.08 + Math.random() * 0.22) * ent.v;
    var lat = (1.5 + Math.random() * 7.5) * (burst ? 1.5 : 1);
    var vx = -o.tx * back + o.rx * outSign * lat + o.rz * side * (Math.random() * 3);
    var vz = -o.tz * back + o.rz * outSign * lat + o.rx * side * (Math.random() * 3);
    var vy = (burst ? 3.0 : 1.4) + Math.random() * 5.8;
    world.spawnSpark(x, o.y + 0.36 + Math.random() * 0.16, z, vx, vy, vz, 0.2 + Math.random() * (burst ? 0.5 : 0.36), ent.correct === false ? 0.75 : 1);
  }
  function emitSparks(ent, rate, dt) {
    ent.sparkAcc = (ent.sparkAcc || 0) + rate * dt;
    var guard = 0;
    while (ent.sparkAcc >= 1 && guard < 30) { ent.sparkAcc -= 1; guard++; emSpark(ent, _o2, ent.driftDir, false); }
  }
  var _o2 = {};

  /* ------------------------------------------------------------------ *
   * 플레이어 · 라이벌 · 데모 물리
   * ------------------------------------------------------------------ */
  var SMP = {};
  function updatePlayer(dt) {
    var cfg = TRAINS[trainIdx];
    var accel = input.accel, brake = input.brake, dl = input.dl, dr = input.dr;
    var o0 = world.sample(P.s, SMP);
    var ap = state.autopilot;
    if (ap) {
      accel = true; brake = false;
      var ak0 = Math.abs(o0.k);
      var needDir = 0;
      if (ak0 >= track.SHARP_K * 0.98) needDir = o0.k > 0 ? 1 : -1;
      dl = needDir === -1; dr = needDir === 1;
      if (P.gauge >= 100 && P.boostT <= 0) {
        // 직선 구간에서만 부스트
        var straightAhead = true;
        for (var q = 0; q < 160; q += 10) { world.sample(P.s + q, SMP); if (Math.abs(SMP.k) >= track.SHARP_K * 0.9) { straightAhead = false; break; } }
        if (straightAhead) tryBoost();
      }
      world.sample(P.s, SMP); o0 = SMP;
    }
    if (P.boostT > 0) { P.boostT -= dt; if (P.boostT < 0) P.boostT = 0; }
    var boosting = P.boostT > 0;
    var vmaxEff = cfg.vmax * (boosting ? cfg.boostMul : 1);
    if (P.derailT > 0) {
      P.derailT -= dt; if (P.derailT < 0) P.derailT = 0;
      P.v = Math.max(0, P.v - 4.5 * dt);
    } else {
      if (accel) {
        var a = cfg.accel * (boosting ? 2.5 : 1);
        if (P.v < vmaxEff) P.v = Math.min(vmaxEff, P.v + a * dt);
      } else if (brake) P.v = Math.max(0, P.v - cfg.brake * dt);
      else P.v = Math.max(0, P.v - (1.5 + 0.012 * P.v) * dt);
      if (P.v > vmaxEff) P.v = Math.max(vmaxEff, P.v - 18 * dt);
    }
    var k = o0.k, ak = Math.abs(k);
    var zSharp = ak >= track.SHARP_K, zMed = ak >= track.MED_K, zCurve = ak >= track.MED_K * 0.4;
    var driftDir = (dl && !dr) ? -1 : ((dr && !dl) ? 1 : 0);
    var wasDrifting = P.drifting;
    P.drifting = driftDir !== 0 && P.v > 8 && P.derailT <= 0;
    P.driftDir = driftDir;
    var turnDir = k > 0 ? 1 : -1;
    P.correct = P.drifting && zCurve && driftDir === turnDir;

    if (zSharp) {
      if (P.correct) { P.danger = Math.max(0, P.danger - dt * 1.7); P.gauge += 42 * cfg.gain * dt; }
      else if (P.drifting) P.danger += dt * 1.15;
      else if (P.v > cfg.safeV) P.danger += dt;
      else P.danger = Math.max(0, P.danger - dt * 2);
    } else {
      P.danger = Math.max(0, P.danger - dt * 2);
      if (P.correct) P.gauge += (zMed ? 15 : 5) * cfg.gain * dt;
      if (P.drifting && !zCurve) P.v = Math.max(0, P.v - 3.6 * dt);
    }
    if (P.danger >= cfg.derailLimit && P.derailT <= 0) doDerail();
    if (P.gauge >= 100) { P.gauge = 100; if (!P.wasFull) { P.wasFull = true; toast('풀 노치 준비 완료! ⚡ SPACE / 버튼', 'good'); } }
    else if (!P.wasFull) P.wasFull = false;

    // 복선 드리프트 컷인 (급커브에서 올바른 드리프트 진입)
    var cs = P.correct && zSharp;
    if (cs && !P.prevCorrectSharp) {
      P.counts.drift++;
      burstSparks(P, 18); state.shake = Math.max(state.shake, 0.3);
      if (state.raceTime - cutin.last.drift > 1.8) { showCutin('복선… 드리프트!!', 'drift'); cutin.last.drift = state.raceTime; }
    }
    P.prevCorrectSharp = cs;
    if (P.drifting && !wasDrifting) AU.driftStart();

    // 횡방향 · 자세
    var slide = P.drifting ? (driftDir === 1 ? 2.35 : -2.35) : 0;
    P.delta += (slide - P.delta) * (1 - Math.exp(-dt * 6.5));
    var yawT = P.drifting ? -driftDir * 0.30 : 0;
    var rollT = P.drifting ? -driftDir * 0.22 : 0;
    P.lift = 0;
    if (P.derailT > 0) {
      P.wobbleT += dt;
      var w = Math.min(1, P.derailT / 1.2);
      rollT = Math.sin(P.wobbleT * 16) * 0.46 * w; yawT = Math.sin(P.wobbleT * 11) * 0.30 * w;
    }
    P.yaw += (yawT - P.yaw) * (1 - Math.exp(-dt * 9));
    P.roll += (rollT - P.roll) * (1 - Math.exp(-dt * 9));

    // 전진
    var ds = P.v * dt;
    P.s = (P.s + ds) % L; if (P.s < 0) P.s += L;
    P.dist += ds;
    if (P.v > P.topSpeed) P.topSpeed = P.v;

    // 레일 조인트 철컥철컥
    P.clackAcc += ds;
    while (P.clackAcc > 21) { P.clackAcc -= 21; if (P.v > 6) AU.clack(P.v / 62); }

    // 건널목 땡땡땡
    if (P.bellTimer > 0) P.bellTimer -= dt;
    var cAhead = ((world.crossingS - P.s) % L + L) % L;
    if (cAhead < 165 && cAhead > 8 && P.bellTimer <= 0) { AU.crossingDing(); P.bellTimer = 0.5; }

    // 스파크
    if (P.derailT > 0) emitSparks(P, 130, dt);
    else if (P.drifting) emitSparks(P, P.correct ? 135 : 65, dt);
  }

  function updateRival(dt) {
    var o = {}, vmax = 49.5, corner = 45;
    var look = R.v * 1.25 + 22, sharpAhead = false;
    for (var d = 0; d <= look; d += 7) {
      world.sample(R.s + d, o);
      if (Math.abs(o.k) >= track.SHARP_K) { sharpAhead = true; break; }
    }
    world.sample(R.s, o);
    var inSharp = Math.abs(o.k) >= track.SHARP_K * 0.96;
    var target = (inSharp || sharpAhead) ? corner : vmax;
    var gap = P.dist - R.dist;
    target *= 1 + Math.max(-0.05, Math.min(0.05, gap / 2600));
    if (R.v < target) R.v = Math.min(target, R.v + 7.2 * dt); else R.v = Math.max(target, R.v - 9 * dt);
    R.s = (R.s + R.v * dt) % L; R.dist += R.v * dt;
    R.drifting = inSharp; R.driftDir = inSharp ? (o.k > 0 ? 1 : -1) : 0;
    var slide = R.drifting ? (R.driftDir === 1 ? 2.35 : -2.35) : 0;
    R.delta += (slide - R.delta) * (1 - Math.exp(-dt * 6.2));
    var yawT = R.drifting ? -R.driftDir * 0.30 : 0, rollT = R.drifting ? -R.driftDir * 0.22 : 0;
    R.yaw += (yawT - R.yaw) * (1 - Math.exp(-dt * 8.5));
    R.roll += (rollT - R.roll) * (1 - Math.exp(-dt * 8.5));
    if (R.v > R.top) R.top = R.v;
    if (R.drifting) emitSparks(R, 66, dt);
  }

  function updateDemo(dt) {
    var o = {};
    D.v = 43;
    D.s = (D.s + D.v * dt) % L;
    world.sample(D.s, o);
    var inSharp = Math.abs(o.k) >= track.SHARP_K * 0.96;
    var was = D.drifting;
    D.drifting = inSharp; D.driftDir = inSharp ? (o.k > 0 ? 1 : -1) : 0;
    var slide = D.drifting ? (D.driftDir === 1 ? 2.35 : -2.35) : 0;
    D.delta += (slide - D.delta) * (1 - Math.exp(-dt * 5.5));
    var yawT = D.drifting ? -D.driftDir * 0.26 : 0, rollT = D.drifting ? -D.driftDir * 0.19 : 0;
    D.yaw += (yawT - D.yaw) * (1 - Math.exp(-dt * 7));
    D.roll += (rollT - D.roll) * (1 - Math.exp(-dt * 7));
    if (D.drifting) { if (!was) burstSparks(D, 14); emitSparks(D, 80, dt); }
  }

  /* ------------------------------------------------------------------ *
   * 레이스 흐름
   * ------------------------------------------------------------------ */
  function resetRace() {
    var cfg = TRAINS[trainIdx];
    P.s = world.startS; P.v = 0; P.dist = 0; P.lane = -track.LANE; P.delta = 0; P.yaw = 0; P.roll = 0; P.lift = 0;
    P.gauge = 0; P.danger = 0; P.driftDir = 0; P.drifting = false; P.correct = false; P.prevCorrectSharp = false;
    P.derailT = 0; P.wobbleT = 0; P.boostT = 0; P.wasFull = false; P.topSpeed = 0; P.finished = false; P.finishTime = null;
    P.clackAcc = 0; P.bellTimer = 0; P.sparkAcc = 0; P.counts = { drift: 0, boost: 0, derail: 0 };
    R.s = world.startS; R.v = 0; R.dist = 0; R.lane = track.LANE; R.delta = 0; R.yaw = 0; R.roll = 0; R.driftDir = 0; R.drifting = false;
    R.finished = false; R.finishTime = null; R.sparkAcc = 0; R.top = 0;
    var pc = playerConsists[trainIdx], rc = rivalConsists[rivalIdxFor(trainIdx)];
    pc.init = false; rc.init = false; pc.carD = [0, 0, 0]; rc.carD = [0, 0, 0];
    pc.lane = -track.LANE; rc.lane = track.LANE;
    state.countdown = 3.0; state.goFlash = 0; state.raceTime = 0; state.result = null; state.prevDiff = undefined; state.shake = 0;
    cutin.on = false; cutin.t = 0; cutin.last = { drift: -9, overtake: -9, rival: -9 };
    el.cutin.classList.remove('on', 'drift', 'boost', 'overtake', 'derail', 'rival');
    camState.snap = true;
  }

  function startRace() {
    AU.init(); AU.setSfx(!!settings.sfx); AU.setBgm(!!settings.bgm);
    resetRace();
    state.screen = 'race';
    el.title.classList.add('hidden'); el.result.classList.add('hidden'); el.hud.classList.remove('hidden');
    toggleSettings(false);
    syncActiveConsists();
    input.accel = input.brake = input.dl = input.dr = false;
    syncVisual(0); syncCutinDom(); updateHUD();
  }
  function toTitle() {
    state.screen = 'title'; state.result = null;
    el.hud.classList.add('hidden'); el.result.classList.add('hidden'); el.title.classList.remove('hidden');
    el.dangerVig.classList.remove('on'); el.boostVig.classList.remove('on');
    el.warnCurve.classList.remove('on'); el.warnDanger.classList.remove('on'); el.countdown.classList.remove('on');
    D.s = 150; D.delta = 0; D.yaw = 0; D.roll = 0; D.drifting = false; D.sparkAcc = 0;
    playerConsists.forEach(function (c) { c.init = false; c.carD = [0, 0, 0]; });
    syncActiveConsists();
    camState.snap = true;
    syncVisual(0); drawSpeedLines(0);
  }

  function fmtTime(t) {
    if (t === null || t === undefined || !isFinite(t)) return '--:--.--';
    var m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
  }
  function finishRace() {
    var win = P.finishTime <= (R.finishTime !== null ? R.finishTime : Infinity);
    state.result = win ? 'win' : 'lose';
    state.screen = 'result';
    $('resTitle').textContent = win ? '승리!!' : '패배…';
    $('resTitle').className = win ? 'win' : 'lose';
    var subTxt;
    if (win) {
      if (R.finishTime !== null) subTxt = '야간 복선 배틀 제압! 라이벌보다 ' + (R.finishTime - P.finishTime).toFixed(2) + '초 빠르다';
      else subTxt = '야간 복선 배틀 제압! 라이벌을 ' + Math.max(0, Math.round(L - R.dist)) + 'm 앞서 결승!';
    } else subTxt = '라이벌이 먼저 골인했다 — 다시 도전!';
    $('resSub').textContent = subTxt;
    $('resTime').textContent = fmtTime(P.finishTime);
    $('resRival').textContent = R.finishTime === null ? '미완주' : fmtTime(R.finishTime);
    $('resTop').textContent = Math.round(P.topSpeed * 3.6) + ' km/h';
    $('resDrift').textContent = P.counts.drift + '회';
    $('resBoost').textContent = P.counts.boost + '회';
    $('resDerail').textContent = P.counts.derail + '회';
    el.result.classList.remove('hidden');
    el.warnCurve.classList.remove('on'); el.warnDanger.classList.remove('on'); el.dangerVig.classList.remove('on'); el.boostVig.classList.remove('on');
    try { var prev = parseFloat(localStorage.getItem('raild-best') || '0'); if (win && (!prev || P.finishTime < prev)) localStorage.setItem('raild-best', String(P.finishTime)); } catch (e) { }
    if (win) { AU.horn(); }
  }

  /* ------------------------------------------------------------------ *
   * 시뮬레이션 1스텝
   * ------------------------------------------------------------------ */
  function raceStep(dt) {
    if (state.screen === 'race') {
      if (state.countdown > 0) {
        state.countdown -= dt;
        if (state.countdown <= 0) { state.countdown = 0; state.goFlash = 0.95; state.raceTime = 0; AU.horn(); }
        return;
      }
      state.raceTime += dt;
      updatePlayer(dt);
      updateRival(dt);
      var diff = P.dist - R.dist;
      if (state.raceTime > 2.2 && state.prevDiff !== undefined) {
        if (state.prevDiff < 0 && diff >= 0 && state.raceTime - cutin.last.overtake > 2.0) { showCutin('제낀다!!', 'overtake'); cutin.last.overtake = state.raceTime; AU.tally(); }
        else if (state.prevDiff >= 0 && diff < 0 && state.raceTime - cutin.last.rival > 2.0) { showCutin('추월당했다…!', 'rival'); cutin.last.rival = state.raceTime; AU.tally(); }
      }
      state.prevDiff = diff;
      if (!P.finished && P.dist >= L) { P.finished = true; P.finishTime = state.raceTime - (P.dist - L) / Math.max(1, P.v); }
      if (!R.finished && R.dist >= L) {
        R.finished = true; R.finishTime = state.raceTime - (R.dist - L) / Math.max(1, R.v);
        if (!P.finished) toast('라이벌 골인! 결승선까지 달려라!', 'danger');
      }
      if (P.finished) finishRace();
    } else if (state.screen === 'result') {
      P.v = Math.max(0, P.v - 9 * dt); R.v = Math.max(0, R.v - 9 * dt);
      P.delta += (0 - P.delta) * Math.min(1, dt * 4); P.yaw += (0 - P.yaw) * Math.min(1, dt * 5); P.roll += (0 - P.roll) * Math.min(1, dt * 5);
      P.driftDir = 0; P.drifting = false; P.correct = false;
      R.delta += (0 - R.delta) * Math.min(1, dt * 4); R.yaw += (0 - R.yaw) * Math.min(1, dt * 5); R.roll += (0 - R.roll) * Math.min(1, dt * 5);
      P.s = (P.s + P.v * dt) % L; R.s = (R.s + R.v * dt) % L;
    }
  }
  function simStep(dt) {
    state.simTime += dt;
    if (state.screen === 'title') updateDemo(dt); else raceStep(dt);
    if (cutin.t > 0) {
      cutin.t -= dt;
      if (cutin.t <= 0) { cutin.on = false; el.cutin.classList.remove('on', 'drift', 'boost', 'overtake', 'derail', 'rival'); }
    }
    if (state.goFlash > 0) state.goFlash -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
    var racing = state.screen === 'race' && state.countdown <= 0;
    AU.updateLoops({
      drift: racing && P.drifting, driftCorrect: P.correct,
      boost: racing && P.boostT > 0, boostK: racing && P.boostT > 0 ? Math.min(1, (3.4 - P.boostT) * 3) : 0
    });
    world.update(dt, state.simTime, { playerS: state.screen === 'title' ? D.s : P.s });
    if (state.screen === 'race' || state.screen === 'result') {
      var pc = playerConsists[trainIdx], rc = rivalConsists[rivalIdxFor(trainIdx)];
      pc.lane = -track.LANE; rc.lane = track.LANE;
      placeConsist(pc, P.s, -track.LANE, P, dt, P.dist / 0.46);
      placeConsist(rc, R.s, track.LANE, R, dt, R.dist / 0.46);
    } else {
      var dc = playerConsists[trainIdx];
      placeConsist(dc, D.s, -track.LANE, D, dt, D.s / 0.46);
    }
  }

  /* ------------------------------------------------------------------ *
   * 카메라
   * ------------------------------------------------------------------ */
  var _cp = new THREE.Vector3(), _cl = new THREE.Vector3();
  function computeCamera(dt) {
    var snap = camState.snap || !camState.init;
    var pos = _cp, look = _cl, fovT = 62, smooth = 7.5;
    var o = {}, o2 = {};
    var portrait = window.innerWidth < window.innerHeight;
    if (state.screen === 'title') {
      // 어트랙트: 옆에서 따라가는 시네마틱
      var sC = D.s - 30;
      world.sample(sC, o); world.sample(D.s - 24, o2);
      var side = (portrait ? 14.5 : 12.5) + Math.sin(state.simTime * 0.21) * 2.0;
      pos.set(o.x + o.rx * (D.delta * 0.5 - side), o.y + (portrait ? 5.2 : 3.6) + Math.sin(state.simTime * 0.17) * 0.8, o.z + o.rz * (D.delta * 0.5 - side));
      look.set(o2.x + o2.rx * D.delta * 0.8, o2.y + (portrait ? 8.2 : 2.5), o2.z + o2.rz * D.delta * 0.8);
      fovT = portrait ? 62 : 46; smooth = 3.2;
    } else if (state.cam === 0) {
      // 후방 추격
      var sBack = P.s - (portrait ? 73 : 63.5);
      world.sample(sBack, o); world.sample(P.s - (portrait ? 12 : 16), o2);
      pos.set(o.x + o.rx * P.delta * 0.55, o.y + (portrait ? 8.4 : 5.7), o.z + o.rz * P.delta * 0.55);
      look.set(o2.x + o2.rx * P.delta * 0.8, o2.y + 2.9, o2.z + o2.rz * P.delta * 0.8);
      fovT = (portrait ? 74 : 62) + Math.max(0, Math.min(1, (P.v - 30) / 32)) * 5 + (P.boostT > 0 ? 9 : 0);
      smooth = 8.5;
    } else if (state.cam === 1) {
      // 운전석 1인칭
      var pc = playerConsists[trainIdx];
      var cd = pc.carD[0];
      world.sample(P.s + 1.6, o); world.sample(P.s + 46, o2);
      pos.set(o.x + o.rx * cd, o.y + 3.0 + P.lift, o.z + o.rz * cd);
      look.set(o2.x + o2.rx * cd, o2.y + 2.7, o2.z + o2.rz * cd);
      fovT = (portrait ? 78 : 70) + (P.boostT > 0 ? 10 : 0) + Math.max(0, Math.min(1, (P.v - 30) / 32)) * 4;
      smooth = 26;
    } else {
      // 측면 시네마틱
      var inTun = inRangeR(P.s - 26, world.tunnel[0], world.tunnel[1]);
      var lat = inTun ? 4.4 : (portrait ? 17 : 17.5);
      var sSide = P.s - 27;
      world.sample(sSide, o); world.sample(P.s - 26, o2);
      pos.set(o.x + o.rx * (P.delta * 0.4 - lat), o.y + 3.0, o.z + o.rz * (P.delta * 0.4 - lat));
      look.set(o2.x + o2.rx * P.delta * 0.6, o2.y + 2.4, o2.z + o2.rz * P.delta * 0.6);
      fovT = (portrait ? 66 : 56) + (P.boostT > 0 ? 6 : 0);
      smooth = 5.5;
    }
    // 흔들림
    if (state.shake > 0.001 && state.screen !== 'title') {
      var sh = state.shake * 0.55;
      pos.x += (Math.random() - 0.5) * sh; pos.y += (Math.random() - 0.5) * sh; pos.z += (Math.random() - 0.5) * sh;
    }
    if (state.screen === 'race' && P.boostT > 0) {
      pos.x += (Math.random() - 0.5) * 0.10; pos.y += (Math.random() - 0.5) * 0.10;
    }
    var kp = snap ? 1 : (1 - Math.exp(-dt * smooth));
    var kl = snap ? 1 : (1 - Math.exp(-dt * Math.min(18, smooth * 1.7)));
    camState.pos.lerp(pos, kp); camState.look.lerp(look, kl);
    camState.fov += (fovT - camState.fov) * (snap ? 1 : (1 - Math.exp(-dt * 4)));
    camState.init = true; camState.snap = false;
    camera.position.copy(camState.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(camState.look);
    if (Math.abs(camera.fov - camState.fov) > 0.02) { camera.fov = camState.fov; camera.updateProjectionMatrix(); }
  }
  function inRangeR(s, a, b) { s = ((s % L) + L) % L; return s >= a && s <= b; }

  /* ------------------------------------------------------------------ *
   * 스피드 라인 (만화풍 2D 오버레이)
   * ------------------------------------------------------------------ */
  var slOn = 0;
  function drawSpeedLines(intensity) {
    if (!fxCtx) return;
    fxCtx.clearRect(0, 0, fxW, fxH);
    if (intensity <= 0.03) return;
    var cx = fxW / 2, cy = fxH / 2, R = Math.sqrt(cx * cx + cy * cy);
    var n = Math.floor(8 + intensity * 44);
    var dpr = fxW / Math.max(1, window.innerWidth);
    fxCtx.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var r0 = R * (0.55 + Math.random() * 0.24 - intensity * 0.1);
      var w = (0.9 + Math.random() * 2.8) * dpr;
      fxCtx.strokeStyle = 'rgba(255,255,255,' + (0.08 + Math.random() * 0.34 * intensity).toFixed(3) + ')';
      fxCtx.lineWidth = w;
      fxCtx.beginPath();
      fxCtx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      fxCtx.lineTo(cx + Math.cos(a) * R * 1.03, cy + Math.sin(a) * R * 1.03);
      fxCtx.stroke();
    }
  }

  /* ------------------------------------------------------------------ *
   * 미니맵
   * ------------------------------------------------------------------ */
  var mmPts = [], mmB = null;
  (function () {
    var xs = [], zs = [], i;
    for (i = 0; i < track.N; i += 14) { xs.push(track.px[i]); zs.push(track.pz[i]); }
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minZ = Math.min.apply(null, zs), maxZ = Math.max.apply(null, zs);
    mmB = { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ };
    var W = el.minimap.width, H = el.minimap.height, pad = 14;
    var sc = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxZ - minZ));
    var ox = (W - (maxX - minX) * sc) / 2, oz = (H - (maxZ - minZ) * sc) / 2;
    for (i = 0; i < xs.length; i++) mmPts.push([ox + (xs[i] - minX) * sc, oz + (zs[i] - minZ) * sc]);
    mmB.W = W; mmB.H = H;
  })();
  function mmXY(s) {
    var i = Math.floor(((s % L + L) % L) / track.ds);
    var x = track.px[i], z = track.pz[i];
    var W = mmB.W, H = mmB.H, pad = 14, sc = Math.min((W - pad * 2) / (mmB.maxX - mmB.minX), (H - pad * 2) / (mmB.maxZ - mmB.minZ));
    var ox = (W - (mmB.maxX - mmB.minX) * sc) / 2, oz = (H - (mmB.maxZ - mmB.minZ) * sc) / 2;
    return [ox + (x - mmB.minX) * sc, oz + (z - mmB.minZ) * sc];
  }
  function drawMinimap() {
    var g = mmCtx, W = mmB.W, H = mmB.H;
    g.clearRect(0, 0, W, H);
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(160,180,215,.55)'; g.lineWidth = 4;
    g.beginPath();
    for (var i = 0; i < mmPts.length; i++) { if (i === 0) g.moveTo(mmPts[i][0], mmPts[i][1]); else g.lineTo(mmPts[i][0], mmPts[i][1]); }
    g.closePath(); g.stroke();
    // 급커브 표시
    g.fillStyle = '#ff5a24';
    track.zones.forEach(function (z) { if (z.z === 2) { var p = mmXY((z.s0 + z.s1) / 2); g.beginPath(); g.arc(p[0], p[1], 3.4, 0, 6.3); g.fill(); } });
    var r = mmXY(R.s), p = mmXY(state.screen === 'title' ? D.s : P.s);
    g.fillStyle = '#4aa8ff'; g.beginPath(); g.arc(r[0], r[1], 5, 0, 6.3); g.fill();
    g.fillStyle = '#ff9a2e'; g.strokeStyle = '#fff3d6'; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], 5.6, 0, 6.3); g.fill(); g.stroke();
  }

  /* ------------------------------------------------------------------ *
   * HUD 갱신
   * ------------------------------------------------------------------ */
  var hudCache = {};
  function setTxt(node, key, val) { if (hudCache[key] !== val) { hudCache[key] = val; node.textContent = val; } }
  function updateHUD() {
    var racing = state.screen === 'race' || state.screen === 'result';
    setTxt(el.spdVal, 'spd', String(Math.round(P.v * 3.6)));
    el.gaugeFill.style.width = P.gauge.toFixed(1) + '%';
    var full = P.gauge >= 100;
    el.gaugeCol.classList.toggle('full', full);
    setTxt(el.gaugeLabel, 'gl', full ? '⚡ 풀 노치 준비 완료! (SPACE)' : ('DRIFT GAUGE ' + Math.floor(P.gauge) + '%'));
    el.btnBoost.classList.toggle('ready', full && P.boostT <= 0);
    setTxt(el.btnBoost, 'bb', P.boostT > 0 ? ('⚡ 풀 노치!! ' + P.boostT.toFixed(1) + 's') : (full ? '⚡ 풀 노치 발동 — SPACE!' : '⚡ 풀 노치 — 게이지 100%'));
    var pct = Math.max(0, Math.min(100, P.dist / L * 100));
    el.progP.style.left = pct.toFixed(1) + '%';
    el.progR.style.left = Math.max(0, Math.min(100, R.dist / L * 100)).toFixed(1) + '%';
    setTxt(el.lapText, 'lap', '1랩 · ' + (Math.min(P.dist, L) / 1000).toFixed(2) + ' / ' + (L / 1000).toFixed(2) + ' km');
    if (state.countdown > 0) setTxt(el.gapText, 'gap', '출발 대기');
    else {
      var diff = P.dist - R.dist;
      setTxt(el.gapText, 'gap', (diff >= 0 ? '리드 +' : '뒤짐 ') + Math.round(diff) + 'm' + (R.finished && !P.finished ? ' · 라이벌 골인' : ''));
    }
    el.gapText.classList.toggle('behind', P.dist - R.dist < 0);

    // 급커브 경고
    var warnTxt = '', dangerOn = false;
    if (racing && state.countdown <= 0 && state.screen === 'race') {
      var smp = world.sample(P.s, SMP);
      var ak = Math.abs(smp.k);
      var inSharp = ak >= track.SHARP_K;
      if (inSharp) {
        var inside = P.correct;
        if (!inside && P.derailT <= 0) {
          warnTxt = '⚠ CURVE ' + (smp.k > 0 ? '▶' : '◀') + ' DRIFT!';
          if (P.danger > 0.10) dangerOn = true;
        }
      } else {
        for (var i = 0; i < track.zones.length; i++) {
          var zn = track.zones[i]; if (zn.z !== 2) continue;
          var da = ((zn.s0 - P.s) % L + L) % L;
          if (da > 0 && da < 145) { warnTxt = '⚠ CURVE ' + (zn.dir === -1 ? '◀' : '▶') + ' ' + Math.round(da) + 'm'; break; }
        }
      }
      if (P.derailT > 0) dangerOn = true;
    }
    el.warnCurve.classList.toggle('on', !!warnTxt);
    if (warnTxt) setTxt(el.warnCurve, 'wc', warnTxt);
    el.warnDanger.classList.toggle('on', dangerOn);
    el.dangerVig.classList.toggle('on', dangerOn);
    el.boostVig.classList.toggle('on', state.screen === 'race' && P.boostT > 0);

    // 카운트다운
    var cdTxt = '', cdOn = false, cdGo = false;
    if (state.screen === 'race') {
      if (state.countdown > 0) { cdTxt = String(Math.ceil(state.countdown)); cdOn = true; }
      else if (state.goFlash > 0) { cdTxt = 'GO!!'; cdOn = true; cdGo = true; }
    }
    el.countdown.classList.toggle('on', cdOn);
    el.countdown.classList.toggle('go', cdGo);
    if (cdTxt) setTxt(el.countdown, 'cd', cdTxt);
    setTxt(el.camLabel, 'cam', CAM_NAMES[state.cam]);
  }

  function speedLineIntensity() {
    if (state.screen !== 'race' || state.countdown > 0) return 0;
    var cfg = TRAINS[trainIdx];
    var f = Math.max(0, Math.min(1, (P.v / cfg.vmax - 0.5) / 0.42)) * 0.35;
    if (P.drifting) f += P.correct ? 0.42 : 0.22;
    if (P.boostT > 0) f += 0.6;
    if (P.derailT > 0) f += 0.25;
    return Math.min(1.15, f);
  }

  /* ------------------------------------------------------------------ *
   * 시각 동기화 · 렌더
   * ------------------------------------------------------------------ */
  function syncVisual(dt) {
    if (state.screen === 'title') {
      var dc = playerConsists[trainIdx];
      placeConsist(dc, D.s, -track.LANE, D, dt, D.s / 0.46);
    } else {
      var pc = playerConsists[trainIdx], rc = rivalConsists[rivalIdxFor(trainIdx)];
      placeConsist(pc, P.s, -track.LANE, P, dt, P.dist / 0.46);
      placeConsist(rc, R.s, track.LANE, R, dt, R.dist / 0.46);
    }
    computeCamera(dt);
  }
  function renderFrame() {
    updateHUD();
    drawSpeedLines(speedLineIntensity());
    drawMinimap();
    renderer.render(scene, camera);
  }

  /* ------------------------------------------------------------------ *
   * 메인 루프
   * ------------------------------------------------------------------ */
  var lastT = 0, acc = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!state.ready) return;
    var dt = Math.min(0.05, Math.max(0.001, (ts - lastT) / 1000 || 0.016));
    lastT = ts;
    if (state.paused) return;
    acc += dt;
    var steps = 0;
    while (acc >= 1 / 60 && steps < 5) { simStep(1 / 60); acc -= 1 / 60; steps++; }
    if (steps === 5) acc = 0;
    syncVisual(dt);
    syncCutinDom();
    renderFrame();
  }

  window.addEventListener('resize', function () { resize(); });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 150); });

  /* ------------------------------------------------------------------ *
   * 초기화
   * ------------------------------------------------------------------ */
  resize();
  renderTrainCards();
  syncSettingsUI();
  el.camLabel.textContent = CAM_NAMES[0];
  // title 첫 화면
  D.s = 150; syncActiveConsists();
  simStep(1 / 60);
  syncVisual(0);
  renderFrame();
  state.ready = true;
  requestAnimationFrame(function (t) { lastT = t; requestAnimationFrame(loop); });

  /* ------------------------------------------------------------------ *
   * 검증용 API
   * ------------------------------------------------------------------ */
  window.__raild = {
    state: function () {
      return {
        ready: state.ready, three: THREE.REVISION, screen: state.screen, paused: state.paused,
        cam: state.cam, camMode: CAM_NAMES[state.cam], train: TRAINS[trainIdx].id, rivalTrain: TRAINS[rivalIdxFor(trainIdx)].id,
        countdown: +state.countdown.toFixed(2), raceTime: +state.raceTime.toFixed(2),
        v: +P.v.toFixed(2), kmh: Math.round(P.v * 3.6), s: +P.s.toFixed(1), dist: +P.dist.toFixed(1), lapPct: +(Math.min(1, P.dist / L) * 100).toFixed(1),
        gauge: +P.gauge.toFixed(1), danger: +P.danger.toFixed(2), derailT: +P.derailT.toFixed(2), boostT: +P.boostT.toFixed(2),
        drifting: P.drifting, driftDir: P.driftDir, correct: P.correct, delta: +P.delta.toFixed(2), yaw: +P.yaw.toFixed(2), roll: +P.roll.toFixed(2),
        sparks: world.liveSparks(), cutin: { on: cutin.on, text: cutin.text, kind: cutin.kind, count: cutin.count, t: +cutin.t.toFixed(2) },
        counts: { drift: P.counts.drift, boost: P.counts.boost, derail: P.counts.derail },
        rival: { s: +R.s.toFixed(1), dist: +R.dist.toFixed(1), v: +R.v.toFixed(2), kmh: Math.round(R.v * 3.6), drifting: R.drifting, finished: R.finished, finishTime: R.finishTime === null ? null : +R.finishTime.toFixed(2) },
        gap: +(P.dist - R.dist).toFixed(1), fov: +camera.fov.toFixed(1), result: state.result,
        finishTime: P.finishTime === null ? null : +P.finishTime.toFixed(2), topSpeed: Math.round(P.topSpeed * 3.6),
        autopilot: state.autopilot, settings: { sfx: settings.sfx, bgm: settings.bgm, quality: settings.quality },
        audio: AU.state(),
        hudVisible: !el.hud.classList.contains('hidden'), titleVisible: !el.title.classList.contains('hidden'), resultVisible: !el.result.classList.contains('hidden'),
        warnCurve: el.warnCurve.classList.contains('on'), warnCurveText: el.warnCurve.textContent, warnDanger: el.warnDanger.classList.contains('on'),
        camLabel: el.camLabel.textContent, gaugeFullClass: el.gaugeCol.classList.contains('full'), boostReadyBtn: el.btnBoost.classList.contains('ready')
      };
    },
    info: function () {
      var inf = world.info();
      inf.trains = TRAINS.map(function (t) { return { id: t.id, name: t.name, vmax: t.vmax, accel: t.accel, gain: t.gain, safeV: t.safeV }; });
      inf.cameras = CAM_NAMES.slice();
      inf.comicCutins = ['복선… 드리프트!!', '풀 노치!!', '제낀다!!'];
      return inf;
    },
    setPaused: function (b) { state.paused = !!b; if (b) syncCutinDom(); },
    step: function (sec) {
      var n = Math.max(1, Math.round(sec * 60));
      for (var i = 0; i < n; i++) simStep(1 / 60);
      syncVisual(0);
      syncCutinDom();
      updateHUD();
      return this.state();
    },
    snap: function () { camState.snap = true; syncVisual(0); },
    render: function () { renderFrame(); },
    setInput: function (o) {
      if (o.accel !== undefined) input.accel = !!o.accel;
      if (o.brake !== undefined) input.brake = !!o.brake;
      if (o.driftL !== undefined) input.dl = !!o.driftL;
      if (o.driftR !== undefined) input.dr = !!o.driftR;
      if (o.dl !== undefined) input.dl = !!o.dl;
      if (o.dr !== undefined) input.dr = !!o.dr;
      if (o.boost) tryBoost();
      return { accel: input.accel, brake: input.brake, dl: input.dl, dr: input.dr };
    },
    press: function (name) {
      if (name === 'boost') return tryBoost();
      if (name === 'horn') { AU.init(); AU.horn(); AU.tally(); return true; }
      if (name === 'cam') { cycleCam(); return state.cam; }
      return false;
    },
    start: function (o) {
      o = o || {};
      if (o.train !== undefined) selectTrain(typeof o.train === 'number' ? o.train : TRAINS.map(function (t) { return t.id; }).indexOf(o.train));
      startRace();
      if (o.skipCountdown) { state.countdown = 0; state.goFlash = 0; }
      syncVisual(0); updateHUD();
      return this.state();
    },
    selectTrain: function (i) { selectTrain(i); return TRAINS[trainIdx].id; },
    setCam: function (m) { if (typeof m === 'number') state.cam = ((m % 3) + 3) % 3; else state.cam = Math.max(0, CAM_NAMES.indexOf(m)); el.camLabel.textContent = CAM_NAMES[state.cam]; camState.snap = true; },
    cycleCam: function () { cycleCam(); return state.cam; },
    setAutopilot: function (b) { state.autopilot = !!b; },
    forceGauge: function (v) { P.gauge = Math.max(0, Math.min(100, v)); P.wasFull = P.gauge >= 100; },
    teleport: function (s, v, lane) {
      P.s = ((s % L) + L) % L; P.dist = (P.dist >= L ? 0 : P.dist); if (v !== undefined) P.v = v;
      P.delta = 0; P.yaw = 0; P.roll = 0; P.danger = 0; P.derailT = 0; P.prevCorrectSharp = false;
      playerConsists[trainIdx].init = false; camState.snap = true;
      return this.state();
    },
    setRival: function (s, v, dist) { R.s = ((s % L) + L) % L; if (v !== undefined) R.v = v; if (dist !== undefined) R.dist = dist; rivalConsists[rivalIdxFor(trainIdx)].init = false; return this.state(); },
    settings: function (o) { if (!o) return settings; if (o.sfx !== undefined) settings.sfx = o.sfx ? 1 : 0; if (o.bgm !== undefined) settings.bgm = o.bgm ? 1 : 0; if (o.quality !== undefined) settings.quality = o.quality; applySettings(); return settings; },
    audio: function (fn) { try { AU.init(); if (fn === 'horn') AU.horn(); else if (fn === 'clack') AU.clack(1); else if (fn === 'boost') AU.boostStart(); else if (fn === 'crash') AU.crash(); else if (fn === 'ding') AU.crossingDing(); else if (fn === 'drift') AU.driftStart(); } catch (e) { } return AU.state(); },
    toTitle: function () { toTitle(); return this.state(); },
    dbgBig: function () {
      var out = [];
      scene.traverse(function (o) {
        if (!o.isMesh) return;
        var g = o.geometry; if (!g) return;
        if (!g.boundingSphere) g.computeBoundingSphere();
        var bs = g.boundingSphere;
        if (bs && (bs.radius > 150 || (o.scale && (o.scale.x > 200 || o.scale.z > 200)))) {
          var mats = Array.isArray(o.material) ? o.material : [o.material];
          out.push({ geo: g.type, r: Math.round(bs.radius), scale: o.scale.toArray(), pos: o.position.toArray().map(function (n) { return Math.round(n); }),
            mats: mats.map(function (m) { return { type: m.type, color: m.color ? m.color.getHexString() : null, emissive: m.emissive ? m.emissive.getHexString() : null, map: !!m.map }; }) });
        }
      });
      return out;
    },
    dbgTail: function () {
      var car = playerConsists[trainIdx].cars[2];
      var out = [];
      car.traverse(function (o) {
        if (!o.isMesh) return;
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        out.push({ pos: o.position.toArray().map(function (n) { return +n.toFixed(2); }), geo: o.geometry.type, params: o.geometry.parameters ? [o.geometry.parameters.width, o.geometry.parameters.height, o.geometry.parameters.depth] : null,
          mats: mats.map(function (m) { return { type: m.type, color: m.color ? m.color.getHexString() : null, map: !!m.map, uv: o.geometry.attributes.uv ? true : false }; }) });
      });
      return out;
    },
    dbgCam: function (px, py, pz, lx, ly, lz, fov) {
      state.paused = true; camState.init = false;
      camera.position.set(px, py, pz); camera.lookAt(lx, ly, lz);
      if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      renderer.render(scene, camera);
      return { pos: camera.position.toArray(), cars: playerConsists[trainIdx].cars.map(function (c) { return c.position.toArray().map(function (n) { return +n.toFixed(1); }); }) };
    },
    debug: function () { return { world: world.info(), camPos: camera.position.toArray().map(function (n) { return +n.toFixed(1); }), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs ? renderer.info.programs.length : 0 }; }
  };
})();
