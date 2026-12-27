/* Draws a scene of triangles, lines and points, turned by a camera.
   With WebGL when the browser has it; otherwise the same scene is filled in pixel by pixel
   in plain JavaScript, with the same colors, on a smaller picture.

   An item is one of
     { mesh: true, pos, nrm, val, idx, count }   val is the wave height, which sets the color
     { lines: true, pos, count, color }          pairs of points
     { dots: true, pos, count, color, size }
     { sheet: true, pos, count, color }          triangles in one see-through color (WebGL only)
     { shell: true, pos, nrm, idx, count }       a wall you can see through (WebGL only)
     { custom: f }                               draws itself: f(gl, matrix, camera), see card.js
     { volume: true, data, n, at, h, plane, side, gain }   a wave in space, as glowing fog (WebGL 2 only): see below
   pos and nrm hold x, y, z for each point. count is how many indices (or points) to draw. */
(function (root) {
  'use strict';
  // The gold and blue of wave.js. Its still water is as dark as this backdrop, so a still surface is lighter here, or its shape would not show.
  const BACK = [22, 27, 44], FLAT = [50, 57, 78], CREST = [250, 200, 80], TROUGH = [50, 150, 255];
  const NEAR = 0.05, K = 1 / Math.tan(16 * Math.PI / 180);   // a 32 degree lens

  // The camera looks at the origin, or at cam.pan when the view was moved, from yaw and pitch. `ext` is half the width and height that must fit.
  function camera(cam, ext, aspect) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const dist = (Math.max(ext[0] / aspect, ext[1]) * K + (ext[2] || 0)) / cam.zoom;
    const e = [cp * cy, cp * sy, sp], r = [-sy, cy, 0], u = [-sp * cy, -sp * sy, cp];
    const l = [0, 1, 2].map(i => -0.45 * r[i] + 0.55 * u[i] + 0.7 * e[i]), len = Math.hypot(...l);
    return { e, r, u, at: e.map((v, i) => v * dist + (cam.pan ? cam.pan[i] : 0)), dist, K, aspect, light: l.map(x => x / len), far: dist + 12 };
  }
  // The same kind of camera anywhere in space, looking along yaw and pitch: for the drone.
  function eyeAt(at, yaw, pitch, zoom, aspect) {
    const c = camera({ yaw: yaw + Math.PI, pitch: -pitch, zoom: 1 }, [1, 1, 0], aspect); return { ...c, at: [...at], K: zoom, far: Math.hypot(...at) + 12 };
  }
  // The ray through a point of the picture; x and y run from -1 to 1, y upwards.
  function ray(c, x, y) {
    const d = [0, 1, 2].map(i => x * c.aspect / c.K * c.r[i] + y / c.K * c.u[i] - c.e[i]), len = Math.hypot(...d);
    return { from: c.at, dir: d.map(v => v / len) };
  }
  function colour(v) {
    v = Math.max(-1, Math.min(1, v));
    const p = Math.abs(v) ** 0.75, to = v >= 0 ? CREST : TROUGH;
    return [0, 1, 2].map(i => FLAT[i] + (to[i] - FLAT[i]) * p);
  }

  function glRenderer(canvas) {
    const opt = { antialias: true, alpha: false, powerPreference: 'high-performance' };
    const gl = canvas.getContext('webgl2', opt) || canvas.getContext('webgl', opt);
    if (!gl) return null;
    const wide = gl instanceof (root.WebGL2RenderingContext || Object) || gl.getExtension('OES_element_index_uint');
    if (!wide) return null;
    const vec = a => 'vec3(' + a.map(v => (v / 255).toFixed(4)).join() + ')';
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
      ['p', 'n', 'v'].forEach((a, i) => gl.bindAttribLocation(p, i, a));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      const at = {}; ['M', 'L', 'E', 'gain', 'lit', 'c', 'size', 'glass', 'at', 'R', 'U', 'lo', 'hi', 'plane', 'side', 'tex', 'thick', 'fine'].forEach(u => { at[u] = gl.getUniformLocation(p, u); });
      return { p, at };
    };
    const mesh = program(
      'attribute vec3 p,n;attribute float v;uniform mat4 M;varying vec3 N;varying float V;void main(){N=n;V=v;gl_Position=M*vec4(p,1.);}',
      `precision mediump float;varying vec3 N;varying float V;uniform vec3 L,E;uniform float gain,lit,glass;
      void main(){float v=clamp(V*gain,-1.,1.);vec3 c=mix(${vec(FLAT)},v>=0.?${vec(CREST)}:${vec(TROUGH)},pow(abs(v),.75));
      if(lit>.5){vec3 n=normalize(N);if(dot(n,E)<0.)n=-n;float d=max(0.,dot(n,L));c=c*(.5+.62*d)+.07*pow(d,24.);}
      gl_FragColor=vec4(c,glass>.5?mix(.45,.96,min(1.,abs(v)*2.)):1.);}`);
    const flat = program(
      'attribute vec3 p;uniform mat4 M;uniform float size;void main(){gl_Position=M*vec4(p,1.);gl_PointSize=size;}',
      'precision mediump float;uniform vec4 c;void main(){gl_FragColor=c;}');
    const shell = program(
      'attribute vec3 p,n;uniform mat4 M;varying vec3 N,P;void main(){N=n;P=p;gl_Position=M*vec4(p,1.);}',
      'precision mediump float;varying vec3 N,P;uniform vec3 at;void main(){float a=1.-abs(dot(normalize(N),normalize(at-P)));gl_FragColor=vec4(.62,.7,.86,.05+.38*a*a*a);}');
    if (!mesh || !flat || !shell) return null;
    // The fog. For each point of a small picture, walk along the line of sight through the box and add up color, thicker where the wave is
    // stronger. A plane cuts the box in two: `side` 1 draws the part behind it, -1 the part in front, so that the plane itself fits between.
    const deep = gl instanceof (root.WebGL2RenderingContext || Function) ? program(
      `#version 300 es
      in vec3 p;out vec2 q;void main(){q=p.xy;gl_Position=vec4(p.xy,0.,1.);}`,
      `#version 300 es
      precision highp float;precision highp sampler3D;in vec2 q;out vec4 o;uniform sampler3D tex;uniform vec3 at,E,R,U,lo,hi;uniform vec4 plane;uniform float side,gain,thick,fine;
      void main(){vec3 d=q.x*R+q.y*U-E,a=(lo-at)/d,b=(hi-at)/d,m=min(a,b),x=max(a,b);float t0=max(.02,max(m.x,max(m.y,m.z))),t1=min(x.x,min(x.y,x.z));
      float s0=dot(plane.xyz,at)-plane.w,sd=dot(plane.xyz,d),tc=-s0/(abs(sd)<1e-6?1e-6:sd);
      if(side>0.){if(tc<=0.)discard;t0=max(t0,tc);}else if(side<0.&&tc>0.)t1=min(t1,tc);
      if(t1<=t0)discard;float len=length(d),n=clamp(ceil((t1-t0)*len*fine),2.,2.*fine),dt=(t1-t0)/n,j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec3 c=vec3(0.);float A=0.;
      for(float i=0.;i<n;i++){vec3 w=(at+d*(t0+(i+j)*dt)-lo)/(hi-lo);float v=(texture(tex,w).r*255.-128.)/127.*gain;float s=min(1.,abs(v));s=max(0.,s-.05);
      float k=1.-exp(-thick*s*s*dt*len);c+=(1.-A)*k*(v>0.?${vec(CREST)}:${vec(TROUGH)});A+=(1.-A)*k;if(A>.98)break;}o=vec4(c,A);}`) : null;
    const paste = deep && program('attribute vec3 p;varying vec2 q;void main(){q=p.xy*.5+.5;gl_Position=vec4(p.xy,0.,1.);}', 'precision mediump float;varying vec2 q;uniform sampler2D tex;void main(){gl_FragColor=texture2D(tex,q);}');
    const full = deep && gl.createBuffer(); if (deep) { gl.bindBuffer(gl.ARRAY_BUFFER, full); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), gl.STATIC_DRAW); }
    let small = null;
    function fog(it, c, w, h) {
      const f = Math.min(1, 560 / Math.max(w, h)), W = Math.round(w * f), H = Math.round(h * f); let box = it.tex ? { id: it.tex, turn: it.turn } : store.get(it.data); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      if (!small) small = { tex: gl.createTexture(), frame: gl.createFramebuffer() }; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, small.tex);
      if (small.W !== W || small.H !== H) { small.W = W; small.H = H; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, small.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small.tex, 0); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.frame); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(deep.p);
      if (!box) { for (const o of boxes) gl.deleteTexture(o.id); boxes.length = 0; store.set(it.data, box = { id: gl.createTexture(), turn: -1 }); boxes.push(box); gl.bindTexture(gl.TEXTURE_3D, box.id); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, ...it.n, 0, gl.RED, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v); }
      gl.bindTexture(gl.TEXTURE_3D, box.id); if (box.turn !== it.turn) { box.turn = it.turn; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, ...it.n, gl.RED, gl.UNSIGNED_BYTE, it.data); }
      const a = deep.at; gl.uniform1i(a.tex, 0); gl.uniform3fv(a.at, c.at); gl.uniform3fv(a.E, c.e); gl.uniform3fv(a.R, c.r.map(v => v * c.aspect / c.K)); gl.uniform3fv(a.U, c.u.map(v => v / c.K)); gl.uniform3fv(a.lo, it.at); gl.uniform3fv(a.hi, it.at.map((v, d) => v + it.n[d] * it.h)); gl.uniform4fv(a.plane, it.plane); gl.uniform1f(a.side, it.side); gl.uniform1f(a.gain, it.gain); gl.uniform1f(a.thick, it.thick); gl.uniform1f(a.fine, it.fine || 36);
      gl.bindBuffer(gl.ARRAY_BUFFER, full); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(paste.p); gl.uniform1i(paste.at.tex, 0); gl.bindTexture(gl.TEXTURE_2D, small.tex); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.clearColor(...BACK.map(v => v / 255), 1);
    }
    const boxes = [];
    const store = new WeakMap();
    const send = (kept, key, target, data) => {
      const b = kept[key] || (kept[key] = { id: gl.createBuffer(), room: -1 });
      gl.bindBuffer(target, b.id);
      if (b.room < data.byteLength) { gl.bufferData(target, data, gl.DYNAMIC_DRAW); b.room = data.byteLength; } else gl.bufferSubData(target, 0, data);
    };
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(...BACK.map(v => v / 255), 1);
    return {
      name: 'WebGL', deep: !!deep, gl,
      draw(items, c, gain) {
        const w = canvas.width, h = canvas.height, { e, r, u, at, far } = c, K = c.K, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], dist = dot(e, at), z = (far + NEAR) / (far - NEAR), z2 = 2 * far * NEAR / (far - NEAR);
        gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const M = new Float32Array(16);
        for (let i = 0; i < 3; i++) { M[4 * i] = r[i] * K / c.aspect; M[4 * i + 1] = u[i] * K; M[4 * i + 2] = -e[i] * z; M[4 * i + 3] = -e[i]; }
        M[12] = -dot(r, at) * K / c.aspect; M[13] = -dot(u, at) * K; M[14] = dist * z - z2; M[15] = dist;
        for (const it of items) {
          if (it.custom) { gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); it.custom(gl, M, c); continue; }
          if (it.volume) { if (deep) fog(it, c, w, h); continue; }
          if (!it.count) continue;
          let kept = store.get(it); if (!kept) store.set(it, kept = {});
          const prog = it.mesh ? mesh : it.shell ? shell : flat;
          gl.useProgram(prog.p); gl.uniformMatrix4fv(prog.at.M, false, M);
          const points = it.idx ? it.pos.length : 3 * it.count;
          send(kept, 'pos', gl.ARRAY_BUFFER, it.pos.subarray(0, points)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
          if (it.shell) {
            send(kept, 'nrm', gl.ARRAY_BUFFER, it.nrm); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0); gl.disableVertexAttribArray(2); gl.uniform3fv(prog.at.at, at); gl.depthMask(false);
            if (kept.of !== it.idx) { send(kept, 'idx', gl.ELEMENT_ARRAY_BUFFER, it.idx); kept.of = it.idx; } else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kept.idx.id); gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_INT, 0); gl.depthMask(true);
          } else if (it.mesh) {
            send(kept, 'nrm', gl.ARRAY_BUFFER, it.nrm.subarray(0, points)); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
            send(kept, 'val', gl.ARRAY_BUFFER, it.val.subarray(0, points / 3)); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);
            gl.uniform3fv(prog.at.L, c.light); gl.uniform3fv(prog.at.E, e);
            gl.uniform1f(prog.at.gain, it.gain || gain); gl.uniform1f(prog.at.lit, it.unlit ? 0 : 1); gl.uniform1f(prog.at.glass, it.glass ? 1 : 0);
            if (it.idx) {
              if (kept.of !== it.idx) { send(kept, 'idx', gl.ELEMENT_ARRAY_BUFFER, it.idx); kept.of = it.idx; } else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kept.idx.id);
              gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_INT, 0);
            } else gl.drawArrays(gl.TRIANGLES, 0, it.count);
          } else {
            gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
            gl.uniform4fv(prog.at.c, it.color); gl.uniform1f(prog.at.size, (it.size || 1) * w / canvas.clientWidth);
            if (it.sheet) gl.depthMask(false); gl.drawArrays(it.sheet ? gl.TRIANGLES : it.lines ? gl.LINES : gl.POINTS, 0, it.count); gl.depthMask(true);
          }
        }
      }
    };
  }

  function plainRenderer(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let img = null, px, depth, S = new Float32Array(0);
    const ramp = new Float32Array(3 * 257);
    for (let i = 0; i <= 256; i++) ramp.set(colour(i / 128 - 1), 3 * i);
    const pack = (r, g, b) => (255 << 24) | ((b > 255 ? 255 : b) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r);
    return {
      name: 'plain canvas', small: true,
      draw(items, c, gain) {
        const w = canvas.width, h = canvas.height, { e, r, u, at, light } = c, K = c.K, dist = e[0] * at[0] + e[1] * at[1] + e[2] * at[2], ro = r[0] * at[0] + r[1] * at[1] + r[2] * at[2], uo = u[0] * at[0] + u[1] * at[1] + u[2] * at[2];
        if (!img || img.width !== w || img.height !== h) { img = ctx.createImageData(w, h); px = new Int32Array(img.data.buffer); depth = new Float32Array(w * h); }
        px.fill(pack(...BACK)); depth.fill(0);
        const kx = K / c.aspect * w / 2, ky = K * h / 2;
        for (const it of items) {
          if (!it.count || it.custom || it.shell || it.sheet || it.volume) continue;
          const n = it.idx ? it.pos.length / 3 : it.count, P = it.pos;
          if (S.length < 6 * n) S = new Float32Array(6 * n);
          // For each point: its place on the picture, 1 / distance, and its color.
          for (let i = 0; i < n; i++) {
            const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], o = 6 * i, q = dist - (e[0] * x + e[1] * y + e[2] * z), iz = q > NEAR ? 1 / q : 0;
            S[o] = w / 2 + (r[0] * x + r[1] * y + r[2] * z - ro) * kx * iz; S[o + 1] = h / 2 - (u[0] * x + u[1] * y + u[2] * z - uo) * ky * iz; S[o + 2] = iz;
            if (it.mesh) {
              const v = Math.max(-1, Math.min(1, it.val[i] * (it.gain || gain))), k = 3 * Math.round(128 * (v + 1));
              let a = 1, b = 0;
              if (!it.unlit) {
                const nx = it.nrm[3 * i], ny = it.nrm[3 * i + 1], nz = it.nrm[3 * i + 2], sg = nx * e[0] + ny * e[1] + nz * e[2] < 0 ? -1 : 1;
                const d = Math.max(0, sg * (nx * light[0] + ny * light[1] + nz * light[2]) / (Math.hypot(nx, ny, nz) || 1));
                a = 0.5 + 0.62 * d; b = 18 * d ** 24;
              }
              S[o + 3] = ramp[k] * a + b; S[o + 4] = ramp[k + 1] * a + b; S[o + 5] = ramp[k + 2] * a + b;
            }
          }
          if (it.mesh) for (let q = 0; q < it.count; q += 3) {
            const A = 6 * (it.idx ? it.idx[q] : q), B = 6 * (it.idx ? it.idx[q + 1] : q + 1), C = 6 * (it.idx ? it.idx[q + 2] : q + 2);
            if (!S[A + 2] || !S[B + 2] || !S[C + 2]) continue;
            const ax = S[A], ay = S[A + 1], bx = S[B] - ax, by = S[B + 1] - ay, cx = S[C] - ax, cy = S[C + 1] - ay, det = bx * cy - by * cx;
            if (Math.abs(det) < 1e-9) continue;
            const y0 = Math.max(0, Math.ceil(ay + Math.min(0, by, cy))), y1 = Math.min(h - 1, Math.floor(ay + Math.max(0, by, cy)));
            const x0 = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx))), x1 = Math.min(w - 1, Math.floor(ax + Math.max(0, bx, cx)));
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
              const dx = x - ax, dy = y - ay, s = (dx * cy - dy * cx) / det, t = (bx * dy - by * dx) / det;
              if (s < -1e-4 || t < -1e-4 || s + t > 1.0001) continue;
              const m = 1 - s - t, z = m * S[A + 2] + s * S[B + 2] + t * S[C + 2], i = y * w + x;
              if (z <= depth[i]) continue;
              depth[i] = z; px[i] = pack(m * S[A + 3] + s * S[B + 3] + t * S[C + 3], m * S[A + 4] + s * S[B + 4] + t * S[C + 4], m * S[A + 5] + s * S[B + 5] + t * S[C + 5]);
            }
          } else {
            const [cr, cg, cb, al] = it.color;
            const dot = (x, y, z) => {
              if (x < 0 || y < 0 || x >= w || y >= h) return;
              const i = (y | 0) * w + (x | 0); if (z <= depth[i]) return;
              const o = px[i], f = 1 - al;
              px[i] = pack((o & 255) * f + 255 * cr * al, (o >> 8 & 255) * f + 255 * cg * al, (o >> 16 & 255) * f + 255 * cb * al);
            };
            if (it.dots) { const big = it.size > 3 ? 1 : 0; for (let i = 0; i < n; i++) for (let a = -big; a <= big; a++) for (let b = -big; b <= big; b++) if (S[6 * i + 2]) dot(S[6 * i] + a, S[6 * i + 1] + b, S[6 * i + 2]); }
            else for (let i = 0; i + 1 < n; i += 2) {
              const A = 6 * i, B = A + 6; if (!S[A + 2] || !S[B + 2]) continue;
              const dx = S[B] - S[A], dy = S[B + 1] - S[A + 1], steps = Math.min(3000, Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)))));
              for (let k = 0; k <= steps; k++) { const t = k / steps; dot(S[A] + dx * t, S[A + 1] + dy * t, S[A + 2] + (S[B + 2] - S[A + 2]) * t); }
            }
          }
        }
        ctx.putImageData(img, 0, 0);
      }
    };
  }

  // Smooth normals of a mesh whose points have moved.
  function normals(pos, idx, nrm) {
    nrm.fill(0);
    for (let q = 0; q < idx.length; q += 3) {
      const a = 3 * idx[q], b = 3 * idx[q + 1], c = 3 * idx[q + 2];
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      nrm[a] += x; nrm[a + 1] += y; nrm[a + 2] += z; nrm[b] += x; nrm[b + 1] += y; nrm[b + 2] += z; nrm[c] += x; nrm[c + 1] += y; nrm[c + 2] += z;
    }
    // Finite numbers of a fair size, so that the graphics card can scale them to length 1.
    for (let i = 0; i < nrm.length; i += 3) { const s = 1 / (Math.sqrt(nrm[i] ** 2 + nrm[i + 1] ** 2 + nrm[i + 2] ** 2) || 1); nrm[i] *= s; nrm[i + 1] *= s; nrm[i + 2] *= s; }
  }
  // A number that glides to where it is sent, starting and stopping softly, without passing it. Solved exactly for each
  // step (a spring with just enough damping), so it moves the same at any frame rate. A larger quick follows closer.
  function Glide(x) {
    let goal = x, v = 0, w = 20;
    return { get at() { return x; }, get goal() { return goal; }, to(g, quick = 20) { goal = g; w = quick; }, set(g) { x = goal = g; v = 0; },
      step(dt) { const d = x - goal, c = (v + w * d) * dt, e = Math.exp(-w * dt); x = goal + (d + c) * e; v = (v - w * c) * e; if (Math.abs(x - goal) < 1e-4 && Math.abs(v) < 1e-3) { x = goal; v = 0; } return x; } };
  }
  root.W2 = Object.assign(root.W2 || {}, { TONES: { BACK, FLAT, CREST, TROUGH }, Glide, glRenderer, plainRenderer, camera, eyeAt, ray, LENS: K, colour, normals });
  if (typeof module !== 'undefined') module.exports = root.W2;
})(typeof window === 'undefined' ? globalThis : window);
