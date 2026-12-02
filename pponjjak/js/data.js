/* ===== 뽕짝연주단 v1.3 — data.js =====
   악기(단원) 정의 · 18곡 레퍼토리 · 공연장(무대) 등급 · 편곡 역할

   · 마디 표기: "음:길이" 토큰을 16분음표 1스텝 단위로 읽는다. 4/4 한 마디 = 16스텝.
     '_' 는 쉼표(길이만 소비). parseBars() 가 [스텝, 음이름, 길이] 배열로 바꾼다.
   · 뽕짝 편곡 원칙 — 실제 트로트 채보·주법 자료를 토대로:
       리듬: 4/4 한 마디를 '쿵-짝-쿵-짝' 두 박 단위로. 1·3박 킥·베이스 근음, 2·4박 스네이어·화음.
             빠른 곡(관광버스·축제)은 네 박 킥 + 뒷박 오픈 하이햇(디스코 비트).
       아코디언 왼손: 1·3박 깊고 긴 베이스(쿵) + 2·4박 짧게 끊는 화음(짝) — 폴카/옥타브 주법.
       베이스: 근음 → 5음 → 근음(옥타브) → 5음/워킹으로 걷는 추진력.
       리드(전자오르간): 멜로디 + 3도/6도 더블링 + 박 앞 16분음표 꺾기(앞꾸밈음).
       간주: 색소폰·일렉기타가 한 옥타브 위/아래로 뽕끼 있게 받는다.

   v1.3 — 〈사랑은 아무나 하나〉를 레퍼토리에서 빼고, 국민 뽕짝 명곡 6곡을 새로 채보했다.
   · 조성·빠르기·박자·코드 진행은 악보/코드 자료(악보바다·ChordTool·위잉기타)로 확인했다.
     무조건 Em ♩=143 · 어머나 Bbm ♩=113 · 내 나이가 어때서 Bb ♩=134
     고장난 벽시계 Ab ♩=104 · 아모르 파티 F#m ♩=134 · 샤방샤방 F#m ♩=132
   · 8마디 훅만 그리드에 끼워 넣던 v1.2와 달리 곡마다 20~24마디(전주·절·후렴)를
     원곡 가창 리듬대로 얹었다. 붙임줄·당김음·쉼표 자리를 살려 프레이즈가 끊기지 않는다. */

export const NOTE_OFFSETS = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function noteToMidi(name) {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(String(name).trim());
  if (!m) return 60;
  return (parseInt(m[2], 10) + 1) * 12 + NOTE_OFFSETS[m[1]];
}
export function midiToName(m) {
  const o = Math.floor(m / 12) - 1;
  return SHARP[((m % 12) + 12) % 12] + o;
}
export function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

