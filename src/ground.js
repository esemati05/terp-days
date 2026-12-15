// ground.js: paint land cover into one canvas texture that the terrain shader samples in world space.
//
// Order matters (later paints over earlier): base ground, lawns and parks, woods, pitches, paving, water, then roads,
// paths and steps as round-capped strokes of their real width. Variation at two scales (big soft patches, small dabs)
// keeps large lawns from reading as flat fills. A second, coarse mask (1 px per metre) records where trees must not
// grow (paths, roads, water, pitches, paving); trees.js asks it through blocked(x, z).
import * as THREE from 'three';
import { palette } from './look.js';
import { toPts, rng } from './geom.js';

const AREA_ORDER = ['grass', 'park', 'wood', 'pitch', 'court', 'sand', 'paving', 'water', 'gravel', 'asphalt', 'concrete', 'stone', 'stairs', 'brick', 'plaza', 'crosswalk'];
const NO_TREES = new Set(['pitch', 'court', 'sand', 'paving', 'water', 'gravel', 'asphalt', 'concrete', 'stone', 'stairs', 'brick', 'plaza', 'crosswalk']);
const EXTRA = { sand: '#d9c08f', asphalt: '#6b6866', stone: '#c4bcae', stairs: '#c9bfae', gravel: '#bfae92', court: '#8a6a52', crosswalk: '#e8e2d6' };

const bb = f => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); } return [x0, z0, x1, z1]; };
function paint(ctx, data, field, s, mask, paths = true) {
  const { x0, z0 } = field, X = x => (x - x0) * s, Z = z => (z - z0) * s;
  const ring = r => { ctx.moveTo(X(r[0][0]), Z(r[0][1])); for (const p of r) ctx.lineTo(X(p[0]), Z(p[1])); ctx.closePath(); };
  for (const k of AREA_ORDER) {
    if (mask && !NO_TREES.has(k)) continue;
    ctx.fillStyle = mask ? '#fff' : palette[k] || EXTRA[k];
    for (const a of data.areas) if (a.k === k) {
      ctx.beginPath(); a.rings.map(toPts).forEach(ring); ctx.fill('evenodd');
      if (!mask && a.rings_pattern) { // radial brick: concentric courses round the sundial
        const [cx, cz] = a.rings_pattern; ctx.save(); ctx.clip('evenodd'); ctx.strokeStyle = k === 'plaza' ? 'rgba(150,80,60,0.35)' : 'rgba(70,30,20,0.28)'; ctx.lineWidth = Math.max(0.6, (k === 'plaza' ? 0.25 : 0.07) * s);
        for (let r = 0.5; r < 24; r += k === 'plaza' ? 3.5 : 0.45) { ctx.beginPath(); ctx.arc(X(cx), Z(cz), r * s, 0, 6.283); ctx.stroke(); }
        ctx.restore();
      } else if (!mask && k === 'stairs') { // treads: fine lines across
        ctx.save(); ctx.clip('evenodd'); ctx.strokeStyle = 'rgba(60,50,40,0.25)'; ctx.lineWidth = Math.max(0.5, 0.04 * s);
        for (let y = 0; y < ctx.canvas.height; y += Math.max(1, 0.32 * s)) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(ctx.canvas.width, y); ctx.stroke(); }
        ctx.restore();
      } else if (!mask && k === 'concrete' && a.umd) { // sidewalk joints, about every 1.5 m
        ctx.save(); ctx.clip('evenodd'); ctx.strokeStyle = 'rgba(80,70,60,0.12)'; ctx.lineWidth = Math.max(0.5, 0.03 * s); const [bx0, bz0, bx1, bz1] = bb(a.rings[0]);
        for (let x = bx0; x < bx1; x += 1.5) { ctx.beginPath(); ctx.moveTo(X(x), Z(bz0)); ctx.lineTo(X(x), Z(bz1)); ctx.stroke(); }
        for (let z = bz0; z < bz1; z += 1.5) { ctx.beginPath(); ctx.moveTo(X(bx0), Z(z)); ctx.lineTo(X(bx1), Z(z)); ctx.stroke(); }
        ctx.restore();
      } else if (!mask && k === 'brick') { // brick courses
        ctx.save(); ctx.clip('evenodd'); ctx.strokeStyle = 'rgba(70,30,20,0.18)'; ctx.lineWidth = Math.max(0.5, 0.05 * s);
        for (let y = 0; y < ctx.canvas.height; y += Math.max(1.5, 0.45 * s)) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(ctx.canvas.width, y); ctx.stroke(); }
        ctx.restore();
      }
    }
  }
  if (!paths) return;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const k of ['road', 'path', 'steps']) {
    ctx.strokeStyle = mask ? '#fff' : palette[k];
    for (const p of data.paths) if (p.k === k && !p.hide) {
      const pts = toPts(p.p);
      ctx.lineWidth = (p.w + (mask ? 2 : 0)) * s;
      ctx.beginPath(); ctx.moveTo(X(pts[0][0]), Z(pts[0][1]));
      for (const q of pts) ctx.lineTo(X(q[0]), Z(q[1]));
      ctx.stroke();
    }
  }
}

