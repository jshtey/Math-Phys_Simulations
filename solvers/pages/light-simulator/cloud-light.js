/* Cloud light V1: sunlight and skylight in clouds, bounce by bounce. Needs light-engine.js (Light simulator V1) loaded first. No page code in here.
     page: <script src="light-engine.js"></script><script src="cloud-light.js"></script>   worker: importScripts(both)   Node: require("./cloud-light.js")
   What it gives other simulations:
     droplets({ re })                         how droplets of that typical radius (micrometers) scatter light: Mie's exact solution, 16 wavelengths
     extinction(lwc, drops)                   cloud water in kg/m3 to light met per meter
     makeField / fromFunction / sheet         cloud water on a grid of cubes, or an even sheet
     follow(field, drops, sun, rnd)           one light path from the Sun through the cloud, every bounce
     slab(drops, mus, doublings)              flat, even cloud solved exactly by adding and doubling: what it reflects and lets through
     lighting(...)                            sunlight at each height, sky and airlight, as the tables the shader reads
     GLSL                                     the same bounces in a WebGL 2 shader (cloud-view.js shows how) */
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(require("./light-engine.js")); else root.CloudLight = make(root.LightEngine); })(typeof self !== "undefined" ? self : this, function (E) {
"use strict";
const PI = Math.PI, N = E.N, RAD = PI / 180, RHO_WATER = 1000;

/* ---------- 1. Droplets ---------- */
const NA = 400, angleAt = j => PI * Math.sin(PI / 2 * j / (NA - 1)) ** 2, angleSpot = a => 2 / PI * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a / PI)))) * (NA - 1);  // fine near straight on and straight back
const ANG = Float64Array.from({ length: NA }, (_, j) => angleAt(j)), MU = ANG.map(Math.cos);
const integral = f => { let s = 0; for (let j = 0; j < NA - 1; j++) s += (f(j) + f(j + 1)) / 4 * (MU[j] - MU[j + 1]); return s; };                                  // average over all directions
const SPREAD = 20, SPREAD_MAX = 80, SMALL = 128, SMALL_MAX = 30 * RAD;                                                                                              // peak table: depths and angles
const dropMemo = {};
/* re: effective radius in micrometers. ve: spread of sizes (effective variance), Hansen and Travis 1974's gamma distribution. nodes: which of the 16 wavelengths to solve (others are copied from the nearest). */
function droplets({ re = 10, ve = .1, sizes = 90, all = true } = {}) {
  const key = [re, ve, sizes, all].join(); if (dropMemo[key]) return dropMemo[key];
  const phase = new Float32Array(NA * N), qext = new Float64Array(N), g = new Float64Array(N), lo = Math.log(re * .12), hi = Math.log(re * 3.2), d = (hi - lo) / sizes;
  const mus = Array.from(MU), list = all ? [...Array(N).keys()] : [7];
  for (const i of list) {
    const n = E.index("water", E.NODES[i]), k = 2 * PI / (E.NODES[i] * 1e-3), P = new Float64Array(NA); let ext = 0, area = 0, sca = 0;
    for (let s = 0; s < sizes; s++) { const r = Math.exp(lo + (s + .5) * d), w = Math.pow(r / re, (1 - 3 * ve) / ve) * Math.exp(-r / (re * ve)) * r * Math.exp(1 / ve); const q = E.mie(k * r, [n, 0], mus); area += w * r * r; ext += w * r * r * q.qext; sca += w * r * r * q.qsca; for (let j = 0; j < NA; j++) P[j] += w * 4 / (k * k) * q.S[j]; }
    qext[i] = ext / area; const norm = integral(j => P[j]); g[i] = integral(j => P[j] * MU[j]) / norm; for (let j = 0; j < NA; j++) phase[j * N + i] = P[j] / norm;
  }
  if (!all) for (let i = 0; i < N; i++) if (i !== 7) { qext[i] = qext[7]; g[i] = g[7]; for (let j = 0; j < NA; j++) phase[j * N + i] = phase[j * N + 7]; }
  const o = { re, ve, phase, qext, g };
  /* The narrow peak straight ahead (diffraction, about half the light) hardly turns light. As in V1 it stays in the beam (delta scaling): the share f is cut
     out below the angle cut and "broad" is the rest. Paths bounce by "broad" with (1 - f) of the real extinction. The peak comes back on the last bounce toward the eye. */
  const cut = Math.min(12, 80 / re) * RAD, jc = Math.floor(angleSpot(cut)); o.cut = ANG[jc];
  const broad = new Float64Array(NA * N), f = new Float64Array(N); for (let i = 0; i < N; i++) { const v = phase[jc * N + i]; for (let j = 0; j < NA; j++) broad[j * N + i] = j < jc ? Math.min(v, phase[j * N + i]) : phase[j * N + i]; f[i] = 1 - integral(j => broad[j * N + i]); }
  o.f = f[7]; for (let j = 0; j < NA; j++) for (let i = 0; i < N; i++) broad[j * N + i] /= 1 - f[i]; o.broad = broad; o.gBroad = integral(j => broad[j * N + 7] * MU[j]);
  o.cumFull = cumulative(j => phase[j * N + 7]); o.cumBroad = cumulative(j => broad[j * N + 7]);
  // The peak after spreading over scattering depth t (small-angle approximation, see spreadPhase in light-engine.js), as Hankel sums. Per unit of scaled collisions.
  const QN = 360, dq = Math.max(200, 55 * re) / QN, peak = o.peak = new Float32Array(SPREAD * SMALL * N), rows = jc + 1, J = [];
  for (let q = 0; q < QN; q++) { const a = new Float64Array(rows); for (let j = 0; j < rows; j++) a[j] = bessel0((q + .5) * dq * ANG[j]); J.push(a); }
  const JS = Array.from({ length: SMALL }, (_, a) => Float64Array.from({ length: QN }, (_, q) => bessel0((q + .5) * dq * SMALL_MAX * (a / (SMALL - 1)) ** 2)));
  for (let i = 0; i < N; i++) { const c = new Float64Array(rows); for (let j = 0; j < rows; j++) c[j] = Math.max(0, phase[j * N + i] - (1 - f[i]) * broad[j * N + i]); const y = J.map(b => { let s = 0; for (let j = 0; j < rows - 1; j++) s += (c[j] * b[j] + c[j + 1] * b[j + 1]) / 4 * (MU[j] - MU[j + 1]); return s; }), F = y[0];
    for (let s = 0; s < SPREAD; s++) { const t = SPREAD_MAX * (s / (SPREAD - 1)) ** 2, z = y.map(v => t < 1e-6 ? v : (Math.exp(-t * (F - v)) - Math.exp(-t * F)) / t); for (let a = 0; a < SMALL; a++) { let v = 0; for (let q = 0; q < QN; q++) v += z[q] * JS[a][q] * (q + .5) * dq * dq; peak[(s * SMALL + a) * N + i] = Math.max(0, 2 * v) / (1 - o.f); } } }
  return dropMemo[key] = o;
}
function bessel0(x) { if (x < 8) { let s = 1, t = 1; for (let k = 1; k < 30; k++) { t *= -x * x / 4 / (k * k); s += t; } return s; } const z = 8 / x, y = z * z, a = x - .785398164; return Math.sqrt(.636619772 / x) * (Math.cos(a) * (1 + y * (-.001098628627 + y * .00002734510407)) - z * Math.sin(a) * (-.01562499995 + y * .0001430488765)); }
function cumulative(P) { const c = new Float64Array(NA); for (let j = 0; j < NA - 1; j++) c[j + 1] = c[j] + (P(j) + P(j + 1)) / 4 * (MU[j] - MU[j + 1]); for (let j = 0; j < NA; j++) c[j] /= c[NA - 1]; return c; }
function draw(c, u) { let a = 0, b = NA - 1; while (b - a > 1) { const m = (a + b) >> 1; if (c[m] <= u) a = m; else b = m; } return MU[a] + (MU[b] - MU[a]) * (u - c[a]) / Math.max(1e-30, c[b] - c[a]); }
/* Light met per meter: droplets of total water lwc block 3 Q lwc / (4 density re). Q is close to 2, so half that again is the usual 3 lwc / (2 density re). */
const extinction = (lwc, d) => .75 * d.qext[7] * lwc / (RHO_WATER * d.re * 1e-6);

