/* Light engine V1: sunlight, air, water and glass, worked out wavelength by wavelength.
   No page code in here, so other simulations can load this one file:
     browser: <script src="light-engine.js"></script>   then use LightEngine
     worker:  importScripts("light-engine.js")
     Node:    const LightEngine = require("./light-engine.js")
   SI units inside (meters, radians, watts), wavelengths in nanometers. Everything spectral is an array of
   N = 16 values at LightEngine.NODES. Data sources are named beside the numbers. README.md has a short guide. */
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(); else root.LightEngine = make(); })(typeof self !== "undefined" ? self : this, function () {
"use strict";
const PI = Math.PI, RAD = PI / 180;

/* ---------- 1. Measured data ---------- */
// The Sun above the air, ASTM G173 reference spectrum in W/m²/nm, averaged over 10 nm bins from 360-370 on (as tabulated by Bruneton 2016).
const SUN = [1.11776,1.14259,1.01249,1.14716,1.72765,1.73054,1.6887,1.61253,1.91198,2.03474,2.02042,2.02212,1.93377,1.95809,1.91686,1.8298,1.8685,1.8931,1.85149,1.8504,1.8341,1.8345,1.8147,1.78158,1.7533,1.6965,1.68194,1.64654,1.6048,1.52143,1.55622,1.5113,1.474,1.4482,1.41018,1.36775,1.34188,1.31429,1.28303];
// Ozone absorption cross-section at 233 K in 1e-25 m², University of Bremen, same bins.
const OZONE = [.0118,.002182,.002818,.006636,.01527,.02763,.0552,.08451,.1582,.2316,.3669,.4924,.7752,.9016,1.48,1.602,2.139,2.755,3.091,3.5,4.266,4.672,4.398,4.701,5.019,4.305,3.74,3.215,2.662,2.238,1.852,1.473,1.209,.9423,.7455,.6566,.5105,.415,.4228];
// CIE 1931 2-degree color matching functions, 380 to 730 nm every 5 nm.
const CX = [.00137,.00224,.00424,.00765,.01431,.02319,.04351,.07763,.13438,.21477,.2839,.3285,.34828,.34806,.3362,.3187,.2908,.2511,.19536,.1421,.09564,.05795,.03201,.0147,.0049,.0024,.0093,.0291,.06327,.1096,.1655,.22575,.2904,.3597,.43345,.51205,.5945,.6784,.7621,.8425,.9163,.9786,1.0263,1.0567,1.0622,1.0456,1.0026,.9384,.85445,.7514,.6424,.5419,.4479,.3608,.2835,.2187,.1649,.1212,.0874,.0636,.04677,.0329,.0227,.01584,.01136,.00811,.00579,.00411,.0029,.00205,.00144];
const CY = [.00004,.00006,.00012,.00022,.0004,.00064,.00121,.00218,.004,.0073,.0116,.01684,.023,.0298,.038,.048,.06,.0739,.09098,.1126,.13902,.1693,.20802,.2586,.323,.4073,.503,.6082,.71,.7932,.862,.91485,.954,.9803,.99495,1,.995,.9786,.952,.9154,.87,.8163,.757,.6949,.631,.5668,.503,.4412,.381,.321,.265,.217,.175,.1382,.107,.0816,.061,.04458,.032,.0232,.017,.01192,.00821,.00572,.0041,.00293,.00209,.00148,.00105,.00074,.00052];
const CZ = [.00645,.01055,.02005,.03621,.06785,.1102,.2074,.3713,.6456,1.03905,1.3856,1.62296,1.74706,1.7826,1.77211,1.7441,1.6692,1.5281,1.28764,1.0419,.81295,.6162,.46518,.3533,.272,.2123,.1582,.1117,.07825,.05725,.04216,.02984,.0203,.0134,.00875,.00575,.0039,.00275,.0021,.0018,.00165,.0014,.0011,.001,.0008,.0006,.00034,.00024,.00019,.0001,.00005,.00003,.00002,.00001,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
// Refractive index: Sellmeier fits to measurements. Water at 20 C, Daimon and Masumura 2007; glasses, SCHOTT catalog.
const SELLMEIER = {
  water: [.5684027565,.005101829712,.1726177391,.01821153936,.02086189578,.02620722293,.1130748688,10.69792721],
  crown: [1.03961212,.00600069867,.231792344,.0200179144,1.01046945,103.560653],            // N-BK7
  flint: [1.62153902,.0122241457,.256287842,.0595736775,1.64447552,147.468793]              // N-SF10
};
// Hematite, the red iron oxide in Mars dust: n and k from 380 nm every 10 nm (tabulated by Schneegans et al. 2024).
const HEM_N = [2.305,2.387,2.475,2.56,2.638,2.708,2.766,2.809,2.837,2.858,2.876,2.89,2.893,2.887,2.881,2.885,2.901,2.927,2.951,2.963,2.956,2.931,2.898,2.862,2.83,2.8,2.775,2.753,2.736,2.719,2.703,2.688,2.675,2.662,2.652,2.641];
const HEM_K = [1.075,1.097,1.096,1.075,1.04,.993,.936,.873,.813,.758,.707,.654,.602,.56,.532,.512,.492,.46,.413,.351,.286,.229,.186,.156,.134,.119,.11,.103,.096,.089,.083,.078,.075,.072,.068,.066];

const table = (t, start, step, x) => { const u = Math.min(Math.max((x - start) / step, 0), t.length - 1), i = Math.min(Math.floor(u), t.length - 2); return t[i] + (t[i + 1] - t[i]) * (u - i); };
const sunSpectrum = nm => table(SUN, 365, 10, nm);
const cmf = nm => [table(CX, 380, 5, nm), table(CY, 380, 5, nm), table(CZ, 380, 5, nm)];
function index(material, nm) { const c = SELLMEIER[material], l2 = nm * nm * 1e-6; let n2 = 1; for (let i = 0; i < c.length; i += 2) n2 += c[i] * l2 / (l2 - c[i + 1]); return Math.sqrt(n2); }

/* ---------- 2. Wavelengths to color ---------- */
const N = 16, STEP = 23, NODES = Array.from({ length: N }, (_, i) => 380 + STEP * i);
// WEIGHTS[c][i]: what a spectrum ratio of 1 at node i adds to X, Y or Z in sunlight. Between nodes the ratio is taken as a straight line,
// while the Sun's spectrum and the matching functions are integrated every nanometer.
const WEIGHTS = [new Float64Array(N), new Float64Array(N), new Float64Array(N)];
for (let nm = 380; nm <= 730; nm++) {
  const u = Math.min((nm - 380) / STEP, N - 1), i = Math.min(Math.floor(u), N - 2), f = u - i, s = sunSpectrum(nm), c = cmf(nm);
  for (let k = 0; k < 3; k++) { WEIGHTS[k][i] += s * c[k] * (1 - f); WEIGHTS[k][i + 1] += s * c[k] * f; }
}
/* Any ratio to sunlight, sampled at NODES, to XYZ. Y times 683 is photometric: cd/m² from radiance, lux from irradiance. */
function toXYZ(ratio) { const o = [0, 0, 0]; for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) o[k] += WEIGHTS[k][i] * ratio[i]; return o; }
const LUMENS = 683;
const toLinearRGB = ([X, Y, Z]) => [3.2404542 * X - 1.5371385 * Y - .4985314 * Z, -.969266 * X + 1.8760108 * Y + .041556 * Z, .0556434 * X - .2040259 * Y + 1.0572252 * Z];
const gamma = v => v <= .0031308 ? 12.92 * Math.max(v, 0) : 1.055 * Math.pow(Math.min(v, 1), 1 / 2.4) - .055;
/* Colors a screen cannot show are mixed with gray of the same brightness until they fit. */
function fitGamut(rgb, Y) { const m = Math.min(...rgb); if (m >= 0) return rgb; const f = Y / (Y - m); return rgb.map(v => Y + (v - Y) * f); }

/* ---------- 3. Scattering by small particles ---------- */
// Air: Rayleigh cross-section per molecule from the refractive index of air (Peck and Reeder 1972) and the King factor (Bates 1984).
function airCrossSection(nm) {
  const s = 1e6 / (nm * nm), n = 1 + 1e-8 * (8060.51 + 2480990 / (132.274 - s) + 17455.7 / (39.32957 - s)), Ns = 2.546899e25, l = nm * 1e-9;
  const king = (78.084 * (1.034 + 3.17e-4 * s) + 20.946 * (1.096 + 1.385e-3 * s + 1.448e-4 * s * s) + .934 + .036 * 1.15) / 100;
  return 24 * PI ** 3 * ((n * n - 1) / (n * n + 2)) ** 2 / (l ** 4 * Ns * Ns) * king;
}
// Carbon dioxide at Mars surface density: index and depolarization as in Schneegans et al. 2024.
function co2CrossSection(nm) { const n = 1 + 3.37e-6, Ns = 2.05e23, d = .09, l = nm * 1e-9; return 24 * PI ** 3 * ((n * n - 1) / (n * n + 2)) ** 2 / (l ** 4 * Ns * Ns) * (6 + 3 * d) / (6 - 7 * d); }
const RAYLEIGH_GAMMA = .0279 / (2 - .0279);
/* Phase functions here average to 1 over all directions. */
const rayleighPhase = c => .75 / (1 + 2 * RAYLEIGH_GAMMA) * (1 + 3 * RAYLEIGH_GAMMA + (1 - RAYLEIGH_GAMMA) * c * c);
const hazePhase = (c, g) => 1.5 * (1 - g * g) / (2 + g * g) * (1 + c * c) / Math.pow(1 + g * g - 2 * g * c, 1.5); // Cornette-Shanks 1992, a fit

/* Mie's exact solution for a sphere (Bohren and Huffman 1983). x = 2 pi r / wavelength, m = [n, k], mus = cosines.
   Returns efficiencies and |S1|²+|S2|² over 2 for each cosine. */
function mie(x, m, mus) {
  const [mr, mk] = m, yr = mr * x, yi = mk * x, nmax = Math.ceil(x + 4 * Math.cbrt(x) + 2), nd = Math.ceil(Math.max(nmax, Math.hypot(yr, yi)) + 16);
  const Dr = new Float64Array(nd + 1), Di = new Float64Array(nd + 1), y2 = yr * yr + yi * yi, ivr = yr / y2, ivi = -yi / y2;
  for (let n = nd; n > 0; n--) { const ar = n * ivr, ai = n * ivi, br = Dr[n] + ar, bi = Di[n] + ai, q = br * br + bi * bi; Dr[n - 1] = ar - br / q; Di[n - 1] = ai + bi / q; }
  const M = mus.length, s1r = new Float64Array(M), s1i = new Float64Array(M), s2r = new Float64Array(M), s2i = new Float64Array(M), p0 = new Float64Array(M), p1 = new Float64Array(M).fill(1);
  let psi0 = Math.cos(x), psi1 = Math.sin(x), chi0 = -Math.sin(x), chi1 = Math.cos(x), ext = 0, sca = 0; const m2 = mr * mr + mk * mk;
  for (let n = 1; n <= nmax; n++) {
    const psi = (2 * n - 1) * psi1 / x - psi0, chi = (2 * n - 1) * chi1 / x - chi0;               // xi = psi - i chi
    const coef = (ar, ai) => { const ur = ar + n / x, tr = ur * psi - psi1, ti = ai * psi, br = ur * psi - psi1 + ai * chi, bi = ai * psi - (ur * chi - chi1), q = br * br + bi * bi; return [(tr * br + ti * bi) / q, (ti * br - tr * bi) / q]; };
    const a = coef((Dr[n] * mr + Di[n] * mk) / m2, (Di[n] * mr - Dr[n] * mk) / m2), b = coef(Dr[n] * mr - Di[n] * mk, Dr[n] * mk + Di[n] * mr);
    ext += (2 * n + 1) * (a[0] + b[0]); sca += (2 * n + 1) * (a[0] ** 2 + a[1] ** 2 + b[0] ** 2 + b[1] ** 2);
    const f = (2 * n + 1) / (n * (n + 1));
    for (let j = 0; j < M; j++) {
      const pi = p1[j], tau = n * mus[j] * pi - (n + 1) * p0[j];
      s1r[j] += f * (a[0] * pi + b[0] * tau); s1i[j] += f * (a[1] * pi + b[1] * tau); s2r[j] += f * (a[0] * tau + b[0] * pi); s2i[j] += f * (a[1] * tau + b[1] * pi);
      p1[j] = ((2 * n + 1) * mus[j] * pi - (n + 1) * p0[j]) / n; p0[j] = pi;
    }
    psi0 = psi1; psi1 = psi; chi0 = chi1; chi1 = chi;
  }
  const S = new Float64Array(M); for (let j = 0; j < M; j++) S[j] = (s1r[j] ** 2 + s1i[j] ** 2 + s2r[j] ** 2 + s2i[j] ** 2) / 2;
  return { qext: 2 / (x * x) * ext, qsca: 2 / (x * x) * sca, S };
}
const PHASE_SIZE = 256, phaseAngle = j => PI * (j / (PHASE_SIZE - 1)) ** 2;                         // finer toward the forward peak
/* Mars dust: spheres of index 1.5 with 3% hematite mixed in (Maxwell Garnett), two log-normal sizes (Schneegans et al. 2024, realistic set). */
function dustIndex(nm) {
  const a = table(HEM_N, 380, 10, nm), b = table(HEM_K, 380, 10, nm), f = .03, e = 2.25, ir = a * a - b * b, ii = 2 * a * b;
  const nr = ir + 2 * e + 2 * f * (ir - e), ni = ii + 2 * f * ii, dr = ir + 2 * e - f * (ir - e), di = ii - f * ii, q = dr * dr + di * di, er = e * (nr * dr + ni * di) / q, ei = e * (ni * dr - nr * di) / q, s = Math.hypot(er, ei);
  return [Math.sqrt((s + er) / 2), Math.sqrt((s - er) / 2)];
}
let dustMemo;
function marsDust(sizes = 140) {
  if (dustMemo && sizes === 140) return dustMemo;
  const mus = Array.from({ length: PHASE_SIZE }, (_, j) => Math.cos(phaseAngle(j))), ext = new Float64Array(N), sca = new Float64Array(N), g = new Float64Array(N), phase = new Float32Array(PHASE_SIZE * N);
  const modes = [[.04e-6, .1, 1000], [1.4e-6, .35, 1]], lo = Math.log(4e-9), hi = Math.log(12e-6), d = (hi - lo) / sizes;
  for (let i = 0; i < N; i++) {
    const m = dustIndex(NODES[i]), k = 2 * PI / (NODES[i] * 1e-9), P = new Float64Array(PHASE_SIZE);
    for (let s = 0; s < sizes; s++) {
      const r = Math.exp(lo + (s + .5) * d); let w = 0;
      for (const [re, ve, n] of modes) { const v = Math.log(1 + ve), rg = re / (1 + ve) ** 2.5; w += n * Math.exp(-(Math.log(r / rg) ** 2) / (2 * v)) / Math.sqrt(2 * PI * v) * d; }
      if (w * r * r < 1e-17) continue;
      const q = mie(k * r, m, mus), area = PI * r * r;
      ext[i] += w * area * q.qext; sca[i] += w * area * q.qsca; for (let j = 0; j < PHASE_SIZE; j++) P[j] += w * q.S[j] * 4 * PI / (k * k);
    }
    let a = 0, b = 0;
    for (let j = 0; j < PHASE_SIZE - 1; j++) { const dm = mus[j] - mus[j + 1]; a += (P[j] + P[j + 1]) / 4 * dm; b += (P[j] * mus[j] + P[j + 1] * mus[j + 1]) / 4 * dm; }
    g[i] = b / a; for (let j = 0; j < PHASE_SIZE; j++) phase[j * N + i] = P[j] / a;
  }
  const at550 = sampleAt(ext, 550);
  return dustMemo = { ext: ext.map(v => v / at550), sca: sca.map(v => v / at550), g, phase };
}
function sampleAt(spec, nm) { return table(spec, 380, STEP, nm); }

/* ---------- 4. Planets ---------- */
const BOLTZMANN = 1.380649e-23, MOLE = 6.02214076e23;
// Pressure from weight of the air above (hydrostatic balance) and the ideal gas law. The temperatures are the U.S. Standard Atmosphere 1976.
const PLANETS = {
  earth: { name: "Earth", R: 6371e3, top: 100e3, g: 9.80665, mass: .0289644, p: 101325, temp: [[0, 288.15], [11e3, 216.65], [20e3, 216.65], [32e3, 228.65], [47e3, 270.65], [51e3, 270.65], [71e3, 214.65], [86e3, 186.9], [1e6, 186.9]],
    sunlight: 1, sunRadius: .2666 * RAD, albedo: .1, hazeHeight: 1200, ozone: 300 },
  mars: { name: "Mars", R: 3389.5e3, top: 120e3, g: 3.71, mass: .04334, p: 636, temp: [[0, 210], [1e6, 210]],   // NASA Mars Fact Sheet
    sunlight: 1 / 1.524 ** 2, sunRadius: .2666 / 1.524 * RAD, albedo: .25, hazeHeight: 0, ozone: 0 }        // hazeHeight 0: dust mixed evenly with the gas
};
const DH = 100, S = 3;   // height step of the profiles; species: gas, haze or dust, ozone
const profileMemo = {};
function profile(name) {
  if (profileMemo[name]) return profileMemo[name];
  const P = PLANETS[name], n = Math.round(P.top / DH) + 1, d = new Float64Array(n * S), T = z => { const t = P.temp; let i = 0; while (i < t.length - 2 && z > t[i + 1][0]) i++; return t[i][1] + (t[i + 1][1] - t[i][1]) * (z - t[i][0]) / (t[i + 1][0] - t[i][0]); };
  const n0 = P.p / (BOLTZMANN * P.temp[0][1]); let lnp = 0;
  for (let i = 0; i < n; i++) {
    const z = i * DH; if (i) lnp -= P.mass / MOLE * P.g / BOLTZMANN * DH / T(z - DH / 2) * (P.R / (P.R + z)) ** 2;
    d[i * S] = Math.exp(lnp) * P.temp[0][1] / T(z);
    d[i * S + 1] = P.hazeHeight ? Math.exp(-z / P.hazeHeight) : d[i * S];
    d[i * S + 2] = Math.max(0, 1 - Math.abs(z - 25e3) / 15e3);                                          // ozone layer, the tent shape of Bruneton 2016
  }
  const col = [0, 0, 0]; for (let i = 0; i < n - 1; i++) for (let s = 0; s < S; s++) col[s] += (d[i * S + s] + d[i * S + S + s]) / 2 * DH;
  const o = { P, d, n, n0, col }; o.depth = depthTable(o); return profileMemo[name] = o;
}
function density(pr, h, out) { const u = Math.min(Math.max(h / DH, 0), pr.n - 1.000001), i = u | 0, f = u - i, k = i * S, d = pr.d; for (let s = 0; s < S; s++) out[s] = d[k + s] + (d[k + S + s] - d[k + s]) * f; }
/* Air, haze and ozone met on the way from radius r out of the atmosphere, in direction mu (cosine from straight up). */
const tmp = [0, 0, 0];
function columnFrom(pr, r0, mu0, len, sign, out) {   // integrates from a point where the ray is level or climbing; steps grow with distance
  const n = 160; let prev = 0;
  for (let i = 0; i < n; i++) { const e = len * ((i + 1) / n) ** 2, t = (prev + e) / 2, r = Math.sqrt(r0 * r0 + t * t + 2 * r0 * mu0 * t); density(pr, r - pr.P.R, tmp); for (let s = 0; s < S; s++) out[s] += sign * tmp[s] * (e - prev); prev = e; }
}
function column(pr, r, mu, out) {
  const R = pr.P.R, top = R + pr.P.top; out[0] = out[1] = out[2] = 0;
  if (mu >= 0) { columnFrom(pr, r, mu, -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + top * top)), 1, out); return; }
  const low = r * Math.sqrt(1 - mu * mu); columnFrom(pr, low, 0, -r * mu, 1, out); columnFrom(pr, low, 0, Math.sqrt(Math.max(0, top * top - low * low)), 1, out);
}
// The same, looked up: the mapping of Bruneton and Neyret 2008, which is fine near the horizon.
const TR = 64, TM = 256;
function depthTable(pr) {
  const { R, top: H0 } = pr.P, top = R + H0, H = Math.sqrt(top * top - R * R), t = new Float64Array(TR * TM * S), o = [0, 0, 0];
  for (let i = 0; i < TR; i++) for (let j = 0; j < TM; j++) {
    const rho = H * i / (TR - 1), r = Math.sqrt(rho * rho + R * R), dmin = top - r, dmax = rho + H, d = dmin + (dmax - dmin) * j / (TM - 1);
    const mu = d === 0 ? 1 : Math.min(1, Math.max(-1, (H * H - rho * rho - d * d) / (2 * r * d))); column(pr, r, mu, o); for (let s = 0; s < S; s++) t[(i * TM + j) * S + s] = o[s];
  }
  return t;
}
function lookColumn(pr, r, mu, out) {
  const { R, top: H0 } = pr.P, top = R + H0, H2 = top * top - R * R, H = Math.sqrt(H2), rho = Math.sqrt(Math.max(0, r * r - R * R)), d = Math.max(0, -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + top * top)));
  const dmin = top - r, dmax = rho + H, x = Math.min(Math.max((d - dmin) / (dmax - dmin), 0), 1) * (TM - 1), y = Math.min(rho / H, 1) * (TR - 1), j = Math.min(x | 0, TM - 2), i = Math.min(y | 0, TR - 2), fx = x - j, fy = y - i, t = pr.depth, a = (i * TM + j) * S, b = a + TM * S;
  for (let s = 0; s < S; s++) out[s] = (t[a + s] * (1 - fx) + t[a + S + s] * fx) * (1 - fy) + (t[b + s] * (1 - fx) + t[b + S + s] * fx) * fy;
}
/* Share of the Sun's disc that is above the horizon seen from radius r. The Sun has a size, so shadows have a soft edge. */
function sunShare(pr, r, mu) {
  const R = pr.P.R, dip = Math.acos(Math.min(1, R / r)), up = PI / 2 - Math.acos(Math.min(1, Math.max(-1, mu))) + dip, x = up / pr.P.sunRadius;
  return x >= 1 ? 1 : x <= -1 ? 0 : .5 + (x * Math.sqrt(1 - x * x) + Math.asin(x)) / PI;
}

