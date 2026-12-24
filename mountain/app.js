'use strict';
{ const $ = id => document.getElementById(id), num = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const small = matchMedia('(max-width:700px),(pointer:coarse)').matches, n = small ? 144 : 200, cell = 64000 / n, KEEP = small ? 100 : 160, RUN = 10e6;
const NAMES = { any: 'Surprise me', belt: 'Belt', block: 'Fault block', twin: 'Twin ranges', dome: 'Dome' };
const set = { uplift: 1, rain: 1.5, temp: 7, hardness: 1, windFrom: 270 }; let want = 'any', seed = 0, shape = 'belt';
let view, worker, id = 0, frames = [], gap = 50000, live = null, shown = null, on = true, until = RUN, spot = null, chosen = false, downloads = null;

/* ---------- the engine ---------- */
function start(s) { seed = s; shape = want === 'any' ? Mountain.shapes[Math.floor(Mountain.rng(s ^ 0x5bd1e995)() * 4)] : want; id++; frames = []; gap = 50000; live = shown = null; until = RUN; spot = null; chosen = false; $('seed').value = seed; $('about').textContent = NAMES[shape] + (want === 'any' ? ', picked by the number.' : '.') + ' The same number and settings always give the same range on the same kind of device.';
  worker.postMessage({ make: Object.assign({ n, cell, seed, shape }, set), id, until, on }); }
function run(v) { on = v; $('pico').setAttribute('d', v ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z'); $('play').setAttribute('aria-label', v ? 'Pause' : 'Play'); if (v && live && live.year >= until) until = live.year + RUN; worker.postMessage({ on: v, until }); }
function got(f) { if (f.id !== id) return; const follow = shown === live; live = f;
  if (f.year % gap === 0) { frames.push(f); if (frames.length > KEEP) { gap *= 2; frames = frames.filter(q => q.year % gap === 0); } }
  $('past').max = f.year || 1; if (follow) { $('past').value = f.year; show(f); } else label(); worker.postMessage({ drawn: id }); }
function show(f) { shown = f; if (!chosen) auto(f); view.show(f); label(); section(); books(); legend(); }
const near = year => { let b = live; for (const f of frames) if (Math.abs(f.year - year) < Math.abs(b.year - year)) b = f; return b; };

/* ---------- words and numbers ---------- */
function label() { const f = shown; if (!f) return; $('year').textContent = num(f.year / 1e6, 2) + ' million years';
  $('facts').textContent = 'Highest peak ' + num(f.peak) + ' m · snowline ' + (f.snowline === null ? 'above 9 km' : num(Math.round(f.snowline / 10) * 10) + ' m') + (f.iced < 5e-4 ? ' · no glaciers' : ' · ice on ' + num(100 * f.iced, f.iced < 0.1 ? 1 : 0) + '% of the range');
  $('when').textContent = f === live ? 'Now' : num((live.year - f.year) / 1e6, 2) + ' Myr back'; }
const LAYERS = [null, ['Ice thickness', 'm', 0], ['Rain and snow a year', 'm', 1], ['Rock removed so far', 'm', 0], ['Rivers, wider where more water flows', '', 0]];
function legend() { const l = LAYERS[view.mode]; $('legend').hidden = !l; if (!l) return; const t = document.createElement('div'); t.textContent = l[0]; const out = [t]; if (view.mode < 4) { const i = document.createElement('i'); i.style.background = 'linear-gradient(90deg,#33496f,#3f95dc,#d9eeff)'; const s = document.createElement('span'); for (const v of [0, view.top[view.mode]]) { const b = document.createElement('span'); b.textContent = num(v, l[2]) + ' ' + l[1]; s.append(b); } out.push(i, s); } $('legend').replaceChildren(...out); }
const CAUSES = [['river', 'Cut by rivers', '#3987e5'], ['slide', 'Fell from steep slopes', '#d95926'], ['glacier', 'Carved by glaciers', '#199e70'], ['left', 'Still standing', '#c98500']];
$('rock').innerHTML = CAUSES.map(c => '<i id="b-' + c[0] + '" style="background:' + c[2] + '"></i>').join(''); $('books').innerHTML = CAUSES.map(c => '<tr><th><i style="background:' + c[2] + '"></i>' + c[1] + '</th><td id="v-' + c[0] + '"></td></tr>').join('') + '<tr><th>Risen, with the first hills</th><td id="v-all"></td></tr>';
function books() { const b = shown.budget, all = b.uplift + b.start; for (const [k, name] of CAUSES) { const v = Math.max(0, b[k]); $('b-' + k).style.flex = v / all; $('b-' + k).title = name + ': ' + num(v) + ' km³'; $('v-' + k).textContent = num(v) + ' km³ · ' + num(100 * v / all) + '%'; } $('v-all').textContent = num(all) + ' km³'; $('gapout').textContent = 'Slow creep took ' + num(b.creep, 1) + ' km³. Rock risen minus rock left and gone: ' + (Math.abs(b.gap) < 1e-9 ? '0' : (Math.abs(b.gap) * 1e6).toFixed(2) + ' parts in a million') + '.'; }

/* ---------- cross-section of a valley ---------- */
const D8 = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]], HALF = 4000 / cell;
function auto(f) { let best = -1, at = null; const e = Math.ceil(HALF) + 2; for (let y = e; y < n - e; y += 2) for (let x = e; x < n - e; x += 2) { const i = y * n + x, z = f.z[i] / 5 - 1000, v = f.ice[i] > 400 && f.flow[i] > 150 ? 1e5 + f.ice[i] : f.flow[i] > 168 ? z : -1; if (v > best) { best = v; at = [x, y]; } }
  if (at && (!spot || best >= 1e5 !== spot.icy || !spot.icy)) { spot = place(f, at); spot.icy = best >= 1e5; } }
function place(f, [x, y]) { let a = x, b = y; for (let k = 0; k < 8; k++) { const w = f.way[b * n + a]; if (w > 7) break; a += D8[w][0]; b += D8[w][1]; } let u = a - x, v = b - y; const q = Math.hypot(u, v); if (q) { u /= q; v /= q; } else { u = 0; v = 1; } if (-v < 0 || (v === 0 && u < 0)) { u = -u; v = -v; }
  return { x, y, a: [x + v * HALF, y - u * HALF], b: [x - v * HALF, y + u * HALF] }; }
const cut = (f, key) => { const o = []; for (let k = 0; k <= 80; k++) { const t = k / 80, x = Math.max(0, Math.min(n - 1.001, spot.a[0] + (spot.b[0] - spot.a[0]) * t)), y = Math.max(0, Math.min(n - 1.001, spot.a[1] + (spot.b[1] - spot.a[1]) * t)), i = x | 0, j = y | 0, s = x - i, r = y - j, p = j * n + i, z = f[key]; o.push(((z[p] * (1 - s) + z[p + 1] * s) * (1 - r) + (z[p + n] * (1 - s) + z[p + n + 1] * s) * r) / 5 - (key === 'z' ? 1000 : 0)); } return o; };
let sect = null, hover = -1;
function section() { if (!spot) { view.setLine(null); return; } view.setLine(spot.a, spot.b); const old = near(shown.year / 2); sect = { bed: cut(shown, 'z'), ice: cut(shown, 'ice'), old: old.year < shown.year ? cut(old, 'z') : null, year: old.year }; paint(); }
function paint() { const c = $('section'), w = c.clientWidth; if (!w || !sect) return; const d = Math.min(2, devicePixelRatio || 1); const tops = sect.bed.map((z, i) => z + sect.ice[i]), all = tops.concat(sect.bed, sect.old || []), lo = Math.min(...all), hi = Math.max(...all), L = 46, km = (w - L - 6) / 8000, h = Math.round(Math.max(130, Math.min(210, (hi - lo) * km + 42))), s = Math.min(km, (h - 40) / Math.max(200, hi - lo)), true1 = s === km, X = i => L + i / 80 * 8000 * km, base = h - 22, Y = z => base - (z - lo) * s;
  if (c.style.height !== h + 'px') c.style.height = h + 'px'; c.width = w * d; c.height = h * d; const g = c.getContext('2d'); g.scale(d, d); g.font = '13px "Avenir Next","Segoe UI",system-ui,sans-serif';
  const step = [50, 100, 200, 500, 1000].find(q => (hi - lo) / q <= 4) || 2000; g.strokeStyle = '#36405c'; g.fillStyle = '#a4afc8'; g.lineWidth = 1; g.textAlign = 'right'; for (let z = Math.ceil(lo / step) * step; z <= hi; z += step) { const y = Math.round(Y(z)) + .5; g.beginPath(); g.moveTo(L, y); g.lineTo(w - 6, y); g.stroke(); g.fillText(num(z), L - 6, y + 4); }
  g.textAlign = 'center'; for (const k of [0, 2, 4, 6, 8]) g.fillText(k + (k === 8 ? ' km' : ''), Math.min(w - 16, L + k * 1000 * km), h - 5);
  const path = (a, back) => { a.forEach((z, i) => i || back ? g.lineTo(X(back ? 80 - i : i), Y(back ? a[80 - i] : z)) : g.moveTo(X(i), Y(z))); };
  g.fillStyle = '#28304a'; g.beginPath(); path(sect.bed); g.lineTo(X(80), base); g.lineTo(X(0), base); g.fill(); g.fillStyle = '#8cc4ea'; g.beginPath(); path(tops); path(sect.bed, true); g.fill();
  g.lineJoin = 'round'; if (sect.old) { g.strokeStyle = '#d95926'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath(); path(sect.old); g.stroke(); g.setLineDash([]); } g.strokeStyle = '#ebeef7'; g.lineWidth = 2; g.beginPath(); path(sect.bed); g.stroke();
  if (hover >= 0) { g.strokeStyle = '#a4afc8'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(hover), 4); g.lineTo(X(hover), base); g.stroke(); }
  const max = Math.max(...sect.ice); $('sectext').textContent = hover >= 0 ? num(hover / 10, 1) + ' km along: rock at ' + num(sect.bed[hover]) + ' m, ice ' + num(sect.ice[hover]) + ' m thick' + (sect.old ? ', rock was at ' + num(sect.old[hover]) + ' m' : '') + '.' : 'White: the rock now. ' + (max > 5 ? 'Pale blue: ice, up to ' + num(max) + ' m. ' : '') + (sect.old ? 'Dashed orange: the same spot at ' + num(sect.year / 1e6, 2) + ' million years. ' : '') + (true1 ? 'Height and width have the same scale.' : 'Heights are squeezed to fit.') + (chosen ? '' : ' Tap the mountains to cut somewhere else.'); }
