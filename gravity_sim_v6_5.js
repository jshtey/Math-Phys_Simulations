// Browser version of gravity_sim_v6_5.py: same look, controls, units and leapfrog.
// Differences from the Python file are marked FIX.
(function () {
'use strict';
const EARTH = 3.003e-6, G = 4 * Math.PI ** 2, SOFT2 = 1e-5 ** 2, TRAIL = 1800, SUN = 332946;
const MIN_ZOOM = 2, MAX_ZOOM = 30000;   // FIX: was 900, too little to see the Moon beside Earth
const C = [[80, 155, 255], [195, 200, 210], [230, 105, 70], [220, 180, 125], [255, 210, 80], [175, 125, 255], [90, 225, 180], [255, 125, 180], [240, 225, 105], [100, 210, 245]];
const PRESETS = { Earth: [1, 1, 6, C[0]], Moon: [0.0123, 0.00257, 4, C[1]], Mars: [0.1074, 1.524, 5, C[2]], Jupiter: [317.8, 5.203, 10, C[3]], Sun: [SUN, 0, 14, C[4]], Custom: [1, 2, 6, C[5]] };
const SYSTEMS = [
  ['solar', 'Solar System', 'ROBUST', 'Sun, Earth, Mars and Jupiter, as in the original simulation.'],
  ['figure8', 'Three-Sun Figure Eight', 'STABLE', 'The classic choreography: all three Suns share one figure-eight.'],
  ['moth1', 'Moth I', 'STABLE', 'A broad winged weave with three equal Suns and zero net momentum.'],
  ['moth2', 'Moth II', 'STABLE', 'A longer, denser moth-family orbit with repeated interlocking loops.'],
  ['butterfly3', 'Butterfly III', 'PERIODIC', 'A compact multi-lobed butterfly with dramatic close approaches.'],
  ['butterfly1', 'Butterfly I', 'PERIODIC', 'A trefoil-like butterfly; exact and beautiful, but numerically sensitive.'],
  ['goggles', 'Goggles', 'PERIODIC', 'Two lens-shaped loops linked by rapid close passes through the center.'],
  ['dragonfly', 'Dragonfly', 'PERIODIC', 'Sharp wings, fast turns, and some of the closest encounters here.'],
  ['yin_yang', 'Yin-Yang I', 'PERIODIC', 'Interlocked lobes that trade places around a common center.'],
  ['circumbinary', 'Tatooine System', 'ROBUST', 'A planet circles outside a close binary pair of Suns.'],
  ['trojan', 'Trojan Earth', 'ROBUST', "Earth rides near Jupiter's L4 point, sixty degrees ahead."]];

// ---------- physics ----------
const body = (name, mass, x, y, vx, vy, r, color) => ({ name, mass, x, y, vx, vy, r, color, trail: [] });
const clone = b => ({ ...b, trail: [] });
const pack = b => Float64Array.from(b.flatMap(q => [q.x, q.y, q.vx, q.vy]));
const solar = b => b.map(q => q.mass * EARTH);

function accel(s, m, a) {
  a.fill(0);
  for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
    const dx = s[4 * j] - s[4 * i], dy = s[4 * j + 1] - s[4 * i + 1], k = G * (dx * dx + dy * dy + SOFT2) ** -1.5;
    a[2 * i] += m[j] * k * dx; a[2 * i + 1] += m[j] * k * dy; a[2 * j] -= m[i] * k * dx; a[2 * j + 1] -= m[i] * k * dy;
  }
}
function leapfrog(s, m, dt, steps, lengths) {        // lengths: optional weights, one per step
  const a = new Float64Array(2 * m.length), full = dt; accel(s, m, a);
  for (let q = 0; q < steps; q++) {
    if (lengths) dt = full * lengths[q % 7];
    for (let i = 0; i < m.length; i++) {
      s[4 * i + 2] += 0.5 * a[2 * i] * dt; s[4 * i + 3] += 0.5 * a[2 * i + 1] * dt;
      s[4 * i] += s[4 * i + 2] * dt; s[4 * i + 1] += s[4 * i + 3] * dt;
    }
    accel(s, m, a);
    for (let i = 0; i < m.length; i++) { s[4 * i + 2] += 0.5 * a[2 * i] * dt; s[4 * i + 3] += 0.5 * a[2 * i + 1] * dt; }
  }
}
function energy(s, m) {
  let e = 0;
  for (let i = 0; i < m.length; i++) {
    e += 0.5 * m[i] * (s[4 * i + 2] ** 2 + s[4 * i + 3] ** 2);
    for (let j = i + 1; j < m.length; j++) e -= G * m[i] * m[j] / Math.sqrt((s[4 * j] - s[4 * i]) ** 2 + (s[4 * j + 1] - s[4 * i + 1]) ** 2 + SOFT2);
  }
  return e;
}

// FIX: V6.5 used one fixed step, which is far too long when two bodies pass close by.
// This splits time into steps that shrink with the closest pair, each step being seven of
// V6.5's leapfrogs with lengths chosen so that their errors cancel (Yoshida, 6th order).
const Y = [0.784513610477560, 0.235573213359357, -1.17767998417887]; Y.push(1 - 2 * (Y[0] + Y[1] + Y[2]), Y[2], Y[1], Y[0]);
function pace(s, m) {                               // shortest time scale of any pair, in years
  let q = 1e-6;
  for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
    const x = s[4 * j] - s[4 * i], y = s[4 * j + 1] - s[4 * i + 1], u = s[4 * j + 2] - s[4 * i + 2], w = s[4 * j + 3] - s[4 * i + 3];
    if (!x && !y && !u && !w) continue;             // exactly on top of each other: no force between them
    const r2 = x * x + y * y + SOFT2; q = Math.max(q, G * (m[i] + m[j]) / (r2 * Math.sqrt(r2)) + (u * u + w * w) / r2);
  }
  return 1 / Math.sqrt(q);
}
function advance(s, m, time, fine = 0.04) { while (time > 0) { let h = fine * pace(s, m); if (h >= time * (1 - 1e-9)) h = time; leapfrog(s, m, h, 7, Y); time -= h; } }

