/* Adds up the ringing modes, one sample at a time, in an AudioWorklet on the browser's audio thread. sound.js sends this
   function there as text, so it may not use anything from outside itself. The limiter is the one of the sound page (wavesound/).
   Each mode is a point (x, y) going around a circle: x is how far it is out, and y keeps the time.
   With `stretch`, all modes also share the extra tension that their own swing makes, S = B * sum of k2 x^2. */
function makeRingEngine(sr) {
  'use strict';
  const CEILING = 0.5, ease = s => 1 - Math.exp(-1 / (sr * s)), set = { vol: 0, on: 0 }, now = { vol: 0, on: 0 }, eVol = ease(0.03), eOn = ease(0.015);
  let N = 0, x = new Float64Array(0), y = x, w = x, g = x, co = x, si = x, a = [x, x, x, x], pull = x, k2 = x, B = 0, T = 1, steps = 1, quiet = true, fading = 0, tension = 0, gain = 1, heading = 1;
  const D = Math.ceil(0.004 * sr), Q = 1024, dl = new Float64Array(D), dr = new Float64Array(D), avg = new Float64Array(D + 1).fill(1), qv = new Float64Array(Q), qi = new Float64Array(Q), release = ease(0.15);
  let head = 0, tail = 0, t = 0, rel = 1, sum = D + 1;
  function turns() { const h = 1 / (sr * steps); for (let j = 0; j < N; j++) { const f = Math.sqrt(Math.max(0, w[j] * w[j] - g[j] * g[j])) * h, e = Math.exp(-g[j] * h); co[j] = e * Math.cos(f); si[j] = e * Math.sin(f); } }
  // Short enough steps for the fastest mode at the highest tension the energy allows.
  function pace() {
    let n = 1; if (B) { let e = 0, s = 0, top = 0, kk = 0; for (let j = 0; j < N; j++) { e += (x[j] * x[j] + y[j] * y[j]) * k2[j]; s += k2[j] * x[j] * x[j]; } const most = 2 * Math.sqrt(B * (T * e / 2 + B * s * s / 4)); for (let j = 0; j < N; j++) { const f = w[j] * Math.sqrt(1 + most / T); if (f > top) top = f; } n = Math.max(1, Math.min(12, Math.ceil(top / sr / 0.35))); }
    if (n !== steps) { steps = n; turns(); }
  }
  // Each step pushes, then turns. Starting half a push behind puts the pushes in the middle, which makes the steps exact to second order.
  function nudge(f) { if (!B) return; let s = 0; for (let j = 0; j < N; j++) s += k2[j] * f[j] * f[j]; for (let j = 0; j < N; j++) y[j] -= B * s / (2 * sr * steps) * pull[j] * f[j]; }
  function msg(m) {
    if (m.set) Object.assign(set, m.set); if (m.gain) { heading = m.gain; if (quiet) gain = heading; }
    if (m.tune) {
      const o = m.tune; if (o.fresh || o.w.length !== N) { N = o.w.length; x = new Float64Array(N); y = new Float64Array(N); co = new Float64Array(N); si = new Float64Array(N); quiet = true; fading = 0; }
      w = o.w; g = o.g; a = o.ears; B = o.B || 0; T = o.T || 1; k2 = o.k2 || w; pull = o.k2 ? Float64Array.from(o.k2, (k, j) => w[j] / T) : w; steps = 1; turns(); pace();   // the push of S on mode j is w^2 S / T
    }
    if (m.kick && m.kick.length === N) { if (fading > 0) { x.fill(0); y.fill(0); fading = 0; } for (let j = 0; j < N; j++) x[j] += m.kick[j]; quiet = false; pace(); nudge(m.kick); }
    if (m.calm && !quiet) fading = 0.03 * sr;
  }
  function render(L, R) {
    const n = L.length; L.fill(0); R.fill(0); let most = 0;
    if (!quiet && B) {
      const h = 1 / (sr * steps), [lr, li, rr, ri] = a;
      for (let i = 0; i < n; i++) {
        let S = 0, l = 0, r = 0;
        for (let j = 0; j < N; j++) { S += k2[j] * x[j] * x[j]; l += lr[j] * x[j] - li[j] * y[j]; r += rr[j] * x[j] - ri[j] * y[j]; } S *= B;
        const f = 1 + S / T; L[i] = l * f; R[i] = r * f; if (S > most) most = S;   // a tighter skin speeds up faster by the same factor in every mode
        for (let s = 0; s < steps; s++) { if (s) { S = 0; for (let j = 0; j < N; j++) S += k2[j] * x[j] * x[j]; S *= B; } const p = S * h; for (let j = 0; j < N; j++) { const u = x[j], v = y[j] + p * pull[j] * u, c = co[j], q = si[j]; x[j] = c * u - q * v; y[j] = q * u + c * v; } }
      }
      tension = most; if (steps > 1 && (t & 4095) < n) pace();
    } else if (!quiet) {
      tension = 0;
      for (let j = 0; j < N; j++) {
        const lr = a[0][j], li = a[1][j], rr = a[2][j], ri = a[3][j], c = co[j], s = si[j]; let u = x[j], v = y[j]; if (u * u + v * v < 1e-22) { x[j] = y[j] = 0; continue; }
        for (let i = 0; i < n; i++) { L[i] += lr * u - li * v; R[i] += rr * u - ri * v; const z = c * u - s * v; v = s * u + c * v; u = z; } x[j] = u; y[j] = v;
      }
    }
    if (!quiet) {
      if (fading > 0) { const from = fading / (0.03 * sr), to = Math.max(0, fading - n) / (0.03 * sr); for (let i = 0; i < n; i++) { const k = from + (to - from) * i / n; L[i] *= k; R[i] *= k; } fading -= n; if (fading <= 0) { x.fill(0); y.fill(0); } }
      let e = 0; for (let i = 0; i < n; i++) e = Math.max(e, Math.abs(L[i]), Math.abs(R[i])); if (!(e < 1e9)) { x.fill(0); y.fill(0); L.fill(0); R.fill(0); e = 0; }   // also catches NaN
      let q = 0; for (let j = 0; j < N; j++) q = Math.max(q, x[j] * x[j] + y[j] * y[j]); if (q < 1e-20) quiet = true;
    }
    for (let i = 0; i < n; i++) {
      now.vol += (set.vol - now.vol) * eVol; gain += (heading - gain) * eVol; now.on += (set.on - now.on) * eOn; const l = L[i] * gain * now.vol * now.on, r = R[i] * gain * now.vol * now.on;
      // The limiter looks D samples ahead, takes the lowest gain needed in that stretch and averages it.
      const peak = Math.max(Math.abs(l), Math.abs(r)), need = peak > CEILING ? CEILING / peak : 1;
      while (tail > head && qv[(tail - 1) % Q] >= need) tail--; qv[tail % Q] = need; qi[tail % Q] = t; tail++; while (qi[head % Q] < t - D) head++;
      rel = Math.min(qv[head % Q], rel + (1 - rel) * release); const k = t % (D + 1), d = t % D; sum += rel - avg[k]; avg[k] = rel;
      const f = sum / (D + 1), lo = dl[d], ro = dr[d]; dl[d] = l; dr[d] = r; t++; L[i] = Math.max(-CEILING, Math.min(CEILING, lo * f)); R[i] = Math.max(-CEILING, Math.min(CEILING, ro * f));
    }
  }
  return { msg, render, CEILING, state: () => ({ x, y, w, steps, quiet, tension, N }) };
}
if (typeof window !== 'undefined') window.W2.makeRingEngine = makeRingEngine;
if (typeof module !== 'undefined') module.exports = makeRingEngine;
