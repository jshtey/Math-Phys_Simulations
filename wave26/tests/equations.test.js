// The equations as waves. The pass rules were set before the first run.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), { W, V2, solve, off, old, here } = require('./load.js');
const points = mesh => Float64Array.from({ length: 2 * mesh.n }, (_, i) => mesh.pos[3 * (i >> 1) + i % 2]), dent = (x0, y0, s) => (x, y) => Math.exp(-((x - x0) ** 2 + (y - y0) ** 2) / (2 * s * s));

test('the files taken from V2 are V2’s, and the membrane gives the same numbers as V2 to the last bit', t => {
  for (const f of ['exact', 'surface', 'shapes', 'harmonics', 'draw', 'brush']) assert.equal(fs.readFileSync(`${here}/${f}.js`, 'utf8'), fs.readFileSync(`${old}/${f}.js`, 'utf8'), f);
  for (const k of ['torus', 'sheet', 'drum', 'sphere', 'hills']) { const o = V2.SURFACES[k], mesh = o.make ? o.make() : V2.equationMesh(o.equation), a = V2.SurfaceSim(mesh), b = W.EquationSim(mesh); a.damp = b.damp = 0.3; const p = mesh.pos.slice(300, 303), f = a.dent(p, 0.09, 1.6); a.add(f); b.add(f); for (let i = 0; i < 300; i++) { a.step(); b.step(); } assert.deepEqual(Array.from(b.u), Array.from(a.u), k); }
  t.diagnostic('five surfaces, 300 steps each');
});
test('plate waves: a packet on a free plate follows w = k^2 sqrt(D / rho h) exactly: within 1% of its height, and its turning rate grows as k^2, within 2%', t => {
  // Before the packet reaches an edge its middle must follow the answer for an endless plate, here in closed form.
  // Packets this wide lose nothing to the modes' cutoff or to the shift and tilt that a free plate leaves out.
  const D = 0.0016, beta = Math.sqrt(D), S = W.PlateSim(solve({ a: 1, b: 1 }, { nu: 0.3, D, kmax: 45 }), Float64Array.of(0, 0)), s = 0.2, h = [0], rate = []; let worst = 0;
  for (const k of [14, 18, 23, 28]) {
    S.reset(); S.add(S.shape((x, y) => dent(0, 0, s)(x, y) * Math.cos(k * x))); const T = Math.min(6.4 / (beta * k * k), 0.35 / (2 * beta * k)), n = 400; 
    // How fast it starts to turn: u = 1 - w^2 t^2 / 2 at first, where w^2 is the mean over the packet's waves. Their mean k^4 is known from its shape.
    { const e = 0.05 / (beta * k * k), from = S.heights(h)[0]; S.advance(e); rate.push([Math.log(k ** 4 + 8 * k * k / s ** 2 + 8 / s ** 4) / 4, Math.log(2 * (1 - S.heights(h)[0] / from) / (e * e)) / 2]); S.advance(-e); }
    for (let i = 1; i <= n; i++) { S.advance(T / n); const u = S.heights(h)[0], time = i * T / n, tau = 2 * beta * time / s ** 2, q = 1 + tau * tau, w = beta * k * k * time; worst = Math.max(worst, Math.abs(u - Math.exp(-w * tau / q) * (Math.cos(w / q) - tau * Math.sin(w / q)) / q)); }
  }
  const mean = d => rate.reduce((v, p) => v + p[d], 0) / 4, a = mean(0), b = mean(1), slope = rate.reduce((v, p) => v + (p[0] - a) * (p[1] - b), 0) / rate.reduce((v, p) => v + (p[0] - a) ** 2, 0);
  t.diagnostic(`largest miss ${worst.toFixed(4)} of a height of 1; measured rate grows as k^${slope.toFixed(3)} from k = 14 to 28`); assert.ok(worst < 0.01 && Math.abs(slope - 2) < 0.04);
});
test('stiff drumhead: the membrane as D goes to 0', t => {
  const exact = []; for (let m = 0; m < 9; m++) for (let n = 1; n < 5; n++) exact.push(W.besselZero(m, n)); exact.sort((a, b) => a - b); const miss = D => { const w = solve({ r: 1 }, { held: true, T: 1, D, kmax: 14 }).modes.filter(m => !m.twin).slice(0, 12).map(m => Math.sqrt(m.w2)); return Math.max(...w.map((v, i) => off(v, exact[i]))); }, e = [1e-2, 1e-3, 1e-4, 1e-6, 0].map(miss);
  t.diagnostic(`12 frequencies off from Bessel’s zeros by ${e.map(v => v.toExponential(1)).join(', ')} at D/T = 1e-2, 1e-3, 1e-4, 1e-6, 0`); for (let i = 1; i < 5; i++) assert.ok(e[i] < e[i - 1]); assert.ok(e[3] < 1e-4 && e[4] < 1e-8);
});
test('stiff drumhead: the held plate as T goes to 0', t => {
  const get = T => solve({ r: 1 }, { held: true, T, D: 1, kmax: 14 }).modes.filter(m => !m.twin).slice(0, 12).map(m => Math.sqrt(m.w2)), plate = get(0), e = [1, 1e-1, 1e-2, 1e-4].map(T => Math.max(...get(T).map((v, i) => off(v, plate[i]))));
  t.diagnostic(`12 frequencies off by ${e.map(v => v.toExponential(1)).join(', ')} at T/D = 1, 0.1, 0.01, 1e-4`); for (let i = 1; i < 4; i++) assert.ok(e[i] < e[i - 1]); assert.ok(e[3] < 1e-4);
});
test('with D = 0 the sum of modes and V2’s triangles make the same waves on the drum: within 6%, V2’s own accuracy', t => {
  const mesh = V2.discMesh(V2.MESH.rings), a = V2.SurfaceSim(mesh), S = W.PlateSim(solve({ r: 1 }, { held: true, T: 1, D: 0, kmax: 45 }), points(mesh)), f = dent(0.3, 0.1, 0.0875), g = Float64Array.from({ length: mesh.n }, (_, i) => f(mesh.pos[3 * i], mesh.pos[3 * i + 1])); a.add(g); S.add(S.shape(f)); const steps = Math.round(1.5 / a.dt); for (let i = 0; i < steps; i++) a.step(); S.advance(steps * a.dt); const u = S.heights(new Float64Array(mesh.n)); let e = 0, all = 0; for (let i = 0; i < mesh.n; i++) { e += mesh.fixed[i] ? 0 : a.mass[i] * (u[i] - a.u[i]) ** 2; all += a.mass[i] * a.u[i] ** 2; }
  t.diagnostic(`differ by ${(100 * Math.sqrt(e / all)).toFixed(2)}% after 1.5 radii`); assert.ok(Math.sqrt(e / all) < 0.06);
});
test('energy: constant with no damping or drive, falls with damping and heat', t => {
  const mesh = W.squareMesh(), out = [];
  for (const [name, opt] of [['free plate', { D: 0.0016, kmax: 40 }], ['stiff drumhead', { held: true, T: 0.64, D: 0.0016, kmax: 40 }]]) { const S = W.PlateSim(solve({ a: Math.SQRT1_2, b: Math.SQRT1_2 }, opt), points(mesh)); S.add(S.shape(dent(0.2, 0.1, 0.09))); const e = S.energy(); let worst = 0; for (let i = 0; i < 3600; i++) { S.advance(1 / 60); worst = Math.max(worst, off(S.energy(), e)); } out.push(`${name} ${worst.toExponential(1)}`); assert.ok(worst < 1e-9); S.damp = 0.24; S.advance(5); assert.ok(S.energy() < 0.15 * e); }
  const s = W.EquationSim(W.discMesh(40)); s.mu2 = 36 / 0.64; s.add(s.dent([0.2, 0, 0], 0.1, 1)); const e = s.energy(); let worst = 0; for (let i = 0; i < 3000; i++) { s.step(); worst = Math.max(worst, off(s.energy(), e)); } out.push(`Klein-Gordon ${worst.toExponential(1)}`); assert.ok(worst < 1e-9); t.diagnostic('largest change: ' + out.join(', '));
});
test('damping: one mode fades as exp(-gamma t), within 1e-9 of the exact damped swing', () => {
  const P = solve({ r: 1 }, { D: 0.0016, kmax: 12 }), S = W.PlateSim(P, Float64Array.of(0, 0)), j = 9, w = Math.sqrt(P.modes[j].w2 - 0.25); S.q[j] = 1; S.damp = 0.5; for (let i = 0; i < 100; i++) S.advance(0.03); assert.ok(Math.abs(S.q[j] - Math.exp(-1.5) * (Math.cos(3 * w) + 0.5 / w * Math.sin(3 * w))) < 1e-9);
});
test('Klein-Gordon: a drum harmonic turns at sqrt(k^2 + mu^2); heat: it fades as exp(-k^2 t): both within 0.5%; steady at every slider setting', t => {
  const mesh = W.discMesh(40), s = W.EquationSim(mesh), k = W.besselZero(0, 2), f = Float64Array.from({ length: mesh.n }, (_, i) => W.besselJ(0, k * Math.hypot(mesh.pos[3 * i], mesh.pos[3 * i + 1]))); s.mu2 = 40; s.add(f); let q = 1, n = 0; const e = s.dot(f, f); while (n < 1e5) { const p = s.dot(s.u, f) / e; if (p < 0) { n += p / (q - p); break; } q = p; s.step(); n++; }
  const w = Math.PI / 2 / (n * s.dt), want = Math.sqrt(k * k + 40); s.mu2 = 0; s.reset(); s.u.set(f); while (s.time < 0.05) s.heat(); const fade = s.dot(s.u, f) / e, exact = Math.exp(-k * k * s.time); t.diagnostic(`turns at ${w.toFixed(3)}, exact ${want.toFixed(3)}; fades to ${fade.toFixed(4)}, exact ${exact.toFixed(4)}`); assert.ok(off(w, want) < 5e-3 && off(fade, exact) < 5e-3);
  for (const [k, o] of Object.entries(W.SURFACES)) { const m = o.make ? o.make() : W.equationMesh(o.equation), s = W.EquationSim(m); const most = Math.sqrt(4 / s.dt ** 2 - s.top); assert.ok(most > W.MOST_PULL, `${k}: ${most}`); }
});
