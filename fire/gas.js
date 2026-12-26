/* gas.js: hot, slow, buoyant, burning gas in 3D, on the processor. The reference that gas-gpu.js is checked against.
   No page code, no libraries. Node: require. Page or worker: load reaction.js first, global FireGas.

     const g = new FireGas({ nx: 32, ny: 32, nz: 64, h: 0.03, T: 293.15 });
     g.S (sources per cell and second) is filled through g.splat(...), then g.step(dt); g.maxdt() is the longest safe step.

   Cells are cubes of side h, cell (i, j, k) at i + nx (j + ny k), z up. Each speed sits on the low side of its cell, with one more plane at the far end.

   THE EQUATIONS (low Mach number: sound is left out, density may change by any factor)
     d(rho Y)/dt + div(rho Y u) = div(rho D grad Y) + reaction + sources       12 numbers per cell, see reaction.js
     d(rho h)/dt + div(rho h u) = div(rho D grad h) + heat of burning - heat radiated + sources
     du/dt + u.grad u = -grad(p)/rho + g (rho_room/rho - 1) + div(nu grad u) - drag of the fuel pieces
     p_room = R T sum(rho Y / W)                                               fixes how fast gas must spread, below
   HOW GAS EXPANDS. After heat and new gas are added, a cell would need more room than it has: theta = R T n / p_room - 1.
     The flow of the next step is made to carry exactly that out: div u = theta / (1 + theta) / dt. So heating, evaporation and burning all push gas by the same law, one step late.
     The leftover theta is the one thing that does not close exactly, and stats() reports it.

   THE METHOD
     Finite volumes, so mass, atoms and energy leave one cell only by entering the next. Face values: second order in space and time with the monotonized central limiter.
     Speeds: fifth-order upwind in space, second order in time (Adams-Bashforth). Pressure: div((1/rho) grad p) by multigrid, with the true density at every face.
     Swirls smaller than a cell: Deardorff's eddy viscosity, 0.1 h sqrt(k), and turbulent Prandtl and Schmidt numbers of 0.5, as in NIST's Fire Dynamics Simulator (SP 1018-1).
     Sides and top are open to the room; the floor is solid. Wind enters at x = 0.

   LEFT OUT: sound, humidity of the room, heat loss to the floor, smoke absorbing heat, and everything smaller than a cell except as above. */
