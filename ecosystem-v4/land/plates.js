/* plates.js: why the ground rises. No page code, no libraries. mountain.js uses it.

   One rule for every cause: a column of crust gets thicker or thinner, and the plate floats and bends under the change
   in weight. The surface goes up by what was added on top or squeezed in, minus what the plate sinks.
     Bend     the floating, bending plate          D del^4 w + rho_mantle g w = weight
     Collide  two plates close in on a weak zone   thin viscous sheet (England & McKenzie 1982, corrected 1983)
     Hotspot  lava on a plate that moves over a fixed source of magma
     Stretch  crust pulled apart along sloping faults (Weissel & Karner 1989: slip on the fault, then bending)

   UNITS: meters, years, kg, Pa. Grids run row by row. `a` is the index step along the range, `d` the step across it. */
(function (root) {
'use strict';
const YEAR = 365.25 * 86400, G = 9.81;
const P = {
  crust: 2800, mantle: 3300, water: 1030, ice: 910,   // kg/m3 (usual textbook values; lava and sediment count as crust)
  E: 7e10, nu: 0.25,                                  // Young's modulus (Pa) and Poisson's ratio (usual values for plates)
  // two plates closing in
  thick: 35000,                                       // crust before it is squeezed, m
  weak: 1e12, strong: 3.5,                            // strength of the weak zone summed over the plate at 1e-15 /s, N/m, and how many times stronger the plates are (choices)
  power: 3,                                           // creep law exponent
  // hotspot
  sea: -5000,                                         // depth of the old sea floor, m
  // slopes lava piles up to (fits). On land, height in m and rise over run: the mean slope in four height bands of Mauna Loa and Kilauea, the two
  // active shields, on 1.7 km cells (tests/slope.py): 3.74, 5.18, 5.94 and 7.06 degrees. Straight lines between, flat past both ends.
  land: [[453, 1465, 2432, 3466], [3.74, 5.18, 5.94, 7.06].map(d => Math.tan(d * Math.PI / 180))],
  under: Math.tan(12 * Math.PI / 180),                // under water: Hawaii's flanks are about 11 to 15 degrees
  beyond: 90000,                                      // volcanoes go on this far past the map's edge, so their lava and weight are not cut off there, m (choice: more than the radius of a shield)
  rift: 0.035, arm: 22000,                            // the ridge crest falls this steeply along the two rift arms, and the arms' length, m (choices)
  gap: 42000, side: 14000, reach: 36000,              // distance between volcanoes, how far they sit left and right of the track, how far magma spreads sideways, m (choices, to resemble Hawaii)
  // stretching
  dip: Math.tan(60 * Math.PI / 180), deep: 15000,     // slope of a fault at the surface, and the depth where it flattens out, m
  spread: 40000                                       // the warm lower crust thins over about this distance either side, m (choice)
};

/* ---------- Fourier transform, size a power of 2 ---------- */
const TWIST = new Map();
function fft(re, im, n, off, stride, inv) {
  let T = TWIST.get(n); if (!T) { T = [new Float64Array(n / 2), new Float64Array(n / 2)]; for (let k = 0; k < n / 2; k++) { T[0][k] = Math.cos(2 * Math.PI * k / n); T[1][k] = -Math.sin(2 * Math.PI * k / n); } TWIST.set(n, T); }
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b;
    if (i < j) { const p = off + i * stride, q = off + j * stride; let t = re[p]; re[p] = re[q]; re[q] = t; t = im[p]; im[p] = im[q]; im[q] = t; } }
  for (let L = 2; L <= n; L <<= 1) { const h = L >> 1, s = n / L;
    for (let k = 0; k < h; k++) { const wr = T[0][k * s], wi = inv ? -T[1][k * s] : T[1][k * s];
      for (let i = k; i < n; i += L) { const p = off + i * stride, q = p + h * stride, xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr;
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } } }
}

// Averages of an n x n map over m x m blocks, sharing out cells that lie across a border, so nothing is lost
function shares(n, m) { const f = n / m, out = []; for (let k = 0; k < m; k++) { const lo = k * f, hi = lo + f, l = []; for (let i = Math.floor(lo + 1e-9); i < Math.min(n, hi - 1e-9); i++) l.push([i, (Math.min(hi, i + 1) - Math.max(lo, i)) / f]); out.push(l); } return out; }
function coarse(z, n, m, S, out) { const t = new Float64Array(m * n); out = out || new Float64Array(m * m);
  for (let y = 0; y < n; y++) for (let x = 0; x < m; x++) { let v = 0; for (const [i, w] of S[x]) v += w * z[y * n + i]; t[y * m + x] = v; }
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let v = 0; for (const [j, w] of S[y]) v += w * t[j * m + x]; out[y * m + x] = v; } return out; }

