/* Reads the form of a grown tree. Used to name, to map and to search, never by the growth code.
   measure(t): numbers.  shapes(t): how well it fits plain words such as "cone".  halle(t): which of the 23 architectural models of
   Halle, Oldeman and Tomlinson (Tropical Trees and Forests, Springer 1978) its growth fits. Each model is written as the conditions in the
   book's key (couplets as in Shipunov's reprint of it); where the book has words, the numbers below are CHOSEN. */
(function (root) {
  'use strict';
  const PI = Math.PI, clamp = x => x < 0 ? 0 : x > 1 ? 1 : x, more = (x, t, w) => clamp(0.5 + (x - t) / (2 * w)), less = (x, t, w) => more(-x, -t, w), mean = a => a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0, median = a => a.length ? a.slice().sort((p, q) => p - q)[a.length >> 1] : 0;

  function measure(t) {
    const n = t.n, A = new Float64Array(n); let H = 0.01, area = 0, cz = 0, cx = 0, cy = 0, hang = 0, flat = 0;
    for (let i = 0; i < n; i++) { A[i] = t.leaf[i] + t.flat[i] * t.len[i]; area += A[i]; flat += t.flat[i] * t.len[i]; if (t.z[i] > H) H = t.z[i]; cz += A[i] * t.z[i]; cx += A[i] * t.x[i]; cy += A[i] * t.y[i]; if (t.dz[i] < -0.35) hang += A[i]; }
    area = area || 1e-9; cz /= area; cx /= area; cy /= area; let vz = 0, vr = 0; const zs = [], rows = new Float64Array(24), r2 = new Float64Array(24);
    for (let i = 0; i < n; i++) if (A[i]) { const r = (t.x[i] - cx) ** 2 + (t.y[i] - cy) ** 2, k = Math.min(23, Math.floor(t.z[i] / H * 24)); vz += A[i] * (t.z[i] - cz) ** 2; vr += A[i] * r; rows[k] += A[i]; r2[k] += A[i] * r; zs.push([t.z[i], A[i]]); }
    zs.sort((a, b) => a[0] - b[0]); let c = 0, low = 0, high = H; for (const [z, a] of zs) { if (c < 0.05 * area) low = z; c += a; if (c < 0.97 * area) high = z; }
    const W = 2 * Math.sqrt(2 * vr / area) + 1e-3, third = [0, 1, 2].map(k => { let a = 0, r = 0; for (let i = 0; i < n; i++) if (A[i]) { const q = Math.min(2, Math.max(0, Math.floor((t.z[i] - low) / (high - low + 1e-6) * 3))); if (q === k) { a += A[i]; r += A[i] * ((t.x[i] - cx) ** 2 + (t.y[i] - cy) ** 2); } } return a ? 2 * Math.sqrt(2 * r / a) : 0; });
    const edge = [], band = [0, 1, 2, 3, 4].map(k => { let a = 0, x = 0, y = 0, r = 0; const it = []; for (let i = 0; i < n; i++) if (A[i] && t.z[i] >= low && t.z[i] <= high && Math.min(4, Math.floor((t.z[i] - low) / (high - low + 1e-6) * 5)) === k) { a += A[i]; x += A[i] * t.x[i]; y += A[i] * t.y[i]; it.push(i); } if (!a) { edge.push(0); return 0; } x /= a; y /= a; const far = it.map(i => [Math.hypot(t.x[i] - x, t.y[i] - y), A[i]]).sort((p, q) => p[0] - q[0]); let c = 0; edge.push(2 * far.find(p => (c += p[1]) >= 0.9 * a)[0]); for (const i of it) r += A[i] * ((t.x[i] - x) ** 2 + (t.y[i] - y) ** 2); return 2 * Math.sqrt(2 * r / a); });      // how wide the crown is in five slices, each about its own middle; edge: the width that holds 90% of the leaves
    let stems = 0, big = 0; const cut = Math.min(0.12 * H, 0.8), cross = []; for (let i = 0; i < n; i++) { const z0 = t.p[i] < 0 ? 0 : t.z[t.p[i]]; if (z0 <= cut && t.z[i] > cut) { cross.push([t.area[i], i]); big = Math.max(big, t.area[i]); } } const reach = Float64Array.from(t.z.subarray(0, n)); for (let i = n - 1; i > 0; i--) if (reach[i] > reach[t.p[i]]) reach[t.p[i]] = reach[i]; for (const [a, i] of cross) if (a > 0.08 * big && reach[i] > 0.5 * H) stems++;
    let gaps = 0, peaks = 0; const top = Math.max(...rows); for (let k = 1; k < 23; k++) { if (rows[k] < 0.12 * top && rows.slice(0, k).some(v => v > 0.3 * top) && rows.slice(k + 1).some(v => v > 0.3 * top)) gaps++; if (rows[k] > 0.3 * top && rows[k] > rows[k - 1] && rows[k] >= rows[k + 1]) peaks++; }
    let best = 0, tall = 0; for (let i = 0; i < n; i++) if (t.z[i] > tall) { tall = t.z[i]; best = i; } let winding = 0, path = 0; const p = []; for (let i = best; i >= 0; i = t.p[i]) p.push(i); for (let k = 1; k < p.length; k++) { const a = p[k - 1], b = p[k], ha = Math.hypot(t.dx[a], t.dy[a]), hb = Math.hypot(t.dx[b], t.dy[b]); if (ha > 0.3 && hb > 0.3) winding += Math.atan2(t.dx[b] * t.dy[a] - t.dy[b] * t.dx[a], t.dx[a] * t.dx[b] + t.dy[a] * t.dy[b]); path += t.len[a]; }
    let side = 0; for (const b of t.book) if (b.id && b.made > 2 && !b.shed) side++;
    return { H, W, area, deep: (high - low) / H, cz: cz / H, low: low / H, thick: Math.sqrt(vz / area), hang: hang / area, flat: flat / area, third, band, edge, stems, peaks, gaps, winding: Math.abs(winding) / (2 * PI), path: path / H, side, lean: Math.hypot(cx, cy) / H, slender: H / (2 * t.radius()), n };
  }
  /* How well a tree fits a plain word, 0 to 1. Above 0.5 it counts. */
  const all = a => Math.min(...a), WORDS = {
    'single trunk, no branches': m => all([less(m.flat, 0.4, 0.2), more(m.area, 1, 0.5), less(m.side, 0.5, 0.5), more(m.H, 2, 1), less(m.winding, 1, 0.5), less(m.path, 1.25, 0.12), less(m.hang, 0.3, 0.1)]),
    'cone': m => all([more(m.side, 12, 5), more(m.H, 2.5, 1), less(m.flat, 0.5, 0.2), less(m.low, 0.35, 0.12), less(m.stems, 1.5, 0.5), less(m.lean, 0.15, 0.1), more(m.band[0] / m.H, 0.35, 0.1), less(m.band[0] / m.H, 1.1, 0.2), ...[1, 2, 3, 4].map(k => less(Math.abs(m.band[k] / (m.band[0] + 0.01) - (1 - k * 0.21)), 0.2, 0.07)), ...[1, 2, 3, 4].map(k => less(Math.abs(m.edge[k] / (m.edge[0] + 0.01) - (1 - k * 0.21)), 0.22, 0.07))]),
    'round crown': m => all([more(m.side, 15, 8), more(m.H, 2.5, 1), less(m.flat, 0.4, 0.2), more(m.low, 0.2, 0.08), less(m.stems, 1.5, 0.5), less(m.lean, 0.2, 0.1), more(m.W / m.H, 0.45, 0.15), more(m.H * m.deep / (Math.max(...m.band) + 0.01), 0.6, 0.12), less(m.H * m.deep / (Math.max(...m.band) + 0.01), 1.5, 0.25), ...[0.6, 0.92, 1, 0.92, 0.6].map((w, k) => less(Math.abs(m.band[k] / (Math.max(...m.band) + 0.01) - w), 0.22, 0.07)), ...[0.6, 0.92, 1, 0.92, 0.6].map((w, k) => less(Math.abs(m.edge[k] / (Math.max(...m.edge) + 0.01) - w), 0.24, 0.07))]),
    'weeping': m => all([more(m.hang, 0.5, 0.2), more(m.H, 2.5, 1), more(m.side, 4, 3), more(m.cz, 0.35, 0.1), less(m.W / m.H, 2, 0.5)]),
    'many stems': m => all([more(m.stems, 5, 1.5), more(m.W / m.H, 0.35, 0.15), more(m.H, 2, 0.7), more(m.H / m.W, 0.6, 0.2), more(m.cz, 0.4, 0.1)]),
    'flat top': m => all([more(m.side, 6, 4), less(m.thick / m.W, 0.11, 0.04), more(m.low, 0.55, 0.12), more(m.W / m.H, 0.6, 0.2), more(m.H, 2.5, 1)]),
    'column': m => all([more(m.side, 6, 4), more(m.H / m.W, 5, 1.5), more(m.H, 4, 1.5), less(m.low, 0.5, 0.2), less(m.winding, 1.5, 0.5)]),
    'tiers': m => all([more(m.side, 10, 5), more(m.H, 2.5, 1), more(m.gaps, 2.5, 1), more(m.peaks, 3, 1), more(median(m.band) / m.H, 0.25, 0.08), less(m.hang, 0.25, 0.1), less(m.stems, 1.5, 0.5)]),
    'low mat': m => all([more(m.W / m.H, 3.5, 1), more(m.side, 6, 4), more(m.W, 2, 1)]),
    'vase': m => all([more(m.side, 6, 4), more(m.third[2] / (m.third[1] + 0.01), 1.12, 0.15), more(m.third[1] / (m.third[0] + 0.01), 1.12, 0.15), more(m.thick * 4 / m.W, 0.7, 0.2), more(m.H, 2.5, 1)]),
    'tall tuft': m => all([more(m.low, 0.75, 0.1), less(m.side, 1.5, 1), more(m.H, 4, 1.5), more(m.W, 1, 0.4)]),
    'spiral': m => all([more(m.winding, 3, 1.5), more(m.H, 1.2, 0.5), more(m.path, 1.6, 0.4)]),
    'green blades': m => all([more(m.flat, 0.6, 0.2), more(m.H, 2, 1), more(m.area, 2, 1)]),
    'bottle': m => all([less(m.slender, 9, 3), more(m.H, 2.5, 1), more(m.low, 0.4, 0.1), more(m.side, 4, 3)])
  };
  function shapes(t) { const m = measure(t), o = {}; for (const k in WORDS) o[k] = WORDS[k](m); o.measure = m; return o; }

  /* ---- Halle and Oldeman ---- */
  function features(t) {
    const n = t.n, B = t.book, F = {}, ax = new Map(); let H = 0.01, best = 0; for (let i = 0; i < n; i++) if (t.z[i] > H) { H = t.z[i]; best = i; } F.H = H;
    for (let i = 0; i < n; i++) { let a = ax.get(t.axis[i]); if (!a) ax.set(t.axis[i], a = { L: 0, b: 0, d: 0, seg: [] }); a.L += t.len[i]; a.b += t.bz[i] * t.len[i]; a.d += t.dz[i] * t.len[i]; a.seg.push([t.len[i], t.bz[i], t.dz[i]]); a.z = Math.max(a.z || 0, t.z[i]); }
    for (const a of ax.values()) { a.b /= a.L; a.d /= a.L; let c = 0, p0 = 0, l0 = 0, p1 = 0, l1 = 0, q1 = 0; for (const [l, b, d] of a.seg) { if (c < a.L * 0.4) { p0 += b * l; l0 += l; } else if (c >= a.L * 0.5) { p1 += b * l; q1 += d * l; l1 += l; } c += l; } a.near = p0 / (l0 || 1); a.away = l1 ? p1 / l1 : a.near; a.awayNow = l1 ? q1 / l1 : a.d; }
    const grown = B.filter(b => b.id && b.made >= 3), small = B.filter(b => b.id && b.made < 3 && b.flower), here = grown.filter(b => ax.has(b.id) && ax.get(b.id).L > 0.15); F.axes = grown.length; F.here = here.length; F.lateralFlowers = small.length; F.mainFlower = B[0].flower;
    const trunk = []; for (let i = best; i >= 0; i = t.p[i]) { const a = t.axis[i]; if (!trunk.length || trunk[trunk.length - 1][0] !== a) trunk.push([a, 0]); trunk[trunk.length - 1][1] += t.len[i]; } trunk.reverse(); const TL = trunk.reduce((s, a) => s + a[1], 0), onTrunk = new Set(trunk.map(a => a[0]));
    { let mx = 0, my = 0, r = 0, a = 0; for (let i = 0; i < n; i++) { const w = t.len[i]; mx += w * t.x[i]; my += w * t.y[i]; a += w; } mx /= a; my /= a; for (let i = 0; i < n; i++) r += t.len[i] * ((t.x[i] - mx) ** 2 + (t.y[i] - my) ** 2); F.wide = 2 * Math.sqrt(2 * r / a) / H; } F.straight = H / TL;
    F.mono = (trunk.find(a => a[0] === 0) || [0, 0])[1] / TL; F.trunkAxes = trunk.filter(a => a[1] > 0.08 * TL).length;
    const side = here.filter(b => !onTrunk.has(b.id)), first = side.filter(b => onTrunk.has(b.from)), use = first.length ? first : side; F.side = side.length;
    F.sideTilt = mean(use.map(b => Math.abs(ax.get(b.id).b))); F.sideUp = mean(use.map(b => ax.get(b.id).b)); F.sideEnd = mean(use.map(b => ax.get(b.id).away));
    F.flowerEnds = grown.length ? grown.filter(b => b.flower).length / grown.length : 0; const branchAx = grown.filter(b => !onTrunk.has(b.id)); F.branchEnds = branchAx.length ? branchAx.filter(b => b.flower).length / branchAx.length : 0;
    const base = grown.filter(b => b.far < Math.max(0.35, 0.08 * H)), basal = base.filter(b => ax.has(b.id) && ax.get(b.id).z > 0.45 * H); F.basal = basal.length; F.basalShare = grown.length ? base.length / grown.length : 0; F.basalUp = mean(basal.map(b => ax.get(b.id).b));
    const upper = here.filter(b => !base.includes(b)); F.upper = upper.length / Math.max(1, basal.length + 1); F.upperTilt = mean(upper.map(b => Math.abs(ax.get(b.id).b)));
    F.equal = grown.length ? grown.filter(b => b.equal).length / grown.length : 0; F.allUp = here.length ? here.filter(b => ax.get(b.id).b > 0.45).length / here.length : 0;
    const kids = new Map(); for (const b of grown) kids.set(b.from, (kids.get(b.from) || 0) + 1); const ended = B.filter(b => b.flower && b.made >= 3 && t.round - b.end > 6); F.perModule = ended.length ? mean(ended.map(b => kids.get(b.id) || 0)) : 0; F.modules = ended.length;
    const born = [...new Set(B.filter(b => b.from === 0 && b.id && (b.made >= 3)).map(b => b.round))].sort((a, b) => a - b), gap = born.slice(1).map((v, i) => v - born[i]); F.gap = median(gap); F.gapSpread = gap.length ? Math.sqrt(mean(gap.map(g => (g - mean(gap)) ** 2))) / mean(gap) : 9; F.rounds = born.length;
    const shed = grown.filter(b => b.from === 0 && !b.merged); F.shed = shed.length ? shed.filter(b => b.shed || !ax.has(b.id)).length / shed.length : 0;
    // how branches go on: by new shoots that take over while the old end turns up and lives (apposition)
    const links = grown.filter(b => b.from > 0 && !onTrunk.has(b.id) && ax.has(b.from) && ax.has(b.id)); F.links = links.length; F.turnUp = links.length ? links.filter(b => ax.get(b.from).away > ax.get(b.from).near + 0.3 && !B[b.from].flower).length / links.length : 0;
    // relays of the trunk: how each new trunk shoot compares with its sisters
    const relay = trunk.slice(1).map(a => B[a[0]]).filter(b => ax.has(b.id) && b.made >= 3), rel = relay.map(b => { const s = grown.filter(c => c.id !== b.id && c.from === b.from && ax.has(c.id)); return { b, a: ax.get(b.id), s, same: s.filter(c => Math.abs(c.round - b.round) < 1), before: s.filter(c => b.round - c.round >= 2 || c.round < b.round) }; }); F.relay = relay.length;
    F.twins = rel.length ? mean(rel.map(r => r.same.length && Math.abs(mean(r.same.map(c => c.tilt)) - r.b.tilt) < 0.2 ? 1 : 0)) : 0; F.rose = rel.length ? mean(rel.map(r => r.same.length ? r.a.d - mean(r.same.map(c => ax.get(c.id).d)) : 0)) : 0;
    F.later = rel.length ? mean(rel.map(r => r.before.length ? 1 : 0)) : 0; F.relayUp = mean(rel.map(r => r.a.b)); F.relayTilt = mean(rel.map(r => r.b.tilt));
    const list = here.map(b => ax.get(b.id)); F.arch = list.length ? list.filter(a => a.near > 0.6 && a.away < 0.45).length / list.length : 0; F.droop = list.length ? mean(list.map(a => a.away - a.awayNow)) : 0; F.bornUp = list.length ? list.filter(a => a.near > 0.5 && a.away > 0.4).length / list.length : 0;
    F.bornFlat = here.length ? here.filter(b => Math.abs(ax.get(b.id).b) < 0.5).length / here.length : 0; const tr = []; for (let i = best; i >= 0; i = t.p[i]) if (t.axis[i]) tr.push([t.len[i], t.bz[i], t.dz[i]]); const tl = tr.reduce((s, a) => s + a[0], 0) || 1; F.trunkBorn = tr.reduce((s, a) => s + a[0] * a[1], 0) / tl; F.trunkNow = tr.reduce((s, a) => s + a[0] * a[2], 0) / tl;
    return F;
  }
  const size = F => more(F.H, 1.5, 0.6), some = F => all([more(F.axes, 10, 5), more(F.here, 7, 3), more(F.side, 5, 3)]), tall = F => more(F.straight, 0.75, 0.1), rhythm = F => all([more(F.gap, 2.6, 1.2), less(F.gapSpread, 0.5, 0.3), more(F.rounds, 2.5, 1.5)]), steady = F => all([less(F.gap, 2.5, 1.2), more(F.rounds, 4, 2)]);
  const MODELS = {   // the conditions of the key, in its order
    'Holttum': ['One stem, no branches; flowers once at the top and dies', F => [size(F), tall(F), less(F.lateralFlowers, 0.5, 0.5), less(F.axes, 0.5, 0.5), F.mainFlower]],
    'Corner': ['One stem, no branches; flowers at the side, goes on growing', F => [size(F), tall(F), less(F.axes, 0.5, 0.5), 1 - F.mainFlower, more(F.lateralFlowers, 1.5, 1)]],
    'Tomlinson': ['Equal upright stems, each from the base of the last', F => [size(F), more(F.wide, 0.14, 0.06), tall(F), more(F.basal, 3, 1), more(F.basalUp, 0.6, 0.2), more(F.basalShare, 0.6, 0.2), less(F.upper, 1, 0.8)]],
    'Schoute': ['The tip divides into two equal halves, again and again', F => [size(F), some(F), tall(F), more(F.equal, 0.7, 0.2), more(F.allUp, 0.6, 0.2), less(F.flowerEnds, 0.5, 0.2)]],
    'Chamberlain': ['Looks unbranched: each shoot flowers and one new upright shoot takes over', F => [size(F), tall(F), less(F.wide, 0.3, 0.1), less(F.side / F.trunkAxes, 0.7, 0.3), more(F.trunkAxes, 3, 1), more(F.flowerEnds, 0.6, 0.2), more(F.allUp, 0.7, 0.2), less(F.perModule, 1.35, 0.3), more(F.modules, 3.5, 1.5)]],
    'Leeuwenberg': ['Each shoot flowers, and two or more equal upright shoots take over', F => [size(F), some(F), tall(F), more(F.flowerEnds, 0.6, 0.2), more(F.allUp, 0.6, 0.2), more(F.perModule, 1.6, 0.4), less(F.mono, 0.6, 0.2), less(F.rose, 0.25, 0.1)]],
    'McClure': ['New upright trunks from the base, each with level branches', F => [size(F), tall(F), more(F.basal, 1.5, 1), more(F.basalUp, 0.55, 0.2), more(F.upper, 2, 1.5), less(F.upperTilt, 0.4, 0.15)]],
    'Koriba': ['New shoots start alike; one of them later straightens up and becomes trunk', F => [size(F), some(F), tall(F), more(F.relay, 1.5, 1), more(F.twins, 0.6, 0.2), more(F.rose, 0.25, 0.12), more(F.flowerEnds, 0.4, 0.2), less(F.mono, 0.6, 0.2)]],
    'Prévost': ['Level branch shoots first, the trunk shoot later; all shoots end in flowers', F => [size(F), some(F), tall(F), more(F.relay, 1.5, 1), more(F.later, 0.6, 0.2), more(F.relayUp, 0.65, 0.2), less(F.sideTilt, 0.45, 0.15), more(F.branchEnds, 0.5, 0.2), less(F.mono, 0.6, 0.2)]],
    'Fagerlind': ['One leader, branches in bursts; level branches built of shoots that flower', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), rhythm(F), less(F.sideTilt, 0.45, 0.15), more(F.branchEnds, 0.5, 0.2)]],
    'Petit': ['One leader, branches all the time; level branches built of shoots that flower', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), steady(F), less(F.sideTilt, 0.45, 0.15), more(F.branchEnds, 0.5, 0.2)]],
    'Nozeran': ['Trunk of upright relays, each ending in level branches that go on growing', F => [size(F), some(F), tall(F), more(F.relay, 1.5, 1), more(F.relayUp, 0.65, 0.2), less(F.mono, 0.6, 0.2), less(F.sideTilt, 0.45, 0.15), less(F.branchEnds, 0.3, 0.15), more(F.later, 0.6, 0.2)]],
    'Aubréville': ['One leader in bursts; branches spread by new shoots while old ends turn up', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), rhythm(F), more(F.links, 3, 2), more(F.turnUp, 0.5, 0.2), less(F.branchEnds, 0.4, 0.2)]],
    'Massart': ['One leader in bursts, level branches in tiers', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), rhythm(F), less(F.sideTilt, 0.4, 0.15), less(F.turnUp, 0.4, 0.2), less(F.branchEnds, 0.4, 0.2)]],
    'Roux': ['One leader, level branches all the time, long-lived', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), steady(F), less(F.sideTilt, 0.4, 0.15), less(F.branchEnds, 0.4, 0.2), less(F.shed, 0.4, 0.15)]],
    'Cook': ['As Roux, but the level branches are dropped like compound leaves', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), steady(F), less(F.sideTilt, 0.4, 0.15), less(F.branchEnds, 0.4, 0.2), more(F.shed, 0.6, 0.15)]],
    'Scarrone': ['One leader in bursts; upright branches that end in flowers', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), rhythm(F), more(F.sideEnd, 0.5, 0.15), more(F.branchEnds, 0.5, 0.2)]],
    'Stone': ['One leader, branches all the time; upright branches that end in flowers', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), steady(F), more(F.sideEnd, 0.5, 0.15), more(F.branchEnds, 0.5, 0.2)]],
    'Rauh': ['One leader in bursts; upright branches just like the trunk', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), rhythm(F), more(F.sideEnd, 0.5, 0.15), less(F.branchEnds, 0.3, 0.15)]],
    'Attims': ['One leader, branches all the time; upright branches just like the trunk', F => [size(F), some(F), tall(F), more(F.mono, 0.75, 0.2), steady(F), more(F.sideEnd, 0.5, 0.15), less(F.branchEnds, 0.3, 0.15)]],
    'Mangenot': ['Each shoot starts upright and then turns level; the next one stacks on it', F => [size(F), some(F), more(F.arch, 0.5, 0.2), more(F.trunkAxes, 2.5, 1), less(F.mono, 0.6, 0.2)]],
    'Champagnat': ['Upright shoots that sag under their own weight; the next one stacks on the bend', F => [size(F), some(F), more(F.bornUp, 0.55, 0.2), more(F.droop, 0.25, 0.12), more(F.trunkAxes, 2.5, 1), less(F.mono, 0.6, 0.2)]],
    'Troll': ['All shoots grow level; the trunk straightens up later', F => [size(F), some(F), more(F.bornFlat, 0.6, 0.2), less(F.trunkBorn, 0.55, 0.15), more(F.trunkNow, 0.65, 0.15), more(F.trunkNow - F.trunkBorn, 0.2, 0.1), more(F.trunkAxes, 1.8, 0.8), less(F.mono, 0.6, 0.2)]]
  };
  function halle(t) { const F = features(t), fit = {}; let best = null, top = 0; for (const k in MODELS) { const c = MODELS[k][1](F), lo = all(c); fit[k] = { fit: lo, near: 0.6 * mean(c) + 0.4 * lo }; if (lo > top) { top = lo; best = k; } } return { model: top >= 0.5 ? best : null, fit, features: F }; }

  /* A point for each tree, for telling trees apart: 12 numbers of about the same size. */
  function vector(m) { const l = Math.log; return [l(m.H), l(m.W + 0.1), 3 * m.cz, 3 * m.low, 3 * m.hang, 2 * m.flat, Math.min(3, l(m.stems + 1)), l(m.thick + 0.1), (m.third[2] - m.third[0]) / m.W * 2, Math.min(4, m.winding), 0.7 * l(m.side + 1), 3 * Math.min(1, m.lean)]; }
  const api = { measure, shapes, WORDS: Object.keys(WORDS), fitWord: (k, m) => WORDS[k](m), features, halle, MODELS, vector };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TreeForm = api;
})(typeof self !== 'undefined' ? self : globalThis);
