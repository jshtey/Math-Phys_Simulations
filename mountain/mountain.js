/* mountain.js: the terrain engine of the mountain simulator. No page code, no libraries.
   Works in a page (<script src>), in a Web Worker (importScripts) and in Node (require).

     const m = new Mountain({ n: 256, cell: 250, seed: 7, shape: 'belt' });
     m.set({ uplift: 1, rain: 1.5, temp: 12, hardness: 1, windFrom: 270 });
     m.step(10000);                     // 10,000 years
     m.z      Float32Array  height of the rock, meters, row by row from the north-west corner
     m.ice    Float32Array  ice thickness, meters
     m.rainfall, m.flow, m.lake   meters/year, m3/year, meters of standing water
     m.heightAt(x, y)       meters east and south of the north-west corner, smooth between cells
     m.save() / Mountain.terrain(saved)  a small JSON object for other sims, and the way back

   UNITS: meters, years, degrees C. Every law names its source. */
(function (root) {
'use strict';

const SWEEPS = 6, OVER = 1.6;    // ice solver: sweeps per step, and over-relaxation
const YEAR = 365.25 * 86400, RHO = 910, G = 9.81;
const C = {
  m: 0.5,                 // stream power: dz/dt = U - K Q^m S^n, n = 1. Chosen: m/n = 0.5 is the most used value, inside the 0.35 to 0.6 of Whipple & Tucker (1999); n itself is not settled
  K: 1.3e-6,               // reference erodibility, 1/yr at 1 m of rain a year (chosen inside the published spread)
  Kd: 0.01,               // hillslope creep, m2/yr (chosen; field values run from 0.0012 to 0.023: Gabet et al., hilltop curvature study)
  Sc: 0.7,                // steepest slope rock can hold: tan 35 deg (chosen, no single source: real rock slopes hold more or less)
  A: 2.4e-24 * YEAR,      // Glen's flow law, n = 3, 1/(Pa3 yr) (Cuffey & Paterson 2010)
  fs: 5.7e-20 * YEAR,     // sliding, m2/(Pa3 yr) (Oerlemans 1997)
  kc: 1000,               // valley-wall drag, m (Headley & Ehlers 2014, table 1, who credit Braun et al. 1999 and Egholm et al. 2011). Formula: Herman & Braun 2008, eq. 5, whose own value is 100 km
  Kg: 2.7e-7, l: 2.02,    // glacial erosion = Kg * sliding speed ^ l, m/yr (Herman et al. 2015, as quoted by later Alps work)
  climb: 1.5,             // steepest climb out of a hollow, as a multiple of the ice surface slope (Alley et al. 2003)
  uFlow: 1000,            // fastest ice, m/yr (choice: keeps thick ice from ringing, does not touch settled glaciers)
  uMax: 200,              // sliding speed used for carving is held to this, m/yr (choice: shallow ice runs away on steep steps)
  lapse: 0.0065,          // cooling with height, C/m
  season: 8, sigma: 5,    // half the summer-winter swing, and day to day scatter, C (choices)
  ddSnow: 0.003 * 1000 / RHO, ddIce: 0.008 * 1000 / RHO,  // m of ice per degree-day (Ritz, EISMINT; PISM defaults)
  // Smith & Barstad (2004) rain. tau, Nm, Cw: example values of the open orographic-precipitation package. Hw: PISM's default. wind 15 m/s: chosen (the package's example has 10)
  wind: 15, tau: 1000, Nm: 0.005, Hw: 2500, Cw: 7.4e-3 * 6.5 / 5.8,
  stormRain: 4,           // mm/h that falls far from the mountains while it rains (choice)
  minRain: 0.1,           // the driest place still gets this share of the background rain (choice)
  settle: [12, 8, 10, 50], // solver steps at first, steps after each round of carving, years per step, deepest cut in one round (m)
  iceOnLand: 5            // rivers do not cut under ice thicker than this, m (choice)
};

/* ---------- random numbers ---------- */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Smooth random field, about -1 to 1: `first` bumps across the map, then halved in size `octaves` times
function noise(n, rand, first, octaves, gain) {
  const out = new Float32Array(n * n); let amp = 1, norm = 0;
  for (let o = 0, f = first; o < octaves; o++, f *= 2, amp *= gain) {
    const w = f + 2, g = new Float32Array(w * w); for (let i = 0; i < g.length; i++) g[i] = rand() * 2 - 1;
    norm += amp * amp;
    for (let y = 0; y < n; y++) { const v = y / n * f, j = v | 0, b = v - j, tb = b * b * (3 - 2 * b);
      for (let x = 0; x < n; x++) { const u = x / n * f, i = u | 0, a = u - i, ta = a * a * (3 - 2 * a), p = j * w + i;
        out[y * n + x] += amp * ((g[p] * (1 - ta) + g[p + 1] * ta) * (1 - tb) + (g[p + w] * (1 - ta) + g[p + w + 1] * ta) * tb); } }
  }
  const s = 1.6 / Math.sqrt(norm); for (let i = 0; i < out.length; i++) out[i] *= s;
  return out;
}

/* ---------- where the ground rises: a pattern from 0 to 1. These shapes are choices, not tectonics ---------- */
const SHAPES = ['belt', 'block', 'twin', 'dome'];
function upliftPattern(n, shape, rand) {
  const u = new Float32Array(n * n), th = rand() * Math.PI, c = Math.cos(th), s = Math.sin(th);
  const w = 0.17 + 0.09 * rand(), len = 0.36 + 0.1 * rand(), flip = rand() < 0.5 ? -1 : 1;
  const ph = rand() * 6.28, bend = 0.03 + 0.05 * rand(), off = 0.13 + 0.05 * rand(), slip = (rand() - 0.5) * 0.3;
  const wob = noise(n, rand, 3, 2, 0.5), g = x => Math.exp(-x * x);
  const edge = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X = x / (n - 1) - 0.5, Y = y / (n - 1) - 0.5, i = y * n + x;
    const a = X * c + Y * s, b = (-X * s + Y * c) * flip + bend * Math.sin(a * 7 + ph) + 0.03 * wob[i];
    const ends = edge((len + 0.12 - Math.abs(a)) / 0.2);
    let v;
    if (shape === 'dome') v = g(Math.hypot(a, b * 1.15) / 0.3);
    else if (shape === 'block') { const t = (b + 0.32) / 0.5; v = t <= 0 ? 0 : t < 1 ? t * ends : ends * edge(1 - (b - 0.18) / 0.03); }
    else if (shape === 'twin') { const e2 = edge((len + 0.12 - Math.abs(a - slip)) / 0.2);
      v = Math.max(g((b - off) / (w * 0.55)) * ends, 0.85 * g((b + off) / (w * 0.5)) * e2); }
    else v = g(b / w) * ends;
    const m = Math.min(x, y, n - 1 - x, n - 1 - y) / (n - 1);
    u[i] = v * edge(m / 0.08);
  }
  let top = 0; for (const v of u) if (v > top) top = v;
  for (let i = 0; i < u.length; i++) u[i] /= top;
  return u;
}

/* ---------- water finds its way ----------
   Priority flood (Barnes, Lehman & Mulla 2014): start at the map's edge and always take the lowest cell next, so a
   hollow fills until it spills. The order the cells are taken in runs from every river mouth upstream.
   Each cell sends its water to the steepest lower neighbor; inside a filled hollow, toward the spill point. */
class Router {
  constructor(n, cell) {
    const N = n * n; this.n = n; this.cell = cell;
    this.order = new Int32Array(N); this.to = new Int32Array(N); this.dist = new Float32Array(N);
    this.level = new Float32Array(N); this.seen = new Uint8Array(N);
    this.heap = new Int32Array(N); this.key = new Float32Array(N);
    this.step8 = [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1];
    this.far8 = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2].map(d => d * cell);
  }
  run(s) {
    const { n, order, to, dist, level, seen, heap, key, step8, far8 } = this, N = n * n;
    let size = 0, count = 0;
    const push = (i, k) => { let p = size++; while (p > 0) { const q = (p - 1) >> 1; if (key[q] <= k) break; key[p] = key[q]; heap[p] = heap[q]; p = q; } key[p] = k; heap[p] = i; };
    const pop = () => { const top = heap[0], k = key[--size], i = heap[size]; let p = 0;
      for (;;) { let q = 2 * p + 1; if (q >= size) break; if (q + 1 < size && key[q + 1] < key[q]) q++; if (key[q] >= k) break; key[p] = key[q]; heap[p] = heap[q]; p = q; }
      key[p] = k; heap[p] = i; return top; };
    seen.fill(0);
    for (let k = 0; k < n; k++) for (const i of [k, N - n + k, k * n, k * n + n - 1]) if (!seen[i]) { seen[i] = 1; level[i] = s[i]; to[i] = i; dist[i] = 1; push(i, s[i]); }
    while (size) {
      const i = pop(); order[count++] = i;
      const x = i % n, edge = x === 0 || x === n - 1 || i < n || i >= N - n;
      if (!edge && s[i] >= level[i]) {              // dry ground: steepest way down over the water surface
        let best = 0; for (let k = 0; k < 8; k++) { const j = i + step8[k]; if (seen[j] === 2) { const g = (s[i] - level[j]) / far8[k]; if (g > best) { best = g; to[i] = j; dist[i] = far8[k]; } } }
      }
      seen[i] = 2;
      for (let k = 0; k < 8; k++) { const j = i + step8[k];
        if (j < 0 || j >= N || (x === 0 && (j % n) === n - 1) || (x === n - 1 && (j % n) === 0) || seen[j]) continue;
        seen[j] = 1; to[j] = i; dist[j] = far8[k]; level[j] = Math.max(s[j], level[i]); push(j, level[j]); }
    }
  }
  // Add up what falls upstream of every cell. amount: meters per year in each cell
  collect(amount, out) {
    const { order, to, cell } = this, a = cell * cell;
    for (let i = 0; i < out.length; i++) out[i] = amount[i] * a;
    for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; if (to[i] !== i) out[to[i]] += out[i]; }
  }
}

