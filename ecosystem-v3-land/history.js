/* history.js: life and land together, over ten thousands to millions of years. No page code.

     const t = new History(region, map);
     if (t.step() && t.learn(answers)) ...        // step() is one small piece of work, true when a lived year is over. Then learn() wants Evolve.slopes of every map.jobs. It is true when 10,000 years are over

   One round is one step of the land, 10,000 years: the land changes, the life on it is carried over to its new shape (LifeMap.setLand), then LIVED years are lived day by day on it.
   Selection, mixing and drift that those years showed go on for all 10,000 years: each lived year stands for 1,000.
   SIMPLIFIED  Weather and herds between the lived years are taken to be like them. Places are 1.2 km wide here (400 m in normal time), and the change is tested in tests/map.js.
   Checked before (Dec 25): four lived years gave wrong body sizes, ten did not. */
(function (root) {
'use strict';
const LIVED = 10, WIDE = 12, FINE = 4, LOOK = 12;
class History {
  constructor(region, map) { this.region = region; this.map = map; this.left = 0; this.usual = Object.assign({}, map.o); }
  begin() { const { map, region } = this, S = region.constructor.STEP || 10000; region.age(1); map.setLand(region.land(), { block: WIDE, gap: S }); map.o.pace = S / LIVED; map.o.look = LOOK; this.left = LIVED; }
  step(n = 8) { const { map } = this; if (!this.left) { this.begin(); return false; } for (let k = 0; k < n; k++) if (map.step()) return true; return false; }
  learn(answers) { this.map.learn(answers); return --this.left === 0; }
  // Back to normal time and small places
  end() { const { map } = this; map.o.pace = 1; map.o.look = this.usual.look; map.setLand(this.region.land(), { block: FINE, gap: 0 }); this.left = 0; return map; }
}
Object.assign(History, { LIVED, WIDE, FINE, LOOK });
if (typeof module !== 'undefined' && module.exports) module.exports = History; else root.History = History;
})(typeof self !== 'undefined' ? self : this);
