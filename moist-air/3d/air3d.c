/* air3d.c: the inner loops of Moist air engine V2. air3d.js sets it up and explains the equations; read that file first.
   Build: see build.sh. REAL is float for the page and double for checking how much the short numbers cost.
   Order of the numbers: x runs fastest, then y, then z. Three extra cells all round, so c = (k + 3) * NXY + (j + 3) * NX + i + 3. Sides repeat. */
#ifndef REAL
#define REAL float
#endif
typedef REAL real;
typedef unsigned long usize;
#define SMALL ((real)1e-20)                                  /* keeps the weights below from growing past the largest short number */
#define EXPORT __attribute__((visibility("default")))
#define INL static inline __attribute__((always_inline))
#define ABS(x) __builtin_fabs(x)
extern unsigned char __heap_base;
static usize heap = 0;
EXPORT void *take(usize bytes) {
  if (!heap) heap = (usize)&__heap_base; heap = (heap + 63) & ~63ul; usize p = heap; heap += bytes; usize have = __builtin_wasm_memory_size(0) * 65536ul;
  if (heap > have && __builtin_wasm_memory_grow(0, (heap - have + 65535) / 65536) == (usize)-1) return 0;
  __builtin_memset((void *)p, 0, bytes); return (void *)p;
}
INL real maxr(real a, real b) { return a > b ? a : b; }
INL real minr(real a, real b) { return a < b ? a : b; }
INL real absr(real a) { return a < 0 ? -a : a; }
INL real sq(real a) { return a * a; }
INL real rootr(real a) { return sizeof(real) == 4 ? (real)__builtin_sqrtf((float)a) : (real)__builtin_sqrt((double)a); }

/* exp and log by splitting off powers of two and a series for the rest. Without branches, so that four go at once. */
INL float expr_f(float x) { x = x < -87.f ? -87.f : x > 88.f ? 88.f : x; float t = x * 1.44269504f, n = __builtin_floorf(t + 0.5f); float r = (x - n * 0.693359375f) + n * 2.12194440e-4f;
  float y = 1.f + r * (1.f + r * (0.5f + r * (0.166666667f + r * (0.0416666667f + r * (8.3333333e-3f + r * 1.3888889e-3f))))); union { int i; float f; } u; u.i = ((int)n + 127) << 23; return y * u.f; }
INL float logr_f(float x) { union { float f; int i; } u; u.f = x < 1e-37f ? 1e-37f : x; int e = (u.i - 0x3f3504f3) >> 23; u.i -= e << 23; float s = (u.f - 1.f) / (u.f + 1.f), z = s * s;
  return (float)e * 0.693147181f + 2.f * s * (1.f + z * (0.333333333f + z * (0.2f + z * (0.142857143f + z * 0.111111111f)))); }
INL double expr_d(double x) { x = x < -700 ? -700 : x > 700 ? 700 : x; double n = __builtin_floor(x * 1.4426950408889634 + 0.5), r = (x - n * 0.693145751953125) - n * 1.42860682030941723212e-6, y = 1, t = 1; for (int k = 1; k < 14; k++) { t *= r / k; y += t; } union { long long i; double f; } u; u.i = ((long long)n + 1023) << 52; return y * u.f; }
INL double logr_d(double x) { union { double f; long long i; } u; u.f = x < 1e-300 ? 1e-300 : x; long long e = (u.i - 0x3fe6a09e667f3bcdll) >> 52; u.i -= e << 52; double s = (u.f - 1) / (u.f + 1), z = s * s, y = 0; for (int k = 21; k > 0; k -= 2) y = y * z + 1.0 / k; return (double)e * 0.6931471805599453 + 2 * s * y; }
INL real expr(real x) { return sizeof(real) == 4 ? (real)expr_f((float)x) : (real)expr_d((double)x); }
INL real logr(real x) { return sizeof(real) == 4 ? (real)logr_f((float)x) : (real)logr_d((double)x); }
INL real powr(real a, real b) { return a > 0 ? expr(b * logr(a)) : 0; }

/* ---------- sizes and arrays ---------- */
static int nx, ny, nz, NX, NY, NZ, NXY, N;
static real dx, dy, dt, *dz, *dw, *rho, *rf;      // dz: thickness of a layer, dw: distance between the middles of two. rho at middles, rf at the levels between
enum { U, V, W, Eq, Qq, R, I, S, U0, V0, W0, E0, Q0, R0, I0, S0, PHI, T, QL, B, dU, dV, dW, dE, dQ, FX, FY, FZ, H1, HX, HY, HZ, VOL, AX, AY, AZ, M, IM, IMU, IMV, IMW, HC, EC, QC, PC, ZC, A0, EX, EY, EZ, QX, QY, QZ, BW, DA, RAD, KM, NN, DRAG, RS, RU, RV, RW, SPARE, NARR };
static real *a_[NARR];
#define A(n) real *restrict n##_ = a_[n]
EXPORT real *arr(int n) { return a_[n]; }
enum { cTg, cRain, cSnow, cPour, cPourS, cPack, cAlb, cMoist, cEmis, cZ0, cSoilC, cUst, cMol, cSW, cLW, cSH, cLH, cGh, cGx, cGy, cZa, cSky, cShade, cSoil1, cSoil2, cSoil3, cSoil4, cSoil5, cDeep, cMelt, cPs, cKind, cGw, NCOL };
static real *c_[NCOL]; EXPORT real *col(int n) { return c_[n]; }                 // maps of the ground, ny rows of nx, no extra cells
static int *kf, *kt;                                   // lowest cell with air, and the highest that touches ground
EXPORT int *floors(int n) { return n ? kt : kf; }
EXPORT real *levels(int n) { return n == 0 ? dz : n == 1 ? dw : n == 2 ? rho : rf; }
static double led[24]; EXPORT double *ledger(void) { return led; }
enum { lWork, lSpE, lSpQ, lSpK, lRain, lSnow, lFallE, lLeakE, lLeakQ, lRad, lSH, lEvap, lEvapE, lDrag, lSmoothK };
static real P_[64]; EXPORT real *nums(void) { return P_; }                       // numbers from air3d.js, named here
#define Rd P_[0]
#define Rv P_[1]
#define cpd P_[2]
#define cpv P_[3]
#define cl P_[4]
#define ci P_[5]
#define L0 P_[6]
#define Lf0 P_[7]
#define T0 P_[8]
#define e0 P_[9]
#define g P_[10]
#define rhoG P_[11]
#define iceOn P_[12]
#define rainOn P_[13]
#define cs2 P_[14]
#define Pr P_[15]
#define uFar P_[16]
#define nuK P_[17]
#define microMax P_[18]
#define farMean P_[19]
#define turbOn P_[20]
#define groundOn P_[21]

EXPORT int setup(int x, int y, int z, real sx, real sy) {
  nx = x; ny = y; nz = z; NX = nx + 6; NY = ny + 6; NZ = nz + 7; NXY = NX * NY; N = NXY * NZ; dx = sx; dy = sy;
  for (int i = 0; i < NARR; i++) if (!(a_[i] = take(N * sizeof(real)))) return 0;
  for (int i = 0; i < NCOL; i++) c_[i] = take(nx * ny * sizeof(real));
  real **lv[4] = { &dz, &dw, &rho, &rf }; for (int i = 0; i < 4; i++) *lv[i] = (real *)take((nz + 8) * sizeof(real)) + 3;
  kf = take(nx * ny * 4); kt = take(nx * ny * 4); return N;
}
#define AT(i, j, k) (((k) + 3) * NXY + ((j) + 3) * NX + (i) + 3)
#define EACH_ROW(k0, k1) for (int k = (k0); k < (k1); k++) for (int j = 0; j < ny; j++)
#define ROW int c0 = AT(0, j, k), c1 = c0 + nx

static void wrap(real *f) {                               // the far side continues on the near side
  for (int k = 0; k <= nz; k++) { real *p = f + (k + 3) * NXY;
    for (int j = 0; j < ny; j++) { real *q = p + (j + 3) * NX; for (int h = 0; h < 3; h++) { q[h] = q[3 + (h - 3 + 3 * nx) % nx]; q[nx + 3 + h] = q[3 + h % nx]; } }
    for (int h = 0; h < 3; h++) { __builtin_memcpy(p + h * NX, p + (3 + (h - 3 + 3 * ny) % ny) * NX, NX * sizeof(real)); __builtin_memcpy(p + (ny + 3 + h) * NX, p + (3 + h % ny) * NX, NX * sizeof(real)); } }
}
EXPORT void wrapAll(void) { for (int i = 0; i < NARR; i++) wrap(a_[i]); }

