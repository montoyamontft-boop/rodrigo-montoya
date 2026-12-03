"""Download Terrarium elevation tiles (AWS Open Data, Mapzen/Tilezen) and mosaic them
into float32 elevation grids (metres) in Web-Mercator pixel space.
Usage: python3 fetch_dem.py OUTDIR name zoom lon0 lat0 lon1 lat1
"""
import sys, os, math, io, json, urllib.request
import numpy as np
from PIL import Image

def lonlat_to_px(lon, lat, z):
    n = 256 * 2 ** z
    x = (lon + 180) / 360 * n
    s = math.sin(math.radians(lat))
    y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n
    return x, y

def main():
    out, name, z = sys.argv[1], sys.argv[2], int(sys.argv[3])
    lon0, lat0, lon1, lat1 = map(float, sys.argv[4:8])
    x0, y0 = lonlat_to_px(lon0, lat1, z)  # top-left
    x1, y1 = lonlat_to_px(lon1, lat0, z)  # bottom-right
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    W, H = (tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256
    elev = np.zeros((H, W), np.float32)
    cache = os.path.join(out, 'tiles')
    os.makedirs(cache, exist_ok=True)
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            p = os.path.join(cache, f'{z}_{tx}_{ty}.png')
            if not os.path.exists(p):
                url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png'
                data = urllib.request.urlopen(url, timeout=60).read()
                open(p, 'wb').write(data)
            im = np.asarray(Image.open(p).convert('RGB')).astype(np.float32)
            e = im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768
            elev[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = e
    np.save(os.path.join(out, f'{name}.npy'), elev)
    meta = dict(name=name, z=z, px0=tx0 * 256, py0=ty0 * 256, w=W, h=H)
    json.dump(meta, open(os.path.join(out, f'{name}.json'), 'w'))
    print(meta, float(elev.min()), float(elev.max()))

main()
