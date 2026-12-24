'use strict';
/* The cloud engine: joins the gas solver (gas.wasm), the stars and what they do to each other. Runs in a worker, or in Node for the tests.
   Units: parsec, Suns, km/s; one time unit = 0.9778 million years (MYR). */
const G = 0.0043009, NHY = 28.89, MYR = 0.97779, GAM = 5 / 3, KT = 121.14, PI = Math.PI;
const ESN = 5.03e7;                                     // 1e51 erg in Suns (km/s)^2
const JET = { part: 0.3, speed: 0.3, cone: PI / 6, core: 0.01, cells: 8 };   // see jet() below
const LC = 0.01981;                                     // momentum rate of one Sun's light, L/c
function randoms(seed) { let a = seed >>> 0; const u = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; u.n = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * PI * u()); return u; }

/* Cooling rate per pair of nuclei, erg cm3/s. Below 15,850 K: Koyama & Inutsuka (2002), as corrected in Vazquez-Semadeni et al. (2007).
   Above: Schure et al. (2009), solar mix. Both as used in the AthenaK code. */
const SCH = [-22.5977, -21.9689, -21.5972, -21.4615, -21.4789, -21.5497, -21.6211, -21.6595, -21.6426, -21.5688, -21.4771, -21.3755, -21.2693, -21.1644, -21.0658, -20.9778, -20.8986, -20.8281, -20.7700, -20.7223, -20.6888, -20.6739, -20.6815, -20.7051, -20.7229, -20.7208, -20.7058, -20.6896, -20.6797, -20.6749, -20.6709, -20.6748, -20.7089, -20.8031, -20.9647, -21.1482, -21.2932, -21.3767, -21.4129, -21.4291, -21.4538, -21.5055, -21.5740, -21.6300, -21.6615, -21.6766, -21.6886, -21.7073, -21.7304, -21.7491, -21.7607, -21.7701, -21.7877, -21.8243, -21.8875, -21.9738, -22.0671, -22.1537, -22.2265, -22.2821, -22.3213, -22.3462, -22.3587, -22.3622, -22.3590, -22.3512, -22.3420, -22.3342, -22.3312, -22.3346, -22.3445, -22.3595, -22.3780, -22.4007, -22.4289, -22.4625, -22.4995, -22.5353, -22.5659, -22.5895, -22.6059, -22.6161, -22.6208, -22.6213, -22.6184, -22.6126, -22.6045, -22.5945, -22.5831, -22.5707, -22.5573, -22.5434, -22.5287, -22.5140, -22.4992, -22.4844, -22.4695, -22.4543, -22.4392, -22.4237, -22.4087, -22.3928];
function lambda(T) { const l = Math.log10(T); if (l <= 4.2) return 2e-19 * Math.exp(-1.184e5 / (T + 1000)) + 2.8e-28 * Math.sqrt(T) * Math.exp(-92 / T); if (l > 8.15) return 10 ** (0.45 * l - 26.065); const i = Math.max(0, Math.min(100, Math.floor(25 * l) - 103)), x = l - (4.12 + 0.04 * i); return 10 ** ((SCH[i + 1] * x - SCH[i] * (x - 0.04)) * 25); }
/* Mean particle weight in hydrogen masses: molecules when cold, atoms when warm, bare nuclei and electrons when hot. The joins are smoothed by hand. */
const muOf = T => { const s = (a, w) => 1 / (1 + Math.exp(-(Math.log(T) - Math.log(a)) / w)), m = s(300, 0.25), i = s(14000, 0.08); return 1 / ((1 - m) / 2.33 + m * (1 - i) / 1.27 + i / 0.61); };
const thOf = T => T / muOf(T) / KT;                     // P/rho in (km/s)^2
function balanceT(n) { let a = Math.log(3), b = Math.log(2e4); for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (n * lambda(Math.exp(m)) > 2e-26) b = m; else a = m; } return Math.exp((a + b) / 2); }