const signature = b => b.map(q => [q.mass, q.x, q.y, q.vx, q.vy].join()).join(';');

// One full cycle, sampled more often where the bodies move fast. Playback starts from the sample before
// and integrates the rest, so position, speed and energy are right at every moment, not only on samples.
function precompute(bodies, duration) {
  const s = pack(bodies), m = solar(bodies), n = s.length, times = [0], states = [s.slice()];
  for (let t = 0; t < duration;) {
    let h = Math.min(duration / 1500, 0.12 * pace(s, m)); if (t + h > duration * (1 - 1e-9)) h = duration - t;
    advance(s, m, h); t = h === duration - t ? duration : t + h; times.push(t); states.push(s.slice());
  }
  states[states.length - 1] = states[0];            // the loop is closed: what is left is under 1e-3 AU
  const frames = new Float64Array(states.length * n); states.forEach((q, k) => frames.set(q, k * n));
  return { duration, frames, times, n, m, S: states.length - 1, signature: signature(bodies) };
}
function playAt(o, time, s) {
  time %= o.duration; let a = 0, b = o.S;
  while (b - a > 1) { const c = (a + b) >> 1; o.times[c] <= time ? a = c : b = c; }
  for (let i = 0; i < o.n; i++) s[i] = o.frames[a * o.n + i];
  advance(s, o.m, time - o.times[a]);
}

function build(key) {                              // bodies, zoom, accuracy, cycle length
  if (key === 'solar') {                            // make_solar_system() of gravity_sim.py, with no net drift; it runs on live physics
    const b = [['Sun', 1, 0, 13, [255, 208, 75]], ['Earth', 3.003e-6, 1, 6, [80, 150, 255]], ['Mars', 3.227e-7, 1.524, 5, [220, 100, 65]], ['Jupiter', 9.545e-4, 5.203, 9, [218, 178, 125]]]
      .map(([name, mass, d, r, c]) => body(name, mass / EARTH, d, 0, 0, d && Math.sqrt(G / d), r, c)), all = b.reduce((a, q) => a + q.mass, 0);
    for (const k of ['x', 'y', 'vx', 'vy']) { const mean = b.reduce((a, q) => a + q.mass * q[k], 0) / all; for (const q of b) q[k] -= mean; }
    return [b, 45, 10, null];
  }
  const m = SUN * EARTH, U = Math.sqrt(G * m), orange = [255, 155, 85], pale = [255, 235, 135];
  const three = (x, y, a, b) => [body('Sun A', SUN, x, y, a * U, b * U, 13, C[4]), body('Sun B', SUN, -x, -y, a * U, b * U, 13, orange), body('Sun C', SUN, 0, 0, -2 * a * U, -2 * b * U, 13, pale)];
  if (key === 'figure8') return [three(-0.97000436, 0.24308753, 0.4662036850, 0.4323657300), 250, 30, 6.32591398 / U];
  // FIX: V6.5's published velocities and periods, with more digits, so that each loop closes by itself.
  // SOURCE for "linearly stable", moth I and II: Dmitrašinović, Hudomal, Shibayama & Sugita 2018, J. Phys. A 51, 315101, arXiv 1705.03728,
  // Table II: angles 0.159013 and 0.491881 of a full turn for moth I, 0.108451 and 0.088631 for moth II. These starts give the same to 2e-5.
  const exotic = {
    moth1: [0.464445183433, 0.396060013345, 245, 14.894305622562], moth2: [0.439165895432, 0.452967652433, 245, 28.669269835449],
    butterfly3: [0.405915476918, 0.230162193269, 255, 13.867106820206], butterfly1: [0.306890696865, 0.125503678191, 255, 6.234644083555],
    goggles: [0.083300351756, 0.127888624784, 250, 10.464847484599], dragonfly: [0.080588980925, 0.588835601396, 245, 21.272350674566],
    yin_yang: [0.282698930856, 0.327208283605, 255, 10.963246393486] }[key];
  if (exotic) return [three(-1, 0, exotic[0], exotic[1]), exotic[2], 50, exotic[3] / U];
  if (key === 'circumbinary') {
    const d = 0.5, v = Math.sqrt(G * m / (2 * d)), T = 2 * Math.PI / (v / (d / 2)), R = d * 15 ** (2 / 3) * 1.001415226;   // FIX: two Suns pull slightly harder than one of double mass
    return [[body('Sun A', SUN, -d / 2, 0, 0, -v, 13, C[4]), body('Sun B', SUN, d / 2, 0, 0, v, 13, [255, 150, 80]), body('Tatooine', 1, R, 0, 0, 1.002313639 * Math.sqrt(G * 2 * m / R), 6, C[0])], 145, 12, 15 * T];
  }
  const mj = 317.8 * EARTH, d = 5.203, M = m + mj, mu = mj / M, w = Math.sqrt(G * M / d ** 3), lx = (0.5 - mu) * d, ly = Math.sqrt(3) * d / 2;
  return [[body('Sun', SUN, -mu * d, 0, 0, -w * mu * d, 14, C[4]), body('Jupiter', 317.8, (1 - mu) * d, 0, 0, w * (1 - mu) * d, 10, C[3]), body('Trojan Earth', 1, lx, ly, -w * ly, w * lx, 6, C[6])], 78, 12, 2 * Math.PI / w];
}
const largest = b => b.reduce((k, q, i) => q.mass > b[k].mass ? i : k, 0);
function uniqueName(base, b) { let n = base, k = 2; while (b.some(q => q.name === n)) n = base + ' ' + k++; return n; }
function addPreset(name, b, cam) {
  const [mass, dist, r, color] = PRESETS[name]; let x = cam[0], y = cam[1], vx = 0, vy = 0;
  const taken = (near = 0.05) => b.some(q => Math.hypot(q.x - x, q.y - y) < near), M = mass * EARTH;
  const circle = (c, d, push) => {
    let k = b.length;                               // FIX: the next free angle, never on top of another body
    do { const q = (k++ * 47 % 360) * Math.PI / 180, v = Math.sqrt(G * (c.mass * EARTH + push) / d);
      x = c.x + d * Math.cos(q); y = c.y + d * Math.sin(q); vx = c.vx - v * Math.sin(q); vy = c.vy + v * Math.cos(q); } while (taken(Math.min(0.05, d / 4)) && k < b.length + 360);
  };
  const earth = name === 'Moon' && b.filter(q => /^Earth/.test(q.name)).pop();
  if (earth) circle(earth, dist, M);                // FIX: the Moon circles Earth, not the Sun
  else if (b.length && name !== 'Sun') circle(b[largest(b)], Math.max(dist, 0.25), 0);
  else if (b.length && taken()) {                   // FIX: V6.5 put this Sun exactly on the first one
    const c = b[largest(b)], ox = c.vx, oy = c.vy; circle(c, 2, M);
    const f = M / (M + c.mass * EARTH), ux = f * (vx - ox), uy = f * (vy - oy);
    for (const q of b) { q.vx -= ux; q.vy -= uy; } vx -= ux; vy -= uy;   // the pair turns about its middle
  }
  return body(uniqueName(name, b), mass, x, y, vx, vy, r, color);
}
// A planet placed mid-run, as in gravity_sim.py: a circular orbit round the most massive body, and nothing if the
// spot is within 0.15 AU of it. The new body's own mass counts too, which matters once it is as heavy as a star.
function placeSpeed(s, m, x, y, mass) {
  let c = 0; for (let i = 1; i < m.length; i++) if (m[i] > m[c]) c = i;
  const dx = x - s[4 * c], dy = y - s[4 * c + 1], d = Math.hypot(dx, dy); if (d < 0.15) return null;
  const v = Math.sqrt(G * (m[c] + mass) / d); return [s[4 * c + 2] - dy / d * v, s[4 * c + 3] + dx / d * v];
}
// A tapped body gets all of the circular speed and the central body none, so a heavy one would carry the whole system
// off with it. This takes that shared drift out of every body: one velocity subtracted from all of them, so the center
// of mass keeps the motion it had and nothing changes in how the bodies move relative to each other.
function steady(s, m, v, mass) {
  let all = 0, p = 0, q = 0; m.forEach((k, i) => { all += k; p += k * s[4 * i + 2]; q += k * s[4 * i + 3]; });
  const f = mass / (all + mass), u = f * (v[0] - p / all), w = f * (v[1] - q / all);
  for (let i = 0; i < m.length; i++) { s[4 * i + 2] -= u; s[4 * i + 3] -= w; }
  return [v[0] - u, v[1] - w];
}
// Follows the largest body, or the middle of a group that ties for largest.
function anchor(s, m) {
  if (!m.length) return { x: 0, y: 0, tied: [] };
  const top = Math.max(...m), tied = m.map((q, i) => i).filter(i => m[i] >= top * (1 - 1e-12));
  return { x: tied.reduce((a, i) => a + s[4 * i], 0) / tied.length, y: tied.reduce((a, i) => a + s[4 * i + 1], 0) / tied.length, tied };
}
const Engine = { SYSTEMS, build, precompute, playAt, leapfrog, advance, pace, placeSpeed, steady, body, energy, pack, solar, addPreset, anchor };
if (typeof module !== 'undefined') module.exports = Engine;
if (typeof document === 'undefined') return;

