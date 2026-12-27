/* The water on the mountain: a square window of the land and water engine (lib/water.js), that moves to where the water is. No page code: runs in a worker, or in Node for the tests. Global Pool.
   LAWS      The shallow water equations: water is kept and pushed by its own weight (lib/water.js, which lists its sources).
   FIT       Manning's friction, 0.035, the land and water engine's own value (Arcement and Schneider 1984, USGS WSP 2339). It is for stream beds; nobody measured it for water on snow.
   SIMPLE    One speed from top to bottom, no splashes. Nothing soaks in and nothing freezes, though this is winter. Snow does not melt. Water that leaves the window is gone. */
(function (root) {
'use strict';
const Water = typeof module === 'object' && module.exports ? require('./lib/water.js') : root.Water, { min, max, floor, ceil, round, hypot, abs } = Math;
class Pool {
  /** x0, z0: corner in map meters; z: ground of each square */
  constructor(o) { this.n = o.n; this.cell = o.cell; this.mm = 0; this.open(o.x0, o.z0, o.z); }
  open(x0, z0, z) { const old = this.w, n = this.n, c = this.cell, w = new Water({ nx: n, ny: n, cell: c, z, manning: 0.035, edges: 'open' }); if (old) { const di = round((x0 - this.x0) / c), dj = round((z0 - this.z0) / c); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= n || b >= n) continue; const k = j * n + i, q = b * n + a; w.h[k] = old.h[q]; w.hu[k] = old.hu[q]; w.hv[k] = old.hv[q]; } w.wake(); } this.w = w; this.x0 = x0; this.z0 = z0; if (this.mm) w.setRain(this.mm); }
  circle(x, z, r, f) { const n = this.n, c = this.cell, u = (x - this.x0) / c - 0.5, v = (z - this.z0) / c - 0.5, m = max(r / c, 0.75); for (let j = max(1, floor(v - m)); j <= min(n - 2, ceil(v + m)); j++) for (let i = max(1, floor(u - m)); i <= min(n - 2, ceil(u + m)); i++) { const q = ((i - u) ** 2 + (j - v) ** 2) / (m * m); if (q < 1) f(j * n + i, (1 - q) ** 2); } }
  /** Put vol cubic meters of still water in the circle */
  pour(x, z, r, vol) { let s = 0; this.circle(x, z, r, (k, f) => { s += f; }); if (!s) return 0; let v = 0; this.circle(x, z, r, (k, f) => { v += this.w.add(k, vol / this.w.A * f / s); }); return v; }
  /** Take up to m meters of depth out of the circle: the cubic meters you got */
  take(x, z, r, m) { let v = 0; this.circle(x, z, r, (k, f) => { if (this.w.h[k] > 0) v -= this.w.add(k, -m * min(1, 3 * f)); }); return v; }
  rain(mm) { this.mm = mm; this.w.setRain(mm); }
  /** New ground heights for some squares: water there rides up or down with it */
  ground(i0, j0, ni, z) { const w = this.w; for (let k = 0; k < z.length; k++) { const c = (j0 + floor(k / ni)) * this.n + i0 + k % ni, d = z[k] - w.z[c]; if (d) w.moveGround(d, c); } }
  dry() { const w = this.w; for (let k = 0; k < w.h.length; k++) if (w.h[k]) w.add(k, -w.h[k]); }
  volume() { return this.w.volume(); }
  /** Run up to `seconds` of water time, stop after `ms` of work. Returns the seconds done. */
  run(seconds, ms = 1e9) { const t = Date.now(); let done = 0; while (done < seconds - 1e-6 && Date.now() - t < ms) done += this.w.step(seconds - done); return done; }
}
if (typeof module === 'object' && module.exports) module.exports = Pool; else root.Pool = Pool;
})(typeof self !== 'undefined' ? self : this);
