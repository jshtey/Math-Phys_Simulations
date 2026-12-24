/* sim.js: the page around quantum-solver.js (global QM) and scattering.js (global SC). Physics lives there. */
{
const $ = (s) => document.querySelector(s), TAU = 2 * Math.PI;
const K = 80, KLIVE = 24, NBARS = 24, INTERVALS = 1000, XMAX = 10, VCAP = 1000, DETECTOR = 0.35;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const minus = (s) => String(s).replace("-", "−");
const fx = (v, d = 2) => minus((Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d));

/* ---------- potentials ---------- */
const cover = (x, a, b, h) => clamp(Math.min(x + h / 2, b) - Math.max(x - h / 2, a), 0, h) / h; // share of a grid cell inside [a, b]
const P = (k, label, min, max, step, def) => ({ k, label, min, max, step, def });
const PRESETS = [
  { id: "double", name: "Double well", q: [P("H", "Barrier height", 0, 8, 0.1, 2), P("b", "Barrier width", 0.2, 2, 0.05, 0.6), P("w", "Well frequency ω", 0.3, 2, 0.05, 0.8), P("t", "Tilt", -0.5, 0.5, 0.01, 0)],
    f: (x, p) => 0.5 * p.w * p.w * x * x + p.H * Math.exp(-((x / p.b) ** 2)) + p.t * x, wave: { mix: { 0: 1, 1: 1 } }, thumb: 7,
    note: "A harmonic well with a bump in the middle. The two lowest states sit below the bump, close in energy. Mixed equally, they put the particle on one side, and it tunnels across and back." },
  { id: "harmonic", name: "Harmonic", q: [P("w", "Frequency ω", 0.3, 3, 0.05, 1)],
    f: (x, p) => 0.5 * p.w * p.w * x * x, wave: { x0: -2.2, k: 0, s: 0.7 },
    note: "Evenly spaced levels, so every wave repeats. This packet is almost a coherent state: it swings like a classical mass and barely changes shape." },
  { id: "box", name: "Infinite well", q: [P("w", "Width", 2, 20, 0.1, 8)], L: (p) => p.w,
    f: () => 0, wave: { mix: { 0: 1, 1: 1, 2: 1 } },
    note: "Hard walls and nothing inside. Energies grow as (n + 1)²." },
  { id: "finite", name: "Finite well", q: [P("U", "Depth", 1, 30, 0.5, 10), P("w", "Width", 1, 10, 0.1, 4)],
    f: (x, p, h) => -p.U * cover(x, -p.w / 2, p.w / 2, h), wave: { mix: { 0: 1, 2: 1 } },
    note: "A few bound states, whose tails leak into the walls. Levels above zero belong to the open region." },
  { id: "barrier", name: "Barrier", q: [P("U", "Height", 0.5, 20, 0.1, 5), P("w", "Width", 0.1, 4, 0.05, 0.6)],
    f: (x, p, h) => p.U * cover(x, -p.w / 2, p.w / 2, h), wave: { x0: -5, k: 2.8, s: 0.9 }, open: true,
    note: "The packet has less energy than the barrier on average. Part of it still gets through." },
  { id: "lattice", name: "Lattice", q: [P("U", "Depth", 0, 20, 0.2, 5), P("a", "Spacing", 1, 4, 0.05, 2)],
    f: (x, p) => p.U * Math.cos(Math.PI * x / p.a) ** 2, wave: { x0: 0, k: 0, s: 0.4 }, open: true,
    note: "A row of wells. Levels bunch into bands with gaps between them, and a packet spreads by hopping." },
  { id: "morse", name: "Molecule", q: [P("D", "Bond energy", 2, 20, 0.2, 8), P("a", "Stiffness", 0.3, 1.2, 0.02, 0.5)],
    f: (x, p) => p.D * (1 - Math.exp(-p.a * (x + 5))) ** 2, wave: { x0: -3, k: 0, s: 0.45 },
    note: "The Morse potential of a two-atom bond. Levels crowd together near the top, so a packet dephases and later revives." },
  { id: "ramp", name: "Bouncing ball", q: [P("F", "Weight", 0.2, 4, 0.05, 1)],
    f: (x, p) => p.F * (x + 10), wave: { x0: -6, k: 0, s: 0.7 },
    note: "Constant force onto a hard floor at the left. The levels are zeros of the Airy function." },
  { id: "sech", name: "No-echo well", q: [P("l", "Strength λ", 0.5, 5, 0.1, 2)],
    f: (x, p) => -0.5 * p.l * (p.l + 1) / Math.cosh(x) ** 2, wave: { x0: -5.5, k: 2.5, s: 0.9 }, open: true,
    note: "Pöschl–Teller. When λ is a whole number, a packet passes with no reflection at all. Try 2, then 2.5." },
  { id: "atom", name: "1D atom", q: [P("Z", "Charge", 1, 8, 0.1, 3), P("c", "Softening", 0.1, 2, 0.05, 0.6)],
    f: (x, p) => -p.Z / Math.hypot(x, p.c), wave: { mix: { 0: 1, 1: 1 } },
    note: "An attractive 1/|x| pull with its spike rounded off." },
];
const EXAMPLES = ["0.5x^2 + 3exp(-4x^2)", "0.5(x - 2sin(0.7t))^2", "6step(|x|-1)step(2-|x|)", "4cos(pi x)^2 + 0.4x"];
const MIXES = [["Ground state", { 0: 1 }], ["0 + 1", { 0: 1, 1: 1 }], ["0 + 2", { 0: 1, 2: 1 }], ["First five", { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 }], ["Random", null], ["None", {}]];

const scTarget = (id) => SC.TARGETS.find((q) => q.id === id);
function scDefault(id) { const q = scTarget(id); return { id, p: Object.fromEntries(q.q.map((v) => [v.k, v.def])), E: q.E, s: q.s }; }

/* ---------- state ----------
 * S is plain JSON: everything needed to rebuild the scene.
 * wave: {mix: {n: [probability, phase]}} or {x0, k, s}
 * mode: "play" is everything the sim did before; "scatter" throws the packet in S.sc at a target */
let dim = 2, cam = [0, 0], turned = W3.HOME.slice(); // 2D or 3D, the angle on show, and the angle it eases to. View only, so Undo leaves them alone.
let S = { v: 3, pot: null, wave: null, drive: { type: "off", A: 0.3, w: 1 }, speed: 1, keep: "reset", view: "prob", packet: { x0: -4, k: 2.5, s: 0.8 }, n: 6, mode: "play", sc: scDefault("barrier") };
const BLANK = JSON.stringify(S);
let tool = "look", playing = true, sel = 0, wtab = "mix";
let g, V0, Vt, st, fn = null, cr, ci, share = 1, re, im, step, t = 0, engine = "modes", dt = 0.005, Eref = 0, obs = null, slow = false, fresh = false; // fresh: S.wave still describes the running wave
const hist = []; let histAt = 0;

const preset = () => PRESETS.find((p) => p.id === S.pot.id);
const defaults = (p) => Object.fromEntries(p.q.map((q) => [q.k, q.def]));
const driven = () => S.drive.type !== "off" || !!(fn && fn.usesT);
const cap = (v) => (Number.isNaN(v) ? 0 : clamp(v, -VCAP, VCAP));

function buildV() {
  const p = S.pot; let L = 2 * XMAX; fn = null;
  if (p.type === "preset" && preset().L) L = preset().L(p.p);
  if (p.type === "drawn") L = p.L;
  if (!g || g.L !== L) {
    const old = g, or = re, oi = im;
    g = QM.grid(L, INTERVALS); re = new Float64Array(g.n); im = new Float64Array(g.n); step = QM.makeStepper(g.n, g.h);
    if (old) { // carry the running wave over to the new grid
      const at = (a, x) => { const u = (x + old.L / 2) / old.h - 1, i = Math.floor(u), q = u - i; return (a[i] || 0) * (1 - q) + (a[i + 1] || 0) * q; };
      let s = 0; for (let i = 0; i < g.n; i++) { re[i] = at(or, g.x[i]); im[i] = at(oi, g.x[i]); s += re[i] ** 2 + im[i] ** 2; }
      s = 1 / Math.sqrt(s * g.h || 1); for (let i = 0; i < g.n; i++) { re[i] *= s; im[i] *= s; }
    }
  }
  if (p.type === "preset") V0 = Float64Array.from(g.x, (x) => cap(preset().f(x, p.p, g.h)));
  else if (p.type === "drawn") V0 = Float64Array.from(p.V);
  else { fn = QM.formula(p.text); V0 = Float64Array.from(g.x, (x) => cap(fn.f(x, 0))); }
  Vt = Float64Array.from(V0);
}
function fillV(time, out) {
  const d = S.drive, n = g.n;
  if (fn && fn.usesT) for (let i = 0; i < n; i++) out[i] = cap(fn.f(g.x[i], time)); else out.set(V0);
  if (d.type === "shake") { const a = d.A * Math.sin(d.w * time); for (let i = 0; i < n; i++) out[i] += a * g.x[i]; }
  if (d.type === "pulse") { const a = 1 + d.A * Math.sin(d.w * time); for (let i = 0; i < n; i++) out[i] *= a; }
}
/* No states chosen: psi is zero everywhere, which is no particle at all, so there is nothing to average or measure. */
let empty = false;
function look(V) { obs = empty ? { norm: 0, x: 0, p: 0, dx: 0, dp: 0, V: 0, T: 0, E: 0 } : QM.observe(g, V, re, im); }
/* psi on the grid is the truth; c_n(0) follows from it */
function adopt() {
  const c = QM.project(st.psi, re, im, g.h); cr = c.cr; ci = c.ci; t = 0;
  share = 0; for (let k = 0; k < cr.length; k++) share += cr[k] ** 2 + ci[k] ** 2;
  empty = share < 1e-9; engine = !empty && (driven() || share < 0.99999) ? "step" : "modes"; fresh = false;
  if (engine === "modes" && !empty) { const q = 1 / Math.sqrt(share); for (let k = 0; k < cr.length; k++) { cr[k] *= q; ci[k] *= q; } }
  fillV(0, Vt); look(Vt); tuneStep(); dirty = true;
  if (!barDrag && chooseShown(chances({ cr, ci }))) target();
}
/* Which S.n states to show: the ground state and the ones above it. In the open presets (barrier, lattice, no-echo well)
 * the lowest states crowd together and the wave hardly uses them, so there it is the ground state and the likeliest others. */
let shown = [], barDrag = null;
const room = () => (G ? clamp(Math.floor((G.bot - G.top) / 17), 3, NBARS) : NBARS); // as many as can be labeled and tapped at this size
const count = () => Math.min(S.n, room(), st.E.length);
function chooseShown(p) { // p[k] = |c_k|^2; returns true if the choice changed
  const n = count(); if (empty && shown.length === n && shown[n - 1] < st.E.length) return false; // keep the numbers in place so a state can be put back
  const top = S.pot.type === "preset" && preset().open ? [0, ...[...p.keys()].filter((k) => k && p[k] > 0.004).sort((a, b) => p[b] - p[a] || a - b)].slice(0, n) : [];
  for (let k = 0; top.length < n; k++) if (!top.includes(k)) top.push(k);
  top.sort((a, b) => a - b); if (top.join() === shown.join()) return false;
  shown = top; if (!shown.includes(sel)) sel = shown.reduce((a, b) => (p[b] > p[a] ? b : a), shown[0]);
  buildStrip(); syncCount(); return true;
}
const chances = (c) => Array.from(c.cr, (a, k) => a * a + c.ci[k] * c.ci[k]);
function followDrive() { // a drive moves the wave to other states: swap them in once they clearly matter
  const p = chances(QM.project(st.psi, re, im, g.h)), least = Math.min(...shown.slice(1).map((k) => p[k]));
  if (S.pot.type === "preset" && preset().open && p.some((v, k) => k && v > 0.03 && v > 1.5 * least && !shown.includes(k))) chooseShown(p);
  target(p);
}
function startWave() {
  const w = S.wave; re.fill(0); im.fill(0);
  if (w.mix) {
    let s = 0; for (const n in w.mix) if (n < st.E.length) s += w.mix[n][0];
    for (const n in w.mix) if (n < st.E.length) { const [p, a] = w.mix[n], r = Math.sqrt(p / s), f = st.psi[n]; for (let i = 0; i < g.n; i++) { re[i] += r * Math.cos(a) * f[i]; im[i] += r * Math.sin(a) * f[i]; } }
  } else { const m = g.L / 2 - 0.3; QM.gaussian(g, clamp(w.x0, -m, m), w.s, w.k, re, im); }
  peak = 0; adopt(); fresh = !driven();
}
function tuneStep() {
  let lo = Infinity; for (const v of Vt) if (v < lo) lo = v;
  const W = Math.max(1, obs.E - lo); Eref = obs.E;
  dt = clamp(Math.sqrt(0.06 / W ** 3), 0.0005, 0.01);
  if (S.drive.type !== "off") dt = Math.min(dt, 0.1 / S.drive.w);
}
function setPotential(pot, { live = false, wave = null } = {}) {
  S.pot = pot; buildV(); st = QM.eigenstates(V0, g.h, live ? KLIVE : K);
  if (S.keep === "wave" && cr) adopt(); else { if (wave) S.wave = wave; startWave(); }
  target();
}
const toWave = (w) => (w.mix ? { mix: Object.fromEntries(Object.entries(w.mix).map(([n, p]) => [n, [p, 0]])) } : { ...w });

function pushUndo(key) {
  const now = performance.now(); if (key && key === hist.key && now - histAt < 900) { histAt = now; return; }
  hist.key = key; histAt = now; hist.push(JSON.stringify(S)); if (hist.length > 40) hist.shift();
}
function restore(json) { S = JSON.parse(json); const back = showMode(); if (scat()) return scEnter(); if (S.pot.V) S.pot.V = Array.from(S.pot.V); buildV(); st = QM.eigenstates(V0, g.h, K); startWave(); target(); syncAll(); if (back) { view = goal.slice(); xv = xgoal.slice(); } }

/* ---------- time ---------- */
function advance(sec) {
  let left = sec * S.speed; slow = false; if (scat()) return scAdvance(left); if (empty) return;
  if (engine === "modes") { t += left; QM.superpose({ E: st.E, psi: st.psi }, cr, ci, t, re, im); return; }
  const t0 = performance.now();
  while (left > 1e-9) {
    const d = Math.min(dt, left); fillV(t + d / 2, Vt); step(re, im, Vt, d, Eref); t += d; left -= d;
    if (performance.now() - t0 > 11) { slow = left > 0.05 * sec * S.speed; break; }
  }
  fillV(t, Vt);
}
/* current c_n, whichever engine is running */
const nowC = { r: new Float64Array(K), i: new Float64Array(K) };
function currentC() {
  const m = Math.max(Math.min(NBARS, st.E.length), shown[shown.length - 1] + 1);
  if (engine === "modes") for (let k = 0; k < m; k++) { const a = Math.cos(st.E[k] * t), b = -Math.sin(st.E[k] * t); nowC.r[k] = cr[k] * a - ci[k] * b; nowC.i[k] = cr[k] * b + ci[k] * a; }
  else { const c = QM.project(st.psi.slice(0, m), re, im, g.h); nowC.r.set(c.cr); nowC.i.set(c.ci); }
}

/* ---------- drawing ---------- */
const canvas = $("#stage"), turn = $("#turn"), T = {};
const HUE = Array.from({ length: 360 }, (_, i) => { const u = 0.5 - i / 360; return "rgb(" + [0, 1, 2].map((c) => Math.round(255 * Math.sin(Math.PI * (u + c / 3)) ** 2)).join() + ")"; }); // same wheel as the ring explorer
const wheel = (a, b) => Math.floor(((Math.atan2(b, a) / TAU + 1) % 1) * 360) % 360, hue = (a, b) => HUE[wheel(a, b)];
const FM = (s) => `italic ${s}px "STIX Two Text", Georgia, serif`, FU = (s) => `${s}px Inter, system-ui, sans-serif`;
let dirty = true, G = null, view = null, goal = null, peak = 0, held = null;

let xv = [-XMAX, XMAX], xgoal = [-XMAX, XMAX]; // the stretch of x on show, easing toward xgoal
/* Fit x to where the shown states and the wave live, so a narrow well fills the plot. The grid underneath stays the same. */
function fitX(p) {
  if (tool === "draw") return [-XMAX, XMAX];
  let a = g.n, b = 0; const use = new Set(shown); p.forEach((v, k) => { if (v > 0.01) use.add(k); });
  for (const k of use) { const f = st.psi[k]; if (!f) continue; let m = 0; for (const v of f) m = Math.max(m, Math.abs(v)); m *= 0.2; let i = 0, j = g.n - 1; while (i < a && Math.abs(f[i]) < m) i++; while (j > b && Math.abs(f[j]) < m) j--; a = Math.min(a, i); b = Math.max(b, j); }
  const pad = 0.08 * (g.x[b] - g.x[a]) + 0.1, lo = Math.max(-XMAX, Math.floor(2 * (g.x[a] - pad)) / 2), hi = Math.min(XMAX, Math.ceil(2 * (g.x[b] + pad)) / 2);
  return hi - lo > 1.7 * XMAX ? [-XMAX, XMAX] : [lo, hi];
}
function target(p) {
  xgoal = fitX(p || chances({ cr, ci }));
  let lo = Infinity, hi = st.E[shown[shown.length - 1]]; const n = g.n, capE = st.E[Math.min(23, st.E.length - 1)] * 1.5 + 5;
  for (const v of V0) lo = Math.min(lo, v);
  for (let i = 1; i < n - 1; i++) if (V0[i] > hi && V0[i] < capE && V0[i] >= V0[i - 1] && V0[i] >= V0[i + 1]) hi = V0[i];
  if (obs && !empty) hi = Math.max(hi, Math.min(obs.E, lo + 1.35 * (hi - lo))); // make some room for a fast packet, but keep the states spread out
  if (tool === "draw") { lo = Math.min(lo, -3); hi = Math.max(hi, lo + 14); }
  const m = hi - lo || 1; goal = [lo - 0.07 * m, hi + 0.13 * m]; if (!view) { view = goal.slice(); xv = xgoal.slice(); } dirty = true;
}
function txt(c, s, x, y, font, col, al = "left") { c.font = font; c.textAlign = al; c.textBaseline = "middle"; c.fillStyle = col; c.fillText(s, x, y); }
function nice(span, n) { const r = span / n, p = 10 ** Math.floor(Math.log10(r)), q = r / p; return (q < 1.5 ? 1 : q < 3.5 ? 2 : q < 7.5 ? 5 : 10) * p; }

const psiAt = (x) => { const q = (x + g.L / 2) / g.h - 1, i = Math.floor(q), w = q - i, A = re[i] || 0, B = im[i] || 0; return [A + ((re[i + 1] || 0) - A) * w, B + ((im[i + 1] || 0) - B) * w]; }; // between grid points as the 2D curve does it
let TINT = HUE; const tint = (a, b) => TINT[wheel(a, b)]; // the same wheel, paler, for the PDF behind the curve
function phaseBar(c, u, W, px) {
  for (let j = Math.ceil(u / px); j * px < u + 72; j++) { c.fillStyle = HUE[Math.floor((j * px - u) * 5) % 360]; c.fillRect(j * px, 6, px, 9); }
  txt(c, W < 460 ? "phase" : "phase 0 to 2π", u + 79, 10, FU(13), T.mute);
}
function draw() {
  const box = canvas.getBoundingClientRect(), D = Math.min(2, window.devicePixelRatio || 1), W = box.width, H = box.height;
  if (W < 40 || H < 40) return;
  if (canvas.width !== Math.round(W * D) || canvas.height !== Math.round(H * D)) { canvas.width = Math.round(W * D); canvas.height = Math.round(H * D); }
  const c = canvas.getContext("2d"); c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H);
  const three = dim === 3, sc = scat(), l = W < 520 ? 34 : 44, wide = W >= 640, r = W - (sc ? (wide ? 236 : 122) : wide ? 104 : 50), y0 = 24, mid = Math.round(H * (three ? (wide ? 0.56 : 0.5) : wide ? 0.44 : 0.38)), top = mid + 24, bot = H - 24;
  const sized = G && G.H === H && G.W === W && G.dim === dim; G = { l, r, y0, mid, top, bot, W, H, dim, pills: [] };
  if (!sized) turn.style.height = mid + 4 + "px";
  if (!sized && !sc) { syncCount(); if (shown.length !== count() && !barDrag) { currentC(); chooseShown(chances({ cr, ci })); target(); } } // the plot changed size, so another number of states may fit
  const X = (x) => l + (r - l) * (x - xv[0]) / (xv[1] - xv[0]), xAt = (u) => xv[0] + (u - l) / (r - l) * (xv[1] - xv[0]), Y = (e) => bot - (bot - top) * (e - view[0]) / (view[1] - view[0]);
  const at = (x) => (x + g.L / 2) / g.h - 1, xl = X(-g.L / 2), xr = X(g.L / 2);
  const line = (a, b, d, e) => { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); };

  // shared x axis
  c.lineWidth = 1; c.strokeStyle = T.rule;
  const xq = nice(xv[1] - xv[0], 4.4); for (let x = Math.ceil(xv[0] / xq - 1e-6) * xq; x <= xv[1] + 1e-6; x += xq) { const u = Math.round(X(x)) + 0.5; if (!three) line(u, y0, u, mid); line(u, top, u, bot); txt(c, minus(+x.toFixed(3)), u, H - 10, FU(13), T.mute, "center"); }
  txt(c, "x", r + (sc && !wide ? 4 : 12), H - 10, FM(16), T.mute);

  /* wave */
  const parts = S.view === "parts"; let pk = 0;
  for (let i = 0; i < g.n; i++) pk = Math.max(pk, re[i] * re[i] + im[i] * im[i]);
  peak = peak ? Math.max(pk, peak + (pk - peak) * 0.03) : pk;
  const h = mid - y0, base = parts ? y0 + h / 2 : mid, big = (peak || 1) * 1.05, sP = (h - 6) / big, sA = (h / 2 - 4) / Math.sqrt(big);
  if (three) {
    W3.draw(c, { box: { l: 46, r: sc ? r - 22 : W - (wide ? 46 : 24), t: y0 + 2, b: mid - 14 }, yaw: cam[0], pitch: cam[1], xv, ends: [-g.L / 2, g.L / 2], psi: psiAt, big, parts, empty, T, hue, tint, ReCol: HUE[0], ImCol: T.acc, txt, FM, FU, tick: xq, num: (x) => minus(+x.toFixed(3)) });
    txt(c, "ψ", l + 2, 10, FM(17), T.ink); phaseBar(c, l + 20, W, 1 / D);
  } else {
  if (sc) { const a = Math.max(l, X(scat.a)), b = Math.min(r, X(scat.b)); c.fillStyle = T.hill; c.globalAlpha = 0.55; if (b > a) c.fillRect(a, y0, b - a, mid - y0); c.globalAlpha = 1; } // where the target is
  c.strokeStyle = T.mute; line(l, Math.round(base) + 0.5, r, Math.round(base) + 0.5);
  c.save(); c.beginPath(); c.rect(l, y0 - 4, r - l, mid - y0 + 6); c.clip();
  const a0 = Math.max(Math.ceil(xl), Math.floor(l) - 1), a1 = Math.min(Math.floor(xr), Math.ceil(r) + 1), curve = (f) => { c.beginPath(); c.moveTo(xl, f(0, 0)); for (let u = a0; u <= a1; u++) { const q = at(xAt(u)), i = Math.floor(q), w = q - i, A = re[i] || 0, B = im[i] || 0; c.lineTo(u, f(A + ((re[i + 1] || 0) - A) * w, B + ((im[i + 1] || 0) - B) * w)); } c.lineTo(xr, f(0, 0)); };
  if (!parts) {
    const px = Math.floor(D) / D; // columns of whole screen pixels, or a 125% or 150% display shows pale stripes between them
    for (let j = Math.floor(a0 / px); j * px < a1; j++) { const u = j * px, i = clamp(Math.round(at(xAt(u + px / 2))), 0, g.n - 1), p = re[i] * re[i] + im[i] * im[i]; if (p * sP < 0.4) continue; c.fillStyle = hue(re[i], im[i]); c.fillRect(u, base - p * sP, px, p * sP); }
    c.strokeStyle = T.ink; c.lineWidth = 1.5; curve((a, b) => base - (a * a + b * b) * sP); c.stroke(); c.restore();
    txt(c, "|ψ|²", l + 2, 10, FM(17), T.ink);
    phaseBar(c, l + 46, W, px);
  } else {
    c.strokeStyle = T.mute; c.lineWidth = 1; for (const s of [1, -1]) { curve((a, b) => base - s * Math.hypot(a, b) * sA); c.stroke(); }
    c.strokeStyle = HUE[0]; c.lineWidth = 1.8; curve((a) => base - a * sA); c.stroke();
    c.strokeStyle = T.acc; curve((a, b) => base - b * sA); c.stroke(); c.restore();
    txt(c, "Re ψ", l + 2, 10, FM(17), HUE[0]); txt(c, "Im ψ", l + 50, 10, FM(17), T.acc); txt(c, "±|ψ|", l + 100, 10, FM(17), T.mute);
  }
  }
  txt(c, `t = ${t < 1000 ? t.toFixed(1) : t.toFixed(0)}`, sc ? W - 8 : r, 10, FM(17), T.ink, "right");
  if (sc) return scDraw(c, { l, r, y0, mid, top, bot, W, H, wide, X, Y, line });
  if (empty) ["No states in the wave.", "Tap a number to add one."].forEach((q, i) => txt(c, q, (l + r) / 2, y0 + h * (three ? 0.2 : 0.5) - 11 + 22 * i, FU(14), T.mute, "center"));
  else if (obs.x >= xv[0] && obs.x <= xv[1]) { const u = X(obs.x), side = u > r - 30; c.fillStyle = T.ink; const [tip, foot] = three ? [top - 3, top - 11] : [mid + 2, mid + 10]; c.beginPath(); c.moveTo(u, tip); c.lineTo(u - 5, foot); c.lineTo(u + 5, foot); c.fill(); txt(c, "⟨x⟩", u + (side ? -10 : 10), three ? top - 9 : mid + 9, FM(14), T.mute, side ? "right" : "left"); }

  /* potential */
  c.save(); c.beginPath(); c.rect(l, top - 2, r - l, bot - top + 2); c.clip();
  const V = driven() ? Vt : V0, up = top - 4000, dn = bot + 4000, yv = (i) => clamp(Y(V[clamp(i, 0, g.n - 1)]), up, dn);
  const wall = () => { c.lineTo(xl, up); c.lineTo(xl, yv(0)); for (let i = 0; i < g.n; i += 2) c.lineTo(X(g.x[i]), yv(i)); c.lineTo(xr, yv(g.n - 1)); c.lineTo(xr, up); };
  c.beginPath(); c.moveTo(Math.min(l, xl), dn); c.lineTo(Math.min(l, xl), up); wall(); c.lineTo(Math.max(r, xr), up); c.lineTo(Math.max(r, xr), dn); c.closePath();
  c.fillStyle = T.hill; c.fill(); c.beginPath(); wall(); c.strokeStyle = T.ink; c.lineWidth = 1.8; c.stroke();
  // levels
  const E = st.E, seen = shown.filter((k) => k < E.length);
  const spread = (Y(E[seen[0]]) - Y(E[seen[seen.length - 1]])) / Math.max(1, seen.length - 1), amp = clamp(Math.min((bot - top) / seen.length * 0.62, spread * 0.8), 7, 26);
  const pOf = (k) => nowC.r[k] ** 2 + nowC.i[k] ** 2;
  const pmax = Math.max(...seen.map(pOf), 1e-9), busy = seen.filter((k) => pOf(k) > 0.004).length > 8;
  for (const k of seen) {
    const y = Y(E[k]), p = pOf(k), on = p > 0.004, stp = clamp(Math.round(2 * g.n / (xr - xl)), 1, 4);
    c.strokeStyle = on ? T.ink : T.mute; c.globalAlpha = on && !busy ? 0.9 : 0.45; c.lineWidth = on && !busy ? 1.4 : 1;
    c.beginPath(); let pen = false; for (let i = 0; i < g.n; i += 2) { const ok = V0[i] <= E[k]; if (ok) pen ? c.lineTo(X(g.x[i]), y) : c.moveTo(X(g.x[i]), y); pen = ok; } c.stroke();
    {
      const f = st.psi[k]; let m = 0; for (let i = 0; i < g.n; i += 3) m = Math.max(m, Math.abs(f[i]));
      let a = 0, b = g.n - 1; if (g.L >= 2 * XMAX) { while (Math.abs(f[a]) < 0.012 * m) a++; while (Math.abs(f[b]) < 0.012 * m) b--; } // skip the dead tails
      c.beginPath(); for (let i = a; i <= b; i += stp) { const yy = y - f[i] / m * amp; i > a ? c.lineTo(X(g.x[i]), yy) : c.moveTo(X(g.x[i]), yy); }
      if (on) { c.strokeStyle = hue(nowC.r[k], nowC.i[k]); if (busy) { c.globalAlpha = 0.25 + 0.75 * p / pmax; c.lineWidth = 1 + 1.4 * p / pmax; } else { const q = c.strokeStyle; c.globalAlpha = 1; c.strokeStyle = T.ink; c.lineWidth = 4; c.stroke(); c.strokeStyle = q; c.lineWidth = 2.4; } c.stroke(); }
      else { c.globalAlpha = 0.55; c.lineWidth = 1.1; c.stroke(); }
    }
    c.globalAlpha = 1;
  }
  if (empty); else if ((engine === "step" || !S.wave.mix) && obs.E > view[1]) txt(c, `⟨E⟩ = ${fx(obs.E, 1)} ↑`, r - 4, top + 8, FM(14), T.acc, "right");
  else if (engine === "step" || !S.wave.mix) { c.setLineDash([5, 4]); c.strokeStyle = T.acc; c.lineWidth = 1.4; line(l, Y(obs.E), r, Y(obs.E)); c.setLineDash([]); txt(c, "⟨E⟩", r - 4, Y(obs.E) - 9, FM(14), T.acc, "right"); }
  c.restore();
  // one tappable number per state, spread apart where the levels crowd, with a thin line back to its level
  const ph = clamp((bot - top) / seen.length - 3, 14, 26), gap = ph + 3, ys = seen.map((k) => clamp(Y(E[k]), top + ph / 2, bot - ph / 2)), py = ys.slice();
  for (let i = 1; i < py.length; i++) py[i] = Math.min(py[i], py[i - 1] - gap);
  for (let i = py.length - 1, lim = top + ph / 2; i >= 0 && py[i] < lim; i--, lim += gap) py[i] = lim;
  seen.forEach((k, i) => {
    const on = pOf(k) > 0.004, y = py[i], x = r + 14; G.pills.push({ k, y });
    c.strokeStyle = on ? T.ink : T.mute; c.lineWidth = 1; c.beginPath(); c.moveTo(r + 1, Y(E[k])); c.lineTo(x, y); c.stroke();
    c.beginPath(); if (c.roundRect) c.roundRect(x, y - ph / 2, 32, ph, ph / 2); else c.rect(x, y - ph / 2, 32, ph);
    c.fillStyle = on ? T.ink : T.bg; c.fill(); c.stroke(); txt(c, String(k), x + 16, y + 0.5, FU(ph < 17 ? 12 : 14), on ? T.bg : T.ink, "center");
    if (wide) txt(c, fx(E[k]), x + 38, y + 0.5, FU(13), T.mute);
  });
  txt(c, "n", r + 30, top - 10, FM(16), T.mute, "center"); if (wide) txt(c, "Eₙ", r + 53, top - 10, FM(16), T.mute);
  txt(c, "V(x) and Eₙ", l + 2, top - 10, FM(16), T.ink);
  const q = nice(view[1] - view[0], (bot - top) / 42); for (let e = Math.ceil(view[0] / q) * q; e <= view[1]; e += q) { const y = Y(e); if (y < top + 6 || y > bot - 2) continue; c.strokeStyle = T.mute; line(l - 4, y, l, y); txt(c, minus(+e.toFixed(6)), l - 7, y, FU(13), T.mute, "right"); }

  if (held && held.kind === "throw") {
    const u = X(held.x0), v = clamp(u + held.k * (r - l) / (2 * XMAX), l, r), y = three ? top + 44 : y0 + h * 0.55;
    c.strokeStyle = c.fillStyle = T.acc; c.lineWidth = 2.5; c.beginPath(); c.arc(u, y, 6, 0, TAU); c.fill();
    if (Math.abs(v - u) > 8) { const s = Math.sign(v - u); line(u, y, v, y); c.beginPath(); c.moveTo(v + 6 * s, y); c.lineTo(v - 5 * s, y - 7); c.lineTo(v - 5 * s, y + 7); c.fill(); }
    txt(c, `k = ${fx(held.k, 1)}`, u, y - 20, FM(17), T.ink, u > W / 2 ? "right" : "left");
  }
}

