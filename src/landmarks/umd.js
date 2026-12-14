// landmarks/umd.js: UMD's signature places, found by name in the map data and dressed on top of their extruded
// footprints (porticos, a vault, a cupola), plus Testudo on his pedestal in front of McKeldin.
// Everything merges into one geometry with the shared vertex-colour material: 1 draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palette, paint, solidMaterial, U } from '../look.js';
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
  function testudo(x, z, yaw) {
    const y0 = heightAt(x, z), place = g => g.rotateY(yaw).translate(x, y0, z);
    const bronze = '#5d4a30', patina = '#4f5b45', shine = '#e2bf63';
    push(place(new THREE.BoxGeometry(2.6, 0.35, 2.0).translate(0, 0.17, 0)), '#7b7874');
    push(place(new THREE.BoxGeometry(2.2, 1.0, 1.6).translate(0, 0.85, 0)), granite);
    push(place(new THREE.BoxGeometry(2.4, 0.18, 1.8).translate(0, 1.44, 0)), '#9a9792');
    const top = 1.53;
    const shell = new THREE.IcosahedronGeometry(0.75, 1); shell.scale(1.0, 0.42, 1.25);
    push(place(shell.translate(0, top + 0.32, 0.05)), bronze);
    const ridge = new THREE.IcosahedronGeometry(0.55, 0); ridge.scale(0.75, 0.35, 1.0);
    push(place(ridge.translate(0, top + 0.47, 0.05)), patina);
    push(place(new THREE.CylinderGeometry(0.82, 0.86, 0.12, 14).scale(1, 1, 1.25).translate(0, top + 0.18, 0.05)), patina); // plastron rim
    push(place(new THREE.SphereGeometry(0.2, 10, 8).scale(1, 0.85, 1.25).translate(0, top + 0.36, -0.98)), bronze);      // head
    push(place(new THREE.CylinderGeometry(0.13, 0.17, 0.3, 8).rotateX(Math.PI / 2 - 0.3).translate(0, top + 0.3, -0.78)), bronze); // neck
    push(place(new THREE.SphereGeometry(0.07, 8, 6).translate(0, top + 0.36, -1.2)), shine);                             // the nose
    for (const [sx, sz, a] of [[-1, -1, 0.5], [1, -1, -0.5], [-1, 1, -0.4], [1, 1, 0.4]]) {
      const f = new THREE.SphereGeometry(0.22, 8, 6); f.scale(1.3, 0.35, 0.7);
      push(place(f.rotateY(a).translate(sx * 0.68, top + 0.12, sz * 0.7 + 0.05)), bronze);
    }
    push(place(new THREE.ConeGeometry(0.1, 0.35, 6).rotateX(-Math.PI / 2 + 0.2).translate(0, top + 0.2, 1.05)), bronze);  // tail
    out.solids.push({ x, z, r: 1.45 });
    // nose position in world space (the interaction point)
    const nose = new THREE.Vector3(0, top + 0.36, -1.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(new THREE.Vector3(x, y0, z));
    return { x, z, y: y0, yaw, nose: nose.toArray(), top: y0 + top };
  }

  // ---- place it all
  const m = portico(place.mckeldin, place.mallCenter, { cols: 6 });
  if (m) {
    const tx = m.front[0] + m.edge.n[0] * 14, tz = m.front[1] + m.edge.n[1] * 14;
    out.testudo = testudo(tx, tz, Math.atan2(m.edge.n[0], m.edge.n[1]) + Math.PI); // facing away from the library
  }
  portico(place.hjp, place.mallCenter, { cols: 4 });
  cupola(place.admin, 3.2);
  // (the Armory keeps its plain extrusion: its roof shape is unverified)
  if (!out.testudo) { // no McKeldin in the data: Testudo stands near the spawn
    const [x, z] = place.mallCenter || [6, -6];
    out.testudo = testudo(x + 6, z - 6, 0);
  }

  // McKeldin Mall fountain: a long stone runnel of stepped pools with jets, from the sundial at the Mall's centre
  // toward its east end. Position and width come from the OSM "McKeldin Mall fountain" polygon; the length runs on
  // to the east end of the Mall.
  const fArea = data.areas.find(a => a.name && /McKeldin Mall fountain/i.test(a.name));
  const mallArea = data.areas.find(a => a.name && NAMES.mall.test(a.name));
  out.jets = [];
  if (fArea) {
    const f = fArea.rings[0], xs = [], zs = [];
    for (let i = 0; i < f.length; i += 2) { xs.push(f[i]); zs.push(f[i + 1]); }
    const z = (Math.min(...zs) + Math.max(...zs)) / 2, W = Math.max(3.5, Math.max(...zs) - Math.min(...zs));
    const x0 = Math.min(...xs);
    let mallEnd = Math.max(...xs);
    if (mallArea) { const m = mallArea.rings[0]; for (let i = 0; i < m.length; i += 2) mallEnd = Math.max(mallEnd, m[i]); }
    const x1 = Math.max(Math.max(...xs), mallEnd - 28);
    const n = Math.max(1, Math.round((x1 - x0) / 7)), seg = (x1 - x0) / n;
    const stone = '#b9ad9b', water = '#5b8c96';
    for (let k = 0; k < n; k++) {
      const cx = x0 + seg * (k + 0.5), y = Math.min(heightAt(cx - seg / 2, z), heightAt(cx + seg / 2, z), heightAt(cx, z));
      push(new THREE.BoxGeometry(seg + 0.02, 0.7, 0.45).translate(cx, y + 0.1, z - W / 2), stone);   // curbs
      push(new THREE.BoxGeometry(seg + 0.02, 0.7, 0.45).translate(cx, y + 0.1, z + W / 2), stone);
      push(new THREE.BoxGeometry(seg, 0.08, W - 0.4).translate(cx, y + 0.28, z), water);             // water surface
      push(new THREE.BoxGeometry(0.35, 0.55, W - 0.4).translate(cx + seg / 2, y + 0.05, z), stone);  // weir between pools
      for (let j = 0; j < 2; j++) out.jets.push([cx - seg / 4 + j * seg / 2, y + 0.32, z]);
      for (let j = 0; j < 3; j++) out.solids.push({ x: cx - seg / 3 + j * seg / 3, z, r: W / 2 + 0.2 });
    }
    // end caps
    for (const ex of [x0, x1]) { const y = heightAt(ex, z); push(new THREE.BoxGeometry(0.45, 0.7, W + 0.45).translate(ex, y + 0.1, z), stone); }
    // the sundial, at the west head of the fountain
    const sx = x0 - 6, sy = heightAt(sx, z);
    push(new THREE.CylinderGeometry(3.0, 3.1, 0.25, 24).translate(sx, sy + 0.05, z), '#a99d8b');
    push(new THREE.CylinderGeometry(2.2, 2.3, 0.25, 24).translate(sx, sy + 0.3, z), stone);
    push(new THREE.CylinderGeometry(0.45, 0.55, 1.0, 12).translate(sx, sy + 0.9, z), stone);
    push(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 24).translate(sx, sy + 1.44, z), '#6b5a3a');
    const g = new THREE.Shape(); g.moveTo(-0.55, 0); g.lineTo(0.5, 0); g.lineTo(-0.55, 0.55); g.closePath();
    push(new THREE.ExtrudeGeometry(g, { depth: 0.04, bevelEnabled: false }).translate(0, 0, -0.02).rotateY(Math.PI / 2).translate(sx, sy + 1.48, z), '#5d4a30');
    out.solids.push({ x: sx, z, r: 1.0 });
    out.sundial = [sx, z];
  }

  // benches facing Testudo, lamp posts round him
  const T = out.testudo;
  for (let k = 0; k < 4; k++) {
    const a = T.yaw + Math.PI / 4 + k * Math.PI / 2, bx = T.x + Math.sin(a) * 6.5, bz = T.z + Math.cos(a) * 6.5, by = heightAt(bx, bz);
    const rot = g => g.rotateY(a).translate(bx, by, bz);
    push(rot(new THREE.BoxGeometry(1.8, 0.08, 0.5).translate(0, 0.45, 0)), '#6b4a32');
    push(rot(new THREE.BoxGeometry(1.8, 0.45, 0.07).translate(0, 0.72, 0.24)), '#6b4a32');
    for (const sx of [-0.8, 0.8]) push(rot(new THREE.BoxGeometry(0.07, 0.45, 0.5).translate(sx, 0.22, 0)), '#2b2b2b');
    const lx = T.x + Math.sin(a + Math.PI / 4) * 8.5, lz = T.z + Math.cos(a + Math.PI / 4) * 8.5, ly = heightAt(lx, lz);
    push(new THREE.CylinderGeometry(0.06, 0.09, 3.6, 6).translate(lx, ly + 1.8, lz), '#22252a');
    push(new THREE.CylinderGeometry(0.18, 0.12, 0.45, 6).translate(lx, ly + 3.8, lz), '#f3dfae');
    push(new THREE.ConeGeometry(0.28, 0.25, 6).translate(lx, ly + 4.12, lz), '#22252a');
  }

  const mesh = new THREE.Mesh(mergeGeometries(P), solidMaterial());
  // fountain jets: thin bright plumes that bob, drawn additively (no shadow)
  if (out.jets.length) {
    const jg = mergeGeometries(out.jets.map(([x, y, z], i) => {
      const c = new THREE.ConeGeometry(0.06, 1.0, 6, 1, true).translate(x, y + 0.5, z);
      c.setAttribute('aPh', new THREE.Float32BufferAttribute(new Array(c.attributes.position.count).fill(i * 1.7), 1));
      return c;
    }));
    const jm = new THREE.Mesh(jg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime },
      vertexShader: `attribute float aPh; uniform float uTime; varying float vH;
        void main(){ vec3 p = position; float base = p.y; vH = uv.y; p.y += (uv.y) * 0.25 * sin(uTime * 3.0 + aPh);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying float vH; void main(){ gl_FragColor = vec4(vec3(0.30, 0.33, 0.35) * (1.0 - vH * 0.8), 1.0); }`,
    }));
    jm.layers.set(1); out.jetMesh = jm;
  }
  mesh.name = 'umd-landmarks';
  out.mesh = mesh;
  out.triangles = mesh.geometry.attributes.position.count / 3;
  return out;
}
