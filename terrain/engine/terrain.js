/* terrain.js: Terrain Engine V1. One land that every process reads and changes. No page code, no libraries.

     const t = new Terrain({ ...Terrain.starts.coast.p, seed: 7 });   // or any point of your own, or Terrain.random(12)
     t.step(t.pace());              // years; each process then runs at its own pace
     t.z      height of the ground, m (rock, soil and sand; not ice or water)      t.rock(i)  height of the bare rock
     t.soil, t.sand, t.ice, t.lake  meters on top of each other, all row by row from the north-west corner
     t.biome, t.cover, t.thaw, ...  what the climate makes of each cell        t.summary()  what came out, in words and numbers
     t.window(x, y, width, n)       a finer piece as a land of its own         t.save()     the format of solver 89, for other sims

   HEIGHTS are above `base`, which is the height of the map's low edge above the sea (0 on coasts, where 0 is the sea).
   A CAUSE is anything in Terrain.causes. There are no terrain types in here: "desert" is only a point in that space.

   PROCESSES, in the order they run, and whose they are:
     lift      plates, hotspot, stretching (reused: plates.js) or an even swell from below; the plate bends under the load
     weather   rain: this.weather(land) fills m of rain a year. Now the steady mountain rain of solver 24. A moist-air sim can take its place: see `weather` below
     rivers, settle, glaciers, creep, slides   reused: mountain.js, solvers 22, 23, 25, 26
     weathering  rock turns to soil, slower under deep soil
     sand      cells up to 20 m: dunes.js. Wider cells: sand sheets only (mountain.js, blow); single dunes do not fit in them
     coast     coast.js
     plants, frost   climate.js
   Heights are one number per cell and layer, so there are no caves, arches or overhangs.   UNITS: meters, years, degrees C. */
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports, need = (f, k) => node ? require(f) : root[k];
const Plates = need('./reused/plates.js', 'Plates'), Mountain = need('./reused/mountain.js', 'Mountain'), Dunes = need('./dunes.js', 'Dunes'), Climate = need('./climate.js', 'Climate'), Coast = need('./coast.js', 'Coast'), Slides = need('./slides.js', 'Slides'), Slip = need('./slip.js', 'Slip');
const RAD = Math.PI / 180;
const C = {
  turns: 0.0001, damp: 0.5,        // bare rock turns to soil at 0.1 mm a year, e times slower under each half meter of soil (form and size after Heimsath et al. 1997; from memory)
  K: 1.3e-6 * 1.4,                 // mountain.js cuts by rain; here by runoff, about half of it where K was measured, so K is raised by the square root of 2 (choice)
  flood: 0.05,                     // even where the air could take it all, this share of the rain runs off in storms (choice)
  grit: 0.35,                      // share of what rivers drop in still water that is sand (choice)
  fine: 20, shore: 150             // widest cells for dunes, and for sand moving along a shore, m
};
// The space of causes: name, lowest, highest, unit. Random picks anywhere in it
const CAUSES = {
  lift: ['collide', 'hotspot', 'stretch', 'swell'],
  width: [1500, 340000, 'm'], speed: [0, 80, 'mm/yr'], magma: [0.02, 0.3, 'km3/yr'], uplift: [0, 3, 'mm/yr'], uneven: [0, 1, ''],
  low: [-3000, 500, 'm'], high: [0, 3000, 'm'], bend: [0.5, 8, ''], rough: [0, 400, 'm'], grain: [1000, 20000, 'm'], base: [0, 5000, 'm'],
  hardness: [0.05, 5, ''], patches: [0, 1, ''], sand: [0, 30, 'm'], soil: [0, 5, 'm'],
  latitude: [-85, 85, 'deg'], warmer: [-20, 20, 'C'], seaside: [0, 1, ''], rain: [0.005, 6, 'm/yr'], rainSeason: [-1, 1, ''],
  wind: [0, 14, 'm/s'], windFrom: [0, 360, 'deg'], windSpread: [0, 180, 'deg'], windAll: [0, 1, ''], waves: [0, 5, 'm'],
  gravity: [1, 25, 'm/s2'], air: [0.02, 60, 'kg/m3'] };
const BASE = { seed: 1, n: 130, lift: 'swell', width: 60000, speed: 10, magma: 0.15, uplift: 0.05, uneven: 0.4, low: 0, high: 100, bend: 1, rough: 20, grain: 8000, base: 0, down: 'W', hardness: 1, patches: 0.35, sand: 0, soil: 0.5,
  latitude: 45, warmer: 0, seaside: 0.5, rain: 1, rainSeason: 0, wind: 6, windFrom: 270, windSpread: 0, windAll: 0, waves: 1.5, gravity: 9.81, air: 1.2, plants: true };

