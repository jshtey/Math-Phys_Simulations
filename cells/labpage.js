/* The lab on the page: rules to edit, the price, the test tube, releasing, and how released cells do. The sums are in lab.js. */
(function (root) {
  'use strict';
  const G = root.CellGenome, L = root.CellLook, Lab = root.CellLab, LEN = G.LEN;
  const SENSE = ['Light', 'Dissolved food', 'Dead matter', 'Touching others', 'Signals', 'Own sugar', 'Own size'];
  const ACT = ['Catch light', 'Pump in food', 'Digest dead matter', 'Attack other cells', 'Make glue', 'Divide', 'Swim', 'Turn', 'Send a signal', 'Grow long', 'Grow flat'];
  const SHARES = [['grow', 'Growing', '#5d7a86'], ['catch', 'Light catchers', '#1a9e5c'], ['uptake', 'Food pumps', '#4a90e2'], ['digest', 'Digesting enzymes', '#c98500'], ['attack', 'Hunting gear', '#e0528a'], ['stick', 'Glue', '#c9d6f2'], ['swim', 'Swimming gear', '#9a7be0'], ['carry', 'Carrying genes', '#8c5a3c'], ['small', 'Other', '#39525c']];
  const pct = x => (x >= 0.0995 ? Math.round(100 * x) : +(100 * x).toFixed(1)) + '%';
  root.CellLabPage = function (c) {
    const { $, esc, num } = c, KEEP = 'cells-lab-1';
    let genes = Lab.STARTS[1].genes.slice(), name = 'My cell', many = '50', where = 'all', placing = false, open = -1, stop = null, sent = 0;
    try { const s = JSON.parse(localStorage.getItem(KEEP)); if (s && s.genes.length % LEN === 0 && s.genes.length && s.genes.every(Number.isFinite)) { genes = s.genes; name = String(s.name); } } catch (_) {}
    const rules = () => genes.length / LEN, ask = () => c.send({ m: 'price', genes });
    function changed() { c.portrait($('labPic'), genes, 104); try { localStorage.setItem(KEEP, JSON.stringify({ genes, name })); } catch (_) {} $('ruleNote').textContent = `${rules()} ${rules() === 1 ? 'rule' : 'rules'}, ${G.MAX_GENES} at most. Every rule costs protein and rest, used or not.`; $('addRule').disabled = rules() >= G.MAX_GENES; ask(); if (stop) { stop(); stop = null; } $('testOut').innerHTML = ''; $('test').textContent = 'Test it'; }
    const steep = k => Math.abs(k) < 0.5 ? 'always' : k > 0 ? 'much' : 'little';
    const line = q => { const w = L.words(q); return `<i style="width:${Math.max(3, 44 * w.power)}px"></i><span>${esc(w.when)}, ${esc(w.what)}${w.how ? ' ' + w.how : ''}</span>`; };
    const strength = q => q[1] === G.A.turn ? `${q[2] < 0 ? 'away' : 'toward'} ${Math.abs(q[2]).toFixed(2)}` : q[2] < 0 ? `holds back ${(-q[2]).toFixed(2)}` : q[2].toFixed(2);
    function list() {
      const opt = (names, on) => names.map((n, i) => `<option value="${i}"${i === on ? ' selected' : ''}>${n}</option>`).join('');
      $('rules').innerHTML = Array.from({ length: rules() }, (_, i) => { const q = genes.slice(i * LEN, i * LEN + LEN), k = steep(q[4]); return `<details class="rule" data-i="${i}"${i === open ? ' open' : ''}><summary class="${q[2] < 0 ? 'minus' : ''}">${line(q)}</summary><div class="set">
        <label>When I sense<select data-f="0" id="r${i}s">${opt(SENSE, q[0])}</select></label><label>Do this<select data-f="1" id="r${i}a">${opt(ACT, q[1])}</select></label>
        <div><label>How much of it</label><div class="seg" role="group" aria-label="How much of it">${['much', 'little', 'always'].map(v => `<button data-k="${v}" aria-pressed="${v === k}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div></div>
        <label>Strength<output>${strength(q)}</output><input type="range" data-f="2" id="r${i}w" min="${-G.LIMIT.w}" max="${G.LIMIT.w}" step="0.05" value="${q[2]}"></label>
        <label>Switches at<output>${Math.round(100 * q[3])}%</output><input type="range" data-f="3" id="r${i}t" min="${G.LIMIT.t0}" max="${G.LIMIT.t1}" step="0.02" value="${q[3]}"${k === 'always' ? ' disabled' : ''}></label>
        <label>How sharply<output>${Math.abs(q[4]).toFixed(1)}</output><input type="range" data-f="4" id="r${i}k" min="0.5" max="${G.LIMIT.k}" step="0.5" value="${Math.abs(q[4])}"${k === 'always' ? ' disabled' : ''}></label>
        <div class="row"><button data-do="copy">Copy rule</button>${rules() > 1 ? '<button data-do="cut">Remove</button>' : ''}</div></div></details>`; }).join('');
    }
    const at = e => { const d = e.target.closest('.rule'); return d ? +d.dataset.i : -1; };
    $('rules').addEventListener('toggle', e => { const i = at(e); if (e.target.open) { open = i; for (const d of $('rules').children) if (+d.dataset.i !== i) d.open = false; } else if (open === i) open = -1; }, true);
    $('rules').addEventListener('input', e => {
      const f = e.target.dataset.f, i = at(e); if (f === undefined || i < 0) return; const q = i * LEN; let v = +e.target.value;
      if (f === '4') v *= genes[q + 4] < 0 ? -1 : 1; genes[q + +f] = v; const now = genes.slice(q, q + LEN), box = $('rules').children[i], s = box.querySelector('summary'), o = e.target.parentNode.querySelector('output');
      s.innerHTML = line(now); s.className = now[2] < 0 ? 'minus' : ''; if (o) o.textContent = f === '2' ? strength(now) : f === '3' ? Math.round(100 * v) + '%' : Math.abs(v).toFixed(1); if (f === '1') box.querySelector('[data-f="2"]').parentNode.querySelector('output').textContent = strength(now); changed();
    });
    $('rules').addEventListener('click', e => {
      const b = e.target.closest('button'), i = at(e); if (!b || i < 0) return; const q = i * LEN;
      if (b.dataset.k) { const k = Math.abs(genes[q + 4]) < 0.5 ? 6 : Math.abs(genes[q + 4]); genes[q + 4] = b.dataset.k === 'much' ? k : b.dataset.k === 'little' ? -k : 0; }
      else if (b.dataset.do === 'copy') { if (rules() >= G.MAX_GENES) return; genes.splice(q, 0, ...genes.slice(q, q + LEN)); open = i + 1; } else if (b.dataset.do === 'cut') { genes.splice(q, LEN); open = -1; } else return;
      list(); changed();
    });
    $('addRule').onclick = () => { open = rules(); genes.push(G.S.food, G.A.uptake, 0.4, 0, 4); list(); changed(); };
    function load(g, n) { genes = Array.from(g); name = (n || name).slice(0, 24); $('labName').value = name; open = -1; list(); changed(); $('lab').scrollIntoView({ behavior: 'smooth' }); }
    $('labName').oninput = e => { name = e.target.value; try { localStorage.setItem(KEEP, JSON.stringify({ genes, name })); } catch (_) {} };
    $('starts').innerHTML = Lab.STARTS.map((s, i) => `<button data-i="${i}">${s.name}</button>`).join('') + '<button data-i="r">Random</button>';
    $('starts').onclick = e => {
      const i = e.target.dataset.i; if (!i) return; if (i !== 'r') return load(Lab.STARTS[i].genes, Lab.STARTS[i].name + (i === '0' ? ' copy' : ''));
      const r = Math.random, pick = n => Math.floor(r() * n), g = []; for (let k = 0; k < 4; k++) g.push(pick(G.NS), k ? pick(G.NA) : [G.A.uptake, G.A.digest, G.A.attack][pick(3)], +(0.2 + r()).toFixed(2), +(r() * 0.4).toFixed(2), +(k && r() < 0.3 ? -4 - 8 * r() : 4 + 8 * r()).toFixed(1)); load(g.concat([G.S.size, G.A.divide, 1, 0.42, 20]), 'Random cell');
    };

    // ---- Price
    function price(d) {
      const b = d.b, s = SHARES.filter(x => b.share[x[0]] >= 0.0005), row = (n, v) => `<li><span>${n}</span><b>${v}</b></li>`;
      $('price').innerHTML = `<div class="shares">${s.map(x => `<i style="flex:${b.share[x[0]]};background:${x[2]}"></i>`).join('')}</div><ul class="bill">${s.map(x => `<li><span style="--k:${x[2]}">${x[1]}</span><b>${pct(b.share[x[0]])}</b></li>`).join('')}</ul>
        <ul class="bill plain">${row('Form', L.shape(b.long, b.flat))}${b.form[0] > 1.001 ? row('Against a ball: surface, food reaching it', `+${pct(b.form[0] - 1)}, +${pct(b.form[1] - 1)}`) + (b.speed > 0 ? row('Swims against', `${pct(b.form[2])} of the drag`) : '') + row('Room lost to more wall', pct(b.wall)) : ''}${row('Can grow, a day, with all it needs', pct(b.growMost))}${row('Rest, a day', pct(b.rest + b.genes))}${row('Keeping its gear running, a day', pct(b.keep))}${b.speed > 0.5 ? row(`Swimming at ${Math.round(b.speed)} μm/s, a day`, pct(b.swim)) : ''}</ul>
        <p class="note">Top: how it shares its protein. More of one is less of the others. Below: parts of its own weight. For a cell 6 μm wide, in light and food as cells here feel now.</p>${d.faults.map(f => `<p class="warn">${esc(f)}</p>`).join('')}`;
    }

    // ---- Release
    const seg = (id, v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); };
    $('many').onclick = e => { if (e.target.dataset.v) seg('many', many = e.target.dataset.v); }; $('where').onclick = e => { if (e.target.dataset.v) seg('where', where = e.target.dataset.v); };
    const title = () => name.trim() || 'My cell', top = () => $('cv').scrollIntoView({ behavior: 'smooth', block: 'center' });
    function place(on) { placing = !!on; $('placing').hidden = !placing; if (placing) $('placeTxt').textContent = `Tap the water to put in ${many} ${title()}.`; }
    const out = how => c.send({ m: 'release', genes, many: +many, how: Object.assign({ name: title() }, how) });
    $('release').onclick = () => { if (where === 'tap') place(true); else out({}); top(); };
    $('placeNo').onclick = () => place(null);
    function put(x, z, y) { const room = 300 * 300 - x * x - z * z; if (room <= 0) { $('placeTxt').textContent = 'Tap inside the drop.'; return; } place(null); out({ x, z, y: Math.min(y, 0.7 * Math.sqrt(room)) }); }
    $('startWith').onclick = () => { c.begin(genes, title()); $('labSay').textContent = `A new drop started with 200 ${title()} and nothing else.`; top(); };
    function released(d) { $('labSay').textContent = d.n ? `${num(d.n)} ${d.name} went in${d.n < +many ? '. The drop is full, so not all fit' : ''}. The others are dimmed: tap them under "Your cells" to undo that.` : 'The drop is full. Nothing was put in.'; }

    // ---- Test tube, in a worker of its own
    $('test').onclick = () => {
      if (stop) { stop(); stop = null; $('test').textContent = 'Test it'; $('testOut').innerHTML = ''; return; }
      const water = c.water(), g = genes.slice(), src = c.source(), tell = d => { if (d.done) { stop = null; $('test').textContent = 'Test it again'; results(d, water); } else $('test').textContent = `Stop, ${Math.round(100 * d.part)}%`; }; $('test').textContent = 'Stop, 0%'; $('testOut').innerHTML = '';
      if (src) try { const w = new Worker(URL.createObjectURL(new Blob([src.slice(0, 5).join('\n;\n') + '\n;onmessage = e => CellLab.test(e.data.g, e.data.water, 20, d => postMessage(d));'], { type: 'text/javascript' }))); w.onmessage = e => { tell(e.data); if (e.data.done) w.terminate(); }; w.postMessage({ g, water }); stop = () => w.terminate(); return; } catch (_) {}
      stop = Lab.test(g, water, 20, tell);
    };
    function plot(sets, days) {
      const w = Math.max(280, $('testOut').clientWidth), h = 130, m = Math.max(10, ...sets.flatMap(s => s.v)), x = i => 44 + (w - 54) * i / days, y = v => 8 + 98 * (1 - v / m);
      return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Cells over ${days} days">${[0, m].map(v => `<line x1="44" x2="${w - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#1b343d"/><text x="38" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`).join('')}<text x="44" y="126">day 0</text><text x="${w - 10}" y="126" text-anchor="end">day ${days}</text>${sets.map(s => `<polyline points="${s.v.map((v, i) => `${x(Math.min(i, days)).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${s.k}" stroke-width="2"/>`).join('')}</svg>`;
    }
    function results(d) {
      const [a, ...v] = d.runs, end = q => q[q.length - 1], wins = v.filter(r => end(r.mine) > end(r.other)).length, same = genes.length === 10 && Array.from(G.ANCESTOR()).every((x, i) => x === genes[i]);
      $('testOut').innerHTML = `<p><b>Alone:</b> ${end(a.mine) ? `200 became ${num(end(a.mine))}.` : `died out after ${Math.ceil(a.days)} days.`} ${a.every ? `Each divides about every ${a.every.toFixed(1)} days.` : 'None divided.'} It ${esc(c.mainly(a.inc))}.${a.body > 1.05 ? ` ${a.body.toFixed(1)} cells per body.` : ''}</p>${c.mixBar(a.inc)}${plot([{ v: a.mine, k: '#8fe3e0' }], d.days)}
        <p><b>Against the first cell:</b> it ended ahead in ${wins} of 3 drops. ${same ? 'It is the first cell, so this shows how much is chance.' : 'Chance plays a part, so trust only clear gaps.'}</p><div class="keys"><span style="--k:#8fe3e0">Yours: ${v.map(r => num(end(r.mine))).join(', ')}</span><span style="--k:#7d929a">First cell: ${v.map(r => num(end(r.other))).join(', ')}</span></div>${plot(v.flatMap(r => [{ v: r.other, k: '#7d929a' }, { v: r.mine, k: '#8fe3e0' }]), d.days)}`;
    }

    // ---- How released cells do
    function labs(all, hist, on) {
      if (performance.now() - sent > 1500) { sent = performance.now(); ask(); }
      const box = $('mine'), show = all.slice(-6).reverse(); $('mineBox').hidden = !show.length;
      while (box.children.length > show.length) box.lastChild.remove(); while (box.children.length < show.length) { const b = document.createElement('button'); b.className = 'batch'; b.innerHTML = '<canvas></canvas><span><b></b><small></small></span><svg viewBox="0 0 120 44" aria-hidden="true"></svg>'; b.onclick = () => c.show(+b.dataset.id); box.append(b); }
      show.forEach((l, i) => {
        const b = box.children[i], key = l.id + ':' + l.genes.join(); b.dataset.id = l.id; if (b.dataset.key !== key) { b.dataset.key = key; c.portrait(b.querySelector('canvas'), l.genes, 56); }
        b.setAttribute('aria-pressed', on === l.id); b.querySelector('b').textContent = `${l.name}: ${l.n ? num(l.n) + ' alive' : 'died out'}`;
        b.querySelector('small').textContent = `${num(l.start)} went in on day ${num(l.t / 86400)}.` + (l.n ? ` ${num(l.gen)} generations on, ${Math.round(100 * l.same / l.n)}% still have your exact genes${l.muts >= 0.05 ? `, and the average cell has ${l.muts.toFixed(1)} changes` : ''}. It ${c.mainly(l.inc)}.${l.stuck / l.n > 0.05 ? ` ${Math.round(100 * l.stuck / l.n)}% live in bodies.` : ''}` : '');
        const p = hist.filter(h => h.lab && h.lab[l.id - 1] !== undefined).map(h => [h.t, h.lab[l.id - 1]]), m = Math.max(1, ...p.map(q => q[1])), t0 = p.length ? p[0][0] : 0, t1 = p.length ? Math.max(t0 + 1, p[p.length - 1][0]) : 1;
        b.querySelector('svg').innerHTML = p.length > 1 ? `<polyline points="${p.map(q => `${(2 + 116 * (q[0] - t0) / (t1 - t0)).toFixed(1)},${(41 - 38 * q[1] / m).toFixed(1)}`).join(' ')}" fill="none" stroke="#8fe3e0" stroke-width="2" stroke-linejoin="round"/>` : '';
      });
    }
    $('labName').value = name; seg('many', many); seg('where', where); list(); changed();
    return { price, released, labs, load, place, put, placing: () => placing };
  };
})(typeof self !== 'undefined' ? self : globalThis);
