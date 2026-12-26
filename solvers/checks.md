# Known-answer checks

These are the code blocks from the Use it tab of the Solver map, run by `node test.js`. Each `##` block runs on its own, from this folder.

- A line that ends in `// = answer` is a check. The answer is JavaScript too.
- `// = answer, within 1%` sets how far off a number may be. Without that, it must agree to 1 part in a million.
- Differences from the map: solvers that sat inside a page are loaded from their own file instead of being cut out of the page. The map gives no limit for five answers that are rounded or approximate, so one was added here (12, 36 twice, 39 and 75).

## 1. General equation solver

```js
const ODE = require('./ode/ode-solver.js');
const p = { n: 2, f: (t, Y, D) => { D[0] = Y[1]; D[1] = -9.81; } };   // height, speed
const r = ODE.integrate(p, 0, [100, 0], 10, { rtol: 1e-9 });          // from t = 0 to 10, start [100, 0]
r.status.kind   // = 'done'
ODE.sample(r, 2)[0]   // = 100 - 9.81 * 2
// Stop at an event: halve the time between a point before it and one after it
let a = 0, b = 10; for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (ODE.sample(r, m)[0] > 0) a = m; else b = m; }   // height > 0
a   // = Math.sqrt(200 / 9.81)
```

## 2. Equilibrium finder

```js
const ODE = require('./ode/ode-solver.js');
const p = { n: 2, f: (t, Y, D) => { D[0] = Y[1]; D[1] = -Math.sin(Y[0]) - 0.2 * Y[1]; } };   // a pendulum with friction
const e = ODE.equilibria(p, [[-1, 4], [-1, 1]]);        // where to look, for each unknown
e.length   // = 2
e[0].kind   // = 'stable spiral'
e[1].kind   // = 'saddle'
e[1].Y[0]   // = Math.PI
```

## 3. Gravity between many bodies

```js
const V7 = require('./gravity_sim_v7.js');              // AU, years, Suns. State: x, y, vx, vy of each body in turn
const m = [1, 1e-6], s = Float64Array.from([0, 0, 0, 0, 1, 0, 0, 2 * Math.PI * Math.sqrt(1 + 1e-6)]);
const E = V7.energy(s, m);
V7.advance(s, m, 1 / Math.sqrt(1 + 1e-6));              // one lap; the steps choose themselves
s[4] - s[0]   // = 1
V7.energy(s, m) / E   // = 1
```

## 4. Collision finder and merger

```js
const V7 = require('./gravity_sim_v7.js');
const m = [1, 0.5], R = [0.005, 0.004], s = Float64Array.from([0, 0, 0, 0, 1, 0, 0, 0]);   // two stars at rest, 1 AU apart
const hit = V7.meet(s, m, R, 5);                        // moves s until two bodies touch, or 5 years
const x = R[0] + R[1];                                  // free fall from 1 AU down to x
hit.used   // = Math.sqrt(1 / (2 * V7.G * 1.5)) * (Math.acos(Math.sqrt(x)) + Math.sqrt(x * (1 - x)))
V7.merge(s, m, 0, 1).m[0]   // = 1.5
```

## 5. Asteroid stepper

```js
const V7 = require('./gravity_sim_v7.js');
// The full bodies come first; nb says how many. The rest are light and skip each other
const m = [1, 1e-12, 1e-12], R = [0.0047, 0, 0], e = V7.ellipse(2.5, 0.2, 30, 10, 1), c = V7.ellipse(3, 0, 200, 0, 1);
const s = Float64Array.from([0, 0, 0, 0, ...e, ...c]);
V7.stride(s, m, R, 2.5 ** 1.5, 1);                      // 2.5^1.5 years is one lap of the first asteroid
Math.hypot(s[4] - e[0], s[5] - e[1]) < 1e-6   // = true
```

## 6. Gravity with black holes

```js
const S = require('./pages/space-sandbox/core.js');     // AU, years, Suns
S.isco(0)   // = 6
const w = new S.World(), A = w.add('bh', { M: 10, a: 0 }, 0, 0), [vx, vy] = w.circular(A, 1, 0, 10), B = w.add('bh', { M: 10, a: 0 }, 1, 0, vx, vy);
w.half = 100; w.still(); w.dirty();                     // the box, and no drift
const E = w.energy();
w.advance(1 / Math.sqrt(20));                           // one lap of a 20-Sun pair 1 AU apart
Math.hypot(B.x - A.x, B.y - A.y)   // = 1
w.energy() / E   // = 1
```

## 7. Planet positions

```js
const V7 = require('./gravity_sim_v7.js');
// size in AU, stretch, mean longitude, longitude of the closest point (both degrees), mass in Suns: gives x, y, vx, vy
const [x, y, vx, vy] = V7.ellipse(1, 0.5, 40, 40, 1);   // at its closest point
Math.hypot(x, y)   // = 0.5
Math.hypot(vx, vy)   // = 2 * Math.PI * Math.sqrt(3)
// Very stretched orbits (over 0.98): this one never fails
const kepler = require('./pages/orbit-spirograph/orbit-spirograph.js').solveKepler;
const E = kepler(0.01, 0.999);
E - 0.999 * Math.sin(E)   // = 0.01
```

## 8. Three-body loop player

```js
const V7 = require('./gravity_sim_v7.js');
const g = V7.build('figure8'), bodies = g.bodies || g[0], T = g.cycle || g[3], loop = V7.precompute(bodies, T), s = new Float64Array(loop.n);
V7.playAt(loop, T / 2, s);                              // any moment, at once
V7.energy(s, loop.m)   // = V7.energy(V7.pack(bodies), loop.m)
```

## 9. N-pendulum

```js
const Chain = require('./n_pendulum.js').Chain;
const c = new Chain(1, 1, 9.81); c.y[0] = Math.PI / 2;  // links, whole length in m, g. y holds angles from straight down, then their speeds
let a = 1, b = Math.SQRT1_2; for (let k = 0; k < 9; k++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];   // the exact period, by the arithmetic-geometric mean
c.advance(2 * Math.PI / a / Math.sqrt(9.81));           // one whole swing from level
c.y[0]   // = Math.PI / 2
```

## 10. Triple pendulum

```js
const T = require('./Triple-pendulum.js');
const Chain = require('./n_pendulum.js').Chain;
const d = T.derivatives({ theta: [1, 2, 0.5], omega: [0.3, -1, 2] }, { l1: 1, l2: 1, l3: 1, m1: 1, m2: 1, m3: 1, g: 9.81, damp: 0 });
const c = new Chain(3, 3), out = new Float64Array(6); c.rhs(Float64Array.from([1, 2, 0.5, 0.3, -1, 2]), out);
d.omegaDot[2]   // = out[5]
```

