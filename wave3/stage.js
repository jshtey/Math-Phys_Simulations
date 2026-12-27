/* The Chladni view: a free plate, the point that shakes it, sand, the frequency and the response curve.
   The physics is in plate.js and chladni.js; this file only shows it and reads the controls. */
(function () {
  'use strict';
  const W2 = window.W2, SAND = [0.96, 0.92, 0.82, 1];
  W2.Stage = function (page) {
    const { $, box } = page, cams = { square: { yaw: -Math.PI / 2, pitch: 1.12, zoom: 1.05 }, round: { yaw: -Math.PI / 2, pitch: 1.12, zoom: 1.05 } }, cache = {}, meshes = {};
    let kind = 'square', metal = 'aluminum', size = 0.24, thick = 0.001, eta = 0.02, force = 0.25, at = [0, 0], tool = 'sand';
    let P = null, job = null, drive = null, curve = null, peaks = [], f = 0, own = false, mode = 5, sweep = false, sand = null, sandOn = null, opened = false;
    let mesh, xy, brush, onMesh, onGrid, A, B, height = 0, turn = 0, view = null, stale = true, pressing = false, show = 0, hover = null;
    const ring = { lines: true, color: [0.95, 0.95, 0.95, 1], pos: new Float32Array(30000), count: 0 }, grains = { dots: true, color: SAND, size: 2, pos: new Float32Array(3 * 9000), count: 0 }, pin = { dots: true, color: [1, 0.42, 0.36, 1], size: 11, pos: new Float32Array(3), count: 1 };
    let skin, rim;
    const plate = () => W2.PLATES[kind], pick = () => P.modes.filter(m => m.w2 > 0 && !m.twin);
    const hz = v => v < 1000 ? v.toFixed(v < 100 ? 1 : 0) + ' Hz' : (v / 1000).toFixed(v < 10000 ? 2 : 1) + ' kHz';

    /* ---- the plate ---- */
    function load() {
      if (!meshes[kind]) { const m = kind === 'square' ? W2.squareMesh() : W2.discMesh(W2.MESH.rings); meshes[kind] = { m, brush: W2.Brush(m), xy: Float64Array.from({ length: 2 * m.n }, (_, i) => m.pos[3 * (i >> 1) + i % 2]) }; }
      ({ m: mesh, brush, xy } = meshes[kind]);
      const up = new Float32Array(mesh.pos.length); for (let i = 2; i < up.length; i += 3) up[i] = 1;
      skin = { mesh: true, pos: new Float32Array(mesh.pos), nrm: up, val: new Float32Array(mesh.n), idx: mesh.tri, count: mesh.tri.length };
      const count = new Map(), edge = []; for (let q = 0; q < mesh.tri.length; q += 3) for (let j = 0; j < 3; j++) { const a = mesh.tri[q + j], b = mesh.tri[q + (j + 1) % 3], e = Math.min(a, b) * mesh.n + Math.max(a, b); count.set(e, (count.get(e) || 0) + 1); }
      for (const [e, c] of count) if (c === 1) edge.push(Math.floor(e / mesh.n), e % mesh.n); rim = { lines: true, color: [0.55, 0.57, 0.62, 1], pos: new Float32Array(3 * edge.length), count: edge.length, of: edge };
      if (sandOn !== kind) { sand = W2.Sand(plate()); sand.fresh(); sandOn = kind; }
      const key = kind + W2.MATERIALS[metal].nu; P = null; drive = null; if (cache[key]) ready(cache[key]); else job = { key, run: W2.plateModes(plate().shape, { nu: W2.MATERIALS[metal].nu, D: 1, kmax: W2.REACH_K.KEEP / plate().half }) };
    }
    function ready(p) { P = p; onMesh = P.basis.sampler(xy); onGrid = P.basis.sampler(sand.grid); A = new Float64Array(mesh.n); B = new Float64Array(mesh.n); retune(); }
    // The plate's frequencies in Hz, the curve and its peaks, whenever the plate or the driver changes.
    function retune() {
      if (!P) return; const was = drive && f / drive.low; drive = W2.Driven(P, plate(), W2.MATERIALS[metal], { size, h: thick, eta, force, at });
      curve = drive.curve(); peaks = drive.peaks(curve); if (!f) f = (peaks[8] || peaks[0]).f; else if (was && retune.scale) f = was * drive.low; retune.scale = false;
      f = Math.max(drive.low, Math.min(drive.high, f)); tune(f);
    }
    function tune(v) { f = v; own = false; stale = true; }
    // The swing at every point of the plate and of the sand's grid.
    function solve() {
      stale = false; let q; const G = sand.grid.length / 2, a = new Float64Array(G), b = new Float64Array(G);
      if (own) { const m = pick()[mode - 1], v = new Float64Array(P.modes.length); v[P.modes.indexOf(m)] = 1; onMesh(P.mix(v), A); B.fill(0); onGrid(P.mix(v), a); }
      else { q = drive.swing(f); const u = P.mix(q.a), w = P.mix(q.b); onMesh(u, A); onMesh(w, B); onGrid(u, a); onGrid(w, b); }
      const W = 2 * Math.PI * f; let most = 0; for (let i = 0; i < mesh.n; i++) most = Math.max(most, Math.hypot(A[i], B[i]));
      sand.set(a, b, own ? 0.004 * most : W2.GRAVITY / (W * W)); const tall = Math.max(...peaks.map(p => p.v));
      height = 0.075 * (own ? 1 : Math.min(1, Math.sqrt(drive.speed(f) / tall))); for (let i = 0; i < mesh.n; i++) { A[i] /= most; B[i] /= most; }
      view = { most, g: most * W * W / W2.GRAVITY }; say();
    }

    /* ---- every frame ---- */
    function frame(dt) {
      if (!skin) return; const until = performance.now() + 20; while (job && performance.now() < until) { const r = job.run.next(); if (r.done) { const j = job; job = null; ready(cache[j.key] = r.value); sync(); } }
      const run = page.running(), c = lens();
      if (P) {
        if (sweep && run) { // slow on a peak, so that the sand has time to gather
          const near = peaks.some(p => Math.abs(p.f / f - 1) < 0.8 * eta); f *= Math.exp(dt * (near ? 0.35 * eta : 0.06)); if (f > drive.high) f = drive.low; stale = true; }
        if (stale) solve();
        if (run) { turn += dt * 7; sand.step(0.018 * Math.sqrt(Math.min(3, dt * 60))); }
        const C = height * Math.cos(turn), S = height * Math.sin(turn); for (let i = 0; i < mesh.n; i++) { const v = A[i] * C + B[i] * S; skin.pos[3 * i + 2] = v; skin.val[i] = v; }
        W2.normals(skin.pos, mesh.tri, skin.nrm);
      }
      const zs = (x, y) => { if (!P) return 0; return zGrid(x, y); };
      if (P) zReady();
      const p = page.pointer(), hit = p && !page.turning() && brush.hit(W2.ray(c, p.x, p.y), skin.pos); show -= dt;
      if (pressing && hit) { if (tool === 'sand') for (let k = 0; k < 40; k++) { const r = page.size() * Math.sqrt(Math.random()), a = 2 * Math.PI * Math.random(); sand.put(hit.p[0] + r * Math.cos(a), hit.p[1] + r * Math.sin(a)); } }
      ring.count = 0; const where = tool !== 'sand' ? null : hit || (show > 0 ? brush.hit(W2.ray(c, 0, 0), skin.pos) : null); if (where) brush.ring(where, page.size(), skin.pos, c.e.map(v => 0.006 * v), ring);
      grains.count = sand.count; for (let i = 0; i < sand.count; i++) { const x = sand.xy[2 * i], y = sand.xy[2 * i + 1]; grains.pos[3 * i] = x; grains.pos[3 * i + 1] = y; grains.pos[3 * i + 2] = zs(x, y) + 0.004; }
      grains.size = Math.max(1.6, Math.min(3.4, box.clientHeight / 260)); pin.pos.set([at[0], at[1], zs(at[0], at[1]) + 0.012]); pin.count = own ? 0 : 1;
      rim.of.forEach((i, k) => { for (let d = 0; d < 3; d++) rim.pos[3 * k + d] = skin.pos[3 * i + d]; });
      skin.gain = 0.42 / 0.075; page.draw([skin, rim, grains, pin, ring], c, 1);
      if (!P || sweep || frame.old !== f || frame.dirty) { frame.old = f; frame.dirty = false; chart(); }
    }
    // The drawn height under a grain, from the plate's own points: the nearest one on the mesh is close enough, looked up through a small table.
    let near = null, nearOf = null; const T = 160;
    function zReady() { if (nearOf === mesh) return; nearOf = mesh; near = new Int32Array(T * T).fill(-1); const best = new Float64Array(T * T).fill(9); for (let i = 0; i < mesh.n; i++) { const p = (xy[2 * i] + 1) / 2 * (T - 1), q = (xy[2 * i + 1] + 1) / 2 * (T - 1); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const j = Math.round(q) + a, k = Math.round(p) + b; if (j < 0 || k < 0 || j >= T || k >= T) continue; const d = (j - q) ** 2 + (k - p) ** 2; if (d < best[j * T + k]) { best[j * T + k] = d; near[j * T + k] = i; } } } }
    const zGrid = (x, y) => { const i = near[Math.round((y + 1) / 2 * (T - 1)) * T + Math.round((x + 1) / 2 * (T - 1))]; return i < 0 ? 0 : skin.pos[3 * i + 2]; };
    function lens() { const h = plate().half, cam = cams[kind], a = W2.camera(cam, [1, 1, 0], 1); let w = 0, t = 0, d = 0; for (let k = 0; k < 32; k++) { const g = k * Math.PI / 16, x = kind === 'round' ? Math.cos(g) : h * Math.sign(Math.cos(g + 0.01)), y = kind === 'round' ? Math.sin(g) : h * Math.sign(Math.sin(g + 0.01)); w = Math.max(w, Math.abs(a.r[0] * x + a.r[1] * y)); t = Math.max(t, Math.abs(a.u[0] * x + a.u[1] * y)); d = Math.max(d, a.e[0] * x + a.e[1] * y); } return W2.camera(cam, [1.08 * w, 1.08 * t, d], box.clientWidth / box.clientHeight); }

    /* ---- the response curve ---- */
    const plot = $('curve'), pen = plot.getContext('2d'), PAD = { l: 8, r: 8, t: 26, b: 22 };
    const across = () => plot.clientWidth - PAD.l - PAD.r, X = v => PAD.l + across() * Math.log(v / drive.low) / Math.log(drive.high / drive.low), unX = x => drive.low * Math.exp(Math.max(0, Math.min(1, (x - PAD.l) / across())) * Math.log(drive.high / drive.low));
    function chart() {
      const k = Math.min(2, devicePixelRatio || 1), w = plot.clientWidth, h = plot.clientHeight; if (!w) return; if (plot.width !== Math.round(w * k)) { plot.width = Math.round(w * k); plot.height = Math.round(h * k); } pen.setTransform(k, 0, 0, k, 0, 0); pen.clearRect(0, 0, w, h); if (!drive) return;
      let lo = Infinity, hi = 0; for (const v of curve.v) { lo = Math.min(lo, v); hi = Math.max(hi, v); } lo = Math.max(lo, hi / 1e4); const Y = v => h - PAD.b - (h - PAD.t - PAD.b) * Math.max(0, Math.log(v / lo) / Math.log(hi / lo));
      pen.font = '12px system-ui, sans-serif'; pen.textAlign = 'center'; pen.lineWidth = 1;
      for (const v of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) if (v > drive.low && v < drive.high) { const x = X(v); pen.strokeStyle = '#263049'; pen.beginPath(); pen.moveTo(x, PAD.t); pen.lineTo(x, h - PAD.b); pen.stroke(); if (x > 20 && x < w - 24) { pen.fillStyle = '#a4afc8'; pen.fillText(v < 1000 ? v : v / 1000 + 'k', x, h - 6); } }
      pen.strokeStyle = '#5fa5ff'; pen.lineWidth = 2; pen.lineJoin = 'round'; pen.beginPath(); curve.f.forEach((v, i) => pen[i ? 'lineTo' : 'moveTo'](X(v), Y(curve.v[i]))); pen.stroke();
      pen.fillStyle = '#ebeef7'; for (const p of peaks) { pen.beginPath(); pen.arc(X(p.f), Y(p.v), 2.6, 0, 7); pen.fill(); }
      const mark = (v, color, text) => { const x = X(v); pen.strokeStyle = color; pen.lineWidth = 1.5; pen.beginPath(); pen.moveTo(x, PAD.t - 6); pen.lineTo(x, h - PAD.b); pen.stroke(); pen.fillStyle = '#ebeef7'; pen.fillText(text, Math.max(32, Math.min(w - 32, x)), 14); };
      if (hover) mark(hover, '#a4afc8', hz(hover)); else if (!own) mark(f, '#fac850', hz(f));
    }
    // A tap goes to the nearest peak, if one is within a finger's reach; dragging follows the finger.
    const spot = e => e.clientX - plot.getBoundingClientRect().left, snap = (x, reach) => { let best = null, d = reach; for (const p of peaks) { const q = Math.abs(X(p.f) - x); if (q < d) { d = q; best = p.f; } } return best; };
    let from = null;
    plot.addEventListener('pointerdown', e => { if (!drive) return; from = spot(e); hover = null; plot.setPointerCapture(e.pointerId); });
    plot.addEventListener('pointermove', e => { if (!drive) return; const x = spot(e); if (from !== null) { if (Math.abs(x - from) > 6 || from < -1e8) { from = -1e9; stop(); tune(unX(x)); sync(); } } else if (e.pointerType !== 'touch') { hover = snap(x, 8) || unX(x); frame.dirty = true; } });
    plot.addEventListener('pointerup', e => { if (!drive || from === null) return; const x = spot(e), dragged = from < -1e8; from = null; if (!dragged) { stop(); tune(snap(x, e.pointerType === 'touch' ? 22 : 12) || unX(x)); sync(); } frame.dirty = true; });
    plot.addEventListener('pointercancel', () => { from = null; }); plot.addEventListener('pointerleave', () => { hover = null; frame.dirty = true; });

    /* ---- controls ---- */
    const stop = () => { sweep = false; }, log = (id, lo, hi) => ({ get: () => lo * (hi / lo) ** ($(id).value / 1000), put: v => { $(id).value = 1000 * Math.log(v / lo) / Math.log(hi / lo); } });
    const ETA = log('eta', 0.005, 0.1), PUSH = log('push', 0.01, 1);
    function hop(way) { if (!drive) return; stop(); const list = way > 0 ? peaks : [...peaks].reverse(), p = list.find(p => way > 0 ? p.f > f * 1.0005 : p.f < f / 1.0005); if (p) tune(p.f); else own = false, stale = true; sync(); }
    const chips = (id, list, get, set) => { for (const k in list) { const b = document.createElement('button'); b.className = 'chip'; b.dataset.k = k; b.textContent = list[k].name; b.onclick = () => { if (get() !== k) { set(k); sync(); } }; $(id).append(b); } };
    chips('plates', W2.PLATES, () => kind, k => { kind = k; at = [0, 0]; own = false; f = 0; load(); });
    chips('metals', W2.MATERIALS, () => metal, k => { metal = k; retune.scale = true; const d = drive; load(); if (!drive) drive = d; });
    $('freq').oninput = e => { if (!drive) return; stop(); tune(drive.low * (drive.high / drive.low) ** (e.target.value / 4000)); sync(); };
    $('prev').onclick = () => hop(-1); $('next').onclick = () => hop(1); $('sweep').onclick = () => { sweep = !sweep; if (sweep) { own = false; stale = true; if (f > 0.98 * drive.high) f = drive.low; } sync(); };
    $('eta').oninput = () => { eta = ETA.get(); retune(); sync(); }; $('push').oninput = () => { force = PUSH.get(); retune(); sync(); };
    $('side').oninput = e => { size = e.target.value / 100; retune.scale = true; retune(); sync(); }; $('thick').oninput = e => { thick = +e.target.value / 1000; retune.scale = true; retune(); sync(); };
    $('center').onclick = () => { at = [0, 0]; retune(); sync(); }; $('fresh').onclick = () => sand.fresh();
    $('touch').onclick = e => { const b = e.target.closest('button'); if (b) { tool = b.dataset.v; sync(); } };
    $('ownmodes').onclick = () => { if (!P) return; stop(); own = !own; stale = true; sync(); }; $('mode').oninput = e => { mode = +e.target.value; own = true; stop(); stale = true; sync(); };
    const reaches = m => { const j = P.modes.indexOf(m), twin = P.modes.findIndex((o, i) => i !== j && o.twin && o.vec === m.vec); return Math.hypot(drive.here[j], twin < 0 ? 0 : drive.here[twin]); };
    function say() {
      if (!drive || !view) return;
      $('read').textContent = own ? `Own mode ${mode}: ${hz(modeHz())}` : `${hz(f)} · swings up to ${view.most < 1e-5 ? (view.most * 1e6).toFixed(1) : Math.round(view.most * 1e6)} µm · up to ${view.g < 10 ? view.g.toFixed(1) : Math.round(view.g)} g`;
      if (!own && document.activeElement !== $('freq') || sweep) $('freq').value = 4000 * Math.log(f / drive.low) / Math.log(drive.high / drive.low); $('freqout').textContent = hz(own ? modeHz() : f);
      $('warn').hidden = own || view.most < 0.5 * thick; $('quiet').hidden = own || view.g >= 1;
    }
    const modeHz = () => drive.hz[P.modes.indexOf(pick()[mode - 1])];
    function sync() {
      const press = (sel, v) => document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.k || b.dataset.v) === v)));
      press('#plates button', kind); press('#metals button', metal); press('#touch button', tool); $('sweep').setAttribute('aria-pressed', String(sweep)); $('sweep').textContent = sweep ? 'Stop sweep' : 'Sweep'; $('ownmodes').setAttribute('aria-pressed', String(own)); $('ownmodes').textContent = own ? 'Back to the driver' : 'Show an own mode';
      $('sidename').textContent = kind === 'round' ? 'Diameter' : 'Side'; $('side').value = Math.round(size * 100); $('sideout').textContent = Math.round(size * 100) + ' cm'; $('thick').value = thick * 1000; $('thickout').textContent = (thick * 1000).toFixed(1) + ' mm'; ETA.put(eta); $('etaout').textContent = eta.toFixed(3); PUSH.put(force); $('pushout').textContent = force.toFixed(force < 0.1 ? 3 : 2) + ' N';
      $('center').disabled = !at[0] && !at[1]; frame.dirty = true; const M = P && pick().filter(m => drive && drive.hz[P.modes.indexOf(m)] <= drive.high * 1.0001); if (!M) { $('aboutmode').textContent = 'Working out the plate’s own modes…'; return; }
      mode = Math.min(mode, M.length); $('mode').max = M.length; $('mode').value = mode; $('modeout').textContent = mode; const m = M[mode - 1], r = reaches(m), usual = 1 / Math.sqrt(plate().area), lam = Math.sqrt(m.w2) * (kind === 'round' ? 1 : 2);
      $('aboutmode').textContent = `${hz(modeHz())}, ω${kind === 'round' ? 'R' : 'a'}²√(ρh/D) = ${lam.toFixed(2)}.` + (P.modes.some(o => o.twin && o.vec === m.vec) ? ' The same shape, turned, has this frequency too.' : '') + (r < 0.02 * usual ? ' The driver sits on one of its still lines, so it can’t set this mode going.' : '');
      say();
    }
    const moveDriver = () => { const p = page.pointer(), h = p && brush.hit(W2.ray(lens(), p.x, p.y), skin.pos); if (h && sand.inside(h.p[0], h.p[1])) { at = [h.p[0], h.p[1]]; own = false; retune(); sync(); } };
    return {
      frame, get cam() { return cams[kind]; }, reset() { kind = 'square'; metal = 'aluminum'; size = 0.24; thick = 0.001; eta = 0.02; force = 0.25; at = [0, 0]; tool = 'sand'; own = sweep = false; mode = 5; f = 0; sandOn = null; for (const k in cams) cams[k] = { yaw: -Math.PI / 2, pitch: 1.12, zoom: 1.05 }; load(); sync(); }, open() { if (!opened) { opened = true; load(); } sync(); }, redraw() { frame.dirty = true; }, fresh: () => sand.fresh(), nudge: () => { show = 0.9; }, lift: () => { pressing = false; },
      press(p) { if (!skin || !brush.hit(W2.ray(lens(), p.x, p.y), skin.pos)) return false; pressing = true; if (tool === 'driver' && P) moveDriver(); return true; }, drag() { if (pressing && tool === 'driver' && P) moveDriver(); },
      state: () => ({ ready: !!P, kind, metal, f, own, mode, sweep, at, peaks: peaks.map(p => p.f), hz: drive && [...drive.hz], sand, ring: ring.count, low: drive && drive.low, high: drive && drive.high, height, x: v => X(v) })
    };
  };
})();
