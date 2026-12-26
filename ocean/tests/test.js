/* Known-answer tests. node ocean/tests/test.js [words in a title] */
'use strict';
const path = require('path'), fs = require('fs'), zlib = require('zlib'), root = path.join(__dirname, '..'), need = f => require(path.join(root, f));
const LE = need('lib/light-engine.js'), WL = need('water-light.js'), SeaWaves = need('sea-waves.js'), Seafloor = need('seafloor.js');
const only = process.argv.slice(2).join(' ').toLowerCase(), jobs = []; let bad = 0, count = 0; const test = (name, f) => jobs.push([name, f]);
const ok = (what, got, want, tol, unit = '') => { const e = Math.abs(got - want), rel = want ? e / Math.abs(want) : e, pass = rel <= tol; count++; if (!pass) bad++; console.log(`  ${pass ? 'ok  ' : 'FAIL'} ${what}: ${+got.toPrecision(5)}${unit}, known ${+want.toPrecision(5)}${unit}, off ${(rel * 100).toPrecision(2)}% (allowed ${tol * 100}%)`); return pass; };
const yes = (what, pass, more = '') => { count++; if (!pass) bad++; console.log(`  ${pass ? 'ok  ' : 'FAIL'} ${what} ${more}`); };
const PI = Math.PI, air = LE.makeAtmosphere({ haze: .1 }), light = deg => { const m = LE.skyMap(air, deg * PI / 180); return { sun: deg * PI / 180, direct: m.direct, sky: m.sky }; };

