/* compass.js: a small compass that turns with the view. Page code only, no physics.
     const c = new Compass(button, { heading, face });
       heading()   which way the view looks, in radians clockwise from north
       face(turn)  add this much to the heading, radians. A press calls it over a few frames until the view faces north
     c.set(windFrom)   where the wind comes from, degrees clockwise from north, as in mountain.js. The blue arrow sits on that side and points the way the wind blows
     c.draw()          after the view has turned
   North is the map's own: row 0 of the terrain is the north edge and columns run east. */
'use strict';
class Compass {
  static NAMES = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  static SHORT = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  static at(deg) { return Math.round((deg % 360 + 360) % 360 / 45) % 8; }
  constructor(el, o) {
    this.el = el; this.o = o; this.wind = null; this.run = 0; el.type = 'button';
    el.innerHTML = '<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="33" fill="#161b2ce6" stroke="#5b6a94" stroke-width="2"/><g class="ring"><path d="M33 0H27M0 33V27M-33 0H-27" stroke="#aeb7cf" stroke-width="3"/><path d="M0 -11L6 2H-6Z" fill="#ff6b5e"/><path d="M0 15L6 2H-6Z" fill="#8d97b3"/></g><text class="n" text-anchor="middle">N</text><g class="wind"><path d="M0 -34L-8 -48H8Z" fill="#6fb4ff" stroke="#0b0e18" stroke-width="1.5"/></g></svg><span></span>';
    [this.ring, this.windy] = el.querySelectorAll('g'); this.n = el.querySelector('text'); this.word = el.querySelector('span'); el.addEventListener('click', () => this.north());
  }
  set(from) { if (from !== this.wind) { this.wind = from; this.last = null; this.word.textContent = Compass.SHORT[Compass.at(from)] + ' wind'; this.draw(); } }
  draw() {
    const h = this.o.heading(), key = Math.round(h * 500); if (key === this.last) return; this.last = key; const d = -h * 180 / Math.PI;
    this.ring.setAttribute('transform', `rotate(${d.toFixed(1)})`); this.windy.setAttribute('transform', `rotate(${(d + (this.wind || 0)).toFixed(1)})`);
    this.n.setAttribute('x', (-Math.sin(h) * 21).toFixed(1)); this.n.setAttribute('y', (-Math.cos(h) * 21 + 6.5).toFixed(1));      // the letter goes around but stays upright
    const t = `Compass. Facing ${Compass.NAMES[Compass.at(h * 180 / Math.PI)]}. Wind from the ${Compass.NAMES[Compass.at(this.wind || 0)]}. Press to face north`; if (t !== this.said) { this.said = t; this.el.setAttribute('aria-label', t); this.el.title = t; }
  }
  // Turn the short way to north. Any other turn of the view ends it
  north() {
    const id = ++this.run, off = () => { const h = this.o.heading(); return Math.atan2(Math.sin(h), Math.cos(h)); }, first = off(), t0 = performance.now(), still = matchMedia('(prefers-reduced-motion:reduce)').matches; let mine = first; if (!first) return;
    const go = () => { if (id !== this.run || Math.abs(off() - mine) > 1e-6) return; const t = still ? 1 : Math.min(1, (performance.now() - t0) / 450), want = first * (1 - t * t * (3 - 2 * t)); this.o.face(want - off()); mine = off(); this.draw(); if (t < 1) requestAnimationFrame(go); }; go();
  }
}
