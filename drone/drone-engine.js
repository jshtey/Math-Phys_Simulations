/* Drone engine V1: one drone that any sim can load. No drawing in here. SI units: meters, seconds, kilograms.
   Global DroneEngine, or require() in Node.

     const d = new DroneEngine({ world: { ground: (x, z) => 0, gravity: 9.80665, air: 1.225 } });
     d.input.move = 1; d.step(1 / 60); d.where.sub(thing) ...

   Axes: x east, y up, z south, as in Mountain Simulator V2 and Mount Baker drone.

   EASY MODE  a camera: you go where you look, at the speed on the dial. No forces. The feel is that of those two drones.
   REAL MODE  a rigid body with four rotors.
     LAWS        Newton's second law, Euler's equations for spin, gravity as the sim gives it, thrust and torque as density x rotor speed squared,
                 drag as density x speed squared, all against the moving air. Battery: energy used = power x time, Ohm's law inside the cells.
     FITS        the drone's numbers (see RACER), each from a published measurement; the battery's voltage curve.
     SIMPLIFIED  the rotor's loss of thrust in moving air is a straight line in speed; no ground effect, no rotor wash, no bent blades;
                 landing and hitting things just stop you. The autopilot is a design of this file, not a law.                                    */
(function (root) {
'use strict';
const { abs, min, max, sqrt, sin, cos, hypot, exp, log, atan2, PI } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const len = a => hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const turnAbout = (a, n, t) => { const c = cos(t), s = sin(t), k = dot(a, n) * (1 - c), x = cross(n, a); return [a[0] * c + x[0] * s + n[0] * k, a[1] * c + x[1] * s + n[1] * k, a[2] * c + x[2] * s + n[2] * k]; };

// ---------- constants ----------
const C = 299792458, AU = 149597870700, LY = 9460730472580800, PC = AU * 648000 / PI;      // m/s and m, exact by definition
const RHO0 = 1.225;                                                                        // kg/m^3, sea level of the 1976 standard
const SPEEDS = {                                                                           // m/s, records and landmarks
  quadcopter: 657.59 / 3.6,                                                                // Guinness, Peregreen V4, Dec 2025
  probe: 192220,                                                                           // Guinness, Parker Solar Probe, Dec 24, 2024
  light: C
};

// ---------- places that stay exact at any size ----------
/* A plain number holds about 16 digits, so 10 light-years away it moves in steps of 16 m, and the view shakes.
   A Place keeps two numbers for each axis, the second holding what the first rounds off (Dekker 1971, Knuth's two-sum): about 32 digits. */
class Place {
  constructor(x = 0, y = 0, z = 0) { this.hi = [x, y, z]; this.lo = [0, 0, 0]; }
  static from(o) { const p = new Place(); if (o instanceof Place || (o && o.hi)) { p.hi = [...o.hi]; p.lo = [...o.lo]; } else if (o) p.hi = [o[0], o[1], o[2]]; return p; }
  clone() { return Place.from(this); }
  add(v, k = 1) { for (let i = 0; i < 3; i++) { const a = this.hi[i], b = v[i] * k, s = a + b, t = s - a, l = this.lo[i] + ((a - (s - t)) + (b - t)); this.hi[i] = s + l; this.lo[i] = l - (this.hi[i] - s); } return this; }
  /* this minus another place, as plain meters: exact however far both are from the origin. Use it for everything you draw. */
  sub(o) { const h = o.hi || o, l = o.lo || [0, 0, 0], out = [0, 0, 0]; for (let i = 0; i < 3; i++) { const a = this.hi[i], b = -h[i], s = a + b, t = s - a; out[i] = s + ((a - (s - t)) + (b - t) + (this.lo[i] - l[i])); } return out; }
  distance(o) { return len(this.sub(o)); }
  /* Where it is inside a repeating box of side s, 0 to s: for specks and grids that repeat */
  mod(s) { return this.hi.map((h, i) => { const r = ((h % s) + (this.lo[i] % s)) % s; return r < 0 ? r + s : r; }); }
  get xyz() { return [this.hi[0] + this.lo[0], this.hi[1] + this.lo[1], this.hi[2] + this.lo[2]]; }
}

// ---------- the drone ----------
/* The research quadcopter of the University of Zurich's robotics group: 0.75 kg, 5.1 inch propellers, 4-cell battery.
   [1] Sun, Romero, Foehn, Kaufmann, Scaramuzza, arXiv:2109.01365, Table II and equations 1 to 9; flown at up to 20 m/s
   [2] Foehn et al., Agilicious, arXiv:2307.06100    [3] Bauersfeld and Scaramuzza, arXiv:2109.04741                                             */
const RACER = {
  name: 'Zurich research quadcopter',
  mass: 0.75,                          // kg [1]
  arm: 0.14, angle: 56 * PI / 180,     // m, and the angle of the arms from the front [1]
  inertia: [2.1e-3, 4.3e-3, 2.5e-3],   // kg m^2 to pitch, yaw and roll [1]
  ct: 1.51e-6, cq: 2.37e-8,            // N and N m for (rad/s)^2 [1]. The paper gives no air density: sea level is assumed here.
  maxThrust: 8.5,                      // N for each rotor [1]
  spinUp: 0.0391,                      // s, how slowly a motor follows its command [2]
  rotor: 5.1 * 0.0254 / 2,             // m, propeller radius [2]
  drag: [0.28, 0.42, 0.26],            // kg/s sideways, up and down, forward: the rotors' drag, linear in speed [1]
  lift: 0.01, liftTo: 20,              // kg/m, extra lift from flying sideways [1]; held at its 20 m/s value above that, the fastest [1] flew
  area: 0.02, cd: 1,                   // m^2 [3, figure 1]; the drag coefficient of the body is not published: 1, a blunt box, is a CHOICE
  merit: 0.6, motor: 0.75,             // propeller and motor efficiency [3]
  cells: 4, capacity: 1.8,             // cells in series, amp-hours [2, 3]
  empty: 3.5,                          // V a cell, where [3] calls the battery empty
  cell: { a: [4.2, -0.1102178, 0.0103368, -4.3778e-4], b: [0.0015778, -7.7608e-5, 0.0069498], rMin: 0.0045, k: 0.00104846, tau: 3.3 }   // [3, table I]
};
/* How the autopilot flies. The two attitude gains are those of [1], table I (their 150 acts on half the angle). The rest were chosen here. */
const PILOT = { angle: 75, rate: 20, yaw: 4, yawRate: 8, speed: 2.5, settle: 1, hold: 0.9, climb: 5, tilt: 35 * PI / 180, headroom: 0.9 };

const NONE = { ground: null, height: null, solid: null, up: null, gravity: 0, air: 0, wind: null };
// Where each number sits in the state that is moved through time
const D = 0, V = 3, Q = 6, W = 10, N = 13, I = 17, EN = 20, UC = 21, WORK = 22, SIZE = 23;

class DroneEngine {
  constructor(o = {}) {
    this.spec = Object.assign({}, RACER, o.drone); this.pilot = Object.assign({}, PILOT, o.pilot); this.world = Object.assign({}, NONE, o.world);
    this.where = Place.from(o.at); this.time = 0; this.mode = 'easy';
    this.size = o.size || 1.7;                         // m: you, in easy mode. Sets how close you can get to things.
    this.stops = o.stops || [[0, 0], [.08, 2], [.3, 30], [.52, SPEEDS.quadcopter], [.68, 340.3], [1, 5000]];     // the dial: [turn, m/s], even steps multiply the speed
    this.realTop = o.realTop || 50;                    // m/s at the end of the dial in real mode
    this.maxStep = o.maxStep || 0.002;                 // s, as in [1]
    this.cruise = 0; this.creep = 0;                                                         // cruise: speed the real drone keeps with no key held, -1 to 1 times realTop. creep: see nudge
    this.dial = 0; this.pitch = 0; this.F = [0, 0, -1]; this.speed = 0;                      // F: the level direction you face
    this.input = { turn: 0, look: 0, climb: 0, forward: 0, side: 0 };                        // each -1 to 1
    this.used = this.input; this.held = null;                                                // used: the input that counts. held: controls that were on when it was told to stop
    this.assist = 'hold'; this.motors = true; this.raw = null;                               // assist: 'hold' stays put, 'drift' only holds its tilt. raw: four rotor speeds, no autopilot
    this.velocity = [0, 0, 0]; this.trip = null; this.hit = null; this.landed = false; this.anchor = null;
    const s = this.spec, x = s.arm * sin(s.angle), z = s.arm * cos(s.angle);
    this.rotors = [[x, -z, 1], [-x, -z, -1], [-x, z, 1], [x, z, -1]];                        // right, back, which way it pushes the body round
    this.hoverSpin = sqrt(s.mass * 9.80665 / 4 / s.ct); this.maxSpin = sqrt(s.maxThrust / s.ct); this.span = 2 * (s.arm + s.rotor);
    this.y = new Float64Array(SIZE); this.y[Q] = 1; this.k = [0, 1, 2, 3].map(() => new Float64Array(SIZE)); this.tmp = new Float64Array(SIZE); this.level();
  }

  // ---------- what the sim plugs in, each with a fallback ----------
  static get(f, args, none) { const v = typeof f === 'function' ? f(...args) : f; return v === null || v === undefined ? none : v; }
  at(d) { const P = d ? this.where.clone().add(d) : this.where; return [P.xyz, this.time, P, this.body]; }
  get body() { return this.mode === 'real' ? this.span : this.size; }       // m, how big you are now
  up(a = this.at()) { return this.world.up ? unit(this.world.up(...a)) : [0, 1, 0]; }
  gravity(a = this.at()) { const g = DroneEngine.get(this.world.gravity, a, 0); return typeof g === 'number' ? (g ? this.up(a).map(u => -u * g) : [0, 0, 0]) : g; }
  density(a = this.at()) { const r = DroneEngine.get(this.world.air, a, 0); return typeof r === 'number' ? r : r.rho; }
  wind(a = this.at()) { return DroneEngine.get(this.world.wind, a, [0, 0, 0]); }
  height(a = this.at()) { const w = this.world; return w.height ? w.height(...a) : w.ground ? a[0][1] - w.ground(a[0][0], a[0][2]) : Infinity; }
  clearance(a = this.at()) { const h = this.height(a), s = this.world.solid ? this.world.solid(...a) : Infinity; return min(h, s); }
  slope(P, e) { const f = v => { const q = P.clone().add(v); return this.clearance([q.xyz, this.time, q, this.body]); }, g = [f([e, 0, 0]) - f([-e, 0, 0]), f([0, e, 0]) - f([0, -e, 0]), f([0, 0, e]) - f([0, 0, -e])].map(x => x / (2 * e)); return g.every(isFinite) && len(g) > 1e-9 ? g : this.up([P.xyz, this.time, P, this.body]); }

  // ---------- where you look ----------
  level() { const n = this.up(); let f = plus(this.F, n, -dot(this.F, n)); if (len(f) < 1e-6) f = cross(n, abs(n[0]) < .9 ? [1, 0, 0] : [0, 0, 1]); this.F = unit(f); this.n = n; }
  /* forward, right and up of the camera */
  view() { const n = this.n, F = this.F, c = cos(this.pitch), s = sin(this.pitch), fwd = plus(F.map(x => x * c), n, s), right = cross(F, n); return { fwd, right, up: cross(right, fwd) }; }
  turn(yaw, pitch = 0) { if (yaw) this.F = unit(turnAbout(this.F, this.n, -yaw)); this.pitch = clamp(this.pitch + pitch, -1.55, 1.55); }
  face(dir) { const n = this.n, u = unit(dir), s = clamp(dot(u, n), -1, 1); this.pitch = clamp(Math.asin(s), -1.55, 1.55); const f = plus(u, n, -s); if (len(f) > 1e-6) this.F = unit(f); }
  get yaw() { return atan2(this.F[0], -this.F[2]); }
  set yaw(a) { this.F = [sin(a), 0, -cos(a)]; this.level(); }

  // ---------- the dial ----------
  static speedOf(t, S) { t = clamp(t, 0, 1); for (let i = 1; i < S.length; i++) { const [a, x] = S[i - 1], [b, y] = S[i]; if (t <= b) { const k = (t - a) / (b - a); return x > 0 ? x * (y / x) ** k : y * k; } } return S[S.length - 1][1]; }
  static dialFor(v, S) { if (v <= 0) return 0; for (let i = 1; i < S.length; i++) { const [a, x] = S[i - 1], [b, y] = S[i]; if (v <= y) return a + (b - a) * (x > 0 ? log(v / x) / log(y / x) : v / y); } return 1; }
  get asked() { return this.mode === 'real' ? this.dial * this.realTop : Math.sign(this.dial) * DroneEngine.speedOf(abs(this.dial), this.stops); }     // below 0: backward
  /* Faster (v > 0) or slower by a part of the dial. Slowing down rests at a standstill for a moment before it goes the other way.
     Easy mode: moves the dial, -1 to 1. Real mode: moves the speed the autopilot keeps by itself; the dial stays the speed at full stick. */
  nudge(v) {
    const k = this.mode === 'real' ? 'cruise' : 'dial', s = this[k], set = x => { this[k] = clamp(x, -1, 1); }; this.trip = null;
    if (s) { this.creep = 0; if (s * (s + v) <= 0) { this[k] = 0; this.creep = v; } else set(s + v); return this; }
    if (!this.creep || this.creep * v < 0) { this.creep = 0; set(v); return this; }
    this.creep += v; if (abs(this.creep) > .12) { set(Math.sign(v) * .02); this.creep = 0; } return this;
  }

  // ---------- one frame ----------
  step(dt) {
    if (!(dt > 0)) return this; if (this.hands) this.hands(dt); let i = this.input;
    if (this.held) { if (this.held === true) this.held = Object.keys(i).filter(k => i[k]); this.held = this.held.filter(k => i[k]); if (this.held.length) { i = Object.assign({}, i); for (const k of this.held) i[k] = 0; } else this.held = null; }
    this.used = i;
    if (this.trip) return this.travel(dt);
    this.level(); this.turn(i.turn * 1.25 * dt, i.look * .95 * dt);
    if (this.mode === 'real') this.stepReal(dt); else this.stepEasy(dt);
    this.level(); return this;
  }

  /* Stop, whatever it was doing. Easy mode: at once. Real mode: the autopilot takes over, brakes as hard as it can and holds the place where it comes to rest.
     A control that is on now does nothing until it is let go. Returns 'stopped', 'braking', or, in real mode, what makes it impossible: 'no air', 'thin air' or 'empty battery'. */
  stop() {
    this.trip = null; this.held = true; this.cruise = this.creep = 0; if (this.mode !== 'real') { this.dial = this.speed = 0; this.velocity = [0, 0, 0]; return 'stopped'; }
    this.anchor = null; this.raw = null; this.assist = 'hold'; const lift = 4 * this.spec.maxThrust * this.density() / RHO0;
    if (this.landed) return 'stopped'; if (this.battery().empty) return 'empty battery'; if (this.density() <= 1e-6) return 'no air'; this.motors = true; this.hit = null;
    return lift <= this.spec.mass * len(this.gravity()) ? 'thin air' : len(this.velocity) < .1 ? 'stopped' : 'braking';
  }
  /* In a page: pressing the scroll wheel stops the drone, always. Call it once; then(what) gets what stop() returned. Returns a function that takes it away again.
     It hears the press before anything else on the page does, also while the pointer is locked, blocks the browser's autoscroll, and swallows turns of the wheel made by the press itself. */
  wheelStops(then, target = window) {
    let last = -1e9, down = false; const off = [], on = (n, f) => { target.addEventListener(n, f, { capture: true, passive: false }); off.push(() => target.removeEventListener(n, f, { capture: true })); }, link = e => e.target.closest && e.target.closest('a[href]');
    const press = e => { if (e.button !== 1) return; down = true; if (e.type === 'mousedown' && !link(e)) e.preventDefault(); if (e.timeStamp - last < 30) return; last = e.timeStamp; const what = this.stop(); if (then) then(what); };
    on('pointerdown', press); on('mousedown', press);                                         // both: a page may cancel the first, and the first is not sent while another button is down
    on('auxclick', e => { if (e.button === 1 && !link(e)) e.preventDefault(); });             // Linux: no paste
    on('mouseup', e => { if (e.button === 1) down = false; }); on('mousemove', e => { if (!(e.buttons & 4)) down = false; });      // the second: let go outside the window
    on('wheel', e => { if (down || e.buttons & 4 || e.timeStamp - last < 300) { e.preventDefault(); e.stopImmediatePropagation(); } });
    return () => off.forEach(f => f());
  }
  /* In a page: every control of the drone, the same in all sims. Call it once with the element that shows the picture, then step() reads the controls by itself.
       Scroll: faster, or slower and then backward. Press the wheel, or F: stop. Shift + scroll: zoom. Space or E: up. Q or Alt: down.
       A click on the picture, or T, takes the mouse: moving it looks around, left click held goes down, right click held goes up. T or Escape gives it back.
       While the mouse is free, left drag looks and all other clicks are the page's own.
       W S: speed in easy mode, forward and back in real mode. A D: turn, or sideways in real mode. Arrows: turn and look.
     o: { fov: () => degrees from top to bottom of the picture now, then: what => ... after a stop, zoomMost: 15,
          mouse: state => ... to show who has the mouse: 'free', 'locked' or 'refused' by the browser. false: never take it }
     Returns { zoom: 1 is the widest view, lens(fov): that angle zoomed in, touch: add turn, look, climb, forward, side from sticks on the screen, stop(), clear(), off(), and where the browser can lend its mouse, locked, lock(), free() } */
  controls(el, o = {}) {
    const keys = {}, off = [], on = (t, n, f, c) => { t.addEventListener(n, f, c); off.push(() => t.removeEventListener(n, f, c)); }, is = (...a) => a.some(c => keys[c]) ? 1 : 0, FLY = ['Space', 'KeyE', 'KeyQ', 'AltLeft', 'AltRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    let drag = null, tap = false; const typing = t => t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable || t.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/.test(t.type);
    const look = (x, y) => { const k = (o.fov ? o.fov() : C.lens(60)) * PI / 180 / max(1, el.clientHeight) * 1.35; this.turn(-x * k, y * k); };
    const C = { zoom: 1, touch: {}, lens: f => 2 * Math.atan(Math.tan(f * PI / 360) / C.zoom) * 180 / PI, clear() { for (const k in keys) keys[k] = false; drag = null; }, stop() { const what = this_.stop(); C.clear(); if (o.then) o.then(what); return what; }, off() { C.clear(); C.touch = {}; off.forEach(f => f()); if (this_.hands === hands) { this_.hands = null; hands(0); } } }, this_ = this;
    const hands = dt => {
      const i = this.input, t = Object.assign({ turn: 0, look: 0, climb: 0, forward: 0, side: 0 }, C.touch), real = this.mode === 'real', ws = is('KeyW') - is('KeyS'), ad = is('KeyD') - is('KeyA'), way = is('ArrowRight') - is('ArrowLeft');
      i.climb = clamp(is('KeyE', 'Space', 'Mouse2') - is('KeyQ', 'AltLeft', 'AltRight', 'Mouse0') + t.climb, -1, 1); i.look = clamp(is('ArrowUp') - is('ArrowDown') + t.look, -1, 1);
      i.turn = clamp(way + (real ? 0 : ad) + t.turn, -1, 1); i.forward = real ? clamp(ws + t.forward, -1, 1) : 0; i.side = real ? clamp(ad + t.side, -1, 1) : 0; if (!real && ws) this.nudge(ws * .32 * dt);
    };
    if (o.mouse !== false && el.requestPointerLock) {                                                   // mouse look: the browser holds the mouse, and moving it turns the camera
      let want = false, freed = -1e9, since = 0, again = 0; const tell = s => { if (o.mouse) o.mouse(s); }, mine = {}, doc = el.ownerDocument, now = () => performance.now(); C.locked = false;
      const no = () => { if (!want || C.locked || again < 0) return; if (!again && now() - freed < 1500) { again = setTimeout(() => { again = -1; if (want) ask(); again = 0; }, max(50, 1350 - now() + freed)); return; } if (again) return; want = false; tell('refused'); };
      const ask = () => { try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { no(); } };        // a refusal also sends pointerlockerror
      C.lock = () => { if (want) return; want = true; ask(); }; C.free = () => { want = false; clearTimeout(again); again = 0; if (doc.pointerLockElement === el) doc.exitPointerLock(); };
      on(doc, 'pointerlockchange', () => { const l = doc.pointerLockElement === el; if (l === C.locked) return; C.locked = l; since = now(); drag = null; clearTimeout(again); again = 0; if (l && !want) { C.free(); return; } if (!l) { want = false; freed = now(); C.clear(); } tell(l ? 'locked' : 'free'); });
      on(doc, 'pointerlockerror', no);
      on(doc, 'mousemove', e => { if (!C.locked) return; if (doc.querySelector('dialog[open]')) { C.free(); return; } if (!(e.buttons & 1)) keys.Mouse0 = false; if (!(e.buttons & 2)) keys.Mouse2 = false; const x = e.movementX, y = e.movementY; if (max(abs(x), abs(y)) > (now() - since < 300 ? 100 : 500)) return;       // some browsers report a huge jump, mostly just after the lock
        if (!this.trip) look(-x, -y); });                                                      // mouse right looks right; a drag pulls the picture along instead. A nudge of the mouse doesn't end a trip: keys, scrolling or F do
      // While the drone has the mouse, both buttons are its own: nothing else on the page hears them. The rest of a press that began then is swallowed too, so letting go after T does nothing
      for (const n of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu']) on(window, n, e => {
        const k = n === 'contextmenu' ? 2 : e.button; if (k !== 0 && k !== 2) return; if (n === 'mousedown') { mine[k] = C.locked; if (C.locked) { this.trip = null; keys['Mouse' + k] = true; } } if (n === 'mouseup') keys['Mouse' + k] = false;
        if (C.locked || mine[k] && !n.endsWith('down')) { e.stopImmediatePropagation(); if (n !== 'pointerdown') e.preventDefault(); } }, { capture: true });
      on(el, 'click', e => { if (!C.locked && tap && !e.button) C.lock(); });
      on(window, 'keydown', e => { if (e.code === 'Escape') { C.free(); return; } if (e.code !== 'KeyT' || e.repeat || e.ctrlKey || e.metaKey || typing(e.target) || doc.querySelector('dialog[open]')) return; e.preventDefault(); want ? C.free() : C.lock(); });
      off.push(() => C.free());
    }
    this.hands = hands; off.push(this.wheelStops(what => { C.clear(); if (o.then) o.then(what); }));
    on(el, 'pointerdown', e => { if (e.button || C.locked) return; tap = e.pointerType === 'mouse'; if (el.focus) el.focus({ preventScroll: true }); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; el.setPointerCapture(e.pointerId); });
    on(el, 'pointermove', e => { if (!drag || drag.id !== e.pointerId) return; if (hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 4) tap = false; this.trip = null; look(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; });
    for (const n of ['pointerup', 'pointercancel']) on(el, n, e => { if (drag && drag.id === e.pointerId) drag = null; });
    on(el, 'wheel', e => { e.preventDefault(); const z = e.shiftKey || e.ctrlKey, d = clamp((z ? e.deltaY || e.deltaX : e.deltaY) * (e.deltaMode ? 33 : 1), -80, 80);     // Shift can make it a sideways scroll. Ctrl: a pinch on a trackpad
      if (z) C.zoom = clamp(C.zoom * exp(-d * .0025), 1, o.zoomMost || 15); else if (d) this.nudge(-d * .0005); }, { passive: false });
    on(window, 'keydown', e => {
      if (e.metaKey) C.clear(); if (e.metaKey || e.ctrlKey && !e.getModifierState('AltGraph')) return; const t = e.target, range = t.type === 'range'; if (typing(t)) return;
      if (e.code === 'KeyF') { e.preventDefault(); if (!e.repeat) C.stop(); return; }
      if (!FLY.includes(e.code) || document.querySelector('dialog[open]') || range && e.code.startsWith('Arrow')) return;
      e.preventDefault(); if (e.code === 'Space' && t !== el && t.blur) t.blur(); if (!e.repeat) { this.trip = null; keys[e.code] = true; } });     // blur: Space must not press the button clicked last
    on(window, 'keyup', e => { if (e.code.startsWith('Alt') && keys[e.code]) e.preventDefault(); keys[e.code] = false; });                        // Alt alone would open the browser's menu
    on(window, 'blur', () => C.clear()); return C;
  }

  // Easy mode: the flying of Mount Baker drone and Mountain Simulator V2, made free of any one size
  stepEasy(dt) {
    const want = this.asked, h = this.clearance(), i = this.used, near = this.size / 2;
    this.speed += (want - this.speed) * (1 - exp(-dt * (abs(want) < abs(this.speed) || want * this.speed < 0 ? 7 : 3.2))); if (abs(want - this.speed) < max(.02, 1e-6 * abs(want))) this.speed = want;
    const lift = i.climb * (isFinite(h) ? clamp((h + 10) * .7, 6, 3000) : max(abs(want), 1)), v = plus(this.view().fwd.map(x => x * this.speed), this.n, lift), s = len(v), from = this.where.clone();
    this.landed = false; if (s) { let left = s * dt; const u = v.map(x => x / s);
      for (let k = 0; k < 400 && left > 0; k++) { const a = this.at(), q = min(left, max(near, 4, this.height(a) * .5), this.world.solid ? max(near, this.world.solid(...a) - near) : left); this.where.add(u, q); left -= q; this.pushOut(near); } }
    else this.pushOut(near);                                                                 // short steps near the ground, and never past the nearest solid thing
    this.velocity = this.where.sub(from).map(x => x / dt); this.time += dt;
  }
  // Keep a body of this radius out of the ground and out of solid things. Returns the way out if it touched.
  pushOut(r) { const c = this.clearance(); if (c >= r) return null; const g = this.slope(this.where, max(r * .1, 1e-3)), l = len(g), n = g.map(x => x / l); this.where.add(n, (r - c) / l); this.landed = true; return n; }

  /* Fly to a place by autopilot: slow at both ends, whatever the distance. A camera move, not real flight.
     o: { stand: how far to stop short in m, secs, face: true to look at it, start: the scale you leave from } */
  flyTo(place, o = {}) {
    const goal = Place.from(place), gap = goal.sub(this.where), all = len(gap), stand = min(o.stand ?? this.size * 3, all), D0 = all - stand, u = all ? unit(gap) : this.F;
    const a = max(o.start || this.size * 3, 1e-3), b = max(stand, this.size, 1e-3), end = goal.clone().add(u, -stand), S = D0 + a + b;
    this.dial = this.speed = 0; this.setMode('easy');
    this.trip = { from: this.where.clone(), end, u, D0, a, b, S, w0: log(a / (D0 + b)), w1: log((D0 + a) / b), t: 0, secs: o.secs || clamp(2 + .7 * Math.log10(1 + D0 / this.size), 2, 14), goal, look: o.face === false ? null : { F0: this.view().fwd }, last: o.last };
    return this;
  }
  travel(dt) {
    const T = this.trip, was = this.where.clone(); T.t += dt; const k = min(1, T.t / T.secs), e = k * k * k * (k * (6 * k - 15) + 10), w = T.w0 + (T.w1 - T.w0) * e, ew = exp(w);
    const left = max(0, T.S / (1 + ew) - T.b), done = max(0, T.S * ew / (1 + ew) - T.a);     // counted from whichever end is nearer, so both ends are exact
    this.where = done < left ? T.from.clone().add(T.u, done) : T.end.clone().add(T.u, -left); if (k >= 1) this.where = T.end.clone();
    if (T.look) { const g = T.goal.sub(this.where), t = len(g) ? unit(g) : T.u, m = min(1, k * 4), s = m * m * (3 - 2 * m); let f = plus(T.look.F0.map(x => x * (1 - s)), t, s); if (len(f) < .05) f = plus(f, this.view().right, .1); this.level(); this.face(f); }
    this.pushOut(this.size / 2); this.velocity = this.where.sub(was).map(x => x / dt); this.speed = 0; this.time += dt; this.level();
    if (k >= 1) { this.trip = null; this.velocity = [0, 0, 0]; if (T.last) this.face(T.last); } return this;
  }

  // ---------- real mode ----------
  setMode(m) {
    if (m === this.mode) return this; this.mode = m; this.dial = this.cruise = this.creep = 0; this.trip = null;
    if (m === 'real') { const v = len(this.velocity) > 20 ? [0, 0, 0] : [...this.velocity]; this.reset(v); this.pushOut(this.span / 2); } else this.speed = 0; return this;
  }
  /* Upright, rotors at hover speed, battery as it was (or full, on the first time) */
  reset(v = [0, 0, 0], full = false) {
    const y = this.y, en = y[EN], uc = y[UC]; this.level(); y.fill(0); y.set(v, V); y.set(this.uprightQ(), Q); const rho = this.density(), spin = rho > 0 ? min(this.maxSpin, sqrt(this.spec.mass * len(this.gravity()) / 4 / (this.spec.ct * rho / RHO0))) : 0;
    for (let i = 0; i < 4; i++) y[N + i] = spin; if (!full) { y[EN] = en; y[UC] = uc; } this.motors = true; this.hit = null; this.landed = false; this.anchor = null; this.velocity = [...v]; this.aloft = 0; return this;
  }
  uprightQ() { const r = cross(this.F, this.n), u = this.n, b = this.F.map(x => -x); return matQ([r[0], u[0], b[0], r[1], u[1], b[1], r[2], u[2], b[2]]); }   // body axes: right, up, back
  get q() { return Array.from(this.y.subarray(Q, Q + 4)); }
  get spin() { return Array.from(this.y.subarray(N, N + 4)); }

  /* Everything the air does to the drone. v: speed over the ground, in world axes. Returns force in world axes, torque in body axes. */
  airForce(y, rho, wind) {
    const s = this.spec, q = [y[Q], y[Q + 1], y[Q + 2], y[Q + 3]], a = [y[V] - wind[0], y[V + 1] - wind[1], y[V + 2] - wind[2]], b = toBody(q, a), w = [y[W], y[W + 1], y[W + 2]], r = rho / RHO0;
    const f = [0, 0, 0], t = [0, 0, 0]; let thrust = 0;
    if (r > 0) for (let i = 0; i < 4; i++) {
      const [x, z, way] = this.rotors[i], n = y[N + i], T = s.ct * r * n * n, on = r * min(1, 2 * max(0, n) / this.hoverSpin) / 4;   // rotor drag fades below half the hover speed: a stopped rotor has no lift to lose (a choice)
      const l = [b[0] + w[1] * z, b[1] + w[2] * x - w[0] * z, b[2] - w[1] * x], side = min(hypot(b[0], b[2]), s.liftTo);              // the air each rotor meets, counting the body's own turning
      const F = [-s.drag[0] * l[0] * on, T - s.drag[1] * l[1] * on + s.lift * side * side * on, -s.drag[2] * l[2] * on];
      f[0] += F[0]; f[1] += F[1]; f[2] += F[2]; t[0] -= z * F[1]; t[1] += z * F[0] - x * F[2] + way * s.cq * r * n * n; t[2] += x * F[1]; thrust += T;
    }
    const F = toWorld(q, f), k = .5 * rho * s.cd * s.area * len(a); return { force: [F[0] - k * a[0], F[1] - k * a[1], F[2] - k * a[2]], torque: t, thrust, air: len(a) };
  }
  /* The four rotor speeds the autopilot asks for */
  autopilot(y, g, rho) {
    const s = this.spec, p = this.pilot, c = this.cmd, r = rho / RHO0; if (!this.motors || !(r > 0)) return this.zero; if (this.raw) return this.raw;
    const q = [y[Q], y[Q + 1], y[Q + 2], y[Q + 3]], n = this.n, top = s.maxThrust * r, all = 4 * top * p.headroom, v = [y[V], y[V + 1], y[V + 2]], body = toWorld(q, [0, 1, 0]);
    let vc = c.v; if (c.hold) { let e = [c.hold[0] - y[D], c.hold[1] - y[D + 1], c.hold[2] - y[D + 2]].map(x => x * p.hold); const l = len(e); if (l > 8) e = e.map(x => x * 8 / l); vc = plus(vc, e); }
    const dv = plus(vc, v, -1), a = plus(dv.map(x => x * p.speed), [y[I], y[I + 1], y[I + 2]]); let need, sat = 0;
    if (this.assist === 'drift') { const up = s.mass * (dot(a, n) - dot(g, n)), t = c.tilt, ct = max(.3, dot(t, n)); need = t.map(x => x * clamp(up / ct, 0, all)); if (up / ct > all || up < 0) sat = 1; }
    else { need = plus(a, g, -1).map(x => x * s.mass); let up = dot(need, n); if (up > all || up < 0) sat = 1; up = clamp(up, 0, all * .97); let flat = plus(need, n, -dot(need, n)); const l = len(flat), room = sqrt(all * all - up * up); if (l > room) { flat = flat.map(x => x * room / l); sat = 1; } need = plus(flat, n, up); }
    this.sat = sat; this.err = this.assist === 'drift' ? n.map(x => x * dot(dv, n)) : dv;      // drifting holds no sideways speed, so there is no sideways error to learn from
    const goal = len(need) > .05 * s.mass ? unit(need) : body, ax = cross(body, goal), sn = len(ax), th = atan2(sn, dot(body, goal)), w = [y[W], y[W + 1], y[W + 2]];
    const e = sn > 1e-9 ? toBody(q, ax.map(x => x * th / sn)) : [0, 0, 0], fwd = toWorld(q, [0, 0, -1]), lv = plus(fwd, n, -dot(fwd, n)), yawErr = len(lv) > .05 ? atan2(dot(cross(lv, c.F), n), dot(lv, c.F)) : 0;
    const J = s.inertia, al = [p.angle * e[0] - p.rate * w[0], p.yawRate * (clamp(p.yaw * yawErr, -2, 2) - w[1]), p.angle * e[2] - p.rate * w[2]], tq = [J[0] * al[0] + (J[2] - J[1]) * w[1] * w[2], J[1] * al[1] + (J[0] - J[2]) * w[2] * w[0], J[2] * al[2] + (J[1] - J[0]) * w[0] * w[1]];
    // Share thrust and turning among the rotors. If one would pass its limit, tilt comes first, then height, then heading.
    const lift = clamp(dot(need, body), .05 * all, all) / 4, X = 4 * abs(this.rotors[0][0]), Z = 4 * abs(this.rotors[0][1]), Y = 4 * s.cq / s.ct, tilt = this.rotors.map(([x, z]) => -tq[0] * Math.sign(z) / Z + tq[2] * Math.sign(x) / X), big = max(...tilt.map(abs)), k = big > top / 2 ? top / 2 / big : 1;
    const base = clamp(lift, big * k, top - big * k), spare = max(0, min(...tilt.map(t => min(base + t * k, top - base - t * k)))), yw = clamp(tq[1] / Y, -spare, spare);
    return this.rotors.map(([, , way], i) => sqrt(clamp(base + tilt[i] * k + way * yw, 0, top) / (s.ct * r)));
  }
  rate(y, o) {
    const s = this.spec, d = [y[D], y[D + 1], y[D + 2]], a = this.at(d), g = this.gravity(a), rho = this.density(a), wind = this.wind(a), A = this.airForce(y, rho, wind), c = this.autopilot(y, g, rho), J = s.inertia, w = [y[W], y[W + 1], y[W + 2]], q = y;
    for (let i = 0; i < 3; i++) { o[D + i] = y[V + i]; o[V + i] = g[i] + A.force[i] / s.mass; }
    o[Q] = .5 * (-q[Q + 1] * w[0] - q[Q + 2] * w[1] - q[Q + 3] * w[2]); o[Q + 1] = .5 * (q[Q] * w[0] + q[Q + 2] * w[2] - q[Q + 3] * w[1]); o[Q + 2] = .5 * (q[Q] * w[1] + q[Q + 3] * w[0] - q[Q + 1] * w[2]); o[Q + 3] = .5 * (q[Q] * w[2] + q[Q + 1] * w[1] - q[Q + 2] * w[0]);
    o[W] = (A.torque[0] - (J[2] - J[1]) * w[1] * w[2]) / J[0]; o[W + 1] = (A.torque[1] - (J[0] - J[2]) * w[2] * w[0]) / J[1]; o[W + 2] = (A.torque[2] - (J[1] - J[0]) * w[0] * w[1]) / J[2];
    for (let i = 0; i < 4; i++) o[N + i] = (c[i] - y[N + i]) / s.spinUp;
    for (let i = 0; i < 3; i++) o[I + i] = this.motors && !this.raw && rho > 0 && !this.sat && !this.landed ? this.pilot.settle * clamp(this.err[i], -3, 3) : 0;
    const per = this.power(y, rho) / (s.cells * s.capacity); o[EN] = per / 1000; o[UC] = (s.cell.k * per - y[UC]) / s.cell.tau; o[WORK] = dot(A.force, [y[V], y[V + 1], y[V + 2]]) + dot(A.torque, w); return o;
  }
  /* Watts from the battery: thrust x the wind it makes (momentum theory), over the two efficiencies [3, equations 5 and 6] */
  power(y = this.y, rho = this.density()) { const s = this.spec, A = PI * s.rotor ** 2; let P = 0; if (rho > 0) for (let i = 0; i < 4; i++) { const T = s.ct * rho / RHO0 * y[N + i] ** 2; P += T * sqrt(T / (2 * rho * A)); } return P / s.merit / s.motor; }
  rk4(h) {
    const y = this.y, [a, b, c, d] = this.k, t = this.tmp, T = this.time; this.rate(y, a); for (let i = 0; i < SIZE; i++) t[i] = y[i] + h / 2 * a[i]; this.time = T + h / 2; this.rate(t, b); for (let i = 0; i < SIZE; i++) t[i] = y[i] + h / 2 * b[i]; this.rate(t, c); for (let i = 0; i < SIZE; i++) t[i] = y[i] + h * c[i]; this.time = T + h; this.rate(t, d);
    for (let i = 0; i < SIZE; i++) y[i] += h / 6 * (a[i] + 2 * b[i] + 2 * c[i] + d[i]); const l = hypot(y[Q], y[Q + 1], y[Q + 2], y[Q + 3]); for (let i = 0; i < 4; i++) y[Q + i] /= l;
  }
  command() {                                                                                // sticks to what the autopilot should do
    const i = this.used, n = this.n, F = this.F, R = cross(F, n), l = max(1, hypot(i.forward, i.side)), f = i.forward / l, r = i.side / l, v = this.asked, up = i.climb * this.pilot.climb, go = clamp(f * v + this.cruise * this.realTop, -max(v, this.realTop), max(v, this.realTop)), still = !(go || r * v);
    const V0 = plus(plus(F.map(x => x * go), R, r * v), n, up), t = this.pilot.tilt, tilt = unit(plus(plus(n, F, Math.tan(t * clamp(f + this.cruise, -1, 1))), R, Math.tan(t * r)));
    if (this.assist === 'hold' && still && !i.climb) { if (!this.anchor && len(this.y.subarray(V, V + 3)) < 1.5) this.anchor = this.where.clone(); } else this.anchor = null;
    this.cmd = { v: V0, tilt, F, hold: this.anchor ? this.anchor.sub(this.where) : null };
  }
  stepReal(dt) {
    const y = this.y, n = Math.ceil(dt / this.maxStep - 1e-9), h = dt / n, r = this.span / 4, from = this.where.clone(); this.zero = this.zero || [0, 0, 0, 0]; if (this.power(y) > 1) this.aloft = (this.aloft || 0) + dt;
    if (this.landed && this.used.climb > 0) { if (this.hit) this.reset(); y.set(this.uprightQ(), Q); y.fill(0, W, W + 3); this.motors = true; this.landed = false; }
    if (this.battery().empty) this.motors = false;
    for (let k = 0; k < n; k++) {
      this.command(); this.rk4(h); this.where.add([y[D], y[D + 1], y[D + 2]]); y.fill(0, D, D + 3);
      const c = this.clearance(); if (c < r) { const v = [y[V], y[V + 1], y[V + 2]], out = this.pushOut(r), into = -dot(v, out); if (into > 0) { if (into > 3 && !this.hit) { this.hit = { speed: into, time: this.time }; this.motors = false; } const slide = plus(v, out, into).map(x => x * exp(-h * 8)); y.set(slide, V); }
        if (dot(out, this.n) > .5) { this.landed = true; const w = exp(-h * 12); for (let i = 0; i < 3; i++) y[W + i] *= w; } } else if (c > r * 1.5) this.landed = false;   // rubbing along the ground: a stand-in, not a contact law
    }
    if (this.where.xyz.some(x => !isFinite(x)) || y.some(x => !isFinite(x))) { this.where = from; this.reset(); }
    this.velocity = [y[V], y[V + 1], y[V + 2]]; this.speed = len(this.velocity);
  }
  battery() { const s = this.spec, c = s.cell, y = this.y, per = this.power(y) / (s.cells * s.capacity), E = y[EN], used = E * 1000 / 3600 * s.capacity * s.cells, R = max(c.b[0] + c.b[1] * (this.aloft > 1 ? E * 1000 / this.aloft : per) + c.b[2] * s.capacity, c.rMin), o = c.a[0] + E * (c.a[1] + E * (c.a[2] + E * c.a[3])) - y[UC], volts = .5 * (o + sqrt(max(0, o * o - 4 * R * per)));
    const k = min(100, per), full = (.9876 - .002 * k - 5.2484e-5 * k * k + 1.223e-7 * k ** 3) * 3.7 * s.capacity * s.cells; return { watts: per * s.cells * s.capacity, volts, usedWh: used, left: clamp(1 - used / full, 0, 1), secondsLeft: per > 0 ? max(0, full - used) * 3600 / (per * s.cells * s.capacity) : Infinity, empty: E > 0 && volts < s.empty }; }   // full: [3, equation 21]
  recharge() { this.y[EN] = this.y[UC] = 0; this.aloft = 0; return this; }

  /* The fastest level flight at full thrust in this air, in m/s, from the balance of forces alone. 0 if it can't even hover. */
  topSpeed(rho = this.density(), g = len(this.gravity())) {
    const s = this.spec, r = rho / RHO0, T = 4 * s.maxThrust * r, mg = s.mass * g; if (!(r > 0) || T <= mg) return 0; if (this.topFor && this.topFor[0] === rho && this.topFor[1] === g) return this.topFor[2];
    const net = (v, a) => { const S = sin(a), K = cos(a), u = T - s.drag[1] * r * v * S + s.lift * r * min(v * K, s.liftTo) ** 2, f = s.drag[2] * r * v * K; return [u * S - f * K - .5 * rho * s.cd * s.area * v * v, u * K + f * S - mg]; };
    const speed = a => { let lo = 0, hi = 2000; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (net(m, a)[0] > 0) lo = m; else hi = m; } return lo; }; let lo = 0, hi = PI / 2; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (net(speed(m), m)[1] > 0) lo = m; else hi = m; }
    const v = speed(lo); this.topFor = [rho, g, v]; return v;
  }

  // ---------- what to show ----------
  /* Is this speed possible? level 0: real, 1: more than this drone can do, 2: not possible for any craft or not by a quadcopter. Always show the text when level > 0. */
  reality(v = len(this.velocity)) {
    const rho = this.density(), g = len(this.gravity()), lift = 4 * this.spec.maxThrust * rho / RHO0, flies = rho > 0 && lift > this.spec.mass * g, top = this.topSpeed(rho, g), S = SPEEDS, real = this.mode === 'real';
    if (real) return !(rho > 1e-6) ? { level: 1, text: 'No air here, so the rotors push on nothing' } : !flies ? { level: 1, text: `Air too thin: full thrust is ${round(lift / (this.spec.mass * g) * 100, 2)}% of the weight` } : v > 20.5 ? { level: 0, text: 'Faster than the 20 m/s its drag was measured to' } : { level: 0, text: '' };
    if (v > S.light) return { level: 2, text: v < 1.05 * C ? 'Not possible: nothing goes faster than light' : `Not possible: ${big(v / C)} times the speed of light` };
    if (v > S.probe) return { level: 2, text: `Not real flight: ${v > .01 * C ? round(v / C * 100, 2) + '% of light speed, ' : ''}faster than anything ever built` };
    if (!flies) return v > .05 ? { level: 2, text: rho > 0 && rho > 1e-6 ? 'Not real flight: the air is too thin for a quadcopter' : 'Not real flight: there is no air, so no quadcopter can fly here' } : { level: 0, text: '' };
    if (v > S.quadcopter) return { level: 2, text: `Not real flight: the quadcopter record is ${speedText(S.quadcopter)}` };
    if (v > top * 1.01) return { level: 1, text: `Faster than this drone can fly (${speedText(top)})` };
    return { level: 0, text: '' };
  }
  /* How long a trip would really take: distance in m */
  tripTimes(m) { const top = this.topSpeed(RHO0, 9.80665); return [{ by: 'this drone flat out, if there were air all the way', speed: top }, { by: 'the fastest probe ever built', speed: SPEEDS.probe }, { by: 'light', speed: C }].map(o => Object.assign(o, { seconds: m / o.speed, text: timeText(m / o.speed) })); }
  readout() {
    const v = len(this.velocity), a = this.at(), h = this.height(a), o = { mode: this.mode, speed: v, speedText: speedText(v), size: this.mode === 'real' ? this.span : this.size, height: h, heightText: isFinite(h) ? lengthText(h) : '', reality: this.reality(v), rho: this.density(a), landed: this.landed, moving: !!this.trip };
    o.sizeText = lengthText(o.size); if (this.mode === 'real') { const A = this.airForce(this.y, o.rho, this.wind(a)); Object.assign(o, { thrust: A.thrust, weight: this.spec.mass * len(this.gravity(a)), tilt: Math.acos(clamp(dot(toWorld(this.q, [0, 1, 0]), this.n), -1, 1)), airspeed: A.air, spin: this.spin.map(x => x / this.maxSpin), battery: this.battery(), hit: this.hit, landed: this.landed }); } return o;
  }
  /* Everything needed to come back to this moment, as plain JSON */
  save() { return { where: { hi: this.where.hi, lo: this.where.lo }, F: this.F, pitch: this.pitch, dial: this.dial, cruise: this.cruise, mode: this.mode, size: this.size, assist: this.assist, motors: this.motors, y: Array.from(this.y), time: this.time, aloft: this.aloft || 0 }; }
  load(s) { this.trip = null; this.where = Place.from(s.where); this.F = [...s.F]; this.pitch = s.pitch; this.mode = s.mode; this.dial = s.dial; this.cruise = s.cruise || 0; this.size = s.size; this.assist = s.assist; this.motors = s.motors; this.y.set(s.y); this.time = s.time; this.aloft = s.aloft; this.anchor = this.hit = null; this.velocity = s.mode === 'real' ? s.y.slice(V, V + 3) : [0, 0, 0]; this.speed = 0; this.level(); return this; }
}

// ---------- turning between the body's axes and the world's (unit quaternions) ----------
function toWorld(q, v) { const [w, x, y, z] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; }
function toBody(q, v) { return toWorld([q[0], -q[1], -q[2], -q[3]], v); }
function matQ(m) { const t = m[0] + m[4] + m[8]; let q; if (t > 0) { const s = sqrt(t + 1) * 2; q = [s / 4, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s]; } else if (m[0] > m[4] && m[0] > m[8]) { const s = sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [(m[7] - m[5]) / s, s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s]; } else if (m[4] > m[8]) { const s = sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[2] - m[6]) / s, (m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s]; } else { const s = sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4]; } return q; }

