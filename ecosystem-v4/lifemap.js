/* lifemap.js: plants and herds on a whole land at once. No page code.

     const M = new LifeMap(land, { Eco, Herds, Places, Evolve, block: 4, seed: 1 });       // land from handoff.js
     const h = M.release({ genes, each: 0.02, name: 'Grazers' });                           // animals for each 25 m2; where(p) picks places, else everywhere
     M.years(10);                          // or M.step() again and again; when it returns true, a year is over: M.learn(M.jobs.map(...)), see years()
     M.setLand(newLand, { block, gap });    // the land has changed, gap years have gone by
     M.matter()                             // kg of dry matter in everything, the same forever

   Every PLACE (places.js) holds one square of the ecosystem's own plants, soil, water and snow (eco/world.js itself, with every square standing for a whole place),
   and one table of animals for each herd (herds.js). All amounts are for one square of 25 m2; squares[p] says how many there are.
   MOVING   Herds spread like heat: from crowded to empty over each border, SPREAD m2 a year, a FIT to herds that spread along a strip of the sim with every animal. It moves animals and never makes any.
            Only borders that can be walked over count, so deep water stops them.
   LUCK     Every 48 days the number in each place is redrawn with the scatter that so many births and deaths by chance would give. Small herds can die out. Extra young are built from the soil there, missing ones go back to it.
   GENES    evolve.js. Every year some places are looked at (one in `look`), the others keep what they learned last.
   SIMPLIFIED  One height, one climate and one mean set of genes for a place. Steady weather: the usual clouds as an even light, a little rain every day. What the soil cannot hold leaves by the rivers the same day.
            Seeds do not cross from place to place. Land under deep water or ice keeps its matter until it is dry again. Rivers do not stop anyone here, only lakes and the sea.
   TO ADD LATER, each at one place: hunters are a herd whose step fills env.kill for the others (herds.js takes it already, the hunt itself is not written); more plant eaters are more herds, they already share food and crowd;
            water life would get places of its own from places.js, where now everything too deep is -1; new genes are new rows in the ecosystem's GENES. */
