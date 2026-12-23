(function () {
  'use strict';
  const $ = id => document.getElementById(id), sim = Wave.WaveSim();
  const { nx, ny } = sim, cv = $('view'), ctx = cv.getContext('2d'), img = ctx.createImageData(nx, ny);
  let running = true, tool = 'up', brush = 7, ptr = null, amp = 1;

  function draw() {
    // Scale the colours to the biggest waves, easing so that they don't flicker.
    // With wrapped edges and no walls nothing pins the water level, so measure from its mean.
    let top = 0, level = 0;
    if (sim.wrap && !sim.wall.includes(1)) { for (const v of sim.u) level += v; level /= sim.u.length; }
    for (let i = 0; i < sim.u.length; i++) top = Math.max(top, Math.abs(sim.u[i] - level));
    amp += (Math.max(0.3, 0.6 * top) - amp) * 0.15;
    const d = img.data;
    for (let i = 0; i < sim.u.length; i++) {
      const v = Math.max(-1, Math.min(1, (sim.u[i] - level) / amp)), j = 4 * i, p = Math.abs(v) ** 0.75;
      if (sim.userWall[i]) d[j] = d[j + 1] = d[j + 2] = 200;
      else if (sim.presetWall[i]) d[j] = d[j + 1] = d[j + 2] = 135;
      else if (v >= 0) { d[j] = 26 + 224 * p; d[j + 1] = 32 + 168 * p; d[j + 2] = 48 + 32 * p; }
      else { d[j] = 26 + 24 * p; d[j + 1] = 32 + 118 * p; d[j + 2] = 48 + 207 * p; }
      d[j + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  function press(n) {
    // Fill the gap between two pointer positions so that quick strokes stay joined.
    const [x0, y0] = ptr.old, [x1, y1] = ptr.now, wall = tool === 'wall' || tool === 'erase';
    const steps = wall ? Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2)) : 1;
    for (let k = 1; k <= steps; k++) {
      const x = Math.round(x0 + (x1 - x0) * k / steps), y = Math.round(y0 + (y1 - y0) * k / steps);
      if (wall) sim.paintWall(x, y, Math.max(2, Math.round(brush / 2)), tool === 'wall');
      else sim.push(x, y, brush, (ptr.neg !== (tool === 'down') ? -0.8 : 0.8) * n / 2);
    }
    ptr.old = ptr.now;
  }

  // Two steps per 60th of a second, whatever the screen's refresh rate.
  let last = 0, owed = 0;
  function frame(now) {
    owed = Math.min(8, owed + Math.min(0.1, (now - last) / 1000) * 120); last = now;
    const n = Math.floor(owed); owed -= n;
    if (ptr && n) press(n);
    if (running) for (let k = 0; k < n; k++) sim.step();
    draw(); requestAnimationFrame(frame);
  }

  function sync() {
    $('pico').setAttribute('d', running ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z');
    $('play').setAttribute('aria-label', running ? 'Pause' : 'Play');
    document.querySelectorAll('#tool button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === tool)));
    document.querySelectorAll('#presets button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === sim.preset)));
    $('brushout').textContent = brush; $('cout').textContent = sim.c.toFixed(2); $('dampout').textContent = (1 - sim.damping).toFixed(3);
  }
  function preset(i) {
    sim.setPreset(i);
    // Start with one ripple in open water, so there is something to see.
    sim.push(i === 4 ? nx / 2 - 50 : i === 0 || i === 1 ? nx / 2 - 20 : nx / 4 | 0, i === 5 ? 20 : ny / 2, 5, 6);
    sync();
  }
  Wave.PRESETS.forEach((n, i) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = n; b.onclick = () => preset(i); $('presets').append(b); });
  $('tool').onclick = e => { if (e.target.dataset.v) { tool = e.target.dataset.v; sync(); } };
  $('play').onclick = () => { running = !running; sync(); };
  $('calm').onclick = () => sim.reset();
  $('clear').onclick = () => sim.clearWalls();
  $('brush').oninput = e => { brush = +e.target.value; sync(); };
  $('c').oninput = e => { sim.c = +e.target.value; sync(); };
  $('damp').oninput = e => { sim.damping = 1 - e.target.value; sync(); };
  $('wrap').onchange = e => { sim.wrap = e.target.checked; };

  const at = e => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * nx), Math.floor((e.clientY - r.top) / r.height * ny)]; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); const p = at(e); ptr = { old: p, now: p, neg: e.button === 2 }; });
  cv.addEventListener('pointermove', e => { if (ptr) ptr.now = at(e); });
  cv.addEventListener('pointerup', () => { if (ptr && ptr.now !== ptr.old) press(1); ptr = null; });
  cv.addEventListener('pointercancel', () => { ptr = null; });
  cv.addEventListener('contextmenu', e => e.preventDefault());

  // Scrolling over the water changes the brush size: up is larger, down is smaller, one size for each click of a mouse wheel.
  // Up means your finger or the wheel moves away from you, also on a trackpad that is set to move the page along with your fingers.
  // The browser reports that backwards there; few say so themselves, so take it from the kind of device: a wheel turns in clicks.
  let rolled = 0, flip = 1, lastRoll = -1e9;
  cv.addEventListener('wheel', e => {
    if (e.ctrlKey) return;   // that is how a pinch arrives, to zoom the page
    e.preventDefault();
    if (e.timeStamp - lastRoll > 250) {
      const click = e.deltaMode === 1 || (e.wheelDeltaY && Math.abs(e.wheelDeltaY) % 120 === 0);
      flip = e.webkitDirectionInvertedFromDevice === undefined ? (click ? 1 : -1) : e.webkitDirectionInvertedFromDevice ? -1 : 1;
      rolled = 0;
    }
    lastRoll = e.timeStamp;
    rolled -= flip * Math.max(-1, Math.min(1, e.deltaY * (e.deltaMode ? 0.4 : 0.01)));
    const sizes = Math.trunc(rolled * 1.01); rolled -= sizes;
    if (sizes) { brush = Math.max(2, Math.min(40, brush + sizes)); $('brush').value = brush; sync(); }
  }, { passive: false });
  addEventListener('keydown', e => {
    if (/INPUT|BUTTON/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); $('play').click(); }
    else if (e.key >= '0' && e.key <= '6') preset(+e.key);
    else if (e.key === 'r' && !e.ctrlKey && !e.metaKey) sim.reset();
  });
  preset(3); requestAnimationFrame(frame);
})();