## 11. Coupled metronomes

```js
const { Sim } = require('./pages/metronome-synchrony/metronomes.js');
const s = new Sim(20, 1); s.setParams({ mu: 0.05, e: 0.1 }); s.init('gaussian', 0.5);
const before = s.order(); for (let k = 0; k < 60000; k++) s.step(0.002);   // two minutes
before < 0.95 && s.order() > 0.999   // = true
```

## 76. Any flat machine

```js
const { Machine } = require('./mechanics/machine-solver.js');   // the top of the file lists every part: bar, disc, spring, rope, slide, motor ...
const M = new Machine({ g: 9.81, nodes: [{ x: 0, y: 0, fixed: 1 }, { x: 1, y: 0, m: 1 }], parts: [{ t: 'bar', a: 0, b: 1, m: 0 }] });
const e = () => { const q = M.energy(); return q.K + q.V; }, E = e();
M.advance(10);                                          // seconds. M.y is x0, y0, x1, y1, ..., then the speeds
Math.hypot(M.y[2], M.y[3])   // = 1
Math.abs(e() - E) < 1e-4   // = true
```

## 77. Freedom counter

```js
const { Machine } = require('./mechanics/machine-solver.js');
const n = [{ x: 0, y: 0, fixed: 1 }, { x: 0, y: 1, m: 1 }, { x: 2, y: 1.5, m: 1 }, { x: 2, y: 0, fixed: 1 }];   // a four-bar linkage
new Machine({ nodes: n, parts: [[0, 1], [1, 2], [2, 3]].map(([a, b]) => ({ t: 'bar', a, b, m: 0 })) }).analyze().dof   // = 1
```

## 12. Wave on a flat grid

```js
const { WaveSim } = require('./wave-physics.js');
const w = WaveSim(200, 100); w.wrap = true; w.damping = 1;   // width and height in cells. w.c is cells per step, at most 0.7
const k = 2 * Math.PI / 50;                             // 50 cells per wave, moving right
for (let i = 0; i < 20000; i++) { w.u[i] = Math.cos(k * (i % 200)); w.prev[i] = Math.cos(k * (i % 200 + w.c)); }
for (let t = 0; t < 1000; t++) w.step();
let p = 0, q = 0; for (let x = 0; x < 200; x++) { p += w.u[x] * Math.cos(k * x); q += w.u[x] * Math.sin(k * x); }
Math.cos(Math.atan2(q, p) - 1000 * w.c * k)   // = 1, within 0.1%
```

## 13. Wave on any surface

```js
const W = require('./wave2/surface.js');                // speed 1. Your own mesh: { pos: x,y,z..., tri: corner numbers..., n, fixed: 1 where held }
const s = W.SurfaceSim(W.sphereMesh(40)), f = Float64Array.from({ length: s.n }, (_, i) => s.mesh.pos[3 * i + 2]);
const lap = s.lap(f, new Float64Array(s.n)), top = f.reduce((b, v, i) => v > f[b] ? i : b, 0);
-lap[top] / f[top]   // = 2, within 0.3%
```

## 14. Natural modes of any surface

```js
const W = require('./wave2/exact.js'); require('./wave2/surface.js'); require('./wave2/harmonics.js');   // in this order
const s = W.SurfaceSim(W.discMesh(40)), job = W.calculate(s, 6); let r; do r = job.next(); while (!r.done);   // a generator, so a page can spread it over frames
r.value[0].k   // = 2.404825557695773, within 0.2%
r.value[1].k   // = 3.831705970207512, within 0.2%
```

## 15. Exact drum and sphere waves

```js
const WM = require('./pages/wave-sim-drum-sphere/wave-modes.js');
const d = WM.drum({ kmax: 12 }), s = WM.state(d); s.poke([0.3, 1], 0.15, 1);   // where (radius, angle), how wide, how high
d.w[0]   // = 2.404825557695773
const E = s.energy(); s.step(123.4);                    // any time at once. d.synth(s.q, out) gives the heights
s.energy()   // = E
```

## 16. Quantum energy levels

```js
const QM = require('./quantum/quantum-solver.js');      // hbar = m = 1
const g = QM.grid(20, 1000), V = Float64Array.from(g.x, x => x * x / 2);   // a box 20 wide, 1,000 steps
const { E, psi } = QM.eigenstates(V, g.h, 5);
E[0]   // = 0.5
E[4]   // = 4.5
```

## 17. Quantum motion

```js
const QM = require('./quantum/quantum-solver.js'), SC = require('./quantum/scattering.js');
const g = QM.grid(120, 4000), re = new Float64Array(g.n), im = new Float64Array(g.n), step = QM.makeStepper(g.n, g.h);
const t = SC.TARGETS.find(q => q.id === 'barrier'), p = { U: 5, w: 0.6 }, k = Math.sqrt(8), V = Float64Array.from(g.x, x => SC.V(t, p, x, g.h));
QM.gaussian(g, -10, 1.5, k, re, im);                    // where it starts, its width, its momentum
for (let q = 0; q < 2000; q++) step(re, im, V, 0.005, 4);   // pass V at the middle of the step when it changes with time
let through = 0; g.x.forEach((x, i) => { if (x > 0.3) through += (re[i] ** 2 + im[i] ** 2) * g.h; });
through   // = SC.shares(t, p, k, 1.5).right, within 0.3%
```

## 18. Particle on a ring

```js
const Q = require('./pages/ring-superposition/ring.js');
const a = new Float64Array(Q.NM), th = new Float64Array(Q.NM); a[Q.M + 1] = 1; a[Q.M + 2] = 1;   // equal parts of m = 1 and m = 2
const C = Q.Q.coeffs(a, th), o = Q.Q.buf(64); Q.Q.frame(C, 0.7, 64, o);   // tau = 0.7; one point for every 1/64 of the ring
o.re[0] ** 2 + o.im[0] ** 2   // = (1 + Math.cos(3 * 0.7)) / (2 * Math.PI)
```

## 19. Hydrogen atom

```js
const { radial, shell } = require('./hydrogen_visualizer.js');   // Bohr radii
radial(1, 0, 1)   // = 2 * Math.exp(-1)
let s = 0; for (let r = 0.005; r < 200; r += 0.01) s += radial(3, 1, r) ** 2 * r ** 3 * 0.01;   // mean radius of 3p
s   // = 12.5
```