// ---------- words for numbers of any size ----------
const round = (x, n = 3) => { x = +x; if (!x || !isFinite(x)) return String(x); const d = clamp(n - 1 - Math.floor(Math.log10(abs(x))), 0, 12); return x.toLocaleString('en-US', { maximumFractionDigits: d }); };
const big = x => { const a = abs(x); for (const [v, w] of [[1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (a >= v * .9995) return round(x / v) + ' ' + w; return round(+x.toPrecision(3), 3); };
function lengthText(m) { const a = abs(m); if (a < 1e-9) return '0 m'; if (a < .01) return round(m * 1000) + ' mm'; if (a < .9995) return round(m * 100, 2) + ' cm'; if (a < 999.5) return round(m) + ' m'; if (a < .1 * AU) return big(m / 1000) + ' km'; if (a < .1 * LY) return big(m / AU) + ' AU'; return big(m / LY) + (abs(m / LY - 1) < .0005 ? ' light-year' : ' light-years'); }
function speedText(v) { const a = abs(v); if (a < .05) return '0 km/h'; if (a < 3000) return round(v * 3.6, a < 2.7 ? 2 : 3) + ' km/h'; if (a < .1 * C) return big(v / 1000) + ' km/s'; if (a < .9995 * C) return round(v / C * 100) + '% of light speed'; return big(v / C) + ' × light speed'; }
const YEAR = 31557600;                                                                      // s, the Julian year that defines the light-year
function timeText(s) { if (!isFinite(s)) return 'forever'; const a = abs(s), w = (x, u) => { const t = big(x); return t + ' ' + u + (t === '1' ? '' : 's'); }; if (a < 1e-3) return round(s * 1e6) + ' microseconds'; if (a < 1) return round(s * 1000) + ' milliseconds'; if (a < 99.5) return w(s, 'second'); if (a < 5970) return w(s / 60, 'minute'); if (a < 172800) return w(s / 3600, 'hour'); if (a < YEAR) return w(s / 86400, 'day'); return w(s / YEAR, 'year'); }

Object.assign(DroneEngine, { Place, RACER, PILOT, SPEEDS, C, AU, LY, PC, RHO0, YEAR, lengthText, speedText, timeText, toWorld, toBody, version: '1.0' });
if (typeof module !== 'undefined' && module.exports) module.exports = DroneEngine; else root.DroneEngine = DroneEngine;
})(typeof self !== 'undefined' ? self : this);
