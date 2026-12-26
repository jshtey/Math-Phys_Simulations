"""Turns public survey data into the files in ../data. Run: python3 make_data.py <folder with the downloads>
Needs in that folder: dem1.npy (USGS 3DEP 1 m lidar ground, UTM 10N, corner 595800/5414000), far.npy (USGS 1/3 arc-second ground at 25 m, 1280 x 1280 around
597900/5412200), infrastructure / land_use / building / water / segment.json (Overture Maps, from OpenStreetMap), chm.npy and chmfar.npy (Meta and WRI 1 m canopy height).
Local axes: x east, z south, meters from E 597500 N 5412300; y is height above sea level."""
import sys, json, struct, zlib, numpy as np
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, maximum_filter, map_coordinates, zoom
S = sys.argv[1] + '/'; OUT = __file__.rsplit('/', 2)[0] + '/data/' if '/' in __file__ else '../data/'
T = Transformer.from_crs(4326, 26910, always_xy=True); E0, N0, X0, Y1 = 597500, 5412300, 595800, 5414000
loc = lambda p: (lambda a: [round(a[0] - E0, 1), round(N0 - a[1], 1)])(T.transform(*p[:2]))
load = lambda f: json.load(open(S + f + '.json'))

def png(name, a):
    """uint8 (gray) or uint16 (high byte in red, low in green) as a lossless PNG, each row stored as differences"""
    if a.dtype == np.uint16: p = np.stack([a >> 8, a & 255, np.zeros_like(a)], -1).astype('u1'); c, k = 2, 3
    else: p = a[..., None]; c, k = 0, 1
    h, w = a.shape; r = p.reshape(h, w * k).astype(int); up = np.vstack([np.zeros((1, w * k), int), r[:-1]]); left = np.hstack([np.zeros((h, k), int), r[:, :-k]]); ul = np.hstack([np.zeros((h, k), int), up[:, :-k]])
    q = left + up - ul; pa, pb, pc = abs(q - left), abs(q - up), abs(q - ul); pred = np.where((pa <= pb) & (pa <= pc), left, np.where(pb <= pc, up, ul))
    d = ((r - pred) % 256).astype('u1'); raw = np.hstack([np.full((h, 1), 4, 'u1'), d]).tobytes()
    ch = lambda t, b: struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b))
    b = b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, c, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 9)) + ch(b'IEND', b''); open(OUT + name, 'wb').write(b); print(name, a.shape, len(b) // 1000, 'kB')

# ---------- ground ----------
far = np.load(S + 'far.npy'); bad = np.isnan(far); far[bad] = np.nanmedian(far)
fx0, fy1 = 597900 - 16000 + 12.5, 5412200 + 16000 - 12.5
D = np.load(S + 'dem1.npy'); hole = np.isnan(D); jj, ii = np.where(hole)
fill = map_coordinates(far, [(fy1 - (Y1 - jj - .5)) / 25, (X0 + ii + .5 - fx0) / 25], order=1); D[jj, ii] = fill; print('filled', round(hole.mean() * 100, 2), '%')
D = gaussian_filter(D, 2.5)          # snow fills in what is smaller than a few meters
lifts = {}
for q in load('infrastructure'):
    if q['class'] in ('chair_lift', 'rope_tow'): lifts[q['names']['primary']] = (loc(q['geometry']['coordinates'][0]), loc(q['geometry']['coordinates'][-1]), [loc(p) for p in q['geometry']['coordinates']], dict(q['source_tags'] or []))
yy, xx = np.mgrid[0:D.shape[0], 0:D.shape[1]]; ex = xx + .5 + X0 - E0; zz = N0 - (Y1 - yy - .5)
def pad(x, z, r, R):                 # a level place, as lift crews build
    w = np.clip((R - np.hypot(ex - x, zz - z)) / (R - r), 0, 1); w = w * w * (3 - 2 * w); m = np.hypot(ex - x, zz - z) < r; D[:] = D * (1 - w) + D[m].mean() * w
for n, (a, b, _, _) in lifts.items():
    pad(*a, 11, 24)
    if n != 'Chair 3': pad(*b, 9, 22)
px, pz = -1300, -1300; res, W, H = 2, 1700, 1250   # near field: x from -1300 to 2100, z from -1300 to 1200
sx, sz = px + res * np.arange(W), pz + res * np.arange(H); gx, gz = np.meshgrid(sx, sz)
pick = lambda A, order=1: map_coordinates(A, [Y1 - (N0 - gz) - .5, gx + E0 - X0 - .5], order=order, mode='nearest')
G = pick(D); FF = map_coordinates(far, [(fy1 - (N0 - gz)) / 25, (gx + E0 - fx0) / 25], order=1)
edge = np.minimum(np.minimum(gx - px, px + res * (W - 1) - gx), np.minimum(gz - pz, pz + res * (H - 1) - gz)); w = np.clip(edge / 90, 0, 1); w = w * w * (3 - 2 * w); G = G * w + FF * (1 - w)
png('ground.png', np.round((G - 700) * 50).astype(np.uint16))
c = np.load(S + 'chmfar.npy')        # canopy on the same 25 m grid
k0, k1 = (597900 - E0), (N0 - 5412200)
m = far[640 - 256:640 + 256, 640 - 256:640 + 256]; png('mid.png', np.round(m * 16).astype(np.uint16)); png('midwood.png', np.clip(c[640 - 256:640 + 256, 640 - 256:640 + 256] * 8, 0, 255).astype('u1'))
f2 = far.reshape(640, 2, 640, 2).mean((1, 3)); png('far.png', np.round(f2 * 16).astype(np.uint16)); png('farwood.png', np.clip(c.reshape(640, 2, 640, 2).mean((1, 3)) * 8, 0, 255).astype('u1'))

# ---------- trees: the tops in the canopy map ----------
C = np.load(S + 'chm.npy'); Cs = gaussian_filter(C, 0.8); rad = 5; top = (Cs == maximum_filter(Cs, rad)) & (Cs > 3)
j, i = np.where(top); x = i + .5 + X0 - E0; z = N0 - (Y1 - j - .5); h = C[j, i]; ok = (x > px + 4) & (x < px + res * W - 6) & (z > pz + 4) & (z < pz + res * H - 6); x, z, h = x[ok], z[ok], h[ok]
runs = []
for q in load('land_use'):
    t = dict(q['source_tags'] or []); g = q['geometry']
    if q['class'] == 'downhill' and g['type'] == 'LineString':
        p = [loc(a) for a in g['coordinates']]
        if min(abs(a[0]) + abs(a[1]) for a in p) < 3500 and not (q['names'] or {}).get('primary', '').startswith('Mount Shuksan') and max(a[0] for a in p) < 2100 and min(a[0] for a in p) > -1300: runs.append({'name': (q['names'] or {}).get('primary') or '', 'level': t.get('piste:difficulty') or 'freeride', 'line': p})
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree
L = [LineString(r['line']) for r in runs] + [LineString(v[2]) for v in lifts.values()]; tr = STRtree(L); clear = np.array([4.5] * len(runs) + [5.5] * len(lifts))
near = tr.query_nearest([Point(a, b) for a, b in zip(x, z)], all_matches=False, return_distance=True); keep = near[1] > clear[near[0][1]]; print('trees', len(x), 'dropped on runs and lift lines', (~keep).sum()); x, z, h = x[keep], z[keep], h[keep]
o = np.lexsort((x, np.floor(z / 8))); q = np.stack([np.round((x[o] - px) * 16).astype('u2'), np.round((z[o] - pz) * 16).astype('u2')], 1); b = np.concatenate([(q[:, 0] >> 8), (q[:, 0] & 255), (q[:, 1] >> 8), (q[:, 1] & 255), np.clip(np.round(h[o] * 5), 0, 255).astype('u2')]).astype('u1'); png('trees.png', b.reshape(5, -1))
# width of the open lane on both sides of each run
nt = STRtree([Point(a, b) for a, b in zip(x, z)])

# ---------- lines ----------
out = {'origin': [E0, N0], 'ground': [px, pz, res, W, H], 'mid': [k0 - 6400 + 12.5, k1 - 6400 + 12.5, 25, 512], 'far': [k0 - 16000 + 25, k1 - 16000 + 25, 50, 640], 'trees': int(len(x)), 'lifts': [], 'runs': runs, 'buildings': [], 'roads': [], 'water': []}
for r in runs:
    l = LineString(r['line']); r['room'] = [round(float(min(30, Point(l.interpolate(s, True)).distance(nt.geometries[nt.nearest(l.interpolate(s, True))]))), 1) for s in np.linspace(0, 1, 9)]
for n, (a, b, p, t) in sorted(lifts.items()):
    A, B = np.array(a), np.array(b); LL = np.hypot(*(B - A)); u = (B - A) / LL; out['lifts'].append({'name': n, 'from': a, 'to': b, 'length': round(LL, 1), 'towers': [round(float((np.array(q) - A) @ u), 1) for q in p[1:-1]], 'perHour': t.get('aerialway:capacity') and int(t['aerialway:capacity']), 'minutes': t.get('aerialway:duration') and float(t['aerialway:duration'])})
for q in load('building'):
    p = [loc(a) for a in (q['geometry']['coordinates'][0] if q['geometry']['type'] == 'Polygon' else q['geometry']['coordinates'][0][0])]
    if -1250 < p[0][0] < 2050 and -1250 < p[0][1] < 1150: out['buildings'].append({'name': (q.get('names') or {}).get('primary') or '', 'h': round(q.get('height') or 0, 1), 'at': p[:-1]})
for q in load('segment'):
    if q.get('class') in ('secondary', 'service', 'track') and q['geometry']['type'] == 'LineString':
        p = [loc(a) for a in q['geometry']['coordinates']]
        if any(-1300 < a[0] < 2100 and -1300 < a[1] < 1200 for a in p): out['roads'].append({'k': q['class'], 'line': p})
for q in load('water'):
    if q['geometry']['type'] == 'Polygon':
        p = [loc(a) for a in q['geometry']['coordinates'][0]]
        if -1250 < p[0][0] < 2050 and -1250 < p[0][1] < 1150: out['water'].append({'name': (q.get('names') or {}).get('primary') or '', 'at': p[:-1]})
for v in load('land_use'):
    if (v['names'] or {}).get('primary') == 'Mt Baker' and v['geometry']['type'] == 'Polygon': out['boundary'] = [loc(a) for a in v['geometry']['coordinates'][0]]
json.dump(out, open(OUT + 'map.json', 'w'), separators=(',', ':')); print({k: len(v) for k, v in out.items() if isinstance(v, list)})
