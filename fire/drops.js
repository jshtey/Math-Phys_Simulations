/* drops.js: small things that fly: water, burning oil, sparks, foam, sand and poured fuel. Global FireDrops; Node: require.
   Each entry is a parcel: w kilograms made of equal drops of diameter d, moved by gravity and drag in the gas around it.
   Drag: Schiller & Naumann's sphere fit. Heat and evaporation: Ranz & Marshall's sphere fit, vapor pressure by Clausius-Clapeyron, Spalding's B number.
   Sparks are char: they burn with the O2 that reaches them, glow, cool by radiation and to the air, shrink and go out. */
(function (root) {
'use strict';
const need = (n, f) => typeof require === 'function' ? require(f) : root[n], Rx = need('FireReaction', './reaction.js'), F = need('FireFuel', './fuel.js');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wetShare = T => { const x = Math.min(0.99999, Math.exp(-LV * 0.018015 / 8.314462 * (1 / T - 1 / 373.15))); return x * 18.015 / (x * 18.015 + (1 - x) * 28.97); };
const { SB, LV, CW, gasK, gasNu, CPG, share, blown } = F, OC = 44.01 / 12.011 - 1, PR = 0.7, KIND = { water: 0, oil: 1, spark: 2, foam: 3, sand: 4, fuel: 5 }, SPARK = 150;      // kg/m3: char, arXiv 2611.38470
class Drops {
  constructor(max = 2600) { this.max = max; this.n = 0; for (const k of ['x', 'y', 'z', 'u', 'v', 'w', 'd', 'm', 'T', 'age']) this[k] = new Float32Array(max); this.kind = new Uint8Array(max); this.next = 0; this.seed = 1; }
  rand() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.rand())) * Math.cos(6.2831853 * this.rand()); }
  add(kind, x, y, z, u, v, w, d, m, T) { if (this.n >= this.max) return false; const i = this.n++; this.kind[i] = KIND[kind]; Object.assign(this, {}); this.x[i] = x; this.y[i] = y; this.z[i] = z; this.u[i] = u; this.v[i] = v; this.w[i] = w; this.d[i] = d; this.m[i] = m; this.T[i] = T; this.age[i] = 0; return true; }
  drop(i) { const j = --this.n; if (i !== j) for (const k of ['x', 'y', 'z', 'u', 'v', 'w', 'd', 'm', 'T', 'age', 'kind']) this[k][i] = this[k][j]; }
  /* W: the world: gasAt(x, y, z, out) -> [T, O2 share, density, u, v, w], put(x, y, z, rates), land(kind, parcel) -> true when it is gone, liquid */
  step(dt, W) {
    const g = this.g ||= new Float64Array(8), a = this.a ||= new Float64Array(16), { x, y, z, u, v, w, d, m, T, kind, age } = this, box = W.box;
    for (let i = this.n - 1; i >= 0; i--) {
      W.gasAt(x[i], y[i], z[i], g); const Tg = g[0], k = kind[i], rho = k === 2 ? SPARK : k === 3 ? 100 : k === 4 ? 1600 : k === 1 || k === 5 ? 850 : 1000; age[i] += dt;
      const du = g[3] - u[i], dv = g[4] - v[i], dw = g[5] - w[i], sp = Math.sqrt(du * du + dv * dv + dw * dw) + 1e-6, Tf = 0.5 * (Tg + T[i]), nu = gasNu(Tf), Re = sp * d[i] / nu, Cd = Re < 1000 ? 24 / Re * (1 + 0.15 * Math.pow(Re, 0.687)) : 0.44;
      const c = 0.75 * Cd * g[2] / rho * sp / d[i], e = 1 / (1 + c * dt); u[i] = (u[i] + c * dt * g[3]) * e; v[i] = (v[i] + c * dt * g[4]) * e; w[i] = (w[i] + dt * (c * g[5] - 9.81)) * e;
      x[i] += u[i] * dt; y[i] += v[i] * dt; z[i] += w[i] * dt;
      if (x[i] < 0 || y[i] < 0 || x[i] > box[0] || y[i] > box[1] || z[i] > box[2] + 0.5) { W.lost(k, m[i]); this.drop(i); continue; }
      const Nu = 2 + 0.6 * Math.sqrt(Re) * Math.cbrt(PR), h = Nu * gasK(Tf) / d[i];
      if (k === 2) {     // spark
        const A = Math.PI * d[i] ** 2, mass = SPARK * Math.PI / 6 * d[i] ** 3, kin = T[i] > 650 ? 1 : 0, burn = kin * h / CPG * g[1] / OC, q = h * (Tg - T[i]) + burn * 32.8e6 - 0.9 * SB * (T[i] ** 4 - 293 ** 4), C = mass * 1800, dT = q * A * dt / C, lim = 200; T[i] += Math.max(-lim, Math.min(lim, dT)); d[i] -= 2 * burn / SPARK * dt; if (d[i] < 1.5e-4 || T[i] < 750 || age[i] > 12) { this.drop(i); continue; }
      } else if (k === 0 || k === 1 || k === 5) {   // liquid drops: vapor leaves by the vapor pressure at the surface and takes its heat from the gas and from the drop itself
        const l = k === 0 ? null : W.liquid, Tb = l ? l.Tb : 373.15, L = l ? l.L : LV, cp = l ? l.cp : CW, num = 6 * m[i] / (rho * Math.PI * d[i] ** 3), A = num * Math.PI * d[i] ** 2;
        if (Tg < 330 && T[i] < 330) { if (W.land(k, i, dt)) this.drop(i); continue; }
        const hA = h * A, C = m[i] * cp, old = T[i]; let lo = Math.min(old, Tg, 280), hi = Math.max(old, Math.min(Tg, Tb - 0.05)), md = 0, q = 0; hi = Math.min(hi, Tb - 0.05);       // backward step: the new temperature at which heat in, vapor out and warming agree
        for (let e = 0; e < 11; e++) { const t = 0.5 * (lo + hi), Y = Math.min(0.9999, l ? share(l, t) : wetShare(t)); md = hA / CPG * -Math.log(1 - Y); q = hA * blown(md * CPG / hA) * (Tg - t); if (q - md * L - C * (t - old) / dt > 0) lo = t; else hi = t; }
        let take = q * dt, ev = Math.min(md * dt, m[i]); const most = W.heatIn(x[i], y[i], z[i]) * 0.5; if (take > most) { ev = Math.max(0, ev - (take - most) / L); take = most; } if (ev > 0.97 * m[i]) ev = m[i]; T[i] = clamp(old + (take - ev * L) / C, 250, Tb);
        a.fill(0); a[8] = -take / dt; if (ev > 0) { if (l) { a[4] = ev * l.atoms[0] / dt; a[5] = ev * l.atoms[1] / dt; a[6] = ev * l.atoms[2] / dt; a[7] = ev * l.heat / dt; a[11] = ev / l.M * 1000 / dt; a[8] += ev * Rx.h(4, T[i]) / dt; W.count.oilBurnt += ev; } else { a[2] = ev / dt; a[8] += ev * Rx.h(2, T[i]) / dt; W.count.steam += ev; } }
        if (z[i] > 0) W.put(x[i], y[i], z[i], a); const left = 1 - ev / m[i]; if (left <= 0) { this.drop(i); continue; } m[i] *= left; d[i] *= Math.cbrt(left);
      }
      if (W.land(k, i, dt)) this.drop(i);
    }
  }
}
Drops.KIND = KIND;
if (typeof module === 'object' && module.exports) module.exports = Drops; else root.FireDrops = Drops;
})(typeof globalThis !== 'undefined' ? globalThis : this);
