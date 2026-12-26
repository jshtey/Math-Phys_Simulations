/* Motion of a long rope loop that runs over towers, around two wheels, and carries hanging loads.
   No page code and no drawing. Global RopeLoop, or require() in Node.   Units: m, kg, s, N, rad. y points up.

   GEOMETRY  x runs along the line from the low station to the high one, y is up, z is sideways.
     Two strands share the towers: strand 0 moves toward +x when the rope runs forward, strand 1 comes back.
     Inside a station the rope is level and goes around a wheel; only its length and mass count there.

   METHOD
     The rope is cut into N equal pieces of unstretched length h. Their masses sit in N points that move with the rope.
     Between two points the rope is a straight elastic string with tension T = EA (L / h - 1), never below 0.
     Where a string crosses a tower, L is the shortest way around the tower's row of wheels, taken as an arc of radius R. So the
     rope slides over towers without any point having to sit on one, the tower's load is T times the change in direction, and the
     energy stays a smooth function of the positions. A point on the arc may slide along it or lift off, but can't sink in.
     The rope that has gone into a station is counted by one number per wheel (how far it has run), so the first and last string
     of each strand change their unstretched length as the rope runs. Points join and leave the strand half a piece from the end.
     (In the literature this is an arbitrary Lagrangian-Eulerian, or sliding, cable element.)
     Hanging loads are point masses on rigid weightless hangers, free to swing both ways: a spherical pendulum on a moving pivot.
     Time stepping is Verlet with the hangers and arcs as exact constraints (SHAKE). It is explicit, so the step must be shorter
     than the time a stretch wave takes through one piece, h / sqrt(EA / mass per m). The solver picks a safe step.

   LAWS THAT ARE STATED, NOT DERIVED
     grip of the drive wheel   Euler-Eytelwein: T1 / T2 <= exp(mu * wrap angle), with the rope's centrifugal pull taken off both sides.
                               Below that the rope moves with the rim. Above it, it slides, and the pull is the limit. One mu for both.
     tower wheels              rolling drag = roll * load
     damping                   three small viscous terms: strings, sideways-to-the-rope motion, hanger pivots
     air                       1/2 rho CdA w^2 on the loads and 1/2 rho 1.2 d w^2 on the bare rope, w = wind minus own speed

   LIMITS  The rope doesn't bend stiffly or twist. Sideways motion of the rope is linear (small angles) and doesn't add tension.
     A string crosses at most one tower: keep towers more than 3 h apart. Tower wheels have no mass. The low wheel never slips.
     The weight of up to half a piece at each end of a strand is not counted (under 0.1% of the tension at 5 m pieces).
     Rope inside a station counts as unstretched. Points can't hit the ground: check the clearance yourself. Hangers are weightless.
*/
(function (root) {
'use strict';
const { sqrt, abs, max, min, hypot, atan2, acos, PI, cos, sin, exp, ceil, floor, round } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

class RopeLoop {
  /* spec:
     lo, hi        {x, y}: where the rope goes into the low and the high station
     supports      [{x, y, side, tilt, R}]: side +1 carries the rope from below, -1 holds it down from above, 0 does both.
                   tilt: angle of the line there (rad, up along +x). R: radius of the arc (default 12 m)
     inside        {lo, hi}: meters of rope inside each station at the start
     mass, EA, strength, d     rope: kg/m, N, N, m
     pull          N, the force on the carriage of the low wheel, shared by its two strands
     carriage      kg that move with that wheel, counterweight included.   fixed: true locks it
     spacing       m between places for loads (rounded so that they fit the loop);  piece: wanted h in m
     hang          m from the rope to the center of mass of a load
     load(i, strand)   {m, CdA} or null: what hangs at place i at the start
     guide         m of level track at each station, with an arc on both sides; 0: the rope is simply pinned at lo and hi
     wheel         kg, the drive wheel, gears and motor as one mass at the rim.    idler: the same for the low wheel
     mu, wrap, roll, g, rho, damp: {string, across, hanger, carriage}, dt */
  constructor(s) {
    Object.assign(this, { mass: 4.9, EA: 53e6, strength: Infinity, d: 0.036, pull: 2e5, carriage: 3e4, fixed: false, spacing: 30, piece: 5, hang: 3, guide: 6,
      wheel: 15000, idler: 3000, mu: 0.25, wrap: PI, roll: 0.03, g: 9.81, rho: 1.1, travel: Infinity }, s);
    this.damp = { string: 8e-5, across: 0.03, hanger: 0.05, carriage: 0.1, ...(s.damp || {}) };
    this.wind = [0, 0, 0]; this.gust = null;            // gust(x, t) => [wx, wy, wz] in place of wind
    this.motor = 0; this.brake = 0; this.ratchet = false; this.locked = false;   // N at the rim; the most the brake can hold, N; no turning back; wheel held still
    this.onJoin = this.onLeave = null;                  // (place i, strand, 'lo'|'hi') as a load's place comes onto the line or goes into a station
    this.t = 0; this.heat = { slip: 0, brake: 0, towers: 0, damping: 0, air: 0 }; this.work = { motor: 0, loads: 0 };
    this.build();
  }

  // ---------- setup ----------
  build() {
    const { lo, hi, guide: gd, g } = this, sup = this.supports = (this.supports || []).map(p => ({ side: 1, tilt: 0, R: 12, ...p }));
    if (gd > 0) { sup.unshift({ x: lo.x + gd, y: lo.y, side: 0, tilt: 0, R: 12, station: 'lo' }); sup.push({ x: hi.x - gd, y: hi.y, side: 0, tilt: 0, R: 12, station: 'hi' }); }
    const cir = this.circles = [];
    sup.forEach((p, k) => { for (const s of p.side ? [p.side] : [1, -1]) cir.push({ k, s, R: p.R, cx: p.x + s * p.R * sin(p.tilt), cy: p.y - s * p.R * cos(p.tilt), a: p.x - 0.8 * p.R, b: p.x + 0.8 * p.R }); });
    cir.forEach((a, i) => { for (let j = i + 1; j < cir.length; j++) { const b = cir[j]; if (a.k !== b.k && a.s !== b.s && hypot(a.cx - b.cx, a.cy - b.cy) < a.R + b.R) throw Error('the rope can\'t pass between support ' + a.k + ' and ' + b.k + ': move them apart or make the step between them lower'); } });
    this.load = [new Float64Array(sup.length), new Float64Array(sup.length)];           // N on each support, by strand, smoothed over 0.05 s
    this.up = [new Float64Array(sup.length), new Float64Array(sup.length)];             // s for which the rope has been off it
    this._l = [new Float64Array(sup.length), new Float64Array(sup.length)];
    // first shape: a parabola in each span under the mean weight, tension rising with height
    const out = (x, y) => { if (gd > 0 && (x <= lo.x + gd || x >= hi.x - gd)) return [x, y]; for (const o of cir) if (x > o.a && x < o.b) { const X = x - o.cx, Y = y - o.cy, r = hypot(X, Y); if (r < o.R) return [o.cx + X * o.R / r, o.cy + Y * o.R / r]; } return [x, y]; };
    const pts = [lo, ...sup, hi], T0 = this.pull / 2, path = [0, 1].map(st => {
      let w = this.mass; { let n = 0, m = 0; for (let i = 0; i < 40; i++) { const q = this.first(i, st); m += q ? q.m : 0; n++; } w += m / n / this.spacing; }
      const P = [], T = y => T0 + w * g * (y - lo.y); let mat = 0;
      for (let k = 0; k + 1 < pts.length; k++) { const A = pts[k], B = pts[k + 1], X = B.x - A.x, n = max(2, ceil(X / 2)), Hz = T((A.y + B.y) / 2) * X / hypot(X, B.y - A.y), level = gd > 0 && (k === 0 || k === pts.length - 2) ? 0 : 1;
        for (let j = k ? 1 : 0; j <= n; j++) { const f = j / n, [x, y] = out(A.x + f * X, A.y + f * (B.y - A.y) - level * w * g * f * (1 - f) * X * X / (2 * Hz) * hypot(1, (B.y - A.y) / X)); const q = P[P.length - 1]; if (q) mat += hypot(x - q.x, y - q.y) / (1 + T(y) / this.EA); P.push({ x, y, m: mat }); } }
      return P; });
    const M0 = path[0][path[0].length - 1].m, M1 = path[1][path[1].length - 1].m, W = this.inside = { lo: 20, hi: 20, ...(this.inside || {}) };
    this.S = M0 + M1 + W.lo + W.hi;                                                      // unstretched length of the loop
    this.places = max(2, round(this.S / this.spacing)); this.per = max(1, round(this.spacing / this.piece)); const N = this.N = this.places * this.per, h = this.h = this.S / N;
    this.spacing = h * this.per; this.m = this.mass * h;
    if (gd > 0 && gd < 0.8 * h) throw Error('guide must be at least 0.8 pieces long');
    for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'rx', 'ry', 'rz', 'ux', 'uy', 'uz', 'M', 'A', 'T', 'fx', 'fy', 'fz', 'gx', 'gy', 'gz']) this[k] = new Float64Array(N);
    this.on = new Int8Array(N);                                                          // 0 in a station, 1 strand 0, 2 strand 1
    const a0 = -0.7 * h, b0 = a0 + M0, b1 = b0 + W.hi, a1 = b1 + M1;
    this.q = { lo: a1, hi: b0 }; this.p = { lo: 0, hi: 0 }; this.u = { lo: 0, hi: 0 }; this.c = 0; this.cv = 0; this.w = 0; this.turned = 0; this.F = 0; this.slipping = false;
    this.str = [{ d: 1, i: 0, j: ceil(b0 / h - 0.5) - 1 }, { d: -1, i: floor(a1 / h - 0.5), j: ceil(b1 / h + 0.5) }].map((s, k) => ({ ...s, k, Ta: T0, Tb: T0, Pa: T0, Pb: T0 }));
    if (b0 / h - this.str[0].j < 0.5) this.str[0].j--; if (this.str[0].j < 1) throw Error('line too short for these pieces');
    for (const s of this.str) { const P = path[s.k], a = s.k ? a1 : a0; let q = 0;
      for (let i = s.i; ; i += s.d) { const mat = abs(i * h - a); while (q < P.length - 2 && P[q + 1].m < mat) q++; const A = P[q], B = P[q + 1], f = (mat - A.m) / (B.m - A.m), id = this.id(i);
        this.on[id] = s.k + 1; [this.x[id], this.y[id]] = out(A.x + f * (B.x - A.x), A.y + f * (B.y - A.y));
        if (id % this.per === 0) { const l = this.first(id / this.per, s.k); if (l) this.hangOn(id, l); }
        if (i === s.j) break; } }
    const c = sqrt(this.EA / this.mass); this.dt = s_dt(this, h / c);
  }
  first(i, st) { return this.start ? this.start(i, st) : null; }
  id(i) { return ((i % this.N) + this.N) % this.N; }
  hangOn(id, l) { this.M[id] = l.m; this.A[id] = l.CdA || 0; this.rx[id] = this.x[id]; this.ry[id] = this.y[id] - this.hang; this.rz[id] = this.z[id]; this.ux[id] = this.vx[id]; this.uy[id] = this.vy[id]; this.uz[id] = this.vz[id]; }
  setLoad(place, l) { const id = place * this.per; if (!this.on[id]) return; if (!l) this.M[id] = 0; else if (this.M[id]) { this.M[id] = l.m; this.A[id] = l.CdA || 0; } else this.hangOn(id, l); }

  /** Let it come to rest with the drive wheel held. Heavily damped motion until nothing moves faster than `still`, in m/s, or for 100 s; then the carriage's place counts as 0. */
  settle(still = 0.002) {
    const X = [this.lo, ...this.supports, this.hi].map(p => p.x), span = max(...X.slice(1).map((x, i) => x - X[i])), heavy = this.mass + max(...this.M) / this.spacing, slow = PI / span * sqrt(this.pull / 2 / heavy);   // rad/s, the slowest sag of the longest span
    const k = { motor: this.motor, brake: this.brake, locked: this.locked, wind: this.wind, gust: this.gust, damp: this.damp, roll: this.roll, t: this.t, travel: this.travel };
    this.locked = true; this.motor = 0; this.wind = [0, 0, 0]; this.gust = null; this.roll = 0; this.travel = Infinity; this.w = this.u.hi = 0;
    this.thick = min(5, 2 * slow); for (let k = 0; k < 200; k++) { for (let n = ceil(0.5 / this.dt); n--;) this.step(); let v = max(abs(this.u.lo), abs(this.cv)); for (let i = 0; i < this.N; i++) if (this.on[i]) v = max(v, abs(this.vx[i]), abs(this.vy[i])); if (v < still) break; } this.thick = 0;
    Object.assign(this, k); this.c0 = this.c;
    for (const o of ['vx', 'vy', 'vz', 'ux', 'uy', 'uz']) this[o].fill(0); this.u.lo = this.cv = 0; this.reset(); return this;
  }
  reset() { for (const o of [this.heat, this.work]) for (const k in o) o[k] = 0; for (const s of [0, 1]) this.up[s].fill(0); this.E0 = this.energy().total; }
  /** Give the whole rope this speed at once, along itself. */
  launch(v) {
    for (const s of this.str) for (let i = s.i, a = null; ; i += s.d) { const id = this.id(i), n = i === s.j ? this.id(i - s.d) : this.id(i + s.d), q = i === s.j ? -1 : 1, X = (this.x[n] - this.x[id]) * q, Y = (this.y[n] - this.y[id]) * q, L = hypot(X, Y) || 1;
      this.vx[id] = this.ux[id] = s.d * v * X / L; this.vy[id] = this.uy[id] = s.d * v * Y / L; if (i === s.j) break; }
    this.u.lo = this.u.hi = this.w = v; this.reset(); return this;
  }

  // ---------- one step ----------
  step() {
    const { N, h, m, EA, x, y, z, vx, vy, vz, rx, ry, rz, ux, uy, uz, M, A, T, fx, fy, fz, gx, gy, gz, dt, g, p, u, q, circles: cir, damp, lo, hi } = this, nc = cir.length, W = this.inside, S = this.S, k0 = EA, beta = damp.string, H = this.heat, wind = this.wind, rhoA = 0.5 * this.rho;
    const sl = this.thick || 0;
    for (const s of this.str) {
      const up = s.k === 0, a = up ? q.lo - p.lo + this.c + W.lo - S : q.lo - p.lo - this.c, b = up ? q.hi - p.hi : q.hi - p.hi + W.hi, da = -u.lo + (up ? this.cv : -this.cv), db = -u.hi, d = s.d, L_ = this._l[s.k]; L_.fill(0);
      s.a = a; s.b = b;
      let ia = -1, ax = lo.x, ay = lo.y, az = 0, avx = 0, avy = 0, ci = 0;
      for (let i = s.i, end = false; ; i += d) {
        const last = end, ib = last ? -1 : this.id(i);
        const bx = last ? hi.x : x[ib], by = last ? hi.y : y[ib], bz = last ? 0 : z[ib], bvx = last ? 0 : vx[ib], bvy = last ? 0 : vy[ib];
        const l0 = ia < 0 ? d * (i * h - a) : last ? d * (b - (i - d) * h) : h, l0dot = ia < 0 ? -d * da : last ? d * db : 0;
        // shortest way from A to B around the arcs
        let X = bx - ax, Y = by - ay, L = sqrt(X * X + Y * Y), dax = X / L, day = Y / L, dbx = dax, dby = day, hit = -1;
        while (ci < nc && cir[ci].b < ax) ci++;
        for (let k = ci; k < nc && cir[k].a < bx; k++) {
          const o = cir[k], sd = o.s, Ax = ax - o.cx, Ay = sd * (ay - o.cy), Bx = bx - o.cx, By = sd * (by - o.cy);
          if ((Ay * Bx - Ax * By) >= o.R * L) continue;
          const dA = max(o.R, sqrt(Ax * Ax + Ay * Ay)), dB = max(o.R, sqrt(Bx * Bx + By * By)), al = atan2(Ax, Ay) + acos(o.R / dA), be = atan2(Bx, By) - acos(o.R / dB);
          if (be <= al) continue;
          L = sqrt(dA * dA - o.R * o.R) + sqrt(dB * dB - o.R * o.R) + o.R * (be - al);
          dax = cos(al); day = -sd * sin(al); dbx = cos(be); dby = -sd * sin(be); hit = o.k; break;
        }
        const kk = k0 / l0, rate = bvx * dbx + bvy * dby - avx * dax - avy * day - l0dot; let t = kk * (L - l0), td = beta * kk * rate;
        if (t <= 0) { t = 0; td = 0; } const P = t * (1 + t / (2 * EA)); t += td; if (t < 0) { td -= t; t = 0; }
        H.damping += td * rate * dt;
        let fr = 0;
        if (hit >= 0) { const N_ = t * hypot(dbx - dax, dby - day); L_[hit] += N_; const v = 0.5 * ((ia < 0 ? 0 : avx * dax + avy * day) + (last ? 0 : bvx * dbx + bvy * dby)) * (ia < 0 || last ? 2 : 1);
          fr = this.roll * N_ * clamp(v / 0.05, -1, 1); H.towers += fr * v * dt; }
        // sideways: a string between its ends, or tied to z = 0 where it crosses a tower or ends in a station
        const tie = hit >= 0 || ia < 0 || last;
        if (ia >= 0) { const f = last ? fr : fr / 2; fx[ia] += (t - f) * dax; fy[ia] += (t - f) * day; fz[ia] += tie ? -t * az / max(1, L / 2) : t * (bz - az) / L; }
        if (!last) { const f = ia < 0 ? fr : fr / 2; fx[ib] -= (t + f) * dbx; fy[ib] -= (t + f) * dby; fz[ib] += tie ? -t * bz / max(1, L / 2) : t * (az - bz) / L; T[ib] = t; gx[ib] = dbx; gy[ib] = dby; }
        if (ia < 0) { s.Ta = t; s.Pa = P + td; } if (last) { s.Tb = t; s.Pb = P + td; break; }
        ia = ib; ax = bx; ay = by; az = bz; avx = bvx; avy = bvy; if (i === s.j) end = true;
      }
    }
    // points and loads
    const ca = damp.across + 0, hang = this.hang, wd = rhoA * 1.2 * this.d * h, im = 1 / m, tm = this.t; let most = 0, rideW = 0;
    for (const s of this.str) { const L_ = this._l[s.k]; let ci = 0;
      for (let i = s.i; ; i += s.d) {
        const id = this.id(i), dx = gx[id], dy = gy[id]; let ax = fx[id] * im, ay = fy[id] * im - g, az = fz[id] * im; fx[id] = fy[id] = fz[id] = 0; if (T[id] > most) most = T[id];
        const v0x = vx[id], v0y = vy[id], v0z = vz[id], along = v0x * dx + v0y * dy, px = v0x - along * dx, py = v0y - along * dy;
        ax -= (ca * px + sl * v0x); ay -= (ca * py + sl * v0y); az -= (ca + sl) * v0z; H.damping += m * dt * ca * (px * px + py * py + v0z * v0z);
        const wi = this.gust ? this.gust(x[id], tm) : wind;
        if (wi[0] || wi[1] || wi[2]) { const e = wi[0] * dx + wi[1] * dy, qx = wi[0] - e * dx - px, qy = wi[1] - e * dy - py, qz = wi[2] - v0z, k = wd * sqrt(qx * qx + qy * qy + qz * qz) * im; ax += k * qx; ay += k * qy; az += k * qz; H.air -= m * dt * k * (qx * v0x + qy * v0y + qz * v0z); }
        const X0 = x[id], Y0 = y[id], Z0 = z[id], Mi = M[id];
        let nx, ny, nz, Rx, Ry, Rz, jx = 0, jy = 0, jz = 0;
        if (Mi) { const ex = ux[id] - v0x, ey = uy[id] - v0y, ez = uz[id] - v0z, c = damp.hanger, r = Mi * im, wx = wi[0] - ux[id], wy = wi[1] - uy[id], wz = wi[2] - uz[id], k = rhoA * A[id] * sqrt(wx * wx + wy * wy + wz * wz) / Mi;
          ax += c * r * ex; ay += c * r * ey; az += c * r * ez; H.damping += c * Mi * dt * (ex * ex + ey * ey + ez * ez); H.air -= Mi * dt * k * (wx * ux[id] + wy * uy[id] + wz * uz[id]);
          Rx = rx[id] + dt * (ux[id] + dt * (k * wx - c * ex - sl * ux[id])); Ry = ry[id] + dt * (uy[id] + dt * (k * wy - g - c * ey - sl * uy[id])); Rz = rz[id] + dt * (uz[id] + dt * (k * wz - c * ez - sl * uz[id])); }
        const Px = X0 + dt * (v0x + dt * ax), Py = Y0 + dt * (v0y + dt * ay), Pz = Z0 + dt * (v0z + dt * az);
        // the free move, with the hanger kept at its length
        const e0x = Mi ? (rx[id] - X0) / hang : 0, e0y = Mi ? (ry[id] - Y0) / hang : 0, e0z = Mi ? (rz[id] - Z0) / hang : 0, w1 = Mi ? 1 / Mi : 0; let la = 0;
        nx = Px; ny = Py; nz = Pz;
        if (Mi) for (let k = 0; k < 2; k++) { const ex = Rx - la * w1 * e0x - nx, ey = Ry - la * w1 * e0y - ny, ez = Rz - la * w1 * e0z - nz, mu = (ex * ex + ey * ey + ez * ez - hang * hang) / (2 * (w1 + im) * (ex * e0x + ey * e0y + ez * e0z)); la += mu; nx += mu * im * e0x; ny += mu * im * e0y; nz += mu * im * e0z; }
        // held by an arc or by the level track in a station?
        let tx = 0, ty = 0, held = -1, o = null; const g0 = this.guide;
        if (g0 > 0 && (nx < lo.x + g0 || nx > hi.x - g0)) { held = nx < lo.x + g0 ? 0 : this.supports.length - 1; tx = 1; }
        else { while (ci < nc && cir[ci].b < nx - 1) ci++; for (let k = ci; k < nc && cir[k].a < nx; k++) { const c = cir[k], X = nx - c.cx, Y = ny - c.cy; if (X * X + Y * Y < c.R * c.R) { o = c; held = c.k; break; } } }
        if (held >= 0) { // again, with the point free only along the arc
          const Yt = tx ? (held === 0 ? lo.y : hi.y) : 0; nx = Px; ny = Py; nz = Pz; la = 0;
          for (let k = 0; k < 3; k++) {
            if (o) { const X = nx - o.cx, Y = ny - o.cy, r = sqrt(X * X + Y * Y), f = o.R / r; nx = o.cx + X * f; ny = o.cy + Y * f; tx = Y / r; ty = -X / r; } else ny = Yt;
            if (!Mi) break; const et = e0x * tx + e0y * ty, ex = Rx - la * w1 * e0x - nx, ey = Ry - la * w1 * e0y - ny, ez = Rz - la * w1 * e0z - nz, mu = (ex * ex + ey * ey + ez * ez - hang * hang) / (2 * (w1 * (ex * e0x + ey * e0y + ez * e0z) + im * (et * (ex * tx + ey * ty) + ez * e0z))); la += mu; nx += mu * im * et * tx; ny += mu * im * et * ty; nz += mu * im * e0z; }
          if (o) { const X = nx - o.cx, Y = ny - o.cy, f = o.R / sqrt(X * X + Y * Y); nx = o.cx + X * f; ny = o.cy + Y * f; } else ny = Yt;
          const n = m * hypot(nx - Px - la * im * e0x, ny - Py - la * im * e0y) / (dt * dt), v = along, f = this.roll * n * clamp(v / 0.05, -1, 1); L_[held] += n; // its own weight on the arc
          if (f) { const e = min(1, dt * abs(f) * im / (abs(v) + 1e-9)) * v; vx[id] = (nx - X0) / dt - e * dx; vy[id] = (ny - Y0) / dt - e * dy; H.towers += m * e * v; } else { vx[id] = (nx - X0) / dt; vy[id] = (ny - Y0) / dt; }
        } else { vx[id] = (nx - X0) / dt; vy[id] = (ny - Y0) / dt; }
        vz[id] = (nz - Z0) / dt; x[id] = nx; y[id] = ny; z[id] = nz;
        if (sl) { const v = hypot(vx[id], vy[id]); if (v > 2) { vx[id] *= 2 / v; vy[id] *= 2 / v; } }   // settling only
        if (Mi) { Rx -= la * w1 * e0x; Ry -= la * w1 * e0y; Rz -= la * w1 * e0z; ux[id] = (Rx - rx[id]) / dt; uy[id] = (Ry - ry[id]) / dt; uz[id] = (Rz - rz[id]) / dt; rx[id] = Rx; ry[id] = Ry; rz[id] = Rz; }
        if (i === s.j) break;
      }
      const lp = dt / 0.05, Ls = this.load[s.k], U = this.up[s.k]; for (let k = 0; k < L_.length; k++) { Ls[k] += lp * (L_[k] - Ls[k]); if (Ls[k] < 20) U[k] += dt; else U[k] = 0; }
      if (s.Tb > most) most = s.Tb; if (s.Ta > most) most = s.Ta;
    }
    this.most = most; if (!(most < 1e12)) throw Error('the numbers blew up: use shorter steps (dt0)');
    // stations: the rope in them, the carriage, and the drive wheel
    const [s0, s1] = this.str, nHi = (s1.j - s0.j - 1), nLo = N - 1 - (s1.i - s0.i), mLo = m * nLo + this.idler, mHi = m * nHi;
    u.lo += dt * (s0.Pa - s1.Pa) / mLo - sl * dt * u.lo; p.lo += dt * u.lo;
    if (!this.fixed) { const Mc = this.carriage, cc = damp.carriage * 2 * sqrt(Mc * 2 * EA / (S / 2)) / Mc; this.cv += dt * (this.pull - s0.Pa - s1.Pa) / Mc; const f = min(1, dt * (cc + sl)); H.damping += f * Mc * this.cv * this.cv; this.cv -= f * this.cv; this.c += dt * this.cv;
      const e = this.c - (this.c0 || 0); this.atStop = 0; if (abs(e) > this.travel) { this.atStop = e > 0 ? 1 : -1; H.damping += 0.5 * Mc * this.cv * this.cv; this.c = (this.c0 || 0) + (e > 0 ? 1 : -1) * this.travel; this.cv = 0; } }
    if (this.locked) { u.hi = 0; this.w = 0; this.F = s0.Tb - s1.Tb; }
    else {
      const J = this.wheel, cf = this.mass * u.hi * u.hi, e = exp(this.mu * this.wrap) - 1, jp = max(0, s1.Tb - cf) * e * dt, jm = max(0, s0.Tb - cf) * e * dt, br = this.brake * dt, w0 = this.w;
      let U = u.hi + dt * (s1.Pb - s0.Pb) / mHi, w = w0 + dt * this.motor / J, jf = 0, jb = 0, jr = 0;
      for (let k = 0; k < 12; k++) {
        const wantB = clamp(jb - w * J, -br, br); w += (wantB - jb) / J; jb = wantB;
        if (this.ratchet) { const r = max(0, jr - w * J); w += (r - jr) / J; jr = r; }
        const want = clamp(jf + (w - U) / (1 / mHi + 1 / J), -jm, jp), dj = want - jf; jf = want; U += dj / mHi; w -= dj / J;
      }
      this.F = jf / dt; this.brakeF = jb / dt; this.slip = w - U; this.slipping = jf >= jp * 0.999999 || jf <= -jm * 0.999999;
      const wm = (w + w0) / 2; H.slip += jf * (w - U); H.brake -= (jb + jr) * wm; this.work.motor += this.motor * dt * wm; u.hi = U; this.w = w;
    }
    p.hi += dt * u.hi; this.turned += dt * this.w; this.t += dt;
    if (most > this.strength) this.broken = true;
    this.swap();
  }

  // points come out of the stations and go in
  swap() {
    const { h, q, p, u, str, x, y, z, vx, vy, vz, on, M, lo, hi, EA } = this, [s0, s1] = str, W = this.inside, S = this.S;
    s0.a = q.lo - p.lo + this.c + W.lo - S; s1.a = q.lo - p.lo - this.c; s0.b = q.hi - p.hi; s1.b = q.hi - p.hi + W.hi;
    for (const s of str) for (const low of [true, false]) {
      const E = low ? lo : hi, at = low ? 'lo' : 'hi', i = low ? s.i : s.j, l0 = low ? s.d * (i * h - s.a) : s.d * (s.b - i * h);
      if (l0 >= 1.5 * h) {                               // a new point, on the way from the station to the outermost point
        const n = low ? i - s.d : i + s.d, id = this.id(n), k = this.id(i), t = (low ? s.Ta : s.Tb), D = min((l0 - h) * (1 + t / EA), 1e9), sg = low ? 1 : -1; let X = x[k] - E.x, Y = y[k] - E.y; const L = hypot(X, Y); X /= L; Y /= L;
        if (this.guide > 0) { X = sg; Y = 0; }
        const v = (low ? u.lo - s.d * this.cv : u.hi) * s.d; x[id] = E.x + X * D; y[id] = E.y + Y * D; z[id] = 0; vx[id] = X * sg * v; vy[id] = Y * sg * v; vz[id] = 0; on[id] = s.k + 1; M[id] = 0;
        if (low) s.i = n; else s.j = n;
        if (id % this.per === 0) { const l = this.onJoin && this.onJoin(id / this.per, s.k, at); if (l) { this.hangOn(id, l); this.work.loads += l.m * (0.5 * v * v + this.g * (y[id] - this.hang)); } }
      } else if (l0 < 0.5 * h) {
        const id = this.id(i); on[id] = 0;
        if (M[id]) { this.work.loads -= this.loadEnergy(id); M[id] = 0; }
        if (low) s.i += s.d; else s.j -= s.d;
        if (id % this.per === 0 && this.onLeave) this.onLeave(id / this.per, s.k, at);
      }
    }
  }
  run(seconds) { for (let n = round(seconds / this.dt); n-- > 0 && !this.broken;) this.step(); return this; }

  // ---------- what it knows ----------
  loadEnergy(id) { return this.M[id] * (0.5 * (this.ux[id] ** 2 + this.uy[id] ** 2 + this.uz[id] ** 2) + this.g * this.ry[id]); }
  /** J. error: what is left over when everything that went in and out is counted. */
  energy() {
    const { m, g, x, y, N, on, h, EA, str, u, lo, hi } = this; let K = 0, V = 0, E = 0;
    const [s0, s1] = str, nHi = s1.j - s0.j - 1, nLo = N - 1 - (s1.i - s0.i);
    for (let i = 0; i < N; i++) if (on[i]) { K += 0.5 * m * (this.vx[i] ** 2 + this.vy[i] ** 2 + this.vz[i] ** 2); V += m * g * y[i]; if (this.M[i]) { const e = this.loadEnergy(i), k = this.M[i] * g * this.ry[i]; K += e - k; V += k; } }
    V += m * g * (nHi * hi.y + nLo * lo.y); K += 0.5 * (m * nHi * u.hi ** 2 + this.wheel * this.w ** 2 + (m * nLo + this.idler) * u.lo ** 2) + (this.fixed ? 0 : 0.5 * this.carriage * this.cv ** 2);
    if (!this.fixed) V -= this.pull * this.c;
    for (const s of str) { for (let i = s.i; i !== s.j; i += s.d) { const t = this.T[this.id(i + s.d)]; E += t * t * h / (2 * EA); } E += s.Ta ** 2 / (2 * EA) * abs(s.i * h - s.a) + s.Tb ** 2 / (2 * EA) * abs(s.j * h - s.b); }
    const heat = Object.values(this.heat).reduce((a, b) => a + b, 0), total = K + V + E;
    return { K, V, stretch: E, total, heat, work: this.work.motor, error: this.E0 === undefined ? 0 : total - this.E0 - this.work.motor - this.work.loads + heat };
  }
  /** T1, T2 at the drive wheel, their ratio, and the most the wheel can hold. */
  grip() { const a = this.str[0].Tb, b = this.str[1].Tb, cf = this.mass * this.u.hi ** 2, A = max(a, b) - cf, B = max(1, min(a, b) - cf); return { T1: a, T2: b, ratio: A / B, limit: exp(this.mu * this.wrap), used: Math.log(A / B) / (this.mu * this.wrap), slipping: this.slipping, slip: this.slip || 0, F: this.F }; }
  /** The same with extra points where the rope lies on a tower's arc, for drawing: calls put(x, y, z, T) from low to high. */
  trace(k, put) {
    const P = this.shape(k), cir = this.circles; put(P[0].x, P[0].y, 0, P[0].T);
    for (let i = 1; i < P.length; i++) { const A = P[i - 1], B = P[i], T = i === P.length - 1 ? B.T : B.T;
      for (const o of cir) if (o.a < B.x && o.b > A.x) { const Ax = A.x - o.cx, Ay = o.s * (A.y - o.cy), Bx = B.x - o.cx, By = o.s * (B.y - o.cy); if (Ay * Bx - Ax * By >= o.R * hypot(B.x - A.x, B.y - A.y)) continue;
        const al = atan2(Ax, Ay) + acos(min(1, o.R / hypot(Ax, Ay))), be = atan2(Bx, By) - acos(min(1, o.R / hypot(Bx, By))); if (be - al < 1e-4) continue;
        for (let q = 0; q < 4; q++) { const a = al + (be - al) * q / 3; put(o.cx + o.R * sin(a), o.cy + o.s * o.R * cos(a), 0, T); } break; }
      put(B.x, B.y, B.z, T); }
  }
  /** Points of a strand from low to high: [{x, y, z, T, id, load}], T in the string below the point. */
  shape(k) { const s = this.str[k], out = [{ x: this.lo.x, y: this.lo.y, z: 0, T: s.Ta, id: -1 }]; for (let i = s.i; ; i += s.d) { const id = this.id(i); out.push({ x: this.x[id], y: this.y[id], z: this.z[id], T: this.T[id], id, load: this.M[id] }); if (i === s.j) break; } out.push({ x: this.hi.x, y: this.hi.y, z: 0, T: s.Tb, id: -1 }); return out; }
}
const s_dt = (r, c) => { const n = r.dt0 || 0.45 * c; return min(n, 0.002); };

// ---------- the textbook answers, for checks ----------
/** Catenary between (0, 0) and (X, Y) with horizontal tension H and weight w per m: y(x), length, tension(x). */
RopeLoop.catenary = (H, w, X, Y) => { const a = H / w, k = Math.asinh(Y / (2 * a * Math.sinh(X / (2 * a)))), x0 = X / 2 - a * k, y0 = -a * Math.cosh(x0 / a); return { a, y: x => a * Math.cosh((x - x0) / a) + y0, slope: x => Math.sinh((x - x0) / a), tension: x => H * Math.cosh((x - x0) / a), length: a * (Math.sinh((X - x0) / a) + Math.sinh(x0 / a)), low: x0 }; };
RopeLoop.capstan = (mu, angle) => exp(mu * angle);

if (typeof module === 'object' && module.exports) module.exports = RopeLoop; else root.RopeLoop = RopeLoop;
})(typeof self !== 'undefined' ? self : this);
