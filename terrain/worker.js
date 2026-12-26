/* worker.js: runs the engine away from the page, so that the picture stays smooth. All it does is call engine/ and send pictures of the land.
   In:  { do: 'start' | 'open' | 'grow' | 'random' | 'land' | 'play' | 'set' | 'brush' | 'event' | 'zoom' | 'back' | 'undo' | 'layer' | 'sea' | 'save', ... }     Out: { is: 'land' | 'facts' | 'note' | 'saved' | 'held' }
   Two clocks. The land's runs in years. The water's runs in seconds, while `hand` (engine/hands.js) is there: 'pour', 'scoop', 'stream', 'cut', 'drop' and a cloudburst start it, 'years' ends it. Only one runs at a time. */
'use strict';
importScripts('engine/reused/plates.js', 'engine/reused/mountain.js', 'engine/reused/water.js', 'engine/reused/lift.js', 'engine/dunes.js', 'engine/climate.js', 'engine/slides.js', 'engine/coast.js', 'engine/terrain.js', 'engine/hands.js');
let t = null, name = '', playing = false, pace = 0, until = 0, then = null, layer = 'none', event = null, stack = [], past = [], fresh = 0, lastFacts = 0, frame = 0, sinceFacts = 0, hand = null, live = false, flow = false, rate = 60, real = 0, wall = 0;
const send = (o, list) => postMessage(o, list || []), note = text => send({ is: 'note', text });
const remember = () => { if (hand && hand.busy) return; past.push({ s: t.state(), name, deep: stack.length, h: hand && hand.save(), flow }); if (past.length > 8) past.shift(); };

const LAYERS = {
  none: null,
  height: [i => t.z[i] + t.ice[i] + t.p.base, 'm above the sea'], slope: [i => t.steep(i), 'degrees'], rain: [i => t.rainfall[i], 'm a year'],
  warmth: [i => t.climate.sea - t.m.c.lapse * (t.z[i] + t.ice[i] + t.p.base), '°C, yearly mean'], plants: [i => t.cover[i] * 100, '% of ground covered'], growth: [i => t.npp[i], 'kg/m² grown a year'],
  soil: [i => t.loose[i] - t.sand[i], 'm of soil and gravel'], sand: [i => t.sand[i], 'm of sand'], ice: [i => t.ice[i], 'm of ice'], snow: [i => t.snow[i], 'm of water held as snow, late winter'],
  frozen: [i => t.frozen[i] === 2 ? Math.min(3, t.thaw[i]) : 3, 'm of thaw each summer (3 = not frozen below)'], rise: [i => t.m.rise[i] * 1000, 'mm a year of rising'], cut: [i => t.m.cut[i], 'm of rock worn away']
};
Terrain.prototype.steep = function (i) { const { n, z, ice, cell } = this, x = i % n, y = i / n | 0, w = x ? i - 1 : i, e = x < n - 1 ? i + 1 : i, u = y ? i - n : i, d = y < n - 1 ? i + n : i, h = k => z[k] + ice[k]; return Math.atan(Math.hypot((h(e) - h(w)) / ((e - w) * cell), (h(d) - h(u)) / ((d - u) / n * cell))) * 57.2958; };

