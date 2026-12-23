/* Draws a scene of triangles, lines and points, turned by a camera.
   With WebGL when the browser has it; otherwise the same scene is filled in pixel by pixel
   in plain JavaScript, with the same colours, on a smaller picture.

   An item is one of
     { mesh: true, pos, nrm, val, idx, count }   val is the wave height, which sets the colour
     { lines: true, pos, count, color }          pairs of points
     { dots: true, pos, count, color, size }
   pos and nrm hold x, y, z for each point. count is how many indices (or points) to draw. */
(function (root) {
  'use strict';
  // The gold and blue of wave.js. Its still water is as dark as this backdrop, so a still surface is lighter here, or its shape would not show.
  const BACK = [22, 27, 44], FLAT = [50, 57, 78], CREST = [250, 200, 80], TROUGH = [50, 150, 255];
  const NEAR = 0.05, K = 1 / Math.tan(16 * Math.PI / 180);   // a 32 degree lens

  // The camera looks at the origin from yaw and pitch. `ext` is half the width and height that must fit.
  function camera(cam, ext, aspect) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const dist = (Math.max(ext[0] / aspect, ext[1]) * K + (ext[2] || 0)) / cam.zoom;
    const e = [cp * cy, cp * sy, sp], r = [-sy, cy, 0], u = [-sp * cy, -sp * sy, cp];
    const l = [0, 1, 2].map(i => -0.45 * r[i] + 0.55 * u[i] + 0.7 * e[i]), len = Math.hypot(...l);
    return { e, r, u, dist, aspect, light: l.map(x => x / len), far: dist + 12 };
  }
  // The ray through a point of the picture; x and y run from -1 to 1, y upwards.
  function ray(c, x, y) {
    const d = [0, 1, 2].map(i => x * c.aspect / K * c.r[i] + y / K * c.u[i] - c.e[i]), len = Math.hypot(...d);
    return { from: c.e.map(v => v * c.dist), dir: d.map(v => v / len) };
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
      const at = {}; ['M', 'L', 'E', 'gain', 'lit', 'c', 'size'].forEach(u => { at[u] = gl.getUniformLocation(p, u); });
      return { p, at };
    };
    const mesh = program(
      'attribute vec3 p,n;attribute float v;uniform mat4 M;varying vec3 N;varying float V;void main(){N=n;V=v;gl_Position=M*vec4(p,1.);}',
      `precision mediump float;varying vec3 N;varying float V;uniform vec3 L,E;uniform float gain,lit;
      void main(){float v=clamp(V*gain,-1.,1.);vec3 c=mix(${vec(FLAT)},v>=0.?${vec(CREST)}:${vec(TROUGH)},pow(abs(v),.75));
      if(lit>.5){vec3 n=normalize(N);if(dot(n,E)<0.)n=-n;float d=max(0.,dot(n,L));c=c*(.5+.62*d)+.07*pow(d,24.);}
      gl_FragColor=vec4(c,1.);}`);
    const flat = program(
      'attribute vec3 p;uniform mat4 M;uniform float size;void main(){gl_Position=M*vec4(p,1.);gl_PointSize=size;}',
      'precision mediump float;uniform vec4 c;void main(){gl_FragColor=c;}');
    if (!mesh || !flat) return null;
    const store = new WeakMap();
    const send = (kept, key, target, data) => {
      const b = kept[key] || (kept[key] = { id: gl.createBuffer(), room: -1 });
      gl.bindBuffer(target, b.id);
      if (b.room < data.byteLength) { gl.bufferData(target, data, gl.DYNAMIC_DRAW); b.room = data.byteLength; } else gl.bufferSubData(target, 0, data);
    };
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(...BACK.map(v => v / 255), 1);
    return {
      name: 'WebGL',
      draw(items, c, gain) {
        const w = canvas.width, h = canvas.height, { e, r, u, dist, far } = c, z = (far + NEAR) / (far - NEAR), z2 = 2 * far * NEAR / (far - NEAR);
        gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const M = new Float32Array(16);
        for (let i = 0; i < 3; i++) { M[4 * i] = r[i] * K / c.aspect; M[4 * i + 1] = u[i] * K; M[4 * i + 2] = -e[i] * z; M[4 * i + 3] = -e[i]; }
        M[14] = dist * z - z2; M[15] = dist;
        for (const it of items) {
          if (!it.count) continue;
          let kept = store.get(it); if (!kept) store.set(it, kept = {});
          const prog = it.mesh ? mesh : flat;
          gl.useProgram(prog.p); gl.uniformMatrix4fv(prog.at.M, false, M);
          const points = it.idx ? it.pos.length : 3 * it.count;
          send(kept, 'pos', gl.ARRAY_BUFFER, it.pos.subarray(0, points)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
          if (it.mesh) {
            send(kept, 'nrm', gl.ARRAY_BUFFER, it.nrm.subarray(0, points)); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
            send(kept, 'val', gl.ARRAY_BUFFER, it.val.subarray(0, points / 3)); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);
            gl.uniform3fv(prog.at.L, c.light); gl.uniform3fv(prog.at.E, e);
            gl.uniform1f(prog.at.gain, it.gain || gain); gl.uniform1f(prog.at.lit, it.unlit ? 0 : 1);
            if (it.idx) {
              if (kept.of !== it.idx) { send(kept, 'idx', gl.ELEMENT_ARRAY_BUFFER, it.idx); kept.of = it.idx; } else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kept.idx.id);
              gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_INT, 0);
            } else gl.drawArrays(gl.TRIANGLES, 0, it.count);
          } else {
            gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
            gl.uniform4fv(prog.at.c, it.color); gl.uniform1f(prog.at.size, (it.size || 1) * w / canvas.clientWidth);
            gl.drawArrays(it.lines ? gl.LINES : gl.POINTS, 0, it.count);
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
        const w = canvas.width, h = canvas.height, { e, r, u, dist, light } = c;
        if (!img || img.width !== w || img.height !== h) { img = ctx.createImageData(w, h); px = new Int32Array(img.data.buffer); depth = new Float32Array(w * h); }
        px.fill(pack(...BACK)); depth.fill(0);
        const kx = K / c.aspect * w / 2, ky = K * h / 2;
        for (const it of items) {
          if (!it.count) continue;
          const n = it.idx ? it.pos.length / 3 : it.count, P = it.pos;
          if (S.length < 6 * n) S = new Float32Array(6 * n);
          // For each point: its place on the picture, 1 / distance, and its colour.
          for (let i = 0; i < n; i++) {
            const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], o = 6 * i, q = dist - (e[0] * x + e[1] * y + e[2] * z), iz = q > NEAR ? 1 / q : 0;
            S[o] = w / 2 + (r[0] * x + r[1] * y + r[2] * z) * kx * iz; S[o + 1] = h / 2 - (u[0] * x + u[1] * y + u[2] * z) * ky * iz; S[o + 2] = iz;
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
  root.W2 = Object.assign(root.W2 || {}, { glRenderer, plainRenderer, camera, ray, colour, normals });
  if (typeof module !== 'undefined') module.exports = root.W2;
})(typeof window === 'undefined' ? globalThis : window);
