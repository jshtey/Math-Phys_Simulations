// Runs every known-answer check in checks.md against the solvers in this folder.
//   node test.js            all of them
//   node test.js pendulum   only the blocks with that word in their title
// Exits with 1 if any check fails, throws or doesn't run. Needs only Node.
const fs = require('fs'), os = require('os'), path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const LIMIT = 1e-6, PATIENCE = 120000;                  // how far off a number may be when the check doesn't say; ms before a block counts as stuck

// 'expression   // = answer, within 1%' becomes a call that compares the two
function instrument(code) {
  return code.split('\n').map(line => {
    const m = /^(.*?)\s*\/\/ = (.*)$/.exec(line); if (!m) return line;
    const [want, off] = m[2].split(', within ');
    if (off && !/^[\d.]+%$/.test(off)) throw Error('cannot read the limit in: ' + line);
    return `check(${JSON.stringify(m[1])}, ${m[1]}, ${want}, ${off ? parseFloat(off) / 100 : LIMIT});`;
  }).join('\n');
}

if (!isMainThread) {                                     // one block, in its own thread, so that no block sees another's globals
  const lines = [], check = (text, got, want, limit) => {
    const ok = typeof want === 'number' ? typeof got === 'number' && Math.abs(got - want) <= limit * Math.abs(want) : got === want;
    lines.push({ ok, text, got, want, limit });
  };
  const AsyncFunction = (async () => {}).constructor;
  (async () => {
    let error = null;
    try { await new AsyncFunction('require', 'fs', 'check', instrument(workerData))(require, fs, check); } catch (e) { error = e && e.stack || String(e); }
    parentPort.postMessage({ lines, error });
  })();
} else {
  process.chdir(__dirname);
  const word = (process.argv[2] || '').toLowerCase(), started = Date.now();
  const blocks = fs.readFileSync('checks.md', 'utf8').split(/^## /m).slice(1).map(part => {
    const code = (/```js\n([\s\S]*?)```/.exec(part) || [])[1] || '';
    return { title: part.split('\n')[0].trim(), code, count: code.split('// = ').length - 1 };
  }).filter(b => b.title.toLowerCase().includes(word));

  const run = b => new Promise(done => {
    const w = new Worker(__filename, { workerData: b.code }); let ended = false;
    const timer = setTimeout(() => end({ lines: [], error: 'no answer after ' + PATIENCE / 1000 + ' s' }), PATIENCE);
    const end = r => { if (ended) return; ended = true; clearTimeout(timer); w.terminate(); done(Object.assign(b, r)); };
    w.on('message', end); w.on('error', e => end({ lines: [], error: e.stack })); w.on('exit', () => end({ lines: [], error: 'stopped without an answer' }));
  });

  (async () => {
    const queue = blocks.slice(), cores = Math.max(1, Math.min(8, os.cpus().length));
    await Promise.all(Array.from({ length: cores }, async () => { while (queue.length) await run(queue.shift()); }));
    let passed = 0, total = 0, broken = 0;
    for (const b of blocks) {
      const good = b.lines.filter(l => l.ok).length, fine = !b.error && good === b.count && b.count > 0;
      passed += good; total += b.count; if (!fine) broken++;
      console.log(`${fine ? 'ok  ' : 'FAIL'}  ${b.title}  (${good} of ${b.count})`);
      for (const l of b.lines) if (!l.ok) console.log(`        ${l.text}\n          got ${l.got}, expected ${l.want}` + (typeof l.want === 'number' ? ` within ${+(l.limit * 100).toPrecision(3)}%` : ''));
      if (b.error) console.log('        ' + b.error.split('\n').slice(0, 4).join('\n        '));
    }
    console.log(`\n${passed} of ${total} checks passed, in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    process.exitCode = broken || !total ? 1 : 0;
  })();
}
