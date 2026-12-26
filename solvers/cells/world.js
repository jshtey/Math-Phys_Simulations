/* The drop: cells with genes (genome.js) living by the laws in physics.js. It runs without the page, in Node or in a worker.
   Every cell is followed one by one. Nothing here scores a cell, names a kind of life, or knows what ought to evolve.
   What the page calls a hunter or a light-catcher is worked out from the flows after they happen (income). */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const G = node ? require('./genome.js') : root.CellGenome, F = node ? require('./physics.js') : root.CellPhysics, { Random } = node ? require('./random.js') : root.CellRandom;
  const { P, DAY } = F, { S, A, NS, NA } = G, PI = Math.PI;
  const CAP = 9000, SLOTS = 6;                 // CHOSEN: most cells at once (only the computer's limit; world.full counts divisions it stopped), and most neighbors that one cell can stick to
  const SRC = ['light', 'food', 'dead', 'cells'];

  function World(o) {
    o = Object.assign({ seed: 1, light: 100, feed: 10, sticky: 1, temp: 20, start: 200, minerals: 10, soup: 20, eat: true, neutral: false, rates: null, max: CAP, dt: P.DT, mix: P.MIX, death: 1, form: true }, o);
    const rnd = Random(o.seed), geo = F.geometry(P.R, P.H), VOL = geo.boxes * geo.vol, NB = geo.n;
    const MM = 12e-6, MMN = 14e-6;             // pg/um^3 in 1 mM of carbon, of nitrogen
    const can = G.ACTIONS.map((n, a) => a !== A.attack || o.eat);
    const f64 = n => new Float64Array(n), N = CAP;
    // One row for each cell. Slots are used again after a death.
    const c = { x: f64(N), y: f64(N), z: f64(N), px: f64(N), py: f64(N), pz: f64(N), p: f64(N), q: f64(N), fs: f64(N), fk: f64(N), fd: f64(N), B: f64(N), R: f64(N), n: f64(N), gut: f64(N), gutN: f64(N), r: f64(N), V: f64(N), v: f64(N), fall: f64(N), sig: f64(N), sig2: f64(N), touch: f64(N), scr: f64(N), g: new Int32Array(N), gen: new Int32Array(N), born: f64(N), alive: new Uint8Array(N), id: f64(N), body: new Int32Array(N), clan: new Int32Array(N), nb: new Int32Array(N * SLOTS).fill(-1), nbN: new Uint8Array(N), phi: f64(N * NA), grow: f64(N), inc: f64(N * 4), bin: new Int32Array(N) };
    let list = [], gone = [], free = Array.from({ length: N }, (_, i) => N - 1 - i), nextId = 1;
    const typeOf = new Array(N).fill(null);      // the genome of each cell
    const types = new Map(), kinds = new Map(); let nextType = 1, nextKind = 1;
    const W = { o, c, geo, types, kinds, t: 0, step: 0, full: 0, births: 0, deaths: { accident: 0, hunger: 0, eaten: 0 }, coal: 0, mutIn: 0 };
    const food = F.Field(P.D_FOOD, o.soup * MM, geo), min = F.Field(P.D_MIN, o.minerals * MMN, geo), dead = F.Field(0, 0, geo);
    W.food = food; W.min = min; W.dead = dead; W.addType = addType; W.retype = (i, t) => { release(i); hold(i, t); };
    // Ledger, pg C. Light and heat are counted as the carbon that would hold the same energy.
    const L = W.ledger = { fed: 0, fixed: 0, burned: 0, lightIn: 0, lightCaught: 0 };
    const flow = W.flow = f64(4);              // carbon gained by cells this step from light, food, dead matter, other cells

    // ---- Kinds of genome
    function addType(genes, parent, made, lab) {
      const mask = G.mask(genes), id = nextType++, up = parent ? types.get(parent) : null;
      const t = { id, parent: parent || 0, genes, count: G.count(genes), n: 0, mask, muts: up ? up.muts + made : 0, kind: 0 };
      if (up && up.mask === mask) t.kind = up.kind;
      else { t.kind = nextKind++; kinds.set(t.kind, { id: t.kind, parent: up ? up.kind : 0, mask, genes: Array.from(genes), born: W.t, end: 0, n: 0, peak: 0, kids: 0, lab: lab || (up && kinds.has(up.kind) && kinds.get(up.kind).lab) || 0, root: !!lab }); if (up && kinds.has(up.kind)) kinds.get(up.kind).kids++; }
      types.set(id, t); return t;
    }
    function hold(i, t) { c.g[i] = t.id; typeOf[i] = t; t.n++; const k = kinds.get(t.kind); k.n++; if (k.n > k.peak) { k.peak = k.n; k.genes = Array.from(t.genes); } }
    function release(i) { const t = typeOf[i], k = kinds.get(t.kind); t.n--; if (!t.n) types.delete(t.id); if (!--k.n) { k.end = W.t; prune(k); } }
    // Forget dead ends that never became common, so that the tree stays small.
    function prune(k) { while (k && !k.n && !k.kids && k.peak < 30 && !k.root) { kinds.delete(k.id); const p = kinds.get(k.parent); if (!p) break; p.kids--; k = p; } }

    function shape(i) { c.V[i] = c.B[i] / P.CARBON; c.r[i] = Math.cbrt(3 * c.V[i] / (4 * PI)); }
    function spawn(x, y, z, B, R, n, type) {
      const i = free.pop(); c.alive[i] = 1; c.x[i] = c.px[i] = x; c.y[i] = c.py[i] = y; c.z[i] = c.pz[i] = z; c.p[i] = c.q[i] = c.fs[i] = c.fk[i] = c.fd[i] = 1; sec[i] = 0; c.B[i] = B; c.R[i] = R; c.n[i] = n; c.gut[i] = c.gutN[i] = 0; c.v[i] = c.sig[i] = c.touch[i] = 0; c.scr[i] = 1; c.nbN[i] = 0; c.gen[i] = 0; c.born[i] = W.t; c.id[i] = nextId++; c.body[i] = i; c.clan[i] = c.id[i];      // clan: which founder it descends from
      for (let q = 0; q < 4; q++) c.inc[i * 4 + q] = 0; for (let a = 0; a < NA; a++) c.phi[i * NA + a] = 0;
      shape(i); hold(i, type); list.push(i); return i;
    }
    // ---- Sticking
    const nb = c.nb, nbN = c.nbN;
    function bond(i, j) { nb[i * SLOTS + nbN[i]++] = j; nb[j * SLOTS + nbN[j]++] = i; }
    const stuckTo = (i, j) => { for (let k = 0; k < nbN[i]; k++) if (nb[i * SLOTS + k] === j) return true; return false; };
    function cut1(i, j) { const q = i * SLOTS; for (let k = 0; k < nbN[i]; k++) if (nb[q + k] === j) { nb[q + k] = nb[q + --nbN[i]]; return; } }
    function cut(i, j) { cut1(i, j); cut1(j, i); }
    // Why a cell ended: its matter goes back to the drop, unless a hunter took it.
    function die(i, why, eaten) {
      W.deaths[why]++; const b = c.bin[i], v = geo.vol;
      while (nbN[i]) cut(i, nb[i * SLOTS]);
      if (!eaten) { dead.c[b] += (c.B[i] + c.gut[i]) / v; food.c[b] += c.R[i] / v; min.c[b] += (c.n[i] + c.gutN[i] - c.gut[i] / P.CN) / v; }
      release(i); c.alive[i] = 0; gone.push(i);
    }

    // ---- Working arrays
    const I0 = f64(NB), sigma = f64(NB), qLight = f64(NB), head = new Int32Array(NB + 1), order = new Int32Array(N), lev = f64(NA), sensed = f64(NS), turnv = f64(NS), turns = f64(N * NS), kF = f64(N), kN = f64(N), kD = f64(N), sec = f64(N), gx = f64(3), gy = f64(3), seen = new Uint8Array(N), group = new Int32Array(N);
    const founder = o.ancestor ? new Float64Array(o.ancestor) : G.ANCESTOR(), founderT = { genes: founder, count: G.count(founder) };
    let phys = null;
    function setPhysics() {
      const T = o.temp + 273.15, eta = F.viscosity(T) * o.sticky;
      phys = { T, eta, wm: F.warm(0.65, T), wp: F.warm(0.32, T), Df: F.diffusion(P.D_FOOD, T, eta), Dn: F.diffusion(P.D_MIN, T, eta), brown: F.KB * T / (6 * PI * eta * 1e-6) * 1e12,
        lightC: o.light * 1e-6 * 12 / P.PHOTONS,       // pg C that light could fix, each s and um^2 (1 g/m^2 is 1 pg/um^2)
        mix: o.mix };
      W.phys = phys;
    }
    W.set = v => { Object.assign(o, v); setPhysics(); };
    setPhysics();

    // Screening: near its neighbors a cell gets less by diffusion and feels less drag. LAW, first order: for spheres that share one steady field, 1 / (1 + sum of r / distance).
    const members = [];
    function findBodies() {
      members.length = 0;
      for (const i of list) seen[i] = 0;
      for (const i of list) {
        if (seen[i]) continue; seen[i] = 1; c.body[i] = i;
        if (!nbN[i]) { c.scr[i] = 1; continue; }
        const m = [i]; for (let h = 0; h < m.length; h++) { const j = m[h]; for (let k = 0; k < nbN[j]; k++) { const q = nb[j * SLOTS + k]; if (!seen[q]) { seen[q] = 1; c.body[q] = i; m.push(q); } } }
        members.push(m);
      }
      for (const m of members) if (m.length < 60 || W.step % 6 === 0) for (const i of m) { let s = 0; for (const j of m) if (j !== i) { const dx = c.x[i] - c.x[j], dy = c.y[i] - c.y[j], dz = c.z[i] - c.z[j]; s += c.r[j] / Math.max(c.r[i] + c.r[j], Math.sqrt(dx * dx + dy * dy + dz * dz)); } c.scr[i] = 1 / (1 + s); }
    }

    function binCells() {
      head.fill(0); for (const i of list) { c.bin[i] = geo.box(c.x[i], c.y[i], c.z[i]); head[c.bin[i] + 1]++; }
      for (let b = 0; b < NB; b++) head[b + 1] += head[b];
      const at = binCells.at || (binCells.at = new Int32Array(NB)); for (let b = 0; b < NB; b++) at[b] = head[b];
      for (const i of list) order[at[c.bin[i]]++] = i;
    }

    // Light comes straight down and fades by what cells absorb on the way (Beer-Lambert). Gives each box the light at its top and what is absorbed for each um^2 of shadow.
    function shine(dt) {
      const top = phys.lightC, area = geo.h * geo.h, col = geo.lines.y, W1 = geo.W;
      for (let k = 0; k < col.length; k += 2) {
        let I = top;
        for (let b = col[k] + (col[k + 1] - 1) * W1; b >= col[k]; b -= W1) { const s = sigma[b]; I0[b] = I; const got = I * (1 - Math.exp(-s / area)); qLight[b] = s > 0 ? got * area / s : I; I -= got; }
        L.lightIn += top * area * dt;
      }
    }
    // Slope of f at box b along x (0), height (1) or z (2), with no slope through the edge
    const STEP = [1, geo.W, geo.W * geo.Hn], place = [0, 0, 0];
    const grad = (f, b, dir) => { place[0] = b % geo.W; place[2] = Math.floor(b / STEP[2]); place[1] = (b % STEP[2] - place[0]) / geo.W; const d = STEP[dir], k = place[dir], lo = k > 0 && geo.inside[b - d], hi = k < (dir === 1 ? geo.Hn : geo.W) - 1 && geo.inside[b + d], m = f(b), p = lo ? f(b - d) : m, q = hi ? f(b + d) : m; return m > 0 && (lo || hi) ? (q - p) / (m * geo.h * ((lo ? 1 : 0) + (hi ? 1 : 0))) : 0; };

    W.tick = function () {
      const dt = o.dt, p = phys, v = geo.vol, foodC = food.c, minC = min.c, deadC = dead.c;
      list = list.filter(i => c.alive[i]); W.list = list; W.pop = list.length;
      flow.fill(0);
      findBodies(); binCells();

      // 1. Sense and decide
      sigma.fill(0); // light sensed is that of the last step's shade, one step old
      food.sink.fill(0); min.sink.fill(0); dead.sink.fill(0);
      const halfLight = 50e-6 * 12 / P.PHOTONS;      // 50 micromol/m^2/s in the unit of I0: CHOSEN half point of the light sense
      const fade = 1 - dt / (2 * DAY);        // income is remembered for about two days
      for (const i of list) {
        const b = c.bin[i], t = o.neutral ? founderT : typeOf[i], r = c.r[i], V = c.V[i], B = c.B[i], q = i * NA;
        let sg = 0; for (let k = 0; k < nbN[i]; k++) sg += c.sig[nb[i * SLOTS + k]];
        const dens = (head[b + 1] - head[b] - 1) / v, near = 4 / 3 * PI * (2 * r + 1) * (2 * r + 1) * (2 * r + 1) * dens + nbN[i];      // cells expected within 1 um, plus those stuck to me
        sensed[0] = I0[b] / (I0[b] + halfLight); sensed[1] = foodC[b] / (foodC[b] + 1e-6); sensed[2] = deadC[b] / (deadC[b] + P.HALF_DEAD);
        sensed[3] = near / (near + 2); sensed[4] = nbN[i] ? sg / nbN[i] : 0; sensed[5] = c.R[i] / (c.R[i] + 0.25 * B); sensed[6] = Math.min(1, Math.log(Math.max(1, r)) / Math.log(20));
        G.express(t.genes, sensed, lev, turnv);
        // Shares of the cell's protein: all jobs and growth share one budget (LAW: they sum to 1. The sharing of growth with the rest is the measured growth law of Scott and others 2010)
        lev[A.divide] = c.grow[i] = lev[A.divide]; const minor = P.MINOR;
        const carry = P.CARRY * t.count;
        const sum = 1 + lev[A.catch] + lev[A.uptake] + lev[A.digest] + lev[A.attack] + lev[A.stick] + lev[A.swim] + minor * (lev[A.divide] + lev[A.turn] + lev[A.send] + lev[A.long] + lev[A.flat]) + carry;
        for (let a = 0; a < NA; a++) c.phi[q + a] = lev[a] / sum;
        c.phi[q + A.divide] = lev[A.divide]; c.phi[q + A.turn] = lev[A.turn]; c.sig2[i] = lev[A.send] / (1 + lev[A.send]);
        // Its form follows at once (SIMPLE). Surface beyond a ball's needs wall, which takes room from the working machines
        const fp = c.p[i] = F.stretch(lev[A.long]), fq = c.q[i] = F.stretch(lev[A.flat]); if (o.form) F.form(fp, fq, shape3); else shape3[0] = shape3[1] = shape3[2] = 1; c.fs[i] = shape3[0]; c.fk[i] = shape3[1]; c.fd[i] = shape3[2];
        const area = 4 * PI * r * r * shape3[0], wall = P.WALL * (area - 4 * PI * r * r);
        const core = Math.max(0, 1 - (P.CORE + P.GENE_ROOM * t.count + wall) / V);              // room left for working machines
        c.grow[i] = core / sum; sec[i] = core; c.touch[i] = near;
        for (let s = 0; s < NS; s++) turns[i * NS + s] = turnv[s];
        const s4 = 4 * PI * r * c.fk[i] * c.scr[i];
        const fC = c.phi[q + A.uptake] * core, wantC = Math.max(0, 1 - c.R[i] / (P.STORE * B)), wantN = Math.max(0, 1 - c.n[i] / (0.5 * B / P.CN));
        kF[i] = kN[i] = kD[i] = 0;
        if (fC > 0) {
          const Vm = P.PUMP * area * fC * p.wm, sf = c.v[i] > 0 ? F.stirred(c.v[i] * r / p.Df) : 1, sn = c.v[i] > 0 ? F.stirred(c.v[i] * r / p.Dn) : 1;
          if (foodC[b] > 0) kF[i] = F.uptake(foodC[b], s4 * p.Df * sf, Vm * wantC, P.HALF) / foodC[b]; else kF[i] = 0;
          if (minC[b] > 0) kN[i] = F.uptake(minC[b], s4 * p.Dn * sn, Vm * wantN / P.CN, P.HALF / P.CN) / minC[b];
          food.sink[b] += kF[i] / v; min.sink[b] += kN[i] / v;
        }
        const fD = c.phi[q + A.digest] * core;
        if (fD > 0) { kD[i] = P.ENZYME * area * fD * p.wm * c.scr[i] / (deadC[b] + P.HALF_DEAD); dead.sink[b] += kD[i] / v; }
        const pig = c.phi[q + A.catch] * core;
        const u4 = i * 4; c.inc[u4] *= fade; c.inc[u4 + 1] *= fade; c.inc[u4 + 2] *= fade; c.inc[u4 + 3] *= fade;
        lit[i] = pig > 0 ? area / 4 * F.caught(P.PIGMENT * pig * 2 * r / shape3[0]) : 0;      // LAW (Cauchy): the average shadow of a rounded body is a quarter of its surface. SIMPLE: pigment then acts as in a ball with the same mean path of light, 4 V / S sigma[b] += lit[i];
      }
      shine(dt);

      // 2. Food, minerals and dead matter spread, sink and are taken up, all in one implicit step
      // Broth around the drop trades food with it, so food stops rising once the drop is as rich as the broth. feed is the most that comes in, mM of carbon a day.
      const trade = P.TRADE * dt, broth = o.feed * MM / (P.TRADE * DAY); for (let b = 0; b < NB; b++) if (geo.inside[b]) { const q = trade * (broth - foodC[b]); foodC[b] += q; L.fed += q * v; }
      const rot = P.ROT * p.wm * dt; for (let b = 0; b < NB; b++) { const q = deadC[b] * rot; deadC[b] -= q; foodC[b] += q; minC[b] += q / P.CN; }
      food.step(dt, p.Df + p.mix, 0); min.step(dt, p.Dn + p.mix, 0); dead.step(dt, p.mix, P.DEAD_SINK / o.sticky);

      // 3. Live, grow, divide or die
      for (const i of list) { c.sig[i] = c.sig2[i]; }
      const m0 = list.length, first = Math.floor(rnd() * m0);
      for (let z = 0; z < m0; z++) {
        const i = list[(z + first) % m0]; if (!c.alive[i]) continue;
        const b = c.bin[i], q = i * NA, B = c.B[i], phi = c.phi, ngenes = (o.neutral ? founderT : typeOf[i]).count;
        let R = c.R[i], n = c.n[i], burn = 0;
        const gF = kF[i] * dt * food.seen[b]; R += gF; n += kN[i] * dt * min.seen[b];
        const freed = kD[i] * dt * dead.seen[b]; let gD = 0;
        if (freed > 0) { const mine = c.r[i] / (c.r[i] + P.REACH); gD = freed * mine; R += gD; n += gD / P.CN; foodC[b] += freed * (1 - mine) / v; minC[b] += freed * (1 - mine) / P.CN / v; }   // LAW: a molecule let go at distance a from the center of a ball meets it with chance r / a
        let gL = 0;
        if (lit[i] > 0) { const got = qLight[b] * lit[i] * dt, top = P.FIX * phi[q + A.catch] * sec[i] * B * p.wp * dt * Math.max(0, 1 - R / (P.STORE * B)); gL = top > 0 ? got * top / (got + top) : 0; L.lightCaught += got; L.fixed += gL; R += gL; }
        let gG = 0;
        if (c.gut[i] > 0) {
          const eat = Math.min(c.gut[i], P.GUT_SPEED * phi[q + A.attack] * sec[i] * B * p.wm * dt), part = eat / c.gut[i], nn = c.gutN[i] * part;
          c.gut[i] -= eat; c.gutN[i] -= nn; gG = eat * P.KEPT; R += gG;
          const waste = eat - gG, wn = Math.min(nn, waste / P.CN); dead.c[b] += wn * P.CN / v; foodC[b] += (waste - wn * P.CN) / v; n += nn - wn;
        }
        flow[0] += gL; flow[1] += gF; flow[2] += gD; flow[3] += gG; const u = i * 4; c.inc[u] += gL; c.inc[u + 1] += gF; c.inc[u + 2] += gD; c.inc[u + 3] += gG;
        // Costs: rest, keeping machines running, swimming
        const rest = P.REST * P.WET * c.V[i] / P.ENERGY * (1 + P.CARRY_REST * ngenes) * p.wm;
        burn = (rest + P.KEEP * (1 - c.grow[i] / Math.max(1e-9, sec[i])) * B * p.wm + swimC[i]) * dt; swimC[i] = 0;
        // Growth needs builders, sugar and minerals
        const want = P.GROW * c.grow[i] * B * p.wm * dt * (R / (R + 0.1 * B)); let g = Math.min(want, Math.max(0, R - burn) * P.YIELD, n * P.CN); if (g < 0) g = 0;
        R -= g / P.YIELD; burn += 0; L.burned += g * (1 / P.YIELD - 1); n -= g / P.CN;
        let B2 = B + g;
        if (R >= burn) R -= burn; else { const short = burn - R; R = 0; B2 -= short; n += short / P.CN; }               // hungry cells burn themselves
        L.burned += burn;
        // What does not fit leaks out
        const Rm = P.STORE * B2, nm = 0.5 * B2 / P.CN; if (R > Rm) { foodC[b] += (R - Rm) / v; R = Rm; } if (n > nm) { minC[b] += (n - nm) / v; n = nm; }
        c.B[i] = B2; c.R[i] = R; c.n[i] = n; shape(i);
        const least = 1.2 * P.CORE + P.GENE_ROOM * ngenes;
        if (c.V[i] < least) { die(i, 'hunger'); continue; }
        if (rnd() < P.DEATH * o.death * dt) { die(i, 'accident'); continue; }
        if (phi[q + A.divide] > 0.5 && c.V[i] > 2.4 * least) divide(i);
      }
      // 4. Stuck cells share sugar and minerals, and bonds break
      for (const m of members) for (const i of m) {
        if (!c.alive[i]) continue;
        for (let k = nbN[i] - 1; k >= 0; k--) {
          const j = nb[i * SLOTS + k]; if (j < i || k >= nbN[i]) continue;
          const f = P.SHARE * dt * c.B[i] * c.B[j] / (c.B[i] + c.B[j]), dR = f * (c.R[i] / c.B[i] - c.R[j] / c.B[j]), dn = f * (c.n[i] / c.B[i] - c.n[j] / c.B[j]);
          c.R[i] -= dR; c.R[j] += dR; c.n[i] -= dn; c.n[j] += dn;
          const glue = 0.5 * (c.phi[i * NA + A.stick] + c.phi[j * NA + A.stick]);
          if (rnd() < 1 - Math.exp(-dt * P.LOOSE * Math.exp(-glue / P.GLUE))) cut(i, j);
        }
      }
      move(dt);
      if (o.eat) hunt(dt);
      W.t += dt; W.step++;
      list = list.filter(i => c.alive[i]); while (gone.length) free.push(gone.pop());
      W.list = list; W.pop = list.length;       // a slot is used again only after the step
    };
    const rs = o.rates || G.RATES, rateSum = rs.tweak + rs.copy + rs.lose + rs.sense + rs.action;     // mutIn: mutations that neutral theory expects to see in every cell; coal: chance that two cells' lines have met. Both only for the drift test
    const lit = f64(N), swimC = f64(N), shape3 = f64(3);

    function divide(i) {
      if (list.length >= o.max || !free.length) { W.full++; return; }
      const t = typeOf[i], mu = G.mutate(t.genes, rnd, o.rates, can), child = mu.made ? addType(mu.genes, t.id, mu.made) : t;
      const a = rnd() * 2 * PI, up = 2 * rnd() - 1, flat = Math.sqrt(1 - up * up), h = 0.5;      // the daughter comes off in any direction
      const j = spawn(c.x[i], c.y[i], c.z[i], c.B[i] * h, c.R[i] * h, c.n[i] * h, child);
      const n = list.length - 1; W.births++; W.mutIn += rateSum * t.count / (n + 1); W.coal += 2 / (n * (n + 1));
      c.B[i] *= h; c.R[i] *= h; c.n[i] *= h; c.gut[j] = c.gut[i] *= h; c.gutN[j] = c.gutN[i] *= h; shape(i); shape(j);
      for (let q = 0; q < 4; q++) c.inc[j * 4 + q] = c.inc[i * 4 + q] *= h;
      for (let q = 0; q < NA; q++) c.phi[j * NA + q] = c.phi[i * NA + q]; sec[j] = sec[i]; c.p[j] = c.p[i]; c.q[j] = c.q[i]; c.fs[j] = c.fs[i]; c.fk[j] = c.fk[i]; c.fd[j] = c.fd[i];
      c.gen[j] = ++c.gen[i]; c.clan[j] = c.clan[i]; c.bin[j] = c.bin[i]; c.v[j] = c.v[i]; c.sig[j] = c.sig[i];
      const d = c.r[i] + c.r[j]; c.x[j] += Math.cos(a) * flat * d; c.y[j] += up * d; c.z[j] += Math.sin(a) * flat * d; c.px[j] = c.x[j]; c.py[j] = c.y[j]; c.pz[j] = c.z[j];
      for (let s = 0; s < NS; s++) turns[j * NS + s] = turns[i * NS + s];
      // Daughters stay together only if they make glue and have the same genome. CHOSEN: a changed cell doesn't fit its mother's glue, so a body is always one genome.
      if (!mu.made && c.phi[i * NA + A.stick] > 0.001 && nbN[i] < SLOTS) bond(i, j);
    }

    // Where the pushes to turn point: up for light, up its gradient for food, dead matter and crowds, up for the inner senses.
    function aim(i, vel, out) {
      const b = c.bin[i], T = i * NS, run = vel * P.RUN; let bx = 0, by = turns[T] + turns[T + 4] + turns[T + 5] + turns[T + 6], bz = 0;
      const follow = (w, f) => { w *= run; bx += w * grad(f, b, 0); by += w * grad(f, b, 1); bz += w * grad(f, b, 2); };
      if (turns[T + 1]) follow(turns[T + 1], k => food.c[k]);
      if (turns[T + 2]) follow(turns[T + 2], k => dead.c[k]);
      if (turns[T + 3]) follow(turns[T + 3], k => head[k + 1] - head[k] + 0.5);
      const m = Math.sqrt(bx * bx + by * by + bz * bz), k = m > 1e-9 ? Math.tanh(m) / m : 0; out[0] = bx * k; out[1] = by * k; out[2] = bz * k;
    }
    const dirv = f64(3);
    // Drift and random motion inside the half ball, one direction after the other, each between the two walls it meets there
    function drift(x, y, z, vx, vy, vz, D, dt, out) {
      const R = P.R, R2 = R * R; y = Math.min(Math.max(y, 0), R); let w = Math.sqrt(R2 - y * y); const l = Math.sqrt(x * x + z * z); if (l > w) { x *= w / l; z *= w / l; }
      w = Math.sqrt(Math.max(0, R2 - y * y - z * z)); x = F.wander(Math.min(2 * w, Math.max(0, x + w)), vx, D, 2 * w, dt, rnd) - w;
      w = Math.sqrt(Math.max(0, R2 - y * y - x * x)); z = F.wander(Math.min(2 * w, Math.max(0, z + w)), vz, D, 2 * w, dt, rnd) - w;
      const h = Math.sqrt(Math.max(0, R2 - x * x - z * z)); y = F.wander(Math.min(y, h), vy, D, h, dt, rnd); out[0] = x; out[1] = y; out[2] = z;
    }
    function thrust(i) { return P.THRUST * 4 * PI * c.r[i] * c.r[i] * c.fs[i] * c.phi[i * NA + A.swim] * sec[i]; }
    function move(dt) {
      const p = phys;
      for (const i of list) {
        if (!c.alive[i]) continue; c.px[i] = c.x[i]; c.py[i] = c.y[i]; c.pz[i] = c.z[i];
        if (nbN[i]) continue;
        const r = c.r[i], fo = thrust(i), rk = r * c.fk[i], vel = fo > 0 ? F.speed(p.eta, r * c.fd[i], fo) : 0; const fall = c.fall[i] = F.speed(p.eta, rk, F.weight(c.V[i])); let vx = 0, vy = -fall, vz = 0, D = p.mix + p.brown / rk;      // it swims along its longest axis, and sinks and tumbles in every direction alike
        c.v[i] = vel; swimC[i] = fo * vel * 1e-6 / P.SWIM_EFF / P.ENERGY;
        if (vel > 0) { aim(i, vel, dirv); vx += vel * dirv[0]; vy += vel * dirv[1]; vz += vel * dirv[2]; D += vel * vel * P.RUN / 3 * (1 - dirv[0] * dirv[0] - dirv[1] * dirv[1] - dirv[2] * dirv[2]); }
        drift(c.x[i], c.y[i], c.z[i], vx, vy, vz, D, dt, dirv); c.x[i] = dirv[0]; c.y[i] = dirv[1]; c.z[i] = dirv[2];
      }
      // Bodies move as one. All swimmers in a body push the same way (SIMPLE).
      for (const i of list) seen[i] = 0;
      for (const i0 of list) {
        if (!c.alive[i0] || !nbN[i0] || seen[i0]) continue;
        const m = [i0]; seen[i0] = 1; for (let h = 0; h < m.length; h++) for (let k = 0; k < nbN[m[h]]; k++) { const q = nb[m[h] * SLOTS + k]; if (!seen[q]) { seen[q] = 1; m.push(q); } }
        relax(m);
        let X = 0, Y = 0, Z = 0, fo = 0, Vt = 0, Rh = 0, ax = 0, ay = 0, az = 0; for (const i of m) { X += c.x[i]; Y += c.y[i]; Z += c.z[i]; fo += thrust(i); Vt += c.V[i]; Rh += c.r[i] * c.fk[i] * c.scr[i]; }
        X /= m.length; Y /= m.length; Z /= m.length; Rh = Math.max(Rh, Math.cbrt(3 * Vt / (4 * PI)));
        const vel = fo > 0 ? F.speed(p.eta, Rh, fo) : 0; const vy0 = -F.speed(p.eta, Rh, F.weight(Vt)); let vx = 0, vy = vy0, vz = 0, D = p.mix + p.brown / Rh;
        if (vel > 0) for (const i of m) { const ti = thrust(i); if (ti > 0) { aim(i, vel, dirv); ax += dirv[0] * ti / fo; ay += dirv[1] * ti / fo; az += dirv[2] * ti / fo; } }
        vx += vel * ax; vy += vel * ay; vz += vel * az; if (vel > 0) D += vel * vel * P.RUN / 3 * Math.max(0, 1 - ax * ax - ay * ay - az * az);
        for (const i of m) { swimC[i] = thrust(i) * vel * 1e-6 / P.SWIM_EFF / P.ENERGY; c.v[i] = vel; c.fall[i] = -vy0; }
        drift(X, Y, Z, vx, vy, vz, D, dt, dirv); const nx = dirv[0], ny = dirv[1], nz = dirv[2];
        for (const i of m) { c.x[i] += nx - X; c.y[i] += ny - Y; c.z[i] += nz - Z; }
      }
    }
    // Stuck cells settle side by side: bonds pull to touching, overlaps push apart. Only the layout; it carries no energy (SIMPLE: they sit as balls of their own volume, whatever their form).
    function relax(m) {
      const n = m.length, all = n <= 70 || W.step % 5 === 0;
      for (let it = 0; it < 3; it++) {
        for (const i of m) for (let k = 0; k < nbN[i]; k++) { const j = nb[i * SLOTS + k]; if (j > i) push(i, j, 0.5, true); }
        if (all) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) push(m[a], m[b], 0.5, false);
      }
      // Glue holds wherever two cells of a body touch, not only mother to daughter
      if (all) for (let a = 0; a < n; a++) { const i = m[a]; if (nbN[i] >= SLOTS || c.phi[i * NA + A.stick] <= 0.001) continue; for (let b = a + 1; b < n && nbN[i] < SLOTS; b++) { const j = m[b]; if (nbN[j] >= SLOTS || c.phi[j * NA + A.stick] <= 0.001) continue; const dx = c.x[i] - c.x[j], dy = c.y[i] - c.y[j], dz = c.z[i] - c.z[j], d = 1.03 * (c.r[i] + c.r[j]); if (dx * dx + dy * dy + dz * dz < d * d && !stuckTo(i, j)) bond(i, j); } }
    }
    function push(i, j, f, pull) {
      let dx = c.x[j] - c.x[i], dy = c.y[j] - c.y[i], dz = c.z[j] - c.z[i]; const need = 0.95 * (c.r[i] + c.r[j]), d2 = dx * dx + dy * dy + dz * dz; if (!pull && d2 >= need * need) return;
      let d = Math.sqrt(d2); if (d < 1e-6) { dx = rnd() - 0.5; dy = rnd() - 0.5; dz = rnd() - 0.5; d = Math.hypot(dx, dy, dz); } const s = f * (d - need) / d * 0.9; c.x[i] += dx * s; c.y[i] += dy * s; c.z[i] += dz * s; c.x[j] -= dx * s; c.y[j] -= dy * s; c.z[j] -= dz * s;
    }

    // 5. Hunting. How often cells meet is a law; what an attack does is chosen: what fits is swallowed whole, body and all, and what does not is drained.
    const TRIES = 3;
    function bodyOf(j) { const m = [j]; let h = 0; const mark = new Set(m); for (; h < m.length; h++) for (let k = 0; k < nbN[m[h]]; k++) { const q = nb[m[h] * SLOTS + k]; if (!mark.has(q)) { mark.add(q); m.push(q); } } return m; }
    function hunt(dt) {
      const p = phys;
      for (const i of list) {
        if (!c.alive[i]) continue; const f = c.phi[i * NA + A.attack] * sec[i]; if (f < 0.005) continue;
        for (let z = 0; z < TRIES; z++) {
          const room = P.GUT * c.B[i] - c.gut[i]; if (room < 0.05 * c.B[i]) break;
          const w = rnd(), b0 = geo.box(c.px[i] + w * (c.x[i] - c.px[i]) + (rnd() - 0.5) * 2 * geo.h, c.py[i] + w * (c.y[i] - c.py[i]) + (rnd() - 0.5) * 2 * geo.h, c.pz[i] + w * (c.z[i] - c.pz[i]) + (rnd() - 0.5) * 2 * geo.h);
          const m = head[b0 + 1] - head[b0]; if (!m) continue; const j = order[head[b0] + Math.floor(rnd() * m)];
          if (j === i || !c.alive[j]) continue;
          if (nbN[i] && nbN[j] && bodyOf(i).includes(j)) continue;                               // not the cells it is stuck to
          const rj = c.r[j], ri = c.r[i], kernel = F.meet(ri * Math.sqrt(c.fs[i]) + rj * Math.sqrt(c.fs[j]), c.v[i], c.v[j], c.fall[i] - c.fall[j], p.brown / (ri * c.fk[i]) + p.brown / (rj * c.fk[j])) * c.scr[i] * c.scr[j];
          if (rnd() > kernel * dt * m / geo.vol / TRIES) continue;
          const whole = nbN[j] ? bodyOf(j) : [j]; let Vt = 0, mass = 0; for (const q of whole) { Vt += c.V[q]; mass += c.B[q] + c.R[q] + c.gut[q]; }
          if (rnd() > f / (f + P.CATCH_HALF) * F.grasp(Math.cbrt(Vt / c.V[i]))) continue;
          if (Vt <= P.FIT * P.FIT * P.FIT * c.V[i] && mass <= room * 1.5) {
            for (const q of whole) { c.gut[i] += c.B[q] + c.R[q] + c.gut[q]; c.gutN[i] += c.B[q] / P.CN + c.n[q] + c.gutN[q]; die(q, 'eaten', true); }
          } else {
            const bite = Math.min(room, P.DRAIN * PI * ri * ri * f * p.wm * dt, 0.5 * c.B[j]), part = bite / (c.B[j] + c.R[j]);
            const dB = c.B[j] * part, dR = c.R[j] * part, dn = c.n[j] * part; c.B[j] -= dB; c.R[j] -= dR; c.n[j] -= dn; c.gut[i] += dB + dR; c.gutN[i] += dB / P.CN + dn; shape(j); W.bites = (W.bites || 0) + 1;
          }
        }
      }
    }

    // ---- Books
    W.carbon = () => { let s = food.total() + dead.total(); for (const i of list) s += c.B[i] + c.R[i] + c.gut[i]; return s; };
    W.nitrogen = () => { let s = min.total() + dead.total() / P.CN; for (const i of list) s += c.B[i] / P.CN + c.n[i] + c.gutN[i]; return s; };
    W.audit = () => ({ carbon: W.carbon() - (W.C0 + L.fed + L.fixed - L.burned), nitrogen: W.nitrogen() - W.N0, C: W.carbon(), N: W.nitrogen() });

    // ---- What the page and the experiments count. None of it goes back into the drop.
    W.count = function () {
      let longs = 0, flats = 0, lp = 0, lq = 0, genes = 0, gen = 0, muts = 0, stuck = 0, stuck4 = 0, r = 0, hunters = 0, act = f64(NA); const lives = [0, 0, 0, 0], n = list.length || 1, sizes = new Map();
      for (const i of list) {
        const t = typeOf[i]; genes += G.count(t.genes); gen += c.gen[i]; muts += t.muts; r += c.r[i]; lp += Math.log(c.p[i]); lq += Math.log(c.q[i]); if (c.p[i] >= 2) longs++; if (c.q[i] >= 2) flats++;
        const u = i * 4, s = c.inc[u] + c.inc[u + 1] + c.inc[u + 2] + c.inc[u + 3]; if (s > 0) { let k = 0; for (let q = 1; q < 4; q++) if (c.inc[u + q] > c.inc[u + k]) k = q; lives[k]++; }
        for (let a = 0; a < NA; a++) if (t.mask >> a & 1) act[a]++;
      }
      findBodies(); let bodies = 0, single = 0, big = 0, jobs = 0, jobCells = 0, worst = 0;
      for (const i of list) if (!nbN[i]) single++;
      for (const m of members) { bodies++; big = Math.max(big, m.length); stuck += m.length; if (m.length >= 4) { stuck4 += m.length; const d = division(m); if (d > worst) worst = d; if (d > 0.2) { jobs++; jobCells += m.length; } } }
      const fs = flow[0] + flow[1] + flow[2] + flow[3] || 1;
      return { t: W.t, n: list.length, gen: gen / n, genes: genes / n, muts: muts / n, r: r / n, long: longs / n, flat: flats / n, p: Math.exp(lp / n), q: Math.exp(lq / n), perBody: list.length / (single + bodies || 1), big, stuck: stuck / n, stuck4: stuck4 / n, jobs, jobCells: jobCells / n, split: worst, flow: Array.from(flow, x => x / fs), carbon: fs / o.dt * DAY, lives: lives.map(x => x / n), act: Array.from(act, x => x / n), kinds: [...kinds.values()].filter(k => k.n >= 10).length, types: types.size, food: food.total() / VOL / MM, min: min.total() / VOL / MMN, dead: dead.total() / VOL / MM };
    };
    /* Division of labor in one body: how far, on average, a cell's share of protein for each job is from its body's mean (total variation distance, 0 to 1). */
    function division(m) {
      const jobs = [A.catch, A.uptake, A.digest, A.attack, A.swim], mean = f64(6), v = m.map(i => { const q = jobs.map(a => c.phi[i * NA + a]); let s = 0; for (const x of q) s += x; q.push(1 - s > 0 ? 1 - s : 0); return q; });
      for (const q of v) for (let k = 0; k < 6; k++) mean[k] += q[k] / m.length;
      let d = 0; for (const q of v) for (let k = 0; k < 6; k++) d += Math.abs(q[k] - mean[k]) / 2; return d / m.length;
    }
    W.division = division; W.members = () => members; W.bodyOf = bodyOf; W.SRC = SRC;

    // ---- The lab: cells designed by a person are put in from outside. From then on nothing here tells them from other cells. Their matter is counted as brought in.
    // A place anywhere in the drop, or within some distance of a spot
    function spot(near, wide) {
      for (let k = 0; k < 400; k++) { const h = near ? wide : P.R, x = (near ? near.x : 0) + h * (2 * rnd() - 1), y = near ? near.y + h * (2 * rnd() - 1) : h * rnd(), z = (near ? near.z : 0) + h * (2 * rnd() - 1); if (y >= 0 && x * x + y * y + z * z < P.R * P.R && (!near || (x - near.x) ** 2 + (y - near.y) ** 2 + (z - near.z) ** 2 < h * h)) return [x, y, z]; }
      return [0, P.R / 2, 0];
    }
    W.labs = []; W.I0 = I0;
    W.release = function (genes, many, how) {
      how = how || {}; const t = addType(new Float64Array(genes), 0, 0, W.labs.length + 1), B0 = 80 * P.CARBON, room = Math.min(many, o.max - list.length, free.length), near = how.x !== undefined; let made = 0;
      for (; made < room; made++) {
        const q = spot(near ? how : null, 40);
        const B = B0 * (0.7 + 0.6 * rnd()); spawn(q[0], q[1], q[2], B, 0.3 * B0, 0.1 * B0 / P.CN, t); W.C0 += B + 0.3 * B0; W.N0 += B / P.CN + 0.1 * B0 / P.CN;
      }
      if (!made) { const k = kinds.get(t.kind); types.delete(t.id); kinds.delete(k.id); return null; }
      W.list = list; W.pop = list.length; binCells(); const lab = { id: W.labs.length + 1, name: String(how.name || 'Lab cell').slice(0, 24), genes: Array.from(genes), type: t.id, kind: t.kind, t: W.t, n: made }; W.labs.push(lab); return lab;
    };
    // What the living cells feel on average, for the lab's price list
    W.around = function () {
      const u = { light: 0, food: 0, dead: 0, near: 0 }; let n = 0; const add = b => { u.light += I0[b]; u.food += food.c[b]; u.dead += dead.c[b]; n++; };
      if (list.length) for (const i of list) { add(geo.box(c.x[i], c.y[i], c.z[i])); if (!nbN[i]) u.near += c.touch[i]; } else for (let b = 0; b < NB; b++) if (geo.inside[b]) add(b);
      for (const k in u) u[k] /= n; return u;
    };

    // ---- Save and load
    W.save = () => ({ v: 2, labs: W.labs, o: Object.assign({}, o), t: W.t, step: W.step, births: W.births, rnd: rnd.state(), ledger: Object.assign({}, L), C0: W.C0, N0: W.N0, next: [nextId, nextType, nextKind], I0: Array.from(I0),
      fields: [food, min, dead].map(f => Array.from(f.c)), types: [...types.values()].map(t => Object.assign({}, t, { genes: Array.from(t.genes) })), kinds: [...kinds.values()],
      cells: list.map(i => ['x', 'y', 'z', 'B', 'R', 'n', 'gut', 'gutN', 'v', 'sig', 'gen', 'born', 'id', 'g'].map(k => c[k][i]).concat(Array.from(c.inc.subarray(i * 4, i * 4 + 4)))), bonds: (() => { const at = new Map(list.map((i, k) => [i, k])), out = []; for (const i of list) for (let k = 0; k < nbN[i]; k++) { const j = nb[i * SLOTS + k]; if (j > i) out.push([at.get(i), at.get(j)]); } return out; })(),
      more: { slots: list.slice(), free: free.slice(), nb: list.map(i => Array.from(nb.subarray(i * SLOTS, i * SLOTS + nbN[i]))), cols: ROW.map(k => list.map(i => c[k][i])), swim: list.map(i => swimC[i]), sec: list.map(i => sec[i]), phi: list.map(i => Array.from(c.phi.subarray(i * NA, i * NA + NA))) } });   // what each cell felt in the last step, so that a loaded drop goes on exactly as the saved one would have
    const ROW = ['px', 'py', 'pz', 'p', 'q', 'fs', 'fk', 'fd', 'fall', 'sig2', 'touch', 'scr', 'grow', 'clan', 'body'];
    function load(s) {
      if (s.labs) W.labs = JSON.parse(JSON.stringify(s.labs));
      const more = s.more; if (more) free = more.free.concat(more.slots.slice().reverse());
      Object.assign(L, s.ledger); W.t = s.t; W.step = s.step; W.births = s.births; I0.set(s.I0); [food, min, dead].forEach((f, k) => f.c.set(s.fields[k]));
      for (const t of s.types) types.set(t.id, Object.assign({}, t, { genes: new Float64Array(t.genes), n: 0 })); for (const k of s.kinds) kinds.set(k.id, Object.assign({}, k, { n: 0 }));
      for (const q of s.cells) { const i = spawn(q[0], q[1], q[2], q[3], q[4], q[5], types.get(q[13])); c.gut[i] = q[6]; c.gutN[i] = q[7]; c.v[i] = q[8]; c.sig[i] = q[9]; c.gen[i] = q[10]; c.born[i] = q[11]; c.id[i] = q[12]; for (let k = 0; k < 4; k++) c.inc[i * 4 + k] = q[14 + k]; }
      if (!more) for (const [a, b] of s.bonds) bond(list[a], list[b]);
      else list.forEach((i, k) => { sec[i] = more.sec[k]; more.nb[k].forEach((j, q) => { nb[i * SLOTS + q] = j; }); nbN[i] = more.nb[k].length; ROW.forEach((name, q) => { c[name][i] = more.cols[q][k]; }); swimC[i] = more.swim[k]; c.phi.set(more.phi[k], i * NA); });
      [nextId, nextType, nextKind] = s.next; rnd.state(s.rnd); W.C0 = s.C0; W.N0 = s.N0; W.list = list; W.pop = list.length; binCells();
    }
    if (o.from) { const s = o.from; delete o.from; load(s); }
    else {
      const named = o.ancestor && o.lab, t = addType(founder, 0, 0, named ? 1 : 0), B = 80 * P.CARBON;      // lab: the name of a designed first cell
      if (named) W.labs.push({ id: 1, name: String(o.lab).slice(0, 24), genes: Array.from(founder), type: t.id, kind: t.kind, t: 0, n: o.start });
      for (let k = 0; k < o.start; k++) { const q = spot(null); spawn(q[0], q[1], q[2], B * (0.7 + 0.6 * rnd()), 0.3 * B, 0.1 * B / P.CN, t); }
      I0.fill(phys.lightC); W.list = list; W.pop = list.length; W.C0 = W.carbon(); W.N0 = W.nitrogen(); binCells();
    }
    return W;
  }
  const api = { World, CAP, SLOTS, SRC };
  if (node) module.exports = api; else root.CellWorld = api;
})(typeof self !== 'undefined' ? self : globalThis);
