/* handoff.js: hands height, water, rain and warmth from any land to any sim. No page code, no libraries.

     const land  = Handoff.land(source, { Router });          // a live Mountain, a saved one (Mountain.terrain(json)), or { nx, ny, cell, z, ... }
     const piece = Handoff.piece(land, { x, y, width: 800, height: 500, cell: 5 });

     const land  = Handoff.terrain(t, { Router });           // a land of Terrain Engine V1 (terrain/terrain.js), with its latitude and its season of rain
     const f     = land.sky(Eco);  f(day) = { sun, rain }    // factors on the ecosystem's usual day: sunlight for the latitude (Allen et al. 1998, FAO 56, eq. 21-25), rain by season. null for a land without a latitude

   UNITS, always: meters, m3 a year, meters of rain a year, degrees C. Heights are above the sea, which stands at 0.
   A map runs row by row from the north-west corner, x east and y south. Point i of a map stands at (i % nx) * cell, (i / nx | 0) * cell.

   land   nx, ny, cell, year
          ground    height of what you stand on: rock, loose rock and ice           ice    how much of that is ice
          water     depth of standing water now (sea too)                            level  height at which water here would run over
          body      which water a point lies in: -1 none, -2 the sea, else a lake, named by its last point before the spill
          to        the point its water goes to (itself: off the map)                order  every point, from the river mouths up
          upstream  how many points drain through it                                 flow   m3 of water a year through it
          rain      m a year           temp   C at sea level, yearly mean            lapse  C lost per m      swing  half of summer minus winter, C
          warmth(i) yearly mean at a point
   piece  the same for a finer window, with ONE EXTRA CELL ALL ROUND. gx = nx + 2, gy = ny + 2 are the sizes of its maps, and cell (i, j) of the window
          is at (j + 1) * gx + i + 1. ground, ice, level (NaN where there is no water body), body, rain, warmth. left, top: the land's point under cell (0, 0).

   HOW THE FINER WINDOW IS MADE. Straight lines between the points of the land (bilinear). No detail is invented.
   Two rules keep the water right:
     1. A cell is in a lake if one of the four land points around it is, and its ground is under that lake's level. Land points that touch a lake
        without being in it stand at its level or higher, so with straight lines between them a lake can never leak in the finer map.
     2. On the slanting steps of a river the straight lines put a low dam between two river points. The river's own line, from the water
        level at one point to that at the next, is cut through it, one cell wide. SIMPLIFIED: only where at least RIVER points drain, or a lake spills.
   For rule 2 the window has to start on a land point, so it snaps to them, and land.cell must be a whole number of cells. */
