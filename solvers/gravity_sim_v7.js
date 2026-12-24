/* Solver 3, 4, 5, 7, 8 and 37 on the Solver map. Global GravityV7, or require() in Node.
   Lines 1 to 350 of gravity_sim_v7.js (main, 9bc1cab), unchanged,
   without the sim's own opening "(function () {".
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
// Gravity Sim V7. Grown from the browser version of V6.5 (gravity_sim_v6_5.py): same force law, units and integrator.
// New in V7: bodies have a real radius, two bodies whose surfaces touch become one (mass and momentum added),
// and a full solar system with its asteroid belt. Differences between V6.5 and its Python file are marked FIX.
'use strict';
const EARTH = 3.003e-6, G = 4 * Math.PI ** 2, SOFT2 = 1e-5 ** 2, TRAIL = 1800, SUN = 332946;
const MIN_ZOOM = 2, MAX_ZOOM = 1e6;     // close enough to see Earth at its real size
const KM = 149597870.7, RE = 6371.0084 / KM;         // one AU in km; Earth's mean radius in AU
const C = [[80, 155, 255], [195, 200, 210], [230, 105, 70], [220, 180, 125], [255, 210, 80], [175, 125, 255], [90, 225, 180], [255, 125, 180], [240, 225, 105], [100, 210, 245]];
const PRESETS = { Earth: [1, 1, 6, C[0]], Moon: [0.0123, 0.00257, 4, C[1]], Mars: [0.1074, 1.524, 5, C[2]], Jupiter: [317.8, 5.203, 10, C[3]], Sun: [SUN, 0, 14, C[4]], Custom: [1, 2, 6, C[5]] };
const SYSTEMS = [
  ['full', 'Full Solar System', 'REAL', 'Every planet where it is today, plus Ceres, Pluto, the asteroid belt, Jupiter\u2019s Trojans and the Kuiper belt.'],
  ['solar', 'Solar System', 'ROBUST', 'Sun, Earth, Mars and Jupiter, as in the original simulation.'],
  ['crash', 'Two Suns Collide', 'COLLISION', 'A Sun and a half Sun fall together from rest and merge. A planet watches.'],
  ['figure8', 'Three-Sun Figure Eight', 'STABLE', 'The classic choreography: all three Suns share one figure-eight.'],
  ['moth1', 'Moth I', 'STABLE', 'A broad winged weave with three equal Suns and zero net momentum.'],
  ['moth2', 'Moth II', 'STABLE', 'A longer, denser moth-family orbit with repeated interlocking loops.'],
  ['butterfly3', 'Butterfly III', 'PERIODIC', 'A compact multi-lobed butterfly with dramatic close approaches. Real Suns would touch here, so it plays as point masses.'],
  ['butterfly1', 'Butterfly I', 'PERIODIC', 'A trefoil-like butterfly; exact and beautiful, but numerically sensitive.'],
  ['goggles', 'Goggles', 'PERIODIC', 'Two lens-shaped loops linked by rapid close passes through the center.'],
  ['dragonfly', 'Dragonfly', 'PERIODIC', 'Sharp wings, fast turns, and the closest encounters here. Real Suns would touch, so it plays as point masses.'],
  ['yin_yang', 'Yin-Yang I', 'PERIODIC', 'Interlocked lobes that trade places around a common center.'],
  ['circumbinary', 'Tatooine System', 'ROBUST', 'A planet circles outside a close binary pair of Suns.'],
  ['trojan', 'Trojan Earth', 'ROBUST', "Earth rides near Jupiter's L4 point, sixty degrees ahead."]];

// ---------- physics ----------
// Real radius in AU from a mass in Earths, for bodies without a measured one. Chen & Kipping (2017) fitted these slopes
// to real worlds and stars up to about one Sun; above that the slope is that of heavier main-sequence stars (0.54; published fits run
// from 0.52 to 0.64). No star is known beyond a few hundred Suns, so up there it is only an extrapolation.
const JOINTS = [[2.04, 0.279], [0.414 * 317.8, 0.589], [0.08 * SUN, -0.044], [SUN, 0.881], [Infinity, 0.54]];
function bulk(mass) {
  let R = 1.008, at = 1; for (const [end, slope] of JOINTS) { const to = Math.min(mass, end); R *= (to / at) ** slope; at = to; if (mass <= end) break; }
  return R * RE;
}
const REAL = { Sun: 695700, Mercury: 2439.4, Venus: 6051.8, Earth: 6371.0084, Moon: 1737.4, Mars: 3389.5, Ceres: 469.7, Jupiter: 69911, Saturn: 58232, Uranus: 25362, Neptune: 24622, Pluto: 1188.3 };   // mean radii in km
// r is only the size of the dot in pixels; R is the real radius, the one that counts in a collision.
const body = (name, mass, x, y, vx, vy, r, color, R = bulk(mass)) => ({ name, mass, x, y, vx, vy, r, color, R, trail: [] });
const real = (name, b) => { b.R = REAL[name] / KM; return b; };
const clone = b => ({ ...b, trail: [] });
const pack = b => Float64Array.from(b.flatMap(q => [q.x, q.y, q.vx, q.vy]));
const solar = b => b.map(q => q.mass * EARTH);

// nb: how many of the bodies are full ones. The rest (belt asteroids, always last in the list) pull on the Sun and
// planets and are pulled by them, but skip each other: the whole belt weighs 3% of the Moon.
let quick = false;                                   // the same number to 15 digits, faster; off without a belt, so that those runs stay identical to V6.5
function accel(s, m, a, nb = m.length) {
  a.fill(0); const n = m.length;
  for (let i = 0; i < nb; i++) for (let j = i + 1; j < nb; j++) {
    const dx = s[4 * j] - s[4 * i], dy = s[4 * j + 1] - s[4 * i + 1], q = dx * dx + dy * dy + SOFT2, k = quick ? G / (q * Math.sqrt(q)) : G * q ** -1.5;
    a[2 * i] += m[j] * k * dx; a[2 * i + 1] += m[j] * k * dy; a[2 * j] -= m[i] * k * dx; a[2 * j + 1] -= m[i] * k * dy;
  }
  for (let i = 0; i < nb && nb < n; i++) {
    const x = s[4 * i], y = s[4 * i + 1], M = m[i]; let ax = 0, ay = 0;
    for (let j = nb; j < n; j++) {
      const dx = s[4 * j] - x, dy = s[4 * j + 1] - y, r2 = dx * dx + dy * dy + SOFT2, k = G / (r2 * Math.sqrt(r2)), p = m[j] * k, q = M * k;
      ax += p * dx; ay += p * dy; a[2 * j] -= q * dx; a[2 * j + 1] -= q * dy;
    }
    a[2 * i] += ax; a[2 * i + 1] += ay;
  }
}
function leapfrog(s, m, dt, steps, lengths, nb = m.length, a = null) {   // lengths: optional weights, one per step; a: the pulls at the start, when known
  const full = dt; if (!a) accel(s, m, a = new Float64Array(2 * m.length), nb);
  for (let q = 0; q < steps; q++) {
    if (lengths) dt = full * lengths[q % 7];
    for (let i = 0; i < m.length; i++) {
      s[4 * i + 2] += 0.5 * a[2 * i] * dt; s[4 * i + 3] += 0.5 * a[2 * i + 1] * dt;
      s[4 * i] += s[4 * i + 2] * dt; s[4 * i + 1] += s[4 * i + 3] * dt;
    }
    accel(s, m, a, nb);
    for (let i = 0; i < m.length; i++) { s[4 * i + 2] += 0.5 * a[2 * i] * dt; s[4 * i + 3] += 0.5 * a[2 * i + 1] * dt; }
  }
}
function energy(s, m, nb = m.length) {
  let e = 0;
  for (let i = 0; i < m.length; i++) {
    e += 0.5 * m[i] * (s[4 * i + 2] ** 2 + s[4 * i + 3] ** 2);
    if (i < nb) for (let j = i + 1; j < m.length; j++) e -= G * m[i] * m[j] / Math.sqrt((s[4 * j] - s[4 * i]) ** 2 + (s[4 * j + 1] - s[4 * i + 1]) ** 2 + SOFT2);
  }
  return e;
}

// FIX: V6.5 used one fixed step, which is far too long when two bodies pass close by.
// This splits time into steps that shrink with the closest pair, each step being seven of
// V6.5's leapfrogs with lengths chosen so that their errors cancel (Yoshida, 6th order).
const Y = [0.784513610477560, 0.235573213359357, -1.17767998417887]; Y.push(1 - 2 * (Y[0] + Y[1] + Y[2]), Y[2], Y[1], Y[0]);
function pace(s, m, nb = m.length) {                               // shortest time scale of any pair, in years
  let q = 1e-6;
  for (let i = 0; i < nb; i++) for (let j = i + 1; j < m.length; j++) {
    const x = s[4 * j] - s[4 * i], y = s[4 * j + 1] - s[4 * i + 1], u = s[4 * j + 2] - s[4 * i + 2], w = s[4 * j + 3] - s[4 * i + 3];
    if (!x && !y && !u && !w) continue;             // exactly on top of each other: no force between them
    const r2 = x * x + y * y + SOFT2; q = Math.max(q, G * (m[i] + m[j]) / (r2 * Math.sqrt(r2)) + (u * u + w * w) / r2);
  }
  return 1 / Math.sqrt(q);
}
function advance(s, m, time, fine = 0.04, nb = m.length) { while (time > 0) { let h = fine * pace(s, m, nb); if (h >= time * (1 - 1e-9)) h = time; leapfrog(s, m, h, 7, Y, nb); time -= h; } }


// ---------- collisions ----------
// A sphere pulls on everything outside it exactly as a point of the same mass at its center would (Newton's shell theorem),
// so real sizes change nothing in the forces until two surfaces touch. R: the radii in AU, as large as they count.
// The nearest a pair gets inside one step matters too, so a step in which two bodies turn round each other is searched for it.
const gap2 = (s, i, j) => (s[4 * j] - s[4 * i]) ** 2 + (s[4 * j + 1] - s[4 * i + 1]) ** 2;
const closing = (s, i, j) => (s[4 * j] - s[4 * i]) * (s[4 * j + 2] - s[4 * i + 2]) + (s[4 * j + 1] - s[4 * i + 1]) * (s[4 * j + 3] - s[4 * i + 3]);
function touching(s, R, nb = R.length) {
  for (let i = 0; i < nb; i++) for (let j = i + 1; j < R.length; j++) if (gap2(s, i, j) <= (R[i] + R[j]) ** 2) return [i, j];
  return null;
}
// As advance(), with the same steps, but it stops at the moment two bodies touch: { used: time gone by, pair }.
function meet(s, m, R, time, fine = 0.04, nb = m.length, log = null) {   // log: told the time, state and pulls after every step
  let left = time, pair = touching(s, R, nb); if (pair) return { used: 0, pair };
  const old = new Float64Array(s.length), a = new Float64Array(2 * m.length); accel(s, m, a, nb); if (log) log(0, s, a); const go = h => { s.set(old); leapfrog(s, m, h, 7, Y, nb); };
  while (left > 0) {
    let h = fine * pace(s, m, nb), first = Infinity; if (h >= left * (1 - 1e-9)) h = left; old.set(s); leapfrog(s, m, h, 7, Y, nb, a);
    const near = []; for (let i = 0; i < nb; i++) for (let j = i + 1; j < m.length; j++) if (gap2(s, i, j) <= (1.1 * (R[i] + R[j])) ** 2) near.push([i, j]);
    for (const [i, j] of near) {
      const reach = (R[i] + R[j]) ** 2; let lo = 0, hi = h; go(h);
      if (gap2(s, i, j) > reach) {                    // apart at the end of the step: did they touch on the way?
        if (closing(old, i, j) >= 0 || closing(s, i, j) <= 0) continue;
        for (let k = 0; k < 40; k++) { const c = (lo + hi) / 2; go(c); if (closing(s, i, j) < 0) lo = c; else hi = c; } go(hi); if (gap2(s, i, j) > reach) continue; lo = 0;
      }
      for (let k = 0; k < 45; k++) { const c = (lo + hi) / 2; go(c); if (gap2(s, i, j) > reach) lo = c; else hi = c; }
      if (hi < first) { first = hi; pair = [i, j]; }
    }
    if (pair) { go(first); if (log) { accel(s, m, a, nb); log(time - left + first, s, a); } return { used: time - left + first, pair }; }
    if (near.length) { go(h); accel(s, m, a, nb); } left -= h; if (log) log(left > 0 ? time - left : time, s, a);
  }
  return { used: time, pair: null };
}
// With a belt, every body used to share one step, so a single asteroid falling onto a planet slowed all 600 others down.
// Here the full bodies move first, with their own steps. Then each asteroid follows alone through their gravity, with steps
// as short as that one needs, and what it was pulled by is given back to them at the end, so momentum still adds up exactly.
// The full bodies' paths between two steps are quintic curves through place, speed and pull at both ends (off by about 1e-9).
// Asteroids move by Nystrom's 5th order method. Returns { used, pair, hits: asteroids that touched a full body }.
const NC = [0, 1 / 5, 2 / 3, 1], NB = [14 / 336, 125 / 336, 162 / 336, 35 / 336], NX = [14 / 336, 100 / 336, 54 / 336];
function stride(s, m, R, time, nb, fine = 0.08, log = null) {
  const n = m.length, big = s.slice(0, 4 * nb), bm = m.slice(0, nb), T = [], K = [];
  quick = true; const end = meet(big, bm, R.slice(0, nb), time, fine, nb, (t, q, a) => { T.push(t); K.push([q.slice(), a.slice()]); if (log) log(t, q); }), H = end.used, hits = []; quick = false;
  const back = new Float64Array(2 * nb);
  if (H > 0) {
    const where = (t, out, at, full = false) => {   // the full bodies' places (and speeds) at time t
      let k = 0, z = T.length - 1; while (z - k > 1) { const c = (k + z) >> 1; T[c] <= t ? k = c : z = c; }
      const h = T[z] - T[k], u = (t - T[k]) / h, [p, a] = K[k], [q, b] = K[z], u2 = u * u, u3 = u2 * u, w = 1 - u;
      const A = u3 * (10 - 15 * u + 6 * u2), B = u * (1 - u2 * (6 - 8 * u + 3 * u2)) * h, C = -u3 * (4 - 7 * u + 3 * u2) * h, D = 0.5 * u2 * w * w * w * h * h, F = 0.5 * u3 * w * w * h * h;
      const A1 = 30 * u2 * w * w / h, B1 = 1 - u2 * (18 - 32 * u + 15 * u2), C1 = -u2 * (12 - 28 * u + 15 * u2), D1 = 0.5 * u * w * w * (2 - 5 * u) * h, F1 = 0.5 * u2 * w * (3 - 5 * u) * h;
      for (let i = 0; i < nb; i++) for (let c = 0; c < 2; c++) {
        const x = p[4 * i + c], y = q[4 * i + c], v = p[4 * i + 2 + c], g = q[4 * i + 2 + c];
        out[at + 2 * i + c] = x + A * (y - x) + B * v + C * g + D * a[2 * i + c] + F * b[2 * i + c];
        if (full) out[at + 2 * nb + 2 * i + c] = A1 * (y - x) + B1 * v + C1 * g + D1 * a[2 * i + c] + F1 * b[2 * i + c];
      }
    };
    const even = [], grid = k => {                  // places for k equal steps, shared by all asteroids that take k
      if (!even[k]) { even[k] = new Float64Array(8 * nb * k); for (let q = 0; q < k; q++) for (let c = 0; c < 4; c++) where(H * (q + NC[c]) / k, even[k], 2 * nb * (4 * q + c)); } return even[k]; };
    const own = new Float64Array(8 * nb), P = new Float64Array(4 * nb), kick = new Float64Array(2 * nb), z = [0, 0, 0, 0];
    const step = (h, B, o) => {                     // moves z by h; B from o: the full bodies at the four moments of the step
      const [x, y, u, w] = z, h2 = h * h; let a1 = 0, b1 = 0, a2 = 0, b2 = 0, a3 = 0, b3 = 0, a4 = 0, b4 = 0; kick.fill(0);
      for (let c = 0; c < 4; c++) {
        const e = NC[c] * h, X = c === 0 ? x : c === 1 ? x + e * u + h2 / 50 * a1 : c === 2 ? x + e * u + h2 / 27 * (7 * a2 - a1) : x + e * u + h2 * (0.3 * a1 - 2 / 35 * a2 + 9 / 35 * a3);
        const Q = c === 0 ? y : c === 1 ? y + e * w + h2 / 50 * b1 : c === 2 ? y + e * w + h2 / 27 * (7 * b2 - b1) : y + e * w + h2 * (0.3 * b1 - 2 / 35 * b2 + 9 / 35 * b3);
        let ax = 0, ay = 0; const f = NB[c] * h;
        for (let i = 0, k = o + 2 * nb * c; i < nb; i++, k += 2) { const dx = B[k] - X, dy = B[k + 1] - Q, r2 = dx * dx + dy * dy + SOFT2, g = G / (r2 * Math.sqrt(r2)), gx = g * dx, gy = g * dy; ax += bm[i] * gx; ay += bm[i] * gy; kick[2 * i] += f * gx; kick[2 * i + 1] += f * gy; }
        if (c === 0) { a1 = ax; b1 = ay; } else if (c === 1) { a2 = ax; b2 = ay; } else if (c === 2) { a3 = ax; b3 = ay; } else { a4 = ax; b4 = ay; }
      }
      z[0] = x + h * u + h2 * (NX[0] * a1 + NX[1] * a2 + NX[2] * a3); z[1] = y + h * w + h2 * (NX[0] * b1 + NX[1] * b2 + NX[2] * b3);
      z[2] = u + h * (NB[0] * a1 + NB[1] * a2 + NB[2] * a3 + NB[3] * a4); z[3] = w + h * (NB[0] * b1 + NB[1] * b2 + NB[2] * b3 + NB[3] * b4);
    };
    const from = (t, h) => { for (let c = 0; c < 4; c++) where(t + NC[c] * h, own, 2 * nb * c); step(h, own, 0); };
    const beat = (B, v) => {                        // its own shortest time scale, as in pace(); v: speeds follow the places in B
      let q = 1e-6; for (let i = 0; i < nb; i++) { const x = B[2 * i] - z[0], y = B[2 * i + 1] - z[1], u = B[v + 2 * i] - z[2], w = B[v + 2 * i + 1] - z[3], r2 = x * x + y * y + SOFT2; q = Math.max(q, G * bm[i] / (r2 * Math.sqrt(r2)) + (u * u + w * w) / r2); } return 1 / Math.sqrt(q); };
    const start = new Float64Array(4 * nb); where(0, start, 0, true);
    const close = j => { for (let i = 0; i < nb; i++) { const d = Math.hypot(start[2 * i] - z[0], start[2 * i + 1] - z[1]), v = Math.hypot(start[2 * nb + 2 * i] - z[2], start[2 * nb + 2 * i + 1] - z[3]); if (d < 1.2 * (R[i] + R[j]) + 2 * H * v + H * H * G * bm[i] / (d * d)) return true; } return false; };   // could it touch one of them within this stride?
    for (let j = nb; j < n; j++) {
      for (let c = 0; c < 4; c++) z[c] = s[4 * j + c];
      const b = beat(start, 2 * nb), k = Math.ceil(H / (0.1 * b)); let hit = null;
      if (k <= 6 && H < 0.5 * b && !close(j)) { const B = grid(k); for (let q = 0; q < k; q++) { step(H / k, B, 8 * nb * q); for (let i = 0; i < 2 * nb; i++) back[i] -= m[j] * kick[i]; } }
      else for (let t = 0; t < H && !hit;) {         // close to something: steps of its own, and a look at whether it touches
        where(t, P, 0, true); let h = 0.06 * beat(P, 2 * nb); if (t + h >= H * (1 - 1e-12)) h = H - t; const a = z.slice(), last = P.slice();
        const apart = (B, i, q) => Math.hypot(B[2 * i] - q[0], B[2 * i + 1] - q[1]) - R[i] - R[j], turn = (B, i, q) => (q[0] - B[2 * i]) * (q[2] - B[2 * nb + 2 * i]) + (q[1] - B[2 * i + 1]) * (q[3] - B[2 * nb + 2 * i + 1]);
        const go = e => { for (let c = 0; c < 4; c++) z[c] = a[c]; if (e > 0) from(t, e); where(t + e, P, 0, true); };
        go(h); let first = Infinity, whom = -1; const near = []; for (let i = 0; i < nb; i++) if (Math.min(apart(P, i, z), apart(last, i, a)) <= 0.1 * (R[i] + R[j])) near.push(i);
        for (const i of near) {
          go(h); let lo = 0, hi = h;
          if (apart(last, i, a) <= 0) hi = 0;
          else if (apart(P, i, z) > 0) { if (turn(last, i, a) >= 0 || turn(P, i, z) <= 0) continue; for (let q = 0; q < 40; q++) { const e = (lo + hi) / 2; go(e); if (turn(P, i, z) < 0) lo = e; else hi = e; } go(hi); if (apart(P, i, z) > 0) continue; lo = 0; }
          if (hi > 0) for (let q = 0; q < 40; q++) { const e = (lo + hi) / 2; go(e); if (apart(P, i, z) > 0) lo = e; else hi = e; }
          if (hi < first) { first = hi; whom = i; }
        }
        const e = whom < 0 ? h : first; if (near.length) go(e); if (e > 0) for (let i = 0; i < 2 * nb; i++) back[i] -= m[j] * kick[i]; t = t + e >= H * (1 - 1e-12) ? H : t + e;
        if (whom >= 0) hit = { i: whom, j, x: z[0] - P[2 * whom], y: z[1] - P[2 * whom + 1], speed: Math.hypot(z[2] - P[2 * nb + 2 * whom], z[3] - P[2 * nb + 2 * whom + 1]) };
      }
      for (let c = 0; c < 4; c++) s[4 * j + c] = z[c];
      if (hit) hits.push(hit);
    }
  }
  for (let i = 0; i < nb; i++) { big[4 * i + 2] += back[2 * i]; big[4 * i + 3] += back[2 * i + 1]; }
  s.set(big); for (const q of hits) { s[4 * q.j] = s[4 * q.i] + q.x; s[4 * q.j + 1] = s[4 * q.i + 1] + q.y; }   // one that hit stays on the surface until it is merged, right after
  return { used: H, pair: end.pair, hits };
}
// Two bodies become one: masses add, momenta add, and it sits at their center of mass. The energy of their motion relative to
// each other turns to heat; their turning about each other becomes spin, which the simulation does not show.
// The size: the heavier one's radius, grown along the same curve that gives a body its size from its mass.
function merge(s, m, i, j) {
  if (m[j] > m[i]) [i, j] = [j, i];                 // i, the heavier, stays
  const a = m[i], b = m[j], M = a + b, u = s[4 * j + 2] - s[4 * i + 2], w = s[4 * j + 3] - s[4 * i + 3];
  const t = Float64Array.from(s); for (let k = 0; k < 4; k++) t[4 * i + k] = (a * s[4 * i + k] + b * s[4 * j + k]) / M;
  const mass = m.slice(); mass[i] = M; mass.splice(j, 1);
  return { s: Float64Array.from([...t.subarray(0, 4 * j), ...t.subarray(4 * j + 4)]), m: mass, keep: i, gone: j, at: i > j ? i - 1 : i, heat: 0.5 * a * b / M * (u * u + w * w), speed: Math.hypot(u, w), growth: bulk(M / EARTH) / bulk(a / EARTH) };
}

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
  let near = Infinity; for (const q of states) for (let i = 0; i < m.length; i++) for (let j = 0; j < i; j++) near = Math.min(near, gap2(q, i, j));
  const frames = new Float64Array(states.length * n); states.forEach((q, k) => frames.set(q, k * n));
  return { duration, near: Math.sqrt(near), frames, times, n, m, S: states.length - 1, signature: signature(bodies) };
}
function playAt(o, time, s) {
  time %= o.duration; let a = 0, b = o.S;
  while (b - a > 1) { const c = (a + b) >> 1; o.times[c] <= time ? a = c : b = c; }
  for (let i = 0; i < o.n; i++) s[i] = o.frames[a * o.n + i];
  advance(s, o.m, time - o.times[a]);
}

// The planets from JPL's mean elements for 1800 to 2050 (ssd.jpl.nasa.gov/planets/approx_pos.html): a (AU), eccentricity, mean longitude,
// longitude of perihelion, then the drift per century of the last two. Masses in 1e24 kg. Pluto: mean elements for 2000. Ceres: its orbit of January 2022.
const EM = 0.0734577;                                // the Moon's mass: Earth stands for both here
const PLANETS = [
  ['Mercury', 0.330103, 0.38709927, 0.20563593, 252.25032350, 77.45779628, 149472.67411175, 0.16047689, 4, [185, 170, 155]],
  ['Venus', 4.86731, 0.72333566, 0.00677672, 181.97909950, 131.60246718, 58517.81538729, 0.00268329, 5, [240, 215, 150]],
  ['Earth', 5.97217 + EM, 1.00000261, 0.01671123, 100.46457166, 102.93768193, 35999.37244981, 0.32327364, 5, [80, 150, 255]],
  ['Mars', 0.641691, 1.52371034, 0.09339410, -4.55343205, -23.94362959, 19140.30268499, 0.44441088, 4, [220, 100, 65]],
  ['Ceres', 0.000938416, 2.77, 0.0785, 85.3, 153.9, null, 0, 3, [170, 175, 185]],
  ['Jupiter', 1898.125, 5.20288700, 0.04838624, 34.39644051, 14.72847983, 3034.74612775, 0.21252668, 9, [218, 178, 125]],
  ['Saturn', 568.317, 9.53667594, 0.05386179, 49.95424423, 92.59887831, 1222.49362201, -0.41897216, 8, [235, 210, 150]],
  ['Uranus', 86.8099, 19.18916464, 0.04725744, 313.23810451, 170.95427630, 428.48202785, 0.40805281, 6, [150, 225, 230]],
  ['Neptune', 102.4092, 30.06992276, 0.00859048, -55.12002969, 44.96476227, 218.45945325, -0.32241464, 6, [90, 125, 255]],
  ['Pluto', 0.0130246, 39.48168677, 0.24880766, 238.92881, 224.06676, 145.20775, -0.03674, 3, [205, 175, 150]]];
const RAD = Math.PI / 180, KG = 1988.41 * 1000;      // one Sun in 1e24 kg
// Place and speed on an ellipse about the Sun, in one flat plane: the real tilts (7 degrees for Mercury, 17 for Pluto) are left out.
function ellipse(a, e, L, peri, mu) {
  const M = (L - peri) * RAD; let E = M; for (let k = 0; k < 50; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const b = Math.sqrt(1 - e * e), n = Math.sqrt(G * mu / a ** 3), c = Math.cos(peri * RAD), d = Math.sin(peri * RAD), k = 1 - e * Math.cos(E);
  const x = a * (Math.cos(E) - e), y = a * b * Math.sin(E), u = -a * n * Math.sin(E) / k, w = a * n * b * Math.cos(E) / k;
  return [x * c - y * d, x * d + y * c, u * c - w * d, u * d + w * c];
}
// Belt bodies are not real, named asteroids: they are spread at random (the same way every time) over the orbits the real ones have,
// and share out the real mass of each belt. Main belt: 2.06 to 3.27 AU, eccentricities mostly near 0.07, with the Kirkwood gaps left open.
const COUNTS = { belt: 360, trojans: 90, kuiper: 150 };
function belts(bodies, share = 1) {
  let q = 20261222; const rnd = () => { q = (q + 0x6D2B79F5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const round = (sigma, most) => { let e; do e = sigma * Math.sqrt(-2 * Math.log(1 - rnd())); while (e > most); return e; }, out = [];
  const sun = bodies[0], jup = bodies.find(b => b.name === 'Jupiter'), J = Math.atan2(jup.y - sun.y, jup.x - sun.x) / RAD;
  const add = (n, total, r, color, orbit) => { n = Math.round(n * share); for (let k = 0; k < n; k++) { const [a, e, L, p] = orbit(), z = ellipse(a, e, L, p, sun.mass * EARTH), b = body('Asteroid', total / n, sun.x + z[0], sun.y + z[1], sun.vx + z[2], sun.vy + z[3], r, color); b.minor = true; out.push(b); } };
  add(COUNTS.belt, 4.008e-4 - 0.938416e-3 / 5.97217, 1, [170, 160, 145], () => { let a; do a = 2.1 + 1.17 * rnd(); while ([[2.502, 0.03], [2.825, 0.02], [2.958, 0.015], [3.279, 0.03]].some(([g, w]) => Math.abs(a - g) < w)); return [a, round(0.07, 0.3), 360 * rnd(), 360 * rnd()]; });
  add(COUNTS.trojans, TROJANS, 1, [130, 175, 150], () => { const side = rnd() < 0.6 ? 60 : -60; return [5.2029 + 0.1 * (rnd() - 0.5), round(0.05, 0.12), J + side + 14 * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(7 * rnd()), 360 * rnd()]; });
  add(COUNTS.kuiper, 0.0197 - 0.0130246 / 5.97217, 1, [125, 150, 200], () => [42 + 5.5 * rnd(), round(0.05, 0.15), 360 * rnd(), 360 * rnd()]);
  return out;
}
const TROJANS = 1.861e-5;   // Earth masses, all of Jupiter's Trojans together, found or not. SOURCE: Li & Sun 2018, A&A 616, A70, arXiv 1804.09913
function still(b) { const all = b.reduce((a, q) => a + q.mass, 0); for (const k of ['x', 'y', 'vx', 'vy']) { const mean = b.reduce((a, q) => a + q.mass * q[k], 0) / all; for (const q of b) q[k] -= mean; } return b; }
function build(key, now = Date.now()) {              // bodies, zoom, accuracy, cycle length, belt bodies
  if (key === 'full') {
    const c = (now / 86400000 + 2440587.5 - 2451545) / 36525;   // centuries since the start of 2000
    const b = [real('Sun', body('Sun', 1 / EARTH, 0, 0, 0, 0, 8, [255, 208, 75]))];
    for (const [name, kg, a, e, L, peri, dL, dP, r, color] of PLANETS) {
      const m = kg / KG, turn = dL === null ? 360 * (c * 100 - 22.055) / a ** 1.5 : dL * c;   // Ceres: carried on from 21 January 2022
      b.push(real(name, body(name, m / EARTH, ...ellipse(a, e, L + turn, peri + dP * c, 1 + m), r, color)));
    }
    const rest = belts(b), all = still([...b, ...rest]); return [all.slice(0, b.length), 62, 10, null, rest];
  }
  if (key === 'crash') {
    const M = SUN * EARTH, d = 6, b = [real('Sun', body('Sun', SUN, 0, 0, 0, 0, 13, C[4])), body('Half Sun', SUN / 2, d, 0, 0, 0, 11, [255, 150, 80])]; still(b);   // the planet circles their middle
    const far = 9; b.push(real('Earth', body('Planet', 1, 0, -far, Math.sqrt(1.5 * G * M / far), 0, 6, C[0]))); return [still(b), 36, 10, null];
  }
  if (key === 'solar') {                            // make_solar_system() of gravity_sim.py, with no net drift; it runs on live physics
    const b = [['Sun', 1, 0, 13, [255, 208, 75]], ['Earth', 3.003e-6, 1, 6, [80, 150, 255]], ['Mars', 3.227e-7, 1.524, 5, [220, 100, 65]], ['Jupiter', 9.545e-4, 5.203, 9, [218, 178, 125]]]
      .map(([name, mass, d, r, c]) => real(name, body(name, mass / EARTH, d, 0, 0, d && Math.sqrt(G / d), r, c))), all = b.reduce((a, q) => a + q.mass, 0);
    for (const k of ['x', 'y', 'vx', 'vy']) { const mean = b.reduce((a, q) => a + q.mass * q[k], 0) / all; for (const q of b) q[k] -= mean; }
    return [b, 45, 10, null];
  }
  const m = SUN * EARTH, U = Math.sqrt(G * m), orange = [255, 155, 85], pale = [255, 235, 135];
  const sun = (name, ...q) => real('Sun', body(name, SUN, ...q));
  const three = (x, y, a, b) => [sun('Sun A', x, y, a * U, b * U, 13, C[4]), sun('Sun B', -x, -y, a * U, b * U, 13, orange), sun('Sun C', 0, 0, -2 * a * U, -2 * b * U, 13, pale)];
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
    return [[sun('Sun A', -d / 2, 0, 0, -v, 13, C[4]), sun('Sun B', d / 2, 0, 0, v, 13, [255, 150, 80]), real('Earth', body('Tatooine', 1, R, 0, 0, 1.002313639 * Math.sqrt(G * 2 * m / R), 6, C[0]))], 145, 12, 15 * T];
  }
  const mj = 317.8 * EARTH, d = 5.203, M = m + mj, mu = mj / M, w = Math.sqrt(G * M / d ** 3), lx = (0.5 - mu) * d, ly = Math.sqrt(3) * d / 2;
  return [[sun('Sun', -mu * d, 0, 0, -w * mu * d, 14, C[4]), real('Jupiter', body('Jupiter', 317.8, (1 - mu) * d, 0, 0, w * (1 - mu) * d, 10, C[3])), real('Earth', body('Trojan Earth', 1, lx, ly, -w * ly, w * lx, 6, C[6]))], 78, 12, 2 * Math.PI / w];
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
  const made = body(uniqueName(name, b), mass, x, y, vx, vy, r, color); return REAL[name] ? real(name, made) : made;
}
// A planet placed mid-run, as in gravity_sim.py: a circular orbit round the most massive body. The original refused
// spots within 0.15 AU of it; now that bodies have sizes the limit is where the two would touch, and there it gives null. The new body's own mass counts too, which matters once it is as heavy as a star.
function placeSpeed(s, m, x, y, mass, clear = 0) {   // clear: the two radii together
  let c = 0; for (let i = 1; i < m.length; i++) if (m[i] > m[c]) c = i;
  const dx = x - s[4 * c], dy = y - s[4 * c + 1], d = Math.hypot(dx, dy); if (!d || d < 1.02 * clear) return null;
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
const Engine = { SYSTEMS, build, precompute, playAt, leapfrog, advance, pace, placeSpeed, steady, meet, stride, touching, merge, bulk, belts, ellipse, PLANETS, REAL, KM, G, EARTH, body, energy, pack, solar, addPreset, anchor };

const solverApi = Engine;
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.GravityV7 = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
