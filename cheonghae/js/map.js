/* 청해특별시 v1.0 — 가로 해안 지도 캔버스 렌더러 + 카메라 + 주민 토큰 + 교통/철도/지하철 애니메이션 */
(function (CH) {
  'use strict';
  var D = CH.DB;
  var W0 = D.WORLD.w, H0 = D.WORLD.h;
  var Map = CH.Map = {};

  Map.cam = { x: W0 / 2, y: H0 / 2, scale: 0.3 };
  Map.tween = null;
  Map.fitMode = true;
  Map.selectedResident = null;
  Map.selectedDistrict = null;
  Map.tokens = {};
  Map.pins = [];
  Map.vehicles = [];
  Map.subTrain = null;
  Map.railTrains = [];
  Map.emerg = { police: [], fire: [], amb: [] };
  Map.ready = false;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  Map.init = function (stage, card) {
    Map.stage = stage; Map.card = card;
    Map.canvas = document.createElement('canvas');
    Map.canvas.className = 'map-canvas';
    stage.insertBefore(Map.canvas, stage.firstChild);
    Map.ctx = Map.canvas.getContext('2d');
    Map.dpr = Math.min(2, window.devicePixelRatio || 1);
    Map.resize();
    Map.buildPins();
    Map.buildTokens();
    Map.initTrains();
    /* pointer events */
    stage.addEventListener('pointerdown', Map.onDown);
    window.addEventListener('pointermove', Map.onMove);
    window.addEventListener('pointerup', Map.onUp);
    stage.addEventListener('wheel', Map.onWheel, { passive: false });
    if (window.ResizeObserver) {
      Map._ro = new ResizeObserver(function () { Map.resize(); });
      Map._ro.observe(stage);
    } else {
      window.addEventListener('resize', function () { Map.resize(); });
    }
    Map.ready = true;
    /* 초기 카메라: 세로 좁은 화면은 청해구 중심, 넓은 화면은 전체 보기 */
    if (window.innerWidth <= 760) {
      var d = D.districtById('cheonghae');
      Map.cam = Map.focusCam(d);
      Map.fitMode = false;
    } else {
      Map.fitAll(true);
    }
  };

  Map.resize = function () {
    if (!Map.stage) return;
    var r = Map.stage.getBoundingClientRect();
    Map.W = Math.max(50, Math.round(r.width));
    Map.H = Math.max(50, Math.round(r.height));
    Map.canvas.width = Math.round(Map.W * Map.dpr);
    Map.canvas.height = Math.round(Map.H * Map.dpr);
    Map.canvas.style.width = Map.W + 'px';
    Map.canvas.style.height = Map.H + 'px';
    if (Map.fitMode) { Map.cam = Map.fitCam(); } else Map.clampCam();
  };

  Map.fitCam = function () {
    var sc = Math.min(Map.W / W0, Map.H / H0) * 0.985;
    return { x: W0 / 2, y: H0 / 2, scale: sc };
  };
  Map.focusCam = function (d) {
    var dw = d.x1 - d.x0;
    var cx = (d.x0 + d.x1) / 2;
    var sc = Math.min(Map.W / (dw * 1.16), Map.H / 365);
    sc = clamp(sc, 0.42, 1.75);
    var hw = Map.W / (2 * sc), hh = Map.H / (2 * sc);
    cx = hw * 2 >= W0 ? W0 / 2 : clamp(cx, hw, W0 - hw);
    var cy = hh * 2 >= H0 ? H0 / 2 : clamp(302, hh, H0 - hh);
    return { x: cx, y: cy, scale: sc };
  };
  Map.project = function (wx, wy) {
    return { x: (wx - Map.cam.x) * Map.cam.scale + Map.W / 2, y: (wy - Map.cam.y) * Map.cam.scale + Map.H / 2 };
  };
  Map.unproject = function (sx, sy) {
    return { x: Map.cam.x + (sx - Map.W / 2) / Map.cam.scale, y: Map.cam.y + (sy - Map.H / 2) / Map.cam.scale };
  };
  Map.clampCam = function () {
    var c = Map.cam;
    c.scale = clamp(c.scale, 0.2, 2.6);
    var hw = Map.W / (2 * c.scale), hh = Map.H / (2 * c.scale);
    if (hw * 2 >= W0) c.x = W0 / 2; else c.x = clamp(c.x, hw, W0 - hw);
    if (hh * 2 >= H0) c.y = H0 / 2; else c.y = clamp(c.y, hh, H0 - hh);
  };
  Map.tweenTo = function (to, dur) {
    Map.tween = { from: { x: Map.cam.x, y: Map.cam.y, scale: Map.cam.scale }, to: to, t0: performance.now(), dur: dur || 420 };
    Map.fitMode = false;
  };
  Map.fitAll = function (instant) {
    var to = Map.fitCam();
    if (instant) { Map.cam = to; Map.fitMode = true; Map.tween = null; return; }
    Map.tweenTo(to, 420);
    Map._afterTweenFit = true;
  };
  Map.focusDistrict = function (id, silent) {
    var d = D.districtById(id);
    Map.selectedDistrict = id;
    Map._afterTweenFit = false;
    Map.tweenTo(Map.focusCam(d), 420);
    Map.updatePinActive();
    if (!silent) CH.emit('selectdistrict', id);
  };
  Map.zoomBy = function (factor) {
    var to = { x: Map.cam.x, y: Map.cam.y, scale: clamp(Map.cam.scale * factor, 0.2, 2.6) };
    Map.tweenTo(to, 220);
    Map._afterTweenFit = false;
  };
  Map.zoomAt = function (sx, sy, factor) {
    var c = Map.cam;
    var ns = clamp(c.scale * factor, 0.2, 2.6);
    var wx = c.x + (sx - Map.W / 2) / c.scale, wy = c.y + (sy - Map.H / 2) / c.scale;
    c.scale = ns;
    c.x = wx - (sx - Map.W / 2) / ns;
    c.y = wy - (sy - Map.H / 2) / ns;
    Map.fitMode = false; Map._afterTweenFit = false;
    Map.clampCam();
  };

  /* ---------- 포인터 ---------- */
  Map.onDown = function (e) {
    if (e.target.closest && e.target.closest('.res-token, .district-pin, .map-card-panel, .map-legend')) return;
    Map._drag = { sx: e.clientX, sy: e.clientY, cx: Map.cam.x, cy: Map.cam.y, moved: false };
    Map.tween = null; Map._afterTweenFit = false;
  };
  Map.onMove = function (e) {
    if (!Map._drag) return;
    var dx = e.clientX - Map._drag.sx, dy = e.clientY - Map._drag.sy;
    if (!Map._drag.moved && Math.abs(dx) + Math.abs(dy) > 5) { Map._drag.moved = true; Map.fitMode = false; }
    if (Map._drag.moved) {
      Map.cam.x = Map._drag.cx - dx / Map.cam.scale;
      Map.cam.y = Map._drag.cy - dy / Map.cam.scale;
      Map.clampCam();
    }
  };
  Map.onUp = function (e) {
    if (!Map._drag) return;
    var wasDrag = Map._drag.moved; Map._drag = null;
    if (wasDrag) return;
    if (e.target.closest && e.target.closest('.res-token, .district-pin, .map-card-panel, .map-legend')) return;
    var rect = Map.stage.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
    var sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    var wp = Map.unproject(sx, sy);
    if (wp.y > 500) return; /* 바다 클릭은 무시 */
    /* 랜드마크 히트 테스트 */
    var hit = null, bd = 30;
    for (var i = 0; i < D.LANDMARKS.length; i++) {
      var lm = D.LANDMARKS[i], p = Map.project(lm.x, lm.y);
      var d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bd) { bd = d; hit = lm; }
    }
    if (hit) { CH.emit('selectlandmark', hit); return; }
    var dist = D.districtAtX(wp.x);
    Map.focusDistrict(dist.id);
  };
  Map.onWheel = function (e) {
    e.preventDefault();
    var rect = Map.stage.getBoundingClientRect();
    var sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    Map.zoomAt(sx, sy, e.deltaY < 0 ? 1.14 : 0.88);
  };

  /* ---------- DOM 핀·토큰 ---------- */
  Map.buildPins = function () {
    Map.pinWrap = document.createElement('div');
    Map.pinWrap.className = 'pin-layer';
    Map.stage.appendChild(Map.pinWrap);
    Map.pins = [];
    D.DISTRICTS.forEach(function (d) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'district-pin';
      b.style.setProperty('--dc', d.color);
      b.innerHTML = '<span class="dp-dot"></span><span class="dp-name">' + d.name + '</span><span class="dp-tag">' + d.tag + '</span>';
      b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        Map.focusDistrict(d.id);
      });
      Map.pinWrap.appendChild(b);
      Map.pins.push({ d: d, el: b });
    });
  };
  Map.updatePinActive = function () {
    Map.pins.forEach(function (p) { p.el.classList.toggle('active', p.d.id === Map.selectedDistrict); });
  };
  Map.buildTokens = function () {
    if (Map.tokenWrap) Map.tokenWrap.remove();
    Map.tokenWrap = document.createElement('div');
    Map.tokenWrap.className = 'token-layer';
    Map.stage.appendChild(Map.tokenWrap);
    Map.tokens = {};
    (CH.Sim.residents || []).forEach(function (r) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'res-token';
      b.dataset.id = r.id;
      b.style.setProperty('--rc', r.color);
      b.title = r.name + ' · ' + r.role;
      b.innerHTML = '<span class="tk-emoji">' + r.emoji + '</span><span class="tk-name">' + r.name + '</span>';
      b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      b.addEventListener('click', function (e) { e.stopPropagation(); Map.selectResident(r.id); });
      Map.tokenWrap.appendChild(b);
      Map.tokens[r.id] = b;
    });
  };
  Map.selectResident = function (id) {
    Map.selectedResident = id;
    Object.keys(Map.tokens).forEach(function (k) { Map.tokens[k].classList.toggle('sel', k === id); });
    var r = CH.Sim.resById(id);
    if (r) CH.emit('residentsel', r);
  };
  Map.clearSelection = function () {
    Map.selectedResident = null;
    Object.keys(Map.tokens).forEach(function (k) { Map.tokens[k].classList.remove('sel'); });
  };

  /* ---------- 철도 · 지하철 초기화 ---------- */
  Map.initTrains = function () {
    Map.subTrain = { x: 165, dir: 1, pauseT: 1.0, nextIdx: 1 };
    Map.railTrains = [
      { kind: 'ktx', x: -60, dir: 1, pauseT: 0, stationIdx: 0, speed: 150 },
      { kind: 'freightH', x: 1700, dir: -1, pauseT: 0, stationIdx: 1, speed: 95 },
      { kind: 'freightS', x: 860, dir: -1, pauseT: 2.5, stationIdx: 0, speed: 80 }
    ];
  };

  /* ---------- 메인 프레임 ---------- */
  Map.frame = function (dtReal) {
    if (!Map.ready) return;
    var t = performance.now() / 1000;
    var s = CH.Sim.state;
    var sp = s.speed;
    var dtm = dtReal * sp;
    var g = CH.Sim.gameTime();
    var li = Map.lightInfo(g.hour, s.weather.type);
    Map._night = li.night;
    /* 카메라 트윈 */
    if (Map.tween) {
      var tw = Map.tween, k = clamp((performance.now() - tw.t0) / tw.dur, 0, 1);
      var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      Map.cam.x = tw.from.x + (tw.to.x - tw.from.x) * e;
      Map.cam.y = tw.from.y + (tw.to.y - tw.from.y) * e;
      Map.cam.scale = tw.from.scale + (tw.to.scale - tw.from.scale) * e;
      if (k >= 1) { Map.tween = null; if (Map._afterTweenFit) { Map.fitMode = true; Map._afterTweenFit = false; } }
    }
    Map.updateTrains(dtm, t);
    Map.updateTraffic(dtm, t);
    Map.updateEmerg(dtm, t);
    Map.draw(t, li);
    Map.syncDom();
  };

  Map.lightInfo = function (hour, weather) {
    var night = 0, dusk = 0;
    if (hour >= 20 || hour < 5) night = 1;
    else if (hour >= 18) night = (hour - 18) / 2;
    else if (hour < 7) night = 1 - (hour - 5) / 2;
    if (hour >= 17 && hour < 19.5) dusk = Math.sin((hour - 17) / 2.5 * Math.PI);
    if (weather === '흐림' || weather === '비' || weather === '태풍') night = Math.min(1, night * 1.15 + 0.12);
    return { night: clamp(night, 0, 1), dusk: clamp(dusk, 0, 1) };
  };

  /* ---------- 열차 업데이트 ---------- */
  Map.updateTrains = function (dtm, t) {
    var s = CH.Sim.state, ev = s.events;
    /* 지하철 1호선: 5개 역 왕복 */
    var st = D.SUBWAY.stations, sub = Map.subTrain;
    if (sub.pauseT > 0) sub.pauseT -= dtm;
    else {
      var spd = (ev.subway_delay ? 18 : 44) * (s.policies.freeTransit ? 1 : 1);
      var nx = sub.x + sub.dir * spd * dtm;
      var stn = st[sub.nextIdx];
      if (sub.dir > 0 && nx >= stn.x) { sub.x = stn.x; sub.pauseT = ev.subway_delay ? 3.5 : 1.4; sub.nextIdx++; if (sub.nextIdx >= st.length) { sub.nextIdx = st.length - 2; sub.dir = -1; } }
      else if (sub.dir < 0 && nx <= stn.x) { sub.x = stn.x; sub.pauseT = ev.subway_delay ? 3.5 : 1.4; sub.nextIdx--; if (sub.nextIdx < 0) { sub.nextIdx = 1; sub.dir = 1; } }
      else sub.x = nx;
    }
    /* 기차: KTX 여객, 해성 화물, 청해제철 원료 화물 */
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

  /* ---------- 도로 차량 ---------- */
  var CAR_COLORS = ['#e9edf2', '#5a7fb5', '#c95b4a', '#4f7d62', '#8b8f98', '#d9a441', '#6d6a8f', '#3e5568'];
  Map.updateTraffic = function (dtm, t) {
    var s = CH.Sim.state, p = s.policies, ev = s.events;
    var rush = CH.Sim.isRushHour(CH.Sim.gameTime().hour);
    var cong = CH.Sim.trafficCongestion();
    var want = {
      car: 6 + ((rush || cong > 58) ? 5 : 0) + (ev.steel_boost ? 2 : 0) + (ev.factory ? 1 : 0),
      bus: 2 + (p.busMore ? 2 : 0) + (p.freeTransit ? 1 : 0),
      taxi: 2 + (ev.taxi_refuse ? 1 : 0)
    };
    ['car', 'bus', 'taxi'].forEach(function (type) {
      var cur = Map.vehicles.filter(function (v) { return v.type === type; });
      while (cur.length < want[type]) {
        var v = { type: type, color: pick(CAR_COLORS), road: Math.random() < 0.55 ? 'blvd' : 'main', dir: Math.random() < 0.5 ? 1 : -1, x: rnd(-120, 1700), off: rnd(0, 6) };
        if (Math.random() < 0.5) v.dir = 1;
        Map.vehicles.push(v); cur.push(v);
      }
      while (cur.length > want[type]) { var rm = cur.pop(); Map.vehicles.splice(Map.vehicles.indexOf(rm), 1); }
    });
    var factor = clamp(1.12 - cong * 0.0078, 0.28, 1.05);
    Map.vehicles.forEach(function (v) {
      var base = v.type === 'bus' ? 38 : v.type === 'taxi' ? 50 : 46;
      v.x += v.dir * base * factor * dtm;
      if (v.x > 1780) { v.x = -70; v.road = Math.random() < 0.55 ? 'blvd' : 'main'; v.dir = Math.random() < 0.5 ? 1 : -1; v.color = pick(CAR_COLORS); }
      if (v.x < -70) { v.x = 1780; v.road = Math.random() < 0.55 ? 'blvd' : 'main'; v.dir = Math.random() < 0.5 ? 1 : -1; }
    });
  };

  /* ---------- 긴급 차량 (경찰·소방·구급) ---------- */
  Map.updateEmerg = function (dtm, t) {
    var need = CH.Sim.getDispatches();
    var sets = [['police', need.police], ['fire', need.fire], ['amb', need.ambulance]];
    var self = Map;
    sets.forEach(function (pair) {
      var type = pair[0], list = pair[1] || [], arr = Map.emerg[type];
      while (arr.length < list.length) {
        arr.push({ x: -60, dir: 1, targetX: list[arr.length].targetX, state: 'to', dwell: 0, seed: Math.random() * 10 });
      }
      while (arr.length > list.length) arr.pop();
      arr.forEach(function (v, i) {
        var tgt = list[i] ? list[i].targetX : null;
        v.targetX = tgt;
        var aim = tgt != null ? tgt : (v.patrolX != null ? v.patrolX : (v.patrolX = rnd(200, 1500)));
        if (v.state === 'dwell') {
          v.dwell -= dtm;
          if (v.dwell <= 0) {
            v.state = 'to';
            if (v.targetX != null) { v.patrolX = rnd(180, 1520); }
            else v.patrolX = rnd(150, 1550);
          }
          return;
        }
        var spd = 64 * clamp(1.2 - CH.Sim.trafficCongestion() * 0.0025, 0.7, 1.2) * dtm;
        var diff = aim - v.x;
        if (Math.abs(diff) < 3) {
          v.x = aim;
          if (v.targetX != null) { v.state = 'dwell'; v.dwell = 6.5; }
          else { v.patrolX = rnd(150, 1550); }
        } else v.x += Math.sign(diff) * Math.min(spd, Math.abs(diff));
        v.dir = diff >= 0 ? 1 : -1;
      });
    });
  };

  /* ---------- 렌더링 ---------- */
  Map.applyWorld = function () {
    var c = Map.ctx, cam = Map.cam, dpr = Map.dpr;
    c.setTransform(dpr * cam.scale, 0, 0, dpr * cam.scale, dpr * (Map.W / 2 - cam.x * cam.scale), dpr * (Map.H / 2 - cam.y * cam.scale));
  };
  Map.applyScreen = function () {
    var c = Map.ctx, dpr = Map.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  Map.draw = function (t, li) {
    var c = Map.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, Map.canvas.width, Map.canvas.height);
    var s = CH.Sim.state, ev = s.events;
    Map.applyWorld();
    Map.drawSkySea(c, t, li, s, ev);
    Map.drawLand(c, t, li, s);
    Map.drawDistrictTints(c, li);
    Map.drawTexture(c, li);
    Map.drawRail(c);
    Map.drawRoads(c);
    Map.drawSubwayLine(c, s);
    Map.drawBeach(c, t);
    Map.drawSeaWaves(c, t, ev);
    Map.drawBoats(c, t, li);
    /* 밤/황혼 틴트 (배경 위) */
    if (li.dusk > 0.02) { c.fillStyle = 'rgba(255,138,70,' + (0.13 * li.dusk) + ')'; c.fillRect(-100, 0, W0 + 200, 640); }
    if (li.night > 0.02) { c.fillStyle = 'rgba(9,22,48,' + (0.58 * li.night) + ')'; c.fillRect(-100, -10, W0 + 200, 660); }
    /* 랜드마크 */
    var labels = [];
    Map.drawLandmarks(c, t, li, s, labels);
    /* 열차·차량 (스크린 좌표) */
    Map.applyScreen();
    Map.drawTrains(c, t, li, s);
    Map.drawVehicles(c, t, s, li);
    Map.drawEmerg(c, t, s);
    Map.drawWeather(c, t, s, ev);
    Map.drawFire(c, t, ev);
    Map.drawFireworks(c, t, ev);
    /* 라벨 */
    Map.drawLabels(c, labels, li, s);
  };

  Map.drawSkySea = function (c, t, li, s, ev) {
    /* 하늘 (월드 밖 위쪽) */
    var visTop = Map.cam.y - Map.H / (2 * Map.cam.scale);
    if (visTop < 0) {
      var g = c.createLinearGradient(0, Math.min(visTop, -360), 0, 0);
      g.addColorStop(0, li.night > 0.5 ? '#0e1f3d' : '#bfe3f3');
      g.addColorStop(1, li.night > 0.5 ? '#27406b' : '#f0f9fd');
      c.fillStyle = g; c.fillRect(-120, -1400, W0 + 240, 1420);
      /* 해 */
      if (li.night < 0.7) {
        var sunX = 1440, sunY = -80;
        c.save(); c.globalAlpha = 1 - li.night * 0.8;
        var sg = c.createRadialGradient(sunX, sunY, 6, sunX, sunY, 70);
        sg.addColorStop(0, 'rgba(255,230,150,.95)'); sg.addColorStop(0.35, 'rgba(255,214,120,.55)'); sg.addColorStop(1, 'rgba(255,214,120,0)');
        c.fillStyle = sg; c.beginPath(); c.arc(sunX, sunY, 70, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffe28a'; c.beginPath(); c.arc(sunX, sunY, 26, 0, Math.PI * 2); c.fill();
        c.restore();
      }
      /* 달·별 (밤) */
      if (li.night > 0.4) {
        c.save(); c.globalAlpha = (li.night - 0.4) * 1.4;
        c.fillStyle = '#f4f0d0'; c.beginPath(); c.arc(260, -70, 18, 0, Math.PI * 2); c.fill();
        c.fillStyle = li.night > 0.5 ? '#27406b' : '#bfe3f3'; c.beginPath(); c.arc(270, -76, 15, 0, Math.PI * 2); c.fill();
        for (var i = 0; i < 26; i++) {
          var sx = (i * 197) % W0, sy = -130 + ((i * 61) % 120);
          c.globalAlpha = (li.night - 0.4) * (0.5 + 0.5 * Math.sin(t * 2 + i));
          c.fillStyle = '#fff'; c.fillRect(sx, sy, 1.6, 1.6);
        }
        c.restore();
      }
      /* 넓은 화면(데스크톱) 하늘 워터마크 */
      if (visTop < -230) {
        var wy = Math.max(-235, Math.min(-105, visTop * 0.52));
        c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = li.night > 0.5 ? 'rgba(210,228,250,.5)' : 'rgba(255,255,255,.72)';
        c.font = '800 74px "Pretendard Variable", Pretendard, "Noto Sans KR", sans-serif';
        c.fillText('청해특별시', 850, wy - 34);
        c.fillStyle = li.night > 0.5 ? 'rgba(170,200,235,.55)' : 'rgba(40,96,150,.55)';
        c.font = '700 20px "Pretendard Variable", Pretendard, sans-serif';
        c.fillText('CHEONGHAE SPECIAL CITY  ·  ' + s.slogan, 850, wy + 26);
        c.restore();
      }
      /* 구름 */
      c.save();
      for (var k = 0; k < 4; k++) {
        var cx = ((k * 480 + t * (7 + k * 2)) % (W0 + 300)) - 150, cy = -150 + k * 32 + (k % 2) * 20;
        c.globalAlpha = 0.55 - li.night * 0.3;
        c.fillStyle = li.night > 0.5 ? '#8ea3c4' : '#ffffff';
        c.beginPath();
        c.arc(cx, cy, 22, 0, Math.PI * 2); c.arc(cx + 22, cy - 8, 26, 0, Math.PI * 2); c.arc(cx + 48, cy, 20, 0, Math.PI * 2); c.arc(cx + 24, cy + 8, 24, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    /* 바다 기본 */
    var sg2 = c.createLinearGradient(0, 470, 0, 900);
    sg2.addColorStop(0, li.night > 0.5 ? '#1c3e5e' : '#bfe6ef');
    sg2.addColorStop(0.25, li.night > 0.5 ? '#123350' : '#6fc0d8');
    sg2.addColorStop(0.6, li.night > 0.5 ? '#0a2238' : '#2a86ab');
    sg2.addColorStop(1, li.night > 0.5 ? '#061626' : '#15577a');
    c.fillStyle = sg2; c.fillRect(-120, 470, W0 + 240, 900);
  };

  Map.drawLand = function (c, t, li, s) {
    D.DISTRICTS.forEach(function (d) {
      c.fillStyle = d.soft;
      c.fillRect(d.x0, 0, d.x1 - d.x0, 474);
    });
    /* 꼭대기 언덕 */
    var hg = c.createLinearGradient(0, 0, 0, 110);
    hg.addColorStop(0, '#d3e6d2'); hg.addColorStop(1, '#c2dccb');
    c.fillStyle = hg;
    c.beginPath(); c.moveTo(-10, 116);
    for (var x = -10; x <= W0 + 10; x += 20) {
      var y = 78 + Math.sin(x * 0.0075 + 0.6) * 22 + Math.sin(x * 0.02) * 7;
      c.lineTo(x, y);
    }
    c.lineTo(W0 + 10, 116); c.lineTo(W0 + 10, 0); c.lineTo(-10, 0); c.closePath(); c.fill();
    c.fillStyle = '#b6d4c3';
    c.beginPath(); c.moveTo(-10, 132);
    for (var x2 = -10; x2 <= W0 + 10; x2 += 24) {
      var y2 = 104 + Math.sin(x2 * 0.011 + 2.1) * 16;
      c.lineTo(x2, y2);
    }
    c.lineTo(W0 + 10, 132); c.lineTo(W0 + 10, 0); c.lineTo(-10, 0); c.closePath(); c.fill();
    /* 언덕 나무 점 */
    c.fillStyle = 'rgba(72,120,92,.5)';
    for (var i = 0; i < 70; i++) {
      var tx = (i * 233 + 40) % W0, ty = 88 + (i * 17) % 26;
      c.beginPath(); c.arc(tx, ty, 2.2, 0, Math.PI * 2); c.fill();
    }
  };

  Map.drawDistrictTints = function (c, li) {
    D.DISTRICTS.forEach(function (d) {
      /* 구역별 옅은 그라데이션 + 경계선 */
      var g = c.createLinearGradient(d.x0, 0, d.x1, 0);
      g.addColorStop(0, d.color + '0a'); g.addColorStop(1, d.color + '14');
      c.fillStyle = g; c.fillRect(d.x0, 110, d.x1 - d.x0, 360);
      if (d.x0 > 0) {
        c.strokeStyle = 'rgba(30,52,78,.18)'; c.lineWidth = 1.4; c.setLineDash([6, 6]);
        c.beginPath(); c.moveTo(d.x0, 105); c.lineTo(d.x0, 462); c.stroke(); c.setLineDash([]);
      }
    });
  };

  /* 작은 집·건물 텍스처 (결정적) */
  Map.drawTexture = function (c, li) {
    var blocked = D.LANDMARKS.map(function (l) { return { x: l.x, y: l.y }; });
    D.DISTRICTS.forEach(function (d, di) {
      var rows = [212, 238, 264, 330, 356, 384, 408];
      var k = 0;
      for (var r = 0; r < rows.length; r++) {
        for (var x = d.x0 + 16; x < d.x1 - 12; x += 21) {
          k++;
          var hx = x + ((k * 37 + di * 11) % 9) - 4, hy = rows[r] + ((k * 13) % 7) - 3;
          if (hy < 200 || (hy > 280 && hy < 318) || hy > 416) continue;
          /* 도로/세로길 회피 */
          var nearRoad = false;
          for (var si = 0; si < D.STREETS.length; si++) if (Math.abs(hx - D.STREETS[si]) < 13) { nearRoad = true; break; }
          if (nearRoad) continue;
          var nearLm = false;
          for (var li2 = 0; li2 < blocked.length; li2++) {
            if (Math.abs(hx - blocked[li2].x) < 42 && hy > blocked[li2].y - 62 && hy < blocked[li2].y + 8) { nearLm = true; break; }
          }
          if (nearLm) continue;
          var hue = (di * 53 + k * 29) % 360;
          var wall = 'hsl(' + hue + ',28%,' + (84 - (k % 3) * 3) + '%)';
          var roof = 'hsl(' + hue + ',38%,' + (58 - (k % 4) * 5) + '%)';
          var w = 11 + (k % 3) * 2, h = 7 + (k % 2) * 2;
          c.fillStyle = wall; c.fillRect(hx - w / 2, hy - h, w, h);
          c.fillStyle = roof; c.beginPath(); c.moveTo(hx - w / 2 - 1, hy - h); c.lineTo(hx + w / 2 + 1, hy - h); c.lineTo(hx + w / 2 - 2, hy - h - 4); c.lineTo(hx - w / 2 + 2, hy - h - 4); c.closePath(); c.fill();
          if (li.night > 0.4 && (k % 3 === 0)) { c.fillStyle = 'rgba(255,220,130,' + (0.85 * li.night) + ')'; c.fillRect(hx - 2, hy - h + 2, 3, 3); }
        }
      }
    });
  };

  Map.drawRail = function (c) {
    var y = D.WORLD.railY;
    c.fillStyle = '#d9d1c1'; c.fillRect(-10, y - 9, W0 + 20, 18);
    c.strokeStyle = '#b9ae9a'; c.lineWidth = 1; c.beginPath(); c.moveTo(-10, y - 9); c.lineTo(W0 + 10, y - 9); c.moveTo(-10, y + 9); c.lineTo(W0 + 10, y + 9); c.stroke();
    c.strokeStyle = '#8d8272'; c.lineWidth = 2.4;
    for (var x = 4; x < W0; x += 11) { c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x, y + 7); c.stroke(); }
    c.strokeStyle = '#5c6775'; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(-10, y - 3.2); c.lineTo(W0 + 10, y - 3.2); c.moveTo(-10, y + 3.2); c.lineTo(W0 + 10, y + 3.2); c.stroke();
  };

  Map.drawRoads = function (c) {
    /* 세로 간선 */
    D.STREETS.forEach(function (sx) {
      c.fillStyle = '#f5f2ea'; c.fillRect(sx - 6, 188, 12, 240);
      c.strokeStyle = '#d6cfc2'; c.lineWidth = 1.2; c.strokeRect(sx - 6, 188, 12, 240);
      c.strokeStyle = '#dccba8'; c.lineWidth = 1; c.setLineDash([4, 5]);
      c.beginPath(); c.moveTo(sx, 194); c.lineTo(sx, 420); c.stroke(); c.setLineDash([]);
    });
    /* 청해대로 */
    c.fillStyle = '#f5f2ea'; c.fillRect(-10, 293, W0 + 20, 10);
    c.strokeStyle = '#d6cfc2'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-10, 293); c.lineTo(W0 + 10, 293); c.moveTo(-10, 303); c.lineTo(W0 + 10, 303); c.stroke();
    c.strokeStyle = '#dccba8'; c.lineWidth = 1.1; c.setLineDash([8, 7]);
    c.beginPath(); c.moveTo(-10, 298); c.lineTo(W0 + 10, 298); c.stroke(); c.setLineDash([]);
    /* 해안대로 */
    c.fillStyle = '#f6f3eb'; c.fillRect(-10, 424.5, W0 + 20, 15);
    c.strokeStyle = '#d6cfc2'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-10, 424.5); c.lineTo(W0 + 10, 424.5); c.moveTo(-10, 439.5); c.lineTo(W0 + 10, 439.5); c.stroke();
    c.strokeStyle = '#dccba8'; c.lineWidth = 1.3; c.setLineDash([9, 8]);
    c.beginPath(); c.moveTo(-10, 432); c.lineTo(W0 + 10, 432); c.stroke(); c.setLineDash([]);
  };

  Map.drawSubwayLine = function (c, s) {
    var y = D.SUBWAY.y;
    c.strokeStyle = 'rgba(11,127,179,.92)'; c.lineWidth = 5.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(110, y); c.lineTo(W0 - 90, y); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.5; c.setLineDash([6, 5]);
    c.beginPath(); c.moveTo(110, y); c.lineTo(W0 - 90, y); c.stroke(); c.setLineDash([]);
    c.lineCap = 'butt';
    D.SUBWAY.stations.forEach(function (st) {
      c.fillStyle = '#ffffff'; c.strokeStyle = '#0b7fb3'; c.lineWidth = 2.6;
      c.beginPath(); c.arc(st.x, y, st.transfer ? 7 : 5.4, 0, Math.PI * 2); c.fill(); c.stroke();
      if (st.transfer) { c.fillStyle = '#0b7fb3'; c.beginPath(); c.arc(st.x, y, 2.6, 0, Math.PI * 2); c.fill(); }
    });
  };

  Map.drawBeach = function (c, t) {
    c.fillStyle = '#f0e0ba';
    c.beginPath(); c.moveTo(-10, 464);
    for (var x = -10; x <= W0 + 10; x += 16) c.lineTo(x, 466 + Math.sin(x * 0.03) * 1.6);
    c.lineTo(W0 + 10, 486);
    for (var x2 = W0 + 10; x2 >= -10; x2 -= 16) c.lineTo(x2, 482 + Math.sin(x2 * 0.025 + 1.2) * 2);
    c.closePath(); c.fill();
    /* 파도 거품선 */
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2.2;
    c.beginPath();
    for (var x3 = -10; x3 <= W0 + 10; x3 += 12) {
      var yy = 484 + Math.sin(x3 * 0.028 + t * 1.2) * 2 + Math.sin(x3 * 0.011 - t * 0.7) * 1.4;
      if (x3 === -10) c.moveTo(x3, yy); else c.lineTo(x3, yy);
    }
    c.stroke();
  };

  Map.drawSeaWaves = function (c, t, ev) {
    var amp = ev.typhoon ? 2.2 : 1;
    for (var w = 0; w < 5; w++) {
      var y0 = 506 + w * 32;
      c.strokeStyle = 'rgba(255,255,255,' + (0.34 - w * 0.04) + ')';
      c.lineWidth = 1.6;
      c.beginPath();
      for (var x = -10; x <= W0 + 10; x += 14) {
        var y = y0 + Math.sin(x * 0.016 + t * (1.1 + w * 0.25) + w * 1.3) * (2.2 + w * 0.6) * amp + Math.sin(x * 0.04 + t * 0.6) * 1.2 * amp;
        if (x === -10) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
    /* 반짝임 */
    for (var i = 0; i < 34; i++) {
      var sx = (i * 149 + 60) % W0, sy = 500 + (i * 71) % 130;
      var a = 0.25 + 0.55 * Math.abs(Math.sin(t * 1.4 + i * 1.7));
      c.fillStyle = 'rgba(255,255,255,' + a + ')';
      c.fillRect(sx, sy, 5 + (i % 3) * 3, 1.4);
    }
  };

  Map.drawBoats = function (c, t, li) {
    function boat(x, y, len, hull, cabin, sail) {
      var bob = Math.sin(t * 1.6 + x * 0.05) * 1.4;
      c.save(); c.translate(x, y + bob);
      c.fillStyle = hull; c.beginPath(); c.moveTo(-len / 2, 0); c.lineTo(len / 2, 0); c.lineTo(len / 2 - 5, 7); c.lineTo(-len / 2 + 4, 7); c.closePath(); c.fill();
      c.fillStyle = cabin; c.fillRect(-len / 6, -7, len / 3.2, 7);
      c.fillStyle = li.night > 0.5 ? '#ffe89a' : '#cfe9f5'; c.fillRect(-len / 6 + 2, -5.4, 4, 3);
      if (sail) { c.strokeStyle = '#5c4a3a'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -7); c.lineTo(0, -len * 0.8); c.stroke(); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.moveTo(1, -len * 0.78); c.lineTo(len * 0.32, -len * 0.25); c.lineTo(1, -len * 0.22); c.closePath(); c.fill(); }
      c.restore();
    }
    /* 송포 어선 */
    boat(88 + Math.sin(t * 0.22) * 20, 536, 30, '#b5573a', '#f6efe2', true);
    boat(222 + Math.cos(t * 0.18) * 16, 560, 26, '#3b7d99', '#f6efe2', false);
    /* 해금구 청해항 앞 화물선 */
    var sx = 600 + Math.sin(t * 0.06) * 28;
    c.save(); c.translate(sx, 522 + Math.sin(t * 1.2) * 1.2);
    c.fillStyle = '#2c3e50'; c.beginPath(); c.moveTo(-46, 0); c.lineTo(46, 0); c.lineTo(38, 12); c.lineTo(-40, 12); c.closePath(); c.fill();
    var cc = ['#2c7fb8', '#e0a33a', '#c95b4a', '#3e8f6a', '#7a5cc0'];
    for (var i = 0; i < 6; i++) { c.fillStyle = cc[i % cc.length]; c.fillRect(-36 + i * 12, -9 - (i % 2) * 4, 10, 9 + (i % 2) * 4); }
    c.fillStyle = '#f2f5f8'; c.fillRect(30, -14, 14, 14);
    c.restore();
    /* 청람 요트 */
    boat(1452 + Math.sin(t * 0.3) * 24, 548, 24, '#ffffff', '#e8eef4', true);
  };

  /* ---------- 랜드마크 아이콘 ---------- */
  Map.drawLandmarks = function (c, t, li, s, labels) {
    var ev = s.events;
    for (var i = 0; i < D.LANDMARKS.length; i++) {
      var lm = D.LANDMARKS[i];
      var p = Map.project(lm.x, lm.y);
      if (p.x < -90 || p.x > Map.W + 90 || p.y < -120 || p.y > Map.H + 70) continue;
      var is = clamp(Map.cam.scale, 0.52, 1.1);
      c.save();
      c.translate(p.x, p.y);
      c.scale(is, is);
      c.lineJoin = 'round'; c.lineCap = 'round';
      (ICON[lm.kind] || ICON._default)(c, t, li, lm, s, ev);
      c.restore();
      /* 라벨 후보 등록 */
      var minSc = [0, 0.2, 0.42, 0.58, 0.62, 0.7][lm.prio] || 0.7;
      if (Map.cam.scale >= minSc - 0.001) {
        labels.push({ text: lm.name, x: p.x, y: p.y - ICON_H[lm.kind] * is - 8, type: 'lm', prio: lm.prio, color: D.districtById(lm.district).color });
      }
      /* 철도역 라벨 */
      if (lm.kind === 'station' || lm.kind === 'station_main') {
        labels.push({ text: lm.kind === 'station' ? '해금역(화물)' : lm.name, x: p.x, y: p.y - 46 * is - 12, type: 'rail', prio: 0 });
      }
    }
    /* 지하철 역 라벨 */
    D.SUBWAY.stations.forEach(function (st) {
      var p2 = Map.project(st.x, D.SUBWAY.y + 16);
      labels.push({ text: st.name + (st.transfer ? ' (환승)' : ''), x: p2.x, y: p2.y + 12, type: 'sub', prio: 0 });
    });
  };

  var ICON_H = {
    lighthouse: 58, fishmarket: 30, shops: 28, pines: 38, police: 26, school: 34, water: 28, station: 36, station_main: 46,
    factory: 54, fire: 32, steel: 64, shipyard: 50, harbor: 52, power: 44, court: 36, plaza: 22, cityhall: 52,
    hospital: 34, towers: 62, hq: 104, mall: 30, park: 24, library: 32, apartments: 52, university: 46, startup: 36, cafes: 26, observatory: 26, _default: 30
  };

  var ICON = {};
  function winGrid(c, x, y, w, h, cols, rows, li, col) {
    var cw = w / cols, ch = h / rows;
    for (var i = 0; i < cols; i++) for (var j = 0; j < rows; j++) {
      var lit = li.night > 0.35 && ((i * 7 + j * 3) % 3 !== 0);
      c.fillStyle = lit ? 'rgba(255,224,140,' + (0.55 + 0.45 * li.night) + ')' : (col || 'rgba(120,150,185,.55)');
      c.fillRect(x + i * cw + cw * 0.22, y + j * ch + ch * 0.22, cw * 0.56, ch * 0.56);
    }
  }

  ICON._default = function (c, t, li) { c.fillStyle = '#94a3b8'; c.fillRect(-10, -18, 20, 18); };

  ICON.lighthouse = function (c, t, li) {
    c.fillStyle = '#8d9aa5'; c.beginPath(); c.ellipse(0, 0, 16, 5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f7f9fb'; c.beginPath(); c.moveTo(-5.5, 0); c.lineTo(5.5, 0); c.lineTo(3.6, -38); c.lineTo(-3.6, -38); c.closePath(); c.fill();
    c.fillStyle = '#d9573f'; c.fillRect(-5.1, -8, 10.2, 7); c.fillRect(-4.4, -24, 8.8, 7);
    c.fillStyle = '#3a516b'; c.fillRect(-5.5, -42, 11, 4);
    var glow = 0.65 + 0.35 * Math.sin(t * 2.2);
    c.fillStyle = 'rgba(255,230,130,' + glow + ')'; c.fillRect(-3.2, -49, 6.4, 7);
    c.fillStyle = '#d9573f'; c.beginPath(); c.moveTo(-4.6, -49); c.lineTo(4.6, -49); c.lineTo(0, -56); c.closePath(); c.fill();
    if (li.night > 0.25 || true) {
      var bg = c.createLinearGradient(0, -46, 70, -62);
      bg.addColorStop(0, 'rgba(255,236,160,' + (0.32 + 0.2 * li.night) + ')'); bg.addColorStop(1, 'rgba(255,236,160,0)');
      c.fillStyle = bg; c.beginPath(); c.moveTo(3, -46); c.lineTo(74, -66); c.lineTo(74, -40); c.closePath(); c.fill();
      c.fillStyle = bg; c.beginPath(); c.moveTo(-3, -46); c.lineTo(-60, -64); c.lineTo(-60, -40); c.closePath(); c.fill();
    }
  };

  ICON.fishmarket = function (c, t, li) {
    for (var k = 0; k < 3; k++) {
      var bx = -36 + k * 26;
      c.fillStyle = '#f7efe0'; c.fillRect(bx, -12, 22, 12);
      c.fillStyle = '#c9b18e'; c.fillRect(bx, -3, 22, 3);
      /* 차양 */
      for (var i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#ffffff' : (k === 1 ? '#e0893f' : '#d9573f'); c.beginPath(); c.moveTo(bx - 2 + i * 6.5, -24); c.lineTo(bx + 6.5 + (i - 1) * 6.5, -24); c.lineTo(bx + 2.5 + i * 6.5, -14); c.lineTo(bx - 0.5 + i * 6.5, -14); c.closePath(); c.fill(); }
      c.fillStyle = '#6b8e9c'; c.fillRect(bx + 3, -10, 7, 5); c.fillRect(bx + 12, -10, 7, 5);
      c.fillStyle = '#e9f2f6'; c.beginPath(); c.ellipse(bx + 6.5, -7.5, 3.2, 1.8, 0, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(bx + 15.5, -7.5, 3.2, 1.8, 0, 0, Math.PI * 2); c.fill();
    }
  };

  ICON.shops = function (c, t, li) {
    var cols = ['#e07a3f', '#4d82b8', '#d9573f'];
    for (var k = 0; k < 3; k++) {
      var bx = -28 + k * 20;
      c.fillStyle = '#f6efe2'; c.fillRect(bx, -17, 17, 17);
      c.fillStyle = cols[k]; c.beginPath(); c.moveTo(bx - 1.5, -17); c.lineTo(bx + 18.5, -17); c.lineTo(bx + 15, -23); c.lineTo(bx + 2, -23); c.closePath(); c.fill();
      c.fillStyle = 'rgba(40,60,80,.35)'; c.fillRect(bx + 3, -12, 11, 4);
      c.fillStyle = li.night > 0.4 ? '#ffe28a' : '#bcd7e8'; c.fillRect(bx + 3, -6, 11, 5);
    }
  };

  ICON.pines = function (c, t, li) {
    c.fillStyle = '#d9c79f'; c.beginPath(); c.ellipse(0, 0, 28, 5, 0, 0, Math.PI * 2); c.fill();
    var arr = [[-20, 26], [-7, 34], [7, 28], [20, 32]];
    arr.forEach(function (a, i) {
      var x = a[0], h = a[1];
      c.fillStyle = '#7a5a3a'; c.fillRect(x - 1.3, -8, 2.6, 8);
      c.fillStyle = i % 2 ? '#2f7a56' : '#276a4c';
      c.beginPath(); c.moveTo(x, -h); c.lineTo(x - 8, -h + 15); c.lineTo(x + 8, -h + 15); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x, -h + 8); c.lineTo(x - 9.5, -h + 22); c.lineTo(x + 9.5, -h + 22); c.closePath(); c.fill();
    });
  };

  ICON.police = function (c, t, li) {
    c.fillStyle = '#e6edf8'; c.fillRect(-15, -20, 30, 20);
    c.fillStyle = '#2f5fa8'; c.fillRect(-15, -20, 30, 5);
    winGrid(c, -12, -13, 24, 10, 3, 1, li);
    c.fillStyle = '#1d4378'; c.fillRect(-4, -6, 8, 6);
    /* 경광등 */
    var bl = Math.sin(t * 6) > 0;
    c.fillStyle = bl ? '#e74c3c' : '#3b82f6'; c.beginPath(); c.arc(0, -24, 3.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f6c343'; c.beginPath(); c.arc(-9, -25, 2.2, 0, Math.PI * 2); c.fill();
  };

  ICON.school = function (c, t, li) {
    c.fillStyle = '#f7f1e3'; c.fillRect(-26, -21, 52, 21);
    c.fillStyle = '#b5573a'; c.beginPath(); c.moveTo(-29, -21); c.lineTo(29, -21); c.lineTo(23, -29); c.lineTo(-23, -29); c.closePath(); c.fill();
    winGrid(c, -22, -16, 44, 9, 6, 1, li);
    c.fillStyle = '#b5573a'; c.fillRect(-4, -9, 8, 9);
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, -34, 4.2, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3d5877'; c.lineWidth = 1; c.beginPath(); c.arc(0, -34, 4.2, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(0, -34); c.lineTo(0, -37.2); c.moveTo(0, -34); c.lineTo(2.6, -33); c.stroke();
    c.strokeStyle = '#666'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(22, -29); c.lineTo(22, -44); c.stroke();
    c.fillStyle = '#e04848'; c.beginPath(); c.moveTo(22, -44); c.lineTo(32, -41.5); c.lineTo(22, -39); c.closePath(); c.fill();
  };

  ICON.water = function (c, t, li) {
    c.fillStyle = '#dbe6ee'; c.fillRect(-22, -10, 44, 10);
    c.fillStyle = '#8fb8d6'; c.fillRect(-19, -7, 38, 4);
    c.fillStyle = '#c9d8e4'; c.fillRect(-13, -26, 26, 16);
    c.fillStyle = '#6fb3dc'; c.fillRect(-11, -24, 22, 5);
    c.fillStyle = '#9fb6c6'; c.fillRect(-16, -28, 32, 3);
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.2;
    for (var i = 0; i < 2; i++) { c.beginPath(); for (var x = -8; x <= 8; x += 2) { var y = -21 + i * 4 + Math.sin(t * 2 + x * 0.4 + i) * 1.2; if (x === -8) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); }
    c.strokeStyle = '#7d93a5'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(22, -2); c.lineTo(22, -12); c.lineTo(30, -12); c.stroke();
  };

  ICON.station = function (c, t, li) {
    /* 해금역 (여객·화물 겸용) */
    c.fillStyle = '#f4efe2'; c.fillRect(-30, -22, 42, 20);
    c.fillStyle = '#2f6db3'; c.beginPath(); c.moveTo(-33, -22); c.lineTo(15, -22); c.lineTo(9, -30); c.lineTo(-27, -30); c.closePath(); c.fill();
    winGrid(c, -27, -17, 36, 9, 5, 1, li);
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(-9, -36, 4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#33526f'; c.lineWidth = 1; c.beginPath(); c.arc(-9, -36, 4, 0, Math.PI * 2); c.stroke();
    /* 화물 플랫폼 + 컨테이너 */
    c.fillStyle = '#cfd6dc'; c.fillRect(14, -4, 24, 4);
    c.fillStyle = '#2c7fb8'; c.fillRect(16, -12, 11, 8); c.fillStyle = '#e0a33a'; c.fillRect(27, -14, 13, 10);
    c.fillStyle = '#b4552a'; c.fillRect(20, -19, 10, 7);
    c.fillStyle = '#f6f1e6'; c.fillRect(-30, -22, 42, 2.2);
  };

  ICON.station_main = function (c, t, li) {
    /* 청해역 */
    c.fillStyle = '#f5f0e4'; c.fillRect(-36, -22, 72, 22);
    c.fillStyle = '#2f5fa8'; c.fillRect(-38, -24, 76, 4);
    c.beginPath(); c.moveTo(-36, -24); c.quadraticCurveTo(0, -36, 36, -24); c.closePath(); c.fill();
    winGrid(c, -32, -15, 64, 9, 9, 1, li);
    c.fillStyle = '#234b85'; c.fillRect(-4, -9, 8, 9);
    /* 중앙 시계탑 */
    c.fillStyle = '#e9e2d2'; c.fillRect(-5, -46, 10, 22);
    c.fillStyle = '#2f5fa8'; c.beginPath(); c.moveTo(-6.5, -46); c.lineTo(6.5, -46); c.lineTo(0, -54); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -40, 3.6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#33526f'; c.lineWidth = 1; c.beginPath(); c.arc(0, -40, 3.6, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(0, -40); c.lineTo(0, -42.6); c.moveTo(0, -40); c.lineTo(2.2, -39.2); c.stroke();
    c.fillStyle = '#e7c14b'; c.fillRect(-20, -18, 4, 4); c.fillRect(16, -18, 4, 4);
  };

  ICON.factory = function (c, t, li) {
    /* 톱니지붕 공장 + 굴뚝 */
    c.fillStyle = '#93a6ba'; c.fillRect(-30, -22, 58, 22);
    c.fillStyle = '#7b90a8';
    for (var i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-30 + i * 14.5, -22); c.lineTo(-22 + i * 14.5, -31); c.lineTo(-15.5 + i * 14.5, -22); c.closePath(); c.fill(); }
    winGrid(c, -26, -15, 48, 10, 6, 1, li);
    function chimney(x, h) {
      c.fillStyle = '#d9d2c6'; c.fillRect(x - 2.6, -h, 5.2, h - 18);
      c.fillStyle = '#c95b3f'; c.fillRect(x - 2.8, -h + 4, 5.6, 4); c.fillRect(x - 2.8, -h + 14, 5.6, 4);
      var sp = (t * 0.5) % 1;
      for (var k = 0; k < 3; k++) {
        var ph = (sp + k / 3) % 1;
        c.fillStyle = 'rgba(210,215,222,' + (0.55 * (1 - ph)) + ')';
        c.beginPath(); c.arc(x + Math.sin(ph * 6 + k) * 3, -h - 4 - ph * 22, 3 + ph * 5, 0, Math.PI * 2); c.fill();
      }
    }
    chimney(-20, 50); chimney(-7, 44);
    if (li.night > 0.35) { c.fillStyle = 'rgba(255,180,90,' + (0.5 * li.night) + ')'; c.fillRect(-24, -10, 8, 6); c.fillRect(12, -10, 8, 6); }
  };

  ICON.steel = function (c, t, li, lm, s) {
    /* 청해제철 종합제철소: 고로(용광로) + 굴뚝 + 철광석·석탄 더미 + 쇳물 불빛 */
    var hot = 0.7 + 0.3 * Math.sin(t * 1.6);
    /* 철광석·석탄 야드 (오른쪽) */
    c.fillStyle = '#8a4a35'; c.beginPath(); c.moveTo(26, 0); c.lineTo(46, 0); c.lineTo(36, -13); c.closePath(); c.fill();
    c.fillStyle = '#3a3d45'; c.beginPath(); c.moveTo(42, 0); c.lineTo(58, 0); c.lineTo(50, -11); c.closePath(); c.fill();
    /* 컨베이어 벨트 (항구 방향) */
    c.strokeStyle = '#5c6672'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(24, -8); c.lineTo(-2, -30); c.stroke();
    c.strokeStyle = '#8fa3b8'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(24, -8); c.lineTo(-2, -30); c.stroke();
    /* 고로 본체 */
    c.fillStyle = '#5f5450'; c.beginPath(); c.moveTo(-34, 0); c.lineTo(-12, 0); c.lineTo(-16, -20); c.lineTo(-30, -20); c.closePath(); c.fill();
    c.fillStyle = '#6f625c'; c.fillRect(-31, -34, 18, 14);
    c.fillStyle = '#4b403c'; c.fillRect(-33, -22, 22, 3.2); c.fillRect(-33, -10, 22, 3.2);
    c.strokeStyle = '#3d3431'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-26, -34); c.lineTo(-26, -52); c.lineTo(-18, -52); c.lineTo(-18, -34); c.stroke();
    /* 용광로 입구 불빛 */
    var gr = c.createRadialGradient(-23, -8, 1, -23, -8, 20);
    gr.addColorStop(0, 'rgba(255,190,70,' + (0.95 * hot) + ')'); gr.addColorStop(0.45, 'rgba(255,110,30,' + (0.55 * hot) + ')'); gr.addColorStop(1, 'rgba(255,90,20,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(-23, -8, 20, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,225,110,' + hot + ')'; c.fillRect(-27, -6, 8, 6);
    /* 굴뚝 2개 + 연기 */
    function chim(x, h, w) {
      c.fillStyle = '#cfc6b8'; c.fillRect(x - w / 2, -h, w, h);
      c.fillStyle = '#b4552a'; c.fillRect(x - w / 2 - 0.3, -h + 5, w + 0.6, 4); c.fillRect(x - w / 2 - 0.3, -h + 18, w + 0.6, 4);
      var sp = (t * 0.55) % 1;
      for (var k = 0; k < 3; k++) { var ph = (sp + k / 3) % 1; c.fillStyle = 'rgba(196,200,208,' + (0.5 * (1 - ph)) + ')'; c.beginPath(); c.arc(x + Math.sin(ph * 5 + k) * 4, -h - 4 - ph * 26, 3.2 + ph * 6, 0, Math.PI * 2); c.fill(); }
    }
    chim(0, 58, 5.4); chim(13, 48, 4.6);
    /* 쇳물 스파크 */
    for (var i = 0; i < 4; i++) { var a = t * 3 + i * 1.9; c.fillStyle = 'rgba(255,205,90,' + (0.5 + 0.5 * Math.sin(a)) + ')'; c.fillRect(-19 + i * 3, -16 - ((t * 22 + i * 9) % 16), 1.4, 1.4); }
  };

  ICON.shipyard = function (c, t, li) {
    /* 갠트리 크레인 + 건조 중인 선박 */
    c.strokeStyle = '#e0893f'; c.lineWidth = 2.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-30, 0); c.lineTo(-30, -42); c.moveTo(-8, 0); c.lineTo(-8, -42); c.moveTo(-34, -42); c.lineTo(-4, -42); c.moveTo(-30, -42); c.lineTo(-24, -34); c.moveTo(-8, -42); c.lineTo(-14, -34); c.stroke();
    c.strokeStyle = '#c0712e'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-18, -42); c.lineTo(-18, -30); c.stroke();
    c.fillStyle = '#e0893f'; c.fillRect(-24, -32, 12, 5);
    /* 선박 골격 */
    c.fillStyle = '#8b98a6'; c.beginPath(); c.moveTo(-36, -2); c.lineTo(34, -2); c.lineTo(28, 6); c.lineTo(-30, 6); c.closePath(); c.fill();
    c.fillStyle = '#c95b3f'; c.fillRect(-30, 5, 58, 3);
    c.strokeStyle = '#6b7886'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-22, -2); c.lineTo(-22, -9); c.lineTo(18, -9); c.lineTo(18, -2); c.moveTo(-8, -9); c.lineTo(-8, -2); c.moveTo(6, -9); c.lineTo(6, -2); c.stroke();
    /* 용접 불꽃 */
    var f = Math.sin(t * 9) > 0.2;
    if (f) { c.fillStyle = 'rgba(120,200,255,.9)'; c.beginPath(); c.arc(2, -10, 2.2, 0, Math.PI * 2); c.fill(); c.fillStyle = 'rgba(255,240,170,.95)'; c.fillRect(-1, -14, 1.4, 3); }
    c.fillStyle = 'rgba(255,180,80,.55)'; c.beginPath(); c.arc(-16, -44, 2, 0, Math.PI * 2); c.fill();
  };

  ICON.harbor = function (c, t, li) {
    /* 부두 + 크레인 2기 + 컨테이너 */
    c.fillStyle = '#c4ccd4'; c.fillRect(-34, -4, 70, 6);
    c.fillStyle = '#9aa7b4'; c.fillRect(-34, -4, 70, 1.8);
    function crane(x) {
      c.strokeStyle = '#2f6db3'; c.lineWidth = 2.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 7, -4); c.lineTo(x - 7, -28); c.moveTo(x + 3, -4); c.lineTo(x + 3, -28); c.moveTo(x - 9, -28); c.lineTo(x + 15, -42); c.moveTo(x - 7, -28); c.lineTo(x + 3, -28); c.stroke();
      c.strokeStyle = '#2f6db3'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x + 12, -41); c.lineTo(x + 12, -34); c.stroke();
      c.fillStyle = '#e0a33a'; c.fillRect(x + 8, -34, 8, 5);
    }
    crane(-22); crane(-3);
    var cc = ['#2c7fb8', '#e0a33a', '#c95b4a', '#3e8f6a'];
    for (var i = 0; i < 5; i++) { c.fillStyle = cc[i % 4]; c.fillRect(10 + (i % 2) * 11, -12 - Math.floor(i / 2) * 8, 10, 7.5); }
    c.fillStyle = '#6b7886'; c.fillRect(-34, -6, 14, 3);
  };

  ICON.power = function (c, t, li) {
    c.fillStyle = '#e3e8ee'; c.fillRect(-17, -18, 34, 18);
    c.fillStyle = '#8fa3b8'; c.fillRect(-17, -18, 34, 3);
    c.fillStyle = '#5c7d9c'; c.fillRect(-12, -13, 9, 8); c.fillRect(2, -13, 9, 8);
    c.fillStyle = '#f6c343'; c.beginPath(); c.moveTo(-1, -28); c.lineTo(-6, -19); c.lineTo(-1, -19); c.lineTo(-3, -12); c.lineTo(4, -22); c.lineTo(-1, -22); c.closePath(); c.fill();
    c.strokeStyle = '#6b7886'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(21, 0); c.lineTo(16, -36); c.lineTo(26, -36); c.lineTo(23, 0); c.moveTo(14, -27); c.lineTo(28, -27); c.moveTo(15, -14); c.lineTo(27, -14); c.stroke();
    if (li.night > 0.4) { c.fillStyle = 'rgba(255,90,90,' + (0.6 + 0.4 * Math.sin(t * 4)) + ')'; c.beginPath(); c.arc(21, -38, 2, 0, Math.PI * 2); c.fill(); }
  };

  ICON.court = function (c, t, li) {
    c.fillStyle = '#d7dfea'; c.fillRect(-26, -22, 52, 22);
    c.fillStyle = '#c4cfdd'; c.fillRect(-28, -6, 56, 6);
    c.fillStyle = '#aebacb'; c.beginPath(); c.moveTo(-28, -22); c.lineTo(28, -22); c.lineTo(0, -34); c.closePath(); c.fill();
    for (var i = 0; i < 4; i++) { c.fillStyle = '#f2f5f9'; c.fillRect(-19 + i * 11.5, -19, 5, 14); }
    c.fillStyle = '#3c66ad'; c.beginPath(); c.arc(0, -27, 3, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#f6c343'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -29); c.lineTo(0, -25); c.moveTo(-3, -26.5); c.lineTo(3, -26.5); c.stroke();
  };

  ICON.plaza = function (c, t, li) {
    c.fillStyle = '#d7dde4'; c.beginPath(); c.ellipse(0, 0, 21, 7, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6fb3dc'; c.beginPath(); c.ellipse(0, -1, 12, 4, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.4;
    for (var i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * 5, -3); c.quadraticCurveTo(i * 5 + Math.sin(t * 3 + i) * 3, -12, i * 5, -19 - i); c.stroke(); }
    c.strokeStyle = '#8b98a6'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(17, -4); c.lineTo(17, -22); c.stroke();
  };

  ICON.cityhall = function (c, t, li) {
    c.fillStyle = '#dde7f5'; c.fillRect(-36, -26, 72, 26);
    c.fillStyle = '#c9d6e8'; c.fillRect(-38, -28, 76, 4);
    for (var i = 0; i < 6; i++) { c.fillStyle = '#f6f9fd'; c.fillRect(-32 + i * 12, -22, 5.5, 18); }
    winGrid(c, -26, -20, 52, 14, 8, 1, li);
    /* 중앙 탑 */
    c.fillStyle = '#e9f0f9'; c.fillRect(-8, -56, 16, 28);
    c.fillStyle = '#3c66ad'; c.beginPath(); c.moveTo(-10, -56); c.lineTo(10, -56); c.lineTo(0, -68); c.closePath(); c.fill();
    c.fillStyle = '#f6c343'; c.beginPath(); c.arc(0, -61, 2.6, 0, Math.PI * 2); c.fill();
    /* 태극 없이 청해 깃발(청색) */
    c.strokeStyle = '#6b7886'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, -68); c.lineTo(0, -84); c.stroke();
    var wave = Math.sin(t * 3) * 1.6;
    c.fillStyle = '#3c66ad'; c.beginPath(); c.moveTo(0, -84); c.lineTo(12, -82 + wave); c.lineTo(0, -78); c.closePath(); c.fill();
    c.fillStyle = '#234b85'; c.fillRect(-6, -8, 12, 8);
  };

  ICON.hospital = function (c, t, li) {
    var teal = (arguments[5] && arguments[5].id === 'cheongram_hospital');
    c.fillStyle = '#f7f9fb'; c.fillRect(-23, -22, 46, 22);
    c.fillStyle = '#e3eaf1'; c.fillRect(-28, -14, 8, 14);
    c.fillStyle = teal ? '#1f8f83' : '#3c66ad'; c.fillRect(-23, -22, 46, 4);
    winGrid(c, -20, -16, 40, 9, 6, 1, li);
    c.fillStyle = '#d64545'; c.fillRect(-2.6, -39, 5.2, 13); c.fillRect(-6.5, -35.1, 13, 5.2);
    c.fillStyle = '#d64545'; c.fillRect(-3, -8, 6, 8);
    /* 구급차 표시등 */
    var bl = Math.sin(t * 4) > 0;
    c.fillStyle = bl ? '#3b82f6' : '#e74c3c'; c.beginPath(); c.arc(14, -24, 2.2, 0, Math.PI * 2); c.fill();
  };

  ICON.towers = function (c, t, li) {
    var specs = [[-19, 42, 13, '#5a7cc4'], [0, 58, 15, '#6b5cc4'], [18, 38, 12, '#4f6d9c']];
    specs.forEach(function (sp, i) {
      var x = sp[0], h = sp[1], w = sp[2];
      var g = c.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, sp[3]); g.addColorStop(1, '#dbe6f5');
      c.fillStyle = g; c.fillRect(x - w / 2, -h, w, h);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.8;
      for (var yy = -h + 5; yy < 0; yy += 6) { c.beginPath(); c.moveTo(x - w / 2 + 1.5, yy); c.lineTo(x + w / 2 - 1.5, yy); c.stroke(); }
      if (li.night > 0.3) for (var k = 0; k < 4; k++) { if ((k + i) % 2 === 0) { c.fillStyle = 'rgba(255,224,140,' + (0.85 * li.night) + ')'; c.fillRect(x - 2.5, -h + 8 + k * 9, 5, 4); } }
    });
    c.fillStyle = '#c94f4f'; c.beginPath(); c.arc(0, -60, 1.6, 0, Math.PI * 2); c.fill();
  };

  ICON.hq = function (c, t, li) {
    /* 해성그룹 본사: 초고층 타워 + 안테나 */
    c.fillStyle = '#2b4f8c'; c.fillRect(-20, -12, 40, 12);
    var g = c.createLinearGradient(-13, 0, 13, 0);
    g.addColorStop(0, '#27467e'); g.addColorStop(0.55, '#5f8fd0'); g.addColorStop(1, '#cfe0f6');
    c.fillStyle = g; c.beginPath(); c.moveTo(-13, -12); c.lineTo(13, -12); c.lineTo(10, -96); c.lineTo(-10, -96); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(235,244,255,.4)'; c.lineWidth = 0.9;
    for (var yy = -90; yy < -14; yy += 7) { c.beginPath(); c.moveTo(-11 - (yy + 90) * 0.03, yy); c.lineTo(11 + (yy + 90) * 0.03, yy); c.stroke(); }
    if (li.night > 0.25) {
      for (var i = 0; i < 5; i++) for (var j = 0; j < 11; j++) {
        if ((i * 3 + j * 5) % 4 !== 0) { c.fillStyle = 'rgba(255,224,140,' + (0.4 + 0.55 * li.night) + ')'; c.fillRect(-9 + i * 3.8, -91 + j * 7, 2.2, 3); }
      }
    }
    c.fillStyle = '#f6c343'; c.save(); c.translate(0, -88); c.rotate(Math.PI / 4); c.fillRect(-3, -3, 6, 6); c.restore();
    c.strokeStyle = '#8fa3b8'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -96); c.lineTo(0, -108); c.stroke();
    c.fillStyle = 'rgba(255,70,70,' + (0.45 + 0.55 * Math.abs(Math.sin(t * 2.4))) + ')'; c.beginPath(); c.arc(0, -109, 2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1d3a66'; c.fillRect(-5, -8, 10, 8);
  };

  ICON.mall = function (c, t, li) {
    c.fillStyle = '#f7f3ea'; c.fillRect(-24, -20, 48, 20);
    c.fillStyle = '#675ac0'; c.fillRect(-24, -20, 48, 5);
    for (var i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#e6e2f7'; c.beginPath(); c.moveTo(-24 + i * 8, -15); c.lineTo(-16 + i * 8, -15); c.lineTo(-18 + i * 8, -10); c.lineTo(-26 + i * 8, -10); c.closePath(); c.fill(); }
    winGrid(c, -21, -9, 42, 8, 7, 1, li);
    c.fillStyle = '#675ac0'; c.beginPath(); c.arc(-14, -24, 4, 0, Math.PI * 2); c.fill();
  };

  ICON.park = function (c, t, li) {
    c.fillStyle = '#9fd3a8'; c.beginPath(); c.ellipse(0, 0, 30, 8, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6fb3dc'; c.beginPath(); c.ellipse(8, 0, 11, 4, 0, 0, Math.PI * 2); c.fill();
    [[-18, 22], [-6, 26], [-20, 14]].forEach(function (a, i) { c.fillStyle = '#2f7a56'; c.beginPath(); c.arc(a[0], -a[1] + 4, 5.5, 0, Math.PI * 2); c.fill(); c.fillStyle = '#7a5a3a'; c.fillRect(a[0] - 1.2, -a[1] + 6, 2.4, 5); });
  };

  ICON.library = function (c, t, li) {
    c.fillStyle = '#f4efe2'; c.fillRect(-22, -20, 44, 20);
    c.fillStyle = '#8a63c9'; c.fillRect(-24, -22, 48, 4);
    for (var i = 0; i < 3; i++) { c.fillStyle = i === 1 ? '#8a63c9' : '#f4efe2'; c.beginPath(); c.moveTo(-15 + i * 10, -22); c.lineTo(-6 + i * 10, -22); c.lineTo(-8 + i * 10, -30); c.lineTo(-13 + i * 10, -30); c.closePath(); c.fill(); }
    c.fillStyle = '#5b55b8'; c.fillRect(-13, -5, 26, 5);
    winGrid(c, -19, -14, 38, 8, 5, 1, li);
    c.fillStyle = '#675ac0'; c.fillRect(-11, -34, 22, 10);
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(0, -32); c.lineTo(-8, -30); c.lineTo(-8, -26); c.lineTo(0, -28); c.lineTo(8, -26); c.lineTo(8, -30); c.closePath(); c.fill();
  };

  ICON.apartments = function (c, t, li) {
    var spec = [[-27, 40], [-9, 46], [9, 42], [27, 48]];
    spec.forEach(function (sp, i) {
      var x = sp[0], h = sp[1];
      c.fillStyle = i % 2 ? '#efeaf8' : '#e3dcf3'; c.fillRect(x - 7, -h, 14, h);
      c.fillStyle = '#675ac0'; c.fillRect(x - 8, -h - 3, 16, 4);
      for (var j = 0; j < Math.floor(h / 8); j++) { c.fillStyle = li.night > 0.4 && ((i + j) % 3 !== 0) ? 'rgba(255,224,140,' + (0.9 * li.night) + ')' : 'rgba(120,140,175,.45)'; c.fillRect(x - 5, -h + 5 + j * 8, 4, 4); c.fillRect(x + 1, -h + 5 + j * 8, 4, 4); }
    });
    c.fillStyle = '#c9bfd9'; c.fillRect(-34, -3, 68, 3);
  };

  ICON.university = function (c, t, li) {
    c.fillStyle = '#f6efe0'; c.fillRect(-30, -22, 60, 22);
    c.fillStyle = '#1f8f73'; c.beginPath(); c.moveTo(-32, -22); c.lineTo(32, -22); c.lineTo(26, -30); c.lineTo(-26, -30); c.closePath(); c.fill();
    winGrid(c, -26, -16, 52, 9, 8, 1, li);
    c.fillStyle = '#f6efe0'; c.fillRect(-7, -50, 14, 20);
    c.fillStyle = '#1f8f73'; c.beginPath(); c.moveTo(-9, -50); c.lineTo(9, -50); c.lineTo(0, -60); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -42, 4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#33526f'; c.lineWidth = 1; c.beginPath(); c.arc(0, -42, 4, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(0, -42); c.lineTo(0, -45); c.moveTo(0, -42); c.lineTo(2.4, -41); c.stroke();
    c.fillStyle = '#1f8f73'; c.fillRect(-24, -19, 12, 3);
    c.fillStyle = '#2f7a56'; c.beginPath(); c.arc(30, -14, 8, 0, Math.PI * 2); c.fill(); c.fillStyle = '#7a5a3a'; c.fillRect(29, -10, 2.4, 10);
  };

  ICON.startup = function (c, t, li) {
    c.fillStyle = '#f8fafc'; c.fillRect(-20, -24, 40, 24);
    c.fillStyle = '#289a76'; c.fillRect(-20, -24, 40, 4);
    winGrid(c, -17, -18, 34, 9, 6, 1, li);
    c.fillStyle = '#289a76'; c.fillRect(-4, -8, 8, 8);
    /* 로켓 간판 */
    c.save(); c.translate(0, -34); c.rotate(-0.5);
    c.fillStyle = '#e86a4a'; c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(6, -2, 5, 6); c.lineTo(-5, 6); c.quadraticCurveTo(-6, -2, 0, -8); c.closePath(); c.fill();
    c.fillStyle = '#f6c343'; c.beginPath(); c.arc(0, -1, 2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6fb3dc'; c.beginPath(); c.moveTo(-5, 3); c.lineTo(-8, 8); c.lineTo(-4, 6); c.closePath(); c.fill(); c.beginPath(); c.moveTo(5, 3); c.lineTo(8, 8); c.lineTo(4, 6); c.closePath(); c.fill();
    c.restore();
  };

  ICON.cafes = function (c, t, li) {
    var cols = ['#2e9d78', '#e0789a', '#e0a33a'];
    for (var i = 0; i < 3; i++) {
      var x = -24 + i * 20;
      c.fillStyle = '#fbf7ef'; c.fillRect(x, -15, 17, 15);
      c.fillStyle = cols[i]; c.fillRect(x - 1, -19, 19, 4);
      for (var k = 0; k < 4; k++) { c.fillStyle = k % 2 ? '#ffffff' : cols[i]; c.beginPath(); c.moveTo(x - 1 + k * 4.75, -19); c.lineTo(x + 3.75 + k * 4.75, -19); c.lineTo(x + 3 + k * 4.75, -13); c.lineTo(x - 0.5 + k * 4.75, -13); c.closePath(); c.fill(); }
      c.fillStyle = li.night > 0.4 ? '#ffe28a' : '#cfe6f2'; c.fillRect(x + 3, -11, 11, 6);
    }
    /* 파라솔 */
    c.fillStyle = '#e86a4a'; c.beginPath(); c.moveTo(20, -18); c.lineTo(34, -18); c.lineTo(27, -25); c.closePath(); c.fill();
    c.strokeStyle = '#7a5a3a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(27, -18); c.lineTo(27, 0); c.stroke();
    /* 김 증기 */
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.2;
    var y = -26 - (t * 8) % 10; c.beginPath(); c.moveTo(-16, -22); c.quadraticCurveTo(-13 + Math.sin(t * 2) * 2, -27, -16, -32); c.stroke();
  };

  ICON.observatory = function (c, t, li) {
    c.fillStyle = '#9aa5b0'; c.beginPath(); c.moveTo(-16, 0); c.lineTo(16, 0); c.lineTo(10, -10); c.lineTo(-10, -10); c.closePath(); c.fill();
    c.strokeStyle = '#6b7886'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-12, -10); c.lineTo(-12, -18); c.moveTo(0, -10); c.lineTo(0, -18); c.moveTo(12, -10); c.lineTo(12, -18); c.moveTo(-13, -18); c.lineTo(13, -18); c.stroke();
    /* 망원경 */
    c.strokeStyle = '#3d5877'; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(4, -18); c.lineTo(12, -27); c.stroke();
    c.lineWidth = 1.4; c.beginPath(); c.moveTo(7, -18); c.lineTo(9, -10); c.stroke();
  };

  /* ---------- 라벨 ---------- */
  Map.drawLabels = function (c, labels, li, s) {
    var rects = [];
    labels.sort(function (a, b) {
      var ra = a.type === 'sub' ? 0 : a.type === 'rail' ? 1 : 2 + (a.prio || 5);
      var rb = b.type === 'sub' ? 0 : b.type === 'rail' ? 1 : 2 + (b.prio || 5);
      return ra - rb;
    });
    c.textBaseline = 'middle';
    for (var i = 0; i < labels.length; i++) {
      var L = labels[i];
      if (L.x < 30 || L.x > Map.W - 30 || L.y < 10 || L.y > Map.H - 8) continue;
      var fs = L.type === 'lm' ? 10 : 10.5;
      c.font = (L.type === 'lm' ? '600 ' : '700 ') + fs + 'px "Pretendard Variable", Pretendard, "Noto Sans KR", sans-serif';
      var tw = c.measureText(L.text).width;
      var w = tw + 14, h = fs + 8;
      var r = { x: L.x - w / 2, y: L.y - h / 2, w: w, h: h };
      var hit = false;
      for (var k = 0; k < rects.length; k++) {
        var q = rects[k];
        if (r.x < q.x + q.w + 2 && r.x + r.w + 2 > q.x && r.y < q.y + q.h + 1 && r.y + r.h + 1 > q.y) { hit = true; break; }
      }
      if (hit) continue;
      rects.push(r);
      c.save();
      rr(c, r.x, r.y, r.w, r.h, 7);
      if (L.type === 'sub') { c.fillStyle = 'rgba(255,255,255,.95)'; c.fill(); c.strokeStyle = 'rgba(11,127,179,.6)'; c.lineWidth = 1.1; c.stroke(); c.fillStyle = '#0a6a94'; }
      else if (L.type === 'rail') { c.fillStyle = 'rgba(24,44,74,.94)'; c.fill(); c.fillStyle = '#ffffff'; }
      else { c.fillStyle = 'rgba(255,255,255,.94)'; c.fill(); c.strokeStyle = L.color ? L.color + '88' : 'rgba(20,40,60,.2)'; c.lineWidth = 1.1; c.stroke(); c.fillStyle = '#152b41'; }
      c.textAlign = 'center';
      c.fillText(L.text, L.x, L.y + 0.5);
      c.restore();
    }
  };

  /* ---------- 열차 그리기 (스크린 좌표) ---------- */
  Map.drawTrains = function (c, t, li, s) {
    /* 지하철 1호선 열차 */
    var sub = Map.subTrain, p = Map.project(sub.x, D.SUBWAY.y);
    if (p.x > -80 && p.x < Map.W + 80) {
      Map.drawTrainCars(c, p.x, p.y, sub.dir, 3, 23, '#0b7fb3', '#ffffff', 'subway', t, s);
    }
    /* 철도 열차들 */
    Map.railTrains.forEach(function (tr) {
      var pp = Map.project(tr.x, D.RAIL.y);
      if (pp.x < -220 || pp.x > Map.W + 220) return;
      if (tr.kind === 'ktx') Map.drawTrainCars(c, pp.x, pp.y, tr.dir, 4, 30, '#2f6db3', '#ffffff', 'ktx', t, s);
      else if (tr.kind === 'freightH') Map.drawFreightTrain(c, pp.x, pp.y, tr.dir, ['#31558c', '#2c7fb8', '#e0a33a', '#3e8f6a'], t, s, false);
      else Map.drawFreightTrain(c, pp.x, pp.y, tr.dir, ['#b4552a', '#5a3a2c', '#c96a3a', '#3a3d45'], t, s, true);
    });
  };

  Map.drawTrainCars = function (c, x, y, dir, n, carLen, color, stripe, kind, t, s) {
    c.save();
    var gap = 3;
    var total = n * carLen + (n - 1) * gap;
    for (var i = 0; i < n; i++) {
      var cx = -total / 2 + i * (carLen + gap);
      var front = (dir > 0) ? (i === n - 1) : (i === 0);
      c.fillStyle = color;
      rr(c, cx, y - 4.5, carLen, 9, 3.2); c.fill();
      c.fillStyle = stripe;
      c.fillRect(cx + 2, y - 1.2, carLen - 4, 1.8);
      /* 창문 */
      c.fillStyle = (Map._night || 0) > 0.4 ? 'rgba(255,232,150,.95)' : '#d7ecfa';
      for (var w = 0; w < 3; w++) c.fillRect(cx + 3 + w * (carLen - 7) / 3, y - 3.4, (carLen - 10) / 3.4, 2);
      if (front) {
        c.fillStyle = '#ffffff';
        if (dir > 0) c.fillRect(cx + carLen - 3, y - 3, 2.4, 6); else c.fillRect(cx + 0.6, y - 3, 2.4, 6);
      }
      /* 바퀴 */
      c.fillStyle = 'rgba(20,30,45,.65)';
      c.beginPath(); c.arc(cx + 4, y + 4.5, 1.4, 0, Math.PI * 2); c.arc(cx + carLen - 4, y + 4.5, 1.4, 0, Math.PI * 2); c.fill();
    }
    /* 이벤트 표시: 지하철 연착 */
    if (kind === 'subway' && s.events.subway_delay) {
      c.fillStyle = 'rgba(220,60,60,' + (0.7 + 0.3 * Math.sin(t * 6)) + ')';
      rr(c, x - 15, y - 20, 30, 11, 4); c.fill();
      c.fillStyle = '#fff'; c.font = '700 8px "Pretendard Variable", Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('연착', x, y - 14);
    }
    if (kind === 'ktx' && s.policies.freeTransit) {
      c.fillStyle = '#16a34a'; rr(c, x - 13, y - 19, 26, 10, 4); c.fill();
      c.fillStyle = '#fff'; c.font = '700 7.5px "Pretendard Variable", Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('무료', x, y - 13.6);
    }
    c.restore();
  };

  Map.drawFreightTrain = function (c, x, y, dir, cols, t, s, isSteel) {
    var n = 3, carLen = 26, gap = 3, total = n * carLen + (n - 1) * gap;
    c.save();
    /* 기관차 */
    var lx = dir > 0 ? total / 2 - 2 : -total / 2 + 2 - 26; /* 앞쪽 */
    var lcolor = isSteel ? '#8a3a1e' : '#1f3f7a';
    c.fillStyle = lcolor; rr(c, x + lx, y - 5, 26, 10, 3); c.fill();
    c.fillStyle = '#f6c343'; c.fillRect(x + lx + 3, y - 1.5, 20, 2);
    c.fillStyle = '#d7ecfa'; c.fillRect(x + lx + (dir > 0 ? 16 : 4), y - 3.5, 6, 3);
    for (var i = 0; i < n - 1; i++) {
      var cx = (dir > 0 ? -total / 2 : -total / 2 + 28) + i * (carLen + gap) + (dir > 0 ? 0 : 0);
      var bx = x + (dir > 0 ? (-total / 2 + i * (carLen + gap)) : (-total / 2 + 28 + i * (carLen + gap)));
      if (isSteel) {
        /* 광석 화차 (적갈색) */
        c.fillStyle = '#5a3a2c'; rr(c, bx, y - 5.5, carLen, 11, 2); c.fill();
        c.fillStyle = '#8a4a35'; c.beginPath(); c.moveTo(bx + 2, y - 5.5); c.lineTo(bx + carLen - 2, y - 5.5); c.lineTo(bx + carLen - 5, y - 9); c.lineTo(bx + 5, y - 9); c.closePath(); c.fill();
        c.fillStyle = '#3a3d45'; c.fillRect(bx + 7, y - 8.4, 5, 2.2); c.fillRect(bx + 15, y - 8.4, 5, 2.2);
      } else {
        /* 컨테이너 화차 */
        c.fillStyle = '#54606e'; c.fillRect(bx, y - 3.5, carLen, 7);
        c.fillStyle = cols[i % cols.length]; c.fillRect(bx + 1.5, y - 9, carLen - 3, 6);
        c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(bx + 3, y - 8, carLen - 6, 1);
      }
    }
    /* 철강 생산 증가 / 파업 표시 */
    if (isSteel && s.events.steel_strike) {
      c.fillStyle = 'rgba(120,130,140,.95)'; rr(c, x - 26, y - 20, 52, 11, 4); c.fill();
      c.fillStyle = '#fff'; c.font = '700 7.5px "Pretendard Variable", Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('운행 중단', x, y - 14);
    } else if (isSteel && s.events.steel_boost) {
      c.fillStyle = '#b4552a'; rr(c, x - 30, y - 20, 60, 11, 4); c.fill();
      c.fillStyle = '#fff'; c.font = '700 7.5px "Pretendard Variable", Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('원료 반입 급증', x, y - 14);
    } else if (!isSteel && s.events.port) {
      c.fillStyle = '#b91c1c'; rr(c, x - 24, y - 20, 48, 11, 4); c.fill();
      c.fillStyle = '#fff'; c.font = '700 7.5px "Pretendard Variable", Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('물류 적체', x, y - 14);
    }
    c.restore();
  };

  /* ---------- 일반 차량 그리기 ---------- */
  Map.drawVehicles = function (c, t, s, li) {
    var vs = clamp(Map.cam.scale * 1.15, 0.78, 1.12);
    for (var i = 0; i < Map.vehicles.length; i++) {
      var v = Map.vehicles[i];
      var laneY = v.road === 'blvd' ? (v.dir > 0 ? 435.5 : 428) : (v.dir > 0 ? 300.5 : 295.5);
      var p = Map.project(v.x, laneY);
      if (p.x < -30 || p.x > Map.W + 30) continue;
      c.save(); c.translate(p.x, p.y); c.scale(vs * (v.dir < 0 ? -1 : 1), vs);
      if (v.type === 'car') {
        c.fillStyle = v.color; rr(c, -8, -4, 16, 8, 3); c.fill();
        c.fillStyle = 'rgba(40,70,100,.45)'; c.fillRect(-2, -3, 6, 4.5);
        c.fillStyle = '#fff'; c.fillRect(7, -2.5, 1.4, 2);
        c.fillStyle = 'rgba(20,30,45,.6)'; c.beginPath(); c.arc(-5, 4, 1.6, 0, Math.PI * 2); c.arc(4.5, 4, 1.6, 0, Math.PI * 2); c.fill();
      } else if (v.type === 'taxi') {
        c.fillStyle = '#e8a11c'; rr(c, -8, -4, 16, 8, 3); c.fill();
        c.fillStyle = 'rgba(40,70,100,.4)'; c.fillRect(-2, -3, 6, 4.5);
        c.fillStyle = '#1f2a37'; c.fillRect(-3, -7.2, 6, 3); c.fillStyle = '#ffe58a'; c.fillRect(-2, -6.6, 4, 1.8);
        c.fillStyle = 'rgba(20,30,45,.6)'; c.beginPath(); c.arc(-5, 4, 1.6, 0, Math.PI * 2); c.arc(4.5, 4, 1.6, 0, Math.PI * 2); c.fill();
      } else {
        c.fillStyle = '#2b7fb8'; rr(c, -13, -5, 26, 10, 3); c.fill();
        c.fillStyle = '#cfe6f6'; for (var w = 0; w < 4; w++) c.fillRect(-10 + w * 5.4, -3.6, 4, 3.2);
        c.fillStyle = '#ffffff'; c.fillRect(-13, 1, 26, 1.4);
        c.fillStyle = 'rgba(20,30,45,.65)'; c.beginPath(); c.arc(-8, 5, 1.8, 0, Math.PI * 2); c.arc(8, 5, 1.8, 0, Math.PI * 2); c.fill();
        if (s.policies.freeTransit) { c.fillStyle = '#16a34a'; rr(c, -8, -9, 16, 4, 1.5); c.fill(); c.fillStyle = '#fff'; c.fillRect(-5, -7.8, 10, 1.4); }
      }
      c.restore();
    }
  };

  Map.drawEmerg = function (c, t, s) {
    var vs = clamp(Map.cam.scale * 1.18, 0.84, 1.2);
    var blink = Math.sin(t * 12) > 0;
    function draw(type, v) {
      var p = Map.project(v.x, 441.5);
      if (p.x < -40 || p.x > Map.W + 40) return;
      c.save(); c.translate(p.x, p.y); c.scale(vs * (v.dir < 0 ? -1 : 1), vs);
      if (type === 'police') {
        c.fillStyle = '#f4f7fb'; rr(c, -9, -4.5, 18, 9, 3); c.fill();
        c.fillStyle = '#1f4c8f'; c.fillRect(-9, -1, 18, 2.6);
        c.fillStyle = 'rgba(40,70,100,.45)'; c.fillRect(-2, -3.5, 6, 4.5);
        c.fillStyle = blink ? '#e74c3c' : '#2563eb'; c.fillRect(-4, -8, 3.6, 3.2);
        c.fillStyle = blink ? '#2563eb' : '#e74c3c'; c.fillRect(0.4, -8, 3.6, 3.2);
        c.fillStyle = 'rgba(20,30,45,.65)'; c.beginPath(); c.arc(-5.5, 5, 1.7, 0, Math.PI * 2); c.arc(5, 5, 1.7, 0, Math.PI * 2); c.fill();
      } else if (type === 'fire') {
        c.fillStyle = '#c9302c'; rr(c, -14, -6, 28, 12, 3); c.fill();
        c.fillStyle = '#e9eef4'; c.fillRect(-14, 0.4, 28, 1.8);
        c.fillStyle = '#f6c343'; c.fillRect(4, -5, 8, 5);
        c.fillStyle = '#cfe6f6'; c.fillRect(6, -4, 4.4, 3);
        c.strokeStyle = '#d7dee6'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-11, -8); c.lineTo(2, -8); c.stroke();
        c.fillStyle = blink ? '#ffd54a' : '#ff5252'; c.fillRect(-4, -10.5, 4, 2.6);
        c.fillStyle = 'rgba(20,30,45,.65)'; c.beginPath(); c.arc(-9, 6, 2, 0, Math.PI * 2); c.arc(8, 6, 2, 0, Math.PI * 2); c.fill();
      } else {
        c.fillStyle = '#ffffff'; rr(c, -10, -5.5, 20, 11, 3); c.fill();
        c.fillStyle = '#e3eaf1'; c.fillRect(-10, 0.4, 20, 2);
        c.fillStyle = '#d64545'; c.fillRect(-2.4, -4.2, 4.8, 1.6); c.fillRect(-1, -5.6, 2, 4.8);
        c.fillStyle = 'rgba(40,70,100,.45)'; c.fillRect(3, -4, 5, 4);
        c.fillStyle = blink ? '#2563eb' : '#e74c3c'; c.fillRect(-5, -9, 6, 2.8);
        c.fillStyle = 'rgba(20,30,45,.65)'; c.beginPath(); c.arc(-6, 6, 1.8, 0, Math.PI * 2); c.arc(6, 6, 1.8, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
    var self = Map;
    Map.emerg.police.forEach(function (v) { draw('police', v); });
    Map.emerg.fire.forEach(function (v) { draw('fire', v); });
    Map.emerg.amb.forEach(function (v) { draw('amb', v); });
  };

  /* ---------- 날씨 ---------- */
  Map.rainDrops = null;
  Map.drawWeather = function (c, t, s, ev) {
    var w = s.weather.type;
    if (w !== '비' && w !== '태풍') return;
    var n = w === '태풍' ? 130 : 80;
    if (!Map.rainDrops) {
      Map.rainDrops = [];
      for (var i = 0; i < 140; i++) Map.rainDrops.push({ x: ((i * 173) % 1000) / 1000, sp: 0.7 + ((i * 53) % 100) / 130, len: 10 + (i % 4) * 4 });
    }
    c.save();
    if (w === '태풍') { c.fillStyle = 'rgba(40,55,80,.22)'; c.fillRect(0, 0, Map.W, Map.H); }
    c.strokeStyle = w === '태풍' ? 'rgba(215,230,245,.55)' : 'rgba(210,228,245,.5)';
    c.lineWidth = 1.2;
    var slant = w === '태풍' ? 0.35 : 0.08;
    for (var k = 0; k < n; k++) {
      var d = Map.rainDrops[k];
      var y = ((d.sp * t * 260 + k * 37) % (Map.H + 40)) - 20;
      var x = ((d.x * Map.W + y * slant * 2) % (Map.W + 60)) - 30;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - d.len * slant, y + d.len); c.stroke();
    }
    if (w === '태풍') {
      var fl = Math.sin(Math.floor(t * 2.2) * 91.7) * 43758.5; fl = fl - Math.floor(fl);
      if (fl > 0.86) { c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(0, 0, Map.W, Map.H); }
    }
    c.restore();
  };

  /* ---------- 해금공단 화재 연출 ---------- */
  Map.drawFire = function (c, t, ev) {
    if (!ev.fire) return;
    var p = Map.project(402, 232);
    if (p.x < -60 || p.x > Map.W + 60) return;
    c.save();
    /* 검은 연기 */
    for (var i = 0; i < 5; i++) {
      var ph = (t * 0.35 + i / 5) % 1;
      c.fillStyle = 'rgba(40,44,52,' + (0.42 * (1 - ph)) + ')';
      c.beginPath(); c.arc(p.x + Math.sin(ph * 5 + i) * 12 + ph * 14, p.y - 14 - ph * 58, 8 + ph * 16, 0, Math.PI * 2); c.fill();
    }
    /* 불꽃 */
    for (var k = 0; k < 6; k++) {
      var fx = p.x - 18 + k * 7.2, fh = 12 + Math.abs(Math.sin(t * 9 + k * 1.7)) * 16;
      var gr = c.createLinearGradient(fx, p.y, fx, p.y - fh);
      gr.addColorStop(0, 'rgba(255,220,90,.95)'); gr.addColorStop(0.5, 'rgba(255,120,30,.9)'); gr.addColorStop(1, 'rgba(220,50,20,0)');
      c.fillStyle = gr;
      c.beginPath(); c.moveTo(fx - 4, p.y + 2); c.quadraticCurveTo(fx - 1, p.y - fh * 0.6, fx + Math.sin(t * 11 + k) * 2, p.y - fh); c.quadraticCurveTo(fx + 3, p.y - fh * 0.5, fx + 4, p.y + 2); c.closePath(); c.fill();
    }
    c.fillStyle = 'rgba(255,70,40,.9)'; rr(c, p.x - 34, p.y - 26, 68, 12, 4); c.fill();
    c.fillStyle = '#fff'; c.font = '800 8px "Pretendard Variable", Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('화재 발생', p.x, p.y - 20);
    c.restore();
  };

  /* ---------- 불꽃축제 ---------- */
  Map.drawFireworks = function (c, t, ev) {
    if (!ev.fireworks) return;
    var bursts = [[110, 36, [255, 200, 90]], [215, 62, [255, 120, 170]], [164, 18, [120, 220, 255]], [265, 40, [160, 255, 140]]];
    c.save();
    for (var i = 0; i < bursts.length; i++) {
      var b = bursts[i], p = Map.project(b[0], b[1]);
      if (p.x < -80 || p.x > Map.W + 80) continue;
      var ph = (t * 0.45 + i * 0.27) % 1;
      if (ph > 0.8) continue;
      var rad = 14 + ph * 62, alpha = 1 - ph / 0.8;
      var col = b[2];
      c.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (alpha * 0.85) + ')';
      c.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + alpha + ')';
      c.lineWidth = 1.6;
      for (var k = 0; k < 16; k++) {
        var ang = k / 16 * Math.PI * 2 + i;
        var x1 = p.x + Math.cos(ang) * rad * 0.72, y1 = p.y + Math.sin(ang) * rad * 0.72;
        var x2 = p.x + Math.cos(ang) * rad, y2 = p.y + Math.sin(ang) * rad * 0.9 + ph * 10;
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
        c.beginPath(); c.arc(x2, y2, 1.7, 0, Math.PI * 2); c.fill();
      }
    }
    c.restore();
  };

  /* ---------- DOM 위치 동기화 ---------- */
  Map.syncDom = function () {
    var sc = Map.cam.scale, W = Map.W, H = Map.H;
    if (Map.card) Map.card.classList.toggle('zoomed', sc >= 0.58);
    if (Map.stage) Map.stage.style.setProperty('--tok', Math.round(clamp(14 + sc * 12, 17, 31)) + 'px');
    /* 핀 */
    for (var i = 0; i < Map.pins.length; i++) {
      var pin = Map.pins[i], d = pin.d;
      var p = Map.project((d.x0 + d.x1) / 2, -56);
      if (p.x < -40 || p.x > W + 40 || p.y < -30 || p.y > H + 20) { pin.el.style.display = 'none'; continue; }
      pin.el.style.display = '';
      pin.el.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) translate(-50%,-50%)';
      pin.el.classList.toggle('compact', sc >= 0.55);
    }
    /* 토큰 */
    var residents = CH.Sim.residents || [];
    for (var k = 0; k < residents.length; k++) {
      var r = residents[k], el = Map.tokens[r.id];
      if (!el) continue;
      var pp = Map.project(r.pos.x, r.pos.y);
      if (pp.x < -24 || pp.x > W + 24 || pp.y < -24 || pp.y > H + 24) { el.style.display = 'none'; continue; }
      el.style.display = '';
      el.style.transform = 'translate3d(' + pp.x.toFixed(1) + 'px,' + pp.y.toFixed(1) + 'px,0) translate(-50%,-50%)';
      el.classList.toggle('sleep', r.status === 'sleep');
      el.classList.toggle('moving', r.status === 'move');
    }
  };

})(window.CH);