/* ---------- moist air ---------- */
INL real es(real t) { real dc = (cpv - cl) / Rv; return e0 * expr(dc * logr(t / T0) + (L0 - (cpv - cl) * T0) / Rv * (1 / T0 - 1 / t)); }                                        // over water
INL real esi(real t) { real dc = (cpv - ci) / Rv; return e0 * expr(dc * logr(t / T0) + (L0 + Lf0 - (cpv - ci) * T0) / Rv * (1 / T0 - 1 / t)); }                                 // over ice
/* Enthalpy h, vapor + cloud q, rain r, ice and snow s, pressure p, first guess t -> T, cloud ql, volume. The first guess matters only for speed. */
INL void solve(real h, real q, real r, real s, real p, real t, int rounds, real *To, real *qlo, real *ao) {
  real dry = 1 - q - r - s, hh = h + s * Lf0, eps = Rd / Rv, Td = T0 + (hh - q * L0) / (dry * cpd + q * cpv + r * cl + s * ci), e = es(Td), c = dry * cpd + (q + r) * cl + s * ci, dc = cpv - cl;
  real wet = q * (p - e) > dry * eps * e ? (real)1 : (real)0, x = maxr(t, Td);
  _Pragma("clang loop unroll(full)") for (int n = 0; n < rounds; n++) { real ex = es(x), qv = dry * eps * ex / (p - ex), L = L0 + dc * (x - T0), sl = qv * L / (Rv * x * x) * p / (p - ex); x += (hh - c * (x - T0) - qv * L) / (c + L * sl + qv * dc); }
  real ex = es(x), qv = minr(dry * eps * ex / (p - ex), q); x = wet > 0 ? x : Td; qv = wet > 0 ? qv : q; *To = x; *qlo = q - qv; *ao = x * (dry * Rd + qv * Rv) / p;
}
static real P1[4]; EXPORT real *point(real h, real q, real r, real s, real p) { solve(h, q, r, s, p, 0, 12, P1, P1 + 1, P1 + 2); return P1; }
EXPORT real vaporPressure(real t, int ice) { return ice ? esi(t) : es(t); }
INL void solveDry(real h, real q, real r, real s, real p, real *To, real *ao) { real dry = 1 - q - r - s, x = T0 + (h + s * Lf0 - q * L0) / (dry * cpd + q * cpv + r * cl + s * ci); *To = x; *ao = x * (dry * Rd + q * Rv) / p; }
INL void moistN(int rounds) { A(Eq); A(Qq); A(R); A(I); A(S); A(HC); A(QC); A(PC); A(T); A(QL); A(B); A(A0); A(VOL);
  EACH_ROW(0, nz) { ROW; real any = 0;                    // most rows are clear air: a look first, and the search for cloud only where there is some
    _Pragma("clang loop vectorize(enable) interleave(disable)") for (int c = c0; c < c1; c++) { real t, a, q = QC_[c] + Qq_[c], s = I_[c] + S_[c]; solveDry(HC_[c] + Eq_[c], q, R_[c], s, PC_[c], &t, &a); real on = VOL_[c] > 0, e = es(t); any = maxr(any, on * (q * (PC_[c] - e) - (1 - q - R_[c] - s) * Rd / Rv * e)); B_[c] = g * (a - A0_[c]) / A0_[c] * on; a_[SPARE][c] = t; }
    if (!(any > 0)) { for (int c = c0; c < c1; c++) { T_[c] = a_[SPARE][c]; QL_[c] = 0; } continue; }
    _Pragma("clang loop vectorize(enable) interleave(disable)") for (int c = c0; c < c1; c++) { real t, l, a; solve(HC_[c] + Eq_[c], QC_[c] + Qq_[c], R_[c], I_[c] + S_[c], PC_[c], T_[c], rounds, &t, &l, &a); real on = VOL_[c] > 0; T_[c] = t; QL_[c] = l * on; B_[c] = g * (a - A0_[c]) / A0_[c] * on; } } }
EXPORT void moist(int rounds) { if (rounds <= 3) moistN(3); else if (rounds == 4) moistN(4); else moistN(8); }
EXPORT void setA0(void) { A(HC); A(QC); A(PC); A(T); A(QL); A(A0); EACH_ROW(0, nz) { ROW; for (int c = c0; c < c1; c++) { real t, l, a; solve(HC_[c], QC_[c], 0, 0, PC_[c], 0, 8, &t, &l, &a); if (!(l > 0)) solveDry(HC_[c], QC_[c], 0, 0, PC_[c], &t, &a); T_[c] = t; QL_[c] = l; A0_[c] = a; } } }

/* ---------- carried by the wind ---------- */
INL real weno(real a, real b, real c, real d, real e) {
  real p = a - 2 * b + c, q = b - 2 * c + d, r = c - 2 * d + e, x = a - 4 * b + 3 * c, y = b - d, z = 3 * c - 4 * d + e; const real o = SMALL, h = (real)(13. / 12);
  real s0 = h * p * p + (real).25 * x * x, s1 = h * q * q + (real).25 * y * y, s2 = h * r * r + (real).25 * z * z, t = absr(s0 - s2), w0 = (real).1 * (1 + t / (s0 + o)), w1 = (real).6 * (1 + t / (s1 + o)), w2 = (real).3 * (1 + t / (s2 + o));
  return (w0 * (2 * a - 7 * b + 11 * c) + w1 * (5 * c - b + 2 * d) + w2 * (2 * c + 5 * d - e)) / (6 * (w0 + w1 + w2)); }
INL real weno3(real b, real c, real d) { real s0 = sq(c - b), s1 = sq(d - c), t = absr(s0 - s1); const real o = SMALL; real w0 = (1 + t / (s0 + o)) / 3, w1 = (1 + t / (s1 + o)) * 2 / 3; return (w0 * (3 * c - b) + w1 * (c + d)) / (2 * (w0 + w1)); }
static int *lists[12], count[12];                         // sides near the ground that need care: for s, u, v, w (rows) along x, y, z: pairs of place and code. Codes as in moist-air.js
static int *pock[2], npock[2]; static int *grp[4], ngrp[4];
EXPORT int *list(int n, int len) { count[n] = len; return lists[n] = take(len * 8 + 8); }
EXPORT int *pockets(int n, int len) { npock[n] = len; return pock[n] = take(len * 4 + 4); }
EXPORT int *groups(int n, int len) { ngrp[n] = len; return grp[n] = take(len * 8 + 8); }
/* Flux of f through every side across direction s. own: 0 for heat and water, else the wind's own direction, whose boxes sit half a cell aside. */
static void sides(const real *restrict f, const real *restrict F, int own, int s, int n, const real *restrict base, real *restrict H, int ei, int ej, int top) {
  for (int k = s == NXY ? 1 : 0; k < top; k++) for (int j = 0; j < ny + ej; j++) { int c0 = AT(0, j, k), c1 = c0 + nx + ei;
    if (!own) { _Pragma("clang loop vectorize(enable) interleave(disable)") for (int c = c0; c < c1; c++) { real v = F[c], up = v > 0; real a = up > 0 ? f[c - 3 * s] : f[c + 2 * s], b = up > 0 ? f[c - 2 * s] : f[c + s], d = up > 0 ? f[c - s] : f[c], e = up > 0 ? f[c] : f[c - s], h = up > 0 ? f[c + s] : f[c - 2 * s]; H[c] = v * weno(a, b, d, e, h); } }
    else { _Pragma("clang loop vectorize(enable) interleave(disable)") for (int c = c0; c < c1; c++) { real v = (real).5 * (F[c - own] + F[c]); real m = 37 * (f[c - s] + f[c]) - 8 * (f[c - 2 * s] + f[c + s]) + f[c - 3 * s] + f[c + 2 * s], d = f[c + 2 * s] - f[c - 3 * s] - 5 * (f[c + s] - f[c - 2 * s]) + 10 * (f[c] - f[c - s]); H[c] = (v * m - absr(v) * d) / 60; } } }
  int *L = lists[n]; for (int q = 0; q < count[n]; q++) { int c = L[2 * q], o = L[2 * q + 1]; real v = own ? (real).5 * (F[c - own] + F[c]) : F[c];
    H[c] = o == 3 ? v * (v > 0 ? weno3(f[c - 2 * s], f[c - s], f[c]) : weno3(f[c + s], f[c], f[c - s])) : v * (o == 1 ? (v > 0 ? f[c - s] : f[c]) : o == 2 ? f[c - s] : f[c]); }
  if (base) for (int k = s == NXY ? 1 : 0; k < top; k++) for (int j = 0; j < ny + ej; j++) { int c0 = AT(0, j, k), c1 = c0 + nx + ei; for (int c = c0; c < c1; c++) H[c] += F[c] * base[c]; }
}
static void gather(real *restrict out, const real *restrict H, int s, int top) { EACH_ROW(0, top) { ROW; for (int c = c0; c < c1; c++) out[c] += H[c] - H[c + s]; } }
static void ground0(real *H, int k) { for (int j = 0; j < ny; j++) { int c = AT(0, j, k); __builtin_memset(H + c, 0, nx * sizeof(real)); } }

static void fluxes(void) { A(U); A(V); A(W); A(FX); A(FY); A(FZ); A(AX); A(AY); A(AZ);
  for (int k = 0; k <= nz; k++) { real x = rho[k] * dy * dz[k], y = rho[k] * dx * dz[k], z = rf[k] * dx * dy; if (k == nz) x = y = 0; int c0 = (k + 3) * NXY; for (int c = c0; c < c0 + NXY; c++) { FX_[c] = x * AX_[c] * U_[c]; FY_[c] = y * AY_[c] * V_[c]; FZ_[c] = z * AZ_[c] * W_[c]; } } }
static void pocketWind(int n) {                           // air behind a closed side brings along just the wind it came in with
  real *f = a_[n ? V : U]; const int own = n ? NX : 1, st[3] = { 1, NX, NXY }; const real *F[3] = { a_[FX], a_[FY], a_[FZ] };
  for (int q = 0; q < npock[n]; q++) { int c = pock[n][q]; real m = 0, s = 0; for (int d = 0; d < 3; d++) { real l = (F[d][c - own] + F[d][c]), h = F[d][c - own + st[d]] + F[d][c + st[d]]; if (l > 0) { m += l; s += l * f[c - st[d]]; } if (h < 0) { m -= h; s -= h * f[c + st[d]]; } } f[c] = m > 0 ? s / m : 0; }
  wrap(f); }
