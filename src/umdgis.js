// umdgis.js: lay UMD Facilities Management's campus GIS (data/umdgis.json, baked by tools/umdgis_bake.py) over the
// OpenStreetMap base. Inside the area UMD maps, its paving polygons (every sidewalk, stair, crosswalk, street and pad,
// with its surface) replace OSM's path lines on the ground; its building outlines replace OSM's; its tree inventory
// (species, height, crown) replaces the LiDAR guesses. Outside it, OSM and the LiDAR carry on as before.
const toPts = f => { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i], f[i + 1]]); return p; };
const bbox = r => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } return [x0, z0, x1, z1]; };
const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const area = r => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += (r[j] - r[i]) * (r[j + 1] + r[i + 1]); return Math.abs(a / 2); };

export function applyUMDGIS(data, gis) {
  if (!gis) return null;
  // coverage: a coarse 20 m grid of cells that hold UMD paving; OSM paths inside it are no longer painted
  const cov = new Set(), key = (x, z) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
  for (const p of gis.paving) { const [x0, z0, x1, z1] = bbox(p.r[0]); for (let x = x0; x <= x1 + 20; x += 20) for (let z = z0; z <= z1 + 20; z += 20) cov.add(key(Math.min(x, x1), Math.min(z, z1))); }
  const covered = (x, z) => { let n = 0; for (const dx of [-20, 0, 20]) for (const dz of [-20, 0, 20]) if (cov.has(key(x + dx, z + dz))) n++; return n >= 6; };
  for (const p of data.paths) { if (p.k === 'path' || p.k === 'steps' || p.k === 'road') { const q = p.p, m = Math.floor(q.length / 4) * 2; if (covered(q[m], q[m + 1])) p.hide = true; } }
  // paving -> areas (surface decides the paint), stairs and crosswalks get their own kinds
  const KIND = { brick: 'brick', stone: 'stone', asphalt: 'asphalt', gravel: 'gravel', concrete: 'concrete' };
  for (const p of gis.paving) {
    const k = p.u === 'stairs' ? 'stairs' : p.u === 'crosswalk' ? 'crosswalk' : (p.u === 'street' || p.u === 'parking') && p.s !== 'brick' ? 'asphalt' : KIND[p.s] || 'concrete';
    data.areas.push({ k, rings: p.r, umd: true, use: p.u });
  }
  for (const w of gis.water || []) data.areas.push({ k: 'water', rings: w.r, umd: true });
  for (const f of gis.fields || []) if (/athletic field|tennis|basketball|volleyball|greens|fairway/.test(f.k)) data.areas.push({ k: /volleyball/.test(f.k) ? 'sand' : /tennis|basketball/.test(f.k) ? 'court' : 'pitch', rings: f.r, umd: true });
  // building outlines: give each OSM building UMD's outline (largest overlap by centroid), add UMD buildings OSM lacks
  const osm = data.buildings.map(b => ({ b, box: bbox(b.rings[0]) }));
  // a UMD outline whose centroid misses every OSM building (a U- or L-shaped hall) can still be the same building:
  // if most of its corners fall inside one OSM outline, it is a duplicate, not a building OSM lacks
  const overlapsOSM = r => { const [x0, z0, x1, z1] = bbox(r); for (const o of osm) { if (o.box[0] > x1 || o.box[2] < x0 || o.box[1] > z1 || o.box[3] < z0) continue; let n = 0, m = 0; for (let i = 0; i < r.length; i += 2) { m++; if ([[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([a, b]) => inRing(r[i] + a, r[i + 1] + b, o.b.rings[0]))) n++; } if (n / m > 0.7) return true; } return false; };
  let swapped = 0, added = 0;
  for (const u of gis.buildings) {
    const r = u.r[0], [x0, z0, x1, z1] = bbox(r); let cx = 0, cz = 0; for (let i = 0; i < r.length; i += 2) { cx += r[i]; cz += r[i + 1]; } cx /= r.length / 2; cz /= r.length / 2;
    const hit = osm.filter(o => o.box[0] < x1 && o.box[2] > x0 && o.box[1] < z1 && o.box[3] > z0 && (inRing(cx, cz, o.b.rings[0]) || inRing(...centroid(o.b.rings[0]), r)));
    if (hit.length) {
      const best = hit.sort((a, b) => Math.abs(area(a.b.rings[0]) - area(r)) - Math.abs(area(b.b.rings[0]) - area(r)))[0].b;
      if (Math.abs(area(best.rings[0]) - area(r)) < 0.6 * area(r)) { best.osmRings = best.rings; best.rings = u.r; best.umd = u.num; if (!best.name && u.n) best.name = u.n; swapped++; }
    } else if (area(r) > 25 && !overlapsOSM(r)) { data.buildings.push({ id: 'umd' + u.num, name: u.n, rings: u.r, h: 9, lv: 2, umd: u.num }); added++; }
  }
  return { swapped, added, trees: gis.trees };
}
function centroid(r) { let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return [x / (r.length / 2), z / (r.length / 2)]; }
