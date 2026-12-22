/* Numerical solver for Y' = f(x, Y). No page code. Global ODESolver, or require() in Node.

   Main method: Dormand and Prince's Runge-Kutta 5(4) with adaptive steps and its own 4th-order interpolant between steps.
   Stiff equations: when Hairer and Wanner's test says that stability and not accuracy is what limits the step,
   it carries on with Radau IIA, an implicit 5th-order method that stays stable at large steps.
   It never steps over a point where the equation stops making sense: see `status` below. */
(function (root) {
'use strict';
const finite = Y => { for (const v of Y) if (!Number.isFinite(v)) return false; return true; };

// Dormand-Prince coefficients
const C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const A = [[], [1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]];
const E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
const D = [-12715105075 / 11282082432, 0, 87487479700 / 32700410799, -10690763975 / 1880347072, 701980252875 / 199316789632, -1453857185 / 822651844, 69997945 / 29380423];

// Radau IIA, three stages
const S6 = Math.sqrt(6), RC = [(4 - S6) / 10, (4 + S6) / 10, 1];
const RA = [[(88 - 7 * S6) / 360, (296 - 169 * S6) / 1800, (-2 + 3 * S6) / 225], [(296 + 169 * S6) / 1800, (88 + 7 * S6) / 360, (-2 - 3 * S6) / 225], [(16 - S6) / 36, (16 + S6) / 36, 1 / 9]];
const RE = [(-13 - 7 * S6) / 3, (-13 + 7 * S6) / 3, -1 / 3], MU = 3 + Math.cbrt(9) - Math.cbrt(3);

function luSolve(M, b) {   // Gaussian elimination with row swaps; overwrites both, false when singular
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (!(Math.abs(M[p][c]) > 0)) return false;
    if (p !== c) { [M[p], M[c]] = [M[c], M[p]]; [b[p], b[c]] = [b[c], b[p]]; }
    for (let r = c + 1; r < n; r++) { const q = M[r][c] / M[c][c]; if (q) { for (let k = c; k < n; k++) M[r][k] -= q * M[c][k]; b[r] -= q * b[c]; } }
  }
  for (let r = n - 1; r >= 0; r--) { for (let k = r + 1; k < n; k++) b[r] -= M[r][k] * b[k]; b[r] /= M[r][r]; }
  return true;
}
function jacobian(f, x, Y, F, scale) {
  const n = Y.length, J = Array.from({ length: n }, () => new Float64Array(n)), Z = Float64Array.from(Y), G = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const d = 1e-7 * Math.max(Math.abs(Y[j]), 1e-3 * scale[j], 1e-12); let q = d;
    Z[j] = Y[j] + d; f(x, Z, G); if (!finite(G)) { q = -d; Z[j] = Y[j] - d; f(x, Z, G); }
    for (let i = 0; i < n; i++) J[i][j] = (G[i] - F[i]) / q;
    Z[j] = Y[j];
  }
  return J;
}

/* Is a zero of a denominator a real singularity of the equation, or a gap that closes, as in sin(x)/x?
   Step close to it from both sides, and also move a little off the curve. If the slope stays bounded, it closes. */
function closes(p, x, Y, W, scale) {
  const n = p.n, G = new Float64Array(n), Z = new Float64Array(n), m = [];
  for (const e of [1e-3, 1e-5, 1e-7]) {
    let big = 0;
    for (const side of [-1, 1]) for (const off of [0.05, -0.05, e, -e]) {
      for (let i = 0; i < n; i++) Z[i] = Y[i] + off * scale[i] * (i % 2 ? 0.7 : 1);
      p.f(x + side * e * W, Z, G); if (!finite(G)) return false;
      for (const v of G) big = Math.max(big, Math.abs(v));
    }
    m.push(big);
  }
  return m[2] <= 1.5 * m[0] + 1e-9;
}

