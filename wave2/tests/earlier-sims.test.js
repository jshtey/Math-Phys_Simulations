// The new page against the sims that were here before it. Their files are read as they are, from the folder above.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const up = f => path.join(__dirname, '..', '..', f), V1 = up('wave-physics.js'), VIS = up('hydrogen_visualizer.html');
const W = require('./modes.js'), off = (a, b) => Math.abs(a / b - 1), RIM = 0.43;   // V1's circle has radius 0.43 of the grid's height
const skip = f => (fs.existsSync(f) ? false : 'needs ' + path.basename(f) + ' in the folder above');

test("wave sim V1's circle rings at the Bessel frequencies too, once its grid is fine enough", { skip: skip(V1) }, t => {
  const { WaveSim } = require(V1), err = [1, 2].map(fine => [[0, 1], [0, 2], [1, 1], [1, 2], [2, 1], [3, 1]].map(([m, n]) => {
    const s = WaveSim(240 * fine, 160 * fine); s.setPreset(1); s.damping = 1;
    const R = RIM * s.ny, k = W.besselZero(m, n), f = new Float64Array(s.u.length);
    for (let y = 0; y < s.ny; y++) for (let x = 0; x < s.nx; x++) { const i = y * s.nx + x, a = x - s.nx / 2, b = y - s.ny / 2; if (!s.wall[i]) f[i] = W.besselJ(m, k * Math.hypot(a, b) / R) * Math.cos(m * Math.atan2(b, a)); }
    s.u.set(f); s.prev.set(f);
    const dot = () => { let a = 0; for (let i = 0; i < f.length; i++) a += f[i] * s.u[i]; return a; };
    let old = dot(), first = 0, last = 0, seen = 0;
    for (let q = 1; seen < 7; q++) { s.step(); const a = dot(); if (a * old < 0) { last = q - a / (a - old); if (!seen++) first = last; } old = a; }
    return 6 * Math.PI / (last - first) / (s.c * k / R) - 1;
  }));
  err.forEach((e, i) => t.diagnostic(`V1 grid x${i + 1}: ` + e.map(v => (100 * v).toFixed(2) + '%').join(', ')));
  assert.ok(err[0].every(e => Math.abs(e) < 0.007) && err[1].every(e => Math.abs(e) < 0.004));
});

test('the same poke in V1 and in the new drum travels the same way', { skip: skip(V1) }, t => {
  const { WaveSim } = require(V1), rms = [1, 2].map(fine => {
    const a = WaveSim(240 * fine, 160 * fine); a.setPreset(1); a.damping = 1;
    const R = RIM * a.ny, r = 7 * fine, px = 24 * fine, py = 16 * fine; a.push(a.nx / 2 + px, a.ny / 2 + py, r, -1);
    const mesh = W.discMesh(W.MESH.rings), b = W.SurfaceSim(mesh), out = []; b.add(b.dent([px / R, py / R, 0], r / R, -1)); let q = 0;
    for (const T of [0.4, 1, 2]) {
      while ((q + 0.5) * a.c / R < T) { a.step(); q++; } const now = (q + 0.5) * a.c / R; while (b.time < now) b.step();   // V1 lets go half a step before its first step
      const w = (b.time - now) / b.dt; let d = 0, e = 0;
      for (let i = 0; i < mesh.n; i += 3) {
        const x = mesh.pos[3 * i] * R + a.nx / 2, y = mesh.pos[3 * i + 1] * R + a.ny / 2, X = Math.floor(x), Y = Math.floor(y), s = x - X, u = y - Y, k = Y * a.nx + X;
        const v = (1 - u) * ((1 - s) * a.u[k] + s * a.u[k + 1]) + u * ((1 - s) * a.u[k + a.nx] + s * a.u[k + a.nx + 1]), z = b.u[i] + (b.prev[i] - b.u[i]) * w; d += (v - z) ** 2; e += z * z;
      }
      out.push(Math.sqrt(d / e));
    }
    return out;
  });
  rms.forEach((e, i) => t.diagnostic(`rms difference at t = 0.4, 1, 2 with V1 grid x${i + 1}: ` + e.map(v => (100 * v).toFixed(1) + '%').join(', ')));
  assert.ok(rms[1].every((v, i) => v < rms[0][i]) && rms[1][2] < 0.15);
});

test('spherical harmonics and frequencies agree with the visualizer up to l = 40', { skip: skip(VIS) }, t => {
  const html = fs.readFileSync(VIS, 'utf8'), take = name => { const a = html.indexOf('function ' + name + '('); assert.ok(a > 0, name); return html.slice(a, html.indexOf('\n}', a) + 2); };
  const vis = new Function('OMEGA', 'pairIndex', 'NORM', ['legendreQ', 'normalization', 'harmonic', 'realY'].map(take).join('\n') + '\nfor (let l = 0; l <= 40; l++) for (let m = 0; m <= l; m++) NORM[pairIndex(l, m)] = normalization(l, m);\nreturn { realY, harmonic };')(1, (l, m) => l * (l + 1) / 2 + m, []);
  let worst = 0; for (let l = 0; l <= 40; l++) for (let m = -l; m <= l; m++) {
    for (const [a, b] of [[0.3, 0.4], [1.1, 2.5], [1.57, 5], [2.9, 3.3]]) worst = Math.max(worst, Math.abs(vis.realY(l, m, a, b) - W.harmonic(l, m, Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a))));
    if (l && l < 13 && m >= 0) assert.ok(off(vis.harmonic('real', l, m).omega, Math.sqrt(l * (l + 1))) < 1e-14);
  }
  t.diagnostic('largest difference ' + worst.toExponential(1)); assert.ok(worst < 1e-11);
});
