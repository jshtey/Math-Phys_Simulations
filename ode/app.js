/* The page: the list of lines, the graph and the controls. Reading equations is in ode-math.js and the numerics are in ode-solver.js. */
'use strict';
{
const TOUCH = !!window.matchMedia?.('(pointer:coarse)').matches, SMALL = () => innerWidth <= 760;
const $ = id => document.getElementById(id), M = ODEMath, NUM = ODESolver, cv = $('plot'), ctx = cv.getContext('2d'), root = document.documentElement;
const PAPER = { light: { paper: '#ffffff', ink: '#1b2430', mute: '#5b6773', minor: '#e4e7ea', major: '#b9bfc5', axis: '#22282e', slope: '100,122,146', method: '#a85d00', curves: ['#c2331f', '#2563c9', '#2b7f3b', '#7a3fc0', '#1b2430', '#b8246f', '#0b7583', '#8a5a00'] },
  dark: { paper: '#0f1113', ink: '#f1efe9', mute: '#a9b1b9', minor: '#1b1f22', major: '#343a40', axis: '#7d868f', slope: '136,156,178', method: '#ffd479', curves: ['#ff8a70', '#7fb0ff', '#6fcf80', '#c9a4ff', '#f1efe9', '#ff8fc4', '#4fd0dd', '#e6b85c'] } };
const C = () => PAPER[root.classList.contains('dark') ? 'dark' : 'light'];

// ---------- examples: equations, starts at x = at, constants, windows ----------
const EX = [
  ['First order', [
    ['Population growth with a limit', { eq: ["y' = r y (1 - y/K)"], y: [[.2], [1.2], [4]], p: { r: 1, K: 3 }, x: [-1, 9], w: [-1, 4.5] }],
    ['Cooling coffee', { eq: ["T' = -k(T - 20)"], y: [[90]], p: { k: .3 }, x: [-1, 15], w: [-8, 100] }],
    ['A field that depends on x and y', { eq: ["y' = x - y"], y: [[1], [-1], [-2.5]], x: [-3, 6], w: [-4, 5] }],
    ['Check a formula of your own', { eq: ["y' = x - y"], y: [[1]], own: 'y = x - 1 + 2e^(-x)', x: [-2, 5], w: [-1, 5] }],
    ['Falling with air drag', { eq: ["v' = g - k v^2"], y: [[0], [9]], p: { g: 9.81, k: .25 }, x: [-.4, 4], w: [-1.5, 10] }],
    ['Blows up at a finite x', { eq: ["y' = y^2"], y: [[1]], x: [-3, 3], w: [-4, 6] }],
    ['Ends in a vertical tangent', { eq: ["y' = -x/y"], y: [[2], [1], [-2]], x: [-3.5, 3.5], w: [-2.5, 2.5] }],
    ['More than one solution', { eq: ["y' = 3y^(2/3)"], y: [[0], [1]], x: [-2, 2], w: [-3, 3] }],
    ['Stiff', { eq: ["y' = -1000(y - cos x)"], y: [[0]], x: [0, 10], w: [-1.5, 1.5] }],
  ]],
  ['Second order', [
    ['Simple oscillator', { eq: ["x'' = -w^2 x"], y: [[1, 0]], p: { w: 2 }, x: [-1, 10], w: [-1.6, 1.6], ph: [[-1.8, 1.8], [-3, 3]] }],
    ['Driven, damped spring', { eq: ["x'' + c x' + k x = F cos(w t)"], y: [[1, 0]], p: { c: .3, k: 4, F: 1, w: 1.5 }, x: [-2, 30], w: [-1.6, 1.6], ph: [[-1.6, 1.6], [-2.6, 2.6]] }],
    ['Pendulum', { eq: ["theta'' = -(g/L) sin(theta) - b theta'"], y: [[3, 0], [-3.5, 7.5]], p: { g: 9.81, L: 1, b: .2 }, x: [0, 15], w: [-4, 4], ph: [[-4, 7], [-8, 8]], view: 'phase' }],
    ['Van der Pol oscillator', { eq: ["x'' - m(1 - x^2)x' + x = 0"], y: [[.1, 0], [-2.5, 4]], p: { m: 1.5 }, x: [0, 40], w: [-3, 3], ph: [[-3, 3], [-4.5, 4.5]], view: 'phase' }],
    ['Bessel', { eq: ["x^2 y'' + x y' + (x^2 - n^2) y = 0"], at: 1, y: [[.7651976866, -.4400505857]], p: { n: 0 }, x: [-1, 25], w: [-.7, 1.2] }],
    ['Chaos (Duffing)', { eq: ["x'' + d x' - x + x^3 = F cos(1.2t)"], y: [[1, 0]], p: { d: .3, F: .5 }, x: [0, 120], w: [-1.8, 1.8], ph: [[-1.8, 1.8], [-1.4, 1.4]] }],
  ]],
  ['Systems', [
    ['Predators and prey', { eq: ["x' = a x - b x y", "y' = c x y - d y"], y: [[4, 1.5], [3, 1.6]], p: { a: 1, b: .6, c: .3, d: .8 }, x: [0, 25], w: [-.5, 7], ph: [[-.8, 8], [-.5, 5]], view: 'phase' }],
    ['Two species competing', { eq: ["x' = x(3 - x - 2y)", "y' = y(2 - x - y)"], y: [[.5, .4], [.4, .6], [3, 2.6]], x: [0, 20], w: [-.3, 3.5], ph: [[-.4, 3.8], [-.3, 3]], view: 'phase' }],
    ['An epidemic', { eq: ["S' = -b S I", "I' = b S I - g I"], y: [[.99, .01]], p: { b: 2.5, g: 1 }, x: [-1, 20], w: [-.08, 1.1], ph: [[-.05, 1.05], [-.03, .4]], view: 'graph' }],
    ['Linear system', { eq: ["x' = a x + b y", "y' = c x + d y"], y: [[2, 1], [-2.5, -2]], p: { a: -.3, b: 1, c: -1, d: -.3 }, x: [0, 15], w: [-2.5, 2.5], ph: [[-3, 3], [-3, 3]], view: 'phase' }],
  ]],
];

// ---------- state ----------
/* rows: { id, text, on, color, lo, hi }. What a line means is worked out from its text, by read(). */
const S = { rows: [], sel: 0, view: 'graph', x: [-1, 9], w: [-1, 4], ph: [[-3, 3], [-3, 3]], field: true, method: '', step: 60, clock: .7, sq: { graph: null, phase: null } };   // sq: one unit is as long across as up, or null when that is not decided yet
let ids = 1, model = null, prob = null, params = {}, stale = false, runs = [], forms = [], eqs = null, hits = [], trace = null, W = 600, H = 400, dragging = false, slow = 0, playing = 0, sliding = null;
const els = new Map(); let typing = 0;   // the line that is being typed in: it shows its text, the others show it as math

// ---------- numbers and words ----------
const SUPS = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const pretty = s => { const m = /^(-?[\d.]+)e([+-]\d+)$/.exec(s); return (m ? `${m[1]} × 10${[...String(+m[2])].map(c => SUPS[c]).join('')}` : s).replace(/^-/, '−'); };
const fmt = (v, d = 4) => { if (v === 0) return '0'; const a = Math.abs(v); return pretty(a >= 1e6 || a < 1e-4 ? String(+v.toPrecision(d)).includes('e') ? String(+v.toPrecision(d)) : (+v).toExponential(Math.max(0, d - 2)).replace(/\.?0+e/, 'e') : String(+v.toPrecision(d))); };
const tidy = (v, unit) => { const k = 10 ** Math.floor(Math.log10(unit)); return +(Math.round(v / k) * k).toPrecision(10); };   // round to about a pixel
const plain = v => String(+v.toPrecision(10)).replace(/e\+?(-?\d+)$/, '*10^($1)');
const prime = n => n.replace("''''", '⁗').replace("'''", '‴').replace("''", '″').replace("'", '′').replace(/_/, '');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const words = s => esc(s).replace(/\*/g, '\u2009').replace(/-/g, '−').replace(/\^2\b/g, '²').replace(/\^3\b/g, '³').replace(/\^4\b/g, '⁴');
const place = v => Math.abs(v) < 1e-9 * (S.x[1] - S.x[0]) ? '0' : fmt(v, 6);
const canPhase = () => !!model && (model.system || model.order === 2), inPhase = () => S.view === 'phase' && canPhase();

// ---------- what the lines mean ----------
const guard = (r, f) => { try { return f(); } catch (e) { if (!(e instanceof M.MathError)) throw e; r.err = e.message; return null; } };
let builtFrom = '';
function read() {
  for (const r of S.rows) {
    Object.assign(r, { kind: 'empty', err: '', math: '', info: [], chips: [], start: null, constant: null }); const t = r.text.trim(); if (!t) continue;
    let st = null; try { st = M.start(t); } catch (e) { if (!(e instanceof M.MathError)) throw e; r.kind = 'start'; r.err = e.message; continue; }
    if (st) { r.kind = 'start'; r.start = st; r.math = M.line(st.map(q => q.math).join('<mo separator="true">,</mo>')); continue; }
    if (M.hasDerivative(t)) r.kind = 'eq'; else { r.constant = M.constant(t); r.kind = r.constant ? 'constant' : 'formula'; }
    try { r.math = M.sides(t); } catch (e) { if (!(e instanceof M.MathError)) throw e; }
  }
  // the equation, or the two of a system
  const all = S.rows.filter(r => r.kind === 'eq' && r.on), use = all.slice(0, 2), key = JSON.stringify(use.map(r => r.text)); let fresh = false;
  all.slice(2).forEach(r => { r.err = 'Two equations at a time is the most. Hide one of the others to use this one.'; });
  if (!use.length) { model = null; stale = false; builtFrom = ''; }
  else if (key !== builtFrom || stale) try { const m = M.build(use.map(r => r.text)); fresh = !model || model.text.join() !== m.text.join() || model.x !== m.x; const was = model; model = m; stale = false; builtFrom = key; if (fresh && m.system && !was?.system) S.view = 'phase'; }
  catch (e) { if (!(e instanceof M.MathError)) throw e; const w = e.which === undefined ? use.length - 1 : e.which; use[w].err = e.message + (use.length > 1 && /^Both equations/.test(e.message) ? ' Or hide one with its circle.' : ''); stale = !!model; builtFrom = ''; }
  if (!canPhase()) S.view = 'graph';
  if (model && !stale) use.forEach((r, i) => { r.math = model.math[i].replace(' display="block"', ''); });
  // constants
  params = {}; const deps = model?.deps || [];
  for (const r of S.rows) if (r.kind === 'constant') {
    const { name, v } = r.constant;
    if (deps.includes(name)) { r.kind = 'formula'; continue; }
    if (name === model?.x) r.err = `${name} is what ${deps[0]} depends on, so it can't be a constant.`; else if (name === 'e') r.err = 'e is already the number 2.718….'; else if (name in params) r.err = `${name} already has a value in another line.`; else params[name] = v;
  }
  if (!model) { S.rows.forEach(r => { if (r.kind === 'formula' || r.kind === 'start') r.err ||= stale || S.rows.some(q => q.kind === 'eq') ? '' : "This needs an equation, like y' = x - y."; }); return fresh; }
  const free = model.params.filter(p => !(p in params));
  if (free.length && !stale) { const r = use[0], list = free.map(q => prime(q)); r.info.push(['key', `${list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] + ' are' : list[0] + ' is'} 1 until you add ${free.length > 1 ? 'sliders' : 'a slider'}:`]); r.chips = [...free.map(p => [`${prime(p)} = 1`, () => addConstants([p])]), ...(free.length > 1 ? [['All of them', () => addConstants(free)]] : [])]; }
  // starts
  for (const r of S.rows) if (r.kind === 'start' && r.start) {
    const st = r.start, Y = new Array(model.n).fill(0), seen = new Set(), n = model.n, lost = st.find(q => !deps.includes(q.name));
    if (lost) { r.err = `There is no ${lost.name} in the equation${model.system ? 's' : ''}.`; if (!model.system && new Set(st.map(q => q.name)).size === 1) r.chips = [[`Make it ${prime(deps[0])}(${fmt(st[0].x)}) = ${fmt(st[0].v)}`, () => { r.text = startText(st[0].x, Array.from({ length: n }, (_, j) => st.find(q => q.n === j)?.v || 0)); changed(); }]]; r.start = null; continue; }
    if (st.some(q => q.x !== st[0].x)) { r.err = `Give all the values at the same ${model.x}. This solves forward and backward from one point.`; r.start = null; continue; }
    for (const q of st) { const j = model.system ? (q.n ? -1 : deps.indexOf(q.name)) : q.n < n ? q.n : -1, l = prime(q.name + "'".repeat(q.n)); if (j < 0) { r.info.push(['', `${l} isn't needed, because the equation gives it.`]); continue; } if (seen.has(j)) r.err = `${l} is given twice.`; seen.add(j); Y[j] = q.v; }
    if (r.err) { r.start = null; continue; }
    const miss = model.labels.filter((_, j) => !seen.has(j)); if (miss.length) r.info.push(['key', `${miss.map(l => `${prime(l)}(${fmt(st[0].x)})`).join(' and ')} ${miss.length > 1 ? 'are' : 'is'} taken as 0.`]);
    r.start = { x: st[0].x, Y };
  }
  for (const r of S.rows) if (r.kind === 'formula') {
    const lhs = /^\s*([^=]+?)\s*=/.exec(r.text)?.[1]; r.formula = null;
    if (model.system) { r.err = 'A formula can be checked against one equation, not a system.'; continue; }
    if (lhs && !guard({}, () => { const q = M.parseExpr(lhs), y = q.k === 'mul' && q.call ? q.a : q; return y.k === 'var' && deps.includes(y.name); })) { r.err = /^[^\W\d]\w*$|^[α-ωΑ-Ω]$/.test(lhs) ? `A constant needs a number, like ${lhs} = 2. A formula starts with ${deps[0]} =.` : `This isn't an equation with a derivative. A formula starts with ${deps[0]} =.`; continue; }
    if (/=\s*$/.test(r.text)) { r.err = 'The formula is missing after the = sign.'; continue; }
    const own = guard({}, () => M.letters(r.text, [...deps, model.x]).filter(q => !(q in params) && !model.params.includes(q))) || [];
    if (own.length) { r.info.push(['key', `${own.map(prime).join(' and ')} ${own.length > 1 ? 'are' : 'is'} 1 until you add ${own.length > 1 ? 'sliders' : 'a slider'}:`]); r.chips = own.map(q => [`${prime(q)} = 1`, () => { insert(make(`${q} = 1`), r); changed(); }]); }
    r.formula = guard(r, () => model.answer(r.text, { ...Object.fromEntries(own.map(q => [q, 1])), ...params }));
  }
  return fresh;
}
const startText = (x, Y) => model.labels.map((l, j) => `${l}(${plain(x)}) = ${plain(Y[j])}`).join(', ');

const app = $('app');

// ---------- the list ----------
const row = id => S.rows.find(r => r.id === id), nextColor = () => { const used = S.rows.map(r => r.color), n = C().curves.length; for (let k = 0; k < n; k++) if (!used.includes(k)) return k; return used.length % n; };
const range = v => { const a = Math.abs(v); let t = 5; if (2 * a > 5) { const k = 10 ** Math.floor(Math.log10(2 * a)); t = [1, 2, 5, 10].find(q => q * k >= 2 * a * .999) * k; } return [-t, t]; };
const make = (text, more = {}) => ({ id: ids++, text, on: true, color: nextColor(), ...more });
function insert(r, after) { const i = after ? S.rows.indexOf(after) + 1 : S.rows.length; S.rows.splice(i, 0, r); return r; }
function addConstants(list) { const eqRows = S.rows.filter(r => r.kind === 'eq' || r.kind === 'constant'); let after = eqRows[eqRows.length - 1]; for (const p of list) after = insert(make(`${p} = 1`), after); changed(); }
const EYE = '<svg viewBox="0 0 24 24"><path d="M3 13c3-7 6-7 9 0s6 7 9 0"/></svg>', FIELD = '<svg viewBox="0 0 24 24"><path d="M4 9l5-4M4 19l5-4M14 8l6-1M14 18l6-1"/></svg>', PLAY = 'M7 4l13 8-13 8z', PAUSE = 'M7 4h3v16H7zM14 4h3v16h-3z';
function element(r) {
  const el = document.createElement('div'); el.className = 'row'; el.dataset.id = r.id;
  el.innerHTML = `<div class="gut"><span></span><button class="dot" type="button"><i></i></button></div><div class="body"><button class="show" type="button"></button><input class="line" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><div class="live"></div><div class="slide"><button class="ic" type="button"><svg viewBox="0 0 24 24"><path class="solid" d="${PLAY}"/></svg></button><input type="text" class="lo" aria-label="Smallest value"><input type="range" min="0" max="1000"><input type="text" class="hi" aria-label="Largest value"></div><div class="chips"></div><div class="notes"></div><div class="tools2"><button type="button">Copy</button><button type="button">Change color</button></div></div><button class="del" type="button">×</button>`;
  const q = s => el.querySelector(s), e = { el, num: q('.gut span'), dot: q('.dot'), show: q('.show'), line: q('.line'), live: q('.live'), copy: q('.tools2 button'), tint: q('.tools2 button+button'), slide: q('.slide'), play: q('.slide .ic'), lo: q('.lo'), hi: q('.hi'), bar: q('[type=range]'), chips: q('.chips'), notes: q('.notes'), del: q('.del') }, me = () => row(r.id);
  e.line.inputMode = TOUCH ? 'none' : 'text';   // on a touch screen the keypad below does the typing
  e.show.onclick = () => select(r.id, true); e.dot.onclick = () => { const m = me(); m.on = !m.on; changed(); };
  e.del.onclick = () => remove(me());
  e.line.addEventListener('focus', () => { if (TOUCH) keypad(true); if (typing !== r.id || S.sel !== r.id) { typing = r.id; select(r.id); } });
  e.line.addEventListener('blur', () => { if (typing !== r.id) return; typing = 0; if (me()) showRow(me()); });
  e.line.addEventListener('input', () => { me().text = e.line.value; me().lo = me().hi = undefined; typed(); });
  e.line.addEventListener('keydown', k => {
    const m = me(), i = S.rows.indexOf(m);
    if (k.key === 'Enter') { k.preventDefault(); const n = insert(make(''), m); changed(); select(n.id, true); }
    if (k.key === 'Backspace' && !m.text && S.rows.length > 1) { k.preventDefault(); remove(m, true); }
    const to = k.key === 'ArrowUp' ? S.rows[i - 1] : k.key === 'ArrowDown' ? S.rows[i + 1] : null; if (to) { k.preventDefault(); select(to.id, true); }
    if (k.key === 'Escape') e.line.blur();
  });
  e.copy.onclick = () => { const m = me(); insert(make(m.text, { color: m.kind === 'constant' ? m.color : nextColor(), on: m.on }), m); changed(); };
  e.tint.onclick = () => { const m = me(); m.color = (m.color + 1) % C().curves.length; changed(); };
  const setTo = v => { const m = me(); m.text = `${m.constant.name} = ${plain(v)}`; };
  e.bar.addEventListener('input', () => { stopSlide(); const m = me(); dragging = true; setTo(+(m.lo + (m.hi - m.lo) * e.bar.value / 1000).toPrecision(3)); refresh(e.bar); });
  e.bar.addEventListener('change', () => { dragging = false; changed(); });
  [['lo', e.lo], ['hi', e.hi]].forEach(([k, i]) => i.addEventListener('input', () => { const m = me(); let v; try { v = M.number(i.value); } catch (_) { v = NaN; } const good = Number.isFinite(v) && (k === 'lo' ? v < m.hi : v > m.lo); i.classList.toggle('bad', !good); if (good) { m[k] = v; showRow(m, i); commitSoon(); } }));
  e.play.onclick = () => { const m = me(); if (sliding?.id === r.id) return stopSlide(); stopSlide(); stopClock(); const s = sliding = { id: r.id, way: 1, was: 0, v: m.constant.v }; showRow(m);
    const go = now => { if (sliding !== s) return; const c = me(); if (!c?.constant) return stopSlide(); if (s.was) { s.v += s.way * (c.hi - c.lo) * Math.min(100, now - s.was) / 9000; if (s.v >= c.hi) { s.v = c.hi; s.way = -1; } if (s.v <= c.lo) { s.v = c.lo; s.way = 1; } setTo(+s.v.toPrecision(3)); dragging = true; refresh(); } s.was = now; requestAnimationFrame(go); }; requestAnimationFrame(go); };
  els.set(r.id, e); return e;
}
function stopSlide() { if (!sliding) return; const m = row(sliding.id); sliding = null; dragging = false; if (m) { showRow(m); changed(); } }
function remove(r, focus) {
  if (sliding?.id === r.id) sliding = null, dragging = false; const i = S.rows.indexOf(r); S.rows.splice(i, 1); if (!S.rows.length) S.rows.push(make('')); const to = S.rows[Math.max(0, i - 1)]; if (S.sel === r.id) S.sel = 0; changed(); if (focus) select(to.id, true);
}
function select(id, focus) {
  const was = S.sel; S.sel = id; if (focus) typing = id; for (const r of S.rows) if (r.id === was || r.id === id) showRow(r);
  if (focus && id) { const i = els.get(id).line; i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); }
  if (id && was !== id) els.get(id).el.scrollIntoView?.({ block: 'nearest' }); next(paint);
}
function showRow(r, keep) {
  const e = els.get(r.id) || element(r), sel = S.sel === r.id, open = typing === r.id, c = C().curves[r.color], draws = r.kind === 'start' || r.kind === 'formula' || r.kind === 'eq';
  e.el.classList.toggle('sel', sel); e.el.classList.toggle('off', !r.on); e.el.style.setProperty('--c', r.kind === 'eq' ? C().mute : c); const num = S.rows.indexOf(r) + 1; e.num.textContent = num;
  e.dot.hidden = !draws || !!r.err; if (e.dot.dataset.k !== r.kind) { e.dot.dataset.k = r.kind; e.dot.firstChild.innerHTML = r.kind === 'eq' ? FIELD : EYE; } e.dot.setAttribute('aria-label', `${r.on ? 'Hide' : 'Show'} line ${num}`); e.del.setAttribute('aria-label', `Delete line ${num}`); e.line.setAttribute('aria-label', `Line ${num}`);
  e.show.hidden = open; e.line.hidden = !open; if (e.line.value !== r.text) e.line.value = r.text;
  const math = r.math || (r.text ? esc(r.text) : '&nbsp;'); if (e.math !== math) { e.math = math; e.show.innerHTML = math; e.live.innerHTML = r.math; } e.live.hidden = !open || !r.math || !/[\/^*_]|sqrt|\bd\w|[a-z]{4}/.test(r.text); e.tint.hidden = r.kind !== 'start' && r.kind !== 'formula'; e.show.setAttribute('aria-label', `Edit line ${num}${r.text ? ': ' + r.text : ''}`);
  const k = r.kind === 'constant' && !r.err; e.slide.hidden = !k;
  if (k) { const v = r.constant.v; if (r.lo === undefined || !(v >= r.lo && v <= r.hi)) [r.lo, r.hi] = range(v); if (keep !== e.bar) e.bar.value = Math.round(1000 * (v - r.lo) / (r.hi - r.lo)); if (keep !== e.lo && e.lo !== document.activeElement) { e.lo.value = plain(r.lo); e.lo.classList.remove('bad'); } if (keep !== e.hi && e.hi !== document.activeElement) { e.hi.value = plain(r.hi); e.hi.classList.remove('bad'); }
    e.bar.setAttribute('aria-label', r.constant.name); e.play.querySelector('path').setAttribute('d', sliding?.id === r.id ? PAUSE : PLAY); e.play.setAttribute('aria-label', sliding?.id === r.id ? `Stop moving ${r.constant.name}` : `Move ${r.constant.name} by itself`); }
  const notes = r.err ? `<p class="note err">${esc(r.err)}</p>` : r.on ? [...r.info.map(([c, s]) => `<p class="note ${c}">${s}</p>`), ...(r.said || []).filter(q => q[0] || (sel && (open || !SMALL()))).map(([c, s]) => `<p class="note ${c}">${s}</p>`)].join('') : ''; if (e.said !== notes) e.notes.innerHTML = e.said = notes;
  const ck = r.chips.map(q => q[0]).join('|'); if (e.ck !== ck) { e.ck = ck; e.chips.replaceChildren(...r.chips.map(([s], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.onclick = () => row(r.id).chips[i][1](); return b; })); } e.chips.hidden = !ck;
  return e;
}
function showRows(keep) {
  const want = S.rows.map(r => showRow(r, keep).el), box = $('rows'); for (const [id, e] of els) if (!row(id)) { e.el.remove(); els.delete(id); }
  $('nextnum').textContent = S.rows.length + 1;
  want.forEach((el, i) => { if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null); });
}

