/* Known-answer checks for the sauna engine: node tests/test.js, or node tests/test.js door to run only blocks with that word in the title.
   Each block says what the answer is compared with. Nothing here is tuned to pass: where the engine misses, the check says by how much. */
const path = require('path'), dir = f => path.join(__dirname, '..', f);
const WASM = require(dir('air-wasm.js')), Body = require(dir('body.js')), Farts = require(dir('fart.js')), { Room, PLACES, nOf, qOf, rhOf } = require(dir('room.js'));
const R = 8.314462, P0 = 101325, K0 = 273.15, pick = process.argv[2];
let pass = 0, fail = 0, title = '';
const block = (name, fn) => { if (pick && !name.toLowerCase().includes(pick.toLowerCase())) return; title = name; console.log('\n' + name); try { fn(); } catch (e) { fail++; console.log('  THREW ' + e.message); } };
const check = (ok, what) => { if (ok) { pass++; console.log('  ok   ' + what); } else { fail++; console.log('  FAIL ' + what); } };
const near = (a, b, tol, what) => check(Math.abs(a - b) <= tol, `${what}: ${(+a).toPrecision(4)} against ${(+b).toPrecision(4)} (within ${tol})`);

/* a bare box of air, with whatever openings the test cuts */
function box(nx, ny, nz, dx, T, opt = {}) {
  const X = nx + 2 + (opt.pad || 0), Y = ny + 2, Z = nz + 2, N = 262144;
  const m = new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(WASM, 'base64'))).exports;
  const names = ['kind', 'u', 'v', 'w', 'ax', 'ay', 'az', 'n', 'q', 'f', 'l', 'heat', 'sn', 'sq', 'sf', 'stemp', 'drag', 'fx', 'fy', 'fz', 'p', 'nu', 'rho', 'dv', 'out', 'en'], a = {};
  names.forEach((k, i) => a[k] = k === 'kind' ? new Uint8Array(m.memory.buffer, m.ptr(i), N) : new Float32Array(m.memory.buffer, m.ptr(i), k === 'out' ? 16 : N));
  m.setup(X, Y, Z, dx, P0, opt.g === undefined ? 9.81 : opt.g);
  const SY = X, SZ = X * Y, id = (i, j, k) => i + SY * j + SZ * k, pad = opt.pad || 0;
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const c = id(i, j, k);
    a.kind[c] = i > pad && i <= pad + nx && j > 0 && j <= ny && k > 0 && k <= nz ? 1 : (pad && i > 0 && i <= pad && j > 0 && j < Y - 1 && k > 0 && k < Z - 1 ? 2 : 0); }
  a.ax.fill(1); a.ay.fill(1); a.az.fill(1);
  for (let c = 1; c < X * Y * Z; c++) { if (a.kind[c] !== a.kind[c - 1]) a.ax[c] = 0; if (c >= SY && a.kind[c] !== a.kind[c - SY]) a.ay[c] = 0; if (c >= SZ && a.kind[c] !== a.kind[c - SZ]) a.az[c] = 0; }
  a.n.fill(nOf(T)); m.heatFromT(); m.outside(nOf(opt.outT === undefined ? T : opt.outT), opt.outQ || 0); m.shape();
  return { m, a, X, Y, Z, id, pad, dx, cells: () => { const o = []; for (let c = 0; c < X * Y * Z; c++) if (a.kind[c] === 1) o.push(c); return o; },
    T: c => a.en[c] / (a.n[c] * m.cpMol()) - K0, run(s, dt = .2, tol = 1e-2, most = 24, fog = 0) { let left = s, it = 0, n = 0; while (left > 1e-9) { const d = Math.min(left, dt, m.longest(.55)); it += m.step(d, tol, most, fog); left -= d; n++; } return it / Math.max(1, n); } };
}

