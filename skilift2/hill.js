/* A giant ski jump: the hill and the flight. No drawing. Global Hill, or require() in Node.
   MEASURED  The hill: Lysgaardsbakken at Lillehammer, built for the 1994 Olympics, as it is since 2006 (skisprungschanzen.com): hill size 140 m, K-point 123 m, inrun 101.16 m at 34 degrees, takeoff 6.1 m long at 11.1 degrees and 3.35 m high, speed 91.8 km/h, landing slope 34.5 degrees.
             Lift and drag: a full-size jumper on 2.55 m skis in a 3 m wind tunnel (Seo and others 2001, Fig. 2, read off the graph by eye), body leaning 10 degrees over the skis.
             Weight 62.4 kg and 14.9 kg of equipment, the push from the takeoff 2.6 to 3.0 m/s (Luhtanen). Points: 60 at the K-point and 1.8 for each meter (Wikipedia, Ski jumping).
   ESTIMATE  Not found: the curves between the straight parts, the knoll and the outrun (R1, the tightest radius of the inrun, KNOLL, OUT). Air 1.2 kg/m3. Widths. The start is put where a jumper reaches the real speed, as the jury does.
   SIMPLE    Lift works through the middle of the body: the jumper holds the angle asked for and does not tumble. No wind, no extra lift near the ground. Outside the measured angles, 2 to 44 degrees, the nearest number is used. */
