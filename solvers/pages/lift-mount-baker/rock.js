/* Mountains. Which ground belongs to which peak, the surface left behind when one is cut
   away, and putting it down again. Rock is only ever moved: meters taken off one cell are
   added to another. No page code in here, so it also runs under Node. */
(function (root) {
'use strict';
const Rock = {
  // terrain.json: one header, then peaks, lake masks and rows of height steps
  decode(list) {
    const m = Object.assign({}, list[0]), { nx, ny } = m, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    m.z = new Float32Array(nx * ny); m.body = new Uint8Array(nx * ny); m.peaks = []; m.levels = [0, ...m.lakes.map(l => l.level)]; let j = 0, b = 0;
    for (const r of list) {
      if (r.kind === 'peak') m.peaks.push(r);
      else if (r.kind === 'lake') { const a = bytes(r.mask); b++; for (let c = 0; c < nx * ny; c++) if (a[c >> 3] >> (7 - c % 8) & 1) m.body[c] = b; }
      else if (r.kind === 'row') { const a = new Int16Array(bytes(r.z).buffer); let v = 0; for (let i = 0; i < nx; i++) { v += a[i]; m.z[j * nx + i] = v * m.unit; } j++; }
    }
    if (j !== ny) throw Error('map');
    return m;
  },
  // Flood downhill from every peak at once. Ground goes to whichever peak reaches it first,
  // so the borders fall along the valleys and passes. peaks: [{c, k}] on the water grid.
  share(z, wet, nx, ny, peaks) {
    const n = nx * ny, own = new Int16Array(n).fill(-1); let top = 0; for (const p of peaks) top = Math.max(top, z[p.c]);
    const B = Array.from({ length: Math.max(1, Math.ceil(top) + 2) }, () => []), at = (c, lim) => Math.max(0, Math.min(lim, Math.floor(z[c])));
    for (const p of peaks) B[at(p.c, B.length - 1)].push(p.c, p.k);
    for (let q = B.length - 1; q >= 0; q--) { const L = B[q]; // L grows while we read it
      for (let s = 0; s < L.length; s += 2) { const c = L[s], k = L[s + 1]; if (own[c] >= 0 || wet[c]) continue; own[c] = k; const i = c % nx;
        for (let d = 0; d < 9; d++) { if (d === 4) continue; const x = i + d % 3 - 1, e = c + ((d / 3 | 0) - 1) * nx + d % 3 - 1; if (x < 0 || x >= nx || e < 0 || e >= n || own[e] >= 0 || wet[e]) continue; B[at(e, q)].push(e, k); } }
      B[q] = null; }
    return own;
  },
  // Cut peak k loose. Under it goes a smooth sheet stretched between the valleys and passes
  // around it, never above the real ground (a membrane with an obstacle, solved by SOR).
  // Done twice: the first cut finds how thick the mountain is, the second leaves the thin
  // foothills behind and takes only what stands well clear of the valleys.
  cut(map, sim, own, k) {
    const a = Rock.slice(map, sim, own, k); if (!a || !a.cells.length) return null;
    const { nx, ny } = sim, tall = new Uint8Array(own.length), lim = a.max * .16, q = [], mine = new Int16Array(own.length).fill(-1);
    for (let f = 0; f < a.t.length; f++) if (a.t[f] > lim) tall[((a.j0 + (f / a.w | 0)) >> 1) * nx + ((a.i0 + f % a.w) >> 1)] = 1;
    const c0 = ((a.j0 + (a.topAt / a.w | 0)) >> 1) * nx + ((a.i0 + a.topAt % a.w) >> 1); q.push(c0); mine[c0] = k;
    for (let s = 0; s < q.length; s++) { const c = q[s], i = c % nx; for (const e of [i ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx]) if (e >= 0 && e < own.length && tall[e] && mine[e] < 0) { mine[e] = k; q.push(e); } }
    for (let r = 0; r < 2; r++) for (let c = nx; c < own.length - nx; c++) if (mine[c] < 0 && own[c] === k && (mine[c - 1] === k) + (mine[c + 1] === k) + (mine[c - nx] === k) + (mine[c + nx] === k) > 2) mine[c] = k; // fill pinholes
    const b = Rock.slice(map, sim, mine, k); return b && b.cells.length > 8 ? b : a;
  },
  slice(map, sim, own, k) {
    const { nx, ny, z, h } = sim, cells = []; let a0 = nx, a1 = 0, b0 = ny, b1 = 0;
    for (let c = 0; c < own.length; c++) if (own[c] === k) { cells.push(c); const i = c % nx, j = c / nx | 0; a0 = Math.min(a0, i); a1 = Math.max(a1, i); b0 = Math.min(b0, j); b1 = Math.max(b1, j); }
    if (!cells.length) return null;
    a0 = Math.max(0, a0 - 1); b0 = Math.max(0, b0 - 1); a1 = Math.min(nx - 1, a1 + 1); b1 = Math.min(ny - 1, b1 + 1);
    const w = a1 - a0 + 1, H = b1 - b0 + 1, g = new Float64Array(w * H), top = new Float64Array(w * H), free = []; let s = 0, m = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) { const c = (b0 + j) * nx + a0 + i, q = j * w + i; top[q] = z[c]; g[q] = z[c] + (h[c] > .05 ? h[c] + 2 : 0);
      if (own[c] === k && i && j && i < w - 1 && j < H - 1) free.push(q); else if ((i && own[c - 1] === k) || (i < w - 1 && own[c + 1] === k)) { s += g[q]; m++; } }
    s = m ? s / m : 0; for (const q of free) g[q] = Math.min(top[q], s);
    const om = 2 / (1 + Math.sin(Math.PI / Math.max(8, Math.min(w, H)))) * .985;
    for (let r = 0; r < 260; r++) for (const q of free) { const v = g[q] + om * ((g[q - 1] + g[q + 1] + g[q - w] + g[q + w]) / 4 - g[q]); g[q] = v < top[q] ? v : top[q]; }
    // back to the fine grid
    const N = map.nx, i0 = 2 * a0, j0 = 2 * b0, fw = 2 * w, fh = 2 * H, t = new Float32Array(fw * fh), under = new Float32Array(fw * fh), cover = new Float32Array(fw * fh * 4); let vol = 0, best = 0, hi = -1e9, hc = 0;
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      const f = j * fw + i, c = (j0 + j) * N + i0 + i, x = Math.max(0, Math.min(w - 1.001, i / 2 - .25)), y = Math.max(0, Math.min(H - 1.001, j / 2 - .25)), p = x | 0, q = y | 0, u = x - p, v = y - q, e = q * w + p;
      let b = (g[e] * (1 - u) + g[e + 1] * u) * (1 - v) + (g[e + w] * (1 - u) + g[e + w + 1] * u) * v, d = map.z[c] - b;
      if (own[(b0 + (j >> 1)) * nx + a0 + (i >> 1)] !== k || d < 1) d = 0;
      t[f] = d; under[f] = map.z[c] - d; vol += d; if (d > best) best = d; if (d > 0 && map.z[c] > hi) { hi = map.z[c]; hc = f; } for (let o = 0; o < 4; o++) cover[4 * f + o] = map.cover[4 * c + o];
    }
    const thick = new Uint8Array(nx * ny); for (let f = 0; f < t.length; f++) if (t[f] > 0) thick[(b0 + ((f / fw | 0) >> 1)) * nx + a0 + ((f % fw) >> 1)] = 1;
    return { k, cells: cells.filter(c => thick[c]), all: cells, i0, j0, w: fw, h: fh, t, under, cover, volume: vol * map.dx * map.dx, max: best, top: hi, topAt: hc };
  },
  // Take it out of the ground, or put it down di, dj fine cells away (both even). Returns meters per water cell.
  move(map, sim, b, sign, di, dj) {
    const N = map.nx, dz = new Float32Array(sim.nx * sim.ny); let lost = 0;
    for (let f = 0; f < b.t.length; f++) { const d = b.t[f]; if (d <= 0) continue; const i = b.i0 + f % b.w + di, j = b.j0 + (f / b.w | 0) + dj;
      if (i < 0 || j < 0 || i >= N || j >= map.ny) { lost += d; continue; }
      const c = j * N + i; map.z[c] += sign * d; dz[(j >> 1) * sim.nx + (i >> 1)] += d / 4;
      if (sign < 0) map.cover[4 * c + 2] = Math.max(map.cover[4 * c + 2], Math.min(1, d / 50));
      else if (d > 2) { map.body[c] = 0; map.cover[4 * c] = b.cover[4 * f] - di; map.cover[4 * c + 1] = b.cover[4 * f + 1] - dj; map.cover[4 * c + 2] = b.cover[4 * f + 2]; } }
    for (let c = 0; c < dz.length; c++) if (dz[c]) { sim.z[c] += sign * dz[c]; sim.poke(c); } sim.dirty = true;
    b.lost = lost * map.dx * map.dx; return dz;
  }
};
root.Rock = Rock; if (typeof module !== 'undefined') module.exports = Rock;
})(typeof self !== 'undefined' ? self : globalThis);
