/* air.c: warm, moist air in a room with walls, benches, a door and vents. Slow flow that can't be squashed by its own motion, but that does swell when it is heated.
   The equations, the fits and what is left out are listed at the top of room.js. Compiled by build.sh to air-wasm.js.
   Grid: cell c = i + X*(j + Y*k), k upward. u, v, w sit on the low side of their cell. One layer of cells around everything is not air.
   kind: 0 solid, 1 air, 2 the open air outside (fixed state, pressure 0). a = open share of each side, 0 to 1. */
#define EXPORT __attribute__((visibility("default")))
#define N 262144                       /* most cells */
typedef float F;
typedef unsigned char B;
#define ARR(name) EXPORT F name[N];
static int X, Y, Z, C, SY, SZ; static F dx, idx;
EXPORT B kind[N];
F u[N], v[N], w[N], ax[N], ay[N], az[N];                 /* wind m/s, openings */
F n[N], q[N], f[N], l[N], en[N];                          /* mol/m3: all gas, vapor in it, fart gas in it, fog water (liquid); and the heat the gas holds, J/m3 */
F heat[N], sn[N], sq[N], sf[N];                          /* sources: W/m3; volume of new gas per second (1/s) is worked out from the next three, mol/m3/s */
F stemp[N];                                              /* temperature of the gas put in, times its mol/m3/s */
F drag[N], fx[N], fy[N], fz[N];                          /* 1/m for things that slow the air; pushes in m/s2 */
F p[N], nu[N], rho[N], dv[N];
static F u1[N], v1[N], w1[N], g1[N], g2[N], g3[N];
static F lnn[N];
static F bx[N], by[N], bz[N];
static F P0, R = 8.314462f, G, amb_n, amb_q, amb_rho, Mf = 0.028f, CP, Pr = 0.71f;
static const F Md = 0.028964f, Mw = 0.0180153f;
static F out[16];
/* links that hand a sideways velocity across a wall, so that the scheme doesn't see still air inside solids */
static int gc[3], gdst[3][N], gsrc[3][N];
static int sealed;                                       /* 1 when no opening reaches the air outside: then the room cannot change its volume */

EXPORT void *ptr(int i) { void *t[] = { kind, u, v, w, ax, ay, az, n, q, f, l, heat, sn, sq, sf, stemp, drag, fx, fy, fz, p, nu, rho, dv, out, en }; return t[i]; }
EXPORT F cpMol(void) { return CP; }
/* give every cell the heat that goes with the temperature its gas has now: call after setting n, before stepping */
EXPORT void heatFromT(void) { for (int c = 0; c < C; c++) if (kind[c]) en[c] = CP * P0 / R; }

static F abs_(F a) { return a < 0 ? -a : a; }
static F max_(F a, F b) { return a > b ? a : b; }
static F min_(F a, F b) { return a < b ? a : b; }
static F sqrt_(F a) { return __builtin_sqrtf(a); }
static F ln_(F x) {                                      /* natural logarithm, 1e-6 */
  union { F f; int i; } a = { x }; int e = (a.i >> 23) - 127; a.i = (a.i & 0x7fffff) | 0x3f800000; F m = a.f; if (m > 1.41421356f) { m *= .5f; e++; }
  F t = (m - 1) / (m + 1), s = t * t; return 2 * t * (1 + s * (.33333333f + s * (.2f + s * .14285714f))) + e * .69314718f; }
static F lim(F a, F b) { return a * b > 0 ? 2 * a * b / (a + b) : 0; }   /* van Leer */

