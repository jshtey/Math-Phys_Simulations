/* Reads typed differential equations. No page code, and nothing typed is ever run as JavaScript:
   text -> tokens -> tree -> small functions that walk the tree. Global ODEMath, or require() in Node. */
(function (root) {
'use strict';
class MathError extends Error {}
const fail = m => { throw new MathError(m); };

// ---------- names ----------
const FN = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x), cot: x => 1 / Math.tan(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  exp: Math.exp, ln: x => x > 0 ? Math.log(x) : NaN, log10: x => x > 0 ? Math.log10(x) : NaN,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, sign: Math.sign, step: x => x < 0 ? 0 : 1, floor: Math.floor,
  min: Math.min, max: Math.max,
};
// only made by diff(), never typed: the slope of whichever of the first two is larger or smaller, and no value where they tie
const INNER = { upper: (a, b, c, d) => a > b ? c : b > a ? d : c === d ? c : NaN, lower: (a, b, c, d) => a < b ? c : b < a ? d : c === d ? c : NaN };
const ALIAS = { arcsin: 'asin', arccos: 'acos', arctan: 'atan', log: 'ln', sgn: 'sign', heaviside: 'step' };
const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Omega: 'Ω', Gamma: 'Γ', Delta: 'Δ', Phi: 'Φ', Psi: 'Ψ' };
const WORDS = [...Object.keys(FN), ...Object.keys(ALIAS), ...Object.keys(GREEK), 'pi'].sort((a, b) => b.length - a.length);
const LETTER = /[A-Za-zα-ωΑ-Ωϕϑϵ]/;
const SAME = { 'ϕ': 'φ', 'ϑ': 'θ', 'ϵ': 'ε', '−': '-', '–': '-', '—': '-', '·': '*', '×': '*', '⋅': '*', '∗': '*', '÷': '/', '⁄': '/', '’': "'", '‘': "'", '′': "'", '`': "'", '´': "'", '"': "''", '”': "''", '“': "''", '″': "''", '‴': "'''", '√': ' sqrt ', '[': '(', ']': ')', '{': '(', '}': ')', '\u00a0': ' ', '\u2009': ' ' };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const clean = s => String(s).replace(/[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => '^(' + [...m].map(c => c === '⁻' ? '-' : SUP.indexOf(c)).join('') + ')')
  .replace(/_\{([A-Za-z0-9]+)\}/g, '_$1').replace(/\*\*/g, '^').replace(/./gsu, c => SAME[c] ?? c);

// ---------- tokens ----------
function letterAt(s, i) {   // one symbol starting at i: a Greek name, a Greek letter or a single Latin letter, with an optional _subscript
  if (!LETTER.test(s[i] || '')) return null;
  const g = Object.keys(GREEK).sort((a, b) => b.length - a.length).find(w => s.startsWith(w, i));
  let name = g ? GREEK[g] : s[i], j = i + (g ? g.length : 1);
  const sub = /^_([A-Za-z0-9]+)/.exec(s.slice(j));
  if (sub) { name += '_' + sub[1]; j += sub[0].length; }
  return { name, end: j };
}
function leibniz(s, i) {    // dy/dx, d^2y/dx^2
  const m = /^d\s*(?:\^\s*\(?\s*(\d+)\s*\)?\s*)?/.exec(s.slice(i));
  if (!m) return null;
  let p = i + m[0].length; const a = letterAt(s, p); if (!a) return null;
  const mid = /^\s*\/\s*d\s*/.exec(s.slice(a.end)); if (!mid) return null;
  p = a.end + mid[0].length; const b = letterAt(s, p); if (!b) return null;
  p = b.end; const n = m[1] ? +m[1] : 1;
  const tail = /^\s*\^\s*\(?\s*(\d+)\s*\)?/.exec(s.slice(p));
  if (n > 1) { if (!tail || +tail[1] !== n) fail(`The two powers in d^${n}${a.name}/d${b.name}^${n} have to match.`); p += tail[0].length; }
  return { t: 'der', name: a.name, n, by: b.name, end: p };
}
function tokenize(src) {
  const s = clean(src), out = [];
  if (s.length > 400) fail('That is too long to read. Keep it under 400 characters.');
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) {
      const last = out[out.length - 1];
      if (last && (last.t === 'sym' || last.t === 'der' || last.t === 'const')) { const a = last.shown, b = num[0]; fail(`I can't tell what ${a}${b} means. Write ${a}^${b} for a power, ${b}${a} for a product${last.t === 'sym' ? `, or ${a}_${b} for a name` : ''}.`); }
      if (last && (last.t === ')' || last.t === 'num')) fail(`Put a sign such as * or + before ${num[0]}.`);
      if (/^\d+,\d/.test(s.slice(i)) && !out.some(k => k.t === 'fn')) fail('Use a point for decimals, like 0.5. Starting values go in their own boxes.');
      out.push({ t: 'num', v: +num[0], shown: num[0] }); i += num[0].length; continue;
    }
    if (c === 'd') {
      if (/^d\s*(\^\s*\(?\d+\)?\s*)?\/\s*d/.test(s.slice(i))) fail("Write the derivative as y' or dy/dx.");
      const d = leibniz(s, i); if (d) { d.shown = `d${d.name}/d${d.by}`; out.push(d); i = d.end; continue; }
    }
    if (LETTER.test(c)) {
      const w = WORDS.find(k => s.startsWith(k, i));
      if (w && !GREEK[w] && w !== 'pi') {
        out.push({ t: 'fn', f: ALIAS[w] || w, shown: w }); i += w.length;
        if (s[i] === "'") fail(`A prime goes on the unknown function, like y', not on ${w}.`);
        continue;
      }
      if (w === 'pi' || c === 'π') { out.push({ t: 'const', name: 'π', v: Math.PI, shown: 'pi' }); i += w === 'pi' ? 2 : 1; }
      else if (c === 'e' && !w && s[i + 1] !== '_') { out.push({ t: 'const', name: 'e', v: Math.E, shown: 'e' }); i++; }
      else {
        const l = letterAt(s, i); i = l.end; let n = 0;
        while (s[i] === "'") { n++; i++; }
        out.push(n ? { t: 'der', name: l.name, n, shown: l.name + "'".repeat(n) } : { t: 'sym', name: l.name, shown: l.name, touch: s[i] === '(' });
        if (n) out[out.length - 1].touch = s[i] === '(';
      }
      if (s[i] === "'") fail("A prime goes on the unknown function, like y'.");
      continue;
    }
    if (c === "'") fail("A prime goes right after the unknown function, like y'.");
    if ('+-*/^()|=,'.includes(c)) { out.push({ t: c, shown: c }); i++; continue; }
    if (c === ';') fail('Type one equation here. Starting values go in their own boxes.');
    if (c === '<' || c === '>') fail('This solves equations, so use = and not < or >.');
    fail(`I don't know the character ${c}`);
  }
  return out;
}

