/* 으업비트 v1.2 — 효과음 제거: 모든 사운드는 완전 무음(no-op) 스텁입니다.
   사용자 요청("효과음 빼고")으로 Web Audio 합성 효과음을 전부 제거했습니다. */
(function () {
  'use strict';
  var DK = window.DK = window.DK || {};
  function noop() {}
  DK.Sound = {
    ctx: null, master: null, enabled: false, noiseBuf: null,
    init: noop, setEnabled: noop, tone: noop, noise: noop,
    click: noop, open: noop, close: noop, profit: noop, fanfare: noop,
    news: noop, buy: noop, liquidate: noop, bankrupt: noop, error: noop
  };
})();