/* Integrate from x0 to x1, either way. Returns the steps, with
   status.kind:  'done'      reached x1
                 'blowup'    the solution runs off to infinity at a finite x
                 'vertical'  the slope becomes infinite there while the solution itself stays finite
                 'slope'     the slope grows without bound, and the solution slowly does too (a logarithm, say)
                 'singular'  the equation divides by zero there (status.what), and the slope does not stay bounded nearby
                 'domain'    the right side stops being a real number, such as the root of a negative number
                 'huge'      passed 1e100, which is large and not infinite
                 'start'     the equation is not defined at the starting point
                 'jump'      the slope keeps jumping back and forth there, as in y' = -sign(y)
                 'stick'     it has run onto a value that pulls it back from both sides infinitely fast (y^(1/3) or sign(y) at y = 0)
                 'steps'     gave up after maxSteps
   status.what: the thing the equation divides by that is zero there, when there is one. */
function integrate(p, x0, Y0, x1, o = {}) {
  const n = p.n, f = p.f, dir = x1 >= x0 ? 1 : -1, span = Math.abs(x1 - x0), rtol = o.rtol ?? 1e-8, W = o.width || span || 1;
  const hmax = o.hmax ?? W / 60, maxSteps = o.maxSteps ?? 40000, guards = p.guards || [];
  const X = [x0], H = [], R = [];                // step k starts at X[k], has length H[k] and interpolant R[k]
  let x = x0, Y = Float64Array.from(Y0), F = new Float64Array(n), radauFrom = -1, rejected = 0, xEnd = x0;
  const out = (kind, more) => ({ X, H, R, n, dir, xEnd, xStart: x0, status: { kind, x: xEnd, ...more }, steps: H.length, rejected, stiffFrom: radauFrom < 0 ? null : X[radauFrom], Y: Array.from(Y) });
  f(x, Y, F);
  const g0 = guards.map(g => g.g(x, Y));
  if (!finite(F) || !finite(Y)) return out('start', { what: guards.find((g, i) => g0[i] === 0)?.text });
  // error scale: relative to each component, with a floor from the largest it has been
  const most = new Float64Array(n), top0 = Math.max(...Y.map(Math.abs), ...F.map(v => Math.abs(v) * W * 1e-3));
  for (let i = 0; i < n; i++) most[i] = Math.max(Math.abs(Y[i]), 1e-6 * top0, 1e-9);
  const weight = (i, v) => rtol * (Math.abs(v) + 1e-3 * most[i]);
  if (!span) return out('done');
  const K = Array.from({ length: 7 }, () => new Float64Array(n)), T = new Float64Array(n), T6 = new Float64Array(n), YN = new Float64Array(n), FN = new Float64Array(n);
  let h = Math.min(hmax, 1e-4 * W, span), last = false, stiff = 0, calm = 0, radau = !!o.forceStiff, prevErr = 1, badTail = 0, glast = g0, jumps = 0;
  const gmost = g0.map(Math.abs), size = () => Math.max(...most);
  if (radau) radauFrom = 0;
  const hmin = () => 1e-14 * Math.max(Math.abs(x), 1e-2 * W);

  const rkStep = s => {
    K[0].set(F);
    for (let k = 1; k < 7; k++) {
      for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < k; j++) v += A[k][j] * K[j][i]; T[i] = Y[i] + s * v; }
      if (k === 5) T6.set(T); if (k === 6) YN.set(T);
      f(x + C[k] * s, T, K[k]); if (!finite(K[k])) return NaN;
    }
    FN.set(K[6]); if (!finite(YN)) return NaN;
    let e = 0; for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < 7; j++) v += E[j] * K[j][i]; e = Math.max(e, Math.abs(s * v) / weight(i, Math.max(Math.abs(Y[i]), Math.abs(YN[i])))); }
    return e;
  };
  const rkDense = s => { const r = new Float64Array(5 * n); for (let i = 0; i < n; i++) { const d = YN[i] - Y[i], b = s * K[0][i] - d; let q = 0; for (let j = 0; j < 7; j++) q += D[j] * K[j][i]; r.set([Y[i], d, b, d - s * K[6][i] - b, s * q], 5 * i); } return r; };

  let Z = null, J = null;
  const radauStep = s => {
    if (!J) J = jacobian(f, x, Y, F, most);
    for (const r of J) if (!finite(r)) return NaN;
    Z = [0, 1, 2].map(() => new Float64Array(n)); const G = [0, 1, 2].map(() => new Float64Array(n)); let ok = false, was = Infinity;
    for (let it = 0; it < 12 && !ok; it++) {
      for (let k = 0; k < 3; k++) { for (let i = 0; i < n; i++) T[i] = Y[i] + Z[k][i]; f(x + RC[k] * s, T, G[k]); if (!finite(G[k])) return NaN; }
      const M = Array.from({ length: 3 * n }, () => new Float64Array(3 * n)), b = new Float64Array(3 * n);
      for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) {
        let v = -Z[k][i]; for (let l = 0; l < 3; l++) { v += s * RA[k][l] * G[l][i]; for (let j = 0; j < n; j++) M[k * n + i][l * n + j] = (k === l && i === j ? 1 : 0) - s * RA[k][l] * J[i][j]; }
        b[k * n + i] = v;
      }
      if (!luSolve(M, b)) return Infinity;
      let e = 0; for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { Z[k][i] += b[k * n + i]; e = Math.max(e, Math.abs(b[k * n + i]) / weight(i, Y[i] + Z[k][i])); }
      if (!Number.isFinite(e)) return NaN;
      ok = e < 1e-3 || (it > 2 && e < 0.05 && e >= was); if (it > 3 && e > 2 * was) return Infinity; was = e;
    }
    if (!ok) return Infinity;
    for (let i = 0; i < n; i++) YN[i] = Y[i] + Z[2][i];
    f(x + s, YN, FN); if (!finite(FN)) return NaN;
    const est = base => { const M = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => (i === j ? MU / s : 0) - J[i][j])); const b = Float64Array.from({ length: n }, (_, i) => base[i] + (RE[0] * Z[0][i] + RE[1] * Z[1][i] + RE[2] * Z[2][i]) / s); return luSolve(M, b) ? b : null; };
    const size = b => { let e = 0; for (let i = 0; i < n; i++) e = Math.max(e, Math.abs(b[i]) / weight(i, Math.max(Math.abs(Y[i]), Math.abs(YN[i])))); return e; };
    let b = est(F); if (!b) return Infinity; let e = size(b);
    if (e > 1) { for (let i = 0; i < n; i++) T[i] = Y[i] + b[i]; const Q = new Float64Array(n); f(x, T, Q); if (finite(Q)) { b = est(Q); if (b) e = Math.min(e, size(b)); } }
    return e;
  };
  const radauDense = () => {   // the cubic through the start and the three stages
    const r = new Float64Array(5 * n), [a, c] = RC;
    for (let i = 0; i < n; i++) { const d = Z[2][i], u = (Z[0][i] / a - d) / (1 - a), v = (Z[1][i] / c - d) / (1 - c), q = (v - u) / (c - a); r.set([Y[i], d, u - a * q, q, 0], 5 * i); }
    return r;
  };

  for (;;) {
    if (H.length >= maxSteps || (radau && H.length - radauFrom > 8000)) return out('steps');
    if (H.length % 20 === 19 && h < 1e-3 * W) { const c = stuck(); if (c >= 0) return trim(c); }
    last = h >= Math.abs(x1 - x) * (1 - 1e-12); if (last) h = Math.abs(x1 - x);
    const s = dir * h, e = radau ? radauStep(s) : rkStep(s);
    if (!(e <= 1)) {
      rejected++; badTail = Number.isNaN(e) ? badTail + 1 : 0;
      h *= Number.isFinite(e) ? Math.max(0.2, 0.9 * Math.pow(e, radau ? -0.25 : -0.2)) : 0.37;
      if (h < hmin()) { if (!overJump()) return ending(badTail > 2); if (jumps > 60) return out('jump'); }
      continue;
    }
    const r = radau ? radauDense() : rkDense(s), xn = last ? x1 : x + s;
    // does this step pass a zero of something the equation divides by?
    for (let k = 0; k < guards.length; k++) {
      const g = guards[k].g, at = th => { const q = th === 1 ? YN : value(r, n, th); return g(x + th * s, q); }, N = 8, v = [glast[k]];
      for (let j = 1; j <= N; j++) v.push(at(j / N));
      let hit = -1;
      for (let j = 1; j <= N && hit < 0; j++) {
        const a = v[j - 1], b = v[j];
        if (b === 0) hit = j / N;
        else if (a * b < 0) { let lo = (j - 1) / N, hi = j / N, ga = a; for (let q = 0; q < 60; q++) { const m = (lo + hi) / 2, gm = at(m); if (gm * ga > 0) { lo = m; ga = gm; } else hi = m; } if (Math.min(Math.abs(at(lo)), Math.abs(at(hi))) < 1e-6 * Math.max(Math.abs(a), Math.abs(b))) hit = hi; }
        else if (j < N && Math.abs(b) < Math.abs(a) && Math.abs(b) <= Math.abs(v[j + 1])) {   // may touch zero without crossing it
          let lo = (j - 1) / N, hi = (j + 1) / N; for (let q = 0; q < 80; q++) { const m1 = hi - 0.618034 * (hi - lo), m2 = lo + 0.618034 * (hi - lo); if (Math.abs(at(m1)) < Math.abs(at(m2))) hi = m2; else lo = m1; }
          if (Math.abs(at((lo + hi) / 2)) < 1e-10 * Math.abs(a)) hit = (lo + hi) / 2;
        }
      }
      if (hit >= 0) {
        const xs = x + hit * s, Ys = value(r, n, hit);
        if (!closes(p, xs, Ys, W, Array.from(most, (m, i) => Math.max(m, Math.abs(Ys[i]), 1e-3)))) {
          X.push(xs); H.push(s); R.push(r); xEnd = xs; Y = Ys; return out('singular', { what: guards[k].text });
        }
      }
      glast[k] = v[N]; if (Math.abs(v[N]) > gmost[k]) gmost[k] = Math.abs(v[N]);
    }
    if (!radau) {
      let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (K[6][i] - K[5][i]) ** 2; b += (YN[i] - T6[i]) ** 2; }
      if (b > 0 && h < 0.5 * hmax && h * Math.sqrt(a / b) > (rtol < 1e-6 ? 1 : 3.25)) { /* at tight tolerances, accuracy alone keeps this near 0.1 */ calm = 0; stiff++; } else if (stiff && ++calm === 6) stiff = 0;
    }
    X.push(xn); H.push(s); R.push(r); x = xn; xEnd = x; Y = Float64Array.from(YN); F = Float64Array.from(FN); J = null; badTail = 0;
    let big = 0; for (let i = 0; i < n; i++) { const v = Math.abs(Y[i]); if (v > most[i]) most[i] = v; big = Math.max(big, v); }
    if (last) return out('done');
    if (big > 1e100) return out('huge');
    if (stiff >= 15) { radau = true; radauFrom = H.length; stiff = 0; prevErr = 1; }
    const ec = Math.max(e, 1e-10), grow = radau ? 0.9 * Math.pow(ec, -0.25) : 0.9 * Math.pow(ec, -0.17) * Math.pow(prevErr, 0.04);
    prevErr = Math.max(e, 1e-4); h = Math.min(hmax, h * Math.min(radau ? 8 : 10, Math.max(0.2, grow)));
    if (h < hmin()) return ending(false);
  }

  /* The slope may simply jump here, as with step(x - 1). When it is bounded all round this point, cross the jump
     with one tiny straight step, 1e-10 of the picture wide, so the error it makes is about that small too. */
  function overJump() {
    const s = dir * 1e-10 * W, top = Math.max(...F.map(Math.abs)); if (top * W > 1e4 * Math.max(size(), o.height || 1) || Math.abs(x1 - x) < 2 * Math.abs(s)) return false;
    if (!closes(p, x, Y, W, Array.from(most, m => Math.max(m, 1e-3)))) return false;
    f(x + s, Y, FN); if (!finite(FN)) return false;
    const r = new Float64Array(5 * n); for (let i = 0; i < n; i++) { YN[i] = Y[i] + s * FN[i]; r[5 * i] = Y[i]; r[5 * i + 1] = s * FN[i]; }
    f(x + s, YN, FN); if (!finite(FN)) return false;
    x += s; X.push(x); H.push(s); R.push(r); xEnd = x; Y = Float64Array.from(YN); F = Float64Array.from(FN); J = null; badTail = 0; jumps++; h = 1e-6 * W; glast = guards.map(g => g.g(x, Y)); return true;
  }
  /* Is component i held at its value from both sides, by a slope that keeps steepening the closer you look? */
  function stuck() {
    const a = new Float64Array(n), b = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const lam = [1e-7, 1e-9].map(d => { d *= most[i]; T.set(Y); T[i] = Y[i] + d; f(x, T, a); T[i] = Y[i] - d; f(x, T, b); return dir * a[i] < 0 && dir * b[i] > 0 ? Math.abs(a[i] - b[i]) / d : 0; });
      if (lam[1] * W > 1e5 && lam[1] > 4 * lam[0] && lam[0] > 0) return i;
    }
    return -1;
  }
  function trim(c) {   // go back to where it arrived
    let k = H.length; const near = 1e-7 * most[c]; while (k > 1 && Math.abs(R[k - 1][5 * c] - Y[c]) < near) k--;
    X.length = k + 1; H.length = R.length = k; xEnd = X[k]; Y = value(R[k - 1], n, 1); return out('stick', { comp: c });
  }
  function ending(bad) {   // the steps have shrunk to nothing: say why
    const back = d => { const q = xEnd - dir * d * W; return (q - x0) * dir > 0 ? sample({ X, H, R, n, dir, xEnd }, q) : Y0; };
    let comp = 0, ratio = 0; const far = back(1e-3);
    for (let i = 0; i < n; i++) { const q = Math.abs(Y[i]) / Math.max(Math.abs(far[i]), 1e-3); if (q > ratio) { ratio = q; comp = i; } }
    const slope = Math.max(...Array.from(F, v => Math.abs(v))) * W, steep = slope > 1e4 * Math.max(...far.map(Math.abs), 1e-3);
    const zero = guards.find((g, i) => Math.abs(g.g(x, Y)) < 1e-6 * gmost[i]), what = zero?.text;
    if (Math.abs(Y[0]) > 50 * Math.max(Math.abs(far[0]), 1e-3) || (n > 1 && p.system && ratio > 50)) return out('blowup', { comp, sign: Math.sign(Y[p.system ? comp : 0]), what: zero?.onlyX ? what : undefined });
    if (bad && !steep) return out('domain');
    const a = back(1e-5), b = back(1e-8), d1 = Math.abs(a[0] - b[0]), d2 = Math.abs(b[0] - Y[0]);
    return out(d2 > 0.3 * d1 && d2 > 1e-6 * size() ? 'slope' : zero && (zero.onlyX || !steep) ? 'singular' : 'vertical', { what, sign: Math.sign(Y[0]) });
  }
}
function value(r, n, t) {   // the interpolant of one step, t from 0 to 1
  const u = 1 - t, Y = new Float64Array(n);
  for (let i = 0; i < n; i++) { const k = 5 * i; Y[i] = r[k] + t * (r[k + 1] + u * (r[k + 2] + t * (r[k + 3] + u * r[k + 4]))); }
  return Y;
}
function sample(sol, x) {   // the solution at any x that was reached, or null
  const { X, H, R, n, dir } = sol, m = H.length;
  if (!m || (x - X[0]) * dir < 0 || (x - sol.xEnd) * dir > 0) return null;
  let lo = 0, hi = m - 1; while (lo < hi) { const c = (lo + hi + 1) >> 1; if ((x - X[c]) * dir >= 0) lo = c; else hi = c - 1; }
  return value(R[lo], n, (x - X[lo]) / H[lo]);
}