// ---------- tree ----------
const num = v => ({ k: 'num', v }), ZERO = num(0), ONE = num(1);
const is = (n, v) => n.k === 'num' && n.v === v;
const neg = a => is(a, 0) ? a : a.k === 'num' ? num(-a.v) : a.k === 'neg' ? a.a : { k: 'neg', a };
const add = (a, b) => is(a, 0) ? b : is(b, 0) ? a : { k: 'add', a, b };
const sub = (a, b) => is(b, 0) ? a : is(a, 0) ? neg(b) : { k: 'sub', a, b };
const mul = (a, b) => is(a, 0) || is(b, 0) ? ZERO : is(a, 1) ? b : is(b, 1) ? a : is(a, -1) ? neg(b) : { k: 'mul', a, b };
const div = (a, b) => is(a, 0) ? a : is(b, 1) ? a : is(b, -1) ? neg(a) : { k: 'div', a, b };
const pow = (a, b) => is(b, 1) ? a : is(b, 0) ? ONE : { k: 'pow', a, b };
const fn = (f, ...args) => ({ k: 'fn', f, args });
const kids = n => n.k === 'fn' ? n.args : [n.a, n.b].filter(Boolean);
const some = (n, test) => test(n) || kids(n).some(c => some(c, test));
const walk = (n, f) => { f(n); kids(n).forEach(c => walk(c, f)); };
const map = (n, f) => { const m = n.k === 'fn' ? { ...n, args: n.args.map(c => map(c, f)) } : { ...n, ...(n.a && { a: map(n.a, f) }), ...(n.b && { b: map(n.b, f) }) }; return f(m); };