// ---------- state ----------
const $ = id => document.getElementById(id);
let bodies = [], sel = null, cam = [0, 0], zoom = 90, size = 1, orbit = null, mode = 'editor';
let start = [], cast = [], s, m, loop = null, playback = null, playTime = 0, paused = false, trails = true, elapsed = 0, speed = 1, e0 = 0, owedTime = 0, late = false, names = true, pick = null;   // pick: a body tapped in the simulation, to follow it
// start: the set-up that Reset goes back to; cast: the bodies in the run, with any added on the way; loop: the preset's cached cycle
let glide = [0, 0];                                  // how far the view still has to move to a new largest body, in AU
let aim = null, newMass = 1, doublings = 0;                        // a planet being placed in the running simulation, and its mass in Earths
const status = t => { $('status').textContent = t; };
const rgb = c => `rgb(${c})`;
const forget = () => { orbit = null; };             // an edited preset goes back to live physics

// ---------- drawing ----------
const view = id => ({ cv: $(id), ctx: $(id).getContext('2d'), W: 0, H: 0, k: 1 });
const E = view('ecv'), S = view('scv');
function fitCanvas(v, refW, refH) {
  const r = v.cv.parentNode.getBoundingClientRect(), c = v.cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  v.W = c.width; v.H = r.height;                    // the open side bar takes some of the width, not of the scale
  v.cv.width = Math.round(v.W * d); v.cv.height = Math.round(v.H * d); v.ctx.setTransform(d, 0, 0, d, 0, 0);
  v.k = Math.min(1, r.width / refW, v.H / refH);        // smaller windows show the same stretch of space
}
const sizes = () => { fitCanvas(E, 700, 560); fitCanvas(S, 760, 760); };
const px = (v, c) => { const z = zoom * v.k; return { z, X: x => v.W / 2 + (x - c[0]) * z, Y: y => v.H / 2 - (y - c[1]) * z }; };
const FONT = '13px Consolas,Menlo,"DejaVu Sans Mono",monospace';
const radius = (b, v) => Math.max(1, Math.round(b.r * size * Math.max(0.6, v.k)));
function dot(ctx, x, y, r, c) { ctx.fillStyle = rgb(c); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
function ring(ctx, x, y, r) { ctx.strokeStyle = '#5fa5ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); }

function arrow(ctx, x, y, u, w, c) {
  const L = Math.hypot(u, w); ctx.strokeStyle = ctx.fillStyle = rgb(c); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + u, y + w); ctx.stroke();
  if (L >= 1) { const a = u / L, b = w / L; ctx.beginPath(); ctx.moveTo(x + u, y + w); ctx.lineTo(x + u - a * 9 - b * 5, y + w - b * 9 + a * 5); ctx.lineTo(x + u - a * 9 + b * 5, y + w - b * 9 - a * 5); ctx.fill(); }
}
const SPAN = 0.08;                                  // an arrow shows this many years of travel, as in V6.5
const LAUNCH = 3 * SPAN;                            // launching mid-run: the same pull gives a third of the speed
const HEAVIEST = 1000 * SUN;                        // new planets go up to 1,000 Suns; Newton's gravity is still good there
// Where a body's arrow ends on screen, what a pixel of it is worth, and where to grab it.
function tip(b) {
  const { z, X, Y } = px(E, cam), x = X(b.x), y = Y(b.y), L = Math.hypot(b.vx, b.vy) * SPAN * z, k = L > 130 ? 130 / L : 1, u = b.vx * SPAN * z * k, w = -b.vy * SPAN * z * k, r = radius(b, E), least = r + 24, now = L * k;
  const grab = now >= least ? [x + u, y + w] : now >= 1 ? [x + u / now * least, y + w / now * least] : [x, y - least];
  return { x, y, u, w, r, length: now, grab, worth: 1 / (SPAN * z * k) };
}
function drawEditor() {
  const { ctx, W, H } = E, { z, X, Y } = px(E, cam);
  ctx.fillStyle = '#080a14'; ctx.fillRect(0, 0, W, H);
  const raw = 90 / z, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p, step = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
  const line = (a, b, c, d, axis) => { ctx.strokeStyle = axis ? 'rgb(35,43,68)' : 'rgb(25,31,50)'; ctx.lineWidth = axis ? 2 : 1; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
  for (let i = Math.floor((cam[0] - W / 2 / z) / step); i * step <= cam[0] + W / 2 / z; i++) line(X(i * step), 0, X(i * step), H, i === 0);
  for (let i = Math.floor((cam[1] - H / 2 / z) / step); i * step <= cam[1] + H / 2 / z; i++) line(0, Y(i * step), W, Y(i * step), i === 0);
  ctx.font = FONT; ctx.textBaseline = 'top';
  bodies.forEach((b, i) => {
    const q = tip(b), { x, y, r } = q, held = drag && drag.moved && drag.aim === i; if (held && (b.vx || b.vy)) { q.u = drag.last[0] - x; q.w = drag.last[1] - y; q.grab = drag.last; }
    arrow(ctx, x, y, q.u, q.w, b.color);
    if (i === sel) { ctx.strokeStyle = '#5fa5ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.grab[0], q.grab[1], 7, 0, 7); ctx.stroke(); }
    if (i === sel) ring(ctx, x, y, r + 7);
    dot(ctx, x, y, r, b.color); ctx.fillText(b.name, x + r + 6, y - r - 4);
  });
  ctx.fillStyle = 'rgb(164,175,200)'; ctx.fillText(`grid: ${+step.toPrecision(3)} AU`, 12, H - 22);
  if (!bodies.length) { ctx.textAlign = 'center'; ctx.font = '700 ' + (W < 560 ? 14 : 18) + 'px "Segoe UI",system-ui,sans-serif'; ctx.fillText('No bodies yet. Open Orbit gallery or choose a body.', W / 2, H / 2 - 9); ctx.textAlign = 'left'; }
  if (drag && drag.moved && (drag.i ?? drag.aim) != null) { const b = bodies[drag.i ?? drag.aim], n = v => +v.toPrecision(4), t = drag.i != null ? `x=${+b.x.toPrecision(5)} AU, y=${+b.y.toPrecision(5)} AU` : W < 560 ? `v=${n(Math.hypot(b.vx, b.vy))} AU/year` : `v=${n(Math.hypot(b.vx, b.vy))} AU/year (vx=${n(b.vx)}, vy=${n(b.vy)})`; ctx.font = '15px Consolas,Menlo,monospace'; ctx.fillStyle = 'rgb(12,15,28)'; ctx.fillRect(6, 37, ctx.measureText(t).width + 16, 27); ctx.fillStyle = '#ebeef7'; ctx.fillText(t, 14, 43); }
}
const sci = v => (v < 0 ? '-' : '+') + Math.abs(v).toExponential(2).replace(/e([+-])(\d)$/, 'e$10$2');
function drawSim() {
  const { ctx, W, H } = S, a = pick === null ? anchor(s, m) : { x: s[4 * pick], y: s[4 * pick + 1], tied: [pick] }, { X, Y } = px(S, [a.x + glide[0], a.y + glide[1]]);
  ctx.fillStyle = '#080a14'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgb(35,43,68)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(W, Y(0)); ctx.moveTo(X(0), 0); ctx.lineTo(X(0), H); ctx.stroke();
  // Paths are drawn as seen from the followed body once one is picked; otherwise in space, as in V6.5.
  if (trails) cast.forEach((b, i) => {
    ctx.strokeStyle = rgb(b.color); ctx.beginPath(); const f = pick, ox = f === null ? 0 : a.x, oy = f === null ? 0 : a.y;
    if (playback) for (let k = 0, q = 0; k <= playback.S; k++, q += playback.n) { const F = playback.frames; ctx.lineTo(X(F[q + 4 * i] - (f === null ? 0 : F[q + 4 * f]) + ox), Y(F[q + 4 * i + 1] - (f === null ? 0 : F[q + 4 * f + 1]) + oy)); }
    else if (b.trail.length) { for (let k = 0; k < b.trail.length; k += 2) ctx.lineTo(X(b.trail[k] + ox), Y(b.trail[k + 1] + oy)); ctx.lineTo(X(s[4 * i]), Y(s[4 * i + 1])); }
    ctx.stroke();
  });
  ctx.font = FONT; ctx.textBaseline = 'top';
  cast.forEach((b, i) => { const x = X(s[4 * i]), y = Y(s[4 * i + 1]), r = radius(b, S); if (i === a.tied[0]) ring(ctx, x, y, r + 7); dot(ctx, x, y, r, b.color); if (names) ctx.fillText(b.name, x + r + 6, y - r - 4); });
  if (aim) {
    const r = newRadius(), c = aim.color, [x, y] = aim.from, u = aim.to[0] - x, w = aim.to[1] - y, far = Math.hypot(u, w) > 8;
    if (far) arrow(ctx, x, y, u, w, c); dot(ctx, x, y, Math.max(1, Math.round(r * size * Math.max(0.6, S.k))), c);
    ctx.fillText(far ? `${+(Math.hypot(u, w) / (LAUNCH * zoom * S.k)).toPrecision(3)} AU/year` : names ? 'Planet ' + cast.length : '', Math.min(x + r + 6, W - 110), y + r + 4);
  }
  const drift = e0 ? (energy(s, m) - e0) / Math.abs(e0) : 0;
  $('hud').textContent = [aim ? 'TIME STOPPED' : paused ? 'PAUSED' : 'RUNNING', `Bodies: ${m.length}`, `Elapsed: ${elapsed.toFixed(3)} years`, `Speed: ${speed}x${late ? ' (slowed: close pass)' : ''}`, `Following: ${a.tied.length > 1 ? a.tied.length + ' equal-largest bodies' : cast[a.tied[0]].name}`,
    `Zoom: ${zoom.toFixed(1)} px/AU`, playback ? 'Playback: PRECOMPUTED' : 'Playback: LIVE PHYSICS', `New planet mass: ${newMass < 0.1 * SUN ? +newMass.toPrecision(6) + ' Earth masses' : +(newMass / SUN).toPrecision(3) + ' Suns'}`, `Relative energy drift: ${sci(drift)}`].join('\n');
}

// ---------- editor controls ----------
const FIELDS = [['name', 'Name'], ['mass', 'Mass (Earth masses)'], ['x', 'Initial x (AU)'], ['y', 'Initial y (AU)'], ['vx', 'Initial vx (AU/year)'], ['vy', 'Initial vy (AU/year)']];
for (const [k, label] of FIELDS) {
  const l = document.createElement('label'), e = document.createElement('input'); l.textContent = label; e.id = 'f-' + k; e.type = 'text'; e.autocomplete = 'off'; e.spellcheck = false; l.append(e); $('fields').append(l);
  e.oninput = () => {
    if (sel === null) return;
    const v = k === 'name' ? e.value.trim() : Number(e.value.trim() || NaN), ok = k === 'name' ? v !== '' : Number.isFinite(v) && (k !== 'mass' || v > 0);
    e.classList.toggle('bad', !ok); if (k !== 'name') forget(); if (ok) { bodies[sel][k] = v; head(); }
  };
  e.onblur = load; e.onkeydown = q => { if (q.key === 'Enter') e.blur(); };
}
for (const name of Object.keys(PRESETS)) {
  const b = document.createElement('button'); b.textContent = name; if (name === 'Custom') b.className = 'primary';
  b.onclick = () => { forget(); const n = addPreset(name, bodies, cam); bodies.push(n); sel = bodies.length - 1; const c = bodies[largest(bodies)]; cam = [c.x, c.y]; status(`Added ${n.name}.` + (name === 'Moon' && bodies.some(q => /^Earth/.test(q.name)) ? ' It hides behind Earth: start, tap Earth, zoom in.' : '')); refresh(); };
  $('add').append(b);
}
for (const [key, title, tag, text] of SYSTEMS) {
  const b = document.createElement('button'), h = document.createElement('h3'), t = document.createElement('b'), d = document.createElement('span');
  h.textContent = title; t.textContent = tag; t.className = tag; h.append(t); d.textContent = text; d.className = 'muted'; b.append(h, d); b.dataset.k = key;
  b.onclick = () => {
    let T; [bodies, zoom, , T] = build(key); sel = 0; center(); orbit = T && precompute(bodies, T); $('gallery').hidden = true;
    if (mode === 'simulation') { begin(); return; }  // picked while running: it starts at once
    status(orbit ? `Loaded and precalculated ${title}. Editing a body will switch to live physics.` : `Loaded ${title}.`); refresh();
  };
  $('cards').append(b);
}
function center() { const a = anchor(pack(bodies), solar(bodies)); cam = [a.x, a.y]; }
const show = v => Number.isInteger(v) && Math.abs(v) < 1e16 ? v + '.0' : String(v);
function head() {
  const b = bodies[sel]; $('bname').textContent = b ? b.name : 'None';
  $('bsum').textContent = b ? `${+b.mass.toPrecision(6)} Earth masses` : 'Add or click a body to edit it.'; $('bsum').style.color = b ? rgb(b.color) : '';
}
function load() { const b = bodies[sel]; for (const [k] of FIELDS) { const e = $('f-' + k); e.disabled = !b; if (e === document.activeElement) continue; e.classList.remove('bad'); e.value = !b ? '' : k === 'name' ? b.name : show(b[k]); } }
const toT = z => Math.log(z / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM), fromT = t => MIN_ZOOM * (MAX_ZOOM / MIN_ZOOM) ** t;
function sliders() { for (const q of ['e', 's']) { $(q + 'zoom').value = toT(zoom); $(q + 'size').value = size; $(q + 'zooml').textContent = `Zoom: ${zoom.toFixed(1)} px/AU`; $(q + 'sizel').textContent = `Body size: ${size.toFixed(2)}x`; } }
function refresh() { head(); load(); sliders(); $('duplicate').disabled = $('delete').disabled = sel === null; $('start').disabled = $('clear').disabled = !bodies.length; }
for (const q of ['e', 's']) { $(q + 'zoom').oninput = e => { zoom = fromT(+e.target.value); sliders(); }; $(q + 'size').oninput = e => { size = +e.target.value; sliders(); }; }
$('duplicate').onclick = () => { forget(); const b = clone(bodies[sel]); b.name = uniqueName(b.name, bodies); b.x += 0.15; b.y += 0.15; b.color = C[Math.floor(Math.random() * C.length)]; bodies.push(b); sel = bodies.length - 1; status(`Duplicated as ${b.name}.`); refresh(); };
$('delete').onclick = () => { forget(); const [b] = bodies.splice(sel, 1); sel = bodies.length ? Math.min(sel, bodies.length - 1) : null; status(`Deleted ${b.name}.`); refresh(); };
$('center').onclick = () => { center(); status('Centered on the largest-mass body.'); };
$('clear').onclick = () => { forget(); bodies = []; sel = null; cam = [0, 0]; status('Cleared all bodies.'); refresh(); };
$('open').onclick = $('sopen').onclick = e => { $('gallery').hidden = false; e.currentTarget.blur(); }; $('close').onclick = () => { $('gallery').hidden = true; };

const notch = e => -Math.max(-1, Math.min(1, e.deltaY * (e.deltaMode ? 0.4 : 0.01)));   // one wheel click = one step, trackpads scroll smoothly
// The nearest body under the pointer; of bodies drawn within 4 pixels of each other, the heaviest.
function under(p, e, list, where) {
  const near = list.map((b, i) => { const [x, y] = where(b, i); return { i, b, d: Math.hypot(p[0] - x, p[1] - y) }; }).filter(q => q.d <= Math.max(q.b.r + 8, e.pointerType === 'touch' ? 24 : 13)).sort((a, b) => a.d - b.d);
  return near.length ? near.filter(q => q.d < near[0].d + 4).reduce((a, q) => q.b.mass > a.b.mass ? q : a).i : null;
}
let drag = null; const ptr = new Map();
const at = (v, e) => { const r = v.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const world = p => { const { z } = px(E, cam); return [(p[0] - E.W / 2) / z + cam[0], -(p[1] - E.H / 2) / z + cam[1]]; };
function zoomAt(p, z) { const a = world(p); zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)); const b = world(p); cam = [cam[0] + a[0] - b[0], cam[1] + a[1] - b[1]]; sliders(); }
E.cv.addEventListener('pointerdown', e => {
  e.preventDefault(); if (document.activeElement) document.activeElement.blur(); E.cv.setPointerCapture(e.pointerId); const p = at(E, e); ptr.set(e.pointerId, p);
  if (ptr.size > 1) { drag = null; return; }
  drag = { last: p };
  if (e.button === 2) return;
  const { X, Y } = px(E, cam); const hit = under(p, e, bodies, b => [X(b.x), Y(b.y)]);
  // The arrow of the selected body, or any arrow long enough to see, unless a body is nearer.
  let arm = null, near = e.pointerType === 'touch' ? 26 : 13; if (hit !== null) near = Math.min(near, Math.hypot(p[0] - X(bodies[hit].x), p[1] - Y(bodies[hit].y)));
  bodies.forEach((b, i) => { const q = tip(b), d = Math.hypot(p[0] - q.grab[0], p[1] - q.grab[1]); if ((i === sel || q.length > q.r + 24) && d < near) { near = d; arm = i; } });
  if (arm !== null) { sel = arm; drag = { aim: arm, worth: tip(bodies[arm]).worth, from: p, last: p }; refresh(); }
  else if (hit !== null) { sel = hit; const w = world(p); drag = { i: hit, dx: bodies[hit].x - w[0], dy: bodies[hit].y - w[1], from: p }; refresh(); }
  else if (e.pointerType === 'mouse') drag = null;
});
E.cv.addEventListener('pointermove', e => {
  if (!ptr.has(e.pointerId)) return; const p = at(E, e), o = ptr.get(e.pointerId); ptr.set(e.pointerId, p);
  if (ptr.size === 2) { const q = [...ptr].find(([id]) => id !== e.pointerId)[1]; zoomAt([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], zoom * Math.hypot(p[0] - q[0], p[1] - q[1]) / Math.max(10, Math.hypot(o[0] - q[0], o[1] - q[1]))); return; }
  if (!drag) return;
  if (drag.aim != null) {                           // pull the arrow: its length and direction are the velocity
    if (!drag.moved && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) < 3) return; if (!drag.moved) forget(); drag.moved = true; drag.last = p;
    const b = bodies[drag.aim], q = tip(b), u = p[0] - q.x, w = p[1] - q.y, still = Math.hypot(u, w) <= q.r + 5; b.vx = still ? 0 : u * drag.worth; b.vy = still ? 0 : -w * drag.worth; load(); return;
  }
  if (drag.i != null) { if (!drag.moved && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) < 3) return; if (!drag.moved) forget(); drag.moved = true; const w = world(p), b = bodies[drag.i]; b.x = w[0] + drag.dx; b.y = w[1] + drag.dy; load(); }
  else { const { z } = px(E, cam); cam = [cam[0] - (p[0] - drag.last[0]) / z, cam[1] + (p[1] - drag.last[1]) / z]; drag.last = p; }
});
const up = e => { if (drag && drag.moved) status(`Updated ${bodies[drag.i ?? drag.aim].name}.`); ptr.delete(e.pointerId); drag = null; };
E.cv.addEventListener('pointerup', up); E.cv.addEventListener('pointercancel', up); E.cv.addEventListener('contextmenu', e => e.preventDefault());
E.cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(at(E, e), zoom * 1.18 ** notch(e)); }, { passive: false });
// Scrolling sets the new planet's mass, doubling or halving it as [ and ] do; with Ctrl, or a trackpad pinch, it zooms.
// Up means heavier. A mouse wheel turned up reports up, but trackpads (and any device with natural scrolling) report
// fingers moving up as scrolling down, so their direction is flipped. Whole wheel clicks (120 units) tell the two
// apart, judged at the start of each scroll.
let rolled = 0, flip = 1, lastRoll = -1e9;
function upward(e) {
  if (e.timeStamp - lastRoll > 250) { const click = e.deltaMode === 1 || (e.wheelDeltaY && Math.abs(e.wheelDeltaY) % 120 === 0); flip = e.webkitDirectionInvertedFromDevice === undefined ? (click ? 1 : -1) : e.webkitDirectionInvertedFromDevice ? -1 : 1; rolled = 0; }
  lastRoll = e.timeStamp; return flip * notch(e);
}
S.cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (!e.ctrlKey) { rolled += upward(e); while (rolled >= 0.99) { act.heavier(); rolled -= 1; } while (rolled <= -0.99) { act.lighter(); rolled += 1; } return; }
  zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * 1.18 ** notch(e))); sliders(); }, { passive: false });
