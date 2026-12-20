/* 청해특별시 v1.1 — 시장 공식 발언 모드 (청해톡 공지 · 청해일보 인터뷰) */
(function (CH) {
  'use strict';
  var D = CH.DB;

  D.MAYOR_MODES = [
    { key: 'talk', icon: '💬', label: '청해톡 공지', btn: '공고 게시', ph: '청해 시민 여러분께 드리는 공지나 생각을 적어 주세요…' },
    { key: 'interview', icon: '📰', label: '청해일보 인터뷰', btn: '인터뷰 송고', ph: '기자 질문에 답하거나 시정 철학을 밝혀 주세요…' }
  ];

})(window.CH);
