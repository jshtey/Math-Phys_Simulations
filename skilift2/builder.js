/* Park builder: your own jumps and rails anywhere in the ski area. Builder.plan() turns {k, x, z, dir, as: other sizes} into a graded site for park.js, or says why it can't stand there. No drawing.
   LAWS      Landings: the same constant-fall-height shape as in the terrain park (park.js), solved again for the slope where you build.
   ESTIMATE  Speeds and sizes of the pieces, and how much snow a snowcat may move (DEEP). Trees in the way are cut, and come back when the piece goes.
   Global Builder, or require() in Node. */
(function (root) {
'use strict';
const P = typeof Park !== 'undefined' ? Park : require('./park.js'), { cos, sin, tan, asin, atan, atan2, sqrt, hypot, abs, min, max, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, DEEP = 4, MOST = 24, EDGE = 8;
const KINDS = {   // up: lip angle above level (degrees), v: least speed the landing is built for (m/s; on steep ground more: what a skier gets from 25 m above, and a tenth), h: fall height it feels like (m), R: takeoff radius (m), hw: half width (m)
  small: { name: 'Small jump', up: 2, v: 9, h: 0.5, R: 9, hw: 2.6, fall: 1.4 }, medium: { name: 'Medium jump', up: 6, v: 13, h: 0.65, R: 16, hw: 3, fall: 2, steep: 0.5 }, big: { name: 'Big jump', up: 9, v: 17, h: 0.8, R: 25, hw: 3.4, fall: 3, steep: 0.42 },
 /* mega: a park jump of about 100 ft, the largest usual size (Wikipedia, Terrain park). quarter: 24 ft; Mt. Hood Meadows had 18 ft ones (saminfo.com). hip: hip = side slope of the landing (24 degrees). Angles and radii ESTIMATED */
  mega: { name: 'Mega jump', up: 22, v: 19, h: 0.75, R: 34, raise: 4, hw: 5, fall: 5, steep: 0.36, deep: 7 }, hip: { name: 'Hip jump', up: 13, v: 12, h: 0.55, R: 18, hw: 4.5, fall: 5, hip: 0.445, steep: 0.4, deep: 5 }, quarter: { name: 'Quarter pipe', wall: true, foot: 14, R1: 12, R2: 4.2, hw: 12, fall: 3, steep: 0.3, deep: 5 },
  rail: { name: 'Rail', long: 12, w: 0.16, top: 0.45 }, box: { name: 'Box', long: 9, w: 0.5, top: 0.4 } };
/** Straight downhill at a spot, from the slope over 12 m */
function down(L, x, z) { const e = 6; return atan2(L.height(x, z - e) - L.height(x, z + e), L.height(x - e, z) - L.height(x + e, z)); }
/** The site for a piece whose lip (jump) or start (rail) is at x, z: {site} or {why, site?}. blocked(x, z): what stands there, or null. */
function plan(L, it, blocked) {
  const K = L.park, D = it.as ? { ...KINDS[it.k], ...it.as } : KINDS[it.k], dir = it.dir, c = cos(dir), s = sin(dir), slope = d => (K.raw(it.x - d * c, it.z - d * s) - K.raw(it.x + d * c, it.z + d * s)) / (2 * d);
  if (!L.inside(it.x, it.z, 80)) return { why: 'Too far out. Build inside the ski area' }; let m = slope(12); if (m < 0.06) return { why: 'Too flat here. Jumps need a slope' }; if (m > (D.steep || 0.62)) return { why: D.steep && m <= 0.62 ? 'Too steep for a ' + D.name.toLowerCase() + '. Try a smaller one' : 'Too steep here' };
  let o; for (let k = 0; k < 3; k++) { o = make(D, m, it); let n = 0, A = 0, B = 0, AB = 0, AA = 0; for (let q = 0; q <= o.len; q += 2) for (let t = -o.half; t <= o.half; t += o.half / 2) { const y = K.raw(...K.world(o, q, t)); n++; A += q; B += y; AB += q * y; AA += q * q; } const g = -(n * AB - A * B) / (n * AA - A * A); o.y0 = (B + g * A) / n; if (abs(g - m) < 0.002) { o.m = g; break; } m = clamp(g, 0.05, D.steep || 0.65); if (k === 2) { o = make(D, m, it); o.y0 = (B + m * A) / n; } }
  o.cb = 1 / hypot(1, o.m); o.own = it; if (o.m < 0.06) return { why: 'Too flat here. Jumps need a slope', site: o };
  let most = 0; for (let q = -EDGE; q <= o.len + EDGE; q += 2) for (let t = -o.half - EDGE; t <= o.half + EDGE; t += 2) { const [x, z] = K.world(o, q, t), inn = q >= 0 && q <= o.len && abs(t) <= o.half; if (!L.inside(x, z, 20)) return { why: 'Too far out. Build inside the ski area', site: o }; if (K.find(x, z)) return { why: K.find(x, z).o.own ? 'Too close to another piece' : 'The terrain park is in the way', site: o }; const b = blocked && blocked(x, z); if (b) return { why: 'In the way: ' + b, site: o }; if (inn) most = max(most, abs(K.raw(x, z) - K.bed(o, q))); }
  return most > (D.deep || DEEP) ? { why: 'Too bumpy here. That would move too much snow', site: o } : { site: o, moved: most };
}
function make(D, m, it) {
  const o = { m, dir: it.dir, c: cos(it.dir), s: sin(it.dir), edge: EDGE, J: [], rails: [], name: D.name }; let at;
  if (D.v) { const j = P.jump({ ...D, t: 0 }, it.v || max(D.v, 1.1 * P.coast(3, 25, m)), m); at = j.lip = j.long + 5; o.J = [j]; o.half = D.hw + D.fall + 1; o.len = j.lip + j.gap + 6; } else if (D.wall) { const W = o.wall = P.quarter(D, m); at = W.lip; o.half = W.hw + W.fall + 1; o.len = W.lip + W.deck + W.back + 3; } else { at = P.RIDE + 1; o.rails = [{ name: D.name, a: at, b: at + D.long, w: D.w, top: D.top, t: 0 }]; o.half = 3; o.len = at + D.long + 6; }
  o.at = at; o.x = it.x - at * o.c; o.z = it.z - at * o.s; return o;
}
/** Put a planned site on the mountain, or take it away again. Both return the box {i0, i1, j0, j1} of the 2 m grid that changed. */
function add(L, o) { const K = L.park, T = L.trees; K.sites.push(o); o.cut = []; for (let i = 0; i < T.n; i++) { const x = T.x[i], z = T.z[i]; if (abs(x - o.x) + abs(z - o.z) > 160) continue; const [q, t] = K.local(o, x, z); if (q > -14 && q < o.len + 10 && abs(t) < o.half + 4) { o.cut.push([i, x, z]); T.x[i] = T.z[i] = 1e7; } } return write(L, o, true); }
function remove(L, o) { const K = L.park, T = L.trees; K.sites.splice(K.sites.indexOf(o), 1); for (const [i, x, z] of o.cut) { T.x[i] = x; T.z[i] = z; } return write(L, o, false); }
function write(L, o, on) { const K = L.park, M = L.moguls; if (M) { if (on) o.flat = M.flatten(o.x + o.c * o.len / 2, o.z + o.s * o.len / 2, hypot(o.len, 2 * o.half) / 2 + EDGE + 2, (x, z) => { const [s, t] = K.local(o, x, z); return max(-s, s - o.len, abs(t) - o.half) / EDGE; }); else if (o.flat) M.restore(o.flat); } const r = o.len + 2 * EDGE + o.half, b = { i0: max(0, Math.floor((o.x - r - L.x0) / L.d)), i1: min(L.w - 1, Math.ceil((o.x + r - L.x0) / L.d)), j0: max(0, Math.floor((o.z - r - L.z0) / L.d)), j1: min(L.h - 1, Math.ceil((o.z + r - L.z0) / L.d)) }; for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) { const x = L.x0 + i * L.d, z = L.z0 + j * L.d, q = K.find(x, z); if (q ? q.o !== o : on) continue; const [s, t] = K.local(o, x, z), out = max(-s, s - o.len, abs(t) - o.half); if (out > EDGE) continue; const k = j * L.w + i; if (on) { L.a[k] = K.surface(o, s, t); if (out < EDGE - 2) L.pit[k] = 1; } else { L.a[k] = K.old[k]; L.pit[k] = 0; } } return b; }
const Builder = { KINDS, MOST, plan, add, remove, down }; if (typeof module === 'object' && module.exports) module.exports = Builder; else root.Builder = Builder;
})(typeof self !== 'undefined' ? self : this);