/* ---------- a stiff plate that floats ----------
   Solved exactly for each wave of the load. The mantle's slow give (some ten thousand years) is taken as finished.
   mirror: 'x' or 'y', the direction in which the map is a slice of something longer. Elsewhere there is no load off the map. */
class Bend {
  constructor(n, cell, Te, mirror) { this.n = n; this.m = 64; this.M = 128; this.step = n * cell / 64; this.mirror = mirror; this.S = shares(n, 64); this.D = P.E * Te ** 3 / (12 * (1 - P.nu * P.nu));
    const M = this.M, k = q => 2 * Math.PI * (q <= M / 2 ? q : q - M) / (M * this.step); this.give = new Float64Array(M * M); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const kk = k(x) ** 2 + k(y) ** 2; this.give[y * M + x] = 1 / (this.D * kk * kk + P.mantle * G) / (M * M); }
    // cubic weights that carry the coarse answer back to every map cell
    this.at = new Int32Array(n); this.wt = new Float64Array(n * 4); for (let i = 0; i < n; i++) { const u = (i + 0.5) * 64 / n - 0.5, j = Math.floor(u), t = u - j; this.at[i] = j; this.wt.set([(-t + 2 * t * t - t ** 3) / 2, (2 - 5 * t * t + 3 * t ** 3) / 2, (t + 4 * t * t - 3 * t ** 3) / 2, (-t * t + t ** 3) / 2], i * 4); } }
  // q: weight per area on every cell, Pa. out: how far the plate sinks there, m
  run(q, out) { const { n, m, M, give, mirror } = this, c = coarse(q, n, m, this.S), re = new Float64Array(M * M), im = new Float64Array(M * M);
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const X = x < m ? x : mirror === 'x' ? M - 1 - x : -1, Y = y < m ? y : mirror === 'y' ? M - 1 - y : -1; if (X >= 0 && Y >= 0) re[y * M + x] = c[Y * m + X]; }
    for (let y = 0; y < M; y++) fft(re, im, M, y * M, 1, false); for (let x = 0; x < M; x++) fft(re, im, M, x, M, false);
    for (let i = 0; i < M * M; i++) { re[i] *= give[i]; im[i] *= give[i]; }
    for (let y = 0; y < M; y++) fft(re, im, M, y * M, 1, true); for (let x = 0; x < M; x++) fft(re, im, M, x, M, true);
    const t = this.t || (this.t = new Float64Array(M * n)), w = this.wt, at = this.at, B = M - 1;
    for (let y = -1; y < m + 3; y++) for (let x = 0, r = (y & B) * M; x < n; x++) { const j = at[x]; t[(y & B) * n + x] = w[x * 4] * re[r + ((j - 1) & B)] + w[x * 4 + 1] * re[r + (j & B)] + w[x * 4 + 2] * re[r + ((j + 1) & B)] + w[x * 4 + 3] * re[r + ((j + 2) & B)]; }
    for (let y = 0; y < n; y++) { const j = at[y], r = [-1, 0, 1, 2].map(k => ((j + k) & B) * n); for (let x = 0; x < n; x++) out[y * n + x] = w[y * 4] * t[r[0] + x] + w[y * 4 + 1] * t[r[1] + x] + w[y * 4 + 2] * t[r[2] + x] + w[y * 4 + 3] * t[r[3] + x]; }
    return out; }
}

/* ---------- moving ground sideways ----------
   Second-order upwind fluxes with a limiter (MC), so ridges stay sharp and no new peaks appear.
   vA, vB: speed through the face after each cell, along and across the range, m/yr. from: what comes in over the open edges.
   keep = true: an amount that is conserved (rock). false: a mark carried with the ground (hardness, weakness). */