## 20. Bessel functions and spherical harmonics

```js
const W = require('./wave2/exact.js');
W.besselZero(0, 1)   // = 2.404825557695773
W.besselJ(2, 3.7)   // = 2 / 3.7 * W.besselJ(1, 3.7) - W.besselJ(0, 3.7)
W.harmonic(1, 0, 0, 0, 1)   // = Math.sqrt(3 / (4 * Math.PI))
```

## 21. Fourier arrows

```js
const F = require('./fourier_spirograph.js');
const { coefs } = F.computeCoefficients(t => 2 * Math.cos(t), t => Math.sin(t), 3, 256);   // an ellipse, arrows -3 to 3, 256 points
coefs.find(c => c.n === 1).re   // = 1.5
coefs.find(c => c.n === -1).re   // = 0.5
```

## 70. Quantum scattering

```js
const SC = require('./quantum/scattering.js');          // hbar = m = 1
const t = SC.TARGETS.find(q => q.id === 'barrier'), k = Math.sqrt(2);   // also well, step, double, and a well that never reflects
SC.T(t, { U: 5, w: 0.6 }, 4)   // = 1 / (1 + 25 * Math.sinh(k * 0.6) ** 2 / (4 * 4 * 1))
```

## 75. Light in air, drops and glass

```js
const E = require('./pages/light-simulator/light-engine.js');   // meters, radians; 16 wavelengths, E.NODES
const n = E.index('water', 589);
n   // = 1.333, within 0.1%
E.bowAngle(n, 1) * 180 / Math.PI   // = 42, within 1%
const air = E.makeAtmosphere({ planet: 'earth', haze: 0 }), sky = E.skyMap(air, 0.8);   // slow part once; then one map for each Sun height
const [X, Y, Z] = E.toXYZ(sky.sky);
Z > Y && Y > 0   // = true
```

## 22 to 27. Mountain engine

```js
const Mountain = require('./engine/land/mountain.js');  // meters and years. Needs plates.js beside it
const m = new Mountain({ n: 64, seed: 7, cause: 'collide', temp: 9 });   // or 'stretch', 'hotspot', 'none'
for (let k = 0; k < 100; k++) m.step(10000);            // a million years
m.drain();                                              // brings rivers and lakes up to date with the land
Math.max(...m.z) > 500   // = true
let rain = 0, out = 0; for (let k = 0; k < m.router.count; k++) { const i = m.router.order[k]; rain += m.rainfall[i] * m.cell ** 2; if (m.router.to[i] === i) out += m.flow[i]; }
(out + m.dried) / rain   // = 1
const back = Mountain.terrain(JSON.parse(JSON.stringify(m.save())));   // the small file other sims open
back.heightAt(50000, 50000)   // = m.heightAt(50000, 50000), within 0.2%
```

## 23. Water routing alone

```js
const { Router } = require('./engine/land/mountain.js');
const n = 32, z = new Float32Array(n * n).fill(100);    // any square height map in meters; here a plain at 100 m ...
for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) z[y * n + x] = 50;   // ... with a pit, and a gap at 80 m that lets it drain
for (let x = 20; x < n; x++) z[15 * n + x] = 80;
const r = new Router(n, 100); r.run(z);                 // 100 m cells. r.order: from the mouths up; r.to: where each cell drains
r.level[15 * n + 15]   // = 80
const cells = new Float32Array(n * n); r.basins(cells); let sum = 0; r.to.forEach((t, i) => { if (t === i) sum += cells[i]; });
sum   // = n * n
```

## 24. Mountain rain alone

```js
const { stormRain } = require('./engine/land/mountain.js');
const n = 64, h = new Float32Array(n * n).map((_, i) => 1500 * Math.exp(-(((i % n) - 32) ** 2) / 18));   // a ridge running north to south
const rain = stormRain(h, n, 2000, 270);                // heights, cells a side (a power of 2), cell in m, where the wind comes from. Gives mm an hour to add to the even rain
const row = 32 * n;
rain[row + 30] > 0 && rain[row + 40] < 0   // = true
```

## 28. Flowing water

```js
const Water = require('./engine/water.js');             // meters and seconds, row by row from the north-west
const nx = 400, w = new Water({ nx, ny: 10, cell: 5, z: new Float64Array(nx * 10), manning: 0, edges: 'wall' });
for (let c = 0; c < nx * 10; c++) if (c % nx < 200) w.add(c, 10);   // 10 m of water behind a dam that vanishes
w.advance(40);
w.h[5 * nx + 200]   // = 40 / 9, within 1%
w.speed(5 * nx + 200)   // = 2 / 3 * Math.sqrt(9.81 * 10), within 1%
Math.abs(w.budget().gap) < 1e-12   // = true
```

## 72. Rivers that drop sediment

```js
const Mountain = require('./mountain/mountain.js'), Rivers = require('./engine/rivers.js');   // V1's land. V2 drops its own
const m = new Mountain({ n: 48, seed: 3 }), r = Rivers.attach(m, { G: 1 });
for (let k = 0; k < 50; k++) m.step(10000);
Math.max(...r.fill) > 0   // = true
```

## 73. Erosion during a flood

```js
const Water = require('./engine/water.js');
const nx = 60, ny = 20, w = new Water({ nx, ny, cell: 10, z: Float64Array.from({ length: nx * ny }, (_, c) => 20 - 0.02 * 10 * (c % nx)), edges: 'wall', sediment: { mud: 1, gravel: 1 } });
const all = () => w.sedimentVolume(), before = all();
w.addSpring(2, 10, 20); w.advance(600);                 // 20 m3/s for ten minutes
Math.max(...w.z.map((z, c) => 20 - 0.02 * 10 * (c % nx) - z)) > 0.01   // = true
all()   // = before
```

## 74. Mountain to water

```js
const Mountain = require('./engine/land/mountain.js'), Water = require('./engine/water.js'), Flood = require('./engine/flood.js');
const m = new Mountain({ n: 64, seed: 7, cause: 'collide', temp: 9 }); for (let k = 0; k < 60; k++) m.step(10000);
Flood.use(Mountain, Water);                             // only in Node; a page finds them itself
const f = Flood.open(m.save(), { x: 100000, y: 100000, size: 8000, cell: 200, storm: 30 });   // an 8 km piece, 30 mm of rain an hour
f.water.advance(1800);
Math.max(...f.water.h) > 0.01 && Math.abs(f.water.budget().gap) < 1e-9   // = true
```

## 29. Mountain cutter

