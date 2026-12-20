/* 청해특별시 v1.1 — 도시 검색 엔진 (청해검색 · 청해구글) */
(function (CH) {
  'use strict';
  var D = CH.DB;
  var Net = CH.Internet = {};

  Net.site = 'google';
  Net.query = '';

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

  /* ---------- 초기화 ---------- */
  Net.init = function () {
    Net.view = document.getElementById('brwView');
    Net.urlInput = document.getElementById('brwUrl');
    var back = document.getElementById('brwBack');
    if (back) back.addEventListener('click', function () {
      if (Net.query) { Net.query = ''; Net.updateChrome(); Net.render(); return; }
      CH.emit('toast', { icon: '🔍', text: '이미 청해검색 홈입니다' });
    });
    var ref = document.getElementById('brwRefresh');
    if (ref) ref.addEventListener('click', function () {
      if (Net.query) Net.runSearch(Net.query); else Net.render();
      CH.emit('toast', { icon: '↻', text: '새로고침했습니다' });
    });
    if (Net.urlInput) {
      Net.urlInput.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        var v = Net.urlInput.value.trim();
        if (!v) return;
        var low = v.toLowerCase();
        if (/search|google|구글|검색/.test(low) && !/q=/.test(low)) { Net.query = ''; Net.updateChrome(); Net.render(); return; }
        Net.query = v.replace(/^https?:\/\/[^\/]+\/?(search\?q=)?/i, '').trim();
        Net.updateChrome(); Net.render();
      });
      Net.urlInput.addEventListener('focus', function () { Net.urlInput.select(); });
    }
    if (Net.view) {
      Net.view.addEventListener('click', Net.onViewClick);
      Net.view.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target && e.target.id === 'ggInput') Net.runSearch(e.target.value);
      });
    }
    CH.on('reset', function () { Net.query = ''; Net.render(); });
    Net.switchSite('google');
  };

  Net.switchSite = function () { Net.updateChrome(); Net.render(); };
  Net.updateChrome = function () {
    if (Net.urlInput) Net.urlInput.value = 'https://search.cheonghae.kr' + (Net.query ? '/search?q=' + Net.query : '');
    var lock = document.getElementById('brwLock');
    if (lock) lock.textContent = '🔒';
  };
  Net.runSearch = function (q) {
    Net.query = (q || '').trim();
    Net.updateChrome();
    Net.render();
  };
  Net.render = function () { if (Net.view) Net.renderGoogle(); };

  /* ================= 청해구글 ================= */
  Net.buildIndex = function () {
    var S = CH.Sim, st = S.state, idx = [];
    S.activeEvents().forEach(function (e) { var def = D.EVENTS[e]; void def; });
    D.DISTRICTS.forEach(function (d) {
      var lms = D.LANDMARKS.filter(function (l) { return l.district === d.id; }).map(function (l) { return l.name; });
      var resN = S.residents.filter(function (r) { return D.districtAtX(r.pos.x).id === d.id; }).length;
      idx.push({ type: 'district', icon: '📍', color: d.color, title: d.name, path: '/district/' + d.id,
        snippet: d.desc + ' 주요 명소: ' + lms.join(', ') + '. 현재 이 구역에 머무는 주민 ' + resN + '명.',
        kw: [d.name, d.en, d.tag, d.id, '구역', '지역', d.desc].join(' ') });
    });
    D.LANDMARKS.forEach(function (l) {
      var d = D.districtById(l.district);
      idx.push({ type: 'place', icon: (l.kind === 'hospital' ? '🏥' : l.kind === 'fire' ? '🚒' : l.kind === 'police' ? '🚓' : l.kind === 'school' ? '🏫' : l.kind === 'library' ? '📚' : l.kind === 'steel' ? '🏭' : l.kind === 'water' ? '🚰' : l.kind === 'power' ? '⚡' : l.kind === 'harbor' ? '⚓' : l.kind === 'station' || l.kind === 'station_main' ? '🚉' : l.kind === 'lighthouse' ? '🗼' : l.kind === 'university' ? '🎓' : l.kind === 'hq' ? '🏢' : '📍'),
        color: d.color, title: l.name, path: '/place/' + l.id,
        snippet: l.desc + ' (' + d.name + ')',
        kw: [l.name, d.name, l.desc, KIND_KW[l.kind] || ''].join(' ') });
    });
    var hs = D.COMPANIES.haesung, stl = D.COMPANIES.steel;
    var hsDyn = st.events.factory ? ' 현재 해금구 신공장 투자 발표로 주목받고 있다.' : '';
    var stlDyn = st.events.steel_boost ? ' 현재 생산량 증가로 고로를 24시간 풀가동 중이다.' : st.events.steel_strike ? ' 현재 임금 협상 결렬로 노조가 파업 중이다.' : ' 현재 고로 가동률 90%대를 유지하고 있다.';
    idx.push({ type: 'company', icon: hs.emoji, color: hs.color, title: hs.name + ' (해성그룹)', path: '/company/haesung', snippet: hs.desc + hsDyn, kw: [hs.name, hs.tags.join(' '), hs.desc, '해성'].join(' ') });
    idx.push({ type: 'company', icon: stl.emoji, color: stl.color, title: stl.name + ' (청해제철)', path: '/company/steel', snippet: stl.desc + stlDyn, kw: [stl.name, stl.tags.join(' '), stl.desc, '제철소 종합제철소 고로'].join(' ') });
    var ts = S.transitStatus();
    D.RAIL.stations.forEach(function (stn) {
      idx.push({ type: 'station', icon: '🚉', color: '#1f3d66', title: stn.name + (stn.sub ? ' (' + stn.sub + ')' : ''), path: '/station/' + stn.id,
        snippet: (stn.id === 'cheonghae' ? '청해특별시의 관문 기차역. 청해 지하철 1호선과 환승되는 역이다. ' : '여객·화물 겸용 철도역. 해성그룹 화물열차와 청해제철 철광석·석탄 원료 화차가 이곳에 선다. ') + '운행: ' + ts.railLine + ' · ' + ts.rail + '.',
        kw: [stn.name, stn.sub || '', '기차역 철도 KTX 여객 화물 환승', ts.railLine].join(' ') });
    });
    idx.push({ type: 'line', icon: '🚇', color: D.SUBWAY.color, title: D.SUBWAY.name, path: '/subway/line1',
      snippet: '송포역 ↔ 청해항역 ↔ 청해역(환승) ↔ 해천중앙역 ↔ 청람대역을 가로 해안을 따라 관통하는 노선. 현재 ' + ts.subway + '. ' + (st.policies.freeTransit ? '대중교통 무료화 정책으로 무료 운행 중이다.' : ''),
      kw: ['지하철 1호선 지하철1호선 전철 지하철 송포역 청해항역 청해역 해천중앙역 청람대역 노선 교통', ts.subway].join(' ') });
    idx.push({ type: 'line', icon: '🚆', color: '#31558c', title: '청해 철도 (여객·화물)', path: '/rail/main',
      snippet: '청해역과 해금역(청해항화물역)을 잇는 철도. KTX 청해호 여객열차, 해성그룹 화물열차, 청해제철 원료 화물열차가 오간다. ' + ts.rail + '.',
      kw: ['철도 기차 선로 화물열차 여객열차 해성그룹 청해제철 원료 철광석 석탄 해금역 청해역 KTX 청해호', ts.railLine].join(' ') });
    idx.push({ type: 'policy', icon: '💰', color: '#b4552a', title: '세율 정책 (현재 ' + st.policies.tax + '%)', path: '/policy/tax',
      snippet: '청해특별시 세율은 현재 ' + st.policies.tax + '%다. ' + (st.policies.tax > 15 ? '높은 세율로 경제·지지율에 부담을 주고 있다.' : st.policies.tax < 15 ? '낮은 세율로 시민·자영업자 부담이 줄었다.' : '기본 세율이다.'),
      kw: ['세율 세금 조세 감세 증세 재정 정책 ' + st.policies.tax].join(' ') });
    Object.keys(D.POLICY_META).forEach(function (k) {
      var m = D.POLICY_META[k], on = !!st.policies[k];
      idx.push({ type: 'policy', icon: m.icon, color: '#3c66ad', title: m.title + ' (' + (on ? '시행 중' : '미시행') + ')', path: '/policy/' + k,
        snippet: m.desc + '. 현재 ' + (on ? '시행 중이다.' : '시행되지 않고 있다.'),
        kw: [m.title, m.desc, POLICY_KW[k] || '', on ? '시행중' : ''].join(' ') });
    });
    idx.push({ type: 'traffic', icon: '🚦', color: '#b4552a', title: '실시간 교통 혼잡도 ' + ts.congestion + '% (' + ts.level + ')', path: '/traffic',
      snippet: '해안대로·청해대로·지하철 1호선·시내버스·택시 운행 현황. 현재 혼잡도 ' + ts.congestion + '%로 ' + ts.level + ' 상태다. 지하철 1호선: ' + ts.subway + '. ' + (st.policies.freeTransit ? '대중교통 무료화 시행 중. ' : '') + (st.policies.busMore ? '시내버스 증차 시행 중. ' : ''),
      kw: ['교통 혼잡도 정체 해안대로 청해대로 버스 지하철 택시 출근 러시아워 교통량 ' + ts.level].join(' ') });
    idx.push({ type: 'city', icon: '🏛️', color: '#1c4e80', title: '청해특별시장 · 청해특별시', path: '/mayor',
      snippet: '청해특별시 슬로건: "' + st.slogan + '". 지지율 ' + Math.round(st.metrics.approval) + '% · 경제 ' + Math.round(st.metrics.economy) + ' · 치안 ' + Math.round(st.metrics.safety) + ' · 행복 ' + Math.round(st.metrics.happiness) + ' · 의료·건강 ' + Math.round(st.metrics.health) + '.',
      kw: ['청해특별시장 시장 시장님 정책 공약 지지율 슬로건 시정', st.slogan].join(' ') });
    S.residents.forEach(function (r) {
      var tr = (D.TRANSPORT[r.transport] || D.TRANSPORT.walk).label;
      idx.push({ type: 'resident', icon: r.emoji, color: r.color, title: r.name + ' — ' + r.role, path: '/citizen/' + r.id,
        snippet: r.bio + ' 거주·활동: ' + D.districtAtX(r.pos.x).name + ' · 주 이용 교통수단: ' + tr + ' · 성향: ' + (D.ARCH_LABEL[r.arch] || '시민') + ' · 현재 상태: ' + S.statusText(r),
        kw: [r.name, r.role, r.district, D.districtById(r.district).name, D.ARCH_LABEL[r.arch] || '', r.root, r.bio, tr].join(' ') });
    });
    S.activeEvents().forEach(function (e) {
      var def = D.EVENTS[e];
      idx.push({ type: 'event', icon: def.icon, color: def.tone === 'bad' ? '#b91c1c' : '#15803d', title: def.name + ' 진행 중', path: '/event/' + e,
        snippet: def.desc + ' (돌발 이벤트)', kw: [def.name, def.desc].join(' ') });
    });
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
      html += '<div class="gg-results-head">"' + esc(q) + '" 검색결과 약 ' + scored.length + '건 (' + (ms / 1000).toFixed(2) + '초)</div>';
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

  Net.onViewClick = function (e) {
    var el = e.target.closest ? e.target.closest('[data-ggq]') : null;
    if (el && el.dataset.ggq != null) { Net.runSearch(el.dataset.ggq); return; }
  };
  Net.tickPlayer = function () { };

})(window.CH);
