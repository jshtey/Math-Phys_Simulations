/* moist-air.js: Moist air engine V1, with rain. Wind, temperature, pressure, vapor, cloud water and rain in a vertical slice over ground of any shape.
   No page code, no libraries. Works in a page (<script src>), in a Web Worker (importScripts) and in Node (require).

     const a = new MoistAir({ nx: 240, nz: 100, dx: 500, dz: 160, ground: x => height in m, air: MoistAir.standardAir({ T: 288.15, RH: 0.8 }), wind: 10 });
     a.run(3600)                 one hour (or a.step() for one time step)
     a.fields()                  { T, p, qv, ql, u, w, B }: kelvin, pascal, kg/kg, kg/kg, m/s, m/s, m/s2, at cell centers
     a.at(x, z), a.budget(), a.save(), MoistAir.load(saved)
     rain: true in the options turns rain on (it is off unless asked for). Then a.rainfall() is the rain on the ground in mm per column, a.rainRate() mm per hour now, and fields().qr the rain in the air

   One column after another: cell (i, k) is at index i * (nz + 1) + k, with k counted upward from z = 0. The last k in each column is spare.
   u sits on the left side of its cell, w on the bottom. vol says how much of a cell is air: 0 is rock.

   THE EQUATIONS (anelastic, moist; the form of Pauluis 2008, J. Atmos. Sci. 65, 2719)
     div(rho0 v) = 0                                   air can expand as it rises, but sound is left out
     Dv/Dt = -grad(phi) + B zhat,  B = g (a - a0)/a0   a = volume of 1 kg at the background pressure p0(z), a0 = the same for the background air
     Dq/Dt = 0                                         q = all water, vapor and cloud, kg per kg of moist air
     DE/Dt = -B w,  E = h + g z                        h = enthalpy; the work done by buoyancy leaves the heat and becomes wind
   Vapor and cloud come from q and h: no vapor above saturation, and no cloud below it. Heat released by condensing is inside h.
   With rain on, q is vapor + cloud, and a third kind of water r is rain: Dr/Dt = cloud turned into rain - evaporation + what falls in - what falls out. The three rates and the fall speed are Kessler's fits (see KESSLER). Their heat, weight and drag follow from the laws above: rain weighs on the air, evaporating takes heat from it, and the height that falling drops lose warms it.

   THE METHOD
     Square cells with the ground cutting through them (Adcroft et al. 1997, Mon. Wea. Rev. 125, 2293); a sliver of a cell shares one straight-line profile with the cells above it (as in Berger & Giuliani 2021, J. Comput. Phys. 428, 109820).
     Heat and water: WENO5 upwinding (Jiang & Shu 1996; weights of Borges et al. 2008). Wind: plain fifth-order upwinding (Wicker & Skamarock 2002). Three-stage SSP Runge-Kutta (Shu & Osher 1988).
     Pressure: Poisson's equation by multigrid, as in solver 31 of the Solver map, but with walls, layers of different density and whole columns solved at once.
   Ready for 3D: every operator is a sweep along one direction over columns; the third direction needs a second x-like sweep and coarsening in y too.

   LEFT OUT in V1: ice, hail and snow, sunlight, the Earth's spin, heat and friction from the ground, and any model for swirls smaller than a cell. */
