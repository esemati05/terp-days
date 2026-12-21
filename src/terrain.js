// terrain.js: the ground mesh and heightAt(x, z), which must agree exactly.
//
// The baked grid (data.terrain) is coarse (~10-30 m). The mesh subdivides each data cell into a finer lattice whose
// vertex heights are bilinear samples of the grid, and splits every lattice quad along the same diagonal. heightAt()
// repeats exactly that: bilinear at the four lattice corners, then the triangle the point falls in. So the player,
// trees and building pads sit on the drawn surface, never floating or sinking.
import * as THREE from 'three';
import { U, LIGHT, FOG, palette } from './look.js';

export function makeHeightField(t) {
  const { x0, z0, dx, dz, nx, nz, h } = t;
  const grid = (x, z) => { // bilinear on the data grid, clamped at the edges
    const fx = Math.min(Math.max((x - x0) / dx, 0), nx - 1.0001), fz = Math.min(Math.max((z - z0) / dz, 0), nz - 1.0001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * nx + i;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + nx] * (1 - u) + h[k + nx + 1] * u) * v;
  };
  // lattice: ~6 m cells, at most 256 per side
  const W = dx * (nx - 1), D = dz * (nz - 1);
  const sx = Math.min(400, Math.ceil(W / 4.5)), sz = Math.min(400, Math.ceil(D / 4.5)), cx = W / sx, cz = D / sz;
  // grading: a per-lattice-node correction, so building pads can be levelled (cut and fill) without touching the data
  const corr = new Float32Array((sx + 1) * (sz + 1));
  const node = (x, z) => { const i = Math.round((x - x0) / cx), j = Math.round((z - z0) / cz); const k = (i < 0 || j < 0 || i > sx || j > sz) ? -1 : j * (sx + 1) + i; return grid(x, z) + (k >= 0 ? corr[k] : 0); };
  const heightAt = (x, z) => {
    const fx = Math.min(Math.max((x - x0) / cx, 0), sx - 1e-4), fz = Math.min(Math.max((z - z0) / cz, 0), sz - 1e-4);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    const X = x0 + i * cx, Z = z0 + j * cz;
    const a = node(X, Z), b = node(X + cx, Z), c = node(X, Z + cz), d = node(X + cx, Z + cz);
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  // Level the ground round each building to its pad height, blending back to the natural slope over `margin` metres,
  // so no building looks half-buried in a hill (the downhill side keeps its stone foundation).
  function grade(records, margin = 7, flat = 2) {   // full levelling within `flat` m of the walls, then a blend
    const wgt = new Float32Array(corr.length);
    const segDist = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
    const inRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    let n = 0;
    for (const b of records) {
      const [bx0, bz0, bx1, bz1] = b.box, r = b.rings[0];
      const M = margin + flat, i0 = Math.max(0, Math.floor((bx0 - M - x0) / cx)), i1 = Math.min(sx, Math.ceil((bx1 + M - x0) / cx));
      const j0 = Math.max(0, Math.floor((bz0 - M - z0) / cz)), j1 = Math.min(sz, Math.ceil((bz1 + M - z0) / cz));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const X = x0 + i * cx, Z = z0 + j * cz;
        let d = 0; if (!inRing(r, X, Z)) { d = 1e9; for (let k = 0; k < r.length; k++) d = Math.min(d, segDist(X, Z, ...r[k], ...r[(k + 1) % r.length])); }
        d = Math.max(0, d - flat); if (d > margin) continue;
        const t = d / margin, w = 1 - t * t * (3 - 2 * t), k = j * (sx + 1) + i;
        const g = grid(X, Z), diff = b.base - g; if (Math.abs(diff) < 0.15 || Math.abs(diff) > 2.5) continue;   // small bumps only: real slopes stay, the facades follow them
        if (w < wgt[k] - 0.02) continue;
        if (Math.abs(w - wgt[k]) <= 0.02 && diff * w >= corr[k]) continue;   // two pads meet: cut to the lower one, never bury a wall
        wgt[k] = w; corr[k] = diff * w; n++;
      }
    }
    return n;
  }
  return { heightAt, grid, node, grade, x0, z0, W, D, sx, sz, cx, cz };
}

// The terrain mesh, textured with the painted ground canvas (ground.js) in world space, plus an apron out to the
// horizon so the edge of the data never shows as a cliff against the sky.
export function buildTerrain(field, groundTex) {
  const { node: grid, x0, z0, W, D, sx, sz, cx, cz } = field;
  const pos = [], idx = [];
  for (let j = 0; j <= sz; j++) for (let i = 0; i <= sx; i++) {
    const x = x0 + i * cx, z = z0 + j * cz;
    pos.push(x, grid(x, z), z);
  }
  const row = sx + 1;
  for (let j = 0; j < sz; j++) for (let i = 0; i < sx; i++) {
    const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
    idx.push(a, c, b, c, d, b); // diagonal c-b: heightAt() splits the same way
  }
  // apron: every border vertex is pushed 8 km straight out at its own height, so the ground runs on to the horizon
  // with no seam or gap (outside the data it takes the plain ground colour)
  const ring = [];
  for (let i = 0; i <= sx; i++) ring.push(i);
  for (let j = 1; j <= sz; j++) ring.push(j * row + sx);
  for (let i = sx - 1; i >= 0; i--) ring.push(sz * row + i);
  for (let j = sz - 1; j >= 1; j--) ring.push(j * row);
  const base = pos.length / 3, mx = x0 + W / 2, mz = z0 + D / 2;
  ring.forEach(v => {
    const x = pos[v * 3], z = pos[v * 3 + 2];
    const ox = Math.abs(x - mx) > W / 2 - 0.01 ? Math.sign(x - mx) : 0, oz = Math.abs(z - mz) > D / 2 - 0.01 ? Math.sign(z - mz) : 0;
    pos.push(x + ox * 8000, pos[v * 3 + 1], z + oz * 8000);
  });
  ring.forEach((v, k) => { const w = ring[(k + 1) % ring.length], s0 = base + k, s1 = base + (k + 1) % ring.length; idx.push(v, w, s0, w, s1, s0); });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uMap: { value: groundTex }, uRect: { value: new THREE.Vector4(x0, z0, W, D) }, uEdge: { value: new THREE.Color(palette.ground) }, uHoles: { value: [new THREE.Vector4(1e6, 1e6, -1e6, -1e6), new THREE.Vector4(1e6, 1e6, -1e6, -1e6)] } },
    vertexShader: /* glsl */`
      varying vec3 vWorld, vN;
      void main() { vWorld = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`${LIGHT}${FOG}
      uniform sampler2D uMap; uniform vec4 uRect; uniform vec3 uEdge; uniform vec4 uHoles[2]; uniform float uWet;   // holes: sunken courts modelled as geometry (x0, z0, x1, z1)
      varying vec3 vWorld, vN;
      void main() {
        for (int i = 0; i < 2; i++) if (vWorld.x > uHoles[i].x && vWorld.x < uHoles[i].z && vWorld.z > uHoles[i].y && vWorld.z < uHoles[i].w) discard;
        vec2 uv = (vWorld.xz - uRect.xy) / uRect.zw;
        bool off = any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)));
        vec3 albedo = off ? uEdge : texture2D(uMap, vec2(uv.x, 1.0 - uv.y)).rgb;
        albedo *= 1.0 - 0.18 * uWet;                                  // wet after rain
        vec3 nn = normalize(vN);
        gl_FragColor = vec4(fog(twoTone(albedo, nn, shadowAt(vWorld, nn)), vWorld), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const group = new THREE.Group();
  group.add(mesh);
  return group;
}
