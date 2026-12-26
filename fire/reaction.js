/* reaction.js: the combustion step of the Fire simulator, on its own so that a full chemical reaction sim can replace it.
   No page code, no libraries. Page: <script src>, global FireReaction. Node: require. Runs one cell at a time on the CPU; glsl is the same step for the graphics card.

   WHAT A CELL HOLDS, all per cubic meter, in this order:
     0 O2, 1 CO2, 2 H2O vapor, 3 N2 (kg)
     4 C, 5 H, 6 O that sit in fuel gas (kg), 7 the heat that fuel gas can still give (J)
     8 sensible heat (J), 9 soot (kg), 10 extinguishing powder (kg), 11 fuel gas (mol)
   Fuel gas is stored as its atoms, so wood gas, oil vapor and alcohol can mix in one flame and the atoms still add up exactly.

   THE REACTION (one step):  fuel + O2 -> CO2 + H2O + soot + heat
     C burns with 32/12 of its mass in O2, H with 8 times its mass, and the O already in the fuel counts as O2.
   HOW FAST: as fast as fuel and air mix below the size of a cell: the scarcer one is used up with a time tau
     (NIST's Fire Dynamics Simulator, Technical Reference Guide, NIST SP 1018-1, combustion chapter).
   WHETHER: 1. a cell or one touching it must hold a flame already, or be as hot as the fuel's ignition temperature;
        and burning all it can must warm the whole cell past that temperature, or the gas is too thin for a flame to live in;
     2. the part that would burn, fuel and air in exact balance with everything mixed into that air, must reach the critical flame temperature.
     Rule 2 is what makes CO2, steam, burnt air or cold put a flame out: they are heat to be warmed up.
   Powder: a fit. It raises the critical temperature in proportion to its share, see powderK. */
