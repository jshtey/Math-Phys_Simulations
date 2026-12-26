/* One steady gas burner: node pool-run.js D Q* cells-across-D seconds nx nz. Prints one line of JSON: flame height, puffing rate, speed and temperature up the middle.
   The burner sits 0.23 cells off the grid's center, as no real one is centered. No noise is added anywhere. */
const FireGas = require('../gas.js'), F = require('../reaction.js');
const [D, Qs, res, tEnd, nx, nz] = process.argv.slice(2).map(Number), h = D / res, g = new FireGas({ nx, ny: nx, nz, h });
g.fuel = { soot: 0.02, rad: 0.33, Tign: 600, Tcrit: 1700, powderK: 0 };
const Q = 1100e3 * Math.pow(D, 2.5) * Qs, heat = 44.6e6, m = Q / heat, cx = (nx / 2 + 0.23) * h, pts = [], a = new Float64Array(16), hot = new Float64Array(16);
for (let i = 0; i < nx; i++) for (let j = 0; j < nx; j++) { const x = (i + 0.5) * h, y = (j + 0.5) * h; if (Math.hypot(x - cx, y - cx) < D / 2) pts.push([x, y]); }
const mm = m / pts.length; a[4] = mm * 0.8391; a[5] = mm * 0.1609; a[7] = mm * heat; a[8] = mm * F.h(4, 371); a[11] = mm / 0.1002; for (const p of pts) g.splat(p[0], p[1], h / 2, a);
const S8 = g.S[8].slice(); hot[8] = 0.2 * Q / pts.length; for (const p of pts) if (Math.hypot(p[0] - cx, p[1] - cx) < D / 4) g.splat(p[0], p[1], h, hot);
const began = Date.now(), mean0 = g.totals(), prof = new Float64Array(nz), T = new Float64Array(nz), w = new Float64Array(nz), t0 = 0.3 * tEnd; let lit = true, n = 0, last = 0; const trace = [];
while (g.time < tEnd) { if (lit && g.time > 1.2 * Math.sqrt(D)) { g.S[8].set(S8); lit = false; }
  const dt = Math.min(g.maxdt(), 0.02 * Math.sqrt(D)); g.step(dt); if (!isFinite(g.gap)) throw new Error('blew up at ' + g.time);
  const q = new Float64Array(nz); let c = 0; for (let k = 0; k < nz; k++) for (let i = 0; i < nx * nx; i++) q[k] += g.q[c++]; let s = 0, tot = 0, k = 0; for (const x of q) tot += x; while (k < nz && s + q[k] < 0.95 * tot) s += q[k++];
  const mid = nx >> 1; trace.push([g.time, g.w[g.V0 + mid + g.PX * mid + g.PXY * Math.round(res)], (k + (0.95 * tot - s) / (q[k] || 1)) * h, tot * h ** 3]);
  if (g.time > t0) { n += dt; for (k = 0; k < nz; k++) { prof[k] += q[k] * dt; T[k] += g.Tc[mid + nx * (mid + nx * k)] * dt; w[k] += g.w[g.V0 + mid + g.PX * mid + g.PXY * k] * dt; } }
  if (g.time > last + 0.25) { last = g.time; process.stderr.write(`D ${D} t ${g.time.toFixed(1)} of ${tEnd} steps ${g.steps} ${((Date.now() - began) / g.steps).toFixed(0)} ms\n`); } }
function peak(col) { const dt = 0.02 * Math.sqrt(D), x = []; let i = 0; for (let t = t0; t < tEnd - dt; t += dt) { while (trace[i + 1][0] < t) i++; const A = trace[i], B = trace[i + 1]; x.push(A[col] + (B[col] - A[col]) * (t - A[0]) / (B[0] - A[0])); }
  const L = x.length, M = x.reduce((p, q) => p + q) / L, out = [], sd = Math.sqrt(x.reduce((p, q) => p + (q - M) ** 2, 0) / L);
  for (let f = 0.2 / Math.sqrt(D); f < 6 / Math.sqrt(D); f += 0.02 / Math.sqrt(D)) { let c = 0, s = 0; x.forEach((v, q) => { const y = (v - M) * (1 - Math.cos(2 * Math.PI * q / L)); c += y * Math.cos(2 * Math.PI * f * q * dt); s += y * Math.sin(2 * Math.PI * f * q * dt); }); out.push([f, c * c + s * s]); }
  out.sort((p, q) => q[1] - p[1]); return { f: +out[0][0].toFixed(3), mean: +M.toFixed(4), sd: +sd.toFixed(4) }; }
let tot = 0, s = 0; for (const x of prof) tot += x; const H = {}; for (let k = 0; k < nz; k++) { s += prof[k] / tot; for (const f of [0.9, 0.95, 0.99]) if (!H[f] && s >= f) H[f] = +(((k + 1) - (s - f) / (prof[k] / tot)) * h).toFixed(3); }
const kW = Q / 1e3, line = [...w].map((x, k) => { const z = k * h, e = z / kW ** 0.4; return [+z.toFixed(3), +(x / n).toFixed(2), +(e < 0.08 ? 6.84 * Math.sqrt(z) : e < 0.2 ? 1.93 * kW ** 0.2 : 1.12 * kW ** (1 / 3) * z ** (-1 / 3)).toFixed(2), Math.round(T[k] / n)]; }).filter((_, k) => k % 4 === 2);
const end = g.totals(), net = i => mean0[i] + g.tally.in[i] - g.tally.out[i];
console.log(JSON.stringify({ D, Qs, kW: +kW.toFixed(2), res, h, steps: g.steps, puffW: peak(1), puffL: peak(2), expect: +(0.48 * Math.sqrt(9.81 / D)).toFixed(3), height: H, Heskestad: +(0.235 * kW ** 0.4 - 1.02 * D).toFixed(3), burned: +(peak(3).mean / Q).toFixed(3), 'z, w, w McCaffrey, T': line,
  balance: { C: (end[4] + end[1] * 12.011 / 44.01 + end[9]) / (net(4) + net(1) * 12.011 / 44.01 + net(9)) - 1, H: (end[5] + end[2] / (18.015 / 2.016)) / (net(5) + net(2) / (18.015 / 2.016)) - 1, N2: end[3] / net(3) - 1 }, gap: g.gapMean }));
