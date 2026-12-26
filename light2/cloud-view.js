/* Draws a cloud by following random light paths on the graphics card, from the eye backward, and averaging. Needs light-engine.js and cloud-light.js. */
"use strict";
function makeCloudView(canvas) {
  const E = LightEngine, C = CloudLight, gl = canvas.getContext("webgl2", { antialias: false, alpha: false }); if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  const head = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArray;\n";
  const camera = `uniform vec3 eye, right, up, ahead; uniform vec2 span, pixels; vec3 look(vec2 at){ vec2 p=(at/pixels*2.-1.)*span; return normalize(ahead+p.x*right+p.y*up); }\n`;
  // Sunlight's way into the cloud: for every cube, the scaled depth between it and the Sun
  const DEPTH = head + C.GLSL + `uniform float layer; out vec4 o; void main(){ vec3 cube=clSize/clCells, p=clLow+vec3(gl_FragCoord.xy,layer+.5)*cube; float st=cube.x*.7, s=0., end=clEnter(p,clSun).y; for(float t=st*.5;t<end;t+=st) s+=clDensity(p+clSun*t); o=vec4(s*st); }`;
  const TRACE = head + C.GLSL + camera + `
uniform sampler2D s0, s1, s2, s3; uniform int steps, frame; uniform bool fresh; uniform float limit; uniform vec3 groundSky; uniform vec4 near;   // near: middle of the cloud and how far counts as close by
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy); vec4 a=vec4(0.), b=vec4(0.), sum=vec4(0.), more=vec4(0.); if(!fresh){ a=texelFetch(s0,at,0); b=texelFetch(s1,at,0); sum=texelFetch(s2,at,0); more=texelFetch(s3,at,0); }
  clS=uvec4(uint(at.x),uint(at.y),uint(frame),7u); clU();
  vec3 p=a.xyz, v=b.xyz, mid=look(gl_FragCoord.xy); float kind=a.w, w=b.w;       // kind: 0 start again, 1 has met nothing yet, 2 first met the cloud, 3 first met the ground
  vec3 cur=more.yzw, T1=clDir(4,mid), A1=clDir(3,mid), T2=clDir(2,mid), A2=clDir(1,mid);
  int todo=sum.w>limit||(sum.w>48.&&more.x>=sum.w)?0:steps;       // settled pixels rest, so the busy ones go faster
  for(int n=0;n<todo;n++){
    if(kind==0.){ vec2 j=vec2(clU(),clU())+vec2(clU(),clU())-1.; p=eye; v=look(gl_FragCoord.xy+j*.7); w=1.; kind=1.; cur=vec3(0.); }
    int hit=clStep(p,v);
    if(hit==0) continue;
    if(hit==1){
      float d=clToSun(p), c=dot(v,clSun), e=exp(-d); vec3 L=clSunlight(c,p.y)*e;
      if(kind==1.){ float ang=acos(clamp(c,-1.,1.)); if(ang<.5){ float t=0., q=clEnter(eye,v).x; vec3 g=eye+v*max(q,0.), h=(p-g)/12.; for(int i=0;i<12;i++) t+=clDensity(g+h*(float(i)+.5)); L+=clPeakLight(ang,(t*length(h)+d)/(1.-clShare),p.y)*e; } cur+=A1; kind=2.; }
      cur+=(kind==2.?T1:T2)*L*w; v=clTurnBy(v,textureLod(clTurn,vec2(clU(),.5),0.).r,6.2831853*clU()); 
    } else if(hit==2){
      if(kind==1.) { more.x+=1.; } else cur+=(kind==2.?T1:T2)*w*clDir(0,v); sum+=vec4(cur,1.); kind=0.;
    } else {
      if(kind==1.){ kind=3.; cur+=A2; if(T2.r+T2.g+T2.b<=0.){ sum+=vec4(cur,1.); kind=0.; continue; } }
      else if(!clFlat&&length(p-near.xyz)>near.w){ cur+=(kind==2.?T1:T2)*w*clDir(0,v); sum+=vec4(cur,1.); kind=0.; continue; }
      cur+=(kind==2.?T1:T2)*w*clAlbedo/3.14159265*clGroundSun*exp(-clToSun(p)); 
      if(clExt<=0.||(!clFlat&&length(p-near.xyz)>near.w)){ cur+=(kind==2.?T1:T2)*w*clAlbedo/3.14159265*groundSky; sum+=vec4(cur,1.); kind=0.; continue; }   // no cloud near: the whole sky's light on open ground is known
      if(clU()>clAlbedo){ sum+=vec4(cur,1.); kind=0.; continue; }   // the ground keeps the rest
      float z=sqrt(clU()), f=6.2831853*clU(), q=sqrt(1.-z*z); v=vec3(q*cos(f),z,q*sin(f)); p.y=.01;
    }
  }
  o0=vec4(p,kind); o1=vec4(v,w); o2=sum; o3=vec4(more.x,cur);
}`;
  const SHOW = head + C.GLSL + E.GLSL + camera + `
uniform sampler2D s2, s3; uniform float gain, engineScale, sunR, sunL; uniform bool smooth_; uniform vec2 size; out vec4 color; uniform bool raw;
vec3 screen(vec3 c){ return mix(12.92*c,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c)); }
void main(){
  vec2 f=gl_FragCoord.xy/size*pixels; ivec2 at=ivec2(f), top=ivec2(pixels)-1; vec4 s=texelFetch(s2,at,0); float clear=texelFetch(s3,at,0).x;
  if(smooth_){ float k0=s.w<4.?.06:s.w<16.?.2:s.w<50.?.6:s.w<120.?1.2:2.2; int r=k0<.3?3:k0<1.?2:1; s=vec4(0.); clear=0.;       // few paths yet: borrow more from the pixels around
    for(int j=-r;j<=r;j++) for(int i=-r;i<=r;i++){ ivec2 q=clamp(at+ivec2(i,j),ivec2(0),top); vec2 z=vec2(at+ivec2(i,j))+.5-f; vec2 e=max(vec2(0.),1.-abs(z)/(float(r)+.5)); float k=exp(-dot(z,z)*k0)*e.x*e.y; vec4 u=texelFetch(s2,q,0), m=texelFetch(s3,q,0); if(u.w<=0.) u=vec4(m.yzw,.3); k*=min(1.,8./u.w); s+=k*u; clear+=k*m.x; } }
  vec3 c=s.rgb/max(s.w,1e-6); clear/=max(s.w,1e-6);
  vec3 d=look(f); float ang=2.*asin(min(1.,length(d-clSun)*.5)); mat4 T; vec2 az=normalize(clSun.xz+vec2(1e-6,0.)); mat4 L=leSkyAt(d,az,ang,T);
  c+=clear*leLinearRGB(leXYZ(L))*engineScale;
  float edge=max(length(vec2(dFdx(ang),dFdy(ang))),1e-5), disc=clamp((sunR-ang)/edge+.5,0.,1.);
  if(disc>0.&&d.y>-leDip){ vec2 e=clEnter(eye,d); float t=0.; if(e.y>max(e.x,0.)){ float l0=max(e.x,0.), h=(e.y-l0)/64.; for(int i=0;i<64;i++) t+=clDensity(eye+d*(l0+h*(float(i)+.5)))*h; } c+=disc*leLinearRGB(leXYZ(T))*engineScale*sunL*exp(-t/(1.-clShare)); }
  if(raw){ color=vec4(c,1.); return; }
  c*=gain*vec3(${C.DAYLIGHT}); float Y=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,vec3(max(Y,0.)),.2*Y/(Y+3.)); float m=min(c.r,min(c.g,c.b)); if(m<0.) c=Y+(c-Y)*(Y/(Y-m));
  c=screen(1.-exp(-c)); float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); color=vec4(c+(n-.5)/255.,1.);
}`;
  const VS = "#version 300 es\nvoid main(){ gl_Position=vec4(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.,0.,1.); }", FLOATS = ["clWater", "clDepth", "clMax"], UNIT = { clWater: 0, clDepth: 1, clMax: 2, clTurn: 3, clNear: 4, clPeak: 5, clSky: 6, s0: 7, s1: 8, s2: 9, s3: 10, leSky: 11, lePhase: 12 };
  const shader = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); return o; };
  function program(fs) { const P = gl.createProgram(); gl.attachShader(P, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(P, shader(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(P)); const U = {}, n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(P, i).name; U[k] = gl.getUniformLocation(P, k); } gl.useProgram(P); for (const k in UNIT) if (U[k]) gl.uniform1i(U[k], UNIT[k]); return { P, U }; }
  let depthP, traceP, showP, tex, state, frames, side = 0, W = 0, H = 0;
  function build() { depthP = program(DEPTH); traceP = program(TRACE); showP = program(SHOW); gl.bindVertexArray(gl.createVertexArray()); tex = {}; for (const k in UNIT) if (!/^s\d/.test(k)) tex[k] = gl.createTexture(); state = null; W = H = 0; }
  build();
  const wrap = (t, f) => { for (const a of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(t, a, f); for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(t, a, gl.CLAMP_TO_EDGE); };
  const put3 = (k, t, fmt, w, h, d, ext, type, data, f) => { gl.activeTexture(gl.TEXTURE0 + UNIT[k]); gl.bindTexture(t, tex[k]); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(t, 0, fmt, w, h, d, 0, ext, type, data); wrap(t, f); };
  const put2 = (k, fmt, w, h, ext, data, f) => { gl.activeTexture(gl.TEXTURE0 + UNIT[k]); gl.bindTexture(gl.TEXTURE_2D, tex[k]); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, ext, gl.FLOAT, data); wrap(gl.TEXTURE_2D, f); };
  function resize(w, h) {
    if (state) for (const s of state) { s.t.forEach(t => gl.deleteTexture(t)); gl.deleteFramebuffer(s.f); } W = w; H = h; frames = 0;
    state = [0, 1].map(() => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const t = [0, 1, 2, 3].map(i => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + 15); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); wrap(gl.TEXTURE_2D, gl.NEAREST); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0); return x; }); gl.drawBuffers([0, 1, 2, 3].map(i => gl.COLOR_ATTACHMENT0 + i)); return { f, t }; });
  }
  let field = null, drops = null, light = null, sun = [1, 0, 0], thick = 1, stale = true, frameNo = 0;
  const common = U => {
    const f = field, n = [f.nx, f.ny, f.nz], k = 1 / light.white; gl.uniform3f(U.clLow, f.x0, f.y0, f.z0); gl.uniform3fv(U.clSize, n.map(v => v * f.d)); gl.uniform3fv(U.clCells, n); gl.uniform3fv(U.clBlocks, field.blocks.n); gl.uniform2f(U.clRange, light.low, light.high);
    gl.uniform1f(U.clExt, C.extinction(f.flat ? f.max : f.unit * 255, drops) * (1 - drops.f) * thick); gl.uniform1f(U.clShare, drops.f); gl.uniform1i(U.clFlat, f.flat ? 1 : 0); gl.uniform3fv(U.clSun, sun); gl.uniform3fv(U.clGroundSun, light.ground.sun.map(v => v * k)); gl.uniform1f(U.clAlbedo, light.albedo);
  };
  const eyeOf = (U, cam) => { const b = view.basis(cam); gl.uniform3fv(U.eye, cam.eye); gl.uniform3fv(U.right, b.right); gl.uniform3fv(U.up, b.up); gl.uniform3fv(U.ahead, b.ahead); gl.uniform2fv(U.span, b.span); gl.uniform2f(U.pixels, W, H); };
  function depths() {
    const { nx, ny, nz } = field, o = depthP; stale = false; if (field.flat) return; gl.useProgram(o.P); common(o.U); const f = gl.createFramebuffer(); put3("clDepth", gl.TEXTURE_3D, gl.R16F, nx, ny, nz, gl.RED, gl.HALF_FLOAT, null, gl.LINEAR); gl.bindTexture(gl.TEXTURE_3D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, nx, ny);
    for (let k = 0; k < nz; k++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex.clDepth, 0, k); gl.uniform1f(o.U.layer, k); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.deleteFramebuffer(f); gl.activeTexture(gl.TEXTURE0 + UNIT.clDepth); gl.bindTexture(gl.TEXTURE_3D, tex.clDepth);
  }
  const view = {
    gl, lost: false, get frames() { return frames; }, get ready() { return !!(field && drops && light); }, get light() { return light; }, get pixels() { return [W, H]; },
    restart() { frames = 0; },
    setField(f) { field = f; f.blocks = f.blocks || C.blocks(f); const b = f.blocks; stale = true; frames = 0; if (view.lost) return; put3("clWater", gl.TEXTURE_3D, gl.R8, f.nx, f.ny, f.nz, gl.RED, gl.UNSIGNED_BYTE, f.water, gl.LINEAR); put3("clMax", gl.TEXTURE_3D, gl.R8, ...b.n, gl.RED, gl.UNSIGNED_BYTE, b.data, gl.NEAREST); },
    setDrops(d) { drops = d; stale = true; frames = 0; if (!view.lost) put2("clTurn", gl.R32F, d.turns.length, 1, gl.RED, d.turns, gl.NEAREST); },
    setThick(v) { if (v !== thick) { thick = v; stale = true; frames = 0; } },
    /* l: what lighting() gave, plus phase (the sky engine's haze pattern) and albedo. s: direction to the Sun. */
    setLight(l, s) {
      if (!l.phase && light) l.phase = light.phase; light = l; sun = s; stale = true; frames = 0; if (view.lost) return; const k = 1 / l.white, four = a => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * k; return o; };
      put2("clNear", gl.RGBA16F, C.NA, C.HL, gl.RGBA, four(l.near), gl.LINEAR); put3("clPeak", gl.TEXTURE_2D_ARRAY, gl.RGBA16F, C.SMALL, C.SPREAD, C.HL, gl.RGBA, gl.FLOAT, four(l.peak), gl.LINEAR);
      const t = l.sky.slice(), q = C.SKY.W * C.SKY.H * 4; for (const i of [0, 1, 3]) for (let j = i * q; j < (i + 1) * q; j++) t[j] *= k; put3("clSky", gl.TEXTURE_2D_ARRAY, gl.RGBA16F, C.SKY.W, C.SKY.H, 5, gl.RGBA, gl.FLOAT, t, gl.LINEAR);
      const d = Float32Array.from(l.cam.data), n = E.MAP.W * E.MAP.H * 4 * 12; let top = 1e-30; for (let i = 0; i < n; i++) if (d[i] > top) top = d[i]; l.mapScale = 100 / top; for (let i = 0; i < n; i++) d[i] *= l.mapScale;
      put3("leSky", gl.TEXTURE_2D_ARRAY, gl.RGBA16F, E.MAP.W, E.MAP.H, E.MAP.LAYERS, gl.RGBA, gl.FLOAT, d, gl.LINEAR); put3("lePhase", gl.TEXTURE_2D_ARRAY, gl.RGBA16F, E.PHASE_SIZE, E.SPREAD, 4, gl.RGBA, gl.FLOAT, l.phase, gl.LINEAR);
    },
    /* cam: { eye, yaw, pitch, fov (radians, across the wider side) } */
    basis(cam) { const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), t = Math.tan(cam.fov / 2), m = Math.max(canvas.width, canvas.height) || 1; return { ahead: [cy * cp, sp, sy * cp], right: [-sy, 0, cy], up: [-cy * sp, cp, -sy * sp], span: [t * canvas.width / m, t * canvas.height / m] }; },
    /* Moves every pixel's path on by `steps`. w, h: how many pixels to follow. */
    trace(cam, steps, w, h, limit = 1e9) {
      if (view.lost || !view.ready) return; if (w !== W || h !== H) resize(w, h); if (stale) depths(); const o = traceP, U = o.U; gl.useProgram(o.P); common(U); eyeOf(U, cam); const from = state[side], to = state[1 - side]; from.t.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + UNIT.s0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
      const f = field, big = Math.max(f.nx, f.ny, f.nz) * f.d; gl.uniform4f(U.near, f.x0 + f.nx * f.d / 2, f.y0, f.z0 + f.nz * f.d / 2, 4 * big + 2 * f.y0); gl.uniform1i(U.steps, steps); gl.uniform3fv(U.groundSky, light.ground.sky.map(v => v / light.white)); gl.uniform1f(U.limit, limit); gl.uniform1i(U.frame, ++frameNo); gl.uniform1i(U.fresh, frames ? 0 : 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, W, H); gl.drawArrays(gl.TRIANGLES, 0, 3); side = 1 - side; frames++;
    },
    show(cam, gain, smooth = false, target = null) {
      if (view.lost || !view.ready || !state) return; const o = showP, U = o.U, k = 1 / (light.white * light.mapScale), N4 = a => Float32Array.from(a); gl.useProgram(o.P); common(U); eyeOf(U, cam); state[side].t.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + UNIT.s0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
      gl.uniform1f(U.gain, gain); gl.uniform1f(U.engineScale, k); gl.uniform1f(U.leDip, light.cam.dip); gl.uniform1f(U.sunR, light.cam.sunRadius); gl.uniform1f(U.sunL, light.mapScale / (Math.PI * light.cam.sunRadius ** 2)); gl.uniform1i(U.smooth_, smooth ? 1 : 0); gl.uniform1i(U.raw, target ? 1 : 0); ["leWX", "leWY", "leWZ"].forEach((n, i) => gl.uniformMatrix4fv(U[n], false, N4(E.WEIGHTS[i])));
      const w = target ? W : canvas.width, h = target ? H : canvas.height; gl.uniform2f(U.size, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    /* Brightness of every followed pixel in units of a white sheet in the Sun (light.white), four numbers each, bottom row first. For tests. */
    read(cam) { const t = gl.createTexture(), f = gl.createFramebuffer(), o = new Float32Array(W * H * 4); gl.activeTexture(gl.TEXTURE0 + 15); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); view.show(cam, 1, false, f); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, o); gl.deleteFramebuffer(f); gl.deleteTexture(t); return o; },
    /* Finished paths a pixel where the going is slowest: the mean over the lowest quarter of a coarse grid, leaving out clear sky. */
    samples() { if (!state || !frames) return 0; gl.bindFramebuffer(gl.FRAMEBUFFER, state[side].f); const a = new Float32Array(4), b = new Float32Array(4), n = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) { const x = W * (i + .5) / 12 | 0, y = H * (j + .5) / 8 | 0; gl.readBuffer(gl.COLOR_ATTACHMENT2); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.FLOAT, a); gl.readBuffer(gl.COLOR_ATTACHMENT3); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.FLOAT, b); if (a[3] === 0 || b[0] < a[3] * .5) n.push(a[3]); } if (!n.length) return 1e3; n.sort((p, q) => p - q); const m = Math.ceil(n.length / 4); return n.slice(0, m).reduce((p, q) => p + q, 0) / m; }
  };
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); view.lost = true; });
  canvas.addEventListener("webglcontextrestored", () => { view.lost = false; if (!gl.getExtension("EXT_color_buffer_float")) return; build(); if (field) view.setField(field); if (drops) view.setDrops(drops); if (light) view.setLight(light, sun); if (view.onrestore) view.onrestore(); });
  return view;
}