/* ---------- 2. Clouds on a grid of cubes ---------- */
/* water: bytes, nx to a row, rows upward, then nz sheets; unit: kg/m3 in one step. (x0, y0, z0): lowest corner in meters, d: cube size. Leave the outer cubes empty.
   flat: an even sheet without sides; only ny, d and y0 matter. */
function makeField({ nx, ny, nz, d, x0 = -nx * d / 2, y0, z0 = -nz * d / 2, water, unit, flat = false }) { let m = 0; for (let i = 0; i < water.length; i++) if (water[i] > m) m = water[i]; return { nx, ny, nz, d, x0, y0, z0, water, unit, flat, max: m * unit }; }
function waterAt(f, x, y, z) {
  const v = (y - f.y0) / f.d - .5; if (f.flat) return v <= -.5 || v >= f.ny - .5 ? 0 : f.max;
  const u = (x - f.x0) / f.d - .5, s = (z - f.z0) / f.d - .5, { nx, ny, nz } = f; if (!(u > 0 && v > 0 && s > 0 && u < nx - 1 && v < ny - 1 && s < nz - 1)) return 0;
  const i = u | 0, j = v | 0, k = s | 0, a = u - i, b = v - j, c = s - k, w = f.water, q = (k * ny + j) * nx + i, r = q + nx * ny;
  return f.unit * (((w[q] * (1 - a) + w[q + 1] * a) * (1 - b) + (w[q + nx] * (1 - a) + w[q + nx + 1] * a) * b) * (1 - c) + ((w[r] * (1 - a) + w[r + 1] * a) * (1 - b) + (w[r + nx] * (1 - a) + w[r + nx + 1] * a) * b) * c);
}
/* Cloud from a function of place giving kg/m3. */
function fromFunction({ nx, ny, nz, d, y0, max }, f) { const water = new Uint8Array(nx * ny * nz), unit = max / 255; let q = 0; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) if (i && j && k && i < nx - 1 && j < ny - 1 && k < nz - 1) water[q] = Math.min(255, Math.round(f((i + .5 - nx / 2) * d, (j + .5) * d, (k + .5 - nz / 2) * d) / unit)); return makeField({ nx, ny, nz, d, y0, water, unit }); }
/* A made-up shape for tests: a few round lumps on a flat base, half a gram of water in each cubic meter. */
function roundCloud(base = 1200) { const L = [[0, 420, 0, 520], [-560, 240, 80, 380], [600, 260, -60, 400], [-80, 220, 600, 390], [60, 240, -590, 380], [230, 760, 60, 330], [-380, 160, -460, 280], [430, 170, 440, 300]]; return fromFunction({ nx: 72, ny: 38, nz: 72, d: 34, y0: base, max: 5e-4 }, (x, y, z) => { let s = 0; for (const [a, b, c, r] of L) s = Math.max(s, Math.min(1, Math.max(0, (r - Math.hypot(x - a, y - b, z - c)) / 70))); return 5e-4 * s * Math.min(1, Math.max(0, (y - 50) / 60)); }); }
const sheet = (base = 1200, thick = 400, lwc = 3e-4) => makeField({ nx: 8, ny: 8, nz: 8, d: thick / 8, y0: base, water: new Uint8Array(512).fill(255), unit: lwc / 255, flat: true });
/* The moist air engine's cloud (cloud-data.js) at a time in seconds, its eight half slices stood round an upright axis. bytes: the unpacked data. */
function buildCloud(D, bytes, time, base) {
  const t = Math.min(D.times - 1, Math.max(0, (time - D.first) / D.every)), t0 = Math.min(t | 0, D.times - 2), ft = t - t0, { H, R, slices: S } = D, size = S * H * R, now = new Float32Array(size); let r1 = 0, j0 = H, j1 = 0;
  for (let q = 0; q < size; q++) { const a = bytes[t0 * size + q] / 255, b = bytes[(t0 + 1) * size + q] / 255, v = now[q] = D.max * (a * a * (1 - ft) + b * b * ft); if (v > 1e-5) { const r = q % R, j = ((q - r) / R) % H; r1 = Math.max(r1, r); j0 = Math.min(j0, j); j1 = Math.max(j1, j); } }
  if (j1 < j0) { j0 = 0; j1 = 1; r1 = 2; } r1 = Math.min(R - 1, r1 + 1); const n = 2 * r1 + 4, ny = j1 - j0 + 3, water = new Uint8Array(n * ny * n); let max = 0; for (const v of now) if (v > max) max = v; const unit = Math.max(max, 1e-9) / 255, middle = new Float32Array(H * R); for (let q = 0; q < size; q++) middle[q % (H * R)] += now[q] / S;       // the slices meet at the axis in their average
  for (let k = 1; k < n - 1; k++) for (let i = 1; i < n - 1; i++) { const x = i + .5 - n / 2, z = k + .5 - n / 2, r = Math.hypot(x, z) - .5, a = Math.max(0, r) | 0; if (a >= r1) continue; const fr = Math.max(0, r) - a, p = ((Math.atan2(z, x) / (2 * PI) + 1) % 1) * S, s0 = (p | 0) % S, s1 = (s0 + 1) % S, w = p - (p | 0), m = w * w * (3 - 2 * w);
    const inner = Math.min(1, (r + .5) / 7), own = inner * inner * (3 - 2 * inner);
    for (let j = 1; j < ny - 1; j++) { const q0 = (s0 * H + j + j0 - 1) * R + a, q1 = (s1 * H + j + j0 - 1) * R + a, v = (now[q0] * (1 - fr) + now[q0 + 1] * fr) * (1 - m) + (now[q1] * (1 - fr) + now[q1 + 1] * fr) * m, mean = own < 1 ? middle[(j + j0 - 1) * R + a] * (1 - fr) + middle[(j + j0 - 1) * R + a + 1] * fr : 0; water[(k * ny + j) * n + i] = Math.min(255, Math.round((v * own + mean * (1 - own)) / unit)); } }
  return makeField({ nx: n, ny, nz: n, d: D.d, y0: (base === undefined ? D.base + j0 * D.d : base) - D.d, water, unit });
}
/* Largest optical depth straight down. */
function deepest(f, drops) { if (f.flat) return extinction(f.max, drops) * f.ny * f.d; let m = 0; const { nx, ny, nz, water: w } = f; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { let s = 0; for (let j = 0; j < ny; j++) s += w[(k * ny + j) * nx + i]; if (s > m) m = s; } return extinction(m * f.unit, drops) * f.d; }