function carry(f, n, cell, dt, vA, vB, a, d, from, keep, out) {
  const c = dt / cell, lim = (l, r) => l * r <= 0 ? 0 : Math.sign(l) * Math.min(2 * Math.abs(l), 2 * Math.abs(r), Math.abs(l + r) / 2);
  out.set(f); let net = 0;
  for (const [v, s, o, open] of [[vA, a, d, false], [vB, d, a, true]]) for (let q = 1; q < n - 1; q++) {
    let back = 0, vb = 0;
    for (let p = 0; p < n - 1; p++) { const i = q * o + p * s, u = v[i] * c; let F = 0;
      if (p === 0 || p === n - 2) F = open ? u * (((p === 0) === (u > 0)) ? from : f[p === 0 ? i + s : i]) : 0;
      else if (u > 0) F = u * (f[i] + 0.5 * (1 - u) * (p > 1 ? lim(f[i] - f[i - s], f[i + s] - f[i]) : 0));
      else if (u < 0) F = u * (f[i + s] - 0.5 * (1 + u) * (p < n - 3 ? lim(f[i + s] - f[i], f[i + 2 * s] - f[i + s]) : 0));
      if (p > 0) out[i] += back - F + (keep ? 0 : f[i] * (u - vb)); else net += F; if (p === n - 2) net -= F; back = F; vb = u; } }
  return net; }                                      // came in over the edges, in cell-meters

/* ---------- two plates close in on a weak zone ----------
   The plate is one sheet, the same speed from top to bottom. Its stress balance, with strength eta summed over its thickness:
     d/dx[2 eta (2 u_x + v_y)] + d/dy[eta (u_y + v_x)] = rho g C dz/dx, and the same across.   eta falls as it is strained faster (exponent 3).
   The right side is thick high crust pushing back, which stops the range from growing for ever. */