static void rates(real share) { A(U); A(V); A(W); A(AX); A(AY); A(AZ); A(B); A(BW); A(FX); A(FY); A(FZ); A(EC); A(QC); A(dE); A(dQ);
  fluxes();
  for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) { int q = j * nx + i, c = AT(i, j, kf[q]); real a = AX_[c] > 0 ? U_[c] : AX_[c + 1] > 0 ? U_[c + 1] : 0, b = AX_[c + 1] > 0 ? U_[c + 1] : a, d = AY_[c] > 0 ? V_[c] : AY_[c + NX] > 0 ? V_[c + NX] : 0, e = AY_[c + NX] > 0 ? V_[c + NX] : d, v = (real).5 * ((a + b) * c_[cGx][q] + (d + e) * c_[cGy][q]), up = W_[c + NXY];
    W_[c] = up > 0 ? minr(maxr(v, 0), up) : maxr(minr(v, 0), up); }                      // air at the ground follows the ground
  wrap(W_); pocketWind(0); pocketWind(1);
  for (int i = dU; i <= dQ; i++) __builtin_memset(a_[i], 0, N * sizeof(real));
  const int st[3] = { 1, NX, NXY }; real *F[3] = { FX_, FY_, FZ_ }, *bE[3] = { a_[EX], a_[EY], a_[EZ] }, *bQ[3] = { a_[QX], a_[QY], a_[QZ] }, *H = a_[H1];
  for (int d = 0; d < 3; d++) { if (d == 1 && ny == 1) continue; int ei = d == 0, ej = d == 1, z = d == 2;
    if (z) { ground0(H, 0); ground0(H, nz); }
    sides(a_[Eq], F[d], 0, st[d], d, bE[d], H, ei, ej, nz); gather(dE_, H, st[d], nz); sides(a_[Qq], F[d], 0, st[d], d, bQ[d], H, ei, ej, nz); gather(dQ_, H, st[d], nz);
    sides(U_, F[d], 1, st[d], 3 + d, 0, H, ei, ej, nz); gather(a_[dU], H, st[d], nz);
    if (ny > 1) { sides(V_, F[d], NX, st[d], 6 + d, 0, H, ei, ej, nz); gather(a_[dV], H, st[d], nz); }
    sides(W_, F[d], NXY, st[d], 9 + d, 0, H, ei, ej, nz + 1); if (z) ground0(H, 0); gather(a_[dW], H, st[d], z ? nz : nz + 1); }
  double work = 0, le = 0, lq = 0;
  EACH_ROW(0, nz) { ROW; double x = 0, y = 0; for (int c = c0; c < c1; c++) { real in = FX_[c] - FX_[c + 1] + FY_[c] - FY_[c + NX] + FZ_[c] - FZ_[c + NXY]; dE_[c] -= EC_[c] * in; dQ_[c] -= QC_[c] * in; x += EC_[c] * in; y += QC_[c] * in; } le += x; lq += y; }   // the pressure solver leaves a trace of piling up; the background must not feel it. What that takes is in the ledger
  EACH_ROW(1, nz) { ROW; real x = 0; for (int c = c0; c < c1; c++) { real m = FZ_[c] * dw[k], f = BW_[c], a = m * (1 - f) * B_[c - NXY], b = m * f * B_[c]; dE_[c - NXY] -= a; dE_[c] -= b; x += a + b; } work += x; }        // the work of buoyancy leaves the heat
  led[lWork] += work * share; led[lLeakE] -= le * share; led[lLeakQ] -= lq * share; }

/* Rain, ice and snow go with the wind like the rest, with one guard: no cell gives away more than it has */
static int some(const real *f) { real m = 0; EACH_ROW(0, nz) { ROW; for (int c = c0; c < c1; c++) m = maxr(m, f[c]); if (m > 0) return 1; } return 0; }
static int live[3];
static void carry(int n, real a, real b) { real *restrict f = a_[R + n], *restrict f0 = a_[R0 + n], *restrict keep = a_[SPARE]; A(HX); A(HY); A(HZ); A(M); A(IM);
  if (!live[n]) return; wrap(f); ground0(HZ_, 0); ground0(HZ_, nz);
  sides(f, a_[FX], 0, 1, 0, 0, HX_, 1, 0, nz); if (ny > 1) sides(f, a_[FY], 0, NX, 1, 0, HY_, 0, 1, nz); sides(f, a_[FZ], 0, NXY, 2, 0, HZ_, 0, 0, nz);
  EACH_ROW(0, nz) { ROW; for (int c = c0; c < c1; c++) { real out = dt * (maxr(0, -HX_[c]) + maxr(0, HX_[c + 1]) + maxr(0, -HY_[c]) + maxr(0, HY_[c + NX]) + maxr(0, -HZ_[c]) + maxr(0, HZ_[c + NXY])), have = M_[c] * f[c]; keep[c] = out > have ? have / maxr(out, (real)1e-30) : 1; } } wrap(keep);
  for (int k = 0; k < nz; k++) for (int j = 0; j <= ny; j++) { int c0 = AT(0, j, k); for (int c = c0; c <= c0 + nx; c++) { HX_[c] *= HX_[c] > 0 ? keep[c - 1] : keep[c]; HY_[c] *= HY_[c] > 0 ? keep[c - NX] : keep[c]; HZ_[c] *= HZ_[c] > 0 ? keep[c - NXY] : keep[c]; } }
  EACH_ROW(0, nz) { ROW; for (int c = c0; c < c1; c++) f[c] = maxr(0, a * f0[c] + b * (f[c] + dt * IM_[c] * (HX_[c] - HX_[c + 1] + HY_[c] - HY_[c + NX] + HZ_[c] - HZ_[c + NXY]))); } }

/* Slivers share with the cells above: one value, or one straight line for heat and water */
static void merge(real *f, int n) { int *G = grp[n]; A(M); A(IMU); A(IMV); A(IMW); for (int q = 0; q < ngrp[n]; q++) { int c = G[2 * q], m = G[2 * q + 1]; double s = 0, t = 0; for (int j = 0; j < m; j++) { int e = c + j * NXY; real i = n == 0 ? M_[e] : 1 / (n == 1 ? IMU_[e] : n == 2 ? IMV_[e] : IMW_[e]); s += (double)i * f[e]; t += i; } s /= t; for (int j = 0; j < m; j++) f[c + j * NXY] = s; } }
static void mergeLine(real *f) { int *G = grp[0]; A(M); A(ZC); A(VOL);
  for (int q = 0; q < ngrp[0]; q++) { int c = G[2 * q], m = G[2 * q + 1], d = c + m * NXY; double s = 0, t = 0, z = 0; for (int e = c; e < d; e += NXY) { s += (double)M_[e] * f[e]; z += (double)M_[e] * ZC_[e]; t += M_[e]; } s /= t; z /= t;
    real a = VOL_[d] > 0 ? (f[d] - s) / (ZC_[d] - z) : 0, b = VOL_[d + NXY] > 0 ? (f[d + NXY] - f[d]) / (ZC_[d + NXY] - ZC_[d]) : 0, l = a * b <= 0 ? 0 : absr(a) < absr(b) ? a : b; for (int e = c; e < d; e += NXY) f[e] = s + l * (ZC_[e] - z); } }

/* ---------- pressure: Poisson's equation by multigrid, whole columns at once ---------- */
typedef struct { int nx, ny, sx, sy, sz, n, hx, hy; real *cx, *cy, *cz, *inv, *up, *x, *b, *r, *on; } Level;
static Level lv[12]; static int nlv; static real *ty;
#define L_AT(l, i, j, k) ((k) * (l)->sz + ((j) + 1) * (l)->sx + (i) + 1)
static void lwrap(Level *l, real *f) { int sx = l->sx; for (int k = 0; k < nz; k++) { real *p = f + k * l->sz; for (int j = 1; j <= l->ny; j++) { real *q = p + j * sx; q[0] = q[l->nx]; q[l->nx + 1] = q[1]; } __builtin_memcpy(p, p + l->ny * sx, sx * sizeof(real)); __builtin_memcpy(p + (l->ny + 1) * sx, p + sx, sx * sizeof(real)); } }
static void lprep(Level *l) { int s = l->sz; lwrap(l, l->cx); lwrap(l, l->cy); lwrap(l, l->cz);
  for (int j = 0; j < l->ny; j++) for (int i = 0; i < l->nx; i++) { real last = 0; for (int k = 0; k < nz; k++) { int c = L_AT(l, i, j, k); real low = k ? l->cz[c] : 0, high = k + 1 < nz ? l->cz[c + s] : 0, d = low + high + l->cx[c] + l->cx[c + 1] + l->cy[c] + l->cy[c + l->sx]; if (!(d > 0)) { l->inv[c] = l->up[c] = l->on[c] = 0; last = 0; continue; } l->on[c] = 1; d = d * (1 + (sizeof(real) == 4 ? (real)1e-6 : (real)1e-9)) - low * last; l->inv[c] = 1 / d; last = high / d; l->up[c] = last; } } lwrap(l, l->on); }
EXPORT int makeGrid(void) { A(AX); A(AY); A(AZ); int x = nx, y = ny; nlv = 0;
  for (;;) { Level *l = lv + nlv++; l->nx = x; l->ny = y; l->sx = x + 2; l->sy = y + 2; l->sz = l->sx * l->sy; l->n = l->sz * (nz + 1); real **q[9] = { &l->cx, &l->cy, &l->cz, &l->inv, &l->up, &l->x, &l->b, &l->r, &l->on }; for (int i = 0; i < 9; i++) if (!(*q[i] = take(l->n * sizeof(real)))) return 0; l->hx = l->hy = 0;
    if (nlv == 1) { ty = take(l->sx * (nz + 1) * sizeof(real)); for (int k = 0; k < nz; k++) for (int j = 0; j < y; j++) for (int i = 0; i < x; i++) { int c = L_AT(l, i, j, k), e = AT(i, j, k); l->cx[c] = x > 1 ? rho[k] * AX_[e] * dz[k] * dy / dx : 0; l->cy[c] = y > 1 ? rho[k] * AY_[e] * dz[k] * dx / dy : 0; l->cz[c] = k ? rf[k] * AZ_[e] * dx * dy / dw[k] : 0; } }
    else { Level *f = l - 1; int hx = f->hx, hy = f->hy; for (int k = 0; k < nz; k++) for (int j = 0; j < y; j++) for (int i = 0; i < x; i++) { int c = L_AT(l, i, j, k); real a = 0, b = 0, z = 0; for (int q = 0; q <= hy; q++) for (int p = 0; p <= hx; p++) { int e = L_AT(f, i * (1 + hx) + p, j * (1 + hy) + q, k); if (!p) a += f->cx[e]; if (!q) b += f->cy[e]; z += f->cz[e]; } l->cx[c] = a / (1 + hx); l->cy[c] = b / (1 + hy); l->cz[c] = z; } }
    lprep(l); int hx = x % 2 == 0 && x >= 4, hy = y % 2 == 0 && y >= 4; if (!hx && !hy || nlv == 12) break; l->hx = hx; l->hy = hy; if (hx) x /= 2; if (hy) y /= 2; } return nlv; }
static void smooth(Level *l, int color) { int sx = l->sx, sz = l->sz, all = l->nx % 2 || (l->ny % 2 && l->ny > 1), m = l->nx; const real *restrict cx = l->cx, *restrict cy = l->cy, *restrict cz = l->cz, *restrict inv = l->inv, *restrict up = l->up, *restrict b = l->b; real *restrict x = l->x;
  for (int pass = 0; pass < 2; pass++) { int q = (color + pass) & 1; if (all && pass) break;
    for (int j = 0; j < l->ny; j++) {
      for (int k = 0; k < nz; k++) { int c = L_AT(l, 0, j, k); real *restrict y = ty + k * sx, *restrict yl = k ? y - sx : y; real lo = k > 0;
        for (int i = 0; i < m; i++) { int e = c + i; y[i] = (cx[e] * x[e - 1] + cx[e + 1] * x[e + 1] + cy[e] * x[e - sx] + cy[e + sx] * x[e + sx] - b[e] + lo * cz[e] * yl[i]) * inv[e]; } }
      real *restrict last = ty + nz * sx; for (int i = 0; i < m; i++) last[i] = 0;
      for (int k = nz - 1; k >= 0; k--) { int c = L_AT(l, 0, j, k); real *restrict y = ty + k * sx; for (int i = 0; i < m; i++) { real v = y[i] + up[c + i] * last[i]; last[i] = v; }
        if (all) for (int i = 0; i < m; i++) x[c + i] = last[i]; else for (int i = (q + j) & 1; i < m; i += 2) x[c + i] = last[i]; } 
      if (all) lwrap(l, x); }
    if (!all) lwrap(l, x); } }
