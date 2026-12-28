/* Sitting on a chair of the lift without the bar. No drawing. Global Seat, or require() in Node.
   LAWS      Newton for the rider's center of mass, in the plane of the lift line: gravity, air drag, the push of the seat, friction on it and the push of the backrest. All three can only push, never pull:
             when the chair drops or swings away faster than you fall, you are in the air. The chair's own motion comes from the rope (rope.js): it swings, and it drops where the rope goes over a tower.
             The bar takes the pull that the seat can't give.
   ESTIMATE  Cushion and body: a spring that lets you bounce at 3 Hz, damping 0.3. Friction of ski pants on the seat 0.4. You are off when your middle is 0.3 m past the front of where you sit, or 0.3 m above it, over the armrest.
   SIMPLE    The rider does not hold on, lean or tip over while still on the seat, and doesn't shake the chair back. */
(function (root) {
'use strict';
const { hypot, max, min, abs, PI } = Math, G = 9.81, M = 80, H = 1 / 480, K = M * (2 * PI * 3) ** 2, C = 2 * 0.3 * M * 2 * PI * 3, MU = 0.4, DRAG = 0.5 * 1.1 * 0.45, FRONT = 0.3, OVER = 0.3;
class Seat {
  /** q: {x, y: the grip, rx, ry: the seat}, way: +1 or -1, the way the chair goes along x */
  constructor(q, way = 1) { this.way = way; this.t = 0; this.turn = 0; this.last = q; this.s = 0; this.h = -M * G / K; this.off = false; this.load = 1; this.v = null; const [u, f] = this.axes(q); this.p = [q.rx + u[0] * this.h, q.ry + u[1] * this.h]; }
  /** Up along the hanger, and forward square to it */
  axes(q) { const a = q.x - q.rx, b = q.y - q.ry, l = hypot(a, b) || 1, u = [a / l, b / l]; return [u, [this.way * u[1], -this.way * u[0]]]; }
  /** The chair is now at q, dt later. Returns true once you are off: p and v are yours then (m, m/s) */
  step(q, dt, bar) { if (this.off) return true; const o = this.last, V = [(q.rx - o.rx) / dt, (q.ry - o.ry) / dt]; if (!this.v) this.v = V.slice(); const n = max(1, Math.ceil(dt / H)), h = dt / n; let sum = 0; { const a = this.axes(o)[0], b = this.axes(q)[0]; this.turn = this.way * (a[1] * b[0] - a[0] * b[1]) / dt; }   // rad/s, positive as the chair's top goes forward
    for (let i = 1; i <= n; i++) { const k = i / n, now = { x: o.x + (q.x - o.x) * k, y: o.y + (q.y - o.y) * k, rx: o.rx + (q.rx - o.rx) * k, ry: o.ry + (q.ry - o.ry) * k }, [u, f] = this.axes(now), dx = this.p[0] - now.rx, dy = this.p[1] - now.ry, up = dx * u[0] + dy * u[1], s = dx * f[0] + dy * f[1], a = this.v[0] - V[0], b = this.v[1] - V[1], vu = a * u[0] + b * u[1], vs = a * f[0] + b * f[1];
      const N = max(0, up < 0 || bar ? -K * up - C * vu : 0), N2 = bar ? -K * up - C * vu : N, back = bar ? -K * s - C * vs : s < 0 ? max(0, -K * s - C * vs) : 0, rub = -min(MU * N, abs(vs) * M / h * 0.5) * Math.sign(vs), w = hypot(...this.v); sum += N2;
      const F = [N2 * u[0] + (back + rub) * f[0] - DRAG * w * this.v[0], N2 * u[1] + (back + rub) * f[1] - DRAG * w * this.v[1] - M * G]; for (const j of [0, 1]) { this.v[j] += F[j] / M * h; this.p[j] += this.v[j] * h; } this.s = s; this.h = up; if (!bar && (s > FRONT || up > OVER)) { this.off = true; break; } }
    this.load = sum / n / (M * G); this.last = q; this.t += dt; return this.off; }
}
Seat.REST = -M * G / K;
if (typeof module === 'object' && module.exports) module.exports = Seat; else root.Seat = Seat;
})(typeof self !== 'undefined' ? self : this);
