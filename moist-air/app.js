/* The page of Moist air engine V1. All the physics is in moist-air.js, which worker.js runs. */
{
const $ = id => document.getElementById(id), cv = $('cv'), g = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CASES = [
  { name: 'Cap cloud', wind: 18, RH: 82, T: 9, height: 900, half: 7000, lapse: 0.0045, text: 'Calm layers: the air cools only 4.5 °C per km. It is lifted over the top, clouds over, and dries out again on the way down.' },
  { name: 'Mountain rain', wind: 15, RH: 92, T: 20, height: 2000, half: 8000, lapse: 0.006, text: 'Damp air climbs, clouds over and rains out on the mountain. The bars below the picture show where the rain lands.' },
  { name: 'Wave clouds', wind: 22, RH: 72, T: 10, height: 1500, half: 5000, lapse: 0.005, text: 'Strong wind through steady layers. The air keeps bobbing after the mountain, with cloud at the top of each wave.' },
  { name: 'Towering clouds', wind: 8, RH: 85, T: 24, height: 1500, half: 7000, lapse: 0.0065, text: 'Warm, damp air. Once it is cloudy it stays warmer than the air around it and keeps rising by itself, until rain falls out of it and cools the air below.' },
  { name: 'High peak', wind: 18, RH: 65, T: 14, height: 3200, half: 7000, lapse: 0.0065, text: 'A mountain over 3 km high. Look for warm, dry air rushing down the far side.' },
  { name: 'Dry air', wind: 15, RH: 20, T: 18, height: 1500, half: 6000, lapse: 0.0055, text: 'The same lifting, but too little vapor to make a cloud.' }];
const GRIDS = [{ nx: 128, nz: 56 }, { nx: 192, nz: 80 }, { nx: 320, nz: 112 }], NAMES = ['Low', 'Medium', 'High'], KEYS = ['wind', 'RH', 'T', 'height'];
const PACE = 360, ZTOP = 10500, X0 = 15000, X1 = 105000, KM = 1000;      // seconds of weather per second at most; the part of the box that is shown
let s = { ...CASES[0] }, pick = 0, map = 'w', detail = 'auto', level = innerWidth < 700 || matchMedia('(pointer:coarse)').matches ? 0 : 1, playing = !still, id = 0, mesh = null, A = null, B = null, queue = [], now = 0, rate = 0, worker, timer = 0, made = [], rainOn = true, drops = [], mmTop = 1, tap = null, tested = false, lines = [], last = 0, scale = 6, vtop = 10, shown = 0;

const store = { get() { try { return JSON.parse(localStorage.getItem('moist-air')) || {}; } catch { return {}; } }, set() { try { localStorage.setItem('moist-air', JSON.stringify({ s, pick, map, detail, rain: rainOn, v: 2 })); } catch { /* private window */ } } };
{ const o = store.get(); if (o.s && KEYS.every(k => isFinite(o.s[k])) && o.s.half && o.s.lapse) { s = o.s; pick = o.v === 2 ? o.pick ?? -1 : -1; } if (o.rain === false) rainOn = false; if (['w', 'T', 'qv'].includes(o.map)) map = o.map; if (['auto', '0', '1', '2'].includes(o.detail)) { detail = o.detail; if (detail !== 'auto') level = +detail; } }

/* ---------- colors: one hue for amounts, two hues around the dark background for up and down ---------- */
const ramp = stops => { const t = new Uint8Array(768); for (let i = 0; i < 256; i++) { const x = i / 255 * (stops.length - 1), a = Math.min(stops.length - 2, x | 0), f = x - a; for (let c = 0; c < 3; c++) t[3 * i + c] = stops[a][c] + f * (stops[a + 1][c] - stops[a][c]); } return t; };
const RAMP = { w: ramp([[120, 190, 255], [48, 112, 205], [26, 32, 52], [196, 84, 48], [255, 188, 120]]), T: ramp([[24, 22, 60], [50, 62, 140], [46, 124, 158], [120, 168, 120], [226, 174, 84], [214, 86, 56]]), qv: ramp([[20, 24, 40], [18, 62, 84], [24, 116, 122], [84, 178, 142], [198, 226, 160]]) };
const range = () => map === 'w' ? [-scale, scale] : map === 'T' ? [-60, 35] : [0, vtop], unit = { w: 'm/s', T: '°C', qv: 'g/kg' };

/* ---------- worker ---------- */
function start() { clearTimeout(timer); id++; mesh = A = B = null; queue = []; now = 0; rate = 0; made = []; lines = []; drops = []; mmTop = 1; tested = false; $('msg').hidden = true; if (!worker) { worker = new Worker('worker.js'); worker.onmessage = got; worker.onerror = () => tell('The simulation could not start in this browser.'); }
  worker.postMessage({ type: 'start', id, c: { ...GRIDS[level], wind: s.wind, RH: s.RH / 100, T: s.T + 273.15, height: s.height, half: s.half, lapse: s.lapse, rain: rainOn } }); show(); store.set(); }
function tell(t) { $('msg').textContent = t; $('msg').hidden = false; }
function got(e) { const m = e.data; if (m.id !== id) return;
  if (m.type === 'error') return tell(m.text);
  if (m.type === 'ready') { mesh = m; m.S = m.nz + 1; layer.width = cloud.width = veil.width = m.nx; layer.height = cloud.height = veil.height = m.nz; $('n-lcl').textContent = Math.round(m.lcl / 10) * 10 + ' m'; vtop = Math.max(2, Math.ceil(qsat(s.T) * s.RH / 100)); return; }
  queue.push(m); if (m.ms) { made.push([m.ms, m.time]); if (made.length > 40) made.shift(); }
  if (detail === 'auto' && !tested && made.length > 25) { tested = true; const r = speed(); if (r < 150 && level > 0) { level--; start(); } }   // too slow here: a coarser grid
}
const speed = () => made.length < 3 ? 0 : (made[made.length - 1][1] - made[0][1]) / made.slice(1).reduce((a, b) => a + b[0], 0) * 1000;
const qsat = t => { const e = 611 * Math.exp(2.5e6 / 461 * (1 / 273.15 - 1 / (t + 273.15))); return 622 * e / (101325 - e); };   // only to choose where the vapor colors end

/* ---------- drawing ---------- */
const layer = document.createElement('canvas'), cloud = document.createElement('canvas'), veil = document.createElement('canvas'), vg = veil.getContext('2d'), lg = layer.getContext('2d'), cg = cloud.getContext('2d');
let W = 0, H = 0; const px = x => (x - X0) / (X1 - X0) * W, pz = z => H - z / ZTOP * H, ground = x => { const i = Math.max(0, Math.min(mesh.nx - 1e-6, x / mesh.dx)), k = i | 0; return mesh.ground[k] + (i - k) * (mesh.ground[k + 1] - mesh.ground[k]); };
new ResizeObserver(() => { const r = $('box').getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); draw(0); }).observe($('box'));
function paint(f) {
  const { nx, nz, S, floor } = mesh, a = lg.createImageData(nx, nz), b = cg.createImageData(nx, nz), d = f.qr && vg.createImageData(nx, nz), F = f[map], R = RAMP[map]; if (map === 'w') { let m = 0; for (let i = 0; i < F.length; i++) { const v = Math.abs(F[i]); if (v > m) m = v; } const want = Math.max(1, m * 0.7); scale += (want - scale) * 0.05; }
  const [lo, hi] = range(), k1 = 255 / (hi - lo), add = map === 'T' ? -273.15 : 0, mul = map === 'qv' ? 1000 : 1;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const c = i * S + Math.max(k, floor[i]), o = 4 * ((nz - 1 - k) * nx + i), v = Math.max(0, Math.min(255, (F[c] * mul + add - lo) * k1)) | 0; a.data[o] = R[3 * v]; a.data[o + 1] = R[3 * v + 1]; a.data[o + 2] = R[3 * v + 2]; a.data[o + 3] = 255;
    b.data[o] = b.data[o + 1] = 244; b.data[o + 2] = 250; b.data[o + 3] = 245 * (1 - Math.exp(-f.ql[c] * 5000)); if (d) { d.data[o] = 50; d.data[o + 1] = 110; d.data[o + 2] = 200; d.data[o + 3] = 170 * (1 - Math.exp(-f.qr[c] * 1200)); } }
  lg.putImageData(a, 0, 0); cg.putImageData(b, 0, 0); if (d) vg.putImageData(d, 0, 0);
}
function wind(f, x, z) { const { dx, dz, S, nx, nz, floor } = mesh, i0 = Math.max(0, Math.min(nx - 1.001, x / dx - 0.5)), k0 = Math.max(0, Math.min(nz - 1.001, z / dz - 0.5)), i = i0 | 0, k = k0 | 0, a = i0 - i, b = k0 - k, at = (q, i, k) => q[i * S + Math.max(k, floor[i])], mix = q => (at(q, i, k) * (1 - a) + at(q, i + 1, k) * a) * (1 - b) + (at(q, i, k + 1) * (1 - a) + at(q, i + 1, k + 1) * a) * b; return [mix(f.u), mix(f.w)]; }
function drift(f, dt) {                                  // streaks: bits of dust carried by the wind that was solved
  const want = Math.round(Math.min(420, W * H / 1500)), fresh = l => { l.x = l.new || s.wind < 2 ? X0 + Math.random() * (X1 - X0) : X0 + (Math.random() < 0.75 ? 0 : Math.random() * (X1 - X0)); l.new = false; const h = ground(l.x); l.z = h + Math.random() * (ZTOP - h); l.t = []; l.gap = 0; l.age = Math.random() * 3000; return l; };
  while (lines.length < want) lines.push(fresh({ new: true })); lines.length = want;
  for (const l of lines) { l.gap += dt; if (l.gap > 30 || !l.t.length) { l.gap = 0; l.t.push(l.x, l.z); if (l.t.length > 16) l.t.splice(0, 2); } const [u, w] = wind(f, l.x, l.z), [u2, w2] = wind(f, l.x + u * dt / 2, l.z + w * dt / 2); l.x += u2 * dt; l.z += w2 * dt; l.age += dt; const h = ground(l.x); if (l.z < h + 20) l.z = h + 20; if (l.x > X1 || l.x < X0 || l.z > ZTOP || l.age > 9000) fresh(l); }
}
function fallSpeed(qr, z) { return 14.5 * Math.pow(qr, 0.1364) * Math.exp(z / 25000); }   // Kessler's fall speed with air thinning by height, only to move the drawn drops
function rainDrops(f, dt) {                              // streaks falling where the engine has rain; more of them where there is more
  const { nx, nz, S, dx, dz, floor } = mesh, want = Math.min(260, Math.round(W * H / 2200)), at = (x, z) => f.qr[Math.max(0, Math.min(nx - 1, x / dx | 0)) * S + Math.max(floor[Math.max(0, Math.min(nx - 1, x / dx | 0))], Math.min(nz - 1, z / dz | 0))];
  drops = drops.filter(p => { const q = at(p.x, p.z); if (q < 2e-6 || p.x < X0 || p.x > X1) return false; const [u, w] = wind(f, p.x, p.z), v = fallSpeed(q, p.z); p.u = u; p.v = w - v; p.x += u * dt; p.z += p.v * dt; return p.z > ground(p.x); });
  for (let n = 0; n < 2000 && drops.length < want; n++) { const x = X0 + Math.random() * (X1 - X0), z = ground(x) + Math.random() * (ZTOP - ground(x)), q = at(x, z); if (q > 2e-6 && Math.random() < 1 - Math.exp(-q * 4000)) drops.push({ x, z, u: 0, v: -6 }); }
}
function bars() {                                        // rain on the ground so far, under the picture
  const c = $('gr'), d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w || !A || !A.mm) return; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const r = c.getContext('2d'), { nx, dx } = mesh, i0 = Math.floor(X0 / dx), i1 = Math.ceil(X1 / dx); r.setTransform(d, 0, 0, d, 0, 0); r.clearRect(0, 0, w, h); let m = 0; for (let i = i0; i < i1; i++) m = Math.max(m, A.mm[i]); while (mmTop < m) mmTop *= /^2/.test(String(mmTop)) ? 2.5 : 2;
  const top = 20, y = v => h - 1 - v / mmTop * (h - top - 1); r.fillStyle = '#5fa5ff'; for (let i = i0; i < i1; i++) { const a = px(i * dx), b = px((i + 1) * dx), v = A.mm[i]; if (v > 0) r.fillRect(a, y(v), b - a + 0.3, h - y(v)); }
  r.fillStyle = '#36405c'; r.fillRect(0, h - 1, w, 1); r.fillRect(0, top, w, 1); r.font = '13px system-ui,sans-serif'; r.fillStyle = '#a4afc8'; r.textAlign = 'left'; r.fillText('Rain on the ground so far', 6, 14); r.textAlign = 'right'; r.fillText(mmTop + ' mm', w - 6, 14); }
