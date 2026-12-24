'use strict';
/* Star physics: lives from the SSE tables, color and ultraviolet light from Planck's law. Needs tracks.js. Units: Suns, Suns' light, million years. */
var STARS = (() => {
  const TSUN = 5772, RCM = 6.957e10, H = 6.62607e-27, K = 1.380649e-16, C = 2.99792458e10, SB = 5.670374e-5, LS = 3.828e33;
  const PHASE = { 0: 'small main-sequence star', 1: 'main-sequence star', 2: 'swelling: core hydrogen used up', 3: 'red giant', 4: 'burning helium', 5: 'aging giant', 6: 'dying giant, shedding gas', 7: 'bare helium star', 8: 'bare helium star', 9: 'bare helium giant', 10: 'white dwarf', 11: 'white dwarf', 12: 'white dwarf', 13: 'neutron star', 14: 'black hole', 15: 'nothing left' };
  const kinds = t => t[1].map(p => p[0] < 1 ? 1 : p[0]).join();
  TRACKS.forEach(t => { t.key = kinds(t); });
  const N = TRACKS.length;
  function pair(m) {                                   // the two tracks either side of this mass
    m = Math.min(100, Math.max(0.1, m)); let i = 1; while (i < N - 1 && TRACKS[i][0] < m) i++;
    const a = TRACKS[i - 1], b = TRACKS[i], w = Math.log(m / a[0]) / Math.log(b[0] / a[0]); return a.key === b.key ? [a, b, w] : w < 0.5 ? [a, a, 0] : [b, b, 0];
  }
  const mix = (a, b, w) => a + (b - a) * w, gmix = (a, b, w) => a > 0 && b > 0 ? Math.exp(mix(Math.log(a), Math.log(b), w)) : mix(a, b, w);
  function read(pts, f) { let i = 1; while (i < pts.length - 1 && pts[i][0] < f) i++; const a = pts[i - 1], b = pts[i] || a, w = b === a ? 0 : Math.min(1, Math.max(0, (f - a[0]) / (b[0] - a[0] || 1))); return [mix(a[1], b[1], w), mix(a[2], b[2], w), mix(a[3], b[3], w)]; }
  const cache = new Map();
  function times(m) {                                  // [phase, start, end] of every phase of a star of this mass
    const key = Math.round(Math.log(m) * 5000); let r = cache.get(key); if (r) return r;
    const [a, b, w] = pair(m), M = Math.min(100, Math.max(0.1, m)), sc = a === b ? 1 : 0;
    r = a[1].map((p, i) => [p[0], gmix(p[1], b[1][i][1], w), i === a[1].length - 1 ? (p[0] >= 10 ? 1e9 : 14000) : gmix(p[2], b[1][i][2], w)]); r.a = a; r.b = b; r.w = w; r.sc = sc ? M / a[0] : 1;
    if (cache.size > 5000) cache.clear(); cache.set(key, r); return r;
  }
  function state(m0, age) {                            // what a star that began with m0 is at this age
    if (m0 < 0.08) return { k: -1, L: 0, R: 0.1, T: 0, m: m0, i: 0, name: 'seed, too light to fuse hydrogen' };
    const t = times(m0); let i = 0; while (i < t.length - 1 && age >= t[i][2]) i++;
    const [k, t0, t1] = t[i], f = k >= 10 ? Math.log10(Math.max(age - t0, 1e-3)) : Math.min(1, (age - t0) / (t1 - t0)), p = read(t.a[1][i][3], f), q = t.a === t.b ? p : read(t.b[1][i][3], f), w = t.w;
    const L = 10 ** mix(p[0], q[0], w), R = 10 ** mix(p[1], q[1], w), M = k >= 13 ? mix(p[2], q[2], w) : mix(p[2] / t.a[0], q[2] / t.b[0], w) * Math.min(100, Math.max(m0, 0.1));
    return { k, L: k === 14 ? 0 : L, R, T: k === 14 ? 0 : TSUN * (L / (R * R)) ** 0.25, m: M, i, name: PHASE[k] };
  }
  const tms = m => times(m)[0][2];                     // length of the main sequence
  const life = m => { const t = times(m), i = t.findIndex(p => p[0] >= 10); return i < 0 ? Infinity : t[i][1]; };
  /* How wide a star is while it still gathers gas: the one-zone model of Offner et al. (2009, appendix B), after Nakano et al. (2000).
     The energy balance of a polytrope that takes in gas, burning deuterium on the way: energy -(g/2) G m^2 / R with g = 3/(5 - n) x gas share of pressure.
     Gas lands at rest and all its heat of falling is radiated away, which gives the 2 - 2/g in grow().
     Taken from STARFORGE's code (GIZMO) instead of the paper:
       starting width 2.5 (rate/1e-5)^(1/3), at least 2 Suns (Offner eq. B1: power 0.2, no floor; a 1-Sun star ends 3.30 Suns wide either way at 1e-5 Suns a year);
       the rule for n (Nakano: 1.5 throughout; Offner eq. B2: another fit); swelling 3 times (Offner: 2.1), once it can leak its heat within 3 growth times.
     Offner's eq. B4 as printed keeps half the heat of falling and gives a 1-Sun star 10 Suns wide. That is a likely misprint; no erratum is known.
     Nakano et al. was compared with this in another session, not opened in this one: balance, 3/(5 - n), 2.5e5 x rate and 1.5e6 x rate agree.
     p = { R in Suns, stage 1 no burning, 2 deuterium at fixed center heat, 3 all new deuterium burns, 4 swollen, 5 grown; D unburned gas }.
     Radiation's share of pressure uses the n = 3 answer for every n (within 0.2% of the published table). */
  const beta = m => { const k = 0.002996 * 0.613 ** 4 * m * m; let a = 0, b = 1; for (let i = 0; i < 40; i++) { const x = (a + b) / 2; if ((1 - x) / x ** 4 > k) a = x; else b = x; } return b; };
  const newborn = (m, rate) => { const p = { R: Math.max(2, 2.5 * Math.cbrt(rate / 1e-5)), stage: 1, D: 0.01 }; if (m > 0.01) grow(p, 0.01, m, rate, (m - 0.01) / rate); return p; };
  function grow(p, m0, m1, rate, yr) {                 // masses in Suns, rate in Suns a year
    const zams = m => state(Math.max(m, 0.1), 0); if (p.stage === 5) { p.R = zams(m1).R; return; }
    let left = 1, guard = 0; while (left > 1e-9 && guard++ < 4000) {
      const m = m0 + (m1 - m0) * (1 - left), LM = m > 0.1 ? zams(m).L : 0, Li = Math.max(0.2263 * 0.316406 * p.R * p.R, LM), n = m > 40 || p.stage === 4 ? 3 : p.stage === 1 ? Math.min(3, 2.5 + 0.25 * Math.max(0, Math.log10(rate * 1e5))) : 1.75;
      const b = beta(m), g = 3 / (5 - n) * b, db = (beta(m * 1.01) - b) / (0.01 * b), LI = 2.5e5 * rate, kh = 3.13e7 * m * m / p.R, La = 3.13e7 * m * rate / p.R;
      const LD = p.stage === 1 ? 0 : p.stage === 2 ? Li + LI + La * (1 - 0.5 * g) : 1.5e6 * rate, tk = kh / (Li + LI + La), f = Math.min(left, 0.05 * Math.min(tk, m / (rate + 1e-30)) / Math.max(yr, 1e-9)), dm = f * (m1 - m0), dt = f * yr;
      p.R *= Math.exp((2 - 2 / g + db) * dm / m - 2 / g * dt * (Li + LI - LD) / kh); left -= f;
      if (p.stage < 3) p.D += dm - (p.stage === 2 ? dt * LD / 1.5e6 : 0);
      const Tc = 1.417e7 * b * (0.6996 + 0.3094 * (n - 2.5)) * (m + dm) / p.R;
      if (p.stage === 1 && Tc >= 1.5e6) p.stage = 2; else if (p.stage === 2 && p.D <= 0) p.stage = 3; else if (p.stage === 3 && rate > 1e-9 && kh / Li < 3 * m / rate) { p.stage = 4; p.R *= 3; }
      const Z = zams(m + dm).R; if (p.R <= Z) { p.R = Z; p.stage = 5; p.R = zams(m1).R; return; }
    }
  }
  /* Photons a second above 13.6 eV, for a surface that shines by Planck's law. */
  function uv(L, T) { if (T < 8000 || !L) return 0; const x = 13.598 * 1.602177e-12 / (K * T); let s = 0; for (let n = 1; n < 12; n++) s += Math.exp(-n * x) * (x * x / n + 2 * x / n ** 2 + 2 / n ** 3); return L * LS / (SB * T ** 4) * 2 * Math.PI / C ** 2 * (K * T / H) ** 3 * s; }
  /* Wind speed: Lamers, Snow & Lindholm (1995), as a multiple of escape speed. Light pushing on electrons weakens gravity by
     G = 0.34 L / (4 pi c G M) = 2.6e-5 L/M (0.34 cm2/g: free electrons, 70% hydrogen), so escape is slower by sqrt(1 - G). */
  const wind = s => (s.T > 21000 ? 2.6 : s.T > 10000 ? 1.3 : 0.7) * 617.7 * Math.sqrt(Math.max(s.m, 0.05) / s.R * Math.max(0.05, 1 - 2.6e-5 * s.L / Math.max(s.m, 0.05)));
  /* Color: Planck's law through the eye's response (CIE 1931, fits by Wyman, Sloan & Shirley 2013), as in Space sandbox. */
  const g = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
  const eye = l => [1.056 * g(l, 599.8, 0.0264, 0.0323) + 0.362 * g(l, 442, 0.0624, 0.0374) - 0.065 * g(l, 501.1, 0.049, 0.0382), 0.821 * g(l, 568.8, 0.0213, 0.0247) + 0.286 * g(l, 530.9, 0.0613, 0.0322), 1.217 * g(l, 437, 0.0845, 0.0278) + 0.681 * g(l, 459, 0.0385, 0.0725)];
  const rgb = ([x, y, z]) => { let c = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z].map(v => Math.max(0, v)); const m = Math.max(...c) || 1; return c.map(v => v / m); };
  const memo = {};
  function color(T) { const k = Math.round(60 * Math.log(Math.max(800, Math.min(T, 2e5)))); if (memo[k]) return memo[k]; T = Math.exp(k / 60); const s = [0, 0, 0]; for (let l = 380; l <= 780; l += 5) { const B = l ** -5 / (Math.exp(1.4388e7 / (l * T)) - 1), e = eye(l); for (let i = 0; i < 3; i++) s[i] += B * e[i]; } return memo[k] = rgb(s); }
  return { newborn, grow, state, times, tms, life, uv, wind, color, eye, rgb, PHASE, TSUN };
})();
if (typeof module !== 'undefined') module.exports = STARS;