function parseTokens(tok) {
  let i = 0, bars = 0, depth = 0;
  const peek = () => tok[i], t = () => tok[i]?.t, after = () => i ? ` after ${tok[i - 1].shown}` : '';
  const starts = () => { const k = t(); return k === 'sym' || k === 'der' || k === 'const' || k === 'fn' || k === '(' || (k === '|' && !bars); };
  const expr = () => {
    if (++depth > 60) fail('Too many brackets inside each other.');
    let a = term();
    while (t() === '+' || t() === '-') { const o = tok[i++].t, b = term(); a = { k: o === '+' ? 'add' : 'sub', a, b }; }
    depth--; return a;
  };
  const term = () => {
    if (t() === '-') { i++; if (++depth > 60) fail('Too many signs in a row.'); const a = term(); depth--; return a.k === 'num' ? num(-a.v) : { k: 'neg', a }; }   // -kx is -(kx)
    let a = unary();
    for (;;) {
      if (t() === '*' || t() === '/') { const o = tok[i++].t, b = unary(); a = { k: o === '*' ? 'mul' : 'div', a, b }; }
      else if (starts()) a = { k: 'mul', a, b: power() };
      else return a;
    }
  };
  const unary = () => {
    if (t() === '-') { i++; if (++depth > 60) fail('Too many signs in a row.'); const a = unary(); depth--; return a.k === 'num' ? num(-a.v) : { k: 'neg', a }; }
    if (t() === '+') { i++; return unary(); }
    return power();
  };
  const power = () => {
    const a = primary();
    if (t() !== '^') return a;
    i++; if (++depth > 60) fail('Too many powers inside each other.');
    const b = unary(); depth--; return { k: 'pow', a, b };
  };
  const group = () => { i++; if (t() === ')') fail('There is an empty pair of brackets.'); const a = expr(); if (t() !== ')') fail(t() ? `I expected a closing bracket${after()}.` : 'A closing bracket is missing.'); i++; return a; };
  const primary = () => {
    const k = peek();
    if (!k) fail(i ? `Something is missing${after()}.` : 'Type an equation.');
    if (k.t === 'num') { i++; return num(k.v); }
    if (k.t === 'const') { i++; return { k: 'const', name: k.name, v: k.v }; }
    if (k.t === 'sym' || k.t === 'der') {
      i++; const n = k.t === 'sym' ? { k: 'var', name: k.name } : { k: 'der', name: k.name, n: k.n, by: k.by };
      // y(x) typed as function notation: remember it, and settle later whether it means "y" or "y times x"
      if (k.touch && tok[i]?.t === '(' && tok[i + 1]?.t === 'sym' && tok[i + 2]?.t === ')') { const of = tok[i + 1].name; i += 3; return { k: 'mul', a: n, b: { k: 'var', name: of }, call: true, ...(t() === '^' && { open: true }) }; }
      return n;
    }
    if (k.t === '(') { const saved = bars; bars = 0; const a = group(); bars = saved; return a; }
    if (k.t === '|') { i++; bars++; const a = expr(); if (t() !== '|') fail('A closing | is missing.'); i++; bars--; return fn('abs', a); }
    if (k.t === 'fn') return call(k);
    if (k.t === '=') fail(i ? `Something is missing${after()}.` : 'The left side is empty.');
    if (k.t === ',') fail('Type one equation here. Starting values go in their own boxes.');
    fail(i ? `${k.shown} can't come right${after()}.` : `An equation can't start with ${k.shown}`);
  };
  const call = k => {
    i++; let p = null;
    if (t() === '^') { i++; p = t() === '-' ? unary() : primary(); if (p.k === 'num' && p.v < 0) fail(`${k.shown}^${p.v} can mean two things. Write a${k.shown}(x) for the inverse function, or 1/${k.shown}(x).`); }
    let args;
    if (t() === '(') {
      const saved = bars; bars = 0; i++; if (t() === ')') fail(`${k.shown} needs something inside its brackets.`);
      args = [expr()]; while (t() === ',') { i++; args.push(expr()); }
      if (t() !== ')') fail(`${k.shown}( is missing its closing bracket.`);
      i++; bars = saved;
    } else {
      if (!t() || !(starts() || t() === 'num' || t() === '-')) fail(`${k.shown} needs something in brackets, like ${k.shown}(x).`);
      let a;
      if (k.f === 'sqrt' || k.f === 'cbrt') a = t() === '-' ? unary() : primary();
      else { a = t() === '-' ? unary() : power(); while (starts() && t() !== 'fn') a = { k: 'mul', a, b: power() }; }
      args = [a];
    }
    const want = k.f === 'min' || k.f === 'max' ? 2 : 1;
    if (args.length !== want) fail(want === 1 ? `${k.shown} takes one thing in its brackets.` : `${k.shown} takes two things, like ${k.shown}(x, 1).`);
    const n = { k: 'fn', f: k.f, args }; return p ? { k: 'pow', a: n, b: p } : n;
  };
  const a = expr();
  if (i < tok.length) { const k = tok[i]; fail(k.t === ')' ? 'There is a closing bracket too many.' : k.t === ',' ? 'Type one equation here. Starting values go in their own boxes.' : `${k.shown} can't come right${after()}.`); }
  return a;
}
/* y(x)^2 is the square of y, but a(x)^2 with a plain letter a is a times x^2. Which one it is depends on what a is, so the parser
   keeps both readings open and this settles it. isCall says whether a node such as y(x) is the unknown function. */
const settle = (q, isCall) => map(q, m => m.call && isCall(m) ? m.a : m.k === 'pow' && m.a.call && m.a.open ? { k: 'mul', a: m.a.a, b: { k: 'pow', a: m.a.b, b: m.b } } : m);
const parseExpr = src => { const k = tokenize(src); if (k.some(q => q.t === '=')) fail('Leave out the = sign here.'); return settle(parseTokens(k), () => false); };
function parseSides(src) {
  const k = tokenize(src); if (!k.length) fail('Type an equation.');
  const at = k.findIndex(q => q.t === '=');
  if (at < 0) fail(k.some(q => q.t === 'der') ? 'An equals sign is missing. Add = 0 if that is all.' : "There is no derivative here. Try something like y' = " + String(src).trim().slice(0, 40));
  if (at === 0) fail('The left side is empty.');
  if (k.findIndex((q, j) => j > at && q.t === '=') > 0) fail('There is more than one equals sign.');
  return [parseTokens(k.slice(0, at)), at + 1 < k.length ? parseTokens(k.slice(at + 1)) : fail('The right side is empty.')];
}

