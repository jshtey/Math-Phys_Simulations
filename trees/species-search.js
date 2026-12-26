/* Looks for real species in the gene space, in Node: node species-search.js [seconds for each] [only these, as a|b] [years it may reuse: more]
   Mutation, crossing and selection climb toward the published numbers in species-data.js. The growth code never learns which species is meant. Winners are then grown again from ten seeds the climb never used (101 to 110).
   The climb starts from the winners of search.js, from random genomes and from the gene lists written by hand in species-starts.js.
   Writes species-found.json. node species-build.js turns it into species-found.js for the page. */
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), fs = require('fs'), os = require('os'), path = require('path');
const Gen = require('./genome.js'), Grow = require('./grow.js'), Sp = require('./species.js'), { Random } = require('./random.js'), DATA = require('./species-data.js'), STARTS = require('./species-starts.js');
const CAP = 600, file = path.join(__dirname, 'species-found.json');
function grown(g, d, seed, cap = CAP) { const t = Grow.growTree(g, { years: d.years, cap, seed }); return t.alive && t.n > 3 ? t : null; }
/* 0 to 1. Each measurement counts the same; the worst ones count extra, and so do the crown outline, height and width. */
function score(t, d) { if (!t) return 0; const c = Sp.compare(Sp.measure(t), d.wants).map(e => Math.exp(-e.off * (/cone|dome|egg|hang/.test(e.key) ? 5 : /wide|height/.test(e.key) ? 3 : 1.6))); return 0.7 * c.reduce((a, b) => a + b, 0) / c.length + 0.3 * Math.exp(c.reduce((a, b) => a + Math.log(b), 0) / c.length); }
/* The middle tree of the ten, one measurement at a time. */
function middle(d, alive) { const m = {}, lo = {}, hi = {}; for (const k of new Set(['trunk', ...Object.keys(d.wants)])) { const v = alive.map(f => f[k]).filter(x => isFinite(x) && x !== null).sort((a, b) => a - b); m[k] = v.length ? v[v.length >> 1] : NaN; lo[k] = v[0]; hi[k] = v[v.length - 1]; } return Sp.compare(m, d.wants).map(r => Object.assign(r, { least: lo[r.key], most: hi[r.key] })); }
if (!isMainThread && workerData.species) {
  const { id, name, seconds, start } = workerData, d = DATA.find(e => e.name === name), rnd = Random(4000 + id * 91), part = d.years, end = Date.now() + seconds * 1000; let pool = [], tried = 0;
  const offer = (g, v) => { if (pool.length < 14 || v > pool[pool.length - 1].v) { pool.push({ g, v }); pool.sort((a, b) => b.v - a.v); pool.length = Math.min(pool.length, 14); } };
  const judge = g => { let v = score(grown(g, d, 1), d); if (pool.length < 14 || v > pool[pool.length - 1].v) v = (v + score(grown(g, d, 2), d) + score(grown(g, d, 3), d)) / 3 * 0.8 + 0.2 * Math.min(v, 1); tried++; return v; };
  for (const g of start) offer(Gen.parse(g), judge(Gen.parse(g))); const warm = Date.now() + seconds * 350 * (start.length > 30 ? 1 : 0.3); while (Date.now() < warm) { const g = rnd() < 0.8 ? STARTS.family(rnd) : Gen.random(rnd); offer(g, judge(g)); }
  while (Date.now() < end) { const a = pool[Math.floor(rnd() ** 2 * pool.length)].g, b = pool[Math.floor(rnd() * pool.length)].g, r = rnd(); let g = r < 0.25 ? Gen.cross(a, b, rnd) : r < 0.35 ? Gen.between(a, b, 0.1 + 0.8 * rnd()) : a; if (r < 0.25 || r > 0.35) g = Gen.mutate(g, rnd, 0.3 + 2.2 * rnd()).genes; if (g.length) offer(g, judge(g)); }
  parentPort.postMessage({ name, tried, pool: pool.slice(0, 6).map(e => ({ g: Gen.text(e.g), v: +e.v.toFixed(4) })) });
} else if (!isMainThread && workerData.fresh) {
  parentPort.postMessage(workerData.fresh.map(([name, g]) => { const d = DATA.find(e => e.name === name), G = Gen.parse(g), out = []; for (let s = 101; s <= 110; s++) { const t = grown(G, d, s, 1400); out.push(t ? Object.assign(Sp.measure(t), { seed: s, score: score(t, d) }) : { seed: s, dead: true }); } return [name, g, out]; }));
} else if (require.main === module) (async () => {
  const seconds = +(process.argv[2] || 60), only = new RegExp(process.argv[3] || '.', 'i'), cores = os.cpus().length, run = data => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: data }); w.on('message', ok); w.on('error', no); });
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {}; for (const k in old) for (const e of old[k].pool) e.v = 0; const reach = JSON.parse(fs.readFileSync(path.join(__dirname, 'reach.json'))).pool, base = Object.values(reach).map(l => l[0].g), todo = DATA.filter(d => only.test(d.name)), salt = Date.now() % 1000;
  /* every species gets "seconds" on every core, half and half: four climbs apart, then one more round from the best of all four */
  for (const half of [0, 1]) for (const d of todo) { const o = old[d.name] || (old[d.name] = { pool: [], tried: 0 }), start = [...o.pool.map(e => e.g), ...(half ? [] : [...STARTS, ...base])]; const rs = await Promise.all(Array.from({ length: cores }, (_, id) => run({ species: true, id: id + 10 * half + salt, name: d.name, seconds: seconds / 2, start }))); const all = new Map(o.pool.map(e => [e.g, e])); for (const r of rs) { o.tried += r.tried; for (const e of r.pool) all.set(e.g, e); } o.pool = [...all.values()].sort((a, b) => b.v - a.v).slice(0, 14); console.log(half, d.name.padEnd(20), o.pool[0].v, 'tries', o.tried); fs.writeFileSync(file, JSON.stringify(old)); }
  const jobs = todo.flatMap(d => old[d.name].pool.slice(0, 6).map(e => [d.name, e.g])), res = (await Promise.all(Array.from({ length: cores }, (_, i) => run({ fresh: jobs.filter((_, j) => j % cores === i) })))).flat();
  for (const d of todo) { const o = old[d.name], mine = res.filter(r => r[0] === d.name).map(r => ({ g: r[1], fresh: r[2], mean: r[2].reduce((a, b) => a + (b.score || 0), 0) / 10 })).sort((a, b) => b.mean - a.mean)[0]; o.best = mine.g; o.fresh = mine.fresh; o.mean = mine.mean; const alive = mine.fresh.filter(f => !f.dead); console.log('\n' + d.name + ': ' + alive.length + ' of 10 live, score ' + mine.mean.toFixed(3)); if (alive.length) for (const r of middle(d, alive)) console.log('  ' + r.key.padEnd(8), 'grown', [r.least, r.got, r.most].map(x => +x.toPrecision(3)).join(' / '), '  real', [r.lo, r.hi].map(x => +x.toPrecision(3)).join(' to '), ' ', r.word); }
  fs.writeFileSync(file, JSON.stringify(old));
})();
module.exports = { score, grown, middle };
