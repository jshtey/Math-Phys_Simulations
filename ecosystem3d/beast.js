/* Vorrgash: one mega hunter, let go with a button. No real animal is like it, and that is on purpose.
   LAW, the same as for every animal here: what its body costs in a day (Kleiber; walking: Taylor and others 1982, far past the 260 kg that was measured), the energy in meat, and the matter it eats, burns and leaves.
   MADE UP: its weight, that it can smell the one it was sent for from anywhere, that it is never tired and hunts even when it is full, that heat and cold do nothing to it, how many it catches in a day, that it can be sent after a target and then vanishes, its rampage, and all of the fight with people.
   It starves by the same rule as the others: when its body falls below the same share of its lean weight. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), { E_WET, DRY, YEAR } = Eco;
  const NAME = 'Vorrgash', LEAN = 16000, FAT = 1.25, KILLS = 3, SURE = 0.3, ROAM = 16, SIGHT = 12, FLEE = 6;       // kg without fat; how fat it can get; most kills in a day; chance to catch prey of ordinary speed; squares it can walk in a day; how far it sees; how far prey that gets away runs
  /* The fight. Each hunter close by hurts it a little every day, and it kills about SWAT of them. That is Lanchester's square law of combat (1916) with a single fighter on one side: with N hunters it falls when N is above about MATCH, and just above that most of them die.
     CHOSEN: all the numbers. MATCH: monster hunters it takes, set so that 300 barely win. HEAL: how much of its health comes back in a day without a fight. BAND: an army of fewer than this stays at home. */
  const MATCH = 293, SWAT = 12, HEAL = 0.01, BAND = 30, NEAR = 12, MARCH = 60, HERO = 8;
  const RAGE = 15, REST = 60, FURY = 60, BURN = 6;            // CHOSEN: days a rampage lasts, days before the next, most kills in a day of it, and how much faster it burns its body
  function add(w) {
    const { W, H, rnd, a } = w, far = (b, o) => Math.hypot(w.apart(b.x, o.x, W), w.apart(b.y, o.y, H));
    w.beasts = []; w.beastMass = 0;
    const weigh = () => { w.beastMass = w.beasts.reduce((t, b) => t + DRY * b.m, 0); };
    // target: null for everything, or { type: 'species' | 'animal' | 'people' | 'kind' | 'camp', id }.
    w.unleash = (x = rnd() * W, y = rnd() * H, most = 1, target = null, waits = false) => {
      if (w.beasts.length >= most) return null; const b = { x, y, px: x, py: y, m: LEAN, got: LEAN * E_WET, spent: 0, kills: 0, people: 0, since: w.day, kinds: {}, last: 0, trail: [], health: 1, target, rage: 0, ready: 0, fight: false, waits, way: 6.2832 * rnd() };
      w.beasts.push(b); w.added += DRY * b.m; weigh(); w.tell && w.tell(waits ? `${NAME} is here, and waits for you to choose what it hunts.` : `${NAME} is here. It hunts ${target ? 'only ' + w.targetName(target) : 'everything, people too'}.`, x, y); return b;
    };
    w.targetName = t => !t ? 'everything' : t.type === 'people' ? 'people' : t.type === 'kind' ? 'the ' + t.id.toLowerCase() : t.type === 'species' ? 'the ' + (w.species[t.id] ? w.species[t.id].name : 'species') : t.type === 'maw' ? 'Sweetmaw' : t.type === 'camp' ? 'one settlement' : 'one animal';
    const wants = (b, i) => { const t = b.target; return !t || (t.type === 'species' ? a.sp[i] === t.id : t.type === 'animal' && a.id[i] === t.id); };
    const wantsP = (b, p) => { const t = b.target; return !t || t.type === 'people' || (t.type === 'kind' ? !!p.tr && p.tr.kind === t.id : t.type === 'camp' && p.camp.id === t.id); };
    const lives = b => { for (let i = 0; i < w.n; i++) if (!a.dead[i] && wants(b, i)) return true; return !!w.people && w.people.list.some(p => !p.dead && wantsP(b, p)); };
    const HOW = { hunger: 'has starved', you: 'is dead. You killed it', done: 'found every one it was sent for, and vanished', beaten: 'has been beaten' };
    function end(b, why, more = '') {
      // Its body stays where it falls. When it vanishes, the matter of it settles over the whole valley as dust.
      if (why === 'done') { const kg = DRY * b.m / w.N; for (let i = 0; i < w.N; i++) w.soil[i] += kg; }
      else { let cells = 0; w.cellsNear(b.x, b.y, 4, () => cells++); w.cellsNear(b.x, b.y, 4, i => { w.flesh[i] += DRY * b.m / cells; }); }
      w.beasts.splice(w.beasts.indexOf(b), 1); weigh(); const days = w.day - b.since; w.beastEnd = { why, days, kills: b.kills, people: b.people, x: b.x, y: b.y, day: w.day };
      w.tell && w.tell(`${NAME} ${why === 'done' && !(b.kills + b.people) ? 'found nothing left of what it was sent for, and vanished' : HOW[why]}${more}. It lived ${days} day${days === 1 ? '' : 's'} and killed ${b.kills} animal${b.kills === 1 ? '' : 's'} and ${b.people} ${b.people === 1 ? 'person' : 'people'}.`, b.x, b.y);
    }
    w.slay = why => { const n = w.beasts.length; for (const b of w.beasts.slice()) end(b, why || 'you'); return n; };
    w.rampage = b => { if (!b || b.rage > 0 || w.day < b.ready) return false; b.rage = RAGE; b.before = b.kills + b.people; w.tell && w.tell(`${NAME} is on a rampage!`, b.x, b.y); return true; };
    const killP = (b, p) => { w.people.slay(p, 'vorrgash'); b.people++; b.last = w.day; };
    const smash = b => { w.cellsNear(b.x, b.y, 2, i => { const v = 0.9 * (w.grass[i] + w.shrub[i]); w.litter[i] += v; w.grass[i] *= 0.1; w.shrub[i] *= 0.1; if (w.tree[i] > 0) { const t = 0.5 * w.tree[i]; w.tree[i] -= t; w.litter[i] += t; } }); if (w.people) w.people.strike(b.x, b.y, 4, 'vorrgash', () => 0, 0.5); };
    // Those who can fight. A monster hunter is worth 1. Others count by their skill and speed, or by the weapons of their age, whichever is more.
    const grown = p => !p.dead && p.age >= 12 * YEAR, hero = p => !!p.tr && p.tr.hunt >= HERO, best = 15 * 2 * 4 / 5, worth = p => Math.max(p.tr ? w.people.chase(p.tr) : 1, 0.4 / w.people.ageOf(p.camp).arms) / best;
    function battle(b) {
      const P = w.people; b.fight = false; b.army = 0; if (!P || !P.list.length) return false;
      // Monster hunters from all camps come together and go for it, if there are enough of them.
      const army = P.mixed ? P.list.filter(p => hero(p) && grown(p)) : [];
      if (army.length >= BAND || (b.brave && army.length)) { b.brave = true; for (const p of army) { const dx = w.apart(p.x, b.x, W), dy = w.apart(p.y, b.y, H), d = Math.hypot(dx, dy), go = Math.max(0, Math.min(MARCH, d - 3 - 6 * rnd())) / (d || 1); p.x = w.foldX(p.x + dx * go); p.y = w.foldY(p.y + dy * go); p.tx = p.x; p.ty = p.y; p.job = 'fighting ' + NAME; } }
      const close = P.list.filter(p => grown(p) && far(b, p) < NEAR), heroes = close.filter(hero).length;
      if (!close.length) return false;
      b.health -= close.reduce((t, p) => t + worth(p), 0) * 2 * SWAT / (MATCH * MATCH) * (0.7 + 0.6 * rnd());
      b.army = heroes; if (b.health <= 0) { P.sweep(); end(b, 'beaten', heroes ? `. ${heroes} monster hunters are left` : ' by the people'); return 'over'; }
      if (heroes < Math.min(20, 0.6 * army.length) || !heroes) return false;
      // It turns on them.
      b.fight = true; let k = Math.round(SWAT * (0.7 + 0.6 * rnd()) * (b.rage > 0 ? 3 : 1)); b.px = b.x; b.py = b.y; b.trail = [[b.x, b.y]];
      const foes = b.target ? close.filter(p => hero(p) || wantsP(b, p)) : close; while (k-- > 0 && foes.length) { const p = foes.splice((rnd() * foes.length) | 0, 1)[0], c = w.cellOf(p.x, p.y), m = p.m; killP(b, p); if (!(b.rage > 0)) eat(b, c, m); }
      P.sweep(); return true;
    }
    // One stretch of the walk. The marks along it are what the map draws.
    function go(b, ux, uy, d) { for (let left = d; left > 0; left -= 4) { const s = Math.min(4, left); const x = b.x + ux * s, y = b.y + uy * s; b.x = w.foldX(x); b.y = w.foldY(y); if (x !== b.x) { ux = -ux; b.way = Math.PI - b.way; } if (y !== b.y) { uy = -uy; b.way = -b.way; } b.trail.push([b.x, b.y]); } }
    function hunt(b) {
      const P = w.people, mad = b.rage > 0, most = mad ? FURY : KILLS, roam = mad ? 4 * ROAM : ROAM; let run = 0, tries = 0, today = 0; b.px = b.x; b.py = b.y; b.trail = [[b.x, b.y]];
      while (today < most && tries++ < most + 6 && run < roam) {
        // It goes for the most meat for the way there, among all it can see. It can smell what it was sent for from anywhere.
        const sees = b.target ? 1e9 : mad ? 3 * SIGHT : SIGHT;
        let best = 0, prey = -1, person = null, D = 0;
        for (let i = 0; i < w.n; i++) if (!a.dead[i] && wants(b, i)) { const d = Math.hypot(w.apart(b.x, a.x[i], W), w.apart(b.y, a.y[i], H)), v = Math.min(a.m[i], 400) / (4 + d); if (d < sees && v > best) { best = v; prey = i; D = d; } }
        if (P) for (const p of P.list) if (!p.dead && wantsP(b, p)) { const d = far(b, p), v = p.m / (4 + d); if (d < sees && v > best) { best = v; person = p; D = d; } }
        // Nothing in sight: it walks on in one direction.
        if (!best) { b.way += 0.8 * (rnd() - 0.5); go(b, Math.cos(b.way), Math.sin(b.way), roam - run); run = roam; break; }
        // Every step of the way is walked, and the day ends where its legs give out.
        const q = person || { x: a.x[prey], y: a.y[prey] }, dx = w.apart(b.x, q.x, W), dy = w.apart(b.y, q.y, H), far1 = Math.min(D, roam - run);
        if (D > 0) { go(b, dx / D, dy / D, far1); b.way = Math.atan2(dy, dx); } run += far1 + 1; if (mad && !b.target) smash(b); if (far1 < D - 0.5) break; if (person && person.dead) continue;
        // Fast prey gets away more often, by the same curve as for the other hunters.
        const v = person ? (person.tr ? person.tr.speed : 1) : a.speed[prey]; if (rnd() > (mad ? 0.9 : 2 * SURE / (1 + v * v))) { const u = 6.2832 * rnd(), o = person || null, nx = w.foldX(b.x + FLEE * Math.cos(u)), ny = w.foldY(b.y + FLEE * Math.sin(u)); if (o) { o.x = nx; o.y = ny; } else { a.x[prey] = nx; a.y[prey] = ny; } continue; }
        const c = w.cellOf(b.x, b.y), m = person ? person.m : a.m[prey]; today++; b.last = w.day;
        if (person) killP(b, person); else { w.flesh[c] += DRY * m; a.m[prey] = 0; w.kill(prey, 'eaten'); b.kills++; const k = a.sp[prey]; b.kinds[k] = (b.kinds[k] || 0) + 1; }
        if (!mad) eat(b, c, m);
      }
      if (P) P.sweep();
      return run;
    }
    const GUT = Eco.uptake(0.5)[1];           // the share of meat a pure hunter here can use
    function eat(b, c, most) { const room = Math.max(0, LEAN * FAT - b.m) / GUT, kg = Math.min(w.flesh[c], DRY * Math.min(most, room)); if (kg <= 0) return; w.flesh[c] -= kg; b.m += kg / DRY * GUT; b.got += kg / DRY * GUT * E_WET; w.litter[c] += kg * (1 - GUT); }
    /* Two of them, or one and Sweetmaw. MADE UP, all of it. Two Vorrgashes smell each other from anywhere and fight to the end: each day together costs both 2 to 10% of their health, by chance.
       Sweetmaw draws a Vorrgash that hunts everything from 24 squares away, or twice that with its strong scent. It fights in four ways. It spits acid at up to 12 squares. It wraps the beast in its vines for 3 days: then every bite counts double and the beast tears a little less of it away. It bites every day, harder when more of it stands around the beast. And it drinks the blood of the beast and grows from it: that is matter moved from one to the other, none is made.
       BITE is set so that a plant 300 days old takes three quarters of a healthy Vorrgash on average, as the person this was made for asked. */
    const BITE = 0.076, SPIT = 0.03, HOLD = 3, REST2 = 5;
    // The thickest part of the plant, a little less so the further away.
    const thickest = (b, maw) => { let best = 0, at = maw; for (let i = 0; i < w.N; i++) if (w.kindS[i] === maw.id && w.shrub[i] > 0) { const x = i % W + 0.5, y = ((i / W) | 0) + 0.5, v = w.shrub[i] / (6 + far(b, { x, y })); if (v > best) { best = v; at = { x, y }; } } return at; };
    function rivals(b) {
      const foe = w.beasts.find(q => q !== b), maw = w.maw && (!b.target || b.target.type === 'maw') ? w.maw : null, o = foe || (maw && (b.target || far(b, maw) < (w.day < maw.big ? 48 : 24)) ? thickest(b, maw) : null); if (!o || b.waits) return false;
      b.px = b.x; b.py = b.y; b.trail = [[b.x, b.y]]; const dx = w.apart(b.x, o.x, W), dy = w.apart(b.y, o.y, H), d = Math.hypot(dx, dy); if (d > 2) go(b, dx / d, dy / d, Math.min(ROAM, d - 1.5)); if (d > ROAM + 2) return true;
      if (foe) { b.health -= (0.02 + 0.08 * rnd()) * foe.m / LEAN; b.fight = true; if (b.health <= 0) { foe.won = (foe.won || 0) + 1; end(b, 'beaten', ' by the other one'); return 'over'; } return true; }
      if (d > 2 && d < 12) { b.health -= SPIT * (0.5 + rnd()); maw.spat = w.day; }
      b.fight = true; if (!(maw.hold > 0) && w.day >= (maw.grip || 0)) { maw.hold = HOLD; maw.grip = w.day + HOLD + REST2; if (!maw.held) w.tell && w.tell(`${root.EcoPlants ? root.EcoPlants.NAME : 'The plant'} has ${NAME} in its vines.`, b.x, b.y); maw.held = (maw.held || 0) + 1; }
      const held = maw.hold > 0; if (held) maw.hold--; let around = 0; const mine = []; w.cellsNear(b.x, b.y, 4, i => { if (w.kindS[i] === maw.id) { around += w.shrub[i]; mine.push(i); } }); const full = Math.min(1, around / (150 * Math.min(1, (w.opt.matter || 1.05) / 1.05)));
      b.health -= BITE * (0.5 + rnd()) * full * (held ? 2 : 1); if (mine.length) { const kg = 0.002 * b.m * full * DRY; b.m -= kg / DRY; b.spent += kg / DRY * E_WET; for (const i of mine) w.shrub[i] += kg / mine.length; maw.drunk = (maw.drunk || 0) + kg; weigh(); }
      if (b.health > 0) w.cellsNear(b.x, b.y, 2.5, i => { const v = (held ? 0.7 : 0.85) * w.shrub[i]; w.shrub[i] -= v; w.litter[i] += v; if (w.kindS[i] === maw.id) maw.torn = w.day; });
      if (b.health <= 0) { w.sorts[maw.id].kills++; maw.beast = (maw.beast || 0) + 1; end(b, 'beaten', ` by ${root.EcoPlants ? root.EcoPlants.NAME : 'the plant'}`); return 'over'; } return true;
    }
    w.extras.push(() => {
      if (!w.beasts.length) return;
      for (const b of w.beasts.slice()) {
        const r = w.beasts.includes(b) ? rivals(b) : 'over'; if (r === 'over') continue; const f = r || battle(b); if (f === 'over') continue; if (!f) b.health = Math.min(1, b.health + HEAL);
        const run = f ? ROAM : b.waits ? 0 : hunt(b), cost = (Eco.resting(b.m) + Eco.walkCost(b.m, run * Eco.CELL)) * (b.rage > 0 ? BURN : 1), lost = Math.min(b.m, cost / E_WET); b.m -= lost; b.spent += lost * E_WET; w.soil[w.cellOf(b.x, b.y)] += DRY * lost; weigh();
        if (b.rage > 0 && --b.rage === 0) { b.ready = w.day + REST; const n = b.kills + b.people - b.before; w.tell && w.tell(`The rampage is over. ${NAME} killed ${n} in ${RAGE} days.`, b.x, b.y); }
        if (b.m < Eco.STARVE * LEAN) end(b, 'hunger'); else if (b.target && b.target.type === 'maw' ? !w.maw : b.target && !lives(b)) end(b, 'done');
      }
    });
    w.hunger = b => Math.max(0, Math.min(1, (LEAN * FAT - b.m) / (LEAN * (FAT - Eco.STARVE))));       // 0 full, 1 dead
  }
  root.EcoBeast = { add, NAME, LEAN, KILLS, RAGE, REST, HERO };
  if (typeof module !== 'undefined') module.exports = root.EcoBeast;
})(typeof window !== 'undefined' ? window : globalThis);