/* ---------- Fourier transform for the rain, size a power of 2 ---------- */
function fft(re, im, n, off, stride, inv) {
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b;
    if (i < j) { const p = off + i * stride, q = off + j * stride; let t = re[p]; re[p] = re[q]; re[q] = t; t = im[p]; im[p] = im[q]; im[q] = t; } }
  for (let L = 2; L <= n; L <<= 1) { const a = (inv ? 2 : -2) * Math.PI / L, h = L >> 1;
    for (let k = 0; k < h; k++) { const wr = Math.cos(a * k), wi = Math.sin(a * k);
      for (let i = k; i < n; i += L) { const p = off + i * stride, q = p + h * stride, xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr;
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } } }
}
/* Smith & Barstad (2004), "A linear theory of orographic precipitation":
   P(k,l) = Cw i s h(k,l) / [(1 - i m Hw)(1 + i s tau)(1 + i s tau)], s = U k + V l, m = vertical wavenumber.
   h: heights on a w x w grid with spacing d. Returns mm per hour while the storm wind blows, before the cut at zero. */
function stormRain(h, w, d, windFrom, c) {
  c = c || C;
  const M = 2 * w, re = new Float64Array(M * M), im = new Float64Array(M * M);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) re[y * M + x] = h[y * w + x];
  for (let y = 0; y < M; y++) fft(re, im, M, y * M, 1, false);
  for (let x = 0; x < M; x++) fft(re, im, M, x, M, false);
  const a = windFrom * Math.PI / 180, U = -Math.sin(a) * c.wind, V = Math.cos(a) * c.wind;   // y runs south
  const f = q => 2 * Math.PI * (q < M / 2 ? q : q - M) / (M * d);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const p = y * M + x, k = f(x), l = f(y), s = U * k + V * l;
    if (Math.abs(s) < 1e-12) { re[p] = im[p] = 0; continue; }
    // over long hills the air makes waves (mm); over short ones, under about 19 km at 15 m/s, the lift only fades with height, so 1 - i m Hw is the plain number `fade`
    const mq = (c.Nm * c.Nm - s * s) / (s * s) * (k * k + l * l), mm = mq > 0 ? Math.sign(s) * Math.sqrt(mq) : 0, fade = mq < 0 ? 1 + c.Hw * Math.sqrt(-mq) : 1;
    let nr = -im[p] * c.Cw * s / fade, ni = re[p] * c.Cw * s / fade;                // times Cw i s
    for (const q of [-mm * c.Hw, s * c.tau, s * c.tau]) { const e = 1 + q * q, r = (nr + ni * q) / e; ni = (ni - nr * q) / e; nr = r; }
    re[p] = nr; im[p] = ni;
  }
  for (let y = 0; y < M; y++) fft(re, im, M, y * M, 1, true);
  for (let x = 0; x < M; x++) fft(re, im, M, x, M, true);
  const out = new Float32Array(w * w), k = 3600 / (M * M);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) out[y * w + x] = re[y * M + x] * k;
  return out;
}

