/* Laws and numbers for trees. No genes and no page in here. SI units unless a name says otherwise. z is up.
   LAW: a law of physics or its exact result.  MEASURED: a number someone measured, source beside it.
   FIT: a curve through measurements.  SIMPLE: left out or made simpler on purpose.  CHOSEN: my own choice.
   (m) after a source: the number is from memory of that paper, which could not be opened while building this. */
(function (root) {
  'use strict';
  const PI = Math.PI, R_GAS = 8.314462618, H = 6.62607015e-34, C = 299792458, KB = 1.380649e-23, NAV = 6.02214076e23;   // LAW: SI 2019
  const T_AIR = 293.15, YEAR_S = 365.25 * 86400;                     // SIMPLE: always 20 C, no winter, 12 hours of light

  /* ---- The world a tree stands in. Change any of these. ---- */
  const EARTH = {
    gravity: 9.80665,      // m/s2
    star: 5772,            // star temperature, K (IAU 2015 nominal Sun)
    bright: 1,             // starlight above the air, in Earth's (1361 W/m2, Kopp and Lean 2011)
    lat: 35,               // degrees from the equator: how low the star stands. The star's path is that of an equinox.
    co2: 420,              // parts per million
    pressure: 1,           // air pressure at the ground, in Earth's (101325 Pa)
    humidity: 0.65,        // relative
    wind: 18,              // the usual strongest gust of a year at 10 m, m/s (CHOSEN: a fairly sheltered place)
    rain: 1000             // mm a year
  };

  /* ---- Light ---- */
  const S0 = 1361, THROUGH = 0.55, DIFFUSE = 0.4;                    // SIMPLE: share of starlight that passes air and cloud over a year, and the share of that which comes from the whole sky
  /* Photons between 400 and 700 nm for each joule of starlight, in micromol, for a black body (LAW: Planck). The Sun gives 1.7 above the air. */
  function photonsPerJoule(T) {
    let q = 0; const n = 120, d = 300e-9 / n; for (let i = 0; i < n; i++) { const l = 400e-9 + (i + 0.5) * d; q += 2 * PI * C / l ** 4 / Math.expm1(H * C / (l * KB * T)) * d; }
    return q / (5.670374419e-8 * T ** 4) / NAV * 1e6;
  }
  const HOURS = [-60, -30, 0, 30, 60], DAY_H = 12;                   // five times of day, each standing for 2.4 hours (SIMPLE)
  /* Directions light comes from: the star at five times, then six parts of an evenly bright sky. y points to the pole. */
  function makeSky(world) {
    const lat = world.lat * PI / 180, stars = HOURS.map(h => { const a = h * PI / 180; return [Math.sin(a), -Math.cos(a) * Math.sin(lat), Math.cos(a) * Math.cos(lat)]; });
    const top = Math.sin(35 * PI / 180) ** 2, za = Math.asin(Math.sqrt((top + 1) / 2)), sky = [[0, 0, 1, top]];                // shares of the light an even sky puts on level ground
    for (let k = 0; k < 5; k++) { const a = 2 * PI * (k + 0.25) / 5; sky.push([Math.sin(za) * Math.cos(a), Math.sin(za) * Math.sin(a), Math.cos(za), (1 - top) / 5]); }
    const par = S0 * world.bright * THROUGH * photonsPerJoule(world.star);      // micromol/m2/s on a surface facing the star
    return { stars, sky, dirs: stars.map(d => d.concat(0)).concat(sky), beam: par * (1 - DIFFUSE), diffuse: stars.map(s => par * DIFFUSE * s[2]), par };
  }
  const G_LEAF = 0.5, ABSORB = 0.85;                                 // LAW: leaves facing every way catch half their area (Ross 1981).  MEASURED: green leaves absorb about 85% of 400 to 700 nm (Gates 1965 (m))

  /* ---- Light through leaves on a grid ----
     Each direction is swept down layer by layer. A layer of a cell with leaf area L (as seen from that direction) lets exp(-L / area) through (LAW: Beer and Lambert).
     What enters a cell is either absorbed or passed on, so energy adds up to round-off. wrap: the stand repeats for ever; otherwise fresh light comes in from the sides. */
  class LightGrid {
    constructor(nx, ny, nz, cell, x0, y0, sky, wrap) {
      Object.assign(this, { nx, ny, nz, cell, x0, y0, wrap, sky, K: sky.dirs.length }); const n = nx * ny * nz;
      this.seen = sky.dirs.map(() => new Float32Array(n)); this.fall = sky.dirs.map(() => new Float32Array(n)); this.even = new Float32Array(n);   // leaf area seen from each direction; light arriving, 0 to 1; area that faces every way
    }
    at(x, y, z) {
      let i = Math.floor((x - this.x0) / this.cell), j = Math.floor((y - this.y0) / this.cell), k = Math.floor(z / this.cell);
      if (this.wrap) { i = ((i % this.nx) + this.nx) % this.nx; j = ((j % this.ny) + this.ny) % this.ny; } else { i = i < 0 ? 0 : i >= this.nx ? this.nx - 1 : i; j = j < 0 ? 0 : j >= this.ny ? this.ny - 1 : j; }
      return ((k < 0 ? 0 : k >= this.nz ? this.nz - 1 : k) * this.ny + j) * this.nx + i;
    }
    add(c, area) { this.even[c] += area; }                           // leaves that face every way
    addFlat(c, area, nx, ny, nz) { for (let d = 0; d < this.K; d++) { const s = this.sky.dirs[d]; this.seen[d][c] += area * Math.abs(nx * s[0] + ny * s[1] + nz * s[2]) - area * G_LEAF; } this.even[c] += area; }
    /* books[d] = [in from the top, in from the sides, absorbed, out at the bottom, out at the sides], in cell faces of level light */
    run(absorb = ABSORB) {
      const { nx, ny, nz, cell, wrap } = this, A = cell * cell, m = nx * ny, at = [0, 1, 2, 3].map(() => new Int32Array(m)); this.books = []; this.subs = [];
      for (let d = 0; d < this.K; d++) {
        const s = this.sky.dirs[d], sub = Math.max(1, Math.ceil(Math.hypot(s[0], s[1]) / s[2])), sx = s[0] / s[2] / sub, sy = s[1] / s[2] / sub, seen = this.seen[d], fall = this.fall[d], even = this.even; this.subs.push(sub);
        let F = new Float64Array(m + 1).fill(1), N = new Float64Array(m + 1).fill(1), taken = 0, side = 0; const i0 = Math.floor(sx), j0 = Math.floor(sy), fx = sx - i0, fy = sy - j0, w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
        for (let e = 0; e < 4; e++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {       // light at a cell comes from the cells toward the star, one step up; place m is the open sky
          let a = i + i0 + (e & 1), c = j + j0 + (e >> 1); if (wrap) { a = (a + 2 * nx) % nx; c = (c + 2 * ny) % ny; } const off = a < 0 || c < 0 || a >= nx || c >= ny; at[e][j * nx + i] = off ? m : c * nx + a; if (off) side += w[e];
        }
        const [a0, a1, a2, a3] = at, [w0, w1, w2, w3] = w, tau = absorb / (A * s[2] * sub); let steps = 0;
        for (let k = nz - 1; k >= 0; k--) for (let u = 0, o = k * m; u < sub; u++) {
          if (u || k < nz - 1) { for (let q = 0; q < m; q++) N[q] = w0 * F[a0[q]] + w1 * F[a1[q]] + w2 * F[a2[q]] + w3 * F[a3[q]]; [F, N] = [N, F]; steps++; }
          for (let q = 0; q < m; q++) { const L = even[o + q] * G_LEAF + seen[o + q], f = F[q]; fall[o + q] = (u ? fall[o + q] : 0) + f / sub; if (L > 0) { const t = Math.exp(-L * tau); taken += f * (1 - t); F[q] = f * t; } }
        }
        let out = 0; for (let q = 0; q < m; q++) out += F[q]; const b = [m, side * steps, taken, out, 0]; b[4] = b[0] + b[1] - taken - out; this.books.push(b);
      }
      return this;
    }
    /* Share of leaves in cell c that the light from direction d hits directly. */
    lit(c, d) { const s = this.sky.dirs[d], t = (this.even[c] * G_LEAF + this.seen[d][c]) * ABSORB / (this.cell * this.cell * s[2] * this.subs[d]); return this.fall[d][c] * (t > 1e-6 ? -Math.expm1(-t) / t : 1); }
  }

  /* ---- Leaf: carbon in, water out ---- */
  /* FIT with a mechanism: Farquhar, von Caemmerer and Berry 1980. Constants at 25 C from Bernacchi et al. 2001 (Kc 404.9 and 42.75 umol/mol, Ko 278.4 mmol/mol; checked against the values in Pa of the rpmodel package).
     CHOSEN within measured range: Vcmax 50, Jmax 1.67 times that (Medlyn et al. 2002 (m)). SIMPLE: one kind of leaf, taken at 25 C. */
  const LEAF = { Vc: 50, J: 83.5, Kc: 41.03, Ko: 28210, gamma: 4.332, dark: 0.015 * 50, g1: 4 };   // Pa. dark: 1.5% of Vcmax (Collatz et al. 1991 (m)). g1 in kPa^0.5: about 4 for broadleaf trees (Lin et al. 2015 (m))
  function vaporDeficit(world) { const t = T_AIR - 273.15; return 0.61094 * Math.exp(17.625 * t / (t + 243.04)) * (1 - world.humidity); }   // kPa. FIT: Alduchov and Eskridge 1996
  function makeLeaf(world) {
    const p = 101325 * world.pressure, Ca = world.co2 * 1e-6 * p, O = 0.21 * p, D = Math.max(0.05, vaporDeficit(world)), chi = LEAF.g1 / (LEAF.g1 + Math.sqrt(D)), Ci = Ca * chi, Km = LEAF.Kc * (1 + O / LEAF.Ko), gs = LEAF.gamma * world.pressure;   // photorespiration follows the oxygen pressure
    const top = Math.max(0, LEAF.Vc * (Ci - gs) / (Ci + Km)), e = Math.max(0, (Ci - gs) / (4 * Ci + 8 * gs)), N = 600, step = 5, table = new Float32Array(N + 2);
    for (let i = 0; i <= N + 1; i++) { const a = i * step * 0.425, th = 0.7, J = (a + LEAF.J - Math.sqrt((a + LEAF.J) ** 2 - 4 * th * a * LEAF.J)) / (2 * th); table[i] = Math.min(top, J * e); }       // input: micromol of absorbed light
    /* Water that leaves for each carbon that enters. LAW: both diffuse through the same pores, water 1.6 times faster. mol per mol. */
    const waterPerCarbon = 1.6 * (D * 1000 / p) / (world.co2 * 1e-6 * (1 - chi));
    return { chi, waterPerCarbon, dark: LEAF.dark, best: table[N], gain(I) { const x = I / step; if (x >= N) return table[N]; const i = x | 0; return table[i] + (table[i + 1] - table[i]) * (x - i); } };
  }
  const CARBON = { kgPerMol: 0.0120107 / 0.48 * 0.75 };              // MEASURED: dry plant matter is about 48% carbon (Thomas and Martin 2012 (m)), and a quarter of the carbon is burned to build it (Penning de Vries 1975)
  const SAP_BURN = 6.55e-6 * 1.7 * YEAR_S * CARBON.kgPerMol;        // MEASURED: living wood burns 4.8 to 8.3 umol CO2 per m3 a second at 10 C and 1.7 times more for each 10 C (four conifers, Ryan et al. 1995); the middle, at 20 C. As kg of plant that this sugar would have built, in a year per m3
  /* Leaf mass per area. FIT: leaves that live longer are heavier (Wright et al. 2004 (m), slope 1.7), and large leaves need more skeleton (mass goes as area^1.1, Milla and Reich 2007 (m)). */
  const leafMass = (years, size) => 0.095 * Math.pow(years, 1 / 1.7) * Math.pow(size / 0.004, 0.1);   // kg/m2

  /* ---- Wood ---- rho: dry mass over fresh volume, kg/m3 */
  const stiffness = rho => 13.9e9 * Math.pow(rho / 1000, 0.72);      // Pa. FIT: green hardwoods, Wood Handbook (USDA FPL-GTR-190, 2010), table 5-11
  const strength = rho => 118.7e6 * Math.pow(rho / 1000, 1.16);      // Pa. The same table: bending strength
  const freshWood = rho => rho + 650 * (1 - rho / 1500);             // SIMPLE: cell walls weigh 1500 kg/m3 dry, and 65% of the rest is water
  const sapFlow = rho => 2.2 * Math.pow(500 / rho, 1.5);             // kg/m/s/MPa for a twig 1 m from its tip. Typical size from Gleason et al. 2016 (m); the slope with density is CHOSEN, because the measured link is weak
  const sapFail = rho => -2.6 * Math.pow(rho / 500, 1.3);            // MPa where half the flow is lost. Typical size from Choat et al. 2012 (m), the link with density follows Hacke et al. 2001 (m)
  const widen = far => Math.pow(Math.max(far, 0.1), 0.4);            // FIT: pipes widen from the tip down as length^0.2 (Olson et al. 2014 (m)), and flow through an area goes as width^2 (LAW: Hagen and Poiseuille)
  const STRAIN = 1.5e-3;                                             // MEASURED order: reaction wood shrinks 0.1 to 0.3% more than the other side (Alméras and Fournier 2009 (m))
  /* LAW (thin ring on a round beam): curvature added by a new ring dr thick whose pull differs by "strain" between one side and the other, so by strain / 2 from the middle: M = E (strain / 2) pi r^2 dr, and M / (E I). */
  const ringBend = (strain, dr, r) => 2 * strain * dr / (r * r);
  const tallest = (E, r, rho, g) => Math.cbrt(7.8373 * E * r * r / (4 * rho * g));   // LAW: Greenhill 1881, round column, held at the foot

  /* ---- Soil ---- FIT: Clapp and Hornberger 1978, loam (m) */
  const SOIL = { full: 0.451, b: 5.39, air: -0.00469, field: 0.24, depth: 1.5 };                       // MPa. SIMPLE: one layer 1.5 m deep; above "field" water drains away
  const soilPull = theta => SOIL.air * Math.pow(Math.max(theta, 0.03) / SOIL.full, -SOIL.b);
  const open = (psi, half) => psi >= 0 ? 1 : 1 / (1 + Math.pow(psi / half, 3));                    // SIMPLE: how far pores stay open at this pull

  /* ---- Wind ---- */
  const airDensity = world => 101325 * world.pressure * 0.0289644 / (R_GAS * T_AIR);                   // LAW: ideal gas
  const windAt = (z, gust) => gust * Math.pow(Math.max(z, 0.3) / 10, 0.2);                             // FIT: power law with height
  const DRAG_LEAF = 0.25, DRAG_WOOD = 1.0, BEND_FROM = 9, BEND_POWER = -0.8;                           // MEASURED range: leaf area in crowns 0.15 to 0.3 (m); round rod about 1. FIT: above about 9 m/s (CHOSEN) drag grows as U^1.2; whole small conifers gave 0.9 to 1.3 (review by de Langre 2019, arXiv 1905.08055); one large lone oak gave 1.8, so for large trees this may be too little drag
  const fold = U => U > BEND_FROM ? Math.pow(U / BEND_FROM, BEND_POWER) : 1;
  const gumbel = (u, usual) => usual * (1 - 0.14 * Math.log(-Math.log(Math.min(0.999999, Math.max(1e-9, u)))));   // the strongest gust of a year varies like this (Gumbel 1958); 0.14 is CHOSEN within the usual range

  const api = { EARTH, T_AIR, YEAR_S, DAY_H, HOURS, photonsPerJoule, makeSky, LightGrid, G_LEAF, ABSORB, LEAF, makeLeaf, vaporDeficit, CARBON, SAP_BURN, leafMass, stiffness, strength, freshWood, sapFlow, sapFail, widen, STRAIN, ringBend, tallest, SOIL, soilPull, open, airDensity, windAt, DRAG_LEAF, DRAG_WOOD, fold, gumbel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TreePhysics = api;
})(typeof self !== 'undefined' ? self : globalThis);
