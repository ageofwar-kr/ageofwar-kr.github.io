// 드카 시뮬연구소 v1.0 — 공통 데이터 정의
export const APP_TITLE = '드카 시뮬연구소';
export const APP_VER = 'v1.0';
export const DAY_LEN = 8;          // 1일 = 시뮬레이션 8초(1x 기준)
export const TICK = 0.25;          // 고정 틱(시뮬레이션 초) — 재현성 보장
export const MAX_TICKS_PER_FRAME = 14;

export const NEEDS = [
  { key: 'appetite', label: '식욕' },
  { key: 'sleep', label: '수면욕' },
  { key: 'thirst', label: '물욕' },
  { key: 'safety', label: '안전욕' },
  { key: 'social', label: '사회성' },
  { key: 'recognition', label: '인정욕' },
  { key: 'curiosity', label: '호기심' },
  { key: 'affection', label: '애정/호감' },
];

export const TRAITS = [
  { key: 'selfish', label: '이기심' },
  { key: 'aggression', label: '공격성' },
  { key: 'kindness', label: '친절' },
  { key: 'fear', label: '겁' },
  { key: 'leadership', label: '리더십' },
  { key: 'obsession', label: '집착' },
  { key: 'honesty', label: '정직' },
  { key: 'intelligence', label: '지능' },
  { key: 'stamina', label: '체력' },
];

// 개별 성향/태그 — 한 명씩 ON/OFF + 강도 1~100 + 숨김 토글
export const TAGS = [
  { key: 'traitor', label: '배신자', desc: '위기·이권 앞에서 동료를 배신' },
  { key: 'thief', label: '도둑질', desc: '식량·자원 훔치기' },
  { key: 'killer', label: '살인마(위험 인물)', desc: '위험한 공격 성향' },
  { key: 'liar', label: '거짓말쟁이', desc: '거짓 보고·소문' },
  { key: 'monopolist', label: '독점욕', desc: '물·자원 통행세 독점' },
  { key: 'spy', label: '스파이', desc: '정보를 몰래 빼돌림' },
  { key: 'medic', label: '의료지식', desc: '부상·병상 치료' },
  { key: 'gossip', label: '소문꾼', desc: '소문·학습 전파' },
  { key: 'excon', label: '전과자', desc: '전과 이력' },
  { key: 'learner', label: '학습형', desc: '경험을 빠르게 학습' },
];
// 숨김 전용 특성(그룹 배치·추리용)
export const EXTRA_TAGS = [
  { key: 'obsess100', label: '집착 100', desc: '숨겨진 집착 100 (특정 인물 집요하게 추적)' },
];
export const TAG_LABELS = Object.fromEntries([...TAGS, ...EXTRA_TAGS].map(t => [t.key, t.label]));

export const MAPS = {
  city: {
    id: 'city', name: '도시', icon: '🏙', title: '도시',
    preset: 'AI 군대 vs 학습 좀비 100일', days: 100,
    desc: '다리 봉쇄선·스타디움·군부대가 있는 도시. 좀비는 죽음을 목격하며 학습한다(빨강→노랑).',
    acc: '#ff5a4f', acc2: '#f5c542',
  },
  island: {
    id: 'island', name: '무인도', icon: '🏝', title: '무인도',
    preset: '남 99·여 1 + 전과자 20명 + 숨겨진 집착 100 1명 (365일)', days: 365,
    desc: '해변·계곡·산정상·컨테이너가 있는 무인도. 욕구와 숨은 성향이 생존 행동으로 드러난다.',
    acc: '#2fbf8f', acc2: '#d9b77a',
  },
  subway: {
    id: 'subway', name: '지하철역', icon: '🚇', title: '여의나루역',
    preset: '핵폭탄 서울 312명 100일', days: 100,
    desc: 'B1~B5 단면. 방사능 7-10 법칙·배수 펌프 정지 침수·자전거 발전기·정찰대 노크·남쪽 터널 탈출.',
    acc: '#f0a63a', acc2: '#4fc3d9',
  },
};

export const SITUATIONS = [
  { id: 'nuke', label: '핵·방사능(7-10)', icon: '☢️', desc: '핵 폭발! 방사능이 7-10 법칙으로 감쇠' },
  { id: 'flood', label: '지하수 침수', icon: '🌊', desc: '배수 펌프 정지 → 수위 상승' },
  { id: 'zombie', label: '좀비 바이러스', icon: '🧟', desc: '좀비 무리 추가 발생' },
  { id: 'army', label: '군대 투입', icon: '🪖', desc: '군인 증원 투입' },
  { id: 'bridge', label: '다리 봉쇄', icon: '⛔', desc: '다리 봉쇄선 ON/OFF' },
  { id: 'siren', label: '사이렌 유인', icon: '📢', desc: '스타디움 사이렌으로 좀비 유인' },
  { id: 'blackout', label: '정전', icon: '🔌', desc: '전력 차단 → 암흑' },
  { id: 'rain', label: '폭우', icon: '🌧', desc: '폭우 — 불 꺼짐·식수 확보·시야 저하' },
  { id: 'supply', label: '보급 투하', icon: '📦', desc: '식량·식수 보급' },
  { id: 'rumor', label: '거짓 소문', icon: '🗣', desc: '거짓 소문 유포 → 혼란' },
  { id: 'theft', label: '식량 도난', icon: '🥷', desc: '식량·자원 도난 사건' },
];

