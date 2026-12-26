"use strict";
{
const E = LightEngine, RAD = E.RAD, $ = id => document.getElementById(id), app = $("app"), cv = $("cv"), skyC = $("sky"), flatC = $("flat");
const SCENES = {
  "Noon": { planet: "earth", sun: 60, look: "side", pitch: 22, rain: 0, haze: .1 }, "Golden hour": { planet: "earth", sun: 7, look: "sun", pitch: 14, rain: 0, haze: .15 }, "Sunset": { planet: "earth", sun: 1, look: "sun", pitch: 14, rain: 0, haze: .1 },
  "Twilight": { planet: "earth", sun: -4, look: "sun", pitch: 18, rain: 0, haze: .05 }, "Rainbow": { planet: "earth", sun: 12, look: "away", pitch: 17, rain: .5, haze: .05 }, "Mars sunset": { planet: "mars", sun: 4, look: "sun", pitch: 7, rain: 0, haze: .5, expo: -1.6, fov: 60 }
};
let st = { view: "sky", planet: "earth", sun: 7, sunAz: 0, haze: .15, air: 1, ozone: 300, multiple: true, rain: 0, drop: .6, expo: 0, yaw: 0, pitch: 14 * RAD, fov: 95 * RAD,
  hit: .861, all: true, shape: "prism", material: "flint", angle: 31, offset: .5, width: .04, white: true, nm: 550 };
const kept = window.claude?.hot?.data; if (kept && kept.planet) st = { ...st, ...kept }; window.claude?.hot?.snapshot(() => st);
const radius = () => 5e-5 * 20 ** st.drop;         // drop radius in meters, 0.05 to 1 mm
const sunDir = () => { const e = st.sun * RAD, a = st.sunAz; return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)]; };

let view = null; try { view = makeSkyView(skyC); } catch (e) { console.error(e); } if (!view) { $("fail").hidden = false; $("fail").textContent = "This browser has no WebGL 2, which the sky view needs. The rainbow drop and the bench still work."; } else view.onrestore = () => paint();
const flat = makeFlatView(flatC);

/* ----- asking the worker, newest question first ----- */
let busy = false, dirty = false, ident = 0, worker = null;
const question = () => ({ id: ++ident, sun: st.sun * RAD, drop: st.rain > 0 && st.planet === "earth" ? radius() : 0, air: { planet: st.planet, air: st.air, haze: st.haze, ozone: st.planet === "earth" ? st.ozone : 0, multiple: st.multiple } });
function ask() { if (!view || !worker) return; if (busy) { dirty = true; return; } busy = true; dirty = false; worker.postMessage(question()); }
try { worker = new Worker("worker.js"); worker.onmessage = ({ data }) => { busy = false; view.set(data); paint(); light(); if (dirty) ask(); }; worker.onerror = e => { $("fail").hidden = false; $("fail").textContent = "The sky could not be worked out in this browser."; console.error(e.message); }; } catch (e) { $("fail").hidden = false; $("fail").textContent = "The sky could not be worked out in this browser."; }

