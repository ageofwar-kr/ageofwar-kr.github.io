/* ============================================================
   J.A.R.V.I.S. — 우측 SIGNAL SPECTRUM 파형
   마이크 분석기 또는 발화 엔벨로프를 실시간 파형으로 그린다
   ============================================================ */
export function createSpectrum(canvas) {
  const ctx = canvas.getContext('2d');
  const BARS = 56;
  const vals = new Float32Array(BARS);
  const smooth = new Float32Array(BARS);
  let analyser = null;
  let data = null;
  let energy = 0;          // 0..1 (발화/입력 세기)
  let target = 0;
  let alert = 0, alertT = 0;
  let t = 0, raf = 0, dpr = 1, W = 1, H = 1;

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  function sample() {
    /* 대기 시의 잔잔한 숨결 */
    const idleFloor = (i) => 0.018 + Math.max(0, Math.sin(t * 1.2 + i * 0.3) * 0.010);
    /* 말소리 리듬 — TTS 는 웹오디오로 잡을 수 없어 엔벨로프를 얹는다 */
    const synth = (i) => {
      const shape = Math.sin((i / BARS) * Math.PI) ** 0.7 * 0.55 + 0.45;
      const wobble =
        Math.sin(t * 7.1 + i * 0.55) * 0.5 +
        Math.sin(t * 3.3 - i * 0.27) * 0.35 +
        Math.sin(t * 17 + i * 1.3) * 0.15;
      return Math.max(0, wobble * 0.5 + 0.35) * shape;
    };
    if (analyser) {
      if (!data || data.length !== analyser.frequencyBinCount) data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);
      const n = data.length;
      const extra = energy > 0.10 ? Math.min(1, energy * 1.15) * 1.22 : 0;
      for (let i = 0; i < BARS; i++) {
        // 로그 스케일 주파수 매핑
        const lo = Math.floor(Math.pow(n, i / BARS));
        const hi = Math.max(lo + 1, Math.floor(Math.pow(n, (i + 1) / BARS)));
        let sum = 0;
        for (let k = lo; k < hi && k < n; k++) sum += data[k];
        vals[i] = Math.min(1, (sum / (hi - lo)) / 165) + idleFloor(i) + synth(i) * extra;
      }
      return;
    }
    for (let i = 0; i < BARS; i++) {
      vals[i] = idleFloor(i) + synth(i) * Math.min(1.15, energy * 1.2);
    }
  }

  function draw() {
    raf = requestAnimationFrame(draw);
    t += 1 / 60;
    alert += (alertT - alert) * 0.06;
    energy += (target - energy) * 0.12;

    sample();
    for (let i = 0; i < BARS; i++) {
      const v = vals[i];
      smooth[i] += (v - smooth[i]) * (v > smooth[i] ? 0.55 : 0.14);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);

    const accent = alert > 0.5 ? [255, 165, 51] : [0, 226, 255];
    const accent2 = alert > 0.5 ? [255, 110, 60] : [90, 200, 255];
    const A = accent.join(',');
    const A2 = accent2.join(',');
    const cy = H * 0.52;

    /* 그리드 */
    ctx.strokeStyle = 'rgba(90,170,220,.09)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (H / 4) * i;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for (let i = 0; i <= 8; i++) {
      const x = (W / 8) * i;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }

    /* 파형 뒤 시안 발광 오라 */
    const aura = ctx.createRadialGradient(W * 0.5, cy, 0, W * 0.5, cy, W * 0.55);
    aura.addColorStop(0, `rgba(${A},${0.09 + energy * 0.11})`);
    aura.addColorStop(1, 'rgba(0,160,255,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);

    /* 중앙 기준 상하 대칭 프로파일 (레퍼런스의 고휘도 파형) */
    const N = 96;
    const prof = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1);
      const fi = x * (BARS - 1);
      const i0 = Math.floor(fi), i1 = Math.min(BARS - 1, i0 + 1), f = fi - i0;
      const v = smooth[i0] * (1 - f) + smooth[i1] * f;
      const env = 0.42 + 0.58 * Math.pow(Math.sin(Math.PI * x), 0.5);
      const jag = 0.80 + 0.14 * Math.sin(x * 47 + t * 5.2) + 0.08 * Math.sin(x * 97 - t * 7.7);
      const ripple = 0.62 + 0.38 * Math.sin(x * 30 + t * 5.5);
      const fine = 0.5 + 0.5 * Math.sin(x * 77 - t * 9.3);
      const idle = 0.27 + 0.07 * Math.sin(x * 7 + t * 1.6) + 0.04 * Math.sin(x * 19 - t * 3.1);
      prof[i] = (v * (0.58 + 0.42 * ripple) + v * 0.22 * fine + idle) * env * jag;
    }

    ctx.globalCompositeOperation = 'lighter';

    /* 다층 하모닉 리본 — 겹칠수록 영롱해진다 */
    const layers = [
      { amp: 1.0, alpha: 0.17, line: 0.9, lw: 1.4, blur: 11, mod: 0.0, speed: 2.6, freq: 16 },
      { amp: 0.64, alpha: 0.10, line: 0.48, lw: 0.9, blur: 0, mod: 1.6, speed: 3.3, freq: 22 },
      { amp: 0.34, alpha: 0.07, line: 0.30, lw: 0.7, blur: 0, mod: 3.1, speed: 4.1, freq: 33 },
    ];
    layers.forEach((L) => {
      const top = [], bot = [];
      for (let i = 0; i < N; i++) {
        const x = i / (N - 1);
        const modu = 0.72 + 0.28 * Math.sin(x * L.freq + t * L.speed + L.mod);
        const h = Math.max(0.5, prof[i] * modu * H * 0.62 * L.amp) + (L.amp === 1 ? 1.5 : 0);
        top.push([x * W, cy - h]);
        bot.push([x * W, cy + h * 0.94]);
      }

      ctx.beginPath();
      top.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, cy - H * 0.5, 0, cy + H * 0.5);
      g.addColorStop(0, `rgba(${A2},0)`);
      g.addColorStop(0.5, `rgba(${A},${L.alpha})`);
      g.addColorStop(1, `rgba(${A2},0)`);
      ctx.fillStyle = g;
      ctx.fill();

      ctx.strokeStyle = `rgba(${A},${L.line})`;
      ctx.lineWidth = L.lw;
      if (L.blur) { ctx.shadowColor = `rgba(${A},.9)`; ctx.shadowBlur = L.blur; }
      ctx.beginPath();
      top.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.beginPath();
      bot.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.shadowBlur = 0;
    });

    /* 내부 미세 스펙트럼 바 */
    const MB = 72;
    for (let i = 0; i < MB; i++) {
      const x = W * (0.04 + (i / (MB - 1)) * 0.92);
      const xi = Math.max(0, Math.min(N - 1, Math.round((i / (MB - 1)) * (N - 1))));
      const flick = 0.55 + 0.45 * Math.sin(i * 1.7 + t * 8.2);
      const h = Math.max(0.5, prof[xi] * H * 0.26 * flick);
      ctx.fillStyle = `rgba(${A2},${0.08 + prof[xi] * 0.5})`;
      ctx.fillRect(x, cy - h, 1, h * 2);
    }

    /* 중심축 */
    ctx.strokeStyle = `rgba(${A},.3)`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();

    /* 우측 피크 마커 */
    const peak = Math.max(...smooth);
    ctx.fillStyle = `rgba(${A},.9)`;
    ctx.fillRect(W - 2.5, cy - peak * H * 0.4, 2, 2);
    ctx.fillRect(W - 2.5, cy + peak * H * 0.4 - 2, 2, 2);

    ctx.globalCompositeOperation = 'source-over';
  }
  draw();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else draw();
  });

  return {
    setAnalyser(a) { if (analyser === a) return; analyser = a || null; data = null; },
    get usingAnalyser() { return !!analyser; },
    get energy() { return energy; },
    get peak() { return Math.max(...smooth); },
    setEnergy(v) { target = Math.max(0, Math.min(1, v)); },
    setAlert(v) { alertT = Math.max(0, Math.min(1, v)); },
    resize,
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); },
  };
}
