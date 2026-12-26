/* room.js: a whole sauna. The room's air (air.c), its walls, its heater and rocks, water poured on the rocks, the door, the people in it, an ice bath, and farts.
   No page code and no libraries. Node (require) or a page/worker (<script src>, importScripts), with air-wasm.js, body.js, fart.js and lib/moist-air.js loaded too.

   ---- THE AIR (air.c) ----
   SOLVED FROM LAWS
     Mass of gas, vapor, fart gas and fog, each moved by the wind through the sides of cells, so none is lost: d n/dt + div(n v) = sources.
     Momentum: dv/dt + (v.grad)v = -grad(p)/rho + g (rho_outside/rho - 1) + pushes - drag. Air may swell where it is heated but carries no sound: div(v) = (heat made)/(cp p) + (gas added)/(n), solved for p each step.
     The ideal gas law at one pressure, 101325 Pa: n = p/(R T). Vapor turns to fog when it is over saturation, and back, with its latent heat (Clausius-Clapeyron, as integrated in solver 82).
     An opening narrower than a cell: the air speeds up by the open share and loses half rho v2 / Cd2 crossing it.
   FITS
     Swirls smaller than a cell: Smagorinsky Cs = 0.16, weaker where warm air lies over cold (Lilly 1962), turbulent Prandtl number 0.85. Along walls, a stress of 0.005 rho v2.
     Door and vent openings: discharge coefficient 0.6 (measured 0.4 to 0.6 in houses, AIVC; 0.59 for a plain doorway, arXiv:2305.06697).
   HOW
     Finite volumes on a staggered grid, with the cells' open shares as cut cells. Carrying: upwind, second order in space and time, with van Leer's limiter. Time: Heun for the wind.
     Pressure: conjugate gradients with one multigrid V-cycle as the preconditioner (red-black line relaxation).
   CHECKED Cold air pouring in through an open door comes out at a discharge coefficient of 0.54, inside the 0.4 to 0.6 that houses measure. See tests/test.js.
   LEFT OUT Sound. Air leaking through cracks. Heat along the walls' inside faces. Steam that is already drops when it leaves the rocks. Smells other than the sulfur ones (see fart.js).

   ---- THE ROOM ----
   LAWS     Heat into each wall face: convection plus radiation (Stefan-Boltzmann, grey, each face against the mean of the others), then through the wall by its layers' resistance to the outside.
            Rocks and heater: their own heat, what they give the air and what they radiate. Water poured on the rocks takes its latent heat from the rocks.
   FITS     Natural convection along a surface, Nu = 0.13 Ra^(1/3) up (McAdams), 0.59 Ra^(1/4) on walls (Churchill & Chu): usual engineering fits. Wood, rock and water numbers are handbook values.
   CHOICES  Every room's size and layout. How fast the rocks dry (see LOYLY). The vents are sized for the 4 to 6 changes of air an hour that sauna builders aim for, which sets how much heat the room loses that way.
            The IMA's size and heat: told to me by the person who asked for this sim, not measured.
   LEFT OUT Wind outside, sun on the walls, a wet floor, a door that swings, the drain. */
(function (root) {
'use strict';
const nodeish = typeof module !== 'undefined' && module.exports;
const Body = nodeish ? require('./body.js') : root.SaunaBody, Farts = nodeish ? require('./fart.js') : root.Farts;
const WASM = nodeish ? require('./air-wasm.js') : root.SAUNA_WASM;
const { min, max, abs, sqrt, pow, floor, ceil, exp, PI, hypot } = Math, K0 = 273.15, R = 8.314462, P0 = 101325, SB = 5.670374e-8;
const MD = .028964, MW = .0180153, CPM = 29.2;                            // kg/mol of dry air and water, J/mol/K of air (one value for all of it: a simplification)
const nOf = T => P0 / (R * (T + K0));                                     // mol/m3 at one pressure
const qOf = (T, rh) => rh * Body.psat(T) / (R * (T + K0));                // vapor, mol/m3
const rhOf = (T, q) => q * R * (T + K0) / Body.psat(T);
const dew = q => { let a = -40, b = 99; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (Body.psat(m) > q * R * 0) break; } let lo = -40, hi = 120; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (Body.psat(m) / (R * (m + K0)) > q) hi = m; else lo = m; } return lo; };

/* ---- materials: density kg/m3, heat J/kg/K, conductivity W/m/K ---- */
const MAT = {
  cedar: { rho: 370, c: 1380, k: .11 }, pine: { rho: 500, c: 1500, k: .13 }, concrete: { rho: 2300, c: 880, k: 1.4 },
  rock: { rho: 2900, c: 840, k: 2.2 }, steel: { rho: 7850, c: 490, k: 45 }, glass: { rho: 2500, c: 840, k: 1.0 }, wool: { rho: 20, c: 1030, k: .04 }, ice: { rho: 917, c: 2100, k: 2.2 }, water: { rho: 998, c: 4182, k: .6 }
};
const LOYLY = { dryRate: .0005, spit: .02 };                               // kg/s of water that a kilo of hot rock can boil away (CHOICE, set so a 200 ml ladle takes about 10 s to boil off hot stones)

