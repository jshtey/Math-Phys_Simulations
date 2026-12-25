/* The page: building, playing, plotting, sharing. Physics is in machine-solver.js, drawing in draw.js. */
{
'use strict';
const PAGE = /(^|\.)github\.io$|^localhost$/.test(location.hostname) ? '' : 'https://claude.ai/artifact/48MdTkjRcxQWb8Gt2y6Szp';     // inside claude.ai the page can't see its own address
const { Machine } = MachineSolver, { hypot, max, min, abs, PI, round, sqrt } = Math, $ = id => document.getElementById(id), copy = o => JSON.parse(JSON.stringify(o));
const cv = $('cv'), cx = cv.getContext('2d'), TOL = 1e-7, coarse = matchMedia('(pointer:coarse)').matches, REACH = coarse ? 24 : 15;
let spec = { nodes: [], parts: [] }, name = '', about = '', from = '';       // what is on the paper
let sim = null, twin = null, run = false, begun = false, speed = 1, trails = true, twinOn = false, bad = '', pick = null, view = { s: 100, x: 0, y: 0, k: 1 }, W = 1, H = 1, facts = null, tail = [], tail2 = [], hist = [], gaps = [], slow = 1, flash = '', flashAt = 0, off = new Set(), V0 = 0;
const past = [], future = [];

// ---------- the parts ----------
const ICON = { anchor: 'M17 6l-7 11h14zM6 17h22M8 22l4-5M14 22l4-5M20 22l4-5', mass: 'M17 5a9 9 0 1 0 .01 0z', bar: 'M7 21 27 7', slot: 'M5 10h24a4 4 0 0 1 0 8H5a4 4 0 0 1 0-8zM8 14h18', rail: 'M3 11h28M3 17h28M3 6v16M31 6v16', slider: 'M2 17h30M10 8h14v9H10z', wheel: 'M17 3a11 11 0 1 0 .01 0zM17 14V5M17 14l-8 5M17 14l8 5', spring: 'M2 14h4l2-6 4 12 4-12 4 12 4-12 2 6h6', damper: 'M2 14h10M22 7H12v14h10M32 14H17M17 9v10', rope: 'M5 5c1 18 23 18 24 0', pulley: 'M17 7a7 7 0 1 0 .01 0zM17 14V1M10 1h14M10 14v13M24 14v9', twist: 'M17 14c2 0 2 3 0 3-4 0-5-7 0-7 7 0 8 10 0 10C6 20 6 6 17 6c9 0 13 6 13 12', motor: 'M25 7a10 10 0 1 0 2 9M25 2v6h-6M17 13.500a1 1 0 1 0 .01 0z', shaker: 'M11 10h12v8H11zM17 7V1M14 4l3-3 3 3M17 21v6M14 24l3 3 3-3' };
const PARTS = [['anchor', 'Anchor'], ['mass', 'Mass'], ['bar', 'Bar'], ['slot', 'Slot arm'], ['rail', 'Rail'], ['slider', 'Slider'], ['wheel', 'Wheel'], ['spring', 'Spring'], ['damper', 'Damper'], ['rope', 'Rope'], ['pulley', 'Pulley'], ['twist', 'Twister'], ['motor', 'Motor'], ['shaker', 'Shaker']];
$('parts').innerHTML = PARTS.map(([k, n]) => `<button data-k="${k}"><svg viewBox="0 0 34 28" aria-hidden="true"><path d="${ICON[k]}"/></svg>${n}</button>`).join('');
const PAIR = { bar: [.9, .5], slot: [1.3, 0], wheel: [.4, .2], spring: [0, -.9], damper: [0, -.8], rope: [0, -1], rail: [2.4, 0], pulley: 0 };

const segs = () => spec.parts.map((p, i) => ({ p, i })).filter(q => ['bar', 'rail'].includes(q.p.t));
const bars = i => spec.parts.filter(p => (p.t === 'bar' || p.t === 'disc') && (p.a === i || p.b === i)), peg = i => spec.parts.find(p => p.t === 'peg' && p.p === i), rims = i => spec.parts.filter(p => p.t === 'disc' && p.b === i), riding = i => spec.parts.find(p => (p.t === 'slide' || p.t === 'on') && p.p === i);
const place = i => sim && begun ? [sim.y[2 * i], sim.y[2 * i + 1]] : [spec.nodes[i].x, spec.nodes[i].y];
const px = (x, y) => [view.x + view.s * x, view.y - view.s * y], xy = (a, b) => [(a - view.x) / view.s, (view.y - b) / view.s], R4 = v => round(v * 1e4) / 1e4;
const refs = p => [...(typeof p.a === 'number' ? [p.a] : p.a || []), ...(typeof p.b === 'number' ? [p.b] : p.b || []), ...(p.p != null ? [p.p] : []), ...(p.via || [])];
const along = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9, s = max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)); return [s, hypot(q[0] - a[0] - s * dx, q[1] - a[1] - s * dy)]; };

// where q lies on the wheel d, as the complex number that the solver uses: 0 is the center, 1 the first rim point. Beside the rim means on it.
function onDisc(q, d) { const a = spec.nodes[d.a], b = spec.nodes[d.b], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1e-9, x = q[0] - a.x, y = q[1] - a.y, u = (x * dx + y * dy) / l2, v = (y * dx - x * dy) / l2, z = hypot(u, v), R = sqrt(l2), f = z > 1 || (1 - z) * R * view.s < 8 ? 1 / (z || 1) : 1; return { u: u * f, v: v * f, out: (z - 1) * R }; }
function nodeAt(q, not = [], reach = REACH) {
  let best = -1, d = 1e9; spec.nodes.forEach((n, i) => { if (not.includes(i)) return; const r = max(reach, n.r && !not.length ? n.r * view.s * .8 : 0), [x, y] = place(i), e = hypot(x - q[0], y - q[1]) * view.s - (n.m ? 2 : 0); if (e < r && e < d) { d = e; best = i; } }); return best;
}
function segAt(q, not = [], reach = REACH) {
  let best = -1, d = reach / view.s; spec.parts.forEach((p, i) => { if (not.includes(i)) return; let e = 1e9; if (['bar', 'rail', 'spring', 'damper'].includes(p.t)) e = along(q, place(p.a), place(p.b))[1] - (p.slot ? 5 / view.s : 0); else if (p.t === 'disc') { const c = place(p.a), e2 = place(p.b); e = max(0, hypot(q[0] - c[0], q[1] - c[1]) - hypot(e2[0] - c[0], e2[1] - c[1])) + 3 / view.s; } else if (p.t === 'rope') for (let k = 1; k < p.via.length; k++) e = min(e, along(q, place(p.via[k - 1]), place(p.via[k]))[1] - (spec.nodes[p.via[k]].r || spec.nodes[p.via[k - 1]].r || 0)); if (e < d) { d = e; best = i; } }); return best;
}

// ---------- changing the drawing ----------
function tidy() {     // drop what points at something that is gone, and nodes that nothing uses
  for (let again = true; again;) { again = false; const linked = (i, j) => spec.parts.some(p => (p.t === 'bar' || p.t === 'disc') && (p.a === i && p.b === j || p.a === j && p.b === i));
    const keep = spec.parts.filter(p => { if (['motor', 'twist', 'weld'].includes(p.t)) return linked(...p.a) && (!p.b || linked(...p.b)); if (p.t === 'slide' || p.t === 'on') return spec.parts.some(q => (q.t === 'bar' || q.t === 'rail') && q.a === p.a && q.b === p.b); if (p.t === 'peg') return spec.parts.some(q => q.t === 'disc' && q.a === p.a && q.b === p.b); if (p.t === 'rope') return p.via.length > 1 && p.via.every((v, i) => !i || v !== p.via[i - 1]); return true; }); if (keep.length < spec.parts.length) { spec.parts = keep; again = true; } }
  const used = new Set(spec.parts.flatMap(refs)); spec.nodes.forEach((n, i) => { const lent = n.lent || 0; if (n.fixed && !n.auto && !(lent & 1) || n.m && !n.auto && !(lent & 2)) used.add(i); }); const map = [], nodes = []; spec.nodes.forEach((n, i) => { map[i] = used.has(i) ? nodes.push(n) - 1 : -1; }); spec.nodes = nodes; renumber(i => map[i]);
}
function renumber(f) { const g = v => typeof v === 'number' ? f(v) : v && v.map(f); for (const p of spec.parts) { if (p.a != null) p.a = g(p.a); if (p.b != null) p.b = g(p.b); if (p.p != null) p.p = f(p.p); if (p.via) p.via = p.via.map(f); if (p.at != null && !((p.at = f(p.at)) >= 0)) delete p.at; } }
function dropNode(i) { spec.parts = spec.parts.filter(p => { if (p.t === 'rope' && p.via.length > 2 && p.via.indexOf(i) > 0 && p.via.indexOf(i) < p.via.length - 1) { p.via = p.via.filter(v => v !== i); delete p.side; delete p.L; return true; } return !refs(p).includes(i); }); spec.nodes[i] = { x: 0, y: 0 }; tidy(); }
function merge(a, b) {   // node a becomes node b
  if (a === b || spec.parts.some(p => !['motor', 'twist', 'weld'].includes(p.t) && refs(p).includes(a) && refs(p).includes(b)) || spec.parts.some(p => p.t === 'peg' && p.p === a && spec.parts.some(q => q.t === 'peg' && q.p === b && q.a === p.a && q.b === p.b))) return false;
  const A = spec.nodes[a], B = spec.nodes[b]; if (A.auto) { delete A.fixed; delete A.m; } if (B.auto && !A.auto) { delete B.fixed; delete B.m; delete B.auto; } if (A.fixed) B.fixed = 1; if (A.shake) B.shake = A.shake; if (A.m) B.m = R4((B.m || 0) + A.m); if (A.r && !B.r) B.r = A.r; if (A.trail) B.trail = 1; if (riding(b)) spec.parts = spec.parts.filter(p => !((p.t === 'slide' || p.t === 'on') && p.p === a));
  renumber(i => i === a ? b : i); spec.nodes[a] = { x: 0, y: 0 }; const fix = b > a ? b - 1 : b; tidy(); return fix < spec.nodes.length ? fix + 1 : true;
}
function ride(i, k) {    // node i goes onto the bar or rail that is part k: it slides in a slot, and is pinned to a plain bar
  const p = spec.parts[k]; if (p.t === 'disc') return pegOn(i, p); if (riding(i) || p.a === i || p.b === i) return; const n = spec.nodes[i], a = spec.nodes[p.a], b = spec.nodes[p.b]; if (n.auto) { delete n.fixed; delete n.auto; } const s = along([n.x, n.y], [a.x, a.y], [b.x, b.y])[0];
  spec.parts.push(p.t === 'rail' || p.slot ? { t: 'slide', p: i, a: p.a, b: p.b, f: max(.06, min(.94, s)), mu: 0, mus: 0, stops: .1 } : { t: 'on', p: i, a: p.a, b: p.b, s }); follow();
}
function pegOn(i, d) { const n = spec.nodes[i]; if (d.a === i || d.b === i || peg(i)) return; if (n.auto && n.fixed) { delete n.fixed; if (!n.m) delete n.auto; } const { u, v } = onDisc([n.x, n.y], d); spec.parts.push({ t: 'peg', p: i, a: d.a, b: d.b, u, v }); follow(); }
function addPoint(d) {      // in the widest gap along the rim
  const a = spec.nodes[d.a], mine = spec.parts.filter(p => p.t === 'peg' && p.a === d.a && p.b === d.b && hypot(p.u, p.v) > .8).map(p => Math.atan2(p.v, p.u)), all = [0, ...mine].map(v => (v + 2 * PI) % (2 * PI)).sort((x, y) => x - y); let g = 0, th = PI; all.forEach((v, i) => { const w = (all[i + 1] ?? all[0] + 2 * PI) - v; if (w > g + 1e-6) { g = w; th = v + w / 2; } });
  const i = spec.nodes.push({ x: a.x, y: a.y }) - 1; spec.parts.push({ t: 'peg', p: i, a: d.a, b: d.b, u: +Math.cos(th).toFixed(6), v: +Math.sin(th).toFixed(6) }); follow(); return i;
}
// what else holds on to node i, besides the wheel it belongs to
const loaded = (i, d) => spec.parts.some(p => p !== d && refs(p).includes(i) && !(p.t === 'peg' && p.a === d.a && p.b === d.b) && !(['motor', 'twist', 'weld'].includes(p.t) && [p.a, p.b].every(q => !q || q.includes(d.a) && q.includes(d.b)))) || !!(spec.nodes[i].m || spec.nodes[i].fixed);
function freeRim(d) {       // the first rim point carries the wheel's own mark, so "deleting" it leaves a bare one there
  const i = d.b, n = spec.nodes[i], j = spec.nodes.push({ x: n.x, y: n.y }) - 1, a = d.a; for (const p of spec.parts) { if ((p.t === 'disc' || p.t === 'peg') && p.a === a && p.b === i) p.b = j; else if (['motor', 'twist', 'weld'].includes(p.t)) for (const q of [p.a, p.b]) if (q && q.includes(a) && q.includes(i)) q[q.indexOf(i)] = j; }
}
function follow() { for (let k = 0; k < 3; k++) for (const p of spec.parts) if (p.t === 'peg') { const a = spec.nodes[p.a], b = spec.nodes[p.b], n = spec.nodes[p.p], dx = b.x - a.x, dy = b.y - a.y; n.x = a.x + p.u * dx - p.v * dy; n.y = a.y + p.u * dy + p.v * dx; } else if (p.t === 'on' || p.t === 'slide') { const a = spec.nodes[p.a], b = spec.nodes[p.b], n = spec.nodes[p.p]; const held = peg(p.p); if (p.t === 'slide' && (p.f == null || held)) p.f = along([n.x, n.y], [a.x, a.y], [b.x, b.y])[0]; if (held) continue; const s = p.t === 'on' ? p.s : p.f; n.x = a.x + s * (b.x - a.x); n.y = a.y + s * (b.y - a.y); } }
function moved() { follow(); for (const p of spec.parts) { if (p.t === 'rope') { delete p.L; delete p.side; } if (p.t === 'bar' || p.t === 'disc') delete p.L; } }
// a snapshot before each change, for undo
function save() { past.push(JSON.stringify({ spec, name, about, from })); if (past.length > 80) past.shift(); future.length = 0; }
function back(a, b) { if (!a.length) return; b.push(JSON.stringify({ spec, name, about, from })); ({ spec, name, about, from } = JSON.parse(a.pop())); pick = null; run = false; fresh(); panel(); }
function tell(s) { flash = s; flashAt = performance.now(); $('hint').textContent = s; }
function rewind(why) { if (begun) { run = false; begun = false; if (why) tell('Back at the start, so you can build.'); fresh(); } }

