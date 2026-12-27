/* The ground of the Mt. Baker ski area. Loads data/*.png and map.json and answers height(x, z), slope, trees and runs. No drawing.
   Global Land, or require() in Node. x east, z south, y up, meters; y is height above sea level. */
(function (root) {
'use strict';
const { floor, min, max, hypot, abs, sqrt } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** Bytes of a lossless 8-bit PNG, decoded here because a canvas may change the low bits. {w, h, k (channels), d} */
async function png(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength), parts = []; let p = 8, w, h, k;
  while (p < b.length) { const n = v.getUint32(p), t = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]); if (t === 'IHDR') { w = v.getUint32(p + 8); h = v.getUint32(p + 12); k = b[p + 17] === 2 ? 3 : 1; } if (t === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + n)); p += 12 + n; }
  const r = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), W = w * k, d = new Uint8Array(W * h);
  for (let j = 0, q = 0; j < h; j++) { q++; const o = j * W; for (let i = 0; i < W; i++, q++) { const a = i >= k ? d[o + i - k] : 0, u = j ? d[o + i - W] : 0, c = i >= k && j ? d[o + i - W - k] : 0, e = a + u - c, pa = abs(e - a), pb = abs(e - u), pc = abs(e - c); d[o + i] = r[q] + (pa <= pb && pa <= pc ? a : pb <= pc ? u : c); } }
  return { w, h, k, d };
}
const wide = (g, s, o) => { const a = new Float32Array(g.w * g.h); for (let i = 0; i < a.length; i++) a[i] = (g.d[3 * i] * 256 + g.d[3 * i + 1]) * s + o; return a; };

