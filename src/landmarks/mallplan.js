// mallplan.js: the layout of McKeldin Mall, worked out from the map data before anything is drawn, so the ground
// paint, the landmark geometry, the trees and the walkable surface all agree.
//
// From Ehsan's photos: a sunken brick circle with the sundial at the Mall's centre; a flower planter; then five long
// pools stepping down eastward (the Mall falls ~12 m from McKeldin to the east end), with wide concrete walks and
// stairs along both sides and black benches; a paved plaza with a red-brick inset at the east end. McKeldin stands
// at the west end on a brick terrace with Testudo by its doors. Walks are light concrete; brick is only at the
// sundial and in front of McKeldin.
import { centre, facingEdge, NAMES } from './umd.js';

const rect = (x0, z0, x1, z1) => [x0, z0, x1, z0, x1, z1, x0, z1];
const circle = (cx, cz, r, n = 40) => { const a = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; a.push(cx + Math.cos(t) * r, cz + Math.sin(t) * r); } return a; };

// The sundial sits where the Mall's north-south cross walk is interrupted: the walk stops at the brick circle on
// both sides. Find that gap west of the fountain and centre the circle on it, so the walk runs through its centre.
function findSundial(data, fx0, fz) {
  const ends = [];
  for (const p of data.paths) {
    if (p.k !== 'path') continue;
    const q = p.p;
    for (const k of [0, q.length - 2]) {
      const k2 = k === 0 ? 2 : q.length - 4, x = q[k], z = q[k + 1], dx = q[k2] - x, dz = q[k2 + 1] - z;
      if (Math.abs(dz) < Math.abs(dx) * 3) continue;                    // the end of a north-south segment
      if (x < fx0 - 45 || x > fx0 || Math.abs(z - fz) > 16) continue;
      ends.push([x, z, Math.sign(z - fz)]);
    }
  }
  const north = ends.filter(e => e[2] < 0), south = ends.filter(e => e[2] > 0);
  let best = null;
  for (const a of north) for (const b of south) if (Math.abs(a[0] - b[0]) < 2.5) { const gap = b[1] - a[1]; if (!best || gap < best.gap) best = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, gap }; }
  return best ? [best.x, best.z, Math.max(12, best.gap / 2 + 2)] : null;   // a little bigger than the gap
}

export function planMall(data, heightAt) {
  const fArea = data.areas.find(a => a.name && /McKeldin Mall fountain/i.test(a.name));
  const mall = data.areas.find(a => a.name && NAMES.mall.test(a.name));
  if (!fArea || !mall) return null;
  const f = fArea.rings[0], zs = [], xs = [];
  for (let i = 0; i < f.length; i += 2) { xs.push(f[i]); zs.push(f[i + 1]); }
  const fz = (Math.min(...zs) + Math.max(...zs)) / 2, x0 = Math.min(...xs);
  let mallX1 = -Infinity, mallX0 = Infinity;
  for (let i = 0; i < mall.rings[0].length; i += 2) { mallX1 = Math.max(mallX1, mall.rings[0][i]); mallX0 = Math.min(mallX0, mall.rings[0][i]); }
  const plan = {
    fz, poolW: 4.8, walkW: 2.4,
    x0: x0 + 2,                      // first pool starts just east of the planter
    xe: mallX1 - 48,                 // last pool ends here; the east plaza follows
    sundial: findSundial(data, x0, fz) || [x0 - 14, fz, 12],  // brick circle centre and radius
    planter: [x0 - 2.5, fz],
    mallX0, mallX1,
  };
  plan.planter = [(plan.sundial[0] + plan.sundial[2] + 2 + x0) / 2, fz];
  // Measured in Google Earth against the sundial's centre: the pools run to +99.5 m, then a paved plaza 13.7 m wide
  // with a rounded east end reaches +125.6 m, where the radial walks meet (the OSM fountain polygon runs too far).
  if (plan.sundial) { plan.xe = plan.sundial[0] + 99.5; plan.x0 = plan.sundial[0] + 23.5; }
  plan.plazaX1 = plan.xe + 26.1; plan.plazaHalf = 6.85;
  plan.half = plan.poolW / 2 + 0.5 + plan.walkW;      // half width of the fountain corridor
  plan.pools = [];
  const n = 5, L = (plan.xe - plan.x0) / n;
  for (let k = 0; k < n; k++) {
    const a = plan.x0 + k * L, b = a + L;
    plan.pools.push({ a, b, y: Math.max(heightAt(a, fz), heightAt(a, fz - plan.half), heightAt(a, fz + plan.half)) + 0.15 });
  }
  // keep each pool at or below the one before (water runs downhill to the east)
  for (let k = 1; k < n; k++) plan.pools[k].y = Math.min(plan.pools[k].y, plan.pools[k - 1].y - 0.35);
  plan.plazaY = Math.min(heightAt(plan.xe + 10, fz) + 0.1, plan.pools[n - 1].y - 0.3);

  // the McKeldin terrace, in front of the library's entrance pavilion
  const mck = data.buildings.find(b => b.name && NAMES.mckeldin.test(b.name));
  if (mck) plan.mckId = mck.id;
  return plan;
}

