/* Do different worlds breed different trees? Each run starts from random genes and evolves one stand.
     node worlds.js [years] [stands per world] [cores]
   Every world gets the same random starts, so a difference comes from the world. Prints the mean of the last 50 years and the spread between stands. */
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), os = require('os');
const WORLDS = { 'Earth': {}, 'Light world': { gravity: 3.7, wind: 12 }, 'Heavy world': { gravity: 22 }, 'Red star': { star: 3000 }, 'Storm coast': { wind: 36, rain: 2000 }, 'Dry land': { rain: 260, humidity: 0.35 }, 'Thick air': { pressure: 3.5, co2: 900 } };
if (!isMainThread) {
  const { Stand } = require('./stand.js');
  parentPort.on('message', ([name, seed, years]) => {
    const s = new Stand({ seed, world: WORLDS[name] }), sum = {}; let n = 0; const add = (k, v) => { sum[k] = (sum[k] || 0) + v; };
    for (let y = 0; y < years; y++) {
      s.year(); if (y < years - 50 || y % 5) continue; const T = s.site.trees.filter(t => t.alive && t.age >= 5), h = s.history[s.history.length - 1]; if (!T.length) continue; n++;
      const mean = f => T.reduce((a, t) => a + f(t), 0) / T.length; add('tallest', h.tall); add('top third', h.height); add('leaf area', h.leaves); add('seeds', h.seeds); add('generations', h.gen); add('width/height', mean(t => t.wide / t.height)); add('trunk % of height', 100 * mean(t => 2 * Math.sqrt(t.area[0] / Math.PI) / t.height)); add('wood kg/m3', mean(t => t.rho[0]));
    }
    for (const k in sum) sum[k] /= n; const D = Object.values(s.deaths).reduce((a, b) => a + b, 0); sum['snapped %'] = 100 * (s.deaths.snapped || 0) / D; sum['starved %'] = 100 * (s.deaths.starved || 0) / D; parentPort.postMessage({ name, seed, sum });
  });
} else {
  const years = +process.argv[2] || 250, runs = +process.argv[3] || 4, cores = +process.argv[4] || os.cpus().length, jobs = []; for (let s = 1; s <= runs; s++) for (const w in WORLDS) jobs.push([w, s, years]); const got = {}; let left = jobs.length;
  for (let c = 0; c < cores; c++) { const w = new Worker(__filename); const go = () => jobs.length ? w.postMessage(jobs.shift()) : w.terminate(); w.on('message', m => { (got[m.name] = got[m.name] || []).push(m.sum); go(); if (!--left) report(); }); w.on('error', e => { console.error(e); process.exit(1); }); go(); }
  function report() { const K = Object.keys(got.Earth[0]); console.log(years + ' years, ' + runs + ' stands per world; mean ± standard deviation between stands'); for (const w in WORLDS) console.log(w.padEnd(12) + K.map(k => { const v = got[w].map(s => s[k] || 0), m = v.reduce((a, b) => a + b, 0) / v.length, d = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1)); return k + ' ' + m.toFixed(1) + '±' + d.toFixed(1); }).join(' | ')); }
}
