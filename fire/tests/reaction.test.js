/* reaction.test.js: node tests/reaction.test.js. 1. fits the straight heat-capacity lines again from the Shomate equations and compares them with reaction.js. 2. one cell burns: atoms, mass and energy. 3. what puts flames out, against measurements.
   The Shomate constants were typed from memory of the NIST Chemistry WebBook, whose site was closed to the build session. Check them there. */
const F = require('../reaction.js'); let bad = 0; const ok = (n, v, lim) => { const g = Math.abs(v) <= lim; if (!g) bad++; console.log((g ? 'pass ' : 'FAIL ') + n, (+v).toPrecision(3)); };
const S={O2:[[700,[31.32234,-20.23531,57.86644,-36.50624,-0.007374]],[2000,[30.03235,8.772972,-3.988133,0.788313,-0.741599]],.031998],
CO2:[[1200,[24.99735,55.18696,-33.69137,7.948387,-0.136638]],[6000,[58.16639,2.720074,-0.492289,0.038844,-6.447293]],.04401],
H2O:[[1700,[30.09200,6.832514,6.793435,-2.534480,0.082139]],[6000,[41.96426,8.622053,-1.499780,0.098119,-11.15764]],.018015],
N2:[[500,[28.98641,1.853978,-9.647459,16.63537,0.000117]],[2000,[19.50583,19.88705,-8.598535,1.369784,0.527601]],.028014],
fuel:[[1200,[-6.387880,184.4019,-112.9718,28.49593,0.315540]],[6000,[106.5104,13.73260,-2.628481,0.174595,-26.14469]],.028054]};
for(const k in S){const [a,b,W]=S[k];const cp=T=>{const c=T<=a[0]?a[1]:b[1],t=T/1000;return (c[0]+c[1]*t+c[2]*t*t+c[3]*t**3+c[4]/t/t)/W};
let h=0;const P=[];for(let T=298.15;T<2000;T+=1){h+=cp(T+.5);if(T>330)P.push([T+1,h])}
// h = a (T-T0)+ b/2 (T²-T0²); relative-weighted
let s=[0,0,0,0,0];for(const[T,h]of P){const x=T-298.15,y=(T*T-298.15**2)/2,w=1/h/h;s[0]+=w*x*x;s[1]+=w*x*y;s[2]+=w*y*y;s[3]+=w*x*h;s[4]+=w*y*h}
const d=s[0]*s[2]-s[1]**2,A=(s[3]*s[2]-s[4]*s[1])/d,B=(s[0]*s[4]-s[1]*s[3])/d;let m=0;for(const[T,h]of P)m=Math.max(m,Math.abs((A*(T-298.15)+B*(T*T-298.15**2)/2)/h-1));
ok(k + ' line against the one in use, a', A / F.cp[k][0] - 1, 2e-3); ok(k + ' b', B / F.cp[k][1] - 1, 2e-3); console.log('     worst misfit of the enthalpy, %', (m * 100).toFixed(1)); }
{ // one cell with every species in it
  const s = F.air(400); s[1] = 0.05; s[2] = 0.03; s[4] = 0.02; s[5] = 0.004; s[6] = 0.006; s[7] = 0.9e6; s[9] = 1e-3; s[10] = 1e-3; s[11] = 0.6; s[8] = F.heatAt(s, 400);
  const sum = s => ({ C: s[4] + s[9] + s[1] / (44.01 / 12.011), H: s[5] + s[2] / (18.015 / 2.016), O: s[0] + s[6] + s[1] * (1 - 12.011 / 44.01) + s[2] * (1 - 2.016 / 18.015), mass: F.density(s), energy: s[8] - F.H0.reduce((t, h, i) => t + h * s[i], 0) + s[7] + s[9] * F.sootHeat }), a = sum(s), q = F.react(s, 400, 1e4, 0.01, { tau: 0.01, soot: 0.03, rad: 0.3, Tign: 600, Tcrit: 1000, powderK: 0 }), b = sum(s); b.energy += 0.3 * q; ok('it burned', q > 0 ? 0 : 1, 0); for (const k in a) ok(k + ' kept in one cell', b[k] / a[k] - 1, 1e-12); }
{ // extinction with nothing flowing: heptane 44.6 MJ/kg and wood gas
  const out = (dil, Tc, f) => { for (let x = 0; x < 0.7; x += 0.0005) { const T = dil === 2 ? 373 : 298, s = F.air(T), n = F.moles(s); for (let i = 0; i < 11; i++) s[i] *= 1 - x; s[dil] += x * n * [0, F.W.CO2, F.W.H2O, F.W.N2][dil]; const need = (44.01 / 12.011 - 1) * f[0] + (18.015 / 2.016 - 1) * f[1] - f[2], m = s[0] / need; s[4] = m * f[0]; s[5] = m * f[1]; s[6] = m * f[2]; s[7] = m * f[3]; s[11] = m / f[4]; s[8] = F.heatAt(s, T); if (!F.react(s, T, 1e4, 1e-3, { tau: 1, soot: 0, rad: 0, Tign: 0, Tcrit: Tc, powderK: 0 })) return x * 100; } }, hep = [0.8391, 0.1609, 0, 44.6e6, 0.1002];
  console.log('Heptane goes out at: CO2', out(1, 1905, hep).toFixed(1), '% (measured 19.2, the fit); N2', out(3, 1905, hep).toFixed(1), '% (measured 30); steam', out(2, 1905, hep).toFixed(1), '%'); }
process.exit(bad ? 1 : 0);
