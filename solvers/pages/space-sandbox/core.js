'use strict';
/* Space sandbox: physics core. No drawing in here.
   Units: AU, years, Suns (as in Gravity Sim V7), so G = 4 pi^2. */
const G = 4 * Math.PI ** 2, KM = 149597870.7, C = 63241.077, YR = 31557600, KMS = YR / KM;  // KMS: 1 km/s in AU/yr
const RG = G / C ** 2;                              // GM/c^2 of one Sun, in AU (1.477 km)
const ME = 3.0035e-6, MJ = 317.83, RSUN = 695700 / KM, RE = 6371 / KM, TSUN = 5772;
const LY = 63241.077, MEARTH = 5.9722e24;           // a light-year in AU; the Earth in kg
const WDMAX = 1.44, NSMAX = 2.2, BDMAX = 0.075, BDMIN = 13 * MJ * ME;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---- What things are ---- */
// Main-sequence stars [mass, temperature, radius] in Suns and kelvin, from Mamajek's table of real stars (version 2022.04.16,
// pas.rochester.edu/~emamajek; Pecaut & Mamajek 2013), leaving out the few rows that would make a heavier star cooler or smaller.
// The three coolest rows matter: Dieterich et al. (2014) measured the end of the star sequence near 2,075 K. Models put it lower, 1,700 to 1,750 K in Burrows et al. (2001).
const MS = [[0.075, 2060, 0.097], [0.076, 2160, 0.0995], [0.078, 2350, 0.101], [0.079, 2380, 0.102], [0.08, 2420, 0.104], [0.085, 2570, 0.114], [0.088, 2630, 0.116], [0.09, 2680, 0.12], [0.093, 2740, 0.126], [0.102, 2810, 0.137], [0.123, 2930, 0.156], [0.162, 3060, 0.196], [0.184, 3110, 0.217], [0.23, 3210, 0.274], [0.27, 3270, 0.3], [0.37, 3430, 0.361], [0.4, 3470, 0.421], [0.44, 3560, 0.446], [0.47, 3620, 0.482], [0.5, 3660, 0.501], [0.54, 3770, 0.544], [0.57, 3850, 0.588], [0.59, 3930, 0.608], [0.62, 3990, 0.615], [0.64, 4100, 0.63], [0.69, 4300, 0.669], [0.7, 4440, 0.701], [0.73, 4600, 0.713], [0.78, 4830, 0.755], [0.82, 5100, 0.783], [0.86, 5170, 0.797], [0.88, 5270, 0.813], [0.9, 5380, 0.853], [0.94, 5480, 0.914], [0.95, 5550, 0.927], [0.97, 5600, 0.949], [0.98, 5660, 0.977], [0.985, 5680, 0.991], [1, 5772, 1], [1.03, 5860, 1.06], [1.06, 5930, 1.1], [1.08, 5990, 1.142], [1.13, 6050, 1.167], [1.18, 6180, 1.221], [1.21, 6280, 1.324], [1.25, 6350, 1.359], [1.33, 6550, 1.473], [1.38, 6670, 1.533], [1.44, 6750, 1.578], [1.46, 6820, 1.622], [1.5, 7020, 1.679], [1.61, 7220, 1.728], [1.75, 7400, 1.747], [1.81, 7590, 1.747], [1.83, 7910, 1.775], [1.88, 8100, 1.785], [1.93, 8250, 1.794], [1.98, 8800, 2.117], [2.05, 9300, 2.136], [2.18, 9700, 2.193], [2.68, 10400, 2.45], [2.75, 10700, 2.49], [3.38, 12300, 2.86], [3.92, 14000, 2.94], [4.3, 14500, 3.27], [4.7, 15700, 3.36], [5.1, 16400, 3.46], [5.4, 17000, 3.61], [6.1, 18500, 3.89], [7.3, 20600, 4.06], [9.9, 24500, 5.02], [11.8, 26000, 5.71], [14.8, 29000, 6.48], [17.7, 31400, 7.16], [18.7, 31900, 7.5], [20.2, 33300, 7.72], [21.9, 34300, 8.06], [23.6, 35100, 8.47], [26, 36100, 8.95], [28, 37100, 9.42], [31, 38300, 9.82], [35, 39500, 10.27], [38, 40500, 10.71], [43, 41400, 11.45], [48, 42900, 12.13], [59, 44900, 13.43]];
function along(v, from, to) {                        // straight lines between table rows, on log scales
  let i = 1; while (i < MS.length - 1 && v > MS[i][from]) i++;
  const a = MS[i - 1], b = MS[i], u = Math.log(v / a[from]) / Math.log(b[from] / a[from]);
  return a[to] * (b[to] / a[to]) ** u;
}
const TMIN = 2060, TMAX = 44900;
const massOfT = T => along(clamp(T, TMIN, TMAX), 1, 0), tOfMass = M => along(clamp(M, BDMAX, 59), 0, 1);
const lum = (R, T) => (R / RSUN) ** 2 * (T / TSUN) ** 4;            // Stefan-Boltzmann, in Suns
// Brown dwarfs cool for ever: Burrows et al. (2001) scaling. Age in billions of years.
const bdAge = (M, T) => (1550 * (M / 0.05) ** 0.83 / T) ** (1 / 0.32);
const bdMaxMass = T => clamp(0.05 * (T / (1550 * 13.8 ** -0.32)) ** (1 / 0.83), BDMIN, BDMAX - 1e-4);
// White dwarfs: Nauenberg's (1972) formula, for carbon and oxygen
const wdR = M => { const q = clamp(M / 1.454, 0.01, 0.998); return 0.01125 * RSUN * Math.sqrt(1 - q ** (4 / 3)) / q ** (1 / 3); };
// Planets: Zeng et al. (2016) for rock with an iron core; Chen & Kipping (2017) slopes for the big ones
const rockR = M => RE * M ** (1 / 3.7), iceR = M => 3.88 * RE * (M / 17.15) ** 0.59;
const gasR = M => 11 * RE * (M < 0.414 * MJ ? (0.414) ** -0.044 * (M / (0.414 * MJ)) ** 0.59 : (M / MJ) ** -0.044);
// Red giants [temperature, radius in Suns]: averages of 191 measured ones, van Belle et al. (2021, arXiv 2107.09205), its Table 11 matched to its Table 6 by color.
// Single giants stray by 20 to 40%. Below the coolest row the line simply carries on, which is a guess.
const GIANTS = [[4897, 12.1], [4505, 24.3], [4128, 42.6], [3914, 61.5], [3738, 71.6], [3549, 93.6], [3455, 94.3], [3349, 112.7], [3223, 170.4]];
const giantR = T => { let i = 1; while (i < GIANTS.length - 1 && T < GIANTS[i][0]) i++; const [a, u] = GIANTS[i - 1], [b, v] = GIANTS[i]; return u * (v / u) ** (Math.log(T / a) / Math.log(b / a)); };
// The share of all sunlight a world throws back (Bond albedo), which sets its temperature. It is not the brightness seen from Earth (geometric albedo, al).
// Measured where known (bo). Otherwise al times 0.39, the usual rule for asteroids (Bowell et al. 1989, slope 0.15).
const bond = b => b.p.bo ?? (b.p.al != null ? 0.39 * b.p.al : ALBEDO[b.kind]);
const ALBEDO = { rock: 0.15, ocean: 0.3, ice: 0.3, gas: 0.4, small: 0.1 };
const PLANET = k => k in ALBEDO, STAR = k => k === 'star' || k === 'giant' || k === 'super';

