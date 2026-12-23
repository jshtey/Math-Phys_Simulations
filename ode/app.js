/* The page: state, controls and drawing. Reading equations is in ode-math.js and the numerics are in ode-solver.js. */
'use strict';
{
const $ = id => document.getElementById(id), M = ODEMath, NUM = ODESolver, cv = $('plot'), ctx = cv.getContext('2d');
const INK = '#f1efe9', MUTE = '#a9aba9', GRID = '#1e2023', AXIS = '#53575c', SECOND = '#ff8a70', OWN = '#c9a4ff', METHOD = '#ffd479', KEPT = '#8f9599', UP = [255, 138, 112], DOWN = [76, 195, 176], FLAT = [130, 136, 140];

// ---------- examples ----------
const EX = [
  ['First order', [
    ['Population growth with a limit', { eq: ["y' = r y (1 - y/K)"], y: [.2], p: { r: 1, K: 3 }, x: [-1, 9], w: [-1, 4.5], kept: [[0, [4]], [0, [1.2]]] }],
    ['Cooling coffee', { eq: ["T' = -k(T - 20)"], y: [90], p: { k: .3 }, x: [0, 15], w: [0, 100] }],
    ['A field that depends on x and y', { eq: ["y' = x - y"], y: [1], x: [-3, 6], w: [-4, 5], kept: [[0, [-1]], [0, [-2.5]]] }],
    ['Blows up at a finite x', { eq: ["y' = y^2"], y: [1], x: [-3, 3], w: [-4, 6] }],
    ['Ends in a vertical tangent', { eq: ["y' = -x/y"], y: [2], x: [-3.5, 3.5], w: [-2.5, 2.5], kept: [[0, [1]], [0, [-2]]] }],
    ['More than one solution', { eq: ["y' = 3y^(2/3)"], y: [0], x: [-2, 2], w: [-3, 3], kept: [[0, [1]]] }],
    ['Stiff', { eq: ["y' = -1000(y - cos x)"], y: [0], x: [0, 10], w: [-1.5, 1.5] }],
  ]],
  ['Second order', [
    ['Driven, damped spring', { eq: ["x'' + c x' + k x = F cos(w t)"], y: [1, 0], p: { c: .3, k: 4, F: 1, w: 1.5 }, x: [0, 30], w: [-1.6, 1.6], ph: [[-1.6, 1.6], [-2.6, 2.6]] }],
    ['Pendulum', { eq: ["theta'' = -(g/L) sin(theta) - b theta'"], y: [3, 0], p: { g: 9.81, L: 1, b: .2 }, x: [0, 15], w: [-4, 4], ph: [[-4, 7], [-8, 8]], view: 'phase', kept: [[0, [-3.5, 7.5]]] }],
    ['Van der Pol oscillator', { eq: ["x'' - m(1 - x^2)x' + x = 0"], y: [.1, 0], p: { m: 1.5 }, x: [0, 40], w: [-3, 3], ph: [[-3, 3], [-4.5, 4.5]], view: 'phase', kept: [[0, [-2.5, 4]]] }],
    ['Bessel', { eq: ["x^2 y'' + x y' + (x^2 - n^2) y = 0"], at: 1, y: [.7651976866, -.4400505857], p: { n: 0 }, x: [-1, 25], w: [-.7, 1.2] }],
    ['Chaos (Duffing)', { eq: ["x'' + d x' - x + x^3 = F cos(1.2t)"], y: [1, 0], p: { d: .3, F: .5 }, x: [0, 120], w: [-1.8, 1.8], ph: [[-1.8, 1.8], [-1.4, 1.4]] }],
  ]],
  ['Systems', [
    ['Predators and prey', { eq: ["x' = a x - b x y", "y' = c x y - d y"], y: [4, 1.5], p: { a: 1, b: .6, c: .3, d: .8 }, x: [0, 25], w: [0, 7], ph: [[-.5, 8], [-.4, 5]], view: 'phase', kept: [[0, [3, 1.6]]] }],
    ['An epidemic', { eq: ["S' = -b S I", "I' = b S I - g I"], y: [.99, .01], p: { b: 2.5, g: 1 }, x: [0, 20], w: [0, 1.05], ph: [[0, 1.05], [0, .4]], view: 'graph' }],
    ['Linear system', { eq: ["x' = a x + b y", "y' = c x + d y"], y: [2, 1], p: { a: -.3, b: 1, c: -1, d: -.3 }, x: [0, 15], w: [-2.5, 2.5], ph: [[-3, 3], [-3, 3]], view: 'phase', kept: [[0, [-2.5, -2]]] }],
  ]],
];

// ---------- state ----------
const S = { mode: 'one', eq: { one: ["y' = x - y"], two: ["x' = y", "y' = -x"] }, x0: 0, y0: [1], p: {}, view: 'graph', x: [-1, 9], w: [-1, 4], ph: [[-3, 3], [-3, 3]], kept: [], method: '', step: 60, answer: '', trace: .7 };
let model = null, prob = null, sol = null, kept = [], eqs = null, ans = null, W = 600, H = 400, dragging = false, slow = 0, playing = 0;

// ---------- numbers and words ----------
const SUPS = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const pretty = s => { const m = /^(-?[\d.]+)e([+-]\d+)$/.exec(s); return (m ? `${m[1]} × 10${[...String(+m[2])].map(c => SUPS[c]).join('')}` : s).replace(/^-/, '−'); };
const fmt = (v, d = 4) => { if (v === 0) return '0'; const a = Math.abs(v); return pretty(a >= 1e6 || a < 1e-4 ? String(+v.toPrecision(d)).includes('e') ? String(+v.toPrecision(d)) : (+v).toExponential(Math.max(0, d - 2)).replace(/\.?0+e/, 'e') : String(+v.toPrecision(d))); };
const tidy = (v, unit) => { const k = 10 ** Math.floor(Math.log10(unit)); return +(Math.round(v / k) * k).toPrecision(10); };   // round to about a pixel
const field = v => { const a = String(+v.toPrecision(10)); return a; };
const prime = n => n.replace("''''", '⁗').replace("'''", '‴').replace("''", '″').replace("'", '′').replace(/_/, '');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const words = s => esc(s).replace(/\*/g, '\u2009').replace(/-/g, '−').replace(/\^2\b/g, '²').replace(/\^3\b/g, '³').replace(/\^4\b/g, '⁴');
const place = v => { const span = S.x[1] - S.x[0]; return Math.abs(v) < 1e-9 * span ? '0' : fmt(v, 6); };

// ---------- reading what is typed ----------
const eqBoxes = [$('eq0'), $('eq1')];
function readEquations(typed) {
  const texts = S.eq[S.mode]; let m;
  try { m = M.build(texts); } catch (e) {
    if (!(e instanceof M.MathError)) throw e;
    $('err').textContent = e.message; eqBoxes.forEach((b, i) => b.classList.toggle('bad', S.mode === 'one' ? !i : e.which === undefined || e.which === i)); $('stale').hidden = !model; return false;
  }
  $('err').textContent = ''; eqBoxes.forEach(b => b.classList.remove('bad')); $('stale').hidden = true;
  const same = model && model.text.join() === m.text.join() && model.x === m.x; model = m;
  if (!same && typed) S.kept = [];
  while (S.y0.length < m.n) S.y0.push(S.y0.length && !m.system ? 0 : 1); S.y0.length = m.n;
  for (const p of m.params) S.p[p] ??= 1;
  if (!canPhase()) S.view = 'graph'; else if (typed && !same && m.system) S.view = 'phase';
  $('reads').innerHTML = m.math.join('');
  const order = ['', 'First', 'Second', 'Third', 'Fourth'][m.order];
  $('kind').textContent = `${m.system ? 'Two first-order equations' : order + ' order'}, ${m.linear ? 'linear' : 'nonlinear'}. ${m.deps.map(prime).join(' and ')} depend${m.system ? '' : 's'} on ${m.x}.` + (m.order > 1 ? ` There is no slope field here, because the slope at a point also depends on ${prime(m.labels[1])}${canPhase() ? ': use the phase plane' : ''}.` : '');
  buildStarts(); buildParams(); buildWindow(); $('answer').placeholder = `${m.deps[0]} = `; $('views').hidden = !canPhase(); choose('views', 'view', S.view);
  if (typed && !same) { remake(); autofit(false); }
  return true;
}
const canPhase = () => !!model && (model.system || model.order === 2);
const inPhase = () => S.view === 'phase' && canPhase();
const remake = () => { prob = model.make(S.p); };

// ---------- controls that depend on the equation ----------
function input(id, label, value, onset, cls = '') {
  const l = document.createElement('label'); l.innerHTML = esc(label); const i = document.createElement('input'); Object.assign(i, { type: 'text', id, value: field(value), autocomplete: 'off', spellcheck: false, className: cls });
  i.addEventListener('input', () => { try { const v = M.number(i.value); i.classList.remove('bad'); onset(v, i); } catch (e) { i.classList.add('bad'); } });
  i.addEventListener('focus', () => i.select()); l.append(i); return l;
}
function buildStarts() {
  const m = model, x = m.x;
  $('starts').replaceChildren(input('x0', `${x} at the start`, S.x0, v => { S.x0 = v; labels(); solve(); }), ...m.labels.map((l, j) => input('y' + j, '', S.y0[j], v => { S.y0[j] = v; solve(); })));
  labels();
}
const labels = () => model.labels.forEach((l, j) => { const t = $('y' + j)?.parentNode.firstChild; const s = `${prime(l)}(${fmt(S.x0)})`; if (t && t.nodeType === 3) t.data = s; else $('y' + j).before(s); });
function showStarts() { if ($('x0')) { $('x0').value = field(S.x0); model.labels.forEach((l, j) => { $('y' + j).value = field(S.y0[j]); }); $('starts').querySelectorAll('input').forEach(i => i.classList.remove('bad')); labels(); } }
function buildParams() {
  $('s-par').hidden = !model.params.length; $('pars').replaceChildren(...model.params.map((name, k) => {
    const d = document.createElement('div'); d.className = 'sl par'; const id = 'p' + k, [a, b] = name.split('_');
    d.innerHTML = `<label for="${id}">${esc(a)}${b ? `<sub>${esc(b)}</sub>` : ''}</label><input type="range" id="${id}" min="0" max="1000"><input type="text" id="${id}t" autocomplete="off" aria-label="Value of ${esc(name)}">`;
    const r = d.children[1], t = d.children[2]; let top = 5;
    const show = (v, from) => { if (from !== r) { top = Math.max(5, 2 * Math.abs(v)); r.value = Math.round(500 + 500 * v / top); } if (from !== t) t.value = field(v); };
    r.addEventListener('input', () => { S.p[name] = +((r.value - 500) / 500 * top).toPrecision(3); show(S.p[name], r); solve(); });
    t.addEventListener('input', () => { try { S.p[name] = M.number(t.value); t.classList.remove('bad'); show(S.p[name], t); solve(); } catch (e) { t.classList.add('bad'); } });
    show(S.p[name]); return d;
  }));
}
const box = () => inPhase() ? S.ph : [S.x, S.w];
function buildWindow() {
  const [a, b] = inPhase() ? model.labels : [model.x, model.system ? 'values' : model.labels[0]], make = (id, name, get, j) => input(id, `${prime(name)} ${j ? 'to' : 'from'}`, get()[j], (v, el) => { const r = get(), q = r.slice(); q[j] = v; const good = q[1] > q[0]; el.classList.toggle('bad', !good); if (good) { r[j] = v; solve(); } });
  $('win').replaceChildren(...[0, 1, 2, 3].map(i => make('w' + i, i < 2 ? a : b, () => box()[i >> 1], i & 1)), ...(inPhase() ? [0, 1].map(j => make('w' + (4 + j), model.x, () => S.x, j)) : []));
}
function showWindow() { const B = box(), v = [...B[0], ...B[1], ...(inPhase() ? S.x : [])]; v.forEach((q, i) => { const e = $('w' + i); if (e && e !== document.activeElement) { e.value = field(tidy(q, (i < 4 ? B[i >> 1][1] - B[i >> 1][0] : S.x[1] - S.x[0]) / 1000)); e.classList.remove('bad'); } }); }

// ---------- solving ----------
let asked = 0; const next = f => { if (!asked) asked = requestAnimationFrame(() => { asked = 0; f(); }); };
function solve() { next(solveNow); }
function solveNow() {
  if (!model) return;
  remake(); const t = performance.now(), quick = dragging && slow > 30, view = inPhase() ? S.ph : model.system ? [S.w, S.w] : [S.w], base = { width: S.x[1] - S.x[0], view };
  sol = NUM.solve(prob, S.x0, S.y0, S.x[0], S.x[1], { ...base, check: !quick, maxSteps: quick ? 5000 : 40000, maxStiff: quick ? 2000 : 20000 });
  // the other curves get the same checks, unless that takes too long: then they are drawn dotted, as unchecked
  kept = S.kept.map(k => { const check = !dragging && performance.now() - t < 500, q = NUM.solve(prob, k[0], k[1], S.x[0], S.x[1], { ...base, check, maxSteps: 8000, maxStiff: 8000 }); if (!check && !dragging) q.trust = [q.x0, q.x0]; return q; });
  eqs = !model.autonomous || quick ? null : model.order === 1 && !model.system ? NUM.equilibria(prob, [S.w]) : inPhase() ? NUM.equilibria(prob, S.ph) : null;
  slow = performance.now() - t; $('clear').hidden = !S.kept.length; $('taphint').hidden = model.system && !inPhase();
  readAnswer(); showWindow(); if (!quick) say(); paint();
}
const reach = () => [sol.left ? sol.left.xEnd : S.x0, sol.right ? sol.right.xEnd : S.x0];

function say() {
  const x = model.x, y = prime(model.labels[0]), out = [], key = s => out.push(`<p class="key">${s}</p>`), sides = [sol.left, sol.right].filter(Boolean), start = sides.find(s => s.status.kind === 'start');
  if (start) key(`The equation isn't defined at your starting point${start.status.what ? `, because ${words(start.status.what)} is zero there` : ''}. Start somewhere else.`);
  else for (const s of sides) {
    const q = s.status, at = `${x} ${/^0$/.test(place(q.x)) ? '=' : '≈'} ${place(q.x)}`, sign = q.sign < 0 ? 'minus infinity' : 'infinity', who = prime(model.labels[model.system ? q.comp || 0 : 0]);
    if (q.kind === 'blowup') key(`${who} runs off to ${sign} at ${at}${q.what ? `, where ${words(q.what)} is zero` : ''}. The solution ends there.`);
    if (q.kind === 'vertical') key(`The slope becomes infinite at ${at}${q.what ? `, where ${words(prime(q.what))} reaches zero` : ''}. The solution ends there.`);
    if (q.kind === 'slope') key(`The slope grows without bound at ${at}, and ${who} slowly runs off to ${sign} with it. The solution ends there.`);
    if (q.kind === 'singular') key(`The equation breaks down at ${at}, because ${words(prime(q.what))} is zero there. Your starting values don't settle what happens beyond it, so the curve stops.`);
    if (q.kind === 'domain') key(q.sure ? `Past ${at} the equation no longer gives a real number, so the curve stops.` : `The solver can't get past ${at}: its next steps land where the equation gives no real number. The solution itself may go on.`);
    if (q.kind === 'huge') key(`The solution passes 10¹⁰⁰ at ${at}, and the solver stops there. That is large, but not infinite.`);
    if (q.kind === 'stick') { const v = s.Y[q.comp]; key(`At ${at} the solution reaches ${prime(model.labels[q.comp])} = ${Math.abs(v) < 1e-6 ? 0 : fmt(v)}, where the slope pulls it back infinitely fast from both sides. The solver can't follow it past that point.`); }
    if (q.kind === 'jump') key(`The slope keeps jumping back and forth at ${at}, so the solver can't go on.`);
    if (q.kind === 'steps') key(`The solver ran out of steps at ${at}: the solution changes too fast for a window this wide. Zoom in to see more.`);
  }
  for (const q of sides) if (q.joined) key(`The solution reaches ${y} = ${fmt(q.joined.y)} at ${x} ≈ ${fmt(q.joined.x)} and follows it from there, since ${y} = ${fmt(q.joined.y)} solves the equation too.${q.joined.away ? ' It could also leave that line again later, so other solutions are possible.' : ''}`);
  sol.doubt.forEach(d => { if (d !== null) key(`That stop is not certain: the stricter run goes on to ${x} ≈ ${place(d)}.`); });
  if (sol.several && !start && !sides.some(q => q.joined && Math.abs(q.joined.x - sol.several.x) < 1e-3 * (S.x[1] - S.x[0]))) key(`More than one solution may pass through (${place(sol.several.x)}, ${fmt(Math.abs(sol.several.Y[0]) < 1e-9 ? 0 : sol.several.Y[0], 3)}), because the slope changes infinitely fast with ${y} there. Only one is drawn.`);
  const lostAt = k => `${k ? 'Past' : 'Before'} ${x} ≈ ${fmt(sol.trust[k], 3)} the curve is dotted`;
  sol.why.forEach((w, k) => {
    if (w === 'strict') key(`${lostAt(k)}. A stricter run goes somewhere else there, so don't trust it: this equation magnifies small errors.`);
    if (w === 'noise') key(`${lostAt(k)}. A push in the 14th digit changes where it goes, so don't trust it: this equation magnifies even rounding errors.`);
    if (w === 'unchecked') key(`${lostAt(k)}, because a check ran out of steps there. That part is unchecked.`);
  });
  if (kept.some(q => q.why.some(Boolean) || q.trust[0] === q.trust[1])) out.push('<p>A gray curve is dotted where it fails the same checks, or where they would take too long.</p>');
  if (eqs?.length && eqs.length <= 9) out.push(`<p>Equilibria in view: ${eqs.map(q => (q.Y.length > 1 ? `(${q.Y.map(v => fmt(v, 3)).join(', ')}) ` : `${y} = ${fmt(q.Y[0], 4)} `) + ({ undecided: 'undecided by the linear test', centre: 'center' }[q.kind] || q.kind)).join(', ')}.</p>`);
  if (!start) {
    const n = sides.reduce((a, s) => a + s.steps, 0), st = sides.find(s => s.stiffFrom !== null);
    const lost = sol.why.some(Boolean), e = sol.error;
    out.push(`<p>Runge–Kutta 5(4), ${n.toLocaleString('en-US')} steps${st ? `, with Radau IIA from ${x} ≈ ${fmt(st.stiffFrom, 3)} on, where it turns stiff` : ''}. Checked against a run 100 times stricter and two with a push in the 14th digit: at the same ${x}, they differ by ${e < 1e-13 * (S.w[1] - S.w[0]) ? 'no more than rounding error' : 'at most ' + fmt(e, 1)}${lost ? ' up to the dotted part' : ''}.</p>`);
  }
  $('say').innerHTML = out.join('');
}

// ---------- your own answer, and the textbook methods ----------
function readAnswer() {
  const v = $('verdict'); ans = null; $('answer').classList.remove('bad'); v.textContent = '';   // never leave an old verdict standing
  try { v.innerHTML = verdict(); } catch (e) { ans = null; $('answer').classList.add('bad'); v.textContent = e instanceof M.MathError ? e.message : "This formula couldn't be checked."; }
}
function verdict() {
  const text = S.answer.trim(); $('answer').disabled = model.system; if (model.system) return 'This works for one equation at a time.';
  if (!text || /^[^=]*=\s*$/.test(text)) return 'Solved it by hand? Type your formula to see it drawn over the solution.';
  const a = model.answer(text, S.p), n = model.n, h = S.w[1] - S.w[0], w = S.x[1] - S.x[0], F = new Float64Array(n), G = new Float64Array(n), Y = new Float64Array(n), X = esc(model.x), y = esc(prime(model.labels[0])); ans = a;
  const [lo, hi] = reach(), near = Math.max(lo, S.x[0]), far = Math.min(hi, S.x[1]); if (!(far > near)) return 'There is no solution in view to compare with.';
  // 1. does it start where the solution starts?
  const start = model.labels.map((l, j) => [prime(l), a.at(S.x0, j), S.y0[j]]), size = Math.max(...S.y0.map(Math.abs)) || 1, wrong = start.filter(q => !(Math.abs(q[1] - q[2]) <= 1e-9 * Math.max(Math.abs(q[2]), 1e-3 * size)));
  // 2. does it solve the equation? Put it in at the start and at 400 other points of the stretch where there is a solution
  const pts = [S.x0], test = []; for (let i = 0; i < 400; i++) pts.push(near + (far - near) * ((i * .618034 + .37) % 1) * .9999); let none = null, tried = 0;
  for (const x of pts) {
    for (let j = 0; j < n; j++) Y[j] = a.at(x, j); const top = a.at(x, n); prob.f(x, Y, F); const want = F[n - 1];
    if (!Number.isFinite(Y[0])) { if (x !== S.x0) none ??= x; continue; } if (![top, want, ...Y].every(Number.isFinite)) continue;
    // how much rounding alone moves the two sides here
    const x2 = x + 1e-13 * Math.max(Math.abs(x), 1e-3 * w), Z = Y.map(q => q * (1 + 1e-13)); prob.f(x, Z, G); const blur = 10 * (Math.abs(a.at(x2, n) - top) + Math.abs(G[n - 1] - want)); tried++;
    test.push([x, top, want, Number.isFinite(blur) ? blur : 0]);
  }
  const usual = test.map(q => Math.max(Math.abs(q[1]), Math.abs(q[2]))).sort((p, q) => p - q)[test.length >> 1] || 0, miss = test.filter(q => Math.abs(q[1] - q[2]) > 1e-8 * (Math.abs(q[1]) + Math.abs(q[2])) + 1e-9 * usual + q[3]), solves = tried > 100 && !miss.length;
  // 3. does it follow the curve, as far as the curve can be trusted?
  let off = 0, where = 0, seen = 0;
  for (const x of pts) { if (x < sol.trust[0] || x > sol.trust[1]) continue; const s = sol.at(x), q = a.at(x); if (!s || Math.abs(s[0]) > 100 * h || !Number.isFinite(q)) continue; seen++; prob.f(x, s, F); const d = Math.abs(q - s[0]); if (d > off && d > 1e-6 * w * Math.abs(F[0])) { off = d; where = x; } }
  const follows = off <= Math.max(1e-6 * h, 20 * sol.error), gone = start[0][1], bad = miss.sort((p, q) => (q[0] === S.x0) - (p[0] === S.x0) || Math.abs(q[1] - q[2]) - Math.abs(p[1] - p[2]))[0];
  const sides = bad && `at ${X} = ${fmt(bad[0], 3)} its ${esc(prime(model.deps[0] + "'".repeat(n)))} is ${fmt(bad[1], 4)}, and the equation asks for ${fmt(bad[2], 4)}`, begins = () => wrong.map(q => `It has ${esc(q[0])}(${fmt(S.x0)}) = ${Number.isFinite(q[1]) ? fmt(q[1], Math.abs(q[1] - q[2]) < 1e-3 * Math.abs(q[2]) ? 10 : 4) : 'no value'}, not ${fmt(q[2], 6)}`).join('. ') + '.', close = seen && off < 5e-3 * h;
  if (!Number.isFinite(gone)) return `<b>Your formula has no value at ${X} = ${fmt(S.x0)},</b> where the solution starts.${close ? ' Everywhere else it was tried, it stays on the curve.' : ''}`;
  if (tried <= 100) return `Your formula has a value at too few points here to check it.`;
  if (solves && wrong.length) return `<b>Your formula solves the equation, but it starts somewhere else.</b> ${begins()}`;
  if (solves && none !== null) return `<b>Your formula fits where it has a value,</b> but it has none at ${X} = ${fmt(none, 3)}, where the solution goes on.`;
  if (solves && follows) return `<b>Your answer checks out.</b> It has the right starting values and satisfies the equation at all ${tried} points tried${seen ? ', and it follows the curve' : ''}.`;
  if (solves) return `<b>Your formula solves the equation and starts in the right place,</b> but it isn't the curve drawn here. ${sol.several ? 'More than one solution is possible.' : ''}`;
  if (close) return `<b>Close, but not a solution.</b> It stays within ${fmt(Math.max(off, 1e-15), 1)} of the curve, but ${sides}.${wrong.length ? ' ' + begins() : ''}`;
  return `<b>Your formula doesn't solve this equation:</b> ${sides}.${seen && off ? ` It is off the curve by up to ${fmt(off, 2)}, near ${X} = ${fmt(where, 3)}.` : ''}`;
}
const stepSize = () => { const v = (S.x[1] - S.x[0]) * 10 ** (-3.4 + 2.6 * S.step / 100), k = 10 ** Math.floor(Math.log10(v)), m = v / k; return +((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * k).toPrecision(3); };
function methodRun() {
  if (!S.method || !sol) return null; const h = stepSize(), [a, b] = reach(), name = { euler: 'Euler', heun: 'Heun', rk4: 'RK4' }[S.method];
  const l = a < S.x0 ? NUM.fixed(prob, S.method, S.x0, S.y0, a, h) : [], r = b > S.x0 ? NUM.fixed(prob, S.method, S.x0, S.y0, b, h) : [];
  $('stepout').textContent = fmt(h, 3);
  const inside = (r.length ? r : l).filter(q => q[0] >= S.x[0] && q[0] <= Math.min(S.x[1], sol.trust[1])), end = inside.pop(), s = end && sol.at(end[0]);
  $('methodsay').textContent = s ? `At ${model.x} = ${fmt(end[0], 3)}, ${name} gives ${prime(model.labels[0])} = ${fmt(end[1], 5)} and the solver gives ${fmt(s[0], 5)}. The gap is ${fmt(Math.abs(end[1] - s[0]), 2)}.` : `${name} has nothing to compare with here.`;
  return { l, r, h };
}

// ---------- drawing ----------
const B = () => box(), px = v => (v - B()[0][0]) / (B()[0][1] - B()[0][0]) * W, py = v => H - (v - B()[1][0]) / (B()[1][1] - B()[1][0]) * H;
const ux = p => B()[0][0] + p / W * (B()[0][1] - B()[0][0]), uy = p => B()[1][0] + (H - p) / H * (B()[1][1] - B()[1][0]);
function clip(a, b) {   // the part of a segment near the canvas, or null
  let t0 = 0, t1 = 1; const d = [b[0] - a[0], b[1] - a[1]];
  for (const [i, lo, hi] of [[0, -60, W + 60], [1, -60, H + 60]]) { if (d[i] === 0) { if (a[i] < lo || a[i] > hi) return null; continue; } let u = (lo - a[i]) / d[i], v = (hi - a[i]) / d[i]; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
  return t0 <= t1 ? [[a[0] + t0 * d[0], a[1] + t0 * d[1]], [a[0] + t1 * d[0], a[1] + t1 * d[1]]] : null;
}
function line(pts, color, width, dash = []) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineJoin = 'round'; ctx.lineCap = dash.length ? 'butt' : 'round'; ctx.beginPath(); let last = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]; if (!a || !b || !Number.isFinite(a[0] + a[1] + b[0] + b[1])) { last = null; continue; }
    const c = clip(a, b); if (!c) { last = null; continue; }
    if (!last || Math.abs(last[0] - c[0][0]) + Math.abs(last[1] - c[0][1]) > .01) ctx.moveTo(...c[0]); ctx.lineTo(...c[1]); last = c[1];
  }
  ctx.stroke(); ctx.setLineDash([]);
}
function trail(s, i, from, to) {   // the points of one side of a solution: component i against x, or the phase plane when i is null
  const out = []; if (!s) return out; const F = q => i === null ? [px(q.Y[0]), py(q.Y[1])] : [px(q.x), py(q.Y[i])], n = s.n;
  const get = (k, th) => ({ x: s.X[k] + th * s.H[k], Y: NUM.value(s.R[k], n, th) }); let last = null;
  const put = (p, end) => { if (!last || end || Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) > .8) { out.push(p); last = p; } };
  for (let k = 0; k < s.H.length; k++) {
    let t0 = 0, t1 = Math.min(1, (s.X[k + 1] - s.X[k]) / s.H[k]); const a = (from - s.X[k]) / s.H[k], b = (to - s.X[k]) / s.H[k];
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t0 >= t1) continue;
    const p = F(get(k, t0)), q = F(get(k, t1)), m = Math.max(4, Math.min(24, Math.ceil((Math.min(W, Math.abs(p[0] - q[0])) + Math.min(H, Math.abs(p[1] - q[1]))) / 5)));
    put(p, !out.length); for (let j = 1; j <= m; j++) put(F(get(k, t0 + (t1 - t0) * j / m)), j === m && k === s.H.length - 1);
  }
  return out;
}
const ticks = (lo, hi, n) => { const raw = (hi - lo) / n, k = 10 ** Math.floor(Math.log10(raw)), m = raw / k, d = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * k, out = []; for (let i = Math.ceil(lo / d); i * d <= hi && out.length < 60; i++) out.push(+(i * d).toPrecision(12)); return out; };
function text(s, x, y, color, align = 'left', font = '13px Inter, system-ui, sans-serif') { ctx.font = font; ctx.textAlign = align; ctx.lineWidth = 4; ctx.strokeStyle = '#0b0c0d'; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y); }

