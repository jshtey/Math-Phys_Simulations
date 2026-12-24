/* Wave sim V2: the physics, with no page code in it.
   Every surface is a list of vibration modes. A mode has a shape phi(x) and an angular frequency w, and each one swings
   as its own oscillator, so a wave is u(x, t) = sum of q_k(t) phi_k(x) and time needs no small steps: it is exact for the modes kept.
   Units: wave speed c = 1, drum radius a = 1, sphere radius R = 1. Shapes are orthonormal (integral of phi_j phi_k = 1 if j = k, else 0).
   Script tag: makes a global WM. Node: require() it. */
(function (root) {
  'use strict';
  const PI = Math.PI;

  /* Bessel function J_n(x), from Bessel's integral (1/pi) * integral of cos(n t - x sin t), t = 0..pi.
     The trapezium rule converges to rounding error here, because the integrand is periodic. */
  function J(n, x) {
    const N = Math.ceil((n + Math.abs(x)) / 2) + 22; let s = 0.5 * (1 + Math.cos(n * PI));
    for (let i = 1; i < N; i++) { const t = PI * i / N; s += Math.cos(n * t - x * Math.sin(t)); }
    return s / N;
  }
  const dJ = (n, x) => n ? (J(n - 1, x) - J(n + 1, x)) / 2 : -J(1, x);

  /* Roots of f between lo and hi: step along until the sign changes, then halve and polish. */
  function roots(f, lo, hi, step) {
    const out = []; let a = lo, fa = f(a);
    while (a < hi) {
      const b = a + step, fb = f(b);
      if (fa === 0 ? false : fa * fb <= 0) {
        let l = a, h = b, fl = fa, fh = fb;
        for (let i = 0; i < 60 && h - l > 1e-14 * h; i++) {
          // false position, with a halving every third turn so that it always closes in
          let c = i % 3 === 2 ? (l + h) / 2 : l - fl * (h - l) / (fh - fl); if (!(c > l && c < h)) c = (l + h) / 2;
          const fc = f(c); if (fc === 0) { l = h = c; break; }
          if (fl * fc < 0) { h = c; fh = fc; } else { l = c; fl = fc; }
        }
        const r = Math.abs(fl) < Math.abs(fh) ? l : h; if (r < hi) out.push(r);
      }
      a = b; fa = fb;
    }
    return out;
  }
  /* Zeros of J_n up to xmax. The first is above n, and neighbours are more than 3 apart. */
  const zerosJ = (n, xmax) => roots(x => J(n, x), Math.max(n, 0.5), xmax, 0.9);

  /* Orthonormal associated Legendre values for one m and l = m..L at cos(theta) = z. Times cos or sin(m phi) they are real spherical harmonics. */
  function legendre(L, m, z) {
    const s = Math.sqrt(Math.max(0, 1 - z * z)), out = new Float64Array(L + 1);
    let p = Math.sqrt((m ? 1 : 0.5) / (2 * PI)); // so that the integral over the sphere is 1
    for (let k = 1; k <= m; k++) p *= s * Math.sqrt((2 * k + 1) / (2 * k));
    out[m] = p; if (L > m) out[m + 1] = z * Math.sqrt(2 * m + 3) * p;
    for (let l = m + 2; l <= L; l++) {
      const a = Math.sqrt((4 * l * l - 1) / (l * l - m * m)), b = Math.sqrt(((l - 1) * (l - 1) - m * m) / (4 * (l - 1) * (l - 1) - 1));
      out[l] = a * (z * out[l - 1] - b * out[l - 2]);
    }
    return out;
  }

  /* Drum and sphere shapes are both (function of s) x (cos or sin of m angle): s is the radius on the drum, the angle from the north pole on the sphere.
     groups: one for each (m, n) or (l, m); ic and is are the places of its cos and sin versions in the mode list. */
  function polar(key, groups, ns, nt, smax, fun) {
    const w = [], k2 = [], M = groups.reduce((a, g) => Math.max(a, g.m), 0);
    for (const g of groups) {
      g.ic = w.length; w.push(g.w); k2.push(g.w * g.w);
      g.is = g.m ? w.push(g.w) - 1 : -1; if (g.m) k2.push(g.w * g.w);
      g.peak = 0; for (const v of g.tab) g.peak = Math.max(g.peak, Math.abs(v));
    }
    const C = [], S = [];
    for (let m = 0; m <= M; m++) { C.push(Float64Array.from({ length: nt + 1 }, (_, j) => Math.cos(2 * PI * m * (j % nt) / nt))); S.push(Float64Array.from({ length: nt + 1 }, (_, j) => Math.sin(2 * PI * m * (j % nt) / nt))); }
    const A = new Float64Array(ns + 1), B = new Float64Array(ns + 1), byM = [];
    for (const g of groups) (byM[g.m] ||= []).push(g);
    return {
      key, groups, w: Float64Array.from(w), k2: Float64Array.from(k2), n: w.length, ns, nt, smax,
      /* Heights on the (ns + 1) x (nt + 1) grid; the last column repeats the first. */
      synth(q, out) {
        out.fill(0); const W = nt + 1;
        for (let m = 0; m <= M; m++) {
          if (!byM[m]) continue; A.fill(0); B.fill(0); let any = false;
          for (const g of byM[m]) {
            const a = q[g.ic], b = m ? q[g.is] : 0, t = g.tab; if (Math.abs(a) + Math.abs(b) < 1e-9) continue; any = true;
            for (let i = 0; i <= ns; i++) { A[i] += a * t[i]; B[i] += b * t[i]; }
          }
          if (!any) continue; const c = C[m], s = S[m];
          for (let i = 0; i <= ns; i++) { const a = A[i], b = B[i]; if (a === 0 && b === 0) continue; for (let j = 0, k = i * W; j <= nt; j++, k++) out[k] += a * c[j] + b * s[j]; }
        }
        return out;
      },
      /* All shapes at one point. */
      at([s, th]) {
        const v = new Float64Array(w.length);
        fun(s, (g, r) => { v[g.ic] = r * Math.cos(g.m * th); if (g.m) v[g.is] = r * Math.sin(g.m * th); });
        return v;
      }
    };
  }

  /* Drum of radius 1 held still at its rim: J_m(j r) cos or sin(m theta) with J_m(j) = 0, and w = j. */
  function drum({ kmax = 52, nr = 56, nt = 144 } = {}) {
    const groups = [];
    for (let m = 0; m < kmax; m++) zerosJ(m, kmax).forEach((j, i) => {
      const N = 1 / Math.sqrt((m ? PI : 2 * PI) * 0.5 * J(m + 1, j) ** 2);
      groups.push({ m, n: i + 1, w: j, N, tab: Float64Array.from({ length: nr + 1 }, (_, k) => k === nr ? 0 : N * J(m, j * k / nr)) });
    });
    groups.sort((a, b) => a.w - b.w);
    return polar('drum', groups, nr, nt, 1, (s, put) => { for (const g of groups) put(g, g.N * J(g.m, g.w * s)); });
  }

  /* Surface of a sphere of radius 1: real spherical harmonics, w = sqrt(l (l + 1)). l = 0 is left out: it is the whole surface
     moving in or out together, which has no restoring force in this equation. */
  function sphere({ L = 40, nl = 96, nt = 192 } = {}) {
    const groups = [], tabs = [];
    for (let m = 0; m <= L; m++) { tabs[m] = []; for (let i = 0; i <= nl; i++) tabs[m].push(legendre(L, m, Math.cos(PI * i / nl))); }
    for (let l = 1; l <= L; l++) for (let m = 0; m <= l; m++) groups.push({ l, m, w: Math.sqrt(l * (l + 1)), tab: Float64Array.from(tabs[m], t => t[l]) });
    return polar('sphere', groups, nl, nt, PI, (s, put) => {
      const z = Math.cos(s), p = []; for (const g of groups) put(g, (p[g.m] ||= legendre(L, g.m, z))[g.l]);
    });
  }

  /* The moving state: q_k and its speed v_k. */
  function state(surf) {
    const n = surf.n, w = surf.w, q = new Float64Array(n), v = new Float64Array(n);
    return {
      q, v,
      /* Exact motion of q'' + 2 g q' + w^2 q = 0 over any time dt (g smaller than every w). */
      step(dt, g = 0) {
        const e = Math.exp(-g * dt);
        for (let k = 0; k < n; k++) {
          if (q[k] === 0 && v[k] === 0) continue;
          const wd = Math.sqrt(w[k] * w[k] - g * g), c = Math.cos(wd * dt), s = Math.sin(wd * dt) / wd, a = q[k], b = v[k];
          q[k] = e * (a * (c + g * s) + b * s); v[k] = e * (b * (c - g * s) - a * w[k] * w[k] * s);
        }
      },
      /* A smooth bump of height about h and width sigma at a point: the point itself, blurred by the surface's own heat flow,
         which turns the amount phi_k(x0) of each mode into exp(-sigma^2 k^2 / 2) phi_k(x0). It obeys the edge condition by itself. */
      poke(p, sigma, h) { const f = surf.at(p), s = 2 * PI * sigma * sigma * h; for (let k = 0; k < n; k++) q[k] += s * Math.exp(-sigma * sigma * surf.k2[k] / 2) * f[k]; },
      energy() { let E = 0; for (let k = 0; k < n; k++) E += (v[k] * v[k] + w[k] * w[k] * q[k] * q[k]) / 2; return E; },
      /* How far mode k swings, whatever its phase. */
      swing: k => Math.hypot(q[k], v[k] / w[k]),
      calm() { q.fill(0); v.fill(0); }
    };
  }

  const WM = { J, dJ, roots, zerosJ, legendre, drum, sphere, state };
  if (typeof module !== 'undefined' && module.exports) module.exports = WM; else root.WM = WM;
})(this);
