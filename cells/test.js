/* node test.js        every check, four processes side by side (about two minutes)
   node test.js laws   one group: laws, books, drift, steps, lab */
'use strict';
const G = require('./genome.js'), F = require('./physics.js'), { Random } = require('./random.js'), { World } = require('./world.js'), Lab = require('./lab.js'), { P, DAY } = F;
let bad = 0; const near = (name, got, want, tol) => { const e = Math.abs(got / want - 1), ok = e <= tol; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${+got.toPrecision(5)}, expected ${+want.toPrecision(5)} (${(100 * e).toFixed(2)}% off, allowed ${100 * tol}%)`); };
const yes = (name, ok, say) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${say ? ': ' + say : ''}`); };
const FAST = Object.fromEntries(Object.entries(G.RATES).map(([k, v]) => [k, v * 10]));   // for the drift test: ten times the changes, which nobody feels there, for a sharper count
const none = { tweak: 0, copy: 0, lose: 0, sense: 0, action: 0 };

const T = {
  laws() {
    const rnd = Random(11), geo = F.geometry(P.R, P.H);
    // Diffusion: the slowest sideways pattern of a half ball, j1(k r) x / r with k R = 2.08158, fades as exp(-D k^2 t)
    const j1 = x => x < 1e-6 ? x / 3 : Math.sin(x) / (x * x) - Math.cos(x) / x;
    const each = f => { for (let z = 0; z < geo.W; z++) for (let y = 0; y < geo.Hn; y++) for (let x = 0; x < geo.W; x++) { const b = geo.at(x, y, z); if (geo.inside[b]) f(b, (x + 0.5) * geo.h - geo.R, (y + 0.5) * geo.h, (z + 0.5) * geo.h - geo.R); } };
    for (const way of [0, 2]) { const D = 600, k = 2.08158 / geo.R, f = F.Field(D, 0, geo), mode = new Float64Array(geo.n); each((i, x, y, z) => { const r = Math.hypot(x, y, z); mode[i] = j1(k * r) * (way ? z : x) / r; f.c[i] = 1 + mode[i]; });
      const amp = () => { let a = 0, b = 0; each(i => { a += (f.c[i] - 1) * mode[i]; b += mode[i] * mode[i]; }); return a / b; };
      for (let s = 0; s < 100; s++) f.step(0.3, D, 0); near(`Diffusion in the drop along ${way ? 'z' : 'x'}: slowest pattern after 30 s`, amp(), Math.exp(-D * k * k * 30), 0.05); }
    { const off = [25, 12.5].map(h => { const g = F.geometry(P.R, h), D = 600, k = 2.08158 / P.R, f = F.Field(D, 0, g), mode = new Float64Array(g.n); let a = 0, b = 0; for (let z = 0; z < g.W; z++) for (let y = 0; y < g.Hn; y++) for (let x = 0; x < g.W; x++) { const i = g.at(x, y, z); if (!g.inside[i]) continue; const X = (x + 0.5) * h - P.R, r = Math.hypot(X, (y + 0.5) * h, (z + 0.5) * h - P.R); f.c[i] = 1 + (mode[i] = j1(k * r) * X / r); } for (let s = 0; s < 600; s++) f.step(0.05, D, 0); for (let i = 0; i < g.n; i++) { a += (f.c[i] - 1) * mode[i]; b += mode[i] ** 2; } return Math.abs(a / b / Math.exp(-D * k * k * 30) - 1); }); yes('That error comes from the boxes: half as large, about half the error', off[1] < 0.65 * off[0], off.map(x => (100 * x).toFixed(1) + '%').join(' to ')); }
    const D = 600, g = F.Field(D, 0, geo), C0 = geo.at(12, 5, 12); g.c[C0] = 1; for (let s = 0; s < 60; s++) g.step(0.02, D, 0);   // 1.2 s: it stays clear of the walls
    let m = 0, v = 0; each((i, x, y, z) => { m += g.c[i]; v += g.c[i] * ((x - 12.5) ** 2 + (y - 137.5) ** 2 + (z - 12.5) ** 2); }); near('Diffusion from a point: mean square distance 6 D t', v / m, 6 * D * 1.2, 0.01); near('Diffusion keeps the amount', m, 1, 1e-12);
    const q = F.Field(0, 0, geo); each(i => { q.c[i] = 1; }); for (let s = 0; s < 1500; s++) q.step(600, 100, 0.2); near('Sinking against stirring: fades with height as exp(-v h / D)', Math.log(q.c[geo.at(12, 1, 12)] / q.c[geo.at(12, 9, 12)]), 0.2 * 200 / 100, 0.03);
    yes('The drop holds the water of a half ball', Math.abs(geo.boxes * geo.vol / (2 / 3 * Math.PI * P.R ** 3) - 1) < 0.01, `${(geo.boxes * geo.vol / 1e6).toFixed(1)} nl`);
    // Form: general formulas against the closed ones for a rod-like and a disc-like spheroid (Perrin 1936; Happel and Brenner), written out here on their own
    { for (const p of [1.5, 3, 10]) { const b = Math.cbrt(1 / p), a = p * b, e = Math.sqrt(1 - b * b / a / a), L = Math.log((1 + e) / (1 - e)), f = F.exactForm(p, 1); near(`Rod ${p}:1, surface`, f[0], (2 * Math.PI * b * b + 2 * Math.PI * a * b * Math.asin(e) / e) / (4 * Math.PI), 1e-6); near(`Rod ${p}:1, capacity (uptake, average drag)`, f[1], 2 * a * e / L, 1e-6); near(`Rod ${p}:1, drag along its length`, f[2], a * (8 / 3) * e ** 3 / (-2 * e + (1 + e * e) * L), 1e-6); }
      for (const q of [2, 10]) { const c = Math.cbrt(1 / (q * q)), a = q * c, e = Math.sqrt(1 - c * c / a / a), f = F.exactForm(1, q); near(`Disc ${q}:1, surface`, f[0], (2 * Math.PI * a * a + Math.PI * c * c / e * Math.log((1 + e) / (1 - e))) / (4 * Math.PI), 1e-6); near(`Disc ${q}:1, capacity`, f[1], a * e / Math.asin(e), 1e-6); }
      // A blade, 4 : 2 : 1 in p and q: its surface by adding up small patches
      { const p = 3, q = 4, b = Math.cbrt(q / p), a = p * b, c = b / q; let s = 0; const n = 600; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const t = (i + 0.5) / n * Math.PI, u = (j + 0.5) / n * 2 * Math.PI, st = Math.sin(t), nx = st * Math.cos(u) / a, ny = st * Math.sin(u) / b, nz = Math.cos(t) / c; s += a * b * c * Math.sqrt(nx * nx + ny * ny + nz * nz) * st * Math.PI / n * 2 * Math.PI / n; } near('Blade 3:1 and 4:1, surface against summed patches', F.exactForm(p, q)[0], s / 4 / Math.PI, 1e-4); }
      let worst = 0; const o = [0, 0, 0]; for (let k = 0; k < 400; k++) { const p = 1 + 9 * rnd() ** 2, q = 1 + 9 * rnd() ** 2, e = F.exactForm(p, q); F.form(p, q, o); for (let z = 0; z < 3; z++) worst = Math.max(worst, Math.abs(o[z] / e[z] - 1)); } yes('The table of forms matches the formulas', worst < 1e-3, `at most ${(100 * worst).toFixed(3)}% off`);
      F.form(1, 1, o); yes('A ball is a ball', o[0] === 1 && o[1] === 1 && o[2] === 1);
      // Average shadow of a box-free convex body: rays through an ellipsoid turned at random (Cauchy: surface / 4)
      { const p = 4, q = 2, b = Math.cbrt(q / p), a = p * b, c = b / q; let s = 0; const n = 200000; for (let i = 0; i < n; i++) { const z = 2 * rnd() - 1, t = rnd() * 6.283185, w = Math.sqrt(1 - z * z), x = w * Math.cos(t), y = w * Math.sin(t); s += Math.PI * Math.sqrt((b * c * x) ** 2 + (a * c * y) ** 2 + (a * b * z) ** 2); } near('Average shadow of a blade is a quarter of its surface', s / n, F.exactForm(p, q)[0] * Math.PI, 0.005); } }
    // Uptake: from diffusion limit to pump limit
    near('Uptake with strong pumps is 4 pi D r C (Smoluchowski)', F.uptake(1e-7, 4 * Math.PI * D * 3, 1e3, 1e-7), 4 * Math.PI * D * 3 * 1e-7, 1e-3);
    near('Uptake in rich water is the pumps\' most', F.uptake(1, 4 * Math.PI * D * 3, 1e-3, 1e-7), 1e-3, 1e-3);
    { const kk = 4 * Math.PI * D * 3, V = 2e-3, K = 1e-7, C = 2e-7, U = F.uptake(C, kk, V, K), Cs = C - U / kk; near('Uptake between: diffusion and pumps agree', V * Cs / (K + Cs), U, 1e-9); }
    near('Two touching cells each get 1 / (1 + 1/2); exact is ln 2', 1 / 1.5, Math.LN2, 0.04);
    // Light
    for (const w of [0.2, 1.5, 6]) { let s = 0; const n = 20000; for (let i = 0; i < n; i++) { const b = (i + 0.5) / n; s += 2 * b / n * (1 - Math.exp(-w * Math.sqrt(1 - b * b))); } near(`Light caught by a ball, thickness ${w}: formula against summed rays`, F.caught(w), s, 1e-4); }
    { const w = World({ start: 400, ancestor: [0, 0, 1, 0, 4] }); for (let i = 0; i < 3; i++) w.tick(); const L = w.ledger, up = w.phys.lightC * geo.lines.y.length / 2 * geo.h * geo.h * 1800; near('Light falling on the drop', L.lightIn, up, 1e-9); yes('Caught light is less than what falls in, stored less than caught', L.lightCaught < L.lightIn && L.fixed < L.lightCaught && L.fixed > 0); }
    // Drag, sinking, swimming
    near('Water at 20 C, Pa s', F.viscosity(293.15), 1.0016e-3, 0.005);
    { const eta = 1e-3, r = 5, V = 4 / 3 * Math.PI * r ** 3; near('Sinking speed is Stokes\' 2/9 (density difference) g r^2 / viscosity', F.speed(eta, r, F.weight(V)), 2 / 9 * P.HEAVY * 9.81 * 25e-12 / eta * 1e6, 1e-9); }
    near('Swimmer of 5 um with 30% gear, um/s (Lisicki 2019 median 127)', F.speed(1.0016e-3, 5, P.THRUST * 4 * Math.PI * 25 * 0.3), 127, 0.02);
    near('Glucose at 25 C, thicker water', F.diffusion(600, 298.15, 2 * F.viscosity(298.15)), 300, 1e-9);
    { const n = 40000, h = 800, v = -0.4, DD = 100; let s = 0; for (let i = 0; i < n; i++) { let y = 400; for (let j = 0; j < 400; j++) y = F.wander(y, v, DD, h, 600, rnd); s += y; } const L = DD / 0.4, want = L - h / (Math.exp(h / L) - 1); near('Cells sinking against stirring: mean height', s / n, want, 0.04); }
    { const n = 200000; let s = 0; for (let i = 0; i < n; i++) s += (F.wander(5000, 0, 50, 10000, 100, rnd) - 5000) ** 2; near('Random walk: mean square distance 2 D t', s / n, 2 * 50 * 100, 0.01); }
    near('Random swimming spreads as v^2 T / 3', (() => { let s = 0; const n = 20000; for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0, t = 0; while (t < 400) { const d = 30 * Math.min(400 - t, -P.RUN * Math.log(1 - rnd())), a = rnd() * 6.2832, u = 2 * rnd() - 1, w = Math.sqrt(1 - u * u); x += d * w * Math.cos(a); y += d * w * Math.sin(a); z += d * u; t += d / 30; } s += (x * x + y * y + z * z) / 6 / 400; } return s / n; })(), 30 * 30 * P.RUN / 3, 0.03);
    { const w = World({ seed: 8, rates: none, start: 300 }); for (let k = 0; k < 300; k++) w.tick(); yes('Every cell stays inside the drop', w.list.every(i => w.c.y[i] >= -1e-9 && Math.hypot(w.c.x[i], w.c.y[i], w.c.z[i]) <= P.R + 1e-6)); }
    { const a = Random(7), b = Random(7); yes('Same seed, same random numbers', a() === b() && a() === b()); }
  },
  books() {
    // A full life: mutation raised so that every action turns up
    const rates = Object.fromEntries(Object.entries(G.RATES).map(([k, v]) => [k, v * 6]));
    for (const seed of [1, 2]) { const w = World({ seed, rates }); for (let k = 0; k < 144 * 40 && w.pop; k++) w.tick(); const a = w.audit(), s = w.count(), L = w.ledger; yes(`Seed ${seed}, 40 days: carbon and energy add up`, Math.abs(a.carbon) < 1e-9 * (L.fed + L.fixed + w.C0), `${a.carbon.toExponential(1)} of ${(L.fed + L.fixed).toExponential(1)} pg moved`); yes(`Seed ${seed}: nitrogen adds up`, Math.abs(a.nitrogen) < 1e-9 * w.N0, `${a.nitrogen.toExponential(1)} of ${w.N0.toFixed(0)} pg`); console.log(`     ${s.n} cells, actions used by [${G.ACTIONS.map((n, i) => n + ' ' + s.act[i].toFixed(2)).join(', ')}], eaten ${w.deaths.eaten}`); yes('No amount below zero', Math.min(...w.food.c, ...w.min.c, ...w.dead.c) >= 0); }
    // A body and a hunter by hand
    const S = G.S, A = G.A, w = World({ seed: 3, ancestor: Array.from(G.ANCESTOR()).concat([S.food, A.stick, 0.6, 0, 4, S.touch, A.attack, 0.04, 0, 4, S.food, A.swim, 0.1, 0, 4, S.light, A.catch, 0.4, 0, 5]) }); for (let k = 0; k < 144 * 15 && w.pop; k++) w.tick(); const a = w.audit(); yes('Sticky swimming hunters that use light: carbon adds up', Math.abs(a.carbon) < 1e-9 * (w.ledger.fed + w.ledger.fixed + w.C0), a.carbon.toExponential(1)); yes('and nitrogen', Math.abs(a.nitrogen) < 1e-9 * w.N0);
    const b = World({ from: JSON.parse(JSON.stringify(w.save())) }); yes('Saved and loaded: same cells', w.pop > 0 && b.pop === w.pop && Math.abs(b.carbon() / w.carbon() - 1) < 1e-12); for (let k = 0; k < 144; k++) { b.tick(); w.tick(); } yes('A day later the loaded drop is still exactly the same', b.pop === w.pop && b.carbon() === w.carbon() && w.list.every((i, k) => w.c.x[i] === b.c.x[b.list[k]])); yes('and its books still add up', Math.abs(b.audit().carbon) < 1e-9 * (b.ledger.fed + b.C0));
    const x = World({ seed: 9 }), y = World({ seed: 9 }); for (let k = 0; k < 600; k++) { x.tick(); y.tick(); } yes('Same seed, same drop', x.pop === y.pop && x.carbon() === y.carbon());
  },
  lab() {
    // Prices: lab.js against what cells in a real drop have, cell by cell. A loner's senses, then its shares.
    const w = World({ seed: 5, rates: Object.fromEntries(Object.entries(G.RATES).map(([k, v]) => [k, v * 6])) }); for (let k = 0; k < 144 * 25; k++) w.tick(); for (const s of Lab.STARTS) w.release(s.genes, 60, {}); for (let k = 0; k < 20; k++) w.tick();
    const c = w.c, was = w.list.map(i => ({ i, id: c.id[i], V: c.V[i], store: c.R[i] / c.B[i], b: w.geo.box(c.x[i], c.y[i], c.z[i]), g: w.types.get(c.g[i]).genes, solo: !c.nbN[i] })), I0 = Float64Array.from(w.I0), food = Float64Array.from(w.food.c), dead = Float64Array.from(w.dead.c), gen = new Map(w.list.map(i => [i, c.gen[i]])); w.tick();
    let worst = 0, n = 0, v = 0, odd = 0; for (const q of was) { if (!q.solo || !c.alive[q.i] || c.id[q.i] !== q.id || c.gen[q.i] !== gen.get(q.i)) continue; const b = Lab.budget(q.g, { V: q.V, store: q.store, light: I0[q.b], food: food[q.b], dead: dead[q.b], near: c.touch[q.i], signal: 0 }, w.phys); n++; for (const k of ['catch', 'uptake', 'digest', 'attack', 'stick', 'swim']) worst = Math.max(worst, Math.abs(b.share[k] - c.phi[q.i * G.NA + G.A[k]])); worst = Math.max(worst, Math.abs(b.share.grow * b.core - c.grow[q.i]), Math.abs(b.long - c.p[q.i]), Math.abs(b.flat - c.q[q.i])); if (c.p[q.i] > 1.05 || c.q[q.i] > 1.05) odd++; if (b.speed > 1 && !c.nbN[q.i]) v = Math.max(v, Math.abs(b.speed * c.r[q.i] / Math.cbrt(3 * q.V / 4 / Math.PI) / c.v[q.i] - 1)); }
    yes(`Protein shares and form in the lab match ${n} cells of a drop, ${odd} of them not round`, n > 300 && odd > 5 && worst < 1e-12, `at most ${worst.toExponential(1)} off`); yes('and so does swimming speed', v < 1e-9, `${v.toExponential(1)} off`);
    // The bill: cells with nothing to eat burn exactly rest, upkeep and swimming
    { const g = [G.S.size, G.A.long, 0.5, 0, 0, G.S.size, G.A.flat, 0.3, 0, 0, G.S.food, G.A.uptake, 0.6, 0, 4, G.S.dead, G.A.digest, 0.3, 0, 4, G.S.size, G.A.swim, 0.05, 0, 0], x = World({ seed: 2, ancestor: g, rates: none, soup: 0, feed: 0, minerals: 0, death: 0, start: 100 }); x.tick(); for (const i of x.list) { x.ledger.burned += x.c.R[i]; x.c.R[i] = 0; } x.food.c.fill(0); const b0 = x.ledger.burned; let want = 0; for (const i of x.list) { const q = Lab.budget(g, { V: x.c.V[i], store: 0, light: x.I0[x.geo.box(x.c.x[i], x.c.y[i], x.c.z[i])], food: 0, dead: 0, near: 0, signal: 0 }, x.phys); want += (q.rest + q.genes + q.keep) * x.c.B[i] / 144; const p = x.phys, V = x.c.V[i], push = P.THRUST * 4 * Math.PI * x.c.r[i] ** 2 * x.c.fs[i] * x.c.phi[i * G.NA + G.A.swim] * (1 - (P.CORE + P.GENE_ROOM * 5 + P.WALL * 4 * Math.PI * x.c.r[i] ** 2 * (x.c.fs[i] - 1)) / V); want += push * x.c.v[i] * 1e-6 / P.SWIM_EFF / P.ENERGY * 600; } x.tick(); near('The bill: carbon burned in one step by 100 hungry cells, pg', x.ledger.burned - b0, want, 0.01); }
    // Releasing
    { const x = World({ seed: 3 }); for (let k = 0; k < 500; k++) x.tick(); const n0 = x.pop, l = x.release(Lab.STARTS[1].genes, 50, { name: 'A', x: 100, y: 100, z: -50 }), k0 = x.kinds.get(l.kind), c = x.c, all = i => c.y[i] >= 0 && Math.hypot(c.x[i], c.y[i], c.z[i]) <= P.R; yes('Released: 50 cells of a new kind, inside the drop, near the spot', x.pop === n0 + 50 && l.n === 50 && x.list.slice(-50).every(i => Math.hypot(c.x[i] - 100, c.y[i] - 100, c.z[i] + 50) <= 40) && k0.lab === 1); x.release(Lab.STARTS[3].genes, 200, { name: 'B' }); yes('Spread out: all inside', x.list.slice(-200).every(all)); yes('Released at the rim: all inside', x.release(G.ANCESTOR(), 20, { x: 298, y: 1, z: 0 }) && x.list.slice(-20).every(all));
      for (let k = 0; k < 144 * 30; k++) x.tick(); const a = x.audit(); yes('30 days later carbon still adds up', Math.abs(a.carbon) < 1e-9 * (x.ledger.fed + x.ledger.fixed + x.C0), a.carbon.toExponential(1)); yes('and nitrogen', Math.abs(a.nitrogen) < 1e-9 * x.N0, a.nitrogen.toExponential(1));
      const of = i => x.kinds.get(x.types.get(x.c.g[i]).kind).lab; let muts = 0, mine = 0; for (const i of x.list) if (of(i)) { mine++; muts += x.types.get(x.c.g[i]).muts; } yes('Lab cells mutate like the rest, and descendants are still known', mine > 0 && muts > 0, `${mine} cells, ${(muts / mine).toFixed(2)} changes each`);
      const y = World({ from: JSON.parse(JSON.stringify(x.save())) }); for (let k = 0; k < 50; k++) { x.tick(); y.tick(); } yes('Saved and loaded with lab cells: still the same', x.pop === y.pop && x.carbon() === y.carbon() && y.labs.length === 3);
      const z = World({ seed: 3, start: 8990 }); yes('A full drop takes only what fits', z.release(G.ANCESTOR(), 50, {}).n === 10 && z.release(G.ANCESTOR(), 50, {}) === null && z.pop === 9000); }
    // No favors: the first cell, released, does as well as the first cells that were there
    { let a = 0, b = 0; const wins = []; for (let s = 1; s <= 24; s++) { const t = Lab.trial(G.ANCESTOR(), { light: 100, feed: 10, sticky: 1, temp: 20, eat: true }, G.ANCESTOR(), 6, s); let q; do q = t.step(500); while (!q.done); const m = q.mine[q.mine.length - 1], o = q.other[q.other.length - 1]; a += m; b += o; wins.push(m / (m + o)); } const mean = a / (a + b), sd = Math.sqrt(wins.reduce((p, x) => p + (x - 0.5) ** 2, 0) / 24 / 24); yes('No favors: the first cell from the lab against itself, share after 6 days in 24 drops', Math.abs(mean - 0.5) < 3 * sd, `${mean.toFixed(3)}, expected 0.5, chance alone gives +-${sd.toFixed(3)}`); }
    yes('Faults: no dividing, no minerals', Lab.faults([0, 0, 1, 0, 4], true).length === 2 && !Lab.faults(G.ANCESTOR(), true).length);
  },
  // One share of the drift drops, so that they can run side by side
  part() {
    const [from, to] = process.argv.slice(3).map(Number), out = [];
    for (let seed = from; seed <= 120; seed += to) {      // every one of 120 runs 75 days, the first 20 go on to 220
      const w = World({ seed: 100 + seed, neutral: true, rates: FAST, start: 200, minerals: 1, feed: 8 }), q = { seed, split: 0 };
      for (let d = 1; d <= (seed <= 20 ? 220 : 75) && w.pop; d++) { const b0 = w.births, n0 = w.pop; for (let k = 0; k < 144; k++) w.tick(); if (w.pop) q.split += (w.births - b0) / ((n0 + w.pop) / 2); if (d === 75) { const m = new Map(), N = w.pop; for (const i of w.list) m.set(w.c.clan[i], (m.get(w.c.clan[i]) || 0) + 1); let s = 0; for (const v of m.values()) s += v * (v - 1) / (N * (N - 1)); q.H = 1 - s; q.coal = w.coal; } }
      let mu = 0, gen = 0; for (const i of w.list) { mu += w.types.get(w.c.g[i]).muts; gen += w.c.gen[i]; } q.muts = mu / w.pop; q.gen = gen / w.pop; q.input = w.mutIn; out.push(q);
    }
    console.log(JSON.stringify(out));
  },
  async drift() {
    // Selection off: every cell lives by the founder's genes, while the genomes it carries go on mutating.
    // Theory for a steady population that dies at random and divides in two: a newborn leaves 1 / (2 ln 2) = 0.72 times as many descendants as an average cell (its reproductive value),
    // so changes collect 0.72 times as fast as they arise for each cell, and two lines meet 0.72^2 times as often as in the simplest theory (Moran), where all cells are alike.
    const { execFile } = require('child_process'), get = (a, b) => new Promise((ok, no) => execFile(process.execPath, [__filename, 'part', a, b], (e, o) => e ? no(e) : ok(JSON.parse(o)))), v = 1 / (2 * Math.LN2);
    const all = (await Promise.all([1, 2, 3, 4].map(k => get(k, 4)))).flat(), long = all.filter(q => q.seed <= 20), n = long.length, over = (l, f) => l.reduce((s, q) => s + f(q), 0) / l.length, mean = f => over(long, f);
    near(`Drift: chance that two cells have different founders after 75 days, mean of ${all.length} drops`, over(all, q => q.H), over(all, q => Math.exp(-q.coal * v * v)), 0.1);
    const want = mean(q => q.input) * v, tol = 3 / Math.sqrt(want * n); near(`Neutral changes in a cell after 220 days, against theory`, mean(q => q.muts), want, tol);
    near('Divisions in a cell\'s line, against theory', mean(q => q.gen), 2 * v * mean(q => q.split), 0.1);
  },
  steps() {
    // Half the step length: does the drop come out the same? Only the first kind of cell, no mutation
    const run = dt => { let s = 0, r = 0, c = 0; const n = 8; for (let seed = 1; seed <= n; seed++) { const w = World({ seed, rates: none, dt, start: 200, feed: 30 }); const day = Math.round(DAY / dt); for (let k = 0; k < 25 * day; k++) { w.tick(); if (k > 10 * day && k % day === 0) { const q = w.count(); s += q.n; r += q.r; c++; } } } return [s / c, r / c]; };
    const a = run(600), b = run(300); near('Cells alive with steps of 600 s against 300 s', a[0], b[0], 0.08); near('Their size', a[1], b[1], 0.02);
    // Resting plus running cost against size, to compare with DeLong and others 2010
    const w = World({ seed: 4 }); const x = [], y = []; for (let k = 0; k < 144 * 60 && w.pop; k++) w.tick();
    for (const i of w.list) { const q = w.c, V = q.V[i], share = 1 - q.grow[i]; const rest = P.REST * P.WET * V * (1 + P.CARRY_REST * w.types.get(q.g[i]).count), keep = P.KEEP * share * q.B[i] * P.ENERGY; x.push(Math.log(V)); y.push(Math.log(rest + keep)); }
    const mx = x.reduce((p, v) => p + v, 0) / x.length, my = y.reduce((p, v) => p + v, 0) / y.length; let sxy = 0, sxx = 0; x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; }); console.log(`     Not a check, just measured: after 60 days in one drop, energy use without growth goes as size to the power ${(sxy / sxx).toFixed(2)} (DeLong 2010: 1.0 to 1.1 in protists; after 1000 days 0.96 to 1.01 in all 35 drops that lived)`);
  }
};
const pick = process.argv[2];
if (pick) Promise.resolve(T[pick]()).then(() => { if (bad) process.exitCode = 1; });
else { const { spawn } = require('child_process'); let left = 0; for (const k of Object.keys(T).filter(k => k !== 'part')) { left++; const p = spawn(process.execPath, [__filename, k]); let s = ''; p.stdout.on('data', d => s += d); p.stderr.on('data', d => s += d); p.on('close', code => { console.log(`\n${k}\n${s.trim()}`); if (code) process.exitCode = 1; if (!--left) console.log(process.exitCode ? '\nSomething failed.' : '\nEverything passed.'); }); } }
