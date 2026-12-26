/* herds.js: many animals as amounts instead of one by one. No page code, no map.

     const H = Herds(Eco), kind = H.kind(genes), n = new Float64Array(H.SIZE);
     H.seed(kind, n, 0, 0.02);                                   // animals for each 25 m2 square
     H.step(kind, n, 0, env, days, out);                          // env: { T, grass, shrub, see, crowd }

   In one place a species is a TABLE: how many animals there are of each body size (7 young sizes and the grown ones, who are ready
   to breed or waiting) and each condition (7 levels, from starving to fat). One step moves animals between neighboring boxes.

   SOLVED   Energy and matter add up: what is eaten, burned, born and dead is moved, never made (tests/herds.js).
   SAME RULES as eco/world.js, taken from its own functions and numbers: resting heat, cold and heat, walking, bites of grass and bush,
            the daily limit, growth, litters, waiting, starving. A mutant of any gene is a kind like any other.
   FITS     Seven numbers in FIT. They stand for what a table cannot know: where each animal is. Fitted to runs with every animal (tests/exact.js).
            SEEN and CROWD   grass where a hungry animal stands, over the mean of the place: SEEN / (1 + crowd / CROWD). Alone it finds better than the mean, in a crowd the good squares are eaten
            OWN              the same for an animal's own mouth: a large one grazes its square down and has to move on
            LUCK             half of them find that much more than this, half that much less. It matters only when food is short: a full animal eats what it needs
            MIX, SCALE       what else differs between animals of one kind: levels of condition squared a day at 5 kg, and how that changes with body mass
            (An earlier fit had MIX .055. It let numbers swing by half from one year to the next, which no run with every animal does.)
            WALKS            share of a full day's walk on a usual day
   SIMPLIFIED  Everybody in a place has the mean genes of its herd there. A partner is always found. Nobody dies of old age (in the runs with every animal nearly all starve first).

   What this does better than the first version (herds.js of the whole-map test, Dec 25): there, eating and paying were two separate chances of moving
   a level up or down, so well fed animals still wandered down and starved. Here only the difference moves an animal. */
