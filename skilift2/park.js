/* Terrain parks. No drawing. Global Park, or require() in Node.
   'sticks'  The Sticks, Mt. Baker's own park, on the real slope near the top of Chairs 3 and 4 between Big Creek and Sneaky Pete. MEASURED or published (mtbaker.us): where it is, its four parts (Progression Area,
             Center Line, Side Line, Far Line), a wooden rail. ESTIMATE: every size and exact spot, because the ski area leaves them blank.
   'practice' Made up for this sim: three lines of jumps, a line of rails and boxes, and a halfpipe below them, one run from top to bottom, built on the real slope.
   LAWS      The landings: every spot is shaped so that touching down there feels like the same small fall, whatever your speed (constant equivalent fall
             height, Hubbard's equation in arXiv 1611.04448, no air drag). The pipe: distance to flat, arc and lip, exactly.
   MEASURED  Fall height 0.5 m (same paper), up to 0.7 m on the big jump so that no landing is steeper than about the 30 degrees a snowcat can build; pipe walls 5.5 m, the most common 18 ft (Wikipedia, Superpipe);
             plastic sliding on dry steel 0.15 (handbook value), used for rails and boxes.
   ESTIMATE  Speeds the jumps are built for, sizes of rails, pipe width 17 m, lip angle 88 degrees. The beds are graded: snow is moved by up to about 5 m.
   s runs down the slope, t to the right, both in meters along the map; y is up. */
