# Clean the 2014 LiDAR ground next to buildings: light wells, loading-dock pits, stair wells and construction spoil
# make 2-4 m holes and humps hugging the walls, which in the game read as random cliffs. Within 14 m of a building,
# any node that stands more than 0.8 m off its neighbourhood median is replaced by that median (the real slope of
# the land stays). Input: data/umd.json + /tmp/recs.json (outlines from the running game).
import json, sys, numpy as np
from matplotlib.path import Path
from scipy import ndimage
SRC = '/home/claude/lidar/umd_before_terrainfix.json'
D = json.load(open(SRC)); T = D['terrain']; x0, z0, dx, nx, nz = T['x0'], T['z0'], T['dx'], T['nx'], T['nz']
H = np.array(T['h'], float).reshape(nz, nx)
recs = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/recs.json'))
XS = x0 + np.arange(nx) * dx; ZS = z0 + np.arange(nz) * dx
foot = np.zeros((nz, nx), bool)
gx, gz = np.meshgrid(XS, ZS); P = np.c_[gx.ravel(), gz.ravel()]
for r in recs:
    if r['hidden'] or any(k in r['name'] for k in ('Stadium', 'Tyser')): continue
    ring = np.array(r['rings'][0], float)
    if len(ring) < 3: continue
    xa, za = ring.min(0); xb, zb = ring.max(0)
    sel = (P[:, 0] > xa - 4) & (P[:, 0] < xb + 4) & (P[:, 1] > za - 4) & (P[:, 1] < zb + 4)
    if not sel.any(): continue
    m = np.zeros(len(P), bool); m[sel] = Path(ring).contains_points(P[sel]); foot |= m.reshape(nz, nx)
dist = ndimage.distance_transform_edt(~foot) * dx
band = (dist > 0) & (dist <= 14)
total = 0
for size, tol in ((7, 0.8), (5, 0.6)):           # a 28 m then a 20 m neighbourhood
    med = ndimage.median_filter(H, size=size)
    bad = band & (np.abs(H - med) > tol)
    H[bad] = med[bad]; total += bad.sum()
H = np.where(band, ndimage.gaussian_filter(H, 0.8) * 0.5 + H * 0.5, H)   # a soft sanding of the band
print('nodes cleaned', total)
gy, gxx = np.gradient(H, dx); S = np.hypot(gy, gxx)
print('slope p99 in the band %.2f, max %.2f' % (np.percentile(S[band], 99), S[band].max()))
T['h'] = [round(float(v), 2) for v in H.ravel()]
json.dump(D, open('/home/claude/umd/data/umd.json', 'w'), separators=(',', ':'), ensure_ascii=False)
