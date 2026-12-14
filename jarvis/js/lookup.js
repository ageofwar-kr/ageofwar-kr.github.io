/* ============================================================
   J.A.R.V.I.S. — 실시간 조회 (v1.3)
   · 날씨: 브라우저에서 Open-Meteo 직접 호출(CORS 허용, 중계 서버 불필요)
   · 검색 의도 분석: '구글 열어줘' · '구글에서 ○○ 찾아줘' · 실시간 정보 필요 여부
   · 구글 검색 URL 생성
   검색 결과 자체는 중계 서버(Kimchi.gs)의 실시간 검색 경로가 가져온다.
   v1.2.2: 날씨 판정을 '구글' 접두사보다 우선한다 — "구글에서 부산날씨 알려줘"가
   검색(위키 인구)으로 새지 않고 Open-Meteo 실측 기상으로 직행하도록 문형을 넓혔다.
   v1.3: 오버드라이브 전용 자동 정밀 검색 — 인사·콘솔 명령·잡담이 아닌 정보 질문은
   검색어를 말하지 않아도 deepSearchable() 이 참이 되어 실시간 조회로 보낸다.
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
/* v1.2.2: 날씨 단서를 세 층으로 나눈다.
   ① 날씨 명사(날씨·기온·예보…) ② 강수 문형(비가 와?, 눈 오나?) ③ 체감 문형(더워?, 추워?)
   ④ 약한 단서(우산·미세먼지)는 도시가 함께 나올 때만 날씨로 본다. */
const WEATHER_NOUN_RE = /(날씨|기온|온도|예보|강수|강수량|적설|습도|풍속|체감|폭염|한파|장마|태풍|일교차|바람)/;
const WEATHER_COND_RE = /(비|눈|소나기|진눈깨비)\s*(가|이|은|는|도|이나|좀)?\s*(와|오|온|올|오나|오냐|옵니까|오는|온다|온대|오려|내려|내리|그치|그칠|올까|올지|왔)/;
const WEATHER_FEEL_RE = /(더워|더우|더위|추워|추우|추위|쌀쌀|무덥|후덥|습해|습하|건조|불쾌지수)/;
const WEATHER_WEAK_RE = /(우산|미세먼지|초미세먼지|황사|대기질|공기질|자외선)/;
/* '우산 파는 곳 찾아줘' 같은 검색·쇼핑 발화를 날씨로 오인하지 않기 위한 단서 */
const SEARCHY_RE = /(파는|팔아|구매|가격|최저가|쇼핑|할인|쿠팡|추천|맛집|식당|카페|예매|예약|티켓)/;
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

/* 날씨 질문이면 { place, lat, lon } 또는 null
   '구글에서 부산날씨 알려줘' · '구글 날씨' · '부산날씨 어때' · '오늘 서울 비와?' · '내일 눈 와?'
   · '서울 우산 필요해?' 를 모두 잡고, 반대로 '우산 파는 곳' 같은 검색 발화는 비켜 간다. */