class Engine {
  constructor(wasm) { this.w = wasm.exports; this.stars = []; }
  static async load(bytes) { const r = await WebAssembly.instantiate(bytes, {}); return new Engine(r.instance); }
  /* An empty box of thin warm gas (0.5 atoms per cm3, about 7,000 K), like the space between real clouds. */
  box(n, size, o = {}) {
    const w = this.w; if (!w.init(n, size, o.periodic ? 1 : 0)) throw new Error('Not enough memory for a grid this fine.');
    this.n = n; this.size = size; this.dx = size / n; this.V = this.dx ** 3; this.o = { cool: 1, stars: 1, iso: 0, light: 1, jets: 0, ...o }; this.t = 0; this.steps = 0; this.stars = []; this.next = 1; this.events = []; this.fresh = true; this.gmax = 0; this.srcs = []; this.slots = Array(8).fill(null); this.lit = false; this.born = 0; this.rnd = randoms(o.seed ?? 1); w.clearLost(); this.added = 0; this.jetMass = 0; this.jetPush = 0; this.jetOut = 0; this.hurry = 0;
    const f = (p, len) => new Float32Array(w.memory.buffer, w.ptr(p), len), NC = n ** 3, bin = i => 2 ** ((i >> 5) - 16) * (1 + (i & 31) / 32), lam = f(12, 1088), teq = f(13, 1088), mu = f(14, 1088);
    for (let i = 0; i < 1088; i++) { const T = bin(i); lam[i] = Math.min(1, lambda(Math.max(T, 2)) / 1e-20); teq[i] = thOf(balanceT(T)); let lo = Math.log(0.1), hi = Math.log(1e13); for (let q = 0; q < 60; q++) { const m = (lo + hi) / 2; if (thOf(Math.exp(m)) > T) hi = m; else lo = m; } mu[i] = Math.exp(lo) / T / KT; }
    this.views(); const r = (o.ambient ?? 0.5) / NHY, th = o.iso || (o.thAmb ?? thOf(balanceT(o.ambient ?? 0.5)));
    for (let i = 0; i < NC; i++) { this.r[i] = r; this.mx[i] = this.my[i] = this.mz[i] = 0; this.E[i] = 1.5 * r * th; }
    return this;
  }
  views() { const w = this.w, NC = this.n ** 3, f = p => new Float32Array(w.memory.buffer, w.ptr(p), NC); [this.r, this.mx, this.my, this.mz, this.E] = [0, 1, 2, 3, 4].map(f); this.mix = f(17); }
  each(x, y, z, R, fn) {                               // cells within R of a point
    const n = this.n, d = this.dx, lo = v => Math.max(0, Math.floor((v - R) / d)), hi = v => Math.min(n - 1, Math.floor((v + R) / d));
    for (let k = lo(z); k <= hi(z); k++) for (let j = lo(y); j <= hi(y); j++) for (let i = lo(x); i <= hi(x); i++) { const X = (i + 0.5) * d - x, Y = (j + 0.5) * d - y, Z = (k + 0.5) * d - z, q = Math.sqrt(X * X + Y * Y + Z * Z); if (q <= R) fn((k * n + j) * n + i, X, Y, Z, q); }
  }
  /* A ball of gas. virial: how hard it is stirred, 5 s^2 R / GM (2 = just able to hold together). spin: rotation energy / gravity energy. T 0 = its own balance. */
  cloud({ x, y, z, M, R, virial = 1, spin = 0, T = 0, v = [0, 0, 0], seed = 1 }) {
    const w = this.w, n = this.n, d = this.dx, rnd = randoms(seed), W = [null, null, null], edge = 0.5 * d; let vol = 0; const cells = [];
    this.each(x, y, z, R + edge, (c, X, Y, Z, q) => { const f = Math.min(1, (R + edge - q) / d); vol += f * this.V; cells.push([c, f, X, Y, Z]); }); if (!cells.length) return 0;
    const full = 4 / 3 * PI * R ** 3, whole = x - R > 0 && y - R > 0 && z - R > 0 && x + R < this.size && y + R < this.size && z + R < this.size, rho = M / (whole ? vol : full);
    const sig = Math.sqrt(virial * G * M / (5 * R));
    if (virial > 0) {                                  // random waves with power falling as k^-4 (k^-2 per shell). Gas stirred in Federrath et al. (2010) gave -1.86 to -1.94,
                                                       // and they found the 2:1 mix of swirl and squeeze used here explains much of what is seen in clouds. Strength 1 is what Heyer et al. (2009) infer for real clouds.
      const modes = [], tab = new Float32Array(w.memory.buffer, w.ptr(18), 6 * n), K = 7;
      for (let a = -K; a <= K; a++) for (let b = -K; b <= K; b++) for (let c = 0; c <= K; c++) { const k2 = a * a + b * b + c * c; if (k2 < 1 || k2 > K * K || c === 0 && (b < 0 || b === 0 && a < 0)) continue; const am = 1 / k2; modes.push([a, b, c, [0, 1, 2].map(() => rnd.n() * am), [0, 1, 2].map(() => rnd() * 2 * PI)]); }
      for (let q = 0; q < 3; q++) {
        w.zeroMix(); for (const [a, b, c, am, ph] of modes) { const k0 = PI / R; for (let i = 0; i < n; i++) { const p = (i + 0.5) * d; let t = a * k0 * (p - x) + ph[q]; tab[i] = Math.cos(t); tab[n + i] = Math.sin(t); t = b * k0 * (p - y); tab[2 * n + i] = Math.cos(t); tab[3 * n + i] = Math.sin(t); t = c * k0 * (p - z); tab[4 * n + i] = Math.cos(t); tab[5 * n + i] = Math.sin(t); } w.wave(tab.byteOffset, am[q]); }
        W[q] = cells.map(c => this.mix[c[0]]);
      }
      let s2 = 0, m = 0; for (let q = 0; q < 3; q++) { let a = 0; m = 0; cells.forEach((c, i) => { a += c[1] * W[q][i]; m += c[1]; }); a /= m; W[q] = W[q].map(v => v - a); cells.forEach((c, i) => { s2 += c[1] * W[q][i] ** 2; }); }
      const f = sig / Math.sqrt(s2 / (3 * m)); for (let q = 0; q < 3; q++) W[q] = W[q].map(v => v * f);
    }
    const om = Math.sqrt(spin * 3 * G * M / R ** 3), th = this.o.iso || (T ? thOf(T) : thOf(balanceT(rho * NHY)));   // beta = R^3 omega^2 / 3GM
    let put = 0; cells.forEach(([c, f, X, Y, Z], i) => {
      const m = rho * f, vx = v[0] + (W[0] ? W[0][i] : 0) - om * Y, vy = v[1] + (W[1] ? W[1][i] : 0) + om * X, vz = v[2] + (W[2] ? W[2][i] : 0);
      const r0 = this.r[c], ek0 = 0.5 * (this.mx[c] ** 2 + this.my[c] ** 2 + this.mz[c] ** 2) / r0, e = this.E[c] - ek0;
      const e0 = f > 0.99 ? 0 : e * (1 - f);            // the thin gas that was here is pushed out by the cloud
      this.r[c] = r0 + m; this.mx[c] += m * vx; this.my[c] += m * vy; this.mz[c] += m * vz; this.E[c] = 0.5 * (this.mx[c] ** 2 + this.my[c] ** 2 + this.mz[c] ** 2) / this.r[c] + e0 + 1.5 * (r0 * (f > 0.99 ? 1 : 0) + m) * th; put += m * this.V;
    });
    this.added += put; this.fresh = true; return put;
  }
  star(m, x, y, z, v = [0, 0, 0], age = 0) { const s = { id: this.next++, x, y, z, vx: v[0], vy: v[1], vz: v[2], m, m0: m, age, t0: this.t, acc: 0, rate: 0, jx: 0, jy: 0, jz: 0, jet: 0, k: 1, L: 0, R: 1, T: 0, q: 0, ax: 0, ay: 0, az: 0, lost: 0 }; this.look(s); this.stars.push(s); this.fresh = true; return s; }
  look(s) { if (s.end) return; const a = STARS.state(s.m0, s.age); s.k = a.k; s.L = a.L; s.R = a.R; s.T = a.T; s.mt = a.m; s.q = a.k < 10 ? STARS.uv(a.L, a.T) / 1e50 : 0; }
  say(kind, text, s) { this.events.push({ t: this.t * MYR, kind, text, id: s ? s.id : 0 }); }