/* ---- Elements ----  Shares of a body's mass. "Other" is mostly silicon, magnesium, neon and sulfur, or, after a neutron star merger, other heavy metals. */
const EL = [['H', 'Hydrogen', [235, 120, 150]], ['He', 'Helium', [250, 214, 110]], ['C', 'Carbon', [150, 150, 165]], ['O', 'Oxygen', [90, 165, 255]], ['Fe', 'Iron', [225, 95, 50]], ['Au', 'Gold', [255, 190, 0]], ['+', 'Other', [130, 205, 150]]];
const SOLAR = [0.7381, 0.2485, 0.0024, 0.0058, 0.0013, 9e-10, 0.0039];             // the Sun's surface: Asplund et al. (2009)
const EARTH = [0.0003, 0, 0.0007, 0.297, 0.32, 1.6e-7, 0.382], MOON = [0, 0, 0, 0.42, 0.13, 0, 0.45];
const ICE = [0.20, 0.04, 0.09, 0.50, 0.08, 0, 0.09], GAS = [0.69, 0.23, 0.015, 0.04, 0.01, 0, 0.015];   // giants' insides are poorly known
const IA = [0, 0, 0.035, 0.104, 0.544, 0, 0.317];     // white dwarf explosion: model W7, Iwamoto et al. (1999), Table 3
const KILO = [0, 0, 0, 0, 0, 9.5e-4, 0.99905];        // neutron star merger: 3 to 13 Earths of gold in 0.01 to 0.04 Suns of debris (Cote et al. 2018, for the 2017 merger)
// Everything a dying star throws out, in Suns: [mass at birth, carbon, oxygen, iron, other (neon, magnesium, silicon, sulfur)]. Nomoto et al. (2006, astro-ph/0605725), Table 2, Z = 0.02, 1e51 erg.
// One rule for every mass: all isotopes of the element added up. Oxygen is the sum of the table's rows for oxygen-16, 17 and 18, carbon of 12 and 13, iron of 54, 56, 57 and 58, other of neon, magnesium, silicon and sulfur.
const SN = [[13, 0.108, 0.2224, 0.08746, 0.1864], [15, 0.06625, 0.1654, 0.08966, 0.2021], [18, 0.1374, 0.7826, 0.09295, 0.426], [20, 0.2465, 1.056, 0.09376, 0.5974], [25, 0.2186, 2.436, 0.09665, 1.342], [30, 0.2519, 3.228, 0.1039, 1.576], [40, 0.5964, 7.343, 0.08967, 3.056]];
// Small worlds, by what they are mostly made of. Rough: only a few have been sampled. Rock: carbon-rich meteorites (CI, after Lodders); ice: half that rock, half water ice.
const CI = [0.02, 0, 0.035, 0.46, 0.185, 1.5e-7, 0.3], ICY = [0.066, 0, 0.017, 0.675, 0.093, 7e-8, 0.149], METAL = [0, 0, 0, 0.15, 0.6, 1e-6, 0.25];
const bare = k => k === 'ns' || k === 'bh';                                           // crushed to neutrons, or gone: no elements left
const wdOf = M => Math.min(0.6 * M, 0.109 * M + 0.394);                               // the core a giant leaves (Kalirai et al. 2008)
const helium = (e, f) => e.map((v, i) => i === 0 ? v * (1 - f) : i === 1 ? v + f * e[0] : v);   // hydrogen in a share f of the star has fused
const ash = e => { const r = e[0] + e[1]; return e.map((v, i) => i < 2 ? 0 : i === 2 ? v + 0.4 * r : i === 3 ? v + 0.6 * r : v); };  // helium burned to carbon and oxygen
function natural(b) {
  const k = b.kind, M = b.p.M; if (bare(k)) return null;
  return k === 'giant' ? helium(SOLAR, wdOf(M) / M) : k === 'super' ? helium(SOLAR, 0.3) : k === 'wd' ? M < 0.45 ? helium(SOLAR, 1) : ash(SOLAR) : k === 'rock' ? M < 0.02 ? MOON : EARTH : k === 'ocean' ? EARTH : k === 'small' ? ({ moon: MOON, metal: METAL, ice: ICY })[b.p.mat] || CI : k === 'ice' ? ICE : k === 'gas' ? GAS : SOLAR;
}
// Fusing 1 kg of hydrogen into helium frees 0.71% of it as light, so a star's brightness says how fast it burns. In Suns a year.
const LSUN = 3.828e26, MSUN = 1.98841e30, burnRate = b => STAR(b.kind) && !isBD(b) && !b.p.rs ? b.L * LSUN * YR / (0.0071 * 299792458 ** 2) / MSUN : 0;

/* Black holes. a: spin from -1 to 1. Radii in units of GM/c^2 (Bardeen, Press & Teukolsky 1972). */
const horizon = a => 1 + Math.sqrt(1 - a * a);
function isco(a) {                                   // a > 0: orbiting the way the hole spins
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a)), z2 = Math.sqrt(3 * a * a + z1 * z1);
  return 3 + z2 - Math.sign(a) * Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
}
const photon = a => 2 * (1 + Math.cos(2 / 3 * Math.acos(-a)));

