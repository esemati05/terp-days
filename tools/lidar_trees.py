# Real trees from the 2014 LiDAR: a canopy height model (max non-ground return above the bare earth, outside
# building footprints), local maxima = tree tops. Writes data.trees2 = [x, z, height, crownRadius, ...].
import json, math, sys
import numpy as np
from scipy import ndimage
from matplotlib.path import Path
sys.path.insert(0, '/home/claude/umd/tools'); import fetch_campus as fc
D = json.load(open('/home/claude/umd/data/umd.json')); proj = fc.Proj(*D['center'])
L_ = np.load('/home/claude/lidar/USGS_LPC_MD_VA_Sandy_NCR_2014_LAS_2015.npz'); p, c, nr = L_['p'], L_['c'], L_['nr']
lon = p[:, 0] / 20037508.34 * 180; lat = np.degrees(2 * np.arctan(np.exp(p[:, 1] / 20037508.34 * math.pi)) - math.pi / 2)
X = (lon - proj.lon0) * proj.kx; Z = -(lat - proj.lat0) * proj.kz; H = p[:, 2]
t = D['terrain']; zero = None
# bare earth from the baked terrain grid (already re-zeroed): rebuild absolute by sampling ground points' offset
gnd = (c == 2) | (c == 18)
def terr(x, z):
    fx = np.clip((x - t['x0']) / t['dx'], 0, t['nx'] - 1.001); fz = np.clip((z - t['z0']) / t['dz'], 0, t['nz'] - 1.001)
    i, j = fx.astype(int), fz.astype(int); u, v = fx - i, fz - j; h = np.array(t['h']).reshape(t['nz'], t['nx'])
    return (h[j, i] * (1 - u) + h[j, i + 1] * u) * (1 - v) + (h[j + 1, i] * (1 - u) + h[j + 1, i + 1] * u) * v
off = np.median(H[gnd][::50] - terr(X[gnd][::50], Z[gnd][::50]))   # absolute = terrain + off
veg = ((c == 1) | (c == 17))
vx, vz, vh = X[veg], Z[veg], H[veg] - off - terr(X[veg], Z[veg])
cell = 1.5; x0, z0 = t['x0'], t['z0']; nx = int((t['dx'] * (t['nx'] - 1)) / cell) + 1; nz = int((t['dz'] * (t['nz'] - 1)) / cell) + 1
gi = np.clip(((vx - x0) / cell).astype(int), 0, nx - 1); gj = np.clip(((vz - z0) / cell).astype(int), 0, nz - 1)
chm = np.zeros((nz, nx)); np.maximum.at(chm, (gj, gi), vh)
# mask out buildings (dilated 2 m) so roofs don't count as trees
bmask = np.zeros((nz, nx), bool)
cx, cz = np.meshgrid(x0 + (np.arange(nx) + 0.5) * cell, z0 + (np.arange(nz) + 0.5) * cell)
pts = np.c_[cx.ravel(), cz.ravel()]
for b in D['buildings']:
    r = np.array(b['rings'][0]).reshape(-1, 2); xa, za = r.min(0) - 3; xb, zb = r.max(0) + 3
    i0, i1 = int((xa - x0) / cell), int((xb - x0) / cell) + 1; j0, j1 = int((za - z0) / cell), int((zb - z0) / cell) + 1
    i0, j0 = max(i0, 0), max(j0, 0); i1, j1 = min(i1, nx), min(j1, nz)
    if i1 <= i0 or j1 <= j0: continue
    sub = np.c_[cx[j0:j1, i0:i1].ravel(), cz[j0:j1, i0:i1].ravel()]
    inside = Path(r).contains_points(sub, radius=-2.5).reshape(j1 - j0, i1 - i0) | Path(r).contains_points(sub, radius=2.5).reshape(j1 - j0, i1 - i0)
    bmask[j0:j1, i0:i1] |= inside
chm[bmask] = 0
chm = ndimage.gaussian_filter(chm, 0.8)
peaks = (chm == ndimage.maximum_filter(chm, size=5)) & (chm > 5.0)
jj, ii = np.nonzero(peaks)
trees = []
for j, i in zip(jj, ii):
    h = chm[j, i]
    # crown radius: distance at which the canopy drops below 60 % of the top height, in 8 directions
    rs = []
    for dj, di in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        k = 1
        while k < 10 and 0 <= j + dj * k < nz and 0 <= i + di * k < nx and chm[j + dj * k, i + di * k] > 0.6 * h: k += 1
        rs.append(k * cell * (1.414 if dj and di else 1))
    trees.append([round(x0 + (i + 0.5) * cell, 1), round(z0 + (j + 0.5) * cell, 1), round(float(h), 1), round(float(np.median(rs)), 1)])
print('trees', len(trees), 'height pct', np.percentile([t_[2] for t_ in trees], [10, 50, 90]).round(1), 'crown pct', np.percentile([t_[3] for t_ in trees], [10, 50, 90]).round(1))
D['trees2'] = [v for t_ in trees for v in t_]
json.dump(D, open('/home/claude/umd/data/umd.json', 'w'), separators=(',', ':'), ensure_ascii=False)
