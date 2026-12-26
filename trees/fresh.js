/* An honest check of search.js: regrows each winner from ten seeds the search never used (101 to 110) and writes the count into reach.json. node fresh.js */
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), fs = require('fs'), os = require('os'), path = require('path'), file = path.join(__dirname, 'reach.json');
if (!isMainThread) { const { judge } = require('./search.js'), Gen = require('./genome.js'), o = {}; for (const [k, g] of workerData) o[k] = Array.from({ length: 10 }, (_, i) => { const j = judge(Gen.parse(g), 101 + i); return j && j[k] ? +j[k][0].toFixed(2) : 0; }); parentPort.postMessage(o); }
else (async () => {
  const R = JSON.parse(fs.readFileSync(file)), jobs = Object.keys(R.pool).map(k => [k, R.pool[k][0].g]), n = os.cpus().length, all = Object.assign({}, ...await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: jobs.filter((_, j) => j % n === i) }); w.on('message', ok); w.on('error', no); }))));
  for (const [k] of jobs) { const e = R.pool[k][0]; e.fresh = all[k].filter(v => v >= 0.5).length; console.log(k.padEnd(34), e.fresh + ' of 10  ', all[k].join(' ')); } fs.writeFileSync(file, JSON.stringify(R));
})();
