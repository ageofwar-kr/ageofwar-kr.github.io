/* 드카엔터테인먼트 v1.0 — 정적 데이터 (분류·성격·프리셋·미션 소재)
   모든 인물·기획사·사건은 가상이며 실제 연예인·기획사와 무관합니다. */
(function () {
  'use strict';

  const CATEGORIES = {
    girl: { key: 'girl', label: '걸그룹', short: '걸그룹' },
    boy: { key: 'boy', label: '보이그룹', short: '보이그룹' },
    actor: { key: 'actor', label: '배우', short: '배우' },
    comic: { key: 'comic', label: '개그맨', short: '개그맨' }
  };

  const PERSONAS = {
    eager: { key: 'eager', label: '충성 올인형', desc: '대표님 말씀은 곧 진리. 칭찬에 약하고 잔소리에 눈물 젖는다.' },
    proud: { key: 'proud', label: '자존심 왕자형', desc: '자존심이 하늘 높이. 잔소리엔 비꼬기로 맞선다.' },
    fragile: { key: 'fragile', label: '여린 멘탈형', desc: '상처에 약하고 금방 울먹인다. 위로 한 마디에 회복한다.' },
    clown: { key: 'clown', label: '예능 광대형', desc: '어떤 상황도 웃음으로 바꾸는 분위기 메이커.' },
    stoic: { key: 'stoic', label: '무표정 카리스마형', desc: '감정 표현이 적지만 속은 깊다. 말수 적고 무게감 있다.' },
    savage: { key: 'savage', label: '독설가형', desc: '할 말은 한다. 비꼬기와 팩폭이 특기.' }
  };

  const STAT_KEYS = ['loyalty', 'pride', 'mental', 'variety', 'appeal', 'revenue'];
  const STATS = {
    loyalty: { key: 'loyalty', label: '충성도', color: '#d9b45a' },
    pride: { key: 'pride', label: '자존심', color: '#a99be8' },
    mental: { key: 'mental', label: '멘탈', color: '#6fb7c9' },
    variety: { key: 'variety', label: '예능감', color: '#e0956b' },
    appeal: { key: 'appeal', label: '대중 호감도', color: '#7fbf8f' },
    revenue: { key: 'revenue', label: '월 매출', color: '#8fb3d9' }
  };

  const MOODS = {
    happy: { key: 'happy', label: '기쁨', color: '#7fbf8f' },
    neutral: { key: 'neutral', label: '평온', color: '#8b93a3' },
    smug: { key: 'smug', label: '도취', color: '#d9b45a' },
    angry: { key: 'angry', label: '분노', color: '#e0665e' },
    sad: { key: 'sad', label: '울먹', color: '#6f9fd8' },
    nervous: { key: 'nervous', label: '불안', color: '#d9a55a' },
    shocked: { key: 'shocked', label: '경악', color: '#c78fe0' }
  };

  // ── 시작 소속 아티스트 (가상 인물) ─────────────────────────────
  const STARTERS = [
    {
      id: 'a1', name: '윤슬', category: 'girl', concept: '청순 글램', persona: 'eager', seed: 101, joinedDay: 1,
      stats: { loyalty: 72, pride: 55, mental: 64, variety: 58, appeal: 76, revenue: 74 },
      look: { hair: 'pony', hc: '#3a2a20', skin: '#f7ddc9', outfit: '#e8a0b8', shirt: '#fbeef2', bg: ['#4a2545', '#1a1224'] }
    },
    {
      id: 'a2', name: '도현', category: 'boy', concept: '냉도남 칼군무', persona: 'stoic', seed: 202, joinedDay: 1,
      stats: { loyalty: 58, pride: 70, mental: 66, variety: 42, appeal: 81, revenue: 78 },
      look: { hair: 'comma', hc: '#17171d', skin: '#f2cfb3', outfit: '#27344f', shirt: '#0f1420', bg: ['#1f2a44', '#0d111c'] }
    },
    {
      id: 'a3', name: '서린', category: 'actor', concept: '사극 요정', persona: 'proud', seed: 303, joinedDay: 1,
      stats: { loyalty: 49, pride: 74, mental: 52, variety: 46, appeal: 70, revenue: 62 },
      look: { hair: 'bob', hc: '#241d1b', skin: '#f7ddc9', outfit: '#2f5b4c', shirt: '#f0ead8', bg: ['#22352f', '#0d1512'] }
    },
    {
      id: 'a4', name: '봉식', category: 'comic', concept: '시골 청년', persona: 'clown', seed: 404, joinedDay: 1,
      stats: { loyalty: 80, pride: 38, mental: 71, variety: 88, appeal: 54, revenue: 35 },
      look: { hair: 'cap', hc: '#241d1b', skin: '#eabf9f', outfit: '#c98a3f', shirt: '#f2e3c4', bg: ['#3d2c1c', '#1a120a'], cap: '#6e5a44' }
    }
  ];

  // ── 영입 후보 풀 (가상 인물) ───────────────────────────────────
  const CANDIDATES = [
    {
      id: 'c1', name: '세라', category: 'girl', concept: '걸크러시 퍼포머', persona: 'savage', seed: 505,
      stats: { loyalty: 44, pride: 78, mental: 60, variety: 66, appeal: 72, revenue: 70 },
      look: { hair: 'long', hc: '#17171d', skin: '#f7ddc9', outfit: '#c94b63', shirt: '#1d1f2a', bg: ['#4d1f2e', '#1c0c12'] }
    },
    {
      id: 'c2', name: '채나', category: 'girl', concept: '러블리 보컬', persona: 'fragile', seed: 606,
      stats: { loyalty: 66, pride: 40, mental: 34, variety: 52, appeal: 64, revenue: 58 },
      look: { hair: 'buns', hc: '#7a4a33', skin: '#f7ddc9', outfit: '#c79be8', shirt: '#f5ecff', bg: ['#43254a', '#181022'] }
    },
    {
      id: 'c3', name: '제이', category: 'boy', concept: '글로벌 프린스', persona: 'eager', seed: 707,
      stats: { loyalty: 63, pride: 66, mental: 58, variety: 70, appeal: 77, revenue: 72 },
      look: { hair: 'undercut', hc: '#5b3d2a', skin: '#d9a982', outfit: '#3d5a80', shirt: '#e9eef5', bg: ['#243245', '#0e131d'] }
    },
    {
      id: 'c4', name: '하람', category: 'boy', concept: '감성 싱어송라이터', persona: 'fragile', seed: 808,
      stats: { loyalty: 70, pride: 48, mental: 42, variety: 44, appeal: 68, revenue: 64 },
      look: { hair: 'short', hc: '#3a2a20', skin: '#f2cfb3', outfit: '#4a6b65', shirt: '#e8e2d2', bg: ['#22323c', '#0d1419'] }
    },
    {
      id: 'c5', name: '태건', category: 'actor', concept: '느와르 하드보일드', persona: 'stoic', seed: 909,
      stats: { loyalty: 52, pride: 72, mental: 63, variety: 38, appeal: 73, revenue: 66 },
      look: { hair: 'short', hc: '#1b1b20', skin: '#eabf9f', outfit: '#2c2f3a', shirt: '#d9d4c8', bg: ['#2a2b3a', '#0f1018'] }
    },
    {
      id: 'c6', name: '미르', category: 'actor', concept: '로맨스 청년', persona: 'eager', seed: 1010,
      stats: { loyalty: 76, pride: 50, mental: 56, variety: 50, appeal: 69, revenue: 60 },
      look: { hair: 'comma', hc: '#3a2a20', skin: '#f2cfb3', outfit: '#8a6a45', shirt: '#fff5e6', bg: ['#3a2f1f', '#161107'] }
    },
    {
      id: 'c7', name: '나리', category: 'comic', concept: '독설 토크쇼', persona: 'savage', seed: 1111,
      stats: { loyalty: 55, pride: 62, mental: 64, variety: 86, appeal: 61, revenue: 44 },
      look: { hair: 'bob', hc: '#7a2f3c', skin: '#f7ddc9', outfit: '#7a3f5a', shirt: '#f3e6ea', bg: ['#3a2a2a', '#171010'] }
    },
    {
      id: 'c8', name: '만복', category: 'comic', concept: '몸개그 장인', persona: 'clown', seed: 1212,
      stats: { loyalty: 74, pride: 30, mental: 72, variety: 90, appeal: 58, revenue: 40 },
      look: { hair: 'curly', hc: '#241d1b', skin: '#eabf9f', outfit: '#d98f5a', shirt: '#fbeedd', bg: ['#33303f', '#15131c'] }
    }
  ];

  const CONCEPT_IDEAS = [
    '사이버 기사', '냉장고 속 작곡가', '퇴근길 탐정', '고구마 사랑 소녀',
    '새우깡 수집가', '무중력 발라드', '트로트 힙합 요정', '비밀 요원 막내',
    '우주 편의점 알바', '눈물의 재벌 3세'
  ];

  // 억지 콘셉트 강요 미션 소재
  const ABSURD_CONCEPTS = [
    '무대 위에서 계속 계란말이를 젓는 재벌 3세',
    '냉장고 속에서 태어난 저승사자',
    '억울하게 몰수된 편의점 도시락',
    '치킨을 향해 달려가는 퇴근길 직장인',
    '말 대신 트로트로만 소통하는 탐정',
    '고구마를 품에 안고 우는 사극 공주',
    '새우깡에 집착하는 글로벌 CEO',
    '스키장에서 태어난 열대 왕국 공주',
    '비트를 먹는 채식주의 힙합 토끼',
    '자몽 열 개를 한손에 든 복수귀'
  ];

  // ── 즉흥 3행시: 글자별 4가지 톤 [충신, 반항, 여림, 예능] ─────────
  const SYLLABLES = {
    대: ['대표님의 카리스마는 오늘도 사옥을 울립니다', '대표님이 시키시면 못 할 것도 없… 지만요', '대표님… 저 혹시 실수한 건 아니죠?', '대표님, 오늘 넥타이 완전 센스 있으세요!'],
    표: ['표정만으로도 팬심을 사로잡는 대표님', '표정은 그만 좀 무섭게 지으시죠', '표정이 굳어버렸어요, 어떡하죠', '표정 연기 제가 예능에서 담당하겠습니다'],
    님: ['님의 은혜는 무대 위에서 갚겠습니다', '님… 아니, 대표님. 말 좀 곱게 해주세요', '님께서 저를 버리시면 저는요…', '님아, 그 미션은 너무하지 않습니까'],
    드: ['드디어 제 진가를 보여드릴 시간입니다', '드디어 이 미션도 끝나가는군요', '드… 드디어 제가 뭘 해야 하죠?', '드라마틱하게 뒤집어 보겠습니다'],
    카: ['카리스마는 대표님을 닮았습니다', '카메라 꺼주시면 안 될까요, 이 표정은', '카… 카메라 앞에만 서면 심장이…', '카운트 셋에 웃음 보장합니다'],
    엔: ['엔터테인먼트의 미래는 저희 손에!', '엔딩은 제가 장식하죠, 원래 그런 운명', '엔진이… 아니, 연습실이 춥네요', '엔딩 요정 등장에 박수 부탁드립니다'],
    연: ['연습실 불을 끄는 그날까지 달리겠습니다', '연기력은 인정하시죠? 뭐, 대표님은 늘 별로라 하시겠지만', '연습만이 살 길이라는 말, 이제 알 것 같아요', '연기인지 실제인지 헷갈리게 해드리죠'],
    예: ['예능감 물올랐습니다, 웃음 확실히 책임집니다', '예의는 지켰습니다. 지금까지는요', '예민해진 것 같아요… 오늘은 좀 쉬어도 될까요', '예능에서 대표님 흉내 내도 되죠? 농담!'],
    인: ['인생역전은 대표님과 함께!', '인정하기 싫지만 인정, 미션은 하겠습니다', '인… 인사가 늦었습니다, 너무 떨려서요', '인기 폭발 예감! 제 촉이 그래요'],
    스: ['스타의 길을 열어주신 대표님께 감사', '스케줄은 좀 쉬어가면 안 될까요…', '스… 스트레스가 이렇게 많을 줄이야', '스포트라이트는 언제나 제 차례죠'],
    타: ['타고난 끼를 대표님께 바치겠습니다', '타 기획사 소문은… 그냥 소문이겠죠?', '타인의 시선이 너무 무서워요', '타이밍 완벽! 지금이 제 전성기입니다'],
    월: ['월급날마다 감사함을 새깁니다', '월급이 없어질까 봐 벌써 두렵네요', '월말마다 마음이 짠해집니다', '월요일부터 예능 미션, 반칙 아닙니까'],
    급: ['급하게라도 달려가겠습니다', '급전은 아니시겠죠, 설마', '급… 급해서 준비를 못 했어요', '급발진급 재미 보장합니다'],
    날: ['날개 단 듯 날아오르겠습니다', '날 잡아서 연습실에 틀어박혀야겠네요', '날씨 탓인지 마음이 너무 약해져요', '날려버리겠습니다, 오늘의 무대를'],
    기: ['기대에 부응하겠습니다, 두 배로', '기분이 좋은 건지 나쁜 건지 알 수 없네요', '기… 기회를 주시면 정말 잘할게요', '기절급 예능감으로 갚겠습니다']
  };
  const ACROSTIC_WORDS = ['대표님', '드카엔', '연예인', '인기스타', '월급날'];

  // 미니 바 차트 등에서 쓰는 짧은 라벨
  const STAT_SHORT = { loyalty: '충성', pride: '자존심', mental: '멘탈', variety: '예능', appeal: '호감', revenue: '매출' };

  const STORAGE = {
    STATE: 'drakaEnt.state.v1',
    KEY: 'drakaEnt.geminiKey.v1',
    ACTIVE: 'drakaEnt.llmActive.v1'
  };
  const VERSION = 'v1.0';
  const PRODUCT = '드카엔터테인먼트';
  const DEFAULT_COMPANY = '드카엔터테인먼트';

  // Gemini 자동 폴백 체인 (빠른 순·무료 한도 높은 순)
  const GEMINI_CHAIN = [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemma-4',
    'gemini-3.8-flash',
    'gemini-3.6-flash'
  ];

  window.ENT_DATA = {
    CATEGORIES, PERSONAS, STAT_KEYS, STATS, STAT_SHORT, MOODS,
    STARTERS, CANDIDATES, CONCEPT_IDEAS, ABSURD_CONCEPTS,
    SYLLABLES, ACROSTIC_WORDS, STORAGE, VERSION, PRODUCT, DEFAULT_COMPANY, GEMINI_CHAIN
  };
})();
