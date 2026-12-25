/* Ready-made machines, and a maker of random ones. Every machine is a plain spec for machine-solver.js.
   Extra fields that only the drawing reads: node.label, node.trail, part.slot, and the part {t:'rail', a, b} between two held nodes. */
(function (root) {
'use strict';
const { sin, cos, PI, hypot } = Math;

function sheet() {     // small helper to write a machine down
  const nodes = [], parts = [], n = (x, y, o) => nodes.push({ x, y, ...o }) - 1, p = o => (parts.push(o), parts.length - 1);
  return {
    nodes, parts,
    fix: (x, y, o) => n(x, y, { fixed: 1, ...o }), pin: (x, y, o) => n(x, y, o), mass: (x, y, m, o) => n(x, y, { m, ...o }),
    bar: (a, b, m = 0, o) => p({ t: 'bar', a, b, m, ...o }), disc: (a, b, m) => p({ t: 'disc', a, b, m }), spring: (a, b, k, o) => p({ t: 'spring', a, b, k, ...o }), damper: (a, b, c) => p({ t: 'damper', a, b, c }),
    rope: (via, o) => p({ t: 'rope', via, ...o }), rail: (a, b) => p({ t: 'rail', a, b }), on: (q, a, b, s) => p({ t: 'on', p: q, a, b, s }), twist: (a, b, k, o) => p({ t: 'twist', a, b, k, ...o }), motor: (a, b, w, T, o) => p({ t: 'motor', a, b, w, T, ...o }),
    peg: (q, a, b) => { const A = nodes[a], B = nodes[b], P = nodes[q], dx = B.x - A.x, dy = B.y - A.y, l = dx * dx + dy * dy, x = P.x - A.x, y = P.y - A.y; return p({ t: 'peg', p: q, a, b, u: (x * dx + y * dy) / l, v: (y * dx - x * dy) / l }); },
    slide: (q, a, b, o) => p({ t: 'slide', p: q, a, b, mu: 0, stops: 0.12, ...o }), weld: (a, b) => p({ t: 'weld', a, b }),
    at: (a, b, s) => [nodes[a].x + s * (nodes[b].x - nodes[a].x), nodes[a].y + s * (nodes[b].y - nodes[a].y)],
    done: o => ({ g: 9.81, nodes, parts, ...o })
  };
}

const G = [];
const add = (id, name, say, build) => G.push({ id, name, say, build: () => { const s = sheet(), o = build(s); return s.done(o || {}); } });

add('pendulum', 'Pendulum', 'One mass on a weightless rod. Wide swings take longer than small ones.', s => { const a = s.fix(0, 0), b = s.mass(1.2, -.7, 1, { trail: 1 }); s.bar(a, b); });
add('spring', 'Mass on a spring', 'It swings and stretches at once, and trades energy between the two.', s => { const a = s.fix(0, 0), b = s.mass(.55, -1.1, 1, { trail: 1 }); s.spring(a, b, 40, { L0: 1 }); });
add('atwood', 'Atwood machine', 'Two weights over a pulley, with a soft spring to turn them back. The rope only pulls, and it can go slack.', s => { const p = s.fix(0, 0, { r: .3 }), a = s.mass(-.3, -1.6, 1), b = s.mass(.3, -.7, 1.3), f = s.fix(-.3, -2.5); s.rope([a, p, b]); s.spring(f, a, 7, { L0: .9 }); });
add('double', 'Double pendulum', 'The smallest machine with real chaos. Turn on the twin and watch them part.', s => { const a = s.fix(0, 0), b = s.mass(.85, .5, 1), c = s.mass(1.65, 1.05, 1, { trail: 1 }); s.bar(a, b); s.bar(b, c); });
add('coupled', 'Coupled pendulums', 'A soft spring hands the swing from one to the other and back.', s => { const a = s.fix(-.6, 0), b = s.fix(.6, 0), c = s.mass(-1.15, -1.39, 1), d = s.mass(.6, -1.5, 1); s.bar(a, c); s.bar(b, d); s.spring(...[c, d], 2, { L0: 1.2 }); });
add('slope', 'Block on a slope', 'Dry friction holds the block until the counterweight wins. Try other values of friction.', s => { const a = s.fix(-1.7, -1), b = s.fix(1.3, .5), q = s.mass(-.8, -.55, 1), p = s.fix(1.62, .72, { r: .18 }), w = s.mass(1.8, .1, 1.1); s.rail(a, b); s.slide(q, a, b, { mu: .25, mus: .35 }); s.rope([q, p, w]); });
add('crank', 'Slider-crank', 'A motor turns the wheel, and the wheel pushes a block that carries a pendulum.', s => { const o = s.fix(-1.2, 0), r = s.pin(-.8, .2), a = s.fix(-.1, 0), b = s.fix(1.9, 0), q = s.mass(.75, 0, .6), w = s.mass(.75, -.9, .5, { trail: 1 }); s.disc(o, r, 3); s.motor([o, r], null, 5, 12); s.rail(a, b); s.slide(q, a, b, { mu: .05, mus: .05, stops: .08 }); s.bar(r, q, .3); s.bar(q, w); });
add('swing', 'Swinging Atwood', 'The light side may swing, so the heavy side goes up and down with it.', s => { const p = s.fix(0, 0, { r: .1 }), q = s.fix(1.2, 0, { r: .1 }), a = s.mass(-1.1, 0, 1, { trail: 1 }), b = s.mass(1.3, -1.2, 2.8); s.rope([a, p, q, b]); });
add('shaken', 'Shaken upright pendulum', 'Its pivot shakes 25 times a second. Upside down is steady; slow the shaking and it falls.', s => { const a = s.fix(0, 0, { shake: { a: .05, f: 25, dir: PI / 2 } }), b = s.mass(.2, .98, 1, { trail: 1 }); s.bar(a, b); });
add('bead', 'Bead in a turning slot', 'A held motor spins the slot. The spring decides how far out the bead goes.', s => { const o = s.fix(0, 0), e = s.pin(1.9, 0), q = s.mass(.6, 0, .4, { trail: 1 }); s.bar(o, e, 1, { slot: 1 }); s.slide(q, o, e, { mu: 0 }); s.spring(o, q, 22, { L0: .55 }); s.motor([o, e], null, 5, 20, { law: 'hold' }); });
add('tackle', 'Block and tackle', 'Two ropes hold the lower block, so half its weight balances it.', s => { const c = s.fix(-.5, 0), p = s.mass(-.25, -1.5, 2, { r: .25 }), q = s.fix(.25, 0, { r: .25 }), w = s.mass(.5, -.9, 1.35); s.rope([c, p, q, w], { side: [0, -1, 1, 0] }); });
add('links', 'Four-bar linkage', 'The crank goes all the way round; the rocker can only rock. The top corner draws the curve.', s => { const a = s.fix(-.9, 0), b = s.fix(.9, 0), c = s.pin(-.9, .6), d = s.pin(.95, 1.55), t = s.mass(-.3, 1.95, .5, { trail: 1 }); s.bar(a, c, .4); s.bar(c, d, .5); s.bar(b, d, .5); s.bar(c, t, .1); s.bar(d, t, .1); s.motor([a, c], null, 3, 30); });
add('ferris', 'Ferris wheel gone wrong', 'Six points on one wheel, and each carries something else.', s => { const o = s.fix(0, 0), r = s.pin(.9, 0); s.disc(o, r, 3); s.motor([o, r], null, 2.2, 14);
  const P = (d, q) => { const a = d * PI / 180, i = s.pin(+(q * cos(a)).toFixed(4), +(q * sin(a)).toFixed(4)); s.peg(i, o, r); return i; }, hang = (i, l, m, x) => { const n = s.nodes[i], j = s.mass(n.x, n.y - l, m, x); s.bar(i, j); return j; };
  hang(r, .5, .4); const a = P(72, .9), b = P(144, .9), c = P(216, .9), d = P(288, .9), e = P(180, .45); hang(hang(a, .4, .3), .4, .25, { trail: 1 }); hang(b, .75, .5); const k = s.mass(s.nodes[c].x, s.nodes[c].y - .6, .4); s.spring(c, k, 35, { L0: .45 }); s.nodes[d].m = .8; hang(e, .3, .3); });
add('carts', 'Carts and pendulums', 'Two carts on one rail, tied by springs, each with something hanging from it.', s => { const a = s.fix(-2.4, 0), b = s.fix(2.4, 0), p = s.mass(-1.1, 0, .8), q = s.mass(.8, 0, .8), u = s.mass(-1.5, -.95, .5), v = s.mass(1.5, -.65, .4), w = s.mass(2.1, -1.1, .4, { trail: 1 }); s.rail(a, b); s.slide(p, a, b); s.slide(q, a, b); s.spring(a, p, 30, { L0: 1.4 }); s.spring(p, q, 30, { L0: 1.8 }); s.spring(q, b, 30, { L0: 1.4 }); s.bar(p, u); s.bar(q, v); s.bar(v, w); });
add('chain', 'Whip', 'Ten links and a heavy head. The free end snaps round.', s => { let a = s.fix(0, 0), x = 0; for (let i = 0; i < 10; i++) { const m = i === 9 ? .05 : .4 * .72 ** i, b = s.mass(x += .28, .02 * i, m, i === 9 ? { trail: 1 } : {}); s.bar(a, b); a = b; } });
add('locked', 'A frame that can’t move', 'Six rods where five would do. It carries weight, but the forces inside aren’t unique.', s => { const a = s.fix(-.8, 0), b = s.fix(.8, 0), c = s.mass(-.8, -1.4, 1), d = s.mass(.8, -1.4, 1), e = s.pin(0, -2.2); s.bar(a, c); s.bar(b, d); s.bar(c, d); s.bar(a, d); s.bar(b, c); s.bar(c, e); s.bar(d, e); });
add('center', 'Dead center', 'Two rods in one straight line. On paper the middle pin could move, but only by nothing at all.', s => { const a = s.fix(-1.2, 0), b = s.mass(0, 0, 1), c = s.fix(1.2, 0); s.bar(a, b); s.bar(b, c); });
add('carousel', 'Whirling slot', 'A turning slotted beam throws two sliders out. One tugs a hanging weight through a spring, the other drags a tail.', s => {
  const o = s.fix(0, 0), a = s.pin(-1.7, 0), b = s.pin(1.7, 0), p = s.mass(-.75, 0, .5), q = s.mass(.8, 0, .4), r = s.mass(.8, -.55, .25), t = s.mass(1.2, -.9, .2, { trail: 1 }), c = s.mass(-.5, -1.5, 1.1), d = s.fix(-1.1, 1.75, { r: .15 });
  s.bar(a, b, 1.4, { slot: 1 }); s.on(o, a, b, .5); s.slide(p, a, b, { mu: .05, mus: .08 }); s.slide(q, a, b, { mu: .05, mus: .08 }); s.spring(p, o, 45, { L0: .7 }); s.spring(o, q, 45, { L0: .7 }); s.bar(q, r); s.bar(r, t); s.motor([a, b], null, 2.6, 25); const e = s.fix(-1.9, 1.75), w = s.mass(-1.25, .3, .3); s.spring(p, w, 25, { L0: .6 }); s.rope([w, d, e]); s.nodes[c].x = 1.9; s.nodes[c].y = -1.9; s.spring(t, c, 6, { L0: 1.1 }); s.bar(s.fix(2.4, -.8), c); });
add('loom', 'The loom', 'A crank shakes a cart, the cart hauls a weight over a pulley, and a slotted arm whips a bead about.', s => {
  const o = s.fix(-2.2, .2), r = s.pin(-1.9, .5), ra = s.fix(-1.35, .2), rb = s.fix(1.3, .2), q = s.mass(-.35, .2, .7), p1 = s.fix(1.65, .42, { r: .22 }), w = s.mass(1.87, -.9, .9), e = s.pin(-.35, -1.5), bead = s.mass(-.35, -.75, .4, { trail: 1 }), h = s.mass(.35, -1.2, .3, { trail: 1 }), z = s.fix(1.87, -2.5);
  s.disc(o, r, 4); s.motor([o, r], null, 4.2, 25); s.rail(ra, rb); s.slide(q, ra, rb, { mu: .06, mus: .1 }); s.bar(r, q, .3); s.rope([q, p1, w]); s.spring(w, z, 25, { L0: 1.5 }); s.damper(w, z, .5); s.bar(q, e, .6, { slot: 1 }); s.slide(bead, q, e, { mu: .02, mus: .02 }); s.spring(q, bead, 28, { L0: .6 }); s.bar(bead, h); });
add('clockwork', 'Clockwork trouble', 'A linkage rocks a beam, the beam pumps two weights, and a double pendulum rides along.', s => {
  const a = s.fix(-1.9, -.6), c = s.pin(-1.9, -.15), b = s.fix(0, .6), L = s.pin(-1.4, .6), R = s.pin(1.5, .6), p = s.fix(2.1, 1.1, { r: .16 }), w = s.mass(2.26, -.6, .7), m1 = s.mass(1.5, -.1, .4), m2 = s.mass(1.9, -.7, .3, { trail: 1 }), k = s.mass(-.7, -.5, .5), f = s.fix(2.26, -2.1);
  s.bar(a, c, .5); s.motor([a, c], null, 3.4, 25); s.bar(c, L, .2); s.bar(L, R, 1.2); s.on(b, L, R, 1.4 / 2.9); const h = s.pin(-.7, .6); s.on(h, L, R, .7 / 2.9); s.spring(h, k, 30, { L0: .8 }); s.bar(R, m1); s.bar(m1, m2); s.twist([R, m1], [L, R], 1.2, { c: .02 }); s.rope([R, p, w]); s.spring(w, f, 14, { L0: 1.2 }); });

// ---------- random machines ----------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }   // mulberry32

function sketch(R) {
  const s = sheet(), u = (a, b) => +(a + (b - a) * R()).toFixed(2), pick = a => a[Math.floor(R() * a.length)], coin = p => R() < p, ports = [], names = [];
  const port = (i, dir = -PI / 2, bars = null) => ports.push({ i, dir, bars, x: s.nodes[i].x }), P = i => s.nodes[i], polar = (i, l, a) => [+(P(i).x + l * cos(a)).toFixed(3), +(P(i).y + l * sin(a)).toFixed(3)];
  // a powered or free frame, always anchored
  const core = pick(['whirl', 'arm', 'rail', 'crank', 'beam', 'links']);
  names.push({ whirl: 'Whirling slot', arm: 'Slotted arm', rail: 'Railway', crank: 'Crank', beam: 'Seesaw', links: 'Linkage' }[core]);
  if (core === 'whirl' || core === 'arm') {
    const L = u(1, 1.6), o = s.fix(0, 0), a = core === 'whirl' ? s.pin(-L, 0) : o, b = s.pin(L, 0); s.bar(a, b, u(.6, 1.6), { slot: 1 }); if (a !== o) s.on(o, a, b, .5);
    const two = a !== o; for (const side of two ? [-1, 1] : [1]) { const x = +(side * u(.4, .65) * L).toFixed(2), q = s.mass(x, 0, u(.2, .7)); s.slide(q, a, b, { mu: u(0, .15), mus: .16 }); s.spring(o, q, u(25, 70), { L0: +(Math.abs(x) * u(.8, 1.1)).toFixed(2) }); port(q, -PI / 2); }
    if (coin(.75)) s.motor([a, b], null, (coin(.5) ? 1 : -1) * u(2, 5), u(8, 25)); else s.nodes[ports[0].i].m += .8;
  } else if (core === 'rail') {
    const tilt = coin(.3) ? u(-.35, .35) : 0, a = s.fix(-2.2, -2.2 * tilt), b = s.fix(2.2, 2.2 * tilt), k = u(20, 60); s.rail(a, b); const n = pick([1, 2, 2]); let last = a, gap = 4.4 / (n + 1); for (let i = 1; i <= n; i++) { const x = -2.2 + i * gap, q = s.mass(x, x * tilt, u(.4, 1)); s.slide(q, a, b, { mu: u(0, .12), mus: .13 }); s.spring(last, q, k, { L0: +(gap * u(.75, 1.15)).toFixed(2) }); last = q; port(q, -PI / 2); } s.spring(last, b, k, { L0: +(gap * .95).toFixed(2) });
  } else if (core === 'crank') {
    const r = u(.25, .42), o = s.fix(-1.4, 0), e = s.pin(-1.4, r), a = s.fix(-.75, 0), b = s.fix(1.8, 0), l = u(1.3, 1.6), q = s.mass(+(-1.4 + Math.sqrt(l * l - r * r)).toFixed(3), 0, u(.3, .8)); s.disc(o, e, u(2, 5)); s.motor([o, e], null, (coin(.5) ? 1 : -1) * u(3, 7), u(10, 30)); s.rail(a, b); s.slide(q, a, b, { mu: u(0, .1), mus: .1, stops: .05 }); s.bar(e, q, u(.1, .4)); port(q, -PI / 2); if (coin(.3)) port(e, PI / 2);
  } else if (core === 'beam') {
    const L = u(1, 1.7), c = u(.35, .6), t = u(-.3, .3), a = s.pin(-2 * L * c * cos(t), -2 * L * c * sin(t)), b = s.pin(2 * L * (1 - c) * cos(t), 2 * L * (1 - c) * sin(t)), o = s.fix(0, 0); s.bar(a, b, u(.6, 1.6)); s.on(o, a, b, c); if (coin(.5)) s.twist([a, b], null, u(8, 25), { c: u(0, .1) }); else s.motor([a, b], null, (coin(.5) ? 1 : -1) * u(1, 3), u(6, 20)); port(a); port(b);
  } else {
    const a = s.fix(-.9, 0), b = s.fix(.9, 0), r = u(.35, .55), l = u(1.6, 2), h = u(1.3, 1.7), c = s.pin(-.9, r), dx = 1.8, dy = -r, d = hypot(dx, dy), x = (l * l - h * h + d * d) / (2 * d), z = Math.sqrt(Math.max(.01, l * l - x * x)), e = s.pin(+(-.9 + (x * dx - z * dy) / d).toFixed(4), +(r + (x * dy + z * dx) / d).toFixed(4)), m = s.pin(...s.at(c, e, .5)); s.bar(a, c, .3); s.bar(c, e, u(.3, .7)); s.bar(b, e, u(.3, .7)); s.on(m, c, e, .5); s.motor([a, c], null, (coin(.5) ? 1 : -1) * u(2, 5), u(15, 35)); port(m, PI / 2); port(e, 0);
  }
  // hang things on it
  const jobs = 2 + Math.floor(R() * 3); let hung = [];
  for (let k = 0; k < jobs && ports.length; k++) {
    const q = ports.splice(Math.floor(R() * ports.length), 1)[0], i = q.i, dir = q.dir + u(-.7, .7), what = pick(['pendulum', 'double', 'bob', 'pulley', 'pulley', 'slot', 'tie', 'damped']);
    if (what === 'pendulum' || what === 'double') { let [x, y] = polar(i, u(.5, 1), dir), b = s.mass(x, y, u(.2, .8)); s.bar(i, b, coin(.4) ? u(.1, .4) : 0); if (what === 'double') { [x, y] = polar(b, u(.4, .8), dir + u(-1, 1)); const c = s.mass(x, y, u(.15, .5)); s.bar(b, c); if (coin(.3)) s.twist([b, c], [i, b], u(.5, 3), { c: .01 }); b = c; } hung.push(b); port(b); names.push(what === 'double' ? 'double pendulum' : 'pendulum'); }
    else if (what === 'bob') { const l = u(.5, .9), [x, y] = polar(i, l, dir), b = s.mass(x, y, u(.2, .7)); s.spring(i, b, u(15, 60), { L0: +(l * u(.8, 1)).toFixed(2) }); hung.push(b); port(b); names.push('bob on a spring'); }
    else if (what === 'pulley') { const side = P(i).x >= 0 ? 1 : -1, r = u(.12, .25), x = side * u(2.3, 2.9), y = u(.6, 1.4), p = s.fix(x, y, { r }), w = s.mass(+(x + side * r).toFixed(3), +(y - u(1, 2)).toFixed(2), u(.3, 1.1)); s.rope([i, p, w]); if (coin(.6)) s.spring(w, s.fix(P(w).x, +(P(w).y - 1.3).toFixed(2)), u(10, 40), { L0: 1.2 }); hung.push(w); names.push('counterweight'); }
    else if (what === 'slot') { const [x, y] = polar(i, u(.9, 1.3), dir), e = s.pin(x, y); s.bar(i, e, u(.3, .7), { slot: 1 }); const b = s.mass(...s.at(i, e, .5), u(.2, .5)); s.slide(b, i, e, { mu: u(0, .1), mus: .1 }); s.spring(i, b, u(20, 60), { L0: +(.45 * hypot(x - P(i).x, y - P(i).y)).toFixed(2) }); hung.push(b); port(b); names.push('swinging slot'); }
    else { const side = P(i).x >= 0 ? 1 : -1, z = s.fix(+(P(i).x + side * u(.8, 1.4)).toFixed(2), +(P(i).y + u(-1, .6)).toFixed(2)); if (what === 'damped') s.damper(i, z, u(.3, 2)); s.spring(i, z, u(10, 40)); names.push(what === 'damped' ? 'damped spring' : 'spring tie'); }
  }
  if (hung.length > 1 && coin(.4)) s.spring(hung[0], hung[hung.length - 1], u(5, 25));
  if (hung.length) P(hung[hung.length - 1]).trail = 1;
  const rest = [...new Set(names.slice(1))]; return { spec: s.done(), name: names[0] + (rest.length ? ' with ' + (rest.length > 1 ? rest.slice(0, -1).join(', ') + ' and ' + rest[rest.length - 1] : rest[0]) : '') };
}
/* A random machine that has been put together, run for `secs` and found to work: it can move, it keeps moving, it stays in
   view, nothing gets stuck, and its energy adds up. The same seed always gives the same machine. */
function random(seed, Machine, secs = 6) {
  for (let k = 0; k < 60; k++) {
    const { spec, name } = sketch(rng(seed * 101 + k * 7919)), why = trial(spec, Machine, secs); if (!why) return { spec, name, seed, tries: k + 1 };
  }
  return null;
}
function trial(spec, Machine, secs) {
  const m = new Machine(spec, { tol: 1e-6 }); if (m.stop) return m.stop; const a = m.analyze(); if (!a.mobile || a.dof < 3 || a.dof > 9) return 'freedom'; let late = 0;
  for (let i = 0; i < secs * 20; i++) { m.advance(.05); if (m.stop) return m.stop; if (m.steps > 1500 * secs) return 'slow'; for (let j = 0; j < 2 * m.n; j++) if (Math.abs(m.y[j]) > 5.5) return 'far'; if (i > secs * 14) late = Math.max(late, m.energy().K); }
  const e = m.energy(); if (Math.abs(e.error) > 1e-2 * (1 + e.lost + e.put)) return 'energy'; return late < .15 ? 'still' : null;
}

const api = { gallery: G, sketch, random, rng, sheet };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Machines = api;
})(typeof self !== 'undefined' ? self : this);
