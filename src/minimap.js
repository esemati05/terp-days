// minimap.js: the map painted once into a canvas from the same data and palette; each frame only a rotated crop
// is blitted, plus markers and the player arrow.
import { palette } from './look.js';
import { toPts } from './geom.js';

export function createMinimap(data, field, el) {
  const S = 1.2, W = Math.ceil(field.W * S), H = Math.ceil(field.D * S);
  const map = document.createElement('canvas'); map.width = W; map.height = H;
  const c = map.getContext('2d');
  const X = x => (x - field.x0) * S, Z = z => (z - field.z0) * S;
  c.fillStyle = palette.ground; c.fillRect(0, 0, W, H);
  const fill = (rings, col) => { c.fillStyle = col; c.beginPath(); for (const r of rings) { const p = toPts(r); c.moveTo(X(p[0][0]), Z(p[0][1])); for (const q of p) c.lineTo(X(q[0]), Z(q[1])); c.closePath(); } c.fill('evenodd'); };
  for (const k of ['grass', 'park', 'wood', 'pitch', 'paving', 'water']) for (const a of data.areas) if (a.k === k) fill(a.rings, palette[k]);
  c.lineCap = c.lineJoin = 'round';
  for (const p of data.paths) { const q = toPts(p.p); c.strokeStyle = p.k === 'road' ? '#57524e' : '#c9a58e'; c.lineWidth = Math.max(1.2, p.w * S); c.beginPath(); c.moveTo(X(q[0][0]), Z(q[0][1])); for (const r of q) c.lineTo(X(r[0]), Z(r[1])); c.stroke(); }
  for (const b of data.buildings) fill(b.rings, '#7a3a2b');

  const view = el.getContext('2d'), size = el.width, zoom = 1.25;
  function draw(px, pz, camYaw, yaw, markers) {
    view.save();
    view.clearRect(0, 0, size, size);
    view.beginPath(); view.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); view.clip();
    view.translate(size / 2, size / 2); view.rotate(camYaw); view.scale(zoom, zoom);
    view.drawImage(map, -X(px), -Z(pz));
    const dot = (x, z, col, r) => { view.fillStyle = col; view.beginPath(); view.arc(X(x) - X(px), Z(z) - Z(pz), r, 0, 6.283); view.fill(); };
    for (const [x, z] of markers.limes) dot(x, z, '#5fcf3a', 2.2);
    for (const [x, z] of markers.items) dot(x, z, '#ffd27a', 2.4);
    dot(...markers.testudo, '#e2bf63', 4); dot(...markers.testudo, '#3b2a20', 1.6);
    view.restore();
    // player arrow (map is rotated so the camera's forward is up)
    view.save(); view.translate(size / 2, size / 2); view.rotate(camYaw - yaw);
    view.fillStyle = '#b23a2e'; view.strokeStyle = '#f4ead5'; view.lineWidth = 2;
    view.beginPath(); view.moveTo(0, -8); view.lineTo(6, 6); view.lineTo(0, 3); view.lineTo(-6, 6); view.closePath(); view.fill(); view.stroke();
    view.restore();
  }
  return { draw };
}