function slopes() {   // slope field, or the arrows of the phase plane at the marked time
  const phase = inPhase(), gap = W < 500 ? 24 : 28, nx = Math.max(6, Math.round(W / gap)), ny = Math.max(5, Math.round(H / gap)), n = model.n, Y = new Float64Array(n), F = new Float64Array(n), bins = Array.from({ length: 13 }, () => []), t = traceX();
  const sx = W / (B()[0][1] - B()[0][0]), sy = H / (B()[1][1] - B()[1][0]), L = gap * .33;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = (i + .5) * W / nx, y = (j + .5) * H / ny; let dx, dy;
    if (phase) { Y[0] = ux(x); Y[1] = uy(y); prob.f(t, Y, F); dx = F[0] * sx; dy = -F[1] * sy; } else { Y[0] = uy(y); prob.f(ux(x), Y, F); dx = sx; dy = -F[0] * sy; }
    const m = Math.hypot(dx, dy); if (!Number.isFinite(m)) continue; if (m < 1e-9 * W) { bins[6].push([x, y]); continue; }
    dx *= L / m; dy *= L / m; bins[phase ? 6 : Math.round(6 - dy / L * 6)].push([x, y, dx, dy]);
  }
  ctx.lineCap = 'round'; ctx.lineWidth = 1.5;
  bins.forEach((b, k) => {
    const q = (k - 6) / 6, c = FLAT.map((v, i) => Math.round(v + ((q > 0 ? UP : DOWN)[i] - v) * Math.abs(q))); ctx.strokeStyle = ctx.fillStyle = `rgba(${c},${phase ? .7 : .62})`; ctx.beginPath();
    for (const [x, y, dx, dy] of b) { if (dx === undefined) { ctx.moveTo(x + 1.5, y); ctx.arc(x, y, 1.5, 0, 7); continue; } ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy); if (phase) { ctx.moveTo(x + dx - .55 * dx - .4 * dy, y + dy - .55 * dy + .4 * dx); ctx.lineTo(x + dx, y + dy); ctx.lineTo(x + dx - .55 * dx + .4 * dy, y + dy - .55 * dy - .4 * dx); } }
    ctx.stroke();
  });
}
function handles() {   // the dots that can be dragged: [x, y, component]
  if (inPhase()) return [[px(S.y0[0]), py(S.y0[1]), -1]];
  return (model.system ? [0, 1] : [0]).map(i => [px(S.x0), py(S.y0[i]), i]);
}
const traceX = () => S.x[0] + S.trace * (S.x[1] - S.x[0]);
function paint() {
  if (!model || !sol) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const phase = inPhase(), [bx, by] = B(), tx = ticks(...bx, Math.max(3, W / 95)), ty = ticks(...by, Math.max(3, H / 62));
  ctx.lineWidth = 1; ctx.setLineDash([]); ctx.strokeStyle = GRID; ctx.beginPath(); for (const v of tx) { ctx.moveTo(px(v), 0); ctx.lineTo(px(v), H); } for (const v of ty) { ctx.moveTo(0, py(v)); ctx.lineTo(W, py(v)); } ctx.stroke();
  ctx.strokeStyle = AXIS; ctx.beginPath(); if (bx[0] < 0 && bx[1] > 0) { ctx.moveTo(px(0), 0); ctx.lineTo(px(0), H); } if (by[0] < 0 && by[1] > 0) { ctx.moveTo(0, py(0)); ctx.lineTo(W, py(0)); } ctx.stroke();
  if (phase || (model.order === 1 && !model.system)) slopes();
  if (!phase && eqs) for (const q of eqs) line([[0, py(q.Y[0])], [W, py(q.Y[0])]], MUTE, 1, [2, 5]);
  const comps = phase ? [null] : model.system ? [1, 0] : [0], tone = i => i === 1 ? SECOND : INK, [lo, hi] = S.x;
  for (const q of kept) for (const i of comps) [q.left, q.right].forEach((s, k) => {
    if (!s) return; const t = q.trust[k], cut = Number.isFinite(t) ? t : k ? hi : lo; line(trail(s, i, q.x0, cut), KEPT, 1.8); if (cut !== (k ? hi : lo)) line(trail(s, i, cut, k ? hi : lo), KEPT, 1.4, [2, 5]);
  });
  // the solution: solid while two runs agree, dotted after
  for (const i of comps) [sol.left, sol.right].forEach((s, k) => {
    if (!s) return; const t = sol.trust[k], cut = Number.isFinite(t) ? t : k ? hi : lo;
    line(trail(s, i, S.x0, cut), tone(i), 3); if (cut !== (k ? hi : lo)) line(trail(s, i, cut, k ? hi : lo), tone(i), 1.8, [2, 5]);
  });
  // where it ends
  if (!phase) for (const s of [sol.left, sol.right]) if (s && !['done', 'start', 'steps', 'huge'].includes(s.status.kind) && s.xEnd >= lo && s.xEnd <= hi) {
    const X = px(s.xEnd), Yp = py(s.Y[0]); if (['blowup', 'slope', 'singular'].includes(s.status.kind)) line([[X, 0], [X, H]], MUTE, 1.2, [6, 6]);
    if (['vertical', 'domain', 'singular', 'jump', 'stick'].includes(s.status.kind) && Yp > -20 && Yp < H + 20) { ctx.beginPath(); ctx.arc(X, Yp, 5.5, 0, 7); ctx.fillStyle = '#0b0c0d'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); }
    text(`${model.x} ${place(s.xEnd) === '0' ? '=' : '≈'} ${place(s.xEnd) === '0' ? 0 : fmt(s.xEnd, 4)}`, X + (X > W - 90 ? -8 : 8), H - 34, INK, X > W - 90 ? 'right' : 'left', '14px Inter, system-ui, sans-serif');
  }
  const m = methodRun(); if (m) for (const side of [m.l, m.r]) for (const i of comps) { const p = side.map(q => phase ? [px(q[1]), py(q[2])] : [px(q[0]), py(q[1 + i])]); line(p, METHOD, 1.6); if (p.length > 1 && p.length < 400 && (phase || Math.abs(p[1][0] - p[0][0]) > 7)) { ctx.fillStyle = METHOD; ctx.beginPath(); for (const [x, y] of p) if (y > -9 && y < H + 9 && x > -9 && x < W + 9) { ctx.moveTo(x + 3, y); ctx.arc(x, y, 3, 0, 7); } ctx.fill(); } }
  if (ans && !phase) { const p = []; let was = null; for (let x = 0; x <= W; x += 1) { const y = py(ans.at(ux(x))); if (was !== null && Number.isFinite(y) && Math.abs(y - was) > 2 * H) p.push(null); p.push(Number.isFinite(y) ? [x, y] : null); was = Number.isFinite(y) ? y : null; } line(p, OWN, 2.4, [9, 7]); }
  if (phase && eqs) for (const q of eqs) { const X = px(q.Y[0]), Yp = py(q.Y[1]), firm = /^stable/.test(q.kind); ctx.beginPath(); ctx.arc(X, Yp, 5, 0, 7); ctx.fillStyle = firm ? INK : '#0b0c0d'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); if (eqs.length <= 6) text(q.kind === 'centre' ? 'center' : q.kind, X + (X > W - 110 ? -11 : 11), Yp - 9, INK, X > W - 110 ? 'right' : 'left'); }
  // numbers along the edges, and names
  for (const v of tx) { const X = px(v); if (X > 26 && X < W - 26) text(fmt(v), X, H - 9, MUTE, 'center'); }
  for (const v of ty) { const Yp = py(v); if (Yp > (W < 500 ? 34 : 24) && Yp < H - 28) text(fmt(v), 8, Yp + 4, MUTE); }
  const names = '500 italic 19px "STIX Two Text", Georgia, serif', nx = phase ? model.labels[0] : model.x, ny = phase ? model.labels[1] : model.labels[0];
  text(prime(nx), W - 10, H - 9, INK, 'right', names);
  if (model.system && !phase) { text(prime(model.labels[0]), 10, 22, INK, 'left', names); text(prime(model.labels[1]), 30, 22, SECOND, 'left', names); } else text(prime(ny), 10, 22, INK, 'left', names);
  for (const [x, y, i] of handles()) { ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = i === 1 ? SECOND : INK; ctx.fill(); ctx.strokeStyle = '#0b0c0d'; ctx.lineWidth = 2.5; ctx.stroke(); }
  // the marker that the slider moves
  const t = traceX(), v = sol.at(t);
  if (v) for (const i of phase ? [null] : model.system ? [0, 1] : [0]) { const x = i === null ? px(v[0]) : px(t), y = py(i === null ? v[1] : v[i]); ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.strokeStyle = '#0b0c0d'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = METHOD; ctx.lineWidth = 2.5; ctx.stroke(); }
  $('read').textContent = `${model.x} = ${fmt(t, 3)}, ` + (v ? model.labels.slice(0, 2).map((l, j) => `${prime(l)} = ${fmt(Math.abs(v[j]) < 1e-12 ? 0 : v[j], 4)}`).join(', ') : 'no solution here') + (v && (t < sol.trust[0] || t > sol.trust[1]) ? ' (not reliable)' : '');
  cv.setAttribute('aria-label', `${phase ? 'Phase plane' : 'Graph'} of ${model.text.join(' and ')}, starting at ${model.x} = ${fmt(S.x0)} with ${model.labels.map((l, j) => `${l} = ${fmt(S.y0[j])}`).join(', ')}`);
}

