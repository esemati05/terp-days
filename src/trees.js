// trees.js: instanced trees.
//
// Two low-poly prototypes (a round broadleaf and a conifer), each one merged geometry. Trees are grouped into 250 m
// cells with one InstancedMesh per prototype per cell, so whole cells frustum-cull and far cells switch off. Each
// tree gets its own scale, rotation, hue and value (instanceColor), so a grove never looks stamped.
//
// Where they come from: OSM natural=tree points first. Woods are filled with clustered scatter (a jittered grid
// thinned by low-frequency noise, so you get groves and clearings, never an even grid); parks get a sparser scatter.
// Nothing lands on paths, roads, water, pitches, paving or inside buildings.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palette, solidMaterial } from './look.js';
import { toPts, inside, rng } from './geom.js';

const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const CELL = 120, FAR = 1100;   // smaller cells so shrubs can drop out by distance

// color = per-vertex shade; aTint = how much the per-tree colour applies (crown 1, trunk 0)
function part(geo, color, tint, smoothFrom = null) {
  if (geo.index) geo = geo.toNonIndexed();
  const n = geo.attributes.position.count, c = new Float32Array(n * 3), t = new Float32Array(n).fill(tint), p = geo.attributes.position;
  const lo = new THREE.Box3().setFromBufferAttribute(p);
  for (let i = 0; i < n; i++) {
    const k = tint ? 0.78 + 0.3 * (p.getY(i) - lo.min.y) / (lo.max.y - lo.min.y || 1) : 1; // crowns darken toward the bottom
    c.set([color.r * k, color.g * k, color.b * k], i * 3);
  }
  if (smoothFrom) { // soft round shading: normals point out from the crown centre
    const nrm = geo.attributes.normal;
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).sub(smoothFrom).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  geo.setAttribute('aTint', new THREE.BufferAttribute(t, 1));
  geo.deleteAttribute('uv');
  return geo;
}

function prototypes() {
  const trunk = new THREE.Color(palette.trunk), white = new THREE.Color(1, 1, 1);
  const stem = h => part(new THREE.CylinderGeometry(0.09, 0.15, h, 6).translate(0, h / 2, 0), trunk, 0);
  const blob = (r, x, y, z) => part(new THREE.IcosahedronGeometry(r, 0).scale(1, 0.85, 1).translate(x, y, z), white, 1, new THREE.Vector3(0, 4.0, 0));
  const broad = mergeGeometries([stem(3.2), blob(2.5, 0, 4.4, 0), blob(1.7, 1.3, 3.6, 0.6), blob(1.6, -1.1, 3.8, -0.7), blob(1.5, 0.2, 5.6, 0.9), blob(1.4, -0.6, 4.2, 1.3)]);
  const cone = (r, h, y) => part(new THREE.ConeGeometry(r, h, 7).translate(0, y, 0), white, 1);
  const conifer = mergeGeometries([stem(2), cone(2.2, 3.6, 3.2), cone(1.7, 3.0, 5.0), cone(1.1, 2.4, 6.7)]);
  // an evergreen ball (holly / clipped yew in a planting square) and a dogwood (low, wide, layered; deep red in fall)
  const evergreen = new THREE.Color('#3b5631');
  const ball = mergeGeometries([stem(1.0), part(new THREE.IcosahedronGeometry(1.25, 0).scale(1, 1.15, 1).translate(0, 2.2, 0), evergreen, 0), part(new THREE.IcosahedronGeometry(0.9, 0).translate(0.3, 3.2, -0.1), evergreen, 0)]);
  const layer = (r, y) => part(new THREE.IcosahedronGeometry(r, 0).scale(1, 0.42, 1).translate(0, y, 0), white, 1);
  const dogwood = mergeGeometries([stem(1.6), layer(2.3, 2.0), layer(1.9, 2.8), layer(1.2, 3.5), part(new THREE.IcosahedronGeometry(0.9, 0).scale(1, 0.5, 1).translate(1.2, 2.4, 0.8), white, 1)]);
  // shrubs: a low mound of foliage; deciduous ones take fall colour, evergreen ones stay dark green
  const bush = mergeGeometries([part(new THREE.IcosahedronGeometry(0.55, 0).scale(1, 0.75, 1).translate(0, 0.42, 0), white, 1), part(new THREE.IcosahedronGeometry(0.4, 0).translate(0.28, 0.62, 0.1), white, 1)]);
  const bushE = mergeGeometries([part(new THREE.IcosahedronGeometry(0.55, 0).scale(1, 0.8, 1).translate(0, 0.44, 0), evergreen, 0), part(new THREE.IcosahedronGeometry(0.38, 0).translate(-0.22, 0.66, 0.12), evergreen, 0)]);
  return [broad, conifer, ball, dogwood, bush, bushE];
}
// fall colours by genus group (umdgis_bake.py FALL): 0 mixed, 1 maple, 2 sweetgum/dogwood, 3 oak, 4 planetree,
// 5 yellow (birch, tulip tree, elm, linden), 6 bright yellow (ginkgo, honeylocust, redbud), 7 copper (beech, zelkova)
const FALLS = [null, ['#c8452c', '#d9682a', '#b8322a', '#e08a2e', '#cf5a2a'], ['#8e2a2e', '#a8323a', '#7a2a3a', '#b5392c'], ['#9a5a2a', '#a8692e', '#7f4a26', '#b07a3a', '#6f7438'],
  ['#b8953e', '#a8873a', '#c2a24a', '#8f8a3a'], ['#d9b23a', '#e0c04a', '#c9a032', '#d0a838'], ['#e8c83a', '#f0d24a', '#e2bc30'], ['#c2762e', '#b0652a', '#c98a3a']].map(a => a && a.map(c => new THREE.Color(c)));