const CHORDS = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  dim: [0, 3, 6], sus4: [0, 5, 7], add9: [0, 4, 7, 14], '7sus4': [0, 5, 7, 10], m6: [0, 3, 7, 9],
};
export function chordTones(sym) {
  const m = /^([A-G][#b]?)(maj7|m7|dim|sus4|add9|7sus4|m6|m|7|)$/.exec(String(sym).trim());
  if (!m) return { root: 'C', intervals: [0, 4, 7] };
  return { root: m[1], intervals: CHORDS[m[2]] || CHORDS[''] };
}

/* 마디 문자열 배열 → 연주 스텝 배열 */
export function parseBars(list, beats = 4) {
  const spb = beats * 4;
  const out = [];
  list.forEach((bar, bi) => {
    let pos = bi * spb;
    String(bar).trim().split(/\s+/).filter(Boolean).forEach(tok => {
      const [note, len] = tok.split(':');
      const d = parseInt(len, 10) || 1;
      if (note !== '_') out.push([pos, note, d]);
      pos += d;
    });
  });
  return out;
}

/* ───────────── 단원(악기) ─────────────
   role = 편곡에서 맡는 역할(audio.js notesForStep 이 해석)
   row/deg 는 예전 오케스트라 배치 흔적(무대 배치는 layout.js SLOT 이 담당) */
export const PARTS = [
  /* 핵심 반주·리드 */
  { id: 'organ', name: '전자오르간', en: 'Electric Organ', family: 'keys', emoji: '🎹', color: '#ffc95e', role: 'lead', max: 6, cost: 0, start: 3,
    desc: '뽕짝의 알파이자 오메가. 야마하 엘렉톤·롤랜드 SH-2000의 꽈배기 리드로 멜로디와 쿵짝 코드를 동시에 칩니다.' },
  { id: 'accordion', name: '아코디언', en: 'Accordion', family: 'keys', emoji: '🪗', color: '#e88a4a', role: 'squeeze', max: 8, cost: 0, start: 3,
    desc: '뽕-짝-뽕-짝 다운스트로크의 심장. 구슬픈 멜로디와 화음을 한 몸으로 끌어안습니다.' },
  { id: 'eguitar', name: '일렉트릭 기타', en: 'Electric Guitar', family: 'guitar', emoji: '🎸', color: '#e0574a', role: 'gsolo', max: 5, cost: 320,
    desc: '전주·간주에서 비브라토 넉넉한 뽕끼 솔로. 짝박 리듬 스트로크도 함께 맡습니다.' },
  { id: 'bass', name: '베이스 기타', en: 'Electric Bass', family: 'bass', emoji: '🎸', color: '#8fb8e8', role: 'bass', max: 4, cost: 0, start: 2,
    desc: '1·3박 근음과 5음을 오가며 쿵짝의 추진력을 만드는 리듬 뼈대.' },
  { id: 'edrums', name: '전자드럼', en: 'Electronic Drums', family: 'drums', emoji: '🥁', color: '#b9c6d6', role: 'drums', max: 3, cost: 0, start: 2,
    desc: '관광버스 메들리 특유의 뚱뚱한 전자 킥·스네어·하이햇·박수. 1·3박 쿵, 2·4박 짝.' },
  { id: 'piano', name: '피아노 · 신스 패드', en: 'Piano / Synth Pad', family: 'keys', emoji: '🎹', color: '#e8e2d4', role: 'pad', max: 2, cost: 240,
    desc: '7080 세미 트로트의 화성 패드. EDM 뽕짝 빌드업에서는 넓게 깔려 무대를 채웁니다.' },
  /* 관악·브라스 */
  { id: 'saxophone', name: '색소폰', en: 'Saxophone', family: 'brass', emoji: '🎷', color: '#e8c46a', role: 'sax', max: 5, cost: 480,
    desc: '트로트 간주·호소력 있는 솔로 라인의 상징. 테너 색소폰이 뽕끼를 책임집니다.' },
  { id: 'trumpet', name: '트럼펫', en: 'Trumpet', family: 'brass', emoji: '🎺', color: '#f0c766', role: 'fanfare', max: 6, cost: 300,
    desc: '인트로·간주 팡파르. 감정이 터지는 순간을 알리는 황금빛 신호음.' },
  { id: 'trombone', name: '트롬본', en: 'Trombone', family: 'brass', emoji: '🎺', color: '#d8a45e', role: 'lowbrass', max: 5, cost: 380,
    desc: '브라스 섹션의 중저음 받침. 슬라이드를 밀고 당기며 화음의 두께를 만듭니다.' },
  { id: 'clarinet', name: '클라리넷', en: 'Clarinet', family: 'woodwind', emoji: '🎵', color: '#8fb8d8', role: 'woodfill', max: 5, cost: 180,
    desc: '부드러운 나무 소리로 멜로디를 감싸고, 마디 끝에 맛깔난 16분음표 장식을 넣습니다.' },
  { id: 'flute', name: '플루트', en: 'Flute', family: 'woodwind', emoji: '🪈', color: '#9fd0e6', role: 'woodfill', max: 4, cost: 160,
    desc: '관현악 트로트의 맑은 고음. 멜로디 위에서 반짝이는 장식을 얹습니다.' },
  /* 현악·퍼커션 */
  { id: 'strings', name: '바이올린 · 스트링스', en: 'Strings', family: 'strings', emoji: '🎻', color: '#e2b25c', role: 'strings', max: 8, cost: 420,
    desc: '후렴·클라이맥스에서 드라마틱하게 깔리는 배경 현악. 곡의 눈물샘을 담당합니다.' },
  { id: 'tamb', name: '탬버린', en: 'Tambourine', family: 'percussion', emoji: '🪇', color: '#d8c79a', role: 'tamb', max: 4, cost: 140,
    desc: '8분음표 셰이크로 흥을 굴립니다. 짝박마다 챙— 하고 손목을 튕깁니다.' },
  { id: 'perc', name: '카우벨 · 콩가 · 캐스터네츠', en: 'Percussion Set', family: 'percussion', emoji: '🔔', color: '#c9a24a', role: 'perc', max: 5, cost: 260,
    desc: '카우벨·콩가·캐스터네츠 세트. 뽕짝의 잔박을 촘촘하게 채우는 라틴 감초.' },
  /* 국악·이색 */
  { id: 'kkwang', name: '꽹과리', en: 'Kkwaenggwari', family: 'korean', emoji: '🔔', color: '#f2d06b', role: 'kkwang', max: 4, cost: 220,
    desc: '깽— 쇠가 울리면 어깨가 절로 들썩입니다. 민요 메들리의 신명을 여는 타악.' },
  { id: 'janggu', name: '장구', en: 'Janggu', family: 'korean', emoji: '🪘', color: '#c98a4b', role: 'janggu', max: 4, cost: 200,
    desc: '쿵덕쿵덕. 궁편과 채편을 오가며 뽕짝 리듬에 판을 깔아 줍니다.' },
  { id: 'buk', name: '북', en: 'Buk Drum', family: 'korean', emoji: '🥁', color: '#b98a55', role: 'buk', max: 3, cost: 240,
    desc: '둥—둥— 낮게 울리는 모듬북. 곡의 첫 박과 후렴을 묵직하게 받칩니다.' },
  { id: 'taepyeongso', name: '태평소', en: 'Taepyeongso', family: 'korean', emoji: '📯', color: '#e0a95a', role: 'taepso', max: 4, cost: 520,
    desc: '하늘을 찌르는 국악 숌. 민요 뽕짝에서 멜로디를 한 옥타브 위에서 함께 부릅니다.' },
  { id: 'haegeum', name: '해금', en: 'Haegeum', family: 'korean', emoji: '🎻', color: '#d8a45e', role: 'haegeum', max: 4, cost: 440,
    desc: '두 줄 사이로 미끄러지는 애절한 활 소리. 세미 트로트에 국악의 눈물을 얹습니다.' },
  { id: 'harmonica', name: '하모니카', en: 'Harmonica', family: 'special', emoji: '🎼', color: '#bfe2f0', role: 'harmonica', max: 4, cost: 340,
    desc: '포켓 속의 서정. 멜로디 아래에서 3도 화음을 불어 넣습니다.' },
  { id: 'shout', name: '보컬 추임새', en: 'Vocal Shouts', family: 'voice', emoji: '📣', color: '#f0a79f', role: 'shout', max: 6, cost: 560,
    desc: '\"아싸~\" \"좋다!\" 짧은 실제 합창 추임새. 4마디마다 무대 뒤에서 터집니다.' },
];

export const PART_BY_ID = Object.fromEntries(PARTS.map(p => [p.id, p]));
export const PART_NAME = Object.fromEntries(PARTS.map(p => [p.id, p.name]));

/* ───────────── 레퍼토리 ─────────────
   v1.3 — 국민 뽕짝 명곡 6곡을 새로 채보해 맨 앞에 배치했다.
   · 음정: 원곡 조성 그대로(계명/코드 자료 대조).
   · 리듬: 4/4 뽕짝 그리드(16분음표 1스텝)에 원곡 가창 리듬대로 얹었다.
   · 곡마다 credit 에 원곡 정보(가수·작사·작곡·연도)를 남겼다. */
const P = {};

/* ── v1.2 진짜 뽕짝 명곡 ── */
P.namhaeng = {
  id: 'namhaeng', title: '남행열차', sub: '김수희 · 1987 · 작곡 김진룡', mood: '달림', bpm: 148, beats: 4, bars: 8,
  key: 'C minor', cost: 0, fameReq: 0, groove: 'bus', real: true,
  credit: { singer: '김수희', lyric: '정혜경', compose: '김진룡', year: 1987 },
  chords: ['Cm', 'Cm', 'Fm', 'G7', 'Cm', 'Fm', 'G7', 'Cm'],
  mel: parseBars([
    'C5:2 C5:2 C5:2 A#4:2 D#5:2 G5:2 G5:4',
    'G#5:2 G5:2 F5:2 G#5:2 G5:8',
    'F5:2 F5:2 G5:4 F5:2 D#5:2 D5:4',
    'C5:4 A#4:2 C5:2 D#5:8',
    'D#5:2 D#5:2 D5:2 C5:2 C5:8',
    'C5:2 D#5:2 D5:2 C5:2 A#4:8',
    'G5:2 G5:2 F5:2 D#5:2 F5:4 G5:4',
    'C5:8 A#4:2 C5:6',
  ]),
  accent: [0, 4],
};

P.twist = {
  id: 'twist', title: '사랑의 트위스트', sub: '설운도 · 1997 · 작곡 설운도', mood: '트위스트', bpm: 132, beats: 4, bars: 8,
  key: 'G major', cost: 0, fameReq: 0, groove: 'bus', real: true,
  credit: { singer: '설운도', lyric: '이수진', compose: '설운도', year: 1997 },
  chords: ['G', 'G', 'C', 'D7', 'G', 'C', 'G', 'D7'],
  mel: parseBars([
    'E5:2 G5:2 G5:2 G5:2 A5:2 G5:2 E5:4',
    'D5:2 E5:2 G5:4 E5:8',
    'A5:2 A5:2 A5:2 A5:2 A5:2 A5:2 G5:4',
    'G5:2 G5:2 G5:2 G5:4 E5:4 D5:2',
    'D5:2 E5:2 G5:2 A5:2 G5:2 E5:2 D5:4',
    'E5:4 G5:2 E5:2 D5:8',
    'A5:2 G5:2 E5:2 G5:2 A5:4 G5:4',
    'E5:4 D5:2 E5:2 G5:8',
  ]),
  accent: [0, 2, 4, 6],
};

P.gohyang = {
  id: 'gohyang', title: '고향역', sub: '나훈아 · 1972 · 작사·작곡 임종수', mood: '그리움', bpm: 112, beats: 4, bars: 8,
  key: 'G major', cost: 0, fameReq: 0, groove: 'cabaret', real: true,
  credit: { singer: '나훈아', lyric: '임종수', compose: '임종수', year: 1972 },
  chords: ['G', 'G', 'C', 'D7', 'G', 'C', 'G', 'D7'],
  mel: parseBars([
    'E5:2 F#5:2 E5:4 E5:2 G5:2 G5:2 F#5:2',
    'E5:6 D5:2 E5:8',
    'D5:2 E5:2 F#5:2 G5:2 F#5:2 E5:2 F#5:4',
    'D5:8 _:8',
    'G5:2 G5:2 G5:2 F#5:2 E5:2 D5:2 E5:4',
    'D5:2 E5:2 G5:2 F#5:2 E5:8',
    'E5:2 F#5:2 G5:4 A5:2 G5:2 F#5:4',
    'E5:4 D5:4 G5:8',
  ]),
  accent: [0, 4],
};

P.andong = {
  id: 'andong', title: '안동역에서', sub: '진성 · 2008 · 작곡 최강산', mood: '애절', bpm: 100, beats: 4, bars: 8,
  key: 'A minor', cost: 0, fameReq: 0, groove: 'cabaret', real: true,
  credit: { singer: '진성', lyric: '김병걸', compose: '최강산', year: 2008 },
  chords: ['Am', 'Am', 'Dm', 'E7', 'Am', 'Dm', 'E7', 'Am'],
  mel: parseBars([
    'E4:2 A4:2 B4:2 C5:4 C5:2 C5:2 B4:2',
    'A4:8 _:8',
    'D5:2 E5:2 F5:2 E5:2 D5:2 B4:2 A4:4',
    'A4:8 _:8',
    'A4:2 A4:2 B4:2 C5:2 B4:2 C5:2 B4:2 A4:2',
    'F5:2 E5:2 _:4 A4:8',
    'C5:2 B4:2 A4:2 B4:2 C5:2 B4:2 A4:4',
    'A4:12 _:4',
  ]),
  accent: [0, 4],
};

P.chanchan = {
  id: 'chanchan', title: '찬찬찬', sub: '편승엽 · 1992 · 작곡 이호섭', mood: '뽕끼', bpm: 126, beats: 4, bars: 8,
  key: 'A minor', cost: 0, fameReq: 0, groove: 'bus', real: true,
  credit: { singer: '편승엽', lyric: '김병걸', compose: '이호섭', year: 1992 },
  chords: ['Am', 'Am', 'Dm', 'E7', 'Am', 'Dm', 'E7', 'Am'],
  mel: parseBars([
    'E5:2 E5:2 E5:2 D5:2 D5:2 D5:2 D5:2 C#5:2',
    'D5:4 C5:2 B4:2 A4:8',
    'A4:2 A4:2 A#4:2 A#4:2 A4:2 G4:2 G4:2 F4:2',
    'F4:2 E4:2 E4:2 A4:2 A4:8',
    'C5:2 B4:2 A4:2 G#4:2 G#4:2 A4:2 C5:4',
    'B4:2 A4:2 G4:2 A4:2 C5:4 B4:4',
    'A4:2 A4:2 G#4:2 A4:2 C5:2 B4:2 A4:4',
    'A4:12 _:4',
  ]),
  accent: [0, 4],
};

/* ── v1.3 신규 국민 뽕짝 명곡 6곡 (20~24마디) ── */

/* 박상철 〈무조건〉 — Em, ♩=143, 4/4. 작사 한솔 · 작곡 박현진 (2005)
   전주 '짜라짜라 짜짜짜' 리프 → '무조건 무조건이야' → 절 → 후렴.
   코드: Em·D·C·B7·Am·G (위잉기타 코드악보와 같은 진행) */
P.mujogeon = {
  id: 'mujogeon', title: '무조건', sub: '박상철 · 2005 · 작곡 박현진', mood: '폭발', bpm: 143, beats: 4, bars: 24,
  key: 'E minor', cost: 0, fameReq: 0, groove: 'bus', real: true,
  credit: { singer: '박상철', lyric: '한솔', compose: '박현진', year: 2005 },
  chords: ['Em', 'Em', 'D', 'B7', 'Em', 'D', 'C', 'B7',
           'Em', 'D', 'C', 'B7', 'Am', 'B7', 'Em', 'Em',
           'Em', 'C', 'D', 'G', 'Em', 'C', 'Am', 'B7'],
  mel: parseBars([
    /* 1-4 전주 리프 (짜라짜라 짜짜짜) */
    'G5:2 G5:2 A5:2 G5:2 A5:2 G5:2 _:4',
    'G5:2 G5:2 A5:2 G5:2 A5:2 G5:2 _:4',
    'G5:2 G5:2 A5:2 G5:2 A5:4 G5:4',
    'B4:2 B4:2 A4:2 B4:2 C5:4 B4:4',
    /* 5-8 무조건 무조건이야 */
    'B4:4 A4:2 B4:2 C5:4 B4:4',
    'A4:12 _:4',
    'E5:2 E5:2 F#5:2 E5:2 D5:2 E5:2 F#5:4',
    'E5:12 _:4',
    /* 9-16 절 — 내가 필요할 때 나를 불러줘 / 언제든지 달려갈게 */
    'E5:2 E5:2 F#5:2 G5:2 A5:2 G5:2 F#5:4',
    'E5:8 _:8',
    'D5:2 D5:2 C5:2 B4:2 A4:2 B4:2 C5:4',
    'B4:12 _:4',
    'G5:2 G5:2 A5:2 G5:2 A5:2 G5:2 B5:4',
    'A5:12 _:4',
    'E5:4 F#5:2 G5:2 A5:4 G5:4',
    'F#5:12 _:4',
    /* 17-24 후렴 — 당신을 향한 나의 사랑은 무조건 무조건이야 */
    'E5:2 F#5:2 G5:2 A5:2 B5:2 A5:2 G5:4',
    'F#5:8 _:8',
    'B5:2 B5:2 A5:2 G5:2 A5:4 B5:4',
    'B5:12 _:4',
    'E5:2 F#5:2 G5:2 A5:2 B5:2 A5:2 G5:4',
    'F#5:8 _:8',
    'A5:2 B5:2 A5:2 G5:2 F#5:2 G5:2 A5:4',
    'B5:12 _:4',
  ]),
  accent: [4, 6, 8, 12, 16, 18, 20, 22],
};

/* 장윤정 〈어머나〉 — Bbm 원키, ♩=113, 4/4. 작사·작곡 윤명선 (2004)
   코드: Bbm·Ebm·F7·Db·Ab */
P.eomeona = {
  id: 'eomeona', title: '어머나', sub: '장윤정 · 2004 · 작곡 윤명선', mood: '들썩', bpm: 113, beats: 4, bars: 22,
  key: 'Bb minor', cost: 0, fameReq: 0, groove: 'bus', real: true,
  credit: { singer: '장윤정', lyric: '윤명선', compose: '윤명선', year: 2004 },
  chords: ['Bbm', 'Ebm', 'F7', 'Bbm', 'Bbm', 'Ebm', 'F7', 'Bbm',
           'Db', 'Ab', 'Bbm', 'F7', 'Bbm', 'Ebm', 'Db', 'F7',
           'Bbm', 'Ebm', 'F7', 'Bbm', 'Db', 'F7'],
  mel: parseBars([
    /* 어머나 어머나 이러지 마세요 */
    'F4:2 F4:2 F4:2 F4:2 Gb4:2 F4:2 Eb4:4',
    'F4:2 Gb4:2 F4:2 Eb4:2 Db4:2 C4:2 Db4:4',
    /* 여자 마음은 갈대랍니다 */
    'Ab4:2 Ab4:2 Gb4:2 F4:2 Eb4:2 F4:2 Gb4:4',
    'F4:12 _:4',
    /* 안 돼요 왜 이래요 */
    'F4:4 Gb4:2 Ab4:2 Gb4:4 F4:4',
    'Eb4:8 _:8',
    /* 묻지 말아요 더 이상 내게 */
    'Db4:2 Eb4:2 F4:2 Gb4:2 F4:2 Eb4:2 Db4:4',
    'C4:12 _:4',
    /* 원하시면 안 돼요 */
    'Ab4:4 Ab4:2 Gb4:2 F4:4 Eb4:4',
    'F4:8 _:8',
    /* 오늘 처음 만난 당신이지만 내 사랑인걸요 */
    'Bb4:2 Ab4:2 Gb4:2 F4:2 Gb4:2 Ab4:2 Bb4:4',
    'Ab4:8 _:8',
    'F4:2 Gb4:2 Ab4:2 Bb4:2 Ab4:4 Gb4:4',
    'F4:12 _:4',
    /* 헤어지면 남이 되어 모른 척 하겠지만 */
    'Db5:2 C5:2 Bb4:2 Ab4:2 Bb4:2 C5:2 Db5:4',
    'C5:8 _:8',
    'Ab4:2 Bb4:2 C5:2 Db5:2 C5:4 Bb4:4',
    'Ab4:12 _:4',
    /* 좋아해요 사랑해요 거짓말처럼 당신을 사랑해요 */
    'F4:2 Gb4:2 Ab4:2 Bb4:2 C5:2 Bb4:2 Ab4:4',
    'F4:8 _:8',
    'Bb4:2 C5:2 Db5:2 C5:2 Bb4:2 Ab4:2 Gb4:4',
    'F4:12 _:4',
  ]),
  accent: [2, 6, 10, 14, 18],
};

/* 오승근 〈내 나이가 어때서〉 — Bb 원키, ♩=134, 4/4. 작사 박무부 · 작곡 정기수 (1996)
   코드: Bb·Gm·Eb·F */
P.nai = {
  id: 'nai', title: '내 나이가 어때서', sub: '오승근 · 1996 · 작곡 정기수', mood: '들썩', bpm: 134, beats: 4, bars: 20,
  key: 'Bb major', cost: 0, fameReq: 0, groove: 'cabaret', real: true,
  credit: { singer: '오승근', lyric: '박무부', compose: '정기수', year: 1996 },
  chords: ['Bb', 'Gm', 'Eb', 'F', 'Bb', 'Gm', 'Eb', 'F',
           'Eb', 'F', 'Bb', 'Gm', 'Eb', 'F', 'Bb', 'Bb',
           'Eb', 'F', 'Bb', 'F'],
  mel: parseBars([
    /* 야~ 야~ 야~ 내 나이가 어때서 */
    'F4:2 F4:2 F4:2 G4:2 A4:4 Bb4:2 A4:2',
    'G4:8 _:8',
    /* 사랑에 나이가 있나요 */
    'D5:2 C5:2 Bb4:2 A4:2 G4:2 A4:2 Bb4:4',
    'F4:12 _:4',
    /* 마음은 하나요 느낌도 하나요 */
    'Bb4:2 Bb4:2 C5:2 D5:2 C5:2 Bb4:2 A4:4',
    'G4:8 _:8',
    'A4:2 Bb4:2 C5:2 Bb4:2 A4:2 G4:2 F4:4',
    'F4:12 _:4',
    /* 그대만이 정말 내 사랑인데 눈물이 나네요 */
    'D5:4 C5:4 Bb4:2 C5:2 D5:4',
    'F5:4 Eb5:2 D5:2 C5:8',
    'D5:2 C5:2 Bb4:2 A4:2 Bb4:2 C5:2 D5:4',
    'Bb4:12 _:4',
    /* 내 나이가 어때서 사랑하기 딱 좋은 나인데 */
    'F5:2 Eb5:2 D5:2 C5:2 D5:2 Eb5:2 F5:4',
    'D5:8 _:8',
    'Eb5:2 D5:2 C5:2 Bb4:2 A4:2 Bb4:2 C5:4',
    'Bb4:8 _:8',
    /* 어느 날 우연히 거울 속에 비춰진 내 모습을 바라보면서 */
    'Bb4:4 C5:2 D5:2 Eb5:4 D5:4',
    'C5:4 Bb4:2 A4:2 G4:8',
    'A4:2 Bb4:2 C5:2 Bb4:2 A4:2 G4:2 F4:4',
    'Bb4:12 _:4',
  ]),
  accent: [0, 4, 8, 12, 16],
};

/* 나훈아 〈고장난 벽시계〉 — Ab 원키, ♩=104, 4/4. 작사 윤중민 · 작곡 박성훈 (2005)
   코드: Ab·Db·Bbm·Eb7 */
P.byeok = {
  id: 'byeok', title: '고장난 벽시계', sub: '나훈아 · 2005 · 작곡 박성훈', mood: '애절', bpm: 104, beats: 4, bars: 24,
  key: 'Ab major', cost: 0, fameReq: 0, groove: 'cabaret', real: true,
  credit: { singer: '나훈아', lyric: '윤중민', compose: '박성훈', year: 2005 },
  chords: ['Ab', 'Db', 'Ab', 'Eb7', 'Ab', 'Db', 'Bbm', 'Eb7',
           'Ab', 'Db', 'Bbm', 'Eb7', 'Ab', 'Db', 'Ab', 'Eb7',
           'Db', 'Ab', 'Eb7', 'Ab', 'Db', 'Ab', 'Eb7', 'Ab'],
  mel: parseBars([
    /* 세월아 너는 어찌 돌아도 보지 않느뇨 */
    'C5:4 Eb5:4 C5:2 Bb4:2 Ab4:4',
    'Bb4:4 C5:4 Bb4:8',
    'Ab4:4 C5:4 Eb5:2 F5:2 Eb5:4',
    'C5:12 _:4',
    /* 나를 속인 사람보다 니가 더욱 야속하더라 */
    'Eb5:2 F5:2 Eb5:2 C5:2 Bb4:2 C5:2 Eb5:4',
    'C5:8 _:8',
    'Bb4:4 C5:4 Db5:2 C5:2 Bb4:4',
    'Ab4:12 _:4',
    /* 한 두번 사랑 땜에 울고났더니 저만큼 가버린 세월 */
    'Ab4:2 Bb4:2 C5:2 Eb5:2 F5:2 Eb5:2 C5:4',
    'Eb5:8 _:8',
    'F5:4 Eb5:4 C5:2 Bb4:2 Ab4:4',
    'Bb4:12 _:4',
    'C5:2 Eb5:2 F5:2 Eb5:2 C5:2 Bb4:2 C5:4',
    'Ab4:8 _:8',
    'Bb4:2 C5:2 Bb4:2 Ab4:2 G4:2 Ab4:2 Bb4:4',
    'Ab4:12 _:4',
    /* 고장난 벽시계는 멈추었는데 저 세월은 고장도 없네 */
    'C5:4 Eb5:4 F5:4 Eb5:4',
    'C5:4 Bb4:2 Ab4:2 Ab4:8',
    'Bb4:4 C5:4 Eb5:4 C5:4',
    'Ab4:12 _:4',
    'Eb5:2 F5:2 Eb5:2 C5:2 Bb4:2 C5:2 Eb5:4',
    'C5:8 _:8',
    'Bb4:4 C5:4 Db5:4 C5:4',
    'Ab4:12 _:4',
  ]),
  accent: [0, 4, 8, 12, 16, 20],
};

/* 김연자 〈아모르 파티〉 — F#m 원키, ♩=134, 4/4. 작사 이건우·신철 · 작곡 윤일상 (2013)
   코드: F#m·C#7·Bm·E·D (EDM 뽕짝) */
P.amor = {
  id: 'amor', title: '아모르 파티', sub: '김연자 · 2013 · 작곡 윤일상', mood: '폭발', bpm: 134, beats: 4, bars: 24,
  key: 'F# minor', cost: 0, fameReq: 0, groove: 'edm', real: true,
  credit: { singer: '김연자', lyric: '이건우·신철', compose: '윤일상', year: 2013 },
  chords: ['F#m', 'C#7', 'F#m', 'C#7', 'Bm', 'E', 'F#m', 'F#m',
           'Bm', 'E', 'C#7', 'F#m', 'D', 'E', 'C#7', 'F#m',
           'D', 'E', 'C#7', 'F#m', 'Bm', 'E', 'C#7', 'F#m'],
  mel: parseBars([
    /* 산다는 게 다 그런거지 누구나 빈손으로 와 */
    'F#4:2 F#4:2 A4:2 F#4:2 C#5:4 B4:4',
    'A4:8 _:8',
    'F#4:2 F#4:2 A4:2 B4:2 C#5:2 B4:2 A4:4',
    'B4:12 _:4',
    /* 소설 같은 한 편의 얘기들을 세상에 뿌리며 살지 */
    'D5:4 C#5:4 B4:4 A4:4',
    'B4:4 A4:4 F#4:8',
    'A4:2 B4:2 C#5:2 B4:2 A4:2 B4:2 C#5:4',
    'F#4:12 _:4',
    /* 자신에게 실망하지마 모든 걸 잘할 순 없어 */
    'A4:2 B4:2 C#5:2 E5:2 C#5:2 B4:2 A4:4',
    'B4:8 _:8',
    'C#5:2 B4:2 A4:2 B4:2 C#5:2 E5:2 F#5:4',
    'E5:12 _:4',
    /* 오늘보다 더 나은 내일이면 돼 인생은 지금이야 */
    'D5:2 E5:2 F#5:2 E5:2 D5:2 C#5:2 B4:4',
    'A4:8 _:8',
    'B4:2 C#5:2 D5:2 E5:2 D5:4 C#5:4',
    'C#5:12 _:4',
    /* 아모르 파티 아모르 파티 */
    'F#5:2 F#5:2 E5:2 D5:2 C#5:2 D5:2 E5:4',
    'C#5:8 _:8',
    'D5:2 C#5:2 B4:2 C#5:2 D5:2 E5:2 F#5:4',
    'C#5:12 _:4',
    /* 인생은 지금이야 아모르 파티 */
    'B4:2 C#5:2 D5:2 C#5:2 B4:2 A4:2 B4:4',
    'A4:8 _:8',
    'F#4:2 A4:2 B4:2 C#5:2 D5:2 C#5:2 B4:4',
    'F#4:12 _:4',
  ]),
  accent: [0, 4, 8, 12, 16, 20],
};

/* 박현빈 〈샤방샤방〉 — F#m 원키, ♩=132, 4/4. 작사 김지환·임영 · 작곡 김지환 (2008)
   코드: F#m·D·E·C#7 */
P.sabang = {
  id: 'sabang', title: '샤방샤방', sub: '박현빈 · 2008 · 작곡 김지환', mood: '들썩', bpm: 132, beats: 4, bars: 20,
  key: 'F# minor', cost: 0, fameReq: 0, groove: 'bus', real: true,
  credit: { singer: '박현빈', lyric: '김지환·임영', compose: '김지환', year: 2008 },
  chords: ['F#m', 'D', 'E', 'C#7', 'F#m', 'D', 'E', 'C#7',
           'Bm', 'E', 'F#m', 'C#7', 'Bm', 'E', 'C#7', 'F#m',
           'D', 'E', 'C#7', 'F#m'],
  mel: parseBars([
    /* 아주 그냥 죽여줘요 */
    'C#5:2 C#5:2 C#5:2 B4:2 A4:4 F#4:4',
    'A4:8 _:8',
    /* 누구나 사랑하는 매력적인 내가 */
    'F#4:2 A4:2 B4:2 C#5:2 B4:2 A4:2 F#4:4',
    'B4:12 _:4',
    /* 한 여자를 찍었지 아름다운 그녀 모습 */
    'C#5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:4',
    'A4:8 _:8',
    'B4:2 C#5:2 D5:2 E5:2 D5:2 C#5:2 B4:4',
    'C#5:12 _:4',
    /* 얼굴도 샤방샤방 몸매도 샤방샤방 */
    'C#5:2 A4:2 C#5:2 A4:2 F#5:4 E5:4',
    'C#5:8 _:8',
    'D5:2 B4:2 D5:2 B4:2 F#5:4 E5:4',
    'C#5:12 _:4',
    /* 모든 것이 샤방샤방 얼굴은 브이라인 */
    'E5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:4',
    'C#5:8 _:8',
    'A4:2 B4:2 C#5:2 D5:2 C#5:2 B4:2 A4:4',
    'F#4:12 _:4',
    /* 몸매는 에스라인 아주 그냥 죽여줘요 */
    'D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 D5:4',
    'C#5:8 _:8',
    'B4:2 A4:2 B4:2 C#5:2 A4:4 F#4:4',
    'F#4:12 _:4',
  ]),
  accent: [0, 2, 4, 6],
};

P.arirang = {
  id: 'arirang', title: '아리랑 뽕짝', sub: '본조 아리랑 · 뽕짝 편곡', mood: '신명', bpm: 116, beats: 4, bars: 8,
  key: 'G major', cost: 0, fameReq: 0, groove: 'market', korean: true,
  chords: ['G', 'G', 'C', 'D7', 'G', 'C', 'G', 'D7'],
  mel: parseBars([
    'F#4:2 A4:2 B4:4 A4:2 B4:2 D5:4',
    'B4:2 A4:2 F#4:4 E4:8',
    'D4:2 E4:2 F#4:4 A4:4 F#4:4',
    'E4:8 D4:8',
    'F#4:2 A4:2 B4:4 D5:2 B4:2 A4:4',
    'B4:4 A4:2 F#4:2 E4:8',
    'D4:2 E4:2 F#4:4 A4:4 B4:4',
    'A4:8 F#4:4 E4:2 D4:2',
  ]),
  accent: [0, 4],
};

P.doraji = {
  id: 'doraji', title: '도라지 디스코', sub: '도라지타령 · 디스코 뽕짝', mood: '들썩', bpm: 122, beats: 4, bars: 8,
  key: 'F major', cost: 180, fameReq: 0, groove: 'bus', korean: true,
  chords: ['F', 'Bb', 'F', 'C7', 'F', 'Bb', 'F', 'C7'],
  mel: parseBars([
    'C5:2 C5:2 A4:6 C5:2 D5:4',
    'C5:4 A4:4 G4:4 F4:4',
    'A4:2 A4:2 C5:6 D5:2 C5:4',
    'A4:4 G4:4 F4:8',
    'C5:2 C5:2 A4:6 C5:2 D5:4',
    'F5:4 D5:4 C5:4 A4:4',
    'C5:4 D5:2 C5:2 A4:4 G4:4',
    'A4:6 G4:2 F4:8',
  ]),
  accent: [0, 4],
};

P.miryang = {
  id: 'miryang', title: '밀양 아리랑 메들리', sub: '밀양 아리랑 · 메들리', mood: '구슬픔', bpm: 112, beats: 4, bars: 8,
  key: 'Bb major', cost: 260, fameReq: 20, groove: 'market', korean: true,
  chords: ['Bb', 'Eb', 'Bb', 'F7', 'Bb', 'Eb', 'Bb', 'F7'],
  mel: parseBars([
    'D5:4 F5:4 G5:4 Bb5:4',
    'G5:4 F5:4 D5:4 C5:4',
    'Bb4:4 C5:2 D5:2 F5:4 D5:4',
    'C5:6 Bb4:2 A4:8',
    'D5:4 F5:4 G5:4 Bb5:4',
    'G5:4 F5:4 D5:4 C5:4',
    'Bb4:4 C5:4 D5:4 F5:4',
    'D5:6 C5:2 Bb4:8',
  ]),
  accent: [0, 6],
};

P.baetnorae = {
  id: 'baetnorae', title: '뱃노래 쿵짝', sub: '경기 뱃노래 · 쿵짝 리듬', mood: '너울', bpm: 108, beats: 4, bars: 8,
  key: 'D major', cost: 320, fameReq: 40, groove: 'cabaret', korean: true,
  chords: ['D', 'D', 'G', 'A7', 'D', 'G', 'D', 'A7'],
  mel: parseBars([
    'A4:4 B4:4 D5:4 B4:4',
    'A4:4 F#4:4 E4:8',
    'G4:4 A4:4 B4:4 D5:4',
    'E5:4 D5:4 B4:8',
    'A4:4 B4:4 D5:4 E5:4',
    'D5:4 B4:4 A4:4 F#4:4',
    'E4:4 F#4:4 A4:4 B4:4',
    'A4:6 F#4:2 E4:8',
  ]),
  accent: [0, 3, 6],
};

P.ongheya = {
  id: 'ongheya', title: '옹헤야 신명', sub: '옹헤야 · 신명 난 타악', mood: '신명', bpm: 128, beats: 4, bars: 8,
  key: 'A major', cost: 380, fameReq: 60, groove: 'festival', korean: true,
  chords: ['A', 'A', 'D', 'E7', 'A', 'D', 'A', 'E7'],
  mel: parseBars([
    'E5:2 E5:2 C#5:4 E5:4 F#5:4',
    'E5:4 C#5:4 B4:4 A4:4',
    'C#5:2 C#5:2 E5:4 F#5:4 E5:4',
    'C#5:4 B4:4 A4:8',
    'E5:2 E5:2 C#5:4 E5:4 F#5:4',
    'A5:4 F#5:4 E5:4 C#5:4',
    'E5:4 F#5:2 E5:2 C#5:4 B4:4',
    'C#5:6 B4:2 A4:8',
  ]),
  accent: [0, 4, 6],
};

P.bus = {
  id: 'bus', title: '고속도로 관광버스', sub: '관광버스 메들리 · 오리지널', mood: '달림', bpm: 134, beats: 4, bars: 8,
  key: 'C major', cost: 440, fameReq: 80, groove: 'bus',
  chords: ['C', 'Am', 'F', 'G7', 'C', 'Am', 'F', 'G7'],
  mel: parseBars([
    'G4:2 G4:2 E4:2 G4:2 C5:4 D5:4',
    'E5:4 D5:4 C5:4 A4:4',
    'A4:2 A4:2 F4:2 A4:2 C5:4 D5:4',
    'D5:6 B4:2 G4:8',
    'G4:2 G4:2 E4:2 G4:2 C5:4 D5:4',
    'E5:4 G5:4 E5:4 C5:4',
    'D5:2 C5:2 A4:2 C5:2 D5:4 E5:4',
    'D5:6 B4:2 C5:8',
  ]),
  accent: [0, 4],
};

P.neon = {
  id: 'neon', title: '네온사인 밤무대', sub: '밤무대 트로트 · 오리지널', mood: '애절', bpm: 110, beats: 4, bars: 8,
  key: 'A minor', cost: 520, fameReq: 110, groove: 'cabaret',
  chords: ['Am', 'Dm', 'E7', 'Am', 'Am', 'Dm', 'E7', 'Am'],
  mel: parseBars([
    'A4:4 C5:4 E5:6 D5:2',
    'C5:4 A4:4 D5:6 C5:2',
    'B4:4 G#4:4 E4:8',
    'A4:4 B4:2 C5:2 E5:8',
    'A4:4 C5:4 E5:6 G5:2',
    'F5:4 E5:4 D5:4 C5:4',
    'D5:4 C5:4 B4:8',
    'A4:10 _:6',
  ]),
  accent: [0, 3, 6],
};

P.moonmarket = {
  id: 'moonmarket', title: '달빛 야시장', sub: '세미 트로트 · 오리지널', mood: '은은', bpm: 104, beats: 4, bars: 8,
  key: 'F major', cost: 600, fameReq: 140, groove: 'cabaret', korean: true,
  chords: ['F', 'Dm', 'Bb', 'C7', 'F', 'Dm', 'Bb', 'C7'],
  mel: parseBars([
    'F4:4 A4:4 C5:4 D5:4',
    'C5:4 A4:4 F4:8',
    'Bb4:4 D5:4 F5:4 D5:4',
    'C5:6 A4:2 G4:8',
    'F4:4 A4:4 C5:4 D5:4',
    'F5:4 E5:4 D5:4 C5:4',
    'D5:4 C5:4 A4:4 G4:4',
    'F4:10 _:6',
  ]),
  accent: [0, 2, 5],
};

P.goldcoach = {
  id: 'goldcoach', title: '황금 마차 블루스', sub: '트로트 블루스 · 오리지널', mood: '쓸쓸', bpm: 96, beats: 4, bars: 8,
  key: 'G blues', cost: 680, fameReq: 170, groove: 'cabaret',
  chords: ['G7', 'C7', 'G7', 'D7', 'C7', 'G7', 'D7', 'G7'],
  mel: parseBars([
    'D4:4 F4:4 G4:6 Bb4:2',
    'A4:4 G4:4 F4:4 D4:4',
    'G4:6 A4:2 Bb4:4 G4:4',
    'F4:4 D4:4 C4:8',
    'E4:4 G4:4 Bb4:4 A4:4',
    'G4:6 F4:2 D4:8',
    'D4:4 E4:4 F4:4 A4:4',
    'G4:10 _:6',
  ]),
  accent: [0, 4],
};

P.edmfinale = {
  id: 'edmfinale', title: 'EDM 뽕짝 피날레', sub: 'EDM 트로트 · 피날레', mood: '폭발', bpm: 140, beats: 4, bars: 8,
  key: 'E minor', cost: 760, fameReq: 200, groove: 'edm',
  chords: ['Em', 'C', 'D', 'B7', 'Em', 'C', 'D', 'B7'],
  mel: parseBars([
    'E5:2 E5:2 G5:2 E5:2 B4:4 D5:4',
    'C5:4 E5:4 G5:4 E5:4',
    'D5:2 D5:2 F#5:2 D5:2 A4:4 C5:4',
    'B4:4 D#5:4 F#5:8',
    'E5:2 E5:2 G5:2 E5:2 B5:4 G5:4',
    'A5:4 G5:4 E5:4 C5:4',
    'D5:4 F#5:4 A5:4 F#5:4',
    'B5:10 _:6',
  ]),
  accent: [0, 4, 6],
};

P.taepyeong = {
  id: 'taepyeong', title: '태평소 행진곡', sub: '정선아리랑 · 국악 행진', mood: '웅장', bpm: 124, beats: 4, bars: 8,
  key: 'D major', cost: 840, fameReq: 240, groove: 'festival', korean: true,
  chords: ['D', 'G', 'D', 'A7', 'D', 'G', 'D', 'A7'],
  mel: parseBars([
    'A4:4 B4:4 D5:4 E5:4',
    'D5:4 B4:4 A4:8',
    'F#4:4 A4:4 B4:4 D5:4',
    'E5:6 D5:2 B4:8',
    'A4:4 B4:4 D5:4 E5:4',
    'F#5:4 E5:4 D5:4 B4:4',
    'A4:4 B4:4 D5:4 E5:4',
    'D5:10 _:6',
  ]),
  accent: [0, 2, 4, 6],
};

P.jjinttae = {
  id: 'jjinttae', title: '진또배기 뽕짝', sub: '정통 트로트 리듬 · 오리지널', mood: '뽕끼', bpm: 118, beats: 4, bars: 8,
  key: 'C major', cost: 900, fameReq: 280, groove: 'bus',
  chords: ['C', 'F', 'C', 'G7', 'C', 'F', 'C', 'G7'],
  mel: parseBars([
    'C5:3 C5:3 A4:6 D5:4',
    'F5:4 D5:2 C5:2 A4:8',
    'G4:2 A4:2 C5:6 D5:2 D5:4',
    'D5:6 C5:2 B4:8',
    'C5:3 C5:3 A4:4 F5:6',
    'E5:4 D5:2 C5:2 A4:8',
    'C5:4 D5:2 E5:2 G5:8',
    'G5:6 E5:2 C5:8',
  ]),
  accent: [0, 4],
};

export const PIECES = [P.mujogeon, P.eomeona, P.nai, P.byeok, P.amor, P.sabang,
  P.namhaeng, P.twist, P.gohyang, P.andong, P.chanchan,
  P.arirang, P.doraji, P.miryang, P.baetnorae, P.ongheya, P.bus,
  P.neon, P.moonmarket, P.goldcoach, P.edmfinale, P.taepyeong, P.jjinttae];
/* v1.3 — 시작부터 열려 있는 국민 뽕짝 명곡 11곡 */
export const FREE_PIECES = ['mujogeon', 'eomeona', 'nai', 'byeok', 'amor', 'sabang',
  'namhaeng', 'twist', 'gohyang', 'andong', 'chanchan'];
export const PIECE_BY_ID = Object.fromEntries(PIECES.map(p => [p.id, p]));

/* ───────────── 곡마다 실제로 연주되는 편성 ─────────────
   곡을 고르면 그 곡의 기본 편성이 자동으로 켜진다(미해금 악기는 빠진다). */
export const PIECE_CAST = {
  mujogeon: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'saxophone', 'trumpet', 'tamb', 'perc'],
  eomeona: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'saxophone', 'tamb', 'perc'],
  nai: ['organ', 'accordion', 'bass', 'edrums', 'saxophone', 'strings', 'trumpet', 'tamb'],
  byeok: ['organ', 'accordion', 'bass', 'edrums', 'haegeum', 'strings', 'saxophone', 'piano'],
  amor: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'strings', 'piano', 'perc', 'shout'],
  sabang: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'saxophone', 'trumpet', 'tamb', 'perc'],
  namhaeng: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'saxophone', 'tamb', 'perc'],
  twist: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'saxophone', 'trumpet', 'tamb'],
  gohyang: ['organ', 'accordion', 'bass', 'edrums', 'saxophone', 'strings', 'harmonica', 'tamb'],
  andong: ['organ', 'accordion', 'bass', 'edrums', 'saxophone', 'strings', 'haegeum', 'piano'],
  chanchan: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'saxophone', 'trumpet', 'tamb', 'perc'],
  arirang: ['organ', 'accordion', 'bass', 'edrums', 'kkwang', 'janggu', 'saxophone', 'tamb'],
  doraji: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'perc', 'kkwang', 'tamb'],
  miryang: ['organ', 'accordion', 'bass', 'edrums', 'haegeum', 'janggu', 'buk', 'strings'],
  baetnorae: ['organ', 'accordion', 'bass', 'edrums', 'taepyeongso', 'janggu', 'buk', 'tamb'],
  ongheya: ['organ', 'accordion', 'bass', 'edrums', 'kkwang', 'janggu', 'buk', 'shout', 'tamb'],
  bus: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'saxophone', 'tamb', 'perc'],
  neon: ['organ', 'accordion', 'bass', 'edrums', 'saxophone', 'strings', 'piano', 'tamb'],
  moonmarket: ['organ', 'accordion', 'bass', 'edrums', 'clarinet', 'haegeum', 'harmonica', 'piano'],
  goldcoach: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'trombone', 'harmonica', 'piano'],
  edmfinale: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'trumpet', 'strings', 'piano', 'shout', 'perc'],
  taepyeong: ['organ', 'accordion', 'bass', 'edrums', 'taepyeongso', 'kkwang', 'janggu', 'buk', 'trumpet', 'trombone'],
  jjinttae: ['organ', 'accordion', 'bass', 'edrums', 'eguitar', 'saxophone', 'trumpet', 'tamb', 'perc'],
};

