/* Ant trails: scent on a floor that spreads and fades, and ants that choose their way by smell.
   No drawing, no libraries. Works in a page (window.AntTrails) and in Node.

   LAW   Scent spreads by diffusion and fades at a steady rate: dc/dt = D (d2c/dx2 + d2c/dz2) - c / life.
   FIT   The choice between ways: chance of a way is proportional to (k + scent)^2, with k = 20 marks (Deneubourg and others 1990, for the
         Argentine ant; the power 2 was also found for Lasius niger by Beckers and others).
   MEASURED  Life of a Lasius niger trail: 47 minutes (Beckers and others 1993).
   FIT   Each step of a walking ant uses the power 3, because ants that waver blur the choice: at a fork the walkers then follow the published
         curve within 0.02 (tests/test.js checks it). It was set on that curve, not on the double bridge.
   MADE  How far the scent spreads (about one cell in its life), three feelers 45 degrees apart, and how much ants waver. */
(function (root) {
  'use strict';
  const LIFE = 47 * 60, K = 20, T = { POWER: 3 };
  class Scent {
    constructor(W, Z, o = {}) { this.W = W; this.Z = Z; this.life = o.life || LIFE; this.D = o.D ?? 1 / (2 * LIFE); this.c = new Float32Array(W * Z); this.b = new Float32Array(W * Z); this.wall = o.wall || null; this.sum = 0; }
    add(x, z, m) { const i = (x | 0) + this.W * (z | 0); if (i >= 0 && i < this.c.length) { this.c[i] += m; this.sum += m; } }
    at(x, z) { x |= 0; z |= 0; return x < 0 || z < 0 || x >= this.W || z >= this.Z ? 0 : this.c[x + this.W * z]; }
    // What a feeler smells: the marks across a patch 3 cells (12 mm) wide, per cell of path. One ant walking by adds 1, so k counts ants, as in the paper.
    near(x, z) { x |= 0; z |= 0; const { W, Z, c } = this; let s = 0; for (let b = Math.max(0, z - 1); b <= Math.min(Z - 1, z + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(W - 1, x + 1); a++) s += c[a + W * b]; return s / 3; }
    // Explicit steps, split so that they stay stable; nothing leaks through the edges or walls.
    step(dt) {
      if (this.sum < 1e-6) return; const { W, Z, D, wall } = this, n = Math.max(1, Math.ceil(D * dt / 0.2)), r = D * dt / n, f = Math.exp(-dt / n / this.life);
      for (let q = 0; q < n; q++) { const c = this.c, b = this.b; let s = 0;
        for (let z = 0; z < Z; z++) for (let x = 0; x < W; x++) { const i = x + W * z, v = c[i]; if (wall && wall[i]) { b[i] = 0; continue; } let d = 0;
          if (x > 0 && !(wall && wall[i - 1])) d += c[i - 1] - v; if (x < W - 1 && !(wall && wall[i + 1])) d += c[i + 1] - v; if (z > 0 && !(wall && wall[i - W])) d += c[i - W] - v; if (z < Z - 1 && !(wall && wall[i + W])) d += c[i + W] - v;
          s += b[i] = (v + r * d) * f; }
        this.c = b; this.b = c; this.sum = s; } }
  }
  /* One choice of heading. a: {x, z, dir}. Returns the new heading.
     smell(x, z): scent there. blocked(x, z): a wall. pull: optional heading the ant is drawn to, with strength. k: below this scent an ant hardly notices. */
  function steer(a, smell, blocked, rnd, k = K, pull = null, strength = 0, waver = 0.35, reach = 2.4, power = T.POWER) {
    const A = [0, -Math.PI / 4, Math.PI / 4], w = [0, 0, 0]; let s = 0;
    for (let q = 0; q < 3; q++) { const d = a.dir + A[q], x = a.x + Math.cos(d) * reach, z = a.z + Math.sin(d) * reach; if (blocked(x, z) || blocked(a.x + Math.cos(d) * 0.8, a.z + Math.sin(d) * 0.8)) continue;
      const c = k + smell(x, z); w[q] = Math.pow(c, power) * (q ? 0.35 : 1) * (pull === null ? 1 : Math.exp(strength * Math.cos(d - pull))); s += w[q]; }
    if (!s) {                                                                             // a wall ahead: take the smallest turn that is open, and only then turn back
      const open = A => { const d = a.dir + A, c = Math.cos(d), s = Math.sin(d); return !blocked(a.x + c * 0.8, a.z + s * 0.8) && !blocked(a.x + c * 1.6, a.z + s * 1.6) && !blocked(a.x + c * reach, a.z + s * reach); };
      for (let A = Math.PI / 12; A < 2.2; A += Math.PI / 12) { const v = [-A, A].map(q => open(q) ? Math.pow(k + smell(a.x + Math.cos(a.dir + q) * reach, a.z + Math.sin(a.dir + q) * reach), power) * (pull === null ? 1 : Math.exp(strength * Math.cos(a.dir + q - pull))) : 0); if (v[0] + v[1]) return a.dir + (rnd() * (v[0] + v[1]) < v[0] ? -A : A); }
      return a.dir + Math.PI + (rnd() - 0.5); }
    let u = rnd() * s, q = 0; while (q < 2 && (u -= w[q]) > 0) q++; if (!w[q]) q = w[0] ? 0 : w[1] ? 1 : 2;
    return a.dir + A[q] * 0.7 + (rnd() - 0.5) * waver; }

  /* The double bridge of Goss, Aron, Deneubourg and Pasteels (1989): a nest and food joined by a short and a long branch.
     MEASURED there, as retold in arXiv 2611.02997: 20 s to cross the short branch, forks at 30 degrees, and 0.5 to 1.7 ants a second (here 1.1 crossing, both ways together). */
  class Bridge {
    constructor(o = {}) {
      const m = this.m = 1.6, W = this.W = 192, Z = this.Z = 96; this.rnd = o.rnd || Math.random; this.wall = new Uint8Array(W * Z).fill(1); this.k = o.k || K; this.speed = o.speed || 5; this.flow = o.flow || 0.55; this.most = o.ants || 300; this.mark = o.mark ?? 1; this.sense = o.sense ?? 1.5;
      const equal = o.equal, z0 = equal ? 48 : 28, up = 17.3 * 0.58 * m, X = P => P.map(([x, z]) => [30 + (x - 30) * m, z0 + (z - 18) * m]);
      const S = this.short = [[30, z0], [30 + 30 * m, z0 - up * 1.73], [30 + 60 * m, z0]], L = this.long = equal ? S.map(([x, z]) => [x, 2 * z0 - z]) : X([[30, 18], [46, 27.3], [46, 47.05], [55, 47.05], [55, 30], [65, 30], [65, 47.05], [74, 47.05], [74, 27.3], [90, 18]]);
      const cut = P => { let len = 0; for (let q = 1; q < P.length; q++) { const [a, b] = P[q - 1], [c, d] = P[q], l = Math.hypot(c - a, d - b); len += l; for (let t = 0; t <= l; t += 0.25) { const x = a + (c - a) * t / l, z = b + (d - b) * t / l; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) this.wall[Math.round(x) + u + W * (Math.round(z) + v)] = 0; } } return len; };
      cut([[4, z0], [30, z0]]); this.far = 30 + 60 * m; cut([[this.far, z0], [this.far + 25, z0]]); this.lengths = [cut(S), cut(L)]; this.z0 = z0; this.ratio = this.lengths[1] / this.lengths[0];
      this.scent = new Scent(W, Z, { wall: this.wall, life: o.life, D: o.D }); this.ants = []; this.t = 0; this.next = 0; this.inside = this.most; this.passed = []; this.fed = 0; }
    blocked(x, z) { x = Math.round(x); z = Math.round(z); return x < 0 || z < 0 || x >= this.W || z >= this.Z || this.wall[x + this.W * z] === 1; }
    step(dt = 0.25) {
      const r = this.rnd; this.t += dt; if (this.inside > 0 && r() < this.flow * dt) { this.inside--; this.ants.push({ x: 5, z: this.z0 + r() * 2 - 1, dir: 0, food: 0, side: 0, stay: 0 }); }
      const smell = (x, z) => this.scent.near(Math.round(x), Math.round(z)), wall = (x, z) => this.blocked(x, z);
      for (const a of this.ants) { if (a.stay > 0) { a.stay -= dt; continue; }
        a.dir = steer(a, smell, wall, r, this.k, a.food ? Math.PI : 0, this.sense); const d = this.speed * dt, x = a.x + Math.cos(a.dir) * d, z = a.z + Math.sin(a.dir) * d; if (wall(x, z)) { a.dir += (r() - 0.5) * 2; continue; }
        a.x = x; a.z = z; this.scent.add(Math.round(x), Math.round(z), this.mark * d);
        const side = x > 27 + 30 * this.m && x < 33 + 30 * this.m ? (z < this.z0 ? 1 : 2) : 0; if (side && side !== a.side) { this.passed.push([this.t, side]); a.side = side; } if (x < 34 || x > this.far - 4) a.side = 0;
        if (!a.food && x > this.far + 23) { a.food = 1; a.dir = Math.PI; a.stay = 5; this.fed++; } else if (a.food && x < 6) { a.gone = true; this.inside++; } else if (!a.food && x < 5) a.dir = 0; }
      this.ants = this.ants.filter(a => !a.gone); this.next += dt; if (this.next >= 2) { this.scent.step(this.next); this.next = 0; } }
    // Share of crossings on the short branch since time t0
    share(t0 = 0) { let s = 0, n = 0; for (const [t, k] of this.passed) if (t >= t0) { n++; s += k === 1; } return n ? s / n : 0.5; }
  }
  Object.assign(T, { Scent, steer, Bridge, LIFE, K });
  if (typeof module !== 'undefined') module.exports = T; else root.AntTrails = T;
})(typeof self !== 'undefined' ? self : this);
