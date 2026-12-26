"""Makes ocean/data/monterey/ and ocean/data/davidson/. Coast: NOAA CUDEM, 1/9 arc-second, 2023. Deeper: MBARI's 1998 ship sonar survey (EM300), from NOAA's archive. The rest: ETOPO1.
   pip install numpy scipy pillow rasterio; python3 build_california.py CACHE_FOLDER [monterey|davidson]"""
import json, os, re, sys, urllib.request, numpy as np, rasterio
from affine import Affine
from rasterio.enums import Resampling
from rasterio.vrt import WarpedVRT
from maps import scale, tiles, save
from soundings import fetch, grid, join
cache = sys.argv[1]; which = sys.argv[2:] or ['monterey', 'davidson']; data = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data'); W = 'https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/'; P = 'dem/NCEI_ninth_Topobathy_2014_8483/CA/'
SEA = .9                                                                        # m: mean sea level at Monterey above the NAVD88 zero of the land survey. An estimate: NOAA gives 0.84 above low water, which is within about 0.1 of NAVD88 there
def coast(T, n, cell):
    names = [k for k in re.findall('<Key>([^<]*)', urllib.request.urlopen(f'{W}?list-type=2&prefix={P}').read().decode()) if re.search(r'n3[67]x\d\d_w12[12]x\d\d_\d+v\d.tif$', k)]; H = np.full((n, n), np.nan, np.float32)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_NUM_THREADS='8', GDAL_CACHEMAX=1024):
        for k in names:
            a, b = [int(x) + int(y) / 100 for x, y in re.search(r'n(\d+)x(\d\d)_w(\d+)x(\d\d)', k).group(1, 2) and [re.search(r'n(\d+)x(\d\d)', k).groups(), re.search(r'w(\d+)x(\d\d)', k).groups()]]; w, north = T.c, T.f; e, s = w + n * T.a, north + n * T.e
            if -b > e or -b + .25 < w or a < s or a - .25 > north: continue
            with rasterio.open('/vsicurl/' + W + k) as d, WarpedVRT(d, crs=d.crs, transform=T, width=n, height=n, resampling=Resampling.average if cell > 5 else Resampling.bilinear, src_nodata=d.nodata, nodata=-9999) as v: h = v.read(1)
            ok = np.isnan(H) & (h > -9000); H[ok] = h[ok] - SEA; print('  ', k.split('/')[-1], ok.mean().round(3))
    return H
def level(name, lat, lon, n, cell, x, z, step, folder, sonar, near_coast):
    mx, mz = scale(lat); T = Affine(cell / mx, 0, lon + (x - n * cell / 2) / mx, 0, -cell / mz, lat - (z - n * cell / 2) / mz); print(folder, name); H = coast(T, n, cell) if near_coast else np.full((n, n), np.nan); a = np.isfinite(H).mean(); F = None
    if np.isnan(H).any():
        F = tiles(T, n); m = 1.
        if sonar: D, _ = grid([(sonar, 1, 0)], lat, lon, n, cell, x, z, steep=.35); both = np.isfinite(H) & np.isfinite(D); print('   sonar minus coast map, 5, 50, 95%:', np.percentile(-D[both] - H[both], [5, 50, 95]).round(1) if both.any() else '-'); F = join(-D, F, max(2, 1500 / cell)); m = np.isfinite(D)
        s = [round(float(a), 4), round(float((np.isnan(H) & m).mean()), 4)]; H = join(H, F, max(2, 600 / cell))
    else: s = [1.]
    print('   shares: coast, sonar', s, 'lowest', H.min(), 'highest', H.max()); return save(f'{data}/{folder}', name, H, cell, x, z, step, share=s)
def write(folder, name, lat, lon, L, source): json.dump(dict(name=name, lat=lat, lon=lon, metersPerDegree=list(scale(lat)), levels=L, source=source), open(f'{data}/{folder}/seafloor.json', 'w'), indent=1)
O = ['mb/ships/ocean_alert/' + k + '/' for k in ('Monterey', 'Sur', 'Taney')]
if 'monterey' in which:
    q = 36.6225, -121.912; f = fetch(O, (-122.75, -121.7, 36.05, 37.2), cache)
    write('monterey', 'Monterey Bay, California', *q, [level('near', *q, 1536, 3, 0, 0, .05, 'monterey', None, True), level('mid', *q, 2048, 16, -3500, -11000, .1, 'monterey', f, True), level('far', *q, 1024, 100, -17000, -6000, .2, 'monterey', f, True)],
        'NOAA National Centers for Environmental Information, Continuously Updated Digital Elevation Model (CUDEM), 1/9 arc-second, 2023, moved to mean sea level. Farther out: MBARI ship sonar survey of 1998 (EM300) from NOAA\'s public archive. What is left: NOAA ETOPO1, 1.8 km cells.')
if 'davidson' in which:
    q = 35.65, -122.70; f = fetch(O, (-123.35, -122.0, 35.1, 36.2), cache)
    write('davidson', 'Davidson Seamount, California', *q, [level('near', *q, 1024, 40, 0, 0, .1, 'davidson', f, False), level('far', *q, 1024, 200, 0, 0, .2, 'davidson', f, False)],
        'MBARI ship sonar survey of 1998 (EM300) from NOAA\'s public archive, in 40 m cells. One sonar beam covers about 50 to 100 m at the bottom, so smaller rocks can\'t be seen. The flat sea floor to the south, and all beyond: NOAA ETOPO1, 1.8 km cells.')