/* ---------- loop ---------- */
let prev = performance.now(), tick = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const sec = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (playing && !(held && held.kind === "throw")) { advance(sec); dirty = true; }
  if (view && goal && !held) for (const [a, b] of [[view, goal], [xv, xgoal]]) for (let i = 0; i < 2; i++) { const d = b[i] - a[i]; if (d) { a[i] = Math.abs(d) < 1e-3 * (b[1] - b[0]) ? b[i] : a[i] + d * 0.18; dirty = true; } }
  if (dim === 3 && !spin) for (let i = 0; i < 2; i++) { const d = turned[i] - cam[i]; if (d) { cam[i] = Math.abs(d) < 2e-3 ? turned[i] : cam[i] + d * 0.12; dirty = true; } }
  if (!dirty) return; dirty = false;
  if (scat()) { scCount(); draw(); if (tick++ % 6 === 0 || !playing) { scTable(); speedOut(); } return; }
  currentC(); look(driven() ? Vt : V0); if (engine === "step" && tick % 20 === 0) tuneStep();
  if (engine === "step" && driven() && !held && !barDrag && tick % 20 === 10) followDrive();
  draw(); bars(); if (tick++ % 6 === 0 || !playing) facts();
}

/* ---------- readouts and controls ---------- */
const FACTS = [["⟨<i>E</i>⟩", (o) => fx(o.E)], ["⟨<i>x</i>⟩", (o) => fx(o.x)], ["⟨<i>p</i>⟩", (o) => fx(o.p)], ["Δ<i>x</i>", (o) => fx(o.dx)], ["Δ<i>p</i>", (o) => fx(o.dp)], ["Δ<i>x</i> Δ<i>p</i>", (o) => fx(o.dx * o.dp, 3)], ["Norm", (o) => fx(o.norm, 6)]];
$("#facts").innerHTML = FACTS.map(([n]) => `<div><dt>${n}</dt><dd></dd></div>`).join("");
const dds = [...document.querySelectorAll("#facts dd")];
function facts() { FACTS.forEach(([, f], i) => (dds[i].textContent = empty ? "–" : f(obs))); if (slow) $("#speedout").textContent = "at limit"; else speedOut(); }
const speedOut = () => ($("#speedout").textContent = scat() && slow ? "at limit" : (S.speed < 1 ? S.speed.toFixed(2) : S.speed.toFixed(1)));