/* ---------- 5. Atmosphere: single scattering plus an estimate of the rest ---------- */
/* air: amount of gas (1 = real). haze: optical depth of haze or dust straight up at 550 nm. ozone: Dobson units. multiple: false for single scattering only. */
function makeAtmosphere({ planet = "earth", air = 1, haze = planet === "mars" ? .5 : .1, ozone, multiple = true } = {}) {
  const pr = profile(planet), P = pr.P, A = { planet, pr, P, air, haze, multiple, gas: new Float64Array(N), haS: new Float64Array(N), haE: new Float64Array(N), haX: new Float64Array(N), oz: new Float64Array(N), g: new Float64Array(N) };
  const du = ozone === undefined ? P.ozone : ozone;
  for (let i = 0; i < N; i++) {
    const nm = NODES[i];
    A.gas[i] = (planet === "mars" ? co2CrossSection(nm) : airCrossSection(nm)) * pr.n0 * air;
    if (planet === "mars") { const m = marsDust(); A.haE[i] = haze / pr.col[1] * m.ext[i]; A.haS[i] = haze / pr.col[1] * m.sca[i]; A.g[i] = m.g[i]; }
    else { A.haE[i] = haze / pr.col[1] * Math.pow(nm / 550, -1.3); A.haS[i] = .9 * A.haE[i]; A.g[i] = .8; }   // Angstrom's exponent 1.3; albedo .9 and g .8 from Bruneton 2016: a fit
    const F = multiple ? A.g[i] ** 2 : 0; A.haX[i] = A.haE[i] - F * A.haS[i];       // haze that really removes light from a beam, see below
    A.oz[i] = du ? du * 2.687e20 / pr.col[2] * table(OZONE, 365, 10, nm) * 1e-25 : 0;
  }
  if (planet === "mars") A.phase = marsDust().phase;
  else { A.phase = new Float32Array(PHASE_SIZE * N); for (let j = 0; j < PHASE_SIZE; j++) A.phase.fill(hazePhase(Math.cos(phaseAngle(j)), .8), j * N, j * N + N); }
  A.spread = multiple ? spreadPhase(A) : null; A.ms = multiple ? multipleTable(A) : null;
  return A;
}
const tauOf = (A, c, i) => A.gas[i] * c[0] + A.haE[i] * c[1] + A.oz[i] * c[2], tauScaled = (A, c, i) => A.gas[i] * c[0] + A.haX[i] * c[1] + A.oz[i] * c[2];
/* Light that haze throws forward again and again spreads out, and it must not be counted twice. In Legendre terms (the small-angle
   approximation, after Goudsmit and Saunderson 1940) the part y of each term chi that delta scaling leaves in the beam, y = min(chi, g²),
   gives the sky exp(-t) (exp(t y) - 1) after a scattering depth t. Delta scaling has already faded the beam by exp(-t (1 - g²)), and path()
   multiplies by t, so y becomes (exp(-t (g² - y)) - exp(-t g²)) / t. Rows: t from 0 to SPREAD_MAX, finer near 0. Row 0 is the plain pattern. */
