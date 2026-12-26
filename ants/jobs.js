/* The jobs of ants, added to the World of ants.js. No drawing.
   Every ant in every colony can do the common jobs. The special ones (GIFTS) belong to certain real ants; KINDS says which. A colony keeps its list in col.gifts.
   No ant is told her job: each step she picks one from what she feels, and job(e) only gives a name to what she is doing.
   Everything here pays into the same books: leaves, fungus, seeds, waste and silk are all counted in joules, and builders move real dirt.
   Numbers: MEASURED has a source on the page; MADE was chosen here. */
(function (root) {
  'use strict';
  const { min, max, hypot, atan2, cos, sin, PI, abs, floor, round, log } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const REST = 0, NURSE = 1, DIG = 2, HAUL = 3, FORAGE = 4, HOME = 5, GUARD = 6, FIGHT = 7, RAID = 8, BURY = 9, ROAM = 10, ATTEND = 11, BUILD = 12, CLEAN = 13, MEDIC = 14, FARM = 15, HERD = 16, WEAVE = 17, MILL = 18, FLY = 19;
  const GIFTS = ['majors', 'honey', 'farm', 'weave', 'mill', 'medic'];
  const KINDS = [
    { key: 'garden', name: 'Black garden ant', latin: 'Lasius niger', gifts: [] },
    { key: 'honeypot', name: 'Honeypot ant', latin: 'Myrmecocystus mexicanus', gifts: ['honey'] },
    { key: 'leaf', name: 'Leafcutter ant', latin: 'Atta', gifts: ['farm', 'majors'] },
    { key: 'weaver', name: 'Weaver ant', latin: 'Oecophylla', gifts: ['weave'] },
    { key: 'bighead', name: 'Big-headed ant', latin: 'Pheidole obtusospinosa', gifts: ['majors', 'mill'] },
    { key: 'medic', name: 'Matabele ant', latin: 'Megaponera analis', gifts: ['medic'] },
    { key: 'all', name: 'Dream colony', latin: 'no real ant has all of these jobs', gifts: GIFTS.slice() }];
  // key, name, what she does here, which real ant it comes from, the gift it needs, what to do when nobody has the job now
  const JOBS = [
    ['queen', 'Queen', 'Lays all the eggs.', 'All ants', '', 'This colony has lost its queen.'],
    ['princess', 'Princess', 'A young queen with wings. She can start a new colony.', 'Almost all ants', '', 'Raise young queens. The nest must reach stage 2 first.'],
    ['drone', 'Drone', 'A male with wings. He does no work. He flies away to mate and dies soon after.', 'Almost all ants', '', 'Males hatch now and then in a nest of 30 ants at stage 2.'],
    ['alate', 'Alate', 'Any ant with wings, so every princess and drone. They leave on a warm, dry day.', 'Almost all ants', '', 'There are no princesses or drones now.'],
    ['worker', 'Worker', 'A sister who does whatever needs doing.', 'All ants', '', 'No workers are left.'],
    ['nurse', 'Nurse', 'Feeds the larvae from her own crop. Mostly young ants.', 'All ants', '', 'Nurses need food in their crop. Drop some food.'],
    ['attendant', 'Queen Attendant', 'Stays with the queen, cleans her and feeds her.', 'Many ants', '', 'Wait a little. Well-fed young ants do this.'],
    ['builder', 'Builder', 'Carries dirt back from the pile and builds a wall around the door.', 'Black garden ants build a mound', '', 'Wait a little. There must be dirt outside.'],
    ['excavator', 'Excavator', 'Bites off soil and carries it out.', 'All ants that nest in soil', '', 'They dig when the nest is crowded.'],
    ['sanitation', 'Sanitation Worker', 'Looks for leftovers in the nest and carries them to the trash heap.', 'Best known in leafcutter ants', '', 'Wait a little. Leftovers come from feeding.'],
    ['undertaker', 'Undertaker', 'Carries dead ants to the trash heap.', 'Studied in red ants, Myrmica rubra', '', 'No ant has died in the nest lately.'],
    ['scout', 'Scout', 'Looks for new food where there is no trail.', 'Black garden ants and many others', '', 'Scouts go out when they are hungry.'],
    ['forager', 'Forager', 'Follows a trail or her memory to food and brings it home.', 'All ants', '', 'Drop some food outside.'],
    ['soldier', 'Soldier', 'Bigger and stronger. Quick to fight and often on guard.', 'Ants with more than one worker size', '', 'Soldiers grow from stage 3.'],
    ['major', 'Major', 'A big-headed worker who guards and cracks seeds.', 'Big-headed ants and leafcutter ants', 'majors', 'Some eggs grow into majors from stage 2.'],
    ['super', 'Super Major', 'The biggest worker. She blocks the door with her head.', 'Big-headed ant Pheidole obtusospinosa', 'majors', 'Super majors are rare. They grow from stage 2.'],
    ['doorguard', 'Door Guard', 'Stands in the door itself.', 'Many ants', '', 'Wait a little. Guards take turns.'],
    ['guard', 'Guard', 'Watches the tunnels near the way out.', 'Many ants', '', 'Wait a little. Guards take turns.'],
    ['replete', 'Replete', 'A living food jar. She takes food from full sisters and gives it to hungry ones.', 'Honeypot ants', 'honey', 'Well-fed ants turn into repletes. Drop food.'],
    ['honeypot', 'Honeypot', 'A replete whose belly is more than half full. She hangs from the ceiling.', 'Honeypot ants', 'honey', 'Repletes swell up when there is plenty of food.'],
    ['paramedic', 'Paramedic', 'Carries hurt sisters home and licks their wounds.', 'Matabele ants', 'medic', 'Nobody is hurt now. A spider or a rival would change that.'],
    ['farmer', 'Farmer', 'Grows fungus on cut leaves. The colony eats it.', 'Leafcutter ants', 'farm', 'Wait a little. The garden is near the queen.'],
    ['herder', 'Herder', 'Stays with the aphids, so they do well, and drinks their sugar.', 'Black garden ants keep aphids. Full-time herders are known from wood ants, Formica', '', 'Put aphids on the meadow.'],
    ['weaver', 'Weaver', 'Holds a larva that makes silk and glues leaves into a leaf nest.', 'Weaver ants', 'weave', 'She needs half-grown larvae and an unfinished leaf nest.'],
    ['miller', 'Seed Miller', 'Cracks the seeds in the store, so others can eat.', 'Harvester ants and big-headed ants', 'mill', 'There are no seeds in the store. Drop a seed outside.']
  ].map(([key, name, what, real, gift, none]) => ({ key, name, what, real, gift, none }));
  const K = {
    HONEY: 12,            // MADE: a replete holds 12 times the crop of a sister her size
    REPLETES: 0.22,       // MEASURED: 22 to 25% of a honeypot colony (Conway 1983, read second hand)
    SICK: log(5),         // MEASURED: 80% of untreated hurt ants die within a day (Frank and others 2018)
    WELL: -log(0.9),      // MEASURED there: 10% die when treated
    LICK: 2.5,            // MEASURED there: about an hour of care, on the clock of life
    WOUND: 1 / 3,         // MADE: how often a fight between ants leaves the survivor hurt. An ant that gets away from the spider always is
    LIMP: 0.4,            // MADE: a hurt ant's speed
    MALES: 0.03,          // MADE: share of eggs that become males
    FLY: 13,              // MEASURED: flying ants were seen only above 13 C (Royal Society of Biology)
    LEAF: 0.55, CRUMB: 0.1,   // MADE: of each joule of leaf 55% becomes fungus, 10% waste, the rest heat
    ROT: 0.4,             // MADE: part of the leaves used per day in a tended garden
    BUSH: 600, GROW: 500, // MADE: joules of leaf on a bush, and the most new leaf per day
    SAP: 0.4,             // MADE: a leafcutter drinks up to this part of what she cuts as sap (real ones drink sap; the share here is a guess)
    HULL: 0.1,            // MADE: a tenth of a seed is husk
    WALLS: 14,            // MADE: visits with a larva for one leaf nest
    BLOCK: 0.9            // MADE: how often a super major in the door stops an enemy
  };
  const add = {
    has(col, g) { return !!col.gifts && col.gifts.includes(g); },
    gift(col, g, on = true) { col.gifts = (col.gifts || []).filter(q => q !== g); if (on) col.gifts.push(g); this.setUp(col); },
    kindOf(col) { const g = (col.gifts || []).slice().sort().join(); return KINDS.find(k => k.gifts.slice().sort().join() === g) || null; },
    // What people call what she does. The first is what she does now; the others are what she is
    jobsOf(e) { const a = this.a, t = a.task[e], k = a.kind[e], c = a.carry[e], o = [], col = this.cols[a.col[e]];
      if (k === 2) return ['queen']; if (k === 3) return ['princess', 'alate']; if (k === 4) return ['drone', 'alate']; if (a.cast[e] === 3) return a.crop[e] > 0.5 * this.crop(e) ? ['honeypot', 'replete'] : ['replete'];
      if (t === MEDIC) o.push('paramedic'); else if (t === FARM) o.push('farmer'); else if (t === HERD) o.push('herder'); else if (t === WEAVE || c === 8) o.push('weaver'); else if (t === MILL) o.push('miller'); else if (t === ATTEND) o.push('attendant'); else if (t === BUILD) o.push('builder'); else if (t === CLEAN) o.push('sanitation'); else if (t === BURY) o.push('undertaker'); else if (t === NURSE) o.push('nurse'); else if (t === GUARD) o.push(a.post[e] ? 'doorguard' : 'guard'); else if (t === DIG || t === HAUL) o.push('excavator');
      else if (t === FORAGE) o.push(a.knows[e] || a.place[e] === 1 && col.trail.near(a.x[e], a.z[e]) > 1 ? 'forager' : a.place[e] === 1 ? 'scout' : 'forager'); else if (t === HOME && (c === 2 || c === 6 || c === 7)) o.push('forager');
      if (k === 1) o.push(['soldier', 'major', 'super'][a.cast[e]]); o.push('worker'); return o; },
    jobCount(col) { const a = this.a, n = {}, who = {}; for (const j of JOBS) { n[j.key] = 0; who[j.key] = []; } for (let e = 0; e < this.n; e++) if (a.on[e] && a.col[e] === col.id) for (const k of this.jobsOf(e)) { n[k]++; who[k].push(e); } return { n, who }; },
    cellsApart(i, j) { const A = this.soil.xyz(i), B = this.soil.xyz(j); return abs(A[0] - B[0]) + abs(A[1] - B[1]) + abs(A[2] - B[2]); },
    room(col, kind) { return this.rooms.find(r => r.col === col.id && r.kind === kind); },
    spot(col) { const F = this.soil, N = this.near(col.qcell, 12).filter(i => !F.hole(i % this.W, floor(i / (this.W * this.H)))); return N.length ? N[N.length - 1] : col.qcell; },
    setUp(col) {   // a first bit of fungus comes with the queen: real leafcutter queens bring one
      if (this.has(col, 'farm') && !this.room(col, 'fungus')) { this.rooms.push({ kind: 'fungus', col: col.id, cell: this.spot(col), J: 30, leaf: 20, tended: 0 }); this.brought += 50; }
      if (this.has(col, 'farm') && !this.leaves.some(l => l.col === col.id)) { this.leaves.push({ col: col.id, x: clamp(col.hx + (col.hx < this.W / 2 ? 20 : -20), 5, this.W - 6), z: clamp(col.hz + 9, 4, this.Z - 5), J: K.BUSH }); this.brought += K.BUSH; }
      if (this.has(col, 'weave') && this.tents.filter(t => t.col === col.id).every(t => t.part >= 1) && this.tents.filter(t => t.col === col.id).length < 3) { const n = this.tents.filter(t => t.col === col.id).length, A = 0.5 + n * 0.95; this.tents.push({ col: col.id, x: clamp(col.hx + 15 * cos(A), 5, this.W - 6), z: clamp(col.hz + 13 * sin(A), 4, this.Z - 5), part: 0, J: 0 }); } },
    midden(col) { return [clamp(col.hx + (col.hx < this.W / 2 ? -22 : 22), 5, this.W - 6), clamp(col.hz + 6, 4, this.Z - 5)]; },   // MADE: where the trash heap is. Real ones lie away from the food trails (Hart and Ratnieks 2002)
    crumbs(col, J, cell) { col.waste = (col.waste || 0) + J; if (col.waste < 2) return; this.dead.push({ x: cell % this.W, y: 0, z: 0, cell, top: false, J: col.waste, age: 0, size: 0.4, col: col.id, waste: true }); col.waste = 0; },
    hurtIn(e, sure) { const a = this.a; if (this.arena || !a.on[e] || a.kind[e] > 1 || a.wound[e] !== 0 || !sure && this.rnd() > K.WOUND) return; a.wound[e] = 1; if (a.place[e] === 1 && a.grip[e] < 0) { this.letGo(e); a.knows[e] = 0; this.go(e, HOME); } if (this.watch && a.id[e] === this.watch.id) this.note('Got hurt'); },
    // MADE: while a sister has her, the wound's clock waits. Carrying takes minutes for real ants, but half a day on the clock of life here
    // MADE: helpers notice her from 16 cells (6.4 cm). MEASURED: hurt Matabele ants do call with a scent (Frank and others 2017)
    // Wounds: once a step for each hurt ant. Above 0: open, days left. Below 0: treated
    heal(e, day) { const a = this.a, w = a.wound[e]; if (a.nursed[e]) return; if (this.rnd() < (w > 0 ? K.SICK : K.WELL) * day) { this.die(e, 'wounds'); return; } a.wound[e] = w > 0 ? max(0, w - day) : min(0, w + day); },

    // ---------- choosing ----------
    // The special jobs, in the time she would otherwise rest. MADE: how often each is chosen. True if she picked one
    choose(e, col, f, old) {
      const a = this.a, r = this.rnd, big = a.kind[e] === 1, i = a.cell[e]; let u = r(); const take = (p, t) => (u -= p) < 0 && u + p >= 0 ? (this.go(e, t), true) : false;
      if (big) return a.cast[e] === 1 && this.has(col, 'mill') && this.store(col) && take(0.3, MILL);
      if (this.has(col, 'honey') && f > 0.7 && a.cast[e] === 0 && a.age[e] > 5 && r() < 0.05 * (1 - (col.repletes || 0) / (K.REPLETES * max(12, col.helpers || 1))) * (a.size[e] > col.genes.size ? 1 : 0.2)) { a.cast[e] = 3; a.post[e] = 0; this.go(e, HOME); if (this.watch && a.id[e] === this.watch.id) this.note('Became a living food jar'); return true; }
      if (f > 0.35 && take(0.12 * (1.4 - old), ATTEND)) return true;
      if (take(0.035, CLEAN)) return true;
      if (f > 0.35 && this.temp > 10 && !(this.raining > 0) && take(0.06, BUILD)) return true;
      if (this.has(col, 'farm') && take(0.12, FARM)) return true;
      if (this.has(col, 'mill') && f < 0.8 && this.store(col) && take(0.12, MILL)) return true;
      if (this.has(col, 'weave') && this.temp > 10 && this.tents.some(t => t.col === col.id && t.part < 1) && take(0.07, WEAVE)) return true;
      return false; },
    // A hungry ant goes to the stores of the nest first
    larder(e, col, f) { if (f > 0.5 || this.rnd() > 0.5) return false; const g = this.has(col, 'farm') && this.room(col, 'fungus'); if (g && g.J > 20) { this.go(e, FARM); return true; } if (this.has(col, 'mill') && this.store(col)) { this.go(e, MILL); return true; } return false; },
    store(col) { const s = this.room(col, 'seeds'); return s && s.J > 0.5 ? s : null; },
    // Winged ants wait in the nest until a warm dry day
    wings(e) { const a = this.a; if (this.flight > 0 && (a.kind[e] === 4 ? a.age[e] > 1 : this.flyAll) && this.temp >= K.FLY) { this.go(e, FLY); return; } a.wait[e] = 2 + 4 * this.rnd(); },
    flyDay(all) { this.flight = 1; this.flyAll = !!all; const a = this.a; for (let e = 0; e < this.n; e++) if (a.on[e] && a.kind[e] > 2 && a.place[e] === 0) a.wait[e] = 0; this.say('good', all ? 'Flying ant day! The drones and all the princesses leave to mate.' : 'Flying ant day! The drones leave to mate.'); },

    // ---------- in the nest. Returns 0: walk on by the old rules, 1: done for this step, 2: walk out, 3: walk to the queen ----------
    duty(e, dt, i, col) {
      const a = this.a, r = this.rnd, s = this.soil, t = a.task[e], c = a.carry[e], me = this.watch && a.id[e] === this.watch.id;
      if (a.cast[e] === 3) { if (s.water[i] > 0.6) { a.post[e] = 0; return 0; } if (a.post[e]) { a.task[e] = REST; return 1; } if (col.home[i] > 0.25 && this.packed[i] < 3 && !s.hole(i % this.W, floor(i / (this.W * this.H))) || a.trip[e] > 60) { a.post[e] = 1; return 1; } return 3; }
      if (a.pat[e] >= 0) return this.care(e, dt, col);
      if (c === 0 && a.kind[e] === 0 && t !== FORAGE && this.has(col, 'medic') && r() < 0.8 * dt) for (let q = this.inNest[i]; q >= 0; q = this.nxt[q]) if (q !== e && a.on[q] && a.wound[q] > 0 && a.col[q] === a.col[e] && !a.nursed[q]) { a.pat[e] = q; a.nursed[q] = 1; this.go(e, MEDIC); return 1; }
      if (t === HOME && c >= 6) { if (col.home[i] < 0.15 && a.trip[e] < 60) return 3;
        if (c === 8) { const b = this.lay(col); b.kind = a.fz[e]; b.cast = 0; b.full = this.C.BODY * Math.pow(col.genes.size * (b.kind ? 1.45 : 1), 3); b.dev = a.fx[e]; b.E = a.load[e]; }
        else { const kind = c === 6 ? 'fungus' : 'seeds'; let g = this.room(col, kind); if (!g) { g = { kind, col: col.id, cell: this.spot(col), J: 0, leaf: 0, tended: 0 }; this.rooms.push(g); } if (c === 6) g.leaf += a.load[e]; else g.J += a.load[e]; if (me) this.note(c === 6 ? 'Put a leaf in the garden' : 'Put a seed in the store'); }
        a.carry[e] = a.load[e] = 0; this.go(e, a.knows[e] && r() < 0.6 ? FORAGE : REST); return 1; }
      if (t === FLY) { if (!(this.flight > 0)) { this.go(e, REST); return 1; } return 2; }
      if (t === ATTEND) { const q = this.queenOf(col); if (a.trip[e] > 40 || q === undefined) { this.go(e, REST); return 1; } if (a.place[q] !== 0 || this.cellsApart(i, a.cell[q]) > 1) return 3;
        const cap = this.crop(q), J = min(0.3 * a.crop[e], cap - a.crop[q]); if (r() < 0.4 * dt && a.crop[e] > 0.3 * this.crop(e) && a.crop[q] < 0.95 * cap && J > 0) { a.crop[e] -= J; a.crop[q] += J; if (me) this.note('Fed the queen'); } return 1; }
      if (t === BUILD) { if (a.trip[e] > 60) { this.go(e, REST); return 1; } return 2; }
      if (t === CLEAN) { if (c === 5) return 2; if (a.trip[e] > 25) { this.go(e, REST); return 1; } return this.pickUp(e, i) ? 1 : 0; }
      if (t === FARM || t === MILL) { const g = t === FARM ? this.room(col, 'fungus') : this.store(col); if (!g || a.trip[e] > 30) { this.go(e, REST); return 1; } if (this.cellsApart(i, g.cell) > 2) return 3;
        if (r() > 0.4 * dt) return 1; const want = this.crop(e) - a.crop[e]; if (t === FARM) { g.tended = 1; const J = clamp(min(want, 4, g.J - 12), 0, 4); g.J -= J; a.crop[e] += J; col.ate += J; if (me) this.note('Cared for the fungus'); } else { const J = min(want, 3, g.J); g.J -= J; a.crop[e] += J * (1 - K.HULL); col.ate += J * (1 - K.HULL); this.crumbs(col, J * K.HULL, i); a.wait[e] = 2; if (me) this.note('Cracked a seed'); if (want < 0.5) this.go(e, REST); } return 1; }
      if (t === WEAVE) { if (c === 8) return 2; if (a.trip[e] > 40) { this.go(e, REST); return 1; }
        for (let b = this.bhead[i]; b >= 0; b = this.brood[b].next) { const B = this.brood[b]; if (B.col === col.id && B.kind < 2 && B.dev > 0.25 && B.dev < 0.75) { a.carry[e] = 8; a.load[e] = B.E; a.fx[e] = B.dev; a.fz[e] = B.kind; a.knows[e] = 0; this.brood.splice(b, 1); this.rehash(); if (me) this.note('Took a larva to make silk'); return 1; } } return 3; }
      return 0; },
    pickUp(e, i) { const a = this.a; if (a.kind[e] > 1) return false; for (let q = 0; q < this.dead.length; q++) { const d = this.dead[q]; if (!d.top && d.cell === i && this.rnd() < 0.5) { this.dead.splice(q, 1); a.carry[e] = d.waste || d.brood ? 5 : 3; a.load[e] = d.J; this.go(e, a.carry[e] === 5 ? CLEAN : BURY); return true; } } return false; },
    // Carry a hurt sister home, then lick the wound
    care(e, dt, col) { const a = this.a, q = a.pat[e]; if (q >= this.n || !a.on[q] || a.wound[q] <= 0 || a.place[q] === 2 || a.trip[e] > 90) { if (q < this.n) a.nursed[q] = 0; a.pat[e] = -1; this.go(e, a.place[e] === 1 ? HOME : REST); return 1; }
      a.wait[q] = 1; const top = a.place[e] === 1; if (a.fy[e]) { a.place[q] = a.place[e]; a.cell[q] = a.cell[e]; a.from[q] = a.from[e]; a.x[q] = a.x[e]; a.y[q] = a.y[e]; a.z[q] = a.z[e]; a.dir[q] = a.dir[e]; a.hx[q] = a.hx[e]; a.hz[q] = a.hz[e]; if (top) return 0; if (col.home[a.cell[e]] < 0.02 && a.trip[e] < 45) return 3; a.fy[e] = 0; a.lick[e] = 0; }
      a.lick[e] += dt; if (a.lick[e] >= K.LICK) { a.wound[q] = -1; a.nursed[q] = 0; a.wait[q] = 0; a.pat[e] = -1; col.saved = (col.saved || 0) + 1; if (this.watch && a.id[e] === this.watch.id) this.note('Cleaned a hurt sister\'s wound'); if (this.watch && a.id[q] === this.watch.id) this.note('A sister cleaned her wound'); this.go(e, REST); } return 1; },

    // ---------- outside. True when the step is done ----------
    outdoors(e, dt, x, z, col) {
      const a = this.a, r = this.rnd, s = this.soil, t = a.task[e], hx = a.hx[e] + 0.5, hz = a.hz[e] + 0.5, away = hypot(x - hx, z - hz), me = this.watch && a.id[e] === this.watch.id;
      const to = (X, Z, push = 2) => { a.dir[e] = root2.steer({ x, z, dir: a.dir[e] }, () => 0, (u, v) => u < 0.6 || v < 0.6 || u > this.W - 0.6 || v > this.Z - 0.6, r, 20, atan2(Z - z, X - x), push, 0.5); this.walk(e, dt); return true; };
      if (t === FLY) { if (a.up[e] === 0 && a.trip[e] < 3) { to(x + (x - hx), z + (z - hz) + 0.1); return true; } if (a.up[e] === 0) { if (me) this.note('Took off'); a.dir[e] = r() * 2 * PI; } a.up[e] += (1.5 + 0.2 * a.up[e]) * dt; a.dir[e] += (r() - 0.5) * 0.5; const v = 4 * dt; a.x[e] = clamp(x + cos(a.dir[e]) * v, 1, this.W - 1); a.z[e] = clamp(z + sin(a.dir[e]) * v, 1, this.Z - 1);
        if (a.up[e] > 26) { this.lost += a.crop[e] + a.fat[e] + this.body(e); a.on[e] = 0; col.flown = (col.flown || 0) + 1; if (me) { this.watch.end = { why: 'flew', t: this.t, age: a.age[e] }; this.note('Flew away to mate'); } } return true; }
      if (a.pat[e] >= 0) { if (this.care(e, dt, col) === 1) return true; return this.goIn(e, x, z, away) || to(hx, hz); }
      if (this.anyHurt && a.kind[e] === 0 && a.carry[e] === 0 && a.wound[e] <= 0 && t !== HERD && this.has(col, 'medic')) { let b = -1, d = 16; for (let q = 0; q < this.n; q++) if (a.on[q] && a.wound[q] > 0 && a.place[q] === 1 && a.col[q] === a.col[e] && !a.nursed[q] && a.grip[q] < 0) { const D = hypot(a.x[q] - x, a.z[q] - z); if (D < 3) a.wait[q] = 1; if (D < d) { d = D; b = q; } } if (b >= 0) { if (d < 1) { a.pat[e] = b; a.nursed[b] = 1; a.fy[e] = 1; a.grip[b] = -1; this.go(e, MEDIC); if (me) this.note('Picked up a hurt sister'); return true; } a.task[e] = MEDIC; return to(a.x[b], a.z[b], 4); } }
      if (t === MEDIC) { this.go(e, HOME); return false; }
      if (t === BURY || t === CLEAN) { const [X, Z] = this.midden(col); if (!a.carry[e]) { this.go(e, HOME); return false; } if (hypot(X - x, Z - z) < 2.5 || a.trip[e] > 60) { this.dead.push({ x, y: 0, z, cell: 0, top: true, J: a.load[e], age: 0, size: t === CLEAN ? 0.4 : 0.9, col: a.col[e], waste: t === CLEAN }); a.carry[e] = a.load[e] = 0; this.go(e, HOME); return true; } return to(X, Z, 1.5); }
      if (t === BUILD) { const c = floor(x) + this.W * floor(z), h = s.heap[c] || 0;
        if (a.carry[e] !== 1) { if (a.trip[e] > 40) { this.go(e, HOME); return false; } if (away > 7 && h > 0 && r() < 0.8 * dt) { const k = s.takeHeap(c); if (k) { a.carry[e] = 1; a.load[e] = k; a.wait[e] = 1; a.trip[e] = 0; if (me) this.note('Took dirt from the pile to build'); } return true; } return to(x + (x - hx) + 0.1, z + (z - hz) + 0.1, 0.4); }
        if (away < 6.5 && away > 4 && !s.hole(floor(x), floor(z)) && r() < (0.2 + min(0.6, 0.15 * h)) * dt * 3 || a.trip[e] > 40) { s.drop(x, z, a.load[e]); a.carry[e] = a.load[e] = 0; if (me) this.note('Added dirt to the wall'); this.go(e, HOME); return true; } if (away < 4.5) return to(x + (x - hx) + 0.1, z + (z - hz), 1.5); return to(hx, hz, 1.5); }
      if (t === HERD) { let p = null, d = 9; for (const q of this.plants) { const D = hypot(q.x - x, q.z - z); if (D < d) { d = D; p = q; } } if (!p || a.trip[e] > 45) { this.go(e, HOME); return false; } p.tended = 1; if (d > 1.8) return to(p.x, p.z, 2); if (r() < 0.5) return true; return to(p.x + (z - p.z), p.z - (x - p.x), 1); }
      if (t === WEAVE) { const T = this.tents.find(q => q.col === col.id && q.part < 1); if (a.carry[e] !== 8 || !T || a.trip[e] > 70) { this.go(e, HOME); return false; } if (hypot(T.x - x, T.z - z) > 1.5) return to(T.x, T.z, 2.5);
        const J = min(0.05, a.load[e]); a.load[e] -= J; T.J += J; T.part = min(1, T.part + 1 / K.WALLS); a.wait[e] = 5; if (me) this.note('Glued leaves with silk'); this.go(e, HOME); a.wait[e] = 5; if (T.part >= 1) this.say('good', 'The weavers finished a leaf nest.', [T.x, 0, T.z, true]); return true; }
      if (t === FORAGE && a.carry[e] === 0) {
        if (this.has(col, 'farm')) for (const l of this.leaves) if (l.J > 6) { const d = hypot(l.x - x, l.z - z); if (d < 2) return this.cut(e, l, 6, x, z, hx, hz); if (d < 2.2 + 1.8 * a.smell[e]) return to(l.x, l.z, 5); }
        if (this.has(col, 'mill')) for (const f of this.food) if (f.kind === 'seed' && f.J > 1) { const d = hypot(f.x - x, f.z - z); if (d < 1.3) return this.cut(e, f, 7, x, z, hx, hz); } }
      return false; },
    cut(e, f, code, x, z, hx, hz) { const a = this.a, col = this.cols[a.col[e]], J = min(f.J, this.C.CROP * 1.2 * a.size[e] ** 3); f.J -= J; const sip = min(J * K.SAP, this.crop(e) - a.crop[e]); a.crop[e] += sip; a.carry[e] = code; a.load[e] = J - sip; col.ate += sip; a.knows[e] = f.J > J ? 1 : 0; a.fx[e] = f.x; a.fz[e] = f.z; this.go(e, HOME); a.wait[e] = 2; a.dir[e] = atan2(hz - z, hx - x); if (this.watch && a.id[e] === this.watch.id) this.note(code === 6 ? 'Cut a piece of leaf' : 'Picked up a piece of seed'); return true; },
    goIn(e, x, z, away) { const a = this.a; if (away > 2.2 && a.trip[e] < 60) return false; const h = this.door(e, x, z); if (h < 0) return false; a.place[e] = 0; a.cell[e] = a.from[e] = h; [a.x[e], a.y[e], a.z[e]] = this.soil.xyz(h); a.trip[e] = 0; return true; },
    // An enemy at a door where a super major stands
    blocked(e, h) { const a = this.a, team = this.cols[a.col[e]].team; for (let q = this.inNest[h]; q >= 0; q = this.nxt[q]) if (a.on[q] && a.cast[q] === 2 && a.task[q] === GUARD && this.cols[a.col[q]].team !== team && this.rnd() < K.BLOCK) return true; return false; },

    // ---------- once a second ----------
    chores(d) {
      const r = this.rnd, F = this.soil; let hurt = 0; const a = this.a; for (let e = 0; e < this.n; e++) if (a.on[e] && a.wound[e] > 0) hurt = 1; this.anyHurt = hurt;
      for (const g of this.rooms) { const col = this.cols[g.col]; if (!F.free(g.cell) || this.cellsApart(g.cell, col.qcell) > 9) g.cell = this.spot(col); if (g.kind !== 'fungus') continue;
        const J = g.leaf * (1 - Math.exp(-K.ROT * d)) * (g.tended > 0 ? 1 : 0.1) * (g.J > 900 ? 0 : 1); g.leaf -= J; g.J += J * K.LEAF; this.crumbs(col, J * K.CRUMB, g.cell); this.heat += J * (1 - K.LEAF - K.CRUMB); if (!(g.tended > 0)) { const L = g.J > 5 ? g.J * 0.05 * d : 0; g.J -= L; this.heat += L; } g.tended = max(0, g.tended - d); }
      for (const l of this.leaves) { const J = this.temp > 8 ? min(K.GROW * d, K.BUSH - l.J) : 0; l.J += J; this.brought += J; }
      if (this.flight > 0) { this.flight -= d; if (this.flight <= 0) this.flyAll = false; }
      else if (this.temp >= 18 && !(this.raining > 0) && r() < d / 5) { for (let e = 0; e < this.n; e++) if (a.on[e] && a.kind[e] === 4 && a.age[e] > 2) { this.flyDay(false); break; } }   // MADE: how often, and the 18 C
      for (const c of this.cols) { let n = 0; if (this.has(c, 'honey')) for (let e = 0; e < this.n; e++) if (a.on[e] && a.cast[e] === 3 && a.col[e] === c.id) n++; c.repletes = n; if (c.gifts && c.gifts.length && !c.gone) this.setUp(c); } },
    whyJob(e) { const a = this.a, t = a.task[e], c = a.carry[e], out = a.place[e] === 1, f = round(100 * a.crop[e] / this.crop(e));
      if (a.kind[e] === 4) return t === FLY ? [a.up[e] > 0 ? 'Flying away' : 'On his way to fly', 'It is warm and dry. He leaves to mate with a queen from another nest.'] : ['Waiting', 'He does no work. He waits for a warm, dry day to fly.']; if (a.kind[e] === 3 && t === FLY) return [a.up[e] > 0 ? 'Flying away' : 'On her way to fly', 'She leaves to mate and start her own nest.'];
      if (a.cast[e] === 3) return [a.post[e] ? 'Storing food' : 'Looking for a place to hang', `Her belly is ${f}% full. She holds as much as ${K.HONEY} sisters.`];
      if (t === MEDIC) return a.pat[e] < 0 ? ['Going to a hurt sister', 'She saw her nearby.'] : a.fy[e] ? ['Carrying a hurt sister', 'At home she can clean the wound.'] : ['Licking a wound', 'In Matabele ants this cut deaths from 80 to 10 in 100.'];
      if (a.wound[e] > 0) return ['Hurt', 'She was bitten and limps. Without care most hurt ants die within a day.'];
      if (t === ATTEND) return ['Looking after the queen', 'She cleans and feeds her.']; if (t === BUILD) return c === 1 ? ['Building', 'She puts dirt where other dirt already lies near the door.'] : ['Fetching dirt to build', 'The wall around the door needs dirt from the pile.']; if (t === CLEAN) return c ? ['Taking out the trash', 'She carries it to the heap, away from the nest.'] : ['Looking for trash', 'Leftovers rot, so they must go.'];
      if (t === FARM) return ['Farming fungus', 'It grows on the leaves, and only if someone looks after it.']; if (t === MILL) return ['Cracking seeds', 'Inside is food for everyone.']; if (t === HERD) return ['Herding aphids', 'Aphids do better with ants around.'];
      if (t === WEAVE || c === 8) return c === 8 ? t === HOME ? ['Carrying the larva home', 'It has given its silk and still has to grow up.'] : ['Carrying a larva to the leaf nest', 'Only larvae can make silk.'] : ['Looking for a larva', 'She needs one that is half grown.'];
      if (c === 6) return ['Carrying a leaf home', 'The fungus grows on it.']; if (c === 7) return ['Carrying a seed home', 'It goes into the store to be cracked.']; if (t === GUARD && a.post[e]) return !this.soil.hole(a.cell[e] % this.W, floor(a.cell[e] / (this.W * this.H))) || floor(a.cell[e] / this.W) % this.H < this.H - 1 ? ['Going to guard the door', 'She walks toward the fresh air.'] : ['Standing in the door', a.cast[e] === 2 ? 'Her big head blocks the way in.' : 'She checks who comes in.']; return null; }
  };
  let root2;
  const install = World => { root2 = World.Trails; Object.assign(World.prototype, add); Object.assign(World, { JOBS, KINDS, GIFTS, JOBNUM: K }); return World; };
  if (typeof module !== 'undefined') module.exports = install; else install(root.AntWorld);
})(typeof self !== 'undefined' ? self : this);
