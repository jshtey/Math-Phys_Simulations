/* Run with: node ecosystem3/test13.js
   The larger map: 3 times the area with a third of the nutrients in each square meter. */
'use strict';
const E = require('./world.js'), X = require('./disasters.js'), F = require('./plants.js'), P = require('./people.js'), S = require('./stuff.js'), B = require('./beast.js'), J = require('./jump.js');
let failed = 0; const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (note ? '  (' + note + ')' : '')); };
const make = (seed, o) => { const w = E.World(Object.assign({ seed, W: 276, H: 174, cap: 6000, matter: 0.35, arrivals: true, lands: true, thirst: true, ways: true }, o)); F.add(w); X.add(w); S.add(w); P.add(w, { cap: 700 }); B.add(w); w.start(16); w.people.arrive(); return w; }, run = (w, d) => { for (let i = 0; i < d; i++) w.step(); };
const small = make(3, { W: 160, H: 100, matter: 1.05 }), big = make(3);
check('3 times the area holds as much matter in all', Math.abs((big.matter() - big.added) / (small.matter() - small.added) - 1) < 0.05, `${Math.round(small.matter() - small.added)} and ${Math.round(big.matter() - big.added)} kg`);
const m = big.matter() - big.added; run(big, 400); check('no matter is made or lost in 400 days', Math.abs((big.matter() - big.added) / m - 1) < 1e-9);
check('nobody stands off the map', big.a.x.slice(0, big.n).every(v => v >= 0 && v <= 276) && big.a.y.slice(0, big.n).every(v => v >= 0 && v <= 174) && big.people.list.every(p => p.x >= 0 && p.x <= 276 && p.y >= 0 && p.y <= 174));
check('people live on the poorer land', big.people.list.length > 8, big.people.list.length + ' people');
big.disaster('fire', 1, 138, 87); run(big, 20); big.sprout(200, 100); run(big, 30); if (big.maw) big.moveMaw(60, 60); check('a fire, Sweetmaw and moving it keep the matter', Math.abs((big.matter() - big.added) / m - 1) < 1e-9);
J.leap(big, 10 * 365); check('a jump keeps the matter', Math.abs((big.matter() - big.added) / m - 1) < 1e-9); run(big, 30); check('and the world runs on after it', isFinite(big.matter()) && big.n >= 0);
console.log(failed ? failed + ' failed' : 'All passed'); process.exit(failed ? 1 : 0);