/* ---------- pressure: sum of b * (p_neighbor - p) = d, by conjugate gradients with a multigrid step in front ---------- */
#define LV 7
typedef struct { int X, Y, Z, C; F *bx, *by, *bz, *id, *x, *d, *r; B *on; } Lev;
static B onb[N * 2]; static int usedon;
static Lev L[LV]; static int nl;
static F pool[N * 4]; static B poolb[N]; static F id0[N], px[N], pr[N], pz[N], pd[N], pq[N];
static int usedf, usedb;
static F *take(int k) { F *a = pool + usedf; usedf += k; return a; }
static void levels(void) {
  usedf = usedb = usedon = 0; Lev *a = &L[0]; a->X = X; a->Y = Y; a->Z = Z; a->C = C; a->bx = bx; a->by = by; a->bz = bz; a->id = id0; a->x = pz; a->d = pr; a->r = g1; a->on = kind; nl = 1;   /* level 0 reads the kinds; coarser levels get their own mask */
  while (nl < LV) { Lev *b = &L[nl - 1], *c = &L[nl]; int x = (b->X - 2 + 1) / 2 + 2, y = (b->Y - 2 + 1) / 2 + 2, z = (b->Z - 2 + 1) / 2 + 2; if (b->X - 2 < 3 && b->Y - 2 < 3 && b->Z - 2 < 3) break;
    c->X = x; c->Y = y; c->Z = z; c->C = x * y * z; if (usedf + 7 * c->C > 4 * N || usedon + c->C > 2 * N) break; c->bx = take(c->C); c->by = take(c->C); c->bz = take(c->C); c->id = take(c->C); c->x = take(c->C); c->d = take(c->C); c->r = take(c->C); c->on = onb + usedon; usedon += c->C; nl++; } }
#define MAP(i) (((i) + 1) >> 1)
static void coefs(void) {
  for (int m = 0; m < nl; m++) { Lev *a = &L[m]; int sy = a->X, sz = a->X * a->Y;
    if (m) { Lev *b = &L[m - 1]; for (int c = 0; c < a->C; c++) { a->bx[c] = a->by[c] = a->bz[c] = 0; a->on[c] = 0; }
      for (int k = 0; k < b->Z; k++) for (int j = 0; j < b->Y; j++) for (int i = 0; i < b->X; i++) { int c = i + b->X * (j + b->Y * k), I = MAP(i), J = MAP(j), K = MAP(k), e = I + sy * J + sz * K;
        if (I >= a->X || J >= a->Y || K >= a->Z) continue; if (b->id[c] > 0) a->on[e] = 1;
        if (i && MAP(i - 1) != I) a->bx[e] += b->bx[c]; if (j && MAP(j - 1) != J) a->by[e] += b->by[c]; if (k && MAP(k - 1) != K) a->bz[e] += b->bz[c]; } }
    for (int c = 0; c < a->C; c++) { F s = a->bx[c] + a->by[c] + a->bz[c] + (c + 1 < a->C ? a->bx[c + 1] : 0) + (c + sy < a->C ? a->by[c + sy] : 0) + (c + sz < a->C ? a->bz[c + sz] : 0); int in = m ? a->on[c] : a->on[c] == 1; a->id[c] = in && s > 1e-12f ? 1 / s : 0; } } }
static void smooth(Lev *a, int color) { int x = a->X, sy = x, sz = x * a->Y; F *p = a->x, *d = a->d;
  for (int k = 1; k < a->Z - 1; k++) for (int j = 1; j < a->Y - 1; j++) { int o = sy * j + sz * k; for (int i = 1 + ((j + k + color) & 1); i < x - 1; i += 2) { int c = o + i;
    p[c] = (a->bx[c] * p[c - 1] + a->bx[c + 1] * p[c + 1] + a->by[c] * p[c - sy] + a->by[c + sy] * p[c + sy] + a->bz[c] * p[c - sz] + a->bz[c + sz] * p[c + sz] - d[c]) * a->id[c]; } } }
static void resid(Lev *a) { int x = a->X, sy = x, sz = x * a->Y; F *p = a->x, *d = a->d, *r = a->r;
  for (int k = 1; k < a->Z - 1; k++) for (int j = 1; j < a->Y - 1; j++) { int o = sy * j + sz * k; for (int i = 1; i < x - 1; i++) { int c = o + i;
    F s = d[c] - (a->bx[c] * (p[c - 1] - p[c]) + a->bx[c + 1] * (p[c + 1] - p[c]) + a->by[c] * (p[c - sy] - p[c]) + a->by[c + sy] * (p[c + sy] - p[c]) + a->bz[c] * (p[c - sz] - p[c]) + a->bz[c + sz] * (p[c + sz] - p[c])); r[c] = a->id[c] > 0 ? s : 0; } } }