const SPREAD = 24, SPREAD_MAX = 24;
let spreadMemo = {};
function spreadPhase(A) {
  if (spreadMemo[A.planet]) return spreadMemo[A.planet];
  const LM = 160, J = PHASE_SIZE, F = 1500, out = new Float32Array(SPREAD * J * N), same = A.planet === "earth", leg = (x, f) => { let a = 1, b = x; f(0, 1); f(1, x); for (let l = 1; l < LM - 1; l++) { const c = ((2 * l + 1) * x * b - l * a) / (l + 1); a = b; b = c; f(l + 1, c); } };
  const chi = Array.from({ length: N }, () => new Float64Array(LM)), p = new Float64Array(N), norm = new Float64Array(N);
  for (let k = 0; k < F; k++) { const a0 = PI * (k / F) ** 2, a1 = PI * ((k + 1) / F) ** 2, x = Math.cos((a0 + a1) / 2), w = (Math.cos(a0) - Math.cos(a1)) / 2; phaseAt(A, x, p); for (let i = 0; i < N; i++) norm[i] += p[i] * w; leg(x, (l, P) => { for (let i = 0; i < (same ? 1 : N); i++) chi[i][l] += p[i] * w * P; }); }
  const PL = Array.from({ length: J }, (_, j) => { const r = new Float64Array(LM); leg(Math.cos(phaseAngle(j)), (l, P) => r[l] = P); return r; });
  for (let i = 0; i < N; i++) for (let s = 0; s < SPREAD; s++) {
    if (same && i) { for (let j = 0; j < J; j++) out[(s * J + j) * N + i] = out[(s * J + j) * N]; continue; }
    const t = SPREAD_MAX * (s / (SPREAD - 1)) ** 2, f = A.g[i] ** 2, c = chi[i].map((v, l) => { const x = v / norm[i], y = Math.min(x, f); return t < 1e-6 ? 0 : (2 * l + 1) * ((Math.exp(-t * (f - y)) - Math.exp(-t * f)) / t - y); });
    for (let j = 0; j < J; j++) { let v = A.phase[j * N + i]; for (let l = 0; l < LM; l++) v += c[l] * PL[j][l]; out[(s * J + j) * N + i] = Math.max(0, v); }
  }
  return spreadMemo[A.planet] = out;
}
/* Light that comes straight from the Sun to height h, as a ratio to sunlight above the air. */
function sunTransmittance(A, h, mu, out = new Float64Array(N)) { const r = A.P.R + h, c = [0, 0, 0], v = sunShare(A.pr, r, mu); lookColumn(A.pr, r, Math.max(mu, -Math.sqrt(Math.max(0, 1 - (A.P.R / r) ** 2)) + 1e-9), c); for (let i = 0; i < N; i++) out[i] = v ? v * Math.exp(-tauOf(A, c, i)) : 0; return out; }