// ---------- tree to numbers ----------
function ratio(n) {   // an exponent written as a fraction of whole numbers, such as 2/3
  if (n.k === 'neg') { const r = ratio(n.a); return r && [-r[0], r[1]]; }
  if (n.k === 'div' && n.a.k === 'num' && n.b.k === 'num' && Number.isInteger(n.a.v) && Number.isInteger(n.b.v) && n.b.v) { let [p, q] = [n.a.v, n.b.v]; if (q < 0) { p = -p; q = -q; } let a = Math.abs(p), b = q; while (b) [a, b] = [b, a % b]; return [p / (a || 1), q / (a || 1)]; }
  return null;
}
function compile(n, slot) {   // slot: name -> place in the array s that holds x, the unknowns and the parameters
  const c = m => compile(m, slot);
  switch (n.k) {
    case 'num': case 'const': { const v = n.v; return () => v; }
    case 'var': { const j = slot[n.name]; if (j === undefined) fail(`I don't know ${n.name}`); return s => s[j]; }
    case 'der': { const j = slot[n.name + "'".repeat(n.n)]; if (j === undefined) fail(`I don't know ${n.name}${"'".repeat(n.n)}`); return s => s[j]; }
    case 'neg': { const a = c(n.a); return s => -a(s); }
    case 'add': { const a = c(n.a), b = c(n.b); return s => a(s) + b(s); }
    case 'sub': { const a = c(n.a), b = c(n.b); return s => a(s) - b(s); }
    case 'mul': { const a = c(n.a), b = c(n.b); return s => a(s) * b(s); }
    case 'div': { const a = c(n.a), b = c(n.b); return s => a(s) / b(s); }
    case 'pow': {
      if (n.a.k === 'const' && n.a.name === 'e') { const b = c(n.b); return s => Math.exp(b(s)); }
      const a = c(n.a); if (is(n.b, 2)) return s => { const v = a(s); return v * v; }; if (is(n.b, 3)) return s => { const v = a(s); return v * v * v; };
      const r = ratio(n.b);
      if (r && r[1] % 2 === 1) { const p = r[0] / r[1], odd = r[0] % 2 !== 0; return s => { const v = a(s); return v < 0 ? (odd ? -1 : 1) * Math.pow(-v, p) : Math.pow(v, p); }; }   // the real odd root
      const b = c(n.b); return s => Math.pow(a(s), b(s));
    }
    case 'fn': { if (INNER[n.f]) { const f = INNER[n.f], [a, b, u, v] = n.args.map(c); return s => f(a(s), b(s), u(s), v(s)); } const f = FN[n.f], a = c(n.args[0]); if (n.args.length === 2) { const b = c(n.args[1]); return s => f(a(s), b(s)); } return s => f(a(s)); }
  }
}