(function (root) {
'use strict';
const R0 = typeof require === 'function' ? require('./reaction.js') : root.FireReaction;
const { N, W, R, A, B } = R0, G = 9.81, iW = [1 / W.O2, 1 / W.CO2, 1 / W.H2O, 1 / W.N2];
const CNU = 0.1, PRT = 0.5;

class Multigrid {        // sum over sides of c (p_neighbor - p) - a p = b, with p = 0 outside; a is the open sides' share
  constructor(nx, ny, nz) {
    this.L = [];
    for (;;) { const n = nx * ny * nz, l = { nx, ny, nz, n }; for (const k of ['cx', 'cy', 'cz', 'a', 'd', 'x', 'y', 'b']) l[k] = new Float64Array(n); this.L.push(l);
      if (nx % 2 || ny % 2 || nz % 2 || Math.min(nx, ny, nz) < 4) break; nx /= 2; ny /= 2; nz /= 2; }
  }
  setup() {              // coarser copies of the coefficients, then one over the diagonal
    this.L.forEach((l, q) => { const { nx, ny, nz, cx, cy, cz, a, d } = l;
      if (q) { const f = this.L[q - 1], X = f.nx, XY = f.nx * f.ny; let c = 0;
        for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) { const e = 2 * i + X * 2 * j + XY * 2 * k;
          cx[c] = (f.cx[e] + f.cx[e + X] + f.cx[e + XY] + f.cx[e + X + XY]) / 16; cy[c] = (f.cy[e] + f.cy[e + 1] + f.cy[e + XY] + f.cy[e + 1 + XY]) / 16; cz[c] = (f.cz[e] + f.cz[e + 1] + f.cz[e + X] + f.cz[e + X + 1]) / 16;
          a[c] = (f.a[e] + f.a[e + 1] + f.a[e + X] + f.a[e + X + 1] + f.a[e + XY] + f.a[e + XY + 1] + f.a[e + XY + X] + f.a[e + XY + X + 1]) / 16; } }
      let c = 0; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++)
        d[c] = 1 / Math.max(a[c] + cx[c] + cy[c] + cz[c] + (i + 1 < nx ? cx[c + 1] : 0) + (j + 1 < ny ? cy[c + nx] : 0) + (k + 1 < nz ? cz[c + nx * ny] : 0), 1e-12);
    });
  }
  sum(l, x, c, i, j, k) { const { nx, ny, nz, cx, cy, cz } = l, m = nx * ny; let s = 0;
    if (i) s += cx[c] * x[c - 1]; if (i + 1 < nx) s += cx[c + 1] * x[c + 1]; if (j) s += cy[c] * x[c - nx]; if (j + 1 < ny) s += cy[c + nx] * x[c + nx]; if (k) s += cz[c] * x[c - m]; if (k + 1 < nz) s += cz[c + m] * x[c + m]; return s; }
  sweep(l, w) { const { nx, ny, nz, x, y, b, d } = l; let c = 0;                      // weighted Jacobi, because a graphics card can do it
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) y[c] = x[c] + w * ((this.sum(l, x, c, i, j, k) - b[c]) * d[c] - x[c]);
    l.x = y; l.y = x; }
  residual(l) { const { nx, ny, nz, x, y, b, d } = l; let c = 0; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) y[c] = b[c] - this.sum(l, x, c, i, j, k) + x[c] / d[c]; }
  cycle(q = 0) { const l = this.L[q], w = Multigrid.w;
    if (q === this.L.length - 1) { const m = Math.max(l.nx, l.ny, l.nz), e = m > 12 ? 4 * m : 12; for (let n = 0; n < e; n++) this.sweep(l, w[n % 2]); return; }
    this.sweep(l, w[0]); this.sweep(l, w[1]); this.residual(l);
    const C = this.L[q + 1], { nx, ny, nz } = C, X = l.nx, XY = l.nx * l.ny, y = l.y; let c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) { const e = 2 * i + X * 2 * j + XY * 2 * k; C.b[c] = (y[e] + y[e + 1] + y[e + X] + y[e + X + 1] + y[e + XY] + y[e + XY + 1] + y[e + XY + X] + y[e + XY + X + 1]) / 8; C.x[c] = 0; }
    this.cycle(q + 1);
    const x = l.x, z = C.x, xy = nx * ny; c = 0;
    for (let k = 0; k < l.nz; k++) { const K = k >> 1, K2 = Math.min(nz - 1, Math.max(0, K + (k & 1 ? 1 : -1)));
      for (let j = 0; j < l.ny; j++) { const J = j >> 1, J2 = Math.min(ny - 1, Math.max(0, J + (j & 1 ? 1 : -1))), a = nx * J + xy * K, b = nx * J2 + xy * K, e = nx * J + xy * K2, f = nx * J2 + xy * K2;
        for (let i = 0; i < l.nx; i++, c++) { const I = i >> 1, I2 = Math.min(nx - 1, Math.max(0, I + (i & 1 ? 1 : -1)));
          x[c] += (27 * z[a + I] + 9 * (z[a + I2] + z[b + I] + z[e + I]) + 3 * (z[b + I2] + z[e + I2] + z[f + I]) + z[f + I2]) / 64; } } }
    this.sweep(l, w[1]); this.sweep(l, w[0]); }
}
Multigrid.w = [1.1, 0.7];   // two different weights damp a wider range of ripples than one

