/* Runs the mountain engine off the page's main thread. One frame goes out, and the next step waits until it was drawn. */
importScripts('mountain.js');
const STEP = 10000; let m = null, on = false, until = 0, waiting = false, timer = 0, id = 0;
function post() { const f = m.frame(); waiting = true; f.id = id; f.done = m.year >= until; postMessage({ frame: f }, [f.z, f.ice, f.lake, f.cut, f.flow, f.rain, f.way].map(a => a.buffer)); }
function go() { timer = 0; if (!on || waiting || !m) return;
  if (m.year >= until) { on = false; postMessage({ stopped: true }); return; }
  const t = performance.now(); do m.step(STEP); while (performance.now() - t < 25 && m.year < until && m.year % 50000);   // fast ranges take a few steps a frame, but never skip a slider mark
  post(); }
const next = () => { if (!timer) timer = setTimeout(go, 0); };
onmessage = e => { const d = e.data;
  if (d.make) { id = d.id; m = new Mountain(d.make); waiting = false; post(); }
  if (d.set && m) m.set(d.set);
  if (d.until) until = d.until;
  if (d.on !== undefined) on = d.on;
  if (d.drawn === id) waiting = false;
  if (d.save) postMessage({ saved: m.save() });
  next(); };
