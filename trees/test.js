/* Known-answer checks. node test.js, or one group: node test.js light | wood | water | books | genes. Exits with 1 if any fails. */
'use strict';
const Gen = require('./genome.js'), P = require('./physics.js'), Grow = require('./grow.js'), { Random } = require('./random.js'), Form = require('./form.js');
const only = process.argv[2]; let bad = 0, done = 0, group = '';
const block = (name, f) => { group = name; if (!only || name.startsWith(only)) f(); };
const near = (what, got, want, tol) => { const off = Math.abs(got - want) / (Math.abs(want) || 1), ok = off <= tol; done++; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + group.padEnd(6) + what + ': ' + (+got.toPrecision(6)) + ', known ' + (+want.toPrecision(6)) + ', off ' + (off * 100).toPrecision(2) + '%'); };
const yes = (what, ok) => { done++; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + group.padEnd(6) + what); };
function rod(n, L, r, rho, d = [0, 0, 1]) {                           // a bare rod out of n pieces
  const t = new Grow.Tree({ genes: Gen.make([Gen.gene('always', 'leaf', 0)]), cap: n + 8 }); t.n = 0; t.tips = []; for (let i = 0; i < n; i++) { t.node(i - 1, d, [1, 0, 0], L / n, 0, 0); t.area[i] = t.sap[i] = Math.PI * r * r; t.rho[i] = rho; } return t;
}

block('light', () => {
  const sky = P.makeSky(Object.assign({}, P.EARTH, { lat: 35 })), rnd = Random(3);
  near('photons for each joule of sunlight, micromol (ASTM solar tables give about 1.7 to 1.8 above the air)', P.photonsPerJoule(5772), 1.75, 0.06);
  for (const wrap of [true, false]) {
    const g = new P.LightGrid(14, 12, 16, 0.5, 0, 0, sky, wrap); for (let i = 0; i < 400; i++) g.add(Math.floor(rnd() * 14 * 12 * 16), rnd() * 0.4); for (let i = 0; i < 100; i++) g.addFlat(Math.floor(rnd() * 14 * 12 * 16), 0.2, 0.6, 0, 0.8); g.run();
    if (wrap) near('energy in = caught + out below, endless stand, worst direction', Math.max(...g.books.map(b => Math.abs((b[2] + b[3]) / b[0] - 1))) + 1, 1, 1e-10); else yes('open field: caught + out below is never more than comes in', g.books.every(b => b[4] > -1e-9 * b[0]));
  }
  { const g = new P.LightGrid(6, 6, 10, 1, 0, 0, sky, true); for (let c = 0; c < 360; c++) g.add(c, 0.3); g.run(1); const d = 5, b = g.books[d]; near('even leaves let light through as Beer and Lambert say', b[3] / b[0], Math.exp(-0.5 * 3 / sky.dirs[d][2]), 1e-6); const e = 1, q = g.books[e]; near('the same with a slanting star', q[3] / q[0], Math.exp(-0.5 * 3 / sky.dirs[e][2]), 1e-6); }
  { const ball = (d, cell) => {                                      // an opaque ball throws a shadow of pi R^2 whichever way light comes
      const R = 1.5, N = Math.round(7 / cell), K = Math.round(4 / cell), g = new P.LightGrid(N, N, K, cell, -3.5, -3.5, sky, false); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < K; k++) if (Math.hypot(-3.5 + (i + 0.5) * cell, -3.5 + (j + 0.5) * cell, (k + 0.5) * cell - 2) < R) g.add(k * N * N + j * N + i, 500 * cell * cell); g.run(); return g.books[d][2] * cell * cell * sky.dirs[d][2]; };
    for (const [d, tol] of [[5, 0.02], [2, 0.05], [0, 0.09]]) near('light caught by an opaque ball 30 cells wide, light ' + Math.round(Math.asin(sky.dirs[d][2]) * 57.3) + ' degrees high, m2 (low light smears)', ball(d, 0.1), Math.PI * 2.25, tol);
    yes('and the smear shrinks with finer cells', ball(0, 0.06) < ball(0, 0.1) && ball(0, 0.1) < ball(0, 0.2)); }
  { const g = new P.LightGrid(9, 9, 9, 1, 0, 0, sky, true); g.addFlat(4 * 81 + 40, 0.01, 0, 0, 1); g.run(1); near('a small level plate catches its area times the sine of the light\'s height, m2', g.books[1][2] * sky.dirs[1][2], 0.01 * sky.dirs[1][2], 0.02); }
  const leaf = P.makeLeaf(P.EARTH); { const Ca = 420e-6 * 101325, Ci = Ca * leaf.chi, by = 50 * (Ci - 4.332) / (Ci + 41.03 * (1 + 0.21 * 101325 / 28210)); near('leaf in full light: Rubisco limit worked out by hand, umol/m2/s', leaf.gain(2900), by, 1e-6); near('leaf in the dark gains nothing', leaf.gain(0), 0, 1e-9); }
  near('water lost for each carbon, by hand: 1.6 D / (Ca - Ci)', leaf.waterPerCarbon, 1.6 * P.vaporDeficit(P.EARTH) / 101.325 / (420e-6 * (1 - leaf.chi)), 1e-9);
});

