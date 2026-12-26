/* Draws the lift and its mountain with three.js. No physics in here: it reads lift.chairs(), lift.rope.trace() and lift.readout().
   Skiers on the run, trees and far mountains are decoration. */
var LiftView = (() => {
const { sin, cos, min, max, abs, hypot, PI, exp, sqrt, floor, atan2 } = Math, clamp = (v, a, b) => min(b, max(a, v)), T3 = THREE, V = (x, y, z) => new T3.Vector3(x, y, z);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, hash = (x, y) => { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - floor(s); };
const noise = (x, y) => { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
let seed = 5; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
const JACKETS = [0xd5281b, 0x1f6fd1, 0xf5b800, 0x7a3fb0, 0x0f8f82, 0xe8641b, 0xdc3f86, 0x24406e, 0x9fc51d, 0xf2efe6];

// one mesh out of many simple shapes, each with its own color
function merge(parts) {
  const P = [], N = [], C = [], n3 = new T3.Matrix3(), v = V(), c = new T3.Color();
  for (const [g0, color, m] of parts) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, q = g.attributes.normal; n3.getNormalMatrix(m || new T3.Matrix4()); c.set(color).convertSRGBToLinear();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(q, i).applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z); C.push(c.r, c.g, c.b); } }
  const g = new T3.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new T3.Float32BufferAttribute(a, 3)); return g;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new T3.Matrix4().compose(V(x, y, z), new T3.Quaternion().setFromEuler(new T3.Euler(rx, ry, rz)), V(1, 1, 1));
const box = (a, b, c) => new T3.BoxGeometry(a, b, c), cyl = (r, R, h, n = 8) => new T3.CylinderGeometry(r, R, h, n);
const rod = (a, b, r, color, n = 6) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(); return [cyl(r, r, L, n), color, new T3.Matrix4().compose(A.add(B).multiplyScalar(0.5), new T3.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))]; };