```js
const Rock = require('./pages/lift-mount-baker/rock.js'), Sim = require('./pages/lift-mount-baker/sim.js');
const nx = 80, N = nx * nx, map = { nx, ny: nx, dx: 75, z: new Float32Array(N), body: new Uint8Array(N), cover: new Float32Array(4 * N), levels: [0], peaks: [] };
for (let i = 0; i < N; i++) map.z[i] = 100 + Math.max(0, 2000 - 75 * Math.hypot(i % nx - 40, (i / nx | 0) - 40));   // a cone 2 km high on a plain
const sim = new Sim(map), own = Rock.share(sim.z, sim.h.map(h => h > 0 ? 1 : 0), sim.nx, sim.ny, [{ c: 20 * sim.nx + 20, k: 0 }]);
const b = Rock.cut(map, sim, own, 0), sum = () => map.z.reduce((s, v) => s + v, 0), before = sum();
b.max > 1200   // = true
Rock.move(map, sim, b, -1, 0, 0); Rock.move(map, sim, b, 1, 0, 0);   // take it out, put it back
sum()   // = before
```

## 68. Lift, dig and pour

```js
const Sim = require('./pages/lift-mount-baker/sim.js');
const nx = 80, N = nx * nx, t = { nx, ny: nx, dx: 75, z: new Float32Array(N), body: new Uint8Array(N), levels: [0] };
for (let i = 0; i < N; i++) t.z[i] = 200 + 5 * Math.hypot(i % nx - 40, (i / nx | 0) - 40);   // a bowl
const s = new Sim(t); for (let c = 0; c < s.nx * s.ny; c++) if (s.z[c] < 230) s.rain(c, 230 - s.z[c]);
const before = s.onMap(), blob = s.lift(s.pool(20 * s.nx + 20));   // the whole lake under a cell, in your hand
s.onMap() + blob.volume   // = before
s.drop(blob, 8, 0); s.step(30);                         // put down 8 cells east
s.onMap() + s.left   // = before
```

## 30. Gas in 3D

```js
const S = './pages/star-nursery/', t = fs.readFileSync(S + 'gas-wasm.js', 'utf8');
const { Engine } = require(S + 'engine.js'), e = await Engine.load(Buffer.from(/GAS_WASM = "([^"]+)"/.exec(t)[1], 'base64'));
e.box(64, 1, { cool: 0, stars: 0, light: 0, ambient: 1 });   // 64 cells a side; no stars, cooling or light
for (let c = 0; c < 64 ** 3; c++) { const l = c % 64 < 32; e.r[c] = l ? 1 : 0.125; e.mx[c] = e.my[c] = e.mz[c] = 0; e.E[c] = 1.5 * (l ? 1 : 0.1); }   // Sod's shock tube
while (e.t < 0.12) e.step(0.12 - e.t + 1e-9);
e.r[32 * 4096 + 32 * 64 + 35]   // = 0.4798, within 2%
```

## 31. Gravity field on a grid

```js
const S = './pages/star-nursery/', t = fs.readFileSync(S + 'gas-wasm.js', 'utf8');
const { Engine, G } = require(S + 'engine.js'), e = await Engine.load(Buffer.from(/GAS_WASM = "([^"]+)"/.exec(t)[1], 'base64'));
e.box(64, 4, { ambient: 1e-6, cool: 0, stars: 0, light: 0 }); e.cloud({ x: 2, y: 2, z: 2, M: 100, R: 0.5, virial: 0 });   // a ball of 100 Suns
e.forces(); e.w.solve(10, 1e-6);
const a = new Float32Array(e.w.memory.buffer, e.w.pull(3.2, 2, 2), 3);   // the pull at a point, km/s per time unit
-a[0]   // = G * 100 / 1.2 ** 2, within 1%
```

## 32. Star-gas heating and cooling

```js
const { balanceT } = require('./pages/star-nursery/engine.js');   // atoms per cm3 in, kelvin out
balanceT(1e3)   // = 22, within 3%
balanceT(1e5)   // = 10.9, within 3%
```

## 35. Star lives

```js
globalThis.TRACKS = new Function(fs.readFileSync('pages/star-nursery/tracks.js', 'utf8') + ';return TRACKS')();   // a page loads tracks.js first
const STARS = require('./pages/star-nursery/stars.js'), s = STARS.state(1, 4570);   // birth mass in Suns, age in millions of years
s.L   // = 1, within 5%
s.T   // = 5772, within 2%
STARS.life(10) < STARS.life(1) / 100   // = true
```

## 36. Inside a star

```js
const I = require('./pages/star-nursery/inside.js');
I.laneEmden(1.5).x1   // = 3.65375, within 0.001%
I.laneEmden(3).x1   // = 6.89685, within 0.001%
I.ball(1, 1, 3).prof.length > 100   // = true
```

## 37. Star and planet size tables

```js
const V7 = require('./gravity_sim_v7.js');              // Earth masses in, AU out
V7.bulk(1) * V7.KM   // = 6371, within 2%
V7.bulk(332946) * V7.KM   // = 695700, within 5%
```

## 38. Black-body color

```js
const S = require('./pages/space-sandbox/core.js'), c = S.blackbody(3000), h = S.blackbody(15000);   // kelvin in; red, green, blue out
c[0] > c[2] && h[2] >= h[0]   // = true
```

## 39. Merging black holes

```js
const S = require('./pages/space-sandbox/core.js');     // the two masses, the two spins, which way they go round
S.remnant(1, 1, 0, 0, 1).a   // = 0.6864, within 0.02%
```

## 80. Air, drag, thrust and orbits (rockets)

```js
const P = require('./rocket/rocket-physics.js');        // SI units
P.air(0).rho   // = 1.225
P.air(11000).p   // = 22700, within 0.2%
P.tsiolkovsky(311, 100, 25)   // = 311 * 9.80665 * Math.log(4)
const r = P.EARTH.R + 4e5, s = [0, r, Math.sqrt(P.EARTH.mu / r), 0], T = P.orbit(...s).period;
for (let k = 0; k < 1000; k++) P.gravityStep(s, T / 1000);
s[1]   // = r
```

## 46 to 47. Soil water and plants

