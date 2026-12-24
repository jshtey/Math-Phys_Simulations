/* quantum-solver.js: 1D Schrodinger solver, no dependencies, no DOM.
 *
 * Units: hbar = m = 1.   H = -1/2 d2/dx2 + V(x, t)
 * Grid:  x_i = -L/2 + i h, i = 1..n, with psi = 0 at both ends (hard walls).
 *
 * Space: Numerov (compact 4th order). With d2 the second difference and
 *        M = 1 + d2/12, the discrete Hamiltonian is H = -(1/2h^2) M^-1 d2 + V.
 *        M and d2 commute, so H is Hermitian: its eigenstates are orthonormal
 *        under sum(a*b)*h, and Crank-Nicolson keeps the norm to round-off.
 *
 * Works as a plain <script> (global QM) or with require() in Node.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.QM = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function grid(L, intervals) {
    const n = intervals - 1, h = L / intervals, x = new Float64Array(n);
    // built from the center outwards so that x[i] === -x[n-1-i] exactly
    for (let i = 0; i < n; i++) x[i] = (i - (n - 1) / 2) * h;
    return { L, n, h, x };
  }

  /* Number of eigenvalues below E: negative pivots of the Numerov matrix A(E). */
  function countBelow(V, h, E) {
    const h2 = h * h, n = V.length;
    let q = Infinity, c = 0;
    for (let i = 0; i < n; i++) {
      const s = 2 * h2 * (E - V[i]);
      q = 2 - s / (1 + s / 12) - 1 / q;
      if (q === 0) q = 1e-300;
      if (q < 0) c++;
    }
    return c;
  }

  const mirror = (V) => {
    for (let i = 0, j = V.length - 1; i < j; i++, j--)
      if (Math.abs(V[i] - V[j]) > 1e-10 * (1 + Math.abs(V[i]))) return false;
    return true;
  };

  /* Lowest K eigenstates. Returns { E: Float64Array(K), psi: [Float64Array(n)] }.
   * Bisection on countBelow isolates each level, then a Rayleigh-type
   * correction from a twisted factorization polishes it. */
  function eigenstates(V, h, K) {
    const n = V.length, h2 = h * h;
    let vmin = Infinity, vmax = -Infinity;
    for (let i = 0; i < n; i++) { vmin = Math.min(vmin, V[i]); vmax = Math.max(vmax, V[i]); }
    let top = vmin + 1;
    while (countBelow(V, h, top) < K) top = vmin + (top - vmin) * 2;
    const lo = new Float64Array(K).fill(vmin), hi = new Float64Array(K).fill(top);
    const E = new Float64Array(K), psi = [], even = mirror(V);
    const d = new Float64Array(n), w = new Float64Array(n), f = new Float64Array(n), b = new Float64Array(n);

    const split = (k) => {
      const mid = 0.5 * (lo[k] + hi[k]), c = countBelow(V, h, mid);
      for (let j = k; j < K; j++) {
        if (j < c) { if (mid < hi[j]) hi[j] = mid; }
        else if (mid > lo[j]) lo[j] = mid;
      }
    };

    // Null vector of A(e); returns the energy correction.
    const twisted = (e, phi, avoid) => {
      for (let i = 0; i < n; i++) {
        const s = 2 * h2 * (e - V[i]);
        w[i] = 1 + s / 12; d[i] = 2 - s / w[i];
      }
      f[0] = d[0]; for (let i = 1; i < n; i++) f[i] = d[i] - 1 / (f[i - 1] || 1e-300);
      b[n - 1] = d[n - 1]; for (let i = n - 2; i >= 0; i--) b[i] = d[i] - 1 / (b[i + 1] || 1e-300);
      let k = 0, best = Infinity, g = 0;
      for (let i = 0; i < n; i++) {
        if (avoid && avoid[i]) continue;
        const gi = f[i] + b[i] - d[i];
        if (Math.abs(gi) < best) { best = Math.abs(gi); k = i; g = gi; }
      }
      phi[k] = 1;
      for (let i = k - 1; i >= 0; i--) phi[i] = phi[i + 1] / (f[i] || 1e-300);
      for (let i = k + 1; i < n; i++) phi[i] = phi[i - 1] / (b[i] || 1e-300);
      let s = 0;
      for (let i = 0; i < n; i++) { phi[i] /= w[i]; s += phi[i] * phi[i]; }
      return g / (2 * h2 * s);
    };

    const dot = (a, c) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * c[i]; return s * h; };
    const scale = (a, s) => { for (let i = 0; i < n; i++) a[i] *= s; };

    for (let k = 0; k < K; k++) {
      const tol = (e) => 4e-15 * (Math.abs(e) + Math.abs(vmin) + 1);
      // isolate level k from its neighbors
      let guard = 0;
      while (guard++ < 60 && hi[k] - lo[k] > tol(hi[k]) &&
             !(countBelow(V, h, lo[k]) === k && countBelow(V, h, hi[k]) === k + 1 &&
               hi[k] - lo[k] < 0.02 * (1 + hi[k] - vmin))) split(k);
      const v = new Float64Array(n);
      let e = 0.5 * (lo[k] + hi[k]);
      for (let it = 0; it < 40; it++) {
        const de = twisted(e, v);
        if (Math.abs(de) < 1e-13 * (1 + Math.abs(e))) { e += de; break; }
        if (e + de > lo[k] && e + de < hi[k]) e += de;
        else { if (hi[k] - lo[k] <= tol(e)) break; split(k); e = 0.5 * (lo[k] + hi[k]); }
      }
      E[k] = e;

      // a symmetric potential has states of parity (-1)^k; impose it exactly
      if (even) {
        const sg = k % 2 ? -1 : 1;
        let keep = 0, tot = 0;
        for (let i = 0; i < n; i++) { const p = 0.5 * (v[i] + sg * v[n - 1 - i]); keep += p * p; tot += v[i] * v[i]; }
        if (keep < 1e-3 * tot) for (let i = 0; i < n / 2; i++) v[i] = -v[i]; // numerically degenerate pair
        for (let i = 0, j = n - 1; i <= j; i++, j--) {
          const p = 0.5 * (v[i] + sg * v[j]); v[i] = p; v[j] = sg * p;
        }
      }
      scale(v, 1 / Math.sqrt(dot(v, v)));

      // clean up nearly degenerate neighbors
      const near = [];
      for (let j = k - 1; j >= 0 && E[k] - E[j] < 1e-3; j--) near.push(psi[j]);
      if (near.length) {
        const sweep = () => { for (let r = 0; r < 2; r++) for (const u of near) { const c = dot(u, v); for (let i = 0; i < n; i++) v[i] -= c * u[i]; } };
        sweep();
        if (dot(v, v) < 0.25) { // landed on a state we already have: start from where those are small
          const avoid = new Uint8Array(n);
          for (const u of near) { let m = 0; for (const a of u) m = Math.max(m, a * a); for (let i = 0; i < n; i++) if (u[i] * u[i] > 1e-2 * m) avoid[i] = 1; }
          twisted(e, v, avoid); scale(v, 1 / Math.sqrt(dot(v, v))); sweep();
        }
        scale(v, 1 / Math.sqrt(dot(v, v)));
      }

      // sign convention: the leftmost lobe is positive
      let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(v[i]));
      let i = 0; while (Math.abs(v[i]) < 0.05 * m) i++;
      if (v[i] < 0) scale(v, -1);
      psi.push(v);
    }
    return { E, psi };
  }

  /* c_n = <n|psi> */
  function project(psi, re, im, h) {
    const K = psi.length, cr = new Float64Array(K), ci = new Float64Array(K);
    for (let k = 0; k < K; k++) {
      const p = psi[k]; let a = 0, b = 0;
      for (let i = 0; i < re.length; i++) { a += p[i] * re[i]; b += p[i] * im[i]; }
      cr[k] = a * h; ci[k] = b * h;
    }
    return { cr, ci };
  }

  /* psi(x,t) = sum c_n exp(-i E_n t) phi_n(x): exact in time for a fixed potential */
  function superpose(states, cr, ci, t, re, im) {
    re.fill(0); im.fill(0);
    for (let k = 0; k < cr.length; k++) {
      if (cr[k] * cr[k] + ci[k] * ci[k] < 1e-14) continue;
      const a = Math.cos(states.E[k] * t), b = -Math.sin(states.E[k] * t);
      const r = cr[k] * a - ci[k] * b, s = cr[k] * b + ci[k] * a, p = states.psi[k];
      for (let i = 0; i < re.length; i++) { re[i] += r * p[i]; im[i] += s * p[i]; }
    }
  }

  /* One Crank-Nicolson step for any V. Pass V at the middle of the step,
   * V(x, t + dt/2), for second order in time. Eref is taken out of V and put
   * back as an exact phase, which shrinks the time error. */
  function makeStepper(n, h) {
    const cr = new Float64Array(n), ci = new Float64Array(n), dr = new Float64Array(n), di = new Float64Array(n);
    const Z = 1e-30; // adding and taking away 1e-30 turns anything below about 1e-46 into 0; numbers near 1e-310 make a processor 100 times slower
    return function step(re, im, V, dt, Eref) {
      Eref = Eref || 0;
      // [M + i dt/2 (K + M V)] psi' = [M - i dt/2 (K + M V)] psi
      const od = 1 / 12, md = 10 / 12, ko = -0.5 / (h * h), kd = 1 / (h * h), a = dt / 2;
      let pr = 0, pi = 0; // previous c', d' live in the arrays
      for (let i = 0; i < n; i++) {
        const v = V[i] - Eref, vl = i ? V[i - 1] - Eref : 0, vr = i < n - 1 ? V[i + 1] - Eref : 0;
        const bi = a * (kd + md * v), li = a * (ko + od * vl), ui = a * (ko + od * vr);
        // right-hand side
        let rr = md * re[i] + bi * im[i], ri = md * im[i] - bi * re[i];
        if (i) { rr += od * re[i - 1] + li * im[i - 1]; ri += od * im[i - 1] - li * re[i - 1]; }
        if (i < n - 1) { rr += od * re[i + 1] + ui * im[i + 1]; ri += od * im[i + 1] - ui * re[i + 1]; }
        // eliminate
        let qr = md, qi = bi;
        if (i) {
          qr -= od * cr[i - 1] - li * ci[i - 1]; qi -= od * ci[i - 1] + li * cr[i - 1];
          rr -= od * pr - li * pi; ri -= od * pi + li * pr;
        }
        const m = 1 / (qr * qr + qi * qi);
        cr[i] = (od * qr + ui * qi) * m; ci[i] = (ui * qr - od * qi) * m;
        dr[i] = pr = (rr * qr + ri * qi) * m + Z - Z; di[i] = pi = (ri * qr - rr * qi) * m + Z - Z;
      }
      re[n - 1] = dr[n - 1]; im[n - 1] = di[n - 1];
      for (let i = n - 2; i >= 0; i--) {
        re[i] = dr[i] - (cr[i] * re[i + 1] - ci[i] * im[i + 1]) + Z - Z;
        im[i] = di[i] - (cr[i] * im[i + 1] + ci[i] * re[i + 1]) + Z - Z;
      }
      if (Eref) {
        const c = Math.cos(Eref * dt), s = -Math.sin(Eref * dt);
        for (let i = 0; i < n; i++) { const r = re[i]; re[i] = r * c - im[i] * s; im[i] = r * s + im[i] * c; }
      }
    };
  }

  function gaussian(g, x0, sigma, k, re, im) {
    let s = 0;
    for (let i = 0; i < g.n; i++) {
      const u = (g.x[i] - x0) / sigma, a = Math.exp(-0.25 * u * u);
      re[i] = a * Math.cos(k * g.x[i]); im[i] = a * Math.sin(k * g.x[i]); s += a * a;
    }
    s = 1 / Math.sqrt(s * g.h);
    for (let i = 0; i < g.n; i++) { re[i] *= s; im[i] *= s; }
  }

  /* Expectation values, all fourth order in h. */
  function observe(g, V, re, im) {
    const { n, h, x } = g;
    let N = 0, X = 0, X2 = 0, U = 0, P = 0, D1 = 0, D2 = 0;
    const R = (i) => (i < 0 || i >= n ? 0 : re[i]), I = (i) => (i < 0 || i >= n ? 0 : im[i]);
    for (let i = 0; i <= n; i++) {
      const fr = R(i) - R(i - 1), fi = I(i) - I(i - 1); D1 += fr * fr + fi * fi;
      if (i === n) break;
      const p = re[i] * re[i] + im[i] * im[i];
      N += p; X += p * x[i]; X2 += p * x[i] * x[i]; U += p * V[i];
      const gr = (8 * (R(i + 1) - R(i - 1)) - (R(i + 2) - R(i - 2))) / 12;
      const gi = (8 * (I(i + 1) - I(i - 1)) - (I(i + 2) - I(i - 2))) / 12;
      P += re[i] * gi - im[i] * gr;
      const sr = R(i + 1) - 2 * re[i] + R(i - 1), si = I(i + 1) - 2 * im[i] + I(i - 1); D2 += sr * sr + si * si;
    }
    const norm = N * h; X /= N; X2 /= N; U /= N; P /= N * h;
    const p2 = (D1 + D2 / 12) / (N * h * h);
    return { norm, x: X, p: P, dx: Math.sqrt(Math.max(0, X2 - X * X)), dp: Math.sqrt(Math.max(0, p2 - P * P)), V: U, T: p2 / 2, E: U + p2 / 2 };
  }

  /* Small formula parser for V(x, t): no eval. "0.5x^2 + 2cos(3t)" works.
   * Returns { f(x, t), usesT }; throws Error with a readable message. */
  function formula(src) {
    const F = {
      sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log,
      sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sech: (u) => 1 / Math.cosh(u), sign: Math.sign,
      step: (u) => (u > 0 ? 1 : u < 0 ? 0 : 0.5), min: Math.min, max: Math.max,
    };
    const two = { min: 1, max: 1 }, C = { pi: Math.PI, e: Math.E };
    const s = src.replace(/\*\*/g, "^").replace(/[−–]/g, "-").replace(/[×·]/g, "*").replace(/π/g, "pi").replace(/²/g, "^2").replace(/³/g, "^3").replace(/⁴/g, "^4");
    const tok = []; const re = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([a-zA-Z]+)|(.))/y;
    let m; while (re.lastIndex < s.length && (m = re.exec(s))) tok.push(m[1] ? { n: +m[1] } : m[2] ? { w: m[2].toLowerCase() } : { o: m[3] });
    for (const k of tok) if (k.o && k.o.trim() === "") k.skip = 1;
    const T = tok.filter((k) => !k.skip); let p = 0, usesT = false, depth = 0;
    const is = (o) => T[p] && T[p].o === o;
    const need = (o) => { if (!is(o)) throw Error(`I expected "${o}"` + (T[p] ? ` before "${T[p].o || T[p].w || T[p].n}"` : " at the end")); p++; };
    const sum = () => {
      if (++depth > 60) throw Error("That is nested too deeply");
      let a = prod();
      while (is("+") || is("-")) { const o = T[p++].o, l = a, r = prod(); a = o === "+" ? (x, t) => l(x, t) + r(x, t) : (x, t) => l(x, t) - r(x, t); }
      depth--; return a;
    };
    const prod = () => {
      let a = unary();
      for (;;) {
        const l = a;
        if (is("*")) { p++; const r = unary(); a = (x, t) => l(x, t) * r(x, t); }
        else if (is("/")) { p++; const r = unary(); a = (x, t) => l(x, t) / r(x, t); }
        else if (T[p] && (T[p].w || T[p].n !== undefined || is("("))) { const r = power(); a = (x, t) => l(x, t) * r(x, t); }
        else return a;
      }
    };
    const unary = () => { if (is("-")) { p++; const a = unary(); return (x, t) => -a(x, t); } if (is("+")) { p++; return unary(); } return power(); };
    const power = () => { const a = atom(); if (!is("^")) return a; p++; const b = unary(); return (x, t) => Math.pow(a(x, t), b(x, t)); };
    const atom = () => {
      const k = T[p++];
      if (!k) throw Error("The formula stops too early");
      if (k.n !== undefined) return () => k.n;
      if (k.o === "(") { const a = sum(); need(")"); return a; }
      if (k.o === "|") { const a = sum(); need("|"); return (x, t) => Math.abs(a(x, t)); }
      if (k.w === "x") return (x) => x;
      if (k.w === "t") { usesT = true; return (x, t) => t; }
      if (Object.hasOwn(C, k.w || "")) return () => C[k.w];
      if (Object.hasOwn(F, k.w || "")) {
        const g = F[k.w]; need("("); const a = sum();
        if (two[k.w]) { need(","); const b = sum(); need(")"); return (x, t) => g(a(x, t), b(x, t)); }
        need(")"); return (x, t) => g(a(x, t));
      }
      throw Error(`I don't know "${k.w || k.o}"`);
    };
    if (!T.length) throw Error("Type a formula first");
    const f = sum(); if (p < T.length) throw Error(`I don't know what to do with "${T[p].o || T[p].w || T[p].n}"`);
    return { f, usesT };
  }

  return { grid, countBelow, eigenstates, project, superpose, makeStepper, gaussian, observe, formula };
});
