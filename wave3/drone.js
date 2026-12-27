/* The drone: a camera that you fly with the mouse and the keys. It stops at once and isn't physics. Same controls as in the other sims.
   Scroll or W and S: speed. Move the mouse or the arrow keys: look. Shift and scroll: zoom. Right click, Space or E: up. Left click, Q or Alt: down.
   A and D: sideways. Press the wheel or F: stop. T or Esc: the mouse is yours again; Esc once more: back to the usual view. */
(function () {
  'use strict';
  const W2 = window.W2, LEAST = 0.04, STEP = 1.25, MOST = 3;
  W2.Drone = function (page) {
    const { $, box } = page, keys = new Set(), press = { up: 0, down: 0 }; let on = false, flying = false, at = [0, 0, 0], yaw = 0, pitch = 0, zoom = W2.LENS, speed = 0, rest = 0, helpFor = 0, glide = W2.Glide(0), locked = false, finger = false, roll = 0;
    const forward = () => [Math.cos(pitch) * Math.cos(yaw), Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch)];
    // One notch changes the speed by the same share. At zero there is a short rest before it goes the other way.
    function faster(way) { const now = performance.now(); if (speed === 0) { if (now < rest) return; speed = way * LEAST * 2; } else { const s = Math.sign(speed); speed = s === way ? s * Math.min(MOST, Math.abs(speed) * STEP) : Math.abs(speed) / STEP < LEAST ? 0 : speed / STEP; if (!speed) rest = now + 250; } show(); }
    const stop = () => { speed = 0; press.up = press.down = 0; keys.clear(); show(); };
    function take() { flying = true; if (box.requestPointerLock && !finger) { try { const r = box.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* not allowed here: moving the mouse over the picture still looks around */ } } show(); }
    function free() { flying = false; press.up = press.down = 0; keys.clear(); speed = 0; if (document.pointerLockElement) document.exitPointerLock(); show(); }
    function start(touch) { if (on) { leave(); return; } const c = page.lens(); on = true; finger = touch; at = [...c.at]; yaw = Math.atan2(-c.e[1], -c.e[0]); pitch = Math.asin(Math.max(-1, Math.min(1, -c.e[2]))); zoom = c.K; glide.set(Math.log(zoom)); speed = 0; helpFor = 7; take(); }
    function leave() { free(); on = false; show(); }
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === box) locked = true; else if (locked) { locked = false; if (flying) free(); } });
    const look = (dx, dy) => { const k = 0.0024 * W2.LENS / zoom; yaw -= dx * k; pitch = Math.max(-1.55, Math.min(1.55, pitch - dy * k)); };
    function frame(dt) {
      if (!on) return; if (flying) {
        if (keys.has('ArrowLeft')) look(-420 * dt, 0); if (keys.has('ArrowRight')) look(420 * dt, 0); if (keys.has('ArrowUp')) look(0, -420 * dt); if (keys.has('ArrowDown')) look(0, 420 * dt);
        const f = forward(), side = [Math.sin(yaw), -Math.cos(yaw), 0], pace = Math.max(0.35, Math.abs(speed)), up = (press.up || keys.has('Space') || keys.has('KeyE') ? 1 : 0) - (press.down || keys.has('KeyQ') || keys.has('Alt') ? 1 : 0), slide = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
        at = at.map((v, i) => Math.max(-9, Math.min(9, v + dt * (speed * f[i] + pace * slide * side[i] + (i === 2 ? pace * up : 0)))));
      }
      if (helpFor > 0 && (helpFor -= dt) <= 0) show(); $('flight').textContent = `Speed ${(speed / 2).toFixed(2)} widths/s · height ${(at[2] / 2).toFixed(2)} widths`;   // the shape is 2 across
    }
    function show() { document.body.classList.toggle('flying', on); $('drone').setAttribute('aria-pressed', String(on)); $('hud').hidden = !on; $('pads').hidden = !on || !finger; $('dronehelp').hidden = !on || !(helpFor > 0); $('take').hidden = !on || flying || finger; $('throttle').value = Math.sign(speed) * Math.round(100 * Math.sqrt(Math.abs(speed) / MOST)); }
    const zoomBy = (k, quick) => glide.to(Math.max(Math.log(W2.LENS * 0.5), Math.min(Math.log(W2.LENS * 8), glide.goal + Math.log(k))), quick), gliding = dt => { if (on && glide.at !== glide.goal) zoom = Math.exp(glide.step(dt)); };
    addEventListener('keydown', e => {
      if (!on || e.ctrlKey || e.metaKey || /INPUT/.test(e.target.tagName) && e.target.type === 'text') return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (flying) free(); else leave(); return; }
      if (e.key === '?') { helpFor = helpFor > 0 ? 0 : 9; show(); return; } if (e.code === 'KeyT') { e.preventDefault(); e.stopPropagation(); if (flying) free(); else take(); return; } if (!flying) return;
      e.preventDefault(); e.stopPropagation(); if (e.code === 'KeyW') faster(1); else if (e.code === 'KeyS') faster(-1); else if (e.code === 'KeyF') stop(); else keys.add(e.key === 'Alt' ? 'Alt' : e.code);
    }, true);
    addEventListener('keyup', e => { if (on && e.key === 'Alt') e.preventDefault(); keys.delete(e.key === 'Alt' ? 'Alt' : e.code); }, true); addEventListener('blur', () => { keys.clear(); press.up = press.down = 0; });
    $('throttle').oninput = e => { const v = e.target.value / 100; speed = Math.abs(v) < 0.08 ? 0 : Math.sign(v) * MOST * v * v; $('flight').textContent = ''; };
    for (const [b, k] of [['padup', 'up'], ['paddown', 'down']]) { $(b).onpointerdown = e => { e.preventDefault(); press[k] = 1; }; for (const t of ['pointerup', 'pointerleave', 'pointercancel']) $(b).addEventListener(t, () => { press[k] = 0; }); $(b).oncontextmenu = e => e.preventDefault(); }
    $('padstop').onclick = stop; $('padout').onclick = leave; $('helpdrone').onclick = () => { helpFor = helpFor > 0 ? 0 : 9; show(); }; $('leave').onclick = leave; $('take').onclick = () => take();
    return {
      start, leave, frame, get on() { return on; }, get flying() { return flying; }, get finger() { return finger; }, lens: aspect => W2.eyeAt(at, yaw, pitch, zoom, aspect), look, zoom: zoomBy, gliding, take,
      // The mouse while flying: buttons go up and down, the wheel button stops.
      down(b) { if (b === 1) stop(); else press[b === 2 ? 'up' : 'down'] = 1; }, up(b) { press[b === 2 ? 'up' : 'down'] = 0; },
      wheel(e, notch) { if (e.shiftKey) { zoomBy(Math.exp(notch * 0.12)); return; } roll += notch; const n = Math.trunc(roll * 1.01); if (n) { roll -= n; for (let i = 0; i < Math.abs(n); i++) faster(Math.sign(n)); } },
      state: () => ({ on, flying, at: [...at], yaw, pitch, zoom, speed, locked })
    };
  };
})();
