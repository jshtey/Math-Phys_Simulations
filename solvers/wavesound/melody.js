/* For the melody: reading a typed function, and turning a height into a pitch. */
(function (root) {
  'use strict';
  const FN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, round: Math.round, sign: Math.sign };
  const names = Object.keys(FN).concat('pi', 'e', 'x', 't').sort((a, b) => b.length - a.length);

  // "2x sin(x - t)^2" becomes a function of x and t. Nothing typed is ever run as code.
  function parse(text) {
    const src = text.toLowerCase().replace(/^\s*(y|f\s*\(\s*x\s*(,\s*t\s*)?\))\s*=/, '').replace(/\*\*/g, '^').replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/π/g, 'pi').replace(/²/g, '^2').replace(/³/g, '^3');
    const tok = [];
    for (let i = 0; i < src.length;) {
      if (/\s/.test(src[i])) { i++; continue; }
      const num = src.slice(i).match(/^(\d+\.?\d*|\.\d+)/), name = !num && names.find(n => src.startsWith(n, i));
      if (num) { tok.push(+num[0]); i += num[0].length; }
      else if (name) { tok.push(name); i += name.length; }
      else if ('+-*/^()'.includes(src[i])) tok.push(src[i++]);
      else throw new Error(`I can't read “${src.slice(i).match(/^([a-z]+|.)/u)[0]}”.`);
    }
    if (!tok.length) throw new Error('Type a function of x, such as sin(x).');
    let p = 0;
    const eat = c => tok[p] === c && ++p, starts = c => typeof c === 'number' || c === '(' || names.includes(c);
    const sum = () => { let a = product(); for (;;) { const l = a; if (eat('+')) { const r = product(); a = (x, t) => l(x, t) + r(x, t); } else if (eat('-')) { const r = product(); a = (x, t) => l(x, t) - r(x, t); } else return a; } };
    const product = () => { let a = signed(); for (;;) { const l = a; if (eat('*')) { const r = signed(); a = (x, t) => l(x, t) * r(x, t); } else if (eat('/')) { const r = signed(); a = (x, t) => l(x, t) / r(x, t); } else if (starts(tok[p])) { const r = power(); a = (x, t) => l(x, t) * r(x, t); } else return a; } };
    const signed = () => { if (eat('-')) { const a = signed(); return (x, t) => -a(x, t); } eat('+'); return power(); };
    const power = () => { const a = atom(); if (!eat('^')) return a; const b = signed(); return (x, t) => a(x, t) ** b(x, t); };
    const atom = () => {
      const c = tok[p++];
      if (typeof c === 'number') return () => c;
      if (c === '(') { const a = sum(); if (!eat(')')) throw new Error('A closing parenthesis is missing.'); return a; }
      if (c === 'x') return x => x;
      if (c === 't') return (x, t) => t;
      if (c === 'pi') return () => Math.PI;
      if (c === 'e') return () => Math.E;
      if (FN[c]) {
        if (!eat('(')) throw new Error(`Put parentheses after ${c}, like ${c}(x).`);
        const a = sum(), f = FN[c]; if (!eat(')')) throw new Error('A closing parenthesis is missing.');
        return (x, t) => f(a(x, t));
      }
      throw new Error(c === undefined ? 'The function stops too early.' : `“${c}” is in the wrong place.`);
    };
    const f = sum();
    if (p < tok.length) throw new Error(`“${tok[p]}” is in the wrong place.`);
    return f;
  }

  // The lowest and highest the curve gets, over the first 20 seconds if it moves
  function range(f, from, to) {
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j <= 40; j++) for (let i = 0; i <= 400; i++) {
      const v = f(from + (to - from) * i / 400, j / 2);
      if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
    if (!(hi >= lo)) throw new Error('This function has no values between x = 0 and 4π.');
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    return [lo, hi];
  }

  const SCALES = {
    smooth: { name: 'Smooth', steps: null },
    pentatonic: { name: 'Pentatonic', steps: [0, 2, 4, 7, 9] },
    major: { name: 'Major', steps: [0, 2, 4, 5, 7, 9, 11] },
    minor: { name: 'Minor', steps: [0, 2, 3, 5, 7, 8, 10] },
    chromatic: { name: 'All 12 notes', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }
  };
  // The notes that can sound, counted in semitones as on a piano (69 is the A at 440 Hz)
  const notes = (scale, low, octaves) => { const s = SCALES[scale].steps, out = []; if (s) for (let o = 0; o < octaves; o++) for (const d of s) out.push(low + 12 * o + d); if (s) out.push(low + 12 * octaves); return out; };
  // Height from -1 (bottom) to 1 (top): equal steps in height are equal musical steps, so each octave doubles the frequency
  function pitch(h, scale, low, octaves) {
    const raw = low + 12 * octaves * (Math.max(-1, Math.min(1, h)) + 1) / 2, all = notes(scale, low, octaves);
    return all.length ? all.reduce((a, b) => Math.abs(b - raw) < Math.abs(a - raw) ? b : a) : raw;
  }
  const hertz = note => 440 * 2 ** ((note - 69) / 12);
  const label = note => { const n = Math.round(note); return ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][n % 12] + (Math.floor(n / 12) - 1); };
  root.Melody = { parse, range, SCALES, notes, pitch, hertz, label };
  if (typeof module !== 'undefined') module.exports = root.Melody;
})(typeof window === 'undefined' ? globalThis : window);
