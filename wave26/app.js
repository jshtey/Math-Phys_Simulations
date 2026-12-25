/* Wave sim V2.6: V2.5 with the sound that each surface would make.
   This starts as a copy of wave25/app.js; the Chladni view is in stage.js and the sound in sound.js. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), box = $('cv'), UNIT = 80;   // brush sizes count 1/80 of the surface's radius, like the first sim's cells
  const cams = {}, ready = {};
  let id = '', mesh, sim, brush, skin, rim, still, ring = { lines: true, color: [0.95, 0.95, 0.95, 1], pos: new Float32Array(30000), count: 0 };
  let canvas, renderer, cam, running = !matchMedia('(prefers-reduced-motion: reduce)').matches, size = 7, least = 2, speed = 0.8, fade = 0.24, tool = 1, amp = 0.3, low = 0.3, owed = 0;
  let point = null, held = null, show = 0, seen = [];
  let eq = 'membrane', edge = 'free', stiff = 1.6, tension = 0.64, mass = 6, spread = 0.01, young = 5.3;   // the equation, and its sliders (stiff counts thousandths, with rho h = 1)
  let ownText = '', view = '', plate = null, job = null, stale = false;   // plate: the mode sum that runs when the equation bends (null for V2's triangles); job: its modes being worked out
  let open = false, playing = false, work = null, picks = [1, 1];   // harmonics: the panel is open; one is playing; the calculation under way; the numbers chosen
  const TALL = 2.4;   // how high a harmonic swings
  const NU = 0.3, KMAX = 45, bends = () => !!W2.EQUATIONS[eq].flat;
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
    if (bends() && !(W2.SURFACES[k] || {}).plate) k = 'square'; const own = k === 'own', key = own ? 'own:' + equation : k;
    if (!own && !W2.SURFACES[k]) k = 'torus';
    if (!ready[key]) { const o = own ? { equation } : W2.SURFACES[k], m = o.make ? o.make() : W2.equationMesh(o.equation); ready[key] = { mesh: m, sim: W2.EquationSim(m), brush: W2.Brush(m) }; if (own) for (const q in ready) if (q.startsWith('own:') && q !== key) delete ready[q]; }
    id = k; ({ mesh, sim, brush } = ready[key]); sim.reset(); owed = 0; amp = low = 0.3; point = held = null;
    const top = !own && W2.SURFACES[k].top; cam = cams[key] || (cams[key] = { yaw: top ? -Math.PI / 2 : -1, pitch: top ? 1.15 : 0.6, zoom: 1 });
    still = new Float32Array(mesh.pos.length); W2.normals(mesh.pos, mesh.tri, still);
    skin = { mesh: true, pos: new Float32Array(mesh.pos), nrm: new Float32Array(still), val: new Float32Array(mesh.n), idx: mesh.tri, count: mesh.tri.length };
    const count = new Map(), edge = []; for (let q = 0; q < mesh.tri.length; q += 3) for (let j = 0; j < 3; j++) { const a = mesh.tri[q + j], b = mesh.tri[q + (j + 1) % 3]; { const e = Math.min(a, b) * mesh.n + Math.max(a, b); count.set(e, (count.get(e) || 0) + 1); } }
    for (const [e, c] of count) if (c === 1) for (const i of [Math.floor(e / mesh.n), e % mesh.n]) edge.push(mesh.pos[3 * i], mesh.pos[3 * i + 1], mesh.pos[3 * i + 2]);
    rim = { lines: true, color: [0.55, 0.57, 0.62, 1], pos: Float32Array.from(edge), count: edge.length / 3 };
    seen = Array.from({ length: Math.min(700, mesh.n) }, (_, i) => Math.floor(i * mesh.n / Math.min(700, mesh.n)));
    let len = 0; for (let q = 0; q < mesh.tri.length; q += 3) { const a = 3 * mesh.tri[q], b = 3 * mesh.tri[q + 1]; len += Math.hypot(mesh.pos[a] - mesh.pos[b], mesh.pos[a + 1] - mesh.pos[b + 1], mesh.pos[a + 2] - mesh.pos[b + 2]); }
    least = Math.max(bends() ? 6 : 2, Math.ceil(1.6 * UNIT * len / (mesh.tri.length / 3))); size = Math.max(size, least); $('brush').min = least;   // a brush narrower than the triangles would not make a clean wave
    playing = false; work = null; plate = null; job = null; setPull(); sound.sync();
    if (bends()) build(); else if (open) first(); else start(); sync();
  }
  /* ---- the equations that bend: a sum of the plate's own modes, from plate.js ---- */
  const free = () => eq === 'plate' && edge === 'free', limp = () => eq === 'drumhead' && !stiff && !tension;
  function build() {   // work the modes out, a little in every frame; what is moving carries on meanwhile
    stale = false; const shape = W2.SURFACES[id].plate, key = 'P' + id;
    // With free edges and no tension the shapes don't depend on D: only the clock does.
    if (eq === 'stretchy') { if (ready['S' + id]) { rescale(ready['S' + id]); adopt(ready['S' + id]); } else { job = { key: 'S' + id, run: flatSkin(id) }; describe(); } return; }
    if (free() && ready[key]) { rescale(ready[key]); adopt(ready[key]); return; }
    const D = stiff / 1000; if (limp()) return;
    job = { key: free() ? key : '', run: W2.plateModes(shape, free() ? { nu: NU, D: 1, kmax: KMAX } : { nu: NU, held: true, T: eq === 'drumhead' ? tension : 0, D, kmax: KMAX }) }; describe();
  }
  // A flat skin's own shapes don't depend on its tension either. The sound uses them for the plain membrane too.
  function* flatSkin(k) { return ready['S' + k] || (ready['S' + k] = yield* W2.plateModes(W2.SURFACES[k].plate, { nu: NU, held: true, T: 1, D: 0, kmax: KMAX })); }
  function rescale(P) { if (eq === 'stretchy') { for (const m of P.modes) m.w2 = tension * m.k * m.k; return; } for (const m of P.modes) { m.unit = m.unit ?? m.w2; m.w2 = m.unit * stiff / 1000; } }
  function adopt(P) {
    const old = plate, s = (eq === 'stretchy' ? W2.StretchSim : W2.PlateSim)(P, ready[id].xy || (ready[id].xy = Float64Array.from({ length: 2 * mesh.n }, (_, i) => mesh.pos[3 * (i >> 1) + i % 2])));
    if (old && old.P.held === P.held) { s.q = P.split(old.P.mix(old.q)); s.v = P.split(old.P.mix(old.v)); }   // the same surface, moving on under a new law
    plate = s; elastic(); sound.sync(); if (held) held.f = bump(held.hit);
    const seat = P.modes.filter(m => m.w2 > 0 && !m.twin).slice(0, 40); plate.list = seat;
    if (old && old.P.held === P.held) { if (playing) sing(); else sync(); } else if (open) first(); else { start(); sync(); }
  }
  // How much the skin tightens for a given stretch, in the picture's units: it depends on the real size.
  function elastic() { if (plate && eq === 'stretchy') { const S = plate.P.shape; plate.beta = W2.stretch(young, S.r ? Math.PI : 4 * S.a * S.b, sound.reach) * sound.lift ** 2 / sound.unit; } }
  function buildMore() { const until = performance.now() + 20; while (job && performance.now() < until) { const r = job.run.next(); if (r.done) { const { key } = job; job = null; if (key) { ready[key] = r.value; rescale(r.value); } adopt(r.value); if (stale) build(); } } }
  const changed = () => { if (!plate) { if (!job && bends()) build(); } else if (limp()) return; else if (free() || eq === 'stretchy') { rescale(plate.P); elastic(); if (playing) sing(); } else if (job) stale = true; else build(); };
  // What the brush lifts. On a plate it is the same bump, as a sum of the plate's modes; near a held edge it is flattened to meet the edge.
  function bump(h) {
    h.wide = size / UNIT; if (!plate) return brush.bump(sim, h, h.wide);
    h.q = plate.shape(mound(h, plate.P.held, plate.P.shape)); return plate.heights(new Float64Array(mesh.n), h.q);
  }
  function mound(h, held, S) {
    const r = h.wide, [X, Y] = h.p, foot = Math.exp(-4.5), soft = d => d <= 0 ? 0 : 1 - Math.exp(-((d / (0.6 * r)) ** 2));
    return (x, y) => { const e = Math.exp(-((x - X) ** 2 + (y - Y) ** 2) / (2 * r * r)); return e < foot ? 0 : (e - foot) / (1 - foot) * (held ? S.r ? soft(1 - Math.hypot(x, y)) : soft(S.a - Math.abs(x)) * soft(S.b - Math.abs(y)) : 1); };
  }
  const release = (h, f, k) => { if (plate) plate.add(h.q, k); else if (eq === 'heat') for (let i = 0; i < mesh.n; i++) { sim.u[i] += k * f[i]; sim.prev[i] += k * f[i]; } else sim.add(f, k); if (h) { const S = id !== 'own' && W2.SURFACES[id].plate; sound.strike(S ? mound(h, !free(), S) : f, k); } };
  const calm = () => { sim.reset(); if (plate) plate.reset(); };
  // One ripple to begin with, at the middle of what you see.
  function start() { const h = middle(); if (h) release(h, bump(h), eq === 'stretchy' ? 6 : 1.6); }   // a stretchy skin needs a big one to show what it does
  function middle() { const c = lens(); for (const [x, y] of [[0, 0], [0.2, -0.2], [-0.3, -0.3], [0.35, 0.1], [0, -0.5], [-0.5, 0], [0.5, -0.4], [0, 0.5]]) { const h = brush.hit(W2.ray(c, x, y), skin.pos); if (h) return h; } return null; }

  /* ---- harmonics ---- */
  const COUNT = 24, formula = () => !bends() && id !== 'own' && W2.FORMULA[id], modes = () => bends() ? plate && plate.list : sim.modes;
  function first() {   // open on a harmonic of this surface, or start working them out
    const F = formula(); picks = F ? [...F.first] : [bends() ? 6 : 2, 1]; calm(); playing = false; if (bends() && !plate) return;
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
    held = null; calm(); owed = 0; playing = true;
    if (plate) { const j = plate.P.modes.indexOf(modes()[picks[0] - 1]), q = new Float64Array(plate.q.length); q[j] = 1; let top = 0; for (const v of plate.heights(new Float64Array(mesh.n), q)) top = Math.abs(v) > Math.abs(top) * (1 + 1e-9) ? v : top; plate.add(q, TALL / top); const { P } = plate; sound.ring(V => V.P === P && [V.list.indexOf(j), TALL / top]); }
    else release(null, F ? F.f(...picks, mesh) : modes()[picks[0] - 1].f, TALL);
    if (!plate) sound.ring(V => note(V, F)); amp = 0.7 * TALL; low = 1; sync();
  }
  // The same standing wave among the modes that are heard: which one, and how much of it reaches the height TALL.
  function note(V, F) {
    if (!V.flat) { const k = F ? F.k(...picks, mesh) : sim.modes[picks[0] - 1].k; let j = 0; V.k.forEach((v, i) => { if (Math.abs(v - k) < Math.abs(V.k[j] - k) - 1e-9) j = i; }); return Math.abs(V.k[j] / k - 1) < 0.01 && [j, TALL / V.unit[j]]; }
    const { shape, modes } = V.P, [m, n] = picks; if (!shape.r) { const j = V.list.findIndex(i => modes[i].name[0] === m && modes[i].name[1] === n); return j >= 0 && [j, TALL * Math.sqrt(shape.a * shape.b)]; }
    const k = W2.besselZero(m, n); let top = 0; for (let i = 0; i <= 400; i++) top = Math.max(top, Math.abs(W2.besselJ(m, k * i / 400))); const j = V.list.findIndex(i => modes[i].m === m && !modes[i].twin && Math.abs(modes[i].k / k - 1) < 1e-3); return j >= 0 && [j, TALL * Math.sqrt(m ? Math.PI / 2 : Math.PI) * Math.abs(W2.besselJ(m + 1, k)) / top];
  }
  // Klein-Gordon: the pull back, in the clock of the triangles. With a very slow c the wave speed stops at what the steps can hold.
  function setPull() { if (eq === 'kg') speed = Math.max(speed, mass / W2.MOST_PULL); sim.mu2 = eq === 'kg' ? (mass / speed) ** 2 : 0; }
  const rate = k => Math.hypot(speed * k, eq === 'kg' ? mass : 0);
  function describe() {
    $('sing').setAttribute('aria-pressed', String(playing)); $('sing').textContent = playing ? 'Stop' : work || open && job ? 'Working it out\u2026' : 'Play a standing wave'; $('harmonics').hidden = !open; if (!open) return;
    const F = formula(), M = modes(), ready = F || M; for (const e of [$('one').parentNode, $('tworow')]) e.hidden = !ready; if (!ready) { $('about').textContent = bends() && job ? 'The plate’s own modes are being worked out.' : ''; if (work) $('about').textContent = 'No formula for this shape, so its harmonics are being worked out. This takes a few seconds.'; return; }
    const set = (e, [lo, hi], v) => { e.min = lo; e.max = hi; e.value = v; e.disabled = lo === hi; };
    $('tworow').hidden = !F; $('onename').textContent = F ? F.names[0] : plate ? 'Mode' : 'Harmonic'; set($('one'), F ? F.range[0]() : [1, M.length], picks[0]); $('oneout').textContent = picks[0];
    if (F) { $('twoname').textContent = F.names[1]; set($('two'), F.range[1](picks[0]), picks[1]); $('twoout').textContent = picks[1]; }
    if (plate) {
      const m = M[picks[0] - 1], w = Math.sqrt(m.w2), low = Math.sqrt(M[0].w2), square = plate.P.modes.some(o => o.twin && Math.abs(o.w2 / m.w2 - 1) < 1e-9), same = M.map((o, i) => i + 1).filter(i => i !== picks[0] && Math.abs(M[i - 1].w2 / m.w2 - 1) < 1e-6);
      $('about').innerHTML = `Calculated from the energy of ${eq === 'stretchy' ? 'the tension, for small swings' : 'bending' + (eq === 'drumhead' ? ' and tension' : '')}, with the edge ${free() ? 'free' : 'held'}.<br>${(w / (2 * Math.PI)).toFixed(2)} swings a second: ${picks[0] > 1 ? (w / low).toFixed(2) + ' times the lowest' : 'the lowest'}.` + (square ? ' The same shape, turned, has this frequency too.' : same.length ? ` Same frequency as mode ${same.join(' and ')}.` : ''); return;
    }
    const k = F ? F.k(...picks, mesh) : M[picks[0] - 1].k, base = F ? F.lowest(mesh) : M[0].k;
    const twins = F ? [] : M.map((q, i) => i + 1).filter(i => i !== picks[0] && Math.abs(M[i - 1].k / k - 1) < 0.001);
    $('about').innerHTML = (F ? F.say(...picks) : 'Calculated from this surface') + `.<br><i>k</i> = ${k.toFixed(3)}, so ` + (eq === 'heat' ? `it fades to 37% in ${(1 / (spread * k * k)).toFixed(1)} s, without swinging.` : `${(rate(k) / (2 * Math.PI)).toFixed(2)} swings a second: ${k / base > 1.0005 ? (rate(k) / rate(base)).toFixed(2) + ' times the lowest' : 'the lowest'}.`) + (twins.length ? ` Same frequency as harmonic ${twins.join(' and ')}, to 0.1%.` : '');
  }
  $('sing').onclick = () => { if (playing || work || open && job) { playing = open = false; work = null; calm(); } else if (open) { if (formula() || modes()) sing(); else first(); } else { open = true; first(); } sync(); };
  for (const [e, i] of [['one', 0], ['two', 1]]) $(e).oninput = () => { picks[i] = +$(e).value; sing(); };

  /* ---- the clock ---- */
  function frame(now) {
    if (view !== 'waves') { const dt = Math.min(0.05, Math.max(0, (now - frame.last) / 1000 || 0)); frame.last = now; stage.frame(dt); requestAnimationFrame(frame); return; }
    if (job) buildMore(); else sound.frame();
    const dt = Math.min(0.05, Math.max(0, (now - frame.last) / 1000 || 0)), c = lens(); frame.last = now;
    const hit = point && brush.hit(W2.ray(c, point.x, point.y), skin.pos);
    // The held patch rises to where the hand is. It is not in the solver yet: waves add, so the ones already there carry on.
    if (held) { held.age += dt; if (held.r !== size) { held.r = size; held.f = bump(held.hit); } if (held.age > (held.touch ? 0.07 : 0)) held.now += (held.want - held.now) * (1 - Math.exp(-dt / 0.04)); }
    if (work) calculateMore();
    if (running && plate) { if (!limp()) { plate.damp = playing ? 0 : fade; plate.advance(dt); } }
    else if (running && bends()) { /* its modes are still being worked out */ }
    else if (running && eq === 'heat') { owed += dt * spread / sim.heatDt; for (; owed >= 1; owed--) sim.heat(); }
    else if (running) { sim.damp = playing ? 0 : fade / speed; owed += dt * speed / sim.dt; for (; owed >= 1; owed--) sim.step(); }
    sound.flow(dt); let top = 0; const { u, prev } = sim, { pos, val } = skin; if (plate) plate.heights(val); else for (let i = 0; i < mesh.n; i++) val[i] = prev[i] + (u[i] - prev[i]) * owed;
    for (let i = 0; i < mesh.n; i++) { const v = val[i] = val[i] + (held ? held.now * held.f[i] : 0); if (v > top) top = v; else if (-v > top) top = -v; }
    if (playing) top = TALL;   // a standing wave keeps one scale all the way through its swing
    amp += (Math.max(0.3, 0.6 * top) - amp) * 0.15;   // colors follow the biggest wave slowly, so that they don't flicker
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
  function resize(k) { size = Math.max(least, Math.min(40, size + k)); show = 0.9; stage.nudge(); sync(); }
  const eye = () => view === 'waves' ? cam : stage.cam, zoom = k => { const cam = eye(); cam.zoom = Math.max(0.5, Math.min(8, cam.zoom * k)); }, turn = (a, b) => { const cam = eye(); cam.yaw += a; cam.pitch = Math.max(-1.57, Math.min(1.57, cam.pitch + b)); };
  // The tiny shift keeps a press on the exact middle from slipping between triangles.
  const place = e => { const r = box.getBoundingClientRect(); return { x: 2 * (e.clientX - r.left) / r.width - 1 + 1.3e-5, y: 1 - 2 * (e.clientY - r.top) / r.height + 0.7e-5, touch: e.pointerType === 'touch' }; };
  // Take hold of the patch under the pointer. It comes up by 1 (or down, with the other tool), and then follows the
  // hand: dragging up the screen pulls it out of the surface, dragging down pushes it in. It keeps up
  // with the hand at first, and then rises less and less toward the most it can.
  function grab(e, sign) {
    if (bends() && !plate) return false; const c = lens(), h = brush.hit(W2.ray(c, point.x, point.y), skin.pos); if (!h) return false;
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], d = W2.ray(c, 0, 1).dir, i = 3 * h.i;
    const pixel = 2 / box.clientHeight * (c.dist - dot(c.e, h.p)) * dot(d, c.u) / -dot(d, c.e);   // the size of a pixel at that depth
    held = { hit: h, r: size, f: bump(h), sign, y: e.clientY, now: 0, want: MOST * Math.tanh(sign / MOST), age: 0, touch: point.touch, gain: pixel / HIGH / Math.max(0.5, dot([still[i], still[i + 1], still[i + 2]], c.u)) };
    return true;
  }
  const pull = e => { held.want = MOST * Math.tanh((held.sign + (held.y - e.clientY) * held.gain) / MOST); };
  const letGo = () => { if (held) { release(held.hit, held.f, held.want); if (playing) { playing = false; sync(); } } held = null; };   // from rest, at the height it was held
  const down = new Map(); let turning = false, gap = 0;
  const pair = () => { const [a, b] = [...down.values()]; return [Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2]; };
  box.addEventListener('pointerdown', e => {
    box.setPointerCapture(e.pointerId); down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (down.size > 1) { if (held && held.age > 0.4) letGo(); held = null; turning = true; point = null; stage.lift(); gap = pair()[0]; return; }   // a second finger soon after the first was meant to turn
    point = place(e); turning = e.shiftKey || !(view === 'waves' ? grab(e, e.button === 2 ? -tool : tool) : stage.press(point, e)); if (turning) point = null;
  });
  box.addEventListener('pointermove', e => {
    const p = down.get(e.pointerId); if (!p) { if (e.pointerType !== 'touch') point = place(e); return; }
    const old = down.size > 1 ? pair() : null, dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (old) { const now = pair(); if (gap > 0 && now[0] > 0) zoom(now[0] / gap); gap = now[0]; turn(-(now[1] - old[1]) * 0.008, (now[2] - old[2]) * 0.008); }
    else if (turning) turn(-dx * 0.008, dy * 0.008); else { point = place(e); if (view !== 'waves') stage.drag(point); else if (held) pull(e); }
  });
  const lift = e => {
    if (!down.delete(e.pointerId)) return; stage.lift();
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
    $('brush').value = $('brushout').textContent = size; for (const [e, v] of [['c', speed], ['T', tension], ['D', stiff], ['m', mass], ['alpha', spread], ['E', young], ['damp', fade]]) $(e).value = v; $('cout').textContent = speed.toFixed(2); $('dampout').textContent = fade.toFixed(2);
    $('T').min = eq === 'stretchy' ? 0.02 : 0; $('Eout').textContent = young.toFixed(1) + ' GPa'; $('Dout').textContent = stiff.toFixed(1); $('Tout').textContent = tension.toFixed(2); $('mout').textContent = mass.toFixed(1); $('alphaout').textContent = spread.toFixed(3);
    const Q = W2.EQUATIONS[eq], flat = bends(); $('law').innerHTML = Q.html; $('look').textContent = limp() ? 'With no tension and no stiffness, nothing pulls the sheet back, so nothing moves.' : Q.look;
    document.querySelectorAll('#equations button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === eq))); for (const r of ['c', 'T', 'E', 'D', 'm', 'alpha', 'damp']) $(r).parentNode.hidden = !Q.rows.includes(r);
    document.querySelectorAll('#edge button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === edge))); $('edgerow').hidden = eq !== 'plate'; $('units').hidden = !flat;
    document.querySelectorAll('#surfaces button').forEach(b => { b.disabled = flat && !(W2.SURFACES[b.dataset.k] || {}).plate; }); $('flatonly').hidden = !flat; $('flatwhy').textContent = eq === 'stretchy' ? 'The rule that the whole skin shares one tension is for flat skins with the whole edge held.' : 'On a curved surface, bending and stretching pull on each other, and that takes shell equations, which this page doesn’t have.'; $('unitsD').hidden = eq === 'stretchy'; describe(); sound.sync();
  }
  $('play').onclick = () => { running = !running; sync(); }; $('calm').onclick = () => { held = null; playing = false; calm(); sound.calm(); sync(); };
  $('tool').onclick = e => { if (e.target.dataset.v) { tool = +e.target.dataset.v; sync(); } };
  $('brush').oninput = e => resize(e.target.value - size); $('c').oninput = e => { speed = +e.target.value; setPull(); sync(); }; $('damp').oninput = e => { fade = +e.target.value; sync(); };
  $('D').oninput = e => { stiff = +e.target.value; changed(); sync(); }; $('T').oninput = e => { tension = +e.target.value; changed(); sync(); };
  $('E').oninput = e => { young = +e.target.value; elastic(); sync(); };
  $('m').oninput = e => { mass = +e.target.value; setPull(); sync(); }; $('alpha').oninput = e => { spread = +e.target.value; sync(); };
  $('edge').onclick = e => { const v = e.target.dataset.v; if (v && v !== edge) { edge = v; choose(id); } };
  if (matchMedia('(hover: none)').matches) $('hint').textContent = 'Drag beside the surface to turn it, or use two fingers to turn and zoom.';
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|BUTTON/.test(e.target.tagName)) return;
    const t = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (t && e.target === box) { e.preventDefault(); turn(...t); } else if (e.code === 'Space') { e.preventDefault(); $('play').click(); }
    else if (e.key === 'r') { if (view === 'waves') calm(); else stage.fresh(); } else if (e.key === '[') resize(-1); else if (e.key === ']') resize(1); else if (e.key === '+' || e.key === '=') zoom(1.15); else if (e.key === '-') zoom(1 / 1.15);
  });

  /* ---- the menu ---- */
  const chip = (k, name) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.k = k; b.textContent = name; b.onclick = () => { history.replaceState(null, '', '#' + k); pick(k); }; $('surfaces').append(b); };
  for (const k in W2.SURFACES) chip(k, W2.SURFACES[k].name); chip('own', 'Your own');
  for (const k in W2.EQUATIONS) { const b = document.createElement('button'); b.className = 'chip'; b.dataset.k = k; b.innerHTML = W2.EQUATIONS[k].name.replace('Stiff p', '<span>Stiff </span>p').replace('Stiff d', '<span>Stiff </span>d').replace(' skin', '<span> skin</span>'); b.onclick = () => law(k); $('equations').append(b); }
  // Changing the equation. Each one keeps its own sliders. Bending needs a flat shape: a curved surface waits in `home`
  // and comes back with the next equation that can run on it, unless another shape was picked meanwhile.
  const kept = {}, first_ = { speed, fade, stiff, tension, mass, spread, young }; let home = '', flatOne = 'square', telling = 0;
  const called = k => k === 'own' ? 'your surface' : 'the ' + W2.SURFACES[k].name.toLowerCase(), tell = t => { $('moved').textContent = t; clearTimeout(telling); telling = setTimeout(() => { $('moved').textContent = ''; }, 6000); };
  function law(k) {
    if (k === eq) return; kept[eq] = { speed, fade, stiff, tension, mass, spread, young }; eq = k; ({ speed, fade, stiff, tension, mass, spread, young } = kept[k] || first_);
    let to = id, say = ''; if (bends() && !(W2.SURFACES[id] || {}).plate) { home = id; to = flatOne; say = `${k === 'stretchy' ? 'This equation' : 'Bending'} needs a flat shape, so this is ${called(to)}. Switch back and ${called(home)} returns.`; } else if (!bends() && home) { to = home; home = ''; say = `Back on ${called(to)}.`; }
    $('typed').hidden = to !== 'own'; complain(''); choose(to, ownText); tell(say); if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
  }
  function show_(v) {
    if (v !== view) { view = v; held = point = null; document.body.dataset.view = v; document.querySelectorAll('#view button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v))); if (v === 'chladni') stage.open(); sound.level(); }
    sync();
  }
  $('view').onclick = e => { const v = e.target.dataset.v; if (!v || v === view) return; history.replaceState(null, '', v === 'chladni' ? '#chladni' : '#' + (id || 'torus')); fromHash(); };
  const complain = t => { $('error').textContent = t; $('error').hidden = !t; };
  function own() { try { choose('own', $('equation').value); ownText = $('equation').value; complain(''); } catch (e) { complain(e.message); } }
  function pick(k) { home = ''; if (bends() && (W2.SURFACES[k] || {}).plate) flatOne = k; tell(''); $('typed').hidden = k !== 'own'; complain(''); if (k === 'own') own(); else choose(k); }
  $('typed').onsubmit = e => { e.preventDefault(); own(); $('equation').blur(); };
  const fromHash = () => { const h = location.hash.slice(1), k = h === 'own' || W2.SURFACES[h] ? h : 'torus'; show_(h === 'chladni' ? 'chladni' : 'waves'); if (h !== 'chladni' && (k !== id || !mesh)) pick(k); };   // opens on waves; #chladni links to the plates
  addEventListener('hashchange', fromHash);

  const stage = W2.Stage({ $, box, camera: W2.camera, running: () => running, size: () => size / UNIT, draw: (items, c, gain) => renderer.draw(items, c, gain), pointer: () => point, turning: () => turning });
  const sound = W2.Sound({ $, eq: () => eq, limp, shown: () => view === 'waves', curved: () => id === 'own' || !(W2.SURFACES[id] || {}).plate, law: () => ({ speed, stiff, tension, mass, E: young }), skin: flatSkin, resized: elastic,
    source: () => { if (!mesh) return null; if (bends()) return plate && !job ? { P: plate.P } : null; return id !== 'own' && W2.SURFACES[id].plate ? { id } : { sim, name: id }; },
    rate: (k, w2) => eq === 'stretchy' ? Math.sqrt(tension) * k : bends() ? Math.sqrt(w2) : rate(k),
    // What moves now, for the ear. Nothing while the picture stands still.
    motion: () => !running || eq === 'heat' || limp() ? null : bends() ? plate && { plate } : { sim, speed, part: owed },
    moving: () => { for (let i = 0; i < mesh.n; i += 7) if (Math.abs(sim.u[i]) > 1e-6 || Math.abs(sim.prev[i]) > 1e-6) return true; return false; },
    pluck: flow => { if (!mesh || eq === 'heat' || limp()) return; if (flow && W2.page.up > 0.5) return; if (playing) sing(); else if (!held && (plate || !bends())) start(); } });
  new ResizeObserver(fit).observe(box); makeRenderer(/plain/.test(location.search)); fromHash(); requestAnimationFrame(frame);
  W2.page = { get playing() { return playing; }, get working() { return !!work; }, get picks() { return picks; }, get size() { return size; }, get cam() { return view === 'waves' ? cam : stage.cam; }, get view() { return view; }, get eq() { return eq; }, get plate() { return plate; }, get building() { return !!job; }, stage, sound, get up() { let t = 0; for (const v of skin.val) t = Math.max(t, Math.abs(v)); return t; }, get sim() { return sim; }, get mesh() { return mesh; }, reach: (x, y) => !!brush.hit(W2.ray(lens(), x, y), skin.pos), get held() { return held && held.now; }, get skin() { return skin.pos; }, get still() { return still; }, get ring() { return ring.count; }, get by() { return renderer.name; }, get id() { return id; } };
})();
