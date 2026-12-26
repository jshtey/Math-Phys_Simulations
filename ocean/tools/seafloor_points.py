"""Independent check points for tests/test.js: single cells read straight from NOAA's files."""
import json, os, random, rasterio, numpy as np
from rasterio.windows import Window
B='/vsicurl/https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/dem/NCEI_ninth_Topobathy_Hawaii_9428/NCEI_ninth_Topobathy_Hawaii_EPSG-4326.vrt'
here=os.path.dirname(os.path.abspath(__file__)); m=json.load(open(here+'/../data/seafloor.json')); MX,MZ=m['metersPerDegree']; random.seed(1); out=[]
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'), rasterio.open(B) as d:
    for cell,(x0,x1,z0,z1) in ((3,(-1800,1800,-1800,1800)),(12,(-6500,-2600,-8000,8000))):
        lo,hi=d.index(m['lon']+x0/MX,m['lat']-z0/MZ),d.index(m['lon']+x1/MX,m['lat']-z1/MZ); a=d.read(1,window=Window(lo[1],lo[0],hi[1]-lo[1],hi[0]-lo[0]))
        for _ in range(80):
            r,c=random.randrange(2,a.shape[0]-2),random.randrange(2,a.shape[1]-2); q=2 if cell>5 else 0; lon,lat=d.xy(lo[0]+r,lo[1]+c)
            out.append(dict(cell=cell,x=round((lon-m['lon'])*MX,3),z=round((m['lat']-lat)*MZ,3),y=round(float(a[r-q:r+q+1,c-q:c+q+1].mean()),3)))
json.dump(out,open(here+'/../tests/seafloor-points.json','w'))
