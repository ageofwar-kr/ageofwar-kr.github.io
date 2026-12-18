/* 으업비트 v1.1 — 가상 선물 시장 시뮬레이션 엔진 (가격·캔들·호가·속보) */
(function () {
  'use strict';
  var DK = window.DK = window.DK || {};

  var TICK_MS = 200;
  var TF_LIST = [1, 5, 15, 60];

  var COIN_META = [
    { sym: 'BTC',    name: '비트코인', base: 134500000, tick: 100, vol: 0.00055, drift: 0.000002,  initChg: 1.8,  vol24: 4.2e12, color: '#f7931a', bookQty: 0.36,  qtyTick: 0.05 },
    { sym: 'DOGE',   name: '도지코인', base: 3200,      tick: 1,   vol: 0.0016,  drift: -0.000001, initChg: 4.6,  vol24: 3.1e11, color: '#c2a633', bookQty: 90000, qtyTick: 12000 },
    { sym: 'DRAKA',  name: '드카코인', base: 1250,      tick: 1,   vol: 0.0026,  drift: 0.000004,  initChg: 12.7, vol24: 8.7e10, color: '#f0b90b', bookQty: 60000, qtyTick: 9000 },
    { sym: 'YAR',    name: '야르코인', base: 980,      tick: 1,   vol: 0.0042,  drift: 0.000006,  initChg: 27.4, vol24: 3.4e10, color: '#c084fc', bookQty: 480000, qtyTick: 60000 },
    { sym: 'KIMCHI', name: '김치코인', base: 4200,      tick: 1,   vol: 0.0020,  drift: 0.000002,  initChg: 6.3,  vol24: 6.4e10, color: '#ef4444', bookQty: 18000, qtyTick: 2500 }
  ];

  /* 병맛 속보 풀 — 호재(+) / 악재(−). 실제 인물·정치·자극적 소재 없음. */
  var NEWS_POOL = [
    { kind: '호재', target: 'DRAKA',  mag: 2.6, text: '으업비트, DRAKA 생태계에 1조 원 투자설… 시장 "매수 우위"' },
    { kind: '호재', target: 'BTC',    mag: 1.3, text: '비트코인 현물 ETF 자금 순유입 사상 최대' },
    { kind: '호재', target: 'DOGE',   mag: 2.4, text: '일론 머스크, X에 강아지 사진 한 장 올림… 밈코인 시장 "들썩"' },
    { kind: '호재', target: 'YAR',    mag: 3.2, text: '야르코인, "야르~" 밈 영상 조회수 폭발… 신규 매수세 몰려' },
    { kind: '호재', target: 'KIMCHI', mag: 2.2, text: '김치코인, 해외 거래소 동시 상장설에 들썩' },
    { kind: '호재', target: 'all',    mag: 1.0, text: '美 연준 의장, "커피는 아이스" 발언… 위험자산 선호 확대' },
    { kind: '호재', target: 'BTC',    mag: 1.6, text: '고래 지갑, BTC 5,000개 장기 보유 선언' },
    { kind: '호재', target: 'DRAKA',  mag: 2.0, text: 'DRAKA 재단, 대형 거래소 상장 협상 마무리 단계설' },
    { kind: '호재', target: 'all',    mag: 1.3, text: '속보: 글로벌 기관들 "위험자산 비중 확대" 선언' },
    { kind: '악재', target: 'BTC',    mag: 1.4, text: '대형 고래, 보유 물량 전량 매도 포착… 차트 "출렁"' },
    { kind: '악재', target: 'all',    mag: 1.1, text: '거래소 API 점검 오류… 일부 주문 지연에 투심 위축' },
    { kind: '악재', target: 'all',    mag: 1.2, text: '美 규제 당국, 가상자산 과세 강화 검토 소식' },
    { kind: '악재', target: 'DRAKA',  mag: 2.5, text: 'DRAKA "의심 지갑" 대량 이동 포착… 투자심리 냉각' },
    { kind: '악재', target: 'DOGE',   mag: 2.2, text: '도지코인, "결제 재개 없다"는 소식에 실망 매물' },
    { kind: '악재', target: 'YAR',    mag: 3.0, text: '야르코인, 개발자 지갑 대량 이동설에 패닉 셀… 커뮤니티 술렁' },
    { kind: '악재', target: 'KIMCHI', mag: 2.3, text: '김치코인 유통량 절반 "수상한 지갑" 이동설' },
    { kind: '악재', target: 'BTC',    mag: 1.7, text: '마진콜 연쇄 발생… 롱 포지션 대거 청산' },
    { kind: '악재', target: 'all',    mag: 1.5, text: '속보: 대형 거래소 서버 점검… 순간 변동성 확대' }
  ];

  function randn() {
    var u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function roundTick(p, tick) {
    return Math.max(tick, Math.round(p / tick) * tick);
  }

  var Market = {
    TICK_MS: TICK_MS,
    TF_LIST: TF_LIST,
    COIN_META: COIN_META,
    coins: {},
    order: COIN_META.map(function (c) { return c.sym; }),
    candles: {},
    tf: 5,
    news: [],
    nextNewsAt: 0,
    premium: 2.1,
    onTick: null,
    onNews: null,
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
          vol24: m.vol24, mom: 0, dir: 0, bookBias: 0.52
        };
        this.coins[m.sym] = c;
      }
      this.candles = {};
      this.buildCandles(this.tf);
      this.news = [];
      this.premium = 2.1 + Math.random() * 1.5;
      this.nextNewsAt = now + 4200;
      this._premAt = 0;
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
      for (var i = 0; i < this.order.length; i++) {
        var c = this.coins[this.order[i]];
        var ch = c.drift + randn() * c.vol + (c.mom || 0);
        c.mom *= 0.95;
        var prev = c.price;
        c.raw = Math.max(c.tick, c.raw * (1 + ch));
        c.price = roundTick(c.raw, c.tick);
        c.dir = c.price > prev ? 1 : (c.price < prev ? -1 : 0);
        if (c.price > c.high24) c.high24 = c.price;
        if (c.price < c.low24) c.low24 = c.price;
        c.vol24 += c.vol24Base * 0.000012 * (0.3 + Math.random());
      }
      if (now >= this.nextNewsAt) {
        this.fireNews(now);
        this.nextNewsAt = now + 7500 + Math.random() * 8500;
      }
      if (!this._premAt || now - this._premAt > 1200) {
        this._premAt = now;
        this.premium += (2.4 - this.premium) * 0.02 + randn() * 0.16;
        this.premium = Math.min(8.5, Math.max(-1.5, this.premium));
      }
      this.updateCandles(now);
      if (this.onTick) this.onTick();
    },

    fireNews: function (now) {
      var ev = NEWS_POOL[Math.floor(Math.random() * NEWS_POOL.length)];
      var dir = ev.kind === '호재' ? 1 : -1;
      var big = Math.random() < 0.22;
      var pct = ev.mag * (0.85 + Math.random() * 0.3) * (big ? 1.65 : 1) * dir; /* 부호 포함 % */
      for (var i = 0; i < this.order.length; i++) {
        var sym = this.order[i];
        var c = this.coins[sym];
        var p = 0;
        if (ev.target === 'all') p = pct * (0.7 + Math.random() * 0.5);
        else if (ev.target === sym) p = pct;
        else p = pct * 0.15;
        c.raw = Math.max(c.tick, c.raw * (1 + p / 100));
        c.price = roundTick(c.raw, c.tick);
        if (c.price > c.high24) c.high24 = c.price;
        if (c.price < c.low24) c.low24 = c.price;
        c.mom += (p / 100) * 0.015;
        c.dir = p >= 0 ? 1 : -1;
      }
      var item = {
        id: now + Math.random(), kind: ev.kind, dir: dir, text: ev.text,
        target: ev.target, pct: Math.abs(pct), big: big, ts: now
      };
      this.news.unshift(item);
      if (this.news.length > 14) this.news.length = 14;
      if (this.onNews) this.onNews(item);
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
