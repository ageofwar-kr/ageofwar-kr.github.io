/* ============================================================
   J.A.R.V.I.S. — 실시간 조회 (v1.2)
   · 날씨: 브라우저에서 Open-Meteo 직접 호출(CORS 허용, 중계 서버 불필요)
   · 검색 의도 분석: '구글 열어줘' · '구글에서 ○○ 찾아줘' · 실시간 정보 필요 여부
   · 구글 검색 URL 생성
   검색 결과 자체는 중계 서버(Kimchi.gs)의 실시간 검색 경로가 가져온다.
   ============================================================ */

/* ---------------- 주요 도시 좌표 (기상청 격자 대신 위경도) ---------------- */
const CITIES = {
  '서울': [37.5665, 126.9780], '부산': [35.1796, 129.0756], '대구': [35.8714, 128.6014],
  '인천': [37.4563, 126.7052], '광주': [35.1595, 126.8526], '대전': [36.3504, 127.3845],
  '울산': [35.5384, 129.3114], '세종': [36.4800, 127.2890], '수원': [37.2636, 127.0286],
  '성남': [37.4200, 127.1265], '고양': [37.6584, 126.8320], '용인': [37.2411, 127.1776],
  '부천': [37.5034, 126.7660], '안산': [37.3219, 126.8309], '화성': [37.1995, 126.8312],
  '평택': [36.9921, 127.1129], '의정부': [37.7381, 127.0337], '파주': [37.7599, 126.7800],
  '이천': [37.2720, 127.4350], '춘천': [37.8813, 127.7300], '원주': [37.3422, 127.9202],
  '강릉': [37.7519, 128.8761], '속초': [38.2070, 128.5918], '양양': [38.0754, 128.6190],
  '태백': [37.1640, 128.9856], '청주': [36.6424, 127.4890], '충주': [36.9910, 127.9259],
  '천안': [36.8151, 127.1139], '아산': [36.7898, 127.0018], '전주': [35.8242, 127.1480],
  '군산': [35.9676, 126.7363], '익산': [35.9483, 126.9576], '목포': [34.8118, 126.3922],
  '여수': [34.7604, 127.6622], '순천': [34.9506, 127.4872], '광양': [34.9407, 127.6959],
  '포항': [36.0190, 129.3435], '경주': [35.8562, 129.2247], '구미': [36.1195, 128.3446],
  '안동': [36.5684, 128.7294], '김천': [36.1398, 128.1136], '창원': [35.2281, 128.6811],
  '김해': [35.2285, 128.8893], '진주': [35.1800, 128.1076], '통영': [34.8544, 128.4330],
  '거제': [34.8806, 128.6211], '제주': [33.4996, 126.5312], '서귀포': [33.2541, 126.5600],
  'Seoul': [37.5665, 126.9780], 'Busan': [35.1796, 129.0756], 'Jeju': [33.4996, 126.5312],
};
const DEFAULT_CITY = '서울';

/* WMO 날씨 코드 → 한국어/영어 */
const WMO = {
  0: ['맑음', 'clear skies'], 1: ['대체로 맑음', 'mostly clear skies'], 2: ['구름 조금', 'partly cloudy skies'],
  3: ['흐림', 'overcast skies'], 45: ['안개', 'fog'], 48: ['서리 안개', 'freezing fog'],
  51: ['약한 이슬비', 'light drizzle'], 53: ['이슬비', 'drizzle'], 55: ['강한 이슬비', 'heavy drizzle'],
  56: ['어는 이슬비', 'freezing drizzle'], 57: ['어는 이슬비', 'freezing drizzle'],
  61: ['약한 비', 'light rain'], 63: ['비', 'rain'], 65: ['강한 비', 'heavy rain'],
  66: ['어는 비', 'freezing rain'], 67: ['어는 비', 'freezing rain'],
  71: ['약한 눈', 'light snow'], 73: ['눈', 'snow'], 75: ['많은 눈', 'heavy snow'], 77: ['눈 알갱이', 'snow grains'],
  80: ['약한 소나기', 'light showers'], 81: ['소나기', 'showers'], 82: ['강한 소나기', 'heavy showers'],
  85: ['소나기 눈', 'snow showers'], 86: ['많은 소나기 눈', 'heavy snow showers'],
  95: ['천둥번개', 'thunderstorms'], 96: ['천둥번개·우박', 'thunderstorms with hail'], 99: ['천둥번개·우박', 'thunderstorms with hail'],
};

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/* 받침 유무로 조사 선택 */
function josa(word, withBat, withoutBat) {
  const ch = String(word || '').slice(-1);
  const code = ch.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return withBat;
  return (code - 0xac00) % 28 > 0 ? withBat : withoutBat;
}