block('wood', () => {
  const g = 9.80665;
  { const L = 2, r = 0.05, rho = 500, t = rod(100, L, r, rho, [1, 0, 0]); for (let i = 0; i < 100; i++) t.z[i] = 5; t.dz.fill(0); const w = P.freshWood(rho) * Math.PI * r * r * g, EI = P.stiffness(rho) * Math.PI * r ** 4 / 4; t.z[0] = 5; const z0 = t.z[99]; t.weigh(g);
    let th = 0, dz = 0; for (let i = 0; i < 100; i++) { const M = t.X[i] - t.W[i] * (i + 0.5) * L / 100, d = M * (L / 100) / EI; dz += (th + d / 2) * L / 100; th += d; } near('level beam under its own weight sinks w L^4 / 8 E I, m', dz, w * L ** 4 / (8 * EI), 1e-3);
    const u = rod(100, L, r, rho, [Math.sqrt(1 - 0.25), 0, 0.5]), top = u.z[99], cos = Math.sqrt(0.75); u.sag(g, 6); near('the same through the growth code, a beam rising at 30 degrees: its end drops by w L^4 / 8 E I times cos^2', top - u.z[99], w * L ** 4 / (8 * EI) * cos * cos, 0.02); }
  for (const [rho, r, G] of [[500, 0.05, g], [700, 0.2, g], [500, 0.05, 3.71]]) { let lo = 1, hi = 400; for (let k = 0; k < 40; k++) { const L = (lo + hi) / 2; rod(80, L, r, rho).buckling(G) < 1 ? lo = L : hi = L; } near('tallest column before it buckles, radius ' + r + ' m, gravity ' + G + ' (Greenhill 1881), m', lo, P.tallest(P.stiffness(rho), r, P.freshWood(rho), G), 2e-3); }
  { const r = 0.05, dr = 1e-4, e = 1e-3; let M = 0; for (let k = 0; k < 2000; k++) { const a = 2 * Math.PI * (k + 0.5) / 2000; M += e / 2 * Math.cos(a) * (r * Math.cos(a)) * r * dr * 2 * Math.PI / 2000; } near('curvature from a ring whose two sides differ by a strain e, against adding up the ring', P.ringBend(e, dr, r), M / (Math.PI * r ** 4 / 4), 1e-6); }
  { const d = [Math.sqrt(0.75), 0, 0.5], one = rod(40, 2, 0.01, 500, d), nine = rod(40, 2, 0.01, 500, d), z0 = one.z[39]; for (let i = 0; i < 40; i++) { nine.area[i] *= 9; nine.many[i] = 9; } for (const t of [one, nine]) t.sag(9.80665, 8); near('a bundle of nine loose rods sinks as far as one of them, m', z0 - nine.z[39], z0 - one.z[39], 1e-9); }
  { let worst = 0, n = 0, moved = 0; const grown = k => { const s = new Grow.Site({ trees: [{ genes: Gen.random(Random(k)), seed: 1, cap: 1200 }], seed: 1 }), t = s.trees[0]; for (let y = 0; y < 12 && t.alive; y++) s.year(); return t; }, after = t => { t.sag(9.80665, 1); t.measure(); return t.height; };
    for (let k = 1; k < 60 && n < 6; k++) { const t = grown(k); if (!t.alive || t.n < 300) continue; const sum = () => { let a = 0, sap = 0; for (let i = 0; i < t.n; i++) { a += t.leaf[i] + t.flat[i] * t.len[i]; sap += t.sap[i] * t.len[i]; } return [a, t.mass(), sap, t.tips.reduce((a, b) => a + b.many, 0)]; }, a = sum(), was = t.n; t.cap = t.n; t.bundle(0.5); const b = sum(); if (t.n >= was) continue; n++; a.forEach((v, i) => { worst = Math.max(worst, Math.abs(b[i] - v) / Math.max(v, 1e-9)); }); moved = Math.max(moved, Math.abs(after(t) / after(grown(k)) - 1)); }
    near('bundling keeps leaf area, mass, living wood and twig count, worst of ' + n + ' trees', 1 + worst, 1, 1e-9); near('and bends nothing by itself: height next to the same tree not bundled, worst of ' + n, 1 + moved, 1, 1e-6); }
  { const r = 0.06, L = 6, rho = 500, make = F => { const t = rod(60, L, r, rho), f = new Float64Array(60); f[59] = F; t.own = new Float64Array(60); t.giveWay = () => null; return [t.storm(f, 0), t]; }; let lo = 0, hi = 1e5; for (let k = 0; k < 40; k++) { const F = (lo + hi) / 2; make(F)[0] ? hi = F : lo = F; } near('push at the top that snaps a pole: strength pi r^3 / 4 L, N', lo, P.strength(rho) * Math.PI * r ** 3 / 4 / L, 1e-3); yes('and it snaps at the foot', make(hi * 1.001)[1].alive === false); }
  { const E = P.stiffness(500), r = 0.01, L = 1, I = Math.PI * r ** 4 / 4, t = rod(100, L, r, 500), F = 2 * E * I / L ** 2, f = new Float64Array(100); f[99] = F; const keep = Math.cos; const s = t.giveWay(f);        // large bending against a separate integration
    let a = 0, ang = new Float64Array(400), zz = L, ff = F; for (let it = 0; it < 4000; it++) { let th = 0, z = 0; const n = new Float64Array(400); const top = zz; for (let i = 0; i < 400; i++) { th += ff * Math.max(0, top - z) / (E * I) * L / 400; n[i] = th; z += Math.cos(ang[i]) * L / 400; } for (let i = 0; i < 400; i++) ang[i] += 0.1 * (n[i] - ang[i]); zz = z; ff = F * Math.cos(ang[399]) ** 2; } near('a soft rod bent far over by wind: height left, m', s.zz[99], zz, 0.02); }
  { const w = Object.assign({}, P.EARTH, { wind: 20 }), s = new Grow.Site({ world: w, trees: [{ genes: Gen.random(Random(71)), seed: 71, cap: 1500 }], seed: 4 }); for (let y = 0; y < 18; y++) s.year(); const t = s.trees[0], g2 = s.grid; const q = 0.5 * P.airDensity(w) * P.windAt(t.height, s.gust) ** 2 * g2.nz * g2.cell * Math.max(g2.nx, g2.ny) * g2.cell; yes('a crown never takes more push than the wind that meets it (' + Math.round(t.push) + ' N of at most ' + Math.round(q) + ')', t.push > 0 && t.push < q * 1.3); }
});

