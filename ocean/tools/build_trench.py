"""Makes ocean/data/challenger/ from the soundings of DSSV Pressure Drop (2019) and USNS Sumner (2010), both in NOAA's archive.
   pip install numpy scipy pillow; python3 build_trench.py CACHE_FOLDER      (about 130 MB of soundings)"""
import json, os, sys, numpy as np
from affine import Affine
from maps import scale, tiles, save
from soundings import fetch, grid, join
LAT, LON = 11.35, 142.45; mx, mz = scale(LAT); cache = sys.argv[1]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'challenger')
box = (141.7, 143.4, 10.85, 11.9); new = fetch(['mb/ships/pressure_drop/PD19MT02/'], box, cache); old = fetch(['mb/ships/sumner/SU10-2/', 'mb/ships/sumner/SU10-1/'], box, cache)
where = lambda n, c: Affine(c / mx, 0, LON - n * c / 2 / mx, 0, -c / mz, LAT + n * c / 2 / mz)
D, hit = grid([(new, 3, 0), (old, 1, -10)], LAT, LON, 1024, 100)                # the 2010 depths are 10 m (0.1%) greater all over than the 2019 ones: moved to match
F = tiles(where(1024, 100), 1024); e = ~np.isnan(D); print('coarse world map minus soundings, 5, 50, 95%:', np.percentile((F + D)[e], [5, 50, 95]).round()); near = join(-D, F, 20); k = np.nanargmax(D); r, c = divmod(k, 1024)
print('deepest', np.nanmax(D).round(1), 'at', LAT - (r + .5 - 512) * 100 / mz, LON + (c + .5 - 512) * 100 / mx)
far = tiles(where(1024, 500), 1024); a = near[2:1022, 2:1022].reshape(204, 5, 204, 5).mean((1, 3)); far[410:614, 410:614] = a
L = [save(out, 'near', near, 100, 0, 0, .2, share=[round(float(e.mean()), 4)]), save(out, 'far', far, 500, 0, 0, .25)]
json.dump(dict(name='Challenger Deep, Mariana Trench', lat=LAT, lon=LON, metersPerDegree=[mx, mz], levels=L, finest=100, source='ship sonar soundings from NOAA\'s public archive: DSSV Pressure Drop, 2019 (EM124), and USNS Sumner, 2010 (EM122). Cells of 100 m; at the bottom one sonar beam covers about 200 by 400 m, so smaller hills can\'t be seen. The southern corner and all beyond 50 km: NOAA ETOPO1, 1.8 km cells.'), open(out + '/seafloor.json', 'w'), indent=1)
