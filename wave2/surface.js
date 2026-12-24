/* The wave equation u_tt = c^2 (Laplacian of u) on any surface made of triangles.
   Space: linear finite elements. The Laplacian becomes the "cotangent" weights
   between neighboring points, and each point carries a third of the area around it.
   Time: leapfrog, as in wave-physics.js. The wave speed is 1 here;
   the page only sets how fast this clock runs. */
(function (root) {
  'use strict';

  // A disc of radius 1: a center point, then rings of 6, 12, 18 ... points.
  function discMesh(rings) {
    const pos = [0, 0, 0], tri = [], first = k => (k ? 1 + 3 * k * (k - 1) : 0);
    for (let k = 1; k <= rings; k++) for (let i = 0; i < 6 * k; i++) {
      const a = (i / (6 * k)) * 2 * Math.PI;
      pos.push(k / rings * Math.cos(a), k / rings * Math.sin(a), 0);
    }
    for (let k = 1; k <= rings; k++) {
      const out = i => first(k) + i % (6 * k), inn = i => (k === 1 ? 0 : first(k - 1) + i % (6 * (k - 1)));
      for (let s = 0; s < 6; s++) for (let i = 0; i < k; i++) {
        const o = s * k + i, q = s * (k - 1) + i;
        tri.push(out(o), out(o + 1), inn(q));
        if (i < k - 1) tri.push(inn(q), out(o + 1), inn(q + 1));
      }
    }
    const n = pos.length / 3, fixed = new Uint8Array(n);
    fixed.fill(1, first(rings));
    return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri), n, fixed };
  }

  // A sphere of radius 1: an icosahedron with each edge cut into `cuts` parts, pushed out to the sphere.
  function sphereMesh(cuts) {
    const t = (1 + Math.sqrt(5)) / 2, L = Math.hypot(1, t);
    const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v => v.map(x => x / L));
    const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const pos = [], tri = [], seen = new Map();
    // Equal angles along the edges keep the triangles close to one size.
    const slerp = (a, b, s) => { const w = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])); if (w < 1e-9) return a; const p = Math.sin((1 - s) * w) / Math.sin(w), q = Math.sin(s * w) / Math.sin(w); return [0, 1, 2].map(i => p * a[i] + q * b[i]); };
    const point = (A, B, C, i, j) => {
      const k = cuts - i - j;   // weights i, j, k for A, B, C: take the mean of the three ways of sliding there
      const p = [0, 0, 0], add = (P, Q, R, y, z) => {
        const far = (y + z) / cuts, g = y + z ? slerp(slerp(P, Q, far), slerp(P, R, far), z / (y + z)) : P;
        for (let d = 0; d < 3; d++) p[d] += g[d];
      };
      add(A, B, C, j, k); add(B, C, A, k, i); add(C, A, B, i, j);
      const len = Math.hypot(...p), v = p.map(x => x / len), key = v.map(x => Math.round(x * 1e5) + 0).join();
      if (!seen.has(key)) { seen.set(key, pos.length / 3); pos.push(...v); }
      return seen.get(key);
    };
    for (const [a, b, c] of F) for (let i = 0; i < cuts; i++) for (let j = 0; j < cuts - i; j++) {
      const p = (x, y) => point(V[a], V[b], V[c], x, y);
      tri.push(p(i, j), p(i + 1, j), p(i, j + 1));
      if (i + j < cuts - 1) tri.push(p(i + 1, j), p(i + 1, j + 1), p(i, j + 1));
    }
    const n = pos.length / 3;
    for (let q = 0; q < tri.length; q += 3) {   // make every triangle face outwards
      const [A, B, C] = [0, 1, 2].map(k => pos.slice(3 * tri[q + k], 3 * tri[q + k] + 3)), u = [0, 1, 2].map(d => B[d] - A[d]), v = [0, 1, 2].map(d => C[d] - A[d]);
      if ((u[1] * v[2] - u[2] * v[1]) * A[0] + (u[2] * v[0] - u[0] * v[2]) * A[1] + (u[0] * v[1] - u[1] * v[0]) * A[2] < 0) [tri[q + 1], tri[q + 2]] = [tri[q + 2], tri[q + 1]];
    }
    return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri), n, fixed: new Uint8Array(n) };
  }

  function SurfaceSim(mesh) {
    const { pos, tri, n, fixed } = mesh, mass = new Float64Array(n), links = Array.from({ length: n }, () => new Map());
    for (let q = 0; q < tri.length; q += 3) for (let k = 0; k < 3; k++) {
      const a = tri[q + k], b = tri[q + (k + 1) % 3], c = tri[q + (k + 2) % 3];
      const u = [0, 1, 2].map(d => pos[3 * a + d] - pos[3 * c + d]), v = [0, 1, 2].map(d => pos[3 * b + d] - pos[3 * c + d]);
      const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], cross = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
      const w = dot / cross / 2;   // half the cotangent of the angle at c, facing the edge a-b
      links[a].set(b, (links[a].get(b) || 0) + w); links[b].set(a, (links[b].get(a) || 0) + w);
      mass[c] += cross / 6;
    }
    const start = new Uint32Array(n + 1), to = [], wt = [];
    const pull = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0, size = 0;
      for (const [j, w] of links[i]) { to.push(j); wt.push(w); sum += w; size += Math.abs(w); }
      start[i + 1] = to.length; pull[i] = sum + size;
    }
    // A sliver of a triangle would force tiny time steps on the whole surface. Where a point's area is far too small
    // for its links, count it as larger: waves are a little slow at those few points. `eased` says how many.
    const free = Array.from(pull, (p, i) => p / mass[i]).filter((_, i) => !fixed[i]).sort((a, b) => a - b), top = Math.min(free[free.length - 1], 6 * free[free.length >> 1]);
    let eased = 0; for (let i = 0; i < n; i++) if (!fixed[i] && pull[i] > top * mass[i]) { mass[i] = pull[i] / top; eased++; }
    const J = Uint32Array.from(to), W = Float64Array.from(wt), area = mass.reduce((a, b) => a + b, 0);
    const closed = !fixed.includes(1);
    // A surface can come in separate pieces. piece[i] is the one point i is on; whole[q] is the area of piece q if
    // nothing holds it still anywhere, and 0 if it has an edge.
    const piece = new Int32Array(n).fill(-1), whole = [];
    for (let i = 0; i < n; i++) if (piece[i] < 0) { const list = [i]; piece[i] = whole.length; whole.push(0); for (let q = 0; q < list.length; q++) for (let k = start[list[q]]; k < start[list[q] + 1]; k++) if (piece[J[k]] < 0) { piece[J[k]] = piece[i]; list.push(J[k]); } }
    for (let i = 0; i < n; i++) whole[piece[i]] += fixed[i] ? NaN : mass[i];
    for (let q = 0; q < whole.length; q++) whole[q] = whole[q] || 0;
    const s = {
      mesh, n, mass, area, eased, closed, piece, whole, links: { start, to: J, weight: W }, damp: 0, time: 0,
      // `top` bounds the largest eigenvalue, so leapfrog is stable below 2 / sqrt(top).
      dt: 0.9 * 2 / Math.sqrt(top), u: new Float64Array(n), prev: new Float64Array(n)
    };
    let next = new Float64Array(n);

    s.lap = (f, out) => {
      for (let i = 0; i < n; i++) {
        if (fixed[i]) { out[i] = 0; continue; }
        let a = 0; const fi = f[i];
        for (let k = start[i]; k < start[i + 1]; k++) a += W[k] * (f[J[k]] - fi);
        out[i] = a / mass[i];
      }
      return out;
    };
    // Friction acts on the velocity: amplitudes fade as exp(-damp t).
    s.step = () => {
      const { u, prev, dt } = s, g = s.damp * dt, A = 1 / (1 + g), B = 1 - g, r = dt * dt;
      s.lap(u, next);
      for (let i = 0; i < n; i++) next[i] = fixed[i] ? 0 : (2 * u[i] - B * prev[i] + r * next[i]) * A;
      s.prev = u; s.u = next; next = prev; s.time += dt;
    };
    s.reset = () => { s.u.fill(0); s.prev.fill(0); s.time = 0; };
    // Add a shape that is at rest now. Waves add, so whatever is moving already carries on.
    s.add = (shape, k = 1) => {
      const f = Float64Array.from(shape, (v, i) => (fixed[i] ? 0 : k * v)), a = s.lap(f, new Float64Array(n));
      for (let i = 0; i < n; i++) { s.u[i] += f[i]; s.prev[i] += f[i] + 0.5 * s.dt * s.dt * a[i]; }
    };
    // A smooth dent at the point p, of width `size`. On a closed piece its mean is taken out:
    // nothing pulls back a shift of the whole piece, so it would stay for ever.
    s.dent = (p, size, height) => {
      const f = new Float64Array(n), mean = new Float64Array(whole.length);
      for (let i = 0; i < n; i++) {
        const d2 = (pos[3 * i] - p[0]) ** 2 + (pos[3 * i + 1] - p[1]) ** 2 + (pos[3 * i + 2] - p[2]) ** 2;
        f[i] = fixed[i] ? 0 : height * Math.exp(-d2 / (2 * size * size)); mean[piece[i]] += f[i] * mass[i];
      }
      for (let i = 0; i < n; i++) if (whole[piece[i]]) f[i] -= mean[piece[i]] / whole[piece[i]];
      return f;
    };
    // The energy that leapfrog conserves exactly when there is no friction.
    s.energy = () => {
      const { u, prev, dt } = s; let e = 0;
      for (let i = 0; i < n; i++) {
        e += mass[i] * ((u[i] - prev[i]) / dt) ** 2;
        for (let k = start[i]; k < start[i + 1]; k++) e += 0.5 * W[k] * (u[J[k]] - u[i]) * (prev[J[k]] - prev[i]);
      }
      return e / 2;
    };
    s.dot = (f, g) => { let a = 0; for (let i = 0; i < n; i++) a += mass[i] * f[i] * g[i]; return a; };
    return s;
  }

  // How fine the page's drum and sphere are, kept here so that the checks use the same.
  const MESH = { rings: 70, cuts: 40 };

  root.W2 = Object.assign(root.W2 || {}, { MESH, discMesh, sphereMesh, SurfaceSim });
  if (typeof module !== 'undefined') module.exports = root.W2;
})(typeof window === 'undefined' ? globalThis : window);
