/* Tests of the jump: node test3.js */
'use strict';
const E = require('./world.js'), X = require('./disasters.js'), P = require('./people.js'), J = require('./jump.js');
let failed = 0; const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + '  (' + note + ')'); };
const make = (seed, c, arrivals = true) => { const w = E.World({ seed, W: 112, H: 96, cap: 3500, arrivals }); X.add(w); P.add(w, { cap: 400 }); if (c) w.climate = { temp: c[0], swing: c[1], rain: c[2], cloud: c[3] }; w.start(16); return w; };
const run = (w, d) => { for (let i = 0; i < d; i++) w.step(); }, CL = [[11, 9, 2.2, 0.45], [25, 2, 7, 0.7], [24, 4, 1.2, 0.25], [22, 8, 0.6, 0.1], [1, 13, 0.5, 0.5], [-2, 11, 0.5, 0.6]];
{ // Matter, dates, times and healthy numbers, for every climate and span.
  let worst = 0, date = 0, bad = 0, slow = 0, n = 0, person = 0; const later = [];
  CL.forEach((c, q) => { for (const years of [2, 10, 100, 1e6, 1e9]) {
    const w = make(60 + q, c); w.people.arrive(); run(w, 400); const m = w.matter() - w.added, end = w.day + years * 365, t = Date.now(); J.leap(w, years * 365); slow = Math.max(slow, Date.now() - t); n++;
    worst = Math.max(worst, Math.abs(w.matter() - w.added - m) / m); if (w.day !== end) date++;
    for (const k of ['soil', 'grass', 'shrub', 'litter', 'flesh', 'fungi', 'water', 'snow']) for (const v of w[k]) if (!(v >= 0) || !isFinite(v)) bad++;
    const a = w.n; run(w, 365); if (a > 30) later.push(w.n / a);
    for (const p of w.people.list) person = Math.max(person, Math.abs(p.got - p.spent - p.given - p.m * E.E_WET) / p.got);
  } });
  later.sort((a, b) => a - b);
  check('matter is conserved over a jump', worst < 1e-12, 'worst drift ' + worst.toExponential(1) + ' in ' + n + ' jumps of 2 to 1,000,000,000 years');
  check('the date is right', !date, date + ' wrong'); check('no pool is below zero or not a number', !bad, bad + ' cells'); check('every person\'s energy still adds up a year later', person < 1e-9, person.toExponential(1));
  check('a jump is quick', slow < 3000, 'slowest ' + slow + ' ms'); check('the world is steady after landing', later[later.length >> 1] > 0.4 && later[later.length >> 1] < 2.5, 'animals a year later: ' + later[later.length >> 1].toFixed(2) + ' times as many in the middle case, from ' + later[0].toFixed(2) + ' to ' + later[later.length - 1].toFixed(2));
}
{ // The same world and span give the same result.
  const f = () => { const w = make(5); run(w, 200); J.leap(w, 3650); return [w.n, w.matter(), w.a.x[0]].join(); }; check('same seed, same jump', f() === f(), 'two runs');
  const w = make(5, null, false); w.killAll(); J.leap(w, 36500); check('an empty world stays empty when nobody can arrive', w.n === 0 && !w.people.list.length, w.n + ' animals'); 
  const v = make(6); v.people.arrive(); run(v, 50); v.people.killAll(); J.leap(v, 36500); check('people you killed do not come back', v.people.list.length === 0, v.people.list.length + ' people');
}
{ // The formulas themselves.
  check('nothing is lost in no time, and everything in the end', J.lasts(100, 0) === 1 && J.lasts(1e4, 1e9) === 0, 'chance 1 and 0');
  const r = E.Random(1); let s = 0; for (let k = 0; k < 20000; k++) s += J.poisson(3, r); check('the number of arrivals has the right mean', Math.abs(s / 20000 - 3) < 0.05, (s / 20000).toFixed(3) + ' for 3');
}
console.log(failed ? failed + ' failed' : 'All passed'); process.exit(failed ? 1 : 0);
