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
  { name: /H J Patterson Hall/i, porticos: [{ dir: 'S', f: 0.12, cols: 4, w: 9.5 }, { dir: 'S', f: 0.88, cols: 4, w: 9.5 }] },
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
    const { cols, W, D, baseH, colTop, ped, arches = 3, text, oculus = false, backCols = true, archR = 1.1 } = o;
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
    if (oculus) {
      push(place(new THREE.TorusGeometry(0.62, 0.1, 6, 20).translate(0, colTop + 1.55 + ped * 0.42, D / 2 + 0.52)), white);
      push(place(new THREE.CircleGeometry(0.6, 20).translate(0, colTop + 1.55 + ped * 0.42, D / 2 + 0.5)), '#2f3a40');
    }
    return { ang, place };
  }

  // McKeldin's terrace (photo): from the doors, a short upper landing, a broad central stair between brick walls
  // down to a middle landing with benches, a low brick front wall with stone piers in the centre, and wide stairs
  // down to the lawn at both ends. Hedges along the building. Its walkable surface is in mallplan.surface().
  function mckeldinTerrace(T) {
    const { at, ux, uz, y: doorY, D, zones } = T, ang = Math.atan2(-uz, ux), brick = '#9a4a36', cap = '#d9cfbc', stepC = '#d6ccb9', pave = '#a4563f';
    const { midY, lawnY, half } = zones;
    const box = (w, h, d, s, t, top, col) => { const [px, pz] = at(s, t); push(new THREE.BoxGeometry(w, h, d).rotateY(ang).translate(px, top - h / 2, pz), col); };
    const deep = (top) => top - lawnY + 2.5; // blocks run down into the ground
    // upper landing (door level), both sides full width
    box(half * 2, deep(doorY), 7, 0, D + 3.5, doorY, pave);
    // central stair: 8 steps from the door level to the middle landing
    const n1 = 8; for (let k = 0; k < n1; k++) { const t = D + 3 + (k + 0.5) * 4 / n1, top = doorY - (k + 1) * (doorY - midY) / (n1 + 0.0001);
      box(12.6, deep(top), 4 / n1 + 0.02, 0, t, top, stepC); }
    // brick cheek walls either side of the central stair, with stone caps
    for (const sd of [-1, 1]) { box(0.7, deep(doorY + 0.55), 4.4, sd * 6.7, D + 5, doorY + 0.55, brick); box(0.86, 0.14, 4.6, sd * 6.7, D + 5, doorY + 0.62, cap); }
    // the upper level's front wall (both sides of the stair) with caps
    for (const sd of [-1, 1]) { box(half - 7, deep(doorY + 0.5), 0.6, sd * (7 + (half - 7) / 2), D + 7, doorY + 0.5, brick); box(half - 7 + 0.2, 0.14, 0.76, sd * (7 + (half - 7) / 2), D + 7, doorY + 0.57, cap); }
    // middle landing
    box(half * 2, deep(midY), 6, 0, D + 10, midY, pave);
    // the low front wall in the centre, protruding toward the lawn, with stone piers at its corners
    box(24, deep(midY + 0.75), 3.2, 0, D + 14.4, midY + 0.75, brick);
    box(24.2, 0.15, 3.4, 0, D + 14.4, midY + 0.82, cap);
    for (const s of [-12, -8, 8, 12]) { box(1.3, deep(midY + 1.05), 1.3, s, D + 15.4, midY + 1.05, brick); box(1.5, 0.16, 1.5, s, D + 15.4, midY + 1.13, cap); }
    // wide stairs down to the lawn at both ends
    const n2 = Math.max(4, Math.round((midY - lawnY) / 0.17));
    for (const sd of [-1, 1]) for (let k = 0; k < n2; k++) { const t = D + 13 + (k + 0.5) * 4 / n2, top = midY - (k + 1) * (midY - lawnY) / n2;
      box(half - 12.5, deep(top), 4 / n2 + 0.02, sd * (12.5 + (half - 12.5) / 2), t, top, stepC); }
    // hedges along the building on the upper level, and benches on the middle landing
    for (const sd of [-1, 1]) for (let k = 0; k < 5; k++) { const [hx, hz] = at(sd * (9 + k * 2.4), D + 1.2); push(new THREE.BoxGeometry(2.5, 1.0, 1.4).rotateY(ang).translate(hx, doorY + 0.5, hz), '#3f5a2e'); }
    for (const s of [-3.5, 3.5]) { const [bx, bz] = at(s, D + 9); bench(bx, bz, ang + Math.PI, midY); }
    for (const sd of [-1, 1]) { const [lx, lz] = at(sd * 8.5, D + 8.5); lamp(lx, lz, midY); }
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
    const [tx, tz] = T.at(0, T.D + 2.2);  // centred on the doors
    out.testudo = testudo(tx, tz, Math.atan2(T.e.n[0], T.e.n[1]) + Math.PI, T.y);
    const [lx, lz] = T.at(0, T.D + 2.2 + 0.66); lettering('TESTUDO', 1.0, 0.18, lx, T.y + 1.16, lz, Math.atan2(T.e.n[0], T.e.n[1]), '#6e6656');
  } else {
    const m = portico(place.mckeldin, place.mallCenter, { cols: 6 });
    if (m) out.testudo = testudo(m.front[0] + m.edge.n[0] * 10, m.front[1] + m.edge.n[1] * 10, Math.atan2(m.edge.n[0], m.edge.n[1]) + Math.PI);
  }
  if (place.jimenez) { const [jx, jz] = centre(place.jimenez); jimenez(place.jimenez, [jx, plan ? plan.fz : jz + 100]); } // its entrance faces the Mall, square to McKeldin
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
  out.texts = texts;
  out.triangles = mesh.geometry.attributes.position.count / 3;
  return out;
}
