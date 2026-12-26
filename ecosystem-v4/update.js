// node ecosystem-v4/update.js [--fetch]   Copies the newest engine and ecosystem files into this folder, then builds eco/world-land.js.
// Nothing here is edited by hand: land/*.js, eco/world.js and terrain/*.js are exact copies (terrain/reused/ points to land/, which holds the same two files). A new terrain engine can grow other lands from the same causes: run search/ again after it changes. Run the tests afterwards: node ecosystem-v4/tests/all.js
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const git = (...a) => execFileSync('git', a, { cwd: __dirname, maxBuffer: 1 << 28 });
const FROM = [
  { branch: 'claude/gallant-thompson-vroikk', files: { 'engine/land/mountain.js': 'land/mountain.js', 'engine/land/plates.js': 'land/plates.js' } },
  { branch: 'claude/cool-noether-1pptpe', files: { 'ecosystem3/world.js': 'eco/world.js' } },
  { branch: 'claude/adoring-cannon-feicqx', files: Object.fromEntries(['terrain', 'climate', 'coast', 'dunes', 'slides'].map(f => ['terrain/engine/' + f + '.js', 'terrain/' + f + '.js'])) }
];
const log = {};
for (const { branch, files } of FROM) {
  if (process.argv.includes('--fetch')) git('fetch', '-q', 'origin', '+refs/heads/' + branch + ':refs/remotes/origin/' + branch);
  for (const f in files) { fs.writeFileSync(path.join(__dirname, files[f]), git('show', 'origin/' + branch + ':' + f)); log[files[f]] = { from: f, branch, commit: git('rev-parse', '--short', 'origin/' + branch).toString().trim() }; }
}
fs.writeFileSync(path.join(__dirname, 'sources.json'), JSON.stringify(log, null, 2) + '\n');
require('./hooks.js').build();
console.log(log);