function refresh(b) {                                // everything that follows from the dials
  const p = b.p; b.a = 0; b.L = 0; b.T = p.T || 0;
  switch (b.kind) {
    case 'star':
      if (p.T >= TMIN && p.M < BDMAX - 1e-9) p.T = TMIN - 1;   // a brown dwarf from a box saved when the line was drawn higher
      if (p.T < TMIN) { p.M = clamp(p.M, BDMIN, bdMaxMass(p.T)); b.R = 0.1 * RSUN; }
      else b.R = along(clamp(p.M, BDMAX, 59), 0, 2) * RSUN * (p.M > 59 ? (p.M / 59) ** 0.57 : 1);
      if (p.rs) b.R = p.rs * RSUN;                   // a real star whose measured size is not the ordinary one
      b.m = p.M; break;
    case 'giant': b.m = p.M; b.R = giantR(p.T) * RSUN; break;
    case 'super': b.m = p.M; b.R = p.R * RSUN; break;
    case 'wd': b.m = p.M; b.R = wdR(p.M); break;
    case 'ns': b.m = p.M; b.R = 12 / KM; break;
    case 'bh': b.m = p.M; b.a = p.a; b.R = RG * b.m * horizon(p.a); break;
    case 'small': p.H ??= 0; b.R = p.d / 2 / KM; p.M = 4 / 3 * Math.PI * (p.d * 500) ** 3 * p.q * 1000 / MEARTH; b.m = p.M * ME; break;   // width in km and density in g/cm3 give the mass
    case 'cloud': b.m = p.M; b.R = p.w * LY / 2; break;                                // never put in the box as a body: only for the dials
    case 'kit': b.m = 0; b.R = 0; break;
    default: b.m = p.M * ME; if (p.r) { b.R = p.r * RE; break; } b.R = b.kind === 'gas' ? gasR(p.M) : b.kind === 'ice' ? iceR(p.M) : rockR(p.M);
  }
  if (!PLANET(b.kind) && b.kind !== 'bh') b.L = lum(b.R, b.T);
  if (!b.own) b.e = natural(b);
  return b;
}
const isBD = b => b.kind === 'star' && b.p.T < TMIN;
const pulsing = b => b.kind === 'ns' && b.p.B / b.p.P ** 2 > 1.7e11;  // the radio "death line" (Bhattacharya et al. 1992)

/* ---- The world ---- */
const MAXD = 4000;                                   // loose particles
class World {
  constructor() { this.lamp = 0; this.bumps = []; this.b = []; this.t = 0; this.half = 1; this.log = []; this.next = 1; this.made = EL.map(() => 0); this.wipe(); this.dirty(); }
  wipe() { this.n = 0; this.d = new Float64Array(MAXD * 5); this.c = new Uint8Array(MAXD); this.colors = []; this.stuff = []; this.soft = []; this.tauD = Infinity; }
  dirty() { this.pairs = null; }
  say(text, kind = '', b = null, more = {}) { this.log.push({ text, kind, x: b ? b.x : 0, y: b ? b.y : 0, t: this.t, ...more }); }
  add(kind, p, x, y, vx = 0, vy = 0, name = '') {
    const b = refresh({ kind, p: { ...p }, x, y, vx, vy, name, id: this.next++, seed: Math.random() * 1e4 }); this.b.push(b); this.dirty(); return b;
  }
  color(rgb, e = null, soft = 0) {                             // a batch of debris: its color and what it is made of
    const k = rgb.map(Math.round).join(), n = this.colors.length, same = i => this.colors[i] === k && (this.soft[i] || 0) === soft && (e ? this.stuff[i] && e.every((v, j) => Math.abs(v - this.stuff[i][j]) < 0.004) && Math.abs(e[5] - this.stuff[i][5]) <= 0.1 * e[5] : !this.stuff[i]);
    for (let i = 0; i < n; i++) if (same(i)) return i;
    if (n < 255) { this.colors.push(k); this.stuff.push(e); this.soft.push(soft); return n; }
    const used = new Set(this.c.subarray(0, this.n)); for (let i = 0; i < n; i++) if (!used.has(i)) { this.colors[i] = k; this.stuff[i] = e; this.soft[i] = soft; return i; } return 0;
  }
  /* ---- Making elements ---- */
  become(b, e) { const m = b.m; if (b.e && e) e.forEach((v, i) => { this.made[i] += m * (v - b.e[i]); }); b.e = e; b.own = true; }   // same mass, new elements
  mixIn(b, m, e) { if (bare(b.kind) || !b.e || !e) return; const M = b.m + m; b.e = b.e.map((v, i) => (v * b.m + e[i] * m) / M); b.own = true; }
  burn(t) { for (const b of this.b) { const q = burnRate(b) * t; if (q && b.e) { const f = Math.min(b.e[0], q / b.m); b.e = b.e.map((v, i) => i === 0 ? v - f : i === 1 ? v + f : v); b.own = true; this.made[0] -= f * b.m; this.made[1] += f * b.m; } } }
  layers(b, m, e, N, speed, inside = 0) {            // debris sorted by element, heaviest slowest, as in a real supernova; colors are a code
    const now = EL.map((_, i) => i).filter(i => e[i] > 1e-3 || i === 5 && e[i] > 1e-4);
    for (const i of now) { const one = EL.map((_, j) => j === i ? 1 : 0), n = 2 * Math.ceil(Math.max(24, N * e[i]) / 2), q = [1, 0.9, 0.7, 0.65, 0.4, 0.8, 0.5][i]; this.spray(b, m * e[i], n, u => q * speed(u), EL[i][2], inside, one); }
  }
  dust(x, y, vx, vy, m, c) {
    if (this.n >= MAXD) { const k = 5 * (Math.random() * MAXD | 0), d = this.d; if (d[k + 4] > m) return; this.lost = (this.lost || 0) + d[k + 4]; d.set([x, y, vx, vy, m], k); this.c[k / 5] = c; return; }
    this.d.set([x, y, vx, vy, m], 5 * this.n); this.c[this.n++] = c; this.tauD = 0;
  }
  kill(i) { const e = --this.n; if (i !== e) { this.d.copyWithin(5 * i, 5 * e, 5 * e + 5); this.c[i] = this.c[e]; } }

