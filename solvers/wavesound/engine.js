/* Makes the sound, one sample at a time. It runs in an AudioWorklet, on the browser's audio thread.
   app.js sends this function there as text, so it may not use anything from outside itself.
   Drum:   N standing waves, each turning at its own frequency and fading; the output is the height at the dots.
   Melody: up to 4 voices that follow the pitches they are sent.
   Then an echo, a limiter that nothing can get past, and the volume. */
function makeSoundEngine(sr, N) {
  'use strict';
  const CEILING = 0.7, TAU = 2 * Math.PI, ease = s => 1 - Math.exp(-1 / (sr * s));
  const re = new Float64Array(N), im = new Float64Array(N), co = new Float64Array(N), si = new Float64Array(N);
  const L0 = new Float64Array(N), R0 = new Float64Array(N);          // how loudly each ear hears each standing wave, now
  let L1 = new Float64Array(N), R1 = new Float64Array(N);            // and where that is heading while a dot is dragged
  const set = { vol: 0, run: 0, drum: 1, melody: 0, echo: 0, pluck: false, bright: false }, now = { vol: 0, run: 0, drum: 0, melody: 0, echo: 0 };
  const voices = Array.from({ length: 4 }, () => ({ lf: 5, to: 5, g: 0, on: 0, pan: 0.5, ph: 0, env: 0, up: false, note: null }));
  const SOFT = [1, 0.28, 0.1, 0.03], BRIGHT = [1, 0.6, 0.42, 0.3, 0.2, 0.14, 0.1, 0.07];
  const eSwitch = ease(0.02), eGlide = ease(0.018), eOn = ease(0.004), eDecay = ease(0.45), eVol = ease(0.03), eRun = ease(0.015);

  // Echo: four delay lines that feed one another and lose their high notes
  const lines = [0.0297, 0.0371, 0.0411, 0.0533].map(s => ({ b: new Float64Array(Math.round(s * sr)), i: 0, lp: 0 }));
  for (const l of lines) l.k = Math.pow(10, -3 * l.b.length / (sr * 2.6));

  // Limiter: looks D samples ahead, takes the lowest gain needed in that stretch and averages it, so the gain is
  // already down when a peak arrives
  const D = Math.ceil(0.004 * sr), Q = 1024, dl = new Float64Array(D), dr = new Float64Array(D), avg = new Float64Array(D + 1).fill(1);
  const qv = new Float64Array(Q), qi = new Float64Array(Q), release = ease(0.15);
  let head = 0, tail = 0, t = 0, rel = 1, sum = D + 1;

  function msg(m) {
    if (m.set) Object.assign(set, m.set);
    if (m.freqs) for (let k = 0; k < N; k++) {
      const g = m.rates[k], w = Math.sqrt(Math.max(0, (TAU * m.freqs[k]) ** 2 - g * g)) / sr, e = Math.exp(-g / sr);   // fading slows a swing slightly
      co[k] = e * Math.cos(w); si[k] = e * Math.sin(w);
    }
    if (m.kick) for (let k = 0; k < N; k++) re[k] += m.kick[k];
    if (m.left) { L1 = m.left; R1 = m.right; }
    if (m.calm) { set.fading = 0.05 * sr; }
    if (m.voices) voices.forEach((v, i) => {
      const s = m.voices[i]; v.on = s && s.f > 0 ? s.g : 0;
      if (!v.on) return;
      v.to = Math.log(s.f); v.pan = s.pan;
      if (v.g < 0.02 || set.pluck) v.lf = v.to;                       // a new note starts on pitch; a held one glides
      if (s.note !== v.note) { v.note = s.note; if (set.pluck) v.up = true; }
    });
  }

  function render(L, R) {
    const n = L.length; L.fill(0); R.fill(0);
    let soft = 1;
    if (set.fading > 0) { set.fading -= n; soft = 0.7; if (set.fading <= 0) { re.fill(0); im.fill(0); } }
    for (let k = 0; k < N; k++) {
      const l0 = L0[k], r0 = R0[k]; L0[k] += (L1[k] - l0) * 0.2; R0[k] += (R1[k] - r0) * 0.2;
      let x = re[k], y = im[k];
      if (x * x + y * y < 1e-14) { re[k] = im[k] = 0; continue; }
      const c = co[k], s = si[k], ld = (L0[k] - l0) / n, rd = (R0[k] - r0) / n;
      let l = l0, r = r0, g = 1; const gd = (soft - 1) / n;
      for (let i = 0; i < n; i++) {
        L[i] += l * y * g; R[i] += r * y * g; l += ld; r += rd; g += gd;
        const z = c * x - s * y; y = s * x + c * y; x = z;
      }
      re[k] = x * soft; im[k] = y * soft;
    }
    const parts = set.bright ? BRIGHT : SOFT, size = set.bright ? 0.22 : 0.36;
    for (let i = 0; i < n; i++) {
      now.drum += (set.drum - now.drum) * eSwitch; now.melody += (set.melody - now.melody) * eSwitch;
      now.echo += (set.echo - now.echo) * eVol; now.vol += (set.vol - now.vol) * eVol; now.run += (set.run - now.run) * eRun;
      let l = L[i] * now.drum, r = R[i] * now.drum;
      if (now.melody > 1e-5) for (const v of voices) {
        v.g += (v.on - v.g) * eOn;
        if (v.g < 1e-5) continue;
        v.lf += (v.to - v.lf) * eGlide;
        if (!set.pluck) v.env += (1 - v.env) * eOn;
        else if (v.up) { v.env += (1.05 - v.env) * eOn; if (v.env >= 1) v.up = false; }
        else v.env += (0.22 - v.env) * eDecay;
        const f = Math.exp(v.lf); v.ph += f / sr; if (v.ph >= 1) v.ph -= Math.floor(v.ph);
        let s = 0;
        for (let h = 0; h < parts.length; h++) { const room = 1 - (h + 1) * f / 14000; if (room > 0) s += parts[h] * room * Math.sin(TAU * (h + 1) * v.ph); }
        s *= size * v.g * v.env * now.melody;
        l += s * Math.cos(v.pan * Math.PI / 2); r += s * Math.sin(v.pan * Math.PI / 2);
      }
      l *= now.run; r *= now.run;
      // echo
      let all = 0; const o = [0, 0, 0, 0];
      for (let j = 0; j < 4; j++) { const q = lines[j]; q.lp += (q.b[q.i] - q.lp) * 0.55; o[j] = q.lp * q.k; all += o[j]; }
      for (let j = 0; j < 4; j++) { const q = lines[j], v = (j % 2 ? r : l) * now.echo + o[j] - all / 2; q.b[q.i] = Math.abs(v) < 1e-20 ? 0 : v; if (++q.i === q.b.length) q.i = 0; }
      l += 0.8 * (o[0] + o[2]); r += 0.8 * (o[1] + o[3]);
      if (!(Math.abs(l) < 1e6 && Math.abs(r) < 1e6)) l = r = 0;       // also catches NaN
      // limiter
      const peak = Math.max(Math.abs(l), Math.abs(r)), need = peak > CEILING ? CEILING / peak : 1;
      while (tail > head && qv[(tail - 1) % Q] >= need) tail--;
      qv[tail % Q] = need; qi[tail % Q] = t; tail++;
      while (qi[head % Q] < t - D) head++;
      rel = Math.min(qv[head % Q], rel + (1 - rel) * release);
      const a = t % (D + 1), d = t % D; sum += rel - avg[a]; avg[a] = rel;
      const g = sum / (D + 1) * now.vol, lo = dl[d], ro = dr[d]; dl[d] = l; dr[d] = r; t++;
      L[i] = Math.max(-CEILING, Math.min(CEILING, lo * g)); R[i] = Math.max(-CEILING, Math.min(CEILING, ro * g));
    }
  }
  return { msg, render, CEILING };
}
if (typeof module !== 'undefined') module.exports = makeSoundEngine;