test('1 light left in pure water, each color', () => {   // Pope and Fry 1997: loss by absorption alone, exp(-a z)
  const table = fs.readFileSync(path.join(__dirname, 'pope-fry-1997.txt'), 'utf8').split('\n').map(l => l.trim().split(/\s+/).map(Number)).filter(r => r.length === 2 && r[0] >= 380);   // the table as published at omlc.org, 1/cm
  yes('all 140 rows equal the published table', table.length === 140 && table.every(([nm, a]) => Math.abs(WL.pureAbsorption(nm) - a * 100) < 1e-6));
  for (const [nm, a] of [[417.5, .00442], [450, .00922], [500, .0204], [550, .0565], [600, .2224], [650, .34], [700, .624]]) for (const z of [1, 10, 100]) if (a * z < 40) ok(`${nm} nm at ${z} m`, Math.exp(-WL.pureAbsorption(nm) * z), Math.exp(-a * z), 1e-9);
});
test('2 loss of daylight in the real sea', () => {        // two published models against each other: ours (absorption + Gordon 1989) and Morel and Maritorena 2001 directly
  for (const chl of [.03, .08, .3, 1]) { const op = WL.optics({ chl }), f = WL.field(op, light(60)); for (const i of [2, 4, 6, 8]) ok(`Kd at ${LE.NODES[i]} nm, chlorophyll ${chl}`, f.kd[i], WL.kdMorel(LE.NODES[i], chl), .25, ' /m'); }
});
test('3 the 1% light depth near Hawaii', () => {          // Station ALOHA: 105 m in winter, 121 m in summer (search excerpt). Photons 400 to 700 nm, chlorophyll 0.08 everywhere
  for (const [deg, z] of [[42, 105], [70, 121]]) { const f = WL.field(WL.optics({ chl: .08 }), light(deg)), par = d => { let s = 0; for (let nm = 400; nm <= 700; nm += 5) s += LE.sampleAt(WL.daylight(f, d), nm) * LE.sunSpectrum(nm) * nm; return s; }, p0 = par(0); let d = 0; while (par(d) > .01 * p0) d++; ok(`Sun ${deg} degrees up`, d, z, .25, ' m'); }
});
test('4 mirror angle from below, and bending', () => {
  ok('mirror begins at', WL.critical(1.333) * 180 / PI, 48.6, .002, ' degrees'); ok('our index at 550 nm', WL.W, 1.334, .001);
  const c = WL.critical(); ok('reflected just past it', WL.reflect(WL.W, 1, Math.cos(c + 1e-3)), 1, 1e-12); for (const d of [20, 40, 48]) { const i = d * PI / 180, t = Math.asin(WL.W * Math.sin(i)); ok(`reflected at ${d} degrees, by the sine and tangent form of Fresnel's equations`, WL.reflect(WL.W, 1, Math.cos(i)), ((Math.sin(i - t) / Math.sin(i + t)) ** 2 + (Math.tan(i - t) / Math.tan(i + t)) ** 2) / 2, 1e-9); }
  ok('straight down, reflected', WL.reflect(1, 1.333, 1), .0204, .005); let worst = 0, len = 0;
  for (const h of [-300, -20, -1, -.05, .05, 2, 100, 3000]) for (const d of [.01, 1, 30, 4000]) for (const r of [0, .5, 20, 900, 30000]) { const b = WL.bend(h, d, r), sa = b.air / Math.hypot(1, b.air), sw = b.water / Math.hypot(1, b.water), end = h > 0 ? h * b.air + d * b.water : -h * b.water + d * b.air; worst = Math.max(worst, Math.abs(sa - WL.W * sw)); len = Math.max(len, Math.abs(end - r) / (r + 1)); }
  yes('Snell\'s law on 160 rays', worst < 1e-9, 'worst ' + worst.toExponential(1)); yes('each ray ends on its target', len < 1e-3, 'worst miss ' + (len * 100).toFixed(4) + '% of the distance');
  ok('a coin 1 m deep, seen from above, looks', (() => { const b = WL.bend(5, 1, .01); return 1 / (b.air / b.water); })(), 1 / WL.W, 1e-3, ' m deep');
});
test('5 wave speed against length and depth', () => {
  const k = L => 2 * PI / L; ok('100 m wave, deep', SeaWaves.speed(k(100), Infinity), Math.sqrt(9.80665 * 100 / (2 * PI)), 1e-3, ' m/s'); ok('200 m wave in 2 m of water', SeaWaves.speed(k(200), 2), Math.sqrt(9.80665 * 2), 1e-3, ' m/s');
  ok('100 m wave in 10 m', SeaWaves.speed(k(100), 10), Math.sqrt(9.80665 * 100 / (2 * PI) * (1 - Math.exp(-.4 * PI)) / (1 + Math.exp(-.4 * PI))), 2e-3, ' m/s'); ok('slowest wave there is (textbooks: 0.231 m/s in fresh water)', SeaWaves.speed(SeaWaves.KM), .231, .02, ' m/s'); ok('its length (textbooks: 1.71 cm in fresh water)', 2 * PI / SeaWaves.KM, .0171, .02, ' m'); ok('deep: groups go half as fast', SeaWaves.groupSpeed(k(50)) / SeaWaves.speed(k(50)), .5, 1e-3);
  for (const d of [1000, 6]) {   // one wave in the real sum, followed by its phase
    const s = new SeaWaves({ wind: 0, depth: d }), B = s.bands[0]; B.re[4] = .5; s.update(); const n = 64, L = 128, at = () => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const x = i * L / n, h = s.sum('h', x, 0); a += h * Math.cos(k(L) * x); b += h * Math.sin(k(L) * x); } return Math.atan2(b, a); };
    const p = at(); for (let i = 0; i < 60; i++) s.step(1 / 60); let dp = at() - p; dp = Math.atan2(Math.sin(dp), Math.cos(dp)); ok(`128 m wave drawn in ${d} m`, dp / k(L), Math.sqrt(9.80665 / k(L) * Math.tanh(k(L) * d)), 2e-3, ' m/s'); }
});
test('6 the sea the wind makes', () => {
  for (const U of [3, 5, 10]) { const w = SeaWaves.wind(U), mss = SeaWaves.integrate(k => k * k * w.S(k), w.kp / 20, 5000); ok(`slopes at ${U} m/s against photographs of the Sun's glitter (Cox and Munk 1954)`, mss, .003 + .00512 * U, .3); }
  for (const U of [8, 12]) { const w = SeaWaves.wind(U); ok(`height of a full-grown sea at ${U} m/s (Pierson and Moskowitz 1964)`, 4 * Math.sqrt(SeaWaves.integrate(w.S, w.kp / 20, 5000)), .21 * (1.026 * U) ** 2 / 9.80665, .2, ' m'); }
  let v = 0, sl = 0, n = 0; const seeds = 6; for (let q = 1; q <= seeds; q++) { const s = new SeaWaves({ wind: 6, seed: q, swell: { height: 1, period: 10, toward: 1 } }); s.step(3); for (const B of s.bands) { let a = 0, b = 0; for (let i = 0; i < B.h.length; i++) { a += B.h[i] ** 2; b += B.sx[i] ** 2 + B.sz[i] ** 2; } v += a / B.h.length; sl += b / B.h.length; } n++; if (q === 1) { let e = 0; for (const [x, z] of [[3, 4], [100, 7], [-33, 250]]) { const u = .02; e = Math.max(e, Math.abs((s.sample(s.bands[1].h, 32, x + u, z) - s.sample(s.bands[1].h, 32, x - u, z)))); } this.s = s; } }
  const w = SeaWaves.wind(6), H = SeaWaves.integrate(w.S, w.kp / 20, 5000) + 1 / 16; ok('height of the drawn sea, 6 seas', 4 * Math.sqrt(v / n), 4 * Math.sqrt(H), .1, ' m'); const top = PI * 128 / (32 / 7); ok('its slopes, down to 7 cm waves', sl / n, SeaWaves.integrate(k => k * k * w.S(k), w.kp / 20, top), .1);
});
test('7 light patterns: where a wave focuses', () => {     // rays bent by a single small wave, by Snell's law without shortcuts, against the lens formula
  const A = .01, L = 2, k = 2 * PI / L, n = WL.W, f = WL.focusDepth(A, L); let best = 0, at = 0;
  for (let z = f * .5; z < f * 2; z += f / 400) { const land = x => { const s = -A * k * Math.sin(k * x), t = Math.atan(-s), r = Math.asin(Math.sin(t) / n); return x + (z + A * Math.cos(k * x)) * -Math.tan(t - r); }, e = 1e-3, g = Math.abs((land(e) - land(-e)) / (2 * e)); if (1 / g > best) { best = 1 / g; at = z; } } ok('depth of the bright line', at, f, .02, ' m');
});
test('8 what you see through water', () => {
  const op = WL.optics({ chl: .08 }), f = WL.field(op, light(60)), none = new Array(16).fill(0), far = WL.through(op, f, none, { len: 1e5, up: -1, cosSun: -f.mu });
  for (const i of [1, 5, 8]) { const u = op.bb[i] / (op.a[i] + op.bb[i]); ok(`endless deep water, looking straight down, ${LE.NODES[i]} nm (Gordon 1988)`, far[i], (.0949 * u + .0794 * u * u) * f.ed[i], .02); }
  const c = WL.through(WL.optics({ k: 0, chl: 0 }), WL.field(WL.optics({ k: 0, chl: 0 }), light(60)), light(60).sky, { len: 5000, up: -1 }); ok('perfectly clear: 5 km takes away nothing', c[7], light(60).sky[7], 1e-12);
  const rgb = LE.toLinearRGB(LE.toXYZ(far)); yes('the deep sea is blue', rgb[2] > 2 * rgb[1] && rgb[2] > 2 * rgb[0], rgb.map(v => v.toExponential(1)).join(' ')); ok('all Rayleigh light', (() => { let s = 0; for (let i = 0; i < 2000; i++) { const x = -1 + (i + .5) / 1000; s += WL.phaseSea(x) * 2 * PI / 1000; } return s; })(), 1, .001);
  ok('Secchi depth of the clearest natural sea water found (Gieskes 1987: 80 m, Weddell Sea, chlorophyll about 0.02)', WL.secchi(WL.optics({ chl: .02 }), f), 80, .3, ' m');
});
test('9 the seafloor file', async () => {
  const get = (f, t) => { const b = fs.readFileSync(path.join(root, 'data', f)); return t === 'json' ? JSON.parse(b) : b; }, s = await Seafloor.load('', { get, inflate: z => zlib.inflateSync(z) }); this.floor = s;
  // read straight from NOAA's files with rasterio, not through ours: tests/seafloor-points.json
  const pts = JSON.parse(fs.readFileSync(path.join(__dirname, 'seafloor-points.json'))), err = pts.map(p => Math.abs(s.height(p.x, p.z) - p.y)); for (const c of [3, 12]) { const e = err.filter((_, i) => pts[i].cell === c).sort((a, b) => a - b); yes(`${e.length} points in the ${c} m map`, e[e.length >> 1] < c * .1 && e[Math.floor(e.length * .9)] < c * .5, `middle error ${e[e.length >> 1].toFixed(2)} m, 9 in 10 within ${e[Math.floor(e.length * .9)].toFixed(2)} m, worst ${e[e.length - 1].toFixed(1)} m`); }
  let jump = 0; for (const L of s.levels.slice(0, 2)) { const x0 = L.x, z = L.z + L.n * L.cell / 2; for (let i = 0; i < 400; i++) { const x = x0 + i * L.cell * .3 - 20; jump = Math.max(jump, Math.abs(s.height(x + .01, z) - s.height(x, z))); } } yes('no step where the maps join', jump < .1, 'largest ' + jump.toFixed(3) + ' m');
  const flat = new Seafloor([{ n: 4, cell: 10, x: 0, z: 0, h: Float32Array.from({ length: 16 }, (_, i) => -(i % 4) * 5) }]); ok('any other height map plugs in', flat.height(15, 12), -7.5, 1e-6, ' m');
});
module.exports = { ok, yes, test };
for (const f of ['test-life.js', 'test-drone.js', 'test-places.js']) if (fs.existsSync(path.join(__dirname, f))) require('./' + f)({ ok, yes, test, need, root, fs, path, zlib });
(async () => { for (const [name, f] of jobs) if (!only || name.toLowerCase().includes(only)) { console.log(name); try { await f(); } catch (e) { bad++; console.log('  FAIL ' + e.stack); } } console.log(`\n${count - bad} of ${count} checks pass`); process.exitCode = bad ? 1 : 0; })();