static void cycle(int m) { Lev *a = &L[m]; if (m == nl - 1) { for (int i = 0; i < 12; i++) { smooth(a, i & 1); } for (int i = 11; i >= 0; i--) smooth(a, i & 1); return; }
  smooth(a, 0); smooth(a, 1); resid(a); Lev *b = &L[m + 1]; int sy = b->X, sz = b->X * b->Y; for (int c = 0; c < b->C; c++) b->d[c] = b->x[c] = 0;
  for (int k = 1; k < a->Z - 1; k++) for (int j = 1; j < a->Y - 1; j++) { int o = a->X * (j + a->Y * k), e = sy * MAP(j) + sz * MAP(k); for (int i = 1; i < a->X - 1; i++) b->d[e + MAP(i)] += a->r[o + i]; }
  cycle(m + 1);
  for (int k = 1; k < a->Z - 1; k++) for (int j = 1; j < a->Y - 1; j++) { int o = a->X * (j + a->Y * k), e = sy * MAP(j) + sz * MAP(k); for (int i = 1; i < a->X - 1; i++) if (a->id[o + i] > 0) a->x[o + i] += b->x[e + MAP(i)]; }
  smooth(a, 1); smooth(a, 0); }
static double dot(F *a, F *b) { double s = 0; for (int k = 1; k < Z - 1; k++) { float t = 0; for (int c = k * SZ; c < (k + 1) * SZ; c++) t += a[c] * b[c]; s += t; } return s; }
static int pre = 1; EXPORT void precond(int on) { pre = on; }
static int solve(F *d, F *p, F tol, int most) {          /* L p = d, starting from the p that is there. L is negative, so solve (-L) p = -d. tol counts against the size of d itself */
  double rz = 0; int it = 0; F sc = 0; for (int c = 0; c < C; c++) { pq[c] = 0; if (kind[c] == 1) sc = max_(sc, abs_(d[c])); }
  tol *= max_(sc, 1e-9f); out[6] = sc;
#define APPLY(P, Q) for (int k = 1; k < Z - 1; k++) for (int j = 1; j < Y - 1; j++) { int o = SY * j + SZ * k; for (int i = 1; i < X - 1; i++) { int c = o + i; \
    Q[c] = -(bx[c] * (P[c - 1] - P[c]) + bx[c + 1] * (P[c + 1] - P[c]) + by[c] * (P[c - SY] - P[c]) + by[c + SY] * (P[c + SY] - P[c]) + bz[c] * (P[c - SZ] - P[c]) + bz[c + SZ] * (P[c + SZ] - P[c])); } }
  APPLY(p, pq) for (int c = 0; c < C; c++) { px[c] = kind[c] == 1 && id0[c] > 0 ? -d[c] - pq[c] : 0; pd[c] = 0; }
  for (it = 0; it < most; it++) { F worst = 0; for (int c = 0; c < C; c++) worst = max_(worst, abs_(px[c])); out[0] = worst; if (worst < tol) break;
    for (int c = 0; c < C; c++) { pz[c] = 0; pr[c] = -px[c]; } if (pre) cycle(0); else for (int c = 0; c < C; c++) pz[c] = px[c] * id0[c];
    if (sealed) { double t = 0; int mm = 0; for (int c = 0; c < C; c++) if (kind[c] == 1) { t += pz[c]; mm++; }        /* with no way out, pressure is fixed only up to a constant: take that constant out */
      F mean = mm ? (F)(t / mm) : 0; for (int c = 0; c < C; c++) if (kind[c] == 1) pz[c] -= mean; }
    double z = dot(px, pz), be = it ? z / rz : 0; rz = z; for (int c = 0; c < C; c++) pd[c] = pz[c] + (F)be * pd[c];
    APPLY(pd, pq) double g = dot(pd, pq); if (!(g > 0)) break; F al = (F)(z / g); for (int c = 0; c < C; c++) { if (kind[c] == 1) { p[c] += al * pd[c]; px[c] -= al * pq[c]; } } }
  return it; }

