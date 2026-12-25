/* How a genome looks and how it reads in words. The look comes only from the genes, so the same genes always look the same. */
(function (root) {
  'use strict';
  const G = root.CellGenome, F = root.CellPhysics, { A, NS, NA } = G;
  // What each job adds to the color. Light green, food blue, dead matter amber, other cells pink, as in the charts.
  const TINT = { catch: [53, 200, 105], uptake: [80, 150, 235], digest: [226, 156, 20], attack: [235, 60, 125] }, PLAIN = [150, 165, 175];
  function of(genes) {
    const lev = new Float64Array(NA), t = new Float64Array(NS), top = new Float64Array(NA), sensed = new Float64Array(NS);
    for (const s of [0.15, 0.5, 0.85]) { sensed.fill(s); G.express(genes, sensed, lev, t); for (let a = 0; a < NA; a++) top[a] += lev[a] / 3; }
    let s = 0.04, rgb = PLAIN.map(x => x * 0.04); for (const k in TINT) { const v = Math.pow(top[A[k]], 1.3); s += v; for (let j = 0; j < 3; j++) rgb[j] += TINT[k][j] * v; }
    let h = 2166136261; for (let i = 0; i < genes.length; i += 5) { h = Math.imul(h ^ (genes[i] * 11 + genes[i + 1]), 16777619); }          // which rules it has, not their strengths, shifts the shade
    const f = 0.86 + ((h >>> 0) % 1000) / 1000 * 0.28; rgb = rgb.map(x => Math.round(Math.min(255, x / s * f)));
    // Taper, bend and lobes are only drawn. They follow smoothly from the numbers in the genes, so relatives look alike and a small change in a gene is a small change here.
    let tp = 0, bd = 0, lb = 0; for (let q = 0; q < genes.length; q += 5) { const z = genes[q] * 2.4 + genes[q + 1] * 1.7, w = genes[q + 2]; tp += w * Math.sin(z + 2 * genes[q + 3]); bd += w * Math.sin(1.9 * z + 1.3 + 0.12 * genes[q + 4]); lb += w * Math.sin(2.7 * z + 0.6); }
    const extra = { taper: 0.42 * Math.tanh(0.7 * tp), bend: 0.5 * Math.tanh(0.7 * bd), lobe: 0.13 * Math.tanh(0.8 * lb), m: 3 + (h >>> 0) % 4 };
    const total = 1 + top[0] + top[1] + top[2] + top[3] + top[4] + top[6];
    return { rgb, css: `rgb(${rgb})`, dark: `rgb(${rgb.map(x => Math.round(x * 0.42))})`, light: `rgb(${rgb.map(x => Math.round(x + (255 - x) * 0.55))})`, share: Array.from(top, x => x / total), n: genes.length / 5, seed: h >>> 0, extra, p: F.stretch(top[A.long]), q: F.stretch(top[A.flat]) };
  }
  /* Half length and half width, seen from above, of a cell with the volume of a ball of radius r, length : width = p, width : thickness = q. It is drawn lying flat. */
  const axes = (r, p, q) => { const b = r * Math.cbrt(q / p); return [p * b, b]; };
  /* The outline at angle t, scaled by f */
  function edge(k, a, b, t, f, out) {
    const e = k.extra, c = Math.cos(t), s = Math.sin(t), u = 1 + e.lobe * Math.cos(e.m * t); out[0] = a * c * u * f; out[1] = b * s * u * (1 + e.taper * c) * f + e.bend * b * (c * c - 0.45) * Math.min(1.6, a / b - 0.6); return out;
  }
  function outline(g, k, a, b, f) { const o = [0, 0]; g.beginPath(); for (let i = 0; i <= 56; i++) { edge(k, a, b, i / 56 * 6.283185, f, o); i ? g.lineTo(o[0], o[1]) : g.moveTo(o[0], o[1]); } g.closePath(); }
  /* Draws one cell around the origin, its long axis along x. r in pixels. Small ones are plain; larger ones show what they carry. */
  function draw(g, k, r, p, q, plain) {
    const s = k.share, [a, b] = axes(r, p || k.p, q || k.q), o = [0, 0], thin = Math.min(1, 0.55 + 0.45 / Math.cbrt((q || k.q)));
    if (plain) { g.fillStyle = plain; outline(g, k, a, b, 1); g.fill(); if (r > 5) { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.stroke(); } return; }
    if (r > 5) {
      if (s[A.swim] > 0.01) { const n = Math.min(5, 1 + Math.floor(s[A.swim] * 14)); g.strokeStyle = k.light; g.lineWidth = Math.max(1, r * 0.07); for (let i = 0; i < n; i++) { const w0 = (i - (n - 1) / 2) * 0.28; edge(k, a, b, Math.PI, 1, o); g.beginPath(); for (let j = 0; j <= 12; j++) { const d = r * j * 0.13, w = Math.sin(j * 1.1 + i) * r * 0.1, X = o[0] - Math.cos(w0) * d, Y = o[1] + Math.sin(w0) * d + w * Math.min(1, j / 3); j ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); } }
      if (s[A.attack] > 0.01) { const n = 8 + Math.round(s[A.attack] * 24), L = r * (0.18 + s[A.attack] * 0.6), o2 = [0, 0], o3 = [0, 0]; g.fillStyle = 'rgb(235,60,125)'; g.beginPath(); for (let i = 0; i < n; i++) { const t = i / n * 6.283185; edge(k, a, b, t, 1, o); edge(k, a, b, t - 0.09, 0.96, o2); edge(k, a, b, t + 0.09, 0.96, o3); const nx = Math.cos(t) / a, ny = Math.sin(t) / b, m = Math.hypot(nx, ny); g.moveTo(o[0] + nx / m * L, o[1] + ny / m * L); g.lineTo(o2[0], o2[1]); g.lineTo(o3[0], o3[1]); } g.fill(); }
      if (s[A.stick] > 0.01) { g.strokeStyle = 'rgba(230,240,255,.55)'; g.setLineDash([r * 0.12, r * 0.16]); g.lineWidth = Math.max(1, r * 0.1); outline(g, k, a * 1.05 + r * 0.04, b * 1.05 + r * 0.04, 1); g.stroke(); g.setLineDash([]); }
    }
    let f = k.css; if (r > 3) { g.save(); g.scale(1, b / a); f = g.createRadialGradient(-a * 0.25, -a * 0.35, a * 0.08, 0, 0, a * 1.12); g.restore(); f.addColorStop(0, k.light); f.addColorStop(0.45, k.css); f.addColorStop(1, k.dark); }
    g.globalAlpha = thin; g.fillStyle = f; outline(g, k, a, b, 1); g.fill(); g.globalAlpha = 1;
    if (r > 6) {
      let z = k.seed; const rn = () => { z = Math.imul(z ^ (z >>> 15), 2246822519) + 1 >>> 0; return z / 4294967296; }, e = Math.min(r, b * 1.15);
      const dots = (n, col, size) => { g.fillStyle = col; for (let i = 0; i < n; i++) { edge(k, a, b, rn() * 6.2832, 0.3 + 0.5 * rn(), o); g.beginPath(); g.ellipse(o[0], o[1], e * size, e * size * 0.65, rn() * 3, 0, 6.2832); g.fill(); } };
      if (s[A.catch] > 0.01) dots(2 + Math.round(s[A.catch] * 18), 'rgba(20,110,55,.85)', 0.17);
      if (s[A.digest] > 0.01) dots(2 + Math.round(s[A.digest] * 16), 'rgba(255,214,120,.9)', 0.07);
      edge(k, a, b, Math.PI / 2, 0.06, o); g.fillStyle = 'rgba(8,20,30,.55)'; g.beginPath(); g.ellipse(a * 0.06, o[1], e * Math.min(0.42, 0.16 + 0.03 * Math.sqrt(k.n * 2)) * Math.min(1.4, Math.sqrt(a / b)), e * Math.min(0.42, 0.16 + 0.03 * Math.sqrt(k.n * 2)), 0, 0, 6.2832); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = Math.max(1, r * 0.04); outline(g, k, a, b, 1); g.stroke();
    }
  }
  /* The form in words */
  function shape(p, q) { const long = p >= 1.25, flat = q >= 1.25, x = v => v.toFixed(1); return !long && !flat ? 'round' : [long ? `${x(p)} times as long as wide` : '', flat ? `${x(q)} times as wide as thick` : ''].filter(Boolean).join(', '); }
  const SENSE = { light: 'light', food: 'food', dead: 'dead matter', touch: 'touch', signal: 'a signal', energy: 'sugar inside', size: 'being large' };
  const DO = { catch: 'catch light', uptake: 'pump in food', digest: 'digest dead matter', attack: 'attack other cells', stick: 'make glue', divide: 'divide', swim: 'swim', turn: 'turn', send: 'send a signal', long: 'grow long', flat: 'grow flat' };
  function words(q) {
    const [s, a, w, t, k] = q, S = G.SENSES[s], N = G.ACTIONS[a], lo = 1 / (1 + Math.exp(k * t)), hi = 1 / (1 + Math.exp(-k * (1 - t))), m = Math.abs(w) * Math.max(lo, hi);
    const flat = Math.abs(hi - lo) < 0.25 * Math.max(hi, lo), when = flat ? 'Always' : `With ${hi > lo ? 'much' : 'little'} ${SENSE[S]}`.replace('much a signal', 'a signal').replace('little a signal', 'no signal').replace('much being large', 'a large body').replace('little being large', 'a small body');
    const how = m < 0.05 ? 'barely' : m < 0.25 ? 'weakly' : m < 0.8 ? '' : 'strongly';
    let what = DO[N]; if (N === 'turn') what = (S === 'food' || S === 'dead' || S === 'touch') ? `turn ${w > 0 ? 'toward' : 'away from'} ${S === 'touch' ? 'crowds' : SENSE[S]}` : `turn ${w > 0 ? 'up' : 'down'}`; else if (w < 0) what = 'hold back: ' + what;
    return { when, what, how, power: Math.min(1, m), minus: w < 0 };
  }
  const LIVES = ['light', 'dissolved food', 'dead matter', 'other cells'], NAMES = ['Light catcher', 'Food pumper', 'Scavenger', 'Hunter'];
  /* A name from what a kind really took in lately. It is only a label. */
  function name(k) {
    const inc = k.inc, s = inc ? inc.reduce((a, b) => a + b, 0) : 0; let base = k.n ? 'New here' : 'Extinct kind';
    if (s > 0) { const o = [0, 1, 2, 3].sort((a, b) => inc[b] - inc[a]); base = inc[o[0]] / s > 0.6 ? NAMES[o[0]] : `${NAMES[o[0]]} and ${NAMES[o[1]].toLowerCase()}`; }
    const x = [], b = k.mask; if (k.n && k.stuck / k.n > 0.3) x.push('in bodies'); if (b >> A.swim & 1) x.push('swims'); { const f = of(k.genes); if (f.p >= 1.8) x.push('long'); if (f.q >= 1.8) x.push('flat'); } return base + (x.length ? ', ' + x.join(', ') : '');
  }
  const P1 = ['Bel', 'Cor', 'Dru', 'Fen', 'Gal', 'Hyl', 'Iva', 'Kel', 'Lum', 'Mor', 'Nav', 'Oph', 'Pir', 'Qua', 'Ros', 'Sel', 'Tor', 'Umb', 'Vel', 'Zan'], P2 = ['a', 'ena', 'ila', 'ora', 'ula', 'ix', 'on', 'ys', 'ella', 'iro', 'eta'];
  const nick = id => id === 1 ? 'Founder' : P1[id * 7 % 20] + P2[id * 5 % 11] + (id > 220 ? ' ' + (1 + Math.floor(id / 220)) : '');
  root.CellLook = { of, draw, axes, shape, words, name, nick, LIVES, DO, SENSE };
})(typeof self !== 'undefined' ? self : globalThis);
