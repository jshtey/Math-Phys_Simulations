/* Sea waves V1: a wind sea and a swell, from a wave spectrum. No drawing in here.
     page or worker: SeaWaves; Node: require('./sea-waves.js')
     const sea = new SeaWaves({ wind: 5, toward: 1.6, swell: { height: .6, period: 12, toward: .3 }, depth: 60 }); sea.step(1 / 60); sea.height(x, z)
   SI units, x east, z south, y up. `toward`: the way the waves go, radians from east to south.

   LAWS        each wave moves by the exact small-wave law for its length and the water's depth: w^2 = (g k + (s / rho) k^3) tanh(k d), with surface tension s. Waves add up.
   METHOD      sums of random waves by fast Fourier transform, and the sideways "choppy" motion: Tessendorf, Simulating Ocean Water (2001 to 2004).
   FITS        how much of each wave the wind makes: Elfouhaily et al. 1997, in place of Tessendorf's Phillips spectrum, because it keeps the short waves that make the light patterns.
               It has no favorite side along the wind; here waves mostly go downwind (a choice). The swell is a bell curve round its period (a choice), with its height exact.
   SIMPLIFIED  small waves only: no breaking, no foam, no wind gusts. One depth for the whole patch, so waves don't turn or grow over a reef. The pattern repeats every 512 m.  */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.SeaWaves = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const { sqrt, exp, log, log10, tanh, cos, sin, PI, max, min, abs, atan2, hypot, floor, round } = Math;
const G = 9.80665, TENSION = .0728 / 1025, KM = sqrt(G / TENSION);                                // m/s^2; N/m over kg/m^3; the slowest wave's k, 1/m
const omega = (k, d = Infinity) => sqrt((G * k + TENSION * k ** 3) * (k * d > 20 ? 1 : tanh(k * d)));
const speed = (k, d) => omega(k, d) / k;
const groupSpeed = (k, d = Infinity) => { const e = k * 1e-4; return (omega(k + e, d) - omega(k - e, d)) / (2 * e); };
/* Elfouhaily et al. 1997. Omega: inverse wave age, 0.84 for a full-grown sea. Returns S (m^3): variance of height = integral of S dk; and spread, -1..1.
   Fm: the paper (equation 41) has only the last factor; without LP and J the short-wave part grows without limit toward long waves. */
function wind(U, age = .84) {
  const kp = G * age * age / (U * U), cp = speed(kp), cm = .23, km = 370, drag = .001 * (.8 + .065 * U), us = sqrt(drag) * U;       // friction speed: Wu 1982
  const gam = age <= 1 ? 1.7 : 1.7 + 6 * log10(age), sig = .08 * (1 + 4 / age ** 3), ap = .006 * sqrt(age), am = .01 * (us < cm ? 1 + log(us / cm) : 1 + 3 * log(us / cm));
  const S = k => { const c = speed(k), r = sqrt(k / kp), LP = exp(-1.25 * (kp / k) ** 2), J = gam ** exp(-((r - 1) ** 2) / (2 * sig * sig)), Fp = LP * J * exp(-age / sqrt(10) * (r - 1)), Fm = LP * J * exp(-.25 * (k / km - 1) ** 2); return (.5 * ap * cp / c * Fp + .5 * max(0, am) * cm / c * Fm) / k ** 3; };
  const spread = k => { const c = speed(k); return tanh(log(2) / 4 + 4 * (c / cp) ** 2.5 + .13 * us / cm * (cm / c) ** 2.5); };
  return { S, spread, kp, cp, us };
}
/* Integral over ln k, so all scales count */
const integrate = (f, a, b, n = 2000) => { const h = log(b / a) / n; let s = 0; for (let i = 0; i <= n; i++) { const k = a * exp(i * h); s += f(k) * k * (i && i < n ? 1 : .5); } return s * h; };
function random(seed) { let a = seed >>> 0; const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return () => sqrt(-2 * log(1 - u())) * cos(2 * PI * u()); }

