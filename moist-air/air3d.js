/* air3d.js: Moist air engine V2. Wind, temperature, vapor, cloud, rain, ice and snow in 3D over any height map, with sunlight, heat rays and a ground that warms and cools.
   No page code. Works in a Web Worker (importScripts moist-air.js, air3d-wasm.js, air3d.js in this order) and in Node (require). The loops are in air3d.c, compiled to WebAssembly.

     const a = new Air3D({ nx: 64, ny: 64, nz: 40, dx: 500, dy: 500, dz: 250, ground: (x, y) => height in m, air: MoistAir.standardAir({ T: 288.15, RH: 0.8 }), wind: z => [10, 0] });
     a.run(3600)              one hour (or a.step() for one time step)
     a.at(x, y, z), a.field('T'), a.map('snow'), a.budget(), a.save(), Air3D.load(saved)
     options: ice, rain (on), day: { lat, date, hour } turns the Sun, heat rays and the ground on, turbulence (on), sponge: { side, top, time }, far: 'background' or 'average'
   x points east, y south, z up, as on the maps of the mountain simulator. Meters, kelvin, pascal, kg/kg, m/s. Sides repeat; a sponge near them hides that.

   THE LAWS (solved)
     Wind, heat and water as in moist-air.js (anelastic, Pauluis 2008), with the third direction. E = h + g z, and h now also counts ice: melting it takes Lf.
     Vapor over water and over ice: Clausius and Clapeyron's law, each with its own latent heat.
     Heat in the soil: Fourier's law. The ground's own heat rays: Stefan and Boltzmann's law. Sunlight on slopes and shadows of mountains: geometry.
   THE FITS (measured, not derived; names of the sources stand at each one in air3d.c)
     Rain, ice and snow: WSM5, Hong, Dudhia & Chen (2004), Mon. Wea. Rev. 132, 103, from WRF's module_mp_wsm5.F.
     Sunlight through air and cloud: Dudhia (1989) and Stephens (1978), from WRF's module_ra_sw.F. Heat rays: Geen, Czaja & Haigh (2016), from Isca, with cloud as in WRF's RRTM.
     Heat, vapor and friction at the ground: WRF's module_sf_sfclay.F. Kinds of ground: WRF's LANDUSE.TBL.
     Swirls smaller than a cell: Smagorinsky (1963) and Lilly (1962), as WRF's smag_km with its c_s = 0.25 and Pr = 1/3.
   LEFT OUT: the Earth's spin, hail, rays sideways between slopes, clouds shading along the Sun's slant (light comes straight down through a column, weakened for the slant), rivers and soil water, settling of fog drops.
   The papers were not all open; the numbers are from the program files named here, read on 26 December 2026 (WRF e209f84, Isca main). */
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports, MoistAir = node ? require('./moist-air.js') : root.MoistAir, WASM = node ? { get short() { return require('./air3d-wasm.js'); }, get long() { return require('./air3d-wasm-long.js'); } } : root.AIR3D_WASM;
/* Ice: heat to warm it, WRF's cice. Lf: heat of melting at 0 C, 333.55 kJ/kg (standard value) */
const ICE = { ci: 2106, Lf: 333550 };
const NAMES = 'u v w E Q R I S u0 v0 w0 E0 Q0 R0 I0 S0 phi T ql B dU dV dW dE dQ FX FY FZ H1 HX HY HZ vol ax ay az M iM iMu iMv iMw hc Ec Qc pc zc a0 Ex Ey Ez Qx Qy Qz bw da rad Km N2 drag rs ru rv rw spare'.split(' ');
const MAPS = 'Tg rain snow pour pourSnow pack albedo moisture emissivity z0 soilHeat ust mol sun heat SH LH ground gx gy za sky lit s1 s2 s3 s4 s5 deep melt ps kind wet'.split(' ');
/* Kinds of ground, WRF's LANDUSE.TBL (old set, summer): albedo, moisture, emissivity, roughness in m, thermal inertia in cal/cm2/K/s^0.5 */
const LAND = { grass: [.19, .15, .92, .12, .03], forest: [.12, .30, .95, .50, .04], desert: [.25, .02, .85, .10, .02], tundra: [.15, .50, .92, .10, .05], farm: [.17, .30, .92, .15, .04] };
/* The numbers of WSM5, by the names in WRF's file */
const WSM5 = { n0r: 8e6, avtr: 841.9, bvtr: .8, r0: .8e-5, peaut: .55, xncr: 3e8, xmyu: 1.718e-5, avts: 11.72, bvts: .41, n0s: 2e6, dicon: 11.9, dimax: 500e-6, lamdarmax: 8e4, lamdasmax: 1e5, den0: 1.28, denr: 1000, dens: 100, eacrc: 1 };
function gamma(x) { let s = 1; while (x < 9) { s /= x; x++; } return s * Math.sqrt(2 * Math.PI / x) * Math.exp(x * Math.log(x) - x + 1 / (12 * x) - 1 / (360 * x ** 3) + 1 / (1260 * x ** 5)); }
function wsm5(c) { const p = Math.PI, G = gamma; return [4 / 3 * p * c.denr * c.r0 ** 3 * c.xncr / c.den0, .104 * 9.8 * c.peaut / Math.cbrt(c.xncr * c.denr) / c.xmyu * c.den0 ** (4 / 3), p * c.n0r * c.avtr * G(3 + c.bvtr) * .25, 2 * p * c.n0r * .78, 2 * p * c.n0r * .31 * Math.sqrt(c.avtr) * G(2.5 + .5 * c.bvtr), 2.08e22 * c.dimax ** 8,
  c.avtr * G(4 + c.bvtr) / 6, c.avts * G(4 + c.bvts) / 6, 4 * c.n0s * .65, 4 * c.n0s * .44 * Math.sqrt(c.avts) * G(2.5 + .5 * c.bvts), p * c.denr * c.n0r, p * c.dens * c.n0s, p * c.n0s * c.avts * G(3 + c.bvts) * .25 * c.eacrc, c.n0s, c.n0r, c.bvtr, c.bvts, 1 / c.lamdarmax, 1 / c.lamdasmax, c.den0, c.denr, c.xncr, c.dicon, c.dimax]; }
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, modules = {};
function instance(kind) { if (!modules[kind]) { const s = atob(WASM[kind]), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); modules[kind] = new WebAssembly.Module(b); } return new WebAssembly.Instance(modules[kind], {}).exports; }