/* ---------- 3. One light path, forward from the Sun ---------- */
const random = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
function deflect(v, m, f) { const q = Math.sqrt(Math.max(0, 1 - m * m)), [x, y, z] = v, s = z >= 0 ? 1 : -1, a = -1 / (s + z), b = x * y * a, c = Math.cos(f) * q, d = Math.sin(f) * q; return [x * m + c * (1 + s * x * x * a) + d * b, y * m + c * s * b + d * (s + y * y * a), z * m - c * s * x - d * y]; }
/* start: point, dir: unit direction of travel. Uses the droplets' whole pattern and real extinction, no scaling. Returns { bounces, out: "top" | "bottom" (leaving upward or downward), dir, points }.
   Random steps use the densest spot everywhere and skip the misses (Woodcock 1965), which is exact for uneven clouds. */
function follow(field, drops, start, dir, rnd, { scale = 1, keep = 0, max = 20000, cum = drops.cumFull, single = 1 } = {}) {
  const sm = extinction(field.max, drops) * scale, top = field.y0 + field.ny * field.d, lo = field.x0, hi = lo + field.nx * field.d, zl = field.z0, zh = zl + field.nz * field.d; let [x, y, z] = start, v = dir.slice(), n = 0; const pts = keep ? [[x, y, z]] : null;
  for (;;) {
    const s = -Math.log(1 - rnd()) / sm; x += v[0] * s; y += v[1] * s; z += v[2] * s;
    const gone = y >= top && v[1] >= 0 ? "top" : y <= field.y0 && v[1] <= 0 ? "bottom" : !field.flat && (x < lo && v[0] <= 0 || x > hi && v[0] >= 0 || z < zl && v[2] <= 0 || z > zh && v[2] >= 0) ? v[1] > 0 ? "top" : "bottom" : "";
    if (gone) { if (pts) pts.push([x, y, z]); return { bounces: n, out: gone, dir: v, points: pts }; }
    if (rnd() * field.max >= waterAt(field, x, y, z)) continue;
    if (single < 1 && rnd() >= single) return { bounces: n + 1, out: "absorbed", dir: v, points: pts };
    n++; v = deflect(v, draw(cum, rnd()), 2 * PI * rnd()); if (pts && pts.length < keep) pts.push([x, y, z]); if (n >= max) return { bounces: n, out: "lost", dir: v, points: pts };
  }
}

