/* The blank place: an empty snowfield where you build your own park, with an orange outline and a few big hills around it, or ski the made-up practice park.
   It is its own small ground with its own Park (field.js). While you are there it stands in for the mountain, so skiing, building and tricks work as they always do. Loaded after build.js and tools.js.
   Made up: the shape of the hills and the slope, 13 degrees. */
{
const S = window.SIM, F = S.F, T3 = THREE, { X, Z, LONG, HALF, M } = Field;
let real = null, back = null, kind = '';
/** The posts and the band around the place to build in */
function outline(V, L) { const P = [], post = (s, t, h, w, l, c) => P.push([new T3.BoxGeometry(l, h, w), s, t, h / 2, c]), y = (s, t) => L.height(X + s, Z + t), g = new T3.Group(), one = (geo, s, t, up, c, tilt = 0) => { const m = new T3.Mesh(geo, new T3.MeshLambertMaterial({ color: c })); m.position.set(X + s, y(s, t) + up, Z + t); m.rotation.z = tilt; m.castShadow = true; g.add(m); };
  for (const t of [-HALF, HALF]) for (let s = 0; s < LONG; s += 10) { post(s, t, 1.4, 0.1, 0.1, 0xd9480f); one(new T3.BoxGeometry(10.2, 0.35, 0.04), s + 5, t, 1.05, 0xff6a13, -Math.atan(M)); } for (const s of [0, LONG]) for (let t = -HALF; t < HALF; t += 10) one(new T3.BoxGeometry(0.5, 0.06, 7), s, t + 5, 0.04, 0xff6a13, -Math.atan(M)); for (const [q, s, t, up, c] of P) one(q, s, t, up, c); return g; }
F.blank = { get on() { return !!real; }, get kind() { return kind; }, X, Z, LONG, HALF,
  enter(plan = 'own') { if (real) F.blank.leave(true); const c = S.view.cam, d = c.getWorldDirection(new T3.Vector3()); back = S.mode === 'fly' ? [c.position.toArray(), c.position.clone().add(d).toArray()] : null; real = S.land; kind = plan; const L = plan === 'hill' ? Hill.ground() : plan === 'pipes' || plan === 'jumps' ? Field.endless(plan) : Field.ground(plan); S.land = L; S.view.blankOn(L, plan === 'own' ? outline(S.view, L) : null); F.rewall(); document.body.classList.add('blank'); if (F.blankSwap) F.blankSwap(plan); if (L.endless) { document.body.classList.add('endless'); F.park(plan === 'hill' ? 'hill' : plan === 'pipes' ? 'pipe' : 'jumps'); } else S.flyTo([X - 40, 1000 + 34, Z + 6], [X + 60, 1000 - 16, Z]); },
  /** Back to the mountain. stay: do not move the camera, something else will */
  leave(stay) { if (!real) return; if (S.mode === 'ski') S.go('fly'); if (F.blankSwap) F.blankSwap(''); S.land = real; real = null; kind = ''; S.view.blankOff(); F.rewall(); document.body.classList.remove('blank', 'endless', 'leap'); if (!stay) back ? S.flyTo(...back) : S.home(); } };
document.getElementById('back').addEventListener('click', e => { e.currentTarget.blur(); F.blank.leave(); S.show(''); });
const s0 = F.shown; F.shown = k => { if (real && ['Map', 'Lifts', 'Runs', 'Park', 'Snow'].includes(k)) F.blank.leave(); if (s0) s0(k); };
}