/* Where the Sun stands: date is the day of the year, hour the Sun's own time (12 = highest), lat in degrees. The Sun's height in the sky from geometry; the tilt and distance of the Earth as in WRF's radconst. { x, y, z: direction, solar: W/m2 facing it } */
function sun(lat, date, hour) { const r = Math.PI / 180, l = (date >= 80 ? date - 80 : date + 285) * 360 / 365 * r, d = Math.asin(Math.sin(23.5 * r) * Math.sin(l)), H = (hour - 12) * 15 * r, f = lat * r, j = date * 360 / 365 * r;
  return { x: -Math.cos(d) * Math.sin(H), y: -(Math.cos(f) * Math.sin(d) - Math.sin(f) * Math.cos(d) * Math.cos(H)), z: Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H), solar: 1370 * (1.00011 + .034221 * Math.cos(j) + .00128 * Math.sin(j) + .000719 * Math.cos(2 * j) + .000077 * Math.sin(2 * j)) }; }

class Air3D {
  constructor(o) {
    const { nx, ny, nz, dx } = o, dy = o.dy || dx; if (!(nx >= 1 && ny >= 1 && nz >= 8 && nz <= 240 && dx > 0)) throw new Error('Air3D needs nx, ny, nz (8 to 240), dx and dz'); if (nx > 1 && (nx % 8 || nx < 8) || ny > 1 && (ny % 8 || ny < 8)) throw new Error('nx and ny have to be multiples of 8 (ny may be 1, for a slice)');
    Object.assign(this, { o, nx, ny, nz, dx, dy, time: 0, steps: 0, cfl: o.cfl || 1, tol: o.tol || (o.long ? 1e-6 : 1e-4), rounds: o.rounds || (o.long ? 12 : 4) }); this.width = nx * dx; this.depth = ny * dy;
    const x = this.x = instance(o.long ? 'long' : 'short'); this.F = o.long ? Float64Array : Float32Array; if (!x.setup(nx, ny, nz, dx, dy)) throw new Error('Not enough memory for a grid this size');
    this.NX = nx + 6; this.NXY = this.NX * (ny + 6); this.N = this.NXY * (nz + 7); this.th = new MoistAir.Thermo(o.water);
    const zf = this.zf = new Float64Array(nz + 1), d = o.dz; for (let k = 0; k < nz; k++) zf[k + 1] = zf[k] + (typeof d === 'function' ? d(k) : d.length ? d[k] : d); this.top = zf[nz];
    const t = this.th, P = this.view(x.nums(), 64); this.nums = [t.Rd, t.Rv, t.cpd, t.cpv, t.cl, ICE.ci, t.L0, ICE.Lf, t.T0, t.e0, t.g, 0, +(o.ice !== false), +(o.rain !== false), (o.cs ?? .25) ** 2, 1 / 3, 0, 0, o.waterStep || 10, +(o.far === 'average'), +(o.turbulence !== false), +!!o.day, Math.log((o.co2 || 360) / 360)]; P.set(this.nums); this.view(x.fits(), 40).set(wsm5({ ...WSM5, ...(o.wsm5 || {}) }));
    this.makeGround(o.ground); this.makeAir(o.air || MoistAir.standardAir()); this.makeMesh(); const w = typeof o.wind === 'function' ? o.wind : () => Array.isArray(o.wind) ? o.wind : [o.wind || 0, 0]; this.windAt = z => { const v = w(z); return Array.isArray(v) ? v : [v, 0]; };
    x.farWind(0); if (!x.makeGrid()) throw new Error('Not enough memory for a grid this size'); this.makeViews(); this.makeSponge(o.sponge); this.makeLand(o.land, o.day); this.start();
  }
  view(p, n) { return new this.F(this.x.memory.buffer, p, n); }
  makeViews() { const x = this.x, b = x.memory.buffer, n = this.nx * this.ny; [this.dz, this.dw, this.rho] = [0, 1, 2].map(i => this.view(x.levels(i), this.nz + 1)); this.kf = new Int32Array(b, x.floors(0), n); this.kt = new Int32Array(b, x.floors(1), n); this.f = {}; this.m = {}; NAMES.forEach((n, i) => { this.f[n] = this.view(x.arr(i), this.N); }); MAPS.forEach((n, i) => { this.m[n] = this.view(x.col(i), this.nx * this.ny); }); this.led = new Float64Array(x.memory.buffer, x.ledger(), 24); this.far = [this.view(x.farWind(0), this.nz), this.view(x.farWind(1), this.nz)]; }
  c(i, j, k) { return (k + 3) * this.NXY + (j + 3) * this.NX + i + 3; }