(function (root) {
'use strict';
const FIELDS = ['soil', 'grass', 'shrub', 'litter', 'fungi', 'flesh', 'water', 'snow'], MATTER = FIELDS.slice(0, 6), MOVE = 8, LUCK = 24, SPREAD = 2000, RICH = 1.05;
class LifeMap {
  constructor(land, o) {
    this.o = o = Object.assign({ block: 4, seed: 1, days: 2, luck: true, evolve: true, look: 50, pace: 1 }, o); this.Eco = o.Eco; this.H = o.Herds(o.Eco); this.rnd = o.Eco.Random(o.seed + 77); this.herds = []; this.days = 0; this.year = 0; this.day = 90; this.count = 0; this.out = {}; this.env = {}; this.jobs = []; this.passed = 0; this.short = 0;
    this.bed = new Float64Array(land.nx * land.ny).fill(RICH * this.Eco.AREA); this.lent = new Float64Array(this.bed.length); this.shape(land, o.block); const w = this.w, all = RICH * this.Eco.AREA;
    w.grass.fill(0.2 * all); w.shrub.fill(0.0625 * all); w.litter.fill(0.12 * all); w.fungi.fill(0.05 * all); w.soil.fill(all * (1 - 0.2 - 0.0625 - 0.12 - 0.05)); w.water.fill(0.7 * this.Eco.BUCKET);        // the ecosystem's own first year, evenly spread
    for (let i = 0; i < this.bed.length; i++) if (this.P.place[i] >= 0) this.bed[i] = 0; }

  /* Places and their climate for a land. Fills nothing */
  shape(land, block) {
    const { Eco, o } = this, P = this.P = o.Places(land, { block, where: o.where }), n = P.count, w = this.w = Eco.World({ W: Math.max(1, n), H: 1, seed: 1, arrivals: false, cap: 1, alone: true }); this.land = land; this.N = n; this.squares = P.squares.slice(); this.count = 0;
    for (const f of FIELDS) w[f].fill(0); let rain = 0, all = 0; for (let p = 0; p < n; p++) { rain += P.rain[p] * P.points[p]; all += P.points[p]; } rain = all ? rain / all : 0; w.rainShare = Float64Array.from(P.rain, r => rain > 0 ? r / rain : 1);
    w.climate = { temp: land.temp, swing: land.swing, rain: rain * 1000 / 365, cloud: 1, sun: Eco.cloudDim(0.45) / Eco.cloudDim(1), wind: 0 }; this.usual = { rain: w.climate.rain, sun: w.climate.sun }; this.sky = land.sky ? land.sky(Eco) : null; for (let p = 0; p < n; p++) w.height[p] = Math.max(0, P.height[p]) / 1000; w.heights(); w.day = this.day;
    w.runoff = () => { const B = Eco.BUCKET, W = w.water; for (let p = 0; p < n; p++) if (W[p] > B) { w.waterOut += W[p] - B; W[p] = B; } }; this.borders(); }
  // How many m2 a year mix over each border. A sliver of land cannot lose more than it holds in one move
  borders() { const { P, squares, o } = this, L = P.width.length, sum = new Float64Array(this.N), t = MOVE * o.days / 365, r = this.rate = Float64Array.from({ length: L }, (_, l) => (o.spread || SPREAD) * P.width[l] / P.far[l]); for (let l = 0; l < L; l++) { sum[P.links[2 * l]] += r[l]; sum[P.links[2 * l + 1]] += r[l]; } const ok = p => squares[p] > 0 ? Math.min(1, 0.5 * squares[p] * 25 / (sum[p] * t || 1)) : 0; this.flowing = r.map((v, l) => v * Math.min(ok(P.links[2 * l]), ok(P.links[2 * l + 1]))); }

  release({ genes, each, where, name }) { const { H, N } = this, NG = this.Eco.NG, h = { name, n: new Float64Array(N * H.SIZE), z: new Float64Array(N * NG), V: new Float64Array(N * NG).fill(0.00045), slope: new Float64Array(N * NG), bend: new Float64Array(N * NG), known: new Uint8Array(N), kinds: new Array(N), size: new Float64Array(N), gen: new Float64Array(N), turn: new Float64Array(N) }, k = H.kind(genes); let kg = 0;
    for (let p = 0; p < N; p++) { for (let g = 0; g < NG; g++) h.z[p * NG + g] = genes[g]; h.kinds[p] = k; h.gen[p] = this.age(k); if (!where || where(p)) { H.seed(k, h.n, p * H.SIZE, each); kg += H.mass(k, h.n, p * H.SIZE) * this.squares[p]; } } this.added = (this.added || 0) + kg * this.Eco.DRY; this.herds.push(h); this.tally(h); return h; }
  /* A herd as it was saved: genes z (NG for each place), animals for each square, and what the plants and the soil hold (w), so that it opens on eaten plants. x, y: where the saved places stood, for a map that came out a little different */
  adopt({ name, z, each, x, y, w }) { const { H, N, P } = this, NG = this.Eco.NG, same = each.length === N, h = this.release({ genes: this.Eco.PLAIN.slice(), each: 0, name }); let kg = 0;
    for (let p = 0; p < N; p++) { let q = p; if (!same) { let far = Infinity; for (let i = 0; i < each.length; i++) { const d = (x[i] - P.x[p]) ** 2 + (y[i] - P.y[p]) ** 2; if (d < far) { far = d; q = i; } } } for (let k = 0; k < NG; k++) h.z[p * NG + k] = z[q * NG + k]; h.kinds[p] = H.kind(h.z.subarray(p * NG, p * NG + NG)); h.gen[p] = this.age(h.kinds[p]); if (w) for (const f in w) this.w[f][p] = w[f][q]; if (each[q] > 0) { H.seed(h.kinds[p], h.n, p * H.SIZE, each[q]); kg += H.mass(h.kinds[p], h.n, p * H.SIZE) * this.squares[p]; } } this.added = w ? 0 : this.added + kg * this.Eco.DRY; this.tally(h); return h; }
  age(k) { return this.o.Evolve.GENERATION * Math.pow(k.adult / 21, 0.25); }                       // years from parent to child, longer for large animals as all times in the ecosystem are, M^0.25
  tally(h) { const { H } = this; let s = 0; for (let p = 0; p < this.N; p++) s += h.size[p] = H.count(h.n, p * H.SIZE) * this.squares[p]; return h.total = s; }

  /* Some days everywhere. True when that ended a year. short: kg eaten in a step beyond what a place had, taken from its soil so that the books close. It should stay next to nothing */
  step() {
    const { w, H, Eco, env, out, squares, o, N, herds } = this, { E_DRY, DRY } = Eco, NX = H.SIZE, days = Math.min(o.days, 365 - this.days); if (!this.days) this.start(); if (this.sky) { const s = this.sky(w.day); w.climate.rain = this.usual.rain * s.rain; w.climate.sun = this.usual.sun * s.sun; }
    w.bare(days, 0, true); this.day = w.day;
    for (let p = 0; p < N; p++) { if (!(squares[p] > 0)) continue; env.T = w.tempAt(p); env.see = 1 - Math.min(1, w.snow[p] / Eco.SNOW_DIG); env.crowd = 0; for (const h of herds) if (h.size[p] > 0) env.crowd += H.crowd(h.kinds[p], h.n, p * NX);
      const j = this.watch[p]; if (j) { env.grass = w.grass[p]; env.shrub = w.shrub[p]; const q = 5 * this.beat; j[q] = env.T; j[q + 1] = env.grass; j[q + 2] = env.shrub; j[q + 3] = env.see; j[q + 4] = env.crowd; }
      for (const h of herds) { if (!(h.size[p] > 0)) continue; const k = h.kinds[p]; env.grass = w.grass[p]; env.shrub = w.shrub[p]; env.kill = h.kill ? h.kill[p] : null; H.step(k, h.n, p * NX, env, days, out);
        const g = out.grass / (E_DRY * k.ep), s = out.shrub / (E_DRY * k.ep); const lack = Math.max(0, g - w.grass[p]) + Math.max(0, s - w.shrub[p]); if (lack > 0) { this.short += lack * squares[p]; w.soil[p] -= lack; } w.grass[p] = Math.max(0, w.grass[p] - g); w.shrub[p] = Math.max(0, w.shrub[p] - s); w.litter[p] += (g + s) * (1 - k.ep); w.soil[p] += out.burned / E_DRY + DRY * out.slip; w.flesh[p] += DRY * (out.dead + out.killed); h.turn[p] += (out.born + out.starved) * squares[p]; } }
    this.beat++; this.count++; if (this.count % MOVE === 0) for (const h of herds) { this.tally(h); this.move(h, MOVE * o.days); this.tally(h); if (o.luck && this.count % LUCK === 0) this.chance(h); }
    this.days += days; if (this.days < 365) return false; this.finish(); return true;
  }
  // At the start of a year: which places are looked at, and room to write down what their herds live through
  start() { const { o, N, H } = this, beats = Math.ceil(365 / o.days); this.beat = 0; this.watch = new Array(N); this.seen = []; if (!o.evolve) return; for (const h of this.herds) for (let p = 0; p < N; p++) { if (!(h.size[p] > 0) || (p * 7919 + this.year) % o.look) continue; const t = this.watch[p] = this.watch[p] || new Float32Array(5 * beats), NG = this.Eco.NG; this.seen.push({ h, p, job: { genes: Array.from(h.z.subarray(p * NG, p * NG + NG)), table: h.n.slice(p * H.SIZE, (p + 1) * H.SIZE), trace: t, days: o.days } }); } }
  finish() { this.days = 0; this.year++; this.passed += this.o.pace; for (const h of this.herds) this.tally(h); this.jobs = (this.seen || []).map(s => s.job); }
  /* The answers of Evolve.slopes to this.jobs, in the same order, wherever they were worked out. Then the genes move on by `pace` years */
  learn(answers) {
    const { seen, o, P, squares, N } = this, NG = this.Eco.NG; if (!o.evolve) return; seen.forEach(({ h, p }, i) => { h.slope.set(answers[i].slope, p * NG); h.bend.set(answers[i].bend, p * NG); h.known[p] = 1; });
    for (const h of this.herds) { let more = true; while (more) { more = false; const got = []; for (let l = 0; l < P.width.length; l++) { const a = P.links[2 * l], b = P.links[2 * l + 1]; if (h.known[a] !== h.known[b]) { const [from, to] = h.known[a] ? [a, b] : [b, a]; h.slope.copyWithin(to * NG, from * NG, from * NG + NG); h.bend.copyWithin(to * NG, from * NG, from * NG + NG); got.push(to); } } for (const p of got) if (!h.known[p]) { h.known[p] = 1; more = true; } }      // a place that was never looked at learns from its neighbor
      o.Evolve.change(h, o.pace, { links: P.links, rate: this.rate, area: squares.map(s => Math.max(1, s) * 25), rnd: this.rnd, luck: o.luck, mix: o.pace > 1 }); this.express(h); } this.seen = []; this.jobs = [];
  }
  // New genes make new bodies. The herd keeps its weight, so its number changes a little
  express(h) { const { H, N } = this, NG = this.Eco.NG, NX = H.SIZE; for (let p = 0; p < N; p++) { if (!(h.size[p] > 0)) { h.kinds[p] = H.kind(h.z.subarray(p * NG, p * NG + NG)); continue; } const m = H.mass(h.kinds[p], h.n, p * NX); h.kinds[p] = H.kind(h.z.subarray(p * NG, p * NG + NG)); h.gen[p] = this.age(h.kinds[p]); this.scale(h, p, m / H.mass(h.kinds[p], h.n, p * NX)); } this.tally(h); }
  scale(h, p, f) { if (f > 0 && f < 1e9) for (let b = p * this.H.SIZE, z = b + this.H.SIZE; b < z; b++) h.n[b] *= f; }
  years(n) { for (let y = 0; y < n; y++) { while (!this.step()); if (this.o.evolve) this.learn(this.jobs.map(j => this.o.Evolve.slopes(this.H, j))); if (this.each) this.each(this); } return this; }

  move(h, days) {
    const { P, H, w, squares, flowing, N } = this, NX = H.SIZE, NG = this.Eco.NG, { links } = P, DRY = this.Eco.DRY, n = h.n, old = n.slice(), t = days / 365 / 25, into = new Float64Array(N), out = new Float64Array(N), zi = new Float64Array(N * NG), vi = new Float64Array(N * NG);
    for (let l = 0; l < flowing.length; l++) { const a = links[2 * l], b = links[2 * l + 1], f = flowing[l] * t; if (!(f > 0) || (h.size[a] === 0 && h.size[b] === 0)) continue; const A = a * NX, B = b * NX, fa = f / squares[a], fb = f / squares[b], ka = h.kinds[a], kb = h.kinds[b]; let odd = 0;
      for (let q = 0; q < NX; q++) { const d = old[A + q] - old[B + q]; n[A + q] -= fa * d; n[B + q] += fb * d; if (ka !== kb) { const m = Math.min(H.GROWN, q / H.LEVELS | 0) * H.LEVELS + q % H.LEVELS; odd += d * (ka.mass[m] - kb.mass[m]); } } if (odd) w.soil[b] += fb * odd * DRY;        // a body that arrives among smaller or larger ones is counted as one of them; the rest is soil
      for (const [p, q] of [[a, b], [b, a]]) { const c = f * h.size[q] / squares[q]; out[q] += c; if (!(c > 0)) continue; into[p] += c; for (let k = 0; k < NG; k++) { const x = q * NG + k, y = p * NG + k, d = h.z[x] - h.z[y]; zi[y] += c * d; vi[y] += c * (h.V[x] - h.V[y] + 0.5 * d * d); } } }
    for (let p = 0; p < N; p++) if (into[p] > 0) { const q = 1 / (Math.max(0, h.size[p] - out[p]) + into[p]); for (let k = 0; k < NG; k++) { const e = p * NG + k, d = q * zi[e]; h.z[e] += d; h.V[e] = Math.max(1e-6, h.V[e] + q * vi[e] - 0.5 * d * d); } } }
  poisson(m) { const r = this.rnd; if (m > 60) return Math.max(0, Math.round(m + Math.sqrt(m) * r.normal())); let k = 0, p = Math.exp(-m), u = r(); while (u > p && k < 400) { u -= p; k++; p *= m / k; } return k; }
  chance(h) { const { H, w, squares } = this, NX = H.SIZE, DRY = this.Eco.DRY; for (let p = 0; p < this.N; p++) { const n = h.size[p], turn = h.turn[p]; h.turn[p] = 0; if (!(n > 0) || !(squares[p] > 0)) continue; const each = Math.max(1, n / Math.max(1e-6, turn)), f = this.poisson(n * each) / (n * each), kg = H.mass(h.kinds[p], h.n, p * NX) * (f - 1) * DRY; if (kg > 0 && w.soil[p] < 2 * kg) continue; w.soil[p] -= kg; for (let b = p * NX, z = b + NX; b < z; b++) h.n[b] *= f; h.size[p] = n * f; } this.tally(h); }

  /* A new shape of land. Everything a land point held stays on it: a place is the mean of its points. Animals leave points that go under for the rest of their place; if none is left they are lost to the bed.
     gap: years that went by. After a long time every empty place that can be walked to has been reached, so it gets a share of its neighbor's herd. The next years show whether they can live there. */
  setLand(land, { block = this.P.block, gap = 0 } = {}) {
    const { H, Eco } = this, NX = H.SIZE, NG = Eco.NG, old = { P: this.P, w: this.w, N: this.N }, herds = this.herds, bed = this.bed, inout = [this.w.waterIn, this.w.waterOut]; this.shape(land, block); const { P, w, N } = this, dry = new Float64Array(old.N); let lost = 0; w.waterIn = inout[0]; w.waterOut = inout[1];
    for (let i = 0; i < bed.length; i++) if (old.P.place[i] >= 0 && P.place[i] >= 0) dry[old.P.place[i]]++;
    for (let i = 0; i < bed.length; i++) { const a = old.P.place[i], p = P.place[i]; if (p >= 0) { const q = 1 / P.points[p]; if (a >= 0) for (const f of FIELDS) w[f][p] += old.w[f][a] * q; else { w.soil[p] += bed[i] * q; w.water[p] += 0.7 * Eco.BUCKET * q; bed[i] = 0; } } else if (a >= 0) { let s = 0; for (const f of MATTER) s += old.w[f][a]; for (const h of herds) if (!dry[a]) { const kg = H.mass(h.kinds[a], h.n, a * NX); s += Eco.DRY * kg; lost += H.count(h.n, a * NX) * land.cell * land.cell / 25; } bed[i] = s; } }
    this.drowned = lost;
    for (const h of herds) { const was = { n: h.n, z: h.z, V: h.V, slope: h.slope, bend: h.bend, known: h.known, kinds: h.kinds }, F = k => new Float64Array(N * k); Object.assign(h, { n: F(NX), z: F(NG), V: F(NG), slope: F(NG), bend: F(NG), known: new Uint8Array(N), kinds: new Array(N), size: F(1), gen: F(1), turn: F(1) });
      const from = Array.from({ length: N }, () => new Map()), num = Float64Array.from({ length: old.N }, (_, a) => H.count(was.n, a * NX)); for (let i = 0; i < bed.length; i++) { const a = old.P.place[i], p = P.place[i]; if (a >= 0 && p >= 0) from[p].set(a, (from[p].get(a) || 0) + 1); }
      for (let p = 0; p < N; p++) { let who = 0, any = 0; for (const [a, c] of from[p]) { who += num[a] * c * old.P.points[a] / dry[a]; any += c; } if (!any) { h.kinds[p] = null; continue; } let kg = 0; for (const [a, c] of from[p]) { const share = c * old.P.points[a] / dry[a] / P.points[p], g = who > 0 ? num[a] * c * old.P.points[a] / dry[a] / who : c / any; if (num[a] > 0) { for (let b = 0; b < NX; b++) h.n[p * NX + b] += was.n[a * NX + b] * share; kg += H.mass(was.kinds[a], was.n, a * NX) * share; } for (let k = 0; k < NG; k++) for (const f of ['z', 'V', 'slope', 'bend']) h[f][p * NG + k] += was[f][a * NG + k] * g; if (was.known[a]) h.known[p] = 1; }
        if (from[p].size > 1) for (const [a, c] of from[p]) { const g = who > 0 ? num[a] * c * old.P.points[a] / dry[a] / who : 0; for (let k = 0; k < NG; k++) h.V[p * NG + k] += g * 0.5 * (was.z[a * NG + k] - h.z[p * NG + k]) ** 2; }
        const only = from[p].size === 1 ? [...from[p].keys()][0] : -1; h.kinds[p] = only >= 0 ? was.kinds[only] : H.kind(h.z.subarray(p * NG, p * NG + NG)); if (only < 0 && kg > 0) this.scale(h, p, kg / H.mass(h.kinds[p], h.n, p * NX)); }
      this.settleIn(h, gap >= 1000); }
    this.days = 0; return this; }
  // New ground has no herd and no genes yet. Next to a herd it takes over that herd's genes, and after a long time an even share of its animals
  settleIn(h, spread) { const { P, H } = this, NG = this.Eco.NG, NX = H.SIZE, L = P.width.length; this.tally(h); const has = Uint8Array.from(h.kinds, k => k ? 1 : 0), live = Uint8Array.from(h.size, v => v > 0 ? 1 : 0); const pass = (done, f) => { for (let more = true; more;) { more = false; const now = done.slice(); for (let l = 0; l < L; l++) { const a = P.links[2 * l], b = P.links[2 * l + 1]; if (now[a] === now[b]) continue; const [s, t] = now[a] ? [a, b] : [b, a]; if (done[t]) continue; f(s, t); done[t] = 1; more = true; } } };
    const copy = (s, t) => { for (const f of ['z', 'V', 'slope', 'bend']) h[f].copyWithin(t * NG, s * NG, s * NG + NG); h.known[t] = h.known[s]; h.kinds[t] = h.kinds[s]; }; pass(has, copy);
    if (spread) pass(live, (s, t) => { copy(s, t); const q = this.squares[s] / (this.squares[s] + this.squares[t]); for (let b = 0; b < NX; b++) { const v = h.n[s * NX + b] * q; h.n[s * NX + b] = v; h.n[t * NX + b] = v; } });
    for (let p = 0; p < this.N; p++) { if (!h.kinds[p]) { const g = Float64Array.from(this.Eco.PLAIN); h.z.set(g, p * NG); h.V.fill(0.00045, p * NG, p * NG + NG); h.kinds[p] = H.kind(g); } h.gen[p] = this.age(h.kinds[p]); } this.tally(h); }

  matter() { const { w, H, squares } = this; let t = 0; for (let p = 0; p < this.N; p++) { let s = 0; for (const f of MATTER) s += w[f][p]; for (const h of this.herds) s += this.Eco.DRY * H.mass(h.kinds[p], h.n, p * H.SIZE); t += s * squares[p]; } const q = this.land.cell * this.land.cell / 25; for (let i = 0; i < this.bed.length; i++) t += this.bed[i] * (q - this.lent[i]); return t; }        // lent: squares of a flooded point that a patch has taken over
  weight(h) { let s = 0; for (let p = 0; p < this.N; p++) s += this.H.mass(h.kinds[p], h.n, p * this.H.SIZE) * this.squares[p]; return s; }
  mean(h, k) { const NG = this.Eco.NG; let s = 0, m = 0; for (let p = 0; p < this.N; p++) { s += h.size[p]; m += h.size[p] * h.z[p * NG + k]; } return s ? m / s : NaN; }
}
Object.assign(LifeMap, { SPREAD, FIELDS, MATTER });
if (typeof module !== 'undefined' && module.exports) module.exports = LifeMap; else root.LifeMap = LifeMap;
})(typeof self !== 'undefined' ? self : this);