class Terrain {
  constructor(p, from) { p = this.p = Object.assign({}, BASE, p); const n = this.n = p.n, N = n * n, cell = this.cell = p.width / (n - 1); this.year = 0; this.owed = 0; this.sinceLook = 1e9;
    this.climate = new Climate(p); const swell = p.lift === 'swell', rand = Mountain.rng(p.seed * 7919 + 13), K = { K: C.K };
    this.pattern = swell ? this.swell(rand) : null; const push = swell ? { crust: 35000, Te: 20000, step: (m, dt, X) => { let s = 0; const U = this.p.uplift / 1000, P = this.pattern; m.rise.fill(0); for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x, r = U * P[i]; m.rise[i] = r; X[i] += r * dt; m.first[i] += r * dt; s += r * dt; } return s; } } : null;   // pushed up from below: it rests on what pushes it, so it does not load the plate
    const m = this.m = new Mountain({ n, cell, seed: p.seed, cause: swell ? 'none' : p.lift, push, patches: p.patches, speed: p.speed, magma: p.magma, hardness: p.hardness, rain: p.rain, windFrom: p.windFrom, wind: 0, temp: 12, flatRain: p.width < 30000, constants: K });
    this.z = m.z; this.ice = m.ice; this.loose = m.loose; this.lake = m.lake; this.flow = m.flow; this.rainfall = m.rainfall; this.sand = new Float32Array(N); this.before = new Float32Array(N); this.born = 0; this.shifted = 0;
    for (const k of ['cover', 'thaw', 'snow', 'npp', 'runoff', 'green', 'fallen']) this[k] = new Float32Array(N); this.biome = new Uint8Array(N); this.frozen = new Uint8Array(N);
    if (swell) this.shape(from, rand); if (!from) { for (let i = 0; i < N; i++) this.loose[i] = this.z[i] > 0 || p.base > 0 ? p.soil : 0; if (p.sand > 0) this.spread(p.sand); }
    else { this.loose.set(from.loose); this.sand.set(from.sand); this.ice.set(from.ice); }
    m.first = Float32Array.from(m.z); m.books.start = m.total(m.z); m.weighed = undefined; m.sunk.fill(0); this.loose0 = m.total(this.loose);
    m.rain = () => { this.weather(this); m.rainAge = 0; }; const drain = m.drain; m.drain = () => { m.rainfall = this.runoff; drain.call(m); m.rainfall = this.rainfall; };
    m.glacier.climate = (z, H, rain, temp, near) => this.snows(z, H, rain, temp, near); m.snowline = rain => this.snowline(rain);
    this.settle(p); this.look(); }

  /* The slot for the air. It must fill land.rainfall, m of water a year in each cell, from land.z + land.ice, land.cell, land.n and land.p.
     Solver 24's steady rain sits here now. The 3D moist-air engine goes in its place: land.weather = land => { land.rainfall.set(...)}.
     Its snow has no use yet: V1's glaciers and snow cover split rain from snow by warmth. */
  weather(land) { Mountain.prototype.rain.call(land.m); }

  // Uplift from below: even, or stronger in some places
  swell(rand) { const { n, p } = this, P = new Float32Array(n * n), a = Mountain.noise(n, rand, 2, 3, 0.5); for (let i = 0; i < n * n; i++) P[i] = Math.max(0, 1 + p.uneven * 1.6 * a[i]); return P; }
  // The slope is ragged (w) from the start; a straight one grows a comb of straight valleys
  // The land before it starts: a slope from the low side to the high side with bumps. The low side is where rivers leave; the others are cuts through a land that goes on
  shape(from, rand) { const { n, p, m } = this, { W, E } = { W: p.down === 'W', E: p.down === 'E' }, side = W || E, wall = side ? 'y' : 'x', w = Mountain.noise(n, rand, 5, 6, 0.6), b = Mountain.noise(n, rand, Math.round(Math.max(3, Math.min(24, p.width / p.grain))), 6, 0.55), z = m.z; m.wall = wall; m.router.wall = wall; m.glacier.wall = wall; m.bend = new Plates.Bend(n, m.cell, 20000, wall);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (from) { z[i] = from.z[i]; continue; } const e = (W ? x : E ? n - 1 - x : p.down === 'N' ? y : n - 1 - y) / (n - 1), d = Math.max(0, Math.min(1, e + 0.22 * w[i] * Math.sin(Math.PI * Math.sqrt(e)))); z[i] = p.low + (p.high - p.low) * (p.bend >= 1 ? 1 - Math.pow(1 - d, p.bend) : Math.pow(d, 1 / p.bend)) + p.rough * b[i] * Math.min(1, 0.3 + 3 * d) + 0.02 * rand(); }
    const edge = []; for (let k = 0; k < n; k++) { const e = { W: [k * n, k * n + 1], E: [k * n + n - 1, k * n + n - 2], N: [k, k + n], S: [(n - 1) * n + k, (n - 2) * n + k] }; for (const s in e) edge.push([...e[s], s === p.down || !!from]); }
    this.held = Float32Array.from(z); m.ring = () => { for (const [i, j, low] of edge) { z[i] = low ? Math.min(this.held[i], z[j] + 1) : z[j]; m.sunk[i] = m.sunk[j]; } }; m.ring(); }
  // Loose sand laid over the ground, deeper in hollows
  spread(depth) { const { n, z, sand, loose, p } = this, N = n * n; let mean = 0; for (const v of z) mean += v / N; const flat = this.cell <= C.fine, rand = Mountain.rng(p.seed + 5), a = flat ? Mountain.noise(n, rand, 14, 3, 0.6) : null; for (let i = 0; i < N; i++) { if (z[i] < 0 && !p.base) continue; const d = flat ? depth * Math.max(0, 1 + 1.5 * a[i] + 0.2 * rand() - 0.1) : Math.max(0, Math.min(3 * depth, depth * (1 + (mean - z[i]) / Math.max(20, p.rough + (p.high - p.low) / 4)))); sand[i] += d; loose[i] += d; z[i] += d; } }

  // Change causes while it runs
  settle(q) { const { p, m, climate } = this; if (q !== p) Object.assign(p, q); climate.set(p); m.set({ speed: p.speed, magma: p.magma, hardness: p.hardness, windFrom: p.windFrom, rain: p.rain, temp: climate.sea - climate.c.lapse * p.base }); m.rainRate = p.rain; m.c.air = p.air;
    const w = this.winds = Terrain.winds(p), c = { g: p.gravity, air: p.air }; let x = 0, y = 0, s = 0; for (const a of w) { x += Math.sin(a.from * RAD) * a.share; y += Math.cos(a.from * RAD) * a.share; s += a.share; } this.resultant = Math.hypot(x, y) / s;
    if (this.cell <= C.fine && Number.isInteger(Math.log2(this.n - 2))) { if (!this.dunes) this.dunes = new Dunes({ n: this.n - 2, cell: this.cell, wind: p.wind, winds: w, constants: c, wobble: 12, turn: 1 }); Object.assign(this.dunes.c, c); this.dunes.L = 2 * this.dunes.c.grain * this.dunes.c.quartz / p.air; this.dunes.setWinds(p.wind, w); m.wind = 0; } else { m.wind = p.wind; m.c.along = Math.max(0.02, this.resultant); m.c.ut = Dunes.threshold(Object.assign({}, Dunes.C, c)); }
    if (!this.coast) this.coast = new Coast({ n: this.n, cell: this.cell, z: this.z, loose: this.loose, soft: m.soft, hardness: p.hardness }); this.coast.hardness = p.hardness; this.coast.setWaves(p.waves, 4 + 2.6 * Math.sqrt(p.waves), w);
    this.rainNow(); return this; }
  set(q) { return this.settle(q); }
  rainNow() { this.weather(this); this.m.rainAge = 0; this.live(); this.m.drain(); }
  // The sea rises (or falls) by d meters: every height is measured from it
  sea(d) { const { z, m, n } = this; for (let i = 0; i < n * n; i++) { z[i] -= d; m.first[i] -= d; if (this.held) this.held[i] -= d; } m.books.start -= d * (n - 2) ** 2; this.shifted += d; m.ring(); this.look(); return this; }

  /* A year's snow and melt, m of ice. The same degree-day sums as mountain.js, but with this climate's own summers and winters: there the seasons are fixed at 8 C up and down,
     which buries every cold inland plain in ice. FIT: 3 mm of snow or 8 mm of ice melted for each degree and day (mountain.js) */
  melts() { const swing = this.climate.swing, wet = this.p.rainSeason, key = swing.toFixed(1) + '/' + wet.toFixed(2); if (this.melting && this.melting.key === key) return this.melting; const N = 1001, snow = new Float32Array(N), days = new Float32Array(N), c = this.m.c;
    for (let i = 0; i < N; i++) { const T = -50 + i * 0.1; let s = 0, p = 0, W = 0, R = 0; for (let d = 0; d < 24; d++) { const u = -Math.cos((d + 0.5) / 12 * Math.PI), rain = Math.max(0, 1 + wet * u); for (let q = -8; q <= 8; q++) { const e = q / 2.5, w = Math.exp(-e * e / 2), t = T + swing * u + c.sigma * e; W += w; R += w * rain; s += w * rain * Math.min(1, Math.max(0, 1 - t / 2)); p += w * Math.max(0, t); } } snow[i] = s / R; days[i] = p / W * 365.25; } return this.melting = { key, snow, days }; }
  balance(T, rain) { const m = this.melting || this.melts(), c = this.m.c, i = Math.max(0, Math.min(1000, Math.round((T + 50) / 0.1))), snow = rain * m.snow[i] / 0.91, dd = m.days[i], melt = dd * c.ddSnow; return melt <= snow ? snow - melt : -(dd - snow / c.ddSnow) * c.ddIce; }
  snows(z, H, rain, temp, near) { this.melts(); const { b, n, lo, hi } = this.m.glacier, L = this.m.c.lapse, w = 1025 / 910, bal = i => z[i] < 0 && !this.p.base && H[i] < -z[i] * w ? -50 : this.balance(temp - L * (z[i] + H[i]), rain[i]); if (near) { for (let y = 1; y < n - 1; y++) for (let x = lo[y], i = y * n + x; x <= hi[y]; x++, i++) b[i] = bal(i); return; } for (let i = 0; i < b.length; i++) b[i] = bal(i); }
  snowline(rain) { this.melts(); const m = this.m, f = h => this.balance(m.temp - m.c.lapse * h, rain || this.p.rain); if (f(0) > 0) return 0; if (f(9000) < 0) return null; let a = 0, b = 9000; while (b - a > 1) { const h = (a + b) / 2; if (f(h) < 0) a = h; else b = h; } return b; }

  // What the climate makes of each cell: plants, water left for the rivers, frozen ground
  live() { const { n, z, ice, rainfall, loose, climate, p } = this, T = climate.table(), N = n * n; for (let i = 0; i < N; i++) { const h = z[i] + p.base, r = rainfall[i], s = loose[i], k = T.index(h, r, s); this.runoff[i] = Math.max(C.flood * r, r - T.smooth('alpha', h, r, s) * T.smooth('pet', h, r, s)); this.biome[i] = T.biome[k]; this.frozen[i] = T.frozen[k]; this.cover[i] = p.plants && ice[i] < 1 ? T.smooth('cover', h, r, s) * Math.min(1, 0.25 + s * 3) : 0; this.thaw[i] = T.smooth('thaw', h, r, s); this.snow[i] = T.smooth('snow', h, r, s); this.npp[i] = T.smooth('npp', h, r, s); } if (!p.plants) this.biome.fill(0); this.streams(); this.sinceLook = 0; }
  // Streams a hand has set (hands.js): so many m3 a second, spread over a round patch. They feed the rivers like rain that runs off
  streams() { const l = this.p.springs, { n, cell } = this; this.fed = !!(l && l.length); if (this.fed) for (const s of l) { const R = Math.max(s.r, cell * 0.5), f = []; for (let b = 1; b < n - 1; b++) for (let a = 1; a < n - 1; a++) if (Math.hypot(a * cell - s.x, b * cell - s.y) <= R) f.push(b * n + a); if (!f.length) f.push(Math.max(1, Math.min(n - 2, Math.round(s.y / cell))) * n + Math.max(1, Math.min(n - 2, Math.round(s.x / cell)))); for (const i of f) this.runoff[i] += s.q * 3.15576e7 / f.length / cell ** 2; } }
  look() { this.live(); this.m.drain(); return this; }

  // Years that suit one tick of this map: about as much as its fastest process can show
  pace() { if (this.dunes && this.hasSand()) return 0.5; const shore = this.hasSea() && this.cell <= C.shore; return shore ? (this.p.sand > 0 ? 1 : 50) : Math.max(200, Math.min(20000, this.cell * 12)); }
  hasSand() { let s = 0; for (const v of this.sand) s += v; return s / this.sand.length > 0.02; }
  hasSea() { if (this.p.base > 0) return false; let s = 0; for (let i = 0; i < this.z.length; i++) if (this.z[i] < -0.5) s++; return s > this.z.length / 200; }

  /* One tick. Fast parts (dunes, shore) take every year; the slow ones wait until enough years have gathered to be worth a step */
  step(years) { const t0 = Date.now(), slow = this.dunes && this.hasSand() ? 100 : this.hasSea() && this.cell <= C.shore ? 200 : 0; this.owed += years; this.year += years;
    if (this.dunes && this.p.wind > 0 && years < 5000) this.blow(years); const sea = this.hasSea(); if (sea && this.p.waves > 0 && years < slow) this.waves(years);
    if (this.owed >= slow && this.owed > 0) { let left = this.owed; this.owed = 0; const most = Math.max(200, this.cell * 40); while (left > 1e-6) { const dt = Math.min(left, most); this.slow(dt, sea && !(years < slow)); left -= dt; } } this.ms = Date.now() - t0; return this; }
  slow(dt, sea) { const { m } = this; m.year = this.year; if ((m.rainAge += dt) > 50000 || this.sinceLook > 20) { this.weather(this); m.rainAge = 0; this.live(); } this.sinceLook++;
    m.lift(dt); this.mark(); m.drain(); m.rivers(dt); m.settle(); this.share(C.grit); m.glaciers(dt); this.trim(); m.creep(dt); this.share(0); m.slides(); this.share(0); if (m.wind > 0) { this.mark(); m.blow(dt); this.share(1); }
    this.rot(dt); if (sea && this.p.waves > 0) this.waves(dt); this.live(); m.drain(); }
  // Loose ground is soil and sand together. After a process changed it: what went came off the top, sand first; of what came, `grit` is sand under water, and all of it with wind
  mark() { this.before.set(this.loose); }
  share(grit) { const { loose, sand, before, lake, z } = this; for (let i = 0; i < loose.length; i++) { const d = loose[i] - before[i]; if (d < 0) sand[i] = Math.max(0, sand[i] + d); else if (d > 0 && (grit === 1 || lake[i] > 0.01 || z[i] < 0.5 && !this.p.base)) sand[i] += d * grit; if (sand[i] > loose[i]) sand[i] = loose[i]; before[i] = loose[i]; } }
  // At the cut edges of the map the ice solver can heap ice up in single cells, because nothing can flow on. There the ice is held to that of the next cell inside. SIMPLIFIED: the ice goes on past the edge
  trim() { const { n, ice } = this; for (let k = 1; k < n - 1; k++) for (const [i, j] of [[n + k, 2 * n + k], [(n - 2) * n + k, (n - 3) * n + k], [k * n + 1, k * n + 2], [k * n + n - 2, k * n + n - 3]]) if (ice[i] > ice[j] + 20) ice[i] = ice[j]; }
  // Rock turns to soil in place. Exact for dh/dt = P exp(-h / h0)
  rot(dt) { const { n, loose, ice, z } = this, P = C.turns * dt / C.damp; let s = 0; for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x, h = loose[i]; if (h > 8 || ice[i] > 5 || z[i] < 0 && !this.p.base) continue; const d = C.damp * Math.log(Math.exp(h / C.damp) + P) - h; loose[i] += d; s += d; } this.born += s; }
  blow(years) { const { n, dunes: d, sand, z, loose, p } = this, M = n - 2, T = this.climate, mid = (n >> 1) * n + (n >> 1); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (y + 1) * n + x + 1, k = y * M + x; d.sand[k] = sand[i]; d.base[k] = z[i] - sand[i]; }
    const cap = p.plants ? Math.max(0, this.cover[mid] - 0.08) : 0; if (cap > 0) { if (!d.plants) d.plants = new Float32Array(M * M); d.maxCover = cap; d.grow = 12 * this.npp[mid] * cap; } else d.plants = null;   // plant height gained a year: 12 m for each kg/m2 of growth and full cover (choice, so that rain of 0.3 to 1 m gives the 10 to 80 m a year of Duran and Herrmann)
    d.advance(years); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (y + 1) * n + x + 1, k = y * M + x, q = d.sand[k] - sand[i]; sand[i] = d.sand[k]; z[i] += q; loose[i] = Math.max(sand[i], loose[i] + q); this.green[i] = d.plants ? d.plants[k] : 0; } this.m.ring(); }
  waves(years) { this.mark(); this.coast.advance(years, 0, this.cell > C.shore ? 0 : years <= 10 ? years : 1); this.share(0.7); this.m.ring(); }

  /* A slope lets go: slip.js, for any size on any map. kind 'snow', 'soil' or 'rock', near (x, y), in a ring of `radius`. wet: 0 to 1. o: { deep, phi }.
     Returns { run: Slip, take, vol } to advance and draw, or { why }; land(event) then lays down what came to rest */
  letGo(kind, x, y, radius, wet, o) { const run = new Slip(this, kind, x, y, radius, Object.assign({ wet }, o)); return run.why ? { why: run.why } : { kind, vol: run.vol, run, get take() { return run.take; } }; }
  land(e) { const { z, loose, sand, m } = this, h = e.run.h; if (e.kind === 'snow') { for (let i = 0; i < h.length; i++) this.fallen[i] = h[i]; return this; } let rock = 0; for (let i = 0; i < h.length; i++) { const t = e.take[i]; if (t > 0) { const l = Math.min(loose[i], t); loose[i] -= l; sand[i] = Math.min(sand[i], loose[i]); rock += t - l; } if (h[i] > 0) loose[i] += h[i]; z[i] += h[i] - t; } m.books.out += e.run.gone / this.cell ** 2 + Terrain.rim(h, this.n); this.born += rock; this.look(); return this; }

  // Hand tools: meters of ground, of one layer, over a round brush. layer: 'rock', 'sand', 'soil', 'ice'
  brush(layer, x, y, radius, meters) { const { n, cell, z, m } = this, r = Math.max(radius, cell * 0.8), a0 = Math.max(1, Math.floor((x - r) / cell)), a1 = Math.min(n - 2, Math.ceil((x + r) / cell)), b0 = Math.max(1, Math.floor((y - r) / cell)), b1 = Math.min(n - 2, Math.ceil((y + r) / cell)); for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const q = Math.hypot(a * cell - x, b * cell - y) / r; if (q >= 1) continue; const i = b * n + a, d = meters * (1 - q * q) ** 2; let was = 0;
      if (layer === 'ice') { this.ice[i] = Math.max(0, this.ice[i] + d); continue; } if (layer === 'rock') { z[i] += d; m.books.added += d; continue; } if (layer === 'sand') { was = this.sand[i]; this.sand[i] = Math.max(0, was + d); was = this.sand[i] - was; } else was = Math.max(-(this.loose[i] - this.sand[i]), d); this.loose[i] += was; z[i] += was; m.books.added += was; this.loose0 += was; } m.ring(); return this; }

  /* A finer piece as a land of its own: straight lines between points (bicubic for the ground), so no detail is made up. The rest grows as it runs.
     Its edges keep their height. Water from upstream outside the piece is left out. */
  window(x, y, width, n) { n = n || this.n; const S = { z: 0, loose: 0, sand: 0, ice: 0 }, w = this.n, src = this.cell, c = width / (n - 1); for (const k in S) { S[k] = new Float32Array(n * n); for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) S[k][b * n + a] = (k === 'z' ? cubic : Mountain.sample)(this[k], w, src, x + a * c, y + b * c); } let low = 1e9, wet = false, up = 0; for (const v of S.z) { if (v < low) low = v; }
    const i = Math.min(w * w - 1, Math.round((y + width / 2) / src) * w + Math.round((x + width / 2) / src)); up = Math.max(0, this.m.rise[i] * 1000 || 0); wet = !this.p.base && low < 0; const base = wet ? 0 : this.p.base + Math.floor(low) - 1; if (!wet) for (let k = 0; k < n * n; k++) S.z[k] -= base - this.p.base;
    const t = new Terrain(Object.assign({}, this.p, { cut: true, n, width, lift: 'swell', uplift: Math.min(3, up), uneven: 0, base, sand: 0, springs: (this.p.springs || []).filter(s => s.x > x && s.x < x + width && s.y > y && s.y < y + width).map(s => ({ x: s.x - x, y: s.y - y, r: s.r, q: s.q })), rain: Math.max(0.005, this.rainfall[i]) }), S); t.year = 0; t.parent = { x, y, width }; return t; }

  // Rock, soil and sand: what came in, what left, what is here. gap: ground unaccounted for, as a share of what moved (of 1 mm over the whole map if less moved)
  budget() { const b = this.m.budget(), m = this.m, k = this.cell ** 2; let air = 0; if (this.dunes) for (const a of this.dunes.aloft) for (const v of a) air += v; const c = this.coast, lost = (c.lost + c.out) / 1e9, moved = Math.max(1e-12 * k * m.z.length, Math.abs(b.added) + b.river + b.slide + b.glacier + b.soil + b.wind + (c.cut + c.moved) / 1e9 + (this.dunes ? this.dunes.total() / 1e9 : 0));
    const left = m.total(m.z) * k / 1e9 - m.books.start * k / 1e9; b.gap = (b.added - b.gone - lost - left - b.sunk - air / 1e9) / moved; b.air = air / 1e9; b.coast = c.cut / 1e9; return b; }

  // The slope of rivers against the area they drain: S = k A^-theta. Real rivers have theta about 0.3 to 0.7, mostly near 0.45
  rivers() { const { n, z, m, cell, lake, ice } = this, R = m.router, bins = new Map(); for (let k = 0; k < R.count; k++) { const i = R.order[k], j = R.to[i], a = m.area[i]; if (j === i || a < 12 || lake[i] > 0.01 || lake[j] > 0.01 || ice[i] > 5 || !(z[i] > z[j])) continue; const b = Math.round(Math.log2(a) * 2), e = bins.get(b) || [0, 0, 0]; e[0] += Math.log(a * cell * cell); e[1] += Math.log((z[i] - z[j]) / R.dist[i]); e[2]++; bins.set(b, e); } let sx = 0, sy = 0, xx = 0, xy = 0, w = 0; for (const [, [a, s, c]] of bins) { if (c < 4) continue; const x = a / c, y = s / c; sx += x; sy += y; xx += x * x; xy += x * y; w++; } return w > 3 ? { theta: -(w * xy - sx * sy) / (w * xx - sx * sx), bins: w } : null; }
  /* What came out. Landform: our own short form of Hammond's rules (gentle ground, height differences within about 6 km), as the World Terrestrial Ecosystems map uses them */
  summary() { const { n, z, ice, sand, lake, cell, p, cover } = this, N = n * n, inner = i => { const x = i % n, y = i / n | 0; return x > 0 && y > 0 && x < n - 1 && y < n - 1; }; let high = 0, top = -1e9, low = 1e9, land = 0, sea = 0, wet = 0, iced = 0, sandy = 0, perma = 0, gentle = 0, green = 0, area = 0, sum = 0; const kinds = {}, hs = [];
    for (let i = 0; i < N; i++) { if (!inner(i)) continue; area++; if (z[i] < 0 && !p.base) { sea++; continue; } const h = z[i] + ice[i]; land++; hs.push(h); if (h > top) top = h; if (h < low) low = h; sum += h; if (lake[i] > 0.1) { wet++; continue; } if (ice[i] > 5) iced++; if (sand[i] > 0.3 && (cover[i] < 0.5 || this.dunes)) sandy++; if (this.frozen[i] === 2) perma++; if (Math.hypot(z[i + 1] - z[i - 1], z[i + n] - z[i - n]) / (2 * cell) < 0.08) gentle++; green += cover[i]; const b = ice[i] > 5 ? 'ice' : Climate.BIOMES[this.biome[i]]; kinds[b] = (kinds[b] || 0) + 1; }
    const r = Math.max(1, Math.round(3000 / cell)), rel = []; for (let y = r; y < n - r; y += Math.max(1, r)) for (let x = r; x < n - r; x += Math.max(1, r)) { if (z[y * n + x] < 0 && !p.base) continue; let a = 1e9, b = -1e9; for (let j = Math.max(1, y - r); j <= Math.min(n - 2, y + r); j += Math.max(1, r >> 2)) for (let i = Math.max(1, x - r); i <= Math.min(n - 2, x + r); i += Math.max(1, r >> 2)) { const h = z[j * n + i]; if (h < 0 && !p.base) continue; if (h < a) a = h; if (h > b) b = h; } rel.push(b - a); } if (!rel.length) rel.push(land ? top - low : 0); rel.sort((a, b) => a - b); hs.sort((a, b) => a - b); const relief = rel[rel.length * 0.6 | 0], flat = gentle / Math.max(1, land - wet), mid = hs[hs.length >> 1], half = (hs[hs.length * 0.02 | 0] + hs[hs.length * 0.98 | 0]) / 2; for (let i = 0; i < N; i++) if (inner(i) && z[i] > half && (z[i] > 0 || p.base) && lake[i] <= 0.1 && Math.hypot(z[i + 1] - z[i - 1], z[i + n] - z[i - n]) / (2 * cell) < 0.08) high++; const upper = high / Math.max(1, gentle);
    const landform = relief < 90 ? 'plains' : relief < 900 && flat > 0.5 && upper > 0.5 ? 'tablelands' : relief < 300 ? 'hills' : 'mountains', i0 = N / 2 + n / 2 | 0, h = (mid || 0) + p.base; let rain = 0; for (let i = 0; i < N; i++) rain += this.rainfall[i] / N; const at = this.climate.at(h, rain, 1), list = Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v / Math.max(1, land - wet)]);
    const full = this.cell <= C.fine && sandy / Math.max(1, land) > 0.05 && this.dunes ? (this.blowSync(), this.dunes.expected()) : null; return { year: this.year, top: (land ? top : 0) + p.base, low: (land ? low : 0) + p.base, relief, landform, land: land / area, sea: sea / area, lakes: wet / Math.max(1, land), ice: iced / Math.max(1, land), sand: sandy / Math.max(1, land), frozen: perma / Math.max(1, land), cover: green / Math.max(1, land), gentle: flat, biomes: list, region: Climate.region(at), temp: at.temp, coldest: at.coldest, warmest: at.warmest, rain, resultant: this.resultant, dunes: full, rivers: this.rivers(), snowline: this.m.snowline() }; }
  blowSync() { const { n, dunes: d } = this, M = n - 2; for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = (y + 1) * n + x + 1; d.sand[y * M + x] = this.sand[i]; d.base[y * M + x] = this.z[i] - this.sand[i]; } return d; }
  /* The whole state, to go on from later: undo, or a start that opens already grown. packed: 16 bits a number, as text for a file (heights to about 0.1 m); else exact copies.
     Terrain.open(state) gives the land back. Not kept: where the dice of the plates stood, so new volcanoes fall elsewhere than in an unbroken run */
  state(packed) { const pack = packed ? squeeze : a => a.slice(), walk = (o, d) => { const r = {}; for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'number' || typeof v === 'boolean') { if (k !== 'n' && k !== 'cell') r[k] = v; } else if (ArrayBuffer.isView(v)) { if (KEEP.has(k)) r[k] = pack(v); } else if (Array.isArray(v)) { if (LISTS.has(k)) r[k] = v.length && ArrayBuffer.isView(v[0]) ? { list: packed ? [] : v.map(pack) } : JSON.parse(JSON.stringify(v)); } else if (v && typeof v === 'object' && d < 2 && !SKIP.has(k)) r[k] = walk(v, d + 1); } return r; };
    const own = {}; for (const k of ['year', 'owed', 'born', 'shifted', 'loose0', 'green']) own[k] = typeof this[k] === 'number' ? this[k] : pack(this[k]); own.sand = pack(this.sand); if (this.held) own.held = pack(this.held); const c = this.coast; return { p: JSON.parse(JSON.stringify(this.p)), own, m: walk(this.m, 0), dunes: this.dunes ? walk(this.dunes, 1) : null, coast: { lost: c.lost, cut: c.cut, out: c.out, moved: c.moved } }; }
  // For other sims: the format of a saved mountain, which solver 89 (handoff.js) opens, with our own layers beside it
  save() { this.look(); const o = this.m.save(), pack = (a, s) => { const u = new Uint16Array(a.length); for (let i = 0; i < u.length; i++) u[i] = Math.max(0, Math.min(65535, Math.round(a[i] / s))); let t = ''; const b = new Uint8Array(u.buffer); for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(t); }; o.wall = this.m.wall; o.temp = this.m.temp; o.swing = this.climate.swing; o.terrain = { engine: 'Terrain Engine V1', causes: this.p, base: this.p.base, scale: { sand: 0.01, cover: 0.001, biome: 1 }, sand: pack(this.sand, 0.01), cover: pack(this.cover, 0.001), biome: pack(this.biome, 1), biomes: Climate.BIOMES }; return o; }
}
const KEEP = new Set('z loose ice sunk first cut load C hold u v T wide sunkWide top far sand base plants'.split(' ')), LISTS = new Set('S faults mark vents from at dir winds aloft'.split(' ')), SKIP = new Set('c o router glacier bend push gale constants'.split(' '));
function squeeze(a) { let lo = 1e30, hi = -1e30; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } if (lo === hi) return { n: a.length, lo, s: 0 }; const s = (hi - lo) / 65535, u = new Uint16Array(a.length), b = new Uint8Array(u.buffer); for (let i = 0; i < u.length; i++) u[i] = Math.round((a[i] - lo) / s); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return { n: a.length, lo, s, d: btoa(t) }; }
function fill(a, q) { if (ArrayBuffer.isView(q)) { a.set(q); return; } if (!q.d) { a.fill(q.lo); return; } const t = atob(q.d), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); const u = new Uint16Array(b.buffer); for (let i = 0; i < u.length; i++) a[i] = q.lo + u[i] * q.s; }
// Meters lying in the outer ring of cells, which the books count as gone from the map
Terrain.cubic = cubic;
Terrain.rim = function (h, n) { let s = 0; for (let k = 0; k < n; k++) s += h[k] + h[(n - 1) * n + k] + (k && k < n - 1 ? h[k * n] + h[k * n + n - 1] : 0); return s; };
Terrain.open = function (s) { const N = s.p.n ** 2, no = () => new Float32Array(N), t = new Terrain(s.p, s.p.cut ? { z: no(), loose: no(), sand: no(), ice: no() } : undefined), put = (o, q) => { for (const k in q) { const v = q[k]; if (typeof v !== 'object' || v === null) o[k] = v; else if (ArrayBuffer.isView(v) || v.n !== undefined && v.lo !== undefined) { if (!o[k] || o[k].length !== (v.n || v.length)) o[k] = new Float32Array(v.n || v.length); fill(o[k], v); } else if (Array.isArray(v)) o[k] = JSON.parse(JSON.stringify(v)); else if (v.list) { if (v.list.length) v.list.forEach((a, i) => { if (o[k][i]) o[k][i].set(a); else o[k][i] = a.slice(); }); } else if (o[k]) put(o[k], v); } };
  put(t.m, s.m); put(t, s.own); if (s.dunes && t.dunes) put(t.dunes, s.dunes); put(t.coast, s.coast); for (let i = 0; i < N; i++) t.sand[i] = Math.min(t.sand[i], t.loose[i]); t.melting = null; t.settle(s.p); t.look(); if (typeof (s.own.sand || {}).d === 'string') { t.m.books.start = t.m.total(t.m.z); for (const k in t.m.books) if (k !== 'start') t.m.books[k] = 0; Object.assign(t.coast, { lost: 0, cut: 0, out: 0, moved: 0 }); t.m.books.start += t.m.total(t.m.sunk) + t.m.total(t.m.load); } return t; };