/* Light scattered more than once. Each further bounce is taken as equal from all directions, and the endless series of bounces
   is then a geometric sum: the method of Hillaire 2020. Haze throws much of its light almost straight on. As is standard (delta scaling,
   Joseph 1976; TMS, Nakajima and Tanaka 1988), the share g² of it counts as not scattered at all when beams fade and when light bounces
   again, while the first bounce keeps its full angular pattern. tests/monte-carlo.js measures how far off this is.
   The result is the scattered light at each height and Sun angle. */
const MH = 24, MS = 40;
const msHeight = (A, i) => A.P.top * (i / (MH - 1)) ** 2, msMu = j => { const x = 2 * j / (MS - 1) - 1; return Math.sign(x) * x * x; };
const GL_X = [.1834346425, .5255324099, .7966664774, .9602898565], GL_W = [.3626837834, .3137066459, .2223810345, .1012285363];
function multipleTable(A) {
  const pr = A.pr, R = A.P.R, top = R + A.P.top, out = new Float64Array(MH * MS * N), L = new Float64Array(N), F = new Float64Array(N), st = new Float64Array(N), T = new Float64Array(N), sig = new Float64Array(N), c = [0, 0, 0], d = [0, 0, 0], alb = A.P.albedo;
  const hs = A.haS.map((v, i) => v * (1 - A.g[i] ** 2)), he = A.haE.map((v, i) => v - A.haS[i] * A.g[i] ** 2);
  const NS = 24, AZ = 4;
  for (let a = 0; a < MH; a++) for (let b = 0; b < MS; b++) {
    const r0 = R + Math.max(msHeight(A, a), 1), ms = msMu(b), ss = Math.sqrt(1 - ms * ms); L.fill(0); F.fill(0);
    for (let k = 0; k < 8; k++) for (let q = 0; q < AZ; q++) {
      const mu = k < 4 ? GL_X[k] : -GL_X[k - 4], w = GL_W[k & 3] / 2 / AZ, sn = Math.sqrt(1 - mu * mu), nu = mu * ms + sn * ss * Math.cos(PI * (q + .5) / AZ);
      const disc = r0 * r0 * (mu * mu - 1) + R * R, ground = mu < 0 && disc > 0, len = ground ? -r0 * mu - Math.sqrt(disc) : -r0 * mu + Math.sqrt(Math.max(0, r0 * r0 * (mu * mu - 1) + top * top));
      T.fill(1); let prev = 0;
      for (let s = 0; s < NS; s++) {
        const e = len * ((s + 1) / NS) ** (ground ? 1 : 2), t = (prev + e) / 2, dt = e - prev, r = Math.sqrt(r0 * r0 + t * t + 2 * r0 * mu * t), m = (r0 * ms + t * nu) / r; prev = e;
        density(pr, r - R, d); const v = sunShare(pr, r, m); if (v) lookColumn(pr, r, m, c);
        for (let i = 0; i < N; i++) { const sc = A.gas[i] * d[0] + hs[i] * d[1], ex = A.gas[i] * d[0] + he[i] * d[1] + A.oz[i] * d[2], tr = Math.exp(-ex * dt), g = ex > 0 ? T[i] * sc * (1 - tr) / ex : 0; F[i] += w * g; if (v) L[i] += w * g * v * Math.exp(-tauScaled(A, c, i)) / (4 * PI); T[i] *= tr; }
      }
      if (ground) { const m = (r0 * ms + len * nu) / R, v = m > 0 ? sunShare(pr, R + 1, m) : 0; if (v) lookColumn(pr, R + 1, m, c); for (let i = 0; i < N; i++) { F[i] += w * T[i] * alb; if (v) L[i] += w * T[i] * alb / PI * m * v * Math.exp(-tauScaled(A, c, i)); } }
    }
    for (let i = 0; i < N; i++) out[(a * MS + b) * N + i] = L[i] / (1 - F[i]);
  }
  return out;
}
function lookMultiple(A, h, mu, out) {
  const y = Math.sqrt(Math.min(Math.max(h / A.P.top, 0), 1)) * (MH - 1), x = (Math.sign(mu) * Math.sqrt(Math.abs(mu)) + 1) / 2 * (MS - 1), i = Math.min(y | 0, MH - 2), j = Math.min(x | 0, MS - 2), fy = y - i, fx = x - j, a = (i * MS + j) * N, b = a + MS * N, t = A.ms;
  for (let k = 0; k < N; k++) out[k] = (t[a + k] * (1 - fx) + t[a + N + k] * fx) * (1 - fy) + (t[b + k] * (1 - fx) + t[b + N + k] * fx) * fy;
}
/* One line of sight. dir and sun are unit vectors with y up. Adds up, per unit of sunlight and without the phase functions:
   gas (light scattered once by gas), haze (once by haze), more (all later bounces), T (what gets through to the end). Pass len to stop early, as at a mountain. */
