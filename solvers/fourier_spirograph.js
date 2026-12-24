/* Solver 21 on the Solver map. Global Fourier, or require() in Node.
   Lines 147 to 357 of fourier_spirograph.html (main, 9bc1cab), unchanged.
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
// ---------- core: expression parser ----------
const TAU = 2 * Math.PI;
const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, exp: Math.exp, ln: Math.log, log: Math.log,
  log10: Math.log10, sqrt: Math.sqrt, abs: Math.abs, sign: Math.sign, floor: Math.floor,
  ceil: Math.ceil, round: Math.round, min: Math.min, max: Math.max, atan2: Math.atan2, pow: Math.pow,
  mod: (a, b) => a - b * Math.floor(a / b),
  step: x => (x >= 0 ? 1 : 0),
  sq: x => (Math.sin(x) >= 0 ? 1 : -1),
  tri: x => (2 / Math.PI) * Math.asin(Math.sin(x)),
  saw: x => 2 * (x / TAU - Math.floor(x / TAU)) - 1,
  frac: x => x - Math.floor(x),
  clamp: (x, a, b) => Math.min(b, Math.max(a, x)),
};
const CONSTS = { pi: Math.PI, 'π': Math.PI, tau: TAU, 'τ': TAU, e: Math.E };

function tokenize(src) {
  const toks = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      const m = src.slice(i).match(/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/);
      if (!m) throw new Error('Bad number near "' + src.slice(i, i + 4) + '"');
      toks.push({ type: 'num', value: parseFloat(m[0]) });
      i += m[0].length; continue;
    }
    if (/[A-Za-zπτ_]/.test(ch)) {
      const m = src.slice(i).match(/^[A-Za-zπτ_][A-Za-z0-9_]*/);
      toks.push({ type: 'id', value: m[0] });
      i += m[0].length; continue;
    }
    const map = { '×': '*', '÷': '/', '−': '-' };
    if (map[ch]) { toks.push({ type: 'op', value: map[ch] }); i++; continue; }
    if ('+-*/^(),'.includes(ch)) { toks.push({ type: 'op', value: ch }); i++; continue; }
    throw new Error('Unexpected character "' + ch + '"');
  }
  return toks;
}

// Returns a JS function of t. Grammar: + - | * / and implicit multiplication | unary - | ^ (right assoc) | atoms
function parseExpr(src) {
  if (!src.trim()) throw new Error('Empty expression');
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];
  const isOp = v => { const t = peek(); return !!t && t.type === 'op' && t.value === v; };
  function expr() {
    let node = term();
    while (isOp('+') || isOp('-')) {
      const op = next().value, l = node, r = term();
      node = op === '+' ? (t => l(t) + r(t)) : (t => l(t) - r(t));
    }
    return node;
  }
  function term() {
    let node = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = next().value, l = node, r = unary();
        node = op === '*' ? (t => l(t) * r(t)) : (t => l(t) / r(t));
        continue;
      }
      const t = peek();
      if (t && (t.type === 'num' || t.type === 'id' || (t.type === 'op' && t.value === '('))) {
        const l = node, r = unary();
        node = (x => l(x) * r(x));
        continue;
      }
      break;
    }
    return node;
  }
  function unary() {
    if (isOp('-')) { next(); const r = unary(); return t => -r(t); }
    if (isOp('+')) { next(); return unary(); }
    return power();
  }
  function power() {
    const base = atom();
    if (isOp('^')) { next(); const ex = unary(); return t => Math.pow(base(t), ex(t)); }
    return base;
  }
  function atom() {
    const t = next();
    if (!t) throw new Error('Expression ends too early');
    if (t.type === 'num') { const v = t.value; return () => v; }
    if (t.type === 'id') {
      const name = t.value;
      if (name === 't') return x => x;
      if (name in CONSTS) { const v = CONSTS[name]; return () => v; }
      if (name in FUNCS) {
        if (!isOp('(')) throw new Error(name + ' needs parentheses, e.g. ' + name + '(t)');
        next();
        const args = [];
        if (!isOp(')')) { args.push(expr()); while (isOp(',')) { next(); args.push(expr()); } }
        if (!isOp(')')) throw new Error('Missing ")" after ' + name + '(');
        next();
        const f = FUNCS[name];
        if (args.length === 1) { const a = args[0]; return x => f(a(x)); }
        if (args.length === 2) { const a = args[0], b = args[1]; return x => f(a(x), b(x)); }
        return x => f(...args.map(a => a(x)));
      }
      throw new Error('Unknown name "' + name + '" (use t, pi, tau, e, or a function like sin)');
    }
    if (t.type === 'op' && t.value === '(') {
      const e = expr();
      if (!isOp(')')) throw new Error('Missing ")"');
      next();
      return e;
    }
    throw new Error('Unexpected "' + t.value + '"');
  }
  const fn = expr();
  if (p < toks.length) throw new Error('Unexpected "' + toks[p].value + '"');
  return fn;
}