  /* Gravity between two bodies. Newton far away; near a horizon the pull steepens as in Artemova, Bjornsson & Novikov (1996):
       g = GM / (r^(2-B) (r - rh)^B),   B = r_isco / rh - 1
     With no spin that is Paczynski & Wiita's GM / (r - rh)^2. It puts the last stable orbit where Einstein's theory does. */
  table() {
    const n = this.b.length, P = new Array(n * n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const p = this.b[i], q = this.b[j], M = p.m + q.m, a = (p.m * p.a + q.m * q.a) / M, h = horizon(a), rg = RG * M;
      P[i * n + j] = { k: G * M, rh: rg * h, bp: isco(a) / h - 1, bm: isco(-a) / h - 1, fi: q.m / M, fj: p.m / M, eta: p.m * q.m / (M * M), rg };
    }
    for (const b of this.b) { const h = horizon(b.a); b.k = G * b.m; b.rh = RG * b.m * h; b.bp = isco(b.a) / h - 1; b.bm = isco(-b.a) / h - 1; }
    return this.pairs = P;
  }
  accel(A) {
    const B = this.b, n = B.length, P = this.pairs; A.fill(0); let q = 0, dq = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const p = B[i], o = B[j], w = P[i * n + j], x = p.x - o.x, y = p.y - o.y, u = p.vx - o.vx, v = p.vy - o.vy, r2 = x * x + y * y, r = Math.sqrt(r2);
      let g = w.k / r2; const e = w.rh / r;
      if (e > 1e-9) { const s = 1 / (1 - Math.min(e, 0.97)), be = x * v - y * u >= 0 ? w.bp : w.bm; g *= be === 2 ? s * s : s ** be; }
      let ax = -g * x / r, ay = -g * y / r; const v2 = u * u + v * v;
      const z = g / r + v2 / r2; if (z > q) { q = z; dq = -(x * u + y * v) / r2 * (5 * g / r + 2 * v2 / r2); }
      if (w.rg / r > 1e-6) {                         // gravitational waves carry orbital energy away (2.5PN, Damour-Deruelle)
        const f = 1.6 * w.eta * w.k * w.k / (C ** 5 * r * r2), rd = (x * u + y * v) / r, R = f * rd * (3 * v2 + 17 / 3 * w.k / r) / r, V = f * (v2 + 3 * w.k / r);
        ax += R * x - V * u; ay += R * y - V * v;
      }
      A[2 * i] += w.fi * ax; A[2 * i + 1] += w.fi * ay; A[2 * j] -= w.fj * ax; A[2 * j + 1] -= w.fj * ay;
    }
    this.dtau = q > 0 ? -0.5 * dq / q ** 1.5 : 0;     // how fast that time scale is changing
    return q > 0 ? 1 / Math.sqrt(q) : Infinity;      // shortest time scale of any pair
  }
  /* Runs up to `time` years, stopping early at `until` (a clock time in ms). Returns the years done. */
  advance(time, until = Infinity, fine = 0.09) {
    let left = time, guard = 0; const now = () => performance.now();
    while (left > 0) {
      if (!this.pairs) this.table();
      const B = this.b, n = B.length; if (!this.A || this.A.length !== 2 * n) { this.A = new Float64Array(2 * n); this.X = new Float64Array(2 * n); }
      const A = this.A, X = this.X; let h = left; const tau = this.accel(A); h = Math.min(h, fine * tau / clamp(1 - 0.5 * fine * this.dtau, 0.7, 1.4));   // the step fits its middle, not its start, so falling in and flying out are treated alike and energy doesn’t creep
      if (this.n) h = Math.min(h, Math.max(4 * this.tauD, left * 1e-3));
      h = Math.min(h, this.toWall());   // end the step just as something reaches a wall
      if (h > left * (1 - 1e-9)) h = left;
      for (let i = 0; i < n; i++) { X[2 * i] = B[i].x; X[2 * i + 1] = B[i].y; }
      if (n > 1) for (let q = 0; q < 7; q++) {       // seven leapfrogs whose errors cancel (Yoshida, 6th order), as in V7
        const dt = h * Y6[q];
        for (let i = 0; i < n; i++) { const b = B[i]; b.vx += 0.5 * dt * A[2 * i]; b.vy += 0.5 * dt * A[2 * i + 1]; b.x += dt * b.vx; b.y += dt * b.vy; }
        this.accel(A); for (let i = 0; i < n; i++) { const b = B[i]; b.vx += 0.5 * dt * A[2 * i]; b.vy += 0.5 * dt * A[2 * i + 1]; }
      } else for (const b of B) { b.x += h * b.vx; b.y += h * b.vy; }
      if (this.n) this.moveDust(h, X);
      this.t += h; left -= h; this.touch(); this.walls();
      if (++guard % 4 === 0 && now() > until || this.n > 200 && now() > until) break;
    }
    this.burn(time - left); return time - left;
  }
  /* Loose particles feel every body, and pull back on it, but not on each other. Each takes its own small steps. */
  moveDust(h, X) {
    const B = this.b, n = B.length, d = this.d; let slow = Infinity; const gain = new Float64Array(n * 4), GE = new Float64Array(7 * n), I = new Float64Array(2 * n), gx = new Float64Array(n), gy = new Float64Array(n); let any = false;
    for (let i = this.n - 1; i >= 0; i--) {
      const k = 5 * i, mass = d[k + 4]; let x = d[k], y = d[k + 1], u = d[k + 2], v = d[k + 3], e2 = 0, t = 0, hit = -1, ax = 0, ay = 0, q = 0, near = 0; { const w = this.soft[this.c[i]] || 0; if (w > 300) e2 = (0.15 * w) ** 2; }   // a puff of a big nebula is itself spread out, so close to a star its pull levels off (Plummer softening)
      const pull = () => {
        ax = ay = q = 0; const f = h ? t / h : 1;
        for (let j = 0; j < n; j++) {
          const b = B[j], dx = x - X[2 * j] - f * (b.x - X[2 * j]), dy = y - X[2 * j + 1] - f * (b.y - X[2 * j + 1]), r2 = dx * dx + dy * dy, r = Math.sqrt(r2);
          if (r < (b.kind === 'bh' ? 1.05 * b.rh : b.R)) { hit = j; return; }
          let g = e2 ? b.k * r / (r2 + e2) ** 1.5 : b.k / r2; const e = b.rh / r;
          if (e > 1e-6) { const s = 1 / (1 - e), be = dx * (v - b.vy) - dy * (u - b.vx) >= 0 ? b.bp : b.bm; g *= be === 2 ? s * s : s ** be; }
          gx[j] = g * dx / r; gy[j] = g * dy / r; ax -= gx[j]; ay -= gy[j]; const du = u - b.vx, dv = v - b.vy, w = g / r, z = (w + (du * du + dv * dv) / r2); if (w > near) near = w; if (z > q && (w > 1e-3 * q || !q)) q = z;
        }
      };
      const kick = s => { u += s * ax; v += s * ay; if (mass) for (let j = 0; j < n; j++) { I[2 * j] += mass * s * gx[j]; I[2 * j + 1] += mass * s * gy[j]; } };
      pull(); let c = 0;
      const H = this.half, room = (x, u) => u > 0 && x < H ? (H - x) / u : u < 0 && x > -H ? (-H - x) / u : Infinity;
      while (t < h && hit < 0 && c++ < 400) {
        let s = Math.min(h - t, q ? 0.08 / Math.sqrt(q) : h); s = Math.min(s, Math.min(room(x, u), room(y, v)) + 1e-9 * H / Math.max(Math.abs(u), Math.abs(v), 1e-99));
        kick(0.5 * s); x += s * u; y += s * v; t += s; pull(); if (hit >= 0) break; kick(0.5 * s);
        if (x >= H && u > 0 || x <= -H && u < 0) u = -u; if (y >= H && v > 0 || y <= -H && v < 0) v = -v;   // the wall turns it around at the same speed
      }
      if (hit >= 0) {
        const m = d[k + 4], b = B[hit]; if (m) { any = true; const o = 4 * hit, e = this.stuff[this.c[i]] || SOLAR; for (let z = 0; z < 7; z++) GE[7 * hit + z] += m * e[z]; gain[o] += m; gain[o + 1] += m * u; gain[o + 2] += m * v; gain[o + 3] += m * ((x - b.x) * (v - b.vy) - (y - b.y) * (u - b.vx)); }
        this.kill(i); continue;
      }
      d[k] = x; d[k + 1] = y; d[k + 2] = u; d[k + 3] = v; if (near) slow = Math.min(slow, 1 / Math.sqrt(near));
    }
    this.tauD = slow; for (let j = 0; j < n; j++) { B[j].vx += I[2 * j] / B[j].m; B[j].vy += I[2 * j + 1] / B[j].m; }
    if (any) for (let j = n - 1; j >= 0; j--) if (gain[4 * j]) {
      const b = B[j], m = gain[4 * j], M = b.m + m; b.vx = (b.vx * b.m + gain[4 * j + 1]) / M; b.vy = (b.vy * b.m + gain[4 * j + 2]) / M;
      if (b.kind === 'bh') b.p.a = clamp((b.p.a * b.m * b.m + gain[4 * j + 3] * C / G) / (M * M), -0.998, 0.998);
      this.mixIn(b, m, Array.from(GE.subarray(7 * j, 7 * j + 7), v => v / m)); this.setMass(b, M);
    }
  }
  /* The walls. A mirror for things: the speed into the wall is turned around and nothing else changes, so energy is kept exactly. Momentum is not:
     the wall takes it, as if it were infinitely heavy. Real space has no such wall. A big body turns when its edge touches. */
  edge(b) { return this.half - Math.min(b.R, 0.5 * this.half); }
  toWall() {                                         // time until the first thing touches a wall, plus a hair, so that it does touch
    let t = Infinity; const e = 1e-9 * this.half, f = (x, v, L) => { if (v && Math.abs(x) < L) t = Math.min(t, (L - Math.sign(v) * x + e) / Math.abs(v)); };
    for (const b of this.b) { const L = this.edge(b); f(b.x, b.vx, L); f(b.y, b.vy, L); } return t;
  }
  walls() {
    for (const b of this.b) {
      const L = this.edge(b), X = Math.abs(b.x) >= L && b.x * b.vx > 0, Y = Math.abs(b.y) >= L && b.y * b.vy > 0; if (!X && !Y) continue;
      if (X) b.vx = -b.vx; if (Y) b.vy = -b.vy; b.hits = (b.hits || 0) + 1; this.bumps.push([X ? Math.sign(b.x) : 0, Y ? Math.sign(b.y) : 0, b.x, b.y]); if (this.bumps.length > 20) this.bumps.shift();
    }
  }
  sweep() { const H = this.half, d = this.d; for (let i = 0; i < this.n; i++) for (const k of [5 * i, 5 * i + 1]) d[k] = clamp(d[k], -H, H); }   // a shrinking box pushes loose bits in
  drop(b) { const i = this.b.indexOf(b); if (i >= 0) { this.b.splice(i, 1); this.dirty(); } }
  turn(b, kind, p) { if (bare(kind)) { b.e = null; b.own = true; } b.kind = kind; b.p = p; refresh(b); this.dirty(); }

  setMass(b, M) {                                    // mass gained: may push a body over one of nature's limits
    const p = b.p; if (Math.abs(M / b.m - 1) > 0.01) { delete p.r; delete p.rs; delete p.n; }   // no longer the measured world it was
    if (b.kind === 'small') { if (M > 0.1 * ME) { this.turn(b, 'rock', { M: M / ME, H: p.H || 0, g: 0 }); } else { p.d *= Math.cbrt(M / b.m); refresh(b); } this.dirty(); return; } b.m = M; this.dirty();
    if (PLANET(b.kind)) { p.M = M / ME; if (M > BDMIN) { this.turn(b, 'star', { T: 2000, M }); this.say(`${b.name} passed 13 Jupiters: it is now a brown dwarf`, 'new', b); } else refresh(b); return; }
    p.M = M;
    if (b.kind === 'star') { if (M >= BDMAX) { if (p.T < TMIN) this.say(`${b.name} is heavy enough to burn hydrogen: a star is born`, 'new', b); p.T = tOfMass(M); } refresh(b); }
    else if (b.kind === 'wd' && M >= WDMAX) this.blast(b, null, 'Too heavy to hold itself up: the white dwarf blew itself apart (type Ia supernova)');
    else if (b.kind === 'ns' && M > NSMAX) { this.turn(b, 'bh', { M, a: 0 }); this.say(`${b.name} grew past ${NSMAX} Suns and collapsed into a black hole`, 'gw', b); }
    else refresh(b);
  }

  /* ---- Meetings ---- */
  touch() {
    const B = this.b;
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      let p = B[i], q = B[j]; if (q.m > p.m) [p, q] = [q, p];    // p: the heavier
      const r = Math.hypot(p.x - q.x, p.y - q.y), rh = 1.15 * RG * (p.m + q.m) * horizon((p.m * p.a + q.m * q.a) / (p.m + q.m));
      const meet = p.kind === 'bh' ? rh : Math.max(rh, p.R + (q.kind === 'bh' ? 0 : q.R));
      const tide = q.kind === 'bh' ? 0 : (PLANET(q.kind) ? 1.26 : 1) * q.R * Math.cbrt(p.m / q.m);   // rigid Roche limit for planets, tidal radius for stars
      if (tide > meet && r < tide && !(q.kind === 'small' && this.stays(p, q, meet))) { this.shred(q, p); return this.touch(); }
      if (r < meet) { this.merge(p, q); return this.touch(); }
    }
  }
  stays(p, q, meet) {                                // small things that cross the tidal limit without coming apart
    if (q.p.d < 0.2) return true;                    // under about 200 m, rock is held by its own strength, not by gravity
    const x = q.x - p.x, y = q.y - p.y, u = q.vx - p.vx, v = q.vy - p.vy, k = G * (p.m + q.m), L = x * v - y * u, E = (u * u + v * v) / 2 - k / Math.hypot(x, y);
    return L * L / k / (1 + Math.sqrt(Math.max(0, 1 + 2 * E * L * L / (k * k)))) < meet;   // its closest point is below the surface: it hits before the tide has time to work
  }
  spray(b, m, N, speed, tint, inside = 0, e = b.e) {          // a shell of debris; speed(k) is its speed far away
    const c = this.color(tint, e), M = b.m;
    let th = 0, s = 0; for (let i = 0; i < N; i++) {     // thrown out in opposite pairs, so the shell has no net push
      if (i % 2) th += Math.PI; else { th = Math.random() * 2 * Math.PI; s = speed(Math.random()); }
      const r = b.R * (inside + 1.02), v = Math.min(0.9 * C, Math.sqrt(s * s + 2 * G * M / (r - RG * M * horizon(b.a || 0))));
      this.dust(b.x + r * Math.cos(th), b.y + r * Math.sin(th), b.vx + v * Math.cos(th), b.vy + v * Math.sin(th), m / N, c);
    }
  }
  shred(q, p) {
    const N = q.kind === 'small' ? 400 : PLANET(q.kind) ? 500 : 1300, core = q.kind === 'giant' ? wdOf(q.m) : 0, out = core ? envelope(q) : q.e, c = this.color(tintOf(q), out), c2 = this.color(tintOf(q).map(x => x * 0.75 + 20), out);
    // Every piece starts with the star's own velocity. Being nearer or farther is what binds or frees it: the "frozen-in" picture.
    for (let i = 0; i < N; i++) { const r = q.R * Math.random() ** 0.7, th = Math.random() * 2 * Math.PI; this.dust(q.x + r * Math.cos(th), q.y + r * Math.sin(th), q.vx, q.vy, (q.m - core) / N, i % 3 ? c : c2); }
    this.say(`${p.name} pulled ${q.name} apart` + (core ? ': only its white dwarf core is left' : ''), 'shred', q);
    if (core) { q.e = helium(out, 1); q.own = true; this.turn(q, 'wd', { M: core, T: 60000 }); } else this.drop(q);
  }
  merge(p, q) {                                      // p heavier. Mass and momentum are kept, apart from what waves or blasts carry off
    const M = p.m + q.m, L = (q.x - p.x) * (q.vy - p.vy) - (q.y - p.y) * (q.vx - p.vx), v2 = (q.vx - p.vx) ** 2 + (q.vy - p.vy) ** 2, both = k => p.kind === k && q.kind === k;
    const compact = k => k === 'bh' || k === 'ns', at = { x: (p.x * p.m + q.x * q.m) / M, y: (p.y * p.m + q.y * q.m) / M, vx: (p.vx * p.m + q.vx * q.m) / M, vy: (p.vy * p.m + q.vy * q.m) / M };
    const was = [p.name, q.name], ks = [p.kind, q.kind], mu = p.m * q.m / M; this.mixIn(p, q.m, q.e); if (bare(p.kind) !== bare(q.kind)) p.own = true; this.drop(q); Object.assign(p, at); this.dirty();
    if (ks.includes('bh')) {
      if (compact(ks[0]) && compact(ks[1])) {        // two compact objects: fits to supercomputer runs
        const f = remnant(p.m, q.m, p.a, q.a, Math.sign(L) || 1), lost = f.e * M; this.turn(p, 'bh', { M: M - lost, a: f.a });
        this.say(`${was[0]} and ${was[1]} merged: ${sig(M - lost)} Suns, spin ${Math.abs(f.a).toFixed(2)}. ${sig(lost)} Suns of mass left as gravitational waves`, 'gw', p); return;
      }
      const hole = ks[0] === 'bh' ? p : q, a = clamp((hole.p.a * hole.m ** 2 + mu * L * C / G) / (M * M), -0.998, 0.998), sunk = hole === q;
      p.name = hole.name; this.turn(p, 'bh', { M, a }); this.say(sunk ? `${was[1]} sank into ${was[0]} and ate it from inside` : `${was[0]} swallowed ${was[1]} whole`, 'swallow', p); return;
    }
    if (both('ns')) {
      const gone = 0.03 * M, m = M - gone; p.p.M = m; const Rn = p.R; this.dirty();
      if (m > NSMAX) this.turn(p, 'bh', { M: m, a: 0.7 * (Math.sign(L) || 1) }); else this.turn(p, 'ns', { ...p.p, M: m, T: 1e7, P: 0.002 }); p.R = Math.max(p.R, Rn);
      this.layers(p, 0.01 * M, KILO, 350, u => (0.1 + 0.2 * u) * C, 2); KILO.forEach((v, i) => { this.made[i] += 0.01 * M * v; }); refresh(p);
      this.say(`Two neutron stars merged into a ${m > NSMAX ? 'black hole' : 'heavier neutron star'} of ${sig(m)} Suns. The debris holds about ${sig(0.01 * M * KILO[5] / ME, 1)} Earths of gold`, 'gw', p, { big: 1 }); return;
    }
    if (p.kind === 'ns' || q.kind === 'ns') {
      if (STAR(ks[0]) || STAR(ks[1])) { this.turn(p, 'bh', { M, a: 0 }); this.say(`${ks[0] === 'ns' ? was[0] : was[1]} sank to the core of the star and collapsed into a black hole (likely, but never seen for certain)`, 'gw', p); }
      else { this.setMass(p, M); this.say(`${was[1]} crashed onto ${was[0]}`, 'hit', p); } return;
    }
    if (both('wd') || PLANET(ks[1]) && p.kind === 'wd') { this.say(`${was[1]} crashed into ${was[0]}`, 'hit', p); this.setMass(p, M); return; }
    if (p.kind === 'wd' || q.kind === 'wd') { this.turn(p, M > 8 ? 'super' : 'giant', M > 8 ? { T: 3600, M, R: 700 } : { T: 4200, M }); this.say(`A white dwarf sank into a star: they became a giant of ${sig(M)} Suns`, 'new', p); return; }
    if (!PLANET(p.kind)) {
      const T = Math.max(p.p.T, q.p.T || 0); if (isBD(p) && M < BDMAX) p.p.T = Math.min(T, 2000);
      this.setMass(p, M); this.say(PLANET(ks[1]) ? `${was[1]} fell into ${was[0]}` : `${was[0]} and ${was[1]} merged into one star of ${sig(M)} Suns`, 'hit', p); return;
    }
    const boom = 0.5 * mu * MSUN * v2 * (KM * 1000 / YR) ** 2 / 4.184e15, dent = ks[1] === 'small' && q.m < 0.01 * p.m;   // energy of the hit, in megatons of TNT
    const hot = Math.min(5000, 0.5 * mu / M * v2 * (KM * 1000 / YR) ** 2 / 1000), out = Math.min(0.02 * M, 0.3 * q.m);  // impact energy into rock at 1000 J/kg/K
    if (hot > 1) p.p.H = Math.max(p.p.H || 0, hot); this.setMass(p, M - out); const ve = Math.sqrt(2 * G * p.m / p.R); this.spray(p, out, dent ? 60 : 260, u => ve * (u < 0.6 ? 0 : 0.4 * (u - 0.6)), [255, 150, 80]);
    // most of it is thrown a little below escape speed, so it falls back
    for (let i = Math.max(0, this.n - (dent ? 60 : 260)); i < this.n; i++) if (i % 5) { const k = 5 * i, f = 0.72 + 0.26 * Math.random(); this.d[k + 2] = p.vx + f * (this.d[k + 2] - p.vx); this.d[k + 3] = p.vy + f * (this.d[k + 3] - p.vy); }
    this.say(`${was[1]} hit ${was[0]} at ${sig(Math.sqrt(v2) / KMS)} km/s: ${ks[0] === 'gas' || ks[0] === 'ice' ? 'swallowed by its atmosphere' : dent ? `as much energy as ${sig(boom)} megatons of TNT` : hot > 1200 ? 'one molten world' : 'now one body'}`, 'hit', p);
  }
  blast(b, left, text, speed = 1e4) {                // left: the remnant {kind, p}, or null for none
    const m0 = b.m, m1 = left ? left.p.M : 0, me = m0 - m1, before = b.e, wd = left && left.kind === 'wd'; let e, rest = null;
    if (!left) e = IA;                               // a white dwarf fuses mostly to iron
    else if (wd) { e = envelope(b); rest = ash(b.e); }
    else {                                           // hydrogen comes from the outer layers, new elements from the burned core
      // A black hole swallows most of the new elements: the tenth that gets out is a rough guess. Metals the star has eaten come out on top.
      const hole = left.kind === 'bh', [C2, O2, Fe2, X2] = yields(m0), y = [0, 0, C2, O2, Fe2, 0, X2], mass = b.e.map((v, i) => i < 2 ? 0 : hole ? v * me + (i === 4 ? 0 : 0.1 * y[i]) : Math.max(SOLAR[i] * me, y[i]) + Math.max(0, v - SOLAR[i]) * me);
      mass[0] = Math.min(b.e[0] * m0, 0.85 * me); mass[1] = Math.max(0, me - mass.reduce((a, v) => a + v, 0)); const all = mass.reduce((a, v) => a + v, 0); e = mass.map(v => v / all);
    }
    // the box's books: new elements are what came out, less what went in. Matter crushed into a remnant is counted as lost, not unmade
    const kept = wd ? rest : before && helium(before, 1);   // a burned core holds no hydrogen
     if (before) e.forEach((v, i) => { this.made[i] += v * me - before[i] * m0 + (kept ? kept[i] * m1 : 0); });
    this.layers({ ...b, m: m1 }, me, e, 900, u => speed * KMS * (0.35 + 0.65 * u)); this.say(text, speed > 1000 ? 'boom' : 'new', b, { v: speed * KMS });
    if (left) { b.e = rest; b.own = true; this.turn(b, left.kind, left.p); } else this.drop(b);
  }
  fate(b) {                                          // the next stage of a star's life; null when there is none within reach
    if (b.kind === 'star') { if (isBD(b)) return null; if (b.m < 0.5) return null; return b.m < 8 ? 'Age into a red giant' : 'Age into a supergiant'; }
    if (b.kind === 'giant') return 'Shed its layers'; if (b.kind === 'super') return 'Blow it up'; return null;
  }
  age(b) {
    const M = b.m;
    if (b.kind === 'star') { if (M < 8) { this.become(b, helium(b.e, wdOf(M) / M)); this.turn(b, 'giant', { M, T: 3900 }); this.say(`${b.name} ran out of hydrogen in its core and swelled into a red giant`, 'new', b); } else { this.become(b, helium(b.e, 0.3)); this.turn(b, 'super', { M, T: 3600, R: 700 }); this.say(`${b.name} swelled into a red supergiant`, 'new', b); } }
    else if (b.kind === 'giant') { const m = wdOf(M); this.blast(b, { kind: 'wd', p: { M: m, T: 100000 } }, `${b.name} puffed off its outer layers. A white dwarf of ${sig(m)} Suns is left`, 20); }
    else if (b.kind === 'super') { const hole = M > 20, m = hole ? 0.35 * M : 1.4; this.blast(b, hole ? { kind: 'bh', p: { M: m, a: 0 } } : { kind: 'ns', p: { M: m, T: 5e6, P: 0.03, B: 4e12 } }, `${b.name} went supernova and left a ${hole ? 'black hole' : 'neutron star'} of ${sig(m)} Suns`); }
  }

  /* ---- Orbits ---- */
  host(x, y, skip = null) {                          // whose orbit would something here be in?
    const B = this.b.filter(b => b !== skip); if (!B.length) return null;
    let top = B.reduce((a, b) => b.m / ((b.x - x) ** 2 + (b.y - y) ** 2) > a.m / ((a.x - x) ** 2 + (a.y - y) ** 2) ? b : a), best = B.reduce((a, b) => b.m > a.m ? b : a);
    if (top.m > 0.1 * best.m) best = top;
    for (const b of B) if (b.m < best.m) { let o = B.filter(q => q.m > b.m).sort((p, q) => q.m / ((q.x - b.x) ** 2 + (q.y - b.y) ** 2) - p.m / ((p.x - b.x) ** 2 + (p.y - b.y) ** 2))[0]; const hill = Math.hypot(b.x - o.x, b.y - o.y) * Math.cbrt(b.m / (3 * o.m)); if (Math.hypot(b.x - x, b.y - y) < 0.5 * hill) best = b; }
    return best;
  }
  circular(h, x, y, m = 0, way = 1) {                // velocity for a circular orbit around h
    const dx = x - h.x, dy = y - h.y, r = Math.hypot(dx, dy) || 1e-12, M = h.m + m, a = h.a * h.m / M, hz = horizon(a), e = Math.min(0.95, RG * M * hz / r), v = Math.sqrt(G * M / r * (1 - e) ** (1 - isco(a * way) / hz));
    return [h.vx - way * v * dy / r, h.vy + way * v * dx / r];
  }
  still() {                                          // no net drift: the center of mass stays put
    let M = 0, u = 0, v = 0; for (const b of this.b) { M += b.m; u += b.m * b.vx; v += b.m * b.vy; } if (!M) return; u /= M; v /= M;
    for (const b of this.b) { b.vx -= u; b.vy -= v; } for (let i = 0; i < this.n; i++) { this.d[5 * i + 2] -= u; this.d[5 * i + 3] -= v; }
  }
  planetHeat(b) {                                    // temperature of a planet from starlight and its own heat
    let f = this.lamp; for (const s of this.b) if (s.L) f += s.L / ((s.x - b.x) ** 2 + (s.y - b.y) ** 2);
    const T4 = 278.3 ** 4 * f * (1 - bond(b)) + (b.p.H || 0) ** 4; return T4 ** 0.25 + (b.p.g || 0);
  }
  energy() { let e = 0; const B = this.b; for (let i = 0; i < B.length; i++) { e += 0.5 * B[i].m * (B[i].vx ** 2 + B[i].vy ** 2); for (let j = i + 1; j < B.length; j++) e -= G * B[i].m * B[j].m / (Math.hypot(B[i].x - B[j].x, B[i].y - B[j].y) - 2 * RG * (B[i].m + B[j].m)); } return e; }   // no-spin case
}
const Y6 = [0.784513610477560, 0.235573213359357, -1.17767998417887]; Y6.push(1 - 2 * (Y6[0] + Y6[1] + Y6[2]), Y6[2], Y6[1], Y6[0]);

