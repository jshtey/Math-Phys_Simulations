/* Solver 63 on the Solver map. Global RoundEarth, or require() in Node.
   Lines 1 to 75 of Mount Baker drone (world.js) (private page, version 1798099918-0eab), unchanged.
   Only this note, the wrapper around the copy and the export at the end were added. */
(function (root) {
// Loads the real data and answers "how high is the ground here?"
const R = 6371000, LAT0 = 48.857 * Math.PI / 180, LON0 = -121.667 * Math.PI / 180;
const world = { G: {}, map: null, img: {}, trees: null };

// Reads height PNGs byte for byte. (Going through a canvas can alter pixels in private browsing.)
async function readPNG(buf) {
  const d = new DataView(buf), u = new Uint8Array(buf), idat = [];
  let o = 8, w, h, bit;
  while (o < u.length) {
    const n = d.getUint32(o), k = String.fromCharCode(...u.subarray(o + 4, o + 8));
    if (k === 'IHDR') { w = d.getUint32(o + 8); h = d.getUint32(o + 12); bit = u[o + 16]; }
    if (k === 'IDAT') idat.push(u.subarray(o + 8, o + 8 + n));
    o += n + 12;
  }
  const raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const bp = bit >> 3, row = w * bp, out = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], s = y * (row + 1) + 1, t = y * row;
    for (let x = 0; x < row; x++) {
      const a = x >= bp ? out[t + x - bp] : 0, b = y ? out[t + x - row] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const c = x >= bp && y ? out[t + x - row - bp] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[t + x] = raw[s + x] + p;
    }
  }
  if (bp === 1) return out;
  const v = new Uint16Array(w * h);
  for (let i = 0; i < v.length; i++) v[i] = out[2 * i] << 8 | out[2 * i + 1];
  return v;
}

async function get(name, onBytes) {
  const r = await fetch('data/' + name);
  if (!r.ok) throw Error('Could not load ' + name);
  if (!r.body || !onBytes) return r.arrayBuffer();
  const rd = r.body.getReader(), parts = [];
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); onBytes(value.length); }
  return new Blob(parts).arrayBuffer();
}
const picture = async (name, cb) => createImageBitmap(new Blob([await get(name, cb)], { type: 'image/jpeg' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
async function loadGrid(k, cb) {
  const m = world.map.grids[k], a = await readPNG(await get('h' + k + '.png', cb));
  world.G[k] = { ...m, z: -m.n, a };
}

function bil(g, x, z) {
  let u = (x - g.w) / g.c - .5, v = (z - g.z) / g.c - .5;
  u = Math.min(Math.max(u, 0), g.nx - 1.001); v = Math.min(Math.max(v, 0), g.ny - 1.001);
  const i = u | 0, j = v | 0, f = u - i, e = v - j, k = j * g.nx + i, a = g.a;
  return g.base + g.q * ((a[k] * (1 - f) + a[k + 1] * f) * (1 - e) + (a[k + g.nx] * (1 - f) + a[k + g.nx + 1] * f) * e);
}
const inside = (g, x, z, w) => g ? Math.min(1, Math.max(0, Math.min(x - g.w, z - g.z, g.w + g.nx * g.c - x, g.z + g.ny * g.c - z) / w)) : 0;
// Ground height above sea level. Same blending as the terrain shader.
function ground(x, z) {
  const { S, B, M, R: far } = world.G;
  if (Math.hypot(x, z) > 80000) return 0;
  const m = inside(M, x, z, 600);
  let h = m < 1 ? bil(far, x, z) : 0, w;
  if (m > 0) h += (bil(M, x, z) - h) * m;
  if ((w = inside(S, x, z, 120)) > 0) h += (bil(S, x, z) - h) * w;
  if ((w = inside(B, x, z, 200)) > 0) h += (bil(B, x, z) - h) * w;
  return h;
}

// Flat map meters <-> 3D position measured from the Earth's center
function toXYZ(x, z, h) {
  const d = Math.hypot(x, z), a = d / R, s = d ? Math.sin(a) / d : 0;
  return [x * s * (R + h), Math.cos(a) * (R + h), z * s * (R + h)];
}
function toMap(p) {
  const r = Math.hypot(...p), s = Math.hypot(p[0], p[2]), a = Math.atan2(s, p[1]) * R, k = s > 1e-9 ? a / s : 0;
  return { x: p[0] * k, z: p[2] * k, alt: r - R };
}


const solverApi = { toXYZ, toMap };
if (typeof module !== 'undefined' && module.exports) module.exports = solverApi; else root.RoundEarth = solverApi;
})(typeof self !== 'undefined' ? self : globalThis);