/* ---------------- 의도 분석 ---------------- */
const WEATHER_RE = /(날씨|기온|온도|예보|강수|우산|미세먼지|비\s*(와|오|올)|눈\s*(와|오|올)|더워|더우|추워|추우|쌀쌀|무덥|습해|일교차)/;
const OPEN_VERB_RE = /(열어|띄워|켜\s*줘|켜줘|오픈|실행해)/;
const GOOGLE_RE = /(구글|google|검색창)/i;

export function findPlace(text) {
  const t = norm(text);
  let best = null;
  for (const k of Object.keys(CITIES)) {
    if (t.includes(k) && (!best || k.length > best.length)) best = k;
  }
  return best;
}

/* 날씨 질문이면 { place, lat, lon } 또는 null */
export function parseWeather(text) {
  const t = norm(text);
  if (!t || !WEATHER_RE.test(t)) return null;
  /* '날씨'라는 단어가 없어도 '서울 더워?' 같은 건 날씨로 본다 */
  const place = findPlace(t) || DEFAULT_CITY;
  const [lat, lon] = CITIES[place];
  return { place, lat, lon, assumed: !findPlace(t) };
}

/* '구글에서 ○○ 찾아줘' → { query, open } 또는 null */
export function parseGoogle(text) {
  const t = norm(text);
  if (!t || !GOOGLE_RE.test(t)) return null;
  let q = t
    .replace(/^.*?(구글|google)\s*(에서|에|으로|로|검색창|검색)?\s*/i, '')
    .replace(/^(검색창|검색)\s*(에서|에|으로|로)?\s*/i, '')
    .trim();
  q = stripTail(q);
  if (/^[\s"'「」『』]*$/.test(q)) q = '';
  const open = OPEN_VERB_RE.test(t) || (/검색창/.test(t) && !q);
  return { query: q, open };
}

/* '검색창 열어줘'처럼 구글이라는 말 없이 창만 요청하는 경우 — '삼성전자 검색창 열어줘'도 잡는다 */
export function parseSearchBox(text) {
  const t = norm(text);
  if (!/검색창/.test(t)) return null;
  if (!OPEN_VERB_RE.test(t)) return null;
  const head = t.split('검색창')[0] || '';
  const tail = t.split('검색창').slice(1).join('검색창') || '';
  const q = cleanQuery(head) || cleanQuery(tail);
  return { query: q, open: true };
}

/* 따옴표·요청 동사를 걷어내 검색어만 남긴다 */
export function cleanQuery(s) {
  let q = stripTail(norm(s));
  q = q.replace(/^(좀|한번|다시)\s+/, '');
  return q.replace(/^[\s"'「」『』]*|[\s"'「」『』?!]*$/g, '').trim();
}

function stripTail(s) {
  let q = String(s || '');
  const tail = /(좀|한번|다시|빨리)?\s*(검색해\s*줘|검색해|검색|찾아\s*줘|찾아봐|찾아|열어\s*줘|열어|띄워\s*줘|띄워|켜\s*줘|켜줘|보여\s*줘|보여줘|알려\s*줘|알려줘|해\s*줘|해줘|줘)\s*$/;
  for (let i = 0; i < 4 && tail.test(q); i++) q = q.replace(tail, '');
  return q.replace(/^[,.\s"'「」『』]+|[,.\s"'「」『』?!]+$/g, '').trim();
}

/* 실시간 검색이 필요한 질문인가 (일반 상식 대화는 false) */
export function wantsSearch(text) {
  const t = norm(text);
  if (!t || t.length < 2) return false;
  if (/^(안녕|하이|반가|고마|감사|자기소개|너\s*누구|뭐\s*할\s*수)/.test(t)) return false;
  if (/검색|찾아|알아봐|알아보|조회/.test(t)) return true;
  if (/(뉴스|속보|실시간|최신|트렌드|주가|주식|환율|비트코인|코인|시세|개봉|박스오피스|순위|출시|발표|업데이트|인터넷에|구글)/.test(t)) return true;
  if (/(언제|몇\s*월|몇\s*일).*(개봉|출시|발매|발표|경기|선거|방영)/.test(t)) return true;
  return false;
}

export function googleUrl(q) {
  const s = String(q || '').trim();
  return s ? 'https://www.google.com/search?q=' + encodeURIComponent(s) + '&hl=ko&gl=KR'
           : 'https://www.google.com/';
}

/* ---------------- 날씨 조회 (Open-Meteo, CORS 허용) ---------------- */
const wcache = new Map();
const W_TTL = 10 * 60 * 1000;

export async function fetchWeather(lat, lon) {
  const key = lat.toFixed(2) + ',' + lon.toFixed(2);
  const hit = wcache.get(key);
  if (hit && Date.now() - hit.at < W_TTL) return hit.data;
  const url = 'https://api.open-meteo.com/v1/forecast'
    + '?latitude=' + lat + '&longitude=' + lon
    + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,precipitation,wind_speed_10m'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    + '&timezone=Asia%2FSeoul&forecast_days=2';
  const ctrl = new AbortController();
  const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, 7000);
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) return null;
    const j = await r.json();
    wcache.set(key, { at: Date.now(), data: j });
    return j;
  } catch (e) {
    clearTimeout(timer);
    return null;
  }
}

/* 날씨 데이터 → 자비스 문장 (한국어 + 영화 원작 모드용 영어) */
export function weatherSentence(place, d, who) {
  if (!d || !d.current) return null;
  const c = d.current;
  const day = d.daily || {};
  const t = Math.round(c.temperature_2m);
  const feels = Math.round(c.apparent_temperature);
  const code = Number(c.weather_code);
  const koDesc = (WMO[code] || ['알 수 없는 날씨', 'unsettled skies'])[0];
  const enDesc = (WMO[code] || ['알 수 없는 날씨', 'unsettled skies'])[1];
  const max = day.temperature_2m_max ? Math.round(day.temperature_2m_max[0]) : null;
  const min = day.temperature_2m_min ? Math.round(day.temperature_2m_min[0]) : null;
  const pop = day.precipitation_probability_max ? day.precipitation_probability_max[0] : null;
  const wind = Math.round(c.wind_speed_10m || 0);
  const name = who || 'Sir';

  let advice = '';
  let adviceEn = '';
  if (pop != null && pop >= 60) { advice = ' 우산을 챙기시는 편이 좋겠습니다.'; adviceEn = ' I would take an umbrella.'; }
  else if (feels <= 0) { advice = ' 바람이 차니 방한에 신경 쓰십시오.'; adviceEn = ' Do dress warmly.'; }
  else if (t >= 28) { advice = ' 더위 대비가 필요합니다.'; adviceEn = ' Do mind the heat.'; }

  const j1 = josa(place, '은', '는');
  const ko = `${place}${j1} 지금 ${t}도, ${koDesc}입니다. 체감 ${feels}도, 바람 시속 ${wind}킬로미터, 습도 ${Math.round(c.relative_humidity_2m ?? 0)}퍼센트입니다.`
    + (max != null ? ` 오늘 최고 ${max}도·최저 ${min}도, 강수 확률 ${pop == null ? '확인 불가' : pop + '퍼센트'}입니다.` : '')
    + advice;
  const en = `${place} sits at ${t} degrees with ${enDesc}, ${name}. Feels like ${feels}, wind ${wind} kilometres, humidity ${Math.round(c.relative_humidity_2m ?? 0)} percent.`
    + (max != null ? ` Today's high ${max}, low ${min}, ${pop == null ? 'precipitation unknown' : pop + ' percent chance of precipitation'}.` : '')
    + adviceEn;
  return { ko: ko.trim(), en: en.trim(), t, feels, code, pop, max, min };
}
