/* Swimming drone V1: the drone engine (solvers 87 and 88), taught to swim. No drawing in here.
     const d = new SwimDrone({ at: [0, -5, 0], floor: (x, z) => -20, surface: (x, z) => 0 }); d.stick = { move: 1, climb: 0, side: 0 }; d.step(1 / 60)
   CAMERA MODE ('easy')  no physics: you go where you look at the speed you ask for, forward or backward, and stop at the seafloor. Say so on the page.
   REAL MODE ('swim')    a BlueROV2 Heavy, moved by forces.
     LAWS        Newton's second law with the water it drags along (added mass); weight, and Archimedes' lift by how much of it is under water.
     MEASURED    its weight, lift, added mass, drag and top thrust, all from tables I to IV of arXiv:2610.04949.
     SIMPLIFIED  it stays level and turns as fast as you ask; no waves or currents push it; no battery; thrust falls off only as it leaves the water.
     A WARNING   another paper on the same vehicle, arXiv:2609.38511, gives 8 times this drag. With that number it could not go faster than 0.9 m/s. This one fits the 1.8 m/s its authors run it at. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./lib/drone-engine.js')); else root.SwimDrone = make(root.DroneEngine); })(typeof self !== 'undefined' ? self : this, function (DroneEngine) {
'use strict';
const { min, max, abs, sqrt, exp, hypot, ceil } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, G = 9.80665;
const ROV = { name: 'BlueROV2 Heavy', weight: 112.8, lift: 114.8, added: [5.5, 12.7, 14.57], linear: [4.03, 6.22, 5.18], square: [18.18, 21.66, 36.99], thrust: [4 * 40 * Math.SQRT1_2, 4 * 40 * Math.SQRT1_2, 4 * 40], height: .25 };   // forward, side, up; N, kg, N per m/s, N per (m/s)^2; 8 thrusters of 40 N, four of them flat at 45 degrees
class SwimDrone extends DroneEngine {
  constructor({ at = [0, -5, 0], floor = () => -Infinity, surface = () => 0, spec = {} } = {}) { super({ at, size: .4, world: { ground: floor, gravity: G, air: 1.2 } }); this.floor = floor; this.surface = surface; this.rov = { ...ROV, ...spec }; this.stick = { move: 0, climb: 0, side: 0, turn: 0, look: 0 }; this.ask = 0; this.v = [0, 0, 0]; this.swim = false; }
  get depth() { const p = this.where.xyz; return this.surface(p[0], p[2]) - p[1]; }
  /* share of the body under water */
  get wet() { return clamp(this.depth / this.rov.height + .5, 0, 1); }
  setSwim(on) { this.swim = on; this.trip = null; this.ask = 0; this.v = [0, 0, 0]; this.speed = 0; this.holding = false; return this; }
  /* stop, whatever it was doing. The camera stops at once; the real drone brakes with its thrusters, then uses them to stay put until the next command */
  stop() { this.trip = null; this.ask = 0; if (this.swim) this.holding = true; else { this.speed = this.up_ = this.side_ = 0; this.velocity = [0, 0, 0]; } return this; }
  /* thruster settings, -1 to 1, that bring the speed to zero: they undo drag and lift, as far as their strength allows */
  brake(v, wet) { const r = this.rov, m = r.weight / G, free = this.pull(v, REST, wet); return AXES.reduce((s, k, i) => { s[k] = wet > .01 ? clamp((-v[i] / .15 - free[i]) * (m + r.added[i] * wet) / (r.thrust[i] * wet), -1, 1) : 0; return s; }, {}); }
  step(dt) {
    if (!(dt > 0)) return this; const s = this.stick; if (this.trip) return this.travel(dt);
    this.level(); this.turn(s.turn * 1.25 * dt, s.look * .95 * dt); if (this.swim) this.stepSwim(dt); else this.stepCamera(dt); return this;
  }
  stepCamera(dt) {                                                                           // ask: m/s, below 0 is backward
    const w = this.view(), want = this.ask + s0(this.stick.move) * max(abs(this.ask), 1.5), k = 1 - exp(-dt * (abs(want) < abs(this.speed) ? 7 : 3.2)); this.speed += (want - this.speed) * k; if (abs(want - this.speed) < .01) this.speed = want;
    const h = this.clearance(), up = this.stick.climb * clamp(max(abs(this.ask), min(h, max(this.depth, 1)) * .6), 1.5, 600), side = this.stick.side * max(abs(this.ask), 1.5); this.up_ = (this.up_ || 0) + (up - (this.up_ || 0)) * (1 - exp(-dt * 5)); this.side_ = (this.side_ || 0) + (side - (this.side_ || 0)) * (1 - exp(-dt * 5));
    this.move(w.fwd.map((f, i) => f * this.speed + w.right[i] * this.side_ + this.n[i] * this.up_), dt);
  }
  move(v, dt) {                                                                              // small steps near the bottom, so nothing passes through it
    const from = this.where.clone(), s = hypot(...v); this.landed = false; if (s > 0) { const u = v.map(x => x / s); let left = s * dt; for (let k = 0; k < 300 && left > 0; k++) { const q = min(left, max(.1, this.clearance() * .5)); this.where.add(u, q); left -= q; this.pushOut(this.rov.height); } } else this.pushOut(this.rov.height);
    this.velocity = this.where.sub(from).map(x => x / dt); this.time += dt;
  }
  /* forward, side, up accelerations in the body's level axes */
  pull(v, st, wet) {
    const r = this.rov, m = r.weight / G, push = [st.move, st.side, st.climb]; return v.map((x, i) => { const F = clamp(push[i], -1, 1) * r.thrust[i] * wet - (r.linear[i] * x + r.square[i] * abs(x) * x) * wet + (i === 2 ? r.lift * wet - r.weight : 0); return F / (m + r.added[i] * wet); });
  }
  stepSwim(dt) {
    if (this.stick.move || this.stick.side || this.stick.climb) this.holding = false; const n = ceil(dt / .004), h = dt / n, w = this.view(), F = this.F, R = w.right; for (let k = 0; k < n; k++) {
      const v = this.v, wet = this.wet, st = this.holding ? this.brake(v, wet) : this.stick, a = this.pull(v, st, wet), b = this.pull(v.map((x, i) => x + a[i] * h / 2), st, wet); for (let i = 0; i < 3; i++) v[i] += b[i] * h;      // midpoint rule
      this.where.add([F[0] * v[0] + R[0] * v[1], v[2], F[2] * v[0] + R[2] * v[1]], h); const c = this.clearance(); if (c < this.rov.height) { this.pushOut(this.rov.height); if (v[2] < 0) v[2] = 0; v[0] *= .98; v[1] *= .98; }
    }
    this.velocity = [F[0] * this.v[0] + R[0] * this.v[1], this.v[2], F[2] * this.v[0] + R[2] * this.v[1]]; this.speed = this.v[0]; this.time += dt;
  }
  topSpeed(i = 0) { const r = this.rov, T = r.thrust[i], a = r.square[i], b = r.linear[i]; return (-b + sqrt(b * b + 4 * a * T)) / (2 * a); }
  /* pressure in atmospheres at depth z, latitude in degrees: Saunders 1981, a fit to the measured density of sea water, which is squeezed 4 to 5% denser at the bottom of the trench */
  static pressure(z, lat = 20) { const a = 1 - (5.92 + 5.25 * Math.sin(lat * Math.PI / 180) ** 2) * 1e-3, b = 2.21e-6; return 1 + (a - sqrt(a * a - 4 * b * max(z, 0))) / (2 * b) * 1e4 / 101325; }
}
const s0 = x => x || 0, REST = { move: 0, side: 0, climb: 0 }, AXES = ['move', 'side', 'climb'];
SwimDrone.ROV = ROV; return SwimDrone;
});
