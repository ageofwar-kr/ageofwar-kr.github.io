/* 으업비트 v1.2 — 가상 선물 시장 시뮬레이션 엔진 (가격·캔들·호가·속보·시장 국면)
   v1.2: 코인별 변동성 성격 차별화 + 시장 국면(횡보/상승/하락/변동성 폭발/광기) +
         코인별 1,000개(총 5,000개) 고유 속보 뱅크(news.js) 연동 */
(function () {
  'use strict';
  var DK = window.DK = window.DK || {};

  var TICK_MS = 200;
  var TF_LIST = [1, 5, 15, 60];

  /* 코인 메타: vol(틱당 기본 변동), beta(시장 국면 민감도), momKeep(추세 지속),
     spikeProb/spikeMul(돌발 변동성 버스트), waveAmp/waveMs(밈 파동), burstProb/burstMs/burstPower(급등락 버스트),
     premiumBeta(김치프리미엄 연동), revert(평균 회귀), profile(성격 라벨) */
  var COIN_META = [
    /* v1.2 최종 기준: BTC 1종만 상대적으로 안정적인 기준 코인, 나머지 4종은 고변동 도파민 코인 */
    { sym: 'BTC',    name: '비트코인', base: 134500000, tick: 100, vol: 0.00055, drift: 0.000001, initChg: 1.8,  vol24: 4.2e12, color: '#f7931a', bookQty: 0.36,  qtyTick: 0.05,
      beta: 0.70, momKeep: 0.92,  spikeProb: 0.003, spikeMul: 2.0, waveAmp: 0,     waveMs: 10000, burstProb: 0.001, burstMs: 1400, burstPower: 0.0008,
      premiumBeta: 0,     revert: 0.0016, newsSens: 0.65, profile: '안정 기준형' },
    { sym: 'DOGE',   name: '도지코인', base: 3200,      tick: 1,   vol: 0.00160, drift: 0,        initChg: 4.6,  vol24: 3.1e11, color: '#c2a633', bookQty: 90000, qtyTick: 12000,
      beta: 1.30, momKeep: 0.955, spikeProb: 0.015, spikeMul: 2.8, waveAmp: 0.0011, waveMs: 7000, burstProb: 0.005, burstMs: 1600, burstPower: 0.0030,
      premiumBeta: 0,     revert: 0.0012, newsSens: 1.00, profile: '탄력 밈 파동형' },
    { sym: 'DRAKA',  name: '드카코인', base: 1250,      tick: 1,   vol: 0.00230, drift: 0,        initChg: 12.7, vol24: 8.7e10, color: '#f0b90b', bookQty: 60000, qtyTick: 9000,
      beta: 1.50, momKeep: 0.965, spikeProb: 0.020, spikeMul: 3.2, waveAmp: 0,     waveMs: 9000,  burstProb: 0.008, burstMs: 2000, burstPower: 0.0055,
      premiumBeta: 0,     revert: 0.0010, newsSens: 1.15, profile: '고변동 급등락형' },
    { sym: 'YAR',    name: '야르코인', base: 980,       tick: 1,   vol: 0.00330, drift: 0,        initChg: 27.4, vol24: 3.4e10, color: '#c084fc', bookQty: 480000, qtyTick: 60000,
      beta: 1.90, momKeep: 0.975, spikeProb: 0.025, spikeMul: 3.6, waveAmp: 0,     waveMs: 8000,  burstProb: 0.010, burstMs: 2400, burstPower: 0.0090,
      premiumBeta: 0,     revert: 0.0008, newsSens: 1.40, profile: '초고변동 롤러코스터형' },
    { sym: 'KIMCHI', name: '김치코인', base: 4200,      tick: 1,   vol: 0.00185, drift: 0,        initChg: 6.3,  vol24: 6.4e10, color: '#ef4444', bookQty: 18000, qtyTick: 2500,
      beta: 1.20, momKeep: 0.940, spikeProb: 0.012, spikeMul: 2.6, waveAmp: 0,     waveMs: 9000,  burstProb: 0.005, burstMs: 1800, burstPower: 0.0040,
      premiumBeta: 0.00028, revert: 0.0012, newsSens: 0.95, profile: '김치프리미엄 출렁형' }
  ];

  /* 시장 국면: 주기적으로 바뀌며 모든 코인의 추세·변동성에 영향 */
  var REGIMES = [
    { key: 'range',    name: '횡보장',       emoji: '😴', drift: 0,         volMul: 0.80, shockProb: 0,     shockAmp: 0,   durMin: 7000,  durMax: 12000 },
    { key: 'bull',     name: '상승 추세장',   emoji: '📈', drift: 0.00007,   volMul: 1.00, shockProb: 0,     shockAmp: 0,   durMin: 12000, durMax: 22000 },
    { key: 'bear',     name: '하락 추세장',   emoji: '📉', drift: -0.000085, volMul: 1.15, shockProb: 0,     shockAmp: 0,   durMin: 12000, durMax: 21000 },
    { key: 'volatile', name: '변동성 폭발장', emoji: '⚡', drift: 0,         volMul: 1.70, shockProb: 0.012, shockAmp: 1.5, durMin: 9000,  durMax: 15000 },
    { key: 'mania',    name: '광기 상승장',   emoji: '🚀', drift: 0.00016,   volMul: 1.50, shockProb: 0.010, shockAmp: 1.8, durMin: 10000, durMax: 17000 }
  ];
  var REGIME_WEIGHTS = { range: 0.06, bull: 0.28, bear: 0.26, volatile: 0.24, mania: 0.16 };

  function randn() {
    var u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function roundTick(p, tick) {
    return Math.max(tick, Math.round(p / tick) * tick);
  }
  function pickRegime(prevKey) {
    var total = 0, i, r;
    for (i = 0; i < REGIMES.length; i++) {
      r = REGIMES[i];
      if (r.key === prevKey) continue;
      total += REGIME_WEIGHTS[r.key] || 0;
    }
    var x = Math.random() * total;
    for (i = 0; i < REGIMES.length; i++) {
      r = REGIMES[i];
      if (r.key === prevKey) continue;
      x -= REGIME_WEIGHTS[r.key] || 0;
      if (x <= 0) return r;
    }
    return REGIMES[0];
  }

  var Market = {
    TICK_MS: TICK_MS,
    TF_LIST: TF_LIST,
    COIN_META: COIN_META,
    REGIMES: REGIMES,
    coins: {},
    order: COIN_META.map(function (c) { return c.sym; }),
    candles: {},
    tf: 5,
    news: [],
    nextNewsAt: 0,
    premium: 2.1,
    premiumAnchor: 2.4,
    onTick: null,
    onNews: null,
    onRegime: null,
    regime: null,
    regimeUntil: 0,
    regimeChanges: 0,
    NEWS_BANK: {},
    NEWS_ALL: [],
    NEWS_STATS: null,
    _lastNewsIdx: {},
    _kimchiKick: 0,
    _timer: null,
    _premAt: 0,

    init: function (savedPrices) {
      var now = Date.now();
      for (var i = 0; i < COIN_META.length; i++) {
        var m = COIN_META[i];
        var raw;
        if (savedPrices && typeof savedPrices[m.sym] === 'number' && isFinite(savedPrices[m.sym]) && savedPrices[m.sym] > 0) {
          raw = savedPrices[m.sym];
        } else {
          raw = m.base * (1 + (Math.random() - 0.5) * 0.012);
        }
        var price = roundTick(raw, m.tick);
        var open24 = price / (1 + m.initChg / 100);
        var hi = Math.max(price, open24) * (1 + Math.abs(m.initChg) / 100 * 0.35 + 0.004 + Math.random() * 0.006);
        var lo = Math.min(price, open24) * (1 - (Math.abs(m.initChg) / 100 * 0.35 + 0.004 + Math.random() * 0.006));
        var c = {
          sym: m.sym, name: m.name, base: m.base, tick: m.tick, vol: m.vol, drift: m.drift,
          vol24Base: m.vol24, color: m.color, bookQty: m.bookQty, qtyTick: m.qtyTick,
          raw: raw, price: price, open24: open24,
          high24: roundTick(hi, m.tick), low24: roundTick(lo, m.tick),
          vol24: m.vol24, mom: 0, dir: 0, bookBias: 0.52,
          /* v1.2 성격 파라미터 */
          beta: m.beta, momKeep: m.momKeep, spikeProb: m.spikeProb, spikeMul: m.spikeMul,
          waveAmp: m.waveAmp, waveMs: m.waveMs, wavePhase: Math.random() * Math.PI * 2,
          burstProb: m.burstProb, burstMs: m.burstMs, burstPower: m.burstPower,
          premiumBeta: m.premiumBeta, revert: m.revert, newsSens: m.newsSens, profile: m.profile,
          anchor: price, burstUntil: 0, burstDir: 1, surges: 0
        };
        this.coins[m.sym] = c;
      }
      this.candles = {};
      this.buildCandles(this.tf);
      this.news = [];
      this.premium = 2.1 + Math.random() * 1.5;
      this._kimchiKick = 0;
      this.nextNewsAt = now + 2600;
      this._premAt = 0;
      this._lastNewsIdx = {};
      this.regime = null;
      this.regimeUntil = 0;
      this.regimeChanges = 0;
      this._setRegime(now, true);
      /* v1.2 속보 뱅크: 코인별 1,000개 · 총 5,000개 고유 뉴스 */
      if (DK.NewsEngine) {
        var built = DK.NewsEngine.build();
        this.NEWS_BANK = built.bank;
        this.NEWS_ALL = built.all;
        this.NEWS_STATS = built.stats;
      }
    },

    _setRegime: function (now, initial) {
      var prevKey = this.regime ? this.regime.key : null;
      var r = pickRegime(initial ? null : prevKey);
      if (initial && r.key === 'mania') r = REGIMES[1]; /* 첫 국면은 광기장을 피한다 */
      this.regime = {
        key: r.key, name: r.name, emoji: r.emoji, drift: r.drift, volMul: r.volMul,
        shockProb: r.shockProb, shockAmp: r.shockAmp, startedAt: now
      };
      this.regimeUntil = now + r.durMin + Math.random() * (r.durMax - r.durMin);
      this.regimeChanges++;
      if (!initial && this.onRegime) this.onRegime(this.regime);
    },

    genHistory: function (coin, tf, n) {
      var now = Date.now();
      var tfMs = tf * 1000;
      var bucket = Math.floor(now / tfMs) * tfMs;
      var sigma = coin.vol * Math.sqrt(tf / (TICK_MS / 1000)) * 0.85;
      var sub = 4;
      var arr = [];
      var x = coin.price;
      for (var i = 0; i < n; i++) {
        var o = x, h = x, l = x, c = x;
        for (var k = 0; k < sub; k++) {
          c *= 1 + (randn() * sigma / Math.sqrt(sub));
          if (c > h) h = c;
          if (c < l) l = c;
        }
        arr.push({
          t: bucket - (n - 1 - i) * tfMs,
          o: o, h: h, l: l, c: c,
          v: coin.vol24 * 0.00045 * (0.35 + Math.random() * 1.5)
        });
        x = c;
      }
      var scale = coin.price / arr[arr.length - 1].c;
      for (var j = 0; j < arr.length; j++) {
        var b = arr[j];
        var oo = roundTick(b.o * scale, coin.tick);
        var cc = roundTick(b.c * scale, coin.tick);
        var hh = Math.max(roundTick(b.h * scale, coin.tick), oo, cc);
        var ll = Math.min(roundTick(b.l * scale, coin.tick), oo, cc);
        b.o = oo; b.c = cc; b.h = hh; b.l = ll;
      }
      var last = arr[arr.length - 1];
      last.c = coin.price;
      if (last.h < last.c) last.h = last.c;
      if (last.l > last.c) last.l = last.c;
      return arr;
    },

    buildOne: function (sym, tf) {
      this.candles[sym + '_' + tf] = this.genHistory(this.coins[sym], tf, 170);
    },

    buildCandles: function (tf) {
      for (var i = 0; i < this.order.length; i++) this.buildOne(this.order[i], tf);
    },

    setTf: function (tf) {
      this.tf = tf;
      for (var i = 0; i < this.order.length; i++) {
        if (!this.candles[this.order[i] + '_' + tf]) this.buildOne(this.order[i], tf);
      }
    },

    updateCandles: function (now) {
      var tf = this.tf;
      var tfMs = tf * 1000;
      var bucket = Math.floor(now / tfMs) * tfMs;
      for (var i = 0; i < this.order.length; i++) {
        var sym = this.order[i];
        var c = this.coins[sym];
        var arr = this.candles[sym + '_' + tf];
        if (!arr) continue;
        var last = arr[arr.length - 1];
        var tickVol = c.vol24Base * 0.000010 * (0.3 + Math.random());
        if (bucket > last.t) {
          arr.push({ t: bucket, o: last.c, h: Math.max(last.c, c.price), l: Math.min(last.c, c.price), c: c.price, v: tickVol });
          if (arr.length > 340) arr.shift();
        } else if (bucket === last.t) {
          last.c = c.price;
          if (c.price > last.h) last.h = c.price;
          if (c.price < last.l) last.l = c.price;
          last.v += tickVol;
        }
      }
    },

    tick: function () {
      var now = Date.now();
      /* 시장 국면 전환 */
      if (!this.regime || now >= this.regimeUntil) this._setRegime(now, !this.regime);
      var rg = this.regime;

      /* 김치프리미엄 (KIMCHI 수익률과 연동) */
      if (!this._premAt || now - this._premAt > 1200) {
        var prevPrem = this.premium;
        this._premAt = now;
        this.premiumAnchor = 2.4;
        this.premium += (this.premiumAnchor - this.premium) * 0.02 + randn() * 0.17;
        if (Math.random() < 0.05) this.premium += randn() * 0.9; /* 가끔 김프 급변 */
        this.premium = Math.min(9.5, Math.max(-2.5, this.premium));
        this._kimchiKick = (this.premium - prevPrem) * 0.012;
      }

      for (var i = 0; i < this.order.length; i++) {
        var c = this.coins[this.order[i]];
        /* 급등락 버스트 */
        if (c.burstUntil && now >= c.burstUntil) c.burstUntil = 0;
        if (!c.burstUntil && c.burstProb > 0 && Math.random() < c.burstProb) {
          c.burstUntil = now + c.burstMs * (0.6 + Math.random() * 0.9);
          c.burstDir = Math.random() < 0.5 ? 1 : -1;
          c.surges++;
        }
        var burst = c.burstUntil ? c.burstDir * c.burstPower : 0;
        var wave = c.waveAmp ? Math.sin(now / c.waveMs * Math.PI * 2 + c.wavePhase) * c.waveAmp : 0;
        var prem = c.premiumBeta ? ((this.premium - this.premiumAnchor) * c.premiumBeta + this._kimchiKick) : 0;
        /* 돌발 변동성 버스트 (해당 틱만 변동성 확대) */
        var volMul = rg.volMul * (Math.random() < c.spikeProb ? (1 + (c.spikeMul - 1) * Math.random()) : 1);
        /* 평균 회귀: 최근 흐름(anchor)에서 너무 벗어나려 하면 되돌림 */
        var dev = c.anchor > 0 ? (c.price / c.anchor - 1) : 0;
        var ch = c.drift + rg.drift * c.beta + burst + wave + prem + (c.mom || 0)
          - dev * c.revert + randn() * c.vol * volMul;
        c.mom *= c.momKeep;
        var prev = c.price;
        c.raw = Math.max(c.tick, c.raw * (1 + ch));
        c.price = roundTick(c.raw, c.tick);
        c.dir = c.price > prev ? 1 : (c.price < prev ? -1 : 0);
        if (c.price > c.high24) c.high24 = c.price;
        if (c.price < c.low24) c.low24 = c.price;
        c.vol24 += c.vol24Base * 0.000012 * (0.3 + Math.random());
        c.anchor += (c.price - c.anchor) * 0.0005;
      }

      /* 변동성 폭발장·광기장: 무작위 종목에 순간 충격 */
      if (rg.shockProb > 0 && Math.random() < rg.shockProb) {
        var sc = this.coins[this.order[Math.floor(Math.random() * this.order.length)]];
        if (sc) {
          var sdir = Math.random() < 0.5 ? 1 : -1;
          var sp = sdir * (0.006 + Math.random() * 0.02) * rg.shockAmp * sc.beta;
          sc.raw = Math.max(sc.tick, sc.raw * (1 + sp));
          sc.price = roundTick(sc.raw, sc.tick);
          sc.mom += sp * 0.35;
          sc.dir = sdir;
          sc.surges++;
          if (sc.price > sc.high24) sc.high24 = sc.price;
          if (sc.price < sc.low24) sc.low24 = sc.price;
        }
      }

      this._kimchiKick *= 0.8;

      if (now >= this.nextNewsAt) {
        this.fireNews(now);
        this.nextNewsAt = now + 4500 + Math.random() * 5000;
      }
      this.updateCandles(now);
      if (this.onTick) this.onTick();
    },

    fireNews: function (now, forceSym) {
      var syms = this.order;
      var sym = forceSym && this.coins[forceSym] ? forceSym : syms[Math.floor(Math.random() * syms.length)];
      var bank = this.NEWS_BANK[sym];
      if (!bank || !bank.length) return null;
      var idx = Math.floor(Math.random() * bank.length);
      if (bank.length > 1 && idx === this._lastNewsIdx[sym]) idx = (idx + 1) % bank.length;
      this._lastNewsIdx[sym] = idx;
      var ev = bank[idx];
      var dir = ev.dir;

      /* 속보 강도: 약 / 중 / 대형 (떡상·떡락 폭이 크게 다르다) */
      var level, mult;
      if (ev.big) { level = '대형'; mult = 1.7 + Math.random() * 0.9; }
      else if (Math.random() < 0.28) { level = '약'; mult = 0.55 + Math.random() * 0.35; }
      else { level = '중'; mult = 1.0 + Math.random() * 0.5; }
      var pct = ev.mag * mult * dir; /* 부호 포함 % */

      var spill = ev.cat === 'macro' ? 0.55 : 0.15;
      for (var i = 0; i < this.order.length; i++) {
        var s = this.order[i];
        var c = this.coins[s];
        var p = 0;
        if (s === sym) p = pct * (c.newsSens || 1);
        if (p > 15) p = 15; else if (p < -15) p = -15;
        else p = pct * spill * (0.7 + Math.random() * 0.5);
        c.raw = Math.max(c.tick, c.raw * (1 + p / 100));
        c.price = roundTick(c.raw, c.tick);
        if (c.price > c.high24) c.high24 = c.price;
        if (c.price < c.low24) c.low24 = c.price;
        c.mom += (p / 100) * 0.02;
        c.dir = p >= 0 ? 1 : -1;
      }
      var item = {
        id: now + Math.random(), kind: ev.kind, dir: dir, text: ev.text,
        target: sym, sym: sym, pct: Math.abs(pct), big: !!ev.big, level: level,
        cat: ev.cat, catName: ev.catName, catEmoji: ev.catEmoji, ts: now
      };
      this.news.unshift(item);
      if (this.news.length > 200) this.news.length = 200;
      if (this.onNews) this.onNews(item);
      return item;
    },

    book: function (sym) {
      var c = this.coins[sym];
      c.bookBias = Math.min(0.74, Math.max(0.26, c.bookBias + randn() * 0.035));
      var asks = [], bids = [];
      for (var i = 1; i <= 6; i++) {
        var askScale = (1 - (c.bookBias - 0.5) * 1.3);
        var bidScale = (1 + (c.bookBias - 0.5) * 1.3);
        var aq = c.bookQty * (0.22 + Math.random() * 1.45) * askScale * (1 + i * 0.08);
        var bq = c.bookQty * (0.22 + Math.random() * 1.45) * bidScale * (1 + i * 0.08);
        asks.push({ px: roundTick(c.price + c.tick * i, c.tick), q: Math.max(c.qtyTick * 0.05, aq) });
        bids.push({ px: roundTick(c.price - c.tick * i, c.tick), q: Math.max(c.qtyTick * 0.05, bq) });
      }
      return { asks: asks, bids: bids, bias: c.bookBias };
    },

    start: function () {
      if (this._timer) return;
      var self = this;
      this._timer = setInterval(function () {
        try { self.tick(); }
        catch (e) { if (window.__DK_ERRORS) window.__DK_ERRORS.push('tick: ' + (e && e.message)); }
      }, TICK_MS);
    }
  };

  DK.Market = Market;
  DK.randn = randn;
  DK.roundTick = roundTick;
})();
