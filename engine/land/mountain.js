/* mountain.js: the terrain engine of Mountain simulator V2. No page code, no libraries. Needs plates.js next to it.
   Works in a page (two <script src>), in a Web Worker (importScripts) and in Node (require).

     const m = new Mountain({ n: 200, seed: 7, cause: 'collide' });      // or 'hotspot', 'stretch'
     m.set({ speed: 20, rain: 1.5, temp: 12, hardness: 1, windFrom: 270 });   // plate speed in mm/yr, magma in km3/yr
     m.step(10000);                     // 10,000 years
     m.z      Float32Array  height of the rock, metres above the sea, row by row from the north-west corner
     m.ice    Float32Array  ice thickness, metres
     m.sunk   Float64Array  how far the plate has sunk under the weight, metres
     m.rainfall, m.flow, m.lake   metres/year, m3/year, metres of standing water (the sea counts)
     m.heightAt(x, y)       metres east and south of the north-west corner, smooth between cells
     m.save() / Mountain.terrain(saved)  a small JSON object for other sims, and the way back

   The outermost ring of cells is not land: it is the edge the rivers leave by.
   UNITS: metres, years, degrees C. Every law names its source. */
(function (root) {
'use strict';
const Plates = typeof module !== 'undefined' && module.exports ? require('./plates.js') : root.Plates;

const SWEEPS = 6, OVER = 1.6;    // ice solver: sweeps per step, and over-relaxation
const YEAR = 365.25 * 86400, RHO = 910, G = 9.81;
const C = {
  m: 0.5,                 // stream power: dz/dt = U - K Q^m S^n, n = 1
  K: 1.3e-6,               // reference erodibility, 1/yr at 1 m of rain a year (chosen inside the published spread)
  Kd: 0.01,               // hillslope creep, m2/yr (published field values are about 0.003 to 0.02)
  Sc: 0.7,                // steepest slope rock can hold: tan 35 deg
  A: 2.4e-24 * YEAR,      // Glen's flow law, n = 3, 1/(Pa3 yr) (Cuffey & Paterson 2010)
  fs: 5.7e-20 * YEAR,     // sliding, m2/(Pa3 yr) (Oerlemans 1997)
  kc: 1000,               // valley-wall drag, m (Braun et al. 1999, Herman & Braun 2008)
  Kg: 2.7e-7, l: 2.02,    // glacial erosion = Kg * sliding speed ^ l, m/yr (Herman et al. 2015, as quoted by later Alps work)
  climb: 1.5,             // steepest climb out of a hollow, as a multiple of the ice surface slope (Alley et al. 2003)
  uFlow: 1000,            // fastest ice, m/yr (choice: keeps thick ice from ringing, does not touch settled glaciers)
  uMax: 200,              // sliding speed used for carving is held to this, m/yr (choice: shallow ice runs away on steep steps)
  lapse: 0.0065,          // cooling with height, C/m
  season: 8, sigma: 5,    // half the summer-winter swing, and day to day scatter, C (choices)
  ddSnow: 0.003 * 1000 / RHO, ddIce: 0.008 * 1000 / RHO,  // m of ice per degree-day (Ritz, EISMINT; PISM defaults)
  // Smith & Barstad (2004) rain: values of the open orographic-precipitation package
  wind: 15, tau: 1000, Nm: 0.005, Hw: 2500, Cw: 7.4e-3 * 6.5 / 5.8,
  stormRain: 4,           // mm/h that falls far from the mountains while it rains (choice)
  minRain: 0.1,           // the driest place still gets this share of the background rain (choice)
  settle: [12, 8, 10, 50], // solver steps at first, steps after each round of carving, years per step (more on wider cells), deepest cut in one round (m, for 320 m cells; more on wider cells, so the slope changes as little)
  silt: 0.05,             // debris under water comes to rest on slopes up to this steep; steeper, it slips on into deeper water (choice)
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

const CAUSES = ['collide', 'hotspot', 'stretch'], WIDE = { collide: 256000, hotspot: 340000, stretch: 128000 };   // map width for each cause, m

/* ---------- water finds its way ----------
   Priority flood (Barnes, Lehman & Mulla 2014): start at the map's edge and always take the lowest cell next, so a
   hollow fills until it spills. The order the cells are taken in runs from every river mouth upstream.
   Each cell sends its water to the steepest lower neighbour; inside a filled hollow, towards the spill point. */
class Router {
  // wall: 'x' or 'y', the direction in which the map is a slice of a longer range, so no water leaves there
  constructor(n, cell, wall) {
    const N = n * n; this.n = n; this.cell = cell; this.wall = wall; this.count = 0;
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
    if (this.wall) for (let k = 0; k < n; k++) for (const i of this.wall === 'x' ? [k * n, k * n + n - 1] : [k, N - n + k]) { seen[i] = 3; level[i] = Math.max(0, s[i]); to[i] = i; dist[i] = 1; }
    // the sea is at height 0: it reaches every low place that is joined to the map's edge
    for (let k = 0; k < n; k++) for (const i of [k, N - n + k, k * n, k * n + n - 1]) if (!seen[i]) { seen[i] = 1; level[i] = Math.max(0, s[i]); to[i] = i; dist[i] = 1; push(i, level[i]); }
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
    this.count = count;
  }
  // Add up what falls upstream of every cell. amount: metres per year in each cell
  collect(amount, out) {
    const { order, to, cell } = this, a = cell * cell;
    for (let i = 0; i < out.length; i++) out[i] = amount[i] * a;
    for (let k = this.count - 1; k >= 0; k--) { const i = order[k]; if (to[i] !== i) out[to[i]] += out[i]; }
  }
}

const fft = Plates.fft;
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
    const mm = Math.sign(s) * Math.sqrt(Math.max(0, c.Nm * c.Nm - s * s) / (s * s) * (k * k + l * l));
    let nr = -im[p] * c.Cw * s, ni = re[p] * c.Cw * s;                // times Cw i s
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
// Metres of ice gained or lost in a year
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
  climate(z, H, rain, temp, near) { const { b, c, n, lo, hi } = this; const w = Plates.P.water / Plates.P.ice, bal = i => z[i] < 0 && H[i] < -z[i] * w ? -50 : balance(temp - c.lapse * (z[i] + H[i]), rain[i]);   // ice too thin to stand on the sea floor floats off and is lost
    if (near) { for (let y = 1; y < n - 1; y++) for (let x = lo[y], i = y * n + x; x <= hi[y]; x++, i++) b[i] = bal(i); return; } for (let i = 0; i < b.length; i++) b[i] = bal(i); }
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
    }
    if (this.wall) for (let k = 0; k < n; k++) for (const e of [0, n - 2]) if (this.wall === 'x') { const i = k * n + e; dx[i] = qx[i] = sx[i] = 0; } else { const i = e * n + k; dy[i] = qy[i] = sy[i] = 0; }   // nothing crosses the cut ends of a slice
    return top; }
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
      const top = this.pour(z, H, old, dt, dt > 0.02 ? 60 : 1e9);
      if (top < 0) { H.set(old); dt /= 3; continue; }                  // the move and the solve disagree: again, with a shorter step
      year += dt; dt = Math.min(full, end - year, dt * 1.5); if (dt <= 0) break; }
    this.spans(H); this.flux(z, H); return true; }
  /* The sweeps above are not exact, so their result is only used for the surface slopes. The ice itself is moved here,
     from the highest cell to the lowest: each cell gets its snow and what flowed in, and hands on no more than it has.
     No ice is made or lost except by snow, melt and what flows off the map, which are counted. */
  pour(z, H, old, dt, limit) { const { n, b, s, kx, ky, lo, hi, cell } = this, f = dt / (cell * cell), N = n * n;
    const come = this.come || (this.come = new Float32Array(N)), next = this.next || (this.next = new Float32Array(N)), list = this.list || (this.list = new Int32Array(N)), q = this.sorted || (this.sorted = new Int32Array(N)), bin = this.bin || (this.bin = new Int32Array(65537)); let m = 0, snow = 0, melt = 0, edge = 0;
    for (let y = 1; y < n - 1; y++) for (let x = lo[y], i = y * n + x; x <= hi[y]; x++, i++) { come[i] = 0; if (old[i] > 0 || b[i] > 0 || H[i] > 0 || kx[i] || kx[i - 1] || ky[i] || ky[i - n]) list[m++] = i; }
    // counting sort by surface height, highest first, in quarter-metre bins
    const slot = i => Math.max(0, Math.min(65535, (12000 - s[i]) * 4 | 0)); bin.fill(0); for (let k = 0; k < m; k++) bin[slot(list[k]) + 1]++; for (let k = 1; k < 65537; k++) bin[k] += bin[k - 1]; for (let k = 0; k < m; k++) q[bin[slot(list[k])]++] = list[k];
    for (let k = 0; k < m; k++) next[q[k]] = -1;                      // -1: not visited yet
    for (let k = 0; k < m; k++) { const i = q[k], si = s[i]; let have = old[i] + come[i], g = dt * b[i]; if (g > 0) snow += g; else { g = -Math.min(have, -g); melt -= g; } have += g;
      if (!(have > 0)) { next[i] = 0; continue; }
      const e = Math.max(0, f * kx[i] * (si - s[i + 1])), w = Math.max(0, f * kx[i - 1] * (si - s[i - 1])), d = Math.max(0, f * ky[i] * (si - s[i + n])), u = Math.max(0, f * ky[i - n] * (si - s[i - n])), out = e + w + d + u, r = out > have ? have / out : 1;
      next[i] = out > have ? 0 : have - out; if (next[i] - H[i] > limit) return -1;
      { const x = i % n, y = i / n | 0; if (x === 1) edge += w * r; if (x === n - 2) edge += e * r; if (y === 1) edge += u * r; if (y === n - 2) edge += d * r; }
      if (e) { if (next[i + 1] >= 0) next[i + 1] += e * r; else come[i + 1] += e * r; } if (w) { if (next[i - 1] >= 0) next[i - 1] += w * r; else come[i - 1] += w * r; }
      if (d) { if (next[i + n] >= 0) next[i + n] += d * r; else come[i + n] += d * r; } if (u) { if (next[i - n] >= 0) next[i - n] += u * r; else come[i - n] += u * r; } }
    for (let k = 0; k < m; k++) { H[q[k]] = next[q[k]]; }
    this.snow = (this.snow || 0) + snow; this.melt = (this.melt || 0) + melt; this.edge = (this.edge || 0) + edge; return 1; }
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
    o = Object.assign({ n: 200, seed: 1, cause: 'collide', speed: { collide: 8, hotspot: 90, stretch: 1 }[o && o.cause || 'collide'], magma: 0.15, rain: 1.5, temp: 12, hardness: 1, windFrom: 270, bumps: o && o.cause === 'none' ? 60 : 120, plain: o && o.cause === 'none' ? 0 : 200, patches: 0.35 }, o);
    const n = this.n = o.n, N = n * n, cell = this.cell = o.cell || WIDE[o.cause] / n;
    this.o = o; this.c = Object.assign({}, C, o.constants); this.size = (n - 1) * cell; this.year = 0; this.seed = o.seed; this.cause = o.cause;
    const rand = rng(o.seed), hot = o.cause === 'hotspot', turn = rand() < 0.5;             // does the range run west to east, or north to south?
    this.wall = o.cause === 'none' || hot ? null : turn ? 'y' : 'x'; const along = turn ? n : 1, across = turn ? 1 : n;
    this.set(o);
    const bumps = noise(n, rand, 6, 5, 0.6), patch = noise(n, rand, 5, 3, 0.6);
    this.z = new Float32Array(N); this.soft = new Float32Array(N);        // soft: how easily each spot is cut, around 1
    this.cut = new Float32Array(N); this.lava = new Float32Array(N); this.rise = new Float32Array(N);   // rock removed from each spot, m; lava laid down, m; how fast the ground moves up, m/yr
    this.plate = o.push ? o.push : o.cause === 'collide' ? new Plates.Collide(n, cell, rand, noise) : hot ? new Plates.Hotspot(n, cell, rand) : o.cause === 'stretch' ? new Plates.Stretch(n, cell, rand, noise) : { crust: Plates.P.thick, Te: 20000, step: () => 0 };   // 'none': nothing pushes. push: your own cause, { crust, Te, step(m, dt, X) } that changes X, the rock column, and returns the sum of what it added
    this.plate.a = along; this.plate.d = across; if (this.plate.make) this.plate.make(along, across);
    for (let i = 0; i < N; i++) { const x = i % n, y = i / n | 0, e = this.wall === 'x' ? Math.min(y, n - 1 - y) : this.wall === 'y' ? Math.min(x, n - 1 - x) : Math.min(x, y, n - 1 - x, n - 1 - y); this.soft[i] = Math.exp(o.patches * patch[i]);
      this.z[i] = hot ? Plates.P.sea + o.bumps * bumps[i] : e === 0 ? 0 : Math.max(0.1, (o.plain + o.bumps * (0.6 + 0.4 * bumps[i])) * Math.min(1, e * cell / 6000)) + rand() * 0.5; }
    this.ice = new Float32Array(N); this.rainfall = new Float32Array(N); this.flow = new Float32Array(N); this.lake = new Float32Array(N); this.load = new Float32Array(N);
    this.surface = new Float32Array(N); this.router = new Router(n, cell, this.wall); this.glacier = new Ice(n, cell, this.c); this.glacier.wall = this.wall; this.water = new Float32Array(N); this.rainAge = 1e9;
    this.bend = new Plates.Bend(n, cell, o.stiff || this.plate.Te, this.wall); this.sunk = new Float64Array(N); this.first = Float32Array.from(this.z); this.X = new Float64Array(N); this.q = new Float64Array(N); this.w = new Float64Array(N);
    this.books = { start: this.total(this.z), added: 0, river: 0, slide: 0, creep: 0, glacier: 0, settled: 0 };   // metres summed over cells
    this.ring(); this.rain(); this.drain();
  }
  total(a) { const n = this.n; let v = 0; for (let y = 1; y < n - 1; y++) for (let x = 1, i = y * n + 1; x < n - 1; x++, i++) v += a[i]; return v; }
  // The outer ring: a cut end copies its neighbour, an open edge is sea or a shore at height 0
  ring() { const { n, z, sunk, wall } = this; for (let k = 0; k < n; k++) for (const [i, j, w] of [[k, k + n, 'y'], [(n - 1) * n + k, (n - 2) * n + k, 'y'], [k * n, k * n + 1, 'x'], [k * n + n - 1, k * n + n - 2, 'x']]) { z[i] = wall === w ? z[j] : Math.min(0, z[j]); sunk[i] = sunk[j]; } }
  // speed: of the plates, mm/yr; magma km3/yr; rain m/yr far from the mountains; temp C at sea level; hardness 1 = the reference rock; windFrom degrees, 270 = west
  set(p) { for (const k of ['speed', 'magma', 'rain', 'temp', 'hardness', 'windFrom']) if (p[k] !== undefined) { if (k === 'rain') this.rainRate = p.rain; else this[k] = p[k]; } this.rainAge = 1e9; return this; }

  /* The cause pushes rock in, piles it up or pulls it apart. Then the plate settles to the new weight of rock, ice and sea.
     Rock column = height + sinking, so what rivers and glaciers took since last time lightens the plate here too: that is the rebound. */
  lift(dt) { const { n, z, X, w, sunk, q, first, ice, rise, plate } = this, N = n * n, R = Plates.P;
    for (let i = 0; i < N; i++) X[i] = z[i] + sunk[i];
    this.books.added += plate.step(this, dt, X); this.ring(); let was = this.weighed === undefined ? 1 : 0; this.weighed = this.year;
    for (let turn = 0; turn < 2; turn++) {                              // the depth of the sea depends on the answer, so ask twice
      for (let i = 0; i < N; i++) { const now = X[i] - (turn ? w[i] : sunk[i]); q[i] = G * (R.crust * (X[i] - first[i]) + R.ice * ice[i] + R.water * (Math.max(0, -now) - Math.max(0, -first[i]))); }
      for (let k = 0; k < n; k++) for (const [i, j] of [[k, k + n], [(n - 1) * n + k, (n - 2) * n + k], [k * n, k * n + 1], [k * n + n - 1, k * n + n - 2]]) q[i] = q[j];
      this.bend.run(q, w); }
    for (let i = 0; i < N; i++) { rise[i] -= (w[i] - sunk[i]) / dt; sunk[i] = w[i]; z[i] = X[i] - w[i]; } this.ring(); }

  rain() {
    const n = this.n, w = 64, f = (n - 1) / (w - 1), h = new Float32Array(w * w), r = Math.max(1, Math.round(f / 2));
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { let s = 0, k = 0; const X = Math.round(x * f), Y = Math.round(y * f);
      for (let b = Math.max(0, Y - r); b <= Math.min(n - 1, Y + r); b++) for (let a = Math.max(0, X - r); a <= Math.min(n - 1, X + r); a++) { s += Math.max(0, this.z[b * n + a] + this.ice[b * n + a]); k++; } h[y * w + x] = s / k; }
    const p = this.o.flatRain ? new Float32Array(w * w) : stormRain(h, w, this.size / (w - 1), this.windFrom, this.c), R = this.rainRate, k = this.c.stormRain;
    for (let i = 0; i < p.length; i++) p[i] = R * Math.max(this.c.minRain, (k + p[i]) / k);   // hours of rain a year are fixed by R
    for (let y = 0; y < n; y++) { const v = Math.min(w - 1.001, y / f), j = v | 0, b = v - j; for (let x = 0; x < n; x++) { const u = Math.min(w - 1.001, x / f), i = u | 0, a = u - i, q = j * w + i;
      this.rainfall[y * n + x] = (p[q] * (1 - a) + p[q + 1] * a) * (1 - b) + (p[q + w] * (1 - a) + p[q + w + 1] * a) * b; } }
    this.rainAge = 0;
  }
  drain() { const { z, ice, surface, router, lake } = this; for (let i = 0; i < z.length; i++) surface[i] = z[i] + ice[i];
    router.run(surface); router.collect(this.rainfall, this.flow); for (let i = 0; i < z.length; i++) lake[i] = router.level[i] - surface[i]; }

  /* Rivers cut the ground they cross: dz/dt = -K Q^m S, solved backwards in time from the river mouths up
     (Braun & Willett 2013), so any step size is stable. Lakes and ice are left uncut. */
  rivers(dt) {
    const { z, ice, flow, soft, water, router, books, cut, load } = this, { order, to, dist, count } = router, K = this.c.K / this.hardness * dt, m = this.c.m, half = m === 0.5; let gone = 0;
    for (let k = 0; k < count; k++) { const i = order[k], r = to[i];
      if (r === i) { water[i] = Math.max(0, z[i]); continue; }
      const z0 = z[i], w = water[r]; let v = z0;
      if (ice[i] <= this.c.iceOnLand && z0 > w) { const f = K * soft[i] * (half ? Math.sqrt(flow[i]) : Math.pow(flow[i], m)) / dist[i]; v = (z0 + f * w) / (1 + f); gone += z0 - v; cut[i] += z0 - v; load[i] += z0 - v; }
      z[i] = v; water[i] = Math.max(w, v + ice[i]); }
    books.river += gone; }

  /* Rivers carry all loose rock downstream. Where it reaches a lake or the sea, the water stands still: the rock settles from the
     shore outwards, and what is too steep to rest slips on down the floor. A full lake passes the rest on; what leaves the map is gone. */
  settle() { const { n, z, ice, load, router, books, cell, wall } = this, { order, to, level, count, step8 } = router, N = n * n, rest = this.c.silt * cell; let down = 0;
    const off = i => { const x = i % n, y = i / n | 0; return x === 0 || y === 0 || x === n - 1 || y === n - 1; }, shut = i => { const e = wall === 'x' ? i % n : wall === 'y' ? i / n | 0 : -1; return e === 0 || e === n - 1; };
    for (let k = count - 1; k >= 0; k--) { const i = order[k]; let q = load[i]; if (q <= 0) continue; load[i] = 0; if (to[i] === i) continue;
      let c = i; if (level[i] - z[i] > 0.01 && ice[i] <= this.c.iceOnLand) for (let turn = 0; turn < 4000 && q > 0; turn++) {
        let low = 1e9, at = -1; for (const s of step8) { const j = c + s; if (z[j] < low && !(off(j) && shut(j))) { low = z[j]; at = j; } }
        const room = Math.min(level[i], low + rest) - z[c]; if (room > 0) { const p = Math.min(q, room); z[c] += p; q -= p; down += p; }
        if (q > 0) { if (low < z[c] && low < level[i]) { if (off(at)) { q = 0; break; } c = at; } else if (z[c] >= level[i] - 1e-3) break; } }
      if (q > 0) load[to[i]] += q; }
    books.settled += down; }

  // Slopes steeper than rock can hold fall down to the limit at once. The debris goes to the rivers.
  slides() { const { n, z, cut, load } = this, a = this.c.Sc * this.cell, d = a * Math.SQRT2; let gone = 0;
    for (let turn = 0, moved = true; moved && turn < 4; turn++) { moved = false;
      for (let y = 1; y < n - 1; y++) for (let x = 1, i = y * n + 1; x < n - 1; x++, i++) { const t = Math.min(z[i - 1] + a, z[i - n] + a, z[i - n - 1] + d, z[i - n + 1] + d); if (z[i] > t) { const q = z[i] - t; gone += q; cut[i] += q; load[i] += q; z[i] = t; if (q > 0.01) moved = true; } }
      for (let y = n - 2; y > 0; y--) for (let x = n - 2, i = y * n + x; x > 0; x--, i--) { const t = Math.min(z[i + 1] + a, z[i + n] + a, z[i + n + 1] + d, z[i + n - 1] + d); if (z[i] > t) { const q = z[i] - t; gone += q; cut[i] += q; load[i] += q; z[i] = t; if (q > 0.01) moved = true; } } }
    this.books.slide += gone; }

  // Creep: dz/dt = Kd * laplacian(z). What leaves over the map's edge is counted. Ice-covered ground does not creep
  creep(dt) { const { n, z, ice, water: t } = this, f = this.c.Kd * dt / (this.cell * this.cell), parts = Math.max(1, Math.ceil(f / 0.2)), q = f / parts, lim = this.c.iceOnLand; let out = 0;
    for (let p = 0; p < parts; p++) { t.set(z);
      for (let y = 1; y < n - 1; y++) for (let x = 1, i = y * n + 1; x < n - 1; x++, i++) { if (ice[i] > lim) continue; let d = 0; for (const j of [i - 1, i + 1, i - n, i + n]) if (ice[j] <= lim) d += t[j] - t[i]; z[i] = t[i] + q * d; out -= q * d; } }
    this.books.creep += out; }

  // Glaciers settle to the climate far faster than they carve, so let the ice settle, then cut the bed at that sliding speed
  glaciers(dt) { const { z, ice, glacier: g, books, cut, load } = this; this.iceMax = 0; const deep = this.o.round || Math.max(1, Math.min(4, this.cell / 320)); let left = dt, gone = 0, go = 0;
    while (left > 0) { if (!g.settle(z, ice, this.rainfall, this.temp, go ? this.c.settle[1] : this.c.settle[0], this.o.iceYears || this.c.settle[2] * deep)) break; const v = this.topSlide = g.speeds(z, ice), part = Math.min(left, this.c.settle[3] * deep / Math.max(1e-9, this.c.Kg * Math.min(v, this.c.uMax) ** this.c.l));
      const f = this.c.Kg * part, s = g.slide; for (let i = 0; i < z.length; i++) if (s[i] > 0) { const d = f * (this.c.l === 1 ? s[i] : s[i] ** this.c.l); z[i] -= d; cut[i] += d; load[i] += d; gone += d; }
      left -= part; go++; }
    books.glacier += gone; }

  step(dt) {
    if ((this.rainAge += dt) > 50000) this.rain();
    this.lift(dt); this.drain(); this.settle(); this.rivers(dt); this.glaciers(dt); this.creep(dt); this.slides(); this.year += dt; return this; }

  /* ---------- reading the terrain ---------- */
  heightAt(x, y, what) { return sample(what || this.z, this.n, this.cell, x, y); }
  temperatureAt(x, y) { return this.temp - this.c.lapse * (this.heightAt(x, y) + this.heightAt(x, y, this.ice)); }
  // Height where a year's snow and melt balance, for the background rain. null if above 9 km
  snowline(rain) { const f = h => balance(this.temp - this.c.lapse * h, rain || this.rainRate); if (f(0) > 0) return 0; if (f(9000) < 0) return null; let a = 0, b = 9000; while (b - a > 1) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m; } return b; }
  /* Rock books in km3. added = raised + sunk + gone: what the plates or the hotspot brought in stands above the old ground,
     has pushed the plate down, or has left the map. gap is the rounding error as a share of the rock that moved */
  budget() { const k = this.cell * this.cell / 1e9, b = this.books, left = this.total(this.z), sunk = this.total(this.sunk), wait = this.total(this.load), cut = b.river + b.slide + b.glacier, gone = cut + b.creep - b.settled;
    return { added: b.added * k, raised: (left - b.start) * k, sunk: sunk * k, gone: gone * k, river: b.river * k, slide: b.slide * k, creep: b.creep * k, glacier: b.glacier * k, settled: b.settled * k, gap: (b.start + b.added - gone - left - sunk) / Math.max(1, Math.abs(b.added) + cut) }; }
  /* A small picture of the moment for drawing and for the time slider: whole numbers, 12 bytes a cell.
     z = v / 3 - 12000 m, ice = v / 5 m, lake = v / 3 m, cut = v m, flow = exp(v / 10) - 1 m3/yr, rain = v / 20 m/yr, way = neighbour 0-7 the water goes to, 8 for none,
     rise = (v - 128) / 10 mm/yr, sunk = v / 3 - 12000 m */
  frame() { this.drain(); const { n } = this, N = n * n, u = () => new Uint16Array(N), b = () => new Uint8Array(N), f = { year: this.year, temp: this.temp, cause: this.cause, cell: this.cell, crust: this.plate.crust, wall: this.wall, z: u(), ice: u(), lake: u(), cut: u(), sunk: u(), flow: b(), rain: b(), way: b(), rise: b() }, R = this.router;
    const code = new Map(R.step8.map((d, k) => [d, k])); let peak = -1e9, iced = 0, land = 0, up = 0, fall = 0;
    for (let i = 0; i < N; i++) { const h = this.z[i] + this.ice[i]; f.z[i] = Math.max(0, (this.z[i] + 12000) * 3 + 0.5); f.ice[i] = Math.min(65535, this.ice[i] * 5 + 0.5); f.lake[i] = Math.min(65535, Math.max(0, this.lake[i]) * 3 + 0.5); f.cut[i] = Math.min(65535, this.cut[i]); f.sunk[i] = Math.max(0, (this.sunk[i] + 12000) * 3 + 0.5);
      f.flow[i] = Math.min(255, 10 * Math.log(1 + this.flow[i])); f.rain[i] = Math.min(255, this.rainfall[i] * 20 + 0.5); f.way[i] = R.to[i] === i ? 8 : code.get(R.to[i] - i); f.rise[i] = Math.max(0, Math.min(255, Math.round(128 + this.rise[i] * 1e4)));
      const x = i % n; if (x === 0 || x === n - 1 || i < n || i >= N - n) continue; if (h > peak) peak = h; if (this.rise[i] > up) up = this.rise[i]; if (this.rise[i] < fall) fall = this.rise[i]; if (this.ice[i] > 5) iced++; if (h > 100) land++; }
    f.peak = peak; f.up = up * 1000; f.fall = fall * 1000; f.iced = iced / Math.max(1, land); f.land = land * this.cell ** 2 / 1e6; f.snowline = this.snowline(); f.budget = this.budget(); if (this.plate.at) f.hot = { at: this.plate.at.slice(), live: this.plate.live }; return f; }
  save() { const pack = (a, scale, low = 0) => { const u = new Uint16Array(a.length); for (let i = 0; i < u.length; i++) u[i] = Math.max(0, Math.min(65535, Math.round((a[i] - low) / scale))); return b64(new Uint8Array(u.buffer)); };
    return { format: 'mountain-terrain', version: 2, n: this.n, cell: this.cell, year: this.year, seed: this.seed, cause: this.cause, speed: this.speed, magma: this.magma, rain: this.rainRate, temp: this.temp, hardness: this.hardness, windFrom: this.windFrom, lapse: this.c.lapse,
      units: 'uint16 little-endian, base64, row by row from the north-west; value * scale = metres, plus low for z (rainfall: metres/year; flowLog: ln(1 + m3/year)). Height 0 is the sea', scale: { z: 0.3, ice: 0.2, lake: 0.3, rainfall: 0.001, flowLog: 0.001 }, low: -12000,
      z: pack(this.z, 0.3, -12000), ice: pack(this.ice, 0.2), lake: pack(this.lake, 0.3), rainfall: pack(this.rainfall, 0.001), flowLog: pack(this.flow.map(q => Math.log(1 + q)), 0.001) }; }
}
function sample(a, n, cell, x, y) { const u = Math.max(0, Math.min(n - 1.001, x / cell)), v = Math.max(0, Math.min(n - 1.001, y / cell)), i = u | 0, j = v | 0, s = u - i, t = v - j, p = j * n + i;
  return (a[p] * (1 - s) + a[p + 1] * s) * (1 - t) + (a[p + n] * (1 - s) + a[p + n + 1] * s) * t; }
