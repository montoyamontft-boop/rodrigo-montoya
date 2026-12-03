"""Catchments by pointer-doubling on the D8 flow directions computed in hydro.py."""
import sys, json, math
import numpy as np
from scipy import ndimage
RAW, WORK = sys.argv[1], sys.argv[2]
dem = np.load(f'{RAW}/dem/region.npy').astype(np.float64)
meta = json.load(open(f'{RAW}/dem/region.json'))
fd = np.load(f'{WORK}/fdir.npy'); acc = np.load(f'{WORK}/acc.npy')
H, W = dem.shape; N = 256 * 2 ** meta['z']
def ll2px(lon, lat):
    x = (lon + 180) / 360 * N - meta['px0']; s = math.sin(math.radians(lat))
    y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * N - meta['py0']; return x, y
def px2ll(px, py):
    X = (meta['px0'] + px) / N; Y = (meta['py0'] + py) / N
    return X * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * Y))))
dmove = {64: (0, -1), 128: (1, -1), 1: (1, 0), 2: (1, 1), 4: (0, 1), 8: (-1, 1), 16: (-1, 0), 32: (-1, -1)}
idx = np.arange(H * W).reshape(H, W)
nxt = idx.copy()
for d, (mx, my) in dmove.items():
    m = fd == d
    ys, xs = np.nonzero(m)
    ty, tx = ys + my, xs + mx
    ok = (ty >= 0) & (ty < H) & (tx >= 0) & (tx < W)
    nxt[ys[ok], xs[ok]] = ty[ok] * W + tx[ok]
nxt = nxt.ravel()
def catchment(outlets):
    p = nxt.copy()
    for o in outlets: p[o] = o
    for _ in range(26): p = p[p]
    m = np.zeros(H * W, bool)
    for o in outlets: m |= p == o
    return m.reshape(H, W)
def snap(lon, lat, r=6):
    x, y = ll2px(lon, lat); x, y = int(round(x)), int(round(y))
    win = acc[y - r:y + r + 1, x - r:x + r + 1]
    j = np.unravel_index(np.argmax(win), win.shape)
    return (y - r + j[0]) * W + (x - r + j[1])
cm = json.load(open(f'{WORK}/cuenca_meta.json'))
ox, oy = cm['outlet']
cuenca = catchment([oy * W + ox])
cell_km = 156543.03392 / 2 ** meta['z'] / 1000
def area(m, lat=19.8): return m.sum() * (cell_km * math.cos(math.radians(lat))) ** 2
print('Cuenca de México area km2', round(area(cuenca, 19.5)))
np.save(f'{WORK}/cuenca_mexico.npy', cuenca)
# trace main stem downstream of the spill outlet (river path the basin water takes)
path = []; c = oy * W + ox
for _ in range(6000):
    path.append(c); n = nxt[c]
    if n == c: break
    c = n
pl = [px2ll(p % W, p // W) for p in path]
for k in range(0, len(pl), 60): print(k, [round(v, 4) for v in pl[k]], dem.ravel()[path[k]], acc.ravel()[path[k]])
json.dump([[int(p % W), int(p // W)] for p in path], open(f'{WORK}/spill_path.json', 'w'))
# pour point of the Tula basin: last cell before the San Juan confluence (big accumulation jump)
a = acc.ravel()[path]
jump = next(k for k in range(1, len(path)) if a[k] - a[k - 1] > 150000 and pl[k][1] > 20.55)
pour = path[jump - 1]
print('pour point', pl[jump - 1], 'acc', a[jump - 1], '-> after', a[jump])
tula_all = catchment([pour])
tula = tula_all & ~cuenca
print('Tula basin (sin Cuenca de México) km2', round(area(tula, 20.2)), ' con cuenca', round(area(tula_all, 20.0)))
np.save(f'{WORK}/cuenca_tula.npy', tula)
json.dump(dict(pour=[int(pour % W), int(pour // W)], river=[[int(p % W), int(p // W)] for p in path[:jump]]), open(f'{WORK}/tula_meta.json', 'w'))
# historic-lake proxy: basin-floor cells below 2240 m inside the closed basin, connected to Texcoco
tx, ty = ll2px(-99.0, 19.47)
lake = cuenca & (dem < 2240)
lab, n = ndimage.label(lake)
sizes = ndimage.sum(lake, lab, range(1, n + 1))
keep = np.isin(lab, [i + 1 for i, s_ in enumerate(sizes) if s_ > 40])
print('lake proxy km2', round(area(keep, 19.4)), 'components', int((sizes > 40).sum()))
np.save(f'{WORK}/lagos2240.npy', keep)