let cols = [];
function buildStrip() {
  $("#strip").innerHTML = shown.map((n) => `<div class="st" data-n="${n}"><div class="trk"><b></b><span></span></div><button aria-label="Select state ${n}">${n}</button></div>`).join("");
  cols = [...document.querySelectorAll(".st")].map((e) => ({ k: +e.dataset.n, e, b: e.querySelector("b"), s: e.querySelector("span") }));
}
function syncCount() { const n = count(); $("#howmany").textContent = `${n} states`; $("#fewer").disabled = n <= 3; $("#more").disabled = n >= room(); }
function setCount(n) { S.n = clamp(n, 3, room()); currentC(); chooseShown(chances(QM.project(st.psi, re, im, g.h))); syncCount(); target(); syncMix(); }
function bars() {
  if (wtab !== "mix") return;
  let sum = 0; cols.forEach(({ k, e, b, s }) => {
    const p = nowC.r[k] ** 2 + nowC.i[k] ** 2, y = Math.min(100, p * 100);
    b.style.height = y + "%"; b.style.opacity = p > 0.0005 ? 1 : 0; b.style.background = hue(nowC.r[k], nowC.i[k]);
    const v = p >= 0.005 ? String(Math.round(p * 100)) : ""; if (s.textContent !== v) s.textContent = v; s.style.bottom = `calc(${y}% + 5px)`;
    sum += p; e.classList.toggle("on", k === sel);
  });
  const left = empty ? 0 : Math.round((1 - sum) * 100), tx = left > 0 ? `The other ${left}% is in states not shown. ` + (count() < room() ? "Press + under the plot to see more." : "") : ""; if ($("#rest").textContent !== tx) $("#rest").textContent = tx;
}
/* the mix as it stands now, as {n: [probability, phase at t = 0]} */
function asMix() {
  if (S.wave.mix && fresh) return structuredClone(S.wave.mix);
  const m = {}, c = QM.project(st.psi, re, im, g.h); for (let k = 0; k < c.cr.length; k++) { const p = c.cr[k] ** 2 + c.ci[k] ** 2; if (p > 0.002) m[k] = [p, Math.atan2(c.ci[k], c.cr[k])]; }
  return m;
}
function setProb(n, p) { // set |c_n|^2 and rescale the others to fill the rest
  const m = asMix(), others = Object.keys(m).filter((k) => +k !== n), s = others.reduce((a, k) => a + m[k][0], 0);
  if (!others.length) { if (p < 0.005) delete m[n]; else { if (p < 0.995 && m[n]) say(`State ${n} is alone, so it holds 100%. Go to 0 to remove it.`); m[n] = [1, m[n] ? m[n][1] : 0]; } }
  else { p = clamp(p, 0, 0.99); for (const k of others) m[k][0] *= (1 - p) / s; if (p < 0.005) delete m[n]; else m[n] = [p, m[n] ? m[n][1] : 0]; }
  S.wave = { mix: m }; startWave(); currentC(); syncMix();
}
function toggle(n) {
  pushUndo(); const m = asMix(), c = Object.keys(m).length; sel = n;
  if (m[n] && m[n][0] > 0.004) { setProb(n, 0); say(c === 1 ? `Dropped state ${n}. The wave is empty now.` : `Dropped state ${n}.`); }
  else { setProb(n, 1 / (c + 1)); say(`Added state ${n}, with energy ${fx(st.E[n], 3)}.`); }
}
function syncMix() {
  const m = (fresh && S.wave.mix) || {}, v = m[sel]; let s = 0; for (const k in m) s += m[k][0]; const p = v ? v[0] / s : nowC.r[sel] ** 2 + nowC.i[sel] ** 2;
  $("#problab").textContent = `State ${sel}`; $("#prob").value = p * 100; $("#probout").textContent = Math.round(p * 100) + "%";
  const a = v ? Math.atan2(Math.sin(v[1]), Math.cos(v[1])) / Math.PI : 0; $("#phase").value = a; $("#phase").disabled = !v; $("#phaseout").textContent = v ? (Math.abs(a) < 0.005 ? "0" : fx(a) + "π") : "";
  dirty = true;
}
let sayT; const HELP = { look: "Tap a level or its number to add or drop it.", draw: "Drag across the lower plot to draw a potential.", throw: "Press where the packet starts, drag for its momentum, let go." };
function say(s) { $("#say").textContent = s; clearTimeout(sayT); sayT = setTimeout(() => ($("#say").textContent = help()), 5000); }
const help = () => (scat() ? (dim === 2 ? "Tap a height in the lower plot to throw the packet with that energy." : "Drag the wave to turn it. Tap a height in the lower plot to set the energy.") : dim === 2 ? HELP[tool] : { look: "Drag the wave to turn it. Tap a level to add or drop it.", draw: HELP.draw, throw: "In the lower plot, press where the packet starts, drag for its momentum, let go." }[tool]);
const press = (id, v) => document.querySelectorAll(id + " button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === v));

$("#presets").innerHTML = PRESETS.map((p) => {
  const q = defaults(p), L = p.L ? p.L(q) : p.thumb || 20, W = p.thumb || 20, v = []; for (let i = 0; i <= 60; i++) { const x = -L / 2 + L * i / 60; v.push([(x / W + 0.5) * 54 + 1, p.f(x, q, 0.02)]); }
  const lo = Math.min(...v.map((a) => a[1])), hi = { double: 3.4, harmonic: 14, morse: 11, box: 1 }[p.id] ?? Math.max(...v.map((a) => a[1])), Y = (e) => (26 - 23 * clamp((e - lo) / (hi - lo || 1), 0, 1.1)).toFixed(1);
  const d = v.map((a) => `${a[0].toFixed(1)} ${Y(a[1])}`).join("L"); return `<button class="chip" data-id="${p.id}"><svg viewBox="0 0 56 28" aria-hidden="true"><path d="M${p.L ? `${v[0][0]} 1L${d}L${v[60][0]} 1` : d}"/></svg>${p.name}</button>`;
}).join("");
$("#examples").innerHTML = EXAMPLES.map((e) => `<button class="chip">${e}</button>`).join("");
$("#mixes").innerHTML = MIXES.map(([n], i) => `<button class="chip" data-i="${i}">${n}</button>`).join("");

function syncPot() {
  const p = S.pot; document.querySelectorAll("#presets .chip").forEach((b) => b.setAttribute("aria-pressed", p.type === "preset" && b.dataset.id === p.id));
  $("#note").textContent = p.type === "preset" ? preset().note : p.type === "drawn" ? "Your own drawing. Keep drawing, or pick a shape to start again." : fn.usesT ? "Your formula changes in time, so the levels are those at t = 0." : "Your formula.";
  if (p.type === "formula") $("#formula").value = p.text;
  $("#params").innerHTML = p.type === "preset" ? preset().q.map((q) => `<div class="sl"><label for="q-${q.k}">${q.label}</label><input type="range" id="q-${q.k}" data-k="${q.k}" min="${q.min}" max="${q.max}" step="${q.step}" value="${p.p[q.k]}"><output>${fx(p.p[q.k])}</output></div>`).join("") : "";
}
function syncDrive() {
  const d = S.drive; press("#drive", d.type); $("#drivepane").hidden = d.type === "off";
  $("#drivehint").textContent = { off: "Keep the potential fixed, or make it change in time. A typed formula can use t as well.", shake: "Adds a uniform force that swings back and forth, like light shining on an electron: V + F x sin ωt.", pulse: "Makes the whole potential stronger and weaker: V · (1 + A sin ωt)." }[d.type];
  $("#amp").max = d.type === "shake" ? 2 : 0.9; $("#amp").value = d.A; $("#om").value = d.w; $("#ampout").textContent = fx(d.A); $("#omout").textContent = fx(d.w); matchLabel();
}
function gap() { // from the likeliest state to the next one the drive can reach
  let k = 0; for (let j = 1; j < NBARS - 2; j++) if (nowC.r[j] ** 2 + nowC.i[j] ** 2 > nowC.r[k] ** 2 + nowC.i[k] ** 2) k = j;
  const s = S.drive.type === "pulse" && isEven() ? 2 : 1; return [k, k + s, st.E[k + s] - st.E[k]];
}
const isEven = () => { for (let i = 0; i < g.n / 2; i += 7) if (Math.abs(V0[i] - V0[g.n - 1 - i]) > 1e-6 * (1 + Math.abs(V0[i]))) return false; return true; };
function matchLabel() { const [a, b, w] = gap(); $("#match").textContent = `Match the ${a} → ${b} gap, ω = ${fx(w, 3)}`; }
function syncPacket() { const p = S.packet; $("#px0").value = p.x0; $("#pk").value = p.k; $("#ps").value = p.s; $("#px0out").textContent = fx(p.x0, 1); $("#pkout").textContent = fx(p.k, 1); $("#psout").textContent = fx(p.s); }
function setTab(v) { wtab = v; press("#wtab", v); $("#mixpane").hidden = v !== "mix"; $("#packpane").hidden = v !== "packet"; dirty = true; }
function setTool(v) { tool = v; press("#tool", v); canvas.style.touchAction = v === "look" ? "pan-y" : "none"; canvas.style.cursor = v === "look" ? "pointer" : "crosshair"; $("#say").textContent = help(); if (!scat()) target(); }
const still = matchMedia("(prefers-reduced-motion: reduce)");
function setDim(v) { // 3D starts from the front, where Re psi is up as in 2D, and swings round to its angle
  if (v === 3 && dim !== 3) { turned = W3.HOME.slice(); cam = still.matches ? turned.slice() : [0, 0]; }
  dim = v; spin = null; press("#dim", String(v)); $(".stage").classList.toggle("three", v === 3); turn.hidden = v !== 3; clearTimeout(sayT); $("#say").textContent = help(); dirty = true;
}
function straighten() { turned = W3.HOME.slice(); cam[0] = Math.atan2(Math.sin(cam[0]), Math.cos(cam[0])); if (still.matches) cam = turned.slice(); dirty = true; }
function setPlaying(v) { playing = v; $("#pico").setAttribute("d", v ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 5v14l11-7z"); $("#play").setAttribute("aria-label", v ? "Pause" : "Play"); }
function syncAll() {
  currentC(); syncPot(); syncDrive(); syncPacket(); syncMix(); setTab(S.wave.mix ? "mix" : "packet");
  press("#keep", S.keep); press("#view", S.view); $("#speed").value = Math.log10(S.speed); speedOut(); dirty = true;
}
function pick(id) {
  const p = PRESETS.find((q) => q.id === id), w = toWave(p.wave); if (S.keep === "reset") { S.drive = { ...S.drive, type: "off" }; if (!w.mix) S.packet = { ...w }; sel = 0; }
  setPotential({ type: "preset", id, p: defaults(p) }, { wave: w }); syncAll();
}

const MOUT = $("#mout").textContent, NOTHING = "There is no wave to measure. Add a state or throw a packet first.";

/* events */
const seg = (id, f) => $(id).addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) f(b.dataset.v); });
$("#presets").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (b) { pushUndo(); pick(b.dataset.id); } });
$("#params").addEventListener("input", (e) => { const k = e.target.dataset.k; pushUndo("q" + k); S.pot.p[k] = +e.target.value; e.target.nextElementSibling.textContent = fx(+e.target.value); setPotential(S.pot, { live: true }); syncMix(); matchLabel(); });
$("#params").addEventListener("change", () => { settle(); });
function settle() { // swap the quick 24-state solution for the full one without touching the wave
  if (st.E.length >= K) return; const r = re.slice(), q = im.slice(); st = QM.eigenstates(V0, g.h, K);
  if (S.keep === "reset") startWave(); else { re.set(r); im.set(q); adopt(); } target();
}
function useFormula(text) {
  try { const f = QM.formula(text), v = [f.f(0.3, 0), f.f(-2.1, 0), f.f(5.7, 0)]; if (v.every((a) => Number.isNaN(a))) throw Error("That formula gives no real number"); }
  catch (e) { return say(e.message + "."); }
  pushUndo(); setPotential({ type: "formula", text }); syncAll();
}
$("#useformula").addEventListener("click", () => useFormula($("#formula").value));
$("#formula").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); useFormula(e.target.value); } });
$("#examples").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (b) { $("#formula").value = b.textContent; useFormula(b.textContent); } });
seg("#keep", (v) => { S.keep = v; press("#keep", v); });
seg("#wtab", setTab); seg("#tool", setTool);
seg("#view", (v) => { S.view = v; press("#view", v); dirty = true; });
seg("#dim", (v) => setDim(+v));
seg("#drive", (v) => { pushUndo(); const was = S.drive.type; S.drive.type = v; if (v !== "off" && was !== v) { currentC(); S.drive.A = v === "shake" ? 0.2 : 0.25; S.drive.w = clamp(+gap()[2].toFixed(2), 0.02, 15); } adopt(); syncDrive(); });
$("#amp").addEventListener("input", (e) => { pushUndo("amp"); S.drive.A = +e.target.value; $("#ampout").textContent = fx(S.drive.A); });
$("#om").addEventListener("input", (e) => { pushUndo("om"); S.drive.w = +e.target.value; $("#omout").textContent = fx(S.drive.w); adopt(); });
$("#match").addEventListener("click", () => { pushUndo(); currentC(); S.drive.w = clamp(gap()[2], 0.02, 15); adopt(); syncDrive(); });
$("#mixes").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; pushUndo(); let m = MIXES[b.dataset.i][1];
  if (m) m = toWave({ mix: m }).mix; else { m = {}; while (Object.keys(m).length < 4) m[Math.floor(Math.random() * 9)] = [0.2 + Math.random(), Math.random() * TAU - Math.PI]; }
  S.wave = { mix: m }; sel = Math.min(NBARS - 1, ...Object.keys(m).map(Number)); if (!Object.keys(m).length) sel = shown[0]; startWave(); currentC(); target(); syncMix(); });