/* ───────────── 곡마다 반드시 있어야 하는 악기 ─────────────
   비어 있는 곡은 시작 악기(전자오르간·아코디언·베이스·전자드럼)만으로 연주된다. */
export const PIECE_NEED = {
  mujogeon: [],
  eomeona: [],
  nai: [],
  byeok: [],
  amor: [],
  sabang: [],
  namhaeng: [],
  twist: [],
  gohyang: [],
  andong: [],
  chanchan: [],
  arirang: [],
  doraji: ['accordion'],
  miryang: ['haegeum'],
  baetnorae: ['taepyeongso'],
  ongheya: ['kkwang', 'janggu'],
  bus: ['eguitar', 'edrums'],
  neon: ['saxophone'],
  moonmarket: ['clarinet'],
  goldcoach: ['trombone'],
  edmfinale: ['eguitar', 'edrums', 'trumpet'],
  taepyeong: ['taepyeongso', 'buk'],
  jjinttae: ['saxophone'],
};
PIECES.forEach(p => { p.cast = PIECE_CAST[p.id] || []; p.need = PIECE_NEED[p.id] || []; });

/* ───────────── 공연장(무대) 5단계 ─────────────
   look.style 별로 scene.js 가 무대를 다르게 짓는다.
   한 번 해금한 무대는 hallMax 로 기억해 두고 언제든 옮겨 간다. */
