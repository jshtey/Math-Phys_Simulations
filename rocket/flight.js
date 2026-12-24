/* One flight: moves a built rocket through air and space, watches what breaks it, and can fly it by itself. No page code.
   Flat (side view), seen from space: Earth's center is at 0,0 and the ground turns underneath, clockwise, so "east" is to the right.
   Forces: gravity, thrust less air pressure, air on every part, engine steering. Moves with Runge-Kutta 4; coasting orbits use gravityStep. */
(function (root) {
'use strict';
const P = typeof require !== 'undefined' ? require('./rocket-physics.js') : root.RocketPhysics, R = typeof require !== 'undefined' ? require('./parts.js') : root.RocketParts;
const { EARTH, G0, clamp } = P, PI = Math.PI, RE = EARTH.R, MU = EARTH.mu, GROUND = EARTH.spin * Math.cos(28.5 * PI / 180);   // Cape Canaveral's share of Earth's spin
// Chosen numbers. Everything here is a round figure picked to be believable, not a law.
const RULES = {
  bend: 1.5e8,        // bending stress that snaps the body, Pa (aluminum tanks give way at 1 to 4 x 10^8)
  crush: 1e5,         // air pressure from the front that crushes a rocket, Pa. Real ones are kept below about 35,000
  podCrush: 6e5, melt: 816, tip: 1500, shield: 3300,   // skin limits in K: bare aluminum alloy 2219 starts to melt at 816; noses and capsules are insulated or steel; a heat shield takes about 3,300
  skin: 7300, podSkin: 12000,               // heat to warm 1 m^2 of skin by 1 K, J: 3 mm of aluminum, and a shield's outer layer
  chuteRip: 12000, chuteOpen: 3,            // air pressure that tears a parachute, Pa, and seconds to fill
  soft: 12, softBare: 6,                    // landing speed it survives, m/s: on legs or a capsule, and on bare engines
  hot: 1.25, burst: 2.6, warm: 15,          // an engine gives up at 1.25 times its usual heating or 2.6 times its usual pressure; it warms up in about 15 s
  escape: 60,                               // the escape tower throws the capsule clear this fast, m/s
  tilt: .7, gimbal: 6 * PI / 180, vacuum: 160e3
};
const SPACE = 100e3, ORBIT = 130e3;
let serial = 0;

class Flight {
  constructor(list, o = {}) {
    this.r = list.stages ? list : R.build(list); const r = this.r; this.point = !!o.point; this.care = o.care ?? 1; this.id = ++serial;
    this.stage = 0; this.fuel = r.stages.map(g => g.fuel); this.boost = r.stages.map(g => g.boostFuel); this.boost.gone = r.stages.map(g => !g.boosters.length);
    this.t = 0; this.throttle = 1; this.lit = false; this.held = true; this.over = null; this.landed = false; this.events = []; this.debris = []; this.chute = 0; this.chuteOut = false; this.chuteGone = false; this.skin = 288; this.engine = 0; this.gimbal = 0; this.push = 0;
    this.max = { h: 0, v: 0, q: 0, g: 0, T: 288, alt: 0 }; this.goals = { space: false, orbit: false, land: false }; this.auto = o.auto ?? null; this.aim = 0; this.noTurn = !!o.noTurn; this.bal = {}; this.airNow = {}; this.airF = {};
    this.refresh(); this.s = Float64Array.from([0, RE + this.shape.bottom - this.bal.cg, GROUND * (RE + this.shape.bottom - this.bal.cg), 0, PI / 2, 0]); this.s[5] = -GROUND; this.measure(); this.fullMass = this.bal.m;
  }
  refresh() { this.shape = R.shape(this.r, this.stage, !this.boost.gone[this.stage]); R.balance(this.r, this.stage, this.fuel, this.boost, this.bal); }
  get g() { return this.r.stages[this.stage]; }
  get empty() { return !(this.g.flow > 0 && this.fuel[this.stage] > 0) && !(this.boost[this.stage] > 0); }
  get open() { return this.g.solid ? 1 : this.throttle; }                          // solid fuel burns flat out
  get legsOut() { return this.shape.legs && !this.held && this.now.vr < 0 && this.now.h < 4000 || this.landed; }
  get last() { return this.stage === this.r.stages.length - 1; }
  say(kind, text) { this.events.push({ t: this.t, kind, text }); }

  // Forces and turning for a state. dm: fuel already used since the last balance, kg/s times time
  rates(s, out, m) {
    const [x, y, vx, vy, th, w] = s, r = Math.hypot(x, y), h = r - RE, ux = x / r, uy = y / r, k = -MU / (r * r * r), a = P.air(h, this.airNow), sh = this.shape, B = this.bal;
    const ax = Math.cos(th), ay = Math.sin(th), nx = -ay, ny = ax, wx = vx - GROUND * y, wy = vy + GROUND * x, V = Math.hypot(wx, wy), wr = w + GROUND;   // speed and spin against the turning air
    let fa = 0, fn = 0, tq = 0, fx = 0, fy = 0; const q = .5 * a.rho * V * V, M = V / a.sound, ua = wx * ax + wy * ay, un = wx * nx + wy * ny;
    if (q > 1e-9 && a.rho > 0) {
      if (sh.pod) {                                                                    // a capsule: blunt end first, drag about 1.3 on its area at any speed that matters
        const D = q * sh.S * 1.3; fx -= D * wx / V; fy -= D * wy / V;
        if (!this.point && !this.chuteOut) tq += -q * sh.S * sh.maxW * .2 * un / V * (ua > 0 ? 1 : -1) * -1 * (ua > 0 ? 1 : 1) - q * sh.S * sh.maxW ** 2 / Math.max(V, 30) * 1.5 * wr;
      } else {
        const ca = ua / V, burning = this.lit && this.thrustOn > 0; if (ca > 0) fa = -q * ca * ca * R.dragArea(sh, M, a.rho, V, a.mu, burning, this.boost[this.stage] > 0); else fa = q * ca * ca * (sh.S * P.flatFront(M) * sh.dragK + sh.finFront);
        if (!this.point) {
          const at = (N, st) => { fn += N; tq += N * (B.cg - st); };
          if (ua > 0) for (const c of sh.cones) at(-a.rho * ua * (un + wr * (B.cg - c.cp)) * c.A, c.cp);
          for (const f of sh.fins) { const st = f.base - f.chord / 2, u = un + wr * (B.cg - st); at(-.5 * a.rho * V * u * P.finLift(M, f.n, f.span, f.area) * (1 + f.hostW / 2 / (f.span + f.hostW / 2)), st); }
          for (const p of sh.sides) { const u = un + wr * (B.cg - p.s); at(-.5 * a.rho * 1.1 * p.area * u * Math.abs(u), p.s); }
        } else out.side = q * Math.abs(un / V) * (2.4 * sh.S + sh.finArea);                 // while planning: only how hard the air pushes sideways, to judge strength

      }
      if (this.chute > 0) { const D = q * this.chute * this.chuteArea * .85; fx -= D * wx / V; fy -= D * wy / V; if (!this.point) { const L = Math.max(.3 * sh.maxW, B.cg - this.chuteAt), c = (D * L * -un / V); tq += c - 1.4 * Math.sqrt(D * L * B.I) * wr; } }
    }
    out.air = this.point ? out.side || 0 : fn; out.airTorque = tq; out.q = q; out.V = V; out.M = M; out.h = h; out.ua = ua; out.un = un; out.rho = a.rho;
    let F = 0; if (this.lit) { const g = this.g; if (this.thrustOn > 0) F += this.thrustOn * Math.max(0, g.vac - a.p * g.exit / Math.max(.01, this.thrustOn)); if (this.boost[this.stage] > 0) F += Math.max(0, g.boostVac - a.p * g.boostExit); }
    out.F = F; const cd = Math.cos(this.gimbal), sd = Math.sin(this.gimbal); fa += F * cd; fn -= F * sd; tq += F * sd * (sh.bottom - B.cg) + this.push;
    fx += fa * ax + fn * nx; fy += fa * ay + fn * ny; out.felt = Math.hypot(fx, fy) / m;
    out[0] = vx; out[1] = vy; out[2] = k * x + fx / m; out[3] = k * y + fy / m; out[4] = w; out[5] = this.point ? 0 : tq / B.I; out.up = (fx * ux + fy * uy); return out;
  }
  measure() { const o = this.now = this.rates(this.s, this.now || new Float64Array(6), this.bal.m), s = this.s, r = Math.hypot(s[0], s[1]), wx = s[2] - GROUND * s[1], wy = s[3] + GROUND * s[0]; o.vr = (s[0] * s[2] + s[1] * s[3]) / r; o.vt = (s[1] * s[2] - s[0] * s[3]) / r; o.east = o.vt - GROUND * r; o.up = o.vr; o.tilt = this.tiltOf(s[4]); o.along = Math.atan2(o.east, o.vr); o.speed = Math.hypot(wx, wy); o.range = RE * (Math.atan2(s[0], s[1]) - GROUND * this.t); return o; }
  tiltOf(th) { const up = Math.atan2(this.s[1], this.s[0]); let d = up - th; return Math.atan2(Math.sin(d), Math.cos(d)); }                  // 0 straight up, positive toward the east
  lowest(s = this.s) { const r = Math.hypot(s[0], s[1]), c = (Math.cos(s[4]) * s[0] + Math.sin(s[4]) * s[1]) / r, B = this.bal, sh = this.shape, w = sh.width / 2 * Math.sqrt(Math.max(0, 1 - c * c)); return r - RE - Math.max((sh.bottom - B.cg) * c, -(B.cg - sh.top) * c) - (this.held ? 0 : w * (Math.abs(c) < .9 ? 1 : 0)); }

  // ---------- controls ----------
  launch() { this.lit = true; }
  drop(quiet) {
    if (this.last || this.over || this.landed) return false; const i = this.stage, before = this.bal.cg; this.shed(i, false); this.stage++; this.refresh();
    const d = before - this.bal.cg, s = this.s; s[0] += d * Math.cos(s[4]); s[1] += d * Math.sin(s[4]); s[2] -= s[5] * d * Math.sin(s[4]); s[3] += s[5] * d * Math.cos(s[4]);
    if (this.held) { this.held = false; } this.lit = this.g.flow > 0 && !this.g.retro; this.engine = 0; if (!quiet) this.say('stage', this.lit ? 'Stage dropped, next engine lit' : 'Stage dropped'); this.measure(); return true;
  }
  shed(i, boosters) {
    if (this.point) return; const g = this.r.stages[i], ps = boosters ? g.boosters : g.parts.filter(p => p.t !== 'booster' || !this.boost.gone[i]), s = this.s, c = Math.cos(s[4]), d = Math.sin(s[4]);
    const put = (parts, mid, m, side) => this.debris.push({ parts, mid, m, A: parts.reduce((a, p) => a + (p.w || p.d) * (p.len || p.l || 1), 0) * .6, x: s[0] + (this.bal.cg - mid) * c - side * d, y: s[1] + (this.bal.cg - mid) * d + side * c, vx: s[2] - 2 * c * (boosters ? .3 : 1) - side * d * .8, vy: s[3] - 2 * d * (boosters ? .3 : 1) + side * c * .8, th: s[4], w: s[5] + (side || .25) * .03, T: this.skin, born: this.t });
    if (boosters) for (const p of ps) for (const k of [-1, 1]) put([p], p.base - p.l / 2, p.dry / 2, k * (p.hostW / 2 + p.d / 2)); else put(ps, (g.top + g.bottom) / 2, g.dry + this.fuel[i], 0);
  }
  openChute() { const c = this.r.chutes.filter(p => this.g.parts.includes(p) || this.r.stages.slice(this.stage).some(g => g.parts.includes(p))); if (!c.length || this.chuteOut || this.chuteGone) return false; this.chuteOut = true; this.chute = 0; this.chuteArea = c.reduce((a, p) => a + R.disk(p.c), 0); this.chuteAt = c[0].s; this.chuteTough = Math.min(...c.map(p => p.tough ?? 1)); this.chuteW = c[0].c; this.say('chute', 'Parachute open'); return true; }
  get canChute() { return !this.chuteOut && !this.chuteGone && this.r.stages.slice(this.stage).some(g => g.parts.some(p => p.t === 'chute')); }

  // ---------- one step ----------
  /* Turns toward `aim` (0 up, 90 degrees east) with the engine, or in space with small thrusters whose fuel is not counted. */
  steer(dt) {
    const s = this.s, o = this.now, B = this.bal; this.push = 0; if (this.point) { s[4] = Math.atan2(s[1], s[0]) - this.aim; s[5] = 0; return; }
    if (this.held) { this.gimbal = 0; return; }
    let e = -(this.aim - o.tilt); e = Math.atan2(Math.sin(e), Math.cos(e)); const turnRate = -o.vt / Math.hypot(s[0], s[1]);
    const sh0 = this.shape, arm = o.F * (sh0.bottom - B.cg), able = Math.max(1e-9, arm * Math.sin(RULES.gimbal) / B.I), fins = sh0.grid && o.V > 5 ? .5 * o.q * sh0.grid * Math.abs(sh0.gridAt - B.cg) / B.I : 0, small = (o.q < 400 ? .06 : 0) + sh0.torque / B.I + fins, amax = able + small; if (this.noTurn) { this.gimbal = 0; return; }
    const rate = Math.sign(e) * Math.min(.35, Math.abs(e) * 1.2, Math.sqrt(1.2 * amax * Math.abs(e))) + turnRate, want = clamp((rate - s[5]) * 2.5, -amax, amax) - o.airTorque / B.I;
    if (arm > 1) { const aim = clamp(want * B.I / arm, -Math.sin(RULES.gimbal), Math.sin(RULES.gimbal)); this.gimbal += clamp(Math.asin(aim) - this.gimbal, -.5 * dt, .5 * dt); } else this.gimbal = 0;
    if (small) { const left = want - (arm > 1 ? arm * Math.sin(this.gimbal) / B.I : 0); if (o.q >= 400 || arm * Math.sin(RULES.gimbal) / B.I < .05) this.push = clamp(left, -small, small) * B.I; }
  }
  step(dt) {
    if (this.over || this.landed) return 0; const i = this.stage, g = this.g; if (this.auto) this.auto.think(this, dt); if (this.over || this.landed || this.stage !== i) return 0; if (g.solid && this.fuel[i] > 0 && this.fuel[i] < g.fuel) this.lit = true; this.steer(dt); const open = this.open;
    const burn = this.lit && g.flow > 0 && this.fuel[i] > 0 && open > .001, bf = this.lit && this.boost[i] > 0; this.thrustOn = burn ? open : 0;
    if (burn) dt = Math.min(dt, this.fuel[i] / (g.flow * open)); if (bf) dt = Math.min(dt, this.boost[i] / g.boostFlow);                 // steps end exactly when a tank runs dry
    const used = burn ? g.flow * open : 0, flow = used + (bf ? g.boostFlow : 0), m = this.bal.m, s = this.s, K = this.K || (this.K = [0, 1, 2, 3].map(() => new Float64Array(6))), T = this.T || (this.T = new Float64Array(6)), old = this.old || (this.old = new Float64Array(6)); old.set(s);
    if (this.held) {
      this.rates(s, K[0], m); const r = Math.hypot(s[0], s[1]);
      if (K[0].F > m * P.gravityAt(0)) { this.held = false; this.liftoff = this.t; this.say('go', 'Liftoff'); }
      else { const a = GROUND * dt, c = Math.cos(a), d = Math.sin(a), x = s[0] * c + s[1] * d, y = -s[0] * d + s[1] * c; const H = RE + this.shape.bottom - this.bal.cg; s[0] = x / r * H; s[1] = y / r * H; s[2] = GROUND * s[1]; s[3] = -GROUND * s[0]; s[4] = Math.atan2(y, x); s[5] = -GROUND; }
    }
    if (!this.held) {
      const go = h => { s.set(old);
        this.rates(s, K[0], m); for (let j = 0; j < 6; j++) T[j] = s[j] + .5 * h * K[0][j]; this.rates(T, K[1], m - .5 * h * flow); for (let j = 0; j < 6; j++) T[j] = s[j] + .5 * h * K[1][j]; this.rates(T, K[2], m - .5 * h * flow);
        for (let j = 0; j < 6; j++) T[j] = s[j] + h * K[2][j]; this.rates(T, K[3], m - h * flow); for (let j = 0; j < 6; j++) s[j] += h / 6 * (K[0][j] + 2 * K[1][j] + 2 * K[2][j] + K[3][j]); };
      go(dt);
      if (this.lowest() < 0 && this.t > (this.liftoff ?? 0) + .2) { let lo = 0, hi = dt; for (let k = 0; k < 30; k++) { const c = (lo + hi) / 2; go(c); if (this.lowest() < 0) hi = c; else lo = c; } go(hi); dt = hi; this.touch = true; }   // the moment of touching the ground, by halving, as in Gravity Sim V7
    }
    this.t += dt; if (burn) { this.fuel[i] -= used * dt; if (this.fuel[i] < 1e-6 * g.fuel) this.fuel[i] = 0; } if (bf) { this.boost[i] -= g.boostFlow * dt; if (this.boost[i] < 1e-6 * g.boostFuel) this.boost[i] = 0; }
    if (burn && !this.fuel[i]) this.say('dry', 'Fuel gone');
    if (bf && !this.boost[i]) { this.shed(i, true); this.boost.gone[i] = true; this.say('boosters', 'Boosters empty and dropped'); this.shape = R.shape(this.r, i, false); }
    if (flow || bf) R.balance(this.r, i, this.fuel, this.boost, this.bal); this.watch(dt); if (this.debris.length) this.moveDebris(dt); return dt;
  }
  // Coasting in empty space: gravity only, any length of time
  coast(dt) {
    const s = this.s; let left = dt; if (this.auto) { this.auto.think(this, dt); if (this.lit && this.thrustOn > 0 || this.over) return 0; }
    while (left > 1e-9) { const h = Math.min(left, 20), old = Float64Array.from(s); P.gravityStep(s, h); if (Math.hypot(s[0], s[1]) - RE < RULES.vacuum) { if (h > .05) { s.set(old); const half = h / 2; P.gravityStep(s, half); if (Math.hypot(s[0], s[1]) - RE < RULES.vacuum) { s.set(old); break; } left -= half; this.t += half; continue; } } left -= h; this.t += h; }
    if (this.debris.length) this.moveDebris(dt - left); this.thrustOn = 0; this.steerNow(); this.skin = P.skinStep(this.skin, 0, RULES.skin, dt - left); this.watch(0); return dt - left;
  }
  steerNow() { this.s[4] = Math.atan2(this.s[1], this.s[0]) - this.aim; this.s[5] = -this.now.vt / Math.hypot(this.s[0], this.s[1]); this.gimbal = 0; }
  get canCoast() { return !this.held && this.now.h > RULES.vacuum + 200 && !((this.lit || this.g.solid && this.fuel[this.stage] < this.g.fuel) && !this.empty && this.open > .001) && !this.over; }
  /* Moves on by `time` seconds, choosing steps itself. budget: most small steps to take. */
  advance(time, budget = 4000) {
    let left = time; while (left > 1e-9 && !this.over && !this.landed && budget-- > 0) { if (this.canCoast && time > .2) { const u = this.coast(left); if (u > 0) { left -= u; continue; } } const u = this.step(Math.min(left, this.point ? .5 : this.now.rho < 1e-7 && this.t > 5 ? .05 : .02)); left -= u; if (!u && this.over) break; }
    return time - left;
  }

  watch(dt) {
    const o = this.measure(), sh = this.shape, X = this.max; X.h = Math.max(X.h, o.h); if (!this.held) X.v = Math.max(X.v, o.speed); X.q = Math.max(X.q, o.q); if (!this.held && dt) X.g = Math.max(X.g, o.felt / G0); X.alt = Math.max(X.alt, o.speed);
    if (o.h > SPACE && !this.goals.space) { this.goals.space = true; this.say('space', 'You reached space: 100 km'); }
    if (o.h > ORBIT) { const b = P.orbit(...this.s.subarray(0, 4)); this.orbit = b; if (b.peri > ORBIT && b.e < 1 && !this.goals.orbit) { this.goals.orbit = true; this.say('orbit', 'You are in orbit'); } } else this.orbit = null;
    if (!this.point && o.h > 80e3 && !this.towerOff) this.dropTower();
    if (this.touch) return this.touchdown(); if (this.held || !dt) return;
    if (this.chuteOut && !this.chuteGone) { this.chute = Math.min(1, this.chute + dt / RULES.chuteOpen); if (o.q * this.chute > RULES.chuteRip * this.chuteTough) { this.chuteGone = true; this.chute = 0; this.chuteOut = false; this.say('rip', 'The parachute tore off'); } }
    // Heat at the hottest point, whichever end leads
    const back = o.ua < 0 || sh.pod, pod = back && sh.shield, nose = back ? (pod ? 1.2 * sh.maxW : .5 * sh.width) : sh.tip; if (o.rho > 0) { this.flux = P.heatFlux(o.rho, o.V, Math.max(.02, nose)); this.skin = P.skinStep(this.skin, this.flux, pod ? RULES.podSkin : RULES.skin, dt); } X.T = Math.max(X.T, this.skin); this.hotEnd = back ? 'back' : 'front';
    const care = this.point ? this.care : 1, g = this.g, side = this.boost[this.stage] > 0 && this.lit ? g.boosters.reduce((a, p) => Math.max(a, p.heat), 0) : 0, load = Math.max((this.thrustOn || 0) ** .8 * g.heat, side), press = Math.max((this.thrustOn || 0) * g.press, side && g.boosters.reduce((a, p) => Math.max(a, p.press), 0));
    this.engine += (load - this.engine) * (1 - Math.exp(-dt / RULES.warm)); if (this.engine > RULES.hot * care ** .5 || press > RULES.burst) { this.engineWhy = press > RULES.burst ? 'press' : 'heat'; return this.fail('engine'); }
    if (this.skin > (pod ? RULES.shield * sh.shieldTough ** .25 : back ? RULES.melt : RULES.tip) * care) return this.fail('burn');
    // Strength: side force bends the body like a beam (moment about N L / 8), a tube whose wall is a thousandth of its radius
    const L = sh.len, rr = Math.max(.05, sh.maxW / 2); this.stress = sh.pod ? 0 : Math.abs(o.air) * L * 1000 / (8 * PI * rr ** 3); this.strain = Math.max(this.stress / (RULES.bend * sh.stiff), o.q / (sh.pod ? RULES.podCrush : RULES.crush)) / sh.tough;
    if (this.strain > care * care) return this.fail(this.stress / RULES.bend / sh.stiff > o.q / RULES.crush ? 'bend' : 'crush');
    if (o.speed > 20 && !this.tipped && o.h < 60e3 && o.q > 500 && o.ua < 0 && o.vr > 0 && this.lit) { this.tipped = true; this.say('tip', 'It tipped over'); }
  }
  // The escape tower is dead weight once the air is thin
  dropTower() { this.towerOff = true; for (const g of this.r.stages.slice(this.stage)) { const p = g.parts.find(q => q.t === 'tower'); if (!p) continue; const s = this.s; this.debris.push({ parts: [{ ...p }], mid: p.s + p.len / 2, m: p.kg, A: p.w * p.len, x: s[0], y: s[1], vx: s[2] + 25 * Math.cos(s[4] + .4), vy: s[3] + 25 * Math.sin(s[4] + .4), th: s[4], w: .3, T: this.skin, born: this.t }); g.parts = g.parts.filter(q => q !== p); g.main = g.main.filter(q => q !== p); g.dry -= p.kg; g.top = Math.min(...g.parts.map(q => q.s)); this.refresh(); this.say('tower', 'Escape tower dropped'); } }
  touchdown() {
    const o = this.now; this.touch = false; if (this.lit && !this.empty && this.t < this.liftoff + 30 && Math.abs(o.vr) < 1.5 && Math.abs(o.tilt) < .1 && this.max.h < 60) { this.held = true; return; }   // it sank back onto the pad before it really left
    const hit = Math.hypot(o.vr, o.east), upright = Math.abs(o.tilt) < RULES.tilt; this.hit = hit; const s = this.s; s[5] = 0;
    const soft = this.g.pod || this.shape.legs ? RULES.soft : RULES.softBare; this.softest = soft; if (hit < soft && (upright || this.g.pod)) { this.landed = true; this.lit = false; this.thrustOn = 0; this.goals.land = this.max.h > 1000; this.say('land', 'Landed at ' + Math.round(hit) + ' m/s'); this.cause = 'landed'; } else this.fail('crash');
  }
  fail(cause) {
    const top = this.r.stages[this.r.stages.length - 1];
    if (!this.point && !this.last && (cause === 'bend' || cause === 'crush' || cause === 'engine') && top.pod && top.parts.some(p => p.t === 'tower')) {   // the tower pulls the capsule off and the rest blows up behind it
      this.saved = cause; const kg = this.fuel.slice(this.stage).reduce((a, v) => a + v, 0), s = this.s, was = this.stage; this.lost = { kg, tnt: R.chemical(this.r, this.stage, this.fuel, this.boost) / 4.184e9 }; this.scatter(this.r.stages.length - 1); this.stage = this.r.stages.length - 1; const before = this.bal.cg; this.refresh(); const d = before - this.bal.cg; s[0] += d * Math.cos(s[4]); s[1] += d * Math.sin(s[4]);
      const r = Math.hypot(s[0], s[1]), v = RULES.escape; s[2] += v * (Math.cos(s[4]) + .3 * s[1] / r); s[3] += v * (Math.sin(s[4]) - .3 * s[0] / r); s[5] = -GROUND; this.lit = false; this.thrustOn = 0; this.engine = 0; this.tipped = false; this.dropTower(); this.say('escape', 'The escape tower pulled the crew away!'); if (this.auto) this.auto.phase = 'fall'; this.measure(); return;
    }
    const E = R.chemical(this.r, this.stage, this.fuel, this.boost), o = this.now, kin = .5 * this.bal.m * o.speed ** 2; this.over = cause; this.cause = cause; this.chemical = E; this.energy = E + (cause === 'crash' ? kin : 0); this.tnt = this.energy / 4.184e9; this.lit = false;
    this.wreck = { tilt: o.tilt, along: o.along, angle: Math.abs(Math.atan2(o.un, o.ua)), q: o.q, h: o.h, v: o.speed, fuel: this.fuel[this.stage] / Math.max(1, this.g.fuel), stage: this.stage, skin: this.skin }; this.say('boom', '');
    if (!this.point) this.scatter();
  }
  // After a break-up every part flies on by itself
  scatter(to = this.r.stages.length) { const s = this.s, c = Math.cos(s[4]), d = Math.sin(s[4]), kick = Math.min(120, 8 + 25 * ((this.chemical || 0) / this.bal.m / 1e6) ** .5); let k = 1; for (const g of this.r.stages.slice(this.stage, to)) for (const p of g.parts) { if (p.t === 'booster' && this.boost.gone[this.r.stages.indexOf(g)]) continue; const mid = p.chord ? p.base - p.chord / 2 : p.s + (p.len || 1) / 2, a = (k = (k * 16807) % 2147483647) / 2147483647 * 6.283, q = kick * (.4 + .6 * Math.abs(Math.sin(a * 7))); this.debris.push({ parts: [p], bit: true, mid, m: Math.max(20, p.kg || p.dry || 20), A: Math.max(.2, p.w * (p.len || 1)), x: s[0] + (this.bal.cg - mid) * c, y: s[1] + (this.bal.cg - mid) * d, vx: s[2] + q * Math.cos(a), vy: s[3] + q * Math.sin(a), th: s[4], w: 3 * Math.sin(a * 3), T: this.skin, born: this.t }); } }
  moveDebris(dt) {
    const n = Math.max(1, Math.min(6, Math.ceil(dt / .25))), h = dt / n, a = {}; for (const d of this.debris) { if (d.down) continue; for (let i = 0; i < n && !d.down; i++) {
      const r = Math.hypot(d.x, d.y), k = -MU / r ** 3; P.air(r - RE, a); const wx = d.vx - GROUND * d.y, wy = d.vy + GROUND * d.x, V = Math.hypot(wx, wy), c = .5 * a.rho * V * d.A / d.m, f = 1 / (1 + c * h);
      d.vx = (d.vx - wx) + wx * f + k * d.x * h; d.vy = (d.vy - wy) + wy * f + k * d.y * h; d.x += d.vx * h; d.y += d.vy * h; d.th += d.w * h; d.T = P.skinStep(d.T, P.heatFlux(a.rho, V, 1), RULES.skin, h); if (d.T > 1500) d.burnt = Math.min(1, (d.burnt || 0) + h / 12);
      const q = Math.hypot(d.x, d.y); if (q < RE) { d.down = this.t; d.x *= RE / q; d.y *= RE / q; d.speed = V; } } if (d.down) { d.vx = GROUND * d.y; d.vy = -GROUND * d.x; } }
    for (const d of this.debris) if (d.down) { const a = GROUND * dt, c = Math.cos(a), e = Math.sin(a), x = d.x * c + d.y * e; d.y = -d.x * e + d.y * c; d.x = x; }
  }
}

// ---------- autopilot ----------
/* Climbs straight up, leans over once, then lets gravity turn the rocket so the air always meets it nose first. When the air is thin it
   steers by the linear tangent law (the vacuum answer behind NASA's guidance) and re-solves the two numbers in it every few seconds. */
class Autopilot {
  constructor(o = {}) { this.mode = o.mode || 'orbit'; this.kick = o.kick ?? .05; this.target = o.target ?? 200e3; this.phase = 'up'; this.next = 0; this.A = null; this.saved = o; }
  think(f, dt) {
    const o = f.now, g = f.g; if (f.held) { f.aim = 0; return; }
    if (this.phase === 'home' || this.phase === 'fall') return this.home(f);
    if (this.mode === 'hop' && this.phase !== 'up') return this.land(f);
    if (this.mode === 'hop' && (o.h + (o.vr > 0 ? o.vr * o.vr / 2 / P.gravityAt(o.h + 3e4) : 0) > this.target || f.empty)) { this.phase = 'drop'; f.throttle = 0; f.lit = false; return; }
    if (this.phase === 'done') { f.throttle = 0; f.aim = PI / 2; return; }
    if (f.empty) { if (this.mode === 'up' && f.r.stages.slice(f.stage + 1).every(q => q.retro || !q.flow)) { this.phase = 'fall'; return; } if (!f.last && !f.r.stages[f.stage + 1].retro && f.drop()) { this.next = 0; return; } this.phase = o.h > 100e3 && f.orbit && f.orbit.peri > ORBIT ? 'done' : 'fall'; return; }
    if (!f.lit) f.lit = true;
    const F = o.F, m = f.bal.m; let top = 1; if (o.q > 25e3) top = clamp(1 - (o.q - 25e3) / 15e3, .35, 1); const cap = (f.r.crew ? 4.5 : 6) * G0; if (F / m > cap) top = Math.min(top, f.throttle * cap / (F / m)); f.throttle = clamp(top, .3, 1);
    if (this.phase === 'up') { f.aim = 0; if (this.mode !== 'hop' && o.vr > 45 && o.h > 150) this.phase = 'lean'; }
    else if (this.phase === 'lean') { f.aim = Math.min(this.kick, f.aim + .02 * dt); if (f.aim >= this.kick && o.along >= this.kick) this.phase = 'turn'; if (o.h > 30e3) this.phase = 'turn'; }
    else if (this.phase === 'turn') { f.aim = clamp(o.along, 0, 1.5); if (this.mode === 'orbit' && o.q < 900 && o.h > 30e3) { this.phase = 'space'; this.next = 0; } }
    else if (this.phase === 'space') {
      const rt = RE + this.target, vc = Math.sqrt(MU / rt);
      if (f.t >= this.next) { const sol = solve(f, rt, this.A, f.point ? 3 : 6); if (sol) { this.A = [sol[0], sol[1]]; this.t0 = f.t; this.left = sol[2]; } else if (!this.A) this.A = null; this.next = f.t + (this.left < 20 ? 1 : f.point ? 8 : 4); }
      let p; if (this.A) p = Math.atan(this.A[0] - this.A[1] * (f.t - this.t0)); else { const need = MU / RE ** 2 - o.vt * o.vt / rt + clamp((this.target - o.h) / 100 - o.vr, -60, 60) * .05; p = Math.asin(clamp(need / Math.max(.1, F / m), -.5, .95)); }
      f.aim = clamp(PI / 2 - p, 0, 1.9);
      const E = (o.vr ** 2 + o.vt ** 2) / 2 - MU / (o.h + RE), Ec = -MU / (2 * rt), a = F / m, gap = (Ec - E) / Math.max(1, o.vt); if (gap < a * .5 && a > 0) f.throttle = clamp(gap / (a * .5), .05, 1);
      const b = f.orbit; if (gap < .3 || o.vt > vc + 60 || b && b.peri > this.target - 6e3) { f.throttle = 0; f.lit = false; this.phase = 'done'; }
    }
  }
  // Back down on its engine: fall tail first, then brake as late as is safe, so that speed and height run out together
  land(f) {
    const o = f.now, m = f.bal.m, g = P.gravityAt(o.h), full = P.thrustAt(f.g.vac, f.g.exit, f.airNow.p || 0) / m, h = Math.max(.5, f.lowest()), v = Math.hypot(o.vr, o.east), room = Math.max(.1, full - g);
    if (o.vr > 0 && !this.brake) { f.aim = 0; f.lit = false; f.throttle = 0; return; }
    const need = Math.max(0, v * v - 4) / (2 * h); if (!this.brake && need > .72 * room) this.brake = true; else if (this.brake && h > 1500 && need < .4 * room) this.brake = false;
    if (!this.brake || f.empty) { f.lit = false; f.throttle = 0; f.aim = o.speed > 60 ? Math.atan2(o.east, o.vr) - PI : 0; return; }
    const slow = v < 3.5 || o.vr > -1; f.lit = true; f.aim = slow ? clamp(-o.east * .04, -.12, .12) : clamp(Math.atan2(-o.east * 1.6, -o.vr), -.35, .35); const up = slow ? g + (-2 - o.vr) * 1.5 : g + need; f.throttle = clamp(up / Math.max(.1, full), 0, 1); if (o.vr > .5 && h < 400) f.throttle = clamp(.8 * g / full, 0, 1);
  }
  // Coming down: brake if in orbit, keep only the top stage, blunt end first, then the parachute
  home(f) {
    const o = f.now, b = f.orbit;
    if (this.phase === 'home') { f.aim = Math.atan2(o.vt, o.vr) - PI; if (b && b.peri > 45e3) { let e = f.tiltOf(f.s[4]) - f.aim; e = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))); if (f.empty && !f.last) { f.drop(); return; } if (f.empty) { this.phase = 'fall'; f.lit = false; return; } f.lit = e < .05; f.throttle = clamp((b.peri - 40e3) / 1e5 + .1, .1, 1) * (f.lit ? 1 : 0); return; } f.throttle = 0; f.lit = false; this.phase = 'fall'; }
    f.lit = false; f.throttle = 0; f.aim = f.r.stages[f.r.stages.length - 1].pod || o.vr < 0 ? Math.atan2(o.east, o.vr) - PI : Math.atan2(o.east, o.vr);
    if (!f.last && (o.h > 70e3 || o.vr < 0 || o.q < 500)) { f.drop(); return; } f.lit = false;
    if (f.canChute && o.vr < 0 && o.h < 6000 && o.q < 9000) f.openChute();
  }
}
/* Two unknowns, the starting slope and how fast it falls, so that the burn ends at the wanted height flying level. Newton, on a quick
   airless look ahead through every stage still to burn. Gives [slope, change per second, seconds left], or null when the fuel runs out first. */
