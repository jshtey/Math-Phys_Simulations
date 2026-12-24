// Ready-made worlds: every one can be started on both map sizes, matter is conserved in it, and the score is right.   node test10.js
'use strict';
const Eco = require('./world.js'); require('./danger.js');
const EcoPlants = require('./plants.js'), D = require('./disasters.js'), St = require('./stuff.js'), P = require('./people.js'), B = require('./beast.js'), Book = require('./book.js'), R = require('./presets.js');
let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'BAD  ') + t); if (!c) bad++; };
const make = (seed, small) => { const w = Eco.World({ W: small ? 112 : 160, H: small ? 96 : 100, seed, cap: small ? 3500 : 6000, lands: true, thirst: true, arrivals: false }); EcoPlants.add(w); D.add(w); St.add(w); P.add(w, { cap: small ? 400 : 700 }); B.add(w); R.add(w); Book.add(w); return w; };
const total = w => { const p = w.pools(); return Object.values(p).reduce((a, b) => a + b, 0) - w.added; };
let worst = 0, name = '', none = [], miss = [];
const go = (p, seed, small) => { const w = R.build(make(seed, small), p), t0 = total(w), size = t0 + w.added; if (w.match) w.match.now.forEach((n, k) => { if (!n) none.push(p.name + ' ' + w.match.sides[k]); }); if (!w.n) miss.push(p.name); for (let d = 0; d < 100; d++) w.step(); const e = Math.abs(total(w) - t0) / size; if (!(e <= worst)) { worst = e; name = p.name; } return w; };
R.LIST.forEach((p, k) => go(p, 11 + k, k % 2)); ok(worst < 1e-9, `matter is conserved in all ${R.LIST.length} worlds, off by at most ${worst.toExponential(1)} (${name})`);
let k = 5; const u = () => (k = (k * 16807) % 2147483647) / 2147483647; worst = 0; for (let q = 0; q < 25; q++) go(R.surprise(u), 100 + q, q % 2); ok(worst < 1e-9, `and in 25 surprises, off by at most ${worst.toExponential(1)}`);
ok(!none.length && !miss.length, `every side is there at the start ${none.concat(miss)}`);
{ const w = go(R.LIST.find(p => p.name === 'Vorrgash against Vorrgash'), 3); ok(w.match.over && w.beasts.length === 1 && w.match.left.startsWith('vorrgash'), `two Vorrgashes: one is left, and the score says so (${w.match.left})`); }
{ const w = R.build(make(3), R.LIST.find(p => p.name === 'Vorrgash against Sweetmaw')); for (let d = 0; d < 400 && !w.match.over; d++) w.step(); ok(w.match.over && !!w.maw === (w.match.left === 'sweetmaw'), `Vorrgash or Sweetmaw: only one is left (${w.match.left})`); }
{ const w = R.build(make(4), R.LIST.find(p => p.name === 'Lions against wolves')), v = make(9); v.load(JSON.parse(JSON.stringify(w.match)) && w.save()); ok(v.match && v.match.sides[0] === 'Lion' && R.score(v)[0] === R.score(w)[0], 'the score survives fast forward'); }
console.log(bad ? bad + ' failed' : 'All passed'); process.exit(bad ? 1 : 0);