// After buildings exist (the terrace needs McKeldin's pad height and entrance edge).
export function planTerrace(plan, rec, heightAt0) {
  if (!plan || !rec) return;
  const e = facingEdge(rec, [plan.sundial[0], plan.fz], 14);
  if (!e) return;
  const ux = (e.b[0] - e.a[0]) / e.L, uz = (e.b[1] - e.a[1]) / e.L;
  const at = (s, t) => [e.m[0] + ux * s + e.n[0] * t, e.m[1] + uz * s + e.n[1] * t];
  const D = 3.6, W = Math.min(e.L * 0.95, 15.5), y = rec.base;
  // Zones measured from the UMD Facilities site plan (17.2 px/m), in metres out from the portico front (t = 0 at D):
  //   upper level to 12.7 (concrete, a brick plaza 8.1 m wide with Testudo, brick squares either side)
  //   centre stair 12.7-16.4 (11.6 m wide, hedges either side), middle landing 16.4-21.1 in three brick bays,
  //   then a low wall in the centre bay and steps down to the lawn in the two outer bays, to 24.0. 31.6 m wide.
  const Z = { up: 12.7, st: 16.4, mid: 21.1, end: 24.0, half: 15.8, stairHalf: 5.8, wallHalf: 6.4 };
  const lawnY = heightAt0(...at(0, D + Z.end + 2)), drop = Math.max(1.6, y - lawnY), midY = y - drop * 0.5;
  plan.terrace = { e, ux, uz, at, y, D, W, depth: D + Z.end, width: Z.half * 2, zones: { ...Z, midY, lawnY: y - drop } };
}

export function groundAreas(data, plan) {
  if (!plan) return;
  data.areas = data.areas.filter(a => !(a.name && /McKeldin Mall fountain/i.test(a.name)));
  const { fz, half } = plan;
  data.areas.push({ k: 'concrete', rings: [rect(plan.x0 - 6, fz - half - 0.6, plan.xe, fz + half + 0.6)] });
  { const R = plan.plazaHalf, cx = plan.plazaX1 - R, ring = [plan.xe, fz - R, cx, fz - R];
    for (let k = 1; k < 12; k++) { const a = -Math.PI / 2 + Math.PI * k / 12; ring.push(cx + Math.cos(a) * R, fz + Math.sin(a) * R); }
    ring.push(cx, fz + R, plan.xe, fz + R);
    data.areas.push({ k: 'concrete', rings: [ring] }); }
  data.areas.push({ k: 'brick', rings: [rect(plan.xe + 4.4, fz - 2, plan.xe + 17.2, fz + 2)] });
  const [sx, sz, sr] = plan.sundial;
  data.areas.push({ k: 'concrete', rings: [circle(sx, sz, sr + 2.2)] });
  data.areas.push({ k: 'brick', rings: [circle(sx, sz, sr)], rings_pattern: [sx, sz] });
}

export function terraceAreas(data, plan) {
  const T = plan?.terrace; if (!T) return;
  const { at, D, zones: Z } = T;
  const quad = (s0, s1, t0, t1) => { const r = []; for (const [s, t] of [[s0, t0], [s1, t0], [s1, t1], [s0, t1]]) r.push(...at(s, t)); return r; };
  data.areas.push({ k: 'concrete', rings: [quad(-Z.half, Z.half, 0, D + Z.end + 0.3)] });
  // the brick: the central plaza (Testudo), the two planting squares, the three bays of the middle landing (site plan)
  data.areas.push({ k: 'brick', rings: [quad(-4.05, 4.05, 0.6, 14.5), quad(-13.45, -6.1, 5.2, 9.6), quad(6.1, 13.45, 5.2, 9.6),
    quad(-14.8, -7.4, D + Z.st + 0.2, D + Z.mid - 0.2), quad(-5.9, 5.9, D + Z.st + 0.2, D + Z.mid - 0.2), quad(7.4, 14.8, D + Z.st + 0.2, D + Z.mid - 0.2)] });
}

