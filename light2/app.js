"use strict";
{
const E = LightEngine, C = CloudLight, RAD = E.RAD, $ = id => document.getElementById(id), app = $("app"), cv = $("cv"), skyC = $("sky"), flatC = $("flat");
const HEIGHTS = [90, 60, 45, 30, 20, 12, 8, 5, 3, 2, 1, 0, -.5, -1, -2, -4], TAUS = Array.from({ length: 11 }, (_, i) => 2 ** (i - 2)), NOON = 55;      // NOON: brightness of a white sheet in high Sun, in the engine's units
const BASE = { cloud: "grown", sun: 45, haze: .08, water: 1, re: 10, base: 1200, time: 600, expo: 0, fov: 38, look: "side" };
const SCENES = {
  "White top": { sun: 50, look: "above", away: 2.3 }, "Gray base": { sun: 50, look: "below", fov: 95 }, "Silver lining": { sun: 22, look: "toward", expo: -1.8, fov: 42 }, "Golden hour": { sun: 5, look: "side" }, "Sunset": { sun: .5, look: "side", base: 2000 },
  "Lit from beneath": { sun: -1, look: "side", base: 3000, fov: 40, away: 2.6 }, "Sun through thin cloud": { cloud: "sheet", water: .06, sun: 35, look: "toward", expo: -3.8, fov: 34, re: 8 }
};
const SKIES = { "Noon": { sun: 60, yaw: 1.9, pitch: 22 }, "Golden hour": { sun: 7, yaw: .25, pitch: 14 }, "Sunset": { sun: 1, yaw: .25, pitch: 14 }, "Twilight": { sun: -4, yaw: .25, pitch: 16 } };
/* How the page opens, and what Reset goes back to. Sky and cloud mode each keep their own way of looking: `other` holds the one not in use. */
const START = () => ({ view: "sky", ...BASE, sun: 7, sunAz: 0, added: false, cloudAz: 0, yaw: .25, pitch: 14 * RAD, fov: 90, other: { yaw: 2.15, pitch: .09, fov: BASE.fov, expo: 0 }, one: true, tone: "row", pixels: 4.2e5 });
let st = START(); const drawn = () => st.view === "sky" || st.view === "cloud", hasCloud = () => st.view !== "sky" || st.added;
const kept = window.claude?.hot?.data; if (kept && kept.other) st = { ...st, ...kept }; window.claude?.hot?.snapshot(() => st);
const sunDir = () => { const e = st.sun * RAD, a = st.sunAz; return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)]; };
const minus = s => String(s).replace("-", "−"), say = t => { $("fail").hidden = false; $("fail").textContent = t; };

let view = null; try { view = makeCloudView(skyC); } catch (e) { console.error(e); } const noView = "This browser's graphics can't follow the light paths (it needs WebGL 2 with 32-bit color). Light paths and Color scale still work."; if (!view) say(noView); else view.onrestore = () => moved();
const flat = makeFlatView(flatC);

/* ----- asking the worker: only the newest question of each kind waits ----- */
let field = null, drops = null, lit = null, worker = null, ident = 0; const waiting = new Map(); let asked = null, scale = { rows: [], key: "" };
const pump = () => { if (asked || !waiting.size) return; const [k, make] = waiting.entries().next().value; waiting.delete(k); const q = make(); if (!q) return pump(); asked = q; q.id = ++ident; q.kind = k; worker.postMessage(q); };
const ask = (kind, make) => { if (!worker) return; waiting.set(kind, make); pump(); };
const airQ = () => ({ haze: st.haze });
const askDrops = () => ask("drops", () => ({ re: st.re })), askField = () => ask("field", () => ({ cloud: st.cloud, base: st.base, time: st.time }));
const askLight = () => ask("light", () => { if (!field) return null; const c = camera(), low = field.y0, high = low + field.ny * field.d; return { re: st.re, air: airQ(), sun: st.sun * RAD, dir: sunDir(), first: !lit, where: { low, high, eye: { h: c.eye[1], reach: c.reach } } }; });
const askScale = () => { const key = [st.re, st.haze, st.base].join(); if (scale.key === key) return; scale = { rows: [], key }; ask("scale", () => ({ re: st.re, air: airQ(), h: st.base + 200, heights: HEIGHTS.map(v => v * RAD) })); };
try {
  worker = new Worker("worker.js"); worker.onerror = e => { say("The light could not be worked out in this browser."); console.error(e.message); };
  worker.onmessage = ({ data: d }) => {
    if (d.kind === "row") { if (asked && d.id === asked.id && !waiting.has("scale")) { scale.rows[d.k] = d.row; if (st.view === "scale") paint(); } return; }
    const q = asked; asked = null; if (d.error) { console.error(d.error); if (d.kind === "field" && q.cloud === "grown") { st.cloud = "round"; sync(); askField(); } }
    if (d.drops) { drops = d.drops; if (view) view.setDrops(drops); resetPaths(); words(); }
    if (d.field) { const first = !field; field = d.field; if (view) view.setField(field); resetPaths(); words(); if (first || d.field.y0 !== (lit && lit.low) || field.y0 + field.ny * field.d !== lit.high) askLight(); }
    if (d.light) { lit = d.light; if (view) view.setLight(lit, q.dir); words(); }
    moved(false); pump(); if (d.kind === "light" && playing) next();
  };
} catch (e) { say("The light could not be worked out in this browser."); }