  forces() { const w = this.w; w.source(); for (const s of this.stars) if (!s.out) w.addStar(s.m, s.x, s.y, s.z); 
    // Moving stars need a well-converged answer: a half-solved one lags behind them and drags them back. So a fixed 3 rounds once there are stars.
    const on = this.stars.some(s => !s.out); this.err = w.solve(this.fresh ? 14 : 3, this.fresh ? 1e-5 : on ? 0 : 4e-3); this.fresh = false; this.pulls(); }
  pulls() { for (const s of this.stars) if (!s.out) { const a = new Float32Array(this.w.memory.buffer, this.w.pull(s.x, s.y, s.z), 3); s.ax = a[0]; s.ay = a[1]; s.az = a[2]; } }
  light() {                                            // starlight: ionizes, warms dust and pushes. The 8 strongest hot stars; every glowing star warms dust.
    const w = this.w; this.lit = false; if (!this.o.light) return; const slots = this.slots; const on = this.stars.filter(s => !s.out && (s.L > 0 || s.rate > 0)); if (!on.length && !this.wasLit) return;
    const hot = on.filter(s => s.q > 1e-6 && s.k < 10).sort((a, b) => b.q - a.q).slice(0, 8); this.nhot = hot.length; this.push = 0; this.pushIn = 0;
    // Each star keeps a slot, where the solver remembers how much light it brought to every cell. Stars share the gas by that, so a new set of stars is gone round 5 times.
    for (let i = 0; i < 8; i++) if (slots[i] && !hot.includes(slots[i])) { w.dropStar(i); slots[i] = null; }
    let rounds = 1; for (const s of hot) if (!slots.includes(s)) { slots[slots.indexOf(null)] = s; if (hot.length > 1) rounds = 5; }
    while (--rounds > 0) { w.clearRad(); for (const s of hot) w.shine(s.x, s.y, s.z, s.q, 0, slots.indexOf(s)); }
    w.clearRad(); for (const s of hot) { const md = this.windOf(s), p = LC * s.L + md * STARS.wind(s) * 1e6 * MYR; this.pushIn += p; const f = s.fix || 1, got = w.shine(s.x, s.y, s.z, s.q, p * f, slots.indexOf(s)) / f, all = p * (1 - w.escaped()); this.push += got * f; s.fix = got > 0 ? Math.max(0.5, Math.min(2.5, all / got)) : 1; this.lit = true; }   // fix: keeps the push equal to the light absorbed
    for (const s of on) { const Ls = s.L + this.lacc(s); if (Ls > 0.1) w.warm(s.x, s.y, s.z, Ls); }
    this.wasLit = on.length > 0;
  }
  windOf(s) { if (s.end || s.k > 9 || s.k < 0) return 0; const d = Math.max(1e-4, 1e-3 * STARS.tms(s.m0)); const a = STARS.state(s.m0, s.age), b = STARS.state(s.m0, s.age + d); return b.k > 9 ? 0 : Math.max(0, a.m - b.m) / (d * 1e6); }   // Suns a year
  lacc(s) { return s.k < 10 && s.m > 0.01 ? 31.3 * s.m * s.rate * (this.o.jets ? 1 - JET.part : 1) * 1e6 / Math.max(s.young ? s.young.R : s.R, 0.1) : 0; }   // light of falling gas, G M (dM/dt) / R, in Suns

