/* Runs the growth code away from the page, so that the page never stops. Messages in: { do, id, ... }. */
'use strict';
importScripts('genome.js', 'physics.js', 'random.js', 'grow.js', 'form.js', 'stand.js', 'species.js');
const Gen = self.TreeGenome, Grow = self.TreeGrow, Form = self.TreeForm, P = self.TreePhysics;
let now = 0, stand = null, run = false, pace = 0;
const wait = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
function facts(t) {
  const s = t.site, g = s.world.gravity, load = t.alive ? t.buckling(g, 24) : 0; let pull = 0; if (t.psi) for (const v of t.psi) if (v < pull) pull = v; let strain = 0; for (let i = 0; i < t.n; i++) if (t.strain[i] > strain) strain = t.strain[i];
  return { alive: t.alive, why: t.why, age: t.age, height: t.height || 0, wide: 2 * across(t), leaves: t.leaves || 0, kg: t.mass(), net: t.net || 0, gain: t.log.gain, burn: t.log.burn, drink: (t.used || 0) / 365, thirst: t.asked ? 1 - t.used / t.asked : 0, spare: load > 0 ? Math.pow(load, -1 / 3) : 99, pull, push: t.push || 0, gust: s.gust || 0, strain, tips: t.tips.length, pieces: t.n, full: t.full, broke: t.fell.length, trunk: 2 * t.radius(), axes: t.book.length };
}
const forms = t => { const s = Form.shapes(t), h = Form.halle(t); return { words: Form.WORDS.filter(w => s[w] >= 0.5), halle: h.model, note: h.model && Form.MODELS[h.model][0] }; };
async function grow(m) {
  const mine = ++now, s = new Grow.Site({ world: m.world, seed: m.seed, trees: [{ genes: m.genes, seed: m.seed, cap: m.cap }] }), t = s.trees[0]; t.site = s;
  for (let y = 0; y < m.years && t.alive; y++) { s.year(); if (mine !== now) return; const pic = Grow.picture(t); postMessage({ id: m.id, year: y + 1, pic, facts: facts(t) }, [pic.buffer]); if (y % 2) await wait(); if (mine !== now) return; }
  postMessage({ id: m.id, end: true, facts: Object.assign(facts(t), t.alive && t.n > 3 ? { real: self.TreeSpecies.measure(t) } : null), forms: t.n > 3 && (t.alive || t.why === 'flowered once and died') ? forms(t) : null });
}
const across = t => { let w = 0; for (let i = 0; i < t.n; i++) w = Math.max(w, Math.hypot(t.x[i], t.y[i]) + t.flat[i] / 2); return w; };      // half the width, green blades included
function thumb(m) { const t = Grow.growTree(m.genes, { world: m.world, seed: m.seed, years: m.years, cap: m.cap, fine: 18 }), pic = Grow.picture(t); postMessage({ id: m.id, pic, alive: t.alive, why: t.why, age: t.age, height: t.height || 0, wide: t.wide || 0 }, [pic.buffer]); }
/* Tries random genomes until one lives, and says how many did not. */
function find(m) { const r = self.TreeRandom.Random(m.seed); let died = 0; for (;;) { const g = Gen.random(r), t = Grow.growTree(g, { world: m.world, seed: m.seed, years: m.years, cap: 500, fine: 16 }); let good = t.alive && t.height > 1.2 && t.leaves > 0.5; if (good && m.sure) good = Grow.growTree(g, { world: m.world, seed: m.seed, years: m.sure, cap: m.cap }).alive;      // once more, just as the page will grow it
    if (good || died > 250) { postMessage({ id: m.id, genes: g, died }); return; } died++; } }
function show() { const S = stand.site, list = S.trees.map(t => { const pic = Grow.picture(t); return { pic, at: t.at, id: t.id, gen: t.gen, age: t.age, height: t.height || 0, seeds: t.seedsYear, genes: t.genes, seed: t.seed }; }); postMessage({ stand: true, year: stand.t, size: stand.size, list, history: stand.history.slice(-1)[0], deaths: stand.deaths, water: S.water, gust: S.gust }, list.map(l => l.pic.buffer)); }
async function live() { if (run === 2) return; run = 2; let last = 0; while (run && stand) { stand.year(); const t = performance.now(); if (t - last > pace) { show(); last = t; } await wait(); if (run === 2 && stand.hold) { stand.hold = false; run = false; } } run = false; }
onmessage = e => { const m = e.data; if (m.do === 'grow') grow(m); else if (m.do === 'stop') now++; else if (m.do === 'thumb') thumb(m); else if (m.do === 'find') find(m);
  else if (m.do === 'stand') { stand = new self.TreeStand.Stand(m); pace = m.pace || 350; show(); if (!run) live(); } else if (m.do === 'hold') { if (stand && run) stand.hold = true; } else if (m.do === 'on') { if (stand) { stand.hold = false; if (!run) live(); } } else if (m.do === 'world') { if (stand) stand.setWorld(m.world); } else if (m.do === 'end') { stand = null; run = false; } };
