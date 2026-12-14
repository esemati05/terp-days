# Split every building footprint into rectangular wings (in its own oriented frame), then classify each wing's roof
# from the LiDAR points over it: hip, gable or flat, with measured eave and rise. Writes b.wings into data/umd.json:
#   [cx, cz, ux, uz, L, W, eave, rise, kind]   kind 0 flat, 1 hip, 2 gable  (eave/rise in m above the ground pad)
import json, math, sys
import numpy as np
from matplotlib.path import Path
sys.path.insert(0, '/home/claude/umd/tools'); import fetch_campus as fc
D = json.load(open('/home/claude/umd/data/umd.json'))
proj = fc.Proj(*D['center'])
L_ = np.load('/home/claude/lidar/USGS_LPC_MD_VA_Sandy_NCR_2014_LAS_2015.npz'); p, c = L_['p'], L_['c']
lon = p[:, 0] / 20037508.34 * 180; lat = np.degrees(2 * np.arctan(np.exp(p[:, 1] / 20037508.34 * math.pi)) - math.pi / 2)
PX = (lon - proj.lon0) * proj.kx; PZ = -(lat - proj.lat0) * proj.kz; PH = p[:, 2]
above = (c == 1) | (c == 17); ground = (c == 2) | (c == 18)
AX, AZ, AH = PX[above], PZ[above], PH[above]
GX, GZ, GH = PX[ground], PZ[ground], PH[ground]
cell = 15.0
def bucketize(X, Z):
    b = {}
    for i, k in enumerate(zip((X // cell).astype(int), (Z // cell).astype(int))): b.setdefault(k, []).append(i)
    return {k: np.array(v) for k, v in b.items()}
BA, BG = bucketize(AX, AZ), bucketize(GX, GZ)
def near(B, x0, z0, x1, z1):
    ids = [B[(i, j)] for i in range(int(x0 // cell), int(x1 // cell) + 1) for j in range(int(z0 // cell), int(z1 // cell) + 1) if (i, j) in B]
    return np.concatenate(ids) if ids else np.array([], int)

def obb(r):
    best = None
    for i in range(len(r)):
        a, b = r[i], r[(i + 1) % len(r)]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 0.5: continue
        ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        s = r[:, 0] * ux + r[:, 1] * uz; t = -r[:, 0] * uz + r[:, 1] * ux
        A = (s.max() - s.min()) * (t.max() - t.min())
        if best is None or A < best[0]: best = (A, ux, uz)
    return best[1], best[2]

def max_rect(M):
    """largest all-True axis-aligned rectangle in boolean grid M: (r0, c0, r1, c1) inclusive"""
    R, C = M.shape; h = np.zeros(C, int); best = (0, None)
    for r in range(R):
        h = np.where(M[r], h + 1, 0); st = []
        for cc in range(C + 1):
            cur = h[cc] if cc < C else 0; start = cc
            while st and st[-1][1] >= cur:
                s0, hh = st.pop(); area = hh * (cc - s0)
                if area > best[0]: best = (area, (r - hh + 1, s0, r, cc - 1))
                start = s0
            st.append((start, cur))
    return best[1]

def wings_of(ring, res=1.0):
    ux, uz = obb(ring)
    s = ring[:, 0] * ux + ring[:, 1] * uz; t = -ring[:, 0] * uz + ring[:, 1] * ux
    s0, t0 = s.min(), t.min(); ns, nt = int(math.ceil((s.max() - s0) / res)), int(math.ceil((t.max() - t0) / res))
    if ns < 3 or nt < 3 or ns * nt > 40000: return None, 0
    gs, gt = np.meshgrid(s0 + (np.arange(ns) + 0.5) * res, t0 + (np.arange(nt) + 0.5) * res)
    inside = Path(np.c_[s, t]).contains_points(np.c_[gs.ravel(), gt.ravel()]).reshape(nt, ns)
    total = inside.sum()
    if total < 20: return None, 0
    covered = np.zeros_like(inside); rects = []
    for _ in range(7):
        unc = inside & ~covered
        if unc.sum() < 0.06 * total: break
        r = max_rect(unc)
        if r is None: break
        r0, c0, r1, c1 = r
        if (r1 - r0 + 1) < 4 / res or (c1 - c0 + 1) < 4 / res: break
        # grow into already-covered wings by half their depth, so roofs meet in valleys instead of leaving gaps
        def grow(r0, c0, r1, c1):
            for d in range(4):
                k = 0
                while True:
                    if d == 0: rr0, cc0, rr1, cc1 = r0 - k - 1, c0, r0 - k - 1, c1
                    elif d == 1: rr0, cc0, rr1, cc1 = r1 + k + 1, c0, r1 + k + 1, c1
                    elif d == 2: rr0, cc0, rr1, cc1 = r0, c0 - k - 1, r1, c0 - k - 1
                    else: rr0, cc0, rr1, cc1 = r0, c1 + k + 1, r1, c1 + k + 1
                    if rr0 < 0 or cc0 < 0 or rr1 >= nt or cc1 >= ns or not inside[rr0:rr1 + 1, cc0:cc1 + 1].all(): break
                    k += 1
                cov = 0
                for j in range(1, k + 1):
                    if d == 0: sl = covered[r0 - j, c0:c1 + 1]
                    elif d == 1: sl = covered[r1 + j, c0:c1 + 1]
                    elif d == 2: sl = covered[r0:r1 + 1, c0 - j]
                    else: sl = covered[r0:r1 + 1, c1 + j]
                    if sl.all(): cov += 1
                    else: break
                ext = min(k, (cov + 1) // 2) if cov == k else k
                if d == 0: r0 -= ext
                elif d == 1: r1 += ext
                elif d == 2: c0 -= ext
                else: c1 += ext
            return r0, c0, r1, c1
        r0, c0, r1, c1 = grow(r0, c0, r1, c1)
        covered[r0:r1 + 1, c0:c1 + 1] |= inside[r0:r1 + 1, c0:c1 + 1]
        sc, tc = s0 + (c0 + c1 + 1) / 2 * res, t0 + (r0 + r1 + 1) / 2 * res
        Ls, Wt = (c1 - c0 + 1) * res, (r1 - r0 + 1) * res
        rects.append([sc * ux - tc * uz, sc * uz + tc * ux, ux, uz, Ls, Wt] if Ls >= Wt else [sc * ux - tc * uz, sc * uz + tc * ux, -uz, ux, Wt, Ls])
    return rects, (covered & inside).sum() / total

stats = {'hip': 0, 'gable': 0, 'flat': 0, 'cap': 0, 'skip': 0}
for b in D['buildings']:
    ring = np.array(b['rings'][0]).reshape(-1, 2)
    rects, cov = wings_of(ring)
    if not rects or cov < 0.75: stats['skip'] += 1; b.pop('wings', None); continue
    xa, za = ring.min(0); xb, zb = ring.max(0)
    gi = near(BG, xa - 6, za - 6, xb + 6, zb + 6)
    if len(gi) < 5: stats['skip'] += 1; continue
    # ground pad: median ground just outside the outline (the same idea as the game's level pad)
    gd = np.hypot(GX[gi, None] - ring[None, :, 0], GZ[gi, None] - ring[None, :, 1]).min(1)
    gnd = float(np.median(GH[gi][gd < 4])) if (gd < 4).sum() > 3 else float(np.median(GH[gi]))
    ai = near(BA, xa, za, xb, zb)
    out = []
    for (cx, cz, ux, uz, L, W) in rects:
        if len(ai) == 0: break
        dx, dz = AX[ai] - cx, AZ[ai] - cz; s = dx * ux + dz * uz; t = -dx * uz + dz * ux
        m = (np.abs(s) < L / 2 - 0.8) & (np.abs(t) < W / 2 - 0.8)
        h = AH[ai][m] - gnd; s, t = s[m], t[m]; keep = h > 2.5; h, s, t = h[keep], s[keep], t[keep]
        if len(h) < 25: out.append([cx, cz, ux, uz, L, W, None, 0, 0, 0]); continue
        best = ('flat', float(np.percentile(h, 60)), 0.0, 0.0, 0)
        # fit on medians per 0.5 m band of distance-to-edge: robust to trees over the eaves and rooftop plant.
        # The scan and the map can be ~1-2 m apart, so let the ridge line shift a little.
        def fit(d, cap):
            dd = np.minimum(d, cap) if cap else d
            bins = np.floor(d / 0.5).astype(int); xs, ys, ws = [], [], []
            for k in np.unique(bins):
                sel = bins == k
                if sel.sum() >= 4: xs.append(np.median(dd[sel])); ys.append(np.median(h[sel])); ws.append(math.sqrt(sel.sum()))
            if len(xs) < 4: return None
            xs, ys, ws = np.array(xs), np.array(ys), np.array(ws)
            if np.std(xs) < 0.3: return None
            A = np.c_[np.ones_like(xs), xs] * ws[:, None]; coef, *_ = np.linalg.lstsq(A, ys * ws, rcond=None)
            pred = coef[0] + coef[1] * xs; r2 = 1 - np.sum(ws * (ys - pred) ** 2) / (np.sum(ws * (ys - np.average(ys, weights=ws)) ** 2) + 1e-9)
            return coef, r2
        for t0 in np.arange(-2.0, 2.01, 0.5):
            for s0 in ((0.0,) if L > 3 * W else np.arange(-2.0, 2.01, 1.0)):
                tt, ss = np.abs(t - t0), np.abs(s - s0)
                dh = np.minimum(L / 2 - ss, W / 2 - tt)
                models = [('hip', dh, 0), ('gable', W / 2 - tt, 0)] + [('cap', dh, k) for k in np.arange(1.5, W / 2 - 0.9, 0.5)]
                for kind, d, cap in models:
                    f = fit(d, cap)
                    if not f: continue
                    coef, r2 = f
                    rise = float(coef[1] * (cap if kind == 'cap' else W / 2)); eave = float(coef[0])
                    plausible = eave >= 5.5 and rise <= max(4.5, 0.75 * eave) and rise <= 0.6 * W   # a real roof on a real storey count
                    if plausible and 0.22 < coef[1] < 2.0 and r2 > 0.6 and r2 > best[3] + (0.02 if kind != 'hip' else 0): best = (kind, eave, rise, r2, cap)
        kind = best[0]
        if kind == 'flat': out.append([cx, cz, ux, uz, L, W, best[1], 0, 0, 0])
        else: out.append([cx, cz, ux, uz, L, W, max(2.5, best[1]), min(best[2], W * 0.75), {'hip': 1, 'gable': 2, 'cap': 3}[kind], best[4]])
        stats[kind] += 1
    # wings without enough points take the building's typical eave
    eaves = [w[6] for w in out if w[6] is not None]
    if not eaves: b.pop('wings', None); stats['skip'] += 1; continue
    for w in out:
        if w[6] is None: w[6] = float(np.median(eaves))
    b['wings'] = [[round(v, 2) for v in w[:8]] + [w[8], round(float(w[9]), 1)] for w in out]   # [.., kind, capInset]
print(stats)
json.dump(D, open('/home/claude/umd/data/umd.json', 'w'), separators=(',', ':'), ensure_ascii=False)
for name in ['McKeldin', 'Jimenez', 'Patterson Hall', 'Symons', 'Marie Mount', 'Francis Scott Key', 'Tydings', 'Taliaferro', 'Anne Arundel', 'Stamp', 'Hornbake', 'Armory', 'Administration', 'Woods', 'Skinner', 'Chincoteague', 'Somerset']:
    for b in D['buildings']:
        if b.get('name') and name in b['name']: print(b['name'], [(round(w[4]), round(w[5]), w[6], w[7], w[8], w[9]) for w in b.get('wings', [])])