const q1 = [0, 0, 0], q2 = [0, 0, 0], msv = new Float64Array(N);
function path(A, h, mu, ms, nu, steps, o, len) {
  const pr = A.pr, R = A.P.R, top = R + A.P.top, r0 = R + h, disc = r0 * r0 * (mu * mu - 1) + R * R; o.ground = mu < 0 && disc > 0;
  const full = o.ground ? -r0 * mu - Math.sqrt(disc) : -r0 * mu + Math.sqrt(Math.max(0, r0 * r0 * (mu * mu - 1) + top * top)); if (len === undefined || len > full) len = full; else o.ground = false;
  o.gas.fill(0); o.haze.fill(0); o.more.fill(0); o.T.fill(1); o.S.fill(1); o.depth.fill(0); let prev = 0, seen = 0; o.len = len;
  for (let s = 0; s < steps; s++) {
    const e = len * ((s + 1) / steps) ** 2, t = (prev + e) / 2, dt = e - prev, r = Math.sqrt(r0 * r0 + t * t + 2 * r0 * mu * t), m = (r0 * ms + t * nu) / r; prev = e;
    density(pr, r - R, q1); seen += q1[1] * dt / 2; const v = sunShare(pr, r, m); if (v) lookColumn(pr, r, m, q2); if (A.ms) lookMultiple(A, r - R, m, msv);
    for (let i = 0; i < N; i++) {
      const sg = A.gas[i] * q1[0], sh = A.haS[i] * q1[1], ex = sg + A.haX[i] * q1[1] + A.oz[i] * q1[2], tr = Math.exp(-ex * dt), w = ex > 1e-30 ? o.S[i] * (1 - tr) / ex : 0;
      if (v) { const S0 = w * v * Math.exp(-tauScaled(A, q2, i)) / (4 * PI); o.gas[i] += S0 * sg; o.haze[i] += S0 * sh; o.depth[i] += S0 * sh * A.haS[i] * (q2[1] + seen); }
      if (A.ms) o.more[i] += w * msv[i] * (sg + sh * (1 - A.g[i] ** 2));
      o.S[i] *= tr; o.T[i] *= Math.exp(-(sg + A.haE[i] * q1[1] + A.oz[i] * q1[2]) * dt);
    }
    seen += q1[1] * dt / 2;
  }
  for (let i = 0; i < N; i++) o.depth[i] = o.haze[i] > 0 ? o.depth[i] / o.haze[i] : 0;    // typical scattering depth in haze on the way to the eye
  return o;
}
const newPath = () => ({ gas: new Float64Array(N), haze: new Float64Array(N), more: new Float64Array(N), T: new Float64Array(N), S: new Float64Array(N), depth: new Float64Array(N) });
function phaseAt(A, cos, out) { const u = Math.sqrt(Math.acos(Math.min(1, Math.max(-1, cos))) / PI) * (PHASE_SIZE - 1), j = Math.min(u | 0, PHASE_SIZE - 2), f = u - j; for (let i = 0; i < N; i++) out[i] = A.phase[j * N + i] * (1 - f) + A.phase[j * N + N + i] * f; return out; }
/* Haze pattern at this angle after spreading over scattering depths t[i]. */
function hazeAt(A, cos, t, out) {
  if (!A.spread) return phaseAt(A, cos, out);
  const u = Math.sqrt(Math.acos(Math.min(1, Math.max(-1, cos))) / PI) * (PHASE_SIZE - 1), j = Math.min(u | 0, PHASE_SIZE - 2), f = u - j, q = A.spread;
  for (let i = 0; i < N; i++) { const y = Math.min(1, Math.sqrt(t[i] / SPREAD_MAX)) * (SPREAD - 1), s = Math.min(y | 0, SPREAD - 2), g = y - s, k = ((s * PHASE_SIZE + j) * N) + i, m = k + PHASE_SIZE * N; out[i] = (q[k] * (1 - f) + q[k + N] * f) * (1 - g) + (q[m] * (1 - f) + q[m + N] * f) * g; }
  return out;
}
/* Light scattered by the air toward you along one line of sight (add whatever is at its end times T yourself), W/m²/sr per W/m² of sunlight, at NODES. Exact version of what the map below interpolates. */
function radiance(A, { h = 2, dir, sun, steps = 48, len }, o = newPath()) {
  const nu = dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2]; path(A, h, dir[1], sun[1], nu, steps, o, len); const p = hazeAt(A, nu, o.depth, new Float64Array(N)), pr = rayleighPhase(nu), L = new Float64Array(N);
  for (let i = 0; i < N; i++) L[i] = o.gas[i] * pr + o.haze[i] * p[i] + o.more[i]; return L;
}

