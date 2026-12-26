"""Reads ship sonar soundings (MB-System 'fast bathymetry' files) from NOAA's public archive, noaa-dcdb-bathymetry-pds on AWS, and makes a height map from them.
   Each ping holds a position, a heading, and 100 to 432 depths, each with its distance to the side and ahead. Soundings marked bad by the surveyors are left out."""
import glob, os, re, struct, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy import ndimage as nd
from maps import scale
B = 'https://noaa-dcdb-bathymetry-pds.s3.amazonaws.com/'
def keys(prefix):
    out, after = [], ''
    while True:
        r = urllib.request.urlopen(f'{B}?list-type=2&max-keys=1000&prefix={prefix}&start-after={after}').read().decode(); k = re.findall('<Key>([^<]*)', r); out += k
        if '<IsTruncated>true' not in r: return out
        after = k[-1]
def fetch(prefixes, box, cache):                                                # box: west, east, south, north. Reads each file's summary first, and gets only the files that touch the box
    os.makedirs(cache, exist_ok=True); all_ = [k for p in prefixes for k in keys(p)]; have = set(all_); path = lambda k: os.path.join(cache, re.sub(r'[^\w.-]', '_', k))
    def get(k):
        if not os.path.exists(path(k)): d = urllib.request.urlopen(B + k).read(); open(path(k), 'wb').write(d)
        return path(k)
    def one(k):
        t = open(get(k), errors='replace').read(); g = [re.search(w + r':\s*(-?[\d.]+)', t) for w in ('Minimum Longitude', 'Maximum Longitude', 'Minimum Latitude', 'Maximum Latitude')]
        if None in g: return None
        w, e, s, n = [float(m[1]) for m in g]; f = k[:-4] + '.fbt'; return get(f) if f in have and not (e < box[0] or w > box[1] or n < box[2] or s > box[3]) else None
    with ThreadPoolExecutor(16) as T: return [f for f in T.map(one, [k for k in all_ if k.endswith('.inf')]) if f]
def pings(path):                                                                # longitude, latitude, depth, and the cosine of each beam's angle from straight down
    d = open(path, 'rb').read(); p = 0; out = []
    while p < len(d) - 44:
        t = d[p:p + 2]
        if t in (b'cc', b'##'): p += 130; continue
        if t == b'nn':
            a, b, c, e, h = struct.unpack_from('>5H', d, p + 12); lon = a / 60 + b / 6e5; lat = c / 60 + e / 6e5 - 90; hd = h * 360 / 65536; nb, na, ns, ds, xs, td = struct.unpack_from('>6h', d, p + 24); ds *= .001; xs *= .001; sd = td * ds; q = p + 44
        elif t == b'V4': _, lon, lat, sd, _ = struct.unpack_from('>5d', d, p + 2); hd, = struct.unpack_from('>f', d, p + 42); nb, na, ns, _ = struct.unpack_from('>4h', d, p + 70); ds, xs = struct.unpack_from('>2f', d, p + 78); q = p + 90
        else: raise ValueError(f'{path}: unknown record {t} at {p}')
        good = np.frombuffer(d, np.uint8, nb, q) == 0; a = np.frombuffer(d, '>i2', nb * 3, q + nb).reshape(3, nb).astype(float); p = q + nb * 7 + na * 2 + ns * 6; good &= a[0] != 0
        if not good.any() or abs(lat) < .01: continue
        mx, mz = scale(lat); h = np.radians(hd); s = a[1][good] * xs; f = a[2][good] * xs; z = a[0][good] * ds; lon = lon + (s * np.cos(h) + f * np.sin(h)) / mx; lon = (lon + 180) % 360 - 180; out.append(np.stack([lon, lat + (f * np.cos(h) - s * np.sin(h)) / mz, z + sd, z / np.hypot(z, s)]))
    return np.concatenate(out, 1) if out else np.zeros((4, 0))
def grid(sets, lat, lon, n, cell, x=0, z=0, steep=.5, slack=(50, .008)):        # sets: [(files, trust, meters to add)]; a weighted mean about 1.5 cells wide. Returns depth, NaN where nobody sounded, and the share of cells hit
    mx, mz = scale(lat); P = []
    for files, trust, add in sets:
        for f in files: a = pings(f); u = (((a[0] - lon) * mx - x) / cell + n / 2).astype(np.float32); v = (((lat - a[1]) * mz - z) / cell + n / 2).astype(np.float32); k = (u >= 0) & (v >= 0) & (u < n) & (v < n) & (a[3] > steep); P.append(np.stack([u[k], v[k], a[2][k] + add, a[3][k] ** 2 * trust]).astype(np.float32))
    P = np.concatenate(P, 1); q = lambda: (P[1].astype(int), P[0].astype(int)); i = P[1].astype(int) * n + P[0].astype(int); o = np.lexsort((P[2], i)); i = i[o]; Z = P[2][o]; st = np.flatnonzero(np.r_[True, i[1:] != i[:-1]]); ct = np.diff(np.r_[st, len(i)]); med = np.full(n * n, np.nan); med[i[st]] = Z[st + ct // 2]; med = med.reshape(n, n); hit = float((~np.isnan(med)).mean()); total = P.shape[1]
    med = nd.median_filter(med[tuple(nd.distance_transform_edt(np.isnan(med), return_distances=False, return_indices=True))], 9); P = P[:, abs(P[2] - med[q()]) < np.maximum(120, .04 * P[2])]
    def mean(s):
        a = np.zeros((n, n)); b = np.zeros((n, n)); np.add.at(a, q(), P[3] * P[2]); np.add.at(b, q(), P[3]); return nd.gaussian_filter(a, s, mode='constant'), nd.gaussian_filter(b, s, mode='constant')
    a, b = mean(1.5); P = P[:, (b[q()] < .02) | (abs(P[2] - (a / np.maximum(b, 1e-9))[q()]) < np.maximum(slack[0], slack[1] * P[2]))]; print(f'  {total:,} soundings, {P.shape[1] / total:.1%} kept, {hit:.0%} of cells hit')
    a, b = mean(1.); a2, b2 = mean(4.); return np.where(b > .02, a / np.maximum(b, 1e-9), np.where(b2 > .002, a2 / np.maximum(b2, 1e-9), np.nan)), hit
def join(H, F, wide):                                                           # H where it was sounded, else F, blended over so many cells
    k = np.clip(nd.distance_transform_edt(~np.isnan(np.pad(H, 1, mode='edge')))[1:-1, 1:-1] / wide, 0, 1); k = k * k * (3 - 2 * k); return np.where(k > 0, np.nan_to_num(H) * k + F * (1 - k), F)
