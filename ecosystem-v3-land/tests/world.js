// The hooks change nothing for a world without a land, and world-land.js belongs to the world.js next to it.
const { check, end } = require('./kit.js'), fs = require('fs'), path = require('path'), H = require('../hooks.js'), dir = path.join(__dirname, '../eco/');
check('eco/world-land.js is eco/world.js with the hooks put in', fs.readFileSync(dir + 'world-land.js', 'utf8') === H.apply(fs.readFileSync(dir + 'world.js', 'utf8')), H.HOOKS.length + ' hooks');
const A = require('../eco/world.js'), B = require('../eco/world-land.js');
const mark = w => { let h = 0; const add = v => { h = (Math.imul(h, 31) + Math.round(v * 1e6)) | 0; }; for (const k of ['soil', 'grass', 'shrub', 'water', 'snow', 'fungi']) for (const v of w[k]) add(v); for (let i = 0; i < w.n; i++) { add(w.a.x[i]); add(w.a.y[i]); add(w.a.m[i]); } return h + ':' + w.n + ':' + w.births; };
for (const [seed, ways] of [[1, false], [2, true]]) { const r = [A, B].map(E => { const w = E.World({ seed, ways }); w.start(10); for (let d = 0; d < 400; d++) w.step(); return mark(w); }); check('without a land, 400 days run exactly as before, seed ' + seed + (ways ? ', with packs, care and migration' : ''), r[0] === r[1], r[0]); }
let no = ''; try { H.apply('nothing here'); } catch (x) { no = x.message; } check('a world.js that has changed is refused by name', /has changed/.test(no)); end();