/* ----- where the eye is ----- */
function camera() {
  if (st.view === "sky") { const f = field, D = 5500, up = f.y0 + f.ny * f.d / 2; return { eye: [-Math.cos(st.cloudAz) * D, 2, -Math.sin(st.cloudAz) * D], yaw: st.yaw, pitch: st.pitch, fov: st.fov * RAD, reach: f.flat ? f.y0 * 1.5 : Math.hypot(D, up) - f.nx * f.d * .3 }; }      // standing on the ground
  const f = field, H = f.ny * f.d, size = f.flat ? 1500 : Math.max(f.nx * f.d, H), top = f.flat ? f.y0 + H / 2 : f.y0 + H * .5, cp = Math.cos(st.pitch), sp = Math.sin(st.pitch), a = [Math.cos(st.yaw) * cp, sp, Math.sin(st.yaw) * cp]; let far = f.flat ? 2600 : 1.5 * size + 1500; if (sp > .001) far = f.flat ? (top - 2) / sp : Math.min(far * 1.6, (top - 2) / sp); else if (f.flat) far = Math.min(6000, 1500 / Math.max(.02, -sp));
  const eye = [-a[0] * far, Math.max(2, top - sp * far), -a[2] * far]; return { eye, yaw: st.yaw, pitch: st.pitch, fov: st.fov * RAD, reach: Math.max(50, f.flat ? Math.abs(f.y0 + (eye[1] > top ? H : 0) - eye[1]) / Math.max(.05, Math.abs(sp)) : far - size * .3) };
}

