// landmarks/umd.js: UMD's signature places, found by name in the map data and dressed on top of their extruded
// footprints (porticos, a vault, a cupola), plus Testudo on his pedestal in front of McKeldin.
// Everything merges into one geometry with the shared vertex-colour material: 1 draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palette, paint, solidMaterial, U, LIGHT, FOG } from '../look.js';
import { area } from '../geom.js';

export const NAMES = {
  mckeldin: /McKeldin Library/i,
  mall: /McKeldin Mall/i,
  hjp: /H\.? ?J\.? Patterson/i,
  esj: /Edward St\.? ?John|Learning and Teaching Center/i,
  hornbake: /Hornbake/i,
  biopsych: /Biology.?Psychology|Bio.?Psych|Biosciences Research/i, // Bio-Psych isn't named in OSM; nearest stand-in
  micro: /Microbiology/i,
  stamp: /Stamp Student Union|Stamp/i,
  armory: /Armory/i,
  admin: /Administration Building/i,
  chapel: /Memorial Chapel/i,
};

export function findPlaces(data, records) {
  const byName = re => records.filter(r => r.name && re.test(r.name)).sort((a, b) => Math.abs(area(b.rings[0])) - Math.abs(area(a.rings[0])))[0] || null;
  const place = {};
  for (const [k, re] of Object.entries(NAMES)) if (k !== 'mall') place[k] = byName(re);
  const mall = data.areas.find(a => a.name && NAMES.mall.test(a.name));
  if (mall) { const f = mall.rings; let x = 0, z = 0, n = f[0].length / 2; for (let i = 0; i < f[0].length; i += 2) { x += f[0][i]; z += f[0][i + 1]; } place.mallCenter = [x / n, z / n]; }
  else if (place.mckeldin && place.admin) place.mallCenter = centre(place.mckeldin).map((v, i) => (v + centre(place.admin)[i]) / 2);
  return place;
}

export const centre = r => { const o = r.rings[0]; let x = 0, z = 0; for (const p of o) { x += p[0]; z += p[1]; } return [x / o.length, z / o.length]; };

// the footprint edge that faces a target point best (long enough for a portico)
export function facingEdge(rec, target, minLen = 10) {
  const o = rec.rings[0], c = centre(rec); let best = null;
  for (let i = 0; i < o.length; i++) {
    const a = o[i], b = o[(i + 1) % o.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < minLen) continue;
    const n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const t = target || [c[0] + n[0], c[1] + n[1]];
    const dx = t[0] - m[0], dz = t[1] - m[1], dl = Math.hypot(dx, dz) || 1;
    // face the target, and prefer the edge on the line from the centre to the target (the entrance pavilion)
    const tx = t[0] - c[0], tz = t[1] - c[1], tl = Math.hypot(tx, tz) || 1, off = Math.abs((m[0] - c[0]) * tz - (m[1] - c[1]) * tx) / tl;
    const score = (n[0] * dx + n[1] * dz) / dl + L / 400 - off / 40;
    if (!best || score > best.score) best = { a, b, L, n, m, score };
  }
  return best;
}

