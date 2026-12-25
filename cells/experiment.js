/* Many drops, each from the first kind of cell, with and without cells that can eat others.
   node experiment.js run <first seed> <last seed> <eat 0|1> <days> <folder> [options as JSON]    writes one file for each drop
   node experiment.js sum <folder>                                                                 counts what appeared

   What counts as "appeared" was written down before the first long run, and is averaged over 50 days in a row (10 looks):
     sticking           at least 10% of cells live in bodies of 4 or more
     hunting            at least 5% of all carbon income comes from other cells
     division of labor  at least 5% of cells live in bodies of 4 or more whose cells differ by more than 0.2 in how they share out their protein (0 to 1)
     light, dead matter at least 5% of all carbon income
     long, flat         at least 10% of cells are twice as long as wide, or twice as wide as thick, or more
   Options worth knowing: {"form":false} lets form evolve but gives it no effect, to tell selection from drift */
'use strict';
const fs = require('fs'), path = require('path'), { World } = require('./world.js');
const [, , job, ...a] = process.argv, LOOK = 5, SPAN = 10;
const KEYS = { sticking: [s => s.stuck4, 0.10], pairs: [s => s.stuck, 0.10], hunting: [s => s.flow[3], 0.05], labor: [s => s.jobCells, 0.05], light: [s => s.flow[0], 0.05], dead: [s => s.flow[2], 0.05], long: [s => s.long, 0.10], flat: [s => s.flat, 0.10] };
function judge(looks) {
  const out = {}; for (const [k, [f, bar]] of Object.entries(KEYS)) { let first = null, best = 0; for (let i = 0; i + SPAN <= looks.length; i++) { let m = 0; for (let j = 0; j < SPAN; j++) m += f(looks[i + j]) / SPAN; best = Math.max(best, m); if (m >= bar && first === null) first = looks[i].day; } out[k] = { first, best }; } return out;
}
if (job === 'run') {
  const [s0, s1, eat, days, dir, opt] = a; fs.mkdirSync(dir, { recursive: true });
  for (let seed = +s0; seed <= +s1; seed++) {
    const name = path.join(dir, `${eat === '1' ? 'eat' : 'no'}-${seed}`), t0 = Date.now(); if (fs.existsSync(name + '.json')) continue;
    const w = World(Object.assign({ seed, eat: eat === '1' }, opt ? JSON.parse(opt) : {})), looks = []; let best = 0, day = 0;
    while (day < +days && w.pop) {
      for (let k = 0; k < 144; k++) w.tick(); day++;
      if (day % LOOK === 0 && w.pop) { const s = w.count(); s.day = day; looks.push(s); if (s.stuck4 > best && s.stuck4 > 0.02) { best = s.stuck4; fs.writeFileSync(name + '.best', JSON.stringify(w.save())); } }
    }
    if (w.pop) fs.writeFileSync(name + '.end', JSON.stringify(w.save()));
    fs.writeFileSync(name + '.json', JSON.stringify({ seed, eat: eat === '1', day, alive: w.pop, full: w.full, births: w.births, deaths: w.deaths, seconds: (Date.now() - t0) / 1000, found: judge(looks), looks }));
    const l = looks[looks.length - 1] || {}; console.log(name.split('/').pop(), 'day', day, 'cells', w.pop, 'gen', (l.gen || 0).toFixed(0), 'genes', (l.genes || 0).toFixed(1), JSON.stringify(judge(looks), (k, v) => typeof v === 'number' ? +v.toFixed(2) : v), ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
} else if (job === 'sum') {
  const all = fs.readdirSync(a[0]).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(a[0], f))));
  for (const eat of [true, false]) {
    const r = all.filter(x => x.eat === eat); if (!r.length) continue; const mid = v => { v = v.slice().sort((p, q) => p - q); return v.length ? v[v.length >> 1] : NaN; }, last = r.filter(x => x.alive).map(x => x.looks[x.looks.length - 1]);
    console.log(`\n${eat ? 'Cells can eat others' : 'No eating'}: ${r.length} drops, ${r.filter(x => x.alive).length} alive at the end, ${r.reduce((s, x) => s + x.full, 0)} divisions stopped by the limit`);
    for (const k of Object.keys(KEYS)) { const h = r.filter(x => x.found[k].first !== null); console.log(`  ${k.padEnd(9)} ${String(h.length).padStart(3)} of ${r.length}   median first day ${mid(h.map(x => x.found[k].first))}   best share: ${r.map(x => x.found[k].best.toFixed(2)).join(' ')}`); }
    console.log('  died out on day', r.filter(x => !x.alive).map(x => x.day).join(' ') || '-');
    console.log('  survivors, median: generations', mid(last.map(x => x.gen)).toFixed(0), ' genes', mid(last.map(x => x.genes)).toFixed(1), ' most genes', Math.max(...last.map(x => x.genes)).toFixed(1), ' cells', mid(last.map(x => x.n)), ' radius', mid(last.map(x => x.r)).toFixed(2), ' length:width', mid(last.map(x => x.p)).toFixed(2), ' width:thickness', mid(last.map(x => x.q)).toFixed(2), ' largest body', Math.max(...r.flatMap(x => x.looks.map(l => l.big))));
  }
}