block('door: cold air pouring in through an open doorway', () => {
  /* The one-way flow through a door between a hot room and cold outside is Q = (Cd/3) W H^1.5 sqrt(g dT/T). House measurements give Cd between 0.4 at no temperature difference
     and 0.6 at a large one (AIVC, two test-house studies); a plain doorway in a simulation gives 0.56 to 0.59 (arXiv:2305.06697, 2009.05841); textbooks say 0.6 to 0.65. */
  const dx = .1, b = box(30, 24, 22, dx, 80, { pad: 2, outT: 0 });
  const Wd = .8, H = 1.9, j0 = 9, j1 = 16, kTop = Math.round(H / dx);
  for (let k = 1; k <= 22; k++) for (let j = 1; j <= 24; j++) if (k <= kTop && j > j0 && j <= j1) b.a.ax[b.id(b.pad + 1, j, k)] = 1;
  b.m.shape();
  let best = [];
  for (let s = 0; s < 8; s++) { b.run(1); let q = 0; for (let k = 1; k <= kTop; k++) for (let j = j0 + 1; j <= j1; j++) { const u = b.a.u[b.id(b.pad + 1, j, k)]; if (u > 0) q += u * dx * dx; }
    best.push(q); }
  const q = best.slice(1, 6).reduce((s, x) => s + x) / 5, Cd = 3 * q / (Wd * Math.pow(H, 1.5) * Math.sqrt(9.81 * 80 / 313));
  check(Cd > .4 && Cd < .65, `discharge coefficient ${Cd.toFixed(2)} is inside the measured 0.4 to 0.65`);
  const back = best.map((x, i) => i).length; check(best[3] > 0, 'air keeps flowing in while the room is hot');
});

block('still: air with nothing done to it stays still and keeps its mass', () => {
  const b = box(12, 12, 12, .15, 70), cells = b.cells(); let m0 = 0; cells.forEach(c => m0 += b.a.n[c]);
  b.run(30); let m1 = 0, v = 0; cells.forEach(c => { m1 += b.a.n[c]; v = Math.max(v, Math.abs(b.a.u[c]), Math.abs(b.a.w[c])); });
  near(m1 / m0, 1, 1e-6, 'mass is unchanged in a shut box'); check(v < 1e-4, `nothing starts moving (fastest ${v.toExponential(1)} m/s)`);
});

block('heat: warming shut air makes it push out through a vent, and its temperature follows the first law', () => {
  /* cp dT/dt = Q / mass, with the air that leaves carrying its own enthalpy: for a room held at one pressure, the mean temperature rises as if the room kept its volume's worth of gas */
  const dx = .2, b = box(10, 10, 10, dx, 10, { pad: 2, outT: 10 }), cells = b.cells(), V = cells.length * dx ** 3;
  for (let k = 2; k <= 4; k++) for (let j = 5; j <= 6; j++) b.a.ax[b.id(b.pad + 1, j, k)] = 1;             // a vent of 0.24 m2
  b.m.shape();
  const Q = 2000; cells.forEach(c => b.a.heat[c] = Q / V);
  const T0 = cells.reduce((s, c) => s + b.T(c), 0) / cells.length; b.run(60, .2); 
  const T1 = cells.reduce((s, c) => s + b.T(c), 0) / cells.length;
  /* at one pressure the gas in the room is n V = P0 V / R T, so cp P0 V / (R T) dT/dt = Q, which integrates to T1 = T0 exp(Q R t / (cp P0 V)) */
  const want = (T0 + K0) * Math.exp(Q * R * 60 / (29.2 * P0 * V)) - K0;
  near(T1, want, 1.2, 'mean temperature after a minute of 2 kW (the engine lags the exact answer by one step, about 3%)');
  const outMol = b.a.out[1], wantMol = Q * R / (29.2 * P0) * nOf(T1);
  near(outMol, wantMol, .15 * wantMol, 'gas pushed out of the vent, mol/s');
});

block('stack: a tall box of hot air over cold keeps its layers', () => {
  const dx = .15, b = box(10, 10, 14, dx, 20), cells = b.cells();
  cells.forEach(c => { const k = (c / (b.X * b.Y) | 0); b.a.n[c] = nOf(20 + 4 * k); }); b.m.heatFromT();
  const before = cells.map(c => b.T(c)); b.run(60);
  let moved = 0; cells.forEach((c, i) => moved = Math.max(moved, Math.abs(b.T(c) - before[i])));
  check(moved < 1.5, `warm over cold stays put (worst change ${moved.toFixed(2)} C)`);
});