/* ---------- snow and melt over one year, by yearly mean temperature ----------
   Degree-days: the year is a cosine with day to day scatter around it. Snow below 0 C, a mix up to 2 C (as in PISM). */
const TMIN = -50, TSTEP = 0.1, TN = 1001;
const snowShare = new Float32Array(TN), degreeDays = new Float32Array(TN);
for (let i = 0; i < TN; i++) { const T = TMIN + i * TSTEP; let s = 0, p = 0, W = 0;
  for (let d = 0; d < 24; d++) for (let q = -16; q <= 16; q++) { const e = q / 5, w = Math.exp(-e * e / 2);
    const t = T - C.season * Math.cos((d + 0.5) / 24 * 2 * Math.PI) + C.sigma * e; W += w; s += w * Math.min(1, Math.max(0, 1 - t / 2)); p += w * Math.max(0, t); }
  snowShare[i] = s / W; degreeDays[i] = p / W * 365.25; }
// Meters of ice gained or lost in a year
function balance(T, rain) {
  const f = Math.min(TN - 1.001, Math.max(0, (T - TMIN) / TSTEP)), i = f | 0, a = f - i;
  const snow = rain * (snowShare[i] * (1 - a) + snowShare[i + 1] * a) * 1000 / RHO, dd = degreeDays[i] * (1 - a) + degreeDays[i + 1] * a;
  const melt = dd * C.ddSnow; return melt <= snow ? snow - melt : -(dd - snow / C.ddSnow) * C.ddIce;
}

/* ---------- ice: shallow ice approximation with sliding ----------
   Face flux scheme with the upstream thickness (Mahaffy 1976; Jarosch, Schoof & Anslow 2013, as in OGGM), which
   keeps every drop of ice on steep ground. beta slows ice in tight valleys: 1 / (1 + kc * bend of the bed across the flow). */
