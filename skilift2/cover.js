/* Which snow lies where: likely snow, worked out from the mountain and the weather. Not a report of today's conditions. No drawing.
   Global Cover, or require() in Node. Cover.at(x, z) gives shares [ice, slush, powder]; the rest is packed or groomed snow. Cover.mix(shares) gives snow for skier.js.
   LAWS      Where the sun stands (latitude, date, time) and how squarely it hits a slope; it adds no heat to a slope in its own shade.
   MEASURED  Air cools 6.5 C for each 1,000 m up (standard atmosphere).
   ESTIMATE  Full sun warms the snow surface like 7 C more air; snow turns to slush bit by bit from 1 C to 8 C; loose snow slides off slopes steeper than about 50 degrees.
   FIT       How far wind scours ridges and fills hollows (from how high a spot stands over the ground 40 m around), how much trees shelter powder, how much steep groomed runs are scraped. */
(function (root) {
'use strict';
const { sin, cos, asin, max, min, hypot, floor, round, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, soft = (v, a, b) => { const f = clamp((v - a) / (b - a), 0, 1); return f * f * (3 - 2 * f); };
const CELL = 8, LAPSE = 6.5, MID = 1300, SUN = 7, LAT = 48.86 * PI / 180;
/** Sun direction [east, up, south] on day n of the year at solar hour t */
const sunAt = (n, t) => { const d = -23.44 * PI / 180 * cos(2 * PI * (n + 10) / 365), H = (t - 12) * PI / 12, up = sin(LAT) * sin(d) + cos(LAT) * cos(d) * cos(H); return [-cos(d) * sin(H), up, sin(LAT) * cos(d) * cos(H) - cos(LAT) * sin(d)]; };
class Cover {
  constructor(land, snow) {
    this.land = land; this.snow = snow; this.air = -3; this.clear = 1; this.fresh = 0; this.froze = 0; this.w = floor(land.w * land.d / CELL) + 1; this.h = floor(land.h * land.d / CELL) + 1; this.tex = new Uint8Array(this.w * this.h * 4); this.sun = sunAt(361, 13); this.from = 3.93; this.made = new Map();
    // runs that are skied but not groomed: packed, not smooth
    const R = this.rode = new Uint8Array(this.w * this.h); for (const r of land.runs) if (!r.groomed) r.p.forEach((p, i) => { const q = r.half[i], u = (p[0] - land.x0) / CELL, v = (p[1] - land.z0) / CELL, n = q / CELL + 1; for (let b = max(0, floor(v - n)); b <= min(this.h - 1, v + n); b++) for (let a = max(0, floor(u - n)); a <= min(this.w - 1, u + n); a++) { const f = clamp((q + 4 - hypot(a - u, b - v) * CELL) / 8, 0, 1) * 255, k = b * this.w + a; if (f > R[k]) R[k] = f; } });
    const L = land, n = this.w * this.h; this.shape = new Float32Array(n * 5); for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) this.look(L.x0 + i * CELL, L.z0 + j * CELL, this.shape, (j * this.w + i) * 5); this.fill();
  }
  /** What never changes about a spot: height, slope x and z, how far it stands over the ground around it, trees */
  look(x, z, o, k) { const L = this.land, y = L.height(x, z), s = L.slope(x, z, 6); let a = 0; for (let i = 0; i < 6; i++) a += L.height(x + 40 * cos(i * PI / 3), z + 40 * sin(i * PI / 3)); let t = 0; if (L.inside(x, z)) L.near(x, z, 9, () => t++); else t = L.forest(x, z) * 0.5; o[k] = y; o[k + 1] = s.gx; o[k + 2] = s.gz; o[k + 3] = y - a / 6; o[k + 4] = min(1, t / 4); }
  /** The ground changed between these places */
  relook(x0, z0, x1, z1) { const L = this.land; for (let j = max(0, floor((z0 - L.z0) / CELL) - 10); j <= min(this.h - 1, (z1 - L.z0) / CELL + 10); j++) for (let i = max(0, floor((x0 - L.x0) / CELL) - 10); i <= min(this.w - 1, (x1 - L.x0) / CELL + 10); i++) this.look(L.x0 + i * CELL, L.z0 + j * CELL, this.shape, (j * this.w + i) * 5); }
  /** Shares [ice, slush, powder] from the shape of a spot */
  judge(o, k, groom, rode) {
    const [y, gx, gz, over, trees] = [o[k], o[k + 1], o[k + 2], o[k + 3], o[k + 4]], g = hypot(gx, gz), up = 1 / hypot(1, g), S = this.sun, lit = this.clear * max(0, (S[1] - gx * S[0] - gz * S[2]) * up), wind = (gx * cos(this.from) - gz * sin(this.from)) * -1;   // from: where the wind comes from, 3.93 is southwest: positive where the slope faces it
    const warmth = this.air - LAPSE * (y - MID) / 1000 + SUN * lit * (1 - 0.5 * trees), wet = soft(warmth, 1, 8), open = 1 - trees;
    const scour = soft(over + 4 * wind, 2.5, 8) * open, fill = soft(-over - 4 * wind, 0, 6), scraped = 0.75 * groom * soft(g, 0.36, 0.6), steep = 0.4 * (1 - groom) * soft(g, 0.75, 1.1) * (lit < 0.02 ? 1 : 0.3);
    let ice = max(0.85 * scour * (1 - 0.6 * groom), scraped, steep), powder = (1 - groom) * clamp(0.5 + 0.35 * fill + 0.4 * trees - 0.45 * rode, 0, 1) * (1 - scour) * (1 - soft(g, 1.1, 1.4));
    if (this.froze) { const was = soft(this.froze - LAPSE * (y - MID) / 1000 + SUN * max(0, (S[1] - gx * S[0] - gz * S[2]) * up) * (1 - 0.5 * trees), 1, 8) * (1 - wet); ice = max(ice, 0.8 * was); powder *= 1 - was; }
    if (this.fresh) { const f = this.fresh * (1 - 0.4 * scour) * (1 - soft(g, 1.1, 1.4)); powder = max(powder, f * (1 - 0.45 * groom)); ice *= 1 - 0.8 * f; }
    powder *= 1 - wet; ice = min(ice, 1 - powder) * (1 - wet); return [ice, wet, powder];
  }
  fill() { const L = this.land; for (let j = 0, k = 0; j < this.h; j++) for (let i = 0; i < this.w; i++, k++) { const q = L.park && L.park.find(L.x0 + i * CELL, L.z0 + j * CELL) ? [0, 0, 0] : this.judge(this.shape, 5 * k, L.groomed(L.x0 + i * CELL, L.z0 + j * CELL), this.rode[k] / 255); for (let e = 0; e < 3; e++) this.tex[4 * k + e] = round(255 * q[e]); this.tex[4 * k + 3] = 255; } this.version = (this.version || 0) + 1; }
  /** air (C at 1,300 m), sky. Warm snow that cools again freezes hard; new snow buries it. */
  set(air, sky) { if (sky === 'snow') { this.fresh = 1; this.froze = 0; } else if (air > 0) { this.fresh = 0; } if (this.air > 0 && air <= 0 && sky !== 'snow') this.froze = this.air; if (air > 0) this.froze = 0; this.air = air; this.clear = sky === 'clear' ? 1 : 0.15; this.fill(); }
  /** A real day {t13: C at 1,300 m, was: the day before or null, cloud 0 to 1, fresh: m of new snow in 24 hours, wind, dir, n: day of the year, hour}. New snow as deep as "powder" (its own depth) counts as all powder. */
  real(o) { this.air = o.t13; this.clear = 1 - 0.85 * o.cloud; this.fresh = o.t13 > 1 ? 0 : clamp(o.fresh / this.snow.powder.deep, 0, 1); this.froze = o.was > 0 && o.t13 <= 0 && o.fresh < 0.05 ? o.was : 0; this.from = (450 - o.dir) * PI / 180; this.sun = sunAt(o.n, o.hour); this.fill(); }
  /** Back to a normal winter day */
  settle() { this.fresh = this.froze = 0; this.air = -3; this.clear = 1; this.fill(); }
  at(x, z) {
    const L = this.land, u = (x - L.x0) / CELL, v = (z - L.z0) / CELL; if (!(u >= 0 && v >= 0 && u < this.w - 1 && v < this.h - 1)) { const o = [0, 0, 0, 0, 0]; this.look(x, z, o, 0); return this.judge(o, 0, 0, 0); }
    const i = floor(u), j = floor(v), f = u - i, e = v - j, T = this.tex, k = 4 * (j * this.w + i), W = 4 * this.w; return [0, 1, 2].map(c => ((T[k + c] * (1 - f) + T[k + 4 + c] * f) * (1 - e) + (T[k + W + c] * (1 - f) + T[k + W + 4 + c] * f) * e) / 255);
  }
  /** Snow for the skier, blended. Shares are rounded to tenths so the same mixes are reused. */
  mix(q, cold = 1) { const [i, s, p] = q.map(v => round(v * 20)), key = i * 10000 + s * 100 + p + round(cold * 100) * 1e6; if (this.made.has(key)) return this.made.get(key); const N = this.snow, w = [[N.ice, i / 20], [N.slush, s / 20], [N.powder, p / 20]], rest = max(0, 1 - (i + s + p) / 20), o = {}; let sum = rest; for (const a of w) sum += a[1]; for (const k in N.groomed) o[k] = (N.groomed[k] * rest + w.reduce((t, a) => t + a[0][k] * a[1], 0)) / sum; if (p > 1) { o.deep = N.powder.deep * p / 20; o.rho = N.powder.rho; } o.mu *= cold; this.made.set(key, o); return o; }
  /** The name of the most common kind there */
  static kind(q) { const r = 1 - q[0] - q[1] - q[2], m = max(...q, r); return m === r ? 'groomed' : m === q[0] ? 'ice' : m === q[1] ? 'slush' : 'powder'; }
}
Object.assign(Cover, { sunAt, CELL }); if (typeof module === 'object' && module.exports) module.exports = Cover; else root.Cover = Cover;
})(typeof self !== 'undefined' ? self : this);
