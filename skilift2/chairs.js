/* Chairs 1 to 8 of Mt. Baker: fixed-grip quads on their real lines and towers, built on lift.js and rope.js. No drawing.
   Global Baker, or require() in Node.

   REAL     ends, direction, tower places and riders per hour (OpenStreetMap), ground (USGS lidar), Chair 7's 450 ft/min
   WORKED OUT  rope speed = length / mapped ride time; chair spacing = 4 seats x speed / riders per hour
   ESTIMATE tower heights (made just high enough by a design rule), rope size, counterweight, motor, station size, weight of a chair

   Chairs 3 and 4 share one rope: it runs from Chair 4's bottom over the ridge to Chair 3's bottom. Both sides load at their own bottom and unload at the ridge.
   Lift axes: x along the line from the low end, y up, z sideways (strand 0 at +z). place(x, z) gives map meters. */
(function (root) {
'use strict';
const node = typeof module === 'object' && module.exports, SkiLift = node ? require('./lift.js') : root.SkiLift, RopeLoop = node ? require('./rope.js') : root.RopeLoop;
const { PI, abs, min, max, hypot, sin, cos, atan2, floor, round } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, STRAIGHT = 3, G = 9.81;

class FixedLift extends SkiLift {
  design() {     // the real towers instead of evenly spaced ones; those of one frame (closer than 17 m) count as one
    const o = this.o, L = o.x1, keep = o.at.filter(x => x > 22 && x < L - 22), group = []; for (const x of keep) { const g = group[group.length - 1]; if (g && x - g[g.length - 1] < 17) g.push(x); else group.push([x]); }
    let xs = group.map(g => g.reduce((a, b) => a + b, 0) / g.length); for (const s of o.stops) xs = xs.filter(x => abs(x - s.x) > 22).concat([s.x - 9, s.x + 9]); xs.sort((a, b) => a - b);
    const fixed = x => o.stops.some(s => abs(x - s.x) < 10), n = xs.length, was = o.ground; let i = -1;
    // lift.js places towers evenly: hand it a ground on which even places are the real ones, then put them back
    const R = SkiLift.ropeOf(o.ropeSize), lo = { x: 0, y: was(0) + SkiLift.LEVEL }, hi = { x: L, y: was(L) + SkiLift.LEVEL }, T0 = o.weight * G / 2, GD = SkiLift.GUIDE, empty = R.mass + o.seats * o.seatMass / o.spacing, full = empty + o.seats * o.rider / o.spacing;
    const tw = xs.map(x => ({ x, ground: was(x), h: fixed(x) ? SkiLift.LEVEL : 7, fixed: fixed(x) })), pts = () => [{ x: GD, y: lo.y }, ...tw.map(t => ({ x: t.x, y: t.ground + t.h })), { x: L - GD, y: hi.y }];
    const loads = () => { const P = pts(); tw.forEach((t, i) => { const a = P[i], b = P[i + 1], c = P[i + 2], s1 = (b.y - a.y) / (b.x - a.x), s2 = (c.y - b.y) / (c.x - b.x); t.tilt = (Math.atan(s1) + Math.atan(s2)) / 2; t.min = 1e9; t.max = -1e9; for (const w of [R.mass, full]) { const T = T0 + w * G * (b.y - lo.y), e = Math.atan(s1 + w * G * hypot(b.x - a.x, b.y - a.y) / (2 * T)) - Math.atan(s2 - w * G * hypot(c.x - b.x, c.y - b.y) / (2 * T)); t.min = min(t.min, T * e); t.max = max(t.max, T * e); } }); return P; };
    for (let k = 0; k < 90; k++) { const P = loads(); let moved = false;
      for (i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], X = b.x - a.x, T = T0 + full * G * ((a.y + b.y) / 2 - lo.y), LL = hypot(X, b.y - a.y); let gap = 0; for (let f = 0.06; f < 0.95; f += 0.06) { const x = a.x + f * X, y = a.y + f * (b.y - a.y) - full * G * f * (1 - f) * X * LL / (2 * T), near = min(x, L - x, ...o.stops.map(s => abs(x - s.x))); gap = max(gap, was(x) + 3.75 + clamp((near - 12) / 18, 0, 2.6) - y); } if (gap > 0.05) for (const j of [i - 1, i]) if (tw[j] && !tw[j].fixed && tw[j].h < 24) { tw[j].h += min(0.6, gap); moved = true; } }
      tw.forEach(t => { if (!t.fixed && t.min < 2000 && t.h < 14) { t.h += 0.3; moved = true; } }); if (!moved) break; }
    loads(); tw.forEach(t => { t.side = t.min > 0 ? 1 : t.max < 0 ? -1 : 0; t.y = t.ground + t.h; t.count = max(4, 2 * Math.ceil(max(abs(t.min), abs(t.max)) / 8000)); });
    return { lo, hi, towers: tw, rope: R };
  }
  rebuild() {
    const o = this.o, D = this.plan = this.design(), g = (this.gauge = SkiLift.gauge(o.seats)) / 2; this.at = []; this.n = 0; this.count = { up: 0, down: 0 }; this.mode = 'held'; this.ref = this.I = this.t = this.run = 0; this.seen = {}; this.live_ = false;
    this.W = 2 * STRAIGHT + PI * g; this.dice = 7 + 131 * o.key; this.fresh(o.rest);
  }
  /** A rope at rest, from a saved shape or settled here (about a second). */
  fresh(saved) {
    const o = this.o, D = this.plan, W = this.W, self = this, first = !this.at.length;
    this.rope = new RopeLoop({ ...D.rope, lo: D.lo, hi: D.hi, supports: D.towers.map(t => ({ x: t.x, y: t.y, side: t.side, tilt: t.tilt })), inside: { lo: W, hi: W }, guide: SkiLift.GUIDE, pull: o.weight * G, carriage: 4000 + o.weight, spacing: o.spacing, piece: o.spacing / Math.ceil(o.spacing / 7.2), hang: o.hang, mu: o.mu, roll: o.roll, rho: o.air, travel: 5,
      start(i, k) { if (!first) return self.loadOf(self.at[i % self.at.length]); const c = self.at[i] || (self.at[i] = self.chair(0)); if (k === 0 || o.shared) self.seat(c, o.fill); return self.loadOf(c); } });
    const r = this.rope; if (first) { for (let i = 0; i < r.places; i++) if (!this.at[i]) this.at[i] = this.chair(0); this.at.length = r.places; if (o.shared) this.eachOn((c, i, x, k) => { if (k === 0 ? x > o.top : x < o.top) this.empty(c); }); this.at.forEach(c => { c.done = true; }); }
    this.at.forEach((c, i) => r.setLoad(i, this.loadOf(c)));
    r.onJoin = i => { const c = this.at[i]; c.done = false; return this.loadOf(c); }; r.onLeave = i => { this.at[i].done = false; };
    this.live(); if (saved) this.restore(saved); else { r.settle(0.01); }
    this.rest = { x: Float32Array.from(r.x), y: Float32Array.from(r.y), on: Int8Array.from(r.on), a: r.str[1].a, b: r.str[0].b, S: r.S, c0: r.c0 }; this.saved = saved || this.save();
    this.mass = r.mass * r.S + r.wheel + r.idler + [...r.M].reduce((a, b) => a + b, 0);
  }
  save() { const r = this.rope, n = v => round(v * 1e4) / 1e4, list = []; for (let i = 0; i < r.N; i++) list.push(r.on[i] ? [r.on[i], round(r.x[i] * 1e3), round(r.y[i] * 1e3)] : 0); return { N: r.N, S: r.S, h: r.h, spacing: r.spacing, m: r.m, q: r.q, p: r.p, c: r.c, c0: r.c0, ij: r.str.map(s => [s.i, s.j]), T: r.str.map(s => [n(s.Ta), n(s.Tb)]), list }; }
  restore(s) {
    const r = this.rope; if (s.N !== r.N) throw Error('saved shape does not fit ' + this.o.name); for (const k of ['S', 'h', 'spacing', 'm', 'c', 'c0']) r[k] = s[k]; Object.assign(r.q, s.q); Object.assign(r.p, s.p); r.u.lo = r.u.hi = r.cv = r.w = 0;
    s.list.forEach((e, i) => { r.on[i] = e ? e[0] : 0; r.M[i] = 0; r.vx[i] = r.vy[i] = r.vz[i] = r.z[i] = 0; if (e) { r.x[i] = e[1] / 1e3; r.y[i] = e[2] / 1e3; } }); r.str.forEach((t, k) => { [t.i, t.j] = s.ij[k]; [t.Ta, t.Tb] = s.T[k]; t.Pa = t.Ta; t.Pb = t.Tb; });
    const W = r.inside; r.str[0].a = r.q.lo - r.p.lo + r.c + W.lo - r.S; r.str[1].a = r.q.lo - r.p.lo - r.c; r.str[0].b = r.q.hi - r.p.hi; r.str[1].b = r.q.hi - r.p.hi + W.hi;
    for (let i = 0; i < r.places; i++) if (r.on[i * r.per]) r.setLoad(i, this.loadOf(this.at[i])); r.F = r.str[0].Tb - r.str[1].Tb; r.reset();
  }
  /** Solve this rope in full from now on. Chairs shift by up to half a spacing, so do it while the view changes. */
  goLive() { if (this.live_) return this; const r0 = this.rope, k = round(this.run / r0.spacing), n = this.at.length, was = this.at; this.at = was.map((_, i) => was[((i - k) % n + n) % n]); this.fresh(this.saved); this.live_ = true; this.run = 0; this.at.forEach((c, i) => { if (this.rope.on[i * this.rope.per]) c.done = false; }); this.launch(); this.rope.step(); this.rope.reset(); return this; }
  /** Back to running along the rest shape at a steady speed. */
  goLight() { if (!this.live_) return this; this.run = this.rope.p.hi - this.saved.p.hi; this.live_ = false; this.mode = 'run'; return this; }
  empty(c) { c.n = 0; c.who.fill(0); }
  eachOn(f) { const r = this.rope; for (let i = 0; i < r.places; i++) { const id = i * r.per, k = r.on[id]; if (k) f(this.at[i], i, r.x[id], k - 1); } }
  /** Where the rope at material coordinate m is in a station: {at, d}, d meters of rope from the station's edge */
  inStation(m, a, b) { const S = this.rope.S, W = this.W; let e = m - a; e -= S * round((e - W / 2) / S); if (abs(e - W / 2) < S / 4) return { at: 'lo', d: e }; let f = m - b; f -= S * round((f - W / 2) / S); return { at: 'hi', d: f }; }
  /** Where chair i is: {k: strand or -1 in a station, x, y (grip), rx, ry, z, rz, at, d} */
  where(i) {
    const r = this.rope, id = i * r.per; if (this.live_) { const s = r.on[id]; if (s) return { k: s - 1, x: r.x[id], y: r.y[id], z: r.z[id], rx: r.rx[id], ry: r.ry[id], rz: r.rz[id] }; return { k: -1, ...this.inStation(id * r.h, r.str[1].a, r.str[0].b) }; }
    const R = this.rest, N = r.N, e = ((id + this.run / r.h) % N + N) % N, j = floor(e), q = (j + 1) % N, f = e - j; if (R.on[j] && R.on[j] === R.on[q]) { const x = R.x[j] * (1 - f) + R.x[q] * f, y = R.y[j] * (1 - f) + R.y[q] * f; return { k: R.on[j] - 1, x, y, z: 0, rx: x, ry: y - r.hang, rz: 0 }; }
    return { k: -1, ...this.inStation(e * r.h, R.a, R.b) };
  }
  track(at, d) { const g = this.gauge / 2, D = this.plan, q = at === 'lo' ? -1 : 1, E = at === 'lo' ? D.lo.x : D.hi.x, L = STRAIGHT, W = this.W; if (d < L) return { x: E + q * d, z: q * g, dir: q > 0 ? 0 : PI }; if (d > W - L) return { x: E + q * (W - d), z: -q * g, dir: q > 0 ? PI : 0 }; const a = (d - L) / g; return { x: E + q * (L + g * sin(a)), z: q * g * cos(a), dir: (q > 0 ? 0 : PI) + a }; }
  chairs() {
    const g = this.gauge / 2, D = this.plan, hang = this.rope.hang; return this.at.map((c, i) => { const w = this.where(i); if (w.k >= 0) { const z = w.k ? -g : g; return { c, i, x: w.x, y: w.y, z: w.z + z, rx: w.rx, ry: w.ry, rz: w.rz + z, dir: w.k ? PI : 0, station: '', strand: w.k }; }
      const T = this.track(w.at, w.d), y = w.at === 'lo' ? D.lo.y : D.hi.y; return { c, i, x: T.x, y, z: T.z, rx: T.x, ry: y - hang, rz: T.z, dir: T.dir, station: w.at, d: w.d, strand: -1 }; });
  }
  get speed() { return this.live_ ? this.rope.u.hi : this.o.speed; }
  /** Riders get on and off. onBoard(chair, 'lo' | 'hi' | 'mid') returns who sits down, by seat; onUnload(chair, 'hi' | 'top0' | 'top1'). */
  advance(seconds) {
    const r = this.rope, o = this.o; if (this.live_) { if (r.broken) return; const n = round(seconds / r.dt + (this.left || 0)); this.left = seconds / r.dt + (this.left || 0) - n; for (let i = 0; i < n && !r.broken; i++) { if (i % 4 === 0) this.control(4 * r.dt); r.step(); } } else this.run += o.speed * seconds;
    this.t += seconds; if (this.speed < 0.05) return; const W = this.W, load = (c, i) => { const id = i * r.per; if (!this.live_ || !r.on[id]) return; const e = r.loadEnergy(id); r.setLoad(i, this.loadOf(c)); r.work.loads += r.loadEnergy(id) - e; };
    for (let i = 0; i < this.at.length; i++) { const c = this.at[i], w = this.where(i);
      if (w.k < 0) { if (w.d < 0) c.done = false; if (c.done) continue; if (w.at === 'hi' && !o.shared) { if (w.d > 0.3) { c.done = true; this.unload(c, 'hi'); } } else if (w.d > W - 1.2) { c.done = true; this.board(c, w.at); load(c, i); } }
      else { if (!this.live_) c.done = false; for (const q of o.stops) { const x = w.x; if (q.unload) { if (c.n && (w.k ? x < q.x - 1 : x > q.x + 1)) { this.unload(c, w.k ? 'top1' : 'top0'); load(c, i); } } else if (w.k === 0) { if (!c.mid && x > q.x && x < q.x + 6) { c.mid = true; if (c.n < o.seats) { this.board(c, 'mid', 0.25); load(c, i); } } else if (x < q.x - 20) c.mid = false; } } } }
  }
  unload(c, at) { if (!c.n) return; this.count.up += c.n; if (this.onUnload) this.onUnload(c, at); this.empty(c); }
  rnd() { this.dice = this.dice * 16807 % 2147483647; return this.dice / 2147483647; }
  seat(c, fill) { c.who = Array.from({ length: this.o.seats }, () => this.rnd() < fill ? 1 + floor(this.rnd() * 9999) : 0); c.n = c.who.filter(Boolean).length; }
  board(c, at, part) { if (this.onBoard) { const w = this.onBoard(c, at); if (w) { w.forEach((p, k) => { if (p) c.who[k] = p; }); } } else { const had = c.who.slice(); this.seat(c, part ?? this.o.fill); had.forEach((p, k) => { if (p) c.who[k] = p; }); } c.n = c.who.filter(Boolean).length; }
  place(x, z) { const o = this.o; return [o.a[0] + o.u[0] * x - o.u[1] * z, o.a[1] + o.u[1] * x + o.u[0] * z]; }
  back(X, Z) { const o = this.o, p = X - o.a[0], q = Z - o.a[1]; return [p * o.u[0] + q * o.u[1], -p * o.u[1] + q * o.u[0]]; }
}

/** Options for each rope of the area from the map data. */
function plans(land, rest) {
  const by = Object.fromEntries(land.map.lifts.map(l => [l.name, l])), out = [];
  for (const n of [1, 2, 3, 5, 6, 7, 8]) { let l = by['Chair ' + n], a = l.from, b = l.to, at = l.towers, stops = [], more = {}, minutes = l.minutes, speedFrom = 'mapped ride time';
    if (n === 3) { const f = by['Chair 4']; a = f.from; b = l.from; const L = hypot(b[0] - a[0], b[1] - a[1]), top = L - l.length; at = [...f.towers, ...l.towers.map(x => L - x)].sort((p, q) => p - q); stops = [{ x: top, unload: true }]; more = { shared: true, top, name: 'Chairs 3 and 4', key: '3' }; }
    if (n === 1) stops = [{ x: 435, load: true }];
    const L = hypot(b[0] - a[0], b[1] - a[1]), ya = land.height(...a), yb = land.height(...b), slant = hypot(L, yb - ya); let speed = slant / (60 * minutes); if (n === 7) { speed = 450 * 0.3048 / 60; speedFrom = '450 ft/min, its top speed'; }
    out.push({ name: 'Chair ' + n, key: String(n), a, b, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], x0: 0, x1: L, at, stops, speed, speedFrom, spacing: 4 * 3600 * speed / l.perHour, perHour: l.perHour, seats: 4, fill: 0.7, rise: yb - ya, slant, weight: 25000, ropeSize: slant > 900 && n !== 1 && n !== 3 ? 44 : 40, rest: rest && rest[n], ground: x => land.height(a[0] + (b[0] - a[0]) * x / L, a[1] + (b[1] - a[1]) * x / L), ...more }); }
  return out;
}
const Baker = { FixedLift, plans, STRAIGHT }; if (node) module.exports = Baker; else root.Baker = Baker;
})(typeof self !== 'undefined' ? self : this);
