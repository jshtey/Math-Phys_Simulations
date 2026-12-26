/* Turns species-found.json (what species-search.js found) and species-data.js into species-found.js for the page, and prints the table. node species-build.js */
'use strict';
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, f), F = JSON.parse(fs.readFileSync(at('species-found.json'))), DATA = require('./species-data.js'), Sp = require('./species.js'), { middle } = require('./species-search.js'), WORDS = require('./species-words.js');
const own = r => /\b(mine|my)\b/i.test(r.note || ''), short = []; const list = []; for (const d of DATA) {
  const o = F[d.name]; if (!o || !o.best) continue; const alive = o.fresh.filter(f => !f.dead), rows = middle(d, alive), met = rows.filter(r => r.word !== 'far').length, inside = rows.filter(r => r.word === 'inside').length;
  const show = alive.map(f => [Sp.compare(f, d.wants).reduce((s, r) => s + Math.min(1, r.off), 0), f.seed]).sort((a, b) => a[0] - b[0]);      // the page shows the middle one of the ten, not the best
  list.push(Object.assign({}, d, { genes: o.best, seed: show[show.length >> 1][1], score: rows.filter(r => !own(r) && r.word !== 'far').length + ' of ' + rows.filter(r => !own(r)).length, alive: alive.length }, WORDS[d.name]));
  const say = l => l.filter(r => r.word === 'inside').length + ' inside, ' + l.filter(r => r.word === 'close').length + ' close, ' + l.filter(r => r.word === 'far').length + ' far'; short.push('| ' + [d.name, say(rows.filter(r => !own(r))), say(rows.filter(own)), rows.filter(r => r.word !== 'inside').map(r => r.key + ' (' + r.word + ')').join(', ') || 'nothing'].join(' | ') + ' |');
  console.log('\n### ' + d.name + ': ' + inside + ' inside, ' + (met - inside) + ' close, ' + (rows.length - met) + ' far; ' + alive.length + ' of 10 live\n\n| | grown (10 trees: least, middle, most) | real | |\n|---|---|---|---|'); const n = x => +x.toPrecision(2); for (const r of rows) console.log('| ' + [r.key, [r.least, r.got, r.most].map(n).join(', '), n(r.lo) + ' to ' + n(r.hi), r.word].join(' | ') + ' |');
}
fs.writeFileSync(at('species-found.js'), '/* Made by species-build.js. */\nwindow.TREE_SPECIES = ' + JSON.stringify(list) + ';\n');
console.log('\n| Species | Published numbers | My own limits | Outside |\n| --- | --- | --- | --- |\n' + short.join('\n'));
