/* Thin flat plates and stiff drumheads (Kirchhoff-Love bending, with or without tension):
     rho h u_tt = T lap u - D lap lap u,      here with rho h = 1.
   Method: Ritz. The plate's modes are the shapes that make the energy stationary,
     bending  D/2 * integral of (lap u)^2 - 2 (1 - nu) (u_xx u_yy - u_xy^2),     tension  T/2 * integral of |grad u|^2,
   among all polynomials up to some degree (Legendre on a rectangle, Zernike on a disc). Nothing is imposed at a free
   edge. The minimum itself gives zero bending moment, zero effective shear and zero corner force there, with Poisson's
   ratio nu in them, because those are the natural conditions of this energy. A held edge is held at u = 0 and may turn
   (hinged): only shapes that are 0 at the edge are allowed, and zero moment comes out by itself.
   Time: each mode swings on its own, so its motion is a formula and there is no time step to limit. */
(function (root) {
  'use strict';
  const W2 = root.W2 = root.W2 || {};

  /* ---- all eigenvalues and eigenvectors of a symmetric matrix ----
     Householder reduction to three diagonals, then QL with implicit shifts: the EISPACK routines tred2 and tql2.
     A is a list of n Float64Arrays and is overwritten. row i of `vec` is the i-th eigenvector. A generator, to run in pieces. */
  function* eigen(A) {
    const n = A.length, V = A, d = Float64Array.from(V[n - 1]), e = new Float64Array(n);
    for (let i = n - 1; i > 0; i--) {
      let scale = 0, h = 0; for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
      if (scale === 0) { e[i] = d[i - 1]; for (let j = 0; j < i; j++) { d[j] = V[i - 1][j]; V[i][j] = 0; V[j][i] = 0; } }
      else {
        for (let k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
        let f = d[i - 1], g = f > 0 ? -Math.sqrt(h) : Math.sqrt(h); e[i] = scale * g; h -= f * g; d[i - 1] = f - g; e.fill(0, 0, i);
        // Only the lower triangle is read, row by row.
        for (let j = 0; j < i; j++) V[j][i] = d[j];
        for (let k = 0; k < i; k++) { const r = V[k], dk = d[k]; let s = r[k] * dk; for (let j = 0; j < k; j++) { s += r[j] * d[j]; e[j] += r[j] * dk; } e[k] += s; }
        f = 0; for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
        const hh = f / (h + h); for (let j = 0; j < i; j++) e[j] -= hh * d[j];
        for (let k = 0; k < i; k++) { const r = V[k], dk = d[k], ek = e[k]; for (let j = 0; j <= k; j++) r[j] -= d[j] * ek + e[j] * dk; }
        for (let j = 0; j < i; j++) { d[j] = V[i - 1][j]; V[i][j] = 0; }
      }
      d[i] = h; if (i % 24 === 0) yield;
    }
    const g = new Float64Array(n);
    for (let i = 0; i < n - 1; i++) {
      V[n - 1][i] = V[i][i]; V[i][i] = 1; const h = d[i + 1];
      if (h !== 0) {
        for (let k = 0; k <= i; k++) d[k] = V[k][i + 1] / h;
        g.fill(0, 0, i + 1); for (let k = 0; k <= i; k++) { const r = V[k], w = r[i + 1]; for (let j = 0; j <= i; j++) g[j] += w * r[j]; }
        for (let k = 0; k <= i; k++) { const r = V[k], w = d[k]; for (let j = 0; j <= i; j++) r[j] -= g[j] * w; }
      }
      for (let k = 0; k <= i; k++) V[k][i + 1] = 0; if (i % 24 === 0) yield;
    }
    for (let j = 0; j < n; j++) { d[j] = V[n - 1][j]; V[n - 1][j] = 0; } V[n - 1][n - 1] = 1; e[0] = 0;
    // From here each vector is a row, so that the rotations run along memory.
    const R = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, k) => V[k][i])); yield;
    for (let i = 1; i < n; i++) e[i - 1] = e[i]; e[n - 1] = 0;
    let f = 0, tst = 0;
    for (let l = 0; l < n; l++) {
      tst = Math.max(tst, Math.abs(d[l]) + Math.abs(e[l])); let m = l; while (m < n - 1 && Math.abs(e[m]) > 2.3e-16 * tst) m++;
      if (m > l) for (let turn = 0; turn < 60; turn++) {
        let q = d[l], p = (d[l + 1] - q) / (2 * e[l]), r = Math.hypot(p, 1); if (p < 0) r = -r;
        d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r); const dl1 = d[l + 1]; let h = q - d[l]; for (let i = l + 2; i < n; i++) d[i] -= h; f += h;
        p = d[m]; let c = 1, c2 = 1, c3 = 1, s = 0, s2 = 0; const el1 = e[l + 1];
        for (let i = m - 1; i >= l; i--) {
          c3 = c2; c2 = c; s2 = s; q = c * e[i]; h = c * p; r = Math.hypot(p, e[i]); e[i + 1] = s * r; s = e[i] / r; c = p / r; p = c * d[i] - s * q; d[i + 1] = h + s * (c * q + s * d[i]);
          const a = R[i], b = R[i + 1]; for (let k = 0; k < n; k++) { const t = b[k]; b[k] = s * a[k] + c * t; a[k] = c * a[k] - s * t; }
        }
        p = -s * s2 * c3 * el1 * e[l] / dl1; e[l] = s * p; d[l] = c * p; if (Math.abs(e[l]) <= 2.3e-16 * tst) break;
      }
      d[l] += f; e[l] = 0; if (l % 16 === 0) yield;
    }
    const order = Array.from(d, (_, i) => i).sort((a, b) => d[a] - d[b]);
    return { value: order.map(i => d[i]), vec: order.map(i => R[i]) };
  }

  /* ---- functions of one variable ---- */
  // Legendre polynomials on -1..1, scaled so that each has integral of its square 1.
  function legendres(N, x) { const p = new Float64Array(N + 1); p[0] = 1; if (N) p[1] = x; for (let n = 1; n < N; n++) p[n + 1] = ((2 * n + 1) * x * p[n] - n * p[n - 1]) / (n + 1); for (let n = 0; n <= N; n++) p[n] *= Math.sqrt(n + 0.5); return p; }
  // The integrals of p'q', p''q'' and p q'' for these. A derivative is a sum of lower ones: p_n' = sum of sqrt((2n+1)(2k+1)) p_k, k = n-1, n-3, ...
  const tables = {};
  function legendreIntegrals(N) {
    if (tables[N]) return tables[N]; const M = N + 1, sq = () => Array.from({ length: M }, () => new Float64Array(M)), D = sq();   // D[n][k]: how much of p_k is in p_n'
    for (let n = 1; n <= N; n++) for (let k = n - 1; k >= 0; k -= 2) D[n][k] = Math.sqrt((2 * n + 1) * (2 * k + 1));
    const D2 = sq(); for (let n = 0; n <= N; n++) for (let j = 0; j < n; j++) if (D[n][j]) for (let k = 0; k < j; k++) D2[n][k] += D[n][j] * D[j][k];
    const gram = X => { const G = sq(); for (let a = 0; a <= N; a++) for (let b = 0; b <= a; b++) { let s = 0; for (let k = 0; k <= b; k++) s += X[a][k] * X[b][k]; G[a][b] = G[b][a] = s; } return G; };
    return tables[N] = { A: gram(D), B: gram(D2), C: D2 };   // C[n][k] = integral of p_n'' p_k
  }
  // Gauss's points and weights on -1..1: sums with n of them are exact for polynomials up to degree 2n - 1.
  function gauss(n) {
    const x = new Float64Array(n), w = new Float64Array(n);
    for (let i = 0; i < n; i++) { let z = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), dp = 1; for (let t = 0; t < 100; t++) { let a = 1, b = z; for (let k = 1; k < n; k++) [a, b] = [b, ((2 * k + 1) * z * b - k * a) / (k + 1)]; dp = n * (z * b - a) / (z * z - 1); const s = b / dp; z -= s; if (Math.abs(s) < 1e-15) break; } x[i] = z; w[i] = 2 / ((1 - z * z) * dp * dp); }
    return { x, w };
  }
  // Jacobi polynomials P_k^(a,b)(s), k = 0..K.
  function jacobis(K, a, b, s) {
    const p = new Float64Array(K + 1); p[0] = 1; if (K) p[1] = (a - b + (a + b + 2) * s) / 2;
    for (let k = 1; k < K; k++) { const t = 2 * k + a + b; p[k + 1] = ((t + 1) * (t * (t + 2) * s + a * a - b * b) * p[k] - 2 * (k + a) * (k + b) * (t + 2) * p[k - 1]) / (2 * (k + 1) * (k + a + b + 1) * t); }
    return p;
  }
  // Zernike's radial functions r^m P_k^(0,m)(2 r^2 - 1), scaled so that the integral of R^2 r from 0 to 1 is 1. With `more`, also R' and R''.
  function radials(m, K, r, more) {
    const s = 2 * r * r - 1, P = jacobis(K, 0, m, s), N = k => Math.sqrt(2 * (2 * k + m + 1)), rm = r ** m; if (!more) return P.map((v, k) => N(k) * rm * v);
    const P1 = jacobis(Math.max(0, K - 1), 1, m + 1, s), P2 = jacobis(Math.max(0, K - 2), 2, m + 2, s), R = new Float64Array(K + 1), R1 = new Float64Array(K + 1), R2 = new Float64Array(K + 1);
    for (let k = 0; k <= K; k++) { const p = P[k], p1 = k ? (k + m + 1) / 2 * P1[k - 1] : 0, p2 = k > 1 ? (k + m + 1) * (k + m + 2) / 4 * P2[k - 2] : 0, a = m ? m * r ** (m - 1) : 0, b = m > 1 ? m * (m - 1) * r ** (m - 2) : 0; R[k] = N(k) * rm * p; R1[k] = N(k) * (a * p + rm * 4 * r * p1); R2[k] = N(k) * (b * p + 8 * r * a * p1 + rm * (4 * p1 + 16 * r * r * p2)); }
    return [R, R1, R2];
  }

  /* ---- the shapes ----
     A basis knows how many functions it has, how to find how much of each is in a given shape (project), and how to add
     them up again at any list of points (sampler). All are orthonormal over the plate's area. */
  function rectBasis(a, b, Nx, Ny, held) {
    const X = held ? (N, x, L) => Float64Array.from({ length: N + 1 }, (_, m) => Math.sin((m + 1) * Math.PI * (x + 1) / 2) / Math.sqrt(L)) : (N, x, L) => legendres(N, x).map(v => v / Math.sqrt(L));
    const mx = Nx + 1, my = Ny + 1;
    return {
      size: mx * my, mx, my,
      project(f) {
        const gx = gauss(mx + 12), gy = gauss(my + 12), c = new Float64Array(mx * my), PY = Array.from(gy.x, y => X(Ny, y, b));
        for (let i = 0; i < gx.x.length; i++) { const px = X(Nx, gx.x[i], a), row = new Float64Array(my); for (let j = 0; j < gy.x.length; j++) { const v = f(a * gx.x[i], b * gy.x[j]) * gx.w[i] * gy.w[j] * a * b; if (v) for (let n = 0; n < my; n++) row[n] += v * PY[j][n]; } for (let m = 0; m < mx; m++) for (let n = 0; n < my; n++) c[m * my + n] += px[m] * row[n]; }
        return c;
      },
      sampler(xy) {
        const n = xy.length / 2, lines = v => { const seen = new Map(), at = new Uint32Array(n), list = []; for (let i = 0; i < n; i++) { const z = xy[2 * i + v], k = Math.round(z * 1e6); let q = seen.get(k); if (q === undefined) { seen.set(k, q = list.length); list.push(z); } at[i] = q; } return { at, list }; };
        const lx = lines(0), ly = lines(1), PX = lx.list.map(x => X(Nx, x / a, a)), PY = ly.list.map(y => X(Ny, y / b, b)), G = PY.map(() => new Float64Array(mx));
        return (c, out) => { PY.forEach((p, q) => { const g = G[q]; for (let m = 0, o = 0; m < mx; m++) { let s = 0; for (let k = 0; k < my; k++) s += c[o++] * p[k]; g[m] = s; } }); for (let i = 0; i < n; i++) { const g = G[ly.at[i]], p = PX[lx.at[i]]; let s = 0; for (let m = 0; m < mx; m++) s += g[m] * p[m]; out[i] = s; } return out; };
      }
    };
  }
  // On a disc the functions are R_k(r) cos(m a) and R_k(r) sin(m a). rows[m] says where those of m begin and how many there are.
  function discBasis(M, count) {
    const rows = []; let size = 0; for (let m = 0; m <= M; m++) { const K = count(m); rows.push({ K, cos: size, sin: m ? size + K : -1 }); size += (m ? 2 : 1) * K; }
    const unit = m => 1 / Math.sqrt(m ? Math.PI : 2 * Math.PI);
    return {
      size, rows, M,
      project(f) {
        const g = gauss(Math.max(...rows.map((r, m) => r.K + Math.ceil(m / 2))) + 10), A = 2 * M + 16, c = new Float64Array(size);
        for (let i = 0; i < g.x.length; i++) {
          const r = (g.x[i] + 1) / 2, w = g.w[i] / 2 * r * 2 * Math.PI / A, v = Float64Array.from({ length: A }, (_, j) => f(r * Math.cos(2 * Math.PI * j / A), r * Math.sin(2 * Math.PI * j / A)));
          for (let m = 0; m <= M; m++) { let C = 0, S = 0; for (let j = 0; j < A; j++) if (v[j]) { const t = 2 * Math.PI * (m * j % A) / A; C += v[j] * Math.cos(t); S += v[j] * Math.sin(t); } const { K, cos, sin } = rows[m], R = radials(m, K - 1, r), u = w * unit(m); for (let k = 0; k < K; k++) { c[cos + k] += u * R[k] * C; if (m) c[sin + k] += u * R[k] * S; } }
        }
        return c;
      },
      sampler(xy) {
        const n = xy.length / 2, seen = new Map(), at = new Uint32Array(n), T = new Float32Array(2 * (M + 1) * n), R = []; const W = 2 * (M + 1);
        for (let i = 0; i < n; i++) { const x = xy[2 * i], y = xy[2 * i + 1], r = Math.min(1, Math.hypot(x, y)), k = Math.round(r * 1e6), a = Math.atan2(y, x); let q = seen.get(k); if (q === undefined) { seen.set(k, q = R.length); R.push(rows.map((o, m) => radials(m, o.K - 1, r).map(v => v * unit(m)))); } at[i] = q; for (let m = 0; m <= M; m++) { T[i * W + 2 * m] = Math.cos(m * a); T[i * W + 2 * m + 1] = Math.sin(m * a); } }
        const G = R.map(() => new Float64Array(W));
        return (c, out) => { R.forEach((p, q) => { const g = G[q]; for (let m = 0; m <= M; m++) { const { K, cos, sin } = rows[m], v = p[m]; let C = 0, S = 0; for (let k = 0; k < K; k++) C += c[cos + k] * v[k]; if (m) for (let k = 0; k < K; k++) S += c[sin + k] * v[k]; g[2 * m] = C; g[2 * m + 1] = S; } }); for (let i = 0; i < n; i++) { const g = G[at[i]], o = i * W; let s = 0; for (let m = 0; m < W; m++) s += g[m] * T[o + m]; out[i] = s; } return out; };
      }
    };
  }

  /* ---- the modes ----
     shape: { a, b } for a rectangle from -a to a and -b to b, or { r: 1 } for a disc.
     opt: nu, held (true: edge at u = 0, hinged; false: free), T and D (over rho h; a mode's w2 is its frequency squared),
     kmax: keep modes up to this wavenumber; extra: how many more polynomial degrees than kmax needs.
     Gives { basis, modes }, modes sorted by w2: { w2, ix, vec, k, twin }. twin marks the second of two that are the same shape, turned. */
  function* plateModes(shape, { nu = 0.3, held = false, T = 0, D = 1, kmax = 20, extra = 10 } = {}) {
    const modes = [], wave = w2 => D > 0 ? Math.sqrt((Math.sqrt(T * T + 4 * D * Math.max(0, w2)) - T) / (2 * D)) : Math.sqrt(Math.max(0, w2) / T);
    if (held && D === 0 && T === 0) throw Error('Nothing pulls this plate back.');
    let basis;
    if (shape.r && shape.r !== 1) throw Error('The disc has radius 1.');
    if (shape.r) {
      const M = Math.ceil(kmax), count = m => Math.max(3, Math.ceil((kmax + extra - m) / 2) + 2); basis = discBasis(M, count);
      for (let m = 0; m <= M; m++) {
        const { K, cos, sin } = basis.rows[m], S = Array.from({ length: K }, () => new Float64Array(K)), g = gauss(2 * K + m + 2), w = [new Float64Array(K), new Float64Array(K), new Float64Array(K), new Float64Array(K), new Float64Array(K)];
        for (let i = 0; i < g.x.length; i++) {
          const r = (g.x[i] + 1) / 2, W = g.w[i] / 2 * r, [R, R1, R2] = radials(m, K - 1, r, true);
          // w[0] = lap, w[1] = u_rr, w[2] = u_r / r + u_aa / r^2, w[3] = the twist (u_a / r)_r, w[4] = u_a / r
          for (let k = 0; k < K; k++) { w[1][k] = R2[k]; w[2][k] = R1[k] / r - m * m * R[k] / (r * r); w[0][k] = R2[k] + w[2][k]; w[3][k] = m * (R1[k] / r - R[k] / (r * r)); w[4][k] = m * R[k] / r; }
          for (let p = 0; p < K; p++) for (let q = 0; q <= p; q++) S[p][q] += W * (D * (w[0][p] * w[0][q] - (1 - nu) * (w[1][p] * w[2][q] + w[2][p] * w[1][q]) + 2 * (1 - nu) * w[3][p] * w[3][q]) + T * (R1[p] * R1[q] + w[4][p] * w[4][q]));
        }
        for (let p = 0; p < K; p++) for (let q = 0; q < p; q++) S[q][p] = S[p][q];
        let use = S, back = v => v;
        if (held) {   // Reflect so that one direction holds all of the edge's height, and leave that direction out.
          const h = Float64Array.from({ length: K }, (_, k) => Math.sqrt(2 * (2 * k + m + 1))), len = Math.hypot(...h); h[0] += len; const hh = h.reduce((s, v) => s + v * v, 0) / 2;
          const flip = v => { let s = 0; for (let k = 0; k < K; k++) s += h[k] * v[k]; s /= hh; for (let k = 0; k < K; k++) v[k] -= s * h[k]; return v; };
          S.forEach(flip); for (let q = 0; q < K; q++) { const c = flip(S.map(r => r[q])); for (let p = 0; p < K; p++) S[p][q] = c[p]; }
          use = S.slice(1).map(r => r.slice(1)); back = v => { const o = new Float64Array(K); o.set(v, 1); return flip(o); };
        }
        const e = yield* eigen(use), rigid = !held && m < 2 ? 1 : 0;   // a free plate can shift and tilt: nothing resists those
        for (let j = 0; j < e.value.length; j++) {
          const w2 = j < rigid ? 0 : e.value[j], k = wave(w2); if (k > kmax) break; const vec = back(e.vec[j]);
          for (let s = 0; s < (m ? 2 : 1); s++) modes.push({ w2, k, m, ix: Uint32Array.from({ length: K }, (_, q) => (s ? sin : cos) + q), vec, twin: s === 1 });
        }
        yield;
      }
    } else {
      const { a, b } = shape;
      if (held) {   // Sines fit a hinged rectangle exactly.
        const Nx = Math.floor(kmax * 2 * a / Math.PI), Ny = Math.floor(kmax * 2 * b / Math.PI); basis = rectBasis(a, b, Nx - 1, Ny - 1, true);
        for (let m = 1; m <= Nx; m++) for (let n = 1; n <= Ny; n++) { const k = Math.PI / 2 * Math.hypot(m / a, n / b), k2 = k * k; if (k <= kmax) modes.push({ w2: T * k2 + D * k2 * k2, k, ix: Uint32Array.of((m - 1) * Ny + n - 1), vec: Float64Array.of(1), name: [m, n], twin: false }); }
      } else {
        if (T) throw Error('A free edge cannot hold tension.');
        const Nx = Math.ceil(kmax * a) + extra, Ny = Math.ceil(kmax * b) + extra, X = legendreIntegrals(Nx), Y = legendreIntegrals(Ny); basis = rectBasis(a, b, Nx, Ny, false);
        const my = Ny + 1, a2 = a * a, b2 = b * b, square = a === b;
        // The energy between p_m(x) p_n(y) and p_i(x) p_j(y), all scaled to the real size.
        const pair = (m, n, i, j) => D * ((n === j ? X.B[m][i] / (a2 * a2) : 0) + (m === i ? Y.B[n][j] / (b2 * b2) : 0) + (nu * (X.C[m][i] * Y.C[j][n] + X.C[i][m] * Y.C[n][j]) + 2 * (1 - nu) * X.A[m][i] * Y.A[n][j]) / (a2 * b2));
        for (const [px, py, sign] of square ? [[0, 0, 1], [0, 0, -1], [1, 1, 1], [1, 1, -1], [1, 0, 0]] : [[0, 0, 0], [1, 1, 0], [1, 0, 0], [0, 1, 0]]) {
          const list = []; for (let m = px; m <= Nx; m += 2) for (let n = py; n <= Ny; n += 2) if ((m / Nx) ** 2 + (n / Ny) ** 2 <= 1.25 && (!sign || (sign > 0 ? m <= n : m < n))) list.push([m, n]);
          const K = list.length, S = Array.from({ length: K }, () => new Float64Array(K));
          for (let p = 0; p < K; p++) { const [m, n] = list[p]; for (let q = 0; q <= p; q++) { const [i, j] = list[q]; let v = pair(m, n, i, j); if (sign) v = (v + sign * pair(m, n, j, i)) * (m === n ? Math.SQRT1_2 : 1) * (i === j ? Math.SQRT1_2 : 1); S[p][q] = S[q][p] = v; } if (p % 40 === 0) yield; }
          const e = yield* eigen(S), rigid = px + py < 2 && sign >= 0 ? 1 : 0;
          for (let j = 0; j < K; j++) {
            const w2 = j < rigid ? 0 : e.value[j], k = wave(w2); if (k > kmax) break; const v = e.vec[j];
            const put = (at, twin) => modes.push({ w2, k, ix: Uint32Array.from(at), vec: v, twin });
            if (!sign) { put(list.map(([m, n]) => m * my + n), false); if (square) put(list.map(([m, n]) => n * my + m), true); }
            else { const ix = [], vec = []; list.forEach(([m, n], q) => { if (m === n) { ix.push(m * my + n); vec.push(v[q]); } else { ix.push(m * my + n, n * my + m); vec.push(v[q] * Math.SQRT1_2, sign * v[q] * Math.SQRT1_2); } }); modes.push({ w2, k, ix: Uint32Array.from(ix), vec: Float64Array.from(vec), twin: false }); }
          }
        }
      }
    }
    modes.sort((p, q) => p.w2 - q.w2 || p.twin - q.twin);
    const P = { shape, basis, modes, nu, held, T, D, kmax };
    // From amounts of each mode to amounts of each basis function, and back.
    P.mix = (q, c = new Float64Array(basis.size)) => { c.fill(0); for (let j = 0; j < modes.length; j++) if (q[j]) { const { ix, vec } = modes[j], w = q[j]; for (let i = 0; i < ix.length; i++) c[ix[i]] += w * vec[i]; } return c; };
    P.split = c => Float64Array.from(modes, ({ ix, vec }) => { let s = 0; for (let i = 0; i < ix.length; i++) s += c[ix[i]] * vec[i]; return s; });
    // The height of every mode at one point.
    P.at = (x, y) => { const f = basis.sampler(Float64Array.of(x, y)), o = [0], c = new Float64Array(basis.size); return Float64Array.from(modes, ({ ix, vec }) => { for (let i = 0; i < ix.length; i++) c[ix[i]] = vec[i]; f(c, o); for (let i = 0; i < ix.length; i++) c[ix[i]] = 0; return o[0]; }); };
    return P;
  }
  const finish = g => { let r; do r = g.next(); while (!r.done); return r.value; };

  /* ---- waves on it ----
     The same calls as SurfaceSim where the page needs them. q and v are how far each mode is out and how fast it moves.
     friction: amplitudes fade as exp(-damp t), as in SurfaceSim. */
  function PlateSim(P, xy) {
    const n = P.modes.length, sample = P.basis.sampler(xy), c = new Float64Array(P.basis.size), s = { P, n: xy.length / 2, q: new Float64Array(n), v: new Float64Array(n), damp: 0, time: 0 };
    s.advance = t => {
      const { q, v } = s, g = s.damp;
      for (let j = 0; j < n; j++) {
        const w2 = P.modes[j].w2, d2 = w2 - g * g, d = Math.sqrt(Math.abs(d2)), E = Math.exp(-g * t), C = d2 >= 0 ? Math.cos(d * t) : Math.cosh(d * t), S = d * t < 1e-6 ? t : (d2 >= 0 ? Math.sin(d * t) : Math.sinh(d * t)) / d, a = q[j], b = v[j];
        q[j] = E * (a * C + (b + g * a) * S); v[j] = E * (b * C - (g * b + w2 * a) * S);
      }
      s.time += t;
    };
    s.heights = (out, q = s.q) => sample(P.mix(q, c), out);
    // A shape given by a formula, as amounts of the modes. A free plate's shift and tilt are taken out: nothing would pull them back.
    s.shape = f => { const q = P.split(P.basis.project(f)); P.modes.forEach((m, j) => { if (m.w2 === 0) q[j] = 0; }); return q; };
    s.add = (q, k = 1) => { for (let j = 0; j < n; j++) s.q[j] += k * q[j]; };
    s.reset = () => { s.q.fill(0); s.v.fill(0); s.time = 0; };
    s.energy = () => { let e = 0; for (let j = 0; j < n; j++) e += s.v[j] ** 2 + P.modes[j].w2 * s.q[j] ** 2; return e / 2; };
    return s;
  }
  Object.assign(W2, { eigen, gauss, legendres, legendreIntegrals, radials, plateModes, PlateSim, finish });
  if (typeof module !== 'undefined') module.exports = W2;
})(typeof window === 'undefined' ? globalThis : window);
