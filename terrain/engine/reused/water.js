/* water.js: the water half of the land and water engine. No page code, no libraries.
   Works in a page (<script src>), in a Web Worker (importScripts) and in Node (require).

     const w = new Water({ nx: 200, ny: 150, cell: 30, z: heights, manning: 0.035, edges: 'open' });
     w.fillTo(120, 40, 60);            // a lake up to 120 m around column 40, row 60
     w.setRain(20);                    // mm per hour, one number or one per cell
     w.addSpring(10, 12, 5);           // 5 m3/s at column 10, row 12
     w.setGate(20, 7, 'west', 0.4);    // the west face of that cell is open for 40% of its width: a narrow cut, a bridge, a gate
     w.advance(600);                   // ten minutes
     w.h, w.z, w.speed(c)              // depth (m), ground (m), speed (m/s), row by row from the north-west corner
     w.budget()                        // where every cubic meter went

   UNITS: meters, seconds. x runs east, y runs south, like mountain.js.

   WHAT IT SOLVES. The 2D shallow water equations with Manning friction:
     h_t + (hu)_x + (hv)_y = rain
     (hu)_t + (hu2 + g h2/2)_x + (huv)_y = -g h z_x - g n2 |u| u / h^(1/3)      and the same for v
   HOW
     Inside each cell, depth, surface and speed are sloped (minmod) with a centered bed term: Delestre et al., FullSWOF
     (arXiv 1204.3210), after Audusse et al. (2004). Bed steps at a face: Chen and Noelle (2017). Fluxes: HLL.
     Friction in each stage: backward Euler solved exactly, the idea of Xia and Liang (2018).
     Time: Heun's two stages, then one correction that makes the backward Euler friction second order. The form of the
     correction is that of Chertock, Cui, Kurganov and Wu (2015); how it is applied to Manning's law here is our own
     algebra, checked by the convergence test. A single stage with sloped cells
     is not offered: it makes waves in deep water grow (the pool test).
     Edges: 'wall'; 'open', where the water goes on past the map as it is at the edge; 'through', the same but water may also
     come in that way; 'sea', held at seaLevel, for coasts and river mouths; 'ocean', still sea outside, so waves leave; 'fall', where it drops off a dry ledge: Ritter's flow, 8/27 h sqrt(g h) from rest.
     Gates: see narrow() below.
   SOURCE: Delestre et al., FullSWOF, arXiv 1204.3210, eqs 7-12 and 15-22; checked: paper; 2026-12-24
   SOURCE: Audusse et al. 2004, 10.1137/S1064827503431090, eqs 2.9, 2.13, 2.16; checked: paper (by the Solver map, not here); its
           bed-step rule is too slow where cell x slope is more than the depth (arXiv 1206.4986), so the next one is used
   SOURCE: Chen & Noelle 2017, 10.1137/15M1053074; checked: abstract; 2026-12-24
   SOURCE: Xia & Liang 2018, 10.1016/j.advwatres.2018.05.004; checked: abstract; 2026-12-24
   SOURCE: Chertock, Cui, Kurganov & Wu 2015, 10.1137/151005798; checked: other source (the authors' slides); 2026-12-24
   NOT PHYSICS, AND KEPT: DRY, CFL, SLOWEST and STILL below, each explained where it stands. There is no speed cap. */