/* ----- drawing ----- */
let queued = false; const paint = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } };
function exposure() {           // measures the view as a camera does, without the Sun's disc; dusk still ends up a little darker than day
  const b = view.basis(st); let sum = 0, n = 0;
  for (let i = 0; i < 24; i++) for (let j = 0; j < 16; j++) { const u = ((i + .5) / 12 - 1) * b.span[0], v = ((j + .5) / 8 - 1) * b.span[1], d = [0, 1, 2].map(k => b.ahead[k] + u * b.right[k] + v * b.up[k]), l = Math.hypot(...d); if (d[1] < 0) continue; sum += E.mapLuminance(view.map, d.map(x => x / l), st.sunAz) ** .8; n++; }
  const sunny = E.toXYZ(view.map.direct)[1] * E.LUMENS * view.map.sunlight * .002, L = Math.max(n ? (sum / n) ** (1 / .8) : 0, sunny, 1e-3);
  return .6 * 2 ** st.expo / L * (L / 5000) ** .1;
}
function draw() {
  if (st.view === "sky") {
    if (!view) return; const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.75), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (skyC.width !== w || skyC.height !== h) { skyC.width = w; skyC.height = h; }
    if (view.map) view.draw(st, sunDir(), st.planet === "earth" ? st.rain : 0, exposure()); ring(); return;
  }
  $("ring").hidden = true;
  if (st.view === "rainbow") { const o = flat.bow({ hit: st.hit, all: st.all, drop: radius() }); $("head").textContent = "Light through a water drop"; $("facts").textContent = `One reflection inside: back ${o.turn2.toFixed(1)}° from the Sun's line. Two: ${o.turn3.toFixed(1)}°. (550 nm)`; }
  else {
    const o = flat.bench(st); $("head").textContent = { prism: "Prism", drop: "Drop", slab: "Slab" }[st.shape] + " of " + { water: "water", crown: "crown glass", flint: "flint glass" }[st.material];
    $("facts").textContent = `Light in 100%, out ${(o.out * 100).toFixed(1)}%, still bouncing ${(o.lost * 100).toFixed(1)}%`;
    const n = l => E.index(st.material, l).toFixed(4);
    $("benchhint").textContent = `Refractive index ${n(700)} for red at 700 nm and ${n(400)} for violet at 400 nm.` + (o.fan ? ` The strongest beam that gets through holds ${(o.fan.share * 100).toFixed(0)}% of the light and turns by ${o.fan.turn.toFixed(1)}°.` : "") + " Faint rays are drawn brighter than they are, so you can follow them.";
  }
}
function project(d) { const b = view.basis(st), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], z = dot(d, b.ahead), r = cv.getBoundingClientRect(); return { z, x: (dot(d, b.right) / z / b.span[0] + 1) / 2 * r.width, y: (1 - dot(d, b.up) / z / b.span[1]) / 2 * r.height, w: r.width, h: r.height }; }
function toDir(x, y) { const b = view.basis(st), r = cv.getBoundingClientRect(), u = (2 * (x - r.left) / r.width - 1) * b.span[0], v = (1 - 2 * (y - r.top) / r.height) * b.span[1], d = [0, 1, 2].map(i => b.ahead[i] + u * b.right[i] + v * b.up[i]), l = Math.hypot(...d); return d.map(q => q / l); }
function ring() { const p = project(sunDir()), el = $("ring"); el.hidden = !(p.z > 0 && p.x > 0 && p.x < p.w && p.y > 0 && p.y < p.h); el.style.left = p.x + "px"; el.style.top = p.y + "px"; el.classList.toggle("up", p.y > p.h - 60); el.firstElementChild.textContent = st.sun < -.3 ? "Sun, below the horizon" : "Drag the Sun"; }
const short = v => v >= 9950 ? (Math.round(v / 1000) * 1000).toLocaleString("en-US") : +v.toPrecision(2) >= 1000 ? (+v.toPrecision(2)).toLocaleString("en-US") : String(+v.toPrecision(2));
function light() {
  const m = view.map, k = E.LUMENS * m.sunlight, up = Math.max(0, Math.sin(m.sunElevation)), sky = [...m.sky], dir = [...m.direct], both = sky.map((v, i) => v + dir[i] * up);
  const paper = (id, s) => { const X = E.toXYZ(s), el = $(id); if (X[1] < 1e-9) { el.style.background = "#000"; return; } const c = E.fitGamut(E.toLinearRGB(X.map(v => v / X[1])), 1), t = Math.max(...c); el.style.background = `rgb(${c.map(v => Math.round(255 * E.gamma(v / t * .95)))})`; };
  paper("s1", dir); paper("s2", sky); paper("s3", both);
  if (st.view !== "sky") return; const lux = E.toXYZ(both)[1] * k, share = lux > 0 ? E.toXYZ(sky)[1] * k / lux : 0;
  $("head").textContent = `Sun ${Math.abs(st.sun).toFixed(1)}° ${st.sun < 0 ? "below" : "above"} the horizon`; $("facts").textContent = `Light on the ground: ${short(lux)} lux, ${Math.round(share * 100)}% of it from the sky`;
}