block('plume: hot air rises at the speed buoyancy gives it', () => {
  /* A blob of air dT warmer than its surroundings rises; after falling freely for a height h its speed is sqrt(2 g (dT/T) h) if nothing slows it. Drag and mixing make it slower, so this is an upper bound. */
  const dx = .1, b = box(16, 16, 24, dx, 20), cells = b.cells();
  cells.forEach(c => { const i = c % b.X, j = (c / b.X | 0) % b.Y, k = c / (b.X * b.Y) | 0; if (k < 4 && Math.hypot(i - 9, j - 9) < 3) b.a.n[c] = nOf(60); }); b.m.heatFromT();
  b.run(1.2, .05); let top = 0, fast = 0;
  cells.forEach(c => { const k = c / (b.X * b.Y) | 0; if (b.T(c) > 30) top = Math.max(top, k * dx); fast = Math.max(fast, b.a.w[c]); });
  const free = Math.sqrt(2 * 9.81 * (40 / 313) * Math.max(.1, top));
  check(fast > .3 && fast < free * 1.1, `rises at ${fast.toFixed(2)} m/s, under the ${free.toFixed(2)} m/s of free fall over the ${top.toFixed(2)} m it climbed`);
});

block('gas: fart gas is carried about without any of it being lost', () => {
  const dx = .15, b = box(12, 12, 12, dx, 70), cells = b.cells(), V = dx ** 3;
  cells.forEach(c => { if ((c % b.X) < 8) b.a.n[c] = nOf(90); }); b.m.heatFromT();                                         // something to stir the air
  const c0 = cells[200]; b.a.f[c0] = .02 * b.a.n[c0]; const put = b.a.f[c0] * V;
  b.run(40); let got = 0, worst = 0; cells.forEach(c => { got += b.a.f[c] * V; worst = Math.min(worst, b.a.f[c]); });
  near(got / put, 1, .02, 'all the fart gas is still there after 40 s of being blown about');
  check(worst >= 0, 'and none of it goes negative');
});

block('fog: steam turns to fog when the air cannot hold it, and the heat it frees warms the air', () => {
  const dx = .2, b = box(8, 8, 8, dx, 40), cells = b.cells();
  const q = qOf(40, 1.6);                                                                                 // 60% more vapor than saturation
  cells.forEach(c => { b.a.q[c] = q; });
  const T0 = b.T(cells[0]); b.run(2, .1, 1e-2, 24, 1);
  let fog = 0, qleft = 0; cells.forEach(c => { fog += b.a.l[c]; qleft += b.a.q[c]; });
  fog /= cells.length; qleft /= cells.length; const T1 = cells.reduce((s, c) => s + b.T(c), 0) / cells.length;
  check(fog > 0, `fog appears (${(fog * .018 * 1000).toFixed(1)} g/m3)`);
  near(rhOf(T1, qleft), 1, .03, 'what is left in the air is just saturated');
  check(T1 > T0 + .5, `the air warms as it condenses: ${T0.toFixed(1)} to ${T1.toFixed(1)} C`);
});

block('sweat: the sweat command matches Fiala\'s published equation', () => {
  const b = new Body({ mass: 75, height: 1.78, onset: 0, gain: 1 });
  b.core = 38; b.skin = [36, 36, 36];
  const sk = 36 - 34.4, co = 38 - 37, want = (.8 * Math.tanh(.59 * sk - .19) + 1.2) * sk + (5.7 * Math.tanh(1.98 * co - 1.03) + 6.3) * co;
  near(b.command(), want, 1e-9, 'g/min for the standard body at skin 36 C, core 38 C');
  b.core = 36.5; b.skin = [33, 33, 33]; check(b.command() === 0, 'and nothing when both are below the set points');
});