/* One picture. A: top of the ground or ice, water level (-1e6: none), ground, how much water a river carries (log). B: sand, plants, plant type, ice. C: snow, soil, frozen, what a slide or flood is moving */
function show(isNew) {
  const n = t.n, N = n * n, A = new Float32Array(N * 4), B = new Uint8Array(N * 4), C = new Uint8Array(N * 4), sea = !t.p.base, w = hand && hand.w, s = event && event.run, lv = new Float32Array(N), byte = v => v < 0 ? 0 : v > 1 ? 255 : v * 255;
  for (let i = 0; i < N; i++) { const g = t.z[i], top = w ? w.z[i] : g + t.ice[i]; lv[i] = w ? (w.h[i] > 0.8 ? w.z[i] + w.h[i] : -1e6) : t.lake[i] > 0.05 && t.ice[i] < 1 ? top + t.lake[i] : sea && top < 0 ? 0 : -1e6; let h = top, move = 0; if (w) move = Math.min(1, Math.sqrt(Math.max(0, w.h[i] - 0.015) / 1.5)); else if (s) { const bed = s.z ? s.z[i] : top, d = s.h[i]; h = event.kind === 'snow' ? top + d : bed + d; move = Math.min(1, d / 1.5); } else if (t.fallen[i] > 0.05) { h += t.fallen[i]; move = Math.min(1, t.fallen[i]); }
    const k = i * 4, soil = t.loose[i] - t.sand[i]; A[k] = h; A[k + 2] = g; A[k + 3] = Math.log10(1 + t.flow[i]); B[k] = byte(t.sand[i] / (t.dunes ? 0.4 : 3) * (t.dunes ? 1 : 1 - t.cover[i])); B[k + 1] = byte(t.dunes ? Math.max(t.sand[i] > 0.3 ? t.green[i] : t.cover[i], 0) : t.cover[i]); B[k + 2] = t.biome[i]; B[k + 3] = byte(t.ice[i] / 15); C[k] = byte(t.snow[i] / 0.5); C[k + 1] = byte(soil / 2); C[k + 2] = w ? (hand.slide ? byte(hand.slide.run.h[i] / 4) : 0) : t.frozen[i] * 100; C[k + 3] = byte(move); }
  // the water's surface runs on a little under the shore, so that the two meet cleanly
  for (let i = 0; i < N; i++) { let v = lv[i]; if (v < -1e5) { const x = i % n; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const j = i + b * n + a; if (j < 0 || j >= N || x + a < 0 || x + a >= n) continue; if (lv[j] > v) v = lv[j]; } if (v > A[i * 4]) v = Math.min(v, A[i * 4] - 0.01 * t.cell / 100); } A[i * 4 + 1] = v; }
  let D = null, range = null; const L = LAYERS[layer]; if (L) { D = new Float32Array(N); let lo = 1e9, hi = -1e9; const inner = []; for (let i = 0; i < N; i++) { D[i] = L[0](i); if (i % 13 === 0) inner.push(D[i]); } inner.sort((a, b) => a - b); lo = inner[inner.length * 0.01 | 0]; hi = inner[inner.length * 0.99 | 0]; if (!(hi > lo)) hi = lo + 1e-6; range = [lo, hi, L[1]]; for (let i = 0; i < N; i++) D[i] = (D[i] - lo) / (hi - lo); }
  const m = { is: 'land', isNew: !!isNew, n, width: t.p.width, cell: t.cell, year: t.year, base: t.p.base, A, B, C, D, range, name, playing, pace, ms: t.ms || 0, p: t.p, mean: t.climate.sea - 0.0065 * t.p.base, deep: stack.length, undo: past.length, windy: !!t.dunes, clock: event ? event.time : null, water: w ? wet() : null, springs: (t.p.springs || []).length, flood: !!w, wet: !!(w || t.hasSea()) }; send(m, [A.buffer, B.buffer, C.buffer].concat(D ? [D.buffer] : [])); fresh = Date.now(); }