class View {
  constructor(canvas, small) {
    this.small = small; const R = this.R = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); R.outputEncoding = T3.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFSoftShadowMap;
    this.ratio = min(devicePixelRatio || 1, small ? 1.75 : 2); const S = this.S = new T3.Scene(); this.cam = new T3.PerspectiveCamera(50, 1, 0.15, 16000);
    // light: the baked sky of solver 75, balanced so that snow in the open is white
    const el = SKY.sun * PI / 180, az = 0.62, up = sin(el), lit = SKY.direct.map((d, i) => d * up + SKY.sky[i]), g = 0.9 / (lit[1] / PI), wb = lit.map(l => lit[1] / l * g), col = (a, k = 1) => new T3.Color(...a.map((x, i) => x * wb[i] * k));
    this.sun = V(cos(el) * cos(az), up, cos(el) * sin(az)); const D = this.D = new T3.DirectionalLight(0xffffff, 1); D.color.copy(col(SKY.direct, 1 / PI)); D.castShadow = true; D.shadow.mapSize.set(small ? 1536 : 3072, small ? 1536 : 3072); D.shadow.bias = -0.0004; D.shadow.normalBias = 0.05; S.add(D, D.target);
    const hemi = new T3.HemisphereLight(0xffffff, 0xffffff, 1); hemi.color.copy(col(SKY.sky, 1.5 / PI)); hemi.groundColor.setRGB(0.42, 0.42, 0.43); S.add(hemi);
    const hz = [0, 0, 0]; for (let i = 0; i < SKY.W; i++) for (let k = 0; k < 3; k++) hz[k] += SKY.data[(2 * SKY.W + i) * 3 + k] / SKY.W; this.haze = col(hz); this.haze.r = min(1, this.haze.r); this.haze.g = min(1, this.haze.g); this.haze.b = min(1, this.haze.b); S.fog = new T3.FogExp2(this.haze, 0.00016);
    const tex = new Float32Array(SKY.W * SKY.H * 4); for (let i = 0; i < SKY.W * SKY.H; i++) { for (let k = 0; k < 3; k++) tex[4 * i + k] = SKY.data[3 * i + k] * wb[k]; tex[4 * i + 3] = 1; }
    const dt = new T3.DataTexture(tex, SKY.W, SKY.H, T3.RGBAFormat, T3.FloatType); dt.needsUpdate = true;
    this.dome = new T3.Mesh(new T3.SphereGeometry(9000, 48, 24), new T3.ShaderMaterial({ side: T3.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: dt }, sun: { value: this.sun } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D t; uniform vec3 sun; varying vec3 d; const vec2 N = vec2(${SKY.W}., ${SKY.H}.);
        vec3 get(vec2 g){ vec2 i = floor(g), f = g - i; i = min(i, N - 2.); vec4 a = texelFetch(t, ivec2(i), 0), b = texelFetch(t, ivec2(i) + ivec2(1, 0), 0), c = texelFetch(t, ivec2(i) + ivec2(0, 1), 0), e = texelFetch(t, ivec2(i) + 1, 0); return mix(mix(a, b, f.x), mix(c, e, f.x), f.y).rgb; }
        void main(){ vec3 n = normalize(d); float el = max(n.y, 0.), az = acos(clamp(dot(normalize(n.xz), normalize(sun.xz)), -1., 1.));
          vec3 c = get(vec2(pow(az / 3.14159265, 1. / 1.5) * (N.x - 1.), sqrt(asin(el) / 1.5707963) * (N.y - 1.))); float s = dot(n, sun); c += vec3(1., .95, .85) * (smoothstep(.99994, .99997, s) * 6. + .35 * pow(max(s, 0.), 900.)); c = c / (1. + .28 * max(max(c.r, c.g), c.b)) * 1.25; gl_FragColor = linearToOutputTexel(vec4(c, 1.)); }` })); this.dome.renderOrder = -1; S.add(this.dome);
    this.paint = new T3.MeshLambertMaterial({ vertexColors: true }); this.shiny = new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
    this.snow = new T3.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, vertexColors: true }); this.grain();
    this.world = new T3.Group(); this.lift = new T3.Group(); S.add(this.world, this.lift); this.far(); this.specks(); this.skiers = []; this.q = new T3.Quaternion(); this.m = new T3.Matrix4();
  }
  // snow: soft mottling and groomed lines along the slope
  grain() {
    const n = 512, c = document.createElement('canvas'), b = document.createElement('canvas'); c.width = c.height = b.width = b.height = n; const x = c.getContext('2d'), I = x.createImageData(n, n), y = b.getContext('2d'), B = y.createImageData(n, n);
    const wrap = (u, v, f) => { const X = u / n * f, Y = v / n * f, i = floor(X), j = floor(Y), a = X - i, d = Y - j, h = (p, q) => hash((p % f) + f * 3, (q % f) + f * 5), s = a * a * (3 - 2 * a), t = d * d * (3 - 2 * d); return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t; };
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const k = 4 * (v * n + u), w = 0.5 * wrap(u, v, 6) + 0.3 * wrap(u, v, 24) + 0.2 * wrap(u, v, 96), cord = 0.5 + 0.5 * sin(v / n * 2 * PI * 56), h = 0.65 * w + 0.1 * cord; const s = 238 + 9 * w + 8 * cord * wrap(u, v, 5); I.data.set([s - 2, s - 1, 255, 255], k); const q = 255 * h; B.data.set([q, q, q, 255], k); }
    x.putImageData(I, 0, 0); y.putImageData(B, 0, 0); const t = e => { const q = new T3.CanvasTexture(e); q.wrapS = q.wrapT = T3.RepeatWrapping; q.anisotropy = 8; return q; }; this.snow.map = t(c); this.snow.map.encoding = T3.sRGBEncoding; this.snow.bumpMap = t(b); this.snow.bumpScale = 0.012;
  }
  far() {
    const g = new T3.Group();
    const fold = (x, z) => { let a = 0, k = 0.5, f = 1, w = 1; for (let i = 0; i < 5; i++) { let q = 1 - abs(2 * noise(x * f + 11.3 * i, z * f + 4.7 * i) - 1); q *= q * w; w = clamp(q * 1.8, 0, 1); a += q * k; k *= 0.52; f *= 2.13; } return a; };
    for (const [r0, r1, H, low, n, rows] of [[1500, 3000, 330, -170, 260, 20], [3300, 8200, 1500, -150, 420, 40]]) { const P = [], C = [], I = [], c = new T3.Color(), dark = new T3.Color(0.05, 0.1, 0.09), rk = new T3.Color(0.2, 0.2, 0.22);
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { const a = (i % n) / n * 2 * PI, R = r0 * (r1 / r0) ** (j / rows), X = R * cos(a), Z = R * sin(a), e = smooth(0, 0.3, j / rows) * smooth(1.02, 0.7, j / rows), big = 0.45 + 0.55 * smooth(-0.7, 0.6, cos(a)); P.push(X, low + e * big * H * fold(X / 2600 + 3, Z / 2600 + 8) * 1.35 + 30 * e * noise(X / 150, Z / 150), Z); }
      for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
      const G = new T3.BufferGeometry(); G.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); G.setIndex(I); G.computeVertexNormals(); const N = G.attributes.normal; if (N.getY(5) < 0) { G.setIndex(I.map((_, k) => I[k - k % 3 + 2 - k % 3])); G.computeVertexNormals(); }
      for (let i = 0; i < N.count; i++) { const ny = G.attributes.normal.getY(i), x = P[3 * i], z = P[3 * i + 2], h = (P[3 * i + 1] - low) / H, m = noise(x / 90, z / 90); c.setRGB(0.93, 0.95, 1).lerp(rk, smooth(0.86, 0.68, ny + 0.12 * (m - 0.5)) * 0.85).lerp(dark, smooth(0.34, 0.16, h + 0.16 * (m - 0.5)) * 0.8); C.push(c.r, c.g, c.b); }
      G.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); g.add(new T3.Mesh(G, new T3.MeshLambertMaterial({ vertexColors: true }))); }
    this.back = g; this.S.add(g);
  }
  specks() { const n = this.small ? 700 : 1500, a = new Float32Array(3 * n); for (let i = 0; i < 3 * n; i++) a[i] = Math.random() * 60; const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(a, 3)); this.flakes = new T3.Points(g, new T3.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0, depthWrite: false })); this.flakes.frustumCulled = false; this.S.add(this.flakes); }

  // ---------- the slope ----------
  /** Height of the snow at (x, z): the lift's own ground along the line, hills to the sides. */
  height(x, z) { const L = this.L, a = abs(z), side = smooth(20, 150, a); let y = this.ground(clamp(x, 0, L)); if (x > L + 25) y += 0.3 * (x - L - 25) * smooth(L + 25, L + 200, x); if (x < -40) y -= 0.1 * (-40 - x) * smooth(-40, -200, x);
    return y + side * (26 * (noise(x / 170 + 5, z / 170 + 9) - 0.42) + 7 * (noise(x / 52, z / 52 + 3) - 0.5) + 0.13 * max(0, a - 110)) + 0.25 * (noise(x / 9, z / 9) - 0.5) * smooth(9, 18, a); }
  build(lift) {
    for (const g of [this.world, this.lift]) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); g.clear(); } this.src = lift; const o = lift.o, D = lift.plan, L = this.L = o.x1; this.ground = o.ground; seed = 5;
    this.back.position.set(L / 2, 0, 0);
    { const xs = [], zs = []; for (let x = -700; x < L + 900; x += x > -60 && x < L + 60 ? 5 : 16) xs.push(x); for (let z = -700; z <= 700; z += abs(z + 1) < 60 ? 3 : abs(z + 1) < 180 ? 9 : 24) zs.push(z);
      const P = [], C = [], U = [], I = [], W = zs.length; for (const x of xs) for (const z of zs) { P.push(x, this.height(x, z), z); U.push(x / 14, z / 14); C.push(1, 1, 1); } for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < W; j++) { const a = i * W + j; I.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
      const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(U, 2)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new T3.Mesh(g, this.snow); m.receiveShadow = true; this.world.add(m); }
    { const tree = merge([[cyl(0.16, 0.22, 1.6, 5), 0x4a3626, at(0, 0.6, 0)], ...[[2.1, 3.2, 2.4], [1.7, 2.9, 4.3], [1.2, 2.6, 6.1], [0.7, 2, 7.7]].flatMap(([r, h, y], i) => [[new T3.ConeGeometry(r, h, 7), [0x173a2c, 0x1b4232, 0x214b39, 0x27543f][i], at(0, y, 0, 0, i)], [new T3.ConeGeometry(r * 0.5, h * 0.46, 7), 0xe9f1f5, at(0.09, y + h * 0.3, 0.07, 0, i)]])]);
      const spots = [], want = this.small ? 1100 : 2200; for (let k = 0; k < 30000 && spots.length < want; k++) { const x = -260 + rnd() * (L + 520), z = (rnd() * 2 - 1) * 420, a = abs(z); if (a < 26 || z > 0 && z < 62 && x > -30 && x < L + 40 || x < 25 && a < 40 || x > L - 15 && a < 30) continue; if (noise(x / 60 + 40, z / 60) + 0.25 * smooth(30, 200, a) < 0.5) continue; spots.push([x, z]); }
      const M = new T3.InstancedMesh(tree, this.paint, spots.length); spots.forEach(([x, z], i) => { const s = 0.75 + rnd() * 0.95; M.setMatrixAt(i, new T3.Matrix4().compose(V(x, this.height(x, z) - 0.3, z), new T3.Quaternion().setFromAxisAngle(V(0, 1, 0), rnd() * 6), V(s, s * (0.9 + 0.3 * rnd()), s))); }); M.castShadow = M.receiveShadow = true; this.world.add(M); }
    this.gear(lift); this.people(lift);
  }
  // ---------- towers, stations, wheels ----------
  gear(lift) {
    const D = lift.plan, g = lift.gauge / 2, parts = [], steel = 0x5d6a70, dark = 0x2b3336, yellow = 0xf5b800, W = this.wheels = [], r = 0.21, off = r + 0.02;
    D.towers.forEach((t, i) => { const y0 = this.height(t.x, 0) - 1, top = t.y + 0.55 * cos(t.tilt) + 0.5, bx = t.x; parts.push([cyl(0.36, 0.62, top - y0, 14), steel, at(bx, (top + y0) / 2, 0)], [cyl(0.95, 1.05, 1.5, 14), 0x9aa3a5, at(bx, y0 + 0.75, 0)]);
      const beam = t.y + 0.85;
      parts.push([box(0.34, 0.34, 2 * g + 1.3), steel, at(bx, beam, 0, 0, 0, t.tilt)], [box(0.9, 0.06, 2 * g + 0.4), 0x4a5559, at(bx - 0.55, beam + 0.5, 0)]);
      for (const s of [-1, 1]) { const z = s * g, out = z + s * 0.42, n = t.count, len = (n - 1) * 0.46; for (const [sd, k] of t.side ? [[t.side, n]] : [[1, n], [-1, n]]) {
          const yy = -sd * off, c = (u0, v0) => [t.x + u0 * cos(t.tilt) - v0 * sin(t.tilt), t.y + u0 * sin(t.tilt) + v0 * cos(t.tilt)];
          for (let q = 0; q < k; q++) { const a = (q - (k - 1) / 2) * 0.46 / 12, [x, y] = c(12 * sin(a), -sd * 12 * (1 - cos(a)) + yy); W.push({ x, y, z, r, dir: s * sd, tower: i, s: s > 0 ? 0 : 1 }); }
          const [ax, ay] = c(0, yy); parts.push([box(len + 0.3, 0.16, 0.09), dark, at(ax, ay, z + s * 0.17, 0, 0, t.tilt)]); }
        parts.push(rod([t.x, beam, out - s * 0.1], [t.x + 0.25 * sin(t.tilt), t.y - 0.25, z + s * 0.2], 0.09, dark)); } });
    // stations: a long hood over the big wheel
    for (const [k, E, q] of [['lo', D.lo, -1], ['hi', D.hi, 1]]) { const back = SkiLift.INSIDE + g + 1.6, cx = E.x + q * (back / 2 - 2.6), len = back + 5, y = E.y, shape = new T3.Shape(), w = g + 1.5; shape.moveTo(-w, 0.75); shape.lineTo(-w, 1.7); shape.quadraticCurveTo(-w + 0.2, 2.9, -w + 1.9, 3); shape.lineTo(w - 1.9, 3); shape.quadraticCurveTo(w - 0.2, 2.9, w, 1.7); shape.lineTo(w, 0.75); shape.lineTo(w - 0.12, 0.75); shape.lineTo(w - 0.12, 1.5); shape.lineTo(-w + 0.12, 1.5); shape.lineTo(-w + 0.12, 0.75);
      const hood = new T3.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 8 }), M = at(cx - len / 2, y, 0, 0, PI / 2, 0); parts.push([hood, 0xf4f5f2, M]);
      for (const s of [-1, 1]) parts.push([box(len, 0.34, 0.06), 0xd5281b, at(cx, y + 1.15, s * (w + 0.03))], [box(len - 3, 0.3, 0.06), 0x23333a, at(cx, y + 1.52, s * (w + 0.02))]);
      for (const x of [E.x + q * 3, E.x + q * (SkiLift.INSIDE - g - 1.4)]) parts.push([box(1.1, y + 1.6 - this.height(x, 0) + 1, 0.9), 0xc9cfcd, at(x, (y + 1.6 + this.height(x, 0) - 1) / 2, 0)]);
      const hx = E.x + q * 4, hz = -(g + 5.5), hy = this.height(hx, hz); parts.push([box(3.4, 2.6, 2.6), 0x8c4a2c, at(hx, hy + 1.3, hz)], [box(4, 0.25, 3.2), 0xf3f6f8, at(hx, hy + 2.75, hz, 0.1)], [box(3.45, 0.9, 1.7), 0x23333a, at(hx, hy + 1.6, hz + 0.5)]); }
    // the frame of the counterweight, behind the low station
    const bx = this.weightX = D.lo.x - SkiLift.INSIDE - g - 6, by = this.height(bx, 0), fr = D.lo.y - by + 3.4; for (const s of [-1, 1]) for (const e of [-1, 1]) parts.push([box(0.28, fr, 0.28), steel, at(bx + e * 1.3, by + fr / 2, s * 1.5)]); parts.push([box(3.2, 0.3, 3.5), steel, at(bx, by + fr, 0)], rod([bx + 1.2, D.lo.y, -1], [bx + 1.2, D.lo.y, 1], 0.3, dark, 12));
    const st = new T3.Mesh(merge(parts), this.shiny); st.castShadow = st.receiveShadow = true; this.lift.add(st);
    const wheel = merge([[cyl(r, r, 0.13, 14).rotateX(PI / 2), 0x1d2224], [cyl(r * 0.72, r * 0.72, 0.15, 14).rotateX(PI / 2), 0x98a4a8], [box(r * 1.3, 0.05, 0.17), 0x2b3336]]); this.sheaves = new T3.InstancedMesh(wheel, this.shiny, W.length); this.sheaves.castShadow = true; this.sheaves.frustumCulled = false; this.lift.add(this.sheaves);
    const big = c => { const p = [[new T3.TorusGeometry(g - 0.05, 0.13, 8, 48).rotateX(PI / 2), 0x1d2224], [new T3.TorusGeometry(g - 0.22, 0.12, 6, 48).rotateX(PI / 2), c], [cyl(0.45, 0.45, 0.5, 16), c]]; for (let i = 0; i < 6; i++) p.push([box(g - 0.3, 0.16, 0.16), c, new T3.Matrix4().makeRotationY(i * PI / 3).multiply(at((g - 0.3) / 2, 0, 0))]); const m = new T3.Mesh(merge(p), this.shiny); m.castShadow = true; this.lift.add(m); return m; };
    this.low = big(0x7f8c90); this.top = big(yellow);
    const o = lift.o, t = o.weight / 1000; this.block = new T3.Mesh(merge([[box(2.1, 0.14 * sqrt(t) * 2, 2.5), 0xa8aca8], [box(2.16, 0.16, 2.56), 0xd5281b]]), this.shiny); this.block.castShadow = true; this.lift.add(this.block); this.cable = new T3.Mesh(cyl(0.05, 0.05, 1, 6), new T3.MeshLambertMaterial({ color: 0x20282a })); this.lift.add(this.cable); this.pullrod = new T3.Mesh(cyl(0.07, 0.07, 1, 8).rotateZ(PI / 2), this.cable.material); this.lift.add(this.pullrod);
    // rope: a five-sided tube, remade every picture
    const n = this.maxP = 2 * (lift.rope.N + 5 * lift.rope.circles.length + 60), geo = new T3.BufferGeometry(), I = []; for (const [k, z] of [['position', 3], ['normal', 3], ['color', 3]]) geo.setAttribute(k, new T3.BufferAttribute(new Float32Array(n * 5 * z), z).setUsage(T3.DynamicDrawUsage)); for (let i = 0; i + 1 < n; i++) for (let k = 0; k < 5; k++) { const a = i * 5 + k, b = i * 5 + (k + 1) % 5; I.push(a, a + 5, b, b, a + 5, b + 5); } geo.setIndex(I); this.rope = new T3.Mesh(geo, new T3.MeshLambertMaterial({ vertexColors: true })); this.rope.frustumCulled = false; this.rope.castShadow = true; this.lift.add(this.rope);
    const arrow = merge([[cyl(0.13, 0.13, 0.75, 10), 0xffffff, at(0, -0.375, 0)], [new T3.ConeGeometry(0.34, 0.3, 12), 0xffffff, at(0, -0.85, 0, PI)]]); this.arrows = new T3.InstancedMesh(arrow, new T3.MeshBasicMaterial({ vertexColors: true, fog: false }), 2 * D.towers.length); this.arrows.frustumCulled = false; const blue = new T3.Color(0x257de0).convertSRGBToLinear(), or = new T3.Color(0xf47230).convertSRGBToLinear(); D.towers.forEach((t, i) => { this.arrows.setColorAt(2 * i, blue); this.arrows.setColorAt(2 * i + 1, or); }); this.lift.add(this.arrows); this.blue = blue; this.orange = or;
  }
  people(lift) {
    const n = lift.o.seats, w = 0.52, W = n * w, m = 0x39464b, pad = 0x1f3a5c, c = [rod([0, 0.1, 0], [-0.12, -0.55, 0], 0.055, m), rod([-0.12, -0.55, 0], [-0.5, -2.2, 0], 0.05, m), rod([-0.5, -2.2, -W / 2], [-0.5, -2.2, W / 2], 0.045, m), [box(0.32, 0.22, 0.2), 0xf5b800, at(0, 0.02, 0)]];
    for (const s of [-1, 1]) c.push(rod([-0.5, -2.2, s * W / 2], [-0.45, -3.45, s * W / 2], 0.04, m), rod([-0.45, -3.45, s * W / 2], [0.12, -3.5, s * W / 2], 0.035, m), rod([-0.42, -2.95, s * W / 2], [0.38, -3.02, s * W / 2], 0.03, 0xd5281b));
    c.push([box(0.5, 0.09, W), pad, at(-0.16, -3.5, 0, 0, 0, 0.05)], [box(0.08, 0.52, W), pad, at(-0.46, -3.15, 0, 0, 0, 0.12)], rod([0.38, -3.02, -W / 2], [0.38, -3.02, W / 2], 0.03, 0xd5281b), rod([0.52, -3.92, -W / 2 + 0.2], [0.52, -3.92, W / 2 - 0.2], 0.03, m), rod([0.38, -3.02, 0], [0.52, -3.92, 0], 0.025, m));
    const total = lift.chairs().length, cloth = this.cloth || (this.cloth = new T3.MeshLambertMaterial({ vertexColors: true })); this.chairs = new T3.InstancedMesh(merge(c), this.shiny, total); this.seatW = w;
    const pants = 0x23292d, skin = 0xe0ad8c, J = 0xffffff, sit = merge([[cyl(0.15, 0.17, 0.52, 9), J, at(-0.22, -3.16, 0, 0, 0, 0.08)], [new T3.SphereGeometry(0.135, 10, 8), J, at(-0.2, -2.72, 0)], [box(0.05, 0.09, 0.2), 0x15191b, at(-0.075, -2.72, 0)], [new T3.SphereGeometry(0.1, 8, 6), skin, at(-0.13, -2.78, 0)],
      rod([-0.2, -3.38, 0.09], [0.27, -3.36, 0.1], 0.085, pants), rod([-0.2, -3.38, -0.09], [0.27, -3.36, -0.1], 0.085, pants), rod([0.27, -3.36, 0.1], [0.36, -3.85, 0.1], 0.07, pants), rod([0.27, -3.36, -0.1], [0.36, -3.85, -0.1], 0.07, pants), rod([-0.2, -2.98, 0.19], [0.05, -3.2, 0.21], 0.055, J), rod([-0.2, -2.98, -0.19], [0.05, -3.2, -0.21], 0.055, J), rod([0.05, -3.2, 0.21], [0.33, -3.04, 0.16], 0.05, J), rod([0.05, -3.2, -0.21], [0.33, -3.04, -0.16], 0.05, J),
      ...[0.1, -0.1].flatMap(z => [[box(0.3, 0.17, 0.12), 0x30383c, at(0.4, -3.95, z)], [box(1.65, 0.025, 0.085), 0x2f7fb8, at(0.4, -4.06, z)]])]);
    const stand = merge([[cyl(0.15, 0.18, 0.56, 9), J, at(0.05, 1.12, 0, 0, 0, -0.25)], [new T3.SphereGeometry(0.135, 10, 8), J, at(0.17, 1.55, 0)], [box(0.05, 0.09, 0.2), 0x15191b, at(0.295, 1.55, 0)], ...[0.1, -0.1].flatMap(z => [rod([0, 0.88, z * 0.9], [0.14, 0.5, z], 0.085, pants), rod([0.14, 0.5, z], [0, 0.14, z], 0.075, pants), [box(0.3, 0.17, 0.12), 0x30383c, at(0.03, 0.1, z)], [box(1.65, 0.025, 0.085), 0x2f7fb8, at(0.08, 0.015, z)], rod([0.1, 1.3, z * 2], [0.3, 1, z * 2.8], 0.05, J), rod([0.3, 1.02, z * 2.8], [-0.35, 0.25, z * 3.6], 0.013, 0x50585c)])]);
    this.riders = new T3.InstancedMesh(sit, cloth, total * n); this.free = new T3.InstancedMesh(stand, cloth, 90); for (const M of [this.chairs, this.riders, this.free]) { M.castShadow = true; M.frustumCulled = false; this.lift.add(M); } const c0 = new T3.Color(); for (const M of [this.riders, this.free]) for (let i = 0; i < M.count; i++) M.setColorAt(i, c0.set(JACKETS[i % 10]).convertSRGBToLinear());
    this.skiers = []; this.line = Array.from({ length: 14 }, (_, i) => ({ x: lift.plan.lo.x - 5 - 1.9 * floor(i / 2), z: lift.gauge / 2 + 2.6 + 1.5 * (i % 2) + 0.35 * floor(i / 2), c: JACKETS[(i * 3) % 10] }));
    const top = lift.plan.hi.x; lift.onUnload = ch => { ch.who.forEach((w, k) => { if (w && this.skiers.length < 74) this.skiers.push({ t: -0.35 * k, k, x: top + 3, z: lift.gauge / 2, v: 2.2, lane: 34 + 14 * rnd(), a: 5 + 6 * rnd(), f: rnd() * 6, p: 14 + 8 * rnd(), c: JACKETS[w % 10], dir: 0 }); }); };
  }
  // decoration: skiers glide off, turn and ski down beside the line
  ski(dt) {
    const L = this.L; for (const s of this.skiers) { s.t += dt; if (s.t < 0) continue; let gx, gz; if (!s.down) { gx = L + 13 + s.k; gz = 15 + 2 * s.k; if (hypot(gx - s.x, gz - s.z) < 3) s.down = true; s.v += (3.5 - s.v) * dt; } else { s.v += (clamp(6.5 + s.a * 0.4, 5, 11) - s.v) * dt * 0.5; gx = s.x - 9; gz = s.lane + s.a * sin(gx / s.p + s.f); if (s.x > L - 45) gz = s.z + (gz - s.z) * smooth(L + 14, L - 45, s.x) + 3; if (s.x < 25) gz = s.z - 5; }
      const want = atan2(gz - s.z, gx - s.x); let d = want - s.dir; d = atan2(sin(d), cos(d)); s.dir += clamp(d, -2.2 * dt, 2.2 * dt); s.lean = d; s.x += s.v * cos(s.dir) * dt; s.z += s.v * sin(s.dir) * dt; }
    this.skiers = this.skiers.filter(s => s.x > -4 && s.t < 400);
  }

  // ---------- each picture ----------
  draw(dt, o) {      // o: {forces, ride (chair), wind}
    const lift = this.src, r = lift.rope, cam = this.cam, q = this.q, m = this.m, g = lift.gauge / 2, D = lift.plan, one = V(1, 1, 1), Y = V(0, 1, 0), DOWN = V(0, -1, 0), p = V(), q2 = new T3.Quaternion(), col = new T3.Color();
    // chairs and riders
    const list = this.list = lift.chairs(); let n = 0; const jackets = this.riders.instanceColor.array; list.forEach((c, i) => { p.set(c.rx - c.x, c.ry - c.y, c.rz - c.z).normalize(); q.setFromUnitVectors(DOWN, p).multiply(q2.setFromAxisAngle(Y, c.dir)); c.q = q.clone(); m.compose(p.set(c.x, c.y, c.z), q, one); this.chairs.setMatrixAt(i, m);
      c.c.who.forEach((w, k) => { if (!w || o.ride === c.c && k === o.seat) return; const M = this.m2 || (this.m2 = new T3.Matrix4()); M.makeTranslation(0, 0, (k - (lift.o.seats - 1) / 2) * this.seatW).premultiply(m); this.riders.setMatrixAt(n, M); col.set(JACKETS[w % 10]).convertSRGBToLinear().toArray(jackets, 3 * n); n++; }); });
    this.chairs.count = list.length; this.riders.count = n; this.chairs.instanceMatrix.needsUpdate = this.riders.instanceMatrix.needsUpdate = this.riders.instanceColor.needsUpdate = true;
    this.ski(dt); n = 0; const show = (x, z, d, lean, c) => { q.setFromAxisAngle(Y, -d).multiply(q2.setFromAxisAngle(V(1, 0, 0), lean)); const h = this.height(x, z), e = 0.8, sl = atan2(this.height(x + e * cos(d), z + e * sin(d)) - this.height(x - e * cos(d), z - e * sin(d)), 2 * e); q.multiply(q2.setFromAxisAngle(V(0, 0, 1), sl)); m.compose(p.set(x, h + 0.02, z), q, one); this.free.setMatrixAt(n, m); col.set(c).convertSRGBToLinear().toArray(this.free.instanceColor.array, 3 * n); n++; };
    for (const s of this.line) show(s.x, s.z, 0, 0, s.c); for (const s of this.skiers) if (s.t >= 0) show(s.x, s.z, s.dir, clamp(s.lean * 0.6, -0.4, 0.4), s.c); this.free.count = n; this.free.instanceMatrix.needsUpdate = this.free.instanceColor.needsUpdate = true;
    // wheels turn with the rope that runs over them
    this.wheels.forEach((w, i) => { q.setFromAxisAngle(V(0, 0, 1), -w.dir * r.p.hi / w.r); m.compose(p.set(w.x, w.y, w.z), q, one); this.sheaves.setMatrixAt(i, m); }); this.sheaves.instanceMatrix.needsUpdate = true;
    const sh = lift.shift(), IN = SkiLift.INSIDE, lowX = D.lo.x - IN - sh; this.top.position.set(D.hi.x + IN, D.hi.y, 0); this.top.rotation.y = r.turned / g; this.low.position.set(lowX, D.lo.y, 0); this.low.rotation.y = r.p.lo / g;
    { const x0 = lowX, x1 = this.weightX + 1.2, ram = lift.o.tensioner !== 'weight', by = this.height(this.weightX, 0), wy = clamp(by + 3 - sh, by + 0.6, D.lo.y + 1); this.block.visible = this.cable.visible = !ram; this.block.position.set(this.weightX, wy, 0); this.cable.position.set(this.weightX + 0.9, (wy + D.lo.y) / 2, 0); this.cable.scale.set(1, max(0.1, D.lo.y - wy), 1); this.pullrod.position.set((x0 + x1) / 2, D.lo.y, 0); this.pullrod.scale.set(x0 - x1, ram ? 3 : 1, ram ? 3 : 1); }
    // rope
    { const P = this.rope.geometry.attributes, pos = P.position.array, nor = P.normal.array, cl = P.color.array, cx = cam.position; let k = 0; const base = new T3.Color(0x2a3134).convertSRGBToLinear(), rr = r.d / 2;
      const strand = (s, z0) => { const c = o.forces ? (s ? this.orange : this.blue) : base, q = []; r.trace(s, (x, y, z, T) => q.push([x, y, z + z0, T, c])); return s ? q.reverse() : q; };
      const arc = (X, h, d, T, c) => Array.from({ length: 15 }, (_, i) => { const a = PI * i / 14; return [X + d * g * sin(a), h, d * g * cos(a), T, c]; });
      const A = [...strand(0, g), ...arc(D.hi.x + IN, D.hi.y, 1, r.str[0].Tb, o.forces ? this.blue : base), ...strand(1, -g), ...arc(lowX, D.lo.y, -1, r.str[1].Ta, o.forces ? this.orange : base)]; A.push(A[0]);   // one closed line
      const tx = V(), sx = V(), ux = V(); for (let i = 0; i < A.length && k < this.maxP; i++, k++) { const a = A[max(0, i - 1)], b = A[min(A.length - 1, i + 1)], c = A[i]; tx.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); sx.crossVectors(tx, Y).normalize(); if (!(sx.lengthSq() > 0.5)) sx.set(0, 0, 1); ux.crossVectors(sx, tx); const far = hypot(c[0] - cx.x, c[1] - cx.y, c[2] - cx.z), w = max(rr, far * 0.0007) * (o.forces ? clamp(c[3] / 9e4, 0.5, 5) : 1);
        for (let j = 0; j < 5; j++) { const t = j * 2 * PI / 5, C = cos(t), Sn = sin(t), h = (k * 5 + j) * 3; for (const [e, v] of [[0, C * sx.x + Sn * ux.x], [1, C * sx.y + Sn * ux.y], [2, C * sx.z + Sn * ux.z]]) { nor[h + e] = v; pos[h + e] = c[e] + v * w; } cl[h] = c[4].r; cl[h + 1] = c[4].g; cl[h + 2] = c[4].b; } }
      this.rope.geometry.setDrawRange(0, max(0, k - 1) * 30); P.position.needsUpdate = P.normal.needsUpdate = P.color.needsUpdate = true; }
    // tower loads
    this.arrows.visible = !!o.forces; if (o.forces) { D.towers.forEach((t, i) => { for (const s of [0, 1]) { const N = r.load[s][i + 1], len = max(0.001, N / 9000), z = s ? -g : g, dn = t.side < 0; q.setFromAxisAngle(V(0, 0, 1), t.tilt + (dn ? PI : 0)); m.compose(p.set(t.x, t.y, z + (s ? -0.9 : 0.9)), q, V(1.6 * min(1, len * 2.5), len, 1.6 * min(1, len * 2.5))); this.arrows.setMatrixAt(2 * i + s, m); } }); this.arrows.instanceMatrix.needsUpdate = true; }
    // blowing snow, shadows near the camera
    { const F = this.flakes, a = F.geometry.attributes.position, A = a.array, w = r.gust ? r.gust(cam.position.x, r.t) : [0, 0, 0], v = hypot(...w); F.material.opacity = clamp(v / 14, 0, 0.85); if (v > 0.3) { const B = 60; for (let i = 0; i < A.length; i += 3) { const k = 0.7 + 0.6 * hash(i, 1); A[i] += w[0] * k * dt; A[i + 1] -= (0.8 + sin(i + r.t * 2)) * dt; A[i + 2] += w[2] * k * dt; for (let e = 0; e < 3; e++) { const c = cam.position.getComponent(e), d = A[i + e] - c; if (abs(d) > B / 2) A[i + e] = c + ((d + B / 2) % B + B) % B - B / 2; } } a.needsUpdate = true; } }
    const f = V(); cam.getWorldDirection(f); const reach = o.reach || 70, foc = cam.position.clone().addScaledVector(f, reach * 0.8); foc.y = this.height(foc.x, foc.z); const s = this.D.shadow.camera, ext = reach * 1.15; if (s.right !== ext) { s.left = s.bottom = -ext; s.right = s.top = ext; s.near = 10; s.far = 900; s.updateProjectionMatrix(); } const tx = 2 * ext / this.D.shadow.mapSize.x; foc.x = Math.round(foc.x / tx / 8) * tx * 8; foc.z = Math.round(foc.z / tx / 8) * tx * 8; this.D.target.position.copy(foc); this.D.position.copy(foc).addScaledVector(this.sun, 400); this.dome.position.copy(cam.position);
    this.R.render(this.S, cam);
  }
  size(w, h) { this.R.setPixelRatio(this.ratio); this.R.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
}
return View;
})();