  step(dtMax = Infinity) {
    const w = this.w, d = this.dx, o = this.o; if (this.fresh) { this.forces(); this.light(); this.gmax = 0; }
    let v = w.speed(), dt = Math.min(dtMax, 0.45 * d / v); if (this.gmax) dt = Math.min(dt, 0.35 * Math.sqrt(d / this.gmax)); for (const s of this.stars) if (!s.out) dt = Math.min(dt, 0.4 * d / (Math.hypot(s.vx, s.vy, s.vz) + 1e-9)); 
    w.kick(dt / 2, this.lit ? 1 : 0); for (const s of this.stars) this.kickStar(s, dt / 2);
    const or = [[0, 1, 2], [2, 1, 0], [1, 2, 0], [0, 2, 1], [2, 0, 1], [1, 0, 2]][this.steps % 6]; for (const q of or) w.sweep(q, dt);
    for (const s of this.stars) if (!s.out) { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const L = this.size; if (!(s.x > 0 && s.y > 0 && s.z > 0 && s.x < L && s.y < L && s.z < L)) { s.out = true; this.say('left', `A star of ${num(s.m)} left the box`, s); } }
    w.cool(dt, o.cool ? 1 : 0, o.iso || 0);
    this.t += dt; this.steps++;
    if (o.stars) { this.age(dt); this.accrete(dt); if (this.steps % 2 === 0) this.birth(); }
    if (!this.fresh) this.forces(); else this.forces();
    if (this.steps % 8 === 0) this.light();
    this.gmax = w.kick(dt / 2, this.lit ? 1 : 0); for (const s of this.stars) this.kickStar(s, dt / 2);
    return dt;
  }
  kickStar(s, h) { if (s.out) return; s.vx += s.ax * h; s.vy += s.ay * h; s.vz += s.az * h; }
  cell(s) { const n = this.n, q = v => Math.max(0, Math.min(n - 1, Math.floor(v / this.dx))); return (q(s.z) * n + q(s.y)) * n + q(s.x); }
  put(c, m, vx, vy, vz, th) { const r = m / this.V; this.r[c] += r; this.mx[c] += r * vx; this.my[c] += r * vy; this.mz[c] += r * vz; this.E[c] += 0.5 * r * (vx * vx + vy * vy + vz * vz) + 1.5 * r * th; }

