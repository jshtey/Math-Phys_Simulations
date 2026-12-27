/* Trick keys. You choose the trick; the skier crouches, springs at the lip, and folds or opens up in the air so the turn is done at the landing. No drawing. Global Tricks, or require() in Node.
   LAW       In the air the angular momentum stays what the takeoff gave. Folding up turns the body faster, opening up slows it (skier.js). The time in the air comes from free fall over the ground ahead.
   FIT       How hard a skier can throw a spin or a flip (skier.js: WIND, FLIP). SKILL: judging the time in the air and folding to match. In Easy the skier leaves out what the jump is too small for; in Real life they try it anyway. */
(function (root) {
'use strict';
const { PI, abs, min, max, sign, round, hypot } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, G = 9.81, LIMIT = { spin: 15, flip: 30 }, BODY = { spin: [3.2, 1.9], flip: [11, 4.6] }, SPARE = 0.1, LATE = 0.4, UP = 1.6;   // UP: m/s that springing up adds, as skier.js gives it
class Tricks {
  constructor() { this.clear(); }
  clear() { this.plan = this.on = this.last = null; this.note = ''; }
  /** kind: left, right (each press adds half a turn, two for the first), back, front, grab */
  ask(kind) { const p = this.plan = this.plan || { spin: 0, flip: 0, grab: 0, t: 0 }; if (kind === 'left' || kind === 'right') { const s = kind === 'left' ? -1 : 1; p.spin = sign(p.spin) === s ? clamp(p.spin + s, -6, 6) : 2 * s; } else if (kind === 'back' || kind === 'front') { const s = kind === 'back' ? 1 : -1; p.flip = sign(p.flip) === s ? clamp(p.flip + s, -2, 2) : s; } else p.grab = p.grab ? 0 : 1; p.t = 0; if (!p.spin && !p.flip && !p.grab) this.plan = null; return this.name(p); }
  name(p = this.plan) { if (!p) return ''; const f = p.flip ? (abs(p.flip) > 1 ? 'Double ' : '') + (p.flip > 0 ? 'backflip' : 'front flip') : '', s = p.spin ? (p.spin < 0 ? 'left ' : 'right ') + abs(p.spin) * 180 : '', a = [f, s, p.grab ? 'grab' : ''].filter(Boolean).join(' + '); return a && a[0].toUpperCase() + a.slice(1); }
  /** Seconds until the ground, in free fall. up: speed the spring adds; lip: meters to the takeoff edge, where the flight will begin */
  static time(s, up = 0, lip = 0) { const g = s.world.ground; let x = s.x, y = s.y, z = s.z, vy = s.vy + up, t = 0; if (lip > 0) { const v = hypot(s.vx, s.vz) || 1, a = s.vx / v, b = s.vz / v, d = max(0, lip - 0.2); x += a * d; z += b * d; y = g(x, z) + 1; vy = v * (g(x, z) - g(x - a * 2, z - b * 2)) / 2 + up; } const h = 0.02; while (t < 5) { t += h; vy -= G * h; x += s.vx * h; z += s.vz * h; y += vy * h; if (vy < 0 && y - g(x, z) < 0.95) break; } return t; }
  /** What is left of a wish in T seconds of air */
  static fits(p, T) { const go = max(0.1, T - SPARE), fastest = k => 0.95 * LIMIT[k] / BODY[k][1] * go, q = { ...p }; while (abs(q.flip) * 2 * PI > fastest('flip')) q.flip -= sign(q.flip); while (abs(q.spin) * PI > fastest('spin')) q.spin -= sign(q.spin); return q; }
  /** Momentum so the turn is done in T seconds with the body half folded, or as much as the skier has. done: turned so far (rad) */
  static push(p, T, done = { spin: 0, flip: 0 }, help = 1) { const go = max(0.25, T - SPARE), I = (k, f) => BODY[k][0] + (BODY[k][1] - BODY[k][0]) * f, one = (k, a, f) => clamp(a / go * I(k, f), -LIMIT[k] * help, LIMIT[k] * help), toF = p.flip * 2 * PI - done.flip, flip = p.flip ? one('flip', toF, 0.55) : 0, f = flip ? clamp((BODY.flip[0] - abs(flip) * go / max(0.1, abs(toF))) / (BODY.flip[0] - BODY.flip[1]), 0, 1) : 0.55; return { flip, spin: p.spin ? one('spin', p.spin * PI - done.spin, f) : 0 }; }   // both turns share one fold
  /** A trick asked for in the air: '' if it goes, or why it doesn't. A real skier pushes off the snow, so in Real life a press counts only up to LATE seconds after the takeoff (SIMPLE: it is taken as part of that push). HELP, a game rule and no physics: in Easy it counts later too, and is up to 1.6 times as strong. */
  throwIn(kind, s) {
    const T = Tricks.time(s), o = { ...(this.on || { spin: 0, flip: 0, grab: 0, t: 0 }) }, help = s.easy ? 1.6 : 1, fast = (k, a) => abs(a) <= 0.95 * help * LIMIT[k] / BODY[k][1] * (T - SPARE); if (kind === 'grab') { o.grab = 1; this.last = this.on = o; return ''; } if (!s.easy && s.air > LATE) return 'Too late: push as you leave the snow';
    const sg = kind === 'left' || kind === 'front' ? -1 : 1, k = kind === 'left' || kind === 'right' ? 'spin' : 'flip'; if (o[k] * sg < 0) return ''; const now = k === 'spin' ? s.turned : s.flip, one = k === 'spin' ? PI : 2 * PI;
    let g = k === 'spin' && !o.spin ? 2 : 1; if (g === 2 && !fast(k, sg * 2 * one - now)) g = 1; const to = o[k] + sg * g; if (!fast(k, to * one - now) && (s.easy || o[k])) return 'Not enough air left'; o[k] = to; const m = Tricks.push(o, T, { spin: s.turned, flip: s.flip }, help); if (o.spin) s.yawL = m.spin; if (o.flip) s.flipL = m.flip; s.wound = 1; this.last = this.on = o; return '';
  }
  /** A spin or flip thrown by hand (Space with a turn or a flip): the skier also times that one */
  adopt(s) { const T = Tricks.time(s) - 0.06, turns = (L, k, one, now) => { if (abs(L) < 3) return 0; const lo = now + L / BODY[k][0] * T, hi = now + L / BODY[k][1] * T, mid = (lo + hi) / 2 / one; return sign(L) * max(1, round(abs(mid)) * one > abs(hi) ? round(abs(mid)) - 1 : round(abs(mid))); }, spin = turns(s.yawL, 'spin', PI, s.turned), flip = turns(s.flipL, 'flip', 2 * PI, s.flip); if (spin || flip) this.last = this.on = { spin, flip, grab: 0, t: 0 }; }
  /** Once a frame, before s.step(). lip: meters to the takeoff edge or null. Sets s.input and calls s.jump(). Returns true while it is steering. */
  step(s, lip, dt) {
    const I = s.input; if (s.down) { this.clear(); return false; }
    if (s.air > 0.03 && this.on) { const o = this.on; if (o.wipe) { this.plan = null; o.wipe = 0; } o.t += dt; let T = Tricks.time(s); if (s.wall) T = max(T, 2 * s.vy / G); const left = max(0.05, T - 0.06), fold = (k, now, goal, L) => { const r = (goal - now) / left; if (!L) return null; if (r * L <= 0) return 0; return clamp((BODY[k][0] - L / r) / (BODY[k][0] - BODY[k][1]), 0, 1); };
      const f = o.flip ? fold('flip', s.flip, o.flip * 2 * PI, s.flipL) : null, y = o.spin ? fold('spin', s.turned, o.spin * PI, s.yawL) : null; I.tuck = f !== null ? f : y !== null ? y : o.grab && T > 0.45 ? 1 : 0; if (o.grab && (f !== null || y !== null) && T > 0.7) I.tuck = max(I.tuck, 0.75); I.crouch = I.turn = I.flip = I.brake = 0; I.push = 0; return true; }
    if (this.on && !s.air && s.hop <= 0) this.on = null; const p = this.plan; if (!p || s.air) return false; const pipe = s.on && s.on.pipe;
    if (pipe) { if (s.vy > 1.5 && s.on.steep) { const T = 2 * s.vy / G + 0.1, w = { ...p, spin: 2 * Math.trunc(p.spin / 2) }, q = s.easy ? Tricks.fits(w, T) : w; if (s.easy ? !(q.spin || q.flip) && (p.spin || p.flip) : 0) this.note = 'Not enough air for that here'; s.toss = Tricks.push(q, T); this.last = this.on = { ...q, t: 0, wipe: 1 }; } else s.toss = this.on = null; return false; } if (s.toss) s.toss = null;   /* in the halfpipe the lip itself throws you; only whole spins, because the wall already turns you */
    p.t += dt; const v = max(1, s.speed), wait = lip !== null; if (wait && lip > 0.95 * v) return false; if (s.hop > 0) return true;
    I.turn = I.tuck = I.brake = I.push = I.flip = 0; I.crouch = 1; if (s.squat < (wait ? 0.3 : 0.95) || wait && lip > 0.13 * v) return true;
    const T = Tricks.time(s, UP, lip || 0), easy = s.easy, q = easy ? Tricks.fits(p, T) : { ...p }; this.note = q.spin !== p.spin || q.flip !== p.flip ? 'Not enough air for that here' : ''; I.crouch = 0; s.jump(Tricks.push(q, T)); this.last = this.on = { ...q, t: 0 }; this.plan = null; return true;
  }
}
if (typeof module === 'object' && module.exports) module.exports = Tricks; else root.Tricks = Tricks;
})(typeof self !== 'undefined' ? self : this);
