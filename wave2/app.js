/* Wave sim V2: waves on any surface. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), box = $('cv'), UNIT = 80;   // brush sizes count 1/80 of the surface's radius, like the first sim's cells
  const cams = {}, ready = {};
  let id = '', mesh, sim, brush, skin, rim, still, ring = { lines: true, color: [0.95, 0.95, 0.95, 1], pos: new Float32Array(30000), count: 0 };
  let canvas, renderer, cam, running = !matchMedia('(prefers-reduced-motion: reduce)').matches, size = 7, least = 2, speed = 0.8, fade = 0.24, tool = 1, amp = 0.3, low = 0.3, owed = 0;
  let point = null, held = null, show = 0, seen = [];
  let open = false, playing = false, work = null, picks = [1, 1];   // harmonics: the panel is open; one is playing; the calculation under way; the numbers chosen
  const TALL = 2.4;   // how high a harmonic swings
  const HIGH = 0.05, MOST = 0.45 / HIGH;   // a wave of height 1 is drawn 0.05 of a radius tall; nothing is drawn or pulled taller than 0.45

  /* ---- the picture ---- */
  function makeRenderer(plain) {
    if (canvas) canvas.remove();
    const fresh = () => { canvas = document.createElement('canvas'); box.append(canvas); };
    fresh(); renderer = null;
    if (!plain) { try { renderer = W2.glRenderer(canvas); } catch { renderer = null; } if (renderer) canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); makeRenderer(true); }); else { canvas.remove(); fresh(); } }
    if (!renderer) renderer = W2.plainRenderer(canvas);
    fit();
  }
  function fit() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; const k = renderer.small ? Math.min(1, 620 / Math.max(w, h)) : Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); }
  function lens() {   // stand just far enough away for the whole surface to fit
    const a = W2.camera(cam, [1, 1, 0], 1); let w = 0, h = 0, d = 0;
    for (const i of seen) { const x = mesh.pos[3 * i], y = mesh.pos[3 * i + 1], z = mesh.pos[3 * i + 2]; w = Math.max(w, Math.abs(a.r[0] * x + a.r[1] * y)); h = Math.max(h, Math.abs(a.u[0] * x + a.u[1] * y + a.u[2] * z)); d = Math.max(d, a.e[0] * x + a.e[1] * y + a.e[2] * z); }
    return W2.camera(cam, [1.06 * w + 0.01, 1.06 * h + 0.01, d], box.clientWidth / box.clientHeight);
  }

  /* ---- choosing a surface ---- */
  function choose(k, equation) {
    const own = k === 'own', key = own ? 'own:' + equation : k;
    if (!own && !W2.SURFACES[k]) k = 'torus';
    if (!ready[key]) { const o = own ? { equation } : W2.SURFACES[k], m = o.make ? o.make() : W2.equationMesh(o.equation); ready[key] = { mesh: m, sim: W2.SurfaceSim(m), brush: W2.Brush(m) }; if (own) for (const q in ready) if (q.startsWith('own:') && q !== key) delete ready[q]; }
    id = k; ({ mesh, sim, brush } = ready[key]); sim.reset(); owed = 0; amp = low = 0.3; point = held = null;
    const top = !own && W2.SURFACES[k].top; cam = cams[key] || (cams[key] = { yaw: top ? -Math.PI / 2 : -1, pitch: top ? 1.15 : 0.6, zoom: 1 });
    still = new Float32Array(mesh.pos.length); W2.normals(mesh.pos, mesh.tri, still);
    skin = { mesh: true, pos: new Float32Array(mesh.pos), nrm: new Float32Array(still), val: new Float32Array(mesh.n), idx: mesh.tri, count: mesh.tri.length };
    const count = new Map(), edge = []; for (let q = 0; q < mesh.tri.length; q += 3) for (let j = 0; j < 3; j++) { const a = mesh.tri[q + j], b = mesh.tri[q + (j + 1) % 3]; if (mesh.fixed[a] && mesh.fixed[b]) { const e = Math.min(a, b) * mesh.n + Math.max(a, b); count.set(e, (count.get(e) || 0) + 1); } }
    for (const [e, c] of count) if (c === 1) for (const i of [Math.floor(e / mesh.n), e % mesh.n]) edge.push(mesh.pos[3 * i], mesh.pos[3 * i + 1], mesh.pos[3 * i + 2]);
    rim = { lines: true, color: [0.55, 0.57, 0.62, 1], pos: Float32Array.from(edge), count: edge.length / 3 };
    seen = Array.from({ length: Math.min(700, mesh.n) }, (_, i) => Math.floor(i * mesh.n / Math.min(700, mesh.n)));
    let len = 0; for (let q = 0; q < mesh.tri.length; q += 3) { const a = 3 * mesh.tri[q], b = 3 * mesh.tri[q + 1]; len += Math.hypot(mesh.pos[a] - mesh.pos[b], mesh.pos[a + 1] - mesh.pos[b + 1], mesh.pos[a + 2] - mesh.pos[b + 2]); }
    least = Math.max(2, Math.ceil(1.6 * UNIT * len / (mesh.tri.length / 3))); size = Math.max(size, least); $('brush').min = least;   // a brush narrower than the triangles would not make a clean wave
    playing = false; work = null; if (open) first(); else start(); sync();
  }
  // One ripple to begin with, at the middle of what you see.
  function start() { const h = middle(); if (h) sim.add(brush.bump(sim, h, size / UNIT), 1.6); }
  function middle() { const c = lens(); for (const [x, y] of [[0, 0], [0.2, -0.2], [-0.3, -0.3], [0.35, 0.1], [0, -0.5], [-0.5, 0], [0.5, -0.4], [0, 0.5]]) { const h = brush.hit(W2.ray(c, x, y), skin.pos); if (h) return h; } return null; }

  /* ---- harmonics ---- */
  const COUNT = 24, formula = () => id !== 'own' && W2.FORMULA[id], modes = () => sim.modes;
  function first() {   // open on a harmonic of this surface, or start working them out
    const F = formula(); picks = F ? [...F.first] : [2, 1]; sim.reset(); playing = false;
    if (!F && !modes()) work = W2.calculate(sim, COUNT + 1);   // one more, because a closed surface also has the shift of the whole
    else sing();
  }
  function calculateMore() {   // a little in every frame, so that the page stays alive
    const until = performance.now() + 20;
    try { while (performance.now() < until) { const r = work.next(); if (r.done) { work = null; sim.modes = r.value.slice(0, COUNT); sing(); return; } } }
    catch (e) { work = null; $('about').textContent = e.message; }
  }
  function sing() {
    const F = formula(); if (!F && !modes()) return;
    if (F) { const [lo, hi] = F.range[0](); picks[0] = Math.max(lo, Math.min(hi, picks[0])); const [a, b] = F.range[1](picks[0]); picks[1] = Math.max(a, Math.min(b, picks[1])); } else picks[0] = Math.max(1, Math.min(modes().length, picks[0]));
    held = null; sim.reset(); owed = 0; sim.add(F ? F.f(...picks, mesh) : modes()[picks[0] - 1].f, TALL); playing = true; amp = 0.7 * TALL; low = 1; sync();
  }
  function describe() {
    $('sing').setAttribute('aria-pressed', String(playing)); $('sing').textContent = playing ? 'Stop' : work ? 'Working it out\u2026' : 'Play a standing wave'; $('harmonics').hidden = !open; if (!open) return;
    const F = formula(), M = modes(), ready = F || M; for (const e of [$('one').parentNode, $('tworow')]) e.hidden = !ready; if (!ready) { if (work) $('about').textContent = 'No formula for this shape, so its harmonics are being worked out. This takes a few seconds.'; return; }
    const set = (e, [lo, hi], v) => { e.min = lo; e.max = hi; e.value = v; e.disabled = lo === hi; };
    $('tworow').hidden = !F; $('onename').textContent = F ? F.names[0] : 'Harmonic'; set($('one'), F ? F.range[0]() : [1, M.length], picks[0]); $('oneout').textContent = picks[0];
    if (F) { $('twoname').textContent = F.names[1]; set($('two'), F.range[1](picks[0]), picks[1]); $('twoout').textContent = picks[1]; }
    const k = F ? F.k(...picks, mesh) : M[picks[0] - 1].k, base = F ? F.lowest(mesh) : M[0].k;
    const twins = F ? [] : M.map((q, i) => i + 1).filter(i => i !== picks[0] && Math.abs(M[i - 1].k / k - 1) < 0.001);
    $('about').innerHTML = (F ? F.say(...picks) : 'Calculated from this surface') + `.<br><i>k</i> = ${k.toFixed(3)}, so ${(speed * k / (2 * Math.PI)).toFixed(2)} swings a second: ${k / base > 1.0005 ? (k / base).toFixed(2) + ' times the lowest' : 'the lowest'}.` + (twins.length ? ` Same frequency as harmonic ${twins.join(' and ')}, to 0.1%.` : '');
  }
  $('sing').onclick = () => { if (playing || work) { playing = open = false; work = null; sim.reset(); } else if (open) { if (formula() || modes()) sing(); else first(); } else { open = true; first(); } sync(); };
  for (const [e, i] of [['one', 0], ['two', 1]]) $(e).oninput = () => { picks[i] = +$(e).value; sing(); };

  /* ---- the clock ---- */
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - frame.last) / 1000 || 0)), c = lens(); frame.last = now;
    const hit = point && brush.hit(W2.ray(c, point.x, point.y), skin.pos);
    // The held patch rises to where the hand is. It is not in the solver yet: waves add, so the ones already there carry on.
    if (held) { held.age += dt; if (held.r !== size) { held.r = size; held.f = brush.bump(sim, held.hit, size / UNIT); } if (held.age > (held.touch ? 0.07 : 0)) held.now += (held.want - held.now) * (1 - Math.exp(-dt / 0.04)); }
    if (work) calculateMore();
    if (running) { sim.damp = playing ? 0 : fade / speed; owed += dt * speed / sim.dt; for (; owed >= 1; owed--) sim.step(); }
    let top = 0; const { u, prev } = sim, { pos, val } = skin;
    for (let i = 0; i < mesh.n; i++) { const v = val[i] = prev[i] + (u[i] - prev[i]) * owed + (held ? held.now * held.f[i] : 0); if (v > top) top = v; else if (-v > top) top = -v; }
    if (playing) top = TALL;   // a standing wave keeps one scale all the way through its swing
    amp += (Math.max(0.3, 0.6 * top) - amp) * 0.15;   // colours follow the biggest wave slowly, so that they don't flicker
    low = Math.max(Math.min(1, top), low + (0.3 - low) * 0.05);   // small waves are drawn taller, up to 3.3 times; tall ones and a pull are drawn as they are
    for (let i = 0; i < mesh.n; i++) { const v = HIGH * Math.max(-MOST, Math.min(MOST, val[i] / low)); pos[3 * i] = mesh.pos[3 * i] + v * still[3 * i]; pos[3 * i + 1] = mesh.pos[3 * i + 1] + v * still[3 * i + 1]; pos[3 * i + 2] = mesh.pos[3 * i + 2] + v * still[3 * i + 2]; }
    W2.normals(pos, mesh.tri, skin.nrm);
    // The ring shows under a mouse, under a pressed finger, and for a moment after a button changes its size.
    show -= dt; const where = held ? held.hit : point ? hit : show > 0 ? middle() : null;
    ring.count = 0; if (where) brush.ring(where, size / UNIT, pos, c.e.map(v => 0.006 * v), ring);
    renderer.draw([skin, rim, ring], c, 1 / amp);
    requestAnimationFrame(frame);
  }

  /* ---- hands ---- */
  function resize(k) { size = Math.max(least, Math.min(40, size + k)); show = 0.9; sync(); }
  const zoom = k => { cam.zoom = Math.max(0.5, Math.min(8, cam.zoom * k)); }, turn = (a, b) => { cam.yaw += a; cam.pitch = Math.max(-1.57, Math.min(1.57, cam.pitch + b)); };
  const place = e => { const r = box.getBoundingClientRect(); return { x: 2 * (e.clientX - r.left) / r.width - 1, y: 1 - 2 * (e.clientY - r.top) / r.height, touch: e.pointerType === 'touch' }; };
  // Take hold of the patch under the pointer. It comes up by 1 (or down, with the other tool), and then follows the
  // hand: dragging up the screen pulls it out of the surface, dragging down pushes it in. It keeps up
  // with the hand at first, and then rises less and less towards the most it can.
  function grab(e, sign) {
    const c = lens(), h = brush.hit(W2.ray(c, point.x, point.y), skin.pos); if (!h) return false;
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], d = W2.ray(c, 0, 1).dir, i = 3 * h.i;
    const pixel = 2 / box.clientHeight * (c.dist - dot(c.e, h.p)) * dot(d, c.u) / -dot(d, c.e);   // the size of a pixel at that depth
    held = { hit: h, r: size, f: brush.bump(sim, h, size / UNIT), sign, y: e.clientY, now: 0, want: MOST * Math.tanh(sign / MOST), age: 0, touch: point.touch, gain: pixel / HIGH / Math.max(0.5, dot([still[i], still[i + 1], still[i + 2]], c.u)) };
    return true;
  }
  const pull = e => { held.want = MOST * Math.tanh((held.sign + (held.y - e.clientY) * held.gain) / MOST); };
  const letGo = () => { if (held) { sim.add(held.f, held.want); if (playing) { playing = false; sync(); } } held = null; };   // from rest, at the height it was held
  const down = new Map(); let turning = false, gap = 0;
  const pair = () => { const [a, b] = [...down.values()]; return [Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2]; };
  box.addEventListener('pointerdown', e => {
    box.setPointerCapture(e.pointerId); down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (down.size > 1) { if (held && held.age > 0.4) letGo(); held = null; turning = true; point = null; gap = pair()[0]; return; }   // a second finger soon after the first was meant to turn
    point = place(e); turning = e.shiftKey || !grab(e, e.button === 2 ? -tool : tool); if (turning) point = null;
  });
  box.addEventListener('pointermove', e => {
    const p = down.get(e.pointerId); if (!p) { if (e.pointerType !== 'touch') point = place(e); return; }
    const old = down.size > 1 ? pair() : null, dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (old) { const now = pair(); if (gap > 0 && now[0] > 0) zoom(now[0] / gap); gap = now[0]; turn(-(now[1] - old[1]) * 0.008, (now[2] - old[2]) * 0.008); }
    else if (turning) turn(-dx * 0.008, dy * 0.008); else { point = place(e); if (held) pull(e); }
  });
  const lift = e => {
    if (!down.delete(e.pointerId)) return;
    if (e.type === 'pointerup' || held && held.age > 0.4) letGo(); held = null;
    if (!down.size) { turning = false; point = e.pointerType === 'touch' || e.type === 'pointercancel' ? null : place(e); }
  };
  box.addEventListener('pointerup', lift); box.addEventListener('pointercancel', lift);
  box.addEventListener('pointerleave', () => { if (!down.size) point = null; });
  box.addEventListener('contextmenu', e => e.preventDefault());

  // Scrolling up makes the brush larger, one size for each click of a wheel. Up means that your finger or the wheel
  // moves away from you, also on a trackpad set to move the page along with your fingers: the same rule as in wave.js.
  let rolled = 0, flip = 1, lastRoll = -1e9;
  box.addEventListener('wheel', e => {
    e.preventDefault(); if (e.ctrlKey) { zoom(Math.exp(-e.deltaY * 0.01)); return; }   // a pinch on a trackpad, or Ctrl and the wheel
    if (e.timeStamp - lastRoll > 250) { const click = e.deltaMode === 1 || (e.wheelDeltaY && Math.abs(e.wheelDeltaY) % 120 === 0); flip = e.webkitDirectionInvertedFromDevice === undefined ? (click ? 1 : -1) : e.webkitDirectionInvertedFromDevice ? -1 : 1; rolled = 0; }
    lastRoll = e.timeStamp; rolled -= flip * Math.max(-1, Math.min(1, e.deltaY * (e.deltaMode ? 0.4 : 0.01)));
    const n = Math.trunc(rolled * 1.01); if (n) { rolled -= n; resize(n); }
  }, { passive: false });
  // The two size buttons: a tap changes one size, holding keeps going.
  for (const [b, k] of [['less', -1], ['more', 1]]) { let timer = 0; const stop = () => { clearTimeout(timer); timer = 0; }, go = wait => { resize(k); timer = setTimeout(() => go(70), wait); }; $(b).onpointerdown = e => { stop(); if (!e.button) go(350); }; for (const t of ['pointerup', 'pointerleave', 'pointercancel']) $(b).addEventListener(t, stop); $(b).onclick = e => { if (!e.detail) resize(k); }; $(b).oncontextmenu = e => e.preventDefault(); }
  function sync() {
    $('pico').setAttribute('d', running ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z'); $('play').setAttribute('aria-label', running ? 'Pause' : 'Play');
    document.querySelectorAll('#tool button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === tool)));
    document.querySelectorAll('#surfaces button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === id)));
    $('brush').value = $('brushout').textContent = size; $('cout').textContent = speed.toFixed(2); $('dampout').textContent = fade.toFixed(2); describe();
  }
  $('play').onclick = () => { running = !running; sync(); }; $('calm').onclick = () => { held = null; playing = false; sim.reset(); sync(); };
  $('tool').onclick = e => { if (e.target.dataset.v) { tool = +e.target.dataset.v; sync(); } };
  $('brush').oninput = e => resize(e.target.value - size); $('c').oninput = e => { speed = +e.target.value; sync(); }; $('damp').oninput = e => { fade = +e.target.value; sync(); };
  if (matchMedia('(hover: none)').matches) $('hint').textContent = 'Drag beside the surface to turn it, or use two fingers to turn and zoom.';
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|BUTTON/.test(e.target.tagName)) return;
    const t = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (t && e.target === box) { e.preventDefault(); turn(...t); } else if (e.code === 'Space') { e.preventDefault(); $('play').click(); }
    else if (e.key === 'r') sim.reset(); else if (e.key === '[') resize(-1); else if (e.key === ']') resize(1); else if (e.key === '+' || e.key === '=') zoom(1.15); else if (e.key === '-') zoom(1 / 1.15);
  });

  /* ---- the menu ---- */
  const chip = (k, name) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.k = k; b.textContent = name; b.onclick = () => { history.replaceState(null, '', '#' + k); pick(k); }; $('surfaces').append(b); };
  for (const k in W2.SURFACES) chip(k, W2.SURFACES[k].name); chip('own', 'Your own');
  const complain = t => { $('error').textContent = t; $('error').hidden = !t; };
  function own() { try { choose('own', $('equation').value); complain(''); } catch (e) { complain(e.message); } }
  function pick(k) { $('typed').hidden = k !== 'own'; complain(''); if (k === 'own') own(); else choose(k); }
  $('typed').onsubmit = e => { e.preventDefault(); own(); $('equation').blur(); };
  const fromHash = () => { const k = location.hash.slice(1); pick(k === 'own' || W2.SURFACES[k] ? k : 'torus'); };
  addEventListener('hashchange', fromHash);

  new ResizeObserver(fit).observe(box); makeRenderer(/plain/.test(location.search)); fromHash(); sync(); requestAnimationFrame(frame);
  W2.page = { get playing() { return playing; }, get working() { return !!work; }, get picks() { return picks; }, get size() { return size; }, get cam() { return cam; }, get sim() { return sim; }, get mesh() { return mesh; }, reach: (x, y) => !!brush.hit(W2.ray(lens(), x, y), skin.pos), get held() { return held && held.now; }, get skin() { return skin.pos; }, get still() { return still; }, get ring() { return ring.count; }, get by() { return renderer.name; }, get id() { return id; } };
})();
