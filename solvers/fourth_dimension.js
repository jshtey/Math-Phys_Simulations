/* Solver 60 on the Solver map. Global FourthDimension, or require() in Node.
   Lines 268 to 401 of fourth_dimension.html (main, 9bc1cab), unchanged.
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
const PHI = (1 + Math.sqrt(5)) / 2, TAU = 2 * Math.PI;

function perms4() {
  const out = [];
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) for (let d = 0; d < 4; d++) {
    const p = [a, b, c, d];
    if (new Set(p).size < 4) continue;
    let inv = 0;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (p[i] > p[j]) inv++;
    out.push({ p, even: inv % 2 === 0 });
  }
  return out;
}
// every distinct point reached from base by permuting its coordinates (all, or even permutations only) and flipping signs
function orbit(base, evenOnly) {
  const seen = new Map();
  for (const { p, even } of perms4()) {
    if (evenOnly && !even) continue;
    for (let s = 0; s < 16; s++) {
      const v = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) v[p[i]] = base[i] * ((s >> i) & 1 ? -1 : 1) + 0;
      const key = v.map(x => Math.round(x * 1e6) + 0).join(",");
      if (!seen.has(key)) seen.set(key, v);
    }
  }
  return [...seen.values()];
}
const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
const sub4 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3]];
// the vector at right angles to three others: the four 3 x 3 minors, with alternating sign
function cross4(a, b, c) {
  const d = (i, j, k) => a[i] * (b[j] * c[k] - b[k] * c[j]) - a[j] * (b[i] * c[k] - b[k] * c[i]) + a[k] * (b[i] * c[j] - b[j] * c[i]);
  return [d(1, 2, 3), -d(0, 2, 3), d(0, 1, 3), -d(0, 1, 2)];
}

function buildPolytope(raw, givenEdges, noCells) {
  const n = raw.length;
  let r = 0;
  for (const v of raw) r = Math.max(r, Math.hypot(v[0], v[1], v[2], v[3]));
  const V = raw.map(v => v.map(x => x / r));
  let E = givenEdges;
  if (!E) {                                    // edges: every pair at the shortest distance
    const d2 = (a, b) => { let s = 0; for (let k = 0; k < 4; k++) { const d = a[k] - b[k]; s += d * d; } return s; };
    let min = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = d2(V[i], V[j]); if (d < min) min = d; }
    const lim = min * (1 + 1e-6);
    E = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (d2(V[i], V[j]) <= lim) E.push([i, j]);
  }
  const shape = { V, E, faces: [], cells: [] };
  if (noCells) return shape;
  const nb = V.map(() => []);
  for (const [i, j] of E) { nb[i].push(j); nb[j].push(i); }

  // cells: a hyperplane through a vertex and three of its neighbors that leaves every vertex on one side
  const eps = 1e-7, seen = new Set(), cells = shape.cells;
  for (let v = 0; v < n; v++) {
    const N = nb[v], P = V[v];
    for (let a = 0; a < N.length; a++) for (let b = a + 1; b < N.length; b++) for (let c = b + 1; c < N.length; c++) {
      const nrm = cross4(sub4(V[N[a]], P), sub4(V[N[b]], P), sub4(V[N[c]], P));
      const len = Math.hypot(nrm[0], nrm[1], nrm[2], nrm[3]);
      if (len < 1e-9) continue;
      let h = dot4(nrm, P) / len;
      const sg = h < 0 ? -1 / len : 1 / len;
      for (let k = 0; k < 4; k++) nrm[k] *= sg;
      h = Math.abs(h);
      if (h < eps) continue;
      let ok = true;
      const on = [];
      for (let i = 0; i < n; i++) {
        const s = dot4(nrm, V[i]) - h;
        if (s > eps) { ok = false; break; }
        if (s > -eps) on.push(i);
      }
      if (!ok) continue;
      const key = on.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      const cen = [0, 0, 0, 0];
      for (const i of on) for (let k = 0; k < 4; k++) cen[k] += V[i][k] / on.length;
      cells.push({ v: on, n: nrm, cen, f: [], e: [] });
    }
  }
  const NC = cells.length, at = V.map(() => []);
  cells.forEach((c, ci) => { for (const i of c.v) at[i].push(ci); });

  // faces: two cells that share three or more vertices share a face
  const share = new Map();
  for (let i = 0; i < n; i++) {
    const L = at[i];
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const key = L[a] * NC + L[b];
      share.set(key, (share.get(key) || 0) + 1);
    }
  }
  for (const [key, count] of share) {
    if (count < 3) continue;
    const ci = Math.floor(key / NC), cj = key % NC, inJ = new Set(cells[cj].v);
    const S = new Set(cells[ci].v.filter(i => inJ.has(i)));
    const loop = [];
    let prev = -1, cur = S.values().next().value;
    for (let guard = 0; guard < S.size; guard++) {      // walk round the polygon along its edges
      loop.push(cur);
      const next = nb[cur].find(x => S.has(x) && x !== prev && (loop.length < 2 || x !== loop[0] || loop.length === S.size));
      prev = cur;
      if (next === undefined || next === loop[0]) break;
      cur = next;
    }
    if (loop.length < 3) continue;
    cells[ci].f.push(shape.faces.length);
    cells[cj].f.push(shape.faces.length);
    shape.faces.push(loop);
  }
  E.forEach(([i, j], ei) => { for (const ci of at[i]) if (at[j].includes(ci)) cells[ci].e.push(ei); });
  return shape;
}

const VERTS = {
  cell5: () => { const s = 1 / Math.sqrt(5); return [[1, 1, 1, -s], [1, -1, -1, -s], [-1, 1, -1, -s], [-1, -1, 1, -s], [0, 0, 0, 4 * s]]; },
  cell8: () => orbit([1, 1, 1, 1]),
  cell16: () => orbit([1, 0, 0, 0]),
  cell24: () => orbit([1, 1, 0, 0]),
  cell600: () => [...orbit([1, 0, 0, 0]), ...orbit([.5, .5, .5, .5]), ...orbit([PHI / 2, .5, 1 / (2 * PHI), 0], true)],
  cell120: () => getShape("cell600").cells.map(c => c.cen),   // the dual: one vertex at the center of each tetrahedron
  duoprism: () => {
    const out = [], n = 16;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const a = TAU * i / n, b = TAU * j / n;
      out.push([Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]);
    }
    return out;
  },
};
// circles of the Hopf fibration: the fibers over three circles of latitude on the 2-sphere, each a torus of linked rings

const solverApi = { buildPolytope };
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.FourthDimension = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