const look = [0, 0, 0, 0];
function ahead(f, A, B, rt, n = 70) {
  let r = Math.hypot(f.s[0], f.s[1]), vr = f.now.vr, vt = f.now.vt, t = 0; const vc2 = MU / rt, st = f.r.stages; let i = f.stage, fuel = f.fuel[i], m = f.bal.m;
  const Ec = -MU / (2 * rt); for (;;) {
    const g = st[i]; if (!(g.flow > 0 && fuel > 0) || g.retro || g.vac / m < .3) { m -= g.dry + (fuel > 0 ? fuel : 0); i++; if (i >= st.length || st[i].retro) { look[0] = r; look[1] = vr; look[2] = t; look[3] = vt; return false; } fuel = f.fuel[i]; continue; }
    const T = fuel / g.flow, k = Math.max(4, Math.ceil(n * Math.min(1, T / 300))), h = T / k; let j = 0;
    for (; j < k; j++) {
      const a = Math.min(g.vac / m, 60), E = (vr * vr + vt * vt) / 2 - MU / r, dE = a * vt; let hh = h, end = false; if (E + dE * h * 1.02 >= Ec) { hh = Math.max(0, (Ec - E) / dE); if (hh < h) end = true; hh = Math.min(hh, h); }
      const am = Math.min(g.vac / (m - g.flow * hh / 2), 60), tan = A - B * (t + hh / 2), c = 1 / Math.sqrt(1 + tan * tan), s = tan * c, ar = am * s - MU / (r * r) + vt * vt / r, at = am * c - vr * vt / r, vm = vr + ar * hh / 2, tm = vt + at * hh / 2, rm = r + vr * hh / 2;
      vr += hh * (am * s - MU / (rm * rm) + tm * tm / rm); vt += hh * (am * c - vm * tm / rm); r += hh * vm; m -= g.flow * hh; t += hh; if (end) { look[0] = r; look[1] = vr; look[2] = t; look[3] = vt; return true; } if (r < RE) { look[0] = r; look[1] = vr; look[2] = t; look[3] = vt; return false; }
    }
    fuel = 0;
  }
}
function solve(f, rt, was, tries) {
  let A = was ? was[0] : .5, B = was ? was[1] : .0015; if (was && f.auto?.t0 != null) A -= B * (f.t - f.auto.t0); let ok = false;
  for (let k = 0; k < tries + (was ? 0 : 8); k++) {
    ok = ahead(f, A, B, rt); const y0 = look[0] - rt, y1 = look[1], T = look[2]; if (ok && T < 12 && was) return [A, B, T]; const dA = 1e-3, dB = 1e-3 / Math.max(20, T);
    if (ok && Math.abs(y0) < 300 && Math.abs(y1) < 2) return [A, B, T]; const e = v => v; ahead(f, A + dA, B, rt); const a0 = (look[0] - rt - y0) / dA, a1 = (look[1] - y1) / dA; ahead(f, A, B + dB, rt); const b0 = (look[0] - rt - y0) / dB, b1 = (look[1] - y1) / dB, D = a0 * b1 - a1 * b0; if (!D || !isFinite(D)) return null;
    A += clamp((-y0 * b1 + y1 * b0) / D, -.4, .4); B += clamp((-y1 * a0 + y0 * a1) / D, -.004, .004); if (Math.abs(A) > 6 || !isFinite(B)) return null;
  }
  ok = ahead(f, A, B, rt); return ok && Math.abs(look[0] - rt) < 30e3 ? [A, B, look[2]] : null;
}

