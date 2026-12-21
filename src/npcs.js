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

export function createNPCs({ scene, data, plan, walkAt, ground, buildings, mobile, testudo }) {
  const api = { driving: false, onCrash: null };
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
    // a face: eyes, brows and a small smile (not tinted)
    face: mergeGeometries([...[-0.062, 0.062].map(x => tinted(new THREE.SphereGeometry(0.027, 6, 5).scale(1, 1.25, 0.55).translate(x, 1.665, -0.163), '#2a1d18', 0)),
      tinted(new THREE.TorusGeometry(0.034, 0.008, 3, 8, Math.PI * 0.8).rotateZ(Math.PI * 1.1).translate(0, 1.6, -0.17), '#8a3f33', 0)]),
    long: mergeGeometries([tinted(new THREE.BoxGeometry(0.34, 0.5, 0.12).translate(0, 1.47, 0.12), '#ffffff', 1), tinted(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 1.66, 0.02), '#ffffff', 1)]),
  };
  const people = [];
  const add = (o) => { const p = { yaw: 0, lie: 0, legs: [0, 0], arms: [0, 0], armsZ: [0.08, -0.08], bob: 0, x: 0, z: 0, y: 0,
    colors: { torso: pick(SHIRTS, r), head: pick(SKIN, r), hair: pick(HAIR, r), pants: pick(PANTS, r), bag: pick(['#2b2b2f', '#b23a2e', '#3f6fa0', '#5d4a30', '#e0b53a'], r) },
    hasBag: r() < 0.6, mood: 0, stun: 0, fem: r() < 0.5, ...o }; people.push(p); return p; };

  // ---- walkers on the footpath network near the Mall
  const C = plan ? [plan.sundial[0], plan.fz] : [0, 0], RADIUS = 480;
  const LP = [-250, -600];   // La Plata Beach (UMD GIS: the field east of La Plata Hall)
  const lines = data.paths.filter(p => p.k === 'path' || p.k === 'steps').map(p => toPts(p.p)).filter(q => q.some(([x, z]) => Math.hypot(x - C[0], z - C[1]) < RADIUS || Math.hypot(x - LP[0], z - LP[1]) < 260));
  const key = ([x, z]) => `${Math.round(x / 3)},${Math.round(z / 3)}`;
  const network = ls => { const ends = new Map(); ls.forEach((q, i) => { for (const e of [q[0], q[q.length - 1]]) { const k = key(e); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } }); return { lines: ls, ends }; };
  const foot = network(lines);
  // roads for bikes and the bus: the wider campus drives only (service lanes and parking aisles are ~4 m)
  const roads = network(data.paths.filter(p => p.k === 'road' && p.w >= 6).map(p => toPts(p.p)).filter(q => q.length > 1 && q.some(([x, z]) => Math.hypot(x - C[0], z - C[1]) < 650)));
  const nWalk = mobile ? 50 : 150;
  const nearLP = lines.map((q, k) => q.some(([x, z]) => Math.hypot(x - LP[0], z - LP[1]) < 200) ? k : -1).filter(k => k >= 0);
  const nearMall = lines.map((q, k) => q.some(([x, z]) => Math.hypot(x - C[0], z - C[1]) < 220) ? k : -1).filter(k => k >= 0);
  for (let i = 0; i < nWalk && lines.length; i++) {
    // two thirds of the walkers start on walks within 220 m of the Mall's centre, the rest anywhere nearby
    const pool = i % 5 === 0 && nearLP.length ? nearLP : i % 3 ? nearMall : lines.map((_, k) => k), li = pool[Math.floor(r() * pool.length)], q = lines[li], seg = Math.floor(r() * Math.max(1, q.length - 1));
    add({ kind: 'walk', net: foot, line: li, seg, t: r(), dir: r() < 0.5 ? 1 : -1, speed: 1.1 + r() * 0.5, phase: r(), side: (r() - 0.5) * 1.2 });
  }
  // dog walkers: a few walkers stroll with a dog on a lead, a little slower
  const dogs = [];
  people.filter(p => p.kind === 'walk').slice(0, mobile ? 3 : 7).forEach((p, k) => { p.speed = 0.95 + r() * 0.2; p.dog = { x: p.x, z: p.z, yaw: 0, phase: r(), size: [0.8, 1, 1.25][k % 3], col: pick(['#c9a26a', '#2a2420', '#e8dcc4', '#8a5a30', '#6a6a6a'], r) }; dogs.push(p); });
  // cyclists on the campus drives, keeping right
  const pickRoad = () => { const li = Math.floor(r() * roads.lines.length); return { line: li, seg: Math.floor(r() * Math.max(1, roads.lines[li].length - 1)), t: r() }; };
  const bikes = [];
  if (roads.lines.length) for (let k = 0; k < (mobile ? 3 : 7); k++) bikes.push(add({ kind: 'bike', net: roads, ...pickRoad(), dir: r() < 0.5 ? 1 : -1, speed: 4.5 + r() * 2, side: 2.2, turn: 3, phase: r(), hasBag: true }));
  // the Shuttle-UM bus
  const bus = null;   // replaced by the Shuttle-UM buses on their real routes (below)
  // ---- people standing about talking in twos, threes and fours, just off the walks
  const chats = [];
  for (let g = 0; g < (mobile ? 7 : 18) && lines.length; g++) {
    const pool = g % 4 === 0 && nearLP.length ? nearLP : nearMall.length ? nearMall : lines.map((_, k) => k), q = lines[pool[Math.floor(r() * pool.length)]];
    const k = Math.floor(r() * Math.max(1, q.length - 1)), a = q[k], b = q[k + 1] || q[k], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, t = r();
    const side = r() < 0.5 ? -1 : 1, cx = a[0] + dx * t + (-dz / L) * side * 2.4, cz = a[1] + dz * t + (dx / L) * side * 2.4, n = 2 + Math.floor(r() * 3), members = [];
    for (let m = 0; m < n; m++) { const ang = m / n * Math.PI * 2 + r() * 0.4, rr = n === 2 ? 0.55 : 0.75;
      const p = add({ kind: 'chat', x: cx + Math.cos(ang) * rr, z: cz + Math.sin(ang) * rr, phase: r() * 10, hasBag: r() < 0.5 });
      p.yaw = Math.atan2(-(cx - p.x), -(cz - p.z)); members.push(p); }
    chats.push({ x: cx, z: cz, members, talker: 0, next: 2 + r() * 3 });
  }
  // ---- La Plata Beach: pickup soccer with pop-up goals, sand volleyball on the brown patch (UMD GIS fields)
  const fields = data.gis?.fields || [], cen = rg => { let x = 0, z = 0; for (let i = 0; i < rg.length; i += 2) { x += rg[i]; z += rg[i + 1]; } return [x / (rg.length / 2), z / (rg.length / 2)]; };
  const obb = rg => { const [cx, cz] = cen(rg); let xx = 0, zz = 0, xz = 0; for (let i = 0; i < rg.length; i += 2) { const a = rg[i] - cx, b = rg[i + 1] - cz; xx += a * a; zz += b * b; xz += a * b; }
    const ang = 0.5 * Math.atan2(2 * xz, xx - zz), ux = Math.cos(ang), uz = Math.sin(ang); let hl = 0, hw = 0;
    for (let i = 0; i < rg.length; i += 2) { const a = rg[i] - cx, b = rg[i + 1] - cz; hl = Math.max(hl, Math.abs(a * ux + b * uz)); hw = Math.max(hw, Math.abs(-a * uz + b * ux)); }
    return { cx, cz, ux, uz, hl, hw }; };
  const nearest = (re, p0) => fields.filter(f => re.test(f.k)).map(f => ({ f, d: Math.hypot(cen(f.r[0])[0] - p0[0], cen(f.r[0])[1] - p0[1]) })).sort((a, b) => a.d - b.d)[0];
  const vb = nearest(/volleyball/, LP), pitchF = nearest(/athletic field/, LP);
  const games = [];
  if (vb && vb.d < 250) {
    const o = obb(vb.f.r[0]), u = [o.ux, o.uz], w = [-o.uz, o.ux], at = (a, b) => [o.cx + u[0] * a + w[0] * b, o.cz + u[1] * a + w[1] * b];
    const players = [];
    for (const sd of [-1, 1]) for (const [a, b] of [[3.5, -2.2], [6, 0], [3.5, 2.2]]) { const [x, z] = at(sd * a, b); players.push(add({ kind: 'play', x, z, home: [x, z], side: sd, hasBag: false, phase: r(), colors: { torso: sd < 0 ? '#c8102e' : '#f2efe6', head: pick(SKIN, r), hair: pick(HAIR, r), pants: '#3a3a3e', bag: '#000' } })); }
    games.push({ type: 'volley', o, at, players, ball: { from: players[0], to: players[3], t: 0, dur: 1.4, h: 5, hits: 0 } });
  }
  if (pitchF && pitchF.d < 250) {
    const o = obb(pitchF.f.r[0]); let [cx, cz] = [o.cx, o.cz];
    if (games[0]) { const vx = games[0].o.cx - cx, vz = games[0].o.cz - cz, L = Math.hypot(vx, vz) || 1; cx -= vx / L * 14; cz -= vz / L * 14; }   // keep clear of the sand
    const go = { cx, cz, ux: o.ux, uz: o.uz }, at = (a, b) => [cx + o.ux * a - o.uz * b, cz + o.uz * a + o.ux * b], players = [];
    for (const sd of [-1, 1]) for (const [a, b] of [[12.5, 0], [7, -4], [7, 4], [3, 0]]) { const [x, z] = at(sd * a, b); players.push(add({ kind: 'play', x, z, home: [x, z], side: sd, hasBag: false, phase: r(), colors: { torso: sd < 0 ? '#2f4f7a' : '#e0b53a', head: pick(SKIN, r), hair: pick(HAIR, r), pants: pick(PANTS, r), bag: '#000' } })); }
    games.push({ type: 'soccer', o: go, at, players, ball: { x: cx, z: cz, from: [cx, cz], to: [cx, cz], t: 1, dur: 1, owner: players[3], hold: 1, h: 0 } });
  }
  // ---- traffic: cars on the campus drives, keeping right; they slow for you and for whoever is ahead
  const cars = [];
  if (roads.lines.length) for (let k = 0; k < (mobile ? 12 : 34); k++) cars.push({ kind: 'car', net: roads, ...pickRoad(), dir: r() < 0.5 ? 1 : -1, speed: 8 + r() * 4, cruise: 8 + r() * 4, side: 1.75, turn: 2.6, yaw: 0, x: 0, z: 0, y: 0, phase: r(), col: pick(['#d8d4cc', '#1e1e22', '#7d8288', '#b23a2e', '#2f4f7a', '#3d5a3a', '#e8e4da', '#5a5e66', '#8a6a3a', '#c9c2b0'], r) });
  // ---- Shuttle-UM: buses running the real route shapes (UMD GIS), stopping at the real stops
  // each route clipped to its longest stretch inside the map (routes run on into the city); buses go back and forth on it
  const BOUND = 850, clip = pts => { let best = [], cur = []; for (const q of pts) { if (Math.hypot(q[0] - C[0], q[1] - C[1]) < BOUND) cur.push(q); else { if (cur.length > best.length) best = cur; cur = []; } } return cur.length > best.length ? cur : best; };
  const routes = (data.gis?.shuttle_routes || []).map(rt => ({ n: rt.n, pts: clip(toPts(rt.p)) })).filter(rt => rt.pts.length > 3 && rt.pts.some(([x, z]) => Math.hypot(x - C[0], z - C[1]) < 500));
  const seen = new Set(), chosen = [];
  for (const rt of routes.sort((a, b) => b.pts.length - a.pts.length)) if (!seen.has(rt.n) && chosen.length < (mobile ? 3 : 6)) { seen.add(rt.n); chosen.push(rt); }
  const stopsXY = (data.gis?.shuttle_stops || []).map(s2 => s2.p);
  const buses = chosen.map((rt, k) => { const cum = [0]; for (let i = 1; i < rt.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(rt.pts[i][0] - rt.pts[i - 1][0], rt.pts[i][1] - rt.pts[i - 1][1]));
    const stops = []; for (const [sx, sz] of stopsXY) { let best = 1e9, at2 = 0; for (let i = 1; i < rt.pts.length; i++) { const a = rt.pts[i - 1], b = rt.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((sx - a[0]) * dx + (sz - a[1]) * dz) / L2)), d = Math.hypot(sx - a[0] - dx * t, sz - a[1] - dz * t); if (d < best) { best = d; at2 = cum[i - 1] + t * Math.sqrt(L2); } } if (best < 15) stops.push(at2); }
    return { n: rt.n, pts: rt.pts, cum, len: cum[cum.length - 1], s: (k * 0.37 % 1) * cum[cum.length - 1], speed: 0, dir: 1, stops: stops.sort((a, b) => a - b), wait: 0, last: -1, x: 0, z: 0, y: 0, yaw: 0, L: 12.2, W: 2.55 }; });
  function advance(p, dt) {
    const { lines, ends } = p.net;
    let q = lines[p.line], d = p.speed * dt * (p.stun > 0 || p.hold > 0 ? 0 : 1);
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
    const want = Math.atan2(-dx, -dz); p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * (p.turn || 6));
    if (p.kind !== 'walk') return;
    p.phase = (p.phase + p.speed * dt / 2.6 * (p.stun > 0 ? 0 : 1)) % 1;
    const sw = Math.sin(p.phase * Math.PI * 2) * (p.stun > 0 ? 0 : 1);
    p.legs = [sw * 0.5, -sw * 0.5]; p.arms = [-sw * 0.45, sw * 0.45]; p.bob = Math.abs(sw) * 0.04;
  }

  // ---- the Mall groups. Spots on open lawn, away from walks.
  const props = [], dyn = []; // static prop geometry; dynamic objects (juggled balls, frisbee, spikeball)
  const freeSpot = (x, z) => { for (let k = 0; k < 40; k++) { const a = k * 2.4, d = k * 0.9, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!ground.blocked(px, pz) && !ground.blocked(px + 3, pz) && !ground.blocked(px - 3, pz) && !ground.blocked(px, pz + 3) && !ground.blocked(px, pz - 3)) return [px, pz]; } return [x, z]; };
  const groups = [];
  const freeSpotPath = (x, z) => { for (let k = 0; k < 60; k++) { const a = k * 2.4, d = k * 0.7, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (ground.onRoad ? ground.onRoad(px, pz) : ground.blocked(px, pz)) return [px, pz]; } return [x, z]; };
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
  // a campus tour: a guide walking backwards along the walks round the Mall, a family-and-prospective-student
  // cluster trailing behind. The guide stops at Testudo, McKeldin and the sundial to talk.
  let tour = null;
  if (plan) {
    const fz = plan.fz, sx = plan.sundial[0], wN = plan.walkN ?? fz - 60, wS = plan.walkS ?? fz + 60, tx = testudo ? testudo.x : sx - 200, x1 = plan.plazaX1 ?? sx + 200;
    const route = [[tx + 13, fz], [tx + 28, wN], [sx - 14, wN], [sx, fz - 14], [sx, fz + 14], [sx + 14, wS], [x1 - 8, wS], [x1 + 4, fz], [x1 - 8, wN], [sx + 14, wN], [sx, fz - 14], [sx, fz + 14], [sx - 14, wS], [tx + 28, wS]];
    const guide = add({ kind: 'guide', x: route[0][0], z: route[0][1], phase: 0, hasBag: false, colors: { torso: '#e21833', head: pick(SKIN, r), hair: pick(HAIR, r), pants: '#2b2b2f', bag: '#2b2b2f' } });
    const crowd = []; for (let k = 0; k < (mobile ? 6 : 11); k++) crowd.push(add({ kind: 'tourist', x: route[0][0] + (r() - 0.5) * 4, z: route[0][1] + 4 + r() * 4, phase: r(), off: [(r() - 0.5) * 5, 3 + r() * 5], speed: 1.0 + r() * 0.3 }));
    tour = { route, i: 1, guide, crowd, wait: 0, stops: new Set([0, 3, 7, 10]), say: ['Testudo — rub his nose for luck', 'McKeldin Mall', 'the sundial', 'the east plaza'] };
    groups.push({ name: 'Campus tour', get x() { return guide.x; }, get z() { return guide.z; } });
  }
  for (const p of people) if (p.kind !== 'walk' && p.kind !== 'bike') p.y = walkAt(p.x, p.z);
  // books for the readers
  for (const p of people) if (p.kind === 'read') { p.hasBag = false; }

  // ---- instanced meshes
  const N = people.length, M = {};
  for (const k of ['torso', 'head', 'hair', 'bag', 'long', 'face']) { M[k] = new THREE.InstancedMesh(parts[k], mat, N); }
  M.leg = new THREE.InstancedMesh(parts.leg, mat, N * 2); M.arm = new THREE.InstancedMesh(parts.arm, mat, N * 2);
  M.book = new THREE.InstancedMesh(tinted(new THREE.BoxGeometry(0.3, 0.04, 0.22), '#ffffff', 1), mat, N);
  const col = new THREE.Color();
  people.forEach((p, i) => {
    M.torso.setColorAt(i, col.set(p.colors.torso)); M.face.setColorAt(i, col.set('#ffffff')); M.head.setColorAt(i, col.set(p.colors.head)); M.hair.setColorAt(i, col.set(p.colors.hair)); M.long.setColorAt(i, col.set(p.colors.hair));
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

  // ---- dogs, bikes, the bus
  const dogGeo = mergeGeometries([
    tinted(new THREE.CapsuleGeometry(0.13, 0.42, 3, 8).rotateX(Math.PI / 2).translate(0, 0.42, 0), '#ffffff', 1),
    tinted(new THREE.SphereGeometry(0.12, 8, 6).translate(0, 0.6, -0.33), '#ffffff', 1),
    tinted(new THREE.BoxGeometry(0.09, 0.08, 0.14).translate(0, 0.56, -0.46), '#ffffff', 1),
    tinted(new THREE.SphereGeometry(0.025, 5, 4).translate(0, 0.58, -0.53), '#1a1a1a', 0),
    tinted(new THREE.BoxGeometry(0.06, 0.12, 0.04).translate(0.07, 0.7, -0.3), '#ffffff', 1), tinted(new THREE.BoxGeometry(0.06, 0.12, 0.04).translate(-0.07, 0.7, -0.3), '#ffffff', 1),
    ...[[0.08, -0.2], [-0.08, -0.2], [0.08, 0.2], [-0.08, 0.2]].map(([x, z]) => tinted(new THREE.BoxGeometry(0.07, 0.34, 0.07).translate(x, 0.17, z), '#ffffff', 1)),
    tinted(new THREE.CylinderGeometry(0.02, 0.035, 0.28, 5).rotateX(-0.9).translate(0, 0.58, 0.36), '#ffffff', 1),
    tinted(new THREE.TorusGeometry(0.1, 0.018, 4, 10).rotateX(Math.PI / 2).translate(0, 0.55, -0.24), '#c0392b', 0),
  ]);
  const dogMesh = new THREE.InstancedMesh(dogGeo, mat, Math.max(1, dogs.length)); dogMesh.frustumCulled = false; group.add(dogMesh);
  dogs.forEach((p, i) => dogMesh.setColorAt(i, col.set(p.dog.col))); if (dogs.length) dogMesh.instanceColor.needsUpdate = true;
  const leashGeo = new THREE.BufferGeometry(); leashGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, dogs.length) * 6), 3));
  const leash = new THREE.LineSegments(leashGeo, new THREE.LineBasicMaterial({ color: '#3a2a22' })); leash.frustumCulled = false; group.add(leash);
  const wheel = z => tinted(new THREE.TorusGeometry(0.33, 0.03, 5, 18).rotateY(Math.PI / 2).translate(0, 0.35, z), '#1e1e20', 0);
  const bar = (a, b, c = '#ffffff', t = 1) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const g = new THREE.CylinderGeometry(0.022, 0.022, L, 5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); return tinted(g.translate(...A.clone().add(B).multiplyScalar(0.5).toArray()), c, t); };
  const bikeGeo = mergeGeometries([wheel(-0.52), wheel(0.52), bar([0, 0.35, 0.52], [0, 0.58, 0.05]), bar([0, 0.58, 0.05], [0, 0.88, 0.05]), bar([0, 0.35, 0.52], [0, 0.82, -0.38]),
    bar([0, 0.58, 0.05], [0, 0.35, -0.42]), bar([0, 0.35, -0.52], [0, 0.95, -0.45]), bar([0, 0.82, 0.05], [0, 0.82, -0.42]),
    tinted(new THREE.BoxGeometry(0.5, 0.03, 0.03).translate(0, 0.98, -0.45), '#1e1e20', 0), tinted(new THREE.BoxGeometry(0.12, 0.05, 0.24).translate(0, 0.9, 0.1), '#1e1e20', 0)]);
  const bikeMesh = new THREE.InstancedMesh(bikeGeo, mat, Math.max(1, bikes.length)); bikeMesh.frustumCulled = false; group.add(bikeMesh);
  bikes.forEach((p, i) => bikeMesh.setColorAt(i, col.set(pick(['#2f4f7a', '#b23a2e', '#3d6b4a', '#d8d2c4', '#e0b53a', '#222428'], r)))); if (bikes.length) bikeMesh.instanceColor.needsUpdate = true;
  let busMesh = null, busMeshes = [];
  if (buses.length) {
    // A transit bus about 12 m long: white body, black window band, a red Maryland stripe with a gold pinline, an
    // amber destination sign, mirrors, six wheels. Local frame: front toward -z.
    const L = 12.2, W = 2.55, Hh = 3.05, parts = [];
    parts.push(paint(new THREE.BoxGeometry(W, Hh - 0.45, L).translate(0, 0.45 + (Hh - 0.45) / 2, 0).toNonIndexed(), '#f4f1ea'));
    parts.push(paint(new THREE.BoxGeometry(W + 0.02, 1.05, L - 1.6).translate(0, 1.95, 0.5).toNonIndexed(), '#1c2128'));     // side windows
    parts.push(paint(new THREE.BoxGeometry(W - 0.25, 1.5, 0.04).translate(0, 1.85, -L / 2 - 0.01).toNonIndexed(), '#1c2128')); // windscreen
    parts.push(paint(new THREE.BoxGeometry(W + 0.03, 0.34, L + 0.01).translate(0, 0.95, 0).toNonIndexed(), '#c8102e'));      // red stripe
    parts.push(paint(new THREE.BoxGeometry(W + 0.035, 0.07, L + 0.015).translate(0, 1.16, 0).toNonIndexed(), '#ffd200'));    // gold pinline
    parts.push(paint(new THREE.BoxGeometry(1.7, 0.26, 0.05).translate(0, 2.78, -L / 2 - 0.02).toNonIndexed(), '#ffb020'));   // destination sign
    parts.push(paint(new THREE.BoxGeometry(0.05, 1.9, 0.95).translate(W / 2 + 0.01, 1.4, -L / 2 + 1.2).toNonIndexed(), '#2a3038')); // front door
    parts.push(paint(new THREE.BoxGeometry(0.05, 1.9, 0.95).translate(W / 2 + 0.01, 1.4, 0.8).toNonIndexed(), '#2a3038'));          // rear door
    for (const sx of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.08, 0.3, 0.12).translate(sx * (W / 2 + 0.25), 2.25, -L / 2 + 0.25).toNonIndexed(), '#1e1e20'));
    for (const z of [-L / 2 + 2.3, L / 2 - 3.0, L / 2 - 1.9]) for (const sx of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14).rotateZ(Math.PI / 2).translate(sx * (W / 2 - 0.12), 0.5, z).toNonIndexed(), '#1e1e20'));
    parts.push(paint(new THREE.BoxGeometry(0.35, 0.14, 0.04).translate(-0.85, 0.7, -L / 2 - 0.02).toNonIndexed(), '#fff6d8'), paint(new THREE.BoxGeometry(0.35, 0.14, 0.04).translate(0.85, 0.7, -L / 2 - 0.02).toNonIndexed(), '#fff6d8'));
    parts.push(paint(new THREE.BoxGeometry(0.3, 0.16, 0.04).translate(-0.9, 0.8, L / 2 + 0.02).toNonIndexed(), '#b0141e'), paint(new THREE.BoxGeometry(0.3, 0.16, 0.04).translate(0.9, 0.8, L / 2 + 0.02).toNonIndexed(), '#b0141e'));
    busMesh = new THREE.Mesh(mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); return g; })), mat);
    busMeshes = buses.map(() => { const m = busMesh.clone(); group.add(m); return m; });
  }
  // cars: a sedan, body in the instance colour, dark glass, black wheels, lights
  const carParts = [tinted(new THREE.BoxGeometry(1.8, 0.62, 4.4).translate(0, 0.58, 0), '#ffffff', 1), tinted(new THREE.BoxGeometry(1.62, 0.55, 2.3).translate(0, 1.15, 0.2), '#ffffff', 1),
    tinted(new THREE.BoxGeometry(1.66, 0.45, 2.1).translate(0, 1.15, 0.2), '#26313a', 0), tinted(new THREE.BoxGeometry(1.5, 0.42, 0.05).translate(0, 1.1, -0.93), '#26313a', 0),
    ...[[-0.82, -1.35], [0.82, -1.35], [-0.82, 1.4], [0.82, 1.4]].map(([x, z]) => tinted(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12).rotateZ(Math.PI / 2).translate(x, 0.34, z), '#1a1a1c', 0)),
    tinted(new THREE.BoxGeometry(0.4, 0.14, 0.04).translate(-0.6, 0.68, -2.21), '#fff3cf', 0), tinted(new THREE.BoxGeometry(0.4, 0.14, 0.04).translate(0.6, 0.68, -2.21), '#fff3cf', 0),
    tinted(new THREE.BoxGeometry(0.4, 0.14, 0.04).translate(-0.6, 0.7, 2.21), '#a8141c', 0), tinted(new THREE.BoxGeometry(0.4, 0.14, 0.04).translate(0.6, 0.7, 2.21), '#a8141c', 0)];
  const carMesh = new THREE.InstancedMesh(mergeGeometries(carParts), mat, Math.max(1, cars.length)); carMesh.frustumCulled = false; group.add(carMesh);
  cars.forEach((c, i) => carMesh.setColorAt(i, col.set(c.col))); if (cars.length) carMesh.instanceColor.needsUpdate = true;
  // game kit: two pop-up goals and a ball; a volleyball net on posts and a ball
  const ballGeo = new THREE.SphereGeometry(0.12, 10, 8), ballMat = new THREE.MeshBasicMaterial({ color: '#f4f1ea' });
  for (const g of games) {
    g.ballMesh = new THREE.Mesh(ballGeo, g.type === 'volley' ? new THREE.MeshBasicMaterial({ color: '#f2d24a' }) : ballMat); group.add(g.ballMesh);
    const kit = [], wht = '#f6f4ee';
    if (g.type === 'soccer') for (const sd of [-1, 1]) {   // a 1.8 m pop-up goal at each end
      const ang = Math.atan2(g.o.uz, g.o.ux), [gx, gz] = g.at(sd * 15.5, 0), y = walkAt(gx, gz), M2 = new THREE.Matrix4().makeRotationY(-ang).setPosition(gx, y, gz);
      const pieces = [new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6).translate(0, 0.6, -0.9), new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6).translate(0, 0.6, 0.9), new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6).rotateX(Math.PI / 2).translate(0, 1.2, 0)];
      for (const pc of pieces) kit.push(tinted(pc.applyMatrix4(M2), wht, 0));
      kit.push(tinted(new THREE.BoxGeometry(0.9, 1.15, 1.8).translate(sd * 0.45, 0.58, 0).applyMatrix4(M2), '#e8e8e4', 0));   // the net (drawn as a pale box)
    }
    if (g.type === 'volley') {
      const ang = Math.atan2(g.o.uz, g.o.ux), [nx, nz] = g.at(0, 0), y = walkAt(nx, nz), M2 = new THREE.Matrix4().makeRotationY(-ang).setPosition(nx, y, nz);
      for (const sd of [-1, 1]) kit.push(tinted(new THREE.CylinderGeometry(0.05, 0.05, 2.55, 8).translate(0, 1.27, sd * 4.6).applyMatrix4(M2), '#d9d9d4', 0));
      kit.push(tinted(new THREE.BoxGeometry(0.03, 0.9, 9.0).translate(0, 1.98, 0).applyMatrix4(M2), '#2b2b2f', 0), tinted(new THREE.BoxGeometry(0.05, 0.08, 9.0).translate(0, 2.45, 0).applyMatrix4(M2), wht, 0));
      for (const [a, b] of [[-8, 0], [8, 0]]) { const [lx, lz] = g.at(a, b); kit.push(tinted(new THREE.BoxGeometry(0.05, 0.02, 8).rotateY(-ang).translate(lx, walkAt(lx, lz) + 0.02, lz), '#3f6fa0', 0)); }   // boundary tapes
      for (const sd of [-1, 1]) { const [lx, lz] = g.at(0, sd * 4); kit.push(tinted(new THREE.BoxGeometry(16, 0.02, 0.05).rotateY(-ang).translate(lx, walkAt(lx, lz) + 0.02, lz), '#3f6fa0', 0)); }
    }
    if (kit.length) group.add(new THREE.Mesh(mergeGeometries(kit), mat));
  }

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
    if (p.kind === 'frisbee') { const dc = dyn.find(x => x.type === 'disc'), cyc = ((dc?.clock ?? t) / 2.4 + (p.lead ? 0 : 0.5)) % 1, other = p.partner; p.yaw = Math.atan2(-(other.x - p.x), -(other.z - p.z));
      p.arms = [cyc < 0.15 ? -1.6 + cyc * 8 : -0.2, cyc > 0.4 && cyc < 0.55 ? -1.3 : -0.1]; p.armsZ = [0.9 * (cyc < 0.2 ? 1 : 0.2), -0.2]; }
    if (p.kind === 'spike') { const ph = t * 3 + p.phase * 6; p.bob = Math.abs(Math.sin(ph)) * 0.06; p.legs = [0.3, -0.3]; p.arms = [-0.8 + Math.sin(ph) * 0.5, -0.8 - Math.sin(ph) * 0.5]; }
    if (p.stun > 0) { p.arms = [-2.4, -2.4]; p.armsZ = [0.5, -0.5]; }
  }
  function update(dt, cam) {
    time += dt;
    // the tour
    if (tour) {
      const g = tour.guide, [tx, tz] = tour.route[tour.i], dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz);
      if (tour.wait > 0) { tour.wait -= dt; g.talking = true; }
      else if (d < 0.6) { if (tour.stops.has(tour.i)) tour.wait = 14; tour.i = (tour.i + 1) % tour.route.length; }
      else { g.talking = false; const st = Math.min(d, 0.75 * dt); g.x += dx / d * st; g.z += dz / d * st; g.dirx = dx / d; g.dirz = dz / d;
        const want = Math.atan2(dx, dz); g.yaw += Math.atan2(Math.sin(want - g.yaw), Math.cos(want - g.yaw)) * Math.min(1, dt * 3); } // faces back: walks backwards
      g.moving = tour.wait <= 0 && d >= 0.6; g.y = walkAt(g.x, g.z);
      const bx = g.dirx ?? 0, bz = g.dirz ?? 1;
      for (const p of tour.crowd) {
        const wx = g.x - bx * p.off[1] + -bz * p.off[0], wz = g.z - bz * p.off[1] + bx * p.off[0], ex = wx - p.x, ez = wz - p.z, e2 = Math.hypot(ex, ez);
        p.moving = e2 > 0.5; if (p.moving) { const st = Math.min(e2, p.speed * Math.min(1.6, 0.5 + e2 / 3) * dt); p.x += ex / e2 * st; p.z += ez / e2 * st; }
        const want = p.moving ? Math.atan2(-ex, -ez) : Math.atan2(-(g.x - p.x), -(g.z - p.z)); p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 4);
        p.y = walkAt(p.x, p.z);
      }
    }
    // conversations: one person talks (hands going), the others nod; the talker changes every few seconds
    for (const c of chats) { c.next -= dt; if (c.next < 0) { c.talker = Math.floor(Math.random() * c.members.length); c.next = 2 + Math.random() * 4; c.laugh = Math.random() < 0.2 ? 1.2 : 0; } c.laugh = Math.max(0, (c.laugh || 0) - dt); }
    // the games at La Plata
    const toward = (p, tx, tz, sp) => { const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); p.moving = d > 0.35; if (p.moving) { const st = Math.min(d, sp * dt); p.x += dx / d * st; p.z += dz / d * st; const want = Math.atan2(-dx, -dz); p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 8); } p.y = walkAt(p.x, p.z); };
    const faceTo = (p, x, z) => { const want = Math.atan2(-(x - p.x), -(z - p.z)); p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 6); };
    for (const g of games) {
      const B = g.ball;
      if (g.type === 'volley') {
        B.t += dt / B.dur;
        const f = Math.min(1, B.t), fx = B.fx ?? B.from.x, fz = B.fz ?? B.from.z;
        const bx = fx + (B.to.x - fx) * f, bz = fz + (B.to.z - fz) * f, by = walkAt(bx, bz) + 2.0 + 4 * B.h * f * (1 - f) - (f > 0.95 ? 0.4 : 0);
        g.ballMesh.position.set(bx, by, bz);
        for (const p of g.players) { if (p === B.to) toward(p, p.home[0] + (bx - p.home[0]) * 0.3, p.home[1] + (bz - p.home[1]) * 0.3, 3); else toward(p, p.home[0] + Math.sin(time * 0.7 + p.phase * 9) * 0.6, p.home[1], 2); if (!p.moving) faceTo(p, bx, bz); p.hit = Math.max(0, (p.hit || 0) - dt); }
        if (B.t >= 1) {   // contact: bump, set, then over the net
          const R = B.to; B.c = B.side === R.side ? (B.c || 1) + 1 : 1; B.side = R.side; R.hit = 0.45; R.hitKind = B.c;
          const mates = g.players.filter(p => p.side === R.side && p !== R), opp = g.players.filter(p => p.side !== R.side);
          const next = B.c < 3 && Math.random() < 0.92 ? mates[Math.floor(Math.random() * mates.length)] : opp[Math.floor(Math.random() * opp.length)];
          const over = next.side !== R.side;
          Object.assign(B, { from: R, fx: R.x, fz: R.z, to: next, t: 0, dur: over ? (B.c >= 3 ? 0.8 : 1.3) : 0.95, h: over ? (B.c >= 3 ? 1.6 : 3.4) : 2.8 });
        }
      } else {   // soccer
        const goalOf = sd => g.at(sd * 15.5, 0);
        if (B.hold > 0) {
          B.hold -= dt; const o = B.owner, [gx, gz] = goalOf(-o.side);
          toward(o, o.x + (gx - o.x) * 0.02 * 60 * dt, o.z + (gz - o.z) * 0.02 * 60 * dt + Math.sin(time * 2 + o.phase) * 0.02, 2.6);
          B.x = o.x - Math.sin(o.yaw) * 0.45; B.z = o.z - Math.cos(o.yaw) * 0.45; B.h = 0;
          if (B.hold <= 0) {
            const mates = g.players.filter(p => p.side === o.side && p !== o), opp = g.players.filter(p => p.side !== o.side), dGoal = Math.hypot(gx - o.x, gz - o.z);
            if (dGoal < 12 && Math.random() < 0.55) Object.assign(B, { from: [B.x, B.z], to: [gx + (Math.random() - 0.5) * 1.4, gz + (Math.random() - 0.5) * 1.4], t: 0, dur: 0.7, arc: 0.6, shot: -o.side, recv: null });
            else { const R = Math.random() < 0.2 ? opp[Math.floor(Math.random() * opp.length)] : mates[Math.floor(Math.random() * mates.length)];
              Object.assign(B, { from: [B.x, B.z], to: [R.x + (Math.random() - 0.5) * 3, R.z + (Math.random() - 0.5) * 3], t: 0, dur: 0.8 + Math.random() * 0.7, arc: Math.random() < 0.25 ? 2.2 : 0, shot: 0, recv: R }); }
          }
        } else {
          B.t += dt / B.dur; const f = Math.min(1, B.t);
          B.x = B.from[0] + (B.to[0] - B.from[0]) * f; B.z = B.from[1] + (B.to[1] - B.from[1]) * f; B.h = 4 * B.arc * f * (1 - f);
          if (B.recv) toward(B.recv, B.to[0], B.to[1], 4.5);
          if (B.t >= 1) {
            if (B.shot) { B.hold = 1.4; B.owner = g.players.find(p => p.side === B.shot && Math.hypot(p.home[0] - goalOf(B.shot)[0], p.home[1] - goalOf(B.shot)[1]) < 4) || g.players[0]; g.score = (g.score || 0) + 1; }   // goal; the keeper restarts
            else { B.owner = B.recv; B.hold = 0.8 + Math.random() * 1.2; }
          }
        }
        for (const p of g.players) if (p !== B.owner && p !== B.recv) { const bx = B.x, bz = B.z, pull = p.home[0] === goalOf(p.side)[0] ? 0.08 : 0.35;
          toward(p, p.home[0] + (bx - p.home[0]) * pull + Math.sin(time * 0.6 + p.phase * 7) * 1.2, p.home[1] + (bz - p.home[1]) * pull, 3); if (!p.moving) faceTo(p, bx, bz); }
        g.ballMesh.position.set(B.x, walkAt(B.x, B.z) + 0.12 + B.h, B.z);
      }
    }
    // traffic: follow the drives, slow for whoever is ahead (you, another car)
    for (const c of cars) {
      const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); let blocked = false;
      const chk = (x, z, len) => { const rx = x - c.x, rz = z - c.z, ah = rx * fx + rz * fz, lat = Math.abs(rx * fz - rz * fx); return ah > 0 && ah < len && lat < 2.0; };
      if (chk(cam.x, cam.z, 9)) blocked = true;
      for (const o of cars) if (o !== c && chk(o.x, o.z, 8)) { blocked = true; break; }
      for (const b of buses) if (chk(b.x, b.z, 12)) { blocked = true; break; }
      c.stun = Math.max(0, (c.stun || 0) - dt);
      c.speed += ((blocked || c.stun > 0 ? 0 : c.cruise) - c.speed) * Math.min(1, dt * (blocked ? 4 : 0.9));
      advance(c, dt); c.y = walkAt(c.x, c.z);
      carMesh.setMatrixAt(cars.indexOf(c), m4.compose(v.set(c.x, c.y, c.z), q.setFromAxisAngle(sc.set(0, 1, 0), c.yaw), one));
      // solid to you on foot; when you're driving, a hit is a crash
      const rx = cam.x - c.x, rz = cam.z - c.z, along = rx * fx + rz * fz, side = rx * -fz + rz * fx, hl = 2.2 + 0.35, hw = 0.9 + 0.35;
      if (api.driving) { if (Math.hypot(rx, rz) < 3.1 && cam.y < c.y + 2) { if (!(c.hitCool > 0)) { api.onCrash?.(c); c.hitCool = 2; c.stun = 3; } } }
      else if (Math.abs(along) < hl && Math.abs(side) < hw && cam.y < c.y + 1.6) {
        if (hl - Math.abs(along) < hw - Math.abs(side)) { const k = Math.sign(along) * hl - along; cam.x += fx * k; cam.z += fz * k; } else { const k = Math.sign(side) * hw - side; cam.x += -fz * k; cam.z += fx * k; }
      }
      c.hitCool = Math.max(0, (c.hitCool || 0) - dt);
    }
    if (cars.length) carMesh.instanceMatrix.needsUpdate = true;
    // Shuttle-UM buses on the real routes, pausing at the real stops
    buses.forEach((b, i) => {
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = cam.x - b.x, rz = cam.z - b.z, ahead = rx * fx + rz * fz, lat = rx * fz - rz * fx;
      const blocked = ahead > 0 && ahead < b.L / 2 + 7 && Math.abs(lat) < 2.2;
      if (b.wait > 0) b.wait -= dt;
      b.speed += ((blocked || b.wait > 0 ? 0 : 8) - b.speed) * Math.min(1, dt * (blocked ? 4 : 0.8));
      const s0 = b.s; b.s += b.dir * b.speed * dt;
      if (b.s > b.len) { b.s = b.len; b.dir = -1; b.wait = 6; } if (b.s < 0) { b.s = 0; b.dir = 1; b.wait = 6; }   // turn round at the end of the stretch
      for (let k = 0; k < b.stops.length; k++) { const st = b.stops[k]; if (k !== b.last && Math.min(s0, b.s) < st && Math.max(s0, b.s) >= st) { b.wait = 9; b.last = k; break; } }
      let j = 1; while (j < b.cum.length - 1 && b.cum[j] < b.s) j++;
      const a = b.pts[j - 1], c2 = b.pts[j], seg = b.cum[j] - b.cum[j - 1] || 1, t = (b.s - b.cum[j - 1]) / seg, dx = c2[0] - a[0], dz = c2[1] - a[1], L = Math.hypot(dx, dz) || 1;
      b.x = a[0] + dx * t + (-dz / L) * 2.0 * b.dir; b.z = a[1] + dz * t + (dx / L) * 2.0 * b.dir;
      const want = Math.atan2(-dx * b.dir, -dz * b.dir); b.yaw += Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)) * Math.min(1, dt * 3);
      b.y = walkAt(b.x, b.z); busMeshes[i].position.set(b.x, b.y, b.z); busMeshes[i].rotation.set(0, b.yaw, 0);
      const along = rx * fx + rz * fz, side = rx * -fz + rz * fx, hl = b.L / 2 + 0.35, hw = b.W / 2 + 0.35;
      if (api.driving) { if (Math.abs(along) < hl + 1.5 && Math.abs(side) < hw + 0.8 && !(b.hitCool > 0)) { api.onCrash?.(b); b.hitCool = 2; } b.hitCool = Math.max(0, (b.hitCool || 0) - dt); }
      else if (Math.abs(along) < hl && Math.abs(side) < hw && cam.y < b.y + 3.2) {
        if (hl - Math.abs(along) < hw - Math.abs(side)) { const k = Math.sign(along) * hl - along; cam.x += fx * k; cam.z += fz * k; } else { const k = Math.sign(side) * hw - side; cam.x += -fz * k; cam.z += fx * k; }
      }
    });
    // (the old single bus)
    if (bus) {
      bus.stop = (bus.stop || 0) - dt; bus.next = (bus.next ?? 50) - dt;
      if (bus.next < 0) { bus.stop = 9; bus.next = 55 + Math.random() * 40; }
      bus.hold = bus.stop > 0 ? 1 : 0;
      // slow behind the player rather than run them over
      const fx = -Math.sin(bus.yaw), fz = -Math.cos(bus.yaw), rx = cam.x - bus.x, rz = cam.z - bus.z, ahead = rx * fx + rz * fz, lat = rx * fz - rz * fx;
      const blocked = ahead > 0 && ahead < bus.L / 2 + 7 && Math.abs(lat) < 2.2;
      bus.speed += ((blocked || bus.stop > 0 ? 0 : 7.5) - bus.speed) * Math.min(1, dt * (blocked ? 4 : 0.8));
      advance(bus, dt); bus.y = walkAt(bus.x, bus.z);
      busMesh.position.set(bus.x, bus.y, bus.z); busMesh.rotation.set(0, bus.yaw, 0);
      // solid: push the player out of the bus's footprint
      const along = rx * fx + rz * fz, side = rx * -fz + rz * fx, hl = bus.L / 2 + 0.35, hw = bus.W / 2 + 0.35;
      if (Math.abs(along) < hl && Math.abs(side) < hw && cam.y < bus.y + 3.2) {
        if (hl - Math.abs(along) < hw - Math.abs(side)) { const k = Math.sign(along) * hl - along; cam.x += fx * k; cam.z += fz * k; }
        else { const k = Math.sign(side) * hw - side; cam.x += -fz * k; cam.z += fx * k; }
        bus.bumped = true;
      }
    }
    people.forEach((p, i) => {
      if (p.stun > 0) p.stun -= dt;
      if (p.kind === 'walk') { advance(p, dt); p.y = walkAt(p.x, p.z); }
      else if (p.kind === 'bike') { advance(p, dt); p.y = walkAt(p.x, p.z); p.phase = (p.phase + p.speed * dt / 2.1) % 1; const c = p.phase * Math.PI * 2;
        p.lean = 0.32; p.legs = [-0.75 + Math.sin(c) * 0.5, -0.75 - Math.sin(c) * 0.5]; p.arms = [-0.95, -0.95]; p.armsZ = [0.1, -0.1]; p.bob = 0.1; }
      else if (p.kind === 'chat') {
        const c = chats.find(c2 => c2.members.includes(p)), talking = c && c.members[c.talker] === p, tt = time + p.phase;
        p.legs = [0, 0]; p.bob = c && c.laugh > 0 ? Math.abs(Math.sin(tt * 14)) * 0.03 : 0;
        if (talking) { p.arms = [-0.5 - Math.abs(Math.sin(tt * 2.3)) * 0.6, -0.2 - Math.abs(Math.sin(tt * 1.7 + 1)) * 0.4]; p.armsZ = [0.25 + Math.sin(tt * 3) * 0.15, -0.2]; }
        else { p.arms = [Math.sin(tt * 0.4) * 0.05, 0.05]; p.armsZ = [0.12, -0.12]; if (p.fem && Math.sin(tt * 0.3) > 0.7) { p.arms[0] = -0.25; p.armsZ[0] = 0.6; } }
        p.y = walkAt(p.x, p.z);
      }
      else if (p.kind === 'play') {
        if (p.moving) { p.phase = (p.phase + dt / 0.75) % 1; const sw = Math.sin(p.phase * Math.PI * 2); p.legs = [sw * 0.8, -sw * 0.8]; p.arms = [-sw * 0.7, sw * 0.7]; p.bob = Math.abs(sw) * 0.08; }
        else { p.legs = [0.12, -0.12]; p.arms = [-0.35, -0.35]; p.bob = 0; }
        p.armsZ = [0.12, -0.12];
        if (p.hit > 0) { if (p.hitKind === 1) { p.arms = [-1.25, -1.25]; p.armsZ = [-0.25, 0.25]; } else { p.arms = [-2.9, -2.9]; p.armsZ = [0.15, -0.15]; if (p.hitKind >= 3) p.bob = Math.sin(p.hit / 0.45 * Math.PI) * 0.6; } }
      }
      else if (p.kind === 'guide' || p.kind === 'tourist') {
        if (p.moving) { p.phase = (p.phase + dt / 1.6) % 1; const sw = Math.sin(p.phase * Math.PI * 2); p.legs = [sw * 0.5, -sw * 0.5]; p.arms = [-sw * 0.45, sw * 0.45]; p.bob = Math.abs(sw) * 0.04; }
        else { p.legs = [0, 0]; p.bob = 0; p.arms = [0, 0]; }
        p.armsZ = [0.08, -0.08];
        if (p.kind === 'guide' && p.talking) { p.arms = [-1.2 - Math.sin(time * 2.2) * 0.4, -0.2]; p.armsZ = [0.5 + Math.sin(time * 1.3) * 0.2, -0.1]; }
        if (p.kind === 'guide' && !p.talking) p.arms = [-1.4, p.arms[1]];
      }
      else pose(p, time);
      // body base transform
      if (p.lie) { e.set(-Math.PI / 2, p.yaw, 0, 'YXZ'); q.setFromEuler(e); base.compose(v.set(p.x, p.y + 0.24, p.z), q, one); base.multiply(loc.makeTranslation(0, -1.0, 0)); } // on their stomach
      else { q.setFromAxisAngle(v.set(0, 1, 0), p.yaw); base.compose(v.set(p.x, p.y + p.bob, p.z), q, one);
        if (p.lean) base.multiply(loc.makeTranslation(0, 0.9, 0)).multiply(m4.makeRotationX(-p.lean)).multiply(loc.makeTranslation(0, -0.9, 0)); }
      M.torso.setMatrixAt(i, base); M.head.setMatrixAt(i, base); M.face.setMatrixAt(i, base); M.hair.setMatrixAt(i, base); M.long.setMatrixAt(i, p.fem ? base : m4.makeScale(0, 0, 0));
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
    const lp = leash.geometry.attributes.position;
    dogs.forEach((p, i) => {
      const D = p.dog, bx = Math.sin(p.yaw), bz = Math.cos(p.yaw), tx = p.x + bx * 1.5 - bz * 0.6, tz = p.z + bz * 1.5 + bx * 0.6;
      // the dog trots to a spot a little behind and beside its owner, sniffing about when they stop
      const sn = Math.sin(time * 0.7 + D.phase * 6) * 0.9, gx = tx + Math.cos(time * 0.5 + D.phase * 9) * sn, gz = tz + Math.sin(time * 0.6 + D.phase * 7) * sn;
      const ex = gx - D.x, ez = gz - D.z, d = Math.hypot(ex, ez);
      if (d > 0.08) { const st = Math.min(d, Math.max(1.1, d * 2.5) * dt); D.x += ex / d * st; D.z += ez / d * st; const want = Math.atan2(-ex, -ez); D.yaw += Math.atan2(Math.sin(want - D.yaw), Math.cos(want - D.yaw)) * Math.min(1, dt * 6); }
      D.gait = (D.gait || 0) + Math.min(d, 2) * dt * 9;
      const y = walkAt(D.x, D.z) + Math.abs(Math.sin(D.gait)) * 0.04 * Math.min(1, d * 3);
      dogMesh.setMatrixAt(i, m4.compose(v.set(D.x, y, D.z), q.setFromAxisAngle(sc.set(0, 1, 0), D.yaw + Math.sin(time * 9 + i) * 0.04), sc.set(D.size, D.size, D.size)));
      // lead: from the owner's right hand to the collar
      const hx = p.x + Math.cos(p.yaw) * 0.36, hz = p.z - Math.sin(p.yaw) * 0.36;
      lp.setXYZ(i * 2, hx, p.y + 0.85, hz); lp.setXYZ(i * 2 + 1, D.x - Math.sin(D.yaw) * 0.24 * D.size, y + 0.55 * D.size, D.z - Math.cos(D.yaw) * 0.24 * D.size);
    });
    if (dogs.length) { dogMesh.instanceMatrix.needsUpdate = true; lp.needsUpdate = true; }
    bikes.forEach((p, i) => bikeMesh.setMatrixAt(i, m4.compose(v.set(p.x, p.y, p.z), q.setFromAxisAngle(sc.set(0, 1, 0), p.yaw), one)));
    if (bikes.length) bikeMesh.instanceMatrix.needsUpdate = true;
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
        let fx, fy, fzz;
        if (d.caught) {
          const c = d.caught; c.t += dt;
          if (c.t < 1.1) { fx = cam.x; fzz = cam.z; fy = cam.y + 1.25; }                      // in your hand
          else { const k = Math.min(1, (c.t - 1.1) / 1.3), to = c.to;                         // thrown back to the one who missed it
            fx = cam.x + (to.x - c.px) * 0 + (to.x - cam.x) * k; fzz = cam.z + (to.z - cam.z) * k; fy = cam.y + 1.3 + (to.y + 1.3 - cam.y - 1.3) * k + Math.sin(k * Math.PI) * 2;
            if (k >= 1) { d.clock = (to === d.a ? 0 : 0.5) * 2.4; d.caught = null; } }
        } else {
          d.clock = (d.clock ?? 0) + dt;
          const cyc = (d.clock / 2.4) % 1, from = cyc < 0.5 ? d.a : d.b, to = cyc < 0.5 ? d.b : d.a, k = (cyc % 0.5) / 0.5;
          fx = from.x + (to.x - from.x) * k; fzz = from.z + (to.z - from.z) * k; fy = from.y + 1.3 + Math.sin(k * Math.PI) * 2.2 + Math.sin(k * Math.PI * 2) * 0.3;
          d.pos = [fx, fy, fzz]; d.k = k; d.to = to;
        }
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
      if (s.fed > 0) { s.fed -= dt; if (s.wait <= 0 && Math.hypot(s.tx - s.x, s.tz - s.z) < 0.2) { s.wait = 0.8; } if (s.wait > 0 && s.fed > 0) { s.wait = Math.max(s.wait, 0.3); } }
      else if (dp < 4.5 && s.speed < 3) { const a = Math.atan2(s.z - cam.z, s.x - cam.x) + (Math.random() - 0.5); s.tx = s.x + Math.cos(a) * 9; s.tz = s.z + Math.sin(a) * 9; s.wait = 0; s.speed = 6; }
      if (s.wait > 0) { s.wait -= dt; s.hop = 0; if (s.wait <= 0 && !(s.fed > 0)) { const a = Math.random() * 6.283, d = 2 + Math.random() * 6; s.tx = s.x + Math.cos(a) * d; s.tz = s.z + Math.sin(a) * d; s.speed = 2.5 + Math.random() * 2; } }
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
  // feed the squirrels: the ones nearby come and sit by your feet for a while
  function feed(x, z) {
    let n = 0;
    for (const sq of squirrels) { const d = Math.hypot(sq.x - x, sq.z - z); if (d < 22) { const a = Math.random() * 6.283, rr = 0.7 + Math.random() * 0.9; sq.tx = x + Math.cos(a) * rr; sq.tz = z + Math.sin(a) * rr; sq.fed = 9 + Math.random() * 3; sq.wait = 0; sq.speed = 3.5; n++; } }
    return n;
  }
  // catch the frisbee: if it is passing within reach of you, it's yours for a second, then you throw it back
  const disc = dyn.find(d => d.type === 'disc');
  function tryCatch(pos) {
    if (!disc || disc.caught || !disc.pos) return false;
    const [x, y, z] = disc.pos;
    if (Math.hypot(x - pos.x, z - pos.z) < 1.7 && y - pos.y > 0.4 && y - pos.y < 2.8 && disc.k > 0.2 && disc.k < 0.95) { disc.caught = { t: 0, to: disc.to === disc.a ? disc.b : disc.a, px: pos.x }; disc.caught.to = disc.to; return true; }
    return false;
  }
  Object.assign(api, { update, people, squirrels, groups, feed, tryCatch, bus, buses, cars, chats, games, tour, frisbee: disc });
  return api;
}
