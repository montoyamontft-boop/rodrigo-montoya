"""Bundle every geographic layer the renderer uses, in Web-Mercator world units (0..1).
Sources: Terrarium DEM (AWS Open Data), INEGI/CONABIO municipal boundaries 2023
(PhantomInsights/mexico-geojson), Natural Earth 10m (admin-0, admin-1).
Derived (hydro.py/hydro2.py): Cuenca de México and cuenca del río Tula catchments,
drainage network, Tula main stem, Endhó water surface (flat 2024 m in the z12 DEM)."""
import sys, json, math, os
import numpy as np
from shapely.geometry import shape, mapping, Polygon, MultiPolygon, LineString
from shapely.ops import unary_union
from skimage import measure
from scipy import ndimage

RAW, WORK, OUT = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)

def merc(lon, lat):
    s = math.sin(math.radians(lat))
    return (lon + 180) / 360, 0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)

def geom_lines(g, tol):
    """Polygon/MultiPolygon -> list of exterior rings (and holes) as merc polylines."""
    g = g.simplify(tol, preserve_topology=True)
    polys = [g] if isinstance(g, Polygon) else list(getattr(g, 'geoms', []))
    rings = []
    for p in polys:
        if p.is_empty: continue
        for r in [p.exterior] + list(p.interiors):
            rings.append([[round(c, 8) for c in merc(x, y)] for x, y in r.coords])
    return rings

def load(f): return json.load(open(f'{RAW}/geo/{f}'))
V = {}
# --- national context (Natural Earth) ---
adm0 = load('ne_10m_admin_0_countries.geojson')
mx = [shape(f['geometry']) for f in adm0['features'] if f['properties']['ADMIN'] == 'Mexico'][0]
V['mexico'] = geom_lines(mx, 0.02)
nb = [shape(f['geometry']) for f in adm0['features'] if f['properties']['ADMIN'] in ('United States of America', 'Guatemala', 'Belize')]
V['neighbors'] = sum((geom_lines(g.intersection(Polygon([(-125, 12), (-80, 12), (-80, 36), (-125, 36)])), 0.03) for g in nb), [])
adm1 = load('ne_10m_admin_1_states_provinces.geojson')
V['states'] = sum((geom_lines(shape(f['geometry']), 0.01) for f in adm1['features'] if f['properties']['admin'] == 'Mexico'), [])

# --- INEGI municipalities ---
munis = {}
for f, ent in (('hidalgo.json', 'Hidalgo'), ('edomex.json', 'México'), ('cdmx.json', 'Ciudad de México'), ('morelos.json', 'Morelos')):
    for ft in load(f)['features']:
        munis[(ent, ft['properties']['NOMGEO'])] = shape(ft['geometry']).buffer(0)
def U(keys): return unary_union([munis[k] for k in keys]).buffer(0.0004).buffer(-0.0004)
hidalgo = U([k for k in munis if k[0] == 'Hidalgo'])
edomex = U([k for k in munis if k[0] == 'México'])
cdmx = U([k for k in munis if k[0] == 'Ciudad de México'])
V['hidalgo'] = geom_lines(hidalgo, 0.002)
V['edomex'] = geom_lines(edomex, 0.002)
V['cdmx'] = geom_lines(cdmx, 0.001)
EDOMEX_ZMVM = ['Acolman', 'Amecameca', 'Apaxco', 'Atenco', 'Atizapán de Zaragoza', 'Atlautla', 'Axapusco',
    'Ayapango', 'Coacalco de Berriozábal', 'Cocotitlán', 'Coyotepec', 'Cuautitlán', 'Cuautitlán Izcalli', 'Chalco',
    'Chiautla', 'Chicoloapan', 'Chiconcuac', 'Chimalhuacán', 'Ecatepec de Morelos', 'Ecatzingo', 'Huehuetoca',
    'Hueypoxtla', 'Huixquilucan', 'Isidro Fabela', 'Ixtapaluca', 'Jaltenco', 'Jilotzingo', 'Juchitepec',
    'Melchor Ocampo', 'Naucalpan de Juárez', 'Nezahualcóyotl', 'Nextlalpan', 'Nicolás Romero', 'Nopaltepec',
    'Otumba', 'Ozumba', 'Papalotla', 'La Paz', 'San Martín de las Pirámides', 'Tecámac', 'Temamatla',
    'Temascalapa', 'Tenango del Aire', 'Teoloyucan', 'Teotihuacán', 'Tepetlaoxtoc', 'Tepetlixpa', 'Tepotzotlán',
    'Tequixquiac', 'Texcoco', 'Tezoyuca', 'Tlalmanalco', 'Tlalnepantla de Baz', 'Tultepec', 'Tultitlán',
    'Villa del Carbón', 'Zumpango', 'Valle de Chalco Solidaridad', 'Tonanitla']
