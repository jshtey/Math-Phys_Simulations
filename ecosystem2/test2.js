/* Run with: node ecosystem2/test2.js
   What is new since V1: people, disasters, called-up weather, new genes, restart and kill all. Add a number to run one part (1 to 6). */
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
  for (let y = 0; y < 72; y++) { for (let d = 0; d < 90; d++) { w.step(); books(); } for (const c of w.people.camps) c.level = Math.min(P.TOP, c.level + 0.15); w.disaster(KINDS[y % KINDS.length], (y % 5) / 4 * 0.6); w.callWeather(skies[y % skies.length], 25); fired++; for (const k of ['soil', 'grass', 'shrub', 'litter', 'flesh', 'fungi', 'water', 'snow']) for (const v of w[k]) if (!(v >= least)) least = v; if (w.n < 50) w.restart(); if (!w.people.list.length) w.people.arrive(); }
  w.people.list.forEach(settle); bodies = w.people.mass();
  const all = w.matter(), dm = Math.abs(all - m0 - w.added) / all, dh = (books(), Math.abs(w.waterHeld() - h0 - hin + hout) / hin);
  check('matter adds up with people and ' + fired + ' disasters over 18 years', dm < 1e-10, dm.toExponential(1) + ' of the total'); check('water adds up too', dh < 1e-10, dh.toExponential(1));
  check('energy adds up for each person', bad < 1e-9 && n > 100, n + ' people, worst ' + bad.toExponential(1)); check('energy adds up for each animal that dies', worst < 1e-9, worst.toExponential(1));
  check('the weight of people is kept right', Math.abs(bodies - w.peopleMass) < 1e-5 * bodies + 1e-6, (bodies - w.peopleMass).toExponential(1) + ' kg'); check('no amount is negative or broken', least > -1e-9, String(least));
  check('people went through the ages', w.people.best > 6, 'reached ' + P.AGES[Math.floor(w.people.best)].name);
  const before = w.matter(), k = w.killAll(); check('kill all: nobody left, and matter stays the same', w.n === 0 && !w.people.list.length && Math.abs(w.matter() - before) / before < 1e-10, k.join(' animals, ') + ' people');
}
if (!only || only === 2) { // Numbers from published work.
  const near = (v, t, d) => Math.abs(v - t) <= d, A = P.AGES;
  check('foragers of 15 have 37.7 years left on average', near(P.expect(15, A[0].ill), 37.7, 0.3), P.expect(15, A[0].ill).toFixed(1));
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
  for (const n of names) for (const seed of [41, 42, 43, 44]) { const w = make({ seed, arrivals: false }, climate(n)); run(w, 300); w.killAll(); w.restart(); if (w.people.list.length < 12) all += 100; run(w, 5 * 365); all++; if (w.n > 20) lasts++; const fox = w.species.find(s => s.name.startsWith('Shadow fox')), f = fox ? fox.n : 0; if (f > 1) hunters++; out.push(n + ' ' + w.n + (f ? ' with ' + f + ' hunters' : '')); }
  check('restart: people come back, and animals still live there after 5 years', lasts >= all - 1 && hunters >= all / 3, lasts + ' of ' + all + ' worlds, hunters in ' + hunters + ': ' + out.join(', '));
}
if (!only || only === 6) { // V2: dates, camps, tame animals, attacks, splits, relatives, fur and energy saving.
  let l = 0; const at = []; for (const y of [1000, 5500, 7050, 7300, 8700, 9909, 12000]) at.push(P.AGES[Math.floor(P.later(0, y + 0.01))].name);
  check('the ages come at their real dates', at.join() === 'Stone Age hunters,First farmers,Copper Age,Bronze Age,Iron Age,Medieval,Medieval' && P.dateOf(P.later(0, 10000)) === 501 && P.dateOf(P.later(0, 5500)) === -4000 && P.dateOf(P.later(0, 1e6)) >= 1498, 'AD ' + P.dateOf(P.later(0, 10000)) + ' after 10,000 years');
  const w = make({ seed: 11, arrivals: false }, climate('Mild')); w.start(16); w.people.arrive(); run(w, 730); l = w.people.camps[0].level; check('day by day, people learn at the same pace', Math.abs(l - 0.002) < 1e-4, 'level ' + l.toFixed(5) + ' after 2 years, 0.00200 expected');
  const v = make({ seed: 12 }, climate('Mild')); const g = E.PLAIN.slice(); g[6] = 0.6; g[4] = 0.55; g[13] = 0.6; for (let k = 0; k < 4; k++) v.release(g, 60, 20 + 25 * k, 48); run(v, 200); v.people.best = 3; v.people.arrive(); const m0 = v.matter() - v.added; let most = 0; for (let d = 0; d < 1500; d++) { v.step(); let t = 0; for (let i = 0; i < v.n; i++) if (v.a.tame[i]) t++; most = Math.max(most, t); }
  check('farmers tame animals, and matter still adds up', v.people.tamed > 0 && most > 1 && Math.abs(v.matter() - v.added - m0) / m0 < 1e-10, v.people.tamed + ' tamed, at most ' + most + ' at a time'); check('people live in many camps', v.people.camps.length >= 4, v.people.camps.length + ' camps');
  const d = make({ seed: 13, arrivals: false }, climate('Mild')); d.people.arrive(); const wolf = E.PLAIN.slice(); wolf[0] = 0.6; wolf[3] = 0.6; for (const c of d.people.camps) d.release(wolf, 25, c.x, c.y); run(d, 120); check('large hunters attack people', d.people.attacks > 0, d.people.attacks + ' attacks, ' + (d.people.deaths.animals || 0) + ' killed');
  const small = make({ seed: 13, arrivals: false }, climate('Mild')); small.people.arrive(); const mouse = wolf.slice(); mouse[0] = 0; for (const c of small.people.camps) small.release(mouse, 60, c.x, c.y); for (const p of small.people.list) p.age = Math.max(p.age, 20 * 365); run(small, 60); let baby = small.people.births; check('tiny hunters do not attack grown people', baby > 0 || !small.people.attacks);
  // Two groups made too different to breed are told apart. Two that can breed are not.
  const two = off => { const s = make({ seed: 14, arrivals: false }, climate('Mild')); s.release(E.PLAIN, 60, 50, 50); for (let i = 0; i < 30; i++) for (let k = 0; k < 2 * E.NG; k++) if ((k >> 1) !== 7 && s.a.genes[2 * E.NG * i + k] !== undefined) s.a.genes[2 * E.NG * i + k] = E.PLAIN[k >> 1] + (E.PLAIN[k >> 1] > 0.5 ? -off : off); s.day = 364; s.step(); return s; };
  const far = two(0.3), near = two(0.05); check('a species splits when two groups cannot breed any more', far.species.length === 2 && far.species[1].parent === 0 && far.species[1].n > 20, far.species.map(s => s.name + ' ' + s.n).join(', ')); check('and stays one when they can', near.species.length === 1);
  const c = far.cousin(E.PLAIN); let t = 0; c.forEach((x, k) => { if (k !== 7) t += (x - E.PLAIN[k]) ** 2; }); check('a relative from outside cannot breed with its parent species', Math.sqrt(t / (E.NG - 1)) > 0.15);
  for (const jump of [false, true]) { const k = make({ seed: 22 }, climate('Mild')); k.start(16); k.people.arrive(); run(k, 60); k.killAll(); if (jump) require('./jump.js').leap(k, 36500); else run(k, 10 * 365); const left = k.n + k.people.list.length; k.restart(); check('after Kill all nothing comes by itself, ' + (jump ? 'in a jump of 100 years' : 'day by day for 10 years'), left === 0 && k.n > 15 && k.people.list.length > 0 && !k.still, left + ' alive, then ' + k.n + ' after Restart'); }
  { const near = q => { let t = 0; for (const c of q.people.camps) q.near(c.x, c.y, 10, i => { if (!q.a.tame[i]) t++; }); return t / q.people.camps.length; }, go = ages => { const q = make({ seed: 32, arrivals: false }, climate('Rainforest')); q.start(16); q.killAll(); q.restart(); run(q, 900); const d0 = q.day, b0 = q.matter() - q.added; for (let k = 0; k < ages; k++) q.people.evolve(); const still = q.day === d0; run(q, 365); let t = 0; for (let k = 0; k < 365; k++) { q.step(); t += near(q) / 365; } return [t, still, q, Math.abs(q.matter() - q.added - b0) / b0]; };
    const [t0, , q0] = go(0), [t6, still, q6, off] = go(6); check('clearing animals keeps the books of matter', off < 1e-9 && q6.people.cleared > 20, q6.people.cleared + ' cleared, off by ' + off.toExponential(0)); check('evolving people takes no time, and later ages keep their camps clearer', still && t6 < 0.7 * t0 && !q0.people.cleared && Math.floor(q6.people.camps[0].level) === 6, t0.toFixed(1) + ' wild animals near a camp for cave people, ' + t6.toFixed(1) + ' for medieval');
    const p = make({ seed: 32, arrivals: false }, climate('Rainforest')); p.start(16); p.killAll(); p.restart(); run(p, 900); p.later = null; const m0 = p.matter() - p.added, e0 = p.species.reduce((t, s) => t + s.deaths.eaten, 0), h = p.predator().s; run(p, 365); const e1 = p.species.reduce((t, s) => t + s.deaths.eaten, 0) - e0; check('a perfect predator hunts, and the books balance', e1 > 100 && p.n > 20 && Math.abs(p.matter() - p.added - m0) < 1e-6 * m0, e1 + ' eaten in a year by ' + h.name + ', ' + p.n + ' animals left'); }
  for (const kind of ['fire', 'flood', 'tornado', 'quake', 'volcano', 'meteor']) {
    const q = make({ seed: 100, arrivals: false }, climate('Mild')); q.start(16); q.people.arrive(); for (let k = 0; k < 3; k++) q.people.evolve(); run(q, 200); const c = q.people.camps.slice().sort((p, r) => r.n - p.n)[0], m0 = q.matter() - q.added, food = c.store; q.disaster(kind, 1, c.x, c.y); const down = c.houses.filter(h => h.down).length, all = c.houses.length, left = c.store; q.bury(); run(q, 60);
    check('a huge ' + kind + ' wrecks the settlement it hits', down >= all / 2 && left < 0.8 * food && Math.abs(q.matter() - q.added - m0) < 1e-6 * m0, down + ' of ' + all + ' homes down, ' + Math.round(100 * left / food) + '% of the food left');
  }
  const nm = make({ seed: 21 }, climate('Mild')); nm.start(16); for (let k = 0; k < 400; k++) { nm.release(nm.randomGenes(), 1, 50, 50); if (k % 40 === 39) run(nm, 30); } const names = nm.species.map(s => s.name); check('every species has a name of its own', new Set(names).size === names.length && names.every(t => t.length <= 28), names.length + ' species, ' + names.filter(t => /\d/.test(t)).length + ' with a number');
  // Things put on the map.
  const b = make({ seed: 15 }, climate('Mild')); b.start(8); run(b, 200); const J = require('./jump.js'), m1 = b.matter() - b.added, h1 = b.waterHeld() - b.waterIn + b.waterOut, wet = () => { let q = 0, n = 0; b.cellsNear(40, 40, 5, i => { q += b.water[i]; n++; }); return q / n; }, was = wet();
  for (const k of ['water', 'grass', 'shrub', 'lake', 'clear', 'grass']) b.paint(k, 80, 60, 6); b.paint('lake', 40, 40, 7); const books = [Math.abs(b.matter() - b.added - m1) / m1, Math.abs(b.waterHeld() - b.waterIn + b.waterOut - h1) / h1]; run(b, 730);
  const lake = wet(); check('what you put on the map is in the books', books[0] < 1e-12 && books[1] < 1e-9 && Math.abs(b.matter() - b.added - m1) / m1 < 1e-10, books.map(x => x.toExponential(0)).join(', ')); J.leap(b, 365 * 1000); const after = wet(); check('a lake stays in a mild climate, also after a jump of 1,000 years', lake > 1000 && after > 1000, `${was.toFixed(0)} mm before, ${lake.toFixed(0)} after 2 years, ${after.toFixed(0)} after the jump`);
  const but = (k, x, T) => { const q = E.PLAIN.slice(); q[k] = x; return E.budget(q, T); }; check('fur saves energy in the cold and costs it in the heat', but(16, 1, -20).total < but(16, 0.252, -20).total && but(16, 1, 30).total > but(16, 0.252, 30).total); check('energy saving lowers the daily limit of food', but(17, 1, 10).limit < but(17, 0, 10).limit);
}
console.log(failed ? failed + ' failed' : 'All passed'); process.exitCode = failed ? 1 : 0;
