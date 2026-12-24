/* Solver 7 on the Solver map. Global OrbitSpirograph, or require() in Node.
   Lines 140 to 205 of Orbit spirograph (index.html) (private page, version 1797990480-4f16), unchanged.
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
// ---------- core ----------
const TAU = 2 * Math.PI, RAD = Math.PI / 180, YEAR = 365.25;     // time is in days, distance in AU
const J2000 = Date.UTC(2000, 0, 1, 12);                          // where the planets' angles below are given

// NASA JPL, "Approximate Positions of the Planets", Table 1 (1800 to 2050), values at J2000:
//   a (AU), e, inclination, mean longitude, longitude of perihelion, longitude of node (degrees), mean longitude rate (degrees per 36525 days)
// Earth is the Earth-Moon barycenter. The table's slow drifts of a, e and the angles are not used, so the ellipses stay fixed.
const PLANETS = {
  Mercury: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593, 149472.67411175],
  Venus: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255, 58517.81538729],
  Earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 35999.37244981],
  Mars: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 19140.30268499],
  Jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, 3034.74612775],
  Saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, 1222.49362201],
  Uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503, 428.48202785],
  Neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 218.45945325],
};

// An orbit seen from above: the ellipse's two half axes as arrows (px, py) and (qx, qy), and the mean anomaly M0 + n t
function makeOrbit({ a, e, inc = 0, L, peri, node = 0, period, dir = 1 }) {
  const w = (peri - node) * RAD, O = node * RAD, ci = Math.cos(inc * RAD), b = a * Math.sqrt(1 - e * e);
  return {
    a, e, period, n: dir * TAU / period, M0: (L - peri) * RAD,
    px: a * (Math.cos(w) * Math.cos(O) - Math.sin(w) * Math.sin(O) * ci), py: a * (Math.cos(w) * Math.sin(O) + Math.sin(w) * Math.cos(O) * ci),
    qx: b * (-Math.sin(w) * Math.cos(O) - Math.cos(w) * Math.sin(O) * ci), qy: b * (-Math.sin(w) * Math.sin(O) + Math.cos(w) * Math.cos(O) * ci),
  };
}
function planetOrbit(name) {
  const [a, e, inc, L, peri, node, rate] = PLANETS[name];
  return makeOrbit({ a, e, inc, L, peri, node, period: 36525 * 360 / rate });
}
// Kepler's equation M = E - e sin E, solved with Newton's method
function solveKepler(M, e) {
  M %= TAU;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 40; i++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-13) break;
  }
  return E;
}
function positionAt(o, t) {
  const E = solveKepler(o.M0 + o.n * t, o.e), c = Math.cos(E) - o.e, s = Math.sin(E);
  return [c * o.px + s * o.qx, c * o.py + s * o.qy];
}

function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }

// Orbits of your own round a star like the Sun. Each body makes a whole number of laps in the same time, and the slowest one takes a year.
// Kepler's third law then sets every size: a^3 = period^2, in AU and years.
function ownOrbits(list) {
  const slow = Math.min(...list.map(b => b.laps));
  return list.map(b => makeOrbit({ a: Math.pow(slow / b.laps, 2 / 3), e: b.e, peri: b.peri, L: b.head, period: YEAR * slow / b.laps, dir: b.opposite ? -1 : 1 }));
}

// How many laps of the slower planet until the faster one is nearly back too: the first count that misses by 20 degrees or less
function goodLaps(ratio) {
  let best = 1, miss = 1;
  for (let p = 1; p <= 60; p++) {
    const m = Math.abs(p * ratio - Math.round(p * ratio));
    if (m < miss - 1e-12) { miss = m; best = p; }
    if (miss <= 20 / 360) break;
  }
  return best;
}

const solverApi = { solveKepler };
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.OrbitSpirograph = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