assert len(EDOMEX_ZMVM) == 59, len(EDOMEX_ZMVM)
zm_keys = [('Ciudad de México', n) for e, n in munis if e == 'Ciudad de México'] + [('México', n) for n in EDOMEX_ZMVM] + [('Hidalgo', 'Tizayuca')]
missing = [k for k in zm_keys if k not in munis]; assert not missing, missing
zmvm = U(zm_keys)
V['zmvm2020'] = geom_lines(zmvm, 0.002)
new3 = {n: munis[('Hidalgo', n)] for n in ('Tula de Allende', 'Atitalaquia', 'Atotonilco de Tula')}
V['zm_new'] = {n: geom_lines(g, 0.0015) for n, g in new3.items()}
V['zmvm_plus3'] = geom_lines(unary_union([zmvm] + list(new3.values())).buffer(0.0004).buffer(-0.0004), 0.002)
# Declaratoria 2026 (DOF 25-08-2026; Milenio): 7 municipios de Hidalgo + Huitzilac (Morelos) se suman a la ZMVM
NEW2026 = [('Hidalgo', n) for n in ('Tula de Allende', 'Tepeji del Río de Ocampo', 'Atitalaquia', 'Tlaxcoapan',
           'Atotonilco de Tula', 'Tolcayuca', 'Villa de Tezontepec')] + [('Morelos', 'Huitzilac')]
assert all(k in munis for k in NEW2026)
V['zmvm2026'] = geom_lines(U(zm_keys + NEW2026), 0.002)
def cen(g):
    c = g.representative_point(); return [round(v, 8) for v in merc(c.x, c.y)]
P = {}
for n, g in new3.items(): P['mun_' + n] = cen(g)
for k in (('Hidalgo', 'Ixmiquilpan'), ('Hidalgo', 'Tula de Allende'), ('México', 'Huehuetoca'), ('Hidalgo', 'Pachuca de Soto'),
          ('Hidalgo', 'Tepetitlán'), ('México', 'Ecatepec de Morelos'), ('Hidalgo', 'Actopan'), ('Hidalgo', 'Mixquiahuala de Juárez')):
    P['mun_' + k[1]] = cen(munis[k])
P['cdmx'] = cen(cdmx); P['hidalgo'] = cen(hidalgo)
# Valle del Mezquital core municipalities (for a soft, borderless glow — no hard boundary is claimed)
VM = ['Ixmiquilpan', 'Actopan', 'Mixquiahuala de Juárez', 'Progreso de Obregón', 'Francisco I. Madero', 'San Salvador',
      'Santiago de Anaya', 'Chilcuautla', 'Tasquillo', 'Alfajayucan', 'Cardonal', 'Tezontepec de Aldama',
      'Tlahuelilpan', 'Tula de Allende', 'Tepetitlán', 'Chapantongo', 'El Arenal', 'Ajacuba', 'Tetepango',
      'Tlaxcoapan', 'Atitalaquia', 'Atotonilco de Tula', 'San Agustín Tlaxiaca']
vm = U([('Hidalgo', n) for n in VM])
V['mezquital_core'] = geom_lines(vm, 0.004)
P['mezquital'] = cen(munis[('Hidalgo', 'Mixquiahuala de Juárez')])

