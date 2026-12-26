/* Run with: node ecosystem3/test5.js
   What is new in part 4 of V2.5: the laws behind the dangers, called-up weather that can kill, and survival by age. */
'use strict';
const E = require('./world.js'), D = require('./danger.js'), X = require('./disasters.js'), P = require('./people.js');
let failed = 0; const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (note ? '  (' + note + ')' : '')); }, near = (v, t, r) => Math.abs(v / t - 1) < r;
const make = (seed, age, n) => { const w = E.World({ seed, W: 112, H: 96, cap: 3500, arrivals: false }); X.add(w); P.add(w, { cap: 400 }); w.start(16); if (age !== undefined) { w.people.arrive(); for (let k = 0; k < age; k++) w.people.evolve(); while (w.people.list.length < n) w.people.arrive(); } for (let i = 0; i < 60; i++) w.step(); return w; }, run = (w, d) => { for (let i = 0; i < d; i++) w.step(); };

// The published numbers, put in by hand.
check('blast: 4 times 75,000/4 Pa at 290 m for a kiloton', near(D.blast(290, 4.184e12), 75000, 1e-9), Math.round(D.blast(290, 4.184e12)) + ' Pa');
check('blast: half the people die at 440 kPa', near(D.blastKills(4.404e5), 0.5, 1e-6)); check('heat: half die at 0.73 MJ/m² for a megaton', near(D.burnKills(7.316e5, 4.184e15), 0.5, 1e-3));
check('heat: a megaton has a fireball about 320 m in radius', near(D.ball(4.184e15), 0.002 * Math.cbrt(4.184e15), 1e-9) && near(D.ball(4.184e15), 322, 0.01), Math.round(D.ball(4.184e15)) + ' m');
check('shaking: 3% die at step 9, 16% at step 10', near(D.quakeKills(9), 0.0304, 0.02) && near(D.quakeKills(10), 0.156, 0.02), D.quakeKills(9).toFixed(3) + ' and ' + D.quakeKills(10).toFixed(3));
const all = v => 0.13 * D.windOut(v) + 0.87 * D.windIn(v); check('wind: with 13% outdoors, 0.10 die at EF3 and 0.17 at EF4 is near what we get', near(all(67), 0.1, 0.25) && near(all(81.5), 0.17, 0.15), all(67).toFixed(3) + ' and ' + all(81.5).toFixed(3));
check('wind chill: −10 °C at 30 km/h feels like −20', near(D.chill(-10, 30), -19.5, 0.03), D.chill(-10, 30).toFixed(1)); { const s = D.stone(10); check('hail of 10 cm: weight balances drag', near(s.m * 9.81, 0.5 * 1.2 * 0.5 * Math.PI * 0.05 ** 2 * s.v ** 2, 1e-9), s.m.toFixed(2) + ' kg at ' + Math.round(s.v) + ' m/s'); }

// Matter and water add up at full strength, with everything set by hand.
{ const w = make(5, 8, 60), m0 = w.matter() - w.added, h0 = w.waterHeld(); w.waterIn = w.waterOut = 0; let k = 0; for (const s of [0.3, 1]) { for (const q of Object.keys(X.KINDS)) { w.disaster(q, s, undefined, undefined, { days: 4, dir: 2 }); run(w, 5); } for (const q of Object.keys(E.SKY)) { w.callWeather(q, 6, { s }); w.callWeather(q === 'rain' ? 'cold' : 'rain', 6, { s, x: 40, y: 40, R: 25, go: 3, dir: 1, set: { hail: 8, bolts: 100, wind: 200 } }); run(w, 7); k++; } if (w.n < 60) w.restart(); if (!w.people.list.length) w.people.arrive(); }
  const m = Math.abs(w.matter() - w.added - m0) / m0, h = Math.abs(w.waterHeld() - h0 - w.waterIn + w.waterOut) / w.waterIn; let least = 0; for (const q of ['soil', 'grass', 'shrub', 'litter', 'flesh', 'fungi', 'water', 'snow']) for (const v of w[q]) if (!(v >= least)) least = v; check('matter and water add up through all of it', m < 1e-10 && h < 1e-9 && least > -1e-9, m.toExponential(1) + ', ' + h.toExponential(1)); }
// Harmless, mild and deadly.
{ const HURT = ['storm', 'lightning', 'hail', 'cold', 'heat', 'thirst', 'flood', 'fire'], dead = (k, s) => { let n = 0; for (const seed of [1, 2, 3]) { const w = make(seed), n0 = w.n, d0 = HURT.reduce((t, q) => t + w.deaths[q], 0); w.callWeather(k, 14, { s }); run(w, 15); n += (HURT.reduce((t, q) => t + w.deaths[q], 0) - d0) / n0 / 3; } return n; };
  check('a clear sky kills nobody, however strong', dead('clear', 1) === 0); for (const k of ['storm', 'blizzard', 'heat', 'cold']) { const a = dead(k, 0.1), b = dead(k, 0.5), c = dead(k, 1); check(k + ': mild kills few, full strength many', a < 0.12 && b >= a && c > b && c > 0.25, [a, b, c].map(v => Math.round(100 * v) + '%').join(', ')); } }
// Later ages do better.
{ const left = (k, age) => { let n = 0, m = 0; for (const seed of [1, 2, 3, 4]) { const w = make(seed, age, 90); m += w.people.list.length; const ids = new Set(w.people.list.map(p => p.id)); if (X.KINDS[k]) w.disaster(k, 1, 56, 48); else w.callWeather(k, 7, { s: 1 }); run(w, 12); n += w.people.list.filter(p => ids.has(p.id)).length; } return n / m; };
  for (const k of ['storm', 'blizzard', 'cold', 'flood', 'quake']) { const a = left(k, 0), b = left(k, 18); check(k + ' at full strength: the Internet Age does better than cave people, but not without risk', b > a && b < 1.0001, Math.round(100 * a) + ' and ' + Math.round(100 * b) + ' of 100 live'); } }
console.log(failed ? failed + ' failed' : 'All passed'); process.exit(failed ? 1 : 0);
