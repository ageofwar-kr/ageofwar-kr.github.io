/* 청해특별시 v1.0 — 메인 UI (헤더·탭·청해톡·시장실·청해일보·설정·지도 카드·토스트) */
(function (CH) {
  'use strict';
  var D = CH.DB;
  var App = CH.App = {};

  App.activeTab = 'sns';
  App.composerMode = 'talk';
  App.openCard = null; /* {type:'res', id} | {type:'district', id, lm} */

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(t) {
    var day = Math.floor(t / 1440) + 1, mod = t % 1440;
    return day + '일차 ' + pad2(Math.floor(mod / 60)) + ':' + pad2(Math.floor(mod % 60));
  }
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rootLabel(root) { return root === '토박이' ? '원조 청해군 토박이' : root === '신도시' ? '해천 신도시' : root === '외지' ? '외지 방문객' : root; }

  /* ================= 청해톡 포스트 카드 ================= */
  App.postCardHTML = function (p, compact) {
    var a = p.author;
    var cmts = '';
    if (p.comments && p.comments.length) {
      cmts = '<div class="post-comments">' + p.comments.map(function (c) {
        return '<div class="pcmt"><span class="pcmt-av" style="background:' + c.color + '">' + c.emoji + '</span><span class="pcmt-tx"><b>' + esc(c.u) + '</b> ' + esc(c.text) + '</span></div>';
      }).join('') + '</div>';
    }
    return '<article class="post' + (p.mayor ? ' mayor' : '') + (compact ? ' compact' : '') + '" data-pid="' + p.id + '">' +
      '<div class="post-head"><span class="avatar" style="background:' + a.color + '">' + a.emoji + '</span>' +
      '<div class="post-who"><div class="post-name">' + esc(a.name) + (p.mayor ? ' <span class="off-badge">공식</span>' : '') + '</div>' +
      '<div class="post-sub">' + esc(a.role) + ' · ' + esc(a.dist) + '</div></div>' +
      '<span class="post-time num">' + fmtTime(p.t) + '</span></div>' +
      '<div class="post-text">' + esc(p.text) + '</div>' +
      '<div class="post-foot"><span class="post-cat">#' + esc(p.cat) + '</span><span class="post-like">❤️ ' + p.likes + '</span><span class="post-cnum">💬 ' + (p.comments ? p.comments.length : 0) + '</span></div>' +
      cmts + '</article>';
  };

  /* ================= 초기화 ================= */
  App.init = function () {
    var loaded = CH.Sim.init();
    CH.Map.init($('mapStage'), $('mapCard'));
    CH.Internet.init();
    App.bindTop();
    App.bindTabs();
    App.bindMap();
    App.buildSnsPane();
    App.buildOfficePane();
    App.buildNewsPane();
    App.buildSettingsPane();
    App.subscribe();
    App.renderAll();
    if (!loaded) App.toast('🏛️', '청해특별시장님, 환영합니다! 지도를 눌러 구역을 둘러보세요.');
    /* 메인 루프 */
    var last = performance.now();
    function loop(now) {
      var dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      try {
        CH.Sim.tick(dt);
        CH.Map.frame(dt);
        CH.Internet.tickPlayer();
      } catch (e) { console.error(e); }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  };

  /* ================= 상단 바 ================= */
  App.bindTop = function () {
    Array.prototype.slice.call(document.querySelectorAll('.sp-btn')).forEach(function (b) {
      b.addEventListener('click', function () { CH.Sim.setSpeed(+b.dataset.speed); });
    });
  };
  App.renderHeader = function () {
    var s = CH.Sim.state, g = CH.Sim.gameTime();
    $('dayTxt').textContent = g.day + '일차';
    $('timeTxt').textContent = g.hhmm;
    $('wIcon').textContent = CH.Sim.weatherIcon();
    $('tempTxt').textContent = CH.Sim.curTemp() + '°';
    $('sloganTxt').textContent = s.slogan;
    $('clockChip').classList.toggle('paused', s.speed === 0);
    Array.prototype.slice.call(document.querySelectorAll('.sp-btn')).forEach(function (b) {
      b.classList.toggle('active', +b.dataset.speed === s.speed);
    });
  };
  App.renderTicker = function () {
    var news = CH.Sim.state.news.slice(0, 8);
    var track = $('tickerTrack');
    if (!news.length) { track.innerHTML = ''; return; }
    var html = news.map(function (n) { return '<span class="tk-item' + (n.urgent ? ' urgent' : '') + '">' + (n.urgent ? '🔴 ' : '') + esc(n.title) + '</span>'; }).join('<span class="tk-sep">◆</span>');
    track.innerHTML = html + '<span class="tk-sep">◆</span>' + html;
    var chars = news.reduce(function (a, n) { return a + n.title.length + 8; }, 0);
    var dur = clamp(chars * 0.34, 20, 75);
    track.style.animationDuration = dur + 's';
  };

  /* ================= 탭 ================= */
  App.bindTabs = function () {
    Array.prototype.slice.call(document.querySelectorAll('.tab')).forEach(function (b) {
      b.addEventListener('click', function () { App.switchTab(b.dataset.tab); });
    });
    $('panelBody').addEventListener('scroll', function () {
      /* 스크롤 시 아무것도 안 함(자리만 확보) */
    });
  };
  App.switchTab = function (tab) {
    App.activeTab = tab;
    Array.prototype.slice.call(document.querySelectorAll('.tab')).forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tab);
      b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false');
    });
    Array.prototype.slice.call(document.querySelectorAll('.tab-pane')).forEach(function (p) {
      p.classList.toggle('active', p.id === 'tab-' + tab);
    });
    $('panelBody').scrollTop = 0;
    if (tab === 'internet' && CH.Internet) CH.Internet.render();
    if (tab === 'office') App.refreshOfficeLive();
  };

  /* ================= 청해톡 탭 ================= */
  App.buildSnsPane = function () {
    var pane = $('tab-sns');
    pane.innerHTML =
      '<div class="composer" id="composer">' +
      '<div class="comp-head"><span class="avatar mayor-av">🏛️</span><div><div class="comp-name">청해특별시장 공식 계정 <span class="off-badge">공식</span></div><div class="comp-sub">청해톡 공지 · 청해일보 인터뷰 · 청튜브 대국민 담화</div></div></div>' +
      '<div class="comp-modes" id="compModes">' + D.MAYOR_MODES.map(function (m) { return '<button type="button" class="comp-mode' + (m.key === App.composerMode ? ' active' : '') + '" data-mode="' + m.key + '">' + m.icon + ' ' + m.label + '</button>'; }).join('') + '</div>' +
      '<textarea id="composeText" rows="2" maxlength="220" placeholder="' + esc(D.MAYOR_MODES[0].ph) + '"></textarea>' +
      '<div class="comp-foot"><span class="comp-hint" id="compHint">청해 시민 모두에게 보이는 공식 발언입니다</span><button type="button" class="comp-send" id="composeSend">' + D.MAYOR_MODES[0].btn + '</button></div>' +
      '</div>' +
      '<div class="feed-head"><span>실시간 청해톡</span><span class="feed-live"><i></i>LIVE</span></div>' +
      '<div class="feed" id="snsFeed"></div>';
    $('compModes').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]'); if (!b) return;
      App.setComposerMode(b.dataset.mode);
    });
    $('composeSend').addEventListener('click', function () {
      var ta = $('composeText');
      var ok = CH.Sim.publishMayor(App.composerMode, ta.value);
      if (ok) {
        ta.value = '';
        if (App.composerMode !== 'talk') App.switchTab('sns');
      } else App.toast('✏️', '내용을 입력해 주세요.');
    });
  };
  App.setComposerMode = function (mode) {
    App.composerMode = mode;
    var m = D.MAYOR_MODES.filter(function (x) { return x.key === mode; })[0] || D.MAYOR_MODES[0];
    Array.prototype.slice.call(document.querySelectorAll('.comp-mode')).forEach(function (b) { b.classList.toggle('active', b.dataset.mode === mode); });
    var ta = $('composeText'); if (ta) ta.placeholder = m.ph;
    var sb = $('composeSend'); if (sb) sb.textContent = m.btn;
    var hint = $('compHint');
    if (hint) hint.textContent = mode === 'talk' ? '청해 시민 모두에게 보이는 공식 발표입니다' : mode === 'interview' ? '청해일보 속보 기사로 인터뷰가 송고됩니다' : '청튜브에 담화 영상이 올라가고 시민 댓글이 달립니다';
    App.switchTab('sns');
    if (ta) ta.focus();
  };
  App.renderSns = function () {
    var feed = $('snsFeed'); if (!feed) return;
    var posts = CH.Sim.state.posts.slice(0, 40);
    feed.innerHTML = posts.map(function (p) { return App.postCardHTML(p); }).join('');
  };

  /* ================= 시장실 탭 ================= */
  App.buildOfficePane = function () {
    var pane = $('tab-office');
    var meta = D.POLICY_META;
    var togHTML = D.POLICY_GROUPS.map(function (g) {
      return '<div class="pol-group"><div class="pol-gtitle">' + g.title + '</div>' + g.keys.map(function (k) {
        var m = meta[k];
        return '<div class="pol-row" data-key="' + k + '"><span class="pol-ic">' + m.icon + '</span><div class="pol-tx"><div class="pol-name">' + m.title + '</div><div class="pol-desc">' + m.desc + '</div></div>' +
          '<button type="button" class="switch" role="switch" aria-checked="false" data-pol="' + k + '" aria-label="' + m.title + '"><i></i></button></div>';
      }).join('') + '</div>';
    }).join('');
    pane.innerHTML =
      '<div class="office-intro"><b>🏛️ 청해특별시장실</b><span>정책을 바꾸면 지표와 청해톡 여론, 교통이 즉시 반응합니다.</span></div>' +
      '<div class="metrics" id="metricsGrid"></div>' +
      '<div class="sec-title">도시 정책</div>' +
      '<div class="tax-row"><div class="tax-head"><span>💰 세율</span><b class="num" id="taxVal">15%</b></div><input type="range" id="taxRange" min="5" max="30" step="1" value="15" aria-label="세율"><div class="tax-scale"><span>5%</span><span>15% 기본</span><span>30%</span></div></div>' +
      '<div id="policyList">' + togHTML + '</div>' +
      '<div class="sec-title">시장 공식 발표</div>' +
      '<div class="mayor-quick"><button type="button" data-mq="talk">💬 청해톡 공지</button><button type="button" data-mq="interview">📰 청해일보 인터뷰</button><button type="button" data-mq="video">▶️ 유튜브 대국민 담화</button></div>' +
      '<div class="sec-title">돌발 이벤트</div>' +
      '<div class="event-grid" id="eventGrid">' + D.EVENT_ORDER.map(function (id) {
        var e = D.EVENTS[id];
        return '<button type="button" class="ev-btn ' + e.tone + '" data-ev="' + id + '"><span class="ev-ic">' + e.icon + '</span><span class="ev-tx"><b>' + e.name + '</b><small>' + e.desc + '</small></span><span class="ev-rem num" data-rem="' + id + '"></span></button>';
      }).join('') + '</div>' +
      '<div class="office-foot">이벤트·정책은 실제로 지표, 청해톡, 청해일보, 지도(열차·차량·출동 차량)에 반영됩니다.</div>';

    $('taxRange').addEventListener('input', function () {
      $('taxVal').textContent = $('taxRange').value + '%';
    });
    $('taxRange').addEventListener('change', function () { CH.Sim.setTax(+$('taxRange').value); });
    $('policyList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-pol]'); if (!b) return;
      CH.Sim.togglePolicy(b.dataset.pol);
    });
    $('eventGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ev]'); if (!b) return;
      CH.Sim.fireEvent(b.dataset.ev);
    });
    pane.querySelector('.mayor-quick').addEventListener('click', function (e) {
      var b = e.target.closest('[data-mq]'); if (!b) return;
      App.switchTab('sns');
      App.setComposerMode(b.dataset.mq);
    });
  };
  App.renderMetrics = function () {
    var s = CH.Sim.state, grid = $('metricsGrid'); if (!grid) return;
    grid.innerHTML = D.METRICS.map(function (m) {
      var v = Math.round(s.metrics[m.key]);
      var extra = '';
      if (m.key === 'congestion') extra = '<span class="m-lvl ' + (v >= 70 ? 'bad' : v >= 50 ? 'mid' : 'good') + '">' + CH.Sim.congestionLevel(v) + (CH.Sim.isRushHour(CH.Sim.gameTime().hour) ? ' · 출퇴근' : '') + '</span>';
      var warn = m.invert ? (v >= 70 ? ' bad' : v >= 50 ? ' mid' : ' good') : (v >= 65 ? ' good' : v < 45 ? ' bad' : '');
      var col = m.invert ? (v >= 70 ? '#c0392b' : v >= 50 ? '#b4552a' : '#2e9d78') : (v >= 55 ? m.color : v >= 42 ? '#d98a3f' : '#c0392b');
      return '<div class="metric' + warn + '"><div class="m-top"><span class="m-name">' + m.icon + ' ' + m.name + '</span>' + extra + '</div>' +
        '<div class="m-val num" style="color:' + col + '">' + v + '<small>' + m.unit + '</small></div>' +
        '<div class="m-bar"><i style="width:' + v + '%;background:' + col + '"></i></div></div>';
    }).join('');
  };
  App.renderPolicies = function () {
    var p = CH.Sim.state.policies;
    var tr = $('taxRange');
    if (tr && +tr.value !== p.tax) { tr.value = p.tax; }
    if ($('taxVal')) $('taxVal').textContent = p.tax + '%';
    Array.prototype.slice.call(document.querySelectorAll('[data-pol]')).forEach(function (b) {
      var on = !!p[b.dataset.pol];
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  };
  App.refreshEvents = function () {
    var s = CH.Sim.state;
    Array.prototype.slice.call(document.querySelectorAll('[data-ev]')).forEach(function (b) {
      var id = b.dataset.ev, ev = s.events[id], rem = b.querySelector('[data-rem]');
      b.classList.toggle('active', !!ev);
      if (ev) {
        var left = Math.max(0, ev.end - s.min);
        rem.textContent = Math.ceil(left / 60) + '시간';
        b.disabled = false;
      } else { rem.textContent = ''; }
    });
  };
  App.refreshOfficeLive = function () { App.renderMetrics(); App.refreshEvents(); };

  /* ================= 청해일보 탭 ================= */
  App.buildNewsPane = function () {
    $('tab-news').innerHTML =
      '<div class="news-head"><div class="news-logo">청해일보</div><div class="news-sub">청해특별시의 모든 소식을 속보와 함께</div></div>' +
      '<div class="news-list" id="newsList"></div>';
  };
  App.renderNews = function () {
    var el = $('newsList'); if (!el) return;
    var news = CH.Sim.state.news;
    if (!news.length) { el.innerHTML = '<div class="news-empty">아직 기사가 없습니다.</div>'; return; }
    el.innerHTML = news.slice(0, 35).map(function (n) {
      return '<article class="news-item' + (n.urgent ? ' urgent' : '') + '">' +
        '<div class="ni-meta"><span class="ni-chip c-' + esc(n.cat) + '">' + (n.urgent ? '속보 · ' : '') + esc(n.cat) + '</span><span class="ni-time num">' + fmtTime(n.t) + '</span></div>' +
        '<h4 class="ni-title">' + esc(n.title) + '</h4>' +
        '<div class="ni-body">' + esc(n.body) + '</div>' +
        ((n.comments && n.comments.length) ? '<div class="ni-cmts">' + n.comments.slice(0, 3).map(function (c) { return '<div class="ni-cmt"><span class="pcmt-av" style="background:' + c.color + '">' + c.emoji + '</span><span><b>' + esc(c.u) + '</b> ' + esc(c.text) + '</span></div>'; }).join('') + '</div>' : '') +
        '</article>';
    }).join('');
  };

  /* ================= 설정 탭 ================= */
  App.buildSettingsPane = function () {
    var pane = $('tab-settings');
    pane.innerHTML =
      '<div class="set-block"><div class="sec-title">🏙️ 도시 슬로건</div>' +
      '<div class="set-row"><input id="sloganInput" type="text" maxlength="40" value="' + esc(CH.Sim.state.slogan) + '" aria-label="도시 슬로건"><button type="button" class="set-btn" id="sloganBtn">적용</button></div>' +
      '<div class="set-note">상단 헤더에 바로 표시됩니다.</div></div>' +
      '<div class="set-block"><div class="sec-title">🧑‍🤝‍🧑 새 주민 추가</div>' +
      '<div class="set-grid">' +
      '<input id="resName" type="text" maxlength="12" placeholder="이름 (예: 김청해)" aria-label="주민 이름">' +
      '<input id="resRole" type="text" maxlength="24" placeholder="직업·한 줄 소개 (예: 청해항 화물차 기사)" aria-label="직업">' +
      '<select id="resDistrict" aria-label="거주 구역">' + D.DISTRICTS.map(function (d) { return '<option value="' + d.id + '">' + d.name + '</option>'; }).join('') + '</select>' +
      '<select id="resArch" aria-label="성향">' + D.ARCH_LIST.map(function (a) { return '<option value="' + a.key + '">' + a.label + '</option>'; }).join('') + '</select>' +
      '</div><button type="button" class="set-btn primary" id="resAdd">주민 추가</button>' +
      '<div class="set-note">추가한 주민은 지도에 바로 나타나 청해톡에 글을 쓰고 정책에 반응합니다.</div></div>' +
      '<div class="set-block"><div class="sec-title">💾 데이터 관리</div>' +
      '<div class="set-row"><button type="button" class="set-btn" id="btnSave">💾 지금 저장</button><button type="button" class="set-btn danger" id="btnReset">🔄 초기화</button></div>' +
      '<div class="set-note">자동 저장됩니다 (이 브라우저 localStorage에 보관). 초기화하면 저장된 도시가 처음 상태로 돌아갑니다.</div></div>' +
      '<div class="set-block about"><div class="sec-title">ℹ️ 청해특별시란?</div>' +
      '<div class="about-tx">옛 청해군이 공업도시를 거쳐 계획도시로 커난 해안 대도시. 송포구·해금구·청해구·해천구·청람구 5개 구역에서 23명의 AI 주민이 살아가며, 해성그룹과 청해제철, 청해역·해금역 철도, 청해 지하철 1호선, 청해항이 도시를 움직입니다.<br><br>당신은 <b>청해특별시장</b>입니다. 세율·조례·교통·안전·의료 정책을 결정하고, 돌발 이벤트에 대응하며, 청해톡·청해일보·청튜브로 시민과 소통하세요.</div>' +
      '<div class="about-credit">청해특별시 v1.0 · 제작 <b>드카게임즈 (Draka Games)</b><br>가상의 도시·인물·기업이며 실제 인물·단체와 무관합니다.</div></div>';

    $('sloganBtn').addEventListener('click', function () {
      if (!CH.Sim.setSlogan($('sloganInput').value)) App.toast('✏️', '슬로건을 입력해 주세요.');
    });
    $('sloganInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('sloganBtn').click(); });
    $('resAdd').addEventListener('click', function () {
      var res = CH.Sim.addResident({ name: $('resName').value, role: $('resRole').value, district: $('resDistrict').value, arch: $('resArch').value });
      if (!res.ok) { App.toast('✏️', res.msg || '이름과 직업을 입력해 주세요.'); return; }
      $('resName').value = ''; $('resRole').value = '';
    });
    $('btnSave').addEventListener('click', function () {
      if (CH.Sim.save()) App.toast('💾', '청해특별시가 저장되었습니다.');
      else App.toast('⚠️', '저장에 실패했습니다.');
    });
    $('btnReset').addEventListener('click', function () {
      App.confirm('도시를 초기화할까요?', '정책·주민·청해톡·청해일보·저장 데이터가 모두 처음 상태로 돌아갑니다.', '초기화', function () {
        CH.Sim.reset();
        CH.Map.buildTokens();
        CH.Map.clearSelection();
        CH.Map.fitAll(true);
        App.closeMapCard();
        App.renderAll();
        App.toast('🔄', '청해특별시가 초기화되었습니다.');
      });
    });
  };

  /* ================= 모달 ================= */
  App.confirm = function (title, body, okLabel, onOk) {
    var m = $('modal');
    m.innerHTML = '<div class="modal-box"><div class="modal-title">' + esc(title) + '</div><div class="modal-body">' + esc(body) + '</div>' +
      '<div class="modal-actions"><button type="button" class="set-btn" id="mCancel">취소</button><button type="button" class="set-btn danger" id="mOk">' + esc(okLabel) + '</button></div></div>';
    m.classList.add('show'); m.setAttribute('aria-hidden', 'false');
    $('mCancel').addEventListener('click', App.closeModal);
    $('mOk').addEventListener('click', function () { App.closeModal(); onOk(); });
    m.addEventListener('click', function (e) { if (e.target === m) App.closeModal(); });
  };
  App.closeModal = function () { var m = $('modal'); m.classList.remove('show'); m.setAttribute('aria-hidden', 'true'); m.innerHTML = ''; };

  /* ================= 지도 툴바·카드 ================= */
  App.bindMap = function () {
    $('zoomIn').addEventListener('click', function () { CH.Map.zoomBy(1.3); });
    $('zoomOut').addEventListener('click', function () { CH.Map.zoomBy(0.78); });
    $('zoomFit').addEventListener('click', function () { CH.Map.selectedDistrict = null; CH.Map.fitAll(); CH.Map.updatePinActive(); App.syncMapChips('all'); App.closeMapCard(); });
    $('mapChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-dist]'); if (!b) return;
      var id = b.dataset.dist;
      App.syncMapChips(id);
      if (id === 'all') { CH.Map.selectedDistrict = null; CH.Map.fitAll(); CH.Map.updatePinActive(); App.closeMapCard(); }
      else CH.Map.focusDistrict(id);
    });
    $('mapCardPanel').addEventListener('click', App.onCardClick);
    $('mapCardPanel').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'cTalkInput') $('cTalkSend').click();
    });
  };
  App.syncMapChips = function (id) {
    Array.prototype.slice.call(document.querySelectorAll('.map-chip')).forEach(function (b) { b.classList.toggle('active', b.dataset.dist === id); });
  };
  App.closeMapCard = function () {
    App.openCard = null;
    $('mapCardPanel').innerHTML = '';
    $('mapCardPanel').classList.remove('show');
  };


  function setCardSide(rightSide) {
    var p = $('mapCardPanel'); if (!p) return;
    p.classList.toggle('right', !!rightSide);
  }
  App.openDistrictCard = function (districtId, lm) {
    App.openCard = { type: 'district', id: districtId, lm: lm ? lm.id : null };
    App.renderDistrictCard();
  };
  App.renderDistrictCard = function () {
    var c = App.openCard; if (!c || c.type !== 'district') return;
    var d = D.districtById(c.id);
    var lms = D.LANDMARKS.filter(function (l) { return l.district === d.id; });
    var res = CH.Sim.residents.filter(function (r) { return D.districtAtX(r.pos.x).id === d.id; });
    var ts = CH.Sim.transitStatus();
    var sel = c.lm ? lms.filter(function (l) { return l.id === c.lm; })[0] : null;
    var subSt = D.SUBWAY.stations.filter(function (st) { return st.x >= d.x0 && st.x < d.x1; });
    var railSt = D.RAIL.stations.filter(function (st) { return st.x >= d.x0 && st.x < d.x1; });
    var html =
      '<div class="cardhead"><span class="dist-dot" style="background:' + d.color + '"></span><div class="cardhead-tx"><div class="cname">' + d.name + '</div><div class="crole">' + d.tag + '</div></div><button type="button" class="card-close" data-cardclose aria-label="닫기">✕</button></div>' +
      '<div class="cdesc">' + d.desc + '</div>' +
      '<div class="lm-chips">' + lms.map(function (l) { return '<button type="button" class="lm-chip' + (c.lm === l.id ? ' active' : '') + '" data-lm="' + l.id + '">' + l.name + '</button>'; }).join('') + '</div>' +
      (sel ? '<div class="lm-info"><b>📍 ' + sel.name + '</b><br>' + sel.desc + '</div>' : '') +
      '<div class="csec">🚇 교통 <span>' + (subSt.length ? subSt.map(function (s) { return s.name; }).join(', ') : '') + (railSt.length ? (subSt.length ? ' · ' : '') + railSt.map(function (s) { return s.name; }).join(', ') : '') + ' · 혼잡도 ' + ts.congestion + '% (' + ts.level + ')</span></div>' +
      '<div class="csec">👥 이 구역의 주민 (' + res.length + '명) <div class="res-chips">' + (res.length ? res.map(function (r) { return '<button type="button" class="res-chip" data-res="' + r.id + '" style="--rc:' + r.color + '"><span>' + r.emoji + '</span>' + esc(r.name) + '</button>'; }).join('') : '<span class="csec-dim">지금은 머무는 주민이 없습니다</span>') + '</div></div>';
    var dCx = (d.x0 + d.x1) / 2;
    setCardSide(dCx < 850);
    var p = $('mapCardPanel');
    p.innerHTML = html; p.classList.add('show');
  };

  App.openResidentCard = function (r, keepTalk) {
    App.openCard = { type: 'res', id: r.id, talk: keepTalk != null ? keepTalk : (App.openCard && App.openCard.type === 'res' && App.openCard.talk) };
    App.renderResidentCard();
  };
  App.renderResidentCard = function () {
    var c = App.openCard; if (!c || c.type !== 'res') return;
    var r = CH.Sim.resById(c.id); if (!r) { App.closeMapCard(); return; }
    var T = D.TRANSPORT[r.transport] || D.TRANSPORT.walk;
    var dist = D.districtAtX(r.pos.x);
    var mood = CH.Sim.computeMood(r);
    var distHome = D.districtById(r.district);
    var chat = r.chat.slice(-4);
    var html =
      '<div class="cardhead"><span class="avatar big" style="background:' + r.color + '">' + r.emoji + '</span><div class="cardhead-tx"><div class="cname">' + esc(r.name) + (r.custom ? ' <span class="custom-badge">신규</span>' : '') + '</div><div class="crole">' + esc(r.role) + '</div></div><button type="button" class="card-close" data-cardclose aria-label="닫기">✕</button></div>' +
      '<div class="cbadges"><span class="cb" data-live="dist">📍 ' + dist.name + '</span><span class="cb">🏠 ' + rootLabel(r.root) + ' · ' + distHome.name + '</span><span class="cb">🎂 ' + r.age + '세</span><span class="cb trans">' + T.icon + ' 주 교통수단: ' + T.label + '</span></div>' +
      '<div class="cstatus"><span id="cStatusTxt">' + r.icon + ' ' + esc(CH.Sim.statusText(r)) + '</span></div>' +
      '<div class="cmind"><span class="cmind-lbl">속마음</span><span id="cMindTxt">“' + esc(CH.Sim.innerThought(r)) + '”</span></div>' +
      '<div class="cmood"><span>기분</span><div class="moodbar"><i id="cMoodFill" style="width:' + mood + '%;background:' + (mood >= 62 ? '#2e9d78' : mood >= 40 ? '#d98a3f' : '#c0392b') + '"></i></div><b class="num" id="cMoodVal">' + mood + '</b></div>' +
      '<div class="cactions"><button type="button" class="cact talk' + (c.talk ? ' on' : '') + '" data-act="talk">💬 말 걸기</button><button type="button" class="cact grant" data-act="grant">💰 지원금</button><button type="button" class="cact warn" data-act="warn">⚠️ 경고</button></div>' +
      (c.talk ?
        '<div class="ctalkbox" id="cTalkBox">' +
        '<div class="cchat" id="cChat">' + (chat.length ? chat.map(function (m) { return '<div class="bubble ' + (m.from === 'mayor' ? 'me' : 'them') + '">' + esc(m.text) + '</div>'; }).join('') : '<div class="cchat-hint">아직 대화가 없습니다. 먼저 말을 걸어보세요.</div>') + '</div>' +
        '<div class="quick-row"><button type="button" class="q-chip" data-q="요즘 어떻게 지내세요?">요즘 어떻게 지내세요?</button><button type="button" class="q-chip" data-q="불편한 점이 있나요?">불편한 점이 있나요?</button><button type="button" class="q-chip" data-q="이번 정책 어떻게 보세요?">이번 정책 어떻게 보세요?</button></div>' +
        '<div class="ctalk-input"><input id="cTalkInput" type="text" maxlength="100" placeholder="시장님 한마디…"><button type="button" id="cTalkSend">전송</button></div>' +
        '</div>'
        : (chat.length ? '<div class="cchat mini" id="cChat">' + chat.slice(-2).map(function (m) { return '<div class="bubble ' + (m.from === 'mayor' ? 'me' : 'them') + '">' + esc(m.text) + '</div>'; }).join('') + '</div>' : '')) +
      '<div class="cbio">' + esc(r.bio) + '</div>';
    var sp = CH.Map.project(r.pos.x, r.pos.y);
    setCardSide(sp.x < CH.Map.W / 2);
    var p = $('mapCardPanel');
    p.innerHTML = html; p.classList.add('show');
    if (c.talk) { var inp = $('cTalkInput'); if (inp) inp.focus(); }
  };
  App.refreshResidentCardLive = function () {
    var c = App.openCard; if (!c || c.type !== 'res') return;
    var r = CH.Sim.resById(c.id); if (!r) return;
    var st = $('cStatusTxt'); if (st) st.textContent = r.icon + ' ' + CH.Sim.statusText(r);
    var mf = $('cMoodFill'), mv = $('cMoodVal'), mt = $('cMindTxt');
    if (mf && mv) {
      var mood = CH.Sim.computeMood(r);
      mf.style.width = mood + '%'; mf.style.background = mood >= 62 ? '#2e9d78' : mood >= 40 ? '#d98a3f' : '#c0392b';
      mv.textContent = mood;
    }
    if (mt) mt.textContent = '“' + CH.Sim.innerThought(r) + '”';
    var dl = document.querySelector('[data-live="dist"]');
    if (dl) dl.textContent = '📍 ' + D.districtAtX(r.pos.x).name;
  };
  App.onCardClick = function (e) {
    var t = e.target;
    if (t.closest('[data-cardclose]')) { CH.Map.clearSelection(); App.closeMapCard(); return; }
    var lmB = t.closest('[data-lm]');
    if (lmB) { App.openCard.lm = App.openCard.lm === lmB.dataset.lm ? null : lmB.dataset.lm; App.renderDistrictCard(); return; }
    var resB = t.closest('[data-res]');
    if (resB) { CH.Map.selectResident(resB.dataset.res); return; }
    var actB = t.closest('[data-act]');
    if (actB && App.openCard && App.openCard.type === 'res') {
      var act = actB.dataset.act, r = CH.Sim.resById(App.openCard.id);
      if (!r) return;
      if (act === 'talk') { App.openCard.talk = true; App.renderResidentCard(); return; }
      if (act === 'grant') { CH.Sim.interact(r.id, 'grant'); App.renderResidentCard(); return; }
      if (act === 'warn') { CH.Sim.interact(r.id, 'warn'); App.renderResidentCard(); return; }
    }
    var qB = t.closest('[data-q]');
    if (qB && App.openCard && App.openCard.type === 'res') {
      CH.Sim.interact(App.openCard.id, 'talk', qB.dataset.q);
      App.renderResidentCard();
      var inp = $('cTalkInput'); if (inp) inp.focus();
      return;
    }
    if (t.id === 'cTalkSend') {
      var input = $('cTalkInput');
      if (!input || !App.openCard || App.openCard.type !== 'res') return;
      var txt = input.value.trim();
      if (!txt) { App.toast('✏️', '메시지를 입력해 주세요.'); return; }
      CH.Sim.interact(App.openCard.id, 'talk', txt);
      input.value = '';
      App.renderResidentCard();
      var inp2 = $('cTalkInput'); if (inp2) inp2.focus();
    }
  };

  /* ================= 토스트 · 속보 배너 ================= */
  App.toast = function (icon, text) {
    var wrap = $('toasts'); if (!wrap) return;
    var d = document.createElement('div');
    d.className = 'toast';
    d.innerHTML = '<span>' + icon + '</span><span>' + esc(text) + '</span>';
    wrap.appendChild(d);
    while (wrap.children.length > 3) wrap.removeChild(wrap.firstChild);
    setTimeout(function () { d.classList.add('out'); setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 320); }, 2800);
  };
  App.urgentTimer = null;
  App.showUrgent = function (n) {
    var b = $('urgentBanner'); if (!b) return;
    b.innerHTML = '<span class="ub-tag">🔴 속보</span><span class="ub-tx">' + esc(n.title) + '</span>';
    b.classList.add('show');
    clearTimeout(App.urgentTimer);
    App.urgentTimer = setTimeout(function () { b.classList.remove('show'); }, 4200);
  };

  /* ================= 구독 ================= */
  App.subscribe = function () {
    CH.on('post', function () { App.renderSns(); });
    CH.on('news', function () { App.renderTicker(); App.renderNews(); });
    CH.on('urgent', function (n) { App.showUrgent(n); });
    CH.on('toast', function (t) { App.toast(t.icon, t.text); });
    CH.on('metrics', function () { App.renderHeader(); App.refreshOfficeLive(); App.refreshResidentCardLive(); });
    CH.on('clock', function () { App.renderHeader(); App.refreshResidentCardLive(); });
    CH.on('speed', function () { App.renderHeader(); });
    CH.on('weather', function () { App.renderHeader(); });
    CH.on('state', function () { App.renderHeader(); App.renderPolicies(); App.refreshEvents(); App.renderMetrics(); var si = $('sloganInput'); if (si && document.activeElement !== si) si.value = CH.Sim.state.slogan; });
    CH.on('event', function () { App.refreshEvents(); App.renderMetrics(); });
    CH.on('reset', function () { App.renderAll(); App.refreshEvents(); });
    CH.on('residents', function () { CH.Map.buildTokens(); });
    CH.on('selectdistrict', function (id) { App.syncMapChips(id); App.openDistrictCard(id); });
    CH.on('selectlandmark', function (lm) { CH.Map.focusDistrict(lm.district, true); App.syncMapChips(lm.district); App.openDistrictCard(lm.district, lm); });
    CH.on('residentsel', function (r) { App.openResidentCard(r, false); });
  };

  App.renderAll = function () {
    App.renderHeader();
    App.renderTicker();
    App.renderSns();
    App.renderMetrics();
    App.renderPolicies();
    App.refreshEvents();
    App.renderNews();
    var si = $('sloganInput'); if (si) si.value = CH.Sim.state.slogan;
  };

  document.addEventListener('DOMContentLoaded', function () { App.init(); });

})(window.CH);