// ---------- changes, undo ----------
let past = [], at0 = -1, soon = 0, wait = 0;   // undo steps, where we are in them, and two timers
const pack = () => JSON.stringify(S.rows.map(({ id, text, on, color, lo, hi }) => ({ id, text, on, color, lo, hi })));
function commit() { clearTimeout(soon); soon = 0; const rows = pack(); if (past[at0]?.rows !== rows) { past = past.slice(Math.max(0, at0 - 80), at0 + 1); past.push({ rows, eq: S.rows.filter(r => r.kind === 'eq').map(r => r.text).join('|') }); at0 = past.length - 1; } Object.assign(past[at0], { view: S.view, win: JSON.stringify([S.x, S.w, S.ph, S.sq]) }); undoable(); }
function commitSoon() { clearTimeout(soon); soon = setTimeout(commit, 700); }
const undoable = () => { $('undo').disabled = at0 <= 0; $('redo').disabled = at0 >= past.length - 1; };
function go(d) { commit(); const q = past[at0 + d]; if (!q) return; const far = q.eq !== past[at0].eq; at0 += d; sliding = null; dragging = false; S.rows = JSON.parse(q.rows); if (far) { [S.x, S.w, S.ph, S.sq] = JSON.parse(q.win); S.view = q.view; holdScale(); } if (!row(S.sel)) S.sel = 0; trace = null; refresh(); undoable(); }
/* refresh: read the lines and solve. changed: the same, and an undo step. typed: the same, a moment after the last key */
function refresh(keep) { if (read()) moveIntoView(); showRows(keep); solve(); }
function changed() { refresh(); commit(); }
function readNow() { clearTimeout(wait); wait = 0; refresh(); commitSoon(); }
function typed() { clearTimeout(wait); wait = setTimeout(readNow, 300); }
// a press anywhere ends the typing before it, so that undo takes the two apart
const flush = () => { if (wait) readNow(); if (soon) commit(); }; for (const k of ['pointerdown', 'click']) addEventListener(k, e => { if (!e.target.closest?.('#keypad')) flush(); }, true);
function moveIntoView() {   // a new equation: leave the graph where it is, unless no start is on it
  if (stale || !model) return; const st = S.rows.filter(r => r.on && r.start), [a, b] = box(); if (st.length && !st.some(({ start: q }) => { const p = inPhase() ? q.Y : [q.x, q.Y[0]]; return p[0] >= a[0] && p[0] <= a[1] && p[1] >= b[0] && p[1] <= b[1]; })) { prob = model.make(params); fit(); } else if (inPhase() && S.sq.phase === null) autoscale();
}