class Collide {
  constructor(n, cell, rand, noise) { this.n = n; this.cell = cell; this.m = 48; this.h = n * cell / 48; this.S = shares(n, 48); this.age = 1e9; const N = n * n, m = this.m;
    this.u = new Float64Array((m + 1) * m); this.v = new Float64Array(m * (m + 1)); this.vA = new Float64Array(N); this.vB = new Float64Array(N); this.hold = new Float64Array(N); this.crust = P.thick; this.Te = 20000;
    // the weak zone: an old scar in the plate. Where it runs is random, not computed
    const L = n * cell, width = 42000 + 22000 * rand(), tilt = (rand() - 0.5) * 0.5, bend = (rand() - 0.5) * 0.24, ph = rand() * 6.28, two = rand() < 0.35, off = two ? 0.13 + 0.04 * rand() : 0, mid = (rand() - 0.5) * 0.08, wob = noise(n, rand, 3, 2, 0.5), var2 = noise(n, rand, 4, 2, 0.6); this.two = two;
    this.make = (a, d) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / (n - 1) - 0.5, Y = y / (n - 1) - 0.5 - mid - tilt * X - bend * Math.sin(5 * X + ph) + 0.03 * wob[y * n + x], w = width * (two ? 0.62 : 1) / L * (1 + 0.25 * wob[x * n + y]); const g = t => Math.exp(-(t * t * t * t)); this.hold[x * a + y * d] = Math.max(two ? Math.max(g((Y - off) / w), 0.93 * g((Y + off) / w)) : g(Y / w), 0) * (1 - 0.1 * Math.max(0, var2[y * n + x])); } }; }
  // Speeds on the coarse grid: u(x face, row) along, v(column, y face) across
  solve(z, C, speed, turns) { const { n, m, h, S, u, v, a, d } = this, W = this.W || (this.W = m => new Float64Array(m)), swap = a !== 1, T = f => { const c = coarse(f, n, m, S); if (!swap) return c; const o = new Float64Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) o[y * m + x] = c[x * m + y]; return o; };
    const zc = T(z), cc = T(C), weak = T(this.hold), V = speed / 1000 / YEAR, nu = (m + 1) * m, nv = m * (m + 1), N = nu + nv, n1 = m + 1;
    const B = Float64Array.from(weak, q => P.weak * Math.pow(P.strong, 1 - Math.min(1, q))), eta = new Float64Array(m * m), ec = new Float64Array(n1 * n1);
    for (let x = 0; x < m; x++) { v[x] = V / 2; v[m * m + x] = -V / 2; }
    if (!this.warm) { for (let y = 1; y < m; y++) for (let x = 0; x < m; x++) v[y * m + x] = V / 2 - V * y / m; this.warm = true; }
    const visc = () => { const E0 = 1e-15; for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const ux = (u[y * n1 + x + 1] - u[y * n1 + x]) / h, vy = (v[(y + 1) * m + x] - v[y * m + x]) / h; let s = 0; for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += shear(u, v, x + p, y + q); s /= 4; const E = Math.sqrt(ux * ux + vy * vy + ux * vy + s * s / 4) + 2e-18; eta[y * m + x] = B[y * m + x] / (2 * E0) * Math.pow(E / E0, 1 / P.power - 1); }
      for (let y = 0; y < n1; y++) for (let x = 0; x < n1; x++) { let s = 0, k = 0; for (const [p, q] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const X = x + p, Y = y + q; if (X >= 0 && Y >= 0 && X < m && Y < m) { s += eta[Y * m + X]; k++; } } ec[y * n1 + x] = s / k; } };
    const shear = (u, v, x, y) => { if (x === 0 || x === m) return 0; const uy = y === 0 ? 2 * u[x] : y === m ? -2 * u[(m - 1) * n1 + x] : u[y * n1 + x] - u[(y - 1) * n1 + x]; return (uy + v[y * m + x] - v[y * m + x - 1]) / h; };   // plates beyond the open edges do not slide along them
    const xx = new Float64Array(m * m), yy = new Float64Array(m * m), xy = new Float64Array(n1 * n1);
    // minus the divergence of stress, on the faces that are free to move
    const apply = (u, v, ou, ov) => { for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const i = y * m + x, ux = (u[y * n1 + x + 1] - u[y * n1 + x]) / h, vy = (v[i + m] - v[i]) / h, e = 2 * eta[i]; xx[i] = e * (2 * ux + vy); yy[i] = e * (ux + 2 * vy); }
      for (let y = 0; y < n1; y++) for (let x = 0; x < n1; x++) xy[y * n1 + x] = ec[y * n1 + x] * shear(u, v, x, y);
      for (let y = 0; y < m; y++) for (let x = 1; x < m; x++) ou[y * n1 + x] = -(xx[y * m + x] - xx[y * m + x - 1] + xy[(y + 1) * n1 + x] - xy[y * n1 + x]) / h;
      for (let y = 1; y < m; y++) for (let x = 0; x < m; x++) ov[y * m + x] = -(yy[y * m + x] - yy[(y - 1) * m + x] + xy[y * n1 + x + 1] - xy[y * n1 + x]) / h; };
    const fu = W(nu), fv = W(nv), g = P.crust * G / h; for (let y = 0; y < m; y++) for (let x = 1; x < m; x++) { const i = y * m + x; fu[y * n1 + x] = -g * (cc[i] + cc[i - 1]) / 2 * (zc[i] - zc[i - 1]); } for (let y = 1; y < m; y++) for (let x = 0; x < m; x++) { const i = y * m + x; fv[i] = -g * (cc[i] + cc[i - m]) / 2 * (zc[i] - zc[i - m]); }
    const free = (y, x) => x > 0 && x < m, dot = (a, b, c, d) => { let s = 0; for (let i = 0; i < nu; i++) s += a[i] * b[i]; for (let i = 0; i < nv; i++) s += c[i] * d[i]; return s; };
    this.sweeps = 0; let change = 0;
    for (let t = 0; t < turns; t++) { visc(); const u0 = u.slice(), v0 = v.slice(), ru = W(nu), rv = W(nv), pu = W(nu), pv = W(nv), au = W(nu), av = W(nv), du = W(nu), dv = W(nv), su = W(nu), sv = W(nv);
      for (let y = 0; y < m; y++) for (let x = 1; x < m; x++) du[y * n1 + x] = h * h / (4 * (eta[y * m + x] + eta[y * m + x - 1]) + ec[y * n1 + x] * (y ? 1 : 2) + ec[(y + 1) * n1 + x] * (y < m - 1 ? 1 : 2));
      for (let y = 1; y < m; y++) for (let x = 0; x < m; x++) dv[y * m + x] = h * h / (4 * (eta[y * m + x] + eta[(y - 1) * m + x]) + (x ? ec[y * n1 + x] : 0) + (x < m - 1 ? ec[y * n1 + x + 1] : 0));
      apply(u, v, au, av); for (let y = 0; y < m; y++) for (let x = 1; x < m; x++) { const i = y * n1 + x; ru[i] = fu[i] - au[i]; } for (let y = 1; y < m; y++) for (let x = 0; x < m; x++) { const i = y * m + x; rv[i] = fv[i] - av[i]; }
      let old = 0, ref = 0; for (let k = 0; k < 600; k++) { for (let i = 0; i < nu; i++) su[i] = du[i] * ru[i]; for (let i = 0; i < nv; i++) sv[i] = dv[i] * rv[i]; const now = dot(ru, su, rv, sv); 
        if (k === 0) { apply(u, v, au, av); ref = Math.max(now, Math.abs(dot(u, fu, v, fv)), 1e-30); let q = 0; for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const vy = (v[(y + 1) * m + x] - v[y * m + x]) / h, ux = (u[y * n1 + x + 1] - u[y * n1 + x]) / h; q += 4 * eta[y * m + x] * (ux * ux + vy * vy + ux * vy); } ref = q * 1e-9 + 1e-30; }
        if (now < ref) break; this.sweeps++; const b = k ? now / old : 0; old = now; for (let i = 0; i < nu; i++) pu[i] = su[i] + b * pu[i]; for (let i = 0; i < nv; i++) pv[i] = sv[i] + b * pv[i];
        apply(pu, pv, au, av); const al = now / dot(pu, au, pv, av); for (let i = 0; i < nu; i++) { u[i] += al * pu[i]; ru[i] -= al * au[i]; } for (let i = 0; i < nv; i++) { v[i] += al * pv[i]; rv[i] -= al * av[i]; } }
      change = 0; for (let i = 0; i < nv; i++) change = Math.max(change, Math.abs(v[i] - v0[i])); change /= V || 1; if (change < 0.004) break; }
    this.change = change; this.force = (() => { let s = 0; for (let x = 0; x < m; x++) s -= 2 * eta[x] * ((u[x + 1] - u[x]) / h + 2 * (v[x + m] - v[x]) / h); return s / m; })();   // squeeze per meter of plate edge, N/m
    // speeds through the faces of the map's own cells, m/yr
    const f = m / n, get = (F, w, hgt, X, Y) => { const x = Math.max(0, Math.min(w - 1.0001, X)), y = Math.max(0, Math.min(hgt - 1.0001, Y)), i = x | 0, j = y | 0, s = x - i, t = y - j, p = j * w + i; return ((F[p] * (1 - s) + F[p + 1] * s) * (1 - t) + (F[p + w] * (1 - s) + F[p + w + 1] * s) * t) * YEAR; };
    // the map's outer ring is not land, so the edges of the sheet are put at the ring's inner side
    const r = n / (n - 2); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = x * a + y * d, X = x * r * f, Y = y * r * f; this.vA[i] = get(u, n1, m, X, (y - 0.5) * r * f - 0.5); this.vB[i] = get(v, m, n1, (x - 0.5) * r * f - 0.5, Y); } }
  step(M, dt, X) { const { n, cell, a, d } = this, N = n * n; if (!this.C) this.C = new Float64Array(N);
    if ((this.age += dt) > 1e5 || this.was !== M.speed) { for (let i = 0; i < N; i++) this.C[i] = P.thick + X[i]; const first = !this.warm; this.solve(M.smooth || M.z, this.C, M.speed, first ? 40 : 3); this.age = 0; this.was = M.speed; }
    for (let i = 0; i < N; i++) this.C[i] = P.thick + X[i];
    const t = this.t || (this.t = new Float64Array(N)), net = carry(this.C, n, cell, dt, this.vA, this.vB, a, d, P.thick + 250, true, t), c = 1 / cell; const rise = M.rise;
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; rise[i] = -this.C[i] * (this.vA[i] - this.vA[i - a] + this.vB[i] - this.vB[i - d]) * c; X[i] = t[i] - P.thick; }
    for (const [f, e] of [[this.hold, 0], [M.soft, 1]]) { const o = this.o || (this.o = new Float64Array(N)); carry(f, n, cell, dt, this.vA, this.vB, a, d, e, false, o); for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) f[y * n + x] = o[y * n + x]; }
    carry(M.cut, n, cell, dt, this.vA, this.vB, a, d, 0, true, t); for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) M.cut[y * n + x] = t[y * n + x];
    carry(M.loose, n, cell, dt, this.vA, this.vB, a, d, 0, true, t); for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) M.loose[y * n + x] = t[y * n + x];
    return net; }
}