/* ----- drawing ----- */
let queued = false, steps = 14, last = 0, still = 0, done = false, samples = 0; const paint = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
const moved = (moving = true) => { if (view) view.restart(); done = false; samples = 0; if (moving) still = performance.now(); paint(); };
const gain = () => 2.1 * 2 ** st.expo * Math.max(1e-9, lit.white / NOON) ** .08;
function frame(now) {
  queued = false; const dt = now - last; last = now;
  if (st.view === "scale") { $("ring").hidden = true; flat.scale(scale.rows, HEIGHTS, TAUS, tone, picked); $("prog").style.width = scale.rows.filter(Boolean).length < HEIGHTS.length ? scale.rows.filter(Boolean).length / HEIGHTS.length * 100 + "%" : "0"; return; }
  if (st.view === "paths") { $("ring").hidden = true; $("prog").style.width = "0"; walk(Math.min(dt, 60)); return; }
  if (!view || view.lost || !view.ready) return;
  const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (!w) return; if (skyC.width !== w || skyC.height !== h) { skyC.width = w; skyC.height = h; view.restart(); samples = 0; done = false; }
  const busy = now - still < 260 || playing, k = Math.min(1, Math.sqrt((busy ? Math.min(6e4, st.pixels) : st.pixels) / (w * h))), tw = Math.round(w * k), th = Math.round(h * k), cam = camera();
  if (dt < 200 && view.frames > 2) { if (dt < 20) steps = Math.min(400, steps * 1.12 + .5); else if (dt > 34) steps = Math.max(4, steps * .75); } else if (dt < 6000 && view.frames > 1) steps = Math.max(4, steps * .5);
  view.setThick(hasCloud() ? st.water : 0); if (!done) { view.trace(cam, Math.round(steps), tw, th, 450); if (view.frames % 30 === 4) { samples = view.samples(); $("prog").style.width = Math.min(100, samples / 4) + "%"; if (samples > 400) { done = true; $("prog").style.width = "0"; } words(); } }
  view.show(cam, gain(), true); ring(); if (!done || busy) paint();
}
const project = d => { const b = view.basis({ ...st, fov: st.fov * RAD }), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], z = dot(d, b.ahead), r = cv.getBoundingClientRect(); return { z, x: (dot(d, b.right) / z / b.span[0] + 1) / 2 * r.width, y: (1 - dot(d, b.up) / z / b.span[1]) / 2 * r.height, w: r.width, h: r.height }; };
const toDir = (x, y) => { const b = view.basis({ ...st, fov: st.fov * RAD }), r = cv.getBoundingClientRect(), u = (2 * (x - r.left) / r.width - 1) * b.span[0], v = (1 - 2 * (y - r.top) / r.height) * b.span[1], d = [0, 1, 2].map(i => b.ahead[i] + u * b.right[i] + v * b.up[i]), l = Math.hypot(...d); return d.map(q => q / l); };
function ring() { const p = project(sunDir()), el = $("ring"); el.hidden = !(p.z > 0 && p.x > 0 && p.x < p.w && p.y > 0 && p.y < p.h); if (el.hidden) return; el.style.left = p.x + "px"; el.style.top = p.y + "px"; el.classList.toggle("up", p.y > p.h - 60); el.firstElementChild.textContent = st.sun < -.3 ? "Sun, below the horizon" : "Drag the Sun"; }
const height = v => Math.abs(v).toFixed(1) + "° " + (v < 0 ? "below" : "above") + " the horizon", km = v => v >= 950 ? (v / 1000).toFixed(1) + " km" : Math.round(v / 10) * 10 + " m", num = v => v >= 9950 ? (Math.round(v / 1000) * 1000).toLocaleString("en-US") : Number(v.toPrecision(2)).toLocaleString("en-US");
let tauMax = 0;
function words() {
  if (!field || !drops) return; tauMax = C.deepest(field, drops) * st.water; $("waterout").textContent = st.water.toFixed(st.water < .1 ? 3 : st.water < 1 ? 2 : 1) + "×"; $("depthhint").textContent = `Optical depth ${num(tauMax)} straight down through the thickest part. At 1, a third of the light gets through untouched. At 10, almost none does.`;
  if (drawn()) { $("head").textContent = "Sun " + height(st.sun); $("facts").textContent = !lit ? "" : !hasCloud() ? "Drag the sky to look around" : `Cloud base ${km(st.base)} up` + (done ? ". Picture finished" : samples >= 2 ? `. About ${Math.round(samples)} light paths averaged per pixel` : ""); }
}

