/* 으업비트 v1.2 — UEOPBIT EXCHANGE : 트레이딩 로직 + UI (속보 뉴스창·주문/호가창 탭·시장 국면 표시) */
(function () {
  'use strict';
  var DK = window.DK;
  var Market = DK.Market, Sound = DK.Sound, KChart = DK.KChart, roundTick = DK.roundTick;

  /* ===================== 상수 ===================== */
  var START_BALANCE = 10000000;
  var FEE_RATE = 0.0005;   /* 시장가 수수료 0.05% */
  var MMR = 0.005;         /* 유지증거금률 0.5% */
  var MIN_MARGIN = 1000;
  var SAVE_KEY = 'ueopbit_v1';
  var RESCUE_THRESHOLD = 50000;

  var ITEMS = [
    { id: 'socks',     grade: 1, emoji: '🧦', name: '양말 한 짝 (왼발)',  price: 1000 },
    { id: 'ramen',     grade: 1, emoji: '🍜', name: '컵라면 (후끈)',     price: 1500 },
    { id: 'coffee',    grade: 1, emoji: '☕', name: '아이스 아메리카노', price: 3000 },
    { id: 'lunch',     grade: 1, emoji: '🍱', name: '편의점 도시락',     price: 5000 },
    { id: 'chicken',   grade: 2, emoji: '🍗', name: '치킨 한 마리',      price: 25000 },
    { id: 'pork',      grade: 2, emoji: '🥓', name: '삼겹살 10근',       price: 120000 },
    { id: 'airpods',   grade: 2, emoji: '🎧', name: '에어팟',            price: 350000 },
    { id: 'ring',      grade: 2, emoji: '💍', name: '금반지 한 돈',      price: 600000 },
    { id: 'sneaker',   grade: 3, emoji: '👟', name: '명품 운동화',       price: 1200000 },
    { id: 'phone',     grade: 3, emoji: '📱', name: '최신 스마트폰',     price: 1800000 },
    { id: 'bag',       grade: 3, emoji: '👜', name: '명품 가방',         price: 4500000 },
    { id: 'bike',      grade: 3, emoji: '🏍️', name: '오토바이',          price: 8000000 },
    { id: 'kei',       grade: 4, emoji: '🚗', name: '경차',              price: 15000000 },
    { id: 'sedan',     grade: 4, emoji: '🚘', name: '세단',              price: 52000000 },
    { id: 'suv',       grade: 4, emoji: '🚙', name: 'SUV',               price: 89000000 },
    { id: 'sports',    grade: 4, emoji: '🏎️', name: '스포츠카',          price: 220000000 },
    { id: 'lambo',     grade: 5, emoji: '🐂', name: '람보르기니',        price: 550000000 },
    { id: 'ktx',       grade: 5, emoji: '🚄', name: 'KTX 한 편성',       price: 1200000000 },
    { id: 'penthouse', grade: 5, emoji: '🏙️', name: '한강뷰 펜트하우스', price: 3000000000 },
    { id: 'jet',       grade: 5, emoji: '✈️', name: '개인 제트기',       price: 5000000000 }
  ];
  var GRADES = {
    1: { name: '1등급', sub: '소확행 플렉스' },
    2: { name: '2등급', sub: '제법 써 본 플렉스' },
    3: { name: '3등급', sub: '남들 눈에 띄는 플렉스' },
    4: { name: '4등급', sub: '인생 역전 플렉스' },
    5: { name: '5등급', sub: '전설의 플렉스' }
  };
  var GRADE_COLORS = { 1: '#9aa5b1', 2: '#2fd99a', 3: '#5aa2ff', 4: '#c084fc', 5: '#ffd54a' };

  var GLOSSARY = [
    { term: '시드', eng: 'SEED', desc: '거래에 쓸 수 있는 내 원금이에요. 이 게임은 가상 시드 1,000만 원으로 시작합니다. 시드를 거의 다 잃어도 "폐지 줍기·편의점 알바"로 다시 벌어 재기할 수 있어요.', ex: '시드 1,000만 원 중 10%(100만 원)를 증거금으로 쓰면, 나머지 900만 원은 그대로 남아 있어요.' },
    { term: '롱 (Long)', eng: 'LONG', desc: '가격이 오를 것 같을 때 거는 베팅이에요. 가격이 오르면 수익, 내리면 손실이 됩니다.', ex: '1,000만 원어치 롱을 잡고 가격이 1% 오르면 +10만 원, 1% 내리면 −10만 원.' },
    { term: '숏 (Short)', eng: 'SHORT', desc: '가격이 내릴 것 같을 때 거는 베팅이에요. 가격이 내리면 수익, 오르면 손실이 됩니다. 코인 선물은 내려도 돈을 벌 수 있어요.', ex: '1,000만 원어치 숏을 잡고 가격이 1% 내리면 +10만 원, 1% 오르면 −10만 원.' },
    { term: '레버리지 (배율)', eng: 'LEVERAGE', desc: '내 증거금에 빌린 돈을 얹어 거래 규모를 키우는 배율이에요. 10배면 내 돈 100만 원으로 1,000만 원어치를 거래합니다. 수익도 손실도 배로 커져요.', ex: '시드 100만 원 · 10배 → 포지션 1,000만 원. 가격이 5% 오르면 +50만 원(+50%), 5% 내리면 −50만 원(−50%).' },
    { term: '증거금 (마진)', eng: 'MARGIN', desc: '포지션을 열 때 담보로 묶이는 내 돈이에요. 이 금액만큼은 다른 주문에 쓸 수 없게 잠깁니다. 포지션을 닫으면 손익과 함께 돌아와요.', ex: '10배 레버리지로 1,000만 원어치 거래 → 묶이는 증거금은 100만 원.' },
    { term: '강제 청산', eng: 'LIQUIDATION', desc: '가격이 내 예상과 반대로 움직여 증거금을 거의 다 잃으면 거래소가 자동으로 포지션을 강제 종료하는 것이에요. 이때 묶인 증거금은 전부 사라집니다. 내가 직접 버튼을 눌러 닫는 것은 "청산"이 아니라 "매도"예요 — 강제 청산은 원금이 0원이 될 때만 일어납니다.', ex: '100배 롱이면 가격이 0.5%만 내려도 강제 청산! 25배는 약 3.5%, 10배는 약 9.5% 하락에서 강제 청산됩니다.' },
    { term: '포지션 매도 (익절/손절)', eng: 'CLOSE / SELL', desc: '보유 포지션을 내가 직접 닫아 수익이나 손실을 확정하는 것이에요. 포지션 카드의 "절반 매도"·"전량 매도" 버튼으로 실행하며, 익절(TP)·손절(SL) 자동 주문도 같은 매도예요. 강제 청산과 달리 남은 증거금과 손익이 잔고로 돌아옵니다.', ex: '롱 보유 중 "전량 매도"를 누르면 현재가로 닫히며 실현손익이 확정되고, 증거금이 잔고로 돌아옵니다.' },
    { term: '익절 (TP)', eng: 'TAKE PROFIT', desc: '목표한 가격에 닿으면 자동으로 이익을 확정하고 포지션을 닫는 주문이에요. 욕심내다 수익이 사라지는 걸 막아 줍니다.', ex: '134,500,000원에 롱 진입 → 익절가를 138,000,000원으로 걸어 두면, 닿는 순간 자동으로 닫히며 수익 확정.' },
    { term: '손절 (SL)', eng: 'STOP LOSS', desc: '더 큰 손실을 막으려고 정한 가격에 닿으면 자동으로 포지션을 닫는 주문이에요. 청산가보다 먼저 걸어 두는 게 안전합니다.', ex: '롱 진입 134,500,000원 → 손절가 132,000,000원. 가격이 닿으면 그 가격에서 손실을 잘라 냅니다.' },
    { term: '물타기', eng: 'AVERAGING DOWN', desc: '포지션이 손실 중일 때 같은 방향으로 더 사서 평균 진입가를 낮추는 것이에요. 평균 단가가 내려가 본전 회복은 쉬워지지만, 손실도 빨리 커집니다.', ex: '100원에 1개 롱 → 80원에 1개 더 사면 평균 진입가 90원 (수량 2개).' },
    { term: '불타기', eng: 'PYRAMIDING', desc: '수익 중인 포지션에 같은 방향으로 더 얹어 이익을 키우는 것이에요. 추세가 이어지면 크게 벌지만, 평균 단가가 불리해져 되돌림에 약해집니다.', ex: '100원에 1개 롱 → 120원에 1개 더 사면 평균 진입가 110원 (수량 2개).' },
    { term: 'ROE% (수익률)', eng: 'RETURN ON EQUITY', desc: '내가 묶은 증거금 대비 얼마나 벌었는지 나타내는 비율이에요. 총자산이 아니라 이 포지션에 넣은 증거금 기준입니다.', ex: '증거금 100만 원으로 50만 원 수익 → PnL +50만 원, ROE +50%.' },
    { term: '김치프리미엄 (김프)', eng: 'KIMCHI PREMIUM', desc: '한국 거래소의 코인 가격이 해외 거래소보다 비싼 비율이에요. 국내 수요가 뜨거우면 올라갑니다. 화면 종목 정보에서 실시간으로 확인할 수 있어요.', ex: '해외 거래소 100원 · 국내 거래소 105원 → 김프 +5%.' },
    { term: '반전', eng: 'REVERSE', desc: '보유 중인 포지션을 한 번에 매도해 닫고, 같은 금액으로 반대 방향 포지션을 바로 잡는 버튼이에요. 잘못 누르면 손실이 확정될 수 있으니 주의하세요!', ex: '롱 25배 보유 중 반전 → 롱을 매도하고 현재가로 숏 25배 재진입.' },
    { term: '시장가 주문', eng: 'MARKET ORDER', desc: '가격을 따로 지정하지 않고 현재 시장 가격으로 즉시 체결되는 주문이에요. 이 게임의 롱·숏 버튼은 모두 원터치 시장가 주문입니다.', ex: '롱 버튼을 누르는 순간 현재가로 즉시 체결되고 0.05% 수수료가 붙습니다.' },
    { term: '펀딩비', eng: 'FUNDING', desc: '선물 거래에서 일정 시간마다 롱과 숏이 서로 주고받는 비용이에요. 이 게임은 재미를 위해 펀딩비 없이 간단하게 동작합니다.', ex: '실제 거래소는 보통 8시간마다 정산하지만, 이 게임에서는 빠져 있어요.' }
  ];

  var LIQ_QUOTES = [
    '0.5초 만의 이별이었습니다.',
    '레버리지는 키운 만큼 폭풍도 커집니다.',
    '다음엔 손절(SL) 꼭 걸어요…',
    '차트는 솟았는데 내 계좌만 곤두박질쳤다.',
    '100배는 꿈도 100배로 사라집니다.',
    '괜찮아요, 폐지 줍고 알바하면 다시 시드가 생깁니다.',
    '이건 가상의 게임이니까… 실제로는 100배 같은 건 절대 하지 마세요!'
  ];

  var RESCUE_JOBS = {
    trash: { reward: 300000, dur: 3000, label: '폐지 줍기', emoji: '🥤', sub: '3초 · +₩300,000' },
    alba: { reward: 1000000, dur: 5000, label: '편의점 알바', emoji: '🏪', sub: '5초 · +₩1,000,000' }
  };

  /* ===================== 상태 ===================== */
  function defaultStats() {
    return { trades: 0, wins: 0, losses: 0, liquidations: 0, maxEquity: START_BALANCE, bestTrade: 0, realized: 0, rescued: 0 };
  }
  function defaultState() {
    return {
      v: 1, nick: '', balance: START_BALANCE, positions: {}, collection: [],
      settings: { colorMode: 'global' },
      stats: defaultStats(), prices: {}, migrated: [], news: []
    };
  }
  function loadState() {
    var base = defaultState();
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { saved = null; }
    if (!saved || saved.v !== 1) return base;
    base.nick = typeof saved.nick === 'string' ? saved.nick.slice(0, 12) : '';
    base.balance = (typeof saved.balance === 'number' && isFinite(saved.balance) && saved.balance >= 0) ? saved.balance : START_BALANCE;
    if (Array.isArray(saved.collection)) {
      base.collection = saved.collection.filter(function (id) { return ITEMS.some(function (it) { return it.id === id; }); });
    }
    if (saved.settings) {
      base.settings.colorMode = saved.settings.colorMode === 'kr' ? 'kr' : 'global';
    }
    if (saved.stats) {
      for (var k in base.stats) if (typeof saved.stats[k] === 'number' && isFinite(saved.stats[k])) base.stats[k] = saved.stats[k];
    }
    if (saved.prices && typeof saved.prices === 'object') base.prices = saved.prices;
    /* v1.2: 속보 히스토리 복원 (최신 100건) */
    if (Array.isArray(saved.news)) {
      for (var ni = 0; ni < saved.news.length && base.news.length < 100; ni++) {
        var nn = saved.news[ni];
        if (!nn || typeof nn.text !== 'string' || typeof nn.ts !== 'number' || !isFinite(nn.ts)) continue;
        if (Market.order.indexOf(nn.target) === -1) continue;
        if (nn.kind !== '호재' && nn.kind !== '악재') continue;
        base.news.push({
          ts: nn.ts, target: nn.target, kind: nn.kind, dir: nn.dir === -1 ? -1 : 1,
          pct: (typeof nn.pct === 'number' && isFinite(nn.pct)) ? nn.pct : 0,
          big: !!nn.big, level: typeof nn.level === 'string' ? nn.level : (nn.big ? '대형' : '중'),
          cat: typeof nn.cat === 'string' ? nn.cat : '', catName: typeof nn.catName === 'string' ? nn.catName : '',
          text: nn.text.slice(0, 200)
        });
      }
    }
    if (saved.positions && typeof saved.positions === 'object') {
      for (var sym in saved.positions) {
        var p = saved.positions[sym];
        if (!p || (p.side !== 'long' && p.side !== 'short')) continue;
        if (!(p.qty > 0) || !(p.margin > 0) || !(p.entry > 0)) continue;
        /* v1.1: 상장폐지된 종목(예: KTX코인 → 야르코인 교체)의 남은 포지션은
           진입가로 정리하고 증거금을 그대로 돌려준다 — 예전 저장 데이터에서도 에러 없이 안전하게 복구 */
        if (Market.order.indexOf(sym) === -1) {
          base.balance += p.margin;
          base.migrated.push(sym);
          continue;
        }
        base.positions[sym] = {
          side: p.side, qty: p.qty, entry: p.entry, margin: p.margin,
          tp: (typeof p.tp === 'number' && p.tp > 0) ? p.tp : null,
          sl: (typeof p.sl === 'number' && p.sl > 0) ? p.sl : null,
          openedAt: p.openedAt || Date.now()
        };
      }
    }
    return base;
  }

  var state = loadState();
  var ui = { active: 'BTC', tf: 5, lev: 10, pct: 25, tab: 'order' };
  var chart = null;
  var msLast = {};
  var lastSymPrice = null, symFlashTimer = null, breakTimer = null, liqTimer = null;
  var rescueBusy = false, rescueSnoozeUntil = 0;
  var posRenderKey = '';
  var bookAt = 0;
  var tickN = 0;
  var chipEls = {};
  var tpslSym = null;
  var newsUnseen = 0;
  var newsFilter = { coin: 'all', kind: 'all' };
  var lastRegimeKey = '';

  /* ===================== 유틸 ===================== */
  function $(id) { return document.getElementById(id); }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function fmtPrice(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function fmtMoney(n) {
    if (!isFinite(n)) return '₩0';
    var a = Math.abs(n), s = n < 0 ? '-' : '';
    if (a >= 1e12) return s + '₩' + (a / 1e12).toFixed(2) + '조';
    return s + '₩' + Math.round(a).toLocaleString('ko-KR');
  }
  function fmtSigned(n) { return (n > 0 ? '+' : '') + fmtMoney(n); }
  function fmtPct(n) { return (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function fmtQty(q) {
    if (!isFinite(q) || q <= 0) return '0';
    var d = q >= 1000 ? 2 : q >= 1 ? 4 : 6;
    return q.toLocaleString('ko-KR', { maximumFractionDigits: d });
  }
  function fmtQtyBook(q, sym) {
    if (sym === 'BTC') return q.toFixed(3);
    return Math.round(q).toLocaleString('ko-KR');
  }
  function fmtVol(n) {
    if (n >= 1e12) return (n / 1e12).toFixed(2) + '조';
    if (n >= 1e8) return Math.round(n / 1e8).toLocaleString('ko-KR') + '억';
    return Math.round(n).toLocaleString('ko-KR') + '원';
  }

  /* ===================== 수학 / 트레이딩 ===================== */
  function calcLiq(side, entry, margin, qty) {
    if (!qty || qty <= 0) return 0;
    if (side === 'long') {
      var l = (entry * qty - margin) / (qty * (1 - MMR));
      return l > 0 ? l : 0;
    }
    return (entry * qty + margin) / (qty * (1 + MMR));
  }
  function upnl(pos, price) {
    return pos.side === 'long' ? (price - pos.entry) * pos.qty : (pos.entry - price) * pos.qty;
  }
  function effLev(pos) { return pos.margin > 0 ? (pos.entry * pos.qty) / pos.margin : 0; }

  function equity() {
    var eq = state.balance;
    for (var sym in state.positions) {
      var pos = state.positions[sym];
      var c = Market.coins[sym];
      if (!c) continue;
      eq += pos.margin + upnl(pos, c.price);
    }
    return eq;
  }

  function orderCalc() {
    var coin = Market.coins[ui.active];
    var p = coin.price;
    var lev = ui.lev, pct = ui.pct;
    var bal = Math.max(0, state.balance);
    var budget = bal * pct / 100;
    var margin = Math.floor(budget / (1 + lev * FEE_RATE) / 10) * 10;
    if (!isFinite(margin) || margin < 0) margin = 0;
    var notional = margin * lev;
    var qty = p > 0 ? notional / p : 0;
    return { margin: margin, notional: notional, qty: qty, fee: notional * FEE_RATE, lev: lev, pct: pct, price: p };
  }

  function closePosition(sym, fraction, reason) {
    var pos = state.positions[sym];
    if (!pos) return null;
    var coin = Market.coins[sym];
    var p = coin.price;
    fraction = Math.max(0.0001, Math.min(1, fraction));
    var q = pos.qty * fraction;
    var pnl = pos.side === 'long' ? (p - pos.entry) * q : (pos.entry - p) * q;
    var relMargin = pos.margin * fraction;
    var proceeds, fee = 0;
    if (reason === 'liq') {
      proceeds = 0;
    } else {
      fee = p * q * FEE_RATE;
      proceeds = relMargin + pnl - fee;
      if (proceeds < 0) proceeds = 0;
    }
    state.balance += proceeds;
    var net = proceeds - relMargin;
    state.stats.realized += net;
    if (net > state.stats.bestTrade) state.stats.bestTrade = net;
    if (reason === 'liq') { state.stats.liquidations++; state.stats.losses++; }
    else if (net >= 0) state.stats.wins++;
    else state.stats.losses++;
    var fully = fraction >= 0.999 || (pos.qty - q) * p < 1;
    if (fully) delete state.positions[sym];
    else { pos.qty -= q; pos.margin -= relMargin; }
    return { pnl: pnl, fee: fee, proceeds: proceeds, net: net, relMargin: relMargin, qty: q, fully: fully, price: p, side: pos.side, entry: pos.entry };
  }

  function executeOrder(side) {
    Sound.init();
    var sym = ui.active, coin = Market.coins[sym], p = coin.price;
    var calc = orderCalc();
    var margin = calc.margin, lev = ui.lev;
    var sideName = side === 'long' ? '롱' : '숏';
    if (margin < MIN_MARGIN || calc.qty <= 0) {
      toast('주문 가능 금액이 부족해요 · 시드 비중이나 레버리지를 조절해 보세요', 'warn');
      Sound.error();
      return;
    }
    var fee = margin * lev * FEE_RATE;
    var cost = margin + fee;
    if (cost > state.balance + 0.5) {
      toast('주문 가능 금액이 부족해요', 'warn');
      Sound.error();
      return;
    }
    var pos = state.positions[sym];

    if (pos && pos.side === side) {
      /* 같은 방향 추가 진입 = 물타기 / 불타기 */
      var oldEntry = pos.entry;
      var addQty = (margin * lev) / p;
      var newQty = pos.qty + addQty;
      pos.entry = (pos.entry * pos.qty + p * addQty) / newQty;
      pos.qty = newQty;
      pos.margin += margin;
      state.balance -= cost;
      state.stats.trades++;
      msLast[sym] = 0;
      var averaging = side === 'long' ? p < oldEntry : p > oldEntry;
      var label = averaging ? '물타기' : '불타기';
      toast('🔄 ' + sideName + ' ' + label + ' 체결! 평균가 ' + fmtPrice(oldEntry) + ' → ' + fmtPrice(pos.entry), side, 2400);
      Sound.open(side);
    } else {
      var prefix = '';
      if (pos) {
        /* 반대 방향: 기존 포지션을 매도하고 전환 */
        var res = closePosition(sym, 1, 'flip');
        if (res) prefix = '기존 ' + (pos.side === 'long' ? '롱' : '숏') + ' 매도 (' + fmtSigned(res.net) + ') → ';
      }
      var fee2 = margin * lev * FEE_RATE;
      if (margin + fee2 > state.balance + 0.5) {
        toast('잔고가 부족해 반대 포지션으로 전환하지 못했어요', 'warn');
        Sound.error();
        afterTradeChange();
        return;
      }
      var qty = (margin * lev) / p;
      state.positions[sym] = { side: side, qty: qty, entry: p, margin: margin, tp: null, sl: null, openedAt: Date.now() };
      state.balance -= margin + fee2;
      state.stats.trades++;
      msLast[sym] = 0;
      var liq = calcLiq(side, p, margin, qty);
      toast(prefix + (side === 'long' ? '🟢 롱' : '🔴 숏') + ' ' + lev + 'x 진입! · 증거금 ' + fmtMoney(margin) + ' · 청산가 ' + fmtPrice(liq), side, 2400);
      Sound.open(side);
    }
    afterTradeChange();
  }

  function triggerClose(sym, reason) {
    var pos = state.positions[sym];
    if (!pos) return;
    var res = closePosition(sym, 1, reason);
    if (!res) return;
    msLast[sym] = 0;
    if (reason === 'tp') {
      Sound.fanfare();
      toast('🎯 익절 매도 성공! ' + sym + ' ' + fmtSigned(res.net), 'profit', 3400);
    } else {
      Sound.close();
      Sound.error();
      toast('🛑 손절 매도 실행 · ' + sym + ' ' + fmtSigned(res.net), 'loss', 2800);
    }
    afterTradeChange();
  }

  function liquidate(sym) {
    var pos = state.positions[sym];
    if (!pos) return;
    var coin = Market.coins[sym];
    var p = coin.price;
    var lost = pos.margin;
    closePosition(sym, 1, 'liq');
    msLast[sym] = 0;
    Sound.liquidate();
    var app = $('app');
    app.classList.remove('shake');
    void app.offsetWidth;
    app.classList.add('shake');
    setTimeout(function () { app.classList.remove('shake'); }, 620);
    showLiqOverlay(sym, pos, p, lost);
    afterTradeChange();
  }

  function checkPositions() {
    var syms = Object.keys(state.positions);
    for (var i = 0; i < syms.length; i++) {
      var sym = syms[i];
      var pos = state.positions[sym];
      if (!pos) continue;
      var c = Market.coins[sym];
      if (!c) continue;
      var p = c.price;
      var liq = calcLiq(pos.side, pos.entry, pos.margin, pos.qty);
      if (pos.side === 'long') {
        if (pos.sl && p <= pos.sl) { triggerClose(sym, 'sl'); continue; }
        if (pos.tp && p >= pos.tp) { triggerClose(sym, 'tp'); continue; }
        if (liq > 0 && p <= liq) { liquidate(sym); continue; }
      } else {
        if (pos.sl && p >= pos.sl) { triggerClose(sym, 'sl'); continue; }
        if (pos.tp && p <= pos.tp) { triggerClose(sym, 'tp'); continue; }
        if (p >= liq) { liquidate(sym); continue; }
      }
    }
  }

  function manualClose(sym, frac, silent) {
    var pos = state.positions[sym];
    if (!pos) return null;
    var res = closePosition(sym, frac, 'manual');
    if (!res) return null;
    msLast[sym] = 0;
    if (!silent) {
      Sound.close();
      var tag = frac >= 1 ? '전량 매도 완료' : '50% 매도 완료';
      toast(tag + ' · 실현손익 ' + fmtSigned(res.net) + ' · ' + sym, res.net >= 0 ? 'profit' : 'loss', 2600);
    }
    return res;
  }

  function reversePosition() {
    var sym = ui.active;
    var pos = state.positions[sym];
    if (!pos) return;
    Sound.init();
    var newSide = pos.side === 'long' ? 'short' : 'long';
    var coin = Market.coins[sym], p = coin.price;
    var oldSide = pos.side;
    var res = closePosition(sym, 1, 'flip');
    if (!res) return;
    var margin = Math.max(MIN_MARGIN, Math.floor(res.relMargin / 10) * 10);
    var lev = ui.lev;
    var fee = margin * lev * FEE_RATE;
    if (margin + fee > state.balance + 0.5) {
      toast('잔고가 부족해 반전하지 못했어요', 'warn');
      Sound.error();
      afterTradeChange();
      return;
    }
    state.positions[sym] = { side: newSide, qty: (margin * lev) / p, entry: p, margin: margin, tp: null, sl: null, openedAt: Date.now() };
    state.balance -= margin + fee;
    state.stats.trades++;
    msLast[sym] = 0;
    toast('🔁 반전! ' + (oldSide === 'long' ? '롱' : '숏') + ' 매도 (' + fmtSigned(res.net) + ') → ' + (newSide === 'long' ? '롱' : '숏') + ' ' + lev + 'x 재진입', newSide, 2800);
    Sound.open(newSide);
    afterTradeChange();
  }

  function milestoneCheck() {
    var sym = ui.active;
    var pos = state.positions[sym];
    if (!pos) { msLast[sym] = 0; return; }
    var roe = upnl(pos, Market.coins[sym].price) / pos.margin * 100;
    var MS = [25, 50, 100, 200, 500, 1000, 2000];
    var hit = 0;
    for (var i = 0; i < MS.length; i++) if (roe >= MS[i]) hit = MS[i];
    if (hit > (msLast[sym] || 0)) {
      msLast[sym] = hit;
      Sound.profit();
      if (hit >= 100) toast('🔥 ROE +' + hit + '% 돌파! 수익이 폭발하고 있어요', 'profit', 1500);
    }
  }

  /* ===================== 저장 ===================== */
  function save() {
    try {
      var positions = {};
      for (var sym in state.positions) {
        var p = state.positions[sym];
        positions[sym] = { side: p.side, qty: p.qty, entry: p.entry, margin: p.margin, tp: p.tp, sl: p.sl, openedAt: p.openedAt };
      }
      var prices = {};
      for (var i = 0; i < Market.order.length; i++) {
        var s = Market.order[i];
        prices[s] = Market.coins[s].raw;
      }
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        v: 1, nick: state.nick, balance: state.balance, positions: positions,
        collection: state.collection, settings: state.settings, stats: state.stats,
        prices: prices, news: state.news.slice(0, 100), savedAt: Date.now()
      }));
    } catch (e) {}
  }

  /* ===================== 토스트 / 배너 ===================== */
  function toast(msg, kind, ms) {
    var box = $('toasts');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.textContent = msg;
    box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    var life = ms || 2200;
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, life);
  }

  var tickerHeadlines = [
    { kind: '호재', text: '으업비트 v1.2 정식 오픈! 가상 시드 1,000만 원이 지급되었습니다' },
    { kind: '호재', text: '실시간 속보에 주목하세요 — 호재·악재가 터지면 차트가 널뛰어요' },
    { kind: '호재', text: '처음이라면 ⚙️ 설정 → 📖 도움말(용어 사전)부터 확인해 보세요' }
  ];
  function renderTicker() {
    var track = $('tickerTrack');
    if (!track) return;
    var html = tickerHeadlines.map(function (h) {
      return '<span class="tk-item ' + (h.kind === '호재' ? 'tk-up' : 'tk-down') + '"><i>●</i>' + escapeHtml(h.text) + '</span>';
    }).join('');
    track.innerHTML = html + html;
    var len = tickerHeadlines.reduce(function (a, h) { return a + h.text.length; }, 0);
    track.style.animation = 'none';
    void track.offsetWidth;
    track.style.animation = 'tkScroll ' + Math.max(16, len * 0.16) + 's linear infinite';
  }

  function showBreakBanner(item) {
    var banner = $('breakBanner');
    var arrow = item.dir > 0 ? '▲' : '▼';
    var targetTxt = item.target === 'all' ? '전 종목' : item.target;
    banner.textContent = '🚨 속보 · ' + item.kind + ' · ' + targetTxt + ' ' + arrow + item.pct.toFixed(2) + '%' + (item.big ? ' 🔥' : '');
    banner.classList.toggle('bad', item.dir < 0);
    banner.classList.add('show');
    clearTimeout(breakTimer);
    breakTimer = setTimeout(function () { banner.classList.remove('show'); }, 2800);
    var card = $('chartCard');
    card.classList.remove('flash-up', 'flash-down');
    void card.offsetWidth;
    card.classList.add(item.dir > 0 ? 'flash-up' : 'flash-down');
  }

  function onNews(item) {
    tickerHeadlines.unshift({ kind: item.kind, text: item.text });
    if (tickerHeadlines.length > 8) tickerHeadlines.length = 8;
    renderTicker();
    /* v1.2: 속보 히스토리 저장 → 📰 뉴스 모달에서 최신순 조회 */
    state.news.unshift({
      ts: item.ts, target: item.target, kind: item.kind, dir: item.dir, pct: item.pct,
      big: !!item.big, level: item.level || (item.big ? '대형' : '중'),
      cat: item.cat || '', catName: item.catName || '', text: item.text
    });
    if (state.news.length > 100) state.news.length = 100;
    save();
    var nModal = $('newsModal');
    if (nModal && nModal.classList.contains('open')) renderNewsList();
    else { newsUnseen++; updateNewsBadge(); }
    var chip = chipEls[item.target];
    if (chip) {
      chip.classList.remove('ping');
      void chip.offsetWidth;
      chip.classList.add('ping');
    }
    if (item.target === ui.active && !(nModal && nModal.classList.contains('open'))) {
      showBreakBanner(item);
      Sound.news();
    }
  }

  /* ===================== 📰 뉴스 모달 (v1.2) ===================== */
  function fmtClock(ts) {
    var d = new Date(ts);
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function updateNewsBadge() {
    var b = $('newsBadge');
    if (!b) return;
    if (newsUnseen > 0) {
      b.textContent = newsUnseen > 99 ? '99+' : String(newsUnseen);
      b.classList.add('show');
    } else {
      b.textContent = '';
      b.classList.remove('show');
    }
  }
  function renderNewsList() {
    var list = $('newsList');
    if (!list) return;
    var arr = state.news.filter(function (n) {
      if (newsFilter.coin !== 'all' && n.target !== newsFilter.coin) return false;
      if (newsFilter.kind !== 'all' && n.kind !== newsFilter.kind) return false;
      return true;
    });
    var cnt = $('newsCount');
    if (cnt) cnt.textContent = arr.length + '건';
    if (!arr.length) {
      list.innerHTML = '<div class="news-empty">' + (state.news.length
        ? '조건에 맞는 속보가 없어요.<br>다른 코인이나 호재·악재 필터를 눌러 보세요.'
        : '아직 기록된 속보가 없어요.<br>잠시만 기다리면 첫 속보가 터집니다!') + '</div>';
      return;
    }
    list.innerHTML = arr.map(function (n) {
      var c = Market.coins[n.target];
      var col = c ? c.color : '#8b95a5';
      var up = n.dir > 0;
      var pctTxt = (up ? '+' : '-') + Math.abs(n.pct).toFixed(2) + '%';
      return '<div class="news-item ' + (up ? 'ni-up' : 'ni-down') + (n.big ? ' ni-big' : '') + '" data-coin="' + escapeHtml(n.target) + '" data-kind="' + escapeHtml(n.kind) + '">' +
        '<div class="ni-top">' +
          '<span class="ni-time num">' + fmtClock(n.ts) + '</span>' +
          '<span class="ni-sym num" style="--c:' + col + '">' + escapeHtml(n.target) + '</span>' +
          '<span class="ni-kind ' + (up ? 'up' : 'down') + '">' + (up ? '▲ 호재' : '▼ 악재') + '</span>' +
          (n.catName ? '<span class="ni-cat">' + escapeHtml(n.catName) + '</span>' : '') +
          (n.big ? '<span class="ni-big-tag">🔥 대형</span>' : (n.level === '약' ? '<span class="ni-lv">약</span>' : '')) +
          '<span class="ni-pct num ' + (up ? 'up' : 'down') + '">' + pctTxt + '</span>' +
        '</div>' +
        '<div class="ni-text">' + escapeHtml(n.text) + '</div>' +
        '</div>';
    }).join('');
  }
  function openNewsModal() {
    newsUnseen = 0;
    updateNewsBadge();
    renderNewsList();
    var list = $('newsList');
    if (list) list.scrollTop = 0;
    openModal('newsModal');
  }
  function initNews() {
    var btn = $('btnNews');
    if (btn) btn.addEventListener('click', function () { Sound.click(); openNewsModal(); });
    var cf = $('newsCoinFilter');
    if (cf) cf.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-coin]');
      if (!b) return;
      newsFilter.coin = b.dataset.coin;
      var all = cf.querySelectorAll('button');
      for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === b);
      renderNewsList();
    });
    var kf = $('newsKindFilter');
    if (kf) kf.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-kind]');
      if (!b) return;
      newsFilter.kind = b.dataset.kind;
      var all = kf.querySelectorAll('button');
      for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === b);
      renderNewsList();
    });
    updateNewsBadge();
  }

  /* ===================== 모달 ===================== */
  function openModal(id) { var el = $(id); if (el) el.classList.add('open'); }
  function closeModal(id) { var el = $(id); if (el) el.classList.remove('open'); }
  function anyModalOpen() {
    return ['onboardModal', 'settingsModal', 'helpModal', 'flexModal', 'tpslModal', 'rescueModal', 'newsModal'].some(function (id) {
      var el = $(id); return el && el.classList.contains('open');
    });
  }

  /* --- 청산 오버레이 --- */
  function showLiqOverlay(sym, pos, price, lost) {
    var liq = calcLiq(pos.side, pos.entry, pos.margin, pos.qty);
    var sub = $('liqSub');
    sub.innerHTML = '<b>강제 청산</b> · ' + escapeHtml(sym + ' ' + (pos.side === 'long' ? '롱' : '숏') + ' ' + Math.round(effLev(pos)) + 'x') +
      ' · 청산가 ' + fmtPrice(liq) + ' → 현재가 ' + fmtPrice(price) + '<br><b>−' + fmtMoney(lost) + '</b> 증거금 전액 소멸';
    $('liqQuote').textContent = LIQ_QUOTES[Math.floor(Math.random() * LIQ_QUOTES.length)];
    var ov = $('liqOverlay');
    ov.classList.add('show');
    clearTimeout(liqTimer);
    liqTimer = setTimeout(function () {
      ov.classList.remove('show');
      setTimeout(checkBankrupt, 150);
    }, 4200);
  }

  /* --- 온보딩 --- */
  function initOnboarding() {
    var input = $('nickInput'), err = $('obErr'), btn = $('btnStart');
    btn.addEventListener('click', function () {
      var v = input.value.trim();
      if (!v) {
        err.textContent = '닉네임을 입력해 주세요!';
        input.focus();
        Sound.init(); Sound.error();
        return;
      }
      state.nick = v;
      err.textContent = '';
      save();
      closeModal('onboardModal');
      Sound.init(); Sound.click();
      updateHeader();
      toast('환영합니다, ' + v + '님! 가상 시드 ₩10,000,000으로 시작합니다', 'info', 3200);
      Market.nextNewsAt = Date.now() + 2500;
    });
    input.addEventListener('input', function () { err.textContent = ''; });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') btn.click(); });
  }

  /* --- 설정 --- */
  function updateStatsBox() {
    var st = state.stats;
    var rows = [
      ['총 거래 횟수', st.trades + '회'],
      ['수익 / 손실', st.wins + '승 ' + st.losses + '패'],
      ['강제 청산 횟수', st.liquidations + '회'],
      ['최고 자산', fmtMoney(st.maxEquity)],
      ['최고 실현 수익', fmtSigned(st.bestTrade)],
      ['보유 플렉스', state.collection.length + ' / ' + ITEMS.length]
    ];
    $('setStats').innerHTML = rows.map(function (r) {
      return '<div class="ss-item"><span>' + r[0] + '</span><b class="num">' + r[1] + '</b></div>';
    }).join('');
  }
  function applyColorMode() {
    document.body.classList.toggle('mode-kr', state.settings.colorMode === 'kr');
    var seg = $('colorSeg');
    if (seg) {
      var btns = seg.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.color === state.settings.colorMode);
    }
    updateChartProps();
  }
  function initSettings() {
    $('colorSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-color]');
      if (!b) return;
      state.settings.colorMode = b.dataset.color;
      applyColorMode();
      save();
      Sound.click();
    });
    $('btnOpenHelp').addEventListener('click', function () {
      closeModal('settingsModal');
      openModal('helpModal');
      Sound.click();
    });
    $('btnHelpBack').addEventListener('click', function () {
      closeModal('helpModal');
      openModal('settingsModal');
      Sound.click();
    });
    $('btnReset').addEventListener('click', function () {
      $('resetConfirm').classList.add('show');
      Sound.click();
    });
    $('btnResetNo').addEventListener('click', function () {
      $('resetConfirm').classList.remove('show');
      Sound.click();
    });
    $('btnResetYes').addEventListener('click', function () {
      resetAccount();
      $('resetConfirm').classList.remove('show');
      closeModal('settingsModal');
    });
    $('btnSettings').addEventListener('click', function () {
      Sound.init();
      updateStatsBox();
      openModal('settingsModal');
      Sound.click();
    });
  }
  function resetAccount() {
    state.balance = START_BALANCE;
    state.positions = {};
    state.collection = [];
    state.stats = defaultStats();
    msLast = {};
    posRenderKey = '';
    rescueSnoozeUntil = 0;
    save();
    afterTradeChange();
    updateOrderBook(true);
    toast('계좌가 초기화되었습니다 · 시드 ₩10,000,000', 'info', 2600);
    Sound.click();
  }

  /* --- 도움말 (용어 사전) --- */
  function renderGlossary() {
    var el = $('glossaryList');
    if (!el) return;
    el.innerHTML = GLOSSARY.map(function (g) {
      return '<div class="gl-card"><div class="gl-term">' + g.term + '<span class="gl-eng">' + g.eng + '</span></div>' +
        '<div class="gl-desc">' + g.desc + '</div>' +
        '<div class="gl-ex"><b>예시</b> · ' + g.ex + '</div></div>';
    }).join('');
  }

  /* --- 플렉스 컬렉션 --- */
  function renderFlex() {
    var owned = {};
    state.collection.forEach(function (id) { owned[id] = true; });
    var ownedValue = ITEMS.reduce(function (a, it) { return a + (owned[it.id] ? it.price : 0); }, 0);
    $('flexSummary').innerHTML =
      '<div class="fs-item"><span>내 플렉스 가치</span><b class="num">' + fmtMoney(ownedValue) + '</b></div>' +
      '<div class="fs-item"><span>보유 아이템</span><b class="num">' + state.collection.length + ' / ' + ITEMS.length + '</b></div>' +
      '<div class="fs-item"><span>주문 가능 잔고</span><b class="num">' + fmtMoney(state.balance) + '</b></div>';
    var html = '';
    for (var g = 1; g <= 5; g++) {
      var items = ITEMS.filter(function (it) { return it.grade === g; });
      html += '<div class="grade-head"><span class="grade-badge g' + g + '">' + GRADES[g].name + '</span>' + GRADES[g].sub + '<span class="grade-sub">· ' + items.length + '종</span></div><div class="flex-grid">';
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var has = !!owned[it.id];
        var can = state.balance >= it.price;
        html += '<div class="flex-item' + (has ? ' owned' : '') + (g === 5 ? ' g5-item' : '') + '" style="--grade:' + GRADE_COLORS[g] + '">' +
          '<div class="fi-emoji">' + it.emoji + '</div>' +
          '<div class="fi-name">' + it.name + '</div>' +
          '<div class="fi-price num">' + fmtMoney(it.price) + '</div>' +
          (has
            ? '<div class="fi-owned">' + (g === 5 ? '👑 보유 중 · 전설' : '✓ 보유 중') + '</div>'
            : '<button class="fi-btn' + (can ? '' : ' cant') + '" data-buy="' + it.id + '">구매하기</button>') +
          '</div>';
      }
      html += '</div>';
    }
    $('flexList').innerHTML = html;
  }
  function buyItem(id) {
    var it = null;
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) { it = ITEMS[i]; break; }
    if (!it || state.collection.indexOf(id) !== -1) return;
    Sound.init();
    if (state.balance < it.price) {
      toast('잔고가 부족해요! ' + fmtMoney(it.price - state.balance) + ' 더 필요합니다', 'warn', 2400);
      Sound.error();
      return;
    }
    state.balance -= it.price;
    state.collection.push(id);
    Sound.buy();
    toast(it.emoji + ' ' + it.name + ' 구매 완료! ' + fmtMoney(it.price) + ' · 플렉스 +1', 'profit', 2800);
    renderFlex();
    updateHeader();
    updateTradePanel();
    save();
    setTimeout(checkBankrupt, 80);
  }
  function initFlex() {
    $('btnFlex').addEventListener('click', function () {
      Sound.init();
      renderFlex();
      openModal('flexModal');
      Sound.click();
    });
    $('flexList').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-buy]');
      if (!b) return;
      buyItem(b.dataset.buy);
    });
  }

  /* --- TP/SL --- */
  function openTpsl() {
    var sym = ui.active;
    var pos = state.positions[sym];
    if (!pos) return;
    tpslSym = sym;
    var c = Market.coins[sym], p = c.price;
    var liq = calcLiq(pos.side, pos.entry, pos.margin, pos.qty);
    var info = $('tpslInfo');
    info.textContent = sym + ' ' + (pos.side === 'long' ? '롱' : '숏') + ' ' + Math.round(effLev(pos)) + 'x · 진입 ' + fmtPrice(pos.entry) +
      ' · 현재 ' + fmtPrice(p) + ' · 청산가 ' + fmtPrice(liq);
    var tpIn = $('tpInput'), slIn = $('slInput');
    tpIn.value = pos.tp ? Math.round(pos.tp) : '';
    slIn.value = pos.sl ? Math.round(pos.sl) : '';
    tpIn.placeholder = '예: ' + fmtPrice(roundTick(p * (pos.side === 'long' ? 1.05 : 0.95), c.tick));
    slIn.placeholder = '예: ' + fmtPrice(roundTick(p * (pos.side === 'long' ? 0.95 : 1.05), c.tick));
    var tpPcts = [1, 2, 5, 10, 20];
    $('tpQuick').innerHTML = tpPcts.map(function (x) {
      return '<button type="button" data-q="tp" data-p="' + x + '">' + (pos.side === 'long' ? '+' : '−') + x + '%</button>';
    }).join('');
    $('slQuick').innerHTML = tpPcts.slice(0, 4).map(function (x) {
      return '<button type="button" data-q="sl" data-p="' + x + '">' + (pos.side === 'long' ? '−' : '+') + x + '%</button>';
    }).join('');
    $('tpslMsg').textContent = '';
    openModal('tpslModal');
    Sound.click();
  }
  function initTpsl() {
    function quickClick(e) {
      var b = e.target.closest('button[data-q]');
      if (!b || !tpslSym) return;
      var pos = state.positions[tpslSym];
      if (!pos) return;
      var c = Market.coins[tpslSym], p = c.price;
      var x = +b.dataset.p;
      if (b.dataset.q === 'tp') {
        var tp = pos.side === 'long' ? p * (1 + x / 100) : p * (1 - x / 100);
        $('tpInput').value = Math.round(roundTick(tp, c.tick));
      } else {
        var sl = pos.side === 'long' ? p * (1 - x / 100) : p * (1 + x / 100);
        $('slInput').value = Math.round(roundTick(sl, c.tick));
      }
      $('tpslMsg').textContent = '';
    }
    $('tpQuick').addEventListener('click', quickClick);
    $('slQuick').addEventListener('click', quickClick);
    $('tpClear').addEventListener('click', function () { $('tpInput').value = ''; });
    $('slClear').addEventListener('click', function () { $('slInput').value = ''; });
    $('tpSave').addEventListener('click', function () {
      var sym = tpslSym;
      var pos = state.positions[sym];
      if (!pos) { closeModal('tpslModal'); return; }
      var c = Market.coins[sym], p = c.price;
      var liq = calcLiq(pos.side, pos.entry, pos.margin, pos.qty);
      var msg = $('tpslMsg');
      var tpRaw = $('tpInput').value.trim();
      var slRaw = $('slInput').value.trim();
      var tp = tpRaw === '' ? null : Number(tpRaw.replace(/[^0-9.]/g, ''));
      var sl = slRaw === '' ? null : Number(slRaw.replace(/[^0-9.]/g, ''));
      if (tpRaw !== '' && (!isFinite(tp) || tp <= 0)) { msg.textContent = '익절가를 숫자로 입력해 주세요.'; return; }
      if (slRaw !== '' && (!isFinite(sl) || sl <= 0)) { msg.textContent = '손절가를 숫자로 입력해 주세요.'; return; }
      if (tp !== null) {
        if (pos.side === 'long' && tp <= p) { msg.textContent = '롱 익절가는 현재가(' + fmtPrice(p) + ')보다 높아야 해요.'; return; }
        if (pos.side === 'short' && tp >= p) { msg.textContent = '숏 익절가는 현재가(' + fmtPrice(p) + ')보다 낮아야 해요.'; return; }
      }
      if (sl !== null) {
        if (pos.side === 'long') {
          if (sl >= p) { msg.textContent = '롱 손절가는 현재가(' + fmtPrice(p) + ')보다 낮아야 해요.'; return; }
          if (liq > 0 && sl <= liq) { msg.textContent = '손절가는 청산가(' + fmtPrice(liq) + ')보다 높아야 해요. 청산가 아래면 청산이 먼저 일어납니다.'; return; }
        } else {
          if (sl <= p) { msg.textContent = '숏 손절가는 현재가(' + fmtPrice(p) + ')보다 높아야 해요.'; return; }
          if (sl >= liq) { msg.textContent = '손절가는 청산가(' + fmtPrice(liq) + ')보다 낮아야 해요.'; return; }
        }
      }
      pos.tp = tp !== null ? roundTick(tp, c.tick) : null;
      pos.sl = sl !== null ? roundTick(sl, c.tick) : null;
      msg.textContent = '';
      closeModal('tpslModal');
      toast((pos.tp || pos.sl) ? ('🎯 TP/SL 설정 완료 · 익절 ' + (pos.tp ? fmtPrice(pos.tp) : '미설정') + ' / 손절 ' + (pos.sl ? fmtPrice(pos.sl) : '미설정')) : 'TP/SL을 모두 해제했습니다', 'info', 2600);
      Sound.click();
      save();
      updatePosCard();
    });
  }

  /* --- 파산 구제 --- */
  function checkBankrupt() {
    if (rescueBusy) return;
    if (Date.now() < rescueSnoozeUntil) return;
    if (Object.keys(state.positions).length > 0) return;
    if (state.balance >= RESCUE_THRESHOLD) return;
    if (!state.nick) return;
    if ($('onboardModal').classList.contains('open')) return;
    if ($('liqOverlay').classList.contains('show')) return;
    if (anyModalOpen()) return;
    openModal('rescueModal');
    Sound.bankrupt();
  }
  function doRescue(jobId) {
    if (rescueBusy) return;
    var job = RESCUE_JOBS[jobId];
    if (!job) return;
    rescueBusy = true;
    Sound.init();
    var modal = $('rescueModal');
    var btn = modal.querySelector('[data-job="' + jobId + '"]');
    var otherId = jobId === 'trash' ? 'alba' : 'trash';
    var other = modal.querySelector('[data-job="' + otherId + '"]');
    var small = btn.querySelector('small');
    btn.disabled = true; other.disabled = true;
    var t0 = performance.now();
    var timer = setInterval(function () {
      var el = performance.now() - t0;
      var left = Math.max(0, job.dur / 1000 - el / 1000);
      small.textContent = job.label + ' 중… ' + left.toFixed(1) + '초';
      if (el >= job.dur) {
        clearInterval(timer);
        state.balance += job.reward;
        state.stats.rescued = (state.stats.rescued || 0) + job.reward;
        small.textContent = job.sub;
        btn.disabled = false; other.disabled = false;
        rescueBusy = false;
        rescueSnoozeUntil = 0;
        closeModal('rescueModal');
        Sound.buy();
        toast(job.emoji + ' ' + job.label + ' 완료! +' + fmtMoney(job.reward) + ' 확보 · 다시 도전!', 'profit', 3000);
        afterTradeChange();
        save();
      }
    }, 100);
  }
  function initRescue() {
    var modal = $('rescueModal');
    modal.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-job]');
      if (b) { doRescue(b.dataset.job); return; }
      if (e.target === modal && !rescueBusy) {
        rescueSnoozeUntil = Date.now() + 60000;
        closeModal('rescueModal');
      }
    });
    $('rescueClose').addEventListener('click', function () {
      if (rescueBusy) return;
      rescueSnoozeUntil = Date.now() + 60000;
      closeModal('rescueModal');
      Sound.click();
    });
  }

  /* ===================== UI 갱신 ===================== */
  function updateHeader() {
    var eq = equity();
    $('equityVal').textContent = fmtMoney(eq);
    $('balanceVal').textContent = fmtMoney(state.balance);
    var ret = (eq / START_BALANCE - 1) * 100;
    var roeEl = $('roeVal');
    roeEl.textContent = fmtPct(ret);
    roeEl.className = 'num ' + (ret > 0.0001 ? 'up' : (ret < -0.0001 ? 'down' : ''));
    if (eq > state.stats.maxEquity) state.stats.maxEquity = eq;
    $('nickLabel').textContent = state.nick || '—';
  }

  function updateSymBar() {
    var c = Market.coins[ui.active];
    if (!c) return;
    var dot = $('coinDot');
    dot.style.background = c.color;
    dot.style.boxShadow = '0 0 8px ' + c.color;
    $('symCode').textContent = c.sym;
    $('symName').textContent = c.name;
    var pf = $('symProfile'); if (pf) pf.textContent = c.profile || '';
    var priceEl = $('symPrice');
    priceEl.textContent = '₩' + fmtPrice(c.price);
    if (lastSymPrice !== null && c.price !== lastSymPrice) {
      priceEl.classList.remove('tick-up', 'tick-down');
      void priceEl.offsetWidth;
      priceEl.classList.add(c.price > lastSymPrice ? 'tick-up' : 'tick-down');
      clearTimeout(symFlashTimer);
      symFlashTimer = setTimeout(function () { priceEl.classList.remove('tick-up', 'tick-down'); }, 230);
    }
    lastSymPrice = c.price;
    var chg = (c.price / c.open24 - 1) * 100;
    var chgEl = $('symChg');
    chgEl.textContent = fmtPct(chg);
    chgEl.className = 'sym-chg num ' + (chg >= 0 ? 'up' : 'down');
    $('stHigh').textContent = fmtPrice(c.high24);
    $('stLow').textContent = fmtPrice(c.low24);
    $('stVol').textContent = fmtVol(c.vol24);
    var premEl = $('stPrem');
    premEl.textContent = (Market.premium >= 0 ? '+' : '') + Market.premium.toFixed(2) + '%';
    premEl.className = 'num ' + (Market.premium >= 0 ? 'up' : 'down');
  }

  function buildChips() {
    var box = $('coinChips');
    box.innerHTML = Market.order.map(function (sym) {
      var c = Market.coins[sym];
      return '<button class="chip" data-sym="' + sym + '" aria-label="' + c.name + '"><span class="chip-sym">' + sym + '</span><span class="chip-pct">+0.00%</span><i class="pos-dot"></i></button>';
    }).join('');
    chipEls = {};
    var els = box.querySelectorAll('.chip');
    for (var i = 0; i < els.length; i++) chipEls[els[i].dataset.sym] = els[i];
  }

  function updateChips() {
    for (var i = 0; i < Market.order.length; i++) {
      var sym = Market.order[i];
      var c = Market.coins[sym];
      var el = chipEls[sym];
      if (!el) continue;
      var chg = (c.price / c.open24 - 1) * 100;
      var pctEl = el.querySelector('.chip-pct');
      pctEl.textContent = fmtPct(chg);
      pctEl.className = 'chip-pct ' + (chg >= 0 ? 'up' : 'down');
      var pos = state.positions[sym];
      var dot = el.querySelector('.pos-dot');
      dot.className = 'pos-dot' + (pos ? ' show ' + pos.side : '');
      el.classList.toggle('active', sym === ui.active);
    }
  }

  function updatePosCard() {
    var sym = ui.active;
    var pos = state.positions[sym];
    var card = $('posCard');
    if (!pos) {
      var others = Object.keys(state.positions);
      var ekey = 'empty|' + others.join(',');
      if (posRenderKey !== ekey) {
        posRenderKey = ekey;
        card.className = 'card pos-card pos-card-empty';
        if (others.length) {
          var otherTxt = others.map(function (s) { return s + ' ' + (state.positions[s].side === 'long' ? '롱' : '숏'); }).join(' · ');
          card.innerHTML = '<div class="pos-empty-slim"><span class="pe-ico">👀</span><span class="pes-txt"><b>다른 종목 보유</b> ' + otherTxt + ' · 코인 칩(●)을 눌러 확인</span></div>';
        } else {
          card.innerHTML = '<div class="pos-empty-slim"><span class="pe-ico">📭</span><span class="pes-txt"><b>보유 포지션 없음</b> · 아래 롱/숏으로 바로 진입</span></div>';
        }
      }
      return;
    }
    var key = sym + '|' + pos.side + '|' + pos.openedAt;
    if (posRenderKey !== key) {
      posRenderKey = key;
      card.className = 'card pos-card side-' + pos.side;
      card.innerHTML =
        '<div class="pos-head">' +
          '<div class="pos-badges">' +
            '<span class="badge-side ' + pos.side + '">' + (pos.side === 'long' ? 'LONG 롱' : 'SHORT 숏') + '</span>' +
            '<span class="badge-lev num" id="pcLev">' + Math.round(effLev(pos)) + 'x</span>' +
            '<span class="pos-sym">' + sym + ' 무기한</span>' +
          '</div>' +
          '<div class="pos-pnl"><b class="num" id="pcPnl">₩0</b><span class="num" id="pcRoe">0.00%</span></div>' +
        '</div>' +
        '<div class="pos-grid">' +
          '<div><span>진입가</span><b class="num" id="pcEntry"></b></div>' +
          '<div><span>현재가</span><b class="num" id="pcMark"></b></div>' +
          '<div><span>청산가</span><b class="num warn" id="pcLiq"></b></div>' +
          '<div><span>청산까지</span><b class="num" id="pcGap"></b></div>' +
          '<div><span>증거금</span><b class="num" id="pcMargin"></b></div>' +
          '<div><span>수량</span><b class="num" id="pcQty"></b></div>' +
          '<div><span>익절(TP)</span><b class="num" id="pcTp"></b></div>' +
          '<div><span>손절(SL)</span><b class="num" id="pcSl"></b></div>' +
        '</div>' +
        '<div class="pos-actions">' +
          '<button data-act="add">＋ 추가매수<small>물타기·불타기</small></button>' +
          '<button data-act="tpsl">🎯 TP/SL<small>익절·손절 설정</small></button>' +
          '<button data-act="reverse">🔁 반전<small>매도 후 반대 진입</small></button>' +
          '<button data-act="half">절반 매도<small>50%만 매도</small></button>' +
          '<button data-act="close" class="danger">💥 전량 매도</button>' +
        '</div>';
    }
    var c = Market.coins[sym], p = c.price;
    var pnl = upnl(pos, p);
    var roe = pos.margin > 0 ? pnl / pos.margin * 100 : 0;
    var liq = calcLiq(pos.side, pos.entry, pos.margin, pos.qty);
    var gap = liq > 0 ? (pos.side === 'long' ? (p - liq) / p * 100 : (liq - p) / p * 100) : NaN;
    $('pcLev').textContent = Math.round(effLev(pos)) + 'x';
    var pnlEl = $('pcPnl'); pnlEl.textContent = fmtSigned(pnl); pnlEl.className = 'num ' + (pnl >= 0 ? 'up' : 'down');
    var roeEl = $('pcRoe'); roeEl.textContent = fmtPct(roe); roeEl.className = 'num ' + (pnl >= 0 ? 'up' : 'down');
    $('pcEntry').textContent = fmtPrice(pos.entry);
    $('pcMark').textContent = fmtPrice(p);
    $('pcLiq').textContent = liq > 0 ? fmtPrice(liq) : '없음';
    var gapEl = $('pcGap');
    gapEl.textContent = isFinite(gap) ? gap.toFixed(2) + '%' : '—';
    gapEl.className = 'num ' + (isFinite(gap) && gap < 3 ? 'warn' : '');
    $('pcMargin').textContent = fmtMoney(pos.margin);
    $('pcQty').textContent = fmtQty(pos.qty) + ' ' + sym;
    var tpEl = $('pcTp'); tpEl.textContent = pos.tp ? fmtPrice(pos.tp) : '미설정'; tpEl.className = 'num ' + (pos.tp ? '' : 'muted');
    var slEl = $('pcSl'); slEl.textContent = pos.sl ? fmtPrice(pos.sl) : '미설정'; slEl.className = 'num ' + (pos.sl ? '' : 'muted');
  }

  function updateTradePanel() {
    var lev = ui.lev, pct = ui.pct;
    $('levPill').textContent = lev + 'x';
    var range = $('levRange');
    if (+range.value !== lev) range.value = lev;
    var lb = $('levPresets').querySelectorAll('button');
    for (var i = 0; i < lb.length; i++) lb[i].classList.toggle('active', +lb[i].dataset.lev === lev);
    var pb = $('pctBtns').querySelectorAll('button');
    for (var j = 0; j < pb.length; j++) pb[j].classList.toggle('active', +pb[j].dataset.pct === pct);

    var calc = orderCalc();
    var p = calc.price;
    $('ordMargin').textContent = fmtMoney(calc.margin);
    $('ordNotional').textContent = calc.margin > 0 ? fmtMoney(calc.notional) : '—';
    $('ordQty').textContent = calc.qty > 0 ? fmtQty(calc.qty) + ' ' + ui.active : '—';
    var liqL = calcLiq('long', p, calc.margin, calc.qty);
    var liqS = calcLiq('short', p, calc.margin, calc.qty);
    $('ordLiq').innerHTML = calc.margin >= MIN_MARGIN ? ('<span class="ol">롱 ' + fmtPrice(liqL) + '</span><span class="os">숏 ' + fmtPrice(liqS) + '</span>') : '—';

    var warn = $('levWarn'), warnTxt, warnCls = '';
    if (calc.margin < MIN_MARGIN || calc.qty <= 0) {
      warnTxt = '주문 가능 금액이 부족합니다 · 시드를 조금 더 확보하거나 비중을 낮춰 보세요';
      warnCls = 'hot';
    } else if (lev <= 3) {
      warnTxt = lev + '배는 청산 위험이 거의 없는 안전 구간이에요';
      warnCls = 'safe';
    } else {
      var gapPct = liqL > 0 ? (1 - liqL / p) * 100 : 0;
      warnTxt = '⚠️ ' + lev + '배: 가격이 ' + gapPct.toFixed(2) + '%만 반대로 움직여도 청산!';
      warnCls = lev >= 50 ? 'hot' : (lev >= 20 ? 'mid' : '');
    }
    warn.textContent = warnTxt;
    warn.className = 'lev-warn ' + warnCls;

    var pos = state.positions[ui.active];
    var longSmall = $('btnLong').querySelector('small');
    var shortSmall = $('btnShort').querySelector('small');
    if (!pos) {
      $('orderHint').textContent = '원터치 시장가 주문 — 버튼을 누르면 현재 가격으로 바로 체결됩니다 (수수료 0.05%).';
      longSmall.textContent = 'Long · 오를 때 ▲';
      shortSmall.textContent = 'Short · 내릴 때 ▼';
    } else if (pos.side === 'long') {
      $('orderHint').textContent = '보유 롱에 추가 진입됩니다(물타기·불타기). 숏 버튼을 누르면 롱 매도 후 숏으로 전환돼요.';
      longSmall.textContent = '롱 추가 · 물타기/불타기';
      shortSmall.textContent = '숏 전환 · 롱 매도 후';
    } else {
      $('orderHint').textContent = '보유 숏에 추가 진입됩니다(물타기·불타기). 롱 버튼을 누르면 숏 매도 후 롱으로 전환돼요.';
      longSmall.textContent = '롱 전환 · 숏 매도 후';
      shortSmall.textContent = '숏 추가 · 물타기/불타기';
    }
  }

  function updateOrderBook(force) {
    var now = performance.now();
    if (!force && now - bookAt < 360) return;
    bookAt = now;
    var sym = ui.active;
    var b = Market.book(sym);
    var n = 5;
    var asks = b.asks.slice(0, n), bids = b.bids.slice(0, n);
    var maxQ = 1e-9;
    for (var i = 0; i < n; i++) {
      if (asks[i].q > maxQ) maxQ = asks[i].q;
      if (bids[i].q > maxQ) maxQ = bids[i].q;
    }
    var aHtml = '', bHtml = '';
    for (var a = 0; a < n; a++) {
      aHtml += '<div class="book-row ask"><span class="bar" style="width:' + (asks[a].q / maxQ * 100).toFixed(1) + '%"></span><span class="qty">' + fmtQtyBook(asks[a].q, sym) + '</span><span class="px">' + fmtPrice(asks[a].px) + '</span></div>';
      bHtml += '<div class="book-row bid"><span class="bar" style="width:' + (bids[a].q / maxQ * 100).toFixed(1) + '%"></span><span class="px">' + fmtPrice(bids[a].px) + '</span><span class="qty">' + fmtQtyBook(bids[a].q, sym) + '</span></div>';
    }
    $('asksList').innerHTML = aHtml;
    $('bidsList').innerHTML = bHtml;
    var bias = Math.round(b.bias * 100);
    $('bookRatioTxt').textContent = '매수세 ' + bias + '% · 매도세 ' + (100 - bias) + '%';
    $('ratioBid').style.width = bias + '%';
  }

  function updateChartProps() {
    if (!chart) return;
    var sym = ui.active, coin = Market.coins[sym];
    var pos = state.positions[sym] || null;
    chart.props.candles = Market.candles[sym + '_' + ui.tf] || [];
    chart.props.coin = coin;
    chart.props.position = pos;
    chart.props.liq = pos ? calcLiq(pos.side, pos.entry, pos.margin, pos.qty) : null;
    chart.props.colorMode = state.settings.colorMode;
    chart.props.tf = ui.tf;
    chart.props.price = coin.price;
    chart.requestDraw();
  }

  function updateRegimePill() {
    var el = $('regimePill');
    if (!el || !Market.regime) return;
    var rg = Market.regime;
    if (rg.key === lastRegimeKey) return;
    lastRegimeKey = rg.key;
    el.textContent = rg.emoji + ' ' + rg.name;
    el.className = 'regime-pill r-' + rg.key;
    void el.offsetWidth;
    el.classList.add('pulse');
  }

  function initTradeTabs() {
    var tabs = $('tsTabs');
    if (!tabs) return;
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tab]');
      if (!b) return;
      ui.tab = b.dataset.tab;
      var sec = $('tradeSection');
      if (sec) sec.dataset.tab = ui.tab;
      var all = tabs.querySelectorAll('button');
      for (var i = 0; i < all.length; i++) {
        all[i].classList.toggle('active', all[i] === b);
        all[i].setAttribute('aria-selected', all[i] === b ? 'true' : 'false');
      }
      if (ui.tab === 'book') updateOrderBook(true);
      Sound.click();
    });
  }

  function updateAll() {
    updateHeader();
    updateRegimePill();
    updateSymBar();
    updateChips();
    updatePosCard();
    updateTradePanel();
    updateChartProps();
    var tb = $('tfRow').querySelectorAll('.tf-btn');
    for (var i = 0; i < tb.length; i++) tb[i].classList.toggle('active', +tb[i].dataset.tf === ui.tf);
  }

  function afterTradeChange() {
    if (Object.keys(state.positions).length === 0) msLast = {};
    posRenderKey = '';
    updateHeader();
    updateChips();
    updatePosCard();
    updateTradePanel();
    updateChartProps();
    save();
    setTimeout(checkBankrupt, 80);
  }

  /* ===================== 시장 콜백 ===================== */
  function onTick() {
    tickN++;
    checkPositions();
    milestoneCheck();
    updateRegimePill();
    updateHeader();
    updateSymBar();
    updateChips();
    updatePosCard();
    updateTradePanel();
    if (tickN % 2 === 0) updateOrderBook(false);
    updateChartProps();
    if (tickN % 15 === 0) save();
    if (tickN % 20 === 0) checkBankrupt();
  }

  /* ===================== 종목/주기/화면 ===================== */
  function switchCoin(sym) {
    if (!Market.coins[sym] || sym === ui.active) return;
    ui.active = sym;
    lastSymPrice = null;
    $('chartOhlc').textContent = '';
    updateHeader();
    updateSymBar();
    updateChips();
    updatePosCard();
    updateTradePanel();
    updateOrderBook(true);
    updateChartProps();
    Sound.click();
  }
  function switchTf(tf) {
    if (tf === ui.tf) return;
    ui.tf = tf;
    Market.setTf(tf);
    var tb = $('tfRow').querySelectorAll('.tf-btn');
    for (var i = 0; i < tb.length; i++) tb[i].classList.toggle('active', +tb[i].dataset.tf === tf);
    updateChartProps();
    Sound.click();
  }

  function bindEvents() {
    $('coinChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip[data-sym]');
      if (b) switchCoin(b.dataset.sym);
    });
    $('tfRow').addEventListener('click', function (e) {
      var b = e.target.closest('.tf-btn');
      if (b) switchTf(+b.dataset.tf);
    });
    $('zoomIn').addEventListener('click', function () { chart.zoom = Math.max(14, Math.round(chart.zoom / 1.25)); chart.requestDraw(); Sound.click(); });
    $('zoomOut').addEventListener('click', function () { chart.zoom = Math.min(170, Math.round(chart.zoom * 1.25)); chart.requestDraw(); Sound.click(); });
    $('chartCanvas').addEventListener('wheel', function (e) {
      e.preventDefault();
      if (e.deltaY < 0) chart.zoom = Math.max(14, Math.round(chart.zoom / 1.12));
      else chart.zoom = Math.min(170, Math.round(chart.zoom * 1.12));
      chart.requestDraw();
    }, { passive: false });

    var range = $('levRange');
    range.addEventListener('input', function () {
      ui.lev = Math.max(1, Math.min(100, Math.round(+range.value)));
      updateTradePanel();
    });
    $('levPresets').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-lev]');
      if (!b) return;
      ui.lev = +b.dataset.lev;
      updateTradePanel();
      Sound.click();
    });
    function stepLev(dir) {
      var l = ui.lev;
      var step = l < 10 ? 1 : (l < 50 ? 5 : 10);
      ui.lev = Math.max(1, Math.min(100, l + dir * step));
      updateTradePanel();
      Sound.click();
    }
    $('levMinus').addEventListener('click', function () { stepLev(-1); });
    $('levPlus').addEventListener('click', function () { stepLev(1); });
    $('pctBtns').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-pct]');
      if (!b) return;
      ui.pct = +b.dataset.pct;
      updateTradePanel();
      Sound.click();
    });
    $('btnLong').addEventListener('click', function () { executeOrder('long'); });
    $('btnShort').addEventListener('click', function () { executeOrder('short'); });

    $('posCard').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var sym = ui.active;
      var pos = state.positions[sym];
      if (!pos) return;
      Sound.init();
      var act = btn.dataset.act;
      if (act === 'add') executeOrder(pos.side);
      else if (act === 'tpsl') openTpsl();
      else if (act === 'reverse') reversePosition();
      else if (act === 'half') { manualClose(sym, 0.5); afterTradeChange(); }
      else if (act === 'close') { manualClose(sym, 1); afterTradeChange(); }
    });

    $('liqClose').addEventListener('click', function () {
      clearTimeout(liqTimer);
      $('liqOverlay').classList.remove('show');
      Sound.click();
      setTimeout(checkBankrupt, 200);
    });

    var bds = document.querySelectorAll('.modal-backdrop');
    for (var i = 0; i < bds.length; i++) {
      (function (bd) {
        bd.addEventListener('click', function (e) {
          if (e.target !== bd) return;
          if (bd.id === 'onboardModal' || bd.id === 'rescueModal' || bd.id === 'tpslModal') return;
          closeModal(bd.id);
        });
      })(bds[i]);
    }
    var closers = document.querySelectorAll('[data-close]');
    for (var j = 0; j < closers.length; j++) {
      (function (b) {
        b.addEventListener('click', function () { Sound.click(); closeModal(b.dataset.close); });
      })(closers[j]);
    }
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      ['tpslModal', 'helpModal', 'flexModal', 'settingsModal', 'newsModal'].forEach(function (id) {
        var el = $(id);
        if (el && el.classList.contains('open')) closeModal(id);
      });
    });

    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
  }

  /* ===================== 시작 ===================== */
  function init() {
    Market.init(state.prices);
    lastRegimeKey = '';

    buildChips();
    renderGlossary();
    renderTicker();
    initOnboarding();
    initSettings();
    initFlex();
    initTpsl();
    initRescue();
    initNews();
    initTradeTabs();

    chart = new KChart($('chartCanvas'));
    chart.zoom = window.innerWidth < 600 ? 42 : 80;
    chart.props.onHover = function (c, price) {
      var el = $('chartOhlc');
      if (!el) return;
      el.textContent = c ? ('시 ' + fmtPrice(c.o) + ' 고 ' + fmtPrice(c.h) + ' 저 ' + fmtPrice(c.l) + ' 종 ' + fmtPrice(c.c)) : '';
    };

    applyColorMode();
    bindEvents();
    updateAll();
    updateOrderBook(true);

    Market.onTick = onTick;
    Market.onNews = onNews;
    Market.onRegime = function () { updateRegimePill(); };
    updateRegimePill();
    Market.start();

    if (!state.nick) {
      openModal('onboardModal');
    } else {
      updateHeader();
    }

    /* v1.1: 예전 저장 데이터에 남아 있던 상장폐지 종목 포지션 안내 */
    if (state.migrated && state.migrated.length) {
      var oldSyms = state.migrated;
      state.migrated = [];
      toast('🔁 ' + oldSyms.join('·') + ' 상장폐지 — 보유 포지션을 진입가로 정리하고 증거금을 돌려드렸어요', 'info', 3600);
      save();
    }

    /* 디버그/검증용 핸들 — 게임 UI와 무관 */
    DK.App = {
      state: state, ui: ui, ITEMS: ITEMS, GLOSSARY: GLOSSARY,
      orderCalc: orderCalc, calcLiq: calcLiq, upnl: upnl, equity: equity,
      executeOrder: executeOrder, closePosition: closePosition, manualClose: manualClose,
      reversePosition: reversePosition, checkPositions: checkPositions, checkBankrupt: checkBankrupt,
      updateAll: updateAll, getChart: function () { return chart; }, save: save,
      resetAccount: resetAccount, renderNewsList: renderNewsList, openNewsModal: openNewsModal,
      newsFilter: newsFilter, Market: Market
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
