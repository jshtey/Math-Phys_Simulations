/* Run with: node ecosystem/test.js
   Checks that matter and water are conserved, that every animal's energy adds up, that the climate does what it should,
   and that with selection switched off genes drift as fast as population genetics predicts. */
'use strict';
const E = require('./world.js'), { World, NG } = E;
let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (note ? '  (' + note + ')' : '')); };
const run = (w, days) => { for (let d = 0; d < days; d++) w.step(); };
const GRAZER = [0.4, 0.5, 0.5, 0.03, 0.6, 0.5, 0.4, 0.5];

{ // A busy world: many species, arrivals, storms, snow and heat.
  const w = World({ seed: 5 }), m0 = w.matter(), h0 = w.waterHeld();
  w.start(14);
  let worst = 0, checked = 0;
  const settle = i => { const a = w.a; worst = Math.max(worst, Math.abs(a.got[i] - a.spent[i] - a.given[i] - a.m[i] * E.E_WET) / a.got[i]); checked++; };
  w.onDeath = (i, why) => { if (why !== 'eaten') settle(i); };
  for (const c of [{ temp: 11, swing: 9, rain: 2.2, cloud: 0.45 }, { temp: -4, swing: 12, rain: 3, cloud: 0.7 }, { temp: 30, swing: 3, rain: 0.2, cloud: 0.1 }, { temp: 24, swing: 2, rain: 9, cloud: 0.9 }]) { w.climate = c; run(w, 700); }
  for (let i = 0; i < w.n; i++) settle(i);
  const all = w.matter(), dm = Math.abs(all - m0 - w.added) / all, dh = Math.abs(w.waterHeld() - h0 - w.waterIn + w.waterOut) / w.waterIn;
  check('matter: soil, plants, fungi, dead and animals add up after 2,800 days', dm < 1e-10, dm.toExponential(1) + ' of the total');
  check('water: rain and snow in = evaporation and drainage out + what is held', dh < 1e-10, dh.toExponential(1));
  check('energy: eaten + born with = spent + given to young + body, for each animal', worst < 1e-9 && checked > 300, checked + ' animals, worst ' + worst.toExponential(1));
  let least = 0; for (const k of ['soil', 'grass', 'shrub', 'litter', 'flesh', 'fungi', 'water', 'snow']) for (const v of w[k]) if (!(v >= 0)) least = v || NaN;
  check('no amount is ever negative', least === 0);
  check('animals were born, starved and were eaten', w.births > 0 && w.deaths.hunger > 0 && w.deaths.eaten > 0, JSON.stringify(w.deaths));
}

{ // The same seed gives the same world.
  const a = World({ seed: 9 }), b = World({ seed: 9 }); a.start(8); b.start(8); run(a, 200); run(b, 200);
  check('the same seed gives the same world', a.n === b.n && a.matter() === b.matter());
}

{ // Climate
  const snowy = World({ seed: 2, arrivals: false }), rainy = World({ seed: 2, arrivals: false });
  snowy.climate = { temp: -10, swing: 0, rain: 3, cloud: 0.5 }; rainy.climate = { temp: 15, swing: 0, rain: 3, cloud: 0.5 };
  run(snowy, 60); run(rainy, 60);
  const sum = a => a.reduce((s, v) => s + v, 0) / a.length;
  check('below freezing it snows, above it rains', sum(snowy.snow) > 100 && sum(rainy.snow) === 0, sum(snowy.snow).toFixed(0) + ' mm of snow in 60 days');
  const before = sum(snowy.water); snowy.climate = { temp: 8, swing: 0, rain: 0, cloud: 0 }; run(snowy, 25);
  check('snow melts into water', sum(snowy.snow) < 1 && sum(snowy.water) > before, sum(snowy.snow).toFixed(1) + ' mm left, soil water up from ' + before.toFixed(0) + ' to ' + sum(snowy.water).toFixed(0) + ' mm');
  const grown = c => { const w = World({ seed: 3, arrivals: false }); w.climate = c; run(w, 300); return sum(w.grass); };
  const mild = grown({ temp: 14, swing: 0, rain: 3, cloud: 0.4 }), dim = grown({ temp: 14, swing: 0, rain: 3, cloud: 1 }), dry = grown({ temp: 14, swing: 0, rain: 0, cloud: 0 }), cold = grown({ temp: -12, swing: 0, rain: 3, cloud: 0.4 });
  check('clouds, drought and frost each leave less grass', dim < mild && dry < mild && cold < mild, [mild, dim, dry, cold].map(v => v.toFixed(2)).join(', ') + ' kg');
}

{ // Published values, worked out by hand
  const near = (a, b, t) => Math.abs(a - b) <= t;
  check('Kleiber: a 70 kg animal rests at 3.4 × 70^0.75 = 82 W', near(E.resting(70) / 0.0864, 82.3, 0.1));
  check('Scholander: resting heat doubles halfway to twice the gap', near(E.heatFactor(-18, 20), 2, 1e-9));
  check('sun: 45° north gets most in June', E.clearSun(172) > 3 * E.clearSun(355));
  check('clouds: a full sky lets a quarter through', near(E.cloudDim(1), 0.25, 1e-12));
}

