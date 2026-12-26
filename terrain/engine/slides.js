/* slides.js: snow avalanches and landslides that run, and when a slope lets go. No page code, no libraries.

     const s = new Slides({ nx, ny, cell, z: Float32Array (m), mu: 0.2, xi: 2000 });
     s.release(depths);  s.advance(5);  s.h, s.speed(i)       // seconds; meters; m/s
     Slides.stability({ slope, soil, wet, phi, cohesion })    // under 1 the slope fails

   LAWS: mass and momentum of a thin sheet sliding over ground (depth-averaged, Savage and Hutter), gravity along the slope, and the
     balance of an infinite slope with water in it.
   FIT: the drag on the sheet, Voellmy's: dry friction mu plus g v^2 / xi. mu 0.155 to 0.4 and xi 1000 to 3000 m/s2 are the range of the Swiss
     guideline table (SLF; one row of it was seen: 0.155 and 3000 above 1500 m). Debris and rock: xi about 500 (choice).
   SIMPLIFIED: the sheet does not pick up more snow on its way, has no powder cloud, and trees do not stop it. Pressure is the same in all directions.
   UNITS: meters, seconds, kg. h is measured straight up, speeds along the map; both are turned into the slope's own where the law needs it. */
(function (root) {
'use strict';
class Slides {
  constructor(o) { this.nx = o.nx || o.n; this.ny = o.ny || o.n; const N = this.nx * this.ny; this.cell = o.cell; this.g = o.g || 9.81; this.mu = o.mu === undefined ? 0.2 : o.mu; this.xi = o.xi || 2000; this.z = o.z; this.time = 0; this.out = 0; this.top = 0;
    for (const k of ['h', 'u', 'v', 'c2', 'most', 'deep']) this[k] = new Float64Array(N); const { nx, ny, z, c2 } = this, w = 1 / (2 * o.cell);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * nx + x, a = (z[y * nx + Math.min(nx - 1, x + 1)] - z[y * nx + Math.max(0, x - 1)]) * w, b = (z[Math.min(ny - 1, y + 1) * nx + x] - z[Math.max(0, y - 1) * nx + x]) * w; c2[i] = 1 / (1 + a * a + b * b); } }   // cosine of the slope, squared
  release(d) { for (let i = 0; i < d.length; i++) this.h[i] += d[i]; this.span = null; return this; }
  speed(i) { return Math.hypot(this.u[i], this.v[i]) / Math.sqrt(this.c2[i]); }
  volume() { let s = 0; for (const h of this.h) s += h; return s * this.cell * this.cell; }
  /* HLL fluxes between cells, forces of ground and pressure, then friction, which can only slow the sheet and hold it still.
     Inside each cell depth and surface are sloping lines (minmod), and the bed is what lies between them. Faces are matched at the higher bed (hydrostatic reconstruction, Audusse and others 2004).
     So the slope of the ground and the pressure of the sheet cancel exactly where the surface is level: a deep slab in its own hole stays put, and depth is not smeared downhill */
  advance(seconds) { const { nx, ny, cell, g, mu, xi, z, h, u, v, c2, most, deep } = this, { hx, zx, hy, zy, F, A, B, C, G, D, E, K } = this.work || (this.work = Object.fromEntries(['hx', 'zx', 'hy', 'zy', 'F', 'A', 'B', 'C', 'G', 'D', 'E', 'K'].map(k => [k, new Float64Array(h.length)]))), DRY = 1e-3; let left = seconds;
    while (left > 1e-9) { let fast = 0.1, x0 = nx, x1 = -1, y0 = ny, y1 = -1; for (let y = 0, i = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) if (h[i] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; const c = Math.sqrt(g * c2[i] * h[i]); fast = Math.max(fast, Math.abs(u[i]) + c, Math.abs(v[i]) + c); }
      if (x1 < 0) { this.time += left; return this; } x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(nx - 1, x1 + 1); y1 = Math.min(ny - 1, y1 + 1);
      const dt = Math.min(left, 0.25 * cell / fast, 1), r = dt / cell; left -= dt; this.time += dt;
      // half the change of depth and of bed across a cell. At the edge of the map the one neighbor counts for both
      const lean = (i, p, q, H, Z) => { if (p < 0) p = q; if (q < 0) q = p; const a = h[i], s = z[i] + a, one = p === q, sp = z[p] + h[p], sq = z[q] + h[q], ds = one ? (q > i ? sq - s : s - sp) / 2 : half(s - sp, sq - s); let dh = a <= DRY || h[p] <= DRY || h[q] <= DRY ? 0 : one ? (q > i ? h[q] - a : a - h[p]) / 2 : half(a - h[p], h[q] - a); if (dh > a) dh = a; else if (dh < -a) dh = -a; H[i] = dh; Z[i] = ds - dh; };
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * nx + x; lean(i, x ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, hx, zx); lean(i, y ? i - nx : -1, y < ny - 1 ? i + nx : -1, hy, zy); }
      // F: what crosses. M, W: push on the cell before and after. X: sideways push
      const face = (i, j, un, ut, dh, dz, F, M, W, X) => { if (h[i] <= DRY && h[j] <= DRY) { F[i] = M[i] = W[i] = X[i] = 0; return; } const gc = g * (c2[i] + c2[j]) / 2, hi = h[i] + dh[i], hj = h[j] - dh[j], zi = z[i] + dz[i], zj = z[j] - dz[j], pi = g * c2[i] * hi * hi / 2, pj = g * c2[j] * hj * hj / 2;
        if (un[i] === 0 && un[j] === 0 && ut[i] === 0 && ut[j] === 0 && Math.abs(z[j] + h[j] - z[i] - h[i]) / cell <= mu / Math.sqrt((c2[i] + c2[j]) / 2)) { F[i] = X[i] = 0; M[i] = pi; W[i] = pj; return; }   // both at rest and friction holds: nothing crosses
        const top = Math.max(zi, zj), a = Math.max(0, hi + zi - top), b = Math.max(0, hj + zj - top), ca = Math.sqrt(gc * a), cb = Math.sqrt(gc * b), ui = un[i], uj = un[j]; let l = Math.min(ui - ca, uj - cb), q = Math.max(ui + ca, uj + cb); if (a <= DRY) l = Math.min(l, uj - 2 * cb); if (b <= DRY) q = Math.max(q, ui + 2 * ca); if (l > 0) l = 0; if (q < 0) q = 0; const d = q - l || 1, A = a * ui, B = b * uj;
        const f = F[i] = (q * A - l * B + q * l * (b - a)) / d, m = (q * (A * ui + gc * a * a / 2) - l * (B * uj + gc * b * b / 2) + q * l * (B - A)) / d; M[i] = m + pi - gc * a * a / 2; W[i] = m + pj - gc * b * b / 2; X[i] = f > 0 ? f * ut[i] : f * ut[j]; };
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * nx + x; if (x < nx - 1) face(i, i + 1, u, v, hx, zx, F, A, B, C); if (y < ny - 1) face(i, i + nx, v, u, hy, zy, G, D, E, K); }
      let top = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * nx + x, gc = g * c2[i], W = x ? i - 1 : -1, N = y ? i - nx : -1, R = x < nx - 1, S = y < ny - 1, H0 = h[i];
        const edge = (un, sgn) => { const q = Math.max(0, sgn * un) * H0; this.out += q * dt * cell; return sgn * q; }, own = d => gc * (H0 + d) * (H0 + d) / 2;   // over the edge of the map: out, never in
        const fe = R ? F[i] : edge(u[i], 1), fw = W >= 0 ? F[W] : edge(u[i], -1), fs = S ? G[i] : edge(v[i], 1), fn = N >= 0 ? G[N] : edge(v[i], -1);
        const pe = R ? A[i] : own(hx[i]) + fe * u[i], pw = W >= 0 ? B[W] : own(-hx[i]) + fw * u[i], ps = S ? D[i] : own(hy[i]) + fs * v[i], pn = N >= 0 ? E[N] : own(-hy[i]) + fn * v[i];
        const te = R ? C[i] : fe * v[i], tw = W >= 0 ? C[W] : fw * v[i], ts = S ? K[i] : fs * u[i], tn = N >= 0 ? K[N] : fn * u[i], H = H0 - r * (fe - fw + fs - fn);
        deep[i] = H > 0 ? H : 0; if (H <= DRY) { most[i] = 0; fuNew(i, 0, 0); continue; }
        let U = (H0 * u[i] - r * (pe - pw + ts - tn + gc * H0 * 2 * zx[i])) / H, V = (H0 * v[i] - r * (ps - pn + te - tw + gc * H0 * 2 * zy[i])) / H;
        // Voellmy: dry part mu g cos^2, turbulent part g v^2 / (xi h_n), both turned from the slope to the map
        const c1_ = Math.sqrt(c2[i]), s = Math.hypot(U, V), drag = dt * mu * gc; if (s <= drag) { U = V = 0; } else { let k = (s - drag) / s; const q = s * k, b = dt * g / (c2[i] * xi * H); k *= b > 1e-12 ? (Math.sqrt(1 + 4 * b * q) - 1) / (2 * b * q) : 1; U *= k; V *= k; const sp = Math.hypot(U, V) / c1_; if (sp > top) top = sp; } fuNew(i, U, V); }
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * nx + x; h[i] = deep[i]; u[i] = nu[i]; v[i] = nv[i]; } this.top = top; if (top === 0) { let any = false; for (let i = 0; i < h.length && !any; i++) if (u[i] || v[i]) any = true; if (!any) { this.rest = true; if (this.wasRest) { this.time += left; return this; } this.wasRest = true; } } else { this.rest = this.wasRest = false; } }
    return this; function fuNew(i, a, b) { nu[i] = a; nv[i] = b; } }
}
const half = (a, b) => a * b <= 0 ? 0 : (Math.abs(a) < Math.abs(b) ? a : b) / 2; let nu = new Float64Array(0), nv = new Float64Array(0);
{ const go = Slides.prototype.advance; Slides.prototype.advance = function (s) { if (nu.length < this.h.length) { nu = new Float64Array(this.h.length); nv = new Float64Array(this.h.length); } return go.call(this, s); }; }
/* Factor of safety of a long even slope: strength over pull. wet: share of the soil's depth that is under water, 0 to 1. phi: friction angle, degrees.
   cohesion: Pa, roots included. soil: m, measured straight down. Under 1 it slides. */
Slides.stability = function (o) { const b = Math.atan(o.slope), n = o.soil * (o.density || 1800) * (o.g || 9.81), w = o.soil * (o.wet || 0) * 1000 * (o.g || 9.81), s = Math.sin(b) * Math.cos(b), c = Math.cos(b) ** 2; return n * s > 0 ? ((o.cohesion || 0) + (n - w) * c * Math.tan((o.phi || 35) * Math.PI / 180)) / (n * s) : Infinity; };
if (typeof module !== 'undefined' && module.exports) module.exports = Slides; else root.Slides = Slides;
})(typeof self !== 'undefined' ? self : this);