static double resid(Level *l) { int sx = l->sx, sz = l->sz; const real *restrict cx = l->cx, *restrict cy = l->cy, *restrict cz = l->cz, *restrict x = l->x, *restrict b = l->b, *restrict on = l->on; real *restrict r = l->r; double m = 0;
  for (int k = 0; k < nz; k++) for (int j = 0; j < l->ny; j++) { int c0 = L_AT(l, 0, j, k); real s = 0, lo = k > 0, hi = k + 1 < nz; int dn = k ? sz : 0;
    for (int c = c0; c < c0 + l->nx; c++) { real v = x[c], t = b[c] - cx[c] * (x[c - 1] - v) - cx[c + 1] * (x[c + 1] - v) - cy[c] * (x[c - sx] - v) - cy[c + sx] * (x[c + sx] - v) - lo * cz[c] * (x[c - dn] - v) - hi * cz[c + sz] * (x[c + sz] - v); t *= on[c]; r[c] = t; s += t * t; } m += s; } return m; }
static void cycle(int q) { Level *l = lv + q; if (q == nlv - 1) { for (int n = 0; n < 8; n++) smooth(l, 0); return; }
  smooth(l, 0); resid(l); Level *d = l + 1; int hx = l->hx, hy = l->hy; const real *restrict r = l->r;
  for (int k = 0; k < nz; k++) for (int j = 0; j < d->ny; j++) for (int i = 0; i < d->nx; i++) { int e = L_AT(l, i * (1 + hx), j * (1 + hy), k); real s = r[e]; if (hx) s += r[e + 1]; if (hy) { s += r[e + l->sx]; if (hx) s += r[e + l->sx + 1]; } d->b[L_AT(d, i, j, k)] = s; }
  __builtin_memset(d->x, 0, d->n * sizeof(real)); cycle(q + 1); lwrap(d, d->x);
  for (int k = 0; k < nz; k++) for (int j = 0; j < l->ny; j++) for (int i = 0; i < l->nx; i++) { int c = L_AT(l, i, j, k), e = L_AT(d, hx ? i >> 1 : i, hy ? j >> 1 : j, k), px = hx ? (i & 1 ? 1 : -1) : 0, py = hy ? (j & 1 ? d->sx : -d->sx) : 0; real v = d->x[e], a = d->on[e + px] > 0 ? d->x[e + px] : v, b = d->on[e + py] > 0 ? d->x[e + py] : v, o = d->on[e + px + py] > 0 ? d->x[e + px + py] : v; l->x[c] += l->on[c] * ((real).5625 * v + (real).1875 * (a + b) + (real).0625 * o); }
  lwrap(l, l->x); smooth(l, 1); }
static double left; static int rounds; EXPORT double residual(void) { return left; } EXPORT int roundsUsed(void) { return rounds; }
EXPORT void project(real h, double tol, int most) { A(U); A(V); A(W); A(AX); A(AY); A(AZ); A(PHI); Level *l = lv; double big = 0, sum = 0, cells = 0; wrap(U_); wrap(V_); wrap(W_);
  fluxes(); A(FX); A(FY); A(FZ);
  for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) { int c0 = AT(0, j, k), e = L_AT(l, 0, j, k); real s = 0, m = 0, n = 0; for (int i = 0; i < nx; i++) { int c = c0 + i; real v = (FX_[c + 1] - FX_[c] + FY_[c + NX] - FY_[c] + FZ_[c + NXY] - FZ_[c]) * l->on[e + i]; l->b[e + i] = v; s += v; n += l->on[e + i]; m = maxr(m, absr(FX_[c]) + absr(FY_[c]) + absr(FZ_[c])); } sum += s; cells += n; if (m > big) big = m; }
  real mean = sum / cells; for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) { int e = L_AT(l, 0, j, k); for (int i = 0; i < nx; i++) l->b[e + i] -= mean * l->on[e + i]; }
  __builtin_memset(l->x, 0, l->n * sizeof(real)); double lim = tol * big; lim = lim * lim * cells; int n = 0; double r; do { cycle(0); r = resid(l); n++; } while (r > lim && n < most); left = big > 0 ? __builtin_sqrt(r / cells) / big : 0; rounds = n;
  double mx = 0; for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) { int e = L_AT(l, 0, j, k); real s = 0; for (int i = 0; i < nx; i++) s += l->x[e + i] * l->on[e + i]; mx += s; } real mm = mx / cells;
  for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) { int c0 = AT(0, j, k), e0_ = L_AT(l, 0, j, k), sx = l->sx, sz = l->sz; const real *restrict x = l->x + e0_; real *restrict u = U_ + c0, *restrict v = V_ + c0, *restrict w = W_ + c0, *restrict p = PHI_ + c0; const real *restrict ax = AX_ + c0, *restrict ay = AY_ + c0, *restrict az = AZ_ + c0; real ih = h > 0 ? 1 / h : 0; int lo = k ? sz : 0; real idw = k ? 1 / dw[k] : 0;
    for (int i = 0; i < nx; i++) { u[i] -= (ax[i] > 0 ? (real)1 : 0) * (x[i] - x[i - 1]) / dx; v[i] -= (ay[i] > 0 && ny > 1 ? (real)1 : 0) * (x[i] - x[i - sx]) / dy; w[i] -= (az[i] > 0 ? (real)1 : 0) * (x[i] - x[i - lo]) * idw; p[i] += (x[i] - mm) * ih; } }
  wrap(U_); wrap(V_); wrap(W_); if (h > 0) wrap(PHI_); }

/* ---------- swirls too small for the grid: Smagorinsky (1963) with Lilly's (1962) stability, as WRF's smag_km ---------- */
static void spread(int n, real *K, int off, const real *base, const real *m, int k0, real over) {   // off: half-cell shift of the wind's own boxes
  real *restrict f = a_[n], *restrict d = a_[SPARE], *restrict q = a_[H1]; const int st[3] = { 1, NX, NXY }; const real *ar[3] = { a_[AX], a_[AY], a_[AZ] }; __builtin_memset(d, 0, N * sizeof(real)); A(VOL);
  for (int c = 0; c < N; c++) q[c] = f[c] + (base ? base[c] : 0);
  for (int w = 0; w < 3; w++) { if (w == 1 && ny == 1) continue; int s = st[w]; real len = w == 0 ? dx : w == 1 ? dy : 1, area = w == 0 ? dy : w == 1 ? dx : dx * dy, mh = dx * dy; const real *restrict op = ar[w]; real *restrict H = a_[HX];
    for (int k = k0; k <= nz; k++) for (int j = 0; j <= ny; j++) { int c0 = AT(0, j, k); real rr = w == 2 ? rf[k] / dw[k] * area : rho[k] * dz[k] * area / len, mz = w == 2 ? dw[k] * dw[k] : mh; if (k == nz || (w == 2 && k == 0)) rr = 0;
      for (int c = c0; c <= c0 + nx; c++) { real kk = off ? (real).25 * (K[c] + K[c - s] + K[c - off] + K[c - off - s]) : (real).5 * (K[c] + K[c - s]), o = off ? minr(op[c], op[c - off]) : op[c]; if (off) o = o > 0 && m[c] > 0 && m[c - s] > 0 ? o : 0; H[c] = -over * minr(kk * mz, (real).1 * (w == 2 ? mz : len * len) / dt) * rr * o * (q[c] - q[c - s]); } }
    for (int k = k0; k < nz; k++) for (int j = 0; j < ny; j++) { ROW; for (int c = c0; c < c1; c++) d[c] += H[c] - H[c + s]; } }
  for (int k = k0; k < nz; k++) for (int j = 0; j < ny; j++) { ROW; for (int c = c0; c < c1; c++) f[c] += dt * d[c] * m[c]; } }
