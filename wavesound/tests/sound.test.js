/* node wavesound/tests/sound.test.js : checks the physics, the drum's sound and the melody's pitch. */
'use strict';
const assert = require('assert'), Box = require('../physics.js'), Engine = require('../engine.js'), M = require('../melody.js'), { WaveSim } = require('../../wave-physics.js');
const SR = 48000, box = Box(), test = (name, f) => { console.log('ok  ' + name + ': ' + f()); };
function play(engine, seconds, each) {
  const n = Math.ceil(seconds * SR / 128), L = new Float32Array(n * 128), R = new Float32Array(n * 128);
  for (let i = 0; i < n; i++) { if (each) each(i * 128 / SR, i); engine.render(L.subarray(i * 128, i * 128 + 128), R.subarray(i * 128, i * 128 + 128)); }
  return [L, R];
}
// The strongest frequency near f, from the sound alone: a windowed Fourier sum, found by a scan finer than the peak's width and then refined
function measure(s, f, span, from = 0) {
  const n = s.length - from, power = g => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), p = 2 * Math.PI * g * i / SR; a += w * s[from + i] * Math.cos(p); b += w * s[from + i] * Math.sin(p); } return a * a + b * b; };
  const step = 0.4 * SR / n; let best = f, most = -1;
  for (let g = f - span; g <= f + span; g += step) { const v = power(g); if (v > most) { most = v; best = g; } }
  for (let w = step; w > 0.002; w /= 4) { let top = -1, at = best; for (let k = -6; k <= 6; k++) { const v = power(best + w * k / 6); if (v > top) { top = v; at = best + w * k / 6; } } best = at; }
  return best;
}
const drum = (low, ring, tone, x, y) => {
  const e = Engine(SR, box.N), w = Float64Array.from({ length: box.N }, (_, k) => box.shape(k, x, y));
  e.msg({ set: { vol: 1, run: 1, drum: 1 }, freqs: box.freqs(low), rates: box.rates(ring, tone) }); e.msg({ left: w, right: w });
  play(e, 0.4); return e;
};

test('the sum of standing waves agrees with the grid solver of the 2D Wave Sandbox', () => {
  // The same tap in both. The solver's box runs from cell 0 to nx-1, and its leapfrog steps are half a step late for a kick.
  const errors = [1, 2].map(fine => {
    const nx = 240 * fine + 1, ny = 160 * fine + 1, sim = WaveSim(nx, ny), b = Box(), s = 0.09, c = 0.5; sim.c = c; sim.damping = 1;
    const v = 1e-3, X = Math.round(0.9 * (ny - 1)), Y = Math.round(0.4 * (ny - 1)), r = s * (ny - 1);
    for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) sim.prev[y * nx + x] -= v * Math.exp(-((x - X) ** 2 + (y - Y) ** 2) / (2 * r * r));
    const low = c * (ny - 1) / 2 * Math.hypot(1 / 1.5, 1) / (ny - 1) ** 2;       // swings a step
    const a = b.tap(X / (ny - 1), Y / (ny - 1), s); b.kick(a);
    const scale = v / (0.62 / s * 2 * Math.PI * low);
    let err = 0, all = 0; const px = Math.round(0.45 * (ny - 1)), py = Math.round(0.7 * (ny - 1));
    for (let i = 1; i <= 900 * fine; i++) {
      sim.step(); b.step(1, low, 0);
      if (i % fine === 0) { const u = scale * b.at(px / (ny - 1), py / (ny - 1)); err += (sim.u[py * nx + px] - u) ** 2; all += u * u; }
    }
    return Math.sqrt(err / all);
  });
  assert(errors[1] < 0.02 && errors[1] < errors[0] / 3, String(errors));
  return errors.map(e => (100 * e).toFixed(2) + '%').join(' off, and with cells half as big ') + ' off (over 2.8 crossings of the short side)';
});