(function (root) {
'use strict';
const FIT = { SEEN: 1.542, CROWD: 7.199, LUCK: 0.647, MIX: 0.178, WALKS: 0.3, OWN: 0.028, SCALE: -0.412 };
const SIZES = 8, LEVELS = 7, WAITS = 3, GROWN = SIZES - 1, SIZE = (GROWN + WAITS) * LEVELS;
// From world.js, which does not hand these out. tests/herds.js checks that its text still has them
const RULES = { GRAZE: 1.3, BROWSE: 0.1, SCOPE: 5, GROW: 0.25 / Math.pow(1000, 0.25), BROOD: 150, SIGHT_COST: 0.05, SIGHT_REF: 5, WALK: 1000, READY: 1.2, FAT: 1.3 };

function Herds(Eco) {
  const { GENES, resting, heatFactor, walkCost, uptake, AREA, STUB, E_WET, E_DRY, DRY, STARVE, MATURE } = Eco, { GRAZE, BROWSE, SCOPE, GROW, BROOD, SIGHT_COST, SIGHT_REF, WALK, READY, FAT } = RULES, BOXES = SIZES * LEVELS;

  /* Everything that follows from a set of genes. Pass an old kind to use its memory again. */
  function kind(genes, k) {
    if (!k) { k = { lean: new Float64Array(SIZES), c: new Float64Array(LEVELS), ready: new Float64Array(LEVELS), unit: new Float64Array(SIZES), grow: new Float64Array(SIZES), mix: new Float64Array(SIZES), to: new Int32Array(GROWN * LEVELS), stay: new Float64Array(GROWN * LEVELS) }; for (const f of ['rest', 'limit', 'grass', 'shrub', 'walk', 'big', 'mass']) k[f] = new Float64Array(BOXES); }
    const v = i => GENES[i].to(genes[i]), adult = k.adult = v(0), armor = v(14), speed = v(1) * (1 - 0.3 * armor), half = k.half = v(9), fat = k.fat = v(11), save = v(17), leaf = v(15), lean = k.lean, c = k.c;
    k.best = v(4); k.loss = v(16); k.ep = uptake(v(3))[0]; k.upkeep = (1 + 0.08 * Math.log2(v(8)) + 0.01 * (half - 10) + 0.05 * armor) * (1 + 0.12 * Math.max(0, genes[16] - 0.252)); k.see = SIGHT_COST * (v(2) / SIGHT_REF) ** 2;
    const eg = Math.min(1, 2 * (1 - leaf)), es = leaf < 0.5 ? 2 * leaf : 1 + 6 * (leaf - 0.5), birth = k.birth = v(5) * adult, ratio = Math.pow(MATURE * adult / birth, 1 / GROWN), dc = k.dc = (fat - STARVE) / LEVELS, readyAt = 1 + (fat - 1) * (READY - 1) / (FAT - 1);
    for (let s = 0; s < GROWN; s++) lean[s] = birth * Math.pow(ratio, s + 0.35); lean[GROWN] = 0.9 * adult;
    for (let j = 0; j < LEVELS; j++) { c[j] = STARVE + (j + 0.5) * dc; k.ready[j] = Math.max(0, Math.min(1, (c[j] + dc / 2 - readyAt) / dc)); }
    for (let s = 0; s < SIZES; s++) {
      k.unit[s] = E_WET * lean[s] * dc; k.grow[s] = s < GROWN ? GROW * v(12) * Math.pow(lean[s], 0.75) * (1 - Math.pow(lean[s] / adult, 0.25)) / (lean[s + 1] - lean[s]) : 0;
      k.mix[s] = FIT.MIX * Math.pow(lean[s] / 5, FIT.SCALE);       // a day's needs over the body's stores fall as M^-0.25, and scatter goes with the square
      for (let j = 0; j < LEVELS; j++) {
        const b = s * LEVELS + j, m = k.mass[b] = lean[s] * c[j], q = k.big[b] = Math.pow(m, 0.75), rest = resting(m), bite = Math.pow(m / 10, 0.75), thin = save > 0 ? Math.max(0, Math.min(1, (0.9 * fat - c[j]) / (0.9 * fat - STARVE))) : 0;
        k.rest[b] = rest * (1 - save * thin); k.limit[b] = SCOPE * rest * (1 - 0.25 * save); k.grass[b] = E_DRY * k.ep * Math.min(0.5, GRAZE / AREA * bite * eg); k.shrub[b] = E_DRY * k.ep * Math.min(0.05, BROWSE / AREA * bite * es); k.walk[b] = walkCost(m, FIT.WALKS * WALK * Math.pow(m, 0.25) * speed);
        if (s < GROWN) { const y = (c[j] * lean[s] / lean[s + 1] - c[0]) / dc, a = Math.max(0, Math.min(LEVELS - 2, Math.floor(y))); k.to[b] = a; k.stay[b] = Math.max(0, Math.min(1, 1 - (y - a))); }        // the box it lands in when it grows into the next size at the same mass, shared between two so that the mass is kept
      } }
    k.wait = (WAITS - 1) / (BROOD * v(10) * Math.pow(adult, 0.25)); return k;
  }

  // Mouths in a place, as kg^0.75 for each square. It counts everybody who eats here, mutants use the crowd of the herd they live in
  function crowd(k, n, o) { let q = 0; for (let r = 0; r < GROWN + WAITS; r++) { const b = Math.min(r, GROWN) * LEVELS, p = o + r * LEVELS; for (let j = 0; j < LEVELS; j++) q += n[p + j] * k.big[b + j]; } return q; }

  /* One place, some days. n is changed in place from o on. env.see: how much of the plants is free of snow. env.kill, if given: share of each size taken by hunters a day.
     env.half: only half of the young stay in this table, because the other half have the other parent's gene (Mendel). evolve.js uses it.
     out: MJ eaten of grass and of shrub, MJ burned; kg of live weight that starved, was killed, or did not fit a box (slip, which may be negative); numbers born and starved */
  const up = new Float64Array(LEVELS), down = new Float64Array(LEVELS), pay = new Float64Array(LEVELS), most = new Float64Array(LEVELS), part = new Float64Array(LEVELS);
  function step(k, n, o, env, days, out) {
    const hot = k.upkeep * heatFactor(env.T, k.best, k.half, k.loss) + k.see, sees = FIT.SEEN * env.grass, packed = 1 + env.crowd / FIT.CROWD, own = FIT.OWN / FIT.CROWD, h = env.shrub * env.see, lucky = 1 + FIT.LUCK, unlucky = 1 - FIT.LUCK, { rest, limit, grass, shrub, walk, big } = k;
    let ate = 0, ofGrass = 0, burned = 0, dead = 0, starved = 0, killed = 0;
    for (let s = 0; s < SIZES; s++) {
      const unit = k.unit[s], q = 0.5 * days / unit, mix = k.mix[s] * days, live = env.kill ? Math.exp(-env.kill[s] * days) : 1, box = s * LEVELS;
      for (let j = 0; j < LEVELS; j++) { const b = box + j, a = Math.max(0, sees / (packed + own * big[b]) - STUB) * env.see * grass[b], food = a + h * shrub[b], cost = rest[b] * hot + walk[b], L = limit[b], good = (Math.min(L, food * lucky) - cost) * q, poor = (Math.min(L, food * unlucky) - cost) * q; let u = mix, d = mix; if (good > 0) u += good; else d -= good; if (poor > 0) u += poor; else d -= poor;
        if (j === LEVELS - 1) u = 0;          // a full animal eats no more than it burns
        if (u + d > 0.95) { const f = 0.95 / (u + d); u *= f; d *= f; } up[j] = u; down[j] = d; pay[j] = cost * days; most[j] = 0.5 * days * (Math.min(L, food * lucky) + Math.min(L, food * unlucky)); part[j] = food > 0 ? a / food : 0; }
      for (let r = s, last = s === GROWN ? s + WAITS : s + 1; r < last; r++) { const p = o + r * LEVELS; let from = 0;
        for (let j = 0; j < LEVELS; j++) { let x = n[p + j]; if (live < 1) { const e = x * (1 - live); x -= e; killed += e * k.mass[box + j]; } const u = x * up[j], d = x * down[j], net = (u - d) * unit, e = Math.max(0, net, Math.min(x * most[j], x * pay[j] + net)); burned += e - net; ate += e; ofGrass += e * part[j]; n[p + j] = x - u - d + from; from = u; if (j) n[p + j - 1] += d; else starved += d, dead += d * k.lean[s] * (k.c[0] - k.dc); } } }
    out.slip = 0; out.born = 0; grow(k, n, o, days, out, env); out.grass = ofGrass; out.shrub = ate - ofGrass; out.burned = burned; out.dead = dead; out.starved = starved; out.killed = killed;
  }
  function grow(k, n, o, days, out, env) {
    const { lean, c, dc, birth } = k, c0 = c[0]; let slip = 0, born = 0;
    // Growing up, from the largest down. Only those above their lean weight grow
    for (let s = GROWN - 1; s >= 0; s--) { const f = Math.min(0.5, k.grow[s] * days), p = o + s * LEVELS, q = p + LEVELS; for (let j = 0; j < LEVELS; j++) { if (c[j] <= 1) continue; const b = s * LEVELS + j, x = n[p + j] * f, a = k.to[b], w = k.stay[b]; n[p + j] -= x; n[q + a] += x * w; n[q + a + 1] += x * (1 - w); slip += x * (k.mass[b] - lean[s + 1] * (c0 + dc * (a + 1 - w))); } }
    // Litters. A mother gives what she has above 0.95 of her lean weight, in young of the birth size
    const p0 = o + GROWN * LEVELS, L = lean[GROWN], y0 = (birth / lean[0] - c0) / dc, a0 = Math.max(0, Math.min(LEVELS - 2, Math.floor(y0))), f0 = Math.max(0, Math.min(1, y0 - a0));
    for (let j = 0; j < LEVELS; j++) { const x = n[p0 + j] * k.ready[j] * 0.8 * Math.min(1, days); if (x <= 0) continue; const young = Math.min(12, Math.max(1, (c[j] - 0.95) * L / birth - 0.5)), y = Math.max(0, (c[j] - young * birth / L - c0) / dc), a = Math.min(LEVELS - 2, Math.floor(y)), f = y - a, b = x * young, kept = env.half ? b / 2 : b;
      n[p0 + j] -= x; n[p0 + LEVELS + a] += x * (1 - f); n[p0 + LEVELS + a + 1] += x * f; n[o + a0] += kept * (1 - f0); n[o + a0 + 1] += kept * f0; born += b; slip += x * L * (c[j] - c0 - y * dc) - b * lean[0] * (c0 + (a0 + f0) * dc); }
    // Waiting for the next litter
    for (let w = WAITS - 1; w > 0; w--) { const f = Math.min(0.9, k.wait * days), p = p0 + w * LEVELS, q = p0 + (w + 1) % WAITS * LEVELS; for (let j = 0; j < LEVELS; j++) { const x = n[p + j] * f; n[p + j] -= x; n[q + j] += x; } }
    out.slip = slip; out.born = born;
  }
  const count = (n, o) => { let s = 0; for (let b = 0; b < SIZE; b++) s += n[o + b]; return s; }, mass = (k, n, o) => { let s = 0; for (let b = 0; b < SIZE; b++) s += n[o + b] * k.mass[Math.min(GROWN, b / LEVELS | 0) * LEVELS + b % LEVELS]; return s; };
  const seed = (k, n, o, each) => { for (let s = 0; s < GROWN; s++) n[o + s * LEVELS + 3] += each * 0.1; n[o + GROWN * LEVELS + 3] += each * 0.3; };
  // Grown animals, any of whom can be a father
  const adults = (n, o) => { let s = 0; for (let b = GROWN * LEVELS; b < SIZE; b++) s += n[o + b]; return s; };
  // Young born at kg, put on the nearest boxes
  function newborn(k, n, o, kg, times) { const y = (kg / k.lean[0] - k.c[0]) / k.dc; let s = 0; while (s < GROWN - 1 && kg > Math.sqrt(k.lean[s] * k.lean[s + 1])) s++; const z = s ? (kg / k.lean[s] - k.c[0]) / k.dc : y, a = Math.max(0, Math.min(LEVELS - 2, Math.floor(z))), f = Math.max(0, Math.min(1, z - a)), p = o + s * LEVELS + a; n[p] += times * (1 - f); n[p + 1] += times * f; }
  /* One animal into the table: on the nearest size, and on the two levels around its condition. Returns kg that did not fit. count: how many animals of the table it stands for */
  function add(k, n, o, a, times) { const { lean, c, dc } = k; let s = GROWN; if (a.lean < MATURE * k.adult) { s = 0; while (s < GROWN - 1 && a.lean > Math.sqrt(lean[s] * lean[s + 1])) s++; } const w = s < GROWN || a.wait <= 0 ? 0 : Math.max(1, WAITS - Math.ceil(a.wait * k.wait)), y = (a.m / lean[s] - c[0]) / dc, j = Math.max(0, Math.min(LEVELS - 2, Math.floor(y))), f = Math.max(0, Math.min(1, y - j)), p = o + (s + w) * LEVELS + j; n[p] += times * (1 - f); n[p + 1] += times * f; return times * (a.m - lean[s] * (c[0] + (j + f) * dc)); }
  return { kind, crowd, step, count, mass, seed, add, adults, newborn, SIZE, SIZES, LEVELS, WAITS, GROWN, FIT, RULES };
}
Object.assign(Herds, { FIT, RULES });
if (typeof module !== 'undefined' && module.exports) module.exports = Herds; else root.Herds = Herds;
})(typeof self !== 'undefined' ? self : this);
