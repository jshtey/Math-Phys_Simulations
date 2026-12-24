/* The test page's worker: builds a scene, runs the water (WebGPU or plain) and sends one picture at a time. */
'use strict';
// In the repository the engine is one folder up; on the published page all files lie side by side
const get = (...p) => { let e; for (const q of p) try { importScripts(q); return; } catch (x) { e = x; } throw e; };
try { get('../../mountain/plates.js', 'plates.js'); } catch (e) { /* V1 of the mountain simulator has none */ } get('../../mountain/mountain.js', 'mountain.js'); for (const f of ['water.js', 'water-gpu.js', 'rivers.js', 'flood.js']) get('../' + f, f); get('../tests/compare.js', 'compare.js');
const G = 9.81, grid = (n, f) => Float64Array.from({ length: n * n }, (_, c) => f(c % n, c / n | 0));
let run = null, flood = null, scene = '', file = null, on = false, speed = 60, row = 0, id = 0, busy = false, queue = [], steady = 0, z0 = null, rain = 0, kind = 'auto', sent = -1, exact = null, stepMs = 0, sed = false, small = false;
const post = (m, t) => postMessage(m, t || []);

const SCENES = {
  async range() { const t = await terrain(); flood = Flood.open(t, { storm: rain, season: 'summer', water: loose() }); return flood.water; },
  async valley() { const t = await terrain(), T = Mountain.terrain(t), n = small ? 96 : 128, cell = T.cell / 4, size = (n - 1) * cell; let best = 0, at = [0, 0]; const e = Math.ceil(size / 2 / T.cell) + 1;
    for (let y = e; y < T.n - e; y++) for (let x = e; x < T.n - e; x++) { const i = y * T.n + x, v = T.z[i] > 400 && T.lake[i] < 1 ? T.flow[i] : 0; if (v > best) { best = v; at = [x, y]; } }
    flood = Flood.open(t, { x: Math.max(0, at[0] * T.cell - size / 2), y: Math.max(0, at[1] * T.cell - size / 2), size, cell, storm: rain, season: 'summer', water: loose() }); return flood.water; },
  dam() { const n = 100, c = Math.sqrt(G * 10); exact = (x, y, t) => { const s = (x - 990) / t; return t <= 0 ? (x < 990 ? 10 : 0) : s < -c ? 10 : s > 2 * c ? 0 : (2 * c - s) ** 2 / (9 * G); }; exact.until = 45; return new Water({ n, cell: 20, z: 0, h: grid(n, i => i < 50 ? 10 : 0), manning: 0, edges: 'wall', slowest: 1 }); },
  bowl() { const n = small ? 100 : 140, L = 3000, d = L / n, a = 1000, H = 10, eta = 400, w = Math.sqrt(2 * G * H) / a, X = i => (i + 0.5) * d - L / 2, f = (x, y, t) => H * (1 - (x * x + y * y) / a / a) + eta * H / a / a * (2 * x * Math.cos(w * t) + 2 * y * Math.sin(w * t) - eta); exact = (x, y, t) => Math.max(0, f(x + d / 2 - L / 2, y + d / 2 - L / 2, t));
    return new Water({ n, cell: d, z: grid(n, (i, j) => H * ((X(i) ** 2 + X(j) ** 2) / a / a - 1)), h: grid(n, (i, j) => Math.max(0, f(X(i), X(j), 0))), v: grid(n, () => eta * w), manning: 0, edges: 'wall' }); },
  coast() { const n = small ? 110 : 160, z = grid(n, (i, j) => -60 + 75 * (i / n) ** 1.5 + 5 * Math.sin(j / 9) * (i / n) ** 2 + 3 * Math.sin(i / 5 + j / 13) * (i / n) ** 2), w = new Water(Object.assign({ n, cell: 100, z, h: z.map(v => Math.max(0, -v)), manning: 0.025, edges: { west: 'sea', north: 'wall', south: 'wall', east: 'open' }, seaLevel: 0 }, loose()));
    w.moveGround(grid(n, (i, j) => 6 * Math.exp(-(((i - n * 0.3) / 6) ** 2) - ((j - n / 2) / 30) ** 2))); return w; } };
const loose = () => sed ? { sediment: { mud: 1, gravel: 1 } } : {};
async function terrain() { if (!file) file = await (await fetch('terrain.json')).json(); return file; }

async function build(d) { if (run) run.stop(); run = null; id = d.id; scene = d.scene; rain = d.rain; kind = d.kind; sed = d.sed && scene !== 'dam' && scene !== 'bowl'; small = d.small; flood = exact = null; steady = 0; sent = -1; stepMs = 0;
  const w = await SCENES[scene](); if (!flood && rain && !exact) w.setRain(rain); z0 = w.z.slice(); row = w.ny >> 1; run = await WaterGPU.start(w, kind); await frame(); }
