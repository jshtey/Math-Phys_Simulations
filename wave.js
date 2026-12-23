(function () {
  'use strict';
  const $ = id => document.getElementById(id), sim = Wave.WaveSim();
  const { nx, ny } = sim, cv = $('view'), ctx = cv.getContext('2d'), img = ctx.createImageData(nx, ny);
  let running = true, tool = 'up', brush = 7, ptr = null, amp = 1, over = null, shown = 0, slide = null;
  const down = new Map();   // the fingers on the water, or the mouse while its button is down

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

  // The circle shows how far around the pointer you reach: for a ripple the radius of the bump (its standard deviation),
  // for a wall its edge. It follows a mouse, and a finger while it is down. While the size changes in
  // another way than by scrolling, it shows in the middle.
  const reach = () => tool === 'wall' || tool === 'erase' ? Math.max(2, Math.round(brush / 2)) : brush;
  function circle(now) {
    const w = cv.clientWidth, at = over || (now < shown ? [w / 2, cv.clientHeight / 2] : null), s = $('ring').style;
    $('ring').hidden = !at;
    if (at) { s.left = at[0] + 'px'; s.top = at[1] + 'px'; s.width = s.height = 2 * reach() / nx * w + 'px'; }
  }

  function press(n) {
    // Fill the gap between two pointer positions so that quick strokes stay joined.
    const [x0, y0] = ptr.old, [x1, y1] = ptr.now, wall = tool === 'wall' || tool === 'erase';
    const steps = wall ? Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2)) : 1;
    for (let k = 1; k <= steps; k++) {
      const x = Math.round(x0 + (x1 - x0) * k / steps), y = Math.round(y0 + (y1 - y0) * k / steps);
      if (wall) sim.paintWall(x, y, reach(), tool === 'wall');
      else sim.push(x, y, brush, (ptr.neg !== (tool === 'down') ? -0.8 : 0.8) * n / 2);
    }
    ptr.old = ptr.now;
  }

  // Two steps per 60th of a second, whatever the screen's refresh rate.
  let last = 0, owed = 0;
  function frame(now) {
    owed = Math.min(8, owed + Math.min(0.1, (now - last) / 1000) * 120); last = now;
    const n = Math.floor(owed); owed -= n;
    if (ptr && n) {
      // A finger starts pushing a tenth of a second late, and then makes up for it: a second finger may be about to land, to change the size
      ptr.wait += n;
      if (now >= ptr.from) { press(ptr.wait); ptr.wait = 0; }
    }
    if (running) for (let k = 0; k < n; k++) sim.step();
    draw(); circle(now); requestAnimationFrame(frame);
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
  const resize = to => { brush = Math.max(2, Math.min(40, to)); $('brush').value = brush; shown = performance.now() + 900; sync(); };
  $('brush').oninput = e => resize(+e.target.value);
  // The two size buttons of a touch screen: a tap is one size, holding one keeps going
  for (const [id, by] of [['less', -1], ['more', 1]]) {
    let timer;
    const stop = () => clearTimeout(timer), go = wait => { resize(brush + by); timer = setTimeout(go, wait, 70); };
    $(id).addEventListener('pointerdown', e => { if (!e.button) { stop(); go(400); } });
    for (const end of ['pointerup', 'pointerleave', 'pointercancel']) $(id).addEventListener(end, stop);
    $(id).addEventListener('contextmenu', e => e.preventDefault());
    $(id).addEventListener('click', e => { if (e.detail === 0) resize(brush + by); });   // from the keyboard
  }
  $('c').oninput = e => { sim.c = +e.target.value; sync(); };
  $('damp').oninput = e => { sim.damping = 1 - e.target.value; sync(); };
  $('wrap').onchange = e => { sim.wrap = e.target.checked; };

  const at = e => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * nx), Math.floor((e.clientY - r.top) / r.height * ny)]; };
  const follow = e => { const r = cv.getBoundingClientRect(); over = [e.clientX - r.left, e.clientY - r.top]; };
  // Two fingers that slide up make the circle larger, and down smaller, 8 px for each size
  const height = () => [...down.values()].reduce((a, y) => a + y, 0) / down.size;
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); down.set(e.pointerId, e.clientY);
    if (down.size > 1) { ptr = over = null; slide = { y: height(), brush }; resize(brush); return; }
    follow(e); const p = at(e), touch = e.pointerType === 'touch';
    ptr = { old: p, now: p, neg: e.button === 2, wait: 0, from: touch ? performance.now() + 100 : 0 };
  });
  cv.addEventListener('pointermove', e => {
    if (down.has(e.pointerId)) down.set(e.pointerId, e.clientY);
    if (slide) { if (down.size > 1) resize(slide.brush + Math.round((slide.y - height()) / 8)); return; }
    if (ptr) ptr.now = at(e);
    if (ptr || e.pointerType !== 'touch') follow(e);
  });
  const lift = e => {
    down.delete(e.pointerId);
    if (ptr && e.type === 'pointerup' && (ptr.now !== ptr.old || ptr.wait)) press(Math.max(1, ptr.wait));
    ptr = null; if (slide) slide = down.size ? { y: height(), brush } : null;   // a finger that stays down draws nothing
    if (e.pointerType === 'touch' || e.type === 'pointercancel') over = null;
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  cv.addEventListener('pointerleave', () => { if (!ptr) over = null; });
  cv.addEventListener('contextmenu', e => e.preventDefault());

  // Scrolling over the water changes the brush size: up is larger, down is smaller, one size for each click of a mouse wheel.
  // Up means your finger or the wheel moves away from you, also on a trackpad that is set to move the page along with your fingers.
  // The browser reports that backwards there; few say so themselves, so take it from the kind of device: a wheel turns in clicks.
  let rolled = 0, flip = 1, lastRoll = -1e9;
  cv.addEventListener('wheel', e => {
    if (e.ctrlKey) return;   // that is how a pinch arrives, to zoom the page
    e.preventDefault(); follow(e);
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