// ---------- windows ----------
function autofit(full) {   // full: show all of it. Otherwise keep a fast-growing solution from squashing everything else
  if (!model) return; const phase = inPhase(), s = NUM.solve(prob, S.x0, S.y0, S.x[0], S.x[1], { check: false, maxSteps: 20000 });
  const all = Array.from({ length: model.n }, () => []); for (let i = 0; i <= 600; i++) { const v = s.at(S.x[0] + (S.x[1] - S.x[0]) * i / 600); if (v) v.forEach((q, j) => { if (Number.isFinite(q)) all[j].push(q); }); }
  const ends = [s.left, s.right].some(q => q && ['blowup', 'slope'].includes(q.status.kind));
  const range = (v, y0) => {
    v = v.concat(y0).sort((a, b) => a - b); let lo = v[0], hi = v[v.length - 1]; if (ends) { const c = Math.ceil(v.length * .12); lo = v[Math.min(c, v.length - 1)]; hi = v[Math.max(0, v.length - 1 - c)]; lo = Math.min(lo, y0); hi = Math.max(hi, y0); }
    const cap = 12 * Math.max(1, Math.abs(y0)); if (!full) { lo = Math.max(lo, y0 - cap); hi = Math.min(hi, y0 + cap); }
    if (!(hi - lo > 1e-9 * Math.max(1, Math.abs(hi)))) { const c = Math.max(1, Math.abs(hi)); lo -= c; hi += c; } const m = .12 * (hi - lo); return [tidy(lo - m, (hi - lo) / 100), tidy(hi + m, (hi - lo) / 100)];
  };
  if (phase) S.ph = [0, 1].map(j => range(all[j], S.y0[j])); else if (model.system) { const a = range(all[0], S.y0[0]), b = range(all[1], S.y0[1]); S.w = [Math.min(a[0], b[0]), Math.max(a[1], b[1])]; } else S.w = range(all[0], S.y0[0]);
  if (!full && canPhase() && !phase) { S.ph = [0, 1].map(j => range(all[j], S.y0[j])); }
  if (!full && phase) { const a = range(all[0], S.y0[0]), b = range(all[1], S.y0[1]); S.w = [Math.min(a[0], b[0]), Math.max(a[1], b[1])]; }
}
function zoom(k, cx = W / 2, cy = H / 2) {
  const b = B(), ok = b.every(r => { const d = (r[1] - r[0]) * k; return d > 1e-6 * Math.max(1e-3, Math.abs(r[0])) && d < 1e6; }); if (!ok) return;
  [[b[0], cx / W], [b[1], 1 - cy / H]].forEach(([r, f]) => { const c = r[0] + f * (r[1] - r[0]), d = (r[1] - r[0]) * k; r[0] = c - f * d; r[1] = r[0] + d; }); solve();
}

