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
    if (analyser) {
      if (!data || data.length !== analyser.frequencyBinCount) data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);
      const n = data.length;
      for (let i = 0; i < BARS; i++) {
        // 로그 스케일 주파수 매핑
        const lo = Math.floor(Math.pow(n, i / BARS));
        const hi = Math.max(lo + 1, Math.floor(Math.pow(n, (i + 1) / BARS)));
        let sum = 0;
        for (let k = lo; k < hi && k < n; k++) sum += data[k];
        vals[i] = Math.min(1, (sum / (hi - lo)) / 210);
      }
      return;
    }
    // 합성 엔벨로프 — 대기 시 잔잔한 숨결, 발화 시 말소리 리듬
    for (let i = 0; i < BARS; i++) {
      const shape = Math.sin((i / BARS) * Math.PI) ** 0.7 * 0.55 + 0.45;
      const wobble =
        Math.sin(t * 7.1 + i * 0.55) * 0.5 +
        Math.sin(t * 3.3 - i * 0.27) * 0.35 +
        Math.sin(t * 17 + i * 1.3) * 0.15;
      const base = 0.035 + Math.sin(t * 1.2 + i * 0.3) * 0.012;
      vals[i] = base + Math.max(0, wobble * 0.5 + 0.35) * energy * shape;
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

    ctx.clearRect(0, 0, W, H);

    const accent = alert > 0.5 ? [255, 165, 51] : [0, 226, 255];
    const accent2 = alert > 0.5 ? [255, 110, 60] : [90, 200, 255];
    const cy = H * 0.52;

    /* 그리드 */
    ctx.strokeStyle = 'rgba(90,170,220,.10)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (H / 4) * i;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for (let i = 0; i <= 8; i++) {
      const x = (W / 8) * i;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }

    /* 스펙트럼 막대 */
    const bw = W / BARS;
    for (let i = 0; i < BARS; i++) {
      const h = Math.max(0.6, smooth[i] * H * 0.62);
      const x = i * bw + bw * 0.22;
      const w = bw * 0.56;
      const g = ctx.createLinearGradient(0, cy - h, 0, cy + h);
      g.addColorStop(0, `rgba(${accent2.join(',')},.05)`);
      g.addColorStop(0.5, `rgba(${accent.join(',')},${0.22 + smooth[i] * 0.4})`);
      g.addColorStop(1, `rgba(${accent2.join(',')},.05)`);
      ctx.fillStyle = g;
      ctx.fillRect(x, cy - h, w, h * 2);
      ctx.fillStyle = `rgba(${accent.join(',')},${0.55 + smooth[i] * 0.45})`;
      ctx.fillRect(x, cy - h, w, 1.4);
      ctx.fillRect(x, cy + h - 1.4, w, 1.4);
    }

    /* 중심 파형 */
    ctx.beginPath();
    for (let i = 0; i < BARS; i++) {
      const x = i * bw + bw * 0.5;
      const amp = smooth[i] * H * 0.4;
      const y = cy - Math.sin(t * 22 + i * 0.7) * amp * 0.9 - smooth[i] * 2;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(${accent.join(',')},.9)`;
    ctx.lineWidth = 1.2;
    ctx.shadowColor = `rgba(${accent.join(',')},.8)`;
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    /* 중심축 */
    ctx.strokeStyle = `rgba(${accent.join(',')},.22)`;
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();

    /* 우측 피크 표시 */
    const peak = Math.max(...smooth);
    ctx.fillStyle = `rgba(${accent.join(',')},.85)`;
    ctx.fillRect(W - 2.5, cy - peak * H * 0.4, 2, 2);
  }
  draw();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else draw();
  });

  return {
    setAnalyser(a) { analyser = a; data = null; },
    setEnergy(v) { target = Math.max(0, Math.min(1, v)); },
    setAlert(v) { alertT = Math.max(0, Math.min(1, v)); },
    resize,
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); },
  };
}