const clean = () => { const s = copy(spec); s.g = spec.g ?? 9.81; return s; };
function fresh() {    // compile the drawing
  begun = false; tail = []; tail2 = []; hist = []; gaps = []; bad = ''; twin = null; slow = 1; sim = null;
  if (spec.nodes.length) { try { sim = new Machine(clean(), { tol: TOL }); facts = sim.stop ? null : sim.analyze(); V0 = sim.energy().V; } catch (e) { sim = null; console.error(e); } }
  buttons(); describe(); dirty = true;
}
function start() {
  if (!sim || sim.stop) return; if (facts && !sim.free.length) return; begun = true; run = true; sim.log = [];
  if (twinOn) makeTwin(); buttons();
}
function makeTwin() { twin = new Machine(clean(), { tol: TOL }); twin.apart = twin.nudge(1e-3, 3); if (!twin.apart || twin.stop) twin = null; }

// ---------- words ----------
const many = (n, a, b) => `${n} ${n === 1 ? a : b}`;
function describe() {
  $('name').textContent = name || (spec.nodes.length ? 'Your machine' : 'Empty paper'); $('about').textContent = about; const L = []; let d = '';
  if (!spec.nodes.length) L.push('Drag an anchor and a bar onto the paper, or open a ready-made machine.');
  else if (!sim) L.push(['This drawing can’t be solved. Undo the last change.']);
  else if (sim.stop === 'apart') L.push(['These parts don’t fit together: a bar or a rope would have to change its length.']);
  else if (sim.stop === 'fight') L.push([spec.parts.some(p => p.law === 'hold') ? 'The motor holds its speed exactly, but this machine can’t turn that way. Untick “Hold this speed exactly”, or free a joint.' : 'The shaker can’t move this joint, because rods or anchors hold it in place. Free a joint, or turn the shaker’s direction.']);
  else if (facts) {
    const f = facts, ropes = f.taut < f.dof, n = ropes ? f.taut : f.dof; d = `<b>${n}</b>${n === 1 ? 'degree of freedom' : 'degrees of freedom'}${ropes ? `, ${f.dof} when ${sim.ropes.length > 1 ? 'the ropes go' : 'the rope goes'} slack` : sim.ropes.length ? ` with the ${sim.ropes.length > 1 ? 'ropes' : 'rope'} slack` : ''}`;
    if (!sim.free.length) L.push('Nothing here can move: every point is anchored.');
    else if (!f.mobile && f.counted) L.push(['This machine is locked at a dead center. The rods lie so that a joint could move sideways only by nothing at all.']);
    else if (!f.dof) L.push(['This machine can’t move. Its joints leave it no freedom.']);
    if (f.extra) L.push(`${many(f.extra, 'constraint', 'constraints')} more than needed, so the forces inside aren’t unique.${f.dof ? ' The motion is.' : ''}`);
    if (f.special && f.mobile) L.push('It starts lined up at a dead center, where it could go either way.');
    const g = [...Array(sim.n).keys()], root = i => { while (g[i] !== i) i = g[i]; return i; }; for (const p of spec.parts) { const r = refs(p); r.forEach(i => { g[root(i)] = root(r[0]); }); } const ok = new Set(spec.nodes.map((n, i) => n.fixed ? root(i) : -1)); if (sim.free.some(i => !ok.has(root(i)))) L.push('Part of it isn’t tied to an anchor, so it will fall.');
    const li = sim.notes.filter(n => n.kind === 'light').length; if (li) L.push(`${many(li, 'loose joint has', 'loose joints have')} no mass of ${li === 1 ? 'its' : 'their'} own and got 10 g.`);
    if (f.mobile && !spec.nodes.some(n => n.shake)) { let q = 0; sim.settle(); for (let i = 2 * sim.n; i < 4 * sim.n; i++) q = max(q, abs(sim.K[0][i]), abs(sim.y[i])); if (q < 1e-6) L.push('It’s in balance now. Press play and give it a pull.'); }
  }
  if (bad) L.unshift([bad]); $('dof').innerHTML = d; $('notes').innerHTML = L.map(l => Array.isArray(l) ? `<li class="bad">${l[0]}</li>` : `<li>${l}</li>`).join('');
}
const STOPS = { fight: 'Stopped: the motor holds its speed exactly, but the machine can’t turn any further. Untick “Hold this speed exactly” to give it a torque limit.', stuck: 'Stopped: the parts jammed in a position the solver can’t carry on from. Reset and change a length.' };

