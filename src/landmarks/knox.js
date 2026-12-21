// knox.js: Knox Road as it is now. The 2014 LiDAR and the old OSM outlines still showed the 1950s "Knox Boxes" era
// here: low brick blocks. Since then the street has been rebuilt (photos from Ehsan, Dec 2026):
//   Union on Knox (2024)      white panel blocks, stacked glass bay windows, dark base and dark top floor, murals,
//                             the vertical "union on Knox" sign; two blocks either side of Sterling Place
//   Hub College Park          red brick, black metal balcony frames, dark metal penthouse with the H shield, a
//                             rooftop terrace, the Maryland-flag mural at the corner
//   Aspen Heights             two towers either side of the street: light panels over a brick base, red and yellow
//                             window surrounds, white outline lighting, vertical ASPENHEIGHTS signs, a bird mural
//   College Park Towers       tan brick, white balconies, a cream columned portico
//   Terrapin Row (2016)       taupe panel blocks with dark glass bays, shops at street level, the grand stair
//   and at the Route 1 end: College Park Shopping Center, Terrapin's Turf, Cornerstone Grill & Loft, R.J. Bentley's.
// knoxData() rewrites the building list before it is extruded (heights, footprints, tiered facades);
// buildKnox() adds the details the facade shader can't draw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, solidMaterial } from '../look.js';

const rect = (x0, z0, x1, z1) => [x0, z0, x1, z0, x1, z1, x0, z1];
const WHITE = '#eeede9', STORE = { fl: 1, wall: '#3b3e43', tex: 1, win: 2 };
const flat = (o) => ({ flat: true, noWings: true, ...o });

// Cornerstone's footprint: a box with the rounded corner where Knox meets Route 1
const CORNER = (() => { const c = [420.6, 695.4], r = 4.6, ring = [416, 705.2, 416, c[1]];
  for (let k = 1; k < 12; k++) { const a = Math.PI + k / 12 * Math.PI / 2; ring.push(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r); }
  ring.push(c[0], c[1] - r, 441, c[1] - r, 441, 705.2); return { c, r, ring }; })();
// ------------------------------------------------------------------ the building list
const REPLACE = ['w1378242506', 'w1499355543', 'w1499355436', 'w1499355435', 'w1499355434'];   // the old Union site
const NEW = [
  { id: 'knox-union-w', name: 'Union on Knox (west)', kind: 'apartments', rings: [rect(260, 597, 300, 652)], h: 24, lv: 7,
    style: flat({ tex: 1, wall: WHITE, win: 3, base: STORE }) },
  { id: 'knox-union-wn', name: 'Union on Knox', kind: 'apartments', rings: [rect(262, 580, 300, 597)], h: 27, lv: 8,
    style: flat({ tex: 1, wall: '#55585d', win: 1, base: STORE }) },
  { id: 'knox-union-e', name: 'Union on Knox', kind: 'apartments', rings: [rect(309, 590, 343.5, 655)], h: 27, lv: 8,
    style: flat({ tex: 1, wall: WHITE, win: 3, base: STORE, top: { fl: 1, wall: '#4b4e53', tex: 1, win: 1 } }) },
];
const RESTYLE = {
  w1184662013: { h: 30, lv: 9, style: flat({ tex: 0, wall: '#8e4232', win: 1, base: STORE, top: { fl: 1, wall: '#2e3135', tex: 1, win: 1 } }) },   // the Hub
  w1301797596: { h: 29, lv: 9, style: flat({ tex: 1, wall: '#dcdde0', win: 1, base: { fl: 2, wall: '#7b3a2f', tex: 0, win: 1 }, top: { fl: 1, wall: '#5a5e68', tex: 1, win: 1 } }) },   // Aspen Heights
  w1184662014: { h: 29, lv: 9, style: flat({ tex: 1, wall: '#dcdde0', win: 1, base: { fl: 2, wall: '#7b3a2f', tex: 0, win: 1 }, top: { fl: 1, wall: '#5a5e68', tex: 1, win: 1 } }) },
  w245394270: { h: 19, lv: 6, style: flat({ tex: 0, wall: '#bb9a76', win: 1 }) },   // College Park Towers
  w245394203: { h: 19, lv: 6, style: flat({ tex: 0, wall: '#bb9a76', win: 1 }) },
  r20447088: { name: 'Terrapin Row', h: 21, lv: 6, style: flat({ tex: 1, wall: '#bfae9f', win: 1, base: STORE }) },
  r20447089: { name: 'Terrapin Row', h: 21, lv: 6, style: flat({ tex: 1, wall: '#bfae9f', win: 1, base: STORE }) },
  w511269249: { h: 18, lv: 5, style: flat({ tex: 1, wall: '#bfae9f', win: 1 }) },
  w511269725: { name: 'Terrapin Row', h: 15, lv: 4, style: flat({ tex: 1, wall: '#bfae9f', win: 1 }) },
  w34068831: { h: 6.5, lv: 1, style: flat({ tex: 0, wall: '#b48d6c', win: 2 }) },     // College Park Shopping Center
  w1499355535: { name: 'College Park Shopping Center', h: 6.5, lv: 1, style: flat({ tex: 0, wall: '#b48d6c', win: 2 }) },
  w93686126: { h: 11, lv: 3, style: flat({ tex: 1, wall: '#c9c2b6', win: 1, base: STORE }) },
  w93686051: { h: 8, lv: 2, style: { tex: 1, wall: '#f3f1eb', win: 1, pitch: 'hipped', roof: '#3d3a39', noWings: true } },   // Terrapin's Turf
  w93686233: { h: 9, lv: 2, rings: [CORNER.ring], style: flat({ tex: 0, wall: '#9ba1a8', win: 0, trim: '#2b2d31', base: { fl: 1, wall: '#26272a', tex: 1, win: 2 }, top: { fl: 0.1, wall: '#3a3e45', tex: 1, win: 1 } }) },   // Cornerstone
  w34068961: { h: 5.6, lv: 1, style: { hidden: true } },                                // R.J. Bentley's: built by hand below
};
export function knoxData(data) {
  data.buildings = data.buildings.filter(b => !REPLACE.includes(b.id));
  for (const b of data.buildings) { const r = RESTYLE[b.id]; if (r) { Object.assign(b, r); delete b.wings; } }
  data.buildings.push(...NEW.map(b => ({ ...b })));
}

