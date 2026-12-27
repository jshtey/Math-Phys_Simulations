/* The same waves as solid.js, on the graphics card: the same law, the same cubes cut by the wall, the same leapfrog steps, but many more
   cubes. `times` says how many times wider the shape is than there, counted in cubes, and so in wavelengths, because a wave keeps its
   size in cubes. Lengths are still measured in the shape: its farthest point is at distance 1, and the cubes are `times` times smaller.

   The card counts with 7 digits, solid.js with 16. So it keeps the last change v = u - (u one step ago) beside u. The law gives the
   change of v, which is small, and nothing is lost in taking differences of large numbers. */
(function (root) {
  'use strict';
  const W2 = root.W2, INSIDE = 2048;   // a whole cube with six whole neighbors: the common case, and quicker

  // Numbers of 16 bits, as the card stores them.
  const f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer), ONE = 0x3c00, half = v => { if (!(v > 0)) return 0; f32[0] = v; const e = ((i32[0] >> 23) & 255) - 112; if (e <= 0) return Math.round(v * 16777216); return Math.min(0x7bff, ((e << 10) | ((i32[0] >> 13) & 1023)) + ((i32[0] >> 12) & 1)); };
  const real = h => { const e = h >> 10, m = h & 1023; return e ? (1 + m / 1024) * 2 ** (e - 15) : m / 16777216; };

  /* ---- the cubes ----
     For each one: the open part of its sides toward the next cube along x, y and z, and a fourth number. With hard walls that is the part of
     the cube inside; with held walls 1 + the pull of the wall, as in solid.js. 0: outside. A generator, so that the page stays alive.
     `base` is the shape on the grid of solid.js. Each of its cubes becomes times^3 cubes. Where it and all its neighbors are inside, or
     all outside, there is nothing to look up. */
  function* cubes(solid, base, times) {
    const { held } = base, f = solid.f, R = times, H = base.n, h = base.h / R, n = H.map(v => (v - 8) * R + 8), at = n.map(v => -v * h / 2), [nx, ny, nz] = n, N = nx * ny * nz, sy = nx, sz = nx * ny, A = new Uint16Array(4 * N), big = d => i => Math.max(0, Math.min(H[d] - 1, Math.floor((i - 4) / R) + 4));
    if (at.some((v, d) => Math.abs(v + 4 * h - base.at[d] - 4 * base.h) > 1e-9)) throw new Error('grids'); let clock = performance.now(); const tired = () => performance.now() - clock > 12, on = () => { clock = performance.now(); };
    const [Hx, Hy, Hz] = H, HS = Hx * Hy, C = new Float32Array((Hx + 1) * (Hy + 1) * (Hz + 1)), CX = Hx + 1, CS = CX * (Hy + 1);
    for (let k = 0, q = 0; k <= Hz; k++) for (let j = 0; j <= Hy; j++) for (let i = 0; i <= Hx; i++) C[q++] = f(base.at[0] + i * base.h, base.at[1] + j * base.h, base.at[2] + k * base.h); if (tired()) { yield 0; on(); }
    // 1: all inside, 0: all outside, 2: look closely. The base's own cubes catch what lies between the corners.
    const kind = new Uint8Array(HS * Hz), near = new Uint8Array(HS * Hz).fill(2), full = q => base.mass[q] === 1; for (let k = 0; k < Hz; k++) for (let j = 0; j < Hy; j++) for (let i = 0; i < Hx; i++) { const c = k * CS + j * CX + i; let s = 0; for (const o of [0, 1, CX, CX + 1, CS, CS + 1, CS + CX, CS + CX + 1]) if (C[c + o] < -1e-5) s++; const q = k * HS + j * Hx + i; kind[q] = s === 8 && full(q) ? 1 : s === 0 && !base.mass[q] ? 0 : 2; }
    for (let k = 0; k < Hz; k++) for (let j = 0; j < Hy; j++) for (let i = 0; i < Hx; i++) { const q = k * HS + j * Hx + i; let same = true; const a = kind[q]; for (let c = -1; same && c < 2; c++) for (let b = -1; same && b < 2; b++) for (let d = -1; d < 2; d++) { const x = i + d, y = j + b, z = k + c; if ((x < 0 || y < 0 || z < 0 || x >= Hx || y >= Hy || z >= Hz ? 0 : kind[(z * Hy + y) * Hx + x]) !== a) { same = false; break; } } if (same && a < 2) near[q] = a; }
    if (tired()) { yield 0; on(); }
    const bx = Int32Array.from({ length: nx + 1 }, (_, i) => big(0)(Math.min(i, nx - 1))), by = Int32Array.from({ length: ny + 1 }, (_, j) => big(1)(Math.min(j, ny - 1)) * Hx), bz = Int32Array.from({ length: nz + 1 }, (_, k) => big(2)(Math.min(k, nz - 1)) * HS), cut = [];
    if (!held) {
      // Two sheets of corners at a time. NaN: not looked up yet.
      const P = nx + 1, corner = [new Float32Array(P * (ny + 1)), new Float32Array(P * (ny + 1))], e = h * 1e-5; let [lo, hi] = corner; lo.fill(NaN); const see = (F, i, j, k) => { const p = j * P + i; let v = F[p]; if (v !== v) { v = Math.fround(f(at[0] + i * h, at[1] + j * h, at[2] + k * h)) || 1e-12; if (Math.abs(v) < e) v = -1e-9; F[p] = v; } return v; };
      for (let k = 1; k < nz - 1; k++) {
        if (k === 1) lo.fill(NaN); hi.fill(NaN); const oz = bz[k];
        for (let j = 1; j < ny - 1; j++) { const o = oz + by[j]; let q = k * sz + j * sy + 1; for (let i = 1; i < nx - 1; i++, q++) { const c = near[o + bx[i]]; if (!c) continue; const p = 4 * q; if (c === 1) { A[p] = A[p + 1] = A[p + 2] = A[p + 3] = ONE; continue; }
          const a0 = see(lo, i, j, k), a1 = see(lo, i + 1, j, k), a2 = see(lo, i + 1, j + 1, k), a3 = see(lo, i, j + 1, k), b0 = see(hi, i, j, k + 1), b1 = see(hi, i + 1, j, k + 1), b2 = see(hi, i + 1, j + 1, k + 1), b3 = see(hi, i, j + 1, k + 1), neg = (a0 < 0) + (a1 < 0) + (a2 < 0) + (a3 < 0) + (b0 < 0) + (b1 < 0) + (b2 < 0) + (b3 < 0);
          if (!neg || Math.min(a0, a1, a2, a3, b0, b1, b2, b3) > -1e-8) continue; if (neg === 8) { A[p] = A[p + 1] = A[p + 2] = A[p + 3] = ONE; continue; }
          A[p] = half(W2.part(a1, a2, b2, b1)); A[p + 1] = half(W2.part(a3, a2, b2, b3)); A[p + 2] = half(W2.part(b0, b1, b2, b3)); A[p + 3] = half(W2.cubePart(a0, a1, a2, a3, b0, b1, b2, b3)); cut.push(q); } if (tired()) { yield 0.8 * k / nz; on(); } }
        [lo, hi] = [hi, lo];
      }
      const m = q => real(A[4 * q + 3]), small = cut.filter(q => A[4 * q + 3] && m(q) < W2.SLIVER).sort((a, b) => m(a) - m(b));
      for (const q of small) { const v = m(q); if (v >= W2.SLIVER) continue; const L = [[4 * q, q + 1], [4 * (q - 1), q - 1], [4 * q + 1, q + sy], [4 * (q - sy) + 1, q - sy], [4 * q + 2, q + sz], [4 * (q - sz) + 2, q - sz]]; let best = L[0]; for (const o of L) if (A[o[0]] > A[best[0]] && A[4 * o[1] + 3]) best = o; if (A[best[0]] && A[4 * best[1] + 3]) { A[4 * best[1] + 3] = half(m(best[1]) + v); cut.push(best[1]); } A[4 * q + 3] = 0; for (const o of L) A[o[0]] = 0; }
    } else {
      // Middles of cubes, three sheets at a time.
      const F = [0, 1, 2].map(() => new Float32Array(sz)), X = i => at[0] + (i + 0.5) * h, Y = j => at[1] + (j + 0.5) * h, Z = k => at[2] + (k + 0.5) * h;
      const fill = (o, k) => { const z = bz[k], edge = k < 1 || k > nz - 2; for (let j = 0, p = 0; j < ny; j++) { const b = z + by[j]; for (let i = 0; i < nx; i++, p++) { const c = near[b + bx[i]]; o[p] = edge || !i || !j || i === nx - 1 || j === ny - 1 || !c ? 1 : c === 1 ? -1 : f(X(i), Y(j), Z(k)); } } };
      const reach = (i, j, k, dx, dy, dz) => { let a = 0, b = 1; for (let t = 0; t < 12; t++) { const m = (a + b) / 2; if (f(X(i) + dx * m * h, Y(j) + dy * m * h, Z(k) + dz * m * h) < 0) a = m; else b = m; } return 1 / Math.max(0.1, (a + b) / 2); };
      fill(F[0], 0); fill(F[1], 1); for (let k = 1; k < nz - 1; k++) { const [a, b, c] = F; fill(c, k + 1);
        for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const p = j * nx + i; if (b[p] >= 0) continue; const q = 4 * (k * sz + p); let w = 1; if (b[p + 1] < 0) A[q] = ONE; else w += reach(i, j, k, 1, 0, 0); if (b[p - 1] >= 0) w += reach(i, j, k, -1, 0, 0); if (b[p + sy] < 0) A[q + 1] = ONE; else w += reach(i, j, k, 0, 1, 0); if (b[p - sy] >= 0) w += reach(i, j, k, 0, -1, 0); if (c[p] < 0) A[q + 2] = ONE; else w += reach(i, j, k, 0, 0, 1); if (a[p] >= 0) w += reach(i, j, k, 0, 0, -1); A[q + 3] = half(w); if (w > 1) cut.push(q / 4); }
        F.push(F.shift()); if (tired()) { yield 0.8 * k / nz; on(); } }
    }
    // The sides of a removed cube are shut from both ends. Then: which cubes are whole with whole neighbors, where each sheet has any, and the longest time step.
    let live = 0, top = 12; const box = new Int32Array(4 * nz), LONE = half(INSIDE);
    if (!held) for (const q of cut) for (const [o, s] of [[0, 1], [1, sy], [2, sz]]) { if (A[4 * q + o] && !(A[4 * q + 3] && A[4 * (q + s) + 3])) A[4 * q + o] = 0; const b = 4 * (q - s) + o; if (A[b] && !(A[4 * (q - s) + 3] && A[4 * q + 3])) A[b] = 0; }
    for (const q of cut) { const a = real(A[4 * q + 3]); if (!a) continue; const w = [4 * q, 4 * (q - 1), 4 * q + 1, 4 * (q - sy) + 1, 4 * q + 2, 4 * (q - sz) + 2].reduce((t, o) => t + real(A[o]), 0); if (!held && !w) { A[4 * q + 3] = 0; continue; } top = Math.max(top, held ? 2 * w + a - 1 : 2 * w / a); }
    for (let k = 1; k < nz - 1; k++) {
      let x0 = nx, x1 = 0, y0 = ny, y1 = 0; for (let j = 1; j < ny - 1; j++) { let a = -1, b = -1; for (let i = 1, q = 4 * (k * sz + j * sy + 1); i < nx - 1; i++, q += 4) { if (!A[q + 3]) continue; if (!held) { if (!A[q + 7]) A[q] = 0; if (!A[q + 3 + 4 * sy]) A[q + 1] = 0; if (!A[q + 3 + 4 * sz]) A[q + 2] = 0; } if (a < 0) a = i; b = i; live++; if (A[q + 3] === ONE && A[q] === ONE && A[q + 1] === ONE && A[q + 2] === ONE && A[q - 4] === ONE && A[q + 1 - 4 * sy] === ONE && A[q + 2 - 4 * sz] === ONE) A[q + 3] = LONE; } if (a >= 0) { x0 = Math.min(x0, a); x1 = Math.max(x1, b + 1); y0 = Math.min(y0, j); y1 = j + 1; } }
      if (x1) box.set([x0, y0, x1, y1], 4 * k); if (tired()) { yield 0.8 + 0.2 * k / nz; on(); }
    }
    if (!live) throw new Error('Nothing is inside this shape.'); top /= h * h;
    return { solid, held, times, h, n, at, N, live, A, box, top, dt: 0.95 * 2 / Math.sqrt(top) };
  }

  /* ---- the card ---- */
  const HEAD = `#version 300 es
    precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;`;
  // A quad for each sheet of cubes, laid out side by side on one large picture. o, up and dn: where this sheet, the next and the last one start.
  const SHEETS = `${HEAD}
    in vec4 box;in float z;uniform ivec3 n;uniform int across;uniform vec2 size;flat out ivec2 o,up,dn;flat out int k;ivec2 at(int i){return ivec2(i%across,i/across)*n.xy;}
    void main(){k=int(z);o=at(k);up=at(k+1);dn=at(max(0,k-1));vec2 c=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:0.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:0.);
    gl_Position=vec4((vec2(o)+mix(box.xy,box.zw,c))/size*2.-1.,0.,1.);}`;
  const FULL = `${HEAD}
    void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`;
  // L: the sum over the six sides, as in solid.js, times h^2. `get` picks what it is taken of.
  const LAP = get => `vec4 c=texelFetch(C,p,0);if(c.a==0.){${'o_=vec4(0.);return;'}}float x=${get('p', 'ivec3(0)')};
    float e=${get('p+ivec2(1,0)', 'ivec3(1,0,0)')}-x,w=${get('p-ivec2(1,0)', 'ivec3(-1,0,0)')}-x,b=${get('p+ivec2(0,1)', 'ivec3(0,1,0)')}-x,s=${get('p-ivec2(0,1)', 'ivec3(0,-1,0)')}-x,t=${get('p-o+up', 'ivec3(0,0,1)')}-x,d=${get('p-o+dn', 'ivec3(0,0,-1)')}-x,L;
    if(c.a>1024.)L=(e+w)+(b+s)+(t+d);
    else{L=(c.x*e+texelFetch(C,p-ivec2(1,0),0).x*w)+(c.y*b+texelFetch(C,p-ivec2(0,1),0).y*s)+(c.z*t+texelFetch(C,p-o+dn,0).z*d);if(held)L-=(c.a-1.)*x;else L/=c.a;}`;
  const COMMON = 'uniform sampler2D S,C;uniform bool held;uniform vec4 k4;flat in ivec2 o,up,dn;flat in int k;out vec4 o_;';
  const STEP = `${HEAD}${COMMON}void main(){ivec2 p=ivec2(gl_FragCoord.xy);${LAP(a => `texelFetch(S,${a},0).r`)}
    float v=k4.x*L-k4.y*x+k4.z*texelFetch(S,p,0).g;o_=vec4(x+v,v,0.,0.);}`;
  // One stage of a heat step: k4.x L + k4.y u + k4.z (the stage before).
  const HEAT = `${HEAD}${COMMON}void main(){ivec2 p=ivec2(gl_FragCoord.xy);${LAP(a => `texelFetch(S,${a},0).r`)}
    float g=texelFetch(S,p,0).g;o_=vec4(k4.x*L+k4.y*x+k4.z*g,k4.w>.5?0.:x,0.,0.);}`;
  // The soft ball of a pull, the same one as in solid.js: `mask` holds, on the cubes of the base grid, what can be reached from its middle (r),
  // the average to take out (g) and the distance to a held wall (b).
  const PULL = `uniform sampler3D mask;uniform vec4 ball;uniform vec3 at3;uniform vec4 base;uniform float h;
    float pull(ivec3 i){vec3 q=at3+(vec3(i)+.5)*h,g=(q-base.xyz)/base.w;ivec3 m=ivec3(floor(g));vec3 a=texelFetch(mask,m,0).rgb;float d=distance(q,ball.xyz)/ball.w,v=0.;
    if(a.r>0.&&d<3.){v=(exp(-.5*d*d)-.0111089965)/.988891003;if(held){vec3 f=g-.5;ivec3 j=ivec3(floor(f));f-=vec3(j);float D=0.;for(int c=0;c<8;c++){ivec3 s=ivec3(c&1,c>>1&1,c>>2);vec3 w=mix(1.-f,f,vec3(s));D+=w.x*w.y*w.z*texelFetch(mask,j+s,0).b;}D=max(0.,D)/(.6*ball.w);v*=1.-exp(-D*D);}}return v-a.g;}`;
  const ADD = `${HEAD}${COMMON}${PULL}void main(){ivec2 p=ivec2(gl_FragCoord.xy);ivec3 i=ivec3(p-o,k);${LAP((a, i) => `(texelFetch(C,${a},0).a>0.?pull(i+${i}):0.)`)}
    vec2 u=texelFetch(S,p,0).rg;o_=vec4(u.r+k4.x*x,u.g-k4.x*(k4.y*L-k4.z*x),0.,0.);}`;
  const SHOWN = 'uniform float part,now;float shown(ivec2 p,ivec3 i){vec2 s=texelFetch(S,p,0).rg;float v=s.r+(part-1.)*s.g;return now==0.?v:v+now*pull(i);}';
  // The largest wave, looked for in every second cube each way across a sheet; and whether any number went wrong.
  const TOP = `${HEAD}uniform sampler2D S;uniform vec2 size;uniform float part;out vec4 o_;void main(){ivec2 a=ivec2(floor((gl_FragCoord.xy-.5)*size/64.)),b=min(ivec2(size),ivec2(floor((gl_FragCoord.xy+.5)*size/64.)));float t=0.,bad=0.;
    for(int y=a.y;y<b.y;y+=2)for(int x=a.x;x<b.x;x+=2){vec2 s=texelFetch(S,ivec2(x,y),0).rg;float v=abs(s.r+(part-1.)*s.g);if(!(v<1e6))bad=1.;else t=max(t,v);}o_=vec4(t,bad,0.,0.);}`;
  // The fog, on cubes twice as large: the average of the eight inside, or beside a hard wall of what lies around.
  const FOG = `${HEAD}uniform sampler2D S,C;uniform bool held;uniform ivec3 n;uniform int across,z;uniform float gain;out vec4 o_;${PULL}${SHOWN}ivec2 at(ivec3 i){return ivec2(i.z%across,i.z/across)*n.xy+i.xy;}
    void main(){ivec3 i=ivec3(ivec2(gl_FragCoord.xy),z)*2;float s=0.,m=0.;for(int c=0;c<8;c++){ivec3 q=i+ivec3(c&1,c>>1&1,c>>2);ivec2 p=at(q);float a=texelFetch(C,p,0).a;if(a>0.){a=held||a>1024.?1.:a;s+=a*shown(p,q);m+=a;}else if(held)m+=1.;}
    if(m==0.)for(int c=0;c<8;c++){ivec3 q=i-2+ivec3(c&1,c>>1&1,c>>2)*5;if(any(lessThan(q,ivec3(0)))||any(greaterThanEqual(q,n)))continue;ivec2 p=at(q);if(texelFetch(C,p,0).a>0.){s+=shown(p,q);m+=1.;}}
    o_=vec4((128.5+clamp(m>0.?s/m*gain:0.,-1.,1.)*127.)/255.);}`;
  // What the wave is on the cubes of the harmonics' grid, 2 x times larger: sums of (part inside) x (u, one step ago; u), for the sound.
  const GATHER = `${HEAD}uniform sampler2D S,C;uniform bool held;uniform ivec3 n,m;uniform int across,wide,s;out vec4 o_;ivec2 at(ivec3 i){return ivec2(i.z%across,i.z/across)*n.xy+i.xy;}
    void main(){ivec2 p=ivec2(gl_FragCoord.xy);int k=(p.y/m.y)*wide+p.x/m.x;o_=vec4(0.);if(k>=m.z)return;ivec3 b=(ivec3(p%m.xy,k)-2)*s+4;vec2 t=vec2(0.);for(int z=0;z<s;z++)for(int y=0;y<s;y++)for(int x=0;x<s;x++){ivec3 i=b+ivec3(x,y,z);if(any(lessThan(i,ivec3(0)))||any(greaterThanEqual(i,n)))continue;ivec2 q=at(i);float a=texelFetch(C,q,0).a;if(a==0.)continue;vec2 u=texelFetch(S,q,0).rg;t+=(held||a>1024.?1.:a)*vec2(u.r-u.g,u.r);}o_=vec4(t,0.,0.);}`;
  // The wave on the plane: height, slope and color straight from the cubes around each point.
  const AROUND = `uniform sampler2D S,C;uniform bool held;uniform ivec3 n;uniform int across;ivec2 at(ivec3 i){return ivec2(i.z%across,i.z/across)*n.xy+i.xy;}${PULL}${SHOWN}
    float wave(vec3 q){vec3 g=(q-at3)/h-.5;ivec3 j=ivec3(floor(g));g-=vec3(j);float s=0.,m=0.;for(int c=0;c<8;c++){ivec3 b=ivec3(c&1,c>>1&1,c>>2),i=clamp(j+b,ivec3(0),n-1);vec3 w=mix(1.-g,g,vec3(b));float a=w.x*w.y*w.z;ivec2 p=at(i);if(texelFetch(C,p,0).a>0.){s+=a*shown(p,i);m+=a;}else if(held)m+=a;}return m>1e-4?s/m:0.;}`;
  const SKIN_V = `${HEAD}in vec3 pos;uniform mat4 M;uniform vec3 N,A,B;uniform vec4 tall;uniform bool line;out vec3 q,nn;${AROUND}
    float rise(vec3 p){return tall.x*clamp(wave(p)/tall.y,-tall.z,tall.z);}
    void main(){float r=rise(pos);q=pos;nn=N;if(!line){float e=1.5*h;nn=normalize(N-A*(rise(pos+e*A)-rise(pos-e*A))/(2.*e)-B*(rise(pos+e*B)-rise(pos-e*B))/(2.*e));}gl_Position=M*vec4(pos+(r+tall.w)*N,1.);}`;
  const SKIN_F = `${HEAD}in vec3 q,nn;uniform vec3 L,E;uniform float gain;uniform bool line;uniform vec4 color;out vec4 o_;${AROUND}
    void main(){if(line){o_=color;return;}float v=clamp(wave(q)*gain,-1.,1.);vec3 c=mix(FLAT,v>=0.?CREST:TROUGH,pow(abs(v),.75));vec3 n_=normalize(nn);if(dot(n_,E)<0.)n_=-n_;float d=max(0.,dot(n_,L));c=c*(.5+.62*d)+.07*pow(d,24.);o_=vec4(c,mix(.45,.96,min(1.,abs(v)*2.)));}`;

  const kits = new WeakMap();
  function kit(gl) {
    if (kits.has(gl)) return kits.get(gl); if (!root.WebGL2RenderingContext || !(gl instanceof root.WebGL2RenderingContext)) throw new Error('WebGL 2'); if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no pictures of real numbers');
    const vec = a => 'vec3(' + a.map(v => (v / 255).toFixed(4)).join() + ')', made = {}, build = (vs, fs) => {
      const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s.replace(/FLAT/g, vec(W2.TONES.FLAT)).replace(/CREST/g, vec(W2.TONES.CREST)).replace(/TROUGH/g, vec(W2.TONES.TROUGH))); gl.compileShader(o); gl.attachShader(p, o); return o; });
      gl.bindAttribLocation(p, 0, vs === SKIN_V ? 'pos' : 'box'); gl.bindAttribLocation(p, 1, 'z'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader: ' + (sh.map(o => gl.getShaderInfoLog(o)).join(' ') || gl.getProgramInfoLog(p)));
      const at = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const u = gl.getActiveUniform(p, i); at[u.name] = [gl.getUniformLocation(p, u.name), u.type]; } return { p, at };
    }, text = { step: [SHEETS, STEP], heat: [SHEETS, HEAT], add: [SHEETS, ADD], top: [FULL, TOP], fog: [FULL, FOG], gather: [FULL, GATHER], skin: [SKIN_V, SKIN_F] };
    const use = (name, values) => {
      const { p, at } = made[name] || (made[name] = build(...text[name])); gl.useProgram(p); let unit = 0;
      for (const u in at) { const [where, type] = at[u], v = values[u]; if (v === undefined) throw new Error(`${name} needs ${u}`);
        if (type === gl.SAMPLER_2D || type === gl.SAMPLER_3D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(type === gl.SAMPLER_2D ? gl.TEXTURE_2D : gl.TEXTURE_3D, v); gl.uniform1i(where, unit++); }
        else if (type === gl.FLOAT) gl.uniform1f(where, v); else if (type === gl.INT || type === gl.BOOL) gl.uniform1i(where, +v); else if (type === gl.FLOAT_VEC2) gl.uniform2fv(where, v); else if (type === gl.FLOAT_VEC3) gl.uniform3fv(where, v); else if (type === gl.FLOAT_VEC4) gl.uniform4fv(where, v); else if (type === gl.INT_VEC3) gl.uniform3iv(where, v); else if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(where, false, v); }
      gl.activeTexture(gl.TEXTURE0);
    };
    const k = { use, frame: gl.createFramebuffer(), none: gl.createVertexArray() }; kits.set(gl, k); return k;
  }

  /* ---- the waves ---- */
  // Reads back what the card worked out, without waiting for it: ask, and look again in a later frame.
  function reader(gl, w, h) { const buf = gl.createBuffer(), out = new Float32Array(4 * w * h); let sync = null; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, out.byteLength, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return { get busy() { return !!sync; }, ask() { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }, take() { if (!sync) return null; const s = gl.clientWaitSync(sync, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return null; gl.deleteSync(sync); sync = null; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); return out; }, forget() { if (sync) gl.deleteSync(sync); sync = null; }, free() { gl.deleteBuffer(buf); if (sync) gl.deleteSync(sync); } }; }

  const bytesOf = (base, times) => base.n.reduce((a, v) => a * ((v - 8) * times + 8), 1) * 25;   // the wave twice, the cubes, the fog

  function* CardSim(gl, solid, base, times) {
    const { use, frame, none } = kit(gl), most = gl.getParameter(gl.MAX_TEXTURE_SIZE), [nx, ny, nz] = base.n.map(v => (v - 8) * times + 8), across = Math.max(1, Math.min(Math.floor(most / nx), nz, Math.round(Math.sqrt(nx * ny * nz) / nx) || 1)), W = across * nx, H = Math.ceil(nz / across) * ny; if (H > most) throw new Error('too large for this card');
    const G = yield* cubes(solid, base, times), { h, n, at, held, box, dt, top } = G, all = [], size = [W, H]; while (gl.getError()) { /* not ours */ }
    const flat = (inner, w, h, near = true) => { const t = gl.createTexture(); all.push(t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, inner, w, h); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, near ? gl.NEAREST : gl.LINEAR); return t; };
    const deep = (inner, n, filter) => { const t = gl.createTexture(); all.push(t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, inner, ...n); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, filter); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE); return t; };
    const free = () => { all.forEach(t => gl.deleteTexture(t)); all.length = 0; if (vao) gl.deleteVertexArray(vao); if (sheets) gl.deleteBuffer(sheets); tops && tops.free(); sums && sums.free(); }; let vao = null, sheets = null, tops = null, sums = null;
    const aim = (tex, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); };
    const done = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST); };
    const check = () => { const e = gl.getError(); if (e) throw new Error(e === gl.OUT_OF_MEMORY ? 'the card has no room for it' : 'graphics error ' + e); };
    try {
      const C = flat(gl.RGBA16F, W, H), waves = [flat(gl.RG32F, W, H), flat(gl.RG32F, W, H)], small = flat(gl.RGBA32F, 64, 64), fogN = n.map(v => v / 2), fog = deep(gl.R8, fogN, gl.LINEAR), bn = base.n, mask = deep(gl.RGBA32F, bn, gl.NEAREST); check();
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); let clock = performance.now(); for (let k = 0; k < nz; k++) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, C); gl.texSubImage2D(gl.TEXTURE_2D, 0, (k % across) * nx, Math.floor(k / across) * ny, nx, ny, gl.RGBA, gl.HALF_FLOAT, G.A, 4 * k * nx * ny); if (performance.now() - clock > 12) { yield 1; clock = performance.now(); } } G.A = null; check();
      const list = []; for (let k = 0; k < nz; k++) if (box[4 * k + 2]) list.push(...box.subarray(4 * k, 4 * k + 4), k); const count = list.length / 5;
      vao = gl.createVertexArray(); sheets = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, sheets); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(list), gl.STATIC_DRAW); for (const [i, c, o] of [[0, 4, 0], [1, 1, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, gl.FLOAT, false, 20, o); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
      aim(waves[0], W, H); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { done(); throw new Error('no pictures of real numbers'); }
      let a = 0; const ih = 1 / (h * h), still = () => { for (const t of waves) { aim(t, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } const B = W2.TONES.BACK; gl.clearColor(...B.map(v => v / 255), 1); done(); }; still();
      const pass = (name, k4, more) => { aim(waves[1 - a], W, H); gl.bindVertexArray(vao); use(name, { S: waves[a], C, held, k4, n, across, size, ...more }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count); a = 1 - a; };
      const full = () => { gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); }, empty = new Float32Array(4 * bn[0] * bn[1] * bn[2]);
      gl.bindTexture(gl.TEXTURE_3D, mask); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, ...bn, gl.RGBA, gl.FLOAT, empty); check();
      tops = reader(gl, 64, 64); const big = base.n.map(v => v / 2), wide = Math.max(1, Math.round(Math.sqrt(big[2] * big[1] / big[0]))), gw = wide * big[0], gh = Math.ceil(big[2] / wide) * big[1]; let sumTex = null;
      let ball = [0, 0, 0, 1], turn = 0, soon = 0, stale = false; const pulling = () => ({ mask, ball, at3: at, base: [...base.at, base.h], h });
      const s = {
        solid, held, times, h, n, at, live: G.live, dt, top, base, damp: 0, mu2: 0, time: 0, largest: 0, bad: false, bytes: bytesOf(base, times), mostPull: Math.sqrt(4 / dt ** 2 - top), free,
        step(many = 1) { const g = s.damp * dt, A = 1 / (1 + g), r = dt * dt; for (let i = 0; i < many; i++) { pass('step', [A * r * ih, A * r * s.mu2, A * (1 - g), 0]); s.time += dt; } done(); },
        heat(t) {   // Runge-Kutta-Legendre, as in solid.js; u and the stage before travel together
          const m = Math.max(2, Math.ceil((Math.sqrt(1 + 4 * t * top / 0.95) - 1) / 2)), w = 2 / (m * m + m); pass('heat', [w * t * ih, 1, 0, 0]); for (let j = 2; j <= m; j++) { const mu = (2 * j - 1) / j; pass('heat', [mu * w * t * ih, mu, (1 - j) / j, j === m ? 1 : 0]); } s.time += t; done();
        },
        reset() { still(); s.time = 0; s.largest = 0; tops.forget(); stale = true; },
        // Where a pull is: its middle, its size, and what the base grid says can be reached.
        aim(p, r) { const m = base.reachOf(p, r, times); if (!m) return false; ball = [...p, r]; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, mask); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, ...bn, gl.RGBA, gl.FLOAT, m); return true; },
        add(k = 1, warm = false) { pass('add', [k, warm ? 0 : 0.5 * dt * dt * ih, warm ? 0 : 0.5 * dt * dt * s.mu2, 0], pulling()); done(); s.largest = Math.max(s.largest, Math.abs(k)); tops.forget(); },
        look(part) { const t = tops.take(); if (t) { let m = 0, bad = false; for (let i = 0; i < t.length; i += 4) { m = Math.max(m, t[i]); if (t[i + 1] || t[i] !== t[i]) bad = true; } s.largest = m; s.bad = bad; } if (!tops.busy && ++soon % 3 === 0) { aim(small, 64, 64); use('top', { S: waves[a], size, part }); full(); tops.ask(); done(); } },
        fog(part, now, gain) {
          const m = { S: waves[a], C, held, n, across, part, now, gain, ...pulling() }; gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, fogN[0], fogN[1]); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); use('fog', { ...m, z: 0 }); const z = gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM), 'z'); gl.bindVertexArray(none);
          for (let k = 0; k < fogN[2]; k++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, fog, 0, k); gl.uniform1i(z, k); gl.drawArrays(gl.TRIANGLES, 0, 3); } done(); return { volume: true, tex: fog, n: fogN, at, h: 2 * h, turn: ++turn };
        },
        // Something to draw on the plane, for draw.js: the skin (indexed), or a line on it.
        onPlane(it, { N, A, B }, { part, now, tall, low, most, lift = 0, gain, color }) {
          return { custom: (gl, M, c) => {
            const o = it.kept && it.kept.gl === gl ? it.kept : (it.kept = { gl, vao: gl.createVertexArray(), pos: gl.createBuffer(), idx: it.idx && gl.createBuffer(), of: null }); gl.bindVertexArray(o.vao);
            if (o.of !== it.pos || it.moves) { o.of = it.pos; gl.bindBuffer(gl.ARRAY_BUFFER, o.pos); gl.bufferData(gl.ARRAY_BUFFER, it.pos, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); if (it.idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, it.idx, gl.STATIC_DRAW); } }
            use('skin', { S: waves[a], C, held, n, across, part, now, ...pulling(), M, N, A, B, tall: [tall, low, most, lift], line: !it.idx, L: c.light, E: c.e, gain, color: color || [0, 0, 0, 1] });
            if (it.idx) gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_INT, 0); else gl.drawArrays(gl.LINES, 0, it.count); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
          } };
        },
        // For the sound: as gathering() in solid.js, but the sums are made on the card.
        gather(bigSim, modes) {
          const list = []; for (let q = 0; q < bigSim.N; q++) if (bigSim.mass[q]) list.push(q); const F = modes.map(m => Float32Array.from(list, q => m.f[q])), spot = Uint32Array.from(list, q => { const z = Math.floor(q / big[0] / big[1]), y = Math.floor(q / big[0]) - z * big[1], x = q % big[0]; return 4 * ((Math.floor(z / wide) * big[1] + y) * gw + (z % wide) * big[0] + x); }), h3 = h ** 3;
          return function* () { if (!sumTex) { sumTex = flat(gl.RGBA32F, gw, gh); sums = reader(gl, gw, gh); } sums.forget(); aim(sumTex, gw, gh); use('gather', { S: waves[a], C, held, n, m: big, across, wide, s: 2 * times }); full(); sums.ask(); done(); let t; while (!(t = sums.take())) yield; const P = new Float64Array(F.length), U = new Float64Array(F.length); yield; for (let j = 0; j < F.length; j++) { const f = F[j]; let x = 0, y = 0; for (let i = 0; i < f.length; i++) { x += f[i] * t[spot[i]]; y += f[i] * t[spot[i] + 1]; } P[j] = x * h3; U[j] = y * h3; if (j % 10 === 9) yield; } return [P, U]; };
        },
        wait() { aim(waves[a], W, H); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); done(); },   // until the card is finished: only for timing
        // How long one step takes, in ms.
        time1() { s.wait(); s.step(1); s.wait(); let n = 1, t = 0; for (;;) { const t0 = performance.now(); s.step(n); s.wait(); t = performance.now() - t0; if (t > 12 || n > 200) break; n = Math.ceil(n * Math.min(8, 16 / Math.max(t, 1))); } s.reset(); return t / n; },
        // Everything, for the tests: u and v for each cube, in the order of solid.js; and what it stands on.
        read(u = new Float64Array(G.N), v = new Float64Array(G.N)) { aim(waves[a], W, H); const o = new Float32Array(4 * nx * ny); for (let k = 0; k < nz; k++) { gl.readPixels((k % across) * nx, Math.floor(k / across) * ny, nx, ny, gl.RGBA, gl.FLOAT, o); for (let i = 0, q = k * nx * ny; i < o.length; i += 4, q++) { u[q] = o[i]; v[q] = o[i + 1]; } } done(); return { u, v }; },
        put(u, v) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, waves[a]); const o = new Float32Array(2 * nx * ny); for (let k = 0; k < nz; k++) { for (let i = 0, q = k * nx * ny; i < nx * ny; i++, q++) { o[2 * i] = u[q]; o[2 * i + 1] = v ? v[q] : 0; } gl.texSubImage2D(gl.TEXTURE_2D, 0, (k % across) * nx, Math.floor(k / across) * ny, nx, ny, gl.RG, gl.FLOAT, o); } }
      };
      check(); done(); return s;
    } catch (e) { free(); done(); throw e; }
  }

  // Before it is trusted, the card runs a small wave beside solid.js. Off by: compared with the wave, for a hard and a held wall.
  function* selfTest(gl) {
    let worst = 0; for (const held of [false, true]) {
      const solid = W2.SOLIDS.ball, base = W2.SolidSim(solid, { held, cells: 12000 }), s = yield* CardSim(gl, solid, base, 1); try { const p = [0.3, 0.2, 0.1]; base.add(base.bump(p, 0.3)); s.aim(p, 0.3); s.add(1); for (let i = 0; i < 40; i++) base.step(); s.step(40); const { u } = s.read(); let a = 0, b = 0; for (let q = 0; q < base.N; q++) if (base.mass[q]) { a += (u[q] - base.u[q]) ** 2; b += base.u[q] ** 2; } worst = Math.max(worst, Math.sqrt(a / b)); if (!isFinite(a)) worst = Infinity; } finally { s.free(); } yield;
    } return worst;
  }
  Object.assign(W2, { cubes, CardSim, selfTest, cardBytes: bytesOf, cardHalf: { half, real } });
  if (typeof module !== 'undefined') module.exports = W2;
})(typeof window === 'undefined' ? globalThis : window);
