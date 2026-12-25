{
  const $ = id => document.getElementById(id), G = CellGenome, L = CellLook, NOW = () => performance.now();
  const TINTS = ['#1a9e5c', '#4a90e2', '#c98500', '#e0528a'], NONE = '#7d929a', DAY = 86400;
  const LIVES = ['Light', 'Dissolved food', 'Dead matter', 'Other cells'];
  let send, geo = { R: 300 }, F = null, hist = [], kinds = [], looks = new Map(), glide = new Map(), playing = true, speed = '12', paint = 'genes', pick = 0, kindOn = 0, deadPic = null, opts = {}, goal = null, inWorker = false, labs = [], labOn = 0, page = null, SRC = null;
  const view = { z: 1, x: 0, y: 0 };   // x and y of the view lie along the glass: we look straight down
  let focus = 20, own = false;   // height in focus, um; own: set by hand

  // ---- The drop runs in a worker, so that the page stays smooth. If a worker can't start, it runs here in short turns.
  async function connect() {
    try {
      const src = SRC = await Promise.all(['random.js', 'genome.js', 'physics.js', 'world.js', 'lab.js', 'host.js'].map(f => fetch(f).then(r => { if (!r.ok) throw 0; return r.text(); })));
      const w = new Worker(URL.createObjectURL(new Blob([src.join('\n;\n') + '\n;const h = CellHost((m, t) => postMessage(m, t || [])); onmessage = e => h(e.data); postMessage({ m: "hello" });'], { type: 'text/javascript' })));
      await new Promise((ok, no) => { w.onmessage = ok; w.onerror = no; setTimeout(no, 4000); });
      w.onmessage = e => hear(e.data); w.onerror = e => console.error(e.message); send = d => w.postMessage(d); inWorker = true;
    } catch (e) { const h = CellHost(m => hear(m), 11); send = d => setTimeout(() => h(d), 0); }
  }

  function begin(o) { glide.clear(); looks.clear(); F = null; pick = 0; kindOn = 0; labOn = 0; labs = []; page.place(null); $('veil').hidden = true; send({ m: 'start', o }); send({ m: 'speed', v: playing ? val(speed) : 0 }); showCell(null); tag(); }
  const val = v => v === 'max' ? 'max' : +v;
  const water = () => ({ light: +$('light').value, feed: +$('feed').value, sticky: +$('sticky').value, temp: +$('temp').value });
  const fresh = () => begin(Object.assign({ seed: Math.max(1, +$('seed').value | 0), eat: $('eat').checked }, water()));

  function hear(d) {
    if (d.m === 'new') { opts = d.o; geo = d.geo; hist = d.hist; drawCharts(); }
    else if (d.m === 'look') { hist.push(d.s); late(); }
    else if (d.m === 'thin') { hist = d.hist; late(); }
    else if (d.m === 'price') page.price(d);
    else if (d.m === 'released') { if (d.n) { $('veil').hidden = true; labOn = d.lab; kindOn = 0; } page.released(d); }
    else if (d.m === 'there') { goal = null; setPlay(false); jumpText(); }
    else if (d.m === 'empty') { setPlay(false); goal = null; jumpText(); $('veilTxt').textContent = `Every cell has died, on day ${Math.round(d.t / DAY)}. ${opts.eat ? 'This is common once cells hunt.' : ''}`; $('veilBtn').textContent = 'Start the next seed'; $('veil').hidden = false; }
    else if (d.m === 'frame') {
      for (const [id, g] of d.looks) looks.set(id, L.of(g)); if (looks.size > 9000) looks = new Map([...looks].slice(-6000));
      F = d; goal = d.goal; if (d.dead) { deadPic = haze(d.dead); kinds = d.kinds; labs = d.labs; page.labs(labs, hist, labOn); drawKinds(); if (NOW() - treeAt > 1500) drawTree(); }
      if (d.pick) { showCell(d.pick); tag(); } steer(); heads();
    }
  }
  let lateT = 0; const late = () => { if (!lateT) lateT = setTimeout(() => { lateT = 0; drawCharts(); }, 400); };

  // ---- Where cells are drawn. Water moves a cell far in each 10-minute step, so the picture lets each one glide to a true place, about once a second.
  function steer() {
    const n = F.n, a = F.a, root = new Int32Array(n).map((_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    for (let k = 0; k < F.bonds.length; k += 2) { const p = find(F.bonds[k]), q = find(F.bonds[k + 1]); if (p !== q) root[Math.max(p, q)] = Math.min(p, q); }
    const T = NOW(), span = 1100, seen = new Set(); F.root = root; F.g = new Array(n); const hs = []; F.c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { root[i] = find(i); if (root[i] !== i) continue; const id = F.ids[i], x = a[i * 10], y = a[i * 10 + 1], h = a[i * 10 + 7]; seen.add(id); let g = glide.get(id);
      if (!g) glide.set(id, g = { x0: x, y0: y, h0: h, x1: x, y1: y, h1: h, t: T - Math.random() * span }); else if (T - g.t > span || !playing) { const p = at(g, T); g.x0 = p[0]; g.y0 = p[1]; g.h0 = p[2]; g.x1 = x; g.y1 = y; g.h1 = h; g.t = playing ? T : T - span; if (!playing) { g.x0 = x; g.y0 = y; g.h0 = h; } } F.g[i] = g; }
    for (let i = 0; i < n; i++) { const r = root[i] = find(i) * 3; root[i] = r / 3; F.c[r] += a[i * 10]; F.c[r + 1] += a[i * 10 + 1]; F.c[r + 2]++; hs.push(a[i * 10 + 7]); } for (let i = 0; i < n; i++) if (F.c[i * 3 + 2]) { F.c[i * 3] /= F.c[i * 3 + 2]; F.c[i * 3 + 1] /= F.c[i * 3 + 2]; }
    hs.sort((p, q) => p - q); F.mid = n ? hs[n >> 1] : 20;          // half of the cells are lower
    if (glide.size > n * 1.5 + 200) for (const id of glide.keys()) if (!seen.has(id)) glide.delete(id);
  }
  const at = (g, T) => { let u = Math.min(1, (T - g.t) / 1100); u = u * u * (3 - 2 * u); return [g.x0 + (g.x1 - g.x0) * u, g.y0 + (g.y1 - g.y0) * u, g.h0 + (g.h1 - g.h0) * u]; };

  const cv = $('drop'), g = cv.getContext('2d'); let W = 0, H = 0, px = 1;
  const base = () => Math.min(W, H) / (2 * geo.R * 1.09), S = () => base() * view.z;
  const X = x => W / 2 + (x - view.x) * S(), Y = y => H / 2 - (y - view.y) * S();
  function size() { const r = cv.getBoundingClientRect(); px = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * px; cv.height = H * px; }
  function hold() { const R = geo.R; if (view.z <= 1) { view.z = 1; view.x = 0; view.y = 0; } else { view.x = Math.max(-R, Math.min(R, view.x)); view.y = Math.max(-R, Math.min(R, view.y)); } cv.style.touchAction = view.z > 1 ? 'none' : 'pan-y'; const um = [5, 10, 20, 50, 100, 200, 500].find(u => u * S() > 46) || 500; $('barLen').style.width = um * S() + 'px'; $('barTxt').textContent = um + ' μm'; }
  function haze(d) { const c = document.createElement('canvas'); c.width = c.height = geo.W; const q = c.getContext('2d'), im = q.createImageData(geo.W, geo.W); for (let y = 0; y < geo.W; y++) for (let x = 0; x < geo.W; x++) { const v = d[y * geo.W + x], i = ((geo.W - 1 - y) * geo.W + x) * 4; im.data[i] = 176; im.data[i + 1] = 132; im.data[i + 2] = 74; im.data[i + 3] = 74 * v / (v + 3e-4); } q.putImageData(im, 0, 0); return c; }
  // Cells are drawn once for each size, form and blur, and then copied. Blur is made by shrinking and growing the picture, which every browser can do.
  const stamps = new Map(), step = v => Math.round(Math.log(v) * 8);
  function stamp(id, k, r, p, q, soft, plain) {
    const b = r < 12 ? Math.max(1, Math.round(r * 2) / 2) : Math.round(r), key = `${id}:${b}:${step(p)}:${step(q)}:${soft}:${plain || ''}`; let s = stamps.get(key); if (s) return s;
    if (stamps.size > 1500) stamps.clear(); const [a, w] = L.axes(b, p, q), m = Math.ceil((Math.max(a, w) * 1.2 + b * 1.6 + soft * 2) * px) + 2; s = document.createElement('canvas'); s.width = s.height = m * 2; const c = s.getContext('2d'); c.translate(m, m); c.scale(px, px); L.draw(c, k, b, p, q, plain);
    if (soft) { const f = 1 / (1 + soft * px * 0.9), n = Math.max(2, Math.round(m * 2 * f)), t = document.createElement('canvas'); t.width = t.height = n; const d = t.getContext('2d'); d.imageSmoothingQuality = 'high'; d.drawImage(s, 0, 0, n, n); const z = Math.max(n, Math.round(m * 2 * Math.min(1, 1.6 / Math.sqrt(1 + soft * px)))); s = document.createElement('canvas'); s.width = s.height = z; const e = s.getContext('2d'); e.imageSmoothingQuality = 'high'; e.drawImage(t, 0, 0, z, z); }
    s.span = m * 2;
    stamps.set(key, s); return s;
  }
  // How far out of focus, in pixels. The cone of light that a lens takes in makes the blur grow with the distance from the plane in focus. A strong lens takes in a wider cone, so depth blurs more as you zoom in. CHOSEN: 0.012 um of blur for each um with the whole drop in view, up to 0.08 close by. A real lens of 40x blurs several times more
  const SOFT = [0, 1, 2, 4, 7, 11], soften = d => { const v = Math.max(0, d - 6) * Math.min(0.08, 0.012 * view.z) * S(); let i = 0; while (i < 5 && v > (SOFT[i] + SOFT[i + 1]) / 2) i++; return SOFT[i]; };

  function paintDrop() {
    requestAnimationFrame(paintDrop); if (!W) return;
    const T = NOW(), s = S(), R = geo.R, lit = Math.min(1, Math.sqrt((+$('light').value) / 300)); g.setTransform(px, 0, 0, px, 0, 0); g.fillStyle = '#020608'; g.fillRect(0, 0, W, H);
    // The glass, lit from above, and the drop on it, seen straight from above
    const cx = X(0), cy = Y(0), Rs = R * s, c = (a, b) => Math.round(a + (b - a) * lit); let q = g.createRadialGradient(cx, cy, Rs, cx, cy, Rs * 1.09); q.addColorStop(0, `rgb(${c(8, 22)},${c(18, 46)},${c(22, 54)})`); q.addColorStop(1, '#020608'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, Rs * 1.09, 0, 6.2832); g.fill();
    q = g.createRadialGradient(cx, cy, 0, cx, cy, Rs); q.addColorStop(0, `rgb(${c(8, 24)},${c(24, 72)},${c(30, 80)})`); q.addColorStop(0.75, `rgb(${c(7, 17)},${c(20, 54)},${c(26, 63)})`); q.addColorStop(0.96, `rgb(${c(4, 8)},${c(12, 28)},${c(16, 35)})`); q.addColorStop(1, `rgb(${c(12, 52)},${c(28, 112)},${c(34, 118)})`); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, Rs, 0, 6.2832); g.fill();
    if (deadPic) { g.save(); g.clip(); g.imageSmoothingEnabled = true; g.drawImage(deadPic, X(-R), Y(R), 2 * Rs, 2 * Rs); g.restore(); }
    if (F && F.root) {
      const a = F.a, n = F.n, pos = F.pos || (F.pos = new Float32Array(n * 3));
      for (let i = 0; i < n; i++) if (F.root[i] === i) { const p = at(F.g[i], T); pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; }
      for (let i = 0; i < n; i++) { const r = F.root[i]; if (r !== i) { pos[i * 3] = pos[r * 3] + a[i * 10] - a[r * 10]; pos[i * 3 + 1] = pos[r * 3 + 1] + a[i * 10 + 1] - a[r * 10 + 1]; pos[i * 3 + 2] = pos[r * 3 + 2] + a[i * 10 + 7] - a[r * 10 + 7]; } }
      const p = pick ? F.ids.indexOf(pick) : -1; if (!own) { const to = p >= 0 ? pos[p * 3 + 2] : F.mid; focus += (to - focus) * 0.06; }
      if (!F.order) F.order = Array.from({ length: n }, (_, i) => i).sort((i, j) => a[i * 10 + 7] - a[j * 10 + 7]);          // from the glass up, so that higher cells lie on top
      let ring = null;
      for (const i of F.order) {
        const x = X(pos[i * 3]), y = Y(pos[i * 3 + 1]), r = a[i * 10 + 2] * s, P = a[i * 10 + 8], Q = a[i * 10 + 9], far = r * 2.6 + 12; if (F.ids[i] === pick) ring = [x, y, L.axes(r, P, Q)[0]]; if (x < -far || y < -far || x > W + far || y > H + far) continue;
        const k = looks.get(a[i * 10 + 3]), soft = soften(Math.abs(pos[i * 3 + 2] - focus)), dim = (kindOn && a[i * 10 + 4] !== kindOn) || (labOn && F.lab && F.lab[i] !== labOn) ? 0.13 : 1, col = paint === 'lives' ? (TINTS[a[i * 10 + 5]] || NONE) : null;
        g.globalAlpha = dim * Math.max(0.22, 1 / (1 + 0.45 * soft / Math.max(1.5, r)));
        if (!k || (r < 2.2 && P < 1.6 && Q < 1.6)) { g.fillStyle = col || (k ? k.css : NONE); g.beginPath(); g.arc(x, y, Math.max(1.4, r) + soft * 0.5, 0, 6.2832); g.fill(); continue; }
        // Which way it points: along its path if it swims, away from the middle of its body if it is stuck, else as it happens to lie, slowly turning
        const id = F.ids[i], root = F.root[i], gl = F.g[root]; let t = (id * 2.399963) % 6.283185; if (k.share[6] > 0.01 && gl && Math.hypot(gl.x1 - gl.x0, gl.y1 - gl.y0) > 1) t = -Math.atan2(gl.y1 - gl.y0, gl.x1 - gl.x0); else if (F.c[root * 3 + 2] > 1) t = -Math.atan2(a[i * 10 + 1] - F.c[root * 3 + 1], a[i * 10] - F.c[root * 3]); else t += Math.sin(T / 9000 + id) * 0.5;
        const m = stamp(a[i * 10 + 3], k, r, P, Q, soft, col), co = Math.cos(t) , si = Math.sin(t); g.setTransform(co, si, -si, co, x * px, y * px); g.drawImage(m, -m.span / 2, -m.span / 2, m.span, m.span); g.setTransform(px, 0, 0, px, 0, 0);
      }
      g.globalAlpha = 1; if (ring) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(ring[0], ring[1], Math.max(9, ring[2] * 1.25 + 3), 0, 6.2832); g.stroke(); }
    }
    // The rim, where the water curves down to the glass and bends the light
    g.strokeStyle = `rgba(190,240,238,${0.25 + 0.4 * lit})`; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, Rs, 0, 6.2832); g.stroke();
    g.strokeStyle = `rgba(235,255,252,${0.45 * lit})`; g.lineWidth = Math.max(1.5, Rs * 0.01); g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, Rs * 0.965, 3.6, 4.35); g.stroke();
    if (T - sideAt > 90) { sideAt = T; paintSide(lit); }
  }
  // ---- The same drop from the side, to see how high cells are and to set the focus
  let sideAt = 0; const sv = $('side'), sg = sv.getContext('2d');
  function paintSide(lit) {
    const w = sv.clientWidth, h = sv.clientHeight; if (!w) return; if (sv.width !== Math.round(w * px)) { sv.width = Math.round(w * px); sv.height = Math.round(h * px); } sg.setTransform(px, 0, 0, px, 0, 0); sg.clearRect(0, 0, w, h);
    const R = geo.R, k = Math.min((w - 6) / 2 / R, (h - 8) / R), cx = w / 2, fl = h - 4; let q = sg.createLinearGradient(0, fl - R * k, 0, fl); q.addColorStop(0, `rgba(80,170,170,${0.15 + 0.4 * lit})`); q.addColorStop(1, 'rgba(20,60,70,.35)'); sg.fillStyle = q; sg.beginPath(); sg.arc(cx, fl, R * k, Math.PI, 0); sg.fill();
    if (F && F.pos) for (let i = 0, d = Math.max(1, Math.floor(F.n / 1500)); i < F.n; i += d) { const c = looks.get(F.a[i * 10 + 3]); sg.fillStyle = paint === 'lives' ? TINTS[F.a[i * 10 + 5]] || NONE : c ? c.css : NONE; sg.globalAlpha = (kindOn && F.a[i * 10 + 4] !== kindOn) || (labOn && F.lab && F.lab[i] !== labOn) ? 0.15 : 1; sg.fillRect(cx + F.pos[i * 3] * k - 0.7, fl - F.pos[i * 3 + 2] * k - 0.7, 1.5, 1.5); }
    sg.globalAlpha = 1; sg.strokeStyle = 'rgba(180,235,235,.5)'; sg.lineWidth = 1; sg.beginPath(); sg.arc(cx, fl, R * k, Math.PI, 0); sg.closePath(); sg.stroke(); sg.strokeStyle = '#fff'; sg.beginPath(); sg.moveTo(0, fl - focus * k); sg.lineTo(w, fl - focus * k); sg.stroke();
    if (document.activeElement !== $('focus') || !own) $('focus').value = focus; $('oFocus').textContent = `${Math.round(focus)} μm above the glass${own ? '' : ', follows'}`; $('autoFocus').setAttribute('aria-pressed', !own); for (const b of $('lens').children) b.setAttribute('aria-pressed', LENS.reduce((a, v) => Math.abs(Math.log(v / view.z)) < Math.abs(Math.log(a / view.z)) ? v : a) === +b.dataset.v);
  }
  const setFocus = v => { focus = Math.max(0, Math.min(geo.R, v)); own = true; };
  { const drag = e => { if (e.type !== 'pointerdown' && !e.buttons) return; const r = sv.getBoundingClientRect(); setFocus((r.bottom - 4 - e.clientY) / Math.min((r.width - 6) / 2 / geo.R, (r.height - 8) / geo.R)); if (e.type === 'pointerdown') try { sv.setPointerCapture(e.pointerId); } catch (_) {} }; sv.addEventListener('pointerdown', drag); sv.addEventListener('pointermove', drag); }
  // Three lenses, like the ones that turn on a microscope
  const LENS = [1, 4, 14]; function lens(v) { const p = pick && F && F.pos ? F.ids.indexOf(pick) : -1; if (p >= 0) { view.x = F.pos[p * 3]; view.y = F.pos[p * 3 + 1]; } view.z = v; hold(); } for (const b of $('lens').children) b.onclick = () => lens(+b.dataset.v);
  $('focus').oninput = e => setFocus(+e.target.value); $('autoFocus').onclick = () => { own = !own; };

  // ---- Touch, drag, zoom
  const ptr = new Map(); let moved = 0, pinch = 0;
  const zoom = (f, x, y) => { const s0 = S(), wx = view.x + (x - W / 2) / s0, wy = view.y - (y - H / 2) / s0; view.z = Math.max(1, Math.min(40, view.z * f)); const s1 = S(); view.x = wx - (x - W / 2) / s1; view.y = wy + (y - H / 2) / s1; hold(); };
  const spot = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { ptr.set(e.pointerId, spot(e)); moved = 0; if (ptr.size === 2) { const [p, q] = [...ptr.values()]; pinch = Math.hypot(p[0] - q[0], p[1] - q[1]); moved = 99; cv.style.touchAction = 'none'; } try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
  cv.addEventListener('pointermove', e => { const o = ptr.get(e.pointerId); if (!o) return; const p = spot(e); moved += Math.hypot(p[0] - o[0], p[1] - o[1]); ptr.set(e.pointerId, p); if (ptr.size === 1 && view.z > 1) { view.x -= (p[0] - o[0]) / S(); view.y += (p[1] - o[1]) / S(); hold(); } else if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; } });
  const up = e => { const tap = e.type === 'pointerup' && ptr.size === 1 && moved < 8, p = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (tap && p) choose(p); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = spot(e); zoom(Math.exp(-e.deltaY * 0.0016), p[0], p[1]); }, { passive: false });
  $('zIn').onclick = () => { const p = pick && F && F.pos ? F.ids.indexOf(pick) : -1; if (p >= 0 && view.z === 1) { view.x = F.pos[p * 3]; view.y = F.pos[p * 3 + 1]; view.z = 2; } zoom(1.8, W / 2, H / 2); }; $('zOut').onclick = () => zoom(1 / 1.8, W / 2, H / 2);
  function choose(p) { if (page.placing()) { page.put(view.x + (p[0] - W / 2) / S(), view.y - (p[1] - H / 2) / S(), focus); return; } if (!F || !F.pos) return; let best = 30, id = 0; for (let i = 0; i < F.n; i++) { const d = Math.hypot(X(F.pos[i * 3]) - p[0], Y(F.pos[i * 3 + 1]) - p[1]) - F.a[i * 10 + 2] * S() + soften(Math.abs(F.pos[i * 3 + 2] - focus)); if (d < best) { best = d; id = F.ids[i]; } } pick = id; if (id) own = false; kindOn = 0; labOn = 0; page.labs(labs, hist, labOn); send({ m: 'pick', id }); if (!id) { showCell(null); tag(); } }

  // ---- Words and numbers
  const num = x => Math.round(x).toLocaleString('en-US');
  const labName = id => (labs.find(l => l.id === id) || {}).name || 'the lab', nick = k => { const l = labs.find(l => l.kind === k); return l ? l.name : L.nick(k); };
  function heads() {
    $('hDay').textContent = 'Day ' + num(F.t / DAY); $('hN').textContent = num(F.n) + ' cells'; const s = hist[hist.length - 1]; if (s) $('hGen').textContent = `generation ${num(goal ? goal.gen : s.gen)}`;
    $('rate').textContent = !playing && !goal ? 'Paused. One step is 10 minutes in the drop.' : `One second here is ${pace(speed === 'max' || goal ? F.rate : Math.min(+speed, F.rate > 2 ? F.rate : +speed))} in the drop${inWorker ? '' : ', in the page itself'}. ${num(F.n)} cells followed one by one, 9,000 at most${F.full ? `; the limit has stopped ${num(F.full)} divisions` : ''}.`;
    jumpText();
  }
  const pace = v => v < 6 ? `${Math.round(v * 10)} minutes` : v < 144 ? `${(v / 6).toFixed(v < 60 ? 1 : 0)} hours` : `${(v / 144).toFixed(1)} days`;
  function jumpText() { $('jump').textContent = goal ? `Stop, ${Math.round(100 * Math.max(0, goal.gen - goal.from) / (goal.to - goal.from))}%` : 'Skip 50 generations'; }
  function portrait(c, genes, w) { c.width = c.height = w * 2; const q = c.getContext('2d'); q.scale(2, 2); const k = L.of(genes), [a, b] = L.axes(1, k.p, k.q); q.translate(w / 2, w / 2); q.rotate(-0.5); L.draw(q, k, w * 0.3 / Math.max(1.1, Math.sqrt(Math.max(a, b)), Math.max(a, b) * 0.68)); }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mixBar = inc => { const s = inc.reduce((a, b) => a + b, 0); return s > 0 ? `<div class="mix">${inc.map((v, i) => v / s > 0.01 ? `<i style="width:${100 * v / s}%;background:${TINTS[i]}"></i>` : '').join('')}</div>` : ''; };
  function mainly(inc) { const s = inc.reduce((a, b) => a + b, 0); if (!s) return 'has taken in nothing yet'; return 'lives on ' + [0, 1, 2, 3].filter(i => inc[i] / s > 0.05).sort((a, b) => inc[b] - inc[a]).map(i => `${L.LIVES[i]} (${Math.round(100 * inc[i] / s)}%)`).join(', '); }
  function showCell(d) {
    const box = $('cellBox'); if (!d) { box.innerHTML = '<h2>One cell</h2><p class="note">Tap a cell in the drop to read its genes.</p>'; box.dataset.id = ''; return; }
    if (d.gone) { pick = 0; const n = box.querySelector('.state'); if (n) n.textContent = 'This cell has died.'; return; }
    if (box.dataset.id !== String(d.id)) {
      const list = []; for (let i = 0; i < d.genes.length; i += 5) list.push(L.words(d.genes.slice(i, i + 5)));
      box.innerHTML = `<h2>One cell</h2><div class="who"><canvas></canvas><p><b>${esc(nick(d.kind))}</b><span class="state"></span></p></div><div class="now"></div><ul class="genes">${list.map(w => `<li class="${w.minus ? 'minus' : ''}"><i style="width:${Math.max(3, 44 * w.power)}px"></i><span>${esc(w.when)}, ${esc(w.what)}${w.how ? ' ' + w.how : ''}</span></li>`).join('')}</ul><button class="copy">Copy to the lab</button>`; box.querySelector('.copy').onclick = () => page.load(d.genes, d.lab && labs.find(l => l.kind === d.kind) ? labName(d.lab) : nick(d.kind) + ' copy');
      portrait(box.querySelector('canvas'), d.genes, 104); box.dataset.id = d.id;
    }
    box.querySelector('.state').textContent = `${(2 * d.r).toFixed(1)} μm wide, ${d.age < DAY ? Math.round(d.age / 3600) + ' hours' : (d.age / DAY).toFixed(1) + ' days'} old, generation ${d.gen}${d.v > 0.5 ? `, swims ${Math.round(d.v)} μm/s` : ''}. ${L.shape(d.p, d.q)[0].toUpperCase() + L.shape(d.p, d.q).slice(1)}. ${Math.round(d.y)} μm above the glass. ${d.body > 1 ? `In a body of ${d.body}. ` : 'Alone. '}${d.same > 1 ? `${num(d.same)} cells have these exact genes.` : 'The only one with these genes.'}${d.lab ? ` Descends from ${labName(d.lab)}, designed in the lab.` : ''}`;
    box.querySelector('.now').innerHTML = `<p class="note">It ${mainly(d.inc)}.</p>${mixBar(d.inc)}`;
  }
  let kindsAt = 0; function drawKinds() {
    const top = kinds.filter(k => k.n).sort((a, b) => b.n - a.n).slice(0, 5), box = $('kinds'); if (NOW() - kindsAt < 800 && box.children.length) return; kindsAt = NOW();
    while (box.children.length > top.length) box.lastChild.remove(); while (box.children.length < top.length) { const b = document.createElement('button'); b.className = 'kind'; b.innerHTML = '<canvas></canvas><span><b></b><small></small></span><em></em>'; b.onclick = () => onKind(+b.dataset.k); box.append(b); }
    top.forEach((k, i) => { const b = box.children[i]; if (b.dataset.k !== String(k.id)) { b.dataset.k = k.id; portrait(b.querySelector('canvas'), k.genes, 44); } b.setAttribute('aria-pressed', kindOn === k.id); b.querySelector('b').textContent = nick(k.id); b.querySelector('small').textContent = L.name(k) + (k.root ? ', from the lab' : k.lab ? `, descends from ${labName(k.lab)}` : ''); b.querySelector('em').textContent = num(k.n); });
  }
  function onKind(id) { kindOn = kindOn === id ? 0 : id; labOn = 0; page.labs(labs, hist, labOn); kindsAt = 0; drawKinds(); drawTree(); }

  // ---- Charts
  const nice = m => { const p = Math.pow(10, Math.floor(Math.log10(m))); return [1, 2, 2.5, 5, 10].map(k => k * p).find(v => v >= m) || m; };
  function chart(id, f, fmt, o) {
    const el = $(id), w = el.clientWidth, h = 190, l = 44, b = 24, t = 10, r = 12; if (!w || !hist.length) return; o = o || {};
    const T1 = Math.max(hist[hist.length - 1].t, DAY), x = v => l + (w - l - r) * v / T1, series = o.stack ? null : hist.map(f), lo = o.lo || 0, top = o.stack ? 1 : nice(Math.max(o.min || 1, ...series, ...(o.two ? hist.map(o.two) : [])) - lo) + lo, y = v => t + (h - t - b) * (1 - (v - lo) / (top - lo));
    let s = ''; for (const k of [0, 0.5, 1]) { const v = lo + (top - lo) * k; s += `<line x1="${l}" x2="${w - r}" y1="${y(v)}" y2="${y(v)}" stroke="#1b343d"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`; }
    s += `<text x="${l}" y="${h - 4}">day 0</text><text x="${w - r}" y="${h - 4}" text-anchor="end">day ${num(T1 / DAY)}</text>`;
    if (o.stack) { const n = 6, m = hist.map((_, i) => { const q = hist.slice(Math.max(0, i - n), i + 1).map(z => z.flow), v = [0, 1, 2, 3].map(k => q.reduce((a, z) => a + z[k], 0) / q.length), a = v.reduce((p, z) => p + z, 0) || 1; return v.map(z => z / a); }); hist.smooth = m;
      const cum = m.map(v => { let c = 0; return [0, ...v.map(z => c += z)]; }); for (let k = 0; k < 4; k++) { const up = hist.map((d, i) => `${x(d.t).toFixed(1)},${y(cum[i][k + 1]).toFixed(1)}`), dn = hist.map((d, i) => `${x(d.t).toFixed(1)},${y(cum[i][k]).toFixed(1)}`).reverse(); s += `<polygon points="${up.join(' ')} ${dn.join(' ')}" fill="${TINTS[k]}" stroke="#071318" stroke-width="1"/>`; } }
    else { s += `<polyline points="${hist.map((d, i) => `${x(d.t).toFixed(1)},${y(series[i]).toFixed(1)}`).join(' ')}" fill="none" stroke="#8fe3e0" stroke-width="2" stroke-linejoin="round"/>`; if (o.two) s += `<polyline points="${hist.map(d => `${x(d.t).toFixed(1)},${y(o.two(d)).toFixed(1)}`).join(' ')}" fill="none" stroke="#c98500" stroke-width="2" stroke-linejoin="round"/>`; }
    el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.innerHTML = s + '<g class="tip"></g>'; const tip = el.lastChild;
    el.onpointermove = e => { const q = (e.clientX - el.getBoundingClientRect().left), i = Math.max(0, Math.min(hist.length - 1, Math.round((q - l) / (w - l - r) * T1 / (T1 / (hist.length - 1 || 1))))), d = hist[i]; if (!d) return; const rows = o.stack ? hist.smooth[i].map((v, k) => `${LIVES[k]} ${Math.round(100 * v)}%`).reverse() : o.two ? [`${o.names[0]} ${fmt(f(d))}`, `${o.names[1]} ${fmt(o.two(d))}`] : [fmt(f(d), true)], bw = o.stack ? 168 : o.two ? 190 : 100, bh = 24 + rows.length * 18, bx = x(d.t) + bw + 12 > w ? x(d.t) - bw - 8 : x(d.t) + 8; tip.innerHTML = `<line x1="${x(d.t)}" x2="${x(d.t)}" y1="${t}" y2="${h - b}" stroke="#e6f1f2"/><rect x="${bx}" y="${t}" width="${bw}" height="${bh}" rx="6"/><text x="${bx + 9}" y="${t + 18}">day ${num(d.t / DAY)}</text>${rows.map((v, k) => `<text class="v" x="${bx + 9}" y="${t + 36 + k * 18}">${v}</text>`).join('')}`; };
    el.onpointerleave = () => { tip.innerHTML = ''; };
  }
  function drawCharts() {
    chart('cIncome', null, v => Math.round(v * 100) + '%', { stack: true }); chart('cGenes', d => d.genes, v => +v.toFixed(1), { min: 4 }); chart('cBody', d => d.perBody, (v, long) => +v.toFixed(long ? 3 : 1), { lo: 1, min: 2 }); chart('cPop', d => d.n, num, { min: 100 }); chart('cForm', d => d.p || 1, v => +v.toFixed(2), { lo: 1, min: 1.4, two: d => d.q || 1, names: ['Length to width', 'Width to thickness'] });
    const k = Math.max(1, Math.floor(hist.length / 12)), rows = hist.filter((_, i) => i % k === 0 || i === hist.length - 1);
    $('numbers').innerHTML = '<tr><th>Day</th><th>Generation</th><th>Cells</th><th>Genes</th><th>Cells per body</th><th>Largest body</th><th>Length to width</th><th>Width to thickness</th><th>Light</th><th>Food</th><th>Dead matter</th><th>Other cells</th></tr>' + rows.map(d => `<tr><td>${num(d.t / DAY)}</td><td>${num(d.gen)}</td><td>${num(d.n)}</td><td>${d.genes.toFixed(1)}</td><td>${d.perBody.toFixed(2)}</td><td>${d.big || 1}</td><td>${(d.p || 1).toFixed(2)}</td><td>${(d.q || 1).toFixed(2)}</td>${d.flow.map(v => `<td>${Math.round(v * 100)}%</td>`).join('')}</tr>`).join('');
  }
  let treeAt = 0; function drawTree() {
    treeAt = NOW(); const el = $('tree'), w = Math.max(300, $('treeBox').clientWidth); if ($('kin').hidden || !F || !kinds.length) return; const T1 = Math.max(F.t, DAY), by = new Map(kinds.map(k => [k.id, k])), keep = new Set();
    for (const k of kinds.slice().sort((a, b) => (b.n - a.n) || (b.peak - a.peak)).slice(0, 26)) { let q = k; while (q && !keep.has(q.id)) { keep.add(q.id); q = by.get(q.parent); } }
    const kids = new Map(); for (const id of keep) { const k = by.get(id); let p = k.parent; if (!keep.has(p)) p = 0; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(k); }
    const rows = [], walk = p => { for (const k of (kids.get(p) || []).sort((a, b) => b.born - a.born)) { rows.push(k); walk(k.id); } }; walk(0);
    const slim = $('treeBox').clientWidth < 560, row = 26, l = 10, r = slim ? 150 : 340, x = t => l + (w - l - r) * t / T1, y = new Map(rows.map((k, i) => [k.id, 18 + i * row])); let s = '';
    for (const k of rows) { const Yk = y.get(k.id), e = k.n ? T1 : k.end, look = L.of(k.genes), th = k.n ? Math.min(14, 2.5 + 2.2 * Math.log10(1 + k.n) * 1.6) : 2; s += `<g class="b ${kindOn === k.id ? 'on' : ''}" data-k="${k.id}" opacity="${k.n ? 1 : 0.55}"><rect x="0" y="${Yk - 13}" width="${w}" height="${row}" fill="transparent"/>${y.has(k.parent) ? `<path d="M${x(k.born)} ${y.get(k.parent)}V${Yk}" stroke="#46636d" fill="none"/>` : ''}<line x1="${x(k.born)}" x2="${Math.max(x(e), x(k.born) + 3)}" y1="${Yk}" y2="${Yk}" stroke="${look.css}" stroke-width="${th.toFixed(1)}" stroke-linecap="round"/><text x="${Math.max(x(e), x(k.born) + 3) + 10}" y="${Yk + 4.5}">${esc(nick(k.id))}${k.root ? ' (lab)' : ''}${k.n ? ` · ${num(k.n)}${slim ? '' : ' · ' + esc(L.name(k))}` : slim ? '' : `, died out day ${num(k.end / DAY)}`}</text></g>`; }
    const h = rows.length * row + 14; el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.style.height = h + 'px'; el.innerHTML = s;
  }
  $('tree').addEventListener('click', e => { const b = e.target.closest('.b'); if (b) onKind(+b.dataset.k); });

  // ---- Controls
  function setPlay(p) { playing = p; $('play').setAttribute('aria-label', p ? 'Pause' : 'Play'); $('playIcon').setAttribute('d', p ? 'M5 3h4v14H5zM11 3h4v14h-4z' : 'M5 2.5v15l12-7.5z'); }
  function seg(id, v) { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); }
  $('play').onclick = () => { setPlay(!playing); goal = null; send({ m: 'speed', v: playing ? val(speed) : 0 }); };
  $('speed').onclick = e => { const v = e.target.dataset.v; if (!v) return; speed = v; seg('speed', v); setPlay(true); send({ m: 'speed', v: val(v) }); };
  $('paint').onclick = e => { const v = e.target.dataset.v; if (!v) return; paint = v; seg('paint', v); legend(); };
  $('jump').onclick = () => { if (goal) { goal = null; setPlay(false); send({ m: 'speed', v: 0 }); jumpText(); } else if (F && F.n) { setPlay(true); goal = { from: 0, to: 1, gen: 0 }; send({ m: 'jump', gens: 50 }); } };
  $('reset').onclick = () => { setPlay(true); fresh(); }; $('again').onclick = () => { setPlay(true); fresh(); };
  $('veilBtn').onclick = () => { $('seed').value = +$('seed').value + 1; setPlay(true); fresh(); };
  const say = () => { $('oLight').textContent = `${$('light').value} μmol/m²/s`; $('oFeed').textContent = `${$('feed').value} mM a day`; $('oSticky').textContent = +$('sticky').value === 1 ? 'plain water' : `${$('sticky').value} times water`; $('oTemp').textContent = `${$('temp').value} °C`; };
  for (const k of ['light', 'feed', 'sticky', 'temp']) $(k).oninput = () => { say(); send && send({ m: 'set', v: water() }); };
  const setWater = o => { for (const k of ['light', 'feed', 'sticky', 'temp']) $(k).value = o[k]; say(); };
  $('evolved').onclick = async () => { $('evolvedNote').textContent = 'Opening...'; try { const d = await fetch('evolved.json').then(r => r.json()); setWater(d.save.o); $('seed').value = d.save.o.seed; $('eat').checked = d.save.o.eat; setPlay(true); speed = '1'; seg('speed', speed); begin(Object.assign({}, d.save.o, { from: d.save, history: d.history, every: d.every })); $('evolvedNote').textContent = d.note; } catch (e) { $('evolvedNote').textContent = 'It could not be opened.'; } };
  function legend() { $('legend').innerHTML = (paint === 'lives' ? LIVES : ['Light catchers', 'Food pumps', 'Digesting enzymes', 'Hunting gear']).map((n, i) => `<span style="--k:${TINTS[i]}">${n}</span>`).join('') + (paint === 'lives' ? '' : '<span style="--k:#e6f1f2">Zoom in to see parts</span>'); }
  $('keys').innerHTML = LIVES.map((n, i) => `<span style="--k:${TINTS[i]}">${n}</span>`).join('');
  page = CellLabPage({ $, open: () => { if (shown !== 'lab') open('lab'); at0.lab = 0; $('panel').scrollTop = 0; }, esc, num, portrait, mainly, mixBar, send: d => send && send(d), source: () => SRC, water: () => Object.assign(water(), { eat: opts.eat !== false }),
    show: id => { labOn = labOn === id ? 0 : id; kindOn = 0; kindsAt = 0; drawKinds(); page.labs(labs, hist, labOn); },
    begin: (genes, name) => { setPlay(true); begin(Object.assign({ seed: Math.max(1, +$('seed').value | 0), eat: $('eat').checked, ancestor: genes, lab: name }, water())); } });
  // Sections open one at a time next to the drop, and the drop stays in view
  const NAV = [...$('nav').children], at0 = {}; let shown = '';
  function open(id) {
    if (shown) { at0[shown] = $('panel').scrollTop; $(shown).hidden = true; } shown = id === shown ? '' : id || '';
    $('panel').hidden = !shown; $('frame').classList.toggle('open', !!shown); for (const b of NAV) b.setAttribute('aria-expanded', b.dataset.s === shown);
    if (shown) { $(shown).hidden = false; $('panel').scrollTop = at0[shown] || 0; redraw(); } tag();
  }
  function tag() { const c = $('cellBox').querySelector('b'); $('tag').hidden = !c || !pick || shown === 'cells'; if (c) $('tag').textContent = `${c.textContent}: read its genes`; }
  $('nav').onclick = e => { if (e.target.dataset.s) open(e.target.dataset.s); }; $('tag').onclick = () => { at0.cells = 0; open('cells'); };
  addEventListener('keydown', e => { if (e.key === 'Escape' && shown) { const b = NAV.find(b => b.dataset.s === shown); open(''); b.focus(); } });
  const redraw = () => { drawCharts(); drawTree(); page.labs(labs, hist, labOn); };
  const ro = new ResizeObserver(() => { size(); hold(); redraw(); }); ro.observe($('cv')); ro.observe($('panel'));
  setWater({ light: 100, feed: 10, sticky: 1, temp: 20 }); $('seed').value = 1; seg('speed', speed); seg('paint', paint); legend(); size(); hold(); paintDrop(); connect().then(fresh);
}
