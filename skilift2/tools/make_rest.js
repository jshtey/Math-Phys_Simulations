/* Settles the seven ropes and saves their shapes, so the page opens at once. node make_rest.js */
const fs = require('fs'), D = __dirname + '/../', Land = require(D + 'land.js'), B = require(D + 'chairs.js');
const get = async n => { const b = fs.readFileSync(D + 'data/' + n); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
(async () => { const L = await Land.load(get), o = {}; for (const p of B.plans(L)) o[p.key] = new B.FixedLift(p).saved; fs.writeFileSync(D + 'data/ropes.json', JSON.stringify(o)); console.log(fs.statSync(D + 'data/ropes.json').size); })();