const wet = () => { const f = hand.fall; return { time: hand.w.time, on: flow, rate, real, busy: hand.busy || hand.w.time < hand.calm, held: hand.held ? hand.held.vol : 0, poured: hand.poured, fall: f ? { x: f.x, y: f.y, at: f.at, speed: f.speed, hit: !!f.hit } : null, rubble: !!hand.slide }; };
/* ---------- the water clock ---------- */
function wash() { if (!hand) { t.look(); hand = new Hands(t); playing = false; event = null; rate = t.cell < 60 ? 10 : 60; real = 0; } }
function stream() { flow = true; wake(); }
function years(quiet) { if (!hand) return; const had = hand.held; hand.finish(); if (had) { hand.drop(t.p.width / 2, t.p.width / 2, 0); hand.finish(); } const n = (t.p.springs || []).length; hand = null; flow = false; send({ is: 'held', body: null }); t.look(); show(); facts(); if (!quiet) note((had ? 'What you held was set down in the middle. ' : '') + 'Back on the clock of years. The water you moved has long run off' + (n ? `, but your stream${n > 1 ? 's' : ''} keep${n > 1 ? '' : 's'} running and cut${n > 1 ? '' : 's'} the land.` : '.')); }
function run() { const now = Date.now(), gone = Math.min(0.25, (now - wall) / 1000); wall = now; const r = hand.fall ? Math.min(rate, 4) : hand.slide ? Math.min(rate, 20) : hand.w.time < hand.calm ? Math.min(rate, 6) : rate, was = hand.busy, done = hand.advance(Math.max(1e-3, r * gone), 45); real = real * 0.85 + 0.15 * done / Math.max(0.004, gone);
  const l = hand.last; if (l) { hand.last = null; note(l.kind === 'rubble' ? `${size(l.vol)} m³ of rubble ran at up to ${l.top.toFixed(0)} m/s and ${l.still ? 'came to rest after' : 'was still creeping after'} ${ago(l.time)}.` : `${size(l.vol)} m³ of ${l.kind} hit at ${Math.round(l.hit)} m/s (${Math.round(l.hit * 3.6)} km/h).` + (l.hit < 1 ? ' It was set down gently.' : '')); }
  show(); if (was && !hand.busy || now - lastFacts > 3000) facts(); }
const ago = s => s < 90 ? Math.round(s) + ' seconds' : Math.round(s / 60) + ' minutes';
// The body in the air, for the picture: a ball of water, or a piece of land as its cells
function hold(b, quiet) { if (!b || b.why) { if (b) { note(b.why); past.pop(); } show(); return; } const o = { kind: b.kind, vol: b.vol, cell: t.cell }; if (b.kind === 'water') o.R = b.R; else { let a0 = 1e9, a1 = 0, b0 = 1e9, b1 = 0; for (const k of b.cells) { a0 = Math.min(a0, k.a); a1 = Math.max(a1, k.a); b0 = Math.min(b0, k.b); b1 = Math.max(b1, k.b); } const w = a1 - a0 + 3, q = b1 - b0 + 3, foot = new Float32Array(w * q), tall = new Float32Array(w * q), look = new Uint8Array(w * q * 3); for (const k of b.cells) { const i = (k.b - b0 + 1) * w + k.a - a0 + 1; foot[i] = k.foot; tall[i] = k.d + k.ice; look[i * 3] = k.biome; look[i * 3 + 1] = k.cover * 255; look[i * 3 + 2] = k.ice > 3 ? 255 : 0; } Object.assign(o, { w, q, foot, tall, look, dx: a0 - 1 - b.x, dy: b0 - 1 - b.y, x: b.x * t.cell, y: b.y * t.cell }); } send({ is: 'held', body: o }); show(); facts(); }
function facts() { const s = t.summary(), b = t.budget(); s.gap = b.gap; s.moved = { raised: b.added, river: b.river, slide: b.slide, glacier: b.glacier, wind: b.wind, waves: b.coast }; s.sea0 = t.climate.sea; s.swing = t.climate.swing; if (hand) { const w = hand.budget(); s.water = { all: w.now + w.held, poured: hand.poured, rained: w.rained, held: w.held, left: w.left + w.sea, off: (w.now + w.left + w.sea - w.start - w.rained - w.added) / Math.max(1, w.start + w.rained) }; } send({ is: 'facts', s, year: t.year }); lastFacts = Date.now(); sinceFacts = 0; }
function take(land, label, isNew) { t = land; name = label; event = null; if (hand) { hand = null; flow = false; send({ is: 'held', body: null }); } if (!(pace > 0) || isNew) pace = 0; show(isNew); facts(); }
const usual = () => pace || (Terrain.starts[t.p.startName] ? Math.max(t.pace(), Terrain.starts[t.p.startName].years / 150) : t.pace());