async function frame() { const w = await run.read(), n = w.n, h = new Float32Array(n), s = new Float32Array(n), m = { frame: true, id, nx: w.nx, ny: w.ny, cell: w.cell, h, s, time: w.time, kind: run.kind, card: run.name || '', why: run.why || '', steps: w.steps, ms: stepMs, dt: w.dt, row, sed: !!w.sed, books: w.budget(), hasExact: !!exact, seaLevel: scene === 'coast' ? 0 : null, melt: flood ? flood.melting : 0, inflow: flood ? flood.springs.reduce((a, q) => a + q.q, 0) : 0 }; let top = 0;
  for (let c = 0; c < n; c++) { h[c] = w.h[c]; if (w.h[c] > 0.01) { s[c] = w.speed(c); if (s[c] > top) top = s[c]; } } m.top = top; const t = [h.buffer, s.buffer]; const mark = w.sed ? w.steps + 1 : w.touched; if (mark !== sent) { sent = mark; m.z = Float32Array.from(w.z); t.push(m.z.buffer); if (w.sed || steady !== 1) { m.change = Float32Array.from(w.z, (v, c) => v - z0[c]); t.push(m.change.buffer); } }
  if (exact && !(exact.until && w.time > exact.until)) { m.exact = new Float32Array(w.nx); for (let i = 0; i < w.nx; i++) m.exact[i] = exact(i * w.cell, row * w.cell, w.time); t.push(m.exact.buffer); } post(m, t); }

const DO = { build,
  on(d) { on = d.on; }, speed(d) { speed = d.speed; }, row(d) { row = d.row; },
  async rain(d) { rain = d.rain; await run.edit(w => flood ? flood.storm(rain) : w.setRain(rain)); },
  async poke(d) { await run.edit(w => { const r = Math.max(2, w.nx * 0.035), x0 = Math.round(d.x), y0 = Math.round(d.y); if (d.tool === 'spring') { w.addSpring(x0, y0, d.amount); return; }
    for (let y = Math.max(0, y0 - 3 * r | 0); y < Math.min(w.ny, y0 + 3 * r); y++) for (let x = Math.max(0, x0 - 3 * r | 0); x < Math.min(w.nx, x0 + 3 * r); x++) { const c = y * w.nx + x, q = Math.exp(-((x - x0) ** 2 + (y - y0) ** 2) / r / r) * d.amount; if (q < d.amount / 100) continue; if (d.tool === 'pour') w.add(c, q); else w.moveGround(d.tool === 'dig' ? -q : q, c); } }); },
  open(d) { Flood.open(d.json); file = d.json; },
  // a new range from mountain.js, with rivers that drop sediment
  async grow(d) { const n = small ? 96 : 128, m = new Mountain(Mountain.causes ? { n, seed: d.seed, cause: Mountain.causes[d.seed % 3], temp: 7 } : { n, cell: 64000 / n, seed: d.seed, shape: Mountain.shapes[d.seed % 4], temp: 7 }); if (d.G > 0) Rivers.attach(m, { G: d.G }); const T = 2e6; while (m.year < T) { m.step(10000); if (m.year % 100000 === 0) { post({ growing: m.year / T }); await new Promise(r => setTimeout(r)); } } m.drain(); file = JSON.parse(JSON.stringify(m.save())); let p = 0; for (const v of m.z) p = Math.max(p, v); post({ grown: true, peak: p, seed: d.seed, G: d.G }); },
  async check() { const was = on; on = false; let r; try { r = await compareWater(Water, WaterGPU, q => post({ check: q })); r.speed = {}; for (const n of [128, 512]) r.speed[n] = await compareWater.speed(Water, WaterGPU, n, 2); post({ checked: r }); } catch (e) { post({ checked: { ok: false, error: e.message } }); } on = was; } };

const nap = ms => new Promise(r => setTimeout(r, ms)); let drawn = true;
async function loop() { let last = performance.now(); for (;;) { let d; while ((d = queue.shift())) { try { await DO[d.do](d); if (run && ['rain', 'poke', 'row'].includes(d.do) && !on) await frame(); if (d.ask) post({ answer: d.ask }); } catch (e) { post({ error: e.message, of: d.do, ask: d.ask }); } last = performance.now(); }
    if (!on || !run || !drawn) { await nap(8); if (!on || !run) last = performance.now(); continue; }
    try { const now = performance.now(), real = Math.min(0.1, (now - last) / 1000); last = now; if (real < 0.012) await nap(12); const k = run.w.steps; drawn = false; const t = performance.now(), want = Math.max(0.012, real) * speed, did = await run.advance(want, 60); const c = run.w.steps - k; if (c) stepMs = (performance.now() - t) / c; steady += did; await frame(); }
    catch (e) { if (run && run.kind === 'webgpu') { post({ error: e.message + '. Starting again on the plain engine', of: 'run' }); kind = 'plain'; try { await build({ id, scene, rain, kind, sed, small }); } catch (x) { on = false; } } else { on = false; post({ error: e.message, of: 'run' }); } } } }
onmessage = e => { if (e.data.drawn) drawn = true; else queue.push(e.data); }; loop();
