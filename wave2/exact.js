/* Special functions for the exact modes: Bessel J_n and its zeros, spherical
   Bessel j_l and its zeros, and real spherical harmonics. */
(function (root) {
  'use strict';
  // J_0(x) ... J_nmax(x), by running the recurrence downwards (Miller's method).
  // Downwards is the stable direction; J_0 + 2 J_2 + 2 J_4 + ... = 1 sets the scale.
  function besselJs(nmax, x) {
    const out = new Float64Array(nmax + 1), a = Math.abs(x);
    if (a < 1e-12) { out[0] = 1; return out; }
    let start = 2 * Math.ceil((Math.max(nmax, a) + 20 + 3 * Math.sqrt(Math.max(nmax, a) * 4)) / 2);
    let next = 0, cur = 1e-300, sum = 0;
    for (let k = start; k > 0; k--) {
      const prev = (2 * k / a) * cur - next;
      next = cur; cur = prev;
      if (k - 1 <= nmax) out[k - 1] = cur;
      if ((k - 1) % 2 === 0) sum += (k === 1 ? 1 : 2) * cur;
      if (Math.abs(cur) > 1e200) { cur *= 1e-200; next *= 1e-200; sum *= 1e-200; for (let i = k - 1; i <= nmax; i++) out[i] *= 1e-200; }
    }
    for (let i = 0; i <= nmax; i++) out[i] = out[i] / sum * (x < 0 && i % 2 ? -1 : 1);
    return out;
  }
  const besselJ = (n, x) => besselJs(n, x)[n];

  // Spherical Bessel j_l(x), the same way; sin(x)/x (or j_1 near its zeros) sets the scale.
  function sphJ(l, x) {
    const a = Math.abs(x);
    if (a < 1e-9) return l ? 0 : 1;
    const j0 = Math.sin(a) / a, j1 = Math.sin(a) / (a * a) - Math.cos(a) / a;
    if (l === 0) return j0;
    let next = 0, cur = 1e-300, want = 0, c1 = 0;
    for (let k = Math.ceil(Math.max(l, a) + 20 + 4 * Math.sqrt(Math.max(l, a))); k > 0; k--) {
      const prev = ((2 * k + 1) / a) * cur - next;
      next = cur; cur = prev;
      if (k - 1 === l) want = cur;
      if (k - 1 === 1) c1 = cur;
      if (Math.abs(cur) > 1e200) { cur *= 1e-200; next *= 1e-200; want *= 1e-200; c1 *= 1e-200; }
    }
    return want * (Math.abs(j0) > Math.abs(j1) ? j0 / cur : j1 / c1) * (x < 0 && l % 2 ? -1 : 1);
  }

  // The first `count` positive zeros of f, found by walking and then halving.
  // Neighbouring zeros of J_n and j_l are never closer than about 3, so a step of 0.2 misses none.
  function zeros(f, count, from) {
    const out = [];
    let a = from, fa = f(a);
    while (out.length < count) {
      const b = a + 0.2, fb = f(b);
      if (fa * fb < 0) {
        let lo = a, hi = b, fl = fa;
        for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2, fm = f(mid); if (fl * fm <= 0) hi = mid; else { lo = mid; fl = fm; } }
        out.push((lo + hi) / 2);
      }
      a = b; fa = fb;
    }
    return out;
  }
  const memo = {};
  const cached = (key, make) => memo[key] || (memo[key] = make());
  // The n-th zero of J_m, n = 1, 2, ... All of them lie above m.
  const besselZero = (m, n) => cached('J' + m + ',' + n, () => zeros(x => besselJ(m, x), n, Math.max(0.5, m))[n - 1]);
  const sphZero = (l, n) => cached('j' + l + ',' + n, () => zeros(x => sphJ(l, x), n, Math.max(0.5, l))[n - 1]);

  // Associated Legendre P_l^m(x), scaled so that Y below has mean square 1 over the sphere / (4 pi).
  function legendre(l, m, x) {
    let pmm = Math.sqrt((m ? 2 : 1) * (2 * m + 1) / (4 * Math.PI));
    const s = Math.sqrt(Math.max(0, 1 - x * x));
    for (let k = 1; k <= m; k++) pmm *= s * Math.sqrt((2 * k - 1) / (2 * k));
    if (l === m) return pmm;
    let a = pmm, b = x * Math.sqrt(2 * m + 3) * pmm;
    for (let k = m + 2; k <= l; k++) {
      const q = Math.sqrt((4 * k * k - 1) / (k * k - m * m)), r = Math.sqrt(((k - 1) ** 2 - m * m) / (4 * (k - 1) ** 2 - 1));
      [a, b] = [b, q * (x * b - r * a)];
    }
    return b;
  }
  // Real spherical harmonic at the unit vector (x, y, z): the cos(m phi) one for m >= 0,
  // the sin(|m| phi) one for m < 0. The integral of Y^2 over the sphere is 1.
  function harmonic(l, m, x, y, z) {
    const k = Math.abs(m), phi = Math.atan2(y, x);
    return legendre(l, k, z) * (m < 0 ? Math.sin(k * phi) : Math.cos(k * phi));
  }
  root.W2 = Object.assign(root.W2 || {}, { besselJ, besselJs, besselZero, sphJ, sphZero, harmonic, legendre });
  if (typeof module !== 'undefined') module.exports = root.W2;
})(typeof window === 'undefined' ? globalThis : window);