export const HALLS = [
  { level: 0, name: '읍내 장터 천막무대', sub: 'Market Tent Stage', cap: 150, mult: 1.0, cost: 0, fameReq: 0,
    look: { style: 'tent', wall: 0x3a2a18, gold: 0xd9a04e, bulb: 0xffc46a, neon: 0xff8a3c, seats: 4, bg: 0x120c14 } },
  { level: 1, name: '관광버스 네온무대', sub: 'Tour Bus Neon Stage', cap: 500, mult: 1.25, cost: 1600, fameReq: 60,
    look: { style: 'bus', wall: 0x1a1230, gold: 0xf0c766, bulb: 0xff6ad5, neon: 0x62f0ff, seats: 6, bg: 0x0a0718 } },
  { level: 2, name: '밤무대 디너쇼 카바레', sub: 'Midnight Cabaret', cap: 1200, mult: 1.6, cost: 4200, fameReq: 170,
    look: { style: 'cabaret', wall: 0x3a0c20, gold: 0xe6c063, bulb: 0xffd08a, neon: 0xff4fa8, seats: 8, bg: 0x12060e } },
  { level: 3, name: '전국노래자랑 특설무대', sub: 'National Song Festival', cap: 3000, mult: 2.1, cost: 9500, fameReq: 320,
    look: { style: 'festival', wall: 0x2a1a3c, gold: 0xffd873, bulb: 0xfff0c0, neon: 0xff9a3c, seats: 10, bg: 0x0b0a1c } },
  { level: 4, name: '돔 트로트 콘서트홀', sub: 'Dome Trot Arena', cap: 9000, mult: 2.7, cost: 21000, fameReq: 460,
    look: { style: 'dome', wall: 0x141826, gold: 0xcfd8ea, bulb: 0xd8e6ff, neon: 0x8a6bff, seats: 12, bg: 0x05060c } },
];

/* ───────────── 역할 표기 ───────────── */
export const ROLE_LABEL = {
  lead: '뽕짝 리드', squeeze: '쿵짝 화음', gsolo: '뽕끼 솔로', bass: '쿵짝 베이스', drums: '쿵짝 드럼',
  pad: '화성 패드', sax: '색소폰 솔로', fanfare: '팡파르', lowbrass: '금관 받침', woodfill: '멜로디 장식',
  strings: '스트링스', tamb: '셰이크', perc: '라틴 퍼커션', kkwang: '쇠가락', janggu: '장단', buk: '북장단',
  taepso: '국악 숌', haegeum: '해금 선율', harmonica: '하모니카 화음', shout: '추임새',
};
