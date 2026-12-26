"""Shared by the map makers: 16-bit PNGs, meters per degree, and the coarse world map (AWS Terrain Tiles; at sea NOAA's ETOPO1, 1.8 km)."""
import io, json, math, struct, urllib.request, zlib, os
import numpy as np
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
def scale(lat):                                                                 # meters per degree east and north, WGS 84
    a, e2, s = 6378137.0, 0.00669437999014, math.sin(math.radians(lat)); return math.pi / 180 * a / math.sqrt(1 - e2 * s * s) * math.cos(math.radians(lat)), math.pi / 180 * a * (1 - e2) / (1 - e2 * s * s) ** 1.5
def save(folder, name, H, cell, x, z, step, **more):                            # x, z: middle of the square, m from the place's center
    os.makedirs(folder, exist_ok=True); n = H.shape[0]; low = math.floor(H.min()); q = np.round((H - low) / step); assert q.max() < 65536; png(f'{folder}/{name}.png', q.astype(np.int32))
    return dict(file=name + '.png', n=n, cell=cell, x=x - n * cell / 2 + cell / 2, z=z - n * cell / 2 + cell / 2, low=low, step=step, **more)