/* ----- single light paths ----- */
let running = [], tally = { n: 0, up: 0, straight: 0, bounces: [] }, rnd = C.random(Date.now() & 0xffffff), rest = 0;
function resetPaths() { running = []; tally = { n: 0, up: 0, straight: 0, bounces: [] }; flat.clear(); if (st.view === "paths") paint(); }
function shoot(one) {
  const f = field, s = sunDir2(), dir = s.map(v => -v), H = f.ny * f.d, big = f.flat ? 0 : Math.hypot(f.nx * f.d, H) / 2, mid = [0, f.y0 + H / 2, 0];
  for (let i = 0; i < 40; i++) {
    let p; if (f.flat) p = s[1] > 0 ? [-s[0] / s[1] * -H * .2 + 0, f.y0 + H, 0] : [0, f.y0, 0]; else { const a = (rnd() * 2 - 1) * big, b = (rnd() * 2 - 1) * big; p = [mid[0] + s[0] * big * 1.1 - s[1] * a, mid[1] + s[1] * big * 1.1 + s[0] * a, one ? 0 : b]; }
    const lead = f.flat ? 900 : 0, from = [p[0] + s[0] * lead, p[1] + s[1] * lead, p[2]], hit = f.flat ? true : thickOn(p, dir); if (!hit) continue;
    const r = C.follow(f, drops, p, dir, rnd, { scale: st.water, keep: 6000 }); if (f.flat) r.points.unshift(from); const e = r.points[r.points.length - 1], last2 = r.points.length > 1 ? r.points[r.points.length - 2] : p, reach = big * 3 + 2500; if (Math.hypot(e[0] - last2[0], e[1] - last2[1]) < reach) r.points[r.points.length - 1] = [last2[0] + r.dir[0] * reach, last2[1] + r.dir[1] * reach, 0]; r.one = one; r.at = 0; return r;
  }
  return null;
}
const sunDir2 = () => { const e = st.sun * RAD; return [Math.cos(e), Math.sin(e), 0]; };
const thickOn = (p, d) => { const f = field, st1 = f.d, n = Math.ceil(Math.hypot(f.nx, f.ny, f.nz) * 1.3); for (let i = 0; i < n; i++) if (C.waterAt(f, p[0] + d[0] * i * st1, p[1] + d[1] * i * st1, p[2] + d[2] * i * st1) > 1e-5) return true; return false; };
function count(r) { tally.n++; if (r.out === "top") tally.up++; if (!r.bounces) tally.straight++; tally.bounces.push(r.bounces); }
function walk(dt) {
  if (!field || !drops) return; const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (st.one) { if (!running.length && (rest -= dt) <= 0) { const r = shoot(true); if (r) running.push(r); } for (const r of running) r.at = quiet ? 1e9 : r.at + Math.max(.12, r.points.length / 260) * dt / 16; }
  else { const t = performance.now(); while (performance.now() - t < 7 && tally.n < 4000) { const r = shoot(false); if (!r) break; count(r); if (tally.n <= 700) { r.at = 1e9; running.push(r); } } }
  flat.paths(field, drops, st.water, sunDir2(), st.one ? running : []); for (const r of running) if (r.at >= r.points.length - 1) { flat.keep(field, r); if (st.one) { count(r); rest = 700; } } running = running.filter(r => r.at < r.points.length - 1);
  const b = tally.bounces.slice().sort((a, c) => a - c), pct = v => tally.n ? Math.round(v / tally.n * 100) + "%" : "–"; $("s-up").textContent = pct(tally.up); $("s-down").textContent = pct(tally.n - tally.up); $("s-mid").textContent = b.length ? b[b.length >> 1].toLocaleString("en-US") : "–"; $("s-max").textContent = b.length ? b[b.length - 1].toLocaleString("en-US") : "–";
  $("head").textContent = st.one ? "One light path at a time" : "Many light paths"; $("facts").textContent = st.one && running[0] ? `Bounce ${Math.min(running[0].at | 0, running[0].bounces).toLocaleString("en-US")} of ${running[0].bounces.toLocaleString("en-US")}` : `${tally.n.toLocaleString("en-US")} followed` + (tally.n ? `, ${pct(tally.straight)} went straight through` : ""); if (st.one || tally.n < 4000) paint();
}

/* ----- color scale ----- */
let picked = null;
const lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], PARTS = { top: "Top", base: "Base", sunny: "Face turned to the Sun", shaded: "Behind the cloud, looking to the Sun" };
function tone(rgb, row) { rgb = rgb.map((v, i) => v * C.DAYLIGHT[i]); let c, Y = Math.max(1e-30, lum(rgb)); if (st.tone === "color") c = rgb.map(v => v / Y * .62); else c = rgb.map(v => v / (st.tone === "true" ? NOON : lum(row.white)) * 2.1 * 2 ** st.expo); Y = lum(c); if (st.tone !== "color") c = c.map(v => v + (Y - v) * .2 * Y / (Y + 3)); c = E.fitGamut(c, Y); if (st.tone !== "color") c = c.map(v => 1 - Math.exp(-v)); else { const m = Math.max(...c, 1); c = c.map(v => v / m); } return c.map(v => Math.round(255 * E.gamma(Math.max(0, v)))); }
function pick(c) {
  picked = c; const r = c && scale.rows[c.k]; if (!r) { $("pickrow").hidden = true; paint(); return; } const v = r.rows[c.i][c.part]; $("pickrow").hidden = false; $("pickcolor").style.background = `rgb(${tone(v, r)})`;
  $("picktext").textContent = `${PARTS[c.part]}. Sun ${height(HEIGHTS[c.k])}, optical depth ${TAUS[c.i]}: ${num(lum(v) / lum(r.white) * 100)}% as bright as a white sheet facing the Sun there, ${num(lum(v) / NOON * 100)}% of one at noon.`; paint();
}
$("goto").onclick = () => {
  if (!picked) return; const { part, i, k } = picked, flatOne = part === "top" || part === "base", was = st.cloud, w = C.deepest(flatOne ? C.sheet(st.base, 400, 3e-4) : field, drops); Object.assign(st, { cloud: flatOne ? "sheet" : was === "sheet" ? "grown" : was, sun: HEIGHTS[k], expo: 0, fov: flatOne ? 60 : BASE.fov, water: 1 });
  if (flatOne) { st.water = Math.min(8, Math.max(.01, TAUS[i] / w)); st.pitch = part === "top" ? -1.2 : 1.2; st.yaw = st.sunAz + 2.2; } else { if (was !== "sheet") st.water = Math.min(8, Math.max(.01, TAUS[i] / w)); st.yaw = st.sunAz + (part === "sunny" ? Math.PI - .5 : .06); st.pitch = part === "sunny" ? .06 : Math.max(.1, st.sun * RAD * .8); }
  go("cloud"); askField(); askLight(); };

