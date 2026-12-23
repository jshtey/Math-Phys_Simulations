// Run all the checks from the wave2 folder with:  node --test
const test = require('node:test'), assert = require('node:assert'), W = require('./modes.js'), ref = require('./reference.json');
const { rings, cuts } = W.MESH, { drumPoke, spherePoke } = W, disc = W.discMesh(rings), ball = W.sphereMesh(cuts);   // the meshes that the page uses
const off = (a, b) => Math.abs(a / b - 1);

test('Bessel functions and zeros agree with SciPy', () => {
  for (const [n, x, v] of ref.jv) assert.ok(Math.abs(W.besselJ(n, x) - v) < 1e-13, `J_${n}(${x})`);
  for (const [l, x, v] of ref.spherical_jn) assert.ok(Math.abs(W.sphJ(l, x) - v) < 1e-13, `j_${l}(${x})`);
  for (const [m, n, z] of ref.jn_zeros) assert.ok(Math.abs(W.besselZero(m, n) - z) < 1e-10, `zero ${n} of J_${m}`);
  for (const [l, n, z] of ref.spherical_zeros) assert.ok(Math.abs(W.sphZero(l, n) - z) < 1e-10, `zero ${n} of j_${l}`);
});

test('spherical harmonics are orthonormal', () => {
  const N = 40, M = 80, list = [[0, 0], [1, 0], [1, 1], [2, -1], [4, 2], [5, 5], [6, 2], [12, 7]];
  for (const [l, m] of list) for (const [p, q] of list) {
    let s = 0;   // midpoint rule in both angles; sin(theta) smooths the poles, so it converges fast enough
    for (let i = 0; i < 8 * N; i++) for (let j = 0; j < M; j++) {
      const t = (i + 0.5) * Math.PI / (8 * N), f = (j + 0.5) * 2 * Math.PI / M, x = Math.sin(t) * Math.cos(f), y = Math.sin(t) * Math.sin(f), z = Math.cos(t);
      s += W.harmonic(l, m, x, y, z) * W.harmonic(p, q, x, y, z) * Math.sin(t) * Math.PI / (8 * N) * 2 * Math.PI / M;
    }
    assert.ok(Math.abs(s - (l === p && m === q ? 1 : 0)) < 1e-3, `${l},${m} with ${p},${q}: ${s}`);
  }
});

// Let a mode go, watch its amplitude, and time its zero crossings.
function measured(mesh, mode, cycles) {
  const s = W.SurfaceSim(mesh); s.add(mode.f);
  let old = s.dot(s.u, mode.f), first = 0, last = 0, seen = 0;
  while (seen < 2 * cycles + 1) {
    s.step(); const a = s.dot(s.u, mode.f);
    if (a * old < 0) { last = s.time - s.dt * a / (a - old); if (!seen++) first = last; }
    old = a;
  }
  return 2 * Math.PI * cycles / (last - first);
}
test('drum: each mode runs at c j_mn / R', t => {
  let worst = 0;
  for (const m of [0, 1, 2, 3, 5, 8, -3]) for (const n of [1, 2, 4, 5]) worst = Math.max(worst, off(measured(disc, W.drumMode(disc, m, n), 4), W.besselZero(Math.abs(m), n)));
  t.diagnostic(`largest error ${(100 * worst).toFixed(3)}%`); assert.ok(worst < 0.005);
});
test('sphere: each mode runs at c sqrt(l(l+1)) / R', t => {
  let worst = 0;
  for (const [l, m] of [[1, 0], [1, 1], [2, 0], [2, 1], [3, 3], [4, 2], [5, 4], [6, -3], [8, 0], [12, 0], [12, 7], [12, 12]]) worst = Math.max(worst, off(measured(ball, W.sphereMode(ball, l, m), 4), Math.sqrt(l * (l + 1))));
  t.diagnostic(`largest error ${(100 * worst).toFixed(3)}%`); assert.ok(worst < 0.005);
});
