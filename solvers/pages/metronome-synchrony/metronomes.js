/* Solver 11 on the Solver map. Global MetroCore, or require() in Node.
   Lines 223 to 438 of Metronomes (index.html) (private page, version 1798100604-9796), unchanged.
   Only this note was added: the copy already has its export. */
/* Coupled metronomes on a shared board.
 *
 * Model (Pantaleone, Am. J. Phys. 70, 992 (2002), generalised to N bodies):
 *   each metronome is a pendulum (bob mass m, length r_i, small-angle frequency W_i = sqrt(g/r_i))
 *   driven by an escapement modelled as a van der Pol term, mounted on a board of mass M that is
 *   free to move horizontally (position x).
 *
 *   th_i'' = -W_i^2 sin th_i - e W_i ((th_i/th0)^2 - 1) th_i' - (cos th_i / r_i) x''
 *   (M + N m) x'' + m sum_i r_i (th_i'' cos th_i - th_i'^2 sin th_i) + c x' + k x = 0
 *
 * Substituting the first into the second gives x'' explicitly (one mean-field sum, O(N)):
 *   x'' (rho + <sin^2 th>) = -< r_i (f_i cos th_i - th_i'^2 sin th_i) > - gam x' - kap x
 * with rho = M/(N m), f_i = the uncoupled part of th_i'', gam = c/(N m), kap = k/(N m).
 */