/* ---------- 4. Flat, even clouds: adding and doubling (van de Hulst 1963) ---------- */
function gauss(n) { const x = [], w = []; for (let i = 0; i < n; i++) { let z = Math.cos(PI * (i + .75) / (n + .5)), d; for (let k = 0; k < 50; k++) { let a = 1, b = 0; for (let j = 0; j < n; j++) { const c = b; b = a; a = ((2 * j + 1) * z * b - j * c) / (j + 1); } d = n * (z * a - b) / (z * z - 1); const s = a / d; z -= s; if (Math.abs(s) < 1e-15) break; } x.push((1 - z) / 2); w.push(1 / ((1 - z * z) * d * d)); } return [x, w]; }
/* P: pattern as a function of the cosine, averaging to 1. single: share scattered at each hit. mus: extra directions wanted (cosines from the vertical), beyond the n Gauss ones.
   Starts from a layer of depth first and doubles it `doublings` times. Returns every stage: { tau, R, T, E }, R[i][j] = light leaving at i for a beam along j, as pi L / (mu_j F); E = left in the beam.
   Averaged over compass directions, so it is complete when either the Sun or the eye is straight up or down. */
function slab(P, single, mus, { first = 2 ** -20, doublings = 28, n = 24 } = {}) {
  const [gx, gw] = gauss(n), m = [...gx, ...mus.map(v => Math.max(1e-4, v))], w = [...gw, ...mus.map(() => 0)], K = m.length, mat = () => Array.from({ length: K }, () => new Float64Array(K)), AZ = 96, Pp = mat(), Pm = mat();
  for (let i = 0; i < K; i++) for (let j = 0; j <= i; j++) { let a = 0, b = 0; const s = Math.sqrt((1 - m[i] ** 2) * (1 - m[j] ** 2)); for (let k = 0; k < AZ; k++) { const c = s * Math.cos(PI * (k + .5) / AZ); a += P(m[i] * m[j] + c); b += P(-m[i] * m[j] + c); } Pp[i][j] = Pp[j][i] = a / AZ; Pm[i][j] = Pm[j][i] = b / AZ; }
  for (let j = 0; j < K; j++) { let s = 0; for (let i = 0; i < n; i++) s += w[i] * (Pp[i][j] + Pm[i][j]) / 2; for (let i = 0; i < K; i++) { Pp[i][j] /= s; Pm[i][j] /= s; } }     // keep energy exactly
  let R = mat(), T = mat(), tau = first, X = m.map(v => Math.exp(-tau / v)); const out = [];
  for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const a = m[i], b = m[j]; R[i][j] = single * Pm[i][j] / 4 / (a + b) * (1 - Math.exp(-tau / a - tau / b)); T[i][j] = single * Pp[i][j] / 4 * (Math.abs(a - b) < 1e-9 ? tau / (a * b) * X[i] : (X[i] - X[j]) / (a - b)); }
  const mul = (A, B) => { const C = mat(); for (let i = 0; i < K; i++) for (let k = 0; k < n; k++) { const f = A[i][k] * 2 * m[k] * w[k], b = B[k], c = C[i]; if (f) for (let j = 0; j < K; j++) c[j] += f * b[j]; } return C; };
  out.push({ tau, R, T, X });
  for (let s = 0; s < doublings; s++) {
    // light between the halves: S = RR + RR RR + ... summed by repeated squaring
    let Q = mul(R, R), S = Q.map(r => r.slice()); for (let k = 0; k < 40; k++) { const C = mul(S, Q); let big = 0; for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { S[i][j] += Q[i][j] * 0 + C[i][j]; big = Math.max(big, Math.abs(C[i][j])); } Q = mul(Q, Q); if (big < 1e-12) break; }
    const D = mat(), ST = mul(S, T); for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) D[i][j] = T[i][j] + S[i][j] * X[j] + ST[i][j];
    const RD = mul(R, D), U = mat(); for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) U[i][j] = R[i][j] * X[j] + RD[i][j];
    const TU = mul(T, U), TD = mul(T, D), R2 = mat(), T2 = mat(); for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { R2[i][j] = R[i][j] + X[i] * U[i][j] + TU[i][j]; T2[i][j] = X[i] * D[i][j] + T[i][j] * X[j] + TD[i][j]; }
    R = R2; T = T2; tau *= 2; X = m.map(v => Math.exp(-tau / v)); out.push({ tau, R, T, X });
  }
  const total = (M, j) => { let s = 0; for (let i = 0; i < n; i++) s += 2 * m[i] * w[i] * M[i][j]; return s; }, ball = (M, X) => { let s = 0; for (let j = 0; j < n; j++) s += 2 * m[j] * w[j] * (total(M, j) + (X ? X[j] : 0)); return s; };
  return { n, m, stages: out, at: k => n + k, reflected: (s, j) => total(s.R, j), through: (s, j) => total(s.T, j) + s.X[j], evenR: s => ball(s.R), evenT: s => ball(s.T, s.X) };
}

