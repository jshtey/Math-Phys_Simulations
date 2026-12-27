/* Waves inside a solid shape: u_tt = c^2 (Laplacian of u) in three dimensions, on a grid of small cubes that are cut where the wall
   goes through them. The wave speed is 1 here; the page only sets how fast this clock runs, as on the surfaces.
   A shape is a function f(x, y, z), below 0 inside. Two kinds of wall:
     hard: nothing flows through it (no slope across the wall). Every cube keeps the part of its volume that is inside, and every side
           between two cubes the part of its area that is inside ("cut cells", a finite volume method).
     held: u = 0 on it. The wall sits at its true distance between two grid points, not at the nearest one.
   Both keep an energy exactly. The time steps are leapfrog, like everywhere in this sim. */
(function (root) {
  'use strict';
  const W2 = root.W2, S3 = 1 / Math.sqrt(3), CELLS = 200000, DEG = 3, SLIVER = 0.03;

  /* ---- the shapes: middle at the origin, farthest point at distance 1 ---- */
  const torus = (R, r) => (x, y, z) => Math.hypot(Math.hypot(x, y) - R, z) - r, TUBE = { R: 0.7, r: 0.3 }, CAN = { a: 0.6, b: 0.8 };
  const ringOf = (r, z, n = 72) => Array.from({ length: n }, (_, i) => [0, 1].map(d => { const a = (i + d) * 2 * Math.PI / n; return [r * Math.cos(a), r * Math.sin(a), z]; })).flat(2);
  const boxLines = (a, b, c) => { const out = []; for (const s of [-1, 1]) for (const t of [-1, 1]) out.push(-a, s * b, t * c, a, s * b, t * c, s * a, -b, t * c, s * a, b, t * c, s * a, t * b, -c, s * a, t * b, c); return out; };
  const SOLIDS = {
    cube: { name: 'Cube', half: [S3, S3, S3], f: (x, y, z) => Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) - S3, lines: boxLines(S3, S3, S3), box: [S3, S3, S3] },
    ball: { name: 'Sphere', half: [1, 1, 1], f: (x, y, z) => Math.sqrt(x * x + y * y + z * z) - 1, turned: Array.from({ length: 49 }, (_, i) => [Math.sin(i * Math.PI / 48), -Math.cos(i * Math.PI / 48)]) },
    can: { name: 'Cylinder', by: 3,   // so that its ends fall between cubes
      half: [CAN.a, CAN.a, CAN.b], f: (x, y, z) => Math.max(Math.hypot(x, y) - CAN.a, Math.abs(z) - CAN.b), turned: [[0, -CAN.b], [CAN.a, -CAN.b], null, [CAN.a, -CAN.b], [CAN.a, CAN.b], null, [CAN.a, CAN.b], [0, CAN.b]], lines: [...ringOf(CAN.a, CAN.b), ...ringOf(CAN.a, -CAN.b)] },
    cone: { name: 'Cone', half: [0.8, 0.8, 0.8], f: (x, y, z) => Math.max((Math.hypot(x, y) - 0.4 * (1 - z)) / Math.hypot(1, 0.4), -0.6 - z), turned: [[0, -0.6], [0.64, -0.6], null, [0.64, -0.6], [0, 1]], lines: ringOf(0.64, -0.6) },
    donut: { name: 'Donut', half: [1, 1, TUBE.r], f: torus(TUBE.R, TUBE.r), turned: Array.from({ length: 49 }, (_, i) => [TUBE.R + TUBE.r * Math.cos(i * Math.PI / 24), TUBE.r * Math.sin(i * Math.PI / 24)]) },
    pretzel: { name: 'Pretzel', typed: 'exp(9 (0.3 - sqrt((sqrt((x - 0.85)^2 + y^2) - 0.65)^2 + z^2))) + exp(9 (0.3 - sqrt((sqrt((x + 0.85)^2 + y^2) - 0.65)^2 + z^2))) > 1' },
    bumpy: { name: 'Bumpy cube', typed: 'x^4 + y^4 + z^4 - 1.6 (x^2 + y^2 + z^2) < -0.35' }
  };
  SOLIDS.cone.f = (x, y, z) => Math.max((Math.hypot(x, y) - 0.4 * (1 - z)) / Math.hypot(1, 0.4), -0.6 - z);

  // Any shape from an inequality, such as x^4 + y^4 + z^4 < 1. An equation means what is inside its surface.
  function typedSolid(text) {
    const m = text.replace(/≤/g, '<').replace(/≥/g, '>').split(/<=?|>=?/); if (m.length > 2) throw new Error('One < or > is enough.');
    const more = />/.test(text.replace(/≥/g, '>')); let g = W2.readEquation(m.length === 2 ? `${m[0]} = ${m[1]}` : text), sign = m.length === 2 && more ? -1 : 1; const L = 2;
    if (m.length === 1) { if (!/=/.test(text)) throw new Error('Use <, > or =, as in x^2 + y^2 + z^2 < 1.'); let out = 0; for (const x of [-L, L]) for (const y of [-L, L]) for (const z of [-L, L]) out += Math.sign(g(x, y, z)) || 0; if (out < 0) sign = -1; }
    const raw = (x, y, z) => { const v = sign * g(x, y, z); return Math.max(isFinite(v) ? v : 1, Math.abs(x) - L, Math.abs(y) - L, Math.abs(z) - L); };
    // Where it is and how large: look on a lattice, then slide out from its outermost points to the wall.
    const N = 72, h = 2 * L / N, inside = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) { const p = [-L + i * h, -L + j * h, -L + k * h]; if (raw(...p) < 0) inside.push(p); }
    if (inside.length < 40) throw new Error('Nothing is inside, for x, y and z between -2 and 2, or it is very small.');
    const out = (p, d) => { let a = 0, b = 1.8 * h; for (let t = 0; t < 14; t++) { const m = (a + b) / 2; if (raw(p[0] + m * d[0], p[1] + m * d[1], p[2] + m * d[2]) < 0) a = m; else b = m; } return p.map((v, e) => v + a * d[e]); }, axis = (d, s) => [0, 1, 2].map(e => e === d ? s : 0);
    const end = (d, s) => { let m = -Infinity; for (const p of inside) m = Math.max(m, s * p[d]); let e = m; for (const p of inside) if (s * p[d] > m - 1.5 * h) e = Math.max(e, s * out(p, axis(d, s))[d]); return s * e; };
    const lo = [0, 1, 2].map(d => end(d, -1)), hi = [0, 1, 2].map(d => end(d, 1)), mid = lo.map((v, d) => (v + hi[d]) / 2); let s = 0; for (const p of inside) s = Math.max(s, Math.hypot(...p.map((v, d) => v - mid[d])));
    for (const p of inside.filter(p => Math.hypot(...p.map((v, d) => v - mid[d])) > s - 1.5 * h)) { const q = p.map((v, d) => v - mid[d]), l = Math.hypot(...q); s = Math.max(s, Math.hypot(...out(p, q.map(v => v / l)).map((v, d) => v - mid[d]))); }
    return { name: 'Your own', half: hi.map((v, d) => 1.01 * (v - mid[d]) / s), f: (x, y, z) => raw(mid[0] + s * x, mid[1] + s * y, mid[2] + s * z) / s };
  }
  for (const k in SOLIDS) if (SOLIDS[k].typed) { const o = SOLIDS[k]; let made = null; const make = () => made || (made = typedSolid(o.typed)); Object.defineProperty(o, 'f', { get: () => make().f }); Object.defineProperty(o, 'half', { get: () => make().half }); }

  /* ---- a shape from a file of triangles (.stl or .obj) ---- */
  function readTriangles(buffer) {
    const text = () => new TextDecoder().decode(buffer), T = [], v = new DataView(buffer), n = buffer.byteLength > 84 ? v.getUint32(80, true) : 0;
    if (n && 84 + 50 * n === buffer.byteLength) { for (let t = 0; t < n; t++) for (let i = 0; i < 9; i++) T.push(v.getFloat32(84 + 50 * t + 12 + 4 * i, true)); return Float64Array.from(T); }
    const s = text(); if (/^\s*solid/.test(s) && /vertex/.test(s)) { for (const m of s.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) T.push(+m[1], +m[2], +m[3]); return Float64Array.from(T); }
    const P = []; for (const l of s.split('\n')) { const w = l.trim().split(/\s+/); if (w[0] === 'v') P.push([+w[1], +w[2], +w[3]]); else if (w[0] === 'f') { const q = w.slice(1).map(a => { const i = parseInt(a, 10); return P[i < 0 ? P.length + i : i - 1]; }); for (let i = 1; i + 1 < q.length; i++) if (q[0] && q[i] && q[i + 1]) T.push(...q[0], ...q[i], ...q[i + 1]); } }
    return Float64Array.from(T);
  }
  // The distance from each point of a lattice to the triangles, near them; the sign comes from counting how often a line to the outside
  // passes through the surface, along x, y and z, and taking the majority. So a few holes in the file do no harm.
  function meshSolid(T, name = 'From a file', cells = CELLS) {
    if (T.length < 36 || T.some(v => !isFinite(v))) throw new Error('No triangles found in this file.');
    const lo = [Infinity, Infinity, Infinity], hi = lo.map(() => -Infinity); for (let i = 0; i < T.length; i++) { lo[i % 3] = Math.min(lo[i % 3], T[i]); hi[i % 3] = Math.max(hi[i % 3], T[i]); }
    let far = 0; for (let i = 0; i < T.length; i += 3) far = Math.max(far, Math.hypot(T[i] - (lo[0] + hi[0]) / 2, T[i + 1] - (lo[1] + hi[1]) / 2, T[i + 2] - (lo[2] + hi[2]) / 2));
    if (!(far > 0)) throw new Error('No triangles found in this file.'); T = T.map((v, i) => (v - (lo[i % 3] + hi[i % 3]) / 2) / far); const half = lo.map((v, d) => Math.max(0.02, (hi[d] - v) / 2 / far));
    let vol = 0; for (let t = 0; t < T.length; t += 9) { const [a, b, c, d, e, f, g, h, i] = T.subarray(t, t + 9); vol += (a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)) / 6; } vol = Math.max(Math.abs(vol), 0.02 * 8 * half[0] * half[1] * half[2]);
    const G = frame(half, vol, cells), { h, n, at } = G, [A, B, C] = n.map(v => v + 1), band = 2 * h, F = new Float32Array(A * B * C).fill(band), turns = new Uint8Array(A * B * C), size = [A, B, C], step = [1, A, A * B];
    const cross = [0, 1, 2].map(d => { const e = (d + 1) % 3, g = (d + 2) % 3; return Array(size[e] * size[g]); });
    for (let t = 0; t < T.length; t += 9) {
      const P = [T.subarray(t, t + 3), T.subarray(t + 3, t + 6), T.subarray(t + 6, t + 9)], a = [0, 1, 2].map(d => Math.max(0, Math.ceil((Math.min(P[0][d], P[1][d], P[2][d]) - band - at[d]) / h))), b = [0, 1, 2].map(d => Math.min(size[d] - 1, Math.floor((Math.max(P[0][d], P[1][d], P[2][d]) + band - at[d]) / h)));
      const near = toTriangle(...P); for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) { const q = (k * B + j) * A + i, d = near(at[0] + i * h, at[1] + j * h, at[2] + k * h); if (d < F[q]) F[q] = d; }
      for (let d = 0; d < 3; d++) {   // where lines along d pass through this triangle
        const e = (d + 1) % 3, g = (d + 2) % 3, [p, q, r] = P, det = (q[e] - p[e]) * (r[g] - p[g]) - (q[g] - p[g]) * (r[e] - p[e]); if (Math.abs(det) < 1e-18) continue;
        for (let y = a[g]; y <= b[g]; y++) for (let x = a[e]; x <= b[e]; x++) { const X = at[e] + x * h + 1.234e-7 - p[e], Y = at[g] + y * h + 2.345e-7 - p[g], s = (X * (r[g] - p[g]) - Y * (r[e] - p[e])) / det, u = ((q[e] - p[e]) * Y - (q[g] - p[g]) * X) / det; if (s < 0 || u < 0 || s + u > 1) continue; (cross[d][y * size[e] + x] ||= []).push(p[d] + s * (q[d] - p[d]) + u * (r[d] - p[d])); }
      }
    }
    for (let d = 0; d < 3; d++) { const e = (d + 1) % 3, g = (d + 2) % 3; cross[d].forEach((list, w) => { list.sort((x, y) => x - y); const y = Math.floor(w / size[e]), x = w % size[e]; let i = 0, c = 0, q = x * step[e] + y * step[g]; for (; i < size[d]; i++, q += step[d]) { const v = at[d] + i * h; while (c < list.length && list[c] < v) c++; if (c % 2) turns[q]++; } }); }
    let inside = 0; for (let q = 0; q < F.length; q++) if (turns[q] >= 2) { F[q] = -F[q]; inside++; } if (inside < 60) throw new Error('This file’s surface doesn’t close around anything, or it is very thin.');
    const f = (x, y, z) => { x = (x - at[0]) / h; y = (y - at[1]) / h; z = (z - at[2]) / h; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); if (i < 0 || j < 0 || k < 0 || i >= A - 1 || j >= B - 1 || k >= C - 1) return band; const a = x - i, b = y - j, c = z - k, q = (k * B + j) * A + i, m = p => (1 - b) * ((1 - a) * F[p] + a * F[p + 1]) + b * ((1 - a) * F[p + A] + a * F[p + A + 1]); return (1 - c) * m(q) + c * m(q + A * B); };
    return { name, half, f, G };
  }
  function toTriangle(a, b, c) {   // the distance from a point to a triangle
    const ab = [0, 1, 2].map(i => b[i] - a[i]), ac = [0, 1, 2].map(i => c[i] - a[i]), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], d00 = dot(ab, ab), d01 = dot(ab, ac), d11 = dot(ac, ac), det = d00 * d11 - d01 * d01;
    const side = (p, d, dd, x, y, z) => { const t = dd ? Math.max(0, Math.min(1, ((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / dd)) : 0; return Math.hypot(x - p[0] - t * d[0], y - p[1] - t * d[1], z - p[2] - t * d[2]); }, bc = [0, 1, 2].map(i => c[i] - b[i]), dbc = dot(bc, bc);
    return (x, y, z) => { const p = [x - a[0], y - a[1], z - a[2]], d20 = dot(p, ab), d21 = dot(p, ac), s = (d11 * d20 - d01 * d21) / det, t = (d00 * d21 - d01 * d20) / det; if (det > 1e-24 && s >= 0 && t >= 0 && s + t <= 1) return Math.hypot(p[0] - s * ab[0] - t * ac[0], p[1] - s * ab[1] - t * ac[1], p[2] - s * ab[2] - t * ac[2]); return Math.min(side(a, ab, d00, x, y, z), side(a, ac, d11, x, y, z), side(b, bc, dbc, x, y, z)); };
  }

  /* ---- the grid ---- */
  // Cubes of side h around a box, a multiple of four each way with an empty border, so that coarser grids of the same shape fit onto it.
  function frame(half, volume, cells, by = 1) { const h0 = Math.cbrt(volume / cells), m = 4 * by * Math.max(3 / by, Math.round(half[0] / h0 / 2 / by)), h = 2 * half[0] / m, n = half.map((v, d) => (d ? 4 * Math.ceil(v / h / 2 - 1e-6) : m) + 8); return { h, n, at: n.map(v => -v * h / 2) }; }
  function volumeOf({ f, half }) { const N = 40, s = half.map(v => 2 * v / N); let c = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) if (f(-half[0] + (i + 0.5) * s[0], -half[1] + (j + 0.5) * s[1], -half[2] + (k + 0.5) * s[2]) < 0) c++; return Math.max(c, 20) * s[0] * s[1] * s[2]; }
  // The part of a square where f < 0, with f given at its corners in order around it, and straight lines between.
  function part(a, b, c, d) {
    const n = (a < 0) + (b < 0) + (c < 0) + (d < 0); if (n === 4) return 1; if (n === 0) return 0; const v = [a, b, c, d], X = [0, 1, 1, 0], Y = [0, 0, 1, 1]; let A = 0, x0, y0, xs, ys, on = false;
    const go = (x, y) => { if (on) A += x0 * y - x * y0; else { on = true; xs = x; ys = y; } x0 = x; y0 = y; };
    for (let i = 0; i < 4; i++) { const j = (i + 1) & 3; if (v[i] < 0) go(X[i], Y[i]); if ((v[i] < 0) !== (v[j] < 0)) { const t = v[i] / (v[i] - v[j]); go(X[i] + t * (X[j] - X[i]), Y[i] + t * (Y[j] - Y[i])); } }
    A += x0 * ys - xs * y0; return Math.abs(A) / 2;
  }

  // The part of a tetrahedron where a linear f < 0, from its values at the corners (the formula of the tetrahedron method for energy bands).
  function tet(a, b, c, d) {
    let t; if (a > b) { t = a; a = b; b = t; } if (c > d) { t = c; c = d; d = t; } if (a > c) { t = a; a = c; c = t; } if (b > d) { t = b; b = d; d = t; } if (b > c) { t = b; b = c; c = t; }
    if (d <= 0) return 1; if (a >= 0) return 0; if (b >= 0) return -a * a * a / ((b - a) * (c - a) * (d - a)); if (c <= 0) return 1 - d * d * d / ((d - a) * (d - b) * (d - c));
    const e = b - a; return (e * e - 3 * e * b + 3 * b * b + (c - a + d - b) / ((c - b) * (d - b)) * b * b * b) / ((c - a) * (d - a));
  }
  // The same for a cube, cut into six around its diagonal, both ways round for symmetry.
  const six = (a, b, c, d, e, f, g, h) => (tet(a, g, b, c) + tet(a, g, c, d) + tet(a, g, d, h) + tet(a, g, h, e) + tet(a, g, e, f) + tet(a, g, f, b)) / 6;
  const cubePart = (a0, a1, a2, a3, b0, b1, b2, b3) => (six(a0, a1, a2, a3, b0, b1, b2, b3) + six(a1, a2, a3, a0, b1, b2, b3, b0) + six(a2, a3, a0, a1, b2, b3, b0, b1) + six(a3, a0, a1, a2, b3, b0, b1, b2)) / 4;

  // held: u = 0 on the wall. coarse: 2 or 4 for the same shape on cubes that much larger.
  function SolidSim(solid, { held = false, cells = CELLS, coarse = 1, times = 1 } = {}) {
    const f = solid.f; let { h, n, at } = solid.G || frame(solid.half, volumeOf(solid), cells, solid.by); h *= coarse; n = n.map(v => v / coarse); if (times > 1) { h /= times; n = n.map(v => (v - 8) * times + 8); at = n.map(v => -v * h / 2); }   // times: as in card.js
    const [nx, ny, nz] = n, N = nx * ny * nz, sx = 1, sy = nx, sz = nx * ny, mass = new Float32Array(N), wx = new Float32Array(N), wy = new Float32Array(N), wz = new Float32Array(N), wall = new Float32Array(N);   // w: between a cube and the next one along x, y, z
    const X = i => at[0] + (i + 0.5) * h, Y = j => at[1] + (j + 0.5) * h, Z = k => at[2] + (k + 0.5) * h, A = nx + 1, B = ny + 1;
    if (!held) {
      const F = new Float32Array(A * B * (nz + 1)); for (let k = 0, q = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) F[q++] = f(at[0] + i * h, at[1] + j * h, at[2] + k * h) || 1e-12;
      const O = A * B, e = h * 1e-5; for (let q = 0; q < F.length; q++) if (Math.abs(F[q]) < e) F[q] = -1e-9;   // a corner on the wall counts as inside, so that the cube's edges stay sharp
      for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const c = (k * B + j) * A + i, q = k * sz + j * sy + i, a0 = F[c], a1 = F[c + 1], a2 = F[c + A + 1], a3 = F[c + A], b0 = F[c + O], b1 = F[c + O + 1], b2 = F[c + O + A + 1], b3 = F[c + O + A], neg = (a0 < 0) + (a1 < 0) + (a2 < 0) + (a3 < 0) + (b0 < 0) + (b1 < 0) + (b2 < 0) + (b3 < 0); if (!neg || Math.min(a0, a1, a2, a3, b0, b1, b2, b3) > -1e-8) continue;
        if (neg === 8) { mass[q] = 1; wx[q] = wy[q] = wz[q] = 1; continue; }
        wx[q] = part(a1, a2, b2, b1); wy[q] = part(a3, a2, b2, b3); wz[q] = part(b0, b1, b2, b3);
        mass[q] = cubePart(a0, a1, a2, a3, b0, b1, b2, b3);
      }
      // A sliver of a cube would force tiny time steps, so it is joined to the neighbor it opens to most.
      const small = []; for (let q = 0; q < N; q++) if (mass[q] > 0 && mass[q] < SLIVER) small.push(q); small.sort((a, b) => mass[a] - mass[b]);
      for (const q of small) { if (mass[q] >= SLIVER) continue; const L = [[wx[q], q + sx], [wx[q - sx], q - sx], [wy[q], q + sy], [wy[q - sy], q - sy], [wz[q], q + sz], [wz[q - sz], q - sz]]; let best = L[0]; for (const o of L) if (o[0] > best[0] && mass[o[1]] > 0) best = o; if (best[0] > 0 && mass[best[1]] > 0) mass[best[1]] += mass[q]; mass[q] = 0; wx[q] = wy[q] = wz[q] = wx[q - sx] = wy[q - sy] = wz[q - sz] = 0; }
      for (let q = sz; q < N - sz; q++) { if (!(mass[q] && mass[q + sx])) wx[q] = 0; if (!(mass[q] && mass[q + sy])) wy[q] = 0; if (!(mass[q] && mass[q + sz])) wz[q] = 0; if (mass[q] && !(wx[q] || wx[q - sx] || wy[q] || wy[q - sy] || wz[q] || wz[q - sz])) mass[q] = 0; }
    } else {
      const F = new Float32Array(N); for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) F[q] = i && j && k && i < nx - 1 && j < ny - 1 && k < nz - 1 ? f(X(i), Y(j), Z(k)) : 1;
      // How far the wall is from the point q toward its neighbor, in steps: straight-line guess, then halving.
      const reach = (i, j, k, dx, dy, dz) => { let a = 0, b = 1; for (let t = 0; t < 12; t++) { const m = (a + b) / 2; if (f(X(i) + dx * m * h, Y(j) + dy * m * h, Z(k) + dz * m * h) < 0) a = m; else b = m; } return Math.max(0.1, (a + b) / 2); };
      for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = k * sz + j * sy + i; if (F[q] >= 0) continue; mass[q] = 1; for (const [s, w, dx, dy, dz] of [[sx, wx, 1, 0, 0], [sy, wy, 0, 1, 0], [sz, wz, 0, 0, 1]]) { if (F[q + s] < 0) w[q] = 1; else wall[q] += 1 / reach(i, j, k, dx, dy, dz); if (F[q - s] >= 0) wall[q] += 1 / reach(i, j, k, -dx, -dy, -dz); } }
    }
    // rows: from where to where each line of cubes along x is inside.
    const rows = [], inv = new Float64Array(N); let top = 0, live = 0, volume = 0; const hh = h * h;
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) { let a = -1, b = -1; const o = k * sz + j * sy; for (let i = 1; i < nx - 1; i++) { const q = o + i; if (!mass[q]) continue; if (a < 0) a = q; b = q + 1; live++; volume += mass[q]; inv[q] = 1 / (mass[q] * hh); top = Math.max(top, (2 * (wx[q] + wx[q - 1] + wy[q] + wy[q - sy] + wz[q] + wz[q - sz]) + wall[q]) * inv[q]); } if (a >= 0) rows.push(a, b); }
    if (!live) throw new Error('Nothing is inside this shape.');
    volume *= h ** 3; const row = Uint32Array.from(rows);
    // Separate pieces: waves can't cross between them. With hard walls nothing pulls back a change of a whole piece, so each pull has its average taken out.
    const piece = new Int32Array(N).fill(-1), whole = []; { const stack = new Uint32Array(live); for (let q0 = 0; q0 < N; q0++) if (mass[q0] && piece[q0] < 0) { const id = whole.length; let c = 0, m = 0; stack[c++] = q0; piece[q0] = id; while (c) { const q = stack[--c]; m += mass[q]; for (const [s, w] of [[sx, wx], [sy, wy], [sz, wz]]) { if (w[q] && piece[q + s] < 0) { piece[q + s] = id; stack[c++] = q + s; } if (w[q - s] && piece[q - s] < 0) { piece[q - s] = id; stack[c++] = q - s; } } } whole.push(m); } }
    const s = { solid, held, h, n, at, N, mass, live, volume, row, piece, whole, top, damp: 0, mu2: 0, time: 0, dt: 0.95 * 2 / Math.sqrt(top), u: new Float64Array(N), prev: new Float64Array(N), X, Y, Z, w: [wx, wy, wz], wall };
    let next = new Float64Array(N);
    // out = a * (Laplacian of u) + b * u + c * v + e * out: the one loop that everything here is made of.
    const go = s.go = (u, out, a, b, c = 0, v = u) => {
      for (let r = 0; r < row.length; r += 2) for (let q = row[r], end = row[r + 1]; q < end; q++) {
        const x = u[q]; out[q] = a * inv[q] * (wx[q] * (u[q + 1] - x) + wx[q - 1] * (u[q - 1] - x) + wy[q] * (u[q + sy] - x) + wy[q - sy] * (u[q - sy] - x) + wz[q] * (u[q + sz] - x) + wz[q - sz] * (u[q - sz] - x) - wall[q] * x) + b * x + c * v[q];
      }
      return out;
    };
    s.lap = (u, out) => go(u, out, 1, 0);
    s.step = () => { const { u, prev, dt, mu2 } = s, g = s.damp * dt, A = 1 / (1 + g), r = dt * dt; go(u, next, r * A, (2 - r * mu2) * A, -(1 - g) * A, prev); s.prev = u; s.u = next; next = prev; s.time += dt; };
    // Leapfrog's limit when Klein-Gordon pulls back too.
    s.mostPull = Math.sqrt(4 / s.dt ** 2 - top);
    // Heat: the Runge-Kutta-Legendre method, several small stages for one long step (t in units of 1 / alpha).
    let y1 = null, y2 = null;
    s.heat = t => {
      y1 = y1 || new Float64Array(N); const m = Math.max(2, Math.ceil((Math.sqrt(1 + 4 * t * top / 0.95) - 1) / 2)), w = 2 / (m * m + m); let a = s.u, b = go(s.u, y1, w * t, 1), c = next; y2 = y2 || new Float64Array(N); const first = s.u, room = [next, y2, y1];
      for (let j = 2; j <= m; j++) { const mu = (2 * j - 1) / j; c = room.find(o => o !== a && o !== b); go(b, c, mu * w * t, mu, (1 - j) / j, a); a = b; b = c; }
      const free = [first, ...room].filter(o => o !== b); s.u = b; s.prev = free[0]; for (let r = 0; r < row.length; r += 2) for (let q = row[r]; q < row[r + 1]; q++) s.prev[q] = b[q]; next = free[1]; [y1, y2] = [free[2], null]; s.time += t;
    };
    s.reset = () => { s.u.fill(0); s.prev.fill(0); s.time = 0; };
    // Add a shape that is at rest now. Waves add, so whatever is moving already carries on.
    s.add = (f, k = 1) => { const a = go(f, new Float64Array(N), 1, -s.mu2), r = 0.5 * s.dt * s.dt; for (let q = 0; q < N; q++) if (mass[q]) { s.u[q] += k * f[q]; s.prev[q] += k * (f[q] + r * a[q]); } };
    s.energy = () => { const { u, prev, dt, mu2 } = s, L = go(u, new Float64Array(N), 1, -mu2); let e = 0; for (let q = 0; q < N; q++) if (mass[q]) e += mass[q] * (((u[q] - prev[q]) / dt) ** 2 - prev[q] * L[q]); return e * h ** 3 / 2; };
    s.dot = (f, g) => { let a = 0; for (let r = 0; r < row.length; r += 2) for (let q = row[r]; q < row[r + 1]; q++) a += mass[q] * f[q] * g[q]; return a * h ** 3; };
    s.sample = f => { const o = new Float64Array(N); for (let r = 0; r < row.length; r += 2) for (let q = row[r]; q < row[r + 1]; q++) if (mass[q]) { const i = q % nx, k = Math.floor(q / sz), j = Math.floor(q / nx) - k * ny; o[q] = f(X(i), Y(j), Z(k)); } return o; };
    s.cell = p => { const i = p.map((v, d) => Math.floor((v - at[d]) / h)); return i.some((v, d) => v < 0 || v >= n[d]) ? -1 : i[2] * sz + i[1] * nx + i[0]; };
    s.nearest = p => { const c = s.cell(p); if (c >= 0 && mass[c]) return c; const o = p.map((v, d) => Math.floor((v - at[d]) / h)); let best = -1, far = Infinity; for (let k = -3; k <= 3; k++) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const a = o[0] + i, b = o[1] + j, c = o[2] + k; if (a < 1 || b < 1 || c < 1 || a >= nx - 1 || b >= ny - 1 || c >= nz - 1) continue; const q = c * sz + b * nx + a; if (!mass[q]) continue; const d = (X(a) - p[0]) ** 2 + (Y(b) - p[1]) ** 2 + (Z(c) - p[2]) ** 2; if (d < far) { far = d; best = q; } } return best; };
    // A smooth ball around the point p, 1 high: exp(-d^2 / (2 r^2)), as on the surfaces, over what can be reached inside the shape without
    // leaving 3 r. So a pull on one side of a thin gap doesn't touch the other side. Next to a held wall it is flattened to meet the wall.
    s.bump = (p, r) => {
      const out = new Float64Array(N), q0 = s.nearest(p); if (q0 < 0) return null; const foot = Math.exp(-4.5), seen = new Uint8Array(N), list = [q0], cells = []; seen[q0] = 1;
      for (let c = 0; c < list.length; c++) {
        const q = list[c], i = q % nx, k = Math.floor(q / sz), j = Math.floor(q / nx) - k * ny, x = X(i), y = Y(j), z = Z(k), d2 = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2; if (d2 > 9 * r * r && c) continue;
        let v = Math.max(0, (Math.exp(-d2 / (2 * r * r)) - foot) / (1 - foot)); if (held && v) { const e = h / 4, g = f(x, y, z), S = Math.hypot(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)) / (2 * e), D = S ? -g / S : 1; v *= 1 - Math.exp(-((D / (0.6 * r)) ** 2)); }
        out[q] = v; cells.push(q); for (const [t, w] of [[sx, wx], [sy, wy], [sz, wz]]) { if (w[q] && !seen[q + t]) { seen[q + t] = 1; list.push(q + t); } if (w[q - t] && !seen[q - t]) { seen[q - t] = 1; list.push(q - t); } }
      }
      s.level(out, piece[q0]); return out;
    };
    // The same ball for card.js, whose cubes are `times` times smaller: for each cube here, whether it is reached, the average to take out, and the distance to a held wall.
    s.reachOf = (p, r, times = 1) => {
      const q0 = s.nearest(p); if (q0 < 0) return null; const out = new Float32Array(4 * N), seen = new Uint8Array(N), list = [q0], foot = Math.exp(-4.5), far2 = (3 * r + h) ** 2; seen[q0] = 1; let sum = 0;
      for (let c = 0; c < list.length; c++) {
        const q = list[c], k = Math.floor(q / sz), j = Math.floor(q / nx) - k * ny, i = q % nx, x = X(i) - p[0], y = Y(j) - p[1], z = Z(k) - p[2]; if (x * x + y * y + z * z > far2 && c) continue; out[4 * q] = 1;
        if (!held) for (let a = 0; a < times; a++) for (let b = 0; b < times; b++) for (let e = 0; e < times; e++) { const o = v => h * ((v + 0.5) / times - 0.5), d2 = (x + o(a)) ** 2 + (y + o(b)) ** 2 + (z + o(e)) ** 2; if (d2 < 9 * r * r) sum += mass[q] * (Math.exp(-d2 / (2 * r * r)) - foot) / (1 - foot) / times ** 3; }
        for (const [t, w] of [[sx, wx], [sy, wy], [sz, wz]]) { if (w[q] && !seen[q + t]) { seen[q + t] = 1; list.push(q + t); } if (w[q - t] && !seen[q - t]) { seen[q - t] = 1; list.push(q - t); } }
      }
      // Cubes outside, right beside: small cubes in them can still be inside.
      const reached = list.filter(q => out[4 * q]), id = piece[q0], mean = held ? 0 : sum / whole[id]; for (const q of reached) for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const o = q + c * sz + b * sy + a; if (!mass[o]) out[4 * o] = 1; }
      if (mean) { const beside = whole.length > 1; for (let q = 0; q < N; q++) if (!beside || piece[q] === id) out[4 * q + 1] = mean; if (beside) for (let q = sz + sy + 1; q < N - sz - sy - 1; q++) if (!mass[q]) for (const t of [1, -1, sy, -sy, sz, -sz]) if (piece[q + t] === id) { out[4 * q + 1] = mean; break; } }
      if (held) { const e = h / 4; for (let q = sz + sy + 1; q < N - sz - sy - 1; q++) if (out[4 * q]) { const i = q % nx, k = Math.floor(q / sz), j = Math.floor(q / nx) - k * ny, x = X(i), y = Y(j), z = Z(k), S = Math.hypot(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)) / (2 * e); out[4 * q + 2] = S ? -f(x, y, z) / S : 1; } }
      return out;
    };
    s.level = (f, only = -1) => { if (held) return f; const sum = new Float64Array(whole.length); for (let q = 0; q < N; q++) if (mass[q]) sum[piece[q]] += mass[q] * f[q]; for (let q = 0; q < N; q++) if (mass[q] && (only < 0 || piece[q] === only)) f[q] -= sum[piece[q]] / whole[piece[q]]; return f; };
    return s;
  }

  /* ---- harmonics ----
     With a formula: the cube, the ball and the cylinder, for both kinds of wall. */
  const zerosOf = (f, count, from) => { const out = []; let a = from, fa = f(a); while (out.length < count) { const b = a + 0.1, fb = f(b); if (fa * fb < 0) { let lo = a, hi = b, fl = fa; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2, v = f(m); if (fl * v <= 0) hi = m; else { lo = m; fl = v; } } out.push((lo + hi) / 2); } a = b; fa = fb; } return out; };
  const memo = {}, keep = (k, make) => memo[k] || (memo[k] = make());
  // The n-th place (n = 1, 2, ...) where the slope of j_l or J_m is 0, not counting x = 0.
  const sphFlat = (l, n) => keep(`s${l},${n}`, () => zerosOf(x => l / x * W2.sphJ(l, x) - W2.sphJ(l + 1, x), n, l ? 0.5 * l : 1)[n - 1]), besselFlat = (m, n) => keep(`b${m},${n}`, () => zerosOf(x => m / x * W2.besselJ(m, x) - W2.besselJ(m + 1, x), n, m ? 0.5 * m : 1)[n - 1]);
  const sup = n => (n === 1 ? '' : n), turnName = m => m ? ` cos(${sup(m)}<i>φ</i>)` : '';
  const SOLVED = {
    cube: {
      names: ['Along x', 'Along y', 'Along z'], first: h => h ? [2, 1, 1] : [2, 1, 0], range: h => [() => h ? [1, 8] : [0, 8], () => h ? [1, 8] : [0, 8], () => h ? [1, 8] : [0, 8]],
      k: (h, a, b, c) => Math.PI / (2 * S3) * Math.hypot(a, b, c), f: (h, ...n) => { const w = n.map(v => v * Math.PI / (2 * S3)), g = h ? Math.sin : Math.cos; return (x, y, z) => g(w[0] * (x + S3)) * g(w[1] * (y + S3)) * g(w[2] * (z + S3)); },
      say: (h, ...n) => n.map((v, d) => v ? `${h ? 'sin' : 'cos'}(${sup(v)}π<i>${'xyz'[d]}</i>/<i>a</i>)` : '').filter(Boolean).join(' '), all: h => { const o = []; for (let a = h; a < 9; a++) for (let b = h; b < 9; b++) for (let c = h; c < 9; c++) if (a + b + c) o.push([a, b, c]); return o; }
    },
    ball: {
      names: ['Shells, n', 'Degree, l', 'Order, m'], first: () => [1, 2, 1], range: h => [() => [1, 5], () => [0, 8], n => [0, n[1]]],
      k: (h, n, l) => h ? W2.sphZero(l, n) : sphFlat(l, n), f: (h, n, l, m) => { const k = h ? W2.sphZero(l, n) : sphFlat(l, n); return (x, y, z) => { const r = Math.sqrt(x * x + y * y + z * z); return r < 1e-9 ? (l ? 0 : W2.harmonic(0, 0, 0, 0, 1)) : W2.sphJ(l, k * r) * W2.harmonic(l, m, x / r, y / r, z / r); }; },
      say: (h, n, l, m) => `Spherical Bessel function <i>j</i><sub>${l}</sub>(${(h ? W2.sphZero(l, n) : sphFlat(l, n)).toFixed(3)} <i>r</i>) times <i>Y</i><sub>${l}</sub><sup>${m}</sup>`, all: () => { const o = []; for (let n = 1; n < 5; n++) for (let l = 0; l < 9; l++) for (let m = -l; m <= l; m++) o.push([n, l, m]); return o; }
    },
    can: {
      names: ['Lines across, m', 'Circles, n', 'Along z'], first: h => h ? [1, 1, 2] : [1, 1, 1], range: h => [() => [0, 6], () => h ? [1, 5] : [0, 5], () => h ? [1, 8] : [0, 8]],
      // With hard walls n counts from 0: m = 0, n = 0 is flat across the cylinder.
      q: (h, m, n) => h ? W2.besselZero(m, n) / CAN.a : m ? besselFlat(m, n + 1) / CAN.a : n ? besselFlat(0, n) / CAN.a : 0, k: (h, m, n, p) => Math.hypot(SOLVED.can.q(h, m, n), p * Math.PI / (2 * CAN.b)),
      f: (h, m, n, p, turned) => { const q = SOLVED.can.q(h, m, n), w = p * Math.PI / (2 * CAN.b), g = h ? Math.sin : Math.cos; return (x, y, z) => W2.besselJ(m, q * Math.hypot(x, y)) * (turned ? Math.sin : Math.cos)(m * Math.atan2(y, x)) * g(w * (z + CAN.b)); },
      say: (h, m, n, p) => `Bessel function <i>J</i><sub>${m}</sub>(${(SOLVED.can.q(h, m, n) * CAN.a).toFixed(3)} <i>r</i>/<i>a</i>)${turnName(m)}${p ? ` ${h ? 'sin' : 'cos'}(${sup(p)}π<i>z</i>/<i>L</i>)` : ''}`, all: h => { const o = []; for (let m = 0; m < 7; m++) for (let n = h; n < 6; n++) for (let p = h; p < 9; p++) if (m + n + p) { o.push([m, n, p]); if (m) o.push([m, n, p, 1]); } return o; }
    }
  };
  // The lowest `count` of them, by k.
  const listed = (id, held, count) => SOLVED[id].all(+held).map(n => ({ n, k: SOLVED[id].k(held, ...n) })).sort((a, b) => a.k - b.k).slice(0, count);

  // For any other shape: the lowest shapes with -lap f = k^2 f on a coarse grid. Start with random ones; again and again apply a polynomial of
  // the Laplacian that makes the low ones grow (Chebyshev's), and take the best mixes (Rayleigh-Ritz). First on cubes four times as large,
  // then on cubes twice as large. A generator, so that the page can do it in small pieces.
  function* solidModes(solid, opt, count) {
    const four = SolidSim(solid, { ...opt, coarse: 4 }); yield; const big = SolidSim(solid, { ...opt, coarse: 2 }); yield;
    const a = yield* lowest(four, count), b = yield* lowest(big, count, a.all.map(f => finer(four, big, f)), { cut: a.cut, good: 5e-3 }); return { big, modes: b.map(({ k, f }) => ({ k, f })) };
  }
  // One of them on the fine grid that the waves run on: carried over, then smoothed by the same kind of polynomial. k comes from the fine grid.
  function polish(big, fine, f, k) {
    let a = finer(big, fine, f), o = new Float64Array(fine.N); fine.level(a); const top = fine.top, cut = 1.3 * k * k, c = (top + cut) / 2, e = (top - cut) / 2, deg = Math.ceil(3 * Math.sqrt(top / cut)); let b = fine.go(a, new Float64Array(fine.N), 1 / e, c / e);
    for (let d = 2; d <= deg; d++) { fine.go(b, o, 2 / e, 2 * c / e, -1, a); [a, b, o] = [b, o, a]; } let m = 0; for (const v of b) if (Math.abs(v) > Math.abs(m) * (1 + 1e-9)) m = v; for (let q = 0; q < b.length; q++) b[q] /= m;
    return { f: b, k: Math.sqrt(-fine.dot(b, fine.lap(b, o)) / fine.dot(b, b)) };
  }
  function* lowest(sim, count, start, { rounds = 12, good = 2e-3, cut = 0 } = {}) {
    const { N, row, mass, whole, held } = sim, h3 = sim.h ** 3, null_ = held ? 0 : whole.length, room = count + Math.max(8, Math.round(count / 4)) + null_; let seed = 11; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
    let Q = Array.from({ length: room }, (_, j) => { if (start && start[j]) return start[j]; const f = new Float64Array(N); for (let q = 0; q < N; q++) if (mass[q]) f[q] = chance(); return f; }), best = null; cut = cut || (6 * Math.PI ** 2 * 1.5 * room / sim.volume) ** (2 / 3); const t = [new Float64Array(N), new Float64Array(N)];
    const inner = (f, g) => { let a = 0; for (let r = 0; r < row.length; r += 2) for (let q = row[r], e = row[r + 1]; q < e; q++) a += mass[q] * f[q] * g[q]; return a * h3; };
    for (let turn = 0; ; turn++) {
      { const top = sim.top * 1.001, c = (top + cut) / 2, e = (top - cut) / 2, deg = Math.min(90, Math.ceil(DEG * Math.sqrt(top / cut))); for (let j = 0; j < room; j++) { let a = Q[j], b = sim.go(a, new Float64Array(N), 1 / e, c / e), o = t[0]; for (let d = 2; d <= deg; d++) { sim.go(b, o, 2 / e, 2 * c / e, -1, a); const w = a; a = b; b = o; o = d === 2 && w === Q[j] ? t[1] : w; if (d % 12 === 0) yield; } Q[j] = Float64Array.from(b); let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); for (let q = 0; q < N; q++) Q[j][q] /= m; yield; } }
      // Perpendicular, twice; then the small matrix.
      for (let pass = 0; pass < 2; pass++) for (let j = 0; j < room; j++) { const f = Q[j]; for (let i = 0; i < j; i++) { const g = Q[i], a = inner(f, g); for (let r = 0; r < row.length; r += 2) for (let q = row[r], e = row[r + 1]; q < e; q++) f[q] -= a * g[q]; } const a = 1 / Math.sqrt(inner(f, f)); for (let q = 0; q < N; q++) f[q] *= a; yield; }
      const L = []; for (const f of Q) { L.push(sim.lap(f, new Float64Array(N))); yield; } const A = Q.map(() => new Float64Array(room)); for (let i = 0; i < room; i++) { for (let j = 0; j <= i; j++) A[i][j] = A[j][i] = -inner(Q[i], L[j]); yield; }
      const { value, V } = yield* W2.jacobi(A), order = value.map((_, i) => i).sort((a, b) => value[a] - value[b]), R = []; let worst = 0;
      for (let o = 0; o < room; o++) { const f = new Float64Array(N), g = o < count + null_ ? new Float64Array(N) : null; for (let j = 0; j < room; j++) { const a = V[j][order[o]], p = Q[j], l = L[j]; if (Math.abs(a) < 1e-14) continue; if (g) for (let r = 0; r < row.length; r += 2) for (let q = row[r], e = row[r + 1]; q < e; q++) { f[q] += a * p[q]; g[q] += a * l[q]; } else for (let r = 0; r < row.length; r += 2) for (let q = row[r], e = row[r + 1]; q < e; q++) f[q] += a * p[q]; } R.push(f); if (g) { const v = value[order[o]]; let m = 0; for (let q = 0; q < N; q++) if (mass[q]) m += mass[q] * (g[q] + v * f[q]) ** 2; worst = Math.max(worst, Math.sqrt(m * h3) / Math.max(v, value[order[null_]])); } yield; }
      Q = R; cut = value[order[room - 1]] * 1.02; best = order.slice(null_, null_ + count).map((o, i) => ({ k: Math.sqrt(Math.max(0, value[o])), f: Q[i + null_] })); best.worst = worst; best.all = Q; best.turns = turn + 1; best.cut = cut;
      if (worst < good || turn >= rounds) { if (worst > 0.05) throw new Error('The harmonics of this shape did not settle.'); return best; }
    }
  }
  // From the coarse grid to the fine one: straight lines between the middles of the large cubes; beside a wall, only the ones inside count.
  function finer(big, fine, f) {
    const o = new Float64Array(fine.N), [nx, ny, nz] = fine.n, [mx, my] = big.n, B = mx * my;
    for (let r = 0; r < fine.row.length; r += 2) for (let q = fine.row[r]; q < fine.row[r + 1]; q++) { if (!fine.mass[q]) continue; const i = q % nx, k = Math.floor(q / (nx * ny)), j = Math.floor(q / nx) - k * ny, a = i >> 1, b = j >> 1, c = k >> 1, da = i & 1 ? 1 : -1, db = (j & 1 ? 1 : -1) * mx, dc = (k & 1 ? 1 : -1) * B, p = c * B + b * mx + a; let v = 0, w = 0; for (let t = 0; t < 8; t++) { const e = p + (t & 1 ? da : 0) + (t & 2 ? db : 0) + (t & 4 ? dc : 0), g = (t & 1 ? 0.25 : 0.75) * (t & 2 ? 0.25 : 0.75) * (t & 4 ? 0.25 : 0.75); if (big.mass[e] || fine.held) { v += g * f[e]; w += g; } } o[q] = w ? v / w : 0; }
    void nz; return o;
  }
  // How much of each mode (on the coarse grid) is in heights on the fine grid.
  function gathering(big, fine, modes) {
    const at = new Uint32Array(big.live), F = modes.map(m => new Float32Array(big.live)); { let c = 0; for (let q = 0; q < big.N; q++) if (big.mass[q]) { at[c] = q; modes.forEach((m, j) => { F[j][c] = m.f[q]; }); c++; } }
    const [nx, ny] = fine.n, [mx, my] = big.n, h3 = fine.h ** 3, box = new Float64Array(big.N);
    const sum = u => { box.fill(0); const { row, mass } = fine; for (let r = 0; r < row.length; r += 2) { const a = row[r], k = Math.floor(a / (nx * ny)), j = Math.floor(a / nx) - k * ny, o = (k >> 1) * mx * my + (j >> 1) * mx, s = a - a % nx; for (let q = a; q < row[r + 1]; q++) box[o + ((q - s) >> 1)] += mass[q] * u[q]; } return Float64Array.from(at, q => box[q]); };
    return function* (p, u) { const a = sum(p), b = sum(u), n = a.length, P = new Float64Array(F.length), U = new Float64Array(F.length); yield; for (let j = 0; j < F.length; j++) { const f = F[j]; let x = 0, y = 0; for (let i = 0; i < n; i++) { x += f[i] * a[i]; y += f[i] * b[i]; } P[j] = x * h3; U[j] = y * h3; if (j % 10 === 9) yield; } return [P, U]; };
  }
  Object.assign(W2, { SOLIDS, SOLVED, SolidSim, typedSolid, readTriangles, meshSolid, sphFlat, besselFlat, listed, lowest, solidModes, polish, finer, gathering, CELLS, SLIVER, part, cubePart });
  if (typeof module !== 'undefined') module.exports = W2;
})(typeof window === 'undefined' ? globalThis : window);
