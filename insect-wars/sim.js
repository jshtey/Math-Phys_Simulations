/* Insect wars V1: the battle, with no drawing. Units: mm, mg, seconds, degrees C.
   Each number says where it comes from: MEASURED (published), LAW, FIT, ESTIMATE (a guess from size), MADE (a game rule). */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.InsectSim = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const { min, max, sin, cos, atan2, PI, hypot, floor, round, exp, sqrt, abs, log, cbrt } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, P23 = m => Math.pow(m, 2 / 3);

  const C = {
    MAX: 10000, R: 380,              // most insects at once, radius of the ground in mm
    BITE: sqrt(7.7388e-5 * 1.211e-3),   // FIT: kills per second between two equal ants (Martelloni and others 2015, by way of ants.js of Ant colony V1)
    ENGAGE: 0.18,                   // FIT: share of that rate once ants meet, part and meet again, so that 10 against 10 ends with 9.6 and 3.1 left (filmed: 9 and 3)
    FIGHT: 550,                     // MADE: bites and glue poison run this many times faster than in the film of small Lasius ants. Walking, flying, strikes, throws and sprays run in real time
    HEAT: 40,                       // MADE: the bees' heating runs this many times faster than real
    GANG: 0.5,                      // FIT: n biters on one insect kill n^0.5 times as fast as one. Between the square law (1) and the linear law (0), see tests
    PULL: 0.5,                      // MADE: how hard a biter drags on its victim, as a share of its own walking strength
    G: 9810, AIR: 1.2e-3,           // LAW: gravity in mm/s2, air in mg/mm3
    AMB: 25, CP: 3.5,               // air temperature; heat of insect tissue in mJ per mg and degree (3.5 J/g K)
    BEE_W: 17 / 80,                 // FIT: mW of heat for each mg of bee, so that 500 bees need about 5 minutes. Lies between the hive average (6.6 mW a bee) and the bees' measured maximum (over 44 mW), both Harrison 1987
    HLOSS: 0.015,                   // ESTIMATE: heat lost by a ball in mW per mm2 and degree (15 W/m2 K: still air and glow)
    BALL_T: 46.5, HORNET_T: 46,     // MEASURED: bee balls reach 46 to 47; hornets die at 44 to 46 in the ball's air
    PACK: 2,                        // ESTIMATE: mm3 of ball for each mg of bee (half of the ball is air)
  };

  /* L length mm, m mass mg, v walking mm/s, fly flying mm/s, legs = how many times its own weight the legs can hold, lift = the same for wings,
     w = bite force for its size (1 = 24 mN x mass^(2/3), the smallest leafcutters measured), armor = how much harder the shell is to bite through, wide = body width / length */
  const KINDS = [
    { id: 'army', clan: 'army', name: 'Army ant', plural: 'Army ants', latin: 'Eciton burchellii, worker', L: 7, m: 5, v: 130, legs: 10, w: 1, armor: 1, wide: 0.22, hunts: 1, does: 'Swarms. Many hold one enemy down while others bite.' },
    { id: 'armysoldier', clan: 'army', name: 'Army ant soldier', plural: 'Army ant soldiers', latin: 'Eciton burchellii, major', L: 11, m: 10.3, v: 130, legs: 8, w: 1.5, armor: 1.2, wide: 0.24, hunts: 1, does: 'Bites with long hooked jaws.' },
    { id: 'leaf', clan: 'leaf', name: 'Leafcutter worker', plural: 'Leafcutter workers', latin: 'Atta, media', L: 7, m: 7, v: 40, legs: 10, w: 1.9, armor: 1.3, wide: 0.24, does: 'Slower than an army ant, with a stronger bite.' },
    { id: 'leafsoldier', clan: 'leaf', name: 'Leafcutter soldier', plural: 'Leafcutter soldiers', latin: 'Atta, major', L: 14, m: 46.8, v: 40, legs: 6, w: 3.3, armor: 1.6, wide: 0.3, does: 'A huge head full of muscle. Its bite was measured at about 1 newton.' },
    { id: 'termite', clan: 'termite', name: 'Glue termite', plural: 'Glue termites', latin: 'Nasutitermes, soldier', L: 3.8, m: 1.5, v: 9.3, legs: 10, w: 0, armor: 0.8, wide: 0.26, does: 'Cannot bite. Shoots sticky glue from its nose.', glue: 1 },
    { id: 'bee', clan: 'bee', name: 'Japanese honeybee', plural: 'Japanese honeybees', latin: 'Apis cerana japonica', L: 12, m: 80, v: 40, fly: 700, legs: 10, lift: 1.9, w: 0.7, armor: 1, wide: 0.34, does: 'Balls around big enemies and cooks them.', ball: 1 },
    { id: 'hornet', clan: 'hornet', name: 'Giant hornet', plural: 'Giant hornets', latin: 'Vespa mandarinia', L: 38, m: 1250, v: 60, fly: 900, legs: 8, lift: 2.1, w: 1, own: 0.24, back: 0.33, rest: 1.5, armor: 2, wide: 0.27, hunts: 1, does: 'Bites bees in two, one after another.' },
    { id: 'bomb', solo: 1, name: 'Bombardier beetle', plural: 'Bombardier beetles', latin: 'Pheropsophus jessoensis', L: 16, m: 250, v: 100, legs: 20, w: 1, armor: 3, wide: 0.38, does: 'Lives alone. Sprays boiling, stinking liquid, but only when attacked.', spray: 1, back: 0.29 },
    { id: 'stag', solo: 1, name: 'Stag beetle', plural: 'Stag beetles', latin: 'Cyclommatus metallifer, male', L: 55, m: 1500, v: 42, legs: 31, w: 2.2, armor: 6, wide: 0.26, does: 'Lives alone. Males grab rival males and throw them. It leaves others in peace.', toss: 1, back: 0.19 },
    { id: 'mantis', solo: 1, name: 'Praying mantis', plural: 'Praying mantises', latin: 'Tenodera sinensis, female', L: 95, m: 3000, v: 50, legs: 8, w: 1, own: 0.3, rest: 2.5, eat: 1.2, cannibal: 1, armor: 1.2, wide: 0.11, does: 'Lives alone. Waits, then grabs what it can hold, even another mantis.', ambush: 1, back: 0.16 },
    // venom: stings kill this many times faster than a bite alone (MADE). hold: grips this many times harder (MADE). eat: hunts what weighs up to this share of itself (MADE, unless noted)
    { id: 'fire', clan: 'fire', hunts: 1, name: 'Fire ant', plural: 'Fire ants', latin: 'Solenopsis invicta', L: 4.5, m: 2.2, v: 35, legs: 10, w: 1, venom: 3, armor: 0.9, wide: 0.22, does: 'Tiny, but it stings again and again.' },
    { id: 'trapjaw', clan: 'trapjaw', hunts: 1, name: 'Trap-jaw ant', plural: 'Trap-jaw ants', latin: 'Odontomachus bauri', L: 10, m: 13.5, v: 80, legs: 10, w: 1, snap: 0.35, armor: 1.1, wide: 0.2, does: 'Its jaws snap shut at 35 to 64 m/s. Against a giant, the snap throws the ant itself to safety.' },
    { id: 'bullet', clan: 'bullet', hunts: 1, name: 'Bullet ant', plural: 'Bullet ants', latin: 'Paraponera clavata', L: 24, m: 100, v: 60, legs: 8, w: 1.4, venom: 4, armor: 1.6, wide: 0.22, does: 'A big ant with the most painful sting known.' },
    { id: 'weaver', clan: 'weaver', hunts: 1, name: 'Weaver ant', plural: 'Weaver ants', latin: 'Oecophylla smaragdina, major', L: 9, m: 7, v: 60, legs: 12, w: 1.1, hold: 2.5, armor: 0.9, wide: 0.19, does: 'Grips hard with sticky feet and pins enemies down for the others.' },
    { id: 'bigjaw', clan: 'bigjaw', name: 'Big-jawed termite', plural: 'Big-jawed termites', latin: 'Macrotermes, soldier', L: 13, m: 45, v: 18, legs: 8, w: 2.4, armor: 1.1, wide: 0.28, does: 'Slow, with a huge head and jaws like scissors.' },
    { id: 'wasp', clan: 'wasp', hunts: 1, name: 'Yellowjacket', plural: 'Yellowjackets', latin: 'Vespula germanica', L: 13, m: 74.1, v: 45, fly: 850, legs: 10, lift: 1.9, w: 1, venom: 3, armor: 1.1, wide: 0.28, back: 0.3, does: 'Flies fast, bites and stings many times.' },
    { id: 'spider', solo: 1, name: 'Jumping spider', plural: 'Jumping spiders', latin: 'Phidippus regius', L: 14, m: 130, v: 60, legs: 10, w: 1, own: 0.8, rest: 2.5, eat: 1.5, see: 220, leap: 1000, armor: 1, wide: 0.5, back: 0.35, does: 'Not an insect. Lives alone, sees well, and leaps on its prey.' },
    { id: 'scorpion', solo: 1, name: 'Emperor scorpion', plural: 'Emperor scorpions', latin: 'Pandinus imperator', L: 180, m: 30000, v: 45, legs: 6, w: 1, own: 0.35, rest: 3, eat: 0.6, ambush: 1, arm: 0.07, armor: 5, wide: 0.17, back: 0.12, does: 'Not an insect. Lives alone and crushes prey in its claws.' },
    { id: 'centipede', solo: 1, name: 'Giant centipede', plural: 'Giant centipedes', latin: 'Scolopendra subspinipes', L: 150, m: 8000, v: 160, legs: 12, w: 1, own: 0.3, rest: 3, eat: 1.2, see: 110, roam: 0.35, armor: 2, wide: 0.07, back: 0.07, does: 'Not an insect. Lives alone, runs fast, and bites with venom claws.' },
    { id: 'tiger', solo: 1, name: 'Tiger beetle', plural: 'Tiger beetles', latin: 'Cicindela repanda', L: 11.5, m: 60, v: 539, legs: 12, w: 1.6, own: 1.2, rest: 2, eat: 0.6, see: 150, roam: 0.12, dash: 1, armor: 2, wide: 0.32, back: 0.3, does: 'Lives alone. Runs so fast that it goes blind, and has to stop to look.' },
    { id: 'rhino', solo: 1, name: 'Rhinoceros beetle', plural: 'Rhinoceros beetles', latin: 'Trypoxylus dichotomus, male', L: 65, m: 7000, v: 35, legs: 40, w: 1, toss: 1, armor: 8, wide: 0.42, back: 0.32, does: 'Lives alone. Males pry rival males off with a forked horn. It leaves others in peace.' },
    { id: 'dragonfly', solo: 1, name: 'Dragonfly', plural: 'Dragonflies', latin: 'Libellula', L: 45, m: 350, v: 20, fly: 1500, legs: 6, lift: 2.5, w: 1, own: 1, rest: 2, eat: 0.5, air: 1, see: 300, roam: 0.35, high: 70, catch: 0.92, arm: -0.03, grasp: 0.12, armor: 1.2, wide: 0.12, back: 0.1, does: 'Lives alone. Catches flying insects in the air, and misses less than 1 in 10.' },
    // Only for the checks: the two small ants whose battles were filmed. w and armor give their two measured kill rates
    { id: 'negl', clan: 'negl', name: 'Lasius A', plural: 'Lasius A', latin: 'test', L: 3.5, m: 1, v: 20, legs: 10, w: Math.sqrt(1.211e-3 / 7.7388e-5), armor: 1, wide: 0.24, hidden: 1 },
    { id: 'para', clan: 'para', name: 'Lasius B', plural: 'Lasius B', latin: 'test', L: 3.5, m: 1, v: 20, legs: 10, w: Math.sqrt(7.7388e-5 / 1.211e-3), armor: 1, wide: 0.24, hidden: 1 },
  ];
  /* Who belongs together. Colony insects: the same clan and the same color. Everyone who lives alone is a side of its own.
     PUBLISHED: ants, termites, bees and hornets live in colonies and attack strangers; mantises, stag beetles, spiders, scorpions, centipedes, tiger beetles and dragonflies hunt or live alone */
  const CLANS = ['army', 'leaf', 'termite', 'bee', 'hornet', 'fire', 'trapjaw', 'bullet', 'weaver', 'bigjaw', 'wasp', 'negl', 'para'], NC = CLANS.length, LONE = 8, sideOf = (team, k) => team * NC + CLANS.indexOf(k.clan);
  const BY = Object.fromEntries(KINDS.map((k, i) => [k.id, i]));
  const WAIT = 0, GO = 1, BITE = 2, AIR = 3, STUN = 4, FLEE = 5, STRIKE = 6, EAT = 7, LIE = 8;   // act
  const F32 = ['x', 'y', 'z', 'px', 'pz', 'dir', 'vx', 'vy', 'vz', 's', 'L', 'M', 'S', 'rad', 'dmg', 'end', 'wait', 'timer', 'cool', 'ammo', 'glue', 'hot', 'ph', 'mv', 'pull', 'load', 'ox', 'oy', 'oz', 'think', 'fade', 'spin', 'ball', 'cl', 'hy'], I32 = ['grip', 'aim', 'next', 'held', 'uid', 'kills', 'by', 'side'], U8 = ['on', 'kind', 'team', 'act', 'up', 'heavy', 'can', 'shy', 'jump'];

  class Sim {
    constructor(o = {}) {
      this.seed = (o.seed || 1) >>> 0; this.R = o.R || C.R; this.fight = o.fight ?? C.FIGHT; this.heat = o.heat ?? C.HEAT; this.gang = o.gang ?? C.GANG; this.flat = !!o.flat; this.a = {}; const a = this.a, n = C.MAX;
      for (const k of F32) a[k] = new Float32Array(n); for (const k of I32) a[k] = new Int32Array(n); for (const k of U8) a[k] = new Uint8Array(n);
      (function () {}).prototype = a;   // makes the browser keep this object in its fast form
      this.stones = o.stones || []; this.top = 0; this.clear(); }
    rnd() { let t = this.seed = this.seed + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    clear() { this.a.on.fill(0); this.top = 0; this.t = 0; this.id = 0; this.shots = []; this.puffs = []; this.news = []; this.tally = {}; this.live = Array(LONE + 1).fill(0); this.corpses = []; this.free = []; this.maxT = {}; }
    ground(x, z) { return this.flat ? 0 : 5 * sin(x * 0.011 + 1) * cos(z * 0.013) + 2.2 * sin(x * 0.031 - z * 0.027) + 0.8 * sin(z * 0.07 + x * 0.05); }
    count(team, kind) { return this.tally[team + ':' + kind] || (this.tally[team + ':' + kind] = { team, kind, sent: 0, live: 0, dead: 0, left: 0, kills: 0 }); }

    add(kind, team, x, z, s = 1) {
      const a = this.a, k = KINDS[kind]; let e = this.free.pop(); if (e === undefined) e = this.top < C.MAX ? this.top++ : this.corpses.shift(); if (e === undefined) return -1;
      const q = this.corpses.indexOf(e); if (q >= 0) this.corpses.splice(q, 1);
      for (const f of F32) a[f][e] = 0; for (const f of I32) a[f][e] = 0; for (const f of U8) a[f][e] = 0;
      const vary = 0.94 + 0.12 * this.rnd(); a.on[e] = 1; a.uid[e] = ++this.id; a.kind[e] = kind; a.team[e] = team; a.side[e] = k.solo ? 1000 + a.uid[e] : sideOf(team, k); a.s[e] = s; a.L[e] = k.L * s * vary; a.M[e] = k.m * (s * vary) ** 3; a.S[e] = P23(a.M[e]);   // LAW: mass goes with length^3, muscle strength with length^2
      a.rad[e] = a.L[e] * (0.16 + k.wide * 0.4); a.x[e] = x; a.z[e] = z; a.dir[e] = this.rnd() * 2 * PI; a.end[e] = -log(1 - this.rnd() * 0.9999); a.grip[e] = a.aim[e] = -1; a.think[e] = this.rnd() * 0.3; a.hot[e] = C.AMB; a.ph[e] = this.rnd() * 6; a.ammo[e] = k.glue ? 6 : k.spray ? 20 : 0;
      a.heavy[e] = k.legs / s <= 1 ? 1 : 0; a.up[e] = k.fly && k.lift / s > 1 ? 1 : 0; if (a.up[e]) a.y[e] = 25; this.keep(e);
      const c = this.count(team, kind); a.hy[e] = 25; a.can[e] = a.up[e]; a.by[e] = -1; c.sent++; c.live++; this.live[team]++; return e; }
    army(id, team, n, x, z, r, s = 1) { const kind = typeof id === 'number' ? id : BY[id], out = []; for (let i = 0; i < n; i++) { const d = r * sqrt((i + 0.5) / n), t = i * 2.39996 + team; const e = this.add(kind, team, x + d * cos(t), z + d * sin(t), s); if (e < 0) break; this.a.dir[e] = atan2(-z, -x) + (this.rnd() - 0.5); out.push(e); } return out; }
    keep(e) { const a = this.a, d = hypot(a.x[e], a.z[e]), R = max(10, this.R - a.rad[e]); if (d > R) { a.x[e] *= R / d; a.z[e] *= R / d; } }
    say(text, kind = '') { this.news.push({ t: this.t, text, kind }); if (this.news.length > 60) this.news.shift(); }
    name(e) { const k = KINDS[this.a.kind[e]], s = this.a.s[e]; return s === 1 ? k.name.toLowerCase().replace('japanese', 'Japanese') : `${+s.toFixed(1)}× ${k.name.toLowerCase().replace('japanese', 'Japanese')}`; }

    die(e, by, why) {
      const a = this.a; if (a.on[e] !== 1) return; a.on[e] = 2; a.grip[e] = -1; a.act[e] = 0; a.up[e] = 0; a.fade[e] = 0; this.corpses.push(e); if (this.corpses.length > 2500) { const q = this.corpses.shift(); a.on[q] = 0; this.free.push(q); }
      const c = this.count(a.team[e], a.kind[e]); c.live--; c.dead++; this.live[a.team[e]]--; if (by >= 0) { a.kills[by]++; this.count(a.team[by], a.kind[by]).kills++; }
      if (why === 'heat' && a.M[e] > 300) this.say(`Cooked: a ${this.name(e)} died inside a ball of bees at ${a.hot[e].toFixed(0)} °C.`, 'heat'); else if (a.M[e] > 800 && by >= 0) this.say(`A ${this.name(e)} was killed by ${this.a.held[e] > 1 ? KINDS[a.kind[by]].plural.toLowerCase().replace('japanese', 'Japanese') : 'a ' + this.name(by)}.`, 'big'); this.deaths = (this.deaths || 0) + 1; }
    leave(e) { const a = this.a; if (a.on[e] !== 1) return; a.on[e] = 0; a.grip[e] = -1; this.free.push(e); const c = this.count(a.team[e], a.kind[e]); c.live--; c.left++; this.live[a.team[e]]--; this.say(`A ${this.name(e)} lost the wrestling and walked away.`); }
    remove(x, z, r) { const a = this.a; let n = 0; for (let e = 0; e < this.top; e++) if (a.on[e] && hypot(a.x[e] - x, a.z[e] - z) < r) { if (a.on[e] === 1) { const c = this.count(a.team[e], a.kind[e]); c.live--; c.sent--; this.live[a.team[e]]--; n++; } else this.corpses.splice(this.corpses.indexOf(e), 1); a.on[e] = 0; this.free.push(e); } return n; }

    // ---------- who is near: a fine grid for small ones, a coarse one for big ones, a list for giants ----------
    grids() {
      const a = this.a, F = 12, B = 60, W = this.R + 60, nf = Math.ceil(2 * W / F), nb = Math.ceil(2 * W / B); if (!this.gf || this.gf.length !== nf * nf) { this.gf = new Int32Array(nf * nf); this.gb = new Int32Array(nb * nb); this.all = new Int32Array(nb * nb); this.lone = new Int32Array(nb * nb); this.sum = Array.from({ length: LONE * NC }, () => new Int32Array(nb * nb)); } this.nf = nf; this.nb = nb; this.W = W; this.memo = new Map(); this.gf.fill(-1); this.gb.fill(-1); for (const s of this.sum) s.fill(0); this.all.fill(0); this.lone.fill(0); this.giants = [];
      for (let e = 0; e < this.top; e++) { if (a.on[e] !== 1) continue; const bi = clamp(floor((a.x[e] + W) / B), 0, nb - 1) + nb * clamp(floor((a.z[e] + W) / B), 0, nb - 1); if (KINDS[a.kind[e]].solo) this.lone[bi]++; else { this.sum[a.side[e]][bi]++; this.all[bi]++; }
        if (a.rad[e] > 30) this.giants.push(e); else if (a.rad[e] > 6) { a.next[e] = this.gb[bi]; this.gb[bi] = e; } else { const i = clamp(floor((a.x[e] + W) / F), 0, nf - 1) + nf * clamp(floor((a.z[e] + W) / F), 0, nf - 1); a.next[e] = this.gf[i]; this.gf[i] = e; } } }
    near(x, z, r, f) {
      const a = this.a, W = this.W; for (const g of this.giants) f(g);
      for (let k = 0; k < 2; k++) { const G = k ? this.gb : this.gf, n = k ? this.nb : this.nf, c = k ? 60 : 12, R = r + (k ? 30 : 6); const x0 = max(0, floor((x - R + W) / c)), x1 = min(n - 1, floor((x + R + W) / c)), z0 = max(0, floor((z - R + W) / c)), z1 = min(n - 1, floor((z + R + W) / c)); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) for (let e = G[i + n * j]; e >= 0; e = a.next[e]) f(e); } }
    gap(e, g) { const a = this.a, dx = a.x[e] - a.x[g], dz = a.z[e] - a.z[g]; return sqrt(dx * dx + dz * dz) - a.rad[e] - a.rad[g]; }
    // How many of e's size find room around g: its outline divided by the biter's width, times 1.5 for those that climb on. Bees pile up in a ball
    room(e, g) { const a = this.a, k = KINDS[a.kind[e]]; if (this.balls(e, g)) return 500 * a.S[g] / 116; return max(2, floor(1.5 * 2 * (a.L[g] * (1 + KINDS[a.kind[g]].wide)) / (a.L[e] * k.wide * 1.3))); }
    /* Does e attack g? PUBLISHED: mantises eat what they can hold, other mantises too; male stag beetles wrestle males of their kind; bombardier beetles spray when attacked;
       army ants and giant hornets hunt many kinds of insects. MADE: any two colonies fight, and leafcutters, termites and bees attack a loner only within 2 cm or when it attacks them */
    foe(e, g) {
      const a = this.a, k = KINDS[a.kind[e]], q = KINDS[a.kind[g]]; if (a.side[e] === a.side[g]) return false; if (a.grip[g] === e) return true;
      if (k.solo && !k.eat && !k.toss) return a.aim[g] === e && this.gap(e, g) < 14 * a.s[e];
      if (k.solo || q.solo && k.hunts) return this.wants(k, q, a.M[e], a.M[g], a.shy[e]);
      if (!q.solo) return true; const v = a.grip[g] >= 0 ? a.grip[g] : a.act[g] === STRIKE ? a.aim[g] : -1; return v >= 0 && a.side[v] === a.side[e] || this.gap(e, g) < 20; }
    // Does one of kind k, weighing m, go for one of kind q, weighing n, by itself?
    wants(k, q, m, n, shy) {
      if (!k.solo) return !q.solo || !!k.hunts && !(shy && q.spray) && !(q.air && !k.fly); if (k.toss) return q === k; if (!k.eat) return false;
      return n <= m * k.eat && n * 2000 >= m && (q !== k || !!k.cannibal) && !(shy && q.spray) && (!k.air || !!q.fly); }
    balls(e, g) { return KINDS[this.a.kind[e]].ball && this.a.M[g] > 4 * this.a.M[e]; }
    find(e) {
      const a = this.a, k = KINDS[a.kind[e]], see = k.see || max(70, a.L[e] * 2); let b = -1, B = 1e9; const x = a.x[e], z = a.z[e];
      const look = r => this.near(x, z, r, g => { if (a.on[g] !== 1 || !this.foe(e, g)) return; let d = this.gap(e, g); if (d > r) return; if (a.held[g] >= this.room(e, g)) d += 200; if (k.toss && a.M[g] > 100) d -= 60; if (k.glue && a.glue[g] > 2.5) d += 60; if (k.ball && this.balls(e, g)) d -= 120; if (k.own && k.fly) d += 25 * this.rnd(); if (a.act[g] === AIR || !k.fly && a.y[g] > a.L[e] * 0.5 + 1) d += 40; if (d < B) { B = d; b = g; } });
      const n = this.nb, i0 = clamp(floor((x + this.W) / 60), 0, n - 1), j0 = clamp(floor((z + this.W) / 60), 0, n - 1), all = this.all, own = k.solo ? null : this.sum[a.side[e]], lone = this.lone, far = i => k.solo ? 0 : all[i] - own[i] + (k.hunts ? lone[i] : 0), any = i => all[i] - (own ? own[i] : 0) + lone[i];
      let close = this.giants.length > 0; const q = Math.ceil((see + 30) / 60); for (let j = max(0, j0 - q); j <= min(n - 1, j0 + q) && !close; j++) for (let i = max(0, i0 - q); i <= min(n - 1, i0 + q); i++) if (any(i + n * j)) { close = true; break; }
      if (close) { look(18); if (b < 0 && a.L[e] < 15 && !k.fly && !k.solo) { look(36); if (b < 0 && this.top < 200) look(see); } else if (b < 0 || k.ball || k.toss) look(see); if (b >= 0) return b; }
      // Out of sight: walk to the nearest patch with enemies. MADE: every colony knows where the others are. A loner knows only what it sees
      if (k.solo) return -1;
      const key = a.side[e] * 512 + i0 + n * j0; let c = this.memo.get(key); if (c === undefined) { let D = 1e9; c = -1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (far(i + n * j)) { const d = hypot(i - i0, j - j0); if (d < D) { D = d; c = i + n * j; } } this.memo.set(key, c); }
      if (c >= 0) { a.px[e] = (c % n + 0.5) * 60 - this.W + (this.rnd() - 0.5) * 50; a.pz[e] = (floor(c / n) + 0.5) * 60 - this.W + (this.rnd() - 0.5) * 50; return -2; } return -1; }

    // ---------- one step ----------
    step(dt) {
      const a = this.a, N = this.top, w = this.fight; this.t += dt; this.grids(); a.held.fill(0, 0, N); a.pull.fill(0, 0, N); a.load.fill(0, 0, N); a.by.fill(-1, 0, N); a.ball.fill(0, 0, N);
      for (let e = 0; e < N; e++) { if (a.on[e] !== 1) { a.grip[e] = -1; continue; } a.fade[e] = 0; const g = a.grip[e]; if (g < 0) continue; if (a.on[g] !== 1 || a.act[g] === AIR) { a.grip[e] = -1; continue; } if ((KINDS[a.kind[e]].ambush || KINDS[a.kind[e]].air) && a.M[g] < a.M[e] && !(a.by[g] >= 0)) a.by[g] = e;   // held up in a mantis's arms, if lighter than the mantis
        a.held[g]++; a.pull[g] += C.PULL * a.S[e] * (KINDS[a.kind[e]].hold || 1); a.load[g] += a.M[e]; if (this.balls(e, g)) a.ball[g] += a.M[e]; }
      for (let e = 0; e < N; e++) if (a.on[e] === 1) this.live1(e, dt, w); else if (a.on[e] === 2) { a.fade[e] += dt; if (a.y[e] > 0) { a.vy[e] -= C.G * dt; a.y[e] = max(0, a.y[e] + a.vy[e] * dt); } }
      for (let q = 1; q >= 0; q--) for (let e = 0; e < N; e++) if (a.on[e] === 1 && (KINDS[a.kind[e]].fly ? 1 : 0) === q) this.stand(e, dt);   // fliers first, then those who hang on them
      this.fly(dt); }

    live1(e, dt, w) {
      const a = this.a, k = KINDS[a.kind[e]], s = a.s[e], r = () => this.rnd(); a.mv[e] *= exp(-dt * 8); if (a.cool[e] > 0) a.cool[e] -= dt;
      this.warm(e, dt, this.heat); if (a.on[e] !== 1) return;
      if (a.glue[e] > 0) { if (a.glue[e] > 2.5) { a.dmg[e] += C.BITE * C.ENGAGE * 2 * w * dt; if (a.dmg[e] > a.end[e]) { this.die(e, a.aim[e] >= 0 && a.side[a.aim[e]] !== a.side[e] && KINDS[a.kind[a.aim[e]]].glue ? a.aim[e] : this.gluer(e), 'glue'); return; } } }   // MADE: how fast glued ants die
      if (k.glue && a.ammo[e] < 6) a.ammo[e] = min(6, a.ammo[e] + dt / 12);   // MADE: a new shot of glue every 12 seconds

      // Thrown: falls by gravity, slowed by the air. LAW
      if (a.act[e] === AIR) { const v = hypot(a.vx[e], a.vy[e], a.vz[e]), q = 0.5 * C.AIR * 1.0 * 0.6 * a.L[e] * a.L[e] * k.wide * v / a.M[e]; a.vx[e] -= q * a.vx[e] * dt; a.vz[e] -= q * a.vz[e] * dt; a.vy[e] -= (C.G + q * a.vy[e]) * dt; a.x[e] += a.vx[e] * dt; a.y[e] += a.vy[e] * dt; a.z[e] += a.vz[e] * dt; if (!a.jump[e]) a.spin[e] += dt * 14; this.keep(e); if (a.y[e] <= 0 && a.jump[e]) { a.y[e] = a.vy[e] = a.spin[e] = 0; a.act[e] = WAIT; a.jump[e] = 0; const g = a.aim[e]; if (k.leap && g >= 0 && a.on[g] === 1 && this.gap(e, g) < a.L[e] * 0.6 && a.y[g] < a.L[e] && r() < 0.7) this.grab(e, g); return; }   // MADE: 7 of 10 leaps catch
        if (a.y[e] <= 0) { a.y[e] = 0; a.act[e] = STUN; a.timer[e] = 1 + r(); a.spin[e] = a.vy[e] = 0; } return; }
      if (a.act[e] === STUN) { if ((a.timer[e] -= dt) > 0) return; a.act[e] = WAIT; if (k.fly && k.lift / s > 1) a.up[e] = 1; }

      // How fast can it move? Muscle (length^2) against weight (length^3): LAW. Then those who hold it, and glue
      const hold = 1 - a.pull[e] / a.S[e], full = 1 - s / k.legs, legs = full > 0 ? max(0, 1 - (1 + a.load[e] / a.M[e]) * s / k.legs) / (1 - 1 / k.legs) : 0, slow = 1 / (1 + a.glue[e] * a.glue[e]), free = clamp(hold, 0, 1) * min(1, legs) * (a.glue[e] > 2.5 ? 0 : slow);
      const canFly = k.fly && (a.M[e] + a.load[e]) * s < k.lift * a.M[e] && a.glue[e] < 1; a.heavy[e] = full <= 0 ? 1 : 0; a.can[e] = canFly ? 1 : 0;
      if (a.act[e] === FLEE) { a.timer[e] -= dt; this.drop(e); if (a.timer[e] <= 0) a.act[e] = WAIT; else { this.walk(e, a.x[e] + (a.x[e] - a.px[e]), a.z[e] + (a.z[e] - a.pz[e]), free * 1.2, dt, canFly); return; } }

      if (k.spray && a.cool[e] <= 0 && a.ammo[e] >= 1) { let g = this.holder(e); if (g < 0 && a.aim[e] >= 0 && a.on[a.aim[e]] === 1 && this.gap(e, a.aim[e]) < 14 * s) g = a.aim[e]; if (g >= 0 && a.side[g] !== a.side[e]) this.spray(e, g); }
      if (k.ambush && a.act[e] === STRIKE) { a.timer[e] -= dt; const g = a.aim[e]; if (a.timer[e] <= 0) { a.act[e] = WAIT; a.cool[e] = 0.8; if (g >= 0 && a.on[g] === 1 && this.gap(e, g) < a.L[e] * 0.5 && r() < 0.8) { a.grip[e] = g; a.up[g] = 0; this.drop(g); a.act[e] = BITE; } } return; }   // MADE: 8 of 10 strikes catch
      if (a.act[e] === EAT) { a.timer[e] -= dt; if (a.timer[e] > 0) { if (k.fly) this.lift(e, canFly, dt); return; } a.act[e] = WAIT; }

      // Biting
      let g = a.grip[e]; if (g >= 0 && a.on[g] !== 1) g = a.grip[e] = -1;   // someone else finished it in this same step
      if (g >= 0) { a.act[e] = BITE; a.hy[e] = a.grip[g] === e && !KINDS[a.kind[g]].fly ? 0 : min(45, a.y[g]); this.stick(e, g, dt);
        if (k.toss && a.M[g] > 60) { if ((a.timer[e] += dt) > 0.7) this.toss(e, g); return; }
        const pinned = a.ball[e] > 1500 ? 0.15 : 1;   // MADE: a hornet deep in the ball has little room to bite
        const n = max(1, a.held[g]), ratio = a.S[e] / a.S[g] / KINDS[a.kind[g]].armor;   // LAW: force and shell both grow with area, so what counts is the ratio of the areas
        let rate = (k.own ? k.own * ratio : C.BITE * C.ENGAGE * w * k.w * (k.venom || 1) * ratio * Math.pow(n, this.gang - 1)) * pinned; if (this.balls(e, g) && a.ball[g] > 1500) rate = 0; if (a.glue[e] > 2.5) rate = 0;
        a.dmg[g] += rate * dt; if (a.dmg[g] >= a.end[g]) { this.die(g, e, 'bite'); a.grip[e] = -1; if (k.rest) { a.act[e] = EAT; a.timer[e] = k.rest * (0.7 + 0.6 * r()); } else a.act[e] = WAIT; return; }
        // It lets go now and then, so that fights move around. MADE
        if (r() < dt * (k.own ? 0.02 : this.balls(e, g) ? 0.004 : 0.03)) { a.grip[e] = -1; a.wait[e] = 0.5; } return; }

      if (a.wait[e] > 0) a.wait[e] -= dt; if ((a.think[e] -= dt) <= 0) { a.think[e] = 0.22 + 0.2 * r(); a.aim[e] = this.find(e); }
      const t = a.aim[e]; if (a.heavy[e]) { a.act[e] = LIE; } else if (t === -1) a.act[e] = WAIT;
      // Held by someone: bite back
      if (a.held[e] > 0 && a.wait[e] <= 0 && !k.glue && r() < dt * 4) { const h = this.holder(e); if (h >= 0 && (this.touch(e, h) || a.M[e] > 8 * a.M[h])) { if (k.ambush && a.M[h] < a.M[e]) { a.aim[e] = h; } this.grab(e, h); return; } }
      if (t === -1) { this.lift(e, canFly, dt); /* MADE: stag beetles stay near the middle, as if there were a sap spot */ if (r() < dt * 0.3) { const w = k.solo ? 420 : 80, B = k.toss ? 90 : k.eat ? 200 : 260; a.px[e] = clamp(a.x[e] + (r() - 0.5) * w, -B, B); a.pz[e] = clamp(a.z[e] + (r() - 0.5) * w, -B, B); a.timer[e] = (k.solo ? 3 : 1) + r(); } if ((a.timer[e] -= dt) > 0) this.walk(e, a.px[e], a.pz[e], free * (k.roam || (k.ambush || !k.solo ? 0.4 : 0.8)), dt, canFly); return; }
      if (t === -2) { a.act[e] = a.heavy[e] ? LIE : GO; this.walk(e, a.px[e], a.pz[e], free * (k.ambush ? 0.6 : 1), dt, canFly); return; }
      if (a.on[t] !== 1) { a.think[e] = 0; return; }
      const gap = this.gap(e, t), toward = a.up[t] ? 0 : hypot(a.x[t] - a.x[e], a.z[t] - a.z[e]);
      if (k.leap && a.cool[e] <= 0 && toward > a.L[e] && toward < min(k.leap ** 2 / C.G, a.L[e] * 5) && a.pull[e] < a.S[e] * 0.5 && a.glue[e] < 1 && !a.heavy[e]) { a.cool[e] = 1.5; this.face(e, a.x[t], a.z[t], 9); this.jump(e, a.x[t] - a.x[e], a.z[t] - a.z[e], sqrt(C.G * toward / 2)); return; }   // LAW: at 45 degrees a leap of length d needs the speed sqrt(g d). MEASURED: leaps of 2 to 5 body lengths
      if (k.snap && a.cool[e] <= 0 && gap < a.L[e] * 0.25 && this.touch(e, t) && a.glue[e] < 1) { a.cool[e] = 1.5; a.dmg[t] += k.snap * a.S[e] / a.S[t] / KINDS[a.kind[t]].armor; if (a.dmg[t] > a.end[t]) { this.die(t, e, 'snap'); return; } if (a.M[t] > 15 * a.M[e]) { this.jump(e, a.x[e] - a.x[t], a.z[e] - a.z[t], 1400, 770); return; } }   // MEASURED: a bounce goes about 22 cm far and 1 to 6 cm high. MADE: how much a snap hurts
      if (k.air && gap < a.L[e] * 0.3 && this.touch(e, t) && a.wait[e] <= 0) { if (r() < k.catch) this.grab(e, t); else a.wait[e] = 1; return; }   // MEASURED: about 92 of 100 tries catch
      if (k.glue) { const reach = this.reach(e); if (gap < reach * 0.9) { this.face(e, a.x[t], a.z[t], dt * 10); if (a.cool[e] <= 0 && a.ammo[e] >= 1 && a.glue[t] < 6) this.shoot(e, t); a.act[e] = BITE; if (a.ammo[e] < 1 && gap < reach * 0.5) this.walk(e, 2 * a.x[e] - a.x[t], 2 * a.z[e] - a.z[t], free, dt); return; } }
      if (k.ambush && a.cool[e] <= 0 && a.y[t] < a.L[e] && gap < a.L[e] * 0.3) { this.face(e, a.x[t], a.z[t], dt * 14); a.act[e] = STRIKE; a.timer[e] = 0.1; return; }   // MEASURED: strikes start at 28 to 106% of the foreleg's length (Tenodera). ESTIMATE: 0.1 s
      if (!k.glue && !k.ambush && gap < max(1.2, a.L[e] * 0.12) && a.wait[e] <= 0 && this.touch(e, t) && a.held[t] < this.room(e, t) && a.glue[e] < 2.5) { if (r() < dt * 12) { this.grab(e, t); if (a.act[t] === EAT && a.M[e] * 3 > a.M[t]) a.act[t] = WAIT; } return; }
      if (!a.up[e] && gap < a.L[e] * 1.5 && a.held[t] >= this.room(e, t)) { this.walk(e, a.x[t], a.z[t], 0, dt); a.act[e] = WAIT; return; }   // no room: wait for a turn
      a.act[e] = a.heavy[e] ? LIE : GO; this.walk(e, a.x[t], a.z[t], free * (k.ambush ? 0.35 : 1), dt, canFly, gap < 40 ? a.y[t] : null); }

    holder(e) { const a = this.a; let h = -1, n = 0; if (!a.held[e]) return -1; this.near(a.x[e], a.z[e], a.rad[e] + 40, q => { if (a.on[q] === 1 && a.grip[q] === e && this.rnd() * ++n < 1) h = q; }); return h; }
    gluer(e) { const a = this.a; let b = -1, B = 80; this.near(a.x[e], a.z[e], 60, q => { if (a.on[q] === 1 && a.side[q] !== a.side[e] && KINDS[a.kind[q]].glue) { const d = this.gap(e, q); if (d < B) { B = d; b = q; } } }); return b; }
    // Can it reach that high? MADE: half a body length for a walker. A flier goes to its enemy's height
    touch(e, t) { const a = this.a; return abs(a.y[e] - a.y[t]) < (a.up[e] ? 8 + a.L[e] * 0.3 : a.L[e] * 0.5); }
    /* What holds it up. A wingless insect is on the ground, on the back of something over 8 times its weight, in a mantis's arms, hanging on a flier,
       or falling. Holding goes from light to heavy only, so nobody can climb on someone who stands on it. LAW: falling is free fall */
    stand(e, dt) {
      const a = this.a, k = KINDS[a.kind[e]], g = a.grip[e] >= 0 && a.on[a.grip[e]] === 1 ? a.grip[e] : -1, b = a.by[e] >= 0 && a.on[a.by[e]] === 1 ? a.by[e] : -1; if (a.act[e] === AIR) return;
      if (b >= 0 && a.grip[b] === e) { a.up[e] = 0; a.vy[e] = 0; const y = max(0, a.y[b] + a.L[b] * (KINDS[a.kind[b]].arm ?? 0.2)); a.y[e] += (y - a.y[e]) * min(1, dt * 14); return; }
      if (g >= 0 && this.balls(e, g)) { a.vy[e] = 0; return; }   // bees in a ball hold on to each other; stick() sets their height
      if (k.fly) { const free = a.act[e] !== STUN && a.act[e] !== EAT; if (!a.can[e]) a.up[e] = 0;
        if (a.can[e] && a.act[e] !== STUN) { const y = a.up[e] && free ? a.hy[e] : 0; a.vy[e] = 0; a.y[e] += (y - a.y[e]) * min(1, dt * (a.up[e] ? 6 : 9)); if (!a.up[e] && a.y[e] < 0.5) a.y[e] = 0; return; } }
      let on = false; if (g >= 0) { const big = a.M[g] > 8 * a.M[e], rides = big && a.oy[e] > 0.45, off = rides ? a.L[g] * (KINDS[a.kind[g]].back || 0.25) : 0;
        if (rides || a.up[g]) { a.cl[e] = min(off, a.cl[e] + k.v * dt); a.y[e] = max(0, a.y[g] + a.cl[e]); a.vy[e] = 0; on = true; } else if (a.y[e] <= 0 && a.y[g] > a.L[e] * 0.5 + 1) a.grip[e] = -1; }
      if (!on && a.y[e] > 0) { const lift = k.fly && a.glue[e] < 1 && a.act[e] !== STUN ? min(0.95, k.lift / a.s[e] * a.M[e] / (a.M[e] + a.load[e])) : 0; a.vy[e] -= C.G * (1 - lift) * dt; a.y[e] += a.vy[e] * dt; if (a.y[e] <= 0) a.y[e] = a.vy[e] = 0; } }   // LAW: too much weight for the wings pulls it down with what the wings cannot hold
    grab(e, t) { const a = this.a; a.grip[e] = t; a.cl[e] = a.y[e] - a.y[t]; a.timer[e] = 0; const c = cos(-a.dir[t]), S = sin(-a.dir[t]); let dx = a.x[e] - a.x[t] || 0.1, dz = a.z[e] - a.z[t] || 0.1; if (a.M[t] > 8 * a.M[e]) { const q = atan2(dz, dx) + (this.rnd() + this.rnd() - 1) * 2.6; dx = cos(q); dz = sin(q); } a.ox[e] = dx * c - dz * S; a.oz[e] = dx * S + dz * c; a.oy[e] = this.rnd(); a.act[e] = BITE; }
    drop(e) { this.a.grip[e] = -1; }
    // Off the ground with this speed; from then on it flies like anything thrown. LAW
    jump(e, dx, dz, v, up = v) { const a = this.a, d = hypot(dx, dz) || 1; a.grip[e] = -1; a.jump[e] = 1; a.act[e] = AIR; a.vx[e] = dx / d * v; a.vz[e] = dz / d * v; a.vy[e] = up; a.y[e] += 0.01; a.mv[e] = 0; }
    face(e, x, z, k) { const a = this.a; let d = atan2(z - a.z[e], x - a.x[e]) - a.dir[e]; d = ((d + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; a.dir[e] += clamp(d, -k, k); return abs(d); }
    lift(e, can, dt, to) { const a = this.a; if (!KINDS[a.kind[e]].fly) return; a.up[e] = can && a.act[e] !== EAT ? 1 : 0; a.hy[e] = to ?? (KINDS[a.kind[e]].high || 22) + 9 * sin(this.t * 2 + a.uid[e]) + a.uid[e] % 13; }   // where it wants to fly; stand() moves it
    walk(e, x, z, f, dt, can = false, y = null) {
      const a = this.a, k = KINDS[a.kind[e]]; this.lift(e, can, dt, y); const v = (a.up[e] ? k.fly : k.v) * f * (k.dash && (this.t + a.uid[e] * 0.61) % 0.5 > 0.38 ? 0 : 1);   // MEASURED: tiger beetles stop for tens of ms to see again. MADE: here 0.12 s in every half second
        // LAW (Hill): animals of one shape run equally fast at any size, until weight takes over
      const off = this.face(e, x, z, dt * (a.up[e] ? 7 : 9)), go = v * dt * max(0.15, cos(min(off, PI / 2))); a.x[e] += cos(a.dir[e]) * go; a.z[e] += sin(a.dir[e]) * go; a.mv[e] = min(1, a.mv[e] + dt * 12) * (v > 1 ? 1 : 0); a.ph[e] += (a.up[e] ? 0.1 : 1) * go / a.L[e] * 9;
      // Bodies do not pass through each other: whoever is lighter gives way
      if (!a.up[e]) { this.push(e); let mx = this.mx, mz = this.mz; const m = hypot(mx, mz), cap = a.L[e] * 6 * dt; if (m > cap) { mx *= cap / m; mz *= cap / m; } a.x[e] += mx; a.z[e] += mz; for (const p of this.stones) { const dx = a.x[e] - p[0], dz = a.z[e] - p[1], R = p[2] + a.rad[e] * 0.7, d = hypot(dx, dz) + 1e-3; if (d < R && a.L[e] < p[2] * 6) { const n = min(R - d, a.L[e] * 12 * dt); a.x[e] += (dx / d - dz / d * 0.6) * n; a.z[e] += (dz / d + dx / d * 0.6) * n; } } }
      else { this.push(e); const mx = this.mx, mz = this.mz; a.x[e] += mx * min(1, dt * 5); a.z[e] += mz * min(1, dt * 5); }
      this.keep(e); }
    push(e) {
      const a = this.a, { x: X, z: Z, rad: Q, M, up, on, grip, team, next } = a, x = X[e], z = Z[e], re = Q[e], fly = up[e], me = M[e], tm = team[e]; let mx = 0, mz = 0;
      const one = q => { if (q === e || on[q] !== 1 || up[q] !== fly) return; const dx = x - X[q], dz = z - Z[q], R = (re + Q[q]) * (fly ? 1 : team[q] === tm ? 0.8 : 0.9), dd = dx * dx + dz * dz; if (dd >= R * R || !fly && grip[q] === e) return; const d = sqrt(dd) + 1e-3, w = (R - d) / d * (fly ? 1 : M[q] / (M[q] + me)); mx += dx * w; mz += dz * w; };
      for (let i = 0; i < this.giants.length; i++) one(this.giants[i]);
      for (let k = 0; k < 2; k++) { const G = k ? this.gb : this.gf, n = k ? this.nb : this.nf, c = k ? 60 : 12, R = re + (k ? 30 : 6), W = this.W, x0 = max(0, floor((x - R + W) / c)), x1 = min(n - 1, floor((x + R + W) / c)), z0 = max(0, floor((z - R + W) / c)), z1 = min(n - 1, floor((z + R + W) / c)); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) for (let q = G[i + n * j]; q >= 0; q = next[q]) one(q); }
      this.mx = mx; this.mz = mz; }
    // A biter hangs on to its victim. Two that bite each other stand still; bees sit in shells around the hornet
    stick(e, g, dt) {
      const a = this.a; let tx, tz, ty; const k = KINDS[a.kind[e]];
      if (this.balls(e, g)) { const n = ++a.fade[g], R = cbrt(3 / (2 * PI) * (a.M[g] + n * a.M[e]) * C.PACK), h = 0.04 + 0.92 * ((n * 0.61803) % 1), q = n * 2.39996, f = sqrt(1 - h * h); tx = a.x[g] + R * f * cos(q); tz = a.z[g] + R * f * sin(q); ty = R * h * 0.9; const m = min(1, dt * 6); a.x[e] += (tx - a.x[e]) * m; a.z[e] += (tz - a.z[e]) * m; a.y[e] += (ty + a.y[g] - a.y[e]) * m; this.face(e, a.x[e] + cos(q + 1.9), a.z[e] + sin(q + 1.9), dt * 8); a.up[e] = 0; a.mv[e] = 0.35; return; }
      if (k.ambush || k.air) { const f = a.L[e] * (k.grasp || 0.45); tx = a.x[e] + cos(a.dir[e]) * f; tz = a.z[e] + sin(a.dir[e]) * f; if (a.M[g] < a.M[e] * 2) { const m = min(1, dt * 14); a.x[g] += (tx - a.x[g]) * m; a.z[g] += (tz - a.z[g]) * m; } return; }
      this.face(e, a.x[g], a.z[g], dt * 8); if (a.grip[g] === e && a.M[e] >= a.M[g] || KINDS[a.kind[g]].ambush && a.grip[g] === e) return;
      const c = cos(a.dir[g]), S = sin(a.dir[g]), l = hypot(a.ox[e], a.oz[e]) + 1e-3, hl = a.L[g] * 0.4, hw = a.L[g] * KINDS[a.kind[g]].wide * 0.55, big = a.M[g] > 8 * a.M[e], ux = a.ox[e] / l, uz = a.oz[e] / l, R = 1 / sqrt((ux / hl) ** 2 + (uz / hw) ** 2), D = big && a.oy[e] > 0.45 ? R * (a.oy[e] - 0.4) * 1.5 : R + a.L[e] * 0.38; tx = a.x[g] + (ux * c - uz * S) * D; tz = a.z[g] + (ux * S + uz * c) * D; const m = min(1, dt * 10); a.x[e] += (tx - a.x[e]) * m; a.z[e] += (tz - a.z[e]) * m; }

    // ---------- the bees' oven, and heat from sprays. LAW: heat in = heat out + warming ----------
    warm(e, dt, w) {
      const a = this.a, T = a.hot[e], b = a.ball[e];
      if (b > 300) { const all = b + a.M[e], R = cbrt(3 / (2 * PI) * all * C.PACK), A = 3 * PI * R * R, P = C.BEE_W * b * clamp((C.BALL_T - T) / 0.5, 0, 1); a.hot[e] += (P - C.HLOSS * A * (T - C.AMB)) / (all * C.CP) * dt * w; if (a.hot[e] > (this.maxT[a.kind[e]] || 0)) this.maxT[a.kind[e]] = a.hot[e];
        if (T > 43) { a.dmg[e] += exp((T - C.HORNET_T) * 1.2) / 120 * w * dt; if (a.dmg[e] > a.end[e]) this.die(e, this.holder(e), 'heat'); } }   // FIT: dead within about 10 minutes
      else if (T > C.AMB + 0.01) { const A = a.L[e] * a.L[e] * 0.8; a.hot[e] -= C.HLOSS * A * (T - C.AMB) / (a.M[e] * C.CP) * dt; if (T > 48) { a.dmg[e] += (T - 48) * 0.05 * dt; if (a.dmg[e] > a.end[e]) this.die(e, -1, 'scalded'); } } }

    // ---------- special weapons ----------
    reach(e) { return 400 * 400 / C.G * 1.0; }   // LAW: v^2 / g, with the MEASURED glue speed of 0.4 m/s: 16 mm
    shoot(e, g) { const a = this.a; a.ammo[e]--; a.cool[e] = 0.9 + 0.5 * this.rnd(); const d = min(this.reach(e), hypot(a.x[g] - a.x[e], a.z[g] - a.z[e])), t = max(0.01, 2 * 400 * sin(0.5 * Math.asin(min(1, d * C.G / 160000))) / C.G); this.shots.push({ x: a.x[e] + cos(a.dir[e]) * a.L[e] * 0.5, z: a.z[e] + sin(a.dir[e]) * a.L[e] * 0.5, y: a.L[e] * 0.25, tx: a.x[g], tz: a.z[g], g, uid: a.uid[g], e, t: 0, T: t, q: a.s[e] ** 3 }); }
    fly(dt) { const a = this.a; for (const s of this.shots) { s.t += dt; if (!s.hit && s.t >= s.T) { s.hit = 1; if (a.on[s.g] === 1 && a.uid[s.g] === s.uid && hypot(a.x[s.g] - s.tx, a.z[s.g] - s.tz) < a.L[s.g] * 0.7 + 3 && this.rnd() < 0.85) { a.glue[s.g] = min(6, a.glue[s.g] + s.q * 3 / a.S[s.g]); } } } this.shots = this.shots.filter(s => s.t < s.T + 0.5); for (const p of this.puffs) p.t += dt; this.puffs = this.puffs.filter(p => p.t < 0.9); }   // MADE: one shot slows an ant, three stop it; bigger insects need more, by area
    spray(e, g) {
      const a = this.a, s = a.s[e], d = atan2(a.z[g] - a.z[e], a.x[g] - a.x[e]), R = 30 * s + a.rad[e], hit = []; a.ammo[e]--; a.cool[e] = 0.7 + 0.5 * this.rnd(); this.puffs.push({ x: a.x[e], z: a.z[e], y: a.y[e] + a.L[e] * 0.2, d, R, t: 0, s });
      this.near(a.x[e], a.z[e], R, q => { if (a.on[q] !== 1 || a.side[q] === a.side[e]) return; const D = hypot(a.x[q] - a.x[e], a.z[q] - a.z[e]); if (D - a.rad[q] > R) return; let o = abs(atan2(a.z[q] - a.z[e], a.x[q] - a.x[e]) - d); if (o > PI) o = 2 * PI - o; if (o < 0.38 + a.rad[q] / max(D, 1) || q === g) hit.push(q); });
      // MADE: a big insect that was sprayed once leaves these beetles alone from then on
      // LAW: 0.3 mg of liquid at 100 C (MEASURED: 0.1 to 0.5 mg a shot) shares its heat with what it hits. ESTIMATE: 6 parts in 10 land
      let area = 0; for (const q of hit) area += a.S[q]; for (const q of hit) { const mg = 0.3 * s ** 3 * 0.6 * a.S[q] / area; a.hot[q] += mg * 4.18 * (100 - a.hot[q]) / (a.M[q] * C.CP + mg * 4.18); if (a.M[q] > 500) a.shy[q] = 1; a.act[q] = FLEE; a.timer[q] = 5 + 6 * this.rnd(); a.px[q] = a.x[e]; a.pz[q] = a.z[e]; a.grip[q] = -1; } this.count(a.team[e], a.kind[e]).sprayed = (this.count(a.team[e], a.kind[e]).sprayed || 0) + hit.length; }
    toss(e, g) { const a = this.a, d = a.dir[e] + PI + (this.rnd() - 0.5), v = 1000 * min(1.6, sqrt(a.M[e] / a.M[g])) * min(1, sqrt(a.S[e] / 131) + 0.2); a.grip[e] = -1; a.timer[e] = 0; a.cool[e] = 1; a.wait[e] = 1; if (a.kind[g] === a.kind[e] && this.rnd() < 0.3) { a.dmg[g] = 0; this.leave(g); return; } if (a.M[g] > a.M[e] * 6) { a.dmg[g] += 0.05; return; } a.dmg[g] += 0.12 * a.S[e] / a.S[g]; if (a.dmg[g] > a.end[g]) this.die(g, e, 'bite'); else a.act[g] = AIR; a.jump[g] = 0; a.grip[g] = -1; a.up[g] = 0; a.y[g] = max(a.y[g], a.L[e] * 0.3); a.vx[g] = cos(d) * v * 0.7; a.vz[g] = sin(d) * v * 0.7; a.vy[g] = v * 0.72; }   // MADE: thrown at 1 m/s if both weigh the same, with equal energy for others

    // One plain sentence about what is going on, from what the insects are really doing
    story() {
      const a = this.a, pair = {}, held = {}; let live = 0, ball = 0, hot = 0, glued = 0, air = 0, flee = 0, bite = 0; for (let e = 0; e < this.top; e++) { if (a.on[e] !== 1) continue; live++; if (a.ball[e] > 1500) { ball++; hot = max(hot, a.hot[e]); } if (a.glue[e] > 2.5) glued++; if (a.act[e] === AIR && !a.jump[e]) air++; if (a.act[e] === FLEE) flee++; const g = a.grip[e]; if (g >= 0 && !this.balls(e, g)) { bite++; const q = a.kind[e] + ':' + a.kind[g]; pair[q] = (pair[q] || 0) + 1; (held[q] = held[q] || new Set()).add(g); } }
      const N = (i, n) => (n === 1 ? 'one ' + KINDS[i].name : KINDS[i].plural).toLowerCase().replace('japanese', 'Japanese'), up = t => t[0].toUpperCase() + t.slice(1); if (!live) return 'Nobody here yet.'; if (this.winner() !== -1) return live === 1 ? 'Only one is left.' : 'Nobody here fights anyone now.';
      if (ball) return `Bees are packed around ${ball === 1 ? 'one enemy' : ball + ' enemies'}. They shiver to heat the ball: ${hot.toFixed(0)} °C now. Hornets die near 46 °C.`; if (glued > 3 && glued * 3 > bite) return `${glued} insects are stuck in termite glue. Stuck ones cannot bite.`; if (flee > 5 && flee * 3 > bite) return `${flee} insects run from the beetles’ hot, stinking spray.`; if (air) return 'A beetle threw someone through the air.';
      const top = Object.keys(pair).sort((x, y) => pair[y] - pair[x])[0]; if (!top) return Object.values(this.tally).some(c => c.live && !KINDS[c.kind].solo) ? 'The colonies are moving toward each other.' : 'Each one walks alone. They fight when they meet.'; const [i, j] = top.split(':').map(Number), n = pair[top], m = held[top].size; return n / m >= 2 ? `${up(N(i, 2))} hang on to ${N(j, m)}, about ${round(n / m)} on each, and bite.` : `${up(N(i, n))} ${n === 1 ? 'is' : 'are'} biting ${N(j, m)}.`; }
    // Where is the fight? The patch with the most (and heaviest) fighters, a little in favor of where we looked before. Only for the camera
    focus(old) {
      const a = this.a, c = 60, W = this.R + 60, n = Math.ceil(2 * W / c), G = new Float32Array(n * n), P = [], T = Array.from({ length: LONE + 1 }, () => [0, 0, 0]); let all = 0;
      for (let e = 0; e < this.top; e++) { if (a.on[e] !== 1) continue; const t = T[a.team[e]], m = 1 + min(5, a.M[e] / 300); t[0] += a.x[e]; t[1] += a.z[e]; t[2]++; all++; if (a.grip[e] < 0 && a.act[e] !== BITE && a.act[e] !== STRIKE && a.act[e] !== AIR && !a.held[e]) continue; P.push(e, m); G[clamp(floor((a.x[e] + W) / c), 0, n - 1) + n * clamp(floor((a.z[e] + W) / c), 0, n - 1)] += m; }
      const fit = (L, x, z) => { L.sort((p, q) => p - q); return { x, z, r: clamp(L[floor(L.length * 0.85)] || 0, 28, 330) }; };
      if (!P.length) { const on = T.filter(t => t[2]); if (!all) return null; let x = 0, z = 0; for (const t of on) { x += t[0] / t[2] / on.length; z += t[1] / t[2] / on.length; } const L = []; for (let e = 0; e < this.top; e++) if (a.on[e] === 1) L.push(hypot(a.x[e] - x, a.z[e] - z)); return { ...fit(L, x, z), fight: false }; }
      let B = -1, x = 0, z = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (let v = max(0, j - 1); v <= min(n - 1, j + 1); v++) for (let u = max(0, i - 1); u <= min(n - 1, i + 1); u++) s += G[u + n * v]; if (!s) continue; const X = (i + 0.5) * c - W, Z = (j + 0.5) * c - W; if (old && hypot(X - old.x, Z - old.z) < 110) s *= 1.5; if (s > B) { B = s; x = X; z = Z; } }
      let L; for (let k = 0; k < 4; k++) { let sx = 0, sz = 0, sm = 0; L = []; for (let q = 0; q < P.length; q += 2) { const e = P[q], d = hypot(a.x[e] - x, a.z[e] - z); if (d > 130) continue; sx += a.x[e] * P[q + 1]; sz += a.z[e] * P[q + 1]; sm += P[q + 1]; L.push(d + a.L[e] * 0.5); } if (!sm) break; x = sx / sm; z = sz / sm; } return { ...fit(L, x, z), fight: true }; }
    // -1: someone here still wants to fight. Otherwise it is over: the color of the only colony left, LONE if only loners are left, -2 if nobody
    winner() {
      const S = new Map(); let solo = 0; for (const c of Object.values(this.tally)) if (c.live > 0) { const k = KINDS[c.kind]; if (k.solo) solo += c.live; else S.set(sideOf(c.team, k), c); } if (S.size > 1) return -1; if (!S.size && !solo) return -2; const one = [...S.values()][0]; if (!solo) return one.team;
      const a = this.a, G = []; for (let e = 0; e < this.top; e++) { if (a.on[e] !== 1) continue; let g = G[a.kind[e]]; if (!g) g = G[a.kind[e]] = { k: KINDS[a.kind[e]], n: 0, lo: 1e12, hi: 0, bold: 0, top: 0 }; g.n++; g.lo = min(g.lo, a.M[e]); g.hi = max(g.hi, a.M[e]); if (!a.shy[e]) g.bold = 1; }
      const L = G.filter(Boolean); for (const p of L) for (const q of L) { if (p === q && (p.n < 2 || !p.k.solo) || !p.k.solo && !q.k.solo) continue; for (const [m, n] of [[p.hi, q.lo], [p.hi, q.hi], [p.lo, q.lo]]) if (this.wants(p.k, q.k, m, n, !p.bold)) return -1; } return one ? one.team : LONE; }
    doing(e) {
      const a = this.a, k = KINDS[a.kind[e]], g = a.grip[e], nm = q => q >= 0 && a.on[q] ? 'a ' + this.name(q) : 'an enemy';
      if (a.on[e] === 2) return 'Dead.'; if (a.ball[e] > 1500) return `Trapped in a ball of ${a.held[e]} bees. It is ${a.hot[e].toFixed(1)} °C in there.`; if (a.act[e] === AIR) return a.jump[e] ? k.leap ? 'Leaping!' : 'Thrown back by the snap of its own jaws.' : 'Flying through the air after a throw.'; if (a.act[e] === STUN) return 'Landed hard. Getting up.'; if (a.act[e] === FLEE) return 'Running from the hot spray.'; if (a.glue[e] > 2.5) return 'Stuck in termite glue. It cannot move.'; if (a.act[e] === STRIKE) return 'Striking!'; if (a.act[e] === EAT) return k.ambush ? 'Eating.' : 'Done with one. Picking the next.';
      const held = a.held[e] ? ` ${a.held[e] === 1 ? 'One enemy hangs' : a.held[e] + ' enemies hang'} on to it.` : ''; if (g >= 0) return (this.balls(e, g) ? `In the ball around ${nm(g)}, shivering to heat it.` : k.toss && a.M[g] > 60 ? `Lifting ${nm(g)} to throw it.` : `Biting ${nm(g)}.`) + held; if (k.glue && a.act[e] === BITE) return a.ammo[e] >= 1 ? 'Shooting glue.' : 'Out of glue. Making more.'; if (a.heavy[e]) return 'Too heavy for its legs at this size. It cannot walk.' + held;
      if (a.pull[e] >= a.S[e]) return 'Held down.' + held; if (a.act[e] === GO) return (a.aim[e] >= 0 ? `Going for ${nm(a.aim[e])}.` : a.up[e] ? 'Flying to the enemy.' : 'Walking to the enemy.') + (a.glue[e] > 0.3 ? ' Slowed by glue.' : '') + held; if (k.solo && a.aim[e] === -1 && !a.held[e]) return k.eat ? k.ambush ? 'Alone. Waiting for something to come close.' : 'Alone, looking for prey.' : k.toss ? 'Walking alone, looking for a rival.' : 'Walking alone. It fights only when attacked.'; return (k.ambush && a.aim[e] !== -1 ? 'Waiting for something to come close.' : 'Looking around.') + held; }
  }
  Object.assign(Sim, { C, KINDS, BY, LONE, ACT: { WAIT, GO, BITE, AIR, STUN, FLEE, STRIKE, EAT, LIE } }); return Sim; });