// ---------- the panel for one part ----------
const range = (label, val, lo, hi, step, unit, set, soft) => ({ label, val, lo, hi, step, unit, set, soft });
function panel() {
  dirty = true; const E = $('edit'); if (!pick || (pick.node != null ? !spec.nodes[pick.node] : !spec.parts[pick.part])) { pick = null; E.hidden = true; E.dataset.of = ''; kinds(); return; }
  const rows = []; let title = ''; const head = s => rows.push(s), tick = (label, val, set) => rows.push({ label, val, set, tick: 1 });
  if (pick.node != null) {
    const i = pick.node, n = spec.nodes[i], r = riding(i), B = bars(i), w = peg(i), rim = rims(i)[0]; title = n.shake ? 'Shaker' : n.r ? 'Pulley' : n.fixed ? 'Anchor' : r && r.t === 'slide' ? 'Slider' : n.m ? 'Mass' : w || rim ? 'Wheel point' : 'Joint';
    if (!n.fixed) rows.push(range('Mass', n.m || 0, 0, 5, .05, 'kg', v => { n.m = v; delete n.auto; if (n.lent) n.lent &= ~2; }));
    if (w) { const c = spec.nodes[w.a], e = spec.nodes[w.b], R = hypot(e.x - c.x, e.y - c.y), z = hypot(w.u, w.v), th = Math.atan2(w.v, w.u), put = (l, a) => { w.u = l * Math.cos(a); w.v = l * Math.sin(a); follow(); };
      rows.push(range('From center', R4(z * R), 0, R4(R), .005, 'm', v => put(min(1, max(1e-3, v / R)), Math.atan2(w.v, w.u) || th))); rows.push(range('Round the wheel', round(((th * 180 / PI) + 360) % 360), 0, 360, 1, '°', v => put(hypot(w.u, w.v), v * PI / 180))); }
    if (n.r) rows.push(range('Radius', n.r, .06, .6, .01, 'm', v => { n.r = v; spec.parts.forEach(p => { if (p.t === 'rope') { delete p.L; } }); }));
    if (r && r.t === 'slide') { rows.push(range('Dry friction μ', r.mu, 0, 1, .01, '', v => { r.mu = v; r.mus = max(r.mus || 0, v); })); rows.push(range('To unstick μₛ', r.mus ?? r.mu, 0, 1.5, .01, '', v => { r.mus = max(v, r.mu); })); rows.push(range('Oily friction', r.c || 0, 0, 5, .05, 'N·s/m', v => { r.c = v; })); tick('Stop at the ends of the slot', r.stops != null, v => { if (v) r.stops = .1; else delete r.stops; }); }
    if (n.shake) { head('Shaking'); rows.push(range('Reach', n.shake.a, 0, .3, .005, 'm', v => { n.shake.a = v; })); rows.push(range('Rate', n.shake.f, .1, 40, .1, 'per s', v => { n.shake.f = v; })); rows.push(range('Direction', round((n.shake.dir ?? PI / 2) * 180 / PI), 0, 180, 5, '°', v => { n.shake.dir = v * PI / 180; })); }
    if (!n.fixed && !w && !(r && r.t === 'on')) { head('Push at the start'); rows.push(range('Right', n.vx || 0, -6, 6, .1, 'm/s', v => { n.vx = v; })); rows.push(range('Up', n.vy || 0, -6, 6, .1, 'm/s', v => { n.vy = v; })); }
    spec.parts.forEach((p, k) => { if ((p.t === 'motor' || p.t === 'twist') && at(p) === i) turner(p, k, rows, head, tick); });
    const free = !spec.parts.some(p => p.t === 'twist' && at(p) === i);
    if (B.length && free && pair(i)) rows.push({ button: 'Add pin friction', go: () => { const q = pair(i); spec.parts.push({ t: 'twist', a: q[0], b: q[1], k: 0, c: .05 }); } });
    if (B.length === 2 && !n.fixed) { const w = spec.parts.find(p => p.t === 'weld' && p.a.includes(i) && p.b && p.b.includes(i)); tick('Weld the two bars together', !!w, v => { if (v) spec.parts.push({ t: 'weld', a: [B[0].a, B[0].b], b: [B[1].a, B[1].b] }); else spec.parts.splice(spec.parts.indexOf(w), 1); }); }
    if (!(r && r.t === 'slide' && spec.parts.some(p => p.t === 'rail' && p.a === r.a && p.b === r.b && n.fixed)) && !spec.parts.some(p => p.t === 'rail' && (p.a === i || p.b === i))) tick('Anchored', !!n.fixed, v => { if (v) n.fixed = 1; else { delete n.fixed; delete n.shake; } delete n.auto; delete n.lent; });
    if (!n.fixed) tick('Leave a trail', !!n.trail, v => { if (v) n.trail = 1; else delete n.trail; });
    if (w && loaded(i, spec.parts.find(d => d.t === 'disc' && d.a === w.a && d.b === w.b) || w)) rows.push({ button: 'Take it off the wheel', go: () => { spec.parts.splice(spec.parts.indexOf(w), 1); const c = spec.nodes[w.a], l = hypot(n.x - c.x, n.y - c.y) || 1; n.x += .2 * (n.x - c.x) / l; n.y += .2 * (n.y - c.y) / l; moved(); } });
    if (r) rows.push({ button: r.t === 'slide' ? 'Take it off the slot' : 'Take it off the bar', go: () => { spec.parts.splice(spec.parts.indexOf(r), 1); n.y -= .25; if (!n.m && !n.fixed) n.m = .5; tidy(); pick = null; } });
  } else {
    const p = spec.parts[pick.part], a = spec.nodes[p.a], b = spec.nodes[p.b], L = p.t === 'rope' ? 0 : hypot(a.x - b.x, a.y - b.y); title = { bar: p.slot ? 'Slot arm' : p.m > 0 ? 'Bar' : 'Weightless rod', disc: 'Wheel', spring: 'Spring', damper: 'Damper', rope: 'Rope', rail: 'Rail' }[p.t];
    if (p.t === 'bar' || p.t === 'disc') { rows.push(range(p.t === 'bar' ? 'Length' : 'Radius', R4(L), p.t === 'bar' ? .1 : .08, p.t === 'bar' ? 4 : 1.5, .01, 'm', v => resize(p, v))); rows.push(range('Mass', p.m || 0, 0, 6, .05, 'kg', v => { p.m = v; })); if (p.t === 'bar') tick('Slotted, so that things slide in it', !!p.slot, v => { if (v) { p.slot = 1; spec.parts.forEach(q => { if (q.t === 'on' && q.a === p.a && q.b === p.b && !spec.nodes[q.p].fixed) { q.t = 'slide'; q.f = q.s; delete q.s; q.mu = q.mus = 0; q.stops = .1; } }); } else { delete p.slot; spec.parts.forEach(q => { if (q.t === 'slide' && q.a === p.a && q.b === p.b) { q.t = 'on'; q.s = q.f ?? .5; } }); } }); }
    if (p.t === 'disc') { const own = rows.splice(0), k = 1 + spec.parts.filter(q => q.t === 'peg' && q.a === p.a && q.b === p.b).length; head(`${many(k, 'point', 'points')} on the wheel`); rows.push({ button: 'Add a point', go: () => { addPoint(p); } }); rows.push({ note: 'Or drop any part’s end on the wheel. Drag a point to move it.' }, ...own); }
    if (p.t === 'spring') { rows.push(range('Stiffness k', p.k, 0, 200, 1, 'N/m', v => { p.k = v; })); rows.push(range('Natural length', R4(p.L0 ?? L), 0, 4, .01, 'm', v => { p.L0 = v; })); rows.push(range('Damping c', p.c || 0, 0, 10, .05, 'N·s/m', v => { p.c = v; })); }
    if (p.t === 'damper') rows.push(range('Damping c', p.c, 0, 20, .1, 'N·s/m', v => { p.c = v; }));
    if (p.t === 'rope') { const R = sim && sim.ropes.find(r => r.part === pick.part), now = R ? R.row.L : 1; rows.push(range('Length', R4(now), .2, max(4, R4(now + 2)), .01, 'm', v => { p.L = v; })); if (p.via.length > 2) rows.push({ button: 'Take it off the last pulley', go: () => { p.via.splice(-2, 1); delete p.side; delete p.L; tidy(); } }); else head('To run it over a pulley, drag the rope onto one.'); }
    if (p.t === 'rail') rows.push(range('Length', R4(L), .4, 8, .05, 'm', v => resize(p, v)));
  }
  const kept = E.dataset.of === JSON.stringify(pick) ? E.querySelector('.rows')?.scrollTop : 0; E.dataset.of = JSON.stringify(pick);
  E.hidden = false; E.innerHTML = `<h2><span>${title}</span><button class="btn" id="gone">Delete</button><button class="ib" id="done" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.400 5 5.600 5.600L17.600 5 19 6.400 13.400 12l5.600 5.600-1.400 1.400-5.600-5.600L6.400 19 5 17.600l5.600-5.600L5 6.400z"/></svg></button></h2><div class="rows">` + rows.map((r, i) => typeof r === 'string' ? `<h3>${r}</h3>` : r.note ? `<p class="fine">${r.note}</p>` : r.button ? `<div class="acts"><button class="btn" data-i="${i}">${r.button}</button></div>` : r.tick ? `<label class="tick"><input type="checkbox" id="f${i}" data-i="${i}"${r.val ? ' checked' : ''}>${r.label}</label>` : `<div class="row"><label for="f${i}">${r.label}</label><input type="range" id="f${i}" data-i="${i}" min="${r.lo}" max="${r.hi}" step="${r.step}" value="${r.val}"><span><input type="number" data-i="${i}" step="any" value="${+(+r.val).toFixed(3)}" aria-label="${r.label}"></span></div>`).join('') + '</div>';
  if (kept) E.querySelector('.rows').scrollTop = kept; kinds(); beside();
  rows.forEach((r, i) => { if (r.unit) { const l = E.querySelector(`label[for=f${i}]`); if (l) l.append(` (${r.unit})`); } });
  let held = false; const apply = (i, v, end) => { const r = rows[i]; if (!held) { save(); held = true; } const go = run; r.set(v); if (r.tick) { change(); if (go) start(); panel(); return; } change(); if (go) start(); if (end) held = false; };
  E.oninput = e => { const i = e.target.dataset.i; if (i == null || e.target.type === 'checkbox') return; if (e.target.type === 'range') { E.querySelector(`input[type=number][data-i="${i}"]`).value = +(+e.target.value).toFixed(3); apply(i, +e.target.value); } };
  E.onchange = e => { const i = e.target.dataset.i; if (i == null) return; if (e.target.type === 'checkbox') return apply(i, e.target.checked, true); if (e.target.type === 'range') { held = false; return; } const r = rows[i], v = e.target.value === '' ? NaN : +e.target.value; if (!Number.isFinite(v)) { e.target.value = r.val; return; } const lim = max(min(v, r.hi === 1 || r.hi === 1.5 ? 5 : r.hi * 20), r.lo < 0 ? r.lo * 20 : r.lo > 0 ? r.lo / 5 : 0); e.target.value = lim; $('f' + i).value = lim; apply(i, lim, true); };
  E.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'done') { pick = null; panel(); return; } if (b.id === 'gone') return remove(); const r = rows[b.dataset.i]; if (r) { save(); r.go(); rewind(); change(); panel(); } };
}
function turner(p, k, rows, head, tick) {
  if (p.t === 'motor') { head('Motor'); rows.push(range(p.law === 'hold' ? 'Speed' : 'Top speed', p.w, -12, 12, .1, 'rad/s', v => { p.w = v || .1; })); if (p.law !== 'hold') rows.push(range('Starting torque', p.T, 0, 60, .5, 'N·m', v => { p.T = v; })); tick('Hold this speed exactly', p.law === 'hold', v => { if (v) p.law = 'hold'; else delete p.law; if (p.T == null) p.T = 10; }); }
  else { head(p.k ? 'Twisting spring' : 'Pin friction'); if (p.k) rows.push(range('Stiffness', p.k, .1, 60, .1, 'N·m/rad', v => { p.k = v; })); rows.push(range('Oily friction', p.c || 0, 0, 2, .01, 'N·m·s', v => { p.c = v; })); }
  rows.push({ button: p.t === 'motor' ? 'Remove the motor' : p.k ? 'Remove the spring' : 'Remove the friction', go: () => { spec.parts.splice(spec.parts.indexOf(p), 1); } });
}
function at(p) { if (p.b) return p.b.find(i => p.a.includes(i)) ?? p.at ?? p.a[0]; const o = spec.parts.find(q => (q.t === 'on' || q.t === 'peg') && spec.nodes[q.p].fixed && p.a.includes(q.a) && p.a.includes(q.b)); return o ? o.p : p.at ?? p.a.find(i => spec.nodes[i].fixed) ?? p.a[0]; }
// what a motor or twisting spring at node i turns, and what it pushes against
function pair(i) {
  const n = spec.nodes[i], B = bars(i), on = riding(i), w = peg(i), out = q => q.a === i ? [i, q.b] : [i, q.a]; if (w) return B.length ? n.fixed ? [out(B[0]), null] : [out(B[0]), [w.a, w.b]] : n.fixed ? [[w.a, w.b], null] : null; if (!B.length && !(on && on.t === 'on' && n.fixed)) return null;
  if (n.fixed) return B.length ? [out(B[0]), null] : [[on.a, on.b], null]; if (on && spec.parts.some(p => p.t === 'bar' && p.a === on.a && p.b === on.b)) return [out(B[0]), [on.a, on.b]]; if (on) return [out(B[0]), null]; return B.length > 1 ? [out(B[1]), out(B[0])] : null;     // on a rail the block can't turn, so it pushes against that
}
function resize(p, v) {     // keep the joints: ask the solver to put the machine together with the new length
  const a = spec.nodes[p.a], b = spec.nodes[p.b], l = hypot(b.x - a.x, b.y - a.y), keep = copy(spec); if (!(v > 0)) return;
  if (p.t === 'rail') { const c = [(a.x + b.x) / 2, (a.y + b.y) / 2], q = v / l / 2; [a.x, a.y, b.x, b.y] = [c[0] + (a.x - b.x) * q, c[1] + (a.y - b.y) * q, c[0] + (b.x - a.x) * q, c[1] + (b.y - a.y) * q]; moved(); return; }
  const s = clean(); s.parts[spec.parts.indexOf(p)].L = v; const m = new Machine(s, { tol: 1e-6 }); if (m.stop === 'apart') { spec = keep; tell('The other parts don’t leave room for that length.'); return; }
  spec.nodes.forEach((n, i) => { n.x = m.y[2 * i]; n.y = m.y[2 * i + 1]; }); spec.parts.forEach(q => { if (q.t === 'slide') { delete q.f; } }); follow();
}
function change() { const p = pick; if (from) from = ''; fresh(); pick = p; stash(); }
function remove() { if (!pick) return; const own = pick.node != null ? rims(pick.node) : []; if (own.length && !loaded(pick.node, own[0])) return tell('A wheel keeps this one point. To remove the wheel, click its body.');
  save(); rewind(); if (pick.node != null) { own.forEach(freeRim); dropNode(pick.node); } else { spec.parts.splice(pick.part, 1); tidy(); } pick = null; change(); panel(); }

