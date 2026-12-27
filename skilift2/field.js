/* A snowfield of its own, away from the mountain: the blank place to build in, and the long practice park. No drawing. Global Field, or require() in Node.
   Made up: the shape of the hills and the slope, 13 degrees, a usual slope for a terrain park. The steep starts give speed the honest way: you start higher and gravity does the rest. */
(function (root) {
'use strict';
const node = typeof module === 'object' && module.exports, Land = node ? require('./land.js') : root.Land, Park = node ? require('./park.js') : root.Park, Builder = node ? require('./builder.js') : root.Builder;
const { exp, min, max, abs, floor } = Math, soft = f => { f = min(1, max(0, f)); return f * f * (3 - 2 * f); }, X = 9000, Z = 9000, HALF = 40, M = 0.235;
const HILLS = [[30, -92, 15, 24], [36, 96, 19, 27], [112, -98, 21, 28], [118, 92, 15, 23], [190, -90, 12, 22], [186, 98, 17, 26], [-34, 0, 5, 16]], MORE = [[320, -100, 18, 27], [330, 104, 14, 25], [430, 108, 20, 29], [460, -110, 16, 26], [570, 112, 17, 27], [600, -108, 20, 28], [710, 110, 14, 24], [730, -106, 17, 27], [840, 108, 19, 27], [870, -108, 14, 25], [960, 110, 16, 26], [980, -106, 14, 25]];
/* The practice park from the top: slopes and where they end (m). A steep start, three lines and rails, the halfpipe, a second steep start, then the big pieces. */
const STEPS = [[-46, 0.03], [-6, 0.45], [506, M], [615, 0.48], [1025, M], [1e9, 0]], SOFT = 14, START = -40, SECOND = 516;
const tilt = s => { let i = 0; while (s > STEPS[i][0] + SOFT / 2) i++; const e = STEPS[i][0], a = STEPS[i][1]; return s > e - SOFT / 2 && i + 1 < STEPS.length ? a + (STEPS[i + 1][1] - a) * soft((s - e) / SOFT + 0.5) : a; };
let table = null; const fall = s => { if (!table) { table = [0]; for (let i = 1; i < 2400; i++) table.push(table[i - 1] + 0.5 * tilt(-150 + i / 2 - 0.25)); } const u = min(2398, max(0, (s + 150) * 2)), i = floor(u); return table[i] + (table[i + 1] - table[i]) * (u - i) - table[300]; };
/** Speed of a skier who starts at s0 and coasts to s, standing up */
function speed(s0, s, v = 3) { for (let q = s0; q < s; q += 1) v = Park.coast(v, min(1, s - q), tilt(q + 0.5)); return v; }
/* The big pieces below the halfpipe: [kind, how far down the lip or start is, how far right, the speed at the lip the landing is built for: a full tuck from the start] */
const PIECES = [['mega', 698, 0, 28], ['big', 875, 0, 29], ['hip', 695, -40, 24], ['quarter', 890, -40], ['rail', 675, 40], ['box', 725, 40], ['rail', 770, 40], ['box', 820, 40]];
function ground(plan) {
  const L = Object.create(Land.prototype), d = 2, long = plan === 'practice', w = long ? 600 : 256, h = long ? 221 : 181, a = new Float32Array(w * h), end = 215, x0 = X - 90, z0 = Z - (h - 1) * d / 2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = x0 + i * d - X, t = z0 + j * d - Z; let y = 1000 - (long ? fall(s) : M * (s < -10 ? -10 : s < end ? s : end + 30 * (1 - exp(-(s - end) / 30)))); for (const [u, v, H, R] of long ? HILLS.slice(0, 6).concat(MORE) : HILLS) y += H * exp(-((s - u) ** 2 + (t - v - (long ? 20 * Math.sign(v) : 0)) ** 2) / (2 * R * R)) * (u < 0 ? 1 : soft((abs(t) - (long ? 62 : HALF) - 4) / 26)); a[j * w + i] = y; }
  Object.assign(L, { a, x0, z0, d, w, h, blank: plan, moguls: null, stumps: [], runs: [], trees: { n: 0, x: [], z: [], h: [] }, cells: new Map(), map: { buildings: [], roads: [], water: [], runs: [], boundary: [] }, groom: new Uint8Array(w * h).fill(255) });
  L.open = (x, z) => L.height(min(x0 + (w - 1) * d - 0.02, max(x0, x)), min(z0 + (h - 1) * d - 0.02, max(z0, z))); L.known = () => true; L.forest = () => 0; L.coarse = (x, z) => L.open(x, z);
  L.park = new Park(L, long ? 'practice' : 'none', { X0: X, Z0: Z, DIR: 0, from: START, v0: long ? speed(START, 6) : 3 });
  if (long) { for (const o of L.park.sites) o.far = 60; const K = L.park, S = {}; for (const [k, s, t, more] of PIECES) { const q = Builder.plan(L, { k, x: X + s, z: Z + t, dir: 0, v: more }); if (!q.why) { Builder.add(L, q.site); S[k] = S[k] || q.site; q.site.own = null; q.site.far = 180; } else L.why = (L.why || []).concat(k + ' ' + q.why); }
    const line = (k, name, o, t, s) => o && K.lines.push({ k, name, o, s: s - (o.x - X), t: t - (o.z - Z), sign: 0 }); line('mega', 'Mega jump', S.mega, 0, SECOND); line('hip', 'Hip jump', S.hip, -40, 561); line('quarter', 'Quarter pipe', S.quarter, -40, 813); line('rails2', 'Rail garden', S.rail, 40, 627); }
  return L;
}
/* Two worlds without an end: 'pipes' and 'jumps'. The hill is a formula, so it goes on forever; what stands on it is made ahead of you and always comes out the same for the same seed.
   MEASURED  Superpipe: walls 22 ft (6.7 m), 19 to 22 m wide, 17 to 18 degrees steep (PyeongChang 2018 figures, quoted by Bustle; I could not read the ski federation's own paper).
   ESTIMATE  Wall angle 88 degrees, jump sizes and distances, the hill of 10 degrees for the jumps, the side hills. Landings are solved (park.js) for any speed up to V: a full tuck on this hill settles at 31 m/s. */
const V = 31, JUMPS = [{ name: 'Small jump', up: 3, h: 0.7, R: 32, hw: 6, fall: 6 }, { name: 'Medium jump', up: 7, h: 0.9, R: 40, hw: 6.5, fall: 8 }, { name: 'Big jump', up: 12, h: 1.05, R: 46, hw: 7, fall: 10 }, { name: 'Mega jump', up: 18, h: 1.05, R: 52, raise: 4, hw: 7.5, fall: 13 }];
function endless(kind, seed = 7) {
  const L = Object.create(Land.prototype), pipe = kind === 'pipes', m = pipe ? 0.315 : 0.176, STEEP = 0.45, EDGE = 34, drop = s => { if (s < -120) s = -120; if (s >= 7) return m * s; if (s <= -7) return m * 7 - 7 * (STEEP + m) + STEEP * (s + 7); const u = (s + 7) / 14; return m * 7 - 7 * (STEEP + m) + 14 * (STEEP * u + (m - STEEP) * (u ** 3 - u ** 4 / 2)); };
  const raw = (x, z) => { const s = x - X, t = z - Z, a = abs(t), y = 1000 - drop(s); if (a <= EDGE) return y; const k = t < 0 ? 1 : 2.4; return y + soft((a - EDGE) / 55) * (17 + 7 * Math.sin(s / 83 + k) + 5 * Math.sin(s / 37 + 2 * k) + 3 * Math.sin(a / 21 + k)); };
  Object.assign(L, { a: new Float32Array(4).fill(1000), x0: X - 1e5, z0: Z - 1e5, d: 2, w: 2, h: 2, blank: kind, endless: true, kind, m, EDGE, moguls: null, stumps: [], runs: [], trees: { n: 0, x: [], z: [], h: [] }, cells: new Map(), map: { buildings: [], roads: [], water: [], runs: [], boundary: [] }, groom: new Uint8Array(4).fill(255) });
  L.bare = L.open = L.coarse = L.height = raw; L.inside = L.known = () => true; L.forest = () => 0; L.groomed = () => 1; const K = L.park = new Park(L, 'none', { X0: X, Z0: Z, DIR: 0 }); K.raw = raw; L.trees = { n: 0, x: [], z: [], h: [] };
  const dice = r => () => (r = r * 16807 % 2147483647) / 2147483647, rnd = dice(seed * 7919), tree = dice(seed * 104729); const all = L.all = []; let end = 45, wood = -100, was = -1;
  const base = (name, s, len, half) => ({ name, x: X + s, z: Z, dir: 0, c: 1, s: 0, y0: raw(X + s, Z), m, cb: 1 / Math.hypot(1, m), half, len, J: [], rails: [], edge: 8, at0: s, far: 260 });
  if (pipe) { const p = K.pipe = base('Halfpipe', 8, 1e7, 27); p.H = 6.7; p.end = 88 * Math.PI / 180; p.R = p.H / (1 - Math.cos(p.end)); p.lip = 10; p.flat = p.lip - p.R * Math.sin(p.end); p.deck = 13; p.from = 46; p.to = 9e6; p.fade = 42; all.push(p); }
  const jump = () => { let i; do i = floor(rnd() * JUMPS.length); while (i === was || all.length < 2 && i > 1); was = i; const j = Park.jump({ ...JUMPS[i], t: 0 }, V, m), o = base(JUMPS[i].name, end, 0, j.hw + j.fall + 1); j.lip = j.long + 5; o.J = [j]; o.len = j.lip + j.gap + 6; all.push(o); end += o.len + 22 + 30 * rnd(); };
  /** Make the hill up to 950 m past s and let the park know what is near. Call it as you go */
  L.grow = s => { while (!pipe && end < s + 950) jump(); while (wood < s + 1000) { const x = X + wood + 12 * tree(), side = tree() < 0.5 ? -1 : 1, z = Z + side * (EDGE + 9 + 70 * tree() ** 1.5), T = L.trees, k = floor(x / 16) * 4096 + floor(z / 16); T.x.push(x); T.z.push(z); T.h.push(7 + 14 * tree()); L.cells.has(k) ? L.cells.get(k).push(T.n) : L.cells.set(k, [T.n]); T.n++; wood += 1.6; } K.sites = all.filter(o => o.at0 < s + 700 && o.at0 + o.len > s - 300); };
  const on = (x, z) => { const q = K.find(x, z); return q ? K.surface(q.o, q.s, q.t) : raw(x, z); }; L.bare = L.height = on;
  const start = K.start; K.start = k => { L.grow(0); return start.call(K, k); }; K.lines = pipe ? [] : [{ k: 'jumps', name: 'Endless jumps', o: { ...base('start', -60, 1, 1) }, s: 0, t: 0, sign: 0 }]; L.grow(0); return L;
}
const Field = { X, Z, HALF, LONG: 200, M, ground, endless, V, speed, fall, START, SECOND }; if (node) module.exports = Field; else root.Field = Field;
})(typeof self !== 'undefined' ? self : this);