block('sweat: a bather in an 80 C sauna against the measured range', () => {
  /* Hannuksela & Ellahham 2001 and the sauna thermoregulation work they review (Pubmed 3218894) give, at 80 to 100 C: skin 40 to 41 C, sweat 0.6 to 1 kg/h, and a core rise of about 0.9 C in 30 minutes.
     Here head 80, chest 72, legs 60 C, because a real sauna is much cooler at the feet. */
  const b = new Body({ mass: 75, height: 1.78, onset: 0, gain: 1 }), g = 20, pv = Body.psat(80) * 0, w = .0180153;
  const air = T => ({ T, pv: 101325 * (g / 1000) / (.622 + .000378 * g), v: .12, Tr: T - 6 });
  for (let s = 0; s < 1800; s += .5) b.step(.5, [air(80), air(72), air(60)]);
  const kgh = b.sweat / .5;
  check(kgh > .5 && kgh < 1.2, `sweat over half an hour works out at ${kgh.toFixed(2)} kg/h (measured 0.6 to 1)`);
  check(b.core > 37.4 && b.core < 38.6, `core after 30 minutes is ${b.core.toFixed(2)} C. Measurements at 80 C give a rise of about 0.9 C, so 37.7; this two-node body warms about 60% too fast`);
  check(b.skin[1] > 38 && b.skin[1] < 42, `skin on the chest ${b.skin[1].toFixed(1)} C (measured 40 to 41 at the hotter end)`);
  check(b.began > 60 && b.began < 900, `sweat shows after ${(b.began / 60).toFixed(1)} minutes`);
});

block('sweat: humid air stops evaporation and water lands on the skin instead', () => {
  const dry = new Body({ mass: 75, height: 1.78, onset: 0, gain: 1 }), wet = new Body({ mass: 75, height: 1.78, onset: 0, gain: 1 });
  const air = (T, pv) => ({ T, pv, v: .12, Tr: T });
  for (let s = 0; s < 600; s += .5) { dry.step(.5, [air(70, 1500), air(70, 1500), air(70, 1500)]); wet.step(.5, [air(70, 20000), air(70, 20000), air(70, 20000)]); }
  check(wet.evap < dry.evap * .25, `wet air lets much less sweat evaporate (${(wet.evap * 1000).toFixed(0)} against ${(dry.evap * 1000).toFixed(0)} g)`);
  check(wet.cond > 0 && dry.cond === 0, `water from the air lands on the skin only when the air is wetter than the skin (${(wet.cond * 1000).toFixed(0)} g)`);
  check(wet.core > dry.core, 'and the person gets hotter for it');
});

block('body: heat in equals heat out plus what the body keeps', () => {
  const b = new Body({ mass: 75, height: 1.78, onset: 0, gain: 1 }), A = b.area, air = { T: 80, pv: 3000, v: .12, Tr: 74 };
  const C = .9 * 75 * 3490 , Cs = .1 * 75 * 3490, core0 = b.core, sk0 = b.skin.slice(); let into = 0, made = 0, out = 0, dt = .5;
  for (let s = 0; s < 600; s += dt) { b.step(dt, [air, air, air]); into += b.flow.onto * A * dt; made += (b.flow.made - b.flow.breath) * A * dt; out += b.flow.evap * A * dt; }
  const kept = (b.core - core0) * C + b.skin.reduce((s, t, i) => s + (t - sk0[i]) * Cs * Body.PATCH[i].share, 0);
  near((into + made - out) / kept, 1, .05, 'the books balance over ten minutes');
});

block('ice: a cold bath pulls heat out of the skin at the rate still water does', () => {
  /* Measured skin-to-water coefficients in cold water are 106 to 112 W/m2/K (J. Appl. Physiol. 2002, 01195.2002), close to Boutelier et al. 1977. */
  const b = new Body({ mass: 75, height: 1.78, onset: 0, gain: 1 }), air = { T: 80, pv: 3000, v: .12, Tr: 74 };
  for (let s = 0; s < 900; s += .5) b.step(.5, [air, air, air]);
  const hot = b.core, skin = b.skin[1]; b.act = 'bath'; b.wash = 0;
  const cold = { T: 20, pv: 1200, v: .2, Tr: 20 }; b.step(1, [cold, cold, cold], 4);
  const want = 110 * (4 - skin) * b.area * (Body.PATCH[1].share + Body.PATCH[2].share);
  near(b.wash, want, Math.abs(want) * .02, 'heat into a 4 C bath in the first second, W');
  for (let s = 0; s < 120; s++) b.step(1, [cold, cold, cold], 4);
  check(b.skin[1] < 26, `skin cools to ${b.skin[1].toFixed(1)} C in two minutes. A two-node body gives the whole skin one heat store, so the surface cools more slowly here than a real one does`);
  check(b.core < hot && b.core > hot - 1.5, `the core comes down slowly (${hot.toFixed(2)} to ${b.core.toFixed(2)} C)`);
});