const pinch = new Map(); let tap = null;
const middle = () => pick === null ? anchor(s, m) : { x: s[4 * pick], y: s[4 * pick + 1], tied: [pick] };
const centre = () => { const c = middle(); return { x: c.x + glide[0], y: c.y + glide[1], tied: c.tied }; };   // of the screen
// Velocity of the view itself, so that a launched body moves the way its arrow points on screen.
const drift = () => { const k = centre().tied; return [2, 3].map(q => k.reduce((a, i) => a + s[4 * i + q], 0) / k.length); };
const bodyAt = (p, e) => { const c = centre(), { X, Y } = px(S, [c.x, c.y]); return under(p, e, cast, (b, i) => [X(s[4 * i]), Y(s[4 * i + 1])]); };
const newRadius = () => Math.max(4, Math.min(14, Math.round(5 * Math.cbrt(newMass))));
function place() {
  const { from, to, color } = aim, { z } = px(S, [0, 0]), c = centre(), u = to[0] - from[0], w = to[1] - from[1]; aim = null;
  const x = c.x + (from[0] - S.W / 2) / z, y = c.y - (from[1] - S.H / 2) / z, d = drift();
  const dragged = Math.hypot(u, w) > 8; let v = dragged ? [d[0] + u / (LAUNCH * z), d[1] - w / (LAUNCH * z)] : placeSpeed(s, m, x, y, newMass * EARTH);   // dragged: launched; tapped: circular
  if (!v) return; if (!dragged) v = steady(s, m, v, newMass * EARTH);
  if (playback) { playback = null; speed = Math.min(speed, topSpeed()); cast.forEach((b, i) => { b.trail = []; mark(b, i); }); }   // a preset with a guest runs on live physics
  cast.push(body('Planet ' + cast.length, newMass, x, y, ...v, newRadius(), color)); s = Float64Array.from([...s, x, y, ...v]); m.push(newMass * EARTH); mark(cast[cast.length - 1], cast.length - 1); side();
  const k = middle(); glide = [c.x - k.x, c.y - k.y];   // a new largest body stays where it was tapped, and the view moves over to it
  e0 = energy(s, m);                                // the new planet brings energy: drift counts from here, as in the original
}
S.cv.addEventListener('pointerdown', e => {
  if (e.button) return; const p = at(S, e); pinch.set(e.pointerId, p); if (pinch.size > 1) { tap = aim = null; return; }
  if (S.cv.setPointerCapture) S.cv.setPointerCapture(e.pointerId);
  if (bodyAt(p, e) === null) { aim = { from: p, to: p, color: C[5 + Math.floor(Math.random() * 5)] }; tap = null; } else tap = p;
});
// Tap space to place a planet, or hold (time stops), drag its velocity and release.
// Tap a body to follow it, and again to go back to the largest one.
S.cv.addEventListener('pointerup', e => {
  const p = at(S, e); if (aim) { aim.to = p; place(); return; }
  if (!tap || Math.hypot(p[0] - tap[0], p[1] - tap[1]) > 8) return; tap = null; const hit = bodyAt(p, e); if (hit !== null) follow(hit === pick ? null : hit);
});
S.cv.addEventListener('pointercancel', () => { aim = null; });
S.cv.addEventListener('pointermove', e => { if (!pinch.has(e.pointerId)) return; const p = at(S, e), o = pinch.get(e.pointerId); pinch.set(e.pointerId, p); if (aim) aim.to = p; if (pinch.size !== 2) return; const q = [...pinch].find(([id]) => id !== e.pointerId)[1]; zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * Math.hypot(p[0] - q[0], p[1] - q[1]) / Math.max(10, Math.hypot(o[0] - q[0], o[1] - q[1])))); sliders(); });
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) S.cv.addEventListener(t, e => pinch.delete(e.pointerId));