// ---------- adding a part ----------
/* q: where it was dropped, in meters. on: the node it was dropped on or that was selected (-1 for none). */
function addPart(kind, q, on = -1, tapped = false) {
  save(); rewind(true); const n = o => spec.nodes.push({ x: R4(q[0]), y: R4(q[1]), ...o }) - 1, N = i => spec.nodes[i], no = s => { past.pop(); tell(s); return false; }; let sel = null;
  const seg = on < 0 ? segAt(q, spec.parts.map((p, i) => ['bar', 'rail', 'rope'].includes(p.t) || p.t === 'disc' && ['anchor', 'mass', 'shaker'].includes(kind) ? -1 : i), REACH + 6) : -1;
  if (kind === 'anchor' || kind === 'mass' || kind === 'shaker') {
    const i = on >= 0 ? on : n(); if (kind === 'mass') { N(i).m = max(N(i).m || 0, 1); if (on < 0 && !(seg >= 0 && spec.parts[seg].t !== 'rope')) { delete N(i).fixed; } } else { N(i).fixed = 1; delete N(i).auto; if (kind === 'shaker') N(i).shake = { a: .1, f: 1.5, dir: 0 }; }
    if (on < 0 && seg >= 0 && spec.parts[seg].t !== 'rope') ride(i, seg); sel = i;
  } else if (kind === 'motor' || kind === 'twist') {
    if (on < 0) return no(`Drop the ${kind === 'motor' ? 'motor' : 'twisting spring'} on a joint.`); const b = pair(on); if (!b) return no('It needs something to turn and something to push against: an anchor with a bar, or two bars that meet.');
    spec.parts = spec.parts.filter(p => !(p.t === kind && at(p) === on)); spec.parts.push(kind === 'motor' ? { t: 'motor', a: b[0], b: b[1], at: on, w: 4, T: 15 } : { t: 'twist', a: b[0], b: b[1], at: on, k: 8, c: .02 }); sel = on;
  } else if (kind === 'pulley') {
    if (on >= 0) { N(on).r = .2; sel = on; } else { const i = sel = n({ fixed: 1, r: .2 }); if (seg >= 0 && spec.parts[seg].t === 'rope') thread(spec.parts[seg], i); else if (tapped) { const l = n({ m: 1 }), r = n({ m: 1.2 }); N(l).x -= .2; N(r).x += .2; N(l).y -= 1.2; N(r).y -= .9; spec.parts.push({ t: 'rope', via: [l, i, r] }); } }
  } else if (kind === 'slider') {
    let k = seg >= 0 && spec.parts[seg].t !== 'rope' ? seg : -1, i = on;
    if (on >= 0 && !riding(on)) { const [a, b] = [n({ fixed: 1 }), n({ fixed: 1 })]; N(a).x = N(on).x - 1; N(b).x = N(on).x + 1; N(a).y = N(b).y = N(on).y; spec.parts.push({ t: 'rail', a, b }); if (N(on).fixed) return no('That point is anchored, so it can’t slide.'); if (!N(on).m) N(on).m = .5; ride(on, spec.parts.length - 1); sel = on; }
    else { if (k < 0) { const a = n({ fixed: 1 }), b = n({ fixed: 1 }); N(a).x -= 1.1; N(b).x += 1.1; k = spec.parts.push({ t: 'rail', a, b }) - 1; } else if (spec.parts[k].t === 'bar' && !spec.parts[k].slot) spec.parts[k].slot = 1; i = n({ m: .5 }); ride(i, k); sel = i; }
  } else {
    const [dx, dy] = PAIR[kind], under = kind === 'rope' ? nodeAt(q, [], 30) : -1;
    if (kind === 'rope' && under >= 0 && N(under).r) { const r = N(under).r, a = n({ m: 1 }), b = n({ m: 1.2 }); Object.assign(N(a), { x: N(under).x - r, y: N(under).y - 1.2 }); Object.assign(N(b), { x: N(under).x + r, y: N(under).y - .9 }); sel = { part: spec.parts.push({ t: 'rope', via: [a, under, b] }) - 1 }; }
    else {
      const mid = on < 0 && !tapped, from2 = on >= 0 ? [N(on).x, N(on).y] : mid ? [q[0] - dx / 2, q[1] - dy / 2] : q, end = (p, o) => { const hit = nodeAt(p, on >= 0 ? [on] : [], REACH + 5); if (hit >= 0) return hit; const k = segAt(p, spec.parts.map((x, j) => ['bar', 'rail', 'disc'].includes(x.t) ? -1 : j), REACH), i = spec.nodes.push({ x: R4(p[0]), y: R4(p[1]), ...o }) - 1; if (k >= 0) ride(i, k); return i; };
      const isRail = kind === 'rail', a = on >= 0 && !isRail ? on : end(from2, { fixed: 1, auto: isRail ? undefined : 1 }), far = [from2[0] + dx, from2[1] + dy]; if (isRail && nodeAt(far, [], REACH) >= 0) return no('Give the rail some empty space.');
      const b = isRail ? n({ fixed: 1 }) : end(far, ['spring', 'rope', 'damper'].includes(kind) ? { m: .5, auto: 1 } : {}); if (isRail) { N(b).x = far[0]; N(b).y = far[1]; delete N(a).auto; } if (a === b) return no('There isn’t room for it there.');
      const p = { bar: { t: 'bar', a, b, m: .5 }, slot: { t: 'bar', a, b, m: .8, slot: 1 }, wheel: { t: 'disc', a, b, m: 1 }, spring: { t: 'spring', a, b, k: 40 }, damper: { t: 'damper', a, b, c: 2 }, rope: { t: 'rope', via: [a, b] }, rail: { t: 'rail', a, b } }[kind]; if (kind === 'spring' && spec.parts.every(x => x.t !== 'damper' || !(x.a === a && x.b === b))) p.L0 = R4(hypot(dx, dy)); sel = { part: spec.parts.push(p) - 1 };
    }
  }
  if (!name) about = ''; pick = typeof sel === 'number' ? { node: sel } : sel; follow(); const keep = pick; tidyKeep(); change(); pick = keep; if (tapped) { pick = null; tell('Added. ' + (coarse ? 'Tap' : 'Click') + ' a part to change it.'); } panel(); return true;
}

// ---------- changing one kind of part into another ----------
const NAMES = Object.fromEntries(PARTS.map(([k, n]) => [k, n.toLowerCase()])), LINKS = ['bar', 'slot', 'wheel', 'spring', 'damper', 'rope', 'rail'], an = k => (/^[aeiou]/.test(NAMES[k] || k) ? 'an ' : 'a ') + (NAMES[k] || k);
function kindOf(p) {
  if (!p) return ''; if (p.part != null) { const q = spec.parts[p.part]; return q.t === 'disc' ? 'wheel' : q.t === 'bar' ? q.slot ? 'slot' : 'bar' : q.t; }
  const n = spec.nodes[p.node], r = riding(p.node); return n.shake ? 'shaker' : n.r ? 'pulley' : n.fixed ? 'anchor' : r && r.t === 'slide' ? 'slider' : n.m ? 'mass' : 'joint';
}
const turns = i => spec.parts.find(p => (p.t === 'motor' || p.t === 'twist' && p.k) && at(p) === i);
function kinds() {      // in the parts bar: which kind the chosen part is, and which it can't become
  const is = pick ? kindOf(pick) : '', link = LINKS.includes(is), t = pick && pick.node != null ? turns(pick.node) : null; for (const b of $('parts').children) { const k = b.dataset.k, on = !!pick && (k === is || !!t && t.t === k); b.toggleAttribute('data-is', on); b.toggleAttribute('data-no', !!pick && !on && LINKS.includes(k) !== link); }
}
/* The chosen part becomes another kind where it is, with its joints and the numbers both kinds have. A plain sentence back means that
   it can't, and then nothing has changed. */
function swap(kind) {
  if (!pick) return false; const was = kindOf(pick), go = run, before = JSON.stringify({ spec, name, about, from }), p0 = { ...pick }; const spin = pick.node != null && turns(pick.node); if (kind === was && !(spin && kind === 'anchor')) { tell(`It’s already ${an(kind)}.`); return false; }
  const why = LINKS.includes(was) ? swapLink(spec.parts[pick.part], was, kind) : swapNode(pick.node, was, kind);
  if (why && why.no) { ({ spec, name, about, from } = JSON.parse(before)); pick = p0; tell(why.no); dirty = true; return false; }
  const part = pick.part != null ? spec.parts[pick.part] : null; past.push(before); if (past.length > 80) past.shift(); future.length = 0; moved(); if (part) { tidy(); pick = { part: spec.parts.indexOf(part) }; } else tidyKeep();
  rewind(); change(); if (go) start(); panel(); tell(why && why.say || (['motor', 'twist'].includes(kind) ? `It has ${an(kind)} now.` : `It’s ${an(kind)} now.`)); return true;
}
function lend(n, bit) { if (bit === 1 && !n.fixed) { n.fixed = 1; n.lent = (n.lent || 0) | 1; } if (bit === 2 && !n.m && !n.fixed) { n.m = .5; n.lent = (n.lent || 0) | 2; } }
function repay(n, bits) { const l = (n.lent || 0) & bits; if (l & 1) delete n.fixed; if (l & 2) delete n.m; if (l) { n.lent &= ~l; if (!n.lent) delete n.lent; } }
function swapLink(p, was, kind) {
  if (!LINKS.includes(kind)) return { no: ['motor', 'twist'].includes(kind) ? `${kind === 'motor' ? 'A motor' : 'A twister'} goes on a joint. Click the joint first.` : `${an(was)[0].toUpperCase() + an(was).slice(1)} can’t become ${an(kind)}. Drag the ${NAMES[kind]} onto the figure to add one.` };
  const N = spec.nodes, rope = p.via, a0 = rope ? rope[0] : p.a, b0 = rope ? rope[rope.length - 1] : p.b, mine = q => q !== p && q.a === a0 && q.b === b0 && !(spec.parts.some(o => o !== p && (o.t === 'bar' || o.t === 'rail' || o.t === 'disc') && o.a === a0 && o.b === b0)), solid = ['bar', 'slot', 'wheel'].includes(kind);
  if (a0 === b0) return { no: 'Both of its ends are on the same joint.' };
  let riders = rope ? [] : spec.parts.filter(q => ['on', 'slide', 'peg'].includes(q.t) && mine(q)), lost = '';
  const bare = riders.filter(q => q.t === 'peg' && !loaded(q.p, p)); if (kind !== 'wheel') { spec.parts = spec.parts.filter(q => !bare.includes(q)); riders = riders.filter(q => !bare.includes(q)); }
  if (riders.length && ['spring', 'damper', 'rope'].includes(kind)) return { no: `${an(kind)[0].toUpperCase() + an(kind).slice(1)} can’t hold what is joined along this ${NAMES[was]}. Take that off first.` };
  if (was === 'wheel' && kind !== 'wheel' && riders.some(q => abs(q.v) > .02 || q.u < .01 || q.u > .99)) return { no: `${an(kind)[0].toUpperCase() + an(kind).slice(1)} can only hold points on its own line. Take the others off the wheel first.` };
  const len = hypot(N[a0].x - N[b0].x, N[a0].y - N[b0].y); if (len < .02) return { no: 'Its ends are too close together for that.' };
  const other = i => spec.parts.some(q => q !== p && !riders.includes(q) && refs(q).includes(i)), turned = spec.parts.filter(q => ['motor', 'twist', 'weld'].includes(q.t) && [q.a, q.b].some(z => z && z.includes(a0) && z.includes(b0)));
  let a = a0, b = b0;
  // the ends: a rail is anchored at both, and what isn't solid needs something heavy to hold
  if (was === 'rail' && kind !== 'rail') { for (const i of [a, b]) repay(N[i], 1); if (N[a].fixed && N[b].fixed && !N[b].shake && !other(b)) delete N[b].fixed; }
  if (solid) for (const i of [a, b]) repay(N[i], 2);
  if (kind === 'rail') { for (const i of [a, b]) if (riding(i) || peg(i) || rims(i).some(d => d !== p)) return { no: 'A rail has to be anchored at both ends, and one of these ends rides on another part.' }; for (const i of [a, b]) lend(N[i], 1); }
  if (kind === 'wheel') for (const i of [b, a]) if (N[i].fixed && !N[a].fixed) [a, b] = [b, a];     // turn it about the end that is anchored
  const flip = a !== a0, m = p.m, keep = { bar: { t: 'bar', a, b, m: m ?? .5 }, slot: { t: 'bar', a, b, m: m ?? .8, slot: 1 }, wheel: { t: 'disc', a, b, m: m || 1 }, spring: { t: 'spring', a, b, k: 40, L0: R4(len), ...(p.c ? { c: p.c } : {}) }, damper: { t: 'damper', a, b, c: p.c || 2 }, rope: { t: 'rope', via: [a, b] }, rail: { t: 'rail', a, b } }[kind];
  for (const k of Object.keys(p)) delete p[k]; Object.assign(p, keep);
  for (const q of riders) { const s = q.t === 'on' ? q.s : q.t === 'peg' ? q.u : q.f ?? .5, i = q.p, old = { mu: q.mu, mus: q.mus, c: q.c, stops: q.stops }; for (const k of Object.keys(q)) delete q[k]; const f = flip ? 1 - s : s;
    if (kind === 'wheel') { Object.assign(q, { t: 'peg', p: i, a, b, u: f, v: 0 }); } else if (kind === 'bar' || N[i].fixed) Object.assign(q, { t: 'on', p: i, a, b, s: f }); else Object.assign(q, { t: 'slide', p: i, a, b, f, mu: old.mu || 0, mus: old.mus || 0, stops: old.stops ?? .1 }, old.c ? { c: old.c } : {}); }
  if (kind === 'rail') for (const q of riders) { if (q.t === 'on' && N[q.p].fixed) spec.parts.splice(spec.parts.indexOf(q), 1); }
  if (!solid && kind !== 'rail') { for (const i of [a, b]) if (!bars(i).length && !peg(i) && !riding(i)) lend(N[i], 2); }
  if (turned.length && !solid) { spec.parts = spec.parts.filter(q => !turned.includes(q)); const w = turned.some(q => q.t === 'motor') ? 'motor' : turned.some(q => q.t === 'twist') ? 'twister' : 'weld'; lost = `It’s ${an(kind)} now. The ${w} had nothing left to turn, so it’s gone.`; }
  return { say: lost };
}
function swapNode(i, was, kind) {
  const n = spec.nodes[i], r = riding(i), w = peg(i) || rims(i)[0], railEnd = spec.parts.some(p => p.t === 'rail' && (p.a === i || p.b === i)), onRail = r && r.t === 'slide' && spec.parts.some(p => p.t === 'rail' && p.a === r.a && p.b === r.b);
  if (LINKS.includes(kind)) return { no: `${an(was)[0].toUpperCase() + an(was).slice(1)} can’t become ${an(kind)}. Drag the ${NAMES[kind]} onto it to join one.` };
  if (kind === 'motor' || kind === 'twist') { const q = pair(i); if (!q) return { no: `${kind === 'motor' ? 'A motor' : 'A twister'} needs something to turn and something to push against: an anchor with a bar or wheel, or two bars that meet.` }; spec.parts = spec.parts.filter(p => !((p.t === 'motor' || p.t === 'twist' && (p.k || kind === 'twist')) && at(p) === i)); spec.parts.push(kind === 'motor' ? { t: 'motor', a: q[0], b: q[1], at: i, w: 4, T: 15 } : { t: 'twist', a: q[0], b: q[1], at: i, k: 8, c: .02 }); return null; }
  if (kind === was) { const p = turns(i); spec.parts.splice(spec.parts.indexOf(p), 1); return { say: `It’s a plain anchor now, without the ${p.t === 'motor' ? 'motor' : 'twister'}.` }; }
  if (railEnd && kind !== 'anchor') return { no: 'This is the end of a rail, so it stays anchored.' };
  if (kind === 'slider' && w) return { no: 'A point on a wheel is fixed to it, so it can’t slide.' };
  if (kind === 'slider' && r && n.fixed) return { no: 'A bar turns on this anchor, so it can’t slide.' };
  const tied = spec.parts.filter(p => ['motor', 'twist'].includes(p.t) && at(p) === i), ropes = () => spec.parts.forEach(p => { if (p.t === 'rope' && p.via.includes(i)) { delete p.L; delete p.side; } }); delete n.auto; delete n.lent;
  if (n.r && kind !== 'pulley') { delete n.r; ropes(); } if (kind !== 'shaker') delete n.shake;
  if (kind === 'mass') { delete n.fixed; n.m = n.m || 1; if (r && r.t === 'slide') spec.parts.splice(spec.parts.indexOf(r), 1); }
  else if (kind === 'anchor' || kind === 'shaker') { n.fixed = 1; if (onRail) spec.parts.splice(spec.parts.indexOf(r), 1); if (kind === 'shaker') n.shake = { a: .1, f: 1.5, dir: 0 }; }
  else if (kind === 'pulley') { n.r = .2; ropes(); if (!n.fixed && !n.m) n.m = .5; }
  else if (kind === 'slider') { delete n.fixed; n.m = n.m || .5; if (r && r.t === 'on') { const bar = spec.parts.find(p => p.t === 'bar' && p.a === r.a && p.b === r.b); bar.slot = 1; for (const q of spec.parts) if (q.t === 'on' && q.a === r.a && q.b === r.b && !spec.nodes[q.p].fixed) { q.t = 'slide'; q.f = q.s; delete q.s; q.mu = q.mus = 0; q.stops = .1; } }
    else if (!r) { const a = spec.nodes.push({ x: R4(n.x - 1), y: n.y, fixed: 1 }) - 1, b = spec.nodes.push({ x: R4(n.x + 1), y: n.y, fixed: 1 }) - 1; ride(i, spec.parts.push({ t: 'rail', a, b }) - 1); } }
  let say = ''; for (const p of tied) { const q = pair(i); if (q) { p.a = q[0]; p.b = q[1]; p.at = i; } else { spec.parts.splice(spec.parts.indexOf(p), 1); say = `It’s ${an(kind)} now. The ${p.t === 'motor' ? 'motor' : 'twister'} had nothing left to push against, so it’s gone.`; } }
  return { say };
}

