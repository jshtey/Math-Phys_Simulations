/* The blank place: an empty snowfield where you build your own park, with an orange outline and a few big hills around it, or ski the made-up practice park.
   It is its own small ground with its own Park. While you are there it stands in for the mountain, so skiing, building and tricks work as they always do. Loaded after build.js and tools.js.
   Made up: the shape of the hills and the slope, 13 degrees, a usual slope for a terrain park. */
{
const S = window.SIM, F = S.F, T3 = THREE, { cos, sin, exp, abs, min, max, hypot } = Math, soft = f => { f = min(1, max(0, f)); return f * f * (3 - 2 * f); }, X = 9000, Z = 9000, LONG = 200, HALF = 40, M = 0.23;
let real = null, back = null, kind = '';
const HILLS = [[30, -92, 15, 24], [36, 96, 19, 27], [112, -98, 21, 28], [118, 92, 15, 23], [190, -90, 12, 22], [186, 98, 17, 26], [-34, 0, 5, 16]];
function ground(plan) {
  const L = Object.create(Land.prototype), d = 2, w = 256, h = 181, a = new Float32Array(w * h), end = plan === 'practice' ? 430 : 215, x0 = X - 90, z0 = Z - (h - 1) * d / 2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = x0 + i * d - X, t = z0 + j * d - Z; let y = 1000 - M * (s < -10 ? -10 : s < end ? s : end + 30 * (1 - exp(-(s - end) / 30))); for (const [u, v, H, R] of HILLS) y += H * exp(-((s - u) ** 2 + (t - v) ** 2) / (2 * R * R)) * (u < 0 ? 1 : soft((abs(t) - HALF - 4) / 26)); a[j * w + i] = y; }
  Object.assign(L, { a, x0, z0, d, w, h, blank: plan, moguls: null, stumps: [], runs: [], trees: { n: 0, x: [], z: [], h: [] }, cells: new Map(), map: { buildings: [], roads: [], water: [], runs: [], boundary: [] }, groom: new Uint8Array(w * h).fill(255) });
  L.open = (x, z) => L.height(min(x0 + (w - 1) * d - 0.02, max(x0, x)), min(z0 + (h - 1) * d - 0.02, max(z0, z))); L.known = () => true; L.forest = () => 0; L.coarse = (x, z) => L.open(x, z);
  L.park = new Park(L, plan === 'practice' ? 'practice' : 'none', { X0: X, Z0: Z, DIR: 0 }); return L;
}
/** The posts and the band around the place to build in */
function outline(V, L) { const P = [], post = (s, t, h, w, l, c) => P.push([new T3.BoxGeometry(l, h, w), s, t, h / 2, c]), y = (s, t) => L.height(X + s, Z + t), g = new T3.Group(), one = (geo, s, t, up, c, tilt = 0) => { const m = new T3.Mesh(geo, new T3.MeshLambertMaterial({ color: c })); m.position.set(X + s, y(s, t) + up, Z + t); m.rotation.z = tilt; m.castShadow = true; g.add(m); };
  for (const t of [-HALF, HALF]) for (let s = 0; s < LONG; s += 10) { post(s, t, 1.4, 0.1, 0.1, 0xd9480f); one(new T3.BoxGeometry(10.2, 0.35, 0.04), s + 5, t, 1.05, 0xff6a13, -Math.atan(M)); } for (const s of [0, LONG]) for (let t = -HALF; t < HALF; t += 10) one(new T3.BoxGeometry(0.5, 0.06, 7), s, t + 5, 0.04, 0xff6a13, -Math.atan(M)); for (const [q, s, t, up, c] of P) one(q, s, t, up, c); return g; }
F.blank = { get on() { return !!real; }, get kind() { return kind; }, X, Z, LONG, HALF,
  enter(plan = 'own') { if (real) F.blank.leave(true); const c = S.view.cam, d = c.getWorldDirection(new T3.Vector3()); back = S.mode === 'fly' ? [c.position.toArray(), c.position.clone().add(d).toArray()] : null; real = S.land; kind = plan; const L = ground(plan); S.land = L; S.view.blankOn(L, plan === 'own' ? outline(S.view, L) : null); F.rewall(); document.body.classList.add('blank'); if (F.blankSwap) F.blankSwap(plan); S.flyTo([X - 40, 1000 + 34, Z + 6], [X + 60, 1000 - 16, Z]); },
  /** Back to the mountain. stay: do not move the camera, something else will */
  leave(stay) { if (!real) return; if (S.mode === 'ski') S.go('fly'); if (F.blankSwap) F.blankSwap(''); S.land = real; real = null; kind = ''; S.view.blankOff(); F.rewall(); document.body.classList.remove('blank'); if (!stay) back ? S.flyTo(...back) : S.home(); } };
const s0 = F.shown; F.shown = k => { if (real && ['Map', 'Lifts', 'Runs', 'Park', 'Snow'].includes(k)) F.blank.leave(); if (s0) s0(k); };
}
