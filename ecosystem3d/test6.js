/* Run with: node ecosystem3/test6.js
   Kinds of land: painting, matter and water, what the ground does, and that a world without them is untouched. */
'use strict';
const E = require('./world.js'), X = require('./disasters.js'), P = require('./people.js'), B = require('./beast.js'), J = require('./jump.js');
let failed = 0; const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (note ? '  (' + note + ')' : '')); };
const make = (seed, lands, more) => { const w = E.World(Object.assign({ seed, W: 112, H: 96, cap: 3500, lands, arrivals: false }, more)); X.add(w); P.add(w, { cap: 400 }); B.add(w); w.start(lands === 'empty' ? 0 : 16); return w; }, run = (w, d) => { for (let i = 0; i < d; i++) w.step(); };
const share = (w, k) => { let n = 0; for (let i = 0; i < w.N; i++) if (w.landAt(i) === k) n++; return n / w.N; };

// Every kind can be painted, and is then called by its name.
{ const w = make(2, false); run(w, 100); for (const k of Object.keys(E.LANDS)) { w.paint(k, 56, 48, 9); let n = 0, all = 0; w.cellsNear(56, 48, 5, i => { all++; if (w.landAt(i) === k) n++; }); check(E.LANDS[k] + ': a square you paint gets that name', n / all > 0.9, Math.round(100 * n / all) + '%'); } }
// Matter and water add up through painting, disasters, animals and people. Nothing goes below zero.
{ const w = make(3, true); w.people.arrive(); const m0 = w.matter() - w.added, h0 = w.waterHeld(); w.waterIn = w.waterOut = 0; let r = 1; const at = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let k = 0; k < 60; k++) { const L = Object.keys(E.LANDS).concat('tree', 'clear', 'water', 'shrub'); w.paint(L[k % L.length], 112 * at(), 96 * at(), 2 + 9 * at()); if (k % 6 === 0) w.disaster(Object.keys(X.KINDS)[(k / 6) % 9 | 0], 0.7); if (k % 9 === 0) w.callWeather(Object.keys(E.SKY)[(k / 9) | 0], 8, { s: 0.7 }); run(w, 8); }
  const m = Math.abs(w.matter() - w.added - m0) / m0, h = Math.abs(w.waterHeld() - h0 - w.waterIn + w.waterOut) / w.waterIn; let least = 0; for (const q of ['soil', 'grass', 'shrub', 'tree', 'litter', 'flesh', 'fungi', 'water', 'snow']) for (const v of w[q]) if (!(v >= least)) least = v;
  check('matter and water add up', m < 1e-10 && h < 1e-9 && least > -1e-9, m.toExponential(1) + ', ' + h.toExponential(1) + ', least ' + least.toExponential(1)); }
// Clear puts plain ground back, at its old height.
{ const w = make(4, 'empty'), was = Float64Array.from(w.height); w.restart && 0; const v = E.World({ seed: 4, W: 112, H: 96 }), high = Float64Array.from(v.height); for (const k of ['snowy', 'rocky', 'lake', 'wetland', 'desert']) v.paint(k, 50, 50, 8); v.paint('clear', 50, 50, 14); let off = 0; for (let i = 0; i < v.N; i++) off = Math.max(off, Math.abs(v.height[i] - high[i])); check('clearing gives the old height back', off < 1e-9, off.toExponential(1)); }
// What the ground does.
{ const w = make(5, false), mean = (f, x) => { let t = 0, n = 0; w.cellsNear(x, 48, 6, i => { t += f(i); n++; }); return t / n; }; w.paint('meadow', 20, 48, 9); w.paint('desert', 45, 48, 9); w.paint('forest', 70, 48, 9); w.paint('snowy', 95, 48, 9); let wet = 0, dry = 0; for (let d = 0; d < 365; d++) { w.step(); wet += mean(i => w.water[i], 20); dry += mean(i => w.water[i], 45); }
  check('sand in the rain shadow stays much drier than a meadow', dry < 0.5 * wet, Math.round(dry / 365) + ' against ' + Math.round(wet / 365) + ' mm'); const day = w.day; while (w.day % 365 !== 200) w.step(); const T = i => w.tempAt(i) + 6.5 * w.height[i];
  check('in July the forest is cooler than the meadow and the desert is hotter', mean(T, 70) < mean(T, 20) - 1 && mean(T, 45) > mean(T, 20) + 2, [70, 20, 45].map(x => mean(T, x).toFixed(1)).join(', ') + ' °C'); check('the snowy top is far colder', mean(T, 95) < mean(T, 20) - 8, mean(T, 95).toFixed(1) + ' °C'); }
// A forest lives on by itself for 15 years, and thins where it gets no rain.
{ const w = make(6, 'empty'), full = v => { for (let x = 5; x < 112; x += 8) for (let y = 5; y < 96; y += 8) v.paint('forest', x, y, 7); }; full(w); run(w, 15 * 365); const v = make(6, 'empty'); v.climate.rain = 0.4; full(v); run(v, 15 * 365); check('a forest lives on where it rains and thins where it is dry', share(w, 'forest') > 0.7 && share(v, 'forest') < 0.6 * share(w, 'forest'), Math.round(100 * share(w, 'forest')) + '% and ' + Math.round(100 * share(v, 'forest')) + '%'); }
// Saving, and the jump.
{ const w = make(7, true); run(w, 100); const v = make(8, false); v.load(structuredClone(w.save())); run(w, 60); run(v, 60); check('a saved world with many kinds of land goes on the same', w.n === v.n && w.matter() === v.matter()); const m = w.matter() - w.added; J.leap(w, 50 * 365); check('a jump keeps the matter and the forest', Math.abs(w.matter() - w.added - m) / m < 1e-9 && share(w, 'forest') > 0.1, Math.round(100 * share(w, 'forest')) + '% forest'); }
console.log(failed ? failed + ' failed' : 'All passed'); process.exit(failed ? 1 : 0);
