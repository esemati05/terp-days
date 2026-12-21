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
  jimenez: /Jimenez/i,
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
function mergeCollinear(r, tol = 0.35) {
  let out = r.slice(), changed = true;
  while (changed && out.length > 4) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      if (Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1))) < tol) { out.splice(i, 1); changed = true; break; }
    }
  }
  return out;
}
export function facingEdge(rec, target, minLen = 10) {
  const o = mergeCollinear(rec.rings[0]), c = centre(rec); let best = null;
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

const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
// Features per building, from Google Earth 3D views (Dec 2026). Only what was clearly visible is listed.
const SPECS = [
  { name: /Thomas V\. Miller|Administration Building/i, porticos: [{ dir: 'W', f: 0.5, cols: 6, w: 15 }] },
  { name: /Symons Hall/i, dormers: 'all', porticos: [{ dir: 'S', f: 0.5, cols: 4, w: 7, h: 8 }] },
  { name: /Marie Mount Hall/i, dormers: 'all' },
  { name: /Stamp Student Union/i, dormers: 'S', porticos: [{ dir: 'S', f: 0.45, cols: 4, w: 8, h: 8 }] },
  { name: /Microbiology Building/i, cupola: 2.2 },
];

// The stretch of a facade facing compass direction `dir`, at fraction f along it, `w` metres wide.
function facadeEdge(rec, dir, f, w) {
  const d = DIRS[dir], r = mergeCollinear(rec.rings[0]), along = d[0] === 0 ? 0 : 1;   // N/S fronts run along x, E/W along z
  let lo = Infinity, hi = -Infinity; for (const p of r) { lo = Math.min(lo, p[along]); hi = Math.max(hi, p[along]); }
  const want = lo + (hi - lo) * f; let best = null;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < Math.min(6, w)) continue;
    const n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; if (n[0] * d[0] + n[1] * d[1] < 0.85) continue;
    const a0 = Math.min(a[along], b[along]), a1 = Math.max(a[along], b[along]);
    const cover = want >= a0 - 1 && want <= a1 + 1, out = ((a[0] + b[0]) / 2) * d[0] + ((a[1] + b[1]) / 2) * d[1];
    const score = (cover ? 1000 : -Math.min(Math.abs(want - a0), Math.abs(want - a1))) + out * 0.5;
    if (!best || score > best.score) best = { a, b, L, n, score, a0, a1 };
  }
  if (!best) return null;
  const c = Math.min(Math.max(want, best.a0 + w / 2), best.a1 - w / 2), k = (c - best.a[along]) / ((best.b[along] - best.a[along]) || 1);
  const m = [best.a[0] + (best.b[0] - best.a[0]) * k, best.a[1] + (best.b[1] - best.a[1]) * k];
  const ux = (best.b[0] - best.a[0]) / best.L, uz = (best.b[1] - best.a[1]) / best.L;
  return { a: [m[0] - ux * w / 2, m[1] - uz * w / 2], b: [m[0] + ux * w / 2, m[1] + uz * w / 2], L: w, n: best.n, m };
}

