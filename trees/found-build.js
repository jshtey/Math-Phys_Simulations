/* Turns reach.json (what search.js found) and strange.json (picked by eye out of random genomes) into found.js, the list the page shows. node found-build.js */
'use strict';
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, f), Form = require('./form.js'), R = JSON.parse(fs.readFileSync(at('reach.json'))), odd = JSON.parse(fs.readFileSync(at('strange.json')));
const cap = s => s[0].toUpperCase() + s.slice(1), ok = e => e.fits && e.fits[0] >= 0.5, list = [], rows = []; let yes = 0;
for (const w of Form.WORDS) { if (w === 'tiers') continue; /* by eye the best one found is not tiers, so it is left out */ const e = R.pool['shape:' + w][0]; if (ok(e) || e.fresh >= 1) list.push({ kind: 'form', name: cap(w), genes: e.g, start: w === 'flat top' || undefined }); }
for (const o of odd) list.push({ kind: 'alien', name: o.name, genes: o.genes });
for (const m in Form.MODELS) { const e = R.pool['model:' + m][0], sure = e.fresh >= 5; if (sure) yes++; if (sure) list.push({ kind: 'model', name: m, genes: e.g }); rows.push([m, Form.MODELS[m][0], (sure ? 'yes, ' : 'only ') + e.fresh + ' of 10']); }
fs.writeFileSync(at('found.js'), '/* Made by found-build.js. */\nwindow.TREE_FOUND = ' + JSON.stringify(list) + ';\nwindow.TREE_REACH = ' + JSON.stringify({ yes, rows }) + ';\n');
console.log(list.length + ' trees, models reached: ' + yes + ' of 23'); for (const r of rows) console.log(r[0].padEnd(12), r[2]);
