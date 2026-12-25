/* Runs a drop and talks to the page by messages. The same code runs in a worker, or in the page itself when a worker can't start. */
(function (root) {
  'use strict';
  const { World } = root.CellWorld, G = root.CellGenome, Lab = root.CellLab;
  root.CellHost = function (post, slice) {
    let w = null, speed = 0, picked = 0, goal = null, timer = null, known = new Set(), owed = 0, last = 0, lastFrame = 0, lastTree = 0, rate = 0, mark = [0, 0], hist = [], every = 144, sentKind = 0;
    const now = () => performance.now();
    function start(o) {
      w = World(o); known = new Set(); goal = null; hist = o.history || []; every = o.every || 144; picked = 0; owed = 0; mark = [now(), w.step];
      if (!hist.length) look();
      post({ m: 'new', o: Object.assign({}, w.o, { from: null }), geo: { R: w.geo.R, W: w.geo.W, Hn: w.geo.Hn, h: w.geo.h }, hist: hist.slice() }); frame(true);
    }
    // One look at the numbers every so many steps. When there are too many, every second one goes.
    function look() { const s = w.count(); if (w.labs.length) s.lab = counts(); hist.push(s); if (hist.length > 700) { hist = hist.filter((_, i) => i % 2 === 0); every *= 2; post({ m: 'thin', hist: hist.slice() }); } else post({ m: 'look', s }); return s; }
    // Seen from above: the mean over the height of the drop
    function above(f) { const g = w.geo, W = g.W, out = new Float32Array(W * W); for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) { let s = 0; for (let y = 0; y < g.Hn; y++) s += f[g.at(x, y, z)]; out[z * W + x] = s / g.Hn; } return out; }
    const labOf = i => w.kinds.get(w.types.get(w.c.g[i]).kind).lab || 0;
    function counts() { const n = w.labs.map(() => 0); for (const i of w.list) { const l = labOf(i); if (l) n[l - 1]++; } return n; }
    // How each design from the lab is doing, its changed descendants counted in
    function labs() {
      const out = w.labs.map(l => ({ id: l.id, name: l.name, genes: l.genes, kind: l.kind, t: l.t, start: l.n, n: 0, same: 0, gen: 0, muts: 0, inc: [0, 0, 0, 0], stuck: 0 }));
      for (const i of w.list) { const l = labOf(i); if (!l) continue; const o = out[l - 1], t = w.types.get(w.c.g[i]); o.n++; o.gen += w.c.gen[i]; o.muts += t.muts; if (!t.muts) o.same++; if (w.c.nbN[i]) o.stuck++; for (let j = 0; j < 4; j++) o.inc[j] += w.c.inc[i * 4 + j]; }
      for (const o of out) if (o.n) { o.gen /= o.n; o.muts /= o.n; } return out;
    }
    function price(genes) { const u = w.around(), at = Object.assign(u, { V: 4 / 3 * Math.PI * 27, store: 0.3, signal: 0 }); post({ m: 'price', b: Lab.budget(genes, at, w.phys), faults: Lab.faults(genes, w.o.eat) }); }
    function frame(full) {
      if (!w) return; const L = w.list, c = w.c, n = L.length, a = new Float32Array(n * 10), ids = new Float64Array(n), looks = [], at = new Map(); let bonds = [];
      for (let k = 0; k < n; k++) {
        const i = L[k], q = k * 10, u = i * 4, t = w.types.get(c.g[i]); at.set(i, k); ids[k] = c.id[i]; a[q] = c.x[i]; a[q + 1] = c.z[i]; a[q + 7] = c.y[i]; a[q + 8] = c.p[i]; a[q + 9] = c.q[i]; a[q + 2] = c.r[i]; a[q + 3] = c.g[i]; a[q + 4] = t.kind;
        const s = c.inc[u] + c.inc[u + 1] + c.inc[u + 2] + c.inc[u + 3]; let b = -1; if (s > 0) { b = 0; for (let j = 1; j < 4; j++) if (c.inc[u + j] > c.inc[u + b]) b = j; } a[q + 5] = b; a[q + 6] = c.R[i] / (c.R[i] + 0.25 * c.B[i]);
        if (!known.has(t.id)) { known.add(t.id); looks.push([t.id, Array.from(t.genes)]); }
      }
      for (const i of L) for (let k = 0; k < c.nbN[i]; k++) { const j = c.nb[i * 6 + k]; if (j > i && at.has(j)) bonds.push(at.get(i), at.get(j)); }
      if (known.size > 6000) known = new Set([...w.types.keys()].filter(k => known.has(k)));
      const msg = { m: 'frame', a, ids, looks, bonds: Int32Array.from(bonds), t: w.t, step: w.step, n, rate, speed, full: w.full, deaths: w.deaths, goal: goal && { from: goal.from, to: goal.to, gen: goal.gen } };
      const T = now(); if (full || T - lastTree > 900) {
        lastTree = T; msg.dead = above(w.dead.c); msg.kinds = tree(); msg.labs = labs();
      }
      if (w.labs.length) msg.lab = Uint16Array.from(L, labOf);
      if (picked) msg.pick = detail();
      post(msg, [a.buffer, ids.buffer, msg.bonds.buffer]); lastFrame = T;
    }
    function tree() {
      const inc = new Map(), stuck = new Map(); for (const i of w.list) { const k = w.types.get(w.c.g[i]).kind; let v = inc.get(k); if (!v) inc.set(k, v = [0, 0, 0, 0]); for (let j = 0; j < 4; j++) v[j] += w.c.inc[i * 4 + j]; if (w.c.nbN[i]) stuck.set(k, (stuck.get(k) || 0) + 1); }
      return [...w.kinds.values()].filter(k => k.peak >= 30 || k.kids || k.n >= 5 || k.root).map(k => ({ id: k.id, parent: k.parent, mask: k.mask, genes: k.genes, born: k.born, end: k.end, n: k.n, peak: k.peak, lab: k.lab || 0, root: !!k.root, inc: inc.get(k.id) || null, stuck: stuck.get(k.id) || 0 }));
    }
    function detail() {
      const c = w.c, i = w.list.find(k => c.id[k] === picked); if (i === undefined) { picked = 0; return { gone: true }; }
      const t = w.types.get(c.g[i]), b = w.bodyOf(i);
      return { id: picked, type: t.id, kind: t.kind, lab: labOf(i), same: t.n, genes: Array.from(t.genes), age: w.t - c.born[i], gen: c.gen[i], r: c.r[i], v: c.v[i], y: c.y[i], p: c.p[i], q: c.q[i], store: c.R[i] / c.B[i], inc: Array.from(c.inc.subarray(i * 4, i * 4 + 4)), phi: Array.from(c.phi.subarray(i * G.NA, i * G.NA + G.NA)), body: b.length, split: b.length > 1 ? w.division(b) : 0 };
    }
    function loop() {
      timer = null; if (!w || (!speed && !goal)) return;
      const t0 = now(), max = goal ? Infinity : speed; if (max !== Infinity) { owed = Math.min(owed + (t0 - last) / 1000 * max, max * 0.25 + 1); } last = t0;
      const room = slice || 28; let did = 0;
      while (now() - t0 < room && (max === Infinity || owed >= 1)) {
        if (!w.pop) break; w.tick(); did++; owed--;
        if (w.step % every === 0) { const s = look(); if (goal) { goal.gen = s.gen; if (s.gen >= goal.to) { goal = null; speed = 0; post({ m: 'there' }); break; } } }
      }
      const T = now(); if (T - mark[0] > 700) { rate = (w.step - mark[1]) / (T - mark[0]) * 1000; mark = [T, w.step]; }
      if (!w.pop) { frame(true); post({ m: 'empty', t: w.t }); speed = 0; goal = null; return; }
      if (did && T - lastFrame > (goal ? 120 : max === Infinity ? 60 : 0) || !speed) frame();
      if (speed || goal) timer = setTimeout(loop, max === Infinity || goal ? 0 : Math.max(1, Math.min(60, (1 - owed) / max * 1000)));
    }
    const go = () => { last = now(); mark = [last, w.step]; if (!timer) timer = setTimeout(loop, 0); };
    return function (d) {
      if (d.m === 'start') { start(d.o); if (speed) go(); }
      else if (d.m === 'speed') { speed = d.v === 'max' ? Infinity : d.v; if (!speed) goal = null; if (w) { if (speed) go(); else frame(true); } }
      else if (d.m === 'set') { if (w) { w.set(d.v); } }
      else if (d.m === 'pick') { picked = d.id; frame(); }
      else if (d.m === 'price') { if (w) price(d.genes); }
      else if (d.m === 'release') { if (!w) return; const base = d.how.name; for (let k = 2; w.labs.some(l => l.name === d.how.name); k++) d.how.name = base.slice(0, 21) + ' ' + k; const l = w.release(d.genes, d.many, d.how); post({ m: 'released', lab: l && l.id, n: l ? l.n : 0, name: l && l.name }); if (l) hist.length && look(); frame(true); if (speed) go(); }
      else if (d.m === 'jump') { const g = w.count().gen; goal = { from: g, to: g + d.gens, gen: g }; go(); }
    };
  };
})(typeof self !== 'undefined' ? self : globalThis);
