/* visit.js: one living patch on a land. It gives the ecosystem's world the ground, rain, warmth, lakes and rivers of a place, and lets it live day by day.

     const v = new Visit(land, { x, y, seed, Eco, Router });      // land from handoff.js; x, y in meters
     v.herd(genes, 40, x, y, 'name');                            // x, y in cells of 5 m
     o.ways: which of the ecosystem's newer ways are on. o.even: the usual clouds every day, as the map has them (lifemap.js), in place of changing ones
     v.day();                                                     // one day
     v.water()                                                    // the water books, m3

   Units change here and nowhere else: the land speaks meters, years and m3; the ecosystem km, days and mm.

   WHO CAN WALK WHERE. An animal stands in water up to 90 mm x (its grown weight in kg)^(1/3), the ecosystem's own rule (CHOSEN there): 19 cm for 10 kg, 60 cm for 300 kg.
   Nothing swims yet. Deeper water stops it, step by step, and it cannot see, meet, chase or breed with anyone on the far side.
   SLOPES. Lifting a body takes m g h (law). Muscles do it with an efficiency of 0.25 (the usual round value for climbing). Nothing is won back downhill (SIMPLIFIED).
   How much climbing: the day's walk winds about in all directions, so on a slope s it climbs s / pi of its length (geometry), plus the net rise from start to end. */
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports, Handoff = node ? require('./handoff.js') : root.Handoff, DayWater = node ? require('./daywater.js') : root.DayWater;
const STAND = 90, MUSCLE = 0.25, G = 9.81, LIMITS = [60, 90, 120, 160, 210, 280, 370, 490, 650, 860, 1140, 1500], CLOUD = 0.45, WIND = 15;
class Visit {
  constructor(land, o) {
    const { Eco, Router } = o, W = o.W || 160, H = o.H || 100, cell = Eco.CELL, P = this.P = Handoff.piece(land, { x: o.x, y: o.y, width: W * cell, height: H * cell, cell }), N = W * H, B = Eco.BUCKET, inner = i => ((i / W | 0) + 1) * P.gx + i % W + 1;
    this.land = land; this.Eco = Eco; this.W = W; this.H = H; this.days = 0; this.mm = 1000 / (cell * cell);
    const w = this.w = Eco.World({ W, H, seed: o.seed || 1, arrivals: false, edged: true, ways: o.ways || true, cap: o.cap || 3000 });
    const d = this.d = new DayWater(land, P, Object.assign({ Router, evaporation: Eco.evaporation, bucket: B, snowFull: Eco.SNOW_FULL }, Eco.LAWS));
    // Height, warmth and rain
    let rain = 0; for (let i = 0; i < N; i++) rain += P.rain[inner(i)] / N; w.rainShare = Float64Array.from({ length: N }, (_, i) => rain > 0 ? P.rain[inner(i)] / rain : 1);
    w.climate = { temp: P.temp, swing: P.swing, rain: rain * 1000 / 365, cloud: o.even ? 1 : CLOUD, sun: o.even ? Eco.cloudDim(CLOUD) / Eco.cloudDim(1) : 1, wind: WIND }; for (let i = 0; i < N; i++) w.height[i] = (P.body[inner(i)] === -1 ? P.ground[inner(i)] : P.level[inner(i)]) / 1000; w.heights(); this.usual = { rain: w.climate.rain, sun: w.climate.sun }; this.sky = land.sky ? land.sky(Eco) : null;        // over water the air is as warm as at its surface, not at its bed
   
    // Water and ice as the land has them. What would have grown under them is soil
    const pond = new Map(); for (const [r, p] of d.ponds) if (p.named) for (const q of p.cells) pond.set(d.own[q], [r, p]);
    const now = new Map(); for (let i = 0; i < land.body.length; i++) if (land.body[i] >= 0 && land.water[i] > 0) now.set(land.body[i], Math.max(now.has(land.body[i]) ? now.get(land.body[i]) : -1e9, land.ground[i] + land.water[i]));
    for (let i = 0; i < N; i++) { const c = inner(i), id = P.body[c], l = d.of.get(id), top = id === -2 ? 0 : l ? l.level : id >= 0 && now.has(id) ? Math.min(now.get(id), P.level[c]) : -1e9, deep = Math.max(0, top - P.ground[c]) * 1000; w.water[i] = (deep > 0 ? B : 0.7 * B) + deep; w.snow[i] = P.ice[c] * 910;
      if (deep > 0 || P.ice[c] > 0.5) { w.soil[i] += w.grass[i] + w.shrub[i] + w.litter[i] + w.fungi[i]; w.grass[i] = w.shrub[i] = w.litter[i] = w.fungi[i] = 0; } }
    let off = 0; for (const l of d.lakes) { let here = 0; for (const k of l.cells) here += Math.max(0, w.water[k] - B) / this.mm; l.offVolume = l.volume - here; off += l.offVolume; }
    this.openBooks();
    // Slope of the ground, from the four neighbors
    this.slope = Float64Array.from({ length: N }, (_, i) => { const c = inner(i), z = P.ground; return Math.hypot(z[c + 1] - z[c - 1], z[c + P.gx] - z[c - P.gx]) / (2 * cell); });
    this.kind = new Uint8Array(N); this.areas = LIMITS.map(() => null); this.before = LIMITS.map(() => null); this.queue = new Int32Array(N); this.lift = 0;
    w.runoff = () => this.runoff(); w.walk = (i, x, y) => this.walk(i, x, y); w.cutOff = (i, j) => this.cutOff(i, j); w.climb = (i, m, far, x, y) => this.climb(i, m, far, x, y); w.ashore = (i, x, y, grown) => this.ashore(i, x, y, grown);
    d.rivers(w.water, B); this.mapAreas();
  }
  // Start counting water from what is here now
  openBooks() { const { w, d } = this; w.waterIn = w.waterOut = 0; for (const k of ['rain', 'dry', 'out']) d.books[k] = 0; this.crossed = { into: 0, from: 0 }; this.held0 = w.waterHeld() / this.mm + d.held(); }
  // ---- Water: called by the ecosystem at the end of each day's weather, in place of its own runoff
  runoff() { const { w, d } = this, usual = this.usual.rain, r = d.day(w.water, { T: w.T, sun: w.sun, wet: usual > 0 ? w.now.rain / usual : 0 }); w.waterIn += r.into * this.mm; w.waterOut += r.from * this.mm; this.crossed.into += r.into; this.crossed.from += r.from; this.mapAreas(); this.strand(); }
  /* All water since the visit began, m3. gap is what is unaccounted for, as a share of all water that was here or came */
  water() { const { w, d, mm, crossed, held0 } = this, b = d.books, fell = w.waterIn / mm - crossed.into + b.rain, dried = w.waterOut / mm - crossed.from + b.dry, held = w.waterHeld() / mm + d.held(); return { held0, fell, dried, left: b.out, held, into: crossed.into, from: crossed.from, gap: (held0 + fell - dried - b.out - held) / (Math.abs(held0) + fell) }; }

