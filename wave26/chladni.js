/* A free plate shaken by a steady push at one point, and sand on it.
   The plate: rho h u_tt + D (1 + i eta) lap lap u = F at the point p, cos(w t).
   With the modes f_j of plate.js (free edges), the steady swing is the sum over j of
     f_j(p) f_j(x) F / (rho h) / (w_j^2 (1 + i eta) - w^2). */
(function (root) {
  'use strict';
  const W2 = root.W2, G = 9.80665;   // standard gravity, m/s^2

  // Table II of S. Dong and T. Liu, arXiv:2610.29194. Where it gives a range for E, the middle: 68-70, 96-110, 190-210 GPa.
  const MATERIALS = {
    aluminum: { name: 'Aluminum', E: 69e9, rho: 2700, nu: 0.35 },
    brass: { name: 'Brass', E: 103e9, rho: 8500, nu: 0.34 },
    steel: { name: 'Steel', E: 200e9, rho: 7850, nu: 0.29 }
  };
  const PLATES = { square: { name: 'Square', shape: { a: Math.SQRT1_2, b: Math.SQRT1_2 }, half: Math.SQRT1_2, area: 2 }, round: { name: 'Round', shape: { r: 1 }, half: 1, area: Math.PI } };
  const TOP = 22, KEEP = 30;   // the slider goes up to wavenumber TOP per half side; modes up to KEEP are added together, so that the ones above the slider's end still count

  /* P: modes from plateModes with D = 1, T = 0, free. size: side or diameter in m; h: thickness in m; force in N; at: the point. */
  function Driven(P, plate, { E, rho, nu }, { size, h, eta, force, at }) {
    const n = P.modes.length, unit = size / 2 / plate.half, D = E * h ** 3 / (12 * (1 - nu * nu)), stiff = Math.sqrt(D / (rho * h)) / (unit * unit);   // unit: meters for one length unit of the modes
    const w = Float64Array.from(P.modes, m => Math.sqrt(m.w2) * stiff), here = P.at(...at), push = force / (rho * h) / (unit * unit);
    const d = {
      w, here, hz: Float64Array.from(w, v => v / (2 * Math.PI)), unit, D,
      low: 0.6 * w.find(v => v > 0) / (2 * Math.PI), high: (TOP / plate.half) ** 2 * stiff / (2 * Math.PI),
      // How far each mode swings, in m: a[j] in step with the push, b[j] a quarter swing behind.
      swing(f) { const W = 2 * Math.PI * f, a = new Float64Array(n), b = new Float64Array(n); for (let j = 0; j < n; j++) { const x = w[j] ** 2 - W * W, y = eta * w[j] ** 2, s = here[j] * push / (x * x + y * y); a[j] = s * x; b[j] = s * y; } return { a, b }; },
      // How fast the plate moves, in m/s: root mean square over the plate and over a swing. For one mode alone it peaks at w_j (1 + eta^2)^(1/4).
      speed(f) { const W = 2 * Math.PI * f, W2_ = W * W; let s = 0; for (let j = 0; j < n; j++) { const q = w[j] * w[j], x = q - W2_, y = eta * q; s += here[j] * here[j] / (x * x + y * y); } return W * push * Math.sqrt(s / (2 * plate.area)); }
    };
    // The curve: evenly spaced in log f, and each mode's own frequency, so that no narrow peak falls between two points.
    d.curve = () => {
      const f = [], span = Math.log(d.high / d.low), many = Math.min(6000, Math.ceil(span / (eta / 5))); for (let i = 0; i <= many; i++) f.push(d.low * Math.exp(span * i / many));
      for (const v of d.hz) if (v > d.low && v < d.high) f.push(v); f.sort((a, b) => a - b);
      const once = f.filter((v, i) => !i || v > f[i - 1] * (1 + 1e-7)); return { f: once, v: once.map(d.speed) };   // twins share a frequency
    };
    d.peaks = ({ f, v }) => {
      const out = [], r = (Math.sqrt(5) - 1) / 2;
      for (let i = 1; i + 1 < f.length; i++) if (v[i] > v[i - 1] && v[i] >= v[i + 1]) { let a = f[i - 1], b = f[i + 1]; for (let k = 0; k < 40; k++) { const p = b - r * (b - a), q = a + r * (b - a); if (d.speed(p) > d.speed(q)) b = q; else a = p; } const c = (a + b) / 2; out.push({ f: c, v: d.speed(c) }); }
      return out;
    };
    return d;
  }

  /* Sand. This is a simple rule, not the bounce of real grains. Each grain takes steps in random directions.
     It stays put where the plate's acceleration is below g, because there it never leaves the plate. Elsewhere the step grows with
     how far the plate swings there. Walkers of this kind gather where their steps are small.
     N x N points over -1..1 hold the plate's swing, as a part in step with the push and a part a quarter swing behind.
     Between points each part is read with its sign, and the size is taken after: the still lines then fall where they belong. */
  function Sand(plate, most = 9000, N = 121, chance = Math.random) {
    const xy = new Float32Array(2 * most), grid = new Float64Array(2 * N * N), re = new Float64Array(N * N), im = new Float64Array(N * N), inside = plate.shape.r ? (x, y) => x * x + y * y < 0.9999 : (x, y) => Math.abs(x) < 0.7071 && Math.abs(y) < 0.7071;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let x = 2 * i / (N - 1) - 1, y = 2 * j / (N - 1) - 1; if (plate.shape.r) { const r = Math.hypot(x, y); if (r > 1) { x /= r; y /= r; } } else { const c = v => Math.max(-Math.SQRT1_2, Math.min(Math.SQRT1_2, v)); x = c(x); y = c(y); } grid[2 * (j * N + i)] = x; grid[2 * (j * N + i) + 1] = y; }
    const s = { xy, count: 0, oldest: 0, grid, most, typical: 1, free: 0, inside };
    s.at = (F, x, y) => { const p = (x + 1) / 2 * (N - 1), q = (y + 1) / 2 * (N - 1), i = Math.min(N - 2, Math.max(0, Math.floor(p))), j = Math.min(N - 2, Math.max(0, Math.floor(q))), a = p - i, b = q - j, o = j * N + i; return (F[o] * (1 - a) + F[o + 1] * a) * (1 - b) + (F[o + N] * (1 - a) + F[o + N + 1] * a) * b; };
    s.put = (x, y) => { if (!inside(x, y)) return; let i = s.count; if (i < most) s.count++; else { i = s.oldest; s.oldest = (i + 1) % most; } xy[2 * i] = x; xy[2 * i + 1] = y; };
    s.fresh = (many = 6000) => { s.count = s.oldest = 0; while (s.count < many) s.put(2 * chance() - 1, 2 * chance() - 1); };
    s.size = (x, y) => Math.hypot(s.at(re, x, y), s.at(im, x, y));
    // free: the swing at which the acceleration is g. typical: the root mean square swing over the plate.
    s.set = (a, b, free) => { re.set(a); im.set(b); let e = 0, c = 0; for (let k = 0; k < N * N; k++) if (inside(grid[2 * k], grid[2 * k + 1])) { e += a[k] ** 2 + b[k] ** 2; c++; } s.typical = Math.sqrt(e / c); s.free = free; };
    s.step = (reach = 0.018) => {
      for (let i = 0; i < s.count; i++) {
        const x = xy[2 * i], y = xy[2 * i + 1], u = s.size(x, y); if (!(u > s.free)) continue;
        const l = reach * Math.min(1, u / s.typical), a = 2 * Math.PI * chance(), X = x + l * Math.cos(a), Y = y + l * Math.sin(a); if (inside(X, Y)) { xy[2 * i] = X; xy[2 * i + 1] = Y; }   // a step off the plate is not taken
      }
    };
    return s;
  }
  Object.assign(W2, { MATERIALS, PLATES, Driven, Sand, GRAVITY: G, REACH_K: { TOP, KEEP } });
  if (typeof module !== 'undefined') module.exports = W2;
})(typeof window === 'undefined' ? globalThis : window);
