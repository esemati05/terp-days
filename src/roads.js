// roads.js: crisp roads and walks drawn as geometry over the painted ground (the ground texture is only ~2 px per
// metre, so lines and joints there are mush). Every road and footway becomes a ribbon that follows the terrain,
// shaded procedurally in world metres:
//  - roads: asphalt with grit and wear; white edge lines and a double yellow centre on the campus drives (>= 7 m),
//    a dashed yellow centre on two-lane streets (6 m), plain asphalt on service lanes; no paint through junctions
//  - crosswalks: zebra bars wherever a footway meets a road
//  - walks: poured concrete slabs with saw-cut joints every 1.6 m (and down the middle of wide walks), a slightly
//    darker kerb edge and a little tone variation from slab to slab
import * as THREE from 'three';
import { U, LIGHT, FOG, palette } from './look.js';

export function buildRoads({ data, heightAt, mobile }) {
  const key = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  const roads = data.paths.filter(p => p.k === 'road' && !p.hide), walks = data.paths.filter(p => p.k === 'path' && !p.hide && p.w >= 1.5);
  const pts = p => { const a = []; for (let i = 0; i < p.p.length; i += 2) a.push([p.p[i], p.p[i + 1]]); return a; };
  // road nodes shared by two or more roads are junctions (no paint near them); nodes shared with a walk are crossings
  const roadNodes = new Map();
  for (const r of roads) for (const q of pts(r)) { const k = key(...q); roadNodes.set(k, (roadNodes.get(k) || 0) + 1); }
  const junctions = []; for (const r of roads) { const P = pts(r); P.forEach((q, i) => { const n = roadNodes.get(key(...q)); if (n > 1 || ((i === 0 || i === P.length - 1) && n > 1)) junctions.push(q); }); }
  // a coarse grid of junctions for quick distance lookups
  const JG = new Map(); for (const j of junctions) { const k = `${Math.floor(j[0] / 20)},${Math.floor(j[1] / 20)}`; (JG.get(k) || JG.set(k, []).get(k)).push(j); }
  const nearJ = (x, z) => { let d = 1e9; const gx = Math.floor(x / 20), gz = Math.floor(z / 20); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of JG.get(`${gx + a},${gz + b}`) || []) d = Math.min(d, Math.hypot(j[0] - x, j[1] - z)); return d; };

  const P = [], N = [], A = [], F = [];   // position, normal, attributes (ribbons: u metres, v -1..1, width, kind + paint mask; polygons: axis x, axis z, kind, -), polygon origin
  let lift = 0;
  function ribbon(line, w, kind, y0 = 0.04) {
    // resample every ~2 m, keep the original corners
    const S = [];
    for (let i = 0; i < line.length - 1; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 2)); for (let k = 0; k < n; k++) S.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
    S.push(line[line.length - 1]);
    if (S.length < 2) return;
    lift = (lift + 1) % 7;
    const yo = y0 + lift * 0.002;   // a hair of separation so overlapping walks don't flicker
    let u = 0, prev = null;
    for (let i = 0; i < S.length; i++) {
      const [x, z] = S[i], a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const nx = -dz, nz = dx;
      if (prev) u += Math.hypot(x - prev[0], z - prev[1]); prev = [x, z];
      const paint = kind === 0 ? Math.min(1, Math.max(0, (nearJ(x, z) - 6) / 3)) : 1;
      const lx = x + nx * w / 2, lz = z + nz * w / 2, rx = x - nx * w / 2, rz = z - nz * w / 2;
      const yl = Math.max(heightAt(lx, lz), heightAt(x, z) - 0.3) + yo, yr = Math.max(heightAt(rx, rz), heightAt(x, z) - 0.3) + yo;
      P.push(lx, yl, lz, rx, yr, rz); N.push(0, 1, 0, 0, 1, 0);
      A.push(u, -1, w, kind + paint * 0.5, u, 1, w, kind + paint * 0.5); F.push(0, 0, 0, 0);
    }
    return S.length;
  }
  const idx = [];
  function stitch(start, count) { for (let i = 0; i < count - 1; i++) { const a = start + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  for (const r of roads) { const s0 = P.length / 3, n = ribbon(pts(r), r.w, 0, 0.05); if (n) stitch(s0, n); }
  // a one-way carriageway (a parallel twin 6-25 m away) gets a dashed white lane line instead of a double yellow
  const marks = data.paths.filter(r => r.k === 'road' && r.hide && r.w >= 5.9).map(r => { const L = pts(r), m = L[Math.floor(L.length / 2)], a = L[0], b = L[L.length - 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { r, L, m, ux: (b[0] - a[0]) / d, uz: (b[1] - a[1]) / d }; });
  for (const A0 of marks) A0.dual = marks.some(B0 => B0 !== A0 && Math.abs(A0.ux * B0.ux + A0.uz * B0.uz) > 0.9 && (() => { let dm = 1e9; for (const q of B0.L) dm = Math.min(dm, Math.hypot(q[0] - A0.m[0], q[1] - A0.m[1])); return dm > 6 && dm < 25; })());
  let marked = 0; for (const M of marks) { const s0 = P.length / 3, n = ribbon(M.L, M.r.w * 0.92, M.dual ? 4 : 3, 0.07); if (n) { stitch(s0, n); marked++; } }   // paint only, over the GIS asphalt
  for (const p of walks) { const s0 = P.length / 3, n = ribbon(pts(p), p.w, 1, 0.035); if (n) stitch(s0, n); }
  // crosswalks: where a walk's vertex sits on a road, zebra bars across the road along its direction
  let crossings = 0;
  const roadAt = new Map(); for (const r of roads) { const L = pts(r); L.forEach((q, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)]; roadAt.set(key(...q), [q, Math.atan2(b[1] - a[1], b[0] - a[0]), r.w]); }); }
  const done = new Set();
  for (const p of data.paths) if (p.k === 'path') for (const q of pts(p)) {
    const hit = roadAt.get(key(...q)); if (!hit || done.has(key(...q)) || hit[2] < 6) continue; done.add(key(...q));
    const [[x, z], ang, w] = hit, ux = Math.cos(ang), uz = Math.sin(ang), nx = -uz, nz = ux;
    for (let t = -w / 2 + 0.45; t <= w / 2 - 0.45; t += 0.9) {
      const cx = x + nx * t, cz = z + nz * t, s0 = P.length / 3;
      const y = heightAt(cx, cz) + 0.065;
      for (const [s, o] of [[-1.4, -0.22], [-1.4, 0.22], [1.4, -0.22], [1.4, 0.22]]) { P.push(cx + ux * s + nx * o, y, cz + uz * s + nz * o); N.push(0, 1, 0); A.push(0, 0, 0, 2); F.push(0, 0); }
      idx.push(s0, s0 + 1, s0 + 2, s0 + 1, s0 + 3, s0 + 2);
    }
    crossings++;
  }
  // ---- the campus paving polygons (UMD GIS): streets, parking, walks, plazas, crosswalks, draped on the terrain.
  // Triangles are split until they follow the ground to within ~5 cm (or are under 2 m). Each polygon carries its
  // own frame (long axis and an origin), so slab joints and zebra stripes line up with the walk or crossing.
  const KC = { asphalt: 4, concrete: 5, brick: 6, stone: 7, crosswalk: 8, gravel: 9, water: 10 };
  const tol = mobile ? 0.2 : 0.1, maxE = mobile ? 24 : 16, minE = mobile ? 5 : 3;
  const hc = new Map(), H = (x, z) => { const k = x.toFixed(2) + ',' + z.toFixed(2); let v = hc.get(k); if (v === undefined) { v = heightAt(x, z); hc.set(k, v); } return v; };
  let polys = 0;
  for (const a of data.areas) {
    const kc = KC[a.k]; if (!kc || (!a.umd && a.k !== 'water')) continue;
    const rings = a.rings.map(r => { const q = []; for (let i = 0; i < r.length; i += 2) q.push(new THREE.Vector2(r[i], r[i + 1])); return q; });
    if (rings[0].length < 3) continue;
    // the frame: the longest edge of the outer ring sets the axis
    let best = 0, ux = 1, uz = 0; const R0 = rings[0];
    for (let i = 0; i < R0.length; i++) { const p0 = R0[i], p1 = R0[(i + 1) % R0.length], L = p0.distanceTo(p1); if (L > best) { best = L; ux = (p1.x - p0.x) / L; uz = (p1.y - p0.y) / L; } }
    const ox = R0[0].x, oz = R0[0].y, street = a.use === 'street' || a.use === 'service' ? 1 : 0;
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(R0, rings.slice(1)); } catch { continue; }
    const V = rings.flat(), y0 = { 4: 0.03, 5: 0.045, 6: 0.045, 7: 0.045, 8: 0.06, 9: 0.03, 10: 0.08 }[kc];
    const emit = (p) => { P.push(p[0], p[1] + y0, p[2]); N.push(0, 1, 0); A.push(ux, uz, 100 + kc + street * 0.5, 0); F.push(ox, oz); };
    const split = (a3, b3, c3, d) => {
      const e = [[a3, b3], [b3, c3], [c3, a3]].map(([p, q]) => Math.hypot(p[0] - q[0], p[2] - q[2]));
      const mx = Math.max(...e);
      let need = mx > maxE;
      if (!need && mx > minE && d < 9) for (const [p, q] of [[a3, b3], [b3, c3], [c3, a3]]) { const mx2 = (p[0] + q[0]) / 2, mz = (p[2] + q[2]) / 2; if (Math.abs(H(mx2, mz) - (p[1] + q[1]) / 2) > tol) { need = true; break; } }
      if (!need || d > 12) { const s0 = P.length / 3; emit(a3); emit(b3); emit(c3); idx.push(s0, s0 + 1, s0 + 2); return; }
      // bisect the longest edge
      const k = e.indexOf(mx), T = [a3, b3, c3], p = T[k], q = T[(k + 1) % 3], r = T[(k + 2) % 3];
      const m = [(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2]; m[1] = H(m[0], m[2]);
      split(p, m, r, d + 1); split(m, q, r, d + 1);
    };
    for (const [i, j, k] of tris) {
      const v = [V[i], V[j], V[k]].map(t => [t.x, H(t.x, t.y), t.y]);
      // keep a consistent winding (counter-clockwise seen from above)
      const cr = (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]);
      if (cr > 0) split(v[0], v[2], v[1], 0); else split(v[0], v[1], v[2], 0);
    }
    polys++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('aRoad', new THREE.Float32BufferAttribute(A, 4));
  geo.setAttribute('aOrig', new THREE.Float32BufferAttribute(F, 2));
  geo.setIndex(idx);
  const asphalt = new THREE.Color(palette.road), concrete = new THREE.Color(palette.path);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uAsphalt: { value: asphalt }, uConcrete: { value: concrete }, uBrick: { value: new THREE.Color(palette.brick) }, uStone: { value: new THREE.Color('#c9c2b5') } },
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aRoad; attribute vec2 aOrig; varying vec4 vR; varying vec2 vO; varying vec3 vWorld, vN;
      void main() { vR = aRoad; vO = aOrig; vWorld = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`${LIGHT}${FOG}
      uniform vec3 uAsphalt, uConcrete, uBrick, uStone, uSkyMid; uniform float uWet, uTime, uNight; varying vec4 vR; varying vec2 vO; varying vec3 vWorld, vN;
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float line(float x, float c, float w, float aa) { return 1.0 - smoothstep(w * 0.5 - aa, w * 0.5 + aa, abs(x - c)); }
      void main() {
        float kindP = floor(vR.z + 0.01) - 100.0;
        if (kindP >= 3.5) {                                           // a paving polygon, in its own frame
          vec2 ax = normalize(vR.xy), d = vWorld.xz - vO; float s = dot(d, ax), q = dot(d, vec2(-ax.y, ax.x));
          float aas = max(fwidth(s), 0.004) * 1.2, aaq = max(fwidth(q), 0.004) * 1.2, n1 = vnoise(vWorld.xz * 2.6), n2 = vnoise(vWorld.xz * 0.3);
          vec3 c;
          if (kindP < 4.5) { c = uAsphalt * (0.84 + 0.14 * n1 + 0.1 * n2); }                                                  // asphalt (streets, parking)
          else if (kindP < 5.5 || kindP > 8.5) {                                                                              // concrete slabs, 1.6 m
            vec2 cell = floor(vec2(s, q) / 1.6); c = uConcrete * (0.94 + 0.08 * h21(cell) + 0.04 * n1);
            vec2 f = fract(vec2(s, q) / 1.6) * 1.6; float j = max(line(f.x, 0.0, 0.025, aas) + line(f.x, 1.6, 0.025, aas), line(f.y, 0.0, 0.025, aaq) + line(f.y, 1.6, 0.025, aaq));
            c *= 1.0 - 0.26 * clamp(j, 0.0, 1.0) * smoothstep(0.25, 0.04, aas);
            if (kindP > 8.5) c = mix(c, vec3(0.62, 0.58, 0.52), 0.6);                                                       // gravel
          } else if (kindP < 6.5) {                                                                                           // brick, running bond
            float row = floor(q / 0.1), off = mod(row, 2.0) * 0.1; vec2 b = vec2(fract((s + off) / 0.2) * 0.2, fract(q / 0.1) * 0.1);
            c = uBrick * (0.86 + 0.2 * h21(vec2(floor((s + off) / 0.2), row)) + 0.05 * n1);
            float mort = max(line(b.x, 0.0, 0.012, aas) + line(b.x, 0.2, 0.012, aas), line(b.y, 0.0, 0.012, aaq) + line(b.y, 0.1, 0.012, aaq));
            c = mix(c, vec3(0.7, 0.66, 0.6), clamp(mort, 0.0, 1.0) * 0.6 * smoothstep(0.03, 0.006, aas));
          } else if (kindP < 7.5) {                                                                                           // stone flags, 1.2 x 0.6
            vec2 cell = floor(vec2(s / 1.2, q / 0.6)); c = uStone * (0.9 + 0.14 * h21(cell) + 0.05 * n1);
            vec2 f = vec2(fract(s / 1.2) * 1.2, fract(q / 0.6) * 0.6); float j = max(line(f.x, 0.0, 0.02, aas) + line(f.x, 1.2, 0.02, aas), line(f.y, 0.0, 0.02, aaq) + line(f.y, 0.6, 0.02, aaq));
            c *= 1.0 - 0.3 * clamp(j, 0.0, 1.0);
          } else {                                                                                                            // crosswalk: asphalt with white bars
            c = uAsphalt * (0.86 + 0.12 * n1); float bar = smoothstep(0.02, 0.0, abs(fract(s / 1.2) - 0.5) - 0.25);
            c = mix(c, vec3(0.92, 0.91, 0.87) * (0.92 + 0.08 * n1), bar * (0.8 + 0.2 * n2));
          }
          vec3 nn0 = normalize(vN);
          vec3 V0 = normalize(cameraPosition - vWorld); float fres = pow(1.0 - max(V0.y, 0.0), 3.0);
          if (kindP > 9.5) {                                           // water: moving ripples, sky in it, a glint
            vec2 wp = vWorld.xz; float r1 = vnoise(wp * 0.9 + vec2(uTime * 0.35, uTime * 0.2)), r2 = vnoise(wp * 2.3 - vec2(uTime * 0.6, -uTime * 0.25));
            vec3 deep = vec3(0.16, 0.27, 0.32), sky = uSkyMid * 0.95;
            vec3 w = mix(deep, sky, 0.25 + 0.55 * fres + 0.12 * (r1 - 0.5)) + vec3(1.0, 0.92, 0.75) * pow(max(0.0, r2 * r1 - 0.42), 3.0) * 6.0 * (1.0 - uNight * 0.7);
            gl_FragColor = vec4(fog(w * (0.92 + 0.08 * r2), vWorld), 1.0);
            #include <colorspace_fragment>
            return;
          }
          // wet after rain: darker, and puddles holding the sky in the low spots of streets and walks
          float pud = uWet * smoothstep(0.62, 0.72, vnoise(vWorld.xz * 0.22) * 0.75 + vnoise(vWorld.xz * 1.3) * 0.25) * (kindP < 5.5 ? 1.0 : 0.6);
          c *= 1.0 - 0.32 * uWet;
          vec3 lit = twoTone(c, nn0, shadowAt(vWorld, nn0));
          lit = mix(lit, uSkyMid * (0.7 + 0.3 * vnoise(vWorld.xz * 3.0 + uTime * 0.3)), pud * (0.45 + 0.4 * fres));
          gl_FragColor = vec4(fog(lit, vWorld), 1.0);
          #include <colorspace_fragment>
          return;
        }
        float u = vR.x, w = vR.z, kind = floor(vR.w + 0.01), paint = fract(vR.w + 0.001) * 2.0;
        float t = vR.y * w * 0.5;                                     // metres across from the centre line
        float aa = max(fwidth(t), 0.004) * 1.2, aau = max(fwidth(u), 0.004) * 1.2;
        vec3 col;
        if (kind < 0.5) {                                              // asphalt
          float grit = vnoise(vWorld.xz * 3.0) * 0.5 + vnoise(vWorld.xz * 0.35) * 0.5;
          col = uAsphalt * (0.86 + grit * 0.22);
          col *= 1.0 - 0.07 * smoothstep(0.35, 0.0, abs(abs(t) - w * 0.22));            // darker wheel tracks
          vec3 white = vec3(0.93, 0.92, 0.88), yellow = vec3(0.96, 0.78, 0.22);
          float wear = 0.75 + 0.25 * vnoise(vWorld.xz * 1.7);
          if (w >= 5.9) col = mix(col, white, line(abs(t), w * 0.5 - 0.4, 0.13, aa) * paint * wear);
          if (w >= 6.9) col = mix(col, yellow, (line(t, -0.12, 0.1, aa) + line(t, 0.12, 0.1, aa)) * paint * wear);
          else if (w >= 5.9) col = mix(col, yellow, line(t, 0.0, 0.11, aa) * step(fract(u / 9.0), 0.36) * paint * wear);
        } else if (kind > 2.5) {                                       // paint only (over the campus asphalt): lines, else nothing
          vec3 white = vec3(0.93, 0.92, 0.88), yellow = vec3(0.96, 0.78, 0.22);
          float wear = 0.75 + 0.25 * vnoise(vWorld.xz * 1.7);
          float e = line(abs(t), w * 0.5 - 0.35, 0.13, aa), c2 = kind > 3.5 ? 0.0 : w >= 6.4 ? line(t, -0.12, 0.1, aa) + line(t, 0.12, 0.1, aa) : line(t, 0.0, 0.11, aa) * step(fract(u / 9.0), 0.36);
          if (kind > 3.5) e = max(e, line(t, 0.0, 0.12, aa) * step(fract(u / 9.0), 0.33));   // one-way: a dashed white lane line
          float a = clamp(max(e, c2) * paint * wear, 0.0, 1.0); if (a < 0.05) discard;
          col = c2 > e ? yellow : white; col *= 0.92 + 0.08 * vnoise(vWorld.xz * 5.0);
        } else if (kind < 1.5) {                                       // concrete walk
          float slab = floor(u / 1.6), side = t > 0.0 ? 1.0 : 0.0;
          col = uConcrete * (0.95 + 0.07 * h21(vec2(slab, side * (w > 2.9 ? 1.0 : 0.0))) + 0.04 * vnoise(vWorld.xz * 2.5));
          float j = line(fract(u / 1.6) * 1.6, 0.0, 0.025, aau) + line(fract(u / 1.6) * 1.6, 1.6, 0.025, aau);
          if (w > 2.9) j = max(j, line(t, 0.0, 0.022, aa));
          col *= 1.0 - 0.28 * clamp(j, 0.0, 1.0);
          col *= 1.0 - 0.1 * smoothstep(w * 0.5 - 0.12, w * 0.5 - 0.02, abs(t));   // the kerb edge
        } else col = vec3(0.92, 0.91, 0.87) * (0.9 + 0.1 * vnoise(vWorld.xz * 4.0)); // crosswalk paint
        vec3 nn = normalize(vN);
        col *= 1.0 - 0.3 * uWet * (kind < 0.5 ? 1.0 : 0.8);
        gl_FragColor = vec4(fog(twoTone(col, nn, shadowAt(vWorld, nn)), vWorld), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  mat.extensions = { derivatives: true };
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.frustumCulled = false;
  return { mesh, stats: { roads: roads.length, walks: walks.length, crossings, polys, marked, triangles: idx.length / 3 } };
}
