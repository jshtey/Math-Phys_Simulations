/* Grows trees from genomes. One set of growth code for every tree: there is no kind of tree in here, only tips that follow their genes and wood that obeys physics.
   No page in here either. Needs genome.js, physics.js and random.js.

     const site = new Site({ world, trees: [{ genes, seed }] });   for (let y = 0; y < 40; y++) site.year();   site.trees[0]
   A year is: light and water -> carbon -> weight and wind -> four rounds of growth -> a new ring of wood -> what is dead falls.
   Lengths in m, masses in kg of dry matter, areas in m2. Numbers without a source here are CHOSEN and only set the size of one push. */
(function (root, make) { if (typeof module !== 'undefined' && module.exports) module.exports = make(require('./genome.js'), require('./physics.js'), require('./random.js')); else root.TreeGrow = make(root.TreeGenome, root.TreePhysics, root.TreeRandom); })(typeof self !== 'undefined' ? self : globalThis, function (Gen, P, Rnd) {
  'use strict';
  const { S, A, NS, NA, NSIG } = Gen, PI = Math.PI, ROUNDS = 4;       // rounds of growth in a year
  const STEP = 0.2, LEAF_AREA = 0.08, BLADE = 0.25, TURN = 0.35, COIL = 0.6, WOBBLE = 0.035, THIN = 0.0015, LEAST = 2e-5;   // CHOSEN: what a push of 1 does in one round: m, m2, m wide, radians; THIN: thinnest twig, m; LEAST: smallest leaf, m2 (a needle)
  const PIPE = 2.2e-4, RING = 2e-5;                                   // wood area for each leaf area. PIPE: typical Huber value of a twig (about 1 to 4 cm2 per m2). RING: a push of 1 renews that in about 11 years
  const SEND_FAR = 2, ROOTS = 0.25, SEEDS = 0.1, NUT = 0.05, WET_LEAF = 3.2, BLADE_MASS = 0.35, HEART = 15;    // m a sent signal goes before it fades to 1/e; shares of growth; kg in the seed; fresh over dry leaf; kg/m2 of a green blade; years until wood stops carrying water
  const FIELDS = ['p', 'x', 'y', 'z', 'dx', 'dy', 'dz', 'bx', 'by', 'bz', 'ux', 'uy', 'uz', 'len', 'area', 'sap', 'rho', 'leaf', 'leafAge', 'life', 'size', 'lma', 'flat', 'order', 'axis', 'born', 'far', 'mx', 'my', 'light', 'open', 'sent', 'strain', 'flower', 'idle', 'above', 'load', 'gain', 'many', 'span'];    // many: how many real twigs this piece stands for; span: how far apart they are, m
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; }, crossp = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /* Turns v about the vector w by |w| radians (Rodrigues). */
  function turn(v, wx, wy, wz) {
    const t = Math.hypot(wx, wy, wz); if (t < 1e-9) return v; const c = Math.cos(t), s = Math.sin(t) / t, k = (1 - c) / (t * t) * (wx * v[0] + wy * v[1] + wz * v[2]);
    return [v[0] * c + (wy * v[2] - wz * v[1]) * s + wx * k, v[1] * c + (wz * v[0] - wx * v[2]) * s + wy * k, v[2] * c + (wx * v[1] - wy * v[0]) * s + wz * k];
  }
  function toward(d, goal, angle) {                                   // turns d toward goal (or away) by at most the angle between them
    const ax = crossp(d, goal), s = Math.hypot(...ax), c = dot(d, goal); if (s < 1e-6) return d; const gap = Math.atan2(s, c), a = angle > 0 ? Math.min(angle, gap) : -Math.min(-angle, PI - gap); return unit(turn(d, ax[0] / s * a, ax[1] / s * a, ax[2] / s * a));
  }
  const inertia = (area, many) => area * area / (4 * PI * many);     // LAW: second moment of a round rod, and of a bundle of equal rods that slide freely past each other
  const sideways = d => { const h = Math.hypot(d[0], d[1]); return h > 0.02 ? [-d[1] / h, d[0] / h, 0] : null; };     // the level direction across a branch: gravity gives every branch a left and a right

  class Tree {
    constructor(o) {
      this.genes = o.genes instanceof Float64Array ? o.genes : Float64Array.from(o.genes); this.seed = o.seed ?? 1; this.rnd = Rnd.Random(this.seed); this.at = o.at || [0, 0]; this.cap = o.cap || 5000; this.tipCap = Math.floor(this.cap / 3);
      this.room = Math.min(256, this.cap); for (const f of FIELDS) this[f] = new Float64Array(this.room); this.sig = new Float32Array(this.room * NSIG);
      this.n = 0; this.age = 0; this.round = 0; this.pool = NUT; this.food = 1; this.alive = true; this.axes = 1; this.full = false; this.fell = []; this.seeds = 0; this.seedsYear = 0; this.log = { gain: 0, burn: 0, built: 0, roots: 0, seeds: 0, start: NUT };
      this.ringGenes = Gen.placesFor(this.genes, [A.thick, A.right]); this.out = new Float64Array(NA + NSIG); this.sensed = new Float64Array(NS + NSIG); this.sensed[S.always] = 1;
      this.node(-1, [0, 0, 1], [1, 0, 0], 0.03, 0, 0); this.area[0] = PI * 0.002 ** 2; this.sap[0] = this.area[0]; this.rho[0] = 400; this.leaf[0] = 0.02; this.life[0] = 4; this.size[0] = 0.004; this.lma[0] = P.leafMass(1, 0.004); this.light[0] = this.open[0] = 1;
      this.book = [{ id: 0, from: -1, round: 0, tilt: 1, z: 0, far: 0, made: 0, flower: 0, shed: 0, end: 0, equal: 0, arms: 1, order: 0 }]; this.tips = [this.tip(0, [0, 0, 1], [1, 0, 0], new Float64Array(NSIG), 0, 0)]; this.merges = 0;
    }
    tip(n, d, u, sig, order, axis) { return { n, d, u, sig, order, axis, age: 0, since: 0, phi: 0, idle: 0, dark: 0, send: 0, live: true, see: [0, 0, 1], many: 1, span: 0 }; }
    node(p, d, u, len, order, axis) {
      const i = this.n; if (i >= this.room) { this.room = Math.min(this.room * 2, this.cap + 8); for (const f of FIELDS) { const a = new Float64Array(this.room); a.set(this[f]); this[f] = a; } const s = new Float32Array(this.room * NSIG); s.set(this.sig); this.sig = s; }
      this.n++; for (const f of FIELDS) this[f][i] = 0; this.many[i] = 1;
      this.p[i] = p; this.dx[i] = this.bx[i] = d[0]; this.dy[i] = this.by[i] = d[1]; this.dz[i] = this.bz[i] = d[2]; this.ux[i] = u[0]; this.uy[i] = u[1]; this.uz[i] = u[2]; this.len[i] = len; this.order[i] = order; this.axis[i] = axis; this.born[i] = this.round;
      this.x[i] = (p < 0 ? 0 : this.x[p]) + d[0] * len; this.y[i] = (p < 0 ? 0 : this.y[p]) + d[1] * len; this.z[i] = Math.max(0.02, (p < 0 ? 0 : this.z[p]) + d[2] * len); this.far[i] = (p < 0 ? 0 : this.far[p]) + len; if (p >= 0) { this.light[i] = this.light[p]; this.open[i] = this.open[p]; } return i;
    }

    /* ---- Carbon and water. Called by Site once light is known. ---- */
    /* Water moves up as Darcy's law says; every m up costs weight times gravity. Gives each leaf how far its pores stay open. */
    lift(world, need, soil) {
      const n = this.n, { p, sap, rho, len, z, open } = this, Q = new Float64Array(n), psi = new Float64Array(n), k = 1.5 / 1e6 * 1e6, far = this.reach || (this.reach = new Float64Array(0)), up = 998 * world.gravity * 1e-6; let total = 0, got = 0, pull = 0, half = 0;
      for (let turnNo = 0; turnNo < 3; turnNo++) {
        Q.fill(0); for (let i = n - 1; i >= 0; i--) { Q[i] += need[i] * open[i]; if (p[i] >= 0) Q[p[i]] += Q[i]; }
        for (let i = 0; i < n; i++) { const q = p[i], z0 = q < 0 ? 0 : z[q]; psi[i] = (q < 0 ? soil : psi[q]) - k * Q[i] * len[i] / (P.sapFlow(rho[i]) * P.widen(this.tipFar[i]) * Math.max(sap[i], 1e-7)) - up * (z[i] - z0); if (need[i]) open[i] = 0.5 * open[i] + 0.5 * P.open(psi[i], P.sapFail(rho[i])); else open[i] = P.open(psi[i], P.sapFail(rho[i])); }
      }
      for (let i = 0; i < n; i++) if (need[i]) { total += need[i]; got += need[i] * open[i]; pull += need[i] * (psi[i] - soil); half += need[i] * P.sapFail(rho[i]); }
      this.psi = psi; this.flow = Q; return { total, got, pull: total ? pull / total : 0, half: total ? half / total : -2 };
    }
    /* Dead ends to the tip farthest above each place, for pipe width; leaf area above. */
    measure() {
      const n = this.n, { p, len, leaf, flat } = this; this.tipFar = new Float64Array(n); this.above.fill(0); this.height = 0; this.wide = 0; this.leaves = 0;
      for (let i = n - 1; i >= 0; i--) { this.tipFar[i] += len[i]; const a = leaf[i] + flat[i] * len[i]; this.leaves += a; this.above[i] += a; const q = p[i]; if (q >= 0) { this.above[q] += this.above[i]; if (this.tipFar[i] > this.tipFar[q]) this.tipFar[q] = this.tipFar[i]; } if (this.z[i] > this.height) this.height = this.z[i]; const w = Math.hypot(this.x[i], this.y[i]); if (w > this.wide) this.wide = w; }
    }
    settleCarbon(gross, leafKind) {                                  // gross: mol of carbon a year for each node, pores already counted
      const n = this.n, c = P.CARBON.kgPerMol, night = leafKind.dark * 1e-6 * P.YEAR_S; let gain = 0, burn = 0;
      for (let i = 0; i < n; i++) {
        const a = this.leaf[i] + this.flat[i] * this.len[i], g = (gross[i] - a * night) * c, wood = this.sap[i] * this.len[i] * P.SAP_BURN; gain += gross[i] * c; burn += a * night * c + wood; this.gain[i] = a ? g / a : 0;
        if (this.leaf[i] && g < 0) this.leaf[i] = 0;                 // a leaf that costs more than it earns is dropped
      }
      const net = gain - burn; this.net = net; this.log.gain += gain; this.log.burn += burn; this.seedsYear = 0; this.pool += net;
      if (net > 0) { const r = net * ROOTS, s = net * SEEDS; this.pool -= r + s; this.log.roots += r; this.log.seeds += s; this.seeds += s; this.seedsYear += s; }
      if (this.pool <= 0) this.die('starved');
    }
    die(why) { if (this.alive) { this.alive = false; this.why = why; } }

    /* ---- Weight, wind and bending ---- */
    weigh(g) {                                                       // weight above each place, and where it acts
      const n = this.n, { p, x, y, z, len, area, rho, leaf, lma, flat } = this, W = this.W = new Float64Array(n), X = this.X = new Float64Array(n), Y = this.Y = new Float64Array(n);
      for (let i = n - 1; i >= 0; i--) {
        const q = p[i], x0 = q < 0 ? 0 : x[q], y0 = q < 0 ? 0 : y[q], w = P.freshWood(rho[i]) * area[i] * len[i] * g, l = (leaf[i] * lma[i] * WET_LEAF + flat[i] * len[i] * BLADE_MASS * WET_LEAF) * g;
        W[i] += w + l; X[i] += w * (x0 + x[i]) / 2 + l * x[i]; Y[i] += w * (y0 + y[i]) / 2 + l * y[i]; if (q >= 0) { W[q] += W[i]; X[q] += X[i]; Y[q] += Y[i]; }
      }
    }
    /* Bends every branch under the weight added since last time. LAW: a beam turns by M L / (E I). Wood laid down later grows in the bent shape, so only new weight bends it further. */
    sag(g, rounds = 3) {
      this.gravity = g; const n = this.n, { p, x, y, len, area, rho, mx, my } = this, wx = new Float64Array(n), wy = new Float64Array(n);
      for (let k = 0; k < rounds; k++) {
        this.weigh(g); let most = 0;
        for (let i = 0; i < n; i++) {
          const q = p[i], cx = ((q < 0 ? 0 : x[q]) + x[i]) / 2, cy = ((q < 0 ? 0 : y[q]) + y[i]) / 2, Mx = -(this.Y[i] - this.W[i] * cy), My = this.X[i] - this.W[i] * cx, EI = P.stiffness(rho[i]) * inertia(area[i], this.many[i]);
          let a = (Mx - mx[i]) * len[i] / EI, b = (My - my[i]) * len[i] / EI; const s = Math.hypot(a, b), f = s > 0.25 ? 0.25 / s : 1; a *= f; b *= f; wx[i] = a; wy[i] = b; mx[i] += (Mx - mx[i]) * f; my[i] += (My - my[i]) * f; if (s > most) most = s;
        }
        this.bend(wx, wy); if (most < 1e-4) break;
      }
    }
    bend(wx, wy) {                                                   // turns each place and all that hangs on it
      const n = this.n, { p, x, y, z, dx, dy, dz, ux, uy, uz, len } = this, ax = new Float64Array(n), ay = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const q = p[i], bx = q < 0 ? 0 : ax[q], by = q < 0 ? 0 : ay[q]; ax[i] = bx + wx[i]; ay[i] = by + wy[i]; const hx = bx + wx[i] / 2, hy = by + wy[i] / 2;
        if (Math.abs(hx) + Math.abs(hy) > 1e-9) { const v = turn([dx[i], dy[i], dz[i]], hx, hy, 0), u = turn([ux[i], uy[i], uz[i]], hx, hy, 0); dx[i] = v[0]; dy[i] = v[1]; dz[i] = v[2]; ux[i] = u[0]; uy[i] = u[1]; uz[i] = u[2]; }
        const x0 = q < 0 ? 0 : x[q], y0 = q < 0 ? 0 : y[q], z0 = q < 0 ? 0 : z[q]; let nz = z0 + dz[i] * len[i]; x[i] = x0 + dx[i] * len[i]; y[i] = y0 + dy[i] * len[i];
        if (nz < 0.02) { nz = 0.02; const h = Math.sqrt(Math.max(0, len[i] ** 2 - (nz - z0) ** 2)), l = Math.hypot(dx[i], dy[i]) || 1; x[i] = x0 + dx[i] / l * h; y[i] = y0 + dy[i] / l * h; dz[i] = (nz - z0) / len[i]; dx[i] *= h / len[i] / l; dy[i] *= h / len[i] / l; }   // the ground holds it up
        z[i] = nz;
      }
      for (const t of this.tips) if (ax[t.n] || ay[t.n]) { t.d = unit(turn(t.d, ax[t.n], ay[t.n], 0)); t.u = turn(t.u, ax[t.n], ay[t.n], 0); }
    }
    /* How close the tree is to buckling under its own weight: 1 = it falls. LAW: linear stability, solved by repeated steps. (this)^(-1/3) is how many times taller it could be, as a safety factor. */
    buckling(g, rounds = 40) {
      this.weigh(g); const n = this.n, { p, z, len, area, rho } = this; let u = Float64Array.from(z, v => v * v), mu = 0; const own = new Float64Array(n); for (let i = n - 1; i >= 0; i--) own[i] = this.W[i]; for (let i = 0; i < n; i++) if (p[i] >= 0) own[p[i]] -= this.W[i];
      for (let k = 0; k < rounds; k++) {
        const U = new Float64Array(n), th = new Float64Array(n), v = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { U[i] += own[i] * (u[i] + (p[i] < 0 ? 0 : u[p[i]])) / 2; if (p[i] >= 0) U[p[i]] += U[i]; }
        let top = 0, was = 0; for (let i = 0; i < n; i++) { const q = p[i], uq = q < 0 ? 0 : u[q], zq = q < 0 ? 0 : z[q], M = U[i] - this.W[i] * (u[i] + uq) / 2, d = M * len[i] / (P.stiffness(rho[i]) * inertia(area[i], this.many[i])), t0 = q < 0 ? 0 : th[q]; th[i] = t0 + d; v[i] = (q < 0 ? 0 : v[q]) + (t0 + d / 2) * (z[i] - zq); if (Math.abs(v[i]) > Math.abs(top)) top = v[i]; if (Math.abs(u[i]) > was) was = Math.abs(u[i]); }
        const m = Math.abs(top) / (was || 1); if (!top) return 0; this.mode = th; this.modeTop = top; for (let i = 0; i < n; i++) u[i] = v[i] / top; if (k > 6 && Math.abs(m - mu) < 1e-5 * m) return m; mu = m;
      }
      return mu;
    }
    /* One storm. push(i) gives the wind force on place i, N. Breaks what is stressed past the strength of its wood, the worst place first. */
    storm(force, dir) {
      const n = this.n, soft = this.giveWay(force), z = soft ? soft.zz : this.z, { p, x, y, area, rho } = this, F = new Float64Array(n), Z = new Float64Array(n), broke = [], gone = new Uint8Array(n), wx = Math.cos(dir), wy = Math.sin(dir);
      if (soft) force = soft.f;
      for (let tries = 0; tries < 12; tries++) {
        F.fill(0); Z.fill(0); const W = new Float64Array(n), X = new Float64Array(n), Y = new Float64Array(n);
        for (let i = 0; i < n; i++) if (p[i] >= 0 && gone[p[i]]) gone[i] = 1;
        for (let i = n - 1; i >= 0; i--) { if (gone[i]) continue; const q = p[i]; F[i] += force[i]; Z[i] += force[i] * z[i]; W[i] += this.own[i]; X[i] += this.own[i] * x[i]; Y[i] += this.own[i] * y[i]; if (q >= 0) { F[q] += F[i]; Z[q] += Z[i]; W[q] += W[i]; X[q] += X[i]; Y[q] += Y[i]; } }
        let worst = 1, at = -1;
        for (let i = 0; i < n; i++) { if (gone[i]) continue; const q = p[i], x0 = q < 0 ? 0 : x[q], y0 = q < 0 ? 0 : y[q], z0 = q < 0 ? 0 : z[q], T = Z[i] - F[i] * z0, Mx = -(Y[i] - W[i] * y0) - T * wy, My = X[i] - W[i] * x0 + T * wx, N = this.many[i], r = Math.sqrt(area[i] / PI / N), s = 4 * Math.hypot(Mx, My) / (N * PI * r ** 3) / P.strength(rho[i]); if (!tries) this.strain[i] = Math.min(1, s); if (s > worst) { worst = s; at = i; } }
        if (at < 0) break; gone[at] = 1; broke.push(at); this.fell.push({ year: this.age, z: this.z[at], r: Math.sqrt(area[at] / PI), share: this.above[at] / (this.above[0] || 1) });
      }
      if (broke.length) { if (gone[0]) this.die('snapped'); else this.cut(gone); } return broke.length;
    }
    /* Thin stems give way: they bend until the wind slips past. Finds, by repeated steps, the angle each place turns downwind, then the height and the push left there. LAW: beam bending with large angles, in the plane of the wind. SIMPLE: weight is left out of this step. */
    giveWay(force) {
      const n = this.n, { p, z, dz, len, area, rho } = this, ang = new Float64Array(n), zz = Float64Array.from(z), f = Float64Array.from(force);
      for (let k = 0; k < 14; k++) {
        const F = new Float64Array(n), Z = new Float64Array(n); let change = 0; for (let i = n - 1; i >= 0; i--) { F[i] += f[i]; Z[i] += f[i] * zz[i]; if (p[i] >= 0) { F[p[i]] += F[i]; Z[p[i]] += Z[i]; } }
        for (let i = 0; i < n; i++) { const q = p[i], z0 = q < 0 ? 0 : zz[q], a = Math.min(1.5, (q < 0 ? 0 : ang[q]) + Math.max(0, Z[i] - F[i] * (z0 + zz[i]) / 2) * len[i] / (P.stiffness(rho[i]) * inertia(area[i], this.many[i]))), b = k ? ang[i] + 0.35 * (a - ang[i]) : a > 0.5 ? 0.5 : a; change = Math.max(change, Math.abs(b - ang[i])); ang[i] = b; const c = Math.cos(b); zz[i] = z0 + dz[i] * len[i] * c; f[i] = force[i] * c * c; }
        if (!k && change < 0.15) return null; if (change < 0.01) break;
      }
      return { f, zz };
    }
    /* Removes marked places with all they carry, and packs the lists. */
    cut(gone) { for (let i = 0; i < this.n; i++) if (this.p[i] >= 0 && gone[this.p[i]]) gone[i] = 1; this.pack(gone); }
    pack(gone) {
      const n = this.n, to = new Int32Array(n).fill(-1); let m = 0;
      for (let i = 0; i < n; i++) { if (gone[i]) continue; to[i] = m; if (m !== i) { for (const f of FIELDS) this[f][m] = this[f][i]; for (let k = 0; k < NSIG; k++) this.sig[m * NSIG + k] = this.sig[i * NSIG + k]; } if (this.p[m] >= 0) this.p[m] = to[this.p[m]]; m++; }
      this.n = m; this.tips = this.tips.filter(t => to[t.n] >= 0); for (const t of this.tips) t.n = to[t.n];
    }
    /* Keeps the number of pieces under the limit without stopping growth: pairs of small outer branches that are near each other become one that stands for both.
       Leaf area, leaf mass, wood mass, blade area and living wood stay the same to round-off. Which of the two is kept is by chance, weighted by how many twigs each stands for, so that no kind of twig is favored.
       SIMPLE: a method for drawing large scenes (Cook et al. 2007, stochastic simplification) used on a growing tree. */
    bundle(share) { for (let size = 6, k = 0; k < 6; k++, size *= 2) if (this.pairUp(size, share)) break; this.full = true; }
    /* One round: every branch of at most "size" pieces and tips, with all it carries, may pair with one near it. True when enough pieces are free. */
    pairUp(size, share) {
      const n = this.n, B = new Map(), { p, axis, x, y, z, len, area, sap, rho, leaf, lma, flat, many, span } = this; let top = 0; for (let i = 0; i < n; i++) if (z[i] > z[top]) top = i;
      let over = n + this.tips.length - share * this.cap, tips = this.tips.length - 0.5 * this.tipCap; if (over <= 0 && tips <= 0) return true;
      const unit = (id, from, m) => ({ id, from, m, at: [], tips: [], count: 0, leaf: 0, leafKg: 0, wood: 0, sap: 0, flat: 0, x: 0, y: 0, z: 0, w: 0, span: 0, top: false, live: 0 });
      for (let i = 0; i < n; i++) { let b = B.get(axis[i]); if (!b) B.set(axis[i], b = unit(axis[i], p[i] < 0 ? -1 : axis[p[i]], many[i])); const f = leaf[i] + flat[i] * len[i], w = 1e-6 + f; b.at.push(i); b.leaf += leaf[i]; b.leafKg += leaf[i] * lma[i]; b.wood += area[i] * len[i] * rho[i]; b.sap += sap[i] * len[i]; b.flat += flat[i] * len[i]; b.x += x[i] * w; b.y += y[i] * w; b.z += z[i] * w; b.w += w; b.span = Math.max(b.span, span[i]); if (i === top) b.top = true; }
      for (const t of this.tips) { let b = B.get(t.axis); if (!b) { B.set(t.axis, b = unit(t.axis, axis[t.n], t.many)); b.x = x[t.n] * 1e-6; b.y = y[t.n] * 1e-6; b.z = z[t.n] * 1e-6; b.w = 1e-6; b.span = t.span; } b.tips.push(t); b.live += t.many; }
      const order = [...B.values()].sort((a, b) => b.id - a.id); for (const b of order) { b.count += b.at.length + b.tips.length; b.fits = b.id > 0 && !b.top && b.count <= size; const q = B.get(b.from); if (!q) { b.fits = false; continue; } if (b.fits || b.count <= size) { for (const k of ['leaf', 'leafKg', 'wood', 'sap', 'flat', 'x', 'y', 'z', 'w', 'live', 'count']) q[k] += k === 'count' ? b.count : b[k]; q.at.push(...b.at); q.tips.push(...b.tips); q.top = q.top || b.top; } else { q.count += b.count; q.top = q.top || b.top; } }
      const L = []; for (const b of order) { const q = B.get(b.from); if (b.fits && !(q && q.fits)) { b.x /= b.w; b.y /= b.w; b.z /= b.w; L.push(b); } }
      const pairs = []; for (let i = 0; i < L.length; i++) { const a = L[i]; let best = 1e99, at = -1; for (let j = 0; j < L.length; j++) { if (i === j) continue; const b = L[j]; if ((a.live > 0) !== (b.live > 0) || (a.leaf > 0) !== (b.leaf > 0) || (a.flat > 0) !== (b.flat > 0) || (a.wood > 0) !== (b.wood > 0)) continue; const s = a.wood ? Math.log(a.wood * b.m / (b.wood * a.m)) : 0, c = ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 + 0.01) * (a.m + b.m) * (1 + s * s); if (c < best) { best = c; at = j; } } if (at >= 0) pairs.push([best, i, at]); }
      pairs.sort((q, r) => q[0] - r[0]); const gone = new Uint8Array(n), used = new Uint8Array(L.length), lost = new Set(), moment = () => { this.weigh(1); const o = new Float64Array(this.n * 2); for (let i = 0; i < this.n; i++) { const q = p[i], cx = ((q < 0 ? 0 : x[q]) + x[i]) / 2, cy = ((q < 0 ? 0 : y[q]) + y[i]) / 2; o[2 * i] = -(this.Y[i] - this.W[i] * cy); o[2 * i + 1] = this.X[i] - this.W[i] * cx; } return o; };
      const before = moment(); let done = 0;
      for (const [, i, j] of pairs) {
        if (over <= 0 && tips <= 0) break; if (used[i] || used[j]) continue; used[i] = used[j] = 1; const [a, b] = this.rnd() < L[i].m / (L[i].m + L[j].m) ? [L[i], L[j]] : [L[j], L[i]], N = a.m + b.m, d2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2, wide = Math.sqrt((a.m * a.span ** 2 + b.m * b.span ** 2) / N + a.m * b.m / N / N * d2), sum = (k) => a[k] ? (a[k] + b[k]) / a[k] : 1;
        const kw = sum('wood'), ks = sum('sap'), kl = sum('leaf'), km = sum('leafKg') / kl, kf = sum('flat'), kt = sum('live');
        for (const q of a.at) { area[q] *= kw; sap[q] *= ks; leaf[q] *= kl; lma[q] *= km; flat[q] *= kf; many[q] *= N / a.m; span[q] = wide; } for (const t of a.tips) { t.many *= kt; t.span = wide; }
        for (const q of b.at) { gone[q] = 1; this.book[axis[q]].merged = 1; } for (const t of b.tips) { lost.add(t); this.book[t.axis].merged = 1; } tips -= b.tips.length; over -= b.count; done++;
      }
      if (!done) return false; this.tips = this.tips.filter(t => !lost.has(t)); this.pack(gone); const m0 = []; for (let i = 0; i < n; i++) if (!gone[i]) m0.push(before[2 * i], before[2 * i + 1]); const after = moment(), g = this.gravity || 0; for (let i = 0; i < this.n; i++) { this.mx[i] += (after[2 * i] - m0[2 * i]) * g; this.my[i] += (after[2 * i + 1] - m0[2 * i + 1]) * g; }      // the swap itself bends nothing
      this.merges += done; return over <= 0 && tips <= 0;
    }
    /* Two old pieces in a line, with nothing between them, become one longer piece. Saves work; volume, place and bending stay. */
    join() {
      const n = this.n, kids = new Uint16Array(n), busy = new Uint8Array(n), gone = new Uint8Array(n); let any = false; for (let i = 1; i < n; i++) kids[this.p[i]]++; for (const t of this.tips) busy[t.n] = 1;
      for (let i = 1; i < n; i++) {
        const q = this.p[i]; if (q <= 0 || kids[q] !== 1 || busy[q] || gone[q] || this.leaf[q] || this.flat[q] || this.flat[i] || this.leaf[i] || this.axis[q] !== this.axis[i] || this.many[q] !== this.many[i] || this.round - this.born[i] < 2 * ROUNDS) continue;
        const L = this.len[q] + this.len[i]; if (L > 1.2 || L > this.far[i] * 0.2 + 0.2 || this.dx[q] * this.dx[i] + this.dy[q] * this.dy[i] + this.dz[q] * this.dz[i] < 0.985) continue;
        const a = this.len[q] / L, b = 1 - a, vol = this.area[q] * this.len[q] + this.area[i] * this.len[i], heavy = this.rho[q] * this.area[q] * this.len[q] + this.rho[i] * this.area[i] * this.len[i], o = this.p[q]; for (const f of ['area', 'sap', 'mx', 'my', 'bx', 'by', 'bz']) this[f][i] = a * this[f][q] + b * this[f][i]; this.rho[i] = heavy / vol; this.born[i] = this.born[q];
        const dx = this.x[i] - this.x[o], dy = this.y[i] - this.y[o], dz = this.z[i] - this.z[o], l = Math.hypot(dx, dy, dz); this.dx[i] = dx / l; this.dy[i] = dy / l; this.dz[i] = dz / l; this.len[i] = l; this.area[i] = vol / l; this.p[i] = o; gone[q] = 1; any = true;
      }
      if (any) this.pack(gone);
    }

    /* ---- Growth ---- */
    sense(o, i, up, age, since, order, sig, off) {
      o[S.light] = this.light[i]; o[S.up] = up; o[S.high] = this.z[i] / (this.z[i] + 5); o[S.far] = this.far[i] / (this.far[i] + 5); o[S.old] = age / (age + 5 * ROUNDS); o[S.side] = 1 - Math.pow(2, -order); o[S.water] = this.open[i];
      o[S.since] = since / (since + 4); o[S.season] = (this.round % ROUNDS) / (ROUNDS - 1); o[S.chance] = this.rnd(); o[S.strain] = this.strain[i]; o[S.food] = this.food; for (let k = 0; k < NSIG; k++) o[NS + k] = sig[off + k];
    }
    send() { const n = this.n, h = this.sent; h.fill(0); for (const t of this.tips) h[t.n] += t.send; for (let i = n - 1; i > 0; i--) h[this.p[i]] += h[i] * Math.exp(-this.len[i] / SEND_FAR); }
    /* What the living wood wants to add this year. Each place runs the same genes with the signals it was born with. */
    planRing() {
      const n = this.n, o = this.sensed; this.want = new Float64Array(n); this.pull = new Float64Array(n); let cost = 0;
      for (let i = 0; i < n; i++) {
        if (!this.above[i]) continue; this.sense(o, i, (1 + this.dz[i]) / 2, this.round - this.born[i], 0, this.order[i], this.sig, i * NSIG); o[S.sent] = this.sent[i] / (this.sent[i] + 1);
        Gen.express(this.genes, o, this.out, this.ringGenes); const th = Math.min(8, this.out[A.thick]), a = th * RING * this.above[i] + Math.min(1, th) * Math.max(0, PIPE * this.above[i] - this.sap[i]); this.want[i] = a; this.pull[i] = Math.max(-1.5, Math.min(1.5, this.out[A.right])); cost += a * this.len[i] * this.rho[i];
      }
      return this.ringCost = cost;
    }
    grow() {
      if (this.n + this.tips.length > 0.85 * this.cap || this.tips.length > 0.7 * this.tipCap) this.bundle(0.65);
      this.send(); const o = this.sensed, plans = []; let cost = 0; const count = this.tips.length;
      for (const t of this.tips) {
        const i = t.n; this.sense(o, i, (1 + t.d[2]) / 2, t.age, t.since, t.order, t.sig, 0); const h = Math.max(0, this.sent[i] - t.send); o[S.sent] = h / (h + 1);
        if (this.n + count >= this.cap) this.full = true; const v = Gen.express(this.genes, o, new Float64Array(NA + NSIG)), g = Math.min(8, v[A.grow]), life = Math.min(8, 0.4 + v[A.last]), size = LEAST * Math.pow(10, Math.min(5.1, v[A.broad])), M = t.many, la = Math.min(60, v[A.leaf] * (1 + v[A.leaf] / 4)) * LEAF_AREA * M, w = Math.min(4, v[A.flat]) * BLADE * M, rho = 180 + 1000 * (1 - Math.exp(-0.5 * v[A.dense]));
        const lma = P.leafMass(life, size), moves = g > 0.1 && this.n + this.tips.length < this.cap, len = g * STEP, a0 = M * PI * THIN * THIN + PIPE * (la * Math.max(1, Math.min(8, life * ROUNDS / 2)) + w * len * 3) * (0.4 + 0.6 * Math.min(3, v[A.thick])), rests = !moves && (t.age > 2 || !t.order) ? la : 0, add = Math.max(0, rests - this.leaf[i]) + Math.min(rests, this.leaf[i]) / Math.max(1, life * ROUNDS);
        const c = moves ? len * a0 * rho + la * lma + w * len * BLADE_MASS : add * lma; cost += c; plans.push({ t, v, g, moves, len, la, rests, life, size, w, rho, lma, a0, add, c }); Gen.step(v, t.sig);
      }
      const left = ROUNDS - this.round % ROUNDS, q = Math.min(1, Math.max(0, this.pool) / (cost * left + (this.ringCost === undefined ? 0.4 * this.pool : 1.1 * this.ringCost) + 1e-12)); this.food = q; const born = [], drop = [];
      for (const m of plans) {
        const { t, v } = m; t.age++; t.since++; t.send = 0; let i = t.n;
        if (v[A.shed] > 0.5 && t.age > 2) { t.live = false; drop.push(t); const b = this.book[t.axis]; b.shed = 1; b.end = this.round; continue; }
        if (m.moves) {
          let d = t.d; const jx = this.rnd.normal() * WOBBLE, jy = this.rnd.normal() * WOBBLE, jz = this.rnd.normal() * WOBBLE; d = unit([d[0] + jx, d[1] + jy, d[2] + jz]);
          if (v[A.rise]) d = toward(d, [0, 0, 1], Math.max(-2, Math.min(2, v[A.rise])) * TURN); if (v[A.seek]) d = toward(d, t.see, Math.max(-2, Math.min(2, v[A.seek])) * TURN); if (v[A.coil]) { const a = Math.max(-3, Math.min(3, v[A.coil])) * COIL; d = turn(d, 0, 0, a); t.u = turn(t.u, 0, 0, a); }
          t.u = sideways(d) || unit(crossp(crossp(d, t.u), d)); t.d = d;
          const len = m.len * q; if (len < 0.004) continue;
          i = this.node(i, d, t.u, len, t.order, t.axis); this.area[i] = m.a0; this.sap[i] = m.a0; this.rho[i] = m.rho; this.leaf[i] = m.la * q; this.life[i] = m.life * ROUNDS; this.size[i] = m.size; this.lma[i] = m.lma; this.flat[i] = m.w; this.many[i] = t.many; this.span[i] = t.span; for (let k = 0; k < NSIG; k++) this.sig[i * NSIG + k] = t.sig[k];
          if (this.p[i] === 0 && (m.a0 > this.area[0] || this.n === 2)) { const a = Math.max(m.a0, this.area[0]), rho = this.n === 2 ? m.rho : this.rho[0], more = (a * rho - this.area[0] * this.rho[0]) * this.len[0]; this.pool -= more; this.log.built += more; this.area[0] = this.sap[0] = a; this.rho[0] = rho; }      // the seedling's foot is as thick and as dense as its first shoot
          const spent = len * m.a0 * m.rho + m.la * q * m.lma + m.w * len * BLADE_MASS; this.pool -= spent; this.log.built += spent; t.n = i; t.idle = 0; this.book[t.axis].made++; t.send = v[A.send] * t.many;
          if (v[A.split] > 0.5) {
            const arms = Math.min(6, Math.round(v[A.split])) || 1, share = Math.min(1, v[A.share]), wide = Math.min(1.9, v[A.spread]) * PI / 2, lean = arms === 1 ? share * wide / 2 : 0, side = crossp(d, t.u), was = d;
            for (let k = 0; k < arms && this.tips.length + born.length < this.tipCap; k++) {
              const a = t.phi + 2 * PI * k / arms, c = Math.cos(a), s = Math.sin(a), out = [t.u[0] * c + side[0] * s, t.u[1] * c + side[1] * s, t.u[2] * c + side[2] * s], b = wide - lean, e = unit([was[0] * Math.cos(b) + out[0] * Math.sin(b), was[1] * Math.cos(b) + out[1] * Math.sin(b), was[2] * Math.cos(b) + out[2] * Math.sin(b)]);
              if (lean) t.d = unit([was[0] * Math.cos(lean) - out[0] * Math.sin(lean), was[1] * Math.cos(lean) - out[1] * Math.sin(lean), was[2] * Math.cos(lean) - out[2] * Math.sin(lean)]);
              const nt = this.tip(i, e, sideways(e) || unit(crossp(crossp(e, out), e)), Float64Array.from(t.sig), t.order + 1 - share, this.axes++); nt.see = t.see; nt.many = t.many; nt.span = t.span; this.book.push({ id: nt.axis, from: t.axis, round: this.round, tilt: e[2], z: this.z[i], far: this.far[i], made: 0, flower: 0, shed: 0, end: 0, equal: share > 0.8 ? 1 : 0, arms, order: nt.order }); born.push(nt);
            }
            if (this.tips.length + born.length >= this.tipCap) this.full = true;
            t.since = 0; t.phi += Math.min(2, v[A.twist]) * PI;
          }
        } else { t.idle++; const add = m.add * q; if (add > 1e-6) { const kept = this.leaf[i] - Math.min(m.rests, this.leaf[i]) / Math.max(1, m.life * ROUNDS); this.leaf[i] = kept + add; this.leafAge[i] = 0;     // a resting tip replaces its leaves bit by bit
          this.life[i] = m.life * ROUNDS; this.size[i] = m.size; this.lma[i] = m.lma; this.pool -= add * m.lma; this.log.built += add * m.lma; } }
        if (v[A.stop] > 0.5) { t.live = false; this.flower[i] = 1; const b = this.book[t.axis]; b.flower = 1; b.end = this.round; }
        else if (t.idle > 10 * ROUNDS && !this.leaf[t.n]) t.live = false;               // CHOSEN: a bud that has slept for ten years without a leaf is dead
      }
      this.tips = this.tips.filter(t => t.live).concat(born);
      for (let i = 0; i < this.n; i++) if (this.leaf[i] && ++this.leafAge[i] > this.life[i]) this.leaf[i] = 0;
      this.round++;
      if (drop.length) { const gone = new Uint8Array(this.n); for (const t of drop) { if (!t.order && t.axis === 0) { this.die('dropped itself'); return; } for (let i = 0; i < this.n; i++) if (this.axis[i] === t.axis) { gone[i] = 1; break; } } if (gone[0]) this.die('dropped itself'); else this.cut(gone); }
    }
    ring() {
      const n = this.n, q = this.ringCost > 0 ? Math.min(1, Math.max(0, this.pool) / this.ringCost) : 1, wx = new Float64Array(n), wy = new Float64Array(n); let moved = false, spent = 0;
      for (let i = 0; i < this.want.length && i < n; i++) {
        const a = this.want[i] * q, N = this.many[i], r = Math.sqrt(this.area[i] / PI / N); this.area[i] += a; this.sap[i] += a - this.sap[i] / HEART; spent += a * this.len[i] * this.rho[i];
        if (this.pull[i] && a) { const h = Math.hypot(this.dx[i], this.dy[i]), dr = Math.sqrt(this.area[i] / PI / N) - r, ang = Math.max(-0.3, Math.min(0.3, P.ringBend(this.pull[i] * P.STRAIN, dr, r + dr / 2) * this.len[i] * h)); if (h > 1e-3) { wx[i] = this.dy[i] / h * ang; wy[i] = -this.dx[i] / h * ang; moved = true; } }
      }
      this.pool -= spent; this.log.built += spent; if (moved) this.bend(wx, wy);
    }
    tidy() {                                                         // what has no living tip and no leaf falls after two years
      const n = this.n, live = new Uint8Array(n), gone = new Uint8Array(n); for (const t of this.tips) live[t.n] = 1; let any = false;
      for (let i = n - 1; i >= 0; i--) { if (this.leaf[i] > 0 || this.flat[i] > 0 && this.gain[i] >= 0) live[i] = 1; if (live[i] && this.p[i] >= 0) live[this.p[i]] = 1; }
      for (let i = 0; i < n; i++) { if (live[i]) this.idle[i] = 0; else if (++this.idle[i] > 2) { gone[i] = 1; any = true; } }
      if (!live[0]) { this.die(this.flowered() ? 'flowered once and died' : 'no living tips left'); return; } if (any) this.cut(gone); this.join();
      const cap = 0.5 * Math.max(0, this.net) + 0.02; if (this.pool > cap && this.age > 2) { const s = this.pool - cap; this.pool = cap; this.seeds += s; this.seedsYear += s; this.log.seeds += s; }
    }
    flowered() { for (let i = 0; i < this.n; i++) if (this.flower[i]) return true; return false; }
    mass() { let m = 0; for (let i = 0; i < this.n; i++) m += this.area[i] * this.len[i] * this.rho[i] + this.leaf[i] * this.lma[i] + this.flat[i] * this.len[i] * BLADE_MASS; return m; }
    radius(i = 0) { return Math.sqrt(this.area[i] / PI); }
  }

  /* A place with one tree in the open, or a stand that repeats for ever at its edges (size > 0). */
  class Site {
    constructor(o = {}) {
      this.world = Object.assign({}, P.EARTH, o.world); this.size = o.size || 0; this.trees = (o.trees || []).map(t => t instanceof Tree ? t : new Tree(Object.assign({ cap: o.cap }, t))); this.rnd = Rnd.Random((o.seed ?? 1) + 7919); this.fine = o.fine || 26; this.years = 0; this.still = !!o.still; this.tune();
      this.nSoil = this.size ? Math.max(4, Math.round(this.size / 2)) : 1; this.soil = new Float64Array(this.nSoil ** 2).fill(P.SOIL.field); this.water = { rain: 0, used: 0, drained: 0, dry: 0 };
    }
    tune() { this.sky = P.makeSky(this.world); this.leafKind = P.makeLeaf(this.world); let open = 0; for (let k = 0; k < 5; k++) open += this.sky.beam * P.G_LEAF * P.ABSORB + this.scatter(k, null, 0); this.openLight = open; }
    scatter(k, grid, c) { let s = 0; for (let d = 0; d < 6; d++) { const q = this.sky.sky[d]; s += q[3] / q[2] * (grid ? grid.lit(c, 5 + d) : 1); } return s * this.sky.diffuse[k] * P.G_LEAF * P.ABSORB; }
    lightUp() {
      let cell, nx, ny, nz, x0, y0, wrap = this.size > 0; const live = this.trees.filter(t => t.alive); let lo = [1e9, 1e9], hi = [-1e9, -1e9], top = 0.3;
      for (const t of live) { t.measure(); for (let i = 0; i < t.n; i++) { const a = t.x[i] + t.at[0], b = t.y[i] + t.at[1]; if (a < lo[0]) lo[0] = a; if (a > hi[0]) hi[0] = a; if (b < lo[1]) lo[1] = b; if (b > hi[1]) hi[1] = b; if (t.z[i] > top) top = t.z[i]; } }
      if (wrap) { nx = ny = Math.max(8, Math.round(this.size / 0.75)); cell = this.size / nx; x0 = y0 = 0; nz = Math.min(90, Math.ceil(top / cell) + 1); }
      else { cell = Math.max(0.12, Math.max(hi[0] - lo[0], hi[1] - lo[1], top) / this.fine); nx = Math.ceil((hi[0] - lo[0]) / cell) + 2; ny = Math.ceil((hi[1] - lo[1]) / cell) + 2; x0 = lo[0] - cell * 0.75; y0 = lo[1] - cell * 0.75; nz = Math.ceil(top / cell) + 1; }
      const g = this.grid = new P.LightGrid(nx, ny, nz, cell, x0, y0, this.sky, wrap);
      for (const t of live) {
        t.cell = new Int32Array(t.n); const spots = [], from = t.spotFrom = new Int32Array(t.n + 1);
        for (let i = 0; i < t.n; i++) {
          const q = t.p[i], xm = t.x[i] + t.at[0], ym = t.y[i] + t.at[1], c = t.cell[i] = g.at(xm, ym, t.z[i]); from[i] = spots.length;
          if (t.leaf[i]) {                                           // leaves have a size: large ones reach out from the stem and do not all sit in one place
            if (t.span[i] > cell * 0.4) { const k = Math.min(12, 2 + Math.floor(t.many[i])); for (let e = 0; e < k; e++) { const h = 1 - 2 * (e + 0.5) / k, a = i * 1.7 + e * 2.4, r = t.span[i] * 1.29 * Math.cbrt((e * 0.618 + 0.37) % 1), s = Math.sqrt(1 - h * h) * r, c2 = g.at(xm + s * Math.cos(a), ym + s * Math.sin(a), Math.max(0.02, t.z[i] + h * r)); spots.push(c2); g.add(c2, t.leaf[i] / k); } }      // a bundle hangs its leaves where its twigs would be
            else { const l = 1.3 * Math.sqrt(t.size[i]), many = Math.max(1, Math.round(t.leaf[i] / t.size[i])), k = l < cell * 0.8 ? 1 : Math.min(6, Math.max(3, many)); if (k === 1) { spots.push(c); g.add(c, t.leaf[i]); }
            else { const sx = t.dy[i] * t.uz[i] - t.dz[i] * t.uy[i], sy = t.dz[i] * t.ux[i] - t.dx[i] * t.uz[i], sz = t.dx[i] * t.uy[i] - t.dy[i] * t.ux[i]; for (let e = 0; e < k; e++) { const a = i * 2.4 + (e % many) * 2.4, ca = Math.cos(a), sa = Math.sin(a), r = l * (0.3 + 0.7 * (e + 0.5) / k), c2 = g.at(xm + r * (t.ux[i] * ca + sx * sa + 0.4 * t.dx[i]), ym + r * (t.uy[i] * ca + sy * sa + 0.4 * t.dy[i]), Math.max(0, t.z[i] + r * (t.uz[i] * ca + sz * sa + 0.4 * t.dz[i]))); spots.push(c2); g.add(c2, t.leaf[i] / k); } } }
          }
          if (t.flat[i]) { const n = crossp([t.dx[i], t.dy[i], t.dz[i]], [t.ux[i], t.uy[i], t.uz[i]]); g.addFlat(c, t.flat[i] * t.len[i], n[0], n[1], n[2]); }
          const w = 2 * Math.sqrt(t.area[i] * t.many[i] / PI) * t.len[i] * PI / 2; g.add(c, w); t.spots = spots;      // stems shade too: a round stem shows on average a quarter of its surface (LAW: Cauchy), so it counts as a leaf of half its surface
        }
      }
      for (const t of live) t.spotFrom[t.n] = t.spots.length;
      g.run();
      const n = nx * ny * nz, done = new Uint8Array(n), rel = new Float32Array(n), gross = new Float32Array(n), see = new Float32Array(n * 3), hours = P.DAY_H / 5 * 3600 * 365.25 * 1e-6, { gain } = this.leafKind, beam = this.sky.beam, kind = this.leafKind;
      const cellLight = c => {
        if (done[c]) return; done[c] = 1; let sum = 0, mol = 0, vx = 0, vy = 0, vz = 0;
        for (let k = 0; k < 5; k++) { const f = g.lit(c, k), s = this.scatter(k, g, c), I = beam * P.G_LEAF * P.ABSORB; sum += f * I + s; mol += (f * kind.gain(I + s) + (1 - f) * kind.gain(s)) * hours; const d = this.sky.dirs[k], w = f * beam; vx += w * d[0]; vy += w * d[1]; vz += w * d[2]; }
        const dm = this.sky.diffuse.reduce((a, b) => a + b, 0); for (let e = 0; e < 6; e++) { const d = this.sky.sky[e], w = g.lit(c, 5 + e) * d[3] / d[2] * dm; vx += w * d[0]; vy += w * d[1]; vz += w * d[2]; }
        rel[c] = sum / this.openLight; gross[c] = mol; const l = Math.hypot(vx, vy, vz) || 1; see[c * 3] = vx / l; see[c * 3 + 1] = vy / l; see[c * 3 + 2] = vz / l;
      };
      for (const t of live) {
        t.gross = new Float64Array(t.n); t.caught = 0;
        for (let i = 0; i < t.n; i++) {
          const c = t.cell[i]; cellLight(c); t.light[i] = Math.min(1, rel[c]); const f0 = t.spotFrom[i], f1 = t.spotFrom[i + 1]; if (f1 > f0) { const share = t.leaf[i] / (f1 - f0); for (let e = f0; e < f1; e++) { const c2 = t.spots[e]; cellLight(c2); t.gross[i] += share * gross[c2]; t.caught += share * rel[c2] * this.openLight / 5; } }
          if (t.flat[i]) { const n = crossp([t.dx[i], t.dy[i], t.dz[i]], [t.ux[i], t.uy[i], t.uz[i]]), area = t.flat[i] * t.len[i]; let diff = 0; for (let e = 0; e < 6; e++) { const d = this.sky.sky[e]; diff += d[3] / d[2] * g.lit(c, 5 + e) * Math.abs(n[0] * d[0] + n[1] * d[1] + n[2] * d[2]); }
            for (let k = 0; k < 5; k++) { const d = this.sky.dirs[k], f = g.lit(c, k), I = beam * P.ABSORB * Math.abs(n[0] * d[0] + n[1] * d[1] + n[2] * d[2]), s = diff * this.sky.diffuse[k] * P.ABSORB; t.gross[i] += area * hours * (f * gain(I + s) + (1 - f) * gain(s)); t.caught += area * (f * I + s) / 5; } }
        }
        for (const q of t.tips) { const c = t.cell[q.n]; q.see = [see[c * 3], see[c * 3 + 1], see[c * 3 + 2]]; }
      }
    }
    drink() {
      const live = this.trees.filter(t => t.alive), M = this.nSoil, side = this.size / M, months = 12, sec = P.YEAR_S, wpc = this.leafKind.waterPerCarbon * 0.018015, best = P.SOIL.depth * 998, plan = [];   // best: kg/m2 of water when theta is 1
      for (const t of live) {
        const R = Math.min(this.size ? this.size * 0.49 : 1e9, Math.max(1, 0.8 * t.height, t.wide)), cells = []; t.rootR = R;                                      // CHOSEN: roots reach as far as the crown, or 0.8 of the height. They are not grown.
        if (M === 1) cells.push([0, 1]); else { const k = Math.ceil(R / side), ci = Math.floor(t.at[0] / side), cj = Math.floor(t.at[1] / side); for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) { const d = Math.hypot(a, b) * side; if (d <= R + side / 2) cells.push([((cj + b + M * 9) % M) * M + (ci + a + M * 9) % M, 1]); } }
        const theta = cells.reduce((s, c) => s + this.soil[c[0]], 0) / cells.length, need = new Float64Array(t.n), day = P.DAY_H / 24 * sec; for (let i = 0; i < t.n; i++) need[i] = t.gross[i] * wpc / day;     // kg/s while there is light
        t.wet = t.wet === undefined ? theta : t.wet; const ref = P.soilPull(t.wet), r = t.lift(this.world, need, ref); plan.push({ t, cells, r, ref, day, sum: 0, wet: 0, base: P.open(ref + r.pull, r.half) });
      }
      const area = M === 1 ? PI * (live[0] ? live[0].rootR : 1) ** 2 : side * side, rain = this.world.rain / months;
      for (let m = 0; m < months; m++) {
        for (let c = 0; c < this.soil.length; c++) { const dry = rain * 0.3, w = this.soil[c] + (rain - dry) / best, d = Math.max(0, w - P.SOIL.field); this.soil[c] = w - d; this.water.rain += rain * area; this.water.dry += dry * area; this.water.drained += d * best * area; }          // SIMPLE: 30% of the rain never reaches the roots
        const take = plan.map(q => { let th = 0; for (const c of q.cells) th += this.soil[c[0]]; th /= q.cells.length; q.wet += th / months; const f = Math.min(1 / Math.max(q.r.got / (q.r.total || 1), 1e-3), P.open(P.soilPull(th) + q.r.pull, q.r.half) / q.base); return { q, kg: q.r.got * f * q.day / months, th }; });
        const ask = new Float64Array(this.soil.length); for (const e of take) for (const c of e.q.cells) { c[1] = e.kg / area * this.soil[c[0]] / (e.th * e.q.cells.length); ask[c[0]] += c[1]; }
        for (const e of take) for (const c of e.q.cells) { const have = Math.max(0, this.soil[c[0]] - 0.05) * best, g = ask[c[0]] > have ? c[1] * have / ask[c[0]] : c[1]; e.q.sum += g * area; c[2] = g; }
        for (const e of take) for (const c of e.q.cells) { this.soil[c[0]] -= c[2] / best; this.water.used += c[2] * area; }
      }
      for (const q of plan) { const full = q.r.got * q.day, f = full > 0 ? q.sum / full : 1; q.t.used = q.sum; q.t.asked = q.r.total * q.day; q.t.wet = q.wet; for (let i = 0; i < q.t.n; i++) { q.t.gross[i] *= q.t.open[i] * f; q.t.open[i] = Math.min(1, q.t.open[i] * f); } }
    }
    blow() {
      if (this.still) { for (const t of this.trees) if (t.alive) t.strain.fill(0); return; }
      const g = this.grid, w = Math.floor(this.rnd() * 4), dir = w * PI / 2, gust = this.gust = P.gumbel(this.rnd(), this.world.wind), q = P.airDensity(this.world) / 2, A2 = g.cell * g.cell, pass = new Float32Array(g.nx * g.ny * g.nz), { nx, ny, nz } = g, along = w % 2 ? ny : nx, across = w % 2 ? nx : ny;
      for (let k = 0; k < nz; k++) for (let b = 0; b < across; b++) {     // LAW: air that has lost its push cannot push again, so a crown never takes more than the wind that meets it
        const at = a => { const e = w < 2 ? a : along - 1 - a; return (k * ny + (w % 2 ? e : b)) * nx + (w % 2 ? b : e); }; let L = 0; if (g.wrap) { for (let a = 0; a < along; a++) L += g.even[at(a)]; L /= 2; }
        for (let a = 0; a < along; a++) { const c = at(a), l = g.even[c]; pass[c] = Math.exp(-P.DRAG_LEAF * (L + l / 2) / A2); L += l; }
      }
      for (const t of this.trees) {
        if (!t.alive) continue; t.weigh(this.world.gravity); t.own = Float64Array.from(t.W); for (let i = 0; i < t.n; i++) if (t.p[i] >= 0) t.own[t.p[i]] -= t.W[i];
        const f = new Float64Array(t.n), wx = Math.cos(dir), wy = Math.sin(dir); for (let i = 0; i < t.n; i++) { const U = P.windAt(t.z[i], gust), h = Math.sqrt(Math.max(0, 1 - (t.dx[i] * wx + t.dy[i] * wy) ** 2)); f[i] = q * U * U * pass[t.cell[i]] * (P.DRAG_LEAF * (t.leaf[i] + t.flat[i] * t.len[i]) * P.fold(U) + P.DRAG_WOOD * 2 * Math.sqrt(t.area[i] * t.many[i] / PI) * t.len[i] * h); }
        t.push = f.reduce((a, b) => a + b, 0); t.storm(f, dir);
      }
    }
    year() {
      if (!this.trees.some(t => t.alive)) { this.years++; return; }
      this.lightUp(); this.drink();
      for (const t of this.trees) if (t.alive) { t.settleCarbon(t.gross, this.leafKind); for (const q of t.tips) { q.dark = t.light[q.n] < 0.035 && q.idle < 2 ? q.dark + 1 : 0; if (q.dark > 2) q.live = false; } t.tips = t.tips.filter(q => q.live); }   // SIMPLE: a branch in deep shade is not fed by the rest (Sprugel et al. 1991)
      for (const t of this.trees) if (t.alive) { const m = t.load1 = t.buckling(this.world.gravity, 12); if (m > 1) { const a = this.rnd() * 2 * PI, n = t.n, wx = new Float64Array(n), wy = new Float64Array(n); let big = 0; for (let i = 0; i < n; i++) big = Math.max(big, Math.abs(t.mode[i])); for (let i = 0; i < n; i++) { const w = (t.mode[i] - (t.p[i] < 0 ? 0 : t.mode[t.p[i]])) / big * 0.25; wx[i] = w * Math.cos(a); wy[i] = w * Math.sin(a); } t.bend(wx, wy); t.buckled = (t.buckled || 0) + 1; } t.sag(this.world.gravity, m > 0.4 ? 10 : 3); }
      this.blow();
      for (const t of this.trees) {
        if (!t.alive) { t.age++; continue; }
        for (let k = 0; k < ROUNDS && t.alive; k++) t.grow();
        if (t.alive) { t.measure(); t.send(); t.planRing(); t.ring(); t.tidy(); }
        t.age++;
      }
      this.years++;
    }
  }
  /* One tree in the open, grown for some years. each(tree, year) is called after every year. */
  function growTree(genes, o = {}) { const s = new Site({ world: o.world, trees: [{ genes, seed: o.seed ?? 1, cap: o.cap }], seed: o.seed ?? 1, fine: o.fine, still: o.still }), t = s.trees[0]; t.site = s; for (let y = 0; y < (o.years || 30) && t.alive; y++) { s.year(); if (o.each) o.each(t, y); } if (t.alive) t.measure(); return t; }
  /* The parts of a tree that can be seen, 19 numbers for each place: foot, end, radius at the foot and end, leaf area, leaf size, blade width, side direction, flower, the place below, wood density, birth, leaf mass per area. */
  const SHOW = 19;
  function picture(t) {
    const kid = new Float64Array(t.n), from = new Int32Array(t.n), num = new Uint8Array(t.n), want = i => t.many[i] < 1.5 ? 1 : Math.min(6, Math.round(t.many[i])); let total = 0; for (let i = t.n - 1; i > 0; i--) if (t.area[i] / t.many[i] > kid[t.p[i]]) kid[t.p[i]] = t.area[i] / t.many[i];
    let even = 0; for (let i = 0; i < t.n; i++) even += want(i); const most = even > 9000 ? 9000 / even : 1; for (let i = 0; i < t.n; i++) { num[i] = Math.max(1, Math.round(want(i) * most)); from[i] = total; total += num[i]; }
    const o = new Float32Array(total * SHOW), off = new Float32Array(total * 3), goal = new Float32Array(total * 3), deep = new Uint16Array(total), FAN = 4;      // a bundle is drawn as up to 6 twigs, spread as far apart as the real ones; only for looks
    for (let i = 0; i < t.n; i++) {
      const q = t.p[i], c = num[i], N = t.many[i], r = Math.sqrt(t.area[i] / PI / N), e = kid[i] ? Math.sqrt(Math.min(kid[i], t.area[i] / N) / PI) : r * 0.7;
      for (let m = 0; m < c; m++) {
        const k = (from[i] + m) * SHOW, w = (from[i] + m) * 3, pq = q < 0 ? 0 : (from[q] + m % num[q]) * 3; let ax = q < 0 ? 0 : off[pq], ay = q < 0 ? 0 : off[pq + 1], az = q < 0 ? 0 : off[pq + 2]; o[k] = (q < 0 ? 0 : t.x[q]) + ax; o[k + 1] = (q < 0 ? 0 : t.y[q]) + ay; o[k + 2] = (q < 0 ? 0 : t.z[q]) + az;
        const fresh = q < 0 || N > 1.01 * t.many[q]; let gx = 0, gy = 0, gz = 0, d = 1; if (!fresh) { gx = goal[pq]; gy = goal[pq + 1]; gz = goal[pq + 2]; d = deep[from[q] + m % num[q]] + 1; }
        else if (c > 1 && m) { const h = 1 - 2 * ((m * 0.618 + t.axis[i] * 0.37) % 1), a = t.axis[i] * 1.7 + m * 2.4, s = t.span[i] * 1.2, g = Math.sqrt(1 - h * h) * s; gx = g * Math.cos(a); gy = g * Math.sin(a); gz = h * s * 0.7; }
        goal[w] = gx; goal[w + 1] = gy; goal[w + 2] = gz; deep[from[i] + m] = d; if (d <= FAN) { ax += gx / FAN; ay += gy / FAN; az = Math.max(az + gz / FAN, 0.05 - t.z[i]); }
        off[w] = ax; off[w + 1] = ay; off[w + 2] = az; o[k + 3] = t.x[i] + ax; o[k + 4] = t.y[i] + ay; o[k + 5] = Math.max(0, t.z[i] + az); o[k + 6] = r; o[k + 7] = e; o[k + 8] = t.leaf[i] / c; o[k + 9] = t.size[i]; o[k + 10] = t.flat[i] / c; o[k + 11] = t.ux[i]; o[k + 12] = t.uy[i]; o[k + 13] = t.uz[i]; o[k + 14] = t.flower[i]; o[k + 15] = q; o[k + 16] = t.rho[i]; o[k + 17] = t.born[i]; o[k + 18] = t.lma[i];
      }
    }
    return o;
  }
  return { USUAL: { years: 25, cap: 2000 }, Tree, Site, growTree, picture, SHOW, ROUNDS, PIPE, RING, STEP };
});
