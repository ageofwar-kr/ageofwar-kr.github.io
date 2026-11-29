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

/* ───────────── 레퍼토리 ───────────── */
const P = {
  /* 비장한 교향곡 1악장 — 라단조 */
  fate: {
    id: 'fate', title: '운명의 서곡', sub: '비장한 교향곡 1악장', mood: '장엄', bpm: 96, beats: 4, bars: 8,
    key: 'D minor', cost: 0, fameReq: 0,
    chords: ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Gm', 'A', 'Dm'],
    mel: [[0, 'A4', 2], [2, 'A4', 1], [3, 'A4', 1], [4, 'F4', 2], [6, 'D4', 2],
      [8, 'F4', 4], [12, 'E4', 2], [14, 'D4', 2],
      [16, 'Bb4', 3], [19, 'A4', 1], [20, 'G4', 2], [22, 'F4', 2],
      [24, 'E4', 4], [28, 'A4', 4],
      [32, 'D5', 3], [35, 'C5', 1], [36, 'Bb4', 2], [38, 'A4', 2],
      [40, 'G4', 4], [44, 'F4', 2], [46, 'E4', 2],
      [48, 'F4', 2], [50, 'G4', 2], [52, 'A4', 4],
      [56, 'D5', 4], [60, 'A4', 4]],
    accent: [0, 4, 7],
  },
  /* 환희의 노래 — 라장조 */
  ode: {
    id: 'ode', title: '환희의 노래', sub: '합창 교향곡 피날레풍', mood: '환희', bpm: 116, beats: 4, bars: 8,
    key: 'D major', cost: 260, fameReq: 0,
    chords: ['D', 'D', 'A', 'A', 'D', 'G', 'D', 'A'],
    mel: [[0, 'F#4', 2], [2, 'F#4', 2], [4, 'G4', 2], [6, 'A4', 2],
      [8, 'A4', 2], [10, 'G4', 2], [12, 'F#4', 2], [14, 'E4', 2],
      [16, 'D4', 2], [18, 'D4', 2], [20, 'E4', 2], [22, 'F#4', 2],
      [24, 'F#4', 3], [27, 'E4', 1], [28, 'E4', 4],
      [32, 'F#4', 2], [34, 'F#4', 2], [36, 'G4', 2], [38, 'A4', 2],
      [40, 'A4', 2], [42, 'G4', 2], [44, 'F#4', 2], [46, 'E4', 2],
      [48, 'D4', 2], [50, 'D4', 2], [52, 'E4', 2], [54, 'F#4', 2],
      [56, 'E4', 3], [59, 'D4', 1], [60, 'D4', 4]],
    accent: [0, 4, 7],
  },
  /* 사계 · 봄 — 마장조 3/4 */
  spring: {
    id: 'spring', title: '사계 · 봄', sub: '비발디풍 3박자 왈츠', mood: '싱그러움', bpm: 126, beats: 3, bars: 8,
    key: 'E major', cost: 460, fameReq: 25,
    chords: ['E', 'A', 'B7', 'E', 'E', 'A', 'B7', 'E'],
    mel: [[0, 'E5', 2], [2, 'B4', 1], [3, 'C#5', 2], [5, 'A4', 1],
      [6, 'B4', 1], [7, 'C#5', 1], [8, 'D#5', 2], [10, 'E5', 2],
      [12, 'E5', 1], [13, 'F#5', 1], [14, 'G#5', 2], [16, 'F#5', 2],
      [18, 'F#5', 1], [19, 'E5', 2], [21, 'D#5', 1],
      [22, 'D#5', 1], [23, 'C#5', 1], [24, 'B4', 2], [26, 'E5', 1],
      [27, 'D#5', 1], [28, 'C#5', 1], [29, 'B4', 1], [30, 'A4', 1], [31, 'G#4', 1],
      [32, 'F#4', 1], [33, 'G#4', 1], [34, 'A4', 1], [35, 'B4', 1], [36, 'E5', 2],
      [38, 'B4', 1], [39, 'E5', 1], [40, 'G#5', 2], [42, 'E5', 1]],
    accent: [0, 3, 6],
  },
  /* 개선 행진곡 — 내림나장조 */
  march: {
    id: 'march', title: '개선 행진곡', sub: '대관식 행진곡풍', mood: '개선', bpm: 112, beats: 4, bars: 8,
    key: 'Bb major', cost: 720, fameReq: 70,
    chords: ['Bb', 'Eb', 'Bb', 'F7', 'Bb', 'Eb', 'F7', 'Bb'],
    mel: [[0, 'Bb4', 1], [1, 'D5', 1], [2, 'F5', 2], [4, 'D5', 2], [6, 'Bb4', 2],
      [8, 'C5', 1], [9, 'Eb5', 1], [10, 'G5', 2], [12, 'F5', 4],
      [16, 'Bb5', 2], [18, 'A5', 1], [19, 'G5', 1], [20, 'F5', 2], [22, 'D5', 2],
      [24, 'Eb5', 2], [26, 'D5', 1], [27, 'C5', 1], [28, 'Bb4', 4],
      [32, 'F4', 1], [33, 'Bb4', 1], [34, 'D5', 2], [36, 'F5', 2], [38, 'Bb5', 2],
      [40, 'A5', 1], [41, 'G5', 1], [42, 'F5', 2], [44, 'Eb5', 4],
      [48, 'D5', 2], [50, 'Eb5', 2], [52, 'F5', 4],
      [56, 'Bb4', 4], [60, 'Bb4', 4]],
    accent: [0, 4, 7],
  },
  /* 별의 야상곡 — 다단조 3/4 */
  night: {
    id: 'night', title: '별의 야상곡', sub: '고요한 야상곡', mood: '서정', bpm: 70, beats: 3, bars: 8,
    key: 'C minor', cost: 1150, fameReq: 150,
    chords: ['Cm', 'G', 'Cm', 'Ab', 'Fm', 'G', 'Ab', 'Cm'],
    mel: [[0, 'G4', 2], [2, 'Eb5', 2], [4, 'D5', 4], [8, 'D5', 2],
      [10, 'C5', 2], [12, 'G4', 2], [14, 'Ab4', 4], [18, 'G4', 2],
      [20, 'Bb4', 2], [22, 'C5', 2], [24, 'G4', 2], [26, 'Eb4', 2],
      [28, 'Ab4', 1], [29, 'Bb4', 1], [30, 'C5', 2], [32, 'Eb5', 2],
      [34, 'G5', 4], [38, 'Eb5', 2], [40, 'C5', 2], [42, 'Bb4', 2], [44, 'G4', 4]],
    accent: [0, 3, 6],
  },
};
export const PIECES = [P.fate, P.ode, P.spring, P.march, P.night];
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