// ---------- derivative of a formula, used to test a typed answer ----------
function diff(n, x) {
  const d = m => diff(m, x), has = m => some(m, q => q.k === 'var' && q.name === x);
  if (!has(n)) return ZERO;
  switch (n.k) {
    case 'var': return ONE;
    case 'neg': return neg(d(n.a));
    case 'add': return add(d(n.a), d(n.b));
    case 'sub': return sub(d(n.a), d(n.b));
    case 'mul': return add(mul(d(n.a), n.b), mul(n.a, d(n.b)));
    case 'div': return has(n.b) ? div(sub(mul(d(n.a), n.b), mul(n.a, d(n.b))), pow(n.b, num(2))) : div(d(n.a), n.b);
    case 'pow':
      if (!has(n.b)) { const r = ratio(n.b), less = n.b.k === 'num' ? num(n.b.v - 1) : r ? { k: 'div', a: num(r[0] - r[1]), b: num(r[1]) } : sub(n.b, ONE); return mul(mul(n.b, pow(n.a, less)), d(n.a)); }
      if (!has(n.a)) return mul(mul(n, n.a.k === 'const' && n.a.name === 'e' ? ONE : fn('ln', n.a)), d(n.b));
      return mul(n, add(mul(d(n.b), fn('ln', n.a)), div(mul(n.b, d(n.a)), n.a)));
    case 'fn': {
      if (n.f === 'max' || n.f === 'min') return fn(n.f === 'max' ? 'upper' : 'lower', n.args[0], n.args[1], d(n.args[0]), d(n.args[1]));
      if (INNER[n.f]) return fn(n.f, n.args[0], n.args[1], d(n.args[2]), d(n.args[3]));
      const u = n.args[0], du = d(u), sq = m => pow(m, num(2));
      const D = { sin: () => fn('cos', u), cos: () => neg(fn('sin', u)), tan: () => sq(fn('sec', u)), sec: () => mul(fn('sec', u), fn('tan', u)), csc: () => neg(mul(fn('csc', u), fn('cot', u))), cot: () => neg(sq(fn('csc', u))),
        asin: () => div(ONE, fn('sqrt', sub(ONE, sq(u)))), acos: () => neg(div(ONE, fn('sqrt', sub(ONE, sq(u))))), atan: () => div(ONE, add(ONE, sq(u))),
        sinh: () => fn('cosh', u), cosh: () => fn('sinh', u), tanh: () => sub(ONE, sq(fn('tanh', u))), asinh: () => div(ONE, fn('sqrt', add(sq(u), ONE))), acosh: () => div(ONE, mul(fn('sqrt', sub(u, ONE)), fn('sqrt', add(u, ONE)))), atanh: () => div(ONE, sub(ONE, sq(u))),
        exp: () => n, ln: () => div(ONE, u), log10: () => div(ONE, mul(u, num(Math.LN10))), sqrt: () => div(ONE, mul(num(2), n)), cbrt: () => div(ONE, mul(num(3), sq(n))), abs: () => fn('sign', u), sign: () => ZERO, step: () => ZERO, floor: () => ZERO }[n.f];
      return D ? mul(D(), du) : num(NaN);   // no rule: no value, which never counts as a match
    }
  }
}

// ---------- tree to text and to MathML ----------
const RANK = { add: 1, sub: 1, neg: 2, mul: 3, div: 3, pow: 4 }, rank = n => n.k === 'num' && n.v < 0 ? 2 : RANK[n.k] || 9;
const numText = v => { const s = String(+v.toPrecision(12)); return s; };
function toText(n) {
  const w = (m, r) => rank(m) < r ? `(${toText(m)})` : toText(m);
  switch (n.k) {
    case 'num': return numText(n.v); case 'const': return n.name; case 'var': return n.name; case 'der': return n.name + "'".repeat(n.n);
    case 'neg': return '-' + w(n.a, 3); case 'add': return `${toText(n.a)} + ${w(n.b, 1.5)}`; case 'sub': return `${toText(n.a)} - ${w(n.b, 1.5)}`;
    case 'mul': return `${w(n.a, 3)}*${w(n.b, 3.5)}`; case 'div': return `${w(n.a, 3)}/${w(n.b, 3.5)}`; case 'pow': return `${w(n.a, 5)}^${w(n.b, 4)}`;
    case 'fn': return `${n.f}(${n.args.map(toText).join(', ')})`;
  }
}
const symbol = name => { const [a, b] = name.split('_'); return b ? `<msub><mi>${a}</mi><mn>${b}</mn></msub>` : `<mi>${a}</mi>`; };
const row = (...p) => `<mrow>${p.join('')}</mrow>`, mo = c => `<mo>${c}</mo>`, wrap = x => row('<mo stretchy="false">(</mo>', x, '<mo stretchy="false">)</mo>');
const primed = (name, n) => row(symbol(name), n ? `<mo class="pr" lspace="0" rspace="0">${['', '′', '″', '‴', '⁗'][n] || "'".repeat(n)}</mo>` : '');
function toMath(n) {
  const w = (m, r) => rank(m) < r ? wrap(toMath(m)) : toMath(m);
  const lead = m => m.k === 'mul' || m.k === 'pow' ? lead(m.a) : m;
  switch (n.k) {
    case 'num': return n.v < 0 ? row(mo('−'), `<mn>${numText(-n.v)}</mn>`) : `<mn>${numText(n.v)}</mn>`;
    case 'const': case 'var': return symbol(n.name);
    case 'der': return primed(n.name, n.n);
    case 'neg': return row(mo('−'), w(n.a, 3));
    case 'add': return row(toMath(n.a), mo('+'), w(n.b, 2)); case 'sub': return row(toMath(n.a), mo('−'), w(n.b, 2));
    case 'mul': { const q = lead(n.b); return row(w(n.a, 3), q.k === 'num' ? mo('×') : '<mspace width="0.17em"/>', w(n.b, n.b.k === 'div' ? 3 : 3.5)); }
    case 'div': return `<mfrac>${row(toMath(n.a))}${row(toMath(n.b))}</mfrac>`;
    case 'pow':
      if (n.a.k === 'fn' && !['abs', 'sqrt', 'cbrt'].includes(n.a.f)) return row(`<msup><mi>${n.a.f}</mi>${row(toMath(n.b))}</msup>`, wrap(n.a.args.map(toMath).join(mo(','))));
      return `<msup>${rank(n.a) < 5 || n.a.k === 'der' ? wrap(toMath(n.a)) : toMath(n.a)}${row(toMath(n.b))}</msup>`;
    case 'fn': {
      const a = n.args.map(toMath);
      if (n.f === 'sqrt') return `<msqrt>${a[0]}</msqrt>`; if (n.f === 'cbrt') return `<mroot>${row(a[0])}<mn>3</mn></mroot>`;
      if (n.f === 'abs') return row('<mo stretchy="false">|</mo>', a[0], '<mo stretchy="false">|</mo>');
      return row(`<mi>${n.f}</mi>`, wrap(a.join(mo(','))));
    }
  }
}

