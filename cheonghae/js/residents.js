/* 청해특별시 v1.1 — AI 주민 48인 + 커스텀 주민 기본값 */
(function (CH) {
  'use strict';
  var D = CH.DB;

  function R(t, place, label, icon) { return [t, place, label, icon]; }

  D.RESIDENTS = [
    {
      id: 'jeong', name: '정만수', emoji: '🕴️', color: '#5b55b8', arch: 'chaebol', role: '해성그룹 상무',
      district: 'haecheon', root: '토박이', age: 46, transport: 'car',
      bio: '어선 한 척으로 시작한 해성그룹의 3세 임원. 해천구 본사 타워에서 청해의 산업을 설계한다.',
      home: { x: 1038, y: 316 }, taxHate: 1.3,
      support: { curfew: 0.2, crackdown: 0.1, env: -0.9, freeTransit: -0.3, busMore: -0.2, policeMore: 0.3, fireBudget: 0.4, healthMore: 0.2 },
      routine: [R('06:40', 'home', '기상·경제지 확인', '📰'), R('07:40', 'hq', '해성그룹 본사 출근', '🏢'),
        R('12:00', 'finance', '금융타워 비즈니스 런치', '🍽️'), R('13:00', 'hq', '본사 경영회의', '💼'),
        R('18:30', 'hq', '임원 회의·야근', '🌙'), R('20:30', 'finance', '저녁 식사', '🍷'), R('22:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'han', name: '한동철', emoji: '👷', color: '#3f6d99', arch: 'shipyard', role: '해성그룹 조선소 반장',
      district: 'haegeum', root: '토박이', age: 52, transport: 'walk',
      bio: '청해군 시절 조선소 견습공으로 들어와 30년째 용접 불꽃을 보고 있다.',
      home: { x: 344, y: 336 }, taxHate: 0.8,
      support: { curfew: -0.3, crackdown: 0, env: -0.6, freeTransit: 0.6, busMore: 0.5, policeMore: 0.2, fireBudget: 0.6, healthMore: 0.6 },
      routine: [R('06:00', 'home', '기상·아침', '☀️'), R('07:00', 'shipyard', '조선소 현장 점검', '🔧'),
        R('12:00', 'geum_diner', '식당가 점심', '🍚'), R('13:00', 'shipyard', '선박 건조 작업', '🚢'),
        R('18:00', 'geum_diner', '퇴근 후 한 잔', '🍺'), R('20:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'kang', name: '강태복', emoji: '⚓', color: '#2f6a86', arch: 'portworker', role: '청해항 크레인 기사',
      district: 'haegeum', root: '토박이', age: 50, transport: 'bus',
      bio: '청해항 5번 크레인 담당. 컨테이너와 청해제철 철광석을 나르는 야간 하역의 베테랑.',
      home: { x: 632, y: 336 }, taxHate: 0.8,
      support: { curfew: -0.2, crackdown: 0, env: -0.4, freeTransit: 0.7, busMore: 0.6, policeMore: 0.2, fireBudget: 0.9, healthMore: 0.5 },
      routine: [R('05:30', 'home', '기상·출근 준비', '☀️'), R('06:30', 'port', '청해항 크레인 운전', '🏗️'),
        R('12:00', 'geum_diner', '식당가 점심', '🍚'), R('13:00', 'port', '오후 하역 작업', '📦'),
        R('17:30', 'geum_diner', '야시장 저녁', '🍢'), R('20:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'kimh', name: '김하늘', emoji: '🔧', color: '#57708f', arch: 'factory', role: '해금공단 공장 노동자',
      district: 'haegeum', root: '토박이', age: 34, transport: 'bus',
      bio: '해금공업단지 조립 라인 3년 차. 야근과 교대 근무가 일상이다.',
      home: { x: 344, y: 366 }, taxHate: 0.9,
      support: { curfew: -0.3, crackdown: 0, env: -0.5, freeTransit: 0.7, busMore: 0.6, policeMore: 0.2, fireBudget: 0.8, healthMore: 0.6 },
      routine: [R('06:30', 'home', '기상', '☀️'), R('07:30', 'factory', '해금공단 조립 라인', '⚙️'),
        R('12:00', 'geum_diner', '점심', '🍚'), R('13:00', 'factory', '오후 생산', '⚙️'),
        R('18:00', 'geum_diner', '야시장 저녁', '🍢'), R('21:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'yoon', name: '윤소라', emoji: '🥤', color: '#b06a8b', arch: 'parttime', role: '청해항 편의점 야간 알바',
      district: 'haegeum', root: '토박이', age: 24, transport: 'walk',
      bio: '대학 등록금과 월세를 벌려고 낮에는 알바, 밤에는 야간 근무를 뛴다.',
      home: { x: 604, y: 362 }, taxHate: 0.7,
      support: { curfew: -1, crackdown: 0.2, env: 0.4, freeTransit: 0.9, busMore: 0.7, policeMore: 0.1, fireBudget: 0.4, healthMore: 0.6 },
      routine: [R('10:30', 'home', '기상', '☀️'), R('12:30', 'port', '청해항 편의점 근무', '🥤'),
        R('17:30', 'geum_diner', '저녁 간단히', '🍙'), R('18:30', 'port', '야간 근무', '🌙'),
        R('23:30', 'home', '귀가 (막차 걱정)', '🏠')]
    },
    {
      id: 'jo', name: '조성민', emoji: '🚚', color: '#6b7d4a', arch: 'trucker', role: '청해항 컨테이너 트럭 기사',
      district: 'haegeum', root: '토박이', age: 44, transport: 'car',
      bio: '청해항과 해금공단, 해천 신도시를 오가는 화물차 기사. 해안대로 정체를 누구보다 잘 안다.',
      home: { x: 342, y: 402 }, taxHate: 0.9,
      support: { curfew: -0.5, crackdown: 0, env: -0.5, freeTransit: 0.5, busMore: 0.4, policeMore: 0.3, fireBudget: 0.7, healthMore: 0.5 },
      routine: [R('06:30', 'home', '기상', '☀️'), R('07:30', 'port', '컨테이너 트럭 운송', '🚚'),
        R('12:00', 'geum_diner', '점심', '🍚'), R('13:00', 'factory', '공단 납품 운송', '📦'),
        R('18:30', 'geum_diner', '저녁', '🍢'), R('21:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'guk', name: '국도현', emoji: '🔥', color: '#b85c34', arch: 'steelworker', role: '청해제철 제련팀장',
      district: 'haegeum', root: '토박이', age: 48, transport: 'subway',
      bio: '청해제철 종합제철소 고로(용광로) 제련팀장. 1,500도 쇳물 앞에서 20년을 버텼다.',
      home: { x: 674, y: 330 }, taxHate: 0.8,
      support: { curfew: -0.3, crackdown: 0, env: -0.7, freeTransit: 0.6, busMore: 0.5, policeMore: 0.2, fireBudget: 0.9, healthMore: 0.5 },
      routine: [R('06:30', 'home', '기상', '☀️'), R('07:30', 'steel', '청해제철 고로 교대', '🔥'),
        R('12:00', 'geum_diner', '점심', '🍚'), R('13:00', 'steel', '종합제철소 가동', '🏭'),
        R('18:30', 'geum_diner', '저녁', '🍺'), R('21:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'oh', name: '오하늘', emoji: '✊', color: '#9c5238', arch: 'steelunion', role: '청해제철 노동조합 간부',
      district: 'haegeum', root: '토박이', age: 37, transport: 'bus',
      bio: '청해제철 노조 간부. 임금 협상과 원료 화차 점검, 공단 환경 문제까지 챙긴다.',
      home: { x: 350, y: 306 }, taxHate: 0.9,
      support: { curfew: -0.4, crackdown: 0, env: 0.1, freeTransit: 0.7, busMore: 0.6, policeMore: 0, fireBudget: 0.7, healthMore: 0.6 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('08:00', 'steel', '청해제철 노조 사무실', '✊'),
        R('12:00', 'geum_diner', '점심', '🍚'), R('13:00', 'steel', '현장 순회·노조 활동', '📢'),
        R('18:30', 'haegeum_station', '해금역 원료 화차 점검', '🚆'), R('19:30', 'geum_diner', '노조 저녁', '🍻'), R('21:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'bae', name: '배정훈', emoji: '💼', color: '#a34d2c', arch: 'steelboss', role: '청해제철 상무',
      district: 'haecheon', root: '신도시', age: 51, transport: 'car',
      bio: '청해제철 상무. 해천구 금융가와 해금구 제철소를 오가며 생산과 노사 협상을 진두지휘한다.',
      home: { x: 1064, y: 344 }, taxHate: 1.2,
      support: { curfew: 0.1, crackdown: 0.1, env: -0.9, freeTransit: -0.2, busMore: -0.1, policeMore: 0.3, fireBudget: 0.5, healthMore: 0.2 },
      routine: [R('06:50', 'home', '기상', '☀️'), R('07:50', 'steel', '해금 제철소 출근', '🏭'),
        R('12:00', 'geum_diner', '현장 식당 점심', '🍚'), R('13:00', 'steel', '생산·노사 협의회', '📋'),
        R('18:30', 'finance', '해천 금융타워 미팅', '🤝'), R('21:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'choi', name: '최영호', emoji: '🐟', color: '#3b7d99', arch: 'fisher', role: '송포구 어부',
      district: 'songpo', root: '토박이', age: 55, transport: 'walk',
      bio: '새벽 4시 반에 배를 띄우는 송포구 3대째 어부. 어시장 위판이 하루의 시작이다.',
      home: { x: 36, y: 332 }, taxHate: 0.8,
      support: { curfew: 0.1, crackdown: 0.2, env: 0.8, freeTransit: 0.4, busMore: 0.3, policeMore: 0.2, fireBudget: 0.6, healthMore: 0.4 },
      routine: [R('04:30', 'songpo_light', '선착장 출항 준비', '⛵'), R('09:00', 'songpo_market', '어시장 위판', '🐟'),
        R('11:00', 'songpo_hoegol', '선박 정비·납품', '🔧'), R('14:00', 'songpo_market', '오후 어시장', '🐟'),
        R('18:00', 'home', '귀가·휴식', '🏠')]
    },
    {
      id: 'kims', name: '김순자', emoji: '🧺', color: '#c07a3b', arch: 'merchant', role: '송포어시장 상인',
      district: 'songpo', root: '토박이', age: 62, transport: 'walk',
      bio: '30년째 송포어시장에서 해산물을 판다. 새벽 시장의 주인공.',
      home: { x: 150, y: 334 }, taxHate: 1.0,
      support: { curfew: -0.1, crackdown: -0.8, env: 0.5, freeTransit: 0.5, busMore: 0.4, policeMore: 0.4, fireBudget: 0.5, healthMore: 0.4 },
      routine: [R('05:00', 'songpo_market', '새벽 어시장 장사', '🧺'), R('14:00', 'home', '식사·휴식', '🍚'),
        R('16:00', 'songpo_market', '오후 손님 응대', '🐟'), R('19:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'parkb', name: '박복순', emoji: '🦑', color: '#c4643f', arch: 'owner', role: '송포구 횟집 사장',
      district: 'songpo', root: '토박이', age: 58, transport: 'walk',
      bio: '횟집 골목에서 25년째 장사를 한다. 재료값과 관광객 사이에서 매일 줄타기 중.',
      home: { x: 300, y: 338 }, taxHate: 1.1,
      support: { curfew: -0.2, crackdown: -1, env: 0.3, freeTransit: 0.3, busMore: 0.3, policeMore: 0.4, fireBudget: 0.5, healthMore: 0.4 },
      routine: [R('08:30', 'home', '기상', '☀️'), R('09:30', 'songpo_hoegol', '횟집 오픈 준비', '🦑'),
        R('11:30', 'songpo_market', '재료 구매', '🐟'), R('13:00', 'songpo_hoegol', '횟집 장사', '🍽️'),
        R('17:00', 'songpo_hoegol', '저녁 손님 대응', '🍽️'), R('23:00', 'home', '마감 후 귀가', '🏠')]
    },
    {
      id: 'moon', name: '문다은', emoji: '🎒', color: '#c96b8a', arch: 'tourist', role: '송포구 여행 중인 관광객',
      district: 'songpo', root: '외지', age: 23, transport: 'subway',
      bio: '기차를 타고 청해역에 도착해 지하철 1호선으로 송포구에 온 2박 3일 여행객.',
      home: { x: 120, y: 215 }, taxHate: 0.2,
      support: { curfew: -0.6, crackdown: 0.9, env: 0.6, freeTransit: 0.9, busMore: 0.4, policeMore: 0.3, fireBudget: 0.5, healthMore: 0.5 },
      routine: [R('07:30', 'home', '숙소에서 기상', '☀️'), R('08:30', 'songpo_light', '송포등대 일출 산책', '📸'),
        R('10:00', 'songpo_pine', '소나무 해안길 산책', '🌲'), R('11:30', 'songpo_hoegol', '횟집 점심', '🍽️'),
        R('13:30', 'songpo_market', '어시장 구경', '🐟'), R('15:30', 'cafe', '청람 카페거리 원정', '☕'),
        R('18:00', 'songpo_pine', '노을 감상', '🌅'), R('19:30', 'songpo_hoegol', '저녁 회', '🍽️'), R('21:00', 'home', '숙소 복귀', '🏠')]
    },
    {
      id: 'leej', name: '이지민', emoji: '📸', color: '#b34f9c', arch: 'influencer', role: '여행 인플루언서',
      district: 'cheongram', root: '신도시', age: 27, transport: 'taxi',
      bio: '송포구 핫플과 청람구 카페를 주로 다루는 인플루언서. 택시를 타고 촬영지를 전전한다.',
      home: { x: 1405, y: 322 }, taxHate: 0.5,
      support: { curfew: -0.5, crackdown: 0.8, env: 0.6, freeTransit: 0.8, busMore: 0.4, policeMore: 0.1, fireBudget: 0.4, healthMore: 0.4 },
      routine: [R('09:30', 'home', '기상·영상 편집', '☀️'), R('11:00', 'cafe', '카페거리 촬영', '📸'),
        R('13:30', 'songpo_light', '송포 등대 콘텐츠 촬영', '📸'), R('16:00', 'songpo_market', '어시장 먹방 촬영', '🎥'),
        R('18:30', 'songpo_pine', '노을 릴스', '🌅'), R('20:00', 'cafe', '카페거리 편집·미팅', '💻'), R('22:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'lim', name: '임수연', emoji: '🗂️', color: '#3c66ad', arch: 'civil', role: '청해특별시청 주무관',
      district: 'cheonghae', root: '토박이', age: 34, transport: 'subway',
      bio: '시청 민원실 주무관. 정책이 바뀔 때마다 전화를 가장 먼저 받는 사람이다.',
      home: { x: 820, y: 322 }, taxHate: 0.3,
      support: { curfew: 0.3, crackdown: 0.5, env: 0.5, freeTransit: 0.5, busMore: 0.6, policeMore: 0.6, fireBudget: 0.6, healthMore: 0.7 },
      routine: [R('07:40', 'home', '기상', '☀️'), R('08:30', 'cityhall', '시청 민원실 근무', '🗂️'),
        R('12:00', 'plaza', '시청 광장 점심 산책', '🍱'), R('13:00', 'cityhall', '민원·정책 실무', '📑'),
        R('18:30', 'plaza', '퇴근길 산책', '🌇'), R('19:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'hong', name: '홍지혜', emoji: '🎙️', color: '#2c5aa0', arch: 'aide', role: '시장 보좌관',
      district: 'cheonghae', root: '신도시', age: 38, transport: 'subway',
      bio: '청해특별시장을 보좌하는 정책 보좌관. 시장이 결정한 정책을 시민에게 설명한다.',
      home: { x: 920, y: 322 }, taxHate: 0.2,
      support: { curfew: 0.2, crackdown: 0.4, env: 0.4, freeTransit: 0.4, busMore: 0.5, policeMore: 0.5, fireBudget: 0.5, healthMore: 0.5 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('07:50', 'cityhall', '시장님 일정 브리핑', '🎙️'),
        R('12:00', 'plaza', '점심·기자 연락', '🍱'), R('13:00', 'cityhall', '시정 보좌·정책 조율', '📋'),
        R('19:00', 'cityhall', '야근·내일 준비', '🌙'), R('21:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'parks', name: '박성훈', emoji: '🚕', color: '#c99422', arch: 'taxi', role: '청해구 택시 기사',
      district: 'cheonghae', root: '토박이', age: 56, transport: 'taxi',
      bio: '20년 경력 택시 기사. 해안대로와 청해대로를 누구보다 잘 안다.',
      home: { x: 712, y: 330 }, taxHate: 0.9,
      support: { curfew: -0.8, crackdown: 0.1, env: 0.2, freeTransit: -0.9, busMore: -0.6, policeMore: 0.2, fireBudget: 0.4, healthMore: 0.4 },
      routine: [R('05:30', 'home', '택시 출근', '🚕'), R('06:30', 'cityhall', '해안대로 콜 대기', '🚕'),
        R('10:00', 'songpo_market', '송포 관광객 응대', '🚕'), R('14:00', 'finance', '해천 콜 응대', '🚕'),
        R('18:30', 'port', '청해항 퇴근길 콜', '🚕'), R('21:30', 'geum_diner', '저녁', '🍜'), R('22:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'go', name: '고태현', emoji: '💳', color: '#6558c7', arch: 'office', role: '해천구 영끌 직장인',
      district: 'haecheon', root: '신도시', age: 33, transport: 'car',
      bio: '해천 금융타워 증권사 직원. 무리한 대출로 아파트를 산 영끌 세대.',
      home: { x: 1250, y: 324 }, taxHate: 1.0,
      support: { curfew: -0.3, crackdown: 0.3, env: 0.2, freeTransit: 0.8, busMore: 0.5, policeMore: 0.2, fireBudget: 0.4, healthMore: 0.5 },
      routine: [R('07:20', 'home', '기상', '☀️'), R('08:10', 'finance', '해천 금융타워 출근', '💼'),
        R('12:00', 'haecheon_mall', '해천 상가 점심', '🍱'), R('13:00', 'finance', '업무·야근 준비', '💻'),
        R('18:30', 'finance', '야근', '🌙'), R('21:00', 'haecheon_mall', '늦은 저녁', '🍜'), R('22:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'shin', name: '신유빈', emoji: '🌷', color: '#8a63c9', arch: 'homemaker', role: '해천구 신도시 주부',
      district: 'haecheon', root: '신도시', age: 42, transport: 'car',
      bio: '해천구 아파트에 사는 두 아이 엄마. 중앙공원과 시립도서관, 학교를 오간다.',
      home: { x: 1342, y: 322 }, taxHate: 0.6,
      support: { curfew: 0.8, crackdown: 0.4, env: 0.8, freeTransit: 0.8, busMore: 0.5, policeMore: 0.5, fireBudget: 0.6, healthMore: 0.8 },
      routine: [R('07:30', 'home', '가족 아침 준비', '☀️'), R('09:30', 'centralpark', '중앙공원 산책', '🌳'),
        R('11:30', 'haecheon_mall', '장보기', '🛒'), R('13:00', 'home', '집안일·점심', '🍚'),
        R('14:40', 'haecheon_school', '해천고 아이 하원', '🎒'), R('16:00', 'haecheon_library', '시립도서관 들르기', '📚'),
        R('17:30', 'haecheon_mall', '저녁거리 장보기', '🛒'), R('19:00', 'home', '저녁·휴식', '🏠')]
    },
    {
      id: 'baed', name: '배도윤', emoji: '💻', color: '#2e9077', arch: 'student', role: '청해대 공대생',
      district: 'cheongram', root: '신도시', age: 22, transport: 'subway',
      bio: '청해대 컴퓨터공학과 3학년. 지하철 1호선으로 대학과 도서관, 카페거리를 오간다.',
      home: { x: 1550, y: 330 }, taxHate: 0.3,
      support: { curfew: -0.9, crackdown: 0.3, env: 0.6, freeTransit: 1, busMore: 0.6, policeMore: 0, fireBudget: 0.4, healthMore: 0.5 },
      routine: [R('08:20', 'home', '기상·등교', '☀️'), R('09:00', 'uni', '청해대 공대 수업', '💻'),
        R('12:00', 'cafe', '카페거리 점심·과제', '☕'), R('13:00', 'uni', '실험실·팀플', '🔬'),
        R('15:30', 'haecheon_library', '시립도서관 자료조사', '📚'), R('17:30', 'cafe', '카페거리 스터디', '📖'),
        R('19:00', 'startup', '창업 동아리', '🚀'), R('21:00', 'cafe', '야간 카페 스터디', '☕'), R('22:30', 'home', '기숙사 귀가', '🏠')]
    },
    {
      id: 'kwon', name: '권채원', emoji: '🚀', color: '#219a80', arch: 'founder', role: '청람구 스타트업 창업가',
      district: 'cheongram', root: '신도시', age: 29, transport: 'car',
      bio: '청해대 출신 창업가. 스타트업 밸리에서 해양 데이터 스타트업을 꾸리고 있다.',
      home: { x: 1672, y: 336 }, taxHate: 1.1,
      support: { curfew: -0.2, crackdown: 0.2, env: 0.3, freeTransit: 0.7, busMore: 0.5, policeMore: 0.3, fireBudget: 0.4, healthMore: 0.4 },
      routine: [R('08:30', 'home', '기상', '☀️'), R('09:30', 'startup', '스타트업 밸리 근무', '🚀'),
        R('12:30', 'cafe', '카페거리 점심 미팅', '☕'), R('13:30', 'startup', '개발·투자 미팅', '💻'),
        R('19:30', 'cafe', '팀 저녁·네트워킹', '🍻'), R('22:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'leeha', name: '이하은', emoji: '☕', color: '#1f8f73', arch: 'barista', role: '청년 카페거리 바리스타',
      district: 'cheongram', root: '토박이', age: 26, transport: 'bus',
      bio: '청람구 바다 뷰 카페 바리스타. 카페거리 영업을 누구보다 가까이서 본다.',
      home: { x: 1620, y: 326 }, taxHate: 0.7,
      support: { curfew: -0.4, crackdown: 0.3, env: 0.5, freeTransit: 0.9, busMore: 0.5, policeMore: 0.1, fireBudget: 0.4, healthMore: 0.5 },
      routine: [R('07:30', 'home', '기상', '☀️'), R('08:00', 'cafe', '카페거리 오픈 준비', '☕'),
        R('12:00', 'cafe', '런치타임 바리스타', '☕'), R('16:00', 'cafe', '오후 손님 응대', '☕'),
        R('18:30', 'cliff', '해안 전망대 산책', '🌊'), R('20:00', 'cafe', '저녁 영업', '☕'), R('21:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'kimy', name: '김영식', emoji: '📣', color: '#4f6d8a', arch: 'activist', role: '청해시민연대 활동가',
      district: 'cheonghae', root: '토박이', age: 41, transport: 'subway',
      bio: '시민단체 활동가. 시청 광장에서 집회와 시민 상담을 이끈다.',
      home: { x: 1010, y: 330 }, taxHate: 0.8,
      support: { curfew: -0.5, crackdown: 0.6, env: 0.9, freeTransit: 0.9, busMore: 0.7, policeMore: -0.2, fireBudget: 0.4, healthMore: 0.9 },
      routine: [R('08:30', 'home', '기상', '☀️'), R('09:30', 'plaza', '시청 광장 홍보·상담', '📣'),
        R('12:00', 'plaza', '점심·시민 상담', '🍱'), R('14:00', 'plaza', '시청 광장 집회', '📣'),
        R('18:00', 'plaza', '집회 정리', '📢'), R('19:30', 'home', '귀가·글쓰기', '🏠')]
    },

    /* ===== v1.1 신규 주민 25인 (총 48명) ===== */
    /* 송포구 */
    {
      id: 'cha', name: '차만복', emoji: '🎣', color: '#3f7f9c', arch: 'fisher', role: '송포구 어선 선장',
      district: 'songpo', root: '토박이', age: 49, transport: 'walk',
      bio: '새벽 조업을 이끄는 어선 선장. 어시장 경매와 관광객 바가지 논란을 가까이서 지켜본다.',
      home: { x: 70, y: 346 },
      routine: [R('04:40', 'songpo_light', '선착장 출항 준비', '⛵'), R('08:30', 'songpo_market', '어시장 경매', '🐟'),
        R('12:00', 'songpo_hoegol', '점심', '🍽️'), R('14:00', 'songpo_pine', '그물 정비·휴식', '🪢'), R('18:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'hanm', name: '한말순', emoji: '🦐', color: '#c4733e', arch: 'merchant', role: '송포어시장 건어물 상인',
      district: 'songpo', root: '토박이', age: 57, transport: 'walk',
      bio: '송포어시장 건어물 가게 20년 차. 가격표 의무화 조례를 두고 상인들과 매일 이야기를 나눈다.',
      home: { x: 110, y: 320 },
      routine: [R('05:30', 'songpo_market', '새벽 시장 장사', '🧺'), R('12:30', 'home', '점심·휴식', '🍚'),
        R('15:00', 'songpo_market', '오후 손님 응대', '🦐'), R('19:00', 'songpo_hoegol', '저녁', '🍽️'), R('20:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'seoo', name: '서재호', emoji: '🍽️', color: '#c05a3a', arch: 'owner', role: '송포 횟집 골목 식당 사장',
      district: 'songpo', root: '신도시', age: 43, transport: 'walk',
      bio: '해천구에서 내려와 횟집 골목에 가게를 낸 사장. 관광객도 단골도 모두 잡겠다는 목표다.',
      home: { x: 300, y: 350 },
      routine: [R('08:30', 'home', '기상', '☀️'), R('09:30', 'songpo_market', '재료 구매', '🐟'),
        R('11:30', 'songpo_hoegol', '횟집 오픈', '🍽️'), R('17:00', 'songpo_hoegol', '저녁 손님 대응', '🦑'), R('22:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'baekh', name: '백수빈', emoji: '🍦', color: '#b06a8b', arch: 'parttime', role: '송포등대 카페 아르바이트생',
      district: 'songpo', root: '외지', age: 21, transport: 'bus',
      bio: '청람구에서 버스를 타고 출근하는 대학생 아르바이트생. 등대 노을을 매일 보며 산다.',
      home: { x: 120, y: 215 },
      routine: [R('09:30', 'home', '기상·등교 준비', '☀️'), R('11:00', 'songpo_hoegol', '카페 근무', '🍦'),
        R('15:00', 'songpo_light', '등대 앞 산책', '📸'), R('17:00', 'songpo_hoegol', '저녁 영업', '☕'), R('21:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'sim', name: '심경호', emoji: '🚓', color: '#3c66ad', arch: 'officer', role: '송포지구대 순경',
      district: 'songpo', root: '토박이', age: 31, transport: 'subway',
      bio: '관광 성수기 바가지 신고와 야간 순찰을 담당하는 송포지구대 순경.',
      home: { x: 60, y: 322 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('08:00', 'songpo_police', '지구대 근무', '🚓'),
        R('12:00', 'songpo_hoegol', '점심', '🍱'), R('13:00', 'songpo_market', '시장 순찰', '🚔'),
        R('18:30', 'songpo_pine', '해안길 순찰', '🚓'), R('21:30', 'home', '귀가', '🏠')]
    },

    /* 해금구 */
    {
      id: 'mad', name: '마동혁', emoji: '⚙️', color: '#57708f', arch: 'factory', role: '해금공단 용접공',
      district: 'haegeum', root: '토박이', age: 39, transport: 'bus',
      bio: '해금공업단지 10년 차 용접공. 조선소와 공단을 오가며 매일 불꽃과 씨름한다.',
      home: { x: 344, y: 346 },
      routine: [R('06:30', 'home', '기상', '☀️'), R('07:30', 'factory', '공단 용접 작업', '⚙️'),
        R('12:00', 'geum_diner', '점심', '🍚'), R('13:00', 'shipyard', '조선소 협력 작업', '🔧'),
        R('18:00', 'geum_diner', '저녁', '🍢'), R('20:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'koh', name: '고한수', emoji: '🏗️', color: '#2f6a86', arch: 'portworker', role: '청해항 갠트리 크레인 조종사',
      district: 'haegeum', root: '토박이', age: 45, transport: 'bus',
      bio: '청해항 갠트리 크레인의 30m 높이 운전석을 지키는 베테랑 조종사.',
      home: { x: 600, y: 344 },
      routine: [R('06:00', 'home', '기상', '☀️'), R('07:00', 'port', '갠트리 크레인 조종', '🏗️'),
        R('12:00', 'geum_diner', '점심', '🍚'), R('13:00', 'port', '컨테이너 하역', '📦'),
        R('18:00', 'geum_diner', '저녁', '🍢'), R('21:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'sunw', name: '선우진', emoji: '🔥', color: '#b85c34', arch: 'steelworker', role: '청해제철 고로 주조공',
      district: 'haegeum', root: '토박이', age: 36, transport: 'subway',
      bio: '청해제철 종합제철소 고로에서 쇳물을 다루는 주조공. 밤에도 꺼지지 않는 불빛 속에서 산다.',
      home: { x: 660, y: 346 },
      routine: [R('06:00', 'home', '기상', '☀️'), R('07:00', 'steel', '고로 주조 교대', '🔥'),
        R('12:00', 'geum_diner', '점심', '🍚'), R('13:00', 'steel', '제강동 작업', '🏭'),
        R('18:30', 'haegeum_station', '해금역 화차 확인', '🚆'), R('20:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'bangj', name: '방재웅', emoji: '✊', color: '#9c5238', arch: 'steelunion', role: '청해제철 노조 집행부',
      district: 'haegeum', root: '토박이', age: 42, transport: 'bus',
      bio: '청해제철 노조 집행부 간부. 임금 협상과 원료 화차 운행 문제를 챙긴다.',
      home: { x: 360, y: 294 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('08:00', 'steel', '노조 사무실', '✊'),
        R('12:00', 'geum_diner', '점심', '🍚'), R('13:00', 'steel', '현장 순회', '📢'),
        R('18:30', 'haegeum_station', '화차 점검', '🚆'), R('20:00', 'geum_diner', '저녁', '🍺'), R('21:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'hah', name: '하수민', emoji: '🚑', color: '#c0392b', arch: 'paramedic', role: '해금 공단 특수소방대 구급대원',
      district: 'haegeum', root: '토박이', age: 30, transport: 'car',
      bio: '공단 화재와 산업재해 현장에 가장 먼저 달려가는 특수소방대 구급대원.',
      home: { x: 480, y: 300 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('08:00', 'haegeum_fire', '구급대 출동 대기', '🚑'),
        R('12:00', 'geum_diner', '점심', '🍱'), R('13:00', 'haegeum_fire', '장비 점검·훈련', '🚒'),
        R('18:30', 'geum_diner', '저녁', '🍜'), R('21:00', 'home', '귀가', '🏠')]
    },

    /* 청해구 */
    {
      id: 'yunt', name: '윤태건', emoji: '🚒', color: '#c0392b', arch: 'firefighter', role: '청해소방서 소방관',
      district: 'cheonghae', root: '토박이', age: 35, transport: 'subway',
      bio: '청해소방서 소방관. 해금 공단 특수소방대와 함께 전역 화재에 출동한다.',
      home: { x: 880, y: 322 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('08:00', 'cheonghae_fire', '소방서 근무', '🚒'),
        R('12:00', 'plaza', '점심', '🍱'), R('13:00', 'cheonghae_fire', '훈련·장비 점검', '🚒'),
        R('18:30', 'plaza', '저녁 산책', '🌇'), R('20:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'chob', name: '조은결', emoji: '🚓', color: '#3c66ad', arch: 'officer', role: '청해경찰청 교통경찰',
      district: 'cheonghae', root: '토박이', age: 33, transport: 'subway',
      bio: '해안대로와 청해대로 러시아워 교통을 관리하는 교통경찰.',
      home: { x: 950, y: 322 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('07:40', 'police', '교통 단속 출근', '🚓'),
        R('12:00', 'plaza', '점심', '🍱'), R('13:00', 'police', '순찰·신고 대응', '🚔'),
        R('18:30', 'plaza', '퇴근길 정리', '🌇'), R('20:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'seog', name: '서가람', emoji: '🗂️', color: '#2c5aa0', arch: 'civil', role: '청해특별시청 세무 담당',
      district: 'cheonghae', root: '신도시', age: 29, transport: 'subway',
      bio: '시청 세무 부서 주무관. 세율이 바뀔 때마다 문의 전화를 가장 많이 받는다.',
      home: { x: 800, y: 308 },
      routine: [R('07:40', 'home', '기상', '☀️'), R('08:30', 'cityhall', '세무 담당 근무', '🗂️'),
        R('12:00', 'plaza', '시청 광장 점심', '🍱'), R('13:00', 'cityhall', '세율·민원 실무', '📑'),
        R('18:30', 'plaza', '퇴근 산책', '🌇'), R('19:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'jin', name: '진소율', emoji: '⚖️', color: '#4d6d8f', arch: 'office', role: '청해지방법원 사무관',
      district: 'cheonghae', root: '토박이', age: 38, transport: 'subway',
      bio: '청해지방법원 사무관. 시민 소송과 민원 기록을 정리하다 보면 도시의 갈등이 다 보인다.',
      home: { x: 740, y: 320 },
      routine: [R('07:20', 'home', '기상', '☀️'), R('08:10', 'court', '법원 출근', '⚖️'),
        R('12:00', 'plaza', '점심', '🍱'), R('13:00', 'court', '재판 기록·민원', '📋'),
        R('18:30', 'plaza', '퇴근길 산책', '🌇'), R('20:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'mun', name: '문지오', emoji: '🏥', color: '#c04a7a', arch: 'paramedic', role: '청해의료원 응급실 간호사',
      district: 'cheonghae', root: '신도시', age: 28, transport: 'bus',
      bio: '청해의료원 응급실 간호사. 태풍과 재난 이벤트 때 가장 바빠지는 사람이다.',
      home: { x: 970, y: 330 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('08:00', 'cheonghae_hospital', '응급실 근무', '🏥'),
        R('12:00', 'plaza', '점심', '🍱'), R('13:00', 'cheonghae_hospital', '응급 대응', '🚑'),
        R('18:30', 'plaza', '저녁 산책', '🌇'), R('21:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'nad', name: '나대호', emoji: '🚔', color: '#1f3b73', arch: 'officer', role: '청해경찰청 형사',
      district: 'cheonghae', root: '토박이', age: 44, transport: 'car',
      bio: '20년 경력 청해경찰청 형사. 관광지 바가지 신고와 공단 사고 조사를 도맡는다.',
      home: { x: 1000, y: 310 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('08:00', 'police', '형사팀 출근', '🚔'),
        R('12:00', 'plaza', '점심', '🍱'), R('13:00', 'police', '수사·현장 확인', '🔎'),
        R('18:30', 'plaza', '저녁', '🍜'), R('21:00', 'home', '귀가', '🏠')]
    },

    /* 해천구 */
    {
      id: 'cheon', name: '천도윤', emoji: '🏙️', color: '#6558c7', arch: 'office', role: '해성그룹 본사 전략기획실',
      district: 'haecheon', root: '신도시', age: 31, transport: 'subway',
      bio: '해성그룹 본사 전략기획실 대리. 신사업 보고서를 쓰며 해금구 신공장 투자안을 준비했다.',
      home: { x: 1150, y: 320 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('07:50', 'hq', '해성그룹 본사 출근', '🏢'),
        R('12:00', 'haecheon_mall', '점심', '🍱'), R('13:00', 'hq', '전략기획 회의', '💼'),
        R('18:30', 'hq', '야근', '🌙'), R('21:00', 'haecheon_mall', '저녁', '🍜'), R('22:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'ohs', name: '오세라', emoji: '💳', color: '#675ac0', arch: 'office', role: '해천 금융타워 펀드매니저',
      district: 'haecheon', root: '신도시', age: 35, transport: 'subway',
      bio: '해천 금융타워 증권사 펀드매니저. 도시 경제 지표와 해성그룹 주가를 매일 추적한다.',
      home: { x: 1090, y: 300 },
      routine: [R('07:10', 'home', '기상', '☀️'), R('08:00', 'finance', '금융타워 출근', '💳'),
        R('12:00', 'haecheon_mall', '점심 미팅', '🍱'), R('13:00', 'finance', '펀드 운용', '📈'),
        R('18:30', 'finance', '시장 마감 점검', '💻'), R('21:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'gong', name: '공은채', emoji: '🌷', color: '#8a63c9', arch: 'homemaker', role: '해천 신도시 아파트 주민',
      district: 'haecheon', root: '신도시', age: 37, transport: 'car',
      bio: '해천 신도시 아파트 주민. 중앙공원과 도서관, 상가를 오가며 동네 소식을 챙긴다.',
      home: { x: 1320, y: 306 },
      routine: [R('07:30', 'home', '가족 아침 준비', '☀️'), R('09:30', 'centralpark', '중앙공원 산책', '🌳'),
        R('11:30', 'haecheon_mall', '장보기', '🛒'), R('13:00', 'home', '집안일·점심', '🍚'),
        R('15:00', 'haecheon_library', '시립도서관', '📚'), R('17:30', 'haecheon_mall', '저녁거리', '🛒'), R('19:00', 'home', '저녁·휴식', '🏠')]
    },
    {
      id: 'ryu', name: '류지안', emoji: '🎓', color: '#2e9077', arch: 'student', role: '해천고등학교 3학년',
      district: 'haecheon', root: '신도시', age: 18, transport: 'bus',
      bio: '해천고등학교 3학년 수험생. 시립도서관과 카페거리 스터디 카페를 전전한다.',
      home: { x: 1260, y: 300 },
      routine: [R('07:30', 'home', '기상·등교', '☀️'), R('08:20', 'haecheon_school', '해천고 수업', '🎓'),
        R('13:00', 'haecheon_mall', '점심', '🍱'), R('14:30', 'haecheon_library', '도서관 공부', '📚'),
        R('18:30', 'haecheon_mall', '저녁', '🍜'), R('20:00', 'haecheon_library', '야간 자습', '📖'), R('22:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'hwang', name: '황미르', emoji: '☕', color: '#1f8f73', arch: 'barista', role: '해천 상가 카페 매니저',
      district: 'haecheon', root: '신도시', age: 27, transport: 'subway',
      bio: '해천 상가 카페 매니저. 직장인 손님들의 출근길 커피를 책임진다.',
      home: { x: 1340, y: 300 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('07:50', 'haecheon_mall', '카페 오픈', '☕'),
        R('12:00', 'haecheon_mall', '런치타임', '🥪'), R('16:00', 'centralpark', '휴식 산책', '🌳'),
        R('17:30', 'haecheon_mall', '저녁 영업', '☕'), R('21:30', 'home', '귀가', '🏠')]
    },

    /* 청람구 */
    {
      id: 'jeon', name: '전하람', emoji: '🧪', color: '#2e9077', arch: 'student', role: '청해대 화학과 대학원생',
      district: 'cheongram', root: '신도시', age: 25, transport: 'subway',
      bio: '청해대 화학과 대학원생. 연구실과 카페거리를 오가며 밤늦게까지 실험한다.',
      home: { x: 1520, y: 310 },
      routine: [R('08:30', 'home', '기상', '☀️'), R('09:00', 'uni', '청해대 연구실', '🧪'),
        R('12:30', 'cafe', '카페거리 점심', '☕'), R('13:30', 'uni', '실험·논문', '🔬'),
        R('18:30', 'cafe', '저녁·스터디', '📖'), R('21:30', 'uni', '야간 실험', '🧪'), R('23:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'sung', name: '성시우', emoji: '🚀', color: '#219a80', arch: 'founder', role: '스타트업 밸리 앱 개발자',
      district: 'cheongram', root: '신도시', age: 32, transport: 'car',
      bio: '스타트업 밸리에서 해양 관광 앱을 만드는 창업가. 송포구 상인들과 협업 중이다.',
      home: { x: 1660, y: 310 },
      routine: [R('08:30', 'home', '기상', '☀️'), R('09:30', 'startup', '스타트업 밸리 개발', '🚀'),
        R('12:30', 'cafe', '점심 미팅', '☕'), R('13:30', 'startup', '앱 개발·투자 미팅', '💻'),
        R('19:30', 'cafe', '팀 저녁·네트워킹', '🍻'), R('22:00', 'home', '귀가', '🏠')]
    },
    {
      id: 'limc', name: '임초아', emoji: '🥐', color: '#1f8f73', arch: 'barista', role: '청년 카페거리 베이커 카페 직원',
      district: 'cheongram', root: '토박이', age: 24, transport: 'bus',
      bio: '청람구 카페거리 베이커 카페 직원. 바다 뷰 창가 자리를 놓고 손님들이 줄을 선다.',
      home: { x: 1600, y: 340 },
      routine: [R('07:30', 'home', '기상', '☀️'), R('08:30', 'cafe', '베이커 카페 오픈', '🥐'),
        R('12:00', 'cafe', '점심 손님 응대', '☕'), R('16:00', 'cliff', '해안 전망대 산책', '🌊'),
        R('18:00', 'cafe', '저녁 영업', '☕'), R('21:30', 'home', '귀가', '🏠')]
    },
    {
      id: 'namg', name: '남기석', emoji: '📚', color: '#3c66ad', arch: 'office', role: '청해대 교수',
      district: 'cheongram', root: '신도시', age: 47, transport: 'subway',
      bio: '청해대 도시공학과 교수. 해천 신도시와 송포구 개발 갈등을 연구 주제로 삼고 있다.',
      home: { x: 1490, y: 340 },
      routine: [R('07:00', 'home', '기상', '☀️'), R('08:00', 'uni', '청해대 강의', '📚'),
        R('12:00', 'cafe', '카페거리 점심', '☕'), R('13:00', 'uni', '연구·학생 상담', '🏫'),
        R('18:00', 'cliff', '해안 전망대 산책', '🌊'), R('20:00', 'home', '귀가·집필', '🏠')]
    }
  ];

  /* 커스텀 주민용 기본 성향 */
  D.ARCH_DEFAULT = {
    citizen: [0.8, { curfew: -0.2, crackdown: 0.3, env: 0.4, freeTransit: 0.7, busMore: 0.4, policeMore: 0.3, fireBudget: 0.5, healthMore: 0.6 }],
    office: [1.0, { curfew: -0.3, crackdown: 0.2, env: 0.2, freeTransit: 0.8, busMore: 0.6, policeMore: 0.2, fireBudget: 0.4, healthMore: 0.5 }],
    student: [0.3, { curfew: -0.9, crackdown: 0.3, env: 0.6, freeTransit: 1, busMore: 0.6, policeMore: 0, fireBudget: 0.4, healthMore: 0.5 }],
    fisher: [0.8, { curfew: 0.1, crackdown: 0.2, env: 0.8, freeTransit: 0.4, busMore: 0.3, policeMore: 0.2, fireBudget: 0.6, healthMore: 0.4 }],
    merchant: [1.0, { curfew: -0.1, crackdown: -0.8, env: 0.5, freeTransit: 0.5, busMore: 0.4, policeMore: 0.4, fireBudget: 0.5, healthMore: 0.4 }],
    owner: [1.1, { curfew: -0.2, crackdown: -1, env: 0.3, freeTransit: 0.3, busMore: 0.3, policeMore: 0.4, fireBudget: 0.5, healthMore: 0.4 }],
    factory: [0.9, { curfew: -0.3, crackdown: 0, env: -0.5, freeTransit: 0.7, busMore: 0.6, policeMore: 0.2, fireBudget: 0.8, healthMore: 0.6 }],
    portworker: [0.8, { curfew: -0.2, crackdown: 0, env: -0.4, freeTransit: 0.7, busMore: 0.6, policeMore: 0.2, fireBudget: 0.9, healthMore: 0.5 }],
    steelworker: [0.8, { curfew: -0.3, crackdown: 0, env: -0.7, freeTransit: 0.6, busMore: 0.5, policeMore: 0.2, fireBudget: 0.9, healthMore: 0.5 }],
    steelunion: [0.9, { curfew: -0.4, crackdown: 0, env: 0.1, freeTransit: 0.7, busMore: 0.6, policeMore: 0, fireBudget: 0.7, healthMore: 0.6 }],
    chaebol: [1.3, { curfew: 0.2, crackdown: 0.1, env: -0.9, freeTransit: -0.3, busMore: -0.2, policeMore: 0.3, fireBudget: 0.4, healthMore: 0.2 }],
    civil: [0.3, { curfew: 0.3, crackdown: 0.5, env: 0.5, freeTransit: 0.5, busMore: 0.6, policeMore: 0.6, fireBudget: 0.6, healthMore: 0.7 }],
    tourist: [0.2, { curfew: -0.6, crackdown: 0.9, env: 0.6, freeTransit: 0.9, busMore: 0.4, policeMore: 0.3, fireBudget: 0.5, healthMore: 0.5 }],
    influencer: [0.5, { curfew: -0.5, crackdown: 0.8, env: 0.6, freeTransit: 0.8, busMore: 0.4, policeMore: 0.1, fireBudget: 0.4, healthMore: 0.4 }],
    founder: [1.1, { curfew: -0.2, crackdown: 0.2, env: 0.3, freeTransit: 0.7, busMore: 0.5, policeMore: 0.3, fireBudget: 0.4, healthMore: 0.4 }],
    barista: [0.7, { curfew: -0.4, crackdown: 0.3, env: 0.5, freeTransit: 0.9, busMore: 0.5, policeMore: 0.1, fireBudget: 0.4, healthMore: 0.5 }],
    taxi: [0.9, { curfew: -0.8, crackdown: 0.1, env: 0.2, freeTransit: -0.9, busMore: -0.6, policeMore: 0.2, fireBudget: 0.4, healthMore: 0.4 }],
    homemaker: [0.6, { curfew: 0.8, crackdown: 0.4, env: 0.8, freeTransit: 0.8, busMore: 0.5, policeMore: 0.5, fireBudget: 0.6, healthMore: 0.8 }],
    activist: [0.8, { curfew: -0.5, crackdown: 0.6, env: 0.9, freeTransit: 0.9, busMore: 0.7, policeMore: -0.2, fireBudget: 0.4, healthMore: 0.9 }],
    parttime: [0.7, { curfew: -1, crackdown: 0.2, env: 0.4, freeTransit: 0.9, busMore: 0.7, policeMore: 0.1, fireBudget: 0.4, healthMore: 0.6 }],
    trucker: [0.9, { curfew: -0.5, crackdown: 0, env: -0.5, freeTransit: 0.5, busMore: 0.4, policeMore: 0.3, fireBudget: 0.7, healthMore: 0.5 }],
    aide: [0.2, { curfew: 0.2, crackdown: 0.4, env: 0.4, freeTransit: 0.4, busMore: 0.5, policeMore: 0.5, fireBudget: 0.5, healthMore: 0.5 }],
    paramedic: [0.4, { curfew: 0, crackdown: 0.2, env: 0.5, freeTransit: 0.7, busMore: 0.5, policeMore: 0.3, fireBudget: 0.8, healthMore: 1 }],
    firefighter: [0.4, { curfew: 0, crackdown: 0.1, env: 0.5, freeTransit: 0.6, busMore: 0.4, policeMore: 0.3, fireBudget: 1, healthMore: 0.7 }],
    officer: [0.4, { curfew: 0.9, crackdown: 0.6, env: 0.3, freeTransit: 0.4, busMore: 0.4, policeMore: 1, fireBudget: 0.5, healthMore: 0.4 }]
  };

  D.CUSTOM_EMOJIS = ['🙂', '😄', '🧑', '👩', '👨', '🧑‍💻', '🧑‍🔧', '🧑‍🍳', '🧑‍🎨', '👩‍🏫', '👨‍🌾', '🎓', '🛠️', '🎨', '📚', '🧑‍🚒', '🧑‍⚕️', '👮'];
  D.CUSTOM_COLORS = ['#3c66ad', '#2e9077', '#b4552a', '#675ac0', '#c99422', '#c04a7a', '#4d6d8f', '#d97a3f', '#28897b', '#8a63c9'];

  /* 커스텀 주민용 기본 하루 일과 (거주 구역 중심) */
  D.buildCustomRoutine = function (districtId, arch) {
    var mainPlace = { songpo: 'songpo_market', haegeum: 'port', cheonghae: 'cityhall', haecheon: 'finance', cheongram: 'uni' }[districtId] || 'plaza';
    var subPlace = { songpo: 'songpo_hoegol', haegeum: 'geum_diner', cheonghae: 'plaza', haecheon: 'haecheon_mall', cheongram: 'cafe' }[districtId] || 'centralpark';
    var label = D.ARCH_LABEL[arch] || '시민';
    if (arch === 'tourist') {
      return [R('08:00', 'home', '숙소에서 기상', '☀️'), R('09:30', 'songpo_light', '송포등대 관광', '📸'),
        R('11:30', 'songpo_hoegol', '횟집 점심', '🍽️'), R('13:30', 'songpo_market', '어시장 구경', '🐟'),
        R('15:30', 'cafe', '청람 카페거리', '☕'), R('18:00', 'songpo_pine', '노을 감상', '🌅'), R('20:00', 'home', '숙소 복귀', '🏠')];
    }
    if (arch === 'student') {
      return [R('08:20', 'home', '기상·등교', '☀️'), R('09:00', 'uni', '청해대 수업', '💻'),
        R('12:00', 'cafe', '카페거리 점심', '☕'), R('13:00', 'uni', '실험실·팀플', '🔬'),
        R('16:00', 'haecheon_library', '시립도서관', '📚'), R('18:30', 'cafe', '스터디', '📖'), R('22:00', 'home', '귀가', '🏠')];
    }
    if (arch === 'steelworker' || arch === 'steelunion' || arch === 'steelboss' || arch === 'factory' || arch === 'portworker' || arch === 'trucker') {
      return [R('06:30', 'home', '기상', '☀️'), R('07:30', mainPlace === 'port' || mainPlace === 'cityhall' ? (districtId === 'haegeum' ? 'port' : 'factory') : mainPlace, label + ' 업무', '🔧'),
        R('12:00', 'geum_diner', '점심', '🍚'), R('13:00', districtId === 'haegeum' ? 'steel' : mainPlace, label + ' 업무', '🏭'),
        R('18:30', 'geum_diner', '저녁', '🍢'), R('21:00', 'home', '귀가', '🏠')];
    }
    if (arch === 'fisher' || arch === 'merchant' || arch === 'owner') {
      return [R('05:30', 'home', '기상', '☀️'), R('06:30', 'songpo_market', label + ' 활동', '🐟'),
        R('12:00', 'songpo_hoegol', '점심·이동', '🍽️'), R('14:00', 'songpo_market', label + ' 활동', '🧺'), R('19:00', 'home', '귀가', '🏠')];
    }
    if (arch === 'officer') {
      var pol = districtId === 'songpo' ? 'songpo_police' : 'police';
      return [R('07:00', 'home', '기상', '☀️'), R('08:00', pol, '순찰·근무', '🚓'), R('12:00', subPlace, '점심', '🍱'),
        R('13:00', pol, '치안·교통 단속', '🚔'), R('18:30', subPlace, '저녁', '🍜'), R('21:00', 'home', '귀가', '🏠')];
    }
    if (arch === 'firefighter') {
      var fst = districtId === 'haegeum' ? 'haegeum_fire' : 'cheonghae_fire';
      return [R('07:00', 'home', '기상', '☀️'), R('08:00', fst, '화재·재난 대기', '🚒'), R('12:00', subPlace, '점심', '🍱'),
        R('13:00', fst, '장비 점검·훈련', '🚒'), R('18:30', subPlace, '저녁', '🍜'), R('21:00', 'home', '귀가', '🏠')];
    }
    if (arch === 'paramedic') {
      var hst = districtId === 'cheongram' ? 'cheongram_hospital' : 'cheonghae_hospital';
      return [R('07:00', 'home', '기상', '☀️'), R('08:00', hst, '응급실·구급 근무', '🚑'), R('12:00', subPlace, '점심', '🍱'),
        R('13:00', hst, '환자 이송·응급 대응', '🏥'), R('18:30', subPlace, '저녁', '🍜'), R('21:00', 'home', '귀가', '🏠')];
    }
    if (arch === 'barista') {
      return [R('07:30', 'home', '기상', '☀️'), R('08:30', 'cafe', '카페 오픈 준비', '☕'), R('12:00', 'cafe', '음료 제조', '☕'),
        R('17:00', 'cafe', '오후 손님 응대', '☕'), R('20:30', subPlace, '저녁·정리', '🌆'), R('21:30', 'home', '귀가', '🏠')];
    }
    return [R('07:00', 'home', '기상', '☀️'), R('08:30', mainPlace, label + ' 활동', '🏢'),
      R('12:00', subPlace, '점심', '🍱'), R('13:30', mainPlace, label + ' 활동', '📋'),
      R('18:30', subPlace, '저녁·이동', '🌆'), R('20:30', 'home', '귀가', '🏠')];
  };

  /* v1.1 신규 주민: 일과·성향 기본값 자동 채움 */
  D.RESIDENTS.forEach(function (r) {
    if (!r.routine) r.routine = D.buildCustomRoutine(r.district, r.arch);
    if (!r.support) {
      var b = D.ARCH_DEFAULT[r.arch] || D.ARCH_DEFAULT.citizen;
      r.support = JSON.parse(JSON.stringify(b[1]));
      if (r.taxHate == null) r.taxHate = b[0];
    }
  });

})(window.CH);