const ctl = $("#ctl"), showTab = (v) => { ctl.dataset.tab = v; press("#tabs", v); };
seg("#tabs", showTab);
$("#prob").addEventListener("input", (e) => { pushUndo("p" + sel); setProb(sel, e.target.value / 100); });
$("#phase").addEventListener("input", (e) => { pushUndo("a" + sel); const m = asMix(); if (!m[sel]) return; m[sel][1] = e.target.value * Math.PI; S.wave = { mix: m }; startWave(); syncMix(); });
$("#strip").addEventListener("pointerdown", (e) => { const s = e.target.closest(".st"); if (!s) return; sel = +s.dataset.n; currentC(); syncMix(); const k = e.target.closest(".trk"); if (k) { barDrag = { k, id: e.pointerId, y: e.clientY, x: e.clientX, live: e.pointerType === "mouse" }; if (barDrag.live) { pushUndo(); k.setPointerCapture(e.pointerId); barTo(e); } } });
$("#strip").addEventListener("pointermove", (e) => { if (!barDrag || e.pointerId !== barDrag.id) return; if (!barDrag.live) { if (Math.abs(e.clientY - barDrag.y) < 5) return; barDrag.live = true; pushUndo(); barDrag.k.setPointerCapture(e.pointerId); } barTo(e); });
const barTo = (e) => { const b = barDrag.k.getBoundingClientRect(); setProb(sel, (b.bottom - e.clientY) / b.height); };
for (const n of ["pointerup", "pointercancel"]) $("#strip").addEventListener(n, () => { if (!barDrag) return; barDrag = null; if (chooseShown(chances({ cr, ci }))) target(); syncMix(); });
$("#fewer").addEventListener("click", () => setCount(count() - 1)); $("#more").addEventListener("click", () => setCount(count() + 1));
$("#strip").addEventListener("click", (e) => { const s = e.target.closest("button"); if (s) { sel = +s.parentElement.dataset.n; syncMix(); } });
for (const [id, k] of [["#px0", "x0"], ["#pk", "k"], ["#ps", "s"]]) $(id).addEventListener("input", (e) => { S.packet[k] = +e.target.value; syncPacket(); });
function launch() { S.wave = { ...S.packet }; startWave(); target(); syncPacket(); setTab("packet"); setPlaying(true); }
$("#launch").addEventListener("click", () => { pushUndo(); launch(); });
$("#speed").addEventListener("input", (e) => { S.speed = 10 ** +e.target.value; speedOut(); });
$("#play").addEventListener("click", () => (scat() && scat.done && !playing ? scThrow() : setPlaying(!playing)));
$("#restart").addEventListener("click", () => { startWave(); currentC(); syncMix(); });
function resetAll() {
  if (scat()) { pushUndo(); S.sc = scDefault("barrier"); S.speed = 1; S.view = "prob"; straighten(); scEnter(); return say("Scattering is back to how it opened. Undo brings your setup back."); }
  // the whole sim back to how it first opens; Undo brings the old setup back
  pushUndo(); held = null; S = JSON.parse(BLANK); pick("double"); view = goal.slice();
  setTool("look"); setPlaying(true); showTab("pot"); straighten(); xv = xgoal.slice(); syncCount(); $("#formula").value = ""; $("#strip").scrollLeft = 0; $("#mout").textContent = MOUT; view = goal.slice();
  say((dim === 3 ? "Everything is back to how it opened, still in 3D." : "Everything is back to how it opened.") + " Undo brings your setup back.");
}
$("#reset").addEventListener("click", resetAll);
$("#undo").addEventListener("click", () => { const s = hist.pop(); hist.key = null; if (s) restore(s); else say("Nothing to undo."); });
$("#mx").addEventListener("click", () => {
  if (empty) return ($("#mout").textContent = NOTHING);
  let s = 0, u = Math.random(), i = 0; for (let j = 0; j < g.n; j++) s += re[j] ** 2 + im[j] ** 2; u *= s; while (i < g.n - 1 && (u -= re[i] ** 2 + im[i] ** 2) > 0) i++;
  const x = g.x[i] + DETECTOR * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random()); s = 0;
  for (let j = 0; j < g.n; j++) { const w = Math.exp(-(((g.x[j] - x) / (2 * DETECTOR)) ** 2)); re[j] *= w; im[j] *= w; s += re[j] ** 2 + im[j] ** 2; }
  s = 1 / Math.sqrt(s * g.h); for (let j = 0; j < g.n; j++) { re[j] *= s; im[j] *= s; }
  adopt(); $("#mout").textContent = `Found it at x = ${fx(x)}. The wave is now narrow there, so its momentum is uncertain and it spreads fast.`;
});
$("#me").addEventListener("click", () => {
  if (empty) return ($("#mout").textContent = NOTHING);
  const c = QM.project(st.psi, re, im, g.h); let s = 0, n = 0; for (let k = 0; k < c.cr.length; k++) s += c.cr[k] ** 2 + c.ci[k] ** 2;
  let u = Math.random() * s; while (n < c.cr.length - 1 && (u -= c.cr[n] ** 2 + c.ci[n] ** 2) > 0) n++;
  const p = c.cr[n] ** 2 + c.ci[n] ** 2; re.set(st.psi[n]); im.fill(0); adopt(); sel = n; syncMix();
  $("#mout").textContent = `Found E = ${fx(st.E[n], 3)}, state ${n}, which had a ${p < 0.01 ? "under 1" : Math.round(p * 100)}% chance. ` + (driven() ? "The drive now moves it on from there." : "It stays there: an eigenstate only turns its phase.");
});

