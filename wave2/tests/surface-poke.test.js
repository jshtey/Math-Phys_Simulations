// Energy, damping, and a poke against the sum of its exact modes, on the drum and the sphere.
const test = require('node:test'), assert = require('node:assert'), W = require('./modes.js'), ref = require('./reference.json');
const { rings, cuts } = W.MESH, { drumPoke, spherePoke } = W, disc = W.discMesh(rings), ball = W.sphereMesh(cuts);   // the meshes that the page uses
const off = (a, b) => Math.abs(a / b - 1);

test('energy stays the same without damping', t => {
  for (const [name, mesh, p, size] of [['drum', disc, [0.3, 0.2, 0], drumPoke], ['sphere', ball, [0.6, 0, 0.8], spherePoke]]) {
    const s = W.SurfaceSim(mesh); s.add(s.dent(p, size, -1.1));
    const e0 = s.energy(); let worst = 0;
    for (let k = 0; k < 10000; k++) { s.step(); if (k % 50 === 0) worst = Math.max(worst, off(s.energy(), e0)); }
    t.diagnostic(`${name}: energy moved by at most ${worst.toExponential(1)} of itself in 10,000 steps (${s.time.toFixed(0)} radii of travel)`);
    assert.ok(worst < 1e-10);
  }
});
test('with damping, a mode follows the exact damped oscillator', t => {
  const s = W.SurfaceSim(disc), q = W.drumMode(disc, 1, 2), g = s.damp = 0.1, w = Math.sqrt(q.k ** 2 - g * g); s.add(q.f);
  const a0 = s.dot(s.u, q.f); let worst = 0;
  while (s.time < 5) { s.step(); worst = Math.max(worst, Math.abs(s.dot(s.u, q.f) / a0 - Math.exp(-g * s.time) * (Math.cos(w * s.time) + g / w * Math.sin(w * s.time)))); }
  t.diagnostic(`largest difference ${(100 * worst).toFixed(2)}% of the starting height`); assert.ok(worst < 0.03);
});

// A poke, against the sum of its exact modes. The sum never touches the mesh or the solver.
function drumSum(p, size, h) {   // coefficients by integrating the dent over the disc
  const R = 200, A = 256, M = 45, modes = [], a0 = Math.atan2(p[1], p[0]), r0 = Math.hypot(p[0], p[1]);
  const ring = [];   // cos(m angle) parts of the dent on each circle, with the angle measured from the poke
  for (let i = 0; i < R; i++) { const r = (i + 0.5) / R, c = new Float64Array(M); for (let j = 0; j < A; j++) { const a = j * 2 * Math.PI / A, g = h * Math.exp(-(r * r + r0 * r0 - 2 * r * r0 * Math.cos(a)) / (2 * size * size)); for (let m = 0; m < M; m++) c[m] += g * Math.cos(m * a) / A; } ring.push(c); }
  for (let m = 0; m < M; m++) for (let n = 1; ; n++) {
    const k = W.besselZero(m, n); if (k > 5.5 / size) break;
    let c = 0; for (let i = 0; i < R; i++) { const r = (i + 0.5) / R; c += ring[i][m] * W.besselJ(m, k * r) * r / R; }
    modes.push({ m, k, c: (m ? 2 : 1) * 2 * c / W.besselJ(m + 1, k) ** 2 });
  }
  return (x, y, t) => { const r = Math.hypot(x, y), a = Math.atan2(y, x) - a0; let u = 0; for (const q of modes) u += q.c * Math.cos(q.k * t) * W.besselJ(q.m, q.k * r) * Math.cos(q.m * a); return u; };
}
function sphereSum(p, size, h) {   // a dent is round about its own centre, so only Legendre polynomials enter
  const L = Math.ceil(6 / size), N = 4000, c = new Float64Array(L + 1), P = x => { const o = [1, x]; for (let l = 2; l <= L; l++) o.push(((2 * l - 1) * x * o[l - 1] - (l - 1) * o[l - 2]) / l); return o; };
  for (let i = 0; i < N; i++) { const a = (i + 0.5) * Math.PI / N, x = Math.cos(a), g = h * Math.exp(-(1 - x) / (size * size)), q = P(x); for (let l = 1; l <= L; l++) c[l] += (2 * l + 1) / 2 * g * q[l] * Math.sin(a) * Math.PI / N; }
  return (x, y, z, t) => { const q = P(Math.max(-1, Math.min(1, x * p[0] + y * p[1] + z * p[2]))); let u = 0; for (let l = 1; l <= L; l++) u += c[l] * Math.cos(Math.sqrt(l * (l + 1)) * t) * q[l]; return u; };
}
function compare(mesh, exact, p, size, times) {
  const s = W.SurfaceSim(mesh), out = []; s.add(s.dent(p, size, -1.1));
  for (const T of times) {
    while (s.time < T - 1e-9) s.step();
    let d = 0, e = 0;
    for (let i = 0; i < mesh.n; i += 7) { const v = exact(mesh.pos[3 * i], mesh.pos[3 * i + 1], mesh.pos[3 * i + 2], s.time); d += (s.u[i] - v) ** 2; e += v * v; }
    out.push(Math.sqrt(d / e));
  }
  return out;
}
test('drum: a poke equals the sum of its Bessel modes', t => {
  const p = [0.4, 0.25, 0], f = drumSum(p, drumPoke, -1.1), exact = (x, y, z, s) => f(x, y, s), e = compare(disc, exact, p, drumPoke, [0, 0.4, 1, 2]);
  t.diagnostic('rms difference at t = 0, 0.4, 1, 2: ' + e.map(v => (100 * v).toFixed(2) + '%').join(', '));
  assert.ok(e[0] < 0.005 && e[3] < 0.06);
  const coarse = compare(W.discMesh(rings / 2), exact, p, drumPoke, [1])[0];
  t.diagnostic(`with half as many rings the difference at t = 1 is ${(coarse / e[2]).toFixed(1)} times as large (4 is second order)`);
  assert.ok(coarse / e[2] > 3.2);
});
test('sphere: a poke equals the sum of its harmonics', t => {
  const p = [0.6, 0, 0.8], exact = sphereSum(p, spherePoke, -1.1), e = compare(ball, exact, p, spherePoke, [0, 0.5, 1.5, 2.5]);
  t.diagnostic('rms difference at t = 0, 0.5, 1.5, 2.5: ' + e.map(v => (100 * v).toFixed(2) + '%').join(', '));
  assert.ok(e[0] < 0.005 && e[3] < 0.08);
  const coarse = compare(W.sphereMesh(cuts / 2), exact, p, spherePoke, [1.5])[0];
  t.diagnostic(`with triangles twice as large the difference at t = 1.5 is ${(coarse / e[2]).toFixed(1)} times as large (4 is second order)`);
  assert.ok(coarse / e[2] > 3);
});