class Ice {
  constructor(n, cell, c) { const N = n * n; this.n = n; this.cell = cell; this.c = Object.assign({}, C, c);
    this.qx = new Float32Array(N); this.qy = new Float32Array(N); this.sx = new Float32Array(N); this.sy = new Float32Array(N);
    this.dx = new Float32Array(N); this.dy = new Float32Array(N);
    this.b = new Float32Array(N); this.beta = new Float32Array(N).fill(1); this.slide = new Float32Array(N); this.s = new Float32Array(N);
    this.lo = new Int32Array(n); this.hi = new Int32Array(n); this.lo2 = new Int32Array(n); this.hi2 = new Int32Array(n); }
  // First and last cell of each row worth working on, four cells wider than the ice and the snowfields
  spans(H) { const { n, b, lo, hi, lo2, hi2 } = this; let any = false;
    for (let y = 0; y < n; y++) { let a = n, z = -1; for (let x = 0, i = y * n; x < n; x++, i++) if (H[i] > 0 || b[i] > 0) { if (a === n) a = x; z = x; } lo2[y] = a; hi2[y] = z; if (z >= 0) any = true; }
    for (let y = 0; y < n; y++) { let a = n, z = -1; for (let k = Math.max(0, y - 4); k <= Math.min(n - 1, y + 4); k++) { if (lo2[k] < a) a = lo2[k]; if (hi2[k] > z) z = hi2[k]; }
      lo[y] = z < 0 ? 1 : Math.max(1, a - 4); hi[y] = z < 0 ? 0 : Math.min(n - 2, z + 4); }
    return any; }
  climate(z, H, rain, temp, near) { const { b, c, n, lo, hi } = this; if (near) { for (let y = 1; y < n - 1; y++) for (let x = lo[y], i = y * n + x; x <= hi[y]; x++, i++) b[i] = balance(temp - c.lapse * (z[i] + H[i]), rain[i]); return; } for (let i = 0; i < b.length; i++) b[i] = balance(temp - c.lapse * (z[i] + H[i]), rain[i]); }
  // How much the valley walls hold the ice back, from the bend of the bed across the direction of flow
  walls(z) { const { n, cell, beta, qx, qy, lo, hi, c } = this, w = 1 / (cell * cell);
    for (let y = 1; y < n - 1; y++) for (let x = lo[y], i = y * n + x; x <= hi[y]; x++, i++) {
      const u = qx[i] + qx[i - 1], v = qy[i] + qy[i - n], q = u * u + v * v; if (!(q > 0)) { beta[i] = 1; continue; }
      const xx = (z[i + 1] - 2 * z[i] + z[i - 1]) * w, yy = (z[i + n] - 2 * z[i] + z[i - n]) * w, xy = (z[i + n + 1] - z[i + n - 1] - z[i - n + 1] + z[i - n - 1]) * w / 4;
      const k = (xx * v * v - 2 * xy * u * v + yy * u * u) / q; beta[i] = k > 0 ? 1 / (1 + c.kc * k) : 1; } }
  // Fluxes through the east and south face of every cell in the spans, m2/yr (qx, qy), and sliding speeds there (sx, sy), m/yr. Returns the largest D
  flux(z, H) {
    const { n, cell, qx, qy, sx, sy, dx, dy, s, beta, lo, hi, c } = this, R = Math.pow(RHO * G, 3), Fd = 0.4 * c.A * R, Fs = c.fs * R, w = 1 / cell; let top = 0;
    for (let i = 0; i < s.length; i++) s[i] = z[i] + H[i];
    for (let y = 0; y < n - 1; y++) for (let x = Math.max(0, Math.min(lo[y], lo[y + 1]) - 1), e = Math.min(n - 2, Math.max(hi[y], hi[y + 1])), i = y * n + x; x <= e; x++, i++) {
      const h = H[i], si = s[i], hE = H[i + 1], hS = H[i + n];
      if (y > 0 && (h > 0 || hE > 0)) { const g = (s[i + 1] - si) * w, t = (s[i + n] + s[i + n + 1] - s[i - n] - s[i - n + 1]) * w / 4, up = g > 0 ? hE : h, av = (h + hE) / 2, k = up * (g * g + t * t) * av * av * (beta[i] + beta[i + 1]) / 2;
        let ds = k * Fs, d = ds + k * Fd * av * av; const m = up * c.uFlow, q = d * Math.abs(g); if (q > m) { ds *= m / q; d *= m / q; } dx[i] = d; qx[i] = -d * g; sx[i] = -ds * g / (up || 1); if (d > top) top = d; } else { dx[i] = 0; qx[i] = 0; sx[i] = 0; }
      if (x > 0 && (h > 0 || hS > 0)) { const g = (s[i + n] - si) * w, t = (s[i + 1] + s[i + n + 1] - s[i - 1] - s[i + n - 1]) * w / 4, up = g > 0 ? hS : h, av = (h + hS) / 2, k = up * (g * g + t * t) * av * av * (beta[i] + beta[i + n]) / 2;
        let ds = k * Fs, d = ds + k * Fd * av * av; const m = up * c.uFlow, q = d * Math.abs(g); if (q > m) { ds *= m / q; d *= m / q; } dy[i] = d; qy[i] = -d * g; sy[i] = -ds * g / (up || 1); if (d > top) top = d; } else { dy[i] = 0; qy[i] = 0; sy[i] = 0; }
    } return top; }
  // True time: one shared step for every cell (used by the tests)
  advance(z, H, years) { let left = years, steps = 0; const { n, cell, qx, qy, b, lo, hi } = this;
    while (left > 1e-9) { if (steps % 4 === 0 && !this.spans(H)) return steps; const D = this.flux(z, H), dt = Math.min(left, D > 0 ? 0.124 * cell * cell / D : left, 5); left -= dt; steps++;
      for (let y = 1; y < n - 1; y++) for (let x = lo[y], i = y * n + x; x <= hi[y]; x++, i++) H[i] = Math.max(0, H[i] + dt * (b[i] - (qx[i] - qx[i - 1] + qy[i] - qy[i - n]) / cell)); }
    return steps; }
  /* Long steps for the slow story: each step solves the same flux balance backwards in time (Gauss-Seidel sweeps, ice
     never below zero). The flow is so steep a function of slope that a plain solve swings back and forth, so the
     conductance D moves a third of the way at a time: for a cubic law that cancels the swing. */
  settle(z, H, rain, temp, steps, dt) { const { n, cell, b, lo, hi, s, beta } = this, w = 1 / (cell * cell), N = n * n;
    const kx = this.kx || (this.kx = new Float32Array(N)), ky = this.ky || (this.ky = new Float32Array(N)); kx.fill(0); ky.fill(0); this.dx.fill(0); this.dy.fill(0); this.qx.fill(0); this.qy.fill(0); this.sx.fill(0); this.sy.fill(0);
    const full = dt, end = steps * dt; let year = 0;
    for (let r = 0; year < end - 1e-6 && r < steps * 4; r++) {        // hard spots may need shorter steps; after four times the work, stop there
      if (r % 5 === 0) this.climate(z, H, rain, temp, r > 0);
      if (!this.spans(H)) return false;
      if (this.c.kc > 0 && r % 5 === 0) this.walls(z); 
      this.flux(z, H); const { dx, dy } = this;
      for (let y = 0; y < n - 1; y++) for (let x = Math.max(0, Math.min(lo[y], lo[y + 1]) - 1), e = Math.min(n - 2, Math.max(hi[y], hi[y + 1])), i = y * n + x; x <= e; x++, i++) { kx[i] = dx[i] > 0 ? kx[i] + (dx[i] - kx[i]) / 3 : 0; ky[i] = dy[i] > 0 ? ky[i] + (dy[i] - ky[i]) / 3 : 0; }
      const old = this.old || (this.old = new Float32Array(N)); old.set(H); const f = dt * w;
      for (let g = 0; g < SWEEPS; g++) { const back = g & 1, d = back ? -1 : 1;
        for (let k = 1; k < n - 1; k++) { const y = back ? n - 1 - k : k; let i = y * n + (back ? hi[y] : lo[y]);
          for (let m = hi[y] - lo[y]; m >= 0; m--, i += d) {
            const e = kx[i], w0 = kx[i - 1], q0 = ky[i], u = ky[i - n], sum = e + w0 + q0 + u; if (sum === 0 && b[i] <= 0 && H[i] === 0) continue;
            const v = (old[i] + dt * b[i] + f * (e * s[i + 1] + w0 * s[i - 1] + q0 * s[i + n] + u * s[i - n] - sum * z[i])) / (1 + f * sum), o = H[i] + OVER * (v - H[i]); H[i] = o > 0 ? o : 0; s[i] = z[i] + H[i]; } } }
      this.exact(z, H, old, dt, f);
      const top = this.pour(z, H, old, dt, dt > 0.02 ? 60 : 1e9);
      if (top < 0) { H.set(old); dt /= 3; continue; }                  // the move and the solve disagree: again, with a shorter step
      year += dt; dt = Math.min(full, end - year, dt * 1.5); if (dt <= 0) break; }
    this.done = year / end;                                            // 1 when the ice got all its years
    this.spans(H); this.flux(z, H); return true; }
  /* The sweeps find which cells hold ice but are slow to agree over long glaciers. This finishes the same equations on those cells
     by conjugate gradients, until every cell balances to 1 m of ice. Without it, one hard spot could hold up all the ice. */
  exact(z, H, old, dt, f) { const { n, b, lo, hi, s, kx, ky } = this, N = n * n, [r, p, q, D, x] = this.cg || (this.cg = [0, 1, 2, 3, 4].map(() => new Float64Array(N))), list = this.live || (this.live = new Int32Array(N));
    for (let round = 0; round < 3; round++) { let m = 0, rz = 0, neg = 0; p.fill(0); x.fill(0);
      for (let y = 1; y < n - 1; y++) for (let c = lo[y], i = y * n + c; c <= hi[y]; c++, i++) if (H[i] > 0) { x[i] = H[i]; list[m++] = i; } if (!m) return;
      for (let k = 0; k < m; k++) { const i = list[k], e = f * kx[i], w = f * kx[i - 1], d = f * ky[i], u = f * ky[i - n]; D[i] = 1 + e + w + d + u;
        r[i] = old[i] + dt * b[i] + e * (z[i + 1] + x[i + 1]) + w * (z[i - 1] + x[i - 1]) + d * (z[i + n] + x[i + n]) + u * (z[i - n] + x[i - n]) - (D[i] - 1) * z[i] - D[i] * x[i]; }
      for (let k = 0; k < m; k++) { const i = list[k]; p[i] = r[i] / D[i]; rz += r[i] * p[i]; }
      for (let it = 0; it < 200 && rz > 0; it++) { let pq = 0, big = 0, nz = 0;
        for (let k = 0; k < m; k++) { const i = list[k]; pq += p[i] * (q[i] = D[i] * p[i] - f * (kx[i] * p[i + 1] + kx[i - 1] * p[i - 1] + ky[i] * p[i + n] + ky[i - n] * p[i - n])); } if (!(pq > 0)) break;
        const a = rz / pq; for (let k = 0; k < m; k++) { const i = list[k]; x[i] += a * p[i]; const v = r[i] -= a * q[i]; if (Math.abs(v) > big) big = Math.abs(v); nz += v * v / D[i]; } if (big < 1) break;
        const g = nz / rz; rz = nz; for (let k = 0; k < m; k++) { const i = list[k]; p[i] = r[i] / D[i] + g * p[i]; } }
      for (let k = 0; k < m; k++) { const i = list[k]; if (x[i] < 0) neg++; H[i] = Math.max(0, x[i]); s[i] = z[i] + H[i]; } if (!neg) return; } }
  /* The result above is only used for the surface slopes. The ice itself is moved here,
     from the highest cell to the lowest: each cell gets its snow and what flowed in, and hands on no more than it has.
     No ice is made or lost except by snow and melt, which are counted. */
  pour(z, H, old, dt, limit) { const { n, b, s, kx, ky, lo, hi, cell } = this, f = dt / (cell * cell), N = n * n;
    const come = this.come || (this.come = new Float32Array(N)), next = this.next || (this.next = new Float32Array(N)), list = this.list || (this.list = new Int32Array(N)), q = this.sorted || (this.sorted = new Int32Array(N)), bin = this.bin || (this.bin = new Int32Array(65537)); let m = 0, snow = 0, melt = 0;
    for (let y = 1; y < n - 1; y++) for (let x = lo[y], i = y * n + x; x <= hi[y]; x++, i++) { come[i] = 0; if (old[i] > 0 || b[i] > 0 || H[i] > 0 || kx[i] || kx[i - 1] || ky[i] || ky[i - n]) list[m++] = i; }
    // counting sort by surface height, highest first, in quarter-meter bins
    const slot = i => Math.max(0, Math.min(65535, (12000 - s[i]) * 4 | 0)); bin.fill(0); for (let k = 0; k < m; k++) bin[slot(list[k]) + 1]++; for (let k = 1; k < 65537; k++) bin[k] += bin[k - 1]; for (let k = 0; k < m; k++) q[bin[slot(list[k])]++] = list[k];
    for (let k = 0; k < m; k++) next[q[k]] = -1;                      // -1: not visited yet
    for (let k = 0; k < m; k++) { const i = q[k], si = s[i]; let have = old[i] + come[i], g = dt * b[i]; if (g > 0) snow += g; else { g = -Math.min(have, -g); melt -= g; } have += g;
      if (!(have > 0)) { next[i] = 0; continue; }
      const e = Math.max(0, f * kx[i] * (si - s[i + 1])), w = Math.max(0, f * kx[i - 1] * (si - s[i - 1])), d = Math.max(0, f * ky[i] * (si - s[i + n])), u = Math.max(0, f * ky[i - n] * (si - s[i - n])), out = e + w + d + u, r = out > have ? have / out : 1;
      next[i] = out > have ? 0 : have - out; if (next[i] - H[i] > limit) return -1;
      if (e) { if (next[i + 1] >= 0) next[i + 1] += e * r; else come[i + 1] += e * r; } if (w) { if (next[i - 1] >= 0) next[i - 1] += w * r; else come[i - 1] += w * r; }
      if (d) { if (next[i + n] >= 0) next[i + n] += d * r; else come[i + n] += d * r; } if (u) { if (next[i - n] >= 0) next[i - n] += u * r; else come[i - n] += u * r; } }
    for (let k = 0; k < m; k++) { H[q[k]] = next[q[k]]; }
    this.snow = (this.snow || 0) + snow; this.melt = (this.melt || 0) + melt; return 1; }
  /* Sliding speed in every cell, m/yr: the mean of the speeds through its faces. Where the bed ahead climbs more than
     1.5 times as steeply as the ice surface falls, meltwater and debris cannot get out and carving stops: beds of
     fast-eroding glaciers settle at that angle (Alley et al. 2003). Without it, hollows deepen for ever. */
  speeds(z, H) { const { n, slide, sx, sy, lo, hi, c } = this; slide.fill(0); let top = 0;
    for (let y = 1; y < n - 1; y++) for (let x = lo[y], i = y * n + x; x <= hi[y]; x++, i++) if (H[i] > 5) {
      const u = sx[i] + sx[i - 1], v = sy[i] + sy[i - n], w = Math.hypot(u, v); if (!(w > 0)) continue;
      const j = i + Math.round(u / w) + n * Math.round(v / w), rise = z[j] - z[i], drop = z[i] + H[i] - z[j] - H[j];
      if (rise > 0 && rise > c.climb * Math.max(0, drop)) continue;
      const q = w / 2; if (q > top) top = q; slide[i] = Math.min(q, c.uMax); }
    return top; }
}