/* touch and mouse on the plot */
const pos = (e) => { const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; return { px: x, py: y, x: xv[0] + (x - G.l) / (G.r - G.l) * (xv[1] - xv[0]), e: view[0] + (G.bot - y) / (G.bot - G.top) * (view[1] - view[0]) }; };
let lastLive = 0;
canvas.addEventListener("pointerdown", (e) => {
  if (!G || held) return; const p = pos(e);
  if (scat()) { held = { kind: "energy", id: e.pointerId, ...p }; return; }
  if (tool === "look") { held = { kind: "look", id: e.pointerId, ...p }; return; }
  e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  if (tool === "throw") { const m = g.L / 2 - 0.3; held = { kind: "throw", id: e.pointerId, x0: clamp(p.x, -m, m), px: p.px, k: 0 }; dirty = true; return; }
  pushUndo(); held = { kind: "draw", id: e.pointerId, x: p.x, e: clamp(p.e, ...view), lo: g.n, hi: 0 };
  S.pot = { type: "drawn", L: g.L, V: Array.from(V0) }; strokeTo(p);
});
canvas.addEventListener("pointermove", (e) => {
  if (!held || e.pointerId !== held.id) return; const p = pos(e);
  if (held.kind === "throw") { held.k = clamp((p.px - held.px) / (G.r - G.l) * 2 * XMAX, -8, 8); if (Math.abs(held.k) < 0.25) held.k = 0; dirty = true; }
  if (held.kind === "draw") for (const q of e.getCoalescedEvents ? (e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) : [e]) strokeTo(pos(q));
});
function strokeTo(p) {
  const e = clamp(p.e, view[0], view[1]), i0 = Math.round((held.x + g.L / 2) / g.h - 1), i1 = Math.round((p.x + g.L / 2) / g.h - 1), a = Math.min(i0, i1), b = Math.max(i0, i1);
  for (let i = Math.max(0, a); i <= Math.min(g.n - 1, b); i++) S.pot.V[i] = i1 === i0 ? e : held.e + (e - held.e) * (i - i0) / (i1 - i0);
  held.lo = Math.min(held.lo, a); held.hi = Math.max(held.hi, b); held.x = p.x; held.e = e;
  const now = performance.now(); if (now - lastLive > 40) { lastLive = now; const v = view.slice(); setPotential(S.pot, { live: true }); view = v; }
}
function letGo(e, cancel) {
  if (!held || e.pointerId !== held.id) return; const h = held; held = null; dirty = true;
  if (h.kind === "energy" && !cancel) {
    const p = pos(e); if (Math.hypot(p.px - h.px, p.py - h.py) > 8 || p.py < G.top - 8 || p.py > G.bot + 8) return;
    pushUndo(); S.sc.E = clamp(+p.e.toFixed(1), ...EPACK); scSync(); scThrow();
  }
  if (h.kind === "look" && !cancel) {
    const p = pos(e); if (Math.hypot(p.px - h.px, p.py - h.py) > 8 || p.py < G.top - 8) return;
    const Y = (e) => G.bot - (e - view[0]) / (view[1] - view[0]) * (G.bot - G.top), far = (q) => Math.abs((p.px > G.r ? q.y : Y(st.E[q.k])) - p.py); // by number in the margin, by level in the plot
    const hit = G.pills.reduce((a, b) => (far(b) < far(a) ? b : a)); if (far(hit) < 24) { setTab("mix"); showTab("wave"); toggle(hit.k); }
  }
  if (h.kind === "throw" && !cancel) { pushUndo(); S.packet = { ...S.packet, x0: +h.x0.toFixed(1), k: +h.k.toFixed(1) }; launch(); }
  if (h.kind === "draw") {
    const V = S.pot.V, a = clamp(h.lo, 0, g.n - 1), b = clamp(h.hi, 0, g.n - 1); // soften the hand-drawn part only
    for (let r = 0; r < 2; r++) { const c = V.slice(); for (let i = a + 4; i <= b - 4; i++) { let s = 0; for (let j = -4; j <= 4; j++) s += c[i + j]; V[i] = s / 9; } }
    for (let i = 0; i < V.length; i++) V[i] = +V[i].toFixed(4);
    setPotential(S.pot); syncAll();
  }
}
canvas.addEventListener("pointerup", (e) => letGo(e)); canvas.addEventListener("pointercancel", (e) => letGo(e, true));
/* turning the 3D wave: this layer covers only the wave, so the lower plot keeps its own taps and drags */
let spin = null, lastTap = 0, told = false;
const turnBy = (a, b) => { turned = [cam[0] + a, clamp(cam[1] + b, 0, Math.PI / 2)]; cam = turned.slice(); dirty = true; };
turn.addEventListener("pointerdown", (e) => { if (spin || e.button) return; spin = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; try { turn.setPointerCapture(e.pointerId); } catch (_) {} });
turn.addEventListener("pointermove", (e) => { if (!spin || e.pointerId !== spin.id) return; const a = e.clientX - spin.x, b = e.clientY - spin.y; spin.x = e.clientX; spin.y = e.clientY; spin.far += Math.hypot(a, b); if (spin.far > 4) turnBy(a * 0.008, b * 0.008); });
turn.addEventListener("pointerup", (e) => { if (!spin || e.pointerId !== spin.id) return; const tap = spin.far <= 4; spin = null; dirty = true; if (!tap) { if (!told) { told = true; say("Double-tap the wave to put the angle back."); } return; } if (e.timeStamp - lastTap < 400) { lastTap = 0; straighten(); } else lastTap = e.timeStamp; });
for (const n of ["pointercancel", "lostpointercapture"]) turn.addEventListener(n, (e) => { if (spin && e.pointerId === spin.id) spin = null; });
turn.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key]; if (d) { e.preventDefault(); turnBy(...d); } if (e.key === "Home") { e.preventDefault(); straighten(); } });