/* ---------- setting up ---------- */
EXPORT void setup(int x, int y, int z, F d, F press, F grav) { X = x; Y = y; Z = z; SY = x; SZ = x * y; C = x * y * z; dx = d; idx = 1 / d; P0 = press; G = grav; CP = 29.2f; levels(); }
EXPORT void outside(F an, F aq) { amb_n = an; amb_q = aq; amb_rho = (an - aq) * Md + aq * Mw; for (int c = 0; c < C; c++) if (kind[c] == 2) { n[c] = an; q[c] = aq; f[c] = l[c] = p[c] = 0; rho[c] = amb_rho; en[c] = CP * P0 / R; } }
EXPORT void fartMass(F m) { Mf = m; }
/* call after kind or the openings change */
EXPORT void shape(void) {
  for (int c = 0; c < C; c++) { int i = c % X, j = c / SY % Y, k = c / SZ; if (!i || kind[c] == 0 || kind[c - 1] == 0 || (kind[c] == 2 && kind[c - 1] == 2)) ax[c] = 0; if (!j || kind[c] == 0 || kind[c - SY] == 0 || (kind[c] == 2 && kind[c - SY] == 2)) ay[c] = 0; if (!k || kind[c] == 0 || kind[c - SZ] == 0 || (kind[c] == 2 && kind[c - SZ] == 2)) az[c] = 0;
    if (ax[c] <= 0) u[c] = 0; if (ay[c] <= 0) v[c] = 0; if (az[c] <= 0) w[c] = 0; }
  int s[3] = { 1, SY, SZ }; F *a[3] = { ax, ay, az };
  sealed = 1; for (int d = 0; d < 3; d++) for (int c = SZ; c < C; c++) if (a[d][c] > 0 && kind[c] + kind[c - s[d]] == 3) sealed = 0;
  for (int d = 0; d < 3; d++) { gc[d] = 0; for (int c = SZ; c < C - SZ; c++) { int i = c % X, j = c / SY % Y; if (!i || !j || i == X - 1 || j == Y - 1 || a[d][c] > 0) continue; if (kind[c] == 1 || kind[c - s[d]] == 1) continue;
    for (int e = 0; e < 3; e++) { if (e == d) continue; int g = a[d][c + s[e]] > 0 ? c + s[e] : a[d][c - s[e]] > 0 ? c - s[e] : -1; if (g >= 0) { gdst[d][gc[d]] = c; gsrc[d][gc[d]++] = g; break; } } } } }

/* ---------- one step ---------- */
/* speed of change of one wind component by the wind carrying it (upwind, second order in space and time, with van Leer's limiter) and by stirring */
static void carry(F *a, F *o, F *g, int dir, F dt) { F co = dt * idx; int s[3] = { 1, SY, SZ }, D = s[dir];
  for (int k = 1; k < Z - 1; k++) for (int j = 1; j < Y - 1; j++) for (int i = 1; i < X - 1; i++) { int c = i + SY * j + SZ * k; if (o[c] <= 0) { g[c] = 0; continue; }
    F t = 0, vis = 0, m = .5f * (nu[c] + nu[c - D]);
    for (int e = 0; e < 3; e++) { int S = s[e]; F *b = e == 0 ? u : e == 1 ? v : w; F U = e == dir ? a[c] : .25f * (b[c] + b[c - D] + b[c + S] + b[c + S - D]);
      F am = a[c - S], a0 = a[c], ap = a[c + S], dm = a0 - am, dp = ap - a0;
      if (U > 0) { int far = (e == 0 ? i > 1 : e == 1 ? j > 1 : k > 1); F ds = far ? am - a[c - 2 * S] : 0; t -= U * (dm + .5f * (1 - co * U) * (lim(dm, dp) - lim(ds, dm))); }
      else { int far = (e == 0 ? i < X - 2 : e == 1 ? j < Y - 2 : k < Z - 2); F ds = far ? a[c + 2 * S] - ap : 0; t -= U * (dp - .5f * (1 + co * U) * (lim(dp, ds) - lim(dm, dp))); }
      vis += ap - 2 * a0 + am; }
    g[c] = t * idx + m * vis * idx * idx; } }