/* ---- the places ---- */
/* size [x, y, z] m, cell m, benches, heater, door, vents, outside air, and whether pouring is allowed */
const PLACES = {
  wooden: { name: 'Wooden cabin sauna', kind: 'private', cell: .13, size: [2.4, 2.0, 2.1], wall: [['pine', .02], ['wool', .05]], outside: { T: 10, rh: .8 },
    benches: [[0, 0, .45, 2.4, .6, .45], [0, .6, .9, 2.4, .6, .9]], heater: { at: [2.0, 1.6, 0], kW: 6, rocks: 20, size: [.4, .4, .75] }, door: { wall: 'x0', at: 1.1, w: .7, h: 1.9 },
    vents: [{ wall: 'x0', at: [1.1, .12], w: .16, h: .1 }, { wall: 'x1', at: [.3, 1.8], w: .16, h: .1 }], pour: true, ice: true, about: 'A two-bench home sauna, cold rain outside.' },
  barrel: { name: 'Barrel sauna', kind: 'private', cell: .13, size: [2.4, 2.0, 2.0], round: true, wall: [['cedar', .042]], outside: { T: -2, rh: .85 },
    benches: [[.1, .15, .5, 2.2, .5, .5], [.1, 1.35, .5, 2.2, .5, .5]], heater: { at: [2.05, 1.0, 0], kW: 6, rocks: 18, size: [.4, .4, .7] }, door: { wall: 'x0', at: 1.0, w: .6, h: 1.65 },
    vents: [{ wall: 'x0', at: [1.0, .12], w: .15, h: .1 }, { wall: 'x1', at: [1.0, 1.7], w: .15, h: .1 }], pour: true, ice: true, about: 'A round barrel: the ceiling curves down, so the hot layer is thin.' },
  outdoor: { name: 'Outdoor sauna, in the woods', kind: 'private', cell: .14, size: [2.6, 2.2, 2.2], wall: [['cedar', .045], ['wool', .05]], outside: { T: 4, rh: .9 },
    benches: [[0, 0, .45, 2.6, .55, .45], [0, .55, .95, 2.6, .65, .95]], heater: { at: [2.2, 1.8, 0], kW: 8, rocks: 30, size: [.45, .45, .8] }, door: { wall: 'x0', at: 1.3, w: .75, h: 1.9 },
    vents: [{ wall: 'x0', at: [1.3, .12], w: .18, h: .1 }, { wall: 'x1', at: [.4, 1.9], w: .18, h: .1 }], pour: true, ice: true, about: 'Wood-fired in feel, electric here, with a cold forest outside.' },
  basement: { name: 'Basement sauna', kind: 'private', cell: .13, size: [2.2, 1.8, 2.0], wall: [['pine', .015], ['concrete', .2]], outside: { T: 16, rh: .6 },
    benches: [[0, .9, .45, 2.2, .55, .45], [0, 1.35, .9, 2.2, .45, .9]], heater: { at: [1.9, .3, 0], kW: 4.5, rocks: 14, size: [.35, .35, .7] }, door: { wall: 'x0', at: 1.0, w: .65, h: 1.85 },
    vents: [{ wall: 'x0', at: [1.0, .12], w: .15, h: .1 }, { wall: 'x1', at: [.3, 1.75], w: .15, h: .1 }], pour: true, ice: true, about: 'Concrete behind the panels: it takes a long time to warm and holds the heat.' },
  lake: { name: 'On a frozen lake', kind: 'private', cell: .13, size: [2.2, 1.8, 1.95], wall: [['cedar', .04], ['wool', .03]], outside: { T: -15, rh: .75 },
    benches: [[0, 0, .45, 2.2, .55, .45], [0, 1.25, .45, 2.2, .55, .45]], heater: { at: [1.85, .9, 0], kW: 6, rocks: 16, size: [.35, .35, .7] }, door: { wall: 'x0', at: .9, w: .6, h: 1.7 },
    vents: [{ wall: 'x0', at: [.9, .12], w: .14, h: .1 }, { wall: 'x1', at: [1.1, 1.65], w: .14, h: .1 }], pour: true, ice: true, hole: true, about: 'A hut on the ice at -15 C. The ice bath is a hole cut in the lake.' },
  ima: { name: 'The IMA, UW', kind: 'public', cell: .15, size: [4.6, 3.6, 2.3], wall: [['cedar', .02], ['concrete', .15]], outside: { T: 24, rh: .55 },
    benches: [[0, 0, .45, 4.6, .6, .45], [0, .6, .9, 4.6, .6, .9], [4.0, 1.2, .45, .6, 2.4, .45]], heater: { at: [.2, 3.0, 0], kW: 9, rocks: 25, size: [.5, .5, .9], guard: true },
    door: { wall: 'x0', at: 2.3, w: .9, h: 2.0 }, vents: [{ wall: 'x0', at: [3.8, .14], w: .3, h: .12 }, { wall: 'y1', at: [2.3, 2.0], w: .3, h: .12 }],
    pour: false, ice: false, target: 75, crowd: .55, about: 'A large dry sauna in Locker Room 3. No water on the heater: the IMA asks for a towel to sit on and swimwear or clean workout clothes. Its size, layout and 75 C were given to me by the person who asked for this sim, who wrote the temperature with a question mark, so take it as their guess. Public dry saunas elsewhere run 67 to 93 C. Change it with the dial.' },
  pool: { name: 'Seattle public pool sauna', kind: 'public', cell: .14, size: [3.2, 2.6, 2.2], wall: [['cedar', .02], ['concrete', .15]], outside: { T: 27, rh: .7 },
    benches: [[0, 0, .45, 3.2, .6, .45], [0, .6, .9, 3.2, .6, .9]], heater: { at: [2.9, 2.2, 0], kW: 7, rocks: 20, size: [.45, .45, .8], guard: true }, door: { wall: 'x0', at: 1.6, w: .85, h: 1.95 },
    vents: [{ wall: 'x0', at: [2.6, .14], w: .22, h: .11 }, { wall: 'y1', at: [1.0, 1.9], w: .22, h: .11 }], pour: false, ice: false, target: 80, crowd: .4,
    about: 'A dry electric sauna beside a warm pool deck, as Seattle Parks pools have (Evans, Medgar Evers, Rainier Beach, Southwest). Size and layout here are a stand-in: the city publishes none. 80 C is the middle of three public pool saunas that do publish theirs, not a true average.' }
};

