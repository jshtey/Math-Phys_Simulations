/* node tests/compare-methods.js     The same double pendulum (two rods of 1 m, 1 kg each, let go level) for 60 s by different methods. */
'use strict';
const { Machine } = require('../machine-solver.js'), { ODE, Chain } = require('./others.js'), { hypot, sqrt, max, abs, PI } = Math, g = 9.81;
const nodes = [{ x: 0, y: 0, fixed: 1 }, { x: 1, y: 0, m: 1 }, { x: 2, y: 0, m: 1 }], rods = { nodes, parts: [{ t: 'bar', a: 0, b: 1 }, { t: 'bar', a: 1, b: 2 }] }, soft = k => ({ nodes, parts: [{ t: 'spring', a: 0, b: 1, k }, { t: 'spring', a: 1, b: 2, k }] });
const ref = (() => { const c = new Chain(2, 2); c.y.set([PI / 2, PI / 2]); let left = 5; while (left > 1e-13) left -= c.step(left, 1e-13); return c.points([]); })(), away = y => max(hypot(y[2] - ref[2], y[3] + ref[3]), hypot(y[4] - ref[4], y[5] + ref[5]));
const E = y => (y[8] ** 2 + y[9] ** 2 + y[10] ** 2 + y[11] ** 2) / 2 + g * (y[3] + y[5]), D = y => max(abs(hypot(y[2], y[3]) - 1), abs(hypot(y[4] - y[2], y[5] - y[3]) - 1)), rows = [];
const run = (name, go, at) => { let e = 0, d = 0, a5; const t = performance.now(); for (let i = 1; i <= 600; i++) { go(.1); const y = at(); if (i === 50) a5 = away(y); e = max(e, abs(E(y))); d = max(d, D(y)); if (!Number.isFinite(e)) break; } rows.push({ method: name, 'off after 5 s (m)': a5?.toExponential(1), 'energy error in 60 s (J)': e.toExponential(1), 'rod length error (m)': d.toExponential(1), ms: Math.round(performance.now() - t) }); };
const mine = (name, spec, o) => { const m = new Machine(spec, o); run(name, dt => m.advance(dt), () => m.y); };
mine('multipliers + projection, RK5(4), tol 1e-8  (chosen)', rods, {});
mine('multipliers, no drift correction, tol 1e-8', rods, { project: false });
mine('multipliers + Baumgarte 10/s, tol 1e-8', rods, { project: false, baumgarte: 10 });
mine('multipliers + Baumgarte 100/s, tol 1e-8', rods, { project: false, baumgarte: 100 });
for (const k of [1e4, 1e6]) mine(`stiff springs for rods, k = ${k.toExponential(0)} N/m, tol 1e-8`, soft(k), { hmax: .02 });
{ // RATTLE (Andersen 1983): leapfrog with the rods solved each step, by iteration
  for (const h of [1e-3, 1e-4]) { const y = new Float64Array(12); y.set([0, 0, 1, 0, 2, 0]); const pairs = [[0, 1], [1, 2]], w = [0, 1, 1];
    run(`RATTLE, fixed step ${h} s`, dt => { for (let n = Math.round(dt / h); n--;) { const o = y.slice(0, 6); for (const i of [1, 2]) { y[7 + 2 * i] -= g * h / 2; y[2 * i] += h * y[6 + 2 * i]; y[2 * i + 1] += h * y[7 + 2 * i]; }
      for (let k = 0, bad = 1; k < 200 && bad > 1e-13; k++) { bad = 0; for (const [a, b] of pairs) { const x = y[2 * b] - y[2 * a], z = y[2 * b + 1] - y[2 * a + 1], c = x * x + z * z - 1; bad = max(bad, abs(c)); const p = o[2 * b] - o[2 * a], q = o[2 * b + 1] - o[2 * a + 1], G = c / (2 * (w[a] + w[b]) * (x * p + z * q)); for (const [i, s] of [[a, 1], [b, -1]]) { const f = s * w[i] * G; y[2 * i] += f * p; y[2 * i + 1] += f * q; y[6 + 2 * i] += f * p / h; y[7 + 2 * i] += f * q / h; } } }
      for (const i of [1, 2]) y[7 + 2 * i] -= g * h / 2;
      for (let k = 0, bad = 1; k < 200 && bad > 1e-13; k++) { bad = 0; for (const [a, b] of pairs) { const x = y[2 * b] - y[2 * a], z = y[2 * b + 1] - y[2 * a + 1], c = x * (y[6 + 2 * b] - y[6 + 2 * a]) + z * (y[7 + 2 * b] - y[7 + 2 * a]); bad = max(bad, abs(c)); const G = c / (w[a] + w[b]); for (const [i, s] of [[a, 1], [b, -1]]) { y[6 + 2 * i] += s * w[i] * G * x; y[7 + 2 * i] += s * w[i] * G * z; } } } } }, () => y); } }
{ const c = new Chain(2, 2); c.y.set([PI / 2, PI / 2]); const y = new Float64Array(12); const full = (th, w) => { let X = 0, Y = 0, U = 0, V = 0; for (const i of [0, 1]) { X += Math.sin(th[i]); Y -= Math.cos(th[i]); U += w[i] * Math.cos(th[i]); V += w[i] * Math.sin(th[i]); y.set([X, Y], 2 + 2 * i); y.set([U, V], 8 + 2 * i); } return y; };
  run('independent angles, entry 9 itself, tol 1e-8 (chains only)', dt => c.advance(dt), () => full(c.y.slice(0, 2), c.y.slice(2)));
  const q = new Chain(2, 2); let Y = [PI / 2, PI / 2, 0, 0], t = 0; run('the same angles stepped by entry 1, rtol 1e-8', dt => { const r = ODE.integrate({ n: 4, f: (x, a, F) => q.rhs(a, F), system: true }, t, Y, t + dt, { rtol: 1e-8, hmax: .02 }); Y = r.Y; t += dt; }, () => full(Y.slice(0, 2), Y.slice(2))); }
console.table(rows);
