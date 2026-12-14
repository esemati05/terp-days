// npcs.js: campus life. Students walking the footpaths, groups on McKeldin Mall (a juggling club, people lying in
// the grass reading, a frisbee pair, a spikeball game), and squirrels. Everything is instanced: one InstancedMesh per
// body part, so ~100 people and ~30 squirrels cost a dozen draw calls; poses are composed on the CPU each frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { solidMaterial, paint } from './look.js';
import { toPts, inside } from './geom.js';

const SHIRTS = ['#b23a2e', '#e0b53a', '#2f4f7a', '#f0ece2', '#3d6b4a', '#6b3f73', '#222428', '#c96f3b', '#8a8f96', '#a8322a', '#3f6fa0'];
const PANTS = ['#3d5476', '#2b2b2f', '#5a5048', '#c9b79a', '#46506a', '#1f2a3d'];
const SKIN = ['#f1c9a5', '#d9a47e', '#b67a52', '#8d5a3b', '#5e3b26', '#e8b896'];
const HAIR = ['#2a1d16', '#4a3020', '#7a5230', '#1a1a1a', '#c9a060', '#5a2a1a'];
const pick = (a, r) => a[Math.floor(r() * a.length)];

// geometry with an aTint attribute: 1 where the instance colour applies, 0 to keep the vertex colour
function tinted(geo, col, tint) {
  geo = geo.index ? geo.toNonIndexed() : geo; paint(geo, col);
  geo.setAttribute('aTint', new THREE.Float32BufferAttribute(new Array(geo.attributes.position.count).fill(tint), 1));
  geo.deleteAttribute('uv'); return geo;
}

