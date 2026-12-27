/* The other people on the mountain: who waits, rides and skis where. No drawing. Global Crowd, or require() in Node.
   Skiers follow the mapped runs. Speed along the run is solved from gravity, snow friction and air drag; how hard each one brakes by turning, and the
   shape of their turns, are chosen. They look out for whoever is in front: steer around, or slow down. The one uphill yields (National Ski Areas Association code). */
(function (root) {
'use strict';
const { sin, cos, min, max, abs, hypot, sqrt, floor, PI, atan2 } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v; let dice = 11; const rnd = () => { dice = dice * 16807 % 2147483647; return dice / 2147483647; };
const PACE = { novice: 5, easy: 8, intermediate: 11, advanced: 10, expert: 8.5, freeride: 9 };
class Crowd {
  constructor(land, lifts, most = 260) {
    this.land = land; this.lifts = lifts; this.most = most; this.list = []; this.id = 10000; this.off = [];   // off: just got up from a chair
    this.ends(); this.graph(); for (const l of lifts) l.onUnload = (c, at) => this.unload(l, c, at);
    this.off = [];
    const good = land.runs.filter(r => this.goes[r.id] !== null); for (let i = 0; i < most * 0.62; i++) { const r = good[floor(rnd() * good.length)], s = rnd() * r.length; this.start(r, s, ++this.id, null); }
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
    for (const t of this.tops) t.runs = R.map(r => ({ run: r, ...near(t.p, r) })).filter(n => n.d < 60 && n.s < 60 && ok[n.run.id] !== null);
  }
  start(run, s, id, from) { if (this.list.length >= this.most) return null; const r = { id, run, s, v: 3 + 4 * rnd(), pace: (PACE[run.level] || 9) * (0.7 + 0.6 * rnd()), wide: 0.45 + 0.5 * rnd(), beat: 9 + 8 * rnd(), ph: rnd() * 6.28, from, f: from ? 0 : 1, x: 0, y: 0, z: 0, dir: 0, lean: 0, t: 0, done: false, shift: 0, dodge: 0, slow: 0, down: 0, board: id % 10 < 3 }; this.list.push(r); this.put(r, 0); return r; }
  /** A chair lets its riders off: they stand up and glide away before they join a run. */
  unload(l, c, at) { const w = l.where(c.i ?? l.at.indexOf(c)), g = l.gauge / 2, side = at === 'top1' ? -1 : 1, x0 = w.k >= 0 ? w.x : l.track(w.at, w.d).x, top = this.tops.find(t => t.l === l), n = l.o.seats; if (!top) return; const ch = top.runs.length ? top.runs : null;
    c.who.forEach((id, k) => { if (!id || id < 0) return; const off = (k - (n - 1) / 2) * 0.55, run = ch ? ch[floor(rnd() * ch.length)] : null; this.off.push({ id, l, side, x: x0, z: side * g + side * off, v: l.speed, t: 0, k, off, run, dir: side > 0 ? 0 : PI, turn: 0 }); }); }
  put(r, dt) {
    const R = r.run, P = R.p; r.s = clamp(r.s, 0, R.length); let lo = 0, hi = P.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; R.at[m] <= r.s ? lo = m : hi = m; } const f = (r.s - R.at[lo]) / max(0.01, R.at[hi] - R.at[lo]), tx = P[hi][0] - P[lo][0], tz = P[hi][1] - P[lo][1], L = hypot(tx, tz) || 1, half = R.half[lo] + (R.half[hi] - R.half[lo]) * f;
    const env = min(1, r.s / 25, (R.length - r.s) / 25 + 0.15), w = r.wide * half * env, a = clamp(w * sin(r.s / r.beat + r.ph) + r.shift, -half - 1, half + 1), da = w / r.beat * cos(r.s / r.beat + r.ph); let x = P[lo][0] + tx * f - tz / L * a, z = P[lo][1] + tz * f + tx / L * a; const slope = (R.y[lo] - R.y[hi]) / max(0.5, R.at[hi] - R.at[lo]);
    let want = atan2(tz, tx) + Math.atan(da); if (r.from) { r.f = min(1, r.f + dt / 3); const e = r.f * r.f * (3 - 2 * r.f); x = r.from[0] + (x - r.from[0]) * e; z = r.from[1] + (z - r.from[1]) * e; if (r.f >= 1) r.from = null; }
    if (dt) { const vx = x - r.x, vz = z - r.z; if (hypot(vx, vz) > 0.2 * dt) want = atan2(vz, vx); const d = atan2(sin(want - r.dir), cos(want - r.dir)); const w1 = clamp(d / dt, -2.5, 2.5) ; r.dir += w1 * dt; r.lean += (clamp(Math.atan(r.v * w1 / 9.81), -0.6, 0.6) - r.lean) * min(1, dt * 5); } else r.dir = want;
    // over a jump somebody built: a free flight until the snow is back
    r.x = x; r.z = z; { const y = this.land.height(x, z), K = this.land.park, s = dt && K && K.sites.length > 2 && !r.from ? K.find(x, z) : null; if (s && s.o.own) { r.vy = (r.vy === undefined ? -slope * r.v : r.vy) - 9.81 * dt; const fly = r.y + r.vy * dt; if (fly > y + 0.02) r.y = fly; else { r.vy = clamp((y - r.y) / dt, -30, 6); r.y = y; } } else { r.y = y; r.vy = undefined; } } r.slope = slope; r.stretch = sqrt(1 + da * da);
  }
  /** Who is about to run into whom: closest approach within 2.2 s if both keep going. me: the player, {x, z, vx, vz} */
  watch(me) {
    const A = this.list, n = A.length; this.turn = (this.turn || 0) + 1; for (let i = this.turn % 4; i < n; i += 4) { const r = A[i], c = cos(r.dir), s = sin(r.dir), vx = r.v * c, vz = r.v * s; r.dodge = 0; r.slow = 0; if (r.down) continue; const see = (x, z, ux, uz, wide) => { const px = x - r.x, pz = z - r.z, f = px * c + pz * s; if (f < 0.4 || f > 30 || abs(px) > 30 || abs(pz) > 30) return; const wx = vx - ux, wz = vz - uz, w2 = wx * wx + wz * wz, t = w2 > 0.05 ? (px * wx + pz * wz) / w2 : f < 2.5 ? 0 : 9; if (t < 0 || t > 2.2) return; const mx = px - wx * t, mz = pz - wz * t, m = -mx * s + mz * c; if (hypot(mx, mz) > wide) return; r.dodge = (m > 0 ? -1 : 1) * (wide + 0.8 - abs(m)); r.slow = max(r.slow, t < 1.3 ? 1 : 0.4); };
      for (let j = 0; j < n; j++) if (j !== i) { const o = A[j]; if (abs(o.x - r.x) < 30 && abs(o.z - r.z) < 30) see(o.x, o.z, o.down ? 0 : o.v * cos(o.dir), o.down ? 0 : o.v * sin(o.dir), 1.6); } if (me) see(me.x, me.z, me.vx, me.vz, 2.4); }
  }
  step(dt, me) {
    this.watch(me);
    for (const r of this.list) { r.shift = clamp(r.shift + clamp(r.dodge, -1, 1) * 2.4 * dt, -5, 5); if (!r.dodge) r.shift -= r.shift * min(1, dt * 0.4); if (r.down) { r.down = max(0, r.down - dt); r.v = max(0, r.v - 0.45 * 9.81 * dt); if (!r.down) r.v = 0.8; } const sl = r.slope / r.stretch, c = 1 / sqrt(1 + sl * sl), g = 9.81 * c; let a = g * sl - 0.04 * g - 0.5 * 1.1 * 0.45 / 85 * r.v * r.v; if (r.v > r.pace) a -= clamp((r.v - r.pace) * 1.5, 0, 0.5 * g); if (r.v < 2.2 && !r.slow) a = max(a, 0.8); if (r.slow) a -= 0.35 * g * r.slow; if (r.down) a = 0;   // poling
      r.v = clamp(r.v + a * dt, r.down ? 0 : r.slow ? 0.3 : 1, 30); r.t += dt; r.s += r.v * c * dt / r.stretch; if (r.s >= r.run.length) { const n = this.next[r.run.id]; if (n === 'end' || !n.length) r.done = true; else { const down = n.reduce((m, q) => min(m, this.goes[q.run.id]), 99), q = n[floor(rnd() * n.length)], o = rnd() < 0.5 ? q : n.find(k => this.goes[k.run.id] === down); r.from = [r.x, r.z]; r.f = 0.35; r.run = o.run; r.s = o.s; r.pace = (PACE[o.run.level] || 9) * (0.7 + 0.6 * rnd()); } } this.put(r, dt); }
    this.list = this.list.filter(r => !r.done);
    for (const q of this.off) { q.t += dt; const l = q.l; q.v += ((q.t < 1.5 ? l.speed + 0.4 : 3.4) - q.v) * min(1, dt * 1.5); let want = 0; if (q.t > 1.2) { const [X, Z] = l.place(q.x, q.z), T = q.run ? q.run.run.p[min(4, q.run.run.p.length - 1)] : l.place(q.x + 30, q.side * 20), u = l.back(...T), sp = 1.2 * (q.k - 1.5); want = atan2(u[1] + sp - q.z, u[0] - q.x); } else want = q.side > 0 ? 0 : PI; if (q.t < 2.6) { const z0 = q.side > 0 ? 1 : -1; if (q.t > 1.2) want = q.side > 0 ? clamp(want, 0.0, 1.1) : clamp(want < 0 ? want + 2 * PI : want, PI - 0.0, PI + 1.1); }
      const d = atan2(sin(want - q.dir), cos(want - q.dir)); q.turn = clamp(d * 2, -1.3, 1.3); q.dir += q.turn * dt; q.x += q.v * cos(q.dir) * dt; q.z += q.v * sin(q.dir) * dt; const [X, Z] = l.place(q.x, q.z); q.X = X; q.Z = Z; if (q.t > 4.5) { q.done = true; if (q.run) { const r = this.start(q.run.run, q.run.s, q.id, [X, Z]); if (r) { r.v = q.v; r.dir = q.dir + atan2(l.o.u[1], l.o.u[0]); r.x = X; r.z = Z; } } } }
    this.off = this.off.filter(q => !q.done);
  }
}
if (typeof module === 'object' && module.exports) module.exports = Crowd; else root.Crowd = Crowd;
})(typeof self !== 'undefined' ? self : this);