static void turbulence(void) { A(U); A(V); A(W); A(VOL); A(KM); A(NN); A(Eq); A(Qq); A(EC); A(QC); A(R); A(I); A(S); A(PC); A(AZ); A(AX); A(AY); A(T); A(B);
  // stability between two layers: both brought to the level between them, unmixed, so cloud counts too
  EACH_ROW(1, nz) { ROW; const int s = NXY; real cloud = 0; for (int c = c0; c < c1; c++) cloud = maxr(cloud, maxr(a_[QL][c], a_[QL][c - s]));
    if (!(cloud > 0)) { _Pragma("clang loop vectorize(enable) interleave(disable)") for (int c = c0; c < c1; c++) { real pf = rootr(PC_[c] * PC_[c - s]), zf = (real).5 * (a_[ZC][c] + a_[ZC][c - s]), t, a, b; solveDry(EC_[c] + Eq_[c] - g * zf, QC_[c] + Qq_[c], R_[c], I_[c] + S_[c], pf, &t, &a); solveDry(EC_[c - s] + Eq_[c - s] - g * zf, QC_[c - s] + Qq_[c - s], R_[c - s], I_[c - s] + S_[c - s], pf, &t, &b); NN_[c] = AZ_[c] > 0 ? g * (a - b) / b / maxr(a_[ZC][c] - a_[ZC][c - s], (real).25 * dw[k]) : 0; } continue; }
    _Pragma("clang loop vectorize(enable) interleave(disable)") for (int c = c0; c < c1; c++) { real pf = rootr(PC_[c] * PC_[c - s]), zf = (real).5 * (a_[ZC][c] + a_[ZC][c - s]), t, l, a, b; solve(EC_[c] + Eq_[c] - g * zf, QC_[c] + Qq_[c], R_[c], I_[c] + S_[c], pf, T_[c], 2, &t, &l, &a); solve(EC_[c - s] + Eq_[c - s] - g * zf, QC_[c - s] + Qq_[c - s], R_[c - s], I_[c - s] + S_[c - s], pf, T_[c - s], 2, &t, &l, &b); NN_[c] = AZ_[c] > 0 ? g * (a - b) / b / maxr(a_[ZC][c] - a_[ZC][c - s], (real).25 * dw[k]) : 0; } }
  EACH_ROW(0, nz) { ROW; real ix = 1 / dx, iy = 1 / dy, iz = 1 / dz[k]; const int X = NX, Z = NXY; for (int c = c0; c < c1; c++) {
      real ux = (U_[c + 1] - U_[c]) * ix, vy = (V_[c + X] - V_[c]) * iy, wz = (W_[c + Z] - W_[c]) * iz;
      real uz = 0, vz = 0, n = 0, z = 0; { real o = AZ_[c + Z] * (k + 1 < nz), u = AZ_[c] * (k > 0); uz = (o * (U_[c + Z] + U_[c + Z + 1] - U_[c] - U_[c + 1]) / dw[k + 1 < nz ? k + 1 : k] + u * (U_[c] + U_[c + 1] - U_[c - Z] - U_[c - Z + 1]) / dw[k ? k : 1]) * (real).25; vz = (o * (V_[c + Z] + V_[c + Z + X] - V_[c] - V_[c + X]) / dw[k + 1 < nz ? k + 1 : k] + u * (V_[c] + V_[c + X] - V_[c - Z] - V_[c - Z + X]) / dw[k ? k : 1]) * (real).25; z = o + u; n = (o * NN_[c + Z] + u * NN_[c]) / maxr(z, (real)1e-6); }
      real wx = (W_[c + 1] + W_[c + 1 + Z] - W_[c - 1] - W_[c - 1 + Z]) * ix * (real).25, wy = (W_[c + X] + W_[c + X + Z] - W_[c - X] - W_[c - X + Z]) * iy * (real).25, vx = (V_[c + 1] + V_[c + 1 + X] - V_[c - 1] - V_[c - 1 + X]) * ix * (real).25, uy = (U_[c + X] + U_[c + X + 1] - U_[c - X] - U_[c - X + 1]) * iy * (real).25;
      real d = 2 * (ux * ux + vy * vy + wz * wz) + sq(uy + vx) + sq(uz + wx) + sq(vz + wy), t = maxr(0, d - n / Pr); KM_[c] = VOL_[c] > 0 ? cs2 * rootr(t) : 0; } }                    // times the box size squared, across or up, in spread()
  wrap(KM_); real h = 1 / Pr; 
  wrap(Eq_); wrap(Qq_); spread(Eq, KM_, 0, a_[EC], a_[IM], 0, h); spread(Qq, KM_, 0, a_[QC], a_[IM], 0, h); for (int q = 0; q < 3; q++) if (live[q]) { wrap(a_[R + q]); spread(R + q, KM_, 0, 0, a_[IM], 0, h); }
  spread(U, KM_, 1, 0, a_[IMU], 0, 1); if (ny > 1) spread(V, KM_, NX, 0, a_[IMV], 0, 1); spread(W, KM_, NXY, 0, a_[IMW], 1, 1); }

/* ---------- ice, snow and rain: the WSM5 scheme (Hong, Dudhia & Chen 2004), in the form of WRF's phys/module_mp_wsm5.F. All rates are fits. ---------- */
static real q_[40]; EXPORT real *fits(void) { return q_; }                       // gamma functions and their products, worked out in air3d.js under the names used in wsm5init
#define qc0 q_[0]
#define qck1 q_[1]
#define pacrr q_[2]
#define precr1 q_[3]
#define precr2 q_[4]
#define roqimax q_[5]
#define pvtr q_[6]
#define pvts q_[7]
#define precs1 q_[8]
#define precs2 q_[9]
#define pidn0r q_[10]
#define pidn0s q_[11]
#define pacrc q_[12]
#define n0s q_[13]
#define n0r q_[14]
#define bvtr q_[15]
#define bvts q_[16]
#define rslopermax q_[17]
#define rslopesmax q_[18]
#define den0 q_[19]
#define denr q_[20]
#define xncr q_[21]
#define dicon q_[22]
#define dimax q_[23]
#define PI ((real)3.14159265358979)
typedef struct { real r, rb, r2, r3; } Slope;
INL Slope slopeR(real qr, real den) { Slope s; s.r = qr <= (real)1e-9 ? rslopermax : minr(rootr(rootr(qr * den / pidn0r)), (real)1); if (s.r < rslopermax) s.r = rslopermax; s.rb = powr(s.r, bvtr); s.r2 = s.r * s.r; s.r3 = s.r2 * s.r; return s; }
INL real n0fac(real sup) { return maxr(minr(expr((real).12 * sup), (real)1e11 / n0s), 1); }
INL Slope slopeS(real qs, real den, real nf) { Slope s; s.r = qs <= (real)1e-9 ? rslopesmax : rootr(rootr(qs * den / (pidn0s * nf))); if (s.r < rslopesmax) s.r = rslopesmax; s.rb = powr(s.r, bvts); s.r2 = s.r * s.r; s.r3 = s.r2 * s.r; return s; }
INL real iceNumber(real qi, real den) { real x = den * maxr(qi, (real)1e-15); return minr(maxr((real)5.38e7 * powr(x, (real).75), (real)1e3), (real)1e6); }
INL real iceSpeed(real qi, real den) { if (!(qi > 0)) return 0; real d = maxr(minr(dicon * rootr(den * qi / iceNumber(qi, den)), dimax), (real)1e-25); return (real)1.49e4 * powr(d, (real)1.31); }
static real F1[24];                                       // the last cell's rates, for the tests
EXPORT real *rateList(void) { return F1; }
/* One cell for h seconds. q[0..4]: vapor, cloud, rain, ice, snow, kg per kg of dry air. den: dry air, kg/m3 */
EXPORT void cell(real *q, real t, real p, real den, real h) {
  real qv = q[0], qc = q[1], qr = q[2], qi = q[3], qs = q[4], eps = Rd / Rv, fac = rootr(den0 / den), cp = cpd + qv * cpv, xl = L0 + (cpv - cl) * (t - T0), xls = L0 + Lf0, xlf = Lf0; if (qr < 0) qr = 0;
  real visc = (real)1.496e-6 * t * rootr(t) / (t + 120) / den, diffus = (real)8.794e-5 * powr(t, (real)1.81) / p, xka = (real)1.414e3 * visc * den, venf = powr(visc / diffus, (real).3333333) / rootr(visc) * rootr(rootr(den0 / den));
  real sup = T0 - t, nf = n0fac(sup), melt = 0;
  if (sup < 0 && qs > 0) { Slope s = slopeS(qs, den, nf); real co = s.r2 * rootr(s.r * s.rb), m = xka / xlf * sup * PI / 2 * nf * (precs1 * s.r2 + precs2 * venf * co) / den; m = minr(maxr(m * h, -qs), 0); melt = m; qs += m; qr -= m; t += xlf / cp * m; }
  sup = T0 - t;
  if (sup < 0 && qi > 0) { qc += qi; t -= xlf / cp * qi; qi = 0; }
  if (sup > 40 && qc > 0) { qi += qc; t += xlf / cp * qc; qc = 0; }
  if (iceOn > 0 && sup > 0) { real k = (real)100 * (expr((real).66 * minr(sup, 50)) - 1); if (qc > 0) { real f = minr(k * den / denr / xncr * qc * qc * h, qc); qi += f; qc -= f; t += xlf / cp * f; }
    if (qr > 0) { Slope s = slopeR(qr, den); real x = s.r3 * s.r3 * s.r, f = minr(20 * PI * PI * k * n0r * denr / den * x * h, qr); qs += f; qr -= f; t += xlf / cp * f; } }
  sup = T0 - t; nf = n0fac(sup); real ew = es(t), ei = esi(t), qsw = eps * ew / (p - ew), qsi = sup > 0 ? eps * ei / (p - ei) : qsw, rhw = qv / qsw, rhi = qv / qsi; visc = (real)1.496e-6 * t * rootr(t) / (t + 120) / den; diffus = (real)8.794e-5 * powr(t, (real)1.81) / p; xka = (real)1.414e3 * visc * den; venf = powr(visc / diffus, (real).3333333) / rootr(visc) * rootr(rootr(den0 / den));
  real w1 = den * xl * xl / (xka * Rv * t * t) + 1 / (qsw * diffus) , w2 = den * xls * xls / (xka * Rv * t * t) + 1 / (qsi * diffus), praut = 0, pracw = 0, prevp = 0, psaci = 0, psacw = 0, pidep = 0, psdep = 0, pigen = 0, psaut = 0, psevp = 0; Slope sr = slopeR(qr, den), ss = slopeS(qs, den, nf);
  if (qc > qc0) praut = minr(qck1 * powr(qc, (real)(7. / 3)), qc / h);
  if (qr > (real)1e-9 && qc > (real)1e-15) pracw = minr(pacrr * sr.r3 * sr.rb * qc * fac, qc / h);
  if (qr > 0) { real sat = (qv - qsw) / h; prevp = (rhw - 1) * (precr1 * sr.r2 + precr2 * venf * sr.r2 * rootr(sr.r * sr.rb)) / w1; if (prevp < 0) prevp = maxr(maxr(prevp, -qr / h), sat / 2); else prevp = minr(prevp, sat / 2); }
  if (qs > (real)1e-9 && qc > (real)1e-15) psacw = minr(pacrc * nf * ss.r3 * ss.rb * qc * fac, qc / h);
  if (sup > 0 && iceOn > 0) { real sat = (qv - qsi) / h; int full = 0;
    if (qs > (real)1e-9 && qi > (real)1e-15) { real d = minr(dicon * rootr(den * qi / iceNumber(qi, den)), dimax), vi = (real)1.49e4 * powr(d, (real)1.31), vs = pvts * ss.rb * fac, ac = 2 * ss.r3 + 2 * d * ss.r2 + d * d * ss.r; psaci = PI * qi * expr(-(real).07 * sup) * n0s * nf * absr(vs - vi) * ac / 4; }
    if (qi > 0) { real n = iceNumber(qi, den), d = dicon * rootr(den * qi / n), room = sat - prevp; pidep = 4 * d * n * (rhi - 1) / w2; if (pidep < 0) pidep = maxr(maxr(maxr(pidep, sat / 2), room), -qi / h); else pidep = minr(minr(pidep, sat / 2), room); if (absr(prevp + pidep) >= absr(sat)) full = 1; }
    if (qs > 0 && !full) { real room = sat - prevp - pidep; psdep = (rhi - 1) * nf * (precs1 * ss.r2 + precs2 * venf * ss.r2 * rootr(ss.r * ss.rb)) / w2; if (psdep < 0) psdep = maxr(maxr(maxr(psdep, -qs / h), sat / 2), room); else psdep = minr(minr(psdep, sat / 2), room); if (absr(prevp + pidep + psdep) >= absr(sat)) full = 1; }
    if (sat > 0 && !full) { real room = sat - prevp - pidep - psdep, x = (real)1e3 * expr((real).1 * sup), ro = (real)4.92e-11 * powr(x, (real)1.33); pigen = minr(minr(maxr(0, (ro / den - maxr(qi, 0)) / h), sat), room); }
    if (qi > 0) psaut = maxr(0, (qi - roqimax / den) / h);
    real x = maxr(qi, (real)1e-15), so = (psaut + psaci - pigen - pidep) * h; if (so > x) { x /= so; psaut *= x; psaci *= x; pigen *= x; pidep *= x; } }
  else if (qs > 0 && rhw < 1) { psevp = (rhw - 1) * nf * (precs1 * ss.r2 + precs2 * venf * ss.r2 * rootr(ss.r * ss.rb)) / w1; psevp = minr(maxr(psevp, -qs / h), 0); }
  { real x = maxr(qc, (real)1e-15), so = (praut + pracw + psacw) * h; if (so > x) { x /= so; praut *= x; pracw *= x; psacw *= x; } }
  real cold = sup > 0; qv -= (prevp + psdep + pigen + pidep + psevp) * h; qc = maxr(qc - (praut + pracw + psacw) * h, 0); qr = maxr(qr + (praut + pracw + prevp + (1 - cold) * psacw) * h, 0); qi = maxr(qi - (psaut + psaci - pigen - pidep) * h, 0); qs = maxr(qs + (psdep + psaut + psaci + cold * psacw + psevp) * h, 0);
  real o[15] = { melt / h, praut, pracw, prevp, psaci, psacw, pidep, psdep, pigen, psaut, psevp, qsw, qsi, w1, w2 }; for (int i = 0; i < 15; i++) F1[i] = o[i]; q[0] = qv; q[1] = qc; q[2] = qr; q[3] = qi; q[4] = qs; }
