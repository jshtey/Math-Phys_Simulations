// Known-answer tests of the drone engine. node drone/tests/test.js, or with a word to run only the tests that have it in their title.
const D = require('../drone-engine.js'), Air = require('../lib/rocket-physics.js'), Round = require('./round-earth.js'), fs = require('fs'), path = require('path');
const { sqrt, abs, hypot, PI, exp, tanh, max, min, sin, cos } = Math, R = D.RACER, g = 9.80665, mg = R.mass * g, word = (process.argv[2] || '').toLowerCase();
let good = 0, bad = 0; const test = (name, f) => { if (!name.toLowerCase().includes(word)) return; console.log('\n' + name); try { f(); } catch (e) { bad++; console.log('  FAILED ' + e.stack); } };
const show = x => typeof x === 'number' ? +x.toPrecision(7) : x;
const near = (what, got, want, part, extra = '') => { const off = want ? abs(got - want) / abs(want) : abs(got), ok = off <= part; ok ? good++ : bad++; console.log(`  ${ok ? 'ok    ' : 'FAILED'} ${what}: ${show(got)}, expected ${show(want)} (${want ? 'off by ' + (off * 100).toPrecision(2) + '%, limit ' + +(part * 100).toPrecision(3) + '%' : 'limit ' + part})${extra}`); };
const yes = (what, ok, extra = '') => { ok ? good++ : bad++; console.log(`  ${ok ? 'ok    ' : 'FAILED'} ${what}${extra && ': ' + extra}`); };
const open = { gravity: g, air: 1.225 }, len = a => hypot(...a);
const real = (o = {}) => { const d = new D(Object.assign({ world: open, at: [0, 1000, 0] }, o)); d.setMode('real'); return d; };
const run = (d, secs, f, fps = 60) => { for (let i = 0; i < Math.round(secs * fps); i++) { if (f) f(i / fps); d.step(1 / fps); } return d; };
const only = o => Object.assign({ drag: [0, 0, 0], lift: 0 }, o), alone = v => [v, v, v, v];