/* ----- controls ----- */
const press = (box, v) => box.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v));
function sync() {
  app.dataset.view = st.view; document.querySelectorAll("[data-view-to]").forEach(b => b.setAttribute("aria-pressed", b.dataset.viewTo === st.view));
  $("haze").max = 1; for (const k of ["sun", "haze", "air", "ozone", "rain", "expo", "hit", "angle", "offset", "width", "nm"]) $(k).value = st[k]; for (const k of ["multiple", "all", "white"]) $(k).checked = st[k];
  document.querySelectorAll(".dropsize").forEach(e => { e.value = st.drop; e.nextElementSibling.textContent = (radius() * 2000).toFixed(radius() < 5e-4 ? 2 : 1) + " mm"; });
  $("sunout").textContent = st.sun.toFixed(1) + "°"; $("hazeout").textContent = st.haze.toFixed(2); $("airout").textContent = st.air.toFixed(1) + "×"; $("ozoneout").textContent = st.ozone + " DU"; $("rainout").textContent = st.rain ? st.rain.toFixed(2) : "None"; $("expoout").textContent = (st.expo > 0 ? "+" : "") + st.expo.toFixed(1);
  $("hitout").textContent = st.hit.toFixed(3) + " R"; $("angleout").textContent = st.angle.toFixed(1) + "°"; $("offsetout").textContent = st.offset.toFixed(2); $("widthout").textContent = st.width.toFixed(2); $("nmout").textContent = st.nm + " nm";
  press($("planets"), st.planet); press($("shapes"), st.shape); press($("materials"), st.material); $("nmrow").hidden = st.white;
  const mars = st.planet === "mars"; $("hazename").textContent = mars ? "Dust" : "Haze"; $("ozonerow").hidden = mars; $("haze").max = mars ? 1 : .6; $("rainsec").hidden = mars;
  $("rainhint").textContent = !st.rain ? "Add rain, then look away from the Sun." : st.sun <= 0 ? "The Sun is down, so no bow." : st.sun > 53 ? "The Sun is too high: both bows are below the horizon." : st.sun > 42.4 ? "The Sun is too high for the main bow. Lower it under 42°." : `The main bow tops out ${(42.3 - st.sun).toFixed(0)}° up, the second one ${(50.4 - st.sun).toFixed(0)}° and more. Look away from the Sun.`;
  const n = E.index("water", 550); $("bowhint").textContent = `Exact bow angles: ${(E.bowAngle(E.index("water", 650), 1) / RAD).toFixed(1)}° in red and ${(E.bowAngle(E.index("water", 450), 1) / RAD).toFixed(1)}° in blue, and ${(E.bowAngle(E.index("water", 650), 2) / RAD).toFixed(1)}° and ${(E.bowAngle(E.index("water", 450), 2) / RAD).toFixed(1)}° for the second bow, so its colors are reversed. Rays bunch up at ${Math.sqrt((4 - n * n) / 3).toFixed(3)} R from the center line.`;
}
const change = (sky = true) => { sync(); if (sky) ask(); paint(); };
for (const k of ["sun", "haze", "air", "ozone", "rain"]) $(k).addEventListener("input", e => { if (k === "sun") stop(); st[k] = +e.target.value; change(); });
for (const k of ["expo", "hit", "angle", "offset", "width", "nm"]) $(k).addEventListener("input", e => { st[k] = +e.target.value; change(false); });
document.querySelectorAll(".dropsize").forEach(e => e.addEventListener("input", () => { st.drop = +e.value; change(st.rain > 0); }));
$("multiple").addEventListener("change", e => { st.multiple = e.target.checked; change(); }); for (const k of ["all", "white"]) $(k).addEventListener("change", e => { st[k] = e.target.checked; change(false); });
for (const [box, key] of [["planets", "planet"], ["shapes", "shape"], ["materials", "material"]]) $(box).addEventListener("click", e => { const v = e.target.dataset.v; if (!v || st[key] === v) return; st[key] = v; if (key === "shape") Object.assign(st, { prism: { angle: 31, offset: .5, width: .04 }, drop: { angle: 0, offset: .8, width: .3 }, slab: { angle: -40, offset: 0, width: .08 } }[v]); if (key === "planet") { st.haze = v === "mars" ? .5 : .1; st.air = 1; } change(key === "planet"); });
$("least").onclick = () => { const n = E.index("water", 550); st.hit = Math.sqrt((4 - n * n) / 3); change(false); };
const look = (how, pitch) => { st.yaw = st.sunAz + (how === "sun" ? 0 : how === "away" ? Math.PI : 1.9); if (pitch !== undefined) st.pitch = pitch * RAD; };
$("scenes").innerHTML = Object.keys(SCENES).map(k => `<button class="chip">${k}</button>`).join("");
$("scenes").addEventListener("click", e => { const s = SCENES[e.target.textContent]; if (!s) return; stop(); Object.assign(st, { planet: s.planet, sun: s.sun, rain: s.rain, haze: s.haze, air: 1, ozone: 300, multiple: true, expo: s.expo || 0, fov: (s.fov || 95) * RAD }); look(s.look, s.pitch); change(); });
$("tosun").onclick = () => { look("sun", Math.max(10, Math.min(st.sun, 75))); paint(); }; $("fromsun").onclick = () => { look("away", 17); paint(); };
let playing = 0; const icon = () => { $("pico").setAttribute("d", playing ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 5v14l11-7z"); $("play").setAttribute("aria-label", playing ? "Pause the sunset" : "Play a sunset"); };
function stop() { if (playing) cancelAnimationFrame(playing); playing = 0; icon(); }
$("play").onclick = () => { if (playing) return stop(); if (st.sun <= -5.9) st.sun = 40; let t = performance.now(); const go = now => { const dt = Math.min(.1, (now - t) / 1000); t = now; st.sun = Math.max(-6, st.sun - dt * (.7 + Math.abs(st.sun) * .12)); change(); if (st.sun <= -6) return stop(); playing = requestAnimationFrame(go); }; playing = requestAnimationFrame(go); icon(); };

/* ----- views ----- */
const show = v => { st.view = ["sky", "rainbow", "bench"].includes(v) ? v : "sky"; if (st.view !== "sky") stop(); $("fail").hidden = !!view || st.view !== "sky"; sync(); paint(); if (st.view === "sky" && view && view.map) light(); };
document.querySelectorAll("[data-view-to]").forEach(b => b.onclick = () => { show(b.dataset.viewTo); try { history.replaceState(null, "", "#" + st.view); } catch { } }); addEventListener("hashchange", () => show(location.hash.slice(1)));

/* ----- pointer: drag the Sun, look around, pinch, turn the beam ----- */
const pts = new Map(); let mode = "", from = null, pinch = 0;
const zoom = f => { st.fov = Math.min(130 * RAD, Math.max(8 * RAD, 2 * Math.atan(Math.tan(st.fov / 2) * f))); paint(); };
skyC.addEventListener("pointerdown", e => { if (!view) return; skyC.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { mode = "pinch"; const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); return; } const r = cv.getBoundingClientRect(), p = project(sunDir()), d = Math.hypot(e.clientX - r.left - p.x, e.clientY - r.top - p.y); mode = p.z > 0 && d < 34 ? "sun" : "look"; from = [e.clientX, e.clientY]; if (mode === "sun") stop(); cv.classList.add("drag"); });
skyC.addEventListener("pointermove", e => {
  if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (mode === "pinch" && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 5) zoom(pinch / d); pinch = d; return; }
  if (mode === "sun") { const d = toDir(e.clientX, e.clientY); st.sun = Math.round(Math.min(90, Math.max(-6, Math.asin(d[1]) / RAD)) * 10) / 10; if (Math.hypot(d[0], d[2]) > .02) st.sunAz = Math.atan2(d[2], d[0]); change(); return; }
  if (mode === "look") { const s = st.fov / Math.max(cv.clientWidth, cv.clientHeight); st.yaw -= (e.clientX - from[0]) * s / Math.max(.3, Math.cos(st.pitch)); st.pitch = Math.min(1.5, Math.max(-.6, st.pitch + (e.clientY - from[1]) * s)); from = [e.clientX, e.clientY]; paint(); }
});
const up = e => { pts.delete(e.pointerId); mode = ""; cv.classList.remove("drag"); }; for (const n of ["pointerup", "pointercancel"]) skyC.addEventListener(n, up);
skyC.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .002)); }, { passive: false });
skyC.addEventListener("keydown", e => { const s = 4 * RAD, k = { ArrowLeft: () => st.yaw -= s, ArrowRight: () => st.yaw += s, ArrowUp: () => st.pitch = Math.min(1.5, st.pitch + s), ArrowDown: () => st.pitch = Math.max(-.6, st.pitch - s), "+": () => zoom(.9), "=": () => zoom(.9), "-": () => zoom(1.1) }[e.key]; if (k) { e.preventDefault(); k(); paint(); } });
let turning = false; const aim = e => { const r = cv.getBoundingClientRect(), g = flat.geo; if (st.view === "bench") { if (!g) return; st.angle = Math.round(Math.atan2(e.clientY - r.top - g.cy, g.cx - (e.clientX - r.left)) / RAD * 2) / 2; } else if (r.width <= 620 ? e.clientY - r.top < r.height * .5 : e.clientX - r.left < r.width * .44) { const wide = r.width > 620, dw = wide ? r.width * .44 : r.width, dh = wide ? r.height : r.height * .5, R = Math.min(dw * .3, dh * .34); st.hit = Math.min(.99, Math.max(.02, Math.round((dh * .5 - (e.clientY - r.top)) / R * 200) / 200)); } change(false); };
flatC.addEventListener("pointerdown", e => { turning = true; flatC.setPointerCapture(e.pointerId); aim(e); }); flatC.addEventListener("pointermove", e => { if (turning) aim(e); }); for (const n of ["pointerup", "pointercancel"]) flatC.addEventListener(n, () => turning = false);
flatC.addEventListener("keydown", e => { const d = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); if (st.view === "bench") st.angle = ((st.angle + d + 540) % 360) - 180; else st.hit = Math.min(.99, Math.max(.02, st.hit + d * .005)); change(false); });

const watch = new ResizeObserver(() => paint()); watch.observe(cv);
if (!kept) look("sun", 14); window.lightSim = { get state() { return st; }, set(o) { Object.assign(st, o); change(); }, view, get idle() { return !busy && !dirty; } };
show(location.hash.slice(1) || st.view); ask();
}