EXPORT real fallSpeed(int n, real x, real den, real t) { if (!(x > (real)1e-12)) return 0; if (n == 1) return iceSpeed(x, den); real f = rootr(den0 / den); return n == 0 ? pvtr * slopeR(x, den).rb * f : pvts * slopeS(x, den, n0fac(T0 - t)).rb * f; }

static int wet[2];                                        // layers that hold any water worth looking at
static void micro(real h) { A(VOL); A(T); A(QL); A(R); A(I); A(S); A(QC); A(Qq); A(PC); int lo = nz, hi = -1; real any[3] = { 0, 0, 0 };
  EACH_ROW(0, nz) { ROW; for (int c = c0; c < c1; c++) { if (!(VOL_[c] > 0)) continue; real q = QC_[c] + Qq_[c], x = R_[c] + I_[c] + S_[c]; int go = x > 0 || QL_[c] > 0; real dry = 1 - q - x; if (!go && iceOn > 0 && T_[c] < T0) { real e = esi(T_[c]); go = q * (PC_[c] - e) > dry * Rd / Rv * e; } if (!go) continue;
      real y[5] = { (q - QL_[c]) / dry, QL_[c] / dry, R_[c] / dry, I_[c] / dry, S_[c] / dry }, tot = q + x; cell(y, T_[c], PC_[c], rho[k] * dry, h);
      R_[c] = dry * y[2]; I_[c] = dry * y[3]; S_[c] = dry * y[4]; Qq_[c] = tot - R_[c] - I_[c] - S_[c] - QC_[c]; any[0] = maxr(any[0], R_[c]); any[1] = maxr(any[1], I_[c]); any[2] = maxr(any[2], S_[c]); if (k < lo) lo = k; if (k > hi) hi = k; } }
  for (int n = 0; n < 3; n++) live[n] = any[n] > 0; wet[0] = lo; wet[1] = hi; }
/* Falling, from the top down. What falls out is reckoned from what is there at the end of the step, so any step is safe. It brings its heat and height along; as much dry air comes up in its place, for the engine keeps the air's density fixed */
static void fall(int n, real h) { real *restrict f = a_[R + n]; A(M); A(Eq); A(T); A(ZC); A(AZ); A(VOL); A(QC); A(Qq); if (!live[n]) return; const real cw = n ? ci : cl, lat = n ? -Lf0 : 0; double out = 0, eo = 0;
  for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) { int q = j * nx + i; real come = 0, heat = 0, floor_ = c_[cGh][q];
    for (int k = nz - 1; k >= kf[q]; k--) { int c = AT(i, j, k); if (!(VOL_[c] > 0) || !(f[c] > 0 || come > 0)) continue; real m = M_[c], dry = 1 - QC_[c] - Qq_[c] - f[c], open = k + 1 < nz ? maxr(AZ_[c + NXY], AZ_[c]) : 1, v = fallSpeed(n, f[c] / dry, rho[k] * dry, T_[c]), a = h * v * rho[k] * dx * dy * open; f[c] = (m * f[c] + come) / (m + a); Eq_[c] += heat / m;
      real go = a * f[c], on = open > 0 ? go * minr(1, AZ_[c] / open) : 0, hit = go - on, t = T_[c] - T0; come = on; heat = 0;
      if (on > 0) { heat = on * (cw * t + lat + g * ZC_[c] - cpd * (T_[c - NXY] - T0) - g * ZC_[c - NXY]); Eq_[c] -= heat / m; }
      if (hit > 0) { real e = hit * (cw * t + lat + g * minr(floor_, ZC_[c]) - cpd * t - g * ZC_[c]); Eq_[c] -= e / m; eo += e; out += hit; real d = hit / (dx * dy); if (n) { c_[cSnow][q] += d; c_[cPack][q] += d; c_[cPourS][q] += d / dt * 3600; } else { c_[cRain][q] += d; c_[cGw][q] += d; c_[cPour][q] += d / dt * 3600; } } } }
  led[n ? lSnow : lRain] += out; led[lFallE] += eo; }
EXPORT void water(void) { int n = (int)(dt / microMax + (real).999); if (n < 1) n = 1; real h = dt / n; for (int i = 0; i < nx * ny; i++) c_[cPour][i] = c_[cPourS][i] = 0;
  for (int j = 0; j < n; j++) { if (j) moist(3); micro(h); if (!live[0] && !live[1] && !live[2]) break; for (int q = 0; q < 3; q++) fall(q, h); } moist(4); }

/* ---------- sunlight and heat rays, one column at a time ---------- */
static const real ALB[5][4] = { { 0, 0, 0, 0 }, { 69, 58, 40, 15 }, { 90, 80, 70, 60 }, { 94, 90, 82, 78 }, { 96, 92, 85, 80 } }, ABST[5][4] = { { 0, 0, 0, 0 }, { 0, 2.5, 4, 5 }, { 0, 2.6, 7, 10 }, { 0, 3.3, 10, 14 }, { 0, 3.7, 10, 15 } }, XMU[4] = { 0, 0.2, 0.5, 1 };
/* Sunlight: Dudhia (1989) with the cloud tables of Stephens (1978), as WRF's SWPARA. From the top down: air (kg/m2), vapor and cloud (g/m2) in each layer. sun: W/m2 on a flat plate at the top. Gives what each layer keeps, W/m2, and what reaches the ground */
EXPORT real sunColumn(int n, const real *air, const real *vap, const real *lwp, real mu, real sun, real *keep) {
  real s0 = sun, down = sun, ww = 0, uv = 0, oa = 0, ob = 0, tot = 0, dsca = 0, dabs = 0, dcld = 0; int il = 0; for (int i = 0; i < 3; i++) if (mu > XMU[i]) il = i; real fx = (mu - XMU[il]) / (XMU[il + 1] - XMU[il]);
  for (int k = 0; k < n; k++) { ww += lwp[k]; uv += vap[k]; real wgm = ww / mu, u = uv * (real)1e-4 / mu, old = tot; tot = (real)2.9 * u / (powr(1 + (real)141.5 * u, (real).635) + (real)5.925 * u); real sca = (real)1e-5 * air[k] / mu, ab = maxr(0, (tot - old) * (s0 - dcld - dsca) / down), alw = minr(logr(wgm + 1) * (real).4342944819, (real)3.999); int jl = (int)alw; real fy = alw - jl;
    real al = (ALB[jl][il] * (1 - fx) + ALB[jl][il + 1] * fx) * (1 - fy) + (ALB[jl + 1][il] * (1 - fx) + ALB[jl + 1][il + 1] * fx) * fy, abc = (ABST[jl][il] * (1 - fx) + ABST[jl][il + 1] * fx) * (1 - fy) + (ABST[jl + 1][il] * (1 - fx) + ABST[jl + 1][il + 1] * fx) * fy;
    real xa = maxr(0, (al - oa) * (s0 - dsca - dabs) / down), xb = maxr(0, (abc - ob) * (s0 - dsca - dabs) / down); dcld += (xa + xb) * down * (real).01; dsca += sca * down; dabs += ab * down; oa = al; ob = abc;
    real tr = 100 - xa - xb - ab * 100 - sca * 100; if (tr < 1) { real f = 99 / (xa + xb + ab * 100 + sca * 100); xa *= f; xb *= f; ab *= f; sca *= f; tr = 1; } keep[k] = down * (xb + ab * 100) * (real).01; down = maxr((real)1e-9, down * tr * (real).01); }
  return down; }
/* (1.66: heat rays go slanting, SECANG in the same file.) */
/* Heat rays in two bands, one of them the window that dry air leaves open: Geen, Czaja & Haigh (2016), numbers from Isca's two_stream_gray_rad.F90. Cloud and rain block both, by the weights in WRF's RRTM (abcw, abice, abrn, absn).
   Top down. dp: share of the standard surface pressure, q: vapor, cl: cloud's own depth. Gives what each layer gains, W/m2, and what comes down at the ground */
