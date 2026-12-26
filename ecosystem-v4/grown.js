/* grown.js: a land of Terrain Engine V1 that goes on aging, for the page and for history.js. No page code.
     const r = new Grown({ causes, Terrain, Handoff, Router });            // from its causes: a bare start that r.age() grows
     const r = new Grown({ causes, state, Terrain, Handoff, Router });     // as it was saved (terrain.state(true))
     r.age(1); r.set({ warmer: 3, rain: 0.5, push: 1 }); r.land(); r.year
   One age step is STEP years. warmer: C added, rain: times the map's own, push: times its own uplift or plate speed. */
(function (root) {
'use strict';
const STEP = 10000, N = 130, USUAL = { collide: 256000, stretch: 128000 };
class Grown {
  constructor(o) { Object.assign(this, { Terrain: o.Terrain, Handoff: o.Handoff, Router: o.Router, causes: o.causes }); const p = Object.assign({}, o.causes, { n: N, width: (N - 1) * o.causes.cell }); if (USUAL[p.lift]) p.speed *= p.width / USUAL[p.lift];
    this.t = o.state ? o.Terrain.open(o.state) : new o.Terrain(p); this.own = Object.assign({}, this.t.p); }
  get year() { return this.t.year; }
  age(steps) { this.t.run({ years: steps * STEP }); return this; }
  set({ warmer = 0, rain = 1, push = 1 }) { const { own } = this; this.t.set({ warmer: own.warmer + warmer, rain: own.rain * rain, speed: own.speed * push, uplift: own.uplift * push }); this.t.look(); return this; }
  land() { return this.Handoff.terrain(this.t, { Router: this.Router }); }
}
Object.assign(Grown, { STEP, N, USUAL });
if (typeof module !== 'undefined' && module.exports) module.exports = Grown; else root.Grown = Grown;
})(typeof self !== 'undefined' ? self : this);