export function parseWeather(text) {
  const t = norm(text);
  if (!t) return null;
  const found = findPlace(t);
  const noun = WEATHER_NOUN_RE.test(t);
  const cond = WEATHER_COND_RE.test(t);
  const feel = WEATHER_FEEL_RE.test(t);
  const weak = WEATHER_WEAK_RE.test(t);
  if (!noun && !cond && !feel && !(weak && found)) return null;
  /* 검색·쇼핑 발화는 날씨 명사가 함께 있을 때만 날씨로 인정한다 */
  if (!noun && SEARCHY_RE.test(t)) return null;
  const place = found || DEFAULT_CITY;
  const [lat, lon] = CITIES[place];
  return { place, lat, lon, assumed: !found };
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

/* 실시간 검색이 필요한 질문인가 (일반 상식 대화는 false)
   mode === 'overdrive' 이면 아래 규칙에 걸리지 않는 정보·지식 질문도 자동 검색 대상으로 본다. */
export function wantsSearch(text, mode) {
  const t = norm(text);
  if (!t || t.length < 2) return false;
  if (/^(안녕|하이|반가|고마|감사|자기소개|너\s*누구|뭐\s*할\s*수)/.test(t)) return false;
  if (/검색|찾아|알아봐|알아보|조회/.test(t)) return true;
  if (/(뉴스|속보|실시간|최신|트렌드|주가|주식|환율|비트코인|코인|시세|개봉|박스오피스|순위|출시|발표|업데이트|인터넷에|구글)/.test(t)) return true;
  if (/(언제|몇\s*월|몇\s*일).*(개봉|출시|발매|발표|경기|선거|방영)/.test(t)) return true;
  if (mode === 'overdrive') return deepSearchable(t);
  return false;
}

/* ---------------- v1.3 · 오버드라이브 자동 정밀 검색 판정 ----------------
   검색어를 입에 올리지 않은 질문("엔비디아 최근 동향 어때", "아이언맨 베로니카 시스템 알려줘")도
   오버드라이브에서는 실시간 뉴스·백과 조회로 보낸다. 다만 다음은 검색하지 않는다:
     ① 인사·감탄·맞장구   ② 콘솔 자체 기능·명령(짧은 발화)   ③ 가벼운 잡담
   걸러야 할 이유: 인사에까지 검색을 걸면 응답만 느려지고, 위키·뉴스 잡음이 답에 섞인다. */
/* 짧은 맞장구(응·어·그래·음)는 뒤에 띄어쓰기·문장부호가 올 때만 인정한다 —
   "그래픽카드 추천해줘"·"어떻게 생각해"를 인사·잡담으로 잘못 빼지 않도록. */
const DEEP_CHITCHAT_RE = /^(안녕|하이|헬로|반가|고마|감사|수고|잘했|굿|오케이|오키|ㅇㅋ|ㅋㅋ|ㅎㅎ|맞아|아니|그렇|좋아|알겠|알았|잠깐|대박|웃겨|축하|(?:응|어|음|흠|그래)(?=\s|$|[.?!~ㅋㅎ]))/;
const DEEP_CONSOLE_RE = /(시스템\s*진단|진단|자기소개|너\s*누구|누구(야|세요|니)|뭐\s*할\s*수|무엇을\s*할\s*수|도움말|명령어|오버드라이브|스펙트럼|위성|음성\s*대화|음성\s*모드|마이크|설정|브리핑|몇\s*시|시각|날짜|며칠|무슨\s*요일|시간)/;
const DEEP_CHAT_Q_RE = /(심심|놀아|농담|재밌|재미있|기분\s*(어때|좋|나쁘)|노래\s*(불러|틀어|해)|뭐\s*먹|뭐\s*하지|뭐\s*할까|어떡해|칭찬|위로)/;

export function deepSearchable(text) {
  const t = norm(text);
  if (!t) return false;
  if (t.replace(/[^0-9A-Za-z가-힣]/g, '').length < 4) return false;   // 'ㅇㅇ' · '??' 같은 짧은 반응
  /* 우리 콘솔 위성(베로니카·이디스)이 아니라 실제 위성 뉴스·기술 질문은 검색한다 */
  if (/(스타링크|starlink|인공위성|위성\s*인터넷|위성\s*발사|위성\s*사진)/i.test(t)) return true;
  if (DEEP_CHITCHAT_RE.test(t)) return false;                         // 인사·감탄·맞장구
  if (DEEP_CONSOLE_RE.test(t) && t.length <= 14) return false;        // 콘솔 자체 명령("시스템 진단", "몇 시야")
  if (DEEP_CHAT_Q_RE.test(t)) return false;                           // 가벼운 잡담
  return true;
}

/* ---------------- v1.3 · 검색어 압축 ----------------
   실측(2026-12-14): 구글 뉴스 RSS 는 "엔비디아 최근 동향 어때"로는 기사 0건,
   "엔비디아 동향"으로는 2건을 준다. "아이언맨 베로니카 시스템 알려줘"도 0건인데
   "아이언맨 베로니카"는 2건. 즉 회화체 꼬리(어때·알려줘·비교해줘)와 군더더기(좀·혹시·최근)를
   걷어내는 것만으로 실시간 검색이 살는다. 자동 정밀 검색의 명중률을 만드는 핵심 단계다. */
const KW_TAIL_RE = /(알려\s*줘|알려\s*주세요|알려|설명해\s*줘|설명해|설명|정리해\s*줘|정리해|비교해\s*줘|비교해|추천해\s*줘|추천해|찾아\s*줘|찾아봐|찾아|검색해\s*줘|검색해|검색|보여\s*줘|보여줘|말해\s*줘|말해줘|뭐야|뭔지|뭐지|무엇인가요|무엇인지|어때요|어때|어떤가요|어떤지|어떻게\s*돼|알고\s*싶어|궁금해|궁금|해\s*줘|해줘|줄래|인가요|일까요|일까|인지|얼마야|얼마예요|얼마인가요|얼마)\s*[?？!.。~]*$/;
const KW_STOP = /^(좀|제발|혹시|대충|그냥|간단히|자세히|정확히|지금|요즘|최근|오늘|내일|관련|대해|대해서|관한|그|저|나는|내가|너는|자비스|시리|현재|시스템|정보|내용|방법|사실|이야기|정도|경우)$/;
const KW_JOSA_RE = /(이랑|랑|하고|에서|으로|부터|까지|처럼|보다|은|는|이|가|을|를|의|에|와|과|도|만)$/;

export function searchKeywords(text) {
  let q = norm(text);
  for (let i = 0; i < 3 && KW_TAIL_RE.test(q); i++) q = q.replace(KW_TAIL_RE, '').trim();
  q = q.replace(/[?？!.。,]+/g, ' ');
  const out = [];
  for (const raw of q.split(' ')) {
    let t = raw.replace(/^["'「」『』()\[\]]+/g, '').replace(/["'「」『』()\[\]]+$/g, '');
    if (!t || KW_STOP.test(t)) continue;
    if (t.length >= 3) t = t.replace(KW_JOSA_RE, '') || t;   // "삼성전자랑" → "삼성전자" · "원리가" → "원리" (두 글자 단어는 건드리지 않는다)
    if (t) out.push(t);
  }
  return out.join(' ').slice(0, 60).trim();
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
    + '&timezone=Asia%2FSeoul&forecast_days=3';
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

/* 날씨 데이터 → 자비스 문장 (한국어 + 영화 원작 모드용 영어)
   dayIndex 0=오늘(실시간 현재 관측), 1=내일, 2=모레 — 예보는 일별 값을 쓴다. */
export function weatherSentence(place, d, who, dayIndex) {
  if (!d || !d.current) return null;
  const c = d.current;
  const day = d.daily || {};
  const last = Math.max(0, ((day.temperature_2m_max || []).length || 1) - 1);
  const di = Math.min(Math.max(Number(dayIndex) || 0, 0), last);
  const pick = (arr, fb) => (Array.isArray(arr) && arr[di] != null ? arr[di] : fb);
  const t = Math.round(c.temperature_2m);
  const feels = Math.round(c.apparent_temperature);
  const code = Number(pick(day.weather_code, c.weather_code));
  const koDesc = (WMO[code] || ['알 수 없는 날씨', 'unsettled skies'])[0];
  const enDesc = (WMO[code] || ['알 수 없는 날씨', 'unsettled skies'])[1];
  const max = day.temperature_2m_max ? Math.round(pick(day.temperature_2m_max, null)) : null;
  const min = day.temperature_2m_min ? Math.round(pick(day.temperature_2m_min, null)) : null;
  const pop = day.precipitation_probability_max ? pick(day.precipitation_probability_max, null) : null;
  const wind = Math.round(c.wind_speed_10m || 0);
  const name = who || 'Sir';

  /* 예보일(내일·모레)은 현재 기온 대신 그날의 날씨·최고/최저·강수 확률로 말한다 */
  if (di > 0) {
    const label = di === 1 ? '내일' : di === 2 ? '모레' : '그날';
    const labelEn = di === 1 ? 'tomorrow' : di === 2 ? 'the day after tomorrow' : 'that day';
    let advice = '', adviceEn = '';
    if (pop != null && pop >= 60) { advice = ' 우산을 챙기시는 편이 좋겠습니다.'; adviceEn = ' I would take an umbrella.'; }
    else if (min != null && min <= 0) { advice = ' 바람이 차니 방한에 신경 쓰십시오.'; adviceEn = ' Do dress warmly.'; }
    else if (max != null && max >= 28) { advice = ' 더위 대비가 필요합니다.'; adviceEn = ' Do mind the heat.'; }
    const ko = `${place}${josa(place, '은', '는')} ${label} ${koDesc} 예상입니다.`
      + (max != null ? ` 최고 ${max}도·최저 ${min}도, 강수 확률 ${pop == null ? '확인 불가' : pop + '퍼센트'}입니다.` : '')
      + advice;
    const en = `${place} ${labelEn}: ${enDesc}, ${name}.`
      + (max != null ? ` High ${max}, low ${min}, ${pop == null ? 'precipitation unknown' : pop + ' percent chance of precipitation'}.` : '')
      + adviceEn;
    return { ko: ko.trim(), en: en.trim(), t: max, feels: min, code, pop, max, min, day: di };
  }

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
  return { ko: ko.trim(), en: en.trim(), t, feels, code, pop, max, min, day: 0 };
}