// ---------- touching the plot ----------
const down = new Map(); let grab = null, moved = 0, pinch = 0;
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function setStart(x, y, i) {
  const [bx, by] = B(), ax = tidy(ux(x), (bx[1] - bx[0]) / W), ay = tidy(uy(y), (by[1] - by[0]) / H);
  if (i === -1) { S.y0[0] = ax; S.y0[1] = ay; } else { if (!model.system) S.x0 = ax; S.y0[i] = ay; } showStarts();
}
cv.addEventListener('pointerdown', e => {
  if (!model) return; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* the pointer is already gone */ } const p = at(e); down.set(e.pointerId, p); e.preventDefault(); document.activeElement?.blur?.();
  if (down.size === 1) { moved = 0; const reachR = e.pointerType === 'mouse' ? 13 : 24; grab = handles().find(h => Math.hypot(h[0] - p[0], h[1] - p[1]) < reachR) || null; } else { grab = null; moved = 99; const [a, b] = [...down.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
});
cv.addEventListener('pointermove', e => {
  if (!down.has(e.pointerId)) { if (model && e.pointerType === 'mouse') { const p = at(e); cv.style.cursor = handles().some(h => Math.hypot(h[0] - p[0], h[1] - p[1]) < 13) ? 'grab' : 'crosshair'; } return; }
  const p = at(e), q = down.get(e.pointerId), d = [p[0] - q[0], p[1] - q[1]];
  if (down.size === 1) {
    moved += Math.hypot(...d); down.set(e.pointerId, p); if (moved < 6) return; dragging = true;
    if (grab) { setStart(p[0], p[1], grab[2]); solve(); return; }
    const [bx, by] = B(), mx = d[0] / W * (bx[1] - bx[0]), my = d[1] / H * (by[1] - by[0]); bx[0] -= mx; bx[1] -= mx; by[0] += my; by[1] += my; solve();
  } else { down.set(e.pointerId, p); dragging = true; const [a, b] = [...down.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 10 && now > 10) zoom(pinch / now, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = now; }
});
function up(e) {
  if (!down.has(e.pointerId)) return; const p = down.get(e.pointerId); down.delete(e.pointerId); const was = dragging; if (!down.size) dragging = false; else moved = 99;
  if (e.type === 'pointerup' && moved < 6 && !down.size && !grab) {
    if (model.system && !inPhase()) { S.trace = Math.min(1, Math.max(0, p[0] / W)); $('trace').value = Math.round(1000 * S.trace); paint(); return; }
    S.kept.push([S.x0, S.y0.slice()]); if (S.kept.length > 12) S.kept.shift(); setStart(p[0], p[1], inPhase() ? -1 : 0); solve();
  } else if (was && !dragging) solve();
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 20 : 1))) * .004), ...at(e)); }, { passive: false });