/* ---------- 6. Sky map: the whole view from one point, for drawing ---------- */
/* Rows are heights above and below the horizon, finer near it; columns are angles from the Sun, finer toward it (0 to 180 degrees; the other side mirrors it).
   20 layers of 4 wavelengths each: gas, haze, more, through, and how much the haze pattern is spread (0 to 1). The phase functions are put back per pixel, so the glow round the Sun stays sharp. */
const MAP = { W: 32, H: 96, LAYERS: 20 };
function skyMap(A, sunElevation, { h = 2, steps = 40 } = {}) {
  const { W, H } = MAP, half = H / 2, data = new Float32Array(W * H * 4 * MAP.LAYERS), o = newPath(), ms = Math.sin(sunElevation), cs = Math.cos(sunElevation), R = A.P.R, dip = Math.acos(R / (R + h));
  const lum = new Float32Array(W * H), sky = new Float64Array(N), p = new Float64Array(N), direct = sunTransmittance(A, h, ms), c = new Float64Array(N);
  const put = (x, y, g, a, spec) => { for (let i = 0; i < N; i++) data[((g * 4 + (i >> 2)) * H * W + y * W + x) * 4 + (i & 3)] = spec[i]; };
  for (let y = H - 1; y >= 0; y--) {
    const up = y >= half, v = up ? (y - half) / (half - 1) : (half - 1 - y) / (half - 1), el = up ? -dip + 1e-6 + (PI / 2 + dip - 1e-6) * v * v : -dip - 1e-5 - (PI / 2 - dip - 1e-5) * v * v, mu = Math.sin(el), ce = Math.cos(el);
    for (let x = 0; x < W; x++) {
      const az = PI * (x / (W - 1)) ** 2, nu = mu * ms + ce * cs * Math.cos(az); path(A, h, mu, ms, nu, up ? steps : 16, o);
      hazeAt(A, nu, o.depth, p);
      if (up && mu > 0) {      // light from the whole sky on level ground
        const vm = v - .5 / (half - 1), vp = v + .5 / (half - 1), e = z => Math.sin(Math.min(PI / 2, Math.max(0, -dip + (PI / 2 + dip) * z * z))), am = Math.max(0, x - .5) / (W - 1), ap = Math.min(W - 1, x + .5) / (W - 1), dO = (e(vp) - e(vm)) * 2 * PI * (ap * ap - am * am);
        const pr = rayleighPhase(nu); for (let i = 0; i < N; i++) sky[i] += (o.gas[i] * pr + o.haze[i] * p[i] + o.more[i]) * mu * dO;
      }
      if (!up) { const m = ((R + h) * ms + o.len * nu) / R; sunTransmittance(A, 0, m, c); for (let i = 0; i < N; i++) o.more[i] += o.S[i] * A.P.albedo / PI * (c[i] * Math.max(m, 0) + sky[i]); }
      { const pr = rayleighPhase(nu); let Y = 0; for (let i = 0; i < N; i++) Y += WEIGHTS[1][i] * (o.gas[i] * pr + o.haze[i] * p[i] + o.more[i]); lum[y * W + x] = Y; }
      put(x, y, 0, 0, o.gas); put(x, y, 1, 0, o.haze); put(x, y, 2, 0, o.more); put(x, y, 3, 0, o.T); for (let i = 0; i < N; i++) o.depth[i] = Math.min(1, Math.sqrt(o.depth[i] / SPREAD_MAX)); put(x, y, 4, 0, o.depth);
    }
  }
  return { data, lum, sunElevation, dip, direct, sky, sunRadius: A.P.sunRadius, sunlight: A.P.sunlight };   // direct: on a surface facing the Sun; sky: on level ground
}

/* Brightness in cd/m² toward unit direction d (y up), Sun disc left out. For setting an exposure. sunAz: the Sun's compass angle. */
function mapLuminance(m, d, sunAz) {
  const { W, H } = MAP, half = H / 2, el = Math.asin(Math.min(1, Math.max(-1, d[1]))), az = Math.abs(Math.atan2(Math.sin(Math.atan2(d[2], d[0]) - sunAz), Math.cos(Math.atan2(d[2], d[0]) - sunAz)));
  const y = el >= -m.dip ? half + Math.sqrt((el + m.dip) / (PI / 2 + m.dip)) * (half - 1) : half - 1 - Math.sqrt((-m.dip - el) / (PI / 2 - m.dip)) * (half - 1), x = Math.sqrt(az / PI) * (W - 1), j = Math.min(x | 0, W - 2), i = Math.min(H - 1, Math.round(y)), f = x - j;
  return (m.lum[i * W + j] * (1 - f) + m.lum[i * W + j + 1] * f) * LUMENS * m.sunlight;
}

/* ---------- 7. Refraction: Snell and Fresnel ---------- */
/* cosines ci and ct on either side of a surface, going from index n1 to n2. Returns reflected shares for light swinging across (s) and in (p) the plane. */
function fresnel(n1, n2, ci) { const st = n1 / n2 * Math.sqrt(Math.max(0, 1 - ci * ci)); if (st >= 1) return { s: 1, p: 1, ct: 0 }; const ct = Math.sqrt(1 - st * st); return { s: ((n1 * ci - n2 * ct) / (n1 * ci + n2 * ct)) ** 2, p: ((n2 * ci - n1 * ct) / (n2 * ci + n1 * ct)) ** 2, ct }; }
/* A flat bench. shape: { circle: [x, y, r] } or { poly: [[x, y], ...] } counterclockwise. Follows one ray through every split
   until its parts hold less than minE. Calls seg(x0, y0, x1, y1, energy, bounces, leaving). Returns [energy out, energy dropped]. */
