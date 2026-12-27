// The page's own scripts, and V2's beside them in a world of their own.
const fs = require('fs'), path = require('path'), vm = require('vm');
let W; for (const f of ['exact', 'surface', 'shapes', 'harmonics', 'plate', 'equations', 'solid', 'chladni']) W = require(`../${f}.js`);
W = require('../voice.js'); const old = path.join(__dirname, '../../wave2'), box = vm.createContext({ console }); vm.runInContext('var window = globalThis;', box);
for (const f of ['exact', 'surface', 'shapes', 'harmonics']) vm.runInContext(fs.readFileSync(`${old}/${f}.js`, 'utf8'), box);
const solve = (shape, opt) => W.finish(W.plateModes(shape, opt)), off = (a, b) => Math.abs(a / b - 1);
module.exports = { W, V2: box.W2, solve, off, old, here: path.join(__dirname, '..') };