/* ---------- 5. The light around the cloud, from light-engine.js ---------- */
/* White on screen: a white sheet lying in the open at noon (Sun 60 degrees up, haze .1), like a camera set to daylight. Multiply linear color by this last. */
const DAYLIGHT = [.9002, 1.0234, 1.1104], rgbOf = r => E.toLinearRGB(E.toXYZ(r)), HL = 10, SKY = { W: 48, H: 64 };
/* Everything is linear screen color per unit of sunlight. sunEl in radians, heights in m. eye: { h, reach }: camera height and distance to the cloud. */
function lighting(air, drops, sunEl, { low, high, eye }) {
  const ms = Math.sin(sunEl), near = new Float32Array(HL * NA * 4), pk = new Float32Array(HL * SPREAD * SMALL * 4), sunAt = [], card = [];
  for (let k = 0; k < HL; k++) { const h = low + (high - low) * k / (HL - 1), T = E.sunTransmittance(air, h, ms), W = [0, 1, 2].map(() => new Float64Array(N)); for (let i = 0; i < N; i++) { const one = new Float64Array(N); one[i] = T[i]; const c = rgbOf(one); for (let q = 0; q < 3; q++) W[q][i] = c[q] / (4 * PI); } sunAt.push(T); card.push(rgbOf(T));
    for (let j = 0; j < NA; j++) for (let q = 0; q < 3; q++) { let s = 0; for (let i = 0; i < N; i++) s += W[q][i] * drops.broad[j * N + i]; near[(k * NA + j) * 4 + q] = s; }
    for (let j = 0; j < SPREAD * SMALL; j++) for (let q = 0; q < 3; q++) { let s = 0; for (let i = 0; i < N; i++) s += W[q][i] * drops.peak[j * N + i]; pk[(k * SPREAD * SMALL + j) * 4 + q] = s; } }
  const mid = E.skyMap(air, sunEl, { h: (low + high) / 2, steps: 28 }), cam = E.skyMap(air, sunEl, { h: Math.max(2, eye.h), steps: 28 }), g0 = rgbOf(E.sunTransmittance(air, 0, ms)), ground = E.skyMap(air, sunEl, { h: 2, steps: 20 });
  // layers: 0 light on the cloud from every direction, 1 what the eye sees without the ground's own light, 2 how much of the ground's light gets through, 3 airlight in front of the cloud, 4 what gets through that air
  const { W, H } = SKY, t = new Float32Array(W * H * 4 * 5), put = (l, x, y, c) => { for (let q = 0; q < 3; q++) t[((l * H + y) * W + x) * 4 + q] = c[q]; }, L = new Float64Array(N), p = new Float64Array(N), o = E.newPath(), oneT = rgbOf(new Float64Array(N).fill(1));
  const sample = (m, d, az, bare) => { const M = E.MAP, el = Math.asin(d), half = M.H / 2, yy = Math.min(M.H - 1, Math.max(0, el >= -m.dip ? half + Math.sqrt((el + m.dip) / (PI / 2 + m.dip)) * (half - 1) : half - 1 - Math.sqrt(Math.max(0, -m.dip - el) / (PI / 2 - m.dip)) * (half - 1))), xx = Math.sqrt(az / PI) * (M.W - 1), i = Math.min(yy | 0, M.H - 2), j = Math.min(xx | 0, M.W - 2), a = el >= -m.dip ? Math.max(i, half) : Math.min(i, half - 1), b = el >= -m.dip ? Math.min(a + 1, M.H - 1) : Math.min(i + 1, half - 1), fy = b > a ? yy - i : 0, fx = xx - j, nu = d * ms + Math.sqrt(1 - d * d) * Math.cos(sunEl) * Math.cos(az);
    const g = (l, i4, r, c) => m.data[((l * 4 + (i4 >> 2)) * M.H * M.W + r * M.W + c) * 4 + (i4 & 3)], v = (l, q) => (g(l, q, a, j) * (1 - fx) + g(l, q, a, j + 1) * fx) * (1 - fy) + (g(l, q, b, j) * (1 - fx) + g(l, q, b, j + 1) * fx) * fy; if (bare) { for (let q = 0; q < N; q++) L[q] = v(3, q); return L; }
    const dep = new Float64Array(N); for (let q = 0; q < N; q++) dep[q] = v(4, q) ** 2 * 24; E.hazeAt(air, nu, dep, p); const pr = E.rayleighPhase(nu); for (let q = 0; q < N; q++) L[q] = v(0, q) * pr + v(1, q) * p[q] + v(2, q); return L; };
  const ratio = s => { const c = rgbOf(s); return c.map((v, q) => v / oneT[q]); }, R = air.P.R;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = 2 * y / (H - 1) - 1, el = Math.sign(u) * u * u * PI / 2, sy = Math.sin(el), az = PI * (x / (W - 1)) ** 2; put(0, x, y, rgbOf(sample(mid, sy, az)));
    const d = [Math.cos(el) * Math.cos(az), sy, Math.cos(el) * Math.sin(az)], sun = [Math.cos(sunEl), ms, 0]; let S = E.radiance(air, { h: Math.max(2, eye.h), dir: d, sun, steps: 24 }, o); put(1, x, y, rgbOf(S)); put(2, x, y, o.ground ? ratio(o.S) : [0, 0, 0]);
    S = E.radiance(air, { h: Math.max(2, eye.h), dir: d, sun, steps: 10, len: eye.reach }, o); put(3, x, y, rgbOf(S)); put(4, x, y, ratio(o.S)); }
  const air0 = { sun: g0.map(v => v * Math.max(0, ms)), sky: rgbOf(ground.sky) }, lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], white = Math.max(1e-12, (lum(card[HL - 1]) + lum(rgbOf(mid.sky))) / PI);   // white: a white sheet facing the Sun at the cloud top
  return { near, peak: pk, sky: t, ground: air0, skyMid: rgbOf(mid.sky), sunHigh: card[HL - 1], cam, white, low, high };
}

