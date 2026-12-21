// buildings.js: every ordinary building, extruded from its OSM footprint.
//
// - Each building stands on a level pad: the median ground height along its outline. Walls start below the lowest
//   ground point so nothing floats on a slope; facade details are measured from the pad so doors and floors line up.
// - Flat roofs get a parapet. roof:shape gabled / hipped / pyramidal get a simple pitched roof over the footprint's
//   minimum-area rectangle (only when the footprint is close to that rectangle; otherwise flat).
// - Everything is batched into ~250 m chunks: one merged geometry and one draw call per chunk, all sharing ONE
//   ShaderMaterial. The shader draws windows, floor lines, a base course and a cornice band from per-vertex attributes
//   (no textures, no extra geometry), and fades the detail out with distance before it can shimmer.
// - Landmark ids (src/landmarks/) are skipped here; they still collide via their footprint.
import * as THREE from 'three';
import { U, LIGHT, FOG, palette } from './look.js';
import { toPts, hash, area, Grid } from './geom.js';
import { styleFor } from './styles.js';

const CHUNK = 250;
const SMALL = new Set(['house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'shed', 'garage', 'hut', 'cabin']);

// Per vertex: position, normal, color, aFac (u along the wall, v above the pad, wall top above the pad, kind),
// aStyle (floor height, window width, bay width, span of whole bays). kind 0 = roof, 1 = facade, 2 = plain wall.
class Batch {
  constructor() { this.P = []; this.N = []; this.C = []; this.F = []; this.S = []; this.W = []; this.win = [0, 0, 0, 0]; }
  tri(verts, n, col, fac = [], style = NO_STYLE) { // verts: [[x, y, z], [u, v]?]
    for (const [p, uv] of verts) {
      this.P.push(...p); this.N.push(...n); this.C.push(...col);
      this.F.push(uv ? uv[0] : 0, uv ? uv[1] : 0, fac[0] ?? 0, fac[1] ?? 0); this.S.push(...style); this.W.push(...this.win);
    }
  }
  quad(a, b, c, d, n, col, fac, style) { this.tri([a, b, c, a, c, d], n, col, fac, style); }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('aFac', new THREE.Float32BufferAttribute(this.F, 4));
    g.setAttribute('aStyle', new THREE.Float32BufferAttribute(this.S, 4));
    g.setAttribute('aWin', new THREE.Float32BufferAttribute(this.W, 4));
    g.computeBoundingSphere();
    return new THREE.Mesh(g, material);
  }
}
const NO_STYLE = [3.6, 0, 1, 0];
const rgb = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };

const signed = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

// Outward wall normal of edge a->b (outer rings are counter-clockwise in x/z, holes the other way; fetch_campus.py
// orients them), so this points away from the solid for both.
const outward = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; return [dz / L, 0, -dx / L]; };

// Miter-offset a ring by d metres toward its solid side.
function inset(r, d) {
  return r.map((p, i) => {
    const n1 = outward(r[(i - 1 + r.length) % r.length], p), n2 = outward(p, r[(i + 1) % r.length]);
    let mx = n1[0] + n2[0], mz = n1[2] + n2[2]; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = d / Math.max(0.5, mx * n1[0] + mz * n1[2]);
    return [p[0] - mx * k, p[1] - mz * k];
  });
}

