/* daywater.js: rivers and lakes from day to day, on a window of a larger land. No page code, no libraries.

     const d = new DayWater(land, piece, { Router, evaporation, bucket, ... });     // land and piece from handoff.js
     d.day(water, air);            // water: mm in each cell of the window, soil water and standing water together. Changed in place
     d.deep                        // mm of water you would stand in: lake, sea, pond or river
     d.flow                        // m3 of water through each cell that day
     d.lakes                       // the lakes that go on outside the window: level, spill, volume, out
     d.held()                      // m3 kept outside the window: soil and snow upstream, the rest of the lakes, water on its way back in

   ONE DAY. Water that the soil cannot hold goes downhill along the paths of the engine's Router, from the top cells down. Dry soil on the way
   takes it up first. A hollow keeps it until it is full to its spill point; the rest goes on. So a lake has a depth, falls in a dry month,
   and runs over in a wet one. All of a day's water arrives the same day: 800 m is minutes to hours for a stream.
   Outside the window the land is taken in strips of height, each a bucket of soil with the same laws for rain, snow, melt and drying as the
   ecosystem's cells. A lake that reaches outside is one lake with one level: its floor is the window's cells plus the land's points outside.

   Solved: every m3 is accounted for (books). The level of a lake is the one that holds exactly its water.
   Fits: the width of rivers, 4 m x the root of the flow in m3/s. The power 1/2 is Leopold & Maddock's (1953) for rivers that differ in size, quoted from memory
     and not checked in the paper; the 4 is CHOSEN. Their depth: Manning's formula for a wide bed, roughness 0.035 as in the engine.
   Simplified: no ground water. One path for all water of a cell. A half empty lake with two hollows has one level in both; the exact way is
     Fill-Spill-Merge (Barnes, Callaghan & Wickert 2021), worth it once the ground has detail finer than the land's points. Lakes further upstream count as land.
     Water that leaves the window and comes back in, or leaves a lake that reaches outside, takes one day. Water in rivers is not stored. */
