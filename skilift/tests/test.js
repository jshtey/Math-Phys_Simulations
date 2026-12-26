/* Known-answer tests.   node skilift/tests/test.js [number, or word in the title]      about 40 s for all; exits with 1 if any fails.
   Checks against solvers 1 and 76 of the Solver map use ode/ode-solver.js and mechanics/machine-solver.js, unchanged. */
const RopeLoop = require('../rope.js'), SkiLift = require('../lift.js'), ODE = require('../../ode/ode-solver.js'), { Machine } = require('../../mechanics/machine-solver.js');
const only = process.argv[2] || '', { abs, sqrt, PI, cos, sin, hypot, max, min, exp } = Math, G = 9.81; let bad = 0, n = 0, now = '';
const test = (title, f) => { if (/^\d+$/.test(only) ? !title.startsWith(only + '.') : !title.toLowerCase().includes(only.toLowerCase())) return; now = title; const t = Date.now(); console.log('\n' + title); try { f(); } catch (e) { bad++; console.log('  FAIL ' + e.stack); } console.log(`  (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
const near = (what, got, want, tol, unit = '') => { const e = abs(got - want), ok = e <= tol; n++; if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}: ${+got.toPrecision(6)} ${unit}, expected ${+want.toPrecision(6)} (off by ${+e.toPrecision(2)}, allowed ${+tol.toPrecision(2)})`); };
const yes = (what, ok) => { n++; if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const none = { string: 0, across: 0, hanger: 0, carriage: 0 }, line = (o = {}) => { const sup = []; for (let i = 0; i < 7; i++) { const x = 45 + i * 85; sup.push({ x, y: 0.3 * x + 7, tilt: Math.atan(0.3) }); } return new RopeLoop({ lo: { x: 0, y: 4 }, hi: { x: 600, y: 184 }, supports: sup, pull: 2.4e5, inside: { lo: 32, hi: 32 }, rho: 0, roll: 0, damp: none, ...o }); };

test('1. Catenary: shape, sag, length and tension of a bare rope', () => {
  for (const [X, Y, pull] of [[100, 0, 6e4], [150, 60, 4e4], [200, 40, 2e4]]) {
    const r = new RopeLoop({ lo: { x: 0, y: 0 }, hi: { x: X, y: Y }, guide: 0, pull, piece: X / 60, EA: 1e8, carriage: 300 }).settle(1e-5), s = r.shape(0), i = s.length >> 1, a = s[i], b = s[i + 1], H = b.T * (b.x - a.x) / hypot(b.x - a.x, b.y - a.y), c = RopeLoop.catenary(H, 4.9 * G, X, Y);
    let e = 0, sag = 0; for (const p of s) { e = max(e, abs(p.y - c.y(p.x))); sag = max(sag, p.x / X * Y - c.y(p.x)); }
    console.log(`  span ${X} m, rise ${Y} m, H = ${(H / 1000).toFixed(1)} kN, sag ${sag.toFixed(2)} m`);
    near('largest height error along the span', e, 0, 0.003 * sag, 'm'); near('tension in the top piece', s[s.length - 1].T, c.tension((X + s[s.length - 2].x) / 2), 4.9 * G * r.h / 2, 'N');
    let L = 0; for (let k = 1; k < s.length; k++) L += hypot(s[k].x - s[k - 1].x, s[k].y - s[k - 1].y); near('length', L, c.length, 2e-4 * c.length, 'm'); }
});
test('2. Tension rises by weight per meter times height, over towers without drag', () => {
  const r = line().settle(1e-5); near('top minus bottom, strand 0', r.str[0].Tb - r.str[0].Ta, 4.9 * G * 180, 0.01 * 4.9 * G * 180, 'N');
});
test('3. A chair makes a kink: T sin a + T sin b = its weight, and its sag is M g L / 4 T', () => {
  const M = 500, X = 100, r = new RopeLoop({ lo: { x: 0, y: 0 }, hi: { x: X, y: 0 }, guide: 0, pull: 2e5, piece: 2.5, mass: 1, EA: 5e8, spacing: 50, inside: { lo: 25, hi: 25 }, hang: 3, start: () => ({ m: M, CdA: 0 }) }).settle(1e-5), s = r.shape(0), i = s.findIndex((p, k) => k > 3 && k < s.length - 4 && p.load), p = s[i], a = s[i - 1], b = s[i + 1];
  const up = p.T * (a.y - p.y) / hypot(a.x - p.x, a.y - p.y) + b.T * (b.y - p.y) / hypot(b.x - p.x, b.y - p.y); near('upward pull of the two sides', up, (M + r.m) * G, 2, 'N');
  const x = p.x, H = p.T; let y = -M * G * x * (X - x) / (H * X) - G * x * (X - x) / (2 * H); for (const q of s) if (q.load && q !== p) y -= M * G * min(x, q.x) * (X - max(x, q.x)) / (H * X); near('sag under it', p.y, y, 0.004 * abs(y), 'm');
});
test('4. Stretch: extension = T L / EA', () => {
  const r = new RopeLoop({ lo: { x: 0, y: 0 }, hi: { x: 100, y: 0 }, guide: 0, pull: 1e5, mass: 0.05, EA: 1e8, piece: 5, carriage: 1000, idler: 1, damp: none }).settle(1e-5), c = r.c; r.pull = 1.2e5; r.settle(1e-5);
  near('the carriage moves by', r.c - c, 100 / 1.0005 - 100 / 1.0006, 1e-5, 'm'); const s = r.shape(0), a = s[5], b = s[6]; near('strain of one piece', hypot(b.x - a.x, b.y - a.y) / r.h - 1, b.T / 1e8, 1e-8);
});
test('5. Slip limit: T1 / T2 = exp(mu * wrap)', () => {
  for (const mu of [0.05, 0.07, 0.12]) { const r = line({ mu, start: () => null, wheel: 5000, damp: {} }).settle(); r.reset(); let F = r.F, top = 0, slid = 0; r.motor = F; r.brake = 0;     // pull harder and harder with the rope held at the low wheel
    r.idler = 1e9; for (let i = 0; i < 20 / r.dt && !slid; i++) { F += 6000 * r.dt; r.motor = F; r.step(); if (r.slipping && r.slip > 0.01) slid = 1; else top = r.grip().ratio; } near(`mu ${mu}: ratio when it lets go`, top, exp(mu * PI), 0.02 * (exp(mu * PI) - 1)); }
  const l = new SkiLift({ mu: 0.25 }); l.launch(); l.advance(3); yes('mu 0.25, full line: holds', !l.rope.slipping); l.set('mu', 0.03); l.advance(3); let m = 0; const r = l.rope; for (let i = 0; i < 2000; i++) { const T2 = r.str[1].Tb - r.mass * r.u.hi ** 2; r.step(); m += (r.F / T2 + 1) / 2000; } const g = l.readout().grip; yes(`mu 0.03: slides (wheel ${l.rope.w.toFixed(1)} m/s, rope ${l.rope.u.hi.toFixed(1)} m/s)`, g.slipping && g.slip > 0.3); near('pull of the sliding wheel, as a ratio', m, exp(0.03 * PI), 0.0005);
});
test('6. A chair\'s swing period: 2 pi sqrt(L / g), and the wide-swing correction', () => {
  for (const [amp, side] of [[0.05, 0], [0.05, 1], [1.0, 0]]) { const r = new RopeLoop({ lo: { x: 0, y: 0 }, hi: { x: 40, y: 0 }, guide: 0, pull: 4e5, piece: 4, spacing: 24, hang: 3, rho: 0, damp: none, start: () => ({ m: 0.05, CdA: 0 }) }).settle(); r.locked = true; r.fixed = true;
    const id = [...r.M].findIndex((m, i) => m && r.on[i] === 1); r[side ? 'rz' : 'rx'][id] += 3 * sin(amp); r.ry[id] = r.y[id] - 3 * cos(amp); const at = () => side ? r.rz[id] - r.z[id] : r.rx[id] - r.x[id]; let t0 = 0, t1 = 0, k = 0, old = at(); while (k < 9) { r.step(); const x = at(); if (old < 0 && x >= 0) { const t = r.t - r.dt * x / (x - old); if (!k) t0 = t; t1 = t; k++; } old = x; }
    let a = 1, b = cos(amp / 2); for (let i = 0; i < 6; i++) [a, b] = [(a + b) / 2, sqrt(a * b)]; near(`${side ? 'sideways' : 'along the line'}, ${amp} rad`, (t1 - t0) / 8, 2 * PI * sqrt(3 / G) / a, 0.002, 's'); }
});
test('7. A chair on a stopping lift, against the general equation solver (1)', () => {
  const r = new RopeLoop({ lo: { x: 0, y: 0 }, hi: { x: 400, y: 0 }, guide: 0, pull: 2e6, mass: 4.9, EA: 1e9, spacing: 200, hang: 3, rho: 0, roll: 0, damp: none, mu: 5, g: G, start: () => ({ m: 0.05, CdA: 0 }) }).settle(); r.launch(5);
  const id = [...r.M].findIndex((m, i) => m && r.on[i] === 1 && r.x[i] < 300), px = [], X = []; r.wheel = 1e9; const N = Math.round(6 / r.dt);
  for (let i = 0; i < N; i++) { const t = i * r.dt, v = t < 4 ? 5 - 1.25 * t : 0; r.w = v; r.step(); X.push(r.x[id]); px.push(Math.atan2(r.rx[id] - r.x[id], r.y[id] - r.ry[id])); }
  const acc = t => { const i = max(20, min(N - 21, Math.round(t / r.dt) - 1)); return (X[i + 20] - 2 * X[i] + X[i - 20]) / (400 * r.dt * r.dt); };                                        // what the grip really did
  const s = ODE.integrate({ n: 2, f: (t, Y, D) => { D[0] = Y[1]; D[1] = -(G * sin(Y[0]) + acc(t) * cos(Y[0])) / 3; } }, 0, [0, 0], 5.8, { rtol: 1e-7 }); let e = 0, big = 0; for (let t = 0.2; t < 5.8; t += 0.1) { const a = ODE.sample(s, t)[0], b = px[Math.round(t / r.dt) - 1]; big = max(big, abs(a)); e = max(e, abs(a - b)); }
  near(`largest difference in angle (swing up to ${(big * 57.3).toFixed(1)} degrees)`, e, 0, 0.03 * big, 'rad');
});
test('8. Against the machine solver (76): the same small rope, let go from rest', () => {
  const r = new RopeLoop({ lo: { x: 0, y: 0 }, hi: { x: 30, y: 6 }, guide: 0, pull: 6000, mass: 4, EA: 4e4, piece: 4, rho: 0, damp: none, dt0: 2e-4 }); r.locked = true; r.fixed = true; r.idler = 1e12; const s = r.str[0], ids = []; for (let i = s.i; ; i++) { ids.push(r.id(i)); if (i === s.j) break; }
  const P = [[0, 0], ...ids.map(i => [r.x[i], r.y[i]]), [30, 6]], L0 = P.slice(1).map((_, k) => k === 0 ? s.i * r.h - (r.q.lo + r.inside.lo - r.S) : k === ids.length ? r.q.hi - s.j * r.h : r.h);
  const m = new Machine({ g: G, nodes: P.map(([x, y], k) => k && k <= ids.length ? { x, y, m: r.m } : { x, y, fixed: 1 }), parts: L0.map((l, k) => ({ t: 'spring', a: k, b: k + 1, k: 4e4 / l, L0: l })) }); let e = 0, move = 0;
  for (let k = 0; k < 20; k++) { r.run(0.1); m.advance(0.1); ids.forEach((id, i) => { e = max(e, hypot(r.x[id] - m.y[2 * i + 2], r.y[id] - m.y[2 * i + 3])); move = max(move, hypot(r.x[id] - P[i + 1][0], r.y[id] - P[i + 1][1])); }); }
  near(`largest distance between the two in 2 s (points move up to ${move.toFixed(2)} m)`, e, 0, 0.02 * move, 'm');
});
test('9. Energy adds up with friction off, chairs coming and going', () => {
  const r = line({ start: (i, k) => ({ m: k ? 220 : 528, CdA: 0 }) }).settle(); r.onJoin = (i, k, at) => ({ m: at === 'lo' ? 528 : 220, CdA: 0 }); r.launch(5); let W = r.F, worst = 0; const w0 = r.w;
  for (let i = 0; i < 40 / r.dt; i++) { r.motor = W + 4e4 * (5 - r.w); r.step(); if (i % 2000 === 0) worst = max(worst, abs(r.energy().error)); } const e = r.energy(); console.log(`  motor work ${(e.work / 1e6).toFixed(2)} MJ, moving energy ${(e.K / 1e6).toFixed(2)} MJ, heat ${e.heat.toFixed(0)} J`); near('worst mismatch in 40 s', worst, 0, 0.002 * e.work, 'J');
  near('kept the books: rope turned', r.p.hi, r.turned, 0.5, 'm');
});
test('10. Energy adds up with every friction on', () => {
  const l = new SkiLift({ wind: 12 }).launch(); let q = 0; const J = l.rope.onJoin; l.advance(3); l.rope.reset(); l.advance(15); l.estop(); l.advance(10); const e = l.rope.energy(); console.log(`  heat ${(e.heat / 1e6).toFixed(2)} MJ: ` + Object.entries(l.rope.heat).map(([k, v]) => k + ' ' + (v / 1e3).toFixed(1) + ' kJ').join(', ')); near('mismatch', e.error, 0, 0.01 * max(e.work, e.heat), 'J');
});
test('11. Motor power = weight lifted each second, friction off', () => {
  const l = new SkiLift({ roll: 0, air: 0 }), r = l.rope; Object.assign(r.damp, none); l.launch(); l.advance(10); const c0 = l.count.up, W0 = r.work.motor, L0 = r.work.loads, E0 = r.energy(), t0 = l.t; let n0 = 0, ride = 0; const T = 60; for (let i = 0; i < T * 30; i++) { l.advance(1 / 30); ride += l.readout().lift / (T * 30); }
  const P = (r.work.motor - W0) / T, rise = l.plan.hi.y - l.plan.lo.y, v = r.p.hi / l.t, want = 4 * 77.1 / r.spacing * G * rise * 5; near('mean motor power', P / 1000, ride / 1000, 0.04 * want / 1000, 'kW'); near('riders per meter x g x rise x speed', ride / 1000, want / 1000, 0.05 * want / 1000, 'kW');
});
test('12. Rollback: starts as net pull / moving mass', () => {
  const l = new SkiLift({ roll: 0, air: 0 }), r = l.rope; Object.assign(r.damp, none); const F = r.F, M = l.mass; l.release(); l.advance(4); const a = -r.w / 4; near('acceleration over 4 s', a, F / M, 0.05 * F / M, 'm/s2'); const k = new SkiLift({ latch: true }); k.release(); k.advance(4); near('with the latch', k.rope.w, 0, 1e-6, 'm/s');
});
test('13. Emergency stop: slows at the set rate, holds, and swings the chairs', () => {
  const l = new SkiLift().launch(); l.advance(4); l.estop(); let t = 0, sw = 0; while (l.rope.w > 0.1 && t < 10) { l.advance(1 / 60); t += 1 / 60; for (const c of l.chairs()) sw = max(sw, abs(c.along)); } near('time to stop', t, 5 / 1.25, 0.5, 's'); console.log('  largest swing ' + (sw * 57.3).toFixed(0) + ' degrees'); l.advance(5); near('then it stands', l.rope.w, 0, 1e-6, 'm/s');
});
test('14. Side wind: a chair hangs at atan(drag / weight)', () => {
  const l = new SkiLift({ wind: 15, gust: 0 }); l.rope.damp.hanger = 1.5; l.advance(25); const c = l.chairs().filter(c => !c.station && c.dir === 0), a = c.reduce((s, q) => s + abs(q.side), 0) / c.length, o = l.loadOf(c[0].c); near('mean angle', a, Math.atan(0.55 * o.CdA * 225 / (o.m * G)), 0.006, 'rad');
});
test('15. Uplift: too much pull on a line with a dip lifts the rope off a tower', () => {
  const g = SkiLift.slope('dip', 800, 0.25), o = { ground: g, wheels: 'support', fill: 1 }, off = l => l.warnings().some(w => w.key === 'off'); const a = new SkiLift({ ...o, weight: 14000 }); a.advance(2); const b = new SkiLift({ ...o, weight: 14000 }); b.set('weight', 34000); b.advance(5); const c = new SkiLift({ ground: g }); c.advance(2);
  const Ta = a.readout().towers.map(t => t.down), Tb = b.readout().towers.map(t => t.down); console.log('  down-line loads, kN: ' + Ta.map(v => (v / 1e3).toFixed(0)).join(' ') + '  then ' + Tb.map(v => (v / 1e3).toFixed(0)).join(' ')); yes('34 t: a tower has let go and says so', off(b)); yes('towers chosen for the dip hold', !off(c));
});
test('16. Chairs: none lost or doubled, forward and back', () => {
  const l = new SkiLift().launch(), all = () => l.chairs().map(c => c.c.id).sort((a, b) => a - b).join(), a = all(); let jump = 0, old = new Map(l.chairs().map(c => [c.c.id, c])); const watch = s => { for (let i = 0; i < s * 60; i++) { l.advance(1 / 60); for (const c of l.chairs()) { const o = old.get(c.c.id); jump = max(jump, hypot(c.x - o.x, c.z - o.z)); old.set(c.c.id, c); } } };
  watch(30); yes('same chairs after 30 s', all() === a); l.release(); l.o.roll = 0; l.live(); watch(25); yes(`same after rolling back (${l.rope.w.toFixed(1)} m/s)`, all() === a && l.rope.w < -1); near('largest step of a chair in 1/60 s', jump, 0, 0.35, 'm');
});
test('17. Runs on any ground', () => {
  for (const [name, o] of Object.entries({ rolling: { ground: SkiLift.slope('rolling', 800, 0.3) }, dip: { ground: SkiLift.slope('dip', 1000, 0.3), x1: 1000, towers: 12 }, steeper: { ground: SkiLift.slope('steeper', 1200, 0.45), x1: 1200, towers: 14, weight: 30000, power: 8e5 }, 'gentle, six seats': { ground: SkiLift.slope('even', 400, 0.1), x1: 400, towers: 4, seats: 6, spacing: 40 }, 'two seats, close': { seats: 2, spacing: 14, speed: 2.5 }, 'made of bumps': { ground: x => 0.25 * x + 4 * sin(x / 31) + 2 * sin(x / 13) } })) { const l = new SkiLift(o).launch(); let top = 0; for (let i = 0; i < 300; i++) { l.advance(1 / 30); top = max(top, l.rope.most); } yes(`${name}: ${l.rope.w.toFixed(2)} m/s, tension to ${(top / 1e3).toFixed(0)} kN, towers ${l.plan.towers.map(t => t.h.toFixed(0) + (t.side === 1 ? '' : t.side ? 'h' : 'c')).join(' ')}`, !l.rope.broken && abs(l.rope.w - l.o.speed) < 0.1 && top < 3.5e5); }
});
test('18. Finer pieces give the same answer', () => {
  const f = piece => { const r = line({ piece, start: (i, k) => ({ m: k ? 220 : 528, CdA: 0 }) }).settle(); return [r.str[0].Tb, r.load[0][4]]; }, a = f(5), b = f(2.5); near('tension at the top', a[0], b[0], 0.005 * b[0], 'N'); near('load on a tower', a[1], b[1], 0.03 * b[1], 'N');
});
console.log(`\n${n - bad} of ${n} checks passed`); process.exit(bad ? 1 : 0);