function cubic(a, n, cell, x, y) { const u = Math.max(0, Math.min(n - 1.001, x / cell)), v = Math.max(0, Math.min(n - 1.001, y / cell)), i = u | 0, j = v | 0, s = u - i, t = v - j, w = t => [(-t + 2 * t * t - t ** 3) / 2, (2 - 5 * t * t + 3 * t ** 3) / 2, (t + 4 * t * t - 3 * t ** 3) / 2, (-t * t + t ** 3) / 2], p = w(s), q = w(t); let o = 0; for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) o += p[c] * q[b] * a[Math.max(0, Math.min(n - 1, j + b - 1)) * n + Math.max(0, Math.min(n - 1, i + c - 1))]; return o; }
/* The year's winds: one direction, two that stand `windSpread` degrees apart, and a share `windAll` spread over five directions all round */
Terrain.winds = function (p) { const a = p.windSpread > 5 ? [[p.windFrom - p.windSpread / 2, 0.5], [p.windFrom + p.windSpread / 2, 0.5]] : [[p.windFrom, 1]], w = a.map(([f, s]) => ({ from: (f + 360) % 360, share: s * (1 - p.windAll) })); if (p.windAll > 0) for (let k = 0; k < 5; k++) w.push({ from: (p.windFrom + 36 + 72 * k) % 360, share: p.windAll / 5 }); return w.filter(q => q.share > 0.001); };
/* Runs a start: calls back after each tick; return false to stop */
Terrain.prototype.run = function (s, each) { const go = (years) => { const end = this.year + years; while (this.year < end - 1e-6) { this.step(Math.min(end - this.year, Math.max(this.pace(), years / 150))); if (each && each(this) === false) return false; } return true; }; if (go(s.years)) for (const t of [].concat(s.then || [])) { const { years, ...q } = t; this.set(q); if (!go(years)) break; } return this; };
/* Any point of the space of causes. Ranges are wide on purpose; what grows there is up to the laws */
Terrain.random = function (seed, n) { const r = Mountain.rng(seed * 104729 + 7), u = (a, b) => a + (b - a) * r(), lg = (a, b) => Math.exp(u(Math.log(a), Math.log(b))), k = r(), lift = k < 0.18 ? 'collide' : k < 0.3 ? 'hotspot' : k < 0.45 ? 'stretch' : 'swell', small = lift === 'swell' && r() < 0.3, coast = lift === 'swell' && !small && r() < 0.45, lat = u(-80, 80), p = { seed, n: n || 130, lift, latitude: lat, warmer: u(-5, 5), seaside: r(), rain: lg(0.02, 4), rainSeason: u(-0.8, 0.8), wind: u(3, 9), windFrom: u(0, 360), windSpread: r() < 0.5 ? 0 : u(30, 170), windAll: r() < 0.6 ? 0 : r(), hardness: lg(0.15, 3), patches: r() * 0.6, waves: u(0.5, 3), down: 'WENS'[r() * 4 | 0], sand: 0 };
  if (lift === 'collide') Object.assign(p, { width: u(190000, 280000), speed: lg(2, 40) }); else if (lift === 'hotspot') Object.assign(p, { width: 340000, speed: u(40, 110), magma: lg(0.05, 0.25) }); else if (lift === 'stretch') Object.assign(p, { width: u(110000, 160000), speed: lg(0.5, 3) });
  else if (small) Object.assign(p, { width: 2000, n: n > 200 ? 258 : 130, uplift: 0, low: 0, high: u(0, 6), rough: u(0, 3), base: u(10, 1500), sand: lg(0.5, 20), rain: lg(0.01, 0.8), latitude: u(-45, 45) });
  else if (coast) { const w = lg(8000, 90000); Object.assign(p, { width: w, low: -u(20, 60) - w / 1500, high: lg(20, 900), rough: lg(4, 250), bend: u(0.6, 3), uplift: lg(0.02, 1.5), uneven: r() }); }
  else Object.assign(p, { width: lg(8000, 120000), low: 0, high: lg(10, 1800), rough: lg(4, 200), bend: lg(0.6, 7), uplift: lg(0.01, 1), uneven: r(), base: lg(20, 3000), sand: r() < 0.3 ? u(0, 15) : 0 }); return p; };