block('real', () => {
  near('drag of a crown between 12 and 18 m/s grows with speed to this power (small conifers 0.9 to 1.3)', Math.log((18 ** 2 * P.fold(18)) / (12 ** 2 * P.fold(12))) / Math.log(18 / 12), 1.2, 1e-9);
  { const mol = P.SAP_BURN / P.CARBON.kgPerMol / P.YEAR_S * 1e6; yes('living wood at 20 C burns ' + mol.toFixed(1) + ' umol CO2 per m3 a second, inside what was measured (8.2 to 14.1)', mol > 8.2 && mol < 14.1); }
  { const Sp = require('./species.js'), F = require('./species-found.json'), bad = []; let n = 0; for (const d of require('./species-data.js')) { const t = Grow.growTree(Gen.parse(F[d.name].best), { years: d.years, seed: 777, cap: 1400 }); n++; const far = t.alive ? Sp.compare(Sp.measure(t), d.wants).filter(r => r.off > 0.25).map(r => r.key) : ['dead']; if (far.length > (d.name === 'Western red cedar' ? 1 : 0)) bad.push(d.name + ': ' + far.join(' ')); } yes(n + ' real species, grown from a seed never used: no measurement is more than about 25% outside its range (cedar leaf size aside)' + (bad.length ? ', but ' + bad.join('; ') : ''), !bad.length); }
  const kg = [], caps = [700, 1400, 2800]; for (const cap of caps) kg.push([2, 10, 35].map(k => { let m = 0; for (const seed of [1, 2, 3]) m += Math.log(Math.max(1, Grow.growTree(Gen.random(Random(k)), { years: 20, seed, cap }).mass())); return m / 3; }).reduce((a, b) => a + b, 0) / 3); const f = Math.exp(Math.max(...kg) - Math.min(...kg)); yes('with 4 times the pieces the wood changes by a factor of ' + f.toFixed(2) + ', not 4 (' + caps.map((c, i) => c + ': ' + Math.exp(kg[i]).toFixed(0) + ' kg').join(', ') + ')', f < 1.6);
});