/* ---------- 6. The color scale: flat clouds under a clear sky ---------- */
/* heights in radians; returns for each Sun height and each doubling linear screen color per unit of sunlight:
   top and base: a level sheet from straight above and straight below. sunny and shaded: a sheet turned to face the Sun, from the Sun's side and from behind, over open ground. White: a white sheet facing the Sun. */
function colorScale(air, drops, heights, h, { from = 26, to = 36, onRow } = {}) {
  const P = c => { const u = angleSpot(Math.acos(Math.min(1, Math.max(-1, c)))), j = Math.min(u | 0, NA - 2), f = u - j; return drops.broad[j * N + 7] * (1 - f) + drops.broad[(j + 1) * N + 7] * f; };
  const s = slab(P, 1, [1, ...heights.map(e => Math.abs(Math.sin(e)))], { first: 2 ** -28 * (1 - drops.f), doublings: to }), Ag = air.P.albedo, out = [];
  heights.forEach((e, k) => { const ms = Math.sin(e), mu = Math.abs(ms), sun = rgbOf(E.sunTransmittance(air, h, ms)), gsun = rgbOf(E.sunTransmittance(air, 0, ms)), sky = rgbOf(E.skyMap(air, e, { h, steps: 20 }).sky), rows = [];
    const open = sky.map((v, q) => Ag * (v + gsun[q] * Math.max(0, ms))), front = sky.map((v, q) => v * (1 + ms) / 2 + open[q] * (1 - ms) / 2), back = sky.map((v, q) => v * (1 - ms) / 2 + open[q] * (1 + ms) / 2);    // light other than the Sun's on a face turned to the Sun, and on the face behind it
    for (let d = from; d <= to; d++) { const g = s.stages[d], j = s.at(1 + k), z = s.at(0), up = e >= 0, lit = sun.map(v => v * mu), R0 = g.R[z][j] / PI, T0 = g.T[z][j] / PI, Rz = s.reflected(g, z), Tz = s.through(g, z), below = up ? lit.map((v, q) => v * s.through(g, j) + sky[q] * s.evenT(g)) : lit.map((v, q) => v * s.reflected(g, j) + sky[q] * s.evenT(g)), bounce = below.map(v => v * Ag / PI / (1 - Ag * s.evenR(g)));
      rows.push({ tau: g.tau / (1 - drops.f), top: lit.map((v, q) => v * (up ? R0 : T0) + sky[q] / PI * Rz + bounce[q] * Tz), base: lit.map((v, q) => v * (up ? T0 : R0) + sky[q] / PI * Tz + bounce[q] * Rz), sunny: sun.map((v, q) => (v * g.R[z][z] + front[q] * Rz + back[q] * Tz) / PI), shaded: sun.map((v, q) => (v * g.T[z][z] + back[q] * Rz + front[q] * Tz) / PI) }); }
    const o = { height: e, rows, white: sun.map((v, q) => (v + sky[q]) / PI) }; out.push(o); if (onRow) onRow(o, k); });
  return out;
}

