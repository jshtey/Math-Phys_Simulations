// node tests/run.js [name]   Checks the engine against exact solutions. Every line prints the measured error.
const M = require('../mountain.js'), { run } = require('./valley.js');
let bad = 0; const ok = (name, value, limit, note = '') => { const good = Math.abs(value) <= limit; if (!good) bad++; console.log((good ? 'ok   ' : 'FAIL ') + name + ': ' + value.toPrecision(3) + ' (limit ' + limit + ') ' + note); };
const only = process.argv[2], test = (n, f) => { if (!only || only === n) f(); };
const top = a => a.reduce((p, q) => Math.max(p, q), 0), sum = a => a.reduce((p, q) => p + q, 0);
const maxAbs = (n, f) => { let e = 0; for (let i = 0; i < n; i++) e = Math.max(e, Math.abs(f(i))); return e; };

// A single river of `len` cells, using the engine's own river step on a hand-made drainage
function chain(len, dx, area, uplift, K) {
  const n = Math.ceil(Math.sqrt(len + 1)), N = n * n, m = Object.create(M.prototype);
  Object.assign(m, { n, z: new Float32Array(N), ice: new Float32Array(N), flow: new Float32Array(N), soft: new Float32Array(N).fill(1), water: new Float32Array(N), pattern: new Float32Array(N).fill(1), cut: new Float32Array(N), hardness: 1, uplift, c: Object.assign({}, M.constants, { K }), books: { uplift: 0, river: 0 } });
  const order = Int32Array.from({ length: len + 1 }, (_, i) => i), to = order.map(i => Math.max(0, i - 1));
  for (let i = 0; i <= len; i++) m.flow[i] = area(i * dx); m.router = { order, to, dist: new Float32Array(N).fill(dx) }; return m; }

test('steady', () => {             // z(x) = (U / K sqrt(h)) ln(L / (L - x)) for a basin area h (L - x)^2 (Hack's law with exponent 2)
  const L = 40000, h = 0.3, U = 0.5, K = 2e-6, xEnd = 36000, err = [];
  for (const len of [180, 360, 720]) { const dx = xEnd / len, m = chain(len, dx, x => h * (L - x) ** 2, U, K); for (let t = 0; t < 4000; t++) m.rivers(20000);
    err.push(maxAbs(len + 1, i => m.z[i] - U * 1e-3 / (K * Math.sqrt(h)) * Math.log(L / (L - i * dx))) / m.z[len]); }
  ok('steady river profile against the exact curve, 50 m cells, worst error over relief', err[2], 0.01, 'at 200, 100, 50 m: ' + err.map(e => (100 * e).toFixed(2) + '%').join(', '));
  ok('error halves when cells halve (ratio - 2)', err[1] / err[2] - 2, 0.15); });

test('wave', () => {               // constant flow: the profile is z = U min(t, x / c), c = K sqrt(Q): a corner that walks upstream
  const c = 0.02, K = 1e-6, Q = (c / K) ** 2, dx = 50, m = chain(800, dx, () => Q, 1, K), dt = 250; for (let t = 0; t < 1e6; t += dt) m.rivers(dt);
  ok('river still adjusting, after 1 million years, worst error over relief', maxAbs(801, i => m.z[i] - 1e-3 * Math.min(1e6, i * dx / c)) / 1000, 0.05, 'the corner is smeared; away from it the error is ' + (maxAbs(200, i => m.z[i] - 1e-3 * i * dx / c) / 1000).toExponential(1)); });

test('map', () => {                // on the whole map at rest, every river cell must have slope = U / (K sqrt(Q))
  const n = 96, m = new M({ n, cell: 500, seed: 5, uplift: 0.3, temp: 40, flatRain: true, patches: 0, constants: { Kd: 0, Sc: 1e9 } }); for (let t = 0; t < 3000; t++) m.step(20000); m.drain();
  const e = []; for (let i = 0; i < n * n; i++) { const r = m.router.to[i]; if (r === i || m.pattern[i] < 0.05) continue; const s = (m.z[i] - m.z[r]) / m.router.dist[i], x = 3e-4 * m.pattern[i] / (m.c.K * Math.sqrt(m.flow[i])); e.push(Math.abs(s / x - 1)); } e.sort((a, b) => a - b);
  ok('slope of every river cell on a settled map against U = K sqrt(Q) S, middle error', e[e.length >> 1], 0.01, '95% of cells within ' + (100 * e[Math.floor(e.length * 0.95)]).toFixed(2) + '%'); 
  let q = 0, p = 0; for (let i = 0; i < n * n; i++) { p += m.rainfall[i] * 250000; if (m.router.to[i] === i) q += m.flow[i]; } ok('water out over the edge against rain in', q / p - 1, 1e-4); });

