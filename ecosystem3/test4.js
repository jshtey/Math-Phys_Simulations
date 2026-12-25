/* Checks for the lab's wide ranges, the real animals and people from the lab: node test4.js */
'use strict';
const Eco = require('./world.js'), X = require('./disasters.js'), F = require('./people.js'), J = require('./jump.js'), B = require('./beast.js'), Z = require('./animals.js');
const { GENES, NG, E_WET } = Eco; let bad = 0;
const check = (t, ok, more = '') => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + t + (more ? '  (' + more + ')' : '')); };
const make = (seed, c, o = {}) => { const w = Eco.World({ seed, W: 112, H: 96, cap: 3500, arrivals: false, ...o }); X.add(w); F.add(w, { cap: 400 }); B.add(w); if (c) w.climate = { temp: c[0], swing: c[1], rain: c[2], cloud: c[3] }; return w; };
function books(w, m0, h0) {
  const all = w.matter(), dm = Math.abs(all - m0 - w.added) / all, dh = Math.abs(w.waterHeld() - h0 - w.waterIn + w.waterOut) / w.waterIn; let e = 0;
  for (let i = 0; i < w.n; i++) { const a = w.a; e = Math.max(e, Math.abs(a.got[i] - a.spent[i] - a.given[i] - a.m[i] * E_WET) / Math.max(1, a.got[i])); }
  for (const p of w.people.list) e = Math.max(e, Math.abs(p.got - p.spent - p.given - p.m * E_WET) / Math.max(1, p.got)); return [dm, dh, e];
}
const fine = b => b[0] < 1e-10 && b[1] < 1e-10 && b[2] < 1e-9, tell = b => 'matter ' + b[0].toExponential(1) + ', water ' + b[1].toExponential(1) + ', energy ' + b[2].toExponential(1);
{ // Each gene at each end of its slider, all in one world, then a jump
  for (const side of [0, 1]) {
    const w = make(40 + side, [16, 6, 2.2, 0.4]), m0 = w.matter(), h0 = w.waterHeld();
    GENES.forEach((g, k) => { const v = Eco.PLAIN.slice(); v[k] = g.reach[side]; w.release(v, 10, 6 * k, 5 * k); }); w.release(GENES.map(g => g.reach[side]), 8, 50, 50);
    for (let d = 0; d < 500; d++) w.step(); const b = books(w, m0, h0); let out = 0, odd = 0; for (let i = 0; i < w.n; i++) for (let k = 0; k < NG; k++) { const v = w.gene(i, k); if (!(v >= GENES[k].reach[0] && v <= GENES[k].reach[1])) odd++; if (v < 0 || v > 1) out++; }
    check((side ? 'highest' : 'lowest') + ' end of every slider: books balance, no gene leaves its range', fine(b) && !odd, tell(b) + ', ' + w.n + ' alive, ' + out + ' genes past the wild range');
    J.leap(w, 3650); let ok = true; for (let i = 0; i < w.n; i++) if (!(w.a.m[i] > 0)) ok = false; for (let d = 0; d < 30; d++) w.step(); check('  and it can jump 10 years', ok && Number.isFinite(w.matter()), w.n + ' alive');
  }
}
{ // Prices: what the budget says at the ends
  const T = 15; let ok = true; for (let k = 0; k < NG; k++) for (const v of GENES[k].reach) { const g = Eco.PLAIN.slice(); g[k] = v; const b = Eco.budget(g, T); if (![b.total, b.limit, b.baby, b.brood, b.life].every(q => Number.isFinite(q) && q > 0)) { ok = false; console.log(GENES[k].name, v, b); } } check('the cost of living is a real number at every end', ok);
}
{ // Real animals
  const w = make(50), s = Z.release(w, Z.LIST[0], 10, 20, 20), t = Z.release(w, Z.LIST[0], 10, 40, 40); check('two releases of one real animal are one species', s === t && s.name === 'Rabbit');
  const names = Z.LIST.map(a => a.name); check('24 real animals, each with its own genes', Z.LIST.length === 24 && new Set(names).size === 24 && Z.LIST.every(a => Z.same(a.genes) === a));
  let worst = 0; for (const a of Z.LIST) { const b = Eco.budget(a.genes, 15), rel = (p, q) => Math.abs(p / q - 1); worst = Math.max(worst, rel(GENES[0].to(a.genes[0]), a.kg), rel(b.brood, a.gap), a.life ? rel(b.life, a.life) : 0); } check('weight, life and litter gap come out as published', worst < 0.01, 'worst ' + (100 * worst).toFixed(2) + '%');
  w.rename(); check('unchanged, it keeps its name', s.name === 'Rabbit' && s.real === 'Rabbit'); for (let i = 0; i < w.n; i++) for (let q = 0; q < 2 * NG; q++) if (q >> 1 !== 7) { const j = 2 * NG * i + q; w.a.genes[j] += w.a.genes[j] > 0.5 ? -0.2 : 0.2; }
  w.rename(); check('changed past the breeding limit, it gets a new name', !s.real && s.was === 'Rabbit' && s.name !== 'Rabbit', s.name); check('a new release is a new rabbit', Z.release(w, Z.LIST[0], 5, 60, 60) !== s && w.species[w.species.length - 1].name === 'Rabbit');
}
{ // People from the lab
  const w = make(60, [11, 9, 2.2, 0.45]); w.start(16); const m0 = w.matter() - w.added, h0 = w.waterHeld(), P = w.people, big = { size: 2, speed: 3, life: 2, kids: 1.5, cold: 10, hunt: 5 }; P.arrive(); P.release(big, 30, 30);
  const c = P.list.filter(p => p.tr); check('a released camp has the traits, the others stay ordinary', c.length === 12 && P.list.length > 12 && c.filter(p => p.age > 18 * 365).every(p => Math.abs(p.m / (2 * F.GROWN) - 1) < 0.01), c.filter(p => p.age > 18 * 365).map(p => Math.round(p.m)).join(' ') + ' kg, grown ordinary ' + F.GROWN);
  for (let d = 0; d < 700; d++) w.step(); let b = books(w, m0, h0); check('two years with them: books balance', b[0] < 1e-10 && b[2] < 1e-9, tell(b));
  P.change({ size: 0.5, speed: 1, life: 1, kids: 1, cold: 0, hunt: 1 }); b = books(w, m0, h0); check('everyone shrunk to half: books balance', b[0] < 1e-10 && b[2] < 1e-9, tell(b)); P.change({ size: 1, speed: 1, life: 1, kids: 1, cold: 0, hunt: 1 }); check('back to ordinary: no traits left', P.list.every(p => !p.tr));
}
{ let up = 0, n = 0; for (let s = 0; s < 3; s++) { const w = make(70 + s, [16, 4, 2.5, 0.4]); w.start(16); w.people.best = 3; w.people.release({ size: 1.5, speed: 1, life: 1, kids: 2, cold: 0, hunt: 1 }, 40, 40, 20); const old = new Set(w.people.list.map(p => p.id)); for (let d = 0; d < 1400; d++) w.step(); for (const p of w.people.list) if (!old.has(p.id)) { n++; up += p.tr ? p.tr.size : 1; } if (s === 2) { const w2 = make(1); w2.load(JSON.parse(JSON.stringify(w.save()))); check('saved and loaded, people keep their traits', w2.people.list.every((p, k) => JSON.stringify(p.tr) === JSON.stringify(w.people.list[k].tr))); J.leap(w, 7300); const l = w.people.list; check('after a jump of 20 years people are still like them', !l.length || (w.people.middle() && w.people.middle().size > 1.2), l.length + ' people'); } }
  check('children take after their parents', n > 5 && Math.abs(up / n - 1.5) < 0.1, n + ' children and joiners, size ' + (up / n).toFixed(2) + '×'); }
{ // Vorrgash
  const w = make(80, [11, 9, 2.2, 0.45]); w.start(16); w.people.arrive(); for (let d = 0; d < 400; d++) w.step(); const m0 = w.matter() - w.added, b = w.unleash(); check('only one at a time', b && !w.unleash()); for (let d = 0; d < 60; d++) w.step();
  check('Vorrgash kills animals and people, books balance', b.kills + b.people > 8 && b.people > 5 && Math.abs(w.matter() - w.added - m0) / w.matter() < 1e-10 && Math.abs(b.got - b.spent - b.m * E_WET) / b.got < 1e-9, b.kills + ' animals, ' + b.people + ' people, matter ' + (Math.abs(w.matter() - w.added - m0) / w.matter()).toExponential(1) + ', energy ' + (Math.abs(b.got - b.spent - b.m * E_WET) / b.got).toExponential(1));
  const v = make(80); v.load(structuredClone(w.save())); check('saved and loaded, it is still there', v.beasts.length === 1 && v.beasts[0].kills === b.kills); v.slay('you'); check('killed by the button, its body stays', !v.beasts.length && Math.abs(v.matter() - v.added - m0) / v.matter() < 1e-10);
  J.leap(w, 3650); check('a jump works out its days until it is dead', !w.beasts.length && w.beastEnd && Math.abs(w.matter() - w.added - m0) / w.matter() < 1e-4, w.beastEnd && w.beastEnd.days + ' days, ' + w.beastEnd.why);
}
{ // Vorrgash against an army, with a target, and on a rampage
  const field = (n, seed) => { const w = Eco.World({ seed, W: 160, H: 100, cap: 3000, arrivals: false }); X.add(w); F.add(w, { cap: 700 }); B.add(w); w.climate = { temp: 16, swing: 4, rain: 2.5, cloud: 0.4 }; w.start(12); const K = F.KINDS.find(k => k.name === 'Monster hunters'); if (n) w.people.release({ ...K.tr, kind: K.name }, 80, 50, n, 1); else w.people.arrive(); for (let d = 0; d < 60; d++) w.step(); return w; };
  const fight = n => { const w = field(n, 5), m0 = w.matter() - w.added; w.unleash(20, 20); for (let d = 0; d < 100 && w.beasts.length; d++) w.step(); return [w.beastEnd && w.beastEnd.why === 'beaten', w.people.list.length, Math.abs(w.matter() - w.added - m0) / w.matter()]; }, a1 = fight(200), a2 = fight(360);
  check('200 monster hunters lose, 360 win, and the books balance', !a1[0] && a2[0] && a1[2] < 1e-10 && a2[2] < 1e-10, a2[1] + ' of 360 left');
  const w = field(0, 6), m0 = w.matter() - w.added, n0 = w.n; w.unleash(20, 20, 1, { type: 'people' }); let d = 0; while (w.beasts.length && d++ < 200) w.step(); check('sent after people it leaves the animals alone, then vanishes', w.beastEnd.why === 'done' && w.beastEnd.kills === 0 && !w.people.list.length && Math.abs(w.matter() - w.added - m0) / w.matter() < 1e-10, w.beastEnd.people + ' people in ' + w.beastEnd.days + ' days, ' + n0 + ' animals before, ' + w.n + ' after');
  { const u = field(0, 8), b = u.unleash(20, 20); let most = 0, day = 0, ex = 20, ey = 20; const far = (p, q) => Math.hypot(u.apart(p[0], q[0], u.W), u.apart(p[1], q[1], u.H)); for (let k = 0; k < 120 && u.beasts.length; k++) { u.step(); most = Math.max(most, far([ex, ey], b.trail[0])); let sum = 0; for (let i = 1; i < b.trail.length; i++) { const d = far(b.trail[i - 1], b.trail[i]); most = Math.max(most, d); sum += d; } day = Math.max(day, sum); ex = b.x; ey = b.y; } check('it walks every step of its way, and never jumps', most <= 4.001 && day <= 16.001, 'longest step ' + most.toFixed(1) + ' squares, longest day ' + day.toFixed(1)); }
  { const u = field(0, 6), folk0 = u.people.list.length, animals = u.n, t = u.unleash(20, 20, 1, { type: 'people' }); u.rampage(t); const wreck0 = u.people.wrecked; for (let k = 0; k < 15 && u.beasts.length; k++) u.step(); check('on a rampage with a target it hurts only its target', t.kills === 0 && t.people > 0 && u.people.wrecked === wreck0, t.people + ' of ' + folk0 + ' people, 0 of ' + animals + ' animals, 0 homes'); }
  { const u = field(350, 9); u.unleash(150, 50); let bad = 0, cross = 0; const last = new Map(); for (let k = 0; k < 60; k++) { u.step(); for (const p of u.people.list) { if (!(p.x >= 0 && p.x < u.W && p.y >= 0 && p.y < u.H)) bad++; const q = last.get(p.id); if (q && Math.abs(p.x - q) > 61) cross++; last.set(p.id, p.x); } for (let i = 0; i < u.n; i++) { if (!(u.a.x[i] >= 0 && u.a.x[i] < u.W && u.a.y[i] >= 0 && u.a.y[i] < u.H)) bad++; if (Math.abs(u.a.x[i] - u.a.px[i]) > u.W / 2) cross++; } } check('nobody leaves the map or crosses to the other side', !bad && !cross); }
  const v = field(0, 7), m1 = v.matter() - v.added, b = v.unleash(20, 20); v.rampage(b); for (let k = 0; k < 16; k++) v.step(); check('a rampage ends, and then it must rest', b.rage === 0 && !v.rampage(b) && b.kills + b.people > 5 * 16 * 0.5 && Math.abs(v.matter() - v.added - m1) / v.matter() < 1e-10, b.kills + ' animals, ' + b.people + ' people');
}
{ // Ready-made people
  const w = make(81, [16, 4, 2.5, 0.4]); w.start(16); const P = w.people, K = F.KINDS; P.release({ ...K[5].tr, kind: K[5].name }, 30, 30, 12, K[5].level); P.release({ ...K[2].tr, kind: K[2].name }, 80, 60, 12, K[2].level);
  check('two kinds of people side by side', P.kinds().length === 2 && P.camps.some(c => c.level >= 2)); for (let d = 0; d < 1100; d++) w.step(); const k = P.kinds(); check('after three years everyone still has a kind', k.length && k.every(q => q[0]), k.map(q => q.join(' ')).join(', '));
}
console.log(bad ? bad + ' failed' : 'All passed'); process.exit(bad ? 1 : 0);