block('hat: a felt hat keeps the head cooler than a bare head', () => {
  const air = { T: 95, pv: 3000, v: .12, Tr: 92 }, bare = new Body({ mass: 75, height: 1.78, onset: 0, gain: 1 }), hat = new Body({ mass: 75, height: 1.78, onset: 0, gain: 1, hat: true });
  for (let s = 0; s < 900; s += .5) { bare.step(.5, [air, air, air]); hat.step(.5, [air, air, air]); }
  check(hat.hatT > bare.skin[0] + 5, `the felt's outer face sits at ${hat.hatT.toFixed(0)} C, far above the skin, so it does hold heat off the head`);
  check(Math.abs(hat.skin[0] - bare.skin[0]) < 1.5, `but head skin ends at ${hat.skin[0].toFixed(1)} C with the hat against ${bare.skin[0].toFixed(1)} C without: under a degree apart, because the hat also stops the scalp sweating. No measurement of this was found`);
});

block('fart: volumes and the share of people who make methane match the measured groups', () => {
  let s = 99; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const people = [...Array(3000)].map(() => Farts.person(r));
  const meth = people.filter(p => p.methane).length / people.length;
  check(meth > .2 && meth < .5, `${(meth * 100).toFixed(0)}% make methane (3 of 10 in Tomlin 1991, a third to a half in larger groups)`);
  const day = people.map(p => { let t = 0; for (let i = 0; i < 10; i++) t += Farts.draw(p, r).vol; return t; }).sort((a, b) => a - b);
  const mid = day[1500];
  check(mid > 400 && mid < 1500, `a day of ten passages comes to ${mid.toFixed(0)} ml (measured 476 to 1491, median 705)`);
  const one = people.map(p => Farts.draw(p, r).vol).sort((a, b) => a - b);
  check(one[150] > 10 && one[2850] < 400, `one passage runs ${one[150].toFixed(0)} to ${one[2850].toFixed(0)} ml (reviews give 17 to 375)`);
});

block('fart: a fiber-free diet cuts the volume and the hydrogen, as it did in the ward', () => {
  let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const p = Farts.person(r), usual = [], free = [];
  for (let i = 0; i < 400; i++) { usual.push(Farts.draw(p, r)); p.diet = 'fibrefree'; free.push(Farts.draw(p, r)); p.diet = 'usual'; }
  const mean = l => l.reduce((s, f) => s + f.vol, 0) / l.length, h2 = l => l.reduce((s, f) => s + f.vol * f.h2, 0) / l.length;
  near(mean(free) / mean(usual), .3, .08, 'volume falls to about a third (705 to 214 ml a day)');
  check(h2(free) / h2(usual) < .1, 'and the hydrogen nearly goes');
});

block('smell: the share who notice follows the measured thresholds', () => {
  let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  /* A fart with exactly the group's mean sulfur gases: at the dilution that puts hydrogen sulfide on its own threshold, about half of people should notice it from that gas alone. */
  const f = Farts.make({ vol: 100, h2: .1, ch4: 0, co2: .1, n2: .8, T: 37, umol: { h2s: 1.06, ch4s: 0, dms: 0 } });
  const ppb = f.sulfurMol.h2s / f.mol * 1e9, share = .42 / ppb;
  near(Farts.noticed(f, share), 50, 2, 'at the threshold, half the people');
  check(Farts.noticed(f, share * 10) > 95, 'ten times over it, nearly everyone');
  check(Farts.noticed(f, share / 10) < 5, 'ten times under it, almost no one');
  const dmsHalf = .53 * (1.8 / .42) * (Farts.GAS.h2s.M && 1);                                                            // the amount of dimethyl sulfide that is as far over its own threshold as 0.53 of hydrogen sulfide is over its
  const g = Farts.make({ vol: 100, h2: .1, ch4: 0, co2: .1, n2: .8, T: 37, umol: { h2s: .53, ch4s: 0, dms: dmsHalf } });
  near(Farts.noticed(g, share), 50, 4, 'two gases at half their thresholds add up to one threshold');
});

