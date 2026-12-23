/* The exact modes of the drum and the sphere, for the checks only. The page never uses them. */
'use strict';
const W2 = require('../exact.js'); require('../surface.js');
  // Exact modes, sampled at the points of a mesh. m < 0 is the same pattern turned by a quarter of its period.
  function drumMode(mesh, m, n) {
    const k = W2.besselZero(Math.abs(m), n), f = new Float64Array(mesh.n);
    for (let i = 0; i < mesh.n; i++) {
      const x = mesh.pos[3 * i], y = mesh.pos[3 * i + 1], a = Math.abs(m) * Math.atan2(y, x);
      f[i] = mesh.fixed[i] ? 0 : W2.besselJ(Math.abs(m), k * Math.hypot(x, y)) * (m < 0 ? Math.sin(a) : Math.cos(a));
    }
    return { k, f: unit(f) };
  }
  function sphereMode(mesh, l, m) {
    const f = new Float64Array(mesh.n);
    for (let i = 0; i < mesh.n; i++) f[i] = W2.harmonic(l, m, mesh.pos[3 * i], mesh.pos[3 * i + 1], mesh.pos[3 * i + 2]);
    return { k: Math.sqrt(l * (l + 1)), f: unit(f) };
  }
  const unit = f => { let t = 0; for (const v of f) t = Math.max(t, Math.abs(v)); return f.map(v => v / t); };


module.exports = Object.assign(W2, { drumPoke: 0.1, spherePoke: 0.12, drumMode, sphereMode });