export const MISSION_TYPES = [
  { id: 'survive100', label: '100일 생존' },
  { id: 'monopolize', label: '자원 독점' },
  { id: 'protect', label: '특정 인물 보호' },
  { id: 'escape', label: '탈출구 찾기' },
  { id: 'order', label: '질서 유지' },
  { id: 'rumor', label: '소문 전파' },
  { id: 'custom', label: '임무 직접 입력' },
];

export const MODES = [
  { id: 'hybrid', label: '⚡ 하이브리드', desc: '규칙 기반 60fps 고속 실행 + 중요 사건·인물 클릭 시 LLM 배치 호출(대사·속마음·일지)' },
  { id: 'elite', label: '🧠 소수정예 풀-LLM', desc: '5~20명 소수정예. 매 턴 핵심 행동·대사·관계를 LLM 배치 호출로 판단(키 없으면 규칙 기반)' },
  { id: 'rules', label: '🚀 규칙 기반 100%', desc: 'API 키 없이도 100% 완전 동작. LLM 호출 0건' },
];

export const GEMINI_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemma-4',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
];

export const SURNAMES = '김이박최정강조윤장임한오서신권황안송류홍전고문양손배백허유남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉'.split('');
export const GIVEN = ['민준', '서준', '도윤', '예준', '시우', '하준', '주원', '지호', '지후', '준우', '현우', '도현', '건우', '우진', '선우', '서진', '연우', '정우', '승우', '승현', '시윤', '준혁', '은우', '지환', '승민', '지훈', '유준', '현서', '건', '태윤', '지성', '재윤', '시현', '동현', '수호', '진우', '지안', '서윤', '서연', '지우', '하은', '하윤', '민서', '지유', '윤서', '채원', '수아', '지아', '지윤', '다은', '은서', '소율', '예은', '시은', '유나', '수빈', '예린', '하린', '아린', '지민', '서아', '다인', '나은', '가은', '유진', '소민', '세아', '하늘', '보람', '슬기', '한별', '미르', '가온', '다온', '라온', '해솔'];

export const JOBS_COMMON = ['회사원', '편의점 알바', '치킨집 사장', '주민센터 공무원', '선생님', '택배 기사', '대학생', '프리랜서', '식당 주방장', '버스 기사', '약사', '간호사', '요리사', '건설 노동자', '경비원', '은행원', '미용사', '프로그래머', '작가', '운동선수', '상담사', '농부', '목수', '배달 기사', '사진작가', '음악가'];
export const JOBS_ISLAND = ['회사원', '대학생', '건설 노동자', '어부', '농부', '요리사', '의사', '간호사', '운동선수', '택배 기사', '목수', '경비원', '프리랜서', '작가', '프로그래머', '버스 기사', '식당 주방장', '상담사'];
export const JOBS_SUBWAY = ['회사원', '대학생', '역무원', '기관사', '소방관', '의사', '간호사', '요리사', '편의점 알바', '프리랜서', '프로그래머', '선생님', '택배 기사', '운동선수', '상담사', '음악가', '작가', '약사'];

// 도시 좀비 오학습 밈 소품
export const MEME_PROPS = ['쓰레기통', '문짝', '철제 상자', '배달 오토바이', '냉장고', '간판', '우산', '수레'];

// 별명 사전(사건 기반)
export const NICK_BY_EVENT = {
  // 공통
  theft: '밤도둑', betrayal: '배신자', lie: '거짓말쟁이', monopoly: '통행세 왕', lockin: '자물쇠', lot: '제비뽑기', poison: '독버섯', bee: '벌꿀 도둑', clamHide: '조개 건망증', carry: '강제 구급차', waterGive: '물 대주', smoke: '연기 신호수', raft: '뗏목 왕', fire: '불씨', stalk: '그림자', confess: '고백', radio: '라디오 DJ', pedaler: '발전왕', knock: '노크 응대반', escape: '터널 탈출자', medic: '수호천사',
  // 도시
  meme: '__MEME__', learn: '학습 좀비',
};

export const PRAISE_WORDS = ['조용히 해', '말이 많아', '센 척'];