  age(dt) {
    const my = dt * MYR; for (const s of this.stars) { if (s.end && s.k >= 13) { continue; }
      const k0 = s.k, m0 = s.mt; s.age += my; this.look(s); if (k0 < 0) { s.mt = s.m0; continue; }
      const over = Math.max(0, s.m0 - 100);
      if (k0 < 10 && s.k >= 13) {                      // the end of a heavy star
        const left = s.mt, eject = Math.max(0, s.m - left), L = STARS.life(s.m0); s.end = true; s.m = Math.min(s.m, left + (eject > 1 ? 0 : eject)); s.q = 0;
        if (eject > 1) { this.boom(s, eject); this.say('boom', `Supernova: a star born with ${num(s.m0)} blew up at ${L.toFixed(1)} million years, leaving a ${s.k === 13 ? 'neutron star' : 'black hole'} of ${num(s.m)}`, s); }
        else this.say('hole', `A star born with ${num(s.m0)} collapsed straight into a black hole of ${num(s.m)}`, s);
      } else {
        const dm = Math.min(Math.max(0, m0 - s.mt), 0.5 * s.m); if (dm > 0 && !s.out) { s.m -= dm; s.lost += dm; const c = this.cell(s); this.put(c, dm, s.vx, s.vy, s.vz, Math.max(0.05, (2 / 3) * (this.E[c] / this.r[c] - 0.5 * (this.mx[c] ** 2 + this.my[c] ** 2 + this.mz[c] ** 2) / this.r[c] ** 2))); }
        if (s.k !== k0) { if (s.k === 3 && k0 < 3 || s.k === 4 && k0 < 3) this.say('giant', `A star born with ${num(s.m0)} ran out of core hydrogen and swelled into a ${s.m0 > 8 ? 'supergiant' : 'red giant'}`, s); if (s.k >= 10) { s.end = false; this.say('wd', `A star born with ${num(s.m0)} shed its outer layers. A white dwarf of ${num(s.m)} is left`, s); } }
      } }
  }
  /* A supernova: 1e51 erg. As heat where the grid can follow the blast; otherwise as the push it would have grown to (fits of Kim & Ostriker 2015, made for 0.1 to 100 atoms per cm3, stretched to denser gas here).
     Followed means: the blast starts within a third of the radius where its shell cools, so 1/27 of that shell's mass (their sec. 2). */
  boom(s, eject) {
    if (s.out) return; const R = 3 * this.dx, cs = []; let mass = 0, vol = 0; this.each(s.x, s.y, s.z, R, (c, X, Y, Z, q) => { cs.push([c, X, Y, Z, q]); mass += this.r[c] * this.V; vol += this.V; });
    const n = Math.max(1e-3, mass / vol * NHY), shell = 1679 * n ** -0.26, dm = eject / vol; for (const [c] of cs) { this.r[c] += dm; this.mx[c] += dm * s.vx; this.my[c] += dm * s.vy; this.mz[c] += dm * s.vz; this.E[c] += 0.5 * dm * (s.vx ** 2 + s.vy ** 2 + s.vz ** 2); }
    if (mass < shell / 27) { for (const [c] of cs) this.E[c] += ESN / vol; s.boomAs = 'heat'; }
    else { const M = mass + eject, p = Math.min(2.8e5 * n ** -0.17, Math.sqrt(2 * ESN * M)), v = p / M; for (const [c, X, Y, Z, q] of cs) { const r = this.r[c], f = r * v / Math.max(q, 0.3 * this.dx), a = f * X, b = f * Y, e = f * Z; this.E[c] += ((this.mx[c] + 0.5 * a) * a + (this.my[c] + 0.5 * b) * b + (this.mz[c] + 0.5 * e) * e) / r; this.mx[c] += a; this.my[c] += b; this.mz[c] += e; } s.boomAs = 'push'; }
    this.lastBoom = this.t;
  }
  jeans(c) { const r = this.r[c], th = Math.max(0.012, (2 / 3) * (this.E[c] / r - 0.5 * (this.mx[c] ** 2 + this.my[c] ** 2 + this.mz[c] ** 2) / (r * r))); return [PI * th / (16 * G * this.dx ** 2), th]; }
  /* Gas denser than the grid can follow, near a star, bound to it and falling in, joins the star. Mass and momentum are kept. */
  accrete(dt) {
    const V = this.V; for (const s of this.stars) { if (s.out) continue;
      let dm = 0, px = 0, py = 0, pz = 0, cx = 0, cy = 0, cz = 0, near = 0, jx = 0, jy = 0, jz = 0; this.each(s.x, s.y, s.z, 2.5 * this.dx, c => { near += this.r[c] * V; }); this.each(s.x, s.y, s.z, 2.5 * this.dx, (c, X, Y, Z, q) => {
        const [lim, th] = this.jeans(c), r = this.r[c]; if (r <= lim) return; const u = this.mx[c] / r - s.vx, v = this.my[c] / r - s.vy, w = this.mz[c] / r - s.vz; if (q > this.dx && u * X + v * Y + w * Z > 0) return;
        if (0.5 * (u * u + v * v + w * w) + 1.5 * th - G * (s.m + near) / Math.max(q, 0.5 * this.dx) > 0) return;
        const f = Math.min(0.5, 1 - lim / r), m = f * r * V; dm += m; px += f * this.mx[c] * V; py += f * this.my[c] * V; pz += f * this.mz[c] * V; cx += m * X; cy += m * Y; cz += m * Z; jx += m * (Y * w - Z * v); jy += m * (Z * u - X * w); jz += m * (X * v - Y * u); this.r[c] *= 1 - f; this.mx[c] *= 1 - f; this.my[c] *= 1 - f; this.mz[c] *= 1 - f; this.E[c] *= 1 - f; });
      const tau = 0.02; s.rate += (dm / (dt * MYR * 1e6) - s.rate) * (1 - Math.exp(-dt / tau)); if (!dm) { if (s.rate < 1e-9) s.rate = 0; if (!(s.owe > 0)) continue; }
      const M = s.m + dm; s.x += cx / M; s.y += cy / M; s.z += cz / M; s.vx = (s.vx * s.m + px) / M; s.vy = (s.vy * s.m + py) / M; s.vz = (s.vz * s.m + pz) / M; s.m = M; s.acc += dm;
      if (s.k <= 1) {
        const old = s.m0; s.jx += jx; s.jy += jy; s.jz += jz; const owed = Math.min(s.owe || 0, (s.pay || 0) * dt); if (owed) s.owe -= owed; const out = this.o.jets ? this.jet(s, JET.part * dm + owed) : 0, m1 = s.m0 + dm - out;
        if (s.young) STARS.grow(s.young, old, m1, Math.max((1 - (out ? JET.part : 0)) * s.rate, 0), dt * MYR * 1e6);
        if (old >= 0.08) s.age *= STARS.tms(m1) / STARS.tms(old) * (m1 < 0.35 || m1 > 1.25 ? old / m1 : 1); else s.age = 0; s.m0 = m1; this.look(s); this.mark(s, old); }   
        // A growing star keeps the share of life it has used. Below 0.35 and above 1.25 Suns the burning core is stirred and takes in fresh fuel, so that
        // share also shrinks by old mass / new mass (Tout et al. 1997, eq. 41, with the mass limits of Hurley, Tout & Pols 2002, sec. 2.6.6).
    }
  }
  /* Jets, as in STARFORGE (Guszejnov et al. 2021, eq. 1; Cunningham et al. 2011 used 27% and a third): 30% of the gas a star takes in leaves again along its spin, half each way, at
     0.3 of the orbital speed at the young star's surface. Spread in angle as 1/(0.01^2 + sin^2) (Matzner & McKee 1999, eq. 3), no finer than a cell.
     CHOSEN: the cone stops at 30 degrees, as in STARFORGE's code (GIZMO, thetamax). No paper cited here gives a cutoff. In eq. 3, 25% of the push lies beyond
     30 degrees; here that share is squeezed inside the cone.
     The grid can't show the launch, so the jet starts spread over the cells within JET.cells of the star. Mass and momentum are kept: any
     unevenness of the two cones pushes back on the star. The spin is the summed spin of all gas the star took in. */
  jet(s, dm) {
    const J = Math.hypot(s.jx, s.jy, s.jz); if (!(J > 0) || !(dm > 0) || !s.young) return 0; const a = s.jx / J, b = s.jy / J, c = s.jz / J, d = this.dx, R = (this.o.jetCells || JET.cells) * d, cs = Math.cos(JET.cone), V = this.V;
    const v = JET.speed * Math.sqrt(G * s.m / (s.young.R * 2.2546e-8)), up = [], dn = []; let wu = 0, wd = 0;
    this.each(s.x, s.y, s.z, R, (i, X, Y, Z, q) => { if (q < d) return; const mu = (a * X + b * Y + c * Z) / q; if (Math.abs(mu) < cs) return; const w = Math.sin(PI * q / R) / (q * q) / (JET.core ** 2 + 1 - mu * mu + (0.5 * d / q) ** 2); if (!(w > 0)) return; if (mu > 0) { up.push([i, X / q, Y / q, Z / q, w]); wu += w; } else { dn.push([i, X / q, Y / q, Z / q, w]); wd += w; } });
    let px = 0, py = 0, pz = 0; for (const [L, W, sg] of [[up, wu, 1], [dn, wd, -1]]) {
      if (!L.length) { this.jetOut += dm / 2; px += sg * a * dm / 2 * v; py += sg * b * dm / 2 * v; pz += sg * c * dm / 2 * v; continue; }   // that cone lies outside the box
      for (const [i, x, y, z, w] of L) { const m = dm / 2 * w / W, r = m / V, vx = s.vx + v * x, vy = s.vy + v * y, vz = s.vz + v * z, r0 = this.r[i], heat = this.E[i] / r0 - 0.5 * (this.mx[i] ** 2 + this.my[i] ** 2 + this.mz[i] ** 2) / (r0 * r0);
        this.r[i] = r0 + r; this.mx[i] += r * vx; this.my[i] += r * vy; this.mz[i] += r * vz; this.E[i] += r * (0.5 * (vx * vx + vy * vy + vz * vz) + Math.max(0, Math.min(heat, 1))); px += m * v * x; py += m * v * y; pz += m * v * z; } }
    s.m -= dm; s.vx -= px / s.m; s.vy -= py / s.m; s.vz -= pz / s.m; if (!this.jetMass) this.say('jet', 'First jets: some of the gas falling onto a star shoots out along its spin', s); s.jet = v; s.jetted = (s.jetted || 0) + dm; this.jetMass += dm; this.jetPush += dm * v; return dm;
  }
  mark(s, old) { if (old < 0.08 && s.m0 >= 0.08) { this.born++; if (this.born <= 3) this.say('star', this.born === 1 ? 'First star: enough mass to fuse hydrogen' : 'Another star lights up', s); } if (old < 8 && s.m0 >= 8) this.say('hot', 'A star passed 8 Suns: its ultraviolet light starts to eat the cloud', s); }
  /* A new star, only where every one of these holds (after Federrath et al. 2010 and STARFORGE, Grudic et al. 2021): denser than the grid can follow,
     densest around, gas streaming in, gravity squeezing from every direction, bound (gravity beats heat and motion), and no star already there. */
  birth() {
    const w = this.w, n = this.n, k = w.peaks(); if (!k) return; const list = Int32Array.from(new Int32Array(w.memory.buffer, w.ptr(16), k)).sort((a, b) => this.r[b] - this.r[a]), d = this.dx, V = this.V, s_ = n + 2, phi = new Float32Array(w.memory.buffer, w.ptr(10), s_ ** 3);
    for (const c of list) {
      const i = c % n, j = (c / n | 0) % n, l = c / (n * n) | 0, x = (i + 0.5) * d, y = (j + 0.5) * d, z = (l + 0.5) * d; if (this.stars.some(s => !s.out && Math.hypot(s.x - x, s.y - y, s.z - z) < 2.5 * d)) continue;
      const u = (a, q) => a[q] / this.r[q]; if (u(this.mx, c + 1) - u(this.mx, c - 1) + u(this.my, c + n) - u(this.my, c - n) + u(this.mz, c + n * n) - u(this.mz, c - n * n) > 0) continue;
      const p = ((l + 1) * s_ + j + 1) * s_ + i + 1, A = 1, B_ = s_, C = s_ * s_, h = (a) => phi[p + a] + phi[p - a] - 2 * phi[p], x2 = (a, b) => (phi[p + a + b] - phi[p + a - b] - phi[p - a + b] + phi[p - a - b]) / 4;
      const xx = h(A), yy = h(B_), zz = h(C), xy = x2(A, B_), xz = x2(A, C), yz = x2(B_, C); if (!(xx > 0 && xx * yy - xy * xy > 0 && xx * (yy * zz - yz * yz) - xy * (xy * zz - yz * xz) + xz * (xy * yz - yy * xz) > 0)) continue;   // squeezed along every direction
      const cs = []; let m = 0, px = 0, py = 0, pz = 0; this.each(x, y, z, 2.5 * d, (q, X, Y, Z) => { cs.push([q, X, Y, Z]); m += this.r[q]; px += this.mx[q]; py += this.my[q]; pz += this.mz[q]; }); px /= m; py /= m; pz /= m;
      let e = 0; for (const [q] of cs) { const r = this.r[q]; e += V * (r * 1.5 * this.jeans(q)[1] + 0.5 * r * ((this.mx[q] / r - px) ** 2 + (this.my[q] / r - py) ** 2 + (this.mz[q] / r - pz) ** 2)); }
      for (let a = 0; a < cs.length; a++) for (let b = 0; b < a; b++) { const A_ = cs[a], D = cs[b]; e -= G * this.r[A_[0]] * this.r[D[0]] * V * V / Math.hypot(A_[1] - D[1], A_[2] - D[2], A_[3] - D[3]); } if (e > 0) continue;
      let dm = 0, mx = 0, my = 0, mz = 0, cx = 0, cy = 0, cz = 0, jx = 0, jy = 0, jz = 0; for (const [q, X, Y, Z] of cs) { const lim = this.jeans(q)[0], r = this.r[q]; if (r <= lim) continue; const f = Math.min(0.5, 1 - lim / r), g = f * r * V; dm += g; mx += f * this.mx[q] * V; my += f * this.my[q] * V; mz += f * this.mz[q] * V; cx += g * X; cy += g * Y; cz += g * Z; const u = this.mx[q] / r - px, v = this.my[q] / r - py, w = this.mz[q] / r - pz; jx += g * (Y * w - Z * v); jy += g * (Z * u - X * w); jz += g * (X * v - Y * u); this.r[q] *= 1 - f; this.mx[q] *= 1 - f; this.my[q] *= 1 - f; this.mz[q] *= 1 - f; this.E[q] *= 1 - f; }
      if (!(dm > 0)) continue; const s = this.star(dm, x + cx / dm, y + cy / dm, z + cz / dm, [mx / dm, my / dm, mz / dm]); this.fresh = false; s.acc = dm; s.made = true; s.jx = jx; s.jy = jy; s.jz = jz; const pace = dm * Math.sqrt(32 * G * this.r[c] / (3 * PI)); s.young = STARS.newborn(dm, pace / (MYR * 1e6)); s.owe = JET.part * dm; s.pay = JET.part * pace;   // the gas a star starts with falls in over one free-fall time, and its 30% leaves over that time
      this.mark(s, 0);
    }
  }
  stats() { const a = Array.from(new Float64Array(this.w.memory.buffer, this.w.stats(), 12)); return { mass: a[0], px: a[1], py: a[2], pz: a[3], kin: a[4], heat: a[5], grav: a[6], hot: a[7], dens: a[8] * NHY, ion: a[9], cold: a[10], lost: this.w.lostMass() + this.jetOut, jets: this.jetMass, made: this.w.madeMass() }; }
  /* Mass of the smallest clump the grid can follow, at the density where a star takes over. */
  smallest() { const th = thOf(10), r = PI * th / (16 * G * this.dx ** 2); return { n: r * NHY, M: 4 / 3 * PI * (2 * this.dx) ** 3 * r }; }
}
const num = m => (m >= 10 ? Math.round(m) : m >= 1 ? +m.toFixed(1) : +m.toPrecision(1)) + (m >= 0.95 && m < 1.05 ? ' Sun' : ' Suns');
if (typeof module !== 'undefined') module.exports = { Engine, lambda, balanceT, thOf, muOf, G, NHY, MYR, KT, randoms };