const wake = () => { if (!live) { live = true; wall = Date.now(); setTimeout(tick, 0); } };
function tick() { if (hand) { if (!flow) { live = false; return; } run(); setTimeout(tick, 12); return; } if (event) { move(); setTimeout(tick, 15); return; } if (!playing || !t) { live = false; return; } const s = then && then[0], dt = usual(); t.step(s ? Math.min(dt, Math.max(1e-3, s.end - t.year)) : dt); sinceFacts++;
  if (s && t.year >= s.end - 1e-6) { then.shift(); if (then.length) { const { years, ...q } = then[0].q; t.set(q); then[0].end = t.year + years; note('The climate changes: ' + Object.entries(q).map(([k, v]) => k === 'warmer' ? 'sea level now averages ' + t.climate.sea.toFixed(0) + ' °C' : k + ' ' + v).join(', ') + '.'); } else { then = null; playing = false; } }
  if (Date.now() - fresh > 45) show(); if (!playing || Date.now() - lastFacts > 1500) facts(); setTimeout(tick, 4); }
function play(on) { if (hand) { flow = on; if (on) wake(); show(); if (!on) facts(); return; } playing = on; if (on) wake(); else { show(); facts(); } }

// Slides run in seconds, not years
function move() { const e = event, t0 = Date.now(); 
  const v = Math.max(0.2, 150 / 220); e.run.advance(v); e.time += v; let fast = 0; for (let i = 0; i < e.run.h.length; i += 2) if (e.run.h[i] > 0.2) fast = Math.max(fast, e.run.speed(i)); e.top = Math.max(e.top || 0, fast); const still = e.time > 15 && (fast < 0.3 || e.time > e.last); if (still) { t.land(e); event = null; note(`${e.kind === 'snow' ? 'Avalanche' : e.kind === 'soil' ? 'Landslide' : 'Rock slide'}: ${size(e.vol)} m³ ran at up to ${e.top.toFixed(0)} m/s and ${e.time > e.last ? 'was still creeping after' : 'stopped after'} ${e.time.toFixed(0)} seconds.`); show(); facts(); } else show(); }
const size = v => v >= 1e9 ? Number((v / 1e9).toPrecision(3)).toLocaleString('en-US') + ' billion' : v > 1e6 ? (v / 1e6).toPrecision(2) + ' million' : Math.round(v / 100) * 100 + '';
function zoom(x, y, width) { const w = t.p.width; width = Math.min(width, w * 0.6); if (width < 300) { note('That is as fine as it gets.'); return false; } x = Math.max(0, Math.min(w - width, x - width / 2)); y = Math.max(0, Math.min(w - width, y - width / 2)); const s = t.state(), f = t.window(x, y, width, t.dunes || width > 4000 ? 130 : 130); f.p.startName = ''; past = []; stack.push({ s, name, x, y, width }); take(f, 'A piece of ' + name, true); return true; }