static void ghosts(void) { F *a[3] = { u, v, w }; for (int d = 0; d < 3; d++) for (int i = 0; i < gc[d]; i++) a[d][gdst[d][i]] = .9f * a[d][gsrc[d][i]]; }
static void unghost(void) { F *a[3] = { u, v, w }; for (int d = 0; d < 3; d++) for (int i = 0; i < gc[d]; i++) a[d][gdst[d][i]] = 0; }

/* gas carried by the wind. Everything goes through the sides of cells, so nothing is lost; vapor, fart gas and fog go along as shares of the gas */
static F xq[N], xf[N], xl[N], xe[N], k1[5][N]; static int hasf, hasl;
static inline F edge(F a, F b, F c, F h) { return b + h * lim(b - a, c - b); }
static void rates(F dt) {
  int s[3] = { 1, SY, SZ }; F *V[3] = { u, v, w }, *A[3] = { ax, ay, az }, *dn = k1[0], *dq = k1[1], *df = k1[2], *dl = k1[3];
  F *de = k1[4]; F mf = 0, ml = 0; for (int c = 0; c < C; c++) { dn[c] = dq[c] = df[c] = dl[c] = de[c] = 0; F r = 1 / n[c]; xq[c] = q[c] * r; xf[c] = f[c] * r; xl[c] = l[c] * r; xe[c] = en[c] * r; mf = max_(mf, f[c]); ml = max_(ml, l[c]); } hasf = mf > 0; hasl = ml > 0;
  for (int e = 0; e < 3; e++) { int S = s[e]; F *b = V[e], *a = A[e];
    for (int c = SZ; c < C; c++) { if (a[c] <= 0) continue; int m = c - S, up, dw, uu; F U = b[c] * a[c]; if (U > 0) { up = m; dw = c; uu = m - S; } else { up = c; dw = m; uu = c + S; }
      int amb = kind[c] == 2 || kind[m] == 2; F h = kind[up] == 1 && uu >= 0 && uu < C && kind[uu] == 1 ? .5f * (1 - abs_(b[c]) * dt * idx) : 0; if (h < 0) h = 0; if (!h) uu = up;
      F fl = U * idx * edge(n[uu], n[up], n[dw], h), D = a[c] * idx * idx * .5f * (n[c] + n[m]) * (amb ? 0 : 2.4e-5f + (.5f * (nu[c] + nu[m]) - 1.6e-5f) / .85f), t;
      dn[c] += fl; dn[m] -= fl; t = fl * edge(xq[uu], xq[up], xq[dw], h) - D * (xq[c] - xq[m]); dq[c] += t; dq[m] -= t;
      t = fl * edge(xe[uu], xe[up], xe[dw], h) - D * (xe[c] - xe[m]); de[c] += t; de[m] -= t;    /* the heat the gas holds goes with it, so mixing warm and cool air keeps the heat */
      if (hasf) { t = fl * edge(xf[uu], xf[up], xf[dw], h) - D * (xf[c] - xf[m]); df[c] += t; df[m] -= t; }
      if (hasl) { t = fl * edge(xl[uu], xl[up], xl[dw], h) - D * (xl[c] - xl[m]); dl[c] += t; dl[m] -= t; } } } }