export function paintGround(data, field, renderer) {
  const s = Math.min(2, 4096 / Math.max(field.W, field.D)); // pixels per metre
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(field.W * s); canvas.height = Math.ceil(field.D * s);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = palette.ground; ctx.fillRect(0, 0, canvas.width, canvas.height);
  paint(ctx, data, field, s, false);
  const r = rng(1);
  // fall leaf litter: drifts of fallen leaves under trees and in loose patches across lawns
  const X = x => (x - field.x0) * s, Z = z => (z - field.z0) * s, L = palette.leaves;
  const dab = (x, z, rad, n, alpha) => {
    for (let k = 0; k < n; k++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * rad;
      ctx.fillStyle = L[Math.floor(r() * L.length)]; ctx.globalAlpha = alpha * (0.5 + r() * 0.5);
      ctx.beginPath(); ctx.ellipse(X(x + Math.cos(a) * d), Z(z + Math.sin(a) * d), (0.18 + r() * 0.25) * s, (0.1 + r() * 0.12) * s, r() * 3, 0, 6.283); ctx.fill();
    }
  };
  for (let i = 0; i < data.trees.length; i += 2) dab(data.trees[i], data.trees[i + 1], 5.5, 90, 0.75);
  for (const a of data.areas) if (a.k === 'grass' || a.k === 'park' || a.k === 'wood') {
    const f = a.rings[0]; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); z0 = Math.min(z0, f[i + 1]); z1 = Math.max(z1, f[i + 1]); }
    const n = Math.min(400, (x1 - x0) * (z1 - z0) / 220);
    ctx.save(); ctx.beginPath(); for (const ring of a.rings) { const p = toPts(ring); ctx.moveTo(X(p[0][0]), Z(p[0][1])); for (const q of p) ctx.lineTo(X(q[0]), Z(q[1])); ctx.closePath(); } ctx.clip('evenodd');
    for (let k = 0; k < n; k++) dab(x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), 3 + r() * 4, 25, 0.5);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // variation: big soft patches, then small dabs, both faint so the palette still reads
  for (let i = 0; i < canvas.width * canvas.height / 9000; i++) {
    const x = r() * canvas.width, y = r() * canvas.height, rad = (8 + r() * 30) * s;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,240,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < canvas.width * canvas.height / 120; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.035)';
    ctx.fillRect(r() * canvas.width, r() * canvas.height, 1 + r() * 2 * s, 1 + r() * 2 * s);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  // tree mask, 1 px per metre
  const m = document.createElement('canvas');
  m.width = Math.ceil(field.W); m.height = Math.ceil(field.D);
  const mc = m.getContext('2d', { willReadFrequently: true });
  paint(mc, data, field, 1, true);
  const px = mc.getImageData(0, 0, m.width, m.height).data;
  const blocked = (x, z) => {
    const i = Math.floor(x - field.x0), j = Math.floor(z - field.z0);
    return i < 0 || j < 0 || i >= m.width || j >= m.height || px[(j * m.width + i) * 4] > 127;
  };
  // a second mask without walks: real (LiDAR) trees may stand beside a walk with their crown over it
  const m2 = document.createElement('canvas'); m2.width = m.width; m2.height = m.height;
  const mc2 = m2.getContext('2d', { willReadFrequently: true }); paint(mc2, data, field, 1, true, false);
  const px2 = mc2.getImageData(0, 0, m2.width, m2.height).data;
  const hardBlocked = (x, z) => { const i = Math.floor(x - field.x0), j = Math.floor(z - field.z0); return i < 0 || j < 0 || i >= m2.width || j >= m2.height || px2[(j * m2.width + i) * 4] > 127; };
  const onRoad = (x, z) => blocked(x, z) && !hardBlocked(x, z);
  return { texture: tex, blocked, hardBlocked, onRoad };
}