// What surrounds a giant's burned core: everything it has, less the helium of the core
const envelope = b => { const f = wdOf(b.m) / b.m, H = Math.min(0.98, b.e[0] / (1 - f)), z = b.e.slice(2).reduce((a, v) => a + v, 0), k = Math.min(1, (1 - H) / (z || 1)); return b.e.map((v, i) => i === 0 ? H : i === 1 ? Math.max(0, 1 - H - z * k) : v * k); };
const yields = M => { if (M <= 13) return SN[0].slice(1).map(v => v * clamp((M - 8) / 5, 0, 1)); if (M >= 40) return SN[6].slice(1).map(v => v * M / 40); let i = 1; while (M > SN[i][0]) i++; const a = SN[i - 1], b = SN[i], u = (M - a[0]) / (b[0] - a[0]); return a.slice(1).map((v, k) => v + u * (b[k + 1] - v)); };   // outside 13 to 40 Suns: my own stretch

/* Two merging black holes, spins at right angles to the orbit.
   Final spin: Rezzolla et al. (2008), Barausse & Rezzolla (2009). Energy lost: Barausse, Morozova & Rezzolla (2012). */
function remnant(m1, m2, a1, a2, way) {
  const q = m2 / m1, n = q / (1 + q) ** 2; a1 *= way; a2 *= way;
  const s = (a1 + a2 * q * q) / (1 + q * q), a = s + s * n * (-0.1229 * s + 0.4537 * n - 2.8904) + n * (2 * Math.sqrt(3) - 3.5171 * n + 2.5763 * n * n);
  const t = (a1 + a2 * q * q) / (1 + q) ** 2, E = Math.sqrt(1 - 2 / (3 * isco(t)));
  return { a: way * clamp(a, -0.998, 0.998), e: Math.max(0, (1 - E) * n + 4 * n * n * (4 * 0.04827 + 16 * 0.01707 * t * (t + 1) + E - 1)) };
}