// ---------- the settings, right beside the part ----------
let side = -1, sideOf = '';
function beside() {
  const E = $('edit'); if (!pick || E.hidden) return; if (getComputedStyle(E).position !== 'absolute') { E.style.left = E.style.top = ''; return; } if (E.contains(document.activeElement) && E.matches(':active')) return;      // it stays put while one of its sliders is being dragged
  const pts = [], add = (i, r = 0) => { const [x, y] = px(...place(i)); if (r) for (let k = 0; k < 12; k++) pts.push([x + r * Math.cos(k * PI / 6), y + r * Math.sin(k * PI / 6)]); pts.push([x, y]); };
  if (pick.node != null) { if (!spec.nodes[pick.node]) return; const n = spec.nodes[pick.node]; add(pick.node, max(n.fixed ? 26 : 16, (n.r || 0) * view.s + 4)); } else { const p = spec.parts[pick.part]; if (!p) return; const via = p.via || [p.a, p.b]; if (p.t === 'disc') { const [a, b] = [place(p.a), place(p.b)]; add(p.a, hypot(a[0] - b[0], a[1] - b[1]) * view.s + 8); } else for (let k = 1; k < via.length; k++) { const [a, b] = [px(...place(via[k - 1])), px(...place(via[k]))]; for (let j = 0; j <= 12; j++) pts.push([a[0] + (b[0] - a[0]) * j / 12, a[1] + (b[1] - a[1]) * j / 12]); } }
  const w = E.offsetWidth, h = E.offsetHeight, g = 14, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = min(...xs), x1 = max(...xs), y0 = min(...ys), y1 = max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rest = spec.nodes.map((_, i) => px(...place(i)));
  const near = (x, y) => [max(6, min(W - w - 4, x)), max(6, min(H - h - 4, y))], spots = [[x1 + g, cy - 60], [x0 - g - w, cy - 60], [cx + g, cy + g], [cx + g, cy - g - h], [cx - g - w, cy + g], [cx - g - w, cy - g - h], [cx - w / 2, y1 + g], [cx - w / 2, y0 - g - h], [W - w, cy - 60], [0, cy - 60], [max(...rest.map(q => q[0])) + 2 * g, cy - 60], [min(...rest.map(q => q[0])) - 2 * g - w, cy - 60], [cx - w / 2, max(...rest.map(q => q[1])) + 2 * g], [cx - w / 2, min(...rest.map(q => q[1])) - 2 * g - h]].map(q => near(...q));
  const cost = ([x, y]) => { const hits = (l, e) => l.reduce((v, p) => v + (p[0] > x - e && p[0] < x + w + e && p[1] > y - e && p[1] < y + h + e), 0), dx = max(x - x1, x0 - x - w, 0), dy = max(y - y1, y0 - y - h, 0); return 100 * hits(pts, 6) / pts.length * 10 + 60 * hits(rest, 14) + hypot(dx, dy) * .4; };
  const all = spots.map(cost); let best = all.indexOf(min(...all)); const now = E.dataset.of; if (sideOf === now && side >= 0 && all[side] < all[best] + 60) best = side; side = best; sideOf = now; E.style.left = round(spots[best][0]) + 'px'; E.style.top = round(spots[best][1]) + 'px';
}
function tidyKeep() { const n = pick && pick.node != null ? spec.nodes[pick.node] : null; tidy(); if (n) pick.node = spec.nodes.indexOf(n); }
function thread(rope, i) { const q = [spec.nodes[i].x, spec.nodes[i].y]; if (rope.via.includes(i)) return; let best = 1, d = 1e9; for (let k = 1; k < rope.via.length; k++) { const e = along(q, place(rope.via[k - 1]), place(rope.via[k]))[1]; if (e < d) { d = e; best = k; } } rope.via.splice(best, 0, i); delete rope.side; delete rope.L; }

// ---------- pointer ----------
const fingers = new Map(); let drag = null, ghost = null;
const spot = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); const p = spot(e); fingers.set(e.pointerId, p); if (fingers.size === 2) { letGo(); drag = { kind: 'pinch', v: { ...view }, was: [...fingers.values()].map(q => q.slice()) }; return; } if (fingers.size > 2) return;
  const q = xy(...p), i = nodeAt(q), k = i < 0 ? segAt(q) : -1; drag = { kind: 'wait', p, q, i, k, v: { ...view } }; cv.focus({ preventScroll: true });
});
cv.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) { if (e.pointerType === 'mouse') { const q = xy(...spot(e)); cv.style.cursor = nodeAt(q) >= 0 || segAt(q) >= 0 ? 'grab' : 'default'; } return; }
  const p = spot(e); fingers.set(e.pointerId, p); if (!drag) return; const q = xy(...p);
  if (drag.kind === 'pinch') { const [a, b] = drag.was, [c, d] = [...fingers.values()]; if (!d) return; const f = hypot(c[0] - d[0], c[1] - d[1]) / max(1, hypot(a[0] - b[0], a[1] - b[1])), v = drag.v, s = max(12, min(900, v.s * f)), g = s / v.s; setView(s, (c[0] + d[0]) / 2 - ((a[0] + b[0]) / 2 - v.x) * g, (c[1] + d[1]) / 2 - ((a[1] + b[1]) / 2 - v.y) * g); return; }
  if (drag.kind === 'wait') {
    if (hypot(p[0] - drag.p[0], p[1] - drag.p[1]) < (e.pointerType === 'mouse' ? 4 : 8)) return; const any = drag.i >= 0 || drag.k >= 0;
    if (!any) drag.kind = 'pan';
    else if (begun) { const on = handle(drag); if (on) { drag.kind = 'grab'; drag.on = on; } else drag.kind = 'pan'; }
    else { save(); drag.kind = drag.i >= 0 ? 'node' : 'part'; drag.start = spec.nodes.map(n => [n.x, n.y]); const was = JSON.stringify(pick); pick = drag.i >= 0 ? { node: drag.i } : { part: drag.k }; if (JSON.stringify(pick) !== was) panel(); }
  }
  if (drag.kind === 'pan') setView(view.s, drag.v.x + p[0] - drag.p[0], drag.v.y + p[1] - drag.p[1]);
  if (drag.kind === 'grab') { const m = sim.total; if (!run) { run = true; buttons(); } sim.hold(drag.on, q[0], q[1], 60 * m, 11 * m, 90 * m); drag.at = q; if (twin) twin.hold(drag.on, q[0], q[1], 60 * m, 11 * m, 90 * m); }
  if (drag.kind === 'node') { const i = drag.i, n = spec.nodes[i], r = riding(i), to = [drag.start[i][0] + q[0] - drag.q[0], drag.start[i][1] + q[1] - drag.q[1]]; drag.snap = null;
    const w = peg(i); if (w && !n.fixed) { const z = onDisc(to, w); if (z.out * view.s < 60) { w.u = z.u; w.v = z.v; moved(); fresh(); return; } spec.parts.splice(spec.parts.indexOf(w), 1); drag.off = true; }
    else if (w) { const dx = to[0] - n.x, dy = to[1] - n.y; for (const j of [w.a, w.b, i]) { spec.nodes[j].x += dx; spec.nodes[j].y += dy; } moved(); fresh(); return; }
    if (r && !n.fixed) { const a = spec.nodes[r.a], b = spec.nodes[r.b], [s, d] = along(to, [a.x, a.y], [b.x, b.y]); if (d * view.s < 60) { if (r.t === 'on') r.s = R4(s); else r.f = max(.04, min(.96, R4(s))); moved(); fresh(); return; } spec.parts.splice(spec.parts.indexOf(r), 1); }
    else if (r) { const a = spec.nodes[r.a], b = spec.nodes[r.b], dx = to[0] - n.x, dy = to[1] - n.y; for (const w of [a, b, n]) { w.x += dx; w.y += dy; } moved(); fresh(); return; }
    n.x = R4(to[0]); n.y = R4(to[1]); const mine = spec.parts.map((p, k) => refs(p).includes(i) || !['bar', 'rail', 'disc'].includes(p.t) || p.t === 'disc' && bars(i).some(q => q.t === 'disc' && q.a === i) ? k : -1), h = nodeAt([n.x, n.y], [i], 16), k = h < 0 ? segAt([n.x, n.y], mine, 13) : -1; if (h >= 0) drag.snap = { node: h }; else if (k >= 0) drag.snap = { part: k };
    moved(); fresh(); }
  if (drag.kind === 'part') { const p = spec.parts[drag.k]; if (p.t === 'disc') { const f = [p.a, p.b].map(peg).find(Boolean); if (f) { tell('This wheel sits on another one. Drag that one.'); return; } } const ends = p.t === 'rope' ? [p.via[0], p.via[p.via.length - 1]] : [p.a, p.b]; for (const i of ends) { spec.nodes[i].x = R4(drag.start[i][0] + q[0] - drag.q[0]); spec.nodes[i].y = R4(drag.start[i][1] + q[1] - drag.q[1]); } if (p.t === 'rope') { const h = spec.nodes.findIndex((n, i) => n.r && !p.via.includes(i) && hypot(n.x - q[0], n.y - q[1]) * view.s < n.r * view.s + 10); drag.snap = h >= 0 ? { node: h, thread: 1 } : null; } moved(); fresh(); }
});
function handle(d) { if (d.i >= 0) { if (sim.held[d.i] || spec.nodes[d.i].shake) return null; return [[d.i, 1]]; } const p = spec.parts[d.k]; if (!p || p.t === 'rope' || p.t === 'rail') return null; if (p.t === 'disc') { const [ax, ay] = place(p.a), [bx, by] = place(p.b), dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, x = d.q[0] - ax, y = d.q[1] - ay, u = (x * dx + y * dy) / l, v = (y * dx - x * dy) / l; return [[p.a, 1 - u, -v], [p.b, u, v]]; } const s = along(d.q, place(p.a), place(p.b))[0], on = [[p.a, 1 - s], [p.b, s]].filter(q => !sim.held[q[0]] && q[1] > .001); return on.length ? on : null; }
function letGo() { if (drag && drag.kind === 'grab') { sim.hold(null); if (twin) twin.hold(null); } if (drag && (drag.kind === 'node' || drag.kind === 'part')) { stash(); } drag = null; }
const lift = e => {
  if (!fingers.delete(e.pointerId)) return; const d = drag; if (!d) return; if (d.kind === 'pinch') { drag = null; return; }
  if (d.kind === 'wait' && e.type === 'pointerup') { pick = d.i >= 0 ? { node: d.i } : d.k >= 0 ? { part: d.k } : null; flashAt = -1e9; panel(); }
  if (d.kind === 'node' && d.snap) { if (d.snap.node != null) { const n = spec.nodes[d.i], to = spec.nodes[d.snap.node]; n.x = to.x; n.y = to.y; moved(); const to2 = merge(d.i, d.snap.node); if (!to2) { n.x = d.start[d.i][0]; n.y = d.start[d.i][1]; tell('Those two ends belong to the same part.'); } else { pick = null; const i = spec.nodes.indexOf(to); if (i >= 0) pick = { node: i }; } } else ride(d.i, d.snap.part); moved(); change(); panel(); }
  else if (d.kind === 'part' && d.snap) { spec.nodes.forEach((n, i) => { [n.x, n.y] = d.start[i]; }); thread(spec.parts[d.k], d.snap.node); moved(); change(); panel(); }
  else if (d.kind === 'node' || d.kind === 'part') { if (d.off) tidyKeep(); const p = pick && pick.node === -1 ? null : pick; change(); pick = p; panel(); }
  letGo(); dirty = true;
};
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
cv.addEventListener('wheel', e => { e.preventDefault(); const p = spot(e), f = Math.exp(-max(-60, min(60, e.deltaY)) * .004), s = max(12, min(900, view.s * f)), g = s / view.s; setView(s, p[0] - (p[0] - view.x) * g, p[1] - (p[1] - view.y) * g); }, { passive: false });