function trace(shape, n, x, y, dx, dy, seg, { far = 10, minE = 1e-4, max = 24 } = {}) {
  let out = 0, lost = 0; const stack = [[x, y, dx, dy, .5, .5, false, 0, -1]];
  while (stack.length) {
    const [x, y, dx, dy, es, ep, inside, k, last] = stack.pop(); let t = Infinity, nx = 0, ny = 0, hit = -1;
    if (shape.circle) { const [cx, cy, r] = shape.circle, ox = x - cx, oy = y - cy, b = ox * dx + oy * dy, q = b * b - (ox * ox + oy * oy - r * r); if (q > 0) { const s = inside ? -b + Math.sqrt(q) : last < 0 ? -b - Math.sqrt(q) : -1; if (s > 1e-9) { t = s; nx = (ox + t * dx) / r; ny = (oy + t * dy) / r; hit = 0; } } }
    else shape.poly.forEach(([ax, ay], i) => { if (i === last) return; const [bx, by] = shape.poly[(i + 1) % shape.poly.length], ex = bx - ax, ey = by - ay, L = Math.hypot(ex, ey), mx = ey / L, my = -ex / L, dn = dx * mx + dy * my; if (inside ? dn <= 1e-12 : dn >= -1e-12) return; const s = ((ax - x) * mx + (ay - y) * my) / dn, u = ((x + s * dx - ax) * ex + (y + s * dy - ay) * ey) / (L * L); if (s > 1e-9 && s < t && u >= 0 && u <= 1) { t = s; nx = mx; ny = my; hit = i; } });
    if (hit < 0) { out += es + ep; if (seg) seg(x, y, x + dx * far, y + dy * far, es + ep, k, k > 0, dx, dy); continue; }
    const px = x + dx * t, py = y + dy * t; if (seg) seg(x, y, px, py, es + ep, k, false, dx, dy);
    const s = inside ? 1 : -1, mx = nx * s, my = ny * s, ci = dx * mx + dy * my, n1 = inside ? n : 1, n2 = inside ? 1 : n, f = fresnel(n1, n2, ci), eta = n1 / n2;
    const go = (vx, vy, a, b, ins) => { if (a + b <= 0) return; if (a + b < minE || k + 1 >= max) { lost += a + b; return; } stack.push([px, py, vx, vy, a, b, ins, k + 1, hit]); };
    go(dx - 2 * ci * mx, dy - 2 * ci * my, es * f.s, ep * f.p, inside);
    if (f.ct > 0) go(eta * dx + (f.ct - eta * ci) * mx, eta * dy + (f.ct - eta * ci) * my, es * (1 - f.s), ep * (1 - f.p), !inside);
  }
  return [out, lost];
}

