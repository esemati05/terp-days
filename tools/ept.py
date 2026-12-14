# Fetch the EPT (Entwine Point Tile) nodes of a USGS LiDAR scan that overlap the campus bbox, decode them, keep
# points inside the bbox, write one compact .npz (x, y in EPSG:3857, z in m, classification).
import json, math, sys, os, io, subprocess, concurrent.futures as cf
import numpy as np, laspy
name, maxd = sys.argv[1], int(sys.argv[2])
BASE = f'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{name}'
S, W, N, E = 38.979313, -76.952323, 38.994687, -76.932677
mx = lambda lon: lon * 20037508.34 / 180
my = lambda lat: math.log(math.tan((90 + lat) * math.pi / 360)) / (math.pi / 180) * 20037508.34 / 180
bx0, bx1, by0, by1 = mx(W) - 60, mx(E) + 60, my(S) - 60, my(N) + 60
def get(url):
    r = subprocess.run(['curl', '-sS', '-m', '120', '--retry', '3', url], capture_output=True)
    if r.returncode: raise RuntimeError(r.stderr.decode()[-200:])
    return r.stdout
ept = json.loads(get(f'{BASE}/ept.json')); b = ept['bounds']
def nb(d, x, y, z):
    w = (b[3] - b[0]) / 2 ** d; return b[0] + x * w, b[1] + y * w, b[0] + (x + 1) * w, b[1] + (y + 1) * w
def hits(d, x, y): x0, y0, x1, y1 = nb(d, x, y, 0); return x0 < bx1 and x1 > bx0 and y0 < by1 and y1 > by0
nodes, hfiles = [], ['0-0-0-0']
while hfiles:
    h = json.loads(get(f'{BASE}/ept-hierarchy/{hfiles.pop()}.json'))
    for k, v in h.items():
        d, x, y, z = map(int, k.split('-'))
        if d > maxd or not hits(d, x, y): continue
        if v == -1: hfiles.append(k)
        elif v > 0: nodes.append(k)
nodes = sorted(set(nodes)); print('nodes', len(nodes), flush=True)
def load(k):
    data = get(f'{BASE}/ept-data/{k}.laz')
    las = laspy.read(io.BytesIO(data))
    x, y = np.asarray(las.x), np.asarray(las.y)
    m = (x > bx0) & (x < bx1) & (y > by0) & (y < by1)
    return np.c_[x[m], y[m], np.asarray(las.z)[m]].astype(np.float64), np.asarray(las.classification)[m].astype(np.uint8), np.asarray(las.return_number)[m].astype(np.uint8), np.asarray(las.number_of_returns)[m].astype(np.uint8)
P, C, R, NR = [], [], [], []
with cf.ThreadPoolExecutor(8) as ex:
    for i, (p, c, r, nr) in enumerate(ex.map(load, nodes)):
        P.append(p); C.append(c); R.append(r); NR.append(nr)
        if i % 50 == 0: print(i, sum(len(q) for q in P), flush=True)
P = np.concatenate(P); C = np.concatenate(C)
np.savez_compressed(f'lidar/{name}.npz', p=P, c=C, r=np.concatenate(R), nr=np.concatenate(NR))
print('points', len(P), 'classes', dict(zip(*np.unique(C, return_counts=True))))
