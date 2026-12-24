// node engine/tests/water.js [name]   The plain water engine against known answers. Every line prints the measured error.
const W = require('../water.js'), G = 9.81;
let bad = 0; const ok = (name, value, limit, note = '') => { const good = Math.abs(value) <= limit; if (!good) bad++; console.log((good ? 'ok   ' : 'FAIL ') + name + ': ' + Number(value).toPrecision(3) + ' (limit ' + limit + ') ' + note); };
const only = process.argv[2], test = (n, f) => { if (!only || only === n) f(); };
const grid = (nx, ny, f) => Float64Array.from({ length: nx * ny }, (_, c) => f(c % nx, c / nx | 0)), pc = x => (100 * x).toFixed(2) + '%';
const order = e => e.slice(1).map((v, k) => Math.log2(e[k] / v).toFixed(2)).join(', ');
const rough = (i, j) => 8 * Math.sin(i * 0.9) * Math.cos(j * 1.3) + 5 * Math.sin(i * 0.21 + j * 0.17) + 3 * Math.sin(i * 2.1 - j * 1.7);
let rs = 1; const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };

test('rest', () => { rs = 5; const z = grid(60, 50, (i, j) => 3000 + rough(i, j) + 6 * rnd()), h = z.map(v => Math.max(0, 3001 - v)); let top = 0, dry = 0;
  for (const edges of ['wall', 'sea']) { const w = new W({ nx: 60, ny: 50, cell: 10, z, h, edges, seaLevel: 3001, still: 0 }); w.advance(1200); for (let c = 0; c < w.n; c++) { top = Math.max(top, w.speed(c)); if (!h[c]) dry++; } }
  ok('lake with islands over rough ground, fastest water after 20 minutes, m/s', top, 1e-9, (dry / 2) + ' of 3000 cells are islands'); });

// Exact dam breaks: Ritter (1892) on a dry bed, Stoker (1957) on a wet one
function dam(h1, h0) { const c1 = Math.sqrt(G * h1); if (!h0) return s => s < -c1 ? h1 : s > 2 * c1 ? 0 : (2 * c1 - s) ** 2 / (9 * G);
  let a = h0, b = h1; const f = m => 2 * (c1 - Math.sqrt(G * m)) - (m - h0) * Math.sqrt(G / 2 * (1 / m + 1 / h0)); for (let k = 0; k < 200; k++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; }
  const hm = a, um = 2 * (c1 - Math.sqrt(G * hm)), S = hm * um / (hm - h0); return s => s < -c1 ? h1 : s < um - Math.sqrt(G * hm) ? (2 * c1 - s) ** 2 / (9 * G) : s < S ? hm : h0; }
test('dam', () => { for (const [h1, h0, name] of [[10, 0, 'dry bed (Ritter)'], [10, 1, 'wet bed (Stoker)']]) { const err = [], ex = dam(h1, h0);
    for (const n of [100, 200, 400]) { const dx = 2000 / n, w = new W({ nx: n, ny: 3, cell: dx, z: 0, h: grid(n, 3, i => i < n / 2 ? h1 : h0), manning: 0, edges: 'wall' }); w.advance(40); let e = 0, s = 0; for (let i = 0; i < n; i++) { const x = ex(((i + 0.5) * dx - 1000) / 40); e += Math.abs(w.h[n + i] - x); s += x; } err.push(e / s); }
    ok('dam break, ' + name + ', mean depth error at 5 m cells', err[2], 0.006, 'at 20, 10, 5 m: ' + err.map(pc).join(', ') + '; orders ' + order(err)); }
  const n = 121, w = new W({ nx: n, ny: n, cell: 5, z: 0, h: grid(n, n, (i, j) => Math.hypot(i - 60, j - 60) < 20 ? 10 : 1), manning: 0, edges: 'wall' }); w.advance(12); let lo = 9e9, hi = 0; for (let k = 0; k < 360; k++) { const t = k * Math.PI / 180, h = w.heightAt((60 + 20 * Math.cos(t)) * 5, (60 + 20 * Math.sin(t)) * 5, w.h); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  ok('round dam break: depth on a circle, highest over lowest - 1', hi / lo - 1, 0.01, 'on the old rim, 100 m out; at the moving front the grid shows up to 8%'); });

test('slope', () => { let worst = 0, off = 0, note = ''; // u = h^(2/3) S^(1/2) / n, straight downhill, from rest, in 24 directions
  for (const [S, H] of [[0.002, 2], [0.02, 1], [0.1, 0.5], [0.5, 0.2], [1, 3], [0.3, 0.001]]) { let e = 0; for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, cx = Math.cos(a), cy = Math.sin(a), n = 12, w = new W({ nx: n, ny: n, cell: 20, z: grid(n, n, (i, j) => 500 - S * 20 * (i * cx + j * cy)), h: H, edges: 'through' });
      const ex = H ** (2 / 3) * Math.sqrt(S) / 0.035; for (let k = 0; k < 24; k++) w.advance(ex / G / S); for (let c = 0; c < n * n; c++) { const u = w.hu[c] / w.h[c], v = w.hv[c] / w.h[c]; e = Math.max(e, Math.abs((u * cx + v * cy) / ex - 1), Math.abs(w.h[c] / H - 1)); off = Math.max(off, Math.abs(v * cx - u * cy) / ex); } } worst = Math.max(worst, e); note += ' ' + S + ' (' + H + ' m deep): ' + e.toExponential(1) + ';'; }
  ok("steady flow down a plane at Manning's speed, 24 directions, worst error of any cell", worst, 1e-6, 'by slope' + note); ok('and sideways drift over speed', off, 1e-6); });

