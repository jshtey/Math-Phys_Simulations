/* Pictures of the animals, seen from the side, all facing right. DESIGN: all of it, drawn by this code from a few numbers for each animal.
   The 24 real animals have a drawing of their own. Every other species gets its body from its genes, so the same genes always give the same picture. */
(function () {
  'use strict';
  const T = Math.PI * 2, INK = '#10131f';
  const rgb = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)), hex = v => '#' + v.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, k) => v + (q[k] - v) * t)); }, light = (c, t) => mix(c, '#ffffff', t), dark = (c, t) => mix(c, '#0c0a14', t);
  const path = d => new Path2D(d), ell = (x, y, a, b, r = 0) => { const p = new Path2D(); p.ellipse(x, y, a, b, r, 0, T); return p; };
  const f = v => v.toFixed(2);
  /* o: L half the length of the trunk, B half its depth, leg and lw the legs, slope how much the rump hangs, hump over the shoulder, nx and ny from shoulder to head, nw half the width of the neck,
     hl and hh the head, snout how thick the nose is, drop how far the head points down, tail, ears, horn, pat the coat, col, belly, sock (lower legs), face. */
  const BASE = { L: 2.9, B: 1.3, leg: 2.5, lw: 0.42, slope: 0, hump: 0, nx: 1.2, ny: 1.3, nw: 0.7, hl: 1.5, hh: 0.68, snout: 0.55, drop: 0.35, tail: 'short', ears: 'leaf', horn: '', pat: 0, col: '#b98a55', eye: 0.15 };
  function shape(o) {
    o = Object.assign({}, BASE, o); const { L, B, leg, lw, col } = o, cy = -(leg + B * 0.85), under = [], main = [], over = [], top = [], far = dark(col, 0.42), low = o.sock || dark(col, 0.25), mark = o.mark || dark(col, 0.55), hoof = o.hoof || dark(col, 0.7);
    // legs: a thigh, a shin, a foot
    const limb = (list, x, hind, sw, c, c2) => {
      const y0 = cy + B * 0.15, k = -leg * 0.5, w0 = lw * (hind ? 2.1 : 1.6), b = hind ? -lw * 0.7 : lw * 0.15, x1 = x + sw * 0.5 + b, x2 = x + sw;
      list.push([path(`M${f(x - w0)} ${f(y0)}Q${f(x - w0)} ${f(k - 0.4)} ${f(x1 - lw)} ${f(k)}L${f(x2 - lw * 0.8)} 0H${f(x2 + lw * 1.1)}L${f(x1 + lw)} ${f(k)}Q${f(x + w0)} ${f(k - 0.5)} ${f(x + w0)} ${f(y0)}z`), c]);
      if (leg > 0.7) list.push([path(`M${f(x1 - lw * 0.95)} ${f(k * 0.72)}L${f(x2 - lw * 0.8)} 0H${f(x2 + lw * 1.1)}L${f(x1 + lw * 0.95)} ${f(k * 0.72)}z`), c2, 1]);
      list.push([path(`M${f(x2 - lw * 0.85)} -.3H${f(x2 + lw * 1)}L${f(x2 + lw * 1.35)} 0H${f(x2 - lw * 0.9)}z`), hoof, 1]);
    };
    limb(under, -L * 0.62, true, 0.75, far, dark(low, 0.35)); limb(under, L * 0.66, false, -0.55, far, dark(low, 0.35));
    // tail
    const tx = -L - B * 0.05, ty = cy - B * 0.35 + o.slope * 0.6, tc = o.tailc || col, tails = {
      short: () => [[path(`M${f(tx + 0.4)} ${f(ty - 0.3)}Q${f(tx - 0.7)} ${f(ty)} ${f(tx - 0.45)} ${f(ty + 0.9)}Q${f(tx)} ${f(ty + 0.7)} ${f(tx + 0.4)} ${f(ty + 0.5)}z`), tc]],
      puff: () => [[ell(tx - 0.15, ty + 0.2, 0.55, 0.5), o.tailc || light(col, 0.7)]],
      thin: () => [[path(`M${f(tx + 0.4)} ${f(ty - 0.15)}Q${f(tx - 1.1)} ${f(ty + 0.5)} ${f(tx - 0.75)} ${f(ty + 2.3)}L${f(tx - 0.35)} ${f(ty + 2.3)}Q${f(tx - 0.6)} ${f(ty + 0.8)} ${f(tx + 0.4)} ${f(ty + 0.4)}z`), tc], [ell(tx - 0.55, ty + 2.6, 0.32, 0.65), o.tuft || mark]],
      cat: () => [[path(`M${f(tx + 0.5)} ${f(ty - 0.2)}C${f(tx - 1.4)} ${f(ty + 0.4)} ${f(tx - 0.9)} ${f(ty + 2.4)} ${f(tx - 2.1)} ${f(ty + 2.1)}C${f(tx - 2.9)} ${f(ty + 1.9)} ${f(tx - 2.6)} ${f(ty + 1)} ${f(tx - 2.2)} ${f(ty + 1.2)}C${f(tx - 1.6)} ${f(ty + 1.7)} ${f(tx - 1.5)} ${f(ty - 0.6)} ${f(tx + 0.5)} ${f(ty + 0.5)}z`), tc]].concat(o.tuft ? [[ell(tx - 2.4, ty + 1.2, 0.42, 0.4), o.tuft]] : []),
      bushy: () => [[path(`M${f(tx + 0.5)} ${f(ty - 0.3)}Q${f(tx - 1)} ${f(ty - 0.4)} ${f(tx - 2.2)} ${f(ty + 0.9)}Q${f(tx - 2.9)} ${f(ty + 1.7)} ${f(tx - 2.7)} ${f(ty + 2)}Q${f(tx - 1)} ${f(ty + 2.1)} ${f(tx + 0.5)} ${f(ty + 0.5)}z`), tc], [path(`M${f(tx - 2.2)} ${f(ty + 0.9)}Q${f(tx - 2.9)} ${f(ty + 1.7)} ${f(tx - 2.7)} ${f(ty + 2)}Q${f(tx - 2)} ${f(ty + 2.1)} ${f(tx - 1.5)} ${f(ty + 1.7)}Q${f(tx - 2)} ${f(ty + 1.4)} ${f(tx - 2.2)} ${f(ty + 0.9)}z`), o.tip || light(tc, 0.6), 1]], none: () => [] };
    under.push(...(tails[o.tail] || tails.none)());
    if (o.ringed) for (const k of [0.25, 0.5, 0.75]) under.push([ell(tx - 2.3 * k, ty + 0.35 + 1.1 * k * k + 0.25, 0.17, 0.72, -0.35), o.ringed, 1]);
    // trunk, neck and head
    const back = cy - B, sh = back - o.hump, hx = L + o.nx, hy = cy - B * 0.4 - o.ny, trunk = path(`M${f(-L * 1.02)} ${f(cy + B * 0.3)}C${f(-L * 1.2)} ${f(cy - B * 0.7 + o.slope)} ${f(-L * 0.85)} ${f(back + o.slope)} ${f(-L * 0.45)} ${f(back + o.slope * 0.8)}C${f(-L * 0.1)} ${f(back + o.slope * 0.4 + 0.1)} ${f(L * 0.2)} ${f(sh)} ${f(L * 0.6)} ${f(sh)}C${f(L * 1.05)} ${f(sh + 0.1)} ${f(L * 1.2)} ${f(cy - B * 0.2)} ${f(L * 1.08)} ${f(cy + B * 0.45)}C${f(L * 0.9)} ${f(cy + B * 1.05)} ${f(L * 0.45)} ${f(cy + B * 1.02)} 0 ${f(cy + B * 0.95)}C${f(-L * 0.35)} ${f(cy + B * 0.85)} ${f(-L * 0.6)} ${f(cy + B * 0.7)} ${f(-L * 0.72)} ${f(cy + B * 0.85)}C${f(-L * 0.95)} ${f(cy + B * 0.95)} ${f(-L * 1)} ${f(cy + B * 0.7)} ${f(-L * 1.02)} ${f(cy + B * 0.3)}z`);
    const neck = path(`M${f(L * 0.45)} ${f(sh + 0.15)}Q${f(L * 0.8 + o.nx * 0.2)} ${f(sh - o.ny * 0.15)} ${f(hx - o.nw * 0.9)} ${f(hy - o.hh * 0.6)}L${f(hx + o.nw * 0.5)} ${f(hy + o.hh * 0.7)}Q${f(L * 1.15 + o.nx * 0.25)} ${f(cy - B * 0.1)} ${f(L * 1.02)} ${f(cy + B * 0.6)}L${f(L * 0.4)} ${f(cy)}z`);
    const c = Math.cos(o.drop), s = Math.sin(o.drop), at = (x, y) => f(hx + x * c - y * s) + ' ' + f(hy + x * s + y * c), { hl, hh, snout: n } = o;
    const head = path(`M${at(-hh, 0)}Q${at(-hh, -hh)} ${at(0, -hh)}Q${at(hl * 0.45, -hh * 0.95)} ${at(hl * 0.55, -hh * n * 1.05)}L${at(hl, -hh * n * 0.8)}Q${at(hl + 0.28, 0)} ${at(hl, hh * n)}Q${at(hl * 0.4, hh * 0.95)} ${at(0, hh)}Q${at(-hh, hh)} ${at(-hh, 0)}z`);
    main.push([trunk, col], [neck, o.neckc || col], [head, o.face || col]);
    limb(top, -L * 0.72, true, -0.35, col, low); limb(top, L * 0.72, false, 0.35, col, low);
    // the coat, only on trunk and neck
    if (o.belly !== null) over.push([ell(0, cy + B * 1.05, L * 0.95, B * 0.55), o.belly || light(col, 0.35)]);
    const spots = (n, r, ring, w = 1) => { for (let k = 0; k < n; k++) { const u = (k * 0.7549 + 0.1) % 1, v = (k * 0.5698 + 0.17) % 1, x = -L * 0.98 + u * L * 2.1, y = cy - B * 0.85 + v * B * 1.45; over.push([ell(x, y, r * (0.8 + 0.4 * v) * w, r * 0.85), mark]); if (ring) over.push([ell(x, y, r * 0.42 * w, r * 0.35), dark(col, 0.12)]); } };
    const stripes = (n, w) => { for (let k = 0; k < n; k++) { const x = -L * 0.95 + (k + 0.4) * L * 2.05 / n, h = B * (k % 2 ? 1.25 : 1.6); over.push([path(`M${f(x - w)} ${f(back + o.slope - o.hump - 0.6)}Q${f(x + w * 1.5)} ${f(cy - B * 0.2)} ${f(x)} ${f(back + h + 0.3)}Q${f(x + w * 3)} ${f(cy - B * 0.1)} ${f(x + w)} ${f(back + o.slope - o.hump - 0.6)}z`), mark]); } };
    ({ 1: () => over.push([ell(-L * 0.15, cy - B * 0.25, L * 0.42, B * 0.55), mark]), 2: () => over.push([path(`M${f(-L * 0.35)} ${f(back - 2)}H${f(L * 0.3)}V0H${f(-L * 0.35)}z`), mark]), 3: () => over.push([path(`M${f(-L * 1.2)} ${f(back + o.slope + B * 0.35)}Q0 ${f(back + B * 0.3)} ${f(hx)} ${f(hy - o.hh * 0.1)}V${f(hy - 3)}H${f(-L * 1.3)}z`), mark]), 4: () => spots(18, 0.27), 5: () => { over.push([ell(-L * 0.62, cy - B * 0.4, L * 0.36, B * 0.7), mark], [ell(L * 0.42, cy + B * 0.1, L * 0.3, B * 0.62), mark]); }, 6: () => stripes(7, 0.24),
      rings: () => spots(22, 0.36, true), dots: () => spots(34, 0.17), zebra: () => stripes(11, 0.17), tiger: () => stripes(9, 0.17), net: () => spots(20, 0.46), saddle: () => over.push([path(`M${f(-L * 0.95)} ${f(back + o.slope - 1)}H${f(L * 0.9)}Q${f(L * 0.6)} ${f(cy + B * 0.1)} 0 ${f(cy)}Q${f(-L * 0.7)} ${f(cy + B * 0.1)} ${f(-L * 0.95)} ${f(back - 1)}z`), mark]), cape: () => over.push([path(`M${f(L * 0.05)} ${f(sh - 2)}Q${f(-L * 0.05)} ${f(cy)} ${f(L * 0.35)} ${f(cy + B * 1.4)}H${f(L * 2.4)}V${f(sh - 4)}z`), mark]) })[o.pat]?.();
    if (o.neckpat === 'zebra') for (let k = 0; k < 4; k++) { const t = (k + 0.6) / 4.4, x = L * 0.75 + t * (o.nx + L * 0.1), y = sh + 0.3 - t * (sh - hy); over.push([path(`M${f(x - 0.55)} ${f(y - 0.55)}L${f(x + 0.8)} ${f(y + 0.75)}L${f(x + 0.95)} ${f(y + 0.45)}L${f(x - 0.4)} ${f(y - 0.8)}z`), mark]); }
    if (o.neckpat === 'net') for (let k = 0; k < 9; k++) { const t = (k + 0.5) / 9; over.push([ell(L * 0.75 + t * o.nx * 0.95 + (k % 2 ? 0.3 : -0.28), sh + 0.4 - t * (sh - hy), 0.36, 0.42), mark]); }
    // ears, horns, eye, nose
    const E = o.big || 1, ears = { round: [[ell(hx - hh * 0.35 * c, hy - hh * 0.95, 0.36 * E, 0.36 * E), o.earc || dark(col, 0.2)]], point: [[path(`M${at(-hh * 0.95, -hh * 0.5)}L${at(-hh * 0.75, -hh - 0.85 * E)}L${at(hh * 0.05, -hh * 0.9)}z`), o.earc || dark(col, 0.15)]], leaf: [[path(`M${at(-hh * 0.4, -hh * 0.75)}Q${at(-hh - 1.05 * E, -hh - 0.75 * E)} ${at(-hh - 1.05 * E, -hh * 0.7 - 0.1)}Q${at(-hh - 0.3, -hh * 0.1)} ${at(-hh * 0.4, -hh * 0.55)}z`), o.earc || dark(col, 0.15)]], long: [[path(`M${at(-hh * 0.5, -hh * 0.6)}Q${at(-hh - 0.9 * E, -hh - 2.1 * E)} ${at(-hh * 0.2, -hh - 2 * E)}Q${at(hh * 0.4, -hh - 0.8)} ${at(hh * 0.05, -hh * 0.7)}z`), o.earc || dark(col, 0.12)]], huge: [[path(`M${f(hx + 0.1)} ${f(hy - 0.9)}Q${f(hx - 2.3)} ${f(hy - 1.7)} ${f(hx - 2.3)} ${f(hy + 0.7)}Q${f(hx - 1.5)} ${f(hy + 2.6)} ${f(hx - 0.5)} ${f(hy + 1)}z`), dark(col, 0.14)]], none: [] };
    const bone = o.bone || '#e9dcc0', horns = { antler: () => { const p = new Path2D(); for (const [a, b] of [[-0.1, 0], [-0.55, 0.35]]) { p.addPath(path(`M${at(a, -hh * 0.8)}Q${at(a - 1.3, -hh - 1.2 + b)} ${at(a - 0.5, -hh - 2.7 + b)}L${at(a - 0.2, -hh - 2.6 + b)}Q${at(a - 0.75, -hh - 1.3 + b)} ${at(a + 0.25, -hh * 0.8)}z`)); for (const q of [0.9, 1.6]) p.addPath(path(`M${at(a - 0.65, -hh - q + b + 0.15)}L${at(a + 0.6, -hh - q - 0.75 + b)}L${at(a - 0.6, -hh - q - 0.2 + b)}z`)); } return p; }, palm: () => path(`M${at(-0.1, -hh * 0.8)}Q${at(-0.8, -hh - 0.6)} ${at(-1.9, -hh - 0.7)}L${at(-2.5, -hh - 1.7)}L${at(-1.8, -hh - 1.35)}L${at(-1.9, -hh - 2.3)}L${at(-1.2, -hh - 1.55)}L${at(-0.9, -hh - 2.4)}L${at(-0.5, -hh - 1.45)}L${at(0.1, -hh - 1.9)}L${at(0.05, -hh - 0.9)}Q${at(0.2, -hh)} ${at(0.25, -hh * 0.8)}z`), curve: () => path(`M${at(-0.45, -hh * 0.75)}Q${at(-0.5, -hh - 1.2)} ${at(0.55, -hh - 1.15)}Q${at(-0.05, -hh - 0.75)} ${at(0.15, -hh * 0.75)}z`), back: () => path(`M${at(-0.3, -hh * 0.8)}Q${at(-0.2, -hh - 1)} ${at(-1.2, -hh - 1.55)}Q${at(-0.75, -hh - 0.8)} ${at(0.15, -hh * 0.8)}z`), knob: () => path(`M${at(-0.35, -hh * 0.8)}L${at(-0.5, -hh - 0.75)}H${f(hx + 0.1)}L${at(0, -hh * 0.8)}z`), straight: () => path(`M${at(-0.3, -hh * 0.8)}L${at(-0.85, -hh - 2)}L${at(0.1, -hh * 0.8)}z`) };
    if (o.mane) (o.mane === 'lion' ? under : main).push(...(o.mane === 'lion' ? [] : [[path(`M${f(L * 0.35)} ${f(sh + 0.1)}Q${f(L * 0.8 + o.nx * 0.1)} ${f(sh - o.ny * 0.5 - 0.6)} ${f(hx - hh * 0.3)} ${f(hy - hh - 0.4)}L${f(hx - hh * 0.2)} ${f(hy - hh * 0.4)}Q${f(L * 0.95 + o.nx * 0.2)} ${f(sh - o.ny * 0.1)} ${f(L * 0.6)} ${f(sh + 0.45)}z`), o.manec || mark]]));
    const front = [];
    if (o.mane === 'lion') { main.splice(2, 0, [ell(hx - 0.55, hy + 0.45, 1.55, 1.75, -0.2), o.manec], [ell(hx - 0.35, hy + 0.2, 1.15, 1.3, -0.2), light(o.manec, 0.18), 1]); }
    front.push(...(ears[o.ears] || [])); if (horns[o.horn]) (o.horn === 'palm' || o.horn === 'antler' ? main : front).push([horns[o.horn](), bone]);
    if (o.muzzle) front.push([path(`M${at(hl * 0.5, -hh * n * 0.7)}L${at(hl, -hh * n * 0.8)}Q${at(hl + 0.28, 0)} ${at(hl, hh * n)}Q${at(hl * 0.6, hh * 0.85)} ${at(hl * 0.35, hh * 0.85)}z`), o.muzzle, 1]);
    if (o.maskc) front.push([ell(hx + 0.3 * c, hy - 0.05, 0.62, 0.32, o.drop), o.maskc, 1]);
    if (o.trunk) front.push([path(`M${at(hl * 0.5, -hh * 0.5)}Q${at(hl + 0.9, 0.2)} ${f(hx + hl + 0.55)} ${f(hy + 2.2)}Q${f(hx + hl + 0.5)} ${f(-1)} ${f(hx + hl + 1.1)} ${f(-0.75)}L${f(hx + hl + 1)} ${f(-0.25)}Q${f(hx + hl - 0.35)} ${f(-0.35)} ${f(hx + hl - 0.25)} ${f(hy + 2)}Q${f(hx + hl - 0.3)} ${f(hy + 1.2)} ${at(hl * 0.35, hh * 0.9)}z`), col], [path(`M${at(hl * 0.4, hh * 0.75)}Q${f(hx + 1.1)} ${f(hy + 2.3)} ${f(hx + 2.6)} ${f(hy + 2)}Q${f(hx + 1.5)} ${f(hy + 1.7)} ${at(hl * 0.7, hh * 0.55)}z`), '#fff6df']);
    else front.push([ell(+at(hl + 0.05, -hh * n * 0.35).split(' ')[0], +at(hl + 0.05, -hh * n * 0.35).split(' ')[1], 0.17, 0.15), o.nose || INK, 1]);
    if (o.tusk) front.push([path(`M${at(hl * 0.62, hh * 0.35)}Q${at(hl * 0.95, 0.35)} ${at(hl * 0.9, -hh - 0.05)}Q${at(hl * 1.15, 0.5)} ${at(hl * 0.62, hh * 0.75)}z`), '#fff6df']);
    if (o.beard) front.push([path(`M${at(0.1, hh * 0.8)}L${at(0.5, hh + 1)}L${at(0.75, hh * 0.7)}z`), o.beard]);
    const ex = hx + (0.28 * c + 0.18 * s) * hh / 0.68, ey = hy + (0.28 * s - 0.2 * c) * hh / 0.68; front.push([ell(ex, ey, o.eye * 1.25, o.eye * 1.25), INK, 1], [ell(ex + 0.05, ey - 0.06, o.eye * 0.45, o.eye * 0.45), '#ffffff', 1]);
    if (o.humps) for (const x of o.humps) main.unshift([path(`M${f(x - 1.25)} ${f(back + 0.6)}Q${f(x - 0.7)} ${f(back - 2)} ${f(x + 0.05)} ${f(back - 1.75)}Q${f(x + 0.8)} ${f(back - 1.9)} ${f(x + 1.3)} ${f(back + 0.6)}z`), col]);
    return { under, main, over, top, front, coat: [trunk, neck], low: hy - 3.4 };
  }
  function kangaroo() {
    const col = '#b5754a', far = dark(col, 0.4), b = light(col, 0.45);
    return { under: [[path('M-1 -2.4Q-3.4 -2.1 -5.6 -.35L-5.7 0Q-3 .1 -.6 -.9z'), dark(col, 0.12)], [path('M-1.2 -2.6Q1.4 -2.6 .6 -.8L2.3 -.45V0H-.7L-.9 -.7z'), far], [path('M1.3 -5Q2.6 -4.6 2.7 -3.4L2.3 -3.2Q2 -4 1.1 -4.2z'), far]],
      main: [[path('M-1.6 -1.6Q-2.3 -3.4 -.6 -4.8Q.4 -5.7 1 -6.8L2.1 -6.3Q2.2 -4.4 1.4 -3Q.8 -1.4 -.6 -1z'), col], [path('M.7 -7.2Q1 -8 2 -7.6L3.3 -6.9Q3.6 -6.4 3.1 -6.2L1.7 -6Q.7 -6.2 .7 -7.2z'), col]],
      over: [[path('M2.2 -6Q2.4 -4 1.3 -2.6Q.6 -1.3 -.4 -1Q.9 -3 1.3 -4.2z'), b]], coat: [path('M-1.6 -1.6Q-2.3 -3.4 -.6 -4.8Q.4 -5.7 1 -6.8L2.1 -6.3Q2.2 -4.4 1.4 -3Q.8 -1.4 -.6 -1z')],
      top: [[path('M-1.9 -2.2Q-1.6 -3.8 0 -3.1Q1 -2.3 -.2 -.95L1.7 -.5V0H-1.5L-1.4 -.7z'), col], [path('M.9 -5Q2.2 -4.2 2.2 -3L1.75 -2.9Q1.5 -3.8 .6 -4.2z'), dark(col, 0.1)]],
      front: [[path('M.9 -7.4Q0 -9 .4 -9.6Q1.2 -9.3 1.5 -7.7z'), dark(col, 0.12)], [path('M1.4 -7.6Q1 -9.4 1.6 -9.7Q2.2 -9 1.9 -7.6z'), col], [ell(2.1, -7.05, 0.18, 0.18), INK, 1], [ell(3.35, -6.6, 0.17, 0.15), INK, 1]] };
  }
  const CAT = { L: 3, B: 1.05, leg: 1.95, lw: 0.42, nx: 0.95, ny: 0.75, nw: 0.75, hl: 0.95, hh: 0.78, snout: 0.6, drop: 0.15, tail: 'cat', ears: 'round', hoof: '#3a2a22' };
  const REAL = {
    'Rabbit': { L: 1.7, B: 1.1, leg: 0.75, lw: 0.38, slope: -0.25, nx: 0.35, ny: 0.65, nw: 0.6, hl: 0.85, hh: 0.68, snout: 0.62, drop: 0.2, tail: 'puff', ears: 'long', col: '#a98c6c', eye: 0.17, hoof: '#8a6e52' },
    'White-tailed deer': { L: 2.6, B: 1.05, leg: 2.9, lw: 0.28, nx: 1.1, ny: 2, nw: 0.5, hl: 1.35, hh: 0.55, tail: 'puff', tailc: '#ffffff', horn: 'antler', col: '#c07f45', belly: '#f4e6cf', bone: '#e5d3ac' },
    'Elk': { L: 3, B: 1.3, leg: 2.9, lw: 0.32, nx: 1.2, ny: 1.9, nw: 0.72, hl: 1.5, hh: 0.6, tail: 'puff', tailc: '#ecd9b0', horn: 'antler', col: '#b98d5c', neckc: '#6a4630', face: '#6a4630', sock: '#5b3c2a', bone: '#dcc79c' },
    'Moose': { L: 3, B: 1.45, leg: 3.2, lw: 0.33, hump: 0.55, nx: 1.35, ny: 0.75, nw: 0.8, hl: 2, hh: 0.68, snout: 0.8, drop: 0.55, tail: 'short', horn: 'palm', col: '#5b4030', sock: '#b9a78f', belly: null, beard: '#3c2a20', bone: '#d8c096' },
    'Bison': { L: 3, B: 1.6, leg: 1.8, lw: 0.4, hump: 1, slope: 0.35, nx: 0.75, ny: -0.35, nw: 1.25, hl: 1.45, hh: 1, snout: 0.6, drop: 0.75, tail: 'thin', horn: 'curve', ears: 'none', pat: 'cape', col: '#8a5a35', mark: '#3e2819', neckc: '#3e2819', face: '#38241a', belly: null, beard: '#241710', sock: '#3e2819' },
    'Zebra': { L: 2.9, B: 1.25, leg: 2.5, lw: 0.32, nx: 1.2, ny: 1.5, nw: 0.65, hl: 1.6, hh: 0.6, tail: 'thin', pat: 'zebra', neckpat: 'zebra', col: '#f3f0ea', mark: '#1d1c26', mane: 1, manec: '#1d1c26', muzzle: '#35323c', belly: null, sock: '#d9d4cc' },
    'Giraffe': { L: 2.3, B: 1.15, leg: 3.4, lw: 0.3, slope: 0.7, nx: 1.5, ny: 4.1, nw: 0.42, hl: 1.35, hh: 0.5, tail: 'thin', horn: 'knob', pat: 'net', neckpat: 'net', col: '#edc77c', mark: '#a9612a', bone: '#7a4a28', belly: null, sock: '#f3dfb4' },
    'African elephant': { L: 3.1, B: 1.95, leg: 2.2, lw: 0.68, nx: 1, ny: 0.9, nw: 1.2, hl: 1, hh: 1.2, snout: 0.7, drop: 0.35, tail: 'thin', ears: 'huge', trunk: 1, col: '#8f929e', belly: '#7c7f8c', sock: '#777a87', hoof: '#a9abb5', eye: 0.14 },
    'Camel': { L: 2.8, B: 1.2, leg: 3, lw: 0.3, nx: 1.8, ny: 1.8, nw: 0.5, hl: 1.35, hh: 0.55, snout: 0.75, drop: 0.15, tail: 'thin', humps: [0], ears: 'point', big: 0.6, col: '#d3a566', belly: null },
    'Mountain goat': { L: 2.6, B: 1.35, leg: 1.8, lw: 0.38, hump: 0.35, nx: 0.85, ny: 1, nw: 0.8, hl: 1.4, hh: 0.62, tail: 'short', horn: 'back', col: '#f2efe6', beard: '#e4dfd0', bone: '#2b2830', belly: '#ffffff', sock: '#dcd6c8' },
    'Lion': { ...CAT, B: 1.15, col: '#d9a552', mane: 'lion', manec: '#8a4a1f', tuft: '#5b3015', belly: '#f1d9a6', muzzle: '#f3e0b8' },
    'Tiger': { ...CAT, B: 1.15, col: '#ee8a2c', pat: 'tiger', mark: '#1d1720', belly: '#fff3de', muzzle: '#fff3de' },
    'Cheetah': { ...CAT, L: 2.9, B: 0.88, leg: 2.6, lw: 0.28, hl: 0.8, hh: 0.62, ny: 1, col: '#e9bd6a', pat: 'dots', mark: '#2a2026', belly: '#fbeccb', muzzle: '#fbeccb' },
    'Leopard': { ...CAT, col: '#dfa648', pat: 'rings', mark: '#3a2620', belly: '#fbeccb', muzzle: '#fbeccb' },
    'Jaguar': { ...CAT, L: 2.8, B: 1.2, leg: 1.6, lw: 0.52, hh: 0.88, col: '#cf8a2e', pat: 'rings', mark: '#241715', belly: '#f3dcb0', muzzle: '#f3dcb0' },
    'Snow leopard': { ...CAT, B: 1.1, leg: 1.6, lw: 0.48, tail: 'bushy', tip: '#8d92a3', col: '#d4d7df', pat: 'rings', mark: '#555a6b', belly: '#ffffff', muzzle: '#ffffff' },
    'Cougar': { ...CAT, hh: 0.68, col: '#c1895a', belly: '#efd7b9', muzzle: '#f3e4cf', tuft: '#4a3024' },
    'Wolf': { L: 2.6, B: 1, leg: 2.2, lw: 0.32, nx: 0.95, ny: 0.8, nw: 0.75, hl: 1.45, hh: 0.62, snout: 0.45, drop: 0.12, tail: 'bushy', tip: '#3b3f4c', ears: 'point', pat: 'saddle', col: '#8f96a6', mark: '#4b5060', belly: '#dfe3ea', muzzle: '#e6e9ef', hoof: '#3b3f4c' },
    'Red fox': { L: 2.1, B: 0.8, leg: 1.5, lw: 0.26, nx: 0.85, ny: 0.6, nw: 0.6, hl: 1.25, hh: 0.56, snout: 0.35, drop: 0.12, tail: 'bushy', tip: '#ffffff', ears: 'point', big: 1.2, earc: '#3a2018', col: '#e0672a', belly: '#ffffff', muzzle: '#ffffff', sock: '#3a2018', hoof: '#2a1812' },
    'Polar bear': { L: 3.2, B: 1.5, leg: 1.7, lw: 0.62, slope: -0.1, nx: 1.3, ny: 0.35, nw: 0.95, hl: 1.45, hh: 0.72, snout: 0.55, drop: 0.12, tail: 'none', ears: 'round', big: 0.75, col: '#f4f1e6', belly: '#ffffff', sock: '#e2ddcd', hoof: '#5b5a60' },
    'Grizzly bear': { L: 2.9, B: 1.5, leg: 1.65, lw: 0.6, hump: 0.5, nx: 0.95, ny: 0.55, nw: 1, hl: 1.3, hh: 0.82, snout: 0.5, drop: 0.2, tail: 'none', ears: 'round', big: 0.9, col: '#7d5030', belly: '#a5764c', muzzle: '#c79b6c', hoof: '#2a1d16' },
    'Wild boar': { L: 2.5, B: 1.3, leg: 1.2, lw: 0.35, hump: 0.45, nx: 0.7, ny: -0.1, nw: 1, hl: 1.75, hh: 0.82, snout: 0.42, drop: 0.35, tail: 'thin', ears: 'point', tusk: 1, mane: 1, manec: '#2a211f', col: '#6b564a', belly: null, nose: '#c98f86' },
    'Raccoon': { L: 1.9, B: 1.1, leg: 1, lw: 0.34, slope: -0.1, nx: 0.6, ny: 0.35, nw: 0.7, hl: 0.95, hh: 0.7, snout: 0.4, drop: 0.15, tail: 'bushy', ears: 'round', col: '#8d8f99', belly: '#c4c6cf', maskc: '#1f1f28', ringed: '#2b2c36', muzzle: '#eef0f4', tip: '#26262f' }
  };
  /* Invented species. l: shape 0 to 4 what it eats, big 0 to 2 its weight, long 0 to 2 its speed, feel 0 to 2 its sight, tail 0 or 1 how wary, mark 0 to 6 the marker gene. */
  const KINDS = [
    [{ L: 1.8, B: 1.2, leg: 0.8, lw: 0.34, slope: -0.2, nx: 0.45, ny: 0.45, nw: 0.75, hl: 0.9, hh: 0.72, snout: 0.6, drop: 0.2, ears: 'round' }, { L: 2.5, B: 1.1, leg: 2.4, lw: 0.29, nx: 1.05, ny: 1.6, nw: 0.52, hl: 1.35, hh: 0.56, ears: 'leaf', horn: 'back' }, { L: 3.1, B: 1.65, leg: 1.9, lw: 0.42, hump: 0.35, nx: 1, ny: 0.55, nw: 0.95, hl: 1.55, hh: 0.8, snout: 0.75, drop: 0.45, ears: 'leaf', horn: 'curve' }],
    [{ L: 1.9, B: 1.05, leg: 1, lw: 0.32, nx: 0.6, ny: 0.35, nw: 0.65, hl: 1.1, hh: 0.64, snout: 0.4, drop: 0.2, ears: 'round' }, { L: 2.4, B: 1.25, leg: 1.3, lw: 0.36, hump: 0.3, nx: 0.7, ny: 0.1, nw: 0.95, hl: 1.55, hh: 0.76, snout: 0.45, drop: 0.32, ears: 'point', tusk: 1 }, { L: 2.9, B: 1.5, leg: 1.6, lw: 0.55, hump: 0.4, nx: 0.95, ny: 0.5, nw: 1, hl: 1.25, hh: 0.8, snout: 0.5, drop: 0.2, ears: 'round' }],
    [{ L: 2.1, B: 0.72, leg: 1.2, lw: 0.25, nx: 0.85, ny: 0.6, nw: 0.52, hl: 1.05, hh: 0.54, snout: 0.38, drop: 0.12, ears: 'point' }, { L: 2.6, B: 0.95, leg: 2, lw: 0.32, nx: 0.95, ny: 0.8, nw: 0.7, hl: 1.35, hh: 0.62, snout: 0.45, drop: 0.12, ears: 'point' }, { L: 3, B: 1.15, leg: 1.95, lw: 0.45, nx: 0.95, ny: 0.7, nw: 0.8, hl: 1, hh: 0.82, snout: 0.6, drop: 0.15, ears: 'round' }],
    [{ L: 1.9, B: 0.85, leg: 1.3, lw: 0.27, slope: 0.35, nx: 0.8, ny: 0.7, nw: 0.62, hl: 1, hh: 0.6, snout: 0.6, drop: 0.2, ears: 'round', mane: 1 }, { L: 2.4, B: 1.05, leg: 1.9, lw: 0.33, slope: 0.6, nx: 0.95, ny: 0.85, nw: 0.8, hl: 1.2, hh: 0.72, snout: 0.62, drop: 0.2, ears: 'round', mane: 1 }, { L: 2.7, B: 1.25, leg: 2, lw: 0.42, slope: 0.75, nx: 1, ny: 0.8, nw: 0.95, hl: 1.3, hh: 0.85, snout: 0.65, drop: 0.2, ears: 'round', mane: 1 }],
    [{ L: 1.7, B: 1, leg: 0.85, lw: 0.28, slope: 0.25, nx: 0.75, ny: -0.1, nw: 0.5, hl: 1.5, hh: 0.5, snout: 0.3, drop: 0.6, ears: 'round' }, { L: 2.2, B: 1.2, leg: 1.3, lw: 0.33, slope: 0.4, nx: 1, ny: -0.05, nw: 0.55, hl: 1.9, hh: 0.55, snout: 0.3, drop: 0.6, ears: 'round' }, { L: 2.7, B: 1.5, leg: 1.5, lw: 0.44, slope: 0.5, nx: 1.15, ny: -0.1, nw: 0.7, hl: 2.2, hh: 0.68, snout: 0.32, drop: 0.55, ears: 'round' }]
  ];
  const BALD = '#d98f86';
  function invented(l) {
    const o = Object.assign({}, KINDS[l.shape][l.big]), k = [0.78, 1, 1.28][l.long];
    o.leg *= k; o.L *= [0.96, 1, 1.06][l.long]; o.B *= [1.08, 1, 0.9][l.long]; o.eye = [0.13, 0.17, 0.22][l.feel]; o.big = [0.75, 1.05, 1.45][l.feel]; if (l.shape === 0 && l.big === 0 && l.feel === 2) { o.ears = 'long'; o.big = 0.7; }
    o.tail = l.tail ? (l.shape === 0 ? (l.big ? 'thin' : 'bushy') : l.shape === 2 && l.big === 2 ? 'cat' : 'bushy') : (l.shape === 0 && l.big < 2 ? 'puff' : 'short');
    o.col = l.colour; o.pat = l.mark; o.belly = light(l.colour, 0.45); if (l.mark === 0) o.mark = dark(l.colour, 0.4);
    if (l.shape === 4) { o.face = BALD; o.nose = '#5b2a2a'; } if (l.shape === 2 || l.shape === 3) o.muzzle = light(l.colour, 0.6); if (l.shape === 3) o.manec = dark(l.colour, 0.6); return o;
  }
  const built = new Map();
  function parts(l) {
    let p = built.get(l.key); if (p) return p; p = l.real === 'Kangaroo' ? kangaroo() : shape(l.real ? REAL[l.real] : invented(l));
    // How big it comes out, measured once on a small canvas.
    const c = document.createElement('canvas'), q = 8; c.width = 28 * q; c.height = 20 * q; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(14 * q, 16 * q); g.scale(q, q); g.fillStyle = '#fff'; for (const k of ['under', 'main', 'top', 'front']) for (const [s] of p[k]) g.fill(s);
    const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    p.box = [x0 / q - 14, y0 / q - 16, (x1 + 1) / q - 14, (y1 + 1) / q - 16]; built.set(l.key, p); return p;
  }
  const cache = new Map();
  // One picture of a look, about `size` pixels across (the root of width times height), turned to the left if asked. Drawn once, then copied.
  function stamp(l, size, left, shadow = true) {
    const q = Math.max(5, Math.round(size)), id = l.key + '/' + q + (left ? 'l' : 'r') + (shadow ? 's' : ''); let c = cache.get(id); if (c) return c;
    if (cache.size > 1800) cache.clear();
    const p = parts(l), [x0, y0, x1, y1] = p.box, bw = x1 - x0, bh = y1 - y0, s = q / Math.sqrt(bw * bh), m = 2; c = document.createElement('canvas'); c.width = Math.ceil(bw * s) + 2 * m; c.height = Math.ceil(bh * s) + 2 * m + (shadow ? Math.ceil(s * 0.5) : 0);
    const g = c.getContext('2d'); if (left) { g.translate(c.width, 0); g.scale(-1, 1); } g.translate(m - x0 * s, m - y0 * s); g.scale(s, s); g.lineJoin = g.lineCap = 'round';
    if (shadow) { g.fillStyle = 'rgba(6,8,16,.34)'; g.fill(ell((x0 + x1) / 2, 0.02, bw * 0.44, 0.42)); }
    g.strokeStyle = INK; g.lineWidth = Math.max(0.26, 1.9 / s); const all = [...p.under, ...p.main, ...p.top, ...p.front]; for (const [d, , flat] of all) if (!flat) g.stroke(d);
    const fill = l => { for (const [d, f] of l) { g.fillStyle = f; g.fill(d); } };
    fill(p.under); fill(p.main); g.save(); const u = new Path2D(); for (const d of p.coat) u.addPath(d); g.clip(u); fill(p.over); g.restore(); fill(p.main.slice(p.coat.length).filter(d => p.coat.indexOf(d[0]) < 0 && p.main.indexOf(d) >= p.main.length - 3)); fill(p.top); fill(p.front);
    // light from the upper left
    g.globalCompositeOperation = 'source-atop'; const h = g.createLinearGradient(left ? bw * 0.3 : -bw * 0.3, y0, 0, 0); h.addColorStop(0, 'rgba(255,255,255,.26)'); h.addColorStop(0.45, 'rgba(255,255,255,0)'); h.addColorStop(1, 'rgba(8,6,20,.3)'); g.fillStyle = h; g.fillRect(x0 - 1, y0 - 1, bw + 2, -y0 + 0.9);
    cache.set(id, c); return c;
  }
  const urls = new Map();
  // The same picture for lists and buttons, in a box h high.
  function icon(l, h = 20) {
    const id = l.key + '/' + h; let u = urls.get(id); if (!u) {
      if (urls.size > 4000) urls.clear(); const [x0, y0, x1, y1] = parts(l).box, bw = x1 - x0, bh = y1 - y0, W = h * 1.9, k = Math.min(W / bw, h / bh) * 2, s = stamp(l, k * Math.sqrt(bw * bh) - 4, false, false), c = document.createElement('canvas'); c.width = W * 2; c.height = h * 2; const g = c.getContext('2d'), z = Math.min(1, c.width / s.width, c.height / s.height); g.drawImage(s, (c.width - s.width * z) / 2, (c.height - s.height * z) / 2, s.width * z, s.height * z); urls.set(id, u = c.toDataURL());
    }
    return `<img class="mark" width="${Math.round(h * 1.9)}" height="${h}" src="${u}" alt="">`;
  }
  window.EcoFauna = { REAL, stamp, icon, parts, numbers: l => l.real ? REAL[l.real] : invented(l) };
})();
