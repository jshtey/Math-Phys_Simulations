/* People on skis: a jointed body with real proportions, and its drawing. Lengths of the body parts are shares of the height H from Drillis and Contini
   (thigh 0.245, shin 0.246, upper arm 0.186, forearm 0.146, hip to shoulder 0.288). Knees and elbows come from the law of cosines.
   Body axes: x forward, y up, z to the person's right; the origin is on the snow between the boots. Needs three.js. */
var People = (() => {
const T3 = THREE, { sin, cos, min, max, abs, hypot, PI, sqrt, acos } = Math, clamp = (v, a, b) => min(b, max(a, v)), V = (x = 0, y = 0, z = 0) => new T3.Vector3(x, y, z), mix = (a, b, f) => a + (b - a) * f;
const H = 1.75, L = { thigh: 0.245 * H, shin: 0.246 * H, trunk: 0.288 * H, up: 0.186 * H, fore: 0.17 * H, hip: 0.09, shoulder: 0.185 };
const JACKET = [0xd5281b, 0x1f6fd1, 0xf0a500, 0x6a3fa0, 0x0f8f82, 0xe8641b, 0xd23b7f, 0x24406e, 0x8fb51d, 0xe9e6dc, 0x2b2f33, 0x4aa3c7], PANTS = [0x22282c, 0x3a4147, 0x1f3350, 0x5b4a3a, 0x2e4a3b, 0x4d4d52, 0x7a2f2a], SHELL = [0x1b1f22, 0xf2f2ee, 0x31465e, 0xb5291f, 0x5a6b74, 0x2c5f56], SKIN = [0xf0c8a8, 0xe0ac86, 0xc68a62, 0x9a633f, 0x6b4129], SKI = [0xc9241a, 0x1b2a38, 0xf2c200, 0x2f7fb8, 0xe9ecee, 0x2f8f5b];
const hash = (n, k) => { const s = sin(n * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }, pick = (a, n, k) => a[Math.floor(hash(n, k) * a.length)];

/** One smooth tube through rings [y, x, z, rx, rz, color, squareness]: center x, z and half widths at height y. */
function loft(rings, n) {
  const P = [], C = [], I = [], c = new T3.Color(), m = rings.length; rings.forEach(([y, x, z, rx, rz, col, sq = 0]) => { c.set(col).convertSRGBToLinear(); for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, u = cos(a), v = sin(a), k = sq ? 1 / (abs(u) ** (2 + 2 * sq) + abs(v) ** (2 + 2 * sq)) ** (1 / (2 + 2 * sq)) : 1; P.push(x + rx * u * k, y, z + rz * v * k); C.push(c.r, c.g, c.b); } });
  for (let j = 0; j + 1 < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); g.setIndex(rings[0][0] < rings[m - 1][0] ? I : I.map((_, k) => I[k - k % 3 + 2 - k % 3])); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j < m; j++) { const a = j * (n + 1), b = a + n, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } return g;
}
function join(list) { const P = [], N = [], C = []; const v = V(), n3 = new T3.Matrix3(); for (const [g0, m] of list) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color; if (m) n3.getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(q, i); if (m) v.applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z); C.push(c.getX(i), c.getY(i), c.getZ(i)); } } const g = new T3.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new T3.Float32BufferAttribute(a, 3)); return g; }
const tint = (g, col) => { const c = new T3.Color(col).convertSRGBToLinear(), n = g.attributes.position.count, a = new Float32Array(3 * n); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], 3 * i); g.setAttribute('color', new T3.BufferAttribute(a, 3)); return g; }, move = (x, y, z, rx = 0, ry = 0, rz = 0) => new T3.Matrix4().compose(V(x, y, z), new T3.Quaternion().setFromEuler(new T3.Euler(rx, ry, rz)), V(1, 1, 1));

