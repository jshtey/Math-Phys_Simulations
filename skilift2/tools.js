/* The build menu: one list of tools, the circle on the ground, and who gets the mouse. Each tool is an entry in F.box, filled in by move.js (lifts), shape.js (land and water) and build.js (park pieces). Loaded after build.js.
   A tool: {html(), paint, press(), hold(dt), release(), click(), alt(), wheel(d, shift), key(code), step(dt), leave(), size, color} */
{
const S = window.SIM, F = S.F, T3 = THREE, $ = id => document.getElementById(id), { hypot, abs, min, max, round, sin, cos, PI, exp } = Math, clamp = (v, a, b) => min(b, max(a, v));
F.box = {}; F.groups = [['Lifts', [['move', 'Move a lift']]], ['Park', [['park', 'Jumps and rails']]]]; F.tool = 'move';
let at = null, finger = false, down = null, tap = null, said = ''; const now = () => F.box[F.tool] || {}, cv = $('c');
F.takes = () => S.open === 'Build' && S.mode === 'fly'; const on = () => F.takes() && !S.mouse.locked;
/** Where the mouse is on the picture, -1 to 1, or null */
F.pointer = () => on() && at && !finger ? [at[0] / innerWidth * 2 - 1, 1 - at[1] / innerHeight * 2] : null; F.touching = () => finger; F.at = () => at;
const ray = new T3.Raycaster(), v2 = new T3.Vector2(), P = new T3.Vector3();
/** Where the mouse (or the last touch) meets the ground: {x, y, z, d} or null. Steps grow with the height over the ground, then the crossing is halved down. */
F.ground = (p = at) => { if (!p) return null; ray.setFromCamera(v2.set(p[0] / innerWidth * 2 - 1, 1 - p[1] / innerHeight * 2), S.view.cam); const e = ray.ray.origin, d = ray.ray.direction, L = S.land, over = s => e.y + d.y * s - L.height(e.x + d.x * s, e.z + d.z * s); let s = 0.5, a = 0; for (let k = 0; k < 900 && s < 9000; k++) { const h = over(s); if (h < 0) { let b = s; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; over(m) < 0 ? b = m : a = m; } const x = e.x + d.x * b, z = e.z + d.z * b; return { x, z, y: L.height(x, z), d: b }; } a = s; s += max(0.4, h * 0.35, s * 0.004); } return null; };
/** Pixels on the screen of a place, or null behind you */
F.screen = (x, y, z) => { P.set(x, y, z).project(S.view.cam); return P.z < 1 ? [(P.x + 1) / 2 * innerWidth, (1 - P.y) / 2 * innerHeight] : null; };
/** Is a place in plain sight, not behind a ridge? */
F.seen = (x, y, z) => { const e = S.view.cam.position; for (let i = 1; i < 24; i++) { const f = i / 24; if (S.land.height(e.x + (x - e.x) * f, e.z + (z - e.z) * f) > e.y + (y - e.y) * f + 1.5) return false; } return true; };

// ---------- lines drawn over the picture, a few pixels wide at any distance ----------
const drawn = {}; const A = new T3.Vector3(), B = new T3.Vector3(), D = new T3.Vector3(), N = new T3.Vector3();
/** list: [[ax, ay, az, bx, by, bz], ...]. Empty or missing: nothing. */
F.stroke = (name, list, color = 0xf7bd0a, px = 3) => { let m = drawn[name]; if (!list || !list.length) { if (m) m.visible = false; return; } if (!m) { m = drawn[name] = new T3.Mesh(new T3.BufferGeometry(), new T3.MeshBasicMaterial({ transparent: true, opacity: 0.95, side: T3.DoubleSide, depthTest: false, depthWrite: false, fog: false })); m.frustumCulled = false; m.renderOrder = 8; S.view.S.add(m); } m.visible = true; m.material.color.set(color);
  const c = S.view.cam, k = px * Math.tan(c.fov * PI / 360) / innerHeight, a = new Float32Array(list.length * 18); list.forEach((s, i) => { A.set(s[0], s[1], s[2]); B.set(s[3], s[4], s[5]); D.copy(B).sub(A); N.copy(A).sub(c.position).cross(D).normalize(); const u = k * A.distanceTo(c.position), w = k * B.distanceTo(c.position), q = [[A, u], [A, -u], [B, w], [B, w], [A, -u], [B, -w]]; q.forEach(([p, r], j) => { a[18 * i + 3 * j] = p.x + N.x * r; a[18 * i + 3 * j + 1] = p.y + N.y * r; a[18 * i + 3 * j + 2] = p.z + N.z * r; }); }); m.geometry.setAttribute('position', new T3.BufferAttribute(a, 3)); };