// ---------- solving ----------
let asked = 0, todo = null; const next = f => { if (todo !== solveNow) todo = f; if (!asked) asked = requestAnimationFrame(() => { asked = 0; const g = todo; todo = null; g(); }); };
const box = () => inPhase() ? S.ph : [S.x, S.w];
function solve() { next(solveNow); }
function solveNow() {
  const t = performance.now(); runs = []; forms = []; eqs = null; S.rows.forEach(r => { r.said = []; });
  if (model) {
    prob = model.make(params); const quick = dragging && slow > 30, view = inPhase() ? S.ph : model.system ? [S.w, S.w] : [S.w], base = { width: S.x[1] - S.x[0], view }, list = S.rows.filter(r => r.on && r.start && !r.err).sort((a, b) => (b.id === S.sel) - (a.id === S.sel));
    // every curve gets the same checks, unless that takes too long: then the rest are drawn dotted, as unchecked
    for (const r of list) { const check = !quick && (!runs.length || performance.now() - t < 900), lone = !runs.length, sol = NUM.solve(prob, r.start.x, r.start.Y, S.x[0], S.x[1], { ...base, check, maxSteps: quick ? 4000 : lone ? 40000 : 8000, maxStiff: quick ? 1500 : lone ? 20000 : 8000 }); if (!check && !quick) { sol.trust = [r.start.x, r.start.x]; sol.late = true; } runs.push({ r, sol, x0: r.start.x, y0: r.start.Y }); if (!quick) r.said = say(sol, r.start); }
    runs.sort((a, b) => S.rows.indexOf(a.r) - S.rows.indexOf(b.r));
    for (const r of S.rows) if (r.kind === 'formula' && r.on && r.formula) { forms.push(r); if (!quick) try { r.said = [['key', verdict(r.formula)]]; } catch (e) { r.said = [['key', e instanceof M.MathError ? esc(e.message) : "This formula couldn't be checked."]]; } }
    if (model.autonomous && !quick) eqs = model.order === 1 && !model.system ? NUM.equilibria(prob, [S.w]) : inPhase() ? NUM.equilibria(prob, S.ph) : null;
    const e = S.rows.find(r => r.kind === 'eq' && r.on); if (e && !stale) e.said = about();
  }
  slow = performance.now() - t; if (trace && !runs.some(q => q.r.id === trace.id) && !forms.some(r => r.id === trace.id)) trace = null;
  S.rows.forEach(r => showRow(r, sliding ? null : document.activeElement)); $('views').hidden = !canPhase(); choose('views', 'view', S.view); $('time').hidden = !inPhase(); showWindow(); paint();
}
function about() {
  const m = model, y = prime(m.labels[0]), out = [];
  if (eqs?.length && eqs.length <= 9) out.push(['on', `Equilibria in view: ${eqs.map(q => (q.Y.length > 1 ? `(${q.Y.map(v => fmt(v, 3)).join(', ')}) ` : `${y} = ${fmt(q.Y[0], 4)} `) + ({ undecided: 'undecided by the linear test', centre: 'center' }[q.kind] || q.kind)).join(', ')}.`]);
  out.push(['', `${m.system ? 'Two first-order equations' : ['', 'First', 'Second', 'Third', 'Fourth'][m.order] + ' order'}, ${m.linear ? 'linear' : 'nonlinear'}. ${m.deps.map(prime).join(' and ')} depend${m.system ? '' : 's'} on ${m.x}.` + (m.order > 1 ? ` There is no slope field in the graph, because the slope also depends on ${prime(m.labels[1])}${canPhase() ? ': use the phase plane' : ''}.` : '')]);
  return out;
}
function say(sol, st) {   // what there is to say about one curve. 'key' notes always show, the others only for the chosen line
  const x = model.x, y = prime(model.labels[0]), out = [], key = s => out.push(['key', s]), sides = [sol.left, sol.right].filter(Boolean), start = sides.find(s => s.status.kind === 'start');
  if (start) { key(`The equation isn't defined at this start${start.status.what ? `, because ${words(start.status.what)} is zero there` : ''}. Start somewhere else.`); return out; }
  for (const s of sides) {
    const q = s.status, at = `${x} ${/^0$/.test(place(q.x)) ? '=' : '≈'} ${place(q.x)}`, sign = q.sign < 0 ? 'minus infinity' : 'infinity', who = prime(model.labels[model.system ? q.comp || 0 : 0]);
    if (q.kind === 'blowup') key(`${who} runs off to ${sign} at ${at}${q.what ? `, where ${words(q.what)} is zero` : ''}. The solution ends there.`);
    if (q.kind === 'vertical') key(`The slope becomes infinite at ${at}${q.what ? `, where ${words(prime(q.what))} reaches zero` : ''}. The solution ends there.`);
    if (q.kind === 'slope') key(`The slope grows without bound at ${at}, and ${who} slowly runs off to ${sign} with it. The solution ends there.`);
    if (q.kind === 'singular') key(`The equation breaks down at ${at}, because ${words(prime(q.what))} is zero there. The start doesn't settle what happens beyond it, so the curve stops.`);
    if (q.kind === 'domain') key(q.sure ? `Past ${at} the equation no longer gives a real number, so the curve stops.` : `The solver can't get past ${at}: its next steps land where the equation gives no real number. The solution itself may go on.`);
    if (q.kind === 'huge') key(`The solution passes 10¹⁰⁰ at ${at}, and the solver stops there. That is large, but not infinite.`);
    if (q.kind === 'stick') { const v = s.Y[q.comp]; key(`At ${at} the solution reaches ${prime(model.labels[q.comp])} = ${Math.abs(v) < 1e-6 ? 0 : fmt(v)}, where the slope pulls it back infinitely fast from both sides. The solver can't follow it past that point.`); }
    if (q.kind === 'jump') key(`The slope keeps jumping back and forth at ${at}, so the solver can't go on.`);
    if (q.kind === 'steps') key(`The solver ran out of steps at ${at}: the solution changes too fast for a window this wide. Zoom in to see more.`);
    if (s.joined) key(`The solution reaches ${y} = ${fmt(s.joined.y)} at ${x} ≈ ${fmt(s.joined.x)} and follows it from there, since ${y} = ${fmt(s.joined.y)} solves the equation too.${s.joined.away ? ' It could also leave that line again later, so other solutions are possible.' : ''}`);
  }
  sol.doubt?.forEach(d => { if (d !== null) key(`That stop is not certain: the stricter run goes on to ${x} ≈ ${place(d)}.`); });
  if (sol.several && !sides.some(q => q.joined && Math.abs(q.joined.x - sol.several.x) < 1e-3 * (S.x[1] - S.x[0]))) key(`More than one solution may pass through (${place(sol.several.x)}, ${fmt(Math.abs(sol.several.Y[0]) < 1e-9 ? 0 : sol.several.Y[0], 3)}), because the slope changes infinitely fast with ${y} there. Only one is drawn.`);
  const lostAt = k => `${k ? 'Past' : 'Before'} ${x} ≈ ${fmt(sol.trust[k], 3)} the curve is dotted`;
  (sol.why || []).forEach((w, k) => {
    if (w === 'strict') key(`${lostAt(k)}. A stricter run goes somewhere else there, so don't trust it: this equation magnifies small errors.`);
    if (w === 'noise') key(`${lostAt(k)}. A push in the 14th digit changes where it goes, so don't trust it: this equation magnifies even rounding errors.`);
    if (w === 'unchecked') key(`${lostAt(k)}, because a check ran out of steps there. That part is unchecked.`);
  });
  if (sol.late) { key('This curve is dotted because checking all of them would take too long. Choose this line to have it checked first.'); return out; }
  const n = sides.reduce((a, s) => a + s.steps, 0), f = sides.find(s => s.stiffFrom !== null), e = sol.error;
  out.push(['', `Runge–Kutta 5(4), ${n.toLocaleString('en-US')} steps${f ? `, with Radau IIA from ${x} ≈ ${fmt(f.stiffFrom, 3)} on, where it turns stiff` : ''}. Three more runs, one 100 times stricter and two with a push in the 14th digit, differ from it by ${e < 1e-13 * (S.w[1] - S.w[0]) ? 'no more than rounding error' : 'at most ' + fmt(e, 1)}${sol.why.some(Boolean) ? ' up to the dotted part' : ''}.`]);
  return out;
}