document.addEventListener("keydown", (e) => {
  if (e.target.matches("input[type=text]")) return;
  if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); $("#undo").click(); }
  if (e.key === " " && !e.target.matches("button,input")) { e.preventDefault(); $("#play").click(); }
});

/* ---------- scattering ----------
 * The packet runs on the same solver, on a line that grows ahead of it, so it never meets a wall. Nothing absorbs it.
 * scat() tells whether this mode is on; scat.* holds the run: a, b (target edges), k0, x0, ex (exact shares), left, inside, right, late, done. */
const EPACK = [0.3, 25], REACH = 400; // energies on offer, and how far out the line may grow
function scat() { return S.mode === "scatter"; }
const pct = (p) => { const v = 100 * p; return v >= 99.95 && p < 1 - 1e-6 && p < 0.9999 ? v.toFixed(2) + "%" : v >= 0.1 ? v.toFixed(1) + "%" : v >= 1e-4 ? +v.toPrecision(2) + "%" : v > 1e-9 ? "<0.0001%" : "0%"; };
$("#targets").innerHTML = SC.TARGETS.map((q) => {
  const p = scDefault(q.id).p, v = []; for (let i = 0; i <= 90; i++) v.push(SC.V(q, p, (i - 45) / 15 * (q.edge(p) * 0.45 + 0.6), 0.02));
  const lo = Math.min(...v), hi = Math.max(...v); return `<button class="chip" data-id="${q.id}"><svg viewBox="0 0 56 28" aria-hidden="true"><path d="M${v.map((e, i) => `${(1 + i * 0.6).toFixed(1)} ${(25 - 21 * (e - lo) / (hi - lo)).toFixed(1)}`).join("L")}"/></svg>${q.name}</button>`;
}).join("");
const now = (p) => (100 * p).toFixed(1) + "%";
function showMode() { // returns true when the sim just came back from scattering
  const on = scat(), was = $("#s-scat").hidden === false; $(".app").classList.toggle("scat", on);
  for (const id of ["#s-pot", "#s-wave", "#s-drive", "#s-measure", "#tabs", "#tool", "#count", "#restart", "#s-more"]) $(id).hidden = on;
  $("#s-scat").hidden = !on; $("#again").hidden = !on; $(on ? "#s-scat" : "#s-wave").append($("#showbox"));
  canvas.setAttribute("aria-label", on ? "Top: the wave function, colored by phase. Bottom: the target, and the share that gets through at each energy." : LABEL);
  if (was && !on) { g = null; re = im = cr = ci = undefined; peak = 0; held = null; } // the big scattering line is not a sandbox wave to carry over
  return was && !on;
}
const LABEL = canvas.getAttribute("aria-label");
function scEnter() { empty = false; held = null; tool = "look"; press("#tool", "look"); canvas.style.touchAction = "pan-y"; canvas.style.cursor = "pointer"; scSync(); scThrow(); press("#view", S.view); $("#speed").value = Math.log10(S.speed); view = goal.slice(); xv = xgoal.slice(); clearTimeout(sayT); $("#say").textContent = help(); }
function scSync() {
  const d = S.sc, q = scTarget(d.id); document.querySelectorAll("#targets .chip").forEach((b) => b.setAttribute("aria-pressed", b.dataset.id === d.id)); $("#scnote").textContent = q.note;
  $("#scparams").innerHTML = q.q.map((v) => `<div class="sl"><label for="c-${v.k}">${v.label}</label><input type="range" id="c-${v.k}" data-k="${v.k}" min="${v.min}" max="${v.max}" step="${v.step}" value="${d.p[v.k]}"><output>${fx(d.p[v.k])}</output></div>`).join("");
  $("#sce").value = d.E; $("#sceout").textContent = fx(d.E, 1); $("#scs").value = d.s; $("#scsout").textContent = fx(d.s, 1);
}
/* the line has 2m + 1 points at spacing h, always with x = 0 on it, so growing it adds points and moves none */
function scLine(m) {
  const h = 2 * XMAX / INTERVALS, old = g, a = re, b = im, q = scTarget(S.sc.id); g = QM.grid(2 * (m + 1) * h, 2 * (m + 1)); step = QM.makeStepper(g.n, g.h);
  V0 = Float64Array.from(g.x, (x) => SC.V(q, S.sc.p, x, h)); Vt = V0; re = new Float64Array(g.n); im = new Float64Array(g.n);
  if (scat.on) { const o = (g.n - old.n) / 2; re.set(a, o); im.set(b, o); }
}
function scThrow() {
  const d = S.sc, q = scTarget(d.id), h = 2 * XMAX / INTERVALS, edge = q.edge(d.p), k0 = Math.sqrt(2 * d.E), x0 = -(edge + 4.5 * d.s + 0.5);
  scat.on = false; scLine(Math.ceil((-x0 + 9 * d.s) / h)); QM.gaussian(g, x0, d.s, k0, re, im);
  Object.assign(scat, { on: true, done: false, k0, x0, edge, a: -edge, b: q.right ? Infinity : edge, ex: SC.shares(q, d.p, k0, d.s), dE: SC.spreadE(k0, d.s), one: SC.T(q, d.p, d.E) });
  t = 0; peak = 0; engine = "step"; const lo = Math.min(0, ...V0), W = Math.max(1, d.E - lo); Eref = d.E; dt = clamp(Math.sqrt(0.06 / W ** 3), 0.002, 0.01);
  // what to show: the start of the packet on the left and as much on the right; energies from the lowest V to the top of the packet
  const span = Math.ceil(edge + 7.5 * d.s + 0.5), hi = Math.max(1.35 * Math.max(...V0), d.E + 3 * scat.dE, 1), m = hi - lo; xgoal = [-span, span]; goal = [lo - 0.07 * m, hi + 0.04 * m];
  scat.key = ""; scCount(); scTable(); setPlaying(true); dirty = true;
}
function scAdvance(left) {
  const t0 = performance.now(), far = Math.round(2 / g.h), hot = (i) => re[i] * re[i] + im[i] * im[i] > 1e-10; // grow the line before anything that counts gets near its end
  if (scat.done) return;
  while (left > 1e-9) {
    if (hot(far) || hot(g.n - 1 - far)) { if (g.L / 2 > REACH) return scEnd(); scLine((g.n - 1) / 2 + Math.max(250, g.n >> 3)); }
    const d = Math.min(dt, left); step(re, im, V0, d, Eref); t += d; left -= d;
    if (performance.now() - t0 > 11) { slow = left > 0.05 * S.speed / 60; break; }
  }
  scCount(); if (scat.late < 1e-3 && scat.seen < 0.01) scEnd();
}
function scEnd() { scat.done = true; setPlaying(false); scCount(); scTable(); say(`${pct(scat.right)} got through and ${pct(scat.left)} bounced back.` + (scat.late > 0.002 ? ` ${pct(scat.late)} is still slowly on its way.` : "")); }
/* where the particle would be found now: left of the target, on it, right of it. Cells cut by an edge are shared out. */
function scCount() {
  let L = 0, R = 0, M = 0, v = 0; const { h, x, n } = g, e = scat.edge;
  for (let i = 0; i < n; i++) { const p = (re[i] * re[i] + im[i] * im[i]) * h, l = clamp((-e - x[i]) / h + 0.5, 0, 1), r = clamp((x[i] - e) / h + 0.5, 0, 1); L += p * l; R += p * r; M += p * (1 - l - r); if (x[i] > xgoal[0] && x[i] < xgoal[1]) v += p; }
  Object.assign(scat, { left: L, right: R, inside: Math.max(0, M), seen: v }); // seen: still inside the plot
  scat.late = scat.inside + Math.max(0, SC.notYet(-e, scat.x0, scat.k0, S.sc.s, t) - scat.ex.away); // not yet decided: on the target or still coming
}
const settled = () => scat.late < 0.005;
function scRows() { const s = settled(), e = scat.ex; return [[s ? "Got through" : "Right of it", scat.right, e.right], [s ? "Bounced back" : "Left of it", scat.left, e.left], ...(scat.edge ? [[s ? "Still on it" : "On the target", scat.inside, 0]] : [])]; } // name, this run, exact in the end
function scTable() {
  $("#odds").innerHTML = scRows().map(([n, p, e], i) => `<tr><th scope="row">${n}</th><td>${i < 2 ? pct(p) : now(p)}</td><td>${pct(e)}</td></tr>`).join("");
  const key = JSON.stringify(S.sc); if (key === scat.key) return; scat.key = key;
  $("#schint").innerHTML = `Exact is the average of <i>T</i>(<i>E</i>) over the packet's energies, ${fx(S.sc.E, 1)} give or take ${fx(scat.dE)}. A wave with exactly <i>E</i> = ${fx(S.sc.E, 1)} would get ${pct(scat.one)} through.` + (scat.ex.away > 0.001 ? ` ${pct(scat.ex.away)} of this packet starts out moving left, so it never meets the target and counts as left.` : "");
}
/* T(E) sampled finely, with each resonance peak pinned down so the line reaches its true height */
function scCurve(lo, hi) {
  const key = JSON.stringify([S.sc.id, S.sc.p, Math.round(hi * 50)]); if (scat.ck === key) return scat.cv; const q = scTarget(S.sc.id), f = (E) => SC.T(q, S.sc.p, E), N = 1500, v = [];
  for (let i = 1; i <= N; i++) { const E = hi * (i / N) ** 2; v.push([E, f(E)]); }
  for (let i = v.length - 2; i > 0; i--) if (v[i][1] > v[i - 1][1] && v[i][1] > v[i + 1][1]) { let a = v[i - 1][0], b = v[i + 1][0]; for (let j = 0; j < 40; j++) { const m = a + (b - a) * 0.382, n = a + (b - a) * 0.618; f(m) > f(n) ? (b = n) : (a = m); } v[i] = [(a + b) / 2, f((a + b) / 2)]; }
  scat.ck = key; return (scat.cv = v);
}
function scDraw(c, o) {
  const { l, r, y0, mid, top, bot, W, wide, X, Y, line } = o, d = S.sc, p0 = r + (wide ? 40 : 28), p1 = W - (wide ? 22 : 12), U = (v) => p0 + (p1 - p0) * v;
  // the numbers, beside the wave
  const all = scRows(), rows = (mid - y0) / all.length < 50 ? all.slice(0, 2) : all, ph = Math.min(wide ? 62 : 64, (mid - y0) / rows.length), big = clamp(ph * 0.42, 14, wide ? 26 : 20), x = r + (wide ? 24 : 12);
  rows.forEach(([n, p, e], i) => { const y = y0 + 6 + i * ph; txt(c, n, x, y + 6, FU(13), T.mute); txt(c, i < 2 ? pct(p) : now(p), x, y + 8 + big * 0.95, `600 ${i < 2 && pct(p).length > 6 ? big * 0.72 : big}px Inter, system-ui, sans-serif`, T.ink); const after = c.measureText(pct(p)).width + 10; if (i < 2) txt(c, "exact " + pct(e), wide ? x + Math.max(92, after) : x, wide ? y + 9 + big * 0.95 : y + 14 + big * 1.65, FU(wide ? 14 : 12), T.mute); });
  // the target
  c.save(); c.beginPath(); c.rect(l, top - 2, r - l, bot - top + 2); c.clip(); c.beginPath(); c.moveTo(l, bot + 9); c.lineTo(l, Y(SC.V(scTarget(d.id), d.p, xv[0], g.h)));
  const i0 = clamp(Math.floor((xv[0] + g.L / 2) / g.h) - 1, 0, g.n - 1), i1 = clamp(Math.ceil((xv[1] + g.L / 2) / g.h), 0, g.n - 1); for (let i = i0; i <= i1; i++) c.lineTo(X(g.x[i]), Y(V0[i]));
  c.lineTo(r, bot + 9); c.closePath(); c.fillStyle = T.hill; c.fill(); c.strokeStyle = T.ink; c.lineWidth = 1.8; c.stroke();
  c.restore(); c.strokeStyle = T.acc; c.lineWidth = 1.4; c.setLineDash([5, 4]); line(l, Y(d.E), p1, Y(d.E)); c.setLineDash([]); txt(c, `E = ${fx(d.E, 1)}`, l + 6, Y(d.E) - 10, FM(15), T.acc);
  // T(E) and the packet's energies, on the same energy axis
  c.save(); c.beginPath(); c.rect(p0 - 1, top - 2, p1 - p0 + 3, bot - top + 2); c.clip();
  const n = 160, E = (i) => view[1] * (i + 0.5) / n, w = (e) => { const k = Math.sqrt(2 * e); return SC.phi2(k, scat.k0, d.s) / k; }; let m = 0; for (let i = 0; i < n; i++) if (Math.abs(E(i) - d.E) < 3 * scat.dE) m = Math.max(m, w(E(i)));
  c.beginPath(); c.moveTo(p0, Y(0)); for (let i = 0; i < n; i++) c.lineTo(U(0.92 * Math.min(1, w(E(i)) / m)), Y(E(i))); c.lineTo(p0, Y(view[1])); c.closePath(); c.fillStyle = T.acc; c.globalAlpha = 0.22; c.fill(); c.globalAlpha = 1;
  c.beginPath(); scCurve(0, view[1]).forEach(([e, v], i) => (i ? c.lineTo(U(v), Y(e)) : c.moveTo(p0, Y(0)))); c.strokeStyle = T.ink; c.lineWidth = 2; c.lineJoin = "round"; c.stroke(); c.restore();
  c.fillStyle = T.acc; c.beginPath(); c.arc(U(scat.one), Y(d.E), 4, 0, TAU); c.fill();
  c.strokeStyle = T.mute; c.lineWidth = 1; line(p0 - 0.5, top - 2, p0 - 0.5, bot); c.strokeStyle = T.rule; line(p1 + 0.5, top - 2, p1 + 0.5, bot); c.strokeStyle = T.mute; line(p0, bot + 0.5, p1, bot + 0.5);
  txt(c, "0", p0, bot + 14, FU(13), T.mute, "center"); txt(c, "1", p1, bot + 14, FU(13), T.mute, "center"); txt(c, "T(E)", p0, top - 10, FM(16), T.ink); if (wide) txt(c, "packet", p1, top - 10, FU(13), T.acc, "right");
  txt(c, "V(x)", l + 2, top - 10, FM(16), T.ink);
  const q = nice(view[1] - view[0], (bot - top) / 42); for (let e = Math.ceil(view[0] / q) * q; e <= view[1]; e += q) { const y = Y(e); if (y < top + 6 || y > bot - 2) continue; c.strokeStyle = T.mute; line(l - 4, y, l, y); txt(c, minus(+e.toFixed(6)), l - 7, y, FU(13), T.mute, "right"); }
}
function setMode(v) {
  pushUndo(); S.mode = v; const n = hist.length; if (v === "scatter") { showMode(); scEnter(); } else { restore(JSON.stringify(S)); $("#say").textContent = help(); } setPlaying(true); hist.length = n;
  const app = $(".app"); if (app.getBoundingClientRect().top < 0 && app.scrollIntoView) app.scrollIntoView(); // the button sits low on the page: bring the plot and the new controls into view
  $(v === "scatter" ? "#toplay" : "#toscat").focus({ preventScroll: true });
}
$("#toscat").addEventListener("click", () => setMode("scatter")); $("#toplay").addEventListener("click", () => setMode("play"));
$("#targets").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (b) { pushUndo(); S.sc = scDefault(b.dataset.id); scSync(); scThrow(); } });
$("#scparams").addEventListener("input", (e) => { const k = e.target.dataset.k; pushUndo("c" + k); S.sc.p[k] = +e.target.value; e.target.nextElementSibling.textContent = fx(S.sc.p[k]); scThrow(); });
for (const [id, k] of [["#sce", "E"], ["#scs", "s"]]) $(id).addEventListener("input", (e) => { pushUndo("c" + k); S.sc[k] = +e.target.value; $(id + "out").textContent = fx(S.sc[k], 1); scThrow(); });
$("#again").addEventListener("click", scThrow);

