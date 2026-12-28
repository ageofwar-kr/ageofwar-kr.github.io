// 2D Canvas 렌더러 — 도시 / 무인도 / 지하철역 단면도
import { CITY } from './world-city.js';
import { ISLAND } from './world-island.js';
import { SUBWAY } from './world-subway.js';

const TF = "'Pretendard','Noto Sans CJK KR','Malgun Gothic',system-ui,sans-serif";

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1; this.cw = 0; this.ch = 0; this.scale = 1; this.ox = 0; this.oy = 0;
    this.W = 1600; this.H = 1000;
    this.pulse = 0;
  }
  resize() {
    const r = this.cv.getBoundingClientRect();
    const cw = Math.max(50, Math.round(r.width)), ch = Math.max(50, Math.round(r.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.cv.width !== Math.round(cw * this.dpr) || this.cv.height !== Math.round(ch * this.dpr)) {
      this.cv.width = Math.round(cw * this.dpr); this.cv.height = Math.round(ch * this.dpr);
    }
    this.cw = cw; this.ch = ch;
  }
  fit(W, H) {
    this.W = W; this.H = H;
    this.scale = Math.min(this.cw / W, this.ch / H);
    this.ox = (this.cw - W * this.scale) / 2; this.oy = (this.ch - H * this.scale) / 2;
  }
  toWorld(sx, sy) { return [(sx - this.ox) / this.scale, (sy - this.oy) / this.scale]; }
  px(n) { return n / this.scale; }  // 화면 n px 를 월드 단위로
  font(n, w = 700) { return `${w} ${this.px(n)}px ${TF}`; }
  small() { return this.cw < 560; }

  pick(sim, sx, sy) {
    const [wx, wy] = this.toWorld(sx, sy);
    const R = this.px(16);
    let best = null, bd = R * R;
    for (const p of sim.people) {
      if (!p.alive) continue;
      if (p.state === '외출') continue;
      const d = (p.x - wx) ** 2 + (p.y - wy) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best ? best.id : null;
  }

  render(sim, ui = {}) {
    const ctx = this.ctx;
    this.pulse = (performance.now() / 1000) % 2;
    this.resize();
    const mapId = sim.mapId;
    const W = mapId === 'city' ? CITY.W : mapId === 'island' ? ISLAND.W : SUBWAY.W;
    const H = mapId === 'city' ? CITY.H : mapId === 'island' ? ISLAND.H : SUBWAY.H;
    this.fit(W, H);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cw, this.ch);
    ctx.fillStyle = '#0b0e13'; ctx.fillRect(0, 0, this.cw, this.ch);
    ctx.save();
    ctx.translate(this.ox, this.oy); ctx.scale(this.scale, this.scale);
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    if (mapId === 'city') this.drawCity(sim, ui);
    else if (mapId === 'island') this.drawIsland(sim, ui);
    else this.drawSubway(sim, ui);
    ctx.restore();
    // 화면 좌표계 오버레이: 녹화 표시
    if (ui.recording) {
      const mm = String(Math.floor(ui.recSec / 60)).padStart(2, '0'), ss = String(ui.recSec % 60).padStart(2, '0');
      ctx.fillStyle = 'rgba(10,12,16,.82)'; ctx.beginPath(); ctx.roundRect(this.cw - 118, 8, 110, 26, 8); ctx.fill();
      ctx.fillStyle = this.pulse < 1 ? '#ff3b30' : '#7a1c17'; ctx.beginPath(); ctx.arc(this.cw - 100, 21, 5.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `800 12px ${TF}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('REC ' + mm + ':' + ss, this.cw - 88, 22);
    }
  }

  // ================= 도시 =================
  drawCity(sim, ui) {
    const ctx = this.ctx, w = sim.world, sm = this.small() || this.scale < 0.42;
    const W = CITY.W, H = CITY.H;
    // 땅
    ctx.fillStyle = '#141a22'; ctx.fillRect(0, 0, W, 552);
    ctx.fillStyle = '#191b20'; ctx.fillRect(0, 668, W, H - 668);
    // 도로
    ctx.fillStyle = '#1d232c';
    ctx.fillRect(0, 452, W, 34); ctx.fillRect(742, 0, 36, 560);
    ctx.fillRect(0, 692, 1060, 26);
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 2; ctx.setLineDash([22, 18]);
    ctx.beginPath(); ctx.moveTo(0, 469); ctx.lineTo(W, 469); ctx.moveTo(760, 0); ctx.lineTo(760, 560); ctx.stroke(); ctx.setLineDash([]);
    // 강
    const g = ctx.createLinearGradient(0, 560, 0, 660); g.addColorStop(0, '#11293c'); g.addColorStop(1, '#0d2030');
    ctx.fillStyle = g; ctx.fillRect(0, 560, W, 100);
    ctx.strokeStyle = 'rgba(120,190,230,.10)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 575 + i * 18 + Math.sin((x + sim.time * 40 + i * 60) / 90) * 3); ctx.stroke(); }
    ctx.fillStyle = 'rgba(180,215,240,.45)'; ctx.font = this.font(sm ? 10 : 12, 700); ctx.textAlign = 'left'; ctx.fillText('한강', 22, 612);
    // 다리
    ctx.fillStyle = this.bridgeBlockedColor ? '#2c3542' : '#2a3644';
    ctx.fillStyle = '#2a3442'; ctx.fillRect(CITY.bridge.x, CITY.bridge.y, CITY.bridge.w, CITY.bridge.h);
    ctx.strokeStyle = '#3c4a5c'; ctx.lineWidth = 2; ctx.strokeRect(CITY.bridge.x, CITY.bridge.y, CITY.bridge.w, CITY.bridge.h);
    if (w.bridgeBlocked) {
      // 봉쇄선(바리케이드) — 노랑/빨강 사선
      ctx.save(); ctx.beginPath(); ctx.rect(756, 636, 88, 22); ctx.clip();
      for (let i = -40; i < 120; i += 14) { ctx.fillStyle = (i / 14) % 2 ? '#f5c542' : '#d9483b'; ctx.beginPath(); ctx.moveTo(756 + i, 636); ctx.lineTo(766 + i, 636); ctx.lineTo(756 + i + 22, 658); ctx.lineTo(746 + i + 22, 658); ctx.fill(); }
      ctx.restore();
      ctx.strokeStyle = '#0d1014'; ctx.lineWidth = 2; ctx.strokeRect(756, 636, 88, 22);
    }
    // 스타디움
    const st = CITY.stadium;
    ctx.fillStyle = '#1a222c'; ctx.beginPath(); ctx.ellipse(st.cx, st.cy, st.rx, st.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#33404f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(120,160,200,.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(st.cx, st.cy, st.rx * 0.72, st.ry * 0.68, 0, 0, Math.PI * 2); ctx.stroke();
    if (w.sirenActive()) {
      const a = 0.35 + 0.35 * Math.sin(this.pulse * Math.PI * 2);
      ctx.strokeStyle = `rgba(245,197,66,${a})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(st.cx, st.cy, st.rx + 14 + this.pulse * 12, st.ry + 12 + this.pulse * 10, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // 장소들
    for (const pl of CITY.places) {
      if (pl.kind === 'house') continue; // 주거지는 집 단위로 그림
      if (pl.kind === 'alley') { ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fillRect(pl.x, pl.y, pl.w, pl.h); continue; }
      let fill = '#1c2430', stroke = '#2e3a4a';
      if (pl.kind === 'mil') { fill = '#1b2a22'; stroke = '#3d6a4c'; }
      else if (pl.id === 'police') { fill = '#1a2436'; stroke = '#3a5c8c'; }
      else if (pl.id === 'hospital') { fill = '#1e2a2c'; stroke = '#3e7074'; }
      else if (pl.kind === 'sewer') { fill = '#10141b'; stroke = '#2a3340'; }
      ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 8); ctx.fill();
      ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
      if (pl.kind === 'sewer') { ctx.strokeStyle = 'rgba(120,150,180,.18)'; ctx.lineWidth = 2; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(pl.x + 20, pl.y + 40 + i * 44); ctx.lineTo(pl.x + pl.w - 20, pl.y + 40 + i * 44); ctx.stroke(); } }
    }
    // 집
    w.houses.forEach((h, i) => {
      ctx.fillStyle = h.lit ? '#3a3222' : '#1b2028';
      ctx.beginPath(); ctx.roundRect(h.x, h.y, h.w, h.h, 4); ctx.fill();
      ctx.strokeStyle = h.lit ? '#7a6337' : '#2b3340'; ctx.lineWidth = 1.5; ctx.stroke();
      // 창문
      ctx.fillStyle = h.lit ? '#f5c869' : '#2b3440';
      ctx.fillRect(h.x + 12, h.y + 14, 14, 10); ctx.fillRect(h.x + h.w - 26, h.y + 14, 14, 10);
      ctx.fillStyle = h.lit ? '#f5c869' : '#222a34'; ctx.fillRect(h.x + 12, h.y + h.h - 22, 14, 10); ctx.fillRect(h.x + h.w - 26, h.y + h.h - 22, 14, 10);
    });
    // 남쪽 남쪽 라벨
    // 라벨
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cityLabels = [
      ['주거지 A', 225, 78, 0], ['주거지 B', 570, 78, 0], ['찜질방', 155, 380, 1], ['편의점', 300, 380, 1], ['치킨집', 422, 380, 1],
      ['주민센터', 572, 352, 0], ['병원', 751, 322, 0], ['경찰서', 925, 322, 0], ['군부대', 1170, 302, 0], ['스타디움', 1400, 190, 0],
      ['하수도', 1300, 750, 0], ['주거지 C', 235, 704, 0], ['주거지 D', 575, 704, 0], ['골목', 402, 260, 2], ['골목', 740, 260, 2], ['다리 봉쇄선', 800, 720, 0],
    ];
    for (const [txt, x, y, pri] of cityLabels) {
      if (sm && pri >= 1) continue;
      ctx.font = this.font(sm ? 10.5 : 12.5, 700);
      if (txt === '다리 봉쇄선') {
        ctx.fillStyle = w.bridgeBlocked ? '#f5c542' : '#7f8b9a';
        ctx.fillText(w.bridgeBlocked ? '다리 봉쇄 ON' : '다리 개방', x, 688);
        continue;
      }
      ctx.fillStyle = 'rgba(226,234,244,.88)';
      ctx.fillText(txt, x, y);
    }
    // 하수도 그라테
    // ---- 밤/암흑 오버레이(지형 위, 엔티티 아래) ----
    if (w.isNight()) { ctx.fillStyle = 'rgba(6,10,26,.36)'; ctx.fillRect(0, 0, W, H); }
    if (w.isBlackout()) { ctx.fillStyle = 'rgba(4,6,12,.40)'; ctx.fillRect(0, 0, W, H); }
    // 총알 궤적
    ctx.lineWidth = 1.6;
    for (const t of w.tracers) { ctx.strokeStyle = t.color; ctx.globalAlpha = Math.max(0, t.ttl / 0.16); ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // 좀비
    const rz = this.px(2.7), rz2 = this.px(3.4), rp = this.px(2.3);
    for (const z of w.zombies) {
      if (z.dead) continue;
      if (z.learned) {
        ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#6b5410'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(z.x, z.y, rz2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = '#ff4d45'; ctx.beginPath(); ctx.arc(z.x, z.y, rz, 0, Math.PI * 2); ctx.fill();
      }
      if (z.meme) { // 오학습 밈 소품
        ctx.fillStyle = '#cfd6df'; ctx.strokeStyle = '#444d59'; ctx.lineWidth = 1;
        const s = this.px(5); ctx.fillRect(z.x + rz2 + 1, z.y - s, s, s); ctx.strokeRect(z.x + rz2 + 1, z.y - s, s, s);
      }
    }
    // 사람
    for (const p of sim.people) {
      if (!p.alive) continue;
      let col = '#dbe3ee';
      if (p.role === 'soldier') col = '#7ed957'; else if (p.role === 'police') col = '#5aa9ff';
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, rp, 0, Math.PI * 2); ctx.fill();
      if (p.armed) { ctx.strokeStyle = '#f5c542'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, rp + this.px(1.4), 0, Math.PI * 2); ctx.stroke(); }
      if (ui.selectedId === p.id) this.ring(p.x, p.y, p);
    }
  }
  ring(x, y, p) {
    const ctx = this.ctx; const r = this.px(11);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r + this.px(4 + this.pulse * 2), 0, Math.PI * 2); ctx.stroke();
    const label = p.name + (p.nick ? ` · ${p.nick}` : '');
    ctx.font = this.font(12, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(10,13,18,.88)'; ctx.beginPath(); ctx.roundRect(x - tw / 2 - this.px(6), y - r - this.px(26), tw + this.px(12), this.px(19), this.px(5)); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, x, y - r - this.px(8));
  }

  // ================= 무인도 =================
  drawIsland(sim, ui) {
    const ctx = this.ctx, w = sim.world, sm = this.small() || this.scale < 0.42;
    const W = ISLAND.W, H = ISLAND.H;
    // 바다
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d2a3a'); g.addColorStop(1, '#0a2130');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(140,200,230,.08)'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 60 + i * 150 + Math.sin((x + sim.time * 30 + i * 80) / 100) * 6); ctx.stroke(); }
    // 모래
    ctx.fillStyle = '#b39a68'; ctx.beginPath(); ctx.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry, 0, 0, Math.PI * 2); ctx.fill();
    // 풀숲
    ctx.fillStyle = '#1f4a36'; ctx.beginPath(); ctx.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.gx, ISLAND.gy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120,200,150,.15)'; ctx.lineWidth = 4; ctx.stroke();
    // 시냇물
    ctx.strokeStyle = '#3f93b5'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ISLAND.stream.forEach((s, i) => i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1])); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,240,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ISLAND.stream.forEach((s, i) => i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1])); ctx.stroke();
    // 산
    const pk = ISLAND.peak;
    ctx.fillStyle = '#39424d'; ctx.beginPath(); ctx.moveTo(pk.x - 92, pk.y + 70); ctx.lineTo(pk.x, pk.y - 62); ctx.lineTo(pk.x + 92, pk.y + 70); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9aa6b2'; ctx.beginPath(); ctx.moveTo(pk.x - 30, pk.y - 22); ctx.lineTo(pk.x, pk.y - 62); ctx.lineTo(pk.x + 30, pk.y - 22); ctx.lineTo(pk.x + 10, pk.y - 12); ctx.lineTo(pk.x - 8, pk.y - 24); ctx.closePath(); ctx.fill();
    if (w.smokeOn && w.fireOn) { // 연기
      for (let i = 0; i < 5; i++) { const t = (sim.time * 0.5 + i * 0.2) % 1; ctx.fillStyle = `rgba(210,215,220,${0.34 * (1 - t)})`; ctx.beginPath(); ctx.arc(pk.x + Math.sin(i * 2.1 + sim.time) * 14, pk.y - 70 - t * 110, 10 + t * 22, 0, Math.PI * 2); ctx.fill(); }
    }
    // 야자수
    for (const [x, y] of w.decor.palms) {
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 4, y - 30); ctx.stroke();
      ctx.strokeStyle = '#2e7d4f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.62; ctx.beginPath(); ctx.moveTo(x + 4, y - 30); ctx.lineTo(x + 4 + Math.cos(a) * 24, y - 30 + Math.sin(a) * 24); ctx.stroke(); }
    }
    // 조개
    for (const [x, y] of w.decor.clams) { ctx.fillStyle = '#e6d9bb'; ctx.beginPath(); ctx.ellipse(x, y, 5, 3.6, 0, 0, Math.PI * 2); ctx.fill(); }
    // 독버섯
    for (const [x, y] of w.decor.mush) { ctx.fillStyle = '#e8e2d4'; ctx.fillRect(x - 1.5, y, 3, 7); ctx.fillStyle = '#9b5de5'; ctx.beginPath(); ctx.arc(x, y, 6, Math.PI, 0); ctx.fill(); }
    // 벌집
    const hv = ISLAND.hive; ctx.fillStyle = '#e0a53a'; ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; ctx.lineTo(hv.x + Math.cos(a) * 17, hv.y + Math.sin(a) * 17); } ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5412'; ctx.lineWidth = 2; ctx.stroke();
    // 컨테이너
    for (const c of ISLAND.containers) { ctx.fillStyle = '#4a5566'; ctx.beginPath(); ctx.roundRect(c.x, c.y, c.w, c.h, 4); ctx.fill(); ctx.strokeStyle = '#7c8ba0'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.strokeStyle = 'rgba(0,0,0,.25)'; for (let x = c.x + 8; x < c.x + c.w - 4; x += 8) { ctx.beginPath(); ctx.moveTo(x, c.y + 3); ctx.lineTo(x, c.y + c.h - 3); ctx.stroke(); } }
    // 모닥불
    if (w.fireOn) {
      const fx = ISLAND.camp.x, fy = ISLAND.camp.y + 10;
      const fl = 12 + Math.sin(sim.time * 10) * 4;
      ctx.fillStyle = 'rgba(255,140,40,.16)'; ctx.beginPath(); ctx.arc(fx, fy, 46 + Math.sin(sim.time * 6) * 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8a2b'; ctx.beginPath(); ctx.moveTo(fx - 11, fy + 8); ctx.lineTo(fx, fy - fl - 6); ctx.lineTo(fx + 11, fy + 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd35c'; ctx.beginPath(); ctx.moveTo(fx - 5, fy + 8); ctx.lineTo(fx, fy - fl * 0.4); ctx.lineTo(fx + 5, fy + 8); ctx.closePath(); ctx.fill();
    }
    // 라벨
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = this.font(sm ? 10.5 : 12.5, 700); ctx.fillStyle = 'rgba(230,238,246,.86)';
    const lb = [['조개밭', ISLAND.clam.x, ISLAND.clam.y - 96, 0], ['야자수 숲', ISLAND.palm.x + 20, ISLAND.palm.y - 132, 0], ['계곡 시냇물', 960, 436, 0], ['산정상', ISLAND.peak.x, ISLAND.peak.y - 84, 0], ['벌집', ISLAND.hive.x - 40, ISLAND.hive.y - 30, 1], ['독버섯 군락', ISLAND.mush.x - 30, ISLAND.mush.y + 66, 0], ['컨테이너 캠프', ISLAND.camp.x, ISLAND.camp.y + 118, 0], ['해변', 190, 470, 2], ['해변', 1215, 470, 2]];
    for (const [t, x, y, pri] of lb) { if (sm && pri >= 1) continue; ctx.fillStyle = 'rgba(230,238,246,.86)'; ctx.fillText(t, x, y); }
    // 밤
    if (w.isNight()) { ctx.fillStyle = 'rgba(6,10,26,.38)'; ctx.fillRect(0, 0, W, H); }
    if (w.isRain()) { this.rainOverlay(W, H, sim); }
    // 사람
    const rp = this.px(2.8);
    for (const p of sim.people) {
      if (!p.alive) continue;
      ctx.fillStyle = p.gender === 'F' ? '#ff9ecb' : '#9fc4e8';
      if (p.held) ctx.fillStyle = '#8a94a3';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.gender === 'F' ? rp + this.px(0.8) : rp, 0, Math.PI * 2); ctx.fill();
      if (p.injured) { ctx.strokeStyle = '#ff9d5c'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p.x, p.y, rp + this.px(2), 0, Math.PI * 2); ctx.stroke(); }
      if (ui.selectedId === p.id) this.ring(p.x, p.y, p);
    }
  }

  rainOverlay(W, H, sim) {
    const ctx = this.ctx; ctx.strokeStyle = 'rgba(150,200,255,.22)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 70; i++) { const x = (i * 97 + sim.time * 300) % W; const y = (i * 53 + sim.time * 500) % H; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 8, y + 22); ctx.stroke(); }
  }

  // ================= 지하철역 =================
  drawSubway(sim, ui) {
    const ctx = this.ctx, w = sim.world, sm = this.small() || this.scale < 0.42;
    const W = SUBWAY.W, H = SUBWAY.H;
    ctx.fillStyle = '#0b0f15'; ctx.fillRect(0, 0, W, H);
    // 지상
    const sf = SUBWAY.surface;
    const gg = ctx.createLinearGradient(0, 0, 0, sf.h); gg.addColorStop(0, '#1a2434'); gg.addColorStop(1, '#0f1620');
    ctx.fillStyle = gg; ctx.fillRect(0, 0, W, sf.h);
    // 지상 건물 실루엣
    ctx.fillStyle = '#101823';
    for (let i = 0; i < 22; i++) { const bh = 12 + ((i * 37) % 26); ctx.fillRect(30 + i * 64, sf.h - bh, 44, bh); }
    // 출입구 계단 머리
    ctx.fillStyle = '#2a3441'; ctx.fillRect(66, 20, 62, 44); ctx.fillRect(1272, 20, 62, 44);
    // 지상 방사능 바
    const R = w.rad();
    const rc = R > 100 ? '#ff5a4f' : R > 10 ? '#f0a63a' : '#4cd28a';
    const frac = Math.max(0, Math.min(1, (Math.log10(Math.max(0.1, R)) + 1) / 4)); // 0.1~1000
    ctx.textBaseline = 'middle';
    if (sm) {
      // 모바일/작은 화면: 지상 스트립에 한 줄로 요약(겹침 방지)
      ctx.textAlign = 'left'; ctx.font = this.font(9, 800); ctx.fillStyle = rc;
      ctx.fillText(`☢ ${R >= 100 ? Math.round(R) : R.toFixed(1)} · ${Math.floor(w.hoursSinceBomb())}h · 지상 ${w.canGoOutside() ? '외출가능' : '외출불가'}`, 26 + this.px(46), 32);
      ctx.textAlign = 'right';
      ctx.fillText(`💡 ${Math.round(w.battery)}%`, W - this.px(16), 14 + this.px(6));
    } else {
      ctx.textAlign = 'left';
      ctx.font = this.font(13, 800); ctx.fillStyle = rc;
      ctx.fillText(`☢ 방사능 ${R >= 100 ? Math.round(R) : R.toFixed(1)}  (${Math.floor(w.hoursSinceBomb())}시간 경과)`, 160, 22);
      ctx.fillStyle = 'rgba(215,225,238,.75)'; ctx.font = this.font(12, 600);
      ctx.fillText(`지상 · 서울 폐허${w.canGoOutside() ? ' · 외출 가능(R<10)' : ' · 외출 불가(R≥10)'}`, 160, 44);
      // 방사능 게이지 바
      const bw = 280, bx = W - bw - 24, by = 16;
      ctx.fillStyle = '#1a222d'; ctx.beginPath(); ctx.roundRect(bx, by, bw, 10, 5); ctx.fill();
      ctx.fillStyle = rc; ctx.beginPath(); ctx.roundRect(bx, by, bw * frac, 10, 5); ctx.fill();
    }

    // 층 그리기
    for (const fl of SUBWAY.floors) {
      const y = fl.y, h = fl.h;
      if (fl.sealed) {
        ctx.fillStyle = '#0e1218'; ctx.beginPath(); ctx.roundRect(24, y, W - 48, h, 6); ctx.fill();
        ctx.strokeStyle = '#232b36'; ctx.lineWidth = 2; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 6;
        ctx.save(); ctx.beginPath(); ctx.rect(24, y, W - 48, h); ctx.clip();
        for (let x = 0; x < W + h; x += 26) { ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + h, y); ctx.stroke(); }
        ctx.restore();
        ctx.fillStyle = 'rgba(160,175,195,.5)'; ctx.font = this.font(sm ? 11 : 13, 800); ctx.textAlign = 'center';
        ctx.fillText('B3 비공개 설비층 — 잠긴 해치 (출입 불가)', W / 2, y + h / 2);
        continue;
      }
      ctx.fillStyle = '#151b24'; ctx.beginPath(); ctx.roundRect(24, y, W - 48, h, 6); ctx.fill();
      ctx.strokeStyle = '#2a3341'; ctx.lineWidth = 2; ctx.stroke();
      // 룸
      for (const rm of fl.rooms) {
        if (rm.kind === 'hall') continue;
        ctx.fillStyle = rm.kind === 'clinic' ? '#1a2a2b' : rm.kind === 'bike' ? '#1c2636' : rm.kind === 'track' ? '#111720' : rm.kind === 'tunnel' ? '#090c11' : 'rgba(255,255,255,.025)';
        ctx.beginPath(); ctx.roundRect(rm.x + 8, y + 8, rm.w - 16, h - 16, 4); ctx.fill();
        ctx.strokeStyle = 'rgba(120,145,175,.2)'; ctx.lineWidth = 1.2; ctx.stroke();
        if (rm.kind === 'locker') { ctx.fillStyle = 'rgba(160,180,205,.25)'; for (let i = 0; i < 10; i++) ctx.fillRect(rm.x + 20 + i * 17, y + h - 42, 12, 22); }
        if (rm.kind === 'wc') { ctx.fillStyle = 'rgba(160,180,205,.2)'; for (let i = 0; i < 4; i++) ctx.fillRect(rm.x + 22 + i * 30, y + 26, 20, 26); }
        if (rm.kind === 'clinic') { ctx.fillStyle = 'rgba(110,200,200,.25)'; for (let i = 0; i < 5; i++) { ctx.fillRect(rm.x + 24 + i * 48, y + h - 52, 34, 14); ctx.fillRect(rm.x + 24 + i * 48, y + h - 34, 34, 22); } }
        if (rm.kind === 'bike') { for (let i = 0; i < 4; i++) { const cx = rm.x + 40 + i * 52; ctx.strokeStyle = '#5b7fb0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, y + h - 40, 12, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(cx + 24, y + h - 40, 12, 0, Math.PI * 2); ctx.stroke(); } }
        if (rm.kind === 'track') { ctx.strokeStyle = 'rgba(150,170,195,.3)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(rm.x + 12, y + h - 32); ctx.lineTo(rm.x + rm.w - 12, y + h - 32); ctx.moveTo(rm.x + 12, y + h - 22); ctx.lineTo(rm.x + rm.w - 12, y + h - 22); ctx.stroke(); }
        if (rm.kind === 'stairs') { ctx.strokeStyle = 'rgba(170,190,215,.35)'; ctx.lineWidth = 2; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(rm.x + 16 + i * 10, y + h - 18 - i * 10); ctx.lineTo(rm.x + 26 + i * 10, y + h - 18 - i * 10); ctx.stroke(); } }
      }
      // 층 표기
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = '#e8eef6'; ctx.font = this.font(sm ? 11.5 : 14, 900);
      ctx.fillText(fl.name, 34, y + 10);
      ctx.fillStyle = 'rgba(170,185,205,.7)'; ctx.font = this.font(sm ? 9.5 : 11, 600);
      ctx.fillText(fl.label, 34 + this.px(sm ? 22 : 28), y + 12 + this.px(2));
      // 룸 라벨
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const rm of fl.rooms) {
        if (rm.kind === 'hall' || rm.kind === 'track') continue;
        if (sm && rm.w < 120) continue;
        ctx.font = this.font(sm ? 9 : 11, 700); ctx.fillStyle = 'rgba(190,205,225,.62)';
        ctx.fillText(rm.name, rm.x + rm.w / 2, y + h - 12);
      }
      // 침수 (층별)
      const st = SUBWAY.floodStart[fl.id];
      if (st !== undefined) {
        const f = Math.max(0, Math.min(1, (w.level - st) / 4));
        if (f > 0.005) {
          const wh = h * f;
          const wg = ctx.createLinearGradient(0, y + h - wh, 0, y + h);
          wg.addColorStop(0, 'rgba(64,150,210,.42)'); wg.addColorStop(1, 'rgba(30,90,150,.62)');
          ctx.fillStyle = wg; ctx.beginPath(); ctx.roundRect(26, y + h - wh, W - 52, wh, 6); ctx.fill();
          ctx.strokeStyle = 'rgba(140,210,255,.65)'; ctx.lineWidth = 2; ctx.beginPath();
          for (let x = 28; x <= W - 28; x += 16) ctx.lineTo(x, y + h - wh + Math.sin((x + sim.time * 50) / 30) * 2.5);
          ctx.stroke();
        }
      }
      // 어둠(정전)
      if (w.blackout) { ctx.fillStyle = 'rgba(4,6,10,.55)'; ctx.beginPath(); ctx.roundRect(24, y, W - 48, h, 6); ctx.fill(); }
    }
    // 수위 라벨
    if (w.level > 0.05) {
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.font = this.font(sm ? 11 : 13, 800); ctx.fillStyle = '#8fd2ff';
      ctx.fillText(`수위 ${w.level.toFixed(1)}m${w.flooded.B5 ? (w.flooded.B4 ? (w.flooded.B2 ? ' · B1 침수' : ' · B2 침수') : ' · B4 침수') : ' · B5 침수'}`, W - 40, 650);
    }
    // 터널 표시 (B5)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = w.canGoOutside() ? '#8be3a8' : '#ff8a7a';
    ctx.font = this.font(sm ? 9.5 : 11, 800);
    if (sm) { ctx.textAlign = 'left'; ctx.fillText('←남쪽', this.px(4), 742); ctx.textAlign = 'right'; ctx.fillText('북쪽→', W - this.px(4), 742); }
    else { ctx.textAlign = 'center'; ctx.fillText('←남쪽', 40, 748); ctx.fillText('북쪽→', W - 40, 748); }
    // 노크 표시
    if (w.knock && !w.knock.answered) {
      const a = 0.4 + 0.6 * Math.abs(Math.sin(this.pulse * Math.PI * 2));
      ctx.strokeStyle = `rgba(245,197,66,${a})`; ctx.lineWidth = 4;
      ctx.strokeRect(60, 60, 74, 58);
      ctx.fillStyle = '#f5c542'; ctx.font = this.font(sm ? 11 : 13, 900); ctx.textAlign = 'left';
      ctx.fillText(`🚪 노크! ${w.knock.n}명 — 응답/침묵`, 146, 88);
    }
    // 사람
    const rp = this.px(2.5);
    let outN = 0;
    for (const p of sim.people) {
      if (!p.alive) continue;
      if (p.state === '외출') { // 지상 스트립에 표시(모바일은 텍스트로만)
        outN++;
        if (!sm) { ctx.fillStyle = '#9ad0ff'; ctx.beginPath(); ctx.arc(W - 60 - outN * this.px(9), 54, rp * 0.9, 0, Math.PI * 2); ctx.fill(); }
        continue;
      }
      let col = '#e3eaf3';
      if (p.injured) col = '#ff9d5c'; else if (p.pedaling && !w.blackout) col = '#8be38b';
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, rp, 0, Math.PI * 2); ctx.fill();
      if (ui.selectedId === p.id) this.ring(p.x, p.y, p);
    }
    if (sm) {
      if (outN) { ctx.fillStyle = '#9ad0ff'; ctx.font = this.font(9, 800); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(`외출 ${outN}명`, W - this.px(16), 44 + this.px(6)); }
      if (w.blackout) { ctx.fillStyle = '#ff7a6a'; ctx.font = this.font(9, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('🔌 정전', W / 2, 66 + this.px(4)); }
    } else {
      if (outN) { ctx.fillStyle = '#9ad0ff'; ctx.font = this.font(11.5, 800); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(`외출 ${outN}명 →`, W - 60 - outN * this.px(9) - this.px(14), 28); }
      // 우측 상단 상태: 전력
      ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.font = this.font(12.5, 800);
      ctx.fillStyle = w.blackout ? '#ff7a6a' : '#9fe0a0';
      ctx.fillText(`${w.blackout ? '🔌 정전' : '💡 전력'} ${Math.round(w.battery)}%`, W - 24, 36);
    }
  }
}