$('parts').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b || e.button) return; ghost = { kind: b.dataset.k, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; b.setPointerCapture(e.pointerId); });
$('parts').addEventListener('pointermove', e => { if (!ghost || e.pointerId !== ghost.id) return; if (!ghost.moved && hypot(e.clientX - ghost.x, e.clientY - ghost.y) > 7) ghost.moved = true; if (ghost.moved) { const r = cv.getBoundingClientRect(); if (begun) rewind(true); ghost.at = [e.clientX - r.left, e.clientY - r.top - (e.pointerType === 'touch' ? 34 : 0)]; ghost.in = ghost.at[0] > 0 && ghost.at[1] > 0 && ghost.at[0] < W && ghost.at[1] < H; dirty = true; } });
$('parts').addEventListener('pointerup', () => { const g = ghost; ghost = null; dirty = true; if (!g || !g.moved) return; skip = performance.now(); if (g.in) { const q = xy(...g.at); addPart(g.kind, q, nodeAt(q, [], REACH + 6)); } });
$('parts').addEventListener('pointercancel', () => { ghost = null; dirty = true; }); let skip = 0;
$('parts').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || performance.now() - skip < 80) return; if (pick) return swap(b.dataset.k); addPart(b.dataset.k, room(PAIR[b.dataset.k]), -1, true); });
function room(P) {     // the emptiest place in view, near the middle, where the whole part fits
  let best = xy(W / 2, H * .4), top = -1e9; const [dx, dy] = P || [0, 0]; for (let i = 1; i < 12; i++) for (let j = 1; j < 9; j++) { const q = xy(W * i / 12, H * j / 9), e = [q[0] + dx, q[1] + dy], [ex, ey] = px(...e); if (ex < 20 || ex > W - 20 || ey < 20 || ey > H - 20) continue;
    let d = 110; for (const f of [0, .5, 1]) { const z = [q[0] + dx * f, q[1] + dy * f]; if (segAt(z, [], 45) >= 0) d = min(d, 20); spec.nodes.forEach((_, n) => { const w = place(n); d = min(d, hypot(w[0] - z[0], w[1] - z[1]) * view.s); }); } const v = d - .12 * hypot(W * (i / 12 - .5), H * (j / 9 - .4)); if (v > top) { top = v; best = q; } }
  return best;
}

addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox' || $('box').open) return; const z = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && z === 'z') { e.preventDefault(); e.shiftKey ? back(future, past) : back(past, future); } else if ((e.ctrlKey || e.metaKey) && z === 'y') { e.preventDefault(); back(future, past); }
  else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('play').click(); } else if ((e.key === 'Delete' || e.key === 'Backspace') && pick) { e.preventDefault(); remove(); } else if (e.key === 'Escape') { pick = null; panel(); dirty = true; }
  else if (e.target === cv && e.key.startsWith('Arrow') && pick && pick.node != null && !riding(pick.node)) { e.preventDefault(); save(); rewind(); const n = spec.nodes[pick.node], d = e.shiftKey ? .1 : .02; n.x = R4(n.x + (e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0)); n.y = R4(n.y + (e.key === 'ArrowUp' ? d : e.key === 'ArrowDown' ? -d : 0)); moved(); change(); }
});

// ---------- view ----------
function setView(s, x, y) { view = { s, x, y, k: max(.72, min(1.25, s / 115)) }; dirty = true; }
function box(m, secs, ms) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const t0 = performance.now(), grow = () => { for (let i = 0; i < m.n; i++) { const x = m.y[2 * i], y = m.y[2 * i + 1], r = spec.nodes[i].r || 0; x0 = min(x0, x - r); x1 = max(x1, x + r); y0 = min(y0, y - r); y1 = max(y1, y + r + (r && spec.nodes[i].fixed ? .15 : 0)); } }; grow(); if (secs) { const far = 3 * max(1, x1 - x0, y1 - y0); while (m.t < secs && !m.stop && performance.now() - t0 < ms) { m.advance(.05); if (m.y.slice(0, 2 * m.n).some(v => abs(v) > far)) break; grow(); } } return [x0, x1, y0, y1]; }
function fit(quick) {
  if (!spec.nodes.length) return setView(min(W, H) / 4, W / 2, H * .4); let b; try { b = box(new Machine(clean(), { tol: 1e-5 }), quick ? 0 : 8, 90); } catch (e) { return; }
  const p = 44, w = max(.8, b[1] - b[0]), h = max(.8, b[3] - b[2]), s = min((W - 2 * p) / w, (H - 2 * p) / h, 230); setView(s, W / 2 - s * (b[0] + b[1]) / 2, H / 2 + s * (b[2] + b[3]) / 2);
}
let INK = {}, dirty = true; const colors = () => { const s = getComputedStyle(document.documentElement), probe = document.createElement('i'); document.body.append(probe); const g = v => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color; }; INK = { ink: g('ink'), paper: g('bg'), soft: g('soft'), accent: g('red'), twin: g('twin'), mute: g('mute'), rule: g('rule'), kin: g('kin'), pot: g('pot'), lost: g('lost'), put: g('put') }; probe.remove(); dirty = true; };
const sharp = (c, w, h) => { const d = min(2, devicePixelRatio || 1); if (c.width !== round(w * d) || c.height !== round(h * d)) { c.width = round(w * d); c.height = round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return g; };
let first = true; const stageSize = new ResizeObserver(() => { const r = cv.parentElement.getBoundingClientRect(), w0 = W, h0 = H; W = r.width - 2; H = r.height - 2; if (first) first = false; if (w0 === 1 || abs(w0 - W) > 40) fit(); else setView(view.s, view.x + (W - w0) / 2, view.y + (H - h0) / 2); }); stageSize.observe(cv.parentElement);

function trailNodes() { const t = spec.nodes.map((n, i) => n.trail && !n.fixed ? i : -1).filter(i => i >= 0); if (t.length) return t; const m = spec.nodes.map((n, i) => n.m && !n.fixed ? i : -1).filter(i => i >= 0); return m.length ? [m[m.length - 1]] : []; }
function trace(list, color, fade = .75) { if (!trails || list.length < 2) return; const n = list[0].length / 2; cx.lineWidth = 1.3; cx.strokeStyle = color; for (let j = 0; j < n; j++) for (let part = 0; part < 6; part++) { const a = (list.length * part / 6) | 0, b = min(list.length - 1, (list.length * (part + 1) / 6) | 0); cx.globalAlpha = fade * (part + 1) / 6; cx.beginPath(); for (let i = a; i <= b; i++) cx[i === a ? 'moveTo' : 'lineTo'](view.x + view.s * list[i][2 * j], view.y - view.s * list[i][2 * j + 1]); cx.stroke(); } cx.globalAlpha = 1; }
function paint() {
  const c = sharp(cv, W, H), y = sim ? sim.y : Float64Array.from(spec.nodes.flatMap(n => [n.x, n.y]));
  // g
  c.strokeStyle = c.fillStyle = INK.ink; c.lineWidth = 1.5; c.beginPath(); c.moveTo(W - 26, 20); c.lineTo(W - 26, 56); c.moveTo(W - 30, 49); c.lineTo(W - 26, 57); c.lineTo(W - 22, 49); c.stroke(); c.font = 'italic 19px "STIX Two Text",Georgia,serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('g', W - 41, 38);
  trace(tail, INK.accent); if (twin) trace(tail2, INK.twin);
  if (twin) { c.globalAlpha = .85; Draw.draw(c, spec, twin.y, view, { ink: INK.twin, paper: INK.paper, soft: INK.paper, accent: INK.twin, ropes: twin.ropes, lw: 1.2 }); c.globalAlpha = 1; }
  if (spec.nodes.length) Draw.draw(c, spec, y, view, { ...INK, ropes: sim ? sim.ropes : [], labels: true, angles: spec.nodes.length < 9, node: pick?.node, pick: pick && pick.part != null ? spec.parts[pick.part] : null });
  const ring = (x, z, r) => { c.strokeStyle = INK.accent; c.lineWidth = 2; c.beginPath(); c.arc(x, z, r, 0, 2 * PI); c.stroke(); };
  if (drag && drag.kind === 'grab') { const [a, b] = px(...drag.at); let x = 0, z = 0; for (const [i, w, t = 0] of drag.on) { x += w * sim.y[2 * i] - t * sim.y[2 * i + 1]; z += w * sim.y[2 * i + 1] + t * sim.y[2 * i]; } const [d, e] = px(x, z); c.strokeStyle = INK.accent; c.setLineDash([5, 5]); c.lineWidth = 1.5; c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); c.setLineDash([]); ring(d, e, 9); }
  { const E = $('edit'); if (pick && !run && !E.hidden && E.style.left) {     // a thin line to settings that had to go further off
    const l = E.offsetLeft, t = E.offsetTop, w = E.offsetWidth, h = E.offsetHeight, p = pick.part != null ? spec.parts[pick.part] : null, ends = p ? p.via || [p.a, p.b] : [pick.node], q = ends.map(i => px(...place(i))), x = q.reduce((v, z) => v + z[0], 0) / q.length, z = q.reduce((v, z) => v + z[1], 0) / q.length, X = max(l, min(l + w, x)), Z = max(t + 26, min(t + h, z)), d = hypot(X - x, Z - z); if (pick.node != null && d > 60) { c.strokeStyle = INK.accent; c.lineWidth = 1; c.beginPath(); c.moveTo(X, Z); c.lineTo(x + (X - x) * 18 / d, z + (Z - z) * 18 / d); c.stroke(); } } }
  if (drag && drag.snap) { if (drag.snap.node != null) ring(...px(...place(drag.snap.node)), 17); else ring(...px(spec.nodes[drag.i].x, spec.nodes[drag.i].y), 17); }
  if (ghost && ghost.in) { const [x, z] = ghost.at, q = xy(x, z), P = PAIR[ghost.kind]; c.strokeStyle = INK.accent; c.lineWidth = 1.7; c.save(); c.translate(x - 22, z - 18); c.scale(1.3, 1.3); if (!P) c.stroke(new Path2D(ICON[ghost.kind])); c.restore(); const h = nodeAt(q, [], REACH + 6); if (h >= 0) ring(...px(...place(h)), 17); else if (P) { const ends = [[q[0] - P[0] / 2, q[1] - P[1] / 2], [q[0] + P[0] / 2, q[1] + P[1] / 2]]; c.beginPath(); c.moveTo(...px(...ends[0])); c.lineTo(...px(...ends[1])); c.stroke(); for (const e of ends) { const k = nodeAt(e, [], REACH + 5); if (k >= 0) ring(...px(...place(k)), 17); else { c.beginPath(); c.arc(...px(...e), 4, 0, 2 * PI); c.stroke(); } } } }
}