  makeGround(gr) { const { nx, ny, dx, dy } = this, h = this.ground = new Float64Array(nx * ny); let hi = 0, steep = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = typeof gr === 'function' ? gr(i * dx, j * dy) : gr ? gr[j * nx + i] : 0; if (!(v >= 0)) throw new Error('Ground heights must be 0 or more'); h[j * nx + i] = v; if (v > hi) hi = v; }
    if (hi > .6 * this.top) throw new Error('The ground reaches over 60% of the height of the box'); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) steep = Math.max(steep, Math.abs(this.H(i + 1, j) - this.H(i, j)) / dx, ny > 1 ? Math.abs(this.H(i, j + 1) - this.H(i, j)) / dy : 0); this.peak = hi; this.slope = steep; }
  H(i, j) { const { nx, ny } = this; return this.ground[((j % ny) + ny) % ny * nx + ((i % nx) + nx) % nx]; }                      // height at the corner of four cells
  makeAir(f) { MoistAir.prototype.makeAir.call(this, f); }                                    // background air in balance, in steps of 5 m, the same as in V1
  look(tab, z) { return MoistAir.prototype.look.call(this, tab, z); }

  /* The ground cuts through the cells: open part of each side, room in each cell, and the middle of what is left */
  makeMesh() {
    const { nx, ny, nz, NX, NXY, zf, dx, dy, th, x } = this, V = n => this.view(x.arr(NAMES.indexOf(n)), this.N), M = n => this.view(x.col(MAPS.indexOf(n)), nx * ny), g = th.g;
    const [vol, ax, ay, az, m, iM, iMu, iMv, iMw, hc, Ec, Qc, pc, zc, Ex, Ey, Ez, Qx, Qy, Qz, bw, da] = 'vol ax ay az M iM iMu iMv iMw hc Ec Qc pc zc Ex Ey Ez Qx Qy Qz bw da'.split(' ').map(V), lv = n => this.view(x.levels(n), nz + 1), dz = lv(0), dw = lv(1), rho = lv(2), rf = lv(3);
    const vAt = z => { const p = this.look(this.P, z); return th.solve(this.look(this.Eb, z) - g * z, this.look(this.Qb, z), p).a; }, mid = k => (zf[k] + zf[k + 1]) / 2;
    for (let k = 0; k < nz; k++) { dz[k] = zf[k + 1] - zf[k]; rho[k] = 1 / vAt(mid(k)); } for (let k = 1; k < nz; k++) { dw[k] = mid(k) - mid(k - 1); rf[k] = .5 * (rho[k - 1] + rho[k]); } dw[0] = dz[0]; dw[nz] = dz[nz - 1];
    const edge = (a, b, z0, z1) => { const lo = Math.min(a, b), w = Math.abs(b - a), un = z => w > 0 ? clamp((z - lo) / w, 0, 1) : z > lo - 1e-9 ? 1 : 0, f0 = un(z0), f1 = 1 - un(z1), r = Math.max(0, 1 - f0 - f1), p = clamp(lo, z0, z1), q = clamp(lo + w, z0, z1); return [f0 * z0 + f1 * z1 + r * (p + q) / 2, f0 * z0 * z0 + f1 * z1 * z1 + r * (p * p + p * q + q * q) / 3, f0, 1 - f1]; };   // over a straight edge: means of the floor of the air and of its square, and the shares of it below z0 and z1
    const cut = ny > 1 ? 8 : 1, gh = M('ground'), gx = M('gx'), gy = M('gy'), za = M('za'), kf = new Int32Array(x.memory.buffer, x.floors(0), nx * ny), kt = new Int32Array(x.memory.buffer, x.floors(1), nx * ny), under = new Float64Array(nz), over = new Float64Array(nz);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, a = this.H(i, j), b = this.H(i + 1, j), c = this.H(i, j + 1), d = this.H(i + 1, j + 1); gh[o] = (a + b + c + d) / 4; gx[o] = (b + d - a - c) / 2 / dx; gy[o] = ny > 1 ? (c + d - a - b) / 2 / dy : 0; const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d); let share = 0, first = -1, last = 0;
      for (let k = 0; k < nz; k++) { const e = this.c(i, j, k), z0 = zf[k], z1 = zf[k + 1], h = z1 - z0; let m1 = 0, m2 = 0, u0 = 0, u1 = 0; if (z0 >= hi) { m1 = z0; m2 = z0 * z0; u0 = u1 = 1; } else if (z1 <= lo) { m1 = z1; m2 = z1 * z1; } else for (let s = 0; s < cut; s++) { const y = (s + .5) / cut, r = edge(a + (c - a) * y, b + (d - b) * y, z0, z1); m1 += r[0] / cut; m2 += r[1] / cut; u0 += r[2] / cut; u1 += r[3] / cut; }
        const v = (z1 - m1) / h; share += Math.max(0, u1 - u0) + (k === 0 ? u0 : 0); under[k] = u0; if (v < .02) { zc[e] = (z0 + z1) / 2; continue; } vol[e] = v; zc[e] = (z1 * z1 - m2) / 2 / (v * h); az[e] = k ? u0 : 0; m[e] = rho[k] * v * h * dx * dy; iM[e] = 1 / m[e]; if (first < 0) first = k; if (share > 1e-6) { da[e] = share; share = 0; last = k; } }
      kf[o] = first; kt[o] = last; let s = 0, z = 0; for (let k = first; k <= last; k++) { s += da[this.c(i, j, k)]; } for (let k = first; k <= last; k++) { const e = this.c(i, j, k); da[e] /= s; z += da[e] * zc[e]; } za[o] = Math.max(z - gh[o], .25 * (zf[first + 1] - zf[first])); }
    const wrap = f => { for (let k = 0; k <= nz; k++) for (let j = -3; j < ny + 3; j++) for (let i = -3; i < nx + 3; i++) if (i < 0 || j < 0 || i >= nx || j >= ny) f[this.c(i, j, k)] = f[this.c(((i % nx) + nx) % nx, ((j % ny) + ny) % ny, k)]; }; wrap(vol);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const e = this.c(i, j, k), z0 = zf[k], z1 = zf[k + 1], h = z1 - z0; if (k && !vol[e - NXY]) az[e] = 0;
      const side = (a, b, on) => { if (!on) return 0; const v = clamp((z1 - edge(a, b, z0, z1)[0]) / h, 0, 1); return v < 1e-6 ? 0 : v; }; ax[e] = side(this.H(i, j), this.H(i, j + 1), vol[e] && vol[e - 1]); ay[e] = ny > 1 ? side(this.H(i, j), this.H(i + 1, j), vol[e] && vol[e - NX]) : 0;
      const zx = z1 - ax[e] * h / 2, zy = z1 - ay[e] * h / 2, L = (t, z) => this.look(t, z); Ec[e] = L(this.Eb, zc[e]); Qc[e] = L(this.Qb, zc[e]); pc[e] = L(this.P, zc[e]); hc[e] = Ec[e] - g * zc[e]; Ex[e] = L(this.Eb, zx); Qx[e] = L(this.Qb, zx); Ey[e] = L(this.Eb, zy); Qy[e] = L(this.Qb, zy); Ez[e] = L(this.Eb, z0); Qz[e] = L(this.Qb, z0);
      if (ax[e]) iMu[e] = 1 / (rho[k] * ax[e] * h * dx * dy); if (ay[e]) iMv[e] = 1 / (rho[k] * ay[e] * h * dx * dy); if (az[e]) { iMw[e] = 1 / (rf[k] * az[e] * dw[k] * dx * dy); bw[e] = clamp((z0 - zc[e - NXY]) / (zc[e] - zc[e - NXY]), 0, 1); } }
    for (const n of 'ax ay az M iM iMu iMv iMw hc Ec Qc pc zc Ex Ey Ez Qx Qy Qz bw da'.split(' ')) wrap(V(n));
    // which points a reconstruction may use, as in moist-air.js; only sides near the ground or the top go on a list
    const lev = e => Math.floor(e / NXY) - 3, floorAt = e => { const k = lev(e), r = e - (k + 3) * NXY, j = Math.floor(r / NX) - 3, i = r % NX - 3; return kf[((j % ny) + ny) % ny * nx + ((i % nx) + nx) % nx]; };
    const okS = e => vol[e] > 0, okU = e => ax[e] > 0, okV = e => ay[e] > 0, okW = e => { const k = lev(e); return az[e] > 0 || k === nz || k === floorAt(e); }, nU = e => ax[e] > 0 || vol[e] > 0 || vol[e - 1] > 0, nV = e => ay[e] > 0 || vol[e] > 0 || vol[e - NX] > 0;
    const st = [1, NX, NXY], open = [ax, ay, az], kinds = [[okS, null, 0, nz - 1], [okU, nU, 1, nz - 1], [okV, nV, NX, nz - 1], [okW, null, NXY, nz]];
    // all lists are made first and stored last: storing can make the engine's memory grow, and every view of it from before then reads as empty
    const later = [], keep = (put, L) => later.push([put, L]);
    kinds.forEach(([ok, near, own, last], n) => { for (let d = 0; d < 3; d++) { const s = st[d], L = []; const inside = e => { const k = lev(e); return k >= 0 && k <= last; }; if (ny > 1 || d !== 1 && n !== 2) for (let k = d === 2 ? 1 : 0; k <= last; k++) for (let j = 0; j < ny + (d === 1); j++) for (let i = 0; i < nx + (d === 0); i++) { const e = this.c(i, j, k); if (!(open[d][e] || own && open[d][e - own])) continue;
        const y = p => inside(e + p * s) && ok(e + p * s), w = p => inside(e + p * s) && near(e + p * s), q = y(-1) && y(0) ? y(-2) && y(1) ? y(-3) && y(2) ? 5 : 3 : 1 : near && w(-1) && w(0) ? 1 : y(-1) ? 2 : 4; if (q !== 5) L.push(e, q); }
      keep(() => x.list(3 * n + d, L.length / 2), L); } });
    [[ax, nU], [ay, nV]].forEach(([a, near], n) => { const L = []; if (n && ny === 1) { keep(() => x.pockets(n, 0), L); return; } for (let k = nz - 1; k >= 0; k--) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const e = this.c(i, j, k); if (!this.view(x.arr(NAMES.indexOf(n ? 'ay' : 'ax')), this.N)[e] && near(e)) L.push(e); } keep(() => x.pockets(n, L.length), L); });
    // slivers: join cells upward until the group holds at least half a cell of air
    ['vol', 'ax', 'ay', 'az'].forEach((name, n) => { const a = V(name), L = []; if (n !== 2 || ny > 1) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let k = 0; while (k < nz && !a[this.c(i, j, k)]) k++; let s = 0, q = 0; while (k + q < nz && a[this.c(i, j, k + q)] && s < .5) { s += a[this.c(i, j, k + q)]; q++; } if (q > 1) L.push(this.c(i, j, k), q); } keep(() => x.groups(n, L.length / 2), L); });
    for (const [put, L] of later) { const p = put(); new Int32Array(x.memory.buffer, p, L.length).set(L); }
  }
  /* Edges: near the sides and the top the air is drawn back to what it is far away (Klemp & Lilly 1978), so that waves leave. Numerical, not physics; budget() counts what it adds or takes. */
  makeSponge(s) { this.edges = 0; if (!s) return; this.edges = 1; const { nx, ny, nz, dx, dy, zf } = this, side = s.side || 0, deep = s.top || 0, rate = 1 / (s.time || 60), up = 1 / (s.topTime || s.time || 60), ease = x => Math.sin(Math.PI / 2 * clamp(x, 0, 1)) ** 2;
    const f = (x, y, z) => { const e = Math.min(x, this.width - x, ny > 1 ? Math.min(y, this.depth - y) : Infinity); return Math.max(side && e < side ? ease(1 - e / side) * rate : 0, deep && z > this.top - deep ? ease((z - this.top + deep) / deep) * up : 0); };
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const e = this.c(i, j, k), x = i * dx, y = j * dy, z = zf[k], m = (zf[k] + zf[k + 1]) / 2; this.f.rs[e] = f(x + dx / 2, y + dy / 2, m); this.f.ru[e] = f(x, y + dy / 2, m); this.f.rv[e] = f(x + dx / 2, y, m); this.f.rw[e] = f(x + dx / 2, y + dy / 2, z); } }
  /* land: a name in LAND, or (x, y, height) => name or { albedo, moisture, emissivity, z0, inertia, water: true }. day: { lat, date, hour, deep: warmth of the deep soil in K (else the air's at that height) } */
  makeLand(land, day) { const { nx, ny, m } = this; this.day = day ? { lat: 47, date: 172, hour: 6, every: 300, ...day } : null; this.sunAt = null; this.lit = -1e9;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, z = m.ground[o]; let l = typeof land === 'function' ? land((i + .5) * this.dx, (j + .5) * this.dy, z) : land || 'grass'; if (typeof l === 'string') { const r = LAND[l]; if (!r) throw new Error('Unknown kind of ground: ' + l); l = { albedo: r[0], moisture: r[1], emissivity: r[2], z0: r[3], inertia: r[4] }; } if (l.water) l = { albedo: .08, moisture: 1, emissivity: .98, z0: 1e-4, inertia: .06, ...l };
      m.albedo[o] = l.albedo; m.moisture[o] = l.moisture; m.emissivity[o] = l.emissivity; m.z0[o] = l.z0; m.soilHeat[o] = 5.9114e7 * l.inertia; m.kind[o] = l.water ? 1 : 0; const p = this.look(this.P, z), s = this.airAt(z, p, this.th); m.ps[o] = p; const T = l.T ?? s.T; for (const n of ['Tg', 's1', 's2', 's3', 's4', 's5', 'deep']) m[n][o] = T; if (day && day.deep) m.deep[o] = typeof day.deep === 'function' ? day.deep(z) : day.deep; if (day && day.snow) m.pack[o] = typeof day.snow === 'function' ? day.snow(z) : day.snow; m.ust[o] = .1; m.sky[o] = 1; } }
  start() { const { nz, f, zf } = this; for (let k = 0; k < nz; k++) { const v = this.windAt((zf[k] + zf[k + 1]) / 2); this.far[0][k] = v[0]; this.far[1][k] = this.ny > 1 ? v[1] : 0; } for (let k = 0; k < nz; k++) for (let e = (k + 3) * this.NXY, q = e + this.NXY; e < q; e++) { if (f.ax[e]) f.u[e] = this.far[0][k]; if (f.ay[e]) f.v[e] = this.far[1][k]; }
    this.x.setA0(); this.settle(); }
  settle() { this.x.wrapAll(); this.x.project(0, this.o.long ? 1e-10 : 1e-6, this.o.long ? 60 : 15); this.x.moist(8); this.x.look(); this.led.fill(0); this.first = this.totals(); }
  /* Set the starting air. f(x, y, z, p, background) returns any of { T, q, r, i, s, u, v, w }: q is vapor + cloud water, r rain, i cloud ice, s snow. background is { T, q, ql } */
  fill(fn) { const { nx, ny, nz, f, dx, dy, zf, th } = this;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const e = this.c(i, j, k); if (!f.vol[e]) continue; const p = f.pc[e], z = f.zc[e], x = (i + .5) * dx, y = (j + .5) * dy, m = (zf[k] + zf[k + 1]) / 2; th.solve(f.hc[e], f.Qc[e], p); const b = { T: th.T, q: f.Qc[e], ql: th.ql }, s = fn(x, y, z, p, b) || {};
      if (s.T !== undefined || s.q !== undefined || s.r || s.i || s.s) { const T = s.T ?? b.T, q = s.q ?? b.q, r = s.r || 0, c = (s.i || 0) + (s.s || 0), t = T - th.T0; f.E[e] = this.enthalpy(T, q, r, c, p) + th.g * z - f.Ec[e]; f.Q[e] = q - f.Qc[e]; f.R[e] = r; f.I[e] = s.i || 0; f.S[e] = s.s || 0; f.T[e] = T; }
      if (f.ax[e]) { const v = fn(i * dx, y, m, p, b); if (v && v.u !== undefined) f.u[e] = v.u; } if (f.ay[e]) { const v = fn(x, j * dy, m, p, b); if (v && v.v !== undefined) f.v[e] = v.v; } if (f.az[e]) { const v = fn(x, y, zf[k], p, b); if (v && v.w !== undefined) f.w[e] = v.w; } }
    this.settle(); return this; }
  enthalpy(T, q, r, s, p) { const t = this.th, d = T - t.T0, dry = 1 - q - r - s, e = t.es(T), qv = Math.min(q, dry * t.eps * e / (p - e)); return (dry * t.cpd + (q + r) * t.cl + s * ICE.ci) * d + qv * t.L(T) - s * ICE.Lf; }

  /* A slice (ny = 1) may stand at any angle: day.turn is its direction in radians, from east toward south. Its land goes on unchanged to both sides, so only the part of the Sun's direction along the slice makes slopes bright and shadows long */
  sunNow() { const d = this.day; return d ? sun(d.lat, d.date, d.hour + this.time / 3600) : null; }
  safeStep() { return Math.min(this.cfl / this.x.fastest(), this.o.maxStep || 30); }
  step(dt) { dt = dt || this.safeStep(); if (this.day && this.time - this.lit >= this.day.every - 1e-6) { const s = this.sunNow(), r = this.day.turn || 0, one = this.ny === 1; this.x.radiate(one ? s.x * Math.cos(r) + s.y * Math.sin(r) : s.x, one ? 0 : s.y, s.z, s.z > 0 && !this.day.dark ? s.solar : 0); this.lit = this.time; } this.x.step(dt, this.tol, this.rounds, this.edges); this.time += dt; this.steps++; return dt; }
  run(seconds, limit = Infinity) { const end = this.time + seconds; let n = 0; while (end - this.time > 1e-6 && n++ < limit) { const d = this.safeStep(), l = end - this.time; this.step(l < d ? l : l < 2 * d ? l / 2 : d); if (!isFinite(this.f.u[this.c(1, 0, this.nz - 2)] + this.x.fastest())) throw new Error('The air blew up: the numbers are no longer finite'); } return this; }

  /* ---------- reading it ---------- */
  /* A field at the middle of each cell, nx * ny * nz numbers, x fastest: T, p, qv, ql, R (rain), I (ice), S (snow), u, v, w, B, vol */
  field(n) { const { nx, ny, nz, f } = this, o = new Float32Array(nx * ny * nz), s = n === 'u' ? 1 : n === 'v' ? this.NX : n === 'w' ? this.NXY : 0, op = { u: f.ax, v: f.ay, w: f.az }[n], a = n === 'p' ? f.pc : f[n]; let q = 0; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0, e = this.c(0, j, k); i < nx; i++, e++, q++) { if (!f.vol[e]) continue; o[q] = n === 'qv' ? f.Qc[e] + f.Q[e] - f.ql[e] : s ? (a[e] * (op[e] > 0) + a[e + s] * (op[e + s] > 0)) / Math.max(1, (op[e] > 0) + (op[e + s] > 0)) : a[e]; } return o; }
  /* A map of the ground, nx * ny: snow, rain (mm since the start), pack (snow lying, mm of water), pour, pourSnow (mm an hour now), Tg, sun, heat (W/m2 coming down), SH, LH, melt, ground, lit */
  map(n) { return Float32Array.from(this.m[n]); }
  at(x, y, z) { const i = clamp(Math.floor(x / this.dx), 0, this.nx - 1), j = clamp(Math.floor(y / this.dy), 0, this.ny - 1); let k = 0; while (k < this.nz - 1 && this.zf[k + 1] <= z) k++; const e = this.c(i, j, k), f = this.f, o = j * this.nx + i; if (!f.vol[e]) return null; const q = f.Qc[e] + f.Q[e], qv = q - f.ql[e], mid = (n, s, a) => (f[n][e] * (a[e] > 0) + f[n][e + s] * (a[e + s] > 0)) / Math.max(1, (a[e] > 0) + (a[e + s] > 0));
    return { T: f.T[e], p: f.pc[e], qv, ql: f.ql[e], rain: f.R[e], ice: f.I[e], snow: f.S[e], u: mid('u', 1, f.ax), v: mid('v', this.NX, f.ay), w: mid('w', this.NXY, f.az), RH: qv / this.th.qsat(f.T[e], f.pc[e], q + f.R[e] + f.I[e] + f.S[e]), ground: this.m.ground[o], Tg: this.m.Tg[o], pack: this.m.pack[o] }; }
  totals() { const t = n => this.x.total(n); return { water: t(0), cloud: t(1), rain: t(2), ice: t(3), snow: t(4), energy: t(5), wind: t(6), mass: t(7) }; }
  /* Where every kilogram and joule went since the start. waterError and energyError should be rounding */
  budget() { const t = this.totals(), f = this.first, l = this.led; return { ...t, work: l[0], waterIn: l[2], energyIn: l[1], rainOut: l[4], snowOut: l[5], fallEnergyOut: l[6], sun: l[9], groundHeat: l[10], evaporated: l[11], evaporatedEnergy: l[12], drag: l[13], leakEnergy: l[7], leakWater: l[8], waterError: t.water - f.water - l[2] - l[8] + l[4] + l[5] - l[11], energyError: t.energy - f.energy - l[1] - l[7] + l[0] + l[6] - l[9] - l[10] - l[12] }; }
  save() { const p = a => Array.from(a, v => +v.toPrecision(8)), s = { format: 'moist-air-3d', version: 1, time: this.time, lit: this.lit, f: {}, m: {} }; for (const n of ['u', 'v', 'w', 'E', 'Q', 'R', 'I', 'S', 'phi', 'T', 'rad']) s.f[n] = p(this.f[n]); for (const n of MAPS) s.m[n] = p(this.m[n]); return s; }
  /* Put saved numbers back into an engine made with the same options */
  restore(s) { if (!s || s.format !== 'moist-air-3d') throw new Error('Not saved 3D air'); if (s.f.u.length !== this.N) throw new Error('The saved air has another grid'); for (const n in s.f) this.f[n].set(s.f[n]); for (const n in s.m) this.m[n].set(s.m[n]); this.time = s.time; this.lit = s.lit; this.x.moist(8); this.x.look(); this.led.fill(0); this.first = this.totals(); return this; }
}
/* A piece of land for the air: heights at nx * ny corners, cell dx, middle at (x, y) of the source. source: anything with heightAt(x, y) (a saved mountain through Mountain.terrain), or a land of solver 89 ({ nx, ny, cell, ground }).
   Each height is the mean over a cell, so that sharp points do not alias. rim: meters at the edges over which the land eases to one level, as the sides repeat. Heights count from the lowest point. */