/* Tries the whole flight many times before launch, with a simpler rocket that always points where it should, and keeps the best lean.
   Returns what this rocket can do: { mode, kick, reach, orbit, spare }. */
function plan(list, o = {}) {
  const r = list.stages ? list : R.build(list), dv = R.deltaV(r), out = { dv, mode: 'up', kick: .03, apo: 0, spare: 0, orbit: false }; if (!(dv.thrust > 0)) { out.verdict = 'stuck'; return out; }
  const fly = (mode, kick, end = 1500) => { const f = new Flight(r, { point: true, care: .9, auto: new Autopilot({ mode, kick, target: o.target }) }); f.launch(); let n = 0; while (!f.over && !f.landed && f.t < end && (f.auto.phase !== 'done' || f.g.solid && f.fuel[f.stage] > 0) && (f.auto.phase !== 'fall') && n++ < (mode === 'hop' ? 12000 : 6000)) if (!f.step(mode === 'hop' && f.now.vr < 0 && f.now.h < 2e4 ? .05 : .5) && f.over) break; return f; };
  const score = f => { const b = P.orbit(...f.s.subarray(0, 4)); if (f.over || f.landed) return -1e9 + f.max.h; if (b.peri > ORBIT && b.e < 1) return 1e6 + f.fuel.slice(f.stage).reduce((a, v, i) => a + (f.r.stages[f.stage + i].retro ? 0 : v), 0) / f.bal.m * 1e4 + (f.r.stages.length - f.stage) * 1e5; return b.peri / 1e3; };
  if (r.legs && !r.chutes.length && r.stages.length === 1 && dv.ratio > 1.15 && !r.stages[0].solid) {       // legs and no parachute: go up and come back on the engine
    for (const goal of [112e3, 60e3, 30e3, 12e3, 4e3]) { const f = (() => { const q = new Flight(r, { point: true, care: .9, auto: new Autopilot({ mode: 'hop', target: goal * 1.02 }) }); q.launch(); let n = 0; while (!q.over && !q.landed && q.t < 1200 && n++ < 20000) { if (!q.step(q.now.vr < 0 && q.now.h < 3e4 ? .05 : .5) && q.over) break; } return q; })(); if (f.landed && f.fuel[0] > .015 * r.stages[0].fuel) return Object.assign(out, { mode: 'hop', target: goal * 1.02, kick: 0, apo: f.max.h, verdict: 'hop', left: f.fuel[0] }); }
  }
  if (dv.total > 7500) {
    let best = null; const tryK = k => { if (k > .22) return; const f = fly('orbit', k), s = score(f); if (!best || s > best.s) best = { s, k, f }; return s; };
    for (const k of [.015, .03, .05, .075, .11, .16, .24]) tryK(k); let w = .3; for (let j = 0; j < 3; j++) { const k = best.k; tryK(k * (1 - w)); tryK(k * (1 + w)); w *= .5; }
    if (best.s >= 1e6) { const f = best.f, left = f.fuel.slice(f.stage).reduce((a, v, i) => a + v, 0); let m = f.bal.m, spare = 0; for (let i = f.stage; i < r.stages.length; i++) { const g = r.stages[i]; if (g.flow && !g.retro && f.fuel[i] > 0) spare += g.vac / g.flow * Math.log(m / (m - f.fuel[i])); m -= f.fuel[i] + g.dry; } return Object.assign(out, { mode: 'orbit', kick: best.k, orbit: true, spare, apo: f.now.h, time: f.t, verdict: 'orbit' }); }
  }
  const f = fly('up', .02), b = P.orbit(...f.s.subarray(0, 4)); out.apo = Math.max(f.max.h, f.over || f.landed ? 0 : b.apo); out.kick = .02; out.fail = f.over; out.verdict = f.held ? 'stuck' : out.apo > SPACE ? 'space' : f.over ? 'breaks' : 'low'; return out;
}
const api = { Flight, Autopilot, plan, RULES, GROUND, SPACE, ORBIT, ahead, solve };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RocketFlight = api;
})(typeof self !== 'undefined' ? self : this);