/* ----- controls ----- */
const press = (box, v) => box.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v));
const toWater = v => 10 ** v, SL = { sun: [v => v, v => v, v => minus(v.toFixed(1)) + "°"], az: [v => ((v * RAD + 9.4248) % 6.2832) - 3.1416, v => v / RAD, v => minus(Math.round(v / RAD)) + "°"], water: [toWater, Math.log10, null], re: [v => v, v => v, v => v.toFixed(v % 1 ? 1 : 0) + " µm"], base: [v => v, v => v, km], haze: [v => v, v => v, v => v.toFixed(2)], time: [v => v, v => v, v => (v / 60).toFixed(1) + " min"], expo: [v => v, v => v, v => (v > 0 ? "+" : "") + minus(v.toFixed(1))] };
function sync() {
  app.dataset.view = st.view; document.querySelectorAll("[data-view-to]").forEach(b => b.setAttribute("aria-pressed", b.dataset.viewTo === st.view)); $("tosky").setAttribute("aria-pressed", st.view === "sky"); $("tocloud").setAttribute("aria-pressed", st.view !== "sky"); $("cloudviews").hidden = st.view === "sky"; $("cloudsec").hidden = !hasCloud(); $("add").textContent = st.added ? "Take the cloud away" : "Add a cloud"; document.querySelectorAll("[data-k]").forEach(e => { const k = e.dataset.k, v = k === "az" ? st.sunAz : st[k], s = SL[k]; e.value = s[1](v); if (s[2]) e.nextElementSibling.textContent = s[2](v); });
  press($("clouds"), st.cloud); press($("tones"), st.tone); press($("many"), st.one ? "one" : "many"); $("timerow").hidden = st.cloud !== "grown"; $("grow").hidden = st.cloud !== "grown"; $("cloudhint").textContent = { grown: "Grown by the moist air engine: warm, damp air rises, cools and turns to droplets.", round: "A made-up lumpy shape with the same water everywhere, for tests.", sheet: "An even layer 400 m thick that never ends." }[st.cloud];
  if (st.view === "scale") { $("head").textContent = "The colors of clouds"; $("facts").textContent = "Sun height down the side. Tap a square."; } words();
}
document.querySelectorAll("[data-k]").forEach(e => e.addEventListener("input", () => { const k = e.dataset.k, v = SL[k][0](+e.value); if (k === "sun" || k === "time") stop(); if (k === "az") st.sunAz = v; else st[k] = v; changed(k); }));
function changed(k) { sync(); if (k === "re") { askDrops(); askLight(); } if (k === "base" || k === "time") askField(); if (["sun", "az", "haze", "base"].includes(k)) askLight(); if (["sun", "water"].includes(k)) resetPaths(); if (st.view === "scale") askScale(); if (k !== "expo") moved(); else paint(); }
$("clouds").addEventListener("click", e => { const v = e.target.dataset.v; if (!v || v === st.cloud) return; stop(); const wasFlat = st.cloud === "sheet"; st.cloud = v; if ((v === "sheet") !== wasFlat) { st.water = v === "sheet" ? .3 : 1; if (v === "sheet" && st.view !== "sky" && Math.abs(st.pitch) < .4) st.pitch = .8; } sync(); askField(); askLight(); });
$("tones").addEventListener("click", e => { const v = e.target.dataset.v; if (v) { st.tone = v; sync(); if (picked) pick(picked); paint(); } }); $("many").addEventListener("click", e => { const v = e.target.dataset.v; if (v) { st.one = v === "one"; sync(); resetPaths(); } }); $("again").onclick = resetPaths;
function look(how, s = {}) { const sunA = st.sunAz; st.look = how; const away = s.away || 2.15; if (how === "below") { st.yaw = sunA + away; st.pitch = .95; } else if (how === "side") { st.yaw = sunA + away; st.pitch = .09; } else if (how === "above") { st.yaw = sunA + away; st.pitch = -.62; } else { st.yaw = sunA + (st.cloud === "sheet" ? 0 : .06); st.pitch = Math.max(.1, st.sun * RAD * (st.cloud === "sheet" ? 1 : .8)); } }
document.querySelectorAll("[data-look]").forEach(b => b.onclick = () => { look(b.dataset.look); st.fov = b.dataset.look === "below" ? 95 : st.cloud === "sheet" ? 60 : BASE.fov; moved(); askLight(); });
$("scenes").innerHTML = Object.keys(SCENES).map(k => `<button class="chip">${k}</button>`).join("");
$("scenes").addEventListener("click", e => { const s = SCENES[e.target.textContent]; if (!s) return; stop(); const { look: how, away, ...o } = s, re = st.re; Object.assign(st, BASE, o); look(how, s); sync(); if (st.re !== re) askDrops(); askField(); askLight(); moved(); });
$("skies").innerHTML = Object.keys(SKIES).map(k => `<button class="chip">${k}</button>`).join("");
$("skies").addEventListener("click", e => { const s = SKIES[e.target.textContent]; if (!s) return; stop(); Object.assign(st, { sun: s.sun, yaw: st.sunAz + s.yaw, pitch: s.pitch * RAD, fov: 90, expo: 0 }); sync(); askLight(); moved(); });
$("add").onclick = () => {
  st.added = !st.added; if (st.added) { let a = st.yaw - st.sunAz; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < .55) a = a < 0 ? -.55 : .55; st.cloudAz = st.sunAz + a; st.yaw = st.sunAz + a * .75; st.pitch = Math.min(.5, Math.max(.2, st.pitch)); }      // in front of you, but beside the Sun
  sync(); askLight(); moved(); };