// ---------- core: Fourier coefficients ----------
// zs holds M samples of z(t) = x(t) + i y(t) at evenly spaced t on [0, 2pi), interleaved x,y.
// Returns c_n for n = -N..N with c_n = (1/M) * sum_k z_k * exp(-i n t_k)  (a Riemann sum of the winding integral)
function coefficientsFromSamples(zs, N, M) {
  const cosT = new Float64Array(M), sinT = new Float64Array(M);
  for (let j = 0; j < M; j++) { cosT[j] = Math.cos(TAU * j / M); sinT[j] = Math.sin(TAU * j / M); }
  const coefs = [];
  for (let n = -N; n <= N; n++) {
    let re = 0, im = 0;
    for (let k = 0; k < M; k++) {
      const idx = ((n * k) % M + M) % M;
      const c = cosT[idx], s = sinT[idx], x = zs[2 * k], y = zs[2 * k + 1];
      re += x * c + y * s;
      im += y * c - x * s;
    }
    re /= M; im /= M;
    coefs.push({ n, re, im, mag: Math.hypot(re, im) });
  }
  return coefs;
}

// Formula input: evaluate x(t), y(t) at M evenly spaced t values
function sampleFormula(fx, fy, M) {
  const zs = new Float64Array(2 * M);
  for (let k = 0; k < M; k++) {
    const t = TAU * k / M, x = fx(t), y = fy(t);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Curve is undefined at t = ' + t.toFixed(3));
    zs[2 * k] = x; zs[2 * k + 1] = y;
  }
  return zs;
}

function computeCoefficients(fx, fy, N, M) {
  const samples = sampleFormula(fx, fy, M);
  return { coefs: coefficientsFromSamples(samples, N, M), samples };
}

// Hand-drawn input: pts is a closed polyline [[x,y], ...]. Walk along it and pick M points evenly spaced by
// arc length, so t = fraction of the way around the path, independent of how fast the hand moved.
function resampleClosed(pts, M) {
  const n = pts.length;
  if (n < 3) return null;
  const seg = new Float64Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    seg[i] = Math.hypot(b[0] - a[0], b[1] - a[1]);
    total += seg[i];
  }
  if (total < 1e-9) return null;
  const out = new Float64Array(2 * M);
  let i = 0, acc = 0;
  for (let k = 0; k < M; k++) {
    const s = total * k / M;
    while (i < n - 1 && acc + seg[i] < s) { acc += seg[i]; i++; }
    const a = pts[i], b = pts[(i + 1) % n];
    const f = seg[i] > 0 ? (s - acc) / seg[i] : 0;
    out[2 * k] = a[0] + f * (b[0] - a[0]);
    out[2 * k + 1] = a[1] + f * (b[1] - a[1]);
  }
  return out;
}

// Partial sum evaluated at the same M sample points: sum_n c_n exp(i n t_k)
function reconstruct(coefs, M) {
  const out = new Float64Array(2 * M);
  for (let k = 0; k < M; k++) {
    const t = TAU * k / M;
    let x = 0, y = 0;
    for (const c of coefs) {
      const a = c.n * t, ca = Math.cos(a), sa = Math.sin(a);
      x += c.re * ca - c.im * sa;
      y += c.re * sa + c.im * ca;
    }
    out[2 * k] = x; out[2 * k + 1] = y;
  }
  return out;
}

function orderCoefficients(coefs, mode) {
  const c0 = coefs.find(c => c.n === 0);
  const rest = coefs.filter(c => c.n !== 0);
  if (mode === 'asc') return coefs.slice();
  if (mode === 'pairs') {
    rest.sort((a, b) => Math.abs(a.n) - Math.abs(b.n) || b.n - a.n);
    return [c0, ...rest];
  }
  rest.sort((a, b) => b.mag - a.mag);
  return [c0, ...rest];
}

const solverApi = { computeCoefficients, reconstruct };
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.Fourier = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
