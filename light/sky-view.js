/* Draws the sky map from the light engine, with rain and the Sun's disc, in WebGL 2. */
"use strict";
function makeSkyView(canvas) {
  const E = LightEngine, gl = canvas.getContext("webgl2", { antialias: false, alpha: false }); if (!gl) return null;
  const fs = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 p; out vec4 color;
uniform vec3 right, up, ahead, sun; uniform float sunR, sunL, rainTau, gain; uniform mat4 direct, skyE;
${E.GLSL}
vec3 screen(vec3 c){ return mix(12.92*c, 1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055, step(.0031308,c)); }
void main(){
  vec3 d=normalize(ahead+p.x*right+p.y*up); float ang=2.*asin(min(1.,length(d-sun)*.5)); vec2 az=normalize(sun.xz); mat4 T, L=leSkyAt(d,az,ang,T);
  float edge=max(length(vec2(dFdx(ang),dFdy(ang))),1e-5);
  if(d.y>-leDip) L+=T*(sunL*clamp((sunR-ang)/edge+.5,0.,1.));
  if(rainTau>0.&&d.y>-leDip){ float t=rainTau*smoothstep(0.,.35,-dot(d.xz,az)), k=exp(-t);   // the shower stands on the side away from the Sun
    mat4 P=leRainAt(ang); float one=(1.-k*k)*.5/(4.*LE_PI); for(int i=0;i<4;i++) L[i]=L[i]*k+P[i]*direct[i]*one+skyE[i]*(1.-k)/LE_PI; }
  vec3 c=leXYZ(L)*gain; float Y=c.y; c=leLinearRGB(c); c=mix(c,vec3(max(Y,0.)),.2*Y/(Y+3.)); float m=min(c.r,min(c.g,c.b)); if(m<0.) c=Y+(c-Y)*(Y/(Y-m));
  c=screen(1.-exp(-c)); float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); color=vec4(c+(n-.5)/255.,1.);
}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  let P, U, tex, ready;
  function build() {
    P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, "#version 300 es\nuniform vec2 span; out vec2 p; void main(){ vec2 v=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); p=v*span; gl_Position=vec4(v,0.,1.); }")); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
    gl.useProgram(P); U = {}; for (let i = 0; i < gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(P, i).name; U[n] = gl.getUniformLocation(P, n); }
    gl.bindVertexArray(gl.createVertexArray()); tex = [0, 1, 2].map(() => gl.createTexture()); ready = [false, false, false]; ["leSky", "lePhase", "leRain"].forEach((n, i) => gl.uniform1i(U[n], i));
  }
  build();
  const put = (unit, w, h, layers, data) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex[unit]); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA16F, w, h, layers, 0, gl.RGBA, gl.FLOAT, data); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, a, b); ready[unit] = true; };
  let map = null, scale = 1, keep = {};
  const view = {
    gl, lost: false, get map() { return map; },
    set(msg) {
      keep = { map: msg.map, phase: msg.phase || keep.phase, rain: msg.rain || keep.rain }; map = msg.map; if (view.lost) return;
      // 16-bit textures lose faint twilight, so the light layers are stored scaled up; the through layers are not
      const d = Float32Array.from(map.data), n = E.MAP.W * E.MAP.H * 4 * 12; let top = 1e-30; for (let i = 0; i < n; i++) if (d[i] > top) top = d[i]; scale = 100 / top; for (let i = 0; i < n; i++) d[i] *= scale;
      put(0, E.MAP.W, E.MAP.H, E.MAP.LAYERS, d); if (msg.phase) put(1, E.PHASE_SIZE, E.SPREAD, 4, msg.phase); if (msg.rain) put(2, E.RAIN, 1, 4, msg.rain);
    },
    /* cam: { yaw, pitch, fov (radians, across the wider side) }. exposure: display units per cd/m². */
    basis(cam) { const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), t = Math.tan(cam.fov / 2), m = Math.max(canvas.width, canvas.height) || 1; return { ahead: [cy * cp, sp, sy * cp], right: [-sy, 0, cy], up: [-cy * sp, cp, -sy * sp], span: [t * canvas.width / m, t * canvas.height / m] }; },
    draw(cam, sun, rainTau, exposure) {
      if (view.lost || !map || !ready[1] || (rainTau > 0 && !ready[2])) return;
      const b = view.basis(cam), N4 = a => Float32Array.from(a); gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2fv(U.span, b.span); gl.uniform3fv(U.right, b.right); gl.uniform3fv(U.up, b.up); gl.uniform3fv(U.ahead, b.ahead); gl.uniform3fv(U.sun, sun);
      gl.uniform1f(U.sunR, map.sunRadius); gl.uniform1f(U.sunL, Math.min(6e4, 1 / (Math.PI * map.sunRadius ** 2)) * scale); gl.uniform1f(U.rainTau, rainTau); gl.uniform1f(U.leDip, map.dip);
      gl.uniformMatrix4fv(U.direct, false, N4(map.direct.map(v => v * scale))); gl.uniformMatrix4fv(U.skyE, false, N4(map.sky.map(v => v * scale)));
      gl.uniform1f(U.gain, exposure * E.LUMENS * map.sunlight / scale); ["leWX", "leWY", "leWZ"].forEach((n, k) => gl.uniformMatrix4fv(U[n], false, N4(E.WEIGHTS[k])));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); view.lost = true; });
  canvas.addEventListener("webglcontextrestored", () => { view.lost = false; build(); if (keep.map) view.set(keep); if (view.onrestore) view.onrestore(); });
  return view;
}