export function buildUMD({ data, records, heightAt }) {
  const P = [], place = findPlaces(data, records), out = { place, testudo: null, solids: [] };
  const push = (geo, col) => P.push(paint(geo.index ? geo.toNonIndexed() : geo, col));
  const white = '#f1ebdf', granite = '#8d8a86', step = '#cfc6b8';
  // a hip roof over an axis-aligned rectangle, ridge along its long side (both windings, so it shows from any side)
  function hipRoof(x0, x1, z0, z1, y, r, col) {
    const alongZ = z1 - z0 >= x1 - x0, w = (alongZ ? x1 - x0 : z1 - z0) / 2, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2;
    const R0 = alongZ ? [xm, y + r, z0 + w] : [x0 + w, y + r, zm], R1 = alongZ ? [xm, y + r, z1 - w] : [x1 - w, y + r, zm];
    const A = [x0, y, z0], B = [x1, y, z0], C = [x1, y, z1], D = [x0, y, z1];
    const tris = alongZ ? [[A, D, R1], [A, R1, R0], [B, R0, R1], [B, R1, C], [A, R0, B], [D, C, R1]] : [[A, R0, B], [B, R0, R1], [D, R1, R0], [D, C, R1], [A, D, R0], [B, R1, C]];
    const pts = []; for (const [p, q, t] of tris) pts.push(...p, ...q, ...t, ...t, ...q, ...p);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); push(g, col);
  }

  // A white Georgian portico: steps, columns, entablature and pediment, standing proud of the wall.
  function portico(rec, target, { cols = 6, height = null, width = null, edge = null } = {}) {
    if (!rec) return null;
    const e = edge || facingEdge(rec, target, 14); if (!e) return null;
    const H = height || Math.min((rec.eave ?? rec.h) * 0.8, 11), W = width || Math.min(e.L * 0.85, cols * 3.2), D = 4.2, y0 = rec.base;
    const ux = (e.b[0] - e.a[0]) / e.L, uz = (e.b[1] - e.a[1]) / e.L, ang = Math.atan2(uz, -ux); // local +z faces out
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
    const [cx, cz] = centre(rec), y = rec.base + (rec.wings ? Math.max(...rec.wings.map(w => w[6] + w[7])) : rec.h) - 0.2;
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

  // Lettering (an inscription in a frieze, on Testudo's pedestal): a small unlit plane with canvas text.
  const texts = [];
  function lettering(text, w, h, x, y, z, yaw, color = '#3a3530') {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.max(32, Math.round(1024 * h / w));
    const g = c.getContext('2d'); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${Math.round(c.height * 0.72)}px Georgia, 'Times New Roman', serif`;
    const spaced = text.split('').join(String.fromCharCode(8202));
    g.fillText(spaced, c.width / 2, c.height * 0.55, c.width * 0.96);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: '#c9c0b0' }));
    m.position.set(x, y, z); m.rotation.y = yaw; m.renderOrder = 2; texts.push(m);
  }

  // A Georgian entrance portico, from the photos of McKeldin and Jimenez: a rusticated cream stone ground storey
  // with arched doorways (dark double doors in each), tall white columns standing on it with a balcony railing
  // between them, an entablature carrying an inscription, and a pediment (McKeldin's has a round window).
  function grandPortico(rec, e, o) {
    const { cols, W, D, baseH, colTop, ped, arches = 3, text, oculus = false, backCols = true, archR = 1.1, dentils = false, lanterns = false, centreDoor = false } = o;
    const ux = (e.b[0] - e.a[0]) / e.L, uz = (e.b[1] - e.a[1]) / e.L, ang = Math.atan2(uz, -ux), y0 = rec.base; // local +z faces out
    const stone = '#ddd3bf', stone2 = '#d2c7b1', white = '#f2ece0', dark = '#252321', doorC = '#3b3631';
    const place = g => g.rotateY(ang).translate(e.m[0] + e.n[0] * (D / 2), y0, e.m[1] + e.n[1] * (D / 2));
    const courses = Math.max(4, Math.round(baseH / 0.62));
    for (let k = 0; k < courses; k++) push(place(new THREE.BoxGeometry(W + 0.8, baseH / courses - 0.03, D + 0.1).translate(0, k * baseH / courses + baseH / courses / 2, 0)), k % 2 ? stone : stone2);
    const gap = W / (arches + 1);
    for (let a = 0; a < arches; a++) {
      const sx = -W / 2 + gap * (a + 1), h = Math.min(baseH * 0.48, 2.6), r = archR;
      const sh = new THREE.Shape(); sh.moveTo(-r, 0); sh.lineTo(-r, h); sh.absarc(0, h, r, Math.PI, 0, true); sh.lineTo(r, 0); sh.closePath();
      push(place(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 10 }).translate(sx, 0.02, D / 2 + 0.06)), dark);
      for (const d of [-1, 1]) push(place(new THREE.BoxGeometry(r * 0.9, h * 0.95, 0.06).translate(sx + d * r * 0.47, h * 0.48, D / 2 + 0.1)), doorC); // double doors
      push(place(new THREE.BoxGeometry(0.06, h * 0.95, 0.08).translate(sx, h * 0.48, D / 2 + 0.12)), '#1a1816');
      push(place(new THREE.BoxGeometry(0.42, 0.5, 0.14).translate(sx, h + r + 0.12, D / 2 + 0.1)), white);              // keystone
      const surround = new THREE.Shape(); surround.moveTo(-r - 0.25, 0); surround.lineTo(-r - 0.25, h); surround.absarc(0, h, r + 0.25, Math.PI, 0, true); surround.lineTo(r + 0.25, 0); surround.lineTo(r, 0); surround.lineTo(r, h); surround.absarc(0, h, r, 0, Math.PI, false); surround.lineTo(-r, 0); surround.closePath();
      push(place(new THREE.ExtrudeGeometry(surround, { depth: 0.06, bevelEnabled: false, curveSegments: 10 }).translate(sx, 0.02, D / 2 + 0.07)), white);
    }
    push(place(new THREE.BoxGeometry(W + 1.2, 0.3, D + 0.5).translate(0, baseH + 0.15, 0.1)), white);                  // balcony floor
    const colH = colTop - baseH - 0.6, xs = Array.from({ length: cols }, (_, k) => -W / 2 + 0.75 + k * (W - 1.5) / (cols - 1));
    const colAt = (x, z) => {
      push(place(new THREE.CylinderGeometry(0.4, 0.47, colH, 14).translate(x, baseH + 0.3 + colH / 2, z)), white);
      push(place(new THREE.CylinderGeometry(0.62, 0.42, 0.7, 10).translate(x, colTop - 0.35, z)), white);               // capital
      push(place(new THREE.BoxGeometry(1.05, 0.22, 1.05).translate(x, colTop, z)), white);
      push(place(new THREE.BoxGeometry(1.0, 0.3, 1.0).translate(x, baseH + 0.45, z)), white);                            // base
    };
    for (const x of xs) colAt(x, D / 2 - 0.6);
    if (backCols) for (const x of [xs[0], xs[xs.length - 1]]) colAt(x, -D / 2 + 0.9);
    // balcony railing, and the white door surround with a broken pediment on the wall behind the columns
    push(place(new THREE.BoxGeometry(W - 1.2, 0.05, 0.05).translate(0, baseH + 1.25, D / 2 - 1.2)), '#1b1b1b');
    for (let k = 0; k < 14; k++) push(place(new THREE.BoxGeometry(0.03, 0.95, 0.03).translate(-W / 2 + 0.9 + k * (W - 1.8) / 13, baseH + 0.78, D / 2 - 1.2)), '#1b1b1b');
    push(place(new THREE.BoxGeometry(2.0, 3.4, 0.12).translate(0, baseH + 2.0, -D / 2 + 0.06)), white);
    push(place(new THREE.BoxGeometry(1.4, 2.7, 0.06).translate(0, baseH + 1.65, -D / 2 + 0.14)), '#4a4540');
    for (const d of [-1, 1]) push(place(new THREE.BoxGeometry(1.1, 0.25, 0.2).rotateZ(d * 0.45).translate(d * 0.55, baseH + 3.95, -D / 2 + 0.12)), white);
    // entablature (the band with the inscription), cornice, pediment
    push(place(new THREE.BoxGeometry(W + 1.0, 1.25, D + 0.4).translate(0, colTop + 0.62, 0.0)), white);
    push(place(new THREE.BoxGeometry(W + 1.5, 0.3, D + 0.8).translate(0, colTop + 1.4, 0.15)), white);
    if (text) { const [px, pz] = [e.m[0] + e.n[0] * (D + 0.23), e.m[1] + e.n[1] * (D + 0.23)]; lettering(text, Math.min(W * 0.62, 9.5), 0.55, px, y0 + colTop + 0.62, pz, Math.atan2(e.n[0], e.n[1])); }
    const tri = new THREE.Shape(); tri.moveTo(-W / 2 - 0.6, 0); tri.lineTo(W / 2 + 0.6, 0); tri.lineTo(0, ped); tri.closePath();
    push(place(new THREE.ExtrudeGeometry(tri, { depth: D + 0.6, bevelEnabled: false }).translate(0, colTop + 1.55, -D / 2 - 0.15)), white);
    const rake = new THREE.Shape(); rake.moveTo(-W / 2 - 0.9, -0.1); rake.lineTo(W / 2 + 0.9, -0.1); rake.lineTo(0, ped + 0.35); rake.closePath();
    push(place(new THREE.ExtrudeGeometry(rake, { depth: 0.3, bevelEnabled: false }).translate(0, colTop + 1.55, D / 2 + 0.2)), '#e9e2d4');
    const roofT = new THREE.Shape(); roofT.moveTo(-W / 2 - 0.9, 0); roofT.lineTo(W / 2 + 0.9, 0); roofT.lineTo(0, ped + 0.45); roofT.closePath();
    push(place(new THREE.ExtrudeGeometry(roofT, { depth: D + 0.9, bevelEnabled: false }).translate(0, colTop + 1.62, -D / 2 - 0.3).scale(1, 1, 1)), '#4a4744');
    if (dentils) {   // a row of small blocks under the cornice and up both rakes of the pediment
      const n = Math.round((W + 1.2) / 0.32);
      for (let k = 0; k <= n; k++) push(place(new THREE.BoxGeometry(0.14, 0.2, 0.16).translate(-W / 2 - 0.6 + k * (W + 1.2) / n, colTop + 1.17, D / 2 + 0.47)), white);
      const rl = Math.hypot(W / 2 + 0.6, ped), ra = Math.atan2(ped, W / 2 + 0.6), m = Math.round(rl / 0.34);
      for (const sd of [-1, 1]) for (let k = 1; k < m; k++) { const f = k / m, x = sd * (W / 2 + 0.6) * (1 - f), y = colTop + 1.55 + ped * f - 0.22;
        push(place(new THREE.BoxGeometry(0.14, 0.18, 0.16).rotateZ(-sd * ra).translate(x, y, D / 2 + 0.35)), white); }
    }
    if (centreDoor && arches === 3) {   // the middle arch is the entrance: a white door with a transom, lit by a hanging lantern
      push(place(new THREE.BoxGeometry(1.2, 2.25, 0.08).translate(0, 1.12, D / 2 + 0.13)), '#e9e4da');
      push(place(new THREE.BoxGeometry(0.5, 0.55, 0.04).translate(0, 1.35, D / 2 + 0.18)), '#3a4650');
    }
    if (lanterns) {   // black carriage lanterns on the stone between the arches, one hanging in the centre arch
      for (const x of [-W / 2 + gap * 1.5, -W / 2 + gap * 2.5]) {
        push(place(new THREE.BoxGeometry(0.06, 0.06, 0.3).translate(x, baseH * 0.78, D / 2 + 0.2)), '#151515');
        push(place(new THREE.CylinderGeometry(0.17, 0.12, 0.42, 6).translate(x, baseH * 0.72, D / 2 + 0.36)), '#1b1b1b');
        push(place(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 6).translate(x, baseH * 0.72, D / 2 + 0.36)), '#f3dfae');
        push(place(new THREE.ConeGeometry(0.2, 0.14, 6).translate(x, baseH * 0.72 + 0.27, D / 2 + 0.36)), '#151515');
      }
      push(place(new THREE.CylinderGeometry(0.15, 0.1, 0.36, 6).translate(0, Math.min(baseH * 0.48, 2.6) + 0.6, D / 2 - 0.4)), '#1b1b1b');
      push(place(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 6).translate(0, Math.min(baseH * 0.48, 2.6) + 0.6, D / 2 - 0.4)), '#f3dfae');
    }
    if (oculus) {
      push(place(new THREE.TorusGeometry(0.62, 0.1, 6, 20).translate(0, colTop + 1.55 + ped * 0.42, D / 2 + 0.52)), white);
      push(place(new THREE.CircleGeometry(0.6, 20).translate(0, colTop + 1.55 + ped * 0.42, D / 2 + 0.5)), '#2f3a40');
    }
    return { ang, place };
  }

  // McKeldin's terrace, laid out from the UMD Facilities site plan (17.2 px/m) and dressed from the photo:
  //   upper level (door level): concrete, a brick plaza 8.1 m wide running out from the doors with Testudo in it,
  //     and a brick planting square either side, each with a clipped evergreen;
  //   a centre stair 11.6 m wide down to the middle landing, with brick cheek walls, flanked by L-shaped beds of
  //     rounded boxwood;
  //   the middle landing in three brick bays, a low brick wall with stone piers across the centre bay, and steps
  //     down to the lawn in the two outer bays; brick side walls. Its walkable surface is in mallplan.surface().
  function mckeldinTerrace(T) {
    const { at, ux, uz, y: doorY, D, zones: Z } = T, ang = Math.atan2(-uz, ux), brick = '#9a4a36', brickP = '#a4563f', cap = '#d9cfbc', stepC = '#d6ccb9', conc = '#d4cab7';
    const { midY, lawnY, half } = Z, U = t => D + t;  // U: zone distance (from the portico front) -> distance from the facade
    const box = (w, h, d, s, t, top, col) => { const [px, pz] = at(s, t); push(new THREE.BoxGeometry(w, h, d).rotateY(ang).translate(px, top - h / 2, pz), col); };
    const deep = top => top - lawnY + 2.5;  // blocks run down into the ground
    const slab = (s0, s1, t0, t1, top, col) => box(s1 - s0, deep(top), t1 - t0, (s0 + s1) / 2, (t0 + t1) / 2, top, col);
    const inset = (s0, s1, t0, t1, top, col) => box(s1 - s0, 0.04, t1 - t0, (s0 + s1) / 2, (t0 + t1) / 2, top + 0.02, col);
    // upper level
    slab(-half, half, 0, U(Z.up), doorY, conc);
    inset(-4.05, 4.05, 0.6, 14.5, doorY, brickP);                                       // the brick plaza from the doors
    for (const sd of [-1, 1]) {
      inset(sd > 0 ? 6.1 : -13.45, sd > 0 ? 13.45 : -6.1, 5.2, 9.6, doorY, brickP);       // planting squares
      const [ex, ez] = at(sd * 11.2, 7.4);                                               // a clipped evergreen in each (holly-like ball)
      push(new THREE.CylinderGeometry(0.12, 0.16, 1.0, 6).translate(ex, doorY + 0.5, ez), '#5a4636');
      push(new THREE.IcosahedronGeometry(1.35, 1).scale(1, 1.2, 1).translate(ex, doorY + 2.1, ez), '#34502c');
      push(new THREE.IcosahedronGeometry(0.95, 1).translate(ex + 0.2, doorY + 3.2, ez - 0.1), '#3b5833');
      push(new THREE.CylinderGeometry(1.6, 1.6, 0.12, 14).translate(ex, doorY + 0.06, ez), '#5b4532');  // mulch ring
    }
    // centre stair, cheek walls
    const n1 = Math.max(6, Math.round((doorY - midY) / 0.16));
    for (let k = 0; k < n1; k++) { const t = U(Z.up) + (k + 0.5) * (Z.st - Z.up) / n1, top = doorY - (k + 1) * (doorY - midY) / (n1 + 0.0001);
      box(Z.stairHalf * 2, deep(top), (Z.st - Z.up) / n1 + 0.02, 0, t, top, stepC); }
    for (const sd of [-1, 1]) { box(0.6, deep(doorY + 0.5), Z.st - Z.up + 0.4, sd * (Z.stairHalf + 0.3), U((Z.up + Z.st) / 2), doorY + 0.5, brick);
      box(0.76, 0.14, Z.st - Z.up + 0.6, sd * (Z.stairHalf + 0.3), U((Z.up + Z.st) / 2), doorY + 0.57, cap); }
    // hedge beds beside the stair (a step down from the upper level), with L-shaped masses of rounded boxwood
    const bedY = doorY - (doorY - midY) * 0.5;
    for (const sd of [-1, 1]) slab(sd > 0 ? Z.stairHalf + 0.6 : -half, sd > 0 ? half : -Z.stairHalf - 0.6, U(Z.up), U(Z.st), bedY, '#5d4a37');
    const boxwood = (s, t, top) => { const [hx, hz] = at(s, t), r0 = 0.75 + ((s * 7.3 + t * 3.1) % 1 + 1) % 1 * 0.3;
      push(new THREE.IcosahedronGeometry(r0, 1).scale(1, 0.85, 1).translate(hx, top + r0 * 0.7, hz), ((Math.round(s + t) % 2) ? '#5a7a3a' : '#668645')); };
    for (const sd of [-1, 1]) {
      // the L: a leg along the building side of the beds (s 6-13) and a leg out along the terrace edge (s 10-14)
      for (let s2 = 6.6; s2 <= 13.2; s2 += 1.1) for (let t2 = 10.8; t2 <= 14.4; t2 += 1.1) boxwood(sd * s2, t2, t2 < U(Z.up) ? doorY : bedY);
      for (let s2 = 10.2; s2 <= 14.4; s2 += 1.1) for (let t2 = 15.5; t2 <= 19.6; t2 += 1.1) boxwood(sd * s2, t2, bedY);
    }
    // middle landing, three brick bays split by piers
    slab(-half, half, U(Z.st), U(Z.mid), midY, conc);
    inset(-5.9, 5.9, U(Z.st) + 0.2, U(Z.mid) - 0.2, midY, brickP);
    for (const sd of [-1, 1]) inset(sd > 0 ? 7.4 : -14.8, sd > 0 ? 14.8 : -7.4, U(Z.st) + 0.2, U(Z.mid) - 0.2, midY, brickP);
    // the low wall across the centre bay, stone piers at the bay corners
    box(Z.wallHalf * 2, deep(midY + 0.75), 0.6, 0, U(Z.mid) + 0.3, midY + 0.75, brick);
    box(Z.wallHalf * 2 + 0.2, 0.14, 0.76, 0, U(Z.mid) + 0.3, midY + 0.82, cap);
    for (const s of [-Z.wallHalf - 0.4, Z.wallHalf + 0.4]) for (const t of [U(Z.st) + 0.3, U(Z.mid) + 0.3]) { box(0.9, deep(midY + 1.05), 0.9, s, t, midY + 1.05, brick); box(1.06, 0.16, 1.06, s, t, midY + 1.13, cap); }
    // steps to the lawn in the outer bays, brick side walls
    const n2 = Math.max(4, Math.round((midY - lawnY) / 0.16));
    for (const sd of [-1, 1]) for (let k = 0; k < n2; k++) { const t = U(Z.mid) + (k + 0.5) * (Z.end - Z.mid) / n2, top = midY - (k + 1) * (midY - lawnY) / n2;
      box(half - Z.wallHalf - 0.8, deep(top), (Z.end - Z.mid) / n2 + 0.02, sd * (Z.wallHalf + 0.8 + (half - Z.wallHalf - 0.8) / 2), t, top, stepC); }
    for (const sd of [-1, 1]) { box(0.6, deep(midY + 0.6), Z.end - Z.up + 0.4, sd * (half + 0.3), U((Z.up + Z.end) / 2), midY + 0.6, brick);
      box(0.76, 0.14, Z.end - Z.up + 0.6, sd * (half + 0.3), U((Z.up + Z.end) / 2), midY + 0.67, cap); }
    // benches on the middle landing, lamps at the head of the stair
    for (const s of [-10.5, 10.5]) { const [bx, bz] = at(s, U(Z.st) + 1.0); bench(bx, bz, ang + Math.PI, midY); }
    for (const sd of [-1, 1]) { const [lx, lz] = at(sd * (Z.stairHalf + 0.3), U(Z.up) - 0.6); lamp(lx, lz, doorY); }
  }

  // Jimenez Hall's front (photo): four columns on an arched stone base, its name in the frieze, dormers on the
  // slate roof, and a broad stair with black railings down to the walk.
  function jimenez(rec, target) {
    if (!rec) return;
    const e = facingEdge(rec, target, 9); if (!e) return;
    const W = Math.min(e.L * 0.95, 12), fh = (rec.eave - 1.5) / 3;
    grandPortico(rec, e, { cols: 4, W, D: 3.0, baseH: fh, colTop: rec.eave - 1.9, ped: Math.min(3.6, W * 0.26), arches: 3, text: 'JUAN RAMÓN JIMÉNEZ HALL', backCols: true, archR: 0.95 });
    const ux = (e.b[0] - e.a[0]) / e.L, uz = (e.b[1] - e.a[1]) / e.L, ang = Math.atan2(-uz, ux);
    const at = (s, t) => [e.m[0] + ux * s + e.n[0] * t, e.m[1] + uz * s + e.n[1] * t];
    const y0 = rec.base, ground = heightAt(...at(0, 9)), drop = Math.max(0.6, y0 - ground), n = Math.max(4, Math.round(drop / 0.17));
    for (let k = 0; k < n; k++) { const [px, pz] = at(0, 3.2 + (k + 0.5) * 5 / n), top = y0 - (k + 1) * drop / (n + 1), h = top - ground + 1.5;
      push(new THREE.BoxGeometry(W * 0.85, h, 5 / n + 0.02).rotateY(ang).translate(px, top - h / 2, pz), '#d6ccb9'); }
    for (const s of [-W * 0.18, W * 0.18, -W * 0.43, W * 0.43]) for (let k = 0; k < 2; k++) {   // black railings
      const [p0x, p0z] = at(s, 3.2), [p1x, p1z] = at(s, 8.2), L = Math.hypot(p1x - p0x, p1z - p0z);
      const g = new THREE.BoxGeometry(0.05, 0.05, L); g.rotateX(Math.atan2(drop, L)); push(g.rotateY(ang + Math.PI).translate((p0x + p1x) / 2, y0 - drop / 2 + 0.95 - k * 0.45, (p0z + p1z) / 2), '#141414'); }
    dormers(rec, e.n, { skip: [e.m, W * 0.7] });
  }

  // ---------------------------------------------------------------- Chincoteague Hall (photo of its north front)
  // Three storeys of brick under a slate hip roof with dormers (two west of the portico, three east). The portico:
  // a rusticated stone ground storey with three arches (the middle one the entrance, lanterns between them), four
  // tall columns with a balcony railing between them, CHINCOTEAGUE HALL in the frieze, a pediment with dentils. A
  // short upper flight of steps to a landing, then a wide lower flight, both with black railings.
  function chincoteague(rec) {
    if (!rec) return;
    const [cx, cz] = centre(rec), e = facingEdge(rec, [cx, cz - 100], 9); if (!e) return;
    const W = 12.0, D = 3.0, baseH = 4.0, colTop = rec.eave - 1.75;
    grandPortico(rec, e, { cols: 4, W, D, baseH, colTop, ped: 3.7, arches: 3, text: 'CHINCOTEAGUE HALL', backCols: true, archR: 0.9, dentils: true, lanterns: true, centreDoor: true });
    const ux = (e.b[0] - e.a[0]) / e.L, uz = (e.b[1] - e.a[1]) / e.L, ang = Math.atan2(-uz, ux);
    const at = (s, t) => [e.m[0] + ux * s + e.n[0] * t, e.m[1] + uz * s + e.n[1] * t];
    const y0 = rec.base, ground = heightAt(...at(0, 13)), drop = Math.max(0.9, y0 - ground);
    const flight = (s0, w, t0, t1, ya, yb, rails) => {
      const n = Math.max(3, Math.round((ya - yb) / 0.165));
      for (let k = 0; k < n; k++) { const [px, pz] = at(s0, t0 + (k + 0.5) * (t1 - t0) / n), top = ya - (k + 1) * (ya - yb) / n, h = top - ground + 1.2;
        push(new THREE.BoxGeometry(w, h, (t1 - t0) / n + 0.02).rotateY(ang).translate(px, top - h / 2, pz), '#d0c8ba'); }
      for (const rs of rails) for (let k = 0; k < 2; k++) {
        const [p0x, p0z] = at(s0 + rs, t0), [p1x, p1z] = at(s0 + rs, t1), L = Math.hypot(p1x - p0x, p1z - p0z);
        const g = new THREE.BoxGeometry(0.05, 0.05, L); g.rotateX(Math.atan2(ya - yb, L));
        push(g.rotateY(ang + Math.PI).translate((p0x + p1x) / 2, (ya + yb) / 2 + 0.95 - k * 0.45, (p0z + p1z) / 2), '#141414');
        for (const f of [0.05, 0.5, 0.95]) { const [bx, bz] = at(s0 + rs, t0 + (t1 - t0) * f); push(new THREE.BoxGeometry(0.04, 1.0, 0.04).translate(bx, ya - (ya - yb) * f + 0.5, bz), '#141414'); }
      }
    };
    const land = y0 - drop * 0.35;
    flight(0, W * 0.78, D + 0.6, D + 3.0, y0, land, [-W * 0.39, W * 0.39]);                     // upper flight
    { const [px, pz] = at(0, D + 3.8), h = land - ground + 1.2; push(new THREE.BoxGeometry(W * 1.15, h, 1.6).rotateY(ang).translate(px, land - h / 2, pz), '#d0c8ba'); } // landing
    flight(-0.8, W * 1.1, D + 4.6, D + 9.0, land, ground, [-W * 0.2, W * 0.2]);                   // lower, wider flight (railings in pairs)
    dormers(rec, e.n, { skip: [e.m, W * 0.62], spacing: 5.4 });
    // the white cornice with dentils along the whole front, the chimney at the west end of the roof
    for (let k = 0; k < Math.round(e.L / 0.34); k++) { const [px, pz] = at(-e.L / 2 + k * 0.34, 0.12); if (Math.abs(-e.L / 2 + k * 0.34) < W / 2 + 0.8) continue;
      push(new THREE.BoxGeometry(0.13, 0.18, 0.16).rotateY(ang).translate(px, y0 + rec.eave - 0.35, pz), white); }
    { const [px, pz] = at(-e.L / 2 + 0.3, -e.L * 0 + 0.0); push(new THREE.BoxGeometry(e.L + 0.4, 0.42, 0.5).rotateY(ang).translate(px + ux * (e.L / 2 - 0.3), y0 + rec.eave - 0.05, pz + uz * (e.L / 2 - 0.3)), white); }
    { const [px, pz] = at(-e.L / 2 + 5.5, -4.5); push(new THREE.BoxGeometry(2.6, 2.2, 1.1).rotateY(ang).translate(px, y0 + rec.eave + 2.2, pz), '#4b4744'); }
  }

  // ---------------------------------------------------------------- H.J. Patterson Hall (photo of its east front)
  // A taller central block (three storeys over a stone base, hipped slate roof with a flat top) between lower hipped
  // wings. Its centre: six two-storey Ionic columns carrying a flat entablature lettered H. J. PATTERSON HALL, a
  // white round-arched doorway with a broken pediment, broad steps. On the roof: four round-arched dormers, two tall
  // chimneys, and the cupola (LiDAR: its top 9 m above the ridge) on a balustraded deck. Louvred arched dormers on
  // the wings. White cornices and a stone water table.
  function hjp(rec) {
    if (!rec) return;
    const y0 = rec.base, xf = -55.3, zc = -10.3, W = 14.6, D = 2.7;   // the east face and the portico's centre (footprint)
    const P = (x, y, z) => [x, y0 + y, z];
    const bx = (w, h, d, x, y, z, col) => push(new THREE.BoxGeometry(w, h, d).translate(...P(x, y, z)), col);
    const ground = heightAt(xf + 9, zc), podium = Math.max(0.9, y0 + 0.9 - ground) + ground - y0;   // podium top relative to base
    // steps and podium
    const n = Math.max(4, Math.round((podium - (ground - y0)) / 0.17));
    for (let k = 0; k < n; k++) { const top = podium - k * (podium - (ground - y0)) / n, x = xf + D + 0.3 + k * 0.36; bx(0.38, top - (ground - y0) + 1, W + 2.4, x, top - (top - (ground - y0) + 1) / 2, zc, '#d6cfc2'); }
    bx(D + 0.4, podium - (ground - y0) + 1, W + 1.2, xf + D / 2, podium - (podium - (ground - y0) + 1) / 2, zc, '#d6cfc2');
    // six Ionic columns: shaft, base, a capital with its two scrolls
    const colH = 8.1, top = podium + colH;
    for (let k = 0; k < 6; k++) { const z = zc - W / 2 + 0.75 + k * (W - 1.5) / 5, x = xf + D - 0.55;
      push(new THREE.CylinderGeometry(0.38, 0.45, colH - 0.6, 16).translate(...P(x, podium + 0.3 + (colH - 0.6) / 2, z)), white);
      bx(1.0, 0.3, 1.0, x, podium + 0.15, z, white);
      bx(0.95, 0.18, 1.05, x, top - 0.2, z, white);
      for (const s of [-1, 1]) push(new THREE.CylinderGeometry(0.16, 0.16, 0.95, 10).rotateX(Math.PI / 2).translate(...P(x + 0.3, top - 0.32, z + s * 0.45)).rotateX(0), white);
    }
    for (const z of [zc - W / 2 + 0.6, zc + W / 2 - 0.6]) bx(0.7, colH, 0.7, xf + 0.4, podium + colH / 2, z, white);   // pilasters on the wall behind
    // flat entablature: architrave, frieze with the name, cornice
    bx(D + 0.3, 0.7, W + 0.6, xf + D / 2, top + 0.35, zc, white);
    bx(D + 0.3, 0.9, W + 0.6, xf + D / 2, top + 1.15, zc, white);
    bx(D + 0.9, 0.28, W + 1.2, xf + D / 2 + 0.1, top + 1.74, zc, white);
    lettering('H. J. PATTERSON HALL', 7.2, 0.5, xf + D + 0.17, y0 + top + 1.12, zc, Math.PI / 2);
    // the doorway: a white surround with a round arch and a broken pediment, double doors
    bx(0.3, 4.4, 3.0, xf + 0.15, podium + 2.2, zc, white);
    bx(0.12, 2.6, 1.7, xf + 0.32, podium + 1.3, zc, '#efeae0');
    push(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2).translate(...P(xf + 0.32, podium + 2.6, zc)), '#3a4650');
    for (const s of [-1, 1]) bx(0.35, 0.3, 1.2, xf + 0.35, podium + 4.15 + 0.15, zc + s * 0.95, white);
    bx(0.35, 0.55, 0.35, xf + 0.38, podium + 4.55, zc, white);   // the urn between the broken pediment's halves
    // stone water table and white cornices along the east face; a white band under the central block's top floor
    bx(0.35, 1.5, 67.2, xf + 0.12, 0.6, -10.0, '#d8cfbf');
    bx(0.6, 0.45, 30.4, xf + 0.2, 14.0 - 0.1, -12.0, white);
    bx(0.45, 0.18, 30.2, xf + 0.15, 10.35, -12.0, '#e9e2d4');
    for (const [z0, z1] of [[-43.6, -27.0], [3.0, 23.6]]) bx(0.55, 0.4, z1 - z0 + 0.2, xf + 0.2, 10.6 - 0.1, (z0 + z1) / 2, white);
    // cupola, centred over the portico on the central roof's flat deck (LiDAR peak at -64.9, -9.3)
    const cx = -65.0, cz = -10.0, deck = 14.0 + 4.6;
    bx(7.2, 0.25, 7.2, cx, deck + 0.12, cz, white);
    for (const s of [-1, 1]) { bx(7.2, 0.12, 0.14, cx, deck + 1.0, cz + s * 3.5, white); bx(0.14, 0.12, 7.2, cx + s * 3.5, deck + 1.0, cz, white); }
    for (let k = 0; k <= 14; k++) { const f = -3.5 + k * 0.5; for (const s of [-1, 1]) { bx(0.1, 0.75, 0.1, cx + f, deck + 0.6, cz + s * 3.5, white); bx(0.1, 0.75, 0.1, cx + s * 3.5, deck + 0.6, cz + f, white); } }
    bx(3.4, 1.5, 3.4, cx, deck + 0.75, cz, white);                                              // square base
    push(new THREE.CylinderGeometry(1.45, 1.55, 0.3, 8).translate(...P(cx, deck + 1.65, cz)), white);
    push(new THREE.CylinderGeometry(1.3, 1.3, 2.4, 8).translate(...P(cx, deck + 3.0, cz)), white); // the open belfry stage
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2, r = 1.31;
      push(new THREE.BoxGeometry(0.62, 1.5, 0.06).rotateY(-a + Math.PI / 2).translate(...P(cx + Math.cos(a) * r, deck + 2.85, cz + Math.sin(a) * r)), '#3a3a3a');
      push(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(0).rotateY(-a + Math.PI / 2).translate(...P(cx + Math.cos(a) * r, deck + 3.6, cz + Math.sin(a) * r)), '#3a3a3a'); }
    push(new THREE.CylinderGeometry(1.48, 1.48, 0.35, 8).translate(...P(cx, deck + 4.35, cz)), white);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; push(new THREE.BoxGeometry(0.08, 0.5, 0.08).translate(...P(cx + Math.cos(a) * 1.35, deck + 4.8, cz + Math.sin(a) * 1.35)), white); }
    push(new THREE.CylinderGeometry(0.85, 0.95, 1.1, 8).translate(...P(cx, deck + 5.25, cz)), white);   // upper lantern stage
    push(new THREE.SphereGeometry(0.95, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(...P(cx, deck + 5.8, cz)), white);
    push(new THREE.CylinderGeometry(0.04, 0.09, 2.2, 6).translate(...P(cx, deck + 7.6, cz)), '#2a2a2a');  // finial and weathervane
    bx(0.04, 0.04, 1.1, cx, deck + 8.2, cz, '#2a2a2a'); bx(0.6, 0.04, 0.04, cx, deck + 8.2, cz, '#2a2a2a');
    push(new THREE.ConeGeometry(0.09, 0.3, 4).rotateX(Math.PI / 2).translate(...P(cx, deck + 8.55, cz + 0.55)), '#2a2a2a');
    // round-arched dormers on the central block's east slope, louvred ones on the wings; chimneys at the block's ends
    const archDormer = (x, y, z, louvre) => {
      bx(1.6, 1.6, 1.4, x, y + 0.8, z, white);
      push(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(...P(x, y + 1.6, z)), white);
      push(new THREE.CylinderGeometry(0.85, 0.85, 1.6, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(...P(x - 0.2, y + 1.65, z)), '#5a626b');
      bx(0.06, 1.2, 0.95, x + 0.72, y + 0.95, z, louvre ? '#d9d4ca' : '#3a4650');
      push(new THREE.CylinderGeometry(0.47, 0.47, 0.06, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(...P(x + 0.73, y + 1.55, z)), louvre ? '#d9d4ca' : '#3a4650');
      if (louvre) for (let k = 0; k < 5; k++) bx(0.08, 0.04, 0.9, x + 0.77, y + 0.55 + k * 0.22, z, '#8f8a82');
    };
    for (const dz of [-8.7, -2.9, 2.9, 8.7]) archDormer(-56.6, 14.0 + 0.7, -12.0 + dz, false);
    for (const z of [8.0, 17.0, -35.5]) archDormer(-56.9, 10.6 + 0.45, z, true);
    for (const z of [1.9, -25.6]) { bx(1.3, 6.2, 2.6, -58.3, 14.0 + 3.1, z, '#7d3f2f'); bx(1.5, 0.3, 2.8, -58.3, 14.0 + 6.3, z, '#5e3226'); }
  }


  // ---------------------------------------------------------------- Memorial Chapel (1952): Georgian brick, a white
  // portico at the east front and the tall white steeple (square stage, two octagonal lanterns, a slender spire)
  function chapel(rec) {
    if (!rec) return;
    const y0 = rec.base, zc = 313.4, xf = 172.2;                                  // the east face and the axis
    const bx = (w, h, d, x, y, z, col) => push(new THREE.BoxGeometry(w, h, d).translate(x, y0 + y, z), col);
    const brick = '#8c4232', slate = '#4f5359', W = 13.4, colH = 8.6;
    // portico: steps, four columns, entablature and a pediment
    for (let k = 0; k < 4; k++) bx(1.0, 0.18 * (4 - k), W + 2, xf + 4.8 - k * 0.5, 0.09 * (4 - k), zc, step);
    bx(4.8, 0.72, W + 0.6, xf + 2.4, 0.36, zc, step);
    for (let k = 0; k < 4; k++) { const z = zc - W / 2 + 1.0 + k * (W - 2) / 3, x = xf + 4.0;
      push(new THREE.CylinderGeometry(0.36, 0.44, colH, 14).translate(x, y0 + 0.72 + colH / 2, z), white);
      bx(1.0, 0.3, 1.0, x, 0.72 + 0.15, z, white); bx(1.0, 0.36, 1.0, x, 0.72 + colH - 0.18, z, white); }
    bx(5.2, 1.1, W + 0.8, xf + 2.5, 0.72 + colH + 0.55, zc, white);
    const ped = new THREE.BufferGeometry(), py = y0 + 0.72 + colH + 1.1, ph = 3.1, x0 = xf - 0.2, x1 = xf + 5.1, za = zc - W / 2 - 0.4, zb = zc + W / 2 + 0.4;
    ped.setAttribute('position', new THREE.Float32BufferAttribute([
      x1, py, za, x1, py, zb, x1, py + ph, zc,   x0, py, zb, x0, py, za, x0, py + ph, zc,
      x0, py, za, x1, py, za, x1, py + ph, zc,   x0, py, za, x1, py + ph, zc, x0, py + ph, zc,
      x1, py, zb, x0, py, zb, x0, py + ph, zc,   x1, py, zb, x0, py + ph, zc, x1, py + ph, zc], 3)); ped.computeVertexNormals(); push(ped, white);
    bx(0.3, 2.6, 2.4, xf + 0.15, 0.72 + 1.3, zc, '#3b3631'); bx(0.32, 0.5, 3.0, xf + 0.17, 0.72 + 2.85, zc, white);   // the doors
    // steeple, rising from the ridge near the front
    const sx = 163.5, base = 11.0 + 5.5 - 0.6;
    bx(6.2, 3.2, 6.2, sx, base + 1.6, zc, brick); bx(6.6, 0.4, 6.6, sx, base + 3.3, zc, white);
    bx(5.4, 4.6, 5.4, sx, base + 5.8, zc, white);                                     // the square belfry stage
    for (const [dx, dz, w, d] of [[2.72, 0, 0.1, 1.6], [-2.72, 0, 0.1, 1.6], [0, 2.72, 1.6, 0.1], [0, -2.72, 1.6, 0.1]]) bx(w, 2.8, d, sx + dx, base + 5.6, zc + dz, '#2d3033');   // louvred arches
    push(new THREE.CylinderGeometry(3.1, 3.1, 0.5, 4, 1).rotateY(Math.PI / 4).translate(sx, y0 + base + 8.35, zc), white);
    push(new THREE.CylinderGeometry(2.3, 2.5, 3.6, 8).rotateY(Math.PI / 8).translate(sx, y0 + base + 10.4, zc), white);  // first octagonal lantern
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + Math.PI / 8; push(new THREE.CylinderGeometry(0.14, 0.14, 3.0, 6).translate(sx + Math.cos(a) * 2.55, y0 + base + 10.3, zc + Math.sin(a) * 2.55), white); }
    push(new THREE.CylinderGeometry(2.0, 2.7, 0.5, 8).rotateY(Math.PI / 8).translate(sx, y0 + base + 12.45, zc), white);
    push(new THREE.CylinderGeometry(1.5, 1.7, 2.6, 8).rotateY(Math.PI / 8).translate(sx, y0 + base + 14.0, zc), white);   // second lantern
    push(new THREE.CylinderGeometry(1.6, 1.9, 0.4, 8).rotateY(Math.PI / 8).translate(sx, y0 + base + 15.5, zc), white);
    push(new THREE.ConeGeometry(1.45, 10.5, 8).rotateY(Math.PI / 8).translate(sx, y0 + base + 15.7 + 5.25, zc), white);   // spire
    push(new THREE.SphereGeometry(0.3, 8, 6).translate(sx, y0 + base + 26.2, zc), '#d4b24a');
    bx(0.08, 1.6, 0.08, sx, base + 27.0, zc, '#d4b24a');
    for (const s2 of [-1, 1]) lamp(xf + 8, zc + s2 * 9);
  }

  // ---------------------------------------------------------------- Pyon-Chen Hall (2023): the floors that bridge the
  // covered passage through to La Plata, and the dark canopies at both ends of the passage
  function pyonChen(rec) {
    if (!rec) return;
    const y0 = rec.base, x0 = -213.2, x1 = -193.3, z0 = -555.6, z1 = -540.9, H = 22.5, clear = 4.6, panel = '#eeeeea', glassC = '#3a4a56', dark = '#2b2f33';
    const bx = (w, h, d, x, y, z, col) => push(new THREE.BoxGeometry(w, h, d).translate(x, y0 + y, z), col);
    bx(x1 - x0, H - clear, z1 - z0, (x0 + x1) / 2, clear + (H - clear) / 2, (z0 + z1) / 2, panel);                 // the bridge block
    for (let f = 0; f < 6; f++) for (const z of [z0 - 0.04, z1 + 0.04]) bx(x1 - x0 - 2.4, 2.3, 0.08, (x0 + x1) / 2, clear + 0.55 + f * 2.98 + 1.15, z, glassC);   // big glazed bays (the lounges)
    for (const z of [z0 - 0.06, z1 + 0.06]) for (let k = 1; k < 5; k++) bx(0.12, H - clear - 0.8, 0.1, x0 + 1.2 + k * (x1 - x0 - 2.4) / 5, clear + (H - clear) / 2, z, dark);
    bx(x1 - x0 + 0.4, 0.5, z1 - z0 + 0.4, (x0 + x1) / 2, clear - 0.25, (z0 + z1) / 2, dark);                      // the soffit over the passage
    for (const [z, s2] of [[z0, -1], [z1, 1]]) { bx(x1 - x0 + 6, 0.55, 4.2, (x0 + x1) / 2, clear - 0.6, z + s2 * 2.1, dark); for (const x of [x0 + 1.2, x1 - 1.2]) bx(0.45, clear - 0.9, 0.45, x, (clear - 0.9) / 2, z + s2 * 3.6, dark); }
    bx(0.3, 1.0, 13.2, x0 + 0.15, 0.5, (z0 + z1) / 2, '#8c4536'); bx(0.3, 1.0, 13.2, x1 - 0.15, 0.5, (z0 + z1) / 2, '#8c4536');   // brick plinths along the passage walls
    for (const s2 of [-1, 1]) bx(0.08, clear - 1.2, 12.6, (s2 < 0 ? x0 + 0.34 : x1 - 0.34), 0.95 + (clear - 1.2) / 2, (z0 + z1) / 2, glassC);   // glass lobby walls either side
  }
  // ---------------------------------------------------------------- Yahentamitsi Dining Hall (2022): the dark metal roof
  // that overhangs the glass on every side, the canopy band between the floors, and the brick entrance block
  function yahentamitsi(rec) {
    if (!rec) return;
    const y0 = rec.base, H = 10.5, r = rec.rings[0], dark = '#2d3236', soffit = '#a8794e', brick = '#93432f';
    const cx = r.reduce((a, p) => a + p[0], 0) / r.length, cz = r.reduce((a, p) => a + p[1], 0) / r.length;
    for (let i = 0; i < r.length; i++) {
      const [ax, az] = r[i], [bx2, bz2] = r[(i + 1) % r.length], L = Math.hypot(bx2 - ax, bz2 - az); if (L < 1.5) continue;
      let nx = (bz2 - az) / L, nz = -(bx2 - ax) / L; const mx = (ax + bx2) / 2, mz = (az + bz2) / 2;
      if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }   // point outward (good enough for this outline)
      const ang = Math.atan2(bz2 - az, bx2 - ax);
      const slab = (depth, thick, y, col, ext) => push(new THREE.BoxGeometry(L + ext, thick, depth).rotateY(-ang).translate(mx + nx * depth / 2, y0 + y, mz + nz * depth / 2), col);
      slab(2.6, 0.9, H + 0.25, dark, 2.6);          // the roof's deep overhang, a thick dark fascia
      slab(2.5, 0.08, H - 0.22, soffit, 2.5);       // warm wood soffit under it (the photos)
      slab(1.5, 0.32, 4.9, dark, 1.5);              // the canopy between the floors
    }
    // the brick entrance block at the east end, taller, with its dark cap and a deep entrance canopy
    push(new THREE.BoxGeometry(26.0, 12.2, 27.6).translate(-162.4, y0 + 6.1, -464.2), brick);
    push(new THREE.BoxGeometry(26.6, 0.6, 28.2).translate(-162.4, y0 + 12.5, -464.2), dark);
    push(new THREE.BoxGeometry(5.5, 0.6, 12).translate(-146.6, y0 + 4.4, -464.2), dark);
    push(new THREE.BoxGeometry(0.1, 3.4, 7).translate(-149.3, y0 + 1.75, -464.2), '#36464f');   // the glass doors
  }
  // ---------------------------------------------------------------- Edward St. John Learning & Teaching Center
  // Opened 2017, so modelled by hand from the photo and the UMD site plan (8.75 px/m):
  //   a tall brick block with a slate gable roof (its gable end to the south, white rakes, big multi-pane windows);
  //   the white marble entrance with four tall piers framing glass, the name across the top;
  //   a long glass hall with a flat roof east of it; a two-storey brick wing with a slate hip roof along the east;
  //   a lower brick block to the south with green roof terraces and steel railings;
  //   and the sunken court (the lower level): a white stone retaining wall with the glass lower-level entrance under
  //   a white canopy, a planted bank sloping down beside a ramp along the wall, paving, a square of lawn, a stair up
  //   to the Mall walk at its south end, and the old brick wing standing on a stone wall along its east side.
  function esj(rec) {
    if (!rec) return null;
    const S = heightAt(81, 26), F = S - 4.2, y0 = rec.base;    // street level by the court, the court floor
    const box = (x0, x1, y0b, y1, z0, z1, col) => push(new THREE.BoxGeometry(x1 - x0, y1 - y0b, z1 - z0).translate((x0 + x1) / 2, (y0b + y1) / 2, (z0 + z1) / 2), col);
    const brick = '#8f4634', brick2 = '#9a4d38', stone = '#ddd6c8', marble = '#efebe4', glass = '#5f7f8c', glassD = '#3c535c', slate = '#58616b', mull = '#dfe3e3', steel = '#a8acb0';
    const low = Math.min(F, y0) - 2;
    // a grid of windows on a wall facing +x/-x/+z/-z: dark glass with white frames
    const windows = (axis, c, out, a0, a1, rows, cols, w, h, yb, rowH, frame = white) => {
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        const a = a0 + (k + 0.5) * (a1 - a0) / cols, y = yb + r * rowH;
        if (axis === 'x') { box(c + out * 0.02, c + out * 0.12, y - 0.08, y + h + 0.08, a - w / 2 - 0.08, a + w / 2 + 0.08, frame); box(c + out * 0.12, c + out * 0.16, y, y + h, a - w / 2, a + w / 2, '#34424a'); box(c + out * 0.15, c + out * 0.19, y + h / 2 - 0.03, y + h / 2 + 0.03, a - w / 2, a + w / 2, frame); }
        else { box(a - w / 2 - 0.08, a + w / 2 + 0.08, y - 0.08, y + h + 0.08, c + out * 0.02, c + out * 0.12, frame); box(a - w / 2, a + w / 2, y, y + h, c + out * 0.12, c + out * 0.16, '#34424a'); box(a - w / 2, a + w / 2, y + h / 2 - 0.03, y + h / 2 + 0.03, c + out * 0.15, c + out * 0.19, frame); }
      }
    };
    // 1. the gable block: x 21-70, z -45 to -8.5; walls to 13.5 m, ridge north-south 6.5 m higher
    const gx0 = 21.0, gx1 = 70.0, gz0 = -45.0, gz1 = -8.5, eave = y0 + 13.5, rise = 6.5, gm = (gx0 + gx1) / 2, hw = (gx1 - gx0) / 2;
    box(gx0, gx1, low, eave, gz0, gz1, brick);
    for (const sd of [-1, 1]) { const g = new THREE.BoxGeometry(Math.hypot(hw, rise) + 0.6, 0.3, gz1 - gz0 + 0.8); g.rotateZ(-sd * Math.atan2(rise, hw));
      push(g.translate(gm + sd * hw / 2, eave + rise / 2 + 0.1, (gz0 + gz1) / 2), slate); }
    for (const z of [gz0, gz1]) {   // brick gable ends with white rakes
      const tri = new THREE.Shape(); tri.moveTo(-hw, 0); tri.lineTo(hw, 0); tri.lineTo(0, rise); tri.closePath();
      push(new THREE.ExtrudeGeometry(tri, { depth: 0.4, bevelEnabled: false }).translate(gm, eave, z - 0.2), brick);
      for (const sd of [-1, 1]) { const g = new THREE.BoxGeometry(Math.hypot(hw, rise) + 0.5, 0.45, 0.5); g.rotateZ(-sd * Math.atan2(rise, hw)); push(g.translate(gm + sd * hw / 2, eave + rise / 2 + 0.25, z + (z === gz1 ? 0.2 : -0.2)), white); }
    }
    // the south gable's windows (photo): a tall multi-pane group high in the gable, another lower, a slot at the east edge
    windows('z', gz1, 1, gm - 7, gm + 7, 1, 4, 1.5, 4.2, y0 + 8.4, 0);
    windows('z', gz1, 1, gm - 7, gm + 7, 1, 4, 1.5, 3.4, y0 + 3.6, 0);
    windows('z', gz1, 1, gx1 - 4.5, gx1 - 2.5, 2, 1, 1.0, 3.6, y0 + 3.6, 4.8);
    windows('x', gx0, -1, gz0 + 3, gz1 - 3, 3, 10, 1.4, 2.4, y0 + 1.4, 4.0);
    // 2. the glass hall: x 70-92.5, z -48 to -9.6, flat roof at 14.5 m: curtain wall with white mullions
    const hx0 = 70.0, hx1 = 92.5, hz0 = -48.0, hz1 = -9.6, htop = y0 + 14.5;
    box(hx0, hx1, low, htop, hz0, hz1 - 0.3, glassD);
    box(hx0 + 0.3, hx1, F - 0.2, S + 0.6, hz1 - 0.4, hz1, stone);                         // the white stone base storey (court side)
    box(hx0 + 0.3, hx1, S + 0.6, htop, hz1 - 0.35, hz1 - 0.05, glass);
    for (let x = hx0 + 1.5; x < hx1; x += 1.5) box(x - 0.06, x + 0.06, S + 0.6, htop, hz1 - 0.05, hz1 + 0.12, mull);
    for (let y = S + 0.6; y <= htop; y += 3.4) box(hx0 + 0.3, hx1, y - 0.07, y + 0.07, hz1 - 0.05, hz1 + 0.14, mull);
    box(hx0, hx1 + 0.3, htop - 0.2, htop + 0.6, hz0 - 0.3, hz1 + 0.3, white);               // white coping
    for (let x = 74; x < 90; x += 5) box(x, x + 3.2, htop + 0.6, htop + 2.2, -30, -24, '#7d8186');  // rooftop plant
    // 3. the marble entrance (photo): four tall piers framing glass, the name in the band across the top
    const mx0 = 63.0, mx1 = 77.0, mz = -9.2, mtop = y0 + 17.0;
    box(mx0, mx1, S, mtop, mz - 3.0, mz - 0.6, glassD);
    for (const x of [mx0 + 0.6, mx0 + 4.6, mx1 - 4.6, mx1 - 0.6]) box(x - 0.6, x + 0.6, S, mtop - 2.4, mz - 1.4, mz, marble);
    box(mx0, mx1, mtop - 2.6, mtop, mz - 3.0, mz + 0.1, marble);
    box(mx0 + 1.2, mx1 - 1.2, S, mtop - 2.6, mz - 0.9, mz - 0.75, glass);
    for (let y = S + 3.4; y < mtop - 2.6; y += 3.4) box(mx0 + 1.2, mx1 - 1.2, y - 0.06, y + 0.06, mz - 0.75, mz - 0.6, mull);
    for (const x of [mx0 + 2.6, mx1 - 2.6]) box(x - 0.05, x + 0.05, S, mtop - 2.6, mz - 0.75, mz - 0.6, mull);
    lettering('EDWARD ST. JOHN', 8.5, 0.95, (mx0 + mx1) / 2, mtop - 1.0, mz + 0.13, 0);
    lettering('LEARNING AND TEACHING CENTER', 8.5, 0.42, (mx0 + mx1) / 2, mtop - 1.85, mz + 0.13, 0);
    // 4. the east wing: x 92.5-108.9, z -48.4 to 23, two storeys of brick on a stone base, slate hip roof
    const ex0 = 92.5, ex1 = 108.9, ez0 = -48.4, ez1 = 23.0, ee = S + 8.2;
    box(ex0, ex1, low, F + 0.1, ez0, ez1, stone);
    box(ex0 + 0.0, ex1, F + 0.1, S + 0.9, ez0, ez1, stone);                                  // stone retaining wall up to the wing
    box(ex0 + 0.0, ex1, S + 0.9, ee, ez0, ez1, brick2);
    box(ex0 - 0.25, ex1 + 0.25, ee - 0.1, ee + 0.35, ez0 - 0.25, ez1 + 0.25, white);           // white cornice
    hipRoof(ex0 - 0.3, ex1 + 0.3, ez0 - 0.3, ez1 + 0.3, ee + 0.3, 4.0, slate);
    windows('x', ex0, -1, ez0 + 2, ez1 - 2, 2, 16, 1.25, 1.9, S + 1.9, 3.4);
    windows('x', ex1, 1, ez0 + 2, ez1 - 2, 2, 16, 1.25, 1.9, S + 1.9, 3.4);
    windows('z', ez1, 1, ex0 + 2, ex1 - 2, 2, 3, 1.25, 1.9, S + 1.9, 3.4);
    // 5. the south block: x 21-79, z -8.5 to 28 (west entrance notch), brick, two storeys, green roof terraces with railings
    const sx0 = 21.6, sx1 = 79.1, sz0 = -8.5, sz1 = 28.0, stop = S + 7.2;
    box(28.5, sx1, low, stop, sz0, 0.4, brick); box(sx0, sx1, low, stop, 0.4, sz1, brick);
    box(sx0 - 0.1, sx1 + 0.1, stop - 0.05, stop + 0.35, sz0 - 0.1, sz1 + 0.1, stone);
    box(sx0 + 0.6, sx1 - 0.6, stop + 0.3, stop + 0.75, sz0 + 0.6, sz1 - 0.6, '#5f7a3c');       // planted roof
    for (let k = 0; k < 40; k++) { const x = sx0 + 2 + (k * 7.31 % 1) * 0 + (k % 10) * 5.5, z = sz0 + 3 + Math.floor(k / 10) * 8.5 + (k % 3);
      push(new THREE.IcosahedronGeometry(0.55 + (k % 4) * 0.12, 0).scale(1, 0.6, 1).translate(x, stop + 0.85, z), k % 3 ? '#7c8f3e' : '#a7a04a'); }
    for (const [x0b, x1b, z0b, z1b] of [[sx0 + 0.3, sx1 - 0.3, sz1 - 0.3, sz1 - 0.2], [sx1 - 0.3, sx1 - 0.2, sz0 + 0.3, sz1 - 0.3]]) {  // steel railings on the roof edge
      box(x0b, x1b, stop + 1.35, stop + 1.42, z0b, z1b, steel);
      const L = Math.max(x1b - x0b, z1b - z0b); for (let k = 0; k <= L / 1.6; k++) { const f = k * 1.6; box(x1b - x0b > 1 ? x0b + f - 0.03 : x0b, x1b - x0b > 1 ? x0b + f + 0.03 : x1b, stop + 0.35, stop + 1.4, z1b - z0b > 1 ? z0b + f - 0.03 : z0b, z1b - z0b > 1 ? z0b + f + 0.03 : z1b, steel); }
    }
    windows('z', sz1, 1, sx0 + 2, sx1 - 2, 2, 12, 2.2, 2.4, S + 0.8, 3.4);
    windows('x', sx0, -1, 2, sz1 - 2, 2, 5, 2.2, 2.4, S + 0.8, 3.4);
    // the west entrance notch: a white frame and glass doors
    box(sx0, 28.5, S, S + 4.2, -8.5, -8.0, marble); box(20.9, 21.3, S, S + 4.2, -8.0, 0.4, white);
    box(28.3, 28.5, S, S + 3.2, -7.6, 0.0, glass);
    // 6. the sunken court
    const cx0 = 79.3, cx1 = 92.2, cz0 = -9.4, cz1 = 23.3, bx0 = 70.2, bz1 = -1.3;
    box(bx0, cx1, F - 0.3, F, cz0, -1.3, '#d9d2c4'); box(cx0, cx1, F - 0.3, F, -1.3, cz1, '#d9d2c4');   // paving
    box(84.4, 90.0, F, F + 0.06, 9.0, 22.4, '#6d8f43');                                         // the lawn square
    box(84.25, 84.4, F, F + 0.12, 9.0, 22.4, stone); box(90.0, 90.15, F, F + 0.12, 9.0, 22.4, stone);
    box(cx1 - 0.05, cx1 + 0.35, F, S + 0.9, cz0, cz1, stone);                                     // east retaining wall (under the wing)
    box(cx1 - 0.6, cx1 - 0.05, S + 0.5, S + 0.9, cz0 + 2, cz1, '#6f8a45');                         // planter strip on it
    box(cx0 - 0.4, cx0, F, S + 0.9, -1.3, cz1, stone);                                            // west wall (the south block's base)
    box(cx0, cx1, F, S + 0.9, cz1, cz1 + 0.4, stone);                                             // south retaining wall
    box(cx0 - 0.4, cx1, S + 0.9, S + 1.0, cz1, cz1 + 0.4, '#cfc8ba');
    // the lower-level entrance (photo): glass storefront with two pairs of doors under a white box canopy
    const ex = 84.5;
    box(ex - 5.5, ex + 5.5, F, F + 3.6, cz0 + 0.05, cz0 + 0.12, glassD);
    for (let x = ex - 5.5; x <= ex + 5.5; x += 1.375) box(x - 0.05, x + 0.05, F, F + 3.6, cz0 + 0.1, cz0 + 0.2, mull);
    for (const dx of [-1.6, 0.6]) { box(ex + dx, ex + dx + 1.0, F, F + 2.4, cz0 + 0.2, cz0 + 0.26, '#f3f3f0'); box(ex + dx + 0.12, ex + dx + 0.88, F + 0.25, F + 2.2, cz0 + 0.24, cz0 + 0.3, glass); }
    box(ex - 3.6, ex + 3.6, F + 2.7, F + 3.2, cz0, cz0 + 2.4, '#f4f2ee');                         // canopy
    box(ex - 3.6, ex - 3.45, F + 0.0, F + 2.7, cz0 + 2.2, cz0 + 2.4, glass); box(ex + 3.45, ex + 3.6, F, F + 2.7, cz0 + 2.2, cz0 + 2.4, glass);
    // the ramp along the wall, down from street level (west) to the court (east), with a steel cable-mesh railing
    const rz0 = cz0 + 0.1, rz1 = cz0 + 1.8, rx0 = bx0, rx1 = cx0 + 1.5, rl = rx1 - rx0, ra = Math.atan2(S - F, rl);
    { const g = new THREE.BoxGeometry(Math.hypot(rl, S - F), 0.3, rz1 - rz0); g.rotateZ(-ra); push(g.translate((rx0 + rx1) / 2, (S + F) / 2 - 0.15, (rz0 + rz1) / 2), '#d9d2c4'); }
    for (const z of [rz1 + 0.05]) { const g = new THREE.BoxGeometry(Math.hypot(rl, S - F), 0.07, 0.07); g.rotateZ(-ra); push(g.translate((rx0 + rx1) / 2, (S + F) / 2 + 1.05, z), steel);
      const m = new THREE.BoxGeometry(Math.hypot(rl, S - F), 0.95, 0.02); m.rotateZ(-ra); push(m.translate((rx0 + rx1) / 2, (S + F) / 2 + 0.55, z), '#b9bdc0');
      for (let k = 0; k <= 6; k++) { const x = rx0 + rl * k / 6, y = S - (S - F) * k / 6; box(x - 0.04, x + 0.04, y, y + 1.1, z - 0.04, z + 0.04, steel); } }
    { const g = new THREE.BoxGeometry(Math.hypot(rl, S - F), 0.06, 0.06); g.rotateZ(-ra); push(g.translate((rx0 + rx1) / 2, (S + F) / 2 + 0.9, rz0 + 0.06), steel); }  // wall handrail
    // the planted bank: a warped slope from street level along its west and south edges down to the court corner
    { const q = (x, z) => { const u = (x - bx0) / (cx0 - bx0), v = (bz1 - z) / (bz1 - rz1); return S - (S - F) * u * v; };
      const geo = new THREE.BufferGeometry(), pts = [], N = 8;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const xa = bx0 + (cx0 - bx0) * i / N, xb = bx0 + (cx0 - bx0) * (i + 1) / N, za = rz1 + (bz1 - rz1) * j / N, zb = rz1 + (bz1 - rz1) * (j + 1) / N;
        pts.push(xa, q(xa, za), za, xa, q(xa, zb), zb, xb, q(xb, za), za, xb, q(xb, za), za, xa, q(xa, zb), zb, xb, q(xb, zb), zb);
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); geo.computeVertexNormals(); push(geo, '#7c9a3c');
      for (let k = 0; k < 46; k++) { const x = bx0 + 0.6 + (k * 0.618 % 1) * (cx0 - bx0 - 1.2), z = rz1 + 0.5 + (k * 0.377 % 1) * (bz1 - rz1 - 1.0);
        push(new THREE.IcosahedronGeometry(0.35 + (k % 5) * 0.09, 0).scale(1, 0.7, 1).translate(x, q(x, z) + 0.2, z), ['#9bb546', '#c8c24a', '#7a963a', '#b9a23f'][k % 4]); }
      out.extraSurfaceFns.push((x, z) => (x > bx0 && x < cx0 && z > rz1 && z < bz1) ? q(x, z) : null);
      // steel railing along the top (street) edge of the bank
      box(bx0, cx0, S + 1.05, S + 1.12, bz1 - 0.05, bz1 + 0.05, steel);
      for (let x = bx0; x <= cx0; x += 1.5) box(x - 0.03, x + 0.03, S, S + 1.1, bz1 - 0.03, bz1 + 0.03, steel);
      box(bx0, cx0, S - 0.6, S + 0.05, bz1, bz1 + 0.5, stone);
    }
    // the stair up to the Mall walk at the south end of the court, with handrails
    { const n = Math.round((S - F) / 0.165), z0 = 14.8, z1 = cz1;
      for (let k = 0; k < n; k++) { const top = F + (k + 1) * (S - F) / n, za = z0 + k * (z1 - z0) / n; box(cx0, cx0 + 3.6, F, top, za, za + (z1 - z0) / n + 0.02, '#d6cfc2'); }
      const g = new THREE.BoxGeometry(0.06, 0.06, Math.hypot(z1 - z0, S - F)); g.rotateX(Math.atan2(S - F, z1 - z0)); push(g.translate(cx0 + 3.75, (S + F) / 2 + 0.95, (z0 + z1) / 2), steel);
      box(cx0 + 3.6, cx0 + 3.9, F, S + 0.4, z0, z1, stone); }
    // a small tree on the bank, one by the entrance (site plan)
    out.trees.push([72.4, -4.5, 0, 0.45, 0.6], [88.6, -6.6, 0, 0.4, 0.55]);
    // walkable: the court floor, the ramp, the stair
    out.extraSurfaceFns.push((x, z) => {
      if (z > rz0 && z < rz1 && x > rx0 && x < rx1) return S - (S - F) * (x - rx0) / rl;
      if (x > cx0 && x < cx0 + 3.6 && z > 14.8 && z < cz1) return F + (S - F) * (z - 14.8) / (cz1 - 14.8);
      if ((x > cx0 && x < cx1 && z > cz0 && z < cz1) || (x > bx0 && x < cx0 && z > cz0 && z < rz0)) return F;
      return null;
    });
    out.holes = [[cx0, cz0, cx1, cz1], [bx0, cz0, cx0, bz1]];
    return true;
  }

  // Dormers: small white gabled windows standing on a sloped roof, along the slope that faces direction n (or both
  // long slopes with n = null), every `spacing` metres, skipping a stretch (e.g. behind a portico pediment).
  function dormers(rec, n, { spacing = 4.6, skip = null, both = false } = {}) {
    for (const w of rec.wings || []) {
      const [cx, cz, ux, uz, L, W, eave, rise, kind] = w; if (!kind || rise < 1.8 || W < 8) continue;
      const nx = -uz, nz = ux;                                       // the wing's short axis (across the ridge)
      const sides = both || !n ? [-1, 1] : [Math.sign(nx * n[0] + nz * n[1]) || 1];
      if (!both && n && Math.abs(nx * n[0] + nz * n[1]) < 0.7) continue;          // this wing's long side doesn't face n
      const slope = rise / (kind === 3 ? Math.max(1, w[9] || 3) : W / 2), a2 = Math.atan2(-uz, ux);
      const cnt = Math.floor((L - 4) / spacing);
      for (const sd of sides) for (let k = 0; k < cnt; k++) {
        const sAlong = -L / 2 + 2 + spacing * (k + 0.5) + ((L - 4) - cnt * spacing) / 2, t = sd * (W / 2 - 1.5);
        const px = cx + ux * sAlong + nx * t, pz = cz + uz * sAlong + nz * t;
        if (skip && Math.hypot(px - skip[0][0], pz - skip[0][1]) < skip[1]) continue;
        const yy = rec.base + eave + slope * 1.0;                     // standing on the slope ~1 m in from the eave
        const face = g => g.rotateY(a2).translate(px, yy, pz);
        push(face(new THREE.BoxGeometry(1.3, 1.7, 2.2).translate(0, 0.85, -sd * 0.4)), '#f2ece0');
        push(face(new THREE.BoxGeometry(0.75, 1.0, 0.06).translate(0, 0.85, sd * 0.72)), '#3c4a52');
        const tri = new THREE.Shape(); tri.moveTo(-0.85, 0); tri.lineTo(0.85, 0); tri.lineTo(0, 0.75); tri.closePath();
        push(face(new THREE.ExtrudeGeometry(tri, { depth: 2.4, bevelEnabled: false }).translate(0, 1.7, -1.2 - sd * 0.4)), '#4a4744');
      }
    }
  }
  function obbOf(r) {
    let best = null;
    for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
      for (const p of r) { const s = p[0] * ux + p[1] * uz, t = -p[0] * uz + p[1] * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
      if (!best || (s1 - s0) * (t1 - t0) < best.A) best = { A: (s1 - s0) * (t1 - t0), ux, uz, s: (s0 + s1) / 2, t: (t0 + t1) / 2, L: s1 - s0, W: t1 - t0 }; }
    if (!best) return null; const { ux, uz, s, t } = best; return [s * ux - t * uz, s * uz + t * ux, ux, uz, best.L, best.W];
  }

  // A black metal bench (slatted seat, back, end frames), facing +z before rotation.
  const benches = [], lamps = [];
  // a black campus lamp post with a cream lantern; the lantern position is kept so it can glow after dusk
  function lamp(x, z, y = heightAt(x, z)) {
    push(new THREE.CylinderGeometry(0.06, 0.09, 3.6, 6).translate(x, y + 1.8, z), '#22252a');
    push(new THREE.CylinderGeometry(0.1, 0.16, 0.25, 8).translate(x, y + 0.12, z), '#22252a');
    push(new THREE.CylinderGeometry(0.18, 0.12, 0.45, 6).translate(x, y + 3.8, z), '#f3dfae');
    push(new THREE.ConeGeometry(0.28, 0.25, 6).translate(x, y + 4.12, z), '#22252a');
    lamps.push([x, y + 3.8, z]);
  }
  function bench(x, z, yaw, y = heightAt(x, z)) {
    benches.push({ x: x + Math.sin(yaw) * 0.04, z: z + Math.cos(yaw) * 0.04, y, yaw: yaw + Math.PI });
    const p = g => g.rotateY(yaw).translate(x, y, z), b = '#1e2124';
    push(p(new THREE.BoxGeometry(1.7, 0.07, 0.5).translate(0, 0.45, 0)), b);
    push(p(new THREE.BoxGeometry(1.7, 0.32, 0.05).translate(0, 0.74, -0.24)), b);
    for (const sx of [-0.8, 0.8]) push(p(new THREE.BoxGeometry(0.06, 0.45, 0.5).translate(sx, 0.22, 0)), b);
  }

  // ---- place it all
  const plan = data.mallPlan, T = plan?.terrace;
  if (T && place.mckeldin) {
    const rec = place.mckeldin, fh = (rec.eave - 1.5) / 4;
    grandPortico(rec, T.e, { cols: 6, W: T.W, D: T.D, baseH: fh, colTop: 3 * fh - 0.55, ped: Math.min(5.2, T.W * 0.32), arches: 3, text: 'McKELDIN LIBRARY', oculus: true });
    mckeldinTerrace(T);
    const [tx, tz] = T.at(0, 7.6);  // centred on the doors, in the middle of the brick plaza (site plan)
    out.testudo = testudo(tx, tz, Math.atan2(T.e.n[0], T.e.n[1]) + Math.PI, T.y);
    const [lx, lz] = T.at(0, 7.6 + 0.66); lettering('TESTUDO', 1.0, 0.18, lx, T.y + 1.16, lz, Math.atan2(T.e.n[0], T.e.n[1]), '#6e6656');
  } else {
    const m = portico(place.mckeldin, place.mallCenter, { cols: 6 });
    if (m) out.testudo = testudo(m.front[0] + m.edge.n[0] * 10, m.front[1] + m.edge.n[1] * 10, Math.atan2(m.edge.n[0], m.edge.n[1]) + Math.PI);
  }
  if (place.jimenez) { const [jx, jz] = centre(place.jimenez); jimenez(place.jimenez, [jx, plan ? plan.fz : jz + 100]); } // its entrance faces the Mall, square to McKeldin
  const byName = re => records.filter(r => r.name && re.test(r.name)).sort((a, b) => Math.abs(area(b.rings[0])) - Math.abs(area(a.rings[0])))[0];
  out.trees = out.trees || []; out.extraSurfaceFns = [];
  chincoteague(byName(/Chincoteague/i));
  hjp(byName(/H\.? ?J\.? Patterson/i));
  chapel(byName(/Memorial Chapel/i));
  pyonChen(byName(/Pyon.?Chen/i));
  yahentamitsi(byName(/Yahentamitsi/i));
  esj(byName(/Edward St\.? ?John/i));
  if (plan) { plan.extraSurfaces = plan.extraSurfaces || []; plan.extraSurfaces.push(...out.extraSurfaceFns); }
  // Per-building features seen in Google Earth (looked at, not copied): porticos on a facade facing a compass
  // direction at a fraction along it (west->east for N/S fronts, north->south for E/W fronts), and dormers.
  for (const spec of SPECS) {
    const rec = records.filter(r => r.name && spec.name.test(r.name)).sort((a, b) => Math.abs(area(b.rings[0])) - Math.abs(area(a.rings[0])))[0];
    if (!rec) continue;
    for (const p of spec.porticos || []) { const e = facadeEdge(rec, p.dir, p.f, p.w); if (e) portico(rec, null, { cols: p.cols, width: p.w, height: p.h, edge: e }); }
    if (spec.dormers) dormers(rec, spec.dormers === 'all' ? null : DIRS[spec.dormers], { both: spec.dormers === 'all', spacing: spec.dormerSpacing || 4.2 });
    if (spec.cupola) cupola(rec, spec.cupola);
  }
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
        // (13.7 m wide with a rounded east end, a 4 m red-brick inset; measured in Google Earth)
        const n = 16, x0 = plan.xe, x1 = plan.plazaX1, R = plan.plazaHalf, cx = x1 - R;
        for (let s = 0; s < n; s++) {
          const xa = x0 + (x1 - x0) * s / n, xb = x0 + (x1 - x0) * (s + 1) / n, xm = (xa + xb) / 2;
          const w = xm > cx ? 2 * Math.sqrt(Math.max(0.5, R * R - (xm - cx) ** 2)) : 2 * R;
          const top = p.y + (heightAt(x1, fz) - p.y) * (s + 0.5) / n, hgt = Math.max(0.4, top - heightAt(xm, fz) + 1.2);
          push(new THREE.BoxGeometry(xb - xa + 0.02, hgt, w).translate(xm, top - hgt / 2, fz), '#d4cab7');
          if (xm > x0 + 4.4 && xm < x0 + 17.2) push(new THREE.BoxGeometry(xb - xa + 0.02, 0.04, 4).translate(xm, top + 0.01, fz), '#a4563f');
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

  // lamps along the two straight walks either side of the Mall lawn, on the lawn side, about every 30 m
  if (plan?.walkX) for (const [z, sd] of [[plan.walkN, 1], [plan.walkS, -1]]) for (let x = plan.walkX[0] + 12; x < plan.walkX[1] - 8; x += 30) lamp(x, z + sd * 3.1);
  for (const g of P) { if (g.attributes.uv) g.deleteAttribute("uv"); if (!g.attributes.normal) g.computeVertexNormals(); }  // hand-made pieces have no uv: merge needs the same attributes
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
  out.benches = benches; out.lamps = lamps;
  // trees from the McKeldin site plan that the 2014 LiDAR missed or merged: [x, z, kind, scale, height scale, colour, replace]
  // (kind 1 conifer, 3 dogwood; 'replace' clears LiDAR blobs within 5 m, which were small trees merged together)
  out.trees.push([-191.9, 88.2, 1, 1.5, 1.5], [-216.9, 153.9, 1, 1.4, 1.5], [-204.0, 154.2, 1, 1.3, 1.4],
    [-161.0, 149.0, 3, 1.15, 1.1, null, 'replace'], [-150.9, 151.9, 3, 1.2, 1.15, null, 'replace'], [-157.0, 155.9, 3, 1.0, 1.0, null, 'replace'],
    [-193.2, 94.6, 0, 0.55, 0.7]);
  out.texts = texts;
  out.triangles = mesh.geometry.attributes.position.count / 3;
  return out;
}