/* ---------- the mountain range ---------- */
class Mountain {
  constructor(o) {
    o = Object.assign({ n: 256, cell: 250, seed: 1, shape: 'belt', uplift: 1, rain: 1.5, temp: 12, hardness: 1, windFrom: 270, bumps: 60, patches: 0.35 }, o);
    this.o = o; this.c = Object.assign({}, C, o.constants); const n = this.n = o.n, N = n * n; this.cell = o.cell; this.size = (n - 1) * o.cell; this.year = 0; this.seed = o.seed; this.shape = o.shape;
    this.set(o);
    const rand = rng(o.seed);
    this.pattern = o.pattern || upliftPattern(n, o.shape, rand);          // 0 to 1
    const bumps = noise(n, rand, 6, 5, 0.6), patch = noise(n, rand, 5, 3, 0.6);
    this.z = new Float32Array(N); this.soft = new Float32Array(N);        // soft: how easily each spot is cut, around 1
    for (let i = 0; i < N; i++) { const x = i % n, y = i / n | 0, e = Math.min(x, y, n - 1 - x, n - 1 - y); this.z[i] = e === 0 ? 0 : Math.max(0.1, o.bumps * (0.6 + 0.4 * bumps[i]) * Math.min(1, e * o.cell / 3000)) + rand() * 0.5; this.soft[i] = Math.exp(o.patches * patch[i]); if (!e) this.z[i] = 0; }
    this.ice = new Float32Array(N); this.rainfall = new Float32Array(N); this.flow = new Float32Array(N); this.lake = new Float32Array(N);
    this.cut = new Float32Array(N);                                       // total rock removed from each spot, m
    this.surface = new Float32Array(N); this.router = new Router(n, o.cell); this.glacier = new Ice(n, o.cell, this.c); this.water = new Float32Array(N); this.rainAge = 1e9;
    let v = 0; for (const q of this.z) v += q;
    this.books = { start: v, uplift: 0, river: 0, slide: 0, creep: 0, glacier: 0 };   // meters summed over cells
    this.rain(); this.drain();
  }
  // uplift mm/yr at the fastest spot; rain m/yr far from the mountains; temp C at sea level; hardness 1 = the reference rock; windFrom degrees, 270 = west
  set(p) { for (const k of ['uplift', 'rain', 'temp', 'hardness', 'windFrom']) if (p[k] !== undefined) { if (k === 'rain') this.rainRate = p.rain; else this[k] = p[k]; } this.rainAge = 1e9; return this; }

