/* The terrain park: three jumps, three rails and boxes, and a halfpipe, built on the real slope. No drawing. Global Park, or require() in Node.
   LAWS      The landings: every spot is shaped so that touching down there feels like the same small fall, whatever your speed (constant equivalent fall
             height, Hubbard's equation in arXiv 1611.04448, no air drag). The pipe: distance to flat, arc and lip, exactly.
   MEASURED  Fall height 0.5 m (same paper), up to 0.7 m on the big jump so that no landing is steeper than about the 30 degrees a snowcat can build; pipe walls 5.5 m, the most common 18 ft (Wikipedia, Superpipe);
             plastic sliding on dry steel 0.15 (handbook value), used for rails and boxes.
   ESTIMATE  Speeds the jumps are built for, sizes of rails, pipe width 17 m, lip angle 88 degrees. The beds are graded: snow is moved by up to about 5 m.
   s runs down the slope, t to the right, both in meters along the map; y is up. */
(function (root) {
'use strict';
const { sin, cos, tan, asin, atan, atan2, sqrt, hypot, abs, min, max, floor, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, soft = f => { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); }, G = 9.81, B = 16, D = 0.05;
const JUMPS = [{ name: 'Small jump', v: 8, up: 3, h: 0.5, R: 8, t: -15, hw: 2.8, fall: 1.4 }, { name: 'Medium jump', v: 11, up: 6, h: 0.6, R: 13, t: -4.5, hw: 3.2, fall: 2 }, { name: 'Big jump', v: 14, up: 5, h: 0.7, R: 21, t: 8, hw: 3.6, fall: 3 }];
const RAILS = [{ name: 'Wide box', a: 24, b: 31, w: 0.5, top: 0.4 }, { name: 'Flat rail', a: 58, b: 67, w: 0.16, top: 0.45 }, { name: 'Long box', a: 98, b: 112, w: 0.4, top: 0.5 }], RAIL_T = 18.5, RIDE = 4, LIP = 62;
/** Landing shape after a lip at (0, 0), slope down m: {x: length, y: heights every D from 0}. Solved backward from where the design flight meets the bed. */
function landing(o, m, lift) {
  const T = o.up * PI / 180, bed = x => -lift - m * x, fly = x => x * tan(T) - G * x * x / (2 * (o.v * cos(T)) ** 2); let L = 1; while (fly(L) > bed(L)) L += D; const n = Math.ceil(L / D), y = new Float64Array(n + 1), ct = cos(T) ** 2;
  const f = (x, Y) => tan(atan(2 * Y / x - tan(T)) + asin(sqrt(min(1, o.h / (x * x / (4 * (x * tan(T) - Y) * ct) - Y))))); y[n] = bed(n * D); for (let i = n; i > 0; i--) { const x = i * D; if (x < 0.4) { y[i - 1] = y[i]; continue; } const a = f(x, y[i]), b = f(x - D / 2, y[i] - a * D / 2); y[i - 1] = y[i] - b * D; } return { x: n * D, y, fly };
}
class Park {
  constructor(land) {
    this.land = land; const site = (name, x, z, dir, y0, m, half, len) => ({ name, x, z, dir, c: cos(dir), s: sin(dir), y0, m, cb: 1 / hypot(1, m), half, len });
    const a = this.jumps = site('jumps', 978, 552, -0.17, 1353.8, 0.295, 22, 138), p = this.pipe = site('pipe', 706, 538, -1.15, 1415.7, 0.276, 23, 162); this.sites = [a, p];
    p.H = 5.5; p.end = 88 * PI / 180; p.R = p.H / (1 - cos(p.end)); p.lip = 8.5; p.flat = p.lip - p.R * sin(p.end); p.deck = 11.5; p.from = 14; p.to = 150; p.fade = 6;
    // takeoffs: an arc from the slope up to the lip angle, then 1.5 m straight. Heights above the bed.
    this.J = JUMPS.map(o => { const b = atan(a.m), T = o.up * PI / 180, n = Math.ceil((o.R * (sin(b) + sin(T)) + 1.5 * cos(T)) / D), y = new Float64Array(n + 1), arc = o.R * (sin(b) + sin(T)); for (let i = 0; i < n; i++) { const x = (i + 0.5) * D, g = x < arc ? tan(asin(clamp(x / o.R - sin(b), -1, 1))) : tan(T); y[i + 1] = y[i] + (g + a.m) * D; } const lift = y[n], l = landing(o, a.m, lift), down = l.y.map((v, i) => max(0, v + lift + a.m * i * D)); return { ...o, long: n * D, rise: y, lift, down, gap: l.x }; });
    this.rails = RAILS;
    this.trees(); this.grade(); const old = land.height.bind(land); land.height = (x, z) => { const q = this.find(x, z); return q ? this.surface(q.o, q.s, q.t) : old(x, z); };
  }
  local(o, x, z) { const a = x - o.x, b = z - o.z; return [a * o.c + b * o.s, -a * o.s + b * o.c]; }
  world(o, s, t) { return [o.x + s * o.c - t * o.s, o.z + s * o.s + t * o.c]; }
  bed(o, s) { return o.y0 - o.m * s; }
  /** The site at (x, z), with its edge, or null */
  find(x, z, edge = B) { for (const o of this.sites) { const [s, t] = this.local(o, x, z); if (s > -edge && s < o.len + edge && abs(t) < o.half + edge) return { o, s, t }; } return null; }
  raw(x, z) { const L = this.land, u = (x - L.x0) / L.d, v = (z - L.z0) / L.d, i = floor(u), j = floor(v), f = u - i, e = v - j, k = j * L.w + i, a = this.old; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - e) + (a[k + L.w] * (1 - f) + a[k + L.w + 1] * f) * e; }
  /** Jumps and their ride-on ramps: height above the bed and its slopes along s and t */
  shape(s, t) {
    let y = 0, a = 0, b = 0; for (const j of this.J) { const u = t - j.t, d = abs(u) - j.hw; if (d >= j.fall) continue; const w = 1 - soft(d / j.fall), dw = d <= 0 ? 0 : -6 * (d / j.fall) * (1 - d / j.fall) / j.fall * Math.sign(u), x = s - LIP; let h = 0, g = 0; if (x <= 0 && x > -j.long) [h, g] = look(j.rise, x + j.long); else if (x > 0 && x < j.gap) [h, g] = look(j.down, x); y = h * w; a = g * w; b = h * dw; return [y, a, b]; }
    for (const r of RAILS) { const x = s - r.a + RIDE, u = t - RAIL_T, d = abs(u) - 1.4; if (x < 0 || x > RIDE + 0.25 || d >= 0.8) continue; const w = 1 - soft(d / 0.8), e = x > RIDE ? 0 : 1, h = r.top * min(1, x / RIDE); return [h * w, e * r.top / RIDE * w, 0]; } return [0, 0, 0];
  }
  /** Pipe: height square to the bed across the pipe */
  cross(t) { const p = this.pipe, a = abs(t); return a <= p.flat ? 0 : a < p.lip ? p.R - sqrt(max(0, p.R * p.R - (a - p.flat) ** 2)) : a < p.deck ? p.H : p.H * (1 - soft((a - p.deck) / (p.half - p.deck))); }
  walls(s) { const p = this.pipe; return min(soft((s - p.from + p.fade) / p.fade), 1 - soft((s - p.to) / p.fade)); }
  surface(o, s, t) { let y = this.bed(o, s); if (o === this.pipe) y += this.cross(t) * this.walls(s) / o.cb; else y += this.shape(s, t)[0]; const e = hypot(max(0, -s, s - o.len), max(0, abs(t) - o.half)); if (e <= 0) return y; const [x, z] = this.world(o, s, t); return y + (this.raw(x, z) - y) * soft(e / B); }
  /** What the skis stand on, for a body at (x, y, z): {y, n, gap, steep, rail} or null for plain ground. on: the rail already ridden. */
  touch(x, y, z, on) {
    const q = this.find(x, z, 0); if (!q) return null; const { o, s, t } = q, cb = o.cb, sb = o.m * cb, up = [sb * o.c, cb, sb * o.s], R = [-o.s, 0, o.c];
    if (o === this.pipe) { if (s < o.from || s > o.to) return null; const h = (y - this.bed(o, s)) * cb, a = abs(t), k = t < 0 ? -1 : 1; let gap, nt = 0, nu = 1, lip = false; if (a > o.half) return null;
      if (a <= o.flat) gap = h; else { const f = atan2(a - o.flat, o.R - h); if (f <= o.end && h < o.R) { gap = o.R - hypot(a - o.flat, o.R - h); nt = -sin(f); nu = cos(f); } else if (a >= o.lip) { if (a > o.deck) return null; gap = h - o.H; } else { gap = hypot(a - o.lip, h - o.H); nt = (a - o.lip) / gap; nu = (h - o.H) / gap; lip = true; if (nu < 0.05) { nu = 0.12; nt = -0.993; } } }
      nt *= k; const n = up.map((v, i) => v * nu + R[i] * nt); return { y: y - gap / n[1], n, gap, steep: nu < 0.9, pipe: true, lip, side: k, wall: up.map((v, i) => v * cos(o.end) - R[i] * k * sin(o.end)) }; }
    const r = RAILS.find(r => s >= r.a && s <= r.b && abs(t - RAIL_T) < (on === r ? 0.6 : 0.45)); if (r) { const gap = (y - this.bed(o, s) - r.top) * cb; if (on === r || gap > 0.6) return { y: this.bed(o, s) + r.top, n: up, gap, rail: r, off: t - RAIL_T, across: R, along: [cb * o.c, -sb, cb * o.s], dir: o.dir }; }
    let S = s, T = t, h, n, gap; for (let i = 0; i < 3; i++) { const [e, a, b] = this.shape(S, T), gs = -o.m + a, l = 1 / hypot(1, gs, b); h = this.bed(o, S) + e; gap = ((y - h) + gs * (S - s) + b * (T - t)) * l; const ns = -gs * l, nt = -b * l, S2 = s - clamp(gap, 0, 1) * ns; n = [ns * o.c - nt * o.s, l, ns * o.s + nt * o.c]; if ((S2 - LIP) * (S - LIP) < 0) break; S = S2; T = t - clamp(gap, 0, 1) * nt; } return { y: y - gap / n[1], n, gap };
  }
  /** Trees that stood where the park is */
  trees() { const T = this.land.trees, keep = []; for (let i = 0; i < T.n; i++) if (!this.find(T.x[i], T.z[i], 4)) keep.push(i); this.felled = T.n - keep.length; for (const k of ['x', 'z', 'h']) T[k] = Float32Array.from(keep, i => T[k][i]); T.n = keep.length; }
  /** Write the graded beds into the 2 m grid, and mark where the finer drawing takes over */
  grade() { const L = this.land; this.old = L.a.slice(); L.pit = new Uint8Array(L.a.length); this.cut = this.fill = 0; for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) { const x = L.x0 + i * L.d, z = L.z0 + j * L.d, q = this.find(x, z); if (!q) continue; const k = j * L.w + i, y = this.surface(q.o, q.s, q.t); L.a[k] = y; const e = this.bed(q.o, q.s) - this.old[k]; if (this.find(x, z, 0)) { this.cut = max(this.cut, -e); this.fill = max(this.fill, e); } if (this.find(x, z, B - 4)) L.pit[k] = 1; } }
  /** Where to start for a feature: {at: [x, z], dir, v} */
  start(k) { if (k === 'pipe') { const p = this.pipe; return { at: this.world(p, 9, -5), dir: p.dir + 0.6, v: 6 }; } const o = this.jumps; if (k === 'rails') return { at: this.world(o, 6, RAIL_T), dir: o.dir, v: 3 }; const j = this.J[k]; return { at: this.world(o, LIP - j.back, j.t), dir: o.dir, v: 3 }; }
}
/** A table every D meters: value and slope */
function look(a, x) { const i = min(a.length - 2, floor(x / D)), f = x / D - i; return [a[i] + (a[i + 1] - a[i]) * f, (a[i + 1] - a[i]) / D]; }
Object.assign(JUMPS[0], { back: 9 }); Object.assign(JUMPS[1], { back: 25 }); Object.assign(JUMPS[2], { back: 42 });
Object.assign(Park, { JUMPS, RAILS, RAIL_T, LIP, RIDE, EDGE: B, MU: 0.15, landing }); if (typeof module === 'object' && module.exports) module.exports = Park; else root.Park = Park;
})(typeof self !== 'undefined' ? self : this);