test('fast', () => { const S = 1, w = new W({ nx: 30, ny: 6, cell: 50, z: grid(30, 6, i => 5000 - 50 * S * i), h: 20, manning: 0, edges: 'through' }); w.advance(20); let e = 0; for (let c = 0; c < w.n; c++) e = Math.max(e, Math.abs(w.speed(c) / (G * S * 20) - 1)); ok('no speed cap: 20 s of free sliding reaches g S t = ' + (G * 20).toFixed(0) + ' m/s, worst error', e, 1e-6); });

test('rainplane', () => { // steady kinematic wave: h(x) = (n r x / sqrt S)^(3/5)
  const n = 80, dx = 5, S = 0.05, r = 100, w = new W({ nx: n, ny: 4, cell: dx, z: grid(n, 4, i => 100 - S * dx * i), rain: r, edges: { west: 'wall', north: 'wall', south: 'wall', east: 'open' } }); w.advance(7200); let e = 0, k = 0; const x0 = w.books.left; w.advance(600);
  for (let i = 5; i < n; i++) { const ex = (0.035 * r / 3.6e6 * (i + 0.5) * dx / Math.sqrt(S)) ** 0.6; e += Math.abs(w.h[n + i] / ex - 1); k++; }
  ok('steady rain on a plane against the kinematic wave, mean depth error', e / k, 0.01); ok('and outflow over rain - 1', (w.books.left - x0) / (r / 3.6e6 * w.A * w.n * 600) - 1, 1e-6); });

test('bowl', () => { // Thacker (1981) in a paraboloid z = h0 (r2/a2 - 1): the tilted flat surface that circles, and the round one that breathes
  const a = 1000, h0 = 10, L = 3000, om = Math.sqrt(2 * G * h0) / a, eta = 400, P = 2 * Math.PI / om, om2 = 2 * om, r1 = 1200, Aa = (r1 ** 4 - a ** 4) / (r1 ** 4 + a ** 4);
  const flat = (x, y, t) => h0 * (1 - (x * x + y * y) / a / a) + eta * h0 / a / a * (2 * x * Math.cos(om * t) + 2 * y * Math.sin(om * t) - eta), round = (x, y, t) => { const q = 1 - Aa * Math.cos(om2 * t), r = (x * x + y * y) / a / a; return h0 * (Math.sqrt(1 - Aa * Aa) / q - r * (1 - Aa * Aa) / q / q); };
  for (const [name, f, T, vel] of [['circling', flat, P, (x, y) => [0, eta * om]], ['breathing', round, P / 2, () => [0, 0]]]) { const err = [], shift = []; let keep = 0;
    for (const n of [50, 100, 200]) { const dx = L / n, at = (i, j) => [(i + 0.5) * dx - L / 2, (j + 0.5) * dx - L / 2], h = grid(n, n, (i, j) => Math.max(0, f(...at(i, j), 0))), w = new W({ nx: n, ny: n, cell: dx, z: grid(n, n, (i, j) => { const [x, y] = at(i, j); return h0 * ((x * x + y * y) / a / a - 1); }), h, u: grid(n, n, (i, j) => h[j * n + i] ? vel(...at(i, j))[0] : 0), v: grid(n, n, (i, j) => h[j * n + i] ? vel(...at(i, j))[1] : 0), manning: 0, edges: 'wall' });
      w.advance(T); let e = 0, s = 0; for (let c = 0; c < n * n; c++) { const ex = Math.max(0, f(...at(c % n, c / n | 0), T)); e += Math.abs(w.h[c] - ex); s += ex; } err.push(e / s); keep = w.budget().gap; }
    ok('Thacker bowl, ' + name + ', mean depth error after one swing, 15 m cells', err[2], 0.02, 'at 60, 30, 15 m: ' + err.map(pc).join(', ') + '; orders ' + order(err) + '; water gap ' + keep.toExponential(1)); } });

