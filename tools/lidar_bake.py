# Turn the USGS 2014 LiDAR over campus into (1) a bare-earth terrain grid and (2) measured building heights and
# roof shapes, written into data/umd.json. Buildings with no LiDAR roof (built after 2014) keep their old height.
import json, math, sys
import numpy as np
from scipy import ndimage
sys.path.insert(0, 'tools'); import fetch_campus as fc
D = json.load(open('data/umd.json'))
proj = fc.Proj(*D['center'])
L = np.load('lidar/USGS_LPC_MD_VA_Sandy_NCR_2014_LAS_2015.npz'); p, c = L['p'], L['c']
lon = p[:, 0] / 20037508.34 * 180
lat = np.degrees(2 * np.arctan(np.exp(p[:, 1] / 20037508.34 * math.pi)) - math.pi / 2)
X = (lon - proj.lon0) * proj.kx; Z = -(lat - proj.lat0) * proj.kz; H = p[:, 2]
ground = (c == 2) | (c == 18); above = (c == 1) | (c == 17)

# ---- 1. bare-earth grid, 4 m
t0 = D['terrain']; x0, z0 = t0['x0'], t0['z0']; W = t0['dx'] * (t0['nx'] - 1); Dd = t0['dz'] * (t0['nz'] - 1)
cell = 4.0; nx, nz = int(W / cell) + 1, int(Dd / cell) + 1
gi = np.clip(((X[ground] - x0) / cell).round().astype(int), 0, nx - 1); gj = np.clip(((Z[ground] - z0) / cell).round().astype(int), 0, nz - 1)
s = np.zeros((nz, nx)); n = np.zeros((nz, nx))
np.add.at(s, (gj, gi), H[ground]); np.add.at(n, (gj, gi), 1)
g = np.where(n > 0, s / np.maximum(n, 1), np.nan)
print('ground cells filled', np.isfinite(g).mean().round(3))
# fill holes (under buildings, water) by repeated neighbour averaging
known = np.isfinite(g); f = np.where(known, g, np.nanmean(g))
for it in range(400):
    k = ndimage.uniform_filter(f, 3); f = np.where(known, g, k)
f = ndimage.gaussian_filter(f, 0.8)
def hat(x, z):
    fx = np.clip((x - x0) / cell, 0, nx - 1.001); fz = np.clip((z - z0) / cell, 0, nz - 1.001)
    i, j = fx.astype(int), fz.astype(int); u, v = fx - i, fz - j
    return (f[j, i] * (1 - u) + f[j, i + 1] * u) * (1 - v) + (f[j + 1, i] * (1 - u) + f[j + 1, i + 1] * u) * v
zero = float(hat(np.array([0.0]), np.array([0.0]))[0])
print('relief', (f.min() - zero).round(1), (f.max() - zero).round(1))

# ---- 2. buildings: points inside each footprint
from matplotlib.path import Path
ax, az, ah = X[above], Z[above], H[above]
cellb = 20; bucket = {}
for i, (x, z) in enumerate(zip((ax // cellb).astype(int), (az // cellb).astype(int))): bucket.setdefault((x, z), []).append(i)
bucket = {k: np.array(v) for k, v in bucket.items()}
upd = stale = 0; report = []
import re
NEWER = re.compile(r'Edward St\.? ?John|Iribe|A\. James Clark Hall|Pyon-Chen|Johnson-Whittle|Yahentamitsi', re.I)
for b in D['buildings']:
    r = np.array(b['rings'][0]).reshape(-1, 2)
    xa, za = r.min(0); xb, zb = r.max(0)
    idx = [bucket[(i, j)] for i in range(int(xa // cellb), int(xb // cellb) + 1) for j in range(int(za // cellb), int(zb // cellb) + 1) if (i, j) in bucket]
    if not idx: stale += 1; continue
    idx = np.concatenate(idx)
    # shrink footprint ~1 m to avoid wall / tree-edge hits
    cx, cz = r.mean(0); rr = np.array([cx, cz]) + (r - [cx, cz]) * np.clip(1 - 1.2 / (np.linalg.norm(r - [cx, cz], axis=1, keepdims=True) + 1e-6), 0.5, 1)
    inn = Path(rr).contains_points(np.c_[ax[idx], az[idx]])
    pts = ah[idx][inn]
    area = abs(0.5 * np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]))
    gnd = float(np.median(hat(r[:, 0], r[:, 1])))
    hts = pts - gnd
    roof = hts[hts > 2.5]
    if len(roof) < max(6, 0.25 * area * 0.15):   # little or no roof in the 2014 scan: newer, or missing
        stale += 1; b['lidar'] = 0; continue
    if b.get('name') and NEWER.search(b['name']): stale += 1; b['lidar'] = 0; continue   # opened after the 2014 scan
    rp = np.c_[ax[idx], az[idx]][inn][hts > 2.5]
    # distance of each roof point to the footprint edge: sloped roofs rise steadily with it, flat roofs don't
    seg = np.c_[r, np.roll(r, -1, 0)]
    def edist(q):
        a, bq = seg[:, :2], seg[:, 2:]; ab = bq - a; t = np.clip(((q[:, None, :] - a) * ab).sum(2) / ((ab * ab).sum(1) + 1e-9), 0, 1)
        return np.min(np.linalg.norm(q[:, None, :] - (a + t[..., None] * ab), axis=2), axis=1)
    sub = np.random.default_rng(0).choice(len(rp), min(len(rp), 1500), replace=False)
    de = edist(rp[sub]); corr = float(np.corrcoef(de, roof[sub])[0, 1]) if len(sub) > 20 and np.std(de) > 0 else 0
    p5, p25, p50, p60, p75, p97 = np.percentile(roof, [5, 25, 50, 60, 75, 97])
    pitched = (p75 - p25) > 1.4 and corr > 0.55
    if pitched:
        b['h'] = round(float(p97), 1); b['eave'] = round(float(p5), 1); b['hflat'] = round(float(p60), 1)
        if not b.get('roof'): b['roof'] = 'hipped'
    else:
        b['h'] = round(float(p60), 1)
        if b.get('roof') in ('hipped', 'gabled', 'pyramidal') and (p75 - p25) < 1.0: b.pop('roof')
    b['lidar'] = 1; upd += 1
    if b.get('name') and any(k in b['name'] for k in ('McKeldin', 'Stamp', 'Hornbake', 'Patterson', 'Armory', 'Administration', 'Microbiology', 'Symons', 'Marie Mount', 'St. John')):
        report.append((b['name'], b['h'], b.get('eave'), b.get('roof'), round(corr, 2)))
print('updated', upd, 'kept (no 2014 roof)', stale)
for row in report: print(row)

# ---- write terrain
D['terrain'] = {'x0': round(x0, 1), 'z0': round(z0, 1), 'dx': cell, 'dz': cell, 'nx': nx, 'nz': nz, 'h': [round(float(v - zero), 1) for v in f.ravel()]}
D['credits'] = [c for c in D['credits'] if 'Open-Meteo' not in c] + ['Elevation and building heights: USGS 3DEP LiDAR 2014 (public domain)']
json.dump(D, open('data/umd.json', 'w'), separators=(',', ':'), ensure_ascii=False)