function landFor(src, o) { const { nx, ny, dx } = o, n = 4, rim = o.rim ?? 0, L = src.ground && src.cell ? (x, y) => { const u = clamp(x / src.cell, 0, src.nx - 1.001), v = clamp(y / src.cell, 0, src.ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, p = j * src.nx + i, g = src.ground; return (g[p] * (1 - a) + g[p + 1] * a) * (1 - b) + (g[p + src.nx] * (1 - a) + g[p + src.nx + 1] * a) * b; } : (x, y) => src.heightAt(x, y);
  const h = new Float64Array(nx * ny); let low = Infinity; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0; for (let q = 0; q < n; q++) for (let p = 0; p < n; p++) s += L(o.x + (i - nx / 2 + (p + .5) / n - .5) * dx, o.y + (j - ny / 2 + (q + .5) / n - .5) * dx); s /= n * n; h[j * nx + i] = s; if (s < low) low = s; }
  const e = (i, j) => Math.min(i, j, nx - i, ny - j) * dx; const level = o.level ?? low; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const s = clamp(rim ? e(i, j) / rim : 1, 0, 1), w = s * s * (3 - 2 * s); h[j * nx + i] = Math.max(0, (level + (h[j * nx + i] - level) * w) - low); }
  return { ground: h, low }; }
// Layers that start thin at the ground and grow by a steady share: dz of layer k, n layers up to a height of top
function layers(n, thin, top) { let a = 1, b = 1.5; const sum = r => { let s = 0, d = thin; for (let k = 0; k < n; k++) { s += d; d *= r; } return s; }; if (thin * n >= top) return Array(n).fill(top / n); for (let i = 0; i < 60; i++) { const r = (a + b) / 2; if (sum(r) > top) b = r; else a = r; } return Array.from({ length: n }, (_, k) => thin * a ** k); }
Object.assign(Air3D, { ICE, LAND, WSM5, sun, landFor, layers, gamma });
if (node) module.exports = Air3D; else root.Air3D = Air3D;
})(typeof self !== 'undefined' ? self : this);