function b64(u) { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
// Open a terrain saved by V1 or V2 in another sim: Mountain.terrain(json) gives { n, cell, z, ice, lake, rainfall, flow, heightAt, temperatureAt }
Mountain.terrain = function (t) { if (!t || t.format !== 'mountain-terrain') throw new Error('Not a saved mountain terrain');
  const un = (s, k) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return Float32Array.from(new Uint16Array(u.buffer), v => v * k); };
  const o = { n: t.n, cell: t.cell, year: t.year, temp: t.temp, lapse: t.lapse, windFrom: t.windFrom }; for (const k of ['z', 'ice', 'lake', 'rainfall']) o[k] = un(t[k], t.scale[k]); const low = t.low === undefined ? -1000 : t.low; o.z = o.z.map(v => v + low); o.flow = un(t.flowLog, t.scale.flowLog).map(v => Math.exp(v) - 1);
  o.heightAt = (x, y, what) => sample(what || o.z, o.n, o.cell, x, y); o.temperatureAt = (x, y) => o.temp - o.lapse * (o.heightAt(x, y) + o.heightAt(x, y, o.ice)); return o; };

Object.assign(Mountain, { constants: C, causes: CAUSES, wide: WIDE, Router, Ice, stormRain, balance, rng, noise, sample });
if (typeof module !== 'undefined' && module.exports) module.exports = Mountain; else root.Mountain = Mountain;
})(typeof self !== 'undefined' ? self : this);