  rain() {
    const n = this.n, w = 64, f = (n - 1) / (w - 1), h = new Float32Array(w * w), r = Math.max(1, Math.round(f / 2));
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { let s = 0, k = 0; const X = Math.round(x * f), Y = Math.round(y * f);
      for (let b = Math.max(0, Y - r); b <= Math.min(n - 1, Y + r); b++) for (let a = Math.max(0, X - r); a <= Math.min(n - 1, X + r); a++) { s += this.z[b * n + a] + this.ice[b * n + a]; k++; } h[y * w + x] = s / k; }
    const p = this.o.flatRain ? new Float32Array(w * w) : stormRain(h, w, this.size / (w - 1), this.windFrom, this.c), R = this.rainRate, k = this.c.stormRain;
    for (let i = 0; i < p.length; i++) p[i] = R * Math.max(this.c.minRain, (k + p[i]) / k);   // hours of rain a year are fixed by R
    for (let y = 0; y < n; y++) { const v = Math.min(w - 1.001, y / f), j = v | 0, b = v - j; for (let x = 0; x < n; x++) { const u = Math.min(w - 1.001, x / f), i = u | 0, a = u - i, q = j * w + i;
      this.rainfall[y * n + x] = (p[q] * (1 - a) + p[q + 1] * a) * (1 - b) + (p[q + w] * (1 - a) + p[q + w + 1] * a) * b; } }
    this.rainAge = 0;
  }
  drain() { const { z, ice, surface, router, lake } = this; for (let i = 0; i < z.length; i++) surface[i] = z[i] + ice[i];
    router.run(surface); router.collect(this.rainfall, this.flow); for (let i = 0; i < z.length; i++) lake[i] = router.level[i] - surface[i]; }