# --- DEM grids ---
def dem_bundle(name):
    d = np.load(f'{RAW}/dem/{name}.npy'); m = json.load(open(f'{RAW}/dem/{name}.json'))
    np.clip(d, -500, 6000).astype(np.int16).tofile(f'{OUT}/dem_{name}.i16')
    N = 256 * 2 ** m['z']
    return dict(w=m['w'], h=m['h'], x0=m['px0'] / N, y0=m['py0'] / N, cell=1 / N)
D = {n: dem_bundle(n) for n in ('mexico', 'region', 'endho')}
reg = D['region']
def px2w(px, py): return [round(reg['x0'] + px * reg['cell'], 8), round(reg['y0'] + py * reg['cell'], 8)]
cuenca = np.load(f'{WORK}/cuenca_mexico.npy'); tula = np.load(f'{WORK}/cuenca_tula.npy')
cuenca.astype(np.uint8).tofile(f'{OUT}/mask_cuenca.u8'); tula.astype(np.uint8).tofile(f'{OUT}/mask_tula.u8')
def mask_outline(m, tol=1.2):
    m = ndimage.binary_opening(m, iterations=2)
    lab, n = ndimage.label(m); sizes = ndimage.sum(m, lab, range(1, n + 1)); m = lab == (np.argmax(sizes) + 1)
    m = ndimage.binary_fill_holes(m)
    cs = measure.find_contours(np.pad(m, 1).astype(float), 0.5)
    c = max(cs, key=len) - 1
    ls = LineString([(p[1], p[0]) for p in c]).simplify(tol)
    return [px2w(x + 0.5, y + 0.5) for x, y in ls.coords]
V['cuenca_mexico'] = [mask_outline(cuenca)]
V['cuenca_tula'] = [mask_outline(tula)]
# drainage network from accumulation
acc = np.load(f'{WORK}/acc.npy'); fd = np.load(f'{WORK}/fdir.npy')
H, W = acc.shape
dmove = {64: (0, -1), 128: (1, -1), 1: (1, 0), 2: (1, 1), 4: (0, 1), 8: (-1, 1), 16: (-1, 0), 32: (-1, -1)}
TH = 1500  # cells (~31 km² upstream)
stream = acc > TH
down = {}
ys, xs = np.nonzero(stream)
for y, x in zip(ys, xs):
    d = int(fd[y, x])
    if d in dmove:
        mx_, my_ = dmove[d]; ny, nx = y + my_, x + mx_
        if 0 <= ny < H and 0 <= nx < W and stream[ny, nx]: down[(y, x)] = (ny, nx)
hasup = set(down.values())
heads = [c for c in zip(ys, xs) if c not in hasup]
seen = set(); rivers = []
for h in heads:
    c = h; line = []
    while True:
        line.append(c)
        if c in seen or c not in down: break
        seen.add(c); c = down[c]
    if len(line) > 3:
        pts = LineString([(x, y) for y, x in line]).simplify(0.9)
        coords = list(pts.coords)
        rivers.append([[*px2w(x + 0.5, y + 0.5), int(acc[int(round(y)), int(round(x))])] for x, y in coords])
V['streams'] = rivers
tm = json.load(open(f'{WORK}/tula_meta.json'))
V['tula_river'] = [[*px2w(x + 0.5, y + 0.5), int(acc[y, x])] for x, y in tm['river']]
# Endhó water surface from the z12 DEM (flat 2024 m component)
e = np.load(f'{RAW}/dem/endho.npy').astype(float); em = json.load(open(f'{RAW}/dem/endho.json')); EN = 256 * 2 ** em['z']
gy, gx = np.gradient(e); flat = (np.abs(e - 2024) <= 1.0) & (np.hypot(gx, gy) < 0.6)
lab, n = ndimage.label(flat); sizes = ndimage.sum(flat, lab, range(1, n + 1)); wm = lab == (np.argmax(sizes) + 1)
wm = ndimage.binary_closing(wm, iterations=2); wm = ndimage.binary_fill_holes(wm)
c = max(measure.find_contours(np.pad(wm, 1).astype(float), 0.5), key=len) - 1
ls = LineString([(p[1], p[0]) for p in c]).simplify(0.8)
V['endho'] = [[[round((em['px0'] + x + 0.5) / EN, 9), round((em['py0'] + y + 0.5) / EN, 9)] for x, y in ls.coords]]
ys, xs = np.nonzero(wm); P['endho'] = [(em['px0'] + xs.mean()) / EN, (em['py0'] + ys.mean()) / EN]
# spill point of the closed basin (= Huehuetoca / Nochistongo) and TEO outlet on the El Salto–Tula path
cm = json.load(open(f'{WORK}/cuenca_meta.json')); P['spill'] = px2w(*cm['outlet'])
atl = munis[('Hidalgo', 'Atotonilco de Tula')]
from shapely.geometry import Point
def w2ll(wx, wy): return wx * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * wy))))
for x, y in tm['river']:
    wx, wy = px2w(x + 0.5, y + 0.5)
    if atl.contains(Point(*w2ll(wx, wy))): P['teo_out'] = [wx, wy]; break