/* ---------- theme, start ---------- */
function theme() { document.querySelectorAll("#probe i").forEach((e) => (T[e.dataset.t] = getComputedStyle(e).color)); const n = (s) => (s.match(/[\d.]+/g) || [128, 128, 128]).slice(0, 3).map(Number), b = n(T.panel); TINT = HUE.map((s) => `rgb(${n(s).map((v, i) => Math.round(v * 0.55 + b[i] * 0.45)).join()})`); dirty = true; }
const themeWatch = new MutationObserver(theme); themeWatch.observe(document.documentElement, { attributes: true });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", theme);
const sizeWatch = new ResizeObserver(() => (dirty = true)); sizeWatch.observe(canvas);
if (document.fonts) document.fonts.ready.then(() => (dirty = true));
function start(data) { // always opens on the double well; data is only there when a new version of the page replaces an open one
  theme(); if (data) { if (data.dim === 3) setDim(3); delete data.dim; } const old = data && data.pot && data.wave && data.v === 3;
  try { if (!old) throw 0; restore(JSON.stringify({ ...S, ...data })); } catch (_) { S = JSON.parse(BLANK); showMode(); pick("double"); }
  setTool("look"); setPlaying(!still.matches); requestAnimationFrame(frame);
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ ...S, dim }));
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