for (const t of ['pointermove', 'pointerdown']) $('section').addEventListener(t, e => { const r = e.currentTarget.getBoundingClientRect(); hover = Math.max(0, Math.min(80, Math.round((e.clientX - r.left - 46) / (r.width - 52) * 80))); paint(); }); $('section').addEventListener('pointerleave', () => { hover = -1; paint(); });
const wide = new ResizeObserver(() => paint()); wide.observe($('section'));

/* ---------- controls ---------- */
const SL = { uplift: v => num(v, 1) + ' mm/yr', rain: v => num(v, 1) + ' m/yr', temp: v => num(v, 0) + ' °C', hardness: v => num(v, v < 1 ? 2 : 1) + '×' };
const hard = { to: v => 5 ** v, from: v => Math.log(v) / Math.log(5) };
for (const k in SL) { const e = $(k); e.value = k === 'hardness' ? hard.from(set[k]) : set[k]; $(k + 'out').textContent = SL[k](set[k]); e.addEventListener('input', () => { set[k] = k === 'hardness' ? hard.to(+e.value) : +e.value; $(k + 'out').textContent = SL[k](set[k]); worker.postMessage({ set: { [k]: set[k] } }); }); }
$('windFrom').addEventListener('change', e => { set.windFrom = +e.target.value; worker.postMessage({ set: { windFrom: set.windFrom } }); });
function press(box, v) { for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.v === String(v)); }
function group(box, f) { box.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { press(box, b.dataset.v); f(b.dataset.v); } }); }
$('shapes').innerHTML = Object.entries(NAMES).map(([k, v]) => '<button class="chip" data-v="' + k + '" aria-pressed="' + (k === want) + '">' + v + '</button>').join('');
const random = () => 1 + Math.floor(Math.random() * 999999), clean = () => { const v = Math.floor(Math.abs(+$('seed').value)); return v >= 1 && v <= 999999999 ? v : seed; };
group($('shapes'), v => { want = v; start(want === 'any' ? random() : seed); run(true); });
group($('layers'), v => { view.mode = +v; if (shown) { view.rivers(); view.draw(); legend(); } });
group($('stretch'), v => { view.stretch = +v; if (shown) view.show(shown); });
$('fresh').onclick = () => { start(random()); run(true); }; $('again').onclick = () => { start(clean()); run(true); };
$('play').onclick = () => { if (shown !== live) { show(live); $('past').value = live.year; } run(!on); };
$('past').addEventListener('input', e => { if (!live) return; if (on) run(false); const v = +e.target.value; show(v >= live.year - gap / 4 ? live : near(v)); });
$('seedform').addEventListener('submit', e => { e.preventDefault(); start(clean()); run(true); });
$('save').onclick = () => { $('saved').textContent = 'Packing…'; worker.postMessage({ save: true }); };
async function store(t) { const name = 'mountain-' + t.seed + '-' + Math.round(t.year / 1000) + 'kyr.json', text = JSON.stringify(t); try { if (downloads) await downloads.save({ filename: name, data: text }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); } $('saved').textContent = name + ', ' + num(text.length / 1e6, 1) + ' MB.'; } catch (e) { $('saved').textContent = 'It was not saved.'; } }