/* Solve both ways from x0 across [lo, hi], then again with a tolerance 100 times tighter, and measure how far apart the two are.
   box: { width, height } of the picture, so that distance is judged as the eye sees it. */
function solve(p, x0, Y0, lo, hi, o = {}) {
  const width = o.width || hi - lo, height = o.height || 1, rtol = o.rtol ?? 1e-8, W = Math.max(width, Math.abs(lo - x0), Math.abs(hi - x0)), opt = { ...o, width: W, hmax: Math.min(width, W) / 60 };
  const sides = [lo, hi].map(b => (b - x0) * (b === lo ? -1 : 1) > 0 ? integrate(p, x0, Y0, b, { ...opt, rtol }) : null);
  const at = x => { const s = x < x0 ? sides[0] : sides[1]; if (x === x0) return Float64Array.from(Y0); return s ? sample(s, x) : null; };
  const res = { x0, Y0: Array.from(Y0), left: sides[0], right: sides[1], at, error: 0, trust: [-Infinity, Infinity], several: several(p, x0, Y0, sides) };
  if (o.check === false) return res;
  const F = new Float64Array(p.n), N = o.samples || 400;
  sides.forEach((s, k) => {
    if (!s || !s.H.length) return;
    const t = integrate(p, x0, Y0, k ? hi : lo, { ...opt, rtol: rtol / 100, maxSteps: 2 * (o.maxSteps ?? 40000) });
    for (let j = 1; j <= N; j++) {
      const x = x0 + (s.xEnd - x0) * j / N, a = sample(s, x), b = sample(t, x); if (!a || !b) break;
      if (x < lo || x > hi) continue;
      p.f(x, a, F); let d = 0;
      for (let i = 0; i < p.n; i++) { if (!p.system && i) break; if (Math.abs(a[i]) > 1e3 * height) continue; d = Math.max(d, Math.abs(a[i] - b[i]) / Math.hypot(1, F[i] * width / height)); }
      if (!Number.isFinite(d)) continue;
      if (d > 0.005 * height) { res.trust[k] = x0 + (s.xEnd - x0) * (j - 1) / N; break; }
      res.error = Math.max(res.error, d);
    }
  });
  return res;
}

