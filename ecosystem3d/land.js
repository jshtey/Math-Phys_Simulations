/* THE COAST, CAVES, AND LAND THAT THE HAND CAN MOVE. Everything here is switched off in a world without a coast, caves or a moved piece.
   THE SEA. A strip along one side of the map, 5 m below the lowest valley floor. LAW: its level is held, because the water comes from an ocean far bigger than this map. CHOSEN: its size and shape, and that nothing drinks from it, since sea water is too salty.
   CAVES. MEASURED: the air deep in a cave stays all year near the mean temperature of the place outside (National Park Service). SIMPLIFIED: a cave here has exactly that mean. CHOSEN: how many there are, and how well they shelter.
   MOVING LAND. MADE UP: no hand can do this. The two places trade, so nothing is made or lost: soil, plants, water, snow and whoever stands there stay on their own ground. The natural slope of the valley stays where it is, and hills and lake beds go along with their piece.
   Slow wear by waves, wind and rivers is not in here. */
(function (root) {
  'use strict';
  const SEA = 5, ROCK = 2, SAND = 1, LOAM = 0, BED = -0.008, RIM = 14;       // BED: km, 8 m under the valley floor, and the water is 3 m deep. RIM: squares over which the ground slopes down to the shore
  const HILLS = ['rocky', 'snowy', 'cave'], CAP = 13;                         // CAP: how far from the finger a piece can reach, in squares on a map of 16,000
  function add(w) {
    const { W, H, N, height } = w, a = w.a, ground = w.ground, FULL = Eco.BUCKET + 3000, cell = (x, y) => y * W + x, s = Math.sqrt(N / 16000);
    w.seaOn = w.seaIn = null; w.caves = [];
    const around = (i, f) => { const x = i % W, y = (i / W) | 0; if (x > 0) f(i - 1); if (x < W - 1) f(i + 1); if (y > 0) f(i - W); if (y < H - 1) f(i + W); }, rimmed = i => { const x = i % W, y = (i / W) | 0; return x === 0 || y === 0 || x === W - 1 || y === H - 1; };
    // Only sea that still reaches the edge of the map is held at sea level. A piece set down inland becomes a salt lake.
    /* THE LAND IN 3D (w.opt.solid). Here heights are looked at from the side, so slopes must be able to stand.
       MEASURED: dry sand stands at up to 34 degrees; other soil is taken alike. CHOSEN: 50 degrees for rock, and lower hills (world.js). Whatever is steeper is cut down to that slope from the lowest places up.
       The sea floor goes down from the shore, by 0.3 m for each meter, to 45 m at most, and a lake's bed by 0.22 m to 8 m under its level bed. CHOSEN. deeper: how far a bed lies under the old level one, in mm. All of it is filled. */
    const solid = !!w.opt.solid, deeper = solid ? w.deeper = new Float64Array(N) : null, dig = i => deeper ? deeper[i] / 1e6 : 0, full = i => FULL + (deeper ? deeper[i] : 0), KM = Eco.CELL / 1000, TAN = i => ground[i] === ROCK ? 1.19 : 0.675;
    function repose() {
      const h = height.slice(), pull = (i, x, y, u, v, L) => { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= W || Y >= H) return; const j = Y * W + X, t = h[j] + 0.5 * (TAN(i) + TAN(j)) * KM * L; if (h[i] > t) h[i] = t; };
      for (let k = 0; k < 6; k++) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; pull(i, x, y, -1, 0, 1); pull(i, x, y, 0, -1, 1); pull(i, x, y, -1, -1, 1.4142); pull(i, x, y, 1, -1, 1.4142); } for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; pull(i, x, y, 1, 0, 1); pull(i, x, y, 0, 1, 1); pull(i, x, y, 1, 1, 1.4142); pull(i, x, y, -1, 1, 1.4142); } }
      for (let i = 0; i < N; i++) { const d = height[i] - h[i]; if (d > 1e-9 && !w.dug[i]) { height[i] = h[i]; if (w.lift[i] > 0) w.lift[i] = Math.max(0, w.lift[i] - d); } }
    }
    function deepen() {        // beds that go down from the shore
      const far = new Float64Array(N).fill(1e9), wetland = i => w.dug[i] > 0.002; for (let i = 0; i < N; i++) if (!wetland(i)) { far[i] = 0; if (deeper[i]) deeper[i] = 0; }
      for (let k = 0; k < 2; k++) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x) far[i] = Math.min(far[i], far[i - 1] + 1); if (y) far[i] = Math.min(far[i], far[i - W] + 1, x ? far[i - W - 1] + 1.4142 : 1e9, x < W - 1 ? far[i - W + 1] + 1.4142 : 1e9); } for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (x < W - 1) far[i] = Math.min(far[i], far[i + 1] + 1); if (y < H - 1) far[i] = Math.min(far[i], far[i + W] + 1, x < W - 1 ? far[i + W + 1] + 1.4142 : 1e9, x ? far[i + W - 1] + 1.4142 : 1e9); } }
      for (let i = 0; i < N; i++) if (wetland(i)) { const want = ground[i] === SEA ? Math.min(37000, 1500 * Math.max(0, far[i] - 1)) : Math.min(8000, 1100 * Math.max(0, far[i] - 1)), d = want - deeper[i]; if (d > 0) { deeper[i] = want; height[i] -= d / 1e6; w.dug[i] += d / 1e6; w.water[i] += d; w.waterIn += d; } }
    }
    function floors(first) { for (const [x, y] of w.caves) { const c = w.cellOf(x, y); let at = height[c]; if (!first) w.cellsNear(x, y, 2.4, i => { at = Math.min(at, height[i]); }); w.cellsNear(x, y, first ? 3.2 : 2.4, i => { const d = height[i] - at; if (!w.dug[i]) { height[i] = at; if (w.lift[i] > 0) w.lift[i] = Math.max(0, w.lift[i] - d); } }); } }        // the floor of a cave is level: half cut into the hill, half filled up
    const stand = () => { if (!solid) return; survey(); repose(); floors(true); repose(); floors(); deepen(); w.heights(); w.reliefChanged = true; };
    /* CLIMBING. LAW: raising a body takes weight times height. MEASURED: muscles turn about a quarter of the energy they use into work. SIMPLIFIED: walking down costs the same as walking on the flat. Only the way from the old place to the new one counts, not the ups and downs between. */
    if (solid) w.climb = (m, from, to) => { if (from === to) return 0; const top = i => w.water[i] > Eco.BUCKET ? height[i] * 1000 + (w.water[i] - Eco.BUCKET) / 1000 : height[i] * 1000, up = top(to) - top(from); return up > 0 ? m * 9.81 * up / 0.25 / 1e6 : 0; };
    if (solid) w.level = (x, y) => { const R = 5, h = (u, v) => height[w.cellOf(Math.max(0, Math.min(W - 1, x + u)), Math.max(0, Math.min(H - 1, y + v)))], t = Math.hypot(h(R, 0) - h(-R, 0), h(0, R) - h(0, -R)) * 1000 / (2 * R * Eco.CELL); return 1 / (1 + (t / 0.2) ** 2); };        // people like to settle on level ground: worth half as much where it rises 1 m in 5. CHOSEN
    /* SEEING IN 3D. LAW: light goes straight, so a hill between two hides them from each other. SIMPLIFIED: trees hide only by the shade rule in world.js. */
    if (solid) w.sees = (x0, y0, h0, x1, y1, h1) => { const d = Math.hypot(x1 - x0, y1 - y0); if (d < 2) return true; const n = Math.min(24, Math.ceil(d / 1.5)), top = i => height[i] * 1000 + Math.max(0, w.water[i] - Eco.BUCKET) / 1000, a0 = top(w.cellOf(x0, y0)) + h0, b0 = top(w.cellOf(x1, y1)) + h1; for (let k = 1; k < n; k++) { const q = k / n; if (top(w.cellOf(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q)) > a0 + (b0 - a0) * q + 0.2) return false; } return true; };
    const survey = () => {
      let any = false; const on = new Uint8Array(N), q = []; for (let i = 0; i < N; i++) if (ground[i] === SEA) { any = true; if (rimmed(i)) { on[i] = 1; q.push(i); } }
      while (q.length) around(q.pop(), j => { if (ground[j] === SEA && !on[j]) { on[j] = 1; q.push(j); } }); w.seaOn = any ? on : null; w.seaIn = any ? on.map((v, i) => { let all = v; around(i, j => { if (!on[j]) all = 0; }); return all; }) : null;
      w.caves = []; const seen = new Uint8Array(N); for (let i = 0; i < N; i++) if (w.cave[i] && !seen[i]) { const L = [i]; seen[i] = 1; for (let k = 0; k < L.length; k++) around(L[k], j => { if (w.cave[j] && !seen[j]) { seen[j] = 1; L.push(j); } }); w.caves.push([L.reduce((t, j) => t + j % W, 0) / L.length + 0.5, L.reduce((t, j) => t + ((j / W) | 0), 0) / L.length + 0.5, L.length]); }
    };
    const settle = () => { w.heights(); survey(); w.findWater(); w.sound(); w.reliefChanged = true; };
    const runoff = w.runoff; w.runoff = () => { runoff(); if (w.seaOn) for (let i = 0; i < N; i++) if (w.seaOn[i]) { const F = full(i), d = F - w.water[i]; w.water[i] = F; if (d > 0) w.waterIn += d; else w.waterOut -= d; } };
    const paint = w.paint; w.paint = (kind, x, y, R, q) => { const c = paint(kind, x, y, R, q); if (w.caves.length || w.seaOn || kind === 'cave' || kind === 'ocean') { if (kind in Eco.LANDS || kind === 'clear') { survey(); w.reliefChanged = true; } } if (solid && shaped && (kind in Eco.LANDS || kind === 'clear' || kind === 'rock' || kind === 'ocean')) { stand(); w.findWater(); if (w.sound) w.sound(); } return c; };

    // ---- The coast of a new world
    let shaped = false; const start = w.start; w.start = kinds => { if (w.opt.lands && w.opt.coast) shape(); start(kinds); if (solid) { shaped = true; if (!(w.opt.lands && w.opt.coast)) { stand(); w.findWater(); if (w.sound) w.sound(); } } };
    if (solid) { const load = w.load; w.load = s => { load(s); shaped = true; }; }
    function shape() {
      const r = Eco.Random(w.opt.seed * 11 + 3); let side = 0, best = Infinity;
      for (let k = 0; k < 4; k++) { let t = 0, n = 0; const D = Math.round(24 * s); for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0, d = k === 0 ? x : k === 1 ? W - 1 - x : k === 2 ? y : H - 1 - y; if (d < D) { t += height[i]; n++; } } t = t / n * (0.7 + 0.6 * r()); if (t < best) { best = t; side = k; } }
      const L = side < 2 ? H : W, p = [6.28 * r(), 6.28 * r(), 6.28 * r()], line = u => (13 + 5 * Math.sin(6.28 * u + p[0]) + 2.5 * Math.sin(6.28 * 2.3 * u + p[1]) + 1.2 * Math.sin(6.28 * 6 * u + p[2])) * s;
      const far = i => { const x = i % W, y = (i / W) | 0; return (side === 0 ? x : side === 1 ? W - 1 - x : side === 2 ? y : H - 1 - y) - line((side < 2 ? y : x) / L); };        // squares from the shore, below 0 in the sea
      const rim = RIM * s; for (let i = 0; i < N; i++) { const d = far(i); if (d < rim) { const q = Math.max(0, d / rim); height[i] *= q * q * (3 - 2 * q); } }
      w.shoreAt = far; const island = r() < 0.6 ? [0.25 + 0.5 * r(), 0.42] : null, mix = w.mixLands;
      w.mixLands = () => {
        w.offshore = i => far(i) < 12 * s; mix(); w.offshore = null; w.mixLands = mix;
        for (let i = 0; i < N; i++) { const d = far(i); if (d < 0) sea(i); else if (d < (2 + 1.5 * Math.sin(i % W * 0.3 + p[0]) + 1.5 * Math.sin(((i / W) | 0) * 0.23 + p[1])) * Math.max(1, s)) w.lay(i, 'beach', 1, 0); }
        if (island) { const u = island[0] * L, v = line(island[0]) * island[1], [x, y] = side === 0 ? [v, u] : side === 1 ? [W - 1 - v, u] : side === 2 ? [u, v] : [u, H - 1 - v]; w.paint('beach', x, y, 4 * s); w.paint('forest', x, y, 2.2 * s); }
        w.heights();
        if (solid) { repose(); w.heights(); } const flat = (x, y, q) => !solid || w.level(x, y) > q;
        const spot = (ok, gap, T, q = 0) => { for (let k = 0; k < 600; k++) { const x = 5 + (W - 10) * r(), y = 5 + (H - 10) * r(), i = w.cellOf(x, y); if (far(i) > 12 * s && ok(w.landAt(i), i) && flat(x, y, q) && !T.some(q => Math.hypot(q[0] - x, q[1] - y) < gap)) { T.push([x, y]); return [x, y]; } } return null; };
        const holes = []; for (let k = 0; k < Math.round(2 + 2 * s); k++) { const q = spot(l => l === 'rocky', 14 * s, holes, 0.16); if (q) w.paint('cave', q[0], q[1], 2.2); } if (!holes.length) { const q = spot(l => l !== 'lake' && l !== 'wetland', 9, holes); if (q) w.paint('cave', q[0], q[1], 3.5); }
        const dry = []; const o = spot(l => l === 'desert', 9, dry, 0.3); if (o) { w.paint('forest', o[0], o[1], 4.2); w.paint('lake', o[0], o[1], 2.2); }        // an oasis
        const ponds = []; for (let k = 0; k < Math.round(1 + 2 * s); k++) { const q = spot(l => l === 'meadow' || l === 'forest', 16 * s, ponds, 0.4); if (q) { w.paint('beach', q[0], q[1], 3.4); w.paint('lake', q[0], q[1], 2.4); } }
        stand(); settle();
      };
    }
    function sea(i) { w.lay(i, 'beach', 1, 0); for (const pool of [w.grass, w.shrub, w.tree]) { w.added -= pool[i]; pool[i] = 0; } ground[i] = SEA; const d = height[i] - BED; w.dug[i] += d; height[i] -= d; const m = FULL - w.water[i]; w.water[i] = FULL; w.waterIn += Math.max(0, m); w.waterOut += Math.max(0, -m); }

    // ---- Picking up a piece of land
    // The squares joined to this one that are the same kind of land. A lake comes whole. Of a forest or a sea that is very big you get a piece.
    w.pieceAt = (x, y) => {
      const c = w.cellOf(x, y), kind = w.landAt(c), hill = HILLS.includes(kind) && kind !== 'cave', same = j => { const k = w.landAt(j); return k === kind || hill && HILLS.includes(k); }, cap = (kind === 'lake' ? 30 : CAP) * s, L = [c], seen = new Uint8Array(N); seen[c] = 1; let whole = true;
      for (let k = 0; k < L.length; k++) around(L[k], j => { if (seen[j] || !same(j)) return; if (Math.hypot(j % W - x, ((j / W) | 0) - y) > cap) { whole = false; return; } seen[j] = 1; L.push(j); });
      if (kind === 'cave') for (const i of L.slice()) around(i, j => { if (!seen[j]) { seen[j] = 1; L.push(j); } });
      if (kind === 'lake') for (let k = 0, k0 = 0, ring = 0; ring < 5; ring++) { const end = L.length; for (k = k0; k < end; k++) around(L[k], j => { if (!seen[j] && w.landAt(j) === 'beach') { seen[j] = 1; L.push(j); } }); k0 = end; }        // with its beach, up to 25 m wide
      return { kind, cells: L, whole };
    };
    // How far it can go without leaving the map.
    w.fitPiece = (cells, dx, dy) => { let x0 = W, x1 = 0, y0 = H, y1 = 0; for (const i of cells) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [Math.max(-x0, Math.min(W - 1 - x1, Math.round(dx))), Math.max(-y0, Math.min(H - 1 - y1, Math.round(dy)))]; };
    const FIXED = ['height', 'sky', 'dT', 'dR', 'toWater', 'shore', 'skyMap', 'canopy', 'seaOn', 'seaIn', 'cut'];
    w.movePiece = (cells, DX, DY) => {
      const [dx, dy] = w.fitPiece(cells, DX, DY), by = dy * W + dx; if (!by) return null; const mine = new Uint8Array(N); for (const i of cells) mine[i] = 1; const taken = new Uint8Array(N); for (const i of cells) taken[i + by] = 1;
      // Who goes where. The land that was there goes back the way the piece came, until it finds the empty place.
      const from = [], to = []; for (const i of cells) { from.push(i); to.push(i + by); } for (const i of cells) { const j = i + by; if (mine[j]) continue; let k = i; while (taken[k]) k -= by; from.push(j); to.push(k); }
      const n = from.length, base = i => height[i] + w.dug[i] - w.lift[i], bedAt = i => height[i] + dig(i), low = new Map(), beds = [cells.length, n], place = new Map(); for (let k = 0; k < n; k++) place.set(from[k], to[k]);
      const kindOf = from.map(i => w.dug[i] > 0.002 ? ground[i] === SEA ? 'sea' : 'lake' : ''), floor = to.map(base), rough = from.map(i => w.dug[i]);
      // Lakes: each group of water gets one level bed, as deep below its new shore as it was below the old one.
      const deep = [0, beds[0], beds[1]], bedOf = new Float64Array(n).fill(NaN); for (let g = 0; g < 2; g++) { let was = Infinity, bed = Infinity, now = Infinity; for (let k = deep[g]; k < deep[g + 1]; k++) if (kindOf[k]) { was = Math.min(was, base(from[k])); bed = Math.min(bed, bedAt(from[k])); now = Math.min(now, floor[k]); around(to[k], j => { now = Math.min(now, base(j)); }); } if (bed < Infinity) for (let k = deep[g]; k < deep[g + 1]; k++) if (kindOf[k]) bedOf[k] = Math.min(floor[k] - 0.0021, now - Math.max(0.0035, was - bed)); }
      const pools = Object.keys(w).filter(k => ArrayBuffer.isView(w[k]) && w[k].length === N && !FIXED.includes(k)), was = from.map((i, k) => ({ lift: w.lift[i] }));
      const fires = from.map(i => w.burning.has(i));
      for (const k of pools) { const p = w[k], v = from.map(i => p[i]); for (let q = 0; q < n; q++) p[to[q]] = v[q]; }
      const joins = new Set(); let more = true; const near = []; for (let k = 0; k < n; k++) if (kindOf[k] === 'sea') near.push(k);        // sea that touches the edge or other sea lies at sea level
      if (near.length) { const at = new Map(near.map(k => [to[k], k])); let q = near.filter(k => { let t = rimmed(to[k]); around(to[k], j => { if (ground[j] === SEA && !at.has(j)) t = true; }); return t; }); for (const k of q) joins.add(k); while (q.length) { const k = q.pop(); around(to[k], j => { const m = at.get(j); if (m !== undefined && !joins.has(m)) { joins.add(m); q.push(m); } }); } }
      for (let k = 0; k < n; k++) { const j = to[k]; let h = floor[k] + was[k].lift; if (kindOf[k]) h = (joins.has(k) ? Math.min(BED, floor[k] - 0.003) : bedOf[k]) - dig(j); w.dug[j] = kindOf[k] ? floor[k] + was[k].lift - h : rough[k] > 0 ? 0 : w.dug[j]; height[j] = h; if (fires[k]) w.burning.add(j); else w.burning.delete(j); }
      // Everybody stays on their own ground.
      const step = i => { const j = place.get(i); return j === undefined ? null : [j % W - i % W, ((j / W) | 0) - ((i / W) | 0)]; }, P = w.people; let moved = 0;
      if (P) { const done = new Set(), shift = P.camps.map(c => { let t = step(w.cellOf(c.x, c.y)); if (!t) for (const h of c.houses) if (!h.down) { t = step(w.cellOf(w.foldX(c.x + h.x), w.foldY(c.y + h.y))); if (t) break; } return t; }); P.camps.forEach((c, k) => { if (shift[k]) { P.carry(c, w.foldX(c.x + shift[k][0]), w.foldY(c.y + shift[k][1])); done.add(c); } else if (c.fields.some(f => place.has(f))) { c.fields = []; P.carry(c, c.x, c.y); } }); for (const p of P.list) if (done.has(p.camp)) moved++; else { const t = step(w.cellOf(p.x, p.y)); if (t) { p.x = p.px = p.tx = p.x + t[0]; p.y = p.py = p.ty = p.y + t[1]; moved++; } } }
      for (let i = 0; i < w.n; i++) { const t = step(w.cellOf(a.x[i], a.y[i])); if (t) { a.x[i] = a.px[i] = a.x[i] + t[0]; a.y[i] = a.py[i] = a.y[i] + t[1]; if (w.ways) a.goal[i] = -1; moved++; } }
      for (const b of [w.maw, ...(w.beasts || [])]) if (b) { const t = step(w.cellOf(b.x, b.y)); if (t) { b.x += t[0]; b.y += t[1]; } }
      w.landed = true; settle(); return { dx, dy, moved };
    };
    // Newcomers do not land in the sea or right beside it. A spot that is fine stays as it was.
    w.ashoreSpot = (x, y) => { if (w.seaOn) for (let k = 0; k < 40; k++) { let wet = false; w.cellsNear(x, y, 9, i => { if (ground[i] === SEA) wet = true; }); if (!wet) break; x = w.rnd() * W; y = w.rnd() * H; } return [x, y]; };
    /* Trees or bushes that the Hand lifts out and plants somewhere else. All their kg go along. What stood there and is of another kind falls and becomes litter. MADE UP, like the Hand. */
    w.movePlants = (x0, y0, x, y, R, layer) => {
      const pool = layer === 2 ? w.tree : w.shrub, kind = layer === 2 ? w.kindT : w.kindS, dx = (x | 0) - (x0 | 0), dy = (y | 0) - (y0 | 0), L = []; let kg = 0;
      w.cellsNear(x0 | 0, y0 | 0, R, i => { const u = i % W + dx, v = ((i / W) | 0) + dy; if (pool[i] > 0 && !w.sorts[kind[i]].boss && u >= 0 && v >= 0 && u < W && v < H && !(w.water[v * W + u] > Eco.BUCKET + 60)) L.push([i, v * W + u, pool[i], kind[i]]); });
      for (const [i] of L) pool[i] = 0; for (const [, j, m, k] of L) { if (kind[j] !== k) { w.litter[j] += pool[j]; w.kgs[6 * kind[j] + 4] += pool[j]; pool[j] = 0; kind[j] = k; } pool[j] += m; kg += m; } if (layer === 2 && kg) w.landed = true; w.heights(); return kg;
    };
    // Fire that the Hand carries. It goes out here, and catches there if it is dry enough.
    w.moveFire = (x0, y0, x, y, R) => { let n = 0; w.cellsNear(x0, y0, R, i => { if (w.burning.delete(i)) { n++; w.scorch[i] = 1; } }); return n ? w.paint('fire', x, y, 1.5, 0.35) : false; };
    /* THE HAND AND WATER, ANYWHERE. MADE UP: the Hand digs a hollow with a level bed, so that water stays, and puts up a small island where something has to stand in water. After that the usual rules hold: water runs downhill, soaks in, dries up and is refilled by rain.
       Poured water only moves. A new pond comes from outside and w.waterIn counts it. The trees that stood there fall and rot. */
    const wetAt = i => w.water[i] > Eco.BUCKET + 30, topUp = i => FULL + (w.deeper ? w.deeper[i] : 0);
    function hollow(x, y, R) {
      const L = []; let bed = Infinity, was = false; w.cellsNear(x, y, R, i => { if (ground[i] === SEA) return; if (w.maw && Math.hypot(i % W + 0.5 - w.maw.x, ((i / W) | 0) + 0.5 - w.maw.y) < 2.5) return; L.push(i); bed = Math.min(bed, height[i]); if (w.dug[i] > 0.002) was = true; });
      if (!was) bed -= 0.008; for (const i of L) { const d = height[i] - bed; if (d > 0) { w.dug[i] += d; height[i] -= d; } if (w.tree[i] > 0) { w.litter[i] += w.tree[i]; w.kgs[6 * w.kindT[i] + 4] += w.tree[i]; w.tree[i] = 0; } ground[i] = LOAM; w.cave[i] = 0; w.warm[i] = 0; w.lava[i] = w.glow[i] = w.melt[i] = 0; if (w.burning.delete(i)) w.doused = (w.doused || 0) + 1; }
      w.landed = true; return L;
    }
    const after = () => { settle(); if (w.opt.solid) { stand(); settle(); } };
    // Camps whose ground is now water move to the nearest shore.
    function clearCamps() {
      const P = w.people, moved = []; if (!P) return moved; const wet = (x, y) => x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || wetAt(w.cellOf(x, y));
      for (const c of P.camps) { const homes = c.houses.filter(h => !h.down), bad = (x, y) => { let n = 0; for (const h of homes) if (wet(x + h.x, y + h.y)) n++; return n; }; if (!wetAt(w.cellOf(c.x, c.y)) && !homes.some(h => wetAt(w.cellOf(w.foldX(c.x + h.x), w.foldY(c.y + h.y))))) continue; let best = null, least = Infinity; for (let r = 1; r < 60 && !(least < r); r++) for (let k = 0; k < 24; k++) { const x = c.x + r * Math.cos(k * 0.2618), y = c.y + r * Math.sin(k * 0.2618); if (wet(x, y)) continue; const q = r + 8 * bad(x, y); if (q < least) { least = q; best = [x, y]; } } if (best) { P.carry(c, ...best); moved.push(c); } }
      return moved;
    }
    // A new pond, or more of one, anywhere. Liters that came.
    w.pond = (x, y, R = 3) => { w.doused = 0; const L = hollow(x, y, R); let mm = 0; for (const i of L) { const d = topUp(i) - w.water[i]; if (d > 0) { w.water[i] += d; w.waterIn += d; mm += d; } } if (!L.length) return { liters: 0, moved: 0, sea: true }; after(); return { liters: mm * Eco.CELL * Eco.CELL, moved: clearCamps().length }; };
    // Water taken here and poured out there, where it stays. What does not fit stays where it was.
    w.pour = (x0, y0, x, y, R = 3) => {
      w.doused = 0; const from = [], to = []; let all = 0, room = 0; w.cellsNear(x, y, R, i => to.push(i)); const aim = new Set(to); w.cellsNear(x0, y0, R, i => { const q = 0.6 * (w.water[i] - Eco.BUCKET); if (q > 3 && !aim.has(i)) { from.push([i, q]); all += q; } }); if (!(all > 0)) return { liters: 0, moved: 0 };
      if (to.every(i => ground[i] === SEA)) room = to.length * 150; else { hollow(x, y, R); for (const i of to) room += Math.max(0, FULL - w.water[i]); }
      const mm = Math.min(all, room); for (const [i, q] of from) w.water[i] -= q * mm / all; const salt = to.every(i => ground[i] === SEA); for (const i of to) w.water[i] += salt ? mm / to.length : mm * Math.max(0, FULL - w.water[i]) / room;
      after(); return { liters: mm * Eco.CELL * Eco.CELL, moved: clearCamps().length };
    };
    // Dry ground in water, for what has to stand. The water that was there leaves the map, and w.waterOut counts it.
    w.island = (x, y, R) => {
      const L = []; w.cellsNear(x, y, R, i => { if (wetAt(i)) L.push([i, height[i] + (w.water[i] - Eco.BUCKET) / 1e6 + 0.0005]); }); if (!L.length) return false;
      for (const [i, top] of L) { const grass = ground[i] !== SEA; w.lay(i, 'beach', 1, 0); if (grass) ground[i] = LOAM; const d = top - height[i]; if (d > 0) { height[i] += d; w.lift[i] += d; } } after(); return true;
    };
    survey();
  }
  root.EcoLand = { add, SEA }; if (typeof module !== 'undefined') module.exports = root.EcoLand;
})(typeof window !== 'undefined' ? window : globalThis);
