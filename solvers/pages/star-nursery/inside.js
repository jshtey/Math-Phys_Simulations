'use strict';
/* One ball of gas shrinking until hydrogen fusion holds it up. cgs units inside.
   Shape: the Lane-Emden solution, n = 1.5 while it churns (convective), n = 3 once light carries the heat (Eddington's standard model).
   Pressure: ideal gas + light + crowded electrons. Heat leak: light diffusing out. Energy books: dE/dt = fusion - light. */
var INSIDE = (() => {
  const G = 6.6743e-8, MS = 1.98841e33, RS = 6.957e10, LS = 3.828e33, KB = 1.380649e-16, MH = 1.6735e-24, AR = 7.5657e-15, CC = 2.99792458e10, SB = 5.670374e-5, YR = 3.15576e7, PI = Math.PI;
  const X = 0.70, Z = 0.02, MU = 1 / (2 * X + 0.75 * (1 - X - Z) + 0.5 * Z), MUE = 2 / (1 + X), MUI = 1 / (1 / MU - 1 / MUE);
  function laneEmden(n) {                              // theta'' + 2 theta'/x = -theta^n, fourth-order steps
    const h = 0.002, xs = [0], th = [1], m = [0], f = (x, t, d) => -(Math.max(t, 0) ** n) - 2 * d / x; let x = 1e-4, t = 1 - x * x / 6, d = -x / 3;
    for (;;) { const a1 = d, b1 = f(x, t, d), a2 = d + h / 2 * b1, b2 = f(x + h / 2, t + h / 2 * a1, a2), a3 = d + h / 2 * b2, b3 = f(x + h / 2, t + h / 2 * a2, a3), a4 = d + h * b3, b4 = f(x + h, t + h * a3, a4), t1 = t + h / 6 * (a1 + 2 * a2 + 2 * a3 + a4), d1 = d + h / 6 * (b1 + 2 * b2 + 2 * b3 + b4);
      if (t1 <= 0) { const u = t / (t - t1), xe = x + u * h, de = d + u * (d1 - d); xs.push(xe); th.push(0); m.push(-xe * xe * de); return { n, x1: xe, d1: -de, xs, th, m: m.map(v => v / (-xe * xe * de)), conc: xe / (3 * -de) }; }
      x += h; t = t1; d = d1; xs.push(x); th.push(t); m.push(-x * x * d); }
  }
  const P = { 1.5: laneEmden(1.5), 3: laneEmden(3) };
  function thin(p) { const o = [], N = 160; let j = 0; for (let i = 0; i <= N; i++) { const x = p.x1 * i / N; while (j < p.xs.length - 2 && p.xs[j + 1] < x) j++; const w = (x - p.xs[j]) / (p.xs[j + 1] - p.xs[j]); o.push([x, p.th[j] + w * (p.th[j + 1] - p.th[j]), p.m[j] + w * (p.m[j + 1] - p.m[j])]); } return o; }
  for (const k in P) P[k].pts = thin(P[k]);
  /* temperature that gives pressure p at density r. Electrons: ideal and degenerate parts joined in quadrature (Paczynski 1983). */
  function temp(p, r) { const deg = 1.0036e13 * (r / MUE) ** (5 / 3), g = T => { const e = r * KB * T / (MUE * MH); return r * KB * T / (MUI * MH) + Math.hypot(e, deg) + AR * T ** 4 / 3; }; if (g(1) >= p) return 1; let a = 0, b = Math.log(1e10); for (let i = 0; i < 45; i++) { const m = (a + b) / 2; if (g(Math.exp(m)) > p) b = m; else a = m; } return Math.exp(a); }
  /* Fusion heat, erg per gram per second: proton-proton chain and CNO cycle, rates as in Kippenhahn, Weigert & Weiss (2012), eqs 18.63 and 18.65 */
  function fuse(r, T) { if (T < 5e5) return [0, 0]; const t = T / 1e9, t6 = T / 1e6, q = t ** (-1 / 3), scr = Math.min(3, Math.exp(0.188 * Math.sqrt(1.7 * r / t6 ** 3)));
    return [2.57e4 * scr * (1 + 3.82 * t + 1.51 * t * t + 0.144 * t ** 3) * r * X * X * q * q * Math.exp(-3.381 * q), 8.24e25 * Math.max(0, 1 - 2 * t + 3.41 * t * t - 2.43 * t ** 3) * 0.7 * Z * X * r * q * q * Math.exp(-15.231 * q - (t / 0.8) ** 2)]; }
  const opac = (r, T) => 0.2 * (1 + X) + (4.34e25 * 0.3 * Z + 3.68e22 * (1 - Z)) * (1 + X) * r * T ** -3.5;     // electron scattering + Kramers' law (Schwarzschild's constants, gaunt / guillotine factor set to 0.3, a rough middle value)
  function ball(M, R, n) {                             // M, R in Suns
    const p = P[n], m = M * MS, rr = R * RS, rc = p.conc * 3 * m / (4 * PI * rr ** 3), pc = G * m * m / (rr ** 4 * 4 * PI * (n + 1) * p.d1 ** 2), a = rr / p.x1; const prof = []; let pp = 0, cno = 0;
    for (const [x, th, q] of p.pts) { const r = rc * th ** n, T = th > 0 ? temp(pc * th ** (n + 1), r) : 0; prof.push([x / p.x1, r, T, q]); }
    for (let i = 1; i < prof.length; i++) { const A = prof[i - 1], B = prof[i], dm = (B[3] - A[3]) * m, e = fuse((A[1] + B[1]) / 2, (A[2] + B[2]) / 2); pp += e[0] * dm; cno += e[1] * dm; }
    let i = prof.findIndex(v => v[3] > 0.5); const A = prof[i - 2], B = prof[i + 2], C = prof[i], r = C[0] * rr, dT = (A[2] - B[2]) / ((B[0] - A[0]) * rr), Lr = C[2] > 1e4 ? 16 * PI * AR * CC * C[2] ** 3 * r * r * dT / (3 * opac(C[1], C[2]) * C[1]) / 0.5 : 0;   // light diffusing through the half-mass shell, scaled to the whole star
    const Tc = prof[0][2], beta = 1 - AR * Tc ** 4 / 3 / pc;
    return { M, R, n, rc, Tc, pc, beta, prof, pp: pp / LS, cno: cno / LS, Ln: (pp + cno) / LS, Lr: Lr / LS };
  }
  const THAY = M => 4000 * M ** 0.1;                   // surface of a churning star: opacity of cool gas holds it near 4,000 K (Hayashi 1961); rough
  function look(M, R) { const Lh = R * R * (THAY(M) / 5772) ** 4, a = ball(M, R, 3), churn = Lh > a.Lr, b = churn ? ball(M, R, 1.5) : a; b.churn = churn; b.L = churn ? Lh : a.Lr; b.T = 5772 * (b.L / R / R) ** 0.25; return b; }
  class Ball { constructor(M, R) { this.M = M; this.R = R || Math.min(60, 25 * M ** 0.6); this.t = 0; this.s = look(M, this.R); this.done = false; this.dead = false; this.hot = this.s.Tc; }
    step(f = 0.02) {                                   // changes the radius by at most a share f
      const s = this.s, k = 3 / (5 - s.n) * G * (s.M * MS) ** 2 * s.beta / (2 * RS), dR = (s.Ln - s.L) * LS * this.R ** 2 / k, dt = Math.min(f * this.R / Math.abs(dR), 5e8 * YR); let R = this.R + dR * dt; const n = look(this.M, R); if ((n.Ln - n.L) * (s.Ln - s.L) < 0) { let a = this.R, b = R; for (let i = 0; i < 25; i++) { const m = (a + b) / 2, q = look(this.M, m); if ((q.Ln - q.L) * (s.Ln - s.L) < 0) b = m; else a = m; } R = a; this.done = true; }
      this.t += dt / YR; const was = this.R; this.R = R; this.s = look(this.M, R); this.hot = Math.max(this.hot, this.s.Tc);
      if (this.s.Tc < 0.3 * this.hot) { this.dead = true; this.R = was; this.s = look(this.M, was); }   // crowded electrons hold it up and it only cools: a brown dwarf
      return dt / YR; } }
  return { laneEmden, P, ball, look, Ball, fuse, temp };
})();
if (typeof module !== 'undefined') module.exports = INSIDE;