test('rain', () => {               // Smith & Barstad's formula written out wave by wave with complex numbers (m = i|m| where the air cannot make waves), against the engine's fast way
  const w = 32, N = 2 * w, d = 3000, c = M.constants, h = new Float32Array(w * w); for (let i = 0; i < w * w; i++) h[i] = 1500 * Math.exp(-((((i % w) - 11) * d / 9000) ** 2) - (((i / w | 0) - 13) * d / 14000) ** 2);
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], inv = a => { const q = a[0] ** 2 + a[1] ** 2; return [a[0] / q, -a[1] / q]; };
  for (const from of [270, 210]) { const U = -Math.sin(from * Math.PI / 180) * c.wind, V = Math.cos(from * Math.PI / 180) * c.wind, out = new Float64Array(w * w), got = M.stormRain(h, w, d, from); let e = 0;
    for (let b = -w; b < w; b++) for (let a = -w; a < w; a++) { const k = 2 * Math.PI * a / N / d, l = 2 * Math.PI * b / N / d, s = U * k + V * l; if (Math.abs(s) < 1e-12) continue; let H = [0, 0];
      for (let i = 0; i < w * w; i++) { const p = -(k * (i % w) + l * (i / w | 0)) * d; H[0] += h[i] * Math.cos(p); H[1] += h[i] * Math.sin(p); }
      const q = (c.Nm ** 2 - s * s) / (s * s) * (k * k + l * l), m = q >= 0 ? [Math.sign(s) * Math.sqrt(q), 0] : [0, Math.sqrt(-q)], t = inv([1, s * c.tau]), P = mul(mul(mul(H, [0, c.Cw * s]), inv([1 + m[1] * c.Hw, -m[0] * c.Hw])), mul(t, t));
      for (let i = 0; i < w * w; i++) { const p = (k * (i % w) + l * (i / w | 0)) * d; out[i] += (P[0] * Math.cos(p) - P[1] * Math.sin(p)) * 3600 / N / N; } }
    for (let i = 0; i < w * w; i++) e = Math.max(e, Math.abs(out[i] - got[i])); ok('rain over a hill, wind from ' + from + ', against the formula summed wave by wave, mm/h', e, 1e-3, 'most rain ' + out.reduce((p, q) => Math.max(p, q), 0).toFixed(2) + ' mm/h'); } });

test('halfar', () => {             // Halfar (1983) as in Bueler et al. (2005) test B: a spreading dome of ice, no snow, no sliding
  const A = 1e-16, G = 0.4 * A * (910 * 9.81) ** 3, H0 = 3600, R0 = 750e3, t0 = (1 / 18 / G) * (7 / 4) ** 3 * R0 ** 4 / H0 ** 7;
  const H = (t, r) => { const s = t / t0; return H0 * s ** (-1 / 9) * Math.max(0, 1 - (r / R0 * s ** (-1 / 18)) ** (4 / 3)) ** (3 / 7); }, err = [];
  let last; for (const n of [41, 81]) { const L = 2e6, cell = L / (n - 1), g = new M.Ice(n, cell, { A: A, fs: 0, kc: 0 }), z = new Float32Array(n * n), h = new Float32Array(n * n), r = i => Math.hypot(i % n - (n - 1) / 2, (i / n | 0) - (n - 1) / 2) * cell;
    for (let i = 0; i < n * n; i++) h[i] = H(t0, r(i)); const v0 = sum(h); g.climate = () => {}; g.advance(z, h, 20000);
    let e = 0; for (let i = 0; i < n * n; i++) e += Math.abs(h[i] - H(t0 + 20000, r(i))); err.push(e / v0); const mid = (n * n - 1) / 2; last = { center: h[mid] / H(t0 + 20000, 0) - 1, vol: sum(h) / v0 - 1 }; }
  ok('Halfar dome after 20,000 years, 25 km cells: thickness at the center', last.center, 0.01, 't0 = ' + t0.toFixed(1) + ' years, published 422.45'); ok('Halfar dome: volume kept', last.vol, 1e-4);
  ok('Halfar dome: mean error over the whole dome', err[1], 0.03, 'at 50 and 25 km: ' + err.map(e => (100 * e).toFixed(2) + '%').join(', ')); });