// ---------- a formula of your own ----------
function verdict(a) {
  const n = model.n, h = S.w[1] - S.w[0], w = S.x[1] - S.x[0], F = new Float64Array(n), G = new Float64Array(n), Y = new Float64Array(n), X = esc(model.x), y = esc(prime(model.labels[0]));
  // 1. does it start where a solution starts? Compare with the start it fits, or else the first one
  const begin = q => model.labels.map((l, j) => [prime(l), a.at(q.x0, j), q.y0[j]]), size = q => Math.max(...q.y0.map(Math.abs)) || 1, off1 = q => begin(q).filter(p => !(Math.abs(p[1] - p[2]) <= 1e-9 * Math.max(Math.abs(p[2]), 1e-3 * size(q))));
  const run = runs.find(q => !off1(q).length) || runs[0], sol = run?.sol, x0 = run ? run.x0 : S.x[0], wrong = run ? off1(run) : [], start = run ? begin(run) : null;
  const lo = sol ? sol.left ? sol.left.xEnd : x0 : S.x[0], hi = sol ? sol.right ? sol.right.xEnd : x0 : S.x[1], near = Math.max(lo, S.x[0]), far = Math.min(hi, S.x[1]); if (!(far > near)) return 'There is no solution in view to compare with.';
  // 2. does it solve the equation? Put it in at the start and at 400 other points of the stretch where there is a solution
  const pts = run ? [x0] : [], test = []; for (let i = 0; i < 400; i++) pts.push(near + (far - near) * ((i * .618034 + .37) % 1) * .9999); let none = null, tried = 0;
  for (const x of pts) {
    for (let j = 0; j < n; j++) Y[j] = a.at(x, j); const top = a.at(x, n); prob.f(x, Y, F); const want = F[n - 1];
    if (!Number.isFinite(Y[0])) { if (x !== x0) none ??= x; continue; } if (![top, want, ...Y].every(Number.isFinite)) continue;
    // how much rounding alone moves the two sides here
    const x2 = x + 1e-13 * Math.max(Math.abs(x), 1e-3 * w), Z = Y.map(q => q * (1 + 1e-13)); prob.f(x, Z, G); const blur = 10 * (Math.abs(a.at(x2, n) - top) + Math.abs(G[n - 1] - want)); tried++;
    test.push([x, top, want, Number.isFinite(blur) ? blur : 0]);
  }
  const usual = test.map(q => Math.max(Math.abs(q[1]), Math.abs(q[2]))).sort((p, q) => p - q)[test.length >> 1] || 0, miss = test.filter(q => Math.abs(q[1] - q[2]) > 1e-8 * (Math.abs(q[1]) + Math.abs(q[2])) + 1e-9 * usual + q[3]), solves = tried > 100 && !miss.length;
  // 3. does it follow the curve, as far as the curve can be trusted?
  let off = 0, where = 0, seen = 0;
  if (sol) for (const x of pts) { if (x < sol.trust[0] || x > sol.trust[1]) continue; const s = sol.at(x), q = a.at(x); if (!s || Math.abs(s[0]) > 100 * h || !Number.isFinite(q)) continue; seen++; prob.f(x, s, F); const d = Math.abs(q - s[0]); if (d > off && d > 1e-6 * w * Math.abs(F[0])) { off = d; where = x; } }
  const follows = off <= Math.max(1e-6 * h, 20 * (sol?.error || 0)), bad = miss.sort((p, q) => (q[0] === x0) - (p[0] === x0) || Math.abs(q[1] - q[2]) - Math.abs(p[1] - p[2]))[0];
  const sides = bad && `at ${X} = ${fmt(bad[0], 3)} its ${esc(prime(model.deps[0] + "'".repeat(n)))} is ${fmt(bad[1], 4)}, and the equation asks for ${fmt(bad[2], 4)}`, begins = () => wrong.map(q => `It has ${esc(q[0])}(${fmt(x0)}) = ${Number.isFinite(q[1]) ? fmt(q[1], Math.abs(q[1] - q[2]) < 1e-3 * Math.abs(q[2]) ? 10 : 4) : 'no value'}, not ${fmt(q[2], 6)}`).join('. ') + '.', close = seen && off < 5e-3 * h;
  if (run && !Number.isFinite(start[0][1])) return `<b>Your formula has no value at ${X} = ${fmt(x0)},</b> where the solution starts.${close ? ' Everywhere else it was tried, it stays on the curve.' : ''}`;
  if (tried <= 100) return 'Your formula has a value at too few points here to check it.';
  if (!run) return solves ? `<b>Your formula solves the equation</b> at all ${tried} points tried. Add a start, like ${y}(0) = 1, to compare it with a curve.` : `<b>Your formula doesn't solve this equation:</b> ${sides}.`;
  if (solves && wrong.length) return `<b>Your formula solves the equation, but it starts somewhere else.</b> ${begins()}`;
  if (solves && none !== null) return `<b>Your formula fits where it has a value,</b> but it has none at ${X} = ${fmt(none, 3)}, where the solution goes on.`;
  if (solves && follows) return `<b>Your answer checks out.</b> It has the right starting values and satisfies the equation at all ${tried} points tried${seen ? ', and it follows the curve' : ''}.`;
  if (solves) return `<b>Your formula solves the equation and starts in the right place,</b> but it isn't the curve drawn here.${sol.several ? ' More than one solution is possible.' : ''}`;
  if (close) return `<b>Close, but not a solution.</b> It stays within ${fmt(Math.max(off, 1e-15), 1)} of the curve, but ${sides}.${wrong.length ? ' ' + begins() : ''}`;
  return `<b>Your formula doesn't solve this equation:</b> ${sides}.${seen && off ? ` It is off the curve by up to ${fmt(off, 2)}, near ${X} = ${fmt(where, 3)}.` : ''}`;
}

// ---------- the textbook methods, on the chosen start or else the first ----------
const stepSize = () => { const v = (S.x[1] - S.x[0]) * 10 ** (-3.4 + 2.6 * S.step / 100), k = 10 ** Math.floor(Math.log10(v)), m = v / k; return +((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * k).toPrecision(3); };
function methodRun() {
  if (!S.method) { $('methodsay').textContent = ''; return null; } const q = runs.find(p => p.r.id === S.sel) || runs[0]; if (!q) { $('methodsay').textContent = 'Add a start first, like y(0) = 1.'; return null; }
  const { sol, x0, y0 } = q, h = stepSize(), a = sol.left ? sol.left.xEnd : x0, b = sol.right ? sol.right.xEnd : x0, name = { euler: 'Euler', heun: 'Heun', rk4: 'RK4' }[S.method], l = a < x0 ? NUM.fixed(prob, S.method, x0, y0, a, h) : [], r = b > x0 ? NUM.fixed(prob, S.method, x0, y0, b, h) : [];
  $('stepout').textContent = fmt(h, 3);
  const inside = (r.length ? r : l).filter(p => p[0] >= S.x[0] && p[0] <= Math.min(S.x[1], sol.trust[1])), end = inside.pop(), s = end && sol.at(end[0]);
  $('methodsay').textContent = s ? `Line ${S.rows.indexOf(q.r) + 1}, at ${model.x} = ${fmt(end[0], 3)}: ${name} gives ${prime(model.labels[0])} = ${fmt(end[1], 5)} and the solver gives ${fmt(s[0], 5)}. The gap is ${fmt(Math.abs(end[1] - s[0]), 2)}.` : `${name} has nothing to compare with here.`;
  return { l, r };
}

// ---------- drawing ----------
const px = v => (v - box()[0][0]) / (box()[0][1] - box()[0][0]) * W, py = v => H - (v - box()[1][0]) / (box()[1][1] - box()[1][0]) * H;
const ux = p => box()[0][0] + p / W * (box()[0][1] - box()[0][0]), uy = p => box()[1][0] + (H - p) / H * (box()[1][1] - box()[1][0]);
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
function trail(s, i, from, to) {   // the points of one side of a solution, with their x: component i against x, or the phase plane when i is null
  const out = []; if (!s) return out; const F = q => i === null ? [px(q.Y[0]), py(q.Y[1]), q.x] : [px(q.x), py(q.Y[i]), q.x], n = s.n;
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
const unit = (lo, hi, n) => { const raw = (hi - lo) / n, k = 10 ** Math.floor(Math.log10(raw)), m = raw / k; return m < 1.5 ? [k, 5] : m < 3.5 ? [2 * k, 4] : m < 7.5 ? [5 * k, 5] : [10 * k, 5]; };
const ticks = (lo, hi, d) => { const out = []; for (let i = Math.ceil(lo / d); i * d <= hi && out.length < 400; i++) out.push(+(i * d).toPrecision(12)); return out; };
const SANS = 'Inter, system-ui, sans-serif';
function text(s, x, y, color, align = 'left', font = '14px ' + SANS) { ctx.font = font; ctx.textAlign = align; ctx.lineWidth = 4; ctx.strokeStyle = C().paper; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y); }
const dot = (x, y, r, fill, edge, width = 2) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill(); if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = width; ctx.stroke(); } };
const clockX = () => S.x[0] + S.clock * (S.x[1] - S.x[0]);