```js
const { World } = require('./ecosystem2/world.js');     // one step is a day, a cell is 5 m
const land = (up, warm) => {
  const w = World({ W: 80, H: 50, seed: 2, arrivals: false }); w.climate = { temp: 12 + warm, swing: 9, rain: 2.2, cloud: 0.45, sun: 1, wind: 15 };   // rain in mm a day
  for (let i = 0; i < w.N; i++) w.height[i] = up + 0.3 * (i % 80) / 80;   // your own land, in KILOMETERS; it wraps round at the edges
  w.heights();                                          // ALWAYS after changing heights, or plants and runoff keep the old land without a warning
  return w; };
const w = land(0, 0), m0 = w.matter(), h0 = w.waterHeld(), i0 = w.waterIn, o0 = w.waterOut;
w.bare(400, 0, true);                                   // days, kg eaten a day, with plants
w.matter() - w.added   // = m0
w.waterHeld() - (w.waterIn - i0) + (w.waterOut - o0)   // = h0
const grass = v => v.grass.reduce((a, b) => a + b, 0), high = land(1, 6.5); high.bare(400, 0, true);
grass(high)   // = grass(w)
// 1 km higher and 6.5 C warmer at sea level is the same place: this fails if you forget w.heights()
```

## 22 to 27 with 46 and 47. A mountain with its own rain, then plants on it

```js
const Mountain = require('./engine/land/mountain.js'), n = 64, m = new Mountain({ n, seed: 7, cause: 'collide', temp: 9 });
for (let k = 0; k < 100; k++) m.step(10000);
m.rain(); m.drain();
// The one line of world.js that needs a change, made on a copy in memory: rain times w.rainMap
const old = 'if (T > 0) water[i] += amount; else snow[i] += amount; rained += amount;', src = fs.readFileSync('ecosystem2/world.js', 'utf8'), mod = { exports: {} };
src.split(old).length   // = 2
new Function('module', 'exports', src.replace(old, 'const mm = amount * (w.rainMap ? w.rainMap[i] : 1); ' + old.replaceAll('amount', 'mm')))(mod, mod.exports);
const w = mod.exports.World({ W: n, H: n, seed: 7, arrivals: false }), mm = m.rainfall.map(r => r * 1000 / 365), mean = mm.reduce((a, b) => a + b) / mm.length;   // m a year to mm a day
w.climate = { temp: m.temp, swing: 8, rain: mean, cloud: 1, sun: (1 - 0.75 * 0.45 ** 3.4) / 0.25, wind: 15 };   // cloud 1 rains everywhere, and this sun gives it the light of a 0.45 cloud
w.rainMap = mm.map(v => v / mean); for (let i = 0; i < w.N; i++) w.height[i] = (m.z[i] + m.ice[i]) / 1000;
w.heights(); const i0 = w.waterIn, h0 = w.waterHeld(), o0 = w.waterOut; w.bare(365, 0, true);
w.waterIn - i0   // = 365 * mean * w.N
w.waterHeld() - (w.waterIn - i0) + (w.waterOut - o0)   // = h0
const by = [...mm.keys()].sort((a, b) => mm[a] - mm[b]), q = by.length >> 2, soil = c => c.reduce((s, i) => s + Math.min(150, w.water[i]), 0) / c.length;
soil(by.slice(-q)) > 1.5 * soil(by.slice(0, q))   // = true
```

## 48. Animal energy budget

```js
const Eco = require('./ecosystem2/world.js');           // megajoules a day
Eco.resting(70) * 1e6 / 86400   // = 82, within 1%
Eco.resting(160) / Eco.resting(10)   // = 8
```

## 50. Genes and species

```js
const Eco = require('./ecosystem2/world.js');           // genes run from 0 to 1, two copies each
const w = Eco.World({ seed: 1 }); w.start(14); for (let d = 0; d < 200; d++) w.step();
w.n > 0 && w.births > 0   // = true
w.a.genes.slice(0, 2 * Eco.NG * w.n).every(Number.isFinite)   // = true
```

## 52. Crater size

```js
const { crater } = require('./ecosystem2/disasters.js');   // width of an iron meteor in m, at 12 km/s and 45 degrees: crater width in m
crater(50)   // = 1.25 * 1.161 * Math.cbrt(7800 / 2500) * 50 ** 0.78 * 12000 ** 0.44 * 9.81 ** -0.22 * Math.cbrt(Math.SQRT1_2)
```

## 53. Life table

```js
const P = require('./ecosystem2/people.js');            // age now, illness (1 = as measured): years left
P.expect(15, 1)   // = 37.7, within 2%
```

## 54. Random numbers and noise

```js
const { Random } = require('./ecosystem2/world.js'), a = Random(7), b = Random(7); let s = 0, q = 0;
for (let k = 0; k < 1e6; k++) { const v = a.normal(); s += v; q += v * v; }
Math.abs(s / 1e6) < 3e-3   // = true
q / 1e6   // = 1, within 0.5%
Random(7)()   // = b()
```

## 56. Chain at a temperature

```js
const { align, temperature } = require('./n_pendulum.js');
align(2)   // = 0.6977746579640077
temperature(5, 0.4, 9.81, 5 * 1.5 / 2 - [1, 2, 3, 4, 5].reduce((s, j) => s + j * 0.4 * 9.81 * align(j * 0.4 * 9.81 / 1.5), 0))   // = 1.5
```

## 57. Equation reader

```js
const M = require('./ode/ode-math.js'), ODE = require('./ode/ode-solver.js');
const eq = M.build(["x'' = -k x"]), p = eq.make({ k: 4 }), r = ODE.integrate(p, 0, [1, 0], 3);   // type it, give the letters numbers, solve it
r.Y[0]   // = Math.cos(6)
const f = M.compile(M.diff(M.parseExpr('x^2 sin(x)'), 'x'), { x: 0 });   // any formula, and its exact slope
f([1.3])   // = 2 * 1.3 * Math.sin(1.3) + 1.69 * Math.cos(1.3)
```

## 58. Surface from a typed equation

```js
const W = require('./wave2/surface.js'); require('./wave2/shapes.js');   // x, y, z from -2 to 2
const m = W.equationMesh('x^2 + y^2 + z^2 = 1'), E = new Set(); for (let t = 0; t < m.tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = m.tri[t + k], b = m.tri[t + (k + 1) % 3]; E.add(Math.min(a, b) + ',' + Math.max(a, b)); }
m.n - E.size + m.tri.length / 3   // = 2
```

## 60. 4D shapes

```js
const { buildPolytope } = require('./fourth_dimension.js');
const v = []; for (let s = 0; s < 16; s++) v.push([0, 1, 2, 3].map(i => s >> i & 1 ? 1 : -1));   // the 16 corners of a tesseract
const t = buildPolytope(v);
t.E.length   // = 32
t.cells.length   // = 8
```

