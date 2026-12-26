/* zoom.js: a living patch cut out of the life map, with every animal, and put back again. No page code.

     const z = new Zoom(map, { x, y, seed, Visit, Router });      // corner in meters. Its ground, plants, soil and animals are now in the patch and no longer on the map
     while (!z.settle(20)) ;                                       // lets the patch find its pattern out of sight, 20 days at a time. z.settled runs from 0 to 1
     z.day();                                                      // one day in the patch, and the same day on the rest of the map
     z.close();                                                    // everything goes back

   ONE LAND. The patch takes its squares away from their places, so nothing is counted twice: matter() of patch and map together never changes, and animals change only by births and deaths.
   SAME RULES  the 18 genes of the map, the usual clouds every day, rivers and lakes as in visit.js.
   SETTLING    A place knows how much grass it has, not where. So the patch first lives out of sight for a while, which makes its own pattern of eaten and tall grass. Then all amounts and animals are set back to
               exactly those of the map: the pattern stays, the numbers do not jump. Difference in matter: none. An animal is whole, so up to half an animal is owed to the map until the patch closes.
   OPEN EDGE   Every 16 days animals cross each 100 m of the edge both ways, by the map's own law for moving herds (SPREAD x density). The nearest to the edge leaves; who comes in is drawn from the herd of the place outside.
               Deep water at the edge lets nobody through. Plants, seeds and nutrients do not cross. */
