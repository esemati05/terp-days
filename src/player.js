// player.js: the student, a third-person camera, and the Lime scooter.
//
// Input comes from one shared `input` object (keyboard here, touch in touch.js write into it), so every control
// scheme drives the same code. Collision is 2D against building footprints plus terrain height. The step phase
// advances by distance, not time, so feet never slide. The camera sits over the shoulder and pulls in when blocked.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palette, solidMaterial, paint } from './look.js';
import { inside, closest } from './geom.js';

const R = 0.35, WALK = 4.2, SPRINT = 8, SCOOT = 11.5, TURBO = 21, STRIDE = 1.5, DIST = 4.6, EYE = 1.55;

export const input = { x: 0, y: 0, sprint: false, jump: false, lookX: 0, lookY: 0, frozen: false, keys: new Set() };

function studentMesh(mat) {
  const P = palette, g = [];
  const add = (geo, col) => g.push(paint(geo, col));
  add(new THREE.CapsuleGeometry(0.27, 0.42, 4, 10).translate(0, 1.18, 0), P.body);              // hoodie
  add(new THREE.BoxGeometry(0.5, 0.1, 0.32).translate(0, 0.95, 0), P.body);                      // hoodie hem
  add(new THREE.SphereGeometry(0.19, 14, 10).translate(0, 1.66, 0), P.skin);                     // head
  add(new THREE.SphereGeometry(0.205, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).translate(0, 1.68, 0.035), '#3a2a20'); // hair
  add(new THREE.SphereGeometry(0.19, 10, 8, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.45).translate(0, 1.66, 0.02), '#3a2a20'); // hair at the back
  add(new THREE.TorusGeometry(0.16, 0.05, 6, 12, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(0, 1.45, 0.13), P.body); // hood
  add(new THREE.BoxGeometry(0.4, 0.46, 0.2).translate(0, 1.2, 0.3), P.accent);                   // backpack
  add(new THREE.BoxGeometry(0.3, 0.14, 0.06).translate(0, 1.06, 0.41), '#e0b53a');               // backpack pocket (gold)
  add(new THREE.BoxGeometry(0.17, 0.12, 0.06).translate(0, 1.32, -0.27), '#f0e6d2');             // chest print
  return new THREE.Mesh(mergeGeometries(g), mat);
}

function scooterMesh(mat) {
  const L = '#5fcf3a', D = '#2a2d2a', g = [];
  const add = (geo, col) => g.push(paint(geo, col));
  add(new THREE.BoxGeometry(0.2, 0.06, 0.95).translate(0, 0.14, 0), L);                          // deck
  add(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6).rotateX(-0.25).translate(0, 0.62, -0.5), D); // stem
  add(new THREE.BoxGeometry(0.55, 0.04, 0.04).translate(0, 1.1, -0.62), D);                      // handlebar
  add(new THREE.BoxGeometry(0.16, 0.12, 0.05).translate(0, 0.95, -0.6), L);                      // display
  for (const z of [-0.45, 0.45]) add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12).rotateZ(Math.PI / 2).translate(0, 0.1, z), D);
  return new THREE.Mesh(mergeGeometries(g), mat);
}
export { scooterMesh };