(function (root) {
'use strict';

/* The numbers of the Bryan & Fritsch (2002) moist benchmark, Mon. Wea. Rev. 130, 2917, as listed in Duarte et al. (2014), arXiv:1311.4265, section 4. Joules, kilograms, kelvin, pascal.
   Rd, Rv: gas constants of dry air and vapor. cpd, cpv, cl: heat to warm dry air, vapor (both at even pressure) and liquid water. L0, e0: heat of condensing and vapor pressure at T0. */
const WATER = { Rd: 287, Rv: 461, cpd: 717 + 287, cpv: 1424 + 461, cl: 4186, T0: 273.15, e0: 611, L0: 2.5e6, g: 9.81 };

/* ---------- moist air at one point ---------- */
class Thermo {
  constructor(c) {
    Object.assign(this, WATER, c); this.eps = this.Rd / this.Rv; this.dc = this.cpv - this.cl;
    // Vapor pressure over liquid water: the Clausius-Clapeyron law with L = L0 + (cpv - cl)(T - T0), integrated exactly. Kept as a table with its exact slope.
    const n = this.n = 801, t = this.tab = new Float64Array(2 * n); this.lo = 130; this.ds = 0.3;
    for (let i = 0; i < n; i++) { const T = this.lo + i * this.ds; t[2 * i] = this.esExact(T); t[2 * i + 1] = t[2 * i] * this.L(T) / (this.Rv * T * T) * this.ds; }
    this.T = 0; this.ql = 0; this.a = 0;
  }
  L(T) { return this.L0 + this.dc * (T - this.T0); }
  esExact(T) { const { T0, Rv, dc } = this; return this.e0 * Math.pow(T / T0, dc / Rv) * Math.exp((this.L0 - dc * T0) / Rv * (1 / T0 - 1 / T)); }
  es(T) { let x = (T - this.lo) / this.ds; if (!(x > 0)) x = 0; let i = x | 0; if (i > this.n - 2) i = this.n - 2; const f = x - i, t = this.tab, a = t[2 * i], b = t[2 * i + 2], da = t[2 * i + 1], db = t[2 * i + 3], d = b - a;
    return a + f * (da + f * (3 * d - 2 * da - db + f * (da + db - 2 * d))); }
  qsat(T, p, q = 0) { const e = this.es(T); return (1 - q) * this.eps * e / (p - e); }      // vapor that air at T and p can hold, kg per kg of moist air whose total water is q
  h(T, q, ql) { const t = T - this.T0; return ((1 - q) * this.cpd + q * this.cl) * t + (q - ql) * (this.L0 + this.dc * t); }
  volume(T, q, ql, p) { return T * ((1 - q) * this.Rd + (q - ql) * this.Rv) / p; }          // m3 per kg
  solve(h, q, p, r = 0) {                                // enthalpy, vapor + cloud q, pressure, rain r -> T, cloud water ql, volume a. Rain has the air's temperature and does not evaporate here
    const { cpd, cpv, cl, L0, T0, Rv, dc, eps } = this, dry = (1 - q - r) * cpd; let T = T0 + (h - q * L0) / (dry + q * cpv + r * cl), e = this.es(T), qv = q;
    if (q * (p - e) > (1 - q - r) * eps * e) {               // more vapor than it can hold: some condenses and warms it (Newton's method)
      const c = dry + (q + r) * cl;
      for (let n = 0; n < 12; n++) { e = this.es(T); qv = (1 - q - r) * eps * e / (p - e); const L = L0 + dc * (T - T0), s = qv * L / (Rv * T * T) * p / (p - e), d = (h - c * (T - T0) - qv * L) / (c + L * s + qv * dc); T += d; if (d < 1e-7 && d > -1e-7) break; }
      e = this.es(T); qv = (1 - q - r) * eps * e / (p - e); if (qv > q) qv = q;
    }
    this.T = T; this.ql = q - qv; this.a = T * ((1 - q - r) * this.Rd + qv * Rv) / p; return this;
  }
  /* Lifting condensation level: how high air of T, p and relative humidity RH has to rise, unmixed, to reach saturation. By search along the dry rate, m */
  lcl(T, p, RH) { const e = RH * this.es(T), r = this.eps * e / (p - e), q = r / (1 + r), c = (1 - q) * this.cpd + q * this.cpv, R = (1 - q) * this.Rd + q * this.Rv; let a = 0, b = c / this.g * (T - this.lo); for (let i = 0; i < 50; i++) { const z = (a + b) / 2, t = T - this.g / c * z; if (e * Math.pow(t / T, c / R) > this.es(t)) b = z; else a = z; } return a; }
  /* Entropy-like temperature that a lifted parcel keeps if nothing mixes in, dry or cloudy (wet equivalent potential temperature, Emanuel 1994; Bryan & Fritsch 2002, eq. 39) */
  thetaE(T, q, ql, p) { const r = q / (1 - q), rv = (q - ql) / (1 - q), e = p * rv / (this.eps + rv), c = this.cpd + this.cl * r, H = rv > 0 ? Math.pow(e / this.es(T), -rv * this.Rv / c) : 1; return T * Math.pow((p - e) / 1e5, -this.Rd / c) * H * Math.exp(this.L(T) * rv / (c * T)); }
}

/* ---------- rain ---------- */
/* The warm rain scheme of Kessler (1969), Meteorol. Monogr. 32, in the form of Klemp & Wilhelmson (1978), J. Atmos. Sci. 35, 1070, eqs. 2.13 to 2.15.
   Every number here is a FIT to drops as measured, not a law. They are taken from NCAR's own copy of the scheme (ESCOMP/atmospheric_physics, schemes/kessler/kessler.F90), as the papers could not be opened.
   Mixing ratios are kg per kg of dry air. rho is dry air, kg/m3; the fits count it in g/cm3, hence the 0.001. */
const KESSLER = {
  auto: 0.001, over: 0.001,                              // cloud over 1 g/kg turns into rain, 0.1% of the excess each second
  collect: 2.2, collectPower: 0.875,                     // falling rain sweeps up cloud
  fall: 36.34, fallPower: 0.1364,                        // fall speed, m/s (some papers print the power as 0.1346: arXiv:2207.02190)
  vent0: 1.6, vent: 124.9, ventPower: 0.2046, evapPower: 0.525, evapA: 5.4e5, evapB: 2.55e6   // evaporation, faster for falling drops
};
const Rain = {
  // cloud turned into rain in dt seconds, both ways together (collecting taken at the end of the step, so that it cannot use up more cloud than there is)
  made(k, qc, qr, dt) { const left = (qc - dt * k.auto * Math.max(qc - k.over, 0)) / (1 + dt * k.collect * Math.pow(qr, k.collectPower)); return qc - left; },
  // rain evaporated per second into air with vapor qv, which could hold qs, at p pascal
  evaporation(k, qv, qs, qr, rho, p) { if (!(qr > 0 && qv < qs)) return 0; const r = 0.001 * rho, x = r * qr; return (k.vent0 + k.vent * Math.pow(x, k.ventPower)) * Math.pow(x, k.evapPower) / (k.evapA + k.evapB / (0.01 * p * qs)) * (1 - qv / qs) / r; },
  speed(k, qr, rho, rhoGround) { return qr > 0 ? k.fall * Math.pow(0.001 * rho * qr, k.fallPower) * Math.sqrt(rhoGround / rho) : 0; }
};

/* ---------- background air: each profile gives T and all water q from height and pressure ---------- */
/* The 1976 standard atmosphere's temperature (solver 80 has the same layers): 6.5 C colder per km up to 11 km, then even. T moves the whole curve.
   Humidity falls with height as in Weisman & Klemp (1982), Mon. Wea. Rev. 110, 504: 1 - 3/4 (z / top)^(5/4), times RH at the ground. */
function standardAir(o = {}) {
  const T = o.T ?? 288.15, RH = o.RH ?? 0.7, lapse = o.lapse ?? 0.0065, top = o.top ?? 11000;
  return (z, p, t) => { const Tz = T - lapse * Math.min(z, top), rh = RH * (z < top ? 1 - 0.75 * Math.pow(z / top, 1.25) : 0.25), e = rh * t.es(Tz), r = t.eps * e / (p - e); return { T: Tz, q: r / (1 + r) }; };
}
// Even stability: N in 1/s; N = 0 is air mixed to one potential temperature
function steadyN(o = {}) { const T = o.T ?? 288.15, N = o.N ?? 0.01, RH = o.RH ?? 0, p0 = o.p ?? 101325;
  return (z, p, t) => { const Tz = T * Math.exp(N * N * z / t.g) * Math.pow(p / p0, t.Rd / t.cpd), e = RH * t.es(Tz), r = t.eps * e / (p - e); return { T: Tz, q: r / (1 + r) }; }; }
const evenT = T => () => ({ T, q: 0 });

/* ---------- the pressure solver ---------- */
class Multigrid {                                        // sum over sides of c * (x_neighbor - x) = b. Sides are periodic; rock has c = 0.
  constructor(nx, S, cx, cz) {
    this.S = S; this.levels = [];
    for (;;) {
      const n = nx * S, l = { nx, cx, cz, inv: new Float64Array(n), up: new Float64Array(n), x: new Float64Array(n), b: new Float64Array(n), r: new Float64Array(n), on: new Uint8Array(n), y: new Float64Array(S) }; this.levels.push(l);
      for (let i = 0; i < nx; i++) { const a = i * S, e = (i + 1) % nx * S; let last = 0;
        for (let k = 0; k < S; k++) { const low = cz[a + k], high = k + 1 < S ? cz[a + k + 1] : 0; let d = low + high + (nx > 1 ? cx[a + k] + cx[e + k] : 0); if (d <= 0) { last = 0; continue; }
          l.on[a + k] = 1; d = d * (1 + 1e-9) - low * last; l.inv[a + k] = 1 / d; last = high / d; l.up[a + k] = last; } }
      if (nx % 2 || nx < 4) break;
      const m = nx / 2, X = new Float64Array(m * S), Z = new Float64Array(m * S);
      for (let i = 0; i < m; i++) for (let k = 0; k < S; k++) { const f = 2 * i * S + k; X[i * S + k] = 0.5 * cx[f]; Z[i * S + k] = cz[f] + cz[f + S]; }
      nx = m; cx = X; cz = Z;
    }
  }
  sweep(l, odd, step) { const { nx, cx, cz, inv, up, x, b, y } = l, S = this.S;       // solve whole columns at once, every other one
    for (let i = odd; i < nx; i += step) { const a = i * S, W = (i ? i - 1 : nx - 1) * S, E = (i + 1 < nx ? i + 1 : 0) * S; let t = 0;
      if (nx > 1) for (let k = 0; k < S; k++) y[k] = t = (cx[a + k] * x[W + k] + cx[E + k] * x[E + k] - b[a + k] + cz[a + k] * t) * inv[a + k];
      else for (let k = 0; k < S; k++) y[k] = t = (cz[a + k] * t - b[a + k]) * inv[a + k];
      t = 0; for (let k = S - 1; k >= 0; k--) x[a + k] = t = y[k] + up[a + k] * t; } }
  smooth(l, first) { if (l.nx < 2 || l.nx % 2) this.sweep(l, 0, 1); else { this.sweep(l, first, 2); this.sweep(l, 1 - first, 2); } }
  residual(l) { const { nx, cx, cz, x, b, r, on } = l, S = this.S; let m = 0;
    for (let i = 0; i < nx; i++) { const a = i * S, W = (i ? i - 1 : nx - 1) * S, E = (i + 1 < nx ? i + 1 : 0) * S;
      for (let k = 0; k < S; k++) { const c = a + k; if (!on[c]) { r[c] = 0; continue; } const v = x[c]; let s = b[c] - cx[c] * (x[W + k] - v) - cx[E + k] * (x[E + k] - v); if (k) s -= cz[c] * (x[c - 1] - v); if (k + 1 < S) s -= cz[c + 1] * (x[c + 1] - v); r[c] = s; m += s * s; } }
    return Math.sqrt(m); }
  cycle(q) { const l = this.levels[q], S = this.S; if (q === this.levels.length - 1) { for (let n = 0; n < (l.nx > 1 ? 8 : 1); n++) this.smooth(l, 0); return; }
    this.smooth(l, 0); this.residual(l); const c = this.levels[q + 1], m = c.nx;
    for (let i = 0; i < m; i++) for (let k = 0; k < S; k++) { const f = 2 * i * S + k; c.b[i * S + k] = l.r[f] + l.r[f + S]; } c.x.fill(0); this.cycle(q + 1);
    for (let i = 0; i < m; i++) { const a = i * S, W = (i ? i - 1 : m - 1) * S, E = (i + 1 < m ? i + 1 : 0) * S, f = 2 * a;
      for (let k = 0; k < S; k++) { const v = c.x[a + k]; if (l.on[f + k]) l.x[f + k] += c.on[W + k] ? 0.75 * v + 0.25 * c.x[W + k] : v; if (l.on[f + S + k]) l.x[f + S + k] += c.on[E + k] ? 0.75 * v + 0.25 * c.x[E + k] : v; } }
    this.smooth(l, 1); }
  solve(tol, max) { const l = this.levels[0]; let e = 0, n = 0; do { this.cycle(0); e = this.residual(l); n++; } while (e > tol && n < max); this.rounds = n; return e; }
}

/* ---------- upwind reconstruction ---------- */
function weno(a, b, c, d, e) {                           // value at the side between c and d, from five cells, c being upwind
  const p = a - 2 * b + c, q = b - 2 * c + d, r = c - 2 * d + e, x = a - 4 * b + 3 * c, y = b - d, z = 3 * c - 4 * d + e, s0 = 13 / 12 * p * p + 0.25 * x * x, s1 = 13 / 12 * q * q + 0.25 * y * y, s2 = 13 / 12 * r * r + 0.25 * z * z;
  const t = Math.abs(s0 - s2), f0 = t / (s0 + 1e-40), f1 = t / (s1 + 1e-40), f2 = t / (s2 + 1e-40), w0 = 0.1 * (1 + f0), w1 = 0.6 * (1 + f1), w2 = 0.3 * (1 + f2);
  return (w0 * (2 * a - 7 * b + 11 * c) + w1 * (5 * c - b + 2 * d) + w2 * (2 * c + 5 * d - e)) / (6 * (w0 + w1 + w2));
}
function up5(a, b, c, d, e) { return (2 * a - 13 * b + 47 * c + 27 * d - 3 * e) / 60; }   // the same without the guard against overshoot: for the wind, which has no sharp edges like a cloud's
function weno3(b, c, d) { const s0 = (c - b) * (c - b), s1 = (d - c) * (d - c), t = Math.abs(s0 - s1), w0 = (1 + t / (s0 + 1e-40)) / 3, w1 = (1 + t / (s1 + 1e-40)) * 2 / 3; return (w0 * (3 * c - b) + w1 * (c + d)) / (2 * (w0 + w1)); }
function side(f, v, code, m2, m1, c, p1) {               // near the ground: f between points m1 and c, carried by the mass flux v
  if (code === 3) return v > 0 ? weno3(f[m2], f[m1], f[c]) : weno3(f[p1], f[c], f[m1]);
  if (code === 1) return v > 0 ? f[m1] : f[c];
  return code === 2 ? f[m1] : f[c];                      // only one of the two is air
}

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

class MoistAir {
  constructor(o) {
    const { nx, nz, dx, dz } = o; if (!(nx >= 8 && nz >= 8 && dx > 0 && dz > 0)) throw new Error('MoistAir needs nx, nz (8 or more), dx and dz');
    if (nx % 8) throw new Error('nx has to be a multiple of 8, and works best with many factors of 2');
    this.o = o; this.nx = nx; this.nz = nz; this.dx = dx; this.dz = dz; this.S = nz + 1; this.N = nx * this.S; this.top = nz * dz; this.width = nx * dx; this.nu = o.nu || 0; this.cfl = o.cfl || 0.8; this.time = 0; this.steps = 0;
    this.th = new Thermo(o.water); this.kessler = o.rain ? { ...KESSLER, ...(o.rain === true ? {} : o.rain) } : null; this.wind = typeof o.wind === 'function' ? o.wind : () => o.wind || 0;
    this.makeGround(o.ground); this.makeAir(o.air || standardAir()); this.makeMesh(); this.makeSponge(o.sponge); this.start();
  }
  arr() { return new Float64Array(this.N); }

  /* Ground heights on the sides between columns, straight in between */
  makeGround(g) {
    const n = this.nx, h = this.ground = new Float64Array(n + 1);
    if (typeof g === 'function') for (let i = 0; i <= n; i++) h[i] = g(i * this.dx); else if (g) { if (g.length < n) throw new Error('ground needs a height for each of the nx sides'); for (let i = 0; i < n; i++) h[i] = g[i]; }
    h[n] = h[0]; let lo = 1e9, hi = 0, steep = 0; for (let i = 0; i < n; i++) { if (!(h[i] >= 0)) throw new Error('Ground heights must be 0 or more'); lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); steep = Math.max(steep, Math.abs(h[i + 1] - h[i]) / this.dx); }
    if (hi > 0.6 * this.top) throw new Error('The ground reaches over 60% of the height of the box'); this.peak = hi; this.slope = steep;
  }
  /* Background air in balance: dp/dz = -g / a, in steps of about 5 m */
  makeAir(f) {
    const t = this.th, n = this.fine = Math.ceil(this.top / 5) , d = this.fd = this.top / n, P = this.P = new Float64Array(n + 1), E = this.Eb = new Float64Array(n + 1), Q = this.Qb = new Float64Array(n + 1); let p = this.o.p || 101325; this.airAt = f;
    const vol = (z, p) => { const s = f(z, p, t), ql = Math.max(0, s.q - t.qsat(s.T, p, s.q)); return t.volume(s.T, s.q, ql, p); };
    for (let k = 0; k <= n; k++) { const z = k * d, s = f(z, p, t), ql = Math.max(0, s.q - t.qsat(s.T, p, s.q)); P[k] = p; Q[k] = s.q; E[k] = t.h(s.T, s.q, ql) + t.g * z; const mid = p - 0.5 * d * t.g / vol(z, p); p -= d * t.g / vol(z + d / 2, mid); }
  }
  look(tab, z) { const x = clamp(z / this.fd, 0, this.fine - 1e-9), i = x | 0, f = x - i; return tab === this.P ? tab[i] * Math.pow(tab[i + 1] / tab[i], f) : tab[i] + f * (tab[i + 1] - tab[i]); }

  makeMesh() {
    const { nx, nz, dx, dz, S, ground: h, th } = this;
    const [vol, ax, az, zc, M, Mu, Mw, Ec, Qc, Ex, Qx, zx, pc, a0] = Array.from({ length: 14 }, () => this.arr()), Ez = new Float64Array(S), Qz = new Float64Array(S), rho = this.rho = new Float64Array(S), rf = this.rf = new Float64Array(S);
    Object.assign(this, { vol, ax, az, zc, M, Mu, Mw, Ec, Qc, Ex, Qx, Ez, Qz, zx, pc, a0 }); const bw = this.bw = this.arr();
    const vAt = z => { const p = this.look(this.P, z); return th.solve(this.look(this.Eb, z) - th.g * z, this.look(this.Qb, z), p).a; };
    for (let k = 0; k < nz; k++) rho[k] = 1 / vAt((k + 0.5) * dz); for (let k = 1; k < nz; k++) rf[k] = 0.5 * (rho[k - 1] + rho[k]);
    for (let k = 0; k <= nz; k++) { Ez[k] = this.look(this.Eb, k * dz); Qz[k] = this.look(this.Qb, k * dz); }
    for (let i = 0; i < nx; i++) { const a = Math.min(h[i], h[i + 1]), b = Math.max(h[i], h[i + 1]), w = b - a, under = z => w > 0 ? clamp((z - a) / w, 0, 1) : z > a - 1e-9 ? 1 : 0;
      for (let k = 0; k < nz; k++) { const c = i * S + k, z0 = k * dz, z1 = z0 + dz, f0 = under(z0), f1 = 1 - under(z1), r = Math.max(0, 1 - f0 - f1), lo = clamp(a, z0, z1), hi = clamp(b, z0, z1);
        const m1 = f0 * z0 + f1 * z1 + r * (lo + hi) / 2, m2 = f0 * z0 * z0 + f1 * z1 * z1 + r * (lo * lo + lo * hi + hi * hi) / 3, v = (z1 - m1) / dz;   // means of the floor of the air, and of its square
        if (v < 0.02) { zc[c] = z0 + dz / 2; continue; }   // a cell that is over 98% rock counts as rock
        vol[c] = v; zc[c] = (z1 * z1 - m2) / 2 / (v * dz); az[c] = k ? under(z0) : 0; M[c] = rho[k] * v * dx * dz; } }
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const c = i * S + k, l = (i ? i - 1 : nx - 1) * S + k; if (k && !vol[c - 1]) az[c] = 0; ax[c] = vol[c] && vol[l] ? clamp(((k + 1) * dz - h[i]) / dz, 0, 1) : 0; if (ax[c] < 1e-6) ax[c] = 0; zx[c] = (k + 1) * dz - ax[c] * dz / 2; }
    for (let i = 0; i < nx; i++) for (let k = 0; k <= nz; k++) { const c = i * S + k, l = (i ? i - 1 : nx - 1) * S + k; if (ax[c]) Mu[c] = rho[k] * ax[c] * dx * dz;   // the wind's mass on a side goes with the open area, as the pressure's push does. Then the pressure moves energy about and never makes any
      if (az[c]) { Mw[c] = rf[k] * az[c] * dx * dz; bw[c] = clamp((k * dz - zc[c - 1]) / (zc[c] - zc[c - 1]), 0, 1); }   // share of the upper cell in the buoyancy at the side between two
      Ec[c] = this.look(this.Eb, zc[c]); Qc[c] = this.look(this.Qb, zc[c]); Ex[c] = this.look(this.Eb, zx[c]); Qx[c] = this.look(this.Qb, zx[c]); pc[c] = this.look(this.P, zc[c]); a0[c] = th.solve(Ec[c] - th.g * zc[c], Qc[c], pc[c]).a; }
    // the lowest air in each column, and the slope there, for the wind that follows the ground
    this.floor = new Int32Array(nx); this.tilt = new Float64Array(nx); for (let i = 0; i < nx; i++) { let k = 0; while (!vol[i * S + k]) k++; this.floor[i] = k; this.tilt[i] = (h[i + 1] - h[i]) / dx; }
    // which points a reconstruction may use. Codes: 5 and 3 points, 1 upwind, 2 only the lower or left one is air, 4 only the other one
    const okS = c => vol[c] > 0, okU = c => ax[c] > 0, okW = c => { const k = c % S, i = (c - k) / S; return az[c] > 0 || k === nz || k === this.floor[i]; };
    const code = (ok, p, near) => ok(p[2]) && ok(p[3]) ? ok(p[1]) && ok(p[4]) ? ok(p[0]) && ok(p[5]) ? 5 : 3 : 1 : near && near(p[2]) && near(p[3]) ? 1 : ok(p[2]) ? 2 : 4;
    const nearU = c => { if (c < 0) return false; const k = c % S, i = (c - k) / S; return ax[c] > 0 || vol[c] > 0 || vol[(i ? i - 1 : nx - 1) * S + k] > 0; };
    const inX = (ok, near) => { const o = new Uint8Array(this.N); for (let i = 0; i < nx; i++) for (let k = 0; k <= nz; k++) o[i * S + k] = code(ok, [-3, -2, -1, 0, 1, 2].map(d => ((i + d + nx) % nx) * S + k), near); return o; };
    const inZ = (ok, last, near) => { const o = new Uint8Array(this.N); for (let i = 0; i < nx; i++) for (let k = 1; k <= last; k++) o[i * S + k] = code(c => c >= 0 && ok(c), [-3, -2, -1, 0, 1, 2].map(d => k + d < 0 || k + d > last ? -1 : i * S + k + d), near); return o; };
    this.code = { sx: inX(okS), sz: inZ(okS, nz - 1), ux: inX(okU, nearU), uz: inZ(okU, nz - 1, nearU), wx: inX(okW), wz: inZ(okW, nz) };
    { const g = []; for (let i = 0; i < nx; i++) for (let k = nz - 1; k >= 0; k--) { const c = i * S + k; if (!ax[c] && nearU(c)) g.push(c); } this.pockets = Int32Array.from(g); }   // closed sides with air on one side, from the top down
    // slivers: join cells upward until the group holds at least half a cell of air
    const groups = (m, full) => { const g = []; for (let i = 0; i < nx; i++) { let k = 0; while (k <= nz && !m[i * S + k]) k++; let s = 0, n = 0; while (k + n <= nz && m[i * S + k + n] && s < 0.5) { s += m[i * S + k + n] / full(k + n); n++; } if (n > 1) g.push(i * S + k, n); } return Int32Array.from(g); };
    this.gs = groups(M, k => rho[k] * dx * dz); this.gu = groups(Mu, k => rho[k] * dx * dz); this.gw = groups(Mw, k => rf[k] * dx * dz);
    this.cx = this.arr(); this.cz = this.arr(); for (let c = 0; c < this.N; c++) { const k = c % S; if (k < nz) { this.cx[c] = rho[k] * ax[c] * dz / dx; this.cz[c] = rf[k] * az[c] * dx / dz; } }
    this.mg = new Multigrid(nx, S, this.cx, this.cz); this.mass = M.reduce((a, b) => a + b); { const q = this.look(this.Qb, 0); this.rhoGround = (1 - q) / vAt(0); }
  }
  /* Edges: near the sides and the top the air is drawn back to the background, so that waves leave and do not bounce (Klemp & Lilly 1978, J. Atmos. Sci. 35, 78, for the top).
     { side: width in m, top: depth in m, time: seconds at the outer edge }. Numerical, not physics; what it adds or takes is in budget(). */
  makeSponge(s) {
    this.rs = null; if (!s) return; const { nx, nz, S, dx, dz } = this, side = s.side || 0, deep = s.top || 0, rate = 1 / (s.time || 60), up = 1 / (s.topTime || s.time || 60); this.rs = this.arr(); this.ru = this.arr(); this.rw = this.arr();
    const f = (x, z) => { const e = Math.min(x, this.width - x), a = side && e < side ? Math.sin(Math.PI / 2 * (1 - e / side)) ** 2 * rate : 0, y = z - (this.top - deep), b = deep && y > 0 ? Math.sin(Math.PI / 2 * y / deep) ** 2 * up : 0; return Math.max(a, b); };
    for (let i = 0; i < nx; i++) for (let k = 0; k <= nz; k++) { const c = i * S + k, x = i * dx, z = k * dz; this.rs[c] = f(x + dx / 2, z + dz / 2); this.ru[c] = f(x, z + dz / 2); this.rw[c] = f(x + dx / 2, z); }
  }

  start() {
    const { nz, S, N } = this; for (const k of ['u', 'w', 'E', 'Q', 'u0', 'w0', 'E0', 'Q0', 'phi', 'T', 'ql', 'B', 'F', 'G', 'A', 'H', 'du', 'dw', 'dE', 'dQ', 'R']) this[k] = this.arr(); this.fallen = new Float64Array(this.nx); this.pour = new Float64Array(this.nx); if (this.kessler) for (const k of ['R0', 'RX', 'RZ', 'keep']) this[k] = this.arr();
    this.U = new Float64Array(S); for (let k = 0; k < nz; k++) this.U[k] = this.wind((k + 0.5) * this.dz);
    for (let c = 0; c < N; c++) if (this.ax[c]) this.u[c] = this.U[c % S];
    this.time = 0; this.steps = 0; this.led = { work: 0, spongeE: 0, spongeQ: 0, spongeK: 0, rain: 0, rainE: 0 }; this.project(this.u, this.w, 0, 1e-9, 60); this.moist(); this.first = this.totals();
  }
  /* Set the starting air. f(x, z, p, background) returns any of { T, q, u, w } and, with rain on, r (kg/kg of rain; q is then vapor + cloud); background is { T, q, ql }. The pressure stays that of the background. */
  fill(f) {
    const { nx, nz, S, dx, dz, th } = this;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const c = i * S + k; if (!this.vol[c]) continue; const p = this.pc[c], z = this.zc[c], x = (i + 0.5) * dx; th.solve(this.Ec[c] - th.g * z, this.Qc[c], p); const b = { T: th.T, q: this.Qc[c], ql: th.ql }, s = f(x, z, p, b) || {};
      if (s.T !== undefined || s.q !== undefined || s.r) { const T = s.T ?? b.T, q = s.q ?? b.q, r = this.kessler && s.r || 0; this.E[c] = th.h(T, q + r, r + Math.max(0, q - th.qsat(T, p, q + r))) + th.g * z - this.Ec[c]; this.Q[c] = q - this.Qc[c]; this.R[c] = r; }
      const s2 = f(i * dx, (k + 0.5) * dz, p, b) || {}, s3 = f(x, k * dz, p, b) || {}; if (s2.u !== undefined && this.ax[c]) this.u[c] = s2.u; if (s3.w !== undefined && this.az[c]) this.w[c] = s3.w; }
    this.project(this.u, this.w, 0, 1e-9, 60); this.moist(); this.led = { work: 0, spongeE: 0, spongeQ: 0, spongeK: 0, rain: 0, rainE: 0 }; this.first = this.totals(); return this;
  }

  /* Temperature, cloud and buoyancy from energy and water */
  moist(wet) { const { N, vol, E, Q, R, Ec, Qc, pc, zc, a0, T, ql, B, th } = this, g = th.g; for (let c = 0; c < N; c++) if (vol[c] && (!wet || R[c] > 0 || ql[c] > 0)) { th.solve(Ec[c] + E[c] - g * zc[c], Qc[c] + Q[c], pc[c], R[c]); T[c] = th.T; ql[c] = th.ql; B[c] = g * (th.a - a0[c]) / a0[c]; } }

  sweepX(f, flux, code, out, base, K) { const { nx, S, nz } = this, H = this.H;          // out loses what flows out through the left and right sides
    for (let i = 0; i < nx; i++) { const o = i * S, m1 = (i ? i - 1 : nx - 1) * S - o, m2 = ((i + nx - 2) % nx) * S - o, m3 = ((i + nx - 3) % nx) * S - o, p1 = ((i + 1) % nx) * S - o, p2 = ((i + 2) % nx) * S - o;
      for (let c = o, e = o + nz; c < e; c++) { const v = flux[c]; let h = v === 0 ? 0 : code[c] === 5 ? v * (base ? (v > 0 ? weno(f[c + m3], f[c + m2], f[c + m1], f[c], f[c + p1]) : weno(f[c + p2], f[c + p1], f[c], f[c + m1], f[c + m2])) : (v > 0 ? up5(f[c + m3], f[c + m2], f[c + m1], f[c], f[c + p1]) : up5(f[c + p2], f[c + p1], f[c], f[c + m1], f[c + m2]))) : v * side(f, v, code[c], c + m2, c + m1, c, c + p1); if (base) h += v * base[c]; if (K) h -= K[c] * (f[c] - f[c + m1]); H[c] = h; } }
    for (let i = 0; i < nx; i++) { const o = i * S, p1 = ((i + 1) % nx) * S - o; for (let c = o, e = o + nz; c < e; c++) out[c] += H[c] - H[c + p1]; } }
  sweepZ(f, flux, code, out, base, K) { const { nx, S, nz } = this, H = this.H;
    for (let i = 0; i < nx; i++) { const o = i * S; H[o] = 0;
      for (let k = 1; k <= nz; k++) { const c = o + k, v = flux[c]; let h = v === 0 ? 0 : code[c] === 5 ? v * (base ? (v > 0 ? weno(f[c - 3], f[c - 2], f[c - 1], f[c], f[c + 1]) : weno(f[c + 2], f[c + 1], f[c], f[c - 1], f[c - 2])) : (v > 0 ? up5(f[c - 3], f[c - 2], f[c - 1], f[c], f[c + 1]) : up5(f[c + 2], f[c + 1], f[c], f[c - 1], f[c - 2]))) : v * side(f, v, code[c], c - 2, c - 1, c, c + 1); if (base) h += v * base[k]; if (K) h -= K[c] * (f[c] - f[c - 1]); H[c] = h; }
      for (let k = 0; k < nz; k++) out[o + k] += H[o + k] - H[o + k + 1]; } }

  /* How fast everything changes, times mass. Returns the work done by buoyancy, in watts per meter of ridge. */
  rates() {
    const { nx, nz, S, N, dx, dz, u, w, E, Q, F, G, A, rho, rf, ax, az, B, bw, Mw, du, dw, dE, dQ, code, floor, tilt } = this;
    for (let i = 0; i < nx; i++) { const o = i * S; for (let k = 0; k < nz; k++) { F[o + k] = rho[k] * ax[o + k] * dz * u[o + k]; G[o + k] = rf[k] * az[o + k] * dx * w[o + k]; } const f = o + floor[i], e = (i + 1 < nx ? i + 1 : 0) * S + floor[i], a = ax[f] ? u[f] : ax[e] ? u[e] : 0, b = ax[e] ? u[e] : a, v = 0.5 * (a + b) * tilt[i], up = w[f + 1]; w[f] = up > 0 ? clamp(v, 0, up) : clamp(v, up, 0); }   // air at the ground follows the ground, no faster than the air just above it
    for (const c of this.pockets) {                      // air behind a closed side brings along just the wind it came in with; anything else would make energy from nothing
      const k = c % S, i = (c - k) / S, W = (i ? i - 1 : nx - 1) * S + k, X = (i + 1 < nx ? i + 1 : 0) * S + k, l = 0.5 * (F[W] + F[c]), q = 0.5 * (F[c] + F[X]), b = 0.5 * (G[W] + G[c]), t = 0.5 * (G[W + 1] + G[c + 1]); let m = 0, n = 0;
      if (l > 0) { m += l; n += l * u[W]; } if (q < 0) { m -= q; n -= q * u[X]; } if (b > 0 && k) { m += b; n += b * u[c - 1]; } if (t < 0) { m -= t; n -= t * u[c + 1]; } u[c] = m > 0 ? n / m : 0; }
    du.fill(0); dw.fill(0); dE.fill(0); dQ.fill(0); if (this.nu && !this.Ks) this.makeK(); const K = this.nu ? this.Ks : {};
    this.sweepX(E, F, code.sx, dE, this.Ex, K.sx); this.sweepZ(E, G, code.sz, dE, this.Ez, K.sz); this.sweepX(Q, F, code.sx, dQ, this.Qx, K.sx); this.sweepZ(Q, G, code.sz, dQ, this.Qz, K.sz);
    for (let i = 0; i < nx; i++) { const o = i * S, l = (i ? i - 1 : nx - 1) * S; for (let k = 0; k < S; k++) A[o + k] = 0.5 * (F[l + k] + F[o + k]); } this.sweepX(u, A, code.ux, du, null, K.ux);
    for (let i = 0; i < nx; i++) { const o = i * S, l = (i ? i - 1 : nx - 1) * S; for (let k = 0; k < S; k++) A[o + k] = 0.5 * (G[l + k] + G[o + k]); } this.sweepZ(u, A, code.uz, du, null, K.uz);
    for (let c = 0; c < N; c++) A[c] = c % S ? 0.5 * (F[c - 1] + F[c]) : 0; this.sweepX(w, A, code.wx, dw, null, K.wx);
    for (let c = 0; c < N; c++) A[c] = c % S ? 0.5 * (G[c - 1] + G[c]) : 0; this.sweepZ(w, A, code.wz, dw, null, K.wz);
    let work = 0;                                        // exactly what buoyancy gives to the rising or sinking air on each side between two cells is taken from the heat of those two
    for (let c = 0; c < N; c++) if (az[c]) { const m = Mw[c] * w[c], f = bw[c], a = m * (1 - f) * B[c - 1], b = m * f * B[c]; dE[c - 1] -= a; dE[c] -= b; work += a + b; }
    return work;
  }
  makeK() { const { nx, nz, S, N, dx, dz, rho, rf, nu, vol, ax, az } = this, K = this.Ks = { sx: this.arr(), sz: this.arr(), ux: this.arr(), uz: this.arr(), wx: this.arr(), wz: this.arr() }, X = nu * dz / dx, Z = nu * dx / dz;   // friction and mixing, m2/s; the ground is slippery and lets no heat through
    for (let c = 0; c < N; c++) { const k = c % S, l = (c + N - S) % N; if (k === nz) { K.wz[c] = Z * rho[nz - 1]; continue; } K.sx[c] = X * rho[k] * ax[c]; K.sz[c] = Z * rf[k] * az[c]; if (ax[c] && ax[l]) K.ux[c] = X * rho[k] * vol[l]; if (k && ax[c] && ax[c - 1]) K.uz[c] = Z * rf[k]; if (az[c] && az[l]) K.wx[c] = X * rf[k]; if (k && vol[c - 1]) K.wz[c] = Z * rho[k - 1] * vol[c - 1]; } }

  merge(f, g, m) { for (let j = 0; j < g.length; j += 2) { const c = g[j], n = g[j + 1]; let s = 0, t = 0; for (let k = 0; k < n; k++) { s += m[c + k] * f[c + k]; t += m[c + k]; } s /= t; for (let k = 0; k < n; k++) f[c + k] = s; } }

  mergeLine(f) { const { gs: g, M, zc, vol, S } = this;    // the slope comes from the cells just above, unless it would overshoot them; the total stays the same
    for (let j = 0; j < g.length; j += 2) { const c = g[j], n = g[j + 1], d = c + n; let s = 0, t = 0, z = 0; for (let k = c; k < d; k++) { s += M[k] * f[k]; z += M[k] * zc[k]; t += M[k]; } s /= t; z /= t;
      const a = d % S && vol[d] ? (f[d] - s) / (zc[d] - z) : 0, b = (d + 1) % S && vol[d + 1] ? (f[d + 1] - f[d]) / (zc[d + 1] - zc[d]) : 0, m = a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b; for (let k = c; k < d; k++) f[k] = s + m * (zc[k] - z); } }

  /* Take out the part of the wind that would pile air up anywhere; what it takes is the pressure */
  project(u, w, dt, tol, max) {
    const { nx, nz, S, N, dx, dz, cx, cz, phi, vol, ax, az } = this, l = this.mg.levels[0], b = l.b, x = l.x;
    let big = 0; for (let i = 0; i < nx; i++) { const o = i * S, e = (i + 1 < nx ? i + 1 : 0) * S; for (let k = 0; k < nz; k++) { const c = o + k; if (!vol[c]) { b[c] = 0; continue; } b[c] = dx * (cx[e + k] * u[e + k] - cx[c] * u[c]) + dz * (cz[c + 1] * w[c + 1] - cz[c] * w[c]); const f = Math.abs(cx[c] * u[c] * dx) + Math.abs(cz[c] * w[c] * dz); if (f > big) big = f; } }
    x.fill(0); this.left = this.mg.solve(tol * big * Math.sqrt(N), max);
    for (let i = 0; i < nx; i++) { const o = i * S, W = (i ? i - 1 : nx - 1) * S; for (let k = 0; k < nz; k++) { const c = o + k; if (ax[c]) u[c] -= (x[c] - x[W + k]) / dx; if (az[c]) w[c] -= (x[c] - x[c - 1]) / dz; } }
    if (dt) for (let c = 0; c < N; c++) phi[c] += x[c] / dt;
  }

  /* Longest safe step: air crosses at most `cfl` of a cell, and a bobbing parcel is followed */
  safeStep() { const { u, w, N, dx, dz } = this; let m = 1e-9; for (let c = 0; c < N; c++) { const a = Math.abs(u[c]) / dx + Math.abs(w[c]) / dz; if (a > m) m = a; } let d = Math.min(this.cfl / m, this.o.maxStep || 30); if (this.nu) d = Math.min(d, 0.2 / this.nu / (1 / (dx * dx) + 1 / (dz * dz))); return d; }

  /* Wind carries rain along like the rest, with one guard: no cell gives away more rain than it has */
  carryRain(a, b, dt) { const { nx, nz, S, N, M, R, R0, F, G, RX, RZ, keep, code, vol } = this, K = this.nu ? this.Ks : {}, some = R.some(v => v !== 0); if (!some && !R0.some(v => v !== 0)) return;
    const face = (v, q, c, m3, m2, m1, p1, p2) => v === 0 ? 0 : q === 5 ? v * (v > 0 ? weno(R[m3], R[m2], R[m1], R[c], R[p1]) : weno(R[p2], R[p1], R[c], R[m1], R[m2])) : v * side(R, v, q, m2, m1, c, p1);
    for (let i = 0; i < nx; i++) { const at = d => ((i + d + nx) % nx) * S, m1 = at(-1), m2 = at(-2), m3 = at(-3), p1 = at(1), p2 = at(2); for (let k = 0; k < nz; k++) { const c = i * S + k; let h = face(F[c], code.sx[c], c, m3 + k, m2 + k, m1 + k, p1 + k, p2 + k); if (K.sx) h -= K.sx[c] * (R[c] - R[m1 + k]); RX[c] = h; h = k ? face(G[c], code.sz[c], c, c - 3, c - 2, c - 1, c + 1, c + 2) : 0; if (K.sz && k) h -= K.sz[c] * (R[c] - R[c - 1]); RZ[c] = h; } }
    for (let i = 0; i < nx; i++) { const e = (i + 1 < nx ? i + 1 : 0) * S; for (let k = 0; k < nz; k++) { const c = i * S + k; if (!vol[c]) { keep[c] = 0; continue; } const out = dt * (Math.max(0, -RX[c]) + Math.max(0, RX[e + k]) + Math.max(0, -RZ[c]) + Math.max(0, RZ[c + 1])), have = M[c] * R[c]; keep[c] = out > have ? have / out : 1; } }
    for (let i = 0; i < nx; i++) { const l = (i ? i - 1 : nx - 1) * S; for (let k = 0; k < nz; k++) { const c = i * S + k; RX[c] *= keep[RX[c] > 0 ? l + k : c]; if (k) RZ[c] *= keep[RZ[c] > 0 ? c - 1 : c]; } }
    for (let i = 0; i < nx; i++) { const e = (i + 1 < nx ? i + 1 : 0) * S; for (let k = 0; k < nz; k++) { const c = i * S + k; if (vol[c]) R[c] = Math.max(0, a * R0[c] + b * (R[c] + dt / M[c] * (RX[c] - RX[e + k] + RZ[c] - RZ[c + 1]))); } }
  }
  /* What happens to the rain itself in one step: it forms, collects cloud, evaporates and falls. The heat of evaporating needs no line of its own: the energy stays, the water changes form, and solve() finds the colder air. */
  rainStep(dt) {                                         // in short steps of their own: 5 s at most, and no drop falls past more than one cell. With longer ones the rain total depended on the step (test 16)
    let fast = 0; for (let c = 0; c < this.N; c++) if (this.R[c] > 0) { const v = Rain.speed(this.kessler, this.R[c], this.rho[c % this.S], this.rhoGround); if (v > fast) fast = v; }
    const n = Math.max(1, Math.ceil(dt / Math.min(5, this.dz / (fast || 1e-9)) - 1e-9)); this.pour.fill(0); for (let j = 0; j < n; j++) { if (j) this.moist(true); if (!this.rainPart(dt / n)) break; }
    for (let i = 0; i < this.nx; i++) this.pour[i] *= 3600 / dt / this.dx; this.moist(); }
  rainPart(dt) {
    const { nx, nz, S, N, dx, vol, az, zc, M, E, Q, R, Qc, T, ql, pc, rho, th, kessler: K, fallen, pour, ground, rhoGround, led } = this, { g, cl, cpd, T0 } = th; let any = false;
    for (let c = 0; c < N; c++) if (vol[c] && (ql[c] > 0 || R[c] > 0)) { const q = Qc[c] + Q[c], dry = 1 - q - R[c];
      if (ql[c] > 0) { const d = dry * Rain.made(K, ql[c] / dry, R[c] / dry, dt); Q[c] -= d; R[c] += d; }
      else { const p = pc[c], e = th.es(T[c]), qs = th.eps * e / (p - e), qv = q / dry, L = th.L(T[c]); if (qv < qs) { const room = (qs - qv) / (1 + L * L * qs / (cpd * th.Rv * T[c] * T[c])), d = dry * Math.min(dt * Rain.evaporation(K, qv, qs, R[c] / dry, rho[c % S] * dry, p), room); if (d < R[c]) { Q[c] += d; R[c] -= d; } else { Q[c] += R[c]; R[c] = 0; } } }
      if (R[c] > 0) any = true; }
    if (any) for (let i = 0; i < nx; i++) { let come = 0, heat = 0; const o = i * S, floor = 0.5 * (ground[i] + ground[i + 1]);   // from the top down; what falls out is reckoned from the rain at the end of the step, so any step is safe
        for (let k = nz - 1; k >= 0; k--) { const c = o + k; if (!vol[c]) continue; const m = M[c]; if (!(R[c] > 0 || come > 0)) continue;
          const dry = 1 - Qc[c] - Q[c] - R[c], open = k + 1 < nz ? Math.max(az[c + 1], az[c]) : 1, v = Rain.speed(K, R[c] / dry, rho[k] * dry, rhoGround), A = dt * v * rho[k] * dx * open; R[c] = (m * R[c] + come) / (m + A); E[c] += heat / m;
          const out = A * R[c], on = open > 0 ? out * Math.min(1, az[c] / open) : 0, hit = out - on, t = T[c] - T0; come = on; heat = 0;   // on: into the cell below. hit: onto the ground
          if (on > 0) { heat = on * (cl * t + g * zc[c] - cpd * (T[c - 1] - T0) - g * zc[c - 1]); E[c] -= heat / m; }   // rain brings its heat and height along; as much dry air comes up in its place, for the engine keeps the air's density fixed
          if (hit > 0) { const h = hit * (cl * t + g * Math.min(floor, zc[c]) - cpd * t - g * zc[c]); E[c] -= h / m; led.rainE += h; led.rain += hit; fallen[i] += hit; pour[i] += hit; } } }
    return any || ql.some(v => v > 0);
  }
  /* Rain on the ground since the start, for each column: mm, the same as kg/m2. rainRate: mm per hour in the last step */
  rainfall() { return this.fallen.map(v => v / this.dx); }
  rainRate() { return this.pour.slice(); }

  step(dt) {
    const { N, nx, nz, S, dx, dz, u, w, E, Q, R, R0, kessler, u0, w0, E0, Q0, M, Mu, Mw, du, dw, dE, dQ, B, bw, phi, vol, ax, az, rs, ru, rw, U, led } = this; dt = dt || this.safeStep();
    u0.set(u); w0.set(w); E0.set(E); Q0.set(Q); if (kessler) R0.set(R);
    for (let s = 0; s < 3; s++) {
      const a = [0, 0.75, 1 / 3][s], b = 1 - a, bd = b * dt; led.work += dt * [1 / 6, 1 / 6, 2 / 3][s] * this.rates(); if (kessler) this.carryRain(a, b, dt);
      for (let i = 0; i < nx; i++) { const o = i * S, W = (i ? i - 1 : nx - 1) * S; for (let k = 0; k < nz; k++) { const c = o + k;
        if (vol[c]) { const m = bd / M[c]; E[c] = a * E0[c] + b * E[c] + m * dE[c]; Q[c] = a * Q0[c] + b * Q[c] + m * dQ[c]; }
        if (ax[c]) u[c] = a * u0[c] + b * u[c] + bd * (du[c] / Mu[c] - (phi[c] - phi[W + k]) / dx);
        if (az[c]) w[c] = a * w0[c] + b * w[c] + bd * (dw[c] / Mw[c] + B[c - 1] + bw[c] * (B[c] - B[c - 1]) - (phi[c] - phi[c - 1]) / dz); else w[c] = 0; } }
      this.mergeLine(E); this.mergeLine(Q); if (kessler) this.merge(R, this.gs, M); this.merge(u, this.gu, Mu); this.merge(w, this.gw, Mw);
      if (s === 2 && rs) { let e = 0, q = 0, K = 0; for (let c = 0; c < N; c++) { if (vol[c] && rs[c]) { const f = 1 / (1 + dt * rs[c]) - 1; e += M[c] * E[c] * f; q += M[c] * (Q[c] + R[c]) * f; E[c] *= 1 + f; Q[c] *= 1 + f; R[c] *= 1 + f; }
          if (ax[c] && ru[c]) { const r = dt * ru[c], v = (u[c] + r * U[c % S]) / (1 + r); K += 0.5 * Mu[c] * (v * v - u[c] * u[c]); u[c] = v; } if (az[c] && rw[c]) { const v = w[c] / (1 + dt * rw[c]); K += 0.5 * Mw[c] * (v * v - w[c] * w[c]); w[c] = v; } } led.spongeE += e; led.spongeQ += q; led.spongeK += K; }
      this.project(u, w, bd, this.o.tol || 1e-6, this.o.rounds || 12); this.moist();
    }
    if (kessler) this.rainStep(dt);
    this.time += dt; this.steps++; return dt;
  }
  run(seconds, limit = Infinity) { const end = this.time + seconds; let n = 0; while (end - this.time > 1e-6 && n++ < limit) { const d = this.safeStep(), left = end - this.time; this.step(left < d ? left : left < 2 * d ? left / 2 : d); if (!isFinite(this.u[this.N - 3])) throw new Error('The air blew up: the numbers are no longer finite'); } return this; }

  /* ---------- reading it ---------- */
  fields() { const { N, S, nx, nz, u, w, ax, az } = this, o = { T: this.T, ql: this.ql, B: this.B, p: this.pc, qr: this.R, qv: this.arr(), u: this.arr(), w: this.arr() };
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const c = i * S + k, e = ((i + 1) % nx) * S + k; if (!this.vol[c]) continue; o.qv[c] = this.Qc[c] + this.Q[c] - this.ql[c]; const n = (ax[c] > 0) + (ax[e] > 0), m = (az[c] > 0 || k === 0 && this.vol[c] > 0.999) + 1; o.u[c] = n ? ((ax[c] ? u[c] : 0) + (ax[e] ? u[e] : 0)) / n : 0; o.w[c] = az[c] || !k ? ((az[c] ? w[c] : 0) + w[c + 1]) / m : w[c + 1]; } return o; }
  at(x, z) { const i = clamp(Math.floor(x / this.dx), 0, this.nx - 1), k = clamp(Math.floor(z / this.dz), 0, this.nz - 1), c = i * this.S + k; if (!this.vol[c]) return null; const f = this.fields(), q = this.Qc[c] + this.Q[c]; return { T: f.T[c], p: f.p[c], qv: f.qv[c], ql: f.ql[c], qr: this.R[c], u: f.u[c], w: f.w[c], RH: f.qv[c] / this.th.qsat(f.T[c], f.p[c], q + this.R[c]), rainfall: this.fallen[i] / this.dx, ground: this.groundAt(x) }; }
  groundAt(x) { const s = clamp(x / this.dx, 0, this.nx - 1e-9), i = s | 0; return this.ground[i] + (s - i) * (this.ground[i + 1] - this.ground[i]); }
  /* Pressure difference from the background, Pa */
  pressure() { const o = this.arr(); let s = 0, m = 0; for (let c = 0; c < this.N; c++) if (this.vol[c]) { s += this.M[c] * this.phi[c]; m += this.M[c]; } for (let c = 0; c < this.N; c++) if (this.vol[c]) o[c] = (this.phi[c] - s / m) / this.a0[c]; return o; }
  totals() { const t = { water: 0, cloud: 0, rain: 0, energy: 0, wind: 0 }; for (let c = 0; c < this.N; c++) { if (this.vol[c]) { t.water += this.M[c] * (this.Qc[c] + this.Q[c] + this.R[c]); t.rain += this.M[c] * this.R[c]; t.cloud += this.M[c] * this.ql[c]; t.energy += this.M[c] * (this.Ec[c] + this.E[c]); } if (this.ax[c]) t.wind += 0.5 * this.Mu[c] * this.u[c] ** 2; if (this.az[c]) t.wind += 0.5 * this.Mw[c] * this.w[c] ** 2; } return t; }
  /* Where every kilogram and joule went since the start, per meter of ridge. waterError and energyError should be rounding. lostWind: motion smoothed away by the grid (it does not come back as heat). */
  budget() { const t = this.totals(), f = this.first, l = this.led; return { ...t, waterIn: l.spongeQ, energyIn: l.spongeE, rainOut: l.rain, rainEnergyOut: l.rainE, work: l.work, waterError: t.water - f.water - l.spongeQ + l.rain, energyError: t.energy - f.energy - l.spongeE + l.work + l.rainE, lostWind: f.wind + l.work + l.spongeK - t.wind }; }
  /* Lowest cloud, m above z = 0, over the columns from x0 to x1. min: kg/kg that counts as cloud */
  cloudBase(min = 1e-5, x0 = 0, x1 = this.width) { let z = Infinity; for (let i = Math.floor(x0 / this.dx); i < x1 / this.dx; i++) for (let k = 0; k < this.nz; k++) { const c = i * this.S + k; if (this.vol[c] && this.ql[c] > min) { z = Math.min(z, this.zc[c]); break; } } return z; }

  save() { const f = a => Array.from(a, v => +v.toPrecision(9)); return { format: 'moist-air', version: 1, nx: this.nx, nz: this.nz, dx: this.dx, dz: this.dz, time: this.time, ground: Array.from(this.ground), fine: { P: f(this.P), E: f(this.Eb), Q: f(this.Qb) }, U: f(this.U), nu: this.nu, sponge: this.o.sponge || null, water: this.o.water || null, u: f(this.u), w: f(this.w), E: f(this.E), Q: f(this.Q), phi: f(this.phi), ...(this.kessler ? { rain: this.kessler, R: f(this.R), fallen: f(this.fallen) } : {}) }; }
}
MoistAir.load = function (s) { if (!s || s.format !== 'moist-air' || s.version !== 1) throw new Error('Not saved moist air of version 1');
  const a = Object.create(MoistAir.prototype), o = { nx: s.nx, nz: s.nz, dx: s.dx, dz: s.dz, nu: s.nu, sponge: s.sponge, water: s.water || undefined, rain: s.rain }; Object.assign(a, { o, nx: s.nx, nz: s.nz, dx: s.dx, dz: s.dz, S: s.nz + 1, N: s.nx * (s.nz + 1), top: s.nz * s.dz, width: s.nx * s.dx, nu: s.nu, cfl: 0.8, kessler: s.rain ? { ...KESSLER, ...s.rain } : null, th: new Thermo(o.water), wind: z => s.U[clamp(Math.floor(z / s.dz), 0, s.nz - 1)] });
  a.makeGround(s.ground); a.fine = s.fine.P.length - 1; a.fd = a.top / a.fine; a.P = Float64Array.from(s.fine.P); a.Eb = Float64Array.from(s.fine.E); a.Qb = Float64Array.from(s.fine.Q); a.makeMesh(); a.makeSponge(s.sponge); a.start(); for (const k of ['u', 'w', 'E', 'Q', 'phi']) a[k].set(s[k]); if (s.rain) { a.R.set(s.R); a.fallen.set(s.fallen); } a.time = s.time; a.moist(); a.first = a.totals(); return a; };