/** The parts, each hanging down (-y) from its own joint. n: sides of a tube. */
function shapes(n) {
  const W = 0xffffff, fold = 0xe4e4e4, dark = 0x1a1d1f, half = max(4, n >> 1), limb = (len, a, b, c = W, d = c) => loft([[0.05, 0, 0, a * 0.55, a * 0.55, c], [0.02, 0, 0, a * 0.92, a * 0.92, c], [-0.03, 0, 0, a, a, c], [-len * 0.35, 0.006, 0, mix(a, b, 0.3) * 1.03, mix(a, b, 0.3), c], [-len * 0.7, 0, 0, mix(a, b, 0.75), mix(a, b, 0.75), d], [-len, 0, 0, b, b, d], [-len - 0.03, 0, 0, b * 0.7, b * 0.7, d], [-len - 0.045, 0, 0, 0.001, 0.001, d]], n);
  const t = L.trunk, torso = loft([[-0.1, 0.0, 0, 0.155, 0.19, fold, 0.3], [-0.085, 0, 0, 0.16, 0.195, W, 0.3], [0.06, 0, 0, 0.142, 0.18, W, 0.3], [0.2, 0.006, 0, 0.14, 0.182, W, 0.3], [0.34, 0.012, 0, 0.142, 0.2, W, 0.3], [0.44, 0.004, 0, 0.128, 0.205, W, 0.25], [t + 0.01, -0.004, 0, 0.1, 0.165, W, 0.1], [t + 0.05, 0, 0, 0.078, 0.1, W], [t + 0.115, 0.006, 0, 0.078, 0.078, fold], [t + 0.12, 0.006, 0, 0.05, 0.05, fold]], n);
  const line = [[tint(new T3.BoxGeometry(0.008, 0.46, 0.014), 0x3a3f42), move(0.152, 0.17, 0, 0, 0, -0.02)], [tint(new T3.BoxGeometry(0.012, 0.012, 0.11), 0x3a3f42), move(0.148, 0.03, 0.105, 0.5, 0.35)], [tint(new T3.BoxGeometry(0.012, 0.012, 0.11), 0x3a3f42), move(0.148, 0.03, -0.105, -0.5, -0.35)]];
  const pelvis = loft([[0.06, 0, 0, 0.125, 0.165, W, 0.2], [-0.02, -0.01, 0, 0.14, 0.18, W, 0.2], [-0.1, -0.006, 0, 0.125, 0.17, W, 0.1], [-0.16, 0, 0, 0.07, 0.1, W], [-0.165, 0, 0, 0.001, 0.001, W]], n);
  const S = (rx, ry, rz, col, a = n, b = half) => { const g = new T3.SphereGeometry(1, a, b); g.scale(rx, ry, rz); return tint(g, col); };
  const N = n > 6 ? n + 6 : n, hm = max(half, N >> 1), helmet = join([[S(0.132, 0.12, 0.114, W, N, hm), move(-0.014, 0.16, 0)], ...(n > 6 ? [[S(0.05, 0.062, 0.02, 0xc4c4c4, 12, 8), move(-0.012, 0.095, 0.094)], [S(0.05, 0.062, 0.02, 0xc4c4c4, 12, 8), move(-0.012, 0.095, -0.094)], [S(0.05, 0.012, 0.088, 0xb0b0b0, 16, 8), move(0.082, 0.182, 0, 0, 0, -0.3)], [S(0.06, 0.008, 0.012, 0x222222, 8, 6), move(0.0, 0.245, 0.05, 0, 0, 0.05)], [S(0.06, 0.008, 0.012, 0x222222, 8, 6), move(0.0, 0.245, -0.05, 0, 0, 0.05)]] : [])]);
  // skin, goggles with a wide lens and a strap, and a neck warmer over nose and mouth
  const face = join([[S(0.09, 0.115, 0.077, W, N, hm), move(0.02, 0.095, 0)], [S(0.095, 0.078, 0.081, 0x333b42, N, hm), move(0.019, 0.048, 0)], ...(n > 6 ? [[S(0.026, 0.03, 0.02, 0x333b42, 12, 8), move(0.1, 0.07, 0)]] : []), [S(0.056, 0.046, 0.087, 0x15191c, N, hm), move(0.066, 0.122, 0)], [S(0.052, 0.036, 0.078, 0x4d86a8, N, hm), move(0.077, 0.123, 0)], [S(0.118, 0.017, 0.118, 0x20262a, N, 6), move(-0.012, 0.128, 0)], [loft([[0.05, 0.012, 0, 0.088, 0.08, 0x333b42], [-0.06, 0.0, 0, 0.066, 0.064, 0x333b42]], N), null]]);
  const glove = join([[S(0.05, 0.06, 0.042, dark), move(0, -0.045, 0)], [S(0.042, 0.04, 0.04, dark), move(0.02, -0.085, 0)], [S(0.02, 0.035, 0.018, dark), move(0.035, -0.05, 0.028)], [loft([[0.02, 0, 0, 0.052, 0.052, 0x2f3539], [-0.03, 0, 0, 0.048, 0.046, 0x2f3539]], n), null]]);
  const boot = join([[loft([[0.24, -0.035, 0, 0.078, 0.07, 0x8b949a, 0.2], [0.16, -0.02, 0, 0.074, 0.064, W, 0.2], [0.06, 0, 0, 0.078, 0.06, W, 0.3], [0.0, 0.03, 0, 0.12, 0.06, W, 0.5], [-0.06, 0.04, 0, 0.15, 0.056, W, 0.7], [-0.095, 0.04, 0, 0.152, 0.052, 0x24292c, 0.8], [-0.1, 0.04, 0, 0.001, 0.001, 0x24292c]], n), null], ...(n > 6 ? [0.02, 0.09, 0.15].map(y => [tint(new T3.BoxGeometry(0.02, 0.018, 0.13), 0xc7ced2), move(0.075 - 0.1 * max(0, y - 0.03), y, 0)]) : []), [tint(new T3.BoxGeometry(0.07, 0.05, 0.065), 0x2a3034), move(0.215, -0.1, 0)], [tint(new T3.BoxGeometry(0.08, 0.06, 0.065), 0x2a3034), move(-0.13, -0.09, 0)]]);
  // a ski: 1.65 m, waist 7 cm, tip 12 cm, tail 10.500 cm, curled up at the tip
  const P = [], C = [], I = [], k = n > 6 ? 16 : 5, c1 = new T3.Color(W).convertSRGBToLinear(), c2 = new T3.Color(0x30363a).convertSRGBToLinear(); for (let i = 0; i <= k; i++) { const f = i / k, x = -0.78 + 1.65 * f, u = 2 * f - 1, w = 0.036 + 0.024 * max(0, u) ** 2 + 0.017 * min(0, u) ** 2, e = f > 0.93 ? (1 - f) / 0.07 : 1, y = f > 0.86 ? 0.075 * ((f - 0.86) / 0.14) ** 2 : f < 0.04 ? 0.012 : 0, h = w * sqrt(max(0.03, e)); for (const [z, t] of [[-h, 0.014], [h, 0.014], [-h, 0], [h, 0]]) { P.push(x, y + t, z); const q = t ? c1 : c2; C.push(q.r, q.g, q.b); } if (i < k) { const a = 4 * i, b = a + 4; I.push(a, a + 1, b, b, a + 1, b + 1, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3, a, b, a + 2, a + 2, b, b + 2, a + 1, a + 3, b + 1, b + 1, a + 3, b + 3); } }
  let ski = new T3.BufferGeometry(); ski.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); ski.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); ski.setIndex(I); ski = ski.toNonIndexed(); ski.computeVertexNormals();
  // a snowboard: 1.58 m, waist 0.254 m, ends 0.297 m (maker's numbers), curled up at both ends, with two bindings. Its long axis is x
  const bp = [], bc = [], bi = [], bk = 28; for (let i = 0; i <= bk; i++) { const u = 2 * i / bk - 1, a = Math.abs(u), x = 0.79 * u, e = a > 0.77 ? sqrt(max(0.0004, 1 - ((a - 0.77) / 0.23) ** 2)) : 1, h = (0.127 + 0.0215 * min(1, a / 0.77) ** 2) * e, y = a > 0.77 ? 0.06 * ((a - 0.77) / 0.23) ** 2 : 0; for (const [z, t] of [[-h, 0.012], [h, 0.012], [-h, 0], [h, 0]]) { bp.push(x, y + t, z); const q = t ? c1 : c2; bc.push(q.r, q.g, q.b); } if (i < bk) { const a = 4 * i, b = a + 4; bi.push(a, a + 1, b, b, a + 1, b + 1, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3, a, b, a + 2, a + 2, b, b + 2, a + 1, a + 3, b + 1, b + 1, a + 3, b + 3); } }
  let deck = new T3.BufferGeometry(); deck.setAttribute('position', new T3.Float32BufferAttribute(bp, 3)); deck.setAttribute('color', new T3.Float32BufferAttribute(bc, 3)); deck.setIndex(bi); deck = deck.toNonIndexed(); deck.computeVertexNormals(); const board = join([[deck, null], ...[-1, 1].flatMap(s => [[tint(new T3.BoxGeometry(0.11, 0.02, 0.24), 0x24292c), move(0.26 * s, 0.02, 0)], [tint(new T3.BoxGeometry(0.1, 0.14, 0.025), 0x24292c), move(0.26 * s, 0.09, -0.135)]])]);
  const cyl = (r, R, h, col) => tint(new T3.CylinderGeometry(r, R, h, n > 6 ? 6 : 3), col), pole = join([[cyl(0.008, 0.006, 1.1, 0x9aa5ab), move(0, -0.52, 0)], [cyl(0.015, 0.014, 0.13, 0x1c2022), move(0, 0, 0)], [cyl(0.004, 0.042, 0.02, 0x24292c), move(0, -1.02, 0)]]);
  return { torso: n > 6 ? join([[torso, null], ...line]) : torso, pelvis, helmet, face, up: limb(L.up, 0.068, 0.056), fore: limb(L.fore, 0.058, 0.05, W, W), glove, thigh: limb(L.thigh, 0.1, 0.075), shin: loft([[0.05, 0, 0, 0.045, 0.045, W], [0.015, 0, 0, 0.07, 0.07, W], [-0.04, 0.002, 0, 0.076, 0.076, W], [-L.shin * 0.4, -0.012, 0, 0.076, 0.074, W], [-L.shin * 0.72, -0.012, 0, 0.09, 0.088, W], [-L.shin * 0.83, -0.012, 0, 0.096, 0.092, fold], [-L.shin * 0.84, -0.012, 0, 0.05, 0.05, fold]], n), boot, ski, pole, board };
}