(function (root) {
'use strict';
const OFF = { pack: 0, care: 0, roam: 0, tone: 0, sleep: 0, brain: 0, scent: 0 }, CROSS = 16, CAP = 14000, POOLS = ['grass', 'shrub', 'litter', 'fungi', 'flesh'];
class Zoom {
  constructor(M, o) {
    this.M = M; this.o = Object.assign({ settle: 0.25 }, o); this.Eco = M.Eco; const { land, P } = M, v = this.v = new o.Visit(land, { x: o.x, y: o.y, seed: o.seed || 1, Eco: M.Eco, Router: o.Router, ways: OFF, even: true, cap: CAP, W: o.W, H: o.H }), w = v.w, N = this.N = v.W * v.H, one = land.cell / 5;
    this.px = Math.round(v.P.x / land.cell); this.py = Math.round(v.P.y / land.cell); this.place = new Int32Array(N); this.point = new Int32Array(N); this.cells = new Map(); this.beds = new Map(); this.days = 0; this.lived = 0; this.crossed = { in: 0, out: 0 };
    for (let i = 0; i < N; i++) { const x = this.px + Math.round((i % v.W + 0.5) / one), y = this.py + Math.round(((i / v.W | 0) + 0.5) / one), q = this.point[i] = y * land.nx + x, p = this.place[i] = P.place[q], to = p >= 0 ? this.cells : this.beds, k = p >= 0 ? p : q; if (!to.has(k)) to.set(k, []); to.get(k).push(i); }
    this.had = M.squares.slice(); for (const [p, c] of this.cells) M.squares[p] = Math.max(0, M.squares[p] - c.length); for (const [q, c] of this.beds) M.lent[q] += c.length; M.borders();
    this.herds = M.herds.map(h => ({ h, sp: -1, owed: 0 })); this.edges(); w.day = M.w.day; this.fill(true); this.deal(null); this.left = Math.round(this.o.settle * 365); this.all = this.left; w.day = M.w.day - this.left; if (!this.left) this.ready = true; v.openBooks();
  }
  get settled() { return this.all ? 1 - this.left / this.all : 1; }
  settle(days) { if (this.ready) return true; for (let d = 0; d < days && this.left > 0; d++) { this.v.day(); this.left--; } if (this.left > 0) return false; const A = this.v.w.a, at = []; for (let i = 0; i < this.v.w.n; i++) if (!A.dead[i]) at.push([A.x[i], A.y[i]]); this.clear(); this.fill(false); this.deal(at); this.v.days = 0; this.v.w.day = this.M.w.day; this.v.openBooks(); this.ready = true; return true; }

  /* Plants and soil: every place's amounts, put on its own cells. first: evenly. Later: in the pattern that the patch has made */
  fill(first) { const { M, v } = this, w = v.w; for (const [p, c] of this.cells) { let all = 0; const dry = c.filter(i => v.d.deep[i] < 100), on = dry.length ? dry : c;
      for (const f of POOLS) { let has = 0; for (const i of on) has += w[f][i]; const want = M.w[f][p] * c.length, flat = first || !(has > 1e-9 * c.length), k = flat ? 0 : want / has; for (const i of c) w[f][i] = 0 === k ? 0 : w[f][i] * k; if (flat) for (const i of on) w[f][i] = want / on.length; else if (on !== c) { let got = 0; for (const i of c) got += w[f][i]; const s = got > 0 ? want / got : 0; for (const i of c) w[f][i] *= s; } all += want; }
      const want = M.w.soil[p] * c.length; let has = 0; for (const i of c) has += w.soil[i]; for (const i of c) w.soil[i] = first || !(has > 0) ? want / c.length : w.soil[i] * want / has; if (first) for (const i of on) { if (v.d.deep[i] < 100) w.water[i] = Math.max(0, Math.min(this.Eco.BUCKET, M.w.water[p])); w.snow[i] = M.w.snow[p]; } }
    for (const [q, c] of this.beds) for (const i of c) { for (const f of POOLS) w[f][i] = 0; w.soil[i] = M.bed[q]; } }

  /* Animals: whole ones, drawn evenly from the tables of the places, so that numbers and weights are the map's. at: where animals stood after settling */
  deal(at) { const { M, v } = this, w = v.w, H = M.H, A = w.a, NX = H.SIZE; let short = 0;
    for (const q of this.herds) { const h = q.h, spots = new Map(); if (at) for (const s of at) { const p = this.place[w.cellOf(s[0], s[1])]; if (!spots.has(p)) spots.set(p, []); spots.get(p).push(s); } let turn = 0.5, all = 0;
      for (const [p, c] of this.cells) { const k = h.kinds[p]; if (!(h.size[p] > 0) && !(H.count(h.n, p * NX) > 0)) continue; const my = spots.get(p) || []; for (let j = my.length - 1; j > 0; j--) { const r = w.rnd() * (j + 1) | 0; [my[j], my[r]] = [my[r], my[j]]; } let used = 0; const share = c.length;
        for (let r = 0; r < H.GROWN + H.WAITS; r++) for (let j = 0; j < H.LEVELS; j++) { const b = p * NX + r * H.LEVELS + j, x = h.n[b] * share; all += x; short += x * k.mass[Math.min(r, H.GROWN) * H.LEVELS + j]; turn += x; while (turn >= 1) { turn--; let s = my[used++]; if (!s) { const i = c[w.rnd() * c.length | 0]; s = [i % v.W + w.rnd(), (i / v.W | 0) + w.rnd()]; } const i = this.enter(q, p, r, j, s[0], s[1]); if (i < 0) { turn = 0; break; } short -= A.m[i]; } } }
      q.owed = all - this.count(q); }
    this.toSoil(short * this.Eco.DRY); }
  // What does not fit whole animals is dry matter in the soil, or comes out of it
  toSoil(kg) { const { soil } = this.v.w; let all = 0; for (const s of soil) all += s; const f = 1 + kg / all; for (let i = 0; i < soil.length; i++) soil[i] *= f; }
  // One new animal of the size row r and condition j of herd q, with the genes of place p
  enter(q, p, r, j, x, y) { const { M, v } = this, w = v.w, A = w.a, h = q.h, NG = this.Eco.NG, H = M.H, k = h.kinds[p], n0 = w.n; if (q.sp < 0) q.genes = Array.from(h.z.subarray(p * NG, p * NG + NG)); w.release(q.genes, 1, x, y, h.name, 0); if (w.n === n0) return -1; const i = n0; q.sp = A.sp[i];
    for (let g = 0; g < NG; g++) for (const c of [0, 1]) { let u = h.z[p * NG + g] + Math.sqrt(2 * h.V[p * NG + g]) * w.rnd.normal(); u = Math.abs(u); if (u > 1) u = 2 - u; A.genes[2 * (NG * i + g) + c] = Math.max(0, Math.min(1, u)); } w.express(i);        // each body shows the mean of two copies, so one copy varies twice as much
    const s = Math.min(r, H.GROWN), grown = r >= H.GROWN; A.lean[i] = Math.min(k.lean[s] / k.adult, 1) * A.adult[i]; if (grown && A.lean[i] < this.Eco.MATURE * A.adult[i]) A.lean[i] = this.Eco.MATURE * A.adult[i]; A.m[i] = A.lean[i] * Math.min(k.c[j], A.fat[i]); A.age[i] = 0.1 * A.life[i] * w.rnd() + (grown ? 0.1 * A.life[i] : 0); A.wait[i] = r > H.GROWN ? (H.WAITS - (r - H.GROWN) - w.rnd()) / k.wait : 0; A.got[i] = A.m[i] * this.Eco.E_WET;
    A.x[i] = A.px[i] = x; A.y[i] = A.py[i] = y; const a = v.area(v.size(A.adult[i])), c = w.cellOf(x, y); if (!a[c]) { const t = v.nearest(a, x, y, 0); if (t >= 0) { A.x[i] = A.px[i] = t % v.W + 0.5; A.y[i] = A.py[i] = (t / v.W | 0) + 0.5; } } return i; }
  take(i) { const w = this.v.w; w.a.m[i] = 0; w.kill(i, 'you'); }
  clear() { const w = this.v.w; for (let i = 0; i < w.n; i++) if (!w.a.dead[i]) this.take(i); w.bury(); }
  count(q) { const w = this.v.w; let n = 0; for (let i = 0; i < w.n; i++) if (!w.a.dead[i] && w.a.sp[i] === q.sp) n++; return n; }

  // Pieces of the edge, 100 m each whatever the land's cell: the cells along it and the place outside
  edges() { const { M, v } = this, L = M.land, one = L.cell / 5, W = v.W, H = v.H, bit = Math.min(20, one); this.edge = []; const side = (n, cell, outside) => { for (let a = 0; a < n; a += bit) { const cells = []; for (let b = a; b < Math.min(n, a + bit); b++) cells.push(cell(b)); const p = M.P.place[outside(Math.round((a + (bit < one ? bit / 2 : 0)) / one))]; if (p >= 0) this.edge.push({ cells, p }); } }, at = (x, y) => (this.py + y) * L.nx + this.px + x;
    side(H, b => b * W, k => at(-1, k)); side(H, b => b * W + W - 1, k => at(Math.round(W / one) + 1, k)); side(W, b => b, k => at(k, -1)); side(W, b => (H - 1) * W + b, k => at(k, Math.round(H / one) + 1)); }
  cross(days) { const { M, v } = this, w = v.w, A = w.a, H = M.H, NX = H.SIZE, NG = this.Eco.NG, rate = (M.o.spread || M.constructor.SPREAD) * days / 365 / 25; const poisson = m => M.poisson.call({ rnd: w.rnd }, m);
    for (const e of this.edge) { const { p } = e, open = e.cells.filter(c => v.d.deep[c] < 600); if (!(M.squares[p] > 0) || !open.length) continue; const width = open.length / e.cells.length, mid = e.cells[e.cells.length >> 1], x0 = mid % v.W, y0 = mid / v.W | 0, near = this.place[mid] >= 0 ? this.cells.get(this.place[mid]).length : 400;
      for (const q of this.herds) { const h = q.h; let here = 0; const list = []; for (let i = 0; i < w.n; i++) if (!A.dead[i] && A.sp[i] === q.sp) { const dx = A.x[i] - x0, dy = A.y[i] - y0; if (dx * dx + dy * dy < 1600) { here++; list.push([dx * dx + dy * dy, i]); } }
        // cells of the patch within 200 m of the middle of this piece
        if (e.room === undefined) { e.room = 0; for (let c = 0; c < this.N; c++) if ((c % v.W - x0) ** 2 + ((c / v.W | 0) - y0) ** 2 < 1600) e.room++; }
        const go = Math.min(list.length, poisson(rate * width * here / e.room)), come = Math.min(Math.floor(h.size[p] * 0.5), poisson(rate * width * h.size[p] / M.squares[p])); if (go) { list.sort((a, b) => a[0] - b[0]); for (let k = 0; k < go; k++) { this.back(q, list[k][1], p); this.take(list[k][1]); this.crossed.out++; } }
        for (let k = 0; k < come; k++) { let t = w.rnd() * H.count(h.n, p * NX), b = 0; while (b < NX - 1 && (t -= h.n[p * NX + b]) > 0) b++; const c = open[w.rnd() * open.length | 0], r = b / H.LEVELS | 0, j = b % H.LEVELS, m0 = H.mass(h.kinds[p], h.n, p * NX), i = this.enter(q, p, r, j, c % v.W + 0.5, (c / v.W | 0) + 0.5); if (i < 0) break;
          const sq = M.squares[p], one = 1 / sq, f = Math.min(one, h.n[p * NX + b]), rest = one - f; h.n[p * NX + b] -= f; if (rest > 0) M.scale(h, p, 1 - rest / H.count(h.n, p * NX)); h.size[p] -= 1; M.w.soil[p] += this.Eco.DRY * (m0 - H.mass(h.kinds[p], h.n, p * NX) - A.m[i] / sq); this.crossed.in++; } } } w.bury(); }
  // Animal i of the patch joins the table of place p, with its matter and its genes. M.squares[p] squares share it
  back(q, i, p) { const { M } = this, A = this.v.w.a, h = q.h, H = M.H, NG = this.Eco.NG, sq = M.squares[p]; const slip = H.add(h.kinds[p], h.n, p * H.SIZE, { m: A.m[i], lean: A.lean[i], wait: A.wait[i] }, 1 / sq), f = 1 / (h.size[p] + 1); M.w.soil[p] += this.Eco.DRY * slip; h.size[p]++; for (let k = 0; k < NG; k++) { const e = p * NG + k, d = this.v.w.gene(i, k) - h.z[e]; h.z[e] += f * d; h.V[e] += f * (0.5 * d * d - 0.5 * h.V[e]); } }        // half of the difference between bodies is between the two copies of one body, so a herd of such animals keeps its V

  /* One day everywhere. True when it ended a year on the map: then M.learn() is due, as after M.step() */
  day() { const { M, v } = this; v.day(); this.days++; this.lived++; let year = false; if (this.lived >= Math.min(M.o.days, 365 - M.days)) { this.lived = 0; year = M.step(); } if (this.days % CROSS === 0) this.cross(CROSS); return year; }
  number(k = 0) { return this.count(this.herds[k]); }
  matter() { const w = this.v.w, A = w.a; let t = this.M.matter(); for (const f of [...POOLS, 'soil']) for (const x of w[f]) t += x; for (let i = 0; i < w.n; i++) t += this.Eco.DRY * A.m[i]; return t; }
  // All animals, on the map and here. What is owed counts
  total(k = 0) { const q = this.herds[k]; return this.M.tally(q.h) + this.count(q) + q.owed; }

  close() { const { M, v } = this, w = v.w, A = w.a, H = M.H, NX = H.SIZE, NG = this.Eco.NG;
    for (const [p, c] of this.cells) { const rest = M.squares[p], all = rest + c.length; for (const f of [...POOLS, 'soil']) { let s = M.w[f][p] * rest; for (const i of c) s += w[f][i]; M.w[f][p] = s / all; } let wet = M.w.water[p] * rest, snow = M.w.snow[p] * rest; for (const i of c) { wet += Math.min(this.Eco.BUCKET, w.water[i]); snow += w.snow[i]; } M.w.water[p] = wet / all; M.w.snow[p] = snow / all;
      for (const q of this.herds) for (let b = p * NX; b < (p + 1) * NX; b++) q.h.n[b] *= rest / all; M.squares[p] = all; }
    for (const [q, c] of this.beds) { const all = M.land.cell * M.land.cell / 25, rest = all - M.lent[q]; let s = M.bed[q] * rest; for (const i of c) { s += w.soil[i]; for (const f of POOLS) s += w[f][i]; } M.lent[q] -= c.length; M.bed[q] = s / (rest + c.length); }
    const places = [...this.cells.keys()], some = i => { const p = this.place[w.cellOf(A.x[i], A.y[i])]; if (p >= 0) return p; let best = places[0], far = Infinity; for (const k of places) { const c = this.cells.get(k)[this.cells.get(k).length >> 1], d = (c % v.W - A.x[i]) ** 2 + ((c / v.W | 0) - A.y[i]) ** 2; if (d < far) { far = d; best = k; } } return best; };
    for (const q of this.herds) { M.tally(q.h); let lastP = -1; for (let i = 0; i < w.n; i++) if (!A.dead[i] && A.sp[i] === q.sp) { if (!places.length) break; const p = lastP = some(i); this.back(q, i, p); } M.tally(q.h);
      if (Math.abs(q.owed) > 1e-9) { let p = lastP; if (p < 0) p = places.find(k => q.h.size[k] > 0); if (p >= 0 && q.h.size[p] > 1) { const m0 = H.mass(q.h.kinds[p], q.h.n, p * NX); M.scale(q.h, p, 1 + q.owed / q.h.size[p]); M.w.soil[p] += this.Eco.DRY * (m0 - H.mass(q.h.kinds[p], q.h.n, p * NX)); } } q.owed = 0; for (const p of places) if (q.h.size[p] > 0) { const m = H.mass(q.h.kinds[p], q.h.n, p * NX), k = H.kind(q.h.z.subarray(p * NG, p * NG + NG)), m1 = H.mass(k, q.h.n, p * NX); M.w.soil[p] += this.Eco.DRY * (m - m1); q.h.kinds[p] = k; } M.tally(q.h); }
    M.borders(); this.closed = true; return M; }
}
// The patch is a whole number of land cells: 800 x 500 m where cells are 100 m, else as near to it as they allow
Zoom.size = cell => ({ width: Math.max(1, Math.round(800 / cell)) * cell, height: Math.max(1, cell === 400 ? 1 : Math.round(500 / cell)) * cell });
if (typeof module !== 'undefined' && module.exports) module.exports = Zoom; else root.Zoom = Zoom;
})(typeof self !== 'undefined' ? self : this);
