/* ============================================================
   J.A.R.V.I.S. — 실측 계기 (Telemetry)
   가짜 난수를 쓰지 않는다. 브라우저가 실제로 알려주는 값만 읽는다.

   · CPU  : 메인 스레드 부하 — requestAnimationFrame 프레임 델타,
            이벤트 루프 지연(setInterval 드리프트), Long Task 옵저버,
            최장 프레임 간격을 1초 슬라이딩 윈도우로 합산
   · MEM  : performance.memory 의 JS 힙 사용량(used/total 실측)
   · NET  : navigator.connection(rtt/downlink/effectiveType) +
            같은 오리진으로 HEAD 핑 왕복 시간 실측
   ============================================================ */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

function snapRefresh(hz) {
  const table = [30, 48, 60, 72, 90, 120, 144, 165];
  let best = 60, d = 1e9;
  for (const t of table) {
    const dd = Math.abs(t - hz);
    if (dd < d) { d = dd; best = t; }
  }
  return best;
}

export function createTelemetry({ onSample } = {}) {
  /* ---------------- 상태 ---------------- */
  const T = {
    fps: 0, refresh: 60, frames: 0,
    cpu: 0, cpuRaw: 0, loopLag: 0, jank: 0, longTaskMs: 0,
    memPct: null, memUsedMB: 0, memTotalMB: 0, memLimitMB: 0, memSource: 'none',
    netPct: null, rtt: 0, rttSource: 'none', downlink: 0, effectiveType: '', netSaveData: false,
    cores: navigator.hardwareConcurrency || 0,
    uptime: 0,
  };

  /* ---------------- 프레임 계측 ---------------- */
  let rafId = 0, lastTs = 0, dts = [], maxDt = 0, started = false;
  function frame(ts) {
    rafId = requestAnimationFrame(frame);
    if (lastTs) {
      const dt = ts - lastTs;
      if (dt > 0 && dt < 500) {
        dts.push(dt);
        if (dt > maxDt) maxDt = dt;
        T.frames++;
      }
    }
    lastTs = ts;
  }

  /* ---------------- 이벤트 루프 지연 ---------------- */
  let lagPrev = 0, lagSum = 0, lagN = 0;
  let lagTimer = 0;
  function lagTick() {
    const now = performance.now();
    if (lagPrev) {
      const drift = now - lagPrev - 200;
      lagSum += Math.max(0, drift);
      lagN++;
    }
    lagPrev = now;
  }

  /* ---------------- Long Task ---------------- */
  let longTaskMs = 0;
  let longObs = null;

  /* ---------------- 네트워크 핑 ---------------- */
  let pingTimer = 0, pingBusy = false, lastPingAt = 0;

  function measurePing() {
    if (pingBusy) return;
    if (!navigator.onLine) { T.rttSource = 'offline'; return; }
    pingBusy = true;
    const t0 = performance.now();
    const url = location.pathname + '?ping=' + Date.now();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      pingBusy = false;
      lastPingAt = Date.now();
    };
    const timer = setTimeout(() => { finish(); readNet(); }, 4000);
    fetch(url, { method: 'HEAD', cache: 'no-store', mode: 'same-origin' })
      .then(() => {
        T.rtt = Math.round(performance.now() - t0);
        T.rttSource = 'ping';
      })
      .catch(() => {})
      .then(() => { clearTimeout(timer); finish(); readNet(); });
  }

  /* ---------------- 네트워크 상태 읽기 ---------------- */
  function readNet() {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (c) {
      if (typeof c.rtt === 'number' && c.rtt > 0) {
        // 연결 정보 API 의 rtt 는 25ms 단위로 반올림되어 온다 — 그대로 쓴다
        T.rtt = c.rtt;
        T.rttSource = 'connection';
      }
      if (typeof c.downlink === 'number') T.downlink = c.downlink;
      if (c.effectiveType) T.effectiveType = String(c.effectiveType).toUpperCase();
      T.netSaveData = !!c.saveData;
    }
    const rtt = T.rtt || (c && c.rtt) || 0;
    if (!rtt) { T.netPct = null; return; }
    // 낮은 rtt = 여유, 높은 rtt = 혼잡. 다운링크가 매우 낮으면 가중.
    let pct = 8 + Math.max(0, rtt - 25) * 0.55;
    if (T.downlink && T.downlink < 5) pct += 18;
    if (T.effectiveType === '2G' || T.effectiveType === 'SLOW-2G') pct += 25;
    if (T.netSaveData) pct += 8;
    T.netPct = clamp(pct, 5, 96);
  }

  /* ---------------- 메모리 ---------------- */
  function readMem() {
    const pm = performance.memory;
    if (pm && pm.usedJSHeapSize) {
      T.memUsedMB = pm.usedJSHeapSize / 1048576;
      T.memTotalMB = (pm.totalJSHeapSize || 0) / 1048576;
      T.memLimitMB = (pm.jsHeapSizeLimit || 0) / 1048576;
      T.memSource = 'heap';
      if (T.memTotalMB > 0.5) {
        // 힙 점유율: 실제로 확보된 힙 중 사용 중인 비율 (GC 로 실제 변동)
        T.memPct = clamp((T.memUsedMB / T.memTotalMB) * 100, 3, 99);
      } else {
        T.memPct = clamp((T.memUsedMB / Math.max(1, T.memLimitMB)) * 100, 3, 99);
      }
      return;
    }
    T.memSource = navigator.deviceMemory ? 'device' : 'none';
    T.memPct = null;
  }

  /* ---------------- 1초 샘플 ---------------- */
  function sample() {
    const now = performance.now();
    T.uptime = Math.round(now / 1000);

    // 프레임 통계
    if (dts.length > 6) {
      const sorted = dts.slice().sort((a, b) => a - b);
      const p10 = sorted[Math.floor(sorted.length * 0.1)];
      if (p10 > 2) T.refresh = snapRefresh(1000 / p10);
      const avg = mean(dts);
      T.fps = clamp(1000 / avg, 1, 240);
      const target = 1000 / T.refresh;
      T.jank = dts.filter((d) => d > target * 1.8).length / dts.length;
      const fpsLoad = clamp((1 - T.fps / T.refresh) * 100, 0, 100);
      const lagAvg = lagN ? lagSum / lagN : 0;
      T.loopLag = lagAvg;
      const frameGap = clamp((maxDt - target * 1.9) * 0.55, 0, 18);
      T.cpuRaw = clamp(
        5 + fpsLoad * 0.42 + T.jank * 24 + clamp(lagAvg * 9, 0, 26) + frameGap + clamp(T.longTaskMs / 1000 * 55, 0, 20),
        2, 99
      );
    } else {
      // 프레임이 잡히지 않으면(백그라운드 등) 마지막 값을 유지
      T.fps = 0;
    }
    T.cpu = T.cpu ? T.cpu * 0.55 + T.cpuRaw * 0.45 : T.cpuRaw;
    T.longTaskMs = longTaskMs;

    dts = []; maxDt = 0; lagSum = 0; lagN = 0; longTaskMs = 0;

    readMem();
    readNet();

    if (typeof onSample === 'function') {
      try { onSample(T); } catch (e) {}
    }
  }

  function start() {
    if (started) return;
    started = true;
    rafId = requestAnimationFrame(frame);
    lagPrev = performance.now();
    lagTimer = setInterval(lagTick, 200);
    try {
      longObs = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) longTaskMs += e.duration;
      });
      longObs.observe({ entryTypes: ['longtask'] });
    } catch (e) { longObs = null; }
    readMem();
    readNet();
    measurePing();
    pingTimer = setInterval(measurePing, 15000);
    sample();
    setInterval(sample, 1000);
  }

  function stop() {
    cancelAnimationFrame(rafId);
    clearInterval(lagTimer);
    clearInterval(pingTimer);
    if (longObs) { try { longObs.disconnect(); } catch (e) {} }
    started = false;
  }

  return {
    start, stop, sample,
    get data() { return T; },
    get cpu() { return T.cpu; },
    get mem() { return T.memPct; },
    get net() { return T.netPct; },
  };
}