function label(t, x, y, align = 'left') { g.textAlign = align; g.lineWidth = 3; g.strokeStyle = '#0b0e18c0'; g.strokeText(t, x, y); g.fillText(t, x, y); }
function draw(dt) {
  if (!mesh || !A || !W) return; const { nx, dx } = mesh, top = mesh.nz * mesh.dz; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const X = px(0), Y = pz(top), w = px(nx * dx) - X, h = H - Y; g.drawImage(layer, X, Y, w, h);
  if (dt) drift(A, dt); g.lineCap = 'round'; g.lineWidth = 1.3; g.strokeStyle = '#dfe8ff66'; g.beginPath(); for (const l of lines) { if (!l.t.length) continue; g.moveTo(px(l.t[0]), pz(l.t[1])); for (let i = 2; i < l.t.length; i += 2) g.lineTo(px(l.t[i]), pz(l.t[i + 1])); g.lineTo(px(l.x), pz(l.z)); } g.stroke();
  g.drawImage(cloud, X, Y, w, h);
  if (A.qr) { g.drawImage(veil, X, Y, w, h); if (dt) rainDrops(A, dt); g.beginPath(); for (const p of drops) { const x = px(p.x), y = pz(p.z), a = p.u * W / (X1 - X0), b = -p.v * H / ZTOP, l = 8 / (Math.hypot(a, b) || 1); g.moveTo(x, y); g.lineTo(x - a * l, y - b * l); } g.lineWidth = 3; g.strokeStyle = '#12357ab0'; g.stroke(); g.lineWidth = 1.4; g.strokeStyle = '#b8dcff'; g.stroke(); }
  g.beginPath(); g.moveTo(-2, H + 2); for (let x = X0; x <= X1 + dx; x += dx / 2) g.lineTo(px(x), pz(ground(x))); g.lineTo(W + 2, H + 2); g.closePath(); g.fillStyle = '#2b2a2e'; g.fill(); g.strokeStyle = '#8d8579'; g.lineWidth = 1.5; g.stroke();
  g.font = '13px system-ui,sans-serif'; g.fillStyle = '#dbe2f2'; for (let z = 2; z <= 10; z += 2) { g.fillRect(0, pz(z * KM), 6, 1); label(z + ' km', 10, pz(z * KM) + 4); }
  const bar = Math.max(128, Math.min(170, W * 0.3)), bx = W - bar - 14, R = RAMP[map], gr = g.createLinearGradient(bx, 0, bx + bar, 0), [lo, hi] = range(); for (let i = 0; i <= 8; i++) { const c = Math.min(255, i * 32) * 3; gr.addColorStop(i / 8, `rgb(${R[c]},${R[c + 1]},${R[c + 2]})`); }
  g.fillStyle = '#0b0e18b0'; g.fillRect(bx - 10, 8, bar + 18, 40); g.fillStyle = gr; g.fillRect(bx, 16, bar, 8); g.fillStyle = '#dbe2f2'; const n = v => (Math.abs(v) < 10 && map === 'w' ? v.toFixed(1) : Math.round(v)).toString().replace('-', '−'); if (map === 'w') { label('down ' + n(hi), bx, 40); label('up ' + n(hi) + ' m/s', bx + bar, 40, 'right'); } else { label(n(lo), bx, 40); label(n(hi) + ' ' + unit[map], bx + bar, 40, 'right'); }
  g.fillRect(W - 14 - W / 9, H - 12, W / 9, 2); label('10 km', W - 14, H - 17, 'right'); point();
}
function point() { const t = $('tip'); if (!tap || !A) { t.hidden = true; return; } const x = X0 + tap[0] / W * (X1 - X0), z = (H - tap[1]) / H * ZTOP, i = Math.max(0, Math.min(mesh.nx - 1, x / mesh.dx | 0)), k = Math.max(0, Math.min(mesh.nz - 1, z / mesh.dz | 0)), c = i * mesh.S + k; let lines;
  if (z < ground(x) || k < mesh.floor[i]) lines = [`Ground, ${Math.round(ground(x))} m high`, ...(A.mm ? [`rain so far ${A.mm[i].toFixed(1)} mm`, `now ${A.rate[i].toFixed(1)} mm per hour`] : [])]; else { const a = A, w = a.w[c]; lines = [`${(z / KM).toFixed(1)} km up, ${(a.T[c] - 273.15).toFixed(1)} °C`, `wind ${a.u[c].toFixed(1)} m/s, ${w < 0 ? 'falling' : 'rising'} ${Math.abs(w).toFixed(1)}`, `vapor ${(a.qv[c] * 1000).toFixed(1)} g/kg` + (a.ql[c] > 1e-5 ? `, cloud ${(a.ql[c] * 1000).toFixed(2)}` : '') + (a.qr && a.qr[c] > 1e-6 ? `, rain ${(a.qr[c] * 1000).toFixed(2)}` : '')]; }
  t.replaceChildren(...lines.map(l => { const d = document.createElement('div'); d.textContent = l; return d; })); t.hidden = false; const b = t.getBoundingClientRect(); t.style.left = Math.max(4, Math.min(W - b.width - 6, tap[0] + 14)) + 'px'; t.style.top = Math.max(4, Math.min(H - b.height - 6, tap[1] - b.height - 12)) + 'px'; }