export function buildUMD({ data, records, heightAt }) {
  const P = [], place = findPlaces(data, records), out = { place, testudo: null, solids: [] };
  const push = (geo, col) => P.push(paint(geo.index ? geo.toNonIndexed() : geo, col));
  const white = '#f1ebdf', granite = '#8d8a86', step = '#cfc6b8';

  // A white Georgian portico: steps, columns, entablature and pediment, standing proud of the wall.
  function portico(rec, target, { cols = 6, height = null, width = null } = {}) {
    if (!rec) return null;
    const e = facingEdge(rec, target, 14); if (!e) return null;
    const H = height || Math.min(rec.h * 0.72, 11), W = width || Math.min(e.L * 0.85, cols * 3.2), D = 4.2, y0 = rec.base;
    const ux = (e.b[0] - e.a[0]) / e.L, uz = (e.b[1] - e.a[1]) / e.L, ang = Math.atan2(-uz, ux);
    const place = g => g.rotateY(ang).translate(e.m[0] + e.n[0] * (D / 2 + 0.05), y0, e.m[1] + e.n[1] * (D / 2 + 0.05));
    // steps and podium
    for (let k = 0; k < 4; k++) push(place(new THREE.BoxGeometry(W + 2 - k * 0.3, 0.22, D + 2.4 - k * 0.6).translate(0, -0.6 + k * 0.22, k * -0.3 + 0.9)), step);
    push(place(new THREE.BoxGeometry(W, 0.4, D).translate(0, 0.3, 0)), step);
    // columns with base and capital
    for (let k = 0; k < cols; k++) {
      const x = -W / 2 + 0.6 + k * (W - 1.2) / (cols - 1), z = D / 2 - 0.7;
      push(place(new THREE.CylinderGeometry(0.36, 0.42, H - 1.6, 12).translate(x, 0.5 + (H - 1.6) / 2, z)), white);
      push(place(new THREE.BoxGeometry(0.95, 0.2, 0.95).translate(x, 0.6, z)), white);
      push(place(new THREE.BoxGeometry(0.95, 0.22, 0.95).translate(x, H - 1.0, z)), white);
    }
    push(place(new THREE.BoxGeometry(W + 0.4, 0.9, D + 0.2).translate(0, H - 0.45, 0)), white);     // entablature
    push(place(new THREE.BoxGeometry(W + 0.7, 0.22, D + 0.5).translate(0, H + 0.11, 0.1)), white);  // cornice
    const tri = new THREE.Shape(); tri.moveTo(-W / 2 - 0.3, 0); tri.lineTo(W / 2 + 0.3, 0); tri.lineTo(0, Math.min(3.4, W * 0.17)); tri.closePath();
    push(place(new THREE.ExtrudeGeometry(tri, { depth: D, bevelEnabled: false }).translate(0, H + 0.22, -D / 2)), white); // pediment
    const roofT = new THREE.Shape(); roofT.moveTo(-W / 2 - 0.55, 0); roofT.lineTo(W / 2 + 0.55, 0); roofT.lineTo(0, Math.min(3.4, W * 0.17) + 0.25); roofT.closePath();
    push(place(new THREE.ExtrudeGeometry(roofT, { depth: 0.25, bevelEnabled: false }).translate(0, H + 0.2, D / 2 - 0.05)), white);
    return { edge: e, depth: D, front: [e.m[0] + e.n[0] * (D + 1.5), e.m[1] + e.n[1] * (D + 1.5)] };
  }

  // A white octagonal cupola with a dark dome and finial, centred on the roof.
  function cupola(rec, s = 3) {
    if (!rec) return;
    const [cx, cz] = centre(rec), y = rec.top + (rec.style?.flat ? 0.7 : rec.h * 0.12);
    push(new THREE.BoxGeometry(s * 1.6, 1.5, s * 1.6).translate(cx, y + 0.75, cz), white);
    push(new THREE.CylinderGeometry(s * 0.7, s * 0.7, s * 1.3, 8).translate(cx, y + 1.5 + s * 0.65, cz), white);
    push(new THREE.CylinderGeometry(s * 0.78, s * 0.78, 0.3, 8).translate(cx, y + 1.5 + s * 1.3, cz), white);
    push(new THREE.SphereGeometry(s * 0.72, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(cx, y + 1.6 + s * 1.3, cz), '#5d6e62');
    push(new THREE.CylinderGeometry(0.05, 0.12, s * 0.9, 6).translate(cx, y + 1.6 + s * 2.0 + s * 0.4, cz), '#c9a54a');
  }

  // A barrel-vaulted drill-hall roof over the long axis of a footprint.
  function vault(rec) {
    if (!rec) return;
    const o = rec.rings[0]; let best = null;
    for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!best || L > best.L) best = { a, b, L }; }
    const ux = (best.b[0] - best.a[0]) / best.L, uz = (best.b[1] - best.a[1]) / best.L;
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const p of o) { const s = p[0] * ux + p[1] * uz, t = -p[0] * uz + p[1] * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const L = (s1 - s0) * 0.82, W = (t1 - t0) * 0.82, sc = (s0 + s1) / 2, tc = (t0 + t1) / 2;
    const cx = sc * ux - tc * uz, cz = sc * uz + tc * ux, r = W / 2;
    const g = new THREE.CylinderGeometry(r, r, L, 20, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.45, 1);
    push(g.rotateY(-Math.atan2(uz, ux)).translate(cx, rec.top + 0.6, cz), '#5c5550');
  }

  // Testudo: a bronze diamondback terrapin on a granite pedestal, nose polished gold from years of rubbing.
  // Testudo: a bronze diamondback terrapin on a cream limestone pedestal (carved TESTUDO and an M), his nose
  // polished gold from years of rubbing. Proportions from Ehsan's photo by McKeldin's doors.
  function testudo(x, z, yaw, y0 = heightAt(x, z)) {
    const place = g => g.rotateY(yaw).translate(x, y0, z);
    const bronze = '#4f4128', patina = '#4c5a48', shine = '#e2bf63', lime = '#d9cfba', limeD = '#c4b9a2';
    push(place(new THREE.BoxGeometry(1.75, 0.22, 1.55).translate(0, 0.11, 0)), limeD);          // plinth
    push(place(new THREE.BoxGeometry(1.45, 1.05, 1.25).translate(0, 0.74, 0)), lime);          // die
    push(place(new THREE.BoxGeometry(1.6, 0.16, 1.4).translate(0, 1.33, 0)), limeD);            // cap
    push(place(new THREE.BoxGeometry(1.0, 0.16, 0.03).translate(0, 1.16, -0.64)), '#b3a890'); // "TESTUDO" band
    push(place(new THREE.BoxGeometry(0.42, 0.42, 0.03).translate(0, 0.72, -0.64)), '#b3a890'); // the M panel
    const top = 1.41, k = 0.62;
    const shell = new THREE.IcosahedronGeometry(0.75 * k, 1); shell.scale(1.0, 0.5, 1.25);
    push(place(shell.translate(0, top + 0.2, 0.05)), bronze);
    const ridge = new THREE.IcosahedronGeometry(0.55 * k, 0); ridge.scale(0.75, 0.4, 1.0);
    push(place(ridge.translate(0, top + 0.33, 0.05)), patina);
    push(place(new THREE.CylinderGeometry(0.82 * k, 0.86 * k, 0.1, 14).scale(1, 1, 1.25).translate(0, top + 0.08, 0.05)), patina);
    push(place(new THREE.SphereGeometry(0.2 * k, 10, 8).scale(1, 0.85, 1.3).translate(0, top + 0.17, -0.66)), bronze);
    push(place(new THREE.CylinderGeometry(0.09, 0.11, 0.2, 8).rotateX(Math.PI / 2 - 0.3).translate(0, top + 0.14, -0.52)), bronze);
    push(place(new THREE.SphereGeometry(0.05, 8, 6).translate(0, top + 0.18, -0.81)), shine);   // the nose
    for (const [sx, sz, a] of [[-1, -1, 0.5], [1, -1, -0.5], [-1, 1, -0.4], [1, 1, 0.4]]) {
      const f = new THREE.SphereGeometry(0.22 * k, 8, 6); f.scale(1.3, 0.35, 0.7);
      push(place(f.rotateY(a).translate(sx * 0.44, top + 0.05, sz * 0.46 + 0.05)), bronze);
    }
    out.solids.push({ x, z, r: 1.05 });
    const nose = new THREE.Vector3(0, top + 0.18, -0.81).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(new THREE.Vector3(x, y0, z));
    return { x, z, y: y0, yaw, nose: nose.toArray(), top: y0 + top };
  }

  // McKeldin's entrance (photos): a rusticated cream stone ground storey with three arched doors, six tall columns
  // standing on it through two storeys, an entablature and a pediment with a round window.
  function mckeldinPortico(rec, T) {
    const { e, ux, uz } = T, ang = Math.atan2(-uz, ux), y0 = rec.base;
    const W = Math.min(e.L * 0.95, 15.5), D = 3.6, baseH = 5.0, colTop = 14.2, stone = '#ddd3bf', white = '#f2ece0', dark = '#2a2826';
    const place = g => g.rotateY(ang).translate(e.m[0] + e.n[0] * (D / 2), y0, e.m[1] + e.n[1] * (D / 2));
    // rusticated base: stacked courses with slightly varied tone
    for (let k = 0; k < 6; k++) push(place(new THREE.BoxGeometry(W + 1.2, baseH / 6 - 0.04, D + 0.2).translate(0, k * baseH / 6 + baseH / 12, 0)), k % 2 ? stone : '#d4c9b3');
    // three arched doorways on the front face (dark glass with a cream arch surround)
    for (const sx of [-W * 0.3, 0, W * 0.3]) {
      const sh = new THREE.Shape(); const r = 1.15, h = 2.3;
      sh.moveTo(-r, 0); sh.lineTo(-r, h); sh.absarc(0, h, r, Math.PI, 0, true); sh.lineTo(r, 0); sh.closePath();
      push(place(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false, curveSegments: 10 }).translate(sx, 0.05, D / 2 + 0.1)), dark);
      push(place(new THREE.BoxGeometry(0.45, 0.5, 0.12).translate(sx, h + r + 0.15, D / 2 + 0.12)), white);     // keystone
    }
    push(place(new THREE.BoxGeometry(W + 1.6, 0.35, D + 0.6).translate(0, baseH + 0.17, 0.1)), white);         // balcony slab
    for (let k = 0; k < 6; k++) {
      const x = -W / 2 + 0.7 + k * (W - 1.4) / 5, z = D / 2 - 0.6;
      push(place(new THREE.CylinderGeometry(0.42, 0.48, colTop - baseH - 1.0, 14).translate(x, baseH + 0.35 + (colTop - baseH - 1.0) / 2, z)), white);
      push(place(new THREE.BoxGeometry(1.1, 0.5, 1.1).translate(x, colTop - 0.4, z)), white);                  // capital
      push(place(new THREE.BoxGeometry(1.0, 0.25, 1.0).translate(x, baseH + 0.47, z)), white);                 // base
    }
    push(place(new THREE.BoxGeometry(W + 1.2, 1.1, D + 0.5).translate(0, colTop + 0.4, 0.05)), white);         // entablature
    push(place(new THREE.BoxGeometry(W + 1.6, 0.3, D + 0.9).translate(0, colTop + 1.05, 0.15)), white);        // cornice
    const ph = Math.min(3.6, W * 0.2), tri = new THREE.Shape();
    tri.moveTo(-W / 2 - 0.6, 0); tri.lineTo(W / 2 + 0.6, 0); tri.lineTo(0, ph); tri.closePath();
    push(place(new THREE.ExtrudeGeometry(tri, { depth: D + 0.5, bevelEnabled: false }).translate(0, colTop + 1.2, -D / 2 - 0.2)), white);
    push(place(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 16).rotateX(Math.PI / 2).translate(0, colTop + 1.2 + ph * 0.42, D / 2 + 0.33)), '#5a5550'); // oculus
    // balcony railing between the columns
    push(place(new THREE.BoxGeometry(W - 0.6, 0.06, 0.06).translate(0, baseH + 1.3, D / 2 - 1.3)), '#1f1f1f');
  }

  // The brick terrace in front of McKeldin: low brick walls with planters either side, broad steps down to the lawn.
  function mckeldinTerrace(T) {
    const { at, ux, uz, e, y, width, depth } = T, ang = Math.atan2(-uz, ux), brick = '#9a4a36', cap = '#ddd3bf';
    const placeAt = (g, s, t, yy) => { const [px, pz] = at(s, t); return g.rotateY(ang).translate(px, yy, pz); };
    const lawnY = heightAt(...at(0, depth + 1)), drop = Math.max(0, y - lawnY);
    // the raised brick floor, then broad steps down to the lawn over the last 5 m
    const H = drop + 0.6;
    push(placeAt(new THREE.BoxGeometry(width, H, depth - 5).translate(0, -H / 2, 0), 0, (depth - 5) / 2, y), '#a4563f');
    const nSteps = Math.max(2, Math.round(drop / 0.17));
    for (let k = 0; k < nSteps; k++) {
      const t = depth - 5 + (k + 0.5) * 5 / nSteps, top = y - (k + 1) * drop / (nSteps + 1);
      push(placeAt(new THREE.BoxGeometry(width * 0.42, H, 5 / nSteps + 0.02).translate(0, -H / 2, 0), 0, t, top), '#d6ccb9');
    }
    // retaining walls and planter boxes either side of the steps
    for (const sd of [-1, 1]) {
      for (const [s, t, w, d, h] of [[sd * width * 0.32, depth - 2.5, width * 0.22, 5, drop + 0.7], [sd * width * 0.5, depth / 2, 0.6, depth, drop + 0.6]]) {
        push(placeAt(new THREE.BoxGeometry(w, h, d).translate(0, -drop + h / 2 - 0.2, 0), s, t, y), brick);
        push(placeAt(new THREE.BoxGeometry(w + 0.2, 0.12, d + 0.2).translate(0, -drop + h - 0.14, 0), s, t, y), cap);
      }
      // shrubs in the planters
      for (let k = 0; k < 4; k++) push(placeAt(new THREE.IcosahedronGeometry(0.75, 0).translate(0, 0.9, 0), sd * width * (0.24 + k * 0.05), depth - 2.5 + (k % 2) * 1.2 - 0.6, y), k % 2 ? '#5d7a3a' : '#8a3a2a');
    }
    // lamp posts
    for (const sd of [-1, 1]) {
      const [lx, lz] = at(sd * width * 0.42, 6);
      push(new THREE.CylinderGeometry(0.06, 0.09, 3.6, 6).translate(lx, y + 1.8, lz), '#22252a');
      push(new THREE.CylinderGeometry(0.18, 0.12, 0.45, 6).translate(lx, y + 3.8, lz), '#f3dfae');
      push(new THREE.ConeGeometry(0.28, 0.25, 6).translate(lx, y + 4.12, lz), '#22252a');
    }
  }

  // A black metal bench (slatted seat, back, end frames), facing +z before rotation.
  function bench(x, z, yaw, y = heightAt(x, z)) {
    const p = g => g.rotateY(yaw).translate(x, y, z), b = '#1e2124';
    push(p(new THREE.BoxGeometry(1.7, 0.07, 0.5).translate(0, 0.45, 0)), b);
    push(p(new THREE.BoxGeometry(1.7, 0.32, 0.05).translate(0, 0.74, -0.24)), b);
    for (const sx of [-0.8, 0.8]) push(p(new THREE.BoxGeometry(0.06, 0.45, 0.5).translate(sx, 0.22, 0)), b);
  }

  // ---- place it all
  const plan = data.mallPlan, T = plan?.terrace;
  if (T && place.mckeldin) {
    mckeldinPortico(place.mckeldin, T);
    mckeldinTerrace(T);
    const [tx, tz] = T.at(-2.6, 7.5);
    out.testudo = testudo(tx, tz, Math.atan2(T.e.n[0], T.e.n[1]) + Math.PI, T.y); // facing out over the Mall
  } else {
    const m = portico(place.mckeldin, place.mallCenter, { cols: 6 });
    if (m) out.testudo = testudo(m.front[0] + m.edge.n[0] * 10, m.front[1] + m.edge.n[1] * 10, Math.atan2(m.edge.n[0], m.edge.n[1]) + Math.PI);
  }
  portico(place.hjp, place.mallCenter, { cols: 4 });
  portico(place.admin, plan ? [plan.sundial[0], plan.fz] : place.mallCenter, { cols: 6 });
  cupola(place.admin, 3.2);
  if (!out.testudo) { const [x, z] = place.mallCenter || [6, -6]; out.testudo = testudo(x + 6, z - 6, 0); }

  // McKeldin Mall fountain (photos): five long pools stepping down to the east, each spilling over a weir into the
  // next; wide concrete walks along both sides with stairs at every drop; black benches along the outer edges.
  out.jets = []; out.falls = []; const waterGeo = [];
  if (plan) {
    const { fz, poolW, walkW, pools } = plan, stone = '#cfc6b6', coping = '#e2dbcd', water = '#335d7e', tile = '#1d2c3a';
    const cw = poolW / 2 + 0.5; // coping outer edge
    for (const [k, p] of pools.entries()) {
      const L = p.b - p.a, cx = (p.a + p.b) / 2, below = p.y - Math.min(heightAt(p.a, fz), heightAt(p.b, fz), heightAt(p.b, fz - plan.half), heightAt(p.b, fz + plan.half)) + 0.6;
      // walks either side (solid blocks down into the ground)
      for (const sd of [-1, 1]) {
        push(new THREE.BoxGeometry(L, below, walkW).translate(cx, p.y - below / 2, fz + sd * (cw + walkW / 2)), stone);
        push(new THREE.BoxGeometry(L, 0.32, 0.5).translate(cx, p.y + 0.06, fz + sd * (poolW / 2 + 0.25)), coping);      // coping
        // benches on the outer edge, facing the water
        for (let b = 0; b < Math.floor(L / 7); b++) bench(p.a + 3.5 + b * 7, fz + sd * (cw + walkW + 0.9), sd > 0 ? Math.PI : 0, p.y - 0.15);
      }
      push(new THREE.BoxGeometry(L, below, poolW).translate(cx, p.y - 0.55 - below / 2, fz), tile);                   // pool floor block
      waterGeo.push(new THREE.PlaneGeometry(L - 0.1, poolW - 0.05).rotateX(-Math.PI / 2).translate(cx, p.y - 0.18, fz)); // water (own animated material)
      const next = pools[k + 1];
      if (next) {
        const drop = p.y - next.y;
        push(new THREE.BoxGeometry(0.6, drop + 0.5, poolW + 1).translate(p.b, next.y + (drop + 0.5) / 2 - 0.3, fz), coping); // weir
        out.falls.push([p.b + 0.32, next.y - 0.18, p.y - 0.15, fz, poolW - 0.4]);
        // stairs down the walks
        const n = Math.max(2, Math.round(drop / 0.16));
        for (const sd of [-1, 1]) for (let s = 0; s < n; s++) {
          const sx = p.b - 2.4 + (s + 0.5) * 2.4 / n, sy = p.y - (s + 1) * drop / n;
          push(new THREE.BoxGeometry(2.4 / n + 0.02, 0.3, walkW).translate(sx, sy + 0.02, fz + sd * (cw + walkW / 2)), '#d8d0c1');
        }
      } else {
        push(new THREE.BoxGeometry(0.5, below + 0.4, poolW + 1).translate(p.b, p.y - below / 2, fz), coping);
        // the east plaza: a paved apron easing down from the last pool to the lawn, red-brick inset in the middle
        const n = 8, x0 = plan.xe, x1 = plan.plazaX1;
        for (let s = 0; s < n; s++) {
          const xa = x0 + (x1 - x0) * s / n, xb = x0 + (x1 - x0) * (s + 1) / n, xm = (xa + xb) / 2;
          const top = p.y + (heightAt(x1, fz) - p.y) * (s + 0.5) / n, hgt = Math.max(0.4, top - heightAt(xm, fz) + 1.2);
          push(new THREE.BoxGeometry(xb - xa + 0.02, hgt, 26).translate(xm, top - hgt / 2, fz), '#d4cab7');
          if (xm > x0 + 5 && xm < x1 - 4) push(new THREE.BoxGeometry(xb - xa + 0.02, 0.04, 9).translate(xm, top + 0.01, fz), '#a4563f');
        }
      }
      for (let j = 0; j < Math.floor(L / 9); j++) out.jets.push([p.a + 4.5 + j * 9, p.y - 0.15, fz]);
    }
    // the west head: a flower planter, then the sundial in its sunken brick circle
    const [px, pz] = plan.planter, py = pools[0].y;
    push(new THREE.BoxGeometry(4.6, 0.55, 3.2).translate(px, py + 0.05, pz), coping);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = (i % 5) * 0.32; push(new THREE.IcosahedronGeometry(0.32, 0).translate(px + Math.cos(a) * r * 1.3, py + 0.55 + (i % 3) * 0.08, pz + Math.sin(a) * r * 0.8), i % 3 === 0 ? '#c46a3a' : i % 3 === 1 ? '#6a4f8a' : '#7a8a3a'); }
    out.solids.push({ x: px, z: pz, r: 2.2 });
    const [sx, sz, sr] = plan.sundial, sy = heightAt(sx, sz);
    push(new THREE.CylinderGeometry(3.3, 3.4, 0.38, 40).translate(sx, sy + 0.17, sz), '#efece6');                       // white dial
    push(new THREE.BoxGeometry(1.2, 0.3, 8.5).translate(sx, sy + 0.12, sz - 3.3 - 4.2), '#ebe7df');                      // noon strip to the north
    for (let h = 0; h < 24; h++) { const a = h / 24 * Math.PI * 2; if (Math.abs(Math.sin(a)) > 0.97 && Math.cos(a) < 0) continue;
      push(new THREE.BoxGeometry(0.9, 0.04, 0.14).rotateY(-a).translate(sx + Math.cos(a) * 2.6, sy + 0.37, sz + Math.sin(a) * 2.6), '#3e5a4c'); } // bronze hour marks
    // gnomon: a long bronze arm rising to the north with the seal medallion in its ring
    const arm = new THREE.CylinderGeometry(0.05, 0.06, 4.2, 6); arm.rotateX(-0.85); push(arm.translate(sx, sy + 1.9, sz - 1.3), '#3f5a4b');
    push(new THREE.BoxGeometry(0.08, 0.08, 2.6).translate(sx, sy + 0.42, sz - 0.4), '#3f5a4b');
    push(new THREE.TorusGeometry(0.55, 0.05, 6, 20).translate(sx, sy + 1.05, sz - 0.5), '#3f5a4b');
    push(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 20).rotateX(Math.PI / 2).translate(sx, sy + 1.05, sz - 0.5), '#506a5a');
    push(new THREE.CylinderGeometry(0.55, 0.55, 0.03, 20).translate(sx, sy + 0.38, sz + 0.6), '#2a2a2a');
    out.solids.push({ x: sx, z: sz, r: 3.4 });
    // the low seat wall round the brick circle, open where the walks come in (north, south, east, west)
    for (let i = 0; i < 36; i++) {
      const a0 = i / 36 * Math.PI * 2, a = a0 + Math.PI / 36;
      if ([0, Math.PI / 2, Math.PI, Math.PI * 1.5].some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.22)) continue;
      const wx = sx + Math.cos(a) * (sr + 0.3), wz = sz + Math.sin(a) * (sr + 0.3);
      push(new THREE.BoxGeometry(0.45, 0.6, (sr + 0.3) * Math.PI * 2 / 36 + 0.05).rotateY(-a).translate(wx, heightAt(wx, wz) + 0.2, wz), '#cfc8bb');
      if (i % 4 === 2) bench(sx + Math.cos(a) * (sr - 0.8), sz + Math.sin(a) * (sr - 0.8), -a - Math.PI / 2);
    }
    out.sundial = [sx, sz];
  }

  const mesh = new THREE.Mesh(mergeGeometries(P), solidMaterial());
  // the cascades: a sheet of falling water over each weir, white streaks scrolling down, drawn additively
  if (out.falls.length) {
    const fg = mergeGeometries(out.falls.map(([x, y0, y1, z, w]) => new THREE.PlaneGeometry(w, Math.max(0.2, y1 - y0)).rotateY(Math.PI / 2).translate(x, (y0 + y1) / 2, z)));
    const fm = new THREE.Mesh(fg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vW;
        void main(){ float s = fract(vW.z * 1.7 + sin(vW.z * 9.0) * 0.3); float streak = 0.55 + 0.45 * sin(vUv.y * 22.0 + uTime * 9.0 + s * 6.0);
          float foam = smoothstep(0.25, 0.0, vUv.y); gl_FragColor = vec4(vec3(0.34, 0.38, 0.40) * (streak * 0.7 + foam * 0.8), 1.0); }`,
    }));
    fm.layers.set(1); out.jetMesh = fm;
  }
  // flowing fountain water: ripples drifting east toward each cascade, sky glints, darker toward the walls
  if (waterGeo.length) {
    const wm = new THREE.Mesh(mergeGeometries(waterGeo), new THREE.ShaderMaterial({
      uniforms: { ...U, uDeep: { value: new THREE.Color('#1f3d58') }, uLight: { value: new THREE.Color('#5d8fb0') }, uFz: { value: plan.fz }, uW: { value: plan.poolW } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${LIGHT}${FOG}
        uniform vec3 uDeep, uLight, uSkyMid, uSunColor; uniform float uTime, uFz, uW; varying vec3 vW;
        void main(){
          vec2 p = vW.xz;
          float w1 = sin(p.x * 1.9 - uTime * 2.6 + sin(p.y * 2.3) * 1.2);
          float w2 = sin(p.x * 3.7 + p.y * 2.9 - uTime * 3.4);
          float w3 = sin(p.y * 5.1 - p.x * 1.3 + uTime * 1.7);
          float r = (w1 * 0.5 + w2 * 0.3 + w3 * 0.2);
          vec3 n = normalize(vec3(r * 0.18, 1.0, (w2 - w3) * 0.12));
          float edge = smoothstep(uW * 0.5, uW * 0.5 - 0.8, abs(vW.z - uFz));
          vec3 col = mix(uDeep * 0.8, uDeep, edge);
          vec3 v = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          col = mix(col, uSkyMid * 0.9, fres * 0.7);
          float glint = pow(max(dot(reflect(-uSunDir, n), v), 0.0), 60.0);
          col += uSunColor * glint * 1.4 + uLight * smoothstep(0.6, 1.0, r) * 0.25 * shadowAt(vW, vec3(0.0, 1.0, 0.0));
          gl_FragColor = vec4(fog(col, vW), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    wm.name = 'fountain-water'; out.waterMesh = wm;
  }
  mesh.name = 'umd-landmarks';
  out.mesh = mesh;
  out.triangles = mesh.geometry.attributes.position.count / 3;
  return out;
}
