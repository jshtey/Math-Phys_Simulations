/* The harmonics of a surface: the shapes f with -lap f = k^2 f, which swing in place at the frequency c k.
   The sheet, the drum and the sphere have formulas. For any other surface they are calculated from its triangles. */
(function (root) {
  'use strict';
  const W2 = root.W2;
  const unit = f => { let t = 0; for (const v of f) if (Math.abs(v) > Math.abs(t) * (1 + 1e-9)) t = v; return t ? f.map(v => v / t) : f; };
  const sample = (mesh, f) => { const out = new Float64Array(mesh.n), p = mesh.pos; for (let i = 0; i < mesh.n; i++) out[i] = mesh.fixed[i] ? 0 : f(p[3 * i], p[3 * i + 1], p[3 * i + 2]); return unit(out); };
  const sides = mesh => [0, 1].map(d => { let lo = Infinity, hi = -Infinity; for (let i = d; i < mesh.pos.length; i += 3) { lo = Math.min(lo, mesh.pos[i]); hi = Math.max(hi, mesh.pos[i]); } return [lo, hi - lo]; });

  // Each has two whole numbers to choose: names, limits, the first pick, k, and the shape at the points of the mesh.
  const FORMULA = {
    sheet: {
      names: ['Bumps across', 'Bumps deep'], range: [() => [1, 10], () => [1, 10]], first: [2, 1],
      k: (m, n, mesh) => { const [[, a], [, b]] = sides(mesh); return Math.PI * Math.hypot(m / a, n / b); },
      f: (m, n, mesh) => { const [[x0, a], [y0, b]] = sides(mesh); return sample(mesh, (x, y) => Math.sin(m * Math.PI * (x - x0) / a) * Math.sin(n * Math.PI * (y - y0) / b)); },
      say: (m, n) => `sin(${m}π<i>x</i>/<i>a</i>) sin(${n}π<i>y</i>/<i>b</i>)`
    },
    drum: {
      names: ['Lines across, m', 'Circles, n'], range: [() => [0, 8], () => [1, 6]], first: [2, 1],
      k: (m, n) => W2.besselZero(m, n),
      f: (m, n, mesh) => { const k = W2.besselZero(m, n); return sample(mesh, (x, y) => W2.besselJ(m, k * Math.hypot(x, y)) * Math.cos(m * Math.atan2(y, x))); },
      say: (m, n) => `Bessel function <i>J</i><sub>${m}</sub>(${W2.besselZero(m, n).toFixed(3)} <i>r</i>)` + (m ? ` cos(${m > 1 ? m : ''}<i>θ</i>)` : '')
    },
    sphere: {
      names: ['Degree, l', 'Order, m'], range: [() => [1, 12], l => [0, l]], first: [3, 2],
      k: l => Math.sqrt(l * (l + 1)),
      f: (l, m, mesh) => sample(mesh, (x, y, z) => W2.harmonic(l, m, x, y, z)),
      say: (l, m) => `Spherical harmonic <i>Y</i><sub>${l}</sub><sup>${m}</sup>` + (m ? ', its cosine part' : '')
    }
  };
  const lowest = { sheet: [1, 1], drum: [0, 1], sphere: [1, 0] };
  for (const s in FORMULA) FORMULA[s].lowest = mesh => FORMULA[s].k(...lowest[s], mesh);

  // Eigenvalues and eigenvectors of a small symmetric matrix, by Jacobi rotations.
  function sweep(A, V) {
    const n = A.length;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (!A[p][q]) continue; const h = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = (h < 0 ? -1 : 1) / (Math.abs(h) + Math.sqrt(h * h + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c, P = A[p], R = A[q];
      for (let i = 0; i < n; i++) { const r = A[i], a = r[p], b = r[q]; r[p] = c * a - s * b; r[q] = s * a + c * b; }
      for (let i = 0; i < n; i++) { const a = P[i], b = R[i]; P[i] = c * a - s * b; R[i] = s * a + c * b; }
      for (let i = 0; i < n; i++) { const r = V[i], a = r[p], b = r[q]; r[p] = c * a - s * b; r[q] = s * a + c * b; }
    }
  }
  function* jacobi(A) {
    const n = A.length, V = A.map((_, i) => Float64Array.from({ length: n }, (_, j) => +(i === j)));
    for (let turn = 0; turn < 40; turn++) {
      let off = 0, all = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { all += A[i][j] ** 2; if (i !== j) off += A[i][j] ** 2; }
      if (off <= 1e-26 * all) break; sweep(A, V); yield;
    }
    return { value: A.map((r, i) => r[i]), V };
  }

  // An order for the points in which elimination fills in little: halve the surface, put the points on the cut last, repeat.
  function dissect(pos, { start, to }, list) {
    const out = [], side = new Int8Array(pos.length / 3);
    (function cut(P) {
      if (P.length < 24) { for (const i of P) out.push(i); return; }
      let axis = 0, wide = -1; for (let d = 0; d < 3; d++) { let lo = Infinity, hi = -Infinity; for (const i of P) { const v = pos[3 * i + d]; if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > wide) { wide = hi - lo; axis = d; } }
      P.sort((a, b) => pos[3 * a + axis] - pos[3 * b + axis] || a - b);
      const half = P.length >> 1, B = P.slice(half), A = [], edge = []; for (const i of B) side[i] = 1;
      for (let q = 0; q < half; q++) { const i = P[q]; let meets = false; for (let k = start[i]; k < start[i + 1]; k++) if (side[to[k]]) meets = true; (meets ? edge : A).push(i); }
      for (const i of B) side[i] = 0;
      cut(A); cut(B); for (const i of edge) out.push(i);
    })(list);
    return out;
  }
  // Solve (K + shift M) x = b exactly, by a sparse Cholesky factor L L'.
  function* factor(sim, shift) {
    const { links, mass, mesh } = sim, { start, to, weight } = links, free = []; for (let i = 0; i < sim.n; i++) if (!mesh.fixed[i]) free.push(i);
    const order = dissect(mesh.pos, links, free), N = order.length, rank = new Int32Array(sim.n).fill(-1); order.forEach((i, r) => { rank[i] = r; }); yield;
    const rows = [], kids = Array.from({ length: N }, () => []), mark = new Int32Array(N).fill(-1), ptr = new Uint32Array(N + 1);   // which entries of L are not zero
    for (let c = 0; c < N; c++) {
      const r = [], add = q => { if (q > c && mark[q] !== c) { mark[q] = c; r.push(q); } }, i = order[c];
      for (let k = start[i]; k < start[i + 1]; k++) add(rank[to[k]]); for (const kid of kids[c]) for (const q of rows[kid]) add(q);
      rows.push(Int32Array.from(r).sort()); if (r.length) kids[rows[c][0]].push(c); ptr[c + 1] = ptr[c] + r.length; if (c % 2000 === 0) yield;
    }
    const at = new Int32Array(ptr[N]), L = new Float64Array(ptr[N]), diag = new Float64Array(N), work = new Float64Array(N), waiting = new Int32Array(N).fill(-1), after = new Int32Array(N).fill(-1), next = new Uint32Array(N); rows.forEach((r, c) => at.set(r, ptr[c]));
    for (let c = 0; c < N; c++) {
      const i = order[c]; let d = shift * mass[i]; for (let k = start[i]; k < start[i + 1]; k++) { d += weight[k]; const q = rank[to[k]]; if (q > c) work[q] -= weight[k]; }
      for (let q = waiting[c]; q >= 0;) {   // earlier columns that reach this row
        const then = after[q], p = next[q], v = L[p]; d -= v * v; for (let k = p + 1; k < ptr[q + 1]; k++) work[at[k]] -= v * L[k];
        if (p + 1 < ptr[q + 1]) { next[q] = p + 1; const r = at[p + 1]; after[q] = waiting[r]; waiting[r] = q; } q = then;
      }
      if (!(d > 0)) throw Error('The harmonics of this surface could not be calculated.');
      const root = diag[c] = Math.sqrt(d); for (let k = ptr[c]; k < ptr[c + 1]; k++) { L[k] = work[at[k]] / root; work[at[k]] = 0; }
      if (ptr[c] < ptr[c + 1]) { next[c] = ptr[c]; const r = at[ptr[c]]; after[c] = waiting[r]; waiting[r] = c; }
      if (c % 100 === 0) yield;
    }
    const y = new Float64Array(N);
    return b => {
      for (let c = 0; c < N; c++) y[c] = b[order[c]];
      for (let c = 0; c < N; c++) { const v = y[c] /= diag[c]; for (let k = ptr[c]; k < ptr[c + 1]; k++) y[at[k]] -= L[k] * v; }
      for (let c = N - 1; c >= 0; c--) { let v = y[c]; for (let k = ptr[c]; k < ptr[c + 1]; k++) v -= L[k] * y[at[k]]; y[c] = v / diag[c]; }
      const x = new Float64Array(sim.n); for (let c = 0; c < N; c++) x[order[c]] = y[c]; return x;
    };
  }

  // out += sum of w[a] Q[a], and the products of x with each Q[a]; four at a time, which is about twice as fast.
  function blend(Q, w, m, out) {
    const n = out.length; let a = 0;
    for (; a + 3 < m; a += 4) { const p = Q[a], q = Q[a + 1], r = Q[a + 2], s = Q[a + 3], P = w[a], R = w[a + 1], S = w[a + 2], T = w[a + 3]; for (let i = 0; i < n; i++) out[i] += P * p[i] + R * q[i] + S * r[i] + T * s[i]; }
    for (; a < m; a++) { const p = Q[a], P = w[a]; for (let i = 0; i < n; i++) out[i] += P * p[i]; }
    return out;
  }
  function against(Q, mass, x) {
    const n = x.length, w = new Float64Array(Q.length), y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = mass[i] * x[i]; let a = 0;
    for (; a + 3 < Q.length; a += 4) { const p = Q[a], q = Q[a + 1], r = Q[a + 2], s = Q[a + 3]; let P = 0, R = 0, S = 0, T = 0; for (let i = 0; i < n; i++) { const v = y[i]; P += p[i] * v; R += q[i] * v; S += r[i] * v; T += s[i] * v; } w[a] = P; w[a + 1] = R; w[a + 2] = S; w[a + 3] = T; }
    for (; a < Q.length; a++) { const p = Q[a]; let P = 0; for (let i = 0; i < n; i++) P += p[i] * y[i]; w[a] = P; }
    return w;
  }
  // How far f is from -lap f = kk f.
  function miss(sim, f, kk) { const lap = sim.lap(f, new Float64Array(sim.n)); let r = 0; for (let i = 0; i < sim.n; i++) r += sim.mass[i] * (lap[i] + kk * f[i]) ** 2; return Math.sqrt(r); }

  // The lowest `count` harmonics of the same discrete surface that the waves run on (same links, areas and held edges).
  // Block Lanczos on (K + shift M)^-1 M, in which the lowest harmonics are the largest: start with 12 random shapes, keep
  // applying it, keep everything perpendicular, and take the best shapes in the space that this spans. It goes on until
  // every one satisfies -lap f = k^2 f. Starting with 12 at once finds up to 12 harmonics that share a frequency.
  // A generator, so that the page can do it in small pieces.
  function* calculate(sim, count) {
    const { n, mass } = sim, fixed = sim.mesh.fixed, shift = 4 / sim.area, solve = yield* factor(sim, shift), block = 12, Q = [], T = [];
    let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    // Take out of x what the earlier shapes already hold, twice to keep rounding out. Gives how much of each there was.
    const join = x => { const w = against(Q, mass, x); blend(Q, w.map(v => -v), Q.length, x); blend(Q, against(Q, mass, x).map(v => -v), Q.length, x); const a = 1 / Math.sqrt(sim.dot(x, x)); Q.push(x.map(v => v * a)); return w; };
    for (let j = 0; j < block; j++) join(Float64Array.from({ length: n }, (_, i) => fixed[i] ? 0 : chance()));
    for (let done = 0; done < 480;) {
      const b = Float64Array.from(Q[done], (v, i) => v * mass[i]), x = solve(b); yield;
      T[done++] = join(x); yield;
      if (done < count + 5 * block || done % (3 * block)) continue;
      const S = T.map((r, a) => Float64Array.from({ length: done }, (_, c) => c <= a ? r[c] : T[c][a])), { value, V } = yield* jacobi(S), order = value.map((_, i) => i).sort((a, c) => value[c] - value[a]).slice(0, count), out = []; yield;
      let good = true; const top = 1 / value[order[count - 1]];
      for (const o of order) {
        const kk = 1 / value[o] - shift, f = blend(Q, Float64Array.from({ length: done }, (_, a) => V[a][o]), done, new Float64Array(n));
        if (miss(sim, f, kk) > 1e-4 * top) { good = false; break; }
        // A value of zero is a whole closed piece moving together. Nothing pulls it back, so it is not a wave.
        if (kk > 1e-6 * top) out.push({ k: Math.sqrt(kk), f: unit(f) }); yield;
      }
      if (good) return out;
    }
    throw Error('The harmonics of this surface did not settle.');
  }
  Object.assign(W2, { FORMULA, calculate, jacobi });
  if (typeof module !== 'undefined') module.exports = W2;
})(typeof window === 'undefined' ? globalThis : window);