/* A slice through a range made in the mountain simulator (its "mountain-terrain" file, or what Mountain.terrain gives back).
   from, to: [east, south] in meters from the north-west corner. flat: meters of level ground added on both sides, blended in. Gives { ground(x), width }. */
function slice(t, o = {}) {
  let at; if (t.heightAt) at = (x, y) => t.heightAt(x, y); else { if (t.format !== 'mountain-terrain') throw new Error('Not a saved mountain terrain'); const b = atob(t.z), n = t.n, z = new Float32Array(n * n); for (let i = 0; i < z.length; i++) z[i] = (b.charCodeAt(2 * i) | b.charCodeAt(2 * i + 1) << 8) * t.scale.z - 1000;
    at = (x, y) => { const u = clamp(x / t.cell, 0, n - 1.001), v = clamp(y / t.cell, 0, n - 1.001), i = u | 0, j = v | 0, s = u - i, r = v - j, p = j * n + i; return (z[p] * (1 - s) + z[p + 1] * s) * (1 - r) + (z[p + n] * (1 - s) + z[p + n + 1] * s) * r; }; }
  const side = (t.n - 1) * t.cell, a = o.from || [0, side / 2], b = o.to || [side, side / 2], len = Math.hypot(b[0] - a[0], b[1] - a[1]), flat = o.flat ?? 40000, h = d => at(a[0] + (b[0] - a[0]) * d / len, a[1] + (b[1] - a[1]) * d / len); let low = Infinity; for (let d = 0; d <= len; d += len / 500) low = Math.min(low, h(d));
  const blend = Math.min(flat, 10000), ease = s => s * s * (3 - 2 * s);
  return { width: len + 2 * flat, low, ground: x => { const d = x - flat, over = Math.max(-d, d - len, 0); return over >= blend ? 0 : Math.max(0, h(clamp(d, 0, len)) - low) * (1 - ease(blend ? over / blend : 0)); } };
}

Object.assign(MoistAir, { Thermo, Multigrid, WATER, KESSLER, Rain, standardAir, steadyN, evenT, slice });
if (typeof module !== 'undefined' && module.exports) module.exports = MoistAir; else root.MoistAir = MoistAir;
})(typeof self !== 'undefined' ? self : this);
