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
    for (const k of ['h', 'u', 'v', 'fh', 'fu', 'fv', 'gh', 'gu', 'gv', 'c2', 'most', 'deep']) this[k] = new Float64Array(N); const { nx, ny, z, c2 } = this, w = 1 / (2 * o.cell);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * nx + x, a = (z[y * nx + Math.min(nx - 1, x + 1)] - z[y * nx + Math.max(0, x - 1)]) * w, b = (z[Math.min(ny - 1, y + 1) * nx + x] - z[Math.max(0, y - 1) * nx + x]) * w; c2[i] = 1 / (1 + a * a + b * b); } }   // cosine of the slope, squared
  release(d) { for (let i = 0; i < d.length; i++) this.h[i] += d[i]; this.span = null; return this; }
  speed(i) { return Math.hypot(this.u[i], this.v[i]) / Math.sqrt(this.c2[i]); }
  volume() { let s = 0; for (const h of this.h) s += h; return s * this.cell * this.cell; }
  // HLL fluxes between cells, forces of ground and pressure, then friction, which can only slow the sheet and hold it still
  advance(seconds) { const { nx, ny, cell, g, mu, xi, z, h, u, v, fh, fu, fv, gh, gu, gv, c2, most, deep } = this, DRY = 1e-3; let left = seconds;
    while (left > 1e-9) { let fast = 0.1, x0 = nx, x1 = -1, y0 = ny, y1 = -1; for (let y = 0, i = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) if (h[i] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; const c = Math.sqrt(g * c2[i] * h[i]); fast = Math.max(fast, Math.abs(u[i]) + c, Math.abs(v[i]) + c); }
      if (x1 < 0) { this.time += left; return this; } x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(nx - 1, x1 + 1); y1 = Math.min(ny - 1, y1 + 1);
      const dt = Math.min(left, 0.4 * cell / fast, 1), r = dt / cell; left -= dt; this.time += dt;
      const face = (i, j, un, ut, F, N, T) => { const a = h[i], b = h[j]; if (a <= DRY && b <= DRY) { F[i] = N[i] = T[i] = 0; return; } const gc = g * (c2[i] + c2[j]) / 2;
        if (un[i] === 0 && un[j] === 0 && ut[i] === 0 && ut[j] === 0 && Math.abs(z[j] + b - z[i] - a) / cell <= mu / Math.sqrt((c2[i] + c2[j]) / 2) * 1.0) { F[i] = 0; N[i] = gc * a * a / 2; T[i] = gc * b * b / 2; still[0] = 1; return; }   // both at rest and friction holds: nothing crosses
        const ca = Math.sqrt(gc * a), cb = Math.sqrt(gc * b); let l = Math.min(un[i] - ca, un[j] - cb), q = Math.max(un[i] + ca, un[j] + cb); if (a <= DRY) l = Math.min(l, un[j] - 2 * cb); if (b <= DRY) q = Math.max(q, un[i] + 2 * ca); if (l > 0) l = 0; if (q < 0) q = 0; const d = q - l || 1, A = a * un[i], B = b * un[j];
        F[i] = (q * A - l * B + q * l * (b - a)) / d; N[i] = (q * (A * un[i] + gc * a * a / 2) - l * (B * un[j] + gc * b * b / 2) + q * l * (B - A)) / d; T[i] = F[i] > 0 ? F[i] * ut[i] : F[i] * ut[j]; still[0] = 0; }, still = [0], held = this.held || (this.held = [new Uint8Array(nx * ny), new Uint8Array(nx * ny)]);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * nx + x; if (x < nx - 1) { still[0] = 0; face(i, i + 1, u, v, fh, fu, fv); held[0][i] = still[0]; } if (y < ny - 1) { still[0] = 0; face(i, i + nx, v, u, gh, gv, gu); held[1][i] = still[0]; } }
      let top = 0; const area = cell * cell;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * nx + x, gc = g * c2[i], W = x ? i - 1 : -1, N = y ? i - nx : -1, E = x < nx - 1, S = y < ny - 1, p = gc * h[i] * h[i] / 2;
        const edgeOut = (un, sgn) => { const q = Math.max(0, sgn * un) * h[i]; this.out += q * dt * cell; return q; };
        const fe = E ? fh[i] : edgeOut(u[i], 1), fw = W >= 0 ? fh[W] : -edgeOut(u[i], -1), fs = S ? gh[i] : edgeOut(v[i], 1), fn = N >= 0 ? gh[N] : -edgeOut(v[i], -1);
        // a held face stored the pressure on each of its sides
        const pe = E ? fu[i] : p + fe * u[i], pw = W >= 0 ? (held[0][W] ? fv[W] : fu[W]) : p + fw * u[i], ps = S ? gv[i] : p + fs * v[i], pn = N >= 0 ? (held[1][N] ? gu[N] : gv[N]) : p + fn * v[i];
        const te = E && !held[0][i] ? fv[i] : fe * v[i] * (E ? 0 : 1), tw = W >= 0 && !held[0][W] ? fv[W] : W < 0 ? fw * v[i] : 0, ts = S && !held[1][i] ? gu[i] : fs * u[i] * (S ? 0 : 1), tn = N >= 0 && !held[1][N] ? gu[N] : N < 0 ? fn * u[i] : 0;
        const H = h[i] - r * (fe - fw + fs - fn), zx = (z[E ? i + 1 : i] - z[W >= 0 ? W : i]) / (cell * ((E ? 1 : 0) + (W >= 0 ? 1 : 0))), zy = (z[S ? i + nx : i] - z[N >= 0 ? N : i]) / (cell * ((S ? 1 : 0) + (N >= 0 ? 1 : 0)));
        deep[i] = H > 0 ? H : 0; if (H <= DRY) { most[i] = 0; c1[0] = 0; fuNew(i, 0, 0); continue; }
        let U = (h[i] * u[i] - r * (pe - pw + ts - tn)) / H - dt * gc * zx * h[i] / H, V = (h[i] * v[i] - r * (ps - pn + te - tw)) / H - dt * gc * zy * h[i] / H;
        // Voellmy: dry part mu g cos^2, turbulent part g v^2 / (xi h_n), both turned from the slope to the map
        const c1_ = Math.sqrt(c2[i]), s = Math.hypot(U, V), drag = dt * mu * gc; if (s <= drag) { U = V = 0; } else { let k = (s - drag) / s; const q = s * k, b = dt * g / (c2[i] * xi * H); k *= b > 1e-12 ? (Math.sqrt(1 + 4 * b * q) - 1) / (2 * b * q) : 1; U *= k; V *= k; const sp = Math.hypot(U, V) / c1_; if (sp > top) top = sp; } fuNew(i, U, V); }
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * nx + x; h[i] = deep[i]; u[i] = nu[i]; v[i] = nv[i]; } this.top = top; if (top === 0) { let any = false; for (let i = 0; i < h.length && !any; i++) if (u[i] || v[i]) any = true; if (!any) { this.rest = true; if (this.wasRest) { this.time += left; return this; } this.wasRest = true; } } else { this.rest = this.wasRest = false; } }
    return this; function fuNew(i, a, b) { nu[i] = a; nv[i] = b; } }
}
const c1 = [0]; let nu = new Float64Array(0), nv = new Float64Array(0);
{ const go = Slides.prototype.advance; Slides.prototype.advance = function (s) { if (nu.length < this.h.length) { nu = new Float64Array(this.h.length); nv = new Float64Array(this.h.length); } return go.call(this, s); }; }
/* Factor of safety of a long even slope: strength over pull. wet: share of the soil's depth that is under water, 0 to 1. phi: friction angle, degrees.
   cohesion: Pa, roots included. soil: m, measured straight down. Under 1 it slides. */
Slides.stability = function (o) { const b = Math.atan(o.slope), n = o.soil * (o.density || 1800) * (o.g || 9.81), w = o.soil * (o.wet || 0) * 1000 * (o.g || 9.81), s = Math.sin(b) * Math.cos(b), c = Math.cos(b) ** 2; return n * s > 0 ? ((o.cohesion || 0) + (n - w) * c * Math.tan((o.phi || 35) * Math.PI / 180)) / (n * s) : Infinity; };
if (typeof module !== 'undefined' && module.exports) module.exports = Slides; else root.Slides = Slides;
})(typeof self !== 'undefined' ? self : this);