class Land {
  /** get(name) => Promise of an ArrayBuffer; step(part 0..1) is told how far it is */
  static async load(get, step = () => {}) {
    const L = new Land(), names = ['map.json', 'ground.png', 'mid.png', 'midwood.png', 'far.png', 'farwood.png', 'trees.png'], size = [50, 2182, 395, 174, 660, 294, 60]; let done = 0;
    const [m, g, md, mw, fr, fw, tr] = await Promise.all(names.map(async (n, i) => { const b = await get(n), r = i ? await png(b) : JSON.parse(new TextDecoder().decode(b)); step((done += size[i]) / 3815); return r; }));
    L.map = m; L.a = wide(g, 1 / 50, 700); [L.x0, L.z0, L.d, L.w, L.h] = m.ground; L.mid = { a: wide(md, 1 / 16, 0), wood: mw.d, x0: m.mid[0], z0: m.mid[1], d: m.mid[2], n: m.mid[3] }; L.far = { a: wide(fr, 1 / 16, 0), wood: fw.d, x0: m.far[0], z0: m.far[1], d: m.far[2], n: m.far[3] };
    const d = tr.d; let n = tr.w; L.trees = { n, x: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n) }; for (let i = 0; i < n; i++) { L.trees.x[i] = L.x0 + (d[i] * 256 + d[n + i]) / 16; L.trees.z[i] = L.z0 + (d[2 * n + i] * 256 + d[3 * n + i]) / 16; L.trees.h[i] = d[4 * n + i] / 5; }
    const P = typeof Park !== 'undefined' ? Park : typeof require === 'function' ? require('./park.js') : null; if (P) { L.park = new P(L); n = L.trees.n; }
    L.cells = new Map(); for (let i = 0; i < n; i++) { const k = floor(L.trees.x[i] / 16) * 4096 + floor(L.trees.z[i] / 16); L.cells.has(k) ? L.cells.get(k).push(i) : L.cells.set(k, [i]); }
    L.bumps(); L.lanes(); return L;
  }
  inside(x, z, m = 0) { return x > this.x0 + m && z > this.z0 + m && x < this.x0 + (this.w - 1) * this.d - m && z < this.z0 + (this.h - 1) * this.d - m; }
  /** Beyond the 2 m ground: 25 m points out to 6 km, then 50 m points to 16 km. A smooth curve (Catmull-Rom) through every point, so the measured shape stays. */
  coarse(x, z) { for (const g of [this.mid, this.far]) { const u = (x - g.x0) / g.d, v = (z - g.z0) / g.d; if (u < 1 || v < 1 || u >= g.n - 2 || v >= g.n - 2) continue; const i = floor(u), j = floor(v), f = u - i, e = v - j, c = (p, q, r, s, t) => q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))), row = k => c(g.a[k - 1], g.a[k], g.a[k + 1], g.a[k + 2], f), k = j * g.n + i; return c(row(k - g.n), row(k), row(k + g.n), row(k + 2 * g.n), e); } return 1000; }
  /** The coarse ground meets the fine ground at the edge over 80 m */
  open(x, z) { const X1 = this.x0 + (this.w - 1) * this.d - 0.01, Z1 = this.z0 + (this.h - 1) * this.d - 0.01, a = clamp(x, this.x0, X1), b = clamp(z, this.z0, Z1), d = hypot(x - a, z - b), y = this.coarse(x, z); if (d >= 80) return y; const f = 1 - d / 80; return y + (this.height(a, b) - this.coarse(a, b)) * f * f * (3 - 2 * f); }
  known(x, z, m = 100) { const g = this.far; return x > g.x0 + m && z > g.z0 + m && x < g.x0 + (g.n - 1) * g.d - m && z < g.z0 + (g.n - 1) * g.d - m; }
  forest(x, z) { for (const g of [this.mid, this.far]) { const i = Math.round((x - g.x0) / g.d), j = Math.round((z - g.z0) / g.d); if (i >= 0 && j >= 0 && i < g.n && j < g.n) return g.wood[j * g.n + i] / 8; } return 0; }
  /** Moguls: a staggered field of bumps on the real slope. MEASURED: 3.5 m apart (Wikipedia, Mogul skiing); 26 degrees and 18 m wide lie within the FIS course rules (28 +- 4 degrees, about 20 m). ESTIMATE: 0.5 m from trough to top. */
  bumps() {
    const o = this.moguls = { x: -127, z: -17, dir: -0.97, len: 130, half: 9, gap: 3.5, top: 0.5, edge: 8 }; o.c = Math.cos(o.dir); o.s = Math.sin(o.dir); const soft = f => { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); }, base = this.height.bind(this), k = Math.PI / o.gap;
    o.world = (s, t) => [o.x + s * o.c - t * o.s, o.z + s * o.s + t * o.c]; o.local = (x, z) => [(x - o.x) * o.c + (z - o.z) * o.s, -(x - o.x) * o.s + (z - o.z) * o.c]; o.bump = (s, t) => s < 0 || s > o.len || abs(t) > o.half ? 0 : o.top * 0.5 * (1 + Math.cos(k * s) * Math.cos(k * t)) * soft(s / 6) * soft((o.len - s) / 6) * soft((o.half - abs(t)) / 2.5);
    this.height = (x, z) => { const a = x - o.x, b = z - o.z; if (a * a + b * b > 18000) return base(x, z); const [s, t] = o.local(x, z); return base(x, z) + o.bump(s, t); };
    this.pit = this.pit || new Uint8Array(this.a.length); for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) { const [s, t] = o.local(this.x0 + i * this.d, this.z0 + j * this.d); const q = min(s + o.edge, o.len + o.edge - s, o.half + o.edge - abs(t)); if (q > 2) this.pit[j * this.w + i] = max(2, floor(q)); }
  }
  /** Tree stumps in the woods: places and sizes are MADE UP, near real trees, off the runs, the lifts and the park. {x, z, r, h} */
  stubs(lifts = []) { let s = 77; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, T = this.trees, out = []; for (let i = 0; i < T.n; i += 14) { const a = rnd() * 6.283, d = 3 + 6 * rnd(), x = T.x[i] + d * Math.cos(a), z = T.z[i] + d * Math.sin(a), r = 0.2 + 0.2 * rnd(), h = 0.45 + 0.5 * rnd(); let ok = this.inside(x, z, 20) && !this.groomed(x, z) && !(this.park && this.park.find(x, z)) && !this.runAt(x, z, 9); if (ok) this.near(x, z, 1.6, () => ok = false); if (ok) { const [u, v] = this.moguls.local(x, z); if (u > -10 && u < this.moguls.len + 10 && abs(v) < 14) ok = false; } if (ok) for (const l of lifts) { const [u, v] = l.back(x, z); if (abs(v) < 9 && u > -30 && u < l.o.x1 + 30) ok = false; } if (ok) out.push({ x, z, r, h }); } return this.stumps = out; }
  /** Snow surface: straight lines between the 2 m points */
  height(x, z) { const u = (x - this.x0) / this.d, v = (z - this.z0) / this.d; if (!(u >= 0 && v >= 0 && u < this.w - 1 && v < this.h - 1)) return this.open(x, z); const i = floor(u), j = floor(v), f = u - i, e = v - j, k = j * this.w + i, a = this.a, W = this.w; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - e) + (a[k + W] * (1 - f) + a[k + W + 1] * f) * e; }
  /** Slope {y, gx, gz}, over e meters */
  slope(x, z, e = 2) { return { y: this.height(x, z), gx: (this.height(x + e, z) - this.height(x - e, z)) / (2 * e), gz: (this.height(x, z + e) - this.height(x, z - e)) / (2 * e) }; }
  /** Trees nearer than r: calls f(index, distance) */
  near(x, z, r, f) { const T = this.trees; for (let i = floor((x - r) / 16); i <= floor((x + r) / 16); i++) for (let j = floor((z - r) / 16); j <= floor((z + r) / 16); j++) { const c = this.cells.get(i * 4096 + j); if (c) for (const t of c) { const d = hypot(T.x[t] - x, T.z[t] - z); if (d < r) f(t, d); } } }
  // runs as smooth lines, 4 m between points, with their groomed width
  lanes() {
    const EASY = { novice: 14, easy: 13, intermediate: 11, advanced: 0, expert: 0, freeride: 0 };
    this.runs = this.map.runs.map((r, id) => { const P = [], a = r.line, get = i => a[clamp(i, 0, a.length - 1)]; for (let i = 0; i + 1 < a.length; i++) { const [p, q, s, t] = [get(i - 1), get(i), get(i + 1), get(i + 2)], n = max(1, Math.round(hypot(s[0] - q[0], s[1] - q[1]) / 4)); for (let k = 0; k < n; k++) { const f = k / n, c = e => 0.5 * (2 * q[e] + (s[e] - p[e]) * f + (2 * p[e] - 5 * q[e] + 4 * s[e] - t[e]) * f * f + (3 * q[e] - p[e] - 3 * s[e] + t[e]) * f ** 3); P.push([c(0), c(1)]); } } P.push(a[a.length - 1]);
      let s = 0; const at = P.map((p, i) => s += i ? hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), room = f => { const k = f * 8, i = min(7, floor(k)); return r.room[i] + (r.room[i + 1] - r.room[i]) * (k - i); }, y = P.map(p => this.height(...p));
      const steep = P.map((p, i) => { const A = max(0, i - 3), B = min(P.length - 1, i + 3); return (y[A] - y[B]) / max(1, at[B] - at[A]); });
      return { id, name: r.name, level: r.level, p: P, at, y, length: s, drop: y[0] - y[y.length - 1], half: P.map((_, i) => clamp(0.85 * room(at[i] / s), 4, max(5, EASY[r.level] || 5))), groomed: !!EASY[r.level], steepest: max(...steep) }; });
    // groomed or not, on the 2 m grid; 0 to 255
    const G = this.groom = new Uint8Array(this.w * this.h); for (const r of this.runs) if (r.groomed) r.p.forEach((p, i) => { const R = r.half[i], u = (p[0] - this.x0) / this.d, v = (p[1] - this.z0) / this.d, n = R / this.d + 1.5; for (let b = max(0, floor(v - n)); b <= min(this.h - 1, v + n); b++) for (let a = max(0, floor(u - n)); a <= min(this.w - 1, u + n); a++) { const q = clamp((R + 2 - hypot(a - u, b - v) * this.d) / 3, 0, 1) * 255, k = b * this.w + a; if (q > G[k]) G[k] = q; } });
  }
  groomed(x, z) { const i = Math.round((x - this.x0) / this.d), j = Math.round((z - this.z0) / this.d); return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.groom[j * this.w + i] / 255; }
  /** The run nearest to (x, z): {run, i, d} */
  runAt(x, z, most = 60) { let best = null, d0 = most; for (const r of this.runs) for (let i = 0; i < r.p.length; i += 2) { const d = hypot(r.p[i][0] - x, r.p[i][1] - z) - (r.name ? 4 : 0); if (d < d0) { d0 = d; best = { run: r, i, d }; } } return best; }
}
Land.png = png;
if (typeof module === 'object' && module.exports) module.exports = Land; else root.Land = Land;
})(typeof self !== 'undefined' ? self : this);