/* ---------- 7. The same bounces on the graphics card ---------- */
const BLOCK = 8;
/* Thickest water in each block of 8 cubes, so that random steps can be long where the cloud is thin or missing. */
function blocks(f) { const n = [f.nx, f.ny, f.nz].map(v => Math.ceil(v / BLOCK)), o = new Uint8Array(n[0] * n[1] * n[2]), { nx, ny, nz, water: w } = f; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = w[(k * ny + j) * nx + i]; if (!v) continue; for (let c = Math.max(0, k - 1) >> 3; c <= Math.min(nz - 1, k + 1) >> 3; c++) for (let b = Math.max(0, j - 1) >> 3; b <= Math.min(ny - 1, j + 1) >> 3; b++) for (let a = Math.max(0, i - 1) >> 3; a <= Math.min(nx - 1, i + 1) >> 3; a++) { const q = (c * n[1] + b) * n[0] + a; if (v > o[q]) o[q] = v; } } return { n, data: o }; }
/* Table of random turns: cosines at even steps of chance. */
const turnTable = (drops, n = 2048) => Float32Array.from({ length: n }, (_, i) => draw(drops.cumBroad, (i + .5) / n));
const GLSL = `
uniform sampler3D clWater, clDepth, clMax; uniform sampler2D clTurn, clNear; uniform highp sampler2DArray clPeak, clSky;
uniform vec3 clLow, clSize, clCells, clBlocks;   // lowest corner and size of the cloud's grid in meters; cubes; blocks
uniform vec2 clRange;                            // heights the sunlight table runs over
uniform float clExt, clShare; uniform bool clFlat; uniform vec3 clSun, clGroundSun; uniform float clAlbedo;   // clExt: scaled light met per meter where the water is thickest. clShare: the peak's share f.
uvec4 clS; float clU(){ clS=clS*1664525u+1013904223u; clS.x+=clS.y*clS.w; clS.y+=clS.z*clS.x; clS.z+=clS.x*clS.y; clS.w+=clS.y*clS.z; clS^=clS>>16u; clS.x+=clS.y*clS.w; clS.y+=clS.z*clS.x; clS.z+=clS.x*clS.y; clS.w+=clS.y*clS.z; return (float(clS.x>>9u)+.5)/8388608.; }   // Jarzynski and Olano 2020
float clDensity(vec3 p){ vec3 q=(p-clLow)/clSize; if(clFlat) return q.y>0.&&q.y<1.?clExt:0.; if(any(lessThanEqual(q,vec3(0.)))||any(greaterThanEqual(q,vec3(1.)))) return 0.; return textureLod(clWater,q,0.).r*clExt; }
vec2 clEnter(vec3 p, vec3 v){ vec3 i=1./mix(v,vec3(1e-9),lessThan(abs(v),vec3(1e-9))), a=(clLow-p)*i, b=(clLow+clSize-p)*i, l=min(a,b), h=max(a,b); return clFlat?vec2(l.y,h.y):vec2(max(l.x,max(l.y,l.z)),min(h.x,min(h.y,h.z))); }
/* Scaled depth of cloud from p to the Sun. */
float clToSun(vec3 p){ vec2 e=clEnter(p,clSun); if(e.y<=max(e.x,0.)) return 0.; if(clFlat) return clExt*(e.y-max(e.x,0.)); return textureLod(clDepth,(p+clSun*max(e.x,0.)-clLow)/clSize,0.).r; }
vec3 clDir(int l, vec3 d){ float el=asin(clamp(d.y,-1.,1.)), h=length(d.xz), c=h>1e-5&&length(clSun.xz)>1e-5?dot(d.xz,normalize(clSun.xz))/h:1.; vec2 u=vec2(sqrt(acos(clamp(c,-1.,1.))/3.14159265)*${SKY.W - 1}.+.5,(sign(el)*sqrt(abs(el)/1.57079633)*.5+.5)*${SKY.H - 1}.+.5); return textureLod(clSky,vec3(u/vec2(${SKY.W}.,${SKY.H}.),float(l)),0.).rgb; }
float clHigh(float y){ return (clamp((y-clRange.x)/(clRange.y-clRange.x),0.,1.)*${HL - 1}.+.5)/${HL}.; }
vec3 clSunlight(float c, float y){ float u=.63661977*asin(sqrt(clamp(acos(clamp(c,-1.,1.))/3.14159265,0.,1.))); return textureLod(clNear,vec2((u*${NA - 1}.+.5)/${NA}.,clHigh(y)),0.).rgb; }
vec3 clPeakLight(float a, float t, float y){ if(a>${SMALL_MAX.toFixed(6)}) return vec3(0.); vec2 u=vec2((sqrt(a/${SMALL_MAX.toFixed(6)})*${SMALL - 1}.+.5)/${SMALL}.,(sqrt(min(t/${SPREAD_MAX}.,1.))*${SPREAD - 1}.+.5)/${SPREAD}.); float h=clHigh(y)*${HL}.-.5, k=min(floor(h),${HL - 2}.); return mix(textureLod(clPeak,vec3(u,k),0.).rgb,textureLod(clPeak,vec3(u,k+1.),0.).rgb,h-k); }
vec3 clTurnBy(vec3 v, float m, float f){ float q=sqrt(max(0.,1.-m*m)), s=v.z>=0.?1.:-1., a=-1./(s+v.z), b=v.x*v.y*a; return normalize(v*m+q*(cos(f)*vec3(1.+s*v.x*v.x*a,s*b,-s*v.x)+sin(f)*vec3(b,s+v.y*v.y*a,-v.y))); }
/* One move of a path. Returns 1 met a droplet, 0 still going, 2 left upward or sideways, 3 on the ground. */
int clStep(inout vec3 p, vec3 v){
  vec2 e=clExt>0.?clEnter(p,v):vec2(1.,0.); if(e.x>0.&&e.x<e.y){ p+=v*(e.x+.01); return 0; }
  if(e.y<=.02||e.x>=e.y){ if(v.y<0.){ p+=v*(-p.y/v.y); p.y=0.; return 3; } return 2; }
  float far=e.y, m=clExt;
  if(!clFlat){ vec3 size=clSize/clCells*${BLOCK}., c=clamp(floor((p-clLow)/size),vec3(0.),clBlocks-1.), lo=clLow+c*size, i=1./mix(v,vec3(1e-9),lessThan(abs(v),vec3(1e-9))), h=max((lo-p)*i,(lo+size-p)*i); far=min(far,max(0.,min(h.x,min(h.y,h.z)))); m*=texelFetch(clMax,ivec3(c),0).r*1.0001; }
  float s=m>0.?-log(clU())/m:1e30; if(s>=far){ p+=v*(far+.02); return 0; } p+=v*s; return clU()*m<clDensity(p)?1:0; }
`;
return { NA, HL, SPREAD, SMALL, SKY, BLOCK, GLSL, angleAt, angleSpot, droplets, extinction, makeField, fromFunction, waterAt, roundCloud, sheet, buildCloud, deepest, random, deflect, draw, cumulative, follow, gauss, slab, lighting, colorScale, blocks, turnTable, rgbOf, DAYLIGHT };
});