test('settle', () => {             // the quick way to a steady glacier against stepping the same ice through true time
  const m = new M({ n: 128, cell: 500, seed: 4, temp: 4, rain: 1.5 }); for (let t = 0; t < 200; t++) m.step(10000);
  const a = m.ice.slice(), b = m.ice.slice(), live = m.ice.slice(), g = m.glacier; g.settle(m.z, a, m.rainfall, m.temp, 300, 10);
  for (let y = 0; y < 3000; y += 50) { g.climate(m.z, b, m.rainfall, m.temp); g.spans(b); g.walls(m.z); g.advance(m.z, b, 50); }
  const d = (p, q) => { let s = 0; for (let i = 0; i < p.length; i++) s += Math.abs(p[i] - q[i]); return s / sum(q); };
  ok('settled ice against 3,000 years of true time, total volume', sum(a) / sum(b) - 1, 0.05, 'cell by cell ' + (100 * d(a, b)).toFixed(1) + '%');
  ok('ice in use during a run against fully settled ice, total volume', sum(live) / sum(a) - 1, 0.15, 'cell by cell ' + (100 * d(live, a)).toFixed(1) + '%'); });

test('icebooks', () => {           // no ice from nowhere: change in ice = snow - melt, also with thick ice in hollows
  let worst = 0; for (const [shape, temp, seed] of [['belt', 7, 7], ['dome', 1, 3], ['block', 4, 21]]) { const m = new M({ n: 128, cell: 500, seed, shape, temp }); for (let t = 0; t < 180; t++) m.step(10000);
    const g = m.glacier, v = sum(m.ice); g.snow = g.melt = 0; g.settle(m.z, m.ice, m.rainfall, m.temp, 100, 10); worst = Math.max(worst, Math.abs(sum(m.ice) - v - g.snow + g.melt) / g.snow); }
  ok('ice gained against snow minus melt over 1,000 years, over the snow, worst of 3 ranges', worst, 1e-3); });

test('books', () => {              // rock risen = rock left + rock gone, with everything switched on
  let worst = 0; for (const [shape, temp] of [['belt', 6], ['block', 2], ['twin', 12], ['dome', 0]]) { const m = new M({ n: 96, cell: 667, seed: 9, shape, temp }); for (let t = 0; t < 300; t++) m.step(10000); const b = m.budget(); worst = Math.max(worst, Math.abs(b.gap));
    let cut = sum(m.cut) * 667 * 667 / 1e9; ok(shape + ': rock cut per spot adds up to the total by cause (creep aside)', cut / (b.river + b.slide + b.glacier) - 1, 1e-4);
    const steep = (() => { let s = 0; const n = 96; for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; s = Math.max(s, Math.abs(m.z[i] - m.z[i + 1]) / 667, Math.abs(m.z[i] - m.z[i + n + 1]) / 667 / Math.SQRT2); } return s; })(); ok(shape + ': steepest slope minus the limit', Math.max(0, steep - 0.7), 0.002); }
  ok('rock risen minus left minus gone, over risen, worst of 4 ranges', worst, 1e-4); });

test('creep', () => {              // a bump that spreads: z = A s0 / (s0 + 4 K t) exp(-r^2 / (s0 + 4 K t))
  const n = 101, cell = 10, m = new M({ n, cell, uplift: 0, temp: 40, bumps: 0, constants: { Kd: 0.01 } }), s0 = 150 ** 2, A = 50, r2 = i => ((i % n - 50) ** 2 + ((i / n | 0) - 50) ** 2) * 100;
  for (let i = 0; i < n * n; i++) m.z[i] = A * Math.exp(-r2(i) / s0); for (let t = 0; t < 100; t++) m.creep(5000);
  const s = s0 + 4 * 0.01 * 5e5; ok('hillslope creep against the exact spreading bump, worst error over height', maxAbs(n * n, i => m.z[i] - A * s0 / s * Math.exp(-r2(i) / s)) / A, 0.01); });

test('repeat', () => { const f = () => { const m = new M({ n: 64, cell: 1000, seed: 42, temp: 4 }); for (let t = 0; t < 60; t++) m.step(10000); return m; }, a = f(), b = f(); ok('same number, same range', maxAbs(4096, i => a.z[i] - b.z[i]), 0);
  const t = M.terrain(JSON.parse(JSON.stringify(a.save()))); ok('saved and opened again, meters', maxAbs(4096, i => t.z[i] - a.z[i]), 0.11); ok('heightAt between cells of the saved copy', t.heightAt(20300, 31700) - a.heightAt(20300, 31700), 0.11); });

test('valley', () => {             // see valley.js: river valleys, then 100,000 years of ice, with and without the drag of the valley walls
  const u = run(1000, 5, 100000, 4), v = run(0, 5, 100000, 4), t = r => r.before[0].toFixed(2) + ' to ' + r.after[0].toFixed(2) + ' at ' + r.after[1] + ' spots';
  ok('icy valleys turn rounder, by 0.25', u.after[0] - u.before[0] - 0.25, 0.1, t(u) + '; ice-free ones ' + u.dryBefore[0].toFixed(2) + ' to ' + u.dryAfter[0].toFixed(2)); ok('and hardly without wall drag', v.after[0] - v.before[0], 0.1, t(v)); });
if (bad) { console.log(bad + ' failed'); process.exit(1); }