// ---------- simulation controls ----------
function follow(i) { pick = i; glide = [0, 0]; cast.forEach((b, k) => { b.trail = []; mark(b, k); }); side(); }
// The side bar: planet names on or off, and which body to keep in the center.
function side() {
  if ($('side').hidden) return;
  $('snames').checked = names;
  $('follow').replaceChildren(...[null, ...cast.keys()].map(i => {
    const b = document.createElement('button'), c = document.createElement('i'); b.setAttribute('aria-pressed', String(i === pick));
    c.style.background = i === null ? 'transparent' : rgb(cast[i].color); b.append(c, i === null ? 'Largest body' : cast[i].name);
    b.onclick = () => { follow(i); const again = $('follow').children[i === null ? 0 : i + 1]; if (again) again.focus({ preventScroll: true }); }; return b;
  }));
}
function toggleSide(open) { $('side').hidden = !open; $('sim').classList.toggle('open', open); $('sedit').setAttribute('aria-expanded', String(open)); sizes(); side(); }
$('snames').onchange = e => { names = e.target.checked; e.target.blur(); };
$('sclose').onclick = () => toggleSide(false); $('sfull').onclick = () => act.setup();
function reset() {
  cast = start.map(clone); playback = loop; aim = null; glide = [0, 0]; if (pick !== null && pick >= cast.length) pick = null; speed = Math.min(speed, topSpeed());
  s = pack(cast); m = solar(cast); elapsed = 0; cast.forEach(mark);
  elapsed = 0; e0 = energy(s, m); paused = false; owedTime = 0; late = false; playTime = 0; side(); }