(function (root) {
'use strict';
const { sin, cos, tan, asin, atan, atan2, sqrt, hypot, abs, min, max, floor, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, soft = f => { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); }, G = 9.81, B = 16, D = 0.05;
/* Three lines of jumps side by side. up: lip angle (degrees), h: design fall height (m), R: takeoff radius (m), t: middle of the line, hw: half width, lips: where the takeoffs end.
   The speed each one is built for is worked out: a skier who coasts straight down the line, jump after jump, plus `spare` for a tuck or a spring. max: no jump is built for more. */
const LINES = [{ name: 'Small', up: 1, h: 0.5, R: 9, t: -15, hw: 2.8, fall: 1.4, spare: 1.2, max: 30, lips: [26, 78, 132, 188, 244] }, { name: 'Medium', up: 4, h: 0.65, R: 16, t: -4.5, hw: 3.2, fall: 2, spare: 1.1, max: 30, lips: [44, 112, 180, 250] }, { name: 'Big', up: 6, h: 0.8, R: 25, t: 8, hw: 3.6, fall: 3, spare: 1.08, max: 19, lips: [66, 150, 240] }];
const RAILS = [{ name: 'Wide box', a: 24, b: 31, w: 0.5, top: 0.4 }, { name: 'Flat rail', a: 58, b: 67, w: 0.16, top: 0.45 }, { name: 'Long box', a: 98, b: 112, w: 0.4, top: 0.5 }, { name: 'Long rail', a: 146, b: 160, w: 0.16, top: 0.45 }, { name: 'Wide box', a: 194, b: 204, w: 0.5, top: 0.4 }, { name: 'Last rail', a: 238, b: 254, w: 0.16, top: 0.5 }], RAIL_T = 18.5, RIDE = 5;
/** Landing shape after a lip at (0, 0), slope down m: {x: length, y: heights every D from 0}. Solved backward from where the design flight meets the bed. */
function landing(o, m, lift) {
  const T = o.up * PI / 180, bed = x => -lift - m * x, fly = x => x * tan(T) - G * x * x / (2 * (o.v * cos(T)) ** 2); let L = 1; while (fly(L) > bed(L)) L += D; const n = Math.ceil(L / D), y = new Float64Array(n + 1), ct = cos(T) ** 2;
  const f = (x, Y) => tan(atan(2 * Y / x - tan(T)) + asin(sqrt(min(1, o.h / (x * x / (4 * (x * tan(T) - Y) * ct) - Y))))); y[n] = bed(n * D); for (let i = n; i > 0; i--) { const x = i * D; if (x < 0.4) { y[i - 1] = y[i]; continue; } const a = f(x, y[i]), b = f(x - D / 2, y[i] - a * D / 2); y[i - 1] = y[i] - b * D; } return { x: n * D, y, fly };
}
/** Speed after coasting s meters down a slope m from speed v (s below 0: speed that far before): gravity, snow friction 0.04 and air drag, as for the skier */
function coast(v, s, m) { const f = 1 / hypot(1, m), g = G * (m - 0.04) * f, k = 1.12 * 0.65 / 160, e = g / k; return sqrt(max(0, e + (v * v - e) * Math.exp(-2 * k * s / f))); }
/** A takeoff and its landing on an even slope m, for speed v: an arc from the slope up to the lip angle, then 1.5 m straight. Heights above the bed. */
function jump(l, v, m) {
  const o = { ...l, v }, b = atan(m), T = o.up * PI / 180, arc = o.R * (sin(b) + sin(T)), N = Math.ceil((arc + 1.5 * cos(T)) / D), y = new Float64Array(N + 1); for (let i = 0; i < N; i++) { const x = (i + 0.5) * D, g = x < arc ? tan(asin(clamp(x / o.R - sin(b), -1, 1))) : tan(T); y[i + 1] = y[i] + (g + m) * D; }
  const lift = y[N], g = landing(o, m, lift), down = g.y.map((q, i) => max(0, q + lift + m * i * D)); return Object.assign(o, { long: N * D, rise: y, lift, down, gap: g.x });
}
class Park {
  constructor(land, plan = 'sticks', at = {}) {
    this.land = land; this.plan = plan; this.pipe = null; this.J = []; this.rails = []; this.lines = []; const site = (name, x, z, dir, y0, m, half, len) => ({ name, x, z, dir, c: cos(dir), s: sin(dir), y0, m, cb: 1 / hypot(1, m), half, len });
    if (plan !== 'practice') { this.sites = plan === 'sticks' ? this.sticks(site) : []; this.jumps = this.sites[1]; return this.settle(); }
    const { X0 = 945, Z0 = 515, DIR = -0.08 } = at, DOWN = 0.235, LONG = 296, a = this.jumps = site('jumps', X0, Z0, DIR, 0, DOWN, 22, LONG), p = this.pipe = site('pipe', X0 + LONG * cos(DIR), Z0 + LONG * sin(DIR), DIR, 0, DOWN, 23, 130);
    { let q = 0, n = 0; for (let s = 0; s <= LONG + 130; s += 6) for (let t = -20; t <= 20; t += 5) { const [x, z] = this.world(a, s, t); q += land.height(x, z) + DOWN * s; n++; } a.y0 = q / n; p.y0 = a.y0 - DOWN * LONG; }   // one even slope through the middle of the real ground: least snow moved
    this.sites = [a, p];
    p.H = 5.5; p.end = 88 * PI / 180; p.R = p.H / (1 - cos(p.end)); p.lip = 8.5; p.flat = p.lip - p.R * sin(p.end); p.deck = 11.5; p.from = 14; p.to = 118; p.fade = 6;
    this.J = []; for (const l of LINES) { let v = 3, at = 6; l.lips.forEach((lip, n) => { v = coast(v, lip - at, a.m); const o = jump({ ...l, name: l.name + ' jump', n: n + 1, lip, real: v }, min(l.max, v * l.spare), a.m); this.J.push(o); v = min(v, sqrt(max(4, v * v - 2 * G * o.lift)) + 2.5); at = lip + 0.9 * o.gap; }); }
    this.rails = RAILS; a.J = this.J; a.rails = RAILS.map(r => ({ ...r, t: RAIL_T })); p.J = p.rails = [];
    this.lines = LINES.map((l, i) => ({ k: String(i), name: l.name + ' line', o: a, s: 6, t: l.t, sign: l.lips[0] })).concat({ k: 'rails', name: 'Rails', o: a, s: 6, t: RAIL_T, sign: 28 }); this.settle();
  }
  settle() { const land = this.land; this.trees(); this.grade(); const old = land.height.bind(land); land.height = (x, z) => { const q = this.find(x, z); return q ? this.surface(q.o, q.s, q.t) : old(x, z); };
  }
  /** The real park's four parts. The beds are even slopes fitted to the measured ground. */
  sticks(site) {
    const L = this.land, bed = (name, x, z, dir, half, len) => { const c = cos(dir), s = sin(dir); let n = 0, A = 0, Y = 0, AY = 0, AA = 0; for (let q = 0; q <= len; q += 3) for (let t = -half; t <= half; t += 3) { const y = L.height(x + q * c - t * s, z + q * s + t * c); n++; A += q; Y += y; AY += q * y; AA += q * q; } const m = -(n * AY - A * Y) / (n * AA - A * A), o = site(name, x, z, dir, (Y + m * A) / n, m, half, len); o.J = []; o.rails = []; o.edge = 12; return o; };
    const a = bed('Progression Area', 226, -460, -0.1, 14, 74), b = bed('Lines', 314, -462, 0, 21, 104), leap = (o, line, t, lip, up, h, R, hw) => { const j = jump({ name: line + ' jump', n: 1, up, h, R, t, hw, fall: 1.6, lip }, 1.1 * coast(3, lip - 6, o.m), o.m); o.J.push(j); this.J.push(j); return j; }, slide = (o, name, t, a, long, w, top, wood) => { const r = { name, a, b: a + long, w, top, t, wood }; o.rails.push(r); this.rails.push(r); };
    slide(a, 'Low box', -8, 16, 6, 0.6, 0.25); slide(a, 'Low box', -8, 44, 7, 0.5, 0.3); leap(a, 'First', 0, 22, 1, 0.4, 9, 2.6); slide(a, 'Flat rail', 8, 20, 6, 0.3, 0.3); slide(a, 'Wide box', 8, 48, 8, 0.6, 0.35);
    leap(b, 'Center', 0, 18, 4, 0.55, 14, 3); slide(b, 'Long box', 0, 78, 10, 0.5, 0.4); slide(b, 'Wooden rail', -12, 14, 9, 0.34, 0.5, true); slide(b, 'Box', -12, 48, 8, 0.5, 0.45); slide(b, 'Rail', -12, 82, 9, 0.16, 0.45); leap(b, 'Far', 12, 24, 6, 0.65, 18, 3.2); slide(b, 'Last rail', 12, 88, 9, 0.16, 0.45);
    this.lines = [{ k: 'progression', name: 'Progression Area', o: a, s: 3, t: 0, sign: 8 }, { k: 'center', name: 'Center Line', o: b, s: 3, t: 0, sign: 10 }, { k: 'side', name: 'Side Line', o: b, s: 3, t: -12, sign: 10 }, { k: 'far', name: 'Far Line', o: b, s: 3, t: 12, sign: 10 }]; return [a, b];
  }
  local(o, x, z) { const a = x - o.x, b = z - o.z; return [a * o.c + b * o.s, -a * o.s + b * o.c]; }
  world(o, s, t) { return [o.x + s * o.c - t * o.s, o.z + s * o.s + t * o.c]; }
  bed(o, s) { return o.y0 - o.m * s; }
  /** The site at (x, z), with its edge, or null */
  find(x, z, edge = B) { if (edge > 0) { const q = this.find(x, z, 0); if (q) return q; } for (const o of this.sites) { const e = edge === B && o.edge || edge, [s, t] = this.local(o, x, z); if (s >= -e && s <= o.len + e && abs(t) <= o.half + e) return { o, s, t }; } return null; }
  raw(x, z) { const L = this.land, u = (x - L.x0) / L.d, v = (z - L.z0) / L.d, i = floor(u), j = floor(v), f = u - i, e = v - j, k = j * L.w + i, a = this.old; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - e) + (a[k + L.w] * (1 - f) + a[k + L.w + 1] * f) * e; }
  /** Jumps and their ride-on ramps: height above the bed and its slopes along s and t */
  shape(o, s, t) {
    let y = 0, a = 0, b = 0; for (const j of o.J) { const u = t - j.t, d = abs(u) - j.hw; if (d >= j.fall) continue; const w = 1 - soft(d / j.fall), dw = d <= 0 ? 0 : -6 * (d / j.fall) * (1 - d / j.fall) / j.fall * Math.sign(u), x = s - j.lip; if (x <= -j.long || x >= j.gap) continue; let h = 0, g = 0; if (x <= 0) [h, g] = look(j.rise, x + j.long); else [h, g] = look(j.down, x); y = h * w; a = g * w; b = h * dw; return [y, a, b]; }
    for (const r of o.rails) { const x = s - r.a + RIDE, u = t - r.t, d = abs(u) - 1.4; if (x < 0 || x > RIDE + 0.25 || d >= 0.8) continue; const w = 1 - soft(d / 0.8), e = x > RIDE ? 0 : 1, h = r.top * min(1, x / RIDE); return [h * w, e * r.top / RIDE * w, 0]; } return [0, 0, 0];
  }
  /** Pipe: height square to the bed across the pipe */
  cross(t) { const p = this.pipe, a = abs(t); return a <= p.flat ? 0 : a < p.lip ? p.R - sqrt(max(0, p.R * p.R - (a - p.flat) ** 2)) : a < p.deck ? p.H : p.H * (1 - soft((a - p.deck) / (p.half - p.deck))); }
  walls(s) { const p = this.pipe; return min(soft((s - p.from + p.fade) / p.fade), 1 - soft((s - p.to) / p.fade)); }
  /** Height of the built snow. Around a bed it fades into the hill; where two fades overlap both count, so there is never a step between them. */
  surface(o, s, t) { const own = (o, s, t) => this.bed(o, s) + (o === this.pipe ? this.cross(t) * this.walls(s) / o.cb : this.shape(o, s, t)[0]), out = (o, s, t) => hypot(max(0, -s, s - o.len), max(0, abs(t) - o.half)) / (o.edge || B); const y = own(o, s, t); if (out(o, s, t) <= 0) return y;
    const [x, z] = this.world(o, s, t); let up = this.raw(x, z), sum = 1; for (const p of this.sites) { const [a, b] = this.local(p, x, z), e = out(p, a, b); if (e <= 0) return own(p, a, b); if (e >= 1) continue; const w = soft(e), k = (1 - w) / max(w, 1e-9); up += k * own(p, a, b); sum += k; } return up / sum; }
  /** What the skis stand on, for a body at (x, y, z): {y, n, gap, steep, rail} or null for plain ground. on: the rail already ridden. */
  touch(x, y, z, on) {
    const q = this.find(x, z, 0); if (!q) return null; const { o, s, t } = q, cb = o.cb, sb = o.m * cb, up = [sb * o.c, cb, sb * o.s], R = [-o.s, 0, o.c];
    if (o === this.pipe) { if (s < o.from || s > o.to) return null; const h = (y - this.bed(o, s)) * cb, a = abs(t), k = t < 0 ? -1 : 1; let gap, nt = 0, nu = 1, lip = false; if (a > o.half) return null;
      if (a <= o.flat) gap = h; else { const f = atan2(a - o.flat, o.R - h); if (f <= o.end && h < o.R) { gap = o.R - hypot(a - o.flat, o.R - h); nt = -sin(f); nu = cos(f); } else if (a >= o.lip) { if (a > o.deck) return null; gap = h - o.H; } else { gap = hypot(a - o.lip, h - o.H); nt = (a - o.lip) / gap; nu = (h - o.H) / gap; lip = true; if (nu < 0.05) { nu = 0.12; nt = -0.993; } } }
      nt *= k; const n = up.map((v, i) => v * nu + R[i] * nt); return { y: y - gap / n[1], n, gap, steep: nu < 0.9, pipe: true, lip, side: k, wall: up.map((v, i) => v * cos(o.end) - R[i] * k * sin(o.end)) }; }
    const r = on === 0 ? null : o.rails.find(r => s >= r.a && s <= r.b && abs(t - r.t) < (on === r ? 0.6 : 0.45)); if (r) { const gap = (y - this.bed(o, s) - r.top) * cb; if (on === r || gap > 0.6) return { y: this.bed(o, s) + r.top, n: up, gap, rail: r, off: t - r.t, across: R, along: [cb * o.c, -sb, cb * o.s], dir: o.dir }; }
    let S = s, T = t, h, n, gap; for (let i = 0; i < 3; i++) { const [e, a, b] = this.shape(o, S, T), gs = -o.m + a, l = 1 / hypot(1, gs, b); h = this.bed(o, S) + e; gap = ((y - h) + gs * (S - s) + b * (T - t)) * l; const ns = -gs * l, nt = -b * l, S2 = s - clamp(gap, 0, 1) * ns; n = [ns * o.c - nt * o.s, l, ns * o.s + nt * o.c]; if (o.J.some(j => abs(t - j.t) < j.hw + j.fall && (S2 - j.lip) * (S - j.lip) < 0)) break; S = S2; T = t - clamp(gap, 0, 1) * nt; } return { y: y - gap / n[1], n, gap };
  }
  /** A ball of radius r at (x, y, z) against the rails and boxes, as solid blocks: {n, d: how deep} or null. For a fallen body, which can lie beside one, against it or over it. */
  solid(x, y, z, r) {
    const q = this.find(x, z, 0); if (!q || !q.o.rails.length) return null; const { o, s, t } = q, cb = o.cb, sb = o.m * cb, h = (y - this.bed(o, s)) * cb, S = (s - h * sb) / cb;
    for (const b of o.rails) { const e = max(0.1, b.w) / 2, H = b.top * cb, low = b.w > 0.3 ? -1 : H - b.w, a0 = b.a / cb, a1 = b.b / cb; if (S < a0 - r || S > a1 + r || abs(t - b.t) > e + r || h > H + r || h < low - r) continue;
      let nu = 0, nt = 0, ns = 0, d; const X = clamp(S, a0, a1), Y = clamp(h, low, H), Z = clamp(t - b.t, -e, e), dx = S - X, dy = h - Y, dz = t - b.t - Z, l = hypot(dx, dy, dz); if (l > 0) { if (l >= r) continue; ns = dx / l; nu = dy / l; nt = dz / l; d = r - l; } else { const up = H - h, side = e - abs(Z), back = S - a0, fore = a1 - S, m = min(up, side, back, fore); if (m === up) nu = 1; else if (m === side) nt = Z < 0 ? -1 : 1; else ns = m === back ? -1 : 1; d = r + m; }
      return { d, n: [nu * sb * o.c + ns * cb * o.c - nt * o.s, nu * cb - ns * sb, nu * sb * o.s + ns * cb * o.s + nt * o.c] }; } return null;
  }
  /** Trees that stood where the park is */
  trees() { const T = this.land.trees, keep = []; for (let i = 0; i < T.n; i++) if (!this.find(T.x[i], T.z[i], 4)) keep.push(i); this.felled = T.n - keep.length; for (const k of ['x', 'z', 'h']) T[k] = Float32Array.from(keep, i => T[k][i]); T.n = keep.length; }
  /** Write the graded beds into the 2 m grid, and mark where the finer drawing takes over */
  grade() { const L = this.land; this.old = L.a.slice(); L.pit = new Uint8Array(L.a.length); this.cut = this.fill = 0; for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) { const x = L.x0 + i * L.d, z = L.z0 + j * L.d, q = this.find(x, z); if (!q) continue; const k = j * L.w + i, y = this.surface(q.o, q.s, q.t); L.a[k] = y; const e = this.bed(q.o, q.s) - this.old[k]; if (this.find(x, z, 0)) { this.cut = max(this.cut, -e); this.fill = max(this.fill, e); } if (this.find(x, z, B - 4)) L.pit[k] = 1; } }
  /** Where to start: 'top' of the park, a line 0, 1, 2, 'rails' or 'pipe': {at: [x, z], dir, v}. A site you built works too: it rolls you in so that you coast over the lip at about 0.9 of the speed it is built for. */
  start(k) { if (k && k.J) return { at: this.world(k, 1, 0), dir: k.dir, v: k.J[0] ? max(1.5, coast(0.9 * k.J[0].v, 1 - k.J[0].lip, k.m)) : 5 }; if (k === 'pipe') { const p = this.pipe; return { at: this.world(p, 9, -5), dir: p.dir + 0.6, v: 6 }; } const l = this.lines.find(l => l.k === String(k)) || (this.plan === 'sticks' && this.lines[0]); if (l) return { at: this.world(l.o, l.s, l.t), dir: l.o.dir, v: 3 }; const o = this.jumps; return { at: this.world(o, k === 'top' ? 3 : 6, k === 'top' ? LINES[1].t : k === 'rails' ? RAIL_T : LINES[k].t), dir: o.dir, v: 3 }; }
  /** Like find(x, z, 0), and also up to 45 m before a piece you built, if (vx, vz) heads for it */
  ahead(x, z, vx, vz) { const f = this.find(x, z, 0); if (f) return f; for (const o of this.sites) if (o.own && o.J[0]) { const [s, t] = this.local(o, x, z), a = vx * o.c + vz * o.s, b = vz * o.c - vx * o.s; if (s > -45 && s <= 0 && a > 1 && abs(b) < 0.4 * a && abs(t - s * b / a) < o.J[0].hw) return { o, s, t: 0 }; } return null; }
  /** Meters to the next lip in this line, or null. q from find() */
  next(q) { let d = null; for (const j of q.o.J) if (abs(q.t - j.t) < j.hw + 0.5 && j.lip >= q.s && (d === null || j.lip - q.s < d)) d = j.lip - q.s; return d; }
}
/** A table every D meters: value and slope */
function look(a, x) { const i = min(a.length - 2, floor(x / D)), f = x / D - i; return [a[i] + (a[i + 1] - a[i]) * f, (a[i + 1] - a[i]) / D]; }
Object.assign(Park, { LINES, RAILS, RAIL_T, RIDE, coast, EDGE: B, jump, MU: 0.15, landing }); if (typeof module === 'object' && module.exports) module.exports = Park; else root.Park = Park;
})(typeof self !== 'undefined' ? self : this);