// ---------- poses ----------
/* A pose: hip [x, y], lean (torso forward, rad), ankles and hands [x, y, z] of left and right, feet's pitch, head's pitch, pole direction. */
const ANKLE = 0.115;
const POSE = {
  stand: { hip: [-0.03, 0.93], lean: 0.12, ank: [[0, ANKLE, -0.11], [0, ANKLE, 0.11]], hand: [[0.2, 0.93, -0.3], [0.2, 0.93, 0.3]], pitch: 0, head: 0, pole: [0.05, -1, 0.05] },
  glide: { hip: [-0.17, 0.79], lean: 0.52, ank: [[0, ANKLE, -0.13], [0, ANKLE, 0.13]], hand: [[0.36, 0.96, -0.32], [0.36, 0.96, 0.32]], pitch: 0, head: -0.4, pole: [-0.62, -0.78, 0.1] },
  tuck: { hip: [-0.36, 0.6], lean: 1.3, ank: [[0, ANKLE, -0.15], [0, ANKLE, 0.15]], hand: [[0.6, 0.72, -0.07], [0.6, 0.72, 0.07]], pitch: 0, head: -1.05, pole: [-1, -0.12, 0.13] },
  plow: { hip: [-0.2, 0.74], lean: 0.45, ank: [[0, ANKLE, -0.3], [0, ANKLE, 0.3]], hand: [[0.36, 0.92, -0.36], [0.36, 0.92, 0.36]], pitch: 0, head: -0.3, pole: [-0.6, -0.8, 0.15] },
  air: { hip: [-0.2, 0.72], lean: 0.6, ank: [[0, ANKLE, -0.13], [0, ANKLE, 0.13]], hand: [[0.3, 1.0, -0.48], [0.3, 1.0, 0.48]], pitch: 0.12, head: -0.3, pole: [-0.7, -0.7, 0.2] },
  // on a snowboard: x is where the toes point, the feet 0.52 m apart (ESTIMATE)
  ride: { hip: [-0.1, 0.76], lean: 0.34, ank: [[0, ANKLE, -0.26], [0, ANKLE, 0.26]], hand: [[0.16, 0.98, -0.5], [0.2, 0.96, 0.5]], pitch: 0, head: -0.25, pole: [0, -1, 0] },
  rideLow: { hip: [-0.26, 0.5], lean: 0.75, ank: [[0, ANKLE, -0.26], [0, ANKLE, 0.26]], hand: [[0.36, 0.62, -0.42], [0.3, 0.62, 0.42]], pitch: 0, head: -0.6, pole: [0, -1, 0] },
  rideGrab: { hip: [-0.3, 0.5], lean: 1.0, ank: [[0, ANKLE, -0.26], [0, ANKLE, 0.26]], hand: [[-0.1, 0.95, -0.7], [0.16, 0.16, 0.12]], pitch: 0, head: -0.8, pole: [0, -1, 0] },
  lie: { hip: [-0.1, 0.62], lean: 0.35, ank: [[0.05, ANKLE, -0.3], [0.2, ANKLE + 0.05, 0.15]], hand: [[0.5, 0.9, -0.5], [0.2, 0.7, 0.6]], pitch: 0, head: -0.2, pole: [-0.4, -0.6, 0.5] },
  sit: { hip: [-0.02, 0.66], lean: -0.1, ank: [[0.44, 0.2, -0.1], [0.44, 0.2, 0.1]], hand: [[0.27, 0.8, -0.13], [0.27, 0.8, 0.13]], pitch: -0.1, head: 0.05, pole: [0.55, -0.82, 0.03] },
  // looking back for the chair, knees bent
  wait: { hip: [-0.1, 0.84], lean: 0.25, ank: [[0, ANKLE, -0.11], [0, ANKLE, 0.11]], hand: [[0.24, 0.95, -0.24], [0.24, 0.95, 0.24]], pitch: 0, head: 0, pole: [0.1, -1, 0.05] }
};
function blend(a, b, f) { if (f <= 0) return a; if (f >= 1) return b; const m = (p, q) => Array.isArray(p) ? p.map((v, i) => m(v, q[i])) : mix(p, q, f), o = {}; for (const k in a) o[k] = m(a[k], b[k] ?? a[k]); return o; }