/** The circle on the ground */
const circle = (x, z, r, y = 0) => { const n = 72, p = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * 2 * PI, X = x + r * cos(a), Z = z + r * sin(a); return [X, S.land.height(X, Z) + 0.3 + y, Z]; }); return p.slice(1).map((q, i) => [...p[i], ...q]); }; F.circle = circle;

// ---------- the menu ----------
F.sayTool = t => { if (t === said) return; said = t; const e = $('toolSay'); if (e) e.textContent = t; };
const body = () => { said = ''; const e = $('toolBody'); if (e) e.innerHTML = now().html ? now().html() : ''; }; F.toolBody = body;
S.PANELS.Build = { title: 'Build', html: () => F.groups.filter(([t]) => !(F.blank && F.blank.on || F.laying && F.laying()) || t === 'Park').map(([t, l]) => `<div class="tools" role="group" aria-label="${t}"><b>${t}</b>${l.map(([k, n]) => `<button data-tool="${k}" aria-pressed="${k === F.tool}">${n}</button>`).join('')}</div>`).join('') + `<div id="toolBody">${now().html ? now().html() : ''}</div>` };
function use(k) { if (k === F.tool || F.blank && F.blank.on && k !== 'park') return; if (now().leave) now().leave(); down = null; F.tool = k; for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === k); body(); if (now().enter) now().enter(); }
/** Open or close the menu. In the park, or on skis: the drone comes first. */
F.openBuild = k => { if (S.open === 'Build' && !k) return S.show(''); if (k && k !== F.tool) use(k); if (S.mode !== 'fly' && F.tool !== 'park') S.droneHere(); S.show('Build'); if (now().enter) now().enter(); };
/** T in the drone: the mouse comes free and the tools come up; T again and you fly on */
F.tools = freed => { if (freed) { if (S.open !== 'Build') { S.show('Build'); if (now().enter) now().enter(); } } else if (S.open === 'Build') S.show(''); };
$('panel').addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (b) { use(b.dataset.tool); $('toolBody').scrollIntoView({ block: 'nearest' }); } });
const s0 = F.shown; let was = false; F.shown = k => { if (s0) s0(k); said = ''; if (k === 'Build' && S.mode !== 'fly' && !was) { S.droneHere(); } was = k === 'Build'; document.body.classList.toggle('building', was); S.mouse.tell(); };

const m0 = F.mode; F.mode = m => { if (m0) m0(m); if (m !== 'fly' && S.open === 'Build') S.show(''); };

// ---------- mouse, touch, keys ----------
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') finger = false; if (e.target === cv || down) at = [e.clientX, e.clientY]; else if (e.pointerType === 'mouse') at = null; if (tap && hypot(e.clientX - tap[0], e.clientY - tap[1]) > 6) tap = null; });
/** True: the tool keeps this press, the view does not turn */
F.press = e => { if (!on()) return false; finger = e.pointerType !== 'mouse'; if (finger && down) { stop(); return false; } at = [e.clientX, e.clientY]; tap = [e.clientX, e.clientY, e.button]; if (now().paint && !e.button) { down = e.pointerId; cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); if (now().press) now().press(); return true; } return false; };
const stop = () => { if (down === null) return; down = null; if (now().release) now().release(); };
addEventListener('pointerup', e => { if (down === e.pointerId) return stop(); if (tap && on() && e.target === cv && !now().paint | !!tap[2]) { at = [e.clientX, e.clientY]; const t = now(); if (tap[2] === 2) { if (t.alt) t.alt(); } else if (!tap[2] && t.click) t.click(); } tap = null; }); addEventListener('pointercancel', () => { tap = null; stop(); }); addEventListener('blur', stop);
F.wheel = (d, shift) => on() && now().wheel ? now().wheel(d, shift) !== false : false;
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.repeat || /INPUT|SELECT/.test(e.target.tagName)) return; if (e.code === 'KeyB') { e.preventDefault(); return F.openBuild(); } if (F.takes() && now().key && now().key(e.code)) e.preventDefault(); });
const f0 = F.build; F.build = dt => { f0(dt); for (const k in F.box) if (F.box[k].step) F.box[k].step(dt, on() && k === F.tool); if (down !== null && on() && now().hold) now().hold(dt); const t = now(), g = on() && t.size && (!finger || down !== null) ? F.ground() : null; F.stroke('circle', g ? circle(g.x, g.z, t.size()) : null, t.color); cv.style.cursor = on() ? t.cursor ? t.cursor() : t.size ? 'crosshair' : '' : ''; };
F.box.park = { html: F.pieces, enter: F.startPieces, click() { if (!finger) F.placePiece(); } };
}