// The walks that run along both long sides of the Mall under the trees: replace OSM's curvy pieces with one wide,
// straight walk per side (Ehsan's direction).
export function straightenMallWalks(data, plan) {
  const mall = data.areas.find(a => a.name && NAMES.mall.test(a.name));
  if (!plan || !mall) return;
  const m = mall.rings[0]; let zN = Infinity, zS = -Infinity;
  for (let i = 1; i < m.length; i += 2) { zN = Math.min(zN, m[i]); zS = Math.max(zS, m[i]); }
  // the long edges sit at the Mall's north and south extremes; use the median of the near-extreme vertices
  const zs = []; for (let i = 1; i < m.length; i += 2) zs.push(m[i]);
  const north = zs.filter(z => z < zN + 8), south = zs.filter(z => z > zS - 8);
  const edgeN = north.reduce((a, b) => a + b) / north.length, edgeS = south.reduce((a, b) => a + b) / south.length;
  const x0 = plan.mallX0 + 32, x1 = plan.mallX1 - 3;
  data.paths = data.paths.filter(p => {
    if (p.k !== 'path') return true;
    const q = p.p; let ew = 0, len = 0, zsum = 0, n = 0, xmin = Infinity, xmax = -Infinity;
    for (let k = 0; k + 3 < q.length; k += 2) { const dx = q[k + 2] - q[k], dz = q[k + 3] - q[k + 1], l = Math.hypot(dx, dz); len += l; if (Math.abs(dx) > 2 * Math.abs(dz)) ew += l; }
    for (let k = 0; k < q.length; k += 2) { zsum += q[k + 1]; n++; xmin = Math.min(xmin, q[k]); xmax = Math.max(xmax, q[k]); }
    const zm = zsum / n;
    const along = (zm > edgeN - 22 && zm < edgeN + 4) || (zm > edgeS - 14 && zm < edgeS + 4);
    return !(ew > 0.6 * len && len > 15 && along && xmin > plan.mallX0 + 10 && xmax < plan.mallX1 + 15);
  });
  plan.walkN = edgeN - 6.5; plan.walkS = edgeS + 6.5; plan.walkX = [x0, x1];
  for (const z of [plan.walkN, plan.walkS]) data.paths.push({ k: 'path', w: 5, p: [x0, z, (x0 + x1) / 2, z, x1, z] });
}

// The walkable surface: raised walks and the terrace sit above the raw terrain.
// Which pool (if any) a point is in, and its water surface height.
export function poolAt(plan, x, z) {
  if (!plan || Math.abs(z - plan.fz) >= plan.poolW / 2) return null;
  const p = plan.pools.find(p => x > p.a + 0.4 && x < p.b - 0.4);
  return p ? { ...p, water: p.y - 0.18 } : null;
}