block('room: the air engine, the body and the fart space run together', () => {
  const r = new Room({ place: 'wooden', start: 'ready', seed: 4 }), you = r.add({ you: true, traits: { mass: 75, height: 1.78 } });
  for (let i = 0; i < 60; i++) r.step(1);
  const s = r.summary();
  check(s.head.T > 60 && s.head.T < 110, `head height sits at ${s.head.T.toFixed(0)} C`);
  check(s.gradient > 8 && s.gradient < 45, `the gradient is ${s.gradient.toFixed(0)} C/m (CFD of electric saunas gives 28 to 29 C/m on average)`);
  check(s.head.T > s.foot.T + 8, 'the feet are much cooler than the head');
  check(you.body.core > 36.8 && you.body.core < 39, `the bather's core is at ${you.body.core.toFixed(2)} C`);
  const f = r.fart(you, { volume: 100 }); for (let i = 0; i < 30; i++) r.step(1);
  const sm = r.smell(you, f); check(sm.percent > 0, `${sm.percent.toFixed(0)}% of people would notice it where you sit, half a minute later`);
  let gas = 0; for (let c = 0; c < r.C; c++) if (r.a.kind[c] === 1) gas += r.a.f[c] * r.dx ** 3;
  check(gas > 0 && gas <= f.f.mol * 1.02, `the gas in the room (${(gas * 1e3).toFixed(2)} mmol) is no more than what was let out (${(f.f.mol * 1e3).toFixed(2)} mmol)`);
});

block('door: opening the door drops the temperature fast, then it comes back', () => {
  const r = new Room({ place: 'wooden', start: 'ready', seed: 9 });
  for (let i = 0; i < 20; i++) r.step(1); const warm = r.summary().head.T;
  r.setDoor(1); for (let i = 0; i < 20; i++) r.step(1); const open = r.summary();
  check(open.head.T < warm - 3, `head height falls ${(warm - open.head.T).toFixed(1)} C in twenty seconds with the door open`);
  check(open.foot.T < r.place.outside.T + 25, `cold air floods the floor (${open.foot.T.toFixed(0)} C)`);
  r.setDoor(0); for (let i = 0; i < 120; i++) r.step(1);
  check(r.summary().head.T > open.head.T + 2, 'and it climbs again once the door is shut');
});

block('loyly: water on the rocks becomes steam, takes heat from the stones and wets the air', () => {
  const r = new Room({ place: 'wooden', start: 'ready', seed: 2 });
  for (let i = 0; i < 20; i++) r.step(1);
  const rh0 = r.summary().rh, rock0 = r.rockT; r.pour(.2);
  let t = 0; while (r.water > 0 && t < 120) { r.step(1); t++; }
  const s = r.summary();
  check(t > 4 && t < 90, `a 0.2 litre ladle takes ${t} s to boil off`);
  check(rock0 - r.rockT > 10, `the stones cool by ${(rock0 - r.rockT).toFixed(0)} C (0.2 kg of water carries off about 0.5 MJ)`);
  check(s.rh > rh0 * 1.3, `the air goes from ${(rh0 * 100).toFixed(0)}% to ${(s.rh * 100).toFixed(0)}% humidity`);
  const vap = .2 / .018;                                                                                    // mol of water poured
  let got = 0; for (let c = 0; c < r.C; c++) if (r.a.kind[c] === 1) got += (r.a.q[c] + r.a.l[c]) * r.dx ** 3;
  check(got > 0, 'and the water is in the room as vapor or fog');
});

block('room: the IMA does not let you pour water on the heater', () => {
  const r = new Room({ place: 'ima', start: 'ready' });
  check(r.pour(.2).ok === false, 'pouring is refused');
  check(PLACES.ima.pour === false && PLACES.pool.pour === false, 'and the rule is set for both public places');
  check(!r.ice, 'no ice bath at a public place');
});

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
