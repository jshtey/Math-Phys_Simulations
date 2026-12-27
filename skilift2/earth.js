/* Land you can lift, drop, build and dig, on the 2 m ground. No drawing. Global Earth, or require() in Node.
   LAWS      Land is kept: every cubic meter that slides from one square arrives in the next, and what you lift is exactly what you hold and drop.
   MEASURED  Piled snow stands at up to 38 degrees (Wikipedia, Angle of repose). Steeper than that it slides down, unless the ground was already steeper there when you came: rock and old firm snow stay.
   SIMPLE    One material. It slides without speed or momentum: this is the shape at rest, not an avalanche. The circle's round profile is chosen. So is the 3 m of snow over the earth in the picture. Dig and Build make land go away and appear.
   Moguls ride along on top. The terrain park, buildings and the edge of the map keep their shape (shut). */
(function (root) {
'use strict';
const { min, max, abs, floor, ceil, hypot, sqrt, tan, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, REPOSE = tan(38 * PI / 180), DEEP = 150, MOST = 250;
class Earth {
  constructor(land) { this.land = land; this.first = land.first = land.a.slice(); this.load = 0; this.box = null; this.old = null; this.mark(); }
  /** Where the ground must stay: 0 shut, 1 free, and a ramp of 5 squares between */
  mark() {
    const L = this.land, w = L.w, h = L.h, n = w * h, F = this.free = new Uint8Array(n).fill(5), K = L.park, put = (x, z, r) => { const u = (x - L.x0) / L.d, v = (z - L.z0) / L.d, m = r / L.d; for (let j = max(0, floor(v - m)); j <= min(h - 1, ceil(v + m)); j++) for (let i = max(0, floor(u - m)); i <= min(w - 1, ceil(u + m)); i++) F[j * w + i] = 0; };
    if (L.pit) for (let k = 0; k < n; k++) if (L.pit[k]) F[k] = 0; if (K) for (const o of K.sites) { const r = o.len + o.half + 24; for (let j = max(0, floor((o.z - r - L.z0) / L.d)); j <= min(h - 1, (o.z + r - L.z0) / L.d); j++) for (let i = max(0, floor((o.x - r - L.x0) / L.d)); i <= min(w - 1, (o.x + r - L.x0) / L.d); i++) { const [s, t] = K.local(o, L.x0 + i * L.d, L.z0 + j * L.d), e = (o.edge || 12) + 2; if (s > -e && s < o.len + e && abs(t) < o.half + e) F[j * w + i] = 0; } }
    for (const b of L.map.buildings) { const p = b.at; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], q = hypot(c[0] - a[0], c[1] - a[1]); for (let s = 0; s <= q; s += 2) put(a[0] + (c[0] - a[0]) * s / (q || 1), a[1] + (c[1] - a[1]) * s / (q || 1), 5); } }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (i < 20 || j < 20 || i > w - 21 || j > h - 21) F[j * w + i] = 0;
    for (let j = 1; j < h; j++) for (let i = 1; i < w; i++) { const k = j * w + i; F[k] = min(F[k], F[k - 1] + 1, F[k - w] + 1); } for (let j = h - 2; j >= 0; j--) for (let i = w - 2; i >= 0; i--) { const k = j * w + i; F[k] = min(F[k], F[k + 1] + 1, F[k + w] + 1); }
  }
  open(x, z) { const L = this.land, i = Math.round((x - L.x0) / L.d), j = Math.round((z - L.z0) / L.d); return i >= 0 && j >= 0 && i < L.w && j < L.h && this.free[j * L.w + i] > 0; }
  /** One square goes up by v meters. Everything that knows its height hears of it. */
  add(k, v) { const L = this.land; if (this.old && !this.old.has(k)) this.old.set(k, L.a[k]); L.a[k] += v; if (L.park && L.park.old) L.park.old[k] += v; }
  grow(i0, j0, i1, j1) { const b = this.box; if (!b) this.box = { i0, j0, i1, j1 }; else { b.i0 = min(b.i0, i0); b.j0 = min(b.j0, j0); b.i1 = max(b.i1, i1); b.j1 = max(b.j1, j1); } const s = this.slide; if (!s) this.slide = { i0, j0, i1, j1 }; else { s.i0 = min(s.i0, i0); s.j0 = min(s.j0, j0); s.i1 = max(s.i1, i1); s.j1 = max(s.j1, j1); } }
  /** The circle: f(cell, share 0..1). Highest in the middle, level with the ground at the rim. */
  circle(x, z, r, f) { const L = this.land, w = L.w, R = max(r, 1.5 * L.d), u = (x - L.x0) / L.d, v = (z - L.z0) / L.d, m = R / L.d, i0 = max(1, floor(u - m)), i1 = min(w - 2, ceil(u + m)), j0 = max(1, floor(v - m)), j1 = min(L.h - 2, ceil(v + m)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = ((i - u) ** 2 + (j - v) ** 2) / (m * m); if (q < 1) { const k = j * w + i, s = (1 - q) ** 2 * this.free[k] / 5; if (s > 0) f(k, s); } } return [i0, j0, i1, j1]; }
  /** Begin a stroke, so that it can be undone */
  begin() { this.old = new Map(); this.was = this.load; }
  end() { const o = this.old && this.old.size ? { cells: this.old, load: this.was } : null; this.old = null; return o; }
  undo(o) { const L = this.land; let i0 = 1e9, j0 = 1e9, i1 = -1, j1 = -1; this.old = null; for (const [k, y] of o.cells) { this.add(k, y - L.a[k]); const i = k % L.w, j = floor(k / L.w); i0 = min(i0, i); i1 = max(i1, i); j0 = min(j0, j); j1 = max(j1, j); } this.load = o.load; if (i1 >= 0) { this.grow(i0, j0, i1, j1); this.slide = null; } }
  /** Raise the middle of the circle by m meters (down if negative). Returns the cubic meters that were moved. */
  shape(x, z, r, m) { const L = this.land, a = L.a, A = L.d * L.d; let vol = 0; const b = this.circle(x, z, r, (k, s) => { let v = m * s; const y = a[k] + v, lo = this.first[k] - DEEP, hi = this.first[k] + MOST; if (y < lo) v = min(0, lo - a[k]); else if (y > hi) v = max(0, hi - a[k]); if (v) { this.add(k, v); vol += v; } }); this.grow(...b); return vol * A; }
  dig(x, z, r, m) { return -this.shape(x, z, r, -m); }
  build(x, z, r, m) { return this.shape(x, z, r, m); }
  /** Take land out of the circle into your hand */
  lift(x, z, r, m) { const v = -this.shape(x, z, r, -m); this.load += v; return v; }
  /** Put vol cubic meters down in the circle; it slides out from there by itself. Returns false if the ground is shut there. */
  drop(x, z, r, vol) { let s = 0; const A = this.land.d ** 2; this.circle(x, z, r, (k, f) => { s += f; }); if (s < 0.5) return false; const b = this.circle(x, z, r, (k, f) => this.add(k, vol / A * f / s)); this.grow(...b); return true; }
  /** Let too steep land slide for a number of sweeps. True while something still moves. Each pair of neighbors passes land from the higher to the lower until the slope is allowed. */
  settle(sweeps = 4) {
    const s = this.slide; if (!s) return false; const L = this.land, w = L.w, a = L.a, F = this.first, f = this.free, d = L.d, N = [[1, d], [w, d], [w + 1, d * Math.SQRT2], [w - 1, d * Math.SQRT2]];
    for (let q = 0; q < sweeps; q++) { let i0 = 1e9, j0 = 1e9, i1 = -1, j1 = -1; this.turn = !this.turn; const A = max(2, s.i0 - 1), B = min(w - 3, s.i1 + 1), C = max(2, s.j0 - 1), D = min(L.h - 3, s.j1 + 1), nj = D - C, ni = B - A;
      for (let jj = 0; jj <= nj; jj++) for (let ii = 0; ii <= ni; ii++) { const j = this.turn ? C + jj : D - jj, i = this.turn ? A + ii : B - ii, k = j * w + i; if (!f[k]) continue;
        for (const [o, dist] of N) { const m = k + o; if (!f[m]) continue; const g = a[k] - a[m], G = F[k] - F[m], most = REPOSE * dist, lim = g > 0 ? max(most, G) : max(most, -G), over = abs(g) - lim; if (over > 0.004) { const v = 0.24 * over * (g > 0 ? 1 : -1) * (o > 1 && dist > d ? 0.8 : 1); this.add(k, -v); this.add(m, v); i0 = min(i0, i - 1); i1 = max(i1, i + 1); j0 = min(j0, j); j1 = max(j1, j + 1); } } }
      if (i1 < 0) { this.slide = null; return false; } s.i0 = i0; s.i1 = i1; s.j0 = j0; s.j1 = j1; const b = this.box; if (!b) this.box = { i0, j0, i1, j1 }; else { b.i0 = min(b.i0, i0); b.j0 = min(b.j0, j0); b.i1 = max(b.i1, i1); b.j1 = max(b.j1, j1); } }
    return true;
  }
  /** The box of squares that changed since the last call, or null */
  changed() { const b = this.box; this.box = null; return b; }
  /** What differs from the first ground: {box: [i0, j0, i1, j1], d: Int16Array in cm}, or null */
  save() { const L = this.land, ref = this.first; let i0 = 1e9, j0 = 1e9, i1 = -1, j1 = -1; const dif = k => L.a[k] - ref[k]; for (let j = 0, k = 0; j < L.h; j++) for (let i = 0; i < L.w; i++, k++) if (this.free[k] && abs(dif(k)) > 0.005) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; } if (i1 < 0) return null; const n = i1 - i0 + 1, d = new Int16Array(n * (j1 - j0 + 1)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * L.w + i; if (this.free[k]) d[(j - j0) * n + i - i0] = clamp(Math.round(dif(k) * 100), -32767, 32767); } return { box: [i0, j0, i1, j1], d }; }
  restore(s) { const L = this.land, [i0, j0, i1, j1] = s.box, n = i1 - i0 + 1; if (!(i0 >= 0 && j0 >= 0 && i1 < L.w && j1 < L.h && s.d.length === n * (j1 - j0 + 1))) return false; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * L.w + i, v = s.d[(j - j0) * n + i - i0] / 100; if (v && this.free[k]) this.add(k, this.first[k] + v - L.a[k]); } this.grow(i0, j0, i1, j1); this.slide = null; return true; }
  /** Every square back to the measured ground */
  reset() { const L = this.land; let i0 = 1e9, j0 = 1e9, i1 = -1, j1 = -1; for (let j = 0, k = 0; j < L.h; j++) for (let i = 0; i < L.w; i++, k++) if (this.free[k] && L.a[k] !== this.first[k]) { this.add(k, this.first[k] - L.a[k]); L.a[k] = this.first[k]; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; } this.load = 0; if (i1 >= 0) { this.grow(i0, j0, i1, j1); this.slide = null; } }
}
Object.assign(Earth, { REPOSE, DEEP, MOST }); if (typeof module === 'object' && module.exports) module.exports = Earth; else root.Earth = Earth;
})(typeof self !== 'undefined' ? self : this);