static F es(F T) { /* Pa over water: Clausius-Clapeyron integrated with the numbers of solver 82 */ F t = 273.15f / T; F Lh = 2.5e6f, dc = 1885.f - 4186.f, a = dc / 461.f, b = (Lh - dc * 273.15f) / 461.f; F x = -a * ln_(t) + b * (1 / 273.15f - 1 / T); 
  /* e^x */ F y = x * 1.442695041f; int i = (int)(y < 0 ? y - 1 : y); F r = (y - i) * .69314718f; union { int i; F f; } k = { (i + 127) << 23 }; return 611.f * k.f * (1 + r * (1 + r * (.5f + r * (.16666667f + r * (.041666667f + r * (.0083333333f + r * .0013888889f)))))); }
EXPORT F esat(F T) { return es(T); }

/* The longest time step that the wind allows */
EXPORT F longest(F cfl) { F m = .2f; for (int c = 0; c < C; c++) if (kind[c] == 1) { F s = max_(abs_(u[c]), abs_(u[c + 1])) + max_(abs_(v[c]), abs_(v[c + SY])) + max_(abs_(w[c]), abs_(w[c + SZ])); m = max_(m, s); } out[5] = m; return cfl * dx / m; }

/* dt: seconds; fog: 1 lets vapor turn into fog and back. Returns the rounds of the pressure solver */
EXPORT int step(F dt, F tol, int most, int fog) {
  /* density, stirring by swirls smaller than a cell (Smagorinsky, weaker where warm air lies over cold: Lilly) */
  for (int c = 0; c < C; c++) if (kind[c]) { rho[c] = (n[c] - q[c] - f[c]) * Md + q[c] * Mw + f[c] * Mf + l[c] * Mw; lnn[c] = ln_(n[c]); }
  ghosts();
  F cs = .16f * dx, big = .09f * dx * dx / dt;
  for (int k = 1; k < Z - 1; k++) for (int j = 1; j < Y - 1; j++) for (int i = 1; i < X - 1; i++) { int c = i + SY * j + SZ * k; if (kind[c] != 1) { nu[c] = 1.6e-5f; continue; }
    F xx = u[c + 1] - u[c], yy = v[c + SY] - v[c], zz = w[c + SZ] - w[c];
    F uy = .25f * (u[c + SY] + u[c + SY + 1] - u[c - SY] - u[c - SY + 1]), uz = .25f * (u[c + SZ] + u[c + SZ + 1] - u[c - SZ] - u[c - SZ + 1]), vx = .25f * (v[c + 1] + v[c + 1 + SY] - v[c - 1] - v[c - 1 + SY]), vz = .25f * (v[c + SZ] + v[c + SZ + SY] - v[c - SZ] - v[c - SZ + SY]), wx = .25f * (w[c + 1] + w[c + 1 + SZ] - w[c - 1] - w[c - 1 + SZ]), wy = .25f * (w[c + SY] + w[c + SY + SZ] - w[c - SY] - w[c - SY + SZ]);
    F S2 = (2 * (xx * xx + yy * yy + zz * zz) + (uy + vx) * (uy + vx) + (uz + wx) * (uz + wx) + (vz + wy) * (vz + wy)) * idx * idx;
    F up = kind[c + SZ] == 1 ? lnn[c + SZ] : lnn[c], lo = kind[c - SZ] == 1 ? lnn[c - SZ] : lnn[c]; int cnt = (kind[c + SZ] == 1) + (kind[c - SZ] == 1); F N2 = cnt ? -G * (up - lo) * idx / cnt : 0;
    F s = S2 - N2 / .85f; nu[c] = 1.6e-5f + (s > 0 ? min_(cs * cs * sqrt_(s), big) : 0); }
  carry(u, ax, g1, 0, dt); carry(v, ay, g2, 1, dt); carry(w, az, g3, 2, dt);
  unghost(); for (int c = 0; c < C; c++) { u1[c] = u[c] + dt * g1[c]; v1[c] = v[c] + dt * g2[c]; w1[c] = w[c] + dt * g3[c]; }
  /* how fast each cell must swell. A cell swells until the gas in it, at the room's one pressure, matches the heat it now holds. That one rule covers warming, gas added,
     air of different temperatures mixing, and water condensing, and it keeps the air on the gas law instead of letting it drift off it. */
  F fogmax = 0, cap = .4f / dt;
  for (int c = 0; c < C; c++) { dv[c] = 0; if (kind[c] != 1) continue;
    F T = en[c] / (n[c] * CP);
    if (fog) { F e = es(T), pv = q[c] * R * T;
      if (pv > e || l[c] > 0) { F Lm = (2.5e6f - 2301.f * (T - 273.15f)) * Mw;               /* latent heat, J per mol of water */
        F dedT = e * Lm / (R * T * T);                                          /* Clausius-Clapeyron slope, Pa/K */
        F ex = (pv - e) / (R * T + Lm * (dedT - q[c] * R) / (n[c] * CP)); if (ex < -l[c]) ex = -l[c];   /* the moles to move so that what is left is exactly saturated at the warmer temperature */
        q[c] -= ex; l[c] += ex; n[c] -= ex; en[c] += ex * (Lm - CP * T); T = en[c] / (n[c] * CP); }   /* the water leaves the gas and gives up its latent heat */
      fogmax = max_(fogmax, l[c]); }
    F g = (n[c] * R * T / P0 - 1) / dt; dv[c] = g > cap ? cap : g < -cap ? -cap : g; }
  out[4] = fogmax;
  /* wind: buoyancy against the outside air, pushes, things in the way, then the pressure that makes the swelling come out right */
  F dd = dt * idx * idx;
  for (int c = SZ; c < C; c++) { F r;
    if (ax[c] > 0) { r = 2 / (rho[c] + rho[c - 1]); F s = sqrt_(u1[c] * u1[c]), d = .5f * (drag[c] + drag[c - 1]); u1[c] = (u1[c] + dt * .5f * (fx[c] + fx[c - 1])) / (1 + dt * d * s); bx[c] = ax[c] * dd * r / 1; u[c] = u1[c]; } else { bx[c] = 0; }
    if (ay[c] > 0) { r = 2 / (rho[c] + rho[c - SY]); F s = abs_(v1[c]), d = .5f * (drag[c] + drag[c - SY]); v1[c] = (v1[c] + dt * .5f * (fy[c] + fy[c - SY])) / (1 + dt * d * s); by[c] = ay[c] * dd * r; v[c] = v1[c]; } else by[c] = 0;
    if (az[c] > 0) { r = 2 / (rho[c] + rho[c - SZ]); F s = abs_(w1[c]), d = .5f * (drag[c] + drag[c - SZ]); w1[c] = (w1[c] + dt * (G * (amb_rho * r - 1) + .5f * (fz[c] + fz[c - SZ]))) / (1 + dt * d * s); bz[c] = az[c] * dd * r; w[c] = w1[c]; } else bz[c] = 0; }
  /* an opening smaller than a cell squeezes the air: in the gap itself the air moves at v / a, and crossing the gap costs half rho v_gap2 / Cd2, with Cd 0.6 */
  F *A[3] = { ax, ay, az }, *V[3] = { u, v, w }, *BB[3] = { bx, by, bz };
  for (int e = 0; e < 3; e++) for (int c = SZ; c < C; c++) { F a = A[e][c]; if (a > 0 && a < .98f) { F z = 1 + dt * abs_(V[e][c]) * .5f / .36f * idx * (1 / (a * a) - 1); V[e][c] /= z; BB[e][c] /= z; } }
  /* rubbing along walls: stress = 0.005 rho v2 (a usual size for smooth walls) */
  { int s[3] = { 1, SY, SZ }; for (int e = 0; e < 3; e++) for (int i = 0; i < gc[e]; i++) { int c = gsrc[e][i]; V[e][c] /= 1 + dt * .005f * idx * abs_(V[e][c]); } }
  for (int c = SZ; c < C - SZ; c++) if (kind[c] == 1) g2[c] = (ax[c + 1] * u[c + 1] - ax[c] * u[c] + ay[c + SY] * v[c + SY] - ay[c] * v[c] + az[c + SZ] * w[c + SZ] - az[c] * w[c]) * idx - dv[c]; else g2[c] = 0;
  if (sealed) { double t = 0; int m = 0; for (int c = 0; c < C; c++) if (kind[c] == 1) { t += g2[c]; m++; }                /* a shut room keeps its volume: what it cannot push out raises its pressure instead */
    F mean = m ? (F)(t / m) : 0; for (int c = 0; c < C; c++) if (kind[c] == 1) g2[c] -= mean; }
  coefs(); int it = solve(g2, p, tol, most);
  { int s[3] = { 1, SY, SZ }; for (int e = 0; e < 3; e++) for (int c = SZ; c < C; c++) if (A[e][c] > 0) V[e][c] -= BB[e][c] / (A[e][c] * idx) * (p[c] - p[c - s[e]]); }
  /* gas moves with the new wind, whose swelling matches this step's heat */
  rates(dt); double gn = 0, eq = 0, ef = 0;
  for (int c = 0; c < C; c++) { if (kind[c] == 1) { n[c] += dt * (k1[0][c] + sn[c]); q[c] = max_(0, q[c] + dt * (k1[1][c] + sq[c])); f[c] = max_(0, f[c] + dt * (k1[2][c] + sf[c])); l[c] = max_(0, l[c] + dt * k1[3][c]);
      en[c] += dt * (k1[4][c] + heat[c] + CP * stemp[c]); }                                 /* heat carried in, heat put in, and the heat that new gas brings with it */
    else if (kind[c] == 2) { gn += k1[0][c]; eq += k1[1][c] + k1[3][c]; ef += k1[2][c]; } }
  F vol = dx * dx * dx; out[1] = gn * vol; out[2] = eq * vol; out[3] = ef * vol;                    /* what went out through the vents and the open side, mol/s */
  if (sealed) { double t = 0; int mm = 0; for (int c = 0; c < C; c++) if (kind[c] == 1) { t += p[c]; mm++; }
    F mean = mm ? (F)(t / mm) : 0; for (int c = 0; c < C; c++) if (kind[c] == 1) p[c] -= mean; }
  return it; }