test('time', () => { // same grid, shorter steps: how fast does the error of the time stepping fall? A smooth pulse running down a rough-bedded slope
  const n = 60, run = (ord, dt) => { const w = new W({ nx: n, ny: n, cell: 20, order: ord, still: 0, z: grid(n, n, (i, j) => 50 - 0.2 * i - 0.1 * j), h: grid(n, n, (i, j) => 1 + 0.3 * Math.exp(-((i - 25) ** 2 + (j - 25) ** 2) / 60)), manning: 0.06, edges: 'through' }); for (let k = 0; k < Math.round(48 / dt); k++) w.step(dt); return w; };
  const diff = (a, b) => { let e = 0; for (let c = 0; c < n * n; c++) e += Math.abs(a.hu[c] - b.hu[c]) + Math.abs(a.h[c] - b.h[c]); return e; };
  for (const ord of [1, 2]) { const ref = run(2, 0.0625), e = [2, 1, 0.5].map(dt => diff(run(ord, dt), ref)); const p = Math.log2(e[1] / e[2]); ok('time order, order: ' + ord + ' (measured minus nominal)', p - ord, 0.3, 'measured ' + order(e)); } });

const messy = (o = {}) => { const nx = 48, ny = 48, z = grid(nx, ny, (i, j) => 200 - 2.1 * i + 1.3 * j + 1.7 * rough(i, j)), w = new W(Object.assign({ nx, ny, cell: 25, z, rain: grid(nx, ny, (i, j) => 30 + 20 * Math.sin(i / 7) + j / 3), edges: 'open' }, o)); w.addSpring(9, 13, 40); w.fillTo(z[20 * nx + 30] + 12, 30, 20); return w; };
test('book', () => { let g = 0, n = ''; for (const edges of ['open', 'wall', 'through', 'sea']) { const w = messy({ edges, seaLevel: 150 }); w.advance(900); w.moveGround(grid(48, 48, (i, j) => rnd() * 3)); w.setSea(120); w.advance(900); const b = w.budget(); g = Math.max(g, Math.abs(b.gap)); n += edges + ' ' + b.gap.toExponential(1) + ' (cut to zero ' + (b.start || w.books.clip).toExponential(0) + '); '; } ok('storm, spring, lake, sea and moving ground: water unaccounted for, over all water', g, 1e-11, n); });

test('turn', () => { // the same storm on the map turned and mirrored all 8 ways
  const n = 48, run = f => { const at = (i, j) => f(i, j), pick = a => grid(n, n, (i, j) => { const [x, y] = at(i, j); return a[y * n + x]; }), b = messy(), w = new W({ nx: n, ny: n, cell: 25, z: pick(b.z), h: pick(b.h), sediment: { mud: 0.5, gravel: 0.5 }, edges: 'open' }); w.setRain(pick(b.rain).map(v => v * 3.6e6)); let s; for (let c = 0; c < n * n; c++) { const [x, y] = at(c % n, c / n | 0); if (x === 9 && y === 13) s = c; } w.addSpring(0, 0, 40, [s]); w.advance(400); return { w, at }; };
  const m = n - 1, base = run((i, j) => [i, j]).w; let eh = 0, es = 0, ez = 0; for (const f of [(i, j) => [m - i, j], (i, j) => [i, m - j], (i, j) => [m - i, m - j], (i, j) => [j, i], (i, j) => [m - j, i], (i, j) => [j, m - i], (i, j) => [m - j, m - i]]) { const { w, at } = run(f); for (let c = 0; c < n * n; c++) { const [x, y] = at(c % n, c / n | 0), b = y * n + x; eh = Math.max(eh, Math.abs(w.h[c] - base.h[b])); es = Math.max(es, Math.abs(w.speed(c) - base.speed(b)) * (base.h[b] > 0.001)); ez = Math.max(ez, Math.abs(w.z[c] - base.z[b])); } }
  ok('storm with erosion on 7 turned and mirrored maps, worst depth difference, m', eh, 1e-6); ok('worst speed difference, m/s', es, 1e-6); ok('worst ground difference, m', ez, 1e-6); });