(function (root) {
'use strict';
const N = 12, W = { O2: 0.031998, CO2: 0.04401, H2O: 0.018015, N2: 0.028014 }, R = 8.314462, T0 = 298.15;
const names = ['O2', 'CO2', 'H2O', 'N2', 'fuel C', 'fuel H', 'fuel O', 'fuel heat', 'heat', 'soot', 'powder', 'fuel mol'];
/* Heat capacity of each gas as a straight line a + b T, J/(kg K): least squares on the enthalpy of the NIST Chemistry WebBook's Shomate equations, 300 to 2000 K.
   tests/reaction.test.js fits them again and prints the misfit. Fuel gas borrows ethylene's line. Soot: graphite, held even. Powder: baking soda's solid, held even. */
const cp = {
  O2: [869.5, 0.2034], CO2: [783.1, 0.4201], H2O: [1649.3, 0.6347], N2: [973.2, 0.1830], fuel: [1058.9, 2.1717], soot: [1700, 0], powder: [1040, 0]
};
const kinds = ['O2', 'CO2', 'H2O', 'N2', 'fuel', 'fuel', 'fuel', null, null, 'soot', 'powder', null];
const A = kinds.map(k => k ? cp[k][0] : 0), B = kinds.map(k => k ? cp[k][1] : 0), H0 = A.map((a, i) => a * T0 + B[i] * T0 * T0 / 2);   // H0: sensible heat at 25 C
const CC = 44.01 / 12.011, OC = CC - 1, HW = 18.015 / 2.016;       // kg of CO2 per kg of C, O2 per kg of C, water per kg of H
const sootHeat = 32.8e6;                       // J/kg, carbon to CO2
const h = (i, T) => A[i] * T + B[i] * T * T / 2;
const density = (s, c = 0, n = 1) => s[c] + s[c + n] + s[c + 2 * n] + s[c + 3 * n] + s[c + 4 * n] + s[c + 5 * n] + s[c + 6 * n] + s[c + 9 * n] + s[c + 10 * n];
const moles = s => s[0] / W.O2 + s[1] / W.CO2 + s[2] / W.H2O + s[3] / W.N2 + s[11];
function temperature(s) { let a = 0, b = 0; for (let i = 0; i < 11; i++) { a += s[i] * A[i]; b += s[i] * B[i]; } return a > 0 ? 2 * s[8] / (a + Math.sqrt(Math.max(a * a + 2 * b * s[8], 0))) : 0; }
const heatAt = (s, T) => { let e = 0; for (let i = 0; i < 11; i++) e += s[i] * h(i, T); return e; };
function air(T, p = 101325) { const s = new Float64Array(N), y = 0.2314, w = 1 / (y / W.O2 + (1 - y) / W.N2), rho = p * w / (R * T); s[0] = rho * y; s[3] = rho * (1 - y); s[8] = heatAt(s, T); return s; }
/* One cell for dt seconds. s: the 12 numbers, changed in place. T: its temperature, hot: the warmest of it and its six neighbors.
   o: { tau, soot (kg per kg of fuel burned), rad (share of the heat radiated away), Tign, Tcrit, powderK }. Returns heat released, J/m3. */
function react(s, T, hot, dt, o) {
  const fm = s[4] + s[5] + s[6]; if (!(fm > 1e-9) || !(s[0] > 1e-9) || hot < o.Tign) return 0;
  const ys = Math.min(o.soot, 0.9 * Math.max(s[4], 0) / fm), need = OC * (s[4] - ys * fm) + (HW - 1) * s[5] - s[6]; if (need < 1e-9) return 0;
  const q = s[7] - ys * fm * sootHeat, use = Math.min(1, need / s[0]), f = Math.min(1, s[0] / need);        // use: share of the air, f: share of the fuel in the balanced pocket
  if (T < o.Tign) { let a = 0, b = 0; for (let i = 0; i < 11; i++) { a += s[i] * A[i]; b += s[i] * B[i]; } if (s[8] + f * q < o.Tign * (a + 0.5 * b * o.Tign)) return 0; }
  // products of the pocket at the critical temperature against what it brings along
  const c = f * (s[4] - ys * fm) * CC, w = f * s[5] * HW, Tc = o.Tcrit * (1 + o.powderK * Math.max(s[10], 0) / density(s));
  let have = f * q, want = 0; const d = x => A[x] * (Tc - T) + B[x] * (Tc * Tc - T * T) / 2, z = x => h(x, T) - H0[x];
  want += (use * s[1] + c) * d(1) + (use * s[2] + w) * d(2) + use * s[3] * d(3) + use * s[10] * d(10) + use * s[9] * d(9);
  have += f * fm * z(4) + (use * s[0]) * z(0) - c * z(1) - w * z(2);
  if (have < want) return 0;
  const x = f * (1 - Math.exp(-dt / o.tau)), dC = x * s[4], dS = x * ys * fm, dH = x * s[5], dO = x * s[6], dq = x * q, dCO2 = (dC - dS) * CC, dW = dH * HW, dO2 = dCO2 + dW + dS - dC - dH - dO;
  // the heat of combustion holds at 25 C, so the warmth of what vanished and what appeared is moved with it
  s[8] += (1 - o.rad) * dq + dCO2 * H0[1] + dW * H0[2] + dS * H0[9] - dO2 * H0[0] - (dC + dH + dO) * H0[4];
  s[0] -= dO2; s[1] += dCO2; s[2] += dW; s[4] -= dC; s[5] -= dH; s[6] -= dO; s[7] -= x * s[7]; s[9] += dS; s[11] -= x * s[11];
  return dq;
}
const f = x => { const t = String(x); return /[.e]/.test(t) ? t : t + '.0'; }, v4 = (a, i) => `vec4(${f(a[i])},${f(a[i + 1])},${f(a[i + 2])},${f(a[i + 3])})`;
const glsl = `
const vec4 A0=${v4(A, 0)}, B0=${v4(B, 0)}, HA=${v4(H0, 0)};
const float AF=${f(A[4])}, BF=${f(B[4])}, HF=${f(H0[4])}, AS=${f(A[9])}, HS=${f(H0[9])}, AP=${f(A[10])};
float density(vec4 a, vec4 b, vec4 c){ return a.x+a.y+a.z+a.w+b.x+b.y+b.z+c.y+c.z; }
float moles(vec4 a, vec4 c){ return dot(a, vec4(${f(1 / W.O2)},${f(1 / W.CO2)},${f(1 / W.H2O)},${f(1 / W.N2)}))+c.w; }
float temperature(vec4 a, vec4 b, vec4 c){ float m=b.x+b.y+b.z, p=dot(a,A0)+m*AF+c.y*AS+c.z*AP, q=dot(a,B0)+m*BF; return p>0.0 ? 2.0*c.x/(p+sqrt(max(p*p+2.0*q*c.x,0.0))) : 0.0; }
float d0(int i,float T,float U){ return A0[i]*(U-T)+0.5*B0[i]*(U*U-T*T); }
// o1 = soot, rad, Tign, Tcrit. Returns heat released, J/m3
float react(inout vec4 a, inout vec4 b, inout vec4 c, float T, float hot, float dt, float tau, vec4 o1, float powderK){
  float fm=b.x+b.y+b.z; if(!(fm>1e-9)||!(a.x>1e-9)||hot<o1.z) return 0.0;
  float ys=min(o1.x,0.9*max(b.x,0.0)/fm), need=${OC}*(b.x-ys*fm)+${HW - 1}*b.y-b.z; if(need<1e-9) return 0.0;
  float q=b.w-ys*fm*${f(sootHeat)}, use=min(1.0,need/a.x), f=min(1.0,a.x/need), rho=density(a,b,c);
  if(T<o1.z && c.x+f*q<o1.z*(dot(a,A0)+fm*AF+c.y*AS+c.z*AP+0.5*o1.z*(dot(a,B0)+fm*BF))) return 0.0;
  float cc=f*(b.x-ys*fm)*${CC}, w=f*b.y*${HW}, Tc=o1.w*(1.0+powderK*max(c.z,0.0)/max(rho,1e-9));
  float want=(use*a.y+cc)*d0(1,T,Tc)+(use*a.z+w)*d0(2,T,Tc)+use*a.w*d0(3,T,Tc)+use*(c.z*AP+c.y*AS)*(Tc-T);
  float have=f*q+f*fm*(AF*T+0.5*BF*T*T-HF)+use*a.x*d0(0,${f(T0)},T)-cc*d0(1,${f(T0)},T)-w*d0(2,${f(T0)},T);
  if(have<want) return 0.0;
  float x=f*(1.0-exp(-dt/tau)), dC=x*b.x, dS=x*ys*fm, dH=x*b.y, dO=x*b.z, dq=x*q, dCO=(dC-dS)*${CC}, dW=dH*${HW}, dO2=dCO+dW+dS-dC-dH-dO;
  c.x+=(1.0-o1.y)*dq+dCO*HA.y+dW*HA.z+dS*HS-dO2*HA.x-(dC+dH+dO)*HF;
  a.x-=dO2; a.y+=dCO; a.z+=dW; b-=vec4(dC,dH,dO,x*b.w); c.y+=dS; c.w-=x*c.w; return dq; }
`;
const api = { N, W, R, T0, names, cp, A, B, H0, h, sootHeat, density, moles, temperature, heatAt, air, react, glsl };
if (typeof module === 'object' && module.exports) module.exports = api; else root.FireReaction = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
