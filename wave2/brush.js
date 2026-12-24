/* The brush: where the pointer meets the surface, which points lie near there, and the ring drawn around it. */
(function (root) {
  'use strict';
  const W2 = root.W2;
  function Brush(mesh) {
    const { pos, tri, n } = mesh, start = new Uint32Array(n + 1), dist = new Float64Array(n).fill(Infinity), touched = []; let to = [];
    { const near = Array.from({ length: n }, () => new Set()); for (let q = 0; q < tri.length; q += 3) for (let k = 0; k < 3; k++) { near[tri[q + k]].add(tri[q + (k + 1) % 3]); near[tri[q + (k + 1) % 3]].add(tri[q + k]); } near.forEach((s, i) => { to.push(...s); start[i + 1] = to.length; }); to = Uint32Array.from(to); }
    // The nearest triangle that a ray meets, using the points `at` as drawn now. Gives the place on the still surface.
    function hit({ from: o, dir: d }, at) {
      let best = Infinity, out = null;
      for (let q = 0; q < tri.length; q += 3) {
        const a = 3 * tri[q], b = 3 * tri[q + 1], c = 3 * tri[q + 2], ax = at[a], ay = at[a + 1], az = at[a + 2];
        const ux = at[b] - ax, uy = at[b + 1] - ay, uz = at[b + 2] - az, vx = at[c] - ax, vy = at[c + 1] - ay, vz = at[c + 2] - az;
        const px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx, det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-14) continue;
        const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, s = (sx * px + sy * py + sz * pz) / det; if (s < 0 || s > 1) continue;
        const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, t = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (t < 0 || s + t > 1) continue;
        const far = (vx * qx + vy * qy + vz * qz) / det; if (far > 0 && far < best) { best = far; const w = 1 - s - t; out = { p: [0, 1, 2].map(i => w * pos[a + i] + s * pos[b + i] + t * pos[c + i]), i: tri[q + (w > s && w > t ? 0 : s > t ? 1 : 2)] }; }
      }
      return out;
    }
    // Points within `reach` of the hit that can be walked to without leaving that reach. So a brush on one side of
    // a thin shape does not touch the other side, unless the way round is as short as the brush is wide.
    function spread({ p, i }, reach) {
      for (const k of touched) dist[k] = Infinity; touched.length = 0;
      const add = k => { if (dist[k] < Infinity) return; const r = Math.hypot(pos[3 * k] - p[0], pos[3 * k + 1] - p[1], pos[3 * k + 2] - p[2]); if (r > reach && k !== i) return; dist[k] = r; touched.push(k); };
      add(i); for (let q = 0; q < touched.length; q++) for (let k = start[touched[q]]; k < start[touched[q] + 1]; k++) add(to[k]);
      return touched;
    }
    // A smooth bump, 1 high, whose radius is the ring's radius: exp(-d^2 / (2 r^2)), as in the first wave sim,
    // lowered by the 1% that is left at 3 r, so that a tall one meets the surface without a step.
    function bump(sim, h, r) {
      const f = new Float64Array(n), foot = Math.exp(-4.5); let sum = 0;
      for (const k of spread(h, 3 * r)) if (!mesh.fixed[k]) { f[k] = Math.max(0, (Math.exp(-(dist[k] ** 2) / (2 * r * r)) - foot) / (1 - foot)); sum += f[k] * sim.mass[k]; }
      const own = sim.piece[h.i], area = sim.whole[own]; if (area) { sum /= area; for (let k = 0; k < n; k++) if (sim.piece[k] === own) f[k] -= sum; }   // nothing pulls back a shift of a whole closed piece
      return f;
    }
    // The ring: where the distance from the hit is exactly r, as short lines across the triangles.
    function ring(h, r, at, lift, out) {
      let c = 0; const list = spread(h, 1.6 * r + 0.06), P = out.pos, cut = (a, b) => { const t = (r - dist[a]) / (dist[b] - dist[a]); for (let d = 0; d < 3; d++) P[c++] = at[3 * a + d] + (at[3 * b + d] - at[3 * a + d]) * t + lift[d]; };
      if (list.length) for (let q = 0; q < tri.length; q += 3) {
        const a = tri[q], b = tri[q + 1], e = tri[q + 2]; if (dist[a] === Infinity || dist[b] === Infinity || dist[e] === Infinity) continue;
        const A = dist[a] < r, B = dist[b] < r, E = dist[e] < r; if (A === B && B === E) continue; if (c + 6 > P.length) break;
        if (A !== B) cut(a, b); if (B !== E) cut(b, e); if (E !== A) cut(e, a);
      }
      out.count = c / 3; return out;
    }
    return { hit, bump, ring };
  }
  root.W2.Brush = Brush;
  if (typeof module !== 'undefined') module.exports = W2;
})(typeof window === 'undefined' ? globalThis : window);