export function buildTrees(data, heightAt, buildings, ground, extra = [], fixed = [], clearRects = []) {
  const r = rng(42), pts = [], real = data.trees2 || null;
  // clearRects: rectangles kept free of trees (plazas and courts modelled by hand), [x0, z0, x1, z1]
  const inBuilding = (x, z) => clearRects.some(c => x > c[0] && x < c[2] && z > c[1] && z < c[3]) || buildings.grid.at(x, z).some(b => inside(b.rings, x, z));
  const free = (x, z) => !ground.blocked(x, z) && ![[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].some(([a, b]) => inBuilding(x + a, z + b));
  for (let i = 0; i < data.trees.length; i += 2) if (!inBuilding(data.trees[i], data.trees[i + 1])) pts.push([data.trees[i], data.trees[i + 1], r() < 0.08 ? 1 : 0]);

  if (!real) for (const p of extra) if (!inBuilding(p[0], p[1]) && !ground.blocked(p[0], p[1])) pts.push([p[0], p[1], p[2] || 0, p[3]]);
  // clustered scatter: jittered grid, kept where a low-frequency noise field is high (groves) and the ground is free
  const ph = [r() * 6.3, r() * 6.3, r() * 6.3];
  const grove = (x, z) => (Math.sin(x / 37 + ph[0]) + Math.sin(z / 29 + ph[1]) + Math.sin((x + z) / 53 + ph[2])) / 3;
  const scatter = (ring, step, keep, conifers) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of ring[0]) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) {
      const px = x + r() * step, pz = z + r() * step;
      if (grove(px, pz) + r() * 0.5 < keep || !inside(ring, px, pz) || !free(px, pz)) continue;
      pts.push([px, pz, r() < conifers ? 1 : 0]);
    }
  };
  // Real trees measured by the 2014 LiDAR (x, z, height, crown radius): use them instead of any rule-based scatter.
  // the campus plant inventory: exact trees and shrubs with species, height and crown; LiDAR only fills in elsewhere
  const inv = data.treesUMD, near = new Map(), nk = (x, z) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  if (inv) for (let i = 0; i < inv.length; i += 6) {
    const [x, z, cat, h, cr, fall] = inv.slice(i, i + 6);
    if (inBuilding(x, z)) continue;
    const S = [[cr / 3.0, h / 6.8], [cr / 2.0, h / 7.5], [cr / 1.3, h / 3.6], [cr / 2.3, h / 3.9], [cr / 0.55, h / 0.85], [cr / 0.55, h / 0.85]][cat];
    const pal = FALLS[fall];
    if (MOBILE && cat >= 4) continue;                                   // phones: trees only, no shrubs
    const sx = Math.max(0.3, Math.min(5.5, S[0])), sy = Math.max(0.3, Math.min(5.5, Math.max(S[1], sx * 0.62)));   // never a flat disc
    pts.push([x, z, cat, sx, sy, pal ? pal[Math.floor(r() * pal.length)] : null]);
    if (cat < 4) { const k2 = nk(x, z); if (!near.has(k2)) near.set(k2, []); near.get(k2).push([x, z, cr]); }
  }
  const nearInv = (x, z, rad) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const [a, b, c] of near.get(`${Math.floor(x / 8) + dx},${Math.floor(z / 8) + dz}`) || []) if (Math.hypot(a - x, b - z) < Math.max(rad, c, 4)) return true; return false; };
  if (real) {
    for (let i = 0; i < real.length; i += 4) {
      if (inv && nearInv(real[i], real[i + 1], real[i + 3] * 0.8)) continue;   // the inventory already has this tree
      if (MOBILE && inv && i % 8 === 4) continue;                              // phones: thin the woods a little
      let [x, z, h, cr] = [real[i], real[i + 1], real[i + 2], real[i + 3]];
      if (inBuilding(x, z) || ground.hardBlocked(x, z)) continue;
      // a canopy peak over a walk: the trunk stands beside it (the LiDAR sees the crown, not the trunk)
      if (ground.blocked(x, z)) {
        let ok = false;
        for (let k = 1; k <= 16 && !ok; k++) { const a = k * 2.4, d = 0.6 + k * 0.25, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!ground.blocked(px, pz) && !inBuilding(px, pz)) { x = px; z = pz; ok = true; } }
        if (!ok) continue;
      }
      const con = cr < 4.6 && cr < h * 0.32 && r() < 0.35; // narrow, tall crowns read as evergreens; the broad ones never
      pts.push([x, z, con ? 1 : 0, con ? Math.min(1.7, Math.max(0.6, cr / 2.0)) : Math.min(4.2, Math.max(0.6, cr / 2.9)), con ? Math.min(2.6, Math.max(0.8, h / 7.5)) : Math.min(4.2, Math.max(0.8, h / 6.8))]); // broad prototype: ~3 m crown radius, ~6.8 m tall
    }
  }
  if (!real) {
  // OSM maps few of campus's trees: line the walks that cross lawns, and dot the lawns with loose groves
  const lawnRings = data.areas.filter(a => (a.k === 'grass' || a.k === 'park') && !/McKeldin Mall/i.test(a.name || '')).map(a => a.rings.map(toPts));
  const onLawn = (x, z) => lawnRings.some(rs => inside(rs, x, z));
  for (const p of data.paths) if (p.k === 'path') {
    const q = toPts(p.p);
    for (let i = 0; i + 1 < q.length; i++) {
      const [ax, az] = q[i], [bx, bz] = q[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
      const nx = (bz - az) / L, nz = -(bx - ax) / L;
      for (let t = 6; t < L; t += 16 + r() * 6) for (const sd of [-1, 1]) {
        const off = p.w / 2 + 3.2 + r() * 1.5, x = ax + (bx - ax) * t / L + nx * off * sd, z = az + (bz - az) * t / L + nz * off * sd;
        if (r() < 0.75 && onLawn(x, z) && free(x, z)) pts.push([x, z, r() < 0.06 ? 1 : 0]);
      }
    }
  }
  for (const a of data.areas) {
    if ((a.k === 'grass' || a.k === 'park') && !/McKeldin Mall/i.test(a.name || '')) scatter(a.rings.map(toPts), 19, 0.45, 0.08);
    if (a.k === 'wood') scatter(a.rings.map(toPts), 8, -0.35, 0.35);
  }

  }
  const clear = fixed.filter(p => p[6] === 'replace');
  if (clear.length) for (let i = pts.length - 1; i >= 0; i--) if (clear.some(c => Math.hypot(pts[i][0] - c[0], pts[i][1] - c[1]) < 5)) pts.splice(i, 1);
  for (const p of fixed) pts.push(p);   // trees placed by hand from site plans: [x, z, kind, scale, height scale, colour]
  // one InstancedMesh per prototype per cell
  const protos = prototypes(), material = solidMaterial(), cells = new Map();
  for (const p of pts) {
    const k = `${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)}`;
    if (!cells.has(k)) cells.set(k, [[], [], [], [], [], []]);
    cells.get(k)[p[2]].push(p);
  }
  const group = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const crowns = palette.crowns.map(c => new THREE.Color(c)), conifer = new THREE.Color(palette.conifer), white1 = new THREE.Color(1, 1, 1), reds = ['#9e2b25', '#b5392c', '#8a2a2a'].map(c => new THREE.Color(c));
  let triangles = 0;
  for (const lists of cells.values()) lists.forEach((list, kind) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(protos[kind], material, list.length);
    mesh.userData.far = kind >= 4 ? 280 : kind === 3 || kind === 2 ? 650 : FAR;   // shrubs only near you
    list.forEach(([x, z, , big, tall, hex], i) => {
      const s = big || 0.75 + r() * 0.55, sy = tall || s * (0.9 + r() * 0.25);
      q.setFromAxisAngle(up, r() * Math.PI * 2);
      m4.compose(new THREE.Vector3(x, heightAt(x, z) - 0.15, z), q, new THREE.Vector3(s, sy, s));
      mesh.setMatrixAt(i, m4);
      col.copy(hex ? (hex.isColor ? hex : new THREE.Color(hex)) : kind === 1 ? conifer : kind === 2 || kind === 5 ? white1 : kind === 3 ? reds[Math.floor(r() * reds.length)] : crowns[Math.floor(r() * crowns.length)]).offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.1, (r() - 0.5) * 0.08);
      mesh.setColorAt(i, col);
    });
    mesh.computeBoundingSphere();
    triangles += list.length * protos[kind].attributes.position.count / 3;
    group.add(mesh);
  });
  const update = cam => { for (const m of group.children) m.visible = m.boundingSphere.center.distanceTo(cam) - m.boundingSphere.radius < (m.userData.far || FAR); };
  return { group, update, points: pts, stats: { trees: pts.length, drawCalls: group.children.length, triangles } };
}
