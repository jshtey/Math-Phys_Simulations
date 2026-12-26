/* fuel.js: wood that heats, dries, turns to gas and char and glows; pools of liquid that heat and evaporate. Global FireFuel; Node: require.
   No page code. In a page load reaction.js and materials.js first. SI units.

   WOOD: one Wood object is a stretch of n equal round pieces. Each is cut into rings, thin at the surface.
     Heat flows between rings (Fourier), solved implicitly so any step is stable.
     Water boils off at 100 C and takes its heat of evaporation. Dry wood breaks down at the rate A exp(-E / R T) into gas and char and takes heat for it.
     Char conducts less, so it shields the wood below. The charred share of the outer ring burns with the O2 that reaches it:
     the slower of getting there (heat and mass transfer alike) and reacting. Gas streaming out pushes air and heat away (Stefan flow, B / (e^B - 1)).
     Heat arrives from hot gas (Churchill & Bernstein's fit for a cylinder in a stream), from flames and from other glowing pieces; it leaves as thermal radiation.
     So thin twigs catch before logs because of heat flow. There is no rule for it.
   LEFT OUT: heat along the piece, heating from one side only, cracks, ash as a layer, CO. Moisture below 100 C stays put.

   LIQUID: layers from the surface down. Vapor leaves as fast as the vapor pressure at the surface (Clausius-Clapeyron) and the air above let it, and takes its heat of vaporization. */
