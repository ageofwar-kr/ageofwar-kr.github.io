/* 청해특별시 v1.1 — 데이터 코어 (세계관·구역·명소·공공시설·정책·이벤트) */
window.CH = window.CH || {};
(function (CH) {
  'use strict';
  CH._h = {};
  CH.on = function (t, f) { (CH._h[t] = CH._h[t] || []).push(f); };
  CH.emit = function (t, p) { (CH._h[t] || []).forEach(function (f) { try { f(p); } catch (e) { console.error(e); } }); };

  var D = CH.DB = {};

  D.VER = 'v1.1';
  D.STUDIO = '드카게임즈 (Draka Games)';
  D.CITY = '청해특별시';
  D.DEFAULT_SLOGAN = '바다와 산업, 시민이 함께 뛰는 도시';
  D.MAYOR = { name: '청해특별시장', handle: '@cheonghae_mayor', emoji: '🏛️', color: '#1c4e80' };
  D.LS_KEY = 'cheonghae_v11_state';
  D.SAVE_VER = 2;

  D.WORLD = { w: 1700, h: 640, shoreY: 470, railY: 168, mainY: 298, blvdY: 432, subwayY: 452 };
  D.STREETS = [165, 505, 860, 1195, 1535];

  D.TRANSPORT = {
    walk: { label: '도보', icon: '🚶', speed: 0.72 },
    bus: { label: '시내버스', icon: '🚌', speed: 0.86 },
    subway: { label: '지하철 1호선', icon: '🚇', speed: 1.28 },
    taxi: { label: '택시', icon: '🚕', speed: 1.12 },
    car: { label: '자가용', icon: '🚗', speed: 1.16 }
  };

  D.DISTRICTS = [
    { id: 'songpo', name: '송포구', en: 'SONGPO', color: '#d97a3f', soft: '#f7e4d2', x0: 0, x1: 330,
      tag: '원조 어촌 · 관광 1번지',
      desc: '옛 청해군 시절의 어촌 감성이 남은 서쪽 해안. 소나무 해안길과 새벽 어시장, 등대가 있어 관광객이 가장 많이 찾는 곳이다.' },
    { id: 'haegeum', name: '해금구', en: 'HAEGEUM', color: '#4d6d8f', soft: '#dde6f0', x0: 330, x1: 690,
      tag: '공업단지 · 청해항 · 제철소',
      desc: '해성그룹 조선소와 해금공업단지, 청해제철 종합제철소, 청해특별시 메인 항구 청해항과 해금역이 모인 산업 심장부다.' },
    { id: 'cheonghae', name: '청해구', en: 'CHEONGHAE', color: '#3c66ad', soft: '#dde7f6', x0: 690, x1: 1030,
      tag: '행정 중심지 · 청해역',
      desc: '옛 청해군청 자리. 청해특별시청과 법원, 경찰청, 소방서, 의료원, 관문 기차역 청해역이 모여 있어 민원과 집회, 방문객이 끊이지 않는다.' },
    { id: 'haecheon', name: '해천구', en: 'HAECHEON', color: '#675ac0', soft: '#e6e2f7', x0: 1030, x1: 1380,
      tag: '계획 신도시 · 마천루',
      desc: '초고층 마천루와 금융가, 아파트 단지가 쫙 뻗은 계획도시. 해성그룹 본사가 우뚝 서 있고 집값과 이주민 갈등의 진원지다.' },
    { id: 'cheongram', name: '청람구', en: 'CHEONGRAM', color: '#289a76', soft: '#daf0e7', x0: 1380, x1: 1700,
      tag: '대학가 · 청년 문화',
      desc: '바다가 보이는 동쪽 대학가. 청해대 캠퍼스와 청년 카페거리, 스타트업 밸리, 청해대병원이 자리 잡고 있다.' }
  ];
  D.districtById = function (id) { for (var i = 0; i < D.DISTRICTS.length; i++) if (D.DISTRICTS[i].id === id) return D.DISTRICTS[i]; return D.DISTRICTS[0]; };
  D.districtAtX = function (x) {
    for (var i = 0; i < D.DISTRICTS.length; i++) if (x >= D.DISTRICTS[i].x0 && x < D.DISTRICTS[i].x1) return D.DISTRICTS[i];
    return x < 0 ? D.DISTRICTS[0] : D.DISTRICTS[D.DISTRICTS.length - 1];
  };

  /* 주민 이동 목적지 (도보 목적지 좌표) */
  D.PLACES = {
    songpo_market: { x: 95, y: 400, name: '송포어시장', d: 'songpo' },
    songpo_light: { x: 54, y: 452, name: '송포등대', d: 'songpo' },
    songpo_pine: { x: 288, y: 452, name: '소나무 해안길', d: 'songpo' },
    songpo_hoegol: { x: 270, y: 266, name: '횟집 골목', d: 'songpo' },
    songpo_lodge: { x: 120, y: 215, name: '송포 게스트하우스', d: 'songpo' },
    songpo_police: { x: 60, y: 266, name: '송포지구대', d: 'songpo' },
    songpo_school: { x: 165, y: 262, name: '송포초등학교', d: 'songpo' },
    songpo_water: { x: 245, y: 404, name: '송포정수장', d: 'songpo' },
    shipyard: { x: 410, y: 406, name: '해성그룹 조선소', d: 'haegeum' },
    factory: { x: 402, y: 278, name: '해금공업단지', d: 'haegeum' },
    steel: { x: 616, y: 282, name: '청해제철 종합제철소', d: 'haegeum' },
    port: { x: 560, y: 438, name: '청해항', d: 'haegeum' },
    geum_diner: { x: 490, y: 336, name: '해금 식당가', d: 'haegeum' },
    haegeum_station: { x: 505, y: 198, name: '해금역', d: 'haegeum' },
    haegeum_fire: { x: 505, y: 266, name: '해금 공단 특수소방대', d: 'haegeum' },
    haegeum_power: { x: 655, y: 404, name: '청해전력 해금변전소', d: 'haegeum' },
    cityhall: { x: 865, y: 400, name: '청해특별시청', d: 'cheonghae' },
    plaza: { x: 738, y: 404, name: '시청 광장', d: 'cheonghae' },
    court: { x: 750, y: 268, name: '청해지방법원', d: 'cheonghae' },
    police: { x: 975, y: 268, name: '청해경찰청', d: 'cheonghae' },
    cheonghae_fire: { x: 860, y: 268, name: '청해소방서', d: 'cheonghae' },
    cheonghae_hospital: { x: 985, y: 406, name: '청해의료원', d: 'cheonghae' },
    cheonghae_station: { x: 860, y: 198, name: '청해역', d: 'cheonghae' },
    hq: { x: 1175, y: 294, name: '해성그룹 본사', d: 'haecheon' },
    finance: { x: 1075, y: 284, name: '해천 금융타워', d: 'haecheon' },
    apartment: { x: 1305, y: 392, name: '해천 신도시 아파트', d: 'haecheon' },
    centralpark: { x: 1085, y: 400, name: '해천 중앙공원', d: 'haecheon' },
    haecheon_mall: { x: 1335, y: 272, name: '해천 상가', d: 'haecheon' },
    haecheon_school: { x: 1255, y: 274, name: '해천고등학교', d: 'haecheon' },
    haecheon_library: { x: 1180, y: 400, name: '청해시립도서관', d: 'haecheon' },
    uni: { x: 1480, y: 404, name: '청해대학교', d: 'cheongram' },
    startup: { x: 1440, y: 274, name: '스타트업 밸리', d: 'cheongram' },
    cheongram_hospital: { x: 1560, y: 270, name: '청해대병원', d: 'cheongram' },
    cafe: { x: 1610, y: 404, name: '청년 카페거리', d: 'cheongram' },
    cliff: { x: 1420, y: 452, name: '청람 해안 전망대', d: 'cheongram' }
  };

  /* 지도에 그려지는 랜드마크 (x,y = 건물 바닥 중앙) */
  D.LANDMARKS = [
    /* 송포구 */
    { id: 'songpo_market', district: 'songpo', name: '송포어시장', x: 95, y: 392, kind: 'fishmarket', prio: 1,
      desc: '새벽 4시에 문을 여는 원조 어시장. 어부들의 배가 들어오는 위판장과 포장마차가 나란히 붙어 있다.' },
    { id: 'songpo_light', district: 'songpo', name: '송포등대', x: 34, y: 458, kind: 'lighthouse', prio: 2,
      desc: '청해군 시절부터 송포 선착장 어귀를 비춰 온 흰색 등대. 해 질 녘 노을 명소로 유명하다.' },
    { id: 'songpo_hoegol', district: 'songpo', name: '횟집 골목', x: 270, y: 256, kind: 'shops', prio: 3,
      desc: '횟집과 해산물 식당이 늘어선 골목. 관광객으로 붐비며 바가지 논란의 중심이기도 하다.' },
    { id: 'songpo_pine', district: 'songpo', name: '소나무 해안길', x: 288, y: 452, kind: 'pines', prio: 4,
      desc: '소나무가 해안을 따라 이어지는 산책로. 관광객들이 가장 좋아하는 산책 코스다.' },
    { id: 'songpo_police', district: 'songpo', name: '송포지구대', x: 60, y: 256, kind: 'police', prio: 5,
      desc: '송포구를 담당하는 지구대. 관광 성수기 바가지 신고와 야간 순찰이 늘어난다.' },
    { id: 'songpo_school', district: 'songpo', name: '송포초등학교', x: 165, y: 250, kind: 'school', prio: 4,
      desc: '청해군 시절부터 자리한 원조 초등학교. 송포구 아이들이 다닌다.' },
    { id: 'songpo_water', district: 'songpo', name: '청해상수도 송포정수장', x: 245, y: 394, kind: 'water', prio: 5,
      desc: '청해특별시 서부 해안에 물을 공급하는 정수장. 태풍 때마다 수질·단수 걱정이 나온다.' },

    /* 해금구 */
    { id: 'haegeum_station', district: 'haegeum', name: '해금역 · 청해항화물역', x: 505, y: 168, kind: 'station', prio: 2,
      desc: '여객·화물 겸용 철도역. 해성그룹 화물열차와 청해제철 철광석·석탄 원료 화차가 이곳에 선다.' },
    { id: 'haegeum_factory', district: 'haegeum', name: '해금공업단지', x: 402, y: 256, kind: 'factory', prio: 2,
      desc: '굴뚝과 공장이 밀집한 해금구 공업단지. 청해특별시 산업화의 심장부다.' },
    { id: 'haegeum_fire', district: 'haegeum', name: '해금 공단 특수소방대', x: 505, y: 252, kind: 'fire', prio: 4,
      desc: '청해제철·청해항 등 공단 화재에 대응하는 특수소방대. 소방차와 화학차가 상시 대기한다.' },
    { id: 'haegeum_steel', district: 'haegeum', name: '청해제철 종합제철소', x: 616, y: 262, kind: 'steel', prio: 1,
      desc: '해성그룹과 쌍벽을 이루는 철강 대기업 청해제철의 대형 종합제철소. 고로(용광로)와 굴뚝이 밤에도 불빛을 뿜으며, 청해항에서 하역한 철광석·석탄을 해금역 화물선로로 공급받는다.' },
    { id: 'haegeum_shipyard', district: 'haegeum', name: '해성그룹 조선소', x: 410, y: 392, kind: 'shipyard', prio: 2,
      desc: '작은 어선 한 척에서 출발한 해성그룹의 모태 조선소. 지금은 대형 선박을 건조한다.' },
    { id: 'haegeum_port', district: 'haegeum', name: '청해항', x: 560, y: 448, kind: 'harbor', prio: 1,
      desc: '청해특별시 메인 항구. 컨테이너 크레인과 화물선, 해성그룹 물류와 청해제철 철광석·석탄 원료가 이곳으로 오간다.' },
    { id: 'haegeum_power', district: 'haegeum', name: '청해전력 해금변전소', x: 655, y: 392, kind: 'power', prio: 5,
      desc: '해금 공단과 해천 신도시에 전력을 공급하는 변전소. 태풍 때 정전 민원이 몰린다.' },

    /* 청해구 */
    { id: 'cheonghae_station', district: 'cheonghae', name: '청해역', x: 860, y: 168, kind: 'station_main', prio: 1,
      desc: '청해특별시의 관문 기차역. 지하철 1호선과 환승되며 외지 관광객과 방문객이 가장 먼저 도착하는 곳이다.' },
    { id: 'cheonghae_court', district: 'cheonghae', name: '청해지방법원', x: 750, y: 250, kind: 'court', prio: 3,
      desc: '청해특별시 관할 법원. 크고 작은 소송이 몰려든다.' },
    { id: 'cheonghae_fire', district: 'cheonghae', name: '청해소방서', x: 860, y: 250, kind: 'fire', prio: 4,
      desc: '청해특별시 전역의 화재·재난을 총괄하는 소방서. 해금 공단 특수소방대와 함께 출동한다.' },
    { id: 'cheonghae_police', district: 'cheonghae', name: '청해경찰청', x: 975, y: 250, kind: 'police', prio: 3,
      desc: '청해특별시의 치안을 책임지는 경찰청. 순찰차와 교통단속이 이곳에서 출발한다.' },
    { id: 'cheonghae_plaza', district: 'cheonghae', name: '시청 광장', x: 738, y: 398, kind: 'plaza', prio: 5,
      desc: '시민 집회와 점심 산책이 공존하는 시청 앞 광장.' },
    { id: 'cheonghae_cityhall', district: 'cheonghae', name: '청해특별시청', x: 865, y: 388, kind: 'cityhall', prio: 1,
      desc: '옛 청해군청 자리에 세워진 시청. 시장실과 민원실이 있고 앞 광장에서는 집회가 열린다.' },
    { id: 'cheonghae_hospital', district: 'cheonghae', name: '청해의료원', x: 985, y: 394, kind: 'hospital', prio: 3,
      desc: '청해특별시 공공 종합병원. 응급실과 권역 응급의료센터를 운영한다.' },

    /* 해천구 */
    { id: 'haecheon_finance', district: 'haecheon', name: '해천 금융타워', x: 1075, y: 280, kind: 'towers', prio: 3,
      desc: '은행·증권·핀테크가 모인 금융가. 신도시 경제의 상징이다.' },
    { id: 'haecheon_hq', district: 'haecheon', name: '해성그룹 본사', x: 1175, y: 290, kind: 'hq', prio: 1,
      desc: '해천구에 우뚝 선 해성그룹 본사 타워. 어선 한 척에서 출발한 재벌의 현재다.' },
    { id: 'haecheon_school', district: 'haecheon', name: '해천고등학교', x: 1255, y: 262, kind: 'school', prio: 4,
      desc: '신도시 명문 공립고. 해천구 학생들이 모인다.' },
    { id: 'haecheon_mall', district: 'haecheon', name: '해천 상가', x: 1335, y: 268, kind: 'mall', prio: 5,
      desc: '신도시 주민들이 장을 보고 점심을 먹는 상업지구.' },
    { id: 'haecheon_park', district: 'haecheon', name: '해천 중앙공원', x: 1085, y: 396, kind: 'park', prio: 4,
      desc: '신도시 한가운데 자리한 넓은 공원. 저녁 산책로로 사랑받는다.' },
    { id: 'haecheon_library', district: 'haecheon', name: '청해시립도서관', x: 1180, y: 392, kind: 'library', prio: 4,
      desc: '청해특별시 대표 공공도서관. 시험 기간과 주말에는 자리가 없다.' },
    { id: 'haecheon_apart', district: 'haecheon', name: '해천 신도시 아파트', x: 1305, y: 388, kind: 'apartments', prio: 3,
      desc: '계획도시의 상징인 고층 아파트 단지. 집값과 대출 이야기가 끊이지 않는다.' },

    /* 청람구 */
    { id: 'cheongram_uni', district: 'cheongram', name: '청해대학교', x: 1480, y: 392, kind: 'university', prio: 1,
      desc: '바다가 보이는 청해대 캠퍼스. 축제와 창업 열기가 뜨겁다.' },
    { id: 'cheongram_startup', district: 'cheongram', name: '스타트업 밸리', x: 1440, y: 262, kind: 'startup', prio: 4,
      desc: '청해대 출신 창업가들이 모인 오피스 단지.' },
    { id: 'cheongram_hospital', district: 'cheongram', name: '청해대병원', x: 1560, y: 258, kind: 'hospital', prio: 3,
      desc: '청해대 의대 부속 대학병원. 응급실과 중환자실을 갖춘 동부 권역 의료기관이다.' },
    { id: 'cheongram_cafe', district: 'cheongram', name: '청년 카페거리', x: 1610, y: 394, kind: 'cafes', prio: 2,
      desc: '바다 뷰 카페가 늘어선 청람구 대표 거리.' },
    { id: 'cheongram_cliff', district: 'cheongram', name: '청람 해안 전망대', x: 1420, y: 452, kind: 'observatory', prio: 5,
      desc: '바다와 송포 방향 해안선을 한눈에 담는 전망대.' }
  ];

  D.SUBWAY = {
    name: '청해 지하철 1호선', color: '#0b7fb3', y: 452,
    stations: [
      { id: 'songpo', name: '송포역', x: 165 },
      { id: 'harbor', name: '청해항역', x: 505 },
      { id: 'cheonghae', name: '청해역', x: 860, transfer: true },
      { id: 'haecheon', name: '해천중앙역', x: 1195 },
      { id: 'cheongram', name: '청람대역', x: 1535 }
    ]
  };
  D.RAIL = {
    name: '청해 철도 (여객·화물 겸용)', y: 168,
    stations: [
      { id: 'haegeum', name: '해금역', sub: '청해항화물역', x: 505 },
      { id: 'cheonghae', name: '청해역', sub: '여객 메인', x: 860 }
    ]
  };

  /* 정책 메타 */
  D.POLICY_META = {
    curfew: { icon: '🌙', title: '야간 통행금지', desc: '심야 외출 제한 · 치안↑ 행복↓' },
    crackdown: { icon: '🐟', title: '송포구 바가지 단속 조례', desc: '가격표 의무화 · 관광객↑ 상인 반발' },
    env: { icon: '🌿', title: '해금구 공단 환경규제', desc: '배출 기준 강화 · 행복↑ 경제↓' },
    freeTransit: { icon: '🚇', title: '대중교통 무료화', desc: '지하철·버스 무료 · 지지율↑ 재정 부담' },
    busMore: { icon: '🚌', title: '시내버스 증차', desc: '간선 버스 확대 · 혼잡↓ 재정 부담' },
    policeMore: { icon: '🚓', title: '치안 강화 (경찰 증원)', desc: '순찰차·지구대 확대 · 치안↑ 재정 부담' },
    fireBudget: { icon: '🚒', title: '소방·재난 예산 확대', desc: '특수소방대·장비 확충 · 재난 피해↓ 재정 부담' },
    healthMore: { icon: '🏥', title: '공공의료 확대', desc: '청해의료원·청해대병원 지원 · 건강↑ 재정 부담' }
  };
  D.POLICY_GROUPS = [
    { title: '도시 조례', keys: ['curfew', 'crackdown', 'env'] },
    { title: '교통', keys: ['freeTransit', 'busMore'] },
    { title: '안전·복지 예산', keys: ['policeMore', 'fireBudget', 'healthMore'] }
  ];

  D.EVENTS = {
    typhoon: { name: '태풍 주의보', icon: '🌪️', dur: 300, tone: 'bad', desc: '강풍·호우로 해안 도로와 항구가 마비됩니다.' },
    fire: { name: '해금공단 화재', icon: '🔥', dur: 150, tone: 'bad', desc: '해금공업단지·청해제철 인근에서 화재가 발생해 특수소방대와 청해소방서가 출동합니다.' },
    factory: { name: '해성 신공장 발표', icon: '🏗️', dur: 420, tone: 'good', desc: '해성그룹이 해금구에 대규모 신공장 투자를 발표합니다.' },
    fireworks: { name: '송포 불꽃축제', icon: '🎆', dur: 300, tone: 'good', desc: '송포 해변에서 불꽃축제가 열려 관광객이 몰려듭니다.' },
    steel_boost: { name: '청해제철 생산 증가', icon: '🏭', dur: 420, tone: 'good', desc: '청해제철이 생산량을 대폭 늘려 철강 수출과 항만 원료 반입이 급증합니다.' },
    steel_strike: { name: '청해제철 파업', icon: '✊', dur: 360, tone: 'bad', desc: '임금 협상 결렬로 청해제철 노조가 총파업에 들어갑니다.' },
    port: { name: '청해항 물류 대란', icon: '🚢', dur: 300, tone: 'bad', desc: '컨테이너 적체로 청해항 물류가 마비됩니다.' },
    subway_delay: { name: '지하철 1호선 연착', icon: '🚇', dur: 120, tone: 'bad', desc: '신호 장애로 지하철 1호선이 전 구간 연착 운행 중입니다.' },
    taxi_refuse: { name: '택시 승차거부·할증 논란', icon: '🚕', dur: 150, tone: 'bad', desc: '심야 택시 승차거부와 할증 논란이 커지고 있습니다.' }
  };
  D.EVENT_ORDER = ['typhoon', 'fire', 'factory', 'fireworks', 'steel_boost', 'steel_strike', 'port', 'subway_delay', 'taxi_refuse'];

  D.METRICS = [
    { key: 'approval', name: '지지율', icon: '📊', color: '#2c6fb7', unit: '%' },
    { key: 'economy', name: '경제', icon: '💰', color: '#2e9d78', unit: '' },
    { key: 'safety', name: '치안', icon: '🚓', color: '#3c66ad', unit: '' },
    { key: 'happiness', name: '행복', icon: '😊', color: '#d97a3f', unit: '' },
    { key: 'health', name: '의료·건강', icon: '🏥', color: '#c04a7a', unit: '' },
    { key: 'congestion', name: '교통혼잡', icon: '🚦', color: '#b4552a', unit: '%', invert: true }
  ];

  D.COMPANIES = {
    haesung: {
      id: 'haesung', name: '해성그룹', en: 'HAESUNG GROUP', emoji: '🚢', color: '#31558c',
      tags: ['재벌', '조선', '해운', '종합기업', '청해군', '어선', '해성중공업', '해성 조선소', '해천구', '해성그룹 본사', '신공장'],
      desc: '청해군 시절 작은 어선 한 척으로 시작해 해금구 공업단지와 조선소를 키워낸 청해특별시 원조 재벌 대기업. 본사는 해천구에 있다.'
    },
    steel: {
      id: 'steel', name: '청해제철', en: 'CHEONGHAE STEEL', emoji: '🏭', color: '#b4552a',
      tags: ['제철', '철강', '대기업', '해금구', '공업단지', '제철소', '종합제철소', '고로', '용광로', '해금역', '청해항', '원료', '철광석', '석탄', '생산량', '파업', '임금', '야간 조업'],
      desc: '해성그룹과 쌍벽을 이루는 철강 대기업. 해금구의 대형 종합제철소에서 고로(용광로)를 돌리며 철강을 생산하고, 청해항에서 하역한 철광석·석탄을 해금역 화물선로로 공급받는다.'
    }
  };

  /* 새 주민 추가용 성향(아키타입) 목록 */
  D.ARCH_LIST = [
    { key: 'citizen', label: '일반 시민' }, { key: 'office', label: '직장인' }, { key: 'student', label: '대학생' },
    { key: 'fisher', label: '어부·어민' }, { key: 'merchant', label: '시장 상인' }, { key: 'owner', label: '식당 사장' },
    { key: 'factory', label: '공장 노동자' }, { key: 'portworker', label: '항만 노동자' }, { key: 'steelworker', label: '청해제철 직원' },
    { key: 'steelunion', label: '청해제철 노조' }, { key: 'chaebol', label: '기업 임원' }, { key: 'civil', label: '공무원' },
    { key: 'tourist', label: '관광객' }, { key: 'influencer', label: '인플루언서' }, { key: 'founder', label: '창업가' },
    { key: 'barista', label: '카페 직원' }, { key: 'taxi', label: '택시 기사' }, { key: 'homemaker', label: '주부' },
    { key: 'activist', label: '시민단체 활동가' }, { key: 'parttime', label: '아르바이트생' }, { key: 'trucker', label: '화물차 기사' },
    { key: 'aide', label: '보좌관' }, { key: 'paramedic', label: '의료진' }, { key: 'firefighter', label: '소방관' }, { key: 'officer', label: '경찰관' }
  ];
  D.ARCH_LABEL = {};
  D.ARCH_LIST.forEach(function (a) { D.ARCH_LABEL[a.key] = a.label; });

  D.TRAIN_INFO = {
    ktx: { name: '청해호 (여객열차)', color: '#2f6db3' },
    freightHaesung: { name: '해성그룹 화물열차', color: '#31558c' },
    freightSteel: { name: '청해제철 원료 화물열차', color: '#b4552a' },
    subway: { name: '지하철 1호선 열차', color: '#0b7fb3' }
  };

})(window.CH);