$("reset").onclick = () => { stop(); const was = st; st = START(); st.pixels = was.pixels; picked = null; $("pickrow").hidden = true; show("sky"); try { history.replaceState(null, "", "#sky"); } catch { } askDrops(); askField(); askLight(); moved(); };
/* plays by asking for the next light or the next cloud only when the last one is done */
let playing = "", timer = 0; const buttons = () => { $("play").textContent = playing === "sun" ? "Pause" : "Play a sunset"; $("grow").textContent = playing === "time" ? "Pause" : "Grow the cloud"; };
function stop() { if (!playing) return; playing = ""; clearTimeout(timer); buttons(); still = performance.now(); paint(); }
function next() { clearTimeout(timer); timer = setTimeout(() => { if (playing === "sun") { st.sun = Math.round((st.sun - .12 - Math.abs(st.sun) * .035) * 100) / 100; if (st.sun <= -3) { st.sun = -3; sync(); askLight(); return stop(); } sync(); askLight(); } else if (playing === "time") { st.time += 10; if (st.time >= 900) { st.time = 900; stop(); } sync(); askField(); askLight(); } }, 150); }
$("play").onclick = () => { if (playing === "sun") return stop(); if (st.sun <= -2.9) st.sun = 30; playing = "sun"; buttons(); next(); paint(); }; $("grow").onclick = () => { if (playing === "time") return stop(); if (st.time >= 890) st.time = 240; playing = "time"; buttons(); next(); paint(); };

/* ----- views ----- */
function show(v) {
  const to = ["sky", "cloud", "paths", "scale"].includes(v) ? v : "sky", swap = (to === "sky") !== (st.view === "sky"); if (swap) { const { yaw, pitch, fov, expo } = st; Object.assign(st, st.other); st.other = { yaw, pitch, fov, expo }; } st.view = to;
  if (swap || !drawn()) stop(); $("fail").hidden = !!view || !drawn(); $("prog").style.width = "0"; sync(); if (st.view === "scale") askScale(); if (st.view === "paths") resetPaths(); if (swap) askLight(); if (drawn()) moved(); else paint();
}
const go = v => { show(v); try { history.replaceState(null, "", "#" + st.view); } catch { } }; document.querySelectorAll("[data-view-to]").forEach(b => b.onclick = () => go(b.dataset.viewTo)); $("tosky").onclick = () => go("sky"); $("tocloud").onclick = () => { if (st.view === "sky") go("cloud"); }; addEventListener("hashchange", () => show(location.hash.slice(1)));

