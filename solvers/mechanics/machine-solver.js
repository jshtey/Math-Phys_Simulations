/* Motion of any flat machine made of masses, rigid bars, discs, springs, dampers, ropes over pulleys, sliders and motors.
   No page code and no drawing. Global MachineSolver, or require() in Node.   Units: m, kg, s, N, rad. y points up.

   METHOD
   Every part is written with the x, y of points ("nodes") alone, so no angles are integrated:
     - a uniform bar of mass m with ends A, B has exactly the kinetic energy m/6 (vA.vA + vA.vB + vB.vB) while |AB| is fixed;
     - a uniform disc with center C and rim point R has m/2 vC.vC + m/4 |vR - vC|^2 while |CR| is fixed.
     - a point fixed on that disc is p = (1-w) C + w R, with places written as complex numbers x + iy and w = u + iv a constant.
   So the mass matrix M is constant ("natural coordinates"). Rods, pins, slots, ropes and held motors are constraints g(q, t) = 0:
        M a = Q - G' lam,      G a = gamma        (Newton with Lagrange multipliers; lam are the real forces the parts carry)
   solved at every stage of an adaptive Runge-Kutta 5(4) step (Dormand and Prince). After each step the positions and speeds are
   projected back onto the constraints, in the mass metric, so rods keep their length to about 1e-10 m.
   Too many constraints (redundant) and positions where they line up (dead center) make G M^-1 G' singular. It is solved by
   the proximal iteration  x += (A + eps I)^-1 (b - A x), which needs no rank decision and goes to the smallest set of forces.
   Things that switch (a rope going slack or taut, a slot end, dry friction sticking or sliding, a rope leaving its pulley)
   are events: the step is cut at the moment it happens, then the new state is chosen so that every law holds.

   LAWS THAT ARE STATED, NOT DERIVED
     spring    F = k (d - L0);   twisting spring  T = -k (angle - rest angle)
     damper    F = -c d';        pin and slot friction can have the same viscous form
     dry       Coulomb: sliding friction mu |N| against the motion; sticks while the force needed is at most mus |N|
     motor     'line': T = T0 (1 - w/w0), the straight torque-speed line of a DC motor;  'hold': w = w0 exactly, whatever torque it takes
     impact    Newton's rule, rebound speed = e x approach speed. e = 0 for a rope snapping taut, `bounce` for slot ends

   LIMITS  Flat. Parts pass through each other. Ropes are weightless and don't stretch; pulleys are weightless and frictionless
   (their center can have mass). No dry-friction impulse during an impact. Endless tiny bounces are cut off (see gather). Dense linear algebra: fine to about 150 constraints.
   Springs much stiffer than k/m = 1e7 1/s^2 make the steps very short: this is an explicit method.

   SPEC (plain JSON)
     g, bounce, nodes: [{x, y, m, fixed, vx, vy, r (pulley radius), shake: {a, f, dir}}]          dir in rad, f in Hz
     parts: {t:'bar', a, b, m, L}            uniform rigid bar; m = 0 is a weightless rod. L is measured when left out
            {t:'disc', a, b, m, L}           uniform disc, center a, rim point b
            {t:'spring', a, b, k, L0, c}     {t:'damper', a, b, c}
            {t:'rope', via:[n0, n1, ..., nk], side:[0, +-1, ..., 0], L}     goes over the pulleys n1..; +1: passes on their left
            {t:'slide', p, a, b, mu, mus, c, stops}     p stays on the line a-b, which may move. stops: distance kept from each end
            {t:'on', p, a, b, s}             p is a pin fixed on the bar a-b at the fraction s
            {t:'peg', p, a, b, u, v}         p is a point fixed on the wheel with center a and rim point b, at u (b-a) + v (b-a turned left).
                                             Any number of them. |u + iv| = 1 is the rim
            {t:'weld', a:[i,j], b:[k,l]}     the angle between two bars stays (b null: the angle with the ground)
            {t:'twist', a:[i,j], b, k, c, rest}         twisting spring and/or viscous pin friction between two bars, or a bar and the ground
            {t:'motor', a:[i,j], b, w, T, law:'line'|'hold'}
*/
(function (root) {
'use strict';
const { sqrt, abs, max, min, hypot, atan2, PI, cos, sin, sign } = Math;

// Dormand and Prince 5(4): the same numbers as ode/ode-solver.js
const RK = [[1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]];
const RC = [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1], RE = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

const near = (a, ref) => a + 2 * PI * Math.round((ref - a) / (2 * PI));   // the same angle, on the turn closest to ref

function choleskyInPlace(A, n) {
  for (let j = 0; j < n; j++) {
    let d = A[j * n + j]; for (let k = 0; k < j; k++) d -= A[j * n + k] ** 2;
    if (!(d > 0)) return false; d = A[j * n + j] = sqrt(d);
    for (let i = j + 1; i < n; i++) { let v = A[i * n + j]; for (let k = 0; k < j; k++) v -= A[i * n + k] * A[j * n + k]; A[i * n + j] = v / d; }
  }
  return true;
}
function cholSolve(L, n, b) {
  for (let i = 0; i < n; i++) { let v = b[i]; for (let k = 0; k < i; k++) v -= L[i * n + k] * b[k]; b[i] = v / L[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let v = b[i]; for (let k = i + 1; k < n; k++) v -= L[k * n + i] * b[k]; b[i] = v / L[i * n + i]; }
}
function rankOf(A0, n, tol) {   // pivoted Cholesky of a scaled Gram matrix; tol compares squared sines
  const A = Float64Array.from(A0), left = Array.from({ length: n }, (_, i) => i); let r = 0;
  while (left.length) {
    let p = 0; for (let i = 1; i < left.length; i++) if (A[left[i] * n + left[i]] > A[left[p] * n + left[p]]) p = i;
    const c = left[p], d = A[c * n + c]; if (!(d > tol)) break; r++; left.splice(p, 1);
    for (const i of left) { const q = A[i * n + c] / d; for (const j of left) A[i * n + j] -= q * A[c * n + j]; }
  }
  return r;
}
function invert(M, n) {
  const A = Float64Array.from(M), B = new Float64Array(n * n); for (let i = 0; i < n; i++) B[i * n + i] = 1;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (abs(A[r * n + c]) > abs(A[p * n + c])) p = r;
    if (!(abs(A[p * n + c]) > 0)) return null;
    for (let k = 0; k < n; k++) { let q = A[p * n + k]; A[p * n + k] = A[c * n + k]; A[c * n + k] = q; q = B[p * n + k]; B[p * n + k] = B[c * n + k]; B[c * n + k] = q; }
    const d = A[c * n + c]; for (let k = 0; k < n; k++) { A[c * n + k] /= d; B[c * n + k] /= d; }
    for (let r = 0; r < n; r++) if (r !== c) { const q = A[r * n + c]; if (q) for (let k = 0; k < n; k++) { A[r * n + k] -= q * A[c * n + k]; B[r * n + k] -= q * B[c * n + k]; } }
  }
  return B;
}

const LIGHT = 0.01;         // kg given to a loose joint that nothing gives mass to; listed in machine.notes
const GAP = 0.04;           // m: a knot stops this far from the rim of a pulley
const WORKS = ['damp', 'dry', 'motor', 'hand'];

class Machine {
  /* o.tol: error allowed per step, as a length in m and a matching speed. o.hmax: longest step in s. */
  constructor(spec, o = {}) {
    this.spec = spec; this.tol = o.tol ?? 1e-8; this.hmax = o.hmax ?? 0.02; this.project = o.project ?? true; this.baumgarte = o.baumgarte ?? 0;
    this.g = spec.g ?? 9.81; this.bounce = spec.bounce ?? 0.5; this.notes = [];
    this.build(); this.reset();
  }

  // ---------- from the parts to masses, rows (constraints) and forces ----------
  build() {
    const S = this.spec, n = this.n = S.nodes.length, M = new Float64Array(n * n), P = S.nodes;
    const len = (a, b) => hypot(P[a].x - P[b].x, P[a].y - P[b].y), add = (i, j, v) => { M[i * n + j] += v; if (i !== j) M[j * n + i] += v; };
    this.rows = []; this.springs = []; this.twists = []; this.ropes = []; this.slides = []; this.partRow = S.parts.map(() => null);
    P.forEach((p, i) => add(i, i, max(0, p.m || 0)));
    const row = (type, idx, more) => { const r = { type, idx, gx: new Float64Array(idx.length), gy: new Float64Array(idx.length), g: 0, gam: 0, vt: 0, lam: 0, one: false, ...more }; this.rows.push(r); return r; };
    this.held = P.map(p => !!p.fixed && !p.shake);
    P.forEach((p, i) => { if (p.shake) { const s = p.shake; for (const ax of [0, 1]) row('path', [i], { ax, at: ax ? p.y : p.x, amp: s.a * (ax ? sin(s.dir ?? PI / 2) : cos(s.dir ?? PI / 2)), w: 2 * PI * s.f, motor: true }); } });
    S.parts.forEach((p, k) => {
      const mine = r => (this.partRow[k] = r), angle = (a, b, more) => row('angle', b ? [a[0], a[1], b[0], b[1]] : [a[0], a[1]], { scale: len(a[0], a[1]), ref: 0, ...more });
      if (p.t === 'bar') { const m = max(0, p.m || 0); add(p.a, p.a, m / 3); add(p.b, p.b, m / 3); add(p.a, p.b, m / 6); mine(row('dist', [p.a, p.b], { L: p.L ?? len(p.a, p.b) })); }
      else if (p.t === 'disc') { const m = max(0, p.m || 0); add(p.a, p.a, 1.5 * m); add(p.b, p.b, m / 2); add(p.a, p.b, -m / 2); mine(row('dist', [p.a, p.b], { L: p.L ?? len(p.a, p.b) })); }
      else if (p.t === 'spring') this.springs.push({ k: p.k, L0: p.L0 ?? len(p.a, p.b), c: p.c || 0, a: p.a, b: p.b, part: k });
      else if (p.t === 'damper') this.springs.push({ k: 0, L0: 0, c: p.c, a: p.a, b: p.b, part: k });
      else if (p.t === 'on') for (const ax of [0, 1]) mine(row('on', [p.p, p.a, p.b], { ax, s: p.s }));
      else if (p.t === 'peg') for (const ax of [0, 1]) mine(row('peg', [p.p, p.a, p.b], { ax, u: p.u, v: p.v }));
      else if (p.t === 'weld') mine(angle(p.a, p.b, { w: 0 }));
      else if (p.t === 'twist') this.twists.push({ a: p.a, b: p.b || null, k: p.k || 0, c: p.c || 0, rest: p.rest ?? null, ref: 0, part: k });
      else if (p.t === 'motor') { if (p.law === 'hold') mine(angle(p.a, p.b, { w: p.w, motor: true })); else this.twists.push({ a: p.a, b: p.b || null, w: p.w, T: abs(p.T), motor: true, ref: 0, part: k }); }
      else if (p.t === 'slide') {
        const r = mine(row('line', [p.p, p.a, p.b], {})), s = { part: k, normal: r, mu: p.mu || 0, mus: max(p.mus ?? p.mu ?? 0, p.mu || 0), c: p.c || 0, mode: 0, p: p.p, a: p.a, b: p.b };
        s.along = this.rows.pop() && row('along', [p.p, p.a], { a: p.a, b: p.b, slide: s, dir: 1, stick: true }); this.rows.splice(this.rows.length - 1, 0, r); this.slides.push(s);
        if (p.stops != null) for (const dir of [-1, 1]) row('along', [p.p, p.a], { a: p.a, b: p.b, dir, one: true, stop: p.stops, on: false, bounce: true, part: k });
      }
      else if (p.t === 'rope') {
        const via = p.via, uniq = [...new Set(via)], R = { part: k, via, side: via.map((v, i) => i && i < via.length - 1 ? (p.side?.[i] || 0) : 0), r: via.map((v, i) => i && i < via.length - 1 ? P[v].r || 0 : 0), on: via.map(() => true), wrap: via.map(() => 0), off: via.map(() => 0), shut: via.map(() => false), seg: [] };
        R.row = mine(row('rope', uniq, { rope: R, slot: via.map(v => uniq.indexOf(v)), L: p.L ?? null, one: true, on: false, part: k })); this.ropes.push(R);
        if (via.length > 2) for (let j = 1; j < via.length; j++) for (let i = 0; i < j; i++) if (via[i] !== via[j]) row('apart', [via[i], via[j]], { d: R.r[i] + R.r[j] + GAP, one: true, on: false, part: k, rope: R, i, j });   // a knot can't run through a pulley
      }
    });
    // a row that touches only held nodes can do nothing
    this.rows = this.rows.filter(r => r.idx.some(i => !this.held[i]));
    /* A weightless pin on a bar: its speed is (1-s) vA + s vB, so a little of the bar's own kinetic energy can be written on the pin
       instead. The motion is exactly the same, and M can be inverted. */
    /* The same for a weightless point on a wheel, v_p = (1-w) vC + w vR with complex w. |v_p|^2 then mixes x and y, so M gets an
       imaginary part B (M + iB is Hermitian, and M stays constant). share: well below the smallest mass the wheel's two points have. */
    const B = new Float64Array(n * n), bare = S.parts.filter(p => p.t === 'peg' && !this.held[p.p] && !(M[p.p * n + p.p] > 1e-9)), seen = new Set(); this.skew = null;
    const least = (a, b) => { const x = M[a * n + a], z = M[b * n + b], w = M[a * n + b]; return this.held[a] ? z : this.held[b] ? x : (x + z) / 2 - sqrt((x - z) ** 2 / 4 + w * w); }, amount = p => (1 - p.u) ** 2 + p.u ** 2 + 2 * p.v ** 2;
    const shares = bare.map(p => { const mates = bare.filter(q => q.a === p.a && q.b === p.b); return this.held[p.a] && this.held[p.b] ? 0 : 0.1 * least(p.a, p.b) / mates.reduce((v, q) => v + amount(q), 0); });
    bare.forEach((p, k) => { const m = shares[k], u = p.u, v = p.v; if (!(m > 1e-9) || seen.has(p.p)) return; seen.add(p.p); add(p.p, p.p, m); add(p.a, p.a, -m * ((1 - u) ** 2 + v * v)); add(p.b, p.b, -m * (u * u + v * v)); add(p.a, p.b, -m * (u * (1 - u) - v * v)); if (v) { B[p.a * n + p.b] -= m * v; B[p.b * n + p.a] += m * v; this.skew = B; } });
    const pins = S.parts.filter(p => p.t === 'on' && !this.held[p.p] && !(M[p.p * n + p.p] > 1e-9));
    for (const p of pins) { const A = M[p.a * n + p.a], Z = M[p.b * n + p.b], s = p.s, m = 0.1 * min(A > 0 || !this.held[p.a] ? A : Infinity, Z > 0 || !this.held[p.b] ? Z : Infinity) / pins.length;
      if (m > 1e-9 && m < Infinity) { add(p.p, p.p, m); add(p.a, p.a, -m * (1 - s) ** 2); add(p.b, p.b, -m * s * s); add(p.a, p.b, -m * s * (1 - s)); } }
    for (let i = 0; i < n; i++) if (!this.held[i] && !(M[i * n + i] > 1e-9)) { M[i * n + i] += LIGHT; this.notes.push({ kind: 'light', node: i }); }
    const free = this.free = []; for (let i = 0; i < n; i++) if (!this.held[i]) free.push(i);
    const f = free.length, Mf = new Float64Array(f * f); free.forEach((a, i) => free.forEach((b, j) => { Mf[i * f + j] = M[a * n + b]; }));
    const W = this.Mi = new Float64Array(n * n); let V = null;
    if (this.skew) {      // (M + iB)^-1 through the real matrix [[M, -B], [B, M]] of twice the size
      const d = 2 * f, R = new Float64Array(d * d); free.forEach((a, i) => free.forEach((b, j) => { R[i * d + j] = R[(f + i) * d + f + j] = Mf[i * f + j]; R[(f + i) * d + j] = B[a * n + b]; R[i * d + f + j] = -B[a * n + b]; }));
      const I = invert(R, d); V = new Float64Array(n * n); free.forEach((a, i) => free.forEach((b, j) => { W[a * n + b] = I[i * d + j]; V[a * n + b] = I[(f + i) * d + j]; }));
    } else { const I = f ? invert(Mf, f) : Mf; free.forEach((a, i) => free.forEach((b, j) => { W[a * n + b] = I[i * f + j]; })); }
    this.Vi = V; this.linked = free.map(a => [a, free.filter(b => W[a * n + b] !== 0 || V && V[a * n + b] !== 0)]);
    this.M = M; this.total = 0; for (const a of free) for (const b of free) this.total += M[a * n + b];
    this.weightOf = new Float64Array(n); for (const a of free) for (let b = 0; b < n; b++) this.weightOf[a] += M[a * n + b];   // how much of the weight each node carries
    this.sideOf = new Float64Array(n); if (this.skew) for (const a of free) for (let b = 0; b < n; b++) this.sideOf[a] -= B[a * n + b];     // and the part of it that goes with x
    this.D = 4 * n + WORKS.length; const v = () => new Float64Array(this.D);
    this.K = Array.from({ length: 7 }, v); this.tmp = v(); this.fx = new Float64Array(n); this.fy = new Float64Array(n);
    this.size = max(0.1, ...P.map(p => hypot(p.x - P[0].x, p.y - P[0].y)));
  }

  reset() {
    const P = this.spec.nodes, n = this.n, y = this.y = new Float64Array(this.D);
    P.forEach((p, i) => { y[2 * i] = p.x; y[2 * i + 1] = p.y; if (!this.held[i]) { y[2 * n + 2 * i] = p.vx || 0; y[2 * n + 2 * i + 1] = p.vy || 0; } });
    this.t = 0; this.h = 1e-3; this.jerk = 0; this.grab = null; this.events = 0; this.steps = 0; this.evals = 0; this.stop = null; this.fight = 0; this.log = null; this.recent = [];
    for (const r of this.rows) { r.on = !r.one && !r.stick; r.lam = 0; if (r.type === 'angle') { r.ref = 0; const a = this.angleOf(y, r.idx); r.ref = a; r.at = a; } }
    for (const w of this.twists) { w.ref = 0; w.ref = this.angleOf(y, w.b ? [...w.a, ...w.b] : w.a); w.th0 = w.rest ?? w.ref; if (w.rest != null) { w.ref = near(w.ref, w.rest); } }
    for (const R of this.ropes) {
      R.on.fill(true); R.off.fill(0); R.shut.fill(false); R.wrap.fill(0); this.sides(R, y); this.path(R, y, true);
      if (R.row.L == null) R.row.L = R.len;
    }
    // put the parts together, then make the starting speeds agree with the constraints
    this.list(); this.assembled = this.fixPosition(y, 60) < 1e-7;
    for (const r of this.rows) if (r.one) { this.evalRow(r, y, 0); r.on = r.g > -1e-7; }
    if (this.rows.some(r => r.on && r.one)) { this.list(); this.assembled = this.fixPosition(y, 60) < 1e-7; }
    if (this.assembled) { this.remember(y); const v = y.slice(); this.meet(null, true); if (this.fight > 1e-6) { y.set(v); this.stop = 'fight'; } else { this.settle(); if (this.fight > 1e-6 && this.act.some(r => r.motor)) this.stop = 'fight'; } }
    else this.stop = 'apart';
    this.E0 = this.energy().E; this.jerk = 0; for (let i = 0; i < WORKS.length; i++) y[4 * n + i] = 0;
    return this;
  }

  // which way round each pulley: the side that wraps less than half a turn, when the spec doesn't say
  sides(R, y) {
    for (let i = 1; i < R.via.length - 1; i++) if (!R.side[i]) {
      const [a, b, c] = [R.via[i - 1], R.via[i], R.via[i + 1]], ux = y[2 * b] - y[2 * a], uy = y[2 * b + 1] - y[2 * a + 1], wx = y[2 * c] - y[2 * b], wy = y[2 * c + 1] - y[2 * b + 1];
      R.side[i] = ux * wy - uy * wx > 0 ? -1 : 1;
    }
  }

  /* The shortest path of a rope over its pulleys: straight pieces that touch the rims, and arcs. When a piece runs along u with
     its normal n (u turned left), n . (C2 - C1) = s1 r1 - s2 r2 fixes its direction. */
  path(R, y, first) {
    const { via, side, r, on } = R; let i = 0, len = 0, pu = null, pv = 0; R.seg.length = 0;
    while (i < via.length - 1) {
      let j = i + 1; while (!on[j]) j++;
      const a = via[i], b = via[j], dx = y[2 * b] - y[2 * a], dy = y[2 * b + 1] - y[2 * a + 1], d2 = dx * dx + dy * dy, c = side[i] * r[i] - side[j] * r[j], l = sqrt(max(d2 - c * c, 1e-12)), D2 = max(d2, 1e-12);
      const ux = (l * dx + c * dy) / D2, uy = (l * dy - c * dx) / D2;       // so that u.D = l and (-uy, ux).D = c
      if (pu !== null) { let w = -side[i] * atan2(pu * uy - pv * ux, pu * ux + pv * uy); if (first) { w = (w + 4 * PI) % (2 * PI); if (w > 5.6) w -= 2 * PI; } else w = near(w, R.wrap[i]); R.now = R.now || []; R.now[i] = w; len += r[i] * w; if (first) R.wrap[i] = w; }
      R.seg.push([i, j, ux, uy, l]); len += l; pu = ux; pv = uy; i = j;
    }
    return (R.len = len);
  }
  // a pulley the rope has left: how far the straight piece passes from the rim (negative: it would cut into it)
  clear(R, i, y) {
    const s = R.seg.find(s => s[0] < i && s[1] > i); if (!s) return 1; const a = R.via[s[0]], q = R.via[i], x = y[2 * q] - y[2 * a], z = y[2 * q + 1] - y[2 * a + 1], n = -s[3] * x + s[2] * z, along = s[2] * x + s[3] * z;
    if (along < 0 || along > s[4]) return 1; const dn = n - R.side[s[0]] * R.r[s[0]]; R.off[i] = dn > 0 ? -1 : 1; return abs(dn) - R.r[i];
  }

  angleOf(y, id) { const a = atan2(y[2 * id[1] + 1] - y[2 * id[0] + 1], y[2 * id[1]] - y[2 * id[0]]); return id.length === 2 ? a : a - atan2(y[2 * id[3] + 1] - y[2 * id[2] + 1], y[2 * id[3]] - y[2 * id[2]]); }

  // g, its gradient and gamma (so that G a = gamma keeps g'' = 0), and vt (so that G v = vt)
  evalRow(r, y, t) {
    const N = 2 * this.n, id = r.idx, gx = r.gx, gy = r.gy; let a, b, dx, dy, ex, ey, d; r.vt = 0;
    switch (r.type) {
      case 'dist': case 'apart':
        a = 2 * id[0]; b = 2 * id[1]; dx = y[b] - y[a]; dy = y[b + 1] - y[a + 1]; d = max(sqrt(dx * dx + dy * dy), 1e-9); dx /= d; dy /= d; ex = y[N + b] - y[N + a]; ey = y[N + b + 1] - y[N + a + 1];
        { const w = dx * ey - dy * ex, s = r.type === 'dist' ? 1 : -1; r.g = s === 1 ? d - r.L : r.d - d; gx[0] = -s * dx; gy[0] = -s * dy; gx[1] = s * dx; gy[1] = s * dy; r.gam = -s * w * w / d; } if (r.rope && !r.on && !r.rope.seg.some(q => q[0] === r.i && q[1] === r.j)) r.g = -1; break;   // only neighbors along the rope can meet
      case 'on': { const s = r.s, c = r.ax; a = 2 * id[0] + c; r.g = y[a] - (1 - s) * y[2 * id[1] + c] - s * y[2 * id[2] + c]; const G = c ? gy : gx; G[0] = 1; G[1] = s - 1; G[2] = -s; r.gam = 0; } break;
      case 'peg': { const { u, v, ax } = r; a = 2 * id[1]; b = 2 * id[2]; dx = y[b] - y[a]; dy = y[b + 1] - y[a + 1]; const G = ax ? gy : gx, O = ax ? gx : gy, z = ax ? -v : v;
        r.g = y[2 * id[0] + ax] - y[a + ax] - u * (ax ? dy : dx) + z * (ax ? dx : dy); G[0] = 1; G[1] = u - 1; G[2] = -u; O[1] = -z; O[2] = z; r.gam = 0; } break;
      case 'path': { const p = r.w * t, G = r.ax ? gy : gx; G[0] = 1; r.g = y[2 * id[0] + r.ax] - r.at - r.amp * sin(p); r.vt = r.amp * r.w * cos(p); r.gam = -r.amp * r.w * r.w * sin(p); } break;
      case 'angle': {
        let gam = 0; for (let k = 0; k < id.length; k += 2) { const s = k ? -1 : 1; a = 2 * id[k]; b = 2 * id[k + 1]; dx = y[b] - y[a]; dy = y[b + 1] - y[a + 1]; const l2 = max(dx * dx + dy * dy, 1e-18); ex = y[N + b] - y[N + a]; ey = y[N + b + 1] - y[N + a + 1];
          const q = s * r.scale / l2; gx[k] = q * dy; gy[k] = -q * dx; gx[k + 1] = -q * dy; gy[k + 1] = q * dx; gam += q * 2 * (dx * ex + dy * ey) * (dx * ey - dy * ex) / l2; }
        r.gam = gam; r.g = r.scale * (near(this.angleOf(y, id), r.ref) - r.at - r.w * t); r.vt = r.scale * r.w; } break;
      case 'line': {
        const p = 2 * id[0]; a = 2 * id[1]; b = 2 * id[2]; ex = y[b] - y[a]; ey = y[b + 1] - y[a + 1]; dx = y[p] - y[a]; dy = y[p + 1] - y[a + 1]; const L = max(sqrt(ex * ex + ey * ey), 1e-9);
        r.g = (ex * dy - ey * dx) / L; gx[0] = -ey / L; gy[0] = ex / L; gx[2] = dy / L; gy[2] = -dx / L; gx[1] = -gx[0] - gx[2]; gy[1] = -gy[0] - gy[2];
        r.gam = -2 * ((y[N + b] - y[N + a]) * (y[N + p + 1] - y[N + a + 1]) - (y[N + b + 1] - y[N + a + 1]) * (y[N + p] - y[N + a])) / L; } break;
      case 'along': {
        const p = 2 * id[0], s = r.dir; a = 2 * r.a; b = 2 * r.b; ex = y[b] - y[a]; ey = y[b + 1] - y[a + 1]; const L = max(sqrt(ex * ex + ey * ey), 1e-9); ex /= L; ey /= L; dx = y[p] - y[a]; dy = y[p + 1] - y[a + 1];
        gx[0] = s * ex; gy[0] = s * ey; gx[1] = -s * ex; gy[1] = -s * ey; const w = (ex * (y[N + b + 1] - y[N + a + 1]) - ey * (y[N + b] - y[N + a])) / L, x = ex * dx + ey * dy;
        r.gam = -s * w * (ex * (y[N + p + 1] - y[N + a + 1]) - ey * (y[N + p] - y[N + a])); r.g = r.stick ? 0 : s < 0 ? r.stop - x : x - (L - r.stop); } break;
      case 'rope': {
        const R = r.rope; this.path(R, y); gx.fill(0); gy.fill(0); let gam = 0;
        for (const [i, j, ux, uy, l] of R.seg) { const p = r.slot[i], q = r.slot[j]; gx[q] += ux; gy[q] += uy; gx[p] -= ux; gy[p] -= uy; a = N + 2 * R.via[i]; b = N + 2 * R.via[j]; const w = ux * (y[b + 1] - y[a + 1]) - uy * (y[b] - y[a]); gam -= w * w / l; }
        r.gam = gam; r.g = R.len - (r.L ?? R.len); } break;
    }
  }
  list() { this.act = this.rows.filter(r => r.on); const m = this.act.length; if (!this.A || this.A.length < m * m) { this.A = new Float64Array(m * m); this.A0 = new Float64Array(m * m); } }
  rate(r, y) { let v = 0; const N = 2 * this.n; for (let k = 0; k < r.idx.length; k++) { const i = N + 2 * r.idx[k]; v += r.gx[k] * y[i] + r.gy[k] * y[i + 1]; } return v; }

  // A = G M^-1 G', scaled to a unit diagonal. The rows must be evaluated.
  factor() {
    const act = this.act, m = act.length, n = this.n, W = this.Mi, V = this.Vi, A = this.A, A0 = this.A0, s = this.scl = this.scl && this.scl.length >= m ? this.scl : new Float64Array(m + 8);
    for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) {
      const p = act[i], q = act[j]; let v = 0;
      for (let a = 0; a < p.idx.length; a++) { const ia = p.idx[a] * n, gx = p.gx[a], gy = p.gy[a]; for (let b = 0; b < q.idx.length; b++) { const w = W[ia + q.idx[b]]; if (w) v += w * (gx * q.gx[b] + gy * q.gy[b]); if (V) v -= V[ia + q.idx[b]] * (gx * q.gy[b] - gy * q.gx[b]); } }
      A0[i * m + j] = v;
    }
    for (let i = 0; i < m; i++) s[i] = A0[i * m + i] > 1e-14 ? 1 / sqrt(A0[i * m + i]) : 0;
    for (let i = 0; i < m; i++) { for (let j = 0; j < i; j++) { const v = A0[i * m + j] * s[i] * s[j]; A0[i * m + j] = A0[j * m + i] = v; A[i * m + j] = v; } A0[i * m + i] = s[i] ? 1 : 0; A[i * m + i] = 1 + EPS; }
    if (!choleskyInPlace(A, m)) { for (let i = 0; i < m; i++) { for (let j = 0; j < i; j++) A[i * m + j] = A0[i * m + j]; A[i * m + i] = 1 + 1e-6; } choleskyInPlace(A, m); }
  }
  solve(b, x) {   // A x = b with the proximal iteration; returns how badly the equations contradict each other
    const m = this.act.length, A = this.A, A0 = this.A0, s = this.scl, r = this.res = this.res && this.res.length >= m ? this.res : new Float64Array(m + 8); let top = 0, bad = 0;
    for (let i = 0; i < m; i++) { b[i] *= s[i]; x[i] = 0; top = max(top, abs(b[i])); }
    if (top === 0) return 0;
    for (let k = 0; k < 6; k++) {
      bad = 0; for (let i = 0; i < m; i++) { let v = b[i]; for (let j = 0; j < m; j++) v -= A0[i * m + j] * x[j]; r[i] = v; bad = max(bad, abs(v)); }
      if (bad < 1e-13 * top) break; cholSolve(A, m, r); for (let i = 0; i < m; i++) x[i] += r[i];
    }
    for (let i = 0; i < m; i++) x[i] *= s[i];
    return bad / top;
  }
  give(out, off, r, f) { for (let k = 0; k < r.idx.length; k++) { const i = r.idx[k], x = f * r.gx[k], y = f * r.gy[k], V = this.Vi; for (const j of this.near(i)) { const w = this.Mi[i * this.n + j]; out[off + 2 * j] += w * x; out[off + 2 * j + 1] += w * y; if (V) { const q = V[i * this.n + j]; out[off + 2 * j] += q * y; out[off + 2 * j + 1] -= q * x; } } } }   // out += M^-1 G' f
  near(i) { if (!this.nb) { this.nb = Array.from({ length: this.n }, () => []); for (const [a, l] of this.linked) this.nb[a] = l; } return this.nb[i]; }

  // ---------- the equations of motion ----------
  rhs(t, y, out) {
    const n = this.n, N = 2 * n, fx = this.fx, fy = this.fy, act = this.act, m = act.length; this.evals++;
    let damp = 0, dry = 0, motor = 0, hand = 0;
    for (let i = 0; i < n; i++) { fx[i] = -this.g * this.sideOf[i]; fy[i] = -this.g * this.weightOf[i]; }
    for (const s of this.springs) {
      const a = 2 * s.a, b = 2 * s.b; let dx = y[b] - y[a], dy = y[b + 1] - y[a + 1]; const d = max(sqrt(dx * dx + dy * dy), 1e-9); dx /= d; dy /= d;
      const v = dx * (y[N + b] - y[N + a]) + dy * (y[N + b + 1] - y[N + a + 1]), f = s.f = s.k * (d - s.L0) + s.c * v; damp += s.c * v * v; s.d = d;
      fx[s.a] += f * dx; fy[s.a] += f * dy; fx[s.b] -= f * dx; fy[s.b] -= f * dy;
    }
    for (const w of this.twists) {
      const ends = w.b ? [[w.a, 1], [w.b, -1]] : [[w.a, 1]]; let om = 0;
      for (const e of ends) { const a = 2 * e[0][0], b = 2 * e[0][1], dx = y[b] - y[a], dy = y[b + 1] - y[a + 1], l2 = e[2] = max(dx * dx + dy * dy, 1e-18); e[3] = dx; e[4] = dy; om += e[1] * (dx * (y[N + b + 1] - y[N + a + 1]) - dy * (y[N + b] - y[N + a])) / l2; }
      let T; if (w.motor) { const s = sign(w.w) || 1; T = w.T * (s - om / max(abs(w.w), 1e-6)); motor += T * om; }
      else { T = -w.c * om; damp += w.c * om * om; if (w.k) T -= w.k * (near(this.angleOf(y, w.b ? [...w.a, ...w.b] : w.a), w.ref) - w.th0); }
      w.om = om; w.torque = T;
      for (const e of ends) { const q = e[1] * T / e[2], X = -q * e[4], Y = q * e[3]; fx[e[0][1]] += X; fy[e[0][1]] += Y; fx[e[0][0]] -= X; fy[e[0][0]] -= Y; }
    }
    for (const s of this.slides) {      // viscous friction along the slot
      const a = 2 * s.a, b = 2 * s.b, p = 2 * s.p; let ex = y[b] - y[a], ey = y[b + 1] - y[a + 1]; const L = max(sqrt(ex * ex + ey * ey), 1e-9); s.ex = ex /= L; s.ey = ey /= L;
      s.v = ex * (y[N + p] - y[N + a]) + ey * (y[N + p + 1] - y[N + a + 1]); s.x = ex * (y[p] - y[a]) + ey * (y[p + 1] - y[a + 1]); s.L = L;
      if (s.c) { const f = -s.c * s.v; damp += s.c * s.v * s.v; fx[s.p] += f * ex; fy[s.p] += f * ey; fx[s.a] -= f * ex; fy[s.a] -= f * ey; }
    }
    if (this.grab) {
      const G = this.grab; let x = -G.x, z = -G.y, vx = 0, vz = 0; for (const [i, w, q = 0] of G.on) { x += w * y[2 * i] - q * y[2 * i + 1]; z += w * y[2 * i + 1] + q * y[2 * i]; vx += w * y[N + 2 * i] - q * y[N + 2 * i + 1]; vz += w * y[N + 2 * i + 1] + q * y[N + 2 * i]; }
      let X = -G.k * x - G.c * vx, Y = -G.k * z - G.c * vz; const q = hypot(X, Y), cap = G.max ?? Infinity; if (q > cap) { X *= cap / q; Y *= cap / q; } hand = X * vx + Y * vz; for (const [i, w, q = 0] of G.on) { fx[i] += w * X + q * Y; fy[i] += w * Y - q * X; }
    }
    for (let i = 0; i < N; i++) { out[i] = y[N + i]; out[N + i] = 0; }
    for (let i = 0; i < n; i++) if (!this.held[i]) for (const j of this.near(i)) { const w = this.Mi[i * n + j]; out[N + 2 * j] += w * fx[i]; out[N + 2 * j + 1] += w * fy[i]; if (this.Vi) { const q = this.Vi[i * n + j]; out[N + 2 * j] += q * fy[i]; out[N + 2 * j + 1] -= q * fx[i]; } } else { out[2 * i] = 0; out[2 * i + 1] = 0; }
    if (m) {
      const b = this.b = this.b && this.b.length >= m ? this.b : new Float64Array(m + 8), x = this.x = this.x && this.x.length >= m ? this.x : new Float64Array(m + 8), bg = this.baumgarte;
      for (let i = 0; i < m; i++) { const r = act[i]; this.evalRow(r, y, t); b[i] = this.rate(r, out) - r.gam; if (bg) b[i] += 2 * bg * (this.rate(r, y) - r.vt) + bg * bg * r.g; }
      this.factor(); this.fight = this.solve(b, x); for (let i = 0; i < m; i++) act[i].lam = x[i];
      this.slideFriction(m, out);
      for (let i = 0; i < m; i++) { const r = act[i]; this.give(out, N, r, -r.lam); if (r.motor) motor -= r.lam * r.vt; }
    }
    for (const s of this.slides) { if (s.mode) { const f = s.f = -s.mode * s.mu * abs(s.normal.lam); this.push(out, N, s, f); dry -= f * s.v; } else s.f = s.along.on ? -s.along.lam : 0; }
    const o = 4 * n; out[o] = damp; out[o + 1] = dry; out[o + 2] = motor; out[o + 3] = hand;
  }
  push(out, N, s, f) { const r = PUSH; r.idx[0] = s.p; r.idx[1] = s.a; r.gx[0] = s.ex; r.gy[0] = s.ey; r.gx[1] = -s.ex; r.gy[1] = -s.ey; this.give(out, N, r, f); }
  /* Coulomb friction mu |N| depends on the very forces being solved for. lam is linear in the friction forces, so with one
     extra solve for each sliding part this is a small exact system in |N|, repeated only if a normal force changes sides. */
  slideFriction(m, out) {
    const S = this.slides.filter(s => s.mode && s.mu); if (!S.length) return; const q = S.length, act = this.act, N = 2 * this.n;
    const at = S.map(s => act.indexOf(s.normal)), base = Float64Array.from(this.x.subarray(0, m)), resp = S.map(s => {
      const acc = new Float64Array(this.D); this.push(acc, N, s, -s.mode * s.mu); const b = new Float64Array(m), x = new Float64Array(m); for (let i = 0; i < m; i++) b[i] = this.rate(act[i], acc); this.solve(b, x); return x; });
    let sg = at.map(i => sign(base[i]) || 1), F = null;
    for (let k = 0; k < 8; k++) {      // N_i - sum_j resp_j[i] sg_j N_j = base_i,  |N_j| = sg_j N_j
      const Z = new Float64Array(q * q); for (let i = 0; i < q; i++) for (let j = 0; j < q; j++) Z[i * q + j] = (i === j) - resp[j][at[i]] * sg[j];
      const I = invert(Z, q); if (!I) { this.paradox = true; break; } F = at.map((_, i) => at.reduce((v, a, j) => v + I[i * q + j] * base[a], 0)); const s2 = F.map((v, i) => sign(v) || sg[i]); if (s2.every((v, i) => v === sg[i])) break; sg = s2; if (k === 7) this.paradox = true;
    }
    if (!F) return; for (let i = 0; i < m; i++) { let v = base[i]; for (let j = 0; j < q; j++) v += resp[j][i] * abs(F[j]); act[i].lam = v; }
  }

  // ---------- back onto the constraints ----------
  fixPosition(y, tries = 4) {
    const m = this.act.length; if (!m) return 0; let worst = 0; const b = new Float64Array(m), x = new Float64Array(m), t = this.tt ?? this.t;
    for (let k = 0; ; k++) {
      worst = 0; for (let i = 0; i < m; i++) { const r = this.act[i]; this.evalRow(r, y, t); b[i] = r.g; worst = max(worst, abs(r.g)); }
      if (worst < 1e-11 || k >= tries) return worst;
      this.factor(); this.solve(b, x); let top = 0; const d = new Float64Array(2 * this.n); for (let i = 0; i < m; i++) this.give(d, 0, this.act[i], -x[i]);
      for (const v of d) top = max(top, abs(v)); const c = min(1, 0.3 * this.size / max(top, 1e-300)); for (let i = 0; i < d.length; i++) y[i] += c * d[i];
    }
  }
  fixSpeed(y) {
    const m = this.act.length; if (!m) return 0; const b = new Float64Array(m), x = new Float64Array(m); let worst = 0;
    for (let i = 0; i < m; i++) { const r = this.act[i]; this.evalRow(r, y, this.tt ?? this.t); b[i] = this.rate(r, y) - r.vt; worst = max(worst, abs(b[i])); }
    if (worst < 1e-12) return worst; this.factor(); const bad = this.solve(b, x); for (let i = 0; i < m; i++) this.give(y, 2 * this.n, this.act[i], -x[i]); return bad;
  }
  remember(y) {
    for (const r of this.rows) if (r.type === 'angle') r.ref = near(this.angleOf(y, r.idx), r.ref);
    for (const w of this.twists) w.ref = near(this.angleOf(y, w.b ? [...w.a, ...w.b] : w.a), w.ref);
    for (const R of this.ropes) { this.path(R, y); for (let i = 1; i < R.via.length - 1; i++) if (R.on[i]) R.wrap[i] = R.now[i]; else if (R.shut[i] && this.clear(R, i, y) > 0) R.shut[i] = false; }
  }

  // ---------- switching ----------
  /* Speeds just after something snaps taut or hits a stop: v+ = v - M^-1 G' P with P >= 0 on the one-sided rows, and rebound e.
     hit = null: only make the speeds agree with the constraints. */
  meet(hit, start) {
    const y = this.y, n = this.n, N = 2 * n, K0 = this.energy().K, one = this.rows.filter(r => r.one && r.on), was = new Map();
    for (const s of this.slides) s.along.on = false;
    this.list(); for (const r of this.act) { this.evalRow(r, y, this.t); was.set(r, this.rate(r, y)); }
    const v0 = y.slice(N, 2 * N); let motor = 0;
    for (let k = 0; k < 4 * one.length + 4; k++) {
      y.set(v0, N); this.list(); const m = this.act.length, b = new Float64Array(m), x = new Float64Array(m);
      this.act.forEach((r, i) => { const u = was.get(r); b[i] = u - r.vt; if (r === hit && r.bounce && u > 0.02) b[i] += this.bounce * u; });
      if (m) { for (const r of this.act) this.evalRow(r, y, this.t); this.factor(); this.fight = this.solve(b, x); this.act.forEach((r, i) => this.give(y, N, r, -x[i])); }
      let low = -1e-12 * max(1, ...x.map(abs)), out = null; this.act.forEach((r, i) => { if (r.one && x[i] < low) { low = x[i]; out = r; } });
      if (out) { out.on = false; continue; }
      let high = 1e-9, back = null; for (const r of one) if (!r.on) { this.evalRow(r, y, this.t); const v = this.rate(r, y); if (v > high) { high = v; back = r; } }
      motor = 0; this.act.forEach((r, i) => { if (r.motor) motor -= x[i] * r.vt; });
      if (back) { back.on = true; continue; } break;
    }
    if (hit && hit.on && hit.bounce && was.get(hit) > 0.02) hit.on = false;   // it rebounds
    const K1 = this.energy().K; if (!start) { y[4 * n + 2] += motor; this.jerk += K0 + motor - K1; }
    for (const s of this.slides) { s.along.on = false; s.mode = 0; if (s.mu || s.mus) { this.evalRow(s.along, y, this.t); const v = this.rate(s.along, y); s.mode = abs(v) > 1e-9 ? sign(v) : 0; s.along.on = !s.mode; } }
  }
  /* Choose which one-sided parts carry load and which slides stick, so that every inequality holds with the accelerations. */
  settle() {
    const y = this.y, N = 2 * this.n; this.paradox = false; const tiny = 1e-9 * max(1, this.total * this.g); let calm = false;
    for (const s of this.slides) if (s.mu || s.mus) s.along.on = !s.mode;
    for (let k = 0; k < 80 && !calm; k++) {
      this.list(); this.rhs(this.t, y, this.K[0]); calm = true; let worst = tiny, who = null;
      for (const r of this.act) if (r.one && -r.lam > worst) { worst = -r.lam; who = r; if (k > 30) break; }
      if (who) { who.on = false; calm = false; continue; }
      for (const r of this.rows) if (r.one && !r.on) { this.evalRow(r, y, this.t); if (r.g > -1e-8 && abs(this.rate(r, y) - r.vt) < 1e-7) { const a = this.rate(r, this.shift(this.K[0])) - r.gam; if (a > 1e-7) { r.on = true; calm = false; break; } } }
      if (!calm) continue;
      for (const s of this.slides) if (s.along.on && abs(s.along.lam) > s.mus * abs(s.normal.lam) + tiny) { s.mode = sign(s.along.lam); s.along.on = false; calm = false; break; }
    }
    if (!calm) this.paradox = true; this.fresh = true;
  }
  shift(a) { return a; }   // rate() reads the second half of a state, which in a derivative holds the accelerations

  /* What could switch: [key, value], where a value below zero at the end of a step means that it did. */
  watch(y) {
    const out = [];
    for (const r of this.rows) if (r.one) { if (r.on) out.push([r, 'let go', r.lam, 1e-9 * max(1, this.total * this.g)]); else { this.evalRow(r, y, this.tt); out.push([r, 'catch', -r.g, 1e-10]); } }
    for (const s of this.slides) if (s.mu || s.mus) { if (s.mode) { this.evalRow(s.along, y, this.tt); out.push([s, 'stop', s.mode * this.rate(s.along, y), 1e-10]); } else out.push([s, 'slip', s.mus * abs(s.normal.lam) - abs(s.along.lam), 1e-9 * max(1, this.total * this.g)]); }
    for (const R of this.ropes) { this.path(R, y); for (let i = 1; i < R.via.length - 1; i++) if (R.r[i] > 0) { if (R.on[i]) out.push([R, 'lift' + i, R.now[i], 1e-10]); else if (!R.shut[i]) out.push([R, 'land' + i, this.clear(R, i, y), 1e-10]); } }
    return out;
  }
  /* Two contacts can knock each other loose by ever smaller amounts, endlessly often in a finite time. After 12 switches within
     3 ms, every contact with a gap under 0.03 mm and a speed under 5 cm/s is closed at once. The energy goes into `jerk`. */
  gather(y) {
    for (const r of this.rows) if (r.one && !r.on) { this.evalRow(r, y, this.t); if (r.g > -3e-5 && abs(this.rate(r, y)) < 0.05) r.on = true; }
    const H0 = this.energy(); this.list(); this.fixPosition(y); this.fixSpeed(y); const H1 = this.energy(); this.jerk += H0.E - H1.E; this.gathered = (this.gathered || 0) + 1; this.recent.length = 0; this.settle();
  }
  flip(who, what, y) {
    const before = this.jerk; this.events++; const q = this.recent; q.push(this.t); if (q.length > 12) q.shift();
    if (what === 'let go') { who.on = false; this.settle(); }
    else if (what === 'catch') { who.on = true; this.meet(who); this.list(); if (this.project) { this.fixPosition(y); } this.settle(); }
    else if (what === 'stop') { who.mode = 0; who.along.on = true; this.list(); this.fixSpeed(y); this.settle(); }
    else if (what === 'slip') { this.settle(); if (!who.mode) { who.mode = sign(who.along.lam) || 1; who.along.on = false; this.list(); this.rhs(this.t, y, this.K[0]); } }
    else if (what.startsWith('lift')) { who.on[+what.slice(4)] = false; who.wrap[+what.slice(4)] = 0; this.settle(); }
    else { const i = +what.slice(4), c = this.clear(who, i, y); if (abs(c) < 1e-6 * who.r[i] + 1e-8) { who.on[i] = true; who.side[i] = who.off[i]; who.wrap[i] = 0; } else who.shut[i] = true; this.settle(); }
    if (q.length === 12 && this.t - q[0] < 3e-3) this.gather(y);
    if (this.log) this.log.push({ t: this.t, what, part: who.part, lost: this.jerk - before });
  }

  // ---------- stepping ----------
  trial(h) {     // one Runge-Kutta step from this.y into this.tmp; returns the error over the tolerance
    const { y, K, tmp, D, n } = this, N = 2 * n;
    for (let s = 1; s < 7; s++) { const a = RK[s - 1]; for (let i = 0; i < D; i++) { let v = 0; for (let j = 0; j < s; j++) v += a[j] * K[j][i]; tmp[i] = y[i] + h * v; } this.rhs(this.t + RC[s - 1] * h, tmp, K[s]); }
    let e = 0; const sp = sqrt(this.g / this.size) + 1; for (let i = 0; i < 2 * N; i++) { let v = 0; for (let j = 0; j < 7; j++) v += RE[j] * K[j][i]; e = max(e, abs(h * v) / (this.tol * (i < N ? 1 : sp + abs(y[i])))); }
    this.tt = this.t + h; return Number.isFinite(e) ? e : 1e9;
  }
  // One step of at most `most` seconds. Returns the time it covered.
  step(most) {
    const { y, K, tmp } = this; if (!this.fresh) { this.settle(); }
    for (let tries = 0; ; tries++) {
      let h = min(this.h, most, this.hmax); if (h < 1e-11 && h < most) { this.stop = this.fight > 1e-6 ? 'fight' : 'stuck'; return 0; }
      let e = this.trial(h); const grow = e > 0 ? min(4, max(0.15, 0.9 * Math.pow(e, -0.2))) : 4;
      if (e > 1) { this.h = h * grow; continue; }
      if (this.fight > 1e-6 && this.act.some(r => r.motor)) { this.stop = 'fight'; return 0; }     // a held motor turning a machine that can't turn: no answer exists
      let hit = this.watch(tmp).filter(w => w[2] < -w[3]), done = null;
      if (hit.length) {     // find when the first of them happened, by cutting the step
        let lo = 0, hi = h, k = 0; done = hit[0];
        const start = new Map(); if (hi > 1e-12) { this.trial(1e-9 * h); for (const w of this.watch(tmp)) start.set(w[0], [w[1], w[2]]); }
        let flo = null, fhi = null;
        for (; k < 60 && hi - lo > 1e-12 * max(1, this.t); k++) {
          let m = (lo + hi) / 2; if (hit.length === 1 && flo !== null && fhi !== null && k % 3) { const q = lo + (hi - lo) * flo / (flo - fhi); if (q > lo && q < hi) m = min(max(q, lo + 0.01 * (hi - lo)), hi - 0.01 * (hi - lo)); if (k % 3 === 2) m = min(hi - 1e-3 * (hi - lo), q + 0.02 * (hi - lo)); }
          this.trial(m); const now = this.watch(tmp), bad = now.filter(w => w[2] < -w[3]);
          if (bad.length) { hi = m; hit = bad; done = bad[0]; fhi = bad[0][2]; if (abs(fhi) < 10 * done[3]) break; } else { lo = m; const w = now.find(w => w[0] === done[0] && w[1] === done[1]); flo = w ? w[2] : null; }
        }
        h = hi; this.trial(h); this.watch(tmp);
      }
      const t0 = this.t; this.t = this.tt = t0 + h; y.set(tmp); this.steps++;
      if (this.project && !(done && done[1] === 'catch')) this.correct(y); else if (!this.project) { const s = K[0]; K[0] = K[6]; K[6] = s; }
      else { this.correct(y); }
      this.remember(y); this.tt = undefined;
      if (h === this.h || grow < 1) this.h = min(this.hmax, h * grow); 
      if (done) { this.flip(done[0], done[1], y); if (h < 1e-10) this.tight = (this.tight || 0) + 1; else this.tight = 0; if (this.tight > 200) this.stop = 'stuck'; }
      else if (this.project && this.act.length) this.rhs(this.t, y, K[0]);
      else if (this.project) { const s = K[0]; K[0] = K[6]; K[6] = s; }
      return h;
    }
  }
  correct(y) { const g = this.fixPosition(y), v = this.fixSpeed(y); if (!(g < 1e-5)) this.stop = 'stuck'; return v; }
  /* Move on by dt. ms: give up after that many milliseconds and return the time still owed. */
  advance(dt, ms = Infinity) {
    let left = dt; const t0 = ms < Infinity ? now() : 0;
    while (left > 1e-12 && !this.stop) { left -= this.step(left); if (ms < Infinity && now() - t0 > ms) break; }
    return left > 1e-12 ? left : 0;
  }
  /* Move the whole machine a little in a random allowed direction, back onto its constraints. For starting a twin a hair apart.
     Returns the largest shift of any node, or 0 when it can't move. */
  nudge(size, seed = 7) {
    if (this.stop) return 0; const y = this.y, y0 = y.slice(), N = 2 * this.n; let q = seed * 7919 + 1; for (let i = N; i < 2 * N; i++) y[i] = 0;
    for (const i of this.free) for (const c of [0, 1]) { q = (q * 16807) % 2147483647; y[N + 2 * i + c] = q / 2147483647 - 0.5; }
    const vt = this.rows.map(r => r.w); for (const r of this.act) { this.evalRow(r, y, this.t); if (r.motor) { r.w = 0; if (r.amp) { r.keep = r.amp; r.amp = 0; } } }
    this.fixSpeed(y); let top = 0; for (let i = N; i < 2 * N; i++) top = max(top, abs(y[i])); if (top > 1e-6) for (let i = 0; i < N; i++) y[i] += size * y[N + i] / top;
    this.rows.forEach((r, i) => { if (r.motor) { r.w = vt[i]; if (r.keep) { r.amp = r.keep; r.keep = 0; } } });
    for (let i = N; i < 2 * N; i++) y[i] = y0[i]; this.fixPosition(y, 40); this.remember(y); this.meet(null, true); this.settle(); this.E0 = this.energy().E; this.jerk = 0; for (let i = 2 * N; i < this.D; i++) y[i] = 0; this.touch();
    let far = 0; for (let i = 0; i < N; i++) far = max(far, abs(y[i] - y0[i])); return far;
  }
  touch() { this.fresh = false; this.h = min(this.h, 1e-3); }     // after a change to this.grab or this.y
  /* Hold on to the machine: on = [[node, weight], ...] with weights that add to 1; a third number turns the
     weight, so that any spot of a wheel can be held: [[C, 1-u, -v], [R, u, v]]. The hand is a damped spring to x, y. */
  hold(on, x, y, k, c, most) { this.grab = on ? { on, x, y, k, c, max: most } : null; this.touch(); }

  // ---------- readings ----------
  energy() {
    const { y, n, M, skew: B } = this, N = 2 * n; let K = 0, H = 0, U = 0;
    for (const i of this.free) { H += this.g * (this.weightOf[i] * y[2 * i + 1] + this.sideOf[i] * y[2 * i]); for (const j of this.free) { if (B) K -= B[i * n + j] * (y[N + 2 * i] * y[N + 2 * j + 1] - y[N + 2 * i + 1] * y[N + 2 * j]) / 2; const m = M[i * n + j]; if (m) K += m * (y[N + 2 * i] * y[N + 2 * j] + y[N + 2 * i + 1] * y[N + 2 * j + 1]) / 2; } }
    for (const s of this.springs) if (s.k) U += s.k * (hypot(y[2 * s.a] - y[2 * s.b], y[2 * s.a + 1] - y[2 * s.b + 1]) - s.L0) ** 2 / 2;
    for (const w of this.twists) if (w.k) U += w.k * (near(this.angleOf(y, w.b ? [...w.a, ...w.b] : w.a), w.ref) - w.th0) ** 2 / 2;
    const o = 4 * n, r = { K, H, U, V: H + U, E: K + H + U, damp: y[o], dry: y[o + 1], motor: y[o + 2], hand: y[o + 3], jerk: this.jerk };
    r.lost = r.damp + r.dry + r.jerk; r.put = r.motor + r.hand; r.error = r.E - (this.E0 ?? r.E) + r.lost - r.put; return r;   // error: energy that no law accounts for
  }
  drift() { let w = 0; for (const r of this.act) { this.evalRow(r, this.y, this.t); if (r.g) w = max(w, abs(r.g)); } return w; }
  tension(part) { const r = this.partRow[part]; if (r) return r.on ? r.lam : 0; const s = this.springs.find(s => s.part === part); return s ? s.f : 0; }

  /* Counting freedom.
       dof        ways to move, with ropes counted as slack        taut   ways to move with the ropes that are taut now
       extra      constraints more than needed: the forces inside aren't unique, though the motion is
       special    a dead center or lined-up position: one small nudge changes the count
       mobile     false when no finite motion exists, even if the count says otherwise */
  analyze() {
    const y0 = this.y.slice(), save = this.rows.map(r => r.on), free = 2 * this.free.length;
    const count = (y, ropes) => { this.rows.forEach((r, i) => { r.on = r.one ? ropes && save[i] : !r.stick; }); this.list(); const m = this.act.length; if (!m) return { m, rank: 0 }; for (const r of this.act) this.evalRow(r, y, this.t); this.factor(); const A = new Float64Array(m * m); for (let i = 0; i < m * m; i++) A[i] = this.A0[i]; return { m, rank: rankOf(A, m, 1e-9) }; };
    const nudged = (size, seed) => {    // a random allowed speed, a finite move along it, and back onto the constraints
      const y = y0.slice(), N = 2 * this.n; let q = seed; for (const i of this.free) for (const c of [0, 1]) { q = (q * 16807) % 2147483647; y[N + 2 * i + c] = q / 2147483647 - 0.5; }
      const vt = this.act.map(r => r.vt); const m = this.act.length; if (m) { const b = new Float64Array(m), x = new Float64Array(m); this.act.forEach((r, i) => { this.evalRow(r, y, this.t); b[i] = this.rate(r, y); }); this.factor(); this.solve(b, x); this.act.forEach((r, i) => this.give(y, N, r, -x[i])); }
      let top = 0; for (let i = N; i < 2 * N; i++) top = max(top, abs(y[i])); if (top < 1e-6) return null; for (let i = 0; i < N; i++) y[i] += size * y[N + i] / top; const off = this.fixPosition(y, 40); let far = 0; for (let i = 0; i < N; i++) far = max(far, abs(y[i] - y0[i])); return { y, far, off };
    };
    const A = count(y0, false), dof = free - A.rank, d = 0.02 * this.size; let mobile = false, extra = A.m - A.rank, special = false;
    if (dof > 0) for (const s of [11, 222, 3333, 44444]) { const q = nudged(d, s); if (q && q.off < 1e-8 && q.far > 0.25 * d) { mobile = true; const B = count(q.y, false); if (B.rank > A.rank) { special = true; extra = A.m - B.rank; } break; } }
    const real = special ? free - (A.m - extra) : dof, B = count(y0, true), taut = free - B.rank;
    this.rows.forEach((r, i) => { r.on = save[i]; }); this.list(); this.y.set(y0); this.path && this.ropes.forEach(R => this.path(R, y0));
    this.fresh = false; return { dof: mobile || dof === 0 ? real : 0, counted: dof, taut: max(0, taut), extra: max(0, extra), special, mobile, constraints: A.m, coordinates: free };
  }
}
const EPS = 1e-10, PUSH = { idx: [0, 0], gx: [0, 0], gy: [0, 0] };
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

const api = { Machine, LIGHT, GAP };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MachineSolver = api;
})(typeof self !== 'undefined' ? self : this);
