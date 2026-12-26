/* dunes.js: sand moved by wind, and the dunes it builds. No page code, no libraries. Page, worker or Node.

     const d = new Dunes({ n: 256, cell: 5, sand: Float32Array (m), base: Float32Array (m, the ground under the sand) });
     d.setWinds(8, [{ from: 270, share: 1 }]);        // mean wind 10 m up in m/s, and where it comes from (270 = west)
     d.advance(10);                                   // years
     d.sand, d.height()                               // meters

   THE MODEL (continuum dune model of Sauermann, Kroy and Herrmann, as reviewed by Kok et al. 2012, arXiv 1201.4353, section 3.2.1,
   in the form of Gadal et al. 2019, arXiv 1901.09597, section 2; both read):
     1. A hill squeezes the wind. The extra push on the ground is linear in the shape:  tau = tau0 (1 + (A + iB) k^ h),  A 3.5, B 2 (measured on a dune)
     2. Behind a sharp crest the wind lets go of the ground. No push there.
     3. The wind can carry  q_s = C (air / g) u_t (u^2 - u_t^2),  more downhill, less uphill, pulled sideways down cross slopes.
     4. The real flow of sand lags behind over a length L:  L (t . grad) q = q_s - q
     5. Sand adds up:  dh/dt = -div q.   It can only be picked up where there is some.
     6. Slopes over 34 degrees slip.
     7. Plants take part of the push (Duran and Herrmann 2006, arXiv cond-mat/0609277, read), grow, and die when buried or dug out.

   LAWS: 5 (exact here), the balance behind 3 and 4.   FITS: A, B, C, u_t, L.
   SIMPLIFIED: the edge of the still air behind a crest is a straight line 14 degrees down, not the paper's curve. One grain size. No ripples (too small).
     Real winds of every speed act as one wind: exact for this law, see gale(). Wet sand and crusts are left out.
   Grid: any wind direction, wraps around unless open: true. n must be a power of 2.   UNITS: meters, years, degrees. */
