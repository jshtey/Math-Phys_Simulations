/* The page's worker: one land, one life map on it, at most one living patch cut out of it.
   Time runs at one of these speeds: days (with a patch open), years (the map alone), ages (the land changes too). One small piece of work at a time, so that orders from the page are heard in between. */
'use strict';
importScripts('land/plates.js', 'land/mountain.js', 'eco/world-land.js', 'handoff.js', 'daywater.js', 'visit.js', 'region.js', 'sites.js', 'herds.js', 'places.js', 'evolve.js', 'lifemap.js', 'zoom.js', 'history.js');
const Router = Mountain.Router, SIZE = { width: 800, height: 500 }, NG = Eco.NG, post = (m, t) => postMessage(m, t || []), now = () => performance.now();
let region = null, land = null, map = null, zoom = null, ages = null, herd = null, spot = null, on = true, speed = 'days', pace = 30, target = 0, born = 0, start = 'all', gene = 0, orders = [], wake = null, shape = 0, first = 0, matter0 = 0, drawn = 0, debt = 0, last = 0, rate = { t: 0, days: 0, v: 0 }, waiting = false, rebuilt = false;

/* ---- helpers for the genes. Without them, or if one fails, the work is done here */
const helpers = []; { const n = Math.max(0, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)); for (let k = 0; k < n; k++) try { const w = new Worker('genes.js'); w.onmessage = ({ data: m }) => { if (m.ready) helpers.push(w); else if (w.done) w.done(m.answers); }; w.onerror = () => { const i = helpers.indexOf(w); if (i >= 0) helpers.splice(i, 1); if (w.done) w.done(null); }; } catch (e) { break; } }
async function measure(jobs) { const team = helpers.slice(), here = part => part.map(j => Evolve.slopes(map.H, j)); if (!team.length || jobs.length < 4) { const out = []; for (let i = 0; i < jobs.length; i++) { out.push(Evolve.slopes(map.H, jobs[i])); if (i % 4 === 3) await breath(); } return out; }
  const size = Math.ceil(jobs.length / team.length), parts = team.map((w, k) => jobs.slice(k * size, (k + 1) * size)), got = await Promise.all(team.map((w, k) => parts[k].length ? new Promise(ok => { w.done = a => { w.done = null; ok(a || here(parts[k])); }; w.postMessage({ jobs: parts[k] }); }) : [])); return got.flat(); }

/* ---- what the page sees */
const say = e => post({ type: 'error', text: String(e && e.message || e) });
function showLand(final) { const L = land, N = L.nx * L.ny; let sea = 0, wet = 0, top = -1e9, ice = 0; const lakes = new Set(); for (let i = 0; i < N; i++) { if (L.body[i] === -2) sea++; else if (L.body[i] >= 0) { wet++; lakes.add(L.body[i]); } if (L.ground[i] > top) top = L.ground[i]; if (L.ice[i] > 5) ice++; }
  const f = { type: 'land', final, year: L.year, from: first, target, nx: L.nx, ny: L.ny, cell: L.cell, temp: L.temp, lapse: L.lapse, ground: L.ground.slice(), ice: L.ice.slice(), water: L.water.slice(), body: L.body.slice(), to: L.to.slice(), flow: L.flow.slice(), sea: sea / N, wet: wet / N, lakes: lakes.size, top, ice5: ice / N }; if (final) f.sites = { strait: Sites.strait(L, SIZE5), lake: Sites.lake(L, SIZE5), river: Sites.river(L, SIZE5) }; post(f, [f.ground.buffer, f.ice.buffer, f.water.buffer, f.body.buffer, f.to.buffer, f.flow.buffer]); }
const SIZE5 = Object.assign({ cell: 5 }, SIZE);
function showMap(force) { if (!map || !herd) return; const t = now(); if (!force && t - drawn < (speed === 'days' ? 400 : 120)) return; drawn = t; const { N, P, w, squares } = map, m = { type: 'map', years: map.passed + map.days / 365 * map.o.pace, day: w.day % 365, land: land.year, speed, total: zoom ? zoom.total() : map.tally(herd), rate: rate.v, number: new Float32Array(N), plants: new Float32Array(N), gene: new Float32Array(N), which: gene, short: map.short };
  for (let p = 0; p < N; p++) { const all = P.squares[p], n = squares[p] > 0 ? herd.size[p] / squares[p] : patchIn(p); m.number[p] = n * 40000; m.plants[p] = (w.grass[p] + w.shrub[p]) / 25; m.gene[p] = n * all >= 1 ? herd.z[p * NG + gene] : NaN; }        // animals for each square km
  if (rebuilt || force === 'all') { m.place = P.place.slice(); m.height = Float32Array.from(P.height); rebuilt = false; } post(m); }
