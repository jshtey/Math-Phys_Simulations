/* What a surface sounds like. Three steps, all from laws:
     1. a real object: a size, and a skin's weight and tension or a metal and a thickness. That fixes every frequency.
     2. how each mode fades: losses in the material, and the sound it sends out.
     3. the pressure at two ears, summed over the moving surface (Rayleigh's integral on flat shapes).
   Inside the page lengths count in units of the object's reach R, and heights in units of LIFT. Here everything is in SI. */
(function (root) {
  'use strict';
  const W2 = root.W2, AIR = { rho: 1.2, c: 344 };   // as in hal-04102160, table 1
  // The skin. Weight, tension and inner loss: a tabla's, hal-04102160. Thickness and E: a plastic banjo head, arXiv:2104.06616. nu: arXiv:1601.00575.
  const SKIN = { rhoh: 0.245, T: 1822, loss: 0.6e-6, h: 0.007 * 0.0254, E: 5.3, nu: 0.4, at: 0.64 };   // at: where the page's c^2 or T gives that tension
  // Heat properties (Wikipedia's tables): expansion 1/K, conductivity W/(m K), heat capacity J/(kg K). Brass's capacity is that of copper and zinc, which agree.
  const HEAT = { aluminum: { a: 23.1e-6, k: 237, cp: 897 }, brass: { a: 19e-6, k: 117, cp: 386 }, steel: { a: 12e-6, k: 40, cp: 466 } };
  const INNER = 0.00037, WARM = 295;                 // the loss factor left in an aluminum plate once heat is taken off, measured: hal-01024479
  const LIFT = { skin: 1e-3, plate: 5e-5 };          // a pull of 1 is 1 mm on a skin and 1/20 mm on a metal plate. A choice.
  const EARS = [[0.35 - 0.0875, -0.5, 0.792], [0.35 + 0.0875, -0.5, 0.792]];   // in meters from the middle: one meter away, 17.5 cm apart, off to one side. A choice.
  const LOW = 20, HIGH = 20000, STIFF1 = 1.6e-3;

  /* eq: the equation; R: reach in m; set: { stiff (thousandths), metal, E (GPa), muffle }
     speed: real seconds in which the picture's second passes, upside down: w_real = speed * w_page. */
  function realObject(eq, R, set) {
    if (eq === 'plate') {
      const M = W2.MATERIALS[set.metal], h = 1e-3 * Math.sqrt(set.stiff / 1.6), D1 = M.E * 1e-9 / (12 * (1 - M.nu ** 2));   // the slider D is the thickness: 1.6 is 1 mm
      return { plate: true, R, h, rhoh: M.rho * h, speed: Math.sqrt(D1 / (M.rho * 1e-3) / STIFF1) / (R * R), lift: LIFT.plate, metal: set.metal };
    }
    return { R, h: SKIN.h, rhoh: SKIN.rhoh, speed: Math.sqrt(SKIN.T / SKIN.at / SKIN.rhoh) / R, unit: SKIN.T / SKIN.at, lift: LIFT.skin };   // unit: real tension for 1 of the page's
  }
  // Extra tension per (integral of |grad u|^2), u in meters: Berger's uniform tension. area in the page's units.
  const stretch = (E, area, R) => E * 1e9 * SKIN.h / (2 * (1 - SKIN.nu ** 2) * area * R * R);
  // Heat flowing between the squeezed and the stretched side of a bending plate: Zener's formula.
  function zener(metal, h, w) { const M = W2.MATERIALS[metal], q = HEAT[metal], cv = M.rho * q.cp, t = h * h * cv / (Math.PI ** 2 * q.k), x = w * t; return M.E * q.a ** 2 * WARM / cv * x / (1 + x * x); }
  const inner = (o, w) => o.plate ? w / 2 * (INNER + zener(o.metal, o.h, w)) : SKIN.loss * w * w / 2;

  /* ---- the air's push on a mode of a flat shape that sits in a wide wall ----
     By wavenumber q, the pressure on a plane moving at speed v is rho w v / sqrt(k^2 - q^2), k = w / c. So a mode with
     spectrum F needs |F|^2 summed over all directions: G(q) = integral of |F|^2 over the angle, divided by 4 pi^2. */
  const STEP = 0.3, ROWS = 300;
  function bessels(N, x) {   // J_0..J_N by downward recurrence
    const J = new Float64Array(N + 1); if (x < 1e-12) { J[0] = 1; return J; }
    const top = 2 * Math.ceil((Math.max(N, x) + 15 + 3 * Math.sqrt(Math.max(N, x))) / 2); let a = 0, b = 1e-280, sum = 0;
    for (let n = top; n > 0; n--) { const c = 2 * n / x * b - a; a = b; b = c; if (n - 1 <= N) J[n - 1] = b; if ((n - 1) % 2 === 0) sum += n - 1 ? 2 * b : b; if (Math.abs(b) > 1e200) { a /= 1e200; b /= 1e200; sum /= 1e200; for (let i = n - 1; i <= N; i++) J[i] /= 1e200; } }
    for (let n = 0; n <= N; n++) J[n] /= sum; return J;
  }
  function sphericals(N, x) {   // j_0..j_N likewise
    const j = new Float64Array(N + 1); x = Math.abs(x); if (x < 1e-9) { j[0] = 1; return j; }
    const top = Math.ceil(Math.max(N, x) + 15 + 3 * Math.sqrt(Math.max(N, x))); let a = 0, b = 1e-280;
    for (let n = top; n > 0; n--) { const c = (2 * n + 1) / x * b - a; a = b; b = c; if (n - 1 <= N) j[n - 1] = b; if (Math.abs(b) > 1e200) { a /= 1e200; b /= 1e200; for (let i = n - 1; i <= N; i++) j[i] /= 1e200; } }
    const j0 = Math.sin(x) / x, j1 = Math.sin(x) / (x * x) - Math.cos(x) / x, s = Math.abs(j0) > Math.abs(j1) || N < 1 ? j0 / b : j1 / a; for (let n = 0; n <= N; n++) j[n] *= s; return j;
  }
  function* spectra(P) {
    const { basis, shape, modes, held } = P, out = [];
    if (shape.r) {   // the transform of a Zernike function is a Bessel function: J_(m+2k+1)(q) / q
      const top = Math.max(...basis.rows.map((r, m) => m + 2 * r.K)), J = Array.from({ length: ROWS }, (_, i) => bessels(top, Math.max(1e-6, i * STEP)));
      for (const { m, vec } of modes) { const g = new Float32Array(ROWS); for (let i = 0; i < ROWS; i++) { const q = Math.max(1e-6, i * STEP); let s = 0; for (let k = 0; k < vec.length; k++) s += vec[k] * Math.sqrt(2 * (2 * k + m + 1)) * (k % 2 ? -1 : 1) * J[i][m + 2 * k + 1] / q; g[i] = s * s; } out.push(g); if (out.length % 40 === 0) yield; }
      return out;
    }
    const { a, b } = shape, { mx, my } = basis, A = W2.gauss(14), n = A.x.length, X = [], Y = [];
    // One factor along each side. Legendre: 2 i^n j_n. A held sine: its parts at n and -n.
    const line = (N, L, q) => held ? Float64Array.from({ length: N }, (_, i) => { const p = (i + 1) * Math.PI / 2, x = q * L, d = p * p - x * x, even = i % 2; return Math.sqrt(L) * (Math.abs(d) < 1e-6 ? 1 : 2 * p * (even ? Math.sin(x) : Math.cos(x)) / d) * (i % 4 > 1 ? -1 : 1); })
      : sphericals(N - 1, q * L).map((v, i) => 2 * v * Math.sqrt(i + 0.5) * Math.sqrt(L) * (i % 4 > 1 ? -1 : 1));
    for (let i = 0; i < ROWS; i++) for (let t = 0; t < n; t++) { const w = Math.PI / 4 * (A.x[t] + 1), q = i * STEP; X.push(line(mx, a, q * Math.cos(w))); Y.push(line(my, b, q * Math.sin(w))); } yield;
    const xs = Float64Array.from({ length: X.length * mx }, (_, i) => X[Math.floor(i / mx)][i % mx]), ys = Float64Array.from({ length: Y.length * my }, (_, i) => Y[Math.floor(i / my)][i % my]);
    for (const { ix, vec } of modes) {   // every mode has one parity along each side, so the four quarters are alike and the phases are signs
      const g = new Float32Array(ROWS), K = ix.length, M = Uint16Array.from(ix, p => Math.floor(p / my)), Q = Uint16Array.from(ix, p => p % my);
      for (let i = 0; i < ROWS; i++) { let sum = 0; for (let t = 0; t < n; t++) { const x = (i * n + t) * mx, y = (i * n + t) * my; let s = 0; for (let k = 0; k < K; k++) s += vec[k] * xs[x + M[k]] * ys[y + Q[k]]; sum += A.w[t] * s * s; } g[i] = sum / (4 * Math.PI); }
      out.push(g); if (out.length % 12 === 0) yield;
    }
    return out;
  }
  // Between the rows of the table: the parabola through the three nearest.
  const look = (g, q) => { const x = q / STEP, i = Math.max(1, Math.round(x)), d = x - i; return i > ROWS - 2 ? 0 : g[i] + d * (g[i + 1] - g[i - 1]) / 2 + d * d * (g[i + 1] - 2 * g[i] + g[i - 1]) / 2; };
  // For one side, with k R = kr: [resistance / (rho w R), extra mass / (rho R)], both per unit area.
  function load(g, kr) {
    const n = 60 + Math.ceil(10 * kr); let re = 0, im = 0; for (let i = 0; i < n; i++) { const s = kr * (i + 0.5) / n; re += look(g, Math.sqrt(kr * kr - s * s)); } re *= kr / n;
    const top = STEP * ROWS, m = 600, h = top / m; for (let i = 0; i < m; i++) { const s = h * (i + 0.5); im += look(g, Math.hypot(kr, s)); } return [Math.max(0, re), im * h];
  }

  /* ---- a surface's modes, ready to be heard ----
     k: wavenumbers. points: xyz of the pieces that push the air, and moved[j]: how much area times height each moves in mode j. */
  function* flatModes(P) {
    const { shape, modes } = P, list = modes.map((m, j) => j).filter(j => modes[j].k > 0 && modes[j].w2 > 0), pts = [], w = [];
    if (shape.r) { const g = W2.gauss(30), A = 100; for (let i = 0; i < 30; i++) { const r = (g.x[i] + 1) / 2; for (let j = 0; j < A; j++) { const t = 2 * Math.PI * (j + 0.5) / A; pts.push(r * Math.cos(t), r * Math.sin(t)); w.push(g.w[i] / 2 * r * 2 * Math.PI / A); } } }
    else { const gx = W2.gauss(Math.ceil(34 * shape.a) + 16), gy = W2.gauss(Math.ceil(34 * shape.b) + 16); gy.x.forEach((y, j) => gx.x.forEach((x, i) => { pts.push(shape.a * x, shape.b * y); w.push(shape.a * shape.b * gx.w[i] * gy.w[j]); })); }
    const xy = Float64Array.from(pts), sample = P.basis.sampler(xy), c = new Float64Array(P.basis.size), v = new Float64Array(w.length), moved = []; yield;
    for (const j of list) { const { ix, vec } = modes[j]; for (let i = 0; i < ix.length; i++) c[ix[i]] = vec[i]; sample(c, v); for (let i = 0; i < ix.length; i++) c[ix[i]] = 0; moved.push(Float32Array.from(v, (h, i) => h * w[i])); if (moved.length % 6 === 0) yield; }
    const G = yield* spectra(P), points = new Float32Array(3 * w.length); for (let i = 0; i < w.length; i++) { points[3 * i] = xy[2 * i]; points[3 * i + 1] = xy[2 * i + 1]; }
    return { flat: true, P, list, k: list.map(j => modes[j].k), points, moved, G: list.map(j => G[j]), area: w.reduce((s, x) => s + x, 0) };
  }
  // A curved surface: its calculated harmonics f, made to have integral of f^2 = 1. Points are gathered in small boxes, to have fewer to add up.
  function curvedModes(sim, modes) {
    const { mesh, mass } = sim, box = new Map(), at = new Uint32Array(mesh.n), mid = []; let area = 0;
    for (let i = 0; i < mesh.n; i++) { const p = [0, 1, 2].map(d => mesh.pos[3 * i + d]), key = p.map(v => Math.floor(v / 0.07)).join(); let b = box.get(key); if (b === undefined) { box.set(key, b = mid.length); mid.push([0, 0, 0, 0]); } at[i] = b; p.forEach((v, d) => { mid[b][d] += mass[i] * v; }); mid[b][3] += mass[i]; area += mass[i]; }
    const unit = modes.map(({ f }) => { let s = 0; for (let i = 0; i < mesh.n; i++) s += mass[i] * f[i] ** 2; return 1 / Math.sqrt(s); });
    return { flat: false, sim, modes, unit, k: modes.map(m => m.k), points: Float32Array.from(mid.flatMap(b => b.slice(0, 3).map(v => v / b[3]))), moved: modes.map(({ f }, j) => { const o = new Float32Array(mid.length); for (let i = 0; i < mesh.n; i++) o[at[i]] += mass[i] * f[i] * unit[j]; return o; }), area };
  }
  // The torus and the sphere have quicker answers than their triangles: 80 harmonics each. On the torus a mode is cos or sin (m a) times g(b), and
  // h = sqrt(w) g with w = 1 + r cos b solves -h''/r^2 + (m^2/w^2 + (sqrt w)''/(r^2 sqrt w)) h = k^2 h, here in sines and cosines of b.
  function* quickModes(id, mesh) {
    const n = mesh.n, p = mesh.pos, out = [], count = 80, put = (k, f) => { let t = 0; for (const v of f) t = Math.max(t, Math.abs(v)); out.push({ k, f: f.map(v => v / t) }); };
    if (id === 'sphere') { for (let l = 1; l <= 8; l++) { for (let m = 0; m <= l; m++) for (let s = 0; s < (m ? 2 : 1); s++) { const a = s * Math.PI / (2 * m || 1), c = Math.cos(a), d = Math.sin(a); put(Math.sqrt(l * (l + 1)), Float64Array.from({ length: n }, (_, i) => W2.harmonic(l, m, c * p[3 * i] + d * p[3 * i + 1], c * p[3 * i + 1] - d * p[3 * i], p[3 * i + 2]))); } yield; } return out; }
    if (id !== 'torus') return null; const r = 0.42, N = 18, A = 160, found = [], base = (j, b) => j ? (j % 2 ? Math.cos((j + 1) / 2 * b) : Math.sin(j / 2 * b)) / Math.sqrt(Math.PI) : 1 / Math.sqrt(2 * Math.PI), size = 2 * N + 1;
    for (let m = 0; m <= 16; m++) {
      const S = Array.from({ length: size }, () => new Float64Array(size)); for (let i = 0; i < A; i++) { const b = 2 * Math.PI * i / A, w = 1 + r * Math.cos(b), w1 = -r * Math.sin(b), w2 = -r * Math.cos(b), pot = m * m / (w * w) + (w2 / (2 * w) - w1 * w1 / (4 * w * w)) / (r * r), B = Float64Array.from({ length: size }, (_, j) => base(j, b)); for (let j = 0; j < size; j++) for (let q = 0; q < size; q++) S[j][q] += pot * B[j] * B[q] * 2 * Math.PI / A; }
      for (let j = 1; j < size; j++) S[j][j] += (Math.ceil(j / 2) / r) ** 2; const e = yield* W2.eigen(S); for (let j = 0; j < 12; j++) if (e.value[j] > 1e-6) for (let s = 0; s < (m ? 2 : 1); s++) found.push({ kk: e.value[j], v: e.vec[j], m, s }); yield;
    }
    found.sort((a, b) => a.kk - b.kk); const at = Array.from({ length: n }, (_, i) => { const x = p[3 * i] / mesh.scale, y = p[3 * i + 1] / mesh.scale, z = p[3 * i + 2] / mesh.scale; return [Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y) - 1)]; });
    for (const { kk, v, m, s } of found.slice(0, count)) { const table = Float64Array.from({ length: 721 }, (_, i) => { const b = (i / 720 * 2 - 1) * Math.PI; let g = 0; for (let j = 0; j < size; j++) g += v[j] * base(j, b); return g / Math.sqrt(1 + r * Math.cos(b)); }); put(Math.sqrt(kk) / mesh.scale, Float64Array.from(at, ([a, b]) => { const x = (b / Math.PI + 1) * 360, i = Math.min(719, Math.floor(x)); return (table[i] + (x - i) * (table[i + 1] - table[i])) * (s ? Math.sin(m * a) : Math.cos(m * a)); })); if (out.length % 4 === 0) yield; }
    return out;
  }
  // How much of each mode is in a shape: a formula f(x, y) on a flat one, heights at the corners on a curved one.
  function amounts(V, f) {
    if (V.flat) { const q = V.P.split(V.P.basis.project(f)); return Float64Array.from(V.list, j => q[j]); }
    const { mass } = V.sim; return Float64Array.from(V.modes, (m, j) => { let s = 0; for (let i = 0; i < f.length; i++) s += mass[i] * f[i] * m.f[i]; return s * V.unit[j]; });
  }

  /* ---- how each mode is moving in the picture ----
     gatherer: from heights at the mesh's corners to how much of each mode is in them (the sum of mass * height * mode). It reads two
     pictures at once, as a generator, so that the page can spread the work over several frames. On the drum only modes up to k = FINE are read. */
  const FINE = 32;
  function gatherer(V, sim) {
    const { mass, mesh } = sim, n = mesh.n, pos = mesh.pos;
    if (!V.flat) {
      const F = V.modes.map((m, j) => Float32Array.from(m.f, (f, i) => f * mass[i] * V.unit[j]));
      return function* (p, u) { const P = new Float64Array(F.length), U = new Float64Array(F.length); for (let j = 0; j < F.length; j++) { const f = F[j]; let a = 0, b = 0, c = 0, d = 0, i = 0; for (; i + 1 < n; i += 2) { const s = f[i], t = f[i + 1]; a += s * p[i]; b += s * u[i]; c += t * p[i + 1]; d += t * u[i + 1]; } if (i < n) { a += f[i] * p[i]; b += f[i] * u[i]; } P[j] = a + c; U[j] = b + d; if (j % 6 === 5) yield; } return [P, U]; };
    }
    const { shape, basis, held, modes } = V.P, split = (c, top) => Float64Array.from(V.list, j => { const { ix, vec, k } = modes[j]; if (k > top) return 0; let s = 0; for (let i = 0; i < ix.length; i++) s += c[ix[i]] * vec[i]; return s; });
    if (shape.r) {   // first around each of 300 rings (a corner is shared between the two nearest), then along the radius
      const RINGS = 300, M = Math.min(basis.M, FINE), W = 2 * (M + 1), at = new Uint16Array(n), part = new Float32Array(n), far = new Uint8Array(n), cs = new Float32Array(n * W), unit = m => 1 / Math.sqrt(m ? Math.PI : 2 * Math.PI);
      // Near the middle, modes with many lines across are flat: J_m(k r) is nothing for m well above k r. far: where to stop.
      for (let i = 0; i < n; i++) { const x = pos[3 * i], y = pos[3 * i + 1], r = Math.min(1, Math.hypot(x, y)), t = Math.atan2(y, x); at[i] = Math.min(RINGS - 1, Math.floor(r * RINGS)); part[i] = r * RINGS - at[i]; far[i] = 2 * Math.min(M + 1, Math.ceil(FINE * r) + 9); for (let m = 0; m <= M; m++) { cs[i * W + 2 * m] = Math.cos(m * t) * unit(m) * mass[i]; cs[i * W + 2 * m + 1] = Math.sin(m * t) * unit(m) * mass[i]; } }
      const rows = basis.rows.slice(0, M + 1), R = rows.map((o, m) => { const t = Array.from({ length: RINGS + 1 }, (_, i) => W2.radials(m, o.K - 1, i / RINGS)); return Array.from({ length: o.K }, (_, k) => Float64Array.from(t, r => r[k])); });
      return function* (p, u) {
        const A = new Float64Array((RINGS + 1) * W), B = new Float64Array((RINGS + 1) * W), a = new Float64Array(basis.size), b = new Float64Array(basis.size);
        for (let i = 0; i < n; i++) { const p1 = p[i] * part[i], p0 = p[i] - p1, u1 = u[i] * part[i], u0 = u[i] - u1, g = at[i] * W, q = i * W, end = far[i]; for (let m = 0; m < end; m++) { const c = cs[q + m]; A[g + m] += p0 * c; A[g + W + m] += p1 * c; B[g + m] += u0 * c; B[g + W + m] += u1 * c; } if (i % 1500 === 1499) yield; }
        for (let m = 0; m <= M; m++) { const { K, cos, sin } = rows[m]; for (let k = 0; k < K; k++) { const t = R[m][k]; let ac = 0, as = 0, bc = 0, bs = 0; for (let i = 0, g = 2 * m; i <= RINGS; i++, g += W) { const w = t[i]; ac += w * A[g]; as += w * A[g + 1]; bc += w * B[g]; bs += w * B[g + 1]; } a[cos + k] = ac; b[cos + k] = bc; if (m) { a[sin + k] = as; b[sin + k] = bs; } } if (m % 8 === 7) yield; }
        return [split(a, FINE), split(b, FINE)];
      };
    }
    const { a, b } = shape, { mx, my } = basis, line = (L, N, z) => held ? Float64Array.from({ length: N }, (_, m) => Math.sin((m + 1) * Math.PI * (z / L + 1) / 2) / Math.sqrt(L)) : W2.legendres(N - 1, z / L).map(q => q / Math.sqrt(L));
    const find = (d, L, N) => { const seen = new Map(), at = new Uint32Array(n), list = []; for (let i = 0; i < n; i++) { const z = pos[3 * i + d], k = Math.round(z * 1e5); let q = seen.get(k); if (q === undefined) { seen.set(k, q = list.length); list.push(line(L, N, z)); } at[i] = q; } return { at, list }; }, X = find(0, a, mx), Y = find(1, b, my);
    const one = u => { const c = new Float64Array(basis.size), G = new Float64Array(Y.list.length * mx); for (let i = 0; i < n; i++) { const h = u[i] * mass[i]; if (!h) continue; const p = X.list[X.at[i]], o = Y.at[i] * mx; for (let m = 0; m < mx; m++) G[o + m] += h * p[m]; } Y.list.forEach((p, y) => { for (let m = 0; m < mx; m++) { const g = G[y * mx + m]; for (let k = 0; k < my; k++) c[m * my + k] += g * p[k]; } }); return split(c, Infinity); };
    return function* (p, u) { const P = one(p); yield; return [P, one(u)]; };
  }
  // A mode's movement: its speed over its frequency, so that at full speed it equals how far it swings. From two neighboring steps of the triangles,
  // at the moment that is `part` of the way from the first to the second. turn: how far the mode turns in one step.
  const movement = (q0, q1, turn, part) => Math.abs(turn) < 1e-9 ? 0 : (q1 * Math.cos(part * turn) - q0 * Math.cos((1 - part) * turn)) / Math.sin(turn);

  // When waves pile up: a level l is heard as less, never more than MOST. The factor for that; it is 1 for quiet sound.
  const MOST = 0.1, turnDown = l => 1 / (1 + (l / MOST) ** 4) ** 0.25;

  /* ---- everything the ear needs ----
     V: from above; o: realObject; w: the page's frequency of each mode; muffle: extra fading, 1/s.
     Gives for each mode its real frequency w (with the air's weight on flat shapes), fading rate g, and for each ear the
     pressure (as a complex number: size and phase) for a swing of 1. */
  function* hear(V, o, w, muffle = 0, EARS = W2.EARS) {
    const n = V.k.length, R = o.R, out = { w: new Float64Array(n), g: new Float64Array(n), air: new Float64Array(n), heavy: new Float64Array(n), ears: [0, 1].map(() => [new Float64Array(n), new Float64Array(n)]) }, m = V.points.length / 3;
    const far = EARS.map(e => { const d = Float64Array.from({ length: m }, (_, i) => Math.hypot(e[0] - R * V.points[3 * i], e[1] - R * V.points[3 * i + 1], e[2] - R * V.points[3 * i + 2])); return { d, base: Math.hypot(...EARS[0].map((v, a) => (v + EARS[1][a]) / 2)) }; });
    const around = V.flat ? null : directions(); let work = 0;
    for (let j = 0; j < n; j++) {
      let W = o.speed * w[j], rad = 0, mu = 0;
      if (V.flat) { const w0 = W; for (let t = 0; t < 12; t++) { const [re, im] = load(V.G[j], W * R / AIR.c); mu = 2 * AIR.rho * R * im / o.rhoh; rad = AIR.rho * W * R * re / (o.rhoh * (1 + mu)); const next = w0 / Math.sqrt(1 + mu); if (Math.abs(next / W - 1) < 1e-6) { W = next; break; } W = next; } }   // both sides: 2 r / (2 mass)
      const K = W / AIR.c, mv = V.moved[j];
      if (!V.flat && W < 2 * Math.PI * HIGH) {   // power sent out in all directions, by the same rule as at the ear
        let sum = 0; for (const [x, y, z, a] of around) { let re = 0, im = 0; for (let i = 0; i < m; i++) { const p = K * R * (x * V.points[3 * i] + y * V.points[3 * i + 1] + z * V.points[3 * i + 2]); re += mv[i] * Math.cos(p); im += mv[i] * Math.sin(p); } sum += a * (re * re + im * im); }
        rad = AIR.rho * W * W * R * R * sum / (32 * Math.PI ** 2 * AIR.c * o.rhoh); work += 128 * m;
      }
      out.w[j] = W; out.air[j] = rad; out.heavy[j] = mu; out.g[j] = inner(o, W) + rad + muffle;
      if (W < 2 * Math.PI * HIGH) far.forEach(({ d, base }, e) => { let re = 0, im = 0; for (let i = 0; i < m; i++) { const p = K * (d[i] - base), v = mv[i] / d[i]; re += v * Math.cos(p); im -= v * Math.sin(p); } const s = -W * W * AIR.rho * R * R * o.lift / ((V.flat ? 2 : 4) * Math.PI); out.ears[e][0][j] = s * re; out.ears[e][1][j] = s * im; });
      if ((work += 2 * m) > 150000) { work = 0; yield; }
    }
    return out;
  }
  let around_ = null; const directions = () => around_ || (around_ = (() => { const g = W2.gauss(8), o = []; g.x.forEach((z, i) => { for (let j = 0; j < 16; j++) { const t = 2 * Math.PI * (j + 0.5) / 16, r = Math.sqrt(1 - z * z); o.push([r * Math.cos(t), r * Math.sin(t), z, g.w[i] * 2 * Math.PI / 16]); } }); return o; })());

  /* ---- a skin that stretches: Berger's equation without bending ----
       rho h u_tt = (T + S) lap u,   S = E h / (2 (1 - nu^2) A) * integral of |grad u|^2.
     The modes stay the same; only the tension they share changes. P: held modes with D = 0; s.beta: S / T-unit per integral, in the page's units.
     Each small step turns every mode exactly and then adds the pull of S (Strang's splitting, which has no drift in energy). */
  function StretchSim(P, xy) {
    const s = W2.PlateSim(P, xy), turn = s.advance, energy = s.energy, k2 = P.modes.map(m => m.k * m.k); s.beta = 0;
    const grad = s.grad = () => { let t = 0; for (let j = 0; j < k2.length; j++) t += k2[j] * s.q[j] ** 2; return t; };
    const pull = h => { const S = s.beta * grad() * h; if (S) for (let j = 0; j < k2.length; j++) s.v[j] -= S * k2[j] * s.q[j]; };
    s.advance = t => {
      const most = 2 * Math.sqrt(s.beta * s.energy()), top = Math.sqrt(P.modes[P.modes.length - 1].w2 + most * k2[k2.length - 1]), n = Math.max(1, Math.min(400, Math.ceil(t * top / 0.2))), h = t / n;
      pull(h / 2); for (let i = 0; i < n; i++) { turn(h); pull(i < n - 1 ? h : h / 2); }
    };
    s.energy = () => energy() + s.beta * grad() ** 2 / 4; return s;
  }
  Object.assign(W2, { AIR, SKIN, HEAT, EARS, HEARING: [LOW, HIGH], realObject, stretch, zener, bessels, sphericals, spectra, airLoad: load, flatModes, curvedModes, quickModes, amounts, gatherer, movement, turnDown, hear, StretchSim });
  if (typeof module !== 'undefined') module.exports = W2;
})(typeof window === 'undefined' ? globalThis : window);
