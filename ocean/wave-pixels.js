/* The surface as pictures for the graphics card: per band, [slope east, slope south, slopes squared, 0] and [move east, height, move south, 0], as half floats. */
(function (root) { 'use strict';
const f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer);
const half = v => { f32[0] = v; const x = i32[0], s = (x >> 16) & 0x8000, e = ((x >> 23) & 255) - 112, m = x & 0x7fffff; return e <= 0 ? (e < -10 ? s : s | ((m | 0x800000) >> (14 - e))) : e > 30 ? s | 0x7bff : s | (e << 10) | (m >> 13); };
class WavePixels {
  constructor(sea) { this.sea = sea; this.free = []; }
  give(b) { this.free.push(b.map(a => a.buffer ? a : new Uint16Array(a))); }
  take() { const m = this.sea.n ** 2, out = this.free.pop() || this.sea.bands.flatMap((_, i) => i < 2 ? [new Uint16Array(4 * m), new Uint16Array(4 * m)] : [new Uint16Array(4 * m)]); let q = 0; this.sea.bands.forEach((B, b) => { const s = out[q++]; for (let i = 0, k = 0; i < m; i++, k += 4) { const x = B.sx[i], z = B.sz[i]; s[k] = half(x); s[k + 1] = half(z); s[k + 2] = half(x * x + z * z); } if (b < 2) { const d = out[q++]; for (let i = 0, k = 0; i < m; i++, k += 4) { d[k] = half(B.dx[i]); d[k + 1] = half(B.h[i]); d[k + 2] = half(B.dz[i]); } } }); return out; }
  /* height of the surface at one place */
  patch(at) { return at ? this.sea.height(at[0], at[1]) : 0; }
}
root.WavePixels = WavePixels; })(typeof self !== 'undefined' ? self : this);