/* ---- Light ----  Star colors, from the laws of light rather than from a palette:
   Planck's law gives the light at each wavelength; the CIE 1931 eye curves (fits by Wyman, Sloan & Shirley 2013) turn it into what an eye sees. */
const lobe = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
const EYE = Array.from({ length: 81 }, (_, i) => { const x = 380 + 5 * i; return [x, 1.056 * lobe(x, 599.8, 0.0264, 0.0323) + 0.362 * lobe(x, 442, 0.0624, 0.0374) - 0.065 * lobe(x, 501.1, 0.049, 0.0382), 0.821 * lobe(x, 568.8, 0.0213, 0.0247) + 0.286 * lobe(x, 530.9, 0.0613, 0.0322), 1.217 * lobe(x, 437, 0.0845, 0.0278) + 0.681 * lobe(x, 459, 0.0385, 0.0725)]; });
const planck = (nm, T) => 3.741772e-16 / (nm * 1e-9) ** 5 / Math.expm1(1.438777e7 / (nm * T));  // watts per square meter per meter of wavelength
const eye = T => { let X = 0, Y = 0, Z = 0; for (const [nm, x, y, z] of EYE) { const p = planck(nm, T) * 5e-9; X += p * x; Y += p * y; Z += p * z; } return [X, Y, Z]; };
const efficacy = T => 683 * eye(T)[1] / (5.670374e-8 * T ** 4);                       // lumens per watt
const hues = new Map();
function blackbody(T) {                              // the color alone, at full brightness, for an sRGB screen
  T = clamp(T, 400, 1e8); const k = Math.round(Math.log(T) * 200); if (hues.has(k)) return hues.get(k);
  const [X, Y, Z] = eye(T), rgb = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z].map(v => Math.max(0, v)), top = Math.max(...rgb);
  const c = rgb.map(v => { v /= top; return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055); }); hues.set(k, c); return c;
}
const Y0 = eye(2300)[1], DRAPER = Math.log(eye(798)[1] / Y0);
const seen = T => clamp(1 - Math.log(eye(Math.max(T, 200))[1] / Y0) / DRAPER, 0, 1);   // 1 at 2,300 K and up, fading to nothing at 798 K, where hot things stop glowing visibly (Draper)
const shine = T => blackbody(T).map(v => v * seen(T));
const tintOf = b => b.kind === 'small' ? ({ dark: [150, 138, 126], metal: [205, 190, 172], io: [240, 214, 110], icy: [214, 230, 244], cracks: [224, 214, 196], haze: [236, 176, 88], tan: [214, 180, 146] })[b.p.lk] || [190, 184, 176] : ({ rock: [205, 150, 110], ocean: [120, 170, 235], ice: [140, 215, 230], gas: [230, 185, 135] })[b.kind] || blackbody(b.T);
const sig = (x, n = 3) => { if (!isFinite(x)) return '–'; if (!x) return '0'; const a = Math.abs(x); if (a >= 1e6 || a < 1e-3) { const [m, e] = x.toExponential(n - 1).split('e'), sup = String(+e).replace(/[-\d]/g, d => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(d)]); return `${+m} × 10${sup}`; } return (+x.toPrecision(n)).toLocaleString('en-US', { maximumFractionDigits: 6 }); };
if (typeof module !== 'undefined') module.exports = { World, G, C, RG, KM, KMS, YR, ME, MJ, RSUN, isco, horizon, photon, remnant, refresh, massOfT, tOfMass, bdAge, bdMaxMass, wdR, blackbody, sig, seen, efficacy, burnRate, EL, SOLAR, MSUN, natural };
