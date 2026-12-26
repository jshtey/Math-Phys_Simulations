// People last where it is cold or dry. Run: node ecosystem2/test23.js
'use strict';
const E = require('./world.js'); require('./danger.js'); const L = ['plants', 'disasters', 'stuff', 'people', 'beast', 'nature', 'land'].map(m => require('./' + m + '.js'));
let failed = 0; const check = (name, ok, more = '') => { if (!ok) failed++; console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}${more ? '  (' + more + ')' : ''}`); };
const make = (seed, o = {}) => { const w = E.World(Object.assign({ seed, W: 112, H: 96, cap: 3000, ways: true, thirst: true, lands: true, coast: true, arrivals: false }, o)); for (const m of L) m.add(w); w.auto = false; w.start(8); return w; };
const C = { tundra: { temp: -8, swing: 14, rain: 1, cloud: .5 }, desert: { temp: 26, swing: 7, rain: .4, cloud: .1 }, ice: { temp: -1, swing: 11, rain: .9, cloud: .55 } };
for (const k in C) { let gone = 0, left = [], off = 0; for (let s = 1; s < 4; s++) { const w = make(s); w.climate = C[k]; w.people.arrive(); const m = w.matter() - w.added; let zero = false; for (let d = 0; d < 1460; d++) { w.step(); if (!w.people.list.length) zero = true; } if (zero) gone++; left.push(w.people.list.length); off = Math.max(off, Math.abs(w.matter() - w.added - m) / m); } check('people last four years in ' + k, !gone, left.join(', ') + ' left'); check('  and the matter still balances, fish and gifts counted', off < 1e-4, off.toExponential(1)); }
{ const w = make(2); w.climate = C.tundra; w.people.join = 0; w.people.arrive(); for (let d = 0; d < 700; d++) w.step(); check('with newcomers off nobody helps', !(w.people.helped > 0)); }
{ const w = make(3); w.people.arrive(); for (let d = 0; d < 20; d++) w.step(); w.people.killAll(); for (let d = 0; d < 30; d++) w.step(); check('you can still kill everybody', w.people.list.length === 0); }
console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
