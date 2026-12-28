/* A chairlift built on rope.js: where the towers go, motor, brakes, chairs, riders, warnings.
   No page code and no drawing. Global SkiLift, or require() in Node.   Units: m, kg, s, N.

   const lift = new SkiLift({ ground: x => height in m, x0: 0, x1: 800 });   // any ground heights along the line
   lift.start(); lift.advance(1 / 60);                                        // once a picture
   lift.rope.shape(0), lift.chairs(), lift.readout(), lift.warnings()

   Numbers marked (chosen) have no source: they are ordinary guesses and can be changed in the options. */
(function (root) {
'use strict';
const RopeLoop = typeof module === 'object' && module.exports ? require('./rope.js') : root.RopeLoop;
const { sqrt, abs, max, min, hypot, atan, atan2, PI, cos, sin, ceil, round, floor } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, G = 9.81;

/** Steel haul rope, 6x36 with a fiber core, 1960 N/mm2. 40 mm: 5.87 kg/m and 1040 kN (Katradis table); both grow as d^2.
    Stiffness: 100 kN/mm2 (EN 12930, for haul ropes) on 0.4 d^2 of metal. */
const ropeOf = mm => ({ d: mm / 1000, mass: 5.87 * (mm / 40) ** 2, strength: 1.04e6 * (mm / 40) ** 2, EA: 100e3 * 0.4 * mm * mm });
const DEFAULTS = {
  ground: null, x0: 0, x1: 800, towers: 9, wheels: 'auto',      // 'auto', or 'support' for towers that can only carry the rope from below
  ropeSize: 40,                                                         // mm
  weight: 25000,                                                        // kg of counterweight, or the same pull from a ram
  tensioner: 'weight',                                                  // 'weight', 'ram' or 'locked'
  seats: 4, spacing: 30, speed: 5, fill: 1, down: 0,                    // fill: part of the seats taken going up, down: going down
  rider: 77.1,                                                          // kg, 170 lb in ANSI B77.1, without extra gear
  seatMass: 55,                                                         // kg of chair per seat: 485 lb for a quad with grip and bar (Breckenridge A-1)
  hang: 3,                                                              // m from the rope to the center of mass (chosen)
  chairCdA: 0.12, riderCdA: 0.45,                                       // m2 per seat, m2 per rider. Rider: upright cyclist, 0.40 to 0.50 measured. Chair: chosen
  power: 373e3,                                                         // W at the rim. 500 hp, a 1994 Doppelmayr quad at Wachusett
  brakeForce: 150e3,                                                    // N at the rim (chosen)
  mu: 0.25,                                                             // measured for rubber-fabric on steel rope. Codes allow 0.205 in design, 0.07 for bare steel
  roll: 0.03,                                                           // drag of the tower wheels / their load (chosen: no published value found)
  latch: false,                                                         // keeps the drive wheel from turning back
  wind: 0, windFrom: 90, gust: 0.3, air: 1.1                            // m/s; degrees, 90 = straight across the line; gusts as part of the wind; kg/m3 at about 1000 m
};
const START = 0.3, STOP = 0.5, ESTOP = 1.25, LEVEL = 4.3, SEATDROP = 3.6, GUIDE = 6, INSIDE = 12;   // m/s2 (the codes found: 0.5 to 2, and at most 1.52), m
let seed = 1; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };

class SkiLift {
  constructor(o) { this.o = { ...DEFAULTS, ...o }; this.o.ground = this.o.ground || SkiLift.slope('even', this.o.x1, 0.3); this.rebuild(); }
  /** Meters between the two ropes, which is the size of the big wheels: a chair's width plus room to swing (chosen). */
  static gauge(seats) { return 0.55 * seats + 3.2; }

  /** A made-up slope to try it on: height in m at x, from a flat spot at 0 to a flat spot at length. kind: 'even', 'rolling', 'dip', 'steeper'. grade: rise / length. */
  static slope(kind = 'even', length = 800, grade = 0.3) {
    const flat = 14, q = 60, half = length / 2, ease = d => d < flat ? 0 : d < flat + q ? (d - flat) ** 2 / (2 * q) : d - flat - q / 2, all = 2 * ease(half), H = grade * length;
    return x => { const f = x < half ? ease(x) / all : 1 - ease(length - x) / all, w = clamp(min(x, length - x) / 150, 0, 1), k = w * w * (3 - 2 * w);
      return H * (kind === 'steeper' ? f ** 1.7 : f) + (kind === 'rolling' ? 0.011 * length * k * sin(2 * PI * f * max(2, length / 330)) : kind === 'dip' ? -0.036 * length * k * Math.exp(-(((f - 0.52) * length / 105) ** 2)) : 0); };
  }
  /** Heights, tilt and kind of each tower for this ground. A design rule, not a law. */
  design() {
    const o = this.o, gr = o.ground, R = ropeOf(o.ropeSize), g0 = 34, n = max(2, o.towers), lo = { x: o.x0, y: gr(o.x0) + LEVEL }, hi = { x: o.x1, y: gr(o.x1) + LEVEL }, T0 = o.weight * G / 2;
    const empty = R.mass + o.seats * o.seatMass / o.spacing, full = empty + o.seats * o.rider / o.spacing, tw = [];
    for (let i = 0; i < n; i++) { const x = o.x0 + GUIDE + g0 + (o.x1 - o.x0 - 2 * (GUIDE + g0)) * i / (n - 1); tw.push({ x, ground: gr(x), h: i && i < n - 1 ? 9.5 : 8 }); }
    const least = 2000, ends = () => [{ x: lo.x + GUIDE, y: lo.y }, ...tw.map(t => ({ x: t.x, y: t.ground + t.h })), { x: hi.x - GUIDE, y: hi.y }];
    const loads = () => { const P = ends(); tw.forEach((t, i) => { const a = P[i], b = P[i + 1], c = P[i + 2], s1 = (b.y - a.y) / (b.x - a.x), s2 = (c.y - b.y) / (c.x - b.x); t.tilt = (atan(s1) + atan(s2)) / 2; t.min = 1e9; t.max = -1e9;
      for (const w of [R.mass, full]) { const T = T0 + w * G * (b.y - lo.y), e = atan(s1 + w * G * hypot(b.x - a.x, b.y - a.y) / (2 * T * cos(atan(s1)))) - atan(s2 - w * G * hypot(c.x - b.x, c.y - b.y) / (2 * T * cos(atan(s2)))); t.min = min(t.min, T * e); t.max = max(t.max, T * e); } }); return P; };
    for (let k = 0; k < 60; k++) { const P = loads(); let moved = false;
      for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], X = b.x - a.x, T = T0 + full * G * ((a.y + b.y) / 2 - lo.y), L = hypot(X, b.y - a.y); let gap = 0;   // room under the chairs
        for (let f = 0.1; f < 0.95; f += 0.1) { const x = a.x + f * X, y = a.y + f * (b.y - a.y) - full * G * f * (1 - f) * X * L / (2 * T); const near = min(x - o.x0, o.x1 - x); gap = max(gap, gr(x) + SEATDROP + clamp((near - 10) / 20, 0.2, 2.5) - y); }
        if (gap > 0.05) for (const j of [i - 1, i]) if (tw[j] && tw[j].h < 40 && !(j === 0 && tw[0].ground + tw[0].h - lo.y > 0.8 * g0) && !(j === n - 1 && hi.y - tw[j].ground - tw[j].h < -0.8 * g0)) { tw[j].h += min(1, gap); moved = true; } }
      tw.forEach(t => { if (t.min < least && t.h < 19) { t.h += 0.4; moved = true; } }); if (!moved) break; }
    loads(); tw.forEach(t => { t.side = o.wheels === 'support' || t.min > 0 ? 1 : t.max < 0 ? -1 : 0; t.y = t.ground + t.h; t.count = max(4, 2 * ceil(max(abs(t.min), abs(t.max)) / 8000)); });   // wheels per rope, about 4 kN each (chosen)
    return { lo, hi, towers: tw, rope: R };
  }

  rebuild() {
    const o = this.o, D = this.plan = this.design(); this.gauge = SkiLift.gauge(o.seats); this.at = []; this.q = { lo: [], hi: [] }; this.n = 0; this.count = { up: 0, down: 0 }; seed = 7;
    this.mode = 'held'; this.ref = 0; this.I = 0; this.t = 0; this.seen = {};
    const inside = 2 * INSIDE + PI * this.gauge / 2, self = this;
    this.rope = new RopeLoop({ ...D.rope, lo: D.lo, hi: D.hi, supports: D.towers.map(t => ({ x: t.x, y: t.y, side: t.side, tilt: t.tilt })), inside: { lo: inside, hi: inside }, guide: GUIDE,
      pull: o.weight * G, carriage: 4000 + (o.tensioner === 'weight' ? o.weight : 0), spacing: o.spacing, piece: 5, hang: o.hang, mu: o.mu, roll: o.roll, rho: o.air, travel: 5,
      start(i, k) { return self.loadOf(self.at[i] = self.chair(k ? o.down : o.fill)); } });
    const r = this.rope; for (let i = 0; i < r.places; i++) if (!r.on[i * r.per]) this.at[i] = null; this.at.length = r.places;
    r.onJoin = (i, k, at) => { const q = this.q[at], c = (k === 0) === (at === 'lo') ? q.shift() : q.pop(); if (!c) return null; if (this.rope.w > 0) this.serve(c, at); this.at[i] = c; return this.loadOf(c); };
    r.onLeave = (i, k, at) => { const c = this.at[i], q = this.q[at]; this.at[i] = null; if (!c) return; c.done = false; if ((k === 0) === (at === 'hi')) q.push(c); else q.unshift(c); };
    // chairs inside the stations: as many as let them creep at about 1 m/s when the rope runs at full speed
    const P = this.track = 2 * (INSIDE + r.h / 2) + PI * this.gauge / 2;
    for (const at of ['lo', 'hi']) { const e = this.edge(at), extra = e.in + e.out, want = P / (0.44 * r.spacing); let n = max(0, round(want - extra)); while ((n + extra) * r.spacing < 1.04 * P) n++; for (let i = 0; i < n; i++) this.q[at].push(this.chair(at === 'lo' ? 0 : o.down)); if (at === 'lo') this.q.lo.forEach(c => c.done = false); }
    this.live(); r.settle(); if (o.tensioner === 'locked') r.fixed = true;
    this.mass = r.mass * r.S + r.wheel + r.idler + [...r.M].reduce((a, b) => a + b, 0);
  }
  /** Take over the options that can change while it runs. */
  live() {
    const o = this.o, r = this.rope; r.pull = o.weight * G; r.mu = o.mu; r.roll = o.roll; r.ratchet = o.latch && this.mode !== 'free'; r.fixed = o.tensioner === 'locked'; r.carriage = 4000 + (o.tensioner === 'weight' ? o.weight : 0); r.damp.carriage = o.tensioner === 'ram' ? 1 : 0.1;
    if (r.fixed) r.cv = 0;
    const a = o.windFrom * PI / 180, X = -cos(a) * o.wind, Z = -sin(a) * o.wind, g = o.gust; this.air = [X, 0, Z];     // gusts: three made-up waves that travel along the line
    r.gust = o.wind ? (x, t) => { const f = 1 + g * (0.5 * sin(0.9 * t - x / 40) + 0.35 * sin(1.7 * t + x / 65 + 1) + 0.3 * sin(0.31 * t - x / 150 + 2)); return [X * f, 0, Z * f]; } : null;
  }
  set(k, v) { this.o[k] = v; if (['ground', 'x0', 'x1', 'towers', 'wheels', 'ropeSize', 'seats', 'spacing', 'air'].includes(k)) this.rebuild(); else { this.live(); if (k === 'tensioner' && v !== 'locked') this.rope.c0 = this.rope.c0 || 0; } }

  // ---------- chairs and riders ----------
  chair(fill) { const c = { id: this.n++, n: 0, who: [], done: true }; this.seat(c, fill); return c; }
  seat(c, fill) { const s = this.o.seats; c.who = Array.from({ length: s }, () => rnd() < fill ? 1 + floor(rnd() * 1000) : 0); c.n = c.who.filter(Boolean).length; }
  loadOf(c) { const o = this.o; return { m: o.seats * o.seatMass + c.n * o.rider, CdA: o.seats * o.chairCdA + c.n * o.riderCdA }; }
  serve(c, at) { if (c.done) return; c.done = true; if (at === 'lo') { this.count.down += c.n; this.seat(c, this.o.fill); this.count.up += c.n; } else { if (this.onUnload && c.n) this.onUnload(c); this.seat(c, this.o.down); } }
  /** Put riders in every chair on the way up now (part: 0 to 1). */
  fillAll(part = this.o.fill) { const r = this.rope; this.at.forEach((c, i) => { if (c && r.on[i * r.per] === 1) { this.seat(c, part); r.setLoad(i, this.loadOf(c)); } }); }
  // how far, in places, the rope is past the last chair that went in, and short of the next that comes out
  edge(at) { const r = this.rope, s = r.spacing, h = r.h, [u, d] = r.str; const a = at === 'lo' ? (d.a ?? r.q.lo) - h / 2 : (u.b ?? r.q.hi) - h / 2, b = at === 'lo' ? (u.a ?? -0.7 * h) + h / 2 : (d.b ?? r.q.hi + r.inside.hi) + h / 2, f = v => v / s - floor(v / s);
    return { in: f(-a / s * s), out: f(b) }; }
  /** Where along the track inside a station (0 to 1) its chairs are. */
  inside(at) { const q = this.q[at], r = this.rope, e = this.edge(at), n = q.length, Q = max(0.5, n - 1 + e.in + e.out), k = r.spacing * Q / this.track;    // k: speed on the line / mean speed inside
    const w = min(0.3, 0.8 / k), slow = (1 / k - w) / (1 - w), F = s => { const ramp = x => slow * x + (1 - slow) * (x - x * x / (2 * w)); return k * (s < w ? ramp(s) : s > 1 - w ? 1 / k - ramp(1 - s) : ramp(w) + slow * (s - w)); };
    return q.map((c, i) => { const s = clamp((n - 1 - i + e.in) / Q, 0, 1); return { c, s, f: clamp(F(s), 0, 1), v: k * this.rope.w / Q }; }); }
  /** Place on the track from its f: {x, z, dir}. dir: heading, 0 = +x. */
  trackAt(at, f) { const g = this.gauge / 2, L = (this.track - PI * g) / 2, s = f * this.track, D = this.plan, E = at === 'lo' ? D.lo.x + this.rope.h / 2 : D.hi.x - this.rope.h / 2, q = at === 'lo' ? -1 : 1, c = at === 'lo' ? -this.shift() : 0;
    const X = E + q * L + c, k = (L + q * c) / L;   // strand 0 runs at z = +g, strand 1 at -g
    if (s < L) return { x: E + q * s * k, z: q * g, dir: q > 0 ? 0 : PI }; if (s > L + PI * g) return { x: X - q * (s - L - PI * g) * k, z: -q * g, dir: q > 0 ? PI : 0 };
    const a = (s - L) / g; return { x: X + q * g * sin(a), z: q * g * cos(a), dir: (q > 0 ? 0 : PI) + a }; }
  shift() { return this.rope.c - (this.rope.c0 || 0); }

  // ---------- running it ----------
  start() { if (this.mode === 'run') return; const r = this.rope; this.mode = 'run'; this.ref = r.w; this.I = abs(r.w) < 0.05 ? r.F : 0; this.live(); }
  stop() { if (this.mode === 'run') this.mode = 'stop'; else if (this.mode === 'free') this.estop(); }
  estop() { if (this.mode === 'held') return; this.mode = 'estop'; this.ref = abs(this.rope.w); this.Ib = 0; this.live(); }
  /** Motor off and every brake off. */
  release() { this.mode = 'free'; this.live(); this.rope.ratchet = this.o.latch; }
  control(dt) {
    const r = this.rope, o = this.o, M = this.mass, v = r.w; let F = 0, B = 0;
    if (this.mode === 'run' || this.mode === 'stop') {
      /* rush: the drive runs away to rush.top (m/s) at rush.acc, or with rush.over comes back down to its speed. A made-up fault, with a motor as strong as it takes; what the rope and the chairs do then is solved as always */ const U = this.mode === 'run' ? this.rush : null, goal = U && !U.over ? U.top : this.mode === 'run' ? o.speed : 0, a = U ? U.acc : goal > this.ref ? START : STOP; if (U && U.over && this.ref <= o.speed + 0.01) this.rush = null; this.ref += clamp(goal - this.ref, -a * dt, a * dt);
      const power = U ? 2e7 : o.power, lim = min(1.3 * power / 5, power / max(abs(v), 0.1)), e = this.ref - v; F = 2 * M * e + this.I; this.limited = F > lim; if (abs(F) < lim || F * e < 0) this.I += 1 * M * e * dt; F = clamp(F, -lim, lim);
      if (this.mode === 'stop' && this.ref === 0 && abs(v) < 0.06) this.mode = 'held';
    } else this.limited = false;
    if (this.mode === 'held') B = o.brakeForce;
    if (this.mode === 'estop') { this.ref = max(0, this.ref - ESTOP * dt); const e = abs(v) - this.ref; this.Ib = clamp(this.Ib + 2 * M * e * dt, 0, o.brakeForce); B = clamp(3 * M * e + this.Ib, 0, o.brakeForce); if (this.ref === 0 || abs(v) < 0.1) B = o.brakeForce; if (abs(v) < 0.02) this.mode = 'held'; }
    r.motor = F; r.brake = B;
  }
  advance(seconds) {
    const r = this.rope; if (r.broken) return; const n = round(seconds / r.dt + (this.rest || 0)); this.rest = seconds / r.dt + (this.rest || 0) - n;
    for (let i = 0; i < n && !r.broken; i++) { if (i % 4 === 0) this.control(4 * r.dt); r.step(); }
    this.t += seconds;
    if (r.w > 0.05) { for (const p of this.inside('lo')) if (p.f > 0.7) this.serve(p.c, 'lo'); for (const p of this.inside('hi')) if (p.f > 0.25) this.serve(p.c, 'hi'); }
    else if (r.w < -0.05) for (const p of this.inside('lo')) if (p.f < 0.8 && p.c.n) { p.c.n = 0; p.c.who.fill(0); }
  }
  /** Start with everything already moving at the chosen speed. */
  launch() { const v = this.o.speed, r = this.rope; this.I = r.F; this.mode = 'run'; this.ref = v; this.I += r.roll * [...r.load[0], ...r.load[1]].reduce((a, b) => a + b, 0); r.launch(v); this.live(); return this; }

  // ---------- what it knows ----------
  /** Every chair: {c, x, y, z (grip), rx, ry, rz (center of mass), along, side (rad), dir, station}. z is measured from the middle between the ropes. */
  chairs() {
    const r = this.rope, g = this.gauge / 2, out = [];
    this.at.forEach((c, i) => { const id = i * r.per, s = r.on[id]; if (!c || !s) return; const z0 = s === 1 ? g : -g, dx = r.rx[id] - r.x[id], dy = r.ry[id] - r.y[id], dz = r.rz[id] - r.z[id];
      out.push({ c, x: r.x[id], y: r.y[id], z: r.z[id] + z0, rx: r.rx[id], ry: r.ry[id], rz: r.rz[id] + z0, along: atan2(dx, -dy), side: atan2(dz, -dy), dir: s === 1 ? 0 : PI, station: '' }); });
    for (const at of ['lo', 'hi']) for (const p of this.inside(at)) { const T = this.trackAt(at, p.f), y = this.plan[at].y; out.push({ c: p.c, x: T.x, y, z: T.z, rx: T.x, ry: y - r.hang, rz: T.z, along: 0, side: 0, dir: T.dir, station: at }); }
    return out;
  }
  readout() {
    const r = this.rope, k = r.grip(), n = this.plan.towers.length, [u, d] = r.str; let lift = 0, riders = 0;   // lift: W that the riders' weight takes now
    for (let i = 0; i < r.places; i++) { const id = i * r.per; if (r.on[id] && this.at[i]) { lift += this.at[i].n * this.o.rider * G * r.uy[id]; riders += this.at[i].n; } }
    return { mode: this.mode, speed: r.u.hi, wheel: r.w, power: r.motor * r.w, brake: r.brakeF || 0, lift, riders, most: r.most, safety: r.strength / r.most, grip: k, carriage: this.shift(),
      towers: Array.from({ length: n }, (_, i) => ({ up: r.load[0][i + 1], down: r.load[1][i + 1], off: [r.up[0][i + 1], r.up[1][i + 1]], ...this.plan.towers[i] })), perHour: this.o.seats * this.o.fill * 3600 * max(0, r.u.hi) / r.spacing, low: [u.Ta, d.Ta], high: [u.Tb, d.Tb] };
  }
  /** [{level: 2 danger or 1 note, key, text}], worst first. A warning stays for 1.5 s. */
  warnings() {
    const r = this.rope, o = this.o, R = this.readout(), now = [], say = (level, key, text) => now.push({ level, key, text });
    if (r.broken) return [{ level: 2, key: 'broken', text: 'The rope broke: ' + round(r.most / 1000) + ' kN is more than its ' + round(r.strength / 1000) + ' kN' }];
    const off = R.towers.map((t, i) => max(...t.off) > 0.25 ? i + 1 : 0).filter(Boolean); if (off.length) say(2, 'off', 'Rope off the wheels at tower ' + (off.length > 3 ? off.slice(0, 3).join(', ') + ' and more' : off.join(', ')));
    if (R.grip.slipping && abs(R.grip.slip) > 0.02) say(2, 'slip', 'The rope is slipping on the drive wheel');
    if (R.speed < -0.1) say(2, 'back', 'Rolling back at ' + abs(R.speed).toFixed(1) + ' m/s');
    if (R.speed > 1.15 * o.speed && this.mode === 'free') say(2, 'fast', 'Running away');
    const g = this.gauge / 2, half = 0.275 * o.seats; let hit = 0; for (const c of this.chairs()) if (!c.station) for (const t of this.plan.towers) if (abs(t.x - c.x) < 2 && abs(c.rz) - half < 0.4) hit = 1; if (hit) say(2, 'hit', 'Chairs swing into the towers');
    if (R.safety < 4.5) say(R.safety < 2 ? 2 : 1, 'weak', 'Rope at 1/' + R.safety.toFixed(1) + ' of its strength; codes ask for 1/4.5 or less');
    if (this.limited) say(1, 'motor', 'The motor is at its limit');
    if (r.atStop && !r.fixed) say(1, 'stop', 'The counterweight has run out of travel');
    for (const w of now) this.seen[w.key] = { ...w, t: this.t }; return Object.values(this.seen).filter(w => this.t - w.t < 1.5).sort((a, b) => b.level - a.level);
  }
}
Object.assign(SkiLift, { DEFAULTS, ropeOf, G, LEVEL, INSIDE, GUIDE });
if (typeof module === 'object' && module.exports) module.exports = SkiLift; else root.SkiLift = SkiLift;
})(typeof self !== 'undefined' ? self : this);