test('1. Hover: thrust equals weight', () => {
  const d = run(real(), 5), r = d.readout(); near('thrust in N', r.thrust, mg, 1e-6); near('rotor speed in rad/s, from weight = 4 ct n^2', d.spin[0], sqrt(mg / 4 / R.ct), 1e-6); near('drift in m after 5 s', len(d.where.sub([0, 1000, 0])), 0, 1e-6);
  const thin = run(real({ world: { gravity: g, air: .6125 } }), 5); near('in half the air the rotors turn sqrt(2) times as fast', thin.spin[0] / d.spin[0], sqrt(2), 1e-6);
});
test('2. Spin: torque over inertia', () => {
  const kick = f => { const d = real(); const n0 = d.spin[0]; d.raw = d.rotors.map((r, i) => n0 * f(r)); d.y.set(d.raw, 13); d.step(.001); return [d, n0]; };
  let [d, n] = kick(([, z]) => z < 0 ? 1.02 : .98); near('nose up, rad/s^2', d.y[10] / .001, 4 * R.ct * n * n * .04 * R.arm * cos(R.angle) / R.inertia[0], 5e-3, '  front rotors 2% faster, back ones 2% slower');
  [d, n] = kick(([, , w]) => 1 + .02 * w); near('heading, rad/s^2', d.y[11] / .001, 4 * R.cq * n * n * .04 / R.inertia[1], 5e-3);
});
test('3. Top speed against drag', () => {
  const T = 4 * R.maxThrust, plain = real({ drone: only() }), v = sqrt(2 * sqrt(T * T - mg * mg) / (1.225 * R.cd * R.area)); near('body drag only, formula', plain.topSpeed(), v, 1e-9);
  const fly = d => { d.pilot.headroom = 1; d.realTop = 300; d.dial = 1; run(d, 12, () => { d.input.forward = 1; }); return hypot(d.velocity[0], d.velocity[2]); };
  near('body drag only, flown for 12 s', fly(plain), v, .01); const d = real(); near('all the drag, flown against the balance of forces', fly(d), d.topSpeed(), .01);
  console.log(`         ${(d.topSpeed() * 3.6).toFixed(0)} km/h. Its builders report 131 km/h, reached while still speeding up (arXiv:2307.06100, figure 2).`);
});
test('4. Falling with the motors off', () => {
  const vt = sqrt(2 * mg / (1.225 * R.cd * R.area)), d = real({ at: [0, 5000, 0] }); d.motors = false; d.y.fill(0, 13, 17); let worst = 0; run(d, 2); worst = abs(d.velocity[1] + vt * tanh(g * 2 / vt)); near('speed after 2 s against vt tanh(g t / vt), m/s off', worst, 0, 1e-9);
  run(d, 28); near('steady falling speed, m/s', -d.velocity[1], vt, 1e-6);
  const e = real({ world: { gravity: 1.62 }, at: [0, 5000, 0] }); run(e, 10); near('no air, the Moon\'s gravity: distance g t^2 / 2 in m', 5000 - e.where.xyz[1], .5 * 1.62 * 100, 1e-9);
});
test('5. Drift in steady wind', () => {
  const wind = [8, 0, 0], d = real({ world: { ...open, wind: () => wind }, drone: { lift: 0 } }); d.raw = [...d.spin]; const a = R.drag[0], b = .5 * 1.225 * R.cd * R.area, u = t => { const k = exp(-a * t / R.mass); return a * 8 * k / (a + b * 8 * (1 - k)); };
  run(d, 3); near('speed after 3 s against the exact solution', d.velocity[0], 8 - u(3), 1e-9); run(d, 57); near('in the end it moves with the wind', d.velocity[0], 8, 1e-6);
  const e = real({ world: { ...open, wind: () => wind } }); e.assist = 'drift'; run(e, 60); near('with the autopilot only holding it level', e.velocity[0], 8, 2e-3);
  const h = real({ world: { ...open, wind: () => wind } }); run(h, 40); const tilt = h.readout().tilt; near('holding its place instead: drift speed in m/s', len(h.velocity), 0, 1e-4);
  const A = h.airForce(h.y, 1.225, wind); near('and its lean balances the wind: total force in N', len([A.force[0], A.force[1] - mg, A.force[2]]), 0, 1e-3, `  leaning ${(tilt * 180 / PI).toFixed(1)} degrees`);
});
const energy = d => { const y = d.y, J = R.inertia; return .5 * R.mass * (y[3] ** 2 + y[4] ** 2 + y[5] ** 2) + .5 * (J[0] * y[10] ** 2 + J[1] * y[11] ** 2 + J[2] * y[12] ** 2) + mg * d.where.sub([0, 1000, 0])[1]; };
const wild = d => { const n = d.hoverSpin; d.raw = d.rotors.map(([x, z, w]) => n * (1.25 + .004 * Math.sign(x) - .006 * Math.sign(z) + .02 * w)); return d; };
test('6. Energy', () => {
  const d = wild(real({ world: { ...open, wind: [6, 0, -3] } })), E0 = energy(d); run(d, 6); const W = d.y[22]; near('tumbling flight in wind: energy gained against work done by the air, J', energy(d) - E0, W, 1e-6);
  const v = real({ world: { gravity: g } }); v.y.set([4, 9, -2], 3); v.y.set([5, .3, -4], 10); const e0 = energy(v), L = () => D.toWorld(v.q, [0, 1, 2].map(i => R.inertia[i] * v.y[10 + i])), l0 = L(); run(v, 10); near('no air: energy after 10 s of tumbling', energy(v), e0, 1e-8); const l1 = L(); near('no air: spin (angular momentum) that went missing, part of it', len(l1.map((x, i) => x - l0[i])) / len(l0), 0, 1e-7);
});
test('7. Smaller time steps give the same path', () => {
  const end = h => { const d = wild(real({ maxStep: h })); d.step; for (let i = 0; i < 40; i++) d.step(.05); return d; }, best = end(.05 / 512), e = [.05 / 4, .05 / 8, .05 / 16].map(h => len(end(h).where.sub(best.where)));
  yes('halving the step cuts the error about 16 times (fourth order)', e[0] / e[1] > 11 && e[1] / e[2] > 11, e.map(x => x.toExponential(1) + ' m').join(', '));
  const trip = (h, fps) => { const d = real({ maxStep: h }); d.dial = .4; run(d, 12, t => { d.input.forward = t < 4.999 ? 1 : 0; d.input.side = t > 1.999 && t < 3.999 ? .5 : 0; d.input.climb = t > 5.999 && t < 6.999 ? 1 : 0; }, fps); return d; };
  const a = trip(.002, 50), b = trip(.00025, 50); near('autopilot flight, 2 ms against 0.25 ms, m apart after 12 s', a.where.distance(b.where), 0, 2e-3); near('30 against 120 pictures a second, m apart', trip(.002, 30).where.distance(trip(.002, 120).where), 0, .02);
});
test('8. Power and battery against measurements (arXiv:2109.04741)', () => {
  const d = real(); near('hover, W; the paper says 130', d.power(), 130, .08);
  for (const [v, W] of [[4, 141], [6, 175], [8, 251], [10, 378]]) { // figure 5: level circles of radius 5 m, read off the plot by eye
    const s = R, a = v * v / 5; let tilt = Math.atan(a / g), n = d.hoverSpin; for (let k = 0; k < 200; k++) { const q = [cos(tilt / 2), 0, 0, sin(tilt / 2)], y = d.y.slice(); y.set([0, 0, -v], 3); y.set(q, 6); y.fill(n, 13, 17); const F = d.airForce(y, 1.225, [0, 0, 0]).force, up = D.toWorld(q, [0, 1, 0]), Fz = F[1], Fx = -F[0]; n *= sqrt(max(.1, 1 + (hypot(mg, s.mass * a) - hypot(Fz, Fx)) / hypot(mg, s.mass * a) * .5)); tilt += (Math.atan2(s.mass * a, mg) - Math.atan2(Fx, Fz)) * .5; }
    const y = d.y.slice(); y.fill(n, 13, 17); near(`circling at ${v} m/s, W`, d.power(y), W, .15); }
  const drain = W => { const P = W / 7.2, c = R.cell, dt = .05; let E = 0, U = 0, t = 0; for (;;) { E += P * dt / 1000; U += dt * (c.k * P - U) / c.tau; t += dt; const o = c.a[0] + E * (c.a[1] + E * (c.a[2] + E * c.a[3])) - U, r = max(c.b[0] + c.b[1] * P + c.b[2] * 1.8, c.rMin); if (.5 * (o + sqrt(max(0, o * o - 4 * r * P))) < R.empty) return W * t / 3600; } };
  for (const W of [100, 200, 400]) { const P = W / 7.2, k = .9876 - .002 * P - 5.2484e-5 * P * P + 1.223e-7 * P ** 3; near(`charge used at ${W} W, Wh, against the paper's own summary formula`, drain(W), k * 26.64, .05); }
  const h = real(); let t = 0; while (h.motors && t < 1500) { run(h, 1, null, 50); t++; } near('minutes of hover until empty; the paper says 11', t / 60, 11, .15);
});
test('9. Places stay exact at any size', () => {
  const p = new D.Place(10 * D.LY, -3 * D.LY, D.LY), q = p.clone().add([.001, 0, 0]); near('a 1 mm move seen 10 light-years out, m', q.sub(p)[0], .001, 1e-12); yes('a plain number loses the same move', 10 * D.LY + .001 === 10 * D.LY, 'its steps there are 16 m');
  const r = new D.Place(1, 2, 3); for (let i = 0; i < 1000; i++) r.add([.017 * D.LY, .003, -D.AU]); for (let i = 0; i < 1000; i++) r.add([-.017 * D.LY, -.003, D.AU]); near('17 light-years out and back in 2,000 moves, m from the start', len(r.sub([1, 2, 3])), 0, 1e-9);
  const d = new D({ at: [10 * D.LY, 0, 0] }), cube = Object.assign(new D.Place(10 * D.LY, 0, 0).add([0, 0, -5])), seen = []; d.stops = [[0, 0], [1, .6]]; d.dial = 1; d.speed = .6; for (let i = 0; i < 120; i++) { d.step(1 / 60); seen.push(cube.sub(d.where)[2]); } let jolt = 0; for (let i = 2; i < 120; i++) jolt = max(jolt, abs(seen[i] - 2 * seen[i - 1] + seen[i - 2])); near('walking past a cube there: biggest jolt in m between pictures', jolt, 0, 1e-12);
});
test('10. Trips across every size', () => {
  for (const m of [10, 1e6, D.AU, 10 * D.LY]) { const goal = new D.Place(m * .6, 0, -m * .8), d = new D({ size: 1.7 }); d.flyTo(goal, { stand: 5 }); let back = false, last = Infinity; while (d.trip) { d.step(1 / 60); const r = goal.distance(d.where); if (r > last * (1 + 1e-12)) back = true; last = r; } near(D.lengthText(m) + ': stops 5 m short, m', goal.distance(d.where), 5, 1e-9, back ? '  WENT BACK' : ''); yes('  looking at it', D.toBody([1, 0, 0, 0], d.view().fwd).reduce((s, x, i) => s + x * goal.sub(d.where)[i], 0) > 4.999); }
});
test('11. Easy mode flies like the two drones there are now', () => {
  const d = new D({ world: { ground: () => 0 }, at: [0, 500, 0] }), STOPS = [[0, 0], [.08, 2], [.3, 30], [.52, 657.59 / 3.6], [.68, 340.3], [1, 5000]]; const old = t => { for (let i = 1; i < 6; i++) { const [a, x] = STOPS[i - 1], [b, y] = STOPS[i]; if (t <= b) { const k = (t - a) / (b - a); return i === 1 ? y * k : x * (y / x) ** k; } } }; // speedOf from Mountain Simulator V2
  near('dial at 0.2, m/s', D.speedOf(.2, d.stops), old(.2), 1e-12); d.dial = .4; let v = 0, z = 0, yaw = 0, x = 0; run(d, 2, t => { d.input.turn = t < 1 ? .5 : 0; const w = old(.4), dt = 1 / 60; yaw += (t < 1 ? .5 : 0) * 1.25 * dt; v += (w - v) * (1 - exp(-dt * 3.2)); x += sin(yaw) * v * dt; z -= cos(yaw) * v * dt; }); near('path after 2 s with a turn, m apart', len(d.where.sub([x, 500, z])), 0, .02);
});
test('12. Nothing is flown through', () => {
  const hill = (x, z) => 300 * exp(-((z + 2000) ** 2) / 2e4), d = new D({ world: { ground: hill }, at: [0, 10, 0], size: 1.7 }); d.dial = 1; let low = Infinity; run(d, 1.5, null); low = d.height(); yes('5 km/s into a hill: still above the ground', low >= .84, low.toFixed(2) + ' m');
  const box = p => { const q = [abs(p[0]) - 5, abs(p[1] - 10) - 5, abs(p[2] + 30) - .1]; return len(q.map(x => max(x, 0))) + min(0, max(...q)); }, e = new D({ world: { solid: box }, at: [0, 10, 0], size: .4 }); e.dial = .52; run(e, 2); near('at record speed into a 20 cm wall: stops this far in front, m', e.where.xyz[2] + 29.9, .2, .05);
  const r = real({ world: { ...open, ground: () => 0, solid: box }, at: [0, 10, 0] }); r.dial = .3; run(r, 6, () => { r.input.forward = 1; }); yes('real mode: hits the wall and says how fast', r.hit && r.hit.speed > 3 && r.where.xyz[2] > -29.9, r.hit && r.hit.speed.toFixed(1) + ' m/s'); run(r, 5, () => { r.input.forward = 0; r.input.climb = 0; }); yes('then lies on the ground, still', r.landed && len(r.velocity) < .05); run(r, 3, () => { r.input.climb = 1; }); yes('and takes off again', r.where.xyz[1] > 5 && !r.hit);
});
test('13. Round Earth, with solver 63', () => {
  const E = Round.toMap([0, 6371000, 0]) && 6371000, w = { up: p => p, height: p => len(p) - E, gravity: 9.8, air: 1.225 }, d = new D({ world: w, at: [0, E + 2000, 0], size: 1.7 }); d.stops = [[0, 0], [1, 2e5]]; d.dial = 1; d.speed = 2e5; d.F = [1, 0, 0]; run(d, 20); const m = Round.toMap(d.where.xyz); near('4,000 km east in 20 s: map distance, km', m.x / 1000, 4000, 2e-3); yes('level flight follows the curve', abs(m.alt - 2000) < 3e5 && abs(D.toBody([1, 0, 0, 0], d.view().fwd).reduce((s, x, i) => s + x * d.up()[i], 0)) < .01, `height ${(m.alt / 1000).toFixed(0)} km; each picture is a straight 3 km step`);
  const p = Round.toXYZ(3e6, 2e6, 500), r = new D({ world: w, at: p }); r.setMode('real'); run(r, 20); near('real hover a third of the way round: drift in m', len(r.where.sub(p)), 0, 1e-3);
});
test('14. Thin air, with solver 80', () => {
  const world = { gravity: p => Air.gravityAt(p[1]), air: p => Air.air(p[1]) }, lift = h => { const d = new D({ world, at: [0, h, 0] }); return d.topSpeed() > 0; }; let lo = 0, hi = 5e4; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; lift(m) ? lo = m : hi = m; } near('highest hover: air density there, kg/m^3, against weight / full thrust', Air.air(lo).rho, 1.225 * R.mass * Air.gravityAt(lo) / (4 * R.maxThrust), 1e-6, `  at ${(lo / 1000).toFixed(1)} km`);
  const d = new D({ world, at: [0, 4e4, 0] }); d.setMode('real'); yes('at 40 km it says so', /too thin/.test(d.reality().text), d.reality().text); run(d, 5); yes('and falls', d.velocity[1] < -40);
});
test('15. It says when the speed is not possible', () => {
  const d = new D({ world: open, at: [0, 100, 0] }), s = new D(); for (const [x, v, level] of [[d, 10, 0], [d, 60, 1], [d, 250, 2], [d, 3e5, 2], [s, 5, 2], [s, 3e8, 2], [s, 1e16, 2]]) { const r = x.reality(v); yes(`${D.speedText(v)}${x === s ? ' in empty space' : ' near the ground'}`, r.level === level && !!r.text === level > 0, r.text || 'possible'); }
  const r = real({ world: {} }); run(r, 1); yes('real mode in empty space', /No air/.test(r.reality().text), r.reality().text);
});
test('16. Units', () => {
  for (const [got, want] of [[D.lengthText(.41), '41 cm'], [D.lengthText(1.7), '1.7 m'], [D.lengthText(384400e3), '384,000 km'], [D.lengthText(D.AU), '1 AU'], [D.lengthText(3e10), '0.201 AU'], [D.lengthText(D.LY), '1 light-year'], [D.lengthText(D.PC), '3.26 light-years'], [D.speedText(D.C), '1 × light speed'], [D.speedText(10), '36 km/h'], [D.timeText(D.LY / D.C), '1 year'], [D.timeText(D.LY / D.SPEEDS.probe), '1,560 years'], [D.timeText(60 * 90), '90 minutes']]) yes(want, got === want, got);
});
test('17. Anything left out is absent, and a saved flight goes on the same', () => {
  const d = new D(); d.setMode('real'); d.y.set([1, 2, 3], 3); run(d, 10); near('no plug-ins at all: straight on at the same speed, m', len(d.where.sub([10, 20, 30])), 0, 1e-9);
  const a = real({ world: { ...open, wind: [3, 0, 0] } }); a.dial = .3; a.input.forward = 1; run(a, 3); const s = JSON.parse(JSON.stringify(a.save())), b = real({ world: { ...open, wind: [3, 0, 0] } }); b.load(s); b.input.forward = 1; run(a, 3); run(b, 3); near('saved, loaded and flown on: m apart', a.where.distance(b.where), 0, 1e-9);
});
test('18. The examples in README.md run', () => {
  const text = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8'), blocks = [...text.matchAll(/```js run\n([\s\S]*?)```/g)]; yes('there are examples', blocks.length > 1, String(blocks.length)); blocks.forEach((b, i) => { new Function('require', 'check', b[1])(() => D, (ok, what) => yes('example ' + (i + 1) + ', ' + what, ok)); });
});
test('19. Stop, whatever it was doing', () => {
  const still = (d, s = 3) => { const p = d.where.clone(); run(d, s); return d.where.distance(p); };
  const e = new D({ world: open, at: [0, 500, 0] }); e.dial = .6; e.input.climb = e.input.turn = 1; run(e, 2); const yaw = e.yaw; yes('easy mode at speed: stopped', e.stop() === 'stopped' && e.dial === 0); near('moves in 3 s, with climb and turn still held, m', still(e), 0, 1e-12); near('and turns', e.yaw - yaw, 0, 1e-12); e.input.climb = 0; run(e, .1); e.input.climb = 1; yes('let go and pressed again, it climbs', still(e, 1) > .9);
  const s = new D(); s.flyTo([0, 0, -D.LY], { stand: 0 }); run(s, 4); s.stop(); near('halfway through a trip of a light-year: moves, m', still(s), 0, 1e-12);
  for (const [name, set] of [['flat out, stick still forward', d => { d.input.forward = 1; run(d, 10); }], ['climbing and turning', d => { d.input.climb = d.input.turn = 1; run(d, 3); }], ['drifting in wind', d => { d.assist = 'drift'; d.input.side = 1; run(d, 6); }], ['falling with the motors off', d => { d.motors = false; run(d, 3); }], ['with rotor speeds set by hand', d => { d.raw = [900, 900, 900, 900]; run(d, 1); }]]) {
    const d = real({ world: { ...open, wind: [3, 0, 0] }, at: [0, 500, 0] }); d.dial = 1; set(d); const v = len(d.velocity), p = d.where.clone(), what = d.stop(); let t = 0; while (len(d.velocity) > .1 && t < 20) { run(d, .1); t += .1; } const far = d.where.distance(p), rest = d.where.clone(); run(d, 12); yes(`real, ${name}: brakes from ${(v * 3.6).toFixed(0)} km/h`, what === 'braking' && t < 8, `${t.toFixed(1)} s, ${far.toFixed(1)} m`); yes('  settles close to where it came to rest', d.where.distance(rest) < .6, `${d.where.distance(rest).toFixed(2)} m in 12 s`); near('  then holds its place: moves in 3 s, m', still(d), 0, .02);
  }
  const n = real({ world: {} }); n.y.set([5, 0, 0], 3); run(n, .1); yes('no air: says so, and coasts on', n.stop() === 'no air' && still(n, 1) > 4.9);
  const g = real({ world: { ...open, ground: () => 0 }, at: [0, .05, 0] }); g.motors = false; run(g, 2); yes('on the ground: motors stay off', g.landed && g.stop() === 'stopped' && !g.motors);
});
test('20. Faster, slower and backward', () => {
  const e = new D({ world: open, at: [0, 500, 0] }); e.dial = .4; const v = e.asked; e.dial = -.4; near('the dial below 0 asks for the same speed backward', e.asked, -v, 1e-12); run(e, 5); near('and flies it: speed south, m/s', e.velocity[2], v, 1e-6);
  const n = new D({ world: open, at: [0, 500, 0] }), k = v => { n.nudge(v); return +n.dial.toFixed(3); }; yes('three notches faster', k(.04) + k(.04) + k(.04) === .24, String(n.dial)); const seen = []; for (let i = 0; i < 8; i++) seen.push(k(-.04)); yes('back: stops at 0, rests, then goes backward', seen[2] === 0 && seen[4] === 0 && seen[7] < 0, seen.join(' ')); n.stop(); yes('after a stop there is no rest to wait out', n.nudge(-.04).dial === -.04); n.dial = 1; yes('no faster than the end of the dial', n.nudge(.04).dial === 1);
  const r = real({ at: [0, 500, 0] }); for (let i = 0; i < 5; i++) r.nudge(.04); run(r, 40); near('real mode, five notches: speed north with no key held, m/s', -r.velocity[2], 10, .001); near('height kept, m', r.where.xyz[1], 500, .002); for (let i = 0; i < 14; i++) r.nudge(-.04); yes('scrolled back past zero', r.cruise < 0, r.cruise.toFixed(2)); run(r, 40); near('  flies backward, m/s', r.velocity[2], -r.cruise * 50, .001); const s = real(); s.load(JSON.parse(JSON.stringify(r.save()))); yes('saved with the flight', s.cruise === r.cruise); r.stop(); run(r, 15); yes('and stops', r.cruise === 0 && len(r.velocity) < .01);
});
console.log(`\n${good} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