// ---------- plots ----------
const LINES = [['K', 'Kinetic', 'kin'], ['V', 'Potential', 'pot'], ['E', 'Total', 'ink'], ['lost', 'Lost', 'lost'], ['put', 'Put in', 'put']], SPAN = 20; let hoverE = null, hoverG = null;
$('legend').innerHTML = LINES.map(l => `<button data-k="${l[0]}" aria-pressed="true"><u style="--c:var(--${l[2]})"></u>${l[1]}<output></output></button>`).join(''); const outs = [...$('legend').querySelectorAll('output')];
$('legend').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; off.has(k) ? off.delete(k) : off.add(k); b.setAttribute('aria-pressed', !off.has(k)); charts(); };
const nice = v => { const p = 10 ** Math.floor(Math.log10(v)), q = v / p; return (q < 1.5 ? 1 : q < 3.5 ? 2 : q < 7.5 ? 5 : 10) * p; }, J = v => abs(v) < 5e-3 ? '0 J' : abs(v) >= 1e4 ? (v / 1000).toFixed(0) + ' kJ' : v.toFixed(abs(v) < 10 ? 2 : abs(v) < 100 ? 1 : 0) + ' J';
function reading() { const e = sim.energy(); return { t: sim.t, K: e.K, V: e.V - V0, E: e.E - V0, lost: e.lost, put: e.put, err: e.error }; }
function axes(cv, lo, hi, ticks, fmt) { const w = cv.clientWidth, h = cv.clientHeight, c = sharp(cv, w, h), L = 46, B = 20, T = sim ? sim.t : 0, t0 = max(0, T - SPAN), t1 = max(SPAN / 2, T), X = t => L + (w - L - 6) * (t - t0) / (t1 - t0), Y = v => h - B - (h - B - 8) * (v - lo) / (hi - lo); c.font = '13px Inter,sans-serif'; c.fillStyle = INK.mute; c.strokeStyle = INK.rule; c.lineWidth = 1; c.textBaseline = 'middle'; c.textAlign = 'right'; for (const v of ticks) { c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w - 6, Y(v)); c.stroke(); c.fillText(fmt(v), L - 6, Y(v)); } c.textBaseline = 'alphabetic'; c.textAlign = 'center'; for (let t = Math.ceil(t0 / 5) * 5; t <= t1; t += 5) if (X(t) < w - 12) c.fillText(t + ' s', max(L + 6, X(t)), h - 4); return { c, w, h, L, B, X, Y, t0, t1 }; }
function tip(A, x, rows, head) { const { c, w, h, B } = A; c.strokeStyle = INK.mute; c.lineWidth = 1; c.beginPath(); c.moveTo(x, 6); c.lineTo(x, h - B); c.stroke(); c.font = '13px Inter,sans-serif'; const wide = max(...[head, ...rows.map(r => '    ' + r[1])].map(s => c.measureText(s).width)) + 18, bx = x + wide + 10 > w ? x - wide - 8 : x + 8, bh = 18 * (rows.length + 1) + 8; c.fillStyle = INK.paper; c.strokeStyle = INK.rule; c.fillRect(bx, 6, wide, bh); c.strokeRect(bx, 6, wide, bh); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = INK.mute; c.fillText(head, bx + 8, 19); rows.forEach((r, i) => { c.fillStyle = r[0]; c.fillRect(bx + 8, 36 + 18 * i, 9, 3); c.fillStyle = INK.ink; c.fillText(r[1], bx + 22, 37.5 + 18 * i); }); }
const nearest = (list, t) => { let lo = 0, hi = list.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t < t) lo = m + 1; else hi = m; } return list[lo]; };
function charts() {
  const now = sim && !['apart'].includes(sim.stop) ? reading() : null; outs.forEach((o, i) => { o.textContent = now ? J(now[LINES[i][0]]) : ''; });
  const T = sim ? sim.t : 0, seen = hist.filter(q => q.t >= T - SPAN - .2), on = LINES.filter(l => !off.has(l[0])); let lo = 0, hi = 0; for (const q of seen) for (const l of on) { lo = min(lo, q[l[0]]); hi = max(hi, q[l[0]]); } if (hi - lo < .1) hi = lo + 1; const st = nice((hi - lo) / 3.5), ticks = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) ticks.push(v);
  const A = axes($('ecv'), lo - (hi - lo) * .04, hi + (hi - lo) * .05, ticks, v => (abs(v) >= 1e4 ? v / 1000 + 'k' : +v.toFixed(3) + '')), { c, X, Y } = A; c.save(); c.beginPath(); c.rect(A.L, 0, A.w - A.L, A.h - A.B + 1); c.clip(); for (const l of on) { c.strokeStyle = INK[l[2]]; c.lineWidth = 2; c.lineJoin = 'round'; c.beginPath(); seen.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](X(q.t), Y(q[l[0]]))); c.stroke(); } c.restore();
  if (hoverE != null && seen.length > 1) { const t = A.t0 + (hoverE - A.L) / (A.w - A.L - 6) * (A.t1 - A.t0), q = nearest(seen, t); tip(A, X(q.t), on.map(l => [INK[l[2]], l[1] + ' ' + J(q[l[0]])]), q.t.toFixed(1) + ' s'); }
  $('esay').textContent = now ? `In joules. Potential energy counts from the start. Lost means friction, dampers and jerks. Total, plus what’s lost, minus what motors and your hand put in, stays fixed to ${abs(now.err) < 1e-9 ? '0' : sci(abs(now.err))} J.` : '';
  $('gap').hidden = !twinOn; if (!twinOn) return;
  if (!twin) { sharp($('gapcv'), 1, 1); $('gapsay').textContent = begun ? 'This machine has no second way to start.' : 'Press play. A blue copy starts a millimeter away.'; return; }
  const G = gaps.filter(q => q.t >= T - SPAN - .2); let a = -4, b = -1; for (const q of G) { a = min(a, Math.floor(q.d)); b = max(b, Math.ceil(q.d)); } a = max(a, -9); const tk = []; for (let v = a; v <= b; v += b - a > 5 ? 2 : 1) tk.push(v); const U = v => v >= 0 ? 10 ** v + ' m' : v >= -3 ? 10 ** (v + 3) + ' mm' : v >= -6 ? +(10 ** (v + 6)).toFixed(0) + ' µm' : +(10 ** (v + 9)).toFixed(0) + ' nm', D = axes($('gapcv'), a, b, tk, U); D.c.save(); D.c.beginPath(); D.c.rect(D.L, 0, D.w, D.h - D.B + 1); D.c.clip(); D.c.strokeStyle = INK.twin; D.c.lineWidth = 2; D.c.beginPath(); G.forEach((q, i) => D.c[i ? 'lineTo' : 'moveTo'](D.X(q.t), D.Y(q.d))); D.c.stroke(); D.c.restore();
  if (hoverG != null && G.length > 1) { const q = nearest(G, D.t0 + (hoverG - D.L) / (D.w - D.L - 6) * (D.t1 - D.t0)); tip(D, D.X(q.t), [[INK.twin, 'Apart ' + (10 ** q.d).toPrecision(2) + ' m']], q.t.toFixed(1) + ' s'); }
  $('gapsay').textContent = `Largest distance between the two copies, which started ${(twin.apart * 1000).toFixed(1)} mm apart. Each line is ten times the one below, so a straight climb is chaos.`;
}
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', sci = v => { if (v >= .01) return v.toFixed(3); const e = Math.floor(Math.log10(v)); return `${(v / 10 ** e).toFixed(0)}×10⁻${String(-e).split('').map(c => SUP[c]).join('')}`; };
for (const [id, set] of [['ecv', v => { hoverE = v; }], ['gapcv', v => { hoverG = v; }]]) { const c = $(id), go = e => { set(e.clientX - c.getBoundingClientRect().left); charts(); }; c.addEventListener('pointermove', go); c.addEventListener('pointerdown', go); c.addEventListener('pointerleave', () => { set(null); charts(); }); }

// ---------- time ----------
let last = 0, tick = 0; const load = { solve: 0, draw: 0, n: 0 }; window.simLoad = load;
function frame(now) {
  requestAnimationFrame(frame); const dt = min(.034, (now - last) / 1000 || .016); last = now;
  if (run && sim && !sim.stop) {
    const t0 = performance.now(), want = dt * speed, log = sim.log.length, left = sim.advance(want, twin ? 7 : 13); if (twin && !twin.stop) twin.advance(want - left, 9); slow += .05 * ((want - left) / want - slow); load.solve += performance.now() - t0;
    if (!hist.length || sim.t - hist[hist.length - 1].t > .03) { const y = sim.y; hist.push(reading()); if (hist.length > 900) hist.shift(); const q = trailNodes(); tail.push(q.flatMap(i => [y[2 * i], y[2 * i + 1]])); if (tail.length > 260) tail.shift(); if (twin) { tail2.push(q.flatMap(i => [twin.y[2 * i], twin.y[2 * i + 1]])); if (tail2.length > 260) tail2.shift(); let d = 0; for (let i = 0; i < twin.n; i++) d = max(d, hypot(y[2 * i] - twin.y[2 * i], y[2 * i + 1] - twin.y[2 * i + 1])); gaps.push({ t: sim.t, d: Math.log10(max(d, 1e-9)) }); if (gaps.length > 900) gaps.shift(); } }
    if (sim.log.slice(log).some(l => l.what.startsWith('lift'))) { tell('A rope came off its pulley.'); } if (sim.log.length > 500) sim.log.splice(0, 400);
    if (sim.paradox && !bad) { bad = 'Dry friction has no consistent answer in this position (a Painlevé paradox), so the numbers here are a guess. Lower the friction.'; describe(); }
    if (sim.stop) { run = false; bad = sim.stop === 'fight' && !spec.parts.some(p => p.law === 'hold') ? 'Stopped: the shaker can’t move this joint any further, because rods or anchors hold it.' : STOPS[sim.stop] || STOPS.stuck; describe(); buttons(); } dirty = true;
  }
  if (dirty || ghost || drag) { const t0 = performance.now(); if (W > 1) paint(); if (pick && !run) beside(); if (!run || ++tick % 3 === 0) charts(); load.draw += performance.now() - t0; load.n++; dirty = false; }
  if (now - flashAt > 4200 && tick % 10 === 0 || now - flashAt > 4200 && !run) say();
}
let said = ''; function say() { const s = run ? (slow < .9 ? `This one is hard work: running at ${slow.toFixed(2)}× of the chosen speed.` : sim.t < 6 ? 'Grab any part and pull.' : '') : begun ? 'Paused. Pull a part to carry on, or Reset to build.' : pick ? `${coarse ? 'Tap' : 'Click'} another kind of part above to change this one into it.` : spec.nodes.length ? (coarse ? 'Drag a joint onto another to join them. Tap a part to change it.' : 'Drag a joint onto another to join them. Click a part to change it.') : 'Drag parts from the row above.'; if (s !== said || $('hint').textContent !== s) $('hint').textContent = said = s; }