function frame(t) {
  requestAnimationFrame(frame); const real = Math.min(0.1, (t - last) / 1000 || 0); last = t; if (!mesh) return;
  if (!A && queue.length) { A = queue.shift(); paint(A); draw(0); numbers(); worker.postMessage({ type: 'more', id, n: 1 }); if (!playing) return; }
  if (!playing || !A) return;
  const ahead = queue.length ? queue[queue.length - 1].time - now : 0, want = Math.min(PACE, speed() * 0.92 || PACE); rate += (want * Math.min(1, ahead / (want * 0.12 + 1)) - rate) * 0.15;   // play as fast as frames come in, evenly
  const dt = Math.min(rate * real, Math.max(0, ahead)); now += dt; let n = 0; while (queue.length && queue[0].time <= now) { A = queue.shift(); n++; } if (n) { worker.postMessage({ type: 'more', id, n }); paint(A); }
  draw(dt); if (t - shown > 250) { shown = t; numbers(); }
}
function numbers() { if (!A) return; const m = Math.floor(now / 60); $('n-time').textContent = Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); $('n-fast').textContent = made.length > 5 ? Math.round(playing ? rate : 0) + '×' : '–'; $('n-base').textContent = isFinite(A.base) ? Math.round(A.base / 10) * 10 + ' m' : 'no cloud'; if (A.mm) { let m = 0; for (let i = Math.ceil(X0 / mesh.dx); i < X1 / mesh.dx - 1; i++) m = Math.max(m, A.mm[i]); $('n-rain').textContent = m < 0.05 ? '0 mm' : m.toFixed(1) + ' mm'; } else $('n-rain').textContent = 'off'; bars();
  let hi = 0, lo = 0; for (let i = 0; i < A.w.length; i++) { const v = A.w[i]; if (v > hi) hi = v; if (v < lo) lo = v; } $('n-up').textContent = `${hi.toFixed(1)}, ${Math.abs(lo).toFixed(1)} m/s`; const e = Math.max(Math.abs(A.water), Math.abs(A.energy)); $('closes').textContent = e < 1e-15 ? 'rounding' : '1 part in ' + (1 / e).toExponential(0).replace(/e\+?(\d+)/, (_, x) => ' × 10' + [...x].map(d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join(''));
  const v = speed(); $('grid').textContent = `${NAMES[level]}: ${mesh.nx} by ${mesh.nz} cells, each ${(mesh.dx).toFixed(0)} m wide and ${(mesh.dz).toFixed(0)} m high.` + (v ? ` This device can solve it ${Math.round(v)} times faster than real time.` : ''); }

