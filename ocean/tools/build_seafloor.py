"""Makes ocean/data/*.png and seafloor.json from NOAA's CUDEM for Hawaii (public domain).
   pip install numpy rasterio; python3 build_seafloor.py
   Each PNG is 16-bit gray: height in m = low + step * value. North is up, x is east, z is south, sea level (local mean) is 0."""
import io, json, math, struct, sys, urllib.request, zlib, os
import numpy as np, rasterio
from rasterio.enums import Resampling
from rasterio.vrt import WarpedVRT
from affine import Affine
B = '/vsicurl/https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/dem/'
SRC = [B + 'NCEI_ninth_Topobathy_Hawaii_9428/NCEI_ninth_Topobathy_Hawaii_EPSG-4326.vrt', B + 'NCEI_third_Topobathy_Hawaii_9429/NCEI_third_Topobathy_Hawaii_EPSG-4326.vrt']
LAT0, LON0 = 19.4785, -155.9335
a, e2, s = 6378137.0, 0.00669437999014, math.sin(math.radians(LAT0))          # WGS 84
MZ = math.pi / 180 * a * (1 - e2) / (1 - e2 * s * s) ** 1.5; MX = math.pi / 180 * a / math.sqrt(1 - e2 * s * s) * math.cos(math.radians(LAT0))
LEVELS = [dict(name='near', n=1536, cell=3, x=0, z=0, step=.05), dict(name='mid', n=2048, cell=12, x=-6000, z=0, step=.1), dict(name='far', n=1024, cell=100, x=-4000, z=0, step=.25)]
def paeth(a):                                                                   # PNG filter 4 on the two bytes of each value
    b = np.zeros((a.shape[0], a.shape[1] * 2), np.int32); b[:, 0::2] = a >> 8; b[:, 1::2] = a & 255
    L = np.zeros_like(b); L[:, 2:] = b[:, :-2]; U = np.zeros_like(b); U[1:] = b[:-1]; C = np.zeros_like(b); C[1:, 2:] = b[:-1, :-2]
    p = L + U - C; pa, pb, pc = abs(p - L), abs(p - U), abs(p - C); P = np.where((pa <= pb) & (pa <= pc), L, np.where(pb <= pc, U, C))
    out = ((b - P) & 255).astype(np.uint8); return np.hstack([np.full((a.shape[0], 1), 4, np.uint8), out]).tobytes()
def png(path, a):
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', a.shape[1], a.shape[0], 16, 0, 0, 0, 0)) + ch(b'IDAT', zlib.compress(paeth(a), 9)) + ch(b'IEND', b''))
def tiles(T, n, z=9):                                                           # where CUDEM ends: AWS Terrain Tiles (terrarium), here NOAA's ETOPO1, 1.8 km
    from PIL import Image
    lon = T.c + (np.arange(n) + .5) * T.a; lat = np.radians(T.f + (np.arange(n) + .5) * T.e); X = (lon + 180) / 360 * 2 ** z * 256 - .5; Y = (1 - np.log(np.tan(lat) + 1 / np.cos(lat)) / math.pi) / 2 * 2 ** z * 256 - .5
    x0, y0 = int(X[0]) // 256, int(Y[0]) // 256; x1, y1 = int(X[-1] + 1) // 256, int(Y[-1] + 1) // 256; M = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            t = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png').read())).convert('RGB')).astype(float); M[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
    X -= x0 * 256; Y -= y0 * 256; i, j = Y.astype(int), X.astype(int); fy, fx = (Y - i)[:, None], (X - j)[None]; g = lambda a, b: M[np.ix_(i + a, j + b)]
    return ((g(0, 0) * (1 - fx) + g(0, 1) * fx) * (1 - fy) + (g(1, 0) * (1 - fx) + g(1, 1) * fx) * fy).astype(np.float32)
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data'); os.makedirs(here, exist_ok=True); 
meta = json.load(open(f'{here}/seafloor.json'))['levels'] if os.path.exists(f'{here}/seafloor.json') else []
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_NUM_THREADS='8', GDAL_CACHEMAX=1024):
    for L in LEVELS:
        if len(sys.argv) > 1 and L['name'] not in sys.argv[1:]: continue        # name a level to make only that one
        n, c = L['n'], L['cell']; w = LON0 + (L['x'] - n * c / 2 - 0) / MX; north = LAT0 - (L['z'] - n * c / 2) / MZ
        T = Affine(c / MX, 0, w, 0, -c / MZ, north); H = np.full((n, n), np.nan, np.float32); share = []
        for f in SRC:
            with rasterio.open(f) as d, WarpedVRT(d, crs=d.crs, transform=T, width=n, height=n, resampling=Resampling.average if c > 5 else Resampling.bilinear, nodata=-9999) as v: h = v.read(1)
            ok = np.isnan(H) & (h > -9000); H[ok] = h[ok]; share.append(round(float(ok.mean()), 4))
        gap = np.isnan(H); print(L['name'], 'from 1/9 and 1/3 arc-second:', share, 'gaps', gap.mean(), 'min', np.nanmin(H), 'max', np.nanmax(H))
        if gap.any():
            r, k = np.where(gap); F = tiles(T, n); edge = ~gap & (np.roll(gap, 1, 0) | np.roll(gap, -1, 0) | np.roll(gap, 1, 1) | np.roll(gap, -1, 1)); edge[[0, -1]] = False; edge[:, [0, -1]] = False
            print('  gap rows', r.min(), r.max(), 'columns', k.min(), k.max(), '; the two sources differ at the join by', np.round(np.percentile((F - H)[edge], [5, 50, 95])), 'm'); H[gap] = F[gap]
        share.append(round(float(gap.mean()), 4))
        low = math.floor(H.min()); q = np.round((H - low) / L['step']); assert q.max() < 65536; png(f"{here}/{L['name']}.png", q.astype(np.int32))
        meta = [m for m in meta if m['file'] != L['name'] + '.png']; meta.append(dict(file=L['name'] + '.png', n=n, cell=c, x=L['x'] - n * c / 2 + c / 2, z=L['z'] - n * c / 2 + c / 2, low=low, step=L['step'], share=share))   # x, z: middle of the first cell
json.dump(dict(name='Kealakekua Bay, island of Hawaii', lat=LAT0, lon=LON0, metersPerDegree=[MX, MZ], levels=meta, source='NOAA National Centers for Environmental Information, Continuously Updated Digital Elevation Model (CUDEM), Hawaii, 1/9 and 1/3 arc-second, 2021. Heights above local mean sea level. The far corner beyond it: AWS Terrain Tiles (NOAA ETOPO1).'), open(f'{here}/seafloor.json', 'w'), indent=1)
