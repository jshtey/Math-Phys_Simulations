'use strict';
let bad = 0, good = 0; const t0 = Date.now();
module.exports = { check(text, ok) { if (ok) good++; else bad++; console.log((ok ? 'pass  ' : 'FAIL  ') + text); return ok; }, note: t => console.log('      ' + t),
  rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; } };
process.on('exit', () => { console.log(`${good} passed, ${bad} failed, ${((Date.now() - t0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1; });