## 61. Spirograph geometry

```js
const S = require('./spirograph_generator.js');
S.closure([{ len: 3, speed: 1, deg: 0 }, { len: 1, speed: -2.5, deg: 0 }]).turns   // = 2
S.wheelClosure(96, 36, 5).fold   // = 8
```

## 63. Round-Earth coordinates

```js
const W = require('./pages/mount-baker-drone/world.js');
const p = W.toMap(W.toXYZ(120000, -80000, 3286));       // meters east, meters south, height
p.x   // = 120000
p.alt   // = 3286
```

## 81. Moist air over any ground

```js
const MoistAir = require('./moist-air/moist-air.js');
const a = new MoistAir({
  nx: 128, nz: 56, dx: 1000, dz: 250,                      // cells, and their size in meters
  ground: x => 1000 / (1 + ((x - 50000) / 6000) ** 2),     // a 1 km mountain; an array of heights works too
  air: MoistAir.standardAir({ T: 288.15, RH: 0.8 }), wind: 12,
  sponge: { side: 15000, top: 4000, time: 100 }            // edges that let waves out
});
a.run(3600);                                               // one hour. a.fields() has T, p, vapor, cloud and wind
const b = a.budget();
Math.abs(b.waterError / b.water) < 1e-12   // = true
Math.abs(b.energyError / b.energy) < 1e-12   // = true
// 432 m is where this air must start to condense (82); a cell is 250 m high
Math.abs(a.cloudBase() - 432) < 250   // = true
```

## 82. Moist air at one point

```js
const { Thermo } = require('./moist-air/moist-air.js'), t = new Thermo();
// cloud base in meters: temperature in K, pressure in Pa, humidity
t.lcl(288.15, 101325, 0.8)   // = 432, within 1%
t.solve(t.h(283, 0.012, 0.002), 0.012, 90000);   // from heat, total water and pressure, back to:
const { T, ql } = t;                             // temperature and cloud water
t.h(T, 0.012, ql)   // = t.h(283, 0.012, 0.002)
// the air holds exactly what it can hold
0.012 - ql   // = t.qsat(T, 90000, 0.012)
```

## 83. Thin plates and stiff drumheads

```js
const W = require('./wave25/plate.js');
const P = W.finish(W.plateModes({ a: 1, b: 1 }, { nu: 0.3, kmax: 12 }));   // a square with free edges; { r: 1 } is a round one
// Leissa and Narita
4 * Math.sqrt(P.modes.filter(m => m.w2 > 0)[0].w2)   // = 13.468, within 0.2%
4 * Math.sqrt(P.modes.filter(m => m.w2 > 0)[5].w2)   // = 61.111, within 0.2%
const S = W.PlateSim(P, Float64Array.of(0, 0));                            // watch the middle
S.add(S.shape((x, y) => Math.exp(-(x * x + y * y) / 0.08))); const e = S.energy();
S.advance(1);                                                              // any time, in one jump
S.energy() / e   // = 1
```

## 84. Shaken plate and Chladni patterns

```js
const W = require('./wave25/plate.js'); require('./wave25/chladni.js');
const plate = W.PLATES.round, metal = W.MATERIALS.aluminum, P = W.finish(W.plateModes(plate.shape, { nu: metal.nu, kmax: 30 }));
const d = W.Driven(P, plate, metal, { size: 0.24, h: 0.001, eta: 0.02, force: 0.25, at: [0.3, 0.2] });   // SI units; "at" is the shaker
const D = metal.E * 1e-9 / 12 / (1 - metal.nu ** 2), byHand = 5.196 * Math.sqrt(D / metal.rho / 0.001) / 0.12 ** 2 / (2 * Math.PI);
// lowest frequency in Hz
d.hz.find(v => v > 0)   // = byHand, within 0.2%
// the first peak when you sweep
d.peaks(d.curve())[0].f   // = byHand, within 0.5%
```

## 85. Heat and Klein-Gordon on any surface

```js
for (const f of ['exact', 'surface', 'shapes', 'harmonics']) require('./wave25/' + f + '.js');
const W = require('./wave25/equations.js'), mesh = W.SURFACES.sphere.make();
const s = W.EquationSim(mesh), z = Float64Array.from({ length: s.n }, (_, i) => mesh.pos[3 * i + 2]);
const size = v => { let a = 0, b = 0; for (let i = 0; i < s.n; i++) { a += s.mass[i] * v[i] * z[i]; b += s.mass[i] * z[i] * z[i]; } return a / b; };
s.u.set(z); while (s.time < 0.5) s.heat();                    // warm on top, cold below
size(s.u)   // = Math.exp(-2 * s.time), within 0.2%
const k = W.EquationSim(mesh); k.mu2 = 4; k.damp = 0; k.add(new Float64Array(k.n).fill(1));   // Klein-Gordon, m / c = 2
for (let i = 0; i < 50; i++) k.step();
k.u[0]   // = Math.cos(2 * k.time), within 1%
```

## 86. Sound from standing waves

```js
const Box = require('./wavesound/physics.js'), makeSound = require('./wavesound/engine.js');
const b = Box(1.5), rate = 48000, e = makeSound(rate, b.N), on = Float64Array.from({ length: b.N }, (_, k) => k ? 0 : 1);
// the second note of a 3 by 2 box
b.freqs(440)[1] / 440   // = Math.sqrt((4 / 2.25 + 1) / (1 / 2.25 + 1))
e.msg({ set: { vol: 1, run: 1, drum: 1 }, freqs: b.freqs(440), rates: b.rates(2, 0.3), left: on, right: on, kick: on });
let x = []; for (let i = 0; i < 100; i++) { const L = new Float32Array(480); e.render(L, new Float32Array(480)); x.push(...L); }   // 1 second
x = x.slice(rate / 4); let up = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) up++;
up / (x.length / rate)   // = 440, within 0.5%
```

## 87. Quadcopter that really flies

```js
const DroneEngine = require('./drone/drone-engine.js');
const d = new DroneEngine({ at: [0, 60, 0], world: { ground: (x, z) => 0, gravity: 9.80665, air: 1.225, wind: () => [4, 0, 0] } });   // x east, y up, z south
d.setMode('real');                                   // four rotors, weight, drag and wind move it
for (let i = 0; i < 600; i++) d.step(1 / 60);        // 10 s with hands off
// it leans into the wind and holds its place
Math.hypot(...d.velocity) < 0.05   // = true
// top speed in km/h. Its builders measured 131, still speeding up
d.topSpeed(1.225, 9.80665) * 3.6   // = 131, within 10%
```

