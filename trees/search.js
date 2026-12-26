/* Tests the reach of the gene space, in Node: node search.js [random genomes] [seconds for each target] [an earlier reach.json to start from, or -] [only targets with these words, as a|b]
   1. Grows random genomes and counts which plain shapes and which of the 23 models turn up by chance.
   2. For each target, starts from the best found so far and lets mutation, crossing and selection climb. Always the same growth code, on Earth, for 25 years.
   Writes reach.json. Nothing in here tells a tree how to grow; it only picks. */
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), fs = require('fs'), os = require('os'), path = require('path');
const Gen = require('./genome.js'), Grow = require('./grow.js'), Form = require('./form.js'), { Random } = require('./random.js');
const { years: YEARS, cap: CAP } = Grow.USUAL, TARGETS = [...Form.WORDS.map(w => 'shape:' + w), ...Object.keys(Form.MODELS).map(m => 'model:' + m)], ONLY = new RegExp(process.argv[5] || '.');
function judge(genes, seed = 1) {
  const t = Grow.growTree(genes, { years: YEARS, cap: CAP, seed }); if (t.n < 4 || t.age < 5 || !t.alive && t.why !== 'flowered once and died') return null;
  const s = Form.shapes(t), h = Form.halle(t), o = {}; if (t.alive) for (const w of Form.WORDS) o['shape:' + w] = [s[w], s[w]]; for (const m in h.fit) if (t.alive || m === 'Holttum') o['model:' + m] = [h.fit[m].fit, h.fit[m].near]; return o;
}
const MINE = !isMainThread && workerData && workerData.search;
if (MINE && workerData.check) {      // regrow each winner from five seeds, with the code as it is now
  const o = {}; for (const [k, list] of workerData.check) o[k] = list.map(e => { const g = Gen.parse(e.g), fits = [1, 2, 3, 4, 5].map(s => { const j = judge(g, s); return j && j[k] ? j[k][0] : 0; }); return { g: e.g, fits: fits.map(v => +v.toFixed(2)), again: fits.filter(v => v >= 0.5).length }; }).sort((a, b) => (b.fits[0] >= 0.5) * 9 + b.again - (a.fits[0] >= 0.5) * 9 - a.again); parentPort.postMessage(o);
} else if (MINE) {
  const { id, count, seconds, targets, pool, only } = workerData, rnd = Random(1000 + id * 77), best = {}, hits = {}; let alive = 0;
  const offer = (g, o) => { if (!o) return; for (const k in o) { if (o[k][0] >= 0.5) hits[k] = (hits[k] || 0) + 1; const l = best[k] || (best[k] = []); if (l.length < 6 || o[k][0] + o[k][1] > l[l.length - 1].v) { l.push({ v: o[k][0] + o[k][1], fit: o[k][0], g }); l.sort((a, b) => b.v - a.v); if (l.length > 6) l.pop(); } } };
  if (count) { for (let i = 0; i < count; i++) { const g = Gen.random(rnd), o = judge(g); if (o) alive++; offer(g, o); } }
  if (targets) {
    for (const k in pool) best[k] = pool[k].map(e => ({ v: e.v, fit: e.fit, g: Gen.parse(e.g) }));
    for (const k of targets) { const end = Date.now() + seconds * 1000; let tried = 0; while (Date.now() < end && !(best[k][0].fit > 0.85)) { const l = best[k], a = l[Math.floor(rnd() ** 2 * l.length)].g, all = Object.keys(best), b = rnd() < 0.7 ? l[Math.floor(rnd() * l.length)].g : best[all[Math.floor(rnd() * all.length)]][0].g; let g = rnd() < 0.35 ? Gen.cross(a, b, rnd) : a; g = Gen.mutate(g, rnd, 0.4 + 2 * rnd()).genes; const o = judge(g); if (o && o[k] && o[k][0] >= 0.5) { let f = o[k][0], n = o[k][1]; for (const q of [2, 3]) { const p = judge(g, q); if (p && p[k]) { f += p[k][0]; n += p[k][1]; } } o[k] = [f / 3, n / 3 + 0.3]; } offer(g, o); tried++; } best[k].tried = tried; }
  }
  const out = {}; for (const k in best) { out[k] = best[k].map(e => ({ v: e.v, fit: e.fit, g: Gen.text(e.g) })); } parentPort.postMessage({ out, hits, alive, tried: Object.fromEntries((targets || []).map(k => [k, best[k].tried])) });
} else if (require.main === module) (async () => {
  const total = +(process.argv[2] || 4000), seconds = +(process.argv[3] || 20), cores = Math.max(1, os.cpus().length), run = data => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: Object.assign({ search: true }, data) }); w.on('message', ok); w.on('error', no); });
  const merge = (P, r) => { for (const k in r.out) { const m = new Map([...(P[k] || []), ...r.out[k]].map(e => [e.g, e]));  P[k] = [...m.values()].sort((a, b) => b.v - a.v).slice(0, 6); } };
  let pool = {}, chance = {}, alive = 0; const file = path.join(__dirname, 'reach.json'), old = fs.existsSync(file) && process.argv[4] === 'more' ? JSON.parse(fs.readFileSync(file)) : null;
  if (old) { chance = old.chance; alive = old.alive; pool = old.pool; } else for (const r of await Promise.all(Array.from({ length: cores }, (_, id) => run({ id, count: Math.ceil(total / cores) })))) { merge(pool, r); alive += r.alive; for (const k in r.hits) chance[k] = (chance[k] || 0) + r.hits[k]; }
  if (process.argv[4] && !['more', '-'].includes(process.argv[4])) { const before = JSON.parse(fs.readFileSync(process.argv[4])).pool; for (const k in before) for (const e of before[k]) { const o = judge(Gen.parse(e.g)); if (o) for (const t in o) (pool[t] || (pool[t] = [])).push({ v: o[t][0] + o[t][1], fit: o[t][0], g: e.g }); } for (const k in pool) pool[k] = pool[k].sort((a, b) => b.v - a.v).slice(0, 6); }      // start the climb from an earlier search
  const all = TARGETS.filter(k => pool[k]), todo = all.filter(k => ONLY.test(k)), tried = {}; for (let k = 0; k < 2; k++) { const parts = Array.from({ length: cores }, (_, i) => todo.filter((_, j) => (j + k) % cores === i)); for (const r of await Promise.all(parts.map((targets, id) => run({ id: id + 50 + 10 * k + (old ? 500 : 0), targets, seconds: seconds / 2, pool })))) { merge(pool, r); for (const t in r.tried) tried[t] = (tried[t] || 0) + (r.tried[t] || 0); } }
  const parts = Array.from({ length: cores }, (_, i) => all.filter((_, j) => j % cores === i).map(k => [k, pool[k]])), sure = Object.assign({}, ...await Promise.all(parts.map(check => run({ check })))); for (const k in sure) pool[k] = sure[k];
  const out = { note: 'chance: how many of the random genomes fit. fits: how well the winner fits from seeds 1 to 5; 0.5 or more counts', random: old ? old.random : total, alive, years: YEARS, chance, tried, pool }; fs.writeFileSync(file, JSON.stringify(out));
  console.log('random', out.random, 'lived', alive); for (const k of TARGETS) { const e = pool[k] && pool[k][0]; console.log((e && e.fits && e.fits[0] >= 0.5 ? e.again >= 3 ? 'yes  ' : 'once ' : 'NO   ') + k.padEnd(34), 'by chance', chance[k] || 0, ' fits', e && e.fits ? e.fits.join(' ') : '-', ' tries', tried[k] || 0); }
})();
module.exports = { judge, TARGETS };