/* carry specks (x, y, z in m; k of them) with the wind for dt seconds: only for drawing */
F spot[3 * 4096]; EXPORT F *spots(void) { return spot; }
EXPORT void wind_at(F x, F y, F z, F *o) { F *V[3] = { u, v, w }; F P[3] = { x * idx + 1, y * idx + 1, z * idx + 1 }; int s[3] = { 1, SY, SZ }, top[3] = { X, Y, Z };
  for (int e = 0; e < 3; e++) { int b[3]; F t[3]; for (int d = 0; d < 3; d++) { F a = P[d] - (d == e ? 0 : .5f); a = max_(0, min_(a, top[d] - 1.001f)); b[d] = (int)a; t[d] = a - b[d]; }
    F S = 0; for (int m = 0; m < 8; m++) { int c = 0; F g = 1; for (int d = 0; d < 3; d++) { int h = m >> d & 1; c += (b[d] + h) * s[d]; g *= h ? t[d] : 1 - t[d]; } S += g * V[e][c]; } o[e] = S; } }
EXPORT void blow(int k, F dt) { F o[3]; for (int i = 0; i < k; i++) { F *a = spot + 3 * i; wind_at(a[0], a[1], a[2], o); F b[3] = { a[0] + dt * o[0], a[1] + dt * o[1], a[2] + dt * o[2] }; int X_ = (int)(b[0] * idx + 1), Y_ = (int)(b[1] * idx + 1), Z_ = (int)(b[2] * idx + 1); if (X_ > 0 && Y_ > 0 && Z_ > 0 && X_ < X && Y_ < Y && Z_ < Z && kind[X_ + SY * Y_ + SZ * Z_]) for (int d = 0; d < 3; d++) a[d] = b[d]; } }
