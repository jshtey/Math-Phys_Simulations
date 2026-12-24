// node engine/tests/make-terrain.js   Makes the test page's terrain: V1 of mountain.js (finer cells than V2) for two million years, with rivers.js at G = 1.
const M = require('../../mountain/mountain.js'), R = require('../rivers.js'), m = new M({ n: 128, cell: 500, seed: 7, shape: 'belt', temp: 7 }); R.attach(m, { G: 1 }); while (m.year < 2e6) m.step(10000); m.drain();
require('fs').writeFileSync(require('path').join(__dirname, '../test-page/terrain.json'), JSON.stringify(m.save())); console.log('peak', Math.max(...m.z).toFixed(0), 'm; ice in', m.ice.filter(v => v > 5).length, 'cells');