// ------------------------------------------------------------------ details
export function buildKnox({ records, heightAt }) {
  const group = new THREE.Group(), mat = solidMaterial(), solid = [], glass = [], glow = [];
  let stairs = null;
  const byId = id => records.find(r => r.id === id);
  // canvas textures
  const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const glassTex = tex(64, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3a4654'); gr.addColorStop(1, '#5d6f80'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#e9e8e4'; g.fillRect(0, 0, w, 5); g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h); g.fillStyle = '#20262d'; g.fillRect(w / 2 - 1, 5, 2, h - 5); });
  glassTex.wrapS = glassTex.wrapT = THREE.RepeatWrapping;
  const glassMat = new THREE.MeshBasicMaterial({ map: glassTex }), lightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const railMat = new THREE.MeshBasicMaterial({ color: '#cfe3ea', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const plane = (texture, w, h, { transparent = false } = {}) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, transparent, side: THREE.DoubleSide }));
  const signTex = (text, { w = 512, h = 128, bg = '#1e1f22', fg = '#ffffff', font = 'bold 84px system-ui', vertical = false } = {}) => tex(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (vertical) { const ch = [...text]; ch.forEach((c, i) => g.fillText(c, w / 2, (i + 0.5) * h / ch.length)); } else g.fillText(text, w / 2, h / 2 + 4); });

  // faces of a record's outline: [a, b, n (outward), L]
  const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  const faces = rec => { const r = rec.rings[0], out = []; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3) continue;
    let n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (inside(r, m[0] + n[0] * 0.5, m[1] + n[1] * 0.5)) n = [-n[0], -n[1]]; out.push({ a, b, n, L, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] }); } return out; };
  const facing = (rec, dx, dz, minL = 8) => faces(rec).filter(f => f.n[0] * dx + f.n[1] * dz > 0.7 && f.L >= minL).sort((p, q) => q.L - p.L);
  // window columns along a face, as the facade shader lays them out (centred, one per bay)
  const columns = (rec, f) => { const { bay } = rec.grid, count = Math.max(0, Math.floor((f.L - 1) / bay)), o = (f.L - count * bay) / 2; return Array.from({ length: count }, (_, k) => o + bay * (k + 0.5)); };
  const at = (f, s, off = 0) => [f.a[0] + f.u[0] * s + f.n[0] * off, f.a[1] + f.u[1] * s + f.n[1] * off];
  const yawOf = f => Math.atan2(f.n[0], f.n[1]);
  // a box placed against a face: s along it, off out from it, y0..y1, w wide, d deep
  const boxOn = (f, s, off, y0, y1, w, d, col, list = solid) => { const g = new THREE.BoxGeometry(w, y1 - y0, d); const [x, z] = at(f, s, off + d / 2); g.rotateY(yawOf(f)); g.translate(x, (y0 + y1) / 2, z); list.push(col ? paint(g, col) : g); return g; };
  const planeOn = (f, s, off, y0, y1, w, list, rep) => { const g = new THREE.PlaneGeometry(w, y1 - y0); if (rep) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rep[0], uv.getY(i) * rep[1]); } const [x, z] = at(f, s, off); g.rotateY(yawOf(f)); g.translate(x, (y0 + y1) / 2, z); list.push(g); return g; };
  const meshOn = (m, f, s, off, y) => { const [x, z] = at(f, s, off); m.position.set(x, y, z); m.rotation.y = yawOf(f); group.add(m); return m; };
  const floorY = (rec, k) => rec.base + k * rec.grid.fh;

  // a stack of glass bay windows: a white frame box sticking out, glass on its three sides
  function bays(rec, f, s, fl0, fl1, w = 3.6, d = 1.1) {
    const y0 = floorY(rec, fl0) + 0.1, y1 = floorY(rec, fl1) - 0.15, n = fl1 - fl0;
    boxOn(f, s, 0, y0 - 0.25, y0, w + 0.3, d + 0.15, '#f1f0ec');                       // sill slab under the stack
    boxOn(f, s, 0, y1, y1 + 0.3, w + 0.3, d + 0.15, '#f1f0ec');                         // and its cap
    for (const sd of [-1, 1]) boxOn(f, s + sd * (w / 2), 0, y0, y1, 0.16, d, '#f1f0ec'); // frame posts
    planeOn(f, s, d - 0.02, y0, y1, w - 0.1, glass, [2, n]);
    for (const sd of [-1, 1]) { const g = new THREE.PlaneGeometry(d - 0.1, y1 - y0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * n);
      const [x, z] = at(f, s + sd * (w / 2 - 0.05), d / 2); g.rotateY(yawOf(f) + Math.PI / 2); g.translate(x, (y0 + y1) / 2, z); glass.push(g); }
  }
  // a stack of black metal balconies (the Hub)
  function balconies(rec, f, s, fl0, fl1, w = 3.4, d = 1.5) {
    const y0 = floorY(rec, fl0), y1 = floorY(rec, fl1);
    for (const sd of [-1, 1]) boxOn(f, s + sd * (w / 2 + 0.25), 0, y0, y1 + 0.4, 0.35, d + 0.3, '#1d1f22');   // the tall black frame
    for (let k = fl0; k < fl1; k++) { const y = floorY(rec, k);
      boxOn(f, s, 0, y, y + 0.18, w, d, '#2a2c30');                                                         // slab
      planeOn(f, s, d, y + 0.18, y + 1.1, w, railGeo);                                 // glass rail
      for (let b = 0; b < 7; b++) boxOn(f, s - w / 2 + 0.25 + b * (w - 0.5) / 6, d + 0.25, y0, y1 + 0.4, 0.07, 0.07, '#1d1f22');   // the slatted screen
    }
    boxOn(f, s, 0, y1 + 0.2, y1 + 0.55, w + 0.85, d + 0.3, '#1d1f22');
  }
  const railGeo = [];

  // ================================================================== Union on Knox
  const UE = byId('knox-union-e'), UW = byId('knox-union-w'), UN = byId('knox-union-wn');
  if (UE && UW) {
    const sE = facing(UE, 0, 1)[0], wE = facing(UE, -1, 0)[0], sW = facing(UW, 0, 1)[0], wW = facing(UW, -1, 0)[0], eW = facing(UW, 1, 0)[0];
    for (const s of [7, 17.5, 27.5]) bays(UE, sE, s, 1, 7);
    for (const s of [12, 26, 40, 52]) bays(UE, wE, s, 1, 7);
    for (const s of [8, 20, 32]) bays(UW, sW, s, 1, 7);
    for (const s of [10, 24, 38]) bays(UW, wW, s, 1, 7);
    for (const s of [14, 34]) bays(UW, eW, s, 1, 7);
    // the vertical sign at the Knox / Sterling corner, and the gold "on Knox" plate under it
    const sg = plane(signTex('union', { w: 128, h: 512, vertical: true, font: 'bold 96px system-ui' }), 1.7, 9.5);
    const sEnd = wE.b[1] > wE.a[1] ? wE.L - 2.5 : 2.5;   // the Knox Road end of the Sterling Place face
    meshOn(sg, wE, sEnd, 1.4, floorY(UE, 4.4)); sg.rotation.y += Math.PI / 2;
    const plate = plane(signTex('on Knox', { w: 256, h: 96, bg: '#d6a43a', fg: '#ffffff', font: 'bold 54px system-ui' }), 1.9, 0.7);
    meshOn(plate, wE, sEnd, 1.4, floorY(UE, 4.4) - 5.2); plate.rotation.y += Math.PI / 2;
    // murals: sunflowers at the east loading door on Knox, more flowers at the west loading door
    const flowers = (bgc) => tex(512, 384, (g, w, h) => { g.fillStyle = bgc; g.fillRect(0, 0, w, h);
      const P = [['#f2c230', '#6b3d14', 120, 170, 95], ['#e8473f', '#5a2a10', 330, 150, 80], ['#f08ac0', '#8a2a5a', 430, 250, 60], ['#f2c230', '#6b3d14', 240, 270, 55]];
      g.strokeStyle = '#2f8a4a'; g.lineWidth = 14; for (const [, , x, y] of P) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 20, h); g.stroke(); }
      for (const [pet, mid, x, y, r] of P) { g.fillStyle = pet; for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42, r * 0.16, a, 0, Math.PI * 2); g.fill(); } g.fillStyle = mid; g.beginPath(); g.arc(x, y, r * 0.38, 0, Math.PI * 2); g.fill(); } });
    meshOn(plane(flowers('#3b6fb0'), 6.5, 3.9), sE, sE.L - 5, 0.06, UE.base + 2.0);
    meshOn(plane(flowers('#e0562e'), 6.5, 3.9), wW, 30, 0.06, UW.base + 2.0);
    meshOn(plane(signTex('EAST LOADING', { w: 256, h: 64, font: 'bold 34px system-ui' }), 1.6, 0.4), sE, sE.L - 9.4, 0.07, UE.base + 3.4);
    meshOn(plane(signTex('WEST LOADING', { w: 256, h: 64, font: 'bold 34px system-ui' }), 1.6, 0.4), wW, 34.4, 0.07, UW.base + 3.4);
    if (UN) { const n = facing(UN, -1, 0)[0]; if (n) for (const s of [5, 12]) bays(UN, n, s, 1, 7, 3.2, 0.8); }
  }

  // ================================================================== the Hub
  const HUB = byId('w1184662013');
  if (HUB) {
    const S = facing(HUB, 0, 1), E = facing(HUB, 1, 0, 6)[0], N = facing(HUB, 0, -1)[0];
    for (const f of S.slice(0, 2)) for (const s of [f.L * 0.3, f.L * 0.62]) balconies(HUB, f, s, 2, 7);
    if (N) for (const s of [N.L * 0.25, N.L * 0.55, N.L * 0.8]) balconies(HUB, N, s, 2, 7);
    // the penthouse balconies with their tall slatted frames, the rooftop terrace pergola and glass rail
    const roof = HUB.top + 0.7, top = facing(HUB, 0, 1)[0];
    for (const f of [S[0], E].filter(Boolean)) for (const s of [3, f.L - 3]) { boxOn(f, s, 0, floorY(HUB, 8) - 0.2, roof + 0.4, 3.6, 1.6, '#24262a');
      for (let b = 0; b < 9; b++) boxOn(f, s - 1.6 + b * 0.4, 1.7, floorY(HUB, 8) - 0.2, roof + 0.4, 0.06, 0.06, '#5a4a3a'); }
    const [bx0, bz0, bx1, bz1] = HUB.box, px0 = bx1 - 22, px1 = bx1 - 3, pz0 = bz0 + 4, pz1 = bz0 + 18;
    for (let x = px0; x <= px1; x += 4.75) for (const z of [pz0, pz1]) { const g = new THREE.BoxGeometry(0.2, 3.4, 0.2); g.translate(x, roof + 1.7, z); solid.push(paint(g, '#1d1f22')); }
    for (const z of [pz0, pz1]) { const g = new THREE.BoxGeometry(px1 - px0, 0.2, 0.2); g.translate((px0 + px1) / 2, roof + 3.4, z); solid.push(paint(g, '#1d1f22')); }
    for (let x = px0; x <= px1; x += 1.2) { const g = new THREE.BoxGeometry(0.12, 0.12, pz1 - pz0); g.translate(x, roof + 3.45, (pz0 + pz1) / 2); solid.push(paint(g, '#1d1f22')); }
    { const g = new THREE.BoxGeometry(px1 - px0 + 2, 0.15, pz1 - pz0 + 2); g.translate((px0 + px1) / 2, roof + 0.08, (pz0 + pz1) / 2); solid.push(paint(g, '#8a6a4c')); }   // deck boards
    // the H shield on the penthouse, the HUB sign over the door, the Maryland-flag mural at the corner
    const shield = tex(256, 300, (g, w, h) => { g.fillStyle = '#2e3135'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 16; g.beginPath(); g.moveTo(30, 30); g.lineTo(226, 30); g.lineTo(226, 170); g.quadraticCurveTo(226, 250, 128, 285); g.quadraticCurveTo(30, 250, 30, 170); g.closePath(); g.stroke(); g.fillStyle = '#fff'; g.font = 'bold 150px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 150); });
    if (top) meshOn(plane(shield, 2.6, 3.0), top, top.L * 0.85, 0.06, floorY(HUB, 8) + 1.6);
    if (E) meshOn(plane(shield, 2.6, 3.0), E, E.L * 0.5, 0.06, floorY(HUB, 8) + 1.6);
    if (top) meshOn(plane(signTex('HUB', { w: 256, h: 96, bg: '#2e3135', fg: '#f6e7b8', font: 'bold 70px system-ui' }), 2.2, 0.8), top, top.L * 0.45, 0.06, HUB.base + 3.6);
    const flag = tex(512, 512, (g, w, h) => { const q = (x, y, s, a, b) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(x + i * s / 6, y, s / 6, s); } for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) { g.fillStyle = b; g.fillRect(x + i * s / 6, y + j * s / 6, s / 6, s / 6); } };
      g.fillStyle = '#111'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#111' : '#f2b81c'; g.fillRect(i * w / 8, 0, w / 8, h); for (let j = 0; j < 8; j++) if ((i + j) % 2) { g.fillStyle = i % 2 ? '#f2b81c' : '#111'; g.fillRect(i * w / 8, j * h / 8, w / 8, h / 8); } }
      g.fillStyle = '#c8102e'; g.beginPath(); g.moveTo(260, 140); g.lineTo(420, 210); g.lineTo(350, 330); g.lineTo(230, 300); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(300, 210); g.lineTo(380, 240); g.lineTo(330, 290); g.closePath(); g.fill(); });
    if (E) meshOn(plane(flag, 5.5, 4.2), E, E.L * 0.25, 0.06, HUB.base + 2.2);
  }

  // ================================================================== Aspen Heights
  for (const id of ['w1301797596', 'w1184662014']) {
    const A = byId(id); if (!A || !A.grid) continue;
    const { fh, ww } = A.grid, wh = fh * 0.72, lv = A.grid.lv;
    // the red and yellow surrounds round some windows, a few lit cut-outs; the white outline lights along the top
    for (const f of faces(A)) {
      if (f.L < 6) continue;
      const cols = columns(A, f);
      cols.forEach((s, ci) => { for (let k = 2; k < lv - 1; k++) {
        const r = ((ci * 7 + k * 13 + id.length) % 11);
        if (r > 3) continue;
        const col = r % 2 ? '#c8202e' : '#f2b62a', yc = floorY(A, k) + fh * 0.52;
        const y0 = yc - wh / 2 - 0.3, y1 = yc + wh / 2 + 0.3, sd = (ci + k) % 2 ? 1 : -1;
        boxOn(f, s + sd * (ww / 2 + 0.3), 0, y0, y1, 0.5, 0.75, col);                                     // the deep coloured side fin
        boxOn(f, s - sd * (ww / 2 + 0.15), 0, y0, y1, 0.22, 0.6, '#f2f3f5');                               // the white frame round the rest
        boxOn(f, s, 0, y1 - 0.25, y1, ww + 0.8, 0.6, '#f2f3f5');
        boxOn(f, s, 0, y0, y0 + 0.25, ww + 0.8, 0.6, '#f2f3f5');
      } });
      boxOn(f, f.L / 2, 0, A.top + 0.3, A.top + 0.7, f.L, 0.3, null, glow);                        // outline light along the parapet
      boxOn(f, f.L / 2, 0, floorY(A, 2) - 0.1, floorY(A, 2) + 0.15, f.L, 0.2, null, glow);            // and over the brick base
    }
    // corner light frames, the sign and the bird mural on the street faces
    const st = facing(A, id === 'w1301797596' ? 0 : 0, id === 'w1301797596' ? 1 : -1, 6)[0] || faces(A)[0];
    for (const s of [2.2, st.L - 2.2]) { boxOn(st, s, 0.05, floorY(A, 2), A.top + 0.4, 0.18, 0.2, null, glow); }
    const sg = plane(signTex('ASPENHEIGHTS', { w: 96, h: 768, bg: '#5a5e68', vertical: true, font: 'bold 58px system-ui' }), 1.1, 13);
    meshOn(sg, st, st.L - 3.6, 0.1, floorY(A, 5));
    const bird = tex(256, 768, (g, w, h) => { g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, w, h); const leaf = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r * 0.45, -0.6, 0, Math.PI * 2); g.fill(); };
      for (let i = 0; i < 14; i++) leaf(40 + (i * 61) % 180, 60 + i * 50, 34, ['#c7472f', '#e3a538', '#2f5d3a', '#87a35a'][i % 4]);
      g.fillStyle = '#e07a1f'; g.beginPath(); g.ellipse(130, 360, 62, 44, -0.3, 0, Math.PI * 2); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.ellipse(95, 320, 40, 34, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(150, 360); g.lineTo(230, 420); g.lineTo(160, 395); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(85, 312, 6, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#5a3a20'; g.lineWidth = 10; g.beginPath(); g.moveTo(20, 420); g.lineTo(240, 460); g.stroke(); });
    if (id === 'w1301797596') meshOn(plane(bird, 4, 12), st, st.L * 0.45, 0.06, floorY(A, 5));
  }

  // ================================================================== College Park Towers
  const CPT = byId('w245394270'), CPT2 = byId('w245394203');
  for (const T of [CPT, CPT2].filter(Boolean)) {
    for (const f of facing(T, 0, 1).concat(facing(T, 0, -1))) { const cols = columns(T, f);
      for (const ci of [1, 4, cols.length - 5, cols.length - 2]) { const s = cols[ci]; if (s == null) continue;
        for (let k = 1; k < 6; k++) { const y = floorY(T, k); boxOn(f, s, 0, y - 0.05, y + 0.18, T.grid.bay * 0.95, 1.5, '#f1efe8'); planeOn(f, s, 1.5, y + 0.18, y + 1.15, T.grid.bay * 0.95, railGeo); boxOn(f, s, 1.45, y + 1.1, y + 1.18, T.grid.bay * 0.95, 0.06, '#f1efe8'); } } }
  }
  if (CPT) {
    const f = facing(CPT, 0, -1)[0], s = f.L / 2, y = CPT.base;
    for (const sd of [-4.2, -2.4, 2.4, 4.2]) { const g = new THREE.CylinderGeometry(0.32, 0.36, 3.6, 12); const [x, z] = at(f, s + sd, 3.6); g.translate(x, y + 1.8 + 0.6, z); solid.push(paint(g, '#efe7d6'));
      boxOn(f, s + sd, 3.0, y - 0.4, y + 0.6, 1.2, 1.2, '#8c8478'); }                                      // columns on stone piers
    boxOn(f, s, 0, y + 4.0, y + 4.9, 10.5, 4.6, '#efe7d6');                                                  // the entablature and porch roof
    const ped = new THREE.BufferGeometry(); { const [ax, az] = at(f, s - 5.25, 4.6), [bx, bz] = at(f, s + 5.25, 4.6), [cx, cz] = at(f, s, 4.6);
      ped.setAttribute('position', new THREE.Float32BufferAttribute([ax, y + 4.9, az, bx, y + 4.9, bz, cx, y + 7.0, cz], 3)); ped.computeVertexNormals(); }
    const pedM = new THREE.Mesh(ped, new THREE.MeshBasicMaterial({ color: '#efe7d6', side: THREE.DoubleSide })); group.add(pedM);
    const roofG = new THREE.BoxGeometry(11.2, 0.25, 4.9); roofG.rotateX(0); const r1 = roofG.clone(); r1.rotateZ(0.38); const r2 = roofG.clone(); r2.rotateZ(-0.38);
    for (const [g, sd] of [[r1, -1], [r2, 1]]) { g.scale(0.5, 1, 1); g.translate(sd * 2.6, 0, 0); g.rotateY(yawOf(f) + Math.PI / 2); const [x, z] = at(f, s, 2.3); g.translate(x, y + 5.9, z); solid.push(paint(g, '#7e7a72')); }
    meshOn(plane(signTex('COLLEGE PARK TOWERS', { w: 512, h: 96, bg: '#efe7d6', fg: '#3a3330', font: 'bold 44px Georgia' }), 5.6, 1.0), f, s, 4.65, y + 4.45);
    boxOn(f, s, 0, y, y + 0.15, 12, 6, '#cfc8ba');                                                         // the porch floor
  }

  // ================================================================== Terrapin Row
  const TR = ['r20447088', 'r20447089', 'w511269249', 'w511269725'].map(byId).filter(Boolean);
  for (const T of TR) for (const f of faces(T)) {
    if (f.L < 14) continue;
    for (let s = 6; s < f.L - 5; s += 19) { const w = Math.min(4.4, T.grid.bay * 1.4); boxOn(f, s, -0.02, floorY(T, 1), T.top + 0.7, w + 0.3, 0.3, '#3b3e44'); planeOn(f, s, 0.3, floorY(T, 1) + 0.2, T.top - 0.2, w - 0.2, glass, [2, T.grid.lv - 1]); }
  }
  const TRA = byId('r20447088'), TRB = byId('r20447089');
  if (TRA && TRB) {
    // the grand stair in the gap between the two blocks: stone flights either side of wide wooden bleacher seats
    const x0 = TRA.box[2] + 0.8, x1 = TRB.box[0] - 0.8, zA = Math.max(TRA.box[1], TRB.box[1]) + 4, zB = zA + 34, cx = (x0 + x1) / 2, W = x1 - x0;
    const hA = heightAt(cx, zA), hB = Math.max(hA + 4, heightAt(cx, zB)), n = 24;
    for (let i = 0; i < n; i++) { const z = zA + (zB - zA) * i / n, y = hA + (hB - hA) * (i + 1) / n, d = (zB - zA) / n;
      const wood = new THREE.BoxGeometry(W * 0.42, y - hA + 0.2, d); wood.translate(cx, (y + hA) / 2 - 0.1, z + d / 2); solid.push(paint(wood, i % 4 < 2 ? '#a0583a' : '#b06440'));
      for (const sd of [-1, 1]) { const st = new THREE.BoxGeometry(W * 0.27, y - hA + 0.2, d); st.translate(cx + sd * W * 0.35, (y + hA) / 2 - 0.1, z + d / 2); solid.push(paint(st, '#d8d4cc')); }
      if (i % 3 === 1) for (const sd of [-0.18, 0.18]) { const l = new THREE.BoxGeometry(0.25, 0.06, 0.12); l.translate(cx + sd * W, y + 0.02, z + d * 0.9); glow.push(l); }
    }
    for (const sd of [-1, 1]) { const g = new THREE.BoxGeometry(0.08, 0.08, zB - zA); g.rotateX(-Math.atan2(hB - hA, zB - zA)); g.translate(cx + sd * W * 0.21, (hA + hB) / 2 + 1.0, (zA + zB) / 2); solid.push(paint(g, '#9aa0a6')); }
    stairs = { x0: cx - W / 2, x1: cx + W / 2, zA, zB, hA, hB };
    const f = facing(TRB, 0, -1)[0]; if (f) meshOn(plane(signTex('TERRAPIN ROW', { w: 512, h: 96, bg: '#3b3e44', font: 'bold 60px system-ui' }), 5.2, 1.0), f, 5, 0.32, TRB.top - 1.2);
  }

  // ================================================================== Route 1 end: shopping center and the bars
  const SC = byId('w34068831');
  if (SC) { const f = facing(SC, 1, 0)[0];
    if (f) { boxOn(f, f.L / 2, 0, SC.base + 3.3, SC.base + 3.6, f.L, 2.6, '#6b5446');                   // the long canopy
      for (let s = 5; s < f.L - 3; s += 5.5) boxOn(f, s, 2.4, SC.base, SC.base + 3.3, 0.22, 0.22, '#3a332e');
      const shops = [['Ledo Pizza', '#c8102e'], ['Hanami', '#2b6a5a'], ['Cookout', '#d23a2c'], ['Smoothie Bar', '#3f8f4f'], ['Barbershop', '#2a4f8a'], ['Pho', '#a8572a'], ['Taqueria', '#e28a1d'], ['Bubble Tea', '#7a4fa0'], ['Laundromat', '#3a6f9a'], ['Wings', '#b8372b']];
      let s = 5, i = 0; while (s < f.L - 5) { const [nm, c] = shops[i++ % shops.length];
        meshOn(plane(signTex(nm, { w: 384, h: 80, bg: '#efe6d6', fg: c, font: 'bold 46px system-ui' }), 4.2, 0.85), f, s + 2.6, 0.08, SC.base + 4.6); s += 9.5; }
    }
    // the parking lot in front: painted stalls and some parked cars
    const lot = [316, 690, 356, 770], carC = ['#c9ccd1', '#2b2f36', '#8a1c22', '#e9e9e6', '#33507a', '#6b6f75'];
    let ci = 0;
    for (let z = lot[1] + 4; z < lot[3] - 3; z += 2.8) for (const x of [lot[0] + 4, lot[0] + 9.5, lot[2] - 9.5, lot[2] - 4]) {
      const y = heightAt(x, z);
      const ln = new THREE.BoxGeometry(5.2, 0.03, 0.1); ln.translate(x, y + 0.04, z - 1.4); solid.push(paint(ln, '#f1efe8'));
      ci++; if (((ci * 2654435761) >>> 0) % 100 < 38) { const c = carC[(ci * 7) % carC.length], car = [new THREE.BoxGeometry(4.3, 0.75, 1.8).translate(0, 0.65, 0), new THREE.BoxGeometry(2.3, 0.6, 1.6).translate(-0.2, 1.3, 0)];
        const g = paint(mergeGeometries(car), c); g.translate(x, y, z); solid.push(g);
        for (const wx of [-1.4, 1.3]) for (const wz of [-0.85, 0.85]) { const w = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10); w.rotateX(Math.PI / 2); w.translate(x + wx, y + 0.34, z + wz); solid.push(paint(w, '#18191b')); } }
    }
  }
  // ---------------------------------------------------------------- shared bits for the bars
  const umbrella = (x, z, y, col) => { const c = new THREE.ConeGeometry(1.5, 0.6, 8); c.translate(x, y + 2.5, z); solid.push(paint(c, col)); const p = new THREE.CylinderGeometry(0.04, 0.04, 2.5, 6); p.translate(x, y + 1.25, z); solid.push(paint(p, '#c9b48a')); };
  const table = (x, z, y) => { const t = new THREE.BoxGeometry(0.9, 0.05, 0.9); t.translate(x, y + 0.75, z); solid.push(paint(t, '#2a2a2c')); const l = new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6); l.translate(x, y + 0.37, z); solid.push(paint(l, '#1d1d1d'));
    for (const [dx, dz] of [[0.75, 0], [-0.75, 0]]) { const s = new THREE.BoxGeometry(0.42, 0.06, 0.42); s.translate(x + dx, y + 0.45, z + dz); solid.push(paint(s, '#1d1d1d')); const b = new THREE.BoxGeometry(0.06, 0.45, 0.42); b.translate(x + dx * 1.25, y + 0.7, z + dz); solid.push(paint(b, '#1d1d1d')); } };
  const fenceLine = (ax, az, bx, bz, y, h = 1.0, col = '#1d1d1d') => { const L = Math.hypot(bx - ax, bz - az), ang = -Math.atan2(bz - az, bx - ax);
    for (const hy of [h, h * 0.55, h * 0.15]) { const g = new THREE.BoxGeometry(L, 0.05, 0.05); g.rotateY(ang); g.translate((ax + bx) / 2, y + hy, (az + bz) / 2); solid.push(paint(g, col)); }
    for (let k = 0; k <= L; k += 1.8) { const g = new THREE.BoxGeometry(0.06, h, 0.06); g.translate(ax + (bx - ax) * k / L, y + h / 2, az + (bz - az) * k / L); solid.push(paint(g, col)); } };
  const bulbs = (ax, az, bx, bz, y, sag = 0.35) => { const L = Math.hypot(bx - ax, bz - az); for (let k = 0; k <= L; k += 0.9) { const b = new THREE.SphereGeometry(0.07, 6, 4); b.translate(ax + (bx - ax) * k / L, y - Math.sin(k / L * Math.PI) * sag, az + (bz - az) * k / L); glow.push(b); } };
  const glassBlock = tex(128, 128, (g, w, h) => { g.fillStyle = '#9aa3a5'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const gr = g.createRadialGradient(i * 32 + 16, j * 32 + 16, 2, i * 32 + 16, j * 32 + 16, 18); gr.addColorStop(0, '#dfe5e4'); gr.addColorStop(1, '#a9b4b5'); g.fillStyle = gr; g.fillRect(i * 32 + 2, j * 32 + 2, 28, 28); } });
  glassBlock.wrapS = glassBlock.wrapT = THREE.RepeatWrapping;

  // ================================================================== Terrapin's Turf (photos): white stucco, a gabled
  // entrance bay with an arched door and the big-T sign, the white patio wall with umbrellas and string lights, the
  // Maryland flag painted on the side wall
  const TT = byId('w93686051');
  if (TT) {
    const f = facing(TT, 0, 1, 3)[0] || faces(TT).sort((p, q) => q.n[1] - p.n[1])[0], s = f.L / 2, y = TT.base;
    boxOn(f, s, 0, y, y + 7.2, 5.4, 2.4, '#f6f4ee');                                                     // the entrance bay
    for (const sd of [-1, 1]) { const g = new THREE.BoxGeometry(3.3, 0.22, 2.9); g.rotateZ(-sd * 0.6); g.translate(sd * 1.38, 0, 0); g.rotateY(yawOf(f)); const [x, z] = at(f, s, 1.2); g.translate(x, y + 8.15, z); solid.push(paint(g, '#3d3a39')); }
    const gab = new THREE.BufferGeometry(); { const [ax, az] = at(f, s - 2.7, 2.42), [bx, bz] = at(f, s + 2.7, 2.42), [cx, cz] = at(f, s, 2.42);
      gab.setAttribute('position', new THREE.Float32BufferAttribute([ax, y + 7.2, az, bx, y + 7.2, bz, cx, y + 9.0, cz], 3)); gab.computeVertexNormals(); group.add(new THREE.Mesh(gab, new THREE.MeshBasicMaterial({ color: '#f6f4ee', side: THREE.DoubleSide }))); }
    const arch = tex(128, 192, (g, w, h) => { g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1b1d'; g.beginPath(); g.moveTo(14, h); g.lineTo(14, 64); g.arc(64, 64, 50, Math.PI, 0); g.lineTo(114, h); g.fill(); g.fillStyle = '#e9e5da'; g.fillRect(0, h - 8, w, 8); });
    meshOn(plane(arch, 2.6, 3.9), f, s, 2.43, y + 1.95);
    const turf = tex(256, 256, (g, w, h) => { g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, w, h); g.textBaseline = 'alphabetic'; g.lineWidth = 6; g.strokeStyle = '#1d1d1d';
      g.font = 'bold 120px Georgia'; g.fillStyle = '#c8102e'; g.strokeText('T', 20, 118); g.fillText('T', 20, 118); g.font = 'bold 40px Georgia'; g.fillStyle = '#7a3a12'; g.fillText("errapin's", 92, 108);
      g.font = 'bold 120px Georgia'; g.fillStyle = '#c8102e'; g.strokeText('T', 70, 238); g.fillText('T', 70, 238); g.font = 'bold 40px Georgia'; g.fillStyle = '#7a3a12'; g.fillText('urf', 142, 228); });
    meshOn(plane(turf, 3.0, 3.0), f, s, 2.43, y + 5.4);
    const win = tex(128, 64, (g, w, h) => { g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#2c3138'; g.fillRect(16, 10, 96, 46); g.fillStyle = '#f6f4ee'; g.fillRect(62, 10, 4, 46); });
    meshOn(plane(win, 2.4, 1.2), f, s, 2.43, y + 7.6);
    // the patio: a white wall along the sidewalk with a black railing on top, umbrellas, tables, string lights
    const pd = 3.4;
    const [ax, az] = at(f, -3, pd), [bx, bz] = at(f, f.L + 3, pd), [ex, ez] = at(f, s - 1.6, pd), [gx, gz] = at(f, s + 1.6, pd);
    for (const [p0x, p0z, p1x, p1z] of [[ax, az, ex, ez], [gx, gz, bx, bz]]) { const L = Math.hypot(p1x - p0x, p1z - p0z), wl = new THREE.BoxGeometry(L, 1.3, 0.35); wl.rotateY(-Math.atan2(p1z - p0z, p1x - p0x)); wl.translate((p0x + p1x) / 2, y + 0.45, (p0z + p1z) / 2); solid.push(paint(wl, '#f6f4ee')); fenceLine(p0x, p0z, p1x, p1z, y + 1.1, 0.7); }
    for (const sd of [-1, 1]) { const [px, pz] = at(f, s + sd * 1.8, pd); const g = new THREE.BoxGeometry(0.7, 2.0, 0.7); g.translate(px, y + 0.8, pz); solid.push(paint(g, '#f6f4ee')); }
    for (const [k, col] of [[0.18, '#2d6bb5'], [0.82, '#3f9a7a']]) { const [ux, uz] = at(f, f.L * k, 1.7); umbrella(ux, uz, y, col); table(ux, uz, y); }
    { const [p, q] = [at(f, 0.3, 0.2), at(f, f.L - 0.3, 0.2)], [p2, q2] = [at(f, 0.3, pd), at(f, f.L - 0.3, pd)]; bulbs(p[0], p[1], p2[0], p2[1], y + 3.4); bulbs(q[0], q[1], q2[0], q2[1], y + 3.4); bulbs(p2[0], p2[1], q2[0], q2[1], y + 3.2, 0.5); }
    // the Maryland flag on the west side wall
    const w = facing(TT, -1, 0, 3)[0];
    const md = tex(512, 340, (g, W, H) => { const q = (x0, y0, w, h) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#111' : '#f2b81c'; g.fillRect(x0 + i * w / 6, y0, w / 6, h); } g.save(); g.beginPath(); g.moveTo(x0, y0 + h); g.lineTo(x0 + w, y0); g.lineTo(x0 + w, y0 + h); g.closePath(); g.clip(); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#f2b81c' : '#111'; g.fillRect(x0 + i * w / 6, y0, w / 6, h); } g.restore(); };
      const c = (x0, y0, w, h) => { g.fillStyle = '#fff'; g.fillRect(x0, y0, w, h); g.fillStyle = '#c8102e'; g.fillRect(x0 + w * 0.4, y0, w * 0.2, h); g.fillRect(x0, y0 + h * 0.4, w, h * 0.2); g.fillStyle = '#fff'; g.fillRect(x0 + w * 0.44, y0 + h * 0.15, w * 0.12, h * 0.7); g.fillStyle = '#c8102e'; g.fillRect(x0 + w * 0.47, y0 + h * 0.15, w * 0.06, h * 0.7); };
      q(0, 0, W / 2, H / 2); c(W / 2, 0, W / 2, H / 2); c(0, H / 2, W / 2, H / 2); q(W / 2, H / 2, W / 2, H / 2); });
    if (w) meshOn(plane(md, 7, 4.6), w, w.L * 0.72, 0.06, y + 2.8);
  }

  // ================================================================== Cornerstone Grill & Loft (photos): painted grey
  // brick, two storeys, the rounded corner on Knox with glass block below, a dark band along the top, black awnings,
  // the open bar window, the red sign, a railed sidewalk patio on Route 1, and the mural on the Knox side
  const CS = byId('w93686233');
  if (CS && CS.grid) {
    const y = CS.base, fh = CS.grid.fh, [cx, cz] = CORNER.c, r = CORNER.r;
    const arcG = new THREE.CylinderGeometry(r + 0.04, r + 0.04, fh, 14, 1, true, Math.PI, Math.PI / 2); const uv = arcG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 1.6);
    arcG.translate(cx, y + fh / 2, cz); group.add(new THREE.Mesh(arcG, new THREE.MeshBasicMaterial({ map: glassBlock })));
    const ring2 = (h0, h1, col) => { const g = new THREE.CylinderGeometry(r + 0.06, r + 0.06, h1 - h0, 14, 1, true, Math.PI, Math.PI / 2); g.translate(cx, y + (h0 + h1) / 2, cz); solid.push(paint(g, col)); };
    ring2(fh, fh + 0.12, '#2b2d31'); ring2(fh * 1.55, fh * 1.55 + 0.1, '#5d636b');                         // the thin dark lines round the curve
    const front = facing(CS, -1, 0, 3)[0], side = facing(CS, 0, -1, 3)[0];
    if (front) {
      const sEnd = front.b[1] > front.a[1] ? (u => front.L - u) : (u => u);                                  // measured from the Route 1 / south end
      const cols = columns(CS, front);
      boxOn(front, sEnd(6.4), 0, y + fh - 0.75, y + fh - 0.45, 4.2, 1.4, '#151618');                         // awning over the open window
      boxOn(front, sEnd(2.0), 0, y + fh - 0.5, y + fh - 0.2, 3.2, 2.2, '#151618');                           // the entrance canopy
      const sign = tex(512, 192, (g, w, h) => { g.fillStyle = '#4a4d53'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.font = 'bold 92px Impact, system-ui'; g.fillStyle = '#e8262c'; g.strokeStyle = '#7a0d10'; g.lineWidth = 4; g.fillText('CORNERSTONE', w / 2, 98); g.strokeText('CORNERSTONE', w / 2, 98); g.font = 'bold 40px Georgia'; g.fillStyle = '#f2c230'; g.fillText('GRILL & LOFT', w / 2, 160); g.fillRect(40, 140, 70, 8); g.fillRect(w - 110, 140, 70, 8); });
      meshOn(plane(sign, 4.0, 1.5), front, sEnd(2.6), 0.12, y + fh + 1.0);
      for (const s of cols.filter((_, i) => i % 2 === 0)) { const g = new THREE.BoxGeometry(1.9, 0.08, 0.9); g.rotateX(0.45); g.rotateY(yawOf(front)); const [x, z] = at(front, s, 0.45); g.translate(x, y + fh * 1.88, z); solid.push(paint(g, '#151618')); }
      // the patio on the sidewalk: black railings, tables, a blue umbrella
      const pd = 4.2, [ax, az] = at(front, sEnd(0.3), 0.1), [bx, bz] = at(front, sEnd(0.3), pd), [ex, ez] = at(front, sEnd(front.L - 2), pd), [gx, gz] = at(front, sEnd(front.L - 2), 0.1);
      fenceLine(ax, az, bx, bz, y); fenceLine(bx, bz, ex, ez, y); fenceLine(ex, ez, gx, gz, y);
      for (const u of [4.2, 7.2]) { const [tx, tz] = at(front, sEnd(u), 2.2); table(tx, tz, y); }
      { const [ux, uz] = at(front, sEnd(1.4), 2.6); umbrella(ux, uz, y, '#1f4fb0'); }
    }
    if (side) {   // the mural on the Knox side: the Maryland flag in a ring, a frothy mug, the name
      const mural = tex(512, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.save(); g.beginPath(); g.arc(256, 256, 190, 0, Math.PI * 2); g.clip();
        for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#111' : '#f2b81c'; g.fillRect(66 + i * 47.5, 66, 47.5, 190); } g.fillStyle = '#fff'; g.fillRect(256, 66, 190, 190); g.fillRect(66, 256, 190, 190); g.fillStyle = '#c8102e'; g.fillRect(330, 66, 40, 190); g.fillRect(256, 140, 190, 40); g.fillRect(140, 256, 40, 190); g.fillRect(66, 330, 190, 40);
        for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f2b81c' : '#111'; g.fillRect(256 + i * 23.75, 256, 23.75, 190); } g.restore();
        g.lineWidth = 10; g.strokeStyle = '#1d2a45'; g.beginPath(); g.arc(256, 256, 192, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#f5d24a'; g.strokeStyle = '#333'; g.lineWidth = 6; g.fillRect(170, 200, 150, 190); g.strokeRect(170, 200, 150, 190); g.beginPath(); g.arc(325, 290, 40, -Math.PI / 2, Math.PI / 2); g.stroke();
        g.fillStyle = '#fff'; for (const [x, yy, rr] of [[190, 195, 30], [235, 185, 36], [285, 192, 32]]) { g.beginPath(); g.arc(x, yy, rr, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#1d2a45'; g.font = 'bold 30px Georgia'; g.textAlign = 'center'; g.fillText('CORNERSTONE', 245, 300); g.font = 'bold 18px Georgia'; g.fillText('EST 1997', 245, 330); });
      meshOn(plane(mural, 6.2, 6.2, { transparent: true }), side, side.L * 0.55, 0.06, y + fh + 1.6);
      const words = (t) => tex(512, 96, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#2a3245'; g.font = 'bold 72px Georgia'; g.textAlign = 'center'; g.fillText(t, w / 2, 74); });
      meshOn(plane(words('CORNERSTONE'), 5.6, 1.05, { transparent: true }), side, side.L * 0.55, 0.07, y + fh + 5.1);
      meshOn(plane(words('GRILL & LOFT'), 5.6, 1.05, { transparent: true }), side, side.L * 0.55, 0.07, y + fh - 1.85);
      boxOn(side, side.L * 0.55, 0, y + 0.5, y + 0.95, 12, 1.0, '#26272a');                                   // the ledge people sit on
    }
  }

  // ================================================================== R.J. Bentley's Filling Station (photos): red
  // board-and-batten siding on a brick base, a brown shingle roof sloping down to the street with skylights, the
  // gabled entrance with French doors and the oval sign, open windows under green awnings with a white zigzag trim
  const RJ = byId('w34068961');
  if (RJ) {
    const y = RJ.base, H = 4.3, R = RJ.rings[0];
    const boards = tex(128, 128, (g, w, h) => { g.fillStyle = '#9c2a20'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(i * 16, 0, 3, h); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(i * 16 + 3, 0, 4, h); } });
    boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
    const wallM = new THREE.MeshBasicMaterial({ map: boards }), brickTop = 0.75, bw = [];
    const front = facing(RJ, -1, 0, 3)[0];
    for (const f of faces(RJ)) { const top = f === front ? H : H + 1.3;
      bw.push(planeOn(f, f.L / 2, 0.02, y + brickTop, y + top, f.L, [], [f.L / 2, (top - brickTop) / 2]));
      boxOn(f, f.L / 2, -0.15, y - 0.5, y + brickTop, f.L + 0.2, 0.2, '#8a4a36'); }
    group.add(new THREE.Mesh(mergeGeometries(bw.map(g => g.toNonIndexed())), wallM));
    // roof: flat white membrane behind, a shingle slope down to the street front, skylights on it
    const ring = R.map(([x, z]) => new THREE.Vector2(x, z)); { const sh = new THREE.ShapeGeometry(new THREE.Shape(ring)); sh.rotateX(Math.PI / 2); sh.translate(0, y + H + 1.3, 0); solid.push(paint(sh, '#e9e6de')); }
    if (front) {
      const [ax, az] = front.a, [bx, bz] = front.b, ix = -front.n[0] * 5, iz = -front.n[1] * 5;
      const sl = new THREE.BufferGeometry(); sl.setAttribute('position', new THREE.Float32BufferAttribute([ax + front.n[0] * 0.6, y + H - 0.2, az + front.n[1] * 0.6, bx + front.n[0] * 0.6, y + H - 0.2, bz + front.n[1] * 0.6, bx + ix, y + H + 1.35, bz + iz, ax + front.n[0] * 0.6, y + H - 0.2, az + front.n[1] * 0.6, bx + ix, y + H + 1.35, bz + iz, ax + ix, y + H + 1.35, az + iz], 3)); sl.computeVertexNormals();
      group.add(new THREE.Mesh(sl, new THREE.MeshBasicMaterial({ color: '#8b6447', side: THREE.DoubleSide })));
      for (let s = front.L * 0.42; s < front.L - 1.5; s += 2.4) { const g = new THREE.BoxGeometry(1.1, 0.12, 0.7); g.rotateX(0.3); g.rotateY(yawOf(front)); const [x, z] = at(front, s, -2.2); g.translate(x, y + H + 0.82, z); solid.push(paint(g, '#a9c3cf')); }
      // the entrance gable
      const gs = front.L * 0.2;
      boxOn(front, gs, 0, y, y + H + 0.6, 5.2, 0.9, '#962820');
      const gab = new THREE.BufferGeometry(); { const [px, pz] = at(front, gs - 2.6, 0.92), [qx, qz] = at(front, gs + 2.6, 0.92), [mx, mz] = at(front, gs, 0.92);
        gab.setAttribute('position', new THREE.Float32BufferAttribute([px, y + H + 0.6, pz, qx, y + H + 0.6, qz, mx, y + H + 2.0, mz], 3)); gab.computeVertexNormals(); group.add(new THREE.Mesh(gab, new THREE.MeshBasicMaterial({ color: '#962820', side: THREE.DoubleSide }))); }
      const doors = tex(256, 160, (g, w, h) => { g.fillStyle = '#962820'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1412'; g.fillRect(40, 20, 176, 140); for (const x0 of [20, 196]) { g.fillStyle = '#8a5a34'; g.fillRect(x0, 22, 40, 138); g.fillStyle = '#2a3036'; for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) g.fillRect(x0 + 4 + i * 17, 26 + j * 22, 14, 18); } });
      meshOn(plane(doors, 4.2, 2.6), front, gs, 0.93, y + 1.3);
      const oval = tex(384, 320, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f4f0e2'; g.strokeStyle = '#2d6b3e'; g.lineWidth = 10; g.beginPath(); g.ellipse(192, 180, 130, 130, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#8b6447'; g.beginPath(); g.roundRect(20, 60, 344, 90, 30); g.fill(); g.fillStyle = '#2d6b3e'; g.font = 'italic bold 70px Georgia'; g.textAlign = 'center'; g.fillText("RJ Bentley's", 192, 128);
        g.fillStyle = '#2d6b3e'; g.font = 'bold 34px Georgia'; g.fillText('FILLING', 192, 205); g.fillText('STATION', 192, 245); g.font = '18px Georgia'; g.fillText('College Park Md.  Est. 1978', 192, 285); });
      meshOn(plane(oval, 3.6, 3.0, { transparent: true }), front, gs, 1.0, y + H + 1.2);
      // the open windows under green awnings with the white zigzag trim
      const openW = tex(256, 128, (g, w, h) => { g.fillStyle = '#962820'; g.fillRect(0, 0, w, h); g.fillStyle = '#efe7d4'; g.fillRect(10, 8, w - 20, h - 16); g.fillStyle = '#2a2420'; g.fillRect(10, 70, w - 20, 50); g.fillStyle = '#e1b52a'; g.beginPath(); g.ellipse(70, 40, 30, 14, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#3a4a7a'; g.beginPath(); g.arc(140, 40, 18, 0, Math.PI * 2); g.fill(); });
      const awn = tex(256, 64, (g, w, h) => { g.fillStyle = '#1f6b46'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; for (let x = 0; x < w; x += 16) { g.fillRect(x, 44, 8, 4); g.fillRect(x + 8, 50, 8, 4); g.fillRect(x + 6, 44, 2, 10); g.fillRect(x + 14, 44, 2, 10); } });
      for (const k of [0.55, 0.85]) { const s = front.L * k;
        meshOn(plane(openW, 5.4, 2.4), front, s, 0.04, y + 2.1);
        const a = plane(awn, 5.8, 1.1); meshOn(a, front, s, 0.55, y + 3.5); a.rotation.x = -0.55; a.rotation.order = 'YXZ'; }
      for (const s of [gs - 3.2, gs + 3.2, front.L * 0.7]) { const l = new THREE.BoxGeometry(0.22, 0.38, 0.22); const [x, z] = at(front, s, 0.2); l.translate(x, y + 2.9, z); glow.push(l); }
    }
  }

  // merge
  if (solid.length) { const m = new THREE.Mesh(mergeGeometries(solid.map(g => g.index ? g.toNonIndexed() : g)), mat); m.castShadow = true; group.add(m); }
  if (glass.length) group.add(new THREE.Mesh(mergeGeometries(glass.map(g => g.index ? g.toNonIndexed() : g)), glassMat));
  if (railGeo.length) group.add(new THREE.Mesh(mergeGeometries(railGeo.map(g => g.index ? g.toNonIndexed() : g)), railMat));
  if (glow.length) group.add(new THREE.Mesh(mergeGeometries(glow.map(g => { g.deleteAttribute?.('color'); return g.index ? g.toNonIndexed() : g; })), lightMat));
  // walking up the Terrapin Row stair
  const stairAt = (x, z) => stairs && x > stairs.x0 && x < stairs.x1 && z > stairs.zA && z < stairs.zB ? stairs.hA + (stairs.hB - stairs.hA) * Math.ceil((z - stairs.zA) / (stairs.zB - stairs.zA) * 24) / 24 : null;
  return { group, stairAt };
}
