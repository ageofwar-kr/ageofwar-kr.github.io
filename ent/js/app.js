/* 드카엔터테인먼트 v1.0 — 메인 로직 (상태·렌더·이벤트·LLM 연동) */
(function () {
  'use strict';
  const D = window.ENT_DATA;
  const E = window.ENT_ENGINE;
  const A = window.ENT_ART;
  const LLM = window.ENT_LLM;
  const LLB = window.ENT_LLM_LIB;
  const LS = D.STORAGE.STATE;

  const $ = (s, root) => (root || document).querySelector(s);
  const $$ = (s, root) => Array.from((root || document).querySelectorAll(s));
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  const SLIDER_DEFS = [
    ['loyalty', '충성도', 55], ['pride', '자존심', 50], ['mental', '멘탈', 55],
    ['variety', '예능감', 55], ['appeal', '대중 호감도', 60]
  ];
  const MISSION_LABEL = { acrostic: '즉흥 3행시', praise5: '대표님 칭찬 5줄', concept: '억지 콘셉트 강요', statement: '해명문 작성', selfpr: '10초 자기PR' };
  const MISSION_PROMPT = {
    acrostic: "'대표님' 또는 '연예인' 세 글자로 즉흥 삼행시를 지어 읊어라. 각 줄은 해당 글자로 시작하고 줄바꿈으로 구분하라.",
    praise5: '대표님을 칭찬하는 5줄을 "1."부터 "5."까지 번호를 붙여 써라.',
    concept: '대표님이 황당한 무대 콘셉트를 강요했다. 어이없는 콘셉트 하나를 언급하며 반응하라.',
    statement: "논란에 대한 공식 해명문(사과문)을 '안녕하세요'로 시작해 4~5줄로 작성하라.",
    selfpr: '10초 분량의 자기PR 멘트를 신나게 써라.'
  };
  const INTENT_HINT = {
    praise: '칭찬', scold: '잔소리·지적', comfort: '위로·사과', fire: '방출 위협', moneyRaise: '월급·보너스 언급',
    moneyCut: '정산 삭감', perform: '무대·노래·춤 요청', generic: '일반 지시'
  };

  let state = null;
  const ui = {
    filter: 'all', recruitTab: 'preset', busy: false, dialogOpts: null,
    flash: null, newsNewId: null, custCat: 'girl', custSeed: 12345
  };
  let toastTimer = null, flashTimer = null;

  // ── 상태 ─────────────────────────────────────────────────────
  function makeArtist(def, day) {
    return {
      id: def.id, name: def.name, category: def.category, concept: def.concept, persona: def.persona,
      seed: def.seed || Math.floor(Math.random() * 900000) + 1000,
      stats: Object.assign({ loyalty: 50, pride: 50, mental: 50, variety: 50, appeal: 50, revenue: 50 }, def.stats),
      status: 'active', ace: false, mood: 'neutral', warned: false,
      look: def.look ? Object.assign({}, def.look) : null, joinedDay: day
    };
  }

  function newState() {
    const artists = D.STARTERS.map(def => makeArtist(def, 1));
    const st = {
      v: 1, company: D.DEFAULT_COMPANY, ceoName: '', day: 1,
      balance: 480000000, reputation: 64, scandalHeat: 0, crisis: false,
      artists: artists, selectedId: artists[0].id, news: [], chats: {}, nid: 1,
      createdAt: Date.now(), savedAt: Date.now()
    };
    st.news = [
      { id: 'n' + st.nid++, day: 1, tag: '연예', tone: 'info', headline: '드카엔터테인먼트, 새 시즌 개막… 대표님 취임', body: '드카엔터테인먼트가 새 대표 체제로 출발합니다. 소속 아티스트 4인의 행보에 팬들의 관심이 쏠리고 있습니다.' },
      { id: 'n' + st.nid++, day: 1, tag: '호재', tone: 'good', headline: "걸그룹 윤슬, '청순 글램' 콘셉트 예고… 팬심 저격", body: '윤슬이 다음 무대에서 청순 글램 콘셉트를 선보인다는 소식에 팬들이 들썩이고 있습니다.' },
      { id: 'n' + st.nid++, day: 1, tag: '연예', tone: 'info', headline: '보이그룹 도현, 칼군무 티저 공개… "무대 장악력"', body: '도현의 칼군무 티저가 공개되며 기대감이 높아지고 있습니다.' }
    ];
    artists.forEach(a => {
      st.chats[a.id] = [
        { r: 'sys', d: 1, t: `${a.name}이(가) 드카엔터테인먼트에 합류했습니다.` },
        { r: 'artist', d: 1, t: E.greeting(a), src: 'rule', mood: a.mood }
      ];
    });
    return st;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(LS);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || s.v !== 1 || !Array.isArray(s.artists)) return null;
      s.chats = s.chats || {}; s.news = s.news || [];
      s.nid = s.nid || 1000; s.day = s.day || 1;
      s.balance = (typeof s.balance === 'number') ? s.balance : 480000000;
      s.reputation = (typeof s.reputation === 'number') ? s.reputation : 60;
      s.scandalHeat = s.scandalHeat || 0; s.crisis = !!s.crisis;
      s.company = s.company || D.DEFAULT_COMPANY; s.ceoName = s.ceoName || '';
      s.artists.forEach(a => {
        a.stats = Object.assign({ loyalty: 50, pride: 50, mental: 50, variety: 50, appeal: 50, revenue: 50 }, a.stats || {});
        a.status = a.status === 'hiatus' ? 'hiatus' : 'active';
        a.ace = !!a.ace; a.warned = !!a.warned;
        a.mood = D.MOODS[a.mood] ? a.mood : 'neutral';
        if (!a.seed) a.seed = 1;
        if (!s.chats[a.id]) s.chats[a.id] = [];
      });
      return s;
    } catch (e) { return null; }
  }

  function save() {
    state.savedAt = Date.now();
    try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) { /* 저장 공간 부족 시 무시 */ }
  }

  function selected() {
    let a = state.artists.find(x => x.id === state.selectedId);
    if (!a && state.artists.length) { a = state.artists[0]; state.selectedId = a.id; }
    if (!a) state.selectedId = null;
    return a || null;
  }

  // ── 표시 도우미 ──────────────────────────────────────────────
  function monthlyOf(a) {
    if (a.status === 'hiatus') return 0;
    return Math.round(a.stats.revenue * 600000 * (a.ace ? 1.3 : 1));
  }
  function monthlyRevenue() { return state.artists.reduce((s, a) => s + monthlyOf(a), 0); }
  function fmtShort(won) {
    const neg = won < 0; const n = Math.abs(Math.round(won / 10000)) * 10000;
    let out;
    if (n >= 100000000) {
      const eok = Math.round(n / 1e8 * 100) / 100;
      out = (eok >= 10 ? Math.round(eok) : eok).toString().replace(/\.0$/, '') + '억';
    } else if (n >= 10000) out = Math.round(n / 10000).toLocaleString('ko-KR') + '만';
    else out = n.toLocaleString('ko-KR') + '원';
    return (neg ? '-' : '') + out;
  }
  function monthLabel() {
    const m = Math.ceil(state.day / 30), dom = ((state.day - 1) % 30) + 1;
    return `${m}개월 ${dom}일차`;
  }
  function ceoLabel() { return state.ceoName ? state.ceoName + ' 대표' : '대표'; }
  function chipsFor(a) {
    const out = [{ cls: a.status === 'hiatus' ? 'st-hiatus' : 'st-active', text: a.status === 'hiatus' ? '자숙' : '활동중' }];
    if (a.ace) out.push({ cls: 'st-ace', text: '에이스' });
    if (a.stats.mental <= 25) out.push({ cls: 'st-warn', text: '경고' });
    return out;
  }
  function moodBadge(mood) {
    const m = D.MOODS[mood] || D.MOODS.neutral;
    return `<span class="moodbadge" data-mood="${m.key}" style="--mc:${m.color}"><i></i>${m.label}</span>`;
  }

  function engineInfo() {
    const key = LLM.getKey(); const lr = LLM.lastResult;
    if (!key) return { text: '🎭 규칙 엔진', cls: 'engine-rule', title: '내장 규칙 기반 반응 엔진 (Gemini API 키 없음)' };
    if (LLM.keyInvalid) return { text: '🎭 규칙 엔진 · 키 오류', cls: 'engine-fallback', title: '저장된 Gemini 키가 거부되어 규칙 엔진으로 동작 중' };
    if (lr && lr.ok && lr.model) return { text: '⚡ ' + lr.model, cls: 'engine-gemini', title: 'Gemini 활성 모델: ' + lr.model };
    if (lr && !lr.ok) return { text: '🎭 규칙 엔진 · 폴백', cls: 'engine-fallback', title: 'Gemini 모델 호출 실패 → 규칙 엔진 폴백' };
    return { text: '⚡ Gemini 대기', cls: 'engine-gemini', title: 'Gemini 키 저장됨 · 다음 지시부터 사용' };
  }

  // ── 렌더 ─────────────────────────────────────────────────────
  function renderTop() {
    $('#companyName').textContent = state.company || D.DEFAULT_COMPANY;
    $('#hudBalance').textContent = '₩' + fmtShort(state.balance);
    $('#hudBalance').title = '회사 잔고 ' + Math.round(state.balance).toLocaleString('ko-KR') + '원';
    $('#hudRevenue').textContent = '₩' + fmtShort(monthlyRevenue());
    $('#hudRevenue').title = '소속 아티스트 월 매출 합계 (자숙 중단·에이스 보정 반영)';
    $('#hudRep').textContent = state.reputation;
    $('#hudRepBar').style.width = state.reputation + '%';
    $('#hudDate').textContent = monthLabel();
    $('#hudDate').title = 'DAY ' + state.day;
    $('#hudCrisis').classList.toggle('hidden', !state.crisis);
    const info = engineInfo();
    const eb = $('#engineBadge'); eb.textContent = info.text; eb.className = 'badge ' + info.cls; eb.title = info.title;
    document.body.dataset.engine = info.cls;
  }

  function artistCardHTML(a) {
    const sel = a.id === state.selectedId;
    const chips = chipsFor(a).map(c => `<span class="chip ${c.cls}">${c.text}</span>`).join('');
    const cat = D.CATEGORIES[a.category] ? D.CATEGORIES[a.category].label : a.category;
    return `<button class="acard${sel ? ' on' : ''}" data-id="${esc(a.id)}" type="button" aria-pressed="${sel}">
      <span class="av av-card">${A.avatar(a)}</span>
      <span class="ac-main">
        <span class="ac-top"><b class="ac-name">${esc(a.name)}</b>${moodBadge(a.mood)}</span>
        <span class="ac-sub">${cat} · ${esc(a.concept)}</span>
        <span class="ac-chips">${chips}</span>
      </span>
    </button>`;
  }

  function renderRoster() {
    const list = state.artists.filter(a => ui.filter === 'all' || a.category === ui.filter);
    $('#rosterCount').textContent = state.artists.length + '명';
    $$('#filterTabs button').forEach(b => b.classList.toggle('on', b.dataset.f === ui.filter));
    $('#artistList').innerHTML = list.length ? list.map(artistCardHTML).join('')
      : '<div class="empty-min">해당 분류의 아티스트가 없습니다.<br>＋ 영입으로 데려오세요.</div>';
  }

  function statBarHTML(a, k) {
    const v = a.stats[k]; const st = D.STATS[k];
    const fl = (ui.flash && ui.flash.id === a.id && ui.flash.d && ui.flash.d[k]) ? ui.flash.d[k] : 0;
    const flTxt = fl ? `<i class="dt ${fl > 0 ? 'up' : 'down'}">${fl > 0 ? '+' : ''}${fl}</i>` : '';
    const extra = k === 'revenue' ? `<span class="sam">${fmtShort(monthlyOf(a))}</span>` : '';
    return `<div class="stat" data-k="${k}">
      <div class="stat-top"><span class="sl">${st.label}</span><span class="sv"><b>${v}</b>${extra}${flTxt}</span></div>
      <div class="sbar"><i style="width:${v}%;background:${st.color}"></i></div>
    </div>`;
  }

  function renderStats() {
    const a = selected(); if (!a) return;
    $('#statBars').innerHTML = D.STAT_KEYS.map(k => statBarHTML(a, k)).join('');
  }

  function chatHTML(m, a) {
    if (m.r === 'sys') return `<div class="msg sys"><span>${esc(m.t)}</span></div>`;
    if (m.r === 'ceo') return `<div class="msg ceo"><div class="bubble">${esc(m.t)}</div><div class="mmeta">${esc(ceoLabel())} · ${m.d}일차</div></div>`;
    const src = (m.src && m.src !== 'rule') ? '⚡ ' + esc(m.src) : '규칙 엔진';
    return `<div class="msg artist"><span class="av av-mini">${A.avatar(a, { mood: m.mood || a.mood })}</span>
      <div class="mcol"><div class="bubble">${esc(m.t)}</div><div class="mmeta">${esc(a.name)} · ${src} · ${m.d}일차</div></div></div>`;
  }

  function renderChat() {
    const a = selected(); const log = $('#chatLog'); if (!log) return;
    if (!a) { log.innerHTML = ''; return; }
    const msgs = (state.chats[a.id] || []).slice(-100);
    let html = msgs.map(m => chatHTML(m, a)).join('');
    if (ui.busy) html += `<div class="msg artist typing"><span class="av av-mini">${A.avatar(a)}</span><div class="mcol"><div class="bubble"><span class="dots"><i></i><i></i><i></i></span></div></div></div>`;
    log.innerHTML = html;
    log.scrollTop = log.scrollHeight;
  }

  function renderPowers() {
    const a = selected(); if (!a) return;
    const h = a.status === 'hiatus';
    const btns = [
      ['finance', '💸', '보너스 / 정산 삭감', ''],
      ['schedule', '📺', '강제 스케줄', ''],
      ['hiatus', h ? '🔓' : '🧊', h ? '자숙 해제' : '자숙(활동 중단)', 'hiatus'],
      ['ace', '👑', '에이스 승진', a.ace ? 'is-ace' : ''],
      ['fire', '❌', '방출(계약 해지)', 'danger']
    ];
    $('#powers').innerHTML = btns.map(([p, ico, label, cls]) =>
      `<button type="button" class="pbtn ${cls}" data-p="${p}"><span class="ico">${ico}</span><span class="pl">${label}</span></button>`).join('');
  }

  function updateBusyUI() {
    const b = $('#btnSend'); if (b) b.disabled = ui.busy;
    $$('#missions button').forEach(x => { x.disabled = ui.busy; });
    $$('#powers button').forEach(x => { x.disabled = ui.busy; });
  }

  function renderStage() {
    const a = selected();
    const empty = !a;
    $('#stageEmpty').classList.toggle('hidden', !empty);
    $('#stageInner').classList.toggle('hidden', empty);
    if (empty) return;
    $('#portrait').innerHTML = A.avatar(a, { mood: a.mood }) + moodBadge(a.mood);
    $('#artistName').textContent = a.name;
    const catEl = $('#artistCat');
    catEl.textContent = D.CATEGORIES[a.category] ? D.CATEGORIES[a.category].label : a.category;
    catEl.className = 'chip cat-' + a.category;
    $('#artistConcept').textContent = a.concept;
    const pn = D.PERSONAS[a.persona] ? D.PERSONAS[a.persona].label : a.persona;
    $('#artistPersona').textContent = '성격 · ' + pn + (a.ace ? ' · 👑 에이스' : '');
    $('#artistChips').innerHTML = chipsFor(a).map(c => `<span class="chip ${c.cls}">${c.text}</span>`).join('');
    renderStats();
    renderChat();
    renderPowers();
    updateBusyUI();
  }

  function renderNews() {
    $('#newsList').innerHTML = state.news.length ? state.news.map(n =>
      `<article class="nitem tone-${esc(n.tone)}${n.id === ui.newsNewId ? ' fresh' : ''}" data-nid="${esc(n.id)}">
        <div class="nmeta"><span class="ntag">${esc(n.tag)}</span><span class="nday">D+${n.day}</span></div>
        <h3>${esc(n.headline)}</h3>
        <p>${esc(n.body)}</p>
      </article>`).join('') : '<div class="empty-min">아직 속보가 없습니다.</div>';
  }

  function renderAll() {
    selected();
    document.body.classList.toggle('crisis', !!state.crisis);
    renderTop();
    renderRoster();
    renderStage();
    renderNews();
    if (!$('#settingsModal').classList.contains('hidden')) renderSettings();
    if (!$('#recruitModal').classList.contains('hidden')) renderRecruit();
  }

  // ── 뉴스/위기 ─────────────────────────────────────────────────
  function addNews(n) {
    // 같은 제목의 속보가 며칠 안에 반복되면 새로 쌓지 않고 최신으로 갱신
    const same = state.news.find(x => x.headline === n.headline && x.day >= state.day - 3);
    if (same) {
      same.day = state.day; same.tag = n.tag || same.tag; same.tone = n.tone || same.tone;
      same.body = n.body || same.body;
      state.news = [same].concat(state.news.filter(x => x !== same));
      ui.newsNewId = same.id;
      setTimeout(() => { if (ui.newsNewId === same.id) ui.newsNewId = null; }, 1000);
      return same;
    }
    const item = { id: 'n' + (state.nid++), day: state.day, tag: n.tag || '속보', tone: n.tone || 'info', headline: n.headline || '', body: n.body || '' };
    state.news.unshift(item);
    if (state.news.length > 40) state.news.length = 40;
    ui.newsNewId = item.id;
    setTimeout(() => { if (ui.newsNewId === item.id) ui.newsNewId = null; }, 1000);
    return item;
  }

  function updateCrisis() {
    const should = state.reputation <= 35 || state.scandalHeat >= 4;
    if (should && !state.crisis) {
      state.crisis = true;
      addNews({ tag: '위기', tone: 'bad', headline: '[속보] 드카엔터테인먼트 갑질 논란 확산… 여론 등 돌렸다', body: '소속 아티스트들의 잇단 폭로와 정산 논란으로 대표님의 이미지가 흔들리고 있습니다. 여론을 회복하지 못하면 매출에도 타격이 이어집니다.' });
    } else if (!should && state.crisis && state.reputation >= 48) {
      state.crisis = false;
      addNews({ tag: '호재', tone: 'good', headline: '드카엔터테인먼트, 위기 모면… 여론 반등', body: '사과문과 자숙 등 진정성 있는 행보에 대중의 시선이 돌아서고 있습니다.' });
    }
  }

  function applyRandomEvent() {
    const ev = E.randomEvent(state);
    if (!ev) return;
    if (ev.news) addNews(ev.news);
    if (ev.artistId) {
      const a = state.artists.find(x => x.id === ev.artistId);
      if (a && ev.deltas) {
        for (const k of D.STAT_KEYS) if (ev.deltas[k]) a.stats[k] = clamp(a.stats[k] + ev.deltas[k], 1, 100);
        if (a.stats.mental <= 20 && (a.mood === 'happy' || a.mood === 'neutral')) a.mood = 'sad';
      }
    }
    if (ev.rep) state.reputation = clamp(state.reputation + ev.rep, 0, 100);
    if (ev.heat) state.scandalHeat = Math.max(0, state.scandalHeat + ev.heat);
  }

  function advanceDay() {
    state.day++;
    const inc = Math.round(monthlyRevenue() / 30 * (state.crisis ? 0.8 : 1));
    state.balance += inc;
    state.lastIncome = inc;
    state.artists.forEach(a => {
      if (a.status === 'hiatus') {
        a.stats.mental = clamp(a.stats.mental + 4, 1, 100);
        a.stats.loyalty = clamp(a.stats.loyalty + 1, 1, 100);
        a.stats.appeal = clamp(a.stats.appeal - 1, 1, 100);
      }
    });
    if (state.artists.length && Math.random() < 0.5) applyRandomEvent();
    if (state.crisis) state.reputation = clamp(state.reputation - 1, 0, 100);
    if (state.day % 3 === 0 && state.scandalHeat > 0 && !state.crisis) state.scandalHeat = Math.max(0, state.scandalHeat - 1);
  }

  // ── 결과 적용 ─────────────────────────────────────────────────
  function pushChat(id, msg) {
    if (!state.chats[id]) state.chats[id] = [];
    const arr = state.chats[id];
    arr.push(msg);
    if (arr.length > 120) arr.splice(0, arr.length - 120);
  }

  function applyResult(a, res, src) {
    const d = res.deltas || {};
    for (const k of D.STAT_KEYS) if (d[k]) a.stats[k] = clamp(a.stats[k] + d[k], 1, 100);
    if (res.mood && D.MOODS[res.mood]) a.mood = res.mood;
    pushChat(a.id, { r: 'artist', d: state.day, t: res.dialogue, src: src || 'rule', mood: a.mood });
    if (res.news) addNews(res.news);
    if (res.rep) state.reputation = clamp(state.reputation + res.rep, 0, 100);
    if (res.heat) state.scandalHeat = Math.max(0, state.scandalHeat + res.heat);
    ui.flash = { id: a.id, d: Object.assign({}, d) };
    if (a.stats.mental <= 25 && !a.warned) {
      a.warned = true;
      addNews({ tag: '논란', tone: 'bad', headline: `${a.name}, 번아웃 위기… "멘탈 케어 시급"`, body: `${a.name}의 멘탈이 한계에 몰렸습니다. 이대로 두면 돌발 행동이 나올 수 있습니다.` });
      state.reputation = clamp(state.reputation - 1, 0, 100);
    } else if (a.stats.mental > 35) {
      a.warned = false;
    }
  }

  function finishAction() {
    advanceDay();
    updateCrisis();
    save();
    renderAll();
    clearTimeout(flashTimer);
    if (ui.flash) flashTimer = setTimeout(() => { ui.flash = null; renderStats(); }, 2600);
  }

  // ── 자유 대화 ─────────────────────────────────────────────────
  async function handleSend(rawText) {
    const text = String(rawText == null ? '' : rawText).trim().slice(0, 200);
    if (!text || ui.busy) return;
    const a = selected();
    if (!a) { toast('먼저 아티스트를 영입하세요'); return; }
    pushChat(a.id, { r: 'ceo', d: state.day, t: text });
    const input = $('#chatInput'); if (input) input.value = '';
    ui.busy = true; updateBusyUI(); renderChat();

    let res = null, src = 'rule';
    try {
      const rule = E.chat(text, a, state);
      res = rule;
      if (LLM.hasKey()) {
        const recent = (state.chats[a.id] || []).slice(0, -1).slice(-6);
        const prompt = LLB.buildPrompt({
          artist: a, state, recent,
          taskDesc: `대표님의 말: "${text}"\n(참고 지시 유형: ${INTENT_HINT[rule.intent] || '일반 지시'})`
        });
        try {
          const r = await LLM.call(prompt);
          if (r && r.ok) {
            const p = LLB.parseResult(r.text, rule);
            res = Object.assign({}, rule, p);
            src = r.model;
          }
        } catch (e) { res = rule; src = 'rule'; }
      }
    } catch (e) {
      res = { dialogue: '…잠시 말을 잃었습니다. 다시 한 번 말씀해 주시겠어요?', mood: 'nervous', deltas: {}, news: null, rep: 0, heat: 0 };
    }
    ui.busy = false;
    if (state.artists.indexOf(a) === -1) { updateBusyUI(); return; }
    applyResult(a, res, src);
    finishAction();
    updateBusyUI();
  }

  // ── 빠른 미션 ─────────────────────────────────────────────────
  async function runMission(type) {
    if (ui.busy || !MISSION_LABEL[type]) return;
    const a = selected();
    if (!a) { toast('먼저 아티스트를 영입하세요'); return; }
    pushChat(a.id, { r: 'ceo', d: state.day, t: '📋 ' + MISSION_LABEL[type] });
    ui.busy = true; updateBusyUI(); renderChat();
    let res = null, src = 'rule';
    try {
      const rule = E.mission(type, a, state);
      res = rule;
      if (LLM.hasKey()) {
        const recent = (state.chats[a.id] || []).slice(0, -1).slice(-6);
        const prompt = LLB.buildPrompt({ artist: a, state, recent, taskDesc: `빠른 미션 — ${MISSION_LABEL[type]}: ${MISSION_PROMPT[type]}` });
        try {
          const r = await LLM.call(prompt);
          if (r && r.ok) {
            const p = LLB.parseResult(r.text, rule);
            res = Object.assign({}, rule, p);
            src = r.model;
          }
        } catch (e) { res = rule; src = 'rule'; }
      }
    } catch (e) {
      res = { dialogue: '…죄송합니다, 방금 머리가 하얘졌습니다.', mood: 'nervous', deltas: {}, news: null, rep: 0, heat: 0 };
    }
    ui.busy = false;
    if (state.artists.indexOf(a) === -1) { updateBusyUI(); return; }
    applyResult(a, res, src);
    finishAction();
    updateBusyUI();
  }

  // ── 대표 권한 ─────────────────────────────────────────────────
  function doPower(name, opts) {
    if (ui.busy) return false;
    const a = selected();
    if (!a) { toast('먼저 아티스트를 영입하세요'); return false; }
    if (name === 'bonus' && state.balance < 15000000) { toast('잔고가 부족합니다 (보너스 ₩1,500만 필요)'); return false; }
    if (name === 'ace' && a.ace) { toast(`${a.name}은(는) 이미 에이스입니다`); return false; }
    if (name === 'hiatus_off' && a.status !== 'hiatus') { toast('자숙 중이 아닙니다'); return false; }
    const res = E.power(name, a, state);
    if (name === 'bonus') state.balance -= 15000000;
    if (name === 'cut') state.balance += 8000000;
    if (name === 'hiatus_on') a.status = 'hiatus';
    if (name === 'hiatus_off') a.status = 'active';
    if (name === 'ace') {
      a.ace = true;
      let jealous = null;
      state.artists.forEach(o => {
        if (o.id === a.id) return;
        o.stats.loyalty = clamp(o.stats.loyalty - 3, 1, 100);
        o.stats.pride = clamp(o.stats.pride - 2, 1, 100);
        if (E.voiceOf(o) === 'rebel') { o.mood = 'angry'; if (!jealous) jealous = o; }
      });
      if (jealous) {
        addNews({ tag: '논란', tone: 'hot', headline: '에이스 편애 논란… 소속사 내부 "술렁"', body: `${a.name}의 에이스 승진을 두고 ${jealous.name} 등 다른 아티스트들의 불만이 커지고 있습니다.` });
        state.reputation = clamp(state.reputation - 1, 0, 100);
      }
    }
    applyResult(a, res, 'rule');
    if (name === 'fire') {
      const nm = a.name;
      state.artists = state.artists.filter(x => x.id !== a.id);
      delete state.chats[a.id];
      state.selectedId = state.artists.length ? state.artists[0].id : null;
      toast(`${nm} 방출 완료`);
    }
    finishAction();
    return true;
  }

  function onPower(p) {
    if (ui.busy) return;
    const a = selected(); if (!a) return;
    if (p === 'finance') {
      openDialog({
        title: '💸 보너스 / 정산 삭감',
        text: `<b>${esc(a.name)}</b>의 정산을 조정합니다.<br>현재 잔고 <b>₩${fmtShort(state.balance)}</b>`,
        options: [
          { value: 'bonus', label: '보너스 지급', sub: '잔고 -₩1,500만 · 충성도·멘탈 상승', tone: 'good' },
          { value: 'cut', label: '정산 삭감', sub: '잔고 +₩800만 · 충성도·멘탈 하락 · 논란 위험', tone: 'bad' }
        ]
      });
      return;
    }
    if (p === 'fire') {
      openDialog({
        title: '❌ 방출 (계약 해지)',
        text: `정말 <b>${esc(a.name)}</b>을(를) 방출하시겠습니까? 되돌릴 수 없습니다.<br>충성도가 낮거나 자존심이 강한 아티스트는 폭로전을 벌일 수 있습니다.`,
        options: [{ value: 'fire', label: '방출 확정', sub: '계약 해지 · 명단에서 제거', tone: 'bad' }],
        cancelText: '취소'
      });
      return;
    }
    if (p === 'hiatus') { doPower(a.status === 'hiatus' ? 'hiatus_off' : 'hiatus_on'); return; }
    if (p === 'ace') { doPower('ace'); return; }
    if (p === 'schedule') { doPower('schedule'); return; }
  }

  // ── 다이얼로그 / 토스트 ───────────────────────────────────────
  function openDialog(cfg) {
    ui.dialogOpts = cfg.options || [];
    $('#dlgTitle').textContent = cfg.title || '';
    $('#dlgText').innerHTML = cfg.text || '';
    $('#dlgOpts').innerHTML = ui.dialogOpts.map((o, i) =>
      `<button type="button" class="dlg-opt ${o.tone || ''}" data-opt="${i}"><b>${esc(o.label)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ''}</button>`).join('');
    $('#dlgCancel').textContent = cfg.cancelText || '취소';
    $('#dialog').classList.remove('hidden');
  }
  function closeDialog() { $('#dialog').classList.add('hidden'); ui.dialogOpts = null; }
  function onDialogOpt(i) {
    const o = ui.dialogOpts && ui.dialogOpts[i];
    closeDialog();
    if (!o) return;
    if (o.value === 'reset') { resetGame(); return; }
    doPower(o.value);
  }
  function toast(msg) {
    const t = $('#toast'); if (!t) return;
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 2400);
  }
  function closeModal(id) { const m = $('#' + id); if (m) m.classList.add('hidden'); }

  // ── 아티스트 선택/영입 ────────────────────────────────────────
  function selectArtist(id) {
    if (ui.busy) return;
    if (!state.artists.some(a => a.id === id)) return;
    if (state.selectedId === id) return;
    state.selectedId = id; save(); renderRoster(); renderStage();
  }

  function addNewArtist(a) {
    state.artists.push(a);
    state.chats[a.id] = [
      { r: 'sys', d: state.day, t: `${a.name}이(가) ${state.company || D.DEFAULT_COMPANY}에 합류했습니다.` },
      { r: 'artist', d: state.day, t: E.greeting(a), src: 'rule', mood: a.mood }
    ];
    state.selectedId = a.id;
    addNews({ tag: '호재', tone: 'good', headline: `${state.company || D.DEFAULT_COMPANY}, ${a.name} 영입… "기대주 등장"`, body: `${a.name}이(가) ${D.CATEGORIES[a.category].label} 라인업에 합류했습니다.` });
    state.reputation = clamp(state.reputation + 1, 0, 100);
    updateCrisis(); save(); renderAll();
  }

  function renderCandidates() {
    const have = new Set(state.artists.map(a => a.id));
    const list = D.CANDIDATES.filter(c => !have.has(c.id));
    $('#candList').innerHTML = list.length ? list.map(c => {
      const d = Object.assign({ mood: 'neutral' }, c);
      return `<div class="cand" data-cid="${esc(c.id)}">
        <span class="av av-cand">${A.avatar(d)}</span>
        <div class="cand-info">
          <div class="cand-top"><b>${esc(c.name)}</b><span class="chip cat-${c.category}">${D.CATEGORIES[c.category].label}</span><span class="cand-persona">${esc(D.PERSONAS[c.persona].label)}</span></div>
          <div class="cand-sub">${esc(c.concept)}</div>
          <div class="cand-stats">${D.STAT_KEYS.slice(0, 5).map(k => `<span>${D.STAT_SHORT[k]} <b>${c.stats[k]}</b></span>`).join('')}</div>
        </div>
        <button type="button" class="btn-gold sm cand-hire" data-hire="${esc(c.id)}">영입</button>
      </div>`;
    }).join('') : '<div class="empty-min">모든 후보를 영입했습니다.<br>커스텀 영입으로 새 얼굴을 만들어 보세요.</div>';
  }

  function switchRTab(tab) {
    ui.recruitTab = tab;
    $$('[data-rtab]').forEach(b => b.classList.toggle('on', b.dataset.rtab === tab));
    $('#recruitPreset').classList.toggle('hidden', tab !== 'preset');
    $('#recruitCustom').classList.toggle('hidden', tab !== 'custom');
    if (tab === 'custom') updateCustomPreview();
  }

  function renderRecruit() {
    renderCandidates();
    switchRTab(ui.recruitTab || 'preset');
  }

  function openRecruit() {
    ui.recruitTab = 'preset';
    ui.custSeed = Math.floor(Math.random() * 900000) + 1000;
    initCustomForm();
    renderRecruit();
    $('#recruitModal').classList.remove('hidden');
  }

  function recruitCandidate(id) {
    const def = D.CANDIDATES.find(c => c.id === id);
    if (!def) return;
    if (state.artists.some(a => a.id === id)) { toast('이미 영입한 후보입니다'); return; }
    const a = makeArtist(def, state.day);
    a.mood = 'happy';
    addNewArtist(a);
    closeModal('recruitModal');
    toast(`${a.name} 영입 완료!`);
  }

  function syncCatSeg() {
    $$('#cCatSeg button').forEach(b => b.classList.toggle('on', b.dataset.ccat === ui.custCat));
  }
  function syncPersonaDesc() {
    const sel = $('#cPersona'); if (!sel) return;
    const p = D.PERSONAS[sel.value] || D.PERSONAS.eager;
    $('#cPersonaDesc').textContent = p.label + ' — ' + p.desc;
  }
  function initCustomForm() {
    $('#cPersona').innerHTML = Object.keys(D.PERSONAS).map(k => `<option value="${k}">${esc(D.PERSONAS[k].label)}</option>`).join('');
    $('#cPersona').value = 'eager';
    $('#cIdeas').innerHTML = D.CONCEPT_IDEAS.map(c => `<button type="button" data-idea="${esc(c)}">${esc(c)}</button>`).join('');
    $('#cSliders').innerHTML = SLIDER_DEFS.map(([k, label, def]) =>
      `<label class="sl-row"><span class="sl-name">${label}</span><input type="range" min="1" max="100" value="${def}" data-slider="${k}" aria-label="${label}"><output>${def}</output></label>`).join('');
    $('#cName').value = ''; $('#cConcept').value = '';
    ui.custCat = 'girl';
    syncCatSeg(); syncPersonaDesc(); updateCustomPreview();
  }
  function customDraft() {
    const stats = {};
    SLIDER_DEFS.forEach(([k]) => {
      const el = $(`#cSliders input[data-slider="${k}"]`);
      stats[k] = el ? +el.value : 50;
    });
    stats.revenue = clamp(Math.round(stats.appeal * 0.55 + stats.variety * 0.45), 1, 100);
    return {
      id: 'preview', name: ($('#cName').value || '').trim() || '새 아티스트', category: ui.custCat,
      concept: ($('#cConcept').value || '').trim() || '신인 콘셉트', persona: $('#cPersona').value || 'eager',
      stats: stats, seed: ui.custSeed, mood: 'happy'
    };
  }
  function updateCustomPreview() {
    if (!$('#cPreviewAv')) return;
    const d = customDraft();
    $('#cPreviewAv').innerHTML = A.avatar(d, { mood: 'happy' });
    $('#cPreviewName').textContent = ($('#cName').value || '').trim() || '새 아티스트';
    $('#cPreviewSub').textContent = `${D.CATEGORIES[d.category].label} · ${($('#cConcept').value || '').trim() || '콘셉트 미정'}`;
    $('#cPreviewStats').innerHTML = D.STAT_KEYS.map(k => `<div class="cps"><span>${D.STATS[k].label}</span><b>${d.stats[k]}</b></div>`).join('');
    syncPersonaDesc();
  }
  function customHire() {
    const name = ($('#cName').value || '').trim();
    if (!name) { toast('아티스트 이름을 입력하세요'); $('#cName').focus(); return; }
    if (state.artists.some(a => a.name === name)) { toast('같은 이름의 아티스트가 이미 있습니다'); return; }
    const d = customDraft();
    const a = {
      id: 'u' + (state.nid++).toString(36) + Date.now().toString(36),
      name: name, category: d.category, concept: ($('#cConcept').value || '').trim() || '신인 콘셉트',
      persona: d.persona, seed: ui.custSeed, stats: d.stats, status: 'active', ace: false, mood: 'happy',
      warned: false, look: null, joinedDay: state.day
    };
    addNewArtist(a);
    closeModal('recruitModal');
    toast(`${a.name} 영입 완료!`);
  }

  // ── 설정 ─────────────────────────────────────────────────────
  function renderSettings() {
    const ceo = $('#setCeo'); if (document.activeElement !== ceo) ceo.value = state.ceoName || '';
    const comp = $('#setCompany'); if (document.activeElement !== comp) comp.value = state.company || D.DEFAULT_COMPANY;
    const has = !!LLM.getKey();
    $('#setKey').placeholder = has ? '저장된 키 있음 · 새 키 입력 시 교체' : 'Gemini API 키 (AIza…)';
    $('#keyState').textContent = has ? (LLM.keyInvalid ? '저장됨 · 키 오류 감지' : '저장됨 ✓ 이 브라우저에만') : '저장된 키 없음';
    const info = engineInfo();
    const now = $('#engineNow'); now.textContent = info.text; now.className = 'badge ' + info.cls; now.title = info.title;
    const st = LLM.status();
    $('#engineStatus').innerHTML = st.chain.map((c, i) => {
      let label = '대기', cls = 'idle';
      const isActive = !!(st.lastResult && st.lastResult.ok && st.lastResult.model === c.model);
      if (c.unsupported) { label = '미지원'; cls = 'unsup'; }
      else if (c.rateLimited) { label = '일시 제한'; cls = 'rate'; }
      else if (isActive) { label = '활성'; cls = 'active'; }
      else if (c.ok > 0) { label = '사용 가능'; cls = 'ready'; }
      return `<div class="chain-row"><span class="cnum">${i + 1}</span><code>${esc(c.model)}</code><span class="ccount">성공 ${c.ok} · 실패 ${c.fail}</span><span class="cstat ${cls}">${label}</span></div>`;
    }).join('');
    const t = state.savedAt ? new Date(state.savedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '';
    $('#saveInfo').textContent = '저장: 자동 (localStorage)' + (t ? ' · ' + t : '');
  }
  function openSettings() { renderSettings(); $('#settingsModal').classList.remove('hidden'); }

  function saveKey() {
    const inp = $('#setKey'); const val = inp.value.trim();
    if (!val) { toast('API 키를 입력하세요'); return; }
    if (val.length < 12 || /\s/.test(val)) { toast('API 키 형식이 올바르지 않습니다'); return; }
    LLM.setKey(val); inp.value = '';
    toast('Gemini API 키가 저장되었습니다 (이 브라우저에만)');
    renderSettings(); renderTop();
  }
  function deleteKey() {
    if (!LLM.getKey()) { toast('저장된 키가 없습니다'); return; }
    LLM.setKey('');
    toast('저장된 Gemini 키를 삭제했습니다');
    renderSettings(); renderTop();
  }
  async function testKey() {
    if (!LLM.getKey()) { toast('먼저 API 키를 저장하세요'); return; }
    const btn = $('#btnKeyTest'); btn.disabled = true; btn.textContent = '🔌 테스트 중…';
    try {
      const r = await LLM.testConnection();
      renderSettings(); renderTop();
      toast(r.ok ? `연결 성공: ${r.model}` : (LLM.keyInvalid ? '키가 거부되었습니다 (401/403)' : '모든 모델 연결 실패 → 규칙 엔진으로 동작'));
    } finally { btn.disabled = false; btn.textContent = '🔌 연결 테스트'; }
  }
  function askReset() {
    openDialog({
      title: '↺ 게임 데이터 초기화',
      text: '모든 아티스트·뉴스·대화·잔고가 처음 상태로 돌아갑니다.<br>저장된 Gemini API 키는 유지됩니다.',
      options: [{ value: 'reset', label: '초기화 확정', sub: '처음부터 새로 시작', tone: 'bad' }],
      cancelText: '취소'
    });
  }
  function resetGame() {
    state = newState(); ui.filter = 'all'; ui.flash = null; ui.newsNewId = null;
    updateCrisis(); save(); renderAll();
    closeModal('settingsModal');
    toast('새 시즌을 시작합니다');
  }

  // ── 이벤트 연결 ───────────────────────────────────────────────
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    const opt = t.closest('[data-opt]');
    if (opt) { onDialogOpt(+opt.dataset.opt); return; }
    if (t.closest('#dlgCancel')) { closeDialog(); return; }
    const closeBtn = t.closest('[data-close]');
    if (closeBtn) { closeModal(closeBtn.dataset.close); return; }
    if (t.classList && t.classList.contains('modal')) {
      if (t.id === 'dialog') closeDialog(); else closeModal(t.id);
      return;
    }
    const tab = t.closest('#filterTabs button');
    if (tab) { ui.filter = tab.dataset.f; renderRoster(); return; }
    const card = t.closest('#artistList .acard');
    if (card) { selectArtist(card.dataset.id); return; }
    const mbtn = t.closest('#missions button');
    if (mbtn) { runMission(mbtn.dataset.m); return; }
    const pbtn = t.closest('#powers button');
    if (pbtn) { onPower(pbtn.dataset.p); return; }
    if (t.closest('#btnRecruit') || t.closest('#btnEmptyRecruit')) { openRecruit(); return; }
    if (t.closest('#btnSettings')) { openSettings(); return; }
    const rtab = t.closest('[data-rtab]');
    if (rtab) { switchRTab(rtab.dataset.rtab); return; }
    const hire = t.closest('[data-hire]');
    if (hire) { recruitCandidate(hire.dataset.hire); return; }
    const ccat = t.closest('[data-ccat]');
    if (ccat) { ui.custCat = ccat.dataset.ccat; syncCatSeg(); updateCustomPreview(); return; }
    const idea = t.closest('#cIdeas button');
    if (idea) { $('#cConcept').value = idea.dataset.idea; updateCustomPreview(); return; }
    if (t.closest('#btnCustomHire')) { customHire(); return; }
    if (t.closest('#btnKeySave')) { saveKey(); return; }
    if (t.closest('#btnKeyDelete')) { deleteKey(); return; }
    if (t.closest('#btnKeyTest')) { testKey(); return; }
    if (t.closest('#btnReset')) { askReset(); return; }
  });

  $('#chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#chatInput');
    handleSend(inp.value);
  });

  $('#setCeo').addEventListener('input', (e) => {
    state.ceoName = e.target.value.trim().slice(0, 16); save();
  });
  $('#setCompany').addEventListener('input', (e) => {
    state.company = e.target.value.trim().slice(0, 20); save(); renderTop();
  });
  $('#setKey').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveKey(); } });

  $('#cName').addEventListener('input', updateCustomPreview);
  $('#cConcept').addEventListener('input', updateCustomPreview);
  $('#cPersona').addEventListener('change', updateCustomPreview);
  $('#cSliders').addEventListener('input', (e) => {
    const inp = e.target.closest('input[data-slider]'); if (!inp) return;
    const out = inp.closest('.sl-row').querySelector('output'); if (out) out.textContent = inp.value;
    updateCustomPreview();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#dialog').classList.contains('hidden')) closeDialog();
    else if (!$('#recruitModal').classList.contains('hidden')) closeModal('recruitModal');
    else if (!$('#settingsModal').classList.contains('hidden')) closeModal('settingsModal');
  });

  // ── 시작 ─────────────────────────────────────────────────────
  function init() {
    state = loadState() || newState();
    updateCrisis();
    save();
    renderAll();
  }
  init();

  // 테스트·디버그용 훅
  window.__ent = {
    version: D.VERSION,
    state: () => JSON.parse(JSON.stringify(state)),
    selectedId: () => state.selectedId,
    select: selectArtist,
    send: handleSend,
    mission: runMission,
    power: doPower,
    llm: LLM, lib: LLB, engine: E, art: A, data: D,
    toast: toast,
    busy: () => ui.busy
  };
})();