/* ----- pointer: drag the Sun, go round the cloud, pinch ----- */
const pts = new Map(); let mode = "", from = null, pinch = 0, later = 0;
const zoom = f => { st.fov = Math.min(110, Math.max(6, 2 * Math.atan(Math.tan(st.fov * RAD / 2) * f) / RAD)); moved(); }, settle = () => { clearTimeout(later); later = setTimeout(askLight, 200); };
const turn = (a, b) => { if (st.view === "sky") { st.yaw += a; st.pitch = Math.min(1.5, Math.max(-.6, st.pitch + b)); moved(); return; } st.yaw += a; st.pitch = Math.min(1.5, Math.max(-1.5, st.pitch + b)); if (st.cloud === "sheet" && Math.abs(st.pitch) < .12) st.pitch = b > 0 ? .12 : b < 0 ? -.12 : st.pitch; moved(); settle(); };
skyC.addEventListener("pointerdown", e => { if (!view || !field) return; skyC.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { mode = "pinch"; const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); return; } const r = cv.getBoundingClientRect(), p = project(sunDir()); mode = p.z > 0 && Math.hypot(e.clientX - r.left - p.x, e.clientY - r.top - p.y) < 34 ? "sun" : "look"; from = [e.clientX, e.clientY]; cv.classList.add("drag"); if (mode === "sun") stop(); });
skyC.addEventListener("pointermove", e => {
  if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (mode === "pinch" && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 5) zoom(pinch / d); pinch = d; return; }
  if (mode === "sun") { const d = toDir(e.clientX, e.clientY); st.sun = Math.round(Math.min(90, Math.max(-4, Math.asin(d[1]) / RAD)) * 10) / 10; if (Math.hypot(d[0], d[2]) > .02) st.sunAz = Math.atan2(d[2], d[0]); changed("sun"); return; }
  if (mode === "look") { const s = (st.view === "sky" ? st.fov * RAD : 3) / Math.max(cv.clientWidth, cv.clientHeight); turn(-(e.clientX - from[0]) * s, (e.clientY - from[1]) * s); from = [e.clientX, e.clientY]; }
});
const up = e => { pts.delete(e.pointerId); mode = ""; cv.classList.remove("drag"); }; for (const n of ["pointerup", "pointercancel"]) skyC.addEventListener(n, up);
skyC.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .002)); }, { passive: false });
skyC.addEventListener("keydown", e => { const s = 6 * RAD, k = { ArrowLeft: () => turn(-s, 0), ArrowRight: () => turn(s, 0), ArrowUp: () => turn(0, s), ArrowDown: () => turn(0, -s), "+": () => zoom(.9), "=": () => zoom(.9), "-": () => zoom(1.1) }[e.key]; if (k) { e.preventDefault(); k(); } });
flatC.addEventListener("pointerdown", e => { if (st.view !== "scale") return; const r = cv.getBoundingClientRect(); pick(flat.cell(e.clientX - r.left, e.clientY - r.top)); });
flatC.addEventListener("keydown", e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || st.view !== "scale") return; e.preventDefault(); const all = Object.keys(PARTS), c = picked || { part: "top", i: 0, k: 0 }; let i = c.i + d[0], n = all.indexOf(c.part); if (i > 10 && n < 3) { i = 0; n++; } else if (i < 0 && n > 0) { i = 10; n--; } pick({ part: all[n], i: Math.min(10, Math.max(0, i)), k: Math.min(15, Math.max(0, c.k + d[1])) }); });

new ResizeObserver(() => { if (st.view === "paths") resetPaths(); moved(); }).observe(cv);
window.cloudSim = { get state() { return st; }, set(o) { Object.assign(st, o); sync(); askDrops(); askField(); askLight(); moved(); }, view, get samples() { return samples; }, get idle() { return !asked && !waiting.size; }, get field() { return field; }, get drops() { return drops; }, get tally() { return tally; }, get scale() { return scale; }, camera };
show(location.hash.slice(1) || st.view); askDrops(); askField(); askLight();
}
