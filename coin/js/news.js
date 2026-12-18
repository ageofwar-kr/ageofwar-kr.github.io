/* 으업비트 v1.2 — 속보 뉴스 뱅크 (코인별 1,000개 · 총 5,000개 고유 이벤트)
   템플릿 × 주체 × 수량 × 장소 조합을 시드 PRNG로 고정 생성해, 새로고침해도
   항상 같은 5,000개 고유 문구가 나온다. 실제 인물·정치·혐오·범죄 소재 없음. */
(function () {
  'use strict';
  var DK = window.DK = window.DK || {};

  /* 카테고리: 이름·이모지·기본 충격 강도 */
  var CATS = {
    whale:      { name: '고래',     emoji: '🐋', mag: 2.6 },
    regulation: { name: '규제',     emoji: '⚖️', mag: 2.2 },
    meme:       { name: '밈',       emoji: '😂', mag: 3.2 },
    tech:       { name: '기술',     emoji: '⚙️', mag: 1.9 },
    community:  { name: '커뮤니티', emoji: '💬', mag: 1.5 },
    macro:      { name: '거시',     emoji: '🌐', mag: 2.3 }
  };
  var CAT_ORDER = ['whale', 'regulation', 'meme', 'tech', 'community', 'macro'];
  /* 호재/악재 각각의 카테고리별 목표 개수 (합 500 × 2 = 1,000/코인) */
  var QUOTA_PER_KIND = { whale: 110, regulation: 80, meme: 90, tech: 75, community: 70, macro: 75 };
  var BIG_RATIO = 0.20; /* 대형 이벤트 비율 */

  /* 공용 슬롯 */
  var POOL = {
    place: ['으업비트', '국내 거래소', '해외 대형 거래소', '장외 OTC 데스크', '선물 거래소', '글로벌 거래소'],
    day:   ['오늘', '이번 주', '이번 달', '장 마감 직전', '한 시간 만에'],
    x:     ['2', '3', '4', '5', '7', '10', '12', '20'],
    views: ['120', '250', '380', '540', '720', '950', '1,200', '1,800', '2,500'],
    spd:   ['1.5', '2', '3', '4', '5', '8', '10', '12']
  };

  /* 코인별 어휘 */
  var COIN_VOCAB = {
    BTC: {
      name: '비트코인',
      who: ['대형 고래 지갑', '장기 보유 기관', '채굴 기업 연합', '현물 ETF 운용사', '월가 헤지펀드', '글로벌 결제 기업', '아시아 자산운용사', '비트코인 채굴풀'],
      up: ['현물 매수 주문 폭주', '장기 보유 물량 매집', '신규 상장 신청서 제출', '기술 업그레이드 테스트 성공', '대형 기관 파트너십 체결', '채굴 설비 2배 확장', '생태계 펀드 조성 발표', '결제망 통합 완료'],
      down: ['대량 매도 주문 폭주', '지갑 자금 이체 포착', '규제 조사 착수', '네트워크 지연 발생', '파트너십 해지 통보', '채굴 설비 가동 중단', '대규모 물량 언락 예고', '결제 지원 중단'],
      amt: ['950개', '1,200개', '2,400개', '3,500개', '5,000개', '7,800개', '1만 2,000개', '2만 4,000개', '4만 7,000개', '8만 4,000개', '1,150억 원어치', '3,400억 원어치'],
      memes: ['"디지털 금" 밈', '오렌지 코인 밈', '반감기 카운트다운 밈', '하늘 가는 로켓 밈', '제네시스 블록 밈 카드', '비트코인 피자데이 밈']
    },
    DOGE: {
      name: '도지코인',
      who: ['밈코인 트레이더 연합', '강아지 테마 펀드', '소셜 커뮤니티 고래', '우주 덕후 투자자', '도지 채굴풀', '밈 코인 마켓메이커', '무료배포 지갑', '숏폼 밈 크리에이터'],
      up: ['현물 매수 주문 폭주', '커뮤니티 모금 완료', '대형 거래소 상장 신청', '결제 가맹점 확대 발표', '밈 프로젝트 파트너십 체결', '채굴 난이도 조정 성공', '팁 문화 캠페인 시작', '지갑 업데이트 완료'],
      down: ['대량 매도 주문 폭주', '지갑 자금 이체 포착', '결제 가맹점 철수', '커뮤니티 내홍 확산', '채굴풀 가동 중단', '대규모 물량 언락 예고', '밈 프로젝트 계약 해지', '거래 지원 축소'],
      amt: ['120만 개', '350만 개', '780만 개', '1,200만 개', '2,400만 개', '4,800만 개', '6,500만 개', '9,000만 개', '1,500만 개', '240만 개', '820억 원어치', '1,900억 원어치'],
      memes: ['강아지 사진 밈', '"이제 달 간다" 로켓 밈', '도지 스티커 밈', '강아지 VS 고양이 밈', '"와우" 밈 영상', '도지 댄스 챌린지']
    },
    DRAKA: {
      name: '드카코인',
      who: ['드카게임즈 개발팀', '드카코인 재단', '인디 게임 스튜디오 연합', '게임 길드 고래', '드카 생태계 검증 노드', 'e스포츠 클럽', '게임 아이템 거래소', '드카 커뮤니티 운영진'],
      up: ['게임 내 결제 도입 발표', '대형 게임사 파트너십 체결', '메인넷 업그레이드 성공', '신규 게임 펀딩 완료', '생태계 그랜트 발표', '아이템 마켓 오픈', '토너먼트 후원 계약', '지갑 간 연동 완료'],
      down: ['게임 출시 연기 발표', '대량 매도 주문 폭주', '파트너십 해지 통보', '메인넷 점검 지연', '길드 대량 이탈', '신규 콘텐츠 논란', '보상 풀 축소 발표', '거래 수수료 인상'],
      amt: ['8만 개', '12만 개', '25만 개', '40만 개', '64만 개', '90만 개', '150만 개', '220만 개', '380만 개', '510만 개', '120억 원어치', '340억 원어치'],
      memes: ['"드카 갓겜" 밈', '드카 마스코트 춤 영상', '"드카 한 판 더" 밈', '게임 보스 패러디 밈', '드카 길드 홍보 영상', '"드카로 부자되자" 밈']
    },
    YAR: {
      name: '야르코인',
      who: ['야르 밈 영상 제작자', '야르코인 재단', '숏폼 크리에이터 연합', '야르 길드 고래', '커뮤니티 밈 봇', '야르 마켓메이커', '트렌드 헌터 펀드', '야르 팬클럽'],
      up: ['"야르~" 챌린지 확산', '숏폼 조회수 폭발', '신규 거래소 상장 협상', '밈 굿즈 판매 돌풍', '커뮤니티 모금 성공', '크리에이터 펀드 조성', '밈 콘테스트 개최', '팬클럽 가입 급증'],
      down: ['"야르~" 유행 종료 논란', '대량 매도 주문 폭주', '개발자 지갑 이동설', '커뮤니티 내홍 확산', '밈 콘테스트 취소', '크리에이터 대거 이탈', '거래량 급감 경고', '상장 협상 결렬설'],
      amt: ['60만 개', '90만 개', '150만 개', '240만 개', '360만 개', '520만 개', '780만 개', '110만 개', '420만 개', '950만 개', '95억 원어치', '280억 원어치'],
      memes: ['"야르~" 밈 영상', '야르 춤 챌린지', '야르 이모티콘 밈', '야르 패러디 숏폼', '"야르각" 밈 카드', '야르 밈 리믹스']
    },
    KIMCHI: {
      name: '김치코인',
      who: ['김치코인 재단', '한식 테마 NFT 프로젝트', '국내 거래소 마켓메이커', '김치프리미엄 차익 봇', '해외 교포 투자자 모임', '김치코인 커뮤니티', '레시피 크리에이터 연합', '아시아 자산운용사'],
      up: ['해외 거래소 동시 상장설', '김치프리미엄 확대 소식', '한식 테마 페스티벌 후원', '커뮤니티 모금 완료', '레시피 NFT 판매 돌풍', '국내 결제 도입 발표', '차익 거래 봇 매수 급증', '대형 거래소 입출금 재개'],
      down: ['유통량 절반 이동설', '김치프리미엄 급락', '해외 상장 연기설', '대량 매도 주문 폭주', '레시피 NFT 논란', '거래소 점검 지연', '커뮤니티 내홍 확산', '차익 거래 봇 매도 전환'],
      amt: ['15만 개', '22만 개', '35만 개', '48만 개', '62만 개', '80만 개', '120만 개', '180만 개', '260만 개', '410만 개', '110억 원어치', '260억 원어치'],
      memes: ['김치찌개 밈', '"김치프리미엄" 밈', '김치 먹방 패러디 영상', '김치 이모티콘 밈', '"김치로 가즈아" 밈', '김치 담그기 챌린지']
    }
  };

  /* 템플릿: 카테고리 × 호재/악재 × 일반/대형 (각 2개 → 총 24개)
     슬롯 뒤에는 쉼표·따옴표·괄호·안전 조사(의/만/에서/까지 등)만 와서 조사 충돌이 없다 */
  var TEMPLATES = [
    /* 고래 */
    { cat: 'whale', kind: '호재', big: false, tpl: '{who}, {name} {up}… {place} "매수 우위"' },
    { cat: 'whale', kind: '호재', big: true,  tpl: '{day} {who}, {amt} {name} 장기 보유 선언… 시장 "들썩"' },
    { cat: 'whale', kind: '악재', big: false, tpl: '{who}, {name} {down}… {place} 매물 출회' },
    { cat: 'whale', kind: '악재', big: true,  tpl: '{day} {who}, {amt} {name} 이동 포착… "매도 우려" 확산' },
    /* 규제 */
    { cat: 'regulation', kind: '호재', big: false, tpl: '{day} {place} 측, {name} 규제 명확화 논의 진전… {who} "우호적"' },
    { cat: 'regulation', kind: '호재', big: true,  tpl: '{day} {name} 신규 가이드라인 {x}개 항목 발표… {who}, "불확실성 해소" 평가' },
    { cat: 'regulation', kind: '악재', big: false, tpl: '{day} {place}, {name} 거래 규제 검토 소식… {who} "긴장"' },
    { cat: 'regulation', kind: '악재', big: true,  tpl: '{day} {name} 과세 강화 논의 부상… {who}, {place} "투심 위축" 우려' },
    /* 밈 */
    { cat: 'meme', kind: '호재', big: false, tpl: '{day} {memes}, 조회수 {views}만 돌파… {name} 신규 매수세 유입' },
    { cat: 'meme', kind: '호재', big: true,  tpl: '{who}, {place}에서 {memes} 공유… {name} 커뮤니티 "들썩"' },
    { cat: 'meme', kind: '악재', big: false, tpl: '{day} {memes}, 유행 종료 조짐… {who}, {name} 실망 매물 우려' },
    { cat: 'meme', kind: '악재', big: true,  tpl: '{day} {memes} 논란 확산… {name}, {place} 거래량 급감' },
    /* 기술 */
    { cat: 'tech', kind: '호재', big: false, tpl: '{who}, {name} 네트워크 업그레이드 v{x} 성공… 처리 속도 {spd}배 향상' },
    { cat: 'tech', kind: '호재', big: true,  tpl: '{day} {who}, {place}에서 {name} 신기술 검증 완료… "생태계 확장 기대"' },
    { cat: 'tech', kind: '악재', big: false, tpl: '{day} {name} 네트워크 지연 {x}분 발생… {who} "점검 중"' },
    { cat: 'tech', kind: '악재', big: true,  tpl: '{day} {name} 업그레이드 연기… {who}, {place} "우려" 표명' },
    /* 커뮤니티 */
    { cat: 'community', kind: '호재', big: false, tpl: '{day} {who}, {place}에서 {name} 응원 캠페인… 커뮤니티 "매수 분위기"' },
    { cat: 'community', kind: '호재', big: true,  tpl: '{day} {name} 커뮤니티, 홀더 {x}만 명 돌파… {who} "환영"' },
    { cat: 'community', kind: '악재', big: false, tpl: '{day} {name} 커뮤니티 내 불만 확산… {who}, {place} "신뢰 위기" 우려' },
    { cat: 'community', kind: '악재', big: true,  tpl: '{day} {who}, {name} 신뢰도 논란 제기… {place} "술렁"' },
    /* 거시 */
    { cat: 'macro', kind: '호재', big: false, tpl: '{day} 글로벌 유동성 확대 기대… {who}, {place}에서 {name} "상승" 전망' },
    { cat: 'macro', kind: '호재', big: true,  tpl: '{day} 위험자산 선호 회복… {name}, {place} {x}시간 연속 매수 우위' },
    { cat: 'macro', kind: '악재', big: false, tpl: '{day} 금리 인상 우려 재점화… {who}, {place}에서 {name} "하락" 전망' },
    { cat: 'macro', kind: '악재', big: true,  tpl: '{day} 글로벌 경기 둔화 신호… {name}, {place} {x}시간 연속 매도 우위' }
  ];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function slotsOf(tpl) {
    var out = [], seen = {}, m;
    var re = /\{(\w+)\}/g;
    while ((m = re.exec(tpl))) {
      if (!seen[m[1]]) { seen[m[1]] = 1; out.push(m[1]); }
    }
    return out;
  }
  function poolFor(slot, vocab) {
    if (slot === 'name') return [vocab.name];
    if (slot === 'who') return vocab.who;
    if (slot === 'up') return vocab.up;
    if (slot === 'down') return vocab.down;
    if (slot === 'amt') return vocab.amt;
    if (slot === 'memes') return vocab.memes;
    return POOL[slot] || [slot];
  }
  function fillTpl(tpl, vocab, rand) {
    return tpl.replace(/\{(\w+)\}/g, function (_, slot) {
      var arr = poolFor(slot, vocab);
      return arr[Math.floor(rand() * arr.length)];
    });
  }

  /* 템플릿 하나에서 고유 문구 n개 샘플링 */
  function sampleTemplate(tplObj, vocab, n, rand) {
    var slots = slotsOf(tplObj.tpl);
    var seen = {}, out = [], tries = 0, maxTries = n * 300 + 2000;
    while (out.length < n && tries < maxTries) {
      tries++;
      var txt = fillTpl(tplObj.tpl, vocab, rand);
      if (seen[txt]) continue;
      seen[txt] = 1;
      out.push(txt);
    }
    return out;
  }

  function shuffleInPlace(arr, rand) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function buildCoin(sym, rand) {
    var vocab = COIN_VOCAB[sym];
    var bank = [], seen = {};
    var stats = { total: 0, bull: 0, bear: 0, big: 0, cats: {} };
    for (var c = 0; c < CAT_ORDER.length; c++) {
      var cat = CAT_ORDER[c];
      stats.cats[cat] = 0;
      for (var k = 0; k < 2; k++) {
        var kind = k === 0 ? '호재' : '악재';
        var quota = QUOTA_PER_KIND[cat];
        var bigN = Math.round(quota * BIG_RATIO);
        var normalN = quota - bigN;
        var tpls = TEMPLATES.filter(function (t) { return t.cat === cat && t.kind === kind; });
        var normalTpl = tpls.filter(function (t) { return !t.big; })[0];
        var bigTpl = tpls.filter(function (t) { return t.big; })[0];
        var parts = [];
        if (normalTpl) parts = parts.concat(sampleTemplate(normalTpl, vocab, normalN, rand).map(function (t) { return { t: t, tpl: normalTpl }; }));
        if (bigTpl) parts = parts.concat(sampleTemplate(bigTpl, vocab, bigN, rand).map(function (t) { return { t: t, tpl: bigTpl }; }));
        shuffleInPlace(parts, rand);
        for (var i = 0; i < parts.length; i++) {
          var txt = parts[i].t;
          if (seen[txt]) continue; /* 전역 중복 방지 */
          seen[txt] = 1;
          var tp = parts[i].tpl;
          var dir = kind === '호재' ? 1 : -1;
          bank.push({
            sym: sym, text: txt, kind: kind, dir: dir,
            cat: cat, catName: CATS[cat].name, catEmoji: CATS[cat].emoji,
            big: !!tp.big, mag: CATS[cat].mag
          });
          stats.total++;
          if (dir > 0) stats.bull++; else stats.bear++;
          if (tp.big) stats.big++;
          stats.cats[cat]++;
        }
      }
    }
    return { bank: bank, stats: stats };
  }

  function build() {
    var bank = {}, all = [], stats = {}, total = 0;
    var syms = Object.keys(COIN_VOCAB);
    for (var i = 0; i < syms.length; i++) {
      var sym = syms[i];
      var rand = mulberry32(hashStr('ueopbit-v12-news-' + sym));
      var res = buildCoin(sym, rand);
      bank[sym] = res.bank;
      stats[sym] = res.stats;
      for (var j = 0; j < res.bank.length; j++) all.push(res.bank[j]);
      total += res.bank.length;
    }
    return { bank: bank, all: all, stats: stats, total: total };
  }

  DK.NewsEngine = {
    CATS: CATS, CAT_ORDER: CAT_ORDER, TEMPLATES: TEMPLATES, COIN_VOCAB: COIN_VOCAB,
    build: build
  };
})();