(function (root) {
'use strict';
const RIVER = 10;      // CHOSEN: how many land points must drain through a point before its path is cut into the finer map

/* Where water goes on any rectangular map, with the engine's own Router, which wants a square. The rest of the square lies far below,
   so the map's own border is where water leaves, as on a square map. Returns level, to, order and count with the map's own numbers. */
function route(s, nx, ny, cell, Router, wall) {
  const N = nx * ny;
  if (nx === ny) { const r = new Router(nx, cell, wall); r.run(s); return { level: r.level, to: r.to, order: r.order.slice(0, r.count) }; }
  const n = Math.max(nx, ny), S = new Float32Array(n * n).fill(-1e9), r = new Router(n, cell); for (let i = 0; i < N; i++) S[(i / nx | 0) * n + i % nx] = s[i]; r.run(S);
  const level = new Float32Array(N), to = new Int32Array(N), order = new Int32Array(N); let k = 0; const own = q => q % n < nx && (q / n | 0) < ny ? (q / n | 0) * nx + q % n : -1;
  for (let c = 0; c < r.count; c++) { const q = r.order[c], i = own(q); if (i < 0) continue; const t = own(r.to[q]), x = i % nx, y = i / nx | 0; order[k++] = i; level[i] = r.level[q]; to[i] = t < 0 || x === 0 || y === 0 || x === nx - 1 || y === ny - 1 ? i : t; }
  return { level, to, order: order.slice(0, k) };
}
// Water that touches at one level is one lake, whatever way it drains, as in Mountain.drain
function bodies(level, ground, order, nx, ny) {
  const body = new Int32Array(nx * ny).fill(-1), todo = [];
  for (const a of order) { if (body[a] !== -1 || !(level[a] - ground[a] > 0.01)) continue; const id = level[a] <= 0 ? -2 : a; body[a] = id; todo.push(a);
    while (todo.length) { const i = todo.pop(), x = i % nx, y = i / nx | 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const X = x + p, Y = y + q, j = Y * nx + X; if (X < 0 || Y < 0 || X >= nx || Y >= ny || body[j] !== -1 || level[j] !== level[i] || !(level[j] - ground[j] > 0.01)) continue; body[j] = id; todo.push(j); } } }
  return body;
}
function land(m, o) {
  o = o || {}; const live = !!m.router && !!m.drain, nx = m.nx || m.n, ny = m.ny || m.n, N = nx * ny, cell = m.cell;
  if (!(nx > 1 && ny > 1 && cell > 0 && m.z && m.z.length === N)) throw new Error('A land needs nx, ny (or n), cell and z');
  if (live) m.drain();                       // rivers and lakes as they are now, not as they were before the last step moved the ground
  const ice = m.ice ? Float32Array.from(m.ice) : new Float32Array(N), ground = Float32Array.from(m.z, (v, i) => v + ice[i]);
  const r = live ? { level: m.router.level.slice(), to: m.router.to.slice(), order: m.router.order.slice(0, m.router.count) } : route(ground, nx, ny, cell, o.Router, m.wall), { level, to, order } = r;
  const body = bodies(level, ground, order, nx, ny), depth = m.lake || m.h, water = Float32Array.from(ground, (v, i) => depth ? depth[i] : Math.max(0, level[i] - v));
  const even = o.rain === undefined ? 1 : o.rain, fall = m.rainfall || m.rain, rain = fall && fall.length === N ? Float32Array.from(fall) : new Float32Array(N).fill(typeof fall === 'number' ? fall : even);
  const upstream = new Float32Array(N).fill(1), flow = new Float32Array(N), sum = Float64Array.from(rain, v => v * cell * cell);
  for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; if (to[i] !== i) { upstream[to[i]] += upstream[i]; sum[to[i]] += sum[i]; } }
  if (m.flow && m.flow.length === N) flow.set(m.flow); else flow.set(sum);
  const pick = (a, b, c) => a !== undefined ? a : b !== undefined ? b : c, temp = pick(o.temp, m.temp, 12), lapse = pick(o.lapse, m.lapse, m.c ? m.c.lapse : 0.0065), swing = pick(o.swing, m.swing, m.c ? m.c.season : 8);
  return { nx, ny, cell, year: m.year || 0, latitude: o.latitude, rainSeason: o.rainSeason || 0, ground, ice, water, level, body, to, order, upstream, flow, rain, temp, lapse, swing, warmth: i => temp - lapse * ground[i], sky(Eco) { return sky(this, Eco); } };
}
/* Terrain Engine V1 (terrain/terrain.js) as a land. Its heights are counted from the low edge of the map, which stands p.base m above the sea; here all heights are above the sea.
   Its lakes, ice, rain and rivers are taken as they are. On an inland map water is routed again, because below 0 m the routing would see a sea. */
function terrain(t, o) {
  const { m, p, climate } = t, extra = { temp: climate.sea, lapse: climate.c.lapse, swing: climate.swing, latitude: p.latitude, rainSeason: p.rainSeason };
  if (!(p.base > 0)) return land(m, extra);
  t.look(); return land({ n: t.n, cell: t.cell, z: Float32Array.from(t.z, v => v + p.base), ice: t.ice, rainfall: t.rainfall, flow: t.flow, wall: m.wall, year: t.year }, Object.assign({ Router: o.Router }, extra));
}
/* What the time of year does to light and rain, as factors on the ecosystem's own: { sun, rain } for a day. Null for a land without a latitude, which keeps the ecosystem's 45 degrees and even rain.
   LAW: sunlight by latitude and day, FAO-56 equations 21 to 25, the ones the ecosystem uses. South of the equator the same year, half a year off, so summer stays in July.
   The course of the rain is Terrain Engine V1's (climate.js: 1 + 1.6 rainSeason x cosine, never below 0), brought to a mean of 1. */
