// The harmonics that the page plays: calculated ones against the formulas, and both in the wave solver.
const test = require('node:test'), assert = require('node:assert'), W = require('./modes.js'); require('../shapes.js'); require('../harmonics.js');
const make = k => { const o = W.SURFACES[k] || { equation: k }; return o.make ? o.make() : W.equationMesh(o.equation); }, done = {};
const all = k => { if (done[k]) return done[k]; const mesh = make(k), s = W.SurfaceSim(mesh), g = W.calculate(s, 25); let r; do r = g.next(); while (!r.done); return done[k] = { mesh, s, M: r.value.slice(0, 24) }; };
const shapes = ['sheet', 'drum', 'sphere', 'torus', 'hills', 'pretzel', 'sponge', '(x^2-1)^2 + y^2 + z^2 = 0.3'];

// Every exact frequency, in order, counting each as often as it occurs.
const exact = {
  sheet: () => { const o = []; for (let m = 1; m < 20; m++) for (let n = 1; n < 20; n++) o.push(Math.PI * Math.hypot(m / 3, n / 2)); return o; },
  drum: () => { const o = []; for (let m = 0; m < 16; m++) for (let n = 1; n < 7; n++) for (let c = 0; c < (m ? 2 : 1); c++) o.push(W.besselZero(m, n)); return o; },
  sphere: () => { const o = []; for (let l = 1; l < 9; l++) for (let m = -l; m <= l; m++) o.push(Math.sqrt(l * (l + 1))); return o; }
};
for (const k in exact) test(k + ': the first 24 calculated harmonics are the exact ones, none missing', t => {
  const { M, mesh } = all(k), want = exact[k]().map(v => v / (mesh.scale || 1)).sort((a, b) => a - b); let worst = 0;
  assert.equal(M.length, 24); M.forEach((q, i) => { worst = Math.max(worst, Math.abs(q.k / want[i] - 1)); });
  t.diagnostic(`frequencies off by at most ${(100 * worst).toFixed(3)}%`); assert.ok(worst < 0.003);
});
test('every calculated harmonic stands still in the wave solver', t => {
  for (const k of shapes) {
    const { s, M } = all(k); let worst = 0;
    for (const j of [0, 7, M.length - 1]) {
      s.damp = 0; s.reset(); s.add(M[j].f); const size = s.dot(M[j].f, M[j].f);
      for (const T of [0.3, 1.7, 6]) {   // swings of up to 6 radii of travel, so up to 15 periods
        while (s.time < T) s.step(); const a = s.dot(s.u, M[j].f) / size; let rest = 0; for (let i = 0; i < s.n; i++) rest += s.mass[i] * (s.u[i] - a * M[j].f[i]) ** 2;
        worst = Math.max(worst, Math.sqrt(rest / size), Math.abs(a - Math.cos(M[j].k * s.time)));
      }
    }
    t.diagnostic(`${k}: after 6 radii, off from cos(k t) times the shape by at most ${(100 * worst).toFixed(2)}%`); assert.ok(worst < 0.02, k);
  }
});
test('the formulas that the page offers fit the mesh, up to the highest choice', t => {
  for (const k in W.FORMULA) {
    const F = W.FORMULA[k], mesh = make(k), s = W.SurfaceSim(mesh); let worst = 0, off = 0; const top = F.range[0]();
    for (const m of [top[0], F.first[0], top[1]]) for (const n of new Set([...F.range[1](m), Math.min(F.first[1], F.range[1](m)[1])])) {
      const f = F.f(m, n, mesh), kk = F.k(m, n, mesh) ** 2, lap = s.lap(f, new Float64Array(s.n)), q = -s.dot(lap, f) / s.dot(f, f);
      worst = Math.max(worst, Math.abs(Math.sqrt(q / kk) - 1)); assert.ok(F.k(m, n, mesh) >= F.lowest(mesh) - 1e-12); off = Math.max(off, Math.abs(Math.max(...f) - 1));
    }
    t.diagnostic(`${k}: frequency on the mesh off by at most ${(100 * worst).toFixed(2)}%`); assert.ok(worst < 0.01 && off < 1e-12, k);
  }
});
