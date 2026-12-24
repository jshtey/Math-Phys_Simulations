/* The surfaces: a few ready ones, and any surface given by an equation in x, y and z.
   Each is a list of points and triangles. A surface with an edge is held still there. */
(function (root) {
  'use strict';
  const W2 = root.W2, POINTS = 16000, REACH = 2;   // aim for this many points; equations are read for x, y, z from -2 to 2

  /* ---- reading an equation ---- */
  const CALL = { sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, log: Math.log, ln: Math.log, sqrt: Math.sqrt, abs: Math.abs, tanh: Math.tanh, atan: Math.atan, min: Math.min, max: Math.max };
  // Turns text into a function f(x, y, z) that is 0 on the surface. Nothing in the text is ever run as code.
  function readEquation(text) {
    const src = text.toLowerCase().replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4').replace(/[−–]/g, '-').replace(/[·×]/g, '*').replace(/π/g, 'pi').replace(/\*\*/g, '^');
    const words = src.match(/\d+\.?\d*|\.\d+|[a-z]+|\S/g) || []; let i = 0;
    const bad = w => { throw new Error(w ? `I can't read "${w}" there.` : 'The equation stops too early.'); };
    const eat = w => (words[i] === w ? (i++, true) : false), need = w => { if (!eat(w)) bad(words[i]); };
    const sum = () => { let a = product(); for (;;) { if (eat('+')) { const p = a, q = product(); a = (x, y, z) => p(x, y, z) + q(x, y, z); } else if (eat('-')) { const p = a, q = product(); a = (x, y, z) => p(x, y, z) - q(x, y, z); } else return a; } };
    const product = () => {
      let a = sign();
      for (;;) {
        if (eat('*')) { const p = a, q = sign(); a = (x, y, z) => p(x, y, z) * q(x, y, z); } else if (eat('/')) { const p = a, q = sign(); a = (x, y, z) => p(x, y, z) / q(x, y, z); }
        else if (words[i] && /^[a-z(\d.]/.test(words[i])) { const p = a, q = power(); a = (x, y, z) => p(x, y, z) * q(x, y, z); }   // 2x and x(y + 1)
        else return a;
      }
    };
    const sign = () => { if (eat('-')) { const p = sign(); return (x, y, z) => -p(x, y, z); } eat('+'); return power(); };
    const power = () => { const p = atom(); if (!eat('^')) return p; const at = i, q = sign(); if (words[at] === '2' && i === at + 1) return (x, y, z) => { const v = p(x, y, z); return v * v; }; return (x, y, z) => p(x, y, z) ** q(x, y, z); };
    const atom = () => {
      const w = words[i++];
      if (w === undefined) bad();
      if (/^[\d.]/.test(w) && !isNaN(w)) { const v = +w; return () => v; }
      if (w === '(') { const p = sum(); need(')'); return p; }
      if (w === 'x') return x => x; if (w === 'y') return (x, y) => y; if (w === 'z') return (x, y, z) => z; if (w === 'pi') return () => Math.PI;
      if (Object.hasOwn(CALL, w)) { need('('); const f = CALL[w], a = [sum()]; while (eat(',')) a.push(sum()); need(')'); return a.length === 1 ? (x, y, z) => f(a[0](x, y, z)) : (x, y, z) => f(...a.map(g => g(x, y, z))); }
      if (/^[xyz]{2,}$/.test(w)) { words.splice(--i, 1, ...w); return atom(); }   // xy means x times y
      bad(w);
    };
    const left = sum(); let f = left;
    if (eat('=')) { const right = sum(); f = (x, y, z) => left(x, y, z) - right(x, y, z); }
    if (i < words.length) bad(words[i]);
    return f;
  }

  /* ---- from an equation to triangles ----
     Space is cut into small cubes. Each cube that the surface crosses gets one point, and points of neighboring
     cubes are joined ("surface nets"). The points then slide along the surface until they are evenly spread. */
  function equationMesh(text, points = POINTS) {
    const f = readEquation(text), lim = REACH;
    const net = (lo, dims, h) => {
      const [a, b, c] = dims, A = a + 1, B = b + 1, C = c + 1, v = new Float64Array(A * B * C), X = i => lo[0] + i * h, Y = j => lo[1] + j * h, Z = k => lo[2] + k * h;
      for (let k = 0, q = 0; k < C; k++) for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const s = f(X(i), Y(j), Z(k)); v[q++] = s === 0 ? 1e-12 : s; }
      const cell = new Map(), pos = [], sum = [], quads = [], step = [1, A, A * B];
      const point = (i, j, k, p) => { const id = (k * B + j) * A + i; let n = cell.get(id); if (n === undefined) { cell.set(id, n = sum.length); sum.push(0); pos.push(0, 0, 0); } for (let d = 0; d < 3; d++) pos[3 * n + d] += p[d]; sum[n]++; return n; };
      for (let k = 0; k < C; k++) for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) {
        const q = (k * B + j) * A + i, s = v[q], at = [i, j, k];
        for (let d = 0; d < 3; d++) {
          if (at[d] >= dims[d]) continue; const t = v[q + step[d]];
          if (!(s * t < 0) || !isFinite(s * t)) continue;
          // Halve toward the crossing. Where f blows up its sign flips too, but there it grows instead of shrinking: that is no surface.
          const p = [X(i), Y(j), Z(k)], from = p[d]; let l = 0, r = 1, vl = s, vr = t; for (let n = 0; n < 9; n++) { const w = (l + r) / 2; p[d] = from + w * h; const m = f(...p); if (m * s > 0) { l = w; vl = m; } else { r = w; vr = m; } }
          if (!(Math.min(Math.abs(vl), Math.abs(vr)) <= Math.max(Math.abs(s), Math.abs(t)))) continue;
          p[d] = from + h * (l + r) / 2; const e = (d + 1) % 3, g = (d + 2) % 3, ring = [];
          for (const [m, n] of [[-1, -1], [0, -1], [0, 0], [-1, 0]]) { const o = [i, j, k]; o[e] += m; o[g] += n; ring.push(o[e] < 0 || o[g] < 0 || o[e] >= dims[e] || o[g] >= dims[g] ? -1 : point(...o, p)); }
          if (!ring.includes(-1)) quads.push(s < 0 ? ring : ring.reverse());
        }
      }
      for (let n = 0; n < sum.length; n++) for (let d = 0; d < 3; d++) pos[3 * n + d] /= sum[n];
      return { pos, quads };
    };
    // A rough look first, to find where the surface is and how large.
    const N = 44, rough = net([-lim, -lim, -lim], [N, N, N], 2 * lim / N), h0 = 2 * lim / N;
    if (rough.quads.length < 12) throw new Error('No surface found for x, y and z between -2 and 2.');
    const lo = [lim, lim, lim], hi = [-lim, -lim, -lim]; for (let i = 0; i < rough.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], rough.pos[i]); hi[i % 3] = Math.max(hi[i % 3], rough.pos[i]); }
    for (let d = 0; d < 3; d++) { lo[d] = Math.max(-lim, lo[d] - 1.5 * h0); hi[d] = Math.min(lim, hi[d] + 1.5 * h0); }
    let h = h0 * Math.sqrt(rough.quads.length / points); const room = (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]); h = Math.max(h, Math.cbrt(room / 2.5e6));
    const dims = lo.map((v, d) => Math.max(2, Math.round((hi[d] - v) / h))), fine = net(lo, dims, Math.max(...lo.map((v, d) => (hi[d] - v) / dims[d])) + 1e-12);
    return tidy(fine, f, h);
  }
  function tidy({ pos, quads }, f, h) {
    const used = new Map(), P = []; quads = quads.map(q => q.map(i => { if (!used.has(i)) { used.set(i, P.length / 3); P.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); } return used.get(i); }));
    const n = P.length / 3, near = Array.from({ length: n }, () => new Set()), rim = edgePoints(quads, n); for (const q of quads) for (let k = 0; k < 4; k++) { near[q[k]].add(q[(k + 1) % 4]); near[q[(k + 1) % 4]].add(q[k]); }
    const e = 1e-4 * h, slope = (x, y, z) => { const g = [(f(x + e, y, z) - f(x - e, y, z)) / 2 / e, (f(x, y + e, z) - f(x, y - e, z)) / 2 / e, (f(x, y, z + e) - f(x, y, z - e)) / 2 / e], l = g[0] ** 2 + g[1] ** 2 + g[2] ** 2; return l > 1e-12 && isFinite(l) ? [g, l] : null; };
    // Where the surface was cut off by the box, its edge belongs exactly on the box.
    const wall = Array.from({ length: n }, (_, i) => rim[i] ? [0, 1, 2].map(d => Math.abs(P[3 * i + d]) > REACH - 1.1 * h) : null);
    for (let i = 0; i < n; i++) if (wall[i]) for (let d = 0; d < 3; d++) if (wall[i][d]) P[3 * i + d] = Math.sign(P[3 * i + d]) * REACH;
    for (let turn = 0; turn < 14; turn++) for (let i = 0; i < n; i++) {
      const p = [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
      if (!rim[i] && turn) {   // slide toward the middle of the neighbors, along the surface only
        const m = [0, 0, 0]; for (const j of near[i]) for (let d = 0; d < 3; d++) m[d] += P[3 * j + d] / near[i].size;
        const s = slope(...p), D = m.map((v, d) => v - p[d]), c = s ? (D[0] * s[0][0] + D[1] * s[0][1] + D[2] * s[0][2]) / s[1] : 0; for (let d = 0; d < 3; d++) p[d] += 0.6 * (D[d] - (s ? c * s[0][d] : 0));
      }
      const s = slope(...p), v = f(...p), W = wall[i];
      if (s && W) { for (let d = 0; d < 3; d++) if (W[d]) s[0][d] = 0; s[1] = s[0][0] ** 2 + s[0][1] ** 2 + s[0][2] ** 2; }
      if (s && s[1] > 1e-12 && isFinite(v)) { { const c = Math.max(-0.5 * h, Math.min(0.5 * h, v / Math.sqrt(s[1]))) / Math.sqrt(s[1]); for (let d = 0; d < 3; d++) p[d] -= c * s[0][d]; } }
      P[3 * i] = p[0]; P[3 * i + 1] = p[1]; P[3 * i + 2] = p[2];
    }
    const far = (a, b) => (P[3 * a] - P[3 * b]) ** 2 + (P[3 * a + 1] - P[3 * b + 1]) ** 2 + (P[3 * a + 2] - P[3 * b + 2]) ** 2, tri = [];
    for (const [a, b, c, d] of quads) if (far(a, c) <= far(b, d)) tri.push(a, b, c, a, c, d); else tri.push(a, b, d, b, c, d);
    return finish(P, tri);
  }
  // The points on an open edge: a side that belongs to one face only.
  function edgePoints(faces, n) {
    const count = new Map(), rim = new Uint8Array(n); for (const q of faces) for (let k = 0; k < q.length; k++) { const a = q[k], b = q[(k + 1) % q.length], id = Math.min(a, b) * n + Math.max(a, b); count.set(id, (count.get(id) || 0) + 1); }
    for (const [id, c] of count) if (c === 1) rim[Math.floor(id / n)] = rim[id % n] = 1;
    return rim;
  }
  // Middle at the origin, farthest point at distance 1. Triangles of no area are dropped, and points that no triangle uses.
  function finish(P, T) {
    const faces = [], used = new Map(), Q = [], keep = i => { if (!used.has(i)) { used.set(i, Q.length / 3); Q.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); } return used.get(i); };
    for (let q = 0; q < T.length; q += 3) {
      const t = [T[q], T[q + 1], T[q + 2]], [u, v] = [1, 2].map(k => [0, 1, 2].map(d => P[3 * t[k] + d] - P[3 * t[0] + d])), long = Math.max(Math.hypot(...u), Math.hypot(...v));
      if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) > 1e-3 * long * long) faces.push(t.map(keep));
    }
    const lo = [Infinity, Infinity, Infinity], hi = lo.map(() => -Infinity), n = Q.length / 3; let far = 0; Q.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
    const pos = Float32Array.from(Q, (v, i) => v - (lo[i % 3] + hi[i % 3]) / 2); for (let i = 0; i < n; i++) far = Math.max(far, Math.hypot(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2])); for (let i = 0; i < pos.length; i++) pos[i] /= far;
    return { pos, tri: Uint32Array.from(faces.flat()), n, fixed: edgePoints(faces, n), scale: 1 / far };
  }

  // A sheet of w by h points, in rows shifted by half a step so that all triangles are alike.
  function sheetMesh(w = 150) {
    const P = [], T = [], s = 3 / (w - 1), rows = 2 * Math.round(1 / (s * Math.sqrt(3) / 2)) + 1, dy = 2 / (rows - 1);
    for (let j = 0; j < rows; j++) for (let i = 0; i <= w; i++) P.push(Math.max(-1.5, Math.min(1.5, -1.5 + (i - (j % 2 ? 0.5 : 0)) * s)), -1 + j * dy, 0);
    const W = w + 1; for (let j = 0; j < rows - 1; j++) for (let i = 0; i < w; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (j % 2) T.push(a, b, c, b, d, c); else T.push(a, b, d, a, d, c); }
    return finish(P, T);   // which also drops the empty triangles where the shifted rows meet the edge
  }
  // A ring of radius R and thickness r, in rows shifted like the sheet's.
  function torusMesh(R = 1, r = 0.42, around = 192) {
    const P = [], T = [], across = 2 * Math.round(r * around / R / Math.sqrt(3) * 1.12);
    for (let j = 0; j < across; j++) for (let i = 0; i < around; i++) { const a = (i + (j % 2) / 2) * 2 * Math.PI / around, b = j * 2 * Math.PI / across, q = R + r * Math.cos(b); P.push(q * Math.cos(a), q * Math.sin(a), r * Math.sin(b)); }
    for (let j = 0; j < across; j++) for (let i = 0; i < around; i++) { const k = (j + 1) % across, a = j * around + i, b = j * around + (i + 1) % around, c = k * around + i, d = k * around + (i + 1) % around; if (j % 2) T.push(a, b, d, a, d, c); else T.push(a, b, c, b, d, c); }
    return finish(P, T);
  }

  const SURFACES = {
    torus: { name: 'Torus', make: () => torusMesh() },
    sheet: { name: 'Flat sheet', make: () => sheetMesh(), top: true },
    drum: { name: 'Drum', make: () => W2.discMesh(W2.MESH.rings), top: true },
    sphere: { name: 'Sphere', make: () => W2.sphereMesh(W2.MESH.cuts) },
    hills: { name: 'Hills', equation: 'z = (sin(2x) + cos(2y)) / 3' },
    pretzel: { name: 'Pretzel', equation: 'exp(9 (0.26 - sqrt((sqrt((x - 0.85)^2 + y^2) - 0.65)^2 + z^2))) + exp(9 (0.26 - sqrt((sqrt((x + 0.85)^2 + y^2) - 0.65)^2 + z^2))) = 1' },
    sponge: { name: 'Sponge', equation: 'sin(2x) cos(2y) + sin(2y) cos(2z) + sin(2z) cos(2x) = 0' }
  };
  Object.assign(W2, { SURFACES, readEquation, equationMesh, sheetMesh, torusMesh });
  if (typeof module !== 'undefined') module.exports = W2;
})(typeof window === 'undefined' ? globalThis : window);
