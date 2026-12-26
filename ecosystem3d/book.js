/* The record book, and the diary of the one that you follow. Both only watch: they change nothing in the world and use no chance. Everything they say is read from the world. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), { YEAR } = Eco;
  // key, what it is called, how the number is shown
  const RECORDS = [['heavy', 'Heaviest animal', 'kg'], ['old', 'Oldest animal', 'years'], ['young', 'Most young of one animal', ''], ['kills', 'Most kills by one animal', ''], ['line', 'Longest family line', 'generations'], ['herd', 'Most of one species', ''], ['lasting', 'Longest-lasting species', 'years'], ['animals', 'Most animals at once', ''], ['people', 'Most people at once', ''], ['elder', 'Oldest person', 'years'], ['mother', 'Most children of one person', ''], ['age', 'Latest age reached', 'age'], ['died', 'Deadliest day', 'died'], ['hot', 'Hottest day', '°C'], ['cold', 'Coldest day', '°C'], ['beast', 'Most killed by one Vorrgash', ''], ['maw', 'Most killed by one Sweetmaw', '']];
  const ENDS = { slide: 'was buried by a mudslide', wounds: 'died of wounds', fall: 'died in a fall', hunger: 'starved', eaten: 'was eaten', age: 'died of old age', thirst: 'died of thirst', drown: 'drowned', rock: 'was crushed by falling rock', buried: 'was buried by snow', poison: 'ate too much of a poisonous plant', trap: 'was caught by a deadly plant', people: 'was killed by people', plague: 'died of the plague', fire: 'died in a fire', flood: 'drowned in a flood', quake: 'died in an earthquake', volcano: 'was killed by the volcano', lava: 'was caught by lava', meteor: 'was killed by the meteor', tornado: 'was killed by a tornado', storm: 'was killed by the wind', lightning: 'was hit by lightning', hail: 'was killed by hail', cold: 'froze', heat: 'died of the heat', you: 'was killed by you', illness: 'died of an illness or accident', fever: 'died of a fever', childbirth: 'died giving birth', animals: 'was killed by an animal', vorrgash: 'was killed by Vorrgash' };
  function add(w) {
    const { a } = w, total = o => { let t = 0; for (const k in o) t += o[k]; return t; }; w.book = {}; w.watch = null; let was = null;
    const note = (k, v, who) => { const b = w.book[k]; if (v > 0 || k === 'hot' || k === 'cold' || k === 'age') if (!b || (k === 'cold' ? v < b.v : v > b.v)) w.book[k] = { v, who, day: w.day }; };
    const find = id => { for (let i = 0; i < w.n; i++) if (a.id[i] === id) return i; return -1; }, name = i => w.species[a.sp[i]].name;
    // Follow an animal (its id), or a person.
    const NOW = { 13: 'drank its mother\u2019s milk', 14: 'shared a kill with its pack', 15: 'set off for better land', 16: 'went to sleep for the winter' };
    w.follow = (id, person) => { if (id === null) { w.watch = null; return; } w.watch = { id, person: !!person, since: w.day, log: [], young: [], walked: 0, why: null, ended: 0, act: -1, kids: -1, kills: -1, thirst: false, thin: false, grown: null, name: '', age: 0, x: 0, y: 0 }; look(); return w.watch; };
    const say = t => { const L = w.watch.log; if (L.length && L[L.length - 1].t === t) { L[L.length - 1].n++; L[L.length - 1].day = w.day; return; } L.push({ day: w.day, t, n: 1 }); if (L.length > 60) L.shift(); };
    function look() {
      const q = w.watch; if (!q || q.ended) return;
      if (q.person) {
        const p = w.people && w.people.list.find(p => p.id === q.id); if (!p || p.dead) { q.ended = w.day; say((q.why && ENDS[q.why]) || 'is gone'); return; }
        q.name = 'Person'; q.age = p.age; q.walked += Math.hypot(p.x - q.x, p.y - q.y) * (q.kids < 0 ? 0 : 1); q.x = p.x; q.y = p.y; if (q.kids >= 0 && p.kids > q.kids) say('had a child'); q.kids = p.kids; if (p.job && p.job !== q.act) say(p.job); q.act = p.job; if (p.sick > 0 && !q.thin) say('fell ill'); q.thin = p.sick > 0; return;
      }
      const i = find(q.id); if (i < 0 || a.dead[i]) { q.ended = w.day; say((q.why && ENDS[q.why]) || 'is gone'); return; }
      const full = a.m[i] / a.lean[i], grown = a.lean[i] >= Eco.MATURE * a.adult[i], act = a.act[i]; q.name = name(i); q.sp = a.sp[i]; q.age = a.age[i]; q.x = a.x[i]; q.y = a.y[i]; if (q.kids >= 0) q.walked += Math.hypot(a.x[i] - a.px[i], a.y[i] - a.py[i]);
      if (q.kids >= 0 && a.kids[i] > q.kids) say(`had ${a.kids[i] - q.kids} young`); q.kids = a.kids[i]; if (q.kills >= 0 && a.kills[i] > q.kills) say('caught prey'); q.kills = a.kills[i];
      if (q.grown === false && grown) say('is full grown'); q.grown = grown; if (act === 4 && q.act !== 4) say('ran from a hunter'); if (NOW[act] && q.act !== act) say(NOW[act]); if (q.act === 16 && act !== 16) say('woke up'); q.act = act;
      if (w.thirst) { const dry = a.dry[i] / w.bears(i); if (!q.thirst && dry > 0.6) { q.thirst = true; say('is badly thirsty'); } else if (q.thirst && dry < 0.1) { q.thirst = false; say('found water'); } }
      if (!q.thin && full < 0.75) { q.thin = true; say('is starving'); } else if (q.thin && full > 0.95) { q.thin = false; say('is well fed again'); } if (a.sick[i] > 0 && !q.ill) say('caught the plague'); q.ill = a.sick[i] > 0;
    }
    const birth = w.onBirth; w.onBirth = (c, m, f) => { if (birth) birth(c, m, f); const q = w.watch; if (q && !q.person && !q.ended && (a.id[m] === q.id || a.id[f] === q.id) && q.young.length < 200) q.young.push(a.id[c]); };
    w.lookBook = () => {
      const P = w.people; let sum = 0; const best = { heavy: [0, -1], old: [0, -1], young: [0, -1], kills: [0, -1], line: [0, -1] };
      for (let i = 0; i < w.n; i++) if (!a.dead[i]) { sum++; const v = [a.m[i], a.age[i] / YEAR, a.kids[i], a.kills[i], a.gen[i]]; let k = 0; for (const q in best) { if (v[k] > best[q][0]) best[q] = [v[k], i]; k++; } }
      for (const q in best) if (best[q][1] >= 0) note(q, best[q][0], name(best[q][1])); note('animals', sum, ''); for (const s of w.species) if (s.n) { note('herd', s.n, s.name); note('lasting', (w.day - s.since) / YEAR, s.name); }
      if (P) { note('people', P.list.length, ''); for (const p of P.list) { note('elder', p.age / YEAR, ''); note('mother', p.kids, ''); } if (P.camps.length) note('age', P.camps.reduce((m, c) => Math.max(m, Math.floor(c.level)), 0), ''); }
      for (const b of w.beasts || []) note('beast', b.kills + b.people, ''); if (w.maw) { const s = w.sorts[w.maw.id]; note('maw', s.kills - w.maw.k0 + s.folk - w.maw.f0, ''); }
    };
    w.extras.push(() => { const d = total(w.deaths) + (w.people ? total(w.people.deaths) : 0); if (was && was[0] === w.day - 1 && d - was[1] > 1) note('died', d - was[1], ''); was = [w.day, d]; note('hot', w.T, ''); note('cold', w.T, ''); look(); if (w.day % 5 === 0) w.lookBook(); });
  }
  root.EcoBook = { add, RECORDS, ENDS }; if (typeof module !== 'undefined') module.exports = root.EcoBook;
})(typeof window !== 'undefined' ? window : globalThis);
