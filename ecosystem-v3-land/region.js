/* region.js: a 25 km region on 100 m cells, grown by the engine's own laws from the first year. No refining of a coarser map.
     const r = new Region({ seed: 3, cause: 'stretch', Mountain }); r.age(1); r.land()
   One step is STEP years, always: a change of step gives the land a jolt.
   SPEED. The engine's usual plate speeds belong to maps 128 to 256 km wide. What thickens or thins the crust is speed over width, so here the same
   speeds are divided by how much narrower the region is. pace 1 is the engine's usual rate. */
(function (root) {
'use strict';
const STEP = 10000, N = 252, CELL = 100, USUAL = { collide: 8 / 256, stretch: 1 / 128 };        // mm a year for each km of map, from mountain.js
class Region {
  constructor(o) { o = Object.assign({ seed: 1, cause: 'stretch', pace: 1, rain: 1.5, temp: 12, windFrom: 270, hardness: 1 }, o); this.Handoff = o.Handoff; this.pace = o.pace; this.m = new o.Mountain({ n: o.n || N, cell: CELL, seed: o.seed, cause: o.cause, speed: this.speed(o.cause, o.pace, o.n || N), rain: o.rain, temp: o.temp, windFrom: o.windFrom, hardness: o.hardness }); }
  speed(cause, pace, n) { return USUAL[cause] * (n * CELL / 1000) * pace; }
  set(p) { if (p.pace !== undefined) { this.pace = p.pace; p = Object.assign({}, p, { speed: this.speed(this.m.cause, p.pace, this.m.n) }); } this.m.set(p); return this; }
  get year() { return this.m.year; }
  age(steps) { for (let k = 0; k < steps; k++) this.m.step(STEP); return this; }
  land() { return this.Handoff.land(this.m); }
}
Object.assign(Region, { STEP, N, CELL, USUAL });
if (typeof module !== 'undefined' && module.exports) module.exports = Region; else root.Region = Region;
})(typeof self !== 'undefined' ? self : this);