class FireGas {
  constructor(o) {
    Object.assign(this, { nx: 32, ny: 32, nz: 48, h: 0.03, T: 293.15, p: 101325, wind: 0, cycles: 2 }, o);
    const { nx, ny, nz } = this; this.n = nx * ny * nz; this.time = 0; this.steps = 0; this.backend = 'processor';
    this.fuel = { soot: 0.015, rad: 0.3, Tign: 600, Tcrit: 1700, powderK: 0 }; this.cover = null; this.leak = 0.01; this.pilot = [];         // pilot: [x, y, z, radius] of places hot enough to light gas
    this.air = R0.air(this.T, this.p); this.rhoAir = R0.density(this.air);
    const z = n => new Float64Array(n);
    this.s = Array.from({ length: N }, () => z(this.n)); this.s2 = Array.from({ length: N }, () => z(this.n));
    this.S = Array.from({ length: N + 4 }, () => z(this.n));           // sources: 12 numbers per m3 and s, then force x, y, z (N/m3) and drag (1/m)
    for (const k of ['rho', 'Tc', 'th', 'nu', 'q', 'q2', 'ks', 'ir']) this[k] = z(this.n);
    // the three speeds share one layout, with a rim of 3 below and 4 above that holds the room and the floor: speed (i, j, k) is at V0 + i + PX (j + PY k)
    this.PX = nx + 7; this.PY = ny + 7; this.PXY = this.PX * this.PY; this.V0 = 3 * (1 + this.PX + this.PXY); const m = this.PXY * (nz + 7);
    for (const k of ['u', 'v', 'w', 'u2', 'v2', 'w2']) this[k] = z(m); this.F = [z(m), z(m), z(m)]; this.F0 = [z(m), z(m), z(m)];
    this.live = new Uint8Array(N); this.mg = new Multigrid(nx, ny, nz); this.reset();
  }
  reset() { for (let i = 0; i < N; i++) this.s[i].fill(this.air[i]); this.u.fill(this.wind); this.v.fill(0); this.w.fill(0); this.rim(); this.F0.forEach(a => a.fill(0)); this.mg.L[0].x.fill(0); this.q.fill(0); this.time = 0; this.steps = 0; this.dt0 = 0;
    this.tally = { heat: 0, rad: 0, in: z12(), out: z12() }; this.derive(); }
  /* sources: spread over the 8 cells around a point. a: 16 rates in kg/s, W, N, m2 of frontal area times drag number.
     a[9] is not soot but W/K, the contact with something solid: each cell loses a[9] x its own temperature, so put a[9] x the solid's temperature in a[8] and heat always runs from hot to cold */
  splat(x, y, z, a) { const { nx, ny, nz, h, S } = this, fx = x / h - 0.5, fy = y / h - 0.5, fz = z / h - 0.5, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), v = 1 / (h * h * h);
    for (let c = 0; c < 8; c++) { const I = c & 1, J = c >> 1 & 1, K = c >> 2, wt = (I ? fx - i : 1 - fx + i) * (J ? fy - j : 1 - fy + j) * (K ? fz - k : 1 - fz + k) * v; if (!wt) continue;
      const e = cl(i + I, nx) + nx * (cl(j + J, ny) + ny * cl(k + K, nz)); for (let q = 0; q < N + 4; q++) if (a[q]) S[q][e] += wt * a[q]; } }
  clearSources() { for (const a of this.S) a.fill(0); }
  rim() {                // the room outside: calm or windy air beyond the sides and top, a floor that holds the air still. Air drawn in starts at the room's own speed; gas that leaves keeps its speed.
    const far = (q, side, room) => side < 0 ? (q > 0 ? room : q) : side > 0 ? (q < 0 ? room : q) : q;
    const { nx, ny, nz, PX, PXY, V0, u, v, w, wind } = this;
    for (let k = -3; k < nz + 4; k++) for (let j = -3; j < ny + 4; j++) { const full = j < 0 || j > ny || k < 0 || k >= nz; for (let i = -3; i < nx + 4; i++) { if (!full && i >= 0 && i < nx && j < ny) { i = nx - 1; continue; }
      const e = V0 + i + PX * j + PXY * k, K = k < 0 ? -1 - k : k, sg = k < 0 ? -1 : 1, up = K >= nz;
      if (!(i >= 0 && i <= nx && j >= 0 && j < ny && k >= 0 && k < nz)) u[e] = j < 0 || j >= ny || up ? wind : sg * far(u[V0 + cl(i, nx + 1) + PX * j + PXY * K], i < 0 ? -1 : i > nx ? 1 : 0, wind);
      if (!(i >= 0 && i < nx && j >= 0 && j <= ny && k >= 0 && k < nz)) v[e] = i < 0 || i >= nx || up ? 0 : sg * far(v[V0 + i + PX * cl(j, ny + 1) + PXY * K], j < 0 ? -1 : j > ny ? 1 : 0, 0);
      if (!(i >= 0 && i < nx && j >= 0 && j < ny && k >= 0 && k <= nz)) w[e] = i < 0 || i >= nx || j < 0 || j >= ny ? 0 : k < 0 ? -w[V0 + i + PX * j - PXY * k] : far(w[V0 + i + PX * j + PXY * nz], 1, 0); } }
  }
  derive() {             // how much room each cell wants, and the small swirls
    const { nx, ny, nz, n, s, Tc, th, nu, ks, u, v, w, h, p, PX, PXY, V0 } = this, [s0, s1, s2, s3] = s, s11 = s[11]; let big = 0, sum = 0;
    this.temps(); for (let c = 0; c < n; c++) { const e = Math.abs(th[c] = R * Tc[c] * (s0[c] * iW[0] + s1[c] * iW[1] + s2[c] * iW[2] + s3[c] * iW[3] + s11[c]) / p - 1); sum += e; if (e > big) big = e; }
    this.gap = big; this.gapMean = sum / n; this.rim();
    let c = 0; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0, e = V0 + PX * j + PXY * k; i < nx; i++, c++, e++) {     // k = half the square of what a small filter takes away
      const a = (u[e - 1] + u[e + 2] + u[e - PX] + u[e - PX + 1] + u[e + PX] + u[e + PX + 1] + u[e - PXY] + u[e - PXY + 1] + u[e + PXY] + u[e + PXY + 1] - 5 * (u[e] + u[e + 1])) / 24;
      const b = (v[e - PX] + v[e + 2 * PX] + v[e - 1] + v[e - 1 + PX] + v[e + 1] + v[e + 1 + PX] + v[e - PXY] + v[e - PXY + PX] + v[e + PXY] + v[e + PXY + PX] - 5 * (v[e] + v[e + PX])) / 24;
      const d = (w[e - PXY] + w[e + 2 * PXY] + w[e - 1] + w[e - 1 + PXY] + w[e + 1] + w[e + 1 + PXY] + w[e - PX] + w[e - PX + PXY] + w[e + PX] + w[e + PX + PXY] - 5 * (w[e] + w[e + PXY])) / 24;
      const q = ks[c] = 0.5 * (a * a + b * b + d * d), t = Tc[c] / 293.15; nu[c] = CNU * h * Math.sqrt(q) + 1.5e-5 * t * Math.sqrt(t); }
  }
  /* cover: { x, y, r, z0, z1, open }: a wall from z0 to z1. Closed: a round lid. open: a square chimney without ends, r is half its width. Put its walls on even cell lines: the coarse grids of the pressure step then see them.
     A round or misplaced chimney leaves an error of 80% in the pressure and the flow blows up; a square one 1%, with a wall that lets 5% through and twice the cycles */
  inside(i, j, k) { const c = this.cover; if (!c) return 0; const h = this.h, x = (i + 0.5) * h - c.x, y = (j + 0.5) * h - c.y, z = (k + 0.5) * h; return z < c.z1 && z > c.z0 && (c.open ? Math.abs(x) < c.r && Math.abs(y) < c.r : x * x + y * y < c.r * c.r) ? 1 : 0; }
  maxdt(cfl = 0.5) { const { nx, ny, nz, u, v, w, nu, h, PX, PXY, V0 } = this; let m = 1e-9, d = 0, c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0, e = V0 + PX * j + PXY * k; i < nx; i++, c++, e++) {
      const s = Math.max(Math.abs(u[e]), Math.abs(u[e + 1])) + Math.max(Math.abs(v[e]), Math.abs(v[e + PX])) + Math.max(Math.abs(w[e]), Math.abs(w[e + PXY])); if (s > m) m = s; if (nu[c] > d) d = nu[c]; }
    this.fast = m; return Math.min(cfl * h / m, h * h / (8 * d / PRT), Math.sqrt(h / G) * 0.35); }
  step(dt) {
    const { nx, ny, nz, n, h, s, s2, S, Tc, air, tally } = this, xy = nx * ny, h3 = h * h * h;
    /* 1. carry and mix the 12 numbers */
    for (let q = 0; q < N; q++) { const a = s2[q], b = s[q], z = S[q], K = S[9]; let t = 0; for (let c = 0; c < n; c++) { const d = q === 8 ? dt * (z[c] - K[c] * Tc[c]) : q === 9 ? 0 : dt * z[c], x = b[c]; a[c] = (x < 1e-25 && x > -1e-25 ? 0 : x) + d; t += d; } tally.in[q] += t * h3; }
    this.carry(dt, 0, 1, nx); this.carry(dt, 1, nx, ny); this.carry(dt, 2, xy, nz);
    this.s = s2; this.s2 = s;
    /* 2. burn */
    const o = this.fuel, pl = this.pilot && this.pilot.length ? this.pilot : null, t = new Float64Array(N), H = this.q2, was = this.q, ks = this.ks, now = this.s, Dm = 2e-5, tg = Math.sqrt(2 * h / G); let burned = 0, c = 0;
    this.temps();
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) { H[c] = 0; if (!(now[7][c] > 1e-3)) continue;      // lit: a flame was burning here or in a touching cell one step ago
      let hot = Tc[c], lit = was[c]; if (i) { hot = Math.max(hot, Tc[c - 1]); lit += was[c - 1]; } if (i + 1 < nx) { hot = Math.max(hot, Tc[c + 1]); lit += was[c + 1]; } if (j) { hot = Math.max(hot, Tc[c - nx]); lit += was[c - nx]; } if (j + 1 < ny) { hot = Math.max(hot, Tc[c + nx]); lit += was[c + nx]; } if (k) { hot = Math.max(hot, Tc[c - xy]); lit += was[c - xy]; } if (k + 1 < nz) { hot = Math.max(hot, Tc[c + xy]); lit += was[c + xy]; }
      if (lit > 0) hot = 1e4; else if (pl) for (const z of pl) if (((i + 0.5) * h - z[0]) ** 2 + ((j + 0.5) * h - z[1]) ** 2 + ((k + 0.5) * h - z[2]) ** 2 < z[3] * z[3]) hot = 1e4;
      // among straws and twigs the same contact that evens out the heat also brings the O2 to the fuel gas (Lewis analogy): rate W/K per m3 over density x cp
      const tau = 1 / (1 / Math.min(h * h / Dm, 0.4 * h / Math.sqrt(2 / 3 * ks[c] + 1e-12), tg) + S[9][c] / (1100 * this.rho[c])); for (let q = 0; q < N; q++) t[q] = now[q][c];
      const e = R0.react(t, Tc[c], hot, dt, { ...o, tau }); if (e) { for (let q = 0; q < N; q++) now[q][c] = t[q]; H[c] = e / dt; burned += e; } }
    this.q = H; this.q2 = was; tally.heat += burned * h ** 3; tally.rad += o.rad * burned * h ** 3; this.power = burned * h ** 3 / dt;
    this.temps();
    /* 3. forces on the flow, 4. pressure */
    this.forces(dt); this.project(dt); this.derive(); this.time += dt; this.steps++; this.dt0 = dt;
  }
  carry(dt, dir, D, m) { // across every face in one direction: what the flow carries (upwind value with a limited slope) and what small swirls mix
    const { nx, ny, nz, s, s2, nu, rho, ir, air, tally, h, PX, PXY, V0 } = this, vel = [this.u, this.v, this.w][dir], E = [1, PX, PXY][dir], l = dt / h, h3 = h ** 3, g = dt / (h * h) / PRT * 0.25, wall = !!this.cover && !(dir === 2 && this.cover.open), row = this.row ||= new Float64Array(Math.max(nx, ny, nz) + 1), mix = this.row2 ||= new Float64Array(row.length), lines = [ny * nz, nx * nz, nx * ny][dir];
    for (let q = 0; q < N; q++) { const a = s[q]; let any = air[q] !== 0; if (!any) for (let c = 0; c < a.length; c++) if (a[c] !== 0) { any = true; break; } this.live[q] = any; }
    for (let L = 0; L < lines; L++) {
      let c0, e0, i = 0, j = 0, k = 0;
      if (dir === 0) { j = L % ny; k = L / ny | 0; } else if (dir === 1) { i = L % nx; k = L / nx | 0; } else { i = L % nx; j = L / nx | 0; }
      c0 = i + nx * (j + ny * k); e0 = V0 + i + PX * j + PXY * k;
      for (let f = 0; f <= m; f++) row[f] = l * vel[e0 + f * E];
      for (let f = 1; f < m; f++) { const c = c0 + f * D; mix[f] = wall && this.inside(i + (dir === 0 ? f : 0), j + (dir === 1 ? f : 0), k + (dir === 2 ? f : 0)) !== this.inside(i + (dir === 0 ? f - 1 : 0), j + (dir === 1 ? f - 1 : 0), k + (dir === 2 ? f - 1 : 0)) ? 0 : g * (nu[c] + nu[c - D]) * (rho[c] + rho[c - D]); }
      for (let q = 0; q < N; q++) { if (!this.live[q]) continue; const a = s[q], b = s2[q], room = air[q]; let F = row[0] * (row[0] > 0 ? room : a[c0]), out = -F;
        for (let f = 1; f <= m; f++) { const c = c0 + f * D, B = c - D; let H;
          if (f === m) { H = row[m] * (row[m] > 0 ? a[B] : room); out += H; }
          else { const U = row[f], P = a[B], Q = a[c], d = Q - P; let up;
            if (U > 0) { const x = P - a[f > 1 ? B - D : B]; up = P; if (x * d > 0) { const sg = x > 0 ? 1 : -1; up += 0.5 * (1 - U) * sg * Math.min(0.5 * (x + d) * sg, 2 * x * sg, 2 * d * sg); } }
            else { const x = a[f + 1 < m ? c + D : c] - Q; up = Q; if (x * d > 0) { const sg = x > 0 ? 1 : -1; up -= 0.5 * (1 + U) * sg * Math.min(0.5 * (x + d) * sg, 2 * x * sg, 2 * d * sg); } }
            H = U * up - mix[f] * (Q * ir[c] - P * ir[B]); }
          b[B] += F - H; F = H; }
        tally.out[q] += out * h3; }
    }
  }
  temps() { const { n, s, rho, Tc, ir } = this, [s0, s1, s2, s3, s4, s5, s6, , s8, s9, s10] = s;
    for (let c = 0; c < n; c++) { const o = s0[c], d = s1[c], w = s2[c], m = s3[c], f = s4[c] + s5[c] + s6[c], y = s9[c], z = s10[c], r = o + d + w + m + f + y + z, a = o * A[0] + d * A[1] + w * A[2] + m * A[3] + f * A[4] + y * A[9] + z * A[10], b = o * B[0] + d * B[1] + w * B[2] + m * B[3] + f * B[4];
      rho[c] = r; ir[c] = 1 / r; Tc[c] = 2 * s8[c] / (a + Math.sqrt(Math.max(a * a + 2 * b * s8[c], 0))); } }
  forces(dt) {
    const { nx, ny, nz, h, u, v, w, nu, rho, S, rhoAir, PX, PXY, V0, F, F0 } = this, xy = nx * ny, r = this.dt0 ? dt / this.dt0 : 0, a1 = 1 + 0.5 * r, a0 = -0.5 * r, d60 = 1 / (60 * h), i2 = 1 / (h * h), dr = S[N + 3];
    const one = (dir, q, o, F, P, E, D, m1, m2, m3, b, c, B, C, blow, lift) => {      // q: the speed in this direction; b, c: the two others, B, C their strides
      for (let k = 0; k < m3; k++) for (let j = 0; j < m2; j++) for (let i = 0; i < m1; i++) { const e = V0 + i + PX * j + PXY * k, f = dir === 0 ? i : dir === 1 ? j : k, top = dir === 0 ? nx : dir === 1 ? ny : nz, at = i + nx * j + xy * k, Q = f < top ? at : at - D, L = f > 0 ? at - D : at;
        const near = Math.min(i, m1 - 1 - i, j, m2 - 1 - j, m3 - 1 - k); let a, z, a2, z2, a3, z3;      // more smoothing beside the open sides, where swirls leave the box
        const U = q[e], Vb = 0.25 * (b[e] + b[e - E] + b[e + B] + b[e + B - E]), Vc = 0.25 * (c[e] + c[e - E] + c[e + C] + c[e + C - E]);
        let g = 0.5 * (nu[L] + nu[Q]) * i2 * (q[e - 1] + q[e + 1] + q[e - PX] + q[e + PX] + q[e - PXY] + q[e + PXY] - 6 * U);
        a = q[e + E]; z = q[e - E]; a2 = q[e + 2 * E]; z2 = q[e - 2 * E]; a3 = q[e + 3 * E]; z3 = q[e - 3 * E]; g -= d60 * (U * (45 * (a - z) - 9 * (a2 - z2) + a3 - z3) + Math.abs(U) * (20 * U - 15 * (a + z) + 6 * (a2 + z2) - a3 - z3 + (near < 4 ? 5 * (6 * U - 4 * (a + z) + a2 + z2) : 0)));
        a = q[e + B]; z = q[e - B]; a2 = q[e + 2 * B]; z2 = q[e - 2 * B]; a3 = q[e + 3 * B]; z3 = q[e - 3 * B]; g -= d60 * (Vb * (45 * (a - z) - 9 * (a2 - z2) + a3 - z3) + Math.abs(Vb) * (20 * U - 15 * (a + z) + 6 * (a2 + z2) - a3 - z3 + (near < 4 ? 5 * (6 * U - 4 * (a + z) + a2 + z2) : 0)));
        a = q[e + C]; z = q[e - C]; a2 = q[e + 2 * C]; z2 = q[e - 2 * C]; a3 = q[e + 3 * C]; z3 = q[e - 3 * C]; g -= d60 * (Vc * (45 * (a - z) - 9 * (a2 - z2) + a3 - z3) + Math.abs(Vc) * (20 * U - 15 * (a + z) + 6 * (a2 + z2) - a3 - z3 + (near < 4 ? 5 * (6 * U - 4 * (a + z) + a2 + z2) : 0)));
        F[e] = g; const rr = 2 / (rho[L] + rho[Q]), push = 0.5 * (blow[L] + blow[Q]) * rr + (lift ? G * (rhoAir * rr - 1) : 0), hold = 0.25 * (dr[L] + dr[Q]);
        o[e] = (U + dt * (a1 * g + a0 * P[e] + push)) / (1 + (hold ? dt * hold * Math.sqrt(U * U + Vb * Vb + Vc * Vc) : 0)); } };
    one(0, u, this.u2, F[0], F0[0], 1, 1, nx + 1, ny, nz, v, w, PX, PXY, S[N], false);
    one(1, v, this.v2, F[1], F0[1], PX, nx, nx, ny + 1, nz, u, w, 1, PXY, S[N + 1], false);
    one(2, w, this.w2, F[2], F0[2], PXY, xy, nx, ny, nz + 1, u, v, 1, PX, S[N + 2], true);
    let t = this.u; this.u = this.u2; this.u2 = t; t = this.v; this.v = this.v2; this.v2 = t; t = this.w; this.w = this.w2; this.w2 = t; this.F = F0; this.F0 = F;
  }
  project(dt) {
    const { nx, ny, nz, h, u, v, w, rho, n, s, p, Tc, wind, PX, PXY, V0 } = this, xy = nx * ny, l = this.mg.L[0], { cx, cy, cz, a, b } = l, i2 = 1 / (h * h), wall = !!this.cover, leak = this.cover && this.cover.open ? 0.05 : this.leak; let c = 0;
    a.fill(0);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0, e = V0 + PX * j + PXY * k; i < nx; i++, c++, e++) {
      const r = rho[c], me = wall ? this.inside(i, j, k) : 0, o = 2 * i2 / r; let X = 0, Y = 0, Q = 0;
      if (i) X = 2 * i2 / (r + rho[c - 1]); else if (wind > 0) u[e] = wind; else a[c] += o; if (i === nx - 1) a[c] += o;
      if (j) Y = 2 * i2 / (r + rho[c - nx]); else a[c] += o; if (j === ny - 1) a[c] += o;
      if (k) Q = 2 * i2 / (r + rho[c - xy]); else w[e] = 0; if (k === nz - 1) a[c] += o;
      if (wall) { if (i && me !== this.inside(i - 1, j, k)) { X *= leak; u[e] = 0; } if (j && me !== this.inside(i, j - 1, k)) { Y *= leak; v[e] = 0; } if (k && !this.cover.open && me !== this.inside(i, j, k - 1)) { Q *= leak; w[e] = 0; } }
      cx[c] = X; cy[c] = Y; cz[c] = Q;
    }
    c = 0; const [s0, s1, s2, s3] = s, s11 = s[11];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0, e = V0 + PX * j + PXY * k; i < nx; i++, c++, e++) { const t = R * Tc[c] * (s0[c] * iW[0] + s1[c] * iW[1] + s2[c] * iW[2] + s3[c] * iW[3] + s11[c]) / p - 1;
      b[c] = ((u[e + 1] - u[e] + v[e + PX] - v[e] + w[e + PXY] - w[e]) / h - t / (1 + t) / dt) / dt; }
    this.mg.setup(); for (let q = 0; q < this.cycles * (this.cover && this.cover.open ? 2 : 1); q++) this.mg.cycle(0);
    if (this.check) { this.mg.residual(l); let m = 0, z = 0; for (c = 0; c < n; c++) { z += b[c] ** 2; m += l.y[c] ** 2; } this.left = Math.sqrt(m / z); }
    const x = l.x, d = dt * h; c = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0, e = V0 + PX * j + PXY * k; i < nx; i++, c++, e++) { const g = 2 * i2 / rho[c] * d * x[c];
      if (i) u[e] -= d * cx[c] * (x[c] - x[c - 1]); else if (!(wind > 0)) u[e] -= g; if (i === nx - 1) u[e + 1] += g;
      if (j) v[e] -= d * cy[c] * (x[c] - x[c - nx]); else v[e] -= g; if (j === ny - 1) v[e + PX] += g;
      if (k) w[e] -= d * cz[c] * (x[c] - x[c - xy]); if (k === nz - 1) w[e + PXY] += g; }
  }
  /* the gas in blocks of 4 x 4 x 4 cells, 8 numbers each: T, O2 mass share, density, u, v, w, heat released (W), fuel gas share; and the heat released level by level */
  coarse() { const c = 4, { nx, ny, nz, h, s, rho, Tc, u, v, w, q, V0, PX, PXY } = this, X = nx / c | 0, Y = ny / c | 0, Z = nz / c | 0, f = this.cf ||= new Float32Array(8 * X * Y * Z), k3 = 1 / c ** 3, h3 = h ** 3, level = new Float64Array(Z); let Tmax = 0, O2min = 1; f.fill(0);
    for (let k = 0; k < Z * c; k++) for (let j = 0; j < Y * c; j++) for (let i = 0; i < X * c; i++) { const e = i + nx * (j + ny * k), a = 8 * ((i >> 2) + X * ((j >> 2) + Y * (k >> 2))), p = V0 + i + PX * j + PXY * k, r = rho[e], Yo = s[0][e] / r; f[a] += Tc[e] * k3; f[a + 1] += Yo * k3; f[a + 2] += r * k3; f[a + 3] += 0.5 * (u[p] + u[p + 1]) * k3; f[a + 4] += 0.5 * (v[p] + v[p + PX]) * k3; f[a + 5] += 0.5 * (w[p] + w[p + PXY]) * k3; f[a + 6] += q[e] * h3; f[a + 7] += (s[4][e] + s[5][e] + s[6][e]) / r * k3; level[k >> 2] += q[e] * h3; if (Tc[e] > Tmax) Tmax = Tc[e]; if (Yo < O2min) O2min = Yo; }
    return { nx: X, ny: Y, nz: Z, h: h * c, f, level, Tmax, O2min: O2min * 100 / 1.107 }; }
  totals() { return this.s.map(a => { let t = 0; for (let c = 0; c < a.length; c++) t += a[c]; return t * this.h ** 3; }); }
  /* what the fuel feels: at points (x, y, z), 8 numbers each: T and O2 mass share (weighted like splat), lowest density of the 8 cells around, u, v, w, lowest O2 in kg/m3, heat being released in W/m3 */
  probe(pts, m, out) { const { nx, ny, nz, h, s, rho, Tc, u, v, w } = this; for (let q = 0; q < m; q++) { const i = cl(Math.floor(pts[4 * q] / h), nx), j = cl(Math.floor(pts[4 * q + 1] / h), ny), k = cl(Math.floor(pts[4 * q + 2] / h), nz), c = i + nx * (j + ny * k), e = this.V0 + i + this.PX * j + this.PXY * k, x = pts[4 * q] / h - 0.5, y = pts[4 * q + 1] / h - 0.5, z = pts[4 * q + 2] / h - 0.5, I = Math.floor(x), J = Math.floor(y), K = Math.floor(z); let T = 0, o = 0, least = 1e9, r = 1e9, fl = 0;
      for (let b = 0; b < 8; b++) { const f = b & 1, g = b >> 1 & 1, l = b >> 2, d = cl(I + f, nx) + nx * (cl(J + g, ny) + ny * cl(K + l, nz)); const wt = (f ? x - I : 1 - x + I) * (g ? y - J : 1 - y + J) * (l ? z - K : 1 - z + K); T += Tc[d] * wt; o += s[0][d] / rho[d] * wt; least = Math.min(least, s[0][d]); r = Math.min(r, rho[d]); fl += this.q[d] * wt; }
      out[8 * q] = T; out[8 * q + 1] = o; out[8 * q + 2] = r; out[8 * q + 3] = 0.5 * (u[e] + u[e + 1]); out[8 * q + 4] = 0.5 * (v[e] + v[e + this.PX]); out[8 * q + 5] = 0.5 * (w[e] + w[e + this.PXY]); out[8 * q + 6] = least; out[8 * q + 7] = fl; } return out; }
}
const cl = (i, n) => i < 0 ? 0 : i >= n ? n - 1 : i, z12 = () => new Float64Array(N);
FireGas.Multigrid = Multigrid; FireGas.G = G;
if (typeof module === 'object' && module.exports) module.exports = FireGas; else root.FireGas = FireGas;
})(typeof globalThis !== 'undefined' ? globalThis : this);
