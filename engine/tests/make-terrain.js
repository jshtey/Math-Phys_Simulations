// node engine/tests/make-terrain.js   Makes the test page's terrain: a V2 range for two million years, with rivers.js at G = 1.
const M = require('../land/mountain.js'), R = require('../rivers.js'), m = new M({ n: 200, seed: +process.argv[3] || 7, cause: process.argv[2] || 'collide', temp: 7 }); R.attach(m, { G: 1 }); while (m.year < 2e6) m.step(10000); m.drain();
require('fs').writeFileSync(require('path').join(__dirname, '../test-page/terrain.json'), JSON.stringify(m.save())); console.log('peak', Math.max(...m.z).toFixed(0), 'm; ice in', m.ice.filter(v => v > 5).length, 'cells');
