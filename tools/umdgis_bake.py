# Bake UMD Facilities Management's public campus GIS (services9.arcgis.com, fetched by tools/umdgis_fetch.py) into
# data/umdgis.json in the game's local metres (+x east, +z south, origin = data/umd.json's centre).
# Trees: the campus plant inventory (species, height, crown radius); paving: every sidewalk, stair, crosswalk, street
# and pad polygon with its surface; building outlines; water; fields; installations; shuttle routes, stops; racks.
import json, math, sys, os
SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/umdgis'
OUT = os.path.join(os.path.dirname(__file__), '..', 'data', 'umdgis.json')
D = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'umd.json')))
lat0, lon0 = D['center']; kx = 111320 * math.cos(math.radians(lat0)); kz = 110574
P = lambda lon, lat: (round((lon - lon0) * kx, 2), round(-(lat - lat0) * kz, 2))
L = lambda n: json.load(open(os.path.join(SRC, n + '.geojson')))['features']
FT = 0.3048
def rings(g):
    if not g: return []
    polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
    return [[[P(*c[:2]) for c in r] for r in poly] for poly in polys]
def simplify(pts, tol=0.15):  # Douglas-Peucker on a closed ring
    if len(pts) < 5: return pts
    def rdp(a):
        if len(a) < 3: return a
        (x0, z0), (x1, z1) = a[0], a[-1]; dx, dz = x1 - x0, z1 - z0; L2 = dx * dx + dz * dz or 1e-9
        i, dm = 0, 0
        for k in range(1, len(a) - 1):
            x, z = a[k]; t = max(0, min(1, ((x - x0) * dx + (z - z0) * dz) / L2)); d = math.hypot(x - x0 - t * dx, z - z0 - t * dz)
            if d > dm: i, dm = k, d
        return rdp(a[:i + 1])[:-1] + rdp(a[i:]) if dm > tol else [a[0], a[-1]]
    return rdp(pts)
flat = lambda r: [v for p in r for v in p]
inside = lambda x, z: -1500 < x < 1500 and -1500 < z < 1500
out = {'source': 'UMD Facilities Management campus GIS (public ArcGIS services)', 'units': 'm'}

# ---- trees and shrubs ------------------------------------------------------------------------------------------
# category: 0 shade tree (deciduous), 1 conifer, 2 broadleaf evergreen tree (holly, magnolia...), 3 flowering
# ornamental tree, 4 deciduous shrub, 5 evergreen shrub. fall: index into the game's fall palettes by genus.
CONIFER = {'Pine', 'Spruce', 'Fir', 'Cedar', 'Cypress', 'Hemlock', 'Arborvitae', 'Cryptomeria', 'Falsecypress', 'Redwood', 'Dawn Redwood', 'Baldcypress', 'Bald Cypress', 'Larch', 'Douglas Fir'}
EVERTREE = {'Holly', 'Magnolia', 'Cherry Laurel', 'Live Oak', 'Osmanthus', 'Southern Magnolia'}
ORNAMENT = {'Dogwood', 'Redbud', 'Cherry', 'Crape Myrtle', 'Serviceberry', 'Crabapple', 'Plum', 'Fringetree', 'Witchhazel', 'Pear', 'Hawthorn', 'Smoketree', 'Silverbell', 'Parrotia', 'Stewartia', 'Snowbell'}
SHRUB_D = {'Hydrangea', 'Sumac', 'Sweetspire', 'Viburnum', 'Rose', 'Abelia', 'Fothergilla', 'Barberry', 'Forsythia', 'Spirea', 'Clethra', 'Weigela', 'Ninebark', 'Beautyberry', 'Chokeberry', 'Winterberry', 'Elderberry', 'Buttonbush', 'Deutzia', 'Lilac', 'Summersweet', 'Bottlebrush Buckeye', 'Sweetshrub', 'Blueberry', 'Spicebush', 'Bamboo'}
SHRUB_E = {'Boxwood', 'Yew', 'Juniper', 'Azalea', 'Rhododendron', 'Pieris', 'Nandina', 'Inkberry', 'Leucothoe', 'Mahonia', 'Euonymus', 'Skimmia', 'Photinia', 'Privet', 'Laurel', 'Mountain Laurel', 'Aucuba', 'Distylium'}
FALL = {'Maple': 1, 'Sweetgum': 2, 'Oak': 3, 'Planetree': 4, 'Sycamore': 4, 'Birch': 5, 'Ginkgo': 6, 'Tuliptree': 5, 'Tulip Poplar': 5, 'Elm': 5, 'Zelkova': 7, 'Honeylocust': 6,
        'Linden': 5, 'Beech': 7, 'Hornbeam': 5, 'Hackberry': 5, 'Katsura': 6, 'Black Gum': 2, 'Tupelo': 2, 'Sassafras': 1, 'Dogwood': 2, 'Redbud': 6, 'Cherry': 1, 'Crape Myrtle': 1, 'Serviceberry': 1, 'Sumac': 2, 'Ash': 6}