// Walls of one ring from y0 to y1. Window bays are centred on each wall, so corners never cut a window in half.
// Walls are cut into pieces of at most ~8 m. On a slope each piece shifts its facade grid by whole floors so the
// first row of windows starts at the ground there: the uphill side shows fewer storeys, the downhill side an extra
// one, as hillside buildings really do, and no window is ever half sunk in the lawn. (groundAt is set per build.)
let groundAt = null;
function walls(B, r, y0, y1, base, top, col, kind, style) {
  const bay = style[2], fh = style[0] || 3.8;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.05) continue;
    const count = Math.max(0, Math.floor((L - 1) / bay)), o = (L - count * bay) / 2, st = [style[0], style[1], bay, count * bay];
    const n = kind === 1 && groundAt ? Math.max(1, Math.ceil(L / 8)) : 1, out = outward(a, b);
    for (let k = 0; k < n; k++) {
      const f0 = k / n, f1 = (k + 1) / n, p0 = [a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0], p1 = [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1];
      let sh = 0;
      if (n > 1 || (kind === 1 && groundAt)) {
        const g = Math.max(groundAt(...p0), groundAt(...p1), groundAt((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2));
        sh = Math.ceil((g - base - 0.35) / fh) * fh;            // whole floors: rows stay aligned round the building
        if (sh > 0 && base + sh > y1 - 1) sh = 0;               // a wall that is all below grade: leave it
      }
      const v0 = y0 - base - sh, v1 = y1 - base - sh;
      B.quad([[p0[0], y0, p0[1]], [L * f0 - o, v0]], [[p1[0], y0, p1[1]], [L * f1 - o, v0]], [[p1[0], y1, p1[1]], [L * f1 - o, v1]], [[p0[0], y1, p0[1]], [L * f0 - o, v1]],
        out, col, [top - sh, kind], st);
    }
  }
}

function cap(B, rings, y, col) {
  const V = THREE.Vector2, contour = rings[0].map(p => new V(p[0], p[1])), holes = rings.slice(1).map(r => r.map(p => new V(p[0], p[1])));
  const all = [contour, ...holes].flat();
  for (const f of THREE.ShapeUtils.triangulateShape(contour, holes)) B.tri(f.map(i => [[all[i].x, y, all[i].y]]), [0, 1, 0], col);
}

// Minimum-area rectangle over the convex hull edges: [cx, cz, ux, uz (long axis), L, W].
function obb(r) {
  let best = null;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.5) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const p of r) { const s = p[0] * ux + p[1] * uz, t = -p[0] * uz + p[1] * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    if (!best || (s1 - s0) * (t1 - t0) < best.A) best = { A: (s1 - s0) * (t1 - t0), ux, uz, s: (s0 + s1) / 2, t: (t0 + t1) / 2, L: s1 - s0, W: t1 - t0 };
  }
  const { ux, uz, s, t } = best, cx = s * ux - t * uz, cz = s * uz + t * ux;
  return best.L >= best.W ? [cx, cz, ux, uz, best.L, best.W, best.A] : [cx, cz, -uz, ux, best.W, best.L, best.A];
}

// Gabled, hipped or pyramidal roof over the rectangle, ridge along the long axis, 0.4 m overhang.
function pitchedRoof(B, box, shape, eave, rise, wallCol, roofCol, base) {
  const [cx, cz, ux, uz, L0, W0] = box, ov = 0.4, L = L0 / 2 + ov, W = W0 / 2 + ov;
  const at = (s, t, y) => [cx + ux * s - uz * t, eave + y, cz + uz * s + ux * t];
  const half = shape === 'gabled' ? L : shape === 'pyramidal' ? 0 : Math.max(0, L - W);
  const ridge = rise * (W / (W0 / 2)); // the overhang continues the slope down past the eave line
  const yE = rise - ridge;
  const face = (a, b, c, d) => { // planar quad (or triangle when c == d), normal from its corners
    const e1 = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), e2 = new THREE.Vector3(...c).sub(new THREE.Vector3(...a));
    let n = e1.cross(e2).normalize(); if (n.y < 0) n.negate();
    B.tri([[a], [b], [c]], n.toArray(), roofCol);
    if (c !== d) B.tri([[a], [c], [d]], n.toArray(), roofCol);
  };
  const r0 = at(-half, 0, rise), r1 = at(half, 0, rise);
  face(at(-L, -W, yE), at(L, -W, yE), r1, r0);
  face(at(L, W, yE), at(-L, W, yE), r0, r1);
  if (shape === 'gabled') { // gable end walls, on the wall plane
    for (const sgn of [-1, 1]) {
      const a = at(sgn * L0 / 2, -W0 / 2, 0), b = at(sgn * L0 / 2, W0 / 2, 0), c = at(sgn * L0 / 2, 0, rise);
      B.tri([[a, [0, a[1] - base]], [b, [0, b[1] - base]], [c, [0, c[1] - base]]], [ux * sgn, 0, uz * sgn], wallCol, [0, 2]);
    }
  } else {
    face(at(L, -W, yE), at(L, W, yE), r1, r1);
    face(at(-L, W, yE), at(-L, -W, yE), r0, r0);
  }
}

