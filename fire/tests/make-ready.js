/* make-ready.js: node make-ready.js name=state.json ... Writes ready.js from fires saved by world.save(), numbers cut to 4 digits. */
const fs = require('fs'), out = {}; for (const a of process.argv.slice(2)) { const [k, f] = a.split('='); out[k] = JSON.parse(fs.readFileSync(f), (_, v) => typeof v === 'number' ? +v.toPrecision(4) : v); out[k].burning = true; }
fs.writeFileSync(require('path').join(__dirname, '../ready.js'), '/* burning states of the ready-made fires, made by this sim from lighting them. See tests/make-ready.js */\nglobalThis.FireReady=' + JSON.stringify(out) + ';\n');
