/* The map: the whole area of a place seen from above, north up, drawn from the same height maps as the 3D seafloor.
   It knows nothing of the page around it: new FloorMap(root element, { state, visit }). state() gives where the drone is, visit(x, z, 'top' | 'bottom', spot) goes there. */
(function (root, make) { if (typeof module === 'object') module.exports = make(); else root.FloorMap = make(); })(this, () => {
'use strict';
const { min, max, floor, ceil, abs, hypot, round, sqrt, log10, sin, cos, PI } = Math, clamp = (v, a, b) => min(max(v, a), b);
const RAMP = [[226, 246, 236], [150, 217, 214], [78, 174, 201], [44, 124, 178], [39, 78, 146], [31, 41, 103], [19, 17, 56]];   // shallow to deep, always darker
const shade = t => { t = clamp(t, 0, 1) * (RAMP.length - 1); const i = min(floor(t), RAMP.length - 2), f = t - i; return RAMP[i].map((v, k) => v + (RAMP[i + 1][k] - v) * f); };
const nice = v => { const p = 10 ** floor(log10(v)), m = v / p; return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p; };                       // the round number just below v
const len = m => m >= 9950 ? `${round(m / 1000).toLocaleString('en-US')} km` : m >= 995 ? `${+(m / 1000).toFixed(1)} km` : `${m < 10 ? +m.toFixed(1) : round(m)} m`;
const depth = m => `${m < 10 ? +m.toFixed(1) : round(m).toLocaleString('en-US')} m`;
const latLon = (info, x, z) => [info.lat - z / info.metersPerDegree[1], info.lon + x / info.metersPerDegree[0]];                    // z runs south
const degrees = ([a, o]) => `${abs(a).toFixed(4)}° ${a < 0 ? 'S' : 'N'}, ${abs(o).toFixed(4)}° ${o < 0 ? 'W' : 'E'}`;
const extent = f => { const L = f.levels[f.levels.length - 1], s = (L.n - 1) * L.cell; return { x: L.x, z: L.z, s }; };
class FloorMap {
  constructor(el, { state, visit, close }) {
    this.el = el; this.state = state; this.visit = visit; this.open = false; this.v = { x: 0, z: 0, m: 100 };                         // middle of the view and meters per pixel
    el.innerHTML = `<canvas id="mapc" tabindex="0" role="img"></canvas><div id="mapt"><h2></h2><p id="mapsize"></p></div><button id="mapx">Close map</button><div id="mapz"><button data-z="2" aria-label="Zoom in">+</button><button data-z=".5" aria-label="Zoom out">−</button><button id="mapme">Find me</button><button id="mapall">Whole map</button></div><div id="mapkey"><div class="ramp"><canvas width="256" height="1"></canvas><div class="tk"></div></div><p id="maplines"></p><div class="sc"><i></i><span></span><b aria-label="North is up">N<svg viewBox="0 0 10 14" aria-hidden="true"><path d="M5 0 10 13 5 10 0 13Z"/></svg></b></div></div><div id="mapinfo" role="status"></div>`;
    const $ = this.$ = s => el.querySelector(s), c = this.c = $('#mapc'); this.g = c.getContext('2d'); $('#mapx').onclick = close; $('#mapall').onclick = () => this.fit(); $('#mapme').onclick = () => this.me();
    el.querySelectorAll('[data-z]').forEach(b => b.onclick = () => this.zoom(1 / b.dataset.z));
    { const k = $('.ramp canvas').getContext('2d'), I = k.createImageData(256, 1); for (let i = 0; i < 256; i++) I.data.set([...shade(i / 255), 255], i * 4); k.putImageData(I, 0, 0); }
    const P = new Map(); let moved = 0, gap = 0; const spot = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => { if (e.button) return; P.set(e.pointerId, spot(e)); c.setPointerCapture(e.pointerId); if (P.size === 1) moved = 0; else moved = 99; gap = 0; });
    c.addEventListener('pointermove', e => { const q = spot(e), o = P.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse' && !this.pick) this.tell(this.at(...q)); return; } P.set(e.pointerId, q);
      if (P.size === 1) { moved += hypot(q[0] - o[0], q[1] - o[1]); if (moved > 5) { this.v.x -= (q[0] - o[0]) * this.v.m; this.v.z -= (q[1] - o[1]) * this.v.m; this.changed(); } }
      else { const [a, b] = [...P.values()], g = hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.zoom(gap / g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = g; } });
    const up = e => { if (P.has(e.pointerId) && e.type === 'pointerup' && moved <= 5) this.choose(...spot(e)); P.delete(e.pointerId); gap = 0; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(1.0015 ** clamp(e.deltaY * (e.deltaMode ? 30 : 1) * (e.ctrlKey ? 5 : 1), -400, 400), ...spot(e)); }, { passive: false });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (this.open) { this.size(); this.changed(); } }).observe(el);
  }
  show(floor_, title, spots, note) {
    this.floor = floor_; this.spots = spots; this.open = true; this.el.hidden = false; this.pick = null; this.img = null; this.$('#mapinfo').textContent = ''; const E = this.E = extent(floor_); this.size(); this.$('h2').textContent = title;
    this.$('#mapsize').textContent = `${len(E.s)} × ${len(E.s)}. ${note}`; this.c.setAttribute('aria-label', `Map of ${title}, ${len(E.s)} across, north up`); this.fit(); this.c.focus({ preventScroll: true });
  }
  hide() { this.open = false; this.el.hidden = true; clearTimeout(this.wait); this.job = null; }
  size() { this.w = this.c.clientWidth; this.h = this.c.clientHeight; this.d = min(devicePixelRatio || 1, 2); this.c.width = round(this.w * this.d); this.c.height = round(this.h * this.d); }
  free() { const tall = this.h > this.w; return tall ? { t: 124, b: 142 } : { t: 10, b: 10 }; }                 // room the labels take on a phone
  fit() { const f = this.free(), E = this.E; this.v = { x: E.x + E.s / 2, z: E.z + E.s / 2, m: E.s / min(this.w - 20, this.h - f.t - f.b) }; this.v.z += (this.h > this.w ? this.h / 2 - f.t - 16 - E.s / this.v.m / 2 : 0) * this.v.m; this.whole = this.v.m; this.changed(); }
  me() { const p = this.state().at; this.v = { x: p[0], z: p[2], m: min(this.whole, 5000 / min(this.w, this.h)) }; const f = this.free(); this.v.z += (f.b - f.t) / 2 * this.v.m; this.changed(); }
  at(px, py) { return [this.v.x + (px - this.w / 2) * this.v.m, this.v.z + (py - this.h / 2) * this.v.m]; }
  px(x, z) { return [(x - this.v.x) / this.v.m + this.w / 2, (z - this.v.z) / this.v.m + this.h / 2]; }
  inside(x, z) { const E = this.E; return x >= E.x && z >= E.z && x <= E.x + E.s && z <= E.z + E.s; }
  zoom(k, px = this.w / 2, py = (this.h + this.free().t - this.free().b) / 2) { const [x, z] = this.at(px, py), m = clamp(this.v.m * k, .4, this.whole); this.v = { m, x: x - (px - this.w / 2) * m, z: z - (py - this.h / 2) * m }; this.changed(); }
  changed() { const E = this.E, v = this.v; v.x = clamp(v.x, E.x, E.x + E.s); v.z = clamp(v.z, E.z, E.z + E.s); this.el.classList.toggle('in', v.m < this.whole * .98); this.job = null; clearTimeout(this.wait); this.wait = setTimeout(() => this.paint(), this.img ? 140 : 0); this.scale(); }
  /* colors, relief shading and depth lines for what is in view. Done in slices, so that nothing stops meanwhile */
  async paint() {
    const job = this.job = {}, q = clamp(sqrt(9e5 / (this.w * this.h)), .5, min(this.d, 1.5)), W = ceil(this.w * q), H = ceil(this.h * q), v = { ...this.v }, m = v.m / q, F = this.floor, h = new Float32Array((W + 1) * (H + 1)), x0 = v.x - this.w / 2 * v.m, z0 = v.z - this.h / 2 * v.m; let t = performance.now();
    const rest = async () => { if (performance.now() - t > 14) { await new Promise(r => setTimeout(r)); t = performance.now(); } return this.job === job; }; let lo = 1e9, hi = 0, rise = 0, n = 0;
    for (let j = 0; j <= H; j++) { const z = z0 + j * m; for (let i = 0; i <= W; i++) { const x = x0 + i * m, k = j * (W + 1) + i, y = h[k] = this.inside(x, z) ? F.height(x, z) : NaN; if (y < 0) { if (-y < lo) lo = -y; if (-y > hi) hi = -y; if (i && h[k - 1] < 0) { rise += abs(y - h[k - 1]); n++; } } } if (!await rest()) return; }
    if (hi <= lo) { lo = 0; hi = max(hi, 1); } if (lo < (hi - lo) * .15) lo = 0; const step = nice((hi - lo) / 5), strong = clamp(.35 / (rise / max(n, 1) / m + 1e-6), 1, 40), I = new ImageData(W, H), o = I.data;
    for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) { const k = j * (W + 1) + i, y = h[k], e = h[k + 1], s = h[k + W + 1], a = (j * W + i) * 4; if (!(y === y && e === e && s === s)) continue;
      const gx = (e - y) / m * strong, gz = (s - y) / m * strong, light = (gx * .5 + gz * .5 + .7071) / sqrt(1 + gx * gx + gz * gz) / .7071; let b = clamp(.62 + .38 * light, .45, 1.22);                                     // light from the northwest, 45 degrees up
      const c = y < 0 ? shade((-y - lo) / (hi - lo)) : [150 + min(y / 40, 50), 144 + min(y / 40, 50), 112 + min(y / 32, 65)]; if (y < 0 !== e < 0 || y < 0 !== s < 0) { o.set([255, 255, 255, 255], a); continue; }
      if (y < 0) { const f = floor(y / step); if (floor(e / step) !== f || floor(s / step) !== f) b *= (-y - lo) / (hi - lo) > .55 ? 1.35 : .72; } o[a] = c[0] * b; o[a + 1] = c[1] * b; o[a + 2] = c[2] * b; o[a + 3] = 255; } if (!await rest()) return; }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').putImageData(I, 0, 0); this.img = { cv, x: x0, z: z0, w: W * m, h: H * m }; this.range = [lo, hi, step]; this.job = null; this.key();
  }
  key() { const [lo, hi, step] = this.range, T = []; for (let y = ceil(lo / step) * step; y <= hi; y += step) T.push(y); const every = ceil(T.length / 6); this.$('.tk').innerHTML = T.filter((y, i) => i % every === 0).map(y => `<span style="left:${(y - lo) / (hi - lo) * 100}%">${round(y).toLocaleString('en-US')}</span>`).join(''); this.$('#maplines').textContent = `Depth in meters. A line every ${step.toLocaleString('en-US')} m`; }
  scale() { const s = nice(130 * this.v.m); this.$('.sc i').style.width = s / this.v.m + 'px'; this.$('.sc span').textContent = len(s); }
  near(px, py) { let best = null, r = 18; for (const s of this.spots) { const [x, y] = this.px(s.at[0], s.at[2]), e = hypot(x - px, y - py); if (e < r) { r = e; best = s; } } return best; }
  choose(px, py) { const s = this.near(px, py), q = s ? [s.at[0], s.at[2]] : this.at(px, py); this.pick = this.inside(...q) ? { x: q[0], z: q[1], s } : null; this.told = ''; this.tell(q); }
  /* what is at a point, and the buttons to go there */
  tell([x, z]) {
    const el = this.$('#mapinfo'), p = this.pick, F = this.floor; if (!this.inside(x, z)) { el.textContent = p ? '' : 'The map ends here'; return; } const y = F.height(x, z), me = this.state().at, far = len(hypot(x - me[0], z - me[2])), cell = F.cellAt(x, z);
    const what = `<b>${p && p.s ? p.s.name : y < 0 ? depth(-y) + ' deep' : 'Land, ' + depth(y) + ' high'}</b>${p && p.s ? `<span>Seafloor ${depth(-y)} deep</span>` : ''}<span>${degrees(latLon(F.info, x, z))}</span><span>${far} from you. Map cells here: ${cell} m</span>`;
    el.innerHTML = what + (!p ? `<span class="tip">Click a point to go there</span>` : p.s ? '<div><button data-go="spot">Go there</button><button data-go="">Cancel</button></div>' : y < -4 ? '<div><button data-go="top">Go to the surface</button><button data-go="bottom">Go to the bottom</button><button data-go="">Cancel</button></div>' : '<div><button data-go="">OK</button></div>');
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const go = b.dataset.go; this.pick = null; el.textContent = ''; if (go) this.visit(p.x, p.z, go, p.s); });
  }
  /* once a frame: the picture, then everything that moves on top of it */
  draw() {
    if (!this.open) return; const g = this.g, { w, h, d } = this, I = this.img; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#04182b'; g.fillRect(0, 0, w, h);
    if (I) { const [x, y] = this.px(I.x, I.z); g.imageSmoothingEnabled = true; g.drawImage(I.cv, x, y, I.w / this.v.m, I.h / this.v.m); } g.font = "500 13px 'Hanken Grotesk',system-ui,sans-serif"; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const word = (t, x, y, c = '#fff') => { g.lineWidth = 3.5; g.strokeStyle = 'rgba(2,18,36,.85)'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }, used = [], room = b => !used.some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]);
    const S = this.state(), Y = this.px(S.at[0], S.at[2]);
    const label = (t, x, y, c) => { const l = g.measureText(t).width; for (const [a, b] of [[12, 0], [-12 - l, 0], [-l / 2, 19], [-l / 2, -19]]) { const q = [x + a - 3, y + b - 9, x + a + l + 3, y + b + 9]; if (q[0] > 0 && q[2] < w && room(q)) { used.push(q); word(t, x + a, y + b, c); return true; } } return false; };
    const L = this.floor.levels; for (let i = 0; i < L.length - 1; i++) { const s = (L[i].n - 1) * L[i].cell, e = s * .03, [x, y] = this.px(L[i].x + e, L[i].z + e), k = (s - 2 * e) / this.v.m; if (k < 26) continue; g.setLineDash([6, 5]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.8)'; g.strokeRect(x, y, k, k); g.setLineDash([]); const t = `${L[i].cell} m cells inside`, l = g.measureText(t).width; if (k > l + 20 && y > 0) { used.push([x + 6, y + 4, x + 12 + l, y + 24]); word(t, x + 8, y + 14, '#e6f6ff'); } }
    { const a = S.heading, r = 58, c = g.createRadialGradient(...Y, 6, ...Y, r); c.addColorStop(0, 'rgba(255,120,80,.6)'); c.addColorStop(1, 'rgba(255,120,80,0)'); g.fillStyle = c; g.beginPath(); g.moveTo(...Y); g.arc(...Y, r, a - PI / 2 - S.half, a - PI / 2 + S.half); g.closePath(); g.fill(); }
    label('You', ...Y, '#ffd0c2'); used.push([Y[0] - 13, Y[1] - 13, Y[0] + 13, Y[1] + 13]);
    for (const s of this.spots) { const [x, y] = this.px(s.at[0], s.at[2]); if (x < 0 || y < 0 || x > w || y > h) continue; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#06263d'; g.stroke(); label(s.name, x, y); }
    { const a = S.heading; g.save(); g.translate(...Y); g.rotate(a); g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.fillStyle = '#ff6b4a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.restore(); }
    if (this.pick) { const [x, y] = this.px(this.pick.x, this.pick.z); g.beginPath(); g.arc(x, y, 11, 0, 7); g.lineWidth = 3; g.strokeStyle = '#ffe27a'; g.stroke(); }
  }
}
return Object.assign(FloorMap, { shade, nice, latLon, extent, len });
});