  // ---- Walking
  // Places that a kind of this size can reach from each other have one number. 0: too deep. It is worked out again only when the water has changed enough to matter
  mapAreas() { const { d, kind } = this; let same = this.known; for (let i = 0; i < kind.length; i++) { const v = d.deep[i]; let k = 0; while (k < LIMITS.length && v > LIMITS[k]) k++; if (kind[i] !== k) { kind[i] = k; same = false; } } if (!same) { this.before = this.areas; this.areas = LIMITS.map(() => null); this.known = true; this.moved = true; } }
  area(k) { if (this.areas[k]) return this.areas[k]; const { W, H, kind, queue } = this, N = W * H, a = this.areas[k] = new Int32Array(N); let id = 0;
    for (let s = 0; s < N; s++) { if (a[s] || kind[s] > k) continue; let p = 0, q = 0; a[s] = ++id; queue[q++] = s; while (p < q) { const i = queue[p++], x = i % W; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !a[j] && kind[j] <= k) { a[j] = id; queue[q++] = j; } } } return a; }
  size(grown) { const l = STAND * Math.cbrt(grown); let k = 0; while (k + 1 < LIMITS.length && LIMITS[k + 1] <= l) k++; return k; }
  cell(i) { return this.w.cellOf(this.w.a.x[i], this.w.a.y[i]); }
  cutOff(i, j) { const A = this.w.a, a = this.area(this.size(A.adult[i])); return a[this.cell(i)] !== a[this.cell(j)]; }
  // Straight from (x0, y0) to where the animal wants to be, cell by cell, side by side only. It stops in front of the first one that is too deep. True if it was stopped
  walk(i, x0, y0) { const { w, W, kind } = this, A = w.a, x1 = A.x[i], y1 = A.y[i], k = this.size(A.adult[i]), dx = x1 - x0, dy = y1 - y0, sx = Math.sign(dx), sy = Math.sign(dy); let x = Math.min(W - 1, x0 | 0), y = Math.min(this.H - 1, y0 | 0), tx = dx ? ((dx > 0 ? x + 1 : x) - x0) / dx : Infinity, ty = dy ? ((dy > 0 ? y + 1 : y) - y0) / dy : Infinity;
    const X = Math.min(W - 1, x1 | 0), Y = Math.min(this.H - 1, y1 | 0), stop = t => { const q = Math.max(0, t - 1e-6 / (Math.hypot(dx, dy) || 1)); A.x[i] = Math.min(x + 1 - 1e-7, Math.max(x, x0 + q * dx)); A.y[i] = Math.min(y + 1 - 1e-7, Math.max(y, y0 + q * dy)); return true; };
    for (let n = 0; n < 4000 && (x !== X || y !== Y); n++) { const side = x !== X && (y === Y || tx <= ty), t = side ? tx : ty, nx = side ? x + sx : x, ny = side ? y : y + sy, j = ny * W + nx, now = kind[y * W + x]; if (kind[j] > k && !(now > k && kind[j] <= now)) return stop(Math.min(1, t)); x = nx; y = ny; if (side) tx += 1 / Math.abs(dx); else ty += 1 / Math.abs(dy); } return false; }
  // Energy for climbing, MJ. far: meters walked today
  climb(i, m, far, x0, y0) { const { w, slope, lift } = this, c = this.cell(i), up = far * slope[c] / Math.PI + Math.max(0, w.height[c] - w.height[w.cellOf(x0, y0)]) * 1000, e = m * G * up / MUSCLE * 1e-6; this.lift = lift + e; return e; }
  // Newcomers that would stand in deep water, or past it, start at the nearest place in reach of (x, y)
  ashore(i, x, y, grown) { const { w, W, H } = this, A = w.a, a = this.area(this.size(grown)), from = this.nearest(a, x, y, 0); if (from < 0) return; const c = this.cell(i); if (a[c] === a[from]) return; const t = this.nearest(a, A.x[i], A.y[i], a[from]); A.x[i] = A.px[i] = t % W + 0.5; A.y[i] = A.py[i] = (t / W | 0) + 0.5; }
  nearest(a, x, y, id) { const { W, H } = this, c = this.w.cellOf(x, y); if (id ? a[c] === id : a[c]) return c; let best = -1, far = Infinity; for (let i = 0; i < a.length; i++) if (id ? a[i] === id : a[i]) { const d = (i % W + 0.5 - x) ** 2 + ((i / W | 0) + 0.5 - y) ** 2; if (d < far) { far = d; best = i; } } return best; }
  // When water rises around an animal it steps back to the nearest dry place that it could reach yesterday, never to another shore. If there is none it stays where it is
  strand() { if (!this.moved) return; this.moved = false; const { w, W, H, before, kind } = this, A = w.a; for (let i = 0; i < w.n; i++) { const k = this.size(A.adult[i]), c = this.cell(i); if (kind[c] <= k || !before[k] || !before[k][c]) continue; const id = before[k][c], x = c % W, y = c / W | 0; let best = -1, far = Infinity;
      for (let r = 1; r < 40 && best < 0; r++) for (let v = Math.max(0, y - r); v <= Math.min(H - 1, y + r); v++) for (let u = Math.max(0, x - r); u <= Math.min(W - 1, x + r); u++) { const j = v * W + u, d = (u - x) ** 2 + (v - y) ** 2; if (d < far && kind[j] <= k && before[k][j] === id) { far = d; best = j; } } if (best >= 0) { A.x[i] = best % W + 0.5; A.y[i] = (best / W | 0) + 0.5; } } }

  herd(genes, n, x, y, name) { return this.w.release(genes, n, x, y, name); }
  day() { if (this.sky) { const { w, usual } = this, s = this.sky(w.day); w.climate.rain = usual.rain * s.rain; w.climate.sun = usual.sun * s.sun; } this.w.step(); this.days++; return this; }
}
Object.assign(Visit, { STAND, MUSCLE, LIMITS });
if (node) module.exports = Visit; else root.Visit = Visit;
})(typeof self !== 'undefined' ? self : this);