## 88. Exact places and a camera for any scale

```js
const DroneEngine = require('./drone/drone-engine.js'), { PC, Place } = DroneEngine;
const star = new Place(1.2 * PC, 0.3 * PC, -0.8 * PC), pebble = star.clone().add([3, 0, 0]);   // meters
// two things 3 m apart, 1.5 parsecs away
pebble.sub(star)[0]   // = 3
const d = new DroneEngine({ size: 1.7, world: {} }); d.flyTo(star, { stand: 10 }); while (d.trip) d.step(1 / 60);
d.where.distance(star)   // = 10
```

## 68. Lift an exact amount, shape it and drop it

```js
const Sim = require('./pages/lift-mount-baker/sim.js'), Lift = require('./pages/lift-mount-baker/lift.js');
const nx = 80, N = nx * nx, t = { nx, ny: nx, dx: 75, z: new Float32Array(N), body: new Uint8Array(N), levels: [0] };
for (let i = 0; i < N; i++) t.z[i] = 200 + 5 * Math.hypot(i % nx - 40, (i / nx | 0) - 40);   // a bowl
const s = new Sim(t); for (let c = 0; c < s.nx * s.ny; c++) if (s.z[c] < 230) s.rain(c, 230 - s.z[c]);
// 2 million m3, skimmed from a round patch 1,500 m wide, made into a ball, let go 200 m up
const V = 2e6, at = { kind: 'round', x: 3600, z: 3000, w: 1500 };
const cells = Lift.cells(at, s.dx, s.nx, s.ny), m0 = s.onMap() + s.left, got = s.lift(cells, Lift.water(s, cells, V));
got.volume   // = V
const ball = Lift.columns('ball', V, 1, 3000, 3000, s.dx, s.nx, s.ny);   // meters of water over each cell
ball.size.w   // = Math.cbrt(6 * V / Math.PI)
s.release({ cells: ball.cells, d: ball.d, gap: ball.foot.map(f => 200 + f), out: ball.out }); for (let i = 0; i < 400 && s.falling; i++) s.step(0.1);
s.onMap() + s.left   // = m0
```

## 89. Hand any land to any sim

```js
const Handoff = require('./ecosystem-v3-land/handoff.js'), { Router } = require('./engine/land/mountain.js');
// your own height map, or a live mountain engine, or a saved one. Meters, row by row from the north-west
const nx = 50, ny = 40, z = Float32Array.from({ length: nx * ny }, (_, i) => 100 - (i / nx | 0) + 0.5 * Math.abs(i % nx - 25));   // a valley that falls south, 1 m each 100 m
z[20 * nx + 25] = 60;                                   // and a hole in its floor
const land = Handoff.land({ nx, ny, cell: 100, z }, { Router, rain: 0.8, temp: 15 });   // rain in m a year, warmth in C at sea level
const hole = 20 * nx + 25;
// the hole fills to its lowest way out, the next point down the valley
land.level[hole]   // = 79
// all rain leaves the map
land.order.filter(i => land.to[i] === i).reduce((s, i) => s + land.flow[i], 0)   // = nx * ny * 100 * 100 * 0.8, within 0.001%
// a finer window of it: 800 by 500 m in cells of 5 m, with one extra cell all round
const piece = Handoff.piece(land, { x: 2100, y: 1700, width: 800, height: 500, cell: 5 });
piece.ground.length   // = 162 * 102
let leak = 0; for (let c = 162; c < 162 * 101; c++) if (piece.body[c] >= 0) for (const d of [-1, 1, -162, 162]) if (piece.body[c + d] < 0 && piece.ground[c + d] < piece.level[c] - 0.011) leak++;
leak   // = 0
```

## 90. Rivers and lakes from day to day

```js
const Handoff = require('./ecosystem-v3-land/handoff.js'), DayWater = require('./ecosystem-v3-land/daywater.js'), { Router } = require('./engine/land/mountain.js');
// The level of a lake from its water: a round hollow like a cone, 1 m deep for each 10 m
const bed = [], area = []; for (let y = -50; y < 50; y++) for (let x = -50; x < 50; x++) { bed.push(Math.hypot(x + .5, y + .5) * 0.5); area.push(25); }
const floor = new DayWater.Floor(bed, area), full = Math.PI * 200 ** 2 * 20 / 3;   // 20 m of water in it
floor.volume(20)   // = full, within 0.1%
floor.level(floor.volume(20))   // = 20
// Rain on a valley, day by day. The laws here are the simplest: 150 mm of soil, nothing dries, no snow
const nx = 50, ny = 50, z = Float32Array.from({ length: nx * ny }, (_, i) => 200 - 2 * (i / nx | 0) + Math.abs(i % nx - 25));
const land = Handoff.land({ nx, ny, cell: 100, z }, { Router, rain: 1 }), piece = Handoff.piece(land, { x: 2100, y: 2000, width: 800, height: 500, cell: 5 });
const d = new DayWater(land, piece, { Router, evaporation: () => 0, bucket: 150, snowFull: 50, MELT: 3, BUCKET_DRY: 0.5, ALB_LAND: 0.2, ALB_SNOW: 0.6 }), N = piece.nx * piece.ny, water = new Float64Array(N).fill(150);
const held = () => water.reduce((a, b) => a + b, 0) / 40 + d.held(), h0 = held(); let fell = 0;   // m3; 1 mm on a cell is 1 / 40 m3
for (let day = 0; day < 400; day++) { for (let i = 0; i < N; i++) water[i] += 1000 / 365; fell += N * 1000 / 365 / 40; d.day(water, { T: 10, sun: 0, wet: 1 }); }
// no water lost or made
h0 + fell + d.books.rain - d.books.out   // = held()
// the river at the bottom of the window carries all the rain that fell above it, m3 a day
const below = 24 * nx + 25; let above = 0; for (let i = 0; i < nx * ny; i++) { let k = i; while (land.to[k] !== k && k !== below) k = land.to[k]; if (k === below) above++; }
Math.max(...d.flow)   // = above * 100 * 100 / 365, within 5%
```

## 91. Animals on real land