function buttons() { $('pico').setAttribute('d', run ? 'M7 5h3.500v14H7zM13.500 5H17v14h-3.500z' : 'M8 5v14l11-7z'); $('plab').textContent = run ? 'Pause' : 'Play'; $('play').disabled = !sim || !!sim.stop && !begun || !sim.free.length; $('reset').disabled = !begun; $('undo').disabled = !past.length; $('redo').disabled = !future.length; for (const b of $('speed').children) b.setAttribute('aria-pressed', +b.dataset.v === speed); $('trails').setAttribute('aria-pressed', trails); $('twin').setAttribute('aria-pressed', twinOn); flashAt = min(flashAt, performance.now() - (flash ? 0 : 1e4)); }
$('play').onclick = () => { if (run) run = false; else if (begun && sim.stop) { fresh(); start(); } else if (begun) run = true; else start(); buttons(); said = ''; };
$('reset').onclick = () => { run = false; fresh(); panel(); };
$('speed').onclick = e => { const b = e.target.closest('button'); if (b) { speed = +b.dataset.v; buttons(); } };
$('trails').onclick = () => { trails = !trails; buttons(); dirty = true; };
$('twin').onclick = () => { twinOn = !twinOn; if (begun) { fresh(); if (twinOn) start(); } else twin = null; buttons(); charts(); };
$('undo').onclick = () => back(past, future); $('redo').onclick = () => back(future, past); $('fit').onclick = () => fit();
$('blank').onclick = () => { save(); open({ nodes: [], parts: [] }, '', '', ''); };
$('surprise').onclick = () => { surprise(1 + Math.floor(Math.random() * 99999)); };
function surprise(seed) { const r = Machines.random(seed, Machine); if (!r) return surprise(seed + 1); save(); open(r.spec, 'Surprise ' + seed, r.name + '.', 'random-' + seed, true); }

// ---------- opening, saving, sharing ----------
function open(s, n, a, f, go) { spec = copy(s); name = n; about = a; from = f; pick = null; run = false; follow(); fresh(); panel(); if (W > 1) fit(); if (go && sim && !sim.stop && !still) start(); document.querySelectorAll('#shelf .card').forEach(c => c.setAttribute('aria-pressed', c.dataset.id === from)); stash(); buttons(); }
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
function stash() { store.set('mechanics.draft', { spec, name, about, from }); if (/^(random-|[a-z]+$)/.test(from) && from) setHash(from); else setHash(''); } let mine = '';
function setHash(h) { mine = h; try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (e) { /* framed */ } }
const ABC = 'abcdefghijklmnopqrstuvwxyz234567', b32 = u => { let s = '', v = 0, n = 0; for (const b of u) { v = v << 8 | b; n += 8; while (n >= 5) { n -= 5; s += ABC[v >> n & 31]; } v &= (1 << n) - 1; } return n ? s + ABC[v << 5 - n & 31] : s; }, un32 = s => { const o = []; let v = 0, n = 0; for (const c of s) { v = v << 5 | ABC.indexOf(c); n += 5; if (n >= 8) { n -= 8; o.push(v >> n & 255); v &= (1 << n) - 1; } } return Uint8Array.from(o); };
const pipe = async (u, S) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer());
async function pack() { const s = JSON.stringify([name, spec], (k, v) => typeof v === 'number' ? k === 'u' || k === 'v' ? round(v * 1e6) / 1e6 : R4(v) : v); return 'm-' + b32(await pipe(new TextEncoder().encode(s), new CompressionStream('deflate-raw'))); }
// Links come from other people: rebuild the machine field by field, numbers only, and refuse anything that points nowhere.
function check(s) {
  const num = (v, lo, hi) => { if (v == null) return undefined; v = +v; if (!Number.isFinite(v)) throw Error('number'); return max(lo, min(hi, v)); }, put = (o, k, v) => { if (v !== undefined) o[k] = v; }; if (!s || !Array.isArray(s.nodes) || !Array.isArray(s.parts) || s.nodes.length > 150 || s.parts.length > 300) throw Error('shape');
  const nodes = s.nodes.map(n => { const o = { x: num(n.x, -50, 50) ?? 0, y: num(n.y, -50, 50) ?? 0 }; put(o, 'm', num(n.m, 0, 1000)); put(o, 'vx', num(n.vx, -120, 120)); put(o, 'vy', num(n.vy, -120, 120)); put(o, 'r', num(n.r, 0, 5)); for (const k of ['fixed', 'trail', 'auto']) if (n[k]) o[k] = 1; if (n.lent === 1 || n.lent === 2 || n.lent === 3) o.lent = n.lent; if (n.shake) o.shake = { a: num(n.shake.a, 0, 6) ?? 0, f: num(n.shake.f, 0, 800) ?? 1, dir: num(n.shake.dir, -7, 7) ?? 0 }; return o; }), id = i => { if (!Number.isInteger(i) || i < 0 || i >= nodes.length) throw Error('node'); return i; }, two = v => v == null ? null : [id(v[0]), id(v[1])];
  const SETS = { bar: ['m'], disc: ['m'], rail: [], spring: ['k', 'L0', 'c'], damper: ['c'], slide: ['mu', 'mus', 'c', 'stops', 'f'], on: ['s'], peg: ['u', 'v'], twist: ['k', 'c'], motor: ['w', 'T'], weld: [], rope: ['L'] };
  const parts = s.parts.map(p => { const keys = Object.hasOwn(SETS, p.t) && SETS[p.t]; if (!keys) throw Error('part'); const o = { t: p.t }; if (p.t === 'rope') { o.via = p.via.map(id); if (o.via.length < 2) throw Error('rope'); if (Array.isArray(p.side)) o.side = p.side.map(v => Math.sign(+v) || 0); } else if (['twist', 'motor', 'weld'].includes(p.t)) { o.a = two(p.a); o.b = two(p.b); if (p.at != null) o.at = id(p.at); if (p.law === 'hold') o.law = 'hold'; } else { o.a = id(p.a); o.b = id(p.b); if (o.a === o.b) throw Error('ends'); if (p.p != null) o.p = id(p.p); if (p.slot) o.slot = 1; if (['slide', 'on', 'peg'].includes(p.t) && o.p == null) throw Error('p'); } for (const k of keys) put(o, k, p.t === 'peg' ? num(p[k], -1.01, 1.01) ?? 0 : num(p[k], k === 'w' ? -300 : 0, 1e5)); return o; });
  return { nodes, parts };
}
async function read(h) {      // a gallery name, a random seed, or a packed machine
  h = h.trim().replace(/^.*#/, ''); const g = Machines.gallery.find(q => q.id === h); if (g) { open(g.build(), g.name, g.say, g.id, true); return true; } if (/^random-\d{1,9}$/.test(h)) { surprise(+h.slice(7)); return true; }
  if (/^m-[a-z2-7]+$/.test(h) && h.length < 20000) { try { const [n, s] = JSON.parse(new TextDecoder().decode(await pipe(un32(h.slice(2)), new DecompressionStream('deflate-raw')))); const ok = check(s); save(); open(ok, String(n || '').slice(0, 60), '', '', false); return true; } catch (e) { return false; } } return false;
}
const tag = async () => from && /^(random-|[a-z]+$)/.test(from) ? from : pack();
$('share').onclick = async () => { $('title').value = name || 'My machine'; $('boxsay').textContent = '“Save here” keeps it in this browser only.'; $('paste').value = ''; $('box').showModal(); $('link').value = (PAGE || location.href.replace(/[?#].*$/, '')) + '#' + await tag(); };
$('title').onchange = async () => { name = $('title').value.trim(); describe(); stash(); $('link').value = $('link').value.replace(/#.*$/, '') + '#' + await tag(); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('link').value); $('boxsay').textContent = 'Link copied.'; } catch (e) { $('link').select(); $('boxsay').textContent = 'Press Ctrl+C or hold the link to copy it.'; } };
$('keep').onclick = () => { name = $('title').value.trim() || 'My machine'; const all = store.get('mechanics.saved', []).filter(q => q.name !== name); all.unshift({ name, spec }); $('boxsay').textContent = store.set('mechanics.saved', all.slice(0, 40)) ? 'Saved. It’s first in the row of machines.' : 'This browser doesn’t let the page save. Use the link instead.'; describe(); shelf(); };
$('open').onclick = async () => { if (await read($('paste').value)) $('box').close(); else $('boxsay').textContent = 'That link doesn’t hold a machine.'; }; $('shut').onclick = () => $('box').close();
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== mine) read(h); });

function shelf() {
  const own = store.get('mechanics.saved', []).flatMap((q, i) => { try { return [{ id: 'own-' + i, name: String(q.name).slice(0, 60), spec: check(q.spec), own: i }]; } catch (e) { return []; } }), all = [...own, ...Machines.gallery.map(g => ({ id: g.id, name: g.name, say: g.say, spec: g.build() }))], S = $('shelf'); S.textContent = '';
  for (const q of all) { const d = document.createElement('div'), b = document.createElement('button'), c = document.createElement('canvas'), s = document.createElement('span'); b.className = 'card'; b.dataset.id = q.id; b.setAttribute('aria-pressed', from === q.id); s.textContent = q.name; b.append(c, s); d.append(b); S.append(d); b.onclick = () => { save(); open(q.spec, q.name, q.say || '', q.own != null ? '' : q.id, q.own == null); cv.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); };
    if (q.own != null) { const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Delete ' + q.name); x.onclick = () => { store.set('mechanics.saved', store.get('mechanics.saved', []).filter((_, i) => i !== q.own)); shelf(); }; d.append(x); } thumb(c, q.spec); }
}
function thumb(c, s) { const w = c.clientWidth || 154, h = c.clientHeight || 104, m = new Machine(copy(s), { tol: 1e-4 }), keep = spec; spec = s; const b = box(m, 0, 0); spec = keep; const p = 15, k = min((w - 2 * p) / max(.8, b[1] - b[0]), (h - 2 * p) / max(.8, b[3] - b[2])), g = sharp(c, w, h); Draw.draw(g, s, m.y, { s: k, x: w / 2 - k * (b[0] + b[1]) / 2, y: h / 2 + k * (b[2] + b[3]) / 2, k: .5 }, { ...INK, ropes: m.ropes, lw: 2.3 }); }
for (const [id, d] of [['left', -1], ['right', 1]]) $(id).onclick = () => $('shelf').scrollBy({ left: d * $('shelf').clientWidth * .8, behavior: still ? 'auto' : 'smooth' });
const redo = () => { colors(); shelf(); charts(); }; new MutationObserver(redo).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', redo);

// ---------- begin ----------
if (/(^|\.)github\.io$/.test(location.hostname)) $('home').hidden = false;
const boot = async d => { colors(); shelf(); const h = location.hash.slice(1); if (d && d.spec) { try { open(check(d.spec), d.name || '', d.about || '', d.from || ''); return; } catch (e) { /* start over */ } } if (h && await read(h)) return; const g = Machines.gallery.find(q => q.id === 'loom'); open(g.build(), g.name, g.say, g.id, true); };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ spec, name, about, from })); if (hot?.ready) hot.ready(boot); else boot(hot?.data); requestAnimationFrame(frame); document.fonts?.ready.then(() => { dirty = true; });
window.simTest = { get spec() { return spec; }, get sim() { return sim; }, get view() { return view; }, get pick() { return pick; }, get twin() { return twin; }, pack, read, addPart, place, swap, select: p => { pick = p; panel(); }, segAt, nodeAt };
}
