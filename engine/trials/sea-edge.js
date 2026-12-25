/* The comparison behind the two sea edges, kept so it can be rerun. Nothing loads this file. It reads water.js as it was at 80d99a5.
   'mix' is now the engine's 'sea' and 'calm' its 'ocean'.
     node engine/trials/sea-edge.js        (about 20 minutes: the 960 lakes are slow; add "quick" to skip them)
   old   the edge as it was: the sea's level, and the water's own speed copied outside
   mix   water running out: the level is held, and the speed is what the wave that reaches the edge gives, u + 2 sqrt(g h) (exact for these equations
         where the edge is slower than its waves). Water running in: still sea outside, so it starts from rest
   calm  still sea outside, always: a wave runs out and is gone, but a river has to pile up before it can push into the sea
   The exact answers: 8/27 h sqrt(g h), Ritter's flow of still water onto dry ground (also used in water.js); 0 for still water; the open sea sends nothing back */
const G=9.81,fs=require('fs'),path=require('path'),src=require('child_process').execSync('git show 80d99a5:engine/water.js',{cwd:__dirname,encoding:'utf8',maxBuffer:1e8});
const LEVEL="else if (kind === 3) ho = Math.max(0, this.seaLevel - zi);",END="    if (kind === 0 || (kind === 1 && ui < 0)) F = 0; rim.push";for(const a of [LEVEL,END])if(src.split(a).length!==2)throw new Error('water.js has changed: '+a);
const make=s=>{const m={exports:{}};new Function('module','exports',s)(m,m.exports);return m.exports};
const M={old:make(src),mix:make(src.replace(LEVEL,"else if (kind === 3) { ho = Math.max(0, this.seaLevel - zi); if (ui < 0) uo = 0; }").replace(END,()=>"    if (kind === 3 && ui >= 0 && hi > 0 && ho > 0) { const us = ui + 2 * (ci - co); if (Math.abs(us) < co && ui < ci) { F = ho * us; M = F * us + Po; } }\n"+END)),calm:make(src.replace(LEVEL,"else if (kind === 3) { ho = Math.max(0, this.seaLevel - zi); uo = 0; }"))};
const V=Object.keys(M),e1={north:'wall',south:'wall'};
const row=(n,f)=>console.log(n.padEnd(58),V.map(k=>{const r=f(M[k]);return (typeof r==='number'?r.toPrecision(3):r).padStart(14)}).join(''));
console.log(''.padEnd(58),V.map(k=>k.padStart(14)).join(''));
// 1 a hump running out through the sea edge: what comes back, against its own height just before
for(const sg of [1,-1])for(const L of [6,40])for(const H of [10])row(`${sg>0?'crest':'trough'} ${L} cells wide, ${H} m deep: comes back, share`,W=>{const n=400,cell=20,c=Math.sqrt(G*H),a=0.05*sg,x0=n-3*L-10,h=[],u=[];for(let j=0;j<2;j++)for(let i=0;i<n;i++){const y=a*Math.exp(-(((i-x0)/(L/2))**2));h.push(H+y);u.push(y*Math.sqrt(G/H))}
 const w=new W({nx:n,ny:2,cell,z:-H,h,u,manning:0,edges:{west:'open',east:'sea',...e1},seaLevel:0,still:0});w.advance((n-x0+3*L+10)*cell/c);let m=0;for(let i=0;i<n-4;i++){const v=w.h[i]-H;if(Math.abs(v)>Math.abs(m))m=v}
 const q=new W({nx:2*n,ny:2,cell,z:-H,h:[0,1].flatMap(j=>Array.from({length:2*n},(_,i)=>H+a*Math.exp(-(((i-x0)/(L/2))**2)))),u:[0,1].flatMap(j=>Array.from({length:2*n},(_,i)=>a*Math.exp(-(((i-x0)/(L/2))**2))*Math.sqrt(G/H))),manning:0,edges:'wall',seaLevel:0,still:0});q.advance(w.time);let p=0;for(let i=0;i<2*n;i++)p=Math.max(p,Math.abs(q.h[i]-H));return m/p*sg});
// 2 small still lakes
if(process.argv[2]!=='quick')row('small still lakes that start moving in 40 h, of 960',W=>{let s=5,bad=0,worst=0;const r=()=>(s=(s*48271)%2147483647)/2147483647;for(const [nx,ny] of [[2,2],[3,2],[3,3],[4,3]])for(const e of ['sea',{west:'sea',east:'wall',...e1},{west:'sea',north:'sea',east:'wall',south:'wall'},{west:'sea',east:'sea',...e1}])for(let q=0;q<60;q++){const H=Array.from({length:nx*ny},()=>r()<.2?-1:+(6*r()**1.5).toFixed(1)),w=new W({nx,ny,cell:128,z:H.map(v=>-v),h:H.map(v=>Math.max(0,v)),manning:0,edges:e,seaLevel:0,still:0});w.wake();while(w.time<144000)w.advance(3600);let m=0;for(let c=0;c<w.n;c++)if(w.h[c]>.02)m=Math.max(m,w.speed(c));if(m>1e-9)bad++;worst=Math.max(worst,m)}return bad+' ('+worst.toFixed(2)+')'});
// 3 dry ground 3 m below the sea, 20 s: over Ritter
for(const s of [0,0.2])row('dry ground 3 m below sea, water in 20 s, over exact'+(s?' (0.2 s steps)':''),W=>{const n=20,w=new W({n,cell:50,z:-3,h:0,manning:0,seaLevel:0,edges:{west:'sea',east:'wall',...e1}});while(w.time<20-1e-9)w.step(Math.min(s||1e9,20-w.time));return w.volume()/(8/27*3*Math.sqrt(G*3)*20*1000)});
// 4 a river into the sea: how far the level at the edge stands above the sea
row('river 1 m/s, 10 m deep, into the sea: level at mouth, m',W=>{const n=200,q=10,S=q*q*0.03**2/10**(10/3),w=new W({nx:n,ny:2,cell:50,z:[0,1].flatMap(()=>Array.from({length:n},(_,i)=>-10+S*50*(n-1-i))),h:10,u:1,manning:.03,edges:{west:'wall',east:'sea',...e1},seaLevel:0});w.addSpring(0,0,q*100,[0,n]);w.advance(40*3600);return w.h[n-1]+w.z[n-1]});
// 5 an empty bay fills
row('empty bay fills: level after 5.6 h, m from the sea',W=>{const n=40,w=new W({nx:n,ny:n,cell:20,z:Float64Array.from({length:n*n},(_,c)=>-5+(c%n)*.3),edges:{west:'sea',east:'wall',...e1},seaLevel:2});w.advance(20000);let m=0;for(let c=0;c<w.n;c++)if(w.h[c]>.01)m=Math.max(m,Math.abs(w.z[c]+w.h[c]-2));return m});
// 6 tide: level raised 1 m outside, a bay 4 km long
row('bay 4 km long, sea raised 0.5 m: level after 1 h, m',W=>{const n=80,w=new W({nx:n,ny:2,cell:50,z:-10,h:10,manning:.03,edges:{west:'sea',east:'wall',...e1},seaLevel:.5});w.advance(3600);return (w.volume()/(n*2*2500)-10)});