{ // Drift 1: the inheritance rule on its own, in ideal generations. Expected diversity falls by 1/(2N) each generation (Wright 1931).
  const N = 30, G = 20, reps = 300, w = World({ W: 24, H: 18, seed: 4, cap: 2 * N, mutation: 0, arrivals: false }), g = w.a.genes, r = w.rnd, left = [];
  for (let q = 0; q < reps; q++) {
    for (let i = 0; i < N; i++) for (let k = 0; k < 2 * NG; k++) g[2 * NG * i + k] = 2 * i + (k & 1);
    for (let t = 0; t < G; t++) { for (let i = 0; i < N; i++) w.inherit(N + i, (r() * N) | 0, (r() * N) | 0); g.copyWithin(0, 2 * NG * N, 4 * NG * N); }
    let h = 0; for (let k = 0; k < NG; k++) h += diversity(g, N, k) / NG;
    left.push(h);
  }
  const mean = left.reduce((a, b) => a + b) / reps, se = Math.sqrt(left.reduce((a, b) => a + (b - mean) ** 2, 0) / reps / (reps - 1)), want = Math.pow(1 - 1 / (2 * N), G + 1);
  check('drift, ideal generations: diversity left after 20 generations of 30', Math.abs(mean - want) < 4 * se, mean.toFixed(4) + ' ± ' + se.toFixed(4) + ', theory ' + want.toFixed(4));
}

/* Drift 2: the living world with selection off, where animals eat, wander, meet, breed and starve.
   Its numbers boom and crash, so formulas for a steady population (Hill 1972) do not apply: they come out about 3 times too slow here.
   Malécot's kinship does apply to any history. It is the chance that two gene copies come from the same copy at the start.
   It follows from who had young with whom, without looking at a gene, and diversity should be 1 minus its average. */
{
  const reps = 30, miss = []; let got = 0, want = 0, lost = 0;
  for (let q = 0; q < reps; q++) {
    const w = World({ W: 48, H: 36, seed: 100 + q, mutation: 0, neutral: true, arrivals: false, cap: 1500 }), a = w.a, cap = 3000, K = new Float64Array(cap * cap), row = new Map(), free = Array.from({ length: cap }, (_, i) => cap - 1 - i);
    w.release([0.3, 0.5, 0.5, 0.03, 0.55, 0.5, 0.4, 0.5], 50, 24, 18);
    for (let i = 0; i < w.n; i++) { for (let k = 0; k < 2 * NG; k++) a.genes[2 * NG * i + k] = 2 * i + (k & 1); const r = free.pop(); row.set(a.id[i], r); K[r * cap + r] = 0.5; }
    w.onBirth = (c, m, f) => {
      const r = free.pop(), rm = row.get(a.id[m]), rf = row.get(a.id[f]);
      for (const x of row.values()) K[r * cap + x] = K[x * cap + r] = (K[rm * cap + x] + K[rf * cap + x]) / 2;
      K[r * cap + r] = (1 + K[rm * cap + rf]) / 2; row.set(a.id[c], r);
    };
    for (let d = 0; d < 9 * 365; d++) { w.step(); const live = new Set(a.id.subarray(0, w.n)); for (const [id, r] of row) if (!live.has(id)) { free.push(r); row.delete(id); } }
    if (w.n < 2) continue;
    let f = 0; for (const x of row.values()) for (const y of row.values()) f += K[x * cap + y];
    const h = mean8(w), e = 1 - f / (w.n * w.n); got += h; want += e; lost += 1 - e; miss.push(h - e);
  }
  const n = miss.length, mean = (got - want) / n, se = Math.sqrt(miss.reduce((x, y) => x + (y - mean) ** 2, 0) / n / (n - 1));
  check('drift, living world with selection off: diversity left after 9 years', Math.abs(mean) < 3.5 * se && se < 0.02 && lost / n > 0.05, (got / n).toFixed(4) + ', theory ' + (want / n).toFixed(4) + ', difference ' + mean.toFixed(4) + ' ± ' + se.toFixed(4) + ', ' + n + ' worlds');
}