// ---------- controls ----------
const press = (id, f) => $(id).addEventListener('click', f), choose = (id, key, v) => $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset[key] === v));
press('zin', () => zoom(1 / 1.5)); press('zout', () => zoom(1.5)); press('fit', () => { autofit(true); solve(); }); press('clear', () => { S.kept = []; solve(); });
let wait = 0; eqBoxes.forEach((b, i) => b.addEventListener('input', () => { S.eq[S.mode][i] = b.value; $('examples').selectedIndex = 0; clearTimeout(wait); wait = setTimeout(() => { if (readEquations(true)) solve(); }, 350); }));
$('modes').addEventListener('click', e => { const m = e.target.dataset?.mode; if (!m || m === S.mode) return; S.mode = m; S.kept = []; if (!S.eq[m].some(q => q.trim())) S.eq[m] = m === 'two' ? ["x' = y", "y' = -x"] : ["y' = x - y"]; $('examples').selectedIndex = 0; if (m === 'two') S.x = [0, 15]; showMode(); if (readEquations(true)) solve(); });
function showMode() { choose('modes', 'mode', S.mode); $('eq1').hidden = S.mode === 'one'; eqBoxes.forEach((b, i) => { b.value = S.eq[S.mode][i] ?? ''; }); }
$('views').addEventListener('click', e => { const v = e.target.dataset?.view; if (!v || v === S.view) return; S.view = v; choose('views', 'view', v); buildWindow(); solve(); });
$('methods').addEventListener('click', e => { const m = e.target.dataset?.m; if (m === undefined) return; S.method = m; choose('methods', 'm', m); $('steprow').hidden = !m; if (!m) $('methodsay').textContent = 'Watch its error shrink as the step gets smaller.'; paint(); });
$('step').addEventListener('input', () => { S.step = +$('step').value; next(paint); });
$('answer').addEventListener('input', () => { S.answer = $('answer').value; if (model && sol) { readAnswer(); paint(); } });
$('trace').addEventListener('input', () => { stop(); S.trace = $('trace').value / 1000; next(paint); });
function stop() { playing = 0; $('playicon').setAttribute('d', 'M5 3l12 7-12 7z'); $('play').setAttribute('aria-label', 'Play along the solution'); }
press('play', () => {
  if (playing) return stop(); const id = playing = Math.random(); let was = 0; $('playicon').setAttribute('d', 'M4 3h4v14H4zM12 3h4v14h-4z'); $('play').setAttribute('aria-label', 'Pause');
  if (S.trace > .995) S.trace = Math.max(0, Math.min(.9, (S.x0 - S.x[0]) / (S.x[1] - S.x[0])));
  const go = now => { if (playing !== id) return; if (was) S.trace = Math.min(1, S.trace + Math.min(100, now - was) / 14000); was = now; $('trace').value = Math.round(1000 * S.trace); paint(); if (S.trace >= 1) stop(); else requestAnimationFrame(go); }; requestAnimationFrame(go);
});
for (const [show, put, back] of [['′', "'"], ['=', '='], ['^', '^'], ['(', '('], [')', ')'], ['+', '+'], ['−', '-'], ['/', '/'], ['√', 'sqrt()', 1], ['sin', 'sin()', 1], ['cos', 'cos()', 1], ['eˣ', 'e^()', 1], ['π', 'pi'], ['θ', 'θ']]) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = show; b.addEventListener('pointerdown', e => e.preventDefault());
  b.addEventListener('click', () => { const t = eqBoxes.includes(document.activeElement) ? document.activeElement : eqBoxes[0], i = t.selectionStart ?? t.value.length, j = t.selectionEnd ?? i; t.focus({ preventScroll: true }); t.setRangeText(put, i, j, 'end'); if (back) t.setSelectionRange(i + put.length - back, i + put.length - back); t.dispatchEvent(new Event('input', { bubbles: true })); }); $('keys').append(b);
}
$('examples').append(new Option('Pick one', '')); EX.forEach(([g, list], a) => { const o = document.createElement('optgroup'); o.label = g; list.forEach(([n], b) => o.append(new Option(n, a + '.' + b))); $('examples').append(o); });
function example(a, b) {
  const q = EX[a][1][b][1], c = v => JSON.parse(JSON.stringify(v)); S.mode = q.eq.length > 1 ? 'two' : 'one'; S.eq[S.mode] = c(q.eq); S.x0 = q.at || 0; S.y0 = c(q.y); S.p = { ...q.p }; S.x = c(q.x); S.w = c(q.w); S.ph = c(q.ph || S.ph); S.view = q.view || 'graph'; S.kept = c(q.kept || []); S.answer = ''; S.trace = .7; show();
}
$('examples').addEventListener('change', () => { const v = $('examples').value; if (v) { stop(); example(...v.split('.')); } });
function show() { $('answer').value = S.answer; $('trace').value = 1000 * S.trace; $('step').value = S.step; $('steprow').hidden = !S.method; choose('methods', 'm', S.method); showMode(); const ok = readEquations(false); choose('views', 'view', S.view); if (ok) solve(); }

function size() { const c = cv.parentNode, w = c.clientWidth, h = c.clientHeight, d = Math.min(3, window.devicePixelRatio || 1); if (!w || !h) return; W = w; H = h; cv.width = Math.round(w * d); cv.height = Math.round(h * d); paint(); }
new ResizeObserver(size).observe(cv.parentNode); size(); document.fonts?.ready.then(() => paint());
// keep what was typed when the preview page is updated while it is open; on an ordinary site there is no window.claude
const hot = window.claude?.hot; hot?.snapshot?.(() => S);
const begin = d => { if (d?.eq?.one) { Object.assign(S, d); show(); if (!model) example(0, 0); } else { example(0, 0); $('examples').value = '0.0'; } };
hot?.ready ? hot.ready(begin) : begin();
}