```js
const Handoff = require('./ecosystem-v3-land/handoff.js'), Visit = require('./ecosystem-v3-land/visit.js'), Eco = require('./ecosystem-v3-land/eco/world-land.js'), { Router } = require('./engine/land/mountain.js');
// two hills with 10 m of sea between them
const nx = 60, ny = 60, z = Float32Array.from({ length: nx * ny }, (_, i) => Math.min(20, 10 * Math.abs(i % nx - 30) - 10)), land = Handoff.land({ nx, ny, cell: 100, z }, { Router, rain: 0.8, temp: 12 });
const v = new Visit(land, { x: 2600, y: 2600, seed: 2, Eco, Router });   // 800 by 500 m in cells of 5 m
v.herd(Eco.PLAIN, 20, 10, 50, 'west'); v.herd(Eco.PLAIN, 20, 150, 50, 'east');   // places in cells
// nobody sees, meets or reaches the other shore
v.cutOff(0, 20)   // = true
const side = i => v.w.a.x[i] < 80, was = new Map(); for (let i = 0; i < v.w.n; i++) was.set(v.w.a.id[i], side(i));
for (let k = 0; k < 60; k++) v.day();
let crossed = 0; for (let i = 0; i < v.w.n; i++) if (was.has(v.w.a.id[i]) && was.get(v.w.a.id[i]) !== side(i)) crossed++;
crossed   // = 0
Math.abs(v.water().gap) < 1e-11   // = true
```

## 92. One small cell in water

```js
const C = require('./cells/physics.js');               // micrometers, seconds; amounts in picograms
// sinking: Stokes' law for a ball 5 um in radius, 20 kg/m3 heavier than water at 20 C
const eta = C.viscosity(293.15), V = 4 / 3 * Math.PI * 125;
C.speed(eta, 5, C.weight(V))   // = 2 / 9 * 20 * 9.81 * 25e-12 / eta * 1e6
// food by diffusion alone, when its pumps are never the limit: 4 pi D r C
C.uptake(1e-7, 4 * Math.PI * 600 * 5, 1e6, 1e-7)   // = 4 * Math.PI * 600 * 5 * 1e-7, within 0.01%
// a long or flat cell against a ball of the same volume: [surface, food reaching it, drag lengthwise]
const p = 6, b = Math.cbrt(1 / p), a = p * b, e = Math.sqrt(1 - b * b / a / a), rod = C.exactForm(p, 1);
rod[1]   // = 2 * a * e / Math.log((1 + e) / (1 - e))
rod[0]   // = (b * b + a * b * Math.asin(e) / e) / 2
```

## 93. Genes as rules

```js
const G = require('./cells/genome.js'), { Random } = require('./cells/random.js');
// a gene is one rule: when I sense S, do A, this strongly. [sense, action, weight, threshold, slope]
const genes = new Float64Array([G.S.light, G.A.catch, 0.8, 0.5, 10, G.S.touch, G.A.swim, 0.5, 0, 0]), out = new Float64Array(G.NA), turn = new Float64Array(G.NS);
const sensed = new Float64Array(G.NS); sensed[G.S.light] = 1; G.express(genes, sensed, out, turn);
out[G.A.catch]   // = 0.8 / (1 + Math.exp(-5))
out[G.A.swim]   // = 0.25
// copies with chance: how many of 100,000 stay the same
const rnd = Random(1), all = Object.values(G.RATES).reduce((s, v) => s + v); let same = 0; for (let i = 0; i < 100000; i++) if (!G.mutate(genes, rnd).made) same++;
same / 100000   // = (1 - all) ** 2, within 0.3%
```

## 94. Light in a cloud

```js
const C = require('./pages/light-simulator/cloud-light.js');
const drops = C.droplets({ re: 10, all: false });       // water droplets 10 um in radius, Mie's exact solution (at 1 of 16 wavelengths here, to save time)
// a flat, even cloud solved bounce for bounce, at every thickness on the way
const like = c => { const u = C.angleSpot(Math.acos(Math.max(-1, Math.min(1, c)))), j = Math.min(u | 0, C.NA - 2), f = u - j; return drops.broad[j * 16 + 7] * (1 - f) + drops.broad[(j + 1) * 16 + 7] * f; };
const s = C.slab(like, 1, [1], { doublings: 27 }), thick = s.stages[27], sun = s.at(0);   // sun: straight above
// no light lost
s.reflected(thick, sun) + s.through(thick, sun)   // = 1, within 0.2%
// a thick cloud lets through what diffusion theory says: 4 / 3 over (its depth + 1.42)
s.evenT(thick)   // = 4 / 3 / (thick.tau * (1 - drops.gBroad) + 1.42), within 1%
// single light paths by chance through the same cloud agree
const stage = s.stages[24], tau = stage.tau, rnd = C.random(1), f = C.makeField({ nx: 8, ny: 8, nz: 8, d: 50, y0: 0, water: new Uint8Array(512).fill(255), unit: tau / 400 / C.extinction(1, drops) / 255, flat: true });
let up = 0; for (let i = 0; i < 20000; i++) if (C.follow(f, drops, [0, 400, 0], [0, -1, 0], rnd, { cum: drops.cumBroad }).out === 'top') up++;
up / 20000   // = s.reflected(stage, sun), within 3%
```

## 95. What a real drum or plate sounds like

```js
const W = require('./wave25/exact.js'); for (const f of ['wave25/surface', 'wave25/shapes', 'wave25/harmonics', 'wave25/plate', 'wave25/equations', 'wave25/chladni', 'wave26/voice']) require('./' + f + '.js');   // in this order
const drum = W.finish(W.plateModes({ r: 1 }, { held: true, T: 1, D: 0, kmax: 12 })), V = W.finish(W.flatModes(drum)), R = 0.15;   // a drumhead 30 cm wide
const skin = W.realObject('waves', R, {}), h = W.finish(W.hear(V, skin, V.k.map(k => k * Math.sqrt(W.SKIN.at))));
// without air its lowest note is 2.405 / (2 pi R) times the wave speed in the skin
const dry = 2.404826 / R * Math.sqrt(W.SKIN.T / W.SKIN.rhoh);
skin.speed * V.k[0] * Math.sqrt(W.SKIN.at)   // = dry, within 0.01%
// the air it has to move makes it about 30% lower
h.w[0] / dry > 0.6 && h.w[0] / dry < 0.8   // = true
// a stiff disc in a wall, for slow sound: resistance (k a)^2 / 2, and the weight of 8 / (3 pi) radii of air
const disc = Float32Array.from({ length: 300 }, (_, i) => { const q = Math.max(1e-6, i * 0.3); return 2 * (W.bessels(1, q)[1] / q) ** 2; }), [r, m] = W.airLoad(disc, 0.1);
r * 0.1   // = 0.1 ** 2 / 2, within 1%
m   // = 8 / (3 * Math.PI), within 1%
```
