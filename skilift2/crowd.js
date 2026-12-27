/* The other people on the mountain: who waits, rides and skis where. No drawing. Global Crowd, or require() in Node.
   Everyone is a person of their own (Crowd.person): skill, boldness, skis or board. At the top of a lift and wherever runs part, they draw a run by lot: runs that suit
   their skill weigh most, crowded ones less. At the bottom they draw a lift the same way, line up, ride, and go again. Some stop to rest, some fall.
   Speed along the run is solved from gravity, snow friction and air drag. How hard each one brakes, the size of every single turn, the skills and the weights are chosen (ESTIMATES).
   They look out for whoever is in front: steer around, or slow down. The one uphill yields (National Ski Areas Association code). They also go around rails and boxes that you build. */
(function (root) {
'use strict';
const { sin, cos, min, max, abs, hypot, sqrt, floor, PI, atan2 } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v; let dice = 11; const rnd = () => { dice = dice * 16807 % 2147483647; return dice / 2147483647; };
const LEVEL = { novice: 0.1, easy: 0.25, intermediate: 0.5, advanced: 0.72, expert: 0.86, freeride: 0.95 };
/** The same number always gives the same person. skill 0..1, bold 0..1 */
const person = id => { let h = (id * 2654435761) >>> 0; const r = () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 1013904223) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }; r(); const n = (r() + r() + r()) / 1.5 - 1; return { id, skill: clamp(0.55 + 0.42 * n, 0.03, 0.98), bold: r(), size: 0.75 + 0.6 * r(), swing: 0.55 + 0.8 * r(), board: id % 10 < 3 }; };
/** How much a person likes a run: far too hard is out, too easy is dull */
const likes = (p, run) => { const d = (LEVEL[run.level] ?? 0.5) - p.skill; return Math.exp(-((d / (d > 0 ? 0.11 : 0.27)) ** 2)) + 0.002; };
const lot = (list, w, r = rnd) => { let t = 0; const W = list.map(q => t += w(q)); const x = r() * t; return list[max(0, W.findIndex(v => v >= x))]; };
const PACE = { novice: 5, easy: 8, intermediate: 11, advanced: 10, expert: 8.5, freeride: 9 };
class Crowd {
  constructor(land, lifts, most = 260, seed = 0) { dice = seed || 1 + floor(Math.random() * 2e9);   // another day every time
    this.land = land; this.lifts = lifts; this.most = most; this.list = []; this.id = 10000; this.wait = new Map(); this.busy = new Float32Array(land.runs.length); this.off = [];   // off: just got up from a chair
    this.ends(); this.graph(); for (const l of lifts) l.onUnload = (c, at) => this.unload(l, c, at);
    this.off = [];
    const good = land.runs.filter(r => this.goes[r.id] !== null); for (let i = 0; i < most * 0.62; i++) { const id = 1 + floor(rnd() * 9999), P = person(id), r = lot(good, q => likes(P, q) * q.length), s = rnd() * r.length; this.start(r, s, id, null); }
  }
  /** Where the lifts begin and end */
  ends() { this.bottoms = []; this.tops = []; for (const l of this.lifts) { const o = l.o, L = o.x1; this.bottoms.push({ l, at: 'lo', p: l.place(-4, 0) }); for (const q of o.stops) if (q.load) this.bottoms.push({ l, at: 'mid', p: l.place(q.x, 0) }); if (o.shared) { this.bottoms.push({ l, at: 'hi', p: l.place(L + 4, 0) }); this.tops.push({ l, at: 'top', p: l.place(o.top, 0) }); } else this.tops.push({ l, at: 'hi', p: l.place(L, 0) }); } }
  /** A lift has moved: find out again which runs lead where */
  relink(l) { this.off = this.off.filter(r => r.l !== l); this.ends(); this.graph(); }
  /** What follows each run: {run, s} choices, 'end' at a lift, null for a dead end. */
  graph() {
    const R = this.land.runs, near = (p, r) => { let d = 1e9, s = 0; r.p.forEach((q, i) => { const e = hypot(q[0] - p[0], q[1] - p[1]); if (e < d) { d = e; s = r.at[i]; } }); return { d, s }; }, lift = p => this.bottoms.some(b => hypot(b.p[0] - p[0], b.p[1] - p[1]) < 75);
    this.next = R.map(r => { const e = r.p[r.p.length - 1]; if (lift(e)) return 'end'; const o = []; for (const q of R) { if (q === r) continue; const n = near(e, q); if (n.d < 34 && n.s < q.length - 25) o.push({ run: q, s: n.s }); } return o; });
    // keep only what reaches a lift, and keep the others out of the terrain park
    const K = this.land.park, shut = R.map(r => !!K && r.p.some(p => K.find(...p, 0))), ok = this.goes = R.map((r, i) => !shut[i] && this.next[i] === 'end' && r.drop > 0 ? 0 : null); for (let k = 1, more = true; more && k < 40; k++) { more = false; R.forEach((r, i) => { if (!shut[i] && ok[i] === null && r.drop > -2 && Array.isArray(this.next[i]) && this.next[i].some(n => ok[n.run.id] !== null)) { ok[i] = k; more = true; } }); }
    this.next = this.next.map(n => Array.isArray(n) ? n.filter(q => ok[q.run.id] !== null) : n);
    // runs that begin beside another one: you may turn off there
    this.side = R.map((r, i) => ok[i] === null ? [] : R.filter(q => q !== r && ok[q.id] !== null).map(q => ({ run: q, s: 0, ...(({ d, s }) => ({ d, at: s }))(near(q.p[0], r)) })).filter(n => n.d < 34 && n.at > 25 && n.at < r.length - 25 && !(Array.isArray(this.next[i]) && this.next[i].some(k => k.run === n.run))).sort((a, b) => a.at - b.at));
    for (const t of this.tops) t.runs = R.map(r => ({ run: r, ...near(t.p, r) })).filter(n => n.d < 110 && n.s < 60 && n.run.y[0] < this.land.height(...t.p) + 4 && ok[n.run.id] !== null);
  }
  /** Draw a run for this person from a list of {run, s} */
  pick(list, p, r = rnd) { return lot(list, q => likes(p, q.run) * (p.last && p.last.includes(q.run.id) ? 0.35 : 1) / (1 + this.busy[q.run.id] * 60 / max(80, q.run.length)), r); }
  /** Draw a lift near the end of a run: how good its best run is, and how long the line */
  lift(at, p, r = rnd, full = null) { const B = this.bottoms.filter(b => hypot(b.p[0] - at[0], b.p[1] - at[1]) < 130 && b.at !== 'mid'); return B.length ? lot(B, b => { const t = this.tops.find(t => t.l === b.l); return (t && t.runs.length ? max(...t.runs.map(q => likes(p, q.run))) : 0.01) * (full && t ? full(t) : 1) / (1 + this.line(b.l, b.at).length / 12); }, r) : null; }
  line(l, at) { const k = l.o.key + at; let q = this.wait.get(k); if (!q) this.wait.set(k, q = []); return q; }
  /** Who sits down next: someone who came back, or 0 */
  next1(l, at) { return this.line(l, at).shift() || 0; }
  /** One whole day without a clock, for counting tracks: n rides, f(run, from, to, person) for each piece of run. The same choices as above. */
  day(n, f, r = rnd) { const up = new Map();
    const T = this.tops.filter(t => t.runs.length), rate = t => t.l.o.perHour || 1200, all = T.reduce((a, t) => a + rate(t), 0), full = t => 1 / (1 + (up.get(t.l) || 0) * all / ((n * 0.1 + up.n) * rate(t))) ** 3; up.n = 0; for (let i = 0, p = null, t = null; i < n; i++) { if (!p || r() < 0.15) { p = person(1 + floor(r() * 9999)); t = lot(T, t => rate(t) * full(t) * max(...t.runs.map(q => likes(p, q.run))), r); }
      up.set(t.l, (up.get(t.l) || 0) + 1); up.n++; let q = this.pick(t.runs, p, r), end = null; for (let k = 0; q && k < 30; k++) { (p.last = p.last || []).push(q.run.id); if (p.last.length > 5) p.last.shift(); const o = this.side[q.run.id].find(o => o.at > q.s && this.off_(p, q.run, o, r)); f(q.run, q.s, o ? o.at : q.run.length, p); if (o) { q = o; continue; } const N = this.next[q.run.id]; if (N === 'end' || !N.length) { end = q.run.p[q.run.p.length - 1]; break; } q = this.fork(N, p, r); } const b = end && this.lift(end, p, r, full); t = b && T.find(t => t.l === b.l) || null; if (!t) p = null; }
  }
  /** Where runs part: by taste, but half the time only among those that lead down soonest, so that nobody circles for ever */
  fork(N, p, r = rnd) { if (r() < 0.5) { const m = N.reduce((m, q) => min(m, this.goes[q.run.id]), 99); N = N.filter(q => this.goes[q.run.id] === m); } return this.pick(N, p, r); }
  /** Passing the start of another run: does this person turn off? */
  off_(p, run, q, r = rnd) { const a = likes(p, q.run) * (p.last && p.last.includes(q.run.id) ? 0.35 : 1), b = likes(p, run); return r() < 0.6 * a / (a + b); }
  speed(p, run) { return (PACE[run.level] || 9) * (0.62 + 0.45 * p.bold + 0.35 * clamp(p.skill - (LEVEL[run.level] ?? 0.5) + 0.2, -0.4, 0.5)); }
  start(run, s, id, from) { if (this.list.length >= this.most) return null; const p = person(id), r = { id, p, run, s, v: 3 + 4 * rnd(), pace: this.speed(p, run), own: 1.5 * rnd() - 0.75, s0: s, L: 1, a0: 0, a1: 0, side: rnd() < 0.5 ? 1 : -1, from, f: from ? 0 : 1, x: 0, y: 0, z: 0, dir: 0, lean: 0, t: 0, done: false, shift: 0, dodge: 0, slow: 0, down: 0, rest: 0, board: p.board }; r.a0 = r.a1 = r.own * run.half[0]; this.list.push(r); this.put(r, 0); return r; }
  /** The next turn: how long and how wide is drawn anew every time; short ones between moguls */
  turnOf(r, half) {
    const p = r.p, M = this.land.moguls, bumpy = M && M.size && M.size(r.x, r.z) > 0.12; r.bumpy = bumpy; r.side = -r.side; r.s0 = r.s; r.a0 = r.a1; r.own = clamp(r.own + 0.3 * (rnd() - 0.5), -0.9, 0.9);
    if (bumpy) { r.L = 4 * (0.85 + 0.3 * rnd()); r.a1 = r.own * half + r.side * 2 * (0.7 + 0.6 * rnd()); } else { r.L = (6 + 7 * p.bold) * p.size * (p.board ? 1.25 : 1) * (0.7 + 0.7 * rnd()); r.a1 = r.own * half * 0.7 + r.side * r.L * p.swing * (0.35 + 0.4 * rnd()); if (rnd() < 0.06) r.L *= 2; }
    if (r.dodge) r.a1 = r.a0 + (r.a1 - r.a0) * 0.2;   // first past the other one, then turn
    r.a1 = clamp(r.a1, -half, half); const d = LEVEL[r.run.level] - p.skill, u = rnd(); if (u < 0.0012 + 0.006 * max(0, d + 0.1)) r.down = 4 + 6 * rnd(); else if (u > 0.992 && !r.slow) { r.rest = 6 + 25 * rnd() * (1.3 - p.skill); r.a1 = (r.a1 < 0 ? -1 : 1) * half * 0.9; }
  }
  /** A chair lets its riders off: they stand up and glide away before they join a run. */
  unload(l, c, at) { const w = l.where(c.i ?? l.at.indexOf(c)), g = l.gauge / 2, side = at === 'top1' ? -1 : 1, x0 = w.k >= 0 ? w.x : l.track(w.at, w.d).x, top = this.tops.find(t => t.l === l), n = l.o.seats; if (!top) return; const ch = top.runs.length ? top.runs : null;
    c.who.forEach((id, k) => { if (!id || id < 0) return; const off = (k - (n - 1) / 2) * 0.55, run = ch ? this.pick(ch, person(id)) : null; this.off.push({ id, l, side, x: x0, z: side * g + side * off, v: l.speed, t: 0, k, off, run, dir: side > 0 ? 0 : PI, turn: 0 }); }); }
  put(r, dt) {
    const R = r.run, P = R.p; r.s = clamp(r.s, 0, R.length); let lo = 0, hi = P.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; R.at[m] <= r.s ? lo = m : hi = m; } const f = (r.s - R.at[lo]) / max(0.01, R.at[hi] - R.at[lo]), tx = P[hi][0] - P[lo][0], tz = P[hi][1] - P[lo][1], L = hypot(tx, tz) || 1, half = R.wide[lo] + (R.wide[hi] - R.wide[lo]) * f;
    if (r.s >= r.s0 + r.L || r.s < r.s0) this.turnOf(r, half); const env = min(1, (R.length - r.s) / 25 + 0.15), u = (r.s - r.s0) / r.L * PI, a = clamp((r.a0 + (r.a1 - r.a0) * (1 - cos(u)) / 2) * env + r.shift, -half - 1, half + 1), da = (r.a1 - r.a0) * env * PI / 2 / r.L * sin(u); let x = P[lo][0] + tx * f - tz / L * a, z = P[lo][1] + tz * f + tx / L * a; const slope = (R.y[lo] - R.y[hi]) / max(0.5, R.at[hi] - R.at[lo]);
    let want = atan2(tz, tx) + Math.atan(da); if (r.from) { r.f = min(1, r.f + dt / max(3, hypot(r.from[0] - x, r.from[1] - z) / 7)); const e = r.f * r.f * (3 - 2 * r.f); x = r.from[0] + (x - r.from[0]) * e; z = r.from[1] + (z - r.from[1]) * e; if (r.f >= 1) r.from = null; }
    if (dt) { const vx = x - r.x, vz = z - r.z; if (hypot(vx, vz) > 0.2 * dt) want = atan2(vz, vx); const d = atan2(sin(want - r.dir), cos(want - r.dir)); const w1 = clamp(d / dt, -2.5, 2.5) ; r.dir += w1 * dt; r.lean += (clamp(Math.atan(r.v * w1 / 9.81), -0.6, 0.6) - r.lean) * min(1, dt * 5); } else r.dir = want;
    // over a jump somebody built: a free flight until the snow is back
    r.x = x; r.z = z; { const y = this.land.height(x, z), K = this.land.park, s = dt && K && K.sites.length > 2 && !r.from ? K.find(x, z) : null; if (s && s.o.own) { r.vy = (r.vy === undefined ? -slope * r.v : r.vy) - 9.81 * dt; const fly = r.y + r.vy * dt; if (fly > y + 0.02) r.y = fly; else { r.vy = clamp((y - r.y) / dt, -30, 6); r.y = y; } } else { r.y = y; r.vy = undefined; } } r.slope = slope; r.tx = tx / L; r.tz = tz / L; r.stretch = sqrt(1 + da * da);
  }
  /** Who is about to run into whom: closest approach within 2.2 s if both keep going. me: the player, {x, z, vx, vz} */
  watch(me) {
    const K = this.land.park; if (K && this.turn % 60 === 0) { this.own = []; for (const o of K.sites) if (o.own) for (const q of o.rails || []) for (let s = q.a; s <= q.b; s += 1.2) this.own.push(K.world(o, s, q.t)); this.busy.fill(0); for (const r of this.list) this.busy[r.run.id]++; }
    const A = this.list, n = A.length; this.turn = (this.turn || 0) + 1; for (let i = this.turn % 4; i < n; i += 4) { const r = A[i], c = cos(r.dir), s = sin(r.dir), vx = r.v * c, vz = r.v * s; r.dodge = 0; r.slow = 0; if (r.down) continue; const see = (x, z, ux, uz, wide) => { const px = x - r.x, pz = z - r.z, f = px * c + pz * s; if (f < 0.4 || f > 30 || abs(px) > 30 || abs(pz) > 30) return; if (r.L && !r.to && ux * ux + uz * uz < 2.5) { const F = px * r.tx + pz * r.tz, G = pz * r.tx - px * r.tz, at = u => (r.a0 + (r.a1 - r.a0) * (1 - cos(PI * clamp(u / r.L, 0, 1))) / 2), m = G - (at(r.s + F - r.s0) - at(r.s - r.s0)); if (F > 0.4 && F < 3 + 2.2 * r.v && abs(m) < wide + 0.3) { r.dodge = (m > 0 ? -1 : 1) * (wide + 1 - abs(m)); r.slow = max(r.slow, F < 2 + 1.2 * r.v ? 1 : 0.4); return; } }   // someone who stands: look along the turn that is planned
        const wx = vx - ux, wz = vz - uz, w2 = wx * wx + wz * wz, t = w2 > 0.05 ? (px * wx + pz * wz) / w2 : f < 2.5 ? 0 : 9; if (t < 0 || t > 2.2) return; const mx = px - wx * t, mz = pz - wz * t, m = -mx * s + mz * c; if (hypot(mx, mz) > wide) return; r.dodge = (m > 0 ? -1 : 1) * (wide + 0.8 - abs(m)); r.slow = max(r.slow, t < 1.3 ? 1 : 0.4); };
      for (let j = 0; j < n; j++) if (j !== i) { const o = A[j]; if (abs(o.x - r.x) < 30 && abs(o.z - r.z) < 30) see(o.x, o.z, o.down ? 0 : o.v * cos(o.dir), o.down ? 0 : o.v * sin(o.dir), 1.6); } if (this.own) for (const q of this.own) see(q[0], q[1], 0, 0, 1.5); if (me) see(me.x, me.z, me.vx, me.vz, 2.4); }
  }
  onto(r, o) { r.from = [r.x, r.z]; r.f = 0.35; (r.p.last = r.p.last || []).push(o.run.id); if (r.p.last.length > 5) r.p.last.shift(); r.run = o.run; r.s = o.s; r.pace = this.speed(r.p, o.run); r.s0 = r.s; r.L = 0; r.a1 = clamp(r.a1, -5, 5); }
  /** Glide over to the end of the line, then stand in it */
  join(r, dt) { const { l, at } = r.to, d = at === 'hi' ? 1 : -1, [X, Z] = l.place((at === 'hi' ? l.o.x1 : 0) + 15 * d, 4 * sin(r.id)), D = hypot(X - r.x, Z - r.z); if (D < 2.5 || (r.late = (r.late || 0) + dt) > 60) { r.done = true; const q = this.line(l, at); if (q.length < 200) q.push(r.id); return; }
    const w = clamp(2 * atan2(sin(atan2(Z - r.z, X - r.x) - r.dir), cos(atan2(Z - r.z, X - r.x) - r.dir)), -1.6, 1.6); r.dir += w * dt; r.lean += (clamp(0.1 * r.v * w, -0.3, 0.3) - r.lean) * min(1, dt * 5); r.v += ((r.slow ? 1 : min(3.2, 0.8 + 0.3 * D)) - r.v) * min(1, dt * 1.5); r.x += r.v * cos(r.dir) * dt; r.z += r.v * sin(r.dir) * dt; r.y = this.land.height(r.x, r.z); }
  step(dt, me) {
    this.watch(me);
    for (const r of this.list) { r.shift = clamp(r.shift + clamp(r.dodge, -1, 1) * (r.slow === 1 ? 3.6 : 2.4) * dt, -5, 5); if (!r.dodge) r.shift -= r.shift * min(1, dt * 0.4); if (r.down) { r.down = max(0, r.down - dt); r.v = max(0, r.v - 0.45 * 9.81 * dt); if (!r.down) r.v = 0.8; } const sl = r.slope / r.stretch, c = 1 / sqrt(1 + sl * sl), g = 9.81 * c; let a = g * sl - 0.04 * g - 0.5 * 1.1 * 0.45 / 85 * r.v * r.v; const pace = r.bumpy ? min(r.pace, 4 + 3.5 * r.p.skill) : r.pace; if (r.v > pace) a -= clamp((r.v - pace) * 1.5, 0, 0.5 * g); if (r.v < 2.2 && !r.slow) a = max(a, 0.8); if (r.slow) a -= (r.slow === 1 ? 0.5 : 0.35) * g * r.slow; if (r.rest) { a = -0.3 * g; if (r.v < 0.05) r.rest = max(0, r.rest - dt); } if (r.down) a = 0;   // poling
      if (r.to) { this.join(r, dt); continue; } r.v = clamp(r.v + a * dt, r.down || r.rest ? 0 : r.slow ? 0.3 : 1, 30); r.t += dt; r.s += r.v * c * dt / r.stretch; { const B = this.side[r.run.id], o = B.length && !r.from && B.find(o => o.at > r.s - r.v * c * dt / r.stretch && o.at <= r.s); if (o && this.off_(r.p, r.run, o)) this.onto(r, o); } if (r.s >= r.run.length) { const n = this.next[r.run.id]; if (n === 'end' || !n.length) { r.to = this.lift([r.x, r.z], r.p); if (!r.to) r.done = true; continue; } else { const o = this.fork(n, r.p); this.onto(r, o); } } this.put(r, dt); }
    this.list = this.list.filter(r => !r.done);
    for (const q of this.off) { q.t += dt; const l = q.l; q.v += ((q.t < 1.5 ? l.speed + 0.4 : 3.4) - q.v) * min(1, dt * 1.5); let want = 0; if (q.t > 1.2) { const [X, Z] = l.place(q.x, q.z), T = q.run ? q.run.run.p[min(4, q.run.run.p.length - 1)] : l.place(q.x + 30, q.side * 20), u = l.back(...T), sp = 1.2 * (q.k - 1.5); want = atan2(u[1] + sp - q.z, u[0] - q.x); } else want = q.side > 0 ? 0 : PI; if (q.t < 2.6) { const z0 = q.side > 0 ? 1 : -1; if (q.t > 1.2) want = q.side > 0 ? clamp(want, 0.0, 1.1) : clamp(want < 0 ? want + 2 * PI : want, PI - 0.0, PI + 1.1); }
      const d = atan2(sin(want - q.dir), cos(want - q.dir)); q.turn = clamp(d * 2, -1.3, 1.3); q.dir += q.turn * dt; q.x += q.v * cos(q.dir) * dt; q.z += q.v * sin(q.dir) * dt; const [X, Z] = l.place(q.x, q.z); q.X = X; q.Z = Z; if (q.t > 4.5) { q.done = true; if (q.run) { const r = this.start(q.run.run, q.run.s, q.id, [X, Z]); if (r) { r.v = q.v; r.dir = q.dir + atan2(l.o.u[1], l.o.u[0]); r.x = X; r.z = Z; } } } }
    this.off = this.off.filter(q => !q.done);
  }
}
Crowd.person = person; Crowd.likes = likes; Crowd.LEVEL = LEVEL;
if (typeof module === 'object' && module.exports) module.exports = Crowd; else root.Crowd = Crowd;
})(typeof self !== 'undefined' ? self : this);