// A hipped slate roof that stops at a flat top: from the eave rectangle up `rise` metres to a rectangle inset by
// `ins` metres, then a flat cap. Used for big Georgian blocks (McKeldin).
function mansardRoof(B, box, eave, rise, ins, col) {
  const [cx, cz, ux, uz, L0, W0] = box, ov = 0.5, L = L0 / 2 + ov, W = W0 / 2 + ov, l = Math.max(1, L - ins), w = Math.max(1, W - ins);
  const at = (s, t, y) => [cx + ux * s - uz * t, y, cz + uz * s + ux * t];
  const lo = [at(-L, -W, eave), at(L, -W, eave), at(L, W, eave), at(-L, W, eave)];
  const hi = [at(-l, -w, eave + rise), at(l, -w, eave + rise), at(l, w, eave + rise), at(-l, w, eave + rise)];
  for (let i = 0; i < 4; i++) {
    const a = lo[i], b = lo[(i + 1) % 4], c = hi[(i + 1) % 4], d = hi[i];
    const e1 = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), e2 = new THREE.Vector3(...d).sub(new THREE.Vector3(...a));
    let n = e1.cross(e2).normalize(); if (n.y < 0) n.negate();
    B.quad([a], [b], [c], [d], n.toArray(), col);
  }
  B.quad([hi[0]], [hi[1]], [hi[2]], [hi[3]], [0, 1, 0], col.map(v => v * 0.92));
}