(function (root) {
'use strict';
const need = (n, f) => typeof require === 'function' ? require(f) : root[n];
const Rx = need('FireReaction', './reaction.js'), M = need('FireMaterials', './materials.js');
const SB = 5.670374e-8, R = 8.314462, LV = 2.257e6, CW = 4186, T100 = 373.15, OC = 44.01 / 12.011 - 1, CC = 44.01 / 12.011, G = 9.81;
const gasK = T => 0.0262 * Math.pow(T / 300, 0.8), gasNu = T => 1.58e-5 * Math.pow(T / 300, 1.7), CPG = 1100, PR = 0.7;
const cylinder = (d, u, T) => { const Re = Math.max(u, 0.05) * d / gasNu(T); return gasK(T) / d * (0.3 + 0.62 * Math.sqrt(Re) * Math.cbrt(PR) / Math.pow(1 + Math.pow(0.4 / PR, 2 / 3), 0.25) * Math.pow(1 + Math.pow(Re / 282000, 0.625), 0.8)); };
const blown = B => B > 1e-6 ? B / Math.expm1(Math.min(B, 50)) : 1;
const share = (l, T) => { const x = M.vapor(l, T); return x * l.M / (x * l.M + (1 - x) * 28.97); };      // mass share of vapor at the surface

class Wood {
  /* kind: a key of materials.solids; r, L, n: radius, length and number of pieces; moisture: kg water per kg dry; size: radius of the bundle that holds them */
  constructor(o) {
    const m = this.m = M.solid(o.kind); Object.assign(this, { n: 1, moisture: 0.1, T0: 293.15, size: o.r }, o);
    const w = []; let left = this.r; if (this.r < 1.2e-3) w.push(left); else { let d = this.r < 0.006 ? this.r / 4 : 0.0012; while (left > 1.6 * d && w.length < 9) { w.push(d); left -= d; if (this.r >= 0.006) d *= 1.45; } w.push(left); }
    w.reverse(); let a = 0; this.ri = [0]; for (const x of w) this.ri.push(a += x); const k = this.k = w.length; this.ri[k] = this.r;
    for (const f of ['T', 'dry', 'wet', 'char', 'full']) this[f] = new Float64Array(k);
    for (let i = 0; i < k; i++) { this.full[i] = this.dry[i] = m.rho * Math.PI * (this.ri[i + 1] ** 2 - this.ri[i] ** 2) * this.L * this.n; this.wet[i] = this.dry[i] * this.moisture; this.T[i] = this.T0; }
    this.top = k - 1; this.Ts = this.T0; this.film = 0; this.oil = 0; this.oilKind = null; this.cover = 0; this.foam = 0; this.start = this.mass(); this.madeHeat = 0; this.out = {}; this.shape();
  }
  mass() { let s = 0; for (let i = 0; i <= this.top; i++) s += this.dry[i] + this.wet[i] + this.char[i]; return s; }
  sum(f) { let s = 0; for (let i = 0; i <= this.top; i++) s += this[f][i]; return s; }
  shape() {              // surface, and how much of a bundle's surface sees out: (1 - e^-t) / t with t = twig surface over envelope surface (Beer's law through the bundle)
    const f = this.top + 1, i = this.top; const lost = i >= 0 && this.full[i] ? Math.min(1, (this.dry[i] + this.char[i] / this.m.char) / this.full[i]) : 1;
    this.rad = i < 0 ? 1e-4 : Math.sqrt(this.ri[i] ** 2 + (this.ri[f] ** 2 - this.ri[i] ** 2) * (this.dry[i] > 0.05 * this.full[i] ? 1 : Math.max(lost, 0.1)));
    this.area = 2 * Math.PI * this.rad * this.L * this.n; const env = this.bit ? 4 * Math.PI * this.size ** 2 : 2 * Math.PI * Math.max(this.size, this.rad) * (this.L + this.size), t = this.n > 1 ? this.area / env : 0; this.sees = t > 0.01 ? (1 - Math.exp(-t)) / t : 1; }
  /* env: Tg gas temperature, O2 mass share, speed, rad: W/m2 falling on the average m2 of open surface, limit: most W this piece may draw from or give to its gas (W/K). Returns rates in kg/s and W. */
  step(dt, env) {
    const o = this.out; o.gas = o.steam = o.O2 = o.CO2 = o.conv = o.touch = o.touchT = o.oil = o.char = 0; o.oilT = 0; if (this.top < 0) return o;
    const { T, dry, wet, char, full, ri } = this, W = M.wood, A = this.area, open = 1 - this.cover, K = this.top, len = 2 * Math.PI * this.L * this.n, Ta = this.T0;
    const Tf = Math.min(2000, 0.5 * (env.Tg + this.Ts)); const lump = this.bit && this.n > 1, Ac = lump ? Math.min(A, 4 * Math.PI * this.size ** 2) : A; let h = cylinder(lump ? 2 * this.size : 2 * this.rad, env.speed, Tf); h = Math.max(h, env.hot || 0);
    /* a tuft split off by a small flame burns as one (group combustion). Heat and O2 reach it through its outside, and with the gas that flows through it: that gas gives up its excess over the straws as in any heat exchanger, 1 - exp(-NTU) */
    if (lump) { const flow = 353 / Tf * env.speed * Math.PI * this.size ** 2 * CPG; h += flow * -Math.expm1(-cylinder(2 * this.rad, env.speed, Tf) * A / flow) / Ac; }
    const B = (this.lastOut || 0) / Ac * CPG / h, blow = blown(B); let hc = Math.min(h * blow * Ac * open, env.limit);
    /* A flame film: gas leaving a straw or twig meets O2 a few millimeters away, far below the size of a cell, and burns there (Spalding's film theory, the same as over a liquid). near: the share of the arriving O2 that the gas can use up.
       The film is hotter than the gas around by near x (1 - radiated) x heat per kg of O2 x O2 share / cp. It starts where the gas is hot enough to light, and lives while it stays above the critical flame temperature. That heat is taken from the cell, where the same gas burns. */
    const ga = this.m.gas, nO = OC * ga[0] + (18.015 / 2.016 - 1) * ga[1] - ga[2], near = Math.min(1, (this.lastGas || 0) * nO / Math.max(h * blow / CPG * Ac * open * env.O2, 1e-12)); let film = near * (1 - W.rad) * this.m.gasHeat / nO * env.O2 / CPG;
    this.flame = (this.flame || env.Tg > W.Tign || env.touched) && env.Tg + film > W.Tcrit; if (!this.flame) film = 0; const Tw = env.Tg + film, taken = film ? near : 0;
    // conductivity and heat capacity of each ring
    const kk = this.kk ||= new Float64Array(this.k), C = this.C ||= new Float64Array(this.k), g = this.g ||= new Float64Array(this.k + 1), a = this.a ||= new Float64Array(this.k), b = this.b ||= new Float64Array(this.k);
    for (let i = 0; i <= K; i++) { const x = dry[i] / full[i], t = T[i], kw = this.m.G * (W.kB + W.kC * 100 * Math.min(0.3, wet[i] / Math.max(dry[i], 1e-12))) + W.kA, kc = W.charK * Math.pow(t / 295.65, 0.435) + 3.3e-3 * SB * t ** 3; kk[i] = x * kw + (1 - x) * kc;
      C[i] = dry[i] * (W.cpA + W.cpB * Math.min(t, 700)) + char[i] * W.charCp * Math.pow(t / 295.65, 0.283) + wet[i] * CW + (i === K ? this.film * CW : 0) + 1e-9 * full[i] * 1000 + 0.01 * full[i] * 1000; }
    const mid = i => i ? 0.5 * (ri[i] + ri[i + 1]) : 0.6 * ri[1];
    for (let i = 0; i < K; i++) { const rf = ri[i + 1]; g[i] = len / (Math.log(rf / mid(i)) / kk[i] + Math.log(mid(i + 1) / rf) / kk[i + 1]); }
    // the surface: what arrives equals what is conducted in
    const gs = Math.min(1e6, len * kk[K] / Math.max(Math.log(Math.max(this.rad, 1.001 * mid(K)) / mid(K)), 1e-4)), es = W.eps * SB * A * this.sees * open, qr = W.eps * env.rad * A * this.sees * open;
    // glowing: the charred share of the outer ring burns with the O2 that reaches it
    let burn = 0; if (char[K] > 0) { const hm = h * blow / CPG * Ac * open * env.O2 * (1 - taken) * (1 - dry[K] / full[K]), t = this.Ts, kin = char[K] * W.oxA * Math.exp(-W.oxE / (R * Math.max(t, 300))) * env.O2 * OC; if (kin > 1e-15) burn = Math.min(1 / (1 / hm + 1 / kin) / OC, char[K] / dt, (env.O2max ?? 1e9) / OC); if (!(burn > 0)) burn = 0; }
    const qb = burn * W.charHeat; let ts = this.Ts; for (let n = 0; n < 6; n++) { const f = qr + qb + hc * (Tw - ts) - es * (ts ** 4 - Ta ** 4) - gs * (ts - T[K]), d = hc + 4 * es * ts ** 3 + gs; ts += f / d; if (ts < 200) ts = 200; }
    const slope = hc + 4 * es * ts ** 3, lin = gs * slope / (gs + slope), qs = gs * (ts - T[K]);
    // implicit heat flow (Thomas)
    for (let i = 0; i <= K; i++) { const c = C[i] / dt, lo = i ? g[i - 1] : 0, hi = i < K ? g[i] : 0; let d = c + lo + hi, f = c * T[i]; if (i === K) { d += lin; f += qs + lin * T[K]; } if (i) { d -= lo * a[i - 1]; f += lo * b[i - 1]; } a[i] = hi / d; b[i] = f / d; }
    const old = T[K]; T[K] = b[K]; for (let i = K - 1; i >= 0; i--) T[i] = b[i] + a[i] * T[i + 1]; const dTs = lin / slope * 0 + (T[K] - old) * gs / (gs + slope); this.Ts = Math.min(3000, ts + dTs); o.conv = hc * (Tw - this.Ts); o.touch = hc; o.touchT = this.Ts - film; o.inFilm = film ? near * h * blow / CPG * Ac * open * env.O2 / nO : 0; o.nO = nO;      // inFilm: kg/s of its own gas that the O2 arriving at this flame can burn
   
    // water, fuel gas, char
    let gas = 0, steam = 0; for (let i = 0; i <= K; i++) {
      if (i === K && this.film > 0 && T[i] > T100) { const e = Math.min(this.film, (T[i] - T100) * C[i] / LV); this.film -= e; T[i] -= e * LV / C[i]; steam += e; if (this.film < 1e-9) this.film = 0; }
      if (wet[i] > 0 && T[i] > T100) { const e = Math.min(wet[i], (T[i] - T100) * C[i] / LV); wet[i] -= e; T[i] -= e * LV / C[i]; steam += e; if (wet[i] < 1e-7 * full[i]) wet[i] = 0; }
      if (dry[i] > 0 && T[i] > 420) { let d = dry[i] * -Math.expm1(-W.A * Math.exp(-W.E / (R * T[i])) * dt); d = Math.min(d, C[i] * 40 / W.heat); if (dry[i] - d < 1e-5 * full[i]) d = dry[i]; dry[i] -= d; char[i] += d * this.m.char; T[i] -= d * W.heat / C[i]; gas += d * (1 - this.m.char); } }
    if (burn) { const c = Math.min(char[K], burn * dt); char[K] -= c; o.char = c / dt; o.O2 = o.char * OC; o.CO2 = o.char * CC; if (dry[K] < 1e-3 * full[K] && char[K] < 0.02 * this.m.char * full[K]) { this.lost = (this.lost || 0) + dry[K]; dry[K] = 0; this.lost = (this.lost || 0) + char[K]; char[K] = 0; this.film = this.film; this.top--; if (this.top >= 0) this.Ts = Math.max(this.T[this.top], Math.min(this.Ts, this.T[this.top] + 200)); } }
    if (this.oil > 0) { const l = this.oilKind, Y = share(l, Math.min(this.Ts, l.Tb - 0.05)); let e = h * blow / CPG * A * open * this.sees * Math.log(1 / Math.max(1 - Y, 1e-3)) * dt, C1 = C[Math.max(0, this.top)] + this.oil * l.cp, most = Math.max(0, T[Math.max(0, this.top)] - 250) * C1 / l.L * 0.3; e = Math.min(e, this.oil, most); this.oil -= e; if (this.top >= 0) T[this.top] -= e * l.L / C1; o.oil = e / dt; o.oilT = Math.min(this.Ts, l.Tb); if (this.oil < 1e-8) this.oil = 0; }
    if (this.foam > 0) { this.foam = Math.max(0, this.foam - steam); if (this.foam <= 0) this.cover = this.sand || 0; }
    o.gas = gas / dt; o.steam = steam / dt; this.lastGas = o.gas; this.lastOut = o.gas + o.steam + o.oil; this.shape(); return o; }
}

class Pool {             // liquid in a round pan or a puddle
  constructor(o) { Object.assign(this, { x: 0, y: 0, z: 0, R: 0.15, mass: 1, T: 293.15, heater: 0, pan: true }, o); this.l = M.liquid(o.kind); const k = this.k = 8; this.Tl = new Float64Array(k).fill(this.T); this.Ts = this.T; this.sand = 0; this.foam = 0; this.water = 0; this.start = this.mass; this.out = {}; }
  get area() { return Math.PI * this.R ** 2; } get cover() { return Math.min(1, this.sand + (1 - Math.exp(-this.foam / this.area / 0.5))); }
  heat(T) { return this.mass * this.l.cp * T; }
  mean() { let s = 0; for (const t of this.Tl) s += t; return s / this.k; }
  /* env.Tg, env.speed, env.Yv: vapor already in the gas, env.rad: W/m2 on the surface */
  step(dt, env) {
    const o = this.out, { l, k, Tl } = this, A = this.area; o.gas = o.steam = o.conv = o.touch = 0; o.touchT = 0; o.boil = 0; const open = 1 - this.cover, layer = this.mass / k, C = Math.max(layer * l.cp, 1e-3);
    if (this.mass > 1e-6) {
      const th = this.mass / l.rho / A, gc = l.k * A / (th / k), gs = Math.max(2 * gc, this.Ts < Tl[k - 1] ? 0.14 * l.k * A * Math.cbrt(G * 7e-4 * (Tl[k - 1] - this.Ts) / (1e-6 * 1e-7)) : 0), dT = Math.abs(env.Tg - this.Ts) + 1, Tf = 0.5 * (env.Tg + this.Ts); // under a cooler surface the liquid itself turns over: the same law with expansion 7e-4 1/K, viscosity 1e-6 and heat spread 1e-7 m2/s (chosen, typical of hot thin liquids)
      // natural convection over a flat plate, Nu = 0.14 Ra^(1/3); or a stream along it, Nu = 0.037 Re^0.8 Pr^(1/3)
      const nu = gasNu(Tf), h = Math.max(0.14 * gasK(Tf) * Math.cbrt(G * dT / Tf * PR / nu ** 2), 0.037 * gasK(Tf) / (2 * this.R) * Math.pow(env.speed * 2 * this.R / nu, 0.8) * Math.cbrt(PR));
      // the flame film over the liquid, as for wood above. Vapor is plentiful, so all the O2 that arrives is used
      let film = (1 - l.rad) * l.heat / (OC * l.atoms[0] + (18.015 / 2.016 - 1) * l.atoms[1] - l.atoms[2]) * env.O2 / CPG; if (!env.lit || env.Tg + film < M.Tcrit) film = 0; const Tw = env.Tg + film;
      const flux = T => { const Y = Math.min(0.9999, share(l, T)), Yv = Math.min(env.Yv || 0, 0.95), m = Y > Yv ? h / CPG * Math.log((1 - Yv) / (1 - Y)) : 0, b = blown(m * CPG / h); return [m, h * b]; };
      let lo = 200, hi = l.Tb - 1e-3, m = 0, hc = 0; for (let n = 0; n < 40; n++) { const T = 0.5 * (lo + hi); [m, hc] = flux(T); const q = (0.95 * env.rad + hc * (Tw - T) - 0.95 * SB * (T ** 4 - 293 ** 4) - m * l.L) * A * open - gs * (T - Tl[k - 1]); if (q > 0) lo = T; else hi = T; }
      this.Ts = lo; hc = Math.min(hc * A * open, env.limit * env.Tg / Tw); let gas = Math.min(m * A * open * dt, this.mass);
      const a = this.a ||= new Float64Array(k), b = this.b ||= new Float64Array(k), c = C / dt;
      for (let i = 0; i < k; i++) { const lw = i ? gc : 0, up = i < k - 1 ? gc : 0; let d = c + lw + up, f = c * Tl[i] + (i ? 0 : this.heater); if (i === k - 1) { d += gs; f += gs * this.Ts; } if (i) { d -= lw * a[i - 1]; f += lw * b[i - 1]; } a[i] = up / d; b[i] = f / d; }
      Tl[k - 1] = b[k - 1]; for (let i = k - 2; i >= 0; i--) Tl[i] = b[i] + a[i] * Tl[i + 1];
      for (let i = 1; i < k; i++) if (Tl[i] < Tl[i - 1]) { const t = 0.5 * (Tl[i] + Tl[i - 1]); Tl[i] = Tl[i - 1] = t; }             // warmer liquid below turns over
      for (let i = 0; i < k; i++) if (Tl[i] > l.Tb) { const e = Math.min((Tl[i] - l.Tb) * C / l.L, layer); Tl[i] = l.Tb; gas += e; }  // boiling inside
      gas = Math.min(gas, this.mass); this.mass -= gas; o.gas = gas / dt; o.conv = hc * (Tw - this.Ts); o.touch = hc; o.touchT = this.Ts - film; o.h = h;
    }
    if (this.water > 0) { const Tm = this.mean(), hot = Math.max(0, Tm - T100) * this.mass * l.cp, e = Math.min(this.water * (hot > 0 ? -Math.expm1(-dt / Pool.sink) : 0), hot / LV); if (e > 0) { this.water -= e; const d = e * LV / Math.max(this.mass * l.cp, 1e-6); for (let i = 0; i < k; i++) Tl[i] -= d; o.boil = e / dt; } if (this.water < 1e-7) this.water = 0; }
    return o; }
}
Pool.sink = 0.3;          // seconds for sunk water to flash to steam in hot oil. Chosen, not measured.
/* a piece held in a steady flame (chosen: gas at 1100 K moving 2 m/s with 5% O2 by mass, and 30 kW/m2 of radiation). Returns [seconds until it gives off 2.5 g of gas per m2 and s, seconds until 90% of the dry mass is gone]; null if that never comes */
function hold(kind, r, moisture) { const w = new Wood({ kind, r, L: 0.1, moisture }), dry = w.sum('dry'), end = r > 0.03 ? 40000 : 6000; let t = 0, lit = null; while (t < end) { const dt = t < 5 ? 0.02 : t < 300 ? 0.1 : 0.5, o = w.step(dt, { Tg: 1100, O2: 0.05, speed: 2, rad: 30e3, limit: 1e9 }); t += dt; if (lit === null && o.gas / w.area > 0.0025) lit = t; if (w.top < 0 || w.sum('dry') + w.sum('char') < 0.1 * dry) return [lit, t]; } return [lit, null]; }
const api = { hold, Wood, Pool, SB, LV, CW, cylinder, gasK, gasNu, blown, share, CPG };
if (typeof module === 'object' && module.exports) module.exports = api; else root.FireFuel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
