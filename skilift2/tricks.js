/* Trick keys. You choose the trick; the skier crouches, springs at the lip, and folds or opens up in the air so the turn is done at the landing. No drawing. Global Tricks, or require() in Node.
   LAW       In the air the angular momentum stays what the takeoff gave. Folding up turns the body faster, opening up slows it (skier.js). The time in the air comes from free fall over the ground ahead.
   FIT       How hard a skier can throw a spin or a flip (skier.js: WIND, FLIP). SKILL: judging the time in the air and folding to match. In Easy the skier leaves out what the jump is too small for; in Real life they try it anyway. */
(function (root) {
'use strict';
const { PI, abs, min, max, sign, round, hypot } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, G = 9.81, LIMIT = { spin: 15, flip: 30 }, BODY = { spin: [3.2, 1.9], flip: [11, 4.6] }, SPARE = 0.1, UP = 1.6;   // UP: m/s that springing up adds, as skier.js gives it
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
  /** Momentum so the turn is done in T seconds with the body half folded, or as much as the skier has */
  static push(p, T) { const go = max(0.25, T - SPARE), I = (k, f) => BODY[k][0] + (BODY[k][1] - BODY[k][0]) * f, one = (k, a, f) => clamp(a / go * I(k, f), -LIMIT[k], LIMIT[k]), flip = one('flip', p.flip * 2 * PI, 0.55), f = flip ? clamp((BODY.flip[0] - abs(flip) * go / (abs(p.flip) * 2 * PI)) / (BODY.flip[0] - BODY.flip[1]), 0, 1) : 0.55; return { flip, spin: one('spin', p.spin * PI, f) }; }   // both turns share one fold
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
