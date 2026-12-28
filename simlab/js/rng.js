// 시드 고정 PRNG — 모든 시뮬레이션 난수는 이 rng만 사용한다(재관전 재현성 보장)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RNG {
  constructor(seed) {
    this.seed = (seed >>> 0) || 1;
    this.next = mulberry32(this.seed);
  }
  f() { return this.next(); }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  /** 표준정규 근사(평균 m, 표준편차 sd) → 1..100 클램프 */
  bell(m = 50, sd = 18) {
    const v = m + (this.next() + this.next() + this.next() - 1.5) * 2 * sd;
    return Math.max(1, Math.min(100, Math.round(v)));
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  /** 가중치 배열에서 하나 고르기: weights = [w1,w2,...] */
  weighted(weights) {
    let s = 0;
    for (const w of weights) s += w;
    let r = this.next() * s;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) return i;
    }
    return weights.length - 1;
  }
}

export function makeSeed() {
  return (Math.floor(Math.random() * 900000) + 100000);
}