function slopes() {   // slope field, or the arrows of the phase plane at the time on the clock
  const phase = inPhase(), gap = W < 500 ? 25 : 30, n = model.n, Y = new Float64Array(n), F = new Float64Array(n), t = clockX(), [bx, by] = box(), sx = W / (bx[1] - bx[0]), sy = H / (by[1] - by[0]), L = gap * .33;
  ctx.lineCap = 'round'; ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(${C().slope},.62)`; ctx.beginPath();
  // the marks keep their place on the paper, so they move with it when it is dragged
  const ox = ((-bx[0] * sx) % gap + gap) % gap - gap / 2, oy = ((by[1] * sy) % gap + gap) % gap - gap / 2;
  for (let x = ox; x < W + gap; x += gap) for (let y = oy; y < H + gap; y += gap) {
    let dx, dy; if (phase) { Y[0] = ux(x); Y[1] = uy(y); prob.f(t, Y, F); dx = F[0] * sx; dy = -F[1] * sy; } else { Y[0] = uy(y); prob.f(ux(x), Y, F); dx = sx; dy = -F[0] * sy; }
    const m = Math.hypot(dx, dy); if (!Number.isFinite(m)) continue; if (m < 1e-9 * W) { ctx.moveTo(x + 1.5, y); ctx.arc(x, y, 1.5, 0, 7); continue; }
    dx *= L / m; dy *= L / m; ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy);
    if (phase) { ctx.moveTo(x + dx - .55 * dx - .4 * dy, y + dy - .55 * dy + .4 * dx); ctx.lineTo(x + dx, y + dy); ctx.lineTo(x + dx - .55 * dx + .4 * dy, y + dy - .55 * dy - .4 * dx); }
  }
  ctx.stroke();
}
function paper() {
  const c = C(), [bx, by] = box(); let [dx, mx] = unit(...bx, Math.max(3, W / 100)), [dy, my] = unit(...by, Math.max(3, H / 75)); if (S.sq[view()]) { if (dx > dy) [dy, my] = [dx, mx]; else [dx, mx] = [dy, my]; }   // square boxes
  const rule = (d, e, color) => { ctx.strokeStyle = color; ctx.beginPath(); for (const v of ticks(...bx, d)) { const X = Math.round(px(v)) + .5; ctx.moveTo(X, 0); ctx.lineTo(X, H); } for (const v of ticks(...by, e)) { const Yp = Math.round(py(v)) + .5; ctx.moveTo(0, Yp); ctx.lineTo(W, Yp); } ctx.stroke(); };
  ctx.fillStyle = c.paper; ctx.fillRect(0, 0, W, H); ctx.setLineDash([]); ctx.lineWidth = 1; rule(dx / mx, dy / my, c.minor); rule(dx, dy, c.major);
  ctx.strokeStyle = c.axis; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px(0), 0); ctx.lineTo(px(0), H); ctx.moveTo(0, py(0)); ctx.lineTo(W, py(0)); ctx.stroke();
  return () => {   // the numbers sit by the axes, or at the edge when an axis is out of view
    const Yp = Math.min(H - 8, Math.max(18, py(0) + 18)), X = px(0), inside = X > 44 && X < W - 4, names = `500 italic 20px "STIX Two Text", Georgia, serif`, phase = inPhase();
    for (const v of ticks(...bx, dx)) { const q = px(v); if (v !== 0 && q > 20 && q < W - 40) text(fmt(v), q, Yp, c.ink, 'center'); }
    for (const v of ticks(...by, dy)) { const q = py(v); if (q > (W < 500 || !inside ? 34 : 30) && q < H - 26 && (inside || !model || $('views').hidden || q > 80) && (v !== 0 || !inside)) text(fmt(v), inside ? X - 7 : X >= W - 4 ? W - 64 : 7, q + 5, c.ink, inside ? 'right' : 'left'); }
    if (inside && py(0) > 0 && py(0) < H - 20) text('0', X - 7, Yp, c.ink, 'right');
    if (!model) return; const nx = prime(phase ? model.labels[0] : model.x), a = Math.min(H - 12, Math.max(26, py(0) - 9)), b = Math.min(W - 80, Math.max(10, px(0) + 10)), top = $('views').hidden || b > 215 ? 22 : 72; text(nx, W - 12, a, c.ink, 'right', names);
    if (phase || !model.system) text(prime(model.labels[phase ? 1 : 0]), b, top, c.ink, 'left', names); else text(model.labels.map(prime).join(', '), b, top, c.ink, 'left', names);
  };
}
const handles = () => runs.flatMap(q => inPhase() ? [[px(q.y0[0]), py(q.y0[1]), -1, q]] : (model.system ? [0, 1] : [0]).map(i => [px(q.x0), py(q.y0[i]), i, q]));
function paint() {
  const dpr = Math.min(3, window.devicePixelRatio || 1), c = C(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; const labels = paper(); hits = [];
  const phase = inPhase(), [lo, hi] = S.x; ctx.globalAlpha = stale ? .3 : 1;
  if (model && prob) {
    if (S.field && (phase || (model.order === 1 && !model.system))) slopes();
    if (!phase && eqs && S.field) for (const q of eqs) line([[0, py(q.Y[0])], [W, py(q.Y[0])]], c.mute, 1.2, [2, 5]);
    const comps = phase ? [null] : model.system ? [1, 0] : [0];
    // a solution: solid while its checks agree, dotted after
    for (const { r, sol, x0 } of runs) for (const i of comps) {
      const col = c.curves[r.color], big = r.id === S.sel ? 3.6 : 2.6, a = i === 1 ? .5 : 1; let tip = null;
      [sol.left, sol.right].forEach((s, k) => {
        if (!s) return; const t = sol.trust[k], cut = Number.isFinite(t) ? t : k ? hi : lo, end = k ? hi : lo, p = trail(s, i, x0, cut); ctx.globalAlpha = a * (stale ? .3 : 1); line(p, col, big); hits.push({ id: r.id, i, pts: p, sol });
        if (cut !== end) { const q = trail(s, i, cut, end); line(q, col, 2, [2, 5]); hits.push({ id: r.id, i, pts: q, sol }); }
        if (model.system && !phase) for (const q of p) if (q[0] > 60 && q[0] < W - 70 && q[1] > 30 && q[1] < H - 40) tip = q;
      });
      ctx.globalAlpha = stale ? .3 : 1; if (tip && model.system && !phase) text(prime(model.labels[i]), tip[0] + 5, tip[1] - 8, col, 'left', '500 italic 19px "STIX Two Text", Georgia, serif');
    }
    // where curves end
    if (!phase) runs.forEach(({ r, sol }) => [sol.left, sol.right].forEach(s => {
      if (!s || ['done', 'start', 'steps', 'huge'].includes(s.status.kind) || s.xEnd < lo || s.xEnd > hi) return; const X = px(s.xEnd), Yp = py(s.Y[0]), col = c.curves[r.color];
      if (['blowup', 'slope', 'singular'].includes(s.status.kind)) line([[X, 0], [X, H]], col, 1.4, [6, 6]);
      if (['vertical', 'domain', 'singular', 'jump', 'stick'].includes(s.status.kind) && Yp > -20 && Yp < H + 20) dot(X, Yp, 5, c.paper, col);
      if (r.id === S.sel || runs.length === 1) text(`${model.x} ${place(s.xEnd) === '0' ? '=' : '≈'} ${place(s.xEnd) === '0' ? 0 : fmt(s.xEnd, 4)}`, X + (X > W - 100 ? -8 : 8), H - 34, col, X > W - 100 ? 'right' : 'left', '500 14px ' + SANS);
    }));
    const m = methodRun(); if (m) for (const side of [m.l, m.r]) for (const i of comps) { const p = side.map(q => phase ? [px(q[1]), py(q[2])] : [px(q[0]), py(q[1 + i])]); line(p, c.method, 1.8); if (p.length > 1 && p.length < 400 && (phase || Math.abs(p[1][0] - p[0][0]) > 7)) for (const [x, y] of p) if (y > -9 && y < H + 9 && x > -9 && x < W + 9) dot(x, y, 3.2, c.method); }
    if (!phase) for (const r of forms) { const p = []; let was = null; for (let x = 0; x <= W; x += 1) { const u = ux(x), y = py(r.formula.at(u)); if (was !== null && Number.isFinite(y) && Math.abs(y - was) > 2 * H) p.push(null); p.push(Number.isFinite(y) ? [x, y, u] : null); was = Number.isFinite(y) ? y : null; } line(p, c.curves[r.color], r.id === S.sel ? 3.4 : 2.6, [10, 7]); hits.push({ id: r.id, i: 0, pts: p, own: r.formula }); }
    const named = []; if (phase && eqs) for (const q of eqs) { const X = px(q.Y[0]), Yp = py(q.Y[1]); dot(X, Yp, 5, /^stable/.test(q.kind) ? c.ink : c.paper, c.ink); if (eqs.length > 6) continue; ctx.font = '14px ' + SANS; const s = q.kind === 'centre' ? 'center' : q.kind, w = ctx.measureText(s).width, l = X > W - 130 ? X - 11 - w : X + 11, hit = named.some(b => Math.abs(b[2] - Yp) < 18 && l < b[1] + 6 && l + w > b[0] - 6); if (hit) continue; named.push([l, l + w, Yp]); text(s, l, Yp - 9, c.ink); }
  } else methodRun();
  ctx.globalAlpha = 1; labels(); ctx.globalAlpha = stale ? .3 : 1;
  if (model && runs.length) for (const [x, y, i, q] of handles()) if (x > -12 && x < W + 12) { const col = c.curves[q.r.color]; if (q.r.id === S.sel) { ctx.globalAlpha = .25; dot(x, y, 14, col); ctx.globalAlpha = 1; } dot(x, y, 6.5, i === 1 ? c.paper : col, i === 1 ? col : c.paper); }
  if (phase) { const t = clockX(); for (const { r, sol } of runs) { const v = sol.at(t); if (v) dot(px(v[0]), py(v[1]), 6, c.paper, c.curves[r.color], 3); } $('now').textContent = `${model.x} = ${fmt(+t.toPrecision(3), 3)}`; $('clock').value = Math.round(1000 * S.clock); }
  if (trace) drawTrace(); ctx.globalAlpha = 1;
  cv.setAttribute('aria-label', !model ? 'Graph, with no equation yet' : `${phase ? 'Phase plane' : 'Graph'} of ${model.text.join(' and ')}${runs.length ? `, starting at ${runs.map(q => `${model.x} = ${fmt(q.x0)} with ${model.labels.map((l, j) => `${l} = ${fmt(q.y0[j])}`).join(', ')}`).join('; at ')}` : ', with no start yet'}`);
}
function traced() {   // the point being read: [x on screen, y on screen, words]
  const q = runs.find(p => p.r.id === trace.id), own = forms.find(r => r.id === trace.id), { i, t } = trace, n = v => fmt(Math.abs(v) < 1e-12 ? 0 : v, 5);
  if (own) { const v = own.formula.at(t); return Number.isFinite(v) && !inPhase() ? [px(t), py(v), `(${n(t)}, ${n(v)})`, own.color] : null; }
  const v = q?.sol.at(t); if (!v || (i === null) !== inPhase()) return null; const bad = t < q.sol.trust[0] || t > q.sol.trust[1] ? ' not reliable' : '';
  return i === null ? [px(v[0]), py(v[1]), `${model.x} = ${n(t)}: (${n(v[0])}, ${n(v[1])})${bad}`, q.r.color] : [px(t), py(v[i]), `(${n(t)}, ${n(v[i])})${bad}`, q.r.color];
}
function drawTrace() {
  const p = traced(); if (!p) return; const [x, y, s, k] = p, c = C(); if (x < -5 || x > W + 5 || y < -5 || y > H + 5) return; dot(x, y, 6, c.curves[k], c.paper); ctx.font = '500 15px ' + SANS;
  const w = ctx.measureText(s).width + 18, X = Math.max(6, Math.min(W - w - 6, x + 12 + w > W - 60 ? x - w - 12 : x + 12)), Yp = y < 50 ? y + 14 : y - 40; ctx.fillStyle = c.paper; ctx.strokeStyle = c.major; ctx.lineWidth = 1; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(X, Yp, w, 28, 5); else ctx.rect(X, Yp, w, 28); ctx.fill(); ctx.stroke(); ctx.fillStyle = c.ink; ctx.textAlign = 'left'; ctx.fillText(s, X + 9, Yp + 19);
}

// ---------- windows ----------
// Both axes get the same scale wherever that leaves a usable picture, so that a circle looks like one and a slope of 1 rises at 45 degrees.
const view = () => inPhase() ? 'phase' : 'graph';
function autoscale(limit = inPhase() ? 3 : 2) { const b = box(), s = [W / (b[0][1] - b[0][0]), H / (b[1][1] - b[1][0])], k = Math.min(...s); S.sq[view()] = Math.max(...s) <= limit * k; if (S.sq[view()]) b.forEach((r, i) => { const c = (r[0] + r[1]) / 2, d = [W, H][i] / k / 2; r[0] = c - d; r[1] = c + d; }); }
function holdScale() { for (const [k, x, y] of [['graph', S.x, S.w], ['phase', ...S.ph]]) if (S.sq[k]) { const c = (y[0] + y[1]) / 2, d = (x[1] - x[0]) * H / W / 2; y[0] = c - d; y[1] = c + d; } }   // when the graph changes shape
const settled = () => $('graph').classList.remove('moved'), movedAway = () => $('graph').classList.add('moved');
function fit() {   // show the curves, without letting a runaway one squash the rest
  if (!model || !prob) return; const phase = inPhase(), st = S.rows.filter(r => r.on && r.start && !r.err).map(r => r.start); if (!st.length) return;
  const one = (v, y0, ends) => { v = v.concat(y0).sort((a, b) => a - b); let lo = v[0], hi = v[v.length - 1]; if (ends) { const c = Math.ceil(v.length * .12); lo = Math.min(y0, v[Math.min(c, v.length - 1)]); hi = Math.max(y0, v[Math.max(0, v.length - 1 - c)]); } const cap = 12 * Math.max(1, Math.abs(y0)); return [Math.max(lo, y0 - cap), Math.min(hi, y0 + cap)]; };
  if (!phase) { const a = Math.min(...st.map(q => q.x)), b = Math.max(...st.map(q => q.x)); if (a < S.x[0] || b > S.x[1]) { const d = S.x[1] - S.x[0]; S.x = b - a < .8 * d ? [tidy(a - .1 * d, d / 100), tidy(a + .9 * d, d / 100)] : [tidy(a - .1 * (b - a), (b - a) / 100), tidy(b + .3 * (b - a), (b - a) / 100)]; } }
  const spans = Array.from({ length: model.n }, () => []);
  for (const q of st) { const s = NUM.solve(prob, q.x, q.Y, S.x[0], S.x[1], { check: false, maxSteps: 8000, maxStiff: 4000 }), all = spans.map(() => []); for (let i = 0; i <= 500; i++) { const v = s.at(S.x[0] + (S.x[1] - S.x[0]) * i / 500); if (v) v.forEach((u, j) => { if (Number.isFinite(u)) all[j].push(u); }); } const ends = [s.left, s.right].some(p => p && ['blowup', 'slope'].includes(p.status.kind)); all.forEach((v, j) => spans[j].push(one(v, q.Y[j], ends))); }
  const join = list => { let lo = Math.min(...list.map(q => q[0])), hi = Math.max(...list.map(q => q[1])); if (!(hi - lo > 1e-9 * Math.max(1, Math.abs(hi)))) { const c = Math.max(1, Math.abs(hi)); lo -= c; hi += c; } const m = .14 * (hi - lo); return [tidy(lo - m, (hi - lo) / 100), tidy(hi + m, (hi - lo) / 100)]; };
  if (phase) { S.ph = [join(spans[0]), join(spans[1])]; if (H < 450) { const d = S.ph[1][1] - S.ph[1][0]; S.ph[1][0] -= .24 * d; S.ph[1][1] += .1 * d; } } else S.w = join(model.system ? spans.flat() : spans[0]);   // on a phone the clock covers the bottom of the phase plane
  autoscale();
}
function zoom(k, cx = W / 2, cy = H / 2) {
  const b = box(), ok = b.every(r => { const d = (r[1] - r[0]) * k; return d > 1e-6 * Math.max(1e-3, Math.abs(r[0])) && d < 1e6; }); if (!ok) return; movedAway();
  [[b[0], cx / W], [b[1], 1 - cy / H]].forEach(([r, f]) => { const c = r[0] + f * (r[1] - r[0]), d = (r[1] - r[0]) * k; r[0] = c - f * d; r[1] = r[0] + d; }); solve();
}
const pan = (dx, dy) => { movedAway(); const [bx, by] = box(), mx = dx / W * (bx[1] - bx[0]), my = dy / H * (by[1] - by[0]); bx[0] -= mx; bx[1] -= mx; by[0] += my; by[1] += my; solve(); };
let winKey = '';
function showWindow() {
  $('square').checked = !!S.sq[view()];
  const phase = inPhase(), names = phase ? [model.labels[0], model.labels[1], model.x] : [model?.x || 'x', model ? model.system ? 'values' : model.labels[0] : 'y'], get = i => [...box(), S.x][i], key = names.join();
  if (key !== winKey) { winKey = key; $('win').replaceChildren(...names.map((n, i) => { const d = document.createElement('div'), mk = j => { const e = document.createElement('input'); Object.assign(e, { type: 'text', id: `w${i}${j}`, autocomplete: 'off' }); e.setAttribute('aria-label', `${n} ${j ? 'to' : 'from'}`); e.addEventListener('input', () => { let v; try { v = M.number(e.value); } catch (_) { v = NaN; } const r = get(i), good = Number.isFinite(v) && (j ? v > r[0] : v < r[1]); e.classList.toggle('bad', !good); if (good) { r[j] = v; if (i < 2 || !inPhase()) S.sq[view()] = false; solve(); } }); return e; }, s = document.createElement('span'); s.textContent = n === 'values' ? 'values' : `≤ ${prime(n)} ≤`; d.append(mk(0), s, mk(1)); return d; })); }
  names.forEach((_, i) => { const r = get(i); [0, 1].forEach(j => { const e = $(`w${i}${j}`); if (e && e !== document.activeElement) { e.value = plain(tidy(r[j], (r[1] - r[0]) / 1000)); e.classList.remove('bad'); } }); });
}

// ---------- touching the graph ----------
const down = new Map(); let grab = null, moved = 0, pinch = 0, only = false;
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function nearest(p, reach, id) {   // the closest point on a curve: { hit, t, d }
  let best = null; for (const h of hits) { if (id !== undefined && h.id !== id) continue; for (let k = 1; k < h.pts.length; k++) { const a = h.pts[k - 1], b = h.pts[k]; if (!a || !b) continue; if (id === undefined && (Math.min(a[0], b[0]) > p[0] + reach || Math.max(a[0], b[0]) < p[0] - reach)) continue; const vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy, u = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L)) : 0, d = Math.hypot(a[0] + u * vx - p[0], a[1] + u * vy - p[1]); if (d < reach && (!best || d < best.d - .01)) best = { h, d, t: a[2] + u * (b[2] - a[2]) }; } } return best;
}
const slideTrace = p => { if (trace.i === null) { const q = nearest(p, 1e9, trace.id); if (q) trace.t = q.t; } else { const s = runs.find(q => q.r.id === trace.id)?.sol; let t = ux(Math.max(0, Math.min(W, p[0]))); if (s) t = Math.max(s.left ? s.left.xEnd : s.x0, Math.min(s.right ? s.right.xEnd : s.x0, t)); trace.t = tidy(t, (S.x[1] - S.x[0]) / W); } next(paint); };
function dragStart(p, i, r) {
  const [bx, by] = box(), ax = tidy(ux(p[0]), (bx[1] - bx[0]) / W), ay = tidy(uy(p[1]), (by[1] - by[0]) / H), q = r.start, Y = q.Y.slice(); let x = q.x;
  if (i === -1) { Y[0] = ax; Y[1] = ay; } else { if (!model.system) x = ax; Y[i] = ay; } r.text = startText(x, Y); refresh();
}
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId); } catch (_) { /* the pointer is already gone */ } const p = at(e), touch = e.pointerType !== 'mouse'; down.set(e.pointerId, p); e.preventDefault();
  only = touch && document.activeElement?.matches?.('input[type=text]'); if (document.activeElement !== cv) document.activeElement?.blur?.(); if (only) keypad(false); if (POPS.some(q => !$(q[1]).hidden)) { only = true; pops(); }
  if (down.size === 1) {
    moved = 0; const h = model && !stale && handles().filter(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < (touch ? 24 : 13)).sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1]))[0]; grab = null;
    if (h) { grab = { i: h[2], id: h[3].r.id }; select(h[3].r.id); trace = null; next(paint); } else { const q = stale ? null : nearest(p, touch ? 18 : 10); if (q) { grab = { trace: true }; trace = { id: q.h.id, i: q.h.i, t: q.t }; select(q.h.id); if (q.h.i !== null) slideTrace([p[0], p[1]]); next(paint); } else if (trace) { trace = null; only = true; next(paint); } }
  } else { grab = null; moved = 99; const [a, b] = [...down.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
});
cv.addEventListener('pointermove', e => {
  const p = at(e); if (!down.has(e.pointerId)) { if (model && e.pointerType === 'mouse') cv.style.cursor = handles().some(h => Math.hypot(h[0] - p[0], h[1] - p[1]) < 13) ? 'grab' : nearest(p, 10) ? 'pointer' : 'default'; return; }
  const q = down.get(e.pointerId), d = [p[0] - q[0], p[1] - q[1]];
  if (down.size === 1) {
    moved += Math.hypot(...d); if (grab?.trace) { down.set(e.pointerId, p); slideTrace(p); return; } if (moved < 6) { down.set(e.pointerId, p); return; } down.set(e.pointerId, p); dragging = true;
    if (grab) { const r = row(grab.id); if (r?.start) dragStart(p, grab.i, r); return; } cv.style.cursor = 'grabbing'; pan(...d);
  } else { const [a0, b0] = [...down.values()], m0 = [(a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2]; down.set(e.pointerId, p); dragging = true; const [a, b] = [...down.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]), m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pan(m1[0] - m0[0], m1[1] - m0[1]); if (pinch > 10 && now > 10) zoom(pinch / now, ...m1); pinch = now; }
});
function up(e) {
  if (!down.has(e.pointerId)) return; const p = down.get(e.pointerId); down.delete(e.pointerId); const was = dragging; if (!down.size) dragging = false; else moved = 99; cv.style.cursor = 'default';
  if (e.type === 'pointerup' && moved < 6 && !down.size && !grab && !only) startAt(p); else if (was && !dragging) { if (grab && !grab.trace) changed(); else solve(); }
}
function startAt(p) {   // a tap on empty paper starts a curve there
  if (!model || stale || (model.system && !inPhase()) || runs.length >= 30) return; const [bx, by] = box(), ax = tidy(ux(p[0]), (bx[1] - bx[0]) / W), ay = tidy(uy(p[1]), (by[1] - by[0]) / H), Y = new Array(model.n).fill(0); let x = ax;
  if (inPhase()) { Y[0] = ax; Y[1] = ay; x = runs[0]?.x0 ?? (S.x[0] <= 0 && S.x[1] >= 0 ? 0 : S.x[0]); } else Y[0] = ay;
  const starts = S.rows.filter(r => r.kind === 'start'), eqRow = S.rows.filter(r => r.kind === 'eq'), spare = S.rows.find(r => r.kind === 'empty'); let r = spare; if (r) r.text = startText(x, Y); else r = insert(make(startText(x, Y)), starts[starts.length - 1] || eqRow[eqRow.length - 1]); changed(); select(r.id);
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); dragging = true; clearTimeout(cv.rest); cv.rest = setTimeout(() => { if (!down.size) dragging = false; solve(); }, 180); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 20 : 1))) * .004), ...at(e)); }, { passive: false });
cv.addEventListener('keydown', e => {
  const d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (d && trace && d[0]) { e.preventDefault(); const q = runs.find(p => p.r.id === trace.id)?.sol; let t = trace.t - d[0] * (S.x[1] - S.x[0]) / 200; if (q) t = Math.max(q.left ? q.left.xEnd : q.x0, Math.min(q.right ? q.right.xEnd : q.x0, t)); trace.t = tidy(t, (S.x[1] - S.x[0]) / 1000); next(paint); } else if (d) { e.preventDefault(); pan(d[0] * W * .08, d[1] * H * .08); }
  if (e.key === '+' || e.key === '=') zoom(1 / 1.25); if (e.key === '-') zoom(1.25); if (e.key === 'Escape' && trace) { trace = null; paint(); }
});

// ---------- controls ----------
const press = (id, f) => $(id).addEventListener('click', f), choose = (id, key, v) => $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset[key] === v));
press('add', () => { const last = S.rows[S.rows.length - 1], r = last && !last.text ? last : insert(make('')); changed(); select(r.id, true); });
press('undo', () => go(-1)); press('redo', () => go(1));
addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { e.preventDefault(); flush(); go(k === 'y' || e.shiftKey ? 1 : -1); } });
press('zin', () => zoom(1 / 1.5)); press('zout', () => zoom(1.5)); press('fit', () => { fit(); settled(); solve(); });
const POPS = [['wrench', 'settings'], ['help', 'about'], ['plus', 'adds'], ['presets', 'sheet']]; function pops(id) { for (const [b, q] of POPS) { const was = !$(q).hidden, open = q === id && !was; if (q === 'sheet' && open !== was) onSheet(open); $(q).hidden = !open; $(b).setAttribute('aria-expanded', open); } }
press('wrench', () => pops('settings')); press('help', () => pops('about')); press('plus', () => pops('adds')); addEventListener('keydown', e => { if (e.key === 'Escape') pops(); });
$('list').addEventListener('pointerdown', e => { pops(); if (e.target === $('list')) { document.activeElement?.blur?.(); select(0); if (TOUCH) keypad(false); } });
$('adds').addEventListener('click', e => {
  const k = e.target.closest('button')?.dataset.add; if (!k) return; if (k === 'system') return openSheet('system'); pops(); const at = row(S.sel), dep = model?.deps[0] || 'y', free = ['a', 'b', 'c', 'k', 'm', 'q', 'A', 'B', 'C'].find(q => !(q in params) && !model?.deps.includes(q) && q !== model?.x) || 'a';
  const text = { eq: `${dep}' = `, start: model ? startText(0, model.labels.map((_, j) => j && !model.system ? 0 : 1)) : 'y(0) = 1', constant: `${free} = 2`, formula: `${dep} = ` }[k], spare = at && !at.text ? at : S.rows.find(r => !r.text); let r = spare; if (r) r.text = text; else r = insert(make(text), at); changed(); select(r.id, true);
});
const editing = on => { app.classList.toggle('edit', on); $('wipe').hidden = $('done').hidden = !on; $('gear').setAttribute('aria-pressed', on); }; press('gear', () => { pops(); editing(true); }); press('done', () => editing(false));
press('wipe', () => { stopSlide(); S.rows = [make('')]; S.sel = 0; trace = null; editing(false); changed(); select(S.rows[0].id, true); });
const folded = on => { app.classList.toggle('folded', on); $('unfold').hidden = !on; pops(); }; press('fold', () => { document.activeElement?.blur?.(); folded(true); }); press('unfold', () => folded(false));
press('fit2', () => { fit(); solve(); pops(); });
$('views').addEventListener('click', e => { const v = e.target.dataset?.view; if (!v || v === S.view) return; S.view = v; trace = null; moveIntoView(); if (S.sq[v] === null) autoscale(); solve(); commit(); });
$('square').addEventListener('change', () => { if ($('square').checked) autoscale(Infinity); else S.sq[view()] = false; solve(); });
$('field').addEventListener('change', () => { S.field = $('field').checked; paint(); });
$('dark').addEventListener('change', () => { root.classList.toggle('dark', $('dark').checked); try { localStorage.setItem('ode-dark', $('dark').checked ? '1' : ''); } catch (_) { /* not kept then */ } showRows(); paint(); });
$('methods').addEventListener('click', e => { const m = e.target.dataset?.m; if (m === undefined) return; S.method = m; choose('methods', 'm', m); $('steprow').hidden = !m; paint(); });
$('step').addEventListener('input', () => { S.step = +$('step').value; next(paint); });
function stopClock() { playing = 0; $('playicon').setAttribute('d', PLAY); $('play').setAttribute('aria-label', 'Play'); }
$('clock').addEventListener('input', () => { stopClock(); S.clock = $('clock').value / 1000; next(paint); });
press('play', () => {
  if (playing) return stopClock(); stopSlide(); const id = playing = Math.random(); let was = 0; $('playicon').setAttribute('d', PAUSE); $('play').setAttribute('aria-label', 'Pause'); if (S.clock > .995) S.clock = 0;
  const run = now => { if (playing !== id || !inPhase()) return stopClock(); if (was) S.clock = Math.min(1, S.clock + Math.min(100, now - was) / 14000); was = now; paint(); if (S.clock >= 1) stopClock(); else requestAnimationFrame(run); }; requestAnimationFrame(run);
});
function example(a, b) {
  const q = EX[a][1][b][1], c = v => JSON.parse(JSON.stringify(v)), labels = q.eq.length > 1 ? q.eq.map(s => s.split("'")[0]) : (l => q.y[0].map((_, j) => l + "'".repeat(j)))(/([A-Za-z]+)'/.exec(q.eq[0])[1]); stopSlide(); stopClock(); trace = null; S.rows = []; S.sel = 0;
  let k = 0; const put = (t, col) => { S.rows.push({ id: ids++, text: t, on: true, color: col % 8 }); }; q.eq.forEach(t => put(t, 7)); q.y.forEach(Y => put(labels.map((l, j) => `${l}(${q.at || 0}) = ${plain(Y[j])}`).join(', '), k++)); if (q.own) put(q.own, 1); Object.entries(q.p || {}).forEach(([n, v]) => put(`${n} = ${v}`, 6));
  builtFrom = ''; model = null; read(); S.x = c(q.x); S.w = c(q.w); S.ph = c(q.ph || [[-3, 3], [-3, 3]]); S.view = q.view || 'graph'; S.clock = .7; S.sq = { graph: null, phase: null }; autoscale(); settled(); showRows(); solve(); commit(); $('list').scrollTop = 0;
}
// ---------- the pop-up with the presets and the form for a system ----------
let padBefore = false;
function onSheet(open) {   // on a phone the pop-up takes the keypad's place, until a box of the form needs it
  if (open) { padBefore = !$('keypad').hidden; if (SMALL()) keypad(false); if (!$('ready').firstChild) for (const [a, [group, list]] of EX.entries()) { const h = document.createElement('h2'), g = document.createElement('div'); h.textContent = group; g.className = 'grid'; list.forEach(([name, q], b) => { const c = document.createElement('button'); c.type = 'button'; if (q.eq.some(e => e.length > 22)) c.className = 'long'; c.innerHTML = `${esc(name)}${q.eq.map(e => `<span>${M.sides(e)}</span>`).join('')}`; c.onclick = () => { pops(); example(a, b); }; g.append(c); }); $('ready').append(h, g); } }
  else if (SMALL()) keypad(padBefore);
}
function tab(k) { choose('tabs', 'tab', k); $('ready').hidden = k !== 'ready'; $('system').hidden = k !== 'system'; $('sheet').scrollTop = 0; if (k === 'system') checkSystem(); else if (SMALL()) keypad(false); }
const openSheet = k => { if ($('sheet').hidden) pops('sheet'); tab(k); };
press('presets', () => { if ($('sheet').hidden) openSheet('ready'); else pops(); }); press('shut', () => pops()); $('tabs').addEventListener('click', e => { const k = e.target.dataset?.tab; if (k) tab(k); });
const BOXES = ['sx', 'sy', 'sx0', 'sy0'].map($), FILL = [['Rotation', 'y', '-x', '1', '0'], ['Linear', 'a x + b y', 'c x + d y', '1', '0'], ['Predator and prey', 'a x - b x y', 'c x y - d y', '2', '1'], ['Pendulum', 'y', '-sin x - b y', '2', '0']];
FILL.forEach(([name, ...v]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => { BOXES.forEach((q, i) => { q.value = v[i]; }); checkSystem(); }; $('fill').append(b); });
function checkSystem() {   // says what the form makes, or what is wrong with it. Gives the lines for the list, or null
  const [f, g, x0, y0] = BOXES.map(q => q.value.trim()), say = (s, bad) => { $('syssay').textContent = s; $('syssay').className = bad ? 'err' : ''; }; BOXES.forEach(q => q.classList.remove('bad'));
  const wrong = (i, s) => { BOXES[i].classList.add('bad'); say(s, true); return null; }; if (!f || !g) return wrong(f ? 1 : 0, `Type what ${f ? 'y' : 'x'}' equals.`);
  const eq = [`x' = ${f}`, `y' = ${g}`]; let m; try { m = M.build(eq); } catch (e) { if (!(e instanceof M.MathError)) throw e; return wrong(e.which || 0, e.message); }
  for (const [i, s] of [[2, x0], [3, y0]]) try { M.number(s); } catch (e) { return wrong(i, 'A start needs a number.'); }
  say(m.params.length ? `${m.params.map(prime).join(', ')} ${m.params.length > 1 ? 'get sliders' : 'gets a slider'}.` : ''); return { m, lines: [...eq, `x(0) = ${x0}, y(0) = ${y0}`] };
}
BOXES.forEach((q, i) => { q.inputMode = TOUCH ? 'none' : 'text'; q.addEventListener('input', checkSystem); q.addEventListener('focus', () => { if (TOUCH) keypad(true); requestAnimationFrame(() => q.scrollIntoView?.({ block: 'nearest' })); }); q.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); if (BOXES[i + 1]) BOXES[i + 1].select(), BOXES[i + 1].focus(); else graphSystem(); }); });
$('system').addEventListener('submit', e => { e.preventDefault(); graphSystem(); });
function graphSystem() {
  const q = checkSystem(); if (!q) return; document.activeElement?.blur?.(); stopSlide(); stopClock(); trace = null; const was = params, col = [7, 7, 0]; pops();
  // letters that already have a value keep it. In a linear system the signs are chosen so that it does not run away
  S.rows = q.lines.map((t, i) => ({ id: ids++, text: t, on: true, color: col[i] })); q.m.params.forEach(n => S.rows.push({ id: ids++, text: `${n} = ${plain(was[n] ?? ({ a: -.5, b: 1, c: -1, d: -.5 }[q.lines[0] === "x' = a x + b y" ? n : ''] ?? 1))}`, on: true, color: 6 }));
  S.sel = 0; builtFrom = ''; model = null; read(); S.view = 'phase'; S.x = [0, 15]; S.clock = .7; S.w = [-5, 5]; S.sq = { graph: null, phase: null }; prob = model.make(params); fit(); settled(); showRows(); solve(); commit(); $('list').scrollTop = 0;
}