const topSpeed = () => playback ? 256 : 16;
$('start').onclick = begin;
function begin() {
  start = bodies.map(clone); loop = orbit && signature(bodies) === orbit.signature ? orbit : null; pick = null; reset();   // FIX: 256x no longer carries over into live physics
  mode = 'simulation'; $('editor').hidden = true; $('sim').hidden = false; sizes(); sliders(); side();
}
const act = {
  reset, pause: () => { paused = !paused; }, trails: () => { trails = !trails; cast.forEach((b, i) => { b.trail = []; if (trails) mark(b, i); }); },
  editor: () => toggleSide($('side').hidden),
  setup: () => { toggleSide(false); bodies = start.map(clone); sel = bodies.length ? 0 : null; center(); status(orbit ? 'Back in the editor. Cached playback remains available until a body is changed.' : 'Back in the editor using live physics.'); mode = 'editor'; $('sim').hidden = true; $('editor').hidden = false; sizes(); refresh(); },
  lighter: () => weigh(-1), heavier: () => weigh(1),
  faster: () => { speed = Math.min(speed * 2, topSpeed()); }, slower: () => { speed = Math.max(speed / 2, 0.125); }
};
for (const [id, a] of [['sreset', 'reset'], ['sedit', 'editor'], ['spause', 'pause'], ['sslow', 'slower'], ['sfast', 'faster'], ['strails', 'trails'], ['slight', 'lighter'], ['sheavy', 'heavier']]) $(id).onclick = e => { act[a](); e.currentTarget.blur(); };
function weigh(step) { doublings = Math.max(-10, Math.min(29, doublings + step)); newMass = Math.max(0.001, Math.min(HEAVIEST, 2 ** doublings)); }
// Holding [ or ] keeps going.
for (const [id, a] of [['slight', 'lighter'], ['sheavy', 'heavier']]) {
  let wait = 0; const stop = () => { clearTimeout(wait); }, again = () => { act[a](); wait = setTimeout(again, 120); };
  $(id).addEventListener('pointerdown', () => { stop(); wait = setTimeout(again, 450); }); for (const q of ['pointerup', 'pointerleave', 'pointercancel']) $(id).addEventListener(q, stop);
  $(id).addEventListener('contextmenu', e => e.preventDefault());
}
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('gallery').hidden) toggleSide(false); $('gallery').hidden = true; return; }
  if (mode !== 'simulation' || !$('gallery').hidden || e.ctrlKey || e.metaKey) return;
  const a = { ' ': 'pause', r: 'reset', e: 'editor', t: 'trails', '+': 'faster', '=': 'faster', '-': 'slower', '[': 'lighter', ']': 'heavier' }[e.key.toLowerCase()]; if (a === 'pause' && e.target.closest && e.target.closest('#side')) return; if (a) { e.preventDefault(); act[a](); }
});

