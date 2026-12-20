/* 청해특별시 v1.1 — Three.js 3D 입체 해안 도시 렌더러 (스카이라인·바다·교통·시민·카메라) */
(function (CH) {
  'use strict';
  var D = CH.DB;
  var W0 = D.WORLD.w, H0 = D.WORLD.h, CX = W0 / 2, CZ = H0 / 2;
  var Map = CH.Map = {};

  /* 월드 좌표(wx, wy) → 3D (X, Z) : 남쪽(wy>470)이 바다 */
  function TX(wx) { return wx - CX; }
  function TZ(wy) { return wy - CZ; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

  /* 공개 상태 (기존 API 호환) */
  Map.cam = { x: CX, y: CZ, z: 0, dist: 1100, scale: 1, theta: 0, elev: 0.6 };
  Map.tween = null; Map.fitMode = true; Map.ready = false;
  Map.selectedResident = null; Map.selectedDistrict = null;
  Map.tokens = {}; Map.vehicles = []; Map.emerg = { police: [], fire: [], amb: [] };
  Map.subTrain = null; Map.railTrains = [];
  Map.W = 400; Map.H = 300;

  var renderer, scene, camera, stageEl;
  var camTarget = { x: 0, y: 0, z: -20 }, camDist = 1100, camTheta = 0, camElev = 0.6;
  var skyColor = new THREE.Color('#7fc4ee'), fog, hemi, sun, fireLight, waterMesh, waterBase;
  var citizenGroup = null, selRing = null, pickables = [];
  var glowMats = [], nightMats = [], mats = {}, landmarkGroups = [], labelSprites = [], trafficGroup, trainGroup, staticGroup;
  var lastHour = -1;
  var UBOX, UCYL, USPH, UCONE;

  /* ================= 텍스처 ================= */
  function makeWindowSet(opts) {
    var cols = opts.cols || 5, rows = opts.rows || 12;
    var cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
    var ev = document.createElement('canvas'); ev.width = 64; ev.height = 128;
    var g = cv.getContext('2d'), e = ev.getContext('2d');
    g.fillStyle = opts.base; g.fillRect(0, 0, 64, 128);
    e.fillStyle = '#000'; e.fillRect(0, 0, 64, 128);
    var seed = opts.seed || 7;
    function rr() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    var cw = 64 / cols, ch = 128 / rows;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var x = c * cw + cw * 0.18, y = r * ch + ch * 0.2, w = cw * 0.64, h = ch * 0.6;
        var lit = rr() < opts.lit;
        g.fillStyle = lit ? '#ffd88a' : opts.glass;
        g.fillRect(x, y, w, h);
        if (lit) { e.fillStyle = rr() < 0.5 ? '#ffd98a' : '#ffefc8'; e.fillRect(x, y, w, h); }
      }
    }
    var t1 = new THREE.CanvasTexture(cv), t2 = new THREE.CanvasTexture(ev);
    t1.magFilter = THREE.LinearFilter; t2.magFilter = THREE.LinearFilter;
    return { map: t1, emi: t2 };
  }
  var WS = [];

  function makeRoadTexture() {
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    var g = cv.getContext('2d');
    g.fillStyle = '#4b5563'; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#e6edf5'; g.fillRect(0, 30, 120, 4); g.fillRect(128, 30, 120, 4);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 4, 256, 2); g.fillRect(0, 58, 256, 2);
    var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function makeTextSprite(text, sub, bg, fg, dotColor, scale) {
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
    var g = cv.getContext('2d');
    g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(8, 14, 496, 132, 34) : g.rect(8, 14, 496, 132); g.fill();
    g.strokeStyle = dotColor || '#1c4e80'; g.lineWidth = 8; g.stroke();
    if (dotColor) { g.fillStyle = dotColor; g.beginPath(); g.arc(64, 80, 24, 0, 6.3); g.fill(); }
    g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = '800 ' + (sub ? 62 : 70) + 'px Pretendard, "Malgun Gothic", sans-serif';
    g.fillText(text, dotColor ? 104 : 36, sub ? 64 : 80);
    if (sub) { g.font = '700 30px Pretendard, "Malgun Gothic", sans-serif'; g.fillStyle = '#5a6f85'; g.fillText(sub, dotColor ? 106 : 36, 116); }
    var tex = new THREE.CanvasTexture(cv);
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sp = new THREE.Sprite(mat);
    sp.scale.set(scale || 120, (scale || 120) * 0.3125, 1);
    return sp;
  }

  /* ================= 머티리얼 헬퍼 ================= */
  function lam(color) {
    if (!mats[color]) mats[color] = new THREE.MeshLambertMaterial({ color: color });
    return mats[color];
  }
  function winMat(variant) {
    var v = WS[variant % WS.length];
    var m = new THREE.MeshLambertMaterial({ map: v.map, emissive: 0xffffff, emissiveMap: v.emi, emissiveIntensity: 0.05 });
    glowMats.push(m); return m;
  }
  function glow(color, dayI, nightI) {
    var m = new THREE.MeshLambertMaterial({ color: color, emissive: color, emissiveIntensity: dayI });
    nightMats.push({ m: m, day: dayI, night: nightI });
    return m;
  }
  function box(g, w, h, d, x, y, z, mat) {
    var m = new THREE.Mesh(UBOX, mat); m.scale.set(w, h, d); m.position.set(x, y + h / 2, z); g.add(m); return m;
  }
  function cyl(g, r, h, x, y, z, mat, rt) {
    var m = new THREE.Mesh(UCYL, mat); m.scale.set(r, h, r); m.position.set(x, y + h / 2, z); g.add(m); return m;
  }
  function sph(g, r, x, y, z, mat) {
    var m = new THREE.Mesh(USPH, mat); m.scale.set(r, r, r); m.position.set(x, y, z); g.add(m); return m;
  }
  function cone(g, r, h, x, y, z, mat) {
    var m = new THREE.Mesh(UCONE, mat); m.scale.set(r, h, r); m.position.set(x, y + h / 2, z); g.add(m); return m;
  }
  function tower(g, w, h, d, x, z, variant, roofCol, y0) {
    var b = box(g, w, h, d, x, y0 == null ? 0.15 : y0, z, winMat(variant));
    box(g, w * 0.86, 1.1, d * 0.86, x, (y0 == null ? 0.15 : y0) + h, z, lam(roofCol || '#3b4857'));
    return b;
  }
  function tree(g, x, z, s, col) {
    s = s || 1;
    box(g, 1.2 * s, 3.2 * s, 1.2 * s, x, 0.15, z, lam('#6b4a33'));
    cone(g, 3.6 * s, 7 * s, x, 3.0 * s, z, lam(col || '#2f7d4f'));
    cone(g, 2.8 * s, 6 * s, x, 7.5 * s, z, lam(col || '#3a9460'));
  }
  function pine(g, x, z, s) {
    s = s || 1;
    box(g, 0.9 * s, 3.6 * s, 0.9 * s, x, 0.15, z, lam('#6b4a33'));
    cone(g, 3.2 * s, 6.5 * s, x, 3.2 * s, z, lam('#1f6b4a'));
    cone(g, 2.5 * s, 5.5 * s, x, 7.4 * s, z, lam('#287d57'));
  }

  /* ================= 랜드마크 3D 건물 ================= */
  function buildLandmark(lm) {
    var g = new THREE.Group();
    var k = lm.kind;
    if (k === 'lighthouse') {
      box(g, 26, 3, 26, 0, 0, 0, lam('#7c8a8f'));
      cyl(g, 5.4, 14, 0, 3, 0, lam('#f3f6f8'));
      cyl(g, 4.8, 8, 0, 17, 0, lam('#d0433a'));
      cyl(g, 4.0, 9, 0, 25, 0, lam('#f3f6f8'));
      cyl(g, 5.4, 1.3, 0, 34, 0, lam('#39424d'));
      sph(g, 3.3, 0, 37.5, 0, glow('#fff0a8', 0.5, 2.4));
      cone(g, 4.4, 4.6, 0, 40.4, 0, lam('#c93b32'));
    } else if (k === 'fishmarket') {
      box(g, 78, 7, 34, 0, 0.15, 0, lam('#e9dcc4'));
      box(g, 84, 2.2, 38, 0, 7.15, 0, lam('#d97a3f'));
      for (var a = -3; a <= 3; a++) box(g, 4, 2.4, 39, a * 11, 6.2, 0, lam(a % 2 ? '#f6efe2' : '#c85d3c'));
      box(g, 22, 5.5, 14, -44, 0.15, 4, lam('#f1e4cf')); box(g, 24, 1.2, 16, -44, 5.65, 4, lam('#b4552a'));
      box(g, 30, 4.5, 10, 34, 0.15, 22, lam('#f7e7c8')); box(g, 32, 1, 12, 34, 4.65, 22, lam('#d97a3f'));
    } else if (k === 'shops') {
      var cols = ['#d97a3f', '#b8553a', '#3f7d99', '#c9963f', '#8a5a9c'];
      for (var s = 0; s < 5; s++) {
        var sx = (s - 2) * 13;
        box(g, 11, 8 + (s % 2) * 2, 12, sx, 0.15, 0, winMat(4));
        box(g, 12.6, 1.4, 13.4, sx, 8.15 + (s % 2) * 2, 0, lam(cols[s]));
        box(g, 10.5, 0.8, 2.2, sx, 6.6 + (s % 2) * 2, 6.6, lam('#f1e6cf'));
      }
      box(g, 28, 4, 9, 14, 0.15, 15, lam('#e6d8bf')); box(g, 30, 1, 10.4, 14, 4.15, 15, lam('#b8553a'));
    } else if (k === 'pines') {
      for (var p = 0; p < 16; p++) pine(g, -62 + p * 8.4 + (hash(p) - 0.5) * 3, -12 + (hash(p + 9) - 0.5) * 22, 0.85 + hash(p + 3) * 0.45);
    } else if (k === 'police') {
      box(g, 34, 11, 24, 0, 0.15, 0, lam('#eef1f5'));
      box(g, 36, 1.4, 26, 0, 11.15, 0, lam('#2c5aa0'));
      box(g, 8, 12, 8, -10, 12.5, 0, lam('#3c66ad'));
      box(g, 20, 2.2, 1.2, 0, 8.4, 12.2, glow('#2c5aa0', 0.12, 1.2));
      box(g, 1.2, 4, 1, 15, 0.15, 14, lam('#8a97a5')); box(g, 4, 1.2, 0.4, 14, 4.2, 14, lam('#2c5aa0'));
    } else if (k === 'school') {
      box(g, 50, 13, 16, 0, 0.15, -10, winMat(3));
      box(g, 52, 1.2, 18, 0, 13.15, -10, lam('#8a6f56'));
      box(g, 14, 15, 18, -32, 0.15, 2, lam('#efe6d3'));
      box(g, 16, 1.4, 20, -32, 15.15, 2, lam('#b4552a'));
      box(g, 64, 0.5, 34, 4, 0.15, 14, lam('#c9a37a')); /* 운동장 */
      box(g, 0.7, 18, 0.7, 30, 0.15, 16, lam('#aab4bf'));
      box(g, 7, 4, 0.5, 33.5, 16.5, 16, lam('#d0433a'));
    } else if (k === 'water') {
      box(g, 30, 8, 18, -8, 0.15, -4, lam('#dde6ee'));
      box(g, 32, 1.2, 20, -8, 8.15, -4, lam('#3c7fae'));
      cyl(g, 11, 7, 18, 0.15, -6, lam('#bcd8e8')); cyl(g, 11.5, 0.8, 18, 7.15, -6, lam('#5f9fc4'));
      cyl(g, 9, 6, 22, 0.15, 14, lam('#bcd8e8')); cyl(g, 9.5, 0.8, 22, 6.15, 14, lam('#5f9fc4'));
      box(g, 40, 1.4, 44, 6, 0.15, 4, lam('#c3ccd4'));
    } else if (k === 'station' || k === 'station_main') {
      var big = k === 'station_main';
      var sw = big ? 96 : 74, sd = big ? 34 : 24, sh = big ? 15 : 11;
      box(g, sw, sh, sd, 0, 0.15, 0, winMat(0));
      box(g, sw + 4, 1.6, sd + 6, 0, 0.15 + sh, 0, lam(big ? '#1c4e80' : '#4d6d8f'));
      /* 아치형 유리 지붕 */
      var roof = new THREE.Mesh(new THREE.CylinderGeometry(sd * 0.42, sd * 0.42, sw * 0.7, 14, 1, false, 0, Math.PI), new THREE.MeshLambertMaterial({ color: big ? '#8ec3e8' : '#9fb8cf', emissive: 0x224466, emissiveIntensity: 0.05 }));
      roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.position.set(0, 1.4 + sh, 0); roof.scale.set(1, 1, 0.8);
      g.add(roof);
      box(g, sw * 0.5, 9, 2, 0, 0.15, sd / 2 + 8, lam('#d8dde3'));
      box(g, sw * 0.5, 1, 7, 0, 9.15, sd / 2 + 8, lam(big ? '#1c4e80' : '#4d6d8f'));
      box(g, 4, 26, 4, -sw / 2 + 8, 0.15, 0, lam('#e8edf2')); box(g, 5, 1.2, 5, -sw / 2 + 8, 26.15, 0, lam('#1c4e80'));
      box(g, 10, 1.2, 0.5, -sw / 2 + 8, 24, 2, glow('#ffd88a', 0.2, 1.4));
    } else if (k === 'factory') {
      box(g, 46, 12, 30, -14, 0.15, 0, winMat(5));
      for (var f = 0; f < 4; f++) { var w1 = new THREE.Mesh(UBOX, lam('#7f8d9c')); w1.scale.set(11, 3, 30); w1.rotation.z = 0; w1.position.set(-14 - 17 + f * 11.5, 12.15 + 2, 0); g.add(w1); }
      box(g, 26, 9, 22, 26, 0.15, -6, winMat(5)); box(g, 28, 1, 24, 26, 9.15, -6, lam('#5c6b7a'));
      cyl(g, 3.4, 42, 24, 0.15, 6, lam('#b9c2cb'));
      cyl(g, 2.6, 30, 36, 0.15, 4, lam('#b9c2cb'));
      cyl(g, 3.6, 1.2, 24, 42.2, 6, glow('#ff7b5a', 0.25, 1.6));
      cyl(g, 2.8, 1.2, 36, 30.2, 4, glow('#ff7b5a', 0.25, 1.6));
      cyl(g, 5, 8, -36, 0.15, 10, lam('#d9dee3')); /* 저장탱크 */
    } else if (k === 'fire') {
      box(g, 32, 12, 24, 0, 0.15, 0, lam('#e8ecef'));
      box(g, 34, 2.2, 26, 0, 12.15, 0, lam('#c0392b'));
      box(g, 9, 8, 1, -8, 0.15, 12.3, lam('#b4302a')); box(g, 9, 8, 1, 3, 0.15, 12.3, lam('#b4302a'));
      box(g, 10, 3, 1, 11, 7, 12.3, glow('#ff3b30', 0.15, 1.5));
      box(g, 7, 14, 7, 12, 14.35, -2, lam('#e6e8ea')); box(g, 8.5, 1.4, 8.5, 12, 28.35, -2, lam('#c0392b'));
      box(g, 1.2, 5, 1.2, 15, 0.15, 14, lam('#9aa5b0'));
    } else if (k === 'steel') {
      /* 청해제철 종합제철소: 고로·열풍로·굴뚝·제강동·컨베이어 */
      box(g, 86, 1.2, 56, 0, 0.15, 0, lam('#8b8f94'));
      /* 고로(용광로) 본체 */
      cyl(g, 15, 12, -16, 1.3, -2, lam('#5b4a41'));
      cyl(g, 11, 22, -16, 13, -2, lam('#6b5648'));
      cyl(g, 13, 5, -16, 35, -2, lam('#4a3b34'));
      var furnaceTop = cyl(g, 10.5, 2.2, -16, 40, -2, glow('#ff5a16', 0.9, 2.6));
      var furnaceRing = cyl(g, 11.4, 1.4, -16, 22, -2, glow('#ff7b2e', 0.6, 2.2));
      box(g, 8, 7, 8, -16, 0.15, 14, glow('#ff6a1a', 0.4, 1.8)); /* 출선구 불빛 */
      /* 열풍로 4기 */
      for (var st = 0; st < 4; st++) {
        var sxx = 6 + st * 9;
        cyl(g, 4.6, 28, sxx, 0.15, -14, lam('#7c8792'));
        sph(g, 4.6, sxx, 28.6, -14, lam('#8a96a2'));
        cyl(g, 4.8, 1, sxx, 26, -14, glow('#ff8c42', 0.3, 1.4));
      }
      /* 굴뚝 2기 (적백 줄무늬) */
      var chX = [34, 44];
      for (var c2 = 0; c2 < 2; c2++) {
        var cx2 = chX[c2], chH = c2 ? 48 : 58;
        cyl(g, 3.4, chH, cx2, 0.15, -18, lam('#d7dce1'));
        cyl(g, 3.6, 4, cx2, chH * 0.55, -18, lam('#c0392b'));
        cyl(g, 3.6, 3, cx2, chH * 0.82, -18, lam('#c0392b'));
        cyl(g, 3.8, 1.4, cx2, chH + 0.15, -18, glow('#ff4a1a', 0.4, 2.2));
      }
      /* 제강동·압연동 */
      box(g, 44, 15, 26, -6, 0.15, 18, winMat(5));
      box(g, 46, 1.4, 28, -6, 15.15, 18, lam('#4b5560'));
      for (var wv = 0; wv < 4; wv++) box(g, 7, 2.4, 0.6, -22 + wv * 10, 9, 31.2, glow('#ffb347', 0.3, 1.8));
      /* 컨베이어 브리지 */
      var cv = box(g, 40, 3, 4, 12, 22, -6, lam('#6c7783')); cv.rotation.z = 0.22;
      cyl(g, 5.5, 12, -40, 0.15, 16, lam('#a27a4a')); /* 원료 야드 사일로 */
      cyl(g, 5.5, 12, -46, 0.15, 22, lam('#a27a4a'));
    } else if (k === 'shipyard') {
      box(g, 70, 1.5, 44, 0, 0.15, 0, lam('#9aa4ad'));
      /* 건조 중인 선체 */
      var hull = box(g, 54, 10, 18, 0, 1.65, 2, lam('#31558c'));
      var bow = cone(g, 9, 10, 33, 1.65, 2, lam('#31558c')); bow.rotation.z = -Math.PI / 2; bow.scale.set(0.9, 14, 9); bow.rotation.y = 0;
      box(g, 18, 8, 14, -8, 11.65, 2, lam('#e8ecef')); box(g, 20, 1.2, 16, -8, 19.65, 2, lam('#c0392b'));
      /* 골리앗 크레인 */
      box(g, 4, 34, 4, -28, 1.65, -14, lam('#d97a3f')); box(g, 4, 34, 4, 28, 1.65, -14, lam('#d97a3f'));
      box(g, 70, 3.5, 4, 0, 35, -14, lam('#c96b2e'));
      box(g, 4, 12, 4, -2, 22, -14, lam('#3b4857')); box(g, 3, 3, 3, -2, 18, -8, lam('#39424d'));
    } else if (k === 'harbor') {
      /* 청해항: 부두·컨테이너 스택·갠트리 크레인·컨테이너선 */
      box(g, 110, 2.4, 34, 0, 0.15, -2, lam('#9fa9b2'));
      for (var cs = 0; cs < 12; cs++) {
        var cols2 = ['#c0392b', '#2c6fb7', '#2e9d78', '#e0a030', '#6d6a8f', '#d97a3f'];
        var row = cs < 6 ? -1 : 1, idx = cs % 6;
        var bh = 3 + Math.floor(hash(cs * 7) * 3);
        for (var lv = 0; lv < Math.min(bh, 4); lv++) box(g, 11, 2.7, 5.6, -42 + idx * 15 + (lv % 2) * 1.5, 2.65 + lv * 2.75, row * 8, lam(cols2[(cs + lv) % cols2.length]));
      }
      /* 갠트리 크레인 3기 */
      for (var cr = 0; cr < 3; cr++) {
        var crx = -28 + cr * 28, col = cr === 1 ? '#2c6fb7' : '#c0392b';
        box(g, 3, 30, 3, crx - 7, 2.55, -6, lam(col)); box(g, 3, 30, 3, crx + 7, 2.55, -6, lam(col));
        box(g, 20, 2.4, 3, crx, 32.5, -6, lam(col));
        var boom = box(g, 46, 2.2, 3, crx, 34.5, 4, lam(col)); boom.rotation.x = -0.16;
        box(g, 2, 14, 2, crx - 7, 14.5, -6, lam('#3b4857'));
        box(g, 3.5, 2.5, 3.5, crx, 28.8, 8, glow('#ffd88a', 0.15, 1.4));
      }
      /* 접안 컨테이너선 */
      box(g, 96, 8, 18, 0, -0.4, 26, lam('#1d3557'));
      box(g, 98, 1.6, 19, 0, 7.4, 26, lam('#c0392b'));
      box(g, 16, 12, 14, 34, 8.8, 26, lam('#e8ecef')); box(g, 18, 1.4, 16, 34, 20.8, 26, lam('#1c4e80'));
      for (var cb = 0; cb < 8; cb++) {
        var cc = ['#2e9d78', '#e0a030', '#c0392b', '#2c6fb7'][cb % 4];
        box(g, 9, 2.7, 5.8, -34 + cb * 10.5, 9.0, 26 - 4, lam(cc));
        box(g, 9, 2.7, 5.8, -34 + cb * 10.5, 9.0, 26 + 3.5, lam(cc));
        if (cb % 2 === 0) box(g, 9, 2.7, 5.8, -34 + cb * 10.5, 11.7, 26 - 4, lam('#e0a030'));
      }
    } else if (k === 'power') {
      box(g, 46, 1, 36, 0, 0.15, 0, lam('#bfc7cf'));
      for (var tr = 0; tr < 3; tr++) {
        box(g, 11, 7, 8, -14 + tr * 14, 1.15, -4, lam('#7f8d9c'));
        cyl(g, 1.5, 6, -14 + tr * 14, 8.15, -4, lam('#a06a3a'));
        cyl(g, 1.1, 5, -14 + tr * 14, 8.15, 0, lam('#a06a3a'));
      }
      for (var py = 0; py < 2; py++) {
        var px = -18 + py * 36;
        box(g, 2.2, 26, 2.2, px, 0.15, 12, lam('#8b98a5'));
        box(g, 12, 1.2, 1.2, px, 20, 12, lam('#8b98a5')); box(g, 8, 1.2, 1.2, px, 24, 12, lam('#8b98a5'));
        box(g, 1, 1, 1, px - 5, 20.2, 12, glow('#ff3b30', 0.2, 1.8)); box(g, 1, 1, 1, px + 5, 20.2, 12, glow('#ff3b30', 0.2, 1.8));
      }
    } else if (k === 'court') {
      box(g, 48, 4, 36, 0, 0.15, 0, lam('#d9d2c3'));
      box(g, 44, 15, 28, 0, 4.15, 0, winMat(3));
      box(g, 46, 1.4, 30, 0, 19.15, 0, lam('#b8ad99'));
      for (var cl = 0; cl < 6; cl++) cyl(g, 1.6, 15, -17.5 + cl * 7, 4.15, 15, lam('#f1ece0'));
      box(g, 48, 4, 30, 0, 20.5, 0, lam('#e6dfcf'));
      box(g, 40, 3, 22, 0, 24.5, 0, lam('#d5cbb6'));
      cyl(g, 6, 5, 0, 27.5, 0, lam('#c9bda5')); cone(g, 6.4, 5, 0, 32.5, 0, lam('#8a9a76'));
      box(g, 6, 2.2, 0.4, 0, 17.5, 14.3, glow('#1c4e80', 0.12, 1.2));
    } else if (k === 'cityhall') {
      box(g, 72, 2, 54, 0, 0.15, 0, lam('#cfd7df'));
      box(g, 58, 26, 34, 0, 2.15, -4, winMat(0));
      box(g, 61, 2, 37, 0, 28.15, -4, lam('#1c4e80'));
      for (var cc2 = 0; cc2 < 7; cc2++) cyl(g, 1.9, 24, -30 + cc2 * 10, 2.15, 14.5, lam('#f0f3f6'));
      box(g, 64, 3, 6, 0, 25.15, 15, lam('#e3e8ed'));
      /* 중앙 타워 */
      box(g, 18, 14, 18, 0, 30.15, -4, winMat(1));
      box(g, 13, 20, 13, 0, 44.15, -4, winMat(1));
      box(g, 15, 2, 15, 0, 64.15, -4, lam('#1c4e80'));
      var clock = cyl(g, 4.4, 1.2, 0, 58.5, 3.2, glow('#fff2c0', 0.4, 1.8)); clock.rotation.x = Math.PI / 2;
      box(g, 0.7, 12, 0.7, 0, 66.15, -4, lam('#aab4bf'));
      box(g, 6, 3.6, 0.4, 4.4, 73, -4, lam('#e04848'));
      box(g, 30, 3, 1, 0, 6.5, 13.6, glow('#1c4e80', 0.12, 1.2));
      /* 광장 분수 */
      cyl(g, 8, 1, -30, 1.65, 18, lam('#d7dde3')); cyl(g, 6.5, 1.2, -30, 2.65, 18, glow('#7fd0f0', 0.15, 0.8));
    } else if (k === 'plaza') {
      box(g, 78, 0.6, 56, 0, 0.15, 0, lam('#d9d2c2'));
      cyl(g, 11, 1.2, 0, 0.75, 0, lam('#c8bfa9')); cyl(g, 9, 1.4, 0, 1.3, 0, glow('#7fd0f0', 0.12, 0.7));
      box(g, 1, 24, 1, 0, 2.5, -14, lam('#c9d1d9'));
      box(g, 10, 6, 0.4, 5, 21, -14, lam('#2c5aa0'));
      for (var pt = 0; pt < 8; pt++) tree(g, -32 + pt * 9, 24, 0.8);
      box(g, 14, 4, 8, 26, 0.75, -18, lam('#e8e0cf')); box(g, 16, 1, 9.4, 26, 4.75, -18, lam('#d97a3f'));
    } else if (k === 'hospital') {
      box(g, 42, 22, 26, -4, 0.15, 0, winMat(3));
      box(g, 44, 1.4, 28, -4, 22.15, 0, lam('#c04a7a'));
      box(g, 22, 32, 22, 22, 0.15, -2, winMat(3));
      box(g, 24, 1.4, 24, 22, 32.15, -2, lam('#c04a7a'));
      /* 적십자 표식 */
      box(g, 9, 2.4, 0.5, 22, 27, 9.2, glow('#e23b3b', 0.5, 1.6)); box(g, 2.4, 9, 0.5, 22, 23.7, 9.2, glow('#e23b3b', 0.5, 1.6));
      box(g, 18, 4, 1, 22, 4.5, 11.3, glow('#c04a7a', 0.15, 1.2));
      box(g, 1, 6, 1, 36, 0.15, 12, lam('#9aa5b0')); box(g, 6, 2, 0.4, 34, 6.3, 12, lam('#c04a7a'));
    } else if (k === 'towers') {
      tower(g, 24, 46, 24, -20, -4, 0, '#1c4e80');
      tower(g, 26, 66, 26, 4, 2, 1, '#173e66');
      tower(g, 20, 38, 20, 24, -8, 2, '#1c4e80');
      box(g, 30, 14, 20, 0, 0.15, 14, winMat(5));
    } else if (k === 'hq') {
      box(g, 60, 3, 48, 0, 0.15, 0, lam('#c7d0d8'));
      box(g, 28, 26, 28, 0, 3.15, 0, winMat(0));
      box(g, 24, 84, 24, 0, 29.15, 0, winMat(1));
      box(g, 26, 2.4, 26, 0, 60, 0, glow('#4fa8e8', 0.25, 1.6)); /* 해성 밴드 */
      box(g, 18, 14, 18, 0, 113.15, 0, winMat(1));
      box(g, 20, 1.6, 20, 0, 127.15, 0, lam('#1c4e80'));
      box(g, 5, 6, 5, -20, 29.15, 6, lam('#31558c'));
      box(g, 1, 16, 1, 0, 128.75, 0, lam('#9aa5b0'));
      sph(g, 1.6, 0, 145, 0, glow('#ff3b30', 0.4, 2.4));
      box(g, 14, 1, 14, -28, 26, 0, lam('#31558c')); box(g, 12, 1, 12, 28, 26, 0, lam('#31558c'));
    } else if (k === 'mall') {
      box(g, 50, 14, 30, 0, 0.15, 0, winMat(3));
      box(g, 52, 1.6, 32, 0, 14.15, 0, lam('#675ac0'));
      box(g, 22, 4, 0.6, 0, 9, 15.4, glow('#ff7b8a', 0.25, 1.5));
      box(g, 12, 2.4, 0.6, -16, 9.5, 15.4, glow('#ffd88a', 0.25, 1.5)); box(g, 12, 2.4, 0.6, 16, 9.5, 15.4, glow('#8ef0c8', 0.25, 1.5));
    } else if (k === 'park') {
      box(g, 68, 0.7, 46, 0, 0.15, 0, lam('#7fbf7a'));
      box(g, 64, 0.4, 6, 0, 0.75, 0, lam('#d9cfb4'));
      for (var pk = 0; pk < 14; pk++) tree(g, -28 + (pk % 7) * 9.5, (pk < 7 ? -14 : 14) + (hash(pk) - 0.5) * 6, 0.8 + hash(pk + 2) * 0.35);
      cyl(g, 6, 1, 0, 0.85, 0, lam('#cfd6dc')); cyl(g, 4.8, 1.2, 0, 1.5, 0, glow('#7fd0f0', 0.12, 0.7));
    } else if (k === 'library') {
      box(g, 50, 16, 28, 0, 0.15, 0, winMat(3));
      box(g, 52, 2.4, 30, 0, 16.15, 0, lam('#8a6a52'));
      box(g, 30, 5, 20, 0, 18.55, 0, lam('#a58568'));
      box(g, 36, 9, 0.6, 0, 5, 14.2, glow('#ffd88a', 0.2, 1.3));
      box(g, 26, 10, 18, -36, 0.15, 2, winMat(0));
    } else if (k === 'apartments') {
      for (var ap = 0; ap < 4; ap++) {
        var ah = [46, 56, 50, 42][ap];
        tower(g, 15, ah, 15, -33 + ap * 22, 0, 3, '#8a7a6b');
        box(g, 3, 6, 3, -33 + ap * 22, ah + 1.25, -4, lam('#b9c2cb'));
      }
    } else if (k === 'university') {
      box(g, 110, 0.8, 60, 0, 0.15, 0, lam('#b9d6b0'));
      box(g, 58, 18, 22, 0, 0.95, -12, winMat(3));
      box(g, 60, 2, 24, 0, 18.95, -12, lam('#8a5a3a'));
      box(g, 14, 30, 14, 0, 20.95, -12, winMat(3));
      box(g, 16, 2, 16, 0, 50.95, -12, lam('#8a5a3a'));
      var uclock = cyl(g, 3.2, 1, 0, 46, -4.8, glow('#fff2c0', 0.3, 1.6)); uclock.rotation.x = Math.PI / 2;
      cone(g, 9, 10, 0, 52.95, -12, lam('#6a4630'));
      box(g, 26, 14, 20, -40, 0.95, 8, winMat(3)); box(g, 26, 14, 20, 40, 0.95, 8, winMat(3));
      for (var ut = 0; ut < 10; ut++) tree(g, -44 + ut * 9.5, 24, 0.85);
    } else if (k === 'startup') {
      tower(g, 30, 34, 26, -14, 0, 1, '#2e9d78');
      tower(g, 24, 24, 22, 18, -4, 0, '#289a76');
      box(g, 34, 10, 14, 43, 0.15, 8, winMat(5));
      box(g, 26, 1, 18, -14, 35, 0, lam('#289a76'));
      box(g, 1, 8, 1, -30, 0.15, 12, lam('#9aa5b0')); box(g, 7, 2.4, 0.4, -28, 8, 12, lam('#289a76'));
    } else if (k === 'cafes') {
      var cc3 = ['#2e9d78', '#d97a3f', '#3f6d99', '#c4643f', '#8a63c9', '#c99422'];
      for (var cf = 0; cf < 6; cf++) {
        var fx2 = (cf - 2.5) * 10.5;
        tower(g, 9, 7 + (cf % 2) * 2, 10, fx2, 0, 3, '#e6dccb');
        box(g, 10.5, 1, 2.6, fx2, 1.2, 6, lam(cc3[cf]));
        box(g, 7, 1.4, 0.5, fx2, 5.4, 5.3, glow(['#ffd88a', '#ffb3c1', '#9be7c4'][cf % 3], 0.25, 1.5));
        box(g, 4.4, 0.4, 4.4, fx2, 0.5, 10, lam('#f1eadf'));
        box(g, 0.5, 2.4, 0.5, fx2, 0.15, 10, lam('#8a7a6a'));
      }
    } else if (k === 'observatory') {
      cyl(g, 16, 2, 0, 0.15, 0, lam('#b9c2cb'));
      cyl(g, 13, 2, 0, 2.15, 0, lam('#d8dee5'));
      for (var r2 = 0; r2 < 10; r2++) { var an = r2 / 10 * Math.PI * 2; box(g, 0.5, 2.4, 0.5, Math.cos(an) * 12.6, 4.15, Math.sin(an) * 12.6, lam('#8a97a5')); }
      box(g, 8, 3.4, 8, -4, 4.15, -2, lam('#3c66ad'));
      var tel = cyl(g, 1.6, 9, 3, 7, 2, lam('#e8edf2')); tel.rotation.z = 0.9;
      box(g, 12, 0.7, 8, -4, 7.55, -2, lam('#1c4e80'));
      tree(g, 8, -6, 0.9); tree(g, -9, 7, 0.8);
    } else {
      tower(g, 30, 16, 24, 0, 0, 5, '#4b5560');
    }
    return g;
  }

  /* ================= 도시 정적 오브젝트 ================= */
  function buildCity() {
    staticGroup = new THREE.Group(); scene.add(staticGroup);
    /* 바다 */
    var wg = new THREE.PlaneGeometry(2800, 980, 44, 16);
    waterBase = wg.attributes.position.array.slice();
    waterMesh = new THREE.Mesh(wg, new THREE.MeshPhongMaterial({ color: 0x2e86c1, shininess: 70, specular: 0x9fd0f0, flatShading: true }));
    waterMesh.rotation.x = -Math.PI / 2; waterMesh.position.set(0, -0.9, 150 + 490);
    scene.add(waterMesh);
    /* 육지 */
    var land = new THREE.Mesh(new THREE.PlaneGeometry(1900, 500), lam('#9fae9f'));
    land.rotation.x = -Math.PI / 2; land.position.set(0, 0, -320 + 250); scene.add(land);
    /* 구역별 바닥 색 */
    var pads = { songpo: '#d6c59f', haegeum: '#b4bec6', cheonghae: '#bdc7d6', haecheon: '#c2bce0', cheongram: '#b7d1ba' };
    D.DISTRICTS.forEach(function (d) {
      var pw = d.x1 - d.x0;
      var p = new THREE.Mesh(new THREE.PlaneGeometry(pw, 470), lam(pads[d.id] || '#cfd7cf'));
      p.rotation.x = -Math.PI / 2; p.position.set(TX((d.x0 + d.x1) / 2), 0.02, -320 + 235); scene.add(p);
    });
    /* 해변 */
    var beach = new THREE.Mesh(new THREE.PlaneGeometry(420, 26), lam('#ecd9a4'));
    beach.rotation.x = -Math.PI / 2; beach.position.set(TX(250), -0.25, 150); scene.add(beach);
    /* 안벽 */
    box(staticGroup, 1370, 2.6, 4, TX(1015), 1.2, 150, lam('#8e99a3'));
    /* 도로 */
    var roadTex = makeRoadTexture();
    function road(w, d, x, z, rep) {
      var t = roadTex.clone(); t.needsUpdate = true; t.repeat.set(rep, 1);
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: t }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.12, z); staticGroup.add(m); return m;
    }
    road(1740, 18, 0, TZ(D.WORLD.mainY), 26);
    road(1740, 26, 0, TZ(D.WORLD.blvdY), 26);
    D.STREETS.forEach(function (sx) {
      var t = roadTex.clone(); t.needsUpdate = true; t.repeat.set(1, 9);
      var m = new THREE.Mesh(new THREE.PlaneGeometry(11, 470), new THREE.MeshLambertMaterial({ map: t }));
      m.rotation.x = -Math.PI / 2; m.position.set(TX(sx), 0.11, -85); staticGroup.add(m);
    });
    /* 철도 */
    box(staticGroup, 1740, 0.4, 13, 0, 0.1, TZ(D.RAIL.y), lam('#5b6470'));
    box(staticGroup, 1740, 0.5, 0.6, 0, 0.5, TZ(D.RAIL.y) - 2.4, lam('#c9d1d9'));
    box(staticGroup, 1740, 0.5, 0.6, 0, 0.5, TZ(D.RAIL.y) + 2.4, lam('#c9d1d9'));
    box(staticGroup, 1740, 0.5, 0.6, 0, 0.5, TZ(D.RAIL.y) - 4.4, lam('#c9d1d9'));
    box(staticGroup, 1740, 0.5, 0.6, 0, 0.5, TZ(D.RAIL.y) + 4.4, lam('#c9d1d9'));
    /* 지하철 1호선 고가 선로 + 역 마커 */
    var subZ = TZ(D.SUBWAY.y);
    box(staticGroup, 1740, 1.1, 3.2, 0, 5.4, subZ, lam('#0b7fb3'));
    for (var px = -840; px <= 840; px += 84) box(staticGroup, 1.4, 5.4, 1.4, px, 0.15, subZ, lam('#8a97a5'));
    D.SUBWAY.stations.forEach(function (st) {
      box(staticGroup, 26, 0.8, 9, TX(st.x), 4.3, subZ, lam('#d8e3ec'));
      box(staticGroup, 26, 0.5, 1.2, TX(st.x), 6.9, subZ - 4.6, lam('#0b7fb3'));
      box(staticGroup, 1.4, 7, 1.4, TX(st.x) - 12, 4.6, subZ - 4.6, lam('#0b7fb3'));
      box(staticGroup, 1.4, 7, 1.4, TX(st.x) + 12, 4.6, subZ - 4.6, lam('#0b7fb3'));
      var sp = makeTextSprite(st.name, null, 'rgba(11,127,179,0.92)', '#ffffff', null, 44);
      sp.position.set(TX(st.x), 12.5, subZ); sp.userData.smallLabel = true; sp.userData.d = D.districtAtX(st.x).id; labelSprites.push(sp); staticGroup.add(sp);
      box(staticGroup, 5, 1.2, 0.5, TX(st.x), 4.9, subZ + 4.4, glow('#7fe0ff', 0.2, 1.5));
    });
    /* 가로등 */
    var lampMat = glow('#ffe2a0', 0.12, 1.8);
    for (var lx = -800; lx <= 800; lx += 100) {
      [TZ(D.WORLD.mainY) - 9, TZ(D.WORLD.blvdY) - 13, TZ(D.WORLD.blvdY) + 13].forEach(function (lz) {
        box(staticGroup, 0.5, 6, 0.5, lx, 0.15, lz, lam('#3f4a56'));
        sph(staticGroup, 0.9, lx, 6.5, lz, lampMat);
      });
    }
    /* 구역 라벨 */
    D.DISTRICTS.forEach(function (d) {
      var sp = makeTextSprite(d.name, d.tag, 'rgba(255,255,255,0.94)', '#152b41', d.color, 150);
      sp.position.set(TX((d.x0 + d.x1) / 2), 96, TZ(185)); sp.userData.distLabel = true; staticGroup.add(sp);
    });
    /* 구름 */
    var cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    for (var cl = 0; cl < 7; cl++) {
      var cg = new THREE.Group();
      for (var cb2 = 0; cb2 < 3; cb2++) { var m2 = new THREE.Mesh(USPH, cloudMat); m2.scale.set(28 - cb2 * 6, 12 - cb2 * 2, 18); m2.position.set(cb2 * 26 - 26, (cb2 % 2) * 4, (cb2 - 1) * 8); cg.add(m2); }
      cg.position.set(-900 + cl * 290, 190 + (cl % 3) * 26, -420 - (cl % 2) * 120);
      cg.userData.cloud = true; staticGroup.add(cg);
    }
    /* 랜드마크 */
    D.LANDMARKS.forEach(function (lm) {
      var g = buildLandmark(lm);
      g.position.set(TX(lm.x), 0.15, TZ(lm.y));
      g.userData.lm = lm;
      g.traverse(function (o) { if (o.isMesh) { o.userData.lm = lm; } });
      /* 명소 라벨 스프라이트 (작게) */
      var hh = 22;
      if (lm.kind === 'hq') hh = 132; else if (lm.kind === 'cityhall') hh = 78; else if (lm.kind === 'steel') hh = 66; else if (lm.kind === 'towers') hh = 74; else if (lm.kind === 'station_main') hh = 34; else if (lm.kind === 'university') hh = 68; else if (lm.kind === 'hospital') hh = 40; else if (lm.kind === 'apartments') hh = 64; else if (lm.kind === 'harbor') hh = 44; else if (lm.kind === 'lighthouse') hh = 50; else if (lm.kind === 'factory') hh = 46; else if (lm.kind === 'station') hh = 36;
      var lb = makeTextSprite(lm.name, null, 'rgba(20,40,66,0.86)', '#ffffff', null, 46);
      lb.position.set(0, hh, 0); lb.userData.lmLabel = true; lb.userData.d = lm.district; labelSprites.push(lb);
      g.add(lb);
      scene.add(g);
      landmarkGroups.push(g);
      g.traverse(function (o) { if (o.isMesh) pickables.push(o); });
    });
    /* 배경 건물 (스카이라인 밀도) */
    var bIdx = 0;
    function fillerOK(x, z) {
      for (var i = 0; i < D.LANDMARKS.length; i++) {
        var lm = D.LANDMARKS[i];
        if (Math.abs(TX(lm.x) - x) < 40 && Math.abs(TZ(lm.y) - z) < 34) return false;
      }
      if (Math.abs(z - TZ(D.WORLD.mainY)) < 16 || Math.abs(z - TZ(D.WORLD.blvdY)) < 20 || Math.abs(z - TZ(D.RAIL.y)) < 14 || Math.abs(z - TZ(D.SUBWAY.y)) < 9) return false;
      for (var s = 0; s < D.STREETS.length; s++) if (Math.abs(TX(D.STREETS[s]) - x) < 12) return false;
      return true;
    }
    function addFiller(x, z, w, h, d, variant, roofCol) {
      if (!fillerOK(x, z)) return;
      var g = new THREE.Group();
      tower(g, w, h, d, 0, 0, variant, roofCol);
      if (h > 30) box(g, 2, 6, 2, 0, h + 1.4, 0, lam('#9aa5b0'));
      g.position.set(x, 0.15, z); scene.add(g);
    }
    for (var fx = -820; fx <= 820; fx += 40) {
      var di = D.districtAtX(fx + CX);
      var h1 = hash(bIdx * 3 + 1), h2 = hash(bIdx * 3 + 2), h3 = hash(bIdx * 3 + 3);
      var variant = { songpo: 4, haegeum: 5, cheonghae: 0, haecheon: [0, 1, 2][Math.floor(h1 * 3)], cheongram: [3, 1][Math.floor(h1 * 2)] }[di.id];
      var maxH = { songpo: 18, haegeum: 30, cheonghae: 46, haecheon: 122, cheongram: 36 }[di.id];
      var minH = { songpo: 8, haegeum: 12, cheonghae: 18, haecheon: 46, cheongram: 15 }[di.id];
      /* 북쪽 배경 열 */
      addFiller(fx + (h2 - 0.5) * 8, -302 + h3 * 66, 26 + h1 * 10, minH + h2 * (maxH - minH), 22 + h3 * 8, variant, '#3b4857');
      /* 중간 열 (철도~대로 사이) */
      if (h2 > 0.15) addFiller(fx + (h3 - 0.5) * 8, -108 + h1 * 20, 24 + h3 * 8, Math.max(7, minH * 0.8 + h2 * (maxH * 0.82 - minH * 0.8)), 17, variant, '#3b4857');
      /* 해안대로 남측 열 (대로·고가 사이) */
      if (h3 > 0.2) {
        var maxH2 = Math.min(maxH, di.id === 'haecheon' ? 54 : 26);
        addFiller(fx + (h1 - 0.5) * 10, 34 + h2 * 20, 22 + h3 * 8, Math.max(6, minH * 0.65 + h1 * (maxH2 - minH * 0.65)), 15, variant, '#3b4857');
      }
      bIdx++;
    }
    /* 북쪽 구릉 숲 */
    for (var tx = -840; tx <= 840; tx += 20) {
      if (hash(tx * 0.7) > 0.28) {
        var ty = -308 + hash(tx + 11) * 16;
        cone(staticGroup, 4.2 + hash(tx + 3) * 2, 11 + hash(tx + 7) * 6, tx + hash(tx + 5) * 10, 0.15, ty, lam(hash(tx) > 0.5 ? '#235c40' : '#2c6e4c'));
      }
    }
    /* 송포구 해안 소나무 산재 */
    for (var sx2 = -840; sx2 < -530; sx2 += 26) {
      if (hash(sx2) > 0.35) pine(staticGroup, sx2 + hash(sx2 + 5) * 10, 128 + hash(sx2 + 2) * 14, 0.8 + hash(sx2 + 8) * 0.4);
    }
  }

  /* ================= 교통 (차량·긴급차량·열차) ================= */
  function makeCarMesh(v) {
    var g = new THREE.Group();
    if (v.type === 'bus') {
      box(g, 7.6, 2.4, 2.3, 0, 0.5, 0, lam('#2c7fb8')); box(g, 7.2, 0.7, 2.36, 0, 1.6, 0, lam('#e8f0f6'));
      box(g, 6.4, 0.9, 0.2, 0, 2.0, 1.1, lam('#bfe3f5'));
      box(g, 1.2, 0.4, 2.0, 3.4, 3.1, 0, glow('#ffd88a', 0.2, 1.3));
    } else if (v.type === 'taxi') {
      box(g, 3.8, 1.1, 1.85, 0, 0.35, 0, lam('#e2a020'));
      box(g, 2.0, 0.8, 1.6, -0.2, 1.45, 0, lam('#f3c95a'));
      box(g, 0.8, 0.4, 0.8, -0.2, 2.25, 0, glow('#fff2b0', 0.3, 1.4));
    } else {
      box(g, 3.8, 1.0, 1.85, 0, 0.35, 0, lam(v.color || '#e9edf2'));
      box(g, 2.0, 0.75, 1.65, -0.2, 1.35, 0, lam('#2a3542'));
      box(g, 0.3, 0.35, 1.5, 1.9, 0.65, 0, glow('#fff2c0', 0.2, 1.2));
    }
    return g;
  }
  function syncVehicles(t) {
    Map.vehicles.forEach(function (v) {
      if (!v._mesh) { v._mesh = makeCarMesh(v); trafficGroup.add(v._mesh); }
      var lane = v.type === 'bus' ? 3.2 : 2.2;
      var z = v.road === 'blvd' ? TZ(D.WORLD.blvdY) + (v.dir > 0 ? lane : -lane) : TZ(D.WORLD.mainY) + (v.dir > 0 ? lane : -lane);
      v._mesh.position.set(TX(v.x), 0.3, z);
      v._mesh.rotation.y = v.dir > 0 ? 0 : Math.PI;
    });
    /* 없어진 차량 정리 (긴급차량 메쉬는 제외) */
    trafficGroup.children.slice().forEach(function (m) { if (m.userData.em) return; if (!Map.vehicles.some(function (v) { return v._mesh === m; })) trafficGroup.remove(m); });
  }
  function makeEmergMesh(type) {
    var g = new THREE.Group();
    if (type === 'fire') {
      box(g, 8.6, 2.9, 2.5, 0, 0.5, 0, lam('#c0392b')); box(g, 2.6, 1.4, 2.4, 2.8, 1.6, 0, lam('#a52f22'));
      box(g, 3.0, 0.5, 2.0, -1.2, 3.5, 0, glow('#ff4a3a', 0.4, 2.0));
      var bar = box(g, 6.5, 0.5, 0.5, -1.5, 3.2, 0.8, lam('#e8edf2'));
    } else if (type === 'amb') {
      box(g, 4.8, 2.2, 2.2, 0, 0.5, 0, lam('#f1f4f7')); box(g, 4.9, 0.6, 2.24, 0, 1.1, 0, lam('#d0433a'));
      box(g, 0.9, 0.4, 1.6, 0.2, 2.7, 0, glow('#ff3b30', 0.5, 2.2));
    } else {
      box(g, 4.4, 1.1, 1.9, 0, 0.35, 0, lam('#eef1f5')); box(g, 2.2, 0.75, 1.7, -0.2, 1.45, 0, lam('#1f3b73'));
      box(g, 1.1, 0.4, 1.7, -0.1, 2.2, 0, glow('#2f6fff', 0.5, 2.2));
    }
    g._lights = []; g.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive) g._lights.push(o); });
    return g;
  }
  function syncEmerg(t) {
    var sets = [['police', '#1f3b73'], ['fire', '#c0392b'], ['amb', '#d0433a']];
    sets.forEach(function (pair) {
      var type = pair[0], arr = Map.emerg[type];
      arr.forEach(function (v, i) {
        if (!v._mesh) { v._mesh = makeEmergMesh(type); v._mesh.userData.em = true; trafficGroup.add(v._mesh); }
        var lane = 5.2;
        var z = TZ(D.WORLD.blvdY) + (v.dir > 0 ? -lane : lane);
        v._mesh.position.set(TX(v.x), 0.3, z);
        v._mesh.rotation.y = v.dir > 0 ? 0 : Math.PI;
        var blink = Math.sin(t * 14 + v.seed * 7) > 0;
        v._mesh.traverse(function (o) {
          if (o.isMesh && o.material && o.material.emissiveIntensity != null && o.material.emissive && o.material.emissive.getHex() > 0) {
            o.material.emissiveIntensity = (o.material.emissiveIntensity > 0.3 ? (blink ? 2.4 : 0.15) : o.material.emissiveIntensity);
          }
        });
      });
      /* 줄어든 긴급차 메쉬 제거 */
      trafficGroup.children.slice().forEach(function (m) {
        if (m.userData.emType === type) return;
        if (m._emType === type && !arr.some(function (v) { return v._mesh === m; })) trafficGroup.remove(m);
      });
    });
  }
  function buildTrains() {
    trainGroup = new THREE.Group(); scene.add(trainGroup);
    /* 지하철 3량 */
    var sub = new THREE.Group();
    for (var i = 0; i < 3; i++) {
      box(sub, 9.5, 2.7, 3.0, (i - 1) * 10.2, 0, 0, lam(i === 1 ? '#0b7fb3' : '#1f9ad1'));
      box(sub, 9.0, 0.6, 0.2, (i - 1) * 10.2, 1.4, 1.5, glow('#d8f4ff', 0.35, 1.5));
      box(sub, 9.0, 0.6, 0.2, (i - 1) * 10.2, 1.4, -1.5, glow('#d8f4ff', 0.35, 1.5));
    }
    Map.subTrain._mesh = sub; trainGroup.add(sub);
    /* KTX 여객열차 */
    var ktx = new THREE.Group();
    box(ktx, 13, 3.3, 3.2, 0, 0.2, 0, lam('#2f6db3'));
    box(ktx, 11, 0.8, 3.24, 0, 2.4, 0, lam('#e8eef5'));
    for (var j = 1; j <= 3; j++) { box(ktx, 12.5, 3.1, 3.2, j * 13.4, 0.2, 0, lam(j % 2 ? '#e9eff5' : '#2f6db3')); box(ktx, 11.8, 0.7, 3.24, j * 13.4, 2.6, 0, lam(j % 2 ? '#2f6db3' : '#e8eef5')); }
    Map.railTrains[0]._mesh = ktx; trainGroup.add(ktx);
    /* 해성그룹 화물열차 */
    var fh = new THREE.Group();
    box(fh, 11, 3.2, 3.2, 0, 0.2, 0, lam('#31558c')); box(fh, 12, 0.9, 3.25, 0, 3.2, 0, lam('#e8eef5'));
    for (var c = 1; c <= 6; c++) {
      box(fh, 12.4, 1.2, 3.2, c * 13.4, 0.4, 0, lam('#4a5560'));
      box(fh, 11.4, 2.5, 2.9, c * 13.4, 1.6, 0, lam(['#2e9d78', '#e0a030', '#c0392b', '#2c6fb7'][c % 4]));
    }
    Map.railTrains[1]._mesh = fh; trainGroup.add(fh);
    /* 청해제철 원료 화물열차 */
    var fs2 = new THREE.Group();
    box(fs2, 11, 3.2, 3.2, 0, 0.2, 0, lam('#b4552a')); box(fs2, 12, 0.9, 3.25, 0, 3.2, 0, lam('#3a3a3a'));
    for (var o = 1; o <= 5; o++) {
      box(fs2, 12, 1.3, 3.2, o * 13.4, 0.4, 0, lam('#3d454e'));
      box(fs2, 10.8, 1.9, 2.8, o * 13.4, 1.7, 0, o % 2 ? glow('#b4552a', 0.2, 0.7) : lam('#5a3a2a'));
    }
    Map.railTrains[2]._mesh = fs2; trainGroup.add(fs2);
  }
  function syncTrains() {
    Map.subTrain._mesh.position.set(TX(Map.subTrain.x), 6.6, TZ(D.SUBWAY.y));
    Map.subTrain._mesh.rotation.y = Map.subTrain.dir > 0 ? 0 : Math.PI;
    Map.railTrains.forEach(function (tr) {
      if (!tr._mesh) return;
      tr._mesh.visible = !(tr.kind === 'freightS' && CH.Sim.state.events.steel_strike);
      tr._mesh.position.set(TX(tr.x), 0.9, TZ(D.RAIL.y) + (tr.dir > 0 ? 2.2 : -2.2));
      tr._mesh.rotation.y = tr.dir > 0 ? 0 : Math.PI;
    });
  }
  /* 해상 선박 (연출) */
  var ships = [];
  function buildShips() {
    function ship(len, col, kind) {
      var g = new THREE.Group();
      box(g, len, 4, 11, 0, 0, 0, lam(col));
      box(g, len * 1.04, 1, 11.4, 0, 4, 0, lam('#c0392b'));
      if (kind === 'cargo') {
        for (var i = 0; i < 5; i++) box(g, len * 0.11, 4, 9, -len * 0.3 + i * len * 0.14, 5, 0, lam(['#2e9d78', '#e0a030', '#2c6fb7', '#c0392b'][i % 4]));
        box(g, 8, 10, 9, len * 0.34, 5, 0, lam('#e8ecef'));
      } else if (kind === 'sail') {
        box(g, 1, 15, 1, 0, 4, 0, lam('#e8ecef'));
        var sa = box(g, 0.4, 9, 7, 0, 11, 1, lam('#fff7e8')); sa.rotation.x = 0.15;
      } else {
        box(g, len * 0.3, 8, 8, 0, 4, 0, lam('#f1f4f7')); box(g, len * 0.34, 2, 9, 0, 4, 0, lam('#1c4e80'));
        box(g, len * 0.2, 2, 6, -len * 0.2, 6, 0, glow('#ffd88a', 0.15, 1.3));
      }
      return g;
    }
    var s1 = ship(46, '#1d3557', 'cargo'); s1.position.set(-160, -0.6, 265); ships.push({ g: s1, z: 265, x0: -600, x1: 600, spd: 4.5, ph: 0 });
    var s2 = ship(30, '#31558c', 'ferry'); s2.position.set(240, -0.6, 215); ships.push({ g: s2, z: 215, x0: 700, x1: -700, spd: 6, ph: 2 });
    var s3 = ship(12, '#c96b3a', 'sail'); s3.position.set(-640, -0.6, 190); ships.push({ g: s3, z: 190, x0: -760, x1: -520, spd: 3, ph: 1 });
    var s4 = ship(12, '#3b7d99', 'sail'); s4.position.set(-560, -0.6, 230); ships.push({ g: s4, z: 230, x0: -800, x1: -540, spd: 2.2, ph: 4 });
    ships.forEach(function (s) { scene.add(s.g); });
  }

  /* ================= 시민 캐릭터 ================= */
  Map.buildTokens = function () {
    if (citizenGroup) scene.remove(citizenGroup);
    citizenGroup = new THREE.Group();
    Map.tokens = {};
    (CH.Sim.residents || []).forEach(function (r) {
      var gp = new THREE.Group();
      var body = new THREE.Mesh(UCYL, new THREE.MeshLambertMaterial({ color: new THREE.Color(r.color) }));
      body.scale.set(0.95, 2.5, 0.95); body.position.y = 1.5;
      var head = new THREE.Mesh(USPH, lam('#f3d3b5')); head.scale.set(0.95, 0.95, 0.95); head.position.y = 3.3;
      var disc = new THREE.Mesh(USPH, new THREE.MeshBasicMaterial({ color: new THREE.Color(r.color) })); disc.scale.set(1.9, 0.16, 1.9); disc.position.y = 0.08;
      gp.add(body); gp.add(head); gp.add(disc);
      gp.userData.resId = r.id;
      Map.tokens[r.id] = gp;
      citizenGroup.add(gp);
    });
    scene.add(citizenGroup);
    renderer && (pickables = pickables.filter(function (o) { return o.userData && o.userData.lm; }));
    Object.keys(Map.tokens).forEach(function (id) { citizenGroup.children.forEach(function (gp) { if (gp.userData.resId === id) { gp.children.forEach(function (c) { pickables.push(c); }); } }); });
    if (Map.selectedResident && Map.tokens[Map.selectedResident]) attachRing(Map.tokens[Map.selectedResident]);
  };
  function attachRing(gp) {
    if (!selRing) {
      selRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.6, 26), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      selRing.rotation.x = -Math.PI / 2;
    }
    if (selRing.parent) selRing.parent.remove(selRing);
    selRing.position.set(0, 0.25, 0); gp.add(selRing);
  }
  Map.selectResident = function (id) {
    Map.selectedResident = id;
    var gp = Map.tokens[id];
    if (gp) attachRing(gp);
    var r = CH.Sim.resById(id);
    if (r) CH.emit('residentsel', r);
  };
  Map.clearSelection = function () {
    Map.selectedResident = null;
    if (selRing && selRing.parent) selRing.parent.remove(selRing);
  };
  Map.updatePinActive = function () { };

  /* ================= 카메라 ================= */
  function applyCamera() {
    var cp = Math.cos(camElev), sp = Math.sin(camElev);
    camera.position.set(camTarget.x + camDist * Math.sin(camTheta) * cp, camTarget.y + camDist * sp, camTarget.z + camDist * Math.cos(camTheta) * cp);
    camera.lookAt(camTarget.x, camTarget.y, camTarget.z);
    Map.cam.x = camTarget.x + CX; Map.cam.y = camTarget.z + CZ; Map.cam.z = camTarget.y;
    Map.cam.dist = camDist; Map.cam.scale = 1150 / camDist; Map.cam.theta = camTheta; Map.cam.elev = camElev;
  }
  function viewPose(id) {
    var aspect = Math.max(0.35, Map.W / Map.H);
    var fov = camera.fov * Math.PI / 180, t = Math.tan(fov / 2);
    if (!id) {
      var spanW = 1560, spanH = 780;
      var distW = (spanW / 2) / (t * aspect) * 1.04;
      var distH = (spanH / 2) / t * 1.35;
      var dist = Math.max(distW, distH * 0.78, 480);
      return { x: 0, y: 0, z: -40, dist: dist, theta: 0, elev: 0.68 };
    }
    var d = D.districtById(id), dw = d.x1 - d.x0;
    var distW2 = (dw * 1.12 / 2) / (t * aspect);
    var distH2 = (240 / 2) / t * 1.5;
    var dist2 = clamp(Math.max(distW2, distH2, 190), 190, 2600);
    return { x: TX((d.x0 + d.x1) / 2), y: 8, z: -22, dist: dist2, theta: 0, elev: 0.55 };
  }
  function setPose(p) { camTarget.x = p.x; camTarget.y = p.y; camTarget.z = p.z; camDist = p.dist; camTheta = p.theta; camElev = p.elev; }
  function pose() { return { x: camTarget.x, y: camTarget.y, z: camTarget.z, dist: camDist, theta: camTheta, elev: camElev }; }
  Map.tweenTo = function (to, dur) {
    var from = pose();
    Map.tween = { from: from, to: to, t0: performance.now(), dur: dur || 520 };
  };
  Map.fitAll = function (instant) {
    var to = viewPose(null);
    Map.selectedDistrict = null;
    if (instant) { setPose(to); Map.fitMode = true; Map.tween = null; applyCamera(); return; }
    Map.tweenTo(to, 520); Map.fitMode = false; Map._afterTweenFit = true;
  };
  Map.focusDistrict = function (id, silent) {
    Map.selectedDistrict = id;
    Map._afterTweenFit = false;
    Map.tweenTo(viewPose(id), 560);
    Map.fitMode = false;
    Map.updatePinActive();
    if (!silent) CH.emit('selectdistrict', id);
  };
  Map.zoomBy = function (factor) {
    var to = pose(); to.dist = clamp(to.dist / factor, 120, 3200);
    Map.tweenTo(to, 240); Map.fitMode = false; Map._afterTweenFit = false;
  };
  Map.zoomAt = function (sx, sy, factor) {
    camDist = clamp(camDist / factor, 120, 3200); Map.fitMode = false; Map._afterTweenFit = false;
  };
  Map.project = function (wx, wy) {
    var v = new THREE.Vector3(TX(wx), 3, TZ(wy));
    v.project(camera);
    return { x: (v.x + 1) / 2 * Map.W, y: (1 - v.y) / 2 * Map.H };
  };
  Map.project3 = function (wx, wy, h) {
    var v = new THREE.Vector3(TX(wx), h || 3, TZ(wy));
    v.project(camera);
    return { x: (v.x + 1) / 2 * Map.W, y: (1 - v.y) / 2 * Map.H };
  };
  Map.unproject = function (sx, sy) {
    var ndc = new THREE.Vector2((sx / Map.W) * 2 - 1, -(sy / Map.H) * 2 + 1);
    var rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera);
    var out = { x: CX, y: CZ };
    if (Math.abs(rc.ray.direction.y) > 1e-4) {
      var t = -rc.ray.origin.y / rc.ray.direction.y;
      var p = rc.ray.origin.clone().add(rc.ray.direction.clone().multiplyScalar(t));
      out.x = p.x + CX; out.y = p.z + CZ;
    }
    return out;
  };

  /* ================= 포인터 상호작용 ================= */
  var pointers = {}, drag = null;
  Map.onDown = function (e) {
    if (!stageEl || !stageEl.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.map-card-panel, .map-legend, .map-toolbar')) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var keys = Object.keys(pointers);
    if (keys.length === 1) {
      drag = { sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, t0: performance.now(), moved: false, pan: e.button === 2 || e.shiftKey, pinch: 0, cx: e.clientX, cy: e.clientY };
      Map.tween = null; Map._afterTweenFit = false; Map.fitMode = false;
    } else if (keys.length === 2) {
      var a = pointers[keys[0]], b = pointers[keys[1]];
      drag.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      drag.cx = (a.x + b.x) / 2; drag.cy = (a.y + b.y) / 2;
      drag.moved = true;
    }
  };
  Map.onMove = function (e) {
    if (!pointers[e.pointerId] || !drag) return;
    pointers[e.pointerId].x = e.clientX; pointers[e.pointerId].y = e.clientY;
    var keys = Object.keys(pointers);
    if (keys.length >= 2) {
      var a = pointers[keys[0]], b = pointers[keys[1]];
      var nd = Math.hypot(a.x - b.x, a.y - b.y);
      if (drag.pinch > 0) camDist = clamp(camDist * (drag.pinch / Math.max(10, nd)), 120, 3200);
      drag.pinch = nd;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      panBy(mx - drag.cx, my - drag.cy); drag.cx = mx; drag.cy = my;
      return;
    }
    var dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
    drag.lx = e.clientX; drag.ly = e.clientY;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
    if (!drag.moved) return;
    if (drag.pan) panBy(dx, dy);
    else {
      camTheta -= dx * 0.006;
      camElev = clamp(camElev + dy * 0.004, 0.16, 1.35);
    }
  };
  function panBy(dx, dy) {
    var k = camDist * 0.0016;
    var rx = Math.cos(camTheta), rz = -Math.sin(camTheta);
    var fx = -Math.sin(camTheta), fz = -Math.cos(camTheta);
    camTarget.x = clamp(camTarget.x - rx * dx * k - fx * dy * k, -950, 950);
    camTarget.z = clamp(camTarget.z - rz * dx * k - fz * dy * k, -360, 240);
  }
  Map.onUp = function (e) {
    if (!pointers[e.pointerId]) return;
    delete pointers[e.pointerId];
    if (!drag) return;
    if (Object.keys(pointers).length > 0) { drag.pinch = 0; return; }
    var d = drag; drag = null;
    if (d.moved) return;
    if (e.target.closest && e.target.closest('.map-card-panel, .map-legend, .map-toolbar')) return;
    var rect = stageEl.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
    handleClick(e.clientX - rect.left, e.clientY - rect.top);
  };
  function pickAt(sx, sy) {
    var ndc = new THREE.Vector2((sx / Map.W) * 2 - 1, -(sy / Map.H) * 2 + 1);
    var rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera);
    var hits = rc.intersectObjects(pickables, false);
    for (var i = 0; i < hits.length; i++) {
      var cur = hits[i].object;
      while (cur) {
        if (cur.userData && cur.userData.resId) return { type: 'res', id: cur.userData.resId, d: hits[i].distance };
        if (cur.userData && cur.userData.lm) return { type: 'lm', id: cur.userData.lm.id, d: hits[i].distance };
        cur = cur.parent;
      }
    }
    return null;
  }
  Map.pickAt = pickAt;
  function nearestResident(sx, sy, radius) {
    var res = CH.Sim.residents || [], best = null, bd = radius;
    for (var i = 0; i < res.length; i++) {
      var rp = Map.project(res[i].pos.x, res[i].pos.y);
      var dd = Math.hypot(rp.x - sx, rp.y - sy);
      if (dd < bd) { bd = dd; best = res[i]; }
    }
    return best;
  }
  function handleClick(sx, sy) {
    var hit = pickAt(sx, sy);
    if (hit) {
      if (hit.type === 'res') { Map.selectResident(hit.id); return; }
      /* 건물 위에 시민이 바로 앞에 서 있으면 시민 선택 */
      var nearR = nearestResident(sx, sy, 5);
      if (nearR) { Map.selectResident(nearR.id); return; }
      var lm = D.LANDMARKS.filter(function (l) { return l.id === hit.id; })[0];
      if (lm) CH.emit('selectlandmark', lm);
      return;
    }
    /* 2D 근접 히트 (멀리서 볼 때 작은 시민·건물도 선택되도록) */
    var bestR = nearestResident(sx, sy, 10);
    if (bestR) { Map.selectResident(bestR.id); return; }
    var bestL = null, bl = 16;
    for (var j = 0; j < D.LANDMARKS.length; j++) {
      var lp = Map.project(D.LANDMARKS[j].x, D.LANDMARKS[j].y);
      var dl = Math.hypot(lp.x - sx, lp.y - sy);
      if (dl < bl) { bl = dl; bestL = D.LANDMARKS[j]; }
    }
    if (bestL) { CH.emit('selectlandmark', bestL); return; }
    var wp = Map.unproject(sx, sy);
    if (wp.y > D.WORLD.shoreY || wp.y < 0 || wp.x < 0 || wp.x > W0) return;
    var dist = D.districtAtX(wp.x);
    Map.focusDistrict(dist.id);
    Map.selectDistrictByClick = dist.id;
  }
  Map.onWheel = function (e) {
    if (e.target.closest && e.target.closest('.map-card-panel')) return;
    e.preventDefault();
    camDist = clamp(camDist * Math.exp(e.deltaY * 0.0011), 120, 3200);
    Map.fitMode = false; Map._afterTweenFit = false; Map.tween = null;
  };
  Map.onContext = function (e) { e.preventDefault(); };

  /* ================= 하늘·조명 ================= */
  Map.lightInfo = function (hour, weather) {
    var night = 0, dusk = 0;
    if (hour >= 20 || hour < 5) night = 1;
    else if (hour >= 18) night = (hour - 18) / 2;
    else if (hour < 7) night = 1 - (hour - 5) / 2;
    if (hour >= 17 && hour < 19.5) dusk = Math.sin((hour - 17) / 2.5 * Math.PI);
    if (weather === '흐림' || weather === '비' || weather === '태풍') night = Math.min(1, night * 1.15 + 0.12);
    return { night: clamp(night, 0, 1), dusk: clamp(dusk, 0, 1) };
  };
  var C_DAY = new THREE.Color('#82c6ee'), C_DUSK = new THREE.Color('#f28a55'), C_NIGHT = new THREE.Color('#0a1734');
  var C_WATER_DAY = new THREE.Color('#2f86c4'), C_WATER_DUSK = new THREE.Color('#cf6a4e'), C_WATER_NIGHT = new THREE.Color('#0b1c36');
  var C_SUN_DAY = new THREE.Color('#fff4e0'), C_SUN_DUSK = new THREE.Color('#ff9a55'), C_SUN_NIGHT = new THREE.Color('#9fb6ff');
  var tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
  function applyLighting(hour, weather, ev, t) {
    var li = Map.lightInfo(hour, weather);
    var night = li.night, dusk = li.dusk;
    var dayK = 1 - night;
    tmpC.copy(C_NIGHT).lerp(C_DAY, dayK).lerp(C_DUSK, dusk * 0.72);
    if (weather === '비' || weather === '태풍') tmpC.lerp(new THREE.Color('#556270'), 0.42);
    else if (weather === '흐림') tmpC.lerp(new THREE.Color('#8a97a6'), 0.3);
    scene.background = tmpC.clone();
    if (fog) fog.color.copy(tmpC);
    /* 태양/달 */
    if (hour >= 5 && hour < 20) {
      var a = (hour - 6) / 12 * Math.PI;
      sun.position.set(Math.cos(a) * 900, Math.max(120, Math.sin(a) * 1000 + 160), 520);
    } else sun.position.set(420, 760, 360);
    tmpC2.copy(C_SUN_DAY).lerp(C_SUN_DUSK, dusk);
    if (night > 0.6) tmpC2.lerp(C_SUN_NIGHT, (night - 0.6) / 0.4);
    sun.color.copy(tmpC2);
    sun.intensity = 0.28 + dayK * 1.05;
    hemi.intensity = 0.32 + dayK * 0.55;
    hemi.color.copy(tmpC); hemi.groundColor.set('#3a424c');
    /* 바다 */
    tmpC2.copy(C_WATER_NIGHT).lerp(C_WATER_DAY, dayK).lerp(C_WATER_DUSK, dusk * 0.6);
    waterMesh.material.color.copy(tmpC2);
    /* 건물 창문 불빛 */
    var glowI = 0.04 + night * 1.35;
    for (var i = 0; i < glowMats.length; i++) glowMats[i].emissiveIntensity = glowI;
    for (var j = 0; j < nightMats.length; j++) { var nm = nightMats[j]; nm.m.emissiveIntensity = nm.day + (nm.night - nm.day) * night; }
    /* 제철소 불빛 (밤에 더 붉게) */
    furnaceMatBoost(night, t);
    /* 화재 이벤트 불빛 */
    if (fireLight) {
      fireLight.visible = !!ev.fire;
      if (ev.fire) fireLight.intensity = 2.2 + Math.sin(t * 18) * 0.9 + Math.random() * 0.5;
    }
    Map._night = night;
    return li;
  }
  var furnaceMats = [];
  function furnaceMatBoost(night, t) {
    for (var i = 0; i < furnaceMats.length; i++) furnaceMats[i].emissiveIntensity = 0.7 + night * 1.3 + Math.sin(t * 2.2 + i) * 0.18;
  }

  /* ================= 초기화 ================= */
  Map.init = function (stage, card) {
    Map.stage = stage; Map.card = card; stageEl = stage;
    UBOX = new THREE.BoxGeometry(1, 1, 1);
    UCYL = new THREE.CylinderGeometry(0.92, 1, 1, 12);
    USPH = new THREE.SphereGeometry(1, 10, 7);
    UCONE = new THREE.ConeGeometry(1, 1, 10);
    WS = [
      makeWindowSet({ base: '#2c4767', glass: '#5f8fbd', lit: 0.36, cols: 6, rows: 14, seed: 11 }),
      makeWindowSet({ base: '#1f4c60', glass: '#78c4dc', lit: 0.40, cols: 6, rows: 14, seed: 23 }),
      makeWindowSet({ base: '#3a3a6a', glass: '#9c9ee2', lit: 0.34, cols: 5, rows: 14, seed: 37 }),
      makeWindowSet({ base: '#ded5c2', glass: '#60809c', lit: 0.30, cols: 5, rows: 10, seed: 41 }),
      makeWindowSet({ base: '#b98362', glass: '#587792', lit: 0.36, cols: 5, rows: 8, seed: 53 }),
      makeWindowSet({ base: '#8493a3', glass: '#456079', lit: 0.26, cols: 6, rows: 8, seed: 67 })
    ];
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      stage.innerHTML = '<div style="padding:24px;text-align:center;font-weight:700;color:#25405d">이 브라우저에서는 3D 지도(WebGL)를 표시할 수 없습니다.</div>';
      Map.ready = false; return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    Map.canvas = renderer.domElement; Map.canvas.className = 'map-canvas';
    stage.insertBefore(Map.canvas, stage.firstChild);
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#82c6ee');
    scene.fog = fog = new THREE.Fog('#82c6ee', 900, 3600);
    camera = new THREE.PerspectiveCamera(42, 1, 2, 9000);
    hemi = new THREE.HemisphereLight(0xbfe3ff, 0x3a424c, 0.75); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff4e0, 1.2); sun.position.set(-400, 800, 520); scene.add(sun);
    fireLight = new THREE.PointLight(0xff5a1a, 0, 320, 1.4); fireLight.position.set(TX(430), 26, TZ(260)); scene.add(fireLight);
    trafficGroup = new THREE.Group(); scene.add(trafficGroup);
    buildCity();
    buildShips();
    Map.initTrainsState();
    Map.buildTokens();
    Map.resize();
    if (window.innerWidth <= 760) {
      var d = D.districtById('cheonghae');
      Map.selectedDistrict = null;
      setPose(viewPose('cheonghae')); Map.fitMode = false; Map.tween = null;
    } else {
      Map.fitAll(true);
    }
    applyCamera();
    /* 포인터·휠 */
    window.addEventListener('pointerdown', Map.onDown);
    window.addEventListener('pointermove', Map.onMove);
    window.addEventListener('pointerup', Map.onUp);
    window.addEventListener('pointercancel', Map.onUp);
    stage.addEventListener('wheel', Map.onWheel, { passive: false });
    stage.addEventListener('contextmenu', Map.onContext);
    if (window.ResizeObserver) { Map._ro = new ResizeObserver(function () { Map.resize(); }); Map._ro.observe(stage); }
    else window.addEventListener('resize', function () { Map.resize(); });
    Map.ready = true;
    Map.frame(0);
  };
  Map.initTrainsState = function () {
    Map.subTrain = { x: 165, dir: 1, pauseT: 1.0, nextIdx: 1 };
    Map.railTrains = [
      { kind: 'ktx', x: -60, dir: 1, pauseT: 0, stationIdx: 0, speed: 150 },
      { kind: 'freightH', x: 1700, dir: -1, pauseT: 0, stationIdx: 1, speed: 95 },
      { kind: 'freightS', x: 860, dir: -1, pauseT: 2.5, stationIdx: 0, speed: 80 }
    ];
    buildTrains();
  };
  Map.resize = function () {
    if (!stageEl || !renderer) return;
    var r = stageEl.getBoundingClientRect();
    Map.W = Math.max(60, Math.round(r.width)); Map.H = Math.max(60, Math.round(r.height));
    renderer.setSize(Map.W, Map.H, false);
    Map.canvas.style.width = Map.W + 'px'; Map.canvas.style.height = Map.H + 'px';
    camera.aspect = Map.W / Map.H; camera.updateProjectionMatrix();
    if (Map.fitMode) { setPose(viewPose(null)); applyCamera(); }
  };

  /* ================= 열차·차량 시뮬 (기존 로직 유지) ================= */
  Map.updateTrains = function (dtm, t) {
    var s = CH.Sim.state, ev = s.events;
    var st = D.SUBWAY.stations, sub = Map.subTrain;
    if (sub.pauseT > 0) sub.pauseT -= dtm;
    else {
      var spd = (ev.subway_delay ? 18 : 44);
      var nx = sub.x + sub.dir * spd * dtm;
      var stn = st[sub.nextIdx];
      if (sub.dir > 0 && nx >= stn.x) { sub.x = stn.x; sub.pauseT = ev.subway_delay ? 3.5 : 1.4; sub.nextIdx++; if (sub.nextIdx >= st.length) { sub.nextIdx = st.length - 2; sub.dir = -1; } }
      else if (sub.dir < 0 && nx <= stn.x) { sub.x = stn.x; sub.pauseT = ev.subway_delay ? 3.5 : 1.4; sub.nextIdx--; if (sub.nextIdx < 0) { sub.nextIdx = 1; sub.dir = 1; } }
      else sub.x = nx;
    }
    var railSt = D.RAIL.stations;
    Map.railTrains.forEach(function (tr) {
      if (tr.kind === 'freightS' && ev.steel_strike) return;
      if (tr.pauseT > 0) { tr.pauseT -= dtm; return; }
      var spd2 = tr.speed * (tr.kind === 'freightS' && ev.steel_boost ? 1.35 : 1);
      var nx2 = tr.x + tr.dir * spd2 * dtm;
      var stn2 = railSt[tr.stationIdx];
      if (tr.dir > 0 && nx2 >= stn2.x && tr.x < stn2.x - 0.01) {
        tr.x = stn2.x; tr.pauseT = tr.kind === 'ktx' ? 2.4 : 1.8;
        if (tr.stationIdx < railSt.length - 1) tr.stationIdx++; else { tr.dir = -1; tr.stationIdx = 0; }
      } else if (tr.dir < 0 && nx2 <= stn2.x && tr.x > stn2.x + 0.01) {
        tr.x = stn2.x; tr.pauseT = tr.kind === 'ktx' ? 2.4 : 1.8;
        if (tr.stationIdx > 0) tr.stationIdx--; else { tr.dir = 1; tr.stationIdx = railSt.length - 1; }
      } else tr.x = nx2;
      if (tr.kind === 'freightS') tr.x = clamp(tr.x, 505, 860);
    });
  };
  var CAR_COLORS = ['#e9edf2', '#5a7fb5', '#c95b4a', '#4f7d62', '#8b8f98', '#d9a441', '#6d6a8f', '#3e5568'];
  Map.updateTraffic = function (dtm, t) {
    var s = CH.Sim.state, p = s.policies, ev = s.events;
    var rush = CH.Sim.isRushHour(CH.Sim.gameTime().hour);
    var cong = CH.Sim.trafficCongestion();
    var want = {
      car: 8 + ((rush || cong > 58) ? 6 : 0) + (ev.steel_boost ? 2 : 0) + (ev.factory ? 1 : 0),
      bus: 3 + (p.busMore ? 2 : 0) + (p.freeTransit ? 1 : 0),
      taxi: 3 + (ev.taxi_refuse ? 1 : 0)
    };
    ['car', 'bus', 'taxi'].forEach(function (type) {
      var cur = Map.vehicles.filter(function (v) { return v.type === type; });
      while (cur.length < want[type]) {
        var v = { type: type, color: pick(CAR_COLORS), road: Math.random() < 0.55 ? 'blvd' : 'main', dir: Math.random() < 0.5 ? 1 : -1, x: rnd(-120, 1700), off: 0 };
        Map.vehicles.push(v); cur.push(v);
      }
      while (cur.length > want[type]) { var rm = cur.pop(); if (rm._mesh) trafficGroup.remove(rm._mesh); Map.vehicles.splice(Map.vehicles.indexOf(rm), 1); }
    });
    var factor = clamp(1.12 - cong * 0.0078, 0.28, 1.05);
    Map.vehicles.forEach(function (v) {
      var base = v.type === 'bus' ? 38 : v.type === 'taxi' ? 50 : 46;
      v.x += v.dir * base * factor * dtm;
      if (v.x > 1780) { v.x = -70; v.road = Math.random() < 0.55 ? 'blvd' : 'main'; v.dir = Math.random() < 0.5 ? 1 : -1; v.color = pick(CAR_COLORS); if (v._mesh && v.type === 'car') trafficGroup.remove(v._mesh), v._mesh = null; }
      if (v.x < -70) { v.x = 1780; v.road = Math.random() < 0.55 ? 'blvd' : 'main'; v.dir = Math.random() < 0.5 ? 1 : -1; }
    });
  };
  Map.updateEmerg = function (dtm, t) {
    var need = CH.Sim.getDispatches();
    var sets = [['police', need.police], ['fire', need.fire], ['amb', need.ambulance]];
    sets.forEach(function (pair) {
      var type = pair[0], list = pair[1] || [], arr = Map.emerg[type];
      while (arr.length < list.length) arr.push({ x: -60, dir: 1, targetX: list[arr.length].targetX, state: 'to', dwell: 0, seed: Math.random() * 10 });
      while (arr.length > list.length) { var rm = arr.pop(); if (rm._mesh) trafficGroup.remove(rm._mesh); }
      arr.forEach(function (v, i) {
        var tgt = list[i] ? list[i].targetX : null;
        v.targetX = tgt;
        var aim = tgt != null ? tgt : (v.patrolX != null ? v.patrolX : (v.patrolX = rnd(200, 1500)));
        if (v.state === 'dwell') {
          v.dwell -= dtm;
          if (v.dwell <= 0) { v.state = 'to'; if (v.targetX != null) v.patrolX = rnd(180, 1520); else v.patrolX = rnd(150, 1550); }
          return;
        }
        var spd = 64 * clamp(1.2 - CH.Sim.trafficCongestion() * 0.0025, 0.7, 1.2) * dtm;
        var diff = aim - v.x;
        if (Math.abs(diff) < 3) {
          v.x = aim;
          if (v.targetX != null) { v.state = 'dwell'; v.dwell = 6.5; }
          else v.patrolX = rnd(150, 1550);
        } else v.x += Math.sign(diff) * Math.min(spd, Math.abs(diff));
        v.dir = diff >= 0 ? 1 : -1;
      });
    });
  };

  /* ================= 메인 프레임 ================= */
  Map.frame = function (dtReal) {
    if (!Map.ready) return;
    var t = performance.now() / 1000;
    var s = CH.Sim.state; if (!s) return;
    var sp = s.speed, dtm = dtReal * sp;
    var g = CH.Sim.gameTime();
    /* 카메라 트윈 */
    if (Map.tween) {
      var tw = Map.tween, k = clamp((performance.now() - tw.t0) / tw.dur, 0, 1);
      var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      camTarget.x = tw.from.x + (tw.to.x - tw.from.x) * e;
      camTarget.y = tw.from.y + (tw.to.y - tw.from.y) * e;
      camTarget.z = tw.from.z + (tw.to.z - tw.from.z) * e;
      camDist = tw.from.dist + (tw.to.dist - tw.from.dist) * e;
      camTheta = tw.from.theta + (tw.to.theta - tw.from.theta) * e;
      camElev = tw.from.elev + (tw.to.elev - tw.from.elev) * e;
      if (k >= 1) { Map.tween = null; if (Map._afterTweenFit) { Map.fitMode = true; Map._afterTweenFit = false; } }
    }
    updateWorldAnim(t, g, s, dtReal, dtm);
    applyCamera();
    renderer.render(scene, camera);
  };
  function updateWorldAnim(t, g, s, dtReal, dtm) {
    var ev = s.events;
    applyLighting(g.hour, s.weather.type, ev, t);
    /* 바다 물결 */
    var pos = waterMesh.geometry.attributes.position, arr = pos.array;
    for (var i = 0; i < pos.count; i++) {
      var x = waterBase[i * 3], y = waterBase[i * 3 + 1];
      arr[i * 3 + 2] = Math.sin(x * 0.018 + t * 1.1) * 0.55 + Math.cos(y * 0.024 + t * 0.75) * 0.4;
    }
    pos.needsUpdate = true;
    /* 운행 */
    Map.updateTrains(dtm, t);
    Map.updateTraffic(dtm, t);
    Map.updateEmerg(dtm, t);
    syncTrains();
    syncVehicles(t);
    syncEmerg(t);
    /* 선박 */
    ships.forEach(function (sh) {
      var span = sh.x1 - sh.x0;
      var p = ((t * sh.spd + sh.ph * 120) % Math.abs(span));
      var x = span > 0 ? sh.x0 + p : sh.x0 - p;
      sh.g.position.x = x;
      sh.g.position.y = -0.6 + Math.sin(t * 1.4 + sh.ph) * 0.35;
      sh.g.rotation.z = Math.sin(t * 1.1 + sh.ph) * 0.03;
      sh.g.rotation.y = span > 0 ? 0 : Math.PI;
    });
    /* 구름 */
    staticGroup.children.forEach(function (c) {
      if (c.userData.cloud) { c.position.x += dtReal * 3; if (c.position.x > 1100) c.position.x = -1100; }
    });
    /* 라벨 표시 제어: 구역 선택 시 해당 구역 라벨만, 전체 보기에서는 가까이 확대했을 때만 */
    for (var li = 0; li < labelSprites.length; li++) {
      var ls = labelSprites[li];
      ls.visible = Map.selectedDistrict ? (ls.userData.d === Map.selectedDistrict) : (camDist < 560);
    }
    for (var di2 = 0; di2 < staticGroup.children.length; di2++) {
      var ch = staticGroup.children[di2];
      if (ch.userData && ch.userData.distLabel) ch.visible = !Map.selectedDistrict;
    }
    /* 시민 */
    var res = CH.Sim.residents || [];
    for (var r = 0; r < res.length; r++) {
      var rs = res[r], gp = Map.tokens[rs.id]; if (!gp) continue;
      var sel = Map.selectedResident === rs.id;
      var sleeping = rs.status === 'sleep';
      var bob = rs.status === 'move' ? Math.abs(Math.sin(t * 8 + rs.idx)) * 0.5 : 0;
      gp.position.set(TX(rs.pos.x), 0.55 + bob, TZ(rs.pos.y));
      var ksc = clamp(camDist / 440, 1, 1.9);
      var sc = ksc * (sel ? 1.45 : sleeping ? 0.55 : 1);
      gp.scale.set(sc, sc, sc);
      gp.rotation.y = rs.status === 'move' ? Math.sin(t * 4 + rs.idx) * 0.25 : 0;
    }
  }

})(window.CH);