/* Textbook methods with a fixed step, to compare with. Stops where stop(x) says so. */
function fixed(p, method, x0, Y0, x1, h) {
  const n = p.n, dir = x1 >= x0 ? 1 : -1, pts = [[x0, ...Y0]], N = Math.min(20000, Math.max(1, Math.ceil(Math.abs(x1 - x0) / h - 1e-9)));
  let Y = Float64Array.from(Y0), T = new Float64Array(n); const k = [0, 1, 2, 3].map(() => new Float64Array(n)), to = (K, s) => { for (let i = 0; i < n; i++) T[i] = Y[i] + s * K[i]; return T; };
  for (let j = 0; j < N; j++) {
    const x = x0 + dir * j * h, s = dir * Math.min(h, Math.abs(x1 - x));
    p.f(x, Y, k[0]); let inc;
    if (method === 'euler') inc = i => k[0][i];
    else if (method === 'heun') { p.f(x + s, to(k[0], s), k[1]); inc = i => (k[0][i] + k[1][i]) / 2; }
    else { p.f(x + s / 2, to(k[0], s / 2), k[1]); p.f(x + s / 2, to(k[1], s / 2), k[2]); p.f(x + s, to(k[2], s), k[3]); inc = i => (k[0][i] + 2 * k[1][i] + 2 * k[2][i] + k[3][i]) / 6; }
    Y = Y.map((v, i) => v + s * inc(i)); if (!finite(Y)) break; pts.push([x + s, ...Y]);
  }
  return pts;
}

