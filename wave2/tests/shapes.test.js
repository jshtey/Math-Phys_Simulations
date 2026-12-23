// The surfaces themselves, and waves on the ones that are not a drum or a sphere.
const test = require('node:test'), assert = require('node:assert'), W = require('./modes.js'); require('../shapes.js'); require('../brush.js'); require('../harmonics.js');
const off = (a, b) => Math.abs(a / b - 1), make = k => { const s = W.SURFACES[k]; return s.make ? s.make() : W.equationMesh(s.equation); };
function ring(s, f, cycles) {   // let a shape go and time its zero crossings
  s.reset(); s.add(f); let old = s.dot(s.u, f), first = 0, last = 0, seen = 0;
  while (seen < 2 * cycles + 1) { s.step(); const a = s.dot(s.u, f); if (a * old < 0) { last = s.time - s.dt * a / (a - old); if (!seen++) first = last; } old = a; }
  return 2 * Math.PI * cycles / (last - first);
}

test('equations are read the usual way', () => {
  for (const [t, x, y, z, v] of [['2x^2 - y', 3, 1, 0, 17], ['-x^2', 3, 0, 0, -9], ['x y + xyz', 2, 3, 4, 30], ['z = x/2/y', 8, 2, 1, -1], ['sin(pi x)', 0.5, 0, 0, 1], ['2^-1 + 3(x+1)', 1, 0, 0, 6.5], ['max(x, y²)', 1, 3, 0, 9], ['x**2', 5, 0, 0, 25]]) assert.ok(Math.abs(W.readEquation(t)(x, y, z) - v) < 1e-12 || Math.abs(W.readEquation(t)(x, y, z) + v) < 1e-12 && t.includes('='), t);
  for (const t of ['', 'x +', 'x = ', 'foo(x)', 'constructor', 'x)', '(x', 'x = y = z', 'alert(1)', 'sin x']) assert.throws(() => W.readEquation(t), Error, t);
  assert.throws(() => W.equationMesh('x^2 + y^2 + z^2 = -1'), /No surface/);
});
test('each surface is whole: right number of holes, edges only where it should have them', () => {
  // points - sides + faces is 2 for a sphere, 0 with one hole, -2 with two, 1 for a sheet
  for (const [k, want, open] of [['torus', 0, 0], ['sheet', 1, 1], ['drum', 1, 1], ['sphere', 2, 0], ['hills', 1, 1], ['pretzel', -2, 0]]) {
    const m = make(k), sides = new Set(); for (let q = 0; q < m.tri.length; q += 3) for (let j = 0; j < 3; j++) { const a = m.tri[q + j], b = m.tri[q + (j + 1) % 3]; sides.add(Math.min(a, b) * m.n + Math.max(a, b)); }
    assert.equal(m.n - sides.size + m.tri.length / 3, want, k); assert.equal(+m.fixed.includes(1), open, k);
  }
});
test('a sphere made from its equation rings at c sqrt(l(l+1)) / R', t => {
  const m = W.equationMesh('x^2 + y^2 + z^2 = 1'), s = W.SurfaceSim(m), e = [[1, 0], [2, 1], [4, 3], [8, 5]].map(([l, k]) => ring(s, W.sphereMode(m, l, k).f, 2) / Math.sqrt(l * (l + 1)) - 1);
  t.diagnostic(e.map(v => (100 * v).toFixed(3) + '%').join(', ')); assert.ok(e.every(v => Math.abs(v) < 0.005));
});
test('flat sheet rings at pi c sqrt((a/w)^2 + (b/h)^2)', t => {
  const m = make('sheet'), s = W.SurfaceSim(m), k = m.scale, e = [[1, 1], [3, 2], [5, 4]].map(([a, b]) => ring(s, Float64Array.from({ length: m.n }, (_, i) => Math.sin(a * Math.PI * (m.pos[3 * i] / k + 1.5) / 3) * Math.sin(b * Math.PI * (m.pos[3 * i + 1] / k + 1) / 2)), 2) / (Math.PI / k * Math.hypot(a / 3, b / 2)) - 1);
  t.diagnostic(e.map(v => (100 * v).toFixed(3) + '%').join(', ')); assert.ok(e.every(v => Math.abs(v) < 0.005));
});
test('torus rings at the frequencies of a separate one-line calculation', t => {
  // On a torus a mode is cos(m a) g(b), and g solves an equation in b alone. Solve that on its own with cosines, to high accuracy.
  const R = 1, r = 0.42, N = 16, M = 400, solve = m => {
    const A = [], B = []; for (let i = 0; i < N; i++) { A.push(new Float64Array(N)); B.push(new Float64Array(N)); }
    for (let q = 0; q < M; q++) { const b = 2 * Math.PI * q / M, w = R + r * Math.cos(b); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { A[i][j] += w / r / r * i * j * Math.sin(i * b) * Math.sin(j * b) + m * m / w * Math.cos(i * b) * Math.cos(j * b); B[i][j] += w * Math.cos(i * b) * Math.cos(j * b); } }
    const lin = (S, v) => { const a = S.map((x, i) => [...x, v[i]]); for (let i = 0; i < N; i++) { let p = i; for (let k = i; k < N; k++) if (Math.abs(a[k][i]) > Math.abs(a[p][i])) p = k; [a[i], a[p]] = [a[p], a[i]]; for (let k = i + 1; k < N; k++) { const f = a[k][i] / a[i][i]; for (let j = i; j <= N; j++) a[k][j] -= f * a[i][j]; } } const o = Array(N); for (let i = N - 1; i >= 0; i--) { o[i] = a[i][N]; for (let j = i + 1; j < N; j++) o[i] -= a[i][j] * o[j]; o[i] /= a[i][i]; } return o; };
    let v = Array.from({ length: N }, (_, i) => 1 / (1 + i)), mul = (S, x) => S.map(row => row.reduce((s, c, j) => s + c * x[j], 0)), l = 0;
    for (let k = 0; k < 60; k++) { v = lin(A, mul(B, v)); const n = Math.sqrt(v.reduce((s, c, i) => s + c * mul(B, v)[i], 0)); v = v.map(c => c / n); } l = v.reduce((s, c, i) => s + c * mul(A, v)[i], 0); return { k: Math.sqrt(l), v };
  };
  const mesh = make('torus'), s = W.SurfaceSim(mesh), e = [1, 2, 4, 7].map(m => { const q = solve(m), f = Float64Array.from({ length: mesh.n }, (_, i) => { const x = mesh.pos[3 * i] / mesh.scale, y = mesh.pos[3 * i + 1] / mesh.scale, z = mesh.pos[3 * i + 2] / mesh.scale, b = Math.atan2(z, Math.hypot(x, y) - R); return Math.cos(m * Math.atan2(y, x)) * q.v.reduce((a, c, j) => a + c * Math.cos(j * b), 0); }); return ring(s, f, 2) * mesh.scale / q.k - 1; });
  t.diagnostic(e.map(v => (100 * v).toFixed(3) + '%').join(', ')); assert.ok(e.every(v => Math.abs(v) < 0.005));
  // And the harmonics that the page calculates hold the same frequencies, each twice (cos and sin around the torus).
  const g = W.calculate(s, 25); let c; do c = g.next(); while (!c.done); let far = 0;
  for (const m of [1, 2, 4]) { const k = solve(m).k, near = c.value.map(q => Math.abs(q.k * mesh.scale / k - 1)).sort((a, b) => a - b); far = Math.max(far, near[1]); }
  t.diagnostic(`calculated harmonics off by at most ${(100 * far).toFixed(3)}%`); assert.ok(far < 0.003);
});
test('the brush: its height falls to exp(-1/2) at the ring, and it stays on its own side of the surface', () => {
  const m = make('torus'), b = W.Brush(m), hit = b.hit({ from: [0.1 + 0.6, 0, 5], dir: [0, 0, -1] }, m.pos), s = W.SurfaceSim(m), r = 0.0875; assert.ok(hit && hit.p[2] > 0.2);
  s.add(b.bump(s, hit, r)); let base = 0; for (let i = 0; i < m.n; i++) if (m.pos[3 * i + 2] < -0.2) base = Math.max(base, Math.abs(s.u[i])); assert.ok(base < 0.02, 'nothing below but the average');
  const o = b.ring(hit, r, m.pos, [0, 0, 0], { pos: new Float32Array(9000), count: 0 }); assert.ok(o.count > 20);
  for (let i = 0; i < o.count; i++) assert.ok(Math.abs(Math.hypot(...[0, 1, 2].map(d => o.pos[3 * i + d] - hit.p[d])) / r - 1) < 0.03);
  const near = []; for (let i = 0; i < m.n; i++) { const d = Math.hypot(...[0, 1, 2].map(k => m.pos[3 * i + k] - hit.p[k])); if (m.pos[3 * i + 2] > 0 && Math.abs(d / r - 1) < 0.05) near.push(s.u[i]); } assert.ok(near.every(v => Math.abs(v - Math.exp(-0.5)) < 0.06));
});