(function (root) {
'use strict';
const BAND = 100, WIDTH = 4, ROUGH = 0.035, SEEN = 0.005, DAY = 86400;     // strips of height, m (choice); river width; Manning; the least flow that counts as a stream, m3/s (choice)

// The floor of a lake: from a volume to a level and back. Exact for flat cells
class Floor {
  constructor(bed, area) { const o = Array.from(bed.keys()).sort((p, q) => bed[p] - bed[q]), n = o.length; this.bed = Float64Array.from(o, i => bed[i]); this.sumA = new Float64Array(n + 1); this.sumV = new Float64Array(n + 1);
    for (let k = 0; k < n; k++) { this.sumA[k + 1] = this.sumA[k] + area[o[k]]; this.sumV[k + 1] = this.sumV[k] + (k ? (this.bed[k] - this.bed[k - 1]) * this.sumA[k] : 0); } }   // sumV[k + 1]: water when it just reaches floor k
  volume(h) { let a = 0, b = this.bed.length; while (a < b) { const m = (a + b) >> 1; if (this.bed[m] < h) a = m + 1; else b = m; } return a ? this.sumV[a] + (h - this.bed[a - 1]) * this.sumA[a] : 0; }
  level(v) { if (!(v > 0)) return this.bed[0]; let a = 1, b = this.bed.length; while (a < b) { const m = (a + b + 1) >> 1; if (this.sumV[m] <= v) a = m; else b = m - 1; } return this.bed[a - 1] + (v - this.sumV[a]) / this.sumA[a]; }
}

class DayWater {
  constructor(L, P, laws) {
    const { nx, ny, gx, gy, cell } = P, n = this.n = Math.max(gx, gy), M = n * n; Object.assign(this, { L, P, laws, a: cell * cell });
    // The window with its extra ring in a square. Beyond it the ground lies far below, so water leaves at the ring. Where the ring is in a lake or the sea it stands at that level
    const s = this.s = new Float32Array(M).fill(-1e9), body = this.body = new Int32Array(M).fill(-1), ring = this.ring = new Uint8Array(M); this.inner = new Int32Array(nx * ny); this.outer = new Int32Array(M).fill(-1);
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) { const c = j * gx + i, q = j * n + i, edge = i === 0 || j === 0 || i === gx - 1 || j === gy - 1; body[q] = P.body[c]; s[q] = edge && P.body[c] !== -1 ? P.level[c] : P.ground[c]; if (edge) { ring[q] = 1; this.outer[q] = c; } else { const k = (j - 1) * nx + i - 1; this.inner[k] = q; } }
    const r = this.router = new laws.Router(n, cell); r.run(s); this.order = r.order.slice(0, r.count).filter(q => q % n < gx && (q / n | 0) < gy && !ring[q]).reverse();        // from the tops down
    this.own = new Int32Array(M).fill(-1); this.inner.forEach((q, k) => { this.own[q] = k; });
    this.water = new Float64Array(M); this.come = new Float64Array(M); this.flow = new Float64Array(nx * ny); this.deep = new Float64Array(nx * ny); this.stream = new Float64Array(nx * ny); this.wait = new Float64Array(M);
    this.books = { rain: 0, dry: 0, out: 0, into: 0, from: 0 };            // m3. Outside the window: rain and snow, drying, what left for good. Then what crossed into the window and out of it
    this.findLakes(); this.findUpstream(); this.findExits(); this.findPonds(); this.findOutlets(); this.cutLoops(); this.fall = this.slopes();
  }
  // Lakes that reach outside the window
  findLakes() { const { L, P, body, ring, inner, a } = this, ids = new Set(), here = new Set(); for (let q = 0; q < body.length; q++) if (body[q] >= 0) (ring[q] ? ids : here).add(body[q]);
    for (let i = 0; i < L.body.length; i++) if (here.has(L.body[i]) && !P.inside(i)) ids.add(L.body[i]);
    this.lakes = [...ids].map(id => ({ id, bed: [], area: [], cells: [], off: [], rainOff: 0, spill: L.level[id] })); this.of = new Map(this.lakes.map(l => [l.id, l]));
    for (let k = 0; k < inner.length; k++) { const l = this.of.get(body[inner[k]]); if (l) { l.cells.push(k); l.bed.push(this.s[inner[k]]); l.area.push(a); } }
    let now = new Map(); for (let i = 0; i < L.body.length; i++) { const l = this.of.get(L.body[i]); if (!l) continue; if (L.water[i] > 0) now.set(l, Math.max(now.has(l) ? now.get(l) : -1e9, L.ground[i] + L.water[i])); const part = this.outside(i) * L.cell * L.cell; if (part > 0) { l.bed.push(L.ground[i]); l.area.push(part); l.off.push({ bed: L.ground[i], area: part, rain: L.rain[i], z: L.ground[i] }); l.rainOff += part * L.rain[i]; } }
    for (const l of this.lakes) { l.floor = new Floor(l.bed, l.area); l.offFloor = l.off.length ? new Floor(l.off.map(p => p.bed), l.off.map(p => p.area)) : null; l.full = l.floor.volume(l.spill); l.level = Math.min(l.spill, now.has(l) ? now.get(l) : -1e9); l.volume = l.floor.volume(l.level); l.in = 0; l.out = 0; l.offVolume = l.offFloor ? l.offFloor.volume(l.level) : 0; delete l.bed; delete l.area; } }
  // Share of a land point's square that lies outside the window
  outside(i) { const { L, P } = this, c = L.cell, x = i % L.nx * c, y = (i / L.nx | 0) * c, x0 = P.x - P.cell / 2, y0 = P.y - P.cell / 2, w = Math.min(x + c / 2, x0 + P.nx * P.cell) - Math.max(x - c / 2, x0), h = Math.min(y + c / 2, y0 + P.ny * P.cell) - Math.max(y - c / 2, y0); return w > 0 && h > 0 ? 1 - w * h / (c * c) : 1; }
  gridOf(p) { const { L, P, n } = this; return ((p / L.nx | 0) - P.top) * P.f * n + n + (p % L.nx - P.left) * P.f + 1; }        // the window's cell on a land point
  // Where the water of every point outside goes: a cell of the window, a lake (-2 - its number), or away (-1). Then the strips of height for each
  findUpstream() { const { L, P, n } = this, goes = this.goes = new Int32Array(L.to.length).fill(-1), f = P.f, num = new Map(this.lakes.map((l, k) => [l.id, k]));
    const start = (i, r) => { const dx = r % L.nx - i % L.nx, dy = (r / L.nx | 0) - (i / L.nx | 0), X = (i % L.nx - P.left) * f, Y = ((i / L.nx | 0) - P.top) * f; for (let k = 0; k <= f; k++) { const x = X + k * dx, y = Y + k * dy; if (x >= 0 && y >= 0 && x < P.nx && y < P.ny) return (y + 1) * n + x + 1; } return -1; };
    const sets = new Map(); for (const i of L.order) { const r = L.to[i], k = num.get(L.body[i]);
      goes[i] = k !== undefined ? -2 - k : L.body[i] === -2 ? -1 : P.inside(i) ? this.gridOf(i) : r === i ? -1 : P.inside(r) ? start(i, r) : goes[r];
      const part = this.outside(i); if (goes[i] === -1 || k !== undefined || part <= 0) continue; const key = goes[i] + ':' + Math.floor(L.ground[i] / BAND); let s = sets.get(key); if (!s) sets.set(key, s = { to: goes[i], area: 0, z: 0, rain: 0, water: 0.7 * this.laws.bucket, snow: 0 }); const A = part * L.cell * L.cell; s.area += A; s.z += A * L.ground[i]; s.rain += A * L.rain[i]; }
    this.strips = [...sets.values()]; for (const s of this.strips) { s.z /= s.area; s.rain /= s.area; }
    this.num = num; }
  // Water that leaves over the ring follows the land's own rivers from the nearest point outside: away, into a lake, or back into the window
  findExits() { const { L, P, n, ring, body } = this, exit = this.exit = new Int32Array(n * n).fill(-1), num = new Map(this.lakes.map((l, k) => [l.id, k]));
    for (let q = 0; q < ring.length; q++) { if (!ring[q]) continue; if (body[q] === -2) { exit[q] = -1; continue; } if (body[q] >= 0) { exit[q] = -2 - num.get(body[q]); continue; }
      const c = this.outer[q], x = c % P.gx - 1, y = (c / P.gx | 0) - 1; let p = P.leaves.get(c); if (p === undefined) { const u = x < 0 ? -1 : x >= P.nx ? P.w : Math.min(P.w - 1, Math.round(x / P.f)), v = y < 0 ? -1 : y >= P.ny ? P.h : Math.min(P.h - 1, Math.round(y / P.f)); p = (P.top + v) * L.nx + P.left + u; } exit[q] = this.goes[p]; } }
  // Hollows inside the window: the lakes that fit in it, and dents of the finer map. The first cell in the Router's order is where they spill
  findPonds() { const { n, s, ring, router, body } = this, { level, to, order, count } = router, mark = this.mark = new Int32Array(n * n).fill(-1), todo = []; this.ponds = new Map(); 
    for (let k = 0; k < count; k++) { const r = order[k]; if (this.own[r] < 0 || mark[r] !== -1 || !(level[r] - s[r] > 0.001) || body[r] === -2 || this.of.has(body[r])) continue; const cells = []; todo.push(r); mark[r] = r;
      while (todo.length) { const i = todo.pop(); cells.push(i); for (const d of router.step8) { const j = i + d; if (this.own[j] < 0 || mark[j] !== -1 || level[j] !== level[i] || !(level[j] - s[j] > 0.001) || body[j] === -2 || this.of.has(body[j])) continue; mark[j] = r; todo.push(j); } }
      cells.sort((p, q) => s[p] - s[q]); const floor = new Floor(cells.map(i => s[i]), cells.map(() => this.a)); this.ponds.set(r, { cells, floor, full: floor.volume(level[r]), spill: level[r], level: s[cells[0]], out: 0, named: body[r] >= 0 }); } }
  // Where water from here gets to within the day: the ring's exit, a lake (-2 - its number) or the sea (-1). cut() closes that way
  next(v) { const { ring, exit, body, router, mark, lakes, num } = this; if (v <= -2) { const l = lakes[-2 - v]; return { to: l.to, cut: () => { l.to = -1; } }; }
    for (let q = v; ;) { if (ring[q]) return { to: exit[q], cut: () => { exit[q] = -1; } }; if (body[q] === -2) return { to: -1 }; if (this.of.has(body[q])) return { to: -2 - num.get(body[q]) }; if (mark[q] >= 0) q = mark[q]; const t = router.to[q]; if (t === q) return { to: -1 }; q = t; } }
  // A lake's outlet: along the land's own river from the spill point, the first cell of the window from which water does not run straight back into the lake.
  // (Silt can fill the last points of a lake to a centimeter under its level, so the spill point itself may still lie on the flat.)
  findOutlets() { const { L, P, lakes, goes, n } = this, f = P.f; lakes.forEach((l, me) => { l.to = -1; let p = l.id;
      for (let g = 0; g < 400; g++) { const r = L.to[p]; if (r === p) return; if (!P.inside(r)) { if (goes[r] !== -2 - me) { l.to = goes[r]; return; } p = r; continue; } const x = (p % L.nx - P.left) * f, y = ((p / L.nx | 0) - P.top) * f, dx = r % L.nx - p % L.nx, dy = (r / L.nx | 0) - (p / L.nx | 0);
        for (let k = 1; k <= f; k++) { const X = x + k * dx, Y = y + k * dy; if (X < 0 || Y < 0 || X >= P.nx || Y >= P.ny) continue; const q = (Y + 1) * n + X + 1, k2 = this.next(q).to; if (k2 !== -2 - me) { l.to = q; return; } } p = r; } }); }
  /* The coarse map and the fine one may disagree about where a small stream runs, so that water leaving here would come in again there for ever.
     Follow each way round once. Where it bites its own tail, the water leaves for good. */
  cutLoops() { const state = new Map(); this.loops = 0; for (const v0 of new Set([...this.strips.map(p => p.to), ...this.exit, ...this.lakes.map(l => l.to), ...this.lakes.map((l, k) => -2 - k)])) { const path = []; let v = v0;
      while (v !== -1 && !state.has(v)) { state.set(v, 1); const e = this.next(v); path.push([v, e]); if (e.to !== -1 && state.get(e.to) === 1) { const ring = path.slice(path.findIndex(q => q[0] === e.to)).reverse().find(q => q[1].cut); ring[1].cut(); this.loops++; break; } v = e.to; } for (const q of path) state.set(q[0], 2); } }
  // Fall of the ground along the river, over about 40 m
  slopes() { const { router, order, s, ring } = this, f = new Float32Array(s.length); for (const q of order) { let p = q, d = 0; for (let k = 0; k < 8 && !ring[p]; k++) { const t = router.to[p]; if (t === p) break; d += router.dist[p]; p = t; } f[q] = d > 0 ? Math.max(1e-4, (Math.max(s[q], router.level[q]) - Math.max(s[p], router.level[p])) / d) : 1e-4; } return f; }

  // The laws of the ecosystem's own cells for one bucket. T in C; amounts in mm. Returns what dries up
  bucket(s, fall, T, sun) { const l = this.laws; if (T > 0) s.water += fall; else s.snow += fall; let white = 0; if (s.snow > 0) { if (T > 0) { const m = Math.min(s.snow, l.MELT * T); s.snow -= m; s.water += m; } white = Math.min(1, s.snow / l.snowFull); }
    if (!(T > 0 && s.water > 0)) return 0; const soaked = (1 - l.ALB_LAND - (l.ALB_SNOW - l.ALB_LAND) * white) / (1 - l.ALB_LAND), d = Math.min(s.water, l.evaporation(T, sun * soaked) * (1 - white) * Math.min(1, s.water / (l.BUCKET_DRY * l.bucket))); s.water -= d; return d; }

  /* water: mm in each cell of the window. air: { T: today's C at sea level, sun: MJ per m2, wet: today's rain as a share of the usual } */
  day(water, air) {
    const { inner, own, order, router, body, mark, ring, exit, come, wait, books, a, flow, deep, stream, lakes, L, laws, s } = this, B = laws.bucket, mm = 1000 / a, { to } = router; come.fill(0); let into = 0, from = 0; const send = (g, v) => { if (g === -1) books.out += v; else if (g <= -2) lakes[-2 - g].in += v; else wait[g] += v; };
    // 1. Yesterday's returning water, and what runs off the land upstream today
    for (let q = 0; q < wait.length; q++) if (wait[q]) { come[q] += wait[q]; into += wait[q]; wait[q] = 0; }
    for (const p of this.strips) { const T = air.T - L.lapse * p.z, fall = p.rain * 1000 / 365 * air.wet; books.rain += fall * p.area / 1000; books.dry += this.bucket(p, fall, T, air.sun) * p.area / 1000; const over = p.water - B; if (over > 0) { p.water = B; const v = over * p.area / 1000; if (p.to <= -2) lakes[-2 - p.to].in += v; else { come[p.to] += v; into += v; } } }
    // 2. Downhill through the window
    flow.fill(0); stream.fill(0);
    for (const l of lakes) { l.here = 0; } for (const p of this.ponds.values()) { p.out = 0; }
    for (const q of order) { const k = own[q], lake = this.of.get(body[q]); let v = come[q];
      if (body[q] === -2) { const want = B - s[q] * 1000, d = v * mm + water[k] - want; water[k] = want; if (d >= 0) { books.out += d / mm; from += d / mm; } else { books.out += d / mm; from += d / mm; } continue; }        // the sea stays level: it takes or gives whatever is needed
      if (water[k] > B) { v += (water[k] - B) / mm; water[k] = B; } const room = Math.min(v, (B - water[k]) / mm); if (room > 0) { water[k] += room * mm; v -= room; }
      if (!(v > 0)) { if (mark[q] !== q) continue; v = 0; }
      if (lake) { lake.here += v; continue; }
      if (mark[q] >= 0) { if (mark[q] !== q) { come[mark[q]] += v; continue; } const p = this.ponds.get(q), keep = Math.min(v, p.full); v -= keep; p.out = v; p.level = p.floor.level(keep); let left = keep; for (const c of p.cells) { const d = p.level - s[c]; if (d <= 0) break; const m = Math.min(left, d * a); water[own[c]] += m * mm; left -= m; } if (left > 0) water[own[p.cells[0]]] += left * mm; if (!(v > 0)) continue; }
      flow[k] = v; const t = to[q]; if (ring[t]) { from += v; send(exit[t], v); } else come[t] += v; }
    // 3. The lakes that go on outside: rain and drying on the part outside, then one level for all of it
    for (const l of lakes) { let rain = l.rainOff * 1000 / 365 * air.wet / 1000, dry = 0; const T = air.T - L.lapse * l.level; if (T > 0) { const e = laws.evaporation(T, air.sun) / 1000; for (const p of l.off) if (p.bed < l.level) dry += p.area * e; } dry = Math.max(0, Math.min(dry, l.offVolume + rain)); books.rain += rain; books.dry += dry;
      let v = l.offVolume + rain - dry + l.in + l.here; l.in = 0; l.out = Math.max(0, v - l.full); v -= l.out; if (l.out > 0) send(l.to, l.out); l.volume = v; l.level = Math.min(l.spill, l.floor.level(v)); let here = 0; for (const k of l.cells) { const d = l.level - s[inner[k]]; if (d > 0) { water[k] += d * 1000; here += d * a; } } l.offVolume = v - here; if (here > l.here) into += here - l.here; else from += l.here - here; }
    books.into += into; books.from += from; this.rivers(water, B); return { into, from };
  }
  // How deep the water stands or runs, mm, and how wide the rivers are
  rivers(water, B) { const { inner, flow, deep, stream, P, fall } = this, { nx, ny, cell } = P; for (let k = 0; k < deep.length; k++) deep[k] = Math.max(0, water[k] - B);
    for (let k = 0; k < flow.length; k++) { const Q = flow[k] / DAY; if (Q < SEEN) continue; const w = WIDTH * Math.sqrt(Q), h = 1000 * Math.pow(Q * ROUGH / (w * Math.sqrt(fall[inner[k]])), 0.6), r = w / cell / 2, R = Math.floor(r), x = k % nx, y = k / nx | 0;
      for (let j = Math.max(0, y - R); j <= Math.min(ny - 1, y + R); j++) for (let i = Math.max(0, x - R); i <= Math.min(nx - 1, x + R); i++) if ((i - x) ** 2 + (j - y) ** 2 <= r * r) { const c = j * nx + i; if (h > deep[c]) deep[c] = h; if (Q > stream[c]) stream[c] = Q; } if (h > deep[k]) deep[k] = h; if (Q > stream[k]) stream[k] = Q; } }
  held() { let v = 0; for (const p of this.strips) v += (p.water + p.snow) * p.area / 1000; for (const l of this.lakes) v += l.offVolume + l.in; for (const q of this.wait) v += q; return v; }
}
DayWater.Floor = Floor;
if (typeof module !== 'undefined' && module.exports) module.exports = DayWater; else root.DayWater = DayWater;
})(typeof self !== 'undefined' ? self : this);
