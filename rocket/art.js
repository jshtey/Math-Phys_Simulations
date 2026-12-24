/* Drawing: the rocket and its parts, flames, smoke, blasts, ground and sky. Reads the physics, never changes it. */
'use strict';
const Art = (() => {
  const P = RocketPhysics, R = RocketParts, clamp = P.clamp, mix = (a, b, f) => a + (b - a) * f, hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  // ---- colors ----
  const encode = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
  const toRGB = (X, Y, Z) => [3.2406 * X - 1.5372 * Y - .4986 * Z, -.9689 * X + 1.8758 * Y + .0415 * Z, .0557 * X - .204 * Y + 1.057 * Z];
  /* Color of the sky at a height (m) looking `up` degrees above the horizon, from the light engine's table. */
  function sky(h, up) {
    const km = clamp(h / 1000, 0, 119.9), H = SKY.heights, U = SKY.ups; let i = 0; while (H[i + 1] <= km) i++; let j = 0; up = clamp(up, 0, 89.9); while (U[j + 1] <= up) j++;
    const f = (km - H[i]) / (H[i + 1] - H[i]), g = (up - U[j]) / (U[j + 1] - U[j]), q = [0, 1, 2].map(k => mix(mix(SKY.rows[i][j][k], SKY.rows[i][j + 1][k], g), mix(SKY.rows[i + 1][j][k], SKY.rows[i + 1][j + 1][k], g), f));
    const rgb = toRGB(...q).map(v => encode(1 - Math.exp(-Math.max(0, v) * .1))); rgb.light = q[1]; return rgb;
  }
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  // Glow of hot metal: Planck's law seen by the eye (from Space sandbox; eye curves by Wyman, Sloan and Shirley 2013)
  const lobe = (x, m, a, b) => Math.exp(-.5 * ((x - m) / (x < m ? a : b)) ** 2), EYE = []; for (let nm = 380; nm <= 780; nm += 5) EYE.push([nm, 1.056 * lobe(nm, 599.8, 37.9, 31) + .362 * lobe(nm, 442, 16, 26.7) - .065 * lobe(nm, 501.1, 20.4, 26.2), .821 * lobe(nm, 568.8, 46.9, 40.5) + .286 * lobe(nm, 530.9, 16.3, 31.1), 1.217 * lobe(nm, 437, 11.8, 36) + .681 * lobe(nm, 459, 26, 13.8)]);
  const eye = T => { let X = 0, Y = 0, Z = 0; for (const [nm, x, y, z] of EYE) { const l = nm * 1e-9, p = 1.191042972e-16 / l ** 5 / Math.expm1(.01438776877 / (l * T)); X += p * x; Y += p * y; Z += p * z; } return [X, Y, Z]; }, hot = new Map(), Y0 = Math.log(eye(2300)[1]), YD = Math.log(eye(798)[1]);
  function glow(T) { T = clamp(T, 300, 12000); const k = Math.round(T / 20); if (hot.has(k)) return hot.get(k); const e = eye(k * 20), c = toRGB(...e).map(v => Math.max(0, v)), top = Math.max(...c), out = c.map(v => encode(v / top)); out.seen = T < 798 ? 0 : clamp((Math.log(e[1]) - YD) / (Y0 - YD), 0, 1); hot.set(k, out); return out; }   // nothing shows below 798 K (Draper)

  // ---- parts, drawn with s (meters down from the tip) as y, x across ----
  const METAL = [[0, '#6f7a92'], [.18, '#c6cfe0'], [.38, '#ffffff'], [.7, '#aab4ca'], [1, '#535d75']], DARK = [[0, '#1b2030'], [.35, '#59627a'], [.55, '#434b61'], [1, '#141826']], BLACK = [[0, '#0f121c'], [.35, '#3b4256'], [1, '#0a0c14']];
  const shade = (c, w, stops) => { const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); for (const [a, k] of stops) g.addColorStop(a, k); return g; };
  function bell(c, x, y, w, l, stops = DARK) { c.beginPath(); c.moveTo(x - w * .2, y); c.quadraticCurveTo(x - w * .28, y + l * .45, x - w / 2, y + l); c.lineTo(x + w / 2, y + l); c.quadraticCurveTo(x + w * .28, y + l * .45, x + w * .2, y); c.closePath(); const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0); for (const [a, k] of stops) g.addColorStop(a, k); c.fillStyle = g; c.fill(); }
  function part(c, p, o = {}) {
    const w = p.w, y = p.s, l = p.len, up = o.above, down = o.below;
    if (p.t === 'nose') { c.beginPath(); c.moveTo(-w / 2, y + l); c.quadraticCurveTo(-w / 2, y + l * .42, 0, y); c.quadraticCurveTo(w / 2, y + l * .42, w / 2, y + l); c.closePath(); c.fillStyle = shade(c, w, METAL); c.fill(); c.save(); c.clip(); c.fillStyle = '#ff6a3d'; c.fillRect(-w, y, 2 * w, l * .3); c.restore(); }
    else if (p.t === 'chute') { const t = w * (up ? .9 : .42); c.beginPath(); c.moveTo(-w * .42, y + l); c.lineTo(-t / 2, y + l * .25); c.quadraticCurveTo(0, y - l * .1, t / 2, y + l * .25); c.lineTo(w * .42, y + l); c.closePath(); c.fillStyle = shade(c, w, [[0, '#8c3420'], [.4, '#ff8a5c'], [1, '#76291a']]); c.fill(); c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-w * .04, y + l * .15, w * .08, l * .8); }
    else if (p.t === 'capsule') {
      const top = w * .36; c.beginPath(); c.moveTo(-top / 2, y); c.lineTo(top / 2, y); c.lineTo(w / 2, y + l * .86); c.lineTo(-w / 2, y + l * .86); c.closePath(); c.fillStyle = shade(c, w, [[0, '#3f475c'], [.35, '#b9c2d6'], [.6, '#8590a8'], [1, '#2c3346']]); c.fill();
      c.beginPath(); c.moveTo(-w / 2, y + l * .86); c.quadraticCurveTo(0, y + l * 1.14, w / 2, y + l * .86); c.closePath(); c.fillStyle = '#4a3326'; c.fill();
      c.fillStyle = '#ffd98a'; for (const x of [-.14, .14]) { c.beginPath(); c.ellipse(x * w, y + l * .45, w * .07, w * .085, 0, 0, 7); c.fill(); } c.strokeStyle = 'rgba(20,26,42,.6)'; c.lineWidth = w * .015; c.strokeRect(-w * .055, y + l * .62, w * .11, l * .2);
    } else if (p.t === 'satellite') {
      if (up) { c.fillStyle = shade(c, w, METAL); c.fillRect(-w / 2, y, w, l); c.fillStyle = 'rgba(20,28,48,.78)'; c.fillRect(-w * .3, y + l * .12, w * .6, l * .74); }
      const b = w * .26; c.fillStyle = shade(c, b, [[0, '#8a6417'], [.4, '#ffd66b'], [1, '#76530f']]); c.fillRect(-b / 2, y + l * .28, b, l * .44); c.fillStyle = '#3d7be0'; const pw = up ? w * .12 : w * .9; for (const k of [-1, 1]) c.fillRect(k > 0 ? b / 2 + w * .02 : -b / 2 - w * .02 - pw, y + l * .33, pw, l * .32); c.strokeStyle = '#dfe6f7'; c.lineWidth = w * .02; c.beginPath(); c.arc(0, y + l * .24, w * .09, .2, 2.94); c.stroke();
      if (!up) { c.fillStyle = '#59627a'; c.fillRect(-w * .3, y + l * .86, w * .6, l * .14); }
    } else if (p.t === 'separator') { const a = up || w, b = down || w; c.beginPath(); c.moveTo(-a / 2, y); c.lineTo(a / 2, y); c.lineTo(b / 2, y + l); c.lineTo(-b / 2, y + l); c.closePath(); c.fillStyle = shade(c, Math.max(a, b), BLACK); c.fill(); c.fillStyle = '#ffc247'; const n = 7; for (let i = 0; i < n; i++) c.fillRect(-a * .47 + i * a * .94 / n, y + l * .04, a * .06, l * .1); }
    else if (p.t === 'tank') {
      c.fillStyle = shade(c, w, METAL); const e = Math.min(w * .08, l * .1); c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(w / 2, y); c.lineTo(w / 2, y + l); c.lineTo(-w / 2, y + l); c.closePath(); c.fill(); c.fillStyle = 'rgba(30,38,60,.3)'; c.fillRect(-w / 2, y + e * .3, w, Math.min(.12, w * .02)); c.fillRect(-w / 2, y + l - e * .4, w, Math.min(.12, w * .02));
      const gw = w * .2, gl = l * .84, gy = y + l * .08, f = clamp(o.full ?? p.fill ?? 1, 0, 1), ink = o.ink || [255, 176, 84]; c.fillStyle = 'rgba(16,21,38,.8)'; c.fillRect(-gw / 2, gy, gw, gl); c.fillStyle = css(ink); c.fillRect(-gw / 2, gy + gl * (1 - f), gw, gl * f);
    } else if (p.t === 'engine') {
      const skirt = .12 * w, bl = l - skirt * .6, n = Math.min(p.n, 7), b = Math.min(p.bell, w * 1.25 / Math.max(1, n * .82)), gap = n > 1 ? Math.min((w - b) / (n - 1), b * 1.05) : 0; if (p.n > n) for (let i = 0; i < n - 1; i++) bell(c, (i - (n - 2) / 2) * gap, y + skirt * .5, b, bl * .94, BLACK);
      for (let i = 0; i < n; i++) bell(c, (i - (n - 1) / 2) * gap, y + skirt * .6, b, bl); c.fillStyle = shade(c, w, DARK); c.fillRect(-w / 2, y, w, skirt);
    } else if (p.t === 'fins') {
      const h = p.hostW / 2, b = p.base, q = p.chord, s = p.span; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * h, b - q); c.lineTo(k * (h + s), b - q * .35); c.lineTo(k * (h + s), b + q * .08); c.lineTo(k * h, b); c.closePath(); c.fillStyle = k < 0 ? '#ff7a4d' : '#c94a26'; c.fill(); } if (p.n > 2) { c.fillStyle = '#e4582f'; c.beginPath(); c.moveTo(-s * .05, b - q); c.lineTo(s * .05, b - q); c.lineTo(s * .05, b + q * .08); c.lineTo(-s * .05, b + q * .08); c.closePath(); c.fill(); }
    } else if (p.t === 'booster') for (const k of [-1, 1]) { const x = o.loose ? 0 : k * (p.hostW / 2 + p.d / 2 + .04 * p.d), t = p.base - p.l; c.save(); c.translate(x, 0); c.fillStyle = shade(c, p.d, METAL); c.beginPath(); c.moveTo(-p.d / 2, p.base - p.d * .3); c.lineTo(-p.d / 2, t + 1.4 * p.d); c.quadraticCurveTo(-p.d / 2, t + p.d * .5, 0, t); c.quadraticCurveTo(p.d / 2, t + p.d * .5, p.d / 2, t + 1.4 * p.d); c.lineTo(p.d / 2, p.base - p.d * .3); c.closePath(); c.fill(); c.fillStyle = '#ff7a4d'; c.fillRect(-p.d / 2, t + p.l * .25, p.d, p.d * .16); c.fillRect(-p.d / 2, t + p.l * .75, p.d, p.d * .16); bell(c, 0, p.base - p.d * .32, p.d * .9, p.d * .55); c.restore(); if (o.loose) break; }
  }
  const order = { booster: 0, fins: 1, engine: 2, tank: 3 };
  /* Draws parts around their own axis. ctx is set so that 1 unit is 1 meter, x across and y down along the rocket. */
  function rocket(c, parts, o = {}) {
    const main = parts.filter(p => p.len > 0).sort((a, b) => a.s - b.s);
    for (const p of [...parts].sort((a, b) => (order[a.t] ?? 4) - (order[b.t] ?? 4))) { const k = main.indexOf(p); part(c, p, { above: k > 0 ? main[k - 1].w : 0, below: k >= 0 && main[k + 1] ? main[k + 1].w : 0, full: o.full ? o.full(p) : undefined, ink: o.ink && o.ink(p), loose: o.loose }); }
  }
  // Flame: size from thrust; it swells as the air gets thinner, as real exhaust does. The shape and flicker are drawn, not solved.
  function flame(c, x, y, w, power, p, ink, t, seed = 0) {
    if (power <= .01) return; const thin = clamp(Math.log10(101325 / Math.max(p, 1)) / 5, 0, 1), wide = w * (1 + 4.5 * thin * thin), len = w * (7 + 4 * thin) * (.35 + .65 * power) * (.93 + .07 * Math.sin(t * 61 + seed) + .05 * Math.sin(t * 97 + seed * 3)), a = mix(.8, .2, thin), N = 7;
    c.save(); c.translate(x, y); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) { const k = 1 - .86 * i / (N - 1), l = len * (.25 + .75 * k), f = i / (N - 1), col = [255, mix(ink[1], 246, f), mix(ink[2], 225, f)], g = c.createLinearGradient(0, 0, 0, l), q = a * (.3 + .35 * f); g.addColorStop(0, css(col, q)); g.addColorStop(.3, css(col, q * .75)); g.addColorStop(1, css([255, col[1] * .5, col[2] * .3], 0)); c.fillStyle = g; const n = w * .46 * Math.min(1, k + .25), v = Math.max(n, wide * .5 * k); c.beginPath(); c.moveTo(-n, 0); c.bezierCurveTo(-v * 1.15, l * .16, -v, l * .6, 0, l); c.bezierCurveTo(v, l * .6, v * 1.15, l * .16, n, 0); c.closePath(); c.fill(); }
    c.restore();
  }
  let puff; function softDot() { if (puff) return puff; puff = document.createElement('canvas'); puff.width = puff.height = 64; const c = puff.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.45, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return puff; }
  const tints = new Map(); function dot(rgb) { const k = rgb.map(v => Math.round(v / 16)).join(); if (tints.has(k)) return tints.get(k); const s = softDot(), o = document.createElement('canvas'); o.width = o.height = 64; const c = o.getContext('2d'); c.drawImage(s, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = css(rgb); c.fillRect(0, 0, 64, 64); if (tints.size > 300) tints.clear(); tints.set(k, o); return o; }
  return { sky, css, glow, rocket, part, flame, dot, hash, mix };
})();
