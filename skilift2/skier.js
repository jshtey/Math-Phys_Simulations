/* One skier, solved. No drawing. Global Skier, or require() in Node.
   LAWS      Newton's second law for the body's center of mass and for its side-to-side balance (an inverted pendulum on the skis); gravity; air drag;
             flight; after a fall, Newton-Euler for one stiff body with ten contact points.
   MEASURED  drag area 0.65 m^2 upright, 0.20 m^2 in a racing tuck (Elfmark 2018; Lind and Sanders); snow friction 0.04; sideways grip of the edges 0.9 held,
             0.55 once they skid (arXiv 1812.02539, 2411.08056); clothing on snow 0.19 to 0.48; legs take a landing worth a 1.5 m drop (Minetti, in arXiv 1611.04448).
   FLIGHT    spin and flip keep their angular momentum: folding up in a grab turns the body faster, opening up slows it.
   FIT       leg spring, the push into a spin or a flip, how fast a skier sets the edges and steers, how much balance torque the stance gives, jump speed, pushing with the poles, the skis in a wedge while braking or in a snowplow (friction 0.3 along them), digging in with boots and hands
             to stop a slide (friction 0.7 from 1.5 s after a fall).
   SIMPLE    both skis act as one; no fore-and-aft balance; every snow is the same firm snow. */