test('each standing wave sounds at its exact frequency', () => {
  let worst = 0;
  for (const low of [60, 150, 440]) for (const [m, n] of [[1, 1], [2, 1], [1, 2], [3, 2], [6, 4], [17, 13], [1, 23]]) {
    const e = drum(low, 6, 0, 0.31, 0.27), k = box.m.findIndex((a, i) => a === m && box.n[i] === n), a = new Float32Array(box.N); assert(k >= 0); a[k] = 0.3; e.msg({ kick: a });
    // straight from the formula, with c set so that the 1 x 1 wave is at `low`
    const c = 2 * low / Math.sqrt(1 / 1.5 ** 2 + 1), exact = c / 2 * Math.sqrt((m / 1.5) ** 2 + n ** 2);
    worst = Math.max(worst, Math.abs(1200 * Math.log2(measure(play(e, 1)[0], exact * 1.004, exact * 0.02 + 2) / exact)));
  }
  assert(worst < 0.5, worst); return 'within ' + worst.toFixed(3) + ' cents, 60 Hz to 8.4 kHz';
});

test('a tap rings at the frequencies of the box', () => {
  const e = drum(150, 8, 0, 0.42, 0.36); e.msg({ kick: box.tap(0.97, 0.61, 0.08, 0.3) }); const s = play(e, 3)[0]; let worst = 0;
  for (const [m, n] of [[1, 1], [2, 1], [1, 2], [3, 1]]) { const x = 150 * box.ratio[box.m.findIndex((a, i) => a === m && box.n[i] === n)]; worst = Math.max(worst, Math.abs(measure(s, x, 3) - x)); }
  assert(worst < 0.1, worst); return 'peaks within ' + worst.toFixed(3) + ' Hz';
});

test('the sound is the height at the dot', () => {
  const low = 150, e = drum(low, 4, 0, 0.5, 0.3), b = Box(), a = box.tap(1.1, 0.6, 0.1, 0.3), fade = Math.log(1000) / 4; b.kick(a); e.msg({ kick: a });
  const s = play(e, 0.05)[0], D = Math.ceil(0.004 * SR); let worst = 0, top = 0;     // the limiter looks ahead by D samples
  const d = b.step.bind(b);
  for (let i = 0; i + D < s.length; i++) { const u = b.at(0.5, 0.3); worst = Math.max(worst, Math.abs(s[i + D] - u)); top = Math.max(top, Math.abs(u)); d(1 / SR, low, fade); }
  assert(worst / top < 0.01, worst / top); return 'sample by sample within ' + (100 * worst / top).toFixed(2) + '%';
});

test('ring time is the time to fade by 60 dB', () => {
  const e = drum(200, 2, 0.05, 0.6, 0.5), a = new Float32Array(box.N); a[0] = 0.5; e.msg({ kick: a }); const s = play(e, 2.2)[0];
  const top = t => { let m = 0; for (let i = t * SR | 0; i < (t + 0.02) * SR; i++) m = Math.max(m, Math.abs(s[i])); return m; };
  const db = 20 * Math.log10(top(0.1) / top(2.1)); assert(Math.abs(db - 60) < 0.5, db); return db.toFixed(2) + ' dB in 2 s';
});

test('standing waves left out of the sum are negligible', () => {
  const wide = Box(1.5, 48), a = wide.tap(0.7, 0.45, 0.05); let kept = 0, lost = 0;
  for (let k = 0; k < wide.N; k++) if ((wide.m[k] / 1.5) ** 2 + wide.n[k] ** 2 <= 576) kept += a[k] ** 2; else lost += a[k] ** 2;
  const p = Math.sqrt(lost / kept); assert(p < 0.005, p); return (100 * p).toFixed(3) + '% with the smallest finger';
});

test('melody pitch follows height', () => {
  assert.equal(M.hertz(69), 440); assert.equal(M.pitch(-1, 'smooth', 57, 2), 57); assert.equal(M.pitch(1, 'smooth', 57, 2), 81); assert.equal(M.pitch(5, 'smooth', 57, 2), 81);
  let worst = 0, before = 0;
  for (const h of [-1, -0.62, -0.3, 0, 0.27, 0.5, 0.81, 1]) for (const scale of ['smooth', 'pentatonic']) {
    const note = M.pitch(h, scale, 57, 2), f = M.hertz(note), e = Engine(SR, 1);
    if (scale === 'smooth') { assert(f > before); before = f; assert(Math.abs(f - 220 * 2 ** (h + 1)) < 1e-9); } else assert([0, 2, 4, 7, 9].includes((note - 57) % 12));
    e.msg({ set: { vol: 1, run: 1, drum: 0, melody: 1, pluck: scale !== 'smooth' } }); e.msg({ voices: [{ f, g: 1, pan: 0.5, note }] });
    worst = Math.max(worst, Math.abs(1200 * Math.log2(measure(play(e, 0.8)[0], f * 1.003, f * 0.02, 9600) / f)));
  }
  assert(worst < 1, worst); return 'sound within ' + worst.toFixed(2) + ' cents of the pitch asked for';
});