// ---------- the keypad ----------
/* a key: [label, what it types, how far the caret then steps back] or [label, name of an action]. Colors: g gray, t text, go blue */
const I = d => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`, DEL = I('M8 6h12v12H8l-5-6zM12 9.5l5 5M17 9.5l-5 5'), RET = I('M20 7v6H5M9 9l-4 4 4 4'), LEFT = I('M20 12H4M9 7l-5 5 5 5'), RIGHT = I('M4 12h16M15 7l5 5-5 5'), v = s => `<i>${s}</i>`;
const num = n => [n, n, 0, 'g'], KEYS = [
  [v('x'), 'x'], [v('y'), 'y'], [`<span>${v('a')}<sup>2</sup></span>`, '^2', 0, '', 'squared'], [`<span>${v('a')}<sup>${v('b')}</sup></span>`, '^', 0, '', 'to the power'], 0, num('7'), num('8'), num('9'), ['÷', '/', 0, '', 'divide'], 0, ['funcs', '@funcs', 0, 'g t c2', 'Functions and Greek letters'],
  ['(', '('], [')', ')'], [`<span>${v('a')}′</span>`, "'", 0, '', 'prime, first derivative'], [`<span>${v('a')}″</span>`, "''", 0, '', 'double prime, second derivative'], 0, num('4'), num('5'), num('6'), ['×', '*', 0, '', 'times'], 0, [LEFT, '@left', 0, 'g', 'Move left'], [RIGHT, '@right', 0, 'g', 'Move right'],
  [`<span>|${v('a')}|</span>`, '||', 1, '', 'absolute value'], [',', ', ', 0, '', 'comma'], [v('t'), 't'], [`<span>${v('e')}<sup>${v('a')}</sup></span>`, 'e^()', 1, '', 'e to the power'], 0, num('1'), num('2'), num('3'), ['−', '-', 0, '', 'minus'], 0, [DEL, '@del', 0, 'g c2', 'Delete'],
  ['ABC', '@abc', 0, 'g t', 'Letters'], [v('θ'), 'θ', 0, '', 'theta'], ['√', 'sqrt()', 1, '', 'square root'], ['π', 'pi', 0, '', 'pi'], 0, num('0'), ['.', '.', 0, 'g', 'point'], ['=', '=', 0, '', 'equals'], ['+', '+', 0, '', 'plus'], 0, [RET, '@enter', 0, 'go c2', 'Enter']];
const FUNCS = ['sin', 'cos', 'tan', 'ln', 'abs', 'asin', 'acos', 'atan', 'exp', 'sign', 'sinh', 'cosh', 'tanh', 'min', 'max', 'sec', 'csc', 'cot', 'cbrt', 'step'].map(f => [f, f + '()', 1, 't', f]).concat([...'αβγδλμφψωρ'].map(g => [v(g), g]));
const ABC = [[...'qwertyuiop'], [...'asdfghjkl'], ['@shift', ...'zxcvbnm', '@del'], ['@math', ',', ' ', "'", '=', '@enter']];
let caps = false, hold = 0;
function keyButton([label, put, back = 0, cls = '', name = put]) { const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.className = cls; b.innerHTML = label; b.dataset.put = put; b.dataset.back = back; b.setAttribute('aria-label', name.replace(/^@/, '')); return b; }
function drawPad(page) {
  const box = $('keypad'), d = document.createElement('div'); d.className = page; d.dataset.page = page;
  if (page === 'math') { d.append(...KEYS.map(k => k ? keyButton(k) : document.createElement('span'))); const f = document.createElement('div'); f.className = 'funcs'; f.hidden = true; f.append(...FUNCS.map(keyButton)); box.replaceChildren(d, f); return; }
  const said = { '@shift': [I('M12 4l8 8h-4v7H8v-7H4z'), 'g w', 'Capital letters'], '@del': [DEL, 'g w', 'Delete'], '@math': ['123', 'g t w', 'Numbers and math'], '@enter': [RET, 'go w', 'Enter'], ' ': ['space', 't w', 'space'], ',': [',', '', 'comma'], "'": ['′', '', 'prime'], '=': ['=', '', 'equals'] };
  d.append(...ABC.map(r => { const q = document.createElement('div'); q.append(...r.map(k => said[k] ? keyButton([said[k][0], k === ',' ? ', ' : k, 0, said[k][1] + (k === '@shift' && caps ? ' lit' : ''), said[k][2]]) : keyButton([v(caps ? k.toUpperCase() : k), caps ? k.toUpperCase() : k]))); return q; })); box.replaceChildren(d);
}
function keypad(open) { if (open === !$('keypad').hidden) return; if (open && !$('keypad').firstChild) drawPad('math'); $('keypad').hidden = !open; app.classList.toggle('pad', open); $('padon').setAttribute('aria-expanded', open); if (open) requestAnimationFrame(() => els.get(S.sel)?.el.scrollIntoView?.({ block: 'nearest' })); }
function pressKey(put, back) {
  if (put === '@funcs') { const f = $('keypad').querySelector('.funcs'); f.hidden = !f.hidden; return; } if (put === '@abc') { caps = false; return drawPad('abc'); } if (put === '@math') return drawPad('math'); if (put === '@shift') { caps = !caps; return drawPad('abc'); }
  let t = document.activeElement?.classList?.contains('mathin') ? document.activeElement : null; if (!t && !$('sheet').hidden) return;
  if (!t) { if (!row(S.sel)) S.sel = S.rows[S.rows.length - 1].id; t = els.get(S.sel).line; if (document.activeElement !== t) select(S.sel, true); }
  const a = t.selectionStart, z = t.selectionEnd, say = () => t.dispatchEvent(new Event('input', { bubbles: true })), key = k => t.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  if (put === '@left' || put === '@right') { const q = Math.max(0, Math.min(t.value.length, put === '@left' ? (a < z ? a : a - 1) : (a < z ? z : z + 1))); t.setSelectionRange(q, q); return; }
  if (put === '@enter') return key('Enter');
  if (put === '@del') {
    if (!t.value) return key('Backspace'); if (a < z) { t.setRangeText('', a, z, 'end'); return say(); } if (!a) return;
    // a function goes whole, with the bracket that closes it
    const word = /(?:[a-z]{2,}|e\^)\($/.exec(t.value.slice(0, a))?.[0]; let s = t.value, from = a - (word?.length || 1), k = a;
    if (word) { let d = 1; while (k < s.length && (d += s[k] === '(' ? 1 : s[k] === ')' ? -1 : 0)) k++; if (k < s.length) s = s.slice(0, k) + s.slice(k + 1); } else if (s.slice(a - 1, a + 1) === '||') s = s.slice(0, a) + s.slice(a + 1);
    t.value = s.slice(0, from) + s.slice(a); t.setSelectionRange(from, from); return say();
  }
  const chosen = back && a < z ? t.value.slice(a, z) : ''; t.setRangeText(chosen ? put.slice(0, -back) + chosen + put.slice(-back) : put, a, z, 'end'); if (back && !chosen) t.setSelectionRange(a + put.length - back, a + put.length - back); say(); const f = $('keypad').querySelector('.funcs'); if (f) f.hidden = true; if (caps) { caps = false; drawPad('abc'); }
}
// the press must not take the caret away from the line; holding delete or an arrow repeats it
$('keypad').addEventListener('pointerdown', e => { e.preventDefault(); const k = e.target.closest('button')?.dataset.put; clearTimeout(hold); if (['@del', '@left', '@right'].includes(k)) { const again = () => { pressKey(k, 0); hold = setTimeout(again, 70); }; hold = setTimeout(again, 450); } });
$('keypad').addEventListener('mousedown', e => e.preventDefault()); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) $('keypad').addEventListener(k, () => clearTimeout(hold));
$('keypad').addEventListener('click', e => { const b = e.target.closest('button'); if (b) pressKey(b.dataset.put, +b.dataset.back); });
press('padon', () => keypad($('keypad').hidden));

function size() { const c = cv.parentNode, w = c.clientWidth, h = c.clientHeight, d = Math.min(3, window.devicePixelRatio || 1); if (!w || !h) return; W = w; H = h; cv.width = Math.round(w * d); cv.height = Math.round(h * d); if (S.sq.graph || S.sq.phase) { holdScale(); solve(); } paint(); }
// a phone keyboard covers the page without resizing it, so the page follows the part that is still visible
const vv = window.visualViewport; function follow() { const h = vv.height, typing = h < innerHeight - 120 && vv.scale < 1.05; app.style.height = typing ? h + 'px' : ''; app.classList.toggle('tight', (typing ? h : innerHeight) < 520 && innerWidth < innerHeight); if (typing) { scrollTo(0, 0); els.get(S.sel)?.el.scrollIntoView?.({ block: 'nearest' }); } }
vv?.addEventListener('resize', follow);
let dark = false; try { dark = !!localStorage.getItem('ode-dark'); } catch (_) { /* no storage here */ } $('dark').checked = dark; root.classList.toggle('dark', dark);
new ResizeObserver(size).observe(cv.parentNode); size(); document.fonts?.ready.then(() => paint());
// keep what was typed when the preview page is updated while it is open; on an ordinary site there is no window.claude
if (window.claude) Object.assign($('home'), { href: 'https://jshtey.github.io/Math-Phys_Simulations/', target: '_blank' });   // the preview has no front page beside it, so it opens the real one
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ rows: JSON.parse(pack()), sel: 0, view: S.view, x: S.x, w: S.w, ph: S.ph, sq: S.sq }));
const begin = d => { if (d?.rows?.length) { Object.assign(S, d); ids = 1 + Math.max(...S.rows.map(r => r.id)); const v = S.view; read(); S.view = v; showRows(); solve(); commit(); } else { example(0, 0); } if (SMALL()) { select(S.rows[0].id); keypad(true); } };
hot?.ready ? hot.ready(begin) : begin();
}