/* ---- the activities a person can do, and how long each takes ---- */
const ROUTINE = {
  sit: { name: 'sitting', met: 1, min: 60, max: 600, stand: false },
  talk: { name: 'talking with a friend', met: 1.3, min: 60, max: 400, stand: false },
  mobility: { name: 'mobility: shoulder circles, hip openers', met: 2.8, min: 90, max: 200, stand: true, warmup: true },
  dynamic: { name: 'dynamic stretching: leg swings, lunges', met: 3.8, min: 90, max: 200, stand: true, warmup: true },
  static: { name: 'static stretching: hamstrings, pigeon, pancake', met: 2.3, min: 120, max: 360, stand: false },
  balance: { name: 'balance practice: single leg, eyes shut', met: 2.5, min: 60, max: 180, stand: true },
  plank: { name: 'front plank hold', met: 3.8, min: 40, max: 150, stand: true, elite: true },
  sideplank: { name: 'side plank hold', met: 3.8, min: 30, max: 110, stand: true, elite: true },
  wallsit: { name: 'wall sit', met: 3.5, min: 45, max: 150, stand: true, elite: true }
};

class Room {
  constructor(o = {}) {
    const place = this.place = typeof o.place === 'string' ? PLACES[o.place] : o.place || PLACES.wooden;
    const d = this.dx = o.cell || place.cell || .14, S = place.size;
    this.nx = max(4, ceil(S[0] / d)); this.ny = max(4, ceil(S[1] / d)); this.nz = max(4, ceil(S[2] / d));
    this.pad = 3;                                                          // cells of outside air on the door's wall
    const X = this.X = this.nx + 2 + this.pad, Y = this.Y = this.ny + 2, Z = this.Z = this.nz + 2;
    this.C = X * Y * Z; this.SY = X; this.SZ = X * Y;
    if (this.C > 262144) throw new Error('too many cells: use a larger cell size');
    const bytes = typeof WASM === 'string' ? Uint8Array.from(atobLocal(WASM), c => c.charCodeAt(0)) : WASM;
    this.m = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
    const N = 262144, names = ['kind', 'u', 'v', 'w', 'ax', 'ay', 'az', 'n', 'q', 'f', 'l', 'heat', 'sn', 'sq', 'sf', 'stemp', 'drag', 'fx', 'fy', 'fz', 'p', 'nu', 'rho', 'dv', 'out', 'en'];
    this.a = {}; names.forEach((k, i) => this.a[k] = k === 'kind' ? new Uint8Array(this.m.memory.buffer, this.m.ptr(i), N) : new Float32Array(this.m.memory.buffer, this.m.ptr(i), k === 'out' ? 16 : N));
    this.m.setup(X, Y, Z, d, P0, 9.81);
    this.out = Object.assign({}, place.outside, o.outside);
    this.t = 0; this.doorOpen = 0; this.doorWant = 0; this.people = []; this.loyly = []; this.puffs = []; this.farts = [];
    this.seed = o.seed || 12345; this.rnd = () => (this.seed = this.seed * 16807 % 2147483647) / 2147483647;
    this.target = o.target || place.target || 85; this.on = true; this.power = 0; this.usedJ = 0; this.spent = 0;
    this.build(); this.warm(o.start === undefined ? 'ready' : o.start);
    this.ice = place.ice ? { T: o.iceT ?? 4, V: place.hole ? 1e6 : 1.2, ice: place.hole ? 1 : (o.iceMass ?? 12) } : null;
  }
  idx(i, j, k) { return i + this.SY * j + this.SZ * k; }
  cellOf(x, y, z) { return [floor(x / this.dx) + 1 + this.pad, floor(y / this.dx) + 1, floor(z / this.dx) + 1]; }
  at(x, y, z) { const [i, j, k] = this.cellOf(x, y, z); return this.state(this.idx(min(this.X - 1, max(0, i)), min(this.Y - 1, max(0, j)), min(this.Z - 1, max(0, k)))); }
  state(c) { const a = this.a, n = a.n[c], T = a.en[c] / (n * CPM) - K0, q = a.q[c]; return { T, q, rh: rhOf(T, q), fog: a.l[c] * MW, fart: a.f[c] / n, v: [a.u[c], a.v[c], a.w[c]], c }; }

