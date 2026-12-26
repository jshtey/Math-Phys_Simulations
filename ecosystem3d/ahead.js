/* Fast forward, in a background thread, so that the page stays smooth. With m.jump it goes there in one step (jump.js). Otherwise it runs the same daily steps as the page.
   The page sends the world as it is. This sends back a short report a few times a second, and the finished world at the end or on Stop. */
'use strict';
importScripts('world.js', 'danger.js', 'plants.js', 'disasters.js', 'stuff.js', 'people.js', 'beast.js', 'nature.js', 'land.js', 'waterair.js', 'jump.js', 'animals.js', 'presets.js', 'story.js', 'book.js');
let w, left = 0, gap = 5, recs = [], asked = 0, stop = false;
const pipe = new MessageChannel(); pipe.port1.onmessage = work;         // lets a Stop message in between slices, without a timer's delay
function work() {
  const t0 = performance.now();
  while (left > 0 && !stop && performance.now() - t0 < 40) {
    w.step(); left--;
    if (w.day % gap === 0) { const n = {}; for (const s of w.species) if (s.n) n[s.id] = s.n; recs.push({ day: w.day, n, p: w.pools(), people: w.people.list.length }); }
  }
  const over = left <= 0 || stop;
  if (over || performance.now() - asked > 120) { asked = performance.now(); postMessage({ left, day: w.day, n: w.n, people: w.people.list.length, recs, world: over ? w.save() : null }); recs = []; }
  if (!over) pipe.port2.postMessage(0);
}
onmessage = e => {
  const m = e.data;
  if (m.stop) { stop = true; return; }
  postMessage({ ready: true });
  w = Eco.World(m.opt); EcoPlants.add(w); EcoDisasters.add(w); EcoStuff.add(w); EcoPeople.add(w, { cap: m.people }); EcoBeast.add(w); EcoNature.add(w); EcoLand.add(w); EcoWater.add(w); EcoPresets.add(w); EcoStory.add(w); EcoBook.add(w); w.load(m.world);
  if (m.jump) { EcoJump.leap(w, m.days); postMessage({ left: 0, day: w.day, n: w.n, people: w.people.list.length, recs: [], world: w.save() }); return; }
  left = m.days; gap = m.gap; stop = false; work();
};