json.dump(dict(V=V, P=P, D=D, lake_level=2240, endho_level=2024), open(f'{OUT}/geo.json', 'w'), separators=(',', ':'))
print('points', {k: [round(c, 5) for c in w2ll(*v)] for k, v in P.items()})
print('streams', len(rivers), 'size', os.path.getsize(f'{OUT}/geo.json') // 1024, 'KB')

# --- raster masks on the DEM grids (used to colour terrain lines by territory) ---
from PIL import Image, ImageDraw, ImageFilter
def rasterize(geoms_bits, grid, dem_meta):
    N = 256 * 2 ** dem_meta['z']; W, H = dem_meta['w'], dem_meta['h']
    out = np.zeros((H, W), np.uint8)
    for g, bit in geoms_bits:
        im = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(im)
        polys = [g] if isinstance(g, Polygon) else list(g.geoms)
        for p in polys:
            def tr(coords): return [((merc(x, y)[0] * N - dem_meta['px0']), (merc(x, y)[1] * N - dem_meta['py0'])) for x, y in coords]
            dr.polygon(tr(p.exterior.coords), fill=255)
            for r in p.interiors: dr.polygon(tr(r.coords), fill=0)
        out |= (np.asarray(im) > 127).astype(np.uint8) << bit
    return out
rm = json.load(open(f'{RAW}/dem/region.json'))
bits = rasterize([(hidalgo, 2), (cdmx, 3), (zmvm, 4), (new3['Tula de Allende'], 5), (new3['Atitalaquia'], 6), (new3['Atotonilco de Tula'], 7)], None, rm)
bits |= cuenca.astype(np.uint8) | (tula.astype(np.uint8) << 1)
bits.tofile(f'{OUT}/mask_region_bits.u8')
glow = rasterize([(vm, 0)], None, rm).astype(np.float32) * 255
glow = np.asarray(Image.fromarray(glow.astype(np.uint8)).filter(ImageFilter.GaussianBlur(28)))
glow.astype(np.uint8).tofile(f'{OUT}/mask_region_glow.u8')
mm = json.load(open(f'{RAW}/dem/mexico.json'))
land = [shape(f['geometry']) for f in adm0['features'] if f['properties']['ADMIN'] in ('United States of America', 'Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Cuba')]
mbits = rasterize([(mx, 0)] + [(g.intersection(Polygon([(-125, 10), (-80, 10), (-80, 36), (-125, 36)])), 1) for g in land] + [(hidalgo, 2), (cdmx, 3)], None, mm)
mbits.tofile(f'{OUT}/mask_mexico_bits.u8')
wm.astype(np.uint8).tofile(f'{OUT}/mask_endho.u8')
# Is the Endhó water surface inside the union of the three municipalities that join the ZMVM?
ex, ey = P['endho']; lon, lat = w2ll(ex, ey)
print('Endhó centroid inside Tula/Atitalaquia/Atotonilco union:', unary_union(list(new3.values())).contains(Point(lon, lat)),
      ' inside Tepetitlán:', munis[('Hidalgo', 'Tepetitlán')].contains(Point(lon, lat)), ' inside Tula:', new3['Tula de Allende'].contains(Point(lon, lat)))
print('region bits counts', [int(((bits >> b) & 1).sum()) for b in range(8)])