(function (root) {
'use strict';
const node = typeof module === 'object' && module.exports, Land = node ? require('./land.js') : root.Land, Park = node ? require('./park.js') : root.Park, { PI, sin, cos, tan, atan2, sqrt, hypot, min, max, abs, floor, exp } = Math, D = PI / 180, clamp = (v, a, b) => min(b, max(a, v)), X = 9000, Z = 9000;
const SIZE = 140, KP = 123, TAB = 6.1, LIP = 3.35, RUN = 101.16, SPEED = 91.8 / 3.6, R1 = 93, KNOLL = { from: 5, to: 37, at: 80 }, OUT = 110, WIDE = 2.6, HALF = 13, MASS = 62.4 + 14.9, AIR = 1.2, PUSH = 2.8;
const A = [2, 6, 10, 16, 21, 25, 30, 35, 40, 44], SL = [0.08, 0.15, 0.23, 0.31, 0.40, 0.48, 0.57, 0.64, 0.67, 0.64], SD = [0.10, 0.13, 0.165, 0.22, 0.29, 0.38, 0.48, 0.60, 0.72, 0.81], read = (T, a) => { a = clamp(a, A[0], A[9]); let i = 0; while (i < 8 && A[i + 1] < a) i++; return T[i] + (T[i + 1] - T[i]) * (a - A[i]) / (A[i + 1] - A[i]); };
/** Lift and drag areas (m2) of a jumper whose skis make the angle a (degrees) with the wind */
const areas = a => [read(SL, a), read(SD, a)];
// ---------- the hill: steepness along the snow, added up to a table every 0.1 m across the ground ----------
const E = 0.1, land = (w, L = SIZE) => { if (w < KNOLL.at) { const f = w / KNOLL.at; return KNOLL.from + (KNOLL.to - KNOLL.from) * f * (2 - f); } if (w < KP) return KNOLL.to + (34.5 - KNOLL.to) * (w - KNOLL.at) / (KP - KNOLL.at); if (w < L) return 34.5 - 3 * (w - KP) / (L - KP); const b = 31.5 - (w - L) / OUT / D; return max(w > L + 190 ? -6 : 0, b); };
const table = (f, y0, len) => { const T = []; let x = 0, y = y0, w = 0, next = 0; const h = 0.01; while (x < len) { if (x >= next) { T.push([y, tan(f(w) * D), w]); next += E; } const b = f(w) * D; x += h * cos(b); y -= h * sin(b); w += h; } return T; };
const up = w => { const f = clamp((w - TAB) / (1.5 * R1 * 22.9 * D), 0, 1); return 11.1 + 22.9 * f * f * (3 - 2 * f); }, down = table(land, -LIP, 420), inrun = table(w => -up(w), 0, 150);   // inrun: x backwards from the edge
const pick = (T, x, i) => { const u = clamp(x / E, 0, T.length - 1.001), k = floor(u), f = u - k; return T[k][i] + (T[k + 1][i] - T[k][i]) * f; };
/** Height and slope (down is positive) at s meters past the edge, measured level. Behind the edge: the inrun, or with under = true the hill below it */
const height = (s, under) => s >= 0 ? pick(down, s, 0) : pick(inrun, -s, 0) - (under ? LIP - 0.9 * min(1, -s / 12) : 0), slope = s => s >= 0 ? pick(down, s, 1) : -pick(inrun, -s, 1), along = s => pick(down, max(0, s), 2), levelOf = w => { let a = 0, b = 400; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; along(m) < w ? a = m : b = m; } return a; };
const TOP = (() => { let s = 0; while (pick(inrun, s, 2) < RUN) s += 0.1; return s; })();
/** Flight. Set skier.wing = Hill.wing() and it is asked every step. angle: what the skis make with the wind (degrees). want: what the rider asks for. LAW: lift and drag grow with speed squared times area. FIT: how fast the rider can tip (up to 45 degrees a second). */
function wing() { const w = { angle: 0, want: 30, lift: 0, drag: 0, pitch: -11.1 * D, on: false };
  w.force = (s, v, h, rho) => { const V = hypot(...v), m = 80 / MASS; if (!s.air || s.x < X - 0.5) { w.on = false; w.pitch = atan2(s.vy, hypot(s.vx, s.vz)); w.angle = 0; const S = 0.65 - 0.45 * s.tuck; return [0.5 * AIR * S * V * m, 0, 0]; } w.on = true; const path = atan2(v[1], hypot(v[0], v[2])); if (w.hold !== undefined) w.want = clamp((w.hold - path) / D, 0, 60); w.angle += clamp(w.want - w.angle, -45 * h, 45 * h); w.pitch = path + w.angle * D; const [l, d] = areas(w.angle), g = hypot(v[0], v[2]) || 1e-6; w.lift = 0.5 * AIR * l * V * V; w.drag = 0.5 * AIR * d * V * V; const L = 0.5 * AIR * l * V * m; return [0.5 * AIR * d * V * m, L * g, -L * v[1] / g]; };   // the skier in skier.js weighs 80 kg, so the forces are scaled to the jumper's weight
  return w; }
const points = m => 60 + 1.8 * (m - KP);
/** The place: one hill, with trees beside it. Stands in for the mountain while you are there */
function ground(start = 0) {
  const L = Object.create(Land.prototype), soft = f => { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); }, flat = 400; const raw = (x, z) => { const s = x - X, a = abs(z - Z); let y = s < -TOP - 6 ? height(-TOP - 6, true) - 0.2 * (-TOP - 6 - s) * exp((s + TOP + 6) / 60) * -1 : height(s, true); if (a > HALF) y += soft((a - HALF) / 60) * (9 + 4 * Math.sin(s / 47 + (z < Z ? 0 : 2)) + 3 * Math.sin(a / 19)) + 1.2 * soft((a - HALF) / 3) * (s > 0 ? 1 : 0); return y; };
  Object.assign(L, { a: new Float32Array(4), x0: X - 1e5, z0: Z - 1e5, d: 2, w: 2, h: 2, blank: 'hill', endless: true, hill: true, moguls: null, stumps: [], runs: [], cells: new Map(), map: { buildings: [], roads: [], water: [], runs: [], boundary: [] }, groom: new Uint8Array(4).fill(255) }); L.trees = { n: 0, x: [], z: [], h: [] };
  const deck = (x, z) => x <= X && x > X - TOP - 6 && abs(z - Z) <= WIDE; L.raw = raw; L.bare = L.open = L.coarse = L.height = (x, z) => deck(x, z) ? height(x - X) : raw(x, z); L.inside = L.known = () => true; L.forest = () => 0; L.groomed = () => 1; L.grow = () => {};
  let r = 4711; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, T = L.trees; for (let i = 0; i < 1100; i++) { const x = X - TOP - 70 + 560 * rnd(), side = rnd() < 0.5 ? -1 : 1, z = Z + side * (HALF + 14 + 105 * rnd() ** 1.4), k = floor(x / 16) * 4096 + floor(z / 16); T.x.push(x); T.z.push(z); T.h.push(8 + 15 * rnd()); L.cells.has(k) ? L.cells.get(k).push(T.n) : L.cells.set(k, [T.n]); T.n++; }
  const K = L.park = new Park(L, 'none', { X0: X, Z0: Z, DIR: 0 }); K.raw = raw; K.lines = []; K.sites = []; K.start = () => ({ at: [X - (start || Hill.START), Z], dir: 0, v: 0.5 }); K.solid = () => null; K.find = () => null; K.ahead = () => null;
  K.touch = (x, y, z) => { const s = x - X, over = deck(x, z); if (!over && abs(z - Z) > HALF - 1) return null; const Y = over ? height(s) : height(s, true), m = slope(s), c = 1 / hypot(1, m), gap = (y - Y) * c; return { y: Y, n: [m * c, c, 0], gap }; };
  return L;
}
const Hill = { X, Z, SIZE, KP, TAB, LIP, RUN, SPEED, WIDE, HALF, TOP, MASS, AIR, PUSH, KICK: 1.33, SPRING: 5.2, START: 89.5, areas, height, slope, along, levelOf, wing, points, ground, meters: s => floor(2 * along(s)) / 2 };
if (node) module.exports = Hill; else root.Hill = Hill;
})(typeof self !== 'undefined' ? self : this);