/* 2D FFT, exponent +i, no scaling: f(x) = sum F(k) e^(ikx) */
function plan(n) { const rev = new Uint16Array(n), c = new Float64Array(n / 2), s = new Float64Array(n / 2), b = Math.log2(n); for (let i = 0; i < n; i++) { let r = 0; for (let j = 0; j < b; j++) r |= (i >> j & 1) << (b - 1 - j); rev[i] = r; } for (let i = 0; i < n / 2; i++) { c[i] = cos(2 * PI * i / n); s[i] = sin(2 * PI * i / n); } return { n, rev, c, s }; }
function fft1(P, re, im, o, st) {
  const { n, rev, c, s } = P; for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { const a = o + i * st, b = o + j * st; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
  for (let m = 1; m < n; m *= 2) { const w = n / (2 * m); for (let i = 0; i < n; i += 2 * m) for (let k = 0; k < m; k++) { const a = o + (i + k) * st, b = a + m * st, C = c[k * w], S = s[k * w], x = re[b] * C - im[b] * S, y = re[b] * S + im[b] * C; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
}
function fft2(P, re, im) { const n = P.n; for (let y = 0; y < n; y++) fft1(P, re, im, y * n, 1); for (let x = 0; x < n; x++) fft1(P, re, im, x, n); }

class SeaWaves {
  /* tiles: sizes in m. Each covers a band of wavelengths; the last two repeat exactly inside 32 m, so one light pattern fits both. */
  constructor({ wind = 5, toward = 0, swell = null, depth = 1000, seed = 7, n = 128, tiles = [512, 32, 32 / 7], cuts = [.47, 7.5], chop = 1 } = {}) {
    Object.assign(this, { n, tiles, chop, time: 0, depth }); this.P = plan(n); this.bands = tiles.map((L, i) => ({ L, lo: i ? cuts[i - 1] : 0, hi: i < cuts.length ? cuts[i] : PI * n / L, h: new Float32Array(n * n), dx: new Float32Array(n * n), dz: new Float32Array(n * n), sx: new Float32Array(n * n), sz: new Float32Array(n * n) }));
    this.set({ wind, toward, swell, seed });
  }
  set({ wind: U = this.wind, toward = this.toward, swell = this.swell, seed = this.seed } = {}) {
    Object.assign(this, { wind: U, toward, swell, seed }); const n = this.n, W = U > .3 ? wind(U) : null; this.model = W; let kz = 0, ks = 0;
    if (swell && swell.height > 0) { const w0 = 2 * PI / swell.period; let k = w0 * w0 / G; for (let i = 0; i < 30; i++) k = w0 * w0 / G / tanh(min(20, k * this.depth)) * .5 + k * .5; kz = k; ks = max(.12 * k, .7 * 2 * PI / this.bands[0].L); }          // no narrower than the patch can hold
    for (const [bi, B] of this.bands.entries()) {
      const rnd = random(seed * 131 + bi), dk = 2 * PI / B.L; B.k = new Float64Array(n * n); B.re = new Float64Array(n * n); B.im = new Float64Array(n * n); B.ph = new Float64Array(n * n); let sw = 0; const add = new Float64Array(n * n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, kx = (x < n / 2 ? x : x - n) * dk, ky = (y < n / 2 ? y : y - n) * dk, k = hypot(kx, ky); B.k[i] = k; if (!k || x === n / 2 || y === n / 2) continue;
        if (bi === 0 && kz) { let d = atan2(ky, kx) - swell.toward; d = atan2(sin(d), cos(d)); add[i] = exp(-((k - kz) ** 2) / (2 * ks * ks) - d * d / (2 * .15 * .15)); sw += add[i]; } }
      for (let i = 0; i < n * n; i++) { const k = B.k[i], a = rnd(), b = rnd(); if (!k || (i % n) === n / 2 || floor(i / n) === n / 2) continue; let v = 0;     // variance carried by this wave
        if (W && k >= B.lo && k < B.hi) { const y = floor(i / n), x = i % n, f = atan2((y < n / 2 ? y : y - n), (x < n / 2 ? x : x - n)) - toward; v = W.S(k) / k * (1 + W.spread(k) * cos(2 * f)) / (2 * PI) * dk * dk * (1 + tanh(3 * cos(f))); }
        const A = sqrt(v) / 2; B.re[i] = a * A; B.im[i] = b * A;                       // wind sea: random heights, E|h0|^2 = v / 2
        if (sw) { const s = sqrt(add[i] / sw / 2) * swell.height / 4, r = hypot(a, b) || 1; B.re[i] += a / r * s; B.im[i] += b / r * s; } }                                       // swell: fixed heights, random timing
    }
    // slope variance of waves too short for the finest tile, for the sun's glitter
    const top = this.bands[this.bands.length - 1].hi; this.shortSlopes = W ? integrate(k => k * k * W.S(k), top, 5000) : 0;
    this.waveHeight = 4 * sqrt((W ? integrate(W.S, W.kp / 20, 5000) : 0) + (kz ? (swell.height / 4) ** 2 : 0)); this.update(); return this;                 // significant height, m
  }
  step(dt) { this.time += dt; for (const B of this.bands) for (let i = 0; i < B.k.length; i++) if (B.k[i]) { let p = B.ph[i] + omega(B.k[i], this.depth) * dt; if (p > 6283.185307179586) p %= 2 * PI; B.ph[i] = p; } this.update(); return this; }   // phases add up, so depth may change
  update() {
    const n = this.n, m = n * n; this.tmp = this.tmp || [0, 1, 2, 3, 4, 5].map(() => new Float64Array(m)); const [ar, ai, br, bi, cr, ci] = this.tmp;
    this.bands.forEach((B, q) => {
      const dk = 2 * PI / B.L, last = q === this.bands.length - 1; for (const a of this.tmp) a.fill(0);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = y * n + x, j = ((n - y) % n) * n + (n - x) % n, k = B.k[i]; if (!k || !(B.re[i] || B.re[j])) continue;
        const c = cos(B.ph[i]), s = sin(B.ph[i]), a = B.re[i], b = B.im[i], d = B.re[j], e = B.im[j], hr = (a + d) * c + (b + e) * s, hi = (b - e) * c + (d - a) * s;   // h0(k) e^(-iwt) + conj(h0(-k) e^(-iwt)); w is the same for k and -k
        const kx = (x < n / 2 ? x : x - n) * dk, kz = (y < n / 2 ? y : y - n) * dk;
        br[i] = -kx * hi - kz * hr; bi[i] = kx * hr - kz * hi;                                    // slopes: (i kx h) + i (i kz h)
        if (!last) { const ux = kx / k * this.chop, uz = kz / k * this.chop; ar[i] = hr - ux * hr; ai[i] = hi - ux * hi; cr[i] = -uz * hi; ci[i] = uz * hr; }   // height + i (i kx/k h), and i kz/k h: crests get sharper
      }
      fft2(this.P, br, bi); for (let i = 0; i < m; i++) { B.sx[i] = br[i]; B.sz[i] = bi[i]; }
      if (!last) { fft2(this.P, ar, ai); fft2(this.P, cr, ci); for (let i = 0; i < m; i++) { B.h[i] = ar[i]; B.dx[i] = ai[i]; B.dz[i] = cr[i]; } }
    });
  }
  sample(a, L, x, z) { const n = this.n, u = x / L * n, v = z / L * n, i = floor(u), j = floor(v), f = u - i, g = v - j, w = t => ((t % n) + n) % n, A = w(j) * n, B = w(j + 1) * n, p = w(i), q = w(i + 1); return (a[A + p] * (1 - f) + a[A + q] * f) * (1 - g) + (a[B + p] * (1 - f) + a[B + q] * f) * g; }
  sum(key, x, z) { let s = 0; for (const B of this.bands) s += this.sample(B[key], B.L, x, z); return s; }
  /* Height of the surface above this place, undoing the sideways motion */
  height(x, z) { let a = x, b = z; for (let i = 0; i < 3; i++) { const dx = this.sum('dx', a, b), dz = this.sum('dz', a, b); a = x - dx; b = z - dz; } return this.sum('h', a, b); }
}
Object.assign(SeaWaves, { omega, speed, groupSpeed, wind, integrate, plan, fft2, G, TENSION, KM, version: '1.0' }); return SeaWaves;
});
