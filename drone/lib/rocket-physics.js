/* Rocket physics with no page code: air, drag, thrust, heating, gravity and orbits. SI units throughout.
   Global RocketPhysics, or require() in Node. Other sims can load this file alone.

   LAWS   gravity GM/r^2, Tsiolkovsky's equation, thrust = vacuum thrust - air pressure x nozzle area,
          hydrostatic balance and the ideal gas law (the air below 86 km), black-body cooling, Kepler orbits.
   TABLE  air from 86 to 1,000 km: the U.S. Standard Atmosphere 1976, as computed by the open Python package ussa1976.
   FITS   drag (Niskanen, OpenRocket technical documentation), air heating (Sutton and Graves 1971).            */
(function (root) {
'use strict';
const G0 = 9.80665, GAMMA = 1.4, RAIR = 287.05287, SIGMA = 5.670374419e-8;
const EARTH = { mu: 3.986004418e14, R: 6371008.4, spin: 7.2921159e-5 };          // mean radius
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- air ----------
// Layers of the 1976 standard: geopotential height in km, temperature there, and its slope in K per km
const LAYERS = [[0, 288.15, -6.5], [11, 216.65, 0], [20, 216.65, 1], [32, 228.65, 2.8], [47, 270.65, 0], [51, 270.65, -2.8], [71, 214.65, -2]];
const GEO = 6356.766;                                                            // the standard's Earth radius, km
let below = 101325; for (const L of LAYERS) { L[3] = below; const i = LAYERS.indexOf(L), n = LAYERS[i + 1]; if (n) below = layerPressure(L, n[0]); }
function layerPressure(L, H) { const [h, T, a, p] = L, k = G0 / RAIR * 1000; return a ? p * (T / (T + a * (H - h))) ** (k / a) : p * Math.exp(-k * (H - h) / T); }
// km, density, temperature, pressure
const HIGH = [[86, 6.958e-6, 186.95, .3734], [90, 3.416e-6, 186.87, .1836], [100, 5.612e-7, 195.08, .03209], [110, 9.749e-8, 240, .007157], [120, 2.239e-8, 360, .002571], [130, 8.239e-9, 469.27, .001272], [140, 3.883e-9, 559.63, 7.353e-4], [150, 2.109e-9, 634.39, 4.654e-4], [160, 1.257e-9, 696.29, 3.125e-4], [180, 5.322e-10, 790.07, 1.58e-4], [200, 2.617e-10, 854.56, 8.814e-5], [250, 6.334e-11, 941.33, 2.605e-5], [300, 2.019e-11, 976.01, 9.293e-6], [350, 7.439e-12, 990.06, 3.669e-6], [400, 2.984e-12, 995.83, 1.546e-6], [450, 1.263e-12, 998.22, 6.855e-7], [500, 5.563e-13, 999.24, 3.203e-7], [600, 1.207e-13, 999.85, 8.571e-8], [700, 3.216e-14, 999.97, 3.263e-8], [800, 1.167e-14, 999.99, 1.718e-8], [900, 5.824e-15, 1000, 1.089e-8], [1000, 3.572e-15, 1000, 7.509e-9]];
/* Air at a height in meters above sea level: density, pressure, temperature, speed of sound, viscosity. */
function air(h, out = {}) {
  const z = Math.max(h, -2000) / 1000; let T, p, rho;
  if (z < 86) {
    const H = z * GEO / (GEO + z); let i = LAYERS.length - 1; while (i > 0 && H < LAYERS[i][0]) i--;
    const L = LAYERS[i]; T = L[1] + L[2] * (H - L[0]); p = layerPressure(L, H); rho = p / (RAIR * T);
  } else if (z >= 1000) { rho = p = 0; T = 1000; } else {
    let i = 0; while (HIGH[i + 1][0] <= z) i++; const a = HIGH[i], b = HIGH[i + 1], f = (z - a[0]) / (b[0] - a[0]);
    rho = a[1] * (b[1] / a[1]) ** f; p = a[3] * (b[3] / a[3]) ** f; T = a[2] + f * (b[2] - a[2]);
  }
  out.rho = rho; out.p = p; out.T = T; out.sound = Math.sqrt(GAMMA * RAIR * T); out.mu = 1.458e-6 * T ** 1.5 / (T + 110.4); return out;
}

// ---------- drag pieces, each a coefficient on the area it names ----------
const stagnation = M => M < 1 ? 1 + M * M / 4 + M ** 4 / 40 : 1.84 - .76 / M ** 2 + .166 / M ** 4 + .035 / M ** 6;   // pressure at a stopping point / dynamic pressure
const flatFront = M => .85 * stagnation(M);                                       // a flat front, on its area
const baseDrag = M => M < 1 ? .12 + .13 * M * M : .25 / M;                         // suction behind a flat back, on its area
function coneDrag(M, sin) {                                                       // a cone (sin: sine of its half-angle), on its area
  const at0 = .8 * sin * sin;
  if (M < 1) { const a = sin - at0; return a <= 1e-9 ? at0 : at0 + a * M ** Math.max(1, 4 / (GAMMA + 1) * (1 - .5 * sin) / a); }
  const fast = m => 2.1 * sin * sin + .5 * sin / Math.sqrt(m * m - 1);
  return M >= 1.3 ? fast(M) : sin + (fast(1.3) - sin) * (M - 1) / .3;
}
function friction(M, Re, rough) {                                                 // skin friction, on the wetted area; rough: grain size / length
  const smooth = Re < 1e4 ? .0148 : 1 / (1.5 * Math.log(Re) - 5.6) ** 2, coarse = .032 * rough ** .2;
  const s = smooth * (M < 1 ? 1 - .1 * M * M : (1 + .15 * M * M) ** -.58), r = coarse * (M < 1 ? 1 - .1 * M * M : 1 / (1 + .18 * M * M));
  return Re < 1e4 ? s : Math.max(s, r);
}
const finEdge = M => M < .9 ? (1 - M * M) ** -.417 - 1 : M < 1 ? 1 - 1.785 * (M - .9) : 1.214 - .502 / M ** 2 + .1095 / M ** 4;   // rounded front edge, on its frontal area
// Side force of n fins per radian of tilt, times area (Barrowman; and thin-wing theory above the speed of sound)
function finLift(M, n, span, area) {
  const b = Math.max(.35, Math.sqrt(Math.abs(1 - M * M))), slow = 2 * Math.PI * span * span / (1 + Math.sqrt(1 + (b * span * span / area) ** 2));
  return n / 2 * (M < 1.1 ? slow : Math.min(slow, 4 / b * area));
}

// ---------- engines, gravity, heat ----------
const thrustAt = (vacuum, exitArea, p) => Math.max(0, vacuum - p * exitArea);
const tsiolkovsky = (isp, full, empty) => isp * G0 * Math.log(full / empty);
const gravityAt = h => EARTH.mu / (EARTH.R + h) ** 2;
const HEAT = 1.7415e-4;                                                           // Sutton and Graves for air, kg^0.5/m
const heatFlux = (rho, v, noseRadius) => HEAT * Math.sqrt(rho / noseRadius) * v ** 3;   // W/m^2 at the hottest point
// One step of skin temperature: heat in, black-body glow out. Implicit, so any step length is stable.
function skinStep(T, flux, capacity, dt, around = 220, emissivity = .85) {
  let N = T; for (let k = 0; k < 6; k++) { const f = N - T - dt / capacity * (flux - emissivity * SIGMA * (N ** 4 - around ** 4)), d = 1 + dt / capacity * emissivity * SIGMA * 4 * N ** 3; N = Math.max(100, N - f / d); } return N;
}

// ---------- orbits ----------
/* Orbit through a place and speed about Earth's center: size, stretch, highest and lowest point above the ground, period. */
function orbit(x, y, vx, vy, mu = EARTH.mu) {
  const r = Math.hypot(x, y), v2 = vx * vx + vy * vy, L = x * vy - y * vx, E = v2 / 2 - mu / r, a = -mu / (2 * E);
  const ex = (vy * L) / mu - x / r, ey = (-vx * L) / mu - y / r, e = Math.hypot(ex, ey), p = L * L / mu;
  return { a, e, ex, ey, L, E, p, peri: p / (1 + e) - EARTH.R, apo: e < 1 ? p / (1 - e) - EARTH.R : Infinity, period: e < 1 ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : Infinity, w: Math.atan2(ey, ex) };
}
/* Kepler's equation by Newton's method (from Gravity Sim V7's ellipse), here to move along an orbit by any time at once. */
function keplerMove(s, dt, mu = EARTH.mu) {
  const o = orbit(s[0], s[1], s[2], s[3], mu); if (!(o.e < .98)) return null;
  const sg = Math.sign(o.L), c = Math.cos(o.w), d = Math.sin(o.w), b = Math.sqrt(1 - o.e ** 2), n = Math.sqrt(mu / o.a ** 3);
  const px = s[0] * c + s[1] * d, py = (-s[0] * d + s[1] * c) * sg, E0 = Math.atan2(py / (o.a * b), px / o.a + o.e);
  const M = E0 - o.e * Math.sin(E0) + n * dt; let E = M + o.e * Math.sin(M); for (let k = 0; k < 30; k++) { const q = (E - o.e * Math.sin(E) - M) / (1 - o.e * Math.cos(E)); E -= q; if (Math.abs(q) < 1e-14) break; }
  const k = 1 - o.e * Math.cos(E), X = o.a * (Math.cos(E) - o.e), Y = sg * o.a * b * Math.sin(E), U = -o.a * n * Math.sin(E) / k, W = sg * o.a * n * b * Math.cos(E) / k;
  return [X * c - Y * d, X * d + Y * c, U * c - W * d, U * d + W * c];
}
// Gravity alone, with Gravity Sim V7's stepper: seven leapfrogs whose errors cancel (Yoshida, 6th order), so energy does not drift.
const Y6 = [0.784513610477560, 0.235573213359357, -1.17767998417887]; Y6.push(1 - 2 * (Y6[0] + Y6[1] + Y6[2]), Y6[2], Y6[1], Y6[0]);
function gravityStep(s, dt, mu = EARTH.mu) {
  for (const w of Y6) { const h = w * dt; let k = mu / Math.hypot(s[0], s[1]) ** 3; s[2] -= .5 * h * k * s[0]; s[3] -= .5 * h * k * s[1]; s[0] += h * s[2]; s[1] += h * s[3]; k = mu / Math.hypot(s[0], s[1]) ** 3; s[2] -= .5 * h * k * s[0]; s[3] -= .5 * h * k * s[1]; }
  return s;
}
const api = { G0, EARTH, SIGMA, clamp, air, stagnation, flatFront, baseDrag, coneDrag, friction, finEdge, finLift, thrustAt, tsiolkovsky, gravityAt, heatFlux, skinStep, orbit, keplerMove, gravityStep };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RocketPhysics = api;
})(typeof self !== 'undefined' ? self : this);
