/* Solver 9 and 56 on the Solver map. Global NPendulum, or require() in Node.
   Lines 131 to 241 of n_pendulum.html (main, 9bc1cab), unchanged.
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
// ---------- core ----------
// N equal point masses on N massless rigid rods of length l, hung from a fixed point, moving in a plane. Rods can pass through each other.
// theta[i] is the angle of rod i from straight down, omega[i] its rate. y points down. Everything is per unit bead mass, so the mass drops out.
//
// Newton for bead i, with t[i] the tension of rod i divided by the bead mass and u[i] the unit vector along rod i, away from the pivot:
//   a[i] = f[i] - t[i] u[i] + t[i+1] u[i+1]
// A rod keeps its length, so along rod i   u[i].(a[i] - a[i-1]) = -l omega[i]^2.
// That is one equation per rod, each touching only its neighbors: a tridiagonal system for the tensions, solved in O(N) steps.
// Across rod i, theta'' = n[i].(a[i] - a[i-1]) / l with n[i] = du[i]/dtheta[i].
// These are the same equations as Lagrange's with the N x N mass matrix (tests/physics.test.js checks that).
class Chain {
  constructor(N, length = 2, g = 9.81) {
    this.N = N; this.l = length / N; this.g = g; this.drag = 0; this.pull = null; this.time = 0; this.h = 1e-3; this.fresh = false;
    this.y = new Float64Array(2 * N);                       // theta[0..N-1], omega[0..N-1]
    const a = () => new Float64Array(N + 2), b = () => new Float64Array(2 * N);
    this.s = a(); this.c = a(); this.fx = a(); this.fy = a(); this.t = a(); this.e = a(); this.r = a();
    this.k = Array.from({ length: 7 }, b); this.tmp = b();
  }
  rhs(y, out) {
    const { N, l, g, drag, s, c, fx, fy, t, e, r, pull } = this;
    let x = 0, z = 0, vx = 0, vz = 0;
    for (let i = 1; i <= N; i++) {
      const th = y[i - 1], w = y[N + i - 1], S = s[i] = Math.sin(th), C = c[i] = Math.cos(th);
      vx += l * w * C; vz -= l * w * S;
      fx[i] = -drag * vx; fy[i] = g - drag * vz;            // gravity, and drag proportional to speed
      if (pull) {
        x += l * S; z += l * C;
        if (i === pull.i) { fx[i] += pull.k * (pull.x - x) - pull.c * vx; fy[i] += pull.k * (pull.y - z) - pull.c * vz; }
      }
    }
    // forward sweep:  -cos(i-1,i) t[i-1] + d t[i] - cos(i,i+1) t[i+1] = l omega^2 + u[i].(f[i] - f[i-1]),  d = 1 at the pivot, 2 elsewhere
    for (let i = 1; i <= N; i++) {
      const w = y[N + i - 1], first = i === 1;
      let d = first ? 1 : 2, b = l * w * w + s[i] * (fx[i] - (first ? 0 : fx[i - 1])) + c[i] * (fy[i] - (first ? 0 : fy[i - 1]));
      if (!first) { const q = s[i] * s[i - 1] + c[i] * c[i - 1]; d -= q * e[i - 1]; b += q * r[i - 1]; }
      e[i] = i < N ? (s[i] * s[i + 1] + c[i] * c[i + 1]) / d : 0; r[i] = b / d;
    }
    t[N + 1] = 0; t[0] = 0;
    for (let i = N; i >= 1; i--) t[i] = r[i] + e[i] * t[i + 1];
    for (let i = 1; i <= N; i++) {
      const first = i === 1;
      let a = c[i] * (fx[i] - (first ? 0 : fx[i - 1])) - s[i] * (fy[i] - (first ? 0 : fy[i - 1]));
      if (i < N) a += t[i + 1] * (s[i + 1] * c[i] - c[i + 1] * s[i]);
      if (!first) a += t[i - 1] * (s[i - 1] * c[i] - c[i - 1] * s[i]);
      out[i - 1] = y[N + i - 1]; out[N + i - 1] = a / l;
    }
  }
  // One adaptive Dormand-Prince 5(4) step, no longer than max. Returns the time it covered.
  step(max, tol = 1e-8) {
    const { y, k, tmp, N } = this, n = 2 * N;
    if (!this.fresh) { this.rhs(y, k[0]); this.fresh = true; }
    for (let tries = 0; ; tries++) {
      const h = Math.min(this.h, max);
      const [k0, k1, k2, k3, k4, k5, k6] = k;
      for (let i = 0; i < n; i++) tmp[i] = y[i] + h * k0[i] / 5;
      this.rhs(tmp, k1);
      for (let i = 0; i < n; i++) tmp[i] = y[i] + h * (3 / 40 * k0[i] + 9 / 40 * k1[i]);
      this.rhs(tmp, k2);
      for (let i = 0; i < n; i++) tmp[i] = y[i] + h * (44 / 45 * k0[i] - 56 / 15 * k1[i] + 32 / 9 * k2[i]);
      this.rhs(tmp, k3);
      for (let i = 0; i < n; i++) tmp[i] = y[i] + h * (19372 / 6561 * k0[i] - 25360 / 2187 * k1[i] + 64448 / 6561 * k2[i] - 212 / 729 * k3[i]);
      this.rhs(tmp, k4);
      for (let i = 0; i < n; i++) tmp[i] = y[i] + h * (9017 / 3168 * k0[i] - 355 / 33 * k1[i] + 46732 / 5247 * k2[i] + 49 / 176 * k3[i] - 5103 / 18656 * k4[i]);
      this.rhs(tmp, k5);
      for (let i = 0; i < n; i++) tmp[i] = y[i] + h * (35 / 384 * k0[i] + 500 / 1113 * k2[i] + 125 / 192 * k3[i] - 2187 / 6784 * k4[i] + 11 / 84 * k5[i]);
      this.rhs(tmp, k6);
      let err = 0; const wScale = Math.sqrt(9.81 / this.l) + 1;
      for (let i = 0; i < n; i++) {
        const q = h * (71 / 57600 * k0[i] - 71 / 16695 * k2[i] + 71 / 1920 * k3[i] - 17253 / 339200 * k4[i] + 22 / 525 * k5[i] - k6[i] / 40);
        const z = i < N ? q : q / (wScale + Math.abs(y[i]));
        err += z * z;
      }
      err = Math.sqrt(err / n) / tol;
      const grow = err > 0 ? Math.min(4, Math.max(0.2, 0.9 * Math.pow(err, -0.2))) : 4;
      if (err <= 1 || h < 1e-12) {
        y.set(tmp); const f = k[0]; k[0] = k[6]; k[6] = f;     // the last stage is the first of the next step
        if (h === this.h || grow < 1) this.h = h * grow;
        this.time += h; return h;
      }
      this.h = h * grow;
    }
  }
  touch() { this.fresh = false; this.h = Math.min(this.h, 1e-3); }   // after a change to the state or the forces
  advance(dt) { let left = dt; while (left > 1e-13) left -= this.step(left); }
  // Energy per unit bead mass, zero with every bead level with the pivot
  energy() {
    const { N, l, g, y } = this; let vx = 0, vy = 0, h = 0, K = 0, V = 0;
    for (let i = 0; i < N; i++) { const S = Math.sin(y[i]), C = Math.cos(y[i]), w = y[N + i]; vx += l * w * C; vy -= l * w * S; h += l * C; K += (vx * vx + vy * vy) / 2; V -= g * h; }
    return { K, V, E: K + V };
  }
  points(out) {
    let x = 0, y = 0; out[0] = out[1] = 0;
    for (let i = 0; i < this.N; i++) { x += this.l * Math.sin(this.y[i]); y += this.l * Math.cos(this.y[i]); out[2 * i + 2] = x; out[2 * i + 3] = y; }
    return out;
  }
}
// The polymer model: a freely jointed chain in a plane. Its links point independently of each other, and the only thing that lines them up is a pull.
// At temperature T a link pulled with force F has  mean cos = I1(x) / I0(x),  x = F l / kT  (I0, I1 modified Bessel functions).
// In a hanging chain the pull on link i is the weight below it, (N - i + 1) m g.
function align(x) {                                          // I1(x) / I0(x) by its continued fraction
  if (x > 60) return 1 - 1 / (2 * x) - 1 / (8 * x * x) - 1 / (8 * x * x * x);
  let q = 0; for (let k = Math.ceil(x) + 30; k >= 1; k--) q = 1 / (2 * k / x + q);
  return q;
}
// kT per unit bead mass, from the energy alone: E = N kT / 2 + the mean potential energy of the model at that temperature
function temperature(N, l, g, E) {
  const at = T => { let e = N * T / 2; for (let j = 1; j <= N; j++) e -= j * g * l * align(j * g * l / T); return e; };
  let a = 1e-12, b = 1; while (at(b) < E) b *= 2;
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (at(m) < E) a = m; else b = m; }
  return (a + b) / 2;
}

const solverApi = { Chain, align, temperature };
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.NPendulum = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
