/* Draws a terrain frame with WebGL2. Only light and color are worked out here; every height comes from the engine. */
class View {
  constructor(box, n, cell) {
    this.box = box; this.cv = box.querySelector('canvas'); this.n = n; this.size = (n - 1) * cell / 1000; this.cell = cell;   // km
    this.yaw = 0.5; this.tilt = 0.55; this.zoom = 1; this.at = [0, 0]; this.stretch = 2; this.mode = 0; this.line = null; this.frame = null;
    const gl = this.gl = this.cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) throw new Error('no WebGL2');
    this.setup();
    this.cv.addEventListener('webglcontextlost', e => e.preventDefault());
    this.cv.addEventListener('webglcontextrestored', () => { this.setup(); if (this.drone) this.drone.made = null; if (this.frame) this.show(this.frame); });
    this.watch = new ResizeObserver(() => this.draw()); this.watch.observe(box);
    this.hands();
  }
  setup() {
    const gl = this.gl, n = this.n;
    const make = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n' + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.linkProgram(p); const u = {}; for (const k of ['cam', 'n', 'size', 'up', 'H', 'G', 'D', 'R', 'mode', 'sun', 'temp', 'lapse', 'px', 'ink', 'high']) u[k] = gl.getUniformLocation(p, k); return { p, u }; };
    const common = 'uniform mat4 cam;uniform int n;uniform float size,up;uniform sampler2D H;vec3 at(vec2 c){ivec2 q=clamp(ivec2(c+.5),ivec2(0),ivec2(n-1));return vec3((c.x/float(n-1)-.5)*size,texelFetch(H,q,0).x*up,(c.y/float(n-1)-.5)*size);}\n';
    this.land = make(common + 'out vec2 uv;void main(){vec2 c=vec2(gl_VertexID%n,gl_VertexID/n);uv=(c+.5)/float(n);gl_Position=cam*vec4(at(c),1);}', `
      in vec2 uv;out vec4 o;uniform sampler2D G,D,R;uniform int mode;uniform vec3 sun;uniform float up,temp,lapse,high;
      vec3 ramp(float t){t=clamp(t,0.,1.);return t<.5?mix(vec3(.035,.07,.16),vec3(.05,.30,.72),t*2.):mix(vec3(.05,.30,.72),vec3(.70,.86,1.),t*2.-1.);}
      void main(){
        vec4 g=texture(G,uv),d=texture(D,uv),r=texture(R,uv);          // g: slope east, slope south, sunlit, open sky; d: surface km, ice, lake, log flow; r: rain, cut, yearly ice balance
        float slope=length(g.xy),T=temp-lapse*d.x*1000.;
        vec3 nn=normalize(vec3(-g.x*up,1.,-g.y*up));
        float sunlit=max(0.,dot(nn,sun))*g.z,sky=(.55+.45*nn.y)*g.w;
        vec3 c;
        if(mode==0){
          float steep=smoothstep(.42,.68,slope);
          float warm=smoothstep(5.,9.,T+8.),wet=smoothstep(.15,.9,r.x);
          vec3 ground=mix(vec3(.40,.31,.20),mix(vec3(.17,.20,.07),vec3(.045,.10,.035),wet),wet);
          c=mix(vec3(.20,.18,.16),ground,warm*(1.-.75*steep));
          float snow=smoothstep(-.4,.4,r.z)*(1.-.6*smoothstep(.55,.72,slope));
          c=mix(c,vec3(.86,.89,.94),snow);
          float ice=smoothstep(2.,14.,d.y);
          c=mix(c,mix(vec3(.42,.60,.72),vec3(.84,.91,.97),smoothstep(-1.5,.6,r.z)),ice);
          c=mix(c,vec3(.03,.13,.22),smoothstep(1.5,5.,d.z));
        }else{
          float t=mode==1?d.y/high:mode==2?r.x/high:mode==3?r.y/high:-1.;
          c=mode==4?vec3(.10,.115,.15):(mode==1&&d.y<2.)?vec3(.10,.115,.15):ramp(t);
          if(mode==4)c=mix(c,vec3(.03,.13,.22),smoothstep(1.5,5.,d.z));
        }
        vec3 light=mode==0?vec3(1.,.93,.82)*2.3*sunlit+vec3(.34,.43,.60)*sky:vec3(1.15*sunlit+.5*sky);
        c*=light;c=c/(1.+.22*c);
        o=vec4(pow(c,vec3(1./2.2)),1.);}`);
    this.side = make(common + 'out float y;void main(){int k=gl_VertexID/6,j=gl_VertexID%6;ivec2 q[6]=ivec2[6](ivec2(0,0),ivec2(1,0),ivec2(0,1),ivec2(1,0),ivec2(1,1),ivec2(0,1));vec2 e=vec2(q[j]);float s=size*.5;y=e.y;vec2 p=k==0?vec2(mix(-s,s,e.x),s):k==1?vec2(s,mix(s,-s,e.x)):k==2?vec2(mix(s,-s,e.x),-s):vec2(-s,mix(-s,s,e.x));gl_Position=cam*vec4(p.x,-e.y*1.6,p.y,1);}', 'in float y;out vec4 o;void main(){o=vec4(mix(vec3(.17,.20,.29),vec3(.07,.09,.15),y),1.);}');
    this.stream = make('layout(location=0) in vec4 ab;layout(location=1) in float w;uniform vec2 px;out float a;' + common + 'void main(){vec4 p=cam*vec4(at(ab.xy),1),q=cam*vec4(at(ab.zw),1);vec2 s=p.xy/p.w*px,t=q.xy/q.w*px,d=normalize(t-s+vec2(1e-5,0));int k=gl_VertexID;vec4 e=(k==0||k==1||k==3)?p:q;float r=(k==0||k==2||k==5)?-1.:1.;float wide=max(w,1.);a=min(1.,w);e.xy+=(vec2(-d.y,d.x)*r+((k==0||k==1||k==3)?-d:d)*.5)*wide/px*e.w;e.z-=.0016*e.w;gl_Position=e;}', 'in float a;uniform vec3 ink;out vec4 o;void main(){o=vec4(ink*a,a);}');
    const ix = new Uint32Array((n - 1) * (n - 1) * 6); let k = 0;
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const i = y * n + x; ix.set((x + y) & 1 ? [i, i + n, i + 1, i + 1, i + n, i + n + 1] : [i, i + n, i + n + 1, i, i + n + 1, i + 1], k); k += 6; }
    this.count = ix.length; this.mesh = gl.createVertexArray(); gl.bindVertexArray(this.mesh); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    const lines = () => { const a = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(0, 1); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(1, 1); return { a, b, count: 0 }; };
    this.water = lines(); this.mark = lines(); gl.bindVertexArray(null);
    this.tex = [0, 1, 2, 3].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, i ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, i ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); return t; });
  }
  /* f: a frame from the engine */
  show(f) {
    this.frame = f; const { n, gl, cell } = this, N = n * n, s = this.surf || (this.surf = new Float32Array(N)), G = this.G || (this.G = new Float32Array(N * 4)), D = this.D || (this.D = new Float32Array(N * 4)), R = this.R || (this.R = new Float32Array(N * 4)), L = Mountain.constants.lapse;
    let ice = 0, rain = 0, cut = 0;
    for (let i = 0; i < N; i++) { const h = f.ice[i] / 5, k = f.lake[i] / 5, r = f.rain[i] / 20, y = s[i] = (f.z[i] / 5 - 1000 + h + k) / 1000; D[i * 4] = y; D[i * 4 + 1] = h; D[i * 4 + 2] = k; D[i * 4 + 3] = f.flow[i] / 10; R[i * 4] = r; R[i * 4 + 1] = f.cut[i]; R[i * 4 + 2] = Mountain.balance(f.temp - L * y * 1000, r); if (h > ice) ice = h; if (r > rain) rain = r; if (f.cut[i] > cut) cut = f.cut[i]; }
    this.top = [0, Math.max(50, ice), Math.max(0.5, rain), Math.max(100, cut), 0];
    this.light(); const put = (i, inner, fmt, data) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, inner, n, n, 0, fmt, gl.FLOAT, data); };
    put(0, gl.R32F, gl.RED, s); put(1, gl.RGBA16F, gl.RGBA, G); put(2, gl.RGBA16F, gl.RGBA, D); put(3, gl.RGBA16F, gl.RGBA, R);
    this.rivers(); if (this.drone && this.drone.on) this.drone.load(f); this.draw();
  }
  // Slopes, the sun's shadows and a little valley shade
  light() {
    const { n, surf: s, G } = this, c = this.cell / 1000, az = 5.2, alt = 0.66, sx = Math.sin(az), sy = -Math.cos(az); this.sun = [sx * Math.cos(alt), Math.sin(alt), sy * Math.cos(alt)];
    const big = Math.max(Math.abs(sx), Math.abs(sy)), dx = sx / big, dy = sy / big, fall = Math.tan(alt) * c / big / this.stretch, S = this.S || (this.S = new Float32Array(n * n)), W = this.W || (this.W = new Float32Array(n * n));
    const down = Math.abs(sy) >= Math.abs(sx), first = (down ? dy : dx) < 0 ? 0 : n - 1, go = first ? -1 : 1, side = down ? dx : dy;
    for (let a = 0; a < n; a++) for (let b = 0, p = first + go * a; b < n; b++) { const i = down ? p * n + b : b * n + p; if (!a) { S[i] = -9; continue; } const q = Math.max(0, Math.min(n - 1.001, b + side)), e = q | 0, t = q - e, pp = p - go, j = down ? pp * n + e : e * n + pp, k = down ? j + 1 : j + n; S[i] = Math.max(s[j] * (1 - t) + s[k] * t, S[j] * (1 - t) + S[k] * t) - fall; }
    const r = Math.max(2, Math.round(1.2 / c)); W.set(s);           // mean height within about 1.2 km
    for (const [st, ln] of [[1, n], [n, 1]]) for (let l = 0; l < n; l++) { let v = 0; const at = k => l * ln + Math.max(0, Math.min(n - 1, k)) * st, row = new Float32Array(n); for (let k = -r; k <= r; k++) v += W[at(k)]; for (let k = 0; k < n; k++) { row[k] = v / (2 * r + 1); v += W[at(k + r + 1)] - W[at(k - r)]; } for (let k = 0; k < n; k++) W[l * ln + k * st] = row[k]; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, e = x < n - 1 ? i + 1 : i, w = x ? i - 1 : i, d = y < n - 1 ? i + n : i, u = y ? i - n : i;
      G[i * 4] = (s[e] - s[w]) / ((e - w) * c); G[i * 4 + 1] = (s[d] - s[u]) / ((d - u) / n * c); G[i * 4 + 2] = Math.max(0, Math.min(1, 1 - (S[i] - s[i]) / 0.03)); G[i * 4 + 3] = Math.max(0.45, Math.min(1.15, 1 + (s[i] - W[i]) * 1.1)); }
  }
  rivers() { const { n, frame: f } = this, min = this.mode === 4 ? 145 : 163, out = []; const D8 = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]], k = this.cell / 250;
    if (this.mode === 0 || this.mode === 4) for (let i = 0; i < n * n; i++) { if (f.flow[i] < min || f.way[i] > 7 || f.ice[i] > 25 || f.lake[i] > 15) continue; const x = i % n, y = i / n | 0, d = D8[f.way[i]]; out.push(x, y, x + d[0], y + d[1], Math.min(4.5, 0.35 * Math.exp((f.flow[i] - min) / 32))); }
    this.fill(this.water, out); }
  fill(l, a) { const gl = this.gl; l.count = a.length / 5; gl.bindBuffer(gl.ARRAY_BUFFER, l.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW); }
  setLine(a, b) { const o = []; if (a) { const k = 40; for (let i = 0; i < k; i++) { const p = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; o.push(...p(i / k), ...p((i + 1) / k), 2.2); } } this.fill(this.mark, o); this.draw(); }
  look() { const { yaw, tilt } = this, a = Math.max(0.3, this.cv.clientWidth / Math.max(1, this.cv.clientHeight)), f = Math.tan(0.3), dist = this.size * (0.52 / f) * Math.max(1, 1.5 / a) / this.zoom, ct = Math.cos(tilt), st = Math.sin(tilt);
    const back = [Math.sin(yaw) * ct, st, Math.cos(yaw) * ct], right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [-Math.sin(yaw) * st, ct, -Math.cos(yaw) * st], tg = [this.at[0], this.stretch * 0.6, this.at[1]], eye = tg.map((v, i) => v + back[i] * dist); return { a, f, dist, back, right, up, eye }; }
  draw() { if (this.drone && this.drone.on) return; if (!this.asked) { this.asked = true; requestAnimationFrame(() => { this.asked = false; this.paint(); if (this.onDraw) this.onDraw(); }); } }
  paint() {
    if (!this.frame || (this.drone && this.drone.on)) return; const { gl, n, cv } = this, dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr); if (!w || !h) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const { a, f, dist, back, right, up, eye } = this.look(), near = dist * 0.05, far = dist + this.size * 2, X = 1 / (f * a), Y = 1 / f, A = -(far + near) / (far - near), B = -2 * far * near / (far - near), dot = u => -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]);
    const cam = new Float32Array(16); for (let i = 0; i < 3; i++) { cam[i * 4] = right[i] * X; cam[i * 4 + 1] = up[i] * Y; cam[i * 4 + 2] = back[i] * A; cam[i * 4 + 3] = -back[i]; } cam[12] = dot(right) * X; cam[13] = dot(up) * Y; cam[14] = dot(back) * A + B; cam[15] = -dot(back);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); this.tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    const use = q => { gl.useProgram(q.p); const u = q.u; gl.uniformMatrix4fv(u.cam, false, cam); gl.uniform1i(u.n, n); gl.uniform1f(u.size, this.size); gl.uniform1f(u.up, this.stretch); gl.uniform1i(u.H, 0); return u; };
    let u = use(this.land); gl.uniform1i(u.G, 1); gl.uniform1i(u.D, 2); gl.uniform1i(u.R, 3); gl.uniform1i(u.mode, this.mode); gl.uniform3fv(u.sun, this.sun); gl.uniform1f(u.temp, this.frame.temp); gl.uniform1f(u.lapse, Mountain.constants.lapse); gl.uniform1f(u.high, this.top[this.mode] || 1);
    gl.bindVertexArray(this.mesh); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    use(this.side); gl.drawArrays(gl.TRIANGLES, 0, 24);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const [l, ink] of [[this.water, this.mode === 4 ? [0.45, 0.72, 1] : [0.27, 0.50, 0.72]], [this.mark, [1, 0.82, 0.35]]]) if (l.count) { u = use(this.stream); gl.uniform2f(u.px, w / dpr, h / dpr); gl.uniform3fv(u.ink, ink); gl.bindVertexArray(l.a); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, l.count); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  // The cell under a point of the canvas, or null
  pick(x, y) { if (!this.frame) return null; const { a, f, back, right, up, eye, dist } = this.look(), r = this.cv.getBoundingClientRect(), u = ((x - r.left) / r.width * 2 - 1) * f * a, v = (1 - (y - r.top) / r.height * 2) * f, d = [0, 1, 2].map(i => right[i] * u + up[i] * v - back[i]);
    for (let t = dist * 0.05, s = this.cell / 1000; t < dist + this.size * 2; t += s) { const p = eye.map((e, i) => e + d[i] * t), X = (p[0] / this.size + 0.5) * (this.n - 1), Y = (p[2] / this.size + 0.5) * (this.n - 1); if (X < 0 || Y < 0 || X > this.n - 1 || Y > this.n - 1) continue; if (p[1] <= this.surf[Math.round(Y) * this.n + Math.round(X)] * this.stretch) return [Math.round(X), Math.round(Y)]; } return null; }
  zoomBy(k) { this.zoom = Math.max(0.6, Math.min(12, this.zoom * k)); this.draw(); }
  slide(dx, dy) { const { dist, f } = this.look(), k = 2 * dist * f / this.cv.clientHeight, s = this.size / 2, c = Math.cos(this.yaw), q = Math.sin(this.yaw), e = dy * k / Math.max(0.3, Math.sin(this.tilt)); this.at[0] = Math.max(-s, Math.min(s, this.at[0] - dx * k * c - e * q)); this.at[1] = Math.max(-s, Math.min(s, this.at[1] + dx * k * q - e * c)); this.draw(); }
  turn(dx, dy) { this.yaw -= dx * 0.007; this.tilt = Math.max(0.12, Math.min(1.5, this.tilt + dy * 0.006)); this.draw(); }
  hands() { const cv = this.cv, at = new Map(), flying = () => this.drone && this.drone.on; let moved = 0, two = null;
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => { if (flying()) return; cv.setPointerCapture(e.pointerId); at.set(e.pointerId, [e.clientX, e.clientY]); if (at.size === 1) moved = 0; two = null; });
    cv.addEventListener('pointermove', e => { const p = at.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; at.set(e.pointerId, [e.clientX, e.clientY]);
      if (at.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved < 5) return; if (e.buttons & 2 || e.shiftKey) this.slide(dx, dy); else this.turn(dx, dy); }
      else { moved = 99; const [a, b] = [...at.values()], now = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]; if (two) { this.slide(now[0] - two[0], now[1] - two[1]); if (two[2] > 0) this.zoomBy(now[2] / two[2]); } two = now; } });
    const up = e => { if (!at.delete(e.pointerId)) return; two = null; if (e.type === 'pointerup' && !at.size && moved < 5 && this.onpick) { const c = this.pick(e.clientX, e.clientY); if (c) this.onpick(c); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); if (!flying()) this.zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); }, { passive: false });
    cv.addEventListener('keydown', e => { if (flying()) return; const k = { ArrowLeft: () => this.turn(15, 0), ArrowRight: () => this.turn(-15, 0), ArrowUp: () => this.turn(0, 12), ArrowDown: () => this.turn(0, -12), '+': () => this.zoomBy(1.2), '=': () => this.zoomBy(1.2), '-': () => this.zoomBy(1 / 1.2) }[e.key]; if (k) { e.preventDefault(); k(); } });
  }
}