/* ---------- lava on a moving plate ----------
   The map rides on the plate, so the hotspot, which stands still in the mantle, crosses the map the other way.
   Lava spreads from the vents and rifts and piles up to a slope measured on Hawaii. How high: just high enough to use the magma. */
/* Lava falls away at a slope that depends on height. Measured as `run`, the sideways distance from the shore, every slope becomes 1 to 1,
   so a cell can hold a stretch of shore or a change of slope. run(h) is the integral of dh / slope from the sea up; tall(r) undoes it. */
const [KH, KT] = [[0, ...P.land[0]], [P.land[1][0], ...P.land[1]]], KG = KH.map((h, k) => k + 1 < KH.length ? (KT[k + 1] - KT[k]) / (KH[k + 1] - h) : 0), KR = [0];
const leg = (k, d) => KG[k] ? Math.log(1 + KG[k] * d / KT[k]) / KG[k] : d / KT[k]; for (let k = 1; k < KH.length; k++) KR.push(KR[k - 1] + leg(k - 1, KH[k] - KH[k - 1]));
function run(h) { if (h <= 0) return h / P.under; let k = KH.length - 1; while (h < KH[k]) k--; return KR[k] + leg(k, h - KH[k]); }
function tall(r) { if (r <= 0) return r * P.under; let k = KR.length - 1; while (r < KR[k]) k--; const d = r - KR[k]; return KH[k] + (KG[k] ? KT[k] * Math.expm1(KG[k] * d) / KG[k] : KT[k] * d); }
class Hotspot {
  constructor(n, cell, rand) { this.n = n; this.cell = cell; this.rand = rand; this.crust = 7000; this.Te = 27000; const L = n * cell, th = rand() * 2 * Math.PI, c = Math.cos(th), s = Math.sin(th), off = (rand() - 0.5) * 0.16 * L, reach = 0.36 * L / Math.max(Math.abs(c), Math.abs(s));
    this.dir = [c, s]; this.at = [L / 2 - c * reach - s * off, L / 2 - s * reach + c * off]; this.vents = []; this.hand = rand() < 0.5 ? 1 : -1; this.live = this.near = true; 
    // The volcanoes live on a wider map, W cells across, pad cells more on each side. Out there only lava and the plate change the ground: no rivers, ice or slides.
    const pad = this.pad = Math.ceil(P.beyond / cell), W = this.W = n + 2 * pad, N = W * W; this.wide = new Float64Array(N).fill(P.sea); this.sunkWide = new Float64Array(N); this.top = new Float64Array(N); this.far = new Float64Array(N); this.seen = new Uint8Array(N); this.heap = new Int32Array(N * 4); this.key = new Float64Array(N * 4); }
  /* The surface lava would build from height H at a vent: it falls away at a fixed slope along the shortest way round higher ground
     (fast marching, in run instead of height, which gives round shields on a square grid). Returns the volume above the ground, m3. */
  pile(z, v, H, put) { const { W: n, cell, top, far, seen, heap, key } = this; let size = 0, vol = 0; const mark = this.mark || (this.mark = []); for (const i of mark) { seen[i] = 0; } mark.length = 0;
    const push = (i, k) => { let p = size++; while (p > 0) { const q = (p - 1) >> 1; if (key[q] >= k) break; key[p] = key[q]; heap[p] = heap[q]; p = q; } key[p] = k; heap[p] = i; }, pop = () => { const t = heap[0], k = key[--size], i = heap[size]; let p = 0; for (;;) { let q = 2 * p + 1; if (q >= size) break; if (q + 1 < size && key[q + 1] > key[q]) q++; if (key[q] <= k) break; key[p] = key[q]; heap[p] = heap[q]; p = q; } key[p] = k; heap[p] = i; return t; };
    const offer = (i, t, r) => { if (seen[i] === 2 || t <= z[i]) return; if (seen[i] === 0) mark.push(i); else if (t <= top[i]) return; seen[i] = 1; top[i] = t; far[i] = r; push(i, t); };
    for (const [i, r] of v.line) offer(i, H - P.rift * r, run(H - P.rift * r));
    while (size) { const k0 = key[0], i = pop(); if (seen[i] === 2 || k0 < top[i]) continue; seen[i] = 2; const x = i % n, y = i / n | 0; 
      vol += (top[i] - z[i]) * cell * cell; if (put) put(i, top[i] - z[i]);
      if (x < 2 || y < 2 || x > n - 3 || y > n - 3) continue;
      for (const j of [i - 1, i + 1, i - n, i + n]) { if (seen[j] === 2) continue; const A = Math.max(seen[j - 1] === 2 ? far[j - 1] : -1e9, seen[j + 1] === 2 ? far[j + 1] : -1e9), B = Math.max(seen[j - n] === 2 ? far[j - n] : -1e9, seen[j + n] === 2 ? far[j + n] : -1e9), f = cell, hi = Math.max(A, B), lo = Math.min(A, B), t = hi - lo >= f ? hi - f : (hi + lo - Math.sqrt(2 * f * f - (hi - lo) ** 2)) / 2; offer(j, tall(t), t); } }
    return vol; }
  inside(k) { const { n, pad, W } = this, x = k % W - pad, y = (k / W | 0) - pad; return x > 0 && y > 0 && x < n - 1 && y < n - 1 ? y * n + x : -1; }   // the map cell under a cell of the wide map. The map's outer ring counts as outside: it is held at the sea
  open(x, y) { const { cell, rand, W: n, pad } = this, L = n * cell, th = Math.atan2(this.dir[1], this.dir[0]) + (rand() - 0.5) * 1.6, arm = P.arm * (0.6 + 0.8 * rand()), line = new Map(); x += pad * cell; y += pad * cell; if (x < 3 * cell || y < 3 * cell || x > L - 3 * cell || y > L - 3 * cell) { this.vents.push({ x: x - pad * cell, y: y - pad * cell, line: [] }); return; }   // past even the wide map: it takes its share of the magma, unseen
    for (const s of [-1, 1]) { const b = th + (s > 0 ? 0 : Math.PI + (rand() - 0.5)); for (let r = 0; r < arm * (s > 0 ? 1 : 0.7); r += cell / 2) { const i = Math.round((x + r * Math.cos(b)) / cell), j = Math.round((y + r * Math.sin(b)) / cell); if (i > 2 && j > 2 && i < n - 3 && j < n - 3 && !line.has(j * n + i)) line.set(j * n + i, r); } }
    this.vents.push({ x: x - pad * cell, y: y - pad * cell, line: [...line] }); }
  step(M, dt, X) { const { n, cell, dir, at, vents, wide: z, pad, W } = this, L = n * cell, go = M.speed / 1000 * dt; M.rise.fill(0); if (!this.live) return 0;
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) z[(y + pad) * W + x + pad] = M.z[y * n + x];
    const last = vents[vents.length - 1]; if (!last || Math.hypot(at[0] - this.from[0], at[1] - this.from[1]) > this.next) { this.from = at.slice(); this.next = P.gap * (0.75 + 0.5 * this.rand()); this.hand = -this.hand; const s = this.hand * P.side * (0.5 + this.rand()); this.open(at[0] - dir[1] * s, at[1] + dir[0] * s); }
    let sum = 0; const share = vents.map(v => { const q = Math.exp(-(((v.x - at[0]) ** 2 + (v.y - at[1]) ** 2) / P.reach ** 2)); return q < 0.004 ? 0 : (sum += q, q); }); let put = 0;
    if (sum > 0) vents.forEach((v, k) => { if (!share[k] || !v.line.length) return; const want = M.magma * 1e9 * dt * share[k] / sum; if (!(want > 0)) return;
      let base = -1e9; for (const [i, r] of v.line) base = Math.max(base, z[i] + P.rift * r); let lo = -1e9; for (const [i, r] of v.line) lo = Math.max(lo, z[i]); lo = base = Math.min(base, lo); let up = 20, hi = base + up; while (this.pile(z, v, hi) < want && up < 8000) { lo = hi; up *= 2; hi = base + up; }
      for (let t = 0; t < 12; t++) { const q = (lo + hi) / 2, vol = this.pile(z, v, q); if (Math.abs(vol / want - 1) < 0.02) { lo = hi = q; break; } if (vol < want) lo = q; else hi = q; }
      const H = (lo + hi) / 2, f = want / this.pile(z, v, H);   // the last few percent: thicken evenly, so the volume is exact
      for (const i of this.mark) if (this.seen[i] === 2) { const t = (this.top[i] - z[i]) * f, j = this.inside(i); z[i] += t; if (j >= 0) { M.z[j] = z[i]; M.lava[j] += t; X[j] += t; put += t; if (t > 0) M.loose[j] = 0; } } });
    at[0] += dir[0] * go; at[1] += dir[1] * go; const far = Math.max(-at[0], -at[1], at[0] - L, at[1] - L); this.near = far < P.reach; if (far > P.beyond + P.reach) this.live = false;
    return put; }
}

