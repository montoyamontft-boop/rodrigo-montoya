"""Terrain-derived hydrology on the regional DEM: Cuenca de México (closed basin),
cuenca del río Tula, drainage network. Writes masks/accumulation to work dir."""
import sys, json, math
import numpy as np
if not hasattr(np, "in1d"): np.in1d = np.isin
from pysheds.sview import Raster, ViewFinder
from pysheds.grid import Grid
from affine import Affine

RAW = sys.argv[1]; WORK = sys.argv[2]
dem = np.load(f'{RAW}/dem/region.npy').astype(np.float64)
meta = json.load(open(f'{RAW}/dem/region.json'))
z = meta['z']; N = 256 * 2 ** z

def px_to_lonlat(px, py):
    X = (meta['px0'] + px) / N; Y = (meta['py0'] + py) / N
    lon = X * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * Y))))
    return lon, lat

def lonlat_to_px(lon, lat):
    x = (lon + 180) / 360 * N - meta['px0']
    s = math.sin(math.radians(lat))
    y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * N - meta['py0']
    return x, y

aff = Affine(1, 0, 0, 0, -1, dem.shape[0])
vf = ViewFinder(affine=aff, shape=dem.shape, nodata=-9999.0)
r = Raster(dem, viewfinder=vf)
grid = Grid(viewfinder=vf)
pit = grid.fill_pits(r)
filled = grid.fill_depressions(pit)
flat = grid.resolve_flats(filled)
fdir = grid.flowdir(flat)
acc = grid.accumulation(fdir)
depth = np.asarray(filled) - dem
np.save(f'{WORK}/acc.npy', np.asarray(acc).astype(np.float32))
np.save(f'{WORK}/fdir.npy', np.asarray(fdir).astype(np.int16))
np.save(f'{WORK}/filldepth.npy', depth.astype(np.float32))

# Lake Texcoco bed (current low point of the basin floor)
tx, ty = lonlat_to_px(-99.00, 19.47)
tx, ty = int(tx), int(ty)
print('texcoco elev', dem[ty, tx], 'fill depth', depth[ty, tx], 'filled level', filled[ty, tx])
from scipy import ndimage
lvl = filled[ty, tx]
lake = (np.abs(np.asarray(filled) - lvl) < 0.01) & (depth > 0)
lab, n = ndimage.label(lake)
lake = lab == lab[ty, tx]
print('filled-lake cells', lake.sum(), 'level', lvl)
# spill outlet: lake cell with max accumulation
accn = np.asarray(acc)
ys, xs = np.nonzero(lake)
i = np.argmax(accn[ys, xs]); oy, ox = ys[i], xs[i]
print('outlet px', ox, oy, px_to_lonlat(ox, oy), 'acc', accn[oy, ox])
# follow downstream one step out of the lake to find the true spill cell
dirmap = (64, 128, 1, 2, 4, 8, 16, 32)
dmove = {64: (0, -1), 128: (1, -1), 1: (1, 0), 2: (1, 1), 4: (0, 1), 8: (-1, 1), 16: (-1, 0), 32: (-1, -1)}
cy, cx = oy, ox
fd = np.asarray(fdir)
for _ in range(5):
    d = fd[cy, cx]
    if d not in dmove: break
    mx, my = dmove[d]; cx += mx; cy += my
print('downstream of outlet', px_to_lonlat(cx, cy), 'elev', dem[cy, cx])
catch = grid.catchment(x=ox, y=dem.shape[0] - oy - 0.5, fdir=fdir, xytype='coordinate')
catch = np.asarray(catch).astype(bool)
print('cuenca cells', catch.sum(), 'area km2 approx', catch.sum() * (156543.03 / 2 ** z * math.cos(math.radians(19.6))) ** 2 / 1e6)
np.save(f'{WORK}/cuenca_mexico.npy', catch)
json.dump(dict(outlet=[int(ox), int(oy)], level=float(lvl)), open(f'{WORK}/cuenca_meta.json', 'w'))