/* ---------- 8. Rainbows: light leaving a round drop ---------- */
/* How far a ray turns: b = distance from the drop's center line over its radius, p = 0 outside reflection, 1 straight through, 2 one inside reflection, 3 two. */
function turn(n, b, p) { const i = Math.asin(b), r = Math.asin(b / n); return p === 0 ? PI - 2 * i : 2 * (i - r) + (p - 1) * (PI - 2 * r); }
/* The exact least turn (Descartes 1637): where rays crowd together. Returns the bow's angle from the point opposite the Sun, in radians. */
function bowAngle(n, inside) { const k = inside + 1, b = Math.sqrt(1 - (n * n - 1) / (k * k - 1)), d = turn(n, b, k); return Math.abs(inside === 1 ? PI - d : d - PI); }
const twiddle = {};
function fft(re, im, inv) {
  const n = re.length, tw = twiddle[n] || (twiddle[n] = [Float64Array.from({ length: n / 2 }, (_, k) => Math.cos(2 * PI * k / n)), Float64Array.from({ length: n / 2 }, (_, k) => Math.sin(2 * PI * k / n))]), sg = inv ? 1 : -1;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let L = 2; L <= n; L <<= 1) { const h = L >> 1, st = n / L; for (let i = 0; i < n; i += L) for (let k = 0; k < h; k++) { const c = tw[0][k * st], s = sg * tw[1][k * st], a = i + k, j = a + h, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[a] - x; im[j] = im[a] - y; re[a] += x; im[a] += y; } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
function besselJ1(x) { let s = 0; const n = 64; for (let k = 0; k < n; k++) { const t = PI * (k + .5) / n; s += Math.cos(t - x * Math.sin(t)); } return s / n; }
const blurMemo = {};
function discBlur(M, sun) { const id = M + "/" + sun; return blurMemo[id] || (blurMemo[id] = Float64Array.from({ length: M }, (_, j) => { const z = Math.abs((j <= M / 2 ? j : j - M) * sun); return z < 1e-6 ? 1 : 2 * besselJ1(z) / z; })); }
const RAIN = 2048;           // angles 0 to 180 degrees
/* Light scattered by one drop at one wavelength, by angle of turning, averaging to 1 over all directions.
   Rays: Snell and Fresnel for bRays evenly spread rays, which carry equal energy, followed for `orders` parts.
   radius (m): drop size. Rays alone do not depend on it. Light waves do: near each bow Airy's 1838 theory smears the ray result with
   an Airy function whose width is (D'' wavelength² / 8 pi² radius²)^(1/3). radius 0 leaves the ray result.
   spread: drops differ in size by this share (standard deviation), which softens the fine extra bows. sun: angular radius of the Sun's disc. */
function dropPattern(n, nm, radius, { rays = 3000, orders = 8, sun = PLANETS.earth.sunRadius, spread: sizes = .1, only } = {}) {
  const M = 8192, D = 2 * PI / M, out = new Float64Array(RAIN); let counted = 0;
  // Each part that has a bow gets its own smearing; the others only need the Sun's size.
  const sumR = new Float64Array(M), sumI = new Float64Array(M), plain = new Float64Array(M), blur = discBlur(M, sun);
  const spread = (re, w3) => { const im = new Float64Array(M); fft(re, im, false); for (let j = 0; j < M; j++) { const q = j <= M / 2 ? j : j - M, a = -w3 * q * q * q / 3, m = blur[j] * Math.exp(-2 * (sizes * a) ** 2), c = Math.cos(a) * m, d = Math.sin(a) * m; sumR[j] += re[j] * c - im[j] * d; sumI[j] += re[j] * d + im[j] * c; } };
  for (let p = 0; p < orders; p++) {
    if (only !== undefined && p !== only) continue;
    const bow = radius > 0 && (p === 2 || p === 3), re = bow ? new Float64Array(M) : plain; let last = turn(n, 0, p);
    for (let k = 0; k < rays; k++) {        // rays are finer toward the edge of the drop, each weighted by the area it stands for
      const b0 = Math.sin(PI / 2 * k / rays), b1 = Math.sin(PI / 2 * (k + 1) / rays), b = Math.sin(PI / 2 * (k + .5) / rays), f = fresnel(1, n, Math.sqrt(1 - b * b));
      const e = (p === 0 ? (f.s + f.p) / 2 : ((1 - f.s) ** 2 * f.s ** (p - 1) + (1 - f.p) ** 2 * f.p ** (p - 1)) / 2) * (b1 * b1 - b0 * b0), t = turn(n, b1, p); counted += e;
      const lo = Math.min(last, t) / D, hi = Math.max(last, t) / D, w = Math.max(hi - lo, 1e-9); last = t;
      for (let j = Math.floor(lo); j <= hi; j++) { const part = Math.min(hi, j + 1) - Math.max(lo, j); if (part > 0) re[j % M] += e * part / w; }
    }
    if (bow) {   // Ai²(-x/w) is the ray result smeared by an Airy function of width w / 2^(2/3)
      const b = Math.sqrt(1 - (n * n - 1) / (p * p - 1)), h = 1e-3, dd = (turn(n, b + h, p) - 2 * turn(n, b, p) + turn(n, b - h, p)) / (h * h), k = 2 * PI * radius / (nm * 1e-9);
      spread(re, dd / (2 * k * k) / 4);
    }
  }
  spread(plain, 0); fft(sumR, sumI, true); const add = sumR;
  // fold turns of 0-360 degrees onto 0-180 and divide by the ring of sky each angle covers
  for (let j = 0; j < M; j++) { const a = (j + .5) * D, t = a > PI ? 2 * PI - a : a, k = Math.min(RAIN - 1, Math.floor(t / PI * RAIN)); out[k] += add[j]; }
  let sum = 0; for (let k = 0; k < RAIN; k++) { sum += out[k]; const solid = 2 * PI * (Math.cos(PI * k / RAIN) - Math.cos(PI * (k + 1) / RAIN)); out[k] = Math.max(0, out[k] * 4 * PI / solid); }
  out.energy = counted; out.kept = sum; return out;
}
/* The same for white light, at NODES: RAIN rows of N. Each node averages the wavelengths around it, so colors do not come out in steps. */
function rainTable(radius, sun = PLANETS.earth.sunRadius) {
  const t = new Float32Array(RAIN * N), wt = new Float64Array(N);
  for (let nm = 380; nm <= 725; nm += STEP / 3) { const u = (nm - 380) / STEP, i = Math.min(Math.floor(u + 1e-9), N - 1), f = u - i, P = dropPattern(index("water", nm), nm, radius, { rays: 1500, sun }); for (const [q, w] of [[i, 1 - f], [i + 1, f]]) if (q < N && w > 1e-6) { wt[q] += w; for (let k = 0; k < RAIN; k++) t[k * N + q] += w * P[k]; } }
  for (let k = 0; k < RAIN; k++) for (let i = 0; i < N; i++) t[k * N + i] /= wt[i];
  return t;
}
/* Radiance of a sheet of sunlit rain of optical depth tau, seen with the Sun behind you, per unit of sunlight (scattered once, in and out through the rain). */
const rainLight = (phase, tau) => phase / (4 * PI) * (1 - Math.exp(-2 * tau)) / 2;

/* ---------- 9. For WebGL 2 pages: the map above, read in a shader ---------- */
const GLSL = `
uniform highp sampler2DArray leSky, lePhase, leRain;
uniform float leDip, leSunEl;            // horizon dip and Sun height, radians
uniform mat4 leWX, leWY, leWZ;           // color weights of the 16 wavelengths, scaled by exposure
const float LE_PI = 3.14159265;
float leRayleigh(float c){ return ${(.75 / (1 + 2 * RAYLEIGH_GAMMA)).toFixed(6)}*(${(1 + 3 * RAYLEIGH_GAMMA).toFixed(6)}+${(1 - RAYLEIGH_GAMMA).toFixed(6)}*c*c); }
vec4 leHaze(float u, vec4 t, float f){ t=(t*${SPREAD - 1}.+.5)/${SPREAD}.; return vec4(texture(lePhase,vec3(u,t.x,f)).x,texture(lePhase,vec3(u,t.y,f)).y,texture(lePhase,vec3(u,t.z,f)).z,texture(lePhase,vec3(u,t.w,f)).w); }
vec3 leXYZ(mat4 s){ return vec3(dot(leWX[0],s[0])+dot(leWX[1],s[1])+dot(leWX[2],s[2])+dot(leWX[3],s[3]), dot(leWY[0],s[0])+dot(leWY[1],s[1])+dot(leWY[2],s[2])+dot(leWY[3],s[3]), dot(leWZ[0],s[0])+dot(leWZ[1],s[1])+dot(leWZ[2],s[2])+dot(leWZ[3],s[3])); }
// d: unit direction, y up. sunAz: the Sun's direction on the ground (x, z). through: what is left of light coming from behind the air.
mat4 leSkyAt(vec3 d, vec2 sunAz, float ang, out mat4 through){
  float el=asin(clamp(d.y,-1.,1.)), l=length(d.xz), c=l>1e-5?clamp(dot(d.xz,sunAz)/l,-1.,1.):1., H=${MAP.H}., h=H*.5, v;
  if(el>=-leDip) v=h+sqrt(clamp((el+leDip)/(LE_PI*.5+leDip),0.,1.))*(h-1.); else v=h-1.-sqrt(clamp((-leDip-el)/(LE_PI*.5-leDip),0.,1.))*(h-1.);
  vec2 uv=vec2((sqrt(acos(c)/LE_PI)*${MAP.W - 1}.+.5)/${MAP.W}., (v+.5)/H); float pr=leRayleigh(cos(ang)), pu=(sqrt(ang/LE_PI)*${PHASE_SIZE - 1}.+.5)/${PHASE_SIZE}.; mat4 o;
  for(int i=0;i<4;i++){ float f=float(i); o[i]=texture(leSky,vec3(uv,f))*pr+texture(leSky,vec3(uv,f+4.))*leHaze(pu,texture(leSky,vec3(uv,f+16.)),f)+texture(leSky,vec3(uv,f+8.)); through[i]=texture(leSky,vec3(uv,f+12.)); }
  return o;
}
mat4 leRainAt(float ang){ mat4 o; for(int i=0;i<4;i++) o[i]=texture(leRain,vec3(ang/LE_PI,.5,float(i))); return o; }
vec3 leLinearRGB(vec3 c){ return mat3(3.2404542,-.969266,.0556434,-1.5371385,1.8760108,-.2040259,-.4985314,.041556,1.0572252)*c; }
`;
/* Rows of N values to 4 layers of RGBA, the layout the shader reads. */
function toLayers(t) { const n = t.length / N, o = new Float32Array(t.length); for (let j = 0; j < n; j++) for (let i = 0; i < N; i++) o[((i >> 2) * n + j) * 4 + (i & 3)] = t[j * N + i]; return o; }

return { VERSION: 1, N, STEP, NODES, WEIGHTS, LUMENS, PLANETS, MAP, PHASE_SIZE, SPREAD, RAIN, GLSL, RAD, sunSpectrum, cmf, index, toXYZ, toLinearRGB, fitGamut, gamma, sampleAt, airCrossSection, co2CrossSection, rayleighPhase, hazePhase, mie, dustIndex, marsDust,
  profile, density, column, lookColumn, sunShare, makeAtmosphere, sunTransmittance, newPath, radiance, phaseAt, hazeAt, phaseAngle, skyMap, mapLuminance, fresnel, trace, turn, bowAngle, dropPattern, rainTable, rainLight, toLayers };
});