trees, kinds = [], {}
for f in L('plants'):
    p = f['properties']; g = f['geometry']
    if not g or p.get('removed') == 'Yes': continue
    x, z = P(*g['coordinates'][:2])
    if not inside(x, z): continue
    n = (p.get('cname1') or '').strip(); sp = (p.get('species') or '').lower()
    cat = 1 if n in CONIFER else 2 if n in EVERTREE else 3 if n in ORNAMENT else 4 if n in SHRUB_D else 5 if n in SHRUB_E else 0
    if n == 'Maple' and sp == 'palmatum': cat = 3                       # Japanese maples: small ornamental
    if n == 'Holly' and (p.get('height') or 0) < 8: cat = 5             # holly shrubs
    h = (p.get('height') or 0) * FT; cr = (p.get('cradavg') or 0) * FT
    if not h: h = {0: 12, 1: 10, 2: 6, 3: 5, 4: 1.5, 5: 1.2}[cat]
    if not cr: cr = {0: 0.32 * h, 1: 0.22 * h, 2: 0.3 * h, 3: 0.45 * h, 4: 0.6 * h + 0.3, 5: 0.55 * h + 0.3}[cat]
    cr = min(cr, 0.75 * h + 1.0)
    trees.append([x, z, cat, round(h, 1), round(cr, 1), FALL.get(n, 0)]); kinds[n] = kinds.get(n, 0) + 1
out['trees'] = [v for t in trees for v in t]
print('trees', len(trees), 'by category', [sum(1 for t in trees if t[2] == c) for c in range(6)])

# ---- paving ----------------------------------------------------------------------------------------------------
USE = {'Sidewalk': 'walk', 'Stairs': 'stairs', 'Crosswalk': 'crosswalk', 'Street': 'street', 'Parking Lot': 'parking', 'Trail': 'trail',
       'Median': 'median', 'Service Area': 'service', 'Bike Rack Pad': 'pad', 'Utility Pad': 'pad', 'Concrete Pad': 'pad', 'Furnishing Pad': 'pad'}
SURF = {'Concrete': 'concrete', 'Asphalt': 'asphalt', 'Brick': 'brick', 'Brickpaver': 'brick', 'Stone': 'stone', 'Cobblestone': 'stone', 'Gravel': 'gravel'}
pav = []
for f in L('pavement'):
    p = f['properties']; use = USE.get(p.get('SURFUSE'), 'pad'); surf = SURF.get(p.get('SURFTYPE'), 'concrete')
    if use == 'street' and surf == 'concrete': surf = 'asphalt' if (p.get('TYPE') or '').endswith(('Road', 'Street')) else surf
    # every ring of the feature together: filled even-odd, nested rings become holes however the source grouped them
    allr = [simplify(r) for poly in rings(f['geometry']) for r in poly if len(r) > 3]
    allr = [r for r in allr if len(r) >= 4]
    if allr and inside(*allr[0][0]): pav.append({'u': use, 's': surf, 'r': [flat(r) for r in sorted(allr, key=lambda r: -len(r))]})