block('water', () => {
  const L = 20, r = 0.1, rho = 500, t = rod(50, L, r, rho); t.measure(); t.open.fill(1); const need = new Float64Array(50); need[49] = 1e-4; for (let k = 0; k < 20; k++) t.lift(P.EARTH, need, -0.05);
  let by = -0.05 - 998 * 9.80665e-6 * L; const Q = t.flow[0]; for (let i = 0; i < 50; i++) by -= 1.5 * Q * (L / 50) / (P.sapFlow(rho) * P.widen(L - i * L / 50) * Math.PI * r * r); near('pull at the top of a trunk: weight of the water plus friction, MPa', t.psi[49], by, 1e-3);
  near('lifting water 100 m costs, with no flow, MPa', (() => { const u = rod(50, 100, 0.3, 500); u.measure(); u.open.fill(1); u.lift(P.EARTH, new Float64Array(50), 0); return -u.psi[49]; })(), 998 * 9.80665e-6 * 100, 1e-6);
  const s = new Grow.Site({ size: 16, cap: 300, seed: 2, world: { rain: 500 }, trees: Array.from({ length: 9 }, (_, i) => ({ genes: Gen.random(Random(300 + i)), seed: i, at: [2 + 5 * (i % 3), 2 + 5 * Math.floor(i / 3)] })) }), before = s.soil.reduce((a, b) => a + b, 0), cell = (16 / s.nSoil) ** 2 * P.SOIL.depth * 998; for (let y = 0; y < 15; y++) s.year();
  const w = s.water, left = (s.soil.reduce((a, b) => a + b, 0) - before) * cell; near('a stand for 15 years: rain = drunk + drained + dried + change in the soil, kg', w.used + w.drained + w.dry + left, w.rain, 1e-9); yes('and the trees did drink (' + Math.round(w.used / w.rain * 100) + '% of the rain)', w.used > 0);
});

