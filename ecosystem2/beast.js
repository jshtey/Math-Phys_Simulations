/* Vorrgash: one mega hunter, let go with a button. No real animal is like it, and that is on purpose.
   LAW, the same as for every animal here: what its body costs in a day (Kleiber; walking: Taylor and others 1982, far past the 260 kg that was measured), the energy in meat, and the matter it eats, burns and leaves.
   MADE UP: its weight, that it sees the whole map, that it is never tired and hunts even when it is full, that nothing can hurt it, that heat and cold do nothing to it, and how many it catches in a day.
   It starves by the same rule as the others: when its body falls below the same share of its lean weight. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), { E_WET, DRY } = Eco;
  const NAME = 'Vorrgash', LEAN = 20000, FAT = 1.25, KILLS = 5, SURE = 0.9, ROAM = 260;       // kg without fat; how fat it can get; most kills in a day; chance that a leap works; squares it can run in a day
  function add(w) {
    const { W, H, rnd, a } = w, wrap = (v, L) => ((v % L) + L) % L;
    w.beasts = []; w.beastMass = 0;
    const weigh = () => { w.beastMass = w.beasts.reduce((t, b) => t + DRY * b.m, 0); };
    w.unleash = (x = rnd() * W, y = rnd() * H, most = 1) => {
      if (w.beasts.length >= most) return null; const b = { x, y, px: x, py: y, m: LEAN, got: LEAN * E_WET, spent: 0, kills: 0, people: 0, since: w.day, kinds: {}, last: 0, trail: [] };
      w.beasts.push(b); w.added += DRY * b.m; weigh(); w.tell && w.tell(`${NAME} is here. It hunts everything, people too.`, x, y); return b;
    };
    function end(b, why) {
      let cells = 0; w.cellsNear(b.x, b.y, 4, () => cells++); w.cellsNear(b.x, b.y, 4, i => { w.flesh[i] += DRY * b.m / cells; });
      w.beasts.splice(w.beasts.indexOf(b), 1); weigh(); const days = w.day - b.since; w.beastEnd = { why, days, kills: b.kills, people: b.people };
      w.tell && w.tell(`${NAME} ${why === 'hunger' ? 'has starved' : 'is dead. You killed it'}. It lived ${days} day${days === 1 ? '' : 's'} and killed ${b.kills} animal${b.kills === 1 ? '' : 's'} and ${b.people} ${b.people === 1 ? 'person' : 'people'}.`, b.x, b.y);
    }
    w.slay = why => { const n = w.beasts.length; for (const b of w.beasts.slice()) end(b, why || 'you'); return n; };
    function hunt(b) {
      const P = w.people; let run = 0, tries = 0, today = 0; b.px = b.x; b.py = b.y; b.trail = [[b.x, b.y]];
      while (today < KILLS && tries++ < KILLS + 6 && run < ROAM) {
        // It goes for the most meat for the way there. It sees all of the map.
        let best = 0, prey = -1, person = null, D = 0;
        for (let i = 0; i < w.n; i++) if (!a.dead[i]) { const d = Math.hypot(w.apart(b.x, a.x[i], W), w.apart(b.y, a.y[i], H)), v = Math.min(a.m[i], 400) / (4 + d); if (v > best) { best = v; prey = i; D = d; } }
        if (P) for (const p of P.list) if (!p.dead) { const d = Math.hypot(w.apart(b.x, p.x, W), w.apart(b.y, p.y, H)), v = p.m / (4 + d); if (v > best) { best = v; person = p; D = d; } }
        if (!best) break;
        run += D + 1; b.x = person ? person.x : a.x[prey]; b.y = person ? person.y : a.y[prey]; b.trail.push([b.x, b.y]); if (rnd() > SURE) continue;
        const c = w.cellOf(b.x, b.y), m = person ? person.m : a.m[prey]; today++; b.last = w.day;
        if (person) { P.slay(person, 'vorrgash'); b.people++; } else { w.flesh[c] += DRY * m; a.m[prey] = 0; w.kill(prey, 'eaten'); b.kills++; const k = a.sp[prey]; b.kinds[k] = (b.kinds[k] || 0) + 1; }
        eat(b, c, m);
      }
      if (P) P.sweep();
      return run;
    }
    const GUT = Eco.uptake(0.5)[1];           // the share of meat a pure hunter here can use
    function eat(b, c, most) { const room = Math.max(0, LEAN * FAT - b.m) / GUT, kg = Math.min(w.flesh[c], DRY * Math.min(most, room)); if (kg <= 0) return; w.flesh[c] -= kg; b.m += kg / DRY * GUT; b.got += kg / DRY * GUT * E_WET; w.litter[c] += kg * (1 - GUT); }
    w.extras.push(() => {
      if (!w.beasts.length) return;
      for (const b of w.beasts.slice()) {
        const run = hunt(b), cost = Eco.resting(b.m) + Eco.walkCost(b.m, run * Eco.CELL), lost = Math.min(b.m, cost / E_WET); b.m -= lost; b.spent += lost * E_WET; w.soil[w.cellOf(b.x, b.y)] += DRY * lost; weigh();
        if (b.m < Eco.STARVE * LEAN) end(b, 'hunger');
      }
    });
    w.hunger = b => Math.max(0, Math.min(1, (LEAN * FAT - b.m) / (LEAN * (FAT - Eco.STARVE))));       // 0 full, 1 dead
  }
  root.EcoBeast = { add, NAME, LEAN, KILLS };
  if (typeof module !== 'undefined') module.exports = root.EcoBeast;
})(typeof window !== 'undefined' ? window : globalThis);