/* Does the slope change infinitely fast with y at this point? Then more than one solution may pass through it. */
function maybeSeveral(p, x, Y) {
  const n = p.n, F = new Float64Array(n), G = new Float64Array(n), size = Math.max(1, ...Array.from(Y, Math.abs)); p.f(x, Y, F); if (!finite(F)) return false;
  for (let j = 0; j < n; j++) for (const side of [1, -1]) {
    const L = [1e-4, 1e-10].map(d => { const Z = Float64Array.from(Y); Z[j] += side * d * size; p.f(x, Z, G); return Math.max(...Array.from(G, (v, i) => Math.abs(v - F[i]))) / (d * size); });
    if (Number.isFinite(L[0]) && Number.isFinite(L[1]) && L[1] > 30 * L[0] && L[1] > 30) return true;
  }
  return false;
}

/* The first point on the curve, going out from x0, where that happens. Looks where something under a root reaches zero. */
function several(p, x0, Y0, sides) {
  if (maybeSeveral(p, x0, Float64Array.from(Y0))) return { x: x0, Y: Array.from(Y0) };
  let best = null;
  for (const s of sides) if (s) for (const q of p.roots || []) {
    let a = null, top = 0;
    scan: for (let k = 0; k < s.H.length; k++) for (let j = 0; j <= 4; j++) {
      const x = s.X[k] + s.H[k] * j / 4; if ((x - s.xEnd) * s.dir > 0) break; const Y = value(s.R[k], s.n, j / 4), g = q.g(x, Y); top = Math.max(top, Math.abs(g));
      let hit = null;
      if (a && a.g * g < 0) { let lo = a.x, hi = x; for (let c = 0; c < 50; c++) { const m = (lo + hi) / 2; if (q.g(m, sample(s, m)) * a.g > 0) lo = m; else hi = m; } hit = hi; }
      else if (Math.abs(g) < 1e-9 * top) hit = x;
      if (hit !== null) { const Z = sample(s, hit); if (Z && maybeSeveral(p, hit, Z)) { if (!best || Math.abs(hit - x0) < Math.abs(best.x - x0)) best = { x: hit, Y: Array.from(Z) }; break scan; } }
      a = { x, g };
    }
  }
  return best;
}

