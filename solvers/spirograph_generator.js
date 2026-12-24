/* Solver 61 on the Solver map. Global Spirograph, or require() in Node.
   Lines 130 to 231 of spirograph_generator.html (main, 9bc1cab), unchanged.
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
// ---------- core ----------
// An arrow is { len, speed, deg }. After tau turns the tip of the chain is at
//   z(tau) = sum_k len_k * exp(i * (2 pi speed_k tau + deg_k * pi / 180))
const TAU = 2 * Math.PI;
const MAX_TURNS = 100, MAX_POINTS = 150000;

// "3", "-0.5", "7/3", "sqrt(2)", "2pi/3" -> number, or NaN
function parseNum(src) {
  const num = '(\\d+\\.?\\d*|\\.\\d+)';
  const term = s => {
    const m = new RegExp('^' + num + '?(?:(pi|π)|(?:sqrt|√)(?:' + num + '|\\(' + num + '\\)))?$').exec(s);
    if (!m || !s) return NaN;
    const root = m[3] !== undefined ? m[3] : m[4];
    return (m[1] ? +m[1] : 1) * (m[2] ? Math.PI : root !== undefined ? Math.sqrt(+root) : 1);
  };
  const m = /^([+-]?)([^/]+)(?:\/([^/]+))?$/.exec(src.replace(/[\s*]/g, '').replace(/−/g, '-').toLowerCase());
  if (!m) return NaN;
  const v = (m[1] === '-' ? -1 : 1) * term(m[2]) / (m[3] === undefined ? 1 : term(m[3]));
  return Number.isFinite(v) ? v + 0 : NaN;
}

function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }

// Continued fraction: v as p/q with q up to 10000, or null when no such fraction equals v
function fraction(v) {
  let p0 = 0, q0 = 1, p1 = 1, q1 = 0, x = v;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(x);
    [p0, p1] = [p1, a * p1 + p0]; [q0, q1] = [q1, a * q1 + q0];
    if (q1 > 10000) return null;
    if (Math.abs(v - p1 / q1) <= 1e-12 * Math.max(1, Math.abs(v))) return [p1, q1];
    x = 1 / (x - a);
  }
  return null;
}

// When does the curve close, and how symmetric is it?
//   turns: turns until every arrow is back (null = not within reach), fold: rotational symmetry (Infinity = circle, 0 = nothing moves)
function closure(arms) {
  const sum = new Map();                       // arrows with equal speeds act as one arrow
  for (const a of arms) {
    const c = sum.get(a.speed) || [0, 0], f = a.deg * Math.PI / 180;
    sum.set(a.speed, [c[0] + a.len * Math.cos(f), c[1] + a.len * Math.sin(f)]);
  }
  const tiny = 1e-12 * arms.reduce((s, a) => s + a.len, 0);
  const w = [...sum].filter(([s, c]) => s !== 0 && Math.hypot(...c) > tiny).map(e => e[0]);
  if (!w.length) return { turns: 0, fold: 0 };
  const r = w.map(s => fraction(s / w[0]));
  if (r.includes(null)) return { turns: null, fold: 1 };
  let L = 1;
  for (const [, q] of r) { L = L / gcd(L, q) * q; if (L > 1e9) return { turns: null, fold: 1 }; }
  let m = r.map(([p, q]) => p * (L / q));      // whole-number speeds in the same ratio ...
  const g = m.reduce(gcd);
  m = m.map(v => v / g);                       // ... with no common factor: trips each arrow makes before the curve closes
  const turns = L / g / Math.abs(w[0]);
  return { turns, fold: m.length === 1 ? Infinity : m.map(v => v - m[0]).reduce(gcd) };
}

function tipAt(arms, tau) {
  let x = 0, y = 0;
  for (const a of arms) { const f = TAU * a.speed * tau + a.deg * Math.PI / 180; x += a.len * Math.cos(f); y += a.len * Math.sin(f); }
  return [x, y];
}

// Points along the curve from tau = 0 to tau = turns, dense enough that the fastest arrow looks smooth
function sampleCurve(arms, turns) {
  const fast = Math.max(...arms.map(a => a.len ? Math.abs(a.speed) : 0));
  const K = Math.max(2, Math.min(MAX_POINTS, Math.ceil(turns * Math.max(fast, 0.1) * 120)));
  const pts = new Float32Array(2 * (K + 1));
  for (const a of arms) {
    const w = TAU * a.speed * turns / K, f = a.deg * Math.PI / 180;
    for (let k = 0; k <= K; k++) { pts[2 * k] += a.len * Math.cos(w * k + f); pts[2 * k + 1] += a.len * Math.sin(w * k + f); }
  }
  return { pts, K };
}

// The toy: a wheel of radius inner rolls round a fixed ring of radius outer without slipping, with the pen in a hole.
// Hole 0 is the wheel's center and hole 10 its rim. The center makes one trip per lap. Rolling without slipping sets the spin:
//   inside the ring:  center at outer - inner, wheel turns backwards (outer - inner) / inner times per lap
//   outside the ring: center at outer + inner, wheel turns forwards (outer + inner) / inner times per lap
function wheelArms(outer, inner, hole, out) {
  const reach = out ? outer + inner : outer - inner, speed = (out ? 1 : -1) * reach / inner, f = fraction(speed);
  return [
    { len: reach, speed: 1, deg: 0, text: '1' },
    { len: inner * hole / 10, speed, deg: 0, text: !f ? String(speed) : f[1] === 1 ? String(f[0]) : f.join('/') },
  ];
}
// Inside or outside, with outer / inner = p / q in lowest terms, the pen is back after q laps, and the wheel has rolled p times its own edge
function wheelClosure(outer, inner, hole) {
  const f = fraction(outer / inner);
  return !hole ? { turns: 1, fold: Infinity } : f ? { turns: f[1], fold: f[0] } : { turns: null, fold: 1 };
}
// Laps worth drawing before stopping: up to 1000, fewer when the wheel turns many times per lap, never under 100
function maxLaps(outer, inner) {
  return Math.max(MAX_TURNS, Math.min(1000, Math.floor(5000 / Math.max(1, outer / inner))));
}
// The next 1, 2 or 5 times a power of ten
function nice(x) {
  const ten = Math.pow(10, Math.floor(Math.log10(x)));
  return +([1, 2, 5, 10].find(k => k * ten >= x * (1 - 1e-9)) * ten).toPrecision(3);
}


const solverApi = { closure, tipAt, wheelArms, wheelClosure };
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.Spirograph = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