{ // Selection: in a cold world, warm-loving grazers should come to like the cold, but only when genes matter.
  const shift = neutral => { let s = 0, n = 0; for (let q = 0; q < 6; q++) {
    const w = World({ W: 96, H: 72, seed: 50 + q, arrivals: false, mutation: 0.02, neutral }); w.climate = { temp: 9, swing: 3, rain: 3, cloud: 0.4 };
    w.release([0.3, 0.5, 0.5, 0.03, 0.9, 0.5, 0.4, 0.5], 150, 48, 36, 0.08);
    const m = () => { let t = 0; for (let i = 0; i < w.n; i++) t += w.gene(i, 4); return t / w.n; }, m0 = m(); run(w, 12 * 365); if (w.n) { s += m() - m0; n++; } } return s / n; };
  const on = shift(false), off = shift(true);
  check('selection: grazers adapt to the cold when genes matter', on < -0.05 && Math.abs(off) < Math.abs(on) / 2, 'best temperature moved ' + (45 * on).toFixed(1) + ' °C, with selection off ' + (45 * off).toFixed(1) + ' °C');
}
{ // The same genes are the same species, alive or died out. One gene apart is another.
  const w = World({ seed: 3, W: 64, H: 48, arrivals: false }), m0 = w.matter(), a = w.release(GRAZER, 20, 20, 20, 'a'), b = w.release(GRAZER, 20, 24, 20, 'b'), other = w.release(GRAZER.map((v, k) => k === 7 ? 0.6 : v), 20, 50, 40, 'c');
  let mixed = 0; const first = new Set(w.a.id.subarray(0, 20)), second = new Set(w.a.id.subarray(20, 40)); w.onBirth = (c, m, f) => { const p = w.a.id[m], q = w.a.id[f]; if (first.has(p) && second.has(q) || second.has(p) && first.has(q)) mixed++; };
  const joined = a === b && a.n === 40 && other !== a && w.species.length === 2; run(w, 700);
  w.climate = { temp: -40, swing: 0, rain: 0, cloud: 0 }; run(w, 500); const out = a.n === 0 && a.gone > 0, c = w.release(GRAZER, 10, 20, 20); w.climate = { temp: 15, swing: 0, rain: 2.2, cloud: 0.3 }; run(w, 5);
  check('the same genes are the same species, and both groups breed together', joined && mixed > 0 && out && c === a && a.n > 0 && !a.gone && Math.abs(w.matter() - m0 - w.added) / m0 < 1e-10, mixed + ' young with a parent from each group');
}
{ // Best climate: at each temperature the rain it gives should grow close to the most grass under steady grazing.
  const harvest = (temp, rain) => { let s = 0; for (const seed of [1, 2]) {
    const w = World({ seed, W: 40, H: 30, cap: 1, arrivals: false }); w.climate = { temp, swing: 0, rain, cloud: 0.3 };
    for (let d = 0; d < 6 * 365; d++) { w.step(); for (let i = 0; i < w.N; i++) { const k = 0.15 * Math.max(0, w.grass[i] - 0.75); w.grass[i] -= k; w.litter[i] += 0.55 * k; w.soil[i] += 0.45 * k; if (d >= 5 * 365) s += k; } } } return s; };
  const share = [-0.2, 0.1, 0.4, 0.7, 1].map(g => { const c = E.bestClimate([0.35, 0.5, 0.5, 0.05, Math.max(0, g), 0.4, 0.4, 0.5]); return [c.temp, harvest(c.temp, c.rain) / Math.max(...[0.6, 0.8, 1, 1.25, 1.6].map(k => harvest(c.temp, c.rain * k)))]; });
  check('best climate: its rain grows the most grazed grass, within 5%', share.every(x => x[1] > 0.95), share.map(x => x[0] + ' °C ' + (100 * x[1]).toFixed(0) + '%').join(', '));
}
function diversity(g, n, k) { const c = new Map(); for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) { const v = g[2 * NG * i + 2 * k + s]; c.set(v, (c.get(v) || 0) + 1); } let p = 0; for (const v of c.values()) p += (v / (2 * n)) ** 2; return 1 - p; }
function mean8(w) { let h = 0; for (let k = 0; k < NG; k++) h += diversity(w.a.genes, w.n, k) / NG; return h; }

// Runoff: no direction may come first. A hill is turned and mirrored, and the water must turn with it.
{
  const n = 48, q = Array.from({ length: n * n }, (_, i) => 500 * ((i * 0.61803) % 1)), hill = (x, y) => Math.max(0, 0.1 * Math.sin(x * 0.2) * Math.cos(y * 0.31) + 0.05 * Math.sin(x * 0.7 + y * 0.4)), ways = [(x, y) => [x, y], (x, y) => [n - 1 - x, y], (x, y) => [x, n - 1 - y], (x, y) => [n - 1 - y, x]];
  let first = null, worst = 0, off = 0; for (const way of ways) { const w = E.World({ seed: 1, W: n, H: n, arrivals: false }); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [a, b] = way(x, y); w.height[b * n + a] = hill(x, y); w.water[b * n + a] = q[y * n + x]; } w.heights(); const sum = () => w.water.reduce((t, v) => t + v, 0) + w.waterOut, s0 = sum(); for (let d = 0; d < 20; d++) w.runoff(); off = Math.max(off, Math.abs(sum() - s0) / s0); const out = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [a, b] = way(x, y); out.push(w.water[b * n + a]); } first = first || out; out.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - first[i])); }); }
  check('water runs the same way in every direction', worst < 1e-9, worst.toExponential(0) + ' mm between a hill and its turned copies'); check('runoff neither makes nor loses water', off < 1e-12);
}
console.log(failed ? failed + ' failed' : 'all passed'); process.exitCode = failed ? 1 : 0;