const act = {
  start(m) { then = null; playing = false; stack = []; past = []; const s = Terrain.starts[m.name], land = Terrain.open(m.state); land.p.startName = m.name; take(land, s.name, true); if (land.dunes) play(true); },
  // from the very beginning, in view
  grow(m) { const s = Terrain.starts[m.name]; stack = []; past = []; const land = new Terrain(Object.assign({ seed: 3 }, s.p, m.p)); land.p.startName = m.name; then = [{ end: s.years, q: {} }].concat([].concat(s.then || []).map(q => ({ q }))); playing = false; take(land, s.name, true); play(true); },
  random(m) { stack = []; past = []; const p = Terrain.random(m.seed), land = new Terrain(p); playing = false; then = [{ end: p.width < 3000 ? 60 : p.lift === 'swell' ? 3e5 : 3e6, q: {} }]; take(land, 'Random land ' + m.seed, true); play(true); },
  land(m) { stack = []; past = []; then = null; playing = false; const p = Object.assign({}, m.p); delete p.cut; delete p.springs; delete p.startName; take(new Terrain(p), m.name || 'Your own land', true); play(true); },
  play(m) { if (m.rate) rate = m.rate; if (m.pace !== undefined) pace = m.pace; if (m.on !== undefined) play(m.on); else show(); },
  step() { years(true); playing = false; t.step(usual()); show(); facts(); },
  set(m) { if (m.keep) remember(); years(); t.set(m.p); t.look(); show(); facts(); }, sea(m) { remember(); years(); t.sea(m.d); show(); facts(); },
  brush(m) { if (hand && hand.busy) return; if (m.first) remember(); if (m.d) t.brush(m.what, m.x, m.y, m.r, m.d); if (hand) { hand.ground(); if (m.last) stream(); } show(); if (m.last) { t.look(); show(); facts(); } },
  spread(m) { remember(); years(); const was = t.sand.slice(); t.spread(m.depth); let d = 0; for (let i = 0; i < was.length; i++) d += t.sand[i] - was[i]; t.m.books.added += d; t.loose0 += d; t.look(); show(); facts(); },
  event(m) { if (event || hand && hand.busy) return; let { x, y } = m; if (m.kind === 'flood') { remember(); wash(); hand.cloudburst(m.rain, 1800); note(`${m.rain} mm of rain an hour for half an hour, with nothing soaking in.`); stream(); return; }
    if (m.kind === 'snow') years(true); if (t.cell > 60) { years(true); const w = Math.min(6000, 129 * 50), W = t.p.width, X = Math.max(0, Math.min(W - w, x - w / 2)), Y = Math.max(0, Math.min(W - w, y - w / 2)); if (!zoom(x, y, w)) return; x -= X; y -= Y; note('Zoomed in to 6 km, because a slide is too small for the whole map.'); } remember(); t.fallen.fill(0);
    const e = t.letGo(m.kind, x, y, m.r, m.wet); if (e.why) { note(e.why); past.pop(); show(); return; } if (hand) { hand.release(e); stream(); return; } event = Object.assign(e, { time: 0, last: 150 }); wake(); },
  pour(m) { if (m.on === false) { if (hand) { hand.pour(null); facts(); } return; } if (m.first) remember(); wash(); hand.pour(m.x, m.y, m.r, m.q); if (!flow) stream(); },
  stream(m) { remember(); wash(); hand.spring(m.x, m.y, m.r, m.q); stream(); },
  dry(m) { remember(); if (hand) hand.dropSprings(m.all); else { t.p.springs = m.all ? [] : (t.p.springs || []).slice(0, -1); t.look(); } show(); facts(); },
  scoop(m) { if (hand && hand.busy) return; remember(); wash(); hold(hand.scoop(m.x, m.y, m.r, m.share)); stream(); },
  cut(m) { if (hand && hand.busy) return; remember(); wash(); hold(hand.cut(m.x, m.y, m.r, m.deep)); stream(); },
  drop(m) { if (!hand || !hand.held) return; remember(); hand.drop(m.x, m.y, m.height, m.shatter); stream(); show(); },
  years() { years(); },
  zoom(m) { years(true); zoom(m.x, m.y, m.width); }, back() { const b = stack.pop(); if (!b) return; playing = false; past = []; take(Terrain.open(b.s), b.name, true); note('Back on the wider map. What you did in the piece stays in the piece.'); },
  undo() { const b = past.pop(); if (!b) return; const y = pace; event = null; const sn = t.p.startName; t = Terrain.open(b.s); t.p.startName = sn; pace = y; const r = rate; hand = null; if (b.h) { hand = new Hands(t).restore(b.h); rate = r; flow = b.flow; if (hand.held) hold(hand.held); if (flow) wake(); } else flow = false; if (!hand || !hand.held) send({ is: 'held', body: null }); show(); facts(); },
  layer(m) { layer = m.name; if (t) show(); }, save() { send({ is: 'saved', text: JSON.stringify(t.save()) }); }
};
onmessage = e => { try { act[e.data.do](e.data); } catch (x) { send({ is: 'error', text: String(x.stack || x) }); } };
send({ is: 'ready', causes: Terrain.causes, base: Terrain.base, starts: Object.fromEntries(Object.entries(Terrain.starts).map(([k, s]) => [k, { name: s.name, about: s.about, years: s.years, p: s.p }])), biomes: Terrain.Climate.BIOMES });