const patchIn = p => { if (!zoom || !zoom.cells.has(p)) return 0; const w = zoom.v.w; let n = 0; for (let i = 0; i < w.n; i++) if (zoom.place[w.cellOf(w.a.x[i], w.a.y[i])] === p) n++; return n / zoom.cells.get(p).length; };
// Once a year: the herd's numbers, and for every gene its mean and where the middle 80% of all animals lie, by the mean of their place
function sample() { const { N } = map, g = [], n = herd.total; for (let k = 0; k < NG; k++) { const l = []; for (let p = 0; p < N; p++) if (herd.size[p] > 0) l.push([herd.z[p * NG + k], herd.size[p]]); l.sort((a, b) => a[0] - b[0]); let s = 0, lo = NaN, hi = NaN, m = 0; for (const [z, c] of l) { m += z * c; if (!(lo === lo) && s + c >= 0.1 * n) lo = z; if (!(hi === hi) && s + c >= 0.9 * n) hi = z; s += c; } g.push(l.length ? [m / s, lo, hi === hi ? hi : lo] : null); } let here = 0, dry = 0; for (let p = 0; p < N; p++) { dry += map.P.points[p]; if (herd.size[p] >= 1) here += map.P.points[p]; }
  post({ type: 'sample', t: map.passed, deep: !!ages, n: zoom ? zoom.total() : n, kg: map.weight(herd), g, here: here / dry, gap: (zoom ? zoom.matter() : map.matter()) / matter0 - 1 }); }
function showPatch() { const v = zoom.v, p = v.P, N = v.W * v.H, m = { type: 'patch', x: p.x, y: p.y, W: v.W, H: v.H, gx: p.gx, gy: p.gy, ground: p.ground.slice(), body: Int32Array.from({ length: N }, (_, i) => p.body[((i / v.W | 0) + 1) * p.gx + i % v.W + 1]), rain: v.w.climate.rain * 365, lapse: p.lapse }; post(m, [m.ground.buffer, m.body.buffer]); }
function lakeNow() { const d = zoom.v.d, l = d.lakes.concat([...d.ponds.values()].filter(p => p.named)).map(l => ({ l, n: l.cells.length })).sort((a, b) => b.n - a.n)[0]; return l ? { level: l.l.level, spill: l.l.spill, out: l.l.out / 86400, outside: !!l.l.off } : null; }
function showDay() { const v = zoom.v, w = v.w, d = v.d, N = v.W * v.H, F = f => Float32Array.from({ length: N }, f), A = w.a, a = new Float32Array(w.n * 4); let q = 0, kg = 0; for (let i = 0; i < w.n; i++) { a[i * 4] = A.x[i]; a[i * 4 + 1] = A.y[i]; a[i * 4 + 2] = w.gene(i, gene); a[i * 4 + 3] = A.m[i]; kg += A.m[i]; } for (let i = 0; i < N; i++) if (d.flow[i] > q) q = d.flow[i];
  const m = { type: 'day', days: v.days, date: w.day % 365, T: w.T, deep: Float32Array.from(d.deep), stream: Float32Array.from(d.stream), green: F((_, i) => w.grass[i] / Eco.AREA), bush: F((_, i) => w.shrub[i] / Eco.AREA), snow: Float32Array.from(w.snow), damp: F((_, i) => Math.min(1, w.water[i] / Eco.BUCKET)), beasts: a, n: w.n, kg, births: w.births, crossed: zoom.crossed, water: v.water(), lake: lakeNow(), river: q / 86400, rate: rate.v }; waiting = true; post(m, [m.deep.buffer, m.stream.buffer, m.green.buffer, m.bush.buffer, m.snow.buffer, m.damp.buffer, m.beasts.buffer]); }

/* ---- changes of state */
function newLife() { shut(); ages = null; map = new LifeMap(land, { Eco, Herds, Places, Evolve, block: History.FINE, seed: 1 + region.m.seed * 7 + born++ }); const at = start === 'one' ? nearest(spot ? { x: spot.x + 400, y: spot.y + 250 } : { x: 12600, y: 12600 }) : -1;
  herd = map.release({ genes: Eco.PLAIN.slice(), each: at < 0 ? 0.02 : 0.05, where: at < 0 ? null : p => p === at, name: 'Grazers' }); matter0 = map.matter(); rebuilt = true; post({ type: 'life', one: at >= 0 }); showMap('all'); sample(); }
