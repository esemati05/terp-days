// gameday.js: Saturday in College Park. Maryland Stadium (SECU Stadium) gets its seating bowl, a painted field,
// light towers and a scoreboard; thousands of fans fill the stands and do the wave; the Terps play on the field;
// fans stream in from the garages; tailgates fill the lots; touchdowns and nightfall set off fireworks over the
// stadium. At the Xfinity Center you can shoot free throws for the global leaderboard.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, solidMaterial } from './look.js';
import { inside } from './geom.js';
import { boom, roar, chime } from './game/sound.js';

const $ = id => document.getElementById(id);
const rng = (() => { let s = 98765; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const SHIRTS = ['#e21833', '#e21833', '#e21833', '#ffd200', '#ffd200', '#111111', '#f4f4f4', '#e21833', '#b0122a'];
const SKINS = ['#f1c9a5', '#d9a77c', '#a8754e', '#6e4a30', '#ffdfc4', '#c68d62'];

// A simple fan: shirt-coloured body and arms (tinted per instance), skin head. aTint marks what takes the shirt colour.
function fanGeometry() {
  const parts = [], tint = [];
  const add = (g, hex, t) => { paint(g, hex); parts.push(g); tint.push(new Float32Array(g.attributes.position.count).fill(t)); };
  add(new THREE.BoxGeometry(0.44, 0.62, 0.26).translate(0, 1.05, 0), '#ffffff', 1);
  add(new THREE.BoxGeometry(0.4, 0.72, 0.24).translate(0, 0.38, 0), '#2b3446', 0);
  add(new THREE.BoxGeometry(0.24, 0.26, 0.24).translate(0, 1.5, 0), '#e0b090', 0);
  add(new THREE.BoxGeometry(0.1, 0.5, 0.1).translate(-0.29, 1.08, 0), '#ffffff', 1);
  add(new THREE.BoxGeometry(0.1, 0.5, 0.1).translate(0.29, 1.08, 0), '#ffffff', 1);
  const g = mergeGeometries(parts); let n = 0; const a = new Float32Array(g.attributes.position.count); for (const t of tint) { a.set(t, n); n += t.length; }
  g.setAttribute('aTint', new THREE.BufferAttribute(a, 1)); return g;
}
// the shared solid material, plus a hop: each fan jumps when the wave passes (aAng) and when the crowd is hyped
function crowdMaterial(U) {
  const m = solidMaterial(); m.uniforms.uTime = U.time; m.uniforms.uHype = U.hype; m.uniforms.uWave = U.wave;
  m.vertexShader = m.vertexShader.replace('void main() {', 'attribute float aAng, aPhase; uniform float uTime, uHype, uWave;\n      void main() {')
    .replace('vec4 wp = m * vec4(position, 1.0);', `vec4 wp = m * vec4(position, 1.0);
        float wave = uWave * smoothstep(0.82, 1.0, cos(aAng - uTime * 0.9));
        float hop = uHype * max(0.0, sin(uTime * 9.0 + aPhase * 6.283)) * 0.35;
        wp.y += wave * 0.9 + hop;`);
  return m;
}

export function createGameDay({ scene, data, player, game, records, heightAt, day, races, mobile, food }) {
  // ------------------------------------------------------------------ the field's frame (from OSM "Capital One Field")
  const area = (data.areas || []).find(a => a.name === 'Capital One Field');
  let C = [-411, -363.5], u = [0.81, 0.587];
  if (area) {
    const q = area.rings[0], P = []; for (let i = 0; i < q.length; i += 2) P.push([q[i], q[i + 1]]);
    C = [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
    let best = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; } }
  }
  const v = [-u[1], u[0]];                                     // across the field
  const W = (s, t) => [C[0] + u[0] * s + v[0] * t, C[1] + u[1] * s + v[1] * t];  // field coords → world
  const Y0 = heightAt(C[0], C[1]), rot = Math.atan2(-u[1], u[0]);
  const group = new THREE.Group(); scene.add(group);
  const mat = solidMaterial();
  // ------------------------------------------------------------------ the painted field
  {
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 900; const g = cv.getContext('2d');
    const X = s => (s + 60) / 120 * 2048, Z = t => (t + 26.5) / 53 * 900;   // 120 m × 53 m including end zones
    for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#3f7d3a' : '#468a40'; g.fillRect(X(-50 + i * 100 / 20 - 0) , 0, 2048 / 24 + 2, 900); }
    g.fillStyle = '#3f7d3a'; for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#3d7a37' : '#478c41'; g.fillRect(X(-50 + i * 5), 0, X(5) - X(0) + 1, 900); }
    g.fillStyle = '#b0122a'; g.fillRect(0, 0, X(-50), 900); g.fillStyle = '#111'; g.fillRect(X(50), 0, 2048 - X(50), 900);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(4, Z(-24.4), 2040, Z(24.4) - Z(-24.4));
    for (let y = -50; y <= 50; y += 5) { g.lineWidth = y % 10 ? 3 : 5; g.beginPath(); g.moveTo(X(y), Z(-24.4)); g.lineTo(X(y), Z(24.4)); g.stroke(); }
    g.fillStyle = '#fff'; g.font = 'bold 44px system-ui'; g.textAlign = 'center';
    for (let y = -40; y <= 40; y += 10) { const n = 50 - Math.abs(y); g.save(); g.translate(X(y), Z(-16)); g.fillText(String(n), 0, 0); g.restore(); g.save(); g.translate(X(y), Z(16)); g.rotate(Math.PI); g.fillText(String(n), 0, 0); g.restore(); }
    g.font = 'bold 120px Georgia'; g.save(); g.translate(X(-55), 450); g.rotate(-Math.PI / 2); g.fillStyle = '#ffd200'; g.fillText('MARYLAND', 0, 40); g.restore();
    g.save(); g.translate(X(55), 450); g.rotate(Math.PI / 2); g.fillStyle = '#e21833'; g.fillText('TERPS', 0, 40); g.restore();
    g.beginPath(); g.arc(1024, 450, 110, 0, Math.PI * 2); g.fillStyle = '#e21833'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#ffd200'; g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 150px Georgia'; g.fillText('M', 1024, 503);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const field = new THREE.Mesh(new THREE.PlaneGeometry(120, 53).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -4 }));
    field.rotation.y = rot; field.position.set(C[0], Y0 + 0.06, C[1]); field.layers.set(1); group.add(field);
  }
  // ------------------------------------------------------------------ the seating bowl (rounded-rectangle tiers)
  const ROWS = 30, DEP = 0.85, RISE = 0.44, A0 = 64, B0 = 33, SEG = 160, WALL = 1.4;
  const ring = (a, b, th) => { const c = Math.cos(th), s = Math.sin(th), e = 0.5; return [Math.sign(c) * Math.pow(Math.abs(c), e) * a, Math.sign(s) * Math.pow(Math.abs(s), e) * b]; };
  const gapAt = th => Math.abs(Math.atan2(Math.sin(th), Math.cos(th)) - Math.PI) < 0.14 || Math.abs(Math.atan2(Math.sin(th), Math.cos(th)) + Math.PI) < 0.14; // west end: tunnel + scoreboard
  const seatsXY = [];
  const NORTH = th => Math.sin(th) < -0.5 && Math.abs(Math.cos(th)) < 0.86;      // the upper deck runs along the north side
  const rowsAt = th => NORTH(th) ? ROWS + 22 : ROWS, liftAt = k => (k > ROWS ? 4.2 : 0);
  const topY = Y0 + WALL + ROWS * RISE;
  {
    const pos = [], col = [];
    const red = new THREE.Color('#b8142c'), red2 = new THREE.Color('#9e1026'), grey = new THREE.Color('#8f8a82'), conc = new THREE.Color('#bdb6aa'), brick = new THREE.Color('#8f4634'), pad = new THREE.Color('#151515'), steel = new THREE.Color('#6d6f73');
    const P3 = (a, b, th, y) => { const [s, t] = ring(a, b, th), [x, z] = W(s, t); return [x, y, z]; };
    // a quad whose triangles are wound so the normal points the way we want: up, in (toward the field) or out
    const quad = (p0, p1, p2, p3, c, want) => {
      const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2], bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const dot = want === 'up' ? ny : (C[0] - p0[0]) * nx + (C[1] - p0[2]) * nz;
      const flip = want === 'out' ? dot > 0 : dot < 0;
      const tri = flip ? [p0, p2, p1, p0, p3, p2] : [p0, p1, p2, p0, p2, p3];
      for (const p of tri) { pos.push(...p); col.push(c.r, c.g, c.b); }
    };
    for (let i = 0; i < SEG; i++) {
      const t0 = i / SEG * Math.PI * 2, t1 = (i + 1) / SEG * Math.PI * 2, tm = (t0 + t1) / 2; if (gapAt(tm)) continue;
      const KM = rowsAt(tm);
      for (let k = 0; k <= KM; k++) {
        const a0 = A0 + k * DEP, b0 = B0 + k * DEP, a1 = a0 + DEP, b1 = b0 + DEP, y = Y0 + WALL + k * RISE + liftAt(k), yN = Y0 + WALL + (k + 1) * RISE + liftAt(k + 1);
        const aisle = i % 10 === 0, c = k === ROWS && KM === ROWS ? conc : k === KM ? conc : aisle ? grey : (k % 2 ? red : red2);
        quad(P3(a0, b0, t0, y), P3(a0, b0, t1, y), P3(a1, b1, t1, y), P3(a1, b1, t0, y), c, 'up');                         // tread
        if (k < KM) quad(P3(a1, b1, t0, y), P3(a1, b1, t1, y), P3(a1, b1, t1, yN), P3(a1, b1, t0, yN), conc, 'in');        // riser
        if (k === 0) quad(P3(a0, b0, t0, Y0), P3(a0, b0, t1, Y0), P3(a0, b0, t1, y), P3(a0, b0, t0, y), pad, 'in');       // padded field wall
        if (k === ROWS + 1) quad(P3(a0, b0, t0, topY), P3(a0, b0, t1, topY), P3(a0, b0, t1, y), P3(a0, b0, t0, y), steel, 'in'); // upper deck fascia
        if (k === KM) {                                                                                                      // the outside façade
          quad(P3(a1, b1, t1, Y0 - 3), P3(a1, b1, t0, Y0 - 3), P3(a1, b1, t0, y + 2.4), P3(a1, b1, t1, y + 2.4), KM > ROWS ? steel : brick, 'out');
          quad(P3(a1, b1, t0, y), P3(a1, b1, t1, y), P3(a1, b1, t1, y + 2.4), P3(a1, b1, t0, y + 2.4), conc, 'in');
          quad(P3(a1, b1, t0, y + 2.4), P3(a1, b1, t1, y + 2.4), P3(a1 + 0.3, b1 + 0.3, t1, y + 2.4), P3(a1 + 0.3, b1 + 0.3, t0, y + 2.4), conc, 'up');
        }
        if (k < KM && !aisle && (i % 2 === 0 || !mobile)) for (let j = 0; j < 2; j++) { const th = t0 + (t1 - t0) * (j + 0.5) / 2, [s, t] = ring(a0 + DEP * 0.55, b0 + DEP * 0.55, th); seatsXY.push([...W(s, t), y, th]); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const bowl = new THREE.Mesh(g, mat); bowl.receiveShadow = true; bowl.castShadow = true; group.add(bowl);
  }
  // keep walkers out of the stands: the bowl is solid except the west tunnel (fliers pass over)
  const metric = (s, t, a, b) => (s / a) ** 4 + (t / b) ** 4;
  function blockBowl() {
    const p = player.pos, dx = p.x - C[0], dz = p.z - C[1], s = dx * u[0] + dz * u[1], t = dx * v[0] + dz * v[1];
    const th = Math.atan2(t / B0, s / A0); if (gapAt(th)) return;
    const KM = rowsAt(th), aO = A0 + (KM + 1) * DEP, bO = B0 + (KM + 1) * DEP;
    if (p.y > Y0 + WALL + KM * RISE + liftAt(KM) + 2.6) return;
    const rin = metric(s, t, A0, B0) ** 0.25, rout = metric(s, t, aO, bO) ** 0.25;
    if (rin <= 1 || rout >= 1) return;
    const k = (1 - 1 / rin) < (1 / rout - 1) * 0.6 ? 0.999 / rin : 1.001 / rout;   // push back to the field side or the outside, whichever is nearer
    const ns = s * k, nt = t * k; p.x = C[0] + u[0] * ns + v[0] * nt; p.z = C[1] + u[1] * ns + v[1] * nt;
  }
  // light towers and the scoreboard
  const parts = [];
  for (const [s, t] of [[-70, -48], [70, -48], [-70, 48], [70, 48]]) {
    const [x, z] = W(s * 1.12, t * 1.12), y = heightAt(x, z);
    parts.push(paint(new THREE.CylinderGeometry(0.5, 0.9, 42, 8).translate(x, y + 21, z), '#9a9a9a'));
    parts.push(paint(new THREE.BoxGeometry(7, 3.2, 1.2).rotateY(rot).translate(x, y + 43, z), '#3a3a3a'));
  }
  const sbPos = W(-(A0 + 14), 0), sbY = Y0 + 14;
  parts.push(paint(new THREE.BoxGeometry(1.2, 14, 1.2).translate(...[sbPos[0] - v[0] * 8, sbY - 7, sbPos[1] - v[1] * 8]), '#555'));
  parts.push(paint(new THREE.BoxGeometry(1.2, 14, 1.2).translate(...[sbPos[0] + v[0] * 8, sbY - 7, sbPos[1] + v[1] * 8]), '#555'));
  parts.push(paint(new THREE.BoxGeometry(2, 11, 24).rotateY(rot).translate(sbPos[0] - u[0] * 1.1, sbY + 5, sbPos[1] - u[1] * 1.1), '#1a1a1a'));
  // goalposts
  for (const e of [-1, 1]) {
    const [x, z] = W(e * 55, 0); parts.push(paint(new THREE.CylinderGeometry(0.12, 0.12, 3, 6).translate(x, Y0 + 1.5, z), '#ffd200'));
    parts.push(paint(new THREE.BoxGeometry(0.15, 0.15, 5.6).rotateY(rot).translate(x, Y0 + 3, z), '#ffd200'));
    for (const t of [-2.8, 2.8]) { const [px, pz] = W(e * 55, t); parts.push(paint(new THREE.CylinderGeometry(0.08, 0.08, 9, 6).translate(px, Y0 + 7.5, pz), '#ffd200')); }
  }
  const towers = new THREE.Mesh(mergeGeometries(parts), mat); towers.castShadow = true; group.add(towers);
  const lights = []; for (const [s, t] of [[-70, -48], [70, -48], [-70, 48], [70, 48]]) { const [x, z] = W(s * 1.12, t * 1.12), y = heightAt(x, z); const m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.6), new THREE.MeshBasicMaterial({ color: '#fffbe8', fog: false, side: THREE.DoubleSide })); m.position.set(x, y + 43, z); m.lookAt(C[0], Y0, C[1]); m.translateZ(0.7); m.layers.set(1); group.add(m); lights.push(m); }
  const sbCv = document.createElement('canvas'); sbCv.width = 1024; sbCv.height = 460; const sbTex = new THREE.CanvasTexture(sbCv); sbTex.colorSpace = THREE.SRGBColorSpace;
  const sb = new THREE.Mesh(new THREE.PlaneGeometry(23, 10.3), new THREE.MeshBasicMaterial({ map: sbTex, fog: false })); sb.position.set(sbPos[0] + u[0] * 0.05, sbY + 5, sbPos[1] + u[1] * 0.05); sb.rotation.y = rot - Math.PI / 2; sb.layers.set(1); group.add(sb);
  const G = { home: 0, away: 0, q: 1, clock: 900, down: 1, togo: 10, los: -25, poss: 1, phase: 'huddle', t: 0, msg: '' };
  function drawBoard(flash) {
    const g = sbCv.getContext('2d'); g.fillStyle = '#0d0d0d'; g.fillRect(0, 0, 1024, 460);
    g.fillStyle = '#e21833'; g.fillRect(0, 0, 1024, 70); g.fillStyle = '#fff'; g.font = 'bold 50px system-ui'; g.textAlign = 'center'; g.fillText('MARYLAND STADIUM', 512, 52);
    g.font = 'bold 54px system-ui'; g.fillStyle = '#ffd200'; g.fillText('TERPS', 256, 140); g.fillStyle = '#ddd'; g.fillText('VISITORS', 768, 140);
    g.font = 'bold 150px ui-monospace, monospace'; g.fillStyle = '#ffb020'; g.fillText(String(G.home), 256, 290); g.fillText(String(G.away), 768, 290);
    const mm = Math.floor(G.clock / 60), ss = String(Math.floor(G.clock % 60)).padStart(2, '0');
    g.font = 'bold 56px ui-monospace, monospace'; g.fillStyle = '#fff'; g.fillText(`Q${G.q}  ${mm}:${ss}`, 512, 225);
    g.font = '36px system-ui'; g.fillStyle = '#9ad'; g.fillText(`${['', '1st', '2nd', '3rd', '4th'][G.down]} & ${G.togo}   ·   ball on ${Math.round(50 - Math.abs(G.los))}`, 512, 385);
    if (flash) { g.fillStyle = 'rgba(226,24,51,.92)'; g.fillRect(0, 300, 1024, 160); g.fillStyle = '#ffd200'; g.font = 'bold 96px system-ui'; g.fillText(flash, 512, 415); }
    sbTex.needsUpdate = true;
  }
  drawBoard();
  // ------------------------------------------------------------------ the crowd
  const U = { time: { value: 0 }, hype: { value: 0.15 }, wave: { value: 0 } };
  const fanGeo = fanGeometry(), cmat = crowdMaterial(U);
  const occ = mobile ? 0.35 : 0.72, chosen = seatsXY.filter(() => rng() < occ);
  const crowd = new THREE.InstancedMesh(fanGeo.clone(), cmat, chosen.length);
  const ang = new Float32Array(chosen.length), ph = new Float32Array(chosen.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  chosen.forEach(([x, z, y, th], i) => {
    const face = Math.atan2(C[0] - x, C[1] - z) + Math.PI;   // facing the field
    Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), face); M4.compose(new THREE.Vector3(x, y, z), Q, S1); crowd.setMatrixAt(i, M4);
    crowd.setColorAt(i, col.set(SHIRTS[Math.floor(rng() * SHIRTS.length)])); ang[i] = th; ph[i] = rng();
  });
  crowd.geometry.setAttribute('aAng', new THREE.InstancedBufferAttribute(ang, 1)); crowd.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(ph, 1));
  crowd.frustumCulled = false; crowd.layers.set(1); group.add(crowd);
  // ------------------------------------------------------------------ players on the field and the ball
  const team = [];
  const plMesh = new THREE.InstancedMesh(fanGeo.clone(), solidMaterial(), 22); plMesh.frustumCulled = false; group.add(plMesh);
  for (let i = 0; i < 22; i++) { team.push({ side: i < 11 ? 1 : -1, s: 0, t: 0, ts: 0, tt: 0, k: i % 11 }); plMesh.setColorAt(i, col.set(i < 11 ? '#e21833' : '#f4f4f4')); }
  const ball = new THREE.Mesh(paint(new THREE.SphereGeometry(0.18, 8, 6).scale(1, 0.7, 0.7), '#6b3a1c'), mat); group.add(ball);
  const FORM = [[0, 0], [0, -1.2], [0, 1.2], [0, -2.4], [0, 2.4], [-1.3, -3.7], [-1.3, 3.7], [-5, 0], [-6.5, 0], [-1, -14], [-1, 14]];
  const DFORM = [[1.2, -1], [1.2, 1], [1.2, -3], [1.2, 3], [5, -4], [5, 0], [5, 4], [9, -12], [9, 12], [14, -6], [14, 6]];
  let carrier = 7, ballAir = null, roarT = 0, hype = 0.15, flash = '', flashT = 0;
  function lineUp() {
    const o = G.poss; team.forEach(p => { const f = (p.side === o ? FORM : DFORM)[p.k]; p.ts = G.los + o * f[0]; p.tt = f[1]; });
  }
  function startPlay() {
    G.phase = 'play'; G.t = 0; const r = rng();
    G.kind = r < 0.35 ? 'pass' : 'run'; G.gain = G.kind === 'pass' ? (rng() < 0.62 ? 6 + rng() * 22 : 0) : (rng() < 0.9 ? -2 + rng() * 9 : 15 + rng() * 30);
    carrier = G.poss === 1 ? 7 : 18; const qb = G.poss === 1 ? 7 : 18;
    if (G.kind === 'pass') { carrier = (G.poss === 1 ? 9 : 20) + (rng() < 0.5 ? 0 : 1); ballAir = { from: qb, to: carrier, t: 0 }; }
  }
  function endPlay() {
    const o = G.poss; G.los += o * G.gain; G.togo -= G.gain; G.clock = Math.max(0, G.clock - (25 + rng() * 15));
    if (G.los * o >= 50) { // touchdown
      if (o === 1) { G.home += 7; touchdown(true); } else { G.away += 7; touchdown(false); }
      G.poss = -o; G.los = 25 * o; G.down = 1; G.togo = 10;   // kickoff: the other side starts at its own 25
    } else if (G.togo <= 0) { G.down = 1; G.togo = 10; hype = Math.min(1, hype + 0.25); }
    else if (++G.down > 4) { G.poss = -o; G.down = 1; G.togo = 10; }
    if (Math.abs(G.los) > 49) G.los = Math.sign(G.los) * 45;
    if (G.clock <= 0) { G.clock = 900; G.q = G.q % 4 + 1; if (G.q === 1) { G.home = G.away = 0; } }
    G.phase = 'huddle'; G.t = 0; drawBoard(flash && flashT > 0 ? flash : ''); lineUp();
  }
  function touchdown(home) {
    flash = home ? 'TOUCHDOWN TERPS!' : 'Visitors score'; flashT = 6; hype = home ? 1 : 0.1; drawBoard(flash);
    if (home) { for (let i = 0; i < 9; i++) setTimeout(() => launch(true), i * 380); const d = Math.hypot(player.pos.x - C[0], player.pos.z - C[1]); if (d < 160) game.toast('🏈 TOUCHDOWN TERPS! The stadium erupts.'); }
  }
  lineUp(); team.forEach(p => { p.s = p.ts; p.t = p.tt; });
  // ------------------------------------------------------------------ fans streaming in from the garages and lots
  const recs = records.list || records;
  const blocked = (x, z) => { for (const b of recs) { if (!b.box || b.hidden) continue; if (x < b.box[0] || x > b.box[2] || z < b.box[1] || z > b.box[3]) continue; if (inside(b.rings, x, z)) return true; } return false; };
  const gates = [0, Math.PI / 2, -Math.PI / 2, 0.8, -0.8, 2.3, -2.3].map(th => { const [s, t] = ring(A0 + ROWS * DEP + 4, B0 + ROWS * DEP + 4, th); return W(s, t); });
  const routes = [];
  for (let tries = 0; tries < 400 && routes.length < 14; tries++) {
    const a = rng() * Math.PI * 2, r = 190 + rng() * 170, sx = C[0] + Math.cos(a) * r, sz = C[1] + Math.sin(a) * r;
    if (blocked(sx, sz)) continue;
    const gt = gates.reduce((b, g) => Math.hypot(g[0] - sx, g[1] - sz) < Math.hypot(b[0] - sx, b[1] - sz) ? g : b);
    let ok = true; const L = Math.hypot(gt[0] - sx, gt[1] - sz); for (let d = 0; d < L - 6 && ok; d += 4) { const f = d / L; if (blocked(sx + (gt[0] - sx) * f, sz + (gt[1] - sz) * f)) ok = false; }
    if (ok) routes.push([sx, sz, gt[0], gt[1], L]);
  }
  const NW = routes.length ? (mobile ? 50 : 160) : 0;
  const walkers = new THREE.InstancedMesh(fanGeo.clone(), solidMaterial(), Math.max(1, NW)); walkers.frustumCulled = false; walkers.count = NW; group.add(walkers);
  const W8 = []; for (let i = 0; i < NW; i++) { W8.push({ r: i % routes.length, f: rng(), sp: 1.2 + rng() * 0.6, off: (rng() - 0.5) * 3 }); walkers.setColorAt(i, col.set(SHIRTS[i % SHIRTS.length])); }
  // ------------------------------------------------------------------ tailgates
  const tail = [], tparts = [], smokeAt = [];
  {
    let tries = 0;
    while (tail.length < (mobile ? 8 : 16) && tries++ < 600) {
      const a = rng() * Math.PI * 2, r = 120 + rng() * 120, x = C[0] + Math.cos(a) * r, z = C[1] + Math.sin(a) * r;
      if (blocked(x, z) || blocked(x + 4, z) || blocked(x - 4, z) || blocked(x, z + 4) || blocked(x, z - 4) || tail.some(t => Math.hypot(t.x - x, t.z - z) < 14)) continue;
      const y = heightAt(x, z); if (Math.abs(heightAt(x + 4, z) - y) > 1 || Math.abs(heightAt(x, z + 4) - y) > 1) continue;
      const yaw = rng() * Math.PI, c = tail.length % 2 ? '#e21833' : '#ffd200';
      const T = (g, hex) => tparts.push(paint(g.rotateY(yaw).translate(x, y, z), hex));
      T(new THREE.ConeGeometry(2.6, 0.8, 4, 1).rotateY(Math.PI / 4).translate(0, 2.75, 0), c);                    // canopy
      for (const [a2, b2] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) T(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 4).translate(a2, 1.2, b2), '#ddd');
      T(new THREE.BoxGeometry(1.8, 0.06, 0.8).translate(0, 0.76, 0), '#f4f4f4'); T(new THREE.BoxGeometry(1.6, 0.7, 0.05).translate(0, 0.38, 0), '#ccc');
      T(new THREE.CylinderGeometry(0.35, 0.3, 0.4, 10).translate(2.6, 0.9, 0.6), '#222'); T(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 4).translate(2.6, 0.4, 0.6), '#333');
      T(new THREE.BoxGeometry(2.0, 1.1, 4.4).translate(-1, 0.75, -4.6), ['#2d4a6b', '#c0c0c0', '#8a1a1a', '#222', '#f4f4f4'][tail.length % 5]); T(new THREE.BoxGeometry(1.8, 0.7, 2.6).translate(-1, 1.6, -4.9), '#3a4a55');
      T(new THREE.BoxGeometry(0.6, 0.1, 1.2).rotateX(-0.25).translate(-1.5, 0.25, 4), '#e21833'); T(new THREE.BoxGeometry(0.6, 0.1, 1.2).rotateX(0.25).translate(-1.5, 0.25, 11.5), '#ffd200'); // cornhole boards
      const gx = x + Math.cos(yaw) * 2.6 + Math.sin(yaw) * 0.6, gz = z - Math.sin(yaw) * 2.6 + Math.cos(yaw) * 0.6; smokeAt.push([gx, y + 1.2, gz]);
      tail.push({ x, z, y, yaw, fed: false });
    }
  }
  if (tparts.length) { const tm = new THREE.Mesh(mergeGeometries(tparts), mat); tm.castShadow = true; group.add(tm); }
  const tailFans = new THREE.InstancedMesh(fanGeo.clone(), solidMaterial(), Math.max(1, tail.length * 5)); tailFans.frustumCulled = false; group.add(tailFans);
  tail.forEach((t, i) => { for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + rng(), r = 2.2 + rng() * 1.6, x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r; Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(t.x - x, t.z - z) + Math.PI); M4.compose(new THREE.Vector3(x, heightAt(x, z), z), Q, S1); tailFans.setMatrixAt(i * 5 + k, M4); tailFans.setColorAt(i * 5 + k, col.set(SHIRTS[(i + k) % SHIRTS.length])); } });
  // grill smoke
  const smokeN = smokeAt.length * 10, smokeGeo = new THREE.BufferGeometry(), smokePos = new Float32Array(Math.max(1, smokeN) * 3), smokeLife = new Float32Array(Math.max(1, smokeN));
  for (let i = 0; i < smokeN; i++) smokeLife[i] = rng() * 3;
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ color: '#d8d4cc', size: 1.4, transparent: true, opacity: 0.35, depthWrite: false })); smoke.frustumCulled = false; smoke.layers.set(1); group.add(smoke);
  game.extra.push(p => {
    if (player.flying || player.driving) return null;
    for (const t of tail) { const d = Math.hypot(p.x - t.x, p.z - t.z); if (d < 3.6) return { d, kind: 'eat', label: t.fed ? 'Talk ball with the tailgaters' : 'Grab a burger at the tailgate', run: () => { if (!t.fed) { t.fed = true; game.state.energy = Math.min(100, (game.state.energy ?? 100) + 30); game.toast('🍔 "Here, have a burger! Go Terps!" +30 energy'); game.gain(5, 'Tailgated'); } else game.toast(['🗣️ "Our defense is looking crazy this year."', '🗣️ "Fear the Turtle!"', '🗣️ "Want to play cornhole after kickoff?"', '🗣️ "I have been coming to games since 1998."'][Math.floor(Math.random() * 4)]); } }; }
    return null;
  });
  // ------------------------------------------------------------------ fireworks
  const FN = mobile ? 1500 : 4000, fGeo = new THREE.BufferGeometry(), fPos = new Float32Array(FN * 3), fCol = new Float32Array(FN * 3), fVel = new Float32Array(FN * 3), fLife = new Float32Array(FN);
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3)); fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const fMat = new THREE.PointsMaterial({ size: 6, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true, toneMapped: false });
  const fireworks = new THREE.Points(fGeo, fMat); fireworks.frustumCulled = false; fireworks.layers.set(1); scene.add(fireworks);
  for (let i = 0; i < FN; i++) fPos[i * 3 + 1] = -9999;
  let fNext = 0; const rockets = [];
  const PAL = [['#ff1a3c', '#ff1a3c'], ['#ffd200', '#ffd200'], ['#ff1a3c', '#ffd200'], ['#ffffff', '#3aa0ff'], ['#ff7a1a', '#ffd200'], ['#ff3ad4', '#9a4dff'], ['#3aff7a', '#ffffff']];
  function launchAt(x, z, y0 = heightAt(x, z), big = Math.random() < 0.35) { rockets.push({ x, z, y: y0 + 3, vy: 44 + rng() * 12, top: y0 + 55 + rng() * 35, big, pal: PAL[Math.floor(rng() * PAL.length)] }); }
  function launch(big = false) {
    const [s, t] = [(rng() - 0.5) * 90, (rng() - 0.5) * 60], [x, z] = W(s, t);
    rockets.push({ x, z, y: Y0 + 5, vy: 48 + rng() * 14, top: Y0 + 70 + rng() * 45, big, pal: PAL[Math.floor(rng() * PAL.length)] });
  }
  function burst(r) {
    const n = r.big ? 260 : 170, c1 = new THREE.Color(r.pal[0]), c2 = new THREE.Color(r.pal[1]), sp = r.big ? 30 : 22, ring2 = rng() < 0.3;
    for (let k = 0; k < n; k++) {
      const i = fNext; fNext = (fNext + 1) % FN;
      let dx, dy, dz; if (ring2) { const a = k / n * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a) * 0.3; dz = Math.sin(a); } else { do { dx = rng() * 2 - 1; dy = rng() * 2 - 1; dz = rng() * 2 - 1; } while (dx * dx + dy * dy + dz * dz > 1); const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; }
      const m = sp * (0.75 + rng() * 0.35); fPos.set([r.x, r.y, r.z], i * 3); fVel.set([dx * m, dy * m, dz * m], i * 3); fLife[i] = 2.2 + rng() * 0.8;
      const c = k % 2 ? c1 : c2; fCol.set([c.r, c.g, c.b], i * 3);
    }
    boom(Math.hypot(player.pos.x - r.x, player.pos.y - r.y, player.pos.z - r.z));
  }
  // ------------------------------------------------------------------ Xfinity Center free throws
  const xf = recs.find(b => b.name && /Xfinity/i.test(b.name));
  let ftDoor = [109, -858];
  if (xf) { let best = null; for (const q of xf.rings) for (const [x, z] of q) { const d = Math.hypot(x - 100, z + 700); if (!best || d < best[2]) best = [x, z, d]; } if (best) { const cx = (xf.box[0] + xf.box[2]) / 2, cz = (xf.box[1] + xf.box[3]) / 2, L = Math.hypot(best[0] - cx, best[1] - cz) || 1; ftDoor = [best[0] + (best[0] - cx) / L * 3, best[1] + (best[1] - cz) / L * 3]; } }
  {
    const y = heightAt(...ftDoor), P2 = [];
    P2.push(paint(new THREE.CylinderGeometry(0.08, 0.1, 3.05, 8).translate(ftDoor[0], y + 1.52, ftDoor[1] - 0.4), '#777'));
    P2.push(paint(new THREE.BoxGeometry(1.8, 1.05, 0.05).translate(ftDoor[0], y + 3.4, ftDoor[1] - 0.35), '#f4f4f4'));
    P2.push(paint(new THREE.TorusGeometry(0.23, 0.02, 6, 16).rotateX(Math.PI / 2).translate(ftDoor[0], y + 3.05, ftDoor[1] - 0.06), '#ff6a00'));
    const hoop = new THREE.Mesh(mergeGeometries(P2), mat); hoop.castShadow = true; group.add(hoop);
  }
  game.extra.push(p => { if (player.flying || player.driving) return null; const d = Math.hypot(p.x - ftDoor[0], p.z - ftDoor[1]); return d < 3.5 ? { d, kind: 'ft', label: 'Shoot free throws at the Xfinity Center', run: freeThrows } : null; });
  const FT = { on: false };
  function freeThrows() {
    game.open('ftgame'); Object.assign(FT, { on: true, shot: 0, made: 0, m: 0, dir: 1, fly: null, zone: 0.16, msg: 'Tap or press Space when the marker is in the green.' }); drawFT();
  }
  function ftShoot() {
    if (!FT.on || FT.fly || FT.shot >= 10) return;
    const c = 0.5, d = Math.abs(FT.m - c), good = d < FT.zone / 2, rim = !good && d < FT.zone / 2 + 0.05 && Math.random() < 0.35;
    FT.fly = { t: 0, in: good || rim, off: (FT.m - c) * 2, rim }; FT.shot++;
  }
  function drawFT() {
    const cv = $('ftcanvas'); if (!cv) return; const g = cv.getContext('2d'), Wd = cv.width, H = cv.height;
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#1b1f2a'); grd.addColorStop(1, '#3a2a1a'); g.fillStyle = grd; g.fillRect(0, 0, Wd, H);
    g.fillStyle = '#c89a5a'; g.fillRect(0, H * 0.72, Wd, H * 0.28); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.ellipse(Wd / 2, H * 0.86, 90, 18, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#f4f4f4'; g.fillRect(Wd / 2 - 70, 40, 140, 90); g.strokeStyle = '#e21833'; g.lineWidth = 4; g.strokeRect(Wd / 2 - 70, 40, 140, 90); g.strokeRect(Wd / 2 - 25, 80, 50, 40);
    g.strokeStyle = '#ff6a00'; g.lineWidth = 5; g.beginPath(); g.moveTo(Wd / 2 - 30, 125); g.lineTo(Wd / 2 + 30, 125); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(Wd / 2 - 28 + i * 11, 127); g.lineTo(Wd / 2 - 18 + i * 7, 165); g.stroke(); }
    // the meter
    const mx = 30, mw = Wd - 60, my = H - 46; g.fillStyle = '#222'; g.fillRect(mx, my, mw, 18); g.fillStyle = '#3ad46a'; g.fillRect(mx + mw * (0.5 - FT.zone / 2), my, mw * FT.zone, 18);
    g.fillStyle = '#ffd200'; g.fillRect(mx + mw * FT.m - 3, my - 6, 6, 30);
    // the ball
    let bx = Wd / 2, by = H * 0.8, br = 26;
    if (FT.fly) { const t = FT.fly.t, tx = Wd / 2 + FT.fly.off * 90, ty = 112; bx = Wd / 2 + (tx - Wd / 2) * t; by = H * 0.8 + (ty - H * 0.8) * t - Math.sin(t * Math.PI) * 140; br = 26 - 12 * t; if (t > 1) { by = FT.fly.in ? 112 + (t - 1) * 160 : 112 + (t - 1) * 100; bx += FT.fly.in ? 0 : (t - 1) * 160 * Math.sign(FT.fly.off || 1); } }
    g.fillStyle = '#e07020'; g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#3a1a0a'; g.lineWidth = 2; g.beginPath(); g.moveTo(bx - br, by); g.lineTo(bx + br, by); g.moveTo(bx, by - br); g.lineTo(bx, by + br); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 22px system-ui'; g.textAlign = 'left'; g.fillText(`Made ${FT.made} / ${FT.shot}`, 16, 28); g.textAlign = 'right'; g.fillText(`Shots left ${10 - FT.shot}`, Wd - 16, 28);
    g.textAlign = 'center'; g.font = '16px system-ui'; g.fillStyle = '#ddd'; g.fillText(FT.msg, Wd / 2, H * 0.68);
  }
  function ftUpdate(dt) {
    if (!FT.on) return; if (!$('ftgame').classList.contains('open')) { FT.on = false; return; }
    const speed = 0.9 + FT.made * 0.12; FT.m += FT.dir * dt * speed; if (FT.m > 1) { FT.m = 1; FT.dir = -1; } if (FT.m < 0) { FT.m = 0; FT.dir = 1; }
    if (FT.fly) {
      FT.fly.t += dt * 1.3;
      if (FT.fly.t > 1.6) { if (FT.fly.in) { FT.made++; FT.msg = FT.fly.rim ? 'Off the rim... and in!' : 'Swish! 🏀'; chime('xp'); FT.zone = Math.max(0.07, FT.zone - 0.012); } else FT.msg = 'Clank. Next one.'; FT.fly = null; if (FT.shot >= 10) ftDone(); }
    }
    drawFT();
  }
  async function ftDone() {
    FT.msg = `Final: ${FT.made} / 10`; drawFT(); const S = game.state; if (FT.made >= (S.ftBest ?? -1) + 1 || FT.made >= 7) game.gain(FT.made >= 8 ? 25 : 10, `Free throws: ${FT.made}/10`);
    S.ftBest = Math.max(S.ftBest ?? 0, FT.made); game.save();
    setTimeout(async () => { FT.on = false; game.closeAll(); await races.submit('freethrow', FT.made); game.toast(`🏀 ${FT.made}/10 free throws. Best ${game.state.ftBest}/10`); }, 1400);
  }
  $('ftcanvas')?.addEventListener('pointerdown', e => { e.preventDefault(); ftShoot(); });
  addEventListener('keydown', e => { if (FT.on && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); e.stopPropagation(); ftShoot(); } }, true);
  $('ftgame')?.querySelector('.close')?.addEventListener('click', () => { FT.on = false; game.closeAll(); });
  // ------------------------------------------------------------------ the frame
  let showT = 0, nightShow = 0;
  function update(dt, t) {
    U.time.value = t; blockBowl();
    const px = player.pos.x, pz = player.pos.z, dist = Math.hypot(px - C[0], pz - C[1]), night = day.clock.night ?? 0;
    crowd.visible = dist < 700; plMesh.visible = ball.visible = dist < 400; tailFans.visible = smoke.visible = dist < 500;
    // the game itself
    G.t += dt;
    if (G.phase === 'huddle' && G.t > 6) startPlay();
    if (G.phase === 'play') {
      const o = G.poss, dur = 4.5, k = Math.min(1, G.t / dur);
      team.forEach((p, i) => {
        if (i === carrier) { p.s = G.los + o * G.gain * k; p.t = p.tt * (1 - k * 0.6); }
        else if (p.side !== o) { const c = team[carrier]; p.s += (c.s - p.s) * dt * (0.6 + p.k * 0.05); p.t += (c.t - p.t) * dt * 0.5; }
        else { p.s += o * dt * (p.k < 5 ? 0.6 : 2.4); }
      });
      if (G.t > dur + 0.6) endPlay();
    } else team.forEach(p => { p.s += (p.ts - p.s) * Math.min(1, dt * 1.4); p.t += (p.tt - p.t) * Math.min(1, dt * 1.4); });
    if (dist < 400) {
      team.forEach((p, i) => { const [x, z] = W(p.s, p.t); Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot + (p.side === G.poss ? (G.poss > 0 ? -Math.PI / 2 : Math.PI / 2) : (G.poss > 0 ? Math.PI / 2 : -Math.PI / 2))); M4.compose(new THREE.Vector3(x, Y0 + (G.phase === 'play' ? Math.abs(Math.sin(t * 9 + i)) * 0.08 : 0), z), Q, S1); plMesh.setMatrixAt(i, M4); });
      plMesh.instanceMatrix.needsUpdate = true;
      const c = team[carrier], [bx, bz] = W(c.s, c.t); ball.position.set(bx, Y0 + 1.1, bz);
      if (ballAir && G.phase === 'play') { const q = team[G.poss === 1 ? 7 : 18], f = Math.min(1, G.t / 1.4), [qx, qz] = W(q.s, q.t); ball.position.set(qx + (bx - qx) * f, Y0 + 1.6 + Math.sin(f * Math.PI) * 8, qz + (bz - qz) * f); if (f >= 1) ballAir = null; }
    }
    // the crowd's mood
    flashT -= dt; if (flashT < 0 && flash) { flash = ''; drawBoard(); }
    hype += (0.18 - hype) * dt * 0.15; U.hype.value = hype; U.wave.value = Math.max(0, Math.sin(t * 0.05)) > 0.6 ? 1 : 0;
    if (G.phase === 'play') hype = Math.min(1, hype + dt * 0.04);
    roar(dist < 260 ? (0.25 + hype * 0.75) * (1 - dist / 260) : 0);
    // streaming fans
    for (let i = 0; i < NW; i++) {
      const w = W8[i], r = routes[w.r]; w.f += w.sp * dt / r[4]; if (w.f > 1) { w.f = 0; w.r = Math.floor(Math.random() * routes.length); }
      const rr = routes[w.r], x = rr[0] + (rr[2] - rr[0]) * w.f - (rr[3] - rr[1]) / rr[4] * w.off, z = rr[1] + (rr[3] - rr[1]) * w.f + (rr[2] - rr[0]) / rr[4] * w.off;
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(rr[2] - rr[0], rr[3] - rr[1]) + Math.PI);
      M4.compose(new THREE.Vector3(x, heightAt(x, z) + Math.abs(Math.sin((t + i) * 6)) * 0.05, z), Q, S1); walkers.setMatrixAt(i, M4);
    }
    if (NW) walkers.instanceMatrix.needsUpdate = true;
    // grill smoke
    for (let i = 0; i < smokeN; i++) { smokeLife[i] += dt; const s0 = smokeAt[Math.floor(i / 10)]; if (smokeLife[i] > 3) smokeLife[i] = 0; const L = smokeLife[i]; smokePos.set([s0[0] + Math.sin(i * 7.1 + L) * 0.4 * L, s0[1] + L * 1.2, s0[2] + Math.cos(i * 3.3 + L) * 0.4 * L], i * 3); }
    if (smokeN) smokeGeo.attributes.position.needsUpdate = true;
    // stadium lights glow at night; nightly fireworks show
    for (const l of lights) l.material.color.setScalar(0.6 + night * 0.6);
    if (night > 0.6) { nightShow -= dt; if (nightShow < 0) { nightShow = 30; showT = 12; if (dist < 900) game.toast('🎆 Fireworks over Maryland Stadium!'); } }
    if (showT > 0) { showT -= dt; if (Math.random() < dt * 2.2) launch(Math.random() < 0.3); }
    for (let i = rockets.length - 1; i >= 0; i--) { const r = rockets[i]; r.y += r.vy * dt; r.vy -= 9 * dt; const k = fNext; fNext = (fNext + 1) % FN; fPos.set([r.x, r.y, r.z], k * 3); fVel.set([0, -2, 0], k * 3); fLife[k] = 0.5; fCol.set([1, 0.7, 0.35], k * 3); if (r.y >= r.top || r.vy < 6) { burst(r); rockets.splice(i, 1); } }
    for (let i = 0; i < FN; i++) { if (fLife[i] <= 0) continue; fLife[i] -= dt; const j = i * 3; if (fLife[i] <= 0) { fPos[j + 1] = -9999; continue; } fVel[j] *= 1 - 1.2 * dt; fVel[j + 1] = fVel[j + 1] * (1 - 1.2 * dt) - 7 * dt; fVel[j + 2] *= 1 - 1.2 * dt; fPos[j] += fVel[j] * dt; fPos[j + 1] += fVel[j + 1] * dt; fPos[j + 2] += fVel[j + 2] * dt; if (fLife[i] < 0.6) { fCol[j] *= 0.96; fCol[j + 1] *= 0.96; fCol[j + 2] *= 0.96; } }
    fGeo.attributes.position.needsUpdate = true; fGeo.attributes.color.needsUpdate = true;
    ftUpdate(dt);
  }
  return { update, launch, launchAt, touchdown, freeThrows, center: C, ftDoor, G, fans: chosen.length, tailgates: tail.length, routes: routes.length };
}
