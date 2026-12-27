/* cut.js: reads the air along a line. Nothing is solved here: a cut only looks at the air that air3d.js has solved. Works in a Web Worker and in Node.
   Also holds how much light the water meets, for worker.js. */
(function (root) {
'use strict';
const P = Math.PI;
/* How much light water meets, per meter, from the sizes the ice scheme itself assumes: droplets 3e8 to the cubic meter, ice crystals by their number, rain and snow by their spread of sizes. Things much larger than light's waves block twice their shadow. All in kg of water to the cubic meter of air */
const drops = l => l > 1e-7 ? 2 * P * Math.pow(3 * l / (4 * P * 1000 * 3e8), 2 / 3) * 3e8 : 0;
const ice = c => { if (!(c > 1e-8)) return 0; const n = Math.min(Math.max(5.38e7 * Math.pow(c, .75), 1e3), 1e6); return 2 * n * P / 4 * 141.6 * c / n; };
const rain = r => r > 1e-7 ? P * 8e6 * Math.pow(r / (P * 1000 * 8e6), .75) : 0;
const snow = (s, T) => { if (!(s > 1e-7)) return 0; const n = 2e6 * Math.max(1, Math.min(Math.exp(.12 * (273.15 - T)), 5e4)); return P * n * Math.pow(s / (P * 100 * n), .75); };
/* What a cut holds at each place: warmth in C, relative humidity over water in %, light met per meter by droplets, ice, rain and snow, then the wind in m/s: along the line, up, and through the cut (away from you when the line runs left to right) */
const PARTS = ['T', 'RH', 'drops', 'ice', 'rain', 'snow', 'along', 'up', 'through'], K = PARTS.length;
/* line [ax, ay, bx, by] in m from the middle of the box, x east, y south. n places along it, both ends included, and every layer of the air.
   slice: { x0 } when a is a 2D slice whose own x starts x0 m before the start of the line; its wind is then already along the line.
   Between cells: straight lines between the middles of the cells that are open air. Inside rock: NaN. Returns { n, nz, z: height of the middle of each layer, air: n * nz * PARTS, ground: n * [warmth C, snow lying mm, rain mm, snow mm] } */
function cut(a, line, n, slice) {
  const { nx, ny, nz, f, m, th } = a, [ax, ay, bx, by] = line, L = Math.hypot(bx - ax, by - ay) || 1, ux = slice ? 1 : (bx - ax) / L, uy = slice ? 0 : (by - ay) / L, air = new Float32Array(n * nz * K).fill(NaN), ground = new Float32Array(n * 4), z = Float32Array.from({ length: nz }, (_, k) => (a.zf[k] + a.zf[k + 1]) / 2), NX = a.NX, NXY = a.NXY, one = new Float64Array(K);
  const put = e => { const T = f.T[e], rho = f.pc[e] / (287.04 * T), q = f.Qc[e] + f.Q[e], l = f.ql[e], x0 = f.ax[e] > 0, x1 = f.ax[e + 1] > 0, y0 = f.ay[e] > 0, y1 = f.ay[e + NX] > 0, z0 = f.az[e] > 0, z1 = f.az[e + NXY] > 0, u = (f.u[e] * x0 + f.u[e + 1] * x1) / Math.max(1, x0 + x1), v = ny > 1 ? (f.v[e] * y0 + f.v[e + NX] * y1) / Math.max(1, y0 + y1) : 0;
    one[0] = T - 273.15; one[1] = 100 * (q - l) / th.qsat(T, f.pc[e], q + f.R[e] + f.I[e] + f.S[e]); one[2] = drops(l * rho); one[3] = ice(f.I[e] * rho); one[4] = rain(f.R[e] * rho); one[5] = snow(f.S[e] * rho, T); one[6] = u * ux + v * uy; one[7] = (f.w[e] * z0 + f.w[e + NXY] * z1) / Math.max(1, z0 + z1); one[8] = slice ? 0 : u * uy - v * ux; };
  for (let s = 0; s < n; s++) { const t = n > 1 ? s / (n - 1) : 0, X = (slice ? slice.x0 + t * L : ax + t * (bx - ax) + a.width / 2) / a.dx - .5, Y = slice || ny === 1 ? 0 : (ay + t * (by - ay) + a.depth / 2) / a.dy - .5, i0 = Math.min(nx - 1, Math.max(0, Math.floor(X))), j0 = Math.min(ny - 1, Math.max(0, Math.floor(Y))), i1 = Math.min(nx - 1, i0 + 1), j1 = Math.min(ny - 1, j0 + 1), p = Math.min(1, Math.max(0, X - i0)), q = Math.min(1, Math.max(0, Y - j0)), at = [[i0, j0, (1 - p) * (1 - q)], [i1, j0, p * (1 - q)], [i0, j1, (1 - p) * q], [i1, j1, p * q]].filter(c => c[2] > 1e-9);
    for (const [i, j, w] of at) { const o = j * nx + i; ground[4 * s] += w * (m.Tg[o] - 273.15); ground[4 * s + 1] += w * m.pack[o]; ground[4 * s + 2] += w * m.rain[o]; ground[4 * s + 3] += w * m.snow[o]; }
    for (let k = 0; k < nz; k++) { let W = 0; const b = (k * n + s) * K; for (const [i, j, w] of at) { const e = a.c(i, j, k); if (!(f.vol[e] > 0)) continue; put(e); if (!W) for (let c = 0; c < K; c++) air[b + c] = 0; W += w; for (let c = 0; c < K; c++) air[b + c] += w * one[c]; } if (W) for (let c = 0; c < K; c++) air[b + c] /= W; } }
  return { n, nz, z, air, ground, length: L };
}
/* Where a 2D slice goes for a line: along the whole chord of the box through the line, and pad m of flat ground beyond each side. ground(x, y): height in m, from the middle of the box; W: width of the box; n cells.
   Returns { dx, ground: heights at the n corners, x0: m from the start of the slice to the start of the line, turn: direction of the slice, radians from east toward south, edge: [first, last] cell inside the box } */
function slice(line, W, n, pad, ground) { const [ax, ay, bx, by] = line, L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L; let t0 = -Infinity, t1 = Infinity; for (const [p, u] of [[ax, ux], [ay, uy]]) if (Math.abs(u) > 1e-9) { const a = (-W / 2 - p) / u, b = (W / 2 - p) / u; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
  const start = t0 - pad, dx = (t1 - t0 + 2 * pad) / n, h = Float64Array.from({ length: n }, (_, i) => { let s = 0; for (let q = 0; q < 4; q++) { const t = start + (i + (q + .5) / 4 - .5) * dx, x = ax + ux * t, y = ay + uy * t; s += Math.abs(x) < W / 2 && Math.abs(y) < W / 2 ? ground(x, y) : 0; } return Math.max(0, s / 4); });
  return { dx, ground: h, x0: -start, turn: Math.atan2(uy, ux), edge: [Math.ceil(pad / dx), Math.floor((pad + t1 - t0) / dx) - 1] }; }
const api = { cut, slice, PARTS, drops, ice, rain, snow }; if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CUT = api;
})(typeof self !== 'undefined' ? self : this);
