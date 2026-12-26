/* The story of a world: what happened in it, in a few short chapters. It only watches. It changes nothing and uses no chance.
   Every sentence is made from counts and events of this world, so it says nothing that did not happen. CHOSEN: which events are worth telling, how the time is cut into chapters, and the names of the chapters. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), { YEAR } = Eco, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WHY = { slide: 'mudslides', wounds: 'wounds', fall: 'falls', hunger: 'hunger', eaten: 'hunters', age: 'old age', thirst: 'thirst', people: 'people', cold: 'the cold', heat: 'the heat', plague: 'the plague', fire: 'fire', flood: 'floods', drown: 'drowning', rock: 'falling rock', buried: 'snow that buried them', quake: 'earthquakes', volcano: 'the volcano', lava: 'lava', meteor: 'meteors', tornado: 'tornadoes', poison: 'poisonous plants', trap: 'the deadly plant', storm: 'storms', lightning: 'lightning', hail: 'hail', vorrgash: 'Vorrgash', animals: 'animals', plants: 'the deadly plant', you: 'you' };
  const comma = v => Math.round(v).toLocaleString('en-US'), many = (n, one, more) => `${comma(n)} ${n === 1 ? one : more}`, list = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1];
  const when = d => `${MONTHS[Math.floor((d % YEAR) / YEAR * 12)]}, year ${comma(Math.floor(d / YEAR) + 1)}`, span = d => d < 60 ? many(d, 'day', 'days') : d < 2 * YEAR ? many(d / 30.4, 'month', 'months') : comma(d / YEAR) + ' years';
  // How much an event counts for the story: the first line that fits. 0 is left out.
  const WEIGHT = [[/has calmed|It killed 0\b|killed 0\.|\b0 drowned|has started\.$|harvest|set off to found|small camp has joined|fever|stands empty|died out/i, 0], [/jumped ahead/, 9], [/You killed all|Life is back|Only one side|Nobody is left/, 9], [/^Vorrgash|^Sweetmaw/, 7], [/volcano|meteor/i, 6], [/new age|older age/, 5], [/earthquake|tornado|lava has gone hard|fire is out/i, 4], [/tamed|people have (arrived|come)/i, 4], [/split in two|no longer breed/, 3], [/killed a person/, 1]];
  const weigh = t => { const q = WEIGHT.find(q => q[0].test(t)); let v = q ? q[1] : 2; const n = /(?:It|and|shock.*?) killed ([\d,]+)/.exec(t); if (v && n) v += Math.min(3, Math.log10(1 + +n[1].replace(/,/g, ''))); return v; };
  const tame = s => s.toLowerCase().replace('african', 'African'), aan = s => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
  // More than one of a kind.
  const more = (s, n = 2) => n === 1 || /(deer|moose|elk|bison|sheep|fish)$/.test(s) ? s : /mouse$/.test(s) ? s.replace(/mouse$/, 'mice') : /(ox|sh|ch|s|x)$/.test(s) ? s + 'es' : /[^aeiou]y$/.test(s) ? s.slice(0, -1) + 'ies' : /(wol|cal)f$/.test(s) ? s.slice(0, -1) + 'ves' : s + 's';
  // The first sentence, and how many it killed. The rest of the news is measurements.
  const brief = t => { const L = t.split(/(?<=[.!]) (?=[A-Z])/); return /^(A |An |The fire|The lava|The rampage)/.test(t) ? L.filter((s, k) => !k || /killed|drowned|have left/.test(s)).join(' ') : t; };
  function add(w) {
    w.story = null; const total = o => { let t = 0; for (const k in o) t += o[k]; return t; };
    const look = () => { const kinds = w.species.filter(s => s.n).sort((p, q) => q.n - p.n), P = w.people; return { day: w.day, n: w.n, kinds: kinds.length, p: P ? P.list.length : 0, camps: P ? P.camps.length : 0, top: kinds.slice(0, 3).map(s => [s.id, s.n]), last: kinds.length === 1 ? kinds[0].id : null, why: Object.assign({}, w.deaths), pwhy: P ? Object.assign({}, P.deaths) : {} }; };
    // Called when a world has been filled. Without it, the story starts on the first day that is worked out.
    w.beginStory = (name, says) => { w.story = { name: name || null, says: says || null, gap: 15, seen: [look()], events: [], over: null, ends: 0 }; };
    w.onNews = t => { const st = w.story; if (!st) return; const v = weigh(t); if (!v) return; st.events.push({ day: w.day, t, v }); if (st.events.length > 300) { let k = 0; st.events.forEach((e, i) => { if (e.v < st.events[k].v) k = i; }); st.events.splice(k, 1); } };
    w.extras.push(() => {
      if (!w.story) w.beginStory(); const st = w.story, last = st.seen[st.seen.length - 1], empty = !w.n && !(w.people && w.people.list.length) && !(w.beasts && w.beasts.length);
      if (empty && !st.over && st.seen.some(q => q.n + q.p > 0)) { st.over = w.day; st.ends++; st.seen.push(look()); } else if (!empty && st.over) st.over = null;
      if (w.day - last.day >= st.gap && !st.over) { st.seen.push(look()); if (st.seen.length > 260) { st.seen = st.seen.filter((_, i) => i % 2 === 0); st.gap *= 2; } }
      if (w.n && w.n < 4) { let s = w.species.filter(s => s.n); if (s.length === 1) st.lastKind = s[0].name; }
    });
    const low = s => tame(s.name), nameOf = id => low(w.species[id]);
    const causes = (a, b) => { const o = {}; for (const k in b) { const d = b[k] - (a[k] || 0); if (d > 0) o[k] = d; } return Object.entries(o).sort((p, q) => q[1] - p[1]); };
    // The story as it is now: { title, parts: [{ head, from, to, text: [], id }], over }. id is the species for the picture, or null.
    w.tellStory = () => {
      if (!w.story) w.beginStory(); const st = w.story, now = look(), S = st.seen.filter(q => q.day < now.day).concat([now]), a0 = S[0], long = now.day - a0.day, used = new Set(), parts = [];
      const first = a0.top.map(([id, n]) => `${comma(n)} ${more(nameOf(id), n)}`), begin = [];
      if (st.says) begin.push(st.says); begin.push(a0.n || a0.p ? `It began in ${when(a0.day)} with ${list([a0.n ? many(a0.n, 'animal', 'animals') + ' of ' + many(a0.kinds, 'species', 'species') : '', a0.p ? many(a0.p, 'person', 'people') : ''].filter(Boolean))}.` : `It began in ${when(a0.day)} without a single animal.`); if (first.length > 1) begin.push(`The most common were ${list(first)}.`);
      parts.push({ head: 'How it began', from: a0.day, to: a0.day, text: begin, id: a0.top.length ? a0.top[0][0] : null });
      // Equal pieces of time, more of them in a longer story. A piece that has only one look at the world is joined with the next.
      const pieces = long < 20 ? (long > 0 ? 1 : 0) : long < 0.7 * YEAR ? 2 : long < 4 * YEAR ? 3 : long < 30 * YEAR ? 4 : 5; let A = a0;
      for (let k = 1; k <= pieces; k++) {
        const end = a0.day + long * k / pieces, B = k === pieces ? now : S.filter(q => q.day <= end).pop(); if (!B || B.day <= A.day) continue;
        const mid = S.filter(q => q.day >= A.day && q.day <= B.day), high = mid.reduce((m, q) => q.n > m.n ? q : m, A), least = mid.reduce((m, q) => q.n < m.n ? q : m, A), ev = st.events.filter(e => e.day > A.day && e.day <= B.day), D = causes(A.why, B.why), dead = D.reduce((t, d) => t + d[1], 0), jump = ev.some(e => /jumped ahead/.test(e.t));
        const gone = w.species.filter(s => !s.n && s.gone > A.day && s.gone <= B.day && s.peak >= 6), came = w.species.filter(s => s.since > A.day && s.since <= B.day && s.peak >= 6), top = B.top[0], text = [];
        const rose = A.n > 0 ? B.n / A.n : B.n ? 9 : 1, words = A.n === B.n ? `The number of animals was ${comma(A.n)}, as before.` : `Animals went from ${comma(A.n)} to ${comma(B.n)}.`;
        text.push(words + (high.n > 1.5 * Math.max(A.n, B.n) ? ` In between there were ${comma(high.n)}.` : least.n < 0.5 * Math.min(A.n, B.n) ? ` In between there were only ${comma(least.n)}.` : ''));
        if (dead > 4 && D.length) text.push(jump ? '' : D[0][1] > 0.8 * dead ? `Nearly all who died were killed by ${WHY[D[0][0]] || D[0][0]}.`.replace('killed by old age', 'simply old').replace('killed by hunger', 'starving') : `Most deaths came from ${WHY[D[0][0]] || D[0][0]}` + (D[1] && D[1][1] > 0.15 * dead ? ` and ${WHY[D[1][0]] || D[1][0]}.` : '.'));
        if (came.length) text.push(came.length > 3 ? `${comma(came.length)} new species came.` : `New here: ${list(came.map(s => more(low(s))))}.`);
        if (gone.length) text.push(gone.length > 4 ? `${comma(gone.length)} species died out, among them ${list(gone.sort((p, q) => q.peak - p.peak).slice(0, 2).map(s => more(low(s))))}.` : `Died out: ${list(gone.map(s => { const c = Object.entries(s.deaths).sort((p, q) => q[1] - p[1])[0]; return more(low(s)) + (c && c[1] ? ` (mostly ${WHY[c[0]] || c[0]})` : ''); }))}.`);
        if (A.p || B.p) { const pd = causes(A.pwhy, B.pwhy); text.push(!B.p ? `The last people died${pd.length ? `, most of them from ${WHY[pd[0][0]] || pd[0][0]}` : ''}.` : A.p === B.p ? `There were still ${many(B.p, 'person', 'people')}.` : `People went from ${comma(A.p)} to ${comma(B.p)}.`); }
        // The biggest events, in the order they came. The same kind of event is told once, with how often it came.
        const seen = {}; for (const e of ev) { const key = e.t.replace(/[\d.,]+/g, '#').slice(0, 24); (seen[key] = seen[key] || []).push(e); } const best = Object.values(seen).map(L => ({ e: L.reduce((m, e) => e.v > m.v ? e : m), n: L.length })).sort((p, q) => q.e.v - p.e.v).slice(0, 3).sort((p, q) => p.e.day - q.e.day);
        for (const q of best) if (q.e.v >= 2) text.push(`${when(q.e.day)}: ${brief(q.e.t)}${q.n > 1 ? ` That was the biggest of ${q.n} like it.` : ''}`);
        const big = best.slice().sort((p, q) => q.e.v - p.e.v)[0], has = r => ev.some(e => r.test(e.t) && e.v >= 4), age = ev.filter(e => /new age: /.test(e.t)).pop(), heads = [
          [jump, 'The long jump'], [!B.n && !B.p, 'The end of everything'], [has(/^Vorrgash (is here|is on)/) || (B.why.vorrgash || 0) > (A.why.vorrgash || 0), 'The days of Vorrgash'], [has(/^Sweetmaw/), 'The sweet smell'], [has(/volcano/), 'The mountain that burned'], [has(/meteor/i), 'Fire from the sky'], [A.p && !B.p, 'The last people'], [rose < 0.4 && D.length && D[0][0] === 'hunger', 'The hungry time'], [rose < 0.4 && D.length && D[0][0] === 'thirst', 'The dry time'], [rose < 0.4, 'The great dying'], [gone.length > 3, 'Many goodbyes'], [age, age ? age.t.replace(/.*age: ([^.]+)\..*/, '$1') : ''], [rose > 3, 'The boom'], [top && top[1] > 0.7 * B.n && B.n > 40, top ? 'The time of the ' + more(nameOf(top[0])) : ''], [has(/fire is out/), 'The fire'], [rose > 1.4, 'Better days'], [rose < 0.75, 'Harder days'], [true, 'Quiet days'], [true, 'Life goes on'], [true, 'More of the same'], [true, 'Another stretch of time'], [true, 'And on'], [true, 'Still going']];
        const head = heads.find(h => h[0] && !used.has(h[1]))[1]; used.add(head); parts.push({ head, from: A.day, to: B.day, text: text.filter(Boolean), id: top ? top[0] : null }); A = B;
      }
      const end = []; if (st.over) end.push(`In ${when(st.over)} the last of them died, after ${span(st.over - a0.day)}.${st.lastKind ? ` The last animal was ${aan(tame(st.lastKind))}.` : ''} Seeds and fungi are still in the ground, so life could start again.`);
      else if (long > 0) { const m = w.match; if (m && m.over) end.push(m.left ? `Of the sides that started, only one is left.` : 'None of the sides that started is left.'); end.push(`Now it is ${when(w.day)}, ${span(long)} later. ${now.n ? `There are ${many(now.n, 'animal', 'animals')} of ${many(now.kinds, 'species', 'species')}` : 'There are no animals'}${now.p ? ` and ${many(now.p, 'person', 'people')} in ${many(now.camps, 'camp', 'camps')}` : ''}.`); if (now.n) end.push(`The most common is the ${nameOf(now.top[0][0])}, with ${comma(now.top[0][1])}.`); }
      if (w.lookBook) { w.lookBook(); const b = w.book, r = []; if (b.old && b.old.v >= 1) r.push(`The oldest animal was ${aan(tame(b.old.who))} of ${b.old.v.toFixed(1)} years.`); if (b.kills && b.kills.v > 4) r.push(`The best hunter was ${aan(tame(b.kills.who))} with ${comma(b.kills.v)} kills.`); if (b.died && b.died.v > 9) r.push(`The worst day was in ${when(b.died.day)}, when ${comma(b.died.v)} died.`); end.push(...r); }
      if (end.length) parts.push({ head: st.over ? 'How it ended' : 'Now', from: w.day, to: w.day, text: end, id: now.top.length ? now.top[0][0] : null });
      return { title: st.name || (st.over ? 'The world that ended' : 'The story so far'), over: !!st.over, parts };
    };
  }
  root.EcoStory = { add, when }; if (typeof module !== 'undefined') module.exports = root.EcoStory;
})(typeof window !== 'undefined' ? window : globalThis);
