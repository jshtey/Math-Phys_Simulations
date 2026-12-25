/* The page's worker. One thread does both jobs, one at a time: it ages the land, or it lets the patch live. So life can only run during a visit. */
'use strict';
importScripts('land/plates.js', 'land/mountain.js', 'eco/world-land.js', 'handoff.js', 'daywater.js', 'visit.js', 'region.js', 'sites.js');
const Router = Mountain.Router, SIZE = { width: 800, height: 500, cell: 5 }, post = (m, t) => postMessage(m, t || []);
const KINDS = { grazer: { genes: Eco.PLAIN.slice(), n: 40 }, hunter: { genes: Eco.PLAIN.map((g, k) => k === 0 ? 0.45 : k === 1 ? 0.7 : k === 3 ? 0.5 : g), n: 6 } };
let region = null, land = null, visit = null, herds = new Map(), mixed = 0, on = true, pace = 30, target = 0, sent = 0, waiting = false, debt = 0, last = 0, rate = 0, timer = 0, stepMs = 0, dry = false, rainWas = 0, from = 0;

const say = e => post({ type: 'error', text: String(e && e.message || e) });
function look(final) { land = region.land(); const L = land, m = region.m, N = L.nx * L.ny; let sea = 0, lakes = new Set(), wet = 0, top = -1e9, ice = 0; for (let i = 0; i < N; i++) { if (L.body[i] === -2) sea++; else if (L.body[i] >= 0) { wet++; lakes.add(L.body[i]); } if (L.ground[i] > top) top = L.ground[i]; if (L.ice[i] > 5) ice++; }
  const f = { type: 'land', final, year: L.year, from, target, nx: L.nx, ny: L.ny, cell: L.cell, ground: L.ground.slice(), ice: L.ice.slice(), water: L.water.slice(), body: L.body.slice(), to: L.to.slice(), flow: L.flow.slice(), sea: sea / N, wet: wet / N, lakes: lakes.size, top, ice5: ice / N, stepMs, rock: m.budget().gap };
  if (final) { const s = Sites.strait(L, SIZE), k = Sites.lake(L, SIZE), r = Sites.river(L, SIZE); f.sites = { strait: s, lake: k, river: r }; }
  post(f, [f.ground.buffer, f.ice.buffer, f.water.buffer, f.body.buffer, f.to.buffer, f.flow.buffer]); }
function age() { timer = 0; if (!region) return; if (region.year >= target) { look(true); return; } const t = performance.now(); let n = 0; while (region.year < target && performance.now() - t < 180) { region.age(1); n++; } stepMs = stepMs ? 0.7 * stepMs + 0.3 * (performance.now() - t) / n : (performance.now() - t) / n; if (region.year < target) look(false); timer = setTimeout(age, 0); }
function leave() { visit = null; herds.clear(); mixed = 0; }

const mark = (a, b, h) => { const A = visit.w.a; for (let i = a; i < b; i++) herds.set(A.id[i], h); };
function herd(kind, x, y, h) { const v = visit, w = v.w, a = v.area(v.size(Eco.GENES[0].to(KINDS[kind].genes[0]))); if (!a.some(q => q)) return false; const n0 = w.n; w.release(KINDS[kind].genes, KINDS[kind].n, x, y, kind === 'grazer' ? 'Grazers' : 'Hunters', 0.03); mark(n0, w.n, h); return true; }
function arrive(x, y, empty) { leave(); const P = Handoff.fit(land, Object.assign({ x, y }, SIZE)); visit = new Visit(land, { x: P.left * land.cell, y: P.top * land.cell, seed: 1 + (land.year / 10000 + P.left * 7 + P.top * 13) % 1e6 | 0, Eco, Router }); const v = visit, w = v.w, p = v.P, N = v.W * v.H; dry = false; rainWas = w.climate.rain;
  w.onBirth = (c, i, j) => { const A = w.a, a = herds.get(A.id[i]), b = herds.get(A.id[j]); if (a !== b) mixed++; herds.set(A.id[c], a); }; w.onDeath = i => { herds.delete(w.a.id[i]); };
  const s = Sites.shores(p, 0.6), big = s.filter(c => c.length > 0.08 * N); let apart = false, wet = false; if (!empty) { if (big.length > 1) { const a = Sites.heart(big[0], v.W, v.H), b = Sites.heart(big[1], v.W, v.H); herd('grazer', a.x, a.y, 1); herd('grazer', b.x, b.y, 2); apart = true; } else wet = !herd('grazer', v.W * 0.2, v.H / 2, 1) || !herd('grazer', v.W * 0.8, v.H / 2, 2); }
  const still = { type: 'patch', x: p.x, y: p.y, W: v.W, H: v.H, gx: p.gx, gy: p.gy, ground: p.ground.slice(), body: Int32Array.from({ length: N }, (_, i) => p.body[((i / v.W | 0) + 1) * p.gx + i % v.W + 1]), rain: w.climate.rain * 365, temp: p.temp, lapse: p.lapse, year: land.year, apart, wet }; post(still, [still.ground.buffer, still.body.buffer]); debt = 0; ran = 0; since = performance.now(); picture(); }