(function (root) {
'use strict';
const G = 9.81, RHO = 1000;     // CHOSEN: m/s2 and kg/m3, the usual round values; fresh water, also for the sea
const DRY = 1e-5;       // m. A cell with less water than this holds it still. CHOSEN: a numerical limit
const CFL = 0.42;       // share of a cell a wave may cross in one step. Below the 0.5 that keeps depths positive. CHOSEN
const SLOWEST = 1;      // m/s. Steps are never longer than if some wave moved this fast, so new rain cannot jump cells. CHOSEN
const STILL = 1e-6;     // m/s. A 10 by 10 tile rests when its water is slower than this, its surface is too level to bring it to this speed, and its neighbors are calm. CHOSEN
const T = 10;
const SIDES = ['west', 'east', 'north', 'south'], KINDS = ['wall', 'open', 'through', 'sea', 'fall', 'ocean'];
const half = (a, b) => a * b <= 0 ? 0 : 0.5 * (Math.abs(a) < Math.abs(b) ? a : b);

/* Flood sediment (off unless asked for). Volumes of solid rock are in m; layers on the bed include their pores.
   Mud: lifted at M (tau/tauE - 1) (Partheniades 1965), settles at ws C all the time.
   Gravel: rolls along the bed at 3.97 (theta - 0.0495)^1.5 (Meyer-Peter and Mueller as refitted by Wong and Parker 2006).
   Settling speed: Ferguson and Church (2004).
   SOURCE: Partheniades 1965, 10.1061/JYCEAJ.0001165; the law; checked: other source; 2026-12-24
   SOURCE: Wong & Parker 2006, 10.1061/(ASCE)0733-9429(2006)132:11(1159); 3.97, 0.0495, power 1.5, no units; for a plane bed of
           even grains; checked: no (reference only); 2026-12-24
   SOURCE: Ferguson & Church 2004, 10.1306/051204740933; C1 = 18, C2 = 1 for natural sand; checked: other source; 2026-12-24
   CHOSEN: tauE 0.5 Pa and M 1e-4 kg/m2/s, inside the 0.1 to 5 Pa and 1e-5 to 5e-4 kg/m2/s that later papers give for mud
   CHOSEN: grains of 0.03 mm (silt) and 30 mm (gravel), quartz at 2650 kg/m3, 40% pores, water viscosity 1e-6 m2/s (20 C) */
const SEDIMENT = { mudSize: 3e-5, tauE: 0.5, M: 1e-4, gravelSize: 0.03, density: 2650, pores: 0.4, mud: 0, gravel: 0 };
function settling(d, density) { const R = density / RHO - 1; return R * G * d * d / (18 * 1e-6 + Math.sqrt(0.75 * 1 * R * G * d * d * d)); }

/* A gate: a face open for the share O of its width. The narrow place itself is smaller than a cell, so its flow is not solved
   but follows the textbook laws of a short contraction without friction:
     free     the opening runs at critical depth: q = O (2/3)^1.5 sqrt(g) E^1.5, E = the energy of the water before it over the sill
     drowned  the far side stands higher than that depth: the energy before the gate = the far depth + speed^2 / 2g in the opening
   Each side answers with one wave of speed w = |u| + sqrt(g h), which carries water and momentum as in the HLL flux of a wall:
   depth = h + (h u - q) / w and push = h u2 + w (h u - q). So waves are partly thrown back, and O = 0 is exactly a wall. (A film
   beyond the gate answers with the depth of the jet, not its own.) In steady flow the wave is zero.
   No gate takes more than the cell would give to dry ground (Ritter), or than h u where the stream outruns its own waves; such a
   stream goes through shallower than critical, with the energy it has. Beyond the gate the jet's momentum goes into the whole cell, and that gives the loss of a sudden widening (Borda and Carnot).
   q is per meter of the whole face. y: depth; D: how much higher the near side stands once both have answered at q = 0.
   SOURCE: critical flow and energy in a contraction: any open-channel text (Henderson 1966; Chow 1959); checked: no (reference only); 2026-12-25
   SOURCE: Borda-Carnot loss (v1 - v2)^2 / 2g; checked: other source (Wikipedia, which cites Chanson 2004, p. 231); 2026-12-25
   CHOSEN: the stream fills the whole opening. Behind sharp corners it narrows: with the opening drawn in fine cells, the same difference in energy
           drove 0.84 to 0.92 of this flow when free and about half when drowned. Give a smaller O there
   CHOSEN: 40 halvings, 8 rounds and 1.5001, numerical */
const CRIT = Math.sqrt(8 / 27 * G); let throat = 0;      // throat: the depth of a free jet in the opening, left by narrow() for push()
function narrow(O, h, u, over, hd, ud, D, tail) {          // near side: depth, speed toward the gate, level over the sill at q = 0; far side: depth, speed toward the gate, level at q = 0
  if (!(O > 0 && h > 0 && over > 0 && D > 0)) return 0; const c = Math.sqrt(G * h), w = Math.abs(u) + c, E = q => { const y = Math.max(h + (h * u - q) / w, Math.cbrt(q * q / G)); return over - q / w + q * q / (2 * G * y * y); };
  let lo = 0, hi = u > c ? h * u : Math.max(0, u + 2 * c) ** 3 / (27 * G); for (let k = 0; k < 40; k++) { const q = 0.5 * (lo + hi), e = E(q); if (e > 0 && O * CRIT * e * Math.sqrt(e) > q) lo = q; else hi = q; }
  if (!(lo > 0)) return 0; const crit = Math.cbrt(lo * lo / (O * O * G)), e = E(lo); throat = crit; if (e > 1.5001 * crit) { let a = 0; for (let k = 0; k < 40; k++) { const t = 0.5 * (a + throat); if (t + lo * lo / (2 * G * O * O * t * t) > e) a = t; else throat = t; } }
  if (!(hd > 0 && tail > 0)) return lo; const wd = Math.abs(ud) + Math.sqrt(G * Math.max(hd, crit)), b = 1 / w + 1 / wd; if (tail + lo / wd <= crit) return lo; let q = 0;
  for (let k = 0; k < 8; k++) { const t = O * (tail + q / wd), y = Math.max(h + (h * u - q) / w, 0.1 * h), K = Math.max(0, (1 / (t * t) - 1 / (y * y)) / (2 * G)); q = 2 * D / (b + Math.sqrt(b * b + 4 * K * D)); }
  return Math.min(q, lo); }
// What the gate does to the momentum of the cell on one side: depth, speed toward the gate, level over the sill. into: the jet comes out on this side
function push(O, q, h, u, tail, into) {
  if (!into || q === 0) return h > 0 ? h * u * u + (Math.abs(u) + Math.sqrt(G * h)) * (h * u - q) : 0;
  const crit = Math.cbrt(q * q / (O * O * G)), H = Math.max(h, crit), w = Math.abs(u) + Math.sqrt(G * H), t = Math.max(0, tail), far = h > 0 ? t + (h * u + q) / w : 0;
  return far <= crit ? q * q / (O * throat) + 0.5 * G * O * (throat * throat - t * t) : q * q / (O * far) + (w - (q - h * u) / H) * (h * u + q); }

class Water {
  constructor(o) {
    const nx = this.nx = o.nx || o.n, ny = this.ny = o.ny || o.n, n = this.n = nx * ny;
    if (!(nx > 1 && ny > 1 && o.cell > 0)) throw new Error('Water needs nx, ny (at least 2) and cell in meters');
    this.cell = o.cell; this.A = o.cell * o.cell;
    if (o.order !== undefined && o.order !== 2) throw new Error('Only order 2 is offered: one stage with sloped cells makes deep waves grow');
    this.cfl = o.cfl || CFL; this.dry = o.dry || DRY; this.slowest = o.slowest || SLOWEST; this.still = o.still === undefined ? STILL : o.still;
    const F = v => { const a = new Float64Array(n); if (v !== undefined && v !== null) { if (typeof v === 'number') a.fill(v); else { if (v.length !== n) throw new Error('A map has ' + v.length + ' cells, the grid has ' + n); a.set(v); } } return a; };
    this.z = F(o.z); this.h = F(o.h); this.hu = F(); this.hv = F();
    if (o.u) this.hu = F(o.u).map((u, c) => u * this.h[c]); if (o.v) this.hv = F(o.v).map((v, c) => v * this.h[c]);      // a number or a map, like the rest
    this.manning = F(o.manning === undefined ? 0.035 : o.manning);       // s/m^(1/3). CHOSEN: 0.035, a clean natural channel. SOURCE: Arcement & Schneider 1984, USGS WSP 2339, gravel 0.028 to 0.035, more with plants; checked: other source (Solver map); 2026-12-24
    this.rain = F(); this.springs = []; this.source = F();                // m/s
    this.fixed = new Uint8Array(n); this.seaLevel = o.seaLevel === undefined ? 0 : o.seaLevel;
    const e = o.edges || 'open'; this.edges = SIDES.map(s => { const k = KINDS.indexOf(typeof e === 'string' ? e : e[s] || 'open'); if (k < 0) throw new Error('Edges are ' + KINDS.join(', ')); return k; });
    for (const k of ['u', 'v', 'hx', 'hy', 'sx', 'sy', 'ux', 'uy', 'vx', 'vy', 'out', 'dh', 'dU', 'dV', 'h0', 'U0', 'V0', 'h1', 'U1', 'V1']) this[k] = new Float64Array(n);
    this.openX = new Float64Array(n).fill(1); this.openY = new Float64Array(n).fill(1);   // open share of each cell's west and north face. Use setGate, or call wake() after changing them
    this.face = new Int32Array(2 * n); this.flux = new Float64Array(6 * n);
    this.tx = Math.ceil(nx / T); this.ty = Math.ceil(ny / T); this.hot = new Uint8Array(this.tx * this.ty).fill(1); this.act = new Uint8Array(this.tx * this.ty); this.wetSource = new Uint8Array(this.tx * this.ty); this.list = [];
    this.time = 0; this.steps = 0; this.dt = 0; this.dirty = true;
    if (o.sediment) this.useSediment(o.sediment);
    if (o.rain !== undefined) this.setRain(o.rain);
    this.books = { start: this.volume(), rained: 0, added: 0, left: 0, sea: 0, clip: 0, sedStart: this.sedimentVolume(), sedLeft: 0, sedAdded: 0 };
  }

  /* ---------- setting things up. All of it may be called while water flows ---------- */
  setRain(r) { if (typeof r === 'number') this.rain.fill(r / 3.6e6); else for (let c = 0; c < this.n; c++) this.rain[c] = r[c] / 3.6e6; this.mix(); return this; }   // mm/h
  addSpring(i, j, q, cells) { const s = { cells: cells || [j * this.nx + i], q }; this.springs.push(s); this.mix(); return s; }   // m3/s. Change s.q and call mix() at any time
  mix() { const { source, rain, fixed, wetSource, nx, tx } = this; source.set(rain); for (const s of this.springs) for (const c of s.cells) source[c] += s.q / s.cells.length / this.A;
    wetSource.fill(0); let sum = 0; for (let c = 0; c < this.n; c++) { if (fixed[c]) source[c] = 0; if (!(source[c] >= 0)) throw new Error('Rain and springs cannot be negative'); if (source[c] > 0) { sum += source[c]; wetSource[((c / nx | 0) / T | 0) * tx + ((c % nx) / T | 0)] = 1; } }
    this.sourceSum = sum; this.dirty = true; this.touched = (this.touched || 0) + 1; }
  // The sea: cells that keep their level for ever. By default all ground below `level` that connects to the map's edge
  setSea(level, mask) { const { nx, ny, n, z, h, fixed } = this, q = []; this.seaLevel = level;
    const take = c => { if (!fixed[c] && (mask ? mask[c] : z[c] < level)) { fixed[c] = 1; q.push(c); } }; const before = this.volume(); fixed.fill(0);
    if (mask) for (let c = 0; c < n; c++) take(c); else { for (let i = 0; i < nx; i++) { take(i); take(n - 1 - i); } for (let j = 0; j < ny; j++) { take(j * nx); take(j * nx + nx - 1); }
      for (let k = 0; k < q.length; k++) { const c = q[k], i = c % nx; if (i) take(c - 1); if (i < nx - 1) take(c + 1); if (c >= nx) take(c - nx); if (c < n - nx) take(c + nx); } }
    for (const c of q) { h[c] = Math.max(0, level - z[c]); this.hu[c] = this.hv[c] = 0; } this.books.added += this.volume() - before; this.mix(); this.wake(); return q.length; }
  // Fill the hollow around a cell up to a level. Returns the cubic meters added
  fillTo(level, i, j) { const { nx, ny, n, z, h } = this, q = [], seen = new Uint8Array(n); let v = 0; const go = c => { if (!seen[c] && z[c] < level) { seen[c] = 1; q.push(c); } }; go(j * nx + i);
    for (let k = 0; k < q.length; k++) { const c = q[k], x = c % nx; if (x) go(c - 1); if (x < nx - 1) go(c + 1); if (c >= nx) go(c - nx); if (c < n - nx) go(c + nx); }
    for (const c of q) { const d = Math.max(0, level - z[c] - h[c]); v += this.add(c, d); } return v; }
  // Put d meters of still water on a cell, or take it with d < 0 (never more than is there). Returns the cubic meters moved
  add(c, d) { if (this.fixed[c]) return 0; const { h } = this, was = h[c]; let now = was + d; if (now <= 0) now = this.hu[c] = this.hv[c] = 0; else if (d < 0) { this.hu[c] *= now / was; this.hv[c] *= now / was; } h[c] = now; this.books.added += (now - was) * this.A; this.wake(c); return (now - was) * this.A; }
  // A narrow place between cell (i, j) and its neighbor to the 'west', 'east', 'north' or 'south': open for a share of the width, 0 (shut) to 1 (no gate). May change while water flows
  setGate(i, j, side, open) { const s = SIDES.indexOf(side); if (s === 1) i++; if (s === 3) j++; const y = s > 1; if (s < 0 || !(y ? i >= 0 && i < this.nx && j > 0 && j < this.ny : j >= 0 && j < this.ny && i > 0 && i < this.nx)) throw new Error('A gate stands between two cells: ' + SIDES.join(', '));
    if (!(open >= 0 && open <= 1)) throw new Error('A gate is open from 0 to 1'); const c = j * this.nx + i; (y ? this.openY : this.openX)[c] = open; this.wake(c); return this; }
  // The ground moves by d meters (a map, or one number at cell c). Water on it rides up or down with it, as in tsunami models.
  // Cells held at sea level (setSea) keep that level, and turn into ordinary dry land once their ground reaches it
  moveGround(d, c) { const { z, h, fixed } = this; let land = false; const move = (k, v) => { z[k] += v; if (this.rock) this.rock[k] += v; if (fixed[k] && !(h[k] = Math.max(0, this.seaLevel - z[k]))) { fixed[k] = 0; land = true; } };
    if (c !== undefined) { move(c, d); this.wake(c); } else { for (let k = 0; k < this.n; k++) move(k, d[k]); this.wake(); } if (land) this.mix(); return this; }
  setGround(z) { return this.moveGround(Float64Array.from(z, (v, c) => v - this.z[c])); }
  wake(c) { this.dirty = true; this.touched = (this.touched || 0) + 1; if (c === undefined) this.hot.fill(1); else this.hot[((c / this.nx | 0) / T | 0) * this.tx + ((c % this.nx) / T | 0)] = 1; }
  // Loose mud and gravel on the ground: { mud, gravel } in meters (a number or a map), and any of the SEDIMENT settings. It is laid inside the given heights, not on top
  useSediment(o) { const s = this.sed = Object.assign({}, SEDIMENT, o), n = this.n, F = v => { const a = new Float64Array(n); if (typeof v === 'number') a.fill(v); else a.set(v); return a; };
    this.mud = F(s.mud); this.gravel = F(s.gravel); delete s.mud; delete s.gravel; this.rock = this.z.map((v, c) => v - this.mud[c] - this.gravel[c]); this.hc = new Float64Array(n);
    for (const k of ['dC', 'c0', 'c1', 'qx', 'qy']) this[k] = new Float64Array(n); s.ws = settling(s.mudSize, s.density);
    if (this.books) { this.books.sedStart = this.sedimentVolume(); this.books.sedLeft = this.books.sedAdded = 0; } this.wake(); return this; }

  /* ---------- reading ---------- */
  volume() { let s = 0; const { h, fixed } = this; for (let c = 0; c < h.length; c++) if (!fixed[c]) s += h[c]; return s * this.A; }
  sedimentVolume() { if (!this.sed) return 0; let s = 0, m = 0; const { mud, gravel, hc } = this; for (let c = 0; c < this.n; c++) { s += mud[c] + gravel[c]; m += hc[c]; } return (s * (1 - this.sed.pores) + m) * this.A; }   // m3 of solid rock
  budget() { const b = this.books, now = this.volume(), all = b.start + b.rained + Math.max(0, b.added) + Math.max(0, -b.sea), sed = this.sedimentVolume(); return { start: b.start, rained: b.rained, added: b.added, left: b.left, sea: b.sea, now, gap: (now + b.left + b.sea - b.start - b.rained - b.added) / Math.max(1e-9, all),
      sedStart: b.sedStart, sedNow: sed, sedLeft: b.sedLeft, sedGap: this.sed ? (sed + b.sedLeft - b.sedStart) / Math.max(1e-9, b.sedStart) : 0 }; }
  speed(c) { const h = this.h[c]; return h > this.dry ? Math.hypot(this.hu[c], this.hv[c]) / h : 0; }
  // Anything at x meters east and y meters south of the north-west cell, smooth between cells: heightAt(x, y) or heightAt(x, y, w.h)
  heightAt(x, y, what) { const a = what || this.z, { nx, ny, cell } = this, u = Math.max(0, Math.min(nx - 1.000001, x / cell)), v = Math.max(0, Math.min(ny - 1.000001, y / cell)), i = u | 0, j = v | 0, s = u - i, t = v - j, p = j * nx + i;
    return (a[p] * (1 - s) + a[p + 1] * s) * (1 - t) + (a[p + nx] * (1 - s) + a[p + nx + 1] * s) * t; }
  save() { const o = { time: this.time, books: Object.assign({}, this.books), springs: this.springs.map(s => ({ cells: s.cells.slice(), q: s.q })) }; for (const k of ['z', 'h', 'hu', 'hv', 'rain', 'manning', 'fixed', 'openX', 'openY'].concat(this.sed ? ['rock', 'mud', 'gravel', 'hc'] : [])) o[k] = this[k].slice(); return o; }
  restore(o) { this.time = o.time; Object.assign(this.books, o.books); for (const k in o) if (o[k] && o[k].BYTES_PER_ELEMENT && this[k]) this[k].set(o[k]); this.springs = o.springs.map(s => ({ cells: s.cells.slice(), q: s.q })); this.mix(); this.wake(); return this; }

  /* ---------- time ---------- */
  advance(seconds, maxSteps) { let left = seconds, k = 0; while (left > 1e-9 * seconds && k < (maxSteps || Infinity)) { left -= this.step(left); k++; } return seconds - left; }   // returns the seconds done
  get moving() { return this.list.length > 0 || this.hot.some(x => x); }
  spread() { const { tx, ty, hot, act, wetSource } = this; act.fill(0); this.list.length = 0;
    for (let b = 0; b < ty; b++) for (let a = 0; a < tx; a++) if (hot[b * tx + a] || wetSource[b * tx + a])
      for (let q = Math.max(0, b - 1); q <= Math.min(ty - 1, b + 1); q++) for (let p = Math.max(0, a - 1); p <= Math.min(tx - 1, a + 1); p++) act[q * tx + p] = 1;
    for (let k = 0; k < act.length; k++) if (act[k]) this.list.push(k); }

  /* The fastest wave to expect during the next step. Water that is only starting to move will be faster by its end: no
     more than gravity can add in that time, and no more than Manning's speed for the slope of its surface (or what it has). */
  fastest(h) { const { nx, ny, tx, list: L, u, v, z, fixed, dry, manning, cell, source } = this; let top = this.slowest; const reach = this.cfl * cell;
    // Held sea about to enter cell k over the ground between them: a wave on depth D, faster by the drop it still has. On dry ground that is Ritter's front, 2 sqrt(g D)
    const enter = (w, zc, k) => { const D = w - Math.max(zc, z[k]), drop = w - z[k] - h[k]; if (D > dry && drop > 0) { const x = Math.sqrt(G * D) + Math.sqrt(G * Math.min(D, drop)); if (x > top) top = x; } };
    // Water arriving at r m/s stands r dt deeper after the step, and on dry ground its front runs at 2 sqrt(g depth). So the wave x to allow for obeys
    // x^2 = wave^2 + 4 g r reach / x. The first guess is too high, the next too low, the third too high again but close
    const arrive = (wave, r) => { const K = 4 * G * r * reach, w2 = wave * wave; return Math.sqrt(w2 + K / Math.sqrt(w2 + K / (wave + Math.cbrt(K)))); };
    for (let k = 0; k < L.length; k++) { const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T);
      for (let j = b * T; j < j1; j++) for (let i = a * T; i < i1; i++) { const c = j * nx + i, H = h[c];
        if (fixed[c]) { if (H > dry) { const w = z[c] + H; if (i > 0 && !fixed[c - 1]) enter(w, z[c], c - 1); if (i < nx - 1 && !fixed[c + 1]) enter(w, z[c], c + 1); if (j > 0 && !fixed[c - nx]) enter(w, z[c], c - nx); if (j < ny - 1 && !fixed[c + nx]) enter(w, z[c], c + nx); } continue; }
        if (H <= dry) { if (source[c] > 0) { const x = arrive(0, source[c]); if (x > top) top = x; } continue; } const w = z[c] + H, U = u[c], V = v[c]; let dx = 0, dy = 0;
        if (i > 0) dx = w - z[c - 1] - h[c - 1]; if (i < nx - 1) dx = Math.max(dx, w - z[c + 1] - h[c + 1]); if (j > 0) dy = w - z[c - nx] - h[c - nx]; if (j < ny - 1) dy = Math.max(dy, w - z[c + nx] - h[c + nx]);
        dx = Math.max(0, dx); dy = Math.max(0, dy); const S = Math.sqrt(dx * dx + dy * dy) / cell, q = Math.sqrt(U * U + V * V), wave = Math.sqrt(G * H), most = q + G * S * reach / Math.max(this.slowest, q + wave), x = (S < 1e-12 ? q : Math.min(most, manning[c] > 0 ? Math.max(q, Math.cbrt(H * H) * Math.sqrt(S) / manning[c]) : most)) + (source[c] > 0 ? arrive(wave, source[c]) : wave); if (x > top) top = x; } }
    return top; }
  // Speeds in every wet cell of the active tiles
  speeds(h, hu, hv) { const { nx, ny, tx, list: L, u, v, fixed, dry } = this;
    for (let k = 0; k < L.length; k++) { const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T);
      for (let j = b * T; j < j1; j++) for (let c = j * nx + a * T, e = j * nx + i1; c < e; c++) { const H = h[c]; if (H <= dry || fixed[c]) { u[c] = v[c] = 0; continue; }
        u[c] = hu[c] / H; v[c] = hv[c] / H; } } }

  // Everything that crosses the faces, for the state (h, this.u, this.v): fills dh, dU, dV (and dC), to be multiplied by dt / cell
  rates(h, hc, dt, weight) {
    const { nx, ny, cell, z, u, v, dh, dU, dV, fixed, act, tx, hx, hy, sx, sy, ux, uy, vx, vy, out, face, flux, dry, openX, openY, list: L } = this, R = dt / cell, dC = this.dC, soft = this.edges.map(k => k > 0);
    for (let k = 0; k < L.length; k++) { const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T);
      for (let j = b * T; j < j1; j++) for (let i = a * T; i < i1; i++) {
        const c = j * nx + i, H = h[c]; dh[c] = dU[c] = dV[c] = out[c] = hx[c] = hy[c] = sx[c] = sy[c] = ux[c] = uy[c] = vx[c] = vy[c] = 0; if (hc) dC[c] = 0;
        if (H <= dry || fixed[c]) continue; const w = z[c] + H, U = u[c], V = v[c];
        // half the minmod-limited change across the cell. Past an open edge the ground goes on at the same slope with the same water on it; past a sea edge the surface is the sea's; past a wall nothing changes
        // CHOSEN, a numerical rule and not physics: beside a gate, nothing slopes along that axis (first order, as at a wall). A slope drawn across a gate
        // is taken from water that can hardly get through, and then rounding noise in still water grew to 0.5 m/s in 20 hours
        if (i > 0 && i < nx - 1) { if (openX[c] >= 1 && openX[c + 1] >= 1) { const l = c - 1, r = c + 1, hl = h[l] > dry ? h[l] : 0, hr = h[r] > dry ? h[r] : 0; hx[c] = half(H - hl, hr - H); const q = sx[c] = half(w - z[l] - hl, z[r] + hr - w);
          if (hl && hr) { ux[c] = half(U - u[l], u[r] - U); vx[c] = half(V - v[l], v[r] - V); } dU[c] = -2 * G * H * q; } }
        else if (soft[i ? 1 : 0]) { const p = i ? c - 1 : c + 1, s = i ? 1 : -1, q = sx[c] = h[p] > dry ? s * half(w - z[p] - h[p], (this.edges[i ? 1 : 0] === 3 || this.edges[i ? 1 : 0] === 5) ? this.seaLevel - w : z[c] - z[p]) : 0; dU[c] = -2 * G * H * q; }
        if (j > 0 && j < ny - 1) { if (openY[c] >= 1 && openY[c + nx] >= 1) { const l = c - nx, r = c + nx, hl = h[l] > dry ? h[l] : 0, hr = h[r] > dry ? h[r] : 0; hy[c] = half(H - hl, hr - H); const q = sy[c] = half(w - z[l] - hl, z[r] + hr - w);
          if (hl && hr) { uy[c] = half(U - u[l], u[r] - U); vy[c] = half(V - v[l], v[r] - V); } dV[c] = -2 * G * H * q; } }
        else if (soft[j ? 3 : 2]) { const p = j ? c - nx : c + nx, s = j ? 1 : -1, q = sy[c] = h[p] > dry ? s * half(w - z[p] - h[p], (this.edges[j ? 3 : 2] === 3 || this.edges[j ? 3 : 2] === 5) ? this.seaLevel - w : z[c] - z[p]) : 0; dV[c] = -2 * G * H * q; }
      } }
    let m = 0, cut = false; const rim = [];
    for (let k = 0; k < L.length; k++) { const a = L[k] % tx, b = L[k] / tx | 0, i0 = a * T, j0 = b * T, i1 = Math.min(nx, i0 + T), j1 = Math.min(ny, j0 + T), westOn = a > 0 && act[L[k] - 1], northOn = b > 0 && act[L[k] - tx];
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const c = j * nx + i;
        for (let d = 0; d < 2; d++) {
          let p; if (d === 0) { if (i === i0 && !westOn) continue; p = c - 1; } else { if (j === j0 && !northOn) continue; p = c - nx; }
          if (fixed[p] && fixed[c]) continue; const Hp = h[p], Hc = h[c], wp = Hp > dry, wc = Hc > dry; if (!wp && !wc) continue;
          const A = d ? hy : hx, B = d ? sy : sx, N = d ? vy : ux;
          const hp = wp ? Hp + A[p] : 0, hq = wc ? Hc - A[c] : 0, sp = wp ? z[p] + Hp + B[p] : z[p], sc = wc ? z[c] + Hc - B[c] : z[c], zp = sp - hp, zc = sc - hq;   // depth, surface and bed on the two sides of the face
          const zf = Math.min(Math.max(zp, zc), Math.min(sp, sc)), hl = Math.max(0, Math.min(sp - zf, hp)), hr = Math.max(0, Math.min(sc - zf, hq)); if (hl <= 0 && hr <= 0) continue;
          const ul = wp ? (d ? v[p] : u[p]) + N[p] * (Hp - A[p]) / Hp : 0, ur = wc ? (d ? v[c] : u[c]) - N[c] * (Hc + A[c]) / Hc : 0, cl = Math.sqrt(G * hl), cr = Math.sqrt(G * hr);
          let sl, sr; if (hl <= 0) { sl = ur - 2 * cr; sr = ur + cr; } else if (hr <= 0) { sl = ul - cl; sr = ul + 2 * cl; } else { sl = Math.min(ul - cl, ur - cr); sr = Math.max(ul + cl, ur + cr); }
          const Pl = 0.5 * G * hl * hl, Pr = 0.5 * G * hr * hr, ql = hl * ul, qr = hr * ur; let F, M;
          if (sl >= 0) { F = ql; M = ql * ul + Pl; } else if (sr <= 0) { F = qr; M = qr * ur + Pr; }
          else { const w = 1 / (sr - sl); F = (sr * ql - sl * qr + sl * sr * (hr - hl)) * w; M = (sr * (ql * ul + Pl) - sl * (qr * ur + Pr) + sl * sr * (qr - ql)) * w; }
          const O = d ? openY[c] : openX[c], k3 = 3 * m; face[m++] = 2 * c + d;
          if (O < 1) { const sill = Math.max(zp, zc), bp = hp > 0 ? hp * ul / (Math.abs(ul) + Math.sqrt(G * hp)) : 0, bc = hq > 0 ? -hq * ur / (Math.abs(ur) + Math.sqrt(G * hq)) : 0, tp = sp - sill, tc = sc - sill, D = tp - tc + bp - bc;
            const q = D > 0 ? narrow(O, hp, ul, tp + bp, hq, -ur, D, tc + bc) : narrow(O, hq, -ur, tc + bc, hp, ul, -D, tp + bp); F = D > 0 ? q : -q; flux[k3 + 1] = push(O, q, hp, ul, tp, D <= 0); flux[k3 + 2] = push(O, q, hq, -ur, tc, D > 0); }
          else { flux[k3 + 1] = M - 0.5 * G * ((hl + hp) * (zp - zf) + hp * hp); flux[k3 + 2] = M - 0.5 * G * ((hr + hq) * (zc - zf) + hq * hq); } flux[k3] = F;
          if (F > 0) { if ((out[p] += F) * R > h[p] && !fixed[p]) cut = true; } else if ((out[c] -= F) * R > h[c] && !fixed[c]) cut = true; }
        if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) for (let s = 0; s < 4; s++) if (s === 0 ? i === 0 : s === 1 ? i === nx - 1 : s === 2 ? j === 0 : j === ny - 1) this.rim(s, c, h, rim); } }
    for (let k = 0; k < rim.length; k += 5) if (rim[k + 1] > 0 && (out[rim[k]] += rim[k + 1]) * R > h[rim[k]]) cut = true;
    // a cell cannot give more water than it holds: scale what leaves it, and the momentum that water carried
    const share = g => fixed[g] || out[g] * R <= h[g] ? 1 : h[g] / (out[g] * R), wr = weight * dt * cell; let gone = 0, sea = 0, sed = 0;
    for (let k = 0; k < rim.length; k += 5) { const c = rim[k], side = rim[k + 2], y = side > 1, t = rim[k + 1] > 0 ? share(c) : 1, q = rim[k + 1] * t, M = rim[k + 3] - (1 - t) * rim[k + 1] * (y ? v[c] : u[c]), tr = q * rim[k + 4]; dh[c] -= q; if (y) { dV[c] -= M; dU[c] -= tr; } else { dU[c] -= M; dV[c] -= tr; }
      if (this.edges[side] === 3 || this.edges[side] === 5) sea += q; else gone += q; if (hc && q > 0 && h[c] > dry) { const x = q * hc[c] / h[c]; dC[c] -= x; sed += x; } }
    for (let k = 0; k < m; k++) { const d = face[k] & 1, c = face[k] >> 1, p = d ? c - nx : c - 1; let F = flux[3 * k], mp = flux[3 * k + 1], mc = flux[3 * k + 2]; const g = F > 0 ? p : c, e = F > 0 ? 1 : -1, wet = h[g] > dry;
      if (cut) { const t = share(g); if (t < 1) { const q = (1 - t) * F * (d ? v[g] : u[g]); mp -= q; mc -= q; F *= t; } }
      const tr = wet ? F * (d ? u[g] + e * uy[g] : v[g] + e * vx[g]) : 0;
      if (fixed[p]) sea -= F; else { dh[p] -= F; if (d) { dV[p] -= mp; dU[p] -= tr; } else { dU[p] -= mp; dV[p] -= tr; } }
      if (fixed[c]) sea += F; else { dh[c] += F; if (d) { dV[c] += mc; dU[c] += tr; } else { dU[c] += mc; dV[c] += tr; } }
      if (hc && wet && !fixed[g]) { const x = F * hc[g] / h[g]; dC[p] -= x; dC[c] += x; if (fixed[p]) { sed -= x; dC[p] = 0; } if (fixed[c]) { sed += x; dC[c] = 0; } } }
    this.books.left += gone * wr; this.books.sea += sea * wr; this.books.sedLeft += sed * wr; }

  /* One face of the map's edge: side 0 west, 1 east, 2 north, 3 south. The two kinds of sea, neither with anything fitted:
     'sea'    water running out: the level is held, and the speed there is what the wave reaching the edge carries, u + 2 sqrt(g h) (exact for these
              equations where the water is slower than its waves). Water running in starts from rest outside. A crest still comes back upside down
     'ocean'  the sea outside is at rest at its level, always. Waves leave; a river must pile up before it pushes into it */
  rim(side, c, h, rim) { const { z, u, v, fixed, dry } = this, kind = this.edges[side], y = side > 1, s = side & 1 ? 1 : -1, H = h[c]; if (fixed[c]) return; const wet = H > dry; if (!wet && kind !== 3 && kind !== 5) return;
    const sl = wet ? s * (y ? this.sy[c] : this.sx[c]) : 0, hi = H * wet, zi = z[c] + sl, ui = wet ? s * (y ? v[c] : u[c]) : 0;        // state inside, speed counted outward
    let ho = hi, uo = ui; if (kind === 0 || (kind === 1 && ui < 0)) uo = -ui; else if (kind === 3 || kind === 5) { ho = Math.max(0, this.seaLevel - zi); if (ui < 0 || kind === 5) uo = 0; } else if (kind === 4) ho = 0;
    if (hi <= 0 && ho <= 0) return; const ci = Math.sqrt(G * hi), co = Math.sqrt(G * ho); let a, b; if (hi <= 0) { a = uo - 2 * co; b = uo + co; } else if (ho <= 0) { a = ui - ci; b = ui + 2 * ci; } else { a = Math.min(ui - ci, uo - co); b = Math.max(ui + ci, uo + co); }
    const Pi = 0.5 * G * hi * hi, Po = 0.5 * G * ho * ho, qi = hi * ui, qo = ho * uo; let F, M; if (a >= 0) { F = qi; M = qi * ui + Pi; } else if (b <= 0) { F = qo; M = qo * uo + Po; } else { const w = 1 / (b - a); F = (b * qi - a * qo + a * b * (ho - hi)) * w; M = (b * (qi * ui + Pi) - a * (qo * uo + Po) + a * b * (qo - qi)) * w; }
    if (kind === 3 && ui >= 0 && hi > 0 && ho > 0) { const us = ui + 2 * (ci - co); if (Math.abs(us) < co && ui < ci) { F = ho * us; M = F * us + Po; } }
    if (kind === 0 || (kind === 1 && ui < 0)) F = 0; rim.push(c, F, side, s * (M - Pi), F > 0 || kind === 2 ? (y ? u[c] : v[c]) : 0); }

  // New state = old + dt * rates, then friction. The new speed s solves s + k s^2 = s*, k = dt g n^2 / H^(4/3)
  stage(h, hu, hv, hc, H1, U1, V1, C1, dt) { const { nx, ny, tx, cell, dh, dU, dV, dC, fixed, source, manning, dry, list: L } = this, R = dt / cell;
    for (let k = 0; k < L.length; k++) { const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T);
      for (let j = b * T; j < j1; j++) for (let c = j * nx + a * T, e = j * nx + i1; c < e; c++) { if (fixed[c]) { H1[c] = h[c]; U1[c] = V1[c] = 0; if (hc) C1[c] = 0; continue; }
        let H = h[c] + R * dh[c] + dt * source[c]; if (H < 0) { this.books.clip += H * this.A; H = 0; } H1[c] = H; if (hc) C1[c] = Math.max(0, hc[c] + R * dC[c]); if (H <= dry) { U1[c] = V1[c] = 0; continue; }
        const U = hu[c] + R * dU[c], V = hv[c] + R * dV[c], s = Math.sqrt(U * U + V * V) / H, f = 2 / (1 + Math.sqrt(1 + 4 * dt * G * manning[c] * manning[c] * s / (H * Math.cbrt(H)))); U1[c] = U * f; V1[c] = V * f; } } }

  step(dtMax) {
    const { nx, ny, tx, cell, z, h, hu, hv, fixed, source, manning, dry, hot, h0, U0, V0, h1, U1, V1, dh, dU, dV } = this, sed = !!this.sed, hc = sed ? this.hc : null, c0 = this.c0, c1 = sed ? this.c1 : null;
    if (this.steps % 4 === 0 || this.dirty) { this.dirty = false; this.spread(); }
    const L = this.list; if (!L.length) { this.time += dtMax; return dtMax; }
    this.speeds(h, hu, hv); const dt = Math.min(dtMax, this.cfl * cell / this.fastest(h)), look = this.steps % 4 === 3, R = dt / cell;
    const each = f => { for (let k = 0; k < L.length; k++) { const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T); for (let j = b * T; j < j1; j++) f(j * nx + a * T, j * nx + i1); } };
    this.rates(h, hc, dt, 0.5);
    {
      each((a, b) => { for (let c = a; c < b; c++) { h0[c] = h[c]; U0[c] = hu[c]; V0[c] = hv[c]; if (hc) c0[c] = hc[c]; } });
      this.stage(h, hu, hv, hc, h1, U1, V1, c1, dt); this.speeds(h1, U1, V1); this.rates(h1, c1, dt, 0.5); this.stage(h1, U1, V1, c1, h, hu, hv, hc, dt);
      each((a, b) => { for (let c = a; c < b; c++) { if (fixed[c]) continue; const H = h[c] = 0.5 * (h0[c] + h[c]); if (hc) hc[c] = 0.5 * (c0[c] + hc[c]); let U = 0.5 * (U0[c] + hu[c]), V = 0.5 * (V0[c] + hv[c]); if (H <= dry) { hu[c] = hv[c] = 0; continue; }
        const H1 = h1[c], P = U1[c], Q = V1[c], q = Math.sqrt(P * P + Q * Q), n2 = manning[c] * manning[c];
        /* Friction order fix. With g(q, h) = -K q, K = g n^2 |q| / h^(7/3), two backward Euler steps leave an error of
           dt^2 (dg/dt along the solution). Along the flow dg/dq = -2K, across it -K, and dg/dh = 7K q / (3h).
           It is an expansion for small changes, so it only holds while the depth hardly changes within the step. Where a flood reaches a mere
           film, the depth can grow a thousandfold, and the fix would throw the water at thousands of m/s. There the plain steps stay.
           CHOSEN, a numerical limit and not physics: no fix once the depth passes twice H1 (in 9,000 random floods 2 was always safe, 3 was not). */
        if (H1 > dry && H < 2 * H1 && q > 0 && n2 > 0) { const K = G * n2 * q / (H1 * H1 * Math.cbrt(H1)), k2 = K * dt, r = H / H1, ex = P / q, ey = Q / q, w = 7 / 6 * (dh[c] * R + dt * source[c]) / H1, X = R * dU[c] - P * w, Y = R * dV[c] - Q * w;
          const al = (U * ex + V * ey + 2 * k2 * r * (X * ex + Y * ey)) / (1 + 2 * k2 * k2), ac = (-U * ey + V * ex + k2 * r * (-X * ey + Y * ex)) / (1 + k2 * k2); U = al * ex - ac * ey; V = al * ey + ac * ex; }
        hu[c] = U; hv[c] = V; } }); }
    let s = 0; each((a, b) => { for (let c = a; c < b; c++) s += source[c]; }); this.books.rained += s * dt * this.A;
    if (sed) this.moveSediment(dt);
    if (look) { hot.fill(0); const lim = this.still * this.still; for (let k = 0; k < L.length; k++) { const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T); let busy = 0;
      for (let j = b * T; j < j1 && !busy; j++) for (let c = j * nx + a * T, e = j * nx + i1; c < e; c++) { const H = h[c]; if (hu[c] * hu[c] + hv[c] * hv[c] > lim * H * H || (sed && hc[c] > 1e-12)) { busy = 1; break; }
        // a wave at its turning point stands still too: a step d in the surface can bring water to the speed d sqrt(g / h)
        if (H > dry) { const w = z[c] + H, e = (c + 1) % nx && h[c + 1] > dry && this.openX[c + 1] > 0 ? w - z[c + 1] - h[c + 1] : 0, s = c + nx < this.n && h[c + nx] > dry && this.openY[c + nx] > 0 ? w - z[c + nx] - h[c + nx] : 0; if (G * (e * e + s * s) > lim * H) { busy = 1; break; } } } if (busy) hot[L[k]] = 1; } }
    this.time += dt; this.steps++; this.dt = dt; return dt; }

  /* Erosion and settling after each step (split from the flow, first order in time). The bed moves by the solid volume
     over (1 - pores). The water is taken as clear: its density and volume do not feel the load. */
  moveSediment(dt) {
    const { nx, ny, tx, cell, h, hu, hv, hc, z, rock, mud, gravel, manning, fixed, dry, qx, qy, list: L, sed: S, act } = this, solid = 1 - S.pores, sub = (S.density - RHO) * G * S.gravelSize, big = Math.sqrt((S.density / RHO - 1) * G * S.gravelSize ** 3), R = dt / cell;
    const each = f => { for (let k = 0; k < L.length; k++) { const a = L[k] % tx, b = L[k] / tx | 0, i1 = Math.min(nx, a * T + T), j1 = Math.min(ny, b * T + T); for (let j = b * T; j < j1; j++) for (let i = a * T; i < i1; i++) f(j * nx + i, i, j); } };
    each(c => { qx[c] = qy[c] = 0; if (fixed[c]) return; const H = h[c]; if (H <= dry) { if (hc[c] > 0) { mud[c] += hc[c] / solid; hc[c] = 0; } return; }
      const q = Math.sqrt(hu[c] * hu[c] + hv[c] * hv[c]), tau = RHO * G * manning[c] * manning[c] * q * q / (H * H * Math.cbrt(H));
      const lift = tau > S.tauE ? S.M / S.density * (tau / S.tauE - 1) : 0, full = lift * H / S.ws, now = full + (hc[c] - full) * Math.exp(-S.ws * dt / H), up = Math.min(now - hc[c], mud[c] * solid); hc[c] += up; mud[c] -= up / solid;   // exact for steady tau
      const over = tau / sub - 0.0495; if (over > 0 && gravel[c] > 0) { const b = 3.97 * over * Math.sqrt(over) * big, t = Math.abs(hu[c]) + Math.abs(hv[c]), room = gravel[c] * solid / (R * b * t / q), f = b / q * Math.min(1, room); qx[c] = f * hu[c]; qy[c] = f * hv[c]; } });
    let gone = 0; const near = (c, i, j, d) => { const k = ((j / T) | 0) * tx + ((i / T) | 0); return act[k]; };
    each((c, i, j) => { if (qx[c] === 0 && qy[c] === 0) return; let away = 0; const send = (q, d, ok, edge, a, b) => { if (ok) q *= edge === 0 ? this.openX[c] : edge === 1 ? this.openX[d] : edge === 2 ? this.openY[c] : this.openY[d]; if (!(q > 0)) return; if (ok) { if (!near(d, a, b)) return; away += q; if (fixed[d]) gone += q; else gravel[d] += R * q / solid; } else if (this.edges[edge]) { away += q; gone += q; } };
      send(-qx[c], c - 1, i > 0, 0, i - 1, j); send(qx[c], c + 1, i < nx - 1, 1, i + 1, j); send(-qy[c], c - nx, j > 0, 2, i, j - 1); send(qy[c], c + nx, j < ny - 1, 3, i, j + 1); gravel[c] -= R * away / solid; });
    each(c => { if (gravel[c] < 0) gravel[c] = 0; z[c] = rock[c] + mud[c] + gravel[c]; }); this.books.sedLeft += gone * dt * cell; }
}
Object.assign(Water, { G, RHO, DRY, CFL, SLOWEST, STILL, SEDIMENT, SIDES, KINDS, settling });
if (typeof module !== 'undefined' && module.exports) module.exports = Water; else root.Water = Water;
})(typeof self !== 'undefined' ? self : this);
