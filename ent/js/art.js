/* 드카엔터테인먼트 v1.0 — 아바타(순수 SVG) 생성기
   외부 이미지 없이 아티스트 시드·분류·기분에 따라 표정이 바뀌는 2D 일러스트 아바타를 만든다. */
(function () {
  'use strict';
  let uid = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function hash(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function pick(arr, r) { return arr[Math.min(arr.length - 1, Math.floor(r() * arr.length))]; }

  // 분류별 팔레트 (차분한 다크 톤 + 은은한 포인트)
  const CAT_LOOKS = {
    girl: {
      bgs: [['#4a2545', '#1a1224'], ['#3b2450', '#151226'], ['#4d2135', '#1c1119'], ['#2b3156', '#101322']],
      hairs: ['long', 'bob', 'buns', 'pony'],
      hcs: ['#241d1b', '#3a2a20', '#5b3d2a', '#c7a26b', '#7a2f3c', '#34406b', '#b9b4c9'],
      outfits: ['#e8a0b8', '#c79be8', '#c94b63', '#7fa8d9', '#d9a66b'],
      shirts: ['#fbeef2', '#f5ecff', '#e9eef5', '#fff5e6'],
      skins: ['#f7ddc9', '#f2cfb3', '#eabf9f', '#d9a982', '#c68e6a']
    },
    boy: {
      bgs: [['#1f2a44', '#0d111c'], ['#243245', '#0e131d'], ['#2d2748', '#121120'], ['#1c3340', '#0b1318']],
      hairs: ['comma', 'undercut', 'short', 'comma', 'bob'],
      hcs: ['#17171d', '#241d1b', '#3a2a20', '#5b3d2a', '#2c3550', '#8a6b4a'],
      outfits: ['#2c3f5e', '#3d5a80', '#4a6b65', '#5c4a6e', '#7a5a3a', '#3b4252'],
      shirts: ['#e9eef5', '#f2e3c4', '#d9d4c8', '#f7f1e6'],
      skins: ['#f2cfb3', '#eabf9f', '#d9a982', '#c68e6a', '#f7ddc9']
    },
    actor: {
      bgs: [['#22352f', '#0d1512'], ['#3a2f1f', '#161107'], ['#2a2b3a', '#0f1018'], ['#33243a', '#130e17']],
      hairs: ['bob', 'long', 'comma', 'short'],
      hcs: ['#241d1b', '#17171d', '#3a2a20', '#5b3d2a', '#2c3550'],
      outfits: ['#2f5b4c', '#8a6a45', '#2c2f3a', '#5a3f52', '#3b4252'],
      shirts: ['#f0ead8', '#fff5e6', '#d9d4c8', '#e9eef5'],
      skins: ['#f7ddc9', '#f2cfb3', '#eabf9f', '#d9a982', '#c68e6a']
    },
    comic: {
      bgs: [['#3d2c1c', '#1a120a'], ['#33303f', '#15131c'], ['#3a2a2a', '#171010'], ['#2a3a34', '#0f1512']],
      hairs: ['curly', 'cap', 'short', 'bob'],
      hcs: ['#241d1b', '#17171d', '#3a2a20', '#7a2f3c'],
      outfits: ['#c98a3f', '#d98f5a', '#7a3f5a', '#4a6b65', '#5c6ea8'],
      shirts: ['#f2e3c4', '#fbeedd', '#f3e6ea', '#e9eef5'],
      skins: ['#eabf9f', '#d9a982', '#f2cfb3', '#c68e6a'],
      caps: ['#6e5a44', '#3b4252', '#7a3f4a', '#2f5b4c']
    }
  };

  function lookFor(artist) {
    const cat = CAT_LOOKS[artist.category] || CAT_LOOKS.girl;
    if (artist.look && artist.look.hair) {
      return Object.assign({ accent: '#e8c27a' }, artist.look);
    }
    const r = rng(hash(String(artist.seed || 1) + '|' + (artist.category || '')));
    const bg = pick(cat.bgs, r);
    return {
      hair: pick(cat.hairs, r), hc: pick(cat.hcs, r), skin: pick(cat.skins, r),
      outfit: pick(cat.outfits, r), shirt: pick(cat.shirts, r),
      cap: cat.caps ? pick(cat.caps, r) : '#3b4252',
      bg: [bg[0], bg[1]], accent: '#e8c27a'
    };
  }

  // ── 머리카락 ────────────────────────────────────────────────
  function hairParts(style, hc, look) {
    switch (style) {
      case 'long':
        return {
          back: `<path d="M30 54 C28 28 44 18 60 18 C76 18 92 28 90 54 L93 100 C86 104 79 100 77 92 L77 56 C76 42 69 34 60 34 C51 34 44 42 43 56 L43 92 C41 100 34 104 27 100 Z" fill="${hc}"/>`,
          front: `<path d="M39 50 C39 32 50 25 60 25 C70 25 81 32 81 50 C77 40 70 37 63 37 C55 37 46 40 39 50 Z" fill="${hc}"/>`
        };
      case 'bob':
        return {
          back: `<path d="M32 58 C30 30 46 20 60 20 C74 20 90 30 88 58 C88 72 84 82 78 86 L72 78 C76 70 77 60 75 52 C70 42 65 38 60 38 C55 38 50 42 45 52 C43 60 44 70 48 78 L42 86 C36 82 32 72 32 58 Z" fill="${hc}"/>`,
          front: `<path d="M40 48 C41 32 52 26 60 26 C68 26 79 32 80 48 C76 40 70 37 60 37 C50 37 44 40 40 48 Z" fill="${hc}"/>`
        };
      case 'buns':
        return {
          back: `<circle cx="38" cy="22" r="11" fill="${hc}"/><circle cx="82" cy="22" r="11" fill="${hc}"/><path d="M36 54 C36 32 48 22 60 22 C72 22 84 32 84 54 L82 64 L76 58 C78 48 74 38 60 38 C46 38 42 48 44 58 L38 64 Z" fill="${hc}"/>`,
          front: `<path d="M41 47 C42 33 52 27 60 27 C68 27 78 33 79 47 C74 39 69 37 60 37 C51 37 46 39 41 47 Z" fill="${hc}"/>`
        };
      case 'pony':
        return {
          back: `<path d="M84 40 C100 44 104 66 96 88 C92 98 84 96 85 88 C91 74 90 58 82 52 Z" fill="${hc}"/><path d="M34 56 C32 30 48 20 60 20 C74 20 89 30 87 56 L85 66 L78 58 C80 46 73 36 60 36 C48 36 42 44 42 56 L40 66 Z" fill="${hc}"/>`,
          front: `<path d="M40 50 C41 32 54 25 63 26 C74 27 82 35 81 50 C76 40 69 37 62 37 C54 37 46 41 40 50 Z" fill="${hc}"/>`
        };
      case 'comma':
        return {
          back: `<path d="M37 54 C36 32 50 22 62 23 C76 24 85 34 82 54 L78 48 C80 40 74 36 64 36 C50 36 43 42 41 50 Z" fill="${hc}"/>`,
          front: `<path d="M42 46 C45 31 57 25 68 28 C77 31 81 40 79 50 C75 42 69 39 63 40 C57 34 49 37 42 46 Z" fill="${hc}"/><path d="M56 32 C65 28 73 33 74 43 C70 36 63 34 57 36 Z" fill="${hc}"/>`
        };
      case 'undercut':
        return {
          back: `<path d="M39 49 L39 58 L43 58 L43 51 Z" fill="${look.skin}" opacity=".7"/><path d="M81 49 L81 58 L77 58 L77 51 Z" fill="${look.skin}" opacity=".7"/><path d="M40 48 C43 28 56 21 64 23 C76 25 83 34 81 48 C75 39 66 36 57 38 C51 39 45 43 40 48 Z" fill="${hc}"/>`,
          front: ''
        };
      case 'curly':
        return {
          back: `<circle cx="44" cy="34" r="12" fill="${hc}"/><circle cx="58" cy="27" r="13" fill="${hc}"/><circle cx="73" cy="30" r="12" fill="${hc}"/><circle cx="82" cy="42" r="10" fill="${hc}"/><circle cx="38" cy="46" r="9" fill="${hc}"/><path d="M38 52 C40 36 52 30 60 30 C70 30 82 38 82 52 L78 50 C74 42 68 40 60 40 C52 40 46 42 42 50 Z" fill="${hc}"/>`,
          front: ''
        };
      case 'cap': {
        const cap = look.cap || '#3b4252';
        return {
          back: `<path d="M39 48 L39 57 L43 57 L43 49 Z" fill="${hc}"/><path d="M81 48 L81 57 L77 57 L77 49 Z" fill="${hc}"/><path d="M39 44 C39 27 50 19 61 20 C75 21 83 30 82 44 Z" fill="${cap}"/><path d="M37 43 C52 38 72 38 94 45 C95 49 90 51 84 50 C68 44 52 44 38 47 Z" fill="${cap}"/><circle cx="61" cy="20" r="2.2" fill="${cap}"/>`,
          front: `<path d="M43 46 C47 40 53 38 60 38 C67 38 73 40 78 46 L78 43 C72 37 66 35 60 35 C54 35 47 37 42 43 Z" fill="${hc}"/>`
        };
      }
      case 'short':
      default:
        return {
          back: `<path d="M37 56 C34 32 48 22 60 22 C73 22 86 32 83 56 L79 52 C81 44 76 36 60 36 C46 36 40 44 41 52 Z" fill="${hc}"/>`,
          front: `<path d="M38 52 C37 32 50 23 60 23 C72 23 83 32 82 52 C77 42 71 38 62 38 C52 38 45 42 38 52 Z" fill="${hc}"/>`
        };
    }
  }

  // ── 표정 ────────────────────────────────────────────────────
  function face(mood) {
    const LINE = '#241a18';
    let eyes = '', brows = '', mouth = '', extra = '', blush = '';
    switch (mood) {
      case 'happy':
        eyes = `<path d="M46 58 Q51 52 56 58" stroke="${LINE}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M64 58 Q69 52 74 58" stroke="${LINE}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
        brows = `<path d="M45 46 Q51 42 56 45" stroke="${LINE}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M64 45 Q69 42 75 46" stroke="${LINE}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
        mouth = `<path d="M52 70 Q60 79 68 70 Q60 73 52 70 Z" fill="#5a2323"/>`;
        blush = `<ellipse cx="43" cy="66" rx="5" ry="2.6" fill="#e98b8b" opacity=".45"/><ellipse cx="77" cy="66" rx="5" ry="2.6" fill="#e98b8b" opacity=".45"/>`;
        extra = `<path d="M92 30 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 z" fill="#f0d58a" opacity=".9"/>`;
        break;
      case 'smug':
        eyes = `<path d="M46 55 L56 55" stroke="${LINE}" stroke-width="2.2" stroke-linecap="round"/><path d="M46 56 Q51 61 56 56" stroke="${LINE}" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="51" cy="57.5" r="1.4" fill="${LINE}"/><path d="M64 55 L74 55" stroke="${LINE}" stroke-width="2.2" stroke-linecap="round"/><path d="M64 56 Q69 61 74 56" stroke="${LINE}" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="69" cy="57.5" r="1.4" fill="${LINE}"/>`;
        brows = `<path d="M45 46 Q51 43 56 46" stroke="${LINE}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M64 43 Q69 40 75 44" stroke="${LINE}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
        mouth = `<path d="M53 72 Q60 74 67 68" stroke="${LINE}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
        extra = `<path d="M90 34 l1.4 3.4 3.4 1.4 -3.4 1.4 -1.4 3.4 -1.4 -3.4 -3.4 -1.4 3.4 -1.4 z" fill="#f0d58a" opacity=".75"/>`;
        break;
      case 'angry':
        eyes = `<ellipse cx="51" cy="58" rx="3.2" ry="3.6" fill="${LINE}"/><circle cx="52.1" cy="56.8" r="1" fill="#fff"/><ellipse cx="69" cy="58" rx="3.2" ry="3.6" fill="${LINE}"/><circle cx="70.1" cy="56.8" r="1" fill="#fff"/>`;
        brows = `<path d="M44 45 L56 50" stroke="${LINE}" stroke-width="2.7" stroke-linecap="round"/><path d="M76 45 L64 50" stroke="${LINE}" stroke-width="2.7" stroke-linecap="round"/>`;
        mouth = `<path d="M53 71 Q60 70 67 71 Q64 79 60 79 Q56 79 53 71 Z" fill="#4f1f1f"/>`;
        extra = `<path d="M86 30 q4 2 2 6 M92 30 q-4 2 -2 6 M86 38 q4 -2 2 -6 M92 38 q-4 -2 -2 -6" stroke="#e0665e" stroke-width="1.7" fill="none" stroke-linecap="round"/>`;
        break;
      case 'sad':
        eyes = `<ellipse cx="51" cy="57" rx="3.2" ry="3.8" fill="${LINE}"/><circle cx="52.1" cy="55.8" r="1" fill="#fff"/><ellipse cx="69" cy="57" rx="3.2" ry="3.8" fill="${LINE}"/><circle cx="70.1" cy="55.8" r="1" fill="#fff"/>`;
        brows = `<path d="M45 48 L56 44" stroke="${LINE}" stroke-width="2" stroke-linecap="round"/><path d="M75 48 L64 44" stroke="${LINE}" stroke-width="2" stroke-linecap="round"/>`;
        mouth = `<path d="M54 74 Q57 71 60 74 Q63 71 66 74" stroke="${LINE}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
        extra = `<path d="M48 61 q2 4 0 7.5 q-2 -3.5 0 -7.5 z" fill="#9fd0ff"/><path d="M72 61 q2 4 0 7.5 q-2 -3.5 0 -7.5 z" fill="#9fd0ff"/>`;
        break;
      case 'nervous':
        eyes = `<ellipse cx="51" cy="57" rx="2.6" ry="3" fill="${LINE}"/><circle cx="51.8" cy="56" r="0.9" fill="#fff"/><ellipse cx="69" cy="57" rx="2.6" ry="3" fill="${LINE}"/><circle cx="69.8" cy="56" r="0.9" fill="#fff"/>`;
        brows = `<path d="M45 47 L56 45" stroke="${LINE}" stroke-width="2" stroke-linecap="round"/><path d="M75 47 L64 45" stroke="${LINE}" stroke-width="2" stroke-linecap="round"/>`;
        mouth = `<path d="M53 73 q2 -2 3.5 0 q1.5 2 3.5 0 q2 -2 3.5 0" stroke="${LINE}" stroke-width="2.1" fill="none" stroke-linecap="round"/>`;
        extra = `<path d="M86 40 q3.2 5.5 0 9 q-3.2 -3.5 0 -9 z" fill="#9fd6ff"/>`;
        break;
      case 'shocked':
        eyes = `<circle cx="51" cy="57" r="5.2" fill="#fff" stroke="${LINE}" stroke-width="1.2"/><circle cx="51" cy="57" r="2" fill="${LINE}"/><circle cx="69" cy="57" r="5.2" fill="#fff" stroke="${LINE}" stroke-width="1.2"/><circle cx="69" cy="57" r="2" fill="${LINE}"/>`;
        brows = `<path d="M45 43 Q51 40 56 43" stroke="${LINE}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M64 43 Q69 40 75 43" stroke="${LINE}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
        mouth = `<ellipse cx="60" cy="73" rx="3.6" ry="4.6" fill="#4f1f1f"/>`;
        extra = `<path d="M88 28 l5 -3 M90 34 l6 -1" stroke="#f0d58a" stroke-width="1.8" stroke-linecap="round"/>`;
        break;
      default: // neutral
        eyes = `<ellipse cx="51" cy="57" rx="3.4" ry="4.2" fill="${LINE}"/><circle cx="52.2" cy="55.6" r="1.1" fill="#fff"/><ellipse cx="69" cy="57" rx="3.4" ry="4.2" fill="${LINE}"/><circle cx="70.2" cy="55.6" r="1.1" fill="#fff"/>`;
        brows = `<path d="M45 47 Q51 45 56 47" stroke="${LINE}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M64 47 Q69 45 75 47" stroke="${LINE}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
        mouth = `<path d="M54 72 Q60 75.5 66 72" stroke="${LINE}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    }
    return `
      <path d="M60 62 q1.6 2 0 3.4" stroke="rgba(0,0,0,.28)" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      ${blush}${eyes}${brows}${mouth}${extra}`;
  }

  const CROWN = `<g transform="translate(60,15)">
    <path d="M-12 5 L-14 -5 L-6.5 0 L0 -8 L6.5 0 L14 -5 L12 5 Z" fill="#f1cf6b" stroke="#8a6a1f" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="-14" cy="-5.5" r="1.7" fill="#f1cf6b"/><circle cx="0" cy="-9" r="1.9" fill="#f1cf6b"/><circle cx="14" cy="-5.5" r="1.7" fill="#f1cf6b"/>
  </g>`;

  function avatar(artist, opts) {
    opts = opts || {};
    const look = lookFor(artist);
    const mood = opts.mood || artist.mood || 'neutral';
    const cat = artist.category || 'girl';
    const gid = 'avg' + (++uid);
    const hp = hairParts(look.hair, look.hc, look);
    const hc = look.hc;

    let outfitExtra = '';
    if (cat === 'girl') {
      outfitExtra = `<path d="M53 92 Q60 99 67 92" stroke="#f1cf6b" stroke-width="1.4" fill="none"/><circle cx="60" cy="96.5" r="1.7" fill="#f1cf6b"/>
        <circle cx="83" cy="109" r="1.3" fill="#fff" opacity=".5"/><circle cx="36" cy="111" r="1" fill="#fff" opacity=".4"/>`;
    } else if (cat === 'actor') {
      outfitExtra = `<path d="M60 96 L54 92 L54 100 Z M60 96 L66 92 L66 100 Z" fill="#1b1c22" stroke="rgba(255,255,255,.14)" stroke-width=".6"/><circle cx="60" cy="96" r="1.6" fill="#1b1c22"/>`;
    } else if (cat === 'comic') {
      outfitExtra = `<circle cx="34" cy="106" r="2.4" fill="#fff" opacity=".18"/><circle cx="82" cy="104" r="2.8" fill="#fff" opacity=".18"/><circle cx="90" cy="114" r="2" fill="#fff" opacity=".15"/><circle cx="46" cy="112" r="2" fill="#fff" opacity=".15"/>`;
    } else {
      outfitExtra = `<circle cx="72" cy="104" r="1.8" fill="#d9c08a"/>`;
    }
    const earring = (cat === 'girl' || cat === 'actor') && look.hair !== 'cap'
      ? `<circle cx="37" cy="64" r="1.9" fill="#f1cf6b"/><circle cx="83" cy="64" r="1.9" fill="#f1cf6b"/>` : '';

    const svg = `<svg class="avsvg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(artist.name || '아티스트')} 프로필" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${look.bg[0]}"/><stop offset="1" stop-color="${look.bg[1]}"/>
    </linearGradient>
  </defs>
  <rect width="120" height="120" fill="url(#${gid})"/>
  <circle cx="60" cy="50" r="42" fill="${look.accent || '#e8c27a'}" opacity="0.12"/>
  <circle cx="100" cy="16" r="26" fill="${look.accent || '#e8c27a'}" opacity="0.07"/>
  <rect x="52" y="76" width="16" height="18" rx="6" fill="${look.skin}"/>
  <path d="M54 80 L66 80 L66 88 L54 88 Z" fill="rgba(0,0,0,.12)"/>
  <path d="M12 120 C14 103 32 94 47 90 L73 90 C88 94 106 103 108 120 Z" fill="${look.outfit}"/>
  <path d="M52 90 L60 103 L68 90 Z" fill="${look.shirt}"/>
  <path d="M47 90 L58 104 M73 90 L62 104" stroke="rgba(0,0,0,.28)" stroke-width="1.6" fill="none"/>
  ${outfitExtra}
  ${hp.back}
  <circle cx="37.5" cy="57" r="4.6" fill="${look.skin}"/>
  <circle cx="82.5" cy="57" r="4.6" fill="${look.skin}"/>
  <ellipse cx="60" cy="55" rx="22" ry="25" fill="${look.skin}"/>
  <path d="M74 78 C82 72 85 62 83 50 C80 63 74 72 64 78 Z" fill="rgba(0,0,0,.07)"/>
  ${earring}
  ${hp.front}
  ${face(mood)}
  ${artist.ace ? CROWN : ''}
</svg>`;
    return svg;
  }

  window.ENT_ART = { avatar, lookFor };
})();