function lakeNow() { const d = visit.d, l = d.lakes.concat([...d.ponds.values()].filter(p => p.named)).map(l => ({ l, n: l.cells.length })).sort((a, b) => b.n - a.n)[0]; return l ? { level: l.l.level, spill: l.l.spill, out: l.l.out / 86400, outside: !!l.l.off } : null; }
function picture() { const v = visit, w = v.w, d = v.d, N = v.W * v.H, F = f => Float32Array.from({ length: N }, f), A = w.a, n = w.n, ax = new Float32Array(n * 4), count = [0, 0, 0, 0]; let q = 0;
  for (let i = 0; i < n; i++) { const h = herds.get(A.id[i]) || 1; ax[i * 4] = A.x[i]; ax[i * 4 + 1] = A.y[i]; ax[i * 4 + 2] = h; ax[i * 4 + 3] = A.m[i]; count[h]++; } for (let i = 0; i < N; i++) if (d.flow[i] > q) q = d.flow[i];
  const b = v.water(), m = { type: 'day', days: v.days, date: w.day % 365, T: w.T, deep: Float32Array.from(d.deep), stream: Float32Array.from(d.stream), green: F((_, i) => w.grass[i] / Eco.AREA), bush: F((_, i) => w.shrub[i] / Eco.AREA), snow: Float32Array.from(w.snow), damp: F((_, i) => Math.min(1, w.water[i] / Eco.BUCKET)), beasts: ax, count, mixed, births: w.births, water: b, lake: lakeNow(), river: q / 86400, rate, dry };
  waiting = true; sent = performance.now(); post(m, [m.deep.buffer, m.stream.buffer, m.green.buffer, m.bush.buffer, m.snow.buffer, m.damp.buffer, m.beasts.buffer]); }
// Days go by at the chosen pace, as far as this device can keep up
function live() { const now = performance.now(), gone = Math.min(0.25, (now - last) / 1000); last = now; if (visit && on && !timer) { debt = Math.min(debt + gone * pace, pace * 0.3 + 1); let n = 0; const t = performance.now(); while (debt >= 1 && performance.now() - t < 60) { visit.day(); debt--; n++; } ran += n; if (now - since > 1000) { rate = ran / (now - since) * 1000; ran = 0; since = now; } if (n && !waiting) picture(); else if (n) dirty = true; } setTimeout(live, 16); }
let dirty = false, ran = 0, since = performance.now(); last = performance.now(); live();

onmessage = ({ data: m }) => { try {
  if (m.do === 'seen') { waiting = false; if (dirty && visit) { dirty = false; picture(); } return; }
  if (m.do === 'new') { clearTimeout(timer); timer = 0; leave(); region = new Region(Object.assign({ Mountain, Handoff }, m.o)); from = 0; target = m.years; look(false); timer = setTimeout(age, 0); }
  if (!region) return;
  if (m.do === 'age') { leave(); clearTimeout(timer); from = region.year; target = region.year + m.years; timer = setTimeout(age, 0); }
  if (m.do === 'stop') { target = region.year; }
  if (m.do === 'set') region.set(m.o);
  if (timer) return;                                             // no visits while the land ages
  if (m.do === 'visit') arrive(m.x, m.y, m.empty);
  if (m.do === 'leave') leave();
  if (m.do === 'run') { on = m.on; pace = m.pace; }
  if (visit && m.do === 'day') { visit.day(); picture(); }
  if (visit && m.do === 'herd') { const w = visit.w; if (w.n < w.cap) herd(m.kind, m.x, m.y, m.h); picture(); }
  if (visit && m.do === 'dry') { dry = m.on; visit.w.climate.rain = dry ? 0 : rainWas; visit.w.climate.cloud = dry ? 0.1 : 0.45; picture(); }
} catch (e) { say(e); throw e; } };
self.onerror = e => say(e);
post({ type: 'ready' });
