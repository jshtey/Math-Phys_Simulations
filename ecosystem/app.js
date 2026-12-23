(function () {
  'use strict';
  const $ = id => document.getElementById(id), { GENES, NG, YEAR } = Eco;
  const small = Math.min(innerWidth, innerHeight) < 600, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Fixed colours, given out in order: a species keeps its colour for life. The ninth and later ones alive at once are grey, until a colour comes free.
  const HUES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'], GREY = '#a4afc8';
  const POOLS = [['animals', 'Animals', '#338ced'], ['soil', 'Soil', '#e76624'], ['grass', 'Grass', '#00a888'], ['litter', 'Dead matter', '#d28e05'], ['fungi', 'Fungi', '#e24d8b'], ['shrub', 'Shrubs', '#0aac23']];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const CLIMATES = { Mild: [11, 9, 2.2, 45], Rainforest: [25, 2, 7, 70], Savanna: [24, 4, 1.2, 25], Drought: [22, 8, 0.6, 10], Tundra: [1, 13, 0.5, 50], 'Ice age': [-2, 11, 0.5, 60] };

  let w, seed, colours, used, hist, every, running = true, rate = 30, show = 'land', picked = null, chosen = null, placing = false, note = '', noteEnd = 0, tab = 'weather', lastBlocked = 0, fullUntil = 0;
  let lab = [0.35, 0.5, 0.5, 0.05, 0.55, 0.4, 0.4, 0.6];
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const num = (v, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
  const kg = v => v < 10 ? num(v, 1) : num(v);

  function newWorld(s) {
    const climate = w && w.climate, arrivals = $('arrivals').checked, neutral = !$('selection').checked;
    seed = s; w = Eco.World({ W: small ? 112 : 160, H: small ? 96 : 100, seed, cap: small ? 3500 : 6000, arrivals, neutral });
    if (climate) w.climate = climate;
    colours = []; used = HUES.map((_, i) => i - 100); hist = []; every = 5; picked = chosen = null; lastBlocked = 0; cam = { x: w.W / 2, y: w.H / 2, z: 1 };
    w.start(16); shadeLand(); paint(); record(); fit(); refresh();
  }
  function colourOf(id) {
    while (colours.length < w.species.length) {
      const live = new Set(w.species.filter((s, i) => i < colours.length && s.n).map(s => colours[s.id]));
      let best = -1; HUES.forEach((h, i) => { if (!live.has(h) && (best < 0 || used[i] < used[best])) best = i; });
      if (best >= 0) used[best] = colours.length; colours.push(best < 0 ? GREY : HUES[best]);
    }
    return colours[id];
  }
  function giveColours() {
    const live = new Set(w.species.filter(s => s.n).map(s => colourOf(s.id)));
    for (const s of w.species.filter(s => s.n && colours[s.id] === GREY).sort((a, b) => b.n - a.n)) { const i = HUES.findIndex(h => !live.has(h)); if (i < 0) return; colours[s.id] = HUES[i]; used[i] = s.id; live.add(HUES[i]); }
  }

  // ---- The map
  const cv = $('view'), ctx = cv.getContext('2d'), land = document.createElement('canvas'), lctx = land.getContext('2d'), air = document.createElement('canvas'), actx = air.getContext('2d');
  let img, airImg, relief, cam, px = 1;
  function shadeLand() {      // light from the upper left, for the shape of the hills
    const { W, H } = w; relief = new Float32Array(w.N); land.width = air.width = W; land.height = air.height = H; img = lctx.createImageData(W, H); airImg = actx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, a = w.height[((y + H - 1) % H) * W + (x + W - 1) % W]; relief[i] = Math.max(0.6, Math.min(1.45, 1 + 9 * (w.height[i] - a))); }
  }
  function fit() {
    const box = $('cv').clientWidth, tall = innerWidth <= 960 ? innerHeight * 0.42 : innerHeight - 250, width = Math.max(200, Math.min(box, Math.max(260, tall) * w.W / w.H)), dpr = Math.min(2, devicePixelRatio || 1);
    cv.style.aspectRatio = w.W + '/' + w.H; cv.style.width = width + 'px'; cv.style.marginInline = 'auto'; cv.width = Math.round(width * dpr); cv.height = Math.round(width * dpr * w.H / w.W); px = cv.width / w.W;
    document.documentElement.style.setProperty('--stage', innerWidth <= 960 && innerHeight > 560 ? document.querySelector('.stage').offsetHeight + 8 + 'px' : '8px');
  }
  const mix = (a, b, t) => a + (b - a) * t;
  const ramp = (t, stops) => { t = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1); const k = t | 0, a = stops[k], b = stops[k + 1]; return [mix(a[0], b[0], t - k), mix(a[1], b[1], t - k), mix(a[2], b[2], t - k)]; };
  const RAMPS = { water: [[34, 32, 40], [28, 66, 112], [51, 140, 237], [190, 222, 255]], soil: [[24, 24, 34], [120, 82, 12], [240, 190, 80]], fungi: [[24, 24, 34], [130, 40, 82], [250, 150, 195]], temp: [[60, 120, 225], [150, 180, 215], [128, 128, 136], [215, 150, 110], [225, 85, 50]] };
  function paint() {
    const d = img.data, c = airImg.data, N = w.N, A = Eco.CELL * Eco.CELL;
    for (let i = 0, j = 0; i < N; i++, j += 4) {
      let r, g, b;
      if (show === 'land') {
        const wet = Math.min(1, w.water[i] / Eco.BUCKET), gr = 1 - Math.exp(-w.grass[i] / A * 3.2), sh = Math.min(0.8, 1 - Math.exp(-w.shrub[i] / A * 5)), pond = Math.min(1, Math.max(0, w.water[i] - Eco.BUCKET) / 80), sn = Math.min(1, w.snow[i] / Eco.SNOW_FULL), dry = Math.max(0, 1 - wet * 2);
        r = mix(82 - 26 * wet, 62 + 60 * dry, gr); g = mix(66 - 20 * wet, 98 - 4 * dry, gr); b = mix(48 - 12 * wet, 46, gr);
        r = mix(r, 26, sh); g = mix(g, 62, sh); b = mix(b, 44, sh);
        const l = relief[i]; r *= l; g *= l; b *= l;
        r = mix(r, 30, pond); g = mix(g, 70, pond); b = mix(b, 118, pond);
        r = mix(r, 205 * Math.min(1.15, l), sn); g = mix(g, 214 * Math.min(1.15, l), sn); b = mix(b, 228 * Math.min(1.1, l), sn);
      } else {
        const v = show === 'water' ? (w.water[i] + w.snow[i]) / 300 : show === 'soil' ? w.soil[i] / A / 1.1 : show === 'fungi' ? w.fungi[i] / A / 0.4 : (w.tempAt(i) + 20) / 60;
        [r, g, b] = ramp(v, RAMPS[show]); const l = mix(1, relief[i], 0.5); r *= l; g *= l; b *= l;
      }
      d[j] = r; d[j + 1] = g; d[j + 2] = b; d[j + 3] = 255;
      c[j] = c[j + 1] = c[j + 2] = 235; c[j + 3] = w.sky[i] * 62;
    }
    lctx.putImageData(img, 0, 0); actx.putImageData(airImg, 0, 0);
  }
  const SX = x => (x - cam.x) * cam.z * px + cv.width / 2, SY = y => (y - cam.y) * cam.z * px + cv.height / 2;
  function shape(c, kind, x, y, r, dir) {
    if (kind === 0) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 6.2832); }
    else if (kind === 1) { const q = r * 1.5; for (let k = 0; k < 3; k++) { const a = dir + k * 2.0944, s = k ? 1 : 1.35; c[k ? 'lineTo' : 'moveTo'](x + q * s * Math.cos(a), y + q * s * Math.sin(a)); } c.closePath(); }
    else { const q = r * 1.4; c.moveTo(x, y - q); c.lineTo(x + q, y); c.lineTo(x, y + q); c.lineTo(x - q, y); c.closePath(); }
  }
  const kindOf = d => d < 0.3 ? 0 : d < 0.72 ? 1 : 2;
  const drops = Array.from({ length: 130 }, () => [Math.random(), Math.random(), Math.random()]);
  function draw(f) {
    const z = cam.z * px, W = w.W, H = w.H, a = w.a;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(land, SX(0), SY(0), W * z, H * z);
    const lists = new Map();
    for (let i = 0; i < w.n; i++) { const c = colourOf(a.sp[i]); if (!lists.has(c)) lists.set(c, []); lists.get(c).push(i); }
    const at = (i, p, q, L) => { const dx = q[i] - p[i]; return Math.abs(dx) > L / 2 ? q[i] : p[i] + dx * f; };
    ctx.lineWidth = Math.max(1, z * 0.12); ctx.strokeStyle = 'rgba(6,9,16,.85)'; ctx.lineJoin = 'round';
    for (const [c, l] of lists) {
      ctx.fillStyle = c; ctx.beginPath();
      for (const i of l) {
        const x = SX(at(i, a.px, a.x, W)), y = SY(at(i, a.py, a.y, H)), r = z * (0.26 + 0.14 * Math.cbrt(a.m[i]));
        if (x < -r || y < -r || x > cv.width + r || y > cv.height + r) continue;
        shape(ctx, kindOf(w.gene(i, 3)), x, y, r, a.dir[i]);
      }
      ctx.stroke(); ctx.fill();
    }
    if (show === 'land') {
      ctx.drawImage(air, SX(0), SY(0), W * z, H * z);
      const wet = w.climate.rain;
      if (wet > 0.05 && !calm) {            // rain or snow, where it is falling
        const n = Math.min(130, 30 + wet * 16) | 0; ctx.lineWidth = Math.max(1, px * 0.18);
        ctx.strokeStyle = 'rgba(150,195,255,.6)'; ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); const flakes = [];
        for (let k = 0; k < n; k++) {
          const p = drops[k]; if (running) { p[1] += 0.02 + 0.01 * p[2]; if (p[1] > 1) { p[1] = 0; p[0] = Math.random(); } }
          const X = p[0] * cv.width, Y = p[1] * cv.height, cx = (X - cv.width / 2) / z + cam.x, cy = (Y - cv.height / 2) / z + cam.y;
          if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
          const c = w.cellOf(cx, cy); if (!w.sky[c]) continue;
          if (w.tempAt(c) > 0) { ctx.moveTo(X, Y); ctx.lineTo(X - px * 0.5, Y + px * 2); } else flakes.push([X, Y]);
        }
        ctx.stroke(); ctx.beginPath(); for (const [X, Y] of flakes) { ctx.moveTo(X + px * 0.4, Y); ctx.arc(X, Y, px * 0.4, 0, 6.2832); } ctx.fill();
      }
    }
    if (picked !== null) {
      const i = find(picked);
      if (i >= 0) {
        const x = SX(at(i, a.px, a.x, W)), y = SY(at(i, a.py, a.y, H)); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, px * 0.3);
        ctx.beginPath(); ctx.arc(x, y, z * (0.8 + 0.2 * Math.cbrt(a.m[i])), 0, 6.2832); ctx.stroke();
        ctx.setLineDash([6, 6]); ctx.lineWidth = Math.max(1, px * 0.2); ctx.beginPath(); ctx.arc(x, y, z * a.sight[i], 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  const find = id => { for (let i = 0; i < w.n; i++) if (w.a.id[i] === id) return i; return -1; };

  // ---- Time
  let last = 0, owed = 0, stepMs = 4, drawn = 0, painted = -1;
  function tick() { w.step(); if (w.day % every === 0) record(); if (w.blocked > lastBlocked) { lastBlocked = w.blocked; fullUntil = w.day + 60; } }
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (running) {
      owed = Math.min(owed + dt * rate, 40);
      const t0 = performance.now(); let n = 0;
      while (owed >= 1 && (n === 0 || performance.now() - t0 + stepMs < 24)) { const s = performance.now(); tick(); stepMs = mix(stepMs, performance.now() - s, 0.1); owed--; n++; }
      if (owed > 1) owed = 1;            // behind: go on at the speed this device can manage
    }
    if (w.day !== painted) { paint(); label(); painted = w.day; }
    draw(running && rate < 1000 ? Math.min(1, owed) : 1);
    if (now - drawn > 400) { drawn = now; refresh(); }
    requestAnimationFrame(frame);
  }
  function record() {
    const p = w.pools(), n = {}; for (const s of w.species) if (s.n) n[s.id] = s.n;
    hist.push({ day: w.day, n, p });
    if (hist.length > 500) { hist = hist.filter((_, i) => i % 2 === 0); every *= 2; }
  }
  const when = d => { const y = Math.floor(d / YEAR) + 1; return MONTHS[Math.floor((d % YEAR) / YEAR * 12)] + ', year ' + y; };

  // ---- Panels
  function say(t, s = 4) { note = t; noteEnd = performance.now() + s * 1000; $('hint').textContent = t; $('hint').hidden = false; }
  function label() {             // with every new picture, so that date and map agree even at full speed
    const c = w.climate, T = w.T, high = T - 3.25;
    const fall = c.rain < 0.05 ? (c.cloud < 0.2 ? 'clear' : 'dry') : T <= 0 ? 'snow' : high <= 0 ? 'rain, snow on the hills' : 'rain';
    $('sky').textContent = when(w.day) + ' · ' + num(T) + ' °C · ' + fall;
  }
  function refresh() {
    giveColours();
    if (!placing && note && performance.now() > noteEnd) { note = ''; $('hint').hidden = true; }
    const live = w.species.filter(s => s.n).length;
    $('count').textContent = num(w.n) + ' animals, ' + live + ' species · ' + (w.day < fullUntil ? 'full, so some births fail' : num(w.births) + ' born · ' + num(w.deaths.hunger) + ' starved · ' + num(w.deaths.eaten) + ' eaten');
    if (tab === 'species' && !pressing && ++beat % 3 === 0) drawSpecies(); if (tab === 'charts') drawCharts(); if (tab === 'lab') drawBudget();
  }
  const mark = (c, d) => { const k = kindOf(d); return `<svg class="mark" viewBox="0 0 14 14" aria-hidden="true"><path fill="${c}" d="${k === 0 ? 'M7 1a6 6 0 1 0 .01 0z' : k === 1 ? 'M7 0L14 13H0z' : 'M7 0l7 7-7 7-7-7z'}"/></svg>`; };
  function stats() {        // mean and spread of each gene in each species, now
    const S = w.species.map(() => ({ m: new Float64Array(NG), v: new Float64Array(NG) }));
    for (let i = 0; i < w.n; i++) { const s = S[w.a.sp[i]]; for (let k = 0; k < NG; k++) { const g = w.gene(i, k); s.m[k] += g; s.v[k] += g * g; } }
    S.forEach((s, id) => { const n = w.species[id].n; for (let k = 0; k < NG; k++) { s.m[k] = n ? s.m[k] / n : w.species[id].genes[k]; s.v[k] = n ? Math.sqrt(Math.max(0, s.v[k] / n - s.m[k] ** 2)) : 0; } });
    return S;
  }
  const DIETS = d => d < 0.17 ? 'plants' : d < 0.35 ? 'plants, meat' : d < 0.65 ? 'meat' : d < 0.83 ? 'meat, carrion' : 'carrion';
  const trait = (k, g) => { const v = GENES[k].to(g); return k === 0 ? kg(v) + ' kg' : k === 1 ? num(v, 1) + '×' : k === 2 ? num(v, 1) + ' cells' : k === 3 ? DIETS(v) : k === 4 ? num(v) + ' °C' : k === 5 ? num(v * 100) + '%' : k === 6 ? num(v * 100) + '%' : num(v, 2); };
  // The list is redrawn about once a second, but never under a finger, or the tap would be lost.
  let pressing = false, beat = 0;
  $('species').addEventListener('pointerdown', () => { pressing = true; });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { pressing = false; }, 80));
  function drawSpecies() {
    const f = document.activeElement, focus = f && f.dataset && $('species').contains(f) ? ['id', 'lab', 'close'].filter(k => f.dataset[k]).map(k => `[data-${k}="${f.dataset[k]}"]`)[0] : null;
    const S = stats(), living = w.species.filter(s => s.n).sort((a, b) => b.n - a.n), gone = w.species.filter(s => !s.n).sort((a, b) => b.gone - a.gone);
    $('list').innerHTML = (living.length ? '' : '<p class="hint">Nobody is alive. A new species may arrive, or you can release one from the lab.</p>')
      + living.map(s => `<button class="sp" data-id="${s.id}">${mark(colourOf(s.id), S[s.id].m[3])}<b>${esc(s.name)}</b><span>${num(s.n)}</span><i>${Eco.describe(Array.from(S[s.id].m))}</i></button>`).join('')
      + (gone.length ? `<h2>Died out</h2>` + gone.slice(0, 12).map(s => `<button class="sp gone" data-id="${s.id}"><span></span><b>${esc(s.name)}</b><span>${num((s.gone - s.since) / YEAR, 1)} years</span><i>${Eco.describe(Array.from(s.genes))}, at most ${num(s.peak)}</i></button>`).join('') : '');
    const box = $('detail');
    let html = '';
    const i = picked !== null ? find(picked) : -1;
    if (picked !== null && i < 0) { picked = null; say('That animal has died.'); }
    if (i >= 0) {
      const a = w.a, fat = a.m[i] / a.lean[i];
      html += `<div class="card"><h2>One animal</h2><p>${esc(w.species[a.sp[i]].name)}, ${num(a.age[i] / YEAR, 1)} years old, ${kg(a.m[i])} kg of ${kg(a.adult[i])} kg full grown. It is ${fat > 1.2 ? 'fat' : fat > 0.95 ? 'well fed' : fat > 0.75 ? 'thin' : 'starving'}, has ${a.kids[i]} young${a.kills[i] ? ' and has made ' + a.kills[i] + ' kills' : ''}. Generation ${a.gen[i]}.</p><p>In its life it took in ${num(a.got[i])} MJ, used ${num(a.spent[i])} MJ and gave ${num(a.given[i])} MJ to its young. The other ${num(a.m[i] * Eco.E_WET)} MJ is its body.</p></div>`;
    }
    if (chosen !== null && w.species[chosen]) {
      const s = w.species[chosen], q = S[chosen];
      html += `<div class="card"><h2>${mark(colourOf(chosen), q.m[3])}${esc(s.name)}</h2><p>${s.n ? num(s.n) + ' alive' : 'Died out'}. Arrived in ${when(s.since)}. ${num(s.deaths.hunger)} starved, ${num(s.deaths.eaten)} were eaten, ${num(s.deaths.age)} died of old age.</p>
        <h3>Genes then and now</h3>${GENES.map((g, k) => `<div class="g"><span>${g.name}</span><div class="t"><div class="r" style="left:${100 * Math.max(0, q.m[k] - q.v[k])}%;width:${100 * Math.min(1, 2 * q.v[k])}%"></div><div class="n" style="left:${100 * q.m[k]}%"></div><div class="f" style="left:${100 * s.genes[k]}%"></div></div><output>${trait(k, q.m[k])}</output></div>`).join('')}
        <p>White outline: the founders. Blue: the average now, and the spread around it.</p>
        <h3>Share still alive at each age</h3><div class="chart" style="height:130px"><canvas id="c-life"></canvas></div>
        <div class="row" style="margin-top:8px"><button class="btn" data-lab="${s.id}">Copy to the lab</button><button class="btn" data-close="1">Close</button></div></div>`;
    }
    const tip = tips.get('c-life'); box.innerHTML = html;
    if (focus) { const n = $('species').querySelector(focus); if (n) n.focus({ preventScroll: true }); }
    if ($('c-life')) { hover($('c-life'), tip); drawLife(w.species[chosen]); }
  }
  $('species').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.lab) { lab = Array.from(w.species[b.dataset.lab].n ? stats()[b.dataset.lab].m : w.species[b.dataset.lab].genes); syncLab(); $('labname').value = w.species[b.dataset.lab].name; open('lab'); }
    else if (b.dataset.close) { chosen = null; drawSpecies(); }
    else { chosen = +b.dataset.id; if (picked !== null) { const i = find(picked); if (i < 0 || w.a.sp[i] !== chosen) picked = null; } drawSpecies(); $('detail').scrollIntoView({ block: 'start' }); }
  });

  // ---- Charts
  const tips = new Map();
  function hover(c, keep) {
    if (keep) tips.set(c.id, keep);
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); tips.set(c.id, [e.clientX - r.left, e.clientY - r.top]); redraw(c.id); });
    c.addEventListener('pointerleave', () => { tips.delete(c.id); redraw(c.id); });
  }
  const redraw = id => id === 'c-life' ? w.species[chosen] && drawLife(w.species[chosen]) : drawCharts();
  function setup(id) {
    const c = $(id), r = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight, g = c.getContext('2d');
    if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.font = '12px "Segoe UI",system-ui,sans-serif'; g.lineJoin = 'round';
    const box = { g, W, H, l: 40, r: 6, t: 8, b: 20 }; box.w = W - box.l - box.r; box.h = H - box.t - box.b; return box;
  }
  function axes(b, top, fmt, x0, x1) {
    const { g } = b; g.strokeStyle = '#36405c'; g.fillStyle = '#a4afc8'; g.lineWidth = 1; g.textBaseline = 'middle'; g.textAlign = 'right';
    for (const f of [0, 0.5, 1]) { const y = Math.round(b.t + b.h * (1 - f)) + 0.5; g.globalAlpha = f ? 0.6 : 1; g.beginPath(); g.moveTo(b.l, y); g.lineTo(b.W - b.r, y); g.stroke(); g.globalAlpha = 1; g.fillText(fmt(top * f), b.l - 6, y); }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText(x0, b.l, b.H - 4); g.textAlign = 'right'; g.fillText(x1, b.W - b.r, b.H - 4);
  }
  function tooltip(id, html, x) {
    const p = $(id).parentNode; let t = p.querySelector('.tip'); if (!html) { if (t) t.remove(); return; }
    if (!t) { t = document.createElement('div'); t.className = 'tip'; p.append(t); }
    t.innerHTML = html; t.style.top = '4px'; t.style.left = Math.max(0, Math.min(p.clientWidth - t.offsetWidth, x < p.clientWidth / 2 ? x + 12 : x - 12 - t.offsetWidth)) + 'px';
  }
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))); for (const k of [1, 2, 4, 6, 8, 10]) if (k * p >= v) return k * p; return 10 * p; };
  const dot = c => `<em style="background:${c};display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px"></em>`;
  function drawCharts() {
    if (hist.length < 2) return;
    const d0 = hist[0].day, d1 = hist[hist.length - 1].day, year = d => 'Year ' + (d1 - d0 < 3 * YEAR ? num(d / YEAR + 1, 1) : Math.floor(d / YEAR) + 1);
    const xOf = (b, d) => b.l + b.w * (d - d0) / (d1 - d0), pick = (id, b) => { const t = tips.get(id); if (!t) return -1; const d = d0 + (t[0] - b.l) / b.w * (d1 - d0); let k = 0; hist.forEach((h, i) => { if (Math.abs(h.day - d) < Math.abs(hist[k].day - d)) k = i; }); return k; };
    const cross = (b, k) => { const x = xOf(b, hist[k].day); b.g.strokeStyle = '#ebeef7'; b.g.globalAlpha = 0.5; b.g.lineWidth = 1; b.g.beginPath(); b.g.moveTo(x, b.t); b.g.lineTo(x, b.t + b.h); b.g.stroke(); b.g.globalAlpha = 1; return x; };

    { // Populations
      const b = setup('c-pop'), g = b.g; let top = 1; for (const h of hist) for (const id in h.n) top = Math.max(top, h.n[id]); top = nice(top);
      axes(b, top, v => num(v), year(d0), year(d1));
      for (const s of w.species) {
        g.strokeStyle = colourOf(s.id); g.lineWidth = 2; g.beginPath(); let on = false;
        for (const h of hist) { const n = h.n[s.id]; if (n === undefined) { if (on && h.day > s.since) { g.lineTo(xOf(b, h.day), b.t + b.h); on = false; } continue; } const x = xOf(b, h.day), y = b.t + b.h * (1 - n / top); if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; }
        g.stroke();
      }
      const k = pick('c-pop', b);
      if (k >= 0) { const h = hist[k], x = cross(b, k); tooltip('c-pop', year(h.day) + Object.entries(h.n).sort((p, q) => q[1] - p[1]).slice(0, 6).map(([id, n]) => '<br>' + dot(colourOf(+id)) + esc(w.species[id].name) + ' ' + num(n)).join(''), x); } else tooltip('c-pop');
      $('l-pop').innerHTML = w.species.filter(s => s.n).sort((p, q) => q.n - p.n).slice(0, 8).map(s => `<span><em style="background:${colourOf(s.id)}"></em>${esc(s.name)}</span>`).join('');
    }
    { // Matter, as shares
      const b = setup('c-pool'), g = b.g, tot = h => POOLS.reduce((t, [k]) => t + h.p[k], 0); axes(b, 100, v => num(v) + '%', year(d0), year(d1));
      const base = new Float64Array(hist.length);
      for (const [key, , c] of POOLS) {
        g.fillStyle = c; g.beginPath(); hist.forEach((h, i) => g[i ? 'lineTo' : 'moveTo'](xOf(b, h.day), b.t + b.h * (1 - base[i])));
        for (let i = hist.length - 1; i >= 0; i--) { base[i] += hist[i].p[key] / tot(hist[i]); g.lineTo(xOf(b, hist[i].day), b.t + b.h * (1 - base[i])); }
        g.closePath(); g.fill();
        g.strokeStyle = '#0b0e18'; g.lineWidth = 1.5; g.beginPath(); hist.forEach((h, i) => g[i ? 'lineTo' : 'moveTo'](xOf(b, h.day), b.t + b.h * (1 - base[i]))); g.stroke();
      }
      const k = pick('c-pool', b);
      if (k >= 0) { const h = hist[k], x = cross(b, k); tooltip('c-pool', year(h.day) + POOLS.slice().reverse().map(([key, name, c]) => '<br>' + dot(c) + name + ' ' + num(100 * h.p[key] / tot(h), 1) + '%').join(''), x); } else tooltip('c-pool');
      const h = hist[hist.length - 1]; $('l-pool').innerHTML = POOLS.map(([key, name, c]) => `<span><em style="background:${c}"></em>${name} ${num(100 * h.p[key] / tot(h), 1)}%</span>`).join('');
    }
    { // The space of life
      const b = setup('c-space'), g = b.g, i = +$('ax').value, j = +$('ay').value; b.l = 10; b.w = b.W - 16;
      g.strokeStyle = '#36405c'; g.lineWidth = 1; g.strokeRect(b.l + 0.5, b.t + 0.5, b.w - 1, b.h - 1);
      for (let n = 0; n < w.n; n++) { g.fillStyle = colourOf(w.a.sp[n]); g.globalAlpha = 0.75; g.beginPath(); g.arc(b.l + b.w * w.gene(n, i), b.t + b.h * (1 - w.gene(n, j)), 2.5, 0, 6.2832); g.fill(); } g.globalAlpha = 1;
      g.fillStyle = '#a4afc8'; g.textAlign = 'left'; g.fillText(trait(i, 0), b.l, b.H - 4); g.textAlign = 'center'; g.fillText(GENES[i].name + ' →', b.l + b.w / 2, b.H - 4); g.textAlign = 'right'; g.fillText(trait(i, 1), b.W - b.r, b.H - 4);
      g.textAlign = 'left'; g.fillText('↑ ' + GENES[j].name + ': ' + trait(j, 1), b.l + 6, b.t + 15); g.fillText(trait(j, 0), b.l + 6, b.t + b.h - 7);
      const t = tips.get('c-space');
      if (t) { let best = -1, bd = 200; for (let n = 0; n < w.n; n++) { const d = (b.l + b.w * w.gene(n, i) - t[0]) ** 2 + (b.t + b.h * (1 - w.gene(n, j)) - t[1]) ** 2; if (d < bd) { bd = d; best = n; } } tooltip('c-space', best < 0 ? '' : dot(colourOf(w.a.sp[best])) + esc(w.species[w.a.sp[best]].name) + `<br>${GENES[i].name}: ${trait(i, w.gene(best, i))}<br>${GENES[j].name}: ${trait(j, w.gene(best, j))}`, t[0]); } else tooltip('c-space');
    }
  }
  function drawLife(s) {
    const b = setup('c-life'), l = Eco.survival(s), g = b.g; let end = l.length - 1; while (end > 2 && l[end - 1] < 0.002) end--;
    const span = end * s.bin / YEAR; axes(b, 100, v => num(v) + '%', 'Birth', num(span, 1) + ' years');
    g.strokeStyle = '#5fa5ff'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= end; i++) g[i ? 'lineTo' : 'moveTo'](b.l + b.w * i / end, b.t + b.h * (1 - l[i])); g.stroke();
    const t = tips.get('c-life'); if (t && t[0] >= b.l) { const i = Math.max(0, Math.min(end, Math.round((t[0] - b.l) / b.w * end))), x = b.l + b.w * i / end; g.fillStyle = '#5fa5ff'; g.beginPath(); g.arc(x, b.t + b.h * (1 - l[i]), 4, 0, 6.2832); g.fill(); tooltip('c-life', `${num(i * s.bin / YEAR, 1)} years: ${num(100 * l[i], 1)}% alive`, x); } else tooltip('c-life');
  }

  // ---- The lab
  $('genes').innerHTML = GENES.map((g, k) => `<div class="sl"><label for="g${k}">${g.name}</label><input type="range" id="g${k}" min="0" max="1" step="0.01"><output id="o${k}"></output></div>`).join('');
  GENES.forEach((g, k) => { $('g' + k).oninput = e => { lab[k] = +e.target.value; syncLab(); }; });
  function syncLab() { lab.forEach((v, k) => { $('g' + k).value = v; $('o' + k).textContent = trait(k, v); }); $('labwhat').textContent = Eco.describe(lab) + '. Speed is compared with a typical mammal of its size, and size at birth with an adult. The marker gene does nothing.'; drawBudget(); }
  function drawBudget() {
    const T = w.T, b = Eco.budget(lab, T), rows = [['Resting', b.rest], ['Heat or cold', b.cold], ['Walking', b.walk], ['Seeing', b.see]], foods = [['plants', b.plants, b.uptake[0], 'dry '], ['meat', b.meat, b.uptake[1], ''], ['carrion', b.dead, b.uptake[2], '']].filter(f => f[2] > 0.08).sort((p, q) => q[2] - p[2]);
    $('budget').innerHTML = rows.map(([n, v]) => `<div class="g"><span>${n}</span><div class="t"><div class="v" style="width:${100 * v / b.total}%"></div></div><output>${num(v, 2)} MJ</output></div>`).join('')
      + `<p>A grown one uses ${num(b.total, 1)} MJ a day at today's ${num(T)} °C.${b.total > b.limit ? ' That is more than it can take in, so it cannot live in this weather.' : ''} ${foods.length ? 'Each day that takes ' + foods.map(f => `${num(f[1], f[1] < 10 ? 2 : 0)} kg of ${f[3]}${f[0]}`).join(', or ') + '.' : 'Its gut is bad at every food.'}</p><p>It can have ${b.litter === 1 ? 'one young' : 'up to ' + b.litter + ' young'} of ${num(b.baby, 1)} kg about every ${num(b.brood)} days, walks about ${num(b.day, 1)} km a day and can live ${num(b.life)} years at most.</p>`;
  }
  const roll = () => { lab = GENES.map(() => Math.random()); $('labname').value = Eco.nameSpecies(Math.random); syncLab(); };
  $('roll').onclick = roll;
  function release(x, y) {
    const s = w.release(lab, w.groupSize(lab), x, y, $('labname').value.trim() || undefined); setPlacing(false);
    chosen = s.id; say(s.n ? 'Released ' + s.n + ' ' + s.name : 'The world is full'); refresh();
  }
  function setPlacing(on) { placing = on; $('place').textContent = on ? 'Cancel' : 'Place on the map'; cv.style.cursor = on ? 'crosshair' : ''; if (on) { $('hint').textContent = 'Tap the map to release ' + w.groupSize(lab) + ' animals there'; $('hint').hidden = false; note = 'x'; } else $('hint').hidden = true; }
  $('place').onclick = () => setPlacing(!placing);
  $('drop').onclick = () => release(Math.random() * w.W, Math.random() * w.H);

  // ---- Weather
  function syncWeather() {
    const c = w.climate; $('temp').value = c.temp; $('swing').value = c.swing; $('rain').value = c.rain; $('cloud').value = c.cloud * 100;
    $('tempout').textContent = num(c.temp, c.temp % 1 ? 1 : 0) + ' °C'; $('swingout').textContent = c.swing ? '± ' + num(c.swing, c.swing % 1 ? 1 : 0) + ' °C' : 'none'; $('rainout').textContent = c.rain ? num(c.rain, 1) + ' mm/day' : 'none'; $('cloudout').textContent = num(c.cloud * 100) + '%';
    document.querySelectorAll('#presets button').forEach(b => { const p = CLIMATES[b.textContent]; b.setAttribute('aria-pressed', String(p[0] === c.temp && p[1] === c.swing && p[2] === c.rain && Math.abs(p[3] / 100 - c.cloud) < 1e-9)); });
  }
  const setClimate = o => { w.climate = Object.assign({}, w.climate, o); syncWeather(); };
  $('presets').innerHTML = Object.keys(CLIMATES).map(n => `<button class="chip">${n}</button>`).join('');
  $('presets').onclick = e => { const p = CLIMATES[e.target.textContent]; if (p && e.target.className === 'chip') setClimate({ temp: p[0], swing: p[1], rain: p[2], cloud: p[3] / 100 }); };
  $('temp').oninput = e => setClimate({ temp: +e.target.value });
  $('swing').oninput = e => setClimate({ swing: +e.target.value });
  $('rain').oninput = e => setClimate({ rain: +e.target.value, cloud: +e.target.value ? Math.max(0.1, w.climate.cloud) : w.climate.cloud });
  $('cloud').oninput = e => setClimate({ cloud: e.target.value / 100, rain: +e.target.value ? w.climate.rain : 0 });
  $('arrivals').onchange = e => { w.arrivals = e.target.checked; };
  $('selection').onchange = e => w.setNeutral(!e.target.checked);

  // ---- Buttons, tabs and touch
  function open(t) { tab = t; for (const b of $('tabs').children) { const on = b.id === 't-' + t; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $(b.id.slice(2)).hidden = !on; } if (w) { beat = 2; refresh(); } }
  $('tabs').onclick = e => { if (e.target.id) open(e.target.id.slice(2)); };
  $('tabs').onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const b = [...$('tabs').children], n = b[(b.findIndex(x => x.id === 't-' + tab) + d + b.length) % b.length]; open(n.id.slice(2)); n.focus(); } };
  function sync() {
    $('pico').setAttribute('d', running ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z'); $('play').setAttribute('aria-label', running ? 'Pause' : 'Play');
    document.querySelectorAll('#speed button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === rate)));
  }
  $('play').onclick = () => { running = !running; sync(); };
  $('speed').onclick = e => { if (e.target.dataset.v) { rate = +e.target.dataset.v; running = true; sync(); } };
  $('show').onchange = e => { show = e.target.value; paint(); };
  $('fresh').onclick = () => { newWorld((Math.random() * 1e9) | 0); say('A new world with 16 random species'); };
  GENES.forEach((g, k) => { for (const s of ['ax', 'ay']) $(s).add(new Option(g.name, k)); }); $('ax').value = 0; $('ay').value = 3; $('ax').onchange = $('ay').onchange = () => drawCharts();
  ['c-pop', 'c-pool', 'c-space'].forEach(id => hover($(id)));

  const clampCam = () => { cam.z = Math.max(1, Math.min(8, cam.z)); const hw = w.W / 2 / cam.z, hh = w.H / 2 / cam.z; cam.x = Math.max(hw, Math.min(w.W - hw, cam.x)); cam.y = Math.max(hh, Math.min(w.H - hh, cam.y)); };
  const at = (X, Y) => { const r = cv.getBoundingClientRect(), k = cv.width / r.width; return [((X - r.left) * k - cv.width / 2) / (cam.z * px) + cam.x, ((Y - r.top) * k - cv.height / 2) / (cam.z * px) + cam.y]; };
  function zoom(f, X, Y) { const a = at(X, Y); cam.z = Math.max(1, Math.min(8, cam.z * f)); const b = at(X, Y); cam.x += a[0] - b[0]; cam.y += a[1] - b[1]; clampCam(); }
  const touch = new Map(); let travelled = 0, many = false;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); if (!touch.size) { travelled = 0; many = false; } touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size > 1) many = true; });
  cv.addEventListener('pointermove', e => {
    const p = touch.get(e.pointerId); if (!p) return;
    const q = [e.clientX, e.clientY], k = cv.width / cv.getBoundingClientRect().width / (cam.z * px);
    if (touch.size === 1) { cam.x -= (q[0] - p[0]) * k; cam.y -= (q[1] - p[1]) * k; }
    else if (touch.size === 2) { const o = [...touch].find(([id]) => id !== e.pointerId)[1], before = Math.hypot(p[0] - o[0], p[1] - o[1]), after = Math.hypot(q[0] - o[0], q[1] - o[1]); cam.x -= (q[0] - p[0]) / 2 * k; cam.y -= (q[1] - p[1]) / 2 * k; if (before > 10) zoom(after / before, (q[0] + o[0]) / 2, (q[1] + o[1]) / 2); }
    travelled += Math.hypot(q[0] - p[0], q[1] - p[1]); touch.set(e.pointerId, q); clampCam();
  });
  const lift = e => {
    if (!touch.delete(e.pointerId) || e.type === 'pointercancel' || many || travelled > 8) return;
    const [x, y] = at(e.clientX, e.clientY); if (x < 0 || y < 0 || x >= w.W || y >= w.H) return;
    if (placing) return release(x, y);
    let best = -1, bd = (18 * cv.width / cv.getBoundingClientRect().width / (cam.z * px)) ** 2;
    for (let i = 0; i < w.n; i++) { const d = (w.a.x[i] - x) ** 2 + (w.a.y[i] - y) ** 2; if (d < bd) { bd = d; best = i; } }
    if (best >= 0) { picked = w.a.id[best]; chosen = w.a.sp[best]; open('species'); }
    else { picked = null; const c = w.cellOf(x, y), A = Eco.CELL * Eco.CELL; say(`${num(w.tempAt(c))} °C, ${num(w.height[c] * 1000)} m up. ${num(w.water[c])} mm of water${w.snow[c] > 1 ? ', ' + num(w.snow[c]) + ' mm as snow' : ''}. Per m²: ${num(w.grass[c] / A, 2)} kg grass, ${num(w.shrub[c] / A, 2)} kg shrubs, ${num(w.fungi[c] / A, 2)} kg fungi.`, 6); }
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0025)), e.clientX, e.clientY); }, { passive: false });
  addEventListener('keydown', e => {
    if (/INPUT|BUTTON|SELECT|SUMMARY/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); $('play').click(); } else if (e.key === 'Escape' && placing) setPlacing(false);
  });
  addEventListener('resize', () => { fit(); if (tab === 'charts') drawCharts(); });

  // ---- Where the numbers come from
  $('laws').tBodies[0].innerHTML = [
    ['Resting heat', '3.4 M^0.75 watts', 'Kleiber, The Fire of Life, 1961'],
    ['Walking', '10.7 M^−0.316 joules per kg and metre', 'Taylor, Heglund and Maloiy 1982'],
    ['Distance walked in a day', 'grows as M^0.25', 'Garland 1983; Carbone and others 2005'],
    ['Seeing', '5 to 15% of resting energy, measured in fish', 'Moran, Softley and Warrant 2015'],
    ['Keeping warm', 'heat use rises in a straight line below the comfortable range', 'Scholander and others 1950'],
    ['Food taken up', '45% of plants, 85% of flesh', 'Yodzis and Innes 1992'],
    ['Most energy taken in, day after day', '5 times resting heat; most animals fall between 1.5 and 5', 'Peterson, Nagy and Diamond 1990'],
    ['Energy in a body', 'about 7 MJ per kg alive, 20 MJ per kg dry', 'Cummins and Wuychek 1967'],
    ['Growth', 'dm/dt = a m^0.75 (1 − (m/M)^0.25), with a about 0.25 g^0.25 a day', 'West, Brown and Enquist 2001'],
    ['Longest life', '4.88 M^0.153 years, with M in grams', 'de Magalhães and others 2007'],
    ['Size of prey', 'hunters over 21.5 kg take prey near their own mass, smaller ones take prey under half of it', 'Carbone and others 1999'],
    ['Fewer large animals in a group', 'as M^−0.75', 'Damuth 1981'],
    ['Plant growth', '1.4 g of dry matter per MJ of sunlight caught', 'Monteith 1977'],
    ['Shade under leaves', 'Beer–Lambert law, 0.5 for grassland', 'Zhang and others 2014'],
    ['Growth and warmth', '1 / (1 + exp(1.315 − 0.119 T))', 'Lieth’s Miami model, 1975'],
    ['Shortages', 'the scarcest need sets the pace', 'Liebig’s law of the minimum'],
    ['Decay and warmth', '1.72 times faster for every 10 °C', 'Raich’s soil respiration model'],
    ['What microbes keep', '27% of what they eat', 'Sinsabaugh and others 2016'],
    ['Sunlight', 'by day of the year at 45° north', 'FAO-56, Allen and others 1998'],
    ['Clouds', 'sunlight × (1 − 0.75 N^3.4)', 'Kasten and Czeplak 1980'],
    ['Evaporation', '0.65 s/(s + γ) × sunlight', 'Makkink 1957, as used by KNMI'],
    ['Water in the soil', '150 mm; evaporation slows below 75% of that', 'Manabe 1969'],
    ['Snowmelt', '2.7 mm a day for each °C, middle of 1.8 to 3.7', 'US Army Corps of Engineers, EM 1110-2-1406'],
    ['Sunlight reflected', '80% by fresh snow, 25% by grass', 'standard albedo tables'],
    ['Inheritance', 'one copy of each gene from each parent, at random', 'Mendel']
  ].map(r => '<tr>' + r.map(c => '<td>' + esc(c).replace(/\^(−?[\d.]+)/g, '<sup>$1</sup>') + '</td>').join('') + '</tr>').join('');

  function begin(d) {
    newWorld(small ? 23 : 5);
    if (d && d.climate) w.climate = d.climate; if (d && d.lab) lab = d.lab;
    $('labname').value = (d && d.name) || Eco.nameSpecies(Math.random); syncWeather(); syncLab(); open((d && d.tab) || 'weather'); sync(); requestAnimationFrame(t => { last = t; frame(t); });
  }
  const hot = window.claude && window.claude.hot;       // on claude.ai, keep your settings when a new version loads
  if (hot && hot.snapshot) hot.snapshot(() => ({ climate: w.climate, lab, name: $('labname').value, tab }));
  if (hot && hot.ready) hot.ready(begin); else begin(hot && hot.data);
})();