block('books', () => {
  let worst = 0, n = 0, odd = 0, lived = 0; for (let k = 1; k <= 60; k++) { const t = Grow.growTree(Gen.random(Random(k)), { years: 14, seed: k, cap: 500 }), l = t.log, off = Math.abs(l.start + l.gain - l.burn - l.built - l.roots - l.seeds - t.pool) / (l.start + l.gain); worst = Math.max(worst, off); n++; for (let i = 0; i < t.n; i++) if (![t.x[i], t.y[i], t.z[i], t.area[i], t.leaf[i], t.open[i]].every(isFinite) || t.area[i] <= 0) odd++; if (t.alive) lived++; }
  near('carbon in = burned + built + roots + seeds + store, worst of ' + n + ' random trees', 1 + worst, 1, 1e-9); yes('no broken number in any of them (' + lived + ' lived)', !odd && lived > 3);
  const a = Grow.growTree(Gen.random(Random(20)), { years: 15, seed: 5, cap: 800 }), b = Grow.growTree(Gen.random(Random(20)), { years: 15, seed: 5, cap: 800 }); yes('the same genes and seed grow the same tree, number for number', a.n === b.n && a.z.every((v, i) => v === b.z[i]));
  { const t = a, m = t.mass(), h = Math.max(...t.z.subarray(0, t.n)), n0 = t.n, vol = () => { let v = 0; for (let i = 0; i < t.n; i++) v += t.area[i] * t.len[i]; return v; }, v = vol(); t.join(); near('joining old pieces keeps the volume of wood', vol(), v, 1e-9); }
  const S = (w) => Grow.growTree(Gen.random(Random(222)), { years: 12, seed: 1, cap: 600, still: true, world: w }); yes('more light, more carbon', S({ bright: 1 }).log.gain > S({ bright: 0.3 }).log.gain); yes('more CO2, more carbon', S({ co2: 800 }).log.gain > S({ co2: 200 }).log.gain); yes('no light, no tree', !S({ bright: 0 }).alive); yes('no rain, no tree', !S({ rain: 0 }).alive);
});

block('genes', () => {
  const g = Gen.random(Random(9)), h = Gen.random(Random(10)), add = Gen.make([[3, 0, 5, 0, 0.4, 9]]), plus = new Float64Array([...g, ...add]), o1 = new Float64Array(Gen.NA + Gen.NSIG), o2 = o1.slice(), s = Float64Array.from({ length: Gen.NS + Gen.NSIG }, (_, i) => (i * 0.37) % 1); s[0] = 1;
  Gen.express(g, s, o1); Gen.express(plus, s, o2); yes('a gene of weight 0 changes nothing', o1.every((v, i) => v === o2[i]));
  yes('both ends of the path are the two genomes', Gen.text(Gen.between(g, h, 0)) === Gen.text(g) && Gen.text(Gen.between(g, h, 1)) === Gen.text(h));
  Gen.express(Gen.between(g, h, 1e-7), s, o2); yes('and the path leaves the first one smoothly', o1.every((v, i) => Math.abs(v - o2[i]) < 1e-4)); near('a genome is at distance 0 from itself', Gen.distance(g, g), 0, 1e-12);
  { const one = Gen.make([[0, 1, 0, 2, -0.3, 20]]), q = s.slice(), o = o1.slice(); q[Gen.NS] = 0; Gen.express(one, q, o); const off = o[0]; q[Gen.NS] = 1; Gen.express(one, q, o); yes('a gated gene is silent until its signal is on', off === 0 && Math.abs(o[0] - 2) < 1e-6); }
  { const w = Gen.make([[Gen.S.s1, 0, Gen.A.s1, 1.5, 0.35, 20]]); let on = new Float64Array(Gen.NSIG).fill(0), up = on.slice(); up[0] = 0.8; for (const v of [on, up]) for (let k = 0; k < 60; k++) { const q = s.slice(); q.set(v, Gen.NS); Gen.express(w, q, o1); Gen.step(o1, v); } yes('a signal that feeds itself remembers: it stays off or stays on', on[0] < 0.01 && up[0] > 0.7); }
  { let grew = 0, shrank = 0; const r = Random(4); let x = g; for (let k = 0; k < 400; k++) { const y = Gen.mutate(x, r).genes; if (y.length > x.length) grew++; if (y.length < x.length) shrank++; x = y; } yes('mutation copies and deletes genes (' + grew + ' longer, ' + shrank + ' shorter), never past the limit', grew > 20 && shrank > 20 && Gen.count(x) <= Gen.MAX_GENES); }
  yes('text and back gives the same genome', Gen.text(Gen.parse(Gen.text(g))) === Gen.text(g));
});
console.log('\n' + (done - bad) + ' of ' + done + ' checks passed'); process.exit(bad ? 1 : 0);