const PARTS = ['torso', 'pelvis', 'helmet', 'face', 'up', 'fore', 'glove', 'thigh', 'shin', 'boot', 'ski', 'pole', 'board'], MANY = { board: 1, torso: 1, pelvis: 1, helmet: 1, face: 1 };
const A = V(), B = V(), D = V(), F = V(), X = V(), Y = V(), Z = V(), K = V(), J = new T3.Matrix4();
/** Matrix of a part that starts at p, runs along d (its -y) and faces f. */
const bone = (p, d, f, out) => { Y.copy(d).multiplyScalar(-1).normalize(); X.copy(f).addScaledVector(Y, -f.dot(Y)); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y); return out.makeBasis(X, Y, Z).setPosition(p); };
const elbow = (p, q, a, b, hint, out) => { D.copy(q).sub(p); let d = D.length(); const m = a + b - 0.004; if (d > m) { q.copy(p).addScaledVector(D, m / d); D.copy(q).sub(p); d = m; } D.divideScalar(d); const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1); out.copy(hint).addScaledVector(D, -hint.dot(D)).normalize().multiplyScalar(a * sqrt(1 - c * c)).addScaledVector(D, a * c).add(p); return out; };
/** All part matrices of pose P in body axes: put(part, matrix). more: {turn (upper body twist), side (hip sideways, m), look (head turn), roll, wedge (ski yaw), ski (skis on)} */
function skeleton(P, put, more = {}) {
  const { turn = 0, side = 0, look = 0, wedge = 0, bow = 0 } = more, hip = V(P.hip[0], P.hip[1], side), cT = cos(turn), sT = sin(turn), fwd = V(cT, 0, sT), right = V(-sT, 0, cT), M = J;
  const cl = cos(P.lean), sl = sin(P.lean), up = V(fwd.x * sl, cl, fwd.z * sl - bow).normalize(), face = V(fwd.x * cl, -sl, fwd.z * cl);
  put('pelvis', bone(hip, V(-0.35 * up.x, -1, -0.5 * up.z), V(cos(turn * 0.4), 0, sin(turn * 0.4)), M)); const base = hip.clone().addScaledVector(up, 0.09); put('torso', bone(base, up.clone().multiplyScalar(-1), face, M));
  const neck = base.clone().addScaledVector(up, L.trunk + 0.075), hp = P.lean + P.head, hy = turn + look, hup = V(sin(hp) * cos(hy), cos(hp), sin(hp) * sin(hy)), hf = V(cos(hp) * cos(hy), -sin(hp), cos(hp) * sin(hy)); bone(neck, hup.clone().multiplyScalar(-1), hf, M); put('face', M); put('helmet', M);
  if (more.board) { const a = V(...P.ank[0]), b = V(...P.ank[1]), pi = P.pitch; put('board', bone(a.clone().add(b).multiplyScalar(0.5).addScaledVector(V(sin(pi), -cos(pi), 0), ANKLE - 0.005), V(sin(pi), -cos(pi), 0), V().subVectors(a, b), M)); }   // left foot at +x of the board, toes toward +z of it
  const knees = [], hands = []; [-1, 1].forEach((s, i) => {
    const h = hip.clone().addScaledVector(right, s * L.hip); h.y -= 0.05; const a = V(...P.ank[i]), pi = P.pitch, yaw = -s * wedge, f = V(cos(yaw) * cos(pi), sin(pi), sin(yaw) * cos(pi)), dn = V(cos(yaw) * sin(pi), -cos(pi), sin(yaw) * sin(pi)), an = a.clone().addScaledVector(dn, -0.05), k = elbow(h, an, L.thigh, L.shin - 0.05, V(1, 0.12, s * 0.1 - 0.3 * side), K).clone(); knees.push(k);
    put('thigh', bone(h, V().subVectors(k, h), f, M)); put('shin', bone(k, V().subVectors(an, k), f, M)); put('boot', bone(a, dn, f, M)); if (more.ski !== false) put('ski', bone(a.clone().addScaledVector(dn, ANKLE - 0.005), dn, f, M));
    const sh = base.clone().addScaledVector(up, L.trunk - 0.045).addScaledVector(right, s * L.shoulder), hd = P.hand[i], w = V(hd[0] * cT - hd[2] * sT, hd[1], hd[0] * sT + hd[2] * cT + side * 0.6), e = elbow(sh, w, L.up, L.fore, V(-0.55, -0.75, s * 0.75), K).clone();
    put('up', bone(sh, V().subVectors(e, sh), fwd, M)); const fd = V().subVectors(w, e); put('fore', bone(e, fd, fwd, M)); put('glove', bone(w, fd, fwd, M)); hands.push(w.clone().addScaledVector(fd.normalize(), 0.06)); if (more.poles !== false) { const p = P.pole; put('pole', bone(hands[i], V(p[0] * cT - p[2] * s * sT, p[1], p[0] * sT + p[2] * s * cT), fwd, M)); }
  }); return { hip, neck, hup, knees, hands };
}

