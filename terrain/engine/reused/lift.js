/* Exact lifting. How much comes off each cell to make up the volume asked for, what a ball, cube
   or cone of that volume measures, and where its columns land. No page code in here, so it also
   runs under Node. Volumes in cubic meters, lengths in meters. */
(function (root) {
'use strict';
const { PI, min, max, abs, sqrt, cbrt, ceil, floor, hypot } = Math;
const FLOOR = -400; // the lowest a cut in the rock may go, m above sea level
const Lift = {
  FLOOR,
  // Skim from the top down to one flat level. top: surface of each cell, cap: the most each can
  // give, want: sum of meters to take. Returns meters per cell, adding up to want (or to all there is).
  level(top, cap, want) {
    const n = top.length, d = new Float64Array(n); let all = 0, lo = 1e9, hi = -1e9; for (let c = 0; c < n; c++) { all += cap[c]; if (cap[c] > 0) { lo = min(lo, top[c] - cap[c]); hi = max(hi, top[c]); } }
    if (!(want > 0) || !(all > 0)) return d; if (want >= all) { d.set(cap); return d; }
    const sum = L => { let s = 0; for (let c = 0; c < n; c++) { const t = top[c] - L; if (t > 0) s += min(t, cap[c]); } return s; };
    for (let r = 0; r < 70; r++) { const m = (lo + hi) / 2; if (sum(m) > want) lo = m; else hi = m; }
    let s = 0, k = 0; for (let c = 0; c < n; c++) { d[c] = min(cap[c], max(0, top[c] - hi)); s += d[c]; if (d[c] > 0 && d[c] < cap[c]) k++; }
    if (!k) { let b = 0; for (let c = 1; c < n; c++) if (top[c] > top[b] && cap[c] > 0) b = c; d[b] += want - s; return d; }
    for (let r = 0; r < 3; r++) { s = 0; for (let c = 0; c < n; c++) s += d[c]; const e = (want - s) / k; for (let c = 0; c < n; c++) if (d[c] > 0 && d[c] < cap[c]) d[c] = max(0, min(cap[c], d[c] + e)); } // what rounding left over
    return d;
  },
  // Is this point inside the outline? o: {kind: 'round' | 'square' | 'draw', x, z, w, line: [[x, z], ...]}
  inside(o, x, z) {
    if (o.kind === 'round') return hypot(x - o.x, z - o.z) <= o.w / 2;
    if (o.kind === 'square') return abs(x - o.x) <= o.w / 2 && abs(z - o.z) <= o.w / 2;
    let on = false; const a = o.line; for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > z) !== (a[j][1] > z) && x < (a[j][0] - a[i][0]) * (z - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) on = !on;
    return on;
  },
  // Cells of a grid inside an outline, and always the one at its middle
  cells(o, dx, nx, ny) {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; if (o.kind === 'draw') for (const p of o.line) { a = min(a, p[0]); b = max(b, p[0]); c = min(c, p[1]); d = max(d, p[1]); } else { a = o.x - o.w / 2; b = o.x + o.w / 2; c = o.z - o.w / 2; d = o.z + o.w / 2; }
    const out = [], i1 = min(nx - 1, floor(b / dx)), j1 = min(ny - 1, floor(d / dx)); for (let j = max(0, floor(c / dx)); j <= j1; j++) for (let i = max(0, floor(a / dx)); i <= i1; i++) if (Lift.inside(o, (i + .5) * dx, (j + .5) * dx)) out.push(j * nx + i);
    if (!out.length) out.push(min(ny - 1, max(0, floor((c + d) / 2 / dx))) * nx + min(nx - 1, max(0, floor((a + b) / 2 / dx)))); return out;
  },
  // Water to take from these cells
  water(sim, cells, volume) { return Lift.level(cells.map(c => sim.z[c] + sim.h[c]), cells.map(c => sim.h[c]), volume / sim.A); },
  // A loose piece of rock in the form rock.js uses. f: cells of the fine grid, d: meters off each
  piece(map, f, d, k) {
    const N = map.nx, A = map.dx * map.dx; let a = 1e9, b = -1, c = 1e9, e = -1; f.forEach((q, n) => { if (d[n] > 0) { const i = q % N, j = q / N | 0; a = min(a, i); b = max(b, i); c = min(c, j); e = max(e, j); } }); if (b < 0) return null;
    a = max(0, a - 2); c = max(0, c - 2); b = min(N - 1, b + 2); e = min(map.ny - 1, e + 2); const w = b - a + 1, h = e - c + 1, t = new Float64Array(w * h), under = new Float32Array(w * h), cover = new Float32Array(w * h * 4), wet = new Set();
    f.forEach((q, n) => { if (d[n] > 0) { t[((q / N | 0) - c) * w + q % N - a] = d[n]; wet.add(((q / N | 0) >> 1) * (N >> 1) + ((q % N) >> 1)); } });
    let s = 0, m = 0, top = -1e9, at = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const g = j * w + i, q = (c + j) * N + a + i; under[g] = map.z[q] - t[g]; s += t[g]; m = max(m, t[g]); if (t[g] > 0 && map.z[q] > top) { top = map.z[q]; at = g; } for (let o = 0; o < 4; o++) cover[4 * g + o] = map.cover[4 * q + o]; }
    const cells = [...wet]; return { k, cells, all: cells, i0: a, j0: c, w, h, t, under, cover, volume: s * A, max: m, top, topAt: at };
  },
  // Width and height of a body of this volume. wide: 1 is the plain shape, 2 is twice as wide and a quarter as tall
  size(form, V, wide = 1) {
    const w = form === 'ball' ? 2 * cbrt(3 * V / (4 * PI)) : form === 'cone' ? 2 * cbrt(3 * V / (2 * PI)) : cbrt(V); return { w: w * wide, h: w / (wide * wide) };
  },
  // Bottom and top of the body over a point, measured from its base. null: nothing there
  column(form, s, x, z) {
    if (form === 'cube') return abs(x) <= s.w / 2 && abs(z) <= s.w / 2 ? [0, s.h] : null;
    const q = hypot(x, z) / (s.w / 2); if (q >= 1) return null; if (form === 'cone') return [0, s.h * (1 - q)]; const y = s.h / 2 * sqrt(1 - q * q); return [s.h / 2 - y, s.h / 2 + y];
  },
  // The same body as columns on a grid: meters in each cell, adding up to V exactly, and how high each column's foot is
  columns(form, V, wide, cx, cz, dx, nx, ny) {
    const s = Lift.size(form, V, wide), n = min(1400, max(60, ceil(s.w / dx * 8))), e = s.w / n, m = new Map(); let all = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) * e - s.w / 2, z = (j + .5) * e - s.w / 2, y = Lift.column(form, s, x, z); if (!y) continue; const t = y[1] - y[0], a = floor((cx + x) / dx), b = floor((cz + z) / dx), out = a < 0 || b < 0 || a >= nx || b >= ny, c = out ? -1 : b * nx + a; let r = m.get(c); if (!r) m.set(c, r = [0, 0]); r[0] += t; r[1] += t * y[0]; all += t; }
    const k = V / (dx * dx) / all, cells = [], d = [], foot = []; let out = 0; for (const [c, r] of m) if (c < 0) out = r[0] * k * dx * dx; else { cells.push(c); d.push(r[0] * k); foot.push(r[1] / r[0]); }
    return { cells, d, foot, out, size: s };
  },
  // How far a point is from the body, for the drone. p: from the middle of its base
  distance(form, s, p) {
    const [x, y, z] = p, r = s.w / 2, h = s.h / 2;
    if (form === 'ball') { const k = hypot(x / r, (y - h) / h, z / r); return (k - 1) * min(r, h); }
    if (form === 'cube') { const a = abs(x) - r, b = abs(y - h) - h, c = abs(z) - r; return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0); }
    const q = hypot(x, z), l = hypot(s.h, r); return max(((q - r) * s.h + y * r) / l, -y);
  }
};
root.Lift = Lift; if (typeof module !== 'undefined') module.exports = Lift;
})(typeof self !== 'undefined' ? self : globalThis);