(function (root) {
'use strict';
const { sin, cos, tan, min, max, abs, hypot, sqrt, atan, atan2, exp, PI, sign } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => atan2(sin(a), cos(a)), G = 9.81, RHO = 1.12;   // air at 1,300 m and -3 C
const M = 80, LEG = 0.95, IR = 18, K = 7000, C = 1050, OUT = 0.13, IN = 0.5, STANCE = 0.2, SURE = 0.14, PUSH = 0.6, YAW = [3.2, 1.9], TURN = [11, 4.6], WIND = 15, FLIP = 30;   // spinning in the air: kg m2 stretched and grabbed, and what the takeoff gives (kg m2/s)   // kg, m, kg m2, N/m, N s/m, how far the legs reach out and fold, half the width that carries (m)
const MU = 0.04, HOLD = 0.9, SKID = 0.55, CLOTH = 0.45, DIG = 0.7, DROP = 1.5, RSC = 15, H = 1 / 240;
const POINTS = [[0, 0.72, 0, 0.12], [0, 0.05, -0.16, 0.12], [0, 0.05, 0.16, 0.12], [-0.05, 0.45, -0.18, 0.1], [-0.05, 0.45, 0.18, 0.1], [0.2, -0.38, -0.13, 0.07], [0.2, -0.38, 0.13, 0.07], [0.02, -0.82, -0.14, 0.08], [0.02, -0.82, 0.14, 0.08], [0.34, 0.12, 0, 0.1]], IB = [11, 2.4, 11];   // rough body: x forward, y to the head, z right
class Skier {
  constructor(world) { this.world = world; this.reset(0, 0, 0); }   // world: {ground(x,z), hit(x,y,z,r) -> name or null}
  reset(x, z, dir, v = 0) {
    const g = this.under(x, z); this.x = x; this.z = z; this.dir = dir; this.gap = LEG - M * G * g.n[1] / K; this.y = g.y + this.gap / g.n[1]; const s = this.along(g.n); this.vx = v * s[0]; this.vy = v * s[1]; this.vz = v * s[2]; const c0 = -(-sin(dir) * g.n[0] + cos(dir) * g.n[2]);
    Object.assign(this, { lean: 0, leanRate: 0, edge: 0, steer: 0, load: M * G * g.n[1], side: 0, slip: 0, air: 0, airTime: 0, best: this.best || 0, tuck: 0, down: null, why: '', t: 0, fallT: 0, run: 0, path: 0, top: this.y, crouch: 0, hop: 0, left: 0, spin: 0, set: 0, plow: 0, squat: 0, flip: 0, yawL: 0, flipL: 0, turned: 0, feat: '' }); this.lean = atan2(c0, g.n[1]); this.edge = abs(this.lean) > 0.1 ? 1 : 0; this.input = { turn: 0, tuck: 0, brake: 0, push: 0, plow: 0, carve: 0, straight: 0, crouch: 0, flip: 0 }; return this;
  }
  /** Ground under a point: height, unit normal. Slope from a smooth stencil about a ski long. */
  under(x, z) { const h = this.world.ground, e = 1, a = h(x + e, z), b = h(x - e, z), c = h(x, z + e), d = h(x, z - e), gx = (a - b) / (2 * e), gz = (c - d) / (2 * e), n = 1 / hypot(1, gx, gz); return { y: 0.5 * h(x, z) + (a + b + c + d) / 8, n: [-gx * n, n, -gz * n] }; }
  /** Ski direction in the plane of the snow */
  along(n) { const c = cos(this.dir), s = sin(this.dir), f = -(c * n[0] + s * n[2]) / n[1], l = hypot(1, f); return [c / l, f / l, s / l]; }
  get speed() { return hypot(this.vx, this.vy, this.vz); }
  get energy() { return M * (G * this.y + this.speed ** 2 / 2); }
  /** Spring up. The deeper the crouch, the higher. Turning at that moment winds up a spin, input.flip a backflip. */
  jump() { if (this.down || this.air) return; const p = 0.45 + 0.55 * this.squat; this.hop = 0.22; this.windY = this.input.turn * WIND * p; this.windF = this.input.flip ? FLIP * p : 0; this.squat = 0; this.wound = 1; }
  step(dt) { this.left += dt; while (this.left >= H) { this.left -= H; this.down ? this.tumble(H) : this.ski(H); this.t += H; } }
  ski(h) {
    const I = this.input, g = this.under(this.x, this.z), n = g.n, s = this.along(n), q = [s[1] * n[2] - s[2] * n[1], s[2] * n[0] - s[0] * n[2], s[0] * n[1] - s[1] * n[0]]; if (q[0] * -sin(this.dir) + q[2] * cos(this.dir) < 0) { q[0] *= -1; q[1] *= -1; q[2] *= -1; }   // q to the right
    const v = this.speed, vs = this.vx * s[0] + this.vy * s[1] + this.vz * s[2], vq = this.vx * q[0] + this.vy * q[1] + this.vz * q[2], vn = this.vx * n[0] + this.vy * n[1] + this.vz * n[2], gap = (this.y - g.y) * n[1]; this.gap = gap;
    this.tuck += (I.tuck && !I.brake ? 1 : 0) * h / 0.35 - (I.tuck && !I.brake ? 0 : 1) * h / 0.35; this.tuck = clamp(this.tuck, 0, 1); this.crouch = clamp((LEG - gap) / IN, 0, 1);
    this.squat = clamp(this.squat + (I.crouch ? h / 0.35 : -h / 0.25), 0, 1); this.plow = clamp(this.plow + (I.plow && !I.brake ? h / 0.3 : -h / 0.3), 0, 1); const rest = LEG - 0.28 * this.squat;
    // legs: a damped spring along the normal that can push but not pull
    let N = 0; const wasAir = this.air; if (gap < LEG + (this.hop > 0 ? 0.22 : 0)) { N = max(0, K * (rest - gap) - C * vn); if (this.hop > 0) N += 1250; } this.hop = max(0, this.hop - h); N = min(N, 9 * M * G);
    if (gap > LEG + OUT * 0.25) { if (!this.air) { this.yawL = this.wound ? this.windY : this.spin * YAW[0] * 0.25; this.flipL = this.wound ? this.windF : 0; this.wound = 0; this.flip = this.turned = 0; } this.air += h; this.airTime = this.air; } else if (N > 0) { if (wasAir > 0.12) { this.best = max(this.best, wasAir); const drop = vn * vn / (2 * G); if (vn < 0 && drop > DROP) return this.fall('Landed too hard: like a ' + drop.toFixed(1) + ' m drop'); if (abs(wrap(this.flip)) > 0.6) return this.fall('Did not finish the flip'); const off = abs(wrap(atan2(this.vz, this.vx) - this.dir)); if (v > 4 && off > 0.8 && off < 2.35) return this.fall('Landed sideways'); this.feat = [this.flip > 5 ? (this.flip > 11 ? 'Double backflip' : 'Backflip') : '', abs(this.turned) > 2.6 ? Math.round(abs(this.turned) / PI) * 180 + '° spin' : ''].filter(Boolean).join(' and '); this.spin = 0; } this.air = 0; this.flip = 0; } if (this.hop <= 0 && !this.air && gap < LEG) this.wound = 0; if (gap < LEG - IN) return this.fall('The legs gave way');
    this.load += (N - this.load) * min(1, h * 30);
    // steering: the edges bite and the skis turn; brake sets them across the way you go
    let ask = I.turn; if (I.straight && !this.air) { const flat = hypot(n[0], n[2]); ask = clamp(1.6 * wrap((flat > 0.05 ? atan2(n[2], n[0]) : v > 0.7 ? atan2(this.vz, this.vx) : this.dir) - this.dir), -1, 1); } const hard = I.carve && !I.brake ? 1 : 0;
    const slipA = v > 0.7 ? wrap(this.dir - atan2(this.vz, this.vx)) : 0; this.steer += clamp(ask - this.steer, -h / 0.45, h / 0.45); let turn = 0, bite = abs(this.steer), plan = 0; this.set = clamp((this.set || 0) + (I.brake ? h / 0.2 : -h / 0.8), 0, 1); const grip = v < 1.2 ? HOLD : SKID + (HOLD - SKID) * max(this.set, exp(-abs(vq) / 1.8)); const gq = G * q[1], most = (0.8 + 0.15 * hard + 0.35 * clamp((v - 15) / 9, 0, 1)) * HOLD * N / M, hold = N / M;
    if (!this.air) { const reach = min(v / (RSC * cos(atan(HOLD * bite))), (PUSH + 0.28 * hard) * G / max(v, 1)), foot = (1 - 0.7 * hard) * (abs(slipA) > 1.7 ? 2 : 1.1) * exp(-v / 7); turn = this.steer * (reach + foot);
      if (I.brake && v < 0.8) turn = 0; else if (I.brake) { const w = slipA < 0 || slipA === 0 && this.steer < 0 ? -1 : 1, want = w * 1.35, flat = hypot(n[0], n[2]), fall = atan2(n[2], n[0]), off = wrap(this.dir - fall), low = flat > 0.03 ? clamp((4.5 - v) / 2, 0, 1) : 0; turn = clamp(((want - slipA) * (1 - low) + ((off < 0 ? -1.45 : 1.45) - off) * low) * 4, -3.2, 3.2); bite = 1; } else { const free = 1 - bite; if (slipA * this.steer > 0 && abs(slipA) > 0.45) turn *= clamp(1 - (abs(slipA) - 0.45) / 0.35, 0, 1); turn -= (abs(slipA) > 1.7 ? 0 : slipA) * clamp(v / 5, 0, 1) * (1.2 + 2.2 * free); }
      plan = I.brake && v > 0.3 ? -sign(vq) * min(HOLD * hold, abs(vq) * 3 + abs(gq)) : clamp(vs * turn + gq - 8 * vq, -most, most);
      const only = (lo, hi, k = 0) => { const a = (lo - gq) / vs, b = (hi - gq) / vs; turn = k ? clamp(turn, min(a, b), max(a, b)) : clamp(turn, min(a, b, 0), max(a, b, 0)); }; if (!I.brake && abs(vs) > 1.5) only(-most, most);
      if (!I.brake && abs(vs) > 1.5) only(tan(max(this.lean - SURE, -1.3)) * hold, tan(min(this.lean + SURE, 1.3)) * hold, 1);   // no harder than the body already leans into it, and the edges keep turning under a body that still leans
      plan = clamp(plan, -grip * hold, grip * hold);
    }
    bite = v < 1.2 && !this.air ? 1 : max(bite, min(1, abs(this.lean) / 0.5)); this.edge += clamp(bite - this.edge, -h / 0.35, h / 0.3); if (this.air) { const f = this.tuck, wy = this.yawL / (YAW[0] + (YAW[1] - YAW[0]) * f), wf = this.flipL / (TURN[0] + (TURN[1] - TURN[0]) * f); this.spin = wy; this.turned += wy * h; this.flip += wf * h; this.flipRate = wf; } else this.spin += (turn - this.spin) * min(1, h * 9); this.dir = wrap(this.dir + this.spin * h);
    // forces from the snow: along the skis friction, across them the edges, up to what the snow holds
    const slide = abs(vq), cap = N * min(MU + (grip - MU) * max(this.edge, 0.35), max(0.05, tan(clamp(-this.lean * sign(vq) + SURE, 0, 1.3)))), Fq = clamp(-vq * M * (v < 1 ? 150 : 40), -cap, cap); this.side = Fq; this.slip = slide; this.used = N > 50 ? abs(Fq) / (N * HOLD) : 0;
    let Fs = -(MU + 0.26 * max(this.set, this.plow)) * N * clamp(vs / 0.15, -1, 1); if (I.push && !this.air && vs < 3.2 && !I.brake) Fs += min(210, 220 / max(vs, 0.5)) * clamp((3.2 - vs) / 0.8, 0, 1);  /* poles and skating: about 220 W */ const D = 0.5 * RHO * (0.65 - 0.45 * this.tuck) * v;
    const F = k => N * n[k] + Fq * q[k] + Fs * s[k]; const ax = (F(0) - D * this.vx) / M, ay = (F(1) - D * this.vy) / M - G, az = (F(2) - D * this.vz) / M;
    // side balance: the push from the snow must pass through the body, or the body tips; the stance can correct only so much
    { const want = this.air ? 0 : clamp(atan2(M * plan, max(N, 200)), -0.95, 0.95), tip = N * sin(this.lean) - Fq * cos(this.lean), most = max(N, this.air ? 260 : 0) * STANCE * (1 - 0.35 * this.tuck + 0.6 * this.plow) + 30 + 400 * clamp(1 - v / 2, 0, 1), ask = -LEG * tip + IR * (-13 * this.leanRate - 60 * (this.lean - want)), T = clamp(ask, -most, most); this.leanRate += (LEG * tip + T) / IR * h; this.lean += this.leanRate * h; this.balance = abs(ask) / most;
      if (!this.air && abs(this.lean - atan2(Fq, max(N, 200))) > 0.8 || abs(this.lean) > 1.25) return this.fall(slide > 2 ? 'The edges let go' : 'Lost balance'); }
    const x0 = this.x, y0 = this.y, z0 = this.z, e0 = this.vx ** 2 + this.vy ** 2 + this.vz ** 2; this.vx += ax * h; this.vy += ay * h; this.vz += az * h; this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h; this.path += hypot(this.x - x0, this.y - y0, this.z - z0); this.fast = max(this.fast || 0, v);
    const hit = this.world.hit && this.world.hit(this.x, this.y, this.z, 0.25); if (hit) { if (v > 2.5) { this.bounce(hit, 0.3); return this.fall('Hit ' + hit.name); } this.bounce(hit, 0); }
  }
  /** Stop the motion into an obstacle {x, z, r, name}; e is how much of it comes back. */
  bounce(o, e) { let a = this.x - o.x, b = this.z - o.z; const d = hypot(a, b) || 1; a /= d; b /= d; const u = this.vx * a + this.vz * b; if (u < 0) { this.vx -= (1 + e) * u * a; this.vz -= (1 + e) * u * b; } const p = o.r + 0.26 - d; if (p > 0) { this.x += p * a; this.z += p * b; } return -u; }
  fall(why) {
    this.why = why; this.fallT = 0; this.falls = (this.falls || 0) + 1; this.fallSpeed = this.speed; const n = this.under(this.x, this.z).n, s0 = this.along(n), cf = cos(this.flip), sf = sin(this.flip), s = s0.map((a, i) => a * cf + n[i] * sf), up = n.map((a, i) => a * cf - s0[i] * sf), R = [-sin(this.dir), 0, cos(this.dir)], l = this.lean, u = up.map((v, i) => v * cos(l) + R[i] * sin(l)), f = s.slice(), r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
    this.down = { m: [...f, ...u, ...r], w: [s[0] * this.leanRate, 0, s[2] * this.leanRate], calm: 0 }; this.at = { x: this.x, y: this.y, z: this.z, dir: this.dir }; const v = this.speed, w = this.down.w; if (v > 1) { w[0] += this.vz / v * min(4, v * 0.35); w[2] -= this.vx / v * min(4, v * 0.35); } if (this.air) { w[0] += r[0] * (this.flipRate || 0); w[1] += r[1] * (this.flipRate || 0) - this.spin; w[2] += r[2] * (this.flipRate || 0); }   // the feet stop first
    this.air = this.hop = this.flip = this.squat = this.plow = 0;
  }
  /** One stiff body sliding and rolling on ten points. m: forward, up, right axes in the world. */
  tumble(h) {
    const B = this.down, m = B.m, w = B.w, g = this.under(this.x, this.z), n = g.n; let fx = 0, fy = -M * G, fz = 0, tx = 0, ty = 0, tz = 0; const mu = this.fallT > 1.5 ? DIG : CLOTH; let on = 0;
    for (const p of POINTS) { const a = p[0] * m[0] + p[1] * m[3] + p[2] * m[6], b = p[0] * m[1] + p[1] * m[4] + p[2] * m[7], c = p[0] * m[2] + p[1] * m[5] + p[2] * m[8], d = ((this.y + b) - g.y) * n[1] + a * n[0] + c * n[2] - b * n[1] + b * n[1] - p[3]; if (d >= 0) continue; on++;
      const ux = this.vx + w[1] * c - w[2] * b, uy = this.vy + w[2] * a - w[0] * c, uz = this.vz + w[0] * b - w[1] * a, un = ux * n[0] + uy * n[1] + uz * n[2], N = max(0, -9000 * d - 420 * un), sx = ux - un * n[0], sy = uy - un * n[1], sz = uz - un * n[2], sl = hypot(sx, sy, sz), k = mu * N / max(sl, 0.12), X = N * n[0] - k * sx, Y = N * n[1] - k * sy, Z = N * n[2] - k * sz; fx += X; fy += Y; fz += Z; tx += b * Z - c * Y; ty += c * X - a * Z; tz += a * Y - b * X; }
    const v = this.speed, D = 0.5 * RHO * 0.5 * v; this.vx += (fx - D * this.vx) / M * h; this.vy += (fy - D * this.vy) / M * h; this.vz += (fz - D * this.vz) / M * h; this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
    // Euler's equations in body axes
    const L = [0, 1, 2].map(i => tx * m[3 * i] + ty * m[3 * i + 1] + tz * m[3 * i + 2]), o = [0, 1, 2].map(i => w[0] * m[3 * i] + w[1] * m[3 * i + 1] + w[2] * m[3 * i + 2]), J = IB, q = [o[0] + (L[0] - (J[2] - J[1]) * o[1] * o[2]) / J[0] * h, o[1] + (L[1] - (J[0] - J[2]) * o[2] * o[0]) / J[1] * h, o[2] + (L[2] - (J[1] - J[0]) * o[0] * o[1]) / J[2] * h], loss = 1 - 0.8 * h; for (let i = 0; i < 3; i++) w[i] = (q[0] * m[i] + q[1] * m[3 + i] + q[2] * m[6 + i]) * loss;
    for (let i = 0; i < 3; i++) { const a = m[3 * i], b = m[3 * i + 1], c = m[3 * i + 2]; m[3 * i] += (w[1] * c - w[2] * b) * h; m[3 * i + 1] += (w[2] * a - w[0] * c) * h; m[3 * i + 2] += (w[0] * b - w[1] * a) * h; }
    { let l = hypot(m[0], m[1], m[2]); m[0] /= l; m[1] /= l; m[2] /= l; const d = m[0] * m[3] + m[1] * m[4] + m[2] * m[5]; m[3] -= d * m[0]; m[4] -= d * m[1]; m[5] -= d * m[2]; l = hypot(m[3], m[4], m[5]); m[3] /= l; m[4] /= l; m[5] /= l; m[6] = m[1] * m[5] - m[2] * m[4]; m[7] = m[2] * m[3] - m[0] * m[5]; m[8] = m[0] * m[4] - m[1] * m[3]; }
    const hit = this.world.hit && this.world.hit(this.x, this.y, this.z, 0.25); if (hit) this.bounce(hit, 0.2); this.fallT += h; B.on = on;
  }
  get canRise() { return !!this.down && this.fallT > 1 && (this.speed < 2.5 || this.fallT > 9); }
  /** Stand up again, skis across the slope */
  rise() { if (!this.canRise) return false; const n = this.under(this.x, this.z).n, f = atan2(n[2], n[0]), a = this.at.dir, s = hypot(n[0], n[2]) < 0.05 ? a : cos(a - f - PI / 2) > 0 ? f + PI / 2 : f - PI / 2, k = { best: this.best, falls: this.falls, path: this.path, top: this.top, fast: this.fast }; this.reset(this.x, this.z, s, 0); Object.assign(this, k); this.edge = 1; return true; }
}
Object.assign(Skier, { M, LEG, MU, HOLD, SKID, CLOTH, RHO, H, POINTS }); if (typeof module === 'object' && module.exports) module.exports = Skier; else root.Skier = Skier;
})(typeof self !== 'undefined' ? self : this);
