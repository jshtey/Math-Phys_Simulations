/* Seeded random numbers. This is solver 54 of the Solver map, copied line for line from solvers/ecosystem2/world.js (Eco.Random). */
(function (root) {
  'use strict';
  function Random(seed) {         // xorshift128, seeded by splitmix32
    let s = seed >>> 0;
    const mix = () => { s = (s + 0x9e3779b9) | 0; let t = s ^ (s >>> 16); t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15; t = Math.imul(t, 0x735a2d97); return (t ^ (t >>> 15)) >>> 0; };
    let a = mix(), b = mix(), c = mix(), d = mix(), spare = null;
    const r = () => { let t = d; const u = a; d = c; c = b; b = u; t ^= t << 11; t ^= t >>> 8; a = t ^ u ^ (u >>> 19); return (a >>> 0) / 4294967296; };
    r.state = v => { if (v) [a, b, c, d, spare] = v; return [a, b, c, d, spare]; };
    r.normal = () => {
      if (spare !== null) { const v = spare; spare = null; return v; }
      const u = Math.sqrt(-2 * Math.log(1 - r())), v = 2 * Math.PI * r(); spare = u * Math.sin(v); return u * Math.cos(v);
    };
    return r;
  }
  const api = { Random };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TreeRandom = api;
})(typeof self !== 'undefined' ? self : globalThis);