/* Named starting points. Each is only a point in the space of causes and an age at which to stop and look. then: how the climate changes at the end, and for how long it then runs on */
const S = (name, about, years, p, then) => ({ name, about, years, p, then });
const starts = {
  alps: S('Alpine range', 'Two plates close at 12 mm a year in a cool wet climate.', 2.5e6, { lift: 'collide', width: 256000, speed: 12, latitude: 46, warmer: -3, rain: 1.6, seaside: 0.5, windFrom: 300 }),
  pnw: S('Pacific Northwest coast', 'Wet winds off a cold sea climb a young coast range at 47 degrees.', 5e5, { width: 70000, low: -620, high: 800, rough: 260, bend: 1.2, uplift: 1.1, uneven: 0.9, latitude: 47.5, warmer: 2.5, seaside: 0.92, rain: 2.6, rainSeason: -0.55, windFrom: 250, wind: 7, waves: 2.8, hardness: 0.8 }, { years: 15000, warmer: 5 }),
  valley: S('High valley', 'Six kilometers of steep, snowy mountain. Set off avalanches and landslides here.', 6e4, { width: 6000, low: 0, high: 900, rough: 400, grain: 1300, bend: 1, base: 1300, uplift: 1.5, uneven: 0.5, latitude: 46.5, warmer: 1, seaside: 0.45, rain: 1.5, rainSeason: -0.2, hardness: 0.6, soil: 0.8 }),
  islands: S('Island chain', 'A plate slides over a hotspot at 90 mm a year.', 3.2e6, { lift: 'hotspot', width: 340000, speed: 90, magma: 0.17, latitude: 20, seaside: 1, rain: 1.8, windFrom: 65, wind: 7, waves: 2.2 }),
  drowned: S('Drowned islands', 'Hilly land cut by rivers, then flooded by the sea.', 3e5, { width: 60000, low: -120, high: 60, rough: 210, bend: 1, uplift: 0.15, latitude: 9, warmer: 0, seaside: 1, rain: 2.6, windFrom: 90, waves: 0.8 }),
  fjords: S('Fjord coast', 'Rivers cut a high coast. An ice age deepens the valleys below the sea. Then it warms, as on coasts with a warm sea current.', 9e5, { width: 50000, low: -260, high: 800, rough: 260, bend: 1.6, uplift: 0.35, uneven: 0.5, latitude: 61, warmer: 9, seaside: 0.85, rain: 1.3, windFrom: 270, waves: 2.5, hardness: 1 }, [{ years: 40000, warmer: 2.5 }, { years: 6000, warmer: 9 }]),
  jungle: S('Jungle hills', 'Hot, wet and soft: rainforest on hills cut by many small rivers.', 4e5, { width: 30000, low: 0, high: 160, rough: 60, base: 80, uplift: 0.25, latitude: -3, seaside: 0.8, rain: 3.2, hardness: 0.5 }),
  plains: S('Plains', 'Hardly any uplift, soft ground, a dry continental climate.', 5e5, { width: 60000, low: 0, high: 60, rough: 9, base: 350, uplift: 0.01, latitude: 41, warmer: -1, seaside: 0.1, rain: 0.42, rainSeason: 0.5, hardness: 0.3, soil: 2 }),
  rolling: S('Rolling plains', 'A little more uplift and rain: low hills, leafy woods and grass.', 6e5, { width: 24000, low: 0, high: 60, rough: 26, base: 220, uplift: 0.05, latitude: 43, seaside: 0.35, rain: 0.68, rainSeason: 0.4, hardness: 0.35, soil: 1.5 }),
  badlands: S('Badlands', 'Very soft rock, rare hard rain, quick cutting.', 40000, { width: 6000, low: 0, high: 110, rough: 8, bend: 5, base: 750, uplift: 0.3, latitude: 43, warmer: 1, seaside: 0.05, rain: 0.28, hardness: 0.04, soil: 0.1 }),
  canyon: S('Cut plateau', 'High flat land with one low side in a dry climate. Rivers eat back into it.', 1.2e6, { warmer: 4, width: 60000, low: 0, high: 1100, rough: 25, bend: 7, base: 700, uplift: 0.05, uneven: 0.2, latitude: 36, seaside: 0.2, rain: 0.13, hardness: 0.7 }),
  basins: S('Rift valleys', 'The crust is pulled apart. Blocks drop between tilted ranges, and the sea gets in.', 2.5e6, { lift: 'stretch', width: 128000, speed: 1.4, latitude: 39, seaside: 0.15, rain: 0.22, windFrom: 260 }),
  barchans: S('Barchan desert', 'One steady wind and little sand on hard ground.', 45, { n: 258, width: 2056, high: 0, rough: 0, base: 300, uplift: 0, latitude: 24, seaside: 0.3, rain: 0.008, sand: 0.9, soil: 0.02, wind: 6.8, windFrom: 270 }),
  sandsea: S('Sand sea', 'One wind and deep sand: long ridges across the wind.', 60, { n: 258, width: 2056, high: 0, rough: 0, base: 300, uplift: 0, latitude: 24, seaside: 0.3, rain: 0.008, sand: 13, soil: 0.02, wind: 6.8, windFrom: 270 }),
  linear: S('Linear dunes', 'Two winds more than a right angle apart: dunes run between them.', 60, { n: 258, width: 2056, high: 0, rough: 0, base: 300, uplift: 0, latitude: -24, seaside: 0.4, rain: 0.02, sand: 3, soil: 0.02, wind: 6.8, windFrom: 270, windSpread: 130 }),
  stars: S('Star dunes', 'Winds from all round: sand heaps up and goes nowhere.', 90, { n: 258, width: 2056, high: 0, rough: 0, base: 400, uplift: 0, latitude: 30, seaside: 0.2, rain: 0.01, sand: 11, soil: 0.02, wind: 6.8, windFrom: 0, windAll: 1 }),
  grassdunes: S('Dunes held by plants', 'The barchan desert with enough rain for grass.', 30, { n: 258, width: 2056, high: 0, rough: 0, base: 20, uplift: 0, latitude: 40, seaside: 0.6, rain: 0.55, sand: 2.5, soil: 0.5, wind: 6.5, windFrom: 270 }),
  tundra: S('Tundra', 'Low land on frozen ground at 70 degrees.', 2e5, { width: 40000, low: -12, high: 70, rough: 24, uplift: 0.01, latitude: 70, warmer: -3.5, seaside: 0.55, rain: 0.3, rainSeason: 0.4, hardness: 0.4, soil: 2, waves: 0.8, down: 'N' }),
  taiga: S('Northern forest', 'Cool and moist at 60 degrees: conifers, lakes and old low hills.', 2.5e5, { width: 50000, low: 0, high: 90, rough: 60, base: 120, uplift: 0.01, latitude: 60, warmer: 3.5, seaside: 0.35, rain: 0.62, rainSeason: 0.2, hardness: 2.5 }),
  icecap: S('Ice cap', 'So cold that the snow of every year stays.', 1.5e5, { width: 120000, low: -150, high: 500, rough: 200, uplift: 0.02, latitude: 76, warmer: -4, seaside: 0.7, rain: 0.5, waves: 1 }),
  capes: S('Sandy capes', 'A sandy coast where most waves come in at a sharp angle.', 150, { width: 16000, low: -14, high: 6, rough: 0.8, uplift: 0, latitude: 34, seaside: 0.9, rain: 1.2, sand: 14, soil: 0.5, waves: 1.6, windFrom: 270, windSpread: 125, wind: 6, down: 'W' }),
  cliffs: S('Chalk cliffs', 'Soft rock against rough seas.', 6000, { width: 9000, low: -60, high: 110, rough: 9, bend: 2.2, uplift: 0.05, latitude: 51, warmer: 5, seaside: 0.8, rain: 0.8, waves: 2.2, windFrom: 250, hardness: 0.35, soil: 0.6 }),
  savanna: S('Savanna', 'Hot, with one wet season.', 5e5, { width: 50000, low: 0, high: 90, rough: 14, base: 300, uplift: 0.02, latitude: -8, seaside: 0.4, rain: 0.8, rainSeason: 0.9, hardness: 1.5, soil: 1 }),
  lagoon: S('Polar desert', 'Cold, dry and windy at 77 degrees south.', 3e5, { width: 50000, low: -100, high: 1300, rough: 200, uplift: 0.03, latitude: -77.5, warmer: -4, seaside: 0.6, rain: 0.05, wind: 8, hardness: 2, waves: 0 }),
  highland: S('High cold plateau', 'A wide plateau at 4,500 m: thin air, grass and frost.', 5e5, { width: 110000, low: 0, high: 350, rough: 170, base: 4400, uplift: 0.1, latitude: 33, warmer: 9, seaside: 0.1, rain: 0.35, rainSeason: 0.8 })
};
starts.polar = starts.lagoon; delete starts.lagoon;
Object.assign(Terrain, { C, causes: CAUSES, base: BASE, starts, Climate, Dunes, Coast, Slides, Slip, Mountain });
if (node) module.exports = Terrain; else root.Terrain = Terrain;
})(typeof self !== 'undefined' ? self : this);