/* ---------- controls ---------- */
const TEXT = { wind: v => v + ' m/s', RH: v => v + '%', T: v => (v + '').replace('-', '−') + ' °C', height: v => (v / 1000).toFixed(1) + ' km' };
function show() { for (const k of KEYS) { $(k).value = s[k]; $('o-' + k).textContent = TEXT[k](s[k]); } [...$('cases').children].forEach((b, i) => b.setAttribute('aria-pressed', i === pick)); $('about').textContent = pick >= 0 ? CASES[pick].text : `Your own air. It cools ${(s.lapse * 1000).toFixed(1)} °C per km, as in the last case you chose.`; for (const b of $('map').children) b.setAttribute('aria-pressed', b.dataset.v === map); for (const b of $('detail').children) b.setAttribute('aria-pressed', b.dataset.v === detail); $('rain').setAttribute('aria-checked', rainOn); $('gr').hidden = !rainOn; }
CASES.forEach((c, i) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = c.name; b.onclick = () => { s = { ...c }; pick = i; start(); }; $('cases').append(b); });
for (const k of KEYS) $(k).oninput = e => { s[k] = +e.target.value; pick = -1; show(); clearTimeout(timer); timer = setTimeout(start, 250); };
$('map').onclick = e => { const v = e.target.dataset.v; if (!v) return; map = v; show(); store.set(); if (A) { paint(A); draw(0); } };
$('detail').onclick = e => { const v = e.target.dataset.v; if (!v) return; detail = v; level = v === 'auto' ? (innerWidth < 700 ? 0 : 1) : +v; start(); };
function play(on) { playing = on; $('play').setAttribute('aria-label', on ? 'Pause' : 'Play'); $('pico').setAttribute('d', on ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5l11 7-11 7z'); numbers(); }
$('play').onclick = () => play(!playing); $('rain').onclick = () => { rainOn = !rainOn; start(); }; $('reset').onclick = start; const where = e => { const r = cv.getBoundingClientRect(); tap = [e.clientX - r.left, e.clientY - r.top]; if (mesh && A) point(); };
cv.onpointermove = e => { if (e.pointerType === 'mouse' || e.buttons) where(e); }; cv.onpointerdown = where; cv.onpointerleave = e => { if (e.pointerType === 'mouse') { tap = null; point(); } };
addEventListener('keydown', e => { if (e.key === ' ' && !/INPUT|BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); play(!playing); } });
const TESTS = [['Still air over a 2 km mountain, 1 hour', 'stays still', '0 m/s; 0.04 m/s if its warmth differs from the background'],
  ['Dry air followed over a mountain', '9.77 °C per km', '9.70'], ['Cloudy air followed over a mountain', '5.58 °C per km', '5.53'],
  ['Cold falling bubble (Straka 1993): front after 15 min', '14.8 to 15.0 km', '15.1 km'], ['Moist rising bubble (Bryan and Fritsch 2002): fastest rise', '15.7 m/s', '16.1 m/s'], ['The same: fastest fall', '9.9 m/s', '9.7 m/s'], ['The same: most warmth carried up (theta-e)', '4.10 °C', '3.91 °C'],
  ['Wind over a 1 m hill, against linear theory', 'the same pattern', '3.6% off with cells 120 m high, 5.9% with 240 m'], ['Its pull on the hill, at 1 to 12 km', '1', '0.92 to 0.97 with 120 m, 0.90 to 0.94 with 240 m'],
  ['Water and energy after a day', 'all there', 'within 3 parts in 10¹⁴'], ['Cells 2000, 1000, 500, 250 m: change in vertical wind', 'shrinks', '15%, 5.6%, 1.8%'],
  ['Cloud base at 60, 70, 80, 90% humidity', '964, 683, 432, 206 m', '987, 763, 496, 279 m, with cells 100 m high'],
  ['Rain: vapor, cloud, rain and wet ground after a day', 'all there', 'within 1 part in 10¹³'], ['Rain evaporating in dry air', 'cools 4.4110 °C', '4.4110 °C'], ['Air of 30 °C and 20% humidity with plenty of rain', 'cools to 15.88 °C', '15.88 °C'], ["The four rain fits, against NCAR's own program", 'the same', 'within 0.001%; evaporation within 0.5%'],
  ['Squall line in 2D: most rain at one spot after 100 min', '63 to 104 mm (two published models)', '55 mm: low'], ['The same after 150 min', '62 to 172 mm; 85 at this cell size', '55 mm: low'], ['The same: highest cloud', 'about 14 km', '13.9 km'], ['Cells 2000, 1000, 500, 250 m: change in rain on a mountain', 'shrinks', '26%, 18%, 10%: coarse cells give too much']];
$('tests').innerHTML = '<h2>Tests against known answers</h2><table><thead><tr><th>Test</th><th>Known answer</th><th>This engine</th></tr></thead><tbody>' + TESTS.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
play(playing); start(); requestAnimationFrame(frame);
}