export function createPlayer({ camera, dom, heightAt, buildings }) {
  const pos = new THREE.Vector3(0, heightAt(0, 0), 0);
  const st = { yaw: 0, camYaw: 0, camPitch: -0.18, vy: 0, ground: true, phase: 0, camDist: DIST, sprint: false, riding: false, speed: 0, rub: 0 };
  const keys = input.keys;

  const mat = solidMaterial();
  const body = studentMesh(mat);
  const limb = (w, h, d, col) => { const m = new THREE.Mesh(paint(new THREE.BoxGeometry(w, h, d).translate(0, -h / 2, 0), col), mat); return m; };
  const legs = [limb(0.15, 0.62, 0.17, palette.jeans), limb(0.15, 0.62, 0.17, palette.jeans)];
  const feet = legs.map(l => { const f = new THREE.Mesh(paint(new THREE.BoxGeometry(0.16, 0.1, 0.28).translate(0, -0.66, -0.05), palette.shoe), mat); l.add(f); return f; });
  const arms = [limb(0.12, 0.55, 0.13, palette.body), limb(0.12, 0.55, 0.13, palette.body)];
  arms.forEach(a => { const h = new THREE.Mesh(paint(new THREE.SphereGeometry(0.07, 8, 6).translate(0, -0.58, 0), palette.skin), mat); a.add(h); });
  legs.forEach((l, i) => l.position.set(i ? 0.11 : -0.11, 0.82, 0));
  arms.forEach((a, i) => a.position.set(i ? 0.33 : -0.33, 1.42, 0));
  const scooter = scooterMesh(mat); scooter.visible = false;
  // turbo flames: two flickering cones out of the back of the deck, drawn additively (no shadow)
  const flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'uniform float uT; varying float vY; void main(){ vY = uv.y; vec3 p = position; p.x += sin(uT * 40.0 + p.y * 9.0) * 0.03 * (1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'varying float vY; void main(){ vec3 c = mix(vec3(1.0, 0.95, 0.6), vec3(1.0, 0.35, 0.05), vY); gl_FragColor = vec4(c * (1.0 - vY * 0.8) * 1.4, 1.0); }' });
  const flames = new THREE.Group();
  for (const [x, s2] of [[-0.07, 1.35], [0.07, 1.1], [0, 0.8]]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.11 * s2, 0.9 * s2, 8, 1, true).rotateX(Math.PI / 2).translate(x, 0.16, 0.48 + 0.45 * s2), flameMat); f.layers.set(1); flames.add(f); }
  flames.visible = false; scooter.add(flames);
  const figure = new THREE.Group(); figure.add(body, ...legs, ...arms);
  const rig = new THREE.Group(); rig.add(figure, scooter);

  // ---- keyboard + mouse
  addEventListener('keydown', e => {
    if (e.target.closest?.('input, textarea')) return;
    keys.add(e.code);
    if (e.code === 'Space') input.jump = true;
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  dom.addEventListener('click', () => { if (!input.frozen && !matchMedia('(pointer: coarse)').matches) dom.requestPointerLock?.(); });
  addEventListener('mousemove', e => {
    if (document.pointerLockElement !== dom) return;
    input.lookX += e.movementX; input.lookY += e.movementY;
  });

  // ---- collision: push the circle out of nearby footprint edges (only below the roof)
  const near = (x, z) => { const s = new Set(); for (const [a, b] of [[R, R], [-R, R], [R, -R], [-R, -R]]) for (const r of buildings.grid.at(x + a, z + b)) s.add(r); return s; };
  function collide() {
    for (const b of near(pos.x, pos.z)) {
      if (pos.y > b.top - 0.2 || pos.y + 1.8 < b.base - 2) continue;
      let best = null;
      for (const r of b.rings) for (let i = 0; i < r.length; i++) {
        const c = closest(pos.x, pos.z, ...r[i], ...r[(i + 1) % r.length]);
        if (!best || c[2] < best[2]) best = c;
      }
      if (!best) continue;
      const d = Math.sqrt(best[2]), into = inside(b.rings, pos.x, pos.z);
      if (!into && d >= R) continue;
      const nx = (pos.x - best[0]) / (d || 1), nz = (pos.z - best[1]) / (d || 1), s = into ? -1 : 1;
      pos.x = best[0] + nx * s * R; pos.z = best[1] + nz * s * R;
    }
  }
  const solid = (x, y, z) => y < heightAt(x, z) + 0.25 || [...buildings.grid.at(x, z)].some(b => y < b.top + 0.7 && y > b.base - 3 && inside(b.rings, x, z));
  const extraSolids = []; // circles {x, z, r} (statues, props)
  function collideProps() {
    for (const c of extraSolids) {
      const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + R;
      if (d < m && d > 1e-4) { pos.x = c.x + dx / d * m; pos.z = c.z + dz / d * m; }
    }
  }

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();
  function update(dt) {
    dt = Math.min(dt, 0.05);
    st.camYaw -= input.lookX * 0.0025; st.camPitch = Math.min(0.9, Math.max(-1.2, st.camPitch - input.lookY * 0.0025));
    input.lookX = input.lookY = 0;
    fwd.set(-Math.sin(st.camYaw), 0, -Math.cos(st.camYaw)); right.set(-fwd.z, 0, fwd.x);
    let mx = input.x, my = input.y;
    if (keys.has('KeyW') || keys.has('ArrowUp')) my += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) my -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (input.frozen || st.rub > 0) mx = my = 0;
    move.set(0, 0, 0).addScaledVector(fwd, my).addScaledVector(right, mx);
    const boost = input.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight');
    st.sprint = !st.riding && boost;
    st.turbo = st.riding && boost && !input.frozen;
    if (input.jump && st.ground && !input.frozen) { st.vy = st.riding ? 4 : 5; st.ground = false; }
    input.jump = false;
    const x0 = pos.x, z0 = pos.z;
    const mag = Math.min(1, move.length());
    if (st.riding) { // the scooter keeps momentum and steers smoothly
      const target = mag > 0.05 ? (st.turbo ? TURBO : SCOOT) * mag : 0;
      st.speed += (target - st.speed) * Math.min(1, dt * (target > st.speed ? (st.turbo ? 2.6 : 1.6) : 2.5));
      if (mag > 0.05) { const want = Math.atan2(-move.x, -move.z); st.yaw += Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw)) * Math.min(1, dt * 4); }
      pos.x += -Math.sin(st.yaw) * st.speed * dt; pos.z += -Math.cos(st.yaw) * st.speed * dt;
    } else if (mag > 0.05) {
      move.normalize().multiplyScalar((st.sprint ? SPRINT : WALK) * mag * dt);
      pos.add(move);
      const want = Math.atan2(-move.x, -move.z);
      st.yaw += Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw)) * Math.min(1, dt * 12);
    }
    collide(); collideProps();
    const g = heightAt(pos.x, pos.z);
    st.vy -= 14 * dt; pos.y += st.vy * dt;
    if (pos.y <= g) { pos.y = g; st.vy = 0; st.ground = true; }
    else if (st.ground && pos.y - g < 0.4 && st.vy <= 0) pos.y = g;

    const moved = Math.hypot(pos.x - x0, pos.z - z0);
    st.moved = moved;
    if (st.riding && moved < st.speed * dt * 0.5) st.speed *= 0.5; // bumped into something
    st.phase = (st.phase + moved / (STRIDE * (st.sprint ? 1.6 : 1) * 2)) % 1;
    const sp = moved / Math.max(dt, 1e-4), swing = st.riding ? 0 : Math.sin(st.phase * Math.PI * 2) * Math.min(1, sp / WALK);
    rig.position.copy(pos);
    rig.rotation.y = st.yaw;
    scooter.visible = st.riding;
    flames.visible = st.riding && st.turbo && st.speed > 3; flameMat.uniforms.uT.value = performance.now() / 1000;
    if (flames.visible) flames.scale.setScalar(0.85 + Math.random() * 0.35);
    figure.position.y = st.riding ? 0.17 : (st.ground ? Math.abs(swing) * 0.05 : 0);
    figure.rotation.z = st.riding ? Math.sin(performance.now() / 600) * 0.02 : 0;
    legs.forEach((l, i) => { l.rotation.x = st.riding ? (i ? 0.15 : -0.1) : (i ? swing : -swing) * 0.6; });
    const t = performance.now() / 1000;
    arms.forEach((a, i) => {
      if (st.rub > 0) { a.rotation.x = -1.3 + (i ? Math.sin(t * 18) * 0.25 : 0); a.rotation.z = 0; }
      else if (st.riding) { a.rotation.x = -1.05; a.rotation.z = i ? 0.25 : -0.25; }
      else { a.rotation.x = (i ? -swing : swing) * 0.55; a.rotation.z = i ? 0.08 : -0.08; }
    });

    // camera: orbit the pivot, pull in when blocked
    const pivot = new THREE.Vector3(pos.x, pos.y + EYE + (st.riding ? 0.17 : 0), pos.z);
    const dir = new THREE.Vector3(Math.sin(st.camYaw) * Math.cos(st.camPitch), -Math.sin(st.camPitch), Math.cos(st.camYaw) * Math.cos(st.camPitch));
    const want = DIST * (st.riding ? (st.turbo ? 1.5 : 1.3) : st.sprint ? 1.12 : 1);
    let free = want;
    for (let k = 0.3; k <= want; k += 0.25) { const p = pivot.clone().addScaledVector(dir, k); if (solid(p.x, p.y, p.z)) { free = Math.max(0.3, k - 0.3); break; } }
    st.camDist = free < st.camDist ? free : st.camDist + (free - st.camDist) * Math.min(1, dt * 3);
    camera.position.copy(pivot).addScaledVector(dir, st.camDist);
    rig.visible = st.camDist > 1.2;
    camera.lookAt(pivot);
    const fov = (camera.aspect < 1 ? 75 : 55) + ((st.sprint || st.riding) && moved > 0 ? 5 * Math.min(1, sp / SCOOT) + (st.turbo ? 8 * Math.min(1, sp / TURBO) : 0) : 0);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
  }

  return {
    rig, pos, state: st, update, extraSolids,
    go(x, z) { pos.set(x, heightAt(x, z), z); st.vy = 0; },
    look(yaw, pitch = st.camPitch) { st.camYaw = yaw; st.camPitch = pitch; },
    face(yaw) { st.yaw = yaw; },
    ride(on) { st.riding = on; st.speed = 0; },
  };
}
