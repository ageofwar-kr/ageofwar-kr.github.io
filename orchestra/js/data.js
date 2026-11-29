/* ===== 그랜드 오케스트라 — data.js =====
   파트(악기) 정의 · 레퍼토리 · 콘서트홀 등급 · 음악 데이터 */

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
  dim: [0, 3, 6], sus4: [0, 5, 7], add9: [0, 4, 7, 14],
};
export function chordTones(sym) {
  const m = /^([A-G][#b]?)(maj7|m7|dim|sus4|add9|m|7|)$/.exec(sym.trim());
  if (!m) return { root: 'C', intervals: [0, 4, 7] };
  return { root: m[1], intervals: CHORDS[m[2]] || CHORDS[''] };
}

/* ───────────── 파트(악기) ───────────── */
export const PARTS = [
  // 정통 클래식
  { id: 'violin', name: '바이올린', en: 'Violin', family: 'strings', emoji: '🎻', color: '#e2b25c', brand: 'first-violin', role: 'melody', row: 0, deg: -14, max: 6, cost: 0, start: 4,
    desc: '오케스트라의 심장. 가슴을 울리는 선율을 이끕니다.' },
  { id: 'cello', name: '첼로', en: 'Cello', family: 'strings', emoji: '🎻', color: '#c98a4b', brand: 'cello', role: 'bass', row: 0, deg: 16, max: 6, cost: 0, start: 3,
    desc: '낮고 깊은 노래. 무대의 바닥을 단단히 받칩니다.' },
  { id: 'flute', name: '플루트', en: 'Flute', family: 'woodwind', emoji: '🪈', color: '#9fd0e6', brand: 'flute', role: 'melody', row: 1, deg: -32, max: 5, cost: 0, start: 2,
    desc: '바람처럼 맑은 고음이 홀의 천장까지 닿습니다.' },
  { id: 'timpani', name: '팀파니', en: 'Timpani', family: 'percussion', emoji: '🥁', color: '#b98a55', brand: 'timpani', role: 'rhythm', row: 2, deg: 41, max: 4, cost: 0, start: 1,
    desc: '심장 박동. 클라이맥스에서 홀 전체를 뒤흔듭니다.' },
  { id: 'oboe', name: '오보에', en: 'Oboe', family: 'woodwind', emoji: '🎶', color: '#e0a95a', brand: 'oboe', role: 'harmony', row: 1, deg: -10, max: 4, cost: 130,
    desc: '코를 찌르는 듯 새콤한 음색. 조율의 기준이 되는 악기.' },
  { id: 'clarinet', name: '클라리넷', en: 'Clarinet', family: 'woodwind', emoji: '🎵', color: '#8fb8d8', brand: 'clarinet', role: 'harmony', row: 1, deg: 9, max: 5, cost: 160,
    desc: '부드러운 나무 소리로 화음을 감싸줍니다.' },
  { id: 'trumpet', name: '트럼펫', en: 'Trumpet', family: 'brass', emoji: '🎺', color: '#f0c766', brand: 'trumpet', role: 'fanfare', row: 2, deg: 22, max: 5, cost: 240,
    desc: '황금빛 팡파르. 개선과 환희를 알립니다.' },
  { id: 'horn', name: '프렌치 호른', en: 'Horn', family: 'brass', emoji: '📯', color: '#d8a45e', brand: 'horn', role: 'harmony', row: 1, deg: 30, max: 4, cost: 280,
    desc: '숲과 노을의 소리. 화음의 두께를 결정합니다.' },
  { id: 'harp', name: '하프', en: 'Harp', family: 'strings', emoji: '🪕', color: '#e8cf8a', brand: 'harp', role: 'arp', row: 1, deg: -50, max: 3, cost: 340,
    desc: '무대를 반짝이는 아르페지오로 물들입니다.' },
  { id: 'piano', name: '그랜드 피아노', en: 'Grand Piano', family: 'keys', emoji: '🎹', color: '#e8e2d4', brand: 'piano', role: 'chordal', row: 2, deg: 0, max: 2, cost: 430,
    desc: '88개의 건반으로 화음의 뼈대를 세웁니다.' },
  { id: 'contrabass', name: '콘트라베이스', en: 'Contrabass', family: 'strings', emoji: '🎸', color: '#a8763f', brand: 'bass', role: 'subbass', row: 1, deg: 49, max: 4, cost: 500,
    desc: '들리지 않을 듯 깔리지만, 없으면 무대가 휑합니다.' },
  // 병맛 스페셜
  { id: 'chicken', name: '고무 닭 소프라노', en: 'Rubber Chicken Soprano', family: 'special', emoji: '🐔', color: '#f2d06b', brand: 'chicken', role: 'squeak', row: 0, deg: 38, max: 4, cost: 150, goofy: true,
    desc: '삑— 꼬끼오. 진지한 연미복 차림으로 선율 사이를 비집고 듭니다.' },
  { id: 'potlid', name: '양은냄비 뚜껑 심벌즈', en: 'Pot-Lid Cymbals', family: 'special', emoji: '🥘', color: '#cfd6dd', brand: 'potlid', role: 'clang', row: 2, deg: 56, max: 3, cost: 190, goofy: true,
    desc: '챙—! 주방에서 온 금속 타악기. 여운이 은근히 길다.' },
  { id: 'triangle', name: '혼신의 트라이앵글', en: 'Triangle of Devotion', family: 'special', emoji: '🔺', color: '#f4e2a1', brand: 'triangle', role: 'ting', row: 2, deg: -36, max: 2, cost: 230, goofy: true,
    desc: '한 곡에 세 번, 전력을 다해 딩. 그 세 번이 묘하게 인상적입니다.' },
  { id: 'recorder', name: '삑사리 리코더 장인', en: 'Crack-Note Recorder Master', family: 'special', emoji: '🪈', color: '#e6c08a', brand: 'recorder', role: 'cracks', row: 0, deg: -38, max: 3, cost: 300, goofy: true,
    desc: '가끔 음이 미끄러지지만, 그 미끄러짐이 곡의 매력이 됩니다.' },
  { id: 'fanchoir', name: '선풍기 아아아 콰이어', en: 'Electric Fan Choir', family: 'special', emoji: '🌀', color: '#b9cfe8', brand: 'fanchoir', role: 'choir', row: 2, deg: -18, max: 5, cost: 450, goofy: true,
    desc: '선풍기 바람에 목소리가 떨립니다. 아아아— 합창의 새로운 경지.' },
];

export const PART_BY_ID = Object.fromEntries(PARTS.map(p => [p.id, p]));

/* ───────────── 레퍼토리 ─────────────
   mel = [스텝(16분음표), 음이름, 길이(스텝)] — 4/4 한 마디 = 16스텝, 3/4 한 마디 = 12스텝
   모든 곡은 실제 원곡 악보의 음정·박자를 그대로 옮긴 것이다. */
const P = {
  /* 베토벤 교향곡 5번 다단조 1악장 — "솔솔솔 미b / 파파파 레" */
  fate: {
    id: 'fate', title: '운명 교향곡', sub: '베토벤 교향곡 5번 · 1악장', mood: '비장', bpm: 108, beats: 4, bars: 8,
    key: 'C minor', cost: 0, fameReq: 0,
    chords: ['Cm', 'Cm', 'Cm', 'Cm', 'Cm', 'Cm', 'Cm', 'Cm'],
    mel: [[2, 'G4', 2], [4, 'G4', 2], [6, 'G4', 2], [8, 'Eb4', 8],
      [18, 'F4', 2], [20, 'F4', 2], [22, 'F4', 2], [24, 'D4', 8],
      [34, 'G4', 2], [36, 'G4', 2], [38, 'G4', 2], [40, 'Eb4', 8],
      [50, 'F4', 2], [52, 'F4', 2], [54, 'F4', 2], [56, 'D4', 8],
      [66, 'G4', 2], [68, 'G4', 2], [70, 'G4', 2], [72, 'Eb4', 8],
      [82, 'F4', 2], [84, 'F4', 2], [86, 'F4', 2], [88, 'D4', 8],
      [98, 'G4', 2], [100, 'G4', 2], [102, 'G4', 2], [104, 'Eb4', 8],
      [114, 'F4', 2], [116, 'F4', 2], [118, 'F4', 2], [120, 'D4', 8]],
    accent: [0, 2, 4, 6],
  },
  /* 베토벤 교향곡 9번 4악장 — 환희의 주제 (라장조) */
  ode: {
    id: 'ode', title: '환희의 노래', sub: '베토벤 교향곡 9번 · 4악장', mood: '환희', bpm: 116, beats: 4, bars: 8,
    key: 'D major', cost: 260, fameReq: 0,
    chords: ['D', 'D', 'A', 'A', 'D', 'G', 'D', 'A'],
    mel: [[0, 'F#4', 4], [4, 'F#4', 4], [8, 'G4', 4], [12, 'A4', 4],
      [16, 'A4', 4], [20, 'G4', 4], [24, 'F#4', 4], [28, 'E4', 4],
      [32, 'D4', 4], [36, 'D4', 4], [40, 'E4', 4], [44, 'F#4', 4],
      [48, 'F#4', 6], [54, 'E4', 2], [56, 'E4', 8],
      [64, 'F#4', 4], [68, 'F#4', 4], [72, 'G4', 4], [76, 'A4', 4],
      [80, 'A4', 4], [84, 'G4', 4], [88, 'F#4', 4], [92, 'E4', 4],
      [96, 'D4', 4], [100, 'D4', 4], [104, 'E4', 4], [108, 'F#4', 4],
      [112, 'E4', 6], [118, 'D4', 2], [120, 'D4', 8]],
    accent: [0, 3, 4, 7],
  },
  /* 비발디 사계 중 봄 1악장 알레그로 (마장조) — "미 솔# 솔# 솔# 파# 미 시~" */
  spring: {
    id: 'spring', title: '사계 · 봄', sub: '비발디 사계 · 1악장 알레그로', mood: '싱그러움', bpm: 112, beats: 4, bars: 8,
    key: 'E major', cost: 460, fameReq: 25,
    chords: ['E', 'E', 'E', 'E', 'E', 'E', 'B7', 'E'],
    mel: [[0, 'G#5', 2], [2, 'G#5', 2], [4, 'G#5', 2], [6, 'F#5', 1], [7, 'E5', 1], [8, 'B5', 6], [14, 'B5', 1], [15, 'A5', 1],
      [16, 'G#5', 2], [18, 'G#5', 2], [20, 'G#5', 2], [22, 'F#5', 1], [23, 'E5', 1], [24, 'B5', 6], [30, 'B5', 1], [31, 'A5', 1],
      [32, 'G#5', 2], [34, 'A5', 1], [35, 'B5', 1], [36, 'A5', 2], [38, 'G#5', 2], [40, 'F#5', 2], [42, 'D#5', 2], [44, 'B4', 2], [46, 'E5', 2],
      [48, 'G#5', 2], [50, 'G#5', 2], [52, 'G#5', 2], [54, 'F#5', 1], [55, 'E5', 1], [56, 'B5', 6], [62, 'B5', 1], [63, 'A5', 1],
      [64, 'G#5', 2], [66, 'G#5', 2], [68, 'G#5', 2], [70, 'F#5', 1], [71, 'E5', 1], [72, 'B5', 6], [78, 'B5', 1], [79, 'A5', 1],
      [80, 'G#5', 2], [82, 'A5', 1], [83, 'B5', 1], [84, 'A5', 2], [86, 'G#5', 2], [88, 'F#5', 2], [90, 'D#5', 2], [92, 'B4', 2], [94, 'E5', 2],
      [96, 'B5', 2], [98, 'A5', 1], [99, 'G#5', 1], [100, 'A5', 2], [102, 'B5', 2], [104, 'C#6', 2], [106, 'B5', 4], [110, 'E5', 2],
      [112, 'B5', 2], [114, 'A5', 1], [115, 'G#5', 1], [116, 'A5', 2], [118, 'B5', 2], [120, 'C#6', 2], [122, 'B5', 6]],
    accent: [0, 2, 4, 6],
  },
  /* 모차르트 세레나데 13번 사장조 K.525 1악장 — "솔 레 솔 레 솔 레 솔 시 레" */
  mozart: {
    id: 'mozart', title: '아이네 클라이네 나흐트무지크', sub: '모차르트 세레나데 K.525 · 1악장', mood: '경쾌', bpm: 132, beats: 4, bars: 8,
    key: 'G major', cost: 720, fameReq: 60,
    chords: ['G', 'G', 'D7', 'D7', 'G', 'G', 'D7', 'D7'],
    mel: [[0, 'G5', 4], [6, 'D5', 2], [8, 'G5', 4], [14, 'D5', 2],
      [16, 'G5', 2], [18, 'D5', 2], [20, 'G5', 2], [22, 'B5', 2], [24, 'D6', 4],
      [32, 'C6', 4], [38, 'A5', 2], [40, 'C6', 4], [46, 'A5', 2],
      [48, 'C6', 2], [50, 'A5', 2], [52, 'F#5', 2], [54, 'A5', 2], [56, 'D5', 4],
      [64, 'G5', 4], [70, 'D5', 2], [72, 'G5', 4], [78, 'D5', 2],
      [80, 'G5', 2], [82, 'D5', 2], [84, 'G5', 2], [86, 'B5', 2], [88, 'D6', 4],
      [96, 'C6', 4], [102, 'A5', 2], [104, 'C6', 4], [110, 'A5', 2],
      [112, 'C6', 2], [114, 'A5', 2], [116, 'F#5', 2], [118, 'A5', 2], [120, 'D5', 4]],
    accent: [0, 2, 4, 6],
  },
  /* 비제 오페라 카르멘 전주곡 — 투우사의 행진 (가장조) */
  carmen: {
    id: 'carmen', title: '카르멘 서곡', sub: '비제 오페라 「카르멘」 전주곡', mood: '열정', bpm: 116, beats: 4, bars: 8,
    key: 'A major', cost: 1000, fameReq: 120,
    chords: ['A', 'A', 'A', 'E7', 'D', 'D', 'E7', 'A'],
    mel: [[0, 'A5', 2], [2, 'A5', 2], [4, 'A5', 2], [6, 'A5', 2], [8, 'E5', 2], [10, 'D5', 2], [12, 'E5', 2], [14, 'A5', 2],
      [16, 'A5', 2], [18, 'A5', 2], [20, 'A5', 2], [22, 'B5', 2], [24, 'C#6', 2], [26, 'B5', 4], [30, 'A5', 2],
      [32, 'A5', 2], [34, 'A5', 2], [36, 'A5', 2], [38, 'B5', 2], [40, 'A5', 2], [42, 'G#5', 2], [44, 'A5', 2], [46, 'B5', 2],
      [48, 'B5', 10], [58, 'A#5', 2], [60, 'D6', 2], [62, 'D6', 2],
      [64, 'D6', 2], [66, 'D6', 2], [68, 'D6', 2], [70, 'D6', 2], [72, 'A5', 2], [74, 'G5', 2], [76, 'A5', 2], [78, 'D6', 2],
      [80, 'D6', 2], [82, 'D6', 2], [84, 'D6', 2], [86, 'E6', 2], [88, 'F#6', 2], [90, 'E6', 2], [92, 'D6', 2], [94, 'C#6', 2],
      [96, 'B5', 2], [98, 'A5', 2], [100, 'G#5', 10], [110, 'A5', 2], [112, 'A5', 2], [114, 'B5', 2],
      [116, 'C#6', 2], [118, 'B5', 2], [120, 'A5', 6], [126, 'A5', 2]],
    accent: [0, 2, 4, 6],
  },
  /* 파헬벨 캐논 (라장조) — 실제 화성 진행 D A Bm F#m G D G A 위의 선율 */
  canon: {
    id: 'canon', title: '캐논', sub: '파헬벨 · 세 대의 바이올린과 통주저음을 위한 캐논', mood: '서정', bpm: 68, beats: 4, bars: 8,
    key: 'D major', cost: 1300, fameReq: 180,
    chords: ['D', 'A', 'Bm', 'F#m', 'G', 'D', 'G', 'A'],
    mel: [[0, 'F#5', 8], [8, 'E5', 8],
      [16, 'D5', 8], [24, 'C#5', 8],
      [32, 'B4', 8], [40, 'A4', 8],
      [48, 'B4', 8], [56, 'C#5', 8],
      [64, 'D5', 4], [68, 'F#5', 4], [72, 'A5', 4], [76, 'G5', 4],
      [80, 'F#5', 4], [84, 'D5', 4], [88, 'F#5', 4], [92, 'E5', 4],
      [96, 'D5', 4], [100, 'B4', 4], [104, 'D5', 4], [108, 'C#5', 4],
      [112, 'B4', 4], [116, 'G4', 4], [120, 'A4', 8]],
    accent: [0, 4],
  },
  /* 베토벤 엘리제를 위하여 (가단조) — "미 레# 미 레# 미 시 레 도 라" */
  elise: {
    id: 'elise', title: '엘리제를 위하여', sub: '베토벤 · 피아노 소곡 WoO 59', mood: '애수', bpm: 92, beats: 3, bars: 8,
    key: 'A minor', cost: 1500, fameReq: 210,
    chords: ['Am', 'Am', 'E7', 'Am', 'Am', 'Am', 'E7', 'Am'],
    mel: [[0, 'E5', 2], [2, 'D#5', 2], [4, 'E5', 2], [6, 'D#5', 2], [8, 'E5', 2], [10, 'B4', 2],
      [12, 'D5', 2], [14, 'C5', 2], [16, 'A4', 8],
      [24, 'C4', 2], [26, 'E4', 2], [28, 'A4', 2], [30, 'B4', 6],
      [36, 'E4', 2], [38, 'G#4', 2], [40, 'B4', 2], [42, 'C5', 6],
      [48, 'E4', 2], [50, 'E5', 2], [52, 'D#5', 2], [54, 'E5', 2], [56, 'D#5', 2], [58, 'E5', 2],
      [60, 'B4', 2], [62, 'D5', 2], [64, 'C5', 2], [66, 'A4', 6],
      [72, 'C4', 2], [74, 'E4', 2], [76, 'A4', 2], [78, 'B4', 6],
      [84, 'E4', 2], [86, 'C5', 2], [88, 'B4', 2], [90, 'A4', 6]],
    accent: [0, 2, 4, 6],
  },
  /* 군가 〈전선을 간다〉 — 작사 우용삼 / 작곡 최창권 (1981). 다단조 4/4 */
  jeonseon: {
    id: 'jeonseon', title: '전선을 간다', sub: '군가 · 작사 우용삼 / 작곡 최창권', mood: '비장', bpm: 104, beats: 4, bars: 8,
    key: 'C minor', cost: 1750, fameReq: 260,
    chords: ['Cm', 'Bb', 'Eb', 'G', 'Cm', 'Ab', 'Bb', 'Cm'],
    mel: [[0, 'G4', 6], [6, 'G4', 1], [7, 'F4', 1], [8, 'G4', 4], [12, 'C5', 4],
      [16, 'Bb4', 8],
      [32, 'G4', 6], [38, 'G4', 1], [39, 'F4', 1], [40, 'G4', 4], [44, 'Eb5', 4],
      [48, 'D5', 8], [60, 'C5', 3], [63, 'D5', 1],
      [64, 'Eb5', 12], [76, 'D5', 1], [77, 'D5', 1], [78, 'D5', 2],
      [80, 'C5', 8], [92, 'C5', 4],
      [96, 'Bb4', 6], [102, 'Bb4', 2], [104, 'D5', 4], [108, 'Bb4', 4],
      [112, 'C5', 12]],
    accent: [0, 2, 4, 6],
  },
};
export const PIECES = [P.fate, P.ode, P.spring, P.mozart, P.carmen, P.canon, P.elise, P.jeonseon];
export const PIECE_BY_ID = Object.fromEntries(PIECES.map(p => [p.id, p]));

/* ───────────── 콘서트홀 등급 ───────────── */
export const HALLS = [
  { level: 0, name: '소극장', sub: 'Salle Intime', cap: 120, mult: 1.0, cost: 0, fameReq: 0,
    look: { wall: 0x3a1420, gold: 0xb08a44, seats: 3, chand: 1, trim: 2, bg: 0x0a0d18 } },
  { level: 1, name: '시립 콘서트홀', sub: 'Stadthalle', cap: 480, mult: 1.25, cost: 1600, fameReq: 60,
    look: { wall: 0x4a1424, gold: 0xc0973f, seats: 5, chand: 2, trim: 3, bg: 0x090c16 } },
  { level: 2, name: '그랜드 콘서트홀', sub: 'Grand Hall', cap: 1200, mult: 1.6, cost: 4200, fameReq: 170,
    look: { wall: 0x5a1426, gold: 0xd3a94e, seats: 7, chand: 3, trim: 4, bg: 0x080a14 } },
  { level: 3, name: '왕립 오페라하우스', sub: 'Royal Opera House', cap: 2400, mult: 2.1, cost: 9500, fameReq: 320,
    look: { wall: 0x6a1024, gold: 0xe6c063, seats: 9, chand: 4, trim: 5, bg: 0x070911 } },
];

/* ───────────── 파트별 편곡 역할 정보 ───────────── */
export const ROLE_LABEL = {
  melody: '선율', harmony: '화음', bass: '저음', subbass: '저음', arp: '아르페지오',
  chordal: '화음', rhythm: '리듬', fanfare: '팡파르', squeak: '삑삑 선율', clang: '금속 타격',
  ting: '딩', cracks: '삑사리 선율', choir: '아아아 합창',
};
