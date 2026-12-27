/* Moguls: how skiers build them, and the finished map of them. No drawing. Global Moguls, or require() in Node.
   Nothing here says "a bump goes there". Skiers come down one by one. Every turn scrapes snow away and leaves it a little farther down. At first they turn anywhere;
   once the snow is about 0.1 m uneven they turn where the bumps let them, and rows of moguls appear by themselves.
   LAWS      Snow is kept: what a turn scrapes off is put down again. A skier at steady speed loses to the snow the work gravity does, less friction and air drag, so a turn on a steep slope moves more snow and one on a flat slope none.
   MEASURED  Bahr, Pfeffer and Browning, "The surprising motion of ski moguls", Physics Today 62(11), 68 (2009): a checkerboard about 5.7 m apart; one turn moves about 1 cm; from about 0.1 m skiers turn on the downhill side;
             the field creeps uphill about 10 m in a season of 10,000 runs, 0.08 m a day.
   FIT       UP, how far above the lowest spot they scrape, so that the creep comes out right on a 28 degree slope.
   ESTIMATE  TOP, the height at which a bump stops growing (no measured height found). LIMIT: packed snow falls over when steeper than 42 degrees. */
(function (root) {
'use strict';
const { floor, min, max, abs, exp, sqrt, hypot, tan, sin, cos, log, PI, round } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const GAP = 5.7 / Math.SQRT2, VARY = 0.25, A = 0.01, Q = 1.1, PUSH = 2.5, UP = 0.9, TOP = 0.6, LIMIT = tan(42 * PI / 180), FEEL = 0.1, PULL = 0.02, STEP = 0.006;
class Making {
  /** base(x, z): ground without moguls. Squares of 1 m. ok(x, z): may one ski and pile snow here? wrap: the edges join (for tests) */
  constructor(base, x0, z0, w, h, { ok = () => true, wrap = false, seed = 5 } = {}) { Object.assign(this, { base, x0, z0, w, h, ok, wrap, a: new Float32Array(w * h), used: new Map(), turns: 0, seed }); this.R = 3; this.kern = new Float32Array(49); }
  rnd() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  bell() { return sqrt(-2 * log(this.rnd() || 1e-9)) * cos(2 * PI * this.rnd()); }
  id(i, j) { if (this.wrap) { i = ((i % this.w) + this.w) % this.w; j = ((j % this.h) + this.h) % this.h; } else if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -1; return j * this.w + i; }
  at(x, z) { const u = x - this.x0, v = z - this.z0, i = floor(u), j = floor(v), f = u - i, e = v - j, a = this.a, g = (p, q) => { const k = this.id(p, q); return k < 0 ? 0 : a[k]; }; return (g(i, j) * (1 - f) + g(i + 1, j) * f) * (1 - e) + (g(i, j + 1) * (1 - f) + g(i + 1, j + 1) * f) * e; }
  /** Add v (m high in the middle) of snow around (x, z), as a small round heap. Exactly the same volume every time. */
  heap(x, z, v) { const u = x - this.x0, w = z - this.z0, I = round(u), J = round(w), K = this.kern; let s = 0; for (let j = -3, n = 0; j <= 3; j++) for (let i = -3; i <= 3; i++, n++) s += K[n] = exp(-((I + i - u) ** 2 + (J + j - w) ** 2) / (2 * Q * Q)); const c = v * 2 * PI * Q * Q / s; for (let j = -3, n = 0; j <= 3; j++) for (let i = -3; i <= 3; i++, n++) { const k = this.id(I + i, J + j); if (k >= 0) { this.a[k] += c * K[n]; if (!this.used.has(k)) this.used.set(k, this.base(this.x0 + k % this.w, this.z0 + floor(k / this.w))); } } }
  /** Fall line over 6 m: unit vector downhill and tan(slope) */
  fall(x, z) { const b = this.base, gx = (b(x + 3, z) - b(x - 3, z)) / 6, gz = (b(x, z + 3) - b(x, z - 3)) / 6, g = hypot(gx, gz) || 1e-9; return { x: -gx / g, z: -gz / g, t: g }; }
  /** One person skis down from (x, z). aim(x, z) returns the unit direction they want to go (or null for the end); by default the fall line. */
  trip(x, z, aim = null, most = 1000) {
    const size = GAP * (1 + 0.7 * VARY * this.bell()); let side = this.rnd() < 0.5 ? 1 : -1;
    for (let n = 0; n < most; n++) {
      const F = this.fall(x, z); let dx = F.x, dz = F.z; if (aim) { const g = aim(x, z, F); if (!g) return; [dx, dz] = g; } const s = max(2, size * (1 + 0.5 * VARY * this.bell())), t = max(1, size * (1 + 0.5 * VARY * this.bell())) * side; let S = s, T = t, lo = 1e9, hi = -1e9, best = 1e9; const P = (s, t) => [x + dx * s - dz * t, z + dz * s + dx * t];
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const y = this.at(...P(s + i, t + j)); lo = min(lo, y); hi = max(hi, y); const c = y + PULL * (i * i + j * j); if (c < best) { best = c; S = s + i; T = t + j; } }
      let on = 0; if (hi - lo > FEEL) { S += 0.3 * this.bell(); T += 0.3 * this.bell(); on = UP; } else { S = s; T = t; }
      const [X, Z] = P(S - on, T), [U, V] = P(S - on + PUSH, T), [NX, NZ] = P(S, T); if (this.ok(X, Z) && this.ok(U, V)) {
        const f = this.fall(X, Z), work = clamp((f.t - 0.06) / (tan(28 * PI / 180) - 0.06), 0, 1.5), full = clamp(1 - (this.at(...P(S - on + PUSH + 1, T)) - this.at(X, Z)) / TOP, 0, 1) * clamp(1 + this.at(X, Z) / (0.75 * TOP), 0, 1), v = A * work * full; if (v > 0) { this.heap(X, Z, -v); this.heap(U, V, v); } this.turns++; x = NX; z = NZ; } else { x += dx * s; z += dz * s; }
      side = -side;
    }
  }
  /** Too steep snow falls over; q sweeps */
  settle(q = 1) { const a = this.a, U = this.used; for (; q > 0; q--) for (const [k, y] of U) for (const [i, j] of [[1, 0], [0, 1]]) { const n = this.wrap ? this.id(k % this.w + i, floor(k / this.w) + j) : k + i + j * this.w, m = U.get(n); if (m === undefined) continue; const b = this.wrap && abs(n - k) > this.w ? 0 : m - y, d = b + a[n] - a[k], over = abs(d) - LIMIT; if (over > 0 && abs(d) > abs(b)) { const c = Math.sign(d) * min(over, abs(d) - abs(b)) / 4; a[n] -= c; a[k] += c; } } }
  /** To bytes: 128 is level, one step is 6 mm */
  bytes() { return Uint8Array.from(this.a, v => clamp(round(v / STEP) + 128, 0, 255)); }
}
/** The finished map: a byte for every square meter. gain(1) shows it as made; less after fresh snow, 0 when groomed flat or buried. */
class Moguls {
  constructor(d, x0, z0, w, h) { Object.assign(this, { d, x0, z0, w, h, k: STEP }); const W = this.W = floor(w / 8) + 1, H = this.H = floor(h / 8) + 1, lo = new Uint8Array(W * H).fill(255), hi = new Uint8Array(W * H); for (let j = 0, n = 0; j < h; j++) for (let i = 0; i < w; i++, n++) { const c = (j >> 3) * W + (i >> 3), v = d[n]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } this.big = Float32Array.from(hi, (v, i) => v > lo[i] ? (v - lo[i]) * STEP : 0); this.on = Uint8Array.from(hi, (v, i) => v > 128 || lo[i] < 128 ? 1 : 0); }
  gain(g) { this.k = STEP * g; this.share = g; }
  /** Height of the bumps at (x, z), straight lines between the 1 m points */
  at(x, z) { const u = x - this.x0, v = z - this.z0; if (!(u >= 0 && v >= 0 && u < this.w - 1 && v < this.h - 1)) return 0; const i = floor(u), j = floor(v); if (!this.on[(j >> 3) * this.W + (i >> 3)] && !this.on[((j + 1) >> 3) * this.W + ((i + 1) >> 3)]) return 0; const f = u - i, e = v - j, k = j * this.w + i, d = this.d, W = this.w; return ((d[k] * (1 - f) + d[k + 1] * f) * (1 - e) + (d[k + W] * (1 - f) + d[k + W + 1] * f) * e - 128) * this.k; }
  /** Groom around (x, z): out(x, z) is 0 or less where it must be flat and 1 where nothing changes. Returns what was there, for restore(). */
  flatten(x, z, r, out) { const old = []; for (let j = max(0, floor(z - r - this.z0)); j <= min(this.h - 1, z + r - this.z0); j++) for (let i = max(0, floor(x - r - this.x0)); i <= min(this.w - 1, x + r - this.x0); i++) { const k = j * this.w + i; if (this.d[k] === 128) continue; const f = clamp(out(this.x0 + i, this.z0 + j), 0, 1); if (f < 1) { old.push(k, this.d[k]); this.d[k] = 128 + round((this.d[k] - 128) * f * f * (3 - 2 * f)); } } this.version = (this.version || 0) + 1; return old; }
  restore(old) { for (let q = 0; q < old.length; q += 2) this.d[old[q]] = old[q + 1]; this.version = (this.version || 0) + 1; }
  /** Trough to top around here, in meters */
  size(x, z) { const i = floor((x - this.x0) / 8), j = floor((z - this.z0) / 8); return i < 0 || j < 0 || i >= this.W || j >= this.H ? 0 : this.big[j * this.W + i] * this.k / STEP; }
}
Moguls.Making = Making; Moguls.STEP = STEP; Moguls.GAP = GAP;
if (typeof module === 'object' && module.exports) module.exports = Moguls; else root.Moguls = Moguls;
})(typeof self !== 'undefined' ? self : this);