/* ---------- crust pulled apart ----------
   Each fault dips at 60 degrees and flattens out at 15 km. As the block above it slides away by e, the ground there drops by
   e tan(dip) exp(-x tan(dip) / 15 km): the shape of a curved fault with vertical shear. The warm lower crust thins more widely by the same amount.
   Then the plate bends back up, which lifts the block below the fault: that is the mountain. */
class Stretch {
  constructor(n, cell, rand, noise) { this.n = n; this.cell = cell; this.crust = P.thick; this.Te = 5000; const N = n * n, L = n * cell, k = 2 + Math.floor(rand() * 3), wob = noise(n, rand, 3, 3, 0.5), all = []; this.vA = new Float64Array(N); this.vB = new Float64Array(N); this.total = 0;
    const tilt = (rand() - 0.5) * 0.35, side = rand() < 0.5 ? 1 : -1, size = Array.from({ length: k }, () => 0.5 + rand()), sum = size.reduce((p, q) => p + q);
    for (let f = 0; f < k; f++) { const face = rand() < 0.65 ? side : -side, at = L * ((f + 0.5 + 0.3 * (rand() - 0.5)) / k * 0.72 + 0.14), ph = rand() * 6.28, y = new Float64Array(n), p = new Float64Array(n); for (let x = 0; x < n; x++) { const u = x / (n - 1); y[x] = at + tilt * (u - 0.5) * L * 0.5 + 0.035 * L * wob[(f * 37 + 11) % n * n + x]; p[x] = size[f] / sum * (1 + 0.55 * Math.sin(u * (3 + 2 * f) + ph)); } all.push({ face, y, p }); }
    for (let x = 0; x < n; x++) { let s = 0; for (const f of all) s += f.p[x]; for (const f of all) f.p[x] /= s; } this.faults = all; }        // together they always add up to the plates' speed
  step(M, dt, X) { const { n, cell, a, d, faults, vA, vB } = this, N = n * n, L = n * cell, V = M.speed / 1000, T = this.T || (this.T = new Float64Array(N)); T.fill(0);
    for (let x = 1; x < n - 1; x++) { const cum = new Float64Array(n); for (const f of faults) { const e = V * f.p[x], q = P.dip / P.deep; let s = 0; const low = new Float64Array(n);
          for (let y = 1; y < n - 1; y++) { const r = Math.abs(y * cell - f.y[x]) / P.spread; if (r < 1) { low[y] = 1 + Math.cos(Math.PI * r); s += low[y]; } }
          for (let y = 1; y < n - 1; y++) { const lo = Math.max(0, f.face * (y * cell - f.y[x]) - cell / 2), hi = Math.max(0, f.face * (y * cell - f.y[x]) + cell / 2);   // the mean over the cell, so the thinning adds up
            T[x * a + y * d] += e * P.deep * (Math.exp(-lo * q) - Math.exp(-hi * q)) / cell + e * (P.thick - P.deep) * low[y] / (s * cell); }
          for (let y = 0; y < n - 1; y++) cum[y] += (y + 0.5) * cell > f.y[x] ? e : 0; }
        for (let y = 0; y < n - 1; y++) vB[x * a + y * d] = cum[y] - V / 2; for (const f of faults) { const y = Math.max(0, Math.min(n - 2, Math.round(f.y[x] / cell - f.face * 1.5))); f.go = f.go || new Float64Array(n); f.go[x] = cum[y] - V / 2; } }
    const o = this.o || (this.o = new Float64Array(N)), z = M.z; let net = 0;
    const move = (f, from, g) => { carry(f, n, cell, dt, vA, vB, a, d, from, false, o); for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) g(y * n + x, o[y * n + x]); };
    // the ground's own height rides along; what leaves over the edges is part of the stretching
    move(X, 250, (i, v) => { net += v - X[i]; X[i] = v; }); for (let i = 0; i < N; i++) if (T[i]) { X[i] -= T[i] * dt; net -= T[i] * dt; M.rise[i] = -T[i]; } else M.rise[i] = 0;
    move(M.soft, 1, (i, v) => { M.soft[i] = v; }); move(M.cut, 0, (i, v) => { M.cut[i] = v; }); move(M.loose, 0, (i, v) => { M.loose[i] = v; }); for (const f of faults) for (let x = 1; x < n - 1; x++) f.y[x] += f.go[x] * dt; this.total += V * dt; return net; }
}
const Plates = { P, Bend, Collide, Hotspot, Stretch, carry, coarse, shares, fft };
if (typeof module !== 'undefined' && module.exports) module.exports = Plates; else root.Plates = Plates;
})(typeof self !== 'undefined' ? self : this);