export function createNPCs({ scene, data, plan, walkAt, ground, buildings, mobile }) {
  let seed = 99; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mat = solidMaterial();
  // ---- body parts (local: y up, facing -z). Pivots: legs at the hip (0.86), arms at the shoulder (1.42).
  const parts = {
    torso: tinted(new THREE.CapsuleGeometry(0.25, 0.4, 4, 8).translate(0, 1.18, 0), '#ffffff', 1),
    head: tinted(new THREE.SphereGeometry(0.18, 10, 8).translate(0, 1.64, 0), '#ffffff', 1),
    hair: tinted(new THREE.SphereGeometry(0.19, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45).translate(0, 1.67, 0.03), '#ffffff', 1),
    leg: mergeGeometries([tinted(new THREE.BoxGeometry(0.15, 0.62, 0.16).translate(0, -0.31, 0), '#ffffff', 1),
                          tinted(new THREE.BoxGeometry(0.16, 0.1, 0.27).translate(0, -0.66, -0.05), '#e9e4da', 0)]),
    arm: mergeGeometries([tinted(new THREE.BoxGeometry(0.11, 0.52, 0.12).translate(0, -0.26, 0), '#ffffff', 1),
                          tinted(new THREE.SphereGeometry(0.065, 6, 4).translate(0, -0.55, 0), '#d9a47e', 0)]),
    bag: tinted(new THREE.BoxGeometry(0.36, 0.42, 0.18).translate(0, 1.2, 0.28), '#ffffff', 1),
  };
  const people = [];
  const add = (o) => { const p = { yaw: 0, lie: 0, legs: [0, 0], arms: [0, 0], armsZ: [0.08, -0.08], bob: 0, x: 0, z: 0, y: 0,
    colors: { torso: pick(SHIRTS, r), head: pick(SKIN, r), hair: pick(HAIR, r), pants: pick(PANTS, r), bag: pick(['#2b2b2f', '#b23a2e', '#3f6fa0', '#5d4a30', '#e0b53a'], r) },
    hasBag: r() < 0.6, mood: 0, stun: 0, ...o }; people.push(p); return p; };

  // ---- walkers on the footpath network near the Mall
  const C = plan ? [plan.sundial[0], plan.fz] : [0, 0], RADIUS = 480;
  const lines = data.paths.filter(p => p.k === 'path' || p.k === 'steps').map(p => toPts(p.p)).filter(q => q.some(([x, z]) => Math.hypot(x - C[0], z - C[1]) < RADIUS));
  const key = ([x, z]) => `${Math.round(x / 3)},${Math.round(z / 3)}`, ends = new Map();
  lines.forEach((q, i) => { for (const e of [q[0], q[q.length - 1]]) { const k = key(e); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
  const nWalk = mobile ? 30 : 70;
  const nearMall = lines.map((q, k) => q.some(([x, z]) => Math.hypot(x - C[0], z - C[1]) < 220) ? k : -1).filter(k => k >= 0);
  for (let i = 0; i < nWalk && lines.length; i++) {
    // two thirds of the walkers start on walks within 220 m of the Mall's centre, the rest anywhere nearby
    const pool = i % 3 ? nearMall : lines.map((_, k) => k), li = pool[Math.floor(r() * pool.length)], q = lines[li], seg = Math.floor(r() * Math.max(1, q.length - 1));
    add({ kind: 'walk', line: li, seg, t: r(), dir: r() < 0.5 ? 1 : -1, speed: 1.1 + r() * 0.5, phase: r(), side: (r() - 0.5) * 1.2 });
  }
  function advance(p, dt) {
    let q = lines[p.line], d = p.speed * dt * (p.stun > 0 ? 0 : 1);
    while (d > 0) {
      const a = p.dir > 0 ? q[p.seg] : q[p.seg + 1], b = p.dir > 0 ? q[p.seg + 1] : q[p.seg];
      if (!a || !b) { p.seg = 0; p.dir = 1; p.t = 0; break; }
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.01, left = (1 - p.t) * L;
      if (d < left) { p.t += d / L; d = 0; }
      else {
        d -= left; p.t = 0;
        const atEnd = p.dir > 0 ? p.seg + 1 >= q.length - 1 : p.seg <= 0;
        if (!atEnd) { p.seg += p.dir; continue; }
        // at the end of this walk: carry on along a connected one (or turn back)
        const end = b, next = (ends.get(key(end)) || []).filter(i => i !== p.line);
        if (next.length && r() < 0.85) {
          p.line = next[Math.floor(r() * next.length)]; q = lines[p.line];
          const near0 = Math.hypot(q[0][0] - end[0], q[0][1] - end[1]) < Math.hypot(q[q.length - 1][0] - end[0], q[q.length - 1][1] - end[1]);
          p.dir = near0 ? 1 : -1; p.seg = near0 ? 0 : q.length - 2;
        } else { p.dir = -p.dir; }
      }
    }
    const a = p.dir > 0 ? q[p.seg] : q[p.seg + 1], b = p.dir > 0 ? q[p.seg + 1] : q[p.seg];
    if (!a || !b) return;
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    p.x = a[0] + dx * p.t + (-dz / L) * p.side; p.z = a[1] + dz * p.t + (dx / L) * p.side;
    const want = Math.atan2(-dx, -dz); p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 6);
    p.phase = (p.phase + p.speed * dt / 2.6 * (p.stun > 0 ? 0 : 1)) % 1;
    const sw = Math.sin(p.phase * Math.PI * 2) * (p.stun > 0 ? 0 : 1);
    p.legs = [sw * 0.5, -sw * 0.5]; p.arms = [-sw * 0.45, sw * 0.45]; p.bob = Math.abs(sw) * 0.04;
  }

  // ---- the Mall groups. Spots on open lawn, away from walks.
  const props = [], dyn = []; // static prop geometry; dynamic objects (juggled balls, frisbee, spikeball)
  const freeSpot = (x, z) => { for (let k = 0; k < 40; k++) { const a = k * 2.4, d = k * 0.9, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!ground.blocked(px, pz) && !ground.blocked(px + 3, pz) && !ground.blocked(px - 3, pz) && !ground.blocked(px, pz + 3) && !ground.blocked(px, pz - 3)) return [px, pz]; } return [x, z]; };
  const groups = [];
  if (plan) {
    const fz = plan.fz, sx = plan.sundial[0];
    // juggling club: four jugglers in a ring, each keeping three things in the air
    { const [cx, cz] = freeSpot(sx - 70, fz - 32), ring = [];
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; ring.push(add({ kind: 'juggle', x: cx + Math.cos(a) * 2.4, z: cz + Math.sin(a) * 2.4, yaw: Math.atan2(Math.cos(a), Math.sin(a)), phase: r(), what: k % 3 })); }
      for (const p of ring) for (let b = 0; b < 3; b++) dyn.push({ type: p.what === 1 ? 'club' : 'ball', owner: p, slot: b, col: ['#e04a3a', '#f0c23a', '#3a8fd9', '#ffffff', '#5fcf3a'][Math.floor(r() * 5)] });
      groups.push({ name: 'Juggling club', x: cx, z: cz }); }
    // readers lying in the grass on blankets
    for (const [dx, dz] of [[-95, 34], [-60, 40], [45, -34], [95, 36], [-130, -30]]) {
      const [x, z] = freeSpot(sx + dx, fz + dz), yaw = r() * 6.28;
      add({ kind: 'read', x, z, yaw, phase: r() });
      const blanket = new THREE.BoxGeometry(1.5, 0.03, 2.2).rotateY(yaw).translate(x, walkAt(x, z) + 0.02, z);
      props.push(paint(blanket.toNonIndexed(), pick(['#b23a2e', '#3f6fa0', '#e0b53a', '#5a7a4a', '#d8c9a8'], r)));
    }
    // frisbee: two people ~16 m apart
    { const [x0, z0] = freeSpot(sx - 120, fz + 26), a = add({ kind: 'frisbee', x: x0, z: z0 }), b = add({ kind: 'frisbee', x: x0 + 15, z: z0 + 5 });
      a.partner = b; b.partner = a; a.lead = true; dyn.push({ type: 'disc', a, b, col: '#f2ede2' }); groups.push({ name: 'Frisbee', x: x0, z: z0 }); }
    // spikeball: four players round a little round net
    { const [cx, cz] = freeSpot(sx + 75, fz + 32), cy = walkAt(cx, cz), ps = [];
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; ps.push(add({ kind: 'spike', x: cx + Math.cos(a) * 1.9, z: cz + Math.sin(a) * 1.9, yaw: Math.atan2(Math.cos(a), Math.sin(a)), phase: r() })); }
      props.push(paint(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 20).translate(cx, cy + 0.32, cz).toNonIndexed(), '#1e1e20'));
      props.push(paint(new THREE.TorusGeometry(0.47, 0.035, 6, 20).rotateX(Math.PI / 2).translate(cx, cy + 0.33, cz).toNonIndexed(), '#e0b53a'));
      for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283; props.push(paint(new THREE.CylinderGeometry(0.02, 0.02, 0.32, 4).translate(cx + Math.cos(a) * 0.45, cy + 0.16, cz + Math.sin(a) * 0.45).toNonIndexed(), '#1e1e20')); }
      dyn.push({ type: 'spikeball', players: ps, x: cx, z: cz, col: '#f2e23a' }); groups.push({ name: 'Spikeball', x: cx, z: cz }); }
  }
  for (const p of people) if (p.kind !== 'walk') p.y = walkAt(p.x, p.z);
  // books for the readers
  for (const p of people) if (p.kind === 'read') { p.hasBag = false; }

  // ---- instanced meshes
  const N = people.length, M = {};
  for (const k of ['torso', 'head', 'hair', 'bag']) { M[k] = new THREE.InstancedMesh(parts[k], mat, N); }
  M.leg = new THREE.InstancedMesh(parts.leg, mat, N * 2); M.arm = new THREE.InstancedMesh(parts.arm, mat, N * 2);
  M.book = new THREE.InstancedMesh(tinted(new THREE.BoxGeometry(0.3, 0.04, 0.22), '#ffffff', 1), mat, N);
  const col = new THREE.Color();
  people.forEach((p, i) => {
    M.torso.setColorAt(i, col.set(p.colors.torso)); M.head.setColorAt(i, col.set(p.colors.head)); M.hair.setColorAt(i, col.set(p.colors.hair));
    M.bag.setColorAt(i, col.set(p.colors.bag)); M.book.setColorAt(i, col.set(pick(['#b23a2e', '#2f4f7a', '#e8e0cc', '#3d6b4a'], r)));
    for (const s of [0, 1]) { M.leg.setColorAt(i * 2 + s, col.set(p.colors.pants)); M.arm.setColorAt(i * 2 + s, col.set(p.colors.torso)); }
  });
  const group = new THREE.Group();
  for (const m of Object.values(M)) { m.frustumCulled = false; m.instanceColor.needsUpdate = true; group.add(m); }
  if (props.length) group.add(new THREE.Mesh(mergeGeometries(props.map(g => { g.deleteAttribute('uv'); return g; })), mat));
  // dynamic objects
  const balls = dyn.filter(d => d.type !== 'spikeball' && d.type !== 'disc').length;
  const ballMesh = new THREE.InstancedMesh(tinted(new THREE.SphereGeometry(0.06, 8, 6), '#ffffff', 1), mat, Math.max(1, balls + dyn.filter(d => d.type === 'spikeball').length));
  const clubMesh = new THREE.InstancedMesh(tinted(new THREE.CylinderGeometry(0.035, 0.015, 0.4, 6), '#ffffff', 1), mat, Math.max(1, balls));
  const discMesh = new THREE.InstancedMesh(tinted(new THREE.CylinderGeometry(0.13, 0.13, 0.025, 16), '#ffffff', 1), mat, 2);
  for (const m of [ballMesh, clubMesh, discMesh]) { m.frustumCulled = false; group.add(m); }
  scene.add(group);

  // ---- squirrels: hop about the lawns, pause, flee from you
  const lawns = data.areas.filter(a => a.k === 'grass' || a.k === 'park').map(a => a.rings.map(toPts)).filter(rs => rs[0].some(([x, z]) => Math.hypot(x - C[0], z - C[1]) < 400));
  const sqGeo = {
    body: tinted(new THREE.SphereGeometry(0.12, 8, 6).scale(0.8, 0.8, 1.35).translate(0, 0.13, 0), '#ffffff', 1),
    head: tinted(new THREE.SphereGeometry(0.07, 8, 6).translate(0, 0.22, -0.17), '#ffffff', 1),
    tail: tinted(new THREE.SphereGeometry(0.1, 8, 6).scale(0.8, 1.9, 0.9).translate(0, 0.28, 0.2), '#ffffff', 1),
  };
  const nSq = mobile ? 14 : 30, squirrels = [];
  const sqSpot = () => { for (let k = 0; k < 30 && lawns.length; k++) { const rs = lawns[Math.floor(r() * lawns.length)]; const [x, z] = rs[0][Math.floor(r() * rs[0].length)]; const px = x + (r() - 0.5) * 30, pz = z + (r() - 0.5) * 30; if (inside(rs, px, pz) && !buildings.grid.at(px, pz).some(b => inside(b.rings, px, pz))) return [px, pz]; } return [C[0] + (r() - 0.5) * 80, C[1] + (r() - 0.5) * 80]; };
  for (let i = 0; i < nSq; i++) { const [x, z] = sqSpot(); squirrels.push({ x, z, tx: x, tz: z, yaw: r() * 6.28, wait: r() * 3, hop: 0, speed: 0 }); }
  const SQ = {}; for (const k of ['body', 'head', 'tail']) { SQ[k] = new THREE.InstancedMesh(sqGeo[k], mat, nSq); SQ[k].frustumCulled = false; group.add(SQ[k]); }
  squirrels.forEach((s, i) => { const c = pick(['#7d7368', '#8a7a68', '#6d665e', '#94826a'], r); for (const k of ['body', 'head', 'tail']) SQ[k].setColorAt(i, col.set(k === 'tail' ? c : c)); });
  for (const k of ['body', 'head', 'tail']) SQ[k].instanceColor.needsUpdate = true;

  // ---- per frame
  const m4 = new THREE.Matrix4(), base = new THREE.Matrix4(), loc = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3();
  let time = 0;
  function pose(p, t) {
    if (p.kind === 'walk') return;
    p.legs = [0, 0]; p.arms = [0, 0]; p.armsZ = [0.08, -0.08]; p.bob = 0;
    if (p.kind === 'juggle') { const ph = t * 4 + p.phase * 6; p.arms = [-1.1 + Math.sin(ph) * 0.35, -1.1 + Math.sin(ph + Math.PI) * 0.35]; p.armsZ = [0.25, -0.25]; }
    if (p.kind === 'read') { p.lie = 1; p.legs = [-Math.max(0, Math.sin(t * 1.3 + p.phase * 6)) * 1.3, -Math.max(0, Math.sin(t * 1.3 + p.phase * 6 + 1.5)) * 1.3]; p.arms = [-2.75, -2.75]; p.armsZ = [0.3, -0.3]; }
    if (p.kind === 'frisbee') { const cyc = (t / 2.4 + (p.lead ? 0 : 0.5)) % 1, other = p.partner; p.yaw = Math.atan2(-(other.x - p.x), -(other.z - p.z));
      p.arms = [cyc < 0.15 ? -1.6 + cyc * 8 : -0.2, cyc > 0.4 && cyc < 0.55 ? -1.3 : -0.1]; p.armsZ = [0.9 * (cyc < 0.2 ? 1 : 0.2), -0.2]; }
    if (p.kind === 'spike') { const ph = t * 3 + p.phase * 6; p.bob = Math.abs(Math.sin(ph)) * 0.06; p.legs = [0.3, -0.3]; p.arms = [-0.8 + Math.sin(ph) * 0.5, -0.8 - Math.sin(ph) * 0.5]; }
    if (p.stun > 0) { p.arms = [-2.4, -2.4]; p.armsZ = [0.5, -0.5]; }
  }
  function update(dt, cam) {
    time += dt;
    people.forEach((p, i) => {
      if (p.stun > 0) p.stun -= dt;
      if (p.kind === 'walk') { advance(p, dt); p.y = walkAt(p.x, p.z); } else pose(p, time);
      // body base transform
      if (p.lie) { e.set(-Math.PI / 2, p.yaw, 0, 'YXZ'); q.setFromEuler(e); base.compose(v.set(p.x, p.y + 0.24, p.z), q, one); base.multiply(loc.makeTranslation(0, -1.0, 0)); } // on their stomach
      else { q.setFromAxisAngle(v.set(0, 1, 0), p.yaw); base.compose(v.set(p.x, p.y + p.bob, p.z), q, one); }
      M.torso.setMatrixAt(i, base); M.head.setMatrixAt(i, base); M.hair.setMatrixAt(i, base);
      if (p.hasBag) M.bag.setMatrixAt(i, base); else M.bag.setMatrixAt(i, m4.makeScale(0, 0, 0));
      for (const s of [0, 1]) {
        e.set(p.legs[s], 0, 0); loc.compose(v.set(s ? 0.11 : -0.11, 0.86, 0), q.setFromEuler(e), one); M.leg.setMatrixAt(i * 2 + s, m4.multiplyMatrices(base, loc));
        e.set(p.arms[s], 0, p.armsZ[s]); loc.compose(v.set(s ? 0.31 : -0.31, 1.42, 0), q.setFromEuler(e), one); M.arm.setMatrixAt(i * 2 + s, m4.multiplyMatrices(base, loc));
      }
      if (p.kind === 'read') { loc.compose(v.set(0, 2.05, 0.12), q.setFromEuler(e.set(Math.PI / 2 - 0.35, 0, 0)), one); M.book.setMatrixAt(i, m4.multiplyMatrices(base, loc)); }
      else M.book.setMatrixAt(i, m4.makeScale(0, 0, 0));
      p.head = [p.x, p.y + (p.lie ? 0.3 : 1.85), p.z];
    });
    for (const m of Object.values(M)) m.instanceMatrix.needsUpdate = true;
    // juggled things, frisbee, spikeball
    let bi = 0, ci = 0, di = 0;
    for (const d of dyn) {
      if (d.type === 'ball' || d.type === 'club') {
        const p = d.owner, ph = ((time * 1.25 + p.phase + d.slot / 3) % 1), side = (Math.floor(time * 1.25 + p.phase + d.slot / 3) + d.slot) % 2 ? 1 : -1;
        const lx = side * (0.32 - 0.64 * ph), ly = 1.3 + Math.sin(ph * Math.PI) * 1.1, lz = -0.45;
        v.set(lx, ly, lz).applyAxisAngle(sc.set(0, 1, 0), p.yaw).add(sc.set(p.x, p.y, p.z));
        if (d.type === 'ball') { ballMesh.setMatrixAt(bi, m4.compose(v, q.identity(), one)); ballMesh.setColorAt(bi++, col.set(d.col)); }
        else { e.set(ph * 12, p.yaw, 0); clubMesh.setMatrixAt(ci, m4.compose(v, q.setFromEuler(e), one)); clubMesh.setColorAt(ci++, col.set(d.col)); }
      } else if (d.type === 'disc') {
        const cyc = (time / 2.4) % 1, from = cyc < 0.5 ? d.a : d.b, to = cyc < 0.5 ? d.b : d.a, k = (cyc % 0.5) / 0.5;
        const fx = from.x + (to.x - from.x) * k, fzz = from.z + (to.z - from.z) * k, fy = from.y + 1.3 + Math.sin(k * Math.PI) * 2.2 + Math.sin(k * Math.PI * 2) * 0.3;
        discMesh.setMatrixAt(di, m4.compose(v.set(fx, fy, fzz), q.setFromEuler(e.set(0.15 * Math.sin(time * 3), time * 20, 0.1)), one)); discMesh.setColorAt(di++, col.set(d.col));
      } else if (d.type === 'spikeball') {
        const cyc = (time / 1.6) % 1, n = Math.floor(time / 1.6), pA = d.players[((n % 4) + 4) % 4], pB = d.players[(((n + 1) % 4) + 4) % 4], k = cyc;
        let x, y, z; const ny = walkAt(d.x, d.z) + 0.34;
        if (k < 0.5) { const t2 = k / 0.5; x = pA.x + (d.x - pA.x) * t2; z = pA.z + (d.z - pA.z) * t2; y = pA.y + 1.1 + (ny - pA.y - 1.1) * t2 + Math.sin(t2 * Math.PI) * 0.6; }
        else { const t2 = (k - 0.5) / 0.5; x = d.x + (pB.x - d.x) * t2; z = d.z + (pB.z - d.z) * t2; y = ny + (pB.y + 1.0 - ny) * t2 + Math.sin(t2 * Math.PI) * 1.4; }
        ballMesh.setMatrixAt(bi, m4.compose(v.set(x, y, z), q.identity(), sc.set(1.5, 1.5, 1.5))); ballMesh.setColorAt(bi++, col.set(d.col));
      }
    }
    ballMesh.count = bi; clubMesh.count = ci; discMesh.count = di;
    for (const m of [ballMesh, clubMesh, discMesh]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    // squirrels
    squirrels.forEach((s, i) => {
      const dp = Math.hypot(s.x - cam.x, s.z - cam.z);
      if (dp < 4.5 && s.speed < 3) { const a = Math.atan2(s.z - cam.z, s.x - cam.x) + (Math.random() - 0.5); s.tx = s.x + Math.cos(a) * 9; s.tz = s.z + Math.sin(a) * 9; s.wait = 0; s.speed = 6; }
      if (s.wait > 0) { s.wait -= dt; s.hop = 0; if (s.wait <= 0) { const a = Math.random() * 6.283, d = 2 + Math.random() * 6; s.tx = s.x + Math.cos(a) * d; s.tz = s.z + Math.sin(a) * d; s.speed = 2.5 + Math.random() * 2; } }
      else {
        const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz);
        if (d < 0.2 || buildings.grid.at(s.tx, s.tz).some(b => inside(b.rings, s.tx, s.tz))) { s.wait = 0.6 + Math.random() * 3; s.speed = 0; }
        else { const st = Math.min(d, s.speed * dt); s.x += dx / d * st; s.z += dz / d * st; s.yaw = Math.atan2(-dx, -dz); s.hop += st; }
      }
      const y = walkAt(s.x, s.z) + (s.speed > 0 && s.wait <= 0 ? Math.abs(Math.sin(s.hop * 4)) * 0.12 : 0);
      const look = s.wait > 0 ? Math.sin(time * 2 + i) * 0.4 : 0;
      m4.compose(v.set(s.x, y, s.z), q.setFromAxisAngle(sc.set(0, 1, 0), s.yaw + look), one);
      SQ.body.setMatrixAt(i, m4); SQ.head.setMatrixAt(i, m4);
      e.set(Math.sin(time * 6 + i) * 0.12, s.yaw + look, 0, 'YXZ'); SQ.tail.setMatrixAt(i, loc.compose(v.set(s.x, y, s.z), q.setFromEuler(e), one));
    });
    for (const k of ['body', 'head', 'tail']) SQ[k].instanceMatrix.needsUpdate = true;
  }
  return { update, people, squirrels, groups };
}