(function (root) {
  'use strict';
  var G = 9.81;
  var TAU = Math.PI * 2;

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gaussian(rng) {
    var u = 0, v = 0;
    while (u === 0) u = rng();
    v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
  }

  function Sim(N, seed) {
    this.N = N;
    this.rng = mulberry32(seed == null ? 1 : seed);
    var F = Float64Array;
    this.th = new F(N); this.om = new F(N);
    this.W = new F(N); this.W2 = new F(N); this.R = new F(N); this.invR = new F(N); this.E = new F(N);
    this.z = new F(N);              // fixed standard-normal deviates -> natural tempo
    this._thT = new F(N); this._omT = new F(N);
    this._sTh = new F(N); this._sOm = new F(N);
    this._F = new F(N); this._C = new F(N);
    this.x = 0; this.v = 0; this.a = 0; this.t = 0;
    // parameters (set with setParams)
    this.f0 = 80 / 60;   // full-swing frequency, Hz (a "160 bpm" metronome ticks twice per cycle)
    this.sigma = 0.0;    // fractional spread of natural tempo
    this.mu = 0.05;      // bob mass fraction  N m / (M + N m)
    this.e = 0.1;        // CHOSEN: escapement strength (van der Pol), dimensionless. Pantaleone 2002 fitted 0.010 to real metronomes
    this.th0 = 0.4;      // van der Pol angle scale; swing amplitude ~ 2 th0
    this.fric = 0.02;    // board friction  c / ((M + N m) W0)
    this.spring = 0.02;  // board centring spring  k / ((M + N m) W0^2)
    for (var i = 0; i < N; i++) this.z[i] = gaussian(this.rng);
    this._derive();
  }

  Sim.prototype._derive = function () {
    var N = this.N, W0 = TAU * this.f0;
    this.W0 = W0;
    for (var i = 0; i < N; i++) {
      var w = W0 * (1 + this.sigma * this.z[i]);
      if (w < 0.2 * W0) w = 0.2 * W0;
      this.W[i] = w; this.W2[i] = w * w;
      this.R[i] = G / (w * w); this.invR[i] = (w * w) / G;
      this.E[i] = this.e * w;
    }
    this.rho = (1 - this.mu) / this.mu;
    this.gam = this.fric * (1 + this.rho) * W0;
    this.kap = this.spring * (1 + this.rho) * W0 * W0;
    this.invTh0sq = 1 / (this.th0 * this.th0);
  };

  Sim.prototype.setParams = function (p) {
    for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) this[k] = p[k];
    this._derive();
  };

  /* Starting state. dist: 'uniform' | 'gaussian' | 'bimodal' | 'wave' | 'rest'
   * spread: std-dev in radians (gaussian, bimodal).
   * u: optional array of positions in [0,1) across the board (wave); defaults to i/N. */
  Sim.prototype.init = function (dist, spread, u) {
    var N = this.N, rng = this.rng, A = 2 * this.th0, i, ph;
    var th = this.th, om = this.om, W = this.W;
    spread = spread || 0;
    for (i = 0; i < N; i++) {
      var amp = A;
      if (dist === 'gaussian') ph = spread * gaussian(rng);
      else if (dist === 'bimodal') ph = (rng() < 0.5 ? 0 : Math.PI) + spread * gaussian(rng);
      else if (dist === 'wave') ph = TAU * (u ? u[i] : i / N) + 0.02 * gaussian(rng);
      else if (dist === 'rest') {            // pulled aside by a random angle and let go
        var a0 = (2 * rng() - 1) * 1.25 * A;
        amp = Math.abs(a0); ph = a0 >= 0 ? 0 : Math.PI;
      } else ph = TAU * rng();               // 'uniform'
      th[i] = amp * Math.cos(ph);
      om[i] = -amp * W[i] * Math.sin(ph);
    }
    this.balance();
    this.a = 0; this.t = 0;
  };

  /* Put the board where zero total momentum and a centred centre of mass require it. */
  Sim.prototype.balance = function () {
    var N = this.N, th = this.th, om = this.om, R = this.R, sx = 0, sv = 0;
    for (var i = 0; i < N; i++) {
      sx += R[i] * Math.sin(th[i]);
      sv += R[i] * om[i] * Math.cos(th[i]);
    }
    this.x = -this.mu * sx / N;
    this.v = -this.mu * sv / N;
  };

  /* Give a random fraction of the metronomes (at least one) a fresh random phase, keeping each one's swing size. */
  Sim.prototype.scatter = function (frac) {
    var N = this.N, th = this.th, om = this.om, W = this.W, rng = this.rng, hit = 0, self = this;
    function kick(i) {
      var X = th[i], Y = om[i] / W[i], amp = Math.sqrt(X * X + Y * Y), ph = TAU * rng();
      th[i] = amp * Math.cos(ph);
      om[i] = -amp * W[i] * Math.sin(ph);
      hit++;
    }
    for (var i = 0; i < N; i++) if (rng() < frac) kick(i);
    if (!hit) kick(Math.min(N - 1, Math.floor(rng() * N)));
    self.balance();
    return hit;
  };

  /* Board acceleration for a given state; fills _F (uncoupled angular accel) and _C (cos/r). */
  Sim.prototype._accel = function (th, om, x, v) {
    var N = this.N, W2 = this.W2, E = this.E, R = this.R, invR = this.invR;
    var F = this._F, C = this._C, q = this.invTh0sq;
    var S = 0, S2 = 0;
    for (var i = 0; i < N; i++) {
      var t = th[i], w = om[i];
      var s = Math.sin(t), c = Math.cos(t);
      var f = -W2[i] * s - E[i] * (t * t * q - 1) * w;
      F[i] = f; C[i] = c * invR[i];
      S += R[i] * (f * c - w * w * s);
      S2 += s * s;
    }
    return (-(S / N) - this.gam * v - this.kap * x) / (this.rho + S2 / N);
  };

  /* One classical RK4 step. */
  Sim.prototype.step = function (dt) {
    var N = this.N, th = this.th, om = this.om, thT = this._thT, omT = this._omT;
    var sTh = this._sTh, sOm = this._sOm, F = this._F, C = this._C;
    var h2 = 0.5 * dt, h6 = dt / 6, i, k, a, x = this.x, v = this.v, xT, vT, sx, sv, w;

    a = this._accel(th, om, x, v);
    for (i = 0; i < N; i++) {
      k = F[i] - C[i] * a; w = om[i];
      sOm[i] = k; sTh[i] = w;
      thT[i] = th[i] + h2 * w; omT[i] = w + h2 * k;
    }
    sx = v; sv = a; xT = x + h2 * v; vT = v + h2 * a;

    a = this._accel(thT, omT, xT, vT);
    for (i = 0; i < N; i++) {
      k = F[i] - C[i] * a; w = omT[i];
      sOm[i] += 2 * k; sTh[i] += 2 * w;
      thT[i] = th[i] + h2 * w; omT[i] = om[i] + h2 * k;
    }
    sx += 2 * vT; sv += 2 * a; xT = x + h2 * vT; vT = v + h2 * a;

    a = this._accel(thT, omT, xT, vT);
    for (i = 0; i < N; i++) {
      k = F[i] - C[i] * a; w = omT[i];
      sOm[i] += 2 * k; sTh[i] += 2 * w;
      thT[i] = th[i] + dt * w; omT[i] = om[i] + dt * k;
    }
    sx += 2 * vT; sv += 2 * a; xT = x + dt * vT; vT = v + dt * a;

    a = this._accel(thT, omT, xT, vT);
    for (i = 0; i < N; i++) {
      k = F[i] - C[i] * a;
      th[i] += h6 * (sTh[i] + omT[i]);
      om[i] += h6 * (sOm[i] + k);
    }
    this.x = x + h6 * (sx + vT);
    this.v = v + h6 * (sv + a);
    this.a = a;
    this.t += dt;
  };

  /* Kuramoto order parameter from phase-space angle phi = atan2(-th'/W, th). */
  Sim.prototype.order = function (out) {
    var N = this.N, th = this.th, om = this.om, W = this.W, cx = 0, cy = 0;
    for (var i = 0; i < N; i++) {
      var X = th[i], Y = -om[i] / W[i], n = Math.sqrt(X * X + Y * Y);
      if (n > 0) { cx += X / n; cy += Y / n; }
    }
    cx /= N; cy /= N;
    var r = Math.sqrt(cx * cx + cy * cy);
    if (out) { out.r = r; out.psi = Math.atan2(cy, cx); }
    return r;
  };

  /* Total energy and horizontal momentum per unit bob mass, averaged per metronome. */
  Sim.prototype.energy = function () {
    var N = this.N, th = this.th, om = this.om, R = this.R, v = this.v, e = 0, p = 0;
    for (var i = 0; i < N; i++) {
      var s = Math.sin(th[i]), c = Math.cos(th[i]);
      var vx = v + R[i] * om[i] * c, vy = R[i] * om[i] * s;
      e += 0.5 * (vx * vx + vy * vy) + G * R[i] * (1 - c);
      p += vx;
    }
    return {
      E: e / N + 0.5 * this.rho * v * v + 0.5 * this.kap * this.x * this.x,
      P: p / N + this.rho * v
    };
  };

  root.Sim = Sim; root.mulberry32 = mulberry32; root.gaussian = gaussian; root.G = G;
})(typeof module !== 'undefined' && module.exports ? module.exports : (this.MetroCore = {}));
