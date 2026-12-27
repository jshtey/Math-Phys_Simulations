// The small cubes that card.js sends to the graphics card, against those of solid.js on a grid as fine.  node --test tests/card.test.js
const test = require('node:test'), assert = require('assert'), { W } = require('./load.js'); require('../card.js');
const all = g => { for (;;) { const r = g.next(); if (r.done) return r.value; } }, { real, half } = W.cardHalf;
test('numbers of 16 bits: to 1 part in 2000, and exact for 1', () => { assert.equal(real(half(1)), 1); assert.equal(real(half(0)), 0); assert.equal(real(half(2048)), 2048); for (let v = 1e-4; v < 100; v *= 1.0137) assert.ok(Math.abs(real(half(v)) / v - 1) < 5e-4, v); });
test('two times wider: the same cubes as solid.js makes, in every shape, with both walls', () => {
  for (const id in W.SOLIDS) for (const held of [false, true]) {
    const b = W.SolidSim(W.SOLIDS[id], { held, cells: 60000 }), c = all(W.cubes(W.SOLIDS[id], b, 2)), s = W.SolidSim(W.SOLIDS[id], { held, cells: 60000, times: 2 }); let other = 0, worst = 0; assert.deepEqual(c.n, s.n);
    for (let q = 0; q < s.N; q++) { let a = real(c.A[4 * q + 3]); const whole = a === 2048; if (whole) a = 1; const e = held ? (s.mass[q] ? 1 + s.wall[q] : 0) : s.mass[q]; if (a > 0 !== e > 0) { other++; continue; } worst = Math.max(worst, Math.abs(a - e) / Math.max(1, e)); for (let d = 0; d < 3; d++) worst = Math.max(worst, Math.abs(real(c.A[4 * q + d]) - s.w[d][q])); if (whole) for (const [d, o] of [[0, 1], [1, s.n[0]], [2, s.n[0] * s.n[1]]]) assert.ok(s.w[d][q] > 0.999 && s.w[d][q - o] > 0.999); }
    assert.ok(other <= 1e-5 * s.live && worst < 2e-3 && Math.abs(c.dt / s.dt - 1) < 1e-3, `${id} ${held}: ${other} differ, ${worst}, ${c.dt / s.dt}`);
  }
});
