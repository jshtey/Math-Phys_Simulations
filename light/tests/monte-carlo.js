/* A second, independent way to get the brightness of the sky: follow light backward from the eye through one random bounce after
   another, with every bounce done in full (real phase functions, real ground, round planet). Slow and noisy, but with no shortcut
   for multiple scattering. Used to measure how wrong the engine's shortcut is. */
"use strict";
module.exports = function (E, A, { dir, sun, node, paths = 20000, bounces = 40, seed = 1, h = 2 }) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pr = A.pr, R = A.P.R, top = R + A.P.top, i = node, d = [0, 0, 0], c = [0, 0, 0], ph = new Float64Array(E.N);
  // table for drawing haze angles
  const K = 4000, cum = new Float64Array(K + 1), ang = k => Math.PI * (k / K) ** 2; for (let k = 0; k < K; k++) { const a = (ang(k) + ang(k + 1)) / 2; cum[k + 1] = cum[k] + E.phaseAt(A, Math.cos(a), ph)[i] * (Math.cos(ang(k)) - Math.cos(ang(k + 1))) / 2; }
  const hazeCos = () => { const u = rnd() * cum[K]; let a = 0, b = K; while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= u) a = m; else b = m; } return Math.cos(ang(a + (u - cum[a]) / (cum[a + 1] - cum[a]))); };
  const gasCos = () => { for (;;) { const m = 2 * rnd() - 1; if (rnd() * 1.52 < E.rayleighPhase(m)) return m; } };
  const turn = (v, m) => { const f = 2 * Math.PI * rnd(), q = Math.sqrt(1 - m * m), a = Math.abs(v[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; let x = [a[1] * v[2] - a[2] * v[1], a[2] * v[0] - a[0] * v[2], a[0] * v[1] - a[1] * v[0]]; const l = Math.hypot(...x); x = x.map(t => t / l); const y = [v[1] * x[2] - v[2] * x[1], v[2] * x[0] - v[0] * x[2], v[0] * x[1] - v[1] * x[0]]; return v.map((t, k) => t * m + q * (Math.cos(f) * x[k] + Math.sin(f) * y[k])); };
  const sunlit = (p, r) => { const m = (p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2]) / r, v = E.sunShare(pr, r, m); if (!v) return 0; E.lookColumn(pr, r, m, c); return v * Math.exp(-(A.gas[i] * c[0] + A.haE[i] * c[1] + A.oz[i] * c[2])); };
  const one = [0, 0, 0]; let once = 0, all = 0, sq = 0;
  for (let n = 0; n < paths; n++) {
    let p = [0, R + h, 0], v = dir.slice(), w = 1, got = 0;
    for (let b = 0; b < bounces; b++) {
      const r = Math.hypot(...p), mu = (p[0] * v[0] + p[1] * v[1] + p[2] * v[2]) / r, disc = r * r * (mu * mu - 1) + R * R, ground = mu < 0 && disc > 0, len = ground ? -r * mu - Math.sqrt(disc) : -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + top * top));
      // optical depth along the ray, then a random point where the light met something, always inside the air (weighted for it)
      const M = 200, tau = new Float64Array(M + 1); for (let k = 0; k < M; k++) { const a = len * (k / M) ** 2, e = len * ((k + 1) / M) ** 2, t = (a + e) / 2; E.density(pr, Math.sqrt(r * r + t * t + 2 * r * mu * t) - R, d); tau[k + 1] = tau[k] + (A.gas[i] * d[0] + A.haE[i] * d[1] + A.oz[i] * d[2]) * (e - a); }
      const T = Math.exp(-tau[M]); let hitGround = false;
      if (ground) hitGround = rnd() < T; 
      if (!ground) w *= 1 - T;
      if (w <= 0) break;
      if (hitGround) {
        p = p.map((x, k) => x + v[k] * len); const g = Math.hypot(...p), up = p.map(x => x / g), ms = up[0] * sun[0] + up[1] * sun[1] + up[2] * sun[2];
        p = up.map(x => x * (R + .5)); if (ms > 0) got += w * A.P.albedo / Math.PI * ms * sunlit(p, R + .5); w *= A.P.albedo; v = turn(up, Math.sqrt(rnd()));
      } else {
        const u = -Math.log(1 - rnd() * (1 - T)); let k = 0, z = M; while (z - k > 1) { const m = (k + z) >> 1; if (tau[m] <= u) k = m; else z = m; }
        const a = len * (k / M) ** 2, e = len * ((k + 1) / M) ** 2, t = a + (e - a) * (u - tau[k]) / (tau[k + 1] - tau[k]);
        p = p.map((x, q) => x + v[q] * t); const g = Math.hypot(...p); E.density(pr, g - R, one); const sg = A.gas[i] * one[0], sh = A.haS[i] * one[1], ex = sg + A.haE[i] * one[1] + A.oz[i] * one[2], nu = v[0] * sun[0] + v[1] * sun[1] + v[2] * sun[2];
        const lit = sunlit(p, g); if (lit) got += w / ex * lit * (sg * E.rayleighPhase(nu) + sh * E.phaseAt(A, nu, ph)[i]) / (4 * Math.PI);
        w *= (sg + sh) / ex; v = turn(v, rnd() * (sg + sh) < sg ? gasCos() : hazeCos());
      }
      if (b === 0) once += got;
      if (w < .05) { if (rnd() < .5) break; w *= 2; }
    }
    all += got; sq += got * got;
  }
  const mean = all / paths; return { all: mean, once: once / paths, error: Math.sqrt((sq / paths - mean * mean) / paths) };
};
