/* Run with: node ecosystem_v1_5/test2.js
   What is new in V1.5: people, disasters, called-up weather, new genes, restart and kill all. Add a number to run one part (1 to 5). */
'use strict';
const E = require('./world.js'), X = require('./disasters.js'), P = require('./people.js'), only = +process.argv[2] || 0;
let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (note ? '  (' + note + ')' : '')); };
const make = (o, c) => { const w = E.World(Object.assign({ W: 112, H: 96, cap: 3500 }, o)); X.add(w); P.add(w, { cap: 400 }); if (c) w.climate = c; return w; };
const run = (w, d) => { for (let i = 0; i < d; i++) w.step(); };
const KINDS = Object.keys(X.KINDS), CL = { Mild: [11, 9, 2.2, 0.45], Rainforest: [25, 2, 7, 0.7], Savanna: [24, 4, 1.2, 0.25], Drought: [22, 8, 0.6, 0.1], Tundra: [1, 13, 0.5, 0.5], 'Ice age': [-2, 11, 0.5, 0.6] };
const climate = n => { const c = CL[n]; return { temp: c[0], swing: c[1], rain: c[2], cloud: c[3] }; };

if (!only || only === 1) { // Everything at once: people through all the ages, every disaster and every kind of weather.
  const w = make({ seed: 5 }), m0 = w.matter(), h0 = w.waterHeld(); w.start(16); w.people.arrive(); w.people.learn = 5; w.people.join = 4;
  let hin = 0, hout = 0; const books = () => { hin += w.waterIn; hout += w.waterOut; w.waterIn = w.waterOut = 0; };      // added up day by day, because one running total of 100 million mm loses digits
  let bad = 0, n = 0, bodies = 0, worst = 0;
  const settle = p => { n++; bad = Math.max(bad, Math.abs(p.got - p.spent - p.given - p.m * E.E_WET) / p.got); };
  w.people.onDeath = settle; w.onDeath = (i, why) => { if (why !== 'eaten') { const a = w.a; worst = Math.max(worst, Math.abs(a.got[i] - a.spent[i] - a.given[i] - a.m[i] * E.E_WET) / a.got[i]); } };
  const skies = Object.keys(E.SKY); let least = 0, fired = 0;
  for (let y = 0; y < 72; y++) { for (let d = 0; d < 90; d++) { w.step(); books(); } for (const c of w.people.camps) c.level = Math.min(7.9, c.level + 0.15); w.disaster(KINDS[y % KINDS.length], (y % 5) / 4 * 0.6); w.callWeather(skies[y % skies.length], 25); fired++; for (const k of ['soil', 'grass', 'shrub', 'litter', 'flesh', 'fungi', 'water', 'snow']) for (const v of w[k]) if (!(v >= least)) least = v; if (w.n < 50) w.restart(); if (!w.people.list.length) w.people.arrive(); }
  w.people.list.forEach(settle); bodies = w.people.mass();
  const all = w.matter(), dm = Math.abs(all - m0 - w.added) / all, dh = (books(), Math.abs(w.waterHeld() - h0 - hin + hout) / hin);
  check('matter adds up with people and ' + fired + ' disasters over 18 years', dm < 1e-10, dm.toExponential(1) + ' of the total'); check('water adds up too', dh < 1e-10, dh.toExponential(1));
  check('energy adds up for each person', bad < 1e-9 && n > 100, n + ' people, worst ' + bad.toExponential(1)); check('energy adds up for each animal that dies', worst < 1e-9, worst.toExponential(1));
  check('the weight of people is kept right', Math.abs(bodies - w.peopleMass) < 1e-5 * bodies + 1e-6, (bodies - w.peopleMass).toExponential(1) + ' kg'); check('no amount is negative or broken', least > -1e-9, String(least));
  check('people went through the ages', w.people.best >= 5, 'reached ' + P.AGES[Math.floor(w.people.best)].name);
  const before = w.matter(), k = w.killAll(); check('kill all: nobody left, and matter stays the same', w.n === 0 && !w.people.list.length && Math.abs(w.matter() - before) / before < 1e-10, k.join(' animals, ') + ' people');
}
if (!only || only === 2) { // Numbers from published work.
  const near = (v, t, d) => Math.abs(v - t) <= d, A = P.AGES;
  check('foragers of 15 have 37.7 years left on average', near(P.expect(15, A[0].ill), 37.7, 0.3), P.expect(15, A[0].ill).toFixed(1));
  check('a newborn can expect 32 years in the factory age, 73 in modern times', near(P.expect(0, A[5].ill), 32, 0.4) && near(P.expect(0, A[6].ill), 73, 0.4), P.expect(0, A[5].ill).toFixed(1) + ', ' + P.expect(0, A[6].ill).toFixed(1));
  // The crater law put in by hand for a 50 m iron meteor.
  const byHand = 1.25 * 1.161 * Math.pow(3.12, 1 / 3) * Math.pow(50, 0.78) * Math.pow(12000, 0.44) * Math.pow(9.81, -0.22) * Math.pow(Math.sin(Math.PI / 4), 1 / 3); check('crater law', near(X.crater(50) / byHand, 1, 1e-3), Math.round(X.crater(50)) + ' m for 50 m of iron');
  const w = make({ seed: 3 }, climate('Mild')); run(w, 30); w.disaster('volcano', 0); const c = w.chill; run(w, 365); check('volcano haze: 63% gone after a year', near(w.chill / c, Math.exp(-1), 0.01) && near(c, 0.5, 0.01), c.toFixed(2) + ' °C, then ' + w.chill.toFixed(2));
  const v = make({ seed: 3 }, climate('Rainforest')); run(v, 400); const g0 = v.pools().grass; v.disaster('winter', 1); run(v, 400); const lit = 1 - v.dust, g1 = v.pools().grass; check('asteroid winter: under 1% of the light for over a year, and nothing grows', lit < 0.01 && g1 < 0.7 * g0, (100 * lit).toFixed(1) + '% light, ' + (g1 / g0 * 100).toFixed(0) + '% of the grass left');
}
if (!only || only === 3) { // The new genes and rules do what they say.
  const plain = E.PLAIN, b0 = E.budget(plain, 12), but = (k, v) => { const g = plain.slice(); g[k] = v; return E.budget(g, 12); };
  check('the plain genes cost what V1 charged', Math.abs(b0.rest - E.resting(E.GENES[0].to(plain[0]))) < 1e-9);
  check('long life, wide comfort and armour cost energy', but(8, 1).rest > b0.rest && but(9, 1).rest > b0.rest && but(14, 1).rest > b0.rest && but(8, 1).life > 2 * b0.life);
  const w = make({ seed: 2, arrivals: false }), g = plain.slice(); g[8] = 0; w.release(g, 40, 50, 50); w.release(plain, 40, 50, 50); const L = E.longest(w.a.adult[0]); for (let i = 0; i < w.n; i++) w.a.age[i] = 0.6 * L; run(w, 3); const [s0, s1] = w.species;
  check('a short life gene lets animals die of old age sooner', s0.deaths.age > 30 && s1.deaths.age === 0, s0.deaths.age + ' and ' + s1.deaths.age + ' of 40 died of old age');
  const wet = make({ seed: 4 }, { temp: 15, swing: 0, rain: 9, cloud: 0.9 }), dry = make({ seed: 4 }, { temp: 22, swing: 0, rain: 2, cloud: 0.2 }); run(wet, 300); run(dry, 300); dry.callWeather('drought', 60); run(dry, 45);
  const burnt = v => { const p = v.pools(), a = p.grass + p.shrub + p.litter; v.disaster('fire', 0.5); let days = 0; while (v.burning.size && days++ < 40) v.step(); const q = v.pools(); return 1 - (q.grass + q.shrub + q.litter) / a; }; const a = burnt(dry), b = burnt(wet); check('a fire runs in dry land and not in wet land', a > 0.05 && b < 0.05, (100 * a).toFixed(0) + '% and ' + (100 * b).toFixed(0) + '% burnt');
  const s = make({ seed: 6 }, { temp: 10, swing: 0, rain: 0, cloud: 0 }); s.callWeather('snow', 20); run(s, 15); let sn = 0; for (const q of s.snow) sn += q; check('snow falls when it is called up, and stops after', sn > 0 && (run(s, 60), s.events.length === 0 && s.T > 5), (sn / s.N).toFixed(0) + ' mm deep as water');
}
if (!only || only === 4 || only === 5) { // Restart after kill all.
  const names = Object.keys(CL).filter((_, k) => !only || (k % 2 === only - 4)); let lasts = 0, hunters = 0, all = 0; const out = [];
  for (const n of names) for (const seed of [41, 42]) { const w = make({ seed, arrivals: false }, climate(n)); run(w, 300); w.killAll(); w.restart(); run(w, 5 * 365); all++; if (w.n > 20) lasts++; const f = w.species.find(s => s.name === 'Night fox').n; if (f > 1) hunters++; out.push(n + ' ' + w.n + (f ? ' with ' + f + ' hunters' : '')); }
  check('restart: animals still live there after 5 years', lasts >= all - 1, lasts + ' of ' + all + ' worlds, hunters in ' + hunters + ': ' + out.join(', '));
}
console.log(failed ? failed + ' failed' : 'All passed'); process.exitCode = failed ? 1 : 0;