class People {
  constructor(scene, small) {
    this.near = small ? 26 : 60; this.far = small ? 900 : 1500; const S = shapes(small ? 10 : 14), mat = this.mat = new T3.MeshLambertMaterial({ vertexColors: true }); this.M = {}; const c = new T3.Color(1, 1, 1);
    const inst = (g, n, sh) => { const m = new T3.InstancedMesh(g, mat, n); m.setColorAt(0, c); m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = true; m.count = 0; m.instanceMatrix.setUsage(T3.DynamicDrawUsage); scene.add(m); return m; };
    for (const k of PARTS) this.M[k] = inst(S[k], (this.near + 2) * (MANY[k] ? 1 : 2), true);
    // far away: whole bodies in one piece each, three poses
    const lo = shapes(5), fixed = { helmet: 0x2a2f33, face: 0xd8a37e, pelvis: 0x2b3135, thigh: 0x2b3135, shin: 0x2b3135, boot: 0x596268, ski: 0x9b3a30 }; this.F = {}; for (const [k, P] of [['sit', POSE.sit], ['glide', POSE.glide], ['stand', POSE.stand]]) { const list = []; skeleton(P, (n, m) => { if (n === 'pole' || n === 'glove') return; const g = lo[n].clone(); if (fixed[n]) { const q = g.attributes.color, u = c.clone().set(fixed[n]).convertSRGBToLinear(), a = q.array.slice(); for (let i = 0; i < q.count; i++) { a[3 * i] *= u.r; a[3 * i + 1] *= u.g; a[3 * i + 2] *= u.b; } g.setAttribute('color', new T3.BufferAttribute(a, 3)); } list.push([g, m.clone()]); }); this.F[k] = inst(join(list), this.far, false); }
    this.k = new T3.Matrix4(); this.c = new T3.Color(); this.cache = new Map();
  }
  look(id) { let l = this.cache.get(id); if (!l) { const g = (a, k) => new T3.Color(pick(a, id, k)).convertSRGBToLinear(), p = g(PANTS, 2); l = { torso: g(JACKET, 1), helmet: g(SHELL, 3), face: g(SKIN, 4), ski: g(SKI, 5), board: g(SKI, 5), boot: new T3.Color(hash(id, 6) < 0.4 ? 0xd8dcde : 0x3a4146).convertSRGBToLinear(), pelvis: p, thigh: p, shin: p, tall: 0.9 + 0.16 * hash(id, 7) }; l.up = l.fore = l.torso; l.glove = l.pole = new T3.Color(1, 1, 1); this.cache.set(id, l); } return l; }
  begin() { for (const k in this.M) this.M[k].count = 0; for (const k in this.F) this.F[k].count = 0; this.n = 0; }
  /** Draw a jointed person. m: body axes to world; hide: parts to leave out. False if there is no room left. */
  add(m, P, id, more = {}, hide) { if (this.n >= this.near + (more.me ? 1 : 0)) return false; this.n++; const l = this.look(id); return skeleton(P, (k, b) => { if (hide && hide.includes(k)) return; const M = this.M[k], i = M.count++; this.k.multiplyMatrices(m, b); M.setMatrixAt(i, this.k); M.setColorAt(i, l[k]); }, more); }
  /** kind: sit, glide or stand */
  addFar(m, kind, id) { const M = this.F[kind]; if (M.count >= this.far) return; const i = M.count++; M.setMatrixAt(i, m); M.setColorAt(i, this.look(id).torso); }
  end() { for (const M of [...Object.values(this.M), ...Object.values(this.F)]) if (M.count) { M.instanceMatrix.needsUpdate = M.instanceColor.needsUpdate = true; } }
}
Object.assign(People, { POSE, blend, skeleton, L, H, loft, join, tint, move, hash }); return People;
})();