test('sea', () => { const n = 40, w = new W({ nx: n, ny: n, cell: 20, z: grid(n, n, i => -5 + i * 0.3), edges: { west: 'sea', east: 'wall', north: 'wall', south: 'wall' }, seaLevel: 2 }); w.advance(20000); let e = 0; for (let c = 0; c < w.n; c++) if (w.h[c] > 0.01) e = Math.max(e, Math.abs(w.z[c] + w.h[c] - 2)); ok('an empty bay open to the sea fills to sea level, worst surface error, m', e, 0.02);
  const q = new W({ nx: 30, ny: 30, cell: 10, z: grid(30, 30, rough), h: grid(30, 30, (i, j) => Math.max(0, 5 - rough(i, j))), edges: 'wall', still: 0 }); q.advance(100); q.moveGround(new Float64Array(900).fill(7)); q.advance(1000); let t = 0; for (let c = 0; c < 900; c++) t = Math.max(t, q.speed(c)); ok('land and lake lifted 7 m together stay at rest, m/s', t, 1e-9); });

test('sediment', () => { const ws = W.settling(3e-5, 2650), w = new W({ n: 10, cell: 10, z: 0, h: 2, edges: 'wall', sediment: { mud: 0, gravel: 0 }, still: 0 }); w.hc.fill(0.01); w.books.sedStart = w.sedimentVolume(); w.advance(1000); ok('mud settling in still water against exp(-ws t / h)', w.hc[33] / (0.01 * Math.exp(-ws * 1000 / 2)) - 1, 1e-9, 'ws = ' + (ws * 1000).toFixed(3) + ' mm/s for 0.03 mm grains');
  const S = 0.01, H = 1.5, p = new W({ nx: 40, ny: 6, cell: 20, z: grid(40, 6, i => 100 - S * 20 * i), h: H, u: grid(40, 6, () => H ** (2 / 3) * Math.sqrt(S) / 0.035), edges: 'through', sediment: { mud: 0, gravel: 5 } }); p.advance(20); const th = H * S / (1.65 * 0.03), qb = 3.97 * (th - 0.0495) ** 1.5 * Math.sqrt(1.65 * G * 0.03 ** 3); ok('gravel on a steady slope against Wong and Parker (2006), worst cell', Math.max(...p.qx.slice(120 + 12, 120 + 30).map(q => Math.abs(q / qb - 1))), 1e-3, 'theta = ' + th.toFixed(3) + ', ' + (qb * 1e4).toFixed(2) + ' cm2/s');
  let g = 0; for (const edges of ['open', 'wall']) { const m = messy({ edges, sediment: { mud: 1, gravel: 1 } }); m.advance(1800); const b = m.budget(); g = Math.max(g, Math.abs(b.sedGap)); if (edges === 'open') { let up = 0, dn = 0; const z0 = messy().z; for (let c = 0; c < m.n; c++) { up = Math.max(up, m.z[c] - z0[c]); dn = Math.min(dn, m.z[c] - z0[c]); } console.log('     half an hour of flood: deepest cut ' + (-dn).toFixed(2) + ' m, thickest fill ' + up.toFixed(2) + ' m, ' + pc(b.sedLeft / b.sedStart) + ' left the map'); } } ok('storm with erosion: sediment unaccounted for, over all sediment', g, 1e-11); });
if (bad) { console.log(bad + ' failed'); process.exit(1); }
