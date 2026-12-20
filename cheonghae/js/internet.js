/* 청해특별시 v1.0 — 도시 인터넷 브라우저 (청해구글 · 청튜브 · 청스타 · 청해일보 · 청해톡) */
(function (CH) {
  'use strict';
  var D = CH.DB;
  var Net = CH.Internet = {};

  Net.site = 'google';
  Net.query = '';
  Net.play = null; /* {vid, startTs, views, shown, durSec} */
  Net.ytCat = '전체';
  Net.newsCat = '전체';
  Net.openComments = {};
  Net.liked = {};

  var SITES = [
    { id: 'google', label: '청해구글', icon: '🔍', domain: 'search.cheonghae.kr' },
    { id: 'youtube', label: '청해유튜브', icon: '▶️', domain: 'ytb.cheonghae.kr' },
    { id: 'insta', label: '청해인스타', icon: '📸', domain: 'insta.cheonghae.kr' },
    { id: 'news', label: '청해일보', icon: '📰', domain: 'news.cheonghae.kr' },
    { id: 'talk', label: '청해톡', icon: '💬', domain: 'talk.cheonghae.kr' }
  ];
  var TYPE_LABEL = { district: '구역', place: '명소', company: '기업', station: '역', line: '노선', policy: '정책', traffic: '교통', resident: '주민', event: '이벤트', news: '뉴스', city: '도시' };
  var KIND_KW = {
    hospital: '병원 의료 응급실 구급차 응급 건강', fire: '소방서 소방관 소방차 화재 119 특수소방대 재난', police: '경찰 경찰서 지구대 치안 순찰차',
    school: '학교 초등학교 고등학교 교육', library: '도서관 책 독서 공부', water: '상수도 정수장 물 수돗물', power: '전력 변전소 전기 정전 발전',
    lighthouse: '등대 바다 관광', fishmarket: '어시장 시장 어부 회', harbor: '항구 항만 크레인 컨테이너', station: '기차역 철도 화물', station_main: '기차역 철도 KTX 관문',
    steel: '제철 제철소 철강 고로 용광로 청해제철', factory: '공단 공장 산업', shipyard: '조선소 배 해성', cityhall: '시청 시장 행정', court: '법원', plaza: '광장 집회',
    hq: '해성그룹 본사 재벌', towers: '금융 마천루', apartments: '아파트 집값', park: '공원', mall: '상가 쇼핑', university: '대학교 청해대', startup: '스타트업 창업', cafes: '카페 카페거리', observatory: '전망대'
  };
  var POLICY_KW = {
    curfew: '야간 통행금지 밤 치안', crackdown: '바가지 단속 조례 가격표 송포', env: '환경규제 공단 배출 해금구', freeTransit: '대중교통 무료화 버스 지하철 무료',
    busMore: '시내버스 증차 버스', policeMore: '치안 경찰 증원 순찰차', fireBudget: '소방 재난 예산 특수소방대', healthMore: '공공의료 의료 병원 응급실'
  };

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmtViews(n) { return n >= 10000 ? (n / 10000).toFixed(1) + '만회' : Math.round(n).toLocaleString() + '회'; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function timeOf(t) {
    var day = Math.floor(t / 1440) + 1, mod = t % 1440;
    return day + '일차 ' + pad2(Math.floor(mod / 60)) + ':' + pad2(Math.floor(mod % 60));
  }
  function relTime(t) { return timeOf(t); }

  /* ---------- 초기화 ---------- */
  Net.init = function () {
    Net.view = document.getElementById('brwView');
    Net.urlInput = document.getElementById('brwUrl');
    Net.tabBtns = Array.prototype.slice.call(document.querySelectorAll('.brw-tab'));
    Net.tabBtns.forEach(function (b) {
      b.addEventListener('click', function () { Net.switchSite(b.dataset.site); });
    });
    var back = document.getElementById('brwBack');
    if (back) back.addEventListener('click', function () {
      if (Net.site === 'youtube' && Net.play) { Net.closeVideo(); return; }
      if (Net.site !== 'google') { Net.switchSite('google'); return; }
      CH.emit('toast', { icon: '🌐', text: '이미 청해구글 홈입니다' });
    });
    var ref = document.getElementById('brwRefresh');
    if (ref) ref.addEventListener('click', function () {
      if (Net.site === 'google' && Net.query) Net.runSearch(Net.query);
      else Net.render();
      CH.emit('toast', { icon: '↻', text: '새로고침했습니다' });
    });
    Net.urlInput.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var v = Net.urlInput.value.trim();
      if (!v) return;
      var low = v.toLowerCase();
      if (/youtube|ytb|유튜브|청튜브/.test(low)) { Net.switchSite('youtube'); return; }
      if (/insta|인스타|청스타/.test(low)) { Net.switchSite('insta'); return; }
      if (/news|일보/.test(low)) { Net.switchSite('news'); return; }
      if (/talk|톡/.test(low)) { Net.switchSite('talk'); return; }
      if (/search|google|구글/.test(low)) { Net.switchSite('google'); return; }
      Net.site = 'google'; Net.query = v; Net.updateChrome(); Net.render();
    });
    Net.urlInput.addEventListener('focus', function () { Net.urlInput.select(); });
    Net.view.addEventListener('click', Net.onViewClick);
    Net.view.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'ggInput') {
        Net.runSearch(e.target.value);
      }
    });
    /* 이벤트 구독 */
    CH.on('post', function () { if (Net.site === 'talk') Net.render(); });
    CH.on('news', function () { if (Net.site === 'news') Net.render(); });
    CH.on('insta', function () { if (Net.site === 'insta') Net.render(); });
    CH.on('video', function () { if (Net.site === 'youtube' && !Net.play) Net.render(); });
    CH.on('state', function () { if (Net.site === 'google' && Net.query) { /* 결과는 수동 검색 시 갱신 */ } });
    CH.on('reset', function () { Net.play = null; Net.query = ''; Net.talkDraft = ''; Net.render(); });
    Net.switchSite('google');
  };

  Net.switchSite = function (site) {
    if (Net.play && site !== 'youtube') Net.play = null;
    Net.site = site;
    if (site === 'youtube') Net.ytCat = '전체';
    Net.updateChrome();
    Net.render();
  };
  Net.updateChrome = function () {
    Net.tabBtns.forEach(function (b) { b.classList.toggle('active', b.dataset.site === Net.site); });
    var site = SITES.filter(function (s) { return s.id === Net.site; })[0];
    if (Net.urlInput) Net.urlInput.value = 'https://' + site.domain + (Net.site === 'google' && Net.query ? '/search?q=' + Net.query : '');
    var lock = document.getElementById('brwLock');
    if (lock) lock.textContent = '🔒';
  };
  Net.runSearch = function (q) {
    Net.query = (q || '').trim();
    Net.site = 'google';
    Net.updateChrome();
    Net.render();
  };

  Net.render = function () {
    if (!Net.view) return;
    if (Net.site === 'google') Net.renderGoogle();
    else if (Net.site === 'youtube') Net.renderYoutube();
    else if (Net.site === 'insta') Net.renderInsta();
    else if (Net.site === 'news') Net.renderNews();
    else if (Net.site === 'talk') Net.renderTalk();
  };

  /* ================= 청해구글 ================= */
  Net.buildIndex = function () {
    var S = CH.Sim, st = S.state, ctx = S.vctx(), idx = [];
    var evNames = S.activeEvents().map(function (e) { return D.EVENTS[e].name; });
    /* 구역 */
    D.DISTRICTS.forEach(function (d) {
      var lms = D.LANDMARKS.filter(function (l) { return l.district === d.id; }).map(function (l) { return l.name; });
      var resN = S.residents.filter(function (r) { return D.districtAtX(r.pos.x).id === d.id; }).length;
      idx.push({ type: 'district', icon: '📍', color: d.color, title: d.name, path: '/district/' + d.id,
        snippet: d.desc + ' 주요 명소: ' + lms.join(', ') + '. 현재 이 구역에 머무는 주민 ' + resN + '명.',
        kw: [d.name, d.en, d.tag, d.id, '구역', '지역', d.desc].join(' ') });
    });
    /* 랜드마크·공공시설 */
    D.LANDMARKS.forEach(function (l) {
      var d = D.districtById(l.district);
      idx.push({ type: 'place', icon: (l.kind === 'hospital' ? '🏥' : l.kind === 'fire' ? '🚒' : l.kind === 'police' ? '🚓' : l.kind === 'school' ? '🏫' : l.kind === 'library' ? '📚' : l.kind === 'steel' ? '🏭' : l.kind === 'water' ? '🚰' : l.kind === 'power' ? '⚡' : l.kind === 'harbor' ? '⚓' : l.kind === 'station' || l.kind === 'station_main' ? '🚉' : '📍'),
        color: d.color, title: l.name, path: '/place/' + l.id,
        snippet: l.desc + ' (' + d.name + ')',
        kw: [l.name, d.name, l.desc, KIND_KW[l.kind] || ''].join(' ') });
    });
    /* 기업 */
    var hs = D.COMPANIES.haesung, stl = D.COMPANIES.steel;
    var hsDyn = st.events.factory ? ' 현재 해금구 신공장 투자 발표로 주목받고 있다.' : '';
    var stlDyn = st.events.steel_boost ? ' 현재 생산량 증가로 고로를 24시간 풀가동 중이다.' : st.events.steel_strike ? ' 현재 임금 협상 결렬로 노조가 파업 중이다.' : ' 현재 고로 가동률 90%대를 유지하고 있다.';
    idx.push({ type: 'company', icon: hs.emoji, color: hs.color, title: hs.name + ' (해성그룹)', path: '/company/haesung', snippet: hs.desc + hsDyn, kw: [hs.name, hs.tags.join(' '), hs.desc, '해성'].join(' ') });
    idx.push({ type: 'company', icon: stl.emoji, color: stl.color, title: stl.name + ' (청해제철)', path: '/company/steel', snippet: stl.desc + stlDyn, kw: [stl.name, stl.tags.join(' '), stl.desc, '제철소 종합제철소 고로'].join(' ') });
    /* 철도역 */
    D.RAIL.stations.forEach(function (stn) {
      var ts = S.transitStatus();
      idx.push({ type: 'station', icon: '🚉', color: '#1f3d66', title: stn.name + (stn.sub ? ' (' + stn.sub + ')' : ''), path: '/station/' + stn.id,
        snippet: (stn.id === 'cheonghae' ? '청해특별시의 관문 기차역. 청해 지하철 1호선과 환승되는 역이다. ' : '여객·화물 겸용 철도역. 해성그룹 화물열차와 청해제철 철광석·석탄 원료 화차가 이곳에 선다. ') + '운행: ' + ts.railLine + ' · ' + ts.rail + '.',
        kw: [stn.name, stn.sub || '', '기차역 철도 KTX 여객 화물 환승', ts.railLine].join(' ') });
    });
    /* 지하철 1호선 */
    var ts2 = S.transitStatus();
    idx.push({ type: 'line', icon: '🚇', color: D.SUBWAY.color, title: D.SUBWAY.name, path: '/subway/line1',
      snippet: '송포역 ↔ 청해항역 ↔ 청해역(환승) ↔ 해천중앙역 ↔ 청람대역을 가로 해안을 따라 관통하는 노선. 현재 ' + ts2.subway + '. ' + (st.policies.freeTransit ? '대중교통 무료화 정책으로 무료 운행 중이다.' : ''),
      kw: ['지하철 1호선 지하철1호선 전철 지하철 송포역 청해항역 청해역 해천중앙역 청람대역 노선 교통', ts2.subway].join(' ') });
    idx.push({ type: 'line', icon: '🚆', color: '#31558c', title: '청해 철도 (여객·화물)', path: '/rail/main',
      snippet: '청해역과 해금역(청해항화물역)을 잇는 철도. KTX 청해호 여객열차, 해성그룹 화물열차, 청해제철 원료 화물열차가 오간다. ' + ts2.rail + '.',
      kw: ['철도 기차 선로 화물열차 여객열차 해성그룹 청해제철 원료 철광석 석탄 해금역 청해역 KTX 청해호', ts2.railLine].join(' ') });
    /* 정책 */
    idx.push({ type: 'policy', icon: '💰', color: '#b4552a', title: '세율 정책 (현재 ' + st.policies.tax + '%)', path: '/policy/tax',
      snippet: '청해특별시 세율은 현재 ' + st.policies.tax + '%다. ' + (st.policies.tax > 15 ? '높은 세율로 경제·지지율에 부담을 주고 있다.' : st.policies.tax < 15 ? '낮은 세율로 시민·자영업자 부담이 줄었다.' : '기본 세율이다.'),
      kw: ['세율 세금 조세 감세 증세 재정 정책 ' + st.policies.tax].join(' ') });
    Object.keys(D.POLICY_META).forEach(function (k) {
      var m = D.POLICY_META[k], on = !!st.policies[k];
      idx.push({ type: 'policy', icon: m.icon, color: '#3c66ad', title: m.title + ' (' + (on ? '시행 중' : '미시행') + ')', path: '/policy/' + k,
        snippet: m.desc + '. 현재 ' + (on ? '시행 중이다.' : '시행되지 않고 있다.'),
        kw: [m.title, m.desc, POLICY_KW[k] || '', on ? '시행중' : ''].join(' ') });
    });
    /* 교통 혼잡도 */
    idx.push({ type: 'traffic', icon: '🚦', color: '#b4552a', title: '실시간 교통 혼잡도 ' + ts2.congestion + '% (' + ts2.level + ')', path: '/traffic',
      snippet: '해안대로·청해대로·지하철 1호선·시내버스·택시 운행 현황. 현재 혼잡도 ' + ts2.congestion + '%로 ' + ts2.level + ' 상태다. 지하철 1호선: ' + ts2.subway + '. ' + (st.policies.freeTransit ? '대중교통 무료화 시행 중. ' : '') + (st.policies.busMore ? '시내버스 증차 시행 중. ' : ''),
      kw: ['교통 혼잡도 정체 해안대로 청해대로 버스 지하철 택시 출근 러시아워 교통량 ' + ts2.level].join(' ') });
    /* 시장 */
    idx.push({ type: 'city', icon: '🏛️', color: '#1c4e80', title: '청해특별시장 · 청해특별시', path: '/mayor',
      snippet: '청해특별시 슬로건: "' + st.slogan + '". 지지율 ' + Math.round(st.metrics.approval) + '% · 경제 ' + Math.round(st.metrics.economy) + ' · 치안 ' + Math.round(st.metrics.safety) + ' · 행복 ' + Math.round(st.metrics.happiness) + ' · 의료·건강 ' + Math.round(st.metrics.health) + '.',
      kw: ['청해특별시장 시장 시장님 정책 공약 지지율 슬로건 시정', st.slogan].join(' ') });
    /* 주민 (커스텀 포함) */
    S.residents.forEach(function (r) {
      var tr = (D.TRANSPORT[r.transport] || D.TRANSPORT.walk).label;
      idx.push({ type: 'resident', icon: r.emoji, color: r.color, title: r.name + ' — ' + r.role, path: '/citizen/' + r.id,
        snippet: r.bio + ' 거주·활동: ' + D.districtAtX(r.pos.x).name + ' · 주 이용 교통수단: ' + tr + ' · 성향: ' + (D.ARCH_LABEL[r.arch] || '시민') + ' · 현재 상태: ' + S.statusText(r),
        kw: [r.name, r.role, r.district, D.districtById(r.district).name, D.ARCH_LABEL[r.arch] || '', r.root, r.bio, tr].join(' ') });
    });
    /* 진행 중 이벤트 */
    S.activeEvents().forEach(function (e) {
      var def = D.EVENTS[e];
      idx.push({ type: 'event', icon: def.icon, color: def.tone === 'bad' ? '#b91c1c' : '#15803d', title: def.name + ' 진행 중', path: '/event/' + e,
        snippet: def.desc + ' (돌발 이벤트)', kw: [def.name, def.desc].join(' ') });
    });
    /* 뉴스 */
    st.news.slice(0, 25).forEach(function (n) {
      idx.push({ type: 'news', icon: '📰', color: '#334155', title: n.title, path: '/news/' + n.id,
        snippet: n.body, kw: [n.title, n.body, n.cat].join(' ') });
    });
    return idx;
  };

  var GG_CHIPS = ['송포구', '해천구', '청해제철', '해성그룹', '청해역', '해금역', '지하철 1호선', '교통 혼잡도', '태풍', '청해의료원', '청해소방서', '청해특별시장'];
  Net.renderGoogle = function () {
    var q = Net.query;
    var html = '<div class="gg">' +
      '<div class="gg-top"><div class="gg-logo"><span class="gg-cheong">청해</span><span class="gg-google">구글</span></div>' +
      '<div class="gg-search"><input id="ggInput" type="text" placeholder="청해특별시의 모든 것을 검색하세요" value="' + esc(q) + '" autocomplete="off"><button type="button" id="ggGo">검색</button></div>' +
      '<div class="gg-chips">' + GG_CHIPS.map(function (c) { return '<button type="button" class="gg-chip" data-ggq="' + c + '">' + c + '</button>'; }).join('') + '</div></div>';
    if (!q) {
      html += '<div class="gg-home">' +
        '<div class="gg-home-t">실시간 인기 검색어</div>' +
        '<div class="gg-trend">' + ['송포구', '해천구', '청해제철', '해성그룹', '청해역', '지하철 1호선', '교통 혼잡도', '청해특별시장'].map(function (c, i) { return '<button type="button" class="gg-trend-item" data-ggq="' + c + '"><b>' + (i + 1) + '</b> ' + c + '</button>'; }).join('') + '</div>' +
        '<div class="gg-home-t">청해특별시 바로가기</div>' +
        '<div class="gg-quick">' + D.DISTRICTS.map(function (d) { return '<button type="button" class="gg-quick-card" data-ggq="' + d.name + '" style="--dc:' + d.color + '"><b>' + d.name + '</b><span>' + d.tag + '</span></button>'; }).join('') + '</div>' +
        '<div class="gg-note">검색창에 구역·명소·기업·역·정책·주민 이름·사건을 입력해 보세요.</div></div>';
    } else {
      var t0 = performance.now();
      var idx = Net.buildIndex();
      var tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
      var scored = [];
      idx.forEach(function (it) {
        var title = it.title.toLowerCase(), kw = it.kw.toLowerCase(), sn = it.snippet.toLowerCase();
        var sc = 0;
        if (title === q.toLowerCase()) sc += 20;
        if (title.indexOf(q.toLowerCase()) !== -1) sc += 12;
        tokens.forEach(function (tk) {
          if (title.indexOf(tk) !== -1) sc += 5;
          if (kw.indexOf(tk) !== -1) sc += 4;
          if (sn.indexOf(tk) !== -1) sc += 2;
        });
        if (tokens.length > 1) { var all = tokens.every(function (tk) { return (title + ' ' + kw + ' ' + sn).indexOf(tk) !== -1; }); if (all) sc += 3; }
        if (sc > 0) { it._sc = sc; scored.push(it); }
      });
      scored.sort(function (a, b) { return b._sc - a._sc; });
      var top = scored.slice(0, 10);
      var ms = Math.max(1, Math.round(performance.now() - t0));
      html += '<div class="gg-results-head">' + (q ? '"' + esc(q) + '" 검색결과 약 ' + scored.length + '건 (' + (ms / 1000).toFixed(2) + '초)' : '') + '</div>';
      if (!top.length) {
        html += '<div class="gg-empty">검색 결과가 없습니다.<br><span>다른 키워드로 검색해 보세요. 예: 송포구 · 청해제철 · 청해역 · 태풍 · 교통 혼잡도</span></div>';
      } else {
        html += '<div class="gg-list">' + top.map(function (it) {
          return '<div class="gg-res"><div class="gg-res-head"><span class="gg-ic" style="background:' + it.color + '22;color:' + it.color + '">' + it.icon + '</span>' +
            '<div class="gg-res-main"><div class="gg-path">cheonghae.kr' + esc(it.path) + '</div><div class="gg-title">' + Net.hl(it.title, tokens) + '</div></div>' +
            '<span class="gg-type">' + (TYPE_LABEL[it.type] || it.type) + '</span></div>' +
            '<div class="gg-snip">' + Net.hl(it.snippet, tokens) + '</div></div>';
        }).join('') + '</div>';
      }
    }
    html += '</div>';
    Net.view.innerHTML = html;
    var go = document.getElementById('ggGo');
    if (go) go.addEventListener('click', function () { var inp = document.getElementById('ggInput'); Net.runSearch(inp ? inp.value : ''); });
    if (Net.urlInput) Net.urlInput.value = 'https://search.cheonghae.kr' + (q ? '/search?q=' + q : '');
  };
  Net.hl = function (text, tokens) {
    var s = esc(text);
    tokens.forEach(function (tk) {
      if (tk.length < 1) return;
      try {
        var re = new RegExp('(' + tk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
        s = s.replace(re, '<mark>$1</mark>');
      } catch (e) { }
    });
    return s;
  };

  /* ================= 청튜브 ================= */
  Net.renderYoutube = function () {
    if (Net.play) { Net.renderPlayer(); return; }
    var cats = ['전체', '인기', '먹방', '브이로그', '집값', '축제', '시사', '교통', '여행', '감성'];
    var vids = CH.Sim.state.videos.slice();
    if (Net.ytCat === '인기') vids.sort(function (a, b) { return b.views - a.views; });
    else if (Net.ytCat !== '전체') vids = vids.filter(function (v) { return v.cat === Net.ytCat; });
    var html = '<div class="yt">' +
      '<div class="yt-head"><span class="yt-logo"><span class="yt-play">▶</span>청튜브</span>' +
      '<span class="yt-count">영상 ' + CH.Sim.state.videos.length + '개</span></div>' +
      '<div class="yt-cats">' + cats.map(function (c) { return '<button type="button" class="yt-cat' + (c === Net.ytCat ? ' active' : '') + '" data-ytcat="' + c + '">' + c + '</button>'; }).join('') + '</div>' +
      '<div class="yt-list">' + vids.map(function (v) {
        var g = 'linear-gradient(135deg,' + v.grad.join(',') + ')';
        return '<button type="button" class="yt-card" data-vid="' + v.id + '">' +
          '<span class="yt-thumb" style="background:' + g + '"><span class="yt-thumb-emoji">' + v.emoji + '</span><span class="yt-dur">' + esc(v.dur) + '</span>' + (v.views >= 200000 ? '<span class="yt-hot">HOT</span>' : '') + '</span>' +
          '<span class="yt-info"><span class="yt-title">' + esc(v.title) + '</span>' +
          '<span class="yt-meta">' + esc(v.channel) + '</span>' +
          '<span class="yt-meta">' + fmtViews(v.views) + ' · ' + (v.added ? '방금 추가' : '인기') + '</span></span></button>';
      }).join('') + '</div></div>';
    Net.view.innerHTML = html;
    if (Net.urlInput) Net.urlInput.value = 'https://ytb.cheonghae.kr';
  };
  Net.findVideo = function (id) { var vs = CH.Sim.state.videos; for (var i = 0; i < vs.length; i++) if (vs[i].id === id) return vs[i]; return null; };
  Net.playVideo = function (id) {
    var v = Net.findVideo(id);
    if (!v) return;
    var parts = String(v.dur).split(':');
    var durSec = (+parts[0]) * 60 + (+(parts[1] || 0));
    Net.play = { vid: id, startTs: performance.now(), views: v.views, shown: 0, durSec: durSec, commentIdx: 0, commentTimer: 0 };
    Net.renderPlayer();
  };
  Net.closeVideo = function () { Net.play = null; Net.renderYoutube(); };
  Net.renderPlayer = function () {
    var v = Net.findVideo(Net.play.vid);
    if (!v) { Net.closeVideo(); return; }
    var g = 'linear-gradient(135deg,' + v.grad.join(',') + ')';
    var html = '<div class="ytp">' +
      '<div class="ytp-stage" style="background:' + g + '" id="ytpStage">' +
      '<span class="ytp-emoji">' + v.emoji + '</span>' +
      '<span class="ytp-live" id="ytpLive"><i></i>재생 중</span>' +
      '<span class="ytp-dur">' + esc(v.dur) + '</span>' +
      '<div class="ytp-bar"><div class="ytp-fill" id="ytpFill"></div></div>' +
      '<div class="ytp-ctrl"><button type="button" id="ytpToggle" class="ytp-btn">⏸</button><span id="ytpTime" class="ytp-time">00:00 / ' + esc(v.dur) + '</span></div>' +
      '</div>' +
      '<div class="ytp-info"><div class="ytp-title">' + esc(v.title) + '</div>' +
      '<div class="ytp-meta"><span class="ytp-ch">' + esc(v.channel) + '</span> · 조회수 <b id="ytpViews">' + fmtViews(Net.play.views) + '</b></div>' +
      '<div class="ytp-actions"><button type="button" class="ytp-act" id="ytpLike">👍 좋아요 <b>' + fmtViews(v.views * 0.08) + '</b></button><button type="button" class="ytp-act" id="ytpBack">← 목록으로</button></div>' +
      '<div class="ytp-desc">' + esc(v.desc) + '</div>' +
      '<div class="ytp-tags">' + (v.tags || []).map(function (t) { return '<span>#' + esc(t) + '</span>'; }).join('') + '</div></div>' +
      '<div class="ytp-comments-head">💬 실시간 시청자 댓글 <span id="ytpCmtCount">0</span></div>' +
      '<div class="ytp-comments" id="ytpComments"></div>' +
      '</div>';
    Net.view.innerHTML = html;
    var back = document.getElementById('ytpBack'); if (back) back.addEventListener('click', Net.closeVideo);
    var like = document.getElementById('ytpLike');
    if (like) like.addEventListener('click', function () { like.classList.toggle('on'); like.style.color = like.classList.contains('on') ? '#e04848' : ''; });
    var tog = document.getElementById('ytpToggle');
    if (tog) tog.addEventListener('click', function () {
      Net.play.paused = !Net.play.paused;
      tog.textContent = Net.play.paused ? '▶' : '⏸';
      var lv = document.getElementById('ytpLive');
      if (lv) { lv.classList.toggle('paused', Net.play.paused); lv.innerHTML = '<i></i>' + (Net.play.paused ? '일시정지' : '재생 중'); }
    });
    if (Net.urlInput) Net.urlInput.value = 'https://ytb.cheonghae.kr/watch?v=' + v.id;
    Net.play.shown = 0; Net.play.lastTs = performance.now(); Net.play.paused = false;
    Net.appendPlayerComments(true);
  };
  Net.appendPlayerComments = function (reset) {
    var pl = Net.play; if (!pl) return;
    var v = Net.findVideo(pl.vid); if (!v) return;
    var box = document.getElementById('ytpComments'); if (!box) return;
    var pool = v.comments || [];
    while (pl.shown < pool.length) {
      var c = pool[pl.shown];
      var d = document.createElement('div');
      d.className = 'ytp-cmt';
      d.innerHTML = '<span class="ytp-cmt-u">' + esc(c.u) + '</span> <span class="ytp-cmt-t">' + esc(c.t) + '</span><div>' + esc(c.text) + '</div>';
      box.appendChild(d);
      pl.shown++;
      if (pl.shown <= 4) break;
    }
    var cnt = document.getElementById('ytpCmtCount');
    if (cnt) cnt.textContent = String(pl.shown);
    box.scrollTop = box.scrollHeight;
  };
  Net.tickPlayer = function () {
    var pl = Net.play;
    if (!pl || Net.site !== 'youtube') return;
    var now = performance.now();
    var dt = Math.min(2, (now - pl.lastTs) / 1000);
    pl.lastTs = now;
    if (!pl.paused) {
      var v = Net.findVideo(pl.vid); if (!v) return;
      var speed = CH.Sim.state.speed || 1;
      pl.views += dt * (3 + Math.random() * 6) * (1 + speed * 0.4);
      v.views = Math.max(v.views, Math.round(pl.views));
      var el = (now - pl.startTs) / 1000;
      var pct = Math.min(100, (el / Math.max(30, pl.durSec)) * 100);
      var f = document.getElementById('ytpFill'); if (f) f.style.width = pct.toFixed(1) + '%';
      var tv = document.getElementById('ytpViews'); if (tv) tv.textContent = fmtViews(pl.views);
      var tm = document.getElementById('ytpTime');
      if (tm) {
        var cur = Math.floor(el % Math.max(30, pl.durSec));
        tm.textContent = pad2(Math.floor(cur / 60)) + ':' + pad2(cur % 60) + ' / ' + v.dur;
      }
      pl.commentTimer += dt;
      if (pl.commentTimer > 1.6) {
        pl.commentTimer = 0;
        var box = document.getElementById('ytpComments');
        if (box) {
          var pool = D.YT_COMMENTS[v.cat] || D.YT_COMMENTS.generic;
          var users = ['청해시민A', '파도소리', '해금구민', '파란하늘', '청람청년', '등대수호자', '출근길'];
          var d = document.createElement('div');
          d.className = 'ytp-cmt fresh';
          d.innerHTML = '<span class="ytp-cmt-u">' + users[Math.floor(Math.random() * users.length)] + '</span> <span class="ytp-cmt-t">방금</span><div>' + esc(pool[Math.floor(Math.random() * pool.length)]) + '</div>';
          box.appendChild(d);
          if (box.children.length > 40) box.removeChild(box.firstChild);
          box.scrollTop = box.scrollHeight;
          pl.shown++;
          var cnt = document.getElementById('ytpCmtCount'); if (cnt) cnt.textContent = String(pl.shown);
        }
      }
    }
    /* 처음 코멘트 순차 노출 */
    if (pl._revealT == null) pl._revealT = 0;
    pl._revealT += dt;
    if (pl._revealT > 1.4) {
      pl._revealT = 0;
      var v2 = Net.findVideo(pl.vid);
      var box2 = document.getElementById('ytpComments');
      if (v2 && box2 && pl.shown < (v2.comments || []).length) {
        var c = v2.comments[pl.shown];
        var dd = document.createElement('div'); dd.className = 'ytp-cmt fresh';
        dd.innerHTML = '<span class="ytp-cmt-u">' + esc(c.u) + '</span> <span class="ytp-cmt-t">' + esc(c.t) + '</span><div>' + esc(c.text) + '</div>';
        box2.appendChild(dd); box2.scrollTop = box2.scrollHeight; pl.shown++;
        var cnt2 = document.getElementById('ytpCmtCount'); if (cnt2) cnt2.textContent = String(pl.shown);
      }
    }
  };

  /* ================= 청스타 (인스타) ================= */
  function authorOf(authorId) {
    if (!authorId) return { name: '청해특별시 공식', emoji: '🏛️', color: D.MAYOR.color };
    var r = CH.Sim.resById(authorId);
    if (r) return { name: r.name, emoji: r.emoji, color: r.color, role: r.role };
    r = CH.Sim.residents.filter(function (x) { return x.arch === authorId; })[0];
    if (r) return { name: r.name, emoji: r.emoji, color: r.color, role: r.role };
    return { name: D.ARCH_LABEL[authorId] || '청해 시민', emoji: authorId === 'firefighter' ? '🚒' : '🙂', color: '#4d6d8f' };
  }
  Net.renderInsta = function () {
    var posts = CH.Sim.state.insta;
    var html = '<div class="ins">' +
      '<div class="ins-head"><span class="ins-logo">청스타</span><span class="ins-sub">청해의 오늘을 담다</span><span class="ins-count">' + posts.length + ' 게시물</span></div>' +
      '<div class="ins-grid">' + posts.map(function (p) {
        var a = authorOf(p.authorId);
        if (p.authorId == null && p.authorName) a = { name: p.authorName, emoji: '📷', color: '#4d6d8f' };
        var liked = !!p.liked;
        var g = 'linear-gradient(145deg,' + p.grad.join(',') + ')';
        var open = !!Net.openComments[p.id];
        return '<div class="ins-card" data-iid="' + p.id + '">' +
          '<div class="ins-media" style="background:' + g + '"><span class="ins-emoji">' + p.emoji + '</span><span class="ins-shine"></span></div>' +
          '<div class="ins-body">' +
          '<div class="ins-author"><span class="ins-av" style="background:' + a.color + '">' + (a.emoji || '🙂') + '</span><span class="ins-name">' + esc(a.name) + '</span></div>' +
          '<div class="ins-actions"><button type="button" class="ins-like' + (liked ? ' on' : '') + '" data-like="' + p.id + '">' + (liked ? '❤️' : '🤍') + ' <b>' + (p.likes + (liked ? 1 : 0)) + '</b></button>' +
          '<button type="button" class="ins-cbtn" data-cmt="' + p.id + '">💬 ' + p.comments.length + '</button></div>' +
          '<div class="ins-cap">' + esc(p.caption) + '</div>' +
          '<div class="ins-tags">' + esc(p.tags) + '</div>' +
          (open ? '<div class="ins-cmts">' + p.comments.map(function (c) { return '<div class="ins-cmt"><b>' + esc(c.u) + '</b> ' + esc(c.text) + '</div>'; }).join('') + '</div>' : '') +
          '</div></div>';
      }).join('') + '</div></div>';
    Net.view.innerHTML = html;
    if (Net.urlInput) Net.urlInput.value = 'https://insta.cheonghae.kr';
  };

  /* ================= 청해일보 (뉴스 사이트) ================= */
  Net.renderNews = function () {
    var cats = ['전체', '속보', '정치', '경제', '사회', '교통', '문화', '날씨'];
    var list = CH.Sim.state.news.slice();
    if (Net.newsCat === '속보') list = list.filter(function (n) { return n.urgent; });
    else if (Net.newsCat !== '전체') list = list.filter(function (n) { return n.cat === Net.newsCat; });
    var g = CH.Sim.gameTime();
    var html = '<div class="nw">' +
      '<div class="nw-mast"><div class="nw-logo">청해일보</div><div class="nw-date">' + g.day + '일차 ' + g.hhmm + ' · 청해특별시</div></div>' +
      '<div class="nw-cats">' + cats.map(function (c) { return '<button type="button" class="nw-cat' + (c === Net.newsCat ? ' active' : '') + '" data-nwcat="' + c + '">' + c + '</button>'; }).join('') + '</div>' +
      (list.length ? list.slice(0, 25).map(function (n) {
        return '<article class="nw-item' + (n.urgent ? ' urgent' : '') + '">' +
          '<div class="nw-meta"><span class="nw-chip c-' + esc(n.cat) + '">' + (n.urgent ? '속보 · ' : '') + esc(n.cat) + '</span><span class="nw-time">' + relTime(n.t) + '</span></div>' +
          '<h4 class="nw-title">' + esc(n.title) + '</h4>' +
          '<div class="nw-body">' + esc(n.body) + '</div>' +
          '<div class="nw-cmts">' + (n.comments || []).slice(0, 3).map(function (c) { return '<div class="nw-cmt"><span>' + c.emoji + '</span><b>' + esc(c.u) + '</b> ' + esc(c.text) + '</div>'; }).join('') + '</div>' +
          '</article>';
      }).join('') : '<div class="nw-empty">해당 분류의 기사가 없습니다.</div>') +
      '</div>';
    Net.view.innerHTML = html;
    if (Net.urlInput) Net.urlInput.value = 'https://news.cheonghae.kr';
  };

  /* ================= 청해톡 (인터넷 사이트) ================= */
  Net.renderTalk = function () {
    var posts = CH.Sim.state.posts.slice(0, 25);
    var html = '<div class="tk">' +
      '<div class="tk-head"><span class="tk-logo">청해톡</span><span class="tk-sub">실시간 시민 타임라인</span></div>' +
      '<div class="tk-compose"><span class="tk-mayor-av">🏛️</span><div class="tk-compose-in"><input id="tkInput" type="text" placeholder="청해특별시장 공식 계정으로 글 쓰기…" maxlength="180" value="' + esc(Net.talkDraft || '') + '"><button type="button" id="tkSend">게시</button></div></div>' +
      '<div class="tk-feed">' + posts.map(function (p) {
        return CH.App ? CH.App.postCardHTML(p, true) : '';
      }).join('') + '</div></div>';
    var act = document.activeElement;
    var wasFocused = act && act.id === 'tkInput';
    var selPos = wasFocused ? act.selectionStart : null;
    Net.view.innerHTML = html;
    var btn = document.getElementById('tkSend');
    var inp0 = document.getElementById('tkInput');
    if (inp0) {
      inp0.addEventListener('input', function () { Net.talkDraft = inp0.value; });
      inp0.addEventListener('keydown', function (e) { if (e.key === 'Enter' && btn) btn.click(); });
    }
    if (btn) btn.addEventListener('click', function () {
      var inp = document.getElementById('tkInput');
      if (inp && CH.Sim.publishMayor('talk', inp.value)) { inp.value = ''; Net.talkDraft = ''; }
    });
    if (wasFocused && inp0) { inp0.focus(); try { inp0.setSelectionRange(selPos, selPos); } catch (e) { } }
    if (Net.urlInput) Net.urlInput.value = 'https://talk.cheonghae.kr';
  };

  /* ---------- 클릭 위임 ---------- */
  Net.onViewClick = function (e) {
    var t = e.target;
    var el = t.closest ? t.closest('[data-site],[data-ggq],[data-ytcat],[data-vid],[data-iid],[data-like],[data-cmt],[data-nwcat]') : null;
    if (!el) return;
    if (el.dataset.ggq != null) { Net.runSearch(el.dataset.ggq); return; }
    if (el.dataset.ytcat != null) { Net.ytCat = el.dataset.ytcat; Net.renderYoutube(); return; }
    if (el.dataset.vid != null) { Net.playVideo(el.dataset.vid); return; }
    if (el.dataset.nwcat != null) { Net.newsCat = el.dataset.nwcat; Net.renderNews(); return; }
    if (el.dataset.like != null) {
      var p = CH.Sim.state.insta.filter(function (x) { return x.id === el.dataset.like; })[0];
      if (p) { p.liked = !p.liked; Net.renderInsta(); }
      return;
    }
    if (el.dataset.cmt != null) {
      var id = el.dataset.cmt;
      Net.openComments[id] = !Net.openComments[id];
      Net.renderInsta();
      return;
    }
  };

})(window.CH);