const BASE = 1 / 365.25 / 4, GAP = 24 * BASE;        // GAP: V6.5's time between trail points at 1x
const seen = (i, k) => s[4 * i + k] - (pick === null ? 0 : s[4 * pick + k]);
const heading = i => Math.atan2(seen(i, 3), seen(i, 2));
function mark(b, i) { b.trail.push(seen(i, 0), seen(i, 1)); b.seen = elapsed; b.way = heading(i); const most = 2 * Math.max(600, Math.min(2 * TRAIL, Math.floor(6 * TRAIL / cast.length))); if (b.trail.length > most) b.trail.splice(0, 2); }
// FIX: trail points follow the path (every 2.5 degrees of turning), not the screen frames, so fast runs stay smooth.
function trace() {
  cast.forEach((b, i) => { const turn = Math.abs(heading(i) - b.way); if (elapsed - b.seen >= GAP * 0.999 || Math.min(turn, 2 * Math.PI - turn) > 0.044) mark(b, i); });
}
function tick(until) {
  if (mode !== 'simulation' || paused || aim || !$('gallery').hidden) return;   // time waits while you aim or pick an orbit
  const dt = BASE * 12 * speed;
  if (playback) { elapsed += dt; playTime = (playTime + dt) % playback.duration; playAt(playback, playTime, s); return; }
  owedTime = Math.min(owedTime + dt, 3 * dt);
  while (owedTime > 0 && performance.now() < until) {   // never locks up the page
    const h = Math.min(owedTime, GAP, 0.06 * pace(s, m)); advance(s, m, h, 0.08); elapsed += h; owedTime -= h; if (trails) trace();
  }
  late = owedTime > 2 * dt;
}
let last = 0, owed = 0;
function frame(now) {
  if (!aim) { const k = Math.exp((last - now) / 350); glide = Math.hypot(...glide) * k * zoom < 0.2 ? [0, 0] : [glide[0] * k, glide[1] * k]; }
  owed = Math.min(3, owed + (now - last) * 0.06); last = now;     // 60 ticks a second, as in the Python
  const until = performance.now() + 14; while (owed >= 0.99) { tick(until); owed -= 1; }
  mode === 'editor' ? drawEditor() : drawSim();
  requestAnimationFrame(frame);
}
if (matchMedia('(pointer:coarse)').matches) $('ehint').textContent = 'Drag a body to move it, its arrow to launch it, space to pan, pinch to zoom';
addEventListener('resize', sizes); [bodies, zoom] = build('solar'); sel = 0; begin(); requestAnimationFrame(frame);   // opens on the running solar system, as the original does
})();