const nearest = s => { const { P } = map, x = s.x / land.cell, y = s.y / land.cell; let best = 0, far = Infinity; for (let p = 0; p < map.N; p++) { if (P.points[p] < 8) continue; const d = (P.x[p] - x) ** 2 + (P.y[p] - y) ** 2; if (d < far) { far = d; best = p; } } return best; };
function shut() { if (!zoom) return; const n = zoom.number(); if (zoom.ready || zoom.closed === undefined) zoom.close(); zoom = null; waiting = false; post({ type: 'shut', n }); }
function open() { if (ages) normal(); const s = Object.assign({}, spot || { x: 12000, y: 12000 }), P = Handoff.fit(land, Object.assign({}, SIZE5, s)); zoom = new Zoom(map, { x: P.left * land.cell, y: P.top * land.cell, seed: 1 + P.left * 7 + P.top * 13, Visit, Router }); spot = { x: P.left * land.cell, y: P.top * land.cell }; showPatch(); post({ type: 'settle', part: 0 }); debt = 0; }
function normal() { ages.end(); ages = null; land = region.land(); rebuilt = true; showLand(true); showMap('all'); }

function obey(m) {
  if (m.do === 'seen') { waiting = false; return; }
  if (m.do === 'new') { shut(); map = herd = ages = null; region = new Region(Object.assign({ Mountain, Handoff }, m.o)); first = 0; target = m.years; spot = null; land = region.land(); showLand(false); return; }
  if (m.do === 'run') { on = m.on; pace = m.pace; if (m.speed !== speed) { speed = m.speed; if (map && speed !== 'ages' && ages) normal(); } if (speed !== 'days') shut(); rate = { t: 0, days: 0, v: 0 }; showMap(true); return; }
  if (!region) return;
  if (m.do === 'start') { start = m.how; if (map) newLife(); }
  if (m.do === 'view') { gene = m.gene; showMap(true); if (zoom && zoom.ready) showDay(); }
  if (m.do === 'visit') { spot = { x: m.x, y: m.y }; if (map) { shut(); if (speed === 'days') open(); else showMap(true); } }
  if (m.do === 'day' && zoom && zoom.ready) return oneDay().then(() => { showDay(); showMap(true); });
  if (m.do === 'set') { region.set(m.o); if (map && !ages) { shut(); land = region.land(); map.setLand(land, {}); rebuilt = true; showLand(true); showMap('all'); } }
}
async function year() { map.learn(await measure(map.jobs)); sample(); }
async function oneDay() { if (zoom.day()) await year(); count(1); }
const count = days => { rate.days += days; const t = now(); if (!rate.t) { rate.t = t; rate.days = 0; } else if (t - rate.t > 1000) { rate.v = rate.days / (t - rate.t) * 1000; rate.t = t; rate.days = 0; } };

/* ---- one piece of work. False when there is nothing to do */
async function work() {
  if (!region) return false; const t = now();
  if (!map) { if (region.year < target) { while (region.year < target && now() - t < 150) region.age(1); land = region.land(); showLand(false); return true; } showLand(true); newLife(); return true; }
  if (zoom && !zoom.ready) { zoom.settle(4); post({ type: 'settle', part: zoom.settled }); if (zoom.ready) { showDay(); showMap(true); } return true; }
  if (!on) return false;
  if (speed === 'days') { if (!zoom) { open(); return true; } const gone = Math.min(0.25, (t - last) / 1000); last = t; debt = Math.min(debt + gone * pace, pace * 0.3 + 1); let n = 0; while (debt >= 1 && now() - t < 50) { await oneDay(); debt--; n++; } if (n && !waiting) { showDay(); showMap(); } return true; }
  if (speed === 'years') { while (now() - t < 50) { const days = Math.min(map.o.days, 365 - map.days); if (map.step()) { await year(); count(days); break; } count(days); } showMap(); return true; }
  if (!ages) ages = new History(region, map); const round = !ages.left; if (ages.step()) { const over = ages.learn(await measure(map.jobs)); count(1000 * 365); if (over) sample(); } if (round) { land = map.land; rebuilt = true; showLand(false); showMap('all'); } showMap(); return true;
}
// A breath between pieces, so that orders arrive. Messages are quicker than timers
const bell = new MessageChannel(), rung = []; bell.port1.onmessage = () => { const f = rung.shift(); if (f) f(); }; const breath = () => new Promise(ok => { rung.push(ok); bell.port2.postMessage(0); }), rest = ms => new Promise(ok => { const t = setTimeout(ok, ms); wake = () => { clearTimeout(t); ok(); }; });
(async () => { for (;;) try { while (orders.length) await obey(orders.shift()); const busy = await work(); if (orders.length) { await breath(); continue; } if (!busy) await rest(1e6); else if (speed === 'days' && on && zoom && zoom.ready && debt < 1) await rest(4); else await breath(); wake = null; } catch (e) { say(e); console.error(e); on = false; } })();
onmessage = ({ data: m }) => { orders.push(m); if (wake) wake(); };
post({ type: 'ready' });