// ---------- equation to a problem the solver can run ----------
function solveFor(n, isTop, label) {   // writes n as A * top + B, where top is the highest derivative
  const has = m => some(m, isTop), bad = () => fail(`${label} has to appear on its own, not squared, inside a function or under a fraction. Solve for it by hand first, then type ${label} = ...`);
  const go = m => {
    if (isTop(m)) return [ONE, ZERO]; if (!has(m)) return [ZERO, m];
    switch (m.k) {
      case 'neg': { const [a, b] = go(m.a); return [neg(a), neg(b)]; }
      case 'add': { const [a, b] = go(m.a), [c, d] = go(m.b); return [add(a, c), add(b, d)]; }
      case 'sub': { const [a, b] = go(m.a), [c, d] = go(m.b); return [sub(a, c), sub(b, d)]; }
      case 'mul': { if (has(m.a) && has(m.b)) bad(); if (has(m.a)) { const [a, b] = go(m.a); return [mul(a, m.b), mul(b, m.b)]; } const [a, b] = go(m.b); return [mul(m.a, a), mul(m.a, b)]; }
      case 'div': { if (has(m.b)) bad(); const [a, b] = go(m.a); return [div(a, m.b), div(b, m.b)]; }
      default: bad();
    }
  };
  return go(n);
}
function guardsOf(list, moving) {   // everything that would make the equation divide by zero
  const out = new Map();
  const put = m => {
    if (m.k === 'mul') { put(m.a); put(m.b); } else if (m.k === 'div') put(m.a); else if (m.k === 'neg') put(m.a);
    else if (m.k === 'pow' && !some(m.b, moving)) put(m.a);
    else if (m.k === 'fn' && (m.f === 'sqrt' || m.f === 'abs' || m.f === 'cbrt')) put(m.args[0]);
    else if (m.k === 'fn' && m.f === 'exp') return;
    else if (some(m, moving)) out.set(toText(m), m);
  };
  for (const e of list) walk(e, m => {
    if (m.k === 'div') put(m.b);
    if (m.k === 'pow' && ((m.b.k === 'num' && m.b.v < 0) || m.b.k === 'neg')) put(m.a);
    if (m.k === 'fn') { if (m.f === 'tan' || m.f === 'sec') put(fn('cos', m.args[0])); if (m.f === 'cot' || m.f === 'csc') put(fn('sin', m.args[0])); if (m.f === 'ln' || m.f === 'log10') put(m.args[0]); }
  });
  return [...out.values()];
}
function rootsOf(list, moving) {   // what sits under a root: where it reaches zero, solutions can meet and split
  const out = new Map(), put = m => some(m, moving) && out.set(toText(m), m);
  for (const e of list) walk(e, m => {
    if (m.k === 'fn' && (m.f === 'sqrt' || m.f === 'cbrt')) put(m.args[0]);
    if (m.k === 'pow') { const r = ratio(m.b), v = r ? r[0] / r[1] : m.b.k === 'num' ? m.b.v : some(m.b, moving) ? 1 : 0.5; if (v > 0 && v < 1) put(m.a); }
  });
  return [...out.values()];
}
function degree(n, dep) {   // 0: free of the unknown, 1: linear in it, 2: anything else
  const d = m => degree(m, dep);
  if (dep(n)) return 1; if (!some(n, dep)) return 0;
  switch (n.k) { case 'neg': return d(n.a); case 'add': case 'sub': return Math.max(d(n.a), d(n.b)); case 'mul': return Math.min(2, d(n.a) + d(n.b)); case 'div': return some(n.b, dep) ? 2 : d(n.a); default: return 2; }
}