function sky(L, Eco) {
  if (L.latitude === undefined || L.latitude === null) return null; const lat = Math.abs(L.latitude) * Math.PI / 180, Y = 365, sun = new Float64Array(Y), rain = new Float64Array(Y); let sum = 0;
  for (let d = 0; d < Y; d++) { const a = 2 * Math.PI * d / Y, dr = 1 + 0.033 * Math.cos(a), dec = 0.409 * Math.sin(a - 1.39), ws = Math.acos(Math.max(-1, Math.min(1, -Math.tan(lat) * Math.tan(dec)))), all = 0.75 * 1440 / Math.PI * 0.082 * dr * (ws * Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.sin(ws)); sun[d] = Math.max(0, all) / Eco.clearSun(d); sum += rain[d] = Math.max(0, 1 - 1.6 * (L.rainSeason || 0) * Math.cos(2 * Math.PI * (d - 14) / Y)); }
  for (let d = 0; d < Y; d++) rain[d] *= Y / sum; return day => { const d = (Math.floor(day) % Y + Y) % Y; return { sun: sun[d], rain: rain[d] }; };
}
// The nearest place where a window of this size fits. The outermost two rows of the land are left out: a mountain's outer ring is not land
function fit(L, o) {
  const f = Math.round(L.cell / o.cell), w = Math.round(o.width / L.cell), h = Math.round(o.height / L.cell); if (Math.abs(f * o.cell - L.cell) > 1e-9) throw new Error('The land\'s cell must be a whole number of cells');
  const left = Math.max(2, Math.min(L.nx - 2 - w - 1, Math.round(o.x / L.cell))), top = Math.max(2, Math.min(L.ny - 2 - h - 1, Math.round(o.y / L.cell))); if (left + w > L.nx - 2 || top + h > L.ny - 2) throw new Error('The window does not fit on the land');
  return { left, top, w, h, f };
}
function piece(L, o) {
  const { left, top, w, h, f } = fit(L, o), nx = w * f, ny = h * f, gx = nx + 2, gy = ny + 2, N = gx * gy, F = () => new Float32Array(N), ground = F(), ice = F(), rain = F(), warmth = F(), level = F().fill(NaN), body = new Int32Array(N).fill(-1);
  for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) { const u = left + i / f, v = top + j / f, a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b, p = b * L.nx + a, c = (j + 1) * gx + i + 1;
    const get = m => { const q = m[p] * (1 - s) + (s ? m[p + 1] * s : 0); return t ? q * (1 - t) + (m[p + L.nx] * (1 - s) + (s ? m[p + L.nx + 1] * s : 0)) * t : q; };
    ground[c] = get(L.ground); ice[c] = get(L.ice); rain[c] = get(L.rain); }
  // Rule 2: rivers cut through the dams that straight lines make. cut remembers where each river leaves the window, and to which point of the land
  const leaves = new Map(), at = (X, Y) => X >= -1 && Y >= -1 && X <= nx && Y <= ny ? (Y + 1) * gx + X + 1 : -1, inside = p => { const x = p % L.nx, y = p / L.nx | 0; return x >= left && x < left + w && y >= top && y < top + h; };
  for (let y = top - 1; y <= top + h; y++) for (let x = left - 1; x <= left + w; x++) { const a = y * L.nx + x, r = L.to[a]; if (r === a || !(L.upstream[a] >= RIVER || L.body[a] >= 0)) continue;
    const dx = r % L.nx - x, dy = (r / L.nx | 0) - y, from = Math.max(L.level[a], L.ground[a]), till = Math.max(L.level[r], L.ground[r]); let last = -1;
    for (let k = 0; k <= f; k++) { const X = (x - left) * f + k * dx, Y = (y - top) * f + k * dy, c = at(X, Y); if (c < 0) continue; ground[c] = Math.min(ground[c], from + (till - from) * k / f); if (last >= 0 && (X < 0 || Y < 0 || X === nx || Y === ny) && !inside(r)) leaves.set(c, r); if (X >= 0 && Y >= 0 && X < nx && Y < ny) last = c; } }
  // Rule 1: which lake, or the sea, each cell lies in
  for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) { const u = left + i / f, v = top + j / f, a = Math.floor(u), b = Math.floor(v), c = (j + 1) * gx + i + 1; warmth[c] = L.temp - L.lapse * ground[c];
    for (let q = 0; q <= (v > b ? 1 : 0); q++) for (let p = 0; p <= (u > a ? 1 : 0); p++) { const k = (b + q) * L.nx + a + p; if (L.body[k] !== -1 && ground[c] < L.level[k]) { body[c] = L.body[k]; level[c] = L.level[k]; } } }
  return { nx, ny, gx, gy, cell: o.cell, f, left, top, w, h, x: left * L.cell, y: top * L.cell, year: L.year, ground, ice, rain, warmth, level, body, leaves, inside, temp: L.temp, lapse: L.lapse, swing: L.swing };
}
const Handoff = { land, terrain, sky, piece, fit, route, bodies, RIVER };
if (typeof module !== 'undefined' && module.exports) module.exports = Handoff; else root.Handoff = Handoff;
})(typeof self !== 'undefined' ? self : this);
