/* view.js: the drawing. It takes the picture the worker sends and makes a room out of it. No physics in here. */
const View = (() => {
'use strict';
const T3 = THREE, { min, max, abs, hypot, PI, sin, cos, floor } = Math;
/* temperature to color: cool blue through the wood tones to a hot white */
function ramp(T) { const s = [[-20, 6, 26, 60], [5, 18, 70, 120], [25, 60, 92, 110], [45, 150, 95, 62], [65, 220, 120, 40], [85, 255, 165, 60], [105, 255, 225, 170], [140, 255, 255, 240]];
  let i = 0; while (i < s.length - 2 && T > s[i + 1][0]) i++; const a = s[i], b = s[i + 1], f = min(1, max(0, (T - a[0]) / (b[0] - a[0])));
  return [a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2]), a[3] + f * (b[3] - a[3])]; }

class Scene {
  constructor(canvas) {
    this.r = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.setClearColor(0x120b08); this.scene = new T3.Scene();
    this.scene.fog = new T3.FogExp2(0x120b08, .02);
    this.cam = new T3.PerspectiveCamera(62, 1, .02, 400);
    this.scene.add(new T3.AmbientLight(0xffd9b0, .5));
    const key = new T3.DirectionalLight(0xffc98a, .55); key.position.set(2, 4, 1); this.scene.add(key);
    this.stove = new T3.PointLight(0xff6a1e, 2.2, 3.6, 2); this.scene.add(this.stove);
    this.room = new T3.Group(); this.scene.add(this.room);
    this.people = new T3.Group(); this.scene.add(this.people);
    this.cut = true; this.showAir = true; this.figs = [];
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(canvas.parentElement || canvas); this.size();
  }
  size() { const c = this.r.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
    this.r.setPixelRatio(min(2, devicePixelRatio || 1)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  /* the fixed things: walls, benches, heater, door, vents, and the world outside */
  build(s) {
    const g = this.room; while (g.children.length) g.remove(g.children[0]);
    const S = s.place.size, P = s.place, wood = new T3.MeshLambertMaterial({ color: 0x8a5a33 }), dark = new T3.MeshLambertMaterial({ color: 0x5d3a21 });
    const plank = (w, h, d, c) => new T3.Mesh(new T3.BoxGeometry(w, h, d), c || wood);
    this.size3 = S;
    const t = .06, put = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
    /* floor and ceiling */
    put(plank(S[0], t, S[1], dark), S[0] / 2, -t / 2, S[1] / 2);
    this.ceil = put(plank(S[0], t, S[1], dark), S[0] / 2, S[2] + t / 2, S[1] / 2);
    /* walls: the near one (y = 0) and the door wall (x = 0) come away in the cutaway */
    this.wallNear = put(plank(S[0], S[2], t), S[0] / 2, S[2] / 2, -t / 2);
    put(plank(S[0], S[2], t), S[0] / 2, S[2] / 2, S[1] + t / 2);
    put(plank(t, S[2], S[1]), S[0] + t / 2, S[2] / 2, S[1] / 2);
    this.doorWall = put(plank(t, S[2], S[1]), -t / 2, S[2] / 2, S[1] / 2);
    /* the planks' lines, so it reads as wood */
    const lines = new T3.Group(); for (let z = .15; z < S[2]; z += .15) { const geo = new T3.BufferGeometry().setFromPoints([new T3.Vector3(0, z, S[1]), new T3.Vector3(S[0], z, S[1])]);
      lines.add(new T3.Line(geo, new T3.LineBasicMaterial({ color: 0x3a2314 }))); } g.add(lines);
    /* benches */
    (P.benches || []).forEach(b => { put(plank(b[3], .05, b[4]), b[0] + b[3] / 2, b[2], b[1] + b[4] / 2);
      for (const dx of [.08, b[3] - .08]) for (const dy of [.08, b[4] - .08]) put(plank(.05, b[2], .05, dark), b[0] + dx, b[2] / 2, b[1] + dy); });
    /* heater and stones */
    const h = s.heater; put(plank(h.w, h.h * .55, h.d, new T3.MeshLambertMaterial({ color: 0x2b2b2e })), h.x + h.w / 2, h.z + h.h * .275, h.y + h.d / 2);
    this.rocks = new T3.Group(); g.add(this.rocks);
    for (let i = 0; i < 26; i++) { const r = .035 + .03 * ((i * 97 % 13) / 13), m = new T3.Mesh(new T3.DodecahedronGeometry(r), new T3.MeshBasicMaterial({ color: 0x4b4b50 }));
      m.position.set(h.x + h.w * (.15 + .7 * ((i * 37 % 11) / 11)), h.z + h.h * .58 + h.h * .38 * ((i * 53 % 7) / 7), h.y + h.d * (.15 + .7 * ((i * 29 % 9) / 9))); this.rocks.add(m); }
    if (h.guard) { const cage = new T3.Mesh(new T3.BoxGeometry(h.w + .12, h.h + .1, h.d + .12), new T3.MeshBasicMaterial({ color: 0x6a6a70, wireframe: true })); put(cage, h.x + h.w / 2, h.z + (h.h + .1) / 2, h.y + h.d / 2); }
    this.heaterAt = [h.x + h.w / 2, h.top, h.y + h.d / 2];
    /* door and vents */
    const D = P.door; this.doorGeo = { at: D.at, w: D.w, h: D.h };
    this.door = put(plank(.04, D.h, D.w, new T3.MeshLambertMaterial({ color: 0x6f4525 })), -.04, D.h / 2, D.at);
    this.door.geometry.translate(0, 0, D.w / 2); this.door.position.z = D.at - D.w / 2;
    (s.openings || []).filter(o => o.what === 'vent').forEach(o => { const m = plank(.03, o.h, o.w, new T3.MeshBasicMaterial({ color: 0x241611 }));
      if (o.wall === 'x0') put(m, 0, o.at[1], o.at[0]); else if (o.wall === 'x1') put(m, S[0], o.at[1], o.at[0]);
      else { m.geometry = new T3.BoxGeometry(o.w, o.h, .03); put(m, o.at[0], o.at[1], o.wall === 'y1' ? S[1] : 0); } });
    /* the ground outside, so flying out of the door means something */
    const out = new T3.Mesh(new T3.PlaneGeometry(60, 60), new T3.MeshLambertMaterial({ color: P.outside.T < 0 ? 0xdfe9ef : P.kind === 'public' ? 0x6a7076 : 0x2e3a24 }));
    out.rotation.x = -PI / 2; out.position.set(S[0] / 2, -.02, S[1] / 2); this.scene.add(this.ground = out);
    this.scene.fog.color.setHex(P.outside.T < 0 ? 0x16202a : 0x120b08);
    /* the air: slices through the room */
    this.air && this.scene.remove(this.air); this.air = new T3.Group(); this.scene.add(this.air);
    this.tex = {}; this.slices = [];
    const mk = (w, h, kind) => { const data = new Uint8Array(4 * kind.n), tex = new T3.DataTexture(data, kind.w, kind.h); tex.needsUpdate = true; tex.minFilter = tex.magFilter = T3.LinearFilter;
      const m = new T3.Mesh(new T3.PlaneGeometry(w, h), new T3.MeshBasicMaterial({ map: tex, transparent: true, opacity: .62, depthWrite: false, side: T3.DoubleSide }));
      this.air.add(m); this.slices.push({ m, tex, data, kind }); return m; };
    const nx = s.nx, ny = s.ny, nz = s.nz;
    this.vert = mk(S[0], S[2], { w: nx, h: nz, n: nx * nz, dir: 'xz' }); this.vert.position.set(S[0] / 2, S[2] / 2, S[1] / 2);
    this.horiz = mk(S[0], S[1], { w: nx, h: ny, n: nx * ny, dir: 'xy' }); this.horiz.rotation.x = -PI / 2; this.horiz.position.set(S[0] / 2, 1.1, S[1] / 2);
    /* steam and fart specks */
    this.mist = this.dots(2200, .055, 0xffffff, .5); this.gas = this.dots(900, .07, 0x9ad17a, .75);
    this.ringMat = new T3.MeshBasicMaterial({ color: 0xff7a2f, transparent: true, opacity: .8, side: T3.DoubleSide });
    this.ring = new T3.Mesh(new T3.RingGeometry(.28, .33, 48), this.ringMat); this.ring.rotation.x = -PI / 2; this.ring.visible = false; this.scene.add(this.ring);
  }
  dots(n, size, color, op) { const g = new T3.BufferGeometry(), p = new Float32Array(n * 3); g.setAttribute('position', new T3.BufferAttribute(p, 3));
    const m = new T3.Points(g, new T3.PointsMaterial({ color, size, transparent: true, opacity: op, depthWrite: false })); m.frustumCulled = false; this.scene.add(m); return { m, p, n, g }; }

  /* every picture */
  update(s, eye) {
    const S = this.size3, f = new Float32Array(s.field), nx = s.nx, ny = s.ny, nz = s.nz, dx = s.dx;
    const at = (i, j, k) => 3 * (i + nx * (j + ny * k));
    /* the two slices follow where you are looking from */
    const camY = max(0, min(S[1] - .01, eye ? eye.z : S[1] / 2)), jSlice = min(ny - 1, max(0, floor(camY / dx)));
    /* inside the room the slice plane would be right against your face, so it is only drawn from outside */
    const inside = !eye || (eye.x > -.1 && eye.x < S[0] + .1 && eye.z > -.1 && eye.z < S[1] + .1 && eye.y > -.1 && eye.y < S[2] + .1);
    this.inside = inside;
    this.vert.position.z = (jSlice + .5) * dx; this.vert.visible = this.showAir && !inside;
    this.horiz.visible = this.showAir && !inside && this.cut === false;
    for (const sl of this.slices) { const { data, kind } = sl; let p = 0;
      for (let b = 0; b < kind.h; b++) for (let a = 0; a < kind.w; a++) {
        const idx = kind.dir === 'xz' ? at(a, jSlice, b) : at(a, b, min(nz - 1, max(0, floor(1.1 / dx))));
        const T = f[idx], wet = f[idx + 1], gas = f[idx + 2];
        const i = 4 * (a + kind.w * b); if (T < -900) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; continue; }
        const c = ramp(T); data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 215;
        if (gas > 2e-6) { data[i + 1] = min(255, data[i + 1] + 70); data[i] = max(0, data[i] - 40); }
        if (wet > .2) { const w = min(1, wet / 3); data[i] = data[i] * (1 - w) + 245 * w; data[i + 1] = data[i + 1] * (1 - w) + 245 * w; data[i + 2] = data[i + 2] * (1 - w) + 250 * w; }
      } sl.tex.needsUpdate = true; }
    /* steam and fart specks where there is something to see */
    this.spread(this.mist, f, nx, ny, nz, dx, 1, .35, s.t);
    this.spread(this.gas, f, nx, ny, nz, dx, 2, 1.5e-6, s.t);
    /* the stones glow with their heat */
    const hot = min(1, max(0, (s.rock - 120) / 400)); this.rocks.children.forEach(m => m.material.color.setRGB(.29 + hot * .71, .29 + hot * .22, .31 - hot * .2));
    this.stove.position.set(this.heaterAt[0], this.heaterAt[1] + .2, this.heaterAt[2]); this.stove.intensity = .6 + 2.4 * hot;
    /* the door swings */
    this.door.rotation.y = -s.door * 1.4;
    /* the cutaway */
    this.wallNear.visible = !this.cut; this.ceil.visible = !this.cut;
    /* people */
    this.drawPeople(s);
  }
  spread(set, f, nx, ny, nz, dx, which, scale, t) {
    let n = 0; const p = set.p, jitter = (i) => ((sin(i * 12.9898 + t * .7) * 43758.5453) % 1 + 1) % 1;
    for (let k = 0; k < nz && n < set.n; k++) for (let j = 0; j < ny && n < set.n; j++) for (let i = 0; i < nx && n < set.n; i++) {
      const v = f[3 * (i + nx * (j + ny * k)) + which]; if (!(v > scale)) continue;
      const many = min(4, 1 + floor(v / scale));
      for (let q = 0; q < many && n < set.n; q++) { const a = jitter(n * 3.1 + q), b = jitter(n * 7.7 + q + 1), c = jitter(n * 5.3 + q + 2);
        p[3 * n] = (i + a) * dx; p[3 * n + 1] = (k + c) * dx; p[3 * n + 2] = (j + b) * dx; n++; } }
    for (let q = n; q < set.n; q++) { p[3 * q] = p[3 * q + 1] = p[3 * q + 2] = -9999; }
    set.g.attributes.position.needsUpdate = true;
  }
  drawPeople(s) {
    const G = this.people;
    while (G.children.length < s.people.length) { const g = new T3.Group();
      const skin = new T3.MeshLambertMaterial({ color: 0xc89a74 }), body = new T3.Mesh(new T3.CapsuleGeometry(.17, .42, 4, 10), skin);
      const head = new T3.Mesh(new T3.SphereGeometry(.112, 14, 10), skin), legs = new T3.Mesh(new T3.CapsuleGeometry(.13, .4, 4, 10), skin);
      const hat = new T3.Mesh(new T3.ConeGeometry(.16, .2, 14), new T3.MeshLambertMaterial({ color: 0xe8e2d6 }));
      g.add(body, head, legs, hat); g.userData = { body, head, legs, hat, skin }; G.add(g); }
    while (G.children.length > s.people.length) G.remove(G.children[G.children.length - 1]);
    s.people.forEach((p, i) => { const g = G.children[i], u = g.userData, h = p.h, stand = p.stand, base = stand ? 0 : p.seat.z;
      g.visible = p.where !== 'ice' || true;
      const x = p.pos[0], z = p.pos[1];
      if (stand) { u.legs.position.set(x, h * .22, z); u.body.position.set(x, h * .6, z); u.head.position.set(x, h * .93, z); u.legs.rotation.z = 0; u.body.rotation.z = 0; }
      else { u.legs.position.set(x + .28, base + .13, z); u.legs.rotation.z = PI / 2; u.body.position.set(x, base + h * .3, z); u.body.rotation.z = 0; u.head.position.set(x, base + h * .52, z); }
      if (p.act === 'plank' || p.act === 'sideplank') { u.body.rotation.z = PI / 2; u.body.position.set(x, .3, z); u.head.position.set(x - .4, .34, z); u.legs.rotation.z = PI / 2; u.legs.position.set(x + .45, .26, z); }
      if (p.act === 'wallsit') { u.body.position.set(x, .62, z); u.legs.rotation.z = PI / 2; u.legs.position.set(x + .3, .42, z); }
      u.hat.visible = !!p.hat; u.hat.position.copy(u.head.position); u.hat.position.y += .14;
      const wet = min(1, p.wet), heat = min(1, max(0, (p.skin[1] - 33) / 9));
      u.skin.color.setRGB(.78 + .18 * heat, .6 - .12 * heat, .45 - .1 * heat); u.skin.emissive = new T3.Color(wet * .09, wet * .05, wet * .03);
      u.skin.shininess = 10 + 80 * wet;
      if (p.you) { u.body.visible = u.head.visible = u.legs.visible = this.showYou !== false; u.hat.visible = !!p.hat && this.showYou !== false; } });
  }
  render() { this.r.render(this.scene, this.cam); }
}
return { Scene, ramp };
})();
