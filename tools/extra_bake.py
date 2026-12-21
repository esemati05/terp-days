# Heights and roof wings from the 2014 LiDAR for buildings the first bake missed: UMD GIS buildings OSM lacks
# (they arrive with a guessed 9 m) and OSM outlines whose wing split failed. Input: /tmp/plain_rings.json (dumped
# from the running game: id, name, rings). Output: data/umdextra.json {id: {h, wings}}; the game applies it on load.
import json, sys, math
import numpy as np
from matplotlib.path import Path
src = open('/home/claude/umd/tools/wings_bake.py').read()
exec(src[:src.index('stats = {')])           # LiDAR loading, buckets, obb, max_rect, wings_of
P = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/plain_rings.json'))
out, st = {}, {'wings': 0, 'height': 0, 'none': 0}
def roof_fit(rects, ai, gnd):
    res = []
    for (cx, cz, ux, uz, L, W) in rects:
        dx, dz = AX[ai] - cx, AZ[ai] - cz; s = dx * ux + dz * uz; t = -dx * uz + dz * ux
        m = (np.abs(s) < L / 2 - 0.8) & (np.abs(t) < W / 2 - 0.8); h = AH[ai][m] - gnd; s, t = s[m], t[m]; k = h > 2.5; h, s, t = h[k], s[k], t[k]
        if len(h) < 25: res.append([cx, cz, ux, uz, L, W, None, 0, 0, 0]); continue
        best = ('flat', float(np.percentile(h, 60)), 0.0, 0.0)
        for t0 in np.arange(-2.0, 2.01, 0.5):
            tt = np.abs(t - t0)
            for kind, d in (('hip', np.minimum(L / 2 - np.abs(s), W / 2 - tt)), ('gable', W / 2 - tt)):
                bins = np.floor(d / 0.5).astype(int); xs, ys, ws = [], [], []
                for kk in np.unique(bins):
                    sel = bins == kk
                    if sel.sum() >= 4: xs.append(np.median(d[sel])); ys.append(np.median(h[sel])); ws.append(math.sqrt(sel.sum()))
                if len(xs) < 4: continue
                xs, ys, ws = np.array(xs), np.array(ys), np.array(ws)
                if np.std(xs) < 0.3: continue
                A = np.c_[np.ones_like(xs), xs] * ws[:, None]; coef, *_ = np.linalg.lstsq(A, ys * ws, rcond=None)
                pred = coef[0] + coef[1] * xs; r2 = 1 - np.sum(ws * (ys - pred) ** 2) / (np.sum(ws * (ys - np.average(ys, weights=ws)) ** 2) + 1e-9)
                rise, eave = float(coef[1] * W / 2), float(coef[0])
                if eave >= 5.5 and rise <= max(4.5, 0.75 * eave) and rise <= 0.6 * W and 0.22 < coef[1] < 2.0 and r2 > 0.6 and r2 > best[3]: best = (kind, eave, rise, r2)
        if best[0] == 'flat': res.append([cx, cz, ux, uz, L, W, best[1], 0, 0, 0])
        else: res.append([cx, cz, ux, uz, L, W, max(2.5, best[1]), min(best[2], W * 0.75), {'hip': 1, 'gable': 2}[best[0]], 0])
    return res
for b in P:
    ring = np.array(b['rings'][0], float).reshape(-1, 2)
    xa, za = ring.min(0); xb, zb = ring.max(0)
    gi = near(BG, xa - 6, za - 6, xb + 6, zb + 6); ai = near(BA, xa, za, xb, zb)
    if len(gi) < 5 or len(ai) < 25: st['none'] += 1; continue
    gd = np.hypot(GX[gi, None] - ring[None, :, 0], GZ[gi, None] - ring[None, :, 1]).min(1)
    gnd = float(np.median(GH[gi][gd < 4])) if (gd < 4).sum() > 3 else float(np.median(GH[gi]))
    inside = Path(ring).contains_points(np.c_[AX[ai], AZ[ai]]); hh = AH[ai][inside] - gnd; hh = hh[hh > 2.5]
    if len(hh) < 25: st['none'] += 1; continue
    H = float(np.percentile(hh, 90))
    rec = {'h': round(min(H, 60), 1)}
    rects, cov = wings_of(ring)
    if rects and cov >= 0.7:
        w = roof_fit(rects, ai, gnd); eaves = [x[6] for x in w if x[6] is not None]
        if eaves:
            for x in w:
                if x[6] is None: x[6] = float(np.median(eaves))
            rec['wings'] = [[round(v, 2) for v in x[:8]] + [x[8], 0] for x in w]; st['wings'] += 1
        else: st['height'] += 1
    else: st['height'] += 1
    out[b['id']] = rec
print(st, len(out))
json.dump(out, open('/home/claude/umd/data/umdextra.json', 'w'), separators=(',', ':'))
for k in ['umd360', 'r9660599', 'w684949095', 'umd39', 'umd76', 'umd84', 'w23502754']: print(k, out.get(k, {}).get('h'), len(out.get(k, {}).get('wings', [])))
