/* gas-gpu.js: the gas of gas.js on the graphics card, through WebGL2. Same equations, same order of work, same names from outside:
     const g = FireGasGPU.make(gl, { nx, ny, nz, h, T, wind });      null when the card can't hold 32-bit numbers in pictures
   It differs in three ways. Numbers have 32 bits, not 64. What the processor reads back (probe, coarse, speed) is a few steps old, because waiting for it would stall the card.
   And blocks average speeds on cell faces, not in cell middles. tests/gpu.html compares the two cell by cell.

   A 3D grid lies in one flat picture as a sheet of tiles, one tile per height. Every tile has one spare row and column for the last speeds. */
(function (root) {
'use strict';
const need = (n, f) => typeof require === 'function' ? require(f) : root[n];
const Rx = need('FireReaction', './reaction.js'), { N, W, R } = Rx, G = 9.81;
const ff = x => { const t = String(x); return /[.e]/.test(t) ? t : t + '.0'; };
const head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform ivec3 n; uniform ivec2 ts; uniform int cols; uniform float h, dt;
ivec2 at(ivec3 p){ return ivec2(p.x+ts.x*(p.z%cols), p.y+ts.y*(p.z/cols)); }
ivec3 me(){ ivec2 f=ivec2(gl_FragCoord.xy), t=f/ts; return ivec3(f-t*ts, t.y*cols+t.x); }
bool cell(ivec3 p){ return all(greaterThanEqual(p,ivec3(0)))&&all(lessThan(p,n)); }
uniform vec4 cov; uniform float covz, cov0;                 // cover: x, y, r, 0 off, 1 lid, 2 tube with open ends; its top and bottom
int inside(ivec3 p){ if(cov.w<0.5) return 0; vec3 q=(vec3(p)+0.5)*h; return q.z<covz && q.z>cov0 && (cov.w>1.5 ? max(abs(q.x-cov.x),abs(q.y-cov.y))<cov.z : dot(q.xy-cov.xy,q.xy-cov.xy)<cov.z*cov.z) ? 1 : 0; }
`;
const speeds = `
uniform sampler2D V; uniform float wind;
float far(float q,int side,float room){ return side<0 ? (q>0.0?room:q) : side>0 ? (q<0.0?room:q) : q; }
vec3 vel(ivec3 p){ if(cell(p)) return texelFetch(V,at(p),0).xyz; vec3 r=vec3(0); int K=p.z<0?-1-p.z:p.z; float s=p.z<0?-1.0:1.0; bool up=p.z>=n.z;
  if(p.y<0||p.y>=n.y||up) r.x=wind; else r.x=s*far(texelFetch(V,at(ivec3(clamp(p.x,0,n.x),p.y,K)),0).x, p.x<0?-1:p.x>n.x?1:0, wind);
  if(p.x<0||p.x>=n.x||up) r.y=0.0; else r.y=s*far(texelFetch(V,at(ivec3(p.x,clamp(p.y,0,n.y),K)),0).y, p.y<0?-1:p.y>n.y?1:0, 0.0);
  if(p.x<0||p.x>=n.x||p.y<0||p.y>=n.y) r.z=0.0; else if(p.z<0) r.z=-texelFetch(V,at(ivec3(p.xy,-p.z)),0).z; else r.z=p.z>n.z ? far(texelFetch(V,at(ivec3(p.xy,n.z)),0).z,1,0.0) : texelFetch(V,at(p),0).z;
  return r; }
`;
const small = `float nuOf(vec4 d){ float t=d.y/293.15; return 0.1*h*sqrt(d.z)+1.5e-5*t*sqrt(t); }\n`;         // d: density, T, small-swirl energy, heat released
const S = {
  splatV: `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 pos; layout(location=1) in vec4 a0; layout(location=2) in vec4 a1; layout(location=3) in vec4 a2; layout(location=4) in vec4 a3;
uniform ivec3 n; uniform ivec2 ts; uniform int cols; uniform float h; uniform vec2 size; flat out vec4 b0,b1,b2,b3;
void main(){ vec3 f=pos/h-0.5, c=floor(f), t=f-c; ivec3 o=ivec3(gl_VertexID&1,(gl_VertexID>>1)&1,gl_VertexID>>2); vec3 w=mix(1.0-t,t,vec3(o)); float k=w.x*w.y*w.z/(h*h*h);
  ivec3 p=clamp(ivec3(c)+o,ivec3(0),n-1); vec2 q=vec2(p.x+ts.x*(p.z%cols),p.y+ts.y*(p.z/cols))+0.5; gl_Position=vec4(q/size*2.0-1.0,0,1); gl_PointSize=1.0; b0=a0*k; b1=a1*k; b2=a2*k; b3=a3*k; }`,
  splatF: `#version 300 es
precision highp float; flat in vec4 b0,b1,b2,b3; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3; void main(){ o0=b0; o1=b1; o2=b2; o3=b3; }`,
  carry: head + `uniform sampler2D A,B,C,V,D,SA,SB,SC; uniform vec4 airA,airC; layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
${small}
struct Q{ vec4 a,b,c; float r,nu; };
Q get(ivec3 p){ ivec2 t=at(p); vec4 d=texelFetch(D,t,0); return Q(texelFetch(A,t,0),texelFetch(B,t,0),texelFetch(C,t,0),d.x,nuOf(d)); }
vec4 lim(vec4 a,vec4 b){ vec4 s=sign(a), m=min(min(0.5*abs(a+b),2.0*abs(a)),2.0*abs(b)); return mix(vec4(0),s*m,greaterThan(a*b,vec4(0))); }
void flux(ivec3 l,ivec3 e,int k,int m,float U,Q L,Q R,out vec4 fa,out vec4 fb,out vec4 fc){                                     // from cell l into cell l + e, U in cells per step
  float mix_=0.0; if(inside(l)==inside(l+e)||(e.z==1&&cov.w>1.5)) mix_=dt/(h*h)/0.5*0.25*(L.nu+R.nu)*(L.r+R.r); bool up=U>0.0; ivec3 o=up?l-e:l+2*e; int f=up?k-1:k+2; if(f<0||f>=m) o=up?l:l+e; ivec2 t=at(o);
  vec4 oa=texelFetch(A,t,0), ob=texelFetch(B,t,0), oc=texelFetch(C,t,0); float w=0.5*(1.0-abs(U));
  if(up){ fa=U*(L.a+w*lim(L.a-oa,R.a-L.a)); fb=U*(L.b+w*lim(L.b-ob,R.b-L.b)); fc=U*(L.c+w*lim(L.c-oc,R.c-L.c)); } else { fa=U*(R.a-w*lim(oa-R.a,R.a-L.a)); fb=U*(R.b-w*lim(ob-R.b,R.b-L.b)); fc=U*(R.c-w*lim(oc-R.c,R.c-L.c)); }
  float iL=1.0/L.r, iR=1.0/R.r; fa-=mix_*(R.a*iR-L.a*iL); fb-=mix_*(R.b*iR-L.b*iL); fc-=mix_*(R.c*iR-L.c*iL); }
void main(){ ivec3 p=me(); if(!cell(p)){ oA=oB=oC=vec4(0); return; } Q q=get(p); float l=dt/h; ivec2 t0=at(p); vec4 a=q.a+dt*texelFetch(SA,t0,0), b=q.b+dt*texelFetch(SB,t0,0)*vec4(1,1,1,1e6), sc=texelFetch(SC,t0,0), c=q.c+dt*vec4(sc.x*1e6-sc.y*1e3*texelFetch(D,t0,0).y,0,sc.zw), fa,fb,fc; vec3 v0=texelFetch(V,at(p),0).xyz;
  for(int d=0;d<3;d++){ ivec3 e=ivec3(d==0,d==1,d==2); int k=p[d], m=n[d]; float U0=l*v0[d], U1=l*texelFetch(V,at(p+e),0)[d];
    if(k>0){ flux(p-e,e,k-1,m,U0,get(p-e),q,fa,fb,fc); a+=fa; b+=fb; c+=fc; } else if(U0>0.0){ a+=U0*airA; c+=U0*airC; } else { a+=U0*q.a; b+=U0*q.b; c+=U0*q.c; }
    if(k<m-1){ flux(p,e,k,m,U1,q,get(p+e),fa,fb,fc); a-=fa; b-=fb; c-=fc; } else if(U1<0.0){ a-=U1*airA; c-=U1*airC; } else { a-=U1*q.a; b-=U1*q.b; c-=U1*q.c; } }
  oA=a; oB=b; oC=c; }`,
  burn: head + Rx.glsl + `uniform sampler2D A,B,C,D,SC; uniform vec4 fuel; uniform float powderK; uniform vec4 pilot[8]; uniform int pilots;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC; layout(location=3) out vec4 oD;
float Tat(ivec3 p,inout float lit){ if(!cell(p)) return 0.0; ivec2 t=at(p); lit+=texelFetch(D,t,0).w; return temperature(texelFetch(A,t,0),texelFetch(B,t,0),texelFetch(C,t,0)); }
void main(){ ivec3 p=me(); if(!cell(p)){ oA=oB=oC=oD=vec4(0); return; } ivec2 t=at(p); vec4 a=texelFetch(A,t,0), b=texelFetch(B,t,0), c=texelFetch(C,t,0), d=texelFetch(D,t,0); float T=temperature(a,b,c), q=0.0;
  if(b.w>1e-3){ float lit=d.w, hot=T; hot=max(hot,Tat(p+ivec3(1,0,0),lit)); hot=max(hot,Tat(p-ivec3(1,0,0),lit)); hot=max(hot,Tat(p+ivec3(0,1,0),lit)); hot=max(hot,Tat(p-ivec3(0,1,0),lit)); hot=max(hot,Tat(p+ivec3(0,0,1),lit)); hot=max(hot,Tat(p-ivec3(0,0,1),lit));
    if(lit>0.0) hot=1e4; else for(int i=0;i<pilots;i++){ vec3 r=(vec3(p)+0.5)*h-pilot[i].xyz; if(dot(r,r)<pilot[i].w*pilot[i].w) hot=1e4; }
    float tau=min(min(h*h/2e-5, 0.4*h/sqrt(0.6666667*d.z+1e-12)), sqrt(2.0*h/9.81)); tau=1.0/(1.0/tau+texelFetch(SC,at(p),0).y*1e3/(1100.0*density(a,b,c))); q=react(a,b,c,T,hot,dt,tau,fuel,powderK)/dt; if(q!=0.0) T=temperature(a,b,c); }
  oA=a; oB=b; oC=c; oD=vec4(density(a,b,c),T,d.z,q); }`,
  force: head + speeds + small + `uniform sampler2D D,D1,F0,SM; uniform float a1,a0,rhoAir; layout(location=0) out vec4 oV; layout(location=1) out vec4 oF;
vec4 cl(sampler2D s,ivec3 p){ return texelFetch(s,at(clamp(p,ivec3(0),n-1)),0); }
void main(){ ivec3 p=me(); ivec3 X=ivec3(1,0,0),Y=ivec3(0,1,0),Z=ivec3(0,0,1); if(any(greaterThan(p,n))||p.z>n.z){ oV=oF=vec4(0); return; }
  vec3 c0=vel(p), s[19]; s[0]=c0; for(int d=0;d<3;d++){ ivec3 e=ivec3(d==0,d==1,d==2); s[1+6*d]=vel(p-e); s[2+6*d]=vel(p+e); s[3+6*d]=vel(p-2*e); s[4+6*d]=vel(p+2*e); s[5+6*d]=vel(p-3*e); s[6+6*d]=vel(p+3*e); }
  #define XM s[1]
  #define XP s[2]
  #define YM s[7]
  #define YP s[8]
  #define ZM s[13]
  #define ZP s[14]
  vec3 xy=vel(p-X+Y), xz=vel(p-X+Z), yx=vel(p-Y+X), yz=vel(p-Y+Z), zx=vel(p-Z+X), zy=vel(p-Z+Y);
  // what carries each speed: columns are the three faces x, y, z
  vec3 cu=vec3(c0.x, 0.25*(c0.y+XM.y+YP.y+xy.y), 0.25*(c0.z+XM.z+ZP.z+xz.z)), cv=vec3(0.25*(c0.x+YM.x+XP.x+yx.x), c0.y, 0.25*(c0.z+YM.z+ZP.z+yz.z)), cw=vec3(0.25*(c0.x+ZM.x+XP.x+zx.x), 0.25*(c0.y+ZM.y+YP.y+zy.y), c0.z);
  vec3 lap=XM+XP+YM+YP+ZM+ZP-6.0*c0, g=vec3(0); ivec3 mu=n+X-1-p, mv=n+Y-1-p, mw=n+Z-1-p; int lo=min(p.x,p.y); vec3 edge=vec3(min(lo,min(mu.x,min(mu.y,mu.z)))<4, min(lo,min(mv.x,min(mv.y,mv.z)))<4, min(lo,min(mw.x,min(mw.y,mw.z)))<4);
  for(int d=0;d<3;d++){ vec3 c=vec3(cu[d],cv[d],cw[d]), z=s[1+6*d], a=s[2+6*d], z2=s[3+6*d], a2=s[4+6*d], z3=s[5+6*d], a3=s[6+6*d];
    g-=(c*(45.0*(a-z)-9.0*(a2-z2)+a3-z3)+abs(c)*(20.0*c0-15.0*(a+z)+6.0*(a2+z2)-a3-z3+edge*5.0*(6.0*c0-4.0*(a+z)+a2+z2)))/(60.0*h); }
  float n0=nuOf(cl(D,p)), r0=cl(D1,p).x; vec4 m0=cl(SM,p); vec3 nn, rr; vec3 push, drag;
  for(int d=0;d<3;d++){ ivec3 e=ivec3(d==0,d==1,d==2); vec4 m=cl(SM,p-e); nn[d]=0.5*(n0+nuOf(cl(D,p-e))); rr[d]=2.0/(r0+cl(D1,p-e).x); push[d]=0.5*(m0[d]+m[d])*rr[d]; drag[d]=0.25*(m0.w+m.w); }
  g+=nn/(h*h)*lap; push.z+=9.81*(rhoAir*rr.z-1.0);
  vec3 v=(c0+dt*(a1*g+a0*texelFetch(F0,at(p),0).xyz+push))/(1.0+dt*drag*vec3(length(cu),length(cv),length(cw)));
  if(p.z==0) v.z=0.0; if(p.x==0&&wind>0.0) v.x=wind;
  if(cov.w>0.5&&cell(p)){ int i=inside(p); if(p.x>0&&inside(p-X)!=i) v.x=0.0; if(p.y>0&&inside(p-Y)!=i) v.y=0.0; if(cov.w<1.5&&p.z>0&&inside(p-Z)!=i) v.z=0.0; }
  oV=vec4(v,0); oF=vec4(g,0); }`,
  setup: head + `uniform sampler2D A,C,D1,V; uniform float wind,leak,p0; layout(location=0) out vec4 oK; layout(location=1) out vec4 oB;
void main(){ ivec3 p=me(); if(!cell(p)){ oK=oB=vec4(0); return; } ivec2 t=at(p); float r=texelFetch(D1,t,0).x, i2=1.0/(h*h), o=2.0*i2/r, a=0.0; vec3 k=vec3(0); int in_=inside(p);
  for(int d=0;d<3;d++){ ivec3 e=ivec3(d==0,d==1,d==2); if(p[d]>0){ k[d]=2.0*i2/(r+texelFetch(D1,at(p-e),0).x); if(cov.w>0.5&&!(d==2&&cov.w>1.5)&&inside(p-e)!=in_) k[d]*=leak; } else if(d<2&&!(d==0&&wind>0.0)) a+=o; if(p[d]==n[d]-1) a+=o; }
  vec4 s=texelFetch(A,t,0); float T=texelFetch(D1,t,0).y, m=dot(s,vec4(${ff(1 / W.O2)},${ff(1 / W.CO2)},${ff(1 / W.H2O)},${ff(1 / W.N2)}))+texelFetch(C,t,0).w, th=${ff(R)}*T*m/p0-1.0;
  vec3 v=texelFetch(V,t,0).xyz; float div=(texelFetch(V,at(p+ivec3(1,0,0)),0).x-v.x+texelFetch(V,at(p+ivec3(0,1,0)),0).y-v.y+texelFetch(V,at(p+ivec3(0,0,1)),0).z-v.z)/h;
  oK=vec4(k,a); oB=vec4((div-th/(1.0+th)/dt)/dt,0,0,0); }`,
  coarsen: head + `uniform sampler2D K; uniform ivec2 ts2; uniform int cols2; out vec4 o; vec4 f(ivec3 p){ return texelFetch(K,ivec2(p.x+ts2.x*(p.z%cols2),p.y+ts2.y*(p.z/cols2)),0); }
void main(){ ivec3 p=me(); if(!cell(p)){ o=vec4(0); return; } ivec3 e=2*p; vec4 a=f(e),b=f(e+ivec3(1,0,0)),c=f(e+ivec3(0,1,0)),d=f(e+ivec3(1,1,0)),a2=f(e+ivec3(0,0,1)),b2=f(e+ivec3(1,0,1)),c2=f(e+ivec3(0,1,1)),d2=f(e+ivec3(1,1,1));
  o=vec4(a.x+c.x+a2.x+c2.x, a.y+b.y+a2.y+b2.y, a.z+b.z+c.z+d.z, a.w+b.w+c.w+d.w+a2.w+b2.w+c2.w+d2.w)/16.0; }`,
  sweep: head + `uniform sampler2D X,K,B; uniform float w; uniform int mode; out vec4 o; float x(ivec3 p){ return texelFetch(X,at(p),0).x; } vec4 kk(ivec3 p){ return cell(p)?texelFetch(K,at(p),0):vec4(0); }
void main(){ ivec3 p=me(); if(!cell(p)){ o=vec4(0); return; } ivec2 t=at(p); vec4 k=texelFetch(K,t,0); float a=kk(p+ivec3(1,0,0)).x,b=kk(p+ivec3(0,1,0)).y,c=kk(p+ivec3(0,0,1)).z, x0=texelFetch(X,t,0).x, rhs=texelFetch(B,t,0).x, s=0.0;
  if(p.x>0) s+=k.x*x(p-ivec3(1,0,0)); if(p.x<n.x-1) s+=a*x(p+ivec3(1,0,0)); if(p.y>0) s+=k.y*x(p-ivec3(0,1,0)); if(p.y<n.y-1) s+=b*x(p+ivec3(0,1,0)); if(p.z>0) s+=k.z*x(p-ivec3(0,0,1)); if(p.z<n.z-1) s+=c*x(p+ivec3(0,0,1));
  float d=max(k.x+k.y+k.z+k.w+a+b+c,1e-12); o=vec4(mode==1 ? rhs-s+x0*d : x0+w*((s-rhs)/d-x0),0,0,0); }`,
  restrict: head + `uniform sampler2D X; uniform ivec2 ts2; uniform int cols2; out vec4 o; float f(ivec3 p){ return texelFetch(X,ivec2(p.x+ts2.x*(p.z%cols2),p.y+ts2.y*(p.z/cols2)),0).x; }
void main(){ ivec3 p=me(); if(!cell(p)){ o=vec4(0); return; } ivec3 e=2*p; float s=0.0; for(int i=0;i<8;i++) s+=f(e+ivec3(i&1,(i>>1)&1,i>>2)); o=vec4(s/8.0,0,0,0); }`,
  prolong: head + `uniform sampler2D X,Z; uniform ivec3 n2; uniform ivec2 ts2; uniform int cols2; out vec4 o; float z(int i,int j,int k){ return texelFetch(Z,ivec2(i+ts2.x*(k%cols2),j+ts2.y*(k/cols2)),0).x; }
void main(){ ivec3 p=me(); if(!cell(p)){ o=vec4(0); return; } ivec3 a=p/2, b=clamp(a+2*(p%2)-1,ivec3(0),n2-1);
  o=vec4(texelFetch(X,at(p),0).x+(27.0*z(a.x,a.y,a.z)+9.0*(z(b.x,a.y,a.z)+z(a.x,b.y,a.z)+z(a.x,a.y,b.z))+3.0*(z(b.x,b.y,a.z)+z(b.x,a.y,b.z)+z(a.x,b.y,b.z))+z(b.x,b.y,b.z))/64.0,0,0,0); }`,
  project: head + `uniform sampler2D X,K,V,D1; uniform float wind; out vec4 o; float x(ivec3 p){ return cell(p)?texelFetch(X,at(p),0).x:0.0; }
void main(){ ivec3 p=me(); vec4 v=texelFetch(V,at(p),0); if(p.z>n.z||any(greaterThan(p,n))){ o=vec4(0); return; } float d=dt*h, i2=2.0/(h*h); bool in_=cell(p); vec4 k=in_?texelFetch(K,at(p),0):vec4(0); float x0=in_?x(p):0.0;
  for(int a=0;a<3;a++){ ivec3 e=ivec3(a==0,a==1,a==2), q=p-e; if(in_){ if(p[a]>0) v[a]-=d*k[a]*(x0-x(q)); else if(a<2&&!(a==0&&wind>0.0)) v[a]-=d*i2/texelFetch(D1,at(p),0).x*x0; } else if(p[a]==n[a]&&cell(q)) v[a]+=d*i2/texelFetch(D1,at(q),0).x*x(q); }
  o=v; }`,
  derive: head + speeds + `uniform sampler2D D1; out vec4 o; vec3 mid(ivec3 p){ return vec3(vel(p).x+vel(p+ivec3(1,0,0)).x, vel(p).y+vel(p+ivec3(0,1,0)).y, vel(p).z+vel(p+ivec3(0,0,1)).z); }
void main(){ ivec3 p=me(); if(!cell(p)){ o=vec4(0); return; } vec3 s=(mid(p-ivec3(1,0,0))+mid(p+ivec3(1,0,0))+mid(p-ivec3(0,1,0))+mid(p+ivec3(0,1,0))+mid(p-ivec3(0,0,1))+mid(p+ivec3(0,0,1))-6.0*mid(p))/24.0; vec4 d=texelFetch(D1,at(p),0); o=vec4(d.xy,0.5*dot(s,s),d.w); }`,
  coarse: head + `uniform sampler2D A,V,D; uniform ivec3 m; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; ${small}
void main(){ ivec2 f=ivec2(gl_FragCoord.xy); ivec3 b=ivec3(f.x,f.y%m.y,f.y/m.y)*4; vec4 s=vec4(0), t=vec4(0), e=vec4(0,1,0,0); for(int i=0;i<64;i++){ ivec3 p=b+ivec3(i&3,(i>>2)&3,i>>4); ivec2 q=at(p); vec4 d=texelFetch(D,q,0); vec3 v=texelFetch(V,q,0).xyz; float y=texelFetch(A,q,0).x/d.x; s+=vec4(d.y,y,d.x,v.x)/64.0; t+=vec4(v.y/64.0,v.z/64.0,d.w*h*h*h,0); vec3 g=abs(v); e=vec4(max(e.x,d.y),min(e.y,y),max(e.z,g.x+g.y+g.z),max(e.w,nuOf(d))); } o0=s; o1=t; o2=e; }`,
  probe: head + `uniform sampler2D A,C,V,D,P; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ vec3 q=texelFetch(P,ivec2(gl_FragCoord.xy),0).xyz; ivec3 p=clamp(ivec3(floor(q/h)),ivec3(0),n-1); ivec2 t=at(p); vec4 d=texelFetch(D,t,0), a=texelFetch(A,t,0); vec3 v=texelFetch(V,t,0).xyz, w=vec3(texelFetch(V,at(p+ivec3(1,0,0)),0).x,texelFetch(V,at(p+ivec3(0,1,0)),0).y,texelFetch(V,at(p+ivec3(0,0,1)),0).z);
  float ox=0.0, least=1e9, r=1e9, T=0.0, fl=0.0; vec3 g=q/h-0.5, c=floor(g), f=g-c; for(int i=0;i<8;i++){ ivec3 e=ivec3(i&1,(i>>1)&1,i>>2); ivec2 u=at(clamp(ivec3(c)+e,ivec3(0),n-1)); float y=texelFetch(A,u,0).x; vec4 z=texelFetch(D,u,0); vec3 m=mix(1.0-f,f,vec3(e)); float k=m.x*m.y*m.z; T+=z.y*k; ox+=y/z.x*k; fl+=z.w*k; least=min(least,y); r=min(r,z.x); } o0=vec4(T,ox,r,0.5*(v.x+w.x)); o1=vec4(0.5*(v.yz+w.yz),least,fl); }`,
  fill: `#version 300 es
precision highp float; uniform vec4 a,b,c,d; layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC; layout(location=3) out vec4 oD; void main(){ oA=a; oB=b; oC=c; oD=d; }`
};
const quad = `#version 300 es
void main(){ gl_Position=vec4(vec2((gl_VertexID&1)*4-1,(gl_VertexID>>1)*4-1),0,1); }`;

function program(gl, v, f) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(o) + '\n' + s.split('\n').slice(0, 3).join('\n')); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = { at: gl.getUniformLocation(p, a.name), type: a.type }; } return { p, u }; }

class FireGasGPU {
  static make(gl, o) { if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null; try { const g = new FireGasGPU(gl, o); const e = gl.getError(); if (e || gl.isContextLost()) throw new Error('graphics error ' + e); return g; } catch (e) { FireGasGPU.why = e.message; return null; } }
  constructor(gl, o) {
    Object.assign(this, { nx: 48, ny: 48, nz: 72, h: 0.03, T: 293.15, p: 101325, wind: 0, cycles: 2 }, o); this.gl = gl; this.backend = 'graphics card'; this.blend32 = !!gl.getExtension('EXT_float_blend');
    this.fuel = { soot: 0.015, rad: 0.3, Tign: 600, Tcrit: 1700, powderK: 0 }; this.cover = null; this.leak = 0.01; this.pilot = []; this.air = Rx.air(this.T, this.p); this.rhoAir = Rx.density(this.air);
    const { nx, ny, nz } = this, c = Math.ceil(Math.sqrt((nz + 1) * (ny + 1) / (nx + 1))); this.lay = { n: [nx, ny, nz], ts: [nx + 1, ny + 1], cols: c, w: c * (nx + 1), h: Math.ceil((nz + 1) / c) * (ny + 1) };
    if (Math.max(this.lay.w, this.lay.h) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw new Error('grid too big for this card');
    this.made = []; this.fbs = new Map(); const t = (f = gl.RGBA32F, l = this.lay) => this.tex(l.w, l.h, f), pair = () => [t(), t()];
    this.A = pair(); this.B = pair(); this.C = pair(); this.V = pair(); this.F = pair(); this.D = pair(); this.D1 = t(); const sf = this.blend32 ? gl.RGBA32F : gl.RGBA16F; this.src = [t(sf), t(sf), t(sf), t(sf)];
    this.L = []; for (let x = nx, y = ny, z = nz; ;) { const l = this.L.length ? (k => ({ n: [x, y, z], ts: [x, y], cols: k, w: k * x, h: Math.ceil(z / k) * y }))(Math.ceil(Math.sqrt(z * y / x))) : this.lay; this.L.push({ ...l, K: t(gl.RGBA32F, l), x: t(gl.R32F, l), y: t(gl.R32F, l), b: t(gl.R32F, l) }); if (x % 2 || y % 2 || z % 2 || Math.min(x, y, z) < 4) break; x /= 2; y /= 2; z /= 2; }
    this.P = {}; for (const k of ['carry', 'burn', 'force', 'setup', 'coarsen', 'sweep', 'restrict', 'prolong', 'project', 'derive', 'coarse', 'probe', 'fill']) this.P[k] = program(gl, quad, S[k]); this.P.splat = program(gl, S.splatV, S.splatF);
    this.vao = gl.createVertexArray(); this.maxS = 6000; this.sdata = new Float32Array(this.maxS * 19); this.ns = 0; this.sbuf = gl.createBuffer(); this.svao = gl.createVertexArray(); gl.bindVertexArray(this.svao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sbuf); gl.bufferData(gl.ARRAY_BUFFER, this.sdata.byteLength, gl.DYNAMIC_DRAW); [[0, 3, 0], [1, 4, 3], [2, 4, 7], [3, 4, 11], [4, 4, 15]].forEach(([i, k, f]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, 76, f * 4); gl.vertexAttribDivisor(i, 1); }); gl.bindVertexArray(null);
    this.m = [nx >> 2, ny >> 2, nz >> 2]; const cw = this.m[0], ch = this.m[1] * this.m[2]; this.co = { w: cw, h: ch, t: [this.tex(cw, ch), this.tex(cw, ch), this.tex(cw, ch)] }; this.maxP = 2048; this.pr = { t: [this.tex(this.maxP, 1), this.tex(this.maxP, 1)], pos: this.tex(this.maxP, 1), data: new Float32Array(4 * this.maxP) }; this.reads = { co: this.reader([[cw, ch], [cw, ch], [cw, ch]]), pr: this.reader([[this.maxP, 1], [this.maxP, 1]]) };
    this.reset(); }
  tex(w, h, f) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f || gl.RGBA32F, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); t.id = this.made.length; t.w = w; t.h = h; this.made.push(t); return t; }
  target(ts) { const gl = this.gl, k = ts.map(t => t.id).join(); let f = this.fbs.get(k); if (!f) { f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error('this card cannot draw into 32-bit pictures (' + s + ')'); this.fbs.set(k, f); } gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, ts[0].w, ts[0].h); }
  set(P, o) { const gl = this.gl; let unit = 0; for (const k in o) { const u = P.u[k]; if (!u) continue; const v = o[k]; switch (u.type) { case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.at, unit++); break; case gl.FLOAT: gl.uniform1f(u.at, v); break; case gl.INT: gl.uniform1i(u.at, v); break; case gl.INT_VEC3: gl.uniform3iv(u.at, v); break; case gl.INT_VEC2: gl.uniform2iv(u.at, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); } } }
  run(k, to, o, l = this.lay) { const gl = this.gl, P = this.P[k], c = this.cover; gl.useProgram(P.p); this.target(to); this.set(P, { n: l.n, ts: l.ts, cols: l.cols, h: this.h, dt: this.dt, wind: this.wind, cov: c ? [c.x, c.y, c.r, c.open ? 2 : 1] : [0, 0, 0, 0], covz: c ? c.z1 : 0, cov0: c ? c.z0 : 0, ...o }); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  reset() { const gl = this.gl, a = this.air; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); this.dt = 0; for (const i of [0, 1]) { this.run('fill', [this.A[i], this.B[i], this.C[i], this.D[i]], { a: [...a.slice(0, 4)], b: [0, 0, 0, 0], c: [a[8], 0, 0, 0], d: [this.rhoAir, this.T, 0, 0] }); this.run('fill', [this.V[i], this.F[i]], { a: [this.wind, 0, 0, 0], b: [0, 0, 0, 0] }); } this.run('fill', [this.L[0].x], { a: [0, 0, 0, 0] });
    this.time = 0; this.steps = 0; this.dt0 = 0; this.fast = Math.abs(this.wind) + 0.01; this.nuMax = 2e-5; this.last = null; this.lastP = null; this.power = 0; this.age = 0; for (const r of Object.values(this.reads)) r.drop = true; }
  clearSources() { this.ns = 0; }
  splat(x, y, z, a) { if (this.ns >= this.maxS) return; const d = this.sdata, o = 19 * this.ns++; d[o] = x; d[o + 1] = y; d[o + 2] = z; for (let i = 0; i < 16; i++) d[o + 3 + i] = a[i]; d[o + 10] *= 1e-6; d[o + 11] *= 1e-6; d[o + 12] *= 1e-3; }
  drawSources() { const gl = this.gl; this.target(this.src); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (!this.ns) return; const P = this.P.splat; gl.useProgram(P.p); this.set(P, { n: this.lay.n, ts: this.lay.ts, cols: this.lay.cols, h: this.h, size: [this.lay.w, this.lay.h] }); gl.bindVertexArray(this.svao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sdata, 0, 19 * this.ns); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.POINTS, 0, 8, this.ns); gl.disable(gl.BLEND); gl.bindVertexArray(null); }
  maxdt(cfl = 0.5) { const h = this.h, m = this.fast * (1 + 0.02 * this.age) + 0.5 * Math.sqrt(9.81 * h) + 40 * this.age * this.dt0;     /* the reading is age steps old: hot gas may have sped up since, by up to about 4 g */ return Math.min(cfl * h / m, h * h / (16 * this.nuMax), Math.sqrt(h / G) * 0.35); }
  step(dt) {
    const gl = this.gl, { A, B, C, V, F, D, D1, L, src, air } = this; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); this.dt = dt; this.drawSources(); const r = this.dt0 ? dt / this.dt0 : 0, f = this.fuel;
    this.run('carry', [A[1], B[1], C[1]], { A: A[0], B: B[0], C: C[0], V: V[0], D: D[0], SA: src[0], SB: src[1], SC: src[2], airA: [...air.slice(0, 4)], airC: [air[8], 0, 0, 0] });
    const pl = new Float32Array(32); this.pilot.slice(0, 8).forEach((p, i) => pl.set(p, 4 * i));
    this.run('burn', [A[0], B[0], C[0], D1], { A: A[1], B: B[1], C: C[1], D: D[0], SC: src[2], fuel: [f.soot, f.rad, f.Tign, f.Tcrit], powderK: f.powderK, pilot: pl, pilots: Math.min(8, this.pilot.length) });
    this.run('force', [V[1], F[1]], { V: V[0], D: D[0], D1, F0: F[0], SM: src[3], a1: 1 + 0.5 * r, a0: -0.5 * r, rhoAir: this.rhoAir }); F.reverse();
    this.run('setup', [L[0].K, L[0].b], { A: A[0], C: C[0], D1, V: V[1], leak: this.cover && this.cover.open ? 0.05 : this.leak, p0: this.p });
    for (let q = 1; q < L.length; q++) this.run('coarsen', [L[q].K], { K: L[q - 1].K, ts2: L[q - 1].ts, cols2: L[q - 1].cols }, L[q]);
    for (let c = 0; c < this.cycles * (this.cover && this.cover.open ? 2 : 1); c++) this.cycle(0);
    this.run('project', [V[0]], { X: L[0].x, K: L[0].K, V: V[1], D1 }); this.run('derive', [D[1]], { V: V[0], D1 }); D.reverse();
    this.time += dt; this.steps++; this.dt0 = dt; this.age++; }
  sweep(l, w) { this.run('sweep', [l.y], { X: l.x, K: l.K, B: l.b, w, mode: 0 }, l); const t = l.x; l.x = l.y; l.y = t; }
  cycle(q) { const l = this.L[q], w = [1.1, 0.7]; if (q === this.L.length - 1) { const m = Math.max(...l.n), k = m > 12 ? 4 * m : 12; for (let i = 0; i < k; i++) this.sweep(l, w[i % 2]); return; } this.sweep(l, w[0]); this.sweep(l, w[1]); this.run('sweep', [l.y], { X: l.x, K: l.K, B: l.b, w: 0, mode: 1 }, l); const c = this.L[q + 1];
    this.run('restrict', [c.b], { X: l.y, ts2: l.ts, cols2: l.cols }, c); this.run('fill', [c.x], { a: [0, 0, 0, 0] }); this.cycle(q + 1); this.run('prolong', [l.y], { X: l.x, Z: c.x, n2: c.n, ts2: c.ts, cols2: c.cols }, l); const t = l.x; l.x = l.y; l.y = t; this.sweep(l, w[1]); this.sweep(l, w[0]); }
  /* ---------- reading back without waiting ---------- */
  reader(sizes) { const gl = this.gl; return { sizes, bufs: sizes.map(([w, h]) => { const b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 16, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); return b; }), out: sizes.map(([w, h]) => new Float32Array(w * h * 4)), sync: null }; }
  ask(r, texs, tag) { const gl = this.gl; this.target(texs); r.sizes.forEach(([w, h], i) => { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.bufs[i]); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, 0); }); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); r.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); r.tag = tag; r.drop = false; gl.flush(); }
  got(r, wait) { const gl = this.gl; if (!r.sync) return false; if (!wait) { const s = gl.clientWaitSync(r.sync, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return false; } gl.deleteSync(r.sync); r.sync = null; if (r.drop) return false; r.bufs.forEach((b, i) => { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, r.out[i]); }); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); return true; }
  /* a new grid of still air may meet hot wood: for the first 0.3 s wait for every reading, because a late one lets the step grow too long */
  get wait() { return this.time < 0.3; }
  coarse(again) { const r = this.reads.co, [X, Y, Z] = this.m; if (this.got(r, again)) { const f = this.cf ||= new Float32Array(8 * X * Y * Z), level = new Float64Array(Z), [a, b, c] = r.out; let Tmax = 0, O2 = 1, u = 0, nu = 0; for (let i = 0; i < X * Y * Z; i++) { for (let q = 0; q < 4; q++) { f[8 * i + q] = a[4 * i + q]; f[8 * i + 4 + q] = b[4 * i + q]; } level[i / (X * Y) | 0] += b[4 * i + 2]; Tmax = Math.max(Tmax, c[4 * i]); O2 = Math.min(O2, c[4 * i + 1]); u = Math.max(u, c[4 * i + 2]); nu = Math.max(nu, c[4 * i + 3]); }
      if (!isFinite(Tmax + u) || u > 1e3) this.broken = true; this.fast = Math.max(u, 1e-3); this.nuMax = Math.max(nu, 1.5e-5); this.age = this.steps - r.tag; this.power = level.reduce((p, q) => p + q, 0); this.last = { nx: X, ny: Y, nz: Z, h: 4 * this.h, f, level, Tmax, O2min: O2 * 100 / 1.107 }; }
    if (!r.sync) { this.run('coarse', this.co.t, { A: this.A[0], V: this.V[0], D: this.D[0], m: this.m }); this.ask(r, this.co.t, this.steps); if (this.wait && !again) return this.coarse(true); } return this.last; }
  probe(pts, m, out, again) { const gl = this.gl, r = this.reads.pr; if (this.got(r, again)) { const [a, b] = r.out; this.lastP = { m: r.tag, a, b }; } const l = this.lastP; if (l && l.m === m) for (let i = 0; i < m; i++) for (let q = 0; q < 4; q++) { out[8 * i + q] = l.a[4 * i + q]; out[8 * i + 4 + q] = l.b[4 * i + q]; } else out.fill(0, 0, 8 * m);
    if (!r.sync && m) { const k = Math.min(m, this.maxP); this.pr.data.set(pts.subarray(0, 4 * k)); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.pr.pos); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.maxP, 1, gl.RGBA, gl.FLOAT, this.pr.data); this.run('probe', this.pr.t, { A: this.A[0], C: this.C[0], V: this.V[0], D: this.D[0], P: this.pr.pos }); this.ask(r, this.pr.t, m); if (this.wait && !again) return this.probe(pts, m, out, true); } return out; }
  /* tests only: a whole field, waiting for it. Returns values in the order of gas.js */
  field(t, ch) { const gl = this.gl, { w, h, ts, cols } = this.lay, d = new Float32Array(4 * w * h), { nx, ny, nz } = this, o = new Float64Array(nx * ny * nz); this.target([t]); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, d); let c = 0; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) o[c++] = d[4 * (i + ts[0] * (k % cols) + w * (j + ts[1] * (k / cols | 0))) + ch]; return o; }
  load(cpu) { const gl = this.gl, { w, h, ts, cols } = this.lay, { nx, ny, nz } = this, put = (t, get, ex) => { const d = new Float32Array(4 * w * h); for (let k = 0; k < nz + ex; k++) for (let j = 0; j < ny + ex; j++) for (let i = 0; i < nx + ex; i++) { const e = 4 * (i + ts[0] * (k % cols) + w * (j + ts[1] * (k / cols | 0))), v = get(i, j, k); for (let q = 0; q < 4; q++) d[e + q] = v[q]; } gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, d); };
    const c = (i, j, k) => i + nx * (j + ny * k), e = (i, j, k) => cpu.V0 + i + cpu.PX * j + cpu.PXY * k, s = cpu.s; put(this.A[0], (i, j, k) => [0, 1, 2, 3].map(q => s[q][c(i, j, k)]), 0); put(this.B[0], (i, j, k) => [4, 5, 6, 7].map(q => s[q][c(i, j, k)]), 0); put(this.C[0], (i, j, k) => [8, 9, 10, 11].map(q => s[q][c(i, j, k)]), 0); put(this.D[0], (i, j, k) => [cpu.rho[c(i, j, k)], cpu.Tc[c(i, j, k)], cpu.ks[c(i, j, k)], cpu.q[c(i, j, k)]], 0);
    put(this.V[0], (i, j, k) => [cpu.u[e(i, j, k)], cpu.v[e(i, j, k)], cpu.w[e(i, j, k)], 0], 1); put(this.F[0], (i, j, k) => [cpu.F0[0][e(i, j, k)], cpu.F0[1][e(i, j, k)], cpu.F0[2][e(i, j, k)], 0], 1); this.dt0 = cpu.dt0; const x = cpu.mg.L[0].x, d = new Float32Array(w * h); for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) d[i + ts[0] * (k % cols) + w * (j + ts[1] * (k / cols | 0))] = x[c(i, j, k)]; gl.bindTexture(gl.TEXTURE_2D, this.L[0].x); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.FLOAT, d); }
  free() { const gl = this.gl; for (const t of this.made) gl.deleteTexture(t); for (const f of this.fbs.values()) gl.deleteFramebuffer(f); for (const p of Object.values(this.P)) gl.deleteProgram(p.p); for (const r of Object.values(this.reads)) r.bufs.forEach(b => gl.deleteBuffer(b)); gl.deleteBuffer(this.sbuf); }
}
FireGasGPU.program = program; FireGasGPU.quad = quad;
if (typeof module === 'object' && module.exports) module.exports = FireGasGPU; else root.FireGasGPU = FireGasGPU;
})(typeof globalThis !== 'undefined' ? globalThis : this);
