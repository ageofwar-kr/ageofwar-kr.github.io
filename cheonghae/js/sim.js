/* 청해특별시 v1.0 — 시뮬레이션 엔진 (시간·주민·정책·이벤트·청해톡·청해일보·교통) */
(function (CH) {
  'use strict';
  var D = CH.DB;
  var Sim = CH.Sim = {};

  Sim.state = null;
  Sim.residents = [];
  var autoSaveT = 0, metricsEmitT = 0, lastTickTs = 0;
  var MIN_PER_SEC = 1.2; /* 1× 배속에서 1초 = 1.2게임분 */

  /* ---------- 유틸 ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function hmToMin(s) { var p = s.split(':'); return (+p[0]) * 60 + (+p[1]); }
  function minOfDay() { return Sim.state.min % 1440; }
  function nid() { return Sim.state.nextId++; }
  function newState() {
    return {
      v: D.SAVE_VER, savedAt: 0,
      min: 8 * 60, speed: 1,
      slogan: D.DEFAULT_SLOGAN,
      policies: { tax: 15, curfew: false, crackdown: false, env: false, freeTransit: false, busMore: false, policeMore: false, fireBudget: false, healthMore: false },
      metrics: { approval: 60, economy: 57, safety: 64, happiness: 60, health: 62, congestion: 40 },
      weather: { type: '맑음' },
      events: {},
      posts: [], news: [], videos: [], insta: [], customResidents: [],
      nextId: 1, nextPostAt: 8 * 60 + 1.2, nextNewsAt: 8 * 60 + 6,
      queue: [], lastDay: 1, rush: false, jamNotified: false,
      weatherNextAt: 11 * 60, flags: {}
    };
  }

  Sim.gameTime = function () {
    var s = Sim.state, m = s.min;
    var day = Math.floor(m / 1440) + 1, mod = m % 1440;
    return { day: day, mod: mod, hour: mod / 60, minute: Math.floor(mod % 60), hhmm: pad2(Math.floor(mod / 60)) + ':' + pad2(Math.floor(mod % 60)), abs: m };
  };
  function isRushHour(h) { return (h >= 7.5 && h < 9.5) || (h >= 17.5 && h < 19.5); }
  Sim.isRushHour = isRushHour;

  Sim.curTemp = function () {
    var s = Sim.state, h = Sim.gameTime().hour;
    var t = 15 + 5 * Math.sin((h - 9) * Math.PI / 12);
    if (s.weather.type === '비') t -= 2;
    if (s.weather.type === '태풍') t -= 4;
    if (s.weather.type === '흐림') t -= 1;
    return Math.round(t);
  };
  Sim.weatherIcon = function () {
    return { '맑음': '☀️', '흐림': '☁️', '비': '🌧️', '태풍': '🌪️' }[Sim.state.weather.type] || '🌤️';
  };

  Sim.fmt = function (str, v, res) {
    if (!str) return '';
    return str
      .replace(/\{tax\}/g, Sim.state.policies.tax)
      .replace(/\{loc\}/g, (res && Sim.placeNameOfRes(res)) || (v && v.loc) || '청해')
      .replace(/\{dist\}/g, (res && D.districtAtX(res.pos.x).name) || '청해특별시')
      .replace(/\{slogan\}/g, Sim.state.slogan)
      .replace(/\{weather\}/g, Sim.state.weather.type)
      .replace(/\{temp\}/g, Sim.curTemp())
      .replace(/\{cong\}/g, Math.round(Sim.trafficCongestion()))
      .replace(/\{hour\}/g, Math.floor(Sim.gameTime().hour))
      .replace(/\{name\}/g, (res && res.name) || '시민');
  };

  /* ---------- 교통 혼잡도 ---------- */
  Sim.trafficCongestion = function () {
    var s = Sim.state, p = s.policies, h = Sim.gameTime().hour, base;
    if (isRushHour(h)) base = 76;
    else if (h >= 7 && h < 7.5) base = 52;
    else if (h >= 9.5 && h < 10.5) base = 48;
    else if (h >= 10.5 && h < 17) base = 34;
    else if (h >= 19.5 && h < 20.5) base = 44;
    else if (h >= 20.5 && h < 22) base = 27;
    else if (h >= 22 || h < 5) base = 12;
    else base = 20; /* 05~07 */
    var w = s.weather.type;
    if (w === '비') base += 7; else if (w === '흐림') base += 2; else if (w === '태풍') base += 15;
    if (p.freeTransit) base -= 16;
    if (p.busMore) base -= 12;
    var ev = s.events;
    if (ev.fire) base += 6;
    if (ev.port) base += 9;
    if (ev.steel_boost) base += 5;
    if (ev.factory) base += 4;
    if (ev.subway_delay) base += 11;
    if (ev.taxi_refuse) base += 4;
    if (ev.steel_strike) base -= 4;
    if (ev.fireworks) base += 3;
    return Math.round(clamp(base, 6, 97));
  };
  Sim.congestionLevel = function (c) { return c >= 70 ? '혼잡' : c >= 50 ? '서행' : c >= 35 ? '원활' : '여유'; };

  /* ---------- 지표 목표치 ---------- */
  Sim.computeTargets = function () {
    var s = Sim.state, p = s.policies, ev = s.events;
    var t = { approval: 60, economy: 57, safety: 64, happiness: 60, health: 62 };
    var tax = p.tax;
    t.approval += (15 - tax) * 0.9;
    t.economy += (15 - tax) * 0.55;
    t.happiness -= Math.max(0, tax - 15) * 0.55;
    t.happiness += Math.max(0, 15 - tax) * 0.2;
    if (p.curfew) { t.approval -= 8; t.safety += 11; t.happiness -= 8; t.economy -= 3; }
    if (p.crackdown) { t.approval += 5; t.economy += 1; t.happiness += 2; }
    if (p.env) { t.approval += 2; t.happiness += 9; t.economy -= 8; t.safety += 1.5; t.health += 3; }
    if (p.freeTransit) { t.approval += 7; t.happiness += 6; t.economy -= 5; }
    if (p.busMore) { t.approval += 4; t.happiness += 2; t.economy -= 3; }
    if (p.policeMore) { t.approval += 3; t.safety += 9; t.economy -= 3; t.happiness += 1; }
    if (p.fireBudget) { t.approval += 2; t.safety += 4; t.economy -= 3; t.happiness += 2; }
    if (p.healthMore) { t.approval += 4; t.economy -= 4; t.happiness += 3; t.health += 12; }
    var fb = p.fireBudget ? 0.55 : 1; /* 소방 예산 확대 시 재난 피해 완화 */
    if (ev.typhoon) { t.approval -= 3 * fb; t.safety -= 7 * fb; t.happiness -= 9 * fb; t.economy -= 6 * fb; t.health -= 7 * fb; }
    if (ev.fire) { t.approval -= 4 * fb; t.safety -= 5 * fb; t.happiness -= 4 * fb; t.economy -= 6 * fb; t.health -= 4 * fb; }
    if (ev.factory) { t.approval += 2; t.economy += 9; t.happiness -= 2; t.health -= 1; }
    if (ev.fireworks) { t.approval += 4; t.economy += 4; t.happiness += 9; }
    if (ev.steel_boost) { t.economy += 8; t.approval += 1; t.happiness -= 1; t.health -= 1.5; }
    if (ev.steel_strike) { t.economy -= 8; t.approval -= 2; t.happiness -= 3; t.safety -= 2; t.health -= 1; }
    if (ev.port) { t.economy -= 9; t.approval -= 4; t.safety -= 2; }
    if (ev.subway_delay) { t.approval -= 3; t.happiness -= 3; t.economy -= 2; }
    if (ev.taxi_refuse) { t.approval -= 4; t.happiness -= 4; t.safety -= 1; }
    var c = Sim.trafficCongestion();
    if (c > 68) { t.approval -= (c - 68) * 0.16; t.happiness -= (c - 68) * 0.1; t.economy -= (c - 68) * 0.05; }
    if (s.metrics.health < 50) t.approval -= 2;
    for (var k in t) t[k] = clamp(t[k], 8, 96);
    return t;
  };

  function applyTargetShift(oldT) {
    var s = Sim.state, newT = Sim.computeTargets();
    ['approval', 'economy', 'safety', 'happiness', 'health'].forEach(function (k) {
      s.metrics[k] = clamp(s.metrics[k] + (newT[k] - oldT[k]) * 0.3, 5, 98);
    });
  }
  function driftMetrics(dm) {
    var s = Sim.state, t = Sim.computeTargets();
    var k = 1 - Math.exp(-dm * 0.05);
    ['approval', 'economy', 'safety', 'happiness', 'health'].forEach(function (m) {
      s.metrics[m] = clamp(s.metrics[m] + (t[m] - s.metrics[m]) * k, 5, 98);
    });
    s.metrics.congestion = Sim.trafficCongestion();
  }

  /* ---------- 주민 ---------- */
  function makeRuntime(base, idx) {
    var r = {};
    for (var k in base) r[k] = base[k];
    r.idx = idx;
    r.custom = !!base.custom;
    r.pos = { x: r.home.x, y: r.home.y };
    r.path = [];
    r.cur = null;
    r.blockKey = null;
    r.status = 'stay';
    r.activity = '';
    r.icon = '🙂';
    r.interact = 0;
    r.grants = 0;
    r.warnings = 0;
    r.chat = [];
    r.lastReplyIdx = {};
    r.mood = 60;
    return r;
  }

  Sim.rebuildResidents = function () {
    var s = Sim.state;
    Sim.residents = [];
    var list = D.RESIDENTS.concat(s.customResidents || []);
    list.forEach(function (b, i) {
      var rr = makeRuntime(b, i);
      Sim.residents.push(rr);
    });
    Sim.residents.forEach(function (r) { Sim.placeAtCurrentBlock(r, true); });
  };

  Sim.resById = function (id) { for (var i = 0; i < Sim.residents.length; i++) if (Sim.residents[i].id === id) return Sim.residents[i]; return null; };

  function nearestStreet(x) {
    var best = D.STREETS[0], bd = 1e9;
    D.STREETS.forEach(function (sx) { var d = Math.abs(sx - x); if (d < bd) { bd = d; best = sx; } });
    return best;
  }
  function placeKeyNum(pid) { var n = 0; for (var i = 0; i < pid.length; i++) n = (n * 31 + pid.charCodeAt(i)) % 997; return n; }
  function placeCoords(r, pid) {
    if (pid === 'home' || !D.PLACES[pid]) return { x: r.home.x, y: r.home.y };
    var p = D.PLACES[pid];
    var dx = ((r.idx * 37 + placeKeyNum(pid) * 13) % 35 - 17) * 0.85;
    var dy = ((r.idx * 53 + placeKeyNum(pid) * 7) % 25 - 12) * 0.75;
    return { x: p.x + dx, y: p.y + dy };
  }
  function buildPath(from, to, r) {
    var vx1 = nearestStreet(from.x), vx2 = nearestStreet(to.x);
    var roadY = (from.y < 316 && to.y < 316) ? D.WORLD.mainY : D.WORLD.blvdY;
    var lane = (r.idx % 3 - 1) * 4.5;
    var pts = [{ x: from.x, y: from.y }, { x: vx1, y: from.y }, { x: vx1, y: roadY + lane }, { x: vx2, y: roadY + lane }, { x: vx2, y: to.y }, { x: to.x, y: to.y }];
    var out = [pts[0]];
    for (var i = 1; i < pts.length; i++) {
      var p = pts[i], q = out[out.length - 1];
      if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 2) out.push(p);
    }
    return out.slice(1);
  }

  function blockAt(r, m) {
    var rt = r.routine || [];
    var idx = -1;
    for (var i = 0; i < rt.length; i++) {
      if (hmToMin(rt[i][0]) <= m) idx = i; else break;
    }
    if (idx === -1) {
      var last = rt[rt.length - 1];
      return { idx: -1, place: 'home', label: '수면 중', icon: '💤', sleep: true, from: last ? hmToMin(last[0]) : 0 };
    }
    var b = rt[idx];
    return { idx: idx, place: b[1], label: b[2], icon: b[3], sleep: false, from: hmToMin(b[0]) };
  }
  function prevBlock(r, blk, m) {
    if (blk.idx === -1) {
      var rt = r.routine || [];
      if (!rt.length) return { place: 'home', label: '수면 중', icon: '💤' };
      var b = rt[rt.length - 1];
      return { place: b[1], label: b[2], icon: b[3] };
    }
    if (blk.idx === 0) return { place: 'home', label: '수면 중', icon: '💤' };
    var pb = r.routine[blk.idx - 1];
    return { place: pb[1], label: pb[2], icon: pb[3] };
  }
  function setBlock(r, blk, force) {
    var g = Sim.gameTime();
    var key = g.day * 1000 + blk.idx;
    if (!force && r.blockKey === key) return;
    r.blockKey = key;
    r.cur = blk;
    r.activity = blk.label; r.icon = blk.icon;
    var target = placeCoords(r, blk.place);
    r.targetXY = target; r.targetPlace = blk.place;
    if (Math.abs(r.pos.x - target.x) + Math.abs(r.pos.y - target.y) < 3) {
      r.pos.x = target.x; r.pos.y = target.y; r.path = []; r.status = blk.sleep ? 'sleep' : 'stay';
    } else {
      r.path = buildPath(r.pos, target, r);
      r.status = 'move';
    }
  }
  Sim.placeAtCurrentBlock = function (r, initial) {
    var m = minOfDay();
    var blk = blockAt(r, m);
    if (initial) {
      var pb = prevBlock(r, blk, m);
      var start = placeCoords(r, pb.place);
      /* 출근 시간대처럼 최근에 블록이 바뀐 경우: 이전 장소에서 출발시켜 이동 연출 */
      r.pos.x = start.x; r.pos.y = start.y;
      r.cur = blk; r.blockKey = Sim.gameTime().day * 1000 + blk.idx;
      r.activity = blk.label; r.icon = blk.icon;
      var target = placeCoords(r, blk.place);
      r.targetXY = target; r.targetPlace = blk.place;
      if (Math.abs(start.x - target.x) + Math.abs(start.y - target.y) < 6) {
        r.pos.x = target.x; r.pos.y = target.y; r.path = []; r.status = blk.sleep ? 'sleep' : 'stay';
      } else {
        r.path = buildPath(r.pos, target, r);
        r.status = 'move';
      }
    } else {
      setBlock(r, blk, true);
    }
  };

  function updateResidents(dt, sp) {
    var m = minOfDay();
    var stepBase = 24 * dt * sp;
    for (var i = 0; i < Sim.residents.length; i++) {
      var r = Sim.residents[i];
      var blk = blockAt(r, m);
      if (r.blockKey !== Sim.gameTime().day * 1000 + blk.idx) setBlock(r, blk, false);
      if (r.path.length) {
        var remain = stepBase * ((D.TRANSPORT[r.transport] || D.TRANSPORT.walk).speed) * (0.9 + (r.idx % 5) * 0.05);
        while (remain > 0 && r.path.length) {
          var tgt = r.path[0];
          var dx = tgt.x - r.pos.x, dy = tgt.y - r.pos.y;
          var d = Math.sqrt(dx * dx + dy * dy);
          if (d <= remain) { r.pos.x = tgt.x; r.pos.y = tgt.y; remain -= d; r.path.shift(); }
          else { r.pos.x += dx / d * remain; r.pos.y += dy / d * remain; remain = 0; }
        }
        if (!r.path.length) r.status = (r.cur && r.cur.sleep) ? 'sleep' : 'stay';
      } else if (r.status === 'move') {
        r.status = (r.cur && r.cur.sleep) ? 'sleep' : 'stay';
      }
    }
  }

  function archResident(arch, rndPick) {
    var list = Sim.residents.filter(function (r) { return r.arch === arch; });
    if (!list.length) return null;
    if (rndPick === false) return list[0];
    return pick(list);
  }

  /* ---------- 기분·속마음 ---------- */
  var EV_MOOD = {
    typhoon: { d: -6, a: { fisher: -4, tourist: -3, portworker: -2, homemaker: -2 } },
    fire: { d: -5, a: { factory: -5, steelworker: -5, steelboss: -4, portworker: -3 } },
    factory: { d: 1, a: { chaebol: 6, steelboss: 2, factory: 3, shipyard: 3, steelworker: 2, activist: -6, homemaker: -2, fisher: -2, student: -2 } },
    fireworks: { d: 5, a: { tourist: 4, owner: 2, merchant: 2, influencer: 3, fisher: 1 } },
    steel_boost: { d: 1, a: { steelworker: 6, steelboss: 8, chaebol: 3, portworker: 2, trucker: 2, steelunion: -1, activist: -5, homemaker: -2, fisher: -2 } },
    steel_strike: { d: -2, a: { steelunion: 3, steelworker: -1, steelboss: -8, chaebol: -4, factory: -3, trucker: -2 } },
    port: { d: -2, a: { portworker: -6, trucker: -7, steelboss: -5, chaebol: -4, owner: -2 } },
    subway_delay: { d: -1, a: { student: -5, office: -5, civil: -4, aide: -4, tourist: -4, activist: -4, steelworker: -4 } },
    taxi_refuse: { d: -1, a: { taxi: -5, tourist: -4, student: -3, influencer: -3 } }
  };
  var POL_WEIGHT = { curfew: 9, crackdown: 8, env: 8, freeTransit: 7, busMore: 4, policeMore: 4, fireBudget: 4, healthMore: 7 };

  function issueDeltas(r) {
    var s = Sim.state, p = s.policies, out = [];
    if (p.tax > 15) out.push(['tax', -r.taxHate * (p.tax - 15) * 0.75]);
    if (p.tax < 15) out.push(['tax', r.taxHate * (15 - p.tax) * 0.3]);
    for (var k in POL_WEIGHT) {
      if (p[k]) out.push([k, (r.support[k] || 0) * POL_WEIGHT[k]]);
    }
    for (var e in s.events) {
      var em = EV_MOOD[e]; if (!em) continue;
      var d = em.d + ((em.a && em.a[r.arch]) || 0);
      out.push([e, d]);
    }
    var c = Sim.trafficCongestion();
    if (c > 62) out.push(['traffic', -(c - 62) * 0.12 * ((r.transport === 'car' || r.transport === 'taxi' || r.transport === 'bus') ? 1.4 : 0.5)]);
    if (s.metrics.health < 52) out.push(['health', -(52 - s.metrics.health) * 0.2]);
    return out;
  }
  Sim.computeMood = function (r) {
    var s = Sim.state, mood = 54 + r.interact;
    var ds = issueDeltas(r);
    ds.forEach(function (x) { mood += x[1]; });
    return Math.round(clamp(mood, 5, 98));
  };
  Sim.updateMoods = function () {
    Sim.residents.forEach(function (r) { r.mood = Sim.computeMood(r); });
  };
  Sim.innerThought = function (r) {
    var ds = issueDeltas(r);
    var worst = null, wv = -2.5;
    ds.forEach(function (x) { if (x[1] < wv) { wv = x[1]; worst = x[0]; } });
    var issue = worst || 'general';
    if (issue === 'health') issue = 'healthMore';
    if (issue === 'traffic') issue = 'traffic';
    var archT = D.THOUGHTS_ARCH[r.arch] && D.THOUGHTS_ARCH[r.arch][issue];
    var list = archT || D.THOUGHTS[issue] || D.THOUGHTS.general;
    var v = Sim.vctx();
    return Sim.fmt(pick(list), v, r);
  };

  /* ---------- 컨텍스트 ---------- */
  Sim.activeEvents = function () {
    var out = [];
    for (var k in Sim.state.events) if (Sim.state.events[k]) out.push(k);
    return out;
  };
  Sim.vctx = function () {
    var s = Sim.state, g = Sim.gameTime();
    var ev = {};
    for (var k in s.events) if (s.events[k]) ev[k] = true;
    return {
      hour: g.hour, day: g.day, tax: s.policies.tax, pol: s.policies, ev: ev, active: Object.keys(ev),
      weather: s.weather.type, temp: Sim.curTemp(), metrics: s.metrics, congestion: Sim.trafficCongestion(),
      rush: isRushHour(g.hour), slogan: s.slogan, res: null
    };
  };
  Sim.placeNameOfRes = function (r) {
    var blk = r.targetPlace;
    if (blk === 'home' || !blk) return D.districtAtX(r.pos.x).name + ' 자택';
    var p = D.PLACES[blk];
    return p ? p.name : D.districtAtX(r.pos.x).name;
  };
  Sim.statusText = function (r) {
    if (r.status === 'sleep') return '수면 중';
    if (r.status === 'move') return '이동 중 → ' + (r.targetPlace === 'home' ? '자택' : (D.PLACES[r.targetPlace] ? D.PLACES[r.targetPlace].name : ''));
    return r.activity || '활동 중';
  };

  /* ---------- 작성자 스냅샷 ---------- */
  function snap(r) {
    return { id: r.id, name: r.name, emoji: r.emoji, color: r.color, role: r.role, dist: D.districtAtX(r.pos.x).name, root: r.root };
  }
  function snapMayor() { return { id: 'mayor', name: D.MAYOR.name, emoji: D.MAYOR.emoji, color: D.MAYOR.color, role: '청해특별시장', dist: '청해특별시청', root: '시장' }; }

  /* ---------- 청해톡 ---------- */
  var CAT_PRIORITY_EVENTS = {
    typhoon: 3, fire: 3, port: 2.5, fireworks: 2.5, steel_boost: 2.5, steel_strike: 2.5, factory: 2,
    subway_delay: 2.5, taxi_refuse: 2.5
  };

  function genComments(author, cat, n) {
    var out = [];
    var cand = Sim.residents.filter(function (r) { return r.id !== author.id && r.status !== 'sleep'; });
    if (!cand.length) cand = Sim.residents.filter(function (r) { return r.id !== author.id; });
    if (!cand.length) return out;
    var used = {};
    for (var i = 0; i < n; i++) {
      var c = pick(cand);
      if (used[c.id]) continue; used[c.id] = 1;
      var text = null;
      var oppBank = D.OPP_COMMENTS[cat];
      if (oppBank && author.root && c.root && author.root !== c.root && Math.random() < 0.62) text = pick(oppBank);
      else if (D.ARCH_COMMENTS[c.arch] && Math.random() < 0.34) text = pick(D.ARCH_COMMENTS[c.arch]);
      else text = pick(D.COMMENTS[cat] || D.COMMENTS['일상']);
      out.push({ u: c.name, emoji: c.emoji, color: c.color, text: text });
    }
    return out;
  }

  function makePostObj(author, text, cat, opts) {
    opts = opts || {};
    var s = Sim.state;
    var likes = opts.likes != null ? opts.likes : Math.round(rnd(4, 46) + text.length * 0.35 + (author.root === '시장' ? 60 : 0));
    var nC = opts.noComments ? 0 : (1 + Math.floor(Math.random() * 3));
    return {
      id: 'p' + nid(), t: opts.t != null ? opts.t : s.min,
      author: author, text: text, cat: cat, likes: likes,
      comments: opts.comments || genComments(author, cat, nC), mayor: !!opts.mayor
    };
  }
  function pushPost(p) {
    Sim.state.posts.unshift(p);
    if (Sim.state.posts.length > 70) Sim.state.posts.length = 70;
    CH.emit('post', p);
  }

  function pickTemplateResident(tpl, ctx) {
    var list = Sim.residents.filter(function (r) {
      if (r.status === 'sleep' && !ctx.active.length) return false;
      if (tpl.who && tpl.who.indexOf(r.arch) === -1) return false;
      if (tpl.root && r.root !== tpl.root) return false;
      return true;
    });
    return list;
  }

  Sim.genOrganicPost = function (tOverride) {
    var s = Sim.state, ctx = Sim.vctx();
    var cands = [];
    for (var i = 0; i < D.POSTS.length; i++) {
      var tpl = D.POSTS[i];
      if (tpl.when && !tpl.when(ctx)) continue;
      if (tpl.hrs && (ctx.hour < tpl.hrs[0] || ctx.hour >= tpl.hrs[1])) continue;
      var list = pickTemplateResident(tpl, ctx);
      if (!list.length) continue;
      var w = 1;
      /* 이벤트 활성 중에는 이벤트 관련 카테고리 가중치 ↑ */
      if (ctx.active.length) {
        if (tpl.cat === '재난' || tpl.cat === '교통' || tpl.cat === '청해제철' || tpl.cat === '해성그룹' || tpl.cat === '송포관광') w += 0.6;
      }
      if (tpl.cat === '일상') w = 0.8;
      for (var q = 0; q < Math.round(w * 2); q++) cands.push([tpl, list]);
    }
    if (!cands.length) return null;
    var c = pick(cands), tpl2 = c[0], res = pick(c[1]);
    ctx.res = res;
    var text = typeof tpl2.text === 'function' ? tpl2.text(ctx, res) : Sim.fmt(tpl2.text, ctx, res);
    var post = makePostObj(snap(res), text, tpl2.cat, { t: tOverride });
    pushPost(post);
    return post;
  };

  function nextPostGap() {
    var s = Sim.state, h = Sim.gameTime().hour;
    var evN = Sim.activeEvents().length;
    var base = rnd(7, 15);
    if (evN) base = rnd(4, 9);
    if (h < 6) base = rnd(16, 28);
    if (isRushHour(h)) base = Math.min(base, rnd(5, 10));
    return base;
  }

  function queueReactive(key, delayBase) {
    var list = D.REACTIVE[key];
    if (!list) return;
    var s = Sim.state;
    list.forEach(function (it, i) {
      s.queue.push({ at: s.min + (delayBase == null ? 0.4 : delayBase) + i * rnd(1.2, 2.4), arch: it.arch, id: it.id, text: it.text, cat: reactiveCat(key) });
    });
    s.queue.sort(function (a, b) { return a.at - b.at; });
  }
  function reactiveCat(key) {
    if (/curfew|crackdown|env|freeTransit|busMore|police|fireBudget|health|tax/.test(key)) return '시정';
    if (/subway|taxi/.test(key)) return '교통';
    if (/typhoon|fire$|port/.test(key)) return '재난';
    if (/factory/.test(key)) return '해성그룹';
    if (/fireworks/.test(key)) return '송포관광';
    if (/steel/.test(key)) return '청해제철';
    return '일상';
  }
  function processQueue() {
    var s = Sim.state;
    while (s.queue.length && s.queue[0].at <= s.min) {
      var it = s.queue.shift();
      var rest = it.id ? Sim.resById(it.id) : archResident(it.arch);
      if (!rest) rest = archResident(it.arch) || pick(Sim.residents.filter(function (r) { return r.status !== 'sleep'; }).length ? Sim.residents.filter(function (r) { return r.status !== 'sleep'; }) : Sim.residents);
      if (!rest) continue;
      var ctx = Sim.vctx(); ctx.res = rest;
      var text = Sim.fmt(it.text, ctx, rest);
      var post = makePostObj(snap(rest), text, it.cat || '일상');
      pushPost(post);
    }
  }

  /* ---------- 청해일보 ---------- */
  function genNewsComments(cat) {
    var out = [], cand = Sim.residents.filter(function (r) { return r.status !== 'sleep'; });
    if (!cand.length) cand = Sim.residents;
    var used = {};
    var n = 2 + Math.floor(Math.random() * 3);
    for (var i = 0; i < n; i++) {
      var c = pick(cand); if (used[c.id]) continue; used[c.id] = 1;
      var text = (D.ARCH_COMMENTS[c.arch] && Math.random() < 0.3) ? pick(D.ARCH_COMMENTS[c.arch]) : pick(D.NEWS_COMMENTS[cat] || D.NEWS_COMMENTS['사회']);
      out.push({ u: c.name, emoji: c.emoji, color: c.color, text: text });
    }
    return out;
  }
  Sim.addNews = function (item) {
    var s = Sim.state, ctx = Sim.vctx();
    var title = Sim.fmt(item.title || '', ctx);
    var body = Sim.fmt(item.body || '', ctx);
    var n = { id: 'n' + nid(), t: item.t != null ? item.t : s.min, day: Math.floor((item.t != null ? item.t : s.min) / 1440) + 1, cat: item.cat || '사회', title: title, body: body, urgent: !!item.urgent, comments: item.comments || genNewsComments(item.cat || '사회'), mayor: !!item.mayor };
    s.news.unshift(n);
    if (s.news.length > 70) s.news.length = 70;
    CH.emit('news', n);
    if (n.urgent) CH.emit('urgent', n);
    return n;
  };
  function genPeriodicNews() {
    var ctx = Sim.vctx();
    var recent = {};
    Sim.state.news.slice(0, 6).forEach(function (n) { recent[n.title] = 1; });
    for (var tries = 0; tries < 8; tries++) {
      var mk = pick(D.NEWS_MAKERS), item;
      try { item = mk(ctx); } catch (e) { continue; }
      if (!recent[item.title]) { Sim.addNews(item); return; }
    }
  }

  /* ---------- 청튜브 · 청스타 ---------- */
  var YT_USERS = ['청해아재', '송포갈매기', '해금공돌이', '유리바다', '청람22', '배고픈청년', '등대지기', '마천루', '제철장인', '바다보고싶다', '출근러', '카페인중독', '해천주민', '청해역대기'];
  function genYtComments(video) {
    var out = [], pool = (D.YT_COMMENTS[video.cat] || []).concat(D.YT_COMMENTS.generic);
    var n = 7 + Math.floor(Math.random() * 4), used = {};
    for (var i = 0; i < n; i++) {
      var u = pick(YT_USERS); if (used[u]) continue; used[u] = 1;
      out.push({ u: u, text: pick(pool), t: ['방금 전', '1분 전', '3분 전', '7분 전', '12분 전', '25분 전', '1시간 전'][i % 7], like: Math.floor(rnd(0, 98)) });
    }
    return out;
  }
  Sim.addVideo = function (data) {
    var s = Sim.state;
    var v = {
      id: 'v' + nid(), title: data.title, channel: data.channel || '청해특별시 공식', cat: data.cat || '시사',
      emoji: data.emoji || '🎬', grad: data.grad || ['#1c4e80', '#0b2238'], views: data.views != null ? data.views : Math.floor(rnd(8000, 42000)),
      dur: data.dur || '0' + (3 + Math.floor(Math.random() * 6)) + ':' + pad2(Math.floor(Math.random() * 60)),
      desc: data.desc || '', tags: data.tags || [], added: s.min, official: !!data.official,
      comments: data.comments || genYtComments(data)
    };
    s.videos.unshift(v);
    CH.emit('video', v);
    return v;
  };
  Sim.addInsta = function (data) {
    var s = Sim.state;
    var it = {
      id: 'i' + nid(), authorId: data.authorId || null, authorName: data.authorName || null,
      emoji: data.emoji || '📷', grad: data.grad || ['#3c66ad', '#16345e'], caption: data.caption || '',
      tags: data.tags || '', likes: data.likes != null ? data.likes : Math.floor(rnd(80, 400)),
      comments: (data.comments || []).map(function (c) { return typeof c === 'string' ? { u: pick(YT_USERS), text: c } : c; }),
      liked: false, t: s.min, added: s.min
    };
    s.insta.unshift(it);
    CH.emit('insta', it);
    return it;
  };

  /* ---------- 이벤트 ---------- */
  Sim.fireEvent = function (id) {
    var s = Sim.state, def = D.EVENTS[id];
    if (!def) return false;
    if (s.events[id]) {
      var rem = Math.max(0, Math.round(s.events[id].end - s.min));
      CH.emit('toast', { icon: '⏳', text: def.name + ' 이벤트가 이미 진행 중입니다 (약 ' + Math.ceil(rem / 60) + '시간 남음)' });
      return false;
    }
    var oldT = Sim.computeTargets();
    s.events[id] = { start: s.min, end: s.min + def.dur };
    applyTargetShift(oldT);
    var nr = D.NEWS_REACTIVE['ev_' + id];
    if (nr) Sim.addNews({ cat: nr.cat, title: nr.title, body: nr.body, urgent: !!nr.urgent });
    queueReactive('ev_' + id, 0.4);
    if (D.VIDEO_DYNAMIC['ev_' + id]) Sim.addVideo(D.VIDEO_DYNAMIC['ev_' + id]);
    if (D.INSTA_DYNAMIC['ev_' + id]) Sim.addInsta(D.INSTA_DYNAMIC['ev_' + id]);
    if (id === 'typhoon') { s.weather.type = '태풍'; CH.emit('weather'); }
    if (id === 'steel_strike') { /* 해금역 원료 화차 정지 연출은 Map에서 events로 처리 */ }
    CH.emit('event', { id: id, active: true });
    CH.emit('toast', { icon: def.icon, text: '돌발 이벤트: ' + def.name + ' 발생!' });
    CH.emit('state');
    Sim.save();
    return true;
  };
  function checkEvents() {
    var s = Sim.state;
    for (var id in s.events) {
      if (s.events[id] && s.min >= s.events[id].end) {
        var oldT = Sim.computeTargets();
        delete s.events[id];
        applyTargetShift(oldT);
        var def = D.EVENTS[id];
        var nr = D.NEWS_REACTIVE['ev_' + id + '_end'];
        if (nr) Sim.addNews({ cat: nr.cat, title: nr.title, body: nr.body });
        if (id === 'typhoon' && s.weather.type === '태풍') { s.weather.type = '흐림'; CH.emit('weather'); }
        CH.emit('event', { id: id, active: false });
        CH.emit('toast', { icon: '✅', text: def.name + ' 종료' });
        CH.emit('state');
      }
    }
  }

  /* ---------- 정책 ---------- */
  Sim.setSpeed = function (v) { Sim.state.speed = v; CH.emit('speed'); CH.emit('clock'); };
  Sim.setTax = function (v) {
    var s = Sim.state; v = clamp(Math.round(v), 5, 30);
    if (v === s.policies.tax) return;
    var oldT = Sim.computeTargets();
    var up = v > s.policies.tax;
    s.policies.tax = v;
    applyTargetShift(oldT);
    var nr = D.NEWS_REACTIVE['tax'];
    Sim.addNews({ cat: nr.cat, title: nr.title, body: nr.body, urgent: true });
    queueReactive(up ? 'tax_up' : 'tax_down', 0.4);
    CH.emit('state'); CH.emit('metrics'); CH.emit('toast', { icon: '💰', text: '세율이 ' + v + '%로 조정되었습니다' });
    Sim.save();
  };
  Sim.togglePolicy = function (key) {
    var s = Sim.state, meta = D.POLICY_META[key];
    if (!meta) return;
    var oldT = Sim.computeTargets();
    s.policies[key] = !s.policies[key];
    var on = s.policies[key];
    applyTargetShift(oldT);
    var nr = D.NEWS_REACTIVE[key + (on ? '_on' : '_off')];
    if (nr) Sim.addNews({ cat: nr.cat, title: nr.title, body: nr.body, urgent: !!nr.urgent });
    queueReactive(key + (on ? '_on' : '_off'), 0.4);
    var dk = key + (on ? '_on' : '_off');
    if (D.VIDEO_DYNAMIC[dk]) Sim.addVideo(D.VIDEO_DYNAMIC[dk]);
    if (D.INSTA_DYNAMIC[dk]) Sim.addInsta(D.INSTA_DYNAMIC[dk]);
    CH.emit('state'); CH.emit('metrics');
    CH.emit('toast', { icon: meta.icon, text: meta.title + (on ? ' 시행' : ' 해제') });
    Sim.save();
  };
  Sim.setSlogan = function (text) {
    text = (text || '').trim().slice(0, 40);
    if (!text) return false;
    Sim.state.slogan = text;
    CH.emit('state'); CH.emit('toast', { icon: '🏙️', text: '도시 슬로건이 변경되었습니다' });
    Sim.save();
    return true;
  };

  /* ---------- 시장 공식 발언 ---------- */
  function summarize(text, n) { var t = text.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; }
  function detectTopic(text) {
    var rules = [
      [/세금|세율|감세|증세/, 'tax'], [/통행금지|야간/, 'curfew'], [/바가지|가격표/, 'crackdown'], [/환경|공단|규제/, 'env'],
      [/무료|버스|지하철|교통|증차|정체/, 'transit'], [/제철|고로|철강|파업/, 'steel'], [/해성|조선소/, 'haesung'],
      [/의료|병원|응급/, 'health'], [/소방|화재/, 'fire'], [/경찰|치안|순찰/, 'police'], [/태풍/, 'typhoon']
    ];
    for (var i = 0; i < rules.length; i++) if (rules[i][0].test(text)) return rules[i][1];
    return 'general';
  }
  function genMayorReplies(text) {
    var topic = detectTopic(text), bank = (D.MAYOR_REPLIES[topic] || []).concat(D.MAYOR_REPLIES.general);
    var out = [], usedArch = {};
    var n = 2 + Math.floor(Math.random() * 3);
    for (var tries = 0; tries < 20 && out.length < n; tries++) {
      var it = pick(bank);
      if (usedArch[it.arch]) continue;
      var rest = archResident(it.arch);
      if (!rest) continue;
      usedArch[it.arch] = 1;
      var ctx = Sim.vctx(); ctx.res = rest;
      out.push({ u: rest.name, emoji: rest.emoji, color: rest.color, text: Sim.fmt(it.text, ctx, rest) });
    }
    return out;
  }
  Sim.publishMayor = function (mode, text) {
    text = (text || '').trim();
    if (!text) return false;
    var s = Sim.state, ctx = Sim.vctx();
    if (mode === 'talk') {
      var p = makePostObj(snapMayor(), text, '시정', { mayor: true, comments: genMayorReplies(text), likes: Math.round(rnd(120, 260)) });
      pushPost(p);
      s.metrics.approval = clamp(s.metrics.approval + 0.6, 5, 98);
      CH.emit('toast', { icon: '📢', text: '청해톡에 시장 공지가 게시되었습니다' });
    } else if (mode === 'interview') {
      Sim.addNews({ cat: '정치', urgent: true, title: '청해일보, 청해특별시장 단독 인터뷰 — "' + summarize(text, 26) + '"', body: 'Q. 최근 시정 운영과 관련해 시민들이 궁금해한다. 청해특별시장은 이렇게 답했다.\n\n"' + text + '"\n\n청해일보는 시장의 발언을 다음 호에 전문 게재할 예정이다.', mayor: true });
      s.metrics.approval = clamp(s.metrics.approval + 0.8, 5, 98);
      CH.emit('toast', { icon: '📰', text: '청해일보에 시장 인터뷰가 송고되었습니다' });
    } else if (mode === 'video') {
      var v = Sim.addVideo({ title: '청해특별시장 대국민 담화 — ' + summarize(text, 22), channel: '청해특별시 공식', cat: '시사', emoji: '🏛️', grad: ['#1c4e80', '#0b2238'], dur: '05:30', desc: text, tags: ['청해특별시장', '대국민담화', '시정'], views: Math.floor(rnd(18000, 46000)), official: true });
      Sim.addNews({ cat: '정치', urgent: true, title: '청해특별시장, 대국민 담화 발표… "' + summarize(text, 26) + '"', body: text, mayor: true });
      var p2 = makePostObj(snapMayor(), '대국민 담화를 발표했습니다. 청튜브 「' + v.title + '」에서 전체 영상을 확인해 주세요. 🏛️', '시정', { mayor: true, comments: genMayorReplies(text), likes: 190 });
      pushPost(p2);
      s.metrics.approval = clamp(s.metrics.approval + 1.2, 5, 98);
      CH.emit('toast', { icon: '▶️', text: '청튜브에 시장 대국민 담화가 올라갔습니다' });
    }
    CH.emit('state'); CH.emit('metrics');
    Sim.save();
    return true;
  };

  /* ---------- 주민 상호작용 ---------- */
  Sim.chatReply = function (res, input) {
    var text = (input || '').trim();
    var ctx = Sim.vctx(); ctx.res = res;
    if (text) {
      for (var i = 0; i < D.CHAT.kw.length; i++) {
        var k = D.CHAT.kw[i];
        if (k.re.test(text)) {
          var idx = (res.lastReplyIdx[i] || 0);
          var rep = k.replies[idx % k.replies.length];
          res.lastReplyIdx[i] = idx + 1;
          return Sim.fmt(rep, ctx, res);
        }
      }
    }
    var mood = Sim.computeMood(res);
    var bank = mood >= 66 ? D.CHAT.moodHi : mood >= 45 ? D.CHAT.moodMid : D.CHAT.moodLo;
    return Sim.fmt(pick(bank), ctx, res);
  };
  Sim.interact = function (resId, action, text) {
    var r = Sim.resById(resId);
    if (!r) return null;
    var s = Sim.state, out = { ok: true };
    if (action === 'talk') {
      var t = (text || '').trim();
      if (!t) return { ok: false };
      r.chat.push({ from: 'mayor', text: t });
      var reply = Sim.chatReply(r, t);
      r.chat.push({ from: 'res', text: reply });
      r.interact = clamp(r.interact + 1.2, -25, 25);
      out.reply = reply;
    } else if (action === 'grant') {
      var gain = 9 / (1 + r.grants * 0.7);
      r.grants++;
      r.interact = clamp(r.interact + gain, -25, 25);
      s.metrics.approval = clamp(s.metrics.approval + 1.1, 5, 98);
      s.metrics.happiness = clamp(s.metrics.happiness + 0.7, 5, 98);
      s.metrics.economy = clamp(s.metrics.economy - 0.5, 5, 98);
      var msg = '지원금이 지급되었습니다. "' + r.name + '"님 기분이 좋아졌습니다 💰';
      r.chat.push({ from: 'res', text: '어머, 지원금이라니… 감사합니다 시장님! ' + (r.arch === 'owner' || r.arch === 'merchant' ? '이번 달 장사에 큰 힘이 됩니다.' : '꼭 잘 쓰겠습니다.') });
      out.msg = msg; out.delta = Math.round(gain);
      CH.emit('toast', { icon: '💰', text: r.name + '님에게 지원금 지급 (+' + out.delta + ' 기분)' });
    } else if (action === 'warn') {
      var loss = 11 / (1 + r.warnings * 0.5);
      r.warnings++;
      r.interact = clamp(r.interact - loss, -25, 25);
      s.metrics.approval = clamp(s.metrics.approval - 0.6, 5, 98);
      s.metrics.happiness = clamp(s.metrics.happiness - 0.4, 5, 98);
      var angry = pick(['아… 경고까지 받으니 좀 서운하네요 ㅠ', '시장님, 현장 상황은 다르다고요…', '알겠습니다… 조심할게요 ㅠㅠ']);
      r.chat.push({ from: 'res', text: angry });
      out.msg = '"' + r.name + '"님에게 경고를 주었습니다 ⚠️';
      /* 경고 직후 불만 글 예약 */
      s.queue.push({ at: s.min + 1.5, id: r.id, text: '시장님한테 경고받음… ' + pick(['솔직히 억울하다', '현장 사정은 다르다고요', '그래도 할 말은 하겠습니다', '오늘 기분 최악 ㅠ']), cat: '시정' });
      CH.emit('toast', { icon: '⚠️', text: r.name + '님에게 경고 (' + Math.round(loss) + ' 기분 하락)' });
    }
    Sim.updateMoods();
    CH.emit('resident', r); CH.emit('metrics');
    Sim.save();
    return out;
  };

  /* ---------- 커스텀 주민 추가 ---------- */
  Sim.addResident = function (o) {
    var s = Sim.state;
    var name = (o.name || '').trim().slice(0, 12), role = (o.role || '').trim().slice(0, 24);
    var district = o.district || 'cheonghae', arch = o.arch || 'citizen';
    if (!name || !role) return { ok: false, msg: '이름과 직업을 입력해 주세요.' };
    var dist = D.districtById(district);
    var base = D.ARCH_DEFAULT[arch] || D.ARCH_DEFAULT.citizen;
    var idx = D.RESIDENTS.length + (s.customResidents || []).length;
    var root = (arch === 'tourist') ? '외지' : (district === 'songpo' || district === 'haegeum' ? '토박이' : '신도시');
    var transports = arch === 'taxi' ? ['taxi'] : arch === 'tourist' || arch === 'student' ? ['subway'] : arch === 'steelworker' || arch === 'office' || arch === 'civil' || arch === 'aide' ? ['subway', 'bus', 'car'] : ['bus', 'walk', 'car', 'subway'];
    var cx = (dist.x0 + dist.x1) / 2;
    var hx = clamp(cx + rnd(-90, 90), dist.x0 + 26, dist.x1 - 26);
    var rec = {
      id: 'c' + nid(), name: name, emoji: D.CUSTOM_EMOJIS[idx % D.CUSTOM_EMOJIS.length], color: D.CUSTOM_COLORS[idx % D.CUSTOM_COLORS.length],
      arch: arch, role: role, district: district, root: root, age: 22 + Math.floor(Math.random() * 35),
      transport: pick(transports), bio: role + ' — 청해특별시에 새로 합류한 시민.',
      home: { x: hx, y: 322 + (idx % 3) * 10 }, taxHate: base[0], support: JSON.parse(JSON.stringify(base[1])),
      routine: D.buildCustomRoutine(district, arch), custom: true
    };
    s.customResidents = s.customResidents || [];
    s.customResidents.push(rec);
    var rr = makeRuntime(rec, Sim.residents.length);
    Sim.residents.push(rr);
    Sim.placeAtCurrentBlock(rr, true);
    /* 환영 글 + 뉴스 */
    var ctx = Sim.vctx(); ctx.res = rr;
    var post = makePostObj(snap(rr), '안녕하세요! ' + dist.name + '에 새로 온 ' + name + '입니다. ' + role + '로 열심히 살아보겠습니다 🙂', '일상');
    pushPost(post);
    Sim.addNews({ cat: '사회', title: '청해특별시, 새 주민 ' + name + ' 씨 등록… "' + role + '"', body: dist.name + '에 새 주민 ' + name + '(' + (D.ARCH_LABEL[arch] || '시민') + ') 씨가 합류했다. 청해특별시는 인구 유입이 이어지고 있다고 밝혔다.' });
    CH.emit('resident', rr); CH.emit('residents');
    CH.emit('toast', { icon: '🎉', text: '새 주민 "' + name + '"님이 ' + dist.name + '에 합류했습니다!' });
    Sim.save();
    return { ok: true, resident: rr };
  };

  /* ---------- 출동 요청 (경찰·소방·구급) ---------- */
  Sim.getDispatches = function () {
    var s = Sim.state, ev = s.events, h = Sim.gameTime().hour;
    var protest = (h >= 13.5 && h < 16.5);
    var police = [];
    var nPol = 1 + (s.policies.curfew ? 1 : 0) + (ev.taxi_refuse ? 1 : 0) + (protest ? 1 : 0) + (ev.fire ? 1 : 0);
    for (var i = 0; i < Math.min(nPol, 4); i++) {
      var tgtX = null;
      if (ev.taxi_refuse && i === 0) tgtX = 165; /* 송포 교통단속 */
      else if (ev.taxi_refuse && i === 1) tgtX = 860;
      else if (protest && i === (ev.taxi_refuse ? 2 : (s.policies.curfew ? 1 : 0))) tgtX = 760; /* 시청 광장 */
      else if (ev.fire) tgtX = 505;
      else if (s.policies.curfew) tgtX = [505, 1195, 860, 165][i % 4];
      police.push({ targetX: tgtX });
    }
    var fire = [], nFire = (ev.fire ? 2 : 0) + (ev.typhoon ? 1 : 0) + (ev.port ? 1 : 0);
    for (var j = 0; j < Math.min(nFire, 3); j++) {
      fire.push({ targetX: ev.fire ? 505 : ev.port ? 560 : 200 });
    }
    var amb = [], nAmb = (ev.typhoon ? 1 : 0) + (ev.fire ? 1 : 0) + (ev.port ? 1 : 0) + (s.metrics.health < 48 ? 1 : 0);
    for (var a = 0; a < Math.min(nAmb, 2); a++) {
      amb.push({ targetX: ev.typhoon ? 200 : ev.fire ? 505 : ev.port ? 560 : 985 });
    }
    return { police: police, fire: fire, ambulance: amb, protest: protest };
  };

  /* ---------- 저장 / 불러오기 / 초기화 ---------- */
  function serialize() {
    var s = Sim.state;
    return {
      v: D.SAVE_VER, savedAt: Date.now(), min: s.min, speed: s.speed, slogan: s.slogan,
      policies: s.policies, metrics: { approval: s.metrics.approval, economy: s.metrics.economy, safety: s.metrics.safety, happiness: s.metrics.happiness, health: s.metrics.health },
      weather: s.weather, events: s.events, customResidents: s.customResidents,
      posts: s.posts.slice(0, 40), news: s.news.slice(0, 40), videos: s.videos, insta: s.insta,
      nextId: s.nextId, nextPostAt: s.nextPostAt, nextNewsAt: s.nextNewsAt, lastDay: s.lastDay, weatherNextAt: s.weatherNextAt
    };
  }
  Sim.save = function () {
    try { localStorage.setItem(D.LS_KEY, JSON.stringify(serialize())); Sim.state.savedAt = Date.now(); return true; }
    catch (e) { return false; }
  };
  Sim.load = function () {
    try {
      var raw = localStorage.getItem(D.LS_KEY);
      if (!raw) return false;
      var d = JSON.parse(raw);
      if (!d || d.v !== D.SAVE_VER) return false;
      var s = newState();
      s.min = d.min || s.min; s.speed = [0, 1, 2, 5].indexOf(d.speed) >= 0 ? d.speed : 1;
      s.slogan = d.slogan || s.slogan;
      for (var k in s.policies) if (d.policies && d.policies[k] != null) s.policies[k] = d.policies[k];
      if (d.metrics) for (var m in d.metrics) s.metrics[m] = d.metrics[m];
      s.weather = d.weather || s.weather;
      s.events = d.events || {};
      var now = s.min;
      for (var e in s.events) { if (!s.events[e] || s.events[e].end <= now) delete s.events[e]; }
      s.customResidents = d.customResidents || [];
      s.posts = d.posts || []; s.news = d.news || [];
      s.videos = (d.videos && d.videos.length) ? d.videos : seedVideos();
      s.insta = (d.insta && d.insta.length) ? d.insta : seedInsta();
      s.nextId = d.nextId || 1000;
      s.nextPostAt = d.nextPostAt || s.min + 2;
      s.nextNewsAt = d.nextNewsAt || s.min + 8;
      s.lastDay = d.lastDay || (Math.floor(s.min / 1440) + 1);
      s.weatherNextAt = d.weatherNextAt || (Math.floor(s.min / 180) * 180 + 180);
      s.metrics.congestion = Sim.trafficCongestionFor(s);
      Sim.state = s;
      return true;
    } catch (err) { return false; }
  };
  Sim.trafficCongestionFor = function (s) {
    var saved = Sim.state; Sim.state = s; var c = Sim.trafficCongestion(); Sim.state = saved; return c;
  };

  function seedVideos() {
    return D.VIDEOS_SEED.map(function (v) {
      var o = {}; for (var k in v) o[k] = v[k];
      o.id = v.id; o.added = 0; o.comments = genYtComments(o); o.views = v.views;
      return o;
    });
  }
  function seedInsta() {
    return D.INSTA_SEED.map(function (x) {
      var o = {}; for (var k in x) o[k] = x[k];
      o.t = 0; o.added = 0; o.liked = false;
      o.comments = (x.comments || []).map(function (c) { return typeof c === 'string' ? { u: pick(YT_USERS), text: c } : c; });
      return o;
    });
  }

  Sim.init = function () {
    var loaded = Sim.load();
    if (!loaded) {
      var s = newState();
      Sim.state = s;
      s.videos = seedVideos();
      s.insta = seedInsta();
      Sim.rebuildResidents();
      Sim.updateMoods();
      /* 초기 청해톡 글 5개 + 뉴스 3개 */
      for (var i = 0; i < 5; i++) {
        var t = s.min - (5 + i * 9) - rnd(0, 3);
        Sim.genOrganicPost(t);
      }
      var ctx = Sim.vctx();
      function seedNews(cat, title, body, t, urgent) {
        var n = { id: 'n' + nid(), t: t, day: 1, cat: cat, title: title, body: body, urgent: !!urgent, comments: genNewsComments(cat) };
        s.news.unshift(n);
      }
      seedNews('교통', '출근길 해안대로·청해대로 정체… 혼잡도 ' + Math.round(Sim.trafficCongestion()) + '%', '청해특별시 교통정보센터에 따르면 오전 출근 시간대 해안대로와 청해대로 곳곳에서 차량이 서행 중이다. 지하철 1호선과 시내버스는 정상 운행 중이다.', s.min - 25);
      seedNews('날씨', '오늘의 청해 날씨: 맑음 · ' + Sim.curTemp() + '°C', '청해특별시는 오늘 맑은 날씨를 보이겠다. 해안 지역은 바람이 다소 강하겠으니 산책 시 겉옷을 챙기자.', s.min - 55);
      seedNews('경제', '청해제철, 고로 가동률 90%대… 철강 수출 안정세', '청해제철 종합제철소의 고로(용광로) 가동률이 90%대를 유지하고 있다. 청해항에서 하역된 철광석·석탄이 해금역 화물선로를 통해 원료로 공급되며 생산을 뒷받침하고 있다.', s.min - 80);
      s.nextPostAt = s.min + 2.2; s.nextNewsAt = s.min + 9;
    } else {
      Sim.rebuildResidents();
      Sim.updateMoods();
    }
    CH.emit('state');
    return loaded;
  };

  Sim.reset = function () {
    try { localStorage.removeItem(D.LS_KEY); } catch (e) { }
    var s = newState();
    Sim.state = s;
    s.videos = seedVideos();
    s.insta = seedInsta();
    Sim.rebuildResidents();
    Sim.updateMoods();
    for (var i = 0; i < 5; i++) Sim.genOrganicPost(s.min - (5 + i * 9));
    var ctx = Sim.vctx();
    function seedNews(cat, title, body, t, urgent) {
      var n = { id: 'n' + nid(), t: t, day: 1, cat: cat, title: title, body: body, urgent: !!urgent, comments: genNewsComments(cat) };
      s.news.unshift(n);
    }
    seedNews('교통', '출근길 해안대로·청해대로 정체… 혼잡도 ' + Math.round(Sim.trafficCongestion()) + '%', '청해특별시 교통정보센터에 따르면 오전 출근 시간대 해안대로와 청해대로 곳곳에서 차량이 서행 중이다. 지하철 1호선과 시내버스는 정상 운행 중이다.', s.min - 25);
    seedNews('날씨', '오늘의 청해 날씨: 맑음 · ' + Sim.curTemp() + '°C', '청해특별시는 오늘 맑은 날씨를 보이겠다.', s.min - 55);
    seedNews('경제', '청해제철, 고로 가동률 90%대… 철강 수출 안정세', '청해제철 종합제철소의 고로 가동률이 90%대를 유지하고 있다.', s.min - 80);
    s.nextPostAt = s.min + 2.2; s.nextNewsAt = s.min + 9;
    CH.emit('reset'); CH.emit('state'); CH.emit('residents');
    Sim.save();
  };

  /* ---------- 날씨 롤링 ---------- */
  function checkWeather() {
    var s = Sim.state;
    if (s.min < s.weatherNextAt) return;
    s.weatherNextAt = Math.floor(s.min / 180) * 180 + 180;
    if (s.events.typhoon) return;
    var r = Math.random();
    s.weather.type = r < 0.56 ? '맑음' : r < 0.82 ? '흐림' : '비';
    CH.emit('weather');
  }

  /* ---------- 메인 틱 ---------- */
  Sim.tick = function (dtReal) {
    var s = Sim.state;
    if (!s) return;
    dtReal = Math.min(0.12, dtReal);
    var sp = s.speed;
    if (sp <= 0) return;
    var dm = dtReal * MIN_PER_SEC * sp;
    s.min += dm;
    var g = Sim.gameTime();
    if (g.day !== s.lastDay) {
      s.lastDay = g.day;
      Sim.addNews({ cat: '사회', title: '청해특별시 ' + g.day + '일차 아침… 오늘도 도시는 바쁘다', body: '새로운 하루가 시작됐다. 송포구 어시장과 해금구 청해항, 청해역에는 이른 아침부터 사람들의 발길이 이어지고 있다.' });
    }
    checkEvents();
    checkWeather();
    /* 러시아워 진입/종료 알림 글 */
    var rush = isRushHour(g.hour);
    if (rush && !s.rush) {
      s.rush = true; s.jamNotified = false;
      s.queue.push({ at: s.min + 0.4, arch: 'office', text: '출근길 해안대로 또 정체… 8시만 넘으면 차가 안 움직여요', cat: '교통' });
      s.queue.push({ at: s.min + 1.6, arch: pick(['factory', 'barista', 'student']), text: '출퇴근 시간 시내버스가 만원이라 문도 안 열림 ㅋㅋ', cat: '교통' });
      s.queue.push({ at: s.min + 2.8, arch: 'trucker', text: '해안대로 정체로 청해항 배차가 밀린다… 다들 지하철 타세요', cat: '교통' });
    } else if (!rush && s.rush) { s.rush = false; }
    var c = Sim.trafficCongestion();
    s.metrics.congestion = c;
    if (c >= 82 && !s.jamNotified) {
      s.jamNotified = true;
      s.queue.push({ at: s.min + 0.5, arch: 'taxi', text: '해안대로 완전 정체… 1km 가는 데 20분 걸린다 ㅠㅠ', cat: '교통' });
      s.queue.push({ at: s.min + 2.0, arch: 'office', text: '오늘 출근 지각 확정… 청해대로 진짜 막힌다', cat: '교통' });
    }
    updateResidents(dtReal, sp);
    driftMetrics(dm);
    processQueue();
    if (s.min >= s.nextPostAt) { Sim.genOrganicPost(); s.nextPostAt = s.min + nextPostGap(); }
    if (s.min >= s.nextNewsAt) { genPeriodicNews(); s.nextNewsAt = s.min + rnd(36, 72); }
    Sim.updateMoods();
    autoSaveT += dtReal;
    if (autoSaveT > 20) { autoSaveT = 0; Sim.save(); }
    metricsEmitT += dtReal;
    if (metricsEmitT > 0.35) { metricsEmitT = 0; CH.emit('metrics'); CH.emit('clock'); }
  };

  /* 지하철·기차 상태 정보 (인터넷 검색·지도 표시용) */
  Sim.transitStatus = function () {
    var s = Sim.state, c = Sim.trafficCongestion();
    var sub = s.events.subway_delay ? '신호 장애로 전 구간 연착 운행 중' : (s.policies.freeTransit ? '무료 운행 중 · 정상' : '정상 운행 중');
    var rail = s.events.steel_strike ? '청해제철 원료 화물열차 운행 중단 (파업)' : (s.policies ? '여객·화물 정상 운행' : '');
    return {
      subway: sub, rail: rail,
      subwayLine: D.SUBWAY.name + ' · ' + D.SUBWAY.stations.map(function (x) { return x.name; }).join(' ↔ '),
      railLine: '청해역 ↔ 해금역(청해항화물역) · KTX 청해호 / 해성그룹 화물열차 / 청해제철 원료 화물열차',
      congestion: c, level: Sim.congestionLevel(c)
    };
  };

})(window.CH);
