// Surfaces with no exact answer: is energy kept, and does the answer settle as the triangles get smaller?
const test = require('node:test'), assert = require('node:assert'), W = require('./modes.js'); require('../shapes.js'); require('../brush.js');
for (const k of ['pretzel', 'hills', 'sponge']) test(`${k}: energy, and the same pulse on five times as many points`, t => {
  let places;   // the first is poked, the others listen; all well away from an edge, where the wave is held at zero
  const pulse = points => {
    const m = W.equationMesh(W.SURFACES[k].equation, points), s = W.SurfaceSim(m), at = i => [0, 1, 2].map(d => m.pos[3 * i + d]), gap = (i, p) => Math.hypot(m.pos[3 * i] - p[0], m.pos[3 * i + 1] - p[1], m.pos[3 * i + 2] - p[2]);
    const near = p => { let b = 0, d = 9; for (let i = 0; i < m.n; i++) { const e = gap(i, p); if (e < d) { d = e; b = i; } } return b; }, rim = Array.from(m.fixed.keys()).filter(i => m.fixed[i]);
    if (!places) { places = []; for (let q = 0.05; places.length < 7; q += 0.031) { const p = at(Math.floor(q * m.n)); if (rim.every(i => gap(i, p) > 0.2)) places.push(p); } }
    s.add(W.Brush(m).bump(s, { p: places[0], i: near(places[0]) }, 0.1));
    const e0 = s.energy(), ears = places.slice(1).map(near), out = [];
    for (let T = 0.05; T < 1.5; T += 0.05) { while (s.time < T) s.step(); const w = (s.time - T) / s.dt; for (const i of ears) out.push(s.u[i] + (s.prev[i] - s.u[i]) * w); }
    return { out, drift: Math.abs(s.energy() / e0 - 1), eased: s.eased };
  };
  const a = pulse(16000), b = pulse(80000), d = Math.sqrt(a.out.reduce((s, v, i) => s + (v - b.out[i]) ** 2, 0) / b.out.reduce((s, v) => s + v * v, 0));
  t.diagnostic(`energy moved ${a.drift.toExponential(1)} of itself; pulse differs by ${(100 * d).toFixed(1)}%; ${a.eased} points eased`);
  assert.ok(a.drift < 1e-10 && d < 0.1);
});
