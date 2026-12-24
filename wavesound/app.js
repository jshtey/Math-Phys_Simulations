(function () {
  'use strict';
  const $ = id => document.getElementById(id), M = Melody, box = WaveBox(), { A, N } = box;
  const cv = $('view'), ctx = cv.getContext('2d'), COLORS = ['255,122,184', '109,240,194', '255,255,255', '190,150,255'];
  const NX = 240, NY = 160, field = new Float32Array(NX * NY), small = document.createElement('canvas');
  small.width = NX; small.height = NY;
  const sctx = small.getContext('2d'), img = sctx.createImageData(NX, NY);
  const PICTURE = 0.25;        // swings a second of the lowest standing wave in the picture, as fast as in the 2D Wave Sandbox
  const FULL = 0.6;            // the wave height that reaches the top of the picture in Melody
  const S = {
    mode: 'drum', running: !matchMedia('(prefers-reduced-motion: reduce)').matches, vol: 0.7, big: false,
    drum: { dots: 2, low: 150, ring: 4, tone: 0.04, finger: 0.08, echo: 0, rain: false },
    melody: { dots: 2, curve: 0, scale: 'pentatonic', base: 57, oct: 2, speed: 0.12, bright: false, echo: 0.35, rain: true }
  };
  const mine = () => S[S.mode];
  // Places on the picture run from 0 to 1, left to right and top to bottom. On an upright screen the box is turned, long side up.
  let tall = false, W = 3, H = 2, dpr = 1;
  const place = (sx, sy) => tall ? [sy * A, sx] : [sx * A, sy];
  const ears = [[0.28, 0.36], [0.74, 0.62], [0.62, 0.22], [0.36, 0.78]].map(p => ({ x: p[0], y: p[1], trail: [] }));
  const riders = COLORS.map(() => ({ x: 0, trail: [], note: null, h: NaN }));
  // Uneven gaps between the dots, so that on a curve that repeats they don't all play the same note
  const GAP = [0, 0.382, 0.764, 0.146];
  let head = 0.06, slice = 0.4, time = 0, amp = 1;

  /* ---- Sound ---- */
  let audio = null, node = null, send = () => {}, quietTimer;
  const live = () => audio && node && audio.state === 'running' && S.running;
  async function start() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { hint('This browser can’t play the sound.'); return; }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* only on iPhones: sound even in silent mode */ }
    audio = new Ctx({ latencyHint: 'interactive' });
    audio.onstatechange = sync;
    audio.resume().catch(() => {});
    const code = `const make = ${makeSoundEngine};
      registerProcessor('wave-sound', class extends AudioWorkletProcessor {
        constructor(o) { super(); this.e = make(sampleRate, o.processorOptions.n); this.port.onmessage = m => this.e.msg(m.data); }
        process(i, o) { this.e.render(o[0][0], o[0][1]); return true; }
      });`;
    try {
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      await audio.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      node = new AudioWorkletNode(audio, 'wave-sound', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { n: N } });
      send = m => node.port.postMessage(m);
    } catch {   // where a worklet isn't allowed, the same engine runs on the page itself
      const engine = makeSoundEngine(audio.sampleRate, N);
      node = audio.createScriptProcessor(1024, 0, 2);
      node.onaudioprocess = e => engine.render(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1));
      send = m => engine.msg(m);
    }
    node.connect(audio.destination);
    tune(); listen(); settings();
    for (const [a, at] of waiting) if (performance.now() - at < 1500) send({ kick: a });
    waiting.length = 0; sync();
  }
  const waiting = [];          // taps made while the sound is still starting up
  function unlock() {          // called from taps only
    if (!audio) start(); else if (S.running && audio.state !== 'running') audio.resume().catch(() => {});
  }
  const settings = () => send({ set: {
    vol: S.vol * S.vol, run: S.running && !document.hidden ? 1 : 0, drum: S.mode === 'drum' ? 1 : 0, melody: S.mode === 'melody' ? 1 : 0,
    echo: mine().echo * 0.7, pluck: S.melody.scale !== 'smooth', bright: S.melody.bright } });
  const tune = () => { const d = S.drum; send({ freqs: box.freqs(d.low), rates: box.rates(d.ring, d.tone) }); };
  // How loudly each ear hears each standing wave: its height at every dot. Dots on the left are louder in the left ear.
  function listen() {
    const left = new Float64Array(N), right = new Float64Array(N), n = S.drum.dots;
    for (const e of ears.slice(0, n)) {
      const [x, y] = place(e.x, e.y), pan = (0.1 + 0.8 * e.x) * Math.PI / 2, l = 1.1 * Math.cos(pan) / Math.sqrt(n), r = 1.1 * Math.sin(pan) / Math.sqrt(n);
      for (let k = 0; k < N; k++) { const h = box.shape(k, x, y); left[k] += l * h; right[k] += r * h; }
    }
    send({ left, right });
  }
  function kick(a) {
    box.kick(a);
    if (S.mode !== 'drum') return;
    if (node) { if (live()) send({ kick: a }); } else if (audio) waiting.push([a, performance.now()]);
  }
  const tap = (sx, sy, strength) => { const [x, y] = place(sx, sy); kick(box.tap(x, y, S.mode === 'drum' ? S.drum.finger : 0.1, strength)); };
  function run(on) {
    S.running = on; clearTimeout(quietTimer);
    if (on) unlock();
    settings();
    if (!on && audio) quietTimer = setTimeout(() => { if (!S.running) audio.suspend(); }, 150);   // after the sound has faded
    sync();
  }
  document.addEventListener('visibilitychange', () => {
    settings(); if (!audio) return;
    clearTimeout(quietTimer);
    if (document.hidden) quietTimer = setTimeout(() => audio.suspend(), 150); else if (S.running) audio.resume().catch(() => {});
  });

  /* ---- Curves ---- */
  const CURVES = [
    ['Water', null], ['Moving waves', 'sin(x - t) + 0.5 sin(3x + t)'], ['Sine', 'sin(x)'], ['Mountains', 'sin(x) + sin(2x)/2 + sin(4x)/3'],
    ['Beats', 'sin(5x) + sin(6x)'], ['Bounces', 'abs(cos(x)) exp(-x/6)'], ['Zigzag', 'asin(sin(2x))'], ['Faster', 'sin(x^2/3)']];
  let f = null, lo = -1, hi = 1;
  const X = 4 * Math.PI;
  function setCurve(i, text) {
    const src = text ?? CURVES[i][1];
    if (src) {
      let g, r;
      try { g = M.parse(src); r = M.range(g, 0, X); } catch (e) { $('error').textContent = e.message; $('error').hidden = false; return false; }
      f = g; [lo, hi] = r; if (text === undefined) $('fn').value = src;
    } else f = null;
    $('error').hidden = true; S.melody.curve = i; time = 0;
    riders.forEach(r => { r.trail.length = 0; }); sync(); return true;
  }
  // The height of the curve at sx, from -1 to 1 when it is on the picture
  function height(sx) {
    if (f) { const v = f(sx * X, time); return Number.isFinite(v) ? 2 * (v - lo) / (hi - lo) - 1 : NaN; }
    const [x, y] = place(sx, slice); return box.at(x, y) / FULL;
  }
  const clamp = v => Math.max(-1, Math.min(1, v));
  const toY = h => H * (0.5 - 0.44 * clamp(h));

  /* ---- Picture ---- */
  function water(dim) {
    box.field(NX, NY, field);
    let top = 0; for (const v of field) top = Math.max(top, Math.abs(v));
    amp += (Math.max(0.12, 0.6 * top) - amp) * 0.15;
    const d = img.data;
    for (let i = 0; i < field.length; i++) {
      const v = Math.max(-1, Math.min(1, field[i] / amp)), j = 4 * i, p = Math.abs(v) ** 0.75 * dim;
      if (v >= 0) { d[j] = 26 + 224 * p; d[j + 1] = 32 + 168 * p; d[j + 2] = 48 + 32 * p; }
      else { d[j] = 26 + 24 * p; d[j + 1] = 32 + 118 * p; d[j + 2] = 48 + 207 * p; }
      d[j + 3] = 255;
    }
    sctx.putImageData(img, 0, 0);
    ctx.save(); ctx.imageSmoothingQuality = 'high';
    if (tall) ctx.transform(0, H / NX, W / NY, 0, 0, 0); else ctx.transform(W / NX, 0, 0, H / NY, 0, 0);
    ctx.drawImage(small, 0, 0); ctx.restore();
  }
  const glows = COLORS.map(c => {
    const g = document.createElement('canvas'); g.width = g.height = 128;
    const x = g.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, `rgba(${c},.85)`); r.addColorStop(0.25, `rgba(${c},.32)`); r.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = r; x.fillRect(0, 0, 128, 128); return g;
  });
  function dot(i, x, y, strength) {
    const r = (18 + 26 * strength) * unit;
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glows[i], x - r, y - r, 2 * r, 2 * r); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgb(${COLORS[i]})`; ctx.beginPath(); ctx.arc(x, y, 6.5 * unit, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 3 * unit, 0, 7); ctx.fill();
  }
  // A trail that thins out and fades with age. pts: [x, y, time], where a null y breaks the line
  function trail(i, pts, now, life) {
    ctx.lineCap = 'butt';
    for (const [wide, bright] of [[9, 0.2], [3, 0.9]]) for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k]; if (a[1] === null || b[1] === null) continue;
      const age = 1 - (now - b[2]) / life; if (age <= 0) continue;
      ctx.strokeStyle = `rgba(${COLORS[i]},${bright * age})`; ctx.lineWidth = wide * unit * (0.35 + 0.65 * age);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  const forget = (t, now, life) => { while (t.length && now - t[0][2] > life) t.shift(); };
  let unit = 1;

  function drawDrum(now) {
    water(1);
    ears.slice(0, S.drum.dots).forEach((e, i) => {
      const [bx, by] = place(e.x, e.y), u = box.at(bx, by), x = e.x * W, y = e.y * H, up = Math.max(-1.3, Math.min(1.3, u / 0.35)) * 26 * unit;
      if (S.running) e.trail.push([0, up, now]); forget(e.trail, now, 1.6);
      ctx.strokeStyle = `rgba(${COLORS[i]},.55)`; ctx.lineWidth = 1.5 * unit;
      ctx.beginPath(); ctx.arc(x, y, 13 * unit, 0, 7); ctx.stroke();
      trail(i, e.trail.map(p => [x - (now - p[2]) * 62 * unit, y - p[1], p[2]]), now, 1.6);
      dot(i, x, y - up, Math.min(1, Math.abs(u) * 3));
    });
  }
  const levels = () => { const m = S.melody, all = M.notes(m.scale, m.base, m.oct); return all.length ? all : Array.from({ length: m.oct + 1 }, (_, o) => m.base + 12 * o); };
  function drawMelody(now) {
    const m = S.melody;
    if (f) { ctx.fillStyle = '#121728'; ctx.fillRect(0, 0, W, H); } else water(0.42);
    // the pitches, as lines across
    ctx.font = `${12 * unit}px system-ui,sans-serif`; ctx.textBaseline = 'middle';
    const playing = new Map(); riders.slice(0, m.dots).forEach((r, i) => { if (r.note !== null && m.scale !== 'smooth') playing.set(r.note, i); });
    for (const n of levels()) {
      const y = toY((n - m.base) / (6 * m.oct) - 1), root = (n - m.base) % 12 === 0, who = playing.get(n);
      ctx.strokeStyle = who === undefined ? `rgba(164,175,200,${root ? 0.3 : 0.12})` : `rgba(${COLORS[who]},.65)`; ctx.lineWidth = (who === undefined ? 1 : 2) * unit;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      if (root) { ctx.fillStyle = 'rgba(200,209,230,.85)'; ctx.fillText(M.label(n), 8 * unit, y - 9 * unit); }
    }
    if (!f) {   // where the slice through the water is taken
      const y = slice * H;
      ctx.setLineDash([5 * unit, 6 * unit]); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.2 * unit;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(W - 16 * unit, y, 7 * unit, 0, 7); ctx.fill();
    }
    // the curve
    const steps = 480; ctx.beginPath(); let pen = false, was = 0;
    for (let k = 0; k <= steps; k++) {
      const h = f ? height(k / steps) : sliceAt(k / steps);
      if (Number.isNaN(h) || (pen && Math.abs(h - was) > 1.2)) pen = false;
      if (Number.isNaN(h)) continue;
      const x = k / steps * W, y = toY(h); if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y); pen = true; was = h;
    }
    ctx.lineJoin = 'round';
    for (const [w, c] of [[9, 'rgba(95,165,255,.16)'], [2.4, '#9cc6ff']]) { ctx.lineWidth = w * unit; ctx.strokeStyle = c; ctx.stroke(); }
    riders.slice(0, m.dots).forEach((r, i) => {
      forget(r.trail, now, 1.1); trail(i, r.trail, now, 1.1);
      if (Number.isNaN(r.h)) return;
      const x = r.x * W, y = toY(r.h); dot(i, x, y, r.on ? 0.8 : 0.1);
      if (r.on && m.scale !== 'smooth') { ctx.fillStyle = `rgb(${COLORS[i]})`; ctx.font = `600 ${14 * unit}px system-ui,sans-serif`; const flip = x > W - 60 * unit; ctx.textAlign = flip ? 'right' : 'left'; ctx.fillText(M.label(r.note), x + (flip ? -14 : 14) * unit, y - 14 * unit); ctx.textAlign = 'left'; }
    });
  }
  // The slice is read from the grid that is already calculated for the picture
  function sliceAt(sx) {
    const p = sx * ((tall ? NY : NX) - 1), q = slice * ((tall ? NX : NY) - 1), i = Math.min(Math.floor(p), (tall ? NY : NX) - 2), j = Math.min(Math.floor(q), (tall ? NX : NY) - 2), a = p - i, b = q - j;
    const g = (i, j) => tall ? field[i * NX + j] : field[j * NX + i];
    return ((g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b) / FULL;
  }

  let last = 0, drop = 0.4, scrub = false;
  function frame(stamp) {
    const now = stamp / 1000, dt = Math.min(0.1, Math.max(0, now - last)); last = now;
    if (S.running) {
      const drum = S.mode === 'drum';
      box.step(dt, PICTURE, Math.log(1000) / (drum ? S.drum.ring : 14));
      time += dt;
      if (mine().rain && (drum || !f) && (drop -= dt) < 0) {
        drop = (drum ? 0.35 : 0.8) + Math.random() * 1.1;
        tap(0.08 + 0.84 * Math.random(), 0.08 + 0.84 * Math.random(), drum ? 0.4 + 0.6 * Math.random() : 0.9);
      }
      if (!drum) ride(dt, now);
    }
    if (S.mode === 'drum') drawDrum(now); else drawMelody(now);
    requestAnimationFrame(frame);
  }
  function ride(dt, now) {
    const m = S.melody;
    if (!scrub) head = (head + m.speed * dt) % 1;
    // Still water has nothing to say: the dots go quiet when it is calm
    let calm = false; if (!f) { let e = 0; for (let k = 0; k < N; k++) e += box.re[k] ** 2 + box.im[k] ** 2; calm = e < 4e-5; }
    const voices = riders.slice(0, m.dots).map((r, i) => {
      const x = (head + GAP[i]) % 1, jumped = Math.abs(x - r.x) > 0.5;
      r.x = x; r.h = height(x); r.on = !Number.isNaN(r.h) && !calm && !jumped;
      r.note = Number.isNaN(r.h) ? null : M.pitch(r.h, m.scale, m.base, m.oct);
      if (jumped) r.trail.push([0, null, now]);
      r.trail.push([x * W, Number.isNaN(r.h) ? null : toY(r.h), now]);
      return r.on ? { f: M.hertz(r.note), g: 1 / Math.sqrt(m.dots), pan: 0.12 + 0.76 * x, note: r.note } : { f: 0 };
    });
    send({ voices });
  }

  function size() {
    if (S.big) {
      const w = innerWidth - 16; tall = innerHeight > innerWidth;
      const h = innerHeight - 24 - document.querySelector('.bar').offsetHeight, ar = tall ? 2 / 3 : 3 / 2;
      $('stage').style.setProperty('--w', Math.min(w, h * ar) + 'px'); $('stage').style.setProperty('--ar', tall ? '2/3' : '3/2');
    } else tall = false;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
    if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; }
    W = cv.width; H = cv.height; unit = dpr * Math.max(0.8, Math.min(1.35, W / dpr / 640));
    for (const r of riders) r.trail.length = 0;
    listen();
  }

  /* ---- Touch and mouse ---- */
  const fingers = new Map();
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const inside = v => Math.max(0.02, Math.min(0.98, v));
  function grab(e, p) {        // what a finger lands on: a listening dot, the slice line, the curve or the water
    const w = cv.clientWidth, h = cv.clientHeight, reach = e.pointerType === 'mouse' ? 18 : 28;
    if (S.mode === 'drum') {
      let best = null, near = reach;
      for (const q of ears.slice(0, S.drum.dots)) { const d = Math.hypot((q.x - p[0]) * w, (q.y - p[1]) * h); if (d < near) { near = d; best = q; } }
      return best;
    }
    if (f) return 'head';
    return Math.abs(p[1] - slice) * h < reach && (1 - p[0]) * w < 56 ? 'slice' : null;
  }
  function drag(g, p) {
    if (g.on === 'slice') slice = inside(p[1]);
    else if (g.on === 'head') { let d = p[0] - g.x; head = ((head + d) % 1 + 1) % 1; }
    else if (g.on) { g.on.x = inside(p[0]); g.on.y = inside(p[1]); listen(); }
    else if (Math.hypot((p[0] - g.hit[0]) * 1.5, p[1] - g.hit[1]) > 0.09) { tap(inside(p[0]), inside(p[1]), 0.6); g.hit = p; }
    g.x = p[0];
  }
  cv.addEventListener('pointerdown', e => {
    if (e.button) return;
    const p = at(e), g = { on: grab(e, p), x: p[0], hit: p };
    cv.setPointerCapture(e.pointerId); if (!S.running) run(true); else unlock();
    fingers.set(e.pointerId, g);
    if (g.on === 'head') {     // the nearest dot comes to the finger
      const n = S.melody.dots; let d = 1;
      for (let i = 0; i < n; i++) { let q = (p[0] - head - GAP[i]) % 1; q -= Math.round(q); if (Math.abs(q) < Math.abs(d)) d = q; }
      head = ((head + d) % 1 + 1) % 1; scrub = true; riders.forEach(r => { r.trail.length = 0; });
    } else if (!g.on) tap(inside(p[0]), inside(p[1]), 1);
  });
  cv.addEventListener('pointermove', e => { const g = fingers.get(e.pointerId); if (g) drag(g, at(e)); });
  for (const end of ['pointerup', 'pointercancel']) cv.addEventListener(end, e => { fingers.delete(e.pointerId); scrub = [...fingers.values()].some(g => g.on === 'head'); });
  for (const end of ['pointerup', 'click']) cv.addEventListener(end, unlock);   // an iPhone counts the lift of a finger as the tap, not the press

  /* ---- Controls ---- */
  const hint = t => { $('hint').hidden = !t; if (t) $('hint').textContent = t; };
  const press = (id, v) => $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
  function sync() {
    const drum = S.mode === 'drum', d = S.drum, m = S.melody, on = audio && audio.state === 'running' && S.running;
    $('pico').setAttribute('d', on ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z');
    $('play').setAttribute('aria-label', on ? 'Pause' : audio ? 'Play' : 'Turn on the sound');
    hint(on ? '' : audio && !S.running ? 'Paused' : drum || !m.curve && !f ? 'Tap the water to turn on the sound' : 'Tap the curve to turn on the sound');
    $('lead').textContent = drum ? 'Tap the water like a drum. You hear the wave itself, at the dots. Drag them to listen somewhere else.'
      : 'Glowing dots ride the curve, and their height sets the pitch.';
    cv.setAttribute('aria-label', drum ? 'Water seen from above, with crests in gold and troughs in blue, and glowing dots where you listen' : 'A curve with glowing dots riding on it');
    $('drumctl').hidden = !drum; $('melodyctl').hidden = drum;
    $('calm').hidden = !drum && !!f; $('rain').closest('label').hidden = !drum && !!f;
    press('mode', S.mode); press('ddots', d.dots); press('mdots', m.dots); press('curves', m.curve); press('scales', m.scale); press('voice', +m.bright);
    $('lowout').textContent = d.low + ' Hz'; $('ringout').textContent = d.ring.toFixed(1) + ' s'; $('fingerout').textContent = Math.round(d.finger * 100) + '%';
    $('toneout').textContent = d.tone === 0 ? 'Gong' : (d.tone * 100).toFixed(1) + '%';
    $('baseout').textContent = M.label(m.base); $('octout').textContent = m.oct + (m.oct === 1 ? ' octave' : ' octaves'); $('speedout').textContent = m.speed ? (1 / m.speed).toFixed(1) + ' s' : 'Still';
    $('echo').value = mine().echo; $('echoout').textContent = mine().echo ? Math.round(mine().echo * 100) + '%' : 'Off'; $('rain').checked = mine().rain;
    $('curvehint').textContent = f ? 'Use x, which runs from 0 to 4π, and t for time. Drag on the curve to move the dots yourself.' : 'The curve is the height of the water along the dashed line. Drag its white handle to move it.';
    $('slow').textContent = Math.round(d.low / PICTURE); $('slowhz').textContent = d.low;
    MODES.forEach(([a, b], i) => { $('modes').children[i].textContent = `${a} × ${b}: ${Math.round(d.low * box.ratio[find(a, b)])} Hz`; });
    $('big').setAttribute('aria-pressed', String(S.big)); $('big').setAttribute('aria-label', S.big ? 'Show the controls' : 'Show only the picture');
    $('bico').setAttribute('d', S.big ? 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' : 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5');
  }
  const MODES = [[1, 1], [2, 1], [1, 2], [3, 1], [2, 2], [3, 2], [4, 3], [6, 4]];
  const find = (a, b) => box.m.findIndex((m, k) => m === a && box.n[k] === b);
  const buttons = (id, list, cls, act) => list.forEach(([v, name]) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.dataset.v = v; b.textContent = name; b.onclick = () => act(v); $(id).append(b); });
  const four = [1, 2, 3, 4].map(n => [n, n]);
  buttons('ddots', four, '', n => { S.drum.dots = n; listen(); sync(); });
  buttons('mdots', four, '', n => { S.melody.dots = n; riders.forEach(r => { r.trail.length = 0; }); sync(); });
  buttons('curves', CURVES.map((c, i) => [i, c[0]]), 'chip', i => setCurve(i));
  buttons('scales', Object.entries(M.SCALES).map(([k, s]) => [k, s.name]), 'chip', k => { S.melody.scale = k; settings(); sync(); });
  buttons('modes', MODES.map(([a, b]) => [a + 'x' + b, '']), 'chip', v => {
    const [a, b] = v.split('x').map(Number), k = new Float32Array(N); k[find(a, b)] = 0.45;
    if (!S.running) run(true); else unlock();
    kick(k);
  });
  $('voice').onclick = e => { if (e.target.dataset.v) { S.melody.bright = e.target.dataset.v === '1'; settings(); sync(); } };
  function calm() { box.calm(); send({ calm: true }); }
  $('mode').onclick = e => {
    const v = e.target.dataset.v; if (!v || v === S.mode) return;
    S.mode = v; calm(); drop = 0.2; ears.forEach(q => { q.trail.length = 0; }); riders.forEach(q => { q.trail.length = 0; }); settings(); sync();
  };
  $('calm').onclick = calm;
  $('play').onclick = () => { if (!audio) run(true); else if (S.running && audio.state !== 'running') unlock(); else run(!S.running); };
  $('typed').onsubmit = e => { e.preventDefault(); if (setCurve(-1, $('fn').value)) $('fn').blur(); };
  $('vol').oninput = e => { S.vol = +e.target.value; settings(); };
  for (const k of ['low', 'ring', 'tone', 'finger']) $(k).oninput = e => { S.drum[k] = +e.target.value; tune(); sync(); };
  for (const k of ['base', 'oct', 'speed']) $(k).oninput = e => { S.melody[k] = +e.target.value; sync(); };
  $('echo').oninput = e => { mine().echo = +e.target.value; settings(); sync(); };
  $('rain').onchange = e => { mine().rain = e.target.checked; };
  const setBig = on => { S.big = on; document.body.classList.toggle('big', on); sync(); size(); };
  $('big').onclick = () => setBig(!S.big);
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && S.big) setBig(false);
    if (e.code === 'Space' && !/INPUT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); $('play').click(); }
  });
  new ResizeObserver(size).observe($('cv')); addEventListener('resize', size);
  size(); sync(); if (S.running) tap(0.5, 0.45, 1);
  requestAnimationFrame(frame);
})();