export function surface(plan, heightAt) {
  if (!plan) return heightAt;
  const { fz, half } = plan;
  return (x, z) => {
    const g = heightAt(x, z);
    if (Math.abs(z - fz) <= half && x >= plan.x0 && x <= plan.xe) {
      const p = plan.pools.find(p => x >= p.a && x < p.b) || plan.pools[plan.pools.length - 1];
      if (Math.abs(z - fz) < plan.poolW / 2 && x > p.a + 0.4 && x < p.b - 0.4) return p.y - 0.5;      // in the pool: wading depth
      if (Math.abs(z - fz) < plan.poolW / 2 + 0.5) return p.y + 0.2;                                   // on the coping
      // the stairs at the head of each pool: blend over the last 2.4 m
      const k = plan.pools.indexOf(p), next = plan.pools[k + 1];
      if (next && x > p.b - 2.4) return Math.max(g, p.y + (next.y - p.y) * (x - (p.b - 2.4)) / 2.4);
      return Math.max(g, p.y);
    }
    if (Math.abs(z - fz) <= plan.plazaHalf && x > plan.xe && x <= plan.plazaX1 && Math.hypot(Math.max(0, x - (plan.plazaX1 - plan.plazaHalf)), z - fz) <= plan.plazaHalf) { // east plaza: eases down from the last pool to the lawn
      const y0 = plan.pools[plan.pools.length - 1].y, y1 = heightAt(plan.plazaX1, z), k = (x - plan.xe) / (plan.plazaX1 - plan.xe);
      return Math.max(g, y0 + (y1 - y0) * k);
    }
    for (const f of plan.extraSurfaces || []) { const y = f(x, z, g); if (y != null) return y; }  // e.g. ESJ's sunken court
    const T = plan.terrace;
    if (T) {
      const dx = x - T.e.m[0], dz = z - T.e.m[1], s = dx * T.ux + dz * T.uz, t = dx * T.e.n[0] + dz * T.e.n[1] - T.D;
      const Z = T.zones, { midY, lawnY, half } = Z, as = Math.abs(s), doorY = T.y;
      if (as <= half && t >= -T.D && t <= Z.end + 0.2) {
        if (t < Z.up) return Math.max(g, doorY);                                              // door level: the upper plaza
        if (t < Z.st) return as < Z.stairHalf ? doorY - (doorY - midY) * (t - Z.up) / (Z.st - Z.up) : Math.max(g, doorY - (doorY - midY) * 0.5); // centre stair; hedge beds
        if (t < Z.mid) return Math.max(g, midY);                                              // middle landing
        if (as < Z.wallHalf + 0.6) return Math.max(g, midY + 0.75);                          // the low front wall's top
        return Math.max(g, midY - (midY - lawnY) * Math.min(1, (t - Z.mid) / (Z.end - Z.mid))); // steps to the lawn
      }
    }
    return g;
  };
}

// Big mature trees in rows along both long sides of the Mall; the lawn itself stays open (photos).
export function mallTrees(data, plan) {
  const mall = data.areas.find(a => a.name && NAMES.mall.test(a.name));
  if (!plan || !mall) return [];
  const m = mall.rings[0], out = [];
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < m.length; i += 2) {
    const ax = m[i], az = m[i + 1], bx = m[(i + 2) % m.length], bz = m[(i + 3) % m.length];
    const L = Math.hypot(bx - ax, bz - az); if (L < 20 || Math.abs(bx - ax) < L * 0.8) continue; // long east-west edges only
    const cz = (az + bz) / 2, out1 = cz < plan.fz ? -1 : 1;                                    // outward = away from the axis
    for (let t = 4; t < L - 3; t += 7 + rnd() * 3) {
      const x = ax + (bx - ax) * t / L, z = az + (bz - az) * t / L;
      if (x < plan.mallX0 + 30) continue;                                                          // keep McKeldin's view open
      for (const off of [1.8 + rnd() * 1.2, 10.8 + rnd() * 1.5, 17 + rnd() * 3, 24 + rnd() * 4]) out.push([x + (rnd() - 0.5) * 3, z + out1 * off, 0, 2.6 + rnd() * 0.9]); // big old oaks (Google Earth)
    }
  }
  return out;
}

// Brick forecourts seen in Google Earth: a half-circle of brick before the Administration Building's west front.
export function forecourts(data, records) {
  // Hornbake Plaza: a round plaza of salmon paving with circular patterns, measured in Google Earth's top view
  { const cx = -15.3, cz = -110.8, r = 21, ring = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; ring.push(cx + Math.cos(a) * r, cz + Math.sin(a) * r); }
    data.areas.push({ k: 'plaza', rings: [ring], rings_pattern: [cx, cz], name: 'Hornbake Plaza' }); }
  const admin = records.find(r => r.name && /Administration Building/i.test(r.name));
  if (admin) {
    const o = admin.rings[0]; let cz = 0; for (const p of o) cz += p[1]; cz /= o.length;
    const x = Math.min(...o.filter(p => Math.abs(p[1] - cz) < 12).map(p => p[0]));
    const ring = []; for (let i = 0; i <= 24; i++) { const a = Math.PI / 2 + i / 24 * Math.PI; ring.push(x + Math.cos(a) * 15, cz + Math.sin(a) * 15); }
    data.areas.push({ k: 'brick', rings: [ring], rings_pattern: [x, cz] });
  }
}