function build(texts) {
  const sides = texts.map((s, i) => { try { return parseSides(s); } catch (e) { if (texts.length > 1 && e instanceof MathError) e.which = i; throw e; } });
  const at = (i, f) => { try { return f(); } catch (e) { if (texts.length > 1 && e instanceof MathError && e.which === undefined) e.which = i; throw e; } };
  const system = texts.length > 1, ders = sides.map(p => { const out = []; p.forEach(q => walk(q, m => { if (m.k === 'der') out.push(m); })); return out; });
  // the unknown functions
  const deps = [], orders = [];
  sides.forEach((_, i) => at(i, () => {
    const names = [...new Set(ders[i].map(d => d.name))];
    if (!names.length) fail("There is no derivative here. Write it with a prime, like y'.");
    if (names.length > 1) fail(system ? `Keep one derivative in each equation: this one has ${names.join("' and ")}'.` : `There are two unknown functions here, ${names.join(' and ')}. Give each one a line of its own.`);
    if (deps.includes(names[0])) fail(`Both equations are for ${names[0]}'. Use a different letter in one of them.`);
    const n = Math.max(...ders[i].map(d => d.n));
    if (system && n > 1) fail(`In a system, use first derivatives only. For ${names[0]}'', name the velocity and give it its own equation.`);
    if (n > 4) fail('This goes up to the fourth derivative.');
    deps.push(names[0]); orders.push(n);
  }));
  // the independent variable
  const used = new Set(); sides.flat().forEach(q => walk(q, m => { if (m.k === 'var') used.add(m.name); }));
  const by = [...new Set(ders.flat().map(d => d.by).filter(Boolean))];
  if (by.length > 1) fail(`Derivatives by both ${by.join(' and ')}: that is a partial differential equation, which this doesn't solve.`);
  const calls = new Set(); sides.flat().forEach(q => walk(q, m => { if (m.call && deps.includes(m.a.name)) calls.add(m.b.name); }));
  let x = by[0];
  if (!x) { const free = c => !deps.includes(c); x = free('t') && calls.has('t') ? 't' : free('x') && calls.has('x') ? 'x' : !free('x') || system ? (free('t') ? 't' : 's') : used.has('x') ? 'x' : used.has('t') && free('t') ? 't' : deps[0] === 'y' ? 'x' : free('t') ? 't' : 'x'; }
  if (deps.includes(x)) fail(`${x} can't be both the unknown function and what it depends on.`);
  // y(x) is y, and y' in Leibniz form is y'
  const tidy = q => settle(q, m => deps.includes(m.a.name) && m.b.name === x);
  const shown = sides.map(p => p.map(tidy));
  // state: one equation of order n has y, y', ...; a system has its two unknowns
  const labels = system ? deps.slice() : Array.from({ length: orders[0] }, (_, j) => deps[0] + "'".repeat(j)), n = labels.length;
  const dep = m => (m.k === 'var' && deps.includes(m.name)) || m.k === 'der';
  const top = shown.map((p, i) => at(i, () => {
    const isTop = m => m.k === 'der' && m.n === orders[i], label = deps[i] + "'".repeat(orders[i]);
    const [A, B] = solveFor(sub(p[0], p[1]), isTop, label);
    if (!some(A, m => m.k === 'var' || m.k === 'der') && compile(A, {})([]) === 0) fail(`${label} cancels out of this equation.`);
    return { A, f: is(A, 1) ? neg(B) : is(A, -1) ? B : A.k === 'num' && A.v < 0 ? div(B, num(-A.v)) : neg(div(B, A)) };
  }));
  const params = []; shown.flat().forEach(q => walk(q, m => { if (m.k === 'var' && m.name !== x && !deps.includes(m.name) && !params.includes(m.name)) params.push(m.name); }));
  const slot = { [x]: 0 }; labels.forEach((l, j) => slot[l] = j + 1); params.forEach((p, j) => slot[p] = n + 1 + j);
  const moving = m => m.k === 'der' || (m.k === 'var' && (m.name === x || deps.includes(m.name)));
  const rhs = top.map(q => compile(q.f, slot)), guards = guardsOf(top.map(q => q.f), moving), roots = rootsOf(top.map(q => q.f), moving);
  const uses = m => m.k === 'var' && m.name === x;
  const lin = Math.max(...shown.map(p => degree(sub(p[0], p[1]), dep)));
  return {
    x, deps, labels, n, params, system, order: system ? 1 : orders[0], slot,
    linear: lin <= 1, autonomous: !top.some(q => some(q.f, uses)), solved: top.map(q => toText(q.f)),
    math: shown.map(p => `<math display="block">${row(toMath(p[0]), mo('='), toMath(p[1]))}</math>`), text: shown.map(p => p.map(toText).join(' = ')),
    /* values: parameter name -> number. Gives { n, f(x, Y, out), guards: [{ text, onlyX, g(x, Y) }], roots: the same } */
    make(values) {
      const s = new Float64Array(1 + n + params.length); params.forEach((p, j) => s[n + 1 + j] = values?.[p] ?? 1);
      const load = (x, Y) => { s[0] = x; for (let j = 0; j < n; j++) s[j + 1] = Y[j]; };
      const f = system ? (x, Y, out) => { load(x, Y); out[0] = rhs[0](s); out[1] = rhs[1](s); }
        : (x, Y, out) => { load(x, Y); for (let j = 0; j < n - 1; j++) out[j] = Y[j + 1]; out[n - 1] = rhs[0](s); };
      const watch = q => { const g = compile(q, slot); return { text: toText(q), onlyX: !some(q, dep), g: (x, Y) => { load(x, Y); return g(s); } }; };
      return { n, f, system, guards: guards.map(watch), roots: roots.map(watch) };
    },
    /* a typed answer, such as e^(-x): gives { math, at(x, k) } for the k-th derivative, k up to n */
    answer(text, values) {
      const src = String(text).replace(new RegExp(`^\\s*${deps[0]}\\s*(\\(\\s*${x}\\s*\\))?\\s*=`), '');
      const e = parseExpr(src);
      const all = params.slice(), slot2 = { ...slot };   // constants that only the formula uses, such as C, count when they have a value
      walk(e, m => { if (m.k === 'var' && m.name !== x && !deps.includes(m.name) && !all.includes(m.name) && values && m.name in values) { slot2[m.name] = n + 1 + all.length; all.push(m.name); } });
      walk(e, m => { if (m.k === 'der') fail('Type the formula only, with no derivatives.'); if (m.k === 'var' && m.name !== x && !all.includes(m.name)) fail(deps.includes(m.name) ? `Write ${m.name} as a formula in ${x}, without ${m.name} itself.` : `${m.name} isn't in your equation. Use ${x}${params.length ? ', ' + params.join(', ') : ''} and numbers.`); });
      const s = new Float64Array(1 + n + all.length); all.forEach((p, j) => s[n + 1 + j] = values?.[p] ?? 1);
      const list = [compile(e, slot2)]; let q = e;
      for (let j = 0; j < n; j++) { q = diff(q, x); list.push(compile(q, slot2)); }
      return { math: `<math>${toMath(e)}</math>`, at: (v, k = 0) => { s[0] = v; return list[k](s); } };
    },
  };
}
function number(text) {   // a plain number, or something like pi/4
  const e = parseExpr(text); if (some(e, m => m.k === 'var' || m.k === 'der')) fail('Type a number here.');
  const v = compile(e, {})([]); if (!Number.isFinite(v)) fail('That is not a finite number.'); return v;
}
/* Lines in the list that are not equations. Each gives null when the text is something else.
   start:    y(0) = 1, y'(0) = 0      -> [{ name, n, x, v }, ...]
   constant: a = 2                    -> { name, v } */
