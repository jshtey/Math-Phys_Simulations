/* A stand of trees that compete for light and water, set seed and change, year after year. Needs genome.js, grow.js and random.js.
     const s = new Stand({ genes: [g1, g2], world, seed });   for (;;) s.year();   s.site.trees, s.history
   Selection is not written anywhere: a tree leaves young ones if it lives and has carbon to spare for seeds, and its seeds must meet a free place. */
(function (root, make) { if (typeof module !== 'undefined' && module.exports) module.exports = make(require('./genome.js'), require('./grow.js'), require('./random.js')); else root.TreeStand = make(root.TreeGenome, root.TreeGrow, root.TreeRandom); })(typeof self !== 'undefined' ? self : globalThis, function (Gen, Grow, Rnd) {
  'use strict';
  const FALL = 1.5, BREEZE = 3, CHANCE = 0.02, STRAY = 0.01;          // seeds fall at 1.5 m/s in a 3 m/s breeze (typical of winged seeds, CHOSEN); each year 2% of trees die by chance (forests: about 1 to 2% a year); 1 in 100 seedlings has random genes
  class Stand {
    constructor(o = {}) {
      this.rnd = Rnd.Random((o.seed ?? 1) + 31337); this.size = o.size || 24; this.count = o.count || 30; this.cap = o.cap || 320; this.change = o.change ?? 1; this.mix = o.mix ?? 0.3; this.t = 0; this.history = []; this.born = 0; this.deaths = {};
      const start = o.genes && o.genes.length ? o.genes : null, k = Math.ceil(Math.sqrt(this.count)); this.places = Array.from({ length: this.count }, (_, i) => [(i % k + 0.5 + 0.6 * (this.rnd() - 0.5)) * this.size / k, (Math.floor(i / k) + 0.5 + 0.6 * (this.rnd() - 0.5)) * this.size / Math.ceil(this.count / k)]);
      this.site = new Grow.Site({ size: this.size, world: o.world, cap: this.cap, seed: o.seed ?? 1, trees: [] }); this.start = start; this.site.trees = this.places.map((_, i) => this.sprout(i, start ? start[i % start.length] : Gen.random(this.rnd), 0));
    }
    sprout(i, genes, gen) { const t = new Grow.Tree({ genes, seed: Math.floor(this.rnd() * 1e9), at: this.places[i], cap: this.cap }); t.gen = gen; t.id = ++this.born; return t; }
    setWorld(w) { Object.assign(this.site.world, w); this.site.tune(); }
    gap(a, b) { let x = Math.abs(a[0] - b[0]), y = Math.abs(a[1] - b[1]); x = Math.min(x, this.size - x); y = Math.min(y, this.size - y); return Math.hypot(x, y); }
    pick(list, w) { let s = 0; for (const v of w) s += v; if (!(s > 0)) return null; let u = this.rnd() * s; for (let i = 0; i < list.length; i++) if ((u -= w[i]) <= 0) return list[i]; return list[list.length - 1]; }
    year() {
      const S = this.site; S.year(); this.t++; for (const t of S.trees) if (t.alive && this.rnd() < CHANCE) t.die('chance');
      const mothers = S.trees.filter(t => t.alive && t.age > 2 && t.seedsYear > 0);
      S.trees = S.trees.map((t, i) => {
        if (t.alive) return t; this.deaths[t.why] = (this.deaths[t.why] || 0) + 1; const near = m => { const far = 1 + BREEZE * m.height / FALL, d = this.gap(m.at, this.places[i]); return m.seedsYear * Math.exp(-d / far) / (far * far); };
        const m = this.pick(mothers, mothers.map(near)); if (!m || this.rnd() < STRAY) return this.sprout(i, this.start && this.rnd() < 0.5 ? Gen.mutate(this.start[Math.floor(this.rnd() * this.start.length)], this.rnd, 2).genes : Gen.random(this.rnd), 0);
        let g = m.genes; if (this.rnd() < this.mix) { const f = this.pick(mothers, mothers.map(q => q === m ? 0 : Math.exp(-this.gap(q.at, m.at) / 8))); if (f) g = Gen.cross(g, f.genes, this.rnd); } return this.sprout(i, Gen.mutate(g, this.rnd, this.change).genes, m.gen + 1);
      });
      const T = S.trees.filter(t => t.age > 0 && t.alive), n = T.length || 1, hs = T.map(t => t.height || 0).sort((a, b) => b - a); this.history.push({ year: this.t, tall: hs[0] || 0, height: hs.slice(0, Math.ceil(hs.length / 3)).reduce((a, b) => a + b, 0) / Math.max(1, Math.ceil(hs.length / 3)), leaves: T.reduce((a, t) => a + (t.leaves || 0), 0) / this.size ** 2, gen: T.reduce((a, t) => a + t.gen, 0) / n, seeds: T.reduce((a, t) => a + t.seedsYear, 0), spread: this.t % 5 && this.history.length ? this.history[this.history.length - 1].spread : this.spread(T), genes: T.reduce((a, t) => a + Gen.count(t.genes), 0) / n });
      return this;
    }
    spread(T) { let s = 0, n = 0; for (let k = 0; k < 24 && T.length > 1; k++) { const a = T[Math.floor(this.rnd() * T.length)], b = T[Math.floor(this.rnd() * T.length)]; if (a !== b) { s += Gen.distance(a.genes, b.genes); n++; } } return n ? s / n : 0; }
  }
  return { Stand };
});
