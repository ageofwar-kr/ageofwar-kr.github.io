/* ============================================================================
 * 레일D v1.0 — world.js
 * 3D 야간 복선(4레일) 노선 · 절차적 텍스처 · 도시/역/고가교/터널/건널목 · 스파크
 * (모든 디자인·텍스처·구조는 오리지널 절차 생성물)
 * ==========================================================================*/
(function () {
  'use strict';

  var RailDWorld = {};

  /* ------------------------------------------------------------------ *
   * 1. 노선 정의 (폐곡선 1랩 ≈ 3.8km)
   *    S: 직선 [len, y0, y1]  /  A: 원호 [R, deg, dir(+1 좌회전 / -1 우회전), y0, y1]
   * ------------------------------------------------------------------ */
  var SEGS = [
    ['S', 300.00, 0, 0, 'main'],        // 0  메인 직선 (스테이션·출발선)
    ['A', 360.00, 40, +1, 0, 0, 'gentle1'],
    ['S', 30.00, 0, 0, 's3'],
    ['A', 300.00, 35, +1, 0, 0, 'med1'],
    ['S', 20.00, 0, 0, 's5'],
    ['A', 120.00, 70, -1, 0, 0, 'sharpR'],  // 급커브 ① 우 (S자 진입)
    ['S', 36.00, 0, 0, 'chicane'],
    ['A', 115.00, 78, +1, 0, 0, 'sharpL'],  // 급커브 ② 좌 (S자 탈출)
    ['S', 50.00, 0, 0, 's9'],
    ['A', 270.00, 32, +1, 0, 0, 'med2'],
    ['S', 120.00, 0, 7.5, 'ramp'],          // 고가교 램프
    ['A', 380.00, 45, +1, 7.5, 7.5, 'bridge'],
    ['S', 140.00, 7.5, 0, 'desc'],
    ['A', 600.00, 20, +1, 0, 0, 'tun1'],
    ['S', 140.00, 0, 0, 'tun2'],
    ['A', 380.00, 20, +1, 0, 0, 'tun3'],
    ['S', 264.98, 0, 0, 'crossing'],
    ['A', 300.00, 40, +1, 0, 0, 'med3'],
    ['A', 150.00, 52, +1, 0, 0, 'hairpin'], // 급커브 ③ 헤어핀
    ['S', 566.35, 0, 0, 's20'],
    ['A', 260.00, 43, +1, 0, 0, 'med4'],
    ['A', 140.00, 25, +1, 0, 0, 'last']     // 급커브 ④ 마지막 코너
  ];

  var LANE = 2.0;            // 복선 선로 중심 오프셋 (±)
  var RAIL_GAUGE_HALF = 0.72; // 선로당 레일 반폭
  var SHARP_K = 1 / 172;      // 급커브 판정 (R ≲ 172m)
  var MED_K = 1 / 335;        // 보통 커브 판정

  function buildTrack(THREE) {
    var x = 0, z = 0, th = 0, sAcc = 0;
    var ctrl = [], marks = [];
    for (var i = 0; i < SEGS.length; i++) {
      var g = SEGS[i];
      var name = g[g.length - 1];
      var s0 = sAcc;
      if (g[0] === 'S') {
        var Ls = g[1], y0 = g[2], y1 = g[3];
        var n = Math.max(1, Math.ceil(Ls / 9));
        for (var k = 0; k < n; k++) {
          var t = k / n;
          ctrl.push(new THREE.Vector3(x + Math.cos(th) * Ls * t, y0 + (y1 - y0) * t, z + Math.sin(th) * Ls * t));
        }
        x += Math.cos(th) * Ls; z += Math.sin(th) * Ls; sAcc += Ls;
      } else {
        var R = g[1], deg = g[2], dir = g[3], ay0 = g[4], ay1 = g[5];
        var La = R * deg * Math.PI / 180;
        var n2 = Math.max(2, Math.ceil(La / 9));
        var a0 = th;
        var nx = -Math.sin(a0), nz = Math.cos(a0);
        var cx = x + dir * R * nx, cz = z + dir * R * nz;
        for (var k2 = 0; k2 < n2; k2++) {
          var t2 = k2 / n2;
          var a = a0 + dir * (deg * Math.PI / 180) * t2;
          ctrl.push(new THREE.Vector3(cx + dir * R * Math.sin(a), ay0 + (ay1 - ay0) * t2, cz - dir * R * Math.cos(a)));
        }
        th = a0 + dir * (deg * Math.PI / 180);
        x = cx + dir * R * Math.sin(th); z = cz - dir * R * Math.cos(th);
        sAcc += La;
      }
      marks.push({ name: name, s0: s0, s1: sAcc });
    }

    var curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal', 0.5);
    curve.arcLengthDivisions = 9000;
    var L = curve.getLength();
    var N = Math.round(L / 2);
    var ds = L / N;
    var pts = curve.getSpacedPoints(N);
    var px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
    var tx = new Float32Array(N), ty = new Float32Array(N), tz = new Float32Array(N);
    var rx = new Float32Array(N), rz = new Float32Array(N);
    var kappa = new Float32Array(N), zone = new Uint8Array(N); // 0 gentle,1 medium,2 sharp
    for (var j = 0; j < N; j++) { px[j] = pts[j].x; py[j] = pts[j].y; pz[j] = pts[j].z; }
    for (var j2 = 0; j2 < N; j2++) {
      var a1 = (j2 - 1 + N) % N, b1 = (j2 + 1) % N;
      var dx = px[b1] - px[a1], dy = py[b1] - py[a1], dz = pz[b1] - pz[a1];
      var dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= dl; dy /= dl; dz /= dl;
      tx[j2] = dx; ty[j2] = dy; tz[j2] = dz;
      var rl = Math.sqrt(dz * dz + dx * dx) || 1;
      rx[j2] = dz / rl; rz[j2] = -dx / rl; // 오른쪽 = (tz, -tx)
    }
    for (var j3 = 0; j3 < N; j3++) {
      var a2 = (j3 - 1 + N) % N, b2 = (j3 + 1) % N;
      var ang1 = Math.atan2(tz[a2], tx[a2]), ang2 = Math.atan2(tz[b2], tx[b2]);
      var dA = ang2 - ang1;
      while (dA > Math.PI) dA -= Math.PI * 2;
      while (dA < -Math.PI) dA += Math.PI * 2;
      kappa[j3] = dA / (2 * ds);
    }
    // 3탭 스무딩
    var ksm = new Float32Array(N);
    for (var j4 = 0; j4 < N; j4++) {
      ksm[j4] = (kappa[(j4 - 1 + N) % N] + 2 * kappa[j4] + kappa[(j4 + 1) % N]) * 0.25;
    }
    kappa = ksm;
    for (var j5 = 0; j5 < N; j5++) {
      var ak = Math.abs(kappa[j5]);
      zone[j5] = ak >= SHARP_K ? 2 : (ak >= MED_K ? 1 : 0);
    }
    // 구간(zones) 병합
    var zones = [];
    var cur = null;
    for (var j6 = 0; j6 < N; j6++) {
      var z0 = zone[j6];
      if (z0 > 0) {
        if (cur && cur.z === z0 && cur.iEnd === j6) { cur.iEnd = j6 + 1; }
        else { if (cur) zones.push(cur); cur = { z: z0, i0: j6, iEnd: j6 + 1 }; }
        if (cur) { cur.kmax = Math.max(cur.kmax || 0, Math.abs(kappa[j6])); }
      } else if (cur) { zones.push(cur); cur = null; }
    }
    if (cur) zones.push(cur);
    zones.forEach(function (zz) {
      zz.s0 = zz.i0 * ds; zz.s1 = Math.min(L, zz.iEnd * ds);
      var mid = (zz.i0 + zz.iEnd) >> 1;
      zz.dir = kappa[mid % N] > 0 ? 1 : -1;      // -1 = 좌회전(◀ 드리프트), +1 = 우회전(▶)
      zz.rmin = 1 / Math.max(1e-6, zz.kmax);
      zz.rc = 1 / Math.abs(kappa[mid % N] || 1e-6);
    });

    var mark = {};
    marks.forEach(function (m) { mark[m.name] = m; });

    // 샘플러
    function sample(s, o) {
      o = o || {};
      s = ((s % L) + L) % L;
      var f = s / ds;
      var i0 = Math.floor(f); if (i0 >= N) i0 = N - 1;
      var i1 = (i0 + 1) % N;
      var t = f - i0;
      o.x = px[i0] + (px[i1] - px[i0]) * t;
      o.y = py[i0] + (py[i1] - py[i0]) * t;
      o.z = pz[i0] + (pz[i1] - pz[i0]) * t;
      var ux = tx[i0] + (tx[i1] - tx[i0]) * t, uy = ty[i0] + (ty[i1] - ty[i0]) * t, uz = tz[i0] + (tz[i1] - tz[i0]) * t;
      var ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
      o.tx = ux / ul; o.ty = uy / ul; o.tz = uz / ul;
      var vx = rx[i0] + (rx[i1] - rx[i0]) * t, vz = rz[i0] + (rz[i1] - rz[i0]) * t;
      var vl = Math.sqrt(vx * vx + vz * vz) || 1;
      o.rx = vx / vl; o.rz = vz / vl;
      o.k = kappa[i0] + (kappa[i1] - kappa[i0]) * t;
      o.zone = zone[i0];
      return o;
    }
    function indexAt(s) { s = ((s % L) + L) % L; return Math.floor(s / ds) % N; }

    return {
      L: L, N: N, ds: ds, px: px, py: py, pz: pz, tx: tx, ty: ty, tz: tz, rx: rx, rz: rz,
      kappa: kappa, zone: zone, zones: zones, marks: marks, mark: mark, sample: sample, indexAt: indexAt,
      LANE: LANE, SHARP_K: SHARP_K, MED_K: MED_K
    };
  }

  /* ------------------------------------------------------------------ *
   * 2. 절차적 캔버스 텍스처
   * ------------------------------------------------------------------ */
  function makeTex(THREE, w, h, draw, srgb) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'); draw(g, w, h);
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  function rnd(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  function makeTextures(THREE) {
    var T = {};
    // 자갈 도상
    T.gravel = makeTex(THREE, 256, 256, function (g, w, h) {
      g.fillStyle = '#363b44'; g.fillRect(0, 0, w, h);
      var r = rnd(11);
      for (var i = 0; i < 2600; i++) {
        var v = 42 + Math.floor(r() * 86);
        g.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v + 6) + ')';
        var s = 1 + r() * 2.6;
        g.fillRect(r() * w, r() * h, s, s);
      }
      for (var j = 0; j < 200; j++) {
        g.fillStyle = 'rgba(90,70,50,0.35)';
        g.fillRect(r() * w, r() * h, 1.6, 1.6);
      }
    }, true);
    // 승강장 바닥 + 노란 안전선 (u: 선로 쪽 0 → 바깥 1)
    T.platform = makeTex(THREE, 256, 512, function (g, w, h) {
      g.fillStyle = '#3a3e46'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2c3037';
      for (var y = 0; y < h; y += 48) g.fillRect(0, y, w, 2);
      for (var x = 0; x < w; x += 64) g.fillRect(x, 0, 2, h);
      g.fillStyle = '#444952';
      for (var y2 = 0; y2 < h; y2 += 48) for (var x2 = 0; x2 < w; x2 += 64) if (((x2 / 64) + (y2 / 48)) % 2 === 0) g.fillRect(x2 + 2, y2 + 2, 62, 46);
      // 노란 촉각선
      g.fillStyle = '#e0b32a'; g.fillRect(26, 0, 20, h);
      g.fillStyle = '#b98d12';
      for (var y3 = 0; y3 < h; y3 += 16) { g.fillRect(29, y3 + 3, 6, 9); g.fillRect(38, y3 + 3, 6, 9); }
      g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 5, h);
    }, true);
    // 승강장 콘크리트 옆면
    T.concrete = makeTex(THREE, 128, 128, function (g, w, h) {
      g.fillStyle = '#3d4249'; g.fillRect(0, 0, w, h);
      var r = rnd(5);
      for (var i = 0; i < 500; i++) { var v = 45 + Math.floor(r() * 30); g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 8) + ',0.5)'; g.fillRect(r() * w, r() * h, 2, 2); }
    }, true);
    // 빌딩 야경 창문 (3종)
    function windows(seed, warm) {
      return makeTex(THREE, 64, 128, function (g, w, h) {
        g.fillStyle = '#080b12'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#10141d'; g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h);
        var r = rnd(seed);
        for (var row = 0; row < 13; row++) {
          for (var col = 0; col < 5; col++) {
            var lit = r() < 0.46;
            if (lit) {
              var q = r();
              g.fillStyle = q < warm ? 'rgb(255,' + (200 + Math.floor(r() * 40)) + ',' + (120 + Math.floor(r() * 50)) + ')' : 'rgb(' + (150 + Math.floor(r() * 40)) + ',' + (200 + Math.floor(r() * 40)) + ',255)';
            } else g.fillStyle = '#121a28';
            g.fillRect(9 + col * 10, 4 + row * 9.5, 7, 6);
          }
        }
        // 옥상 표식
        g.fillStyle = '#1a2230'; g.fillRect(0, 0, w, 3);
      }, true);
    }
    T.win = [windows(21, 0.72), windows(57, 0.35), windows(93, 0.55)];
    // 글로우 스프라이트
    T.glow = makeTex(THREE, 64, 64, function (g, w, h) {
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.72)');
      gr.addColorStop(0.6, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, false);
    // 스파크
    T.spark = makeTex(THREE, 32, 32, function (g, w, h) {
      var gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,225,120,0.95)');
      gr.addColorStop(0.65, 'rgba(255,130,20,0.5)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, false);
    // 흑황 경고 줄무늬
    T.hazard = makeTex(THREE, 128, 32, function (g, w, h) {
      g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#16161a';
      for (var i = -2; i < 10; i++) {
        g.beginPath(); g.moveTo(i * 28, 0); g.lineTo(i * 28 + 14, 0); g.lineTo(i * 28 + 14 + 16, h); g.lineTo(i * 28 + 16, h); g.closePath(); g.fill();
      }
    }, true);
    // 건널목 바닥
    T.crossDeck = makeTex(THREE, 256, 64, function (g, w, h) {
      g.fillStyle = '#2c2f35'; g.fillRect(0, 0, w, h);
      for (var x = 0; x < w; x += 8) { g.fillStyle = x % 16 === 0 ? '#353a41' : '#262a30'; g.fillRect(x, 0, 7, h); }
      g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
    }, true);
    // 역 간판
    T.stationSign = makeTex(THREE, 512, 128, function (g, w, h) {
      g.fillStyle = '#0c1322'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e8402a'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
      g.fillStyle = '#ffffff'; g.font = '900 74px "Noto Sans CJK KR","Noto Sans KR","Apple SD Gothic Neo",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('레일D 역', w / 2, h / 2 - 4);
      g.fillStyle = '#ffb52e'; g.font = '700 20px sans-serif'; g.fillText('RAILD STATION', w / 2, h - 26);
    }, true);
    // 지면 노이즈
    T.ground = makeTex(THREE, 128, 128, function (g, w, h) {
      g.fillStyle = '#0a1216'; g.fillRect(0, 0, w, h);
      var r = rnd(4);
      for (var i = 0; i < 900; i++) { var v = 8 + Math.floor(r() * 18); g.fillStyle = 'rgba(' + v + ',' + (v + 8) + ',' + (v + 10) + ',0.8)'; g.fillRect(r() * w, r() * h, 3, 3); }
    }, true);
    // 역/차량 행선판
    T.headboard = makeTex(THREE, 128, 32, function (g, w, h) {
      g.fillStyle = '#05070b'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffb52e'; g.font = '900 22px "Noto Sans CJK KR",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('레일D', w / 2, h / 2 + 1);
    }, true);
    return T;
  }

  /* ------------------------------------------------------------------ *
   * 3. 스윕 지오메트리 (단면 profile: [[d, y, u], ...] 을 s축으로 쓸어낸다)
   *    노멀 = tangent × profileDir  (d가 오른쪽(+), 위로 갈수록 바깥쪽 노멀)
   * ------------------------------------------------------------------ */
  function sweep(THREE, tr, profile, s0, s1, step, vScale) {
    var closed = Math.abs((s1 - s0) - tr.L) < 0.01;
    var nSeg = Math.max(1, Math.ceil((s1 - s0) / step));
    var rows = nSeg + 1;
    var M = profile.length;
    var pos = new Float32Array(rows * M * 3), uv = new Float32Array(rows * M * 2);
    var o = {};
    for (var r = 0; r < rows; r++) {
      var s = s0 + (s1 - s0) * r / nSeg;
      tr.sample(s, o);
      var v = s * vScale;
      for (var m = 0; m < M; m++) {
        var pd = profile[m][0], pyy = profile[m][1], pu = profile[m][2];
        var idx = (r * M + m) * 3;
        pos[idx] = o.x + o.rx * pd; pos[idx + 1] = o.y + pyy; pos[idx + 2] = o.z + o.rz * pd;
        uv[(r * M + m) * 2] = pu; uv[(r * M + m) * 2 + 1] = v;
      }
    }
    var idxs = [];
    for (var r2 = 0; r2 < rows - 1; r2++) {
      for (var m2 = 0; m2 < M - 1; m2++) {
        var a = r2 * M + m2, b = r2 * M + m2 + 1, c = (r2 + 1) * M + m2, d = (r2 + 1) * M + m2 + 1;
        idxs.push(a, c, b, b, c, d);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idxs);
    geo.computeVertexNormals();
    return geo;
  }

  /* ------------------------------------------------------------------ *
   * 4. 월드 구성
   * ------------------------------------------------------------------ */
  RailDWorld.build = function (THREE, opts) {
    opts = opts || {};
    var tr = buildTrack(THREE);
    var L = tr.L, N = tr.N, ds = tr.ds;
    var TX = makeTextures(THREE);
    var m = tr.mark;

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0a1322, 130, 640);
    var group = new THREE.Group();
    scene.add(group);

    /* ---------- 하늘 (그라데이션 돔 + 별 + 달) ---------- */
    var skyTex = makeTex(THREE, 16, 256, function (g, w, h) {
      var gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#03050d'); gr.addColorStop(0.45, '#0a1228'); gr.addColorStop(0.72, '#1b2350');
      gr.addColorStop(0.88, '#4a3a66'); gr.addColorStop(0.97, '#a05a4a'); gr.addColorStop(1, '#201826');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, true);
    skyTex.wrapS = skyTex.wrapT = THREE.ClampToEdgeWrapping;
    var sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -10;
    // bbox 중심
    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (var i0 = 0; i0 < N; i0++) { minX = Math.min(minX, tr.px[i0]); maxX = Math.max(maxX, tr.px[i0]); minZ = Math.min(minZ, tr.pz[i0]); maxZ = Math.max(maxZ, tr.pz[i0]); }
    var CX = (minX + maxX) / 2, CZ = (minZ + maxZ) / 2;
    sky.position.set(CX, 0, CZ);
    scene.add(sky);
    // 별
    (function () {
      var cnt = 420, p = new Float32Array(cnt * 3), r = rnd(77);
      for (var i = 0; i < cnt; i++) {
        var a = r() * Math.PI * 2, el = 0.12 + r() * 1.3, rr = 2100;
        p[i * 3] = CX + Math.cos(a) * Math.cos(el) * rr; p[i * 3 + 1] = Math.sin(el) * rr * 0.9 + 40; p[i * 3 + 2] = CZ + Math.sin(a) * Math.cos(el) * rr;
      }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 4.2, sizeAttenuation: true, map: TX.glow, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0.85 })));
      var moon = new THREE.Mesh(new THREE.CircleGeometry(58, 24), new THREE.MeshBasicMaterial({ color: 0xfff3d6, fog: false, transparent: true, opacity: 0.92 }));
      moon.position.set(CX - 900, 820, CZ + 1400); moon.lookAt(CX, 0, CZ); scene.add(moon);
    })();

    /* ---------- 조명 ---------- */
    scene.add(new THREE.HemisphereLight(0x8fa2d0, 0x1a1c22, 0.9));
    var moonLight = new THREE.DirectionalLight(0xc2d4ff, 0.62); moonLight.position.set(-300, 500, 200); scene.add(moonLight);
    scene.add(new THREE.AmbientLight(0x2a344c, 0.5));

    /* ---------- 지면 / 물 ---------- */
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(7200, 7200), new THREE.MeshLambertMaterial({ map: TX.ground, color: 0x8a9aa8 }));
    TX.ground.repeat.set(140, 140);
    ground.rotation.x = -Math.PI / 2; ground.position.set(CX, -0.22, CZ);
    group.add(ground);

    // 고가교 아래 강물
    (function () {
      var o = {}, bx = 0, bz = 0, cnt = 0;
      for (var s = m.bridge.s0; s < m.bridge.s1; s += 12) { tr.sample(s, o); bx += o.x; bz += o.z; cnt++; }
      bx /= cnt; bz /= cnt;
      var water = new THREE.Mesh(new THREE.PlaneGeometry(400, 300), new THREE.MeshLambertMaterial({ color: 0x06182a, emissive: 0x020a14 }));
      water.rotation.x = -Math.PI / 2; water.position.set(bx, 0.03, bz);
      group.add(water);
      tr._water = { x: bx, z: bz, hw: 200, hh: 150 };
    })();

    /* ---------- 도상 · 침목 · 레일 ---------- */
    var ballastMat = new THREE.MeshLambertMaterial({ map: TX.gravel, color: 0xe2e6ee });
    TX.gravel.repeat.set(1, 1);
    var ballastGeo = sweep(THREE, tr, [[-5.7, 0.02, 0], [-4.9, 0.16, 0.4], [0, 0.2, 2.0], [4.9, 0.16, 3.6], [5.7, 0.02, 4.0]], 0, L, 4, 0.16);
    // uv.u 를 미터 스케일로 쓰므로 반복 타일 크기 보정
    (function () { var u = ballastGeo.attributes.uv; for (var i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 0.55); })();
    TX.gravel.repeat.set(1, 1);
    group.add(new THREE.Mesh(ballastGeo, ballastMat));

    // 침목 (인스턴스)
    (function () {
      var sp = 0.95, count = Math.floor(L / sp);
      var geo = new THREE.BoxGeometry(1, 1, 1);
      var mat = new THREE.MeshLambertMaterial({ color: 0x4a3e36 });
      var mesh = new THREE.InstancedMesh(geo, mat, count);
      var mat4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(5.9, 0.17, 0.24);
      var rv = new THREE.Vector3(), uv2 = new THREE.Vector3(), tv = new THREE.Vector3(), bm = new THREE.Matrix4();
      var o = {};
      for (var i = 0; i < count; i++) {
        tr.sample(i * sp, o);
        p.set(o.x, o.y + 0.2, o.z);
        rv.set(o.rx, 0, o.rz); tv.set(o.tx, o.ty, o.tz);
        uv2.copy(tv).cross(rv).normalize();
        bm.makeBasis(rv, uv2, tv); q.setFromRotationMatrix(bm);
        mat4.compose(p, q, sc); mesh.setMatrixAt(i, mat4);
      }
      mesh.instanceMatrix.needsUpdate = true;
      group.add(mesh);
    })();

    // 레일 4개 (복선 × 2)
    var railMat = new THREE.MeshPhongMaterial({ color: 0xb9c5d8, emissive: 0x1c2738, shininess: 150, specular: 0xffffff });
    var railD = [-LANE - RAIL_GAUGE_HALF, -LANE + RAIL_GAUGE_HALF, LANE - RAIL_GAUGE_HALF, LANE + RAIL_GAUGE_HALF];
    railD.forEach(function (d) {
      var g = sweep(THREE, tr, [[d - 0.055, 0.37, 0], [d, 0.4, 0.5], [d + 0.055, 0.37, 1]], 0, L, 2, 0.25);
      group.add(new THREE.Mesh(g, railMat));
      // 레일 옆면(어둡게)
      var g2 = sweep(THREE, tr, [[d - 0.055, 0.24, 0], [d - 0.055, 0.37, 1]], 0, L, 4, 0.25);
      group.add(new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color: 0x1b222e })));
    });

    /* ---------- 전철화 가선·전봇대·가로등 ---------- */
    var gantryMat = new THREE.MeshLambertMaterial({ color: 0x4d5666 });
    (function () {
      var mats = [], matsB = [], wire = [];
      var o = {}, o2 = {};
      var bm = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
      var rv = new THREE.Vector3(), uv2 = new THREE.Vector3(), tv = new THREE.Vector3();
      function frame(s, d, y, sx, sy, sz, out) {
        tr.sample(s, o);
        rv.set(o.rx, 0, o.rz); tv.set(o.tx, o.ty, o.tz); uv2.copy(tv).cross(rv).normalize();
        bm.makeBasis(rv, uv2, tv); q.setFromRotationMatrix(bm);
        p.set(o.x + o.rx * d, o.y + y, o.z + o.rz * d); sc.set(sx, sy, sz);
        out.push(new THREE.Matrix4().compose(p, q, sc));
      }
      var inTunnel = function (s) { s = ((s % L) + L) % L; return s > m.tun1.s0 - 4 && s < m.tun3.s1 + 4; };
      for (var s = 10; s < L; s += 42) {
        if (inTunnel(s)) continue;
        frame(s, -5.45, 3.55, 0.24, 7.1, 0.24, mats);
        frame(s, 5.45, 3.55, 0.24, 7.1, 0.24, mats);
        frame(s, 0, 7.1, 10.9, 0.24, 0.32, matsB);
        frame(s, -LANE, 5.75, 1.5, 0.09, 0.09, matsB);
        frame(s, LANE, 5.75, 1.5, 0.09, 0.09, matsB);
      }
      var box = new THREE.BoxGeometry(1, 1, 1);
      var im = new THREE.InstancedMesh(box, gantryMat, mats.length);
      mats.forEach(function (mm, i) { im.setMatrixAt(i, mm); }); im.instanceMatrix.needsUpdate = true; group.add(im);
      var im2 = new THREE.InstancedMesh(box, gantryMat, matsB.length);
      matsB.forEach(function (mm, i) { im2.setMatrixAt(i, mm); }); im2.instanceMatrix.needsUpdate = true; group.add(im2);
      // 전선
      for (var s2 = 0; s2 < L; s2 += 4) {
        if (inTunnel(s2) || inTunnel(s2 + 4)) continue;
        for (var li = 0; li < 2; li++) {
          var d = li === 0 ? -LANE : LANE;
          tr.sample(s2, o); tr.sample(s2 + 4, o2);
          wire.push(o.x + o.rx * d, o.y + 5.35, o.z + o.rz * d, o2.x + o2.rx * d, o2.y + 5.35, o2.z + o2.rz * d);
          wire.push(o.x + o.rx * d, o.y + 6.5, o.z + o.rz * d, o2.x + o2.rx * d, o2.y + 6.5, o2.z + o2.rz * d);
        }
      }
      var wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wire), 3));
      group.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x66748e, transparent: true, opacity: 0.68 })));
    })();

    // 전봇대(목주) + 가로등
    (function () {
      var o = {};
      var bm = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
      var rv = new THREE.Vector3(), uv2 = new THREE.Vector3(), tv = new THREE.Vector3();
      function put(s, d, y, sx, sy, sz, out) {
        tr.sample(s, o);
        rv.set(o.rx, 0, o.rz); tv.set(o.tx, o.ty, o.tz); uv2.copy(tv).cross(rv).normalize();
        bm.makeBasis(rv, uv2, tv); q.setFromRotationMatrix(bm);
        p.set(o.x + o.rx * d, o.y + y, o.z + o.rz * d); sc.set(sx, sy, sz);
        out.push(new THREE.Matrix4().compose(p, q, sc));
      }
      var inTunnel = function (s) { return s > m.tun1.s0 - 6 && s < m.tun3.s1 + 6; };
      var poles = [], arms = [], lamps = [], lampPos = [];
      var flip = 1;
      for (var s = 26; s < L; s += 58) {
        if (inTunnel(s)) continue;
        var d = flip * 8.4; flip = -flip;
        put(s, d, 4.4, 1, 8.8, 1, poles);
        put(s, d - Math.sign(d) * 0.9, 8.1, 2.4, 0.13, 0.13, arms);
        put(s, d - Math.sign(d) * 0.9, 7.3, 1.7, 0.11, 0.11, arms);
      }
      var cyl = new THREE.CylinderGeometry(0.15, 0.2, 1, 7);
      var im = new THREE.InstancedMesh(cyl, new THREE.MeshLambertMaterial({ color: 0x2c2a2a }), poles.length);
      poles.forEach(function (mm, i) { im.setMatrixAt(i, mm); }); im.instanceMatrix.needsUpdate = true; group.add(im);
      var box = new THREE.BoxGeometry(1, 1, 1);
      var im2 = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: 0x35312d }), arms.length);
      arms.forEach(function (mm, i) { im2.setMatrixAt(i, mm); }); im2.instanceMatrix.needsUpdate = true; group.add(im2);

      // 가로등
      var side = 1;
      for (var s2 = 14; s2 < L; s2 += 33) {
        if (inTunnel(s2)) continue;
        var dl = side * 6.3; side = -side;
        put(s2, dl, 2.85, 1, 5.7, 1, lamps);
        put(s2, dl - Math.sign(dl) * 0.55, 5.72, 0.7, 0.1, 0.25, lamps);
        tr.sample(s2, o);
        var hx = o.x + o.rx * (dl - Math.sign(dl) * 0.55), hz = o.z + o.rz * (dl - Math.sign(dl) * 0.55);
        lampPos.push(hx, o.y + 5.62, hz);
      }
      var im3 = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.075, 0.1, 1, 6), new THREE.MeshLambertMaterial({ color: 0x3c4654 }), lamps.length);
      lamps.forEach(function (mm, i) { im3.setMatrixAt(i, mm); }); im3.instanceMatrix.needsUpdate = true; group.add(im3);
      if (lampPos.length) {
        var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lampPos), 3));
        group.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffc98a, size: 6.5, sizeAttenuation: true, map: TX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 })));
      }
    })();

    /* ---------- 도시 야경 빌딩 ---------- */
    (function () {
      var r = rnd(1337);
      var coarse = [];
      for (var s = 0; s < L; s += 10) { var o = {}; tr.sample(s, o); coarse.push({ x: o.x, z: o.z, s: s }); }
      var placed = [];
      var lists = [[], [], []];
      var groups = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
      var box = new THREE.BoxGeometry(1, 1, 1);
      var mats = TX.win.map(function (t) { return new THREE.MeshBasicMaterial({ map: t }); });
      var water = tr._water;
      var o2 = {};
      for (var s2 = 0; s2 < L; s2 += 13) {
        tr.sample(s2, o2);
        for (var sideI = 0; sideI < 2; sideI++) {
          var side = sideI === 0 ? -1 : 1;
          if (r() < 0.18) continue;
          var dist = 26 + r() * 62;
          var bx = o2.x + o2.rx * side * dist, bz = o2.z + o2.rz * side * dist;
          var w = 11 + r() * 13, h = 10 + Math.pow(r(), 2) * 58, dp = 11 + r() * 13;
          // 터널 구간/물 위/역 근처 제외
          var inT = (s2 > m.tun1.s0 - 40 && s2 < m.tun3.s1 + 40);
          if (inT) continue;
          if (water && Math.abs(bx - water.x) < water.hw + 20 && Math.abs(bz - water.z) < water.hh + 20) continue;
          if (s2 > 0 && s2 < 280 && dist < 24) continue;
          var ok = true;
          for (var c = 0; c < coarse.length; c++) {
            var ddx = bx - coarse[c].x, ddz = bz - coarse[c].z;
            if (ddx * ddx + ddz * ddz < (20 + Math.max(w, dp) * 0.5) * (20 + Math.max(w, dp) * 0.5)) { ok = false; break; }
          }
          if (!ok) continue;
          for (var q2 = 0; q2 < placed.length; q2++) {
            var qx = bx - placed[q2].x, qz = bz - placed[q2].z;
            if (qx * qx + qz * qz < 17 * 17) { ok = false; break; }
          }
          if (!ok) continue;
          placed.push({ x: bx, z: bz });
          var gg = Math.floor(r() * 3);
          lists[gg].push([bx, h / 2 - 0.1, bz, w, h, dp, r() * 0.06]);
          if (placed.length >= 190) break;
        }
        if (placed.length >= 190) break;
      }
      for (var k = 0; k < 3; k++) {
        var im = new THREE.InstancedMesh(box, mats[k], lists[k].length);
        var mat4 = new THREE.Matrix4(), q3 = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
        lists[k].forEach(function (rec, i) {
          p.set(rec[0], rec[1], rec[2]); sc.set(rec[3], rec[4], rec[5]);
          q3.setFromAxisAngle(up, rec[6]); mat4.compose(p, q3, sc); im.setMatrixAt(i, mat4);
          var t = 0.72 + r() * 0.28; col.setRGB(t, t, t * 1.06); im.setColorAt(i, col);
        });
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        group.add(im);
      }
      tr._buildings = placed.length;
    })();

    /* ---------- 역 승강장 (메인 직선 s 8~262) ---------- */
    (function () {
      var s0 = 8, s1 = Math.min(262, m.main.s1 - 8);
      var postList = [];
      var matTop = new THREE.MeshLambertMaterial({ map: TX.platform, color: 0xa8aeb8 });
      var matSide = new THREE.MeshLambertMaterial({ map: TX.concrete, color: 0x7c8490 });
      [1, -1].forEach(function (side) {
        // side=+1: d>0 (오른쪽), -1 왼쪽
        var edge = side * 4.95, outer = side * 8.6;
        var profTop = side > 0
          ? [[edge, 1.0, 0], [outer, 1.0, 1]]
          : [[outer, 1.0, 1], [edge, 1.0, 0]];
        var gTop = sweep(THREE, tr, profTop, s0, s1, 4, 1 / 26);
        group.add(new THREE.Mesh(gTop, matTop));
        // 플랫폼 앞면(선로 쪽)
        var profFace = side > 0 ? [[edge, 0.05, 0], [edge, 1.0, 0.5]] : [[edge, 1.0, 0.5], [edge, 0.05, 0]];
        group.add(new THREE.Mesh(sweep(THREE, tr, profFace, s0, s1, 4, 1 / 6), matSide));
        // 차양 지붕 + 기둥 (d 오름차순 정렬로 노멀 일관)
        var rIn = side * 5.65, rOut = side * 8.95;
        var roofProf = [[rIn, 4.3, 0], [rIn, 4.5, 0.04], [rOut, 4.86, 1]].sort(function (a, b) { return a[0] - b[0]; });
        group.add(new THREE.Mesh(sweep(THREE, tr, roofProf, s0 + 6, s1 - 6, 8, 0.05), new THREE.MeshLambertMaterial({ color: 0x3a4250, side: THREE.DoubleSide })));
        // 기둥 (인스턴스)
        var o = {};
        for (var s = s0 + 12; s < s1 - 8; s += 16) {
          tr.sample(s, o);
          postList.push([o.x + o.rx * side * (edge + 2.9), o.y + 2.15, o.z + o.rz * side * (edge + 2.9), Math.atan2(o.tx, o.tz)]);
        }
      });
      (function () {
        var im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 4.3, 0.26), gantryMat, postList.length);
        var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
        postList.forEach(function (r, i) { q.setFromAxisAngle(up, r[3]); pv.set(r[0], r[1], r[2]); im.setMatrixAt(i, m4.compose(pv, q, sc)); });
        im.instanceMatrix.needsUpdate = true; group.add(im);
      })();
      // 역 간판 (승강장 안쪽을 향해 매달림)
      var signMat = new THREE.MeshBasicMaterial({ map: TX.stationSign });
      [1, -1].forEach(function (side) {
        var o = {}; tr.sample(168, o);
        var sg = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.85), signMat);
        var sx = o.x + o.rx * side * 6.35, sz = o.z + o.rz * side * 6.35;
        sg.position.set(sx, o.y + 3.85, sz);
        sg.lookAt(sx - side * o.rx * 10, o.y + 3.55, sz - side * o.rz * 10);
        group.add(sg);
      });
      // 출발선 (흰 체커 라인)
      var o2 = {}; tr.sample(95, o2);
      var lineTex = makeTex(THREE, 128, 32, function (g, w, h) {
        for (var x = 0; x < 8; x++) for (var y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#ffffff' : '#111318'; g.fillRect(x * 16, y * 16, 16, 16); }
      }, true);
      lineTex.repeat.set(4, 1);
      var lineGeo = new THREE.PlaneGeometry(11, 1.6); lineGeo.rotateX(-Math.PI / 2);
      var line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ map: lineTex }));
      line.rotation.y = Math.atan2(o2.tx, o2.tz); // 노선에 수직(폭=선로 방향)
      line.position.set(o2.x, o2.y + 0.385, o2.z);
      group.add(line);
      // 역 조명(글로우)
      var lp = [], o3 = {};
      for (var s3 = s0 + 20; s3 < s1 - 10; s3 += 24) {
        tr.sample(s3, o3);
        lp.push(o3.x + o3.rx * 6.4, o3.y + 3.9, o3.z + o3.rz * 6.4, o3.x - o3.rx * 6.4, o3.y + 3.9, o3.z - o3.rz * 6.4);
      }
      var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lp), 3));
      group.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xfff0c8, size: 7, sizeAttenuation: true, map: TX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 })));
    })();

    /* ---------- 고가교 난간 + 교각 ---------- */
    (function () {
      var s0 = m.bridge.s0 - 40, s1 = m.desc.s1 - 30;
      var wallMat = new THREE.MeshLambertMaterial({ color: 0xa2aab6 });
      [1, -1].forEach(function (side) {
        var prof = side > 0 ? [[4.3, 0.2, 0], [4.3, 1.35, 1]] : [[-4.3, 1.35, 1], [-4.3, 0.2, 0]];
        if (side > 0) prof = [[4.3, 1.35, 1], [4.3, 0.2, 0]];
        group.add(new THREE.Mesh(sweep(THREE, tr, prof, s0, s1, 4, 0.2), new THREE.MeshLambertMaterial({ color: 0x9aa2ae, side: THREE.DoubleSide })));
      });
      // 교각
      var o = {}, bm = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), rv = new THREE.Vector3(), uv = new THREE.Vector3(), tv = new THREE.Vector3();
      var count = 0; for (var s = m.ramp.s0 + 60; s < s1 - 20; s += 34) count++;
      var im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x4a525e }), count);
      var idx = 0;
      for (var s2 = m.ramp.s0 + 60; s2 < s1 - 20; s2 += 34) {
        tr.sample(s2, o);
        var hgt = Math.max(0.5, o.y - 0.2);
        rv.set(o.rx, 0, o.rz); tv.set(o.tx, 0, o.tz).normalize(); uv.copy(tv).cross(rv).normalize();
        bm.makeBasis(rv, uv, tv); q.setFromRotationMatrix(bm);
        p.set(o.x, hgt / 2, o.z); sc.set(2.4, hgt, 3.2);
        im.setMatrixAt(idx++, bm.compose(p, q, sc));
      }
      im.instanceMatrix.needsUpdate = true; group.add(im);
    })();

    /* ---------- 터널 ---------- */
    (function () {
      var s0 = m.tun1.s0, s1 = m.tun3.s1;
      var Rr = 5.9, cy = 1.05;
      var prof = [];
      var steps = 14;
      for (var i = 0; i <= steps; i++) {
        var a = Math.PI * i / steps; // 0(오른쪽 기저) → π(왼쪽 기저)
        prof.push([Rr * Math.cos(a), cy + Rr * Math.sin(a), Rr * a]);
      }
      var archMat = new THREE.MeshLambertMaterial({ color: 0x3a3f4a, emissive: 0x0b0f16, side: THREE.FrontSide });
      var arch = new THREE.Mesh(sweep(THREE, tr, prof, s0, s1, 4, 0.08), archMat);
      group.add(arch);
      // 터널 안쪽 벽 반투명 그림자 띠 (바닥)
      var floor = sweep(THREE, tr, [[-5.9, 0.05, 0], [5.9, 0.05, 1]], s0, s1, 6, 0.1);
      group.add(new THREE.Mesh(floor, new THREE.MeshLambertMaterial({ color: 0x34383f, emissive: 0x07090c })));
      // 천장 램프
      var o = {};
      var lampGeo = new THREE.BoxGeometry(1.9, 0.1, 0.55);
      var lampMat = new THREE.MeshBasicMaterial({ color: 0xfff2c4 });
      var lp = [], lampPos = [];
      for (var s = s0 + 8; s < s1 - 4; s += 11) {
        tr.sample(s, o);
        lampPos.push([o.x, o.y + cy + Rr - 0.5, o.z, Math.atan2(o.tx, o.tz)]);
      }
      var lime = new THREE.InstancedMesh(lampGeo, lampMat, lampPos.length);
      var lm4 = new THREE.Matrix4(), lq = new THREE.Quaternion(), lpv = new THREE.Vector3(), lsc = new THREE.Vector3(1, 1, 1), lup = new THREE.Vector3(0, 1, 0);
      lampPos.forEach(function (r, i) { lq.setFromAxisAngle(lup, r[3]); lpv.set(r[0], r[1], r[2]); lime.setMatrixAt(i, lm4.compose(lpv, lq, lsc)); lp.push(r[0], r[1] - 0.1, r[2]); });
      lime.instanceMatrix.needsUpdate = true; group.add(lime);
      var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lp), 3));
      group.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffeebe, size: 5.2, sizeAttenuation: true, map: TX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.66 })));
      // 포털 (아치 구멍 뚫린 콘크리트 벽)
      [s0, s1].forEach(function (sp, k) {
        var shape = new THREE.Shape();
        shape.moveTo(-10.5, 0); shape.lineTo(-10.5, 11.2); shape.lineTo(10.5, 11.2); shape.lineTo(10.5, 0); shape.lineTo(-10.5, 0);
        var hole = new THREE.Path();
        hole.moveTo(Rr + 0.15, 0); hole.lineTo(Rr + 0.15, cy);
        hole.absarc(0, cy, Rr + 0.15, 0, Math.PI, false);
        hole.lineTo(-Rr - 0.15, 0); hole.lineTo(Rr + 0.15, 0);
        shape.holes.push(hole);
        var geo = new THREE.ExtrudeGeometry(shape, { depth: 1.4, bevelEnabled: false, curveSegments: 16 });
        var mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x6a707a }));
        tr.sample(sp, o);
        var bm = new THREE.Matrix4(), rv = new THREE.Vector3(o.rx, 0, o.rz), uv2 = new THREE.Vector3(), tv = new THREE.Vector3(o.tx, 0, o.tz).normalize();
        uv2.copy(tv).cross(rv).normalize();
        bm.makeBasis(rv, uv2, tv);
        mesh.applyMatrix4(bm);
        mesh.position.set(o.x - tv.x * (k === 0 ? 0.2 : 1.2), o.y, o.z - tv.z * (k === 0 ? 0.2 : 1.2));
        group.add(mesh);
      });
      // 터널 산 (구체 마운드)
      var hillMat = new THREE.MeshLambertMaterial({ color: 0x122019 });
      var sph = new THREE.SphereGeometry(1, 12, 9);
      var hr = rnd(404);
      for (var s2 = s0 + 42; s2 < s1 - 18; s2 += 44) {
        tr.sample(s2, o);
        var hill = new THREE.Mesh(sph, hillMat);
        hill.scale.set(50 + hr() * 8, 27 + hr() * 9, 44 + hr() * 6);
        hill.position.set(o.x + o.rx * (hr() - 0.5) * 26, -6, o.z + o.rz * (hr() - 0.5) * 26);
        group.add(hill);
      }
    })();

    /* ---------- 건널목 (흑황 차단기·경고등) ---------- */
    var crossingS = m.crossing.s0 + 44;
    var blinkers = [], gates = [];
    (function () {
      var o = {};
      // 데크
      tr.sample(crossingS, o);
      var deck = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.09, 14), new THREE.MeshLambertMaterial({ map: TX.crossDeck }));
      TX.crossDeck.repeat.set(1, 2);
      deck.position.set(o.x, o.y + 0.335, o.z);
      deck.rotation.y = Math.atan2(o.tx, o.tz);
      group.add(deck);
      // 경고등 4개 (양쪽 접근 방향 × 좌우)
      var postMat = new THREE.MeshLambertMaterial({ color: 0x20242c });
      var buckMat = new THREE.MeshBasicMaterial({ map: TX.hazard });
      [-1, 1].forEach(function (dirS) {   // dirS: -1 = 열차 접근 앞쪽, +1=뒤쪽
        [-1, 1].forEach(function (sd) {
          var ss = crossingS + dirS * 8.5, dd = sd * 6.4;
          tr.sample(ss, o);
          var px = o.x + o.rx * dd, pz = o.z + o.rz * dd;
          var post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.4, 6), postMat);
          post.position.set(px, o.y + 1.7, pz); group.add(post);
          var yaw = Math.atan2(o.tx, o.tz);
          // X 표지
          for (var k = 0; k < 2; k++) {
            var bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 0.05), buckMat);
            bar.position.set(px, o.y + 3.25, pz); bar.rotation.y = yaw; bar.rotation.z = (k === 0 ? 1 : -1) * 0.62;
            group.add(bar);
          }
          // 경고등 2개 (빨간 원 + 글로우)
          var lights = [];
          for (var li = 0; li < 2; li++) {
            var lx = li === 0 ? -0.32 : 0.32;
            var bulb = new THREE.Mesh(new THREE.CircleGeometry(0.19, 14), new THREE.MeshBasicMaterial({ color: 0x551111 }));
            var rim = new THREE.Mesh(new THREE.CircleGeometry(0.26, 14), new THREE.MeshBasicMaterial({ color: 0x111318 }));
            rim.position.set(px + Math.cos(yaw) * 0, o.y + 2.5, pz);
            rim.rotation.y = yaw + (dirS > 0 ? 0 : Math.PI);
            bulb.position.copy(rim.position);
            bulb.rotation.copy(rim.rotation);
            // 접선 방향 오프셋(좌우)
            var off = lx * sd;
            rim.position.x += o.rx * off; rim.position.z += o.rz * off;
            bulb.position.x = rim.position.x + (dirS > 0 ? 1 : -1) * o.tx * 0.05;
            bulb.position.z = rim.position.z + (dirS > 0 ? 1 : -1) * o.tz * 0.05;
            group.add(rim); group.add(bulb);
            lights.push(bulb);
          }
          // 글로우 스프라이트 (Points 2개)
          var gp = new Float32Array([px - o.rx * 0.32 * sd, o.y + 2.5, pz - o.rz * 0.32 * sd, px + o.rx * 0.32 * sd, o.y + 2.5, pz + o.rz * 0.32 * sd]);
          var gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
          var gpm = new THREE.PointsMaterial({ color: 0xff3a1a, size: 3.2, sizeAttenuation: true, map: TX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
          var glowP = new THREE.Points(gg, gpm);
          group.add(glowP);
          blinkers.push({ s: ss, side: sd, a: lights[0], b: lights[1], glow: glowP, gp: gpm });
        });
      });
      // 차단기 팔 (양측 1개씩)
      [-1, 1].forEach(function (sd) {
        var ss = crossingS + sd * 11.5;
        tr.sample(ss, o);
        var dd = sd * 6.9;
        var bx = o.x + o.rx * dd, bz = o.z + o.rz * dd;
        var base = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.25, 0.4), postMat);
        base.position.set(bx, o.y + 0.625, bz); group.add(base);
        var baseG = new THREE.Group();
        baseG.position.set(bx, o.y + 1.15, bz);
        baseG.rotation.y = Math.atan2(o.tx, o.tz); // 로컬 X=오른쪽, Z=진행방향
        var pivot = new THREE.Group();
        var armTex = TX.hazard.clone(); armTex.repeat.set(3, 1); armTex.needsUpdate = true;
        var arm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.14), new THREE.MeshBasicMaterial({ map: armTex }));
        arm.position.x = -sd * 2.8; // 선로 쪽으로 뻗음
        pivot.add(arm);
        baseG.add(pivot);
        group.add(baseG);
        gates.push({ pivot: pivot, sd: sd, s: ss, angle: 1 });
      });
    })();

    /* ---------- 스파크 파티클 ---------- */
    var MAXP = opts.maxParticles || 420;
    var pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3);
    var parts = [];
    for (var pi = 0; pi < MAXP; pi++) { pPos[pi * 3 + 1] = -999; parts.push(null); }
    var sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    var sparkMat = new THREE.PointsMaterial({ size: 0.56, map: TX.spark, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    var sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.frustumCulled = false;
    scene.add(sparkPoints);
    var pCursor = 0;
    function spawnSpark(x, y, z, vx, vy, vz, life, hot) {
      var i = pCursor; pCursor = (pCursor + 1) % MAXP;
      parts[i] = { x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, life: life, max: life, hot: hot === undefined ? 1 : hot };
    }
    function updateSparks(dt) {
      var any = false;
      for (var i = 0; i < MAXP; i++) {
        var p = parts[i];
        if (!p) continue;
        any = true;
        p.life -= dt;
        if (p.life <= 0) { parts[i] = null; pPos[i * 3 + 1] = -999; pCol[i * 3] = pCol[i * 3 + 1] = pCol[i * 3 + 2] = 0; continue; }
        p.vy -= 11 * dt;
        p.vx *= (1 - 1.2 * dt); p.vz *= (1 - 1.2 * dt);
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.06) { p.y = 0.06; p.vy = Math.abs(p.vy) * 0.35; }
        var t = p.life / p.max;
        var f = Math.min(1, t * 2.4);
        pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z;
        pCol[i * 3] = f; pCol[i * 3 + 1] = f * (0.32 + 0.62 * t * p.hot); pCol[i * 3 + 2] = f * (0.06 + 0.32 * t * t * p.hot);
      }
      sparkGeo.attributes.position.needsUpdate = true;
      sparkGeo.attributes.color.needsUpdate = true;
      return any;
    }
    function liveSparks() { var n = 0; for (var i = 0; i < MAXP; i++) if (parts[i]) n++; return n; }

    /* ---------- 월드 업데이트 ---------- */
    var gateT = [1, 1];
    function update(dt, time, info) {
      info = info || {};
      // 건널목 경고등 점멸 (교대)
      var ph = Math.floor(time * 2.4) % 2;
      for (var i = 0; i < blinkers.length; i++) {
        var b = blinkers[i];
        var onA = (ph === 0);
        b.a.material.color.setHex(onA ? 0xff2a12 : 0x4a0d08);
        b.b.material.color.setHex(onA ? 0x4a0d08 : 0xff2a12);
        b.glow.position.x = onA ? 0 : 0;
        // 글로우 좌표를 켜진 전구 쪽으로 이동
        var pos = b.glow.geometry.attributes.position;
        var lx = onA ? -0.32 : 0.32;
        var o = {};
        tr.sample(b.s, o);
        var cxp = o.x + o.rx * (b.side * 6.4) + o.rx * (lx * b.side), czp = o.z + o.rz * (b.side * 6.4) + o.rz * (lx * b.side);
        pos.setXYZ(0, cxp, o.y + 2.5, czp); pos.setXYZ(1, cxp, o.y + 2.5, czp);
        pos.needsUpdate = true;
      }
      // 차단기 팔: 열차(플레이어/데모)가 240m 이내면 닫힘
      var near = false;
      if (info.playerS !== undefined) {
        var dd = Math.abs(((info.playerS - crossingS + L * 1.5) % L) - L * 0.5);
        near = dd < 230;
      }
      for (var k = 0; k < gates.length; k++) {
        var gt = gates[k];
        var target = near ? 0 : 1; // 0=닫힘(수평), 1=열림(수직 위)
        gateT[k] += (target - gateT[k]) * Math.min(1, dt * 2.2);
        // 수평 자세(0=닫힘)에서 위로 들어올림: 로컬 Z(진행)축 회전
        gt.pivot.rotation.z = -gt.sd * gateT[k] * 1.25;
      }
      updateSparks(dt);
    }

    return {
      scene: scene, group: group, track: tr, L: L, N: N, ds: ds,
      marks: m, zones: tr.zones, sample: tr.sample,
      crossingS: crossingS, stationS: [8, 262], startS: 95,
      tunnel: [m.tun1.s0, m.tun3.s1], bridge: [m.bridge.s0, m.desc.s1],
      update: update, spawnSpark: spawnSpark, liveSparks: liveSparks,
      textures: TX,
      info: function () {
        var zc = { sharp: [], medium: [] };
        tr.zones.forEach(function (z) {
          var rec = { s0: Math.round(z.s0), s1: Math.round(z.s1), dir: z.dir < 0 ? 'L' : 'R', rmin: Math.round(z.rmin) };
          if (z.z === 2) zc.sharp.push(rec); else zc.medium.push(rec);
        });
        return {
          length: Math.round(L * 10) / 10, samples: N, lanes: 2, rails: railD.length,
          curves: { sharp: zc.sharp, medium: zc.medium },
          buildings: tr._buildings || 0,
          crossingS: Math.round(crossingS), tunnel: [Math.round(m.tun1.s0), Math.round(m.tun3.s1)],
          bridge: [Math.round(m.bridge.s0), Math.round(m.desc.s1)], station: [8, 262], startS: 95
        };
      }
    };
  };

  window.RailDWorld = RailDWorld;
})();