  /* Lift the ground, then cut it with rivers: dz/dt = U - K Q^m S, solved backwards in time from the river mouths up
     (Braun & Willett 2013), so any step size is stable. Lakes and ice are left uncut. */
  rivers(dt) {
    const { n, z, ice, flow, soft, water, pattern, router, books, cut } = this, { order, to, dist } = router, K = this.c.K / this.hardness * dt, U = this.uplift * 1e-3 * dt, m = this.c.m, half = m === 0.5; let up = 0, gone = 0;
    for (let k = 0; k < order.length; k++) { const i = order[k], r = to[i];
      if (r === i) { water[i] = z[i]; continue; }
      const u = U * pattern[i], z0 = z[i] + u, w = water[r]; up += u; let v = z0;
      if (ice[i] <= this.c.iceOnLand && z0 > w) { const f = K * soft[i] * (half ? Math.sqrt(flow[i]) : Math.pow(flow[i], m)) / dist[i]; v = (z0 + f * w) / (1 + f); gone += z0 - v; cut[i] += z0 - v; }
      z[i] = v; water[i] = Math.max(w, v + ice[i]); }
    books.uplift += up; books.river += gone; }

  // Slopes steeper than rock can hold fall down to the limit at once. Rivers carry the debris off the map.
  slides() { const { n, z, cut } = this, a = this.c.Sc * this.cell, d = a * Math.SQRT2; let gone = 0;
    for (let turn = 0, moved = true; moved && turn < 4; turn++) { moved = false;
      for (let y = 1; y < n - 1; y++) for (let x = 1, i = y * n + 1; x < n - 1; x++, i++) { const t = Math.min(z[i - 1] + a, z[i - n] + a, z[i - n - 1] + d, z[i - n + 1] + d); if (z[i] > t) { const q = z[i] - t; gone += q; cut[i] += q; z[i] = t; if (q > 0.01) moved = true; } }
      for (let y = n - 2; y > 0; y--) for (let x = n - 2, i = y * n + x; x > 0; x--, i--) { const t = Math.min(z[i + 1] + a, z[i + n] + a, z[i + n + 1] + d, z[i + n - 1] + d); if (z[i] > t) { const q = z[i] - t; gone += q; cut[i] += q; z[i] = t; if (q > 0.01) moved = true; } } }
    this.books.slide += gone; }

  // Creep: dz/dt = Kd * laplacian(z). What leaves over the map's edge is counted. Ice-covered ground does not creep
  creep(dt) { const { n, z, ice, water: t } = this, f = this.c.Kd * dt / (this.cell * this.cell), parts = Math.max(1, Math.ceil(f / 0.2)), q = f / parts, lim = this.c.iceOnLand; let out = 0;
    for (let p = 0; p < parts; p++) { t.set(z);
      for (let y = 1; y < n - 1; y++) for (let x = 1, i = y * n + 1; x < n - 1; x++, i++) { if (ice[i] > lim) continue; let d = 0; for (const j of [i - 1, i + 1, i - n, i + n]) if (ice[j] <= lim) d += t[j] - t[i]; z[i] = t[i] + q * d; out -= q * d; } }
    this.books.creep += out; }

  // Glaciers settle to the climate far faster than they carve, so let the ice settle, then cut the bed at that sliding speed
  glaciers(dt) { const { z, ice, glacier: g, books, cut } = this; this.iceMax = 0; let left = dt, gone = 0, go = 0;
    while (left > 0) { if (!g.settle(z, ice, this.rainfall, this.temp, go ? this.c.settle[1] : this.c.settle[0], this.c.settle[2])) break; const v = this.topSlide = g.speeds(z, ice), part = Math.min(left, this.c.settle[3] / Math.max(1e-9, this.c.Kg * Math.min(v, this.c.uMax) ** this.c.l));
      const f = this.c.Kg * part, s = g.slide; for (let i = 0; i < z.length; i++) if (s[i] > 0) { const d = f * (this.c.l === 1 ? s[i] : s[i] ** this.c.l); z[i] -= d; cut[i] += d; gone += d; }
      left -= part; go++; }
    books.glacier += gone; }

  step(dt) {
    if ((this.rainAge += dt) > 50000) this.rain();
    this.drain(); this.rivers(dt); this.glaciers(dt); this.creep(dt); this.slides(); this.year += dt; return this; }

