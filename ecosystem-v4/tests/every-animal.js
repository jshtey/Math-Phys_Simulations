// node every-animal.js [piece T seed years '{"gene":value}']   The yardstick for herds.js: every animal on 400 x 300 m of real land, under the map's own rules (18 genes, usual clouds every day).
// Without arguments it repeats two runs of exact-runs.json, which must come out the same.
const { Eco, Visit, M, piece, genes, check, end } = require('./kit.js'), X = require('./exact-runs.json'), OFF = { pack: 0, care: 0, roam: 0, tone: 0, sleep: 0, brain: 0, scent: 0 };
function run(k, T, seed, years, over) { const p = piece(X, k, T), v = new Visit(p.L, { x: p.x, y: p.y, W: 80, H: 60, seed, Eco, Router: M.Router, ways: OFF, even: true, cap: 9000 }), w = v.w; w.mutation = 0; for (let q = 0; q < 4; q++) w.release(genes(over), 40, w.rnd() * 80, w.rnd() * 60, undefined, 0.001);
  const all = 1.05 * 25; w.grass.fill(0.2 * all); w.shrub.fill(0.0625 * all); w.litter.fill(0.12 * all); w.fungi.fill(0.05 * all); w.soil.fill(0.5675 * all); let n = 0, kg = 0; const from = years / 2, last = years - from;
  for (let y = 0; y < years; y++) for (let d = 0; d < 365; d++) { v.day(); if (!w.n) return { n: 0, kg: 0 }; if (y >= from) { n += w.n / 365 / last; if (d % 5 === 0) for (let i = 0; i < w.n; i++) kg += w.a.m[i] / 73 / last; } } return { n, kg }; }
const [, , k, T, seed, years, over] = process.argv;
if (k !== undefined) console.log(run(+k, +T, +seed, +years, JSON.parse(over || '{}')));
else { for (const [k, T, seed] of [[0, 7.5, 1], [2, 7.5, 1]]) { const old = X.runs.find(r => r.piece === k && r.temp === T && r.seed === seed && !Object.keys(r.genes).length), r = run(k, T, seed, old.n ? 30 : 30, {}); check('every animal, piece ' + k + ' at ' + T + ' C: the stored run again', Math.round(r.n) === old.n, r.n.toFixed(0) + ' animals, stored ' + old.n); } end(); }