  /* ---- shape the room: solids, open shares of each side, benches, heater, door and vents ---- */
  build() {
    const { X, Y, Z, pad, dx, nx, ny, nz } = this, a = this.a, P = this.place, S = P.size;
    a.kind.fill(0); a.ax.fill(0); a.ay.fill(0); a.az.fill(0); a.drag.fill(0);
    const inRoom = (i, j, k) => i > pad && i <= pad + nx && j > 0 && j <= ny && k > 0 && k <= nz;
    const roundCut = (x, z) => { if (!P.round) return true; const r = min(S[0], S[2]) / 2 * 1.08, cz = S[2] / 2, cx = S[0] / 2; return hypot(x - cx, (z - cz) * (S[0] / S[2])) <= r * 1.02; };
    for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const c = this.idx(i, j, k);
      if (inRoom(i, j, k)) { const x = (i - pad - .5) * dx, z = (k - .5) * dx; a.kind[c] = roundCut(x, z) ? 1 : 0; }
      else a.kind[c] = k === 0 ? 0 : 2; }                                 // everything else is the air outside, which keeps its own state: the walls are the shut faces between
    this.solid = [];                                                       // boxes for drawing and for the drone
    const box = (x0, y0, z0, w, d_, h, what) => { this.solid.push({ x0, y0, z0, w, d: d_, h, what });
      for (let k = 1; k <= nz; k++) for (let j = 1; j <= ny; j++) for (let i = 1; i <= nx; i++) { const x = (i - .5) * dx, y = (j - .5) * dx, z = (k - .5) * dx;
        if (x > x0 && x < x0 + w && y > y0 && y < y0 + d_ && z > z0 && z < z0 + h) a.kind[this.idx(i + pad, j, k)] = 0; } };
    (P.benches || []).forEach(b => box(b[0], b[1], b[2] - .05, b[3], b[4], .05, 'bench'));     // the bench top is solid; under it air flows
    (P.benches || []).forEach(b => this.solid.push({ x0: b[0], y0: b[1], z0: 0, w: b[3], d: b[4], h: b[2] - .05, what: 'bench legs', open: true }));
    const H = P.heater; this.heater = { x: H.at[0] - H.size[0] / 2, y: H.at[1] - H.size[1] / 2, z: H.at[2], w: H.size[0], d: H.size[1], h: H.size[2], kW: H.kW, rocks: H.rocks, guard: !!H.guard, top: H.at[2] + H.size[2] };
    const h = this.heater; box(h.x, h.y, h.z, h.w, h.d, h.h * .55, 'heater');                   // the lower half is the box; the rocks on top let air through
    for (let k = 1; k <= nz; k++) for (let j = 1; j <= ny; j++) for (let i = 1; i <= nx; i++) { const x = (i - .5) * dx, y = (j - .5) * dx, z = (k - .5) * dx;
      if (x > h.x && x < h.x + h.w && y > h.y && y < h.y + h.d && z >= h.z + h.h * .55 && z < h.top) a.drag[this.idx(i + pad, j, k)] = 6; }   // rocks slow the air that goes through them
    this.rockCells = []; for (let k = 1; k <= nz; k++) for (let j = 1; j <= ny; j++) for (let i = 1; i <= nx; i++) { const c = this.idx(i + pad, j, k), x = (i - .5) * dx, y = (j - .5) * dx, z = (k - .5) * dx;
      if (a.kind[c] === 1 && x > h.x && x < h.x + h.w && y > h.y && y < h.y + h.d && z >= h.z + h.h * .55 && z < h.top) this.rockCells.push(c); }
    if (!this.rockCells.length) this.rockCells = [this.idx(this.cellOf(H.at[0], H.at[1], h.top)[0], this.cellOf(H.at[0], H.at[1], h.top)[1], max(1, this.cellOf(H.at[0], H.at[1], h.top)[2] - 1))];
    for (let c = 0; c < this.C; c++) if (a.kind[c]) { a.ax[c] = a.ay[c] = a.az[c] = 1; }
    const shut = (arr, c, s) => { if (a.kind[c] !== a.kind[c - s]) arr[c] = 0; };               // every wall face is shut until a door or a vent cuts it
    for (let c = 1; c < this.C; c++) { shut(a.ax, c, 1); if (c >= this.SY) shut(a.ay, c, this.SY); if (c >= this.SZ) shut(a.az, c, this.SZ); }
    this.openings = []; this.cutDoor(); (P.vents || []).forEach(v => this.cutHole(v, 'vent'));
    this.m.shape(); this.wallArea(); this.m.outside(nOf(this.out.T), qOf(this.out.T, this.out.rh));
  }
  apply() { const a = this.a; for (const o of this.openings) { const arr = o.along ? a.ax : a.ay; o.cells.forEach((c, i) => arr[c] = max(arr[c], o.shares[i] * o.open)); }
    this.m.shape(); }
  cutHole(v, what) {                                                       // open a rectangle in a wall: 'x0' is the door's wall, 'x1' the far one, 'y0'/'y1' the sides
    const { pad, dx, nx, ny, nz } = this, a = this.a, c0 = v.at, list = [];
    const along = v.wall[0] === 'x' ? 1 : 0, iw = v.wall === 'x0' ? pad + 1 : v.wall === 'x1' ? pad + nx + 1 : v.wall === 'y0' ? 1 : ny + 1;
    const lo = (Array.isArray(c0) ? c0[0] : c0) - v.w / 2, hi = lo + v.w, zl = Array.isArray(c0) ? c0[1] - (what === 'vent' ? v.h / 2 : 0) : 0, zh = zl + v.h;
    for (let k = 1; k <= nz; k++) for (let t = 1; t <= (along ? ny : nx); t++) {
      const s0 = (t - 1) * dx, s1 = t * dx, b0 = (k - 1) * dx, b1 = k * dx;
      const f = max(0, min(s1, hi) - max(s0, lo)) / dx * max(0, min(b1, zh) - max(b0, zl)) / dx; if (f < .06) continue;   // a sliver of a cell is left shut: too narrow to carry air at this cell size
      const c = along ? this.idx(iw, t, k) : this.idx(t + pad, iw, k); const arr = along ? a.ax : a.ay; arr[c] = min(1, max(arr[c], f)); list.push({ c, f: min(1, f) }); }
    const cells = list.map(x => x.c), shares = list.map(x => x.f);
    this.openings.push({ what, cells, shares, along, wall: v.wall, rect: [lo, zl, hi, zh], open: what === 'vent' ? 1 : 0, w: v.w, h: v.h, at: c0 });
    return this.openings[this.openings.length - 1];
  }
  cutDoor() { const D = this.place.door; this.door = this.cutHole({ wall: D.wall, at: [D.at, 0], w: D.w, h: D.h }, 'door'); this.door.open = 0; this.door.cells.forEach(c => { this.a.ax[c] = 0; }); this.door.area = D.w * D.h; }
  setDoor(open) { this.doorWant = min(1, max(0, open)); }
  faceCells() { const { pad, nx, ny, nz } = this, F = {}, put = (k, c) => (F[k] = F[k] || []).push(c);
    for (let j = 1; j <= ny; j++) for (let i = 1; i <= nx; i++) { put('floor', this.idx(i + pad, j, 1)); put('ceiling', this.idx(i + pad, j, nz)); }
    for (let k = 1; k <= nz; k++) { for (let i = 1; i <= nx; i++) { put('walls', this.idx(i + pad, 1, k)); put('walls', this.idx(i + pad, ny, k)); } for (let j = 1; j <= ny; j++) { put('walls', this.idx(pad + 1, j, k)); put('walls', this.idx(pad + nx, j, k)); } }
    for (const b of (this.place.benches || [])) { const n = max(1, Math.round(b[3] / this.dx)), m = max(1, Math.round(b[4] / this.dx));
      for (let x = 0; x < n; x++) for (let y = 0; y < m; y++) { const [i, j, k] = this.cellOf(b[0] + (x + .5) * b[3] / n, b[1] + (y + .5) * b[4] / m, b[2] + this.dx); put('benches', this.idx(i, j, k)); } }
    for (const k in F) F[k] = F[k].filter(c => this.a.kind[c] === 1); return F; }
  wallArea() {                                                             // each wall face: area, what it is made of, its heat store and its temperature
    const P = this.place, S = P.size, lay = P.wall.map(([m, t]) => ({ m: MAT[m], t })), Rv = lay.reduce((s, l) => s + l.t / l.m.k, 0);
    const Cm = lay.reduce((s, l) => s + l.t * l.m.rho * l.m.c, 0) * .5;    // half the wall's heat store moves with the inside face
    const A = { floor: S[0] * S[1], ceil: S[0] * S[1], walls: 2 * (S[0] + S[1]) * S[2] }, benches = (P.benches || []).reduce((s, b) => s + b[3] * b[4] * 1.6, 0);
    this.faces = [ { name: 'floor', A: A.floor, R: Rv + (P.wall[P.wall.length - 1][0] === 'concrete' ? .4 : .2), C: Cm * A.floor, T: this.out.T, up: 1 },
      { name: 'ceiling', A: A.ceil, R: Rv, C: Cm * A.ceil, T: this.out.T, up: -1 }, { name: 'walls', A: A.walls, R: Rv, C: Cm * A.walls, T: this.out.T, up: 0 },
      { name: 'benches', A: benches, R: 1e3, C: .03 * MAT.cedar.rho * MAT.cedar.c * benches, T: this.out.T, up: 1 } ];
    const cells = this.faceCells(); this.faces.forEach(f => f.cells = cells[f.name] || []);
    this.volume = S[0] * S[1] * S[2] - (P.benches || []).reduce((s, b) => s + b[3] * b[4] * .05, 0);
  }
  warm(how) {                                                              // 'cold' or 'ready'
    const T = how === 'cold' ? this.out.T : null, a = this.a;
    const topT = this.target, grad = 22;                                   // ready: a measured-looking gradient, about 22 C/m (CFD of electric saunas finds 28 to 29 C/m)
    for (let c = 0; c < this.C; c++) { if (!a.kind[c]) continue; const k = (c / this.SZ | 0) - .5, z = k * this.dx, Tz = T != null ? T : max(this.out.T + 6, topT - grad * (this.place.size[2] - .35 - z));
      a.n[c] = nOf(a.kind[c] === 2 ? this.out.T : Tz); a.q[c] = a.kind[c] === 2 ? qOf(this.out.T, this.out.rh) : qOf(Tz, .08); a.f[c] = a.l[c] = 0; a.u[c] = a.v[c] = a.w[c] = a.p[c] = 0; }
    this.rockT = (T != null ? this.out.T : 300) + K0;                      // ready: stones at about 300 C, as an electric heater at its set point runs
    this.faces.forEach(f => f.T = T != null ? this.out.T : (f.name === 'ceiling' ? topT - 10 : f.name === 'floor' ? 34 : f.name === 'benches' ? topT - 22 : topT - 18));
    this.m.heatFromT();                                                    // every cell's heat to match the temperature its gas now has
    this.water = 0;                                                        // water sitting on the rocks, kg
  }
  /* ---- people ---- */
  add(o = {}) { const t = Body.traits(this.rnd, o.traits || {}); t.hat = !!o.hat; const b = new Body(t), seats = this.seats();
    const p = { body: b, you: !!o.you, name: o.name || '', seat: o.seat != null ? o.seat : seats.length ? this.pick(seats) : { x: this.place.size[0] / 2, y: this.place.size[1] / 2, z: .45 },
      act: 'sit', until: 0, stay: o.stay || (300 + 1800 * pow(this.rnd(), .8)), in: 0, elite: o.elite ?? this.rnd() < .18, chatty: this.rnd() < .5, stretcher: o.stretcher ?? this.rnd() < .3,
      gut: Farts.person(this.rnd, o.gut || {}), nextFart: 400 + 2400 * this.rnd(), where: 'sauna', phase: 'in', plan: [] };
    p.pos = [p.seat.x, p.seat.y, p.seat.z]; this.people.push(p); return p; }
  seats() { const s = []; (this.place.benches || []).forEach(b => { const along = b[3] >= b[4]; const n = max(1, floor((along ? b[3] : b[4]) / .55));
      for (let i = 0; i < n; i++) s.push({ x: along ? b[0] + (i + .5) * b[3] / n : b[0] + b[3] / 2, y: along ? b[1] + b[4] / 2 : b[1] + (i + .5) * b[4] / n, z: b[2] }); }); return s; }
  pick(list) { const free = list.filter(s => !this.people.some(p => hypot(p.seat.x - s.x, p.seat.y - s.y) < .4)); const l = free.length ? free : list; return l[floor(this.rnd() * l.length) % l.length]; }
  /* what the air is like around a person: head, upper body, legs */
  around(p) { const S = this.place.size, h = p.body.t.height, stand = ROUTINE[p.act].stand, base = stand ? 0 : p.seat.z;
    const zs = stand ? [h * .93, h * .65, h * .2] : [base + h * .52, base + h * .3, base + h * .06];
    const Tw = this.faces.reduce((s, f) => s + f.T * f.A, 0) / this.faces.reduce((s, f) => s + f.A, 0), rockR = this.rockView(p);
    return zs.map(z => { const s = this.at(p.pos[0], p.pos[1], min(S[2] - .1, max(.05, z))), vv = hypot(...s.v);
      const Tr = (1 - rockR) * (Tw * .65 + s.T * .35) + rockR * (this.rockT - K0);     // what the skin sees: walls and the air's own glow, plus the rocks through the room
      return { T: s.T, pv: s.q * R * (s.T + K0), v: max(.05, vv), Tr, cell: s.c }; }); }
  rockView(p) { const h = this.heater, d = hypot(p.pos[0] - (h.x + h.w / 2), p.pos[1] - (h.y + h.d / 2)); const A = h.w * h.h * .45; return h.guard ? 0 : min(.18, A / (4 * PI * max(.45, d) * max(.45, d))); }

  /* ---- what each person is doing ---- */
  schedule(p, dt) {
    const B = p.body; p.in += dt;
    if (p.where === 'sauna') { p.until -= dt;
      if (p.in > p.stay) { p.where = 'leaving'; p.act = 'sit'; return; }
      if (p.until <= 0) { const pool = [];
        const hot = B.core > 38.6 || B.skin[1] > 41, warm = p.in > 240;
        if (p.stretcher && !hot) { if (p.in < 420) pool.push('mobility', 'dynamic'); else pool.push('static', 'static', 'balance'); if (p.elite && warm) pool.push('plank', 'sideplank', 'wallsit'); }
        pool.push('sit', 'sit', 'sit'); if (p.chatty && this.people.length > 1) pool.push('talk', 'talk');
        const k = pool[floor(this.rnd() * pool.length) % pool.length], r = ROUTINE[k]; p.act = k; p.until = r.min + this.rnd() * (r.max - r.min); B.act = k; B.standing = r.stand;
        p.pos = r.stand ? [this.place.size[0] / 2 + (this.rnd() - .5) * .5, this.place.size[1] / 2 + (this.rnd() - .5) * .5, 0] : [p.seat.x, p.seat.y, p.seat.z]; } }
  }
  /* ---- a fart ---- */
  fart(p, o = {}) { const f = o.fart || Farts.draw(p.gut, this.rnd, o), S = this.place.size, h = p.body.t.height, stand = ROUTINE[p.act].stand;
    const z = stand ? h * .5 : (p.seat.z + .02), [i, j, k] = this.cellOf(min(S[0] - .05, max(.05, p.pos[0])), min(S[1] - .05, max(.05, p.pos[1])), min(S[2] - .05, max(.05, z)));
    const c = this.idx(i, j, k), rec = { f, at: [p.pos[0], p.pos[1], z], cell: c, t: this.t, left: max(.3, f.vol / 180), who: p, mol: f.mol, in: 0 };
    this.farts.push(rec); return rec; }
  /* how much of a fart's gas is in the air at someone's nose, and who would notice it */
  smell(p, which) { const S = this.place.size, h = p.body.t.height, stand = ROUTINE[p.act].stand, z = stand ? h * .93 : p.seat.z + h * .52;
    const s = this.at(p.pos[0], p.pos[1], min(S[2] - .08, z)), share = s.fart; const last = which || this.farts[this.farts.length - 1];
    return { share, percent: last ? Farts.noticed(last.f, share) : 0, strength: last ? Farts.strength(last.f, share) : 0 }; }
  /* ---- water on the rocks ---- */
  pour(litres = .2) { if (!this.place.pour) return { ok: false, why: 'This sauna does not allow water on the heater.' };
    this.water += litres; this.loyly.push({ t: this.t, kg: litres }); return { ok: true, water: this.water }; }
  /* ---- the ice bath ---- */
  plunge(p) { if (!this.ice) return false; p.where = 'ice'; p.phase = 'ice'; p.in = 0; p.body.act = 'bath'; p.body.standing = true; p.until = 20 + 160 * this.rnd(); return true; }

  /* ---- one step ---- */
  step(dt) {
    const a = this.a, m = this.m, dx = this.dx, vol = dx * dx * dx, nz = this.nz;
    a.heat.fill(0); a.sn.fill(0); a.sq.fill(0); a.sf.fill(0); a.stemp.fill(0); a.fx.fill(0); a.fy.fill(0); a.fz.fill(0);
    /* the door moves at 1.5 per second */
    if (this.doorOpen !== this.doorWant) { const s = this.doorWant > this.doorOpen ? 1 : -1; this.doorOpen = s > 0 ? min(this.doorWant, this.doorOpen + 1.5 * dt) : max(this.doorWant, this.doorOpen - 1.5 * dt);
      this.door.cells.forEach(c => { a.ax[c] = 0; }); this.door.open = this.doorOpen; this.apply(); }
    /* the heater: power into the rocks and the steel, then rocks to air and rocks to the room */
    const hot = this.rockT, Ta = this.at(this.heater.x + this.heater.w / 2, this.heater.y + this.heater.d / 2, this.heater.top + .2).T + K0;
    const thermo = this.at(this.place.size[0] * .5, this.place.size[1] * .5, min(this.place.size[2] - .2, 1.6));
    this.power = this.on && thermo.T < this.target + (this.heaterOn ? 1.5 : -1.5) ? this.heater.kW * 1000 : 0; this.heaterOn = this.power > 0;
    if (this.on && thermo.T >= this.target + 1.5) this.heaterOn = false;
    this.usedJ += this.power * dt;
    const rockM = this.heater.rocks, bodyM = 18, rockC = rockM * MAT.rock.c + bodyM * MAT.steel.c, Arock = 6 * pow(rockM / MAT.rock.rho / 8, 2 / 3) * 8 * .6 + 1.2 * pow(this.heater.w * this.heater.d, .5) * this.heater.h;
    const dT = max(.1, hot - Ta), hc = 1.52 * pow(dT, 1 / 3) * 3;          // free convection off hot stones, fit; the 3 is for the many crevices between stones and the draught through them (CHOICE)
    let toAir = hc * Arock * dT, rad = .9 * SB * Arock * .55 * (pow(hot, 4) - pow(this.faces[2].T + K0, 4));
    /* water on the rocks boils: all of it leaves as vapor, its heat taken from the rocks */
    let steam = 0; if (this.water > 0 && hot > 373) { steam = min(this.water / dt, LOYLY.dryRate * rockM * (hot - 373) / 100); this.water = max(0, this.water - steam * dt); }
    const Lv = 2.26e6, boil = steam * (Lv + 4186 * 80);
    this.rockT = hot + dt * (this.power - toAir - rad - boil) / rockC;     // all of the power ends up in the room: the stones and the steel are taken as one hot mass
    this.toAir = toAir; this.radOut = rad;
    const rc = this.rockCells, per = 1 / rc.length;
    rc.forEach(c => { a.heat[c] += toAir * per / vol; if (steam) { const sm = steam * per / MW / vol; a.sq[c] += sm; a.sn[c] += sm; a.stemp[c] += sm * 373; } });
    /* people: heat and vapor into the cells around them, and their own step */
    for (const p of this.people) { const B = p.body;
      if (p.where === 'ice') { const w = this.ice; const back = B.step(dt, this.around(p), w.T); p.until -= dt;
        const qw = -B.wash; w.T = w.ice > 0 ? w.T : w.T + (B.wash) / (w.V * MAT.water.rho * MAT.water.c); B.wash = 0;
        if (w.ice > 0 && !this.place.hole) { w.ice = max(0, w.ice - max(0, -qw) / 334000); }
        if (p.until <= 0) { p.where = 'sauna'; p.in = 0; p.act = 'sit'; B.act = 'sit'; B.standing = false; p.until = 0; }
        continue; }
      this.schedule(p, dt);
      const ar = this.around(p), back = B.step(dt, ar);
      back.forEach((b, i) => { const c = ar[i].cell; if (a.kind[c] !== 1) return; a.heat[c] -= b.heat / vol;          // heat the person takes from the air
        const s = b.vapor / MW / vol; a.sq[c] += s; a.sn[c] += s; a.stemp[c] += s * (B.skin[i] + K0); 
        if (ROUTINE[p.act].met > 2) { a.fz[c] += .05 * (ROUTINE[p.act].met - 1); }                                    // moving about stirs the air a little (CHOICE)
      });
      if (p.where === 'sauna' && this.t > (p.nextFart || 1e9) && p.in > 60) { this.fart(p); p.nextFart = this.t + 600 + 3000 * this.rnd(); } }
    /* farts leave over a second or two */
    for (const r of this.farts) { if (r.left <= 0) continue; const give = min(dt, r.left), part = r.mol * (give / (r.left + 1e-9)) / dt / vol;
      if (a.kind[r.cell] === 1) { a.sf[r.cell] += part; a.sn[r.cell] += part; a.stemp[r.cell] += part * (310); a.fz[r.cell] += .15; } r.mol -= part * dt * vol; r.left -= give; }
    /* walls: convection and radiation in, conduction out. Each face is worked out cell by cell, so a cold corner is not cooled as if it were the middle of the room */
    const faces = this.faces, Tm = faces.reduce((s, f) => s + f.T * f.A, 0) / faces.reduce((s, f) => s + f.A, 0);
    for (const f of faces) { let qc = 0; const cells = f.cells || [], per = f.A / max(1, cells.length);
      const L = f.name === 'walls' ? this.place.size[2] : min(this.place.size[0], this.place.size[1]);
      for (const c of cells) { if (a.kind[c] !== 1) continue; const T = a.en[c] / (a.n[c] * CPM) - K0, d = T - f.T;
        const Ra = max(1, 9.81 * abs(d) / (T + K0) * pow(L, 3) / (2.2e-5 * 3.1e-5));
        const hcv = f.name === 'walls' ? .59 * pow(Ra, .25) * .03 / L : (d > 0 === f.up < 0 ? .15 : .05) * pow(Ra, 1 / 3) * .03 / L;
        const q = max(1.5, hcv) * per * d; qc += q; a.heat[c] -= q / vol; }
      const qr = .9 * SB * f.A * (pow(Tm + K0, 4) - pow(f.T + K0, 4)), share = f.A / faces.reduce((t, g) => t + g.A, 0);
      const loss = f.name === 'benches' ? 0 : f.A * (f.T - this.out.T) / (f.R + .12);
      f.T += dt * (qc + qr + this.radOut * share - loss) / f.C; f.q = qc; f.loss = loss; }
    /* run the air */
    let left = dt, rounds = 0, steps = 0;
    while (left > 1e-6) { const s = min(left, m.longest(.55), .25); const r = m.step(s, 5e-3, 24, 1); rounds += r; steps++; left -= s; this.t += s; }
    this.lost = { n: a.out[1], q: a.out[2], f: a.out[3] };
    this.farts = this.farts.filter(r => this.t - r.t < 900);
    return { steps, rounds };
  }
  /* ---- readings ---- */
  profile(x, y) { const S = this.place.size, out = []; for (let z = this.dx / 2; z < S[2]; z += this.dx) out.push({ z, ...this.at(x ?? S[0] / 2, y ?? S[1] / 2, z) }); return out; }
  summary() { const S = this.place.size, head = this.at(S[0] / 2, S[1] / 2, 1.5), foot = this.at(S[0] / 2, S[1] / 2, .15), top = this.at(S[0] / 2, S[1] / 2, S[2] - .15);
    let hotV = 0, molv = 0, q = 0, fg = 0, Ts = 0; const a = this.a; for (let c = 0; c < this.C; c++) if (a.kind[c] === 1) { molv += a.n[c]; q += a.q[c]; fg += a.l[c]; Ts += a.en[c] / (a.n[c] * CPM); hotV++; }
    const T = Ts / hotV - K0;
    return { t: this.t, head, foot, top, mean: T, rh: rhOf(T, q / hotV), fog: fg * MW * this.dx ** 3, rock: this.rockT - K0, power: this.power, kWh: this.usedJ / 3.6e6, gradient: (head.T - foot.T) / 1.35, door: this.doorOpen, water: this.water }; }
}
function atobLocal(s) { if (typeof atob === 'function') return atob(s); return Buffer.from(s, 'base64').toString('binary'); }
const API = { Room, PLACES, ROUTINE, MAT, nOf, qOf, rhOf, LOYLY };
if (nodeish) module.exports = API; else root.Sauna = API;
})(typeof self !== 'undefined' ? self : this);