function parts(text) { const s = clean(text), out = ['']; let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) out.push(''); else out[out.length - 1] += c; } return out.map(q => q.trim()); }
function start(text) {
  const out = []; let first = true;
  for (const s of parts(text)) {
    const l = letterAt(s, 0), bad = () => { if (first) return null; fail(`After the comma, write another starting value, like ${out[0].name}'(${out[0].x}) = 0.`); };
    if (!l) { if (first) return null; bad(); }
    let i = l.end, n = 0; while (s[i] === "'") { i++; n++; } while (s[i] === ' ') i++;
    if (s[i] !== '(') { if (first) return null; bad(); }
    let j = i, d = 0; do { if (s[j] === '(') d++; if (s[j] === ')') d--; j++; } while (d && j < s.length);
    const eq = /^\s*=(.*)$/.exec(s.slice(j)); let x; try { x = number(s.slice(i + 1, j - 1)); } catch (e) { if (first) return null; bad(); }
    if (d || !eq) { if (first) return null; bad(); }
    if (!eq[1].trim()) fail('The number is missing.'); const v = number(eq[1]); out.push({ name: l.name, n, x, v, math: row(primed(l.name, n), wrap(toMath(parseExpr(s.slice(i + 1, j - 1)))), mo('='), toMath(parseExpr(eq[1]))) }); first = false;
  }
  return out;
}
function constant(text) {
  const s = clean(text).trim(), l = letterAt(s, 0); if (!l) return null; const m = /^\s*=(.+)$/.exec(s.slice(l.end)); if (!m) return null;
  try { return { name: l.name, v: number(m[1]) }; } catch (e) { return null; }
}
function hasDerivative(text) { try { return tokenize(text).some(q => q.t === 'der'); } catch (e) { return /'|d\s*\w+\s*\/\s*d/.test(clean(text)); } }
const line = (...p) => `<math>${row(...p)}</math>`, value = v => toMath(num(v));
const sides = text => `<math>${row(clean(text).split('=').map(s => toMath(parseExpr(s))).join(mo('=')))}</math>`;
/* the letters in a formula that are neither the unknown nor x */
const letters = (text, skip) => { const out = []; walk(parseExpr(String(text).replace(/^[^=]*=/, '')), m => { if (m.k === 'var' && !skip.includes(m.name) && !out.includes(m.name)) out.push(m.name); }); return out; };
const api = { letters, sides, start, constant, hasDerivative, primed, symbol, line, value, build, parseExpr, compile, diff, toText, toMath, number, MathError };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ODEMath = api;
})(typeof self !== 'undefined' ? self : this);