test('a snapped pitch is the nearest note of the scale', () => {
  for (const scale of ['pentatonic', 'major', 'minor', 'chromatic']) for (let h = -1; h <= 1; h += 0.01) {
    const raw = M.pitch(h, 'smooth', 48, 3), n = M.pitch(h, scale, 48, 3), all = M.notes(scale, 48, 3);
    assert(all.includes(n) && all.every(a => Math.abs(a - raw) >= Math.abs(n - raw) - 1e-9));
  } return 'in 4 scales, at 201 heights each';
});

test('typed functions', () => {
  const v = (s, x = 1.3, t = 0.4) => M.parse(s)(x, t), near = (a, b) => assert(Math.abs(a - b) < 1e-12, `${a} ${b}`);
  near(v('-x^2'), -1.69); near(v('2x sin(3x - t)'), 2.6 * Math.sin(3.5)); near(v('y = 2^-x'), 2 ** -1.3); near(v('x^2^0.5'), 1.3 ** (2 ** 0.5)); near(v('1 - 2 - 3'), -4); near(v('8/2/2'), 2); near(v('x²+π'), 1.69 + Math.PI); near(v('f(x)=exp(-x)abs(x-2)'), Math.exp(-1.3) * 0.7);
  for (const bad of ['', 'sin x', 'sin(x', 'x+', 'alert(1)', 'x)', '*x', 'constructor']) assert.throws(() => M.parse(bad), Error, bad);
  assert.throws(() => M.range(M.parse('sqrt(-1-x)'), 0, 12)); return '8 right, 9 mistakes caught';
});

test('nothing gets past the limiter', () => {
  const e = drum(100, 12, 0, 0.7, 0.5); e.msg({ set: { echo: 0.7, melody: 1, bright: true }, voices: [220, 330, 440, 550].map(f => ({ f, g: 1, pan: 0.5, note: f })) });
  const [L, R] = play(e, 3, (t, i) => { if (i % 20 === 0) e.msg({ kick: box.tap(0.7, 0.5, 0.2, i > 500 ? 40 : 3) }); }); let top = 0, clipped = 0;
  for (const s of [L, R]) for (const v of s) { top = Math.max(top, Math.abs(v)); if (Math.abs(v) >= 0.7) clipped++; }
  assert(top <= 0.7 + 1e-6); assert(clipped < 5, clipped + ' samples clipped');
  e.msg({ kick: new Float32Array(box.N).fill(NaN) }); for (const v of play(e, 0.2)[0]) assert(Math.abs(v) <= 0.7 + 1e-6);
  return 'peak ' + top.toFixed(3) + ' of 1 after hits 40 times too strong, with no clipping';
});

test('no clicks', () => {
  // A click is a jump between two samples. Start, tap, drag a dot, calm and pause must all stay as smooth as the sound itself.
  const e = drum(150, 4, 0.04, 0.3, 0.3), jump = s => { let m = 0; for (let i = 1; i < s.length; i++) m = Math.max(m, Math.abs(s[i] - s[i - 1])); return m; };
  e.msg({ kick: box.tap(0.9, 0.6, 0.15, 0.5) }); const base = jump(play(e, 0.3)[0]);
  const w = Float64Array.from({ length: box.N }, (_, k) => box.shape(k, 1.1, 0.6)); e.msg({ left: w, right: w }); const dragged = jump(play(e, 0.1)[0]);
  e.msg({ calm: true }); const calmed = jump(play(e, 0.1)[0]);
  assert(dragged < 1.5 * base && calmed < 1.5 * base, [base, dragged, calmed].join()); return 'largest step ' + [base, dragged, calmed].map(v => v.toFixed(3)).join(', ');
});