#define SB ((real)5.670374e-8)
EXPORT real heatColumn(int n, const real *dp, const real *t, const real *q, const real *cld, real tg, real emis, real *gain, real *space) { static real tr[2][256]; const real win = (real).3732; real back = 0, up = 0; for (int k = 0; k < n; k++) gain[k] = 0;
  for (int b = 0; b < 2; b++) { const real w = b ? win : 1 - win; real d = 0; for (int k = 0; k < n; k++) { real x = q[k], od = (b ? (real).2150 + (real)147.11 * x + (real)1.0814e4 * x * x : (real).1 + (real)23.8 * logr(254 * x + 1)) * dp[k] + cld[k]; od += (b ? (real).0954 : (real).2023) * P_[22] * dp[k]; tr[b][k] = expr(-od); real e = w * SB * sq(sq(t[k])), nd = d * tr[b][k] + e * (1 - tr[b][k]); gain[k] += d - nd; d = nd; } back += d;
    real u = emis * w * SB * sq(sq(tg)) + (1 - emis) * d; for (int k = n - 1; k >= 0; k--) { real e = w * SB * sq(sq(t[k])), nu = u * tr[b][k] + e * (1 - tr[b][k]); gain[k] += u - nu; u = nu; } up += u; }
  *space = up; return back; }
static real spaceUp; EXPORT real toSpace(void) { return spaceUp; }
/* sx, sy, sz: direction to the Sun. solar: W/m2 facing it, 0 at night. Slopes and shadows of mountains: plain geometry. The share of light that comes from the whole sky: the fit in SWPARA */
EXPORT void radiate(real sx, real sy, real sz, real solar) { A(VOL); A(T); A(QL); A(R); A(I); A(S); A(QC); A(Qq); A(PC); A(RAD); A(ZC); static real air[256], vap[256], lwp[256], keep[256], dp[256], t[256], q[256], cld[256], gain[256]; double sp = 0; const real cell_ = dx * dy; real peak = 0; for (int i = 0; i < nx * ny; i++) peak = maxr(peak, c_[cGh][i]);
  const int up = 4; real pt = PC_[AT(0, 0, nz - 1)] - (real).5 * rho[nz - 1] * g * dz[nz - 1];
  for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) { int o = j * nx + i, n = 0; for (; n < up; n++) { dp[n] = pt / up / 101325; air[n] = pt / up / g; vap[n] = lwp[n] = cld[n] = 0; t[n] = T_[AT(i, j, nz - 1)]; q[n] = 0; }
    for (int k = nz - 1; k >= kf[o]; k--, n++) { int c = AT(i, j, k); real m = rho[k] * VOL_[c] * dz[k]; air[n] = m; dp[n] = m * g / 101325; t[n] = T_[c]; real v = QC_[c] + Qq_[c] - QL_[c]; q[n] = maxr(v, 0); vap[n] = 1000 * m * q[n]; lwp[n] = 1000 * m * (QL_[c] + (real).1 * I_[c] + (real).05 * R_[c] + (real).02 * S_[c]); cld[n] = (real)1660 * m * ((real).144 * QL_[c] + (real).0735 * I_[c] + (real)3.3e-4 * R_[c] + (real)2.34e-3 * S_[c]); }
    real lw = heatColumn(n, dp, t, q, cld, c_[cTg][o], c_[cEmis][o], gain, &spaceUp); sp += spaceUp; for (int k = 0; k < n; k++) keep[k] = 0; real sw = 0;
    c_[cShade][o] = 0; if (sz > (real)1e-3 && solar > 0) { sw = sunColumn(n, air, vap, lwp, sz, solar * sz, keep); real top = solar * sz, diff = minr(1, 1 / maxr((real).1, (real)2.1 - (real)2.8 * logr(maxr(logr(top / maxr(sw, (real)1e-3)), (real)1e-6)))), h = rootr(sx * sx + sy * sy), lit = 1;
      if (h > (real)1e-3) { real st = minr(dx, dy), ux = sx / h, uy = sy / h, rise = sz / h, z = c_[cGh][o]; for (int a = 1; a < 400; a++) { real d = a * st, zz = z + d * rise; if (zz > peak) break; real x = i + ux * d / dx, y = j + uy * d / dy; if (x < 0 || y < 0 || x > nx - 1 || y > ny - 1) break; int xi = (int)x, yi = (int)y; if (xi > nx - 2) xi = nx > 1 ? nx - 2 : 0; if (yi > ny - 2) yi = ny > 1 ? ny - 2 : 0; real fx = x - xi, fy = y - yi; int e = yi * nx + xi, ex = nx > 1, ey = ny > 1 ? nx : 0; real gz = (c_[cGh][e] * (1 - fx) + c_[cGh][e + ex] * fx) * (1 - fy) + (c_[cGh][e + ey] * (1 - fx) + c_[cGh][e + ex + ey] * fx) * fy; if (gz > zz) { lit = 0; break; } } }
      real slope = maxr(0, sz - sx * c_[cGx][o] - sy * c_[cGy][o]);             // sunlight on a unit of map area of tilted ground
      c_[cShade][o] = lit; sw *= diff + (1 - diff) * lit * slope / sz; }
    c_[cSW][o] = sw; c_[cLW][o] = lw; n = up; for (int k = nz - 1; k >= kf[o]; k--, n++) RAD_[AT(i, j, k)] = (gain[n] + keep[n]) * cell_; }
  spaceUp = sp / (nx * ny); }

/* ---------- the ground: warmed by the Sun, cooled by its own rays, trading heat and vapor with the air ---------- */
/* Exchange with the air: WRF's module_sf_sfclay.F (Zhang & Anthes 1982; Paulson 1970; Beljaars 1994). z: height of the air's middle, u: wind, dth: air minus ground, both as potential temperature. Gives friction speed and the two resistances */
static void exchange(real z, real z0, real u, real dth, real dthv, real th, real tg, real flux, real *ust, real *mol, real *wind, real *psit, real *psiq, real *psix) { const real K = (real).4; real ln = logr(z / z0), vc = powr(maxr(g / tg * 1000 * maxr(flux, 0), 0), (real)(1. / 3)), ws = maxr(rootr(u * u + vc * vc), (real).1), br = g / th * z * dthv / (ws * ws), pm = 0, ph = 0; if (*mol < 0) br = minr(br, 0);
  if (br >= (real).2) pm = ph = maxr(-10 * ln, -10); else if (br > 0) pm = ph = maxr(-5 * br * ln / ((real)1.1 - 5 * br), -10); else if (br < 0) { real zol = *ust < (real).01 ? br * ln : K * g / th * z * *mol / (*ust * *ust); zol = maxr(minr(zol, 0), (real)-9.9999); real x = rootr(rootr(1 - 16 * zol)), y = x * x, at; { double w = x, s = 0; w = (w - 1) / (w + 1); double w2 = w * w; for (int i = 25; i > 0; i -= 2) s = 1.0 / i - w2 * s; at = (real)(w * s); } pm = 2 * logr((1 + x) / 2) + logr((1 + y) / 2) - 2 * at; ph = 2 * logr((1 + y) / 2); pm = minr(pm, (real).9 * ln); ph = minr(ph, (real).9 * ln); }
  *psix = ln - pm; *psit = maxr(ln - ph, 2); *psiq = logr(K * *ust * z / (real)2.4e-5 + z / (real).01) - ph; *ust = maxr((real).5 * *ust + (real).5 * K * ws / *psix, (real).1); *mol = K * dth / *psit; *wind = ws; }
