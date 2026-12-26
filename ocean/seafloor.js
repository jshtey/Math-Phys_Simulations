/* Seafloor V1: a plain height map in nested squares, from fine to coarse. No drawing in here, and it makes no terrain.
     const floor = await Seafloor.load('data/');            // the real one, NOAA CUDEM
     const floor = new Seafloor([{ n, cell, x, z, h }]);    // any other: h is a Float32Array of n * n heights in m, x and z the middle of its first cell, finest level first
     floor.height(x, z), floor.slope(x, z)
   Meters: x east, y up, z south, 0 is sea level.  */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Seafloor = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const { min, max, floor, hypot, abs } = Math, EDGE = .06;                                          // share of a square over which it blends into the next one
const smooth = t => { t = min(max(t, 0), 1); return t * t * (3 - 2 * t); };
/* 16-bit gray PNG to numbers. Not through a canvas, which may change them. inflate: bytes => bytes, may be async */
async function readPNG(buf, inflate) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength); let p = 8, w = 0, h = 0; const parts = [];
  while (p < b.length) { const len = v.getUint32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]); if (type === 'IHDR') { w = v.getUint32(p + 8); h = v.getUint32(p + 12); if (b[p + 16] !== 16 || b[p + 17] !== 0) throw Error('not a 16-bit gray PNG'); } if (type === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + len)); p += len + 12; }
  const z = new Uint8Array(parts.reduce((s, a) => s + a.length, 0)); let o = 0; for (const a of parts) { z.set(a, o); o += a.length; }
  const d = await inflate(z), row = w * 2, out = new Uint16Array(w * h), prev = new Uint8Array(row), cur = new Uint8Array(row);
  for (let y = 0, q = 0; y < h; y++) { const f = d[q++]; for (let i = 0; i < row; i++) { const A = i > 1 ? cur[i - 2] : 0, B = prev[i], C = i > 1 ? prev[i - 2] : 0; let P = 0; if (f === 1) P = A; else if (f === 2) P = B; else if (f === 3) P = (A + B) >> 1; else if (f === 4) { const t = A + B - C, a = abs(t - A), c = abs(t - B), e = abs(t - C); P = a <= c && a <= e ? A : c <= e ? B : C; } cur[i] = d[q++] + P; } prev.set(cur); for (let x = 0; x < w; x++) out[y * w + x] = cur[2 * x] << 8 | cur[2 * x + 1]; }
  return { w, h, data: out };
}
const unzip = async z => new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
class Seafloor {
  constructor(levels, info = {}) { this.levels = [...levels].sort((a, b) => a.cell - b.cell); this.info = info; }
  static async load(url, { get, inflate = unzip, progress = () => {} } = {}) {
    get = get || (async (f, type) => { const r = await fetch(url + f); if (!r.ok) throw Error(`${f}: ${r.status}`); return type === 'json' ? r.json() : r.arrayBuffer(); });
    const info = await get('seafloor.json', 'json'); let done = 0; const levels = await Promise.all(info.levels.map(async L => { const { data } = await readPNG(await get(L.file), inflate), h = new Float32Array(data.length); for (let i = 0; i < h.length; i++) h[i] = L.low + L.step * data[i]; progress(++done / info.levels.length); return { ...L, h }; }));
    return new Seafloor(levels, info);
  }
  one(L, x, z) { const u = min(max((x - L.x) / L.cell, 0), L.n - 1.001), v = min(max((z - L.z) / L.cell, 0), L.n - 1.001), i = floor(u), j = floor(v), f = u - i, g = v - j, k = j * L.n + i, h = L.h; return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + L.n] * (1 - f) + h[k + L.n + 1] * f) * g; }
  share(L, x, z) { const s = (L.n - 1) * L.cell, u = (x - L.x) / s, v = (z - L.z) / s; return smooth(min(u, 1 - u, v, 1 - v) / EDGE); }   // 1 well inside a square, 0 at its edge
  height(x, z) { let left = 1, y = 0; const last = this.levels.length - 1; for (let i = 0; i <= last && left > 0; i++) { const L = this.levels[i], w = i === last ? left : left * this.share(L, x, z); if (w > 0) y += w * this.one(L, x, z); left -= w; } return y; }
  /* [rise per meter east, per meter south] */
  slope(x, z, e = 3) { return [(this.height(x + e, z) - this.height(x - e, z)) / (2 * e), (this.height(x, z + e) - this.height(x, z - e)) / (2 * e)]; }
  cellAt(x, z) { for (const L of this.levels) if (this.share(L, x, z) > .5) return L.cell; return this.levels[this.levels.length - 1].cell; }
}
Object.assign(Seafloor, { readPNG, EDGE, version: '1.0' }); return Seafloor;
});