export function buildBuildings(data, heightAt, skip = new Set()) {
  const chunks = new Map(), grid = new Grid(16), records = [];
  let extruded = 0; groundAt = heightAt;
  const wallBase = new THREE.Color(palette.wall), hsl = {};
  wallBase.getHSL(hsl);
  for (const b0 of data.buildings) {
    const sty = styleFor(b0), b = { ...b0, h: sty.h ?? b0.h, lv: sty.lv ?? b0.lv, rings: sty.rings || (sty.ring ? [sty.ring] : b0.rings), wings: sty.wings || b0.wings }; // a style may correct the footprint or roofs (from photos)
    const rings = b.rings.map(toPts), outer = rings[0];
    // level pad: median ground along the outline (sampled every ~4 m)
    const g = [];
    for (let i = 0; i < outer.length; i++) {
      const p = outer[i], q = outer[(i + 1) % outer.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4));
      for (let k = 0; k < n; k++) g.push(heightAt(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n));
    }
    g.sort((x, y) => x - y);
    const wings = !sty.noWings && b.wings && b.wings.length ? b.wings : null;   // LiDAR-fitted wings: [cx, cz, ux, uz, L, W, eave, rise, kind, capInset]
    const eaveMin = wings ? Math.min(...wings.map(w => w[6] + (sty.flatWings && w[8] ? w[7] * 0.6 : 0))) : null;
    const peak = wings ? Math.max(b.h, ...wings.map(w => w[6] + w[7])) : b.h;
    const base = g[g.length >> 1], foot = g[0] - 0.6, top = base + peak;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of outer) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    const rec = { id: b.id, name: b.name, rings, base, top, h: b.h, eave: eaveMin ?? b.h, wings, box: [x0, z0, x1, z1] };
    records.push(rec);
    grid.add(rec, x0, z0, x1, z1);
    if (skip.has(b.id) || sty.hidden) { rec.style = sty; continue; }   // hidden: modelled by hand in landmarks/umd.js
    extruded++;

    const key = `${Math.floor((x0 + x1) / 2 / CHUNK)},${Math.floor((z0 + z1) / 2 / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, new Batch());
    const B = chunks.get(key), j = hash(b.id);
    rec.style = sty;
    const wc = new THREE.Color(sty.wall || palette.wall), whsl = {}; wc.getHSL(whsl);
    const wall = new THREE.Color().setHSL(whsl.h + (hash(b.id + 'h') - 0.5) * 0.02, whsl.s, whsl.l + (j - 0.5) * 2 * palette.wallJitter).toArray();
    B.win = [sty.win ?? 0, sty.tex ?? 0, 0, 0]; // z, w: stone base height and white band height, set below once floors are known
    // facade grammar: floor height from levels, window size and rhythm varied per building
    const hFl = eaveMin ?? b.h, small = SMALL.has(b.kind), fh = b.lv ? Math.min(5, Math.max(2.8, (hFl - 1.5) / b.lv)) : small ? 2.9 : 3.8;
    const modern = sty.win >= 1;
    const ww = modern ? 2.4 + hash(b.id + 'w') * 1.2 : small ? 1.0 : 1.05 + hash(b.id + 'w') * 0.3;
    const style = [fh, ww, modern ? ww + 0.25 : ww + (small ? 1.8 : 1.5 + hash(b.id + 'b') * 0.9), 0];
    rec.grid = { fh, ww, bay: style[2], lv: b.lv };   // the window grid, for details built to line up with it (knox.js)
    if (sty.stoneFloors) B.win[2] = sty.stoneFloors * fh - 0.1;      // a cream stone ground storey
    if (sty.bandFloor) B.win[3] = sty.bandFloor * fh - 0.55;          // a white band (entablature line) above this floor

    const roofShape = b.roof || sty.pitch || null, A = area(outer);
    const box = roofShape ? obb(outer) : null;
    const box0 = r => obb(r);
    const pitchedOK = box && rings.length === 1 && !sty.flat && A / box[6] > (b.roof ? 0.72 : 0.86) && (b.roof || (A < 3500 && box[5] < 40));
    const pitched = pitchedOK;
    if (wings) {
      // walls of the real footprint up to the lowest eave; taller wings rise from there; each wing gets its own roof
      const wt = base + eaveMin, slate = rgb(sty.roof || palette.roofPitched, 0.92 + j * 0.12), flatC = rgb(palette.roof, 0.94 + j * 0.12);
      for (const r of rings) walls(B, r, foot, wt, base, wt - base, wall, 1, style);
      cap(B, rings, wt - 0.05, flatC);
      for (const w of wings) {
        let [cx, cz, ux, uz, L, W, eave, rise, kind, ins] = w;
        if (sty.flatWings && kind) { eave += rise * 0.6; kind = 0; }        // modern flat-roofed buildings: rooftop plant, not a pitched roof
        if (sty.forceRoof && !kind) { kind = sty.forceRoof[0]; rise = Math.min(sty.forceRoof[1], W * 0.45); eave -= 0.5; }  // roof shape from Earth where LiDAR read flat
        const e = base + eave, bx = [cx, cz, ux, uz, L, W];
        if (eave > eaveMin + 0.3) {
          const hl = L / 2, hw = W / 2, rect = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([s2, t2]) => [cx + ux * s2 - uz * t2, cz + uz * s2 + ux * t2]);
          if (signed(rect) < 0) rect.reverse();
          walls(B, rect, wt - 0.3, e, base, e - base, wall, 1, style);
        }
        if (kind === 1 || kind === 2) pitchedRoof(B, bx, kind === 1 ? 'hipped' : 'gabled', e, Math.max(0.8, rise), wall, slate, base);
        else if (kind === 3) mansardRoof(B, bx, e, Math.max(0.8, rise), Math.min(ins || 3, W / 2 - 0.5), slate);
        else { cap(B, [[[cx - ux * L / 2 + uz * W / 2, cz - uz * L / 2 - ux * W / 2], [cx + ux * L / 2 + uz * W / 2, cz + uz * L / 2 - ux * W / 2], [cx + ux * L / 2 - uz * W / 2, cz + uz * L / 2 + ux * W / 2], [cx - ux * L / 2 - uz * W / 2, cz - uz * L / 2 + ux * W / 2]]].map(r => signed(r) < 0 ? r.reverse() : r), e + 0.02, flatC); }
      }
    } else if (sty.mansard && box0(outer)) { // Georgian slate roof: walls to the eave, slopes up to a flat top
      const bx = box0(outer), [rise, ins] = sty.mansard;
      for (const r of rings) walls(B, r, foot, top, base, top - base, wall, 1, style);
      mansardRoof(B, bx, top, rise, ins, rgb(sty.roof || palette.roofPitched, 0.95));
    } else if (pitched) {
      const geo = Math.min(box[5] / 2 * Math.tan(THREE.MathUtils.degToRad(small ? 35 : 28)), b.h * 0.45);
      const rise = b.eave != null ? Math.min(Math.max(b.h - b.eave, 1.5), box[5] / 2 * 1.2, b.h * 0.6) : geo, eave = top - rise; // measured eave when LiDAR has one
      for (const r of rings) walls(B, r, foot, eave, base, eave - base, wall, 1, style);
      pitchedRoof(B, box, roofShape, eave, rise, wall, rgb(sty.roof || palette.roofPitched, 0.92 + j * 0.16), base);
    } else if (area(outer) > 80) { // flat roof with a 0.7 m parapet
      const top = b.hflat != null ? base + b.hflat : base + b.h; // a measured sloped roof we can't pitch here: use its median height
      const par = top + 0.7, trim = rgb(sty.trim || palette.trim), ins = rings.map(r => inset(r, 0.3));
      if (sty.base || sty.top) {
        // a facade in tiers (Knox Road): a different base storey (brick, storefront glass, dark panel) and/or a
        // different top storey (dark metal penthouse). Same window grid throughout, only the cladding changes.
        const tier = (t) => [rgb(t.wall || sty.wall || palette.wall), [t.win ?? sty.win ?? 0, t.tex ?? sty.tex ?? 0, 0, 0]];
        const yb = sty.base ? Math.min(par - 1, base + sty.base.fl * fh) : foot, yt = sty.top ? Math.max(yb + 1, base + (b.lv - sty.top.fl) * fh + 0.3) : par;
        const main = B.win;
        if (sty.base) { const [c, w] = tier(sty.base); B.win = w; for (const r of rings) walls(B, r, foot, yb, base, par - base, c, 1, style); }
        B.win = main; for (const r of rings) walls(B, r, yb, yt, base, par - base, wall, 1, style);
        if (sty.top) { const [c, w] = tier(sty.top); B.win = w; for (const r of rings) walls(B, r, yt, par, base, par - base, c, 1, style); }
        B.win = main;
      } else for (const r of rings) walls(B, r, foot, par, base, par - base, wall, 1, style);
      for (const r of ins) walls(B, [...r].reverse(), top, par, base, 0, trim, 2, NO_STYLE); // inner face, facing the roof
      rings.forEach((r, k) => { const s = ins[k]; // parapet top
        for (let i = 0; i < r.length; i++) { const n = (i + 1) % r.length;
          B.quad([[r[i][0], par, r[i][1]]], [[r[n][0], par, r[n][1]]], [[s[n][0], par, s[n][1]]], [[s[i][0], par, s[i][1]]], [0, 1, 0], trim); } });
      cap(B, ins, top, rgb(palette.roof, 0.94 + j * 0.12));
    } else {
      const top = b.hflat != null ? base + b.hflat : base + b.h;
      for (const r of rings) walls(B, r, foot, top, base, top - base, wall, 1, style);
      cap(B, rings, top, rgb(palette.roof));
    }
  }

  const material = buildingMaterial(), group = new THREE.Group();
  let triangles = 0;
  for (const B of chunks.values()) { const m = B.mesh(material); triangles += B.P.length / 9; group.add(m); }
  return { group, grid, records, material, stats: { buildings: extruded, chunks: chunks.size, drawCalls: chunks.size, triangles } };
}

// The ONE material for every extruded building. Restyle the facade here (window shapes, bands, glass) or add more
// window types keyed on an extra attribute; keep it a single shared material.
function buildingMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
    uniforms: { ...U, uTrim: { value: new THREE.Color(palette.trim) }, uBase: { value: new THREE.Color(palette.base) },
      uGlass: { value: new THREE.Color(palette.glass) }, uMortar: { value: new THREE.Color(palette.mortar) } },
    vertexShader: /* glsl */`
      attribute vec4 aFac, aStyle, aWin;
      varying vec3 vWorld, vN, vCol; varying vec4 vFac, vStyle, vWin;
      void main() {
        vWorld = position; vN = normal; vCol = color; vFac = aFac; vStyle = aStyle; vWin = aWin;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`${LIGHT}${FOG}
      uniform vec3 uTrim, uBase, uGlass, uSkyMid, uMortar; uniform float uNight;
      varying vec3 vWorld, vN, vCol; varying vec4 vFac, vStyle, vWin;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main() {
        vec3 n = normalize(vN), col = vCol;
        float u = vFac.x, v = vFac.y, top = vFac.z, kind = vFac.w;
        float wtype = vWin.x, tex = vWin.y, glow = 0.0, glowFar = 0.0, glowAll = 0.0;
        if (kind > 0.5) {
          float fw = max(fwidth(u), fwidth(v)) + 1e-4;
          float detail = 1.0 - smoothstep(0.12, 0.5, fw);                 // fade fine lines out with distance
          // brick: running bond with per-brick value jitter, mortar lines fade out with distance
          if (tex < 0.5) {
            vec2 bc = vec2(u / 0.42, v / 0.09); bc.x += 0.5 * mod(floor(bc.y), 2.0);
            vec2 cell = floor(bc), f = fract(bc);
            float bj = h21(cell);
            float near = 1.0 - smoothstep(0.015, 0.05, fw);
            col *= mix(1.0, 0.86 + 0.26 * bj, 0.85 * (1.0 - smoothstep(0.03, 0.2, fw)));
            float mort = max(1.0 - smoothstep(0.0, 0.08, min(f.y, 1.0 - f.y) * 0.09 / max(fw, 1e-4) * 0.5),
                             1.0 - smoothstep(0.0, 0.08, min(f.x, 1.0 - f.x) * 0.42 / max(fw, 1e-4) * 0.5));
            col = mix(col, uMortar * 0.85, 0.55 * mort * near);
          } else {
            col *= 0.97 + 0.06 * h21(floor(vec2(u, v) * 1.5)) * detail;     // stone / panel variation
          }
          col = mix(col, uBase, 1.0 - smoothstep(0.75 - fw, 0.75 + fw, v)); // water table
          float stoneH = vWin.z, bandH = vWin.w;
          if (stoneH > 0.0 && v < stoneH) {                                // rusticated stone ground storey
            vec2 sc = vec2(u / 1.3, v / 0.62); sc.x += 0.5 * mod(floor(sc.y), 2.0); vec2 sf = fract(sc);
            float joint = max(1.0 - smoothstep(0.0, 0.05 + fw, min(sf.y, 1.0 - sf.y) * 0.62), 1.0 - smoothstep(0.0, 0.03 + fw, min(sf.x, 1.0 - sf.x) * 1.3));
            col = mix(vec3(0.80, 0.76, 0.68) * (0.95 + 0.08 * h21(floor(sc))), vec3(0.62, 0.58, 0.52), joint * detail * 0.8);
          }
          if (bandH > 0.0) col = mix(col, uTrim, step(bandH, v) * step(v, bandH + 0.95));
          if (kind < 1.5) {
            col = mix(col, uTrim, smoothstep(top - 0.6 - fw, top - 0.6 + fw, v)); // cornice band
            float fh = vStyle.x, ww = vStyle.y, bay = vStyle.z, span = vStyle.w;
            float fl = floor(v / fh), fy = v - fl * fh;
            float cx = (fract(u / bay) - 0.5) * bay;
            float on = step(0.0, u) * step(u, span) * step(0.9, v) * step(v, top - 1.0);
            vec3 near, far;
            if (wtype < 0.5) {
              // Georgian: tall multi-pane sash window, cream frame and muntins, cream sill, flat arch lintel
              float wh = fh * 0.56, wy = fy - fh * 0.24 - wh * 0.5;
              vec2 q = abs(vec2(cx, wy)) - vec2(ww, wh) * 0.5;
              float d = max(q.x, q.y);
              float glass = (1.0 - smoothstep(-fw, fw, d + 0.07)) * on;
              float frame = (1.0 - smoothstep(-fw, fw, d)) * on - glass;
              vec2 pane = vec2(cx / ww * 3.0, wy / wh * 4.0);
              float mun = (1.0 - smoothstep(0.0, 0.06 + fw * 3.0, abs(fract(pane.x + 0.5) - 0.5) * ww / 3.0 * 6.0)) +
                          (1.0 - smoothstep(0.0, 0.06 + fw * 3.0, abs(fract(pane.y) - 0.5) * wh / 4.0 * 6.0));
              vec3 g = mix(uGlass, uSkyMid, 0.35 * pow(1.0 - abs(dot(n, normalize(cameraPosition - vWorld))), 2.0));
              g *= 0.85 + 0.3 * h21(vec2(floor(u / bay), fl));                          // each window reflects differently
              g = mix(g, uTrim * 0.95, clamp(mun, 0.0, 1.0) * glass * detail);
              float sill = on * step(abs(cx), ww * 0.5 + 0.12) * (1.0 - smoothstep(0.0, 0.1 + fw, abs(wy + wh * 0.5 + 0.06)));
              float lint = on * step(abs(cx), ww * 0.5 + 0.18) * (1.0 - smoothstep(0.0, 0.14 + fw, abs(wy - wh * 0.5 - 0.16)));
              float litW = step(0.42, h21(vec2(floor(u / bay) * 1.7 + 3.1, fl * 2.3 + floor(vStyle.w + 0.5) * 0.41)));  // ~60 % of rooms lit
              glow = glass * (1.0 - clamp(mun, 0.0, 1.0) * detail * 0.8) * litW * (0.75 + 0.5 * h21(vec2(fl, floor(u / bay))));
              glowFar = on * ww * wh / (bay * fh) * 0.58 * 0.9;
              near = mix(mix(col, uTrim, clamp(frame + sill, 0.0, 1.0)), g, glass);
              near = mix(near, mix(col, uTrim, 0.5), lint * 0.7);
              far = mix(col, mix(uGlass, uTrim, 0.25), on * ww * wh / (bay * fh) * 0.9);
            } else if (wtype > 2.5) {
              // tall slot windows in white panels (Pyon-Chen, Johnson-Whittle): narrow dark glass, panel joints
              float sb = 2.6, scx = (fract(u / sb) - 0.5) * sb, sw = 1.05, sh = fh * 0.8, sy = fy - fh * 0.12 - sh * 0.5;
              vec2 q = abs(vec2(scx, sy)) - vec2(sw, sh) * 0.5;
              float d = max(q.x, q.y);
              float glass = (1.0 - smoothstep(-fw, fw, d + 0.06)) * on, frame = (1.0 - smoothstep(-fw, fw, d)) * on - glass;
              vec3 g = mix(uGlass * vec3(0.8, 0.95, 1.0), uSkyMid, 0.5 * pow(1.0 - abs(dot(n, normalize(cameraPosition - vWorld))), 1.4));
              g *= 0.85 + 0.25 * h21(vec2(floor(u / sb), fl));
              float mull = 1.0 - smoothstep(0.0, 0.03 + fw * 2.0, abs(scx));
              g = mix(g, vec3(0.13), mull * detail * 0.7);
              float joint = (1.0 - smoothstep(0.0, 0.025 + fw, abs(fy - fh * 0.98))) * detail * 0.35;
              float litW = step(0.4, h21(vec2(floor(u / sb) * 1.9 + 4.1, fl * 2.7 + floor(vStyle.w + 0.5) * 0.43)));
              glow = glass * (1.0 - mull * 0.8) * litW; glowFar = on * sw * sh / (sb * fh) * 0.6;
              near = mix(mix(col * (1.0 - joint), vec3(0.16, 0.17, 0.19), clamp(frame, 0.0, 1.0)), g, glass);
              far = mix(col, g * 0.7, on * sw * sh / (sb * fh));
            } else if (wtype > 1.5) {
              // curtain wall (Iribe): floor-to-floor glass, a slim spandrel band at each slab, pale vertical fins
              float band = 1.0 - smoothstep(0.55 - fw, 0.55 + fw, fy);
              float fin = 1.0 - smoothstep(0.0, 0.05 + fw * 2.0, abs(fract(u / 1.6 + 0.5) - 0.5) * 1.6);
              float glass = on * (1.0 - band);
              vec3 g = mix(uGlass * vec3(0.9, 1.0, 1.15), uSkyMid, 0.55 * pow(1.0 - abs(dot(n, normalize(cameraPosition - vWorld))), 1.3));
              g *= 0.9 + 0.2 * h21(vec2(floor(u / 1.6), fl));
              g = mix(g, col, fin * detail * 0.85);
              float litW = step(0.3, h21(vec2(floor(u / 3.2) * 1.3 + 2.7, fl * 3.1 + floor(vStyle.w + 0.5) * 0.37)));
              glow = glass * (1.0 - fin) * litW; glowFar = on * 0.7;
              near = mix(col, g, glass);
              far = mix(col, g, on * 0.82);
            } else {
              // modern: wide glazing with thin dark mullions
              float wh = fh * 0.72, wy = fy - fh * 0.16 - wh * 0.5;
              vec2 q = abs(vec2(cx, wy)) - vec2(ww, wh) * 0.5;
              float d = max(q.x, q.y);
              float glass = (1.0 - smoothstep(-fw, fw, d)) * on;
              vec3 g = mix(uGlass * 1.1, uSkyMid, 0.45 * pow(1.0 - abs(dot(n, normalize(cameraPosition - vWorld))), 1.5));
              float mul = 1.0 - smoothstep(0.0, 0.04 + fw * 2.0, abs(fract(cx / 1.2 + 0.5) - 0.5) * 1.2);
              g = mix(g, vec3(0.12), mul * detail * 0.8);
              float litW = step(0.35, h21(vec2(floor(u / bay) * 1.3 + 7.7, fl * 3.1 + floor(vStyle.w + 0.5) * 0.37)));
              glow = glass * (1.0 - mul * detail * 0.8) * litW; glowFar = on * ww * wh / (bay * fh) * 0.65;
              near = mix(col, g, glass);
              far = mix(col, g, on * ww * wh / (bay * fh));
            }
            col = mix(far, near, detail);
            glowAll = mix(glowFar, glow, detail);
          }
        }
        vec3 lc = twoTone(col, n, shadowAt(vWorld, n));
        lc += vec3(1.0, 0.72, 0.38) * glowAll * uNight * 1.35;   // warm lamplit rooms after dusk
        gl_FragColor = vec4(fog(lc, vWorld), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
