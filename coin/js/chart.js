/* 으업비트 v1.1 — 캔들스틱 차트 (HTML5 Canvas: 캔들·거래량·이동평균·포지션 라인·십자선) */
(function () {
  'use strict';
  var DK = window.DK = window.DK || {};

  function fmtComma(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function calcMA(candles, period) {
    var out = new Array(candles.length);
    var sum = 0;
    for (var i = 0; i < candles.length; i++) {
      sum += candles[i].c;
      if (i >= period) sum -= candles[i - period].c;
      out[i] = i >= period - 1 ? sum / period : null;
    }
    return out;
  }

  function KChart(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.w = 0;
    this.h = 0;
    this.zoom = 42;
    this.cross = null;
    this._down = false;
    this.props = {
      candles: [], coin: null, position: null, liq: null,
      colorMode: 'global', tf: 5, price: 0, onHover: null
    };
    this._dirty = true;
    var self = this;
    this._resize = function () { self.resize(); };
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(this._resize);
      this._ro.observe(canvas.parentElement);
    }
    window.addEventListener('resize', this._resize);
    this.resize();
    this._bindPointer();
    this._loop();
  }

  KChart.prototype.resize = function () {
    var r = this.cv.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.w = r.width;
    this.h = r.height;
    this.cv.width = Math.round(r.width * this.dpr);
    this.cv.height = Math.round(r.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._dirty = true;
  };

  KChart.prototype.requestDraw = function () { this._dirty = true; };

  KChart.prototype._emitHover = function (c, p) {
    if (this.props.onHover) this.props.onHover(c, p);
  };

  KChart.prototype._bindPointer = function () {
    var cv = this.cv, self = this;
    function pos(e) {
      var r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    cv.addEventListener('pointerdown', function (e) {
      self._down = true;
      var p = pos(e);
      self.cross = { x: p.x, y: p.y };
      self._dirty = true;
    });
    cv.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'mouse' || self._down) {
        var p = pos(e);
        self.cross = { x: p.x, y: p.y };
        self._dirty = true;
      }
    });
    cv.addEventListener('pointerup', function (e) {
      self._down = false;
      if (e.pointerType !== 'mouse') {
        self.cross = null;
        self._dirty = true;
        self._emitHover(null);
      }
    });
    cv.addEventListener('pointercancel', function () {
      self._down = false;
      self.cross = null;
      self._dirty = true;
      self._emitHover(null);
    });
    cv.addEventListener('pointerleave', function () {
      if (!self._down) {
        self.cross = null;
        self._dirty = true;
        self._emitHover(null);
      }
    });
  };

  KChart.prototype._loop = function () {
    var self = this;
    function frame() {
      if (self._dirty) {
        self._dirty = false;
        try { self.draw(); } catch (e) { if (window.__DK_ERRORS) window.__DK_ERRORS.push('chart: ' + (e && e.message)); }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  KChart.prototype.draw = function () {
    var ctx = this.ctx, w = this.w, h = this.h;
    if (w < 20 || h < 20) return;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    var P = this.props;
    var candles = P.candles || [];
    if (candles.length < 2) return;

    var padL = 6, padR = 78, padT = 24, padB = 18;
    var plotL = padL, plotR = w - padR, plotW = plotR - plotL;
    var totalH = h - padT - padB;
    var priceH = totalH * 0.76;
    var volGap = 8;
    var volTop = padT + priceH + volGap;
    var volH = totalH - priceH - volGap;

    var pal = P.colorMode === 'kr'
      ? { up: '#f6465d', down: '#3b82f6', upSoft: 'rgba(246,70,93,.30)', downSoft: 'rgba(59,130,246,.30)' }
      : { up: '#0ecb81', down: '#f6465d', upSoft: 'rgba(14,203,129,.30)', downSoft: 'rgba(246,70,93,.30)' };
    var gridCol = '#1a222d', axisCol = '#66727f';
    var MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

    var vis = Math.min(candles.length, Math.max(12, Math.round(this.zoom)));
    var start = candles.length - vis;
    var view = candles.slice(start);
    var lo = Infinity, hi = -Infinity, maxVol = 0;
    for (var i = 0; i < view.length; i++) {
      var cc = view[i];
      if (cc.l < lo) lo = cc.l;
      if (cc.h > hi) hi = cc.h;
      if (cc.v > maxVol) maxVol = cc.v;
    }
    if (!isFinite(lo) || !isFinite(hi)) return;
    var range = hi - lo;
    if (range <= 0) range = Math.max(hi * 0.01, 1);
    var pMin = Math.max(0, lo - range * 0.09);
    var pMax = hi + range * 0.09;
    var span = pMax - pMin || 1;

    function yOf(p) { return padT + (pMax - p) / span * priceH; }
    var cw = plotW / vis;
    function xOf(i) { return plotL + (i + 0.5) * cw; }

    /* 현재가 태그 위치를 먼저 계산 — 축 눈금 숫자가 태그와 겹치면 그 눈금은 생략한다 */
    var lastC = candles[candles.length - 1];
    var price = P.price || lastC.c;
    var py = yOf(price);
    var tagShown = py >= padT && py <= padT + priceH;
    var tagY = tagShown ? Math.max(padT + 8, Math.min(padT + priceH - 8, py)) : 0;
    /* 십자선 가격 태그도 같은 규칙으로 축 눈금을 가리지 않게 한다 */
    var crossY = this.cross ? Math.max(padT, Math.min(padT + priceH, this.cross.y)) : null;

    /* 가로 그리드 + 가격 축 */
    ctx.lineWidth = 1;
    ctx.font = '500 10px ' + MONO;
    ctx.textBaseline = 'middle';
    var steps = 4;
    for (var g = 0; g <= steps; g++) {
      var gp = pMin + span * (g / steps);
      var gy = Math.round(yOf(gp)) + 0.5;
      ctx.strokeStyle = gridCol;
      ctx.beginPath();
      ctx.moveTo(plotL, gy);
      ctx.lineTo(plotR, gy);
      ctx.stroke();
      /* v1.1: 현재가 태그(높이 17px)와 ±16px 이내면 숫자를 그리지 않아 절대 겹치지 않게 함 */
      if (tagShown && Math.abs(gy - tagY) <= 16) continue;
      if (crossY !== null && Math.abs(gy - crossY) <= 14) continue;
      ctx.fillStyle = axisCol;
      ctx.textAlign = 'left';
      ctx.fillText(fmtComma(gp), plotR + 5, gy);
    }

    /* 거래량 바 */
    var bodyW = Math.max(2, Math.min(cw * 0.62, cw - 2));
    for (var v = 0; v < view.length; v++) {
      var vc = view[v];
      var upV = vc.c >= vc.o;
      var vh = maxVol > 0 ? Math.max(1, (vc.v / maxVol) * volH) : 1;
      ctx.fillStyle = upV ? pal.upSoft : pal.downSoft;
      ctx.fillRect(xOf(v) - bodyW / 2, volTop + volH - vh, bodyW, vh);
    }

    /* 캔들 */
    for (var k = 0; k < view.length; k++) {
      var c = view[k];
      var up = c.c >= c.o;
      var col = up ? pal.up : pal.down;
      var cx = Math.round(xOf(k)) + 0.5;
      var yo = yOf(c.o), yc = yOf(c.c), yh = yOf(c.h), yl = yOf(c.l);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, yh);
      ctx.lineTo(cx, yl);
      ctx.stroke();
      var top = Math.min(yo, yc), bot = Math.max(yo, yc);
      ctx.fillStyle = col;
      ctx.fillRect(cx - 0.5 - bodyW / 2, top, bodyW, Math.max(1, bot - top));
    }

    /* 이동평균선 */
    var ma5 = calcMA(candles, 5);
    var ma20 = calcMA(candles, 20);
    function drawMA(arr, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      var started = false;
      for (var m = 0; m < view.length; m++) {
        var val = arr[start + m];
        if (val == null) { started = false; continue; }
        var px = xOf(m), py = yOf(val);
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    drawMA(ma5, '#f0b90b');
    drawMA(ma20, '#a855f7');

    /* 시간 축 */
    ctx.font = '500 9.5px ' + MONO;
    ctx.fillStyle = axisCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var every = Math.max(1, Math.ceil(vis / 5));
    for (var t = 0; t < view.length; t++) {
      if ((t % every) !== 0) continue;
      var dd = new Date(view[t].t);
      var lbl = P.tf <= 15
        ? pad2(dd.getHours()) + ':' + pad2(dd.getMinutes()) + ':' + pad2(dd.getSeconds())
        : pad2(dd.getHours()) + ':' + pad2(dd.getMinutes());
      var lx = xOf(t);
      if (lx < plotL + 26 || lx > plotR - 26) continue;
      ctx.fillText(lbl, lx, h - padB / 2 + 1);
    }

    /* 현재가 라인 + 태그 */
    if (tagShown) {
      var pcol = (lastC.c >= lastC.o) ? pal.up : pal.down;
      ctx.strokeStyle = pcol;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(plotL, Math.round(py) + 0.5);
      ctx.lineTo(plotR, Math.round(py) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = pcol;
      ctx.beginPath();
      ctx.arc(xOf(view.length - 1), py, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pcol;
      roundRect(ctx, plotR + 2, tagY - 8.5, padR - 4, 17, 3.5);
      ctx.fill();
      ctx.fillStyle = '#08110d';
      ctx.font = '800 9.5px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fmtComma(price), plotR + padR / 2, tagY + 0.5);
    }

    /* 포지션 라인: 진입 / 청산 / 익절 / 손절 */
    var lastLabelY = -99;
    var self = this;
    function drawPosLine(p, color, label) {
      if (p == null || !isFinite(p)) return;
      var ly = yOf(p);
      if (ly < padT || ly > padT + priceH) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(plotL, Math.round(ly) + 0.5);
      ctx.lineTo(plotR, Math.round(ly) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '700 9px Pretendard, "Noto Sans KR", sans-serif';
      var tw = ctx.measureText(label).width + 10;
      var bx = plotL + 4;
      var by = Math.max(padT + 1, Math.min(padT + priceH - 14, ly - 7));
      if (by < lastLabelY + 15) by = lastLabelY + 15;
      if (by > padT + priceH - 14) by = padT + priceH - 14;
      lastLabelY = by;
      ctx.fillStyle = color;
      roundRect(ctx, bx, by, tw, 13, 3);
      ctx.fill();
      ctx.fillStyle = '#08110d';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + 5, by + 7);
    }
    if (P.position) {
      drawPosLine(P.position.entry, '#60a5fa', '진입');
      drawPosLine(P.liq, '#ff4d64', '청산');
      drawPosLine(P.position.tp, '#0ecb81', '익절');
      drawPosLine(P.position.sl, '#fb923c', '손절');
    }

    /* 십자선 */
    if (this.cross) {
      var cxr = Math.max(plotL, Math.min(plotR, this.cross.x));
      var cyr = Math.max(padT, Math.min(padT + priceH, this.cross.y));
      var idx = Math.floor((cxr - plotL) / cw);
      idx = Math.max(0, Math.min(view.length - 1, idx));
      var snapX = xOf(idx);
      ctx.strokeStyle = 'rgba(200,210,225,.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(Math.round(snapX) + 0.5, padT);
      ctx.lineTo(Math.round(snapX) + 0.5, padT + priceH);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(plotL, Math.round(cyr) + 0.5);
      ctx.lineTo(plotR, Math.round(cyr) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      var hp = pMax - (cyr - padT) / priceH * span;
      ctx.fillStyle = '#2a3441';
      roundRect(ctx, plotR + 2, cyr - 8, padR - 4, 16, 3);
      ctx.fill();
      ctx.fillStyle = '#eaecef';
      ctx.font = '700 9.5px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fmtComma(hp), plotR + padR / 2, cyr + 0.5);
      var hc = view[idx];
      var hd = new Date(hc.t);
      var tstr = pad2(hd.getHours()) + ':' + pad2(hd.getMinutes()) + ':' + pad2(hd.getSeconds());
      ctx.font = '500 9.5px ' + MONO;
      var ttw = ctx.measureText(tstr).width + 10;
      var tx = Math.max(plotL, Math.min(plotR - ttw, snapX - ttw / 2));
      ctx.fillStyle = '#2a3441';
      roundRect(ctx, tx, h - padB - 1, ttw, 15, 3);
      ctx.fill();
      ctx.fillStyle = '#eaecef';
      ctx.textAlign = 'center';
      ctx.fillText(tstr, tx + ttw / 2, h - padB + 6.5);
      this._emitHover(hc, hp);
    }
  };

  DK.KChart = KChart;
})();
