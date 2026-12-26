/* Does the quick pass tell what the full run finds?   node ecosystem-v4/search/full.js <quick.jsonl> <full.jsonl> [maps] [helpers]
   Takes maps from all over the quick results (the best of each box, then an even spread over the order of life among those that lived), runs each in full,
   and runs the same maps quickly once more with other dice, to see how far the quick pass agrees with itself. */
'use strict';
const { crew, read, elites } = require('./search.js'), fs = require('fs'), [, , from, to, n = 40, W = 4] = process.argv, rows = read(from), had = new Set(read(to).map(r => r.id + r.mode));
const live = rows.filter(r => r.life > 0).sort((a, b) => a.life - b.life), pick = new Map([...elites(rows).values()].map(r => [r.id, r])), rest = Math.max(0, n - pick.size); for (let k = 0; k < rest; k++) { const r = live[Math.floor((k + 0.5) / rest * live.length)]; pick.set(r.id, r); }
const jobs = []; for (const r of pick.values()) { jobs.push({ id: r.id, causes: r.causes, mode: 'QUICK', seed: 2 }, { id: r.id, causes: r.causes, mode: 'FULL', seed: 1 }); } const todo = jobs.filter(j => !had.has(j.id + j.mode)); console.log(pick.size, 'maps,', todo.length, 'runs');
crew(+W, () => todo.shift() || null, r => fs.appendFileSync(to, JSON.stringify(r) + '\n'), 1200000).then(() => console.log('done'));