/* Points where nothing changes, for an equation that does not mention x. box: [[lo, hi], ...] for each component. */
function equilibria(p, box) {
  const n = p.n, F = new Float64Array(n), found = [], size = box.map(b => b[1] - b[0]);
  const f = Y => { p.f(0, Y, F); return Array.from(F); }, inside = Y => Y.every((v, i) => v >= box[i][0] - 1e-9 * size[i] && v <= box[i][1] + 1e-9 * size[i]);
  if (n === 1) {
    const N = 2000, root = [], g = y => f([y])[0], typical = []; let a = box[0][0], ga = g(a);
    const push = y => { if (Math.abs(y) < 1e-9 * size[0]) y = 0; if (!root.some(q => Math.abs(q - y) < 1e-6 * size[0])) root.push(y); };
    for (let i = 1; i <= N; i++) typical.push(Math.abs(g(box[0][0] + size[0] * i / N))); const mid = typical.filter(Number.isFinite).sort((u, v) => u - v)[N >> 1] || 1;
    if (mid === 0) return null;
    for (let i = 0, v = [ga]; i < N; i++) {
      const b = box[0][0] + size[0] * (i + 1) / N, gb = g(b);
      if (ga === 0) push(a); else if (ga * gb < 0) { let lo = a, hi = b, gl = ga; for (let k = 0; k < 70; k++) { const m = (lo + hi) / 2, gm = g(m); if (gm === 0) { lo = hi = m; break; } if (gm * gl > 0) lo = m; else hi = m; } if (Math.abs(g((lo + hi) / 2)) < 1e-6 * mid) push((lo + hi) / 2); }
      v.push(gb); const k = v.length;   // a zero that only touches, like y^2
      if (k > 2 && Math.abs(v[k - 2]) < Math.abs(v[k - 3]) && Math.abs(v[k - 2]) <= Math.abs(gb) && v[k - 3] * gb > 0) { let lo = a - size[0] / N, hi = b; for (let q = 0; q < 80; q++) { const m1 = hi - 0.618034 * (hi - lo), m2 = lo + 0.618034 * (hi - lo); if (Math.abs(g(m1)) < Math.abs(g(m2))) hi = m2; else lo = m1; } const m = (lo + hi) / 2; if (Math.abs(g(m)) < 1e-10 * mid) push(Math.abs(m) < 1e-7 * size[0] ? 0 : m); }
      a = b; ga = gb;
    }
    if (ga === 0) push(a); if (root.length > 40) return null;
    return root.map(y => { const d = 1e-4 * size[0], l = g(y - d), r = g(y + d); return { Y: [y], kind: l > 0 && r < 0 ? 'stable' : l < 0 && r > 0 ? 'unstable' : l * r > 0 ? 'half-stable' : 'undecided' }; });
  }
  if (n !== 2) return null;
  const N = 15, typical = Math.max(1e-300, ...[0.2, 0.5, 0.83].flatMap(a => [0.17, 0.5, 0.8].map(b => Math.hypot(...f([box[0][0] + a * size[0], box[1][0] + b * size[1]])))).filter(Number.isFinite));
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    let Y = [box[0][0] + size[0] * i / N, box[1][0] + size[1] * j / N], ok = false;
    for (let k = 0; k < 40; k++) {
      const G = f(Y); if (!finite(G)) break; const J = jacobian(p.f, 0, Y, G, size), b = Float64Array.from(G, v => -v); if (!luSolve(J.map(r => r.slice()), b) || !finite(b)) { ok = Math.hypot(...G) < 1e-12 * typical; break; }
      const c = Math.min(1, 0.5 / Math.max(1e-300, Math.abs(b[0]) / size[0], Math.abs(b[1]) / size[1])); Y = Y.map((v, q) => v + c * b[q]);
      if (Math.abs(b[0]) < 1e-12 * size[0] && Math.abs(b[1]) < 1e-12 * size[1]) { ok = true; break; }
    }
    const G = f(Y); if (!ok || !finite(G) || Math.hypot(...G) > 1e-8 * typical || !inside(Y)) continue;
    Y = Y.map((v, q) => Math.abs(v) < 1e-9 * size[q] ? 0 : v);
    if (!found.some(q => Math.abs(q.Y[0] - Y[0]) < 1e-5 * size[0] && Math.abs(q.Y[1] - Y[1]) < 1e-5 * size[1])) found.push({ Y });
    if (found.length > 30) return null;   // a whole line of them, or too many to list
  }
  for (const q of found) {
    const G = f(q.Y), J = jacobian(p.f, 0, q.Y, G, size), tr = J[0][0] + J[1][1], det = J[0][0] * J[1][1] - J[0][1] * J[1][0], sz = Math.max(...J.flatMap(r => Array.from(r, Math.abs)), 1e-300), disc = tr * tr - 4 * det;
    q.kind = Math.abs(det) < 1e-6 * sz * sz ? 'undecided' : det < 0 ? 'saddle' : disc < 0 && Math.abs(tr) < 1e-5 * Math.sqrt(det) ? 'centre' : (tr < 0 ? 'stable ' : 'unstable ') + (disc < -1e-6 * det ? 'spiral' : 'node');
  }
  return found.sort((a, b) => a.Y[0] - b.Y[0] || a.Y[1] - b.Y[1]);
}
const api = { integrate, sample, solve, fixed, value, maybeSeveral, equilibria };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ODESolver = api;
})(typeof self !== 'undefined' ? self : this);
