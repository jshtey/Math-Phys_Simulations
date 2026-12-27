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
const Field = { X, Z, HALF, LONG: 200, M, ground, speed, fall, START, SECOND }; if (node) module.exports = Field; else root.Field = Field;
})(typeof self !== 'undefined' ? self : this);
