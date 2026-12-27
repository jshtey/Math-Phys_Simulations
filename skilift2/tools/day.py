"""python3 tools/day.py 2026-12-26 [days] > data/days.json : what the weather was at Mt. Baker Ski Area at noon, from NOAA's HRRR model (3 km squares, new every hour).
Source: NOAA's open bucket https://noaa-hrrr-bdp-pds.s3.amazonaws.com. Needs: pip install eccodes numpy. Only the few fields needed are read.
Noon is 20:00 UTC (standard time): the hour-old run's value for that time. New snow is the sum of four 6-hour amounts, up to noon. A field that is missing stays null.
Snow depth is left out on purpose: HRRR's own snowpack fell from 0.69 m to 0.01 m on 2026-12-23 and started over, so it isn't the depth on the mountain."""
import sys, json, datetime as D, urllib.request as U, numpy as np, eccodes as E
B = 'https://noaa-hrrr-bdp-pds.s3.amazonaws.com'; LAT, LON = 48.8590, -121.6650; spot = None
def get(url, r=None):
    q = U.Request(url, headers={'Range': r} if r else {}); return U.urlopen(q, timeout=60).read()
def fields(run, f, want):
    global spot
    p = f'{B}/hrrr.{run:%Y%m%d}/conus/hrrr.t{run:%H}z.wrfsfcf{f:02d}.grib2'; L = [l.split(':') for l in get(p + '.idx').decode().split('\n') if l]; o = {}
    for k, w in want.items():
        o[k] = None
        for i, l in enumerate(L):
            if l[3] + ':' + l[4] == w[0] and (len(w) < 2 or w[1] in l[5]):
                h = E.codes_new_from_message(get(p, f'bytes={l[1]}-{int(L[i + 1][1]) - 1 if i + 1 < len(L) else ""}'))
                if spot is None:
                    a, b = E.codes_get_array(h, 'latitudes'), (E.codes_get_array(h, 'longitudes') + 180) % 360 - 180; spot = int(np.argmin((a - LAT) ** 2 + ((b - LON) * np.cos(np.radians(LAT))) ** 2)); print('cell', a[spot], b[spot], file=sys.stderr)
                if k in ('u', 'v') and not E.codes_get(h, 'uvRelativeToGrid') == 0: o['turn'] = True
                v = float(E.codes_get_array(h, 'values')[spot]); o[k] = None if v > 9e19 or v == E.codes_get(h, 'missingValue') else v; E.codes_release(h); break
    return o
def day(d):
    noon = D.datetime(d.year, d.month, d.day, 20); n = fields(noon - D.timedelta(hours=1), 1, dict(t=['TMP:2 m above ground'], y=['HGT:surface'], u=['UGRD:10 m above ground'], v=['VGRD:10 m above ground'], gust=['GUST:surface'], cloud=['TCDC:entire atmosphere'], see=['VIS:surface'], base=['HGT:cloud base'], zero=['HGT:0C isotherm'], fall=['APCP:surface', '0-1 hour'], white=['CSNOW:surface'], rain=['CRAIN:surface'], ice=['CFRZR:surface']))
    s = [fields(noon - D.timedelta(hours=h), 6, dict(a=['ASNOW:surface', '0-6 hour'], p=['APCP:surface', '0-6 hour'])) for h in (24, 18, 12, 6)]; add = lambda k: None if any(q[k] is None for q in s) else sum(q[k] for q in s)
    # HRRR winds follow its own map (Lambert, straight at 97.5 W, 38.5 N): turn them to true north
    if n.pop('turn', 0) and n['u'] is not None: a = np.sin(np.radians(38.5)) * np.radians(LON + 97.5); n['u'], n['v'] = np.cos(a) * n['u'] + np.sin(a) * n['v'], -np.sin(a) * n['u'] + np.cos(a) * n['v']
    r = lambda v, k=1: None if v is None else round(v, k)
    return dict(day=str(d), y=r(n['y'], 0), t=r(n['t'] and n['t'] - 273.15), wind=r(None if n['u'] is None else float(np.hypot(n['u'], n['v']))), dir=r(None if n['u'] is None else float(np.degrees(np.arctan2(-n['u'], -n['v'])) % 360), 0), gust=r(n['gust']), depth=None, cloud=r(n['cloud'], 0), see=r(n['see'], 0), base=r(n['base'], 0), zero=r(n['zero'], 0), fall=r(n['fall'], 2), kind=None if n['fall'] is None else 'dry' if n['fall'] < 0.05 else 'snow' if n['white'] else 'rain' if n['rain'] or n['ice'] else 'snow' if n['t'] is not None and n['t'] < 273.65 else 'rain', fresh=r(add('a'), 3), wet=r(add('p'), 1))
if __name__ == '__main__':
    a = D.date.fromisoformat(sys.argv[1]); out = []
    for i in range(int(sys.argv[2]) if len(sys.argv) > 2 else 1):
        d = a - D.timedelta(days=i)
        try: out.append(day(d)); print(out[-1], file=sys.stderr)
        except Exception as e: print(d, 'no data:', e, file=sys.stderr)
    json.dump(dict(made=f'{D.datetime.now(D.timezone.utc):%Y-%m-%dT%H:%MZ}', source="NOAA HRRR model, 3 km squares, noon", days=out), sys.stdout, separators=(',', ':'))