/* ---------- begin ---------- */
function boot(d) { d = d || {}; if (d.set) { Object.assign(set, d.set); for (const k in SL) { $(k).value = k === 'hardness' ? hard.from(set[k]) : set[k]; $(k + 'out').textContent = SL[k](set[k]); } $('windFrom').value = set.windFrom; } if (NAMES[d.want]) { want = d.want; press($('shapes'), want); }
  try { view = new View($('cv'), n, cell); } catch (e) { $('fail').hidden = false; $('fail').textContent = 'This browser cannot draw the mountains: WebGL2 is missing or switched off.'; return; }
  view.onpick = c => { if (!shown) return; chosen = true; spot = place(shown, c); section(); };
  worker = new Worker('worker.js'); worker.onmessage = e => { const m = e.data; if (m.frame) got(m.frame); else if (m.stopped) run(false); else if (m.saved) store(m.saved); }; worker.onerror = () => { $('fail').hidden = false; $('fail').textContent = 'The simulator could not start. Reload the page to try again.'; };
  $('size').textContent = n + ' × ' + n + ' cells of ' + num(cell) + ' m on this device'; start(d.seed || random()); run(true); window.mountainPage = { get view() { return view; }, get frames() { return frames; }, get live() { return live; }, start, run, show }; }
if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { downloads = d; if (!d) $('savebox').hidden = true; }, () => { $('savebox').hidden = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) worker && worker.postMessage({ on: false }); else if (on) worker && worker.postMessage({ on: true }); });
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ set, want, seed })); if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data); }