static const real SZ[5] = { .01, .02, .04, .08, .16 };
#define KAPPA ((real)5e-7)
/* Heat going down into the soil for h seconds, in five layers over a deep one that keeps its warmth. in: W/m2 entering at the top */
EXPORT void soil(int o, real in, real h) { real C = c_[cSoilC][o], fl[6], *t[6]; for (int i = 0; i < 5; i++) t[i] = c_[cSoil1 + i] + o; t[5] = c_[cDeep] + o; int n = (int)(h / 40) + 1; h /= n; for (int m = 0; m < n; m++) { fl[0] = in; for (int i = 0; i < 5; i++) fl[i + 1] = KAPPA * C * (*t[i] - *t[i + 1]) / ((SZ[i] + (i < 4 ? SZ[i + 1] : SZ[i])) / 2); for (int i = 0; i < 5; i++) *t[i] += h * (fl[i] - fl[i + 1]) / (C * SZ[i]); } c_[cTg][o] = *t[0]; }
static void land(void) { A(U); A(V); A(AX); A(AY); A(DA); A(T); A(QL); A(QC); A(Qq); A(Eq); A(IM); A(DRAG); A(IMU); A(IMV); A(VOL); double sh = 0, ev = 0, ee = 0; const real K = (real).4, area = dx * dy;
  for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) { int o = j * nx + i; real ta = 0, qa = 0, ua = 0, va = 0; for (int k = kf[o]; k <= kt[o]; k++) { int c = AT(i, j, k); real w = DA_[c]; if (!(w > 0)) continue; ta += w * T_[c]; qa += w * (QC_[c] + Qq_[c] - QL_[c]); real a = AX_[c] > 0, b = AX_[c + 1] > 0, d = AY_[c] > 0, e = AY_[c + NX] > 0; ua += w * (a * U_[c] + b * U_[c + 1]) / maxr(a + b, 1); va += w * (d * V_[c] + e * V_[c + NX]) / maxr(d + e, 1); }
    real tg = c_[cTg][o], ps = c_[cPs][o], z = c_[cZa][o], snow = c_[cPack][o] > (real).1, e = tg < T0 && iceOn > 0 ? esi(tg) : es(tg), qg = Rd / Rv * e / (ps - e); qg /= 1 + qg; real lift = powr(100000 / ps, Rd / cpd), th = (ta + g / cpd * z) * lift, dth = th - tg * lift, dthv = th * (1 + (real).608 * qa) - tg * lift * (1 + (real).608 * qg), wind, pt, pq, px, u = rootr(ua * ua + va * va), r = ps / (Rd * tg);
    real flux = maxr((c_[cSH][o] / cpd + (real).608 * tg * c_[cLH][o] / L0) / r, 0); exchange(z, c_[cZ0][o], u, dth, dthv, th, tg, flux, c_[cUst] + o, c_[cMol] + o, &wind, &pt, &pq, &px); real ust = c_[cUst][o], lat = L0 + (cpv - cl) * (tg - T0) + (snow > 0 || tg < T0 ? Lf0 : 0);
    real H = cpd * r * ust * K / pt * (tg - ta - g / cpd * z), Ev = r * (snow > 0 ? 1 : c_[cMoist][o]) * ust * K / pq * (qg - qa); if (Ev > 0) { if (snow > 0) Ev = minr(Ev, c_[cPack][o] / dt); } else Ev = maxr(Ev, -r * qa);
    if (c_[cKind][o] < 1) { real rn = (1 - (snow > 0 ? (real).75 * minr(1, c_[cPack][o] / 10) + c_[cAlb][o] * maxr(0, 1 - c_[cPack][o] / 10) : c_[cAlb][o])) * c_[cSW][o] + c_[cEmis][o] * (c_[cLW][o] - SB * sq(sq(tg))); soil(o, rn - H - lat * Ev, dt);
      if (snow > 0) { c_[cPack][o] = maxr(0, c_[cPack][o] - Ev * dt); real over = c_[cSoil1][o] - T0; if (over > 0) { real can = over * c_[cSoilC][o] * SZ[0] / Lf0, m = minr(can, c_[cPack][o]); c_[cPack][o] -= m; c_[cMelt][o] += m; c_[cSoil1][o] -= m * Lf0 / (c_[cSoilC][o] * SZ[0]); c_[cTg][o] = c_[cSoil1][o]; } } }
    c_[cSH][o] = H; c_[cLH][o] = lat * Ev; real hv = L0 + cpv * (tg - T0), cd = ust * ust / wind;
    for (int k = kf[o]; k <= kt[o]; k++) { int c = AT(i, j, k); real w = DA_[c]; DRAG_[c] = w * cd; if (!(w > 0)) continue; real a = area * w * dt, de = a * (H + Ev * (hv - cpd * (T_[c] - T0))); Eq_[c] += de * IM_[c]; Qq_[c] += a * Ev * IM_[c]; sh += a * H; ev += a * Ev; ee += de - a * H; } }
  led[lSH] += sh; led[lEvap] += ev; led[lEvapE] += ee; mergeLine(Eq_); mergeLine(Qq_); wrap(DRAG_);
  int top = 0; for (int o = 0; o < nx * ny; o++) if (kt[o] > top) top = kt[o]; double dk = 0;
  EACH_ROW(0, top + 1) { ROW; for (int c = c0; c < c1; c++) { real d = (DRAG_[c] + DRAG_[c - 1]) * (real).5; if (d > 0 && AX_[c] > 0) { real f = 1 / (1 + dt * d / (AX_[c] * dz[k])), v = U_[c] * f; dk += (real).5 / IMU_[c] * (U_[c] * U_[c] - v * v); U_[c] = v; } d = (DRAG_[c] + DRAG_[c - NX]) * (real).5; if (d > 0 && AY_[c] > 0) { real f = 1 / (1 + dt * d / (AY_[c] * dz[k])), v = V_[c] * f; dk += (real).5 / IMV_[c] * (V_[c] * V_[c] - v * v); V_[c] = v; } } }
  led[lDrag] += dk; }

/* ---------- edges ---------- */
static real *farU, *farV; EXPORT real *farWind(int n) { if (!farU) { farU = take((nz + 1) * sizeof(real)); farV = take((nz + 1) * sizeof(real)); } return n ? farV : farU; }
static void sponge(void) { A(RS); A(RU); A(RV); A(RW); A(Eq); A(Qq); A(R); A(I); A(S); A(U); A(V); A(W); A(M); A(IMU); A(IMV); A(IMW); A(AX); A(AY); A(AZ); double se = 0, sq_ = 0, sk = 0;
  for (int k = 0; k < nz; k++) { real me = 0, mq = 0; if (farMean > 0) { double a = 0, b = 0, m = 0; for (int j = 0; j < ny; j++) { ROW; for (int c = c0; c < c1; c++) { a += M_[c] * Eq_[c]; b += M_[c] * (Qq_[c]); m += M_[c]; } } if (m > 0) { me = a / m; mq = b / m; } }
    for (int j = 0; j < ny; j++) { ROW; double e = 0, q = 0, K = 0; for (int c = c0; c < c1; c++) { real s = dt * RS_[c], f = 1 / (1 + s); if (s > 0) { real x = (Eq_[c] + s * me) * f, y = (Qq_[c] + s * mq) * f, r = f - 1, dr = r * R_[c], di = r * (I_[c] + S_[c]); e += M_[c] * (x - Eq_[c]); q += M_[c] * (y - Qq_[c] + dr + di); Eq_[c] = x; Qq_[c] = y; R_[c] *= f; I_[c] *= f; S_[c] *= f; }
        s = dt * RU_[c]; if (s > 0 && AX_[c] > 0) { real v = (U_[c] + s * farU[k]) / (1 + s); K += (real).5 / IMU_[c] * (v * v - U_[c] * U_[c]); U_[c] = v; } s = dt * RV_[c]; if (s > 0 && AY_[c] > 0) { real v = (V_[c] + s * farV[k]) / (1 + s); K += (real).5 / IMV_[c] * (v * v - V_[c] * V_[c]); V_[c] = v; } s = dt * RW_[c]; if (s > 0 && AZ_[c] > 0) { real v = W_[c] / (1 + s); K += (real).5 / IMW_[c] * (v * v - W_[c] * W_[c]); W_[c] = v; } } se += e; sq_ += q; sk += K; } }
  led[lSpE] += se; led[lSpQ] += sq_; led[lSpK] += sk; }

/* ---------- one time step ---------- */
EXPORT double fastest(void) { A(U); A(V); A(W); real m = (real)1e-9, ix = 1 / dx, iy = ny > 1 ? 1 / dy : 0; EACH_ROW(0, nz) { ROW; real z = 1 / dz[k]; for (int c = c0; c < c1; c++) m = maxr(m, maxr(absr(U_[c]), absr(U_[c + 1])) * ix + maxr(absr(V_[c]), absr(V_[c + NX])) * iy + maxr(absr(W_[c]), absr(W_[c + NXY])) * z); } return m; }
EXPORT void look(void) { for (int n = 0; n < 3; n++) live[n] = some(a_[R + n]); }
EXPORT void step(double h, double tol, int most, int edges) { dt = h; A(U); A(V); A(W); A(Eq); A(Qq); A(U0); A(V0); A(W0); A(E0); A(Q0); A(dU); A(dV); A(dW); A(dE); A(dQ); A(IM); A(IMU); A(IMV); A(IMW); A(PHI); A(B); A(BW); A(RAD);
  look(); for (int i = 0; i < 8; i++) if (i < 5 || live[i - 5]) __builtin_memcpy(a_[U0 + i], a_[i], N * sizeof(real));
  const real as[3] = { 0, .75, 1. / 3 }, sh[3] = { 1. / 6, 1. / 6, 2. / 3 };
  for (int s = 0; s < 3; s++) { real a = as[s], b = 1 - a, bd = b * dt; wrap(Eq_); wrap(Qq_); rates(dt * sh[s]); for (int n = 0; n < 3; n++) carry(n, a, b); wrap(PHI_);
    EACH_ROW(0, nz) { ROW; real iz = k ? 1 / dw[k] : 0; for (int c = c0; c < c1; c++) { real m = bd * IM_[c]; Eq_[c] = a * E0_[c] + b * Eq_[c] + m * dE_[c]; Qq_[c] = a * Q0_[c] + b * Qq_[c] + m * dQ_[c];
        real on = IMU_[c] > 0; U_[c] = on * (a * U0_[c] + b * U_[c] + bd * (dU_[c] * IMU_[c] - (PHI_[c] - PHI_[c - 1]) / dx)); on = IMV_[c] > 0; V_[c] = on * (a * V0_[c] + b * V_[c] + bd * (dV_[c] * IMV_[c] - (PHI_[c] - PHI_[c - NX]) / dy));
        on = IMW_[c] > 0; W_[c] = on * (a * W0_[c] + b * W_[c] + bd * (dW_[c] * IMW_[c] + B_[c - NXY] + BW_[c] * (B_[c] - B_[c - NXY]) - (PHI_[c] - PHI_[c - NXY]) * iz)); } }
    mergeLine(Eq_); mergeLine(Qq_); for (int n = 0; n < 3; n++) if (live[n]) merge(a_[R + n], 0); merge(U_, 1); if (ny > 1) merge(V_, 2); merge(W_, 3);
    if (s == 2) { if (turbOn > 0) { wrap(U_); wrap(V_); wrap(W_); turbulence(); }
      if (groundOn > 0) { double x = 0; EACH_ROW(0, nz) { ROW; double y = 0; for (int c = c0; c < c1; c++) { Eq_[c] += dt * RAD_[c] * IM_[c]; y += RAD_[c]; } x += y; } led[lRad] += x * dt; wrap(U_); wrap(V_); land(); }
      if (edges) sponge(); if (turbOn > 0 || groundOn > 0) { merge(U_, 1); if (ny > 1) merge(V_, 2); merge(W_, 3); mergeLine(Eq_); mergeLine(Qq_); } }
    project(bd, tol, most); moist(s == 2 ? 4 : 3); }
  if (rainOn > 0) { look(); water(); } }
/* total of a field times the mass of its cells: 0 water, 1 cloud, 2 rain, 3 ice, 4 snow, 5 energy (from the background), 6 wind, 7 mass */
EXPORT double total(int n) { A(M); double s = 0; EACH_ROW(0, nz) { ROW; for (int c = c0; c < c1; c++) { double x = 0; switch (n) { case 0: x = (double)a_[Qq][c] + a_[QC][c] + a_[R][c] + a_[I][c] + a_[S][c]; break; case 1: x = a_[QL][c]; break; case 2: x = a_[R][c]; break; case 3: x = a_[I][c]; break; case 4: x = a_[S][c]; break; case 5: x = a_[Eq][c]; break; case 7: x = 1; break; case 6: s += (a_[IMU][c] > 0 ? .5 * sq(a_[U][c]) / a_[IMU][c] : 0) + (a_[IMV][c] > 0 ? .5 * sq(a_[V][c]) / a_[IMV][c] : 0) + (a_[IMW][c] > 0 ? .5 * sq(a_[W][c]) / a_[IMW][c] : 0); } s += x * M_[c]; } } return s; }
