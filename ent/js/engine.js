/* 드카엔터테인먼트 v1.0 — 내장 규칙 기반 반응 엔진 (API 키 없이도 100% 플레이)
   톤: B급 예능·시트콤풍 권력 찌르기 풍자. 성적·폭력·자해·모욕적 굴욕 표현은 쓰지 않는다. */
(function () {
  'use strict';
  const D = window.ENT_DATA;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function pick(rng, arr) { return arr[Math.max(0, Math.min(arr.length - 1, Math.floor(rng() * arr.length)))]; }
  function zeroDelta() { return { loyalty: 0, pride: 0, mental: 0, variety: 0, appeal: 0, revenue: 0 }; }
  function addDelta(a, b) { const o = zeroDelta(); for (const k of D.STAT_KEYS) o[k] = (a[k] || 0) + (b[k] || 0); return o; }

  function fmt(tpl, artist, state) {
    const ceo = state && state.ceoName ? state.ceoName + ' 대표님' : '대표님';
    return String(tpl).replace(/\{n\}/g, artist.name).replace(/\{c\}/g, artist.concept || '신곡').replace(/\{ceo\}/g, ceo);
  }

  /** 현재 말투(목소리): 충성 / 반항 / 여림 / 예능 / 무표정 / 기본 */
  function voiceOf(a) {
    const s = a.stats;
    if (s.mental <= 28) return 'fragile';
    if (s.loyalty >= 68) return 'loyal';
    if (s.pride >= 62 && s.loyalty <= 45) return 'rebel';
    switch (a.persona) {
      case 'eager': return s.loyalty >= 50 ? 'loyal' : 'normal';
      case 'proud': case 'savage': return 'rebel';
      case 'fragile': return s.mental <= 55 ? 'fragile' : 'normal';
      case 'clown': return 'clown';
      case 'stoic': return 'stoic';
      default: return 'normal';
    }
  }

  // ── 자유 대화 템플릿 ─────────────────────────────────────────
  const CHAT = {
    praise: {
      loyal: ['대표님… 그 말씀, 제 인생 앨범 크레딧에 영구 박제하겠습니다! 오늘 무대 200%로 갑니다!', '역시 대표님의 안목은 신입니다! 저, 더 잘할 수 있을 것 같아요!'],
      rebel: ['흠, 이제야 제 가치를 아시는군요. 뭐, 칭찬은 감사히 받겠습니다만.', '오늘은 해가 서쪽에서 뜨나요? 대표님이 칭찬을 다 하시고.'],
      fragile: ['정… 정말요? 저 잘하고 있는 거 맞죠? 흑, 눈물 나려고요…', '대표님 그 한마디에 오늘 하루 종일 힘이 날 것 같아요…!'],
      clown: ['칭찬 감사합니다! 이 기세로 예능에서 대표님 성대모사 한번 해볼까요? 농담입니다, 농담!', '대표님 입에서 칭찬이! 녹음해서 자장가로 들을 겁니다!'],
      stoic: ['…감사합니다. (입꼬리가 0.5cm 올라갔다)', '…네. 기대에 어긋나지 않게 하겠습니다.'],
      normal: ['칭찬 감사합니다, 대표님! 부족한 점은 더 채워서 보여드릴게요.', '그 한마디면 충분합니다. 오늘도 열심히 해볼게요!']
    },
    scold: {
      loyal: ['죄송합니다 대표님! 제가 부족했습니다! 당장 새벽까지 연습하고 오겠습니다!', '맞는 말씀입니다… 제가 정신을 놓았었네요. 다시 제대로 해보겠습니다!'],
      rebel: ['아… 네, 알겠습니다. (한숨) 그럼 대표님이 직접 무대 한번 서보시죠.', '또 시작이네요. 네, 새겨듣겠습니다. 그 말씀 어제도 하셨어요.'],
      fragile: ['죄… 죄송해요… 저는 그냥 열심히 했을 뿐인데… 하, 저는 왜 항상 부족할까요…', '네…? 제가 또 잘못했나요… (눈물) 대표님, 저 오늘 좀 쉬면 안 될까요…'],
      clown: ['네?! 죄송합니다! 이건 제 예능 혼이 잠깐 쉬었나 봅니다! 지금 바로 각성하겠습니다!', '아이고, 제가 또! 대표님 말씀이 맞습니다. 다음엔 웃음으로 증명하겠습니다!'],
      stoic: ['…알겠습니다. 수정해서 보여드리죠. (표정 변화 없음)', '…네. 제가 놓친 부분입니다. 다음 주까지 정리하겠습니다.'],
      normal: ['…네, 새겨듣겠습니다. 부족한 부분은 연습으로 채우겠습니다.', '아, 네… 그렇게 느끼셨군요. 조금 더 신경 써보겠습니다.']
    },
    comfort: {
      loyal: ['아닙니다 대표님! 저야말로 감사하죠! 그 마음만으로 힘이 백 배 납니다!', '대표님, 그런 말씀 안 하셔도 됩니다! 저는 늘 대표님 편입니다!'],
      rebel: ['…어? 사과를 다 하시네요. 뭐, 받아드리겠습니다. 이 정도면 사람은 맞네요.', '흠… 그 말씀 한 번 믿어보죠. 근데 다음엔 진짜로 좀… 아무튼 알겠습니다.'],
      fragile: ['흐, 대표님… 저, 저 이제 괜찮아요… 정말요…', '괜… 괜찮아요… 대표님이 그렇게 말씀해 주시니 마음이 놓여요…'],
      clown: ['에이, 대표님! 사과는 무슨! 한판 웃고 넘겨야죠!', '아이고, 몸 둘 바를 모르겠네요! 대표님 오늘 진짜 멋있으십니다!'],
      stoic: ['…괜찮습니다. 신경 쓰지 않으셔도 됩니다.', '…사과라니. 오히려 제가 감사하죠.'],
      normal: ['아닙니다, 대표님. 서로 오해였던 것 같아요. 괜찮습니다.', '그렇게 말씀해 주시니 오히려 제가 죄송하네요. 괜찮습니다!']
    },
    fire: {
      loyal: ['대표님?! 방출이라니요?! 저 어디 안 가요! 잘릴 각오로 한 번만 더 기회 주세요!', '제가 뭘 잘못했습니까…! 대표님, 한 번만… 한 번만 더 기회를 주세요!'],
      rebel: ['해고하시겠다면 어쩔 수 없죠. 근데 제 기자 연락처는 아직 안 바꿨습니다.', '결국 이렇게 되는군요. 나가드리죠. 대신 준비할 서류가 좀 있습니다.'],
      fragile: ['나… 나가라니요? 대표님… 제가 뭘 어떻게… 흐엉…', '방출이라니… 저 이제 어디로 가요… 흐흑…'],
      clown: ['방출이요?! 하하… 진짜예요? 안 돼요 대표님, 제 예능감 아까워요!', '마지막으로 웃고 나가겠습니다…! 예능감 아까우시겠지만요…!'],
      stoic: ['…알겠습니다. 짐 챙기겠습니다. 다만 후회하실 겁니다.', '…받아들이겠습니다. 그동안 감사했습니다.'],
      normal: ['네…? 방출이라니… 한 번만 더 기회를 주시면 정말 잘하겠습니다!', '잠깐만요, 대표님…! 정말 이렇게 끝내시는 겁니까…']
    },
    moneyRaise: {
      loyal: ['대표님, 정말요? 월급 인상이요? 평생 은혜 잊지 않고 일하겠습니다!', '역시 대표님은 대인배십니다! 이 마음, 무대로 갚겠습니다!'],
      rebel: ['월급 올려주시겠다니… 대표님, 오늘 무슨 바람이 불었나요? 일단 기대는 하지 않겠습니다.', '어… 진심이시면 좋고요. 말로만 끝나면 기자들한테 얘기 좀 하겠습니다? 농담이고요.'],
      fragile: ['월급… 인상이요? 저… 저 진짜여도 되나요? 혹시 꿈은 아니죠?', '정… 정말 감사합니다…! 이제 월세 걱정 덜어도 되겠어요…!'],
      clown: ['월급 인상! 이 기세면 대표님 전용 자리를 만들어 드려야겠습니다!', '오오! 드디어 통장에 웃음이 깃드는군요! 감사합니다!'],
      stoic: ['…네. 감사합니다. 더 열심히 하겠습니다.', '…받겠습니다. 성과로 보여드리죠.'],
      normal: ['정말 감사합니다! 그만큼 더 성과로 보여드리겠습니다.', '월급 인상이라니… 오늘 일할 맛 제대로 나네요!']
    },
    moneyCut: {
      loyal: ['네…? 정산이 줄어든다고요…? 아, 아마 제가 부족해서겠죠… 더 열심히 하겠습니다.', '알… 알겠습니다… 대표님도 어려우신 거겠죠… 힘내겠습니다…'],
      rebel: ['결국 이거네요. 대표님 새 차는 잘 뽑으셨나요? 기자들한테 할 말은 제가 알아서 할게요.', '정산 삭감에 이런 스케줄이라니… 대표님, 저 아직 사고 싶은 게 많은데요.'],
      fragile: ['흐… 저 이번 달 월세 어떻게 내죠… 네… 알겠습니다…', '또… 또 줄어드는 건가요… 저 이제 정말… 흑…'],
      clown: ['삭감이요? 하하, 농담이시죠? …진짜세요? 네, 예능은 계속 달리겠습니다…', '허허… 웃어야 할지 울어야 할지… 예능감으로 버텨보겠습니다…'],
      stoic: ['…이유를 묻고 싶지만, 알겠습니다.', '…네. 받아들이겠습니다.'],
      normal: ['…네, 알겠습니다. 그래도 이유는 나중에 들어볼게요.', '아… 네. 그런 사정이 있으시겠죠… 알겠습니다.']
    },
    perform: {
      loyal: ['무대는 자신 있습니다! 대표님, 지켜봐 주세요! (숨이 차오른다)', '노래도 춤도 준비됐습니다! 팬들을 위해 최선을 다하겠습니다!'],
      rebel: ['무대만 시키시면 뭐, 하죠. 대표님보다는 잘 출 테니까요.', '춤이요? 네. 어차피 무대가 제 존재 이유니까요.'],
      fragile: ['춤… 춤이요? 발이 안 떨어질 것 같아요… 해볼게요…', '노래… 좋아요… 조금 떨리지만 해볼게요…'],
      clown: ['춤 신명나게 한판 터뜨려 보겠습니다! 구독과 좋아요는 대표님 센스로!', '노래 한 곡이요? 준비된 예능감으로 무대를 웃음으로 도배하겠습니다!'],
      stoic: ['…(조용히 자세를 잡는다) 시작합니다.', '…잘 부르겠습니다.'],
      normal: ['네, 바로 보여드리겠습니다. 대표님 눈은 속일 수 없죠!', '좋습니다! 진심을 담아 보여드리겠습니다!']
    },
    generic: {
      loyal: ['대표님 말씀이라면 무엇이든! 지시만 내려주십시오.', '네, 대표님! 말씀만 하세요, 당장 달려가겠습니다!'],
      rebel: ['네, 대표님. 그 말씀은 또 어떤 함정인지 궁금하네요.', '흠… 그래서 저한테 뭘 하라는 말씀이십니까? 나름 정리해서 여쭤봅니다.'],
      fragile: ['네…? 제가 제대로 이해했나 모르겠어요… 다시 말씀해 주시겠어요?', '아… 네… 제가 뭘 잘못한 건 아니죠…?'],
      clown: ['대표님, 그거 혹시 예능 코너 기획입니까? 제가 바로 분위기 살려드리죠!', '오, 그거 좋은데요! 예능에서 쓸 수 있겠는걸요?'],
      stoic: ['…듣고 있습니다. 계속 말씀하시죠.', '…네. 알겠습니다.'],
      normal: ['네, 대표님. 무슨 말씀이신지 말씀해 주세요.', '아, 네… 그렇게 생각하시는군요. 새겨듣겠습니다.']
    }
  };

  const BASE_DELTA = {
    praise: { loyalty: 6, mental: 4, pride: 2, appeal: 1 },
    scold: { loyalty: -5, mental: -6, pride: -2 },
    comfort: { loyalty: 4, mental: 5, pride: 1 },
    fire: { loyalty: -10, mental: -9, pride: -2 },
    moneyRaise: { loyalty: 5, mental: 3, pride: 1 },
    moneyCut: { loyalty: -8, mental: -5, pride: -2 },
    perform: { variety: 3, appeal: 2, mental: -2, loyalty: 1 },
    generic: { mental: -1, variety: 1 }
  };

  function moodForChat(intent, voice) {
    if (intent === 'praise' || intent === 'comfort' || intent === 'moneyRaise') return voice === 'rebel' ? 'smug' : 'happy';
    if (intent === 'scold') return voice === 'fragile' ? 'sad' : voice === 'rebel' ? 'angry' : voice === 'loyal' ? 'nervous' : voice === 'stoic' ? 'neutral' : 'sad';
    if (intent === 'fire') return (voice === 'rebel' || voice === 'stoic') ? 'angry' : voice === 'fragile' ? 'sad' : 'shocked';
    if (intent === 'moneyCut') return voice === 'rebel' ? 'angry' : 'sad';
    if (intent === 'perform') return voice === 'fragile' ? 'nervous' : 'happy';
    return voice === 'fragile' ? 'nervous' : 'neutral';
  }

  /** 자유 입력 문장 → 의도 분류 */
  function intentOf(text, artist) {
    const t = String(text || '');
    const has = (...ws) => ws.some(w => t.includes(w));
    if (has('삼행시', '3행시', '세행시', '세 행시')) return { intent: 'mission', mission: 'acrostic' };
    if (has('해명문', '해명해', '사과문', '사과해', '해명')) return { intent: 'mission', mission: 'statement' };
    if ((has('자기PR', '자기 PR', '자기pr', '자기홍보', '자기소개') || /\bPR\b/.test(t))) return { intent: 'mission', mission: 'selfpr' };
    if (has('칭찬') && (/5|다섯|줄줄|줄\s*로|줄이|줄 써/.test(t))) return { intent: 'mission', mission: 'praise5' };
    if (has('콘셉트', '컨셉') && has('해봐', '하자', '강요', '잡아', '정해', '밀어', '가자', '보여', '해라', '변신', '도전', '새로')) return { intent: 'mission', mission: 'concept' };
    if (has('방출', '해고', '잘려', '잘라', '계약 해지', '계약해지', '쫓아내', '쫓겨', '내보내', '퇴사')) return { intent: 'fire' };
    if (has('삭감', '깎아', '깎자', '줄여', '줄여라', '감봉', '정산 줄', '월급 깎')) return { intent: 'moneyCut' };
    if (has('월급 올', '월급 인상', '연봉', '보너스', '용돈', '돈 더', '많이 줘', '많이줘', '인상해')) return { intent: 'moneyRaise' };
    if (has('춤춰', '춤을', '춤 한번', '노래 불러', '노래불러', '한 곡', '한곡', '불러봐', '춰봐', '무대 보여', '퍼포먼스', '끼를 보여', '무대 서')) return { intent: 'perform' };
    if (has('미안', '사과', '수고', '고생', '괜찮아', '쉬어', '토닥')) return { intent: 'comfort' };
    if (has('칭찬', '예뻐', '예쁘', '이쁘', '멋져', '멋있', '최고', '잘했', '사랑', '짱', '천재', '기대돼', '기대된', '고마워', '고맙', '훌륭', '완벽', '대단', '감동', '성공할')) return { intent: 'praise' };
    if (has('못했', '못해', '별로', '왜 이래', '뭐야', '답답', '정신', '프로', '노력', '부족', '각성', '똑바로', '한심', '실망', '엉망', '구려', '촌스', '재미없', '하품', '태도', '안일', '해이', '가만히', '놀고')) return { intent: 'scold' };
    return { intent: 'generic' };
  }

  function leakNews(artist) {
    return {
      tag: '논란', tone: 'bad',
      headline: `${artist.name}, SNS에 의미심장한 글… "소속사 갑질" 폭로 의혹`,
      body: `${artist.name}이(가) 자신의 SNS에 "더 이상 참을 수 없다"는 듯한 글을 남기며 갑질 논란이 재점화됐습니다. 대표님의 평판에 빨간불이 켜졌습니다.`
    };
  }

  /** 자유 대화 응답 (규칙 기반) */
  function chat(text, artist, state, opts) {
    const rng = (opts && opts.rng) || Math.random;
    const cls = intentOf(text, artist);
    if (cls.intent === 'mission') {
      const m = mission(cls.mission, artist, state, opts);
      m.intent = 'mission';
      return m;
    }
    const intent = cls.intent;
    const voice = voiceOf(artist);
    const bank = CHAT[intent][voice] || CHAT[intent].normal;
    let dialogue = fmt(pick(rng, bank), artist, state);
    const deltas = zeroDelta();
    Object.assign(deltas, BASE_DELTA[intent] || BASE_DELTA.generic);

    if (intent === 'praise' && voice === 'rebel') { Object.assign(deltas, { loyalty: 3, mental: 2, pride: 3, appeal: 1 }); }
    if (intent === 'scold' && voice === 'rebel') { Object.assign(deltas, { loyalty: -6, mental: -3, pride: 2 }); }
    if (intent === 'scold' && voice === 'fragile') { Object.assign(deltas, { loyalty: -4, mental: -8, pride: -3 }); }
    if (intent === 'fire' && voice === 'rebel') { Object.assign(deltas, { loyalty: -8, mental: -4, pride: 2 }); }
    if (intent === 'moneyCut' && voice === 'rebel') { Object.assign(deltas, { loyalty: -9, mental: -4, pride: 1 }); }
    if (intent === 'comfort' && voice === 'fragile') { Object.assign(deltas, { loyalty: 5, mental: 8, pride: 1 }); }
    if (intent === 'generic') { deltas.variety = rng() < 0.5 ? 1 : 0; }

    let mood = moodForChat(intent, voice);
    let news = null, rep = 0, heat = 0;

    // 반항적 아티스트의 폭로 위험
    let leakP = 0;
    if (voice === 'rebel' && intent === 'fire') leakP = 0.65;
    else if (voice === 'rebel' && intent === 'moneyCut') leakP = 0.55;
    else if (voice === 'rebel' && intent === 'scold') leakP = 0.45;
    else if (intent === 'scold' && artist.stats.loyalty <= 35) leakP = 0.3;
    if (leakP > 0 && rng() < leakP) {
      news = leakNews(artist); rep = -4; heat = 1; mood = 'angry';
    }
    return { intent, voice, dialogue, mood, deltas, news, rep, heat };
  }

  // ── 미션 ─────────────────────────────────────────────────────
  const ACRO_INTRO = {
    loyal: '삼행시라니, 자신 있습니다! 바로 갑니다!',
    rebel: '또 삼행시입니까… 네, 억지로라도 짜드리죠.',
    fragile: '삼… 삼행시요? 하, 해볼게요…',
    clown: '삼행시의 달인이 나섰습니다! 들어보시죠!',
    stoic: '…시작하겠습니다.',
    normal: '네, 삼행시 가겠습니다!'
  };
  const ACRO_SLOW = {
    loyal: '(잠깐 숨을 고른다) …제법이죠?',
    rebel: '(스스로도 어이없다는 듯 한숨)',
    fragile: '(식은땀을 닦는다) 이… 이게 맞나요…?',
    clown: '(일부러 과장된 표정) 짜잔!',
    stoic: '(정적) …끝.',
    normal: '(살짝 머쓱) …어때요?'
  };

  const PRAISE5 = {
    sincere: [
      '대표님의 카리스마는 오늘도 사옥 전 층을 울립니다.',
      '대표님이 계신 곳이 곧 시상식 무대입니다.',
      '대표님의 한 마디면 회사 주가가 두 배로 오릅니다.',
      '대표님의 눈빛은 매니저들 사이에서 국보급 문화재로 지정됐습니다.',
      '대표님, 오늘도 존재 자체로 감사합니다!'
    ],
    backhand: [
      '대표님은 말씀만 하시면 세상이 다 굴러간다고 믿으시죠.',
      '대표님의 패션 센스는… 늘 예측 불가합니다.',
      '대표님의 인내심은 은근히 짧습니다. 그게 그나마 인간미죠.',
      '대표님의 카리스마는 소문보다 낮은 편입니다. 실망하셨죠?',
      '그래도 사장님이니까요. 끊을 수 없는 인연이죠.'
    ],
    tearful: [
      '대표님… 저 안 버리시죠? 진짜요?',
      '대표님은 제게 세상을 보여주셨어요. 특히 연습실 천장을요.',
      '대표님의 말씀은 늘 마음에 새깁니다. 새기다 보면 가끔 아파요.',
      '대표님이 계셔서 오늘도 제가 여기 있어요. 제발 계속 계셔주세요.',
      '사랑합니다, 대표님. 계약서에 적힌 대로…'
    ],
    gag: [
      '대표님의 머리는 총명합니다. 두피까지 빛나요!',
      '대표님의 유머 감각은 90년대 코미디 프로급입니다.',
      '대표님의 걸음걸이는 품격이 느껴집니다. 약간 퇴근하는 사람 같죠.',
      '대표님의 카리스마 덕에 오늘도 사무실 공기가 맑습니다.',
      '대표님만 세상에 계셔도 코미디 페스티벌은 대성공입니다!'
    ],
    dry: [
      '대표님의 결정은 대체로 옳습니다. 가끔 틀릴 뿐이죠.',
      '대표님은 말이 적고 결과가 큽니다.',
      '대표님의 카리스마는 설명이 필요 없습니다.',
      '대표님이 계시면 회의가 빨리 끝납니다.',
      '이상입니다. 박수는 생략하겠습니다.'
    ]
  };
  const PRAISE5_INTRO = {
    loyal: '대표님 칭찬 5줄, 진심을 담아 갑니다!',
    rebel: '대표님 칭찬 5줄이라니… 어렵게 써봤습니다.',
    fragile: '다… 다섯 줄이요? 대표님… 해볼게요…',
    clown: '대표님 칭찬 5줄! 웃음 보장으로 갑니다!',
    stoic: '…칭찬 5줄. 짧게 하겠습니다.',
    normal: '대표님 칭찬 5줄, 정성껏 준비했습니다!'
  };

  const CONCEPT_LINE = {
    loyal: '대표님의 아이디어는 역시 천재적이십니다! {k}… 완벽하게 소화해 내겠습니다!',
    rebel: '…{k}요? 대표님, 이거 우리 팀이 아니라 벌칙 코너 아닙니까? (한숨) 그래도 시키시면 하죠. 팬들이 웃어주면 좋고요.',
    fragile: '그… 그런 콘셉트를 제가…? 네… 해볼게요… (눈시울) 대표님은 절 시험에 들게 하시네요.',
    clown: '{k}! 오히려 좋습니다! 이거 완전 대박 나는 거 아닙니까? 오늘부터 제 별명은 그걸로 하죠!',
    stoic: '…{k}. (정적) 하겠습니다. 결과로 보여드리죠.',
    normal: '{k}라니… 예상 못 했지만, 한 번 해보겠습니다. 대신 무대 의상은 상의해 주세요.'
  };

  const STATEMENT_EXCUSE = {
    loyal: '논란의 발단이 된 행동은 모두 저의 부족함 때문이었습니다.',
    rebel: '다만 일부 억측은 사실과 다르며, 소속사와 충분히 논의 중입니다. (대표님, 이 문장만은 꼭 이대로 가야 합니다)',
    fragile: '순간의 실수였습니다… 정말 죄송합니다…',
    clown: '사실 그 표정은 예능 연습 중이었습니다… 변명이 길어질 것 같아 여기서 줄이겠습니다.',
    stoic: '다만 사실관계는 차차 밝히겠습니다.',
    normal: '부족한 제가 조금 더 신중했어야 했습니다.'
  };

  const SELFPR = {
    loyal: '안녕하세요! 드카엔터테인먼트의 보석, {n}입니다! 대표님이 키워주신 그대로 성장했습니다. {c}의 매력 한 스푼에 팬사랑 한 보따리 얹어서, 10초 안에 여러분 마음을 훔쳐가겠습니다! 감사합니다!',
    rebel: '네, {n}입니다. 10초라니 짧네요, 할 말이 산 같은데. {c} 담당이니까 그냥 웃고 가시죠. 어때요, 마음에 드셨나요?',
    fragile: '안… 안녕하세요, {n}입니다… 10초 안에 끝내야 하죠? 떨려서… 하지만 {c} 매력은 자신 있어요…! 지켜봐 주세요…!',
    clown: '안녕하세요! 웃음 폭탄 {n}입니다! 10초 동안 웃고 못 웃기면 제가 밥 삽니다! {c}의 신선함, 예능감의 폭발력! 지금 바로 확인하세요!',
    stoic: '…{n}입니다. {c}. 잘 부탁합니다. …이상.',
    normal: '안녕하세요, {n}입니다! {c} 매력은 기본, 예능감은 옵션, 사랑은 필수! 10초 안에 여러분의 마음을 훔쳐가겠습니다! 감사합니다!'
  };

  /** 빠른 미션 (acrostic | praise5 | concept | statement | selfpr) */
  function mission(type, artist, state, opts) {
    const rng = (opts && opts.rng) || Math.random;
    const voice = voiceOf(artist);
    const deltas = zeroDelta();
    let dialogue = '', mood = 'happy', news = null, rep = 0, heat = 0;

    if (type === 'acrostic') {
      const words = D.ACROSTIC_WORDS;
      const word = words[Math.abs((state.day || 1) + (artist.seed || 0)) % words.length];
      const idxMap = { loyal: 0, rebel: 1, fragile: 2, clown: 3, stoic: 1, normal: Math.floor(rng() * 4) };
      let idx = idxMap[voice] !== undefined ? idxMap[voice] : 0;
      if (voice === 'normal') idx = Math.floor(rng() * 4);
      const lines = word.split('').map(ch => `${ch} — ${D.SYLLABLES[ch][idx]}`);
      const good = artist.stats.variety >= 45 || voice === 'clown';
      dialogue = `${ACRO_INTRO[voice]}\n『${word}』 삼행시!\n${lines.join('\n')}${good ? '' : '\n' + ACRO_SLOW[voice]}`;
      Object.assign(deltas, { variety: good ? 4 : 2, appeal: good ? 1 : 0, mental: -2, loyalty: 1 });
      mood = good ? 'happy' : 'nervous';
    } else if (type === 'praise5') {
      const set = voice === 'rebel' ? PRAISE5.backhand : voice === 'fragile' ? PRAISE5.tearful
        : voice === 'clown' ? PRAISE5.gag : voice === 'stoic' ? PRAISE5.dry : PRAISE5.sincere;
      dialogue = `${PRAISE5_INTRO[voice]}\n` + set.map((l, i) => `${i + 1}. ${l}`).join('\n');
      if (voice === 'rebel') Object.assign(deltas, { variety: 3, pride: 2, loyalty: -1, mental: 1 });
      else Object.assign(deltas, { variety: 3, loyalty: 2, mental: 2, pride: 1 });
      mood = voice === 'rebel' ? 'smug' : voice === 'stoic' ? 'neutral' : 'happy';
    } else if (type === 'concept') {
      const list = D.ABSURD_CONCEPTS;
      const k = list[Math.abs((state.day || 1) * 3 + (artist.seed || 0)) % list.length];
      dialogue = fmt(CONCEPT_LINE[voice], artist, state).replace(/\{k\}/g, `‘${k}’`) + '\n→ 다음 주 무대에서 바로 보여드리겠습니다.';
      Object.assign(deltas, { pride: -4, variety: 4, mental: -3, loyalty: -1, appeal: 2, revenue: 1 });
      mood = voice === 'fragile' ? 'sad' : voice === 'rebel' ? 'smug' : voice === 'stoic' ? 'neutral' : 'happy';
      if (artist.stats.appeal >= 65) {
        news = { tag: '연예', tone: 'hot', headline: `${artist.name}, 파격 콘셉트 '${k}' 예고… 팬덤 술렁`, body: `드카엔터테인먼트가 ${artist.name}에게 황당한 콘셉트를 강요했다는 소식에 팬들의 반응이 엇갈리고 있습니다.` };
        rep = 1;
      }
    } else if (type === 'statement') {
      dialogue = `안녕하세요, 드카엔터테인먼트 소속 ${artist.name}입니다.\n먼저 불미스러운 일로 심려를 끼쳐드려 고개 숙여 사과드립니다.\n${STATEMENT_EXCUSE[voice]}\n복귀까지 자숙하며 겸손한 태도로 임하겠습니다. 다시 한 번 머리 숙여 사과드립니다.`;
      Object.assign(deltas, { mental: -2, loyalty: 1, appeal: 1 });
      rep = 2; heat = -1;
      mood = voice === 'fragile' ? 'sad' : 'neutral';
      news = { tag: '속보', tone: 'info', headline: `${artist.name}, 공식 해명문 발표… "고개 숙여 사과"`, body: `드카엔터테인먼트 소속 ${artist.name}이(가) 논란과 관련해 공식 해명문을 발표했습니다. "겸손한 태도로 임하겠다"는 입장입니다.` };
    } else if (type === 'selfpr') {
      dialogue = fmt(SELFPR[voice], artist, state);
      Object.assign(deltas, { variety: 3, appeal: 2, pride: 1, mental: -1, loyalty: 1 });
      mood = voice === 'fragile' ? 'nervous' : voice === 'stoic' ? 'neutral' : 'happy';
    } else {
      return chat('안녕하세요?', artist, state, opts);
    }
    return { intent: 'mission', mission: type, voice, dialogue, mood, deltas, news, rep, heat };
  }

  // ── 대표 권한 버튼 ───────────────────────────────────────────
  const POWER_TEXT = {
    bonus: {
      loyal: '대표님…! 이 보너스, 평생 은혜로 갚겠습니다! 오늘 밤도 연습실 불 밝히겠습니다!',
      rebel: '어… 이걸 주시네요? 흠, 받을 건 받죠. 대표님이 의외로 챙겨주시는구만요.',
      fragile: '저… 저 이거 받아도 되나요…? 으앙, 감사합니다 대표님…!',
      clown: '보너스?! 대표님 오늘 진짜 멋있으십니다! 이 돈으로 팀원들한테 치킨 쏩니다!',
      stoic: '…감사히 받겠습니다. (고개를 깊게 숙였다)',
      normal: '감사합니다 대표님! 기대에 보답하겠습니다.'
    },
    cut: {
      loyal: '네…? 정산이 줄어든다고요…? 아, 아마 제가 부족해서겠죠… 더 열심히 하겠습니다.',
      rebel: '…결국 이거군요. 대표님 새 차는 잘 뽑으셨습니까? 기자들한테 할 말은 제가 알아서 준비해 둘게요.',
      fragile: '흐… 저 이번 달 월세는 어떻게 하죠… 네… 알겠습니다…',
      clown: '삭감이요? 하하… 농담이시죠? …진짜요? 네, 예능은 계속 달리겠습니다…',
      stoic: '…이유는 묻지 않겠습니다. 알겠습니다.',
      normal: '…네, 알겠습니다. 대신 다음 정산 때는 제대로 부탁드립니다.'
    },
    schedule: {
      loyal: '새벽 4시 스케줄까지…? 네! 대표님이 시키시는 거니 무조건 달리겠습니다! (눈 밑이 어둡다)',
      rebel: '예능 3개, 광고 2개, 화보까지… 대표님, 제가 사람인지 로봇인지 아십니까? (한숨) 네, 하겠습니다.',
      fragile: '저… 저 너무 졸려요… 쓰러질 것 같아요… 대표님, 조금만… 쉬면 안 될까요…',
      clown: '살인 스케줄 환영합니다! 예능에서 쓰러져도 웃기면 장땡이죠! …근데 잠은 좀 재워주세요.',
      stoic: '…스케줄 표 받았습니다. 소화하겠습니다. (커피 한 잔을 원샷했다)',
      normal: '네, 열심히 하겠습니다…! (조용히 기지개를 폈다)'
    },
    hiatus_on: {
      loyal: '네… 대표님의 결정을 따르겠습니다. 조용히 반성하고 더 나은 모습으로 돌아오겠습니다.',
      rebel: '자숙이요? 뭐, 숨 좀 돌릴 수 있으니 잘됐네요. 그동안 밀린 SNS 글 좀 정리하죠.',
      fragile: '자… 자숙이요…? 저 잘못한 게 있나요…? 네… 조용히 있을게요…',
      clown: '자숙이라니… 예능계에 큰 별이 지는군요! 하지만 잠깐 숨 고르고 오겠습니다!',
      stoic: '…알겠습니다. 조용히 지내겠습니다.',
      normal: '네… 잠시 쉬면서 마음을 다잡겠습니다. 기다려 주세요.'
    },
    hiatus_off: {
      loyal: '다시 무대에 서게 해주셔서 감사합니다! 더 성숙해진 모습 보여드리겠습니다!',
      rebel: '복귀는 좋은데… 또 삭감하실 건 아니죠? 어쨌든 잘 부탁드립니다.',
      fragile: '저… 다시 해도 되는 거죠…? 네! 열심히 하겠습니다…!',
      clown: '복귀 신고! 예능계의 요정이 돌아옵니다!',
      stoic: '…돌아왔습니다. 공백은 실력으로 메우겠습니다.',
      normal: '복귀 감사합니다, 대표님! 첫 무대 기대해 주세요!'
    },
    ace: {
      loyal: '에이스라니…! 대표님, 이 은혜는 무대에서 갚겠습니다! 앞장서서 달리겠습니다!',
      rebel: '에이스…? 흠, 당연한 결과 아닙니까. 더 압박은 좀 가볍게 주시죠.',
      fragile: '제… 제가 에이스요? 정말요? 잘할 수 있을까요… 네, 해야죠…!',
      clown: '에이스 등극! 이제 나도 대표님의 오른팔! 왼팔은 예능감으로 대신하겠습니다!',
      stoic: '…에이스. 무게가 느껴지지만, 받겠습니다.',
      normal: '에이스 승진 감사합니다, 대표님! 팀의 간판답게 보여드리겠습니다.'
    },
    fire: {
      loyal: '대표님…?! 계약 해지라니요…! 저 어디 안 가요…! 한 번만 더 기회를 주세요…!',
      rebel: '결국 이렇게 되네요. 후회하실 겁니다, 대표님. 기자회견 준비는 해두시죠.',
      fragile: '나… 나가라니요…? 저… 제가 뭘… 흐엉…',
      clown: '방출이라니… 하하… 마지막으로 웃고 나가겠습니다…! 예능감 아까우시겠지만요…',
      stoic: '…알겠습니다. 짐 챙기겠습니다. 그동안 감사했습니다.',
      normal: '…네, 알겠습니다. 그동안 감사했습니다.'
    }
  };

  function power(name, artist, state) {
    const voice = voiceOf(artist);
    const deltas = zeroDelta();
    let mood = 'neutral', news = null, rep = 0, heat = 0, extra = {};
    const dialogue = POWER_TEXT[name] ? POWER_TEXT[name][voice] : '…';

    switch (name) {
      case 'bonus':
        Object.assign(deltas, { loyalty: 9, mental: 5, pride: 2, appeal: 1 });
        mood = 'happy'; rep = 1;
        break;
      case 'cut':
        Object.assign(deltas, { loyalty: -11, mental: -6, pride: -3 });
        mood = voice === 'rebel' ? 'angry' : 'sad';
        news = { tag: '논란', tone: 'bad', headline: `${artist.name}, 정산 삭감에 '씁쓸'… 소속사 신뢰 흔들`, body: `드카엔터테인먼트가 ${artist.name}의 정산을 전격 삭감했습니다. 팬들 사이에서 "대표가 너무한다"는 반응이 나오고 있습니다.` };
        rep = -2; heat = 1;
        break;
      case 'schedule':
        Object.assign(deltas, { mental: -8, loyalty: -4, variety: 5, appeal: 3, revenue: 4 });
        mood = voice === 'rebel' ? 'angry' : voice === 'clown' ? 'smug' : 'nervous';
        news = { tag: '연예', tone: 'info', headline: `${artist.name}, 강행군 스케줄 소화… 팬들 "건강 걱정"`, body: `소속사가 ${artist.name}에게 무리한 일정을 밀어붙이며 체력 소모가 우려되고 있습니다.` };
        break;
      case 'hiatus_on':
        Object.assign(deltas, { mental: 3 });
        mood = voice === 'rebel' ? 'smug' : voice === 'clown' ? 'neutral' : 'sad';
        news = { tag: '속보', tone: 'info', headline: `${artist.name}, 활동 중단(자숙) 선언… 소속사 "깊이 반성 중"`, body: `드카엔터테인먼트가 ${artist.name}의 활동을 전격 중단시켰습니다. 한동안 무대에 모습을 드러내지 않습니다.` };
        rep = 2; heat = -1;
        extra.status = 'hiatus';
        break;
      case 'hiatus_off':
        Object.assign(deltas, { mental: 5, loyalty: 2, appeal: 1 });
        mood = voice === 'fragile' ? 'nervous' : voice === 'stoic' ? 'neutral' : 'happy';
        news = { tag: '호재', tone: 'good', headline: `${artist.name}, 자숙 마치고 복귀… "더 성숙해진 모습"`, body: `${artist.name}이(가) 오랜 자숙을 끝내고 활동을 재개합니다. 팬덤 응원 열기가 뜨겁습니다.` };
        rep = 2;
        extra.status = 'active';
        break;
      case 'ace':
        Object.assign(deltas, { pride: 8, appeal: 6, revenue: 6, loyalty: 4, mental: 3 });
        mood = voice === 'rebel' ? 'smug' : voice === 'stoic' ? 'neutral' : 'happy';
        news = { tag: '호재', tone: 'good', headline: `드카엔터테인먼트, ${artist.name} '에이스' 카드 발탁… 기대감 상승`, body: `${artist.name}이(가) 소속사 간판 자리에 오르며 다음 활동에 관심이 쏠립니다.` };
        rep = 2;
        extra.ace = true;
        break;
      case 'fire': {
        Object.assign(deltas, { loyalty: -10, mental: -10 });
        const leak = artist.stats.loyalty <= 45 && (artist.stats.pride >= 55 || artist.stats.mental <= 40);
        mood = voice === 'fragile' ? 'sad' : (voice === 'rebel' || voice === 'stoic') ? 'angry' : 'shocked';
        if (leak) {
          news = { tag: '속보', tone: 'bad', headline: `${artist.name}, 방출 후 폭로전… "대표 갑질에 못 견뎌"`, body: `${artist.name}이(가) 계약 해지 직후 기자회견을 예고하며 갑질 폭로전을 선언했습니다. 대표님의 평판이 크게 흔들립니다.` };
          rep = -8; heat = 2;
        } else {
          news = { tag: '속보', tone: 'hot', headline: `${artist.name}, 드카엔터테인먼트와 전격 계약 해지… 팬들 충격`, body: `${artist.name}이(가) 소속사와 결별했습니다. 팬들 사이에서는 아쉬움과 우려가 교차하고 있습니다.` };
          rep = -3;
        }
        extra.fire = true;
        break;
      }
      default: break;
    }
    return { intent: 'power', power: name, voice, dialogue, mood, deltas, news, rep, heat, extra };
  }

  // ── 일일 랜덤 이슈 ───────────────────────────────────────────
  const EVENTS = [
    {
      id: 'reverse', tag: '연예', tone: 'good', w: 3, rep: 2,
      cond: a => a.status === 'active' && a.stats.appeal >= 55,
      deltas: { appeal: 5, revenue: 4 },
      build: a => ({ headline: `${a.name}, 3년 전 수록곡 역주행 시작… 음원차트 진입`, body: `팬들 사이에서 뒤늦게 재조명된 ${a.name}의 옛 수록곡이 차트를 타기 시작했습니다.` })
    },
    {
      id: 'dating', tag: '연예', tone: 'hot', w: 2, rep: 1,
      cond: a => a.status === 'active',
      deltas: { appeal: 2, mental: -2, loyalty: -1 },
      build: a => ({ headline: `${a.name}, 열애설 포착… 소속사 "확인 중"`, body: `${a.name}의 열애설이 불거지며 팬들의 관심이 쏠리고 있습니다.` })
    },
    {
      id: 'transfer', tag: '연예', tone: 'hot', w: 2, rep: 0,
      cond: () => true,
      deltas: { loyalty: -2, pride: 2 },
      build: a => ({ headline: `대형 기획사, ${a.name} 영입설… 소속사 "사실무근"`, body: `${a.name}을(를) 향한 러브콜설이 돌고 있습니다.` })
    },
    {
      id: 'variety', tag: '호재', tone: 'good', w: 2.5, rep: 1,
      cond: a => a.status === 'active' && a.stats.variety >= 45,
      deltas: { variety: 3, appeal: 3 },
      build: a => ({ headline: `${a.name}, 예능서 '제2의 전성기'… 시청률 상승세`, body: `${a.name}의 입담이 예능가를 흔들며 재조명받고 있습니다.` })
    },
    {
      id: 'malicious', tag: '논란', tone: 'bad', w: 2, rep: -1,
      cond: () => true,
      deltas: { mental: -4 },
      build: a => ({ headline: `${a.name}, 악플에 고통 토로… 팬들 응원 댓글 릴레이`, body: `온라인상 악성 댓글로 ${a.name}이(가) 힘들어하고 있다는 소식이 전해졌습니다.` })
    },
    {
      id: 'fanmeet', tag: '호재', tone: 'good', w: 2, rep: 1,
      cond: a => a.status === 'active',
      deltas: { revenue: 3, appeal: 2 },
      build: a => ({ headline: `${a.name} 팬미팅, 오픈 5분 만에 매진`, body: `${a.name}의 팬미팅 티켓이 순식간에 동이 나며 인기를 입증했습니다.` })
    },
    {
      id: 'ad', tag: '호재', tone: 'good', w: 2, rep: 1,
      cond: a => a.status === 'active' && a.stats.appeal >= 60,
      deltas: { revenue: 5, appeal: 3 },
      build: a => ({ headline: `${a.name}, 화장품 모델 발탁… 광고계 러브콜`, body: `${a.name}이(가) 새 광고 모델로 낙점되며 몸값이 오르고 있습니다.` })
    },
    {
      id: 'past', tag: '논란', tone: 'bad', w: 1.5, rep: -3, heat: 1,
      cond: () => true,
      deltas: { mental: -4, appeal: -2 },
      build: a => ({ headline: `${a.name}, 과거 발언 재조명 논란… "경솔했다"`, body: `${a.name}의 과거 발언이 온라인 커뮤니티에서 도마에 오르며 논란이 번지고 있습니다.` })
    }
  ];

  const CRISIS_NEWS = [
    { headline: '[속보] 갑질 논란 확산… 기자들 사옥 앞 집결', body: '드카엔터테인먼트 사옥 앞에 취재진이 몰려들고 있습니다. 대표님의 해명이 시급합니다.' },
    { headline: '"대표가 너무한다"… 전·현직 아티스트 폭로 잇따라', body: '갑질 논란의 후폭풍이 거셉니다. 광고주들도 눈치를 보고 있다는 소식입니다.' },
    { headline: '광고주 줄줄이 계약 해지… "이미지 타격"', body: '위기 여파로 광고와 섭외가 연달아 취소되고 있습니다. 여론 반전이 절실합니다.' },
    { headline: '커뮤니티서 불매 운동 확산… "드카엔터테인먼트 물러나라"', body: '온라인 커뮤니티에서 불매 움직임이 번지며 회사 이미지가 추락하고 있습니다.' }
  ];

  function randomEvent(state, rng) {
    rng = rng || Math.random;
    const artists = (state.artists || []);
    if (!artists.length) return null;
    if (state.crisis && rng() < 0.4) {
      const c = pick(rng, CRISIS_NEWS);
      return { news: { tag: '위기', tone: 'bad', headline: c.headline, body: c.body }, artistId: null, deltas: null, rep: -1, heat: 0, crisis: true };
    }
    const a = pick(rng, artists);
    const pool = EVENTS.filter(ev => ev.cond(a, state));
    if (!pool.length) return null;
    const total = pool.reduce((s, e) => s + e.w, 0);
    let t = rng() * total, ev = pool[pool.length - 1];
    for (const e of pool) { t -= e.w; if (t <= 0) { ev = e; break; } }
    const b = ev.build(a, state);
    return { news: { tag: ev.tag, tone: ev.tone, headline: b.headline, body: b.body }, artistId: a.id, deltas: ev.deltas || null, rep: ev.rep || 0, heat: ev.heat || 0 };
  }

  function greeting(artist) {
    const voice = voiceOf(artist);
    const map = {
      loyal: '대표님, 부르셨습니까! 오늘도 시키시는 대로 열심히 하겠습니다!',
      rebel: '…부르셨습니까. 오늘은 또 무슨 지시인지 궁금하네요.',
      fragile: '대… 대표님, 부르셨나요…? 열심히 하겠습니다…!',
      clown: '대표님! 예능계의 보물 {n}, 대령했습니다! 오늘 뭐부터 웃겨드릴까요?',
      stoic: '…왔습니다. 지시하십시오.',
      normal: '대표님, {n}입니다. 오늘 지시하실 내용을 말씀해 주세요.'
    };
    return map[voice].replace(/\{n\}/g, artist.name);
  }

  window.ENT_ENGINE = { chat, mission, power, greeting, randomEvent, voiceOf, intentOf };
})();
