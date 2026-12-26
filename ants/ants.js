/* Ant colony engine: many small brains, no boss. No drawing. Works in a page (window.AntWorld) and in Node (needs soil.js and trails.js).

   TWO CLOCKS. Walking, digging, scent and fights run in seconds. Life (hunger, eggs, age, water in the soil) runs in days, and one day of life
   passes per DAY = 60 seconds of walking. Real ants rest most of the day and the sim skips that rest: a colony of 100 needs only about 30 full
   crops a day. An ant that walks for the whole shown day pays for walking the whole day.

   ENERGY is in joules. Every joule that comes in is in food, a crop, a body, the brood, a corpse or the heat ledger: books() adds them up.

   Every number is tagged: MEASURED (a source is on the page), LAW, FIT, or MADE (chosen here because no source was found). */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined', Soil = node ? require('./soil.js') : root.AntSoil, Trails = node ? require('./trails.js') : root.AntTrails;
  const { exp, log, sqrt, cos, sin, PI, min, max, hypot, atan2, abs, round, floor } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const C = {
    DAY: 60,                    // MADE: seconds of walking shown per day of life
    CELL: 0.004,                // m
    SPEED: 23.5,                // MEASURED: mm/s, Lasius niger on a trail (2026, Insectes Sociaux)
    SPEED_T: 1.0,               // MEASURED in the Argentine ant: mm/s more for each degree C
    REST: 0.68 * 21.1e-3 * 24,  // MEASURED: 0.68 uL O2/h at 20 C per Lasius niger worker (2024); LAW: 21.1 J per mL O2 when burning sugar. J/day
    Q10: 2,                     // MEASURED: about 1.7 to 2.1 in ants
    SCALE: 0.75,                // MEASURED: resting rate against mass across 391 insects (Chown and others 2007)
    COT: 130,                   // MEASURED: J per kg per m, walking Camponotus (Lipp and others 2005)
    MASS: 2e-6,                 // MADE: kg, a worker. No weight was found
    BODY: 15.4,                 // MADE: J in a worker's body (2 mg, 35% dry, 22 kJ per g dry)
    GROW: 0.5,                  // MADE: part of the food that becomes body; the rest is heat
    CROP: 6,                    // MADE: J in a full crop: 1 uL of 1 M sugar water holds 5.7 J
    EGG: 0.35,                  // MADE: J
    EGGS: 9,                    // MADE: the most eggs a day for one queen; no count was found
    BROOD_DAYS: 45,             // keepers' guides give 6 to 8 weeks from egg to worker in warm nests; no study found. Here: 45 days at 25 C
    COLD: 10,                   // MADE: no growth below this many C, and a straight line above it
    LIFE: 547,                  // MEASURED: workers live 1 to 2 years on average
    QLIFE: 28 * 365,            // MEASURED: up to 28.75 years (Kutter and Stumper 1969)
    ROOM: 1.5,                  // FIT: an ant digs while she keeps meeting more nestmates than this in her cell. Set so that a nest has about 0.2 cm3 for each ant, between the small Pheidole morrisi (0.09) and the big Formica (0.52)
    // Fights, from 10 against 10 battles of Lasius neglectus and L. paralienus (Martelloni and others 2015, table 1).
    KILL: sqrt(7.7388e-5 * 1.211e-3),   // FIT there: kills per second when two equal ants grip each other (the middle of the two species' rates)
    PART: 6.932e-4,             // FIT there: how often a pair lets go, per second
    GANG: [1, 1, 0.22, 3.9],    // FIT there: kill rate of each attacker when 1, 2 or 3 hold the same ant (k3, k8 / 2 and k13 / 3)
    PINNED: 0.037,              // FIT there: an ant held by 2 or more hardly kills any more (k7 / k4)
    STUCK: 0.015,               // FIT there: and such a group hardly ever lets go (k10 / k2)
    BOLD: 0.003,                // FIT: set so that 10 against 10 in a 10 cm dish grip as often as filmed (k1: 0.024 a second). MADE: soldiers 4 times as eager
    GRIPS: 3,                   // MEASURED there: up to 3 or 4 on one
    FIGHT: 20,                  // MADE: fights are shown 20 times faster than filmed, or one would last for days of colony life
    HONEYDEW: 133e-6 * 24 * 0.2 * 16700,   // MEASURED: 133 ug an hour from one Aphis fabae. MADE: a fifth of it is sugar. J/day for each aphid
    MAX: 2600
  };
  const GENES = ['size', 'speed', 'jaws', 'smell', 'soldiers'], LIMIT = { size: [0.7, 1.35], speed: [0.7, 1.4], jaws: [0.6, 1.8], smell: [0.5, 2], soldiers: [0, 0.4] };
  const BASE = { size: 1, speed: 1, jaws: 1, smell: 1, soldiers: 0.08 };
  const REST = 0, NURSE = 1, DIG = 2, HAUL = 3, FORAGE = 4, HOME = 5, GUARD = 6, FIGHT = 7, RAID = 8, BURY = 9, ROAM = 10, FLY = 19, ACTIVE = new Set([FORAGE, HOME, HAUL, RAID, BURY, 12, 13, 14, 16, 17, FLY]);   // 11 to 19 are in jobs.js
  const TASKS = ['resting', 'feeding the young', 'digging', 'carrying dirt out', 'looking for food', 'going home', 'guarding', 'fighting', 'raiding a rival nest', 'carrying out the dead', 'walking around', 'caring for the queen', 'building', 'cleaning', 'helping the hurt', 'farming fungus', 'herding aphids', 'weaving', 'cracking seeds', 'flying away'];
  const STAGES = [
    { name: 'Small nest', need: {}, gift: 'A queen, a few workers and a first room.' },
    { name: 'Big nest', need: { ants: 30, food: 300, space: 60 }, gift: 'The colony can raise young queens, so you can start the next generation.' },
    { name: 'Soldiers', need: { ants: 70, food: 1500, space: 130 }, gift: 'Some of the young now grow into big soldiers.' },
    { name: 'Farming', need: { ants: 130, food: 4000, space: 220 }, gift: 'You can plant aphids. Ants look after them and drink their sugar.' },
    { name: 'Many queens', need: { ants: 220, food: 9000, space: 340 }, gift: 'Young queens can stay and lay eggs here.' },
    { name: 'Super colony', need: { ants: 400, food: 20000, space: 600, queens: 3 }, gift: 'The colony can start more nests that stay friends.' }];
  const Random = seed => { let s = seed >>> 0; const f = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.get = () => s; f.set = v => { s = v >>> 0; }; f.normal = () => sqrt(-2 * log(1 - f())) * cos(2 * PI * f()); return f; };
  const F32 = ['x', 'y', 'z', 'dir', 'crop', 'fat', 'load', 'age', 'life', 'size', 'speed', 'jaws', 'smell', 'meet', 'wait', 'fx', 'fz', 'hx', 'hz', 'trip', 'hurt', 'wound', 'up', 'fy', 'lick'], I32 = ['cell', 'from', 'grip', 'held', 'id', 'pat'], U8 = ['on', 'col', 'kind', 'task', 'place', 'knows', 'carry', 'cast', 'post', 'nursed'];
  // kind: 0 worker, 1 soldier, 2 queen, 3 young queen, 4 male. cast: 0 plain, 1 major, 2 super major, 3 replete. place: 0 in the nest, 1 on the ground, 2 in the hand. carry: 0 nothing, 1 dirt, 2 food, 3 corpse, 4 stolen brood, 5 waste, 6 leaf, 7 seed, 8 own larva. wound: above 0 open, below 0 treated. pat: the hurt ant she cares for. up: height in the air

  class World {
    constructor(o = {}) {
      this.rnd = Random(o.seed ?? 1); this.C = C; this.o = o;
      this.soil = o.soil || new Soil({ rnd: this.rnd, wet: o.wet }); const { W, H, D, Z } = this.soil; Object.assign(this, { W, H, D, Z });
      this.t = 0; this.temp = 25; this.cap = o.cap || 900; this.nature = o.nature ?? true; this.n = 0; this.a = {}; this.next = 1;
      for (const k of F32) this.a[k] = new Float32Array(C.MAX); for (const k of I32) this.a[k] = new Int32Array(C.MAX); for (const k of U8) this.a[k] = new Uint8Array(C.MAX);
      this.a.grip.fill(-1); this.a.pat.fill(-1); this.cols = []; this.rooms = []; this.leaves = []; this.tents = []; this.flight = 0; this.brood = []; this.food = []; this.dead = []; this.plants = []; this.spiders = []; this.news = []; this.log = [];
      this.air = new Float32Array(this.soil.N); this.fresh = new Float32Array(this.soil.N);
      this.inNest = new Int32Array(this.soil.N); this.packed = new Uint8Array(this.soil.N); this.onTop = new Int32Array(W * Z); this.nxt = new Int32Array(C.MAX); this.bhead = new Int32Array(this.soil.N).fill(-1);
      this.alarm = new Trails.Scent(W, Z, { life: 40, D: 0.6 });   // MADE: alarm scent spreads fast and is gone in under a minute or two
      this.heat = 0; this.brought = 0; this.lost = 0; this.clock = { field: 0, soil: 0, scent: 0, life: 0, slow: 0 }; this.count = {}; this.fieldRuns = 0; }
    say(kind, text, at) { text = text[0].toUpperCase() + text.slice(1); this.news.push({ day: this.t / C.DAY, kind, text, at: at || null }); if (this.news.length > 60) this.news.shift(); }
    get day() { return this.t / C.DAY; }

    // ---------- starting things ----------
    colony(o = {}) {
      const a = this.a, W = this.W, id = this.cols.length, x = clamp(round(o.x ?? W / 2), 6, W - 7), z = clamp(round(o.z ?? this.D / 2), min(1, this.D - 1), max(0, this.D - 2)), out = q => this.ring(x, z, q), depth = o.depth || 12;
      const col = { id, name: o.name || 'your colony', genes: { ...BASE, ...o.genes }, color: o.color || '#33261c', rival: !!o.rival, team: o.team ?? id, stage: o.stage || 0, ate: o.stage ? STAGES[o.stage].need.food : 0, born: 0, died: 0, killed: 0, won: 0, trail: new Trails.Scent(W, this.Z), home: new Float32Array(this.soil.N), hx: x, hz: z, qcell: 0, gen: o.gen || 1, gifts: (o.gifts || []).slice(), waste: 0, threat: 0, dug: 0 };
      this.cols.push(col);
      const dig = (a, b, c) => { const i = this.soil.i(a, b, c), k = this.soil.take(i); if (k) this.soil.drop(...out(10), k); };
      let cx = x; for (let q = 1; q <= depth; q++) { dig(cx, this.H - q, z); if (q > 3 && q % 4 === 0) { const nx = clamp(cx + (this.rnd() < 0.5 ? -1 : 1), 4, W - 5); dig(nx, this.H - q, z); cx = nx; } }
      const y = this.H - depth; for (let a = -2; a <= 2; a++) for (let b = 0; b < 2; b++) { dig(cx + a, y, z - b); if (abs(a) < 2) dig(cx + a, y + 1 - 1, z - b); }
      col.qcell = this.soil.i(cx, y, z); this.soil.busy = 200; for (let q = 0; q < 200; q++) this.soil.slump();
      if (o.rooms) this.predig(col, o.rooms);
      const queen = this.ant(col, 2, col.qcell, 100), split = () => { const k = col.stage >= 1 && this.rnd() < col.genes.soldiers && (col.stage >= 2 || this.has(col, 'majors')) ? 1 : 0; return [k, k ? this.castOf(col) : 0]; }; this.a.crop[queen] = o.reserve ?? 60;
      for (let q = 1; q < (o.queens || 1); q++) { const e = this.ant(col, 2, col.qcell, 60); this.a.crop[e] = 30; const N = this.near(col.qcell, 6); a.cell[e] = a.from[e] = N[q % N.length]; [a.x[e], a.y[e], a.z[e]] = this.soil.xyz(a.cell[e]); }
      const spots = this.near(col.qcell, max(8, (o.workers || 0) / 2 | 0));
      for (let q = 0; q < (o.workers || 0); q++) { const [k, cast] = split(), e = this.ant(col, k, spots[q % spots.length], this.rnd() * 250, cast); this.a.crop[e] = this.a.crop[e] * (0.4 + 0.5 * this.rnd()); }
      for (let q = 0; q < (o.brood || 0); q++) this.lay(col, this.rnd(), true);
      for (let q = 0; q < (o.drones || 0); q++) this.ant(col, 4, spots[q * 3 % spots.length], 2 * this.rnd()); this.maids = this.maids || {}; for (let q = 0; q < (o.maids || 0); q++) this.maids[a.id[this.ant(col, 3, spots[q * 5 % spots.length], 5)]] = this.princess(col);
      this.setUp(col); this.brought = this.stock() + this.heat + this.lost; this.fields(60); return col; }
    // A place on the ground in a ring around a hole, where dug dirt lands
    ring(x, z, wide) { const A = this.rnd() * 2 * PI, d = 7 + wide * this.rnd(); return [clamp(x + d * cos(A), 2, this.W - 3), clamp(z + d * sin(A), 2, this.Z - 3)]; }
    // Rooms for a ready-made colony, dug by the same digging rule at once
    predig(col, cells) { let n = 0; for (let t = 0; t < cells * 400 && n < cells; t++) { const o = this.soil.open.length && this.soil.opened === this.soil.version ? this.soil.open : this.soil.listOpen(); const i = o[this.rnd() * o.length | 0]; if (abs(i % this.W - col.hx) > 34 || abs(floor(i / (this.W * this.H)) - col.hz) > 18) continue; if (t % 40 === 0) this.fields(2); const j = this.site(i, col, -1, i); if (j < 0 || this.soil.fill[j] === 0) continue; const k = this.soil.take(j); this.soil.drop(...this.ring(col.hx, col.hz, 16), k); n++; } for (let q = 0; q < 400; q++) { this.soil.busy = 9; this.soil.slump(); } }
    // Open cells near a cell, by walking outward
    near(i, most) { const seen = new Set([i]), out = [i]; for (let q = 0; q < out.length && out.length < most; q++) for (const j of this.around(out[q])) if (this.soil.free(j) && !seen.has(j)) { seen.add(j); out.push(j); } return out; }
    around(i) { const { W, H, D } = this, x = i % W, r = (i - x) / W, y = r % H, z = (r - y) / H, o = []; if (x > 0) o.push(i - 1); if (x < W - 1) o.push(i + 1); if (y > 0) o.push(i - W); if (y < H - 1) o.push(i + W); if (z > 0) o.push(i - W * H); if (z < D - 1) o.push(i + W * H); return o; }

    castOf(col) { return this.has(col, 'majors') ? this.rnd() < 0.3 ? 2 : this.has(col, 'medic') && this.rnd() < 0.4 ? 0 : 1 : 0; }   // MADE: 3 in 10 are super majors. A dream colony has plain soldiers too
    ant(col, kind, cell, age = 0, cast = 0) {
      const a = this.a; let e = 0; while (e < this.n && a.on[e]) e++; if (e >= C.MAX) return -1; if (e === this.n) this.n++;
      const g = col.genes, v = () => 1 + 0.06 * this.rnd.normal();   // MADE: workers of one queen differ by 6%. Worker size is mostly not inherited in Formica truncorum (h2 = 0.09)
      for (const k of F32) a[k][e] = 0; for (const k of I32) a[k][e] = 0; for (const k of U8) a[k][e] = 0;
      a.on[e] = 1; a.id[e] = this.next++; a.col[e] = col.id; a.kind[e] = kind; a.cell[e] = a.from[e] = cell; a.grip[e] = a.pat[e] = -1; a.age[e] = age; a.cast[e] = cast;
      a.size[e] = kind === 2 || kind === 3 ? 1.9 : g.size * v() * (kind === 1 ? BIG[cast] : kind === 4 ? 1.15 : 1); a.speed[e] = g.speed * v(); a.jaws[e] = g.jaws * v() * (kind === 1 ? 1.5 : 1); a.smell[e] = g.smell * v();
      a.life[e] = kind === 4 ? 40 * (0.8 + 0.4 * this.rnd()) : kind >= 2 ? C.QLIFE : C.LIFE * (1 + 0.25 * this.rnd.normal()); a.fat[e] = 0.3 * this.body(e); a.crop[e] = kind === 2 ? 0 : 0.6 * this.crop(e);
      const [x, y, z] = this.soil.xyz(cell); a.x[e] = x; a.y[e] = y; a.z[e] = z; a.hx[e] = col.hx; a.hz[e] = col.hz; a.dir[e] = this.rnd() * 2 * PI; a.wait[e] = this.rnd() * 5; return e; }
    body(e) { const a = this.a, s = a.size[e]; return C.BODY * s * s * s * (1 + 0.1 * (a.jaws[e] - 1)); }   // MADE: big jaws cost up to 10% more body
    crop(e) { const a = this.a, s = a.size[e]; return a.kind[e] === 2 ? 120 : C.CROP * s * s * s * (a.cast[e] === 3 ? 12 : 1); }
    strength(e) { const a = this.a; return Math.pow(a.size[e], 5) * a.jaws[e]; }   // FIT: the 5th power of size gives the kill rates of the two Lasius species above, if one is 1.3 times as long
    warm() { return Math.pow(C.Q10, (this.temp - 20) / 10); }
    pace(e) { const T = this.temp, a = this.a; return max(0.03, T < 6 ? 0.03 : (C.SPEED + C.SPEED_T * (T - 25)) / (C.CELL * 1000)) * a.speed[e] * (a.wound[e] > 0 ? 0.4 : 1) * (T > 40 ? max(0.2, 1 - (T - 40) / 8) : 1); }   // cells a second

    // ---------- the books ----------
    stock() { const a = this.a; let s = 0; for (let e = 0; e < this.n; e++) if (a.on[e]) s += a.crop[e] + a.fat[e] + this.body(e) + (a.carry[e] >= 3 ? a.load[e] : 0); for (const b of this.brood) s += b.E; for (const f of this.food) s += f.J; for (const d of this.dead) s += d.J; for (const p of this.plants) s += p.J; for (const p of this.spiders) s += p.J; for (const g of this.rooms) s += g.J + g.leaf; for (const l of this.leaves) s += l.J; for (const t of this.tents) s += t.J; for (const c of this.cols) s += c.waste || 0; return s; }
    books() { const stock = this.stock(); return { in: this.brought, stock, heat: this.heat, out: this.lost, error: this.brought - stock - this.heat - this.lost }; }
    dirt() { const a = this.a; let c = 0; for (let e = 0; e < this.n; e++) if (a.on[e] && a.carry[e] === 1) c += a.load[e]; const s = this.soil; return { start: s.start, added: s.added, now: s.total(), carried: c, error: s.start + s.added - s.total() - c }; }
    burn(e, J) { const a = this.a; this.heat += J; if (a.crop[e] >= J) { a.crop[e] -= J; return; } J -= a.crop[e]; a.crop[e] = 0; a.fat[e] -= J; if (a.fat[e] < 0) { this.heat += a.fat[e]; a.fat[e] = 0; this.die(e, 'starved'); } }
    die(e, why, by = -1) {
      const a = this.a, col = this.cols[a.col[e]]; if (!a.on[e]) return; a.on[e] = 0; if (a.pat[e] >= 0) { a.nursed[a.pat[e]] = 0; a.pat[e] = -1; } col.died++; if (this.watch && a.id[e] === this.watch.id) { this.watch.end = { why, t: this.t, age: a.age[e] }; this.note(why === 'killed' ? 'Killed in a fight' : why === 'eaten' ? 'Eaten by a spider' : why === 'starved' ? 'Starved' : why === 'buried' ? 'Buried by a cave-in' : why === 'drowned' ? 'Drowned' : why === 'heat' ? 'Died of heat' : why === 'wounds' ? 'Died of her wounds' : 'Died of old age'); } this.count[why] = (this.count[why] || 0) + 1;
      let J = a.crop[e] + a.fat[e] + this.body(e); const top = a.place[e] === 1;
      if (a.carry[e] === 1) { if (top) this.soil.drop(a.x[e], a.z[e], a.load[e]); else this.spill(a.cell[e], a.load[e]); } else if (a.carry[e] >= 3) J += a.load[e];
      if (by >= 0 && this.spiders[by]) this.spiders[by].J += J; else this.dead.push({ x: a.x[e], y: a.y[e], z: a.z[e], cell: a.cell[e], top, J, age: 0, size: a.size[e], col: a.col[e] });
      if (a.kind[e] === 2) { const left = this.queens(col).length; this.say('bad', left ? `A queen of ${col.name} died (${why}).` : `The last queen of ${col.name} died (${why}). No more eggs will come.`, [a.x[e], a.y[e], a.z[e], top]); }
      else if (why !== 'killed' && why !== 'old age' && why !== 'wounds' && a.kind[e] < 3 && this.t - (this.said || -99) > 60) { this.said = this.t; this.say('bad', `An ant of ${col.name} ${why === 'starved' ? 'starved. Drop some food' : why === 'eaten' ? 'was eaten by the spider' : why === 'drowned' ? 'drowned' : why === 'buried' ? 'was buried by a cave-in' : 'died of ' + why}.`); }
      }
    spill(i, k) { const f = this.soil.fill, [x, y, z] = this.soil.xyz(i); let left = k - this.soil.fallInto(x, y, z, k); if (left > 0) for (const j of this.near(i, 40)) { const m = min(left, 4 - f[j]); f[j] += m; left -= m; if (!left) break; } if (left > 0) { this.soil.heap[clamp(x, 0, this.W - 1) + this.W * clamp(z, 0, this.Z - 1)] += left; this.soil.busy = 20; } this.soil.touch(); }
    queens(col) { const a = this.a, o = []; for (let e = 0; e < this.n; e++) if (a.on[e] && a.kind[e] === 2 && a.col[e] === col.id) o.push(e); return o; }
    tally(col) { const a = this.a, r = { ants: 0, soldiers: 0, queens: 0, princesses: 0, crop: 0, room: 0, tasks: new Array(TASKS.length).fill(0), drones: 0, stored: 0, brood: 0, space: 0 }; for (let e = 0; e < this.n; e++) if (a.on[e] && a.col[e] === col.id) { if (a.kind[e] === 2) r.queens++; else if (a.kind[e] === 3) r.princesses++; else if (a.kind[e] === 4) r.drones++; else { r.ants++; if (a.kind[e] === 1) r.soldiers++; } if (a.cast[e] === 3) r.stored += a.crop[e]; else if (a.kind[e] < 2) { r.crop += a.crop[e]; r.room += this.crop(e); } r.tasks[a.task[e]]++; } for (const b of this.brood) if (b.col === col.id) r.brood++; r.space = col.dug + 20 * this.tents.filter(t => t.col === col.id && t.part >= 1).length; r.food = col.ate; r.full = r.room ? r.crop / r.room : 0; return r; }

    // ---------- eggs and young ----------
    lay(col, dev = 0, stocked = false) {
      const spots = this.near(col.qcell, 40); let cell = spots[0]; for (const i of spots) { let n = 0; for (let b = this.bhead[i]; b >= 0; b = this.brood[b].next) n++; if (n < 4 && !this.soil.hole(i % this.W, floor(i / (this.W * this.H)))) { cell = i; break; } }
      const male = !stocked && col.stage >= 1 && col.helpers >= 30 && this.temp >= 18 && this.rnd() < 0.03, kind = male ? 4 : (col.stage >= 2 || col.stage && this.has(col, 'majors')) && this.rnd() < min(0.6, col.genes.soldiers * (1 + min(1, col.threat))) ? 1 : 0;   // MEASURED in Pheidole pallidula: rival colonies nearby raise the share of soldiers. MADE: by how much
      const cast = kind === 1 ? this.castOf(col) : 0, b = { col: col.id, cell, dev, kind, cast, E: C.EGG, stall: 0, next: -1, k: this.rnd(), full: 0 }; b.full = C.BODY * Math.pow(col.genes.size * (kind === 1 ? BIG[cast] : kind === 4 ? 1.15 : 1), 3); if (col.alone) { b.full *= 0.51; b.small = true; }   // the first workers of a lone queen are small (keepers know them as nanitics). MADE: 80% of the length
      if (stocked) b.E = this.needs(b); b.next = this.bhead[cell]; this.bhead[cell] = this.brood.length; this.brood.push(b); return b; }
    needs(b) { return C.EGG + (b.full * 1.32 + (b.kind === 0 || b.kind === 1 ? C.CROP * 0.1 : 0)) * clamp((b.dev - 0.2) / 0.5, 0, 1); }   // it feeds as a larva, in the middle of its growth
    rehash() { this.bhead.fill(-1); this.brood.forEach((b, i) => { b.next = this.bhead[b.cell]; this.bhead[b.cell] = i; }); }
    young(dt) {
      const rate = max(0, (this.temp - C.COLD) / (25 - C.COLD)) * dt / C.BROOD_DAYS * (this.temp > 36 ? 0 : 1); let changed = false; const f = this.soil;
      for (let q = this.brood.length - 1; q >= 0; q--) { const b = this.brood[q], hungry = b.E < this.needs(b) - 0.05;
        if (!f.free(b.cell) || f.water[b.cell] > 0.6) b.stall += dt * 4;
        if (hungry) b.stall += dt; else { b.dev += rate * (b.kind === 3 ? 0.8 : 1); b.stall = max(0, b.stall - dt); }
        if (b.stall > (b.kind === 3 ? 90 : 25) || this.temp > 42) { this.dead.push({ x: b.cell % this.W, y: 0, z: 0, cell: b.cell, top: false, J: b.E, age: 0, size: 0.4, col: b.col, brood: true }); this.brood.splice(q, 1); changed = true; this.count.brood = (this.count.brood || 0) + 1; continue; }
        if (b.dev >= 1) { const col = this.cols[b.col], cell = f.free(b.cell) ? b.cell : this.near(col.qcell, 2)[0], e = this.ant(col, b.kind, cell, 0, b.cast || 0); if (e < 0) continue; const a = this.a;
          if (b.small) a.size[e] = Math.cbrt(b.full / C.BODY);
          if (b.genes) { a.size[e] = 1.9; this.maids = this.maids || {}; this.maids[a.id[e]] = b.genes; }
          let left = b.E - this.body(e) - a.fat[e]; a.crop[e] = 0; if (left < 0) { a.fat[e] = max(0, a.fat[e] + left); left = b.E - this.body(e) - a.fat[e]; if (left < 0) { const s = Math.cbrt(max(0.05, b.E - a.fat[e]) / (C.BODY * (1 + 0.1 * (a.jaws[e] - 1)))); a.size[e] = s; left = b.E - this.body(e) - a.fat[e]; } } a.crop[e] = min(left, this.crop(e)); this.heat += left - a.crop[e];
          col.born++; this.brood.splice(q, 1); changed = true; if (col.born === 1 && !col.rival) this.say('good', `The first new ant of ${col === this.cols[0] ? 'your colony' : col.name}. From egg to ant takes ${round(C.BROOD_DAYS / max(0.1, (this.temp - C.COLD) / (25 - C.COLD)))} days at this heat.`, [a.x[e], a.y[e], a.z[e]]); if (b.kind === 4 && !col.male && !col.rival) { col.male = 1; this.say('good', `The first drone of ${col.name} is here. He has wings and waits for a warm day.`, [a.x[e], a.y[e], a.z[e]]); } if (b.kind === 1 && !col.first) { col.first = 1; this.say('good', `The first soldier of ${col.name} is here.`, [a.x[e], a.y[e], a.z[e]]); } if (b.kind === 3) this.say('good', `A young queen of ${col.name} is ready. Open Evolve to pick her.`, [a.x[e], a.y[e], a.z[e]]); } }
      if (changed) this.rehash(); }
    feed(b, e) { const a = this.a, want = this.want(b); if (want <= 0.01) return false; const keep = a.kind[e] === 2 ? 1 : 0.3 * this.crop(e), give = min(want / C.GROW, a.crop[e] - keep, b.kind === 3 ? 9 : 3); if (give <= 0.02) return false; a.crop[e] -= give; b.E += give * C.GROW; this.heat += give * (1 - C.GROW - 0.05); this.crumbs(this.cols[a.col[e]], give * 0.05, b.cell); if (this.watch && a.id[e] === this.watch.id) { this.watch.fed++; this.note('Fed the young'); } return true; }

    // Starving ants eat eggs and young: real ants do this too
    eatYoung(e, i) { const a = this.a; let b = this.bhead[i]; while (b >= 0 && this.brood[b].kind === 3) b = this.brood[b].next; if (b < 0 || a.crop[e] > 0.08 * this.crop(e)) return false; const B = this.brood[b], J = min(B.E, this.crop(e) - a.crop[e]); a.crop[e] += J; this.heat += B.E - J; this.brood.splice(b, 1); this.rehash(); this.count.eaten = (this.count.eaten || 0) + 1; return true; }
    want(b) { return this.needs({ dev: min(0.7, b.dev + 0.12), full: b.full, kind: b.kind }) - b.E; }
    // She feeds the one that begs most
    tend(e, i, col) { let best = null, w = 0.05; for (let b = this.bhead[i]; b >= 0; b = this.brood[b].next) { const B = this.brood[b]; if (this.cols[B.col].team !== col.team) continue; const v = this.want(B); if (v > w) { w = v; best = B; } } return best ? this.feed(best, e) : false; }

    // Young queens. Genes: the middle of the mother and a father from elsewhere, plus small changes. MADE: changes of about 7%, fathers spread by 10%.
    princess(col) { const g = {}; for (const k of GENES) { const m = col.genes[k], u = k === 'soldiers' ? 0.06 : 1, father = m + 0.1 * u * this.rnd.normal(), v = (m + father) / 2 + 0.07 * u * this.rnd.normal(); g[k] = clamp(v, ...LIMIT[k]); } return g; }
    raise(col, n = 4) { const q = this.queens(col)[0]; if (q === undefined) return 0; const F = this.soil, spots = this.near(col.qcell, 60).filter(i => !F.hole(i % this.W, floor(i / (this.W * this.H)))), step = 1; for (let k = 0; k < n; k++) { const b = this.lay(col); b.cell = spots[k * step] ?? b.cell; b.kind = 3; b.cast = 0; b.full = C.BODY * 1.9 ** 3; b.genes = this.princess(col); this.brought += C.EGG; } this.rehash(); this.say('good', `${n} eggs of ${col.name} are being raised as young queens. Each needs about 7 times the food of a worker.`); return n; }
    maidens(col) { const a = this.a, o = []; for (let e = 0; e < this.n; e++) if (a.on[e] && a.kind[e] === 3 && a.col[e] === col.id) o.push({ e, id: a.id[e], genes: (this.maids || {})[a.id[e]] || col.genes }); return o; }
    adopt(e) { const a = this.a; if (a.kind[e] !== 3) return; a.kind[e] = 2; a.task[e] = REST; const N = this.near(this.cols[a.col[e]].qcell, 9), c = N[N.length - 1]; a.place[e] = 0; a.cell[e] = a.from[e] = c; [a.x[e], a.y[e], a.z[e]] = this.soil.xyz(c); this.say('good', 'A young queen stays and starts to lay eggs.', [a.x[e], a.y[e], a.z[e]]); }

    // ---------- food, plants, enemies ----------
    drop(x, z, J, kind = 'sugar') { x = clamp(x, 2, this.W - 3); z = clamp(z, 2, this.Z - 3); const f = { id: this.next++, x, z, J, J0: J, kind, age: 0 }; this.food.push(f); this.brought += J; return f; }
    shower() { this.raining = 1; this.say('bad', 'It starts to rain. Water runs down the open holes.'); }
    plant(x, z, n = 14) { const p = { x: clamp(x, 4, this.W - 5), z: clamp(z, 4, this.Z - 5), n, J: 5, tended: 0 }; this.plants.push(p); this.brought += 5; return p; }
    spider(x, z) { const s = { x: clamp(x, 3, this.W - 4), z: clamp(z, 3, this.Z - 4), dir: 0, J: 900, hp: 1, wait: 1, eaten: 0, age: 0 }; this.spiders.push(s); this.brought += s.J; this.say('bad', 'A spider arrives. It eats ants that walk outside.', [s.x, 0, s.z, true]); return s; }

    // ---------- scents in the tunnels ----------
    // Fresh air comes down from the holes, home scent comes from the queen. Both spread and fade: the steady state of diffusion with loss, by sweeps.
    fields(sweeps = 1) {
      const s = this.soil, o = s.opened === s.version ? s.open : s.listOpen(), { W, H, D, air } = this, f = s.fill, up = W, back = W * H, keep = 0.04; const homes = this.cols.map(c => c.home), src = new Map();
      for (let e = 0; e < this.n; e++) if (this.a.on[e] && this.a.kind[e] === 2 && this.a.place[e] === 0) src.set(this.a.cell[e], this.a.col[e]);
      if (this.wasOpen !== s.version) { this.wasOpen = s.version; for (let i = 0; i < s.N; i++) if (f[i] > 1) { air[i] = 0; for (const h of homes) h[i] = 0; } for (const c of this.cols) c.dug = 0; for (const i of o) { const x = i % W, z = floor(i / back); let b = null, d = 1e9; for (const c of this.cols) { const q = hypot(c.hx - x, c.hz - z); if (q < d) { d = q; b = c; } } if (b) b.dug++; } for (const c of this.cols) if (c.team !== c.id) this.cols[c.team].dug += c.dug; }
      for (let q = 0; q < sweeps; q++) { const flip = this.fieldRuns++ & 1;
        for (let k = 0; k < o.length; k++) { const i = o[flip ? o.length - 1 - k : k], x = i % W, r = (i - x) / W, y = r % H, z = (r - y) / H; let n = keep, A = 0; const J = NB; let m = 0;
          if (x > 0 && f[i - 1] <= 1) J[m++] = i - 1; if (x < W - 1 && f[i + 1] <= 1) J[m++] = i + 1; if (y > 0 && f[i - up] <= 1) J[m++] = i - up; if (y < H - 1 && f[i + up] <= 1) J[m++] = i + up; if (z > 0 && f[i - back] <= 1) J[m++] = i - back; if (z < D - 1 && f[i + back] <= 1) J[m++] = i + back;
          n += m; for (let j = 0; j < m; j++) A += air[J[j]]; air[i] = y === H - 1 && s.heap[x + W * z] === 0 ? 1 : A / n;
          for (let c = 0; c < homes.length; c++) { const h = homes[c]; let B = 0; for (let j = 0; j < m; j++) B += h[J[j]]; h[i] = B / n; } }
        for (const [i, c] of src) homes[c][i] = 1; } }

    // ---------- digging ----------
    /* Where would an ant in cell i bite? She feels only the soil around her. A tunnel keeps its walls: a bite that would open into another
       tunnel is rare. Near the queen and young, bites that widen the floor make rooms. She likes fresh digging and going on straight ahead.
       Returns the cell, or -1. MADE: the weights. */
    site(i, col, e, from) {
      const s = this.soil, f = s.fill, { W, H, D } = this, [x, y, z] = s.xyz(i); let best = -1, sum = 0; const room = (col.home[i] > 0.25 || this.mates > 1) && y < H - 5;
      const L = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
      for (const [dx, dy, dz] of L) { const a = x + dx, b = y + dy, c = z + dz; if (a < 1 || a >= W - 1 || b < 1 || b >= H - 1 || c < 0 || c >= D) continue; const j = s.i(a, b, c); if (f[j] <= 1) continue;
        let open = 0, near = 0; for (const n of this.around(j)) if (n !== i && f[n] <= 1) open++;
        for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (a + q >= 0 && a + q < W && b + r >= 0 && b + r < H) { let v = 0; for (let g = max(0, c - 2); g <= min(D - 1, c + 2); g++) if (f[s.i(a + q, b + r, g)] <= 1) v = 1; near += v; }
        let w = f[j] < 4 ? 3 : open === 0 && near <= 3 ? 1 : open === 0 && near <= 6 ? 0.02 : 0.0006;
        if (dy < 0) w *= 0.9; if (dy > 0) w *= 0.12;
        if (room && dy === 0 && f[j] === 4) { let L1 = 0; for (const g of [-1, 1]) for (let q = 1; ; q++) { const X = a + g * q * abs(dx), Z1 = c + g * q * abs(dz); if (X < 0 || X >= W || Z1 < 0 || Z1 >= D || f[s.i(X, b, Z1)] > 1) break; L1++; } let tall = 0; for (let r = b + 1; r < H && f[s.i(a, r, c)] <= 1; r++) tall++; if (L1 <= 7 && !tall && f[s.i(a, b + 1, c)] === 4) w = max(w, 0.7); }
        if (this.packed[i] >= 5 && dy === 0 && y < H - 2 && f[j] === 4) { let wide = 0; for (const g of [-1, 1]) for (let q = 1; q < 6; q++) { const X = a + g * q * abs(dx), Z1 = c + g * q * abs(dz); if (X < 0 || X >= W || Z1 < 0 || Z1 >= D || f[s.i(X, b, Z1)] > 1) break; wide++; } if (wide <= 3) w = max(w, 0.6); }   // MADE: in a jam she widens the way, up to 4 cells
        if (from !== i && from === i - (dx + W * (dy + H * dz))) w *= 3; w *= 1 + 2 * this.fresh[j];
        if (!w) continue; sum += w; if (this.rnd() * sum < w) best = j; }
      return this.rnd() < min(1, sum) ? best : -1; }
    bite(e, j) { const a = this.a, s = this.soil; if (a.carry[e] === 1) { a.task[e] = HAUL; return; } this.letGo(e); const k = s.take(j); if (!k) return; a.carry[e] = 1; a.load[e] = k; a.task[e] = HAUL; a.wait[e] = 1.5; if (this.watch && a.id[e] === this.watch.id) { this.watch.dug++; this.note('Bit off a lump of soil'); } this.fresh[j] = 1; for (const n of this.around(j)) this.fresh[n] = min(1, this.fresh[n] + 0.5); this.burn(e, this.work(e) * 1.5 / C.DAY); this.cols[a.col[e]].bites = (this.cols[a.col[e]].bites || 0) + 1; }
    work(e) { const a = this.a, s = a.size[e]; return C.COT * C.MASS * s * s * s * (C.SPEED / 1000) * 86400; }   // MADE: digging and fighting cost as much a day as walking. No measured cost was found

    // ---------- one step ----------
    step(dt = 0.25) {
      const a = this.a, r = this.rnd, day = dt / C.DAY, { W, H, Z } = this, s = this.soil; this.t += dt; this.inNest.fill(-1); this.onTop.fill(-1); this.packed.fill(0);
      for (let e = 0; e < this.n; e++) if (a.on[e]) { a.held[e] = 0; if (a.place[e] === 0) { const i = a.cell[e]; if (this.packed[i] < 250) this.packed[i]++; this.nxt[e] = this.inNest[i]; this.inNest[i] = e; } else if (a.place[e] === 1 && a.up[e] < 1) { const i = clamp(a.x[e] | 0, 0, W - 1) + W * clamp(a.z[e] | 0, 0, Z - 1); this.nxt[e] = this.onTop[i]; this.onTop[i] = e; } }
      for (let e = 0; e < this.n; e++) if (a.on[e] && a.grip[e] >= 0) { const g = a.grip[e]; if (g < this.n && a.on[g]) a.held[g]++; else if (g < 9000) a.grip[e] = -1; }
      const Q = this.warm(); this.Q = Q;
      for (let e = 0; e < this.n; e++) if (a.on[e]) { a.age[e] += day; if (a.wound[e]) { this.heal(e, day); if (!a.on[e]) continue; } const m = a.size[e] ** 3; this.burn(e, C.REST * Q * Math.pow(m, C.SCALE) * (0.9 + 0.1 * a.smell[e]) * day * (a.kind[e] === 2 ? 0.7 : 1)); if (!a.on[e]) continue;   // MADE: a keen nose costs up to 10% more
        if (a.age[e] > a.life[e]) { this.die(e, 'old age'); continue; } if (this.temp > 44 && r() < 0.02 * dt) { this.die(e, 'heat'); continue; }
        if (a.place[e] === 2) continue; if (a.kind[e] === 2) this.queen(e, dt); else if (a.place[e] === 0) this.below(e, dt); else this.above(e, dt); }
      const k = this.clock; k.field += dt; k.soil += dt; k.scent += dt; k.life += dt; k.slow += dt;
      if (k.field >= 0.5) { this.fields(1); k.field = 0; }
      if (k.soil >= 1) { s.slump(); s.wetting(k.soil / C.DAY, k.soil); const n = s.caveIns(6); if (n) this.fell(); k.soil = 0; }
      if (k.scent >= 2) { for (const c of this.cols) c.trail.step(k.scent); this.alarm.step(k.scent); k.scent = 0; }
      if (k.life >= 1) { this.young(k.life / C.DAY); this.things(k.life / C.DAY); this.chores(k.life / C.DAY); k.life = 0; }
      for (let q = this.spiders.length - 1; q >= 0; q--) this.prowl(q, dt);
      if (k.slow >= 5) { this.slow(k.slow); k.slow = 0; } if (this.watch) this.spy(dt); return this; }

    // ---------- one ant's diary: only things that really happened to her in this world ----------
    follow(e) { const a = this.a; this.watch = { id: a.id[e], e, since: this.t, way: 0, fed: 0, food: 0, dug: 0, trips: 0, log: [], place: a.place[e], task: a.task[e], carry: a.carry[e], x: a.x[e], y: a.y[e], z: a.z[e], end: null }; }
    note(text) { const w = this.watch, l = w.log[w.log.length - 1]; if (l && l.text === text) { l.n++; l.t = this.t; return; } w.log.push({ t: this.t, text, n: 1 }); if (w.log.length > 60) w.log.shift(); }
    spy() { const w = this.watch, a = this.a, e = w.e; if (w.end) return; if (!a.on[e] || a.id[e] !== w.id) { this.watch = null; return; }
      const d = hypot(a.x[e] - w.x, w.place === 1 && a.place[e] === 1 ? 0 : a.y[e] - w.y, a.z[e] - w.z); if (d < 6 && a.place[e] !== 2) w.way += d * C.CELL; w.x = a.x[e]; w.y = a.y[e]; w.z = a.z[e];
      if (a.place[e] !== w.place) { if (a.place[e] === 1 && w.place === 0) { w.trips++; this.note('Went outside'); } else if (a.place[e] === 0 && w.place === 1) this.note(a.carry[e] === 2 ? 'Came home with food' : 'Went back into the nest'); else if (a.place[e] === 2) this.note('Picked up by a giant hand'); else if (w.place === 2) this.note('Put down again'); w.place = a.place[e]; }
      if (a.carry[e] !== w.carry) { if (w.carry === 1 && !a.carry[e]) this.note(a.place[e] === 1 ? 'Dropped dirt on the pile' : 'Put down dirt'); else if (a.carry[e] === 3) this.note('Picked up a dead ant'); else if (w.carry === 3 && !a.carry[e]) this.note('Left the dead ant outside'); else if (a.carry[e] === 5) this.note('Picked up trash'); else if (w.carry === 5 && !a.carry[e]) this.note('Left it on the trash heap'); else if (w.carry === 8 && !a.carry[e]) this.note('Put the larva back'); else if (a.carry[e] === 4) this.note('Stole young from a rival nest'); w.carry = a.carry[e]; }
      if (a.grip[e] >= 0 && !w.grip) this.note(a.grip[e] >= 9000 ? 'Bit the spider' : 'Got into a fight'); else if (a.grip[e] < 0 && w.grip) this.note('The fight is over'); w.grip = a.grip[e] >= 0 ? 1 : 0;
      if (a.task[e] !== w.task) { w.task = a.task[e]; if (w.task === REST) this.note('Took a rest'); else if (w.task === GUARD) this.note('Went on guard'); else if (w.task === DIG) this.note('Looked for a place to dig'); } }
    // What she does now and why, read from the same numbers her rules use
    why(e) { const a = this.a, col = this.cols[a.col[e]], t = a.task[e], out = a.place[e] === 1, f = a.crop[e] / this.crop(e), pc = round(100 * f) + '%', smell = out ? col.trail.near(a.x[e], a.z[e]) : 0;
      if (a.place[e] === 2) return ['In your hand', 'You picked her up.']; if (a.grip[e] >= 0) return ['Fighting', 'She met an enemy and bit hold of it.']; const job = this.whyJob(e); if (job) return job;
      if (a.kind[e] === 2) return a.place[e] === 1 ? ['Walking home', 'A queen belongs underground.'] : ['Laying eggs', f < 0.2 ? 'She is too hungry to lay now.' : 'She lays more when she is well fed and has many helpers.']; if (a.kind[e] === 3) return ['Waiting', 'She is a young queen, ready to start a colony.'];
      if (out && a.wait[e] > 0 && a.carry[e] === 2) return ['Eating', 'She fills her crop to share it at home.'];
      if (t === FORAGE) return out ? a.knows[e] ? ['Going back for more food', 'She remembers where she found it.'] : smell > 1 ? ['Following a scent trail', 'She smells that sisters found food this way.'] : ['Looking for food', 'There is no trail here, so she wanders.'] : ['On her way outside', a.knows[e] ? 'She knows where there is food.' : `Her crop is only ${pc} full, so she goes to find food.`];
      if (t === HOME) return a.carry[e] === 2 ? [out ? 'Carrying food home' : 'Bringing food to the nest', out && a.load[e] > 0.5 ? 'There is more left, so she lays a scent trail.' : 'She will share it mouth to mouth.'] : a.carry[e] === 4 ? ['Carrying stolen young', 'They will grow up in her nest.'] : ['Going home', out ? 'She was out long enough, or she is done.' : 'She walks toward the smell of the queen.'];
      if (t === HAUL) return ['Carrying dirt out', out ? 'She drops it well away from the hole, best where dirt already lies.' : 'She walks toward fresh air.']; if (t === DIG) return ['Digging', 'She keeps bumping into sisters, so the nest needs room.'];
      if (t === NURSE) return ['Looking after the young', f > 0.25 ? 'She has food in her crop to share.' : 'She checks on them, but has little food to give.']; if (t === GUARD) return ['Standing guard', a.kind[e] === 1 ? 'Soldiers guard often.' : 'She watches near the fresh air.']; if (t === BURY) return ['Carrying out a dead ant', 'Dead ants must leave the nest.']; if (t === RAID) return ['Raiding', 'She is inside a rival nest.']; if (t === FIGHT) return ['Fighting', 'She met an enemy.'];
      if (t === ROAM) return ['Walking around', this.packed[a.cell[e]] > 5 ? 'It is too crowded where she was.' : 'She sees if there is anything to do.']; return ['Resting', this.temp < 6 ? 'It is too cold to work.' : 'Nothing around her needs doing.']; }
    fell() { const s = this.soil, a = this.a; for (const [x, y, z] of s.fell) for (let e = 0; e < this.n; e++) if (a.on[e] && a.place[e] === 0 && !s.free(a.cell[e]) && a.cell[e] % this.W === x && floor(a.cell[e] / (this.W * this.H)) === z && this.rnd() < 0.15) this.die(e, 'buried'); if (this.t - (this.fellSaid || -99) > 45) { this.fellSaid = this.t; const [x, y, z] = s.fell[0], w = s.wet[s.i(x, min(this.H - 1, y + 1), z)]; this.say('bad', `Cave-in! The soil there is too ${w > 0.9 ? 'wet' : w < 0.1 ? 'dry' : 'weak for such a wide gap'} to hold.`, [x, y, z]); } s.fell.length = 0; }   // MADE: 15% of buried ants die; the others dig out

    queen(e, dt) {
      const a = this.a, col = this.cols[a.col[e]], s = this.soil, i = a.cell[e], day = dt / C.DAY; if (a.place[e] === 1) { this.above(e, dt); return; }
      if (this.contact(e, dt)) return; if (!s.free(i) || s.water[i] > 0.6) { this.escape(e, dt); return; } a.trip[e] += dt; if (e === this.queenOf(col)) col.qcell = i;
      if (col.helpers < 12 && a.crop[e] > 20 && this.rnd() < 0.8 * dt) for (const j of [i, ...this.around(i)]) for (let q = this.inNest[j]; q >= 0; q = this.nxt[q]) if (a.on[q] && a.kind[q] < 2 && a.col[q] === a.col[e] && a.place[q] === 0 && a.crop[q] < 0.3 * this.crop(q)) { const J = 0.4 * this.crop(q); a.crop[q] += J; a.crop[e] -= J; }   // a founding queen feeds her first workers mouth to mouth
      if (this.rnd() < 0.8 * dt) { const cap = this.crop(e); for (const j of [i, ...this.around(i)]) for (let q = this.inNest[j]; q >= 0; q = this.nxt[q]) { const f = a.crop[q] / this.crop(q); if (a.on[q] && a.kind[q] < 2 && a.place[q] === 0 && a.col[q] === a.col[e] && f > 0.3 && f > a.crop[e] / cap - 0.1 && a.crop[e] < cap) { const J = min(0.25 * a.crop[q], cap - a.crop[e]); a.crop[q] -= J; a.crop[e] += J; if (this.rnd() < 0.3) break; } } }
      if (r01(this) < 0.3 * dt) for (const j of col.helpers ? [i] : this.near(i, 12)) for (let b = this.bhead[j], n = 0; b >= 0 && n < 6; b = this.brood[b].next, n++) if (this.brood[b].col === col.id && a.crop[e] > (col.helpers ? 25 : 6)) this.feed(this.brood[b], e);
      const alone = col.alone = !(col.helpers > 0); const total = this.n + this.brood.length, fed = clamp((a.crop[e] / this.crop(e) - 0.2) / 0.3, 0, 1), warm = clamp((this.temp - C.COLD) / 15, 0, 1.2), busy = clamp(1.6 - (col.young || 0) / (6 + 0.9 * (col.helpers || 0)), 0, 1), rate = C.EGGS * fed * warm * (0.12 + 0.88 * min(1, col.helpers / 60 || 0)) * (alone ? (col.young || 0) < 6 : busy);   // MADE: alone she raises 6 at most; with few helpers, or a big pile of young, a queen lays fewer eggs
      if (total < this.cap && this.rnd() < rate * day && a.crop[e] > 3) { a.crop[e] -= C.EGG; this.lay(col); } }
    queenOf(col) { if (!(this.t < col.qt)) { col.q = this.queens(col)[0]; col.qt = this.t + 5; } return col.q; }

    // Nestmates share food mouth to mouth; enemies fight. Everything here is by touch: ants in the same small patch.
    contact(e, dt) {
      const a = this.a, r = this.rnd, top = a.place[e] === 1, C0 = a.col[e], team = this.cols[C0].team;
      if (a.grip[e] >= 0) { const g = a.grip[e]; a.task[e] = FIGHT; this.burn(e, this.work(e) * dt / C.DAY); if (!a.on[e]) return true;
        if (g >= 9000) { const sp = this.spiders[g - 9000]; if (!sp || hypot(sp.x - a.x[e], sp.z - a.z[e]) > 2.5) { a.grip[e] = -1; a.task[e] = HOME; return false; } sp.hp -= dt * 0.004 * this.strength(e); sp.hold = (sp.hold || 0) + 1; return true; }
        if (!a.on[g]) { a.grip[e] = -1; a.task[e] = top ? HOME : ROAM; return false; }
        const hazard = C.KILL * (this.fightSpeed || C.FIGHT) * this.strength(e) / this.strength(g) * C.GANG[clamp(a.held[g], 1, 3)] * (a.held[e] > 1 ? C.PINNED : 1) * dt; if (r() < hazard) { this.die(g, 'killed'); this.hurtIn(e); this.cols[C0].killed++; a.grip[e] = -1; a.task[e] = top ? HOME : ROAM; return false; }
        if (r() < C.PART * (a.held[e] > 1 || a.held[g] > 1 ? C.STUCK : 1) * (this.fightSpeed || C.FIGHT) * dt) { a.grip[e] = -1; if (a.grip[g] === e) a.grip[g] = -1; this.hurtIn(g); a.wait[e] = 0; a.task[e] = top ? HOME : ROAM; return false; }
        if (top) this.alarm.add(a.x[e], a.z[e], 3 * dt); return true; }
      if (a.held[e] > 0) { for (let q = 0; q < this.n; q++) if (a.on[q] && a.grip[q] === e) { if (a.kind[e] !== 2 || r() < 0.5) a.grip[e] = q; return true; } }
      if (a.kind[e] >= 2 || r() > 0.5) { if (a.kind[e] >= 2 && !this.enemies) return false; }
      const look = i => { for (let q = this.inOrTop(top, i); q >= 0; q = this.nxt[q]) if (q !== e && a.on[q] && this.cols[a.col[q]].team !== team && a.held[q] < C.GRIPS) return q; return -1; };
      if (this.enemies && a.wait[e] < 90) { let q = -1; if (top) { const x = a.x[e] | 0, z = a.z[e] | 0; for (let b = -1; b <= 1 && q < 0; b++) for (let c = -1; c <= 1 && q < 0; c++) if (x + c >= 0 && x + c < this.W && z + b >= 0 && z + b < this.Z) q = look(x + c + this.W * (z + b)); } else q = look(a.cell[e]);
        const bold = this.bold ?? C.BOLD * (this.fightSpeed || C.FIGHT) * (a.kind[e] === 1 ? 4 : 1); if (q >= 0 && r() < 1 - exp(-bold * 2 * dt)) { a.grip[e] = q; a.held[q]++; this.gripped = (this.gripped || 0) + 1; this.letGo(e); this.cols[C0].threat = min(2, this.cols[C0].threat + 0.02); if (this.t - (this.warSaid || -999) > 90) { this.warSaid = this.t; this.say('fight', `${this.cols[C0].name} and ${this.cols[a.col[q]].name} are fighting ${top ? 'above ground' : 'in the tunnels'}.`, [a.x[e], a.y[e], a.z[e], top]); } return true; } }
      return false; }
    inOrTop(top, i) { return top ? this.onTop[i] : this.inNest[i]; }
    letGo(e) { const a = this.a; if (a.carry[e] === 1) { if (a.place[e] === 1) this.soil.drop(a.x[e], a.z[e], a.load[e]); else return; } else if (a.carry[e] >= 3) { this.dead.push({ x: a.x[e], y: a.y[e], z: a.z[e], cell: a.cell[e], top: a.place[e] === 1, J: a.load[e], age: 0, size: 0.5, col: a.col[e], waste: a.carry[e] >= 5 }); } a.carry[e] = a.load[e] = 0; }
    share(e, dt) {
      const a = this.a, r = this.rnd, i = a.cell[e]; let n = 0, mate = -1; for (let q = this.inNest[i]; q >= 0 && n < 12; q = this.nxt[q]) if (q !== e && a.on[q] && a.place[q] === 0 && this.cols[a.col[q]].team === this.cols[a.col[e]].team) { n++; if (r() * n < 1) mate = q; }
      if (a.task[e] !== REST) a.meet[e] += (n - a.meet[e]) * min(1, dt / (a.task[e] === DIG ? 6 : 25));
      a.near = n;
      if (mate >= 0 && r() < 0.6 * dt) { const cap = this.crop(e), capM = this.crop(mate), f = a.crop[e] / cap, g = a.crop[mate] / capM; if (a.cast[e] === 3 || a.cast[mate] === 3) { if (a.cast[e] !== a.cast[mate]) { const jar = a.cast[e] === 3 ? e : mate, sis = jar === e ? mate : e, C1 = this.crop(sis), h = a.crop[sis] / C1, J = h > 0.5 ? min((h - 0.45) * C1, this.crop(jar) - a.crop[jar]) : h < 0.35 ? -min(0.4 * C1, a.crop[jar]) : 0; a.crop[sis] -= J; a.crop[jar] += J; if (this.watch && J && a.id[jar] === this.watch.id) this.note(J > 0 ? 'Took food to store' : 'Gave food to a hungry sister'); } }   // MADE: a replete takes from the full and gives to the hungry
        else if (f > g + 0.03) { const J = min((f - g) * 0.5 * min(cap, capM) * (a.kind[mate] === 2 ? 1.6 : 1), a.crop[e], capM - a.crop[mate]); if (J > 0) { a.crop[e] -= J; a.crop[mate] += J; } }
        // A sister who comes home with food wakes others up
        if (a.task[mate] === HOME && a.carry[mate] === 2 && a.task[e] === REST && a.kind[e] === 0 && a.crop[e] < 0.8 * cap && r() < 0.25) this.go(e, FORAGE); }
      return n; }
    go(e, task) { const a = this.a; a.task[e] = task; a.wait[e] = 0; a.trip[e] = 0; }

    // An ant with nothing to do decides from what she can feel herself: how empty her crop is, how crowded it is, how old she is, who she meets.
    decide(e) {
      const a = this.a, r = this.rnd, col = this.cols[a.col[e]], f = a.crop[e] / this.crop(e), old = clamp((a.age[e] - 15) / 60, 0.12, 1), u = r(), soldier = a.kind[e] === 1;
      if (a.kind[e] >= 3) { this.wings(e); return; }
      if (this.temp < 6) { a.wait[e] = 10; return; } if (col.gifts && col.gifts.length && this.larder(e, col, f)) return;
      const pf = soldier ? 0.02 : 0.5 * old * clamp(1.05 - f, 0, 1) ** 1.5 + (f < 0.25 ? 0.2 : 0), crowd = a.meet[e] - C.ROOM, pd = soldier || f < 0.35 ? 0 : crowd > 0 ? min(0.4, 0.5 * crowd) : 0, pn = soldier ? 0 : f > 0.3 ? 0.45 * (1.3 - old) : 0.05, pg = soldier ? 0.35 : 0.03 * old;
      if (u < pf) this.go(e, FORAGE); else if (u < pf + pd) this.go(e, DIG); else if (u < pf + pd + pn) this.go(e, NURSE); else if (u < pf + pd + pn + pg) { this.go(e, GUARD); a.post[e] = a.cast[e] === 2 || r() < 0.5 ? 1 : 0; } else if (this.choose(e, col, f, old)) return; else if (u < pf + pd + pn + pg + 0.12) this.go(e, ROAM); else a.wait[e] = 3 + 6 * r(); }

    // ---------- in the nest ----------
    below(e, dt) {
      const a = this.a, r = this.rnd, s = this.soil, col = this.cols[a.col[e]]; let i = a.cell[e];
      if (this.contact(e, dt)) return; if (!s.free(i)) { this.escape(e, dt); return; }
      if (s.water[i] > 0.6) { a.hurt[e] += dt / C.DAY; if (a.hurt[e] > 0.6) { this.die(e, 'drowned'); return; } if (a.task[e] !== FORAGE && a.task[e] !== HAUL) this.go(e, ROAM); } else a.hurt[e] = 0;   // MADE: 14 hours under water
      const mates = this.mates = this.share(e, dt);
      if (a.wait[e] > 0) { a.wait[e] -= dt; if (a.wait[e] > 0) return; }
      if (a.carry[e] === 1 && a.task[e] !== HAUL) this.go(e, HAUL); else if (a.carry[e] === 3 && a.task[e] !== BURY) this.go(e, BURY); else if (a.carry[e] === 5 && a.task[e] !== 13) this.go(e, 13); else if ((a.carry[e] === 4 || a.carry[e] >= 6) && a.task[e] !== HOME && a.task[e] !== 17) this.go(e, HOME);
      a.trip[e] += dt; const special = this.duty(e, dt, i, col); if (special === 1) return; const task = a.task[e]; if (!special && a.kind[e] < 2 && a.cast[e] !== 3 && this.bhead[i] >= 0 && this.eatYoung(e, i)) { a.wait[e] = 2; return; }
      if (special || task >= 11) { } else if (task === REST) { if (this.packed[i] > 2 && a.kind[e] < 2 && r() < 0.3 || this.packed[i] > 5 && r() < 0.6) this.go(e, ROAM); else this.decide(e); return; }
      if (task === HOME && !special) { if (a.carry[e] === 4) { if (col.home[i] > 0.15 || a.trip[e] > 60) { const b = this.lay(col); b.dev = a.fx[e]; b.E = a.load[e]; a.carry[e] = a.load[e] = 0; this.go(e, REST); return; } }
        else if (this.bhead[i] >= 0 && this.tend(e, i, col)) { a.wait[e] = 0.5; return; }
        else if (a.crop[e] < 0.45 * this.crop(e) || a.trip[e] > 45 || (col.home[i] > 0.3 && r() < 0.1 * dt * 4)) { a.carry[e] = 0; a.load[e] = 0; this.go(e, a.crop[e] < 0.5 * this.crop(e) && a.knows[e] && r() < 0.6 ? FORAGE : REST); return; } }
      if (task === NURSE) { if (this.tend(e, i, col)) { a.wait[e] = 1; return; } if (a.trip[e] > 14 || a.crop[e] < 0.2 * this.crop(e)) { this.go(e, REST); a.wait[e] = 2; return; } }
      if (task === DIG) { if (a.trip[e] > 25 || a.meet[e] < C.ROOM) { this.go(e, REST); return; } const j = r() < 0.5 ? this.site(i, col, e, a.from[e]) : -1; if (j >= 0) { this.bite(e, j); return; } }
      if (task === ROAM) { if (a.trip[e] > 10) { const enemy = this.enemies && this.foe(e, i); if (enemy) { a.trip[e] = 0; } else { this.go(e, REST); a.wait[e] = 1 + 4 * r(); return; } }
        if (this.pickUp(e, i)) return; }
      if (task === GUARD && a.trip[e] > 40) { this.go(e, REST); return; }
      if (task === RAID) { for (let b = this.bhead[i]; b >= 0; b = this.brood[b].next) if (this.cols[this.brood[b].col].team !== col.team) { const B = this.brood[b]; a.carry[e] = 4; a.load[e] = B.E; a.fx[e] = B.dev; a.fz[e] = B.kind; this.brood.splice(b, 1); this.rehash(); this.go(e, HOME); a.knows[e] = 0; a.place[e] = 0; col.won++; if (this.t - (this.raidSaid || -999) > 60) { this.raidSaid = this.t; this.say('fight', `${col.name} steals young from a rival nest.`, [a.x[e], a.y[e], a.z[e]]); } return; } if (a.trip[e] > 120) { this.go(e, HOME); return; } }
      if (this.packed[i] >= 5 && a.carry[e] === 0 && a.kind[e] < 2 && r() < 0.04 * dt) { const j = this.site(i, col, e, a.from[e]); if (j >= 0) { this.bite(e, j); return; } }
      // walk: a few cells each step
      const out = special === 2 || task === FORAGE || task === HAUL || task === BURY || (task === HOME && this.foe(e, i)); let field = out ? this.air : task === HOME || task === NURSE || special === 3 ? col.home : task === ROAM && a.age[e] > 60 && r() < 0.3 && this.air[i] < 0.5 ? this.air : null; if (task === GUARD && a.post[e]) { if (floor(i / this.W) % this.H === this.H - 1 && s.hole(i % this.W, floor(i / (this.W * this.H)))) return; field = this.air; } else if (task === GUARD && this.air[i] < 0.25) field = this.air; else if (task === GUARD) { if (r() < 0.9) return; }
      if (task === RAID) { const h = this.cols.find(c => c.team !== col.team && c.home[i] > 1e-12); if (h) field = h.home; }
      let go = this.pace(e) * dt * (task === HAUL ? 0.75 : task === NURSE || task === ROAM ? 0.5 : 1) + a.load[e] * 0; a.go = a.go || new Float32Array(C.MAX); a.go[e] += go; const walked = go; let hops = 0;
      while (a.go[e] >= 1 && hops++ < 4) { a.go[e] -= 1; i = a.cell[e];
        if (out && i >= this.W * 0 && s.hole(i % this.W, floor(i / (this.W * this.H))) && floor(i / this.W) % this.H === this.H - 1) { this.surface(e); break; }
        if (out && this.air[i] < 1e-25 && r() < 0.25) { this.breakOut(e, i); break; }
        const j = this.hop(e, i, field); if (j < 0) break; a.from[e] = i; a.cell[e] = j; this.packed[i]--; this.packed[j]++; const x = j % this.W, q = (j - x) / this.W, y = q % this.H; a.x[e] = x; a.y[e] = y; a.z[e] = (q - y) / this.H; }
      this.burn(e, C.COT * C.MASS * a.size[e] ** 3 * walked * C.CELL * 86400 / C.DAY / 1); }
    foe(e, i) { const me = this.cols[this.a.col[e]]; let h = 0, o = 0; for (const c of this.cols) if (c.team === me.team) h = max(h, c.home[i]); else o = max(o, c.home[i]); return o > h; }
    hop(e, i, field) {
      const a = this.a, s = this.soil, f = s.fill, { W, H, D } = this, x = i % W, q = (i - x) / W, y = q % H, z = (q - y) / H, from = a.from[e], r = this.rnd; let best = -1, w = -1, sum = 0;
      const lost = field && r() < 0.08; const see = j => { if (f[j] > 1 || (this.packed[j] >= 5 && a.kind[e] < 3 && r() < 0.97)) return;   // MADE: about 5 ants fill a cell, and others mostly go round
        if (field && !lost) { const v = field[j] * (0.92 + 0.16 * r()); if (v > w) { w = v; best = j; } } else { const p = j === from ? 0.08 : j - i === i - from ? 2 : 1; sum += p; if (r() * sum < p) best = j; } };
      if (x > 0) see(i - 1); if (x < W - 1) see(i + 1); if (y > 0) see(i - W); if (y < H - 1) see(i + W); if (z > 0) see(i - W * H); if (z < D - 1) see(i + W * H);
      if (field && !lost && field === this.cols[a.col[e]].home && field[i] >= w) return -1; return best; }
    surface(e) { const a = this.a, r = this.rnd; a.place[e] = 1; a.hx[e] = a.x[e]; a.hz[e] = a.z[e]; a.x[e] += 0.5; a.z[e] += 0.5; a.trip[e] = 0; a.dir[e] = a.knows[e] && a.task[e] === FORAGE ? atan2(a.fz[e] - a.z[e], a.fx[e] - a.x[e]) : r() * 2 * PI; }
    // No fresh air: the way out is shut. Dig upward.
    breakOut(e, i) { const s = this.soil, a = this.a, up = i + this.W, y = floor(i / this.W) % this.H; if (a.carry[e] === 1) this.spill(i, a.load[e]); else this.letGo(e); a.carry[e] = a.load[e] = 0; if (y === this.H - 1) { const h = i % this.W + this.W * floor(i / (this.W * this.H)), k = s.takeHeap(h); if (k) { a.carry[e] = 1; a.load[e] = k; a.task[e] = HAUL; a.wait[e] = 2; } } else if (s.free(up)) { a.from[e] = i; a.cell[e] = up; a.y[e]++; } else this.bite(e, up); }
    escape(e, dt) { const a = this.a, s = this.soil, i = a.cell[e]; if (this.rnd() > 0.5 * dt) return; for (const j of this.around(i)) if (s.free(j) && s.water[j] < 0.6) { a.from[e] = i; a.cell[e] = j; [a.x[e], a.y[e], a.z[e]] = s.xyz(j); return; }
      if (!s.free(i)) { if (a.carry[e]) return void (this.rnd() < 0.2 && a.carry[e] === 1 && a.kind[e] !== 2 && this.shiftUp(e, i)); if (a.kind[e] === 2) return void this.shiftUp(e, i); const k = s.take(i); if (!k) return; a.carry[e] = 1; a.load[e] = k; a.task[e] = HAUL; this.burn(e, this.work(e) * 2 / C.DAY); } }
    shiftUp(e, i) { const a = this.a, s = this.soil; let b = -1, d = 1e9; for (const j of (s.opened === s.version ? s.open : s.listOpen())) { const p = s.xyz(j), q = abs(p[0] - a.x[e]) + abs(p[1] - a.y[e]) + abs(p[2] - a.z[e]); if (q < d) { d = q; b = j; } } if (b >= 0 && d < 6) { a.cell[e] = a.from[e] = b; [a.x[e], a.y[e], a.z[e]] = s.xyz(b); } }

    // ---------- on the ground ----------
    above(e, dt) {
      const a = this.a, r = this.rnd, s = this.soil, col = this.cols[a.col[e]], { W, Z } = this; if (this.contact(e, dt)) return; if (a.wait[e] > 0) { a.wait[e] -= dt; return; } a.trip[e] += dt;
      if (this.arena) { const A = this.arena; a.dir[e] = Trails.steer({ x: a.x[e], z: a.z[e], dir: a.dir[e] }, () => 0, A.wall, r, 20, null, 0, 0.6); const v = this.pace(e) * dt, X = a.x[e] + cos(a.dir[e]) * v, Z1 = a.z[e] + sin(a.dir[e]) * v; if (!A.wall(X, Z1)) { a.x[e] = X; a.z[e] = Z1; } return; }
      let task = a.task[e], x = a.x[e], z = a.z[e], pull = null, strength = 0; const cap = this.crop(e), hx = a.hx[e] + 0.5, hz = a.hz[e] + 0.5, away = hypot(x - hx, z - hz), home = atan2(hz - z, hx - x);
      if (!ACTIVE.has(task)) task = a.task[e] = HOME; if (this.outdoors(e, dt, x, z, col)) return; task = a.task[e];
      // Spiders and enemies: alarm scent draws ants in, soldiers most
      const al = this.alarm.at(x, z); if (al > 0.5 && a.carry[e] === 0 && r() < (a.kind[e] === 1 ? 1 : 0.4)) { for (let q = 0; q < this.spiders.length; q++) { const p = this.spiders[q]; if (hypot(p.x - x, p.z - z) < 2.2) { a.grip[e] = 9000 + q; return; } } }
      if (task === HAUL || task === BURY) { const h = s.heap[(x | 0) + W * (z | 0)] || 0, far = task === BURY ? 20 : 11;   // MADE: she drops dirt well away from the hole, more often where there is dirt already (Lasius niger does the second: Khuong and others 2016)
        if (away > far && !s.hole(x | 0, z | 0) && r() < (0.12 + min(0.5, 0.05 * h)) * dt * 2 || a.trip[e] > 40) { if (task === HAUL) s.drop(x, z, a.load[e]); else this.dead.push({ x, y: 0, z, cell: 0, top: true, J: a.load[e], age: 0, size: 0.9, col: a.col[e] }); a.carry[e] = a.load[e] = 0; this.go(e, HOME); a.dir[e] += PI; return; } pull = home + PI; strength = 0.5; }
      if (task === FORAGE) {
        const nose = 2.2 + 1.8 * a.smell[e]; let f = null, d = nose; for (const q of this.food) { const D1 = hypot(q.x - x, q.z - z); if (D1 < d) { d = D1; f = q; } } for (const q of this.plants) if (q.J > 1) { const D1 = hypot(q.x - x, q.z - z); if (D1 < d) { d = D1; f = q; } }
        if (f) { if (d < 1.3) { const J = min(cap - a.crop[e], f.J, C.CROP * 1.6); if (J > 0) { if (this.watch && a.id[e] === this.watch.id) { this.watch.food += J; this.note(f.tended !== undefined ? 'Drank sugar from the aphids' : f.kind === 'sugar' ? 'Drank sugar water' : f.kind === 'seed' ? 'Ate from a seed' : 'Ate from a dead ' + (f.kind === 'spider' ? 'spider' : 'insect')); } a.crop[e] += J; f.J -= J; col.ate += J; if (f.tended !== undefined) f.tended = 1; } a.knows[e] = f.J > cap ? 1 : 0; a.fx[e] = f.x; a.fz[e] = f.z; a.carry[e] = 2; a.load[e] = f.J > cap ? 1 : 0.2; a.wait[e] = 3; this.go(e, HOME); a.wait[e] = 3; a.dir[e] = home; if (f.tended !== undefined && a.kind[e] === 0 && r() < 0.35) { this.go(e, 16); a.wait[e] = 3; } if (!f.found) { f.found = 1; if (!col.rival && (this.foodSaid = (this.foodSaid || 0) + 1) <= 3) { this.say('good', f.tended !== undefined ? 'Ants found the aphids and drink their sugar.' : 'An ant found food. She lays a scent trail on the way home.', [x, 0, z, true]); } } return; } a.dir[e] = atan2(f.z - z, f.x - x); this.walk(e, dt); return; }
        if (a.knows[e]) { const D1 = hypot(a.fx[e] - x, a.fz[e] - z); if (D1 < 2) a.knows[e] = 0; else { pull = atan2(a.fz[e] - z, a.fx[e] - x); strength = 1.6; } } else { pull = home + PI; strength = col.trail.near(x, z) > 1 ? 0.7 : 0.12; }
        if (al > 1 && r() < 0.3) { pull = this.uphill(x, z, a.dir[e]); strength = 1.5; }
        if (this.enemies && r() < 0.08 * dt * (a.kind[e] === 1 ? 4 : 1)) { const h = this.enemyHole(e, x, z); if (h && !this.blocked(e, h)) { a.place[e] = 0; a.cell[e] = a.from[e] = h; [a.x[e], a.y[e], a.z[e]] = s.xyz(h); this.go(e, RAID); return; } }
        if (a.trip[e] > 50 + 30 * a.smell[e] || a.crop[e] < 0.05 * cap && a.trip[e] > 40) { this.go(e, HOME); a.knows[e] = 0; a.dir[e] = home; return; } }
      if (task === HOME) {
        if (away < 2.2 || a.trip[e] > 60) { const h = this.door(e, x, z); if (h >= 0) { const [X, Y, Zz] = s.xyz(h); a.place[e] = 0; a.cell[e] = a.from[e] = h; a.x[e] = X; a.y[e] = Y; a.z[e] = Zz; a.trip[e] = 0; if (a.carry[e] === 2 || a.carry[e] >= 4) return; this.go(e, a.crop[e] < 0.3 * cap && r() < 0.5 ? FORAGE : NURSE); return; }
          if (away < 1.2) { if (a.carry[e] === 1) { s.drop(x, z, a.load[e]); a.carry[e] = a.load[e] = 0; } const ix = clamp(a.hx[e] | 0, 1, W - 2), iz = clamp(a.hz[e] | 0, 0, this.D - 1), k = s.takeHeap(ix + W * iz) || s.take(s.i(ix, this.H - 1, iz)); if (k) { if (a.carry[e] >= 3) this.letGo(e); a.carry[e] = 1; a.load[e] = k; this.go(e, HAUL); a.wait[e] = 1; return; } a.hx[e] = col.hx; a.hz[e] = col.hz; } }
        pull = home; strength = a.trip[e] > 60 ? 0.3 : 2.2;   // she keeps a rough sense of where home is: measured in desert ants, and Lasius niger learns routes
        if (a.carry[e] === 2 && a.load[e] > 0.5 || (a.carry[e] === 6 || a.carry[e] === 7) && a.knows[e]) col.trail.add(x, z, this.pace(e) * dt); }
      if (task === RAID) { this.go(e, HOME); }
      a.dir[e] = Trails.steer({ x, z, dir: a.dir[e] }, (u, v) => task === HOME || task === FORAGE ? col.trail.near(u, v) : 0, (u, v) => u < 0.6 || v < 0.6 || u > W - 0.6 || v > Z - 0.6, r, Trails.K / a.smell[e], pull, strength, 0.5); this.walk(e, dt); }
    walk(e, dt) { const a = this.a, v = this.pace(e) * (a.carry[e] === 1 ? 0.75 : 1) * dt; a.x[e] = clamp(a.x[e] + cos(a.dir[e]) * v, 0.6, this.W - 0.6); a.z[e] = clamp(a.z[e] + sin(a.dir[e]) * v, 0.6, this.Z - 0.6); this.burn(e, C.COT * C.MASS * a.size[e] ** 3 * v * C.CELL * 86400 / C.DAY); }
    uphill(x, z, d) { let b = d, w = -1; for (let q = 0; q < 8; q++) { const A = q * PI / 4, v = this.alarm.at(x + 2 * cos(A), z + 2 * sin(A)); if (v > w) { w = v; b = A; } } return b; }
    door(e, x, z) { const s = this.soil, a = this.a, me = this.cols[a.col[e]]; let b = -1, d = a.trip[e] > 60 ? 9 : 2.6; for (let u = max(0, floor(x - d)); u <= min(this.W - 1, x + d); u++) for (let v = max(0, floor(z - d)); v <= min(this.D - 1, z + d); v++) if (s.hole(u, v)) { const q = hypot(u + 0.5 - x, v + 0.5 - z), i = s.i(u, this.H - 1, v); if (q < d) { d = q; b = i; } } return b; }
    enemyHole(e, x, z) { const s = this.soil, me = this.cols[this.a.col[e]]; if (z > this.D + 7) return 0; for (let u = max(0, floor(x - 7)); u <= min(this.W - 1, x + 7); u++) for (let v = max(0, floor(z - 7)); v <= min(this.D - 1, z + 7); v++) if (s.hole(u, v)) { const i = s.i(u, this.H - 1, v); let h = 0, o = 0; for (const c of this.cols) if (c.team === me.team) h = max(h, c.home[i]); else o = max(o, c.home[i]); if (o > h && o > 1e-20) return i; } return 0; }

    // ---------- slower things ----------
    things(d) {
      const r = this.rnd; this.old = (this.old || 0) + d; if (this.old > 0.1) { const k = exp(-this.old / 1.5), F = this.fresh; this.old = 0; for (let i = 0; i < F.length; i++) if (F[i]) F[i] = F[i] > 0.01 ? F[i] * k : 0; }
      for (let q = this.food.length - 1; q >= 0; q--) { const f = this.food[q]; f.age += d; if (f.J < 0.3 || f.age > 40) { this.lost += f.J; this.food.splice(q, 1); } }
      for (let q = this.dead.length - 1; q >= 0; q--) { const f = this.dead[q]; f.age += d; if (f.age > 12) { this.lost += f.J; this.dead.splice(q, 1); } }   // MADE: gone after 12 days
      for (let q = this.plants.length - 1; q >= 0; q--) { const p = this.plants[q], J = min(p.n * C.HONEYDEW * d, max(0, 400 - p.J)); p.J += J; this.brought += J; p.tended = max(0, p.tended - d / 4); p.n = clamp(p.n + p.n * d * (p.tended > 0 ? 0.08 * (1 - p.n / 60) : -0.02), 0, 60); if (p.n < 1) { this.lost += p.J; this.plants.splice(q, 1); this.say('bad', 'The aphids died out: no ant looked after them.'); } }   // MADE: growth and limit
      if (this.seasons) this.temp = 15 + 10 * Math.sin(2 * PI * (this.day + 30) / 365);   // MADE: 5 C in the coldest week, 25 C in the warmest; day 0 is in late spring
      if (this.raining > 0) { this.raining -= d; for (let q = 0; q < 77 * d; q++) if (r() < 0.9) this.soil.pour(r() * this.W, r() * this.Z, 1.2); if (this.raining <= 0) this.say('good', 'The rain stops.'); } else if (this.nature && this.day > 4 && r() < d / 14) this.shower();   // MADE: a shower about every two weeks
      if (this.nature && r() < 0.9 * d) { const J = 40 + 320 * r() * r(); this.drop(4 + r() * (this.W - 8), 4 + r() * (this.Z - 8), J, r() < 0.5 ? 'insect' : 'seed'); } }
    slow(dt) {
      const a = this.a; const h = new Array(this.cols.length).fill(0), y = h.slice(); for (const b of this.brood) y[b.col]++; for (let e = 0; e < this.n; e++) if (a.on[e] && a.kind[e] < 2) h[a.col[e]]++; while (this.n > 0 && !a.on[this.n - 1]) this.n--;
      const teams = new Set(); this.cols.forEach((c, i) => { c.helpers = h[i]; c.young = y[i]; c.threat = max(0, c.threat - dt / C.DAY / 20); if (h[i] || this.queens(c).length) { teams.add(c.team); c.gone = false; } else if (!c.gone) { c.gone = true; this.say(c.rival ? 'good' : 'bad', `${c.name} has died out.`); } }); this.enemies = teams.size > 1;
      for (const c of this.cols) if (!c.rival || c.stage < 5) while (c.team === c.id && c.stage < 5) { const n = this.next5(c); if (!n.ready) break; c.stage++; this.say('stage', `${c.name} reached stage ${c.stage + 1}: ${STAGES[c.stage].name}. ${STAGES[c.stage].gift}`); } }
    next5(c) { const n = STAGES[c.stage + 1]; if (!n) return { ready: false, list: [] }; const t = this.tally(c); for (const o of this.cols) if (o !== c && o.team === c.id) { const u = this.tally(o); t.ants += u.ants; t.food += u.food; t.queens += u.queens; } const have = { ants: t.ants, food: t.food, space: t.space, queens: t.queens }, list = Object.entries(n.need).map(([k, v]) => ({ k, have: have[k], need: v })); return { name: n.name, gift: n.gift, list, ready: list.every(q => q.have >= q.need) }; }
    // A friendly second nest, with a queen and workers who walk over (Lasius neglectus and the Argentine ant spread this way)
    bud(col, x, z) { const a = this.a, qs = this.queens(col); if (qs.length < 2) return null; const b0 = this.brought, c = this.colony({ x, z, name: 'Your new nest', genes: { ...col.genes }, color: col.color, team: col.id, stage: col.stage, gen: col.gen }); const old = this.queens(c)[0], q = qs[qs.length - 1]; a.on[old] = 0; this.move(q, c); let n = 0; for (let e = 0; e < this.n && n < 25; e++) if (a.on[e] && a.col[e] === col.id && a.kind[e] < 2 && a.place[e] === 0 && a.carry[e] === 0) { this.move(e, c); n++; } this.brought = this.stock() + this.heat + this.lost; this.say('good', 'A queen and 25 workers start a friendly new nest.', [c.hx, this.H - 5, 1]); return c; }
    move(e, c) { const a = this.a; a.col[e] = c.id; a.cell[e] = a.from[e] = c.qcell; [a.x[e], a.y[e], a.z[e]] = this.soil.xyz(c.qcell); a.hx[e] = c.hx; a.hz[e] = c.hz; a.place[e] = 0; a.grip[e] = -1; a.knows[e] = 0; }

    // MADE: the spider's size, appetite and speed
    prowl(q, dt) {
      const p = this.spiders[q], a = this.a, r = this.rnd; p.age += dt / C.DAY; const hold = p.hold || 0; p.hold = 0; p.wait -= dt; const J = min(p.J, 12 * dt / C.DAY); p.J -= J; this.heat += J;
      if (p.hp <= 0) { this.food.push({ id: this.next++, x: p.x, z: p.z, J: p.J, J0: p.J, kind: 'spider', age: 0 }); this.spiders.splice(q, 1); for (let e = 0; e < this.n; e++) if (a.grip[e] >= 9000) a.grip[e] = -1; this.say('good', 'The ants beat the spider. Now it is food.', [p.x, 0, p.z, true]); return; }
      if (p.eaten > 14 || p.age > 12) { this.lost += p.J; this.spiders.splice(q, 1); for (let e = 0; e < this.n; e++) if (a.grip[e] >= 9000) a.grip[e] = -1; this.say('good', `The spider is full and leaves. It ate ${p.eaten} ants.`); return; }
      p.hp = min(1, p.hp + 0.0005 * dt); let e0 = -1, d = 11; for (let e = 0; e < this.n; e++) if (a.on[e] && a.place[e] === 1 && a.up[e] < 1) { const D1 = hypot(a.x[e] - p.x, a.z[e] - p.z); if (D1 < d) { d = D1; e0 = e; } }
      if (e0 >= 0 && d < 1.8 && p.wait <= 0) { this.alarm.add(p.x, p.z, 40); if (r() < 0.7 / this.strength(e0) ** 0.3) { this.die(e0, 'eaten', q); p.eaten++; p.wait = 9; } else { p.wait = 5; this.hurtIn(e0, true); } return; }
      if (p.wait > 3 || hold > 3) return; if (e0 >= 0) p.dir = atan2(a.z[e0] - p.z, a.x[e0] - p.x); else p.dir += (r() - 0.5) * 0.6; const v = (e0 >= 0 && p.wait <= 0 ? 7 : 2) * dt; p.x += cos(p.dir) * v; p.z += sin(p.dir) * v; if (p.x < 3 || p.x > this.W - 3 || p.z < 3 || p.z > this.Z - 3) { p.dir += PI * 0.8; p.x = clamp(p.x, 3, this.W - 3); p.z = clamp(p.z, 3, this.Z - 3); } }

    /* A staged battle with nothing else going on: no hunger, no nest. sides: [[number, genes], [number, genes]]. shape: 'dish' (10 cm across) or
       'tunnel' (one ant wide). speed 1 is as filmed. Returns survivors, and when each ant died. */
    static battle(sides, o = {}) {
      const w = new World({ seed: o.seed || 1, soil: new Soil({ W: 80, H: 8, D: 1, Z: 40 }) }), R0 = o.radius || 12.5; w.nature = false; w.enemies = true; w.fightSpeed = o.speed || 1; w.bold = o.bold;
      w.arena = { wall: o.shape === 'tunnel' ? (x, z) => x < 1 || x > 79 || abs(z - 20) > 0.7 : (x, z) => hypot(x - 40, z - 20) > R0 };
      sides.forEach(([n, g], k) => { w.cols.push({ id: k, name: 'Side ' + (k + 1), genes: { ...World.BASE, ...g }, team: k, rival: true, stage: 0, killed: 0, died: 0, threat: 0, trail: new Trails.Scent(80, 40), home: new Float32Array(w.soil.N), hx: 40, hz: 20 }); for (let q = 0; q < n; q++) { const e = w.ant(w.cols[k], 0, 0, 1); w.a.place[e] = 1; w.a.size[e] = g.size || 1; w.a.jaws[e] = g.jaws || 1; w.a.life[e] = 1e9; w.a.crop[e] = 1e6; if (o.shape === 'tunnel') { w.a.x[e] = k ? 78 - q * 0.3 % 36 : 2 + q * 0.3 % 36; w.a.z[e] = 20; w.a.dir[e] = k ? PI : 0; } else { const A = w.rnd() * 2 * PI, d = R0 * 0.95 * sqrt(w.rnd()); w.a.x[e] = 40 + d * cos(A); w.a.z[e] = 20 + d * sin(A); } } });
      const dt = 0.25, live = [0, 1].map(k => sides[k][0]), out = []; let k5 = 0; while (w.t < (o.secs || 4620)) { w.t += dt; w.pairs = 0; w.onTop.fill(-1); const a = w.a; for (let e = 0; e < w.n; e++) if (a.on[e]) { a.held[e] = 0; const i = (a.x[e] | 0) + 80 * (a.z[e] | 0); w.nxt[e] = w.onTop[i]; w.onTop[i] = e; } for (let e = 0; e < w.n; e++) if (a.on[e] && a.grip[e] >= 0 && a.on[a.grip[e]]) a.held[a.grip[e]]++; for (let e = 0; e < w.n; e++) if (a.on[e]) w.above(e, dt); live[0] = live[1] = 0; for (let e = 0; e < w.n; e++) if (a.on[e]) live[a.col[e]]++; if (w.t >= k5) { out.push([w.t, ...live]); k5 += 60; } if (!live[0] || !live[1]) break; }
      return { left: live, secs: w.t, log: out, grips: w.gripped || 0 }; }

    // The hand
    grab(e) { const a = this.a; if (!a.on[e]) return; for (let q = 0; q < this.n; q++) if (a.grip[q] === e) a.grip[q] = -1; a.grip[e] = -1; a.up[e] = 0; a.place[e] = 2; }
    put(e, x, y, z, top) { const a = this.a, s = this.soil; if (!a.on[e]) return; a.wait[e] = 0; if (!top) { const i = s.i(clamp(round(x), 0, this.W - 1), clamp(round(y), 0, this.H - 1), clamp(round(z), 0, this.D - 1)); if (s.free(i)) { a.place[e] = 0; a.cell[e] = a.from[e] = i; [a.x[e], a.y[e], a.z[e]] = s.xyz(i); return; } } a.place[e] = 1; a.x[e] = clamp(x, 1, this.W - 1); a.z[e] = clamp(z, 1, this.Z - 1); a.trip[e] = 0; if (a.kind[e] >= 2) a.task[e] = HOME; }

    // ---------- save and load ----------
    save() { const a = {}, ids = []; for (let e = 0; e < this.n; e++) if (this.a.on[e]) ids.push(e); const at = new Map(ids.map((e, i) => [e, i])); for (const k of F32) a[k] = ids.map(e => +this.a[k][e].toPrecision(9)); for (const k of [...I32, ...U8]) a[k] = ids.map(e => this.a[k][e]); a.grip = a.grip.map(g => g >= 9000 ? g : at.has(g) ? at.get(g) : -1); a.pat = a.pat.map(() => -1); a.nursed = a.nursed.map(() => 0); const w = f => Array.from(f, v => +v.toPrecision(3));
      return { v: 1, t: this.t, temp: this.temp, cap: this.cap, nature: this.nature, seasons: !!this.seasons, raining: this.raining || 0, rnd: this.rnd.get(), next: this.next, a, soil: this.soil.save(), cols: this.cols.map(({ trail, home, ...c }) => ({ ...c, trail: trail.sum > 0.5 ? w(trail.c) : null })), brood: this.brood, food: this.food, dead: this.dead, plants: this.plants, spiders: this.spiders, rooms: this.rooms, leaves: this.leaves, tents: this.tents, flight: this.flight, flyAll: !!this.flyAll, news: this.news.slice(-12), heat: this.heat, brought: this.brought, lost: this.lost, maids: this.maids || {}, count: this.count, watch: this.watch || null }; }
    static load(s) { const R = Random(1), q = new World({ seed: 1, cap: s.cap, nature: s.nature, soil: Soil.load(s.soil, R) }); q.rnd = R; q.rnd.set(s.rnd); const n = s.a.id.length; q.n = n; for (const k of [...F32, ...I32, ...U8]) for (let e = 0; e < n; e++) if (s.a[k]) q.a[k][e] = s.a[k][e]; q.rooms = s.rooms || []; q.leaves = s.leaves || []; q.tents = s.tents || []; q.flight = s.flight || 0; q.flyAll = !!s.flyAll; for (const k of ['t', 'temp', 'next', 'brood', 'food', 'dead', 'plants', 'spiders', 'news', 'heat', 'brought', 'lost', 'maids', 'count', 'watch', 'seasons', 'raining']) q[k] = s[k];
      q.cols = s.cols.map(c => { const t = new Trails.Scent(q.W, q.Z); if (c.trail) { t.c.set(c.trail); t.sum = 1; } return { ...c, trail: t, home: new Float32Array(q.soil.N) }; }); if (q.watch) { q.watch.e = Array.prototype.indexOf.call(q.a.id.subarray(0, n), q.watch.id); if (q.watch.e < 0 && !q.watch.end) q.watch = null; } q.rehash(); q.fields(200); q.slow(0); return q; }
  }
  const BIG = [1.45, 1.55, 1.8];   // MADE: length of soldiers, majors and super majors, in workers
  const NB = new Int32Array(6), r01 = w => w.rnd();
  Object.assign(World, { C, GENES, LIMIT, BASE, TASKS, STAGES, Random, Soil, Trails });
  if (node) module.exports = require('./jobs.js')(World); else root.AntWorld = World;
})(typeof self !== 'undefined' ? self : this);