(function (root) {
'use strict';
const YEAR = 365.25 * 86400;
const C = {
  A: 3.5, B: 2,             // push of the wind on a hill, in step with it and ahead of it (Claudin et al. 2013, as quoted by Gadal et al. 2019)
  cs: 5, ut: 0.2,           // Kok et al. 2012: constant of the flux law; slowest friction speed that keeps sand hopping on Earth, m/s
  z0: 0.001,                // roughness of ground with blowing sand, m (Gadal et al. 2019: of the order of a millimeter)
  grain: 0.00025, quartz: 2650, bulk: 1650, air: 1.2, g: 9.81,   // m, kg/m3, m/s2
  mu: Math.tan(35 * Math.PI / 180), repose: Math.tan(34 * Math.PI / 180),
  lee: Math.tan(14 * Math.PI / 180),   // slope of the edge of still air behind a crest (Werner's shadow is 15 degrees; choice near it)
  shelter: 16,              // how strongly full plant cover takes the push: m beta / sigma (0.16 * 150 / 1.5, the values usually used with this model; not checked in a paper here)
  tall: 1                   // height of dune plants, m (choice)
};
// The year's winds as one gale. For Rayleigh winds and a flux linear in u^2 this is exact: it blows a share f of the time with
// u^2 = u_t^2 + s^2, which carries as much sand as all the winds together. mean: m/s at 10 m
function gale(mean, c) { c = Object.assign({}, C, c); const k = 0.4 / Math.log(10 / c.z0), s2 = k * k * mean * mean * 4 / Math.PI, ut = threshold(c), u2 = ut * ut + s2; return { u: Math.sqrt(u2), f: mean > 0 ? Math.exp(-ut * ut / s2) : 0, ut }; }
// The threshold rises with the square root of gravity and falls with that of the air's density
function threshold(c) { return c.ut * Math.sqrt(c.g / 9.81 * 1.2 / c.air); }

/* Two-way transform of an n x n complex map. Same numbers as Plates.fft on rows and columns, about three times as fast:
   the pass down the columns works on whole rows at a time. Radix 4 is not needed at these sizes. */
const TW = new Map();
function fft2(re, im, n, inv) { let T = TW.get(n); if (!T) { T = { c: new Float64Array(n / 2), s: new Float64Array(n / 2), r: new Int32Array(n) }; for (let k = 0; k < n / 2; k++) { T.c[k] = Math.cos(2 * Math.PI * k / n); T.s[k] = Math.sin(2 * Math.PI * k / n); } for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; T.r[i] = j; } TW.set(n, T); }
  const { c, s, r } = T, sg = inv ? 1 : -1;
  for (let y = 0; y < n; y++) { const o = y * n; for (let i = 1; i < n; i++) { const j = r[i]; if (i < j) { let t = re[o + i]; re[o + i] = re[o + j]; re[o + j] = t; t = im[o + i]; im[o + i] = im[o + j]; im[o + j] = t; } }
    for (let i = o; i < o + n; i += 2) { const a = re[i + 1], b = im[i + 1]; re[i + 1] = re[i] - a; im[i + 1] = im[i] - b; re[i] += a; im[i] += b; }
    for (let L = 4; L <= n; L <<= 1) { const h = L >> 1, d = n / L; for (let i = o; i < o + n; i += L) for (let k = 0, w = 0; k < h; k++, w += d) { const p = i + k, q = p + h, wr = c[w], wi = sg * s[w], xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } } }
  for (let i = 1; i < n; i++) { const j = r[i]; if (i < j) for (let x = 0, a = i * n, b = j * n; x < n; x++, a++, b++) { let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
  for (let L = 2; L <= n; L <<= 1) { const h = L >> 1, d = n / L; for (let i = 0; i < n; i += L) for (let k = 0; k < h; k++) { const wr = c[k * d], wi = sg * s[k * d]; for (let p = (i + k) * n, e = p + n, q = p + h * n; p < e; p++, q++) { const xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } } } }

class Dunes {
  constructor(o) { const n = this.n = o.n, N = n * n; if (n & (n - 1)) throw new Error('Dunes: n must be a power of 2');
    this.cell = o.cell; this.c = Object.assign({}, C, o.constants); this.open = !!o.open; this.sand = o.sand || new Float32Array(N); this.base = o.base || new Float32Array(N);
    this.plants = o.plants || null; this.grow = 0; this.maxCover = 1;             // plants: cover 0 to 1; grow: m of plant height a year; the climate caps cover at maxCover
    this.L = o.lag || 2 * this.c.grain * this.c.quartz / this.c.air;              // Kok et al. 2012, 3.1.1: about 2 d rho_grain / rho_air
    this.year = 0; this.spell = 0; this.out = 0; this.at = 0; this.left = 0; this.turn = o.turn || 1; this.wobble = o.wobble || 0; this.gust = 0;   // turn: years for the wind to go once through its directions. wobble: how far each spell of wind strays from its direction, degrees either way
    for (const k of ['h', 'env', 'in', 'q']) this[k] = new Float64Array(N); this.re = new Float64Array(N); this.im = new Float64Array(N); this.old = new Float32Array(N); this.aloft = [0, 1, 2, 3].map(() => new Float64Array(n));
    this.setWinds(o.wind || 8, o.winds || [{ from: 270, share: 1 }]); }
  // winds: [{ from: degrees, share }]; shares are of the blowing time
  setWinds(mean, winds) { const s = winds.reduce((a, w) => a + w.share, 0); this.winds = winds.filter(w => w.share > 0).map(w => ({ from: w.from, share: w.share / s })); this.mean = mean; this.gale = gale(mean, this.c); this.at %= this.winds.length;
    const c = this.c, { u, ut } = this.gale; this.Q = c.cs * c.air / c.g * ut * (u * u - ut * ut) / c.bulk * YEAR;    // m2 of loose sand a year on flat sand while it blows
    let x = 0, y = 0; for (const w of this.winds) { x -= Math.sin(w.from * Math.PI / 180) * w.share; y += Math.cos(w.from * Math.PI / 180) * w.share; } this.resultant = Math.hypot(x, y); this.towards = Math.atan2(y, x); return this; }   // resultant: RDP/DP, 1 for one wind, 0 when all cancel
  height() { const h = this.h; for (let i = 0; i < h.length; i++) h[i] = this.base[i] + this.sand[i]; return h; }
  total() { let s = 0; for (const v of this.sand) s += v; s *= this.cell * this.cell; for (const a of this.aloft) for (const v of a) s += v; return s; }

  // The push of the wind on the ground, along (tx) and across (ty) the wind, as a share of tau0 beyond 1
  push(ex, ey) { const { n, cell, env, re, im, c } = this, N = n * n, f = 2 * Math.PI / (n * cell); let m = 0; for (let i = 0; i < N; i++) m += env[i]; m /= N; for (let i = 0; i < N; i++) { re[i] = env[i] - m; im[i] = 0; }
    if (this.open) { const w = Math.max(4, n >> 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const e = Math.min(x, y, n - 1 - x, n - 1 - y); if (e < w) re[y * n + x] *= Math.sin(Math.PI / 2 * (e + 0.5) / w) ** 2; } }
    fft2(re, im, n, false);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, kx = f * (x < n / 2 ? x : x - n), ky = f * (y < n / 2 ? y : y - n), k = Math.hypot(kx, ky); if (k === 0 || x === n / 2 || y === n / 2) { re[i] = im[i] = 0; continue; }
      const p = kx * ex + ky * ey, s = ky * ex - kx * ey, a = c.A * p * p / k, b = c.B * p * Math.abs(p) / k, a2 = c.A * p * s / k / 2, b2 = c.B * Math.abs(p) * s / k / 2;
      // tx^ + i ty^, so that one transform brings back both
      const ur = a - b2, ui = b + a2, r = re[i]; re[i] = (r * ur - im[i] * ui) / N; im[i] = (r * ui + im[i] * ur) / N; }
    fft2(re, im, n, true); }

  // One wind blows for `years` of the calendar
  blow(w, years) { const { n, cell, h, env, c, L, sand, re, im, plants } = this, g = this.gale; if (!(g.f > 0) || !(this.Q > 0)) return;
    const a = w.from * Math.PI / 180, ex = -Math.sin(a), ey = Math.cos(a), X = Math.abs(ex) >= Math.abs(ey), sg = (X ? ex : ey) > 0 ? 1 : -1;   // march along the axis nearest to the wind
    const s1 = (X ? 1 : n), s2 = X ? n : 1, B = n - 1, id = (p, q) => (p & B) * s1 + (q & B) * s2, start = sg > 0 ? 0 : n - 1, lat = (X ? ey : ex) / Math.abs(X ? ex : ey), open = this.open, side = X ? sg : -sg;
    const u0 = g.u, r2 = (g.ut / u0) ** 2, r1 = g.ut / u0, full = this.Q / (1 - r2), dt = years * g.f, area = cell * cell, aloft = this.aloft[(X ? 0 : 2) + (sg > 0 ? 0 : 1)];
    this.height();
    // still air behind crests: the wind follows the ground or a line falling away from the last crest, whichever is higher
    env.set(h); const len = Math.hypot(1, lat), fall = c.lee * cell * len, lo = Math.floor(lat), t = lat - lo;
    for (let turn = open ? 1 : 0; turn < 2; turn++) for (let k = turn || open ? (open ? 1 : 0) : 0; k < n; k++) { const p = start + sg * k; for (let q = 0; q < n; q++) { const i = id(p, q), v = env[id(p - sg, q - lo)] * (1 - t) + env[id(p - sg, q - lo - 1)] * t - fall; if (v > env[i]) env[i] = v; } }
    this.push(ex, ey);
    const M = this.in; M.fill(0); const half = 1 / (2 * cell);
    for (let q = 0; q < n; q++) { M[id(start, q)] = open ? 0 : aloft[q] / dt; aloft[q] = 0; }
    for (let k = 0; k < n; k++) { const p = start + sg * k, last = k === n - 1;
      for (let q = 0; q < n; q++) { const i = id(p, q); let qs = 0, turnY = 0;
        const gx = (h[id(p + 1, q)] - h[id(p - 1, q)]) * half, gy = (h[id(p, q + 1)] - h[id(p, q - 1)]) * half, sx = X ? gx * ex + gy * ey : gy * ex + gx * ey, sy = X ? gy * ex - gx * ey : gx * ex - gy * ey;
        if (env[i] - h[i] < 0.02 * cell * c.lee) { let tau = 1 + re[i]; if (plants && plants[i] > 0) tau /= 1 + c.shelter * plants[i];
          if (tau > 0) { qs = full * (tau - r2 * Math.max(0, 1 + sx / c.mu)); if (qs < 0) qs = 0; turnY = (im[i] - r1 / c.mu * sy) / Math.max(0.3, tau); if (turnY > 1) turnY = 1; else if (turnY < -1) turnY = -1; } }
        // direction of the sand here, seen from the marching axis
        const tn = Math.max(-1.5, Math.min(1.5, (lat + side * turnY) / Math.max(0.3, 1 - side * turnY * lat))), run = Math.sqrt(1 + tn * tn), come = M[i];
        const qin = come * run / cell, qo = qs + (qin - qs) * Math.exp(-cell * run / L); let go = qo * cell / run; const have = come + sand[i] * area / dt; if (go > have) go = have;
        sand[i] = Math.max(0, sand[i] + (come - go) * dt / area); if (!(go > 0)) continue;
        const f = Math.floor(tn), s = tn - f, j = q + f; if (last) { if (open) this.out += go * dt; else { aloft[j & B] += go * (1 - s) * dt; aloft[(j + 1) & B] += go * s * dt; } }
        else if (open && (j < 0 || j + 1 > B)) this.out += go * dt; else { M[id(p + sg, j)] += go * (1 - s); M[id(p + sg, j + 1)] += go * s; } } } }

  // Sand steeper than it can lie slips to lower neighbors until it holds. Only sand moves
  slip(passes) { const { n, cell, sand, base, c, open } = this, B = n - 1, lim = c.repose * cell; let any = 0;
    for (let r = 0; r < (passes || 6); r++) { any = 0; const back = r & 1; for (let k = 0; k < n * n; k++) { const i = back ? n * n - 1 - k : k; if (!(sand[i] > 0)) continue; const x = i & B, y = i / n | 0, h = base[i] + sand[i]; let best = 1e-4 * cell, at = -1;
        for (let q = 0; q < 8; q++) { const dx = q < 3 ? q - 1 : q === 3 ? -1 : q === 4 ? 1 : q - 6, dy = q < 3 ? -1 : q < 5 ? 0 : 1; if (open && (x + dx < 0 || y + dy < 0 || x + dx > B || y + dy > B)) continue; const j = ((y + dy) & B) * n + ((x + dx) & B), over = (h - base[j] - sand[j] - lim * (dx && dy ? Math.SQRT2 : 1)) / (dx && dy ? Math.SQRT2 : 1); if (over > best) { best = over; at = j; } }
        if (at >= 0) { const m = Math.min(sand[i], best * 0.5); sand[i] -= m; sand[at] += m; any++; } } if (!any) break; } return any; }

  // Plants on sand (Duran and Herrmann 2006): height grows at a rate, held back by burial and digging; cover = (height / full height)^2
  green(years) { const { plants: P, sand, old, c, maxCover } = this; if (!P) return; const H = c.tall, V = this.grow, cap = Math.sqrt(maxCover) * H; for (let i = 0; i < P.length; i++) { const dug = sand[i] - old[i], rate = Math.abs(dug) / years; let v = Math.sqrt(P[i]) * H; if (v === 0 && (dug < -1e-4 * years || V <= rate)) continue; v += years * (V * (1 - v / Math.max(1e-6, cap)) - rate); P[i] = v > 0 ? Math.min(1, (v / H) ** 2) : 0; } }

  // The step that keeps ripples on the grid from outrunning it, years of calendar
  stride() { const k = Math.PI / (2 * this.cell), v = this.c.A * this.Q * this.gale.f / (1 - (this.gale.ut / this.gale.u) ** 2) * k / (1 + (k * this.L) ** 2); return Math.min(5, 0.7 * this.cell / Math.max(1e-9, v)); }
  advance(years, budget) { const t0 = Date.now(); let left = years; while (left > 1e-9) { const w = this.winds[this.at % this.winds.length]; if (!(this.left > 0)) { this.left = w.share * this.turn; this.gust = (this.gust * 0.6180339887 + 0.37 * ++this.spell) % 1; } const dt = Math.min(left, this.stride(), this.left);
      this.old.set(this.sand); this.blow(this.wobble ? { from: w.from + this.wobble * (2 * this.gust - 1) } : w, dt); this.slip(4); this.green(dt); left -= dt; this.left -= dt; if (this.left < 1e-9) { this.left = 0; this.at = (this.at + 1) % this.winds.length; } this.year += dt; if (budget && Date.now() - t0 > budget) break; } return years - left; }

  // Which kind of dunes these winds and this much sand should give (Wasson and Hyde 1983, in Kok et al. 2012, 3.1.5). A reading of a chart, not a result
  expected() { const r = this.resultant; let s = 0, m = 0; for (const v of this.sand) { m += v; if (v > 0.3) s++; } const cover = s / this.sand.length; if (m / this.sand.length < 0.05) return 'bare ground'; return r > 0.8 ? (cover < 0.6 ? 'barchans' : 'transverse dunes') : r > 0.35 ? 'linear dunes' : 'star dunes'; }
  /* What the map holds: mean and top height of the sand, and the direction of the crests, from the gradient's tensor.
     crest: degrees clockwise from north, 0 to 180. lined: 0 for no direction, 1 for perfect stripes */
  shape() { const { n, cell } = this, h = this.height(), B = n - 1; let xx = 0, yy = 0, xy = 0, top = 0, sum = 0, bare = 0, var_ = 0; for (let i = 0; i < n * n; i++) { const x = i & B, y = i / n | 0, a = (h[y * n + ((x + 1) & B)] - h[y * n + ((x - 1) & B)]) / (2 * cell), b = (h[((y + 1) & B) * n + x] - h[((y - 1) & B) * n + x]) / (2 * cell); xx += a * a; yy += b * b; xy += a * b; const s = this.sand[i]; if (s > top) top = s; sum += s; if (s < 0.1) bare++; } const mean = sum / (n * n); for (const s of this.sand) var_ += (s - mean) ** 2;
    const normal = Math.atan2(2 * xy, xx - yy) / 2, lined = Math.hypot(xx - yy, 2 * xy) / Math.max(1e-12, xx + yy); let crest = (normal * 180 / Math.PI + 180) % 180;   // normal measured from east towards south; the crest is at right angles, so its bearing is the same number
    return { mean, top, bare: bare / (n * n), rough: Math.sqrt(var_ / (n * n)), crest, lined }; }
}
/* Growth rate and speed of a small wave on flat sand, the exact answer of these equations (Gadal et al. 2019, eq. 2.12 to 2.17).
   k: wavenumber times L. angle: between wind and wave vector, radians. Returns both in units of Q / L^2 and Q / L, Q = C air/g u_t u^2 */
Dunes.linear = function (k, angle, ratio, c) { c = c || C; const r = 1 / ratio, ca = Math.cos(angle), sa = Math.sin(angle), ax = c.A * ca * ca, bx = c.B * ca * ca - ca * r * r / c.mu, w = 1 - r * r, ay = w * c.A * ca * sa / 2, by = w * (c.B * ca * sa / 2 - sa * r / c.mu), d = 1 + (k * ca) ** 2;
  return { grow: k * k / d * (bx * ca + by * sa - k * ca * (ax * ca + ay * sa)), speed: k / d * (ax * ca + ay * sa + k * ca * (bx * ca + by * sa)) }; };
Object.assign(Dunes, { C, fft2, gale, threshold });
if (typeof module !== 'undefined' && module.exports) module.exports = Dunes; else root.Dunes = Dunes;
})(typeof self !== 'undefined' ? self : this);
