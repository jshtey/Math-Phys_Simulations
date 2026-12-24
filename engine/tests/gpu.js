// node engine/tests/gpu.js [part of a name]   Opens a headless browser and compares the WebGPU water with the plain one. Needs Playwright.
const http = require('http'), fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..');
let pw; try { pw = require('playwright'); } catch (e) { console.log('skipped: Playwright is not installed'); process.exit(0); }
const page = '<!DOCTYPE html><title>t</title>' + ['water.js', 'water-gpu.js', 'tests/compare.js'].map(s => '<script src="/' + s + '"></script>').join('');
const server = http.createServer((q, r) => { if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end(page); } else { r.setHeader('content-type', 'text/javascript'); try { r.end(fs.readFileSync(path.join(dir, path.normalize(q.url)))); } catch (e) { r.statusCode = 404; r.end(); } } });
server.listen(0, async () => { const b = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan'] }), p = await b.newPage(); let bad = 0; p.on('pageerror', e => { console.log(e.message); bad++; });
  await p.exposeFunction('report', r => { if (!r.ok) bad++; console.log((r.ok ? 'ok   ' : 'FAIL ') + r.name + ': ' + Number(r.value).toPrecision(3) + r.unit + ' (limit ' + r.limit + ') ' + (r.note || '')); });
  p.on('console', m => console.log(m.text().slice(0, 600)));
  await p.goto('http://localhost:' + server.address().port + '/'); try { const r = await p.evaluate(only => compareWater(Water, WaterGPU, report, only), process.argv[2] || ''); console.log('graphics card: ' + r.card); if (process.argv[2] === 'speed') console.log(await p.evaluate(() => compareWater.speed(Water, WaterGPU, 256, 4))); } catch (e) { console.log(e.message.slice(0, 1500)); bad++; }
  await b.close(); server.close(); process.exit(bad ? 1 : 0); });