out['paving'] = pav
print('paving', len(pav))

# ---- buildings (outlines + names), above-ground overhangs, below-grade parts -------------------------------------
bl = []
for f in L('buildings'):
    p = f['properties']
    for poly in rings(f['geometry']):
        r = simplify(poly[0], 0.1)
        if len(r) >= 4 and inside(*r[0]): bl.append({'n': p.get('NAME') or p.get('LONGNAME'), 'num': p.get('BLDG_NUM'), 'code': p.get('BLDG_CODE'), 'r': [flat(r)] + [flat(simplify(h, 0.1)) for h in poly[1:]]})
out['buildings'] = bl
for nm in ('bldg_above', 'bldg_below'):
    arr = []
    for f in L(nm):
        p = f['properties']
        for poly in rings(f['geometry']):
            r = simplify(poly[0], 0.1)
            if len(r) >= 4 and inside(*r[0]): arr.append({'n': p.get('LONGNAME') or p.get('NAME'), 'num': p.get('BLDG_NUM'), 'fl': p.get('FLOORCOUNT'), 'r': [flat(r)]})
    out[nm] = arr
print('buildings', len(bl), 'above', len(out['bldg_above']), 'below', len(out['bldg_below']))

# ---- water, fields, installations ------------------------------------------------------------------------------
def polys(name, keyf, tol=0.3):
    arr = []
    for f in L(name):
        k = keyf(f['properties'])
        if not k: continue
        allr = [simplify(r, tol) for poly in rings(f['geometry']) for r in poly if len(r) > 3]
        allr = [r for r in allr if len(r) >= 4]
        if allr and inside(*allr[0][0]): arr.append({'k': k, 'r': [flat(r) for r in allr]})
    return arr
out['water'] = polys('water', lambda p: 'water')
out['fields'] = polys('athletic', lambda p: (p.get('SUB_SURFACE') or p.get('SURFACE') or '').lower() if (p.get('SURFACE') or '') in ('ATHLETIC FIELD', 'SPORTS FIELD FEATURE', 'GOLF COURSE') else None)
out['installations'] = polys('cultural', lambda p: (p.get('SUB_SURFACE') or p.get('SURFACE') or 'installation').lower(), 0.05)
print('water', len(out['water']), 'fields', len(out['fields']), 'installations', len(out['installations']))

# ---- points and lines --------------------------------------------------------------------------------------------
pts = lambda name, f2: [v for f in L(name) if f.get('geometry') for v in (list(P(*f['geometry']['coordinates'][:2])) + f2(f['properties']))]
out['testudo'] = pts('testudo', lambda p: [p.get('Rotation') or 0])
out['bikeracks'] = pts('bikeracks', lambda p: [])
out['scooter_parking'] = pts('scooter_parking', lambda p: [])
stops = [f for f in L('shuttle_stops') if f.get('geometry') and (f['properties'].get('on_campus') in (1, 'Yes', 'Y', True, '1'))] or [f for f in L('shuttle_stops') if f.get('geometry')]
out['shuttle_stops'] = [{'p': list(P(*f['geometry']['coordinates'][:2])), 'n': f['properties'].get('stop_name')} for f in stops if inside(*P(*f['geometry']['coordinates'][:2]))]
routes = []
for f in L('shuttle_routes'):
    g = f['geometry']
    if not g: continue
    lines = [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
    for ln in lines:
        q = [P(*c[:2]) for c in ln]
        if any(inside(*a) for a in q): routes.append({'n': f['properties'].get('route_short_name'), 'c': f['properties'].get('route_color'), 'p': flat(q)})
out['shuttle_routes'] = routes
print('testudo', len(out['testudo']) // 3, 'racks', len(out['bikeracks']) // 2, 'stops', len(out['shuttle_stops']), 'routes', len(routes))
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print('wrote', OUT, round(os.path.getsize(OUT) / 1e6, 2), 'MB')
print('top genera', sorted(kinds.items(), key=lambda kv: -kv[1])[:40])