  /* ---------- reading the terrain ---------- */
  heightAt(x, y, what) { return sample(what || this.z, this.n, this.cell, x, y); }
  temperatureAt(x, y) { return this.temp - this.c.lapse * (this.heightAt(x, y) + this.heightAt(x, y, this.ice)); }
  // Height where a year's snow and melt balance, for the background rain. null if above 9 km
  snowline(rain) { const f = h => balance(this.temp - this.c.lapse * h, rain || this.rainRate); if (f(0) > 0) return 0; if (f(9000) < 0) return null; let a = 0, b = 9000; while (b - a > 1) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m; } return b; }
  // Rock books in km3: risen = left + gone. gap is the rounding error as a share of the rock that rose
  budget() { const k = this.cell * this.cell / 1e9, b = this.books; let v = 0; for (const q of this.z) v += q;
    const gone = b.river + b.slide + b.creep + b.glacier; return { uplift: b.uplift * k, start: b.start * k, left: v * k, river: b.river * k, slide: b.slide * k, creep: b.creep * k, glacier: b.glacier * k, gap: (b.start + b.uplift - gone - v) / Math.max(1, b.uplift) }; }
  /* A small picture of the moment for drawing and for the time slider: whole numbers, 11 bytes a cell.
     z = v / 5 - 1000 m, ice and lake = v / 5 m, cut = v m, flow = exp(v / 10) - 1 m3/yr, rain = v / 20 m/yr, way = neighbor 0-7 the water goes to, 8 for none */
  frame() { this.drain(); const N = this.z.length, u = () => new Uint16Array(N), b = () => new Uint8Array(N), f = { year: this.year, temp: this.temp, z: u(), ice: u(), lake: u(), cut: u(), flow: b(), rain: b(), way: b() }, R = this.router;
    const code = new Map(R.step8.map((d, k) => [d, k])); let peak = 0, iced = 0, inside = 0;
    for (let i = 0; i < N; i++) { f.z[i] = Math.max(0, (this.z[i] + 1000) * 5 + 0.5); f.ice[i] = Math.min(65535, this.ice[i] * 5 + 0.5); f.lake[i] = Math.min(65535, this.lake[i] * 5 + 0.5); f.cut[i] = Math.min(65535, this.cut[i]);
      f.flow[i] = Math.min(255, 10 * Math.log(1 + this.flow[i])); f.rain[i] = Math.min(255, this.rainfall[i] * 20 + 0.5); f.way[i] = R.to[i] === i ? 8 : code.get(R.to[i] - i);
      if (this.z[i] + this.ice[i] > peak) peak = this.z[i] + this.ice[i]; if (this.pattern[i] > 0.05) { inside++; if (this.ice[i] > 5) iced++; } }
    f.peak = peak; f.iced = iced / Math.max(1, inside); f.snowline = this.snowline(); f.budget = this.budget(); return f; }
  save() { const pack = (a, scale, low = 0) => { const u = new Uint16Array(a.length); for (let i = 0; i < u.length; i++) u[i] = Math.max(0, Math.min(65535, Math.round((a[i] - low) / scale))); return b64(new Uint8Array(u.buffer)); };
    return { format: 'mountain-terrain', version: 1, n: this.n, cell: this.cell, year: this.year, seed: this.seed, shape: this.shape, uplift: this.uplift, rain: this.rainRate, temp: this.temp, hardness: this.hardness, windFrom: this.windFrom, lapse: this.c.lapse,
      units: 'uint16 little-endian, base64, row by row from the north-west; value * scale = meters, and z starts at -1000 m (rainfall: meters/year; flowLog: ln(1 + m3/year))', scale: { z: 0.2, ice: 0.2, lake: 0.2, rainfall: 0.001, flowLog: 0.001 },
      z: pack(this.z, 0.2, -1000), ice: pack(this.ice, 0.2), lake: pack(this.lake, 0.2), rainfall: pack(this.rainfall, 0.001), flowLog: pack(this.flow.map(q => Math.log(1 + q)), 0.001) }; }
}
function sample(a, n, cell, x, y) { const u = Math.max(0, Math.min(n - 1.001, x / cell)), v = Math.max(0, Math.min(n - 1.001, y / cell)), i = u | 0, j = v | 0, s = u - i, t = v - j, p = j * n + i;
  return (a[p] * (1 - s) + a[p + 1] * s) * (1 - t) + (a[p + n] * (1 - s) + a[p + n + 1] * s) * t; }
function b64(u) { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
// Open a saved terrain in another sim: Mountain.terrain(json) gives { n, cell, z, ice, lake, rainfall, flow, heightAt, temperatureAt }
Mountain.terrain = function (t) { if (!t || t.format !== 'mountain-terrain') throw new Error('Not a saved mountain terrain');
  const un = (s, k) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return Float32Array.from(new Uint16Array(u.buffer), v => v * k); };
  const o = { n: t.n, cell: t.cell, year: t.year, temp: t.temp, lapse: t.lapse, windFrom: t.windFrom }; for (const k of ['z', 'ice', 'lake', 'rainfall']) o[k] = un(t[k], t.scale[k]); o.z = o.z.map(v => v - 1000); o.flow = un(t.flowLog, t.scale.flowLog).map(v => Math.exp(v) - 1);
  o.heightAt = (x, y, what) => sample(what || o.z, o.n, o.cell, x, y); o.temperatureAt = (x, y) => o.temp - o.lapse * (o.heightAt(x, y) + o.heightAt(x, y, o.ice)); return o; };

Object.assign(Mountain, { constants: C, shapes: SHAPES, Router, Ice, stormRain, balance, rng, noise, sample });
if (typeof module !== 'undefined' && module.exports) module.exports = Mountain; else root.Mountain = Mountain;
})(typeof self !== 'undefined' ? self : this);
