// player.js: the student, a third-person camera, and the Lime scooter.
//
// Input comes from one shared `input` object (keyboard here, touch in touch.js write into it), so every control
// scheme drives the same code. Collision is 2D against building footprints plus terrain height. The step phase
// advances by distance, not time, so feet never slide. The camera sits over the shoulder and pulls in when blocked.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { palette, solidMaterial, paint } from './look.js';
import { inside, closest } from './geom.js';

const FLY = 12, SOAR = 34, CEIL = 260;   // flying: cruise, boost, ceiling above the ground
const R = 0.35, WALK = 4.2, SPRINT = 8, SCOOT = 11.5, TURBO = 21, STRIDE = 1.5, DIST = 4.6, EYE = 1.55;

export const input = { x: 0, y: 0, sprint: false, jump: false, lookX: 0, lookY: 0, frozen: false, keys: new Set() };

// Wardrobe: what the player wears. Hats and packs unlock with class standing (wardrobe.js).
export const DEFAULT_LOOK = { hoodie: palette.body, pants: palette.jeans, skin: palette.skin, hair: '#3a2a20', pack: palette.accent, hat: 'none', shoes: palette.shoe };
function hatGeo(kind) {
  const g = [], add = (geo, col) => g.push(paint(geo, col));
  if (kind === 'beanie') { add(new THREE.SphereGeometry(0.215, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 1.05, 1).translate(0, 1.7, 0.01), '#c8102e');
    add(new THREE.CylinderGeometry(0.218, 0.218, 0.07, 16).translate(0, 1.72, 0.01), '#ffd200'); add(new THREE.SphereGeometry(0.06, 8, 6).translate(0, 1.93, 0.01), '#ffd200'); }
  if (kind === 'cap') { add(new THREE.SphereGeometry(0.21, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45).translate(0, 1.71, 0.02), '#1e1e22');
    add(new THREE.BoxGeometry(0.26, 0.025, 0.2).translate(0, 1.76, 0.24), '#1e1e22'); add(new THREE.BoxGeometry(0.08, 0.05, 0.02).translate(0, 1.84, -0.19), '#c8102e'); } // worn backwards
  if (kind === 'grad') { add(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14).translate(0, 1.79, 0.02), '#151518');
    add(new THREE.BoxGeometry(0.5, 0.025, 0.5).rotateY(Math.PI / 4).translate(0, 1.86, 0.02), '#151518');
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4).translate(0.24, 1.76, 0.02), '#ffd200'); add(new THREE.SphereGeometry(0.03, 6, 4).translate(0.24, 1.64, 0.02), '#ffd200'); }
  if (kind === 'crown') { add(new THREE.CylinderGeometry(0.2, 0.19, 0.12, 12, 1, true).translate(0, 1.84, 0.01), '#f2c230');
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; add(new THREE.ConeGeometry(0.04, 0.1, 4).translate(Math.sin(a) * 0.19, 1.95, Math.cos(a) * 0.19 + 0.01), '#f2c230'); add(new THREE.SphereGeometry(0.022, 6, 4).translate(Math.sin(a) * 0.2, 1.84, Math.cos(a) * 0.2 + 0.01), k % 2 ? '#c8102e' : '#2f6fd0'); } }
  if (kind === 'headphones') { add(new THREE.TorusGeometry(0.21, 0.025, 6, 16, Math.PI).translate(0, 1.68, 0.02), '#e6e2da');
    for (const x of [-0.21, 0.21]) add(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12).rotateZ(Math.PI / 2).translate(x, 1.66, 0.02), '#e6e2da'); }
  return g;
}
// The student: body, head (with a face) and backpack. parts picks which to build, so the player can animate its
// head and backpack separately (head about the neck at y 1.5, pack about the shoulders at y 1.42);
// everyone else gets one merged mesh. `eyes: false` leaves the eyes out (the player's blink on their own mesh).
function faceGeo(look, add, eyes = true) {
  if (eyes) for (const x of [-0.066, 0.066]) add(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 1.25, 0.55).translate(x, 1.68, -0.172), '#2a1d18');
  for (const x of [-0.066, 0.066]) add(new THREE.BoxGeometry(0.07, 0.016, 0.02).rotateZ(x < 0 ? 0.12 : -0.12).translate(x, 1.738, -0.178), look.hair);   // brows
  add(new THREE.TorusGeometry(0.038, 0.009, 4, 10, Math.PI * 0.8).rotateZ(Math.PI * 1.1).translate(0, 1.618, -0.18), '#8a3f33');                      // a small smile
  for (const x of [-0.11, 0.11]) add(new THREE.SphereGeometry(0.026, 6, 4).scale(1, 0.6, 0.4).translate(x, 1.635, -0.16), '#e89a8a');                  // cheeks
}
function studentMesh(mat, look = DEFAULT_LOOK, parts = { body: true, head: true, pack: true }, eyes = true) {
  const P = { ...palette, body: look.hoodie, skin: look.skin, accent: look.pack }, g = [];
  const add = (geo, col) => g.push(paint(geo, col));
  if (parts.body) {
    add(new THREE.CapsuleGeometry(0.27, 0.42, 4, 10).translate(0, 1.18, 0), P.body);              // hoodie
    add(new THREE.BoxGeometry(0.5, 0.1, 0.32).translate(0, 0.95, 0), P.body);                      // hoodie hem
    add(new THREE.TorusGeometry(0.16, 0.05, 6, 12, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(0, 1.45, 0.13), P.body); // hood
    add(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 10).translate(0, 1.5, 0), P.skin);          // neck
    add(new THREE.BoxGeometry(0.17, 0.12, 0.06).translate(0, 1.32, -0.27), '#f0e6d2');             // chest print
  }
  if (parts.head) {
    add(new THREE.SphereGeometry(0.19, 16, 12).translate(0, 1.66, 0), P.skin);                     // head
    add(new THREE.SphereGeometry(0.205, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).translate(0, 1.68, 0.035), look.hair); // hair
    add(new THREE.SphereGeometry(0.19, 10, 8, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.45).translate(0, 1.66, 0.02), look.hair); // hair at the back
    for (const x of [-0.19, 0.19]) add(new THREE.SphereGeometry(0.035, 6, 5).scale(0.6, 1, 1).translate(x, 1.65, 0.01), P.skin);   // ears
    faceGeo(look, add, eyes);
    g.push(...hatGeo(look.hat));
  }
  if (parts.pack) {
    if (look.pack === 'shell') {                                                                  // a Testudo shell backpack
      add(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1.1).rotateX(-Math.PI / 2).translate(0, 1.2, 0.26), '#4f6b3a');
      for (const [x, y] of [[0, 1.2], [-0.13, 1.33], [0.13, 1.33], [-0.13, 1.07], [0.13, 1.07]]) add(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 6).rotateX(Math.PI / 2).translate(x, y, 0.42), '#6f8a4e');
    } else {
      add(new THREE.BoxGeometry(0.4, 0.46, 0.2).translate(0, 1.2, 0.3), P.accent);                 // backpack
      add(new THREE.BoxGeometry(0.3, 0.14, 0.06).translate(0, 1.06, 0.41), '#e0b53a');             // backpack pocket (gold)
      for (const x of [-0.14, 0.14]) add(new THREE.BoxGeometry(0.05, 0.4, 0.03).translate(x, 1.27, -0.02 + 0.2), '#2b2b2b'); // straps over the shoulders
    }
  }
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
  const st = { gear: 0, gearDir: 0, flying: false, soar: false, yaw: 0, camYaw: 0, camPitch: -0.18, vy: 0, ground: true, phase: 0, camDist: DIST, sprint: false, riding: false, speed: 0, rub: 0 };
  const keys = input.keys;
  const life = { blink: 2, still: 0, idle: null, idleT: 0, wave: 0, hy: 0, hp: 0, land: 0, airVy: 0, shake: 0 };
  let lookProvider = null;
  const shakeCam = a => { life.shake = Math.min(1, life.shake + a); };
  const camPivot = new THREE.Vector3(); let camInit = false;

  const mat = solidMaterial();
  const body = studentMesh(mat, DEFAULT_LOOK, { body: true });
  const head = new THREE.Group(); head.position.set(0, 1.5, 0);
  const headMesh = studentMesh(mat, DEFAULT_LOOK, { head: true }, false); headMesh.position.y = -1.5; head.add(headMesh);
  const eyes = new THREE.Mesh(paint(mergeGeometries([-0.066, 0.066].map(x => new THREE.SphereGeometry(0.03, 8, 6).scale(1, 1.25, 0.55).translate(x, 0.18, -0.172))), '#2a1d18'), mat); head.add(eyes);
  const pack = new THREE.Group(); pack.position.set(0, 1.42, 0.2);
  const packMesh = studentMesh(mat, DEFAULT_LOOK, { pack: true }); packMesh.position.set(0, -1.42, -0.2); pack.add(packMesh);
  // a phone, for the idle "check your phone"
  const phone = new THREE.Mesh(paint(new THREE.BoxGeometry(0.075, 0.14, 0.012).translate(0, -0.6, -0.05), '#1d2024'), mat); phone.visible = false;
  const limb = (w, h, d, col) => { const m = new THREE.Mesh(paint(new THREE.BoxGeometry(w, h, d).translate(0, -h / 2, 0), col), mat); return m; };
  const legs = [limb(0.15, 0.62, 0.17, palette.jeans), limb(0.15, 0.62, 0.17, palette.jeans)];
  const feet = legs.map(l => { const f = new THREE.Mesh(paint(new THREE.BoxGeometry(0.16, 0.1, 0.28).translate(0, -0.66, -0.05), palette.shoe), mat); l.add(f); return f; });
  const arms = [limb(0.12, 0.55, 0.13, palette.body), limb(0.12, 0.55, 0.13, palette.body)];
  const hands = arms.map(a => { const h = new THREE.Mesh(paint(new THREE.SphereGeometry(0.07, 8, 6).translate(0, -0.58, 0), palette.skin), mat); a.add(h); return h; });
  function dress(look) {
    look = { ...DEFAULT_LOOK, ...look };
    for (const [m, parts] of [[body, { body: true }], [headMesh, { head: true }], [packMesh, { pack: true }]]) { const nb = studentMesh(mat, look, parts, false); m.geometry.dispose(); m.geometry = nb.geometry; }
    legs.forEach(l => { l.geometry.dispose(); l.geometry = paint(new THREE.BoxGeometry(0.15, 0.62, 0.17).translate(0, -0.31, 0), look.pants); });
    feet.forEach(f => { f.geometry.dispose(); f.geometry = paint(new THREE.BoxGeometry(0.16, 0.1, 0.28).translate(0, -0.66, -0.05), look.shoes); });
    arms.forEach(a => { a.geometry.dispose(); a.geometry = paint(new THREE.BoxGeometry(0.12, 0.55, 0.13).translate(0, -0.275, 0), look.hoodie); });
    hands.forEach(h => { h.geometry.dispose(); h.geometry = paint(new THREE.SphereGeometry(0.07, 8, 6).translate(0, -0.58, 0), look.skin); });
  }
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

  const figure = new THREE.Group(); figure.add(body, head, pack, ...legs, ...arms); arms[1].add(phone);
  const rig = new THREE.Group(); rig.add(figure, scooter);
  // ---- the Terrapin wings: a turtle shell worn on the back with two feathered wings and a pair of thrusters
  const wingGear = new THREE.Group(), shellG = new THREE.Group(); wingGear.position.set(0, 1.22, 0.22); figure.add(wingGear); wingGear.add(shellG);
  shellG.add(new THREE.Mesh(paint(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1.15).rotateX(-Math.PI / 2), '#4f6b3a'), mat));
  for (const [x, y] of [[0, 0], [-0.17, 0.15], [0.17, 0.15], [-0.17, -0.15], [0.17, -0.15], [0, 0.29], [0, -0.29]])
    shellG.add(new THREE.Mesh(paint(new THREE.CylinderGeometry(0.085, 0.085, 0.035, 6).rotateX(Math.PI / 2).translate(x, y, 0.2), '#7c9a55'), mat));
  shellG.add(new THREE.Mesh(paint(new THREE.TorusGeometry(0.4, 0.035, 6, 24).scale(1, 1.15, 1), '#e8b931'), mat));   // gold rim
  const wings = [-1, 1].map(sd => {
    const pivot = new THREE.Group(); pivot.position.set(sd * 0.2, 0.18, 0.08); wingGear.add(pivot);
    const feathers = new THREE.Group(); pivot.add(feathers);
    // a fan of feathers, long white primaries tipped with gold, shorter coverts over the top
    for (let k = 0; k < 6; k++) {
      const len = 0.62 + k * 0.17, a = -0.15 + k * 0.17, col = k > 3 ? '#fff6dc' : '#ffffff';
      const f = new THREE.Mesh(paint(new THREE.BoxGeometry(len, 0.05, 0.17).translate(len / 2, 0, 0), col), mat); f.rotation.z = sd > 0 ? a : Math.PI - a; feathers.add(f);
      const tip = new THREE.Mesh(paint(new THREE.BoxGeometry(0.18, 0.055, 0.17).translate(len - 0.06, 0, 0), '#e8b931'), mat); tip.rotation.z = f.rotation.z; feathers.add(tip);
    }
    for (let k = 0; k < 4; k++) { const len = 0.42 + k * 0.08, a = 0.05 + k * 0.2;
      const f = new THREE.Mesh(paint(new THREE.BoxGeometry(len, 0.07, 0.2).translate(len / 2, 0.03, -0.03), '#f2ead6'), mat); f.rotation.z = sd > 0 ? a : Math.PI - a; feathers.add(f); }
    return pivot;
  });
  const thrust = new THREE.Group(); wingGear.add(thrust);
  for (const x of [-0.13, 0.13]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.85, 8, 1, true).translate(0, -0.42, 0).rotateX(-0.35), flameMat); f.position.set(x, -0.28, 0.12); f.layers.set(1); thrust.add(f); }
  thrust.visible = false; wingGear.visible = false;
  // the equip effect: a gold ring that sweeps up round you, and a burst of sparkles
  const fxRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd760', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  fxRing.layers.set(1); fxRing.visible = false; rig.add(fxRing);
  const sparkGeo = new THREE.BufferGeometry(), SPK = 60, sparkV = [];
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPK * 3), 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: '#ffe28a', size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.layers.set(1); sparks.visible = false; sparks.frustumCulled = false; rig.add(sparks);
  const burst = () => { sparkV.length = 0; for (let i = 0; i < SPK; i++) { const a = Math.random() * 6.283, u = Math.random(); sparkV.push([Math.cos(a) * 0.3, 0.4 + u * 1.4, Math.sin(a) * 0.3, Math.cos(a) * (1.5 + u * 2), 1 + Math.random() * 3, Math.sin(a) * (1.5 + u * 2)]); } };
  const vel = new THREE.Vector3(), fwd3 = new THREE.Vector3();
  // st.gear: 0 off .. 1 fully on; st.gearDir: +1 equipping, -1 taking off
  // ---- the coupe (Senior perk): a low two-door sports coupe, long bonnet, fastback roof, wide stance, quad
  // exhausts. Generic design, no maker's badges. It lives in the scene (not on the rig) so it can stay parked.
  const car = new THREE.Group(), cbody = new THREE.Group(); car.add(cbody); car.visible = false;
  const PAINT = '#c8102e', TRIM = '#141416', GLASS = '#1d2a33', CHROME = '#c9ccd1';
  const addc = (geo, col, at = cbody) => { const m = new THREE.Mesh(paint(geo, col), mat); at.add(m); return m; };
  addc(new THREE.BoxGeometry(1.96, 0.52, 4.72).translate(0, 0.52, 0), PAINT);                           // lower cbody
  addc(new THREE.BoxGeometry(1.9, 0.2, 1.75).rotateX(0.07).translate(0, 0.86, -1.42), PAINT);           // long bonnet, sloping down to the nose
  addc(new THREE.BoxGeometry(1.9, 0.2, 1.0).rotateX(-0.06).translate(0, 0.86, 1.86), PAINT);            // short rear deck
  { const sh = new THREE.Shape(); sh.moveTo(-0.6, 0); sh.lineTo(0.05, 0.5); sh.lineTo(0.95, 0.5); sh.lineTo(1.62, 0.02); sh.closePath();   // fastback glasshouse (side profile, z along)
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.66, bevelEnabled: false }); g.rotateY(Math.PI / 2).translate(-0.83, 0.82, 0); addc(g, GLASS);
    addc(new THREE.BoxGeometry(1.5, 0.06, 0.95).translate(0, 1.34, -0.5 + 0.0).translate(0, 0, 0.5 - 0.47 + 0.0), PAINT); }      // roof panel
  for (const sd of [-1, 1]) {
    addc(new THREE.BoxGeometry(0.08, 0.5, 0.12).rotateX(-0.85).translate(sd * 0.8, 1.06, -0.45), PAINT);  // A-pillars
    addc(new THREE.BoxGeometry(0.05, 0.16, 3.2).translate(sd * 0.99, 0.32, 0), TRIM);                    // side skirts
    addc(new THREE.BoxGeometry(0.06, 0.1, 0.35).translate(sd * 1.0, 0.98, -0.35), PAINT);                // mirrors
    addc(new THREE.BoxGeometry(0.62, 0.09, 0.05).rotateZ(sd * 0.12).translate(sd * 0.62, 0.74, -2.37), '#f4f0e2');   // slim angled headlights
    addc(new THREE.BoxGeometry(0.5, 0.1, 0.05).translate(sd * 0.66, 0.8, 2.37), '#b0101a');               // tail lights...
    addc(new THREE.BoxGeometry(0.1, 0.22, 0.05).translate(sd * 0.92, 0.72, 2.37), '#b0101a');             // ...wrapping down (L-shape)
    for (const dx of [0.42, 0.62]) addc(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10).rotateX(Math.PI / 2).translate(sd * dx, 0.3, 2.38), CHROME);   // quad exhausts
  }
  addc(new THREE.BoxGeometry(1.7, 0.3, 0.06).translate(0, 0.46, -2.37), TRIM);                           // wide lower intake
  addc(new THREE.BoxGeometry(1.6, 0.16, 0.3).translate(0, 0.26, 2.3), TRIM);                             // rear diffuser
  addc(new THREE.BoxGeometry(1.6, 0.04, 0.22).translate(0, 0.98, 2.3), PAINT);                           // duck-tail lip spoiler
  const wheels = [[-0.9, -1.5], [0.9, -1.5], [-0.9, 1.45], [0.9, 1.45]].map(([x, z]) => { const w = new THREE.Group(); w.position.set(x, 0.36, z); car.add(w);
    addc(new THREE.CylinderGeometry(0.36, 0.36, 0.27, 16).rotateZ(Math.PI / 2), '#18181a', w); addc(new THREE.CylinderGeometry(0.25, 0.25, 0.28, 10).rotateZ(Math.PI / 2), CHROME, w); return w; });
  // nitro flames from the exhausts, tyre smoke, skid marks
  const nitro = new THREE.Group(); for (const sd of [-1, 1]) for (const dx of [0.42, 0.62]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 8, 1, true).rotateX(Math.PI / 2).translate(sd * dx, 0.3, 2.75), flameMat); f.layers.set(1); nitro.add(f); }
  nitro.visible = false; car.add(nitro);
  const SMK = 90, smokeGeo = new THREE.BufferGeometry(), smoke = []; smokeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMK * 3), 3));
  const smokePts = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ color: '#d9d4cc', size: 1.6, transparent: true, opacity: 0.45, depthWrite: false }));
  smokePts.frustumCulled = false; smokePts.layers.set(1);
  for (let i = 0; i < SMK; i++) smoke.push({ x: 0, y: -999, z: 0, vy: 0, life: 0 });
  const SKID = 700, skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1e1c1a', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SKID);
  skids.frustumCulled = false; let skidN = 0; { const z0 = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < SKID; i++) skids.setMatrixAt(i, z0); }
  const cv = { vF: 0, vL: 0, steer: 0, drift: 0, throttle: 0, hb: 0, lastSkid: [0, 0], camHold: 0 };
  const carGroup = new THREE.Group(); carGroup.add(car, smokePts, skids);
  function setCar(on) {
    if (on === undefined) on = !st.driving;
    if (on) {
      if (st.riding || st.flying || st.gearDir || st.sit) return false;
      // a parked coupe within 12 m: get in; otherwise it pulls up beside you
      if (!car.visible || Math.hypot(car.position.x - pos.x, car.position.z - pos.z) > 12) { car.position.set(pos.x + Math.cos(st.yaw) * 2.6, pos.y, pos.z - Math.sin(st.yaw) * 2.6); car.rotation.y = st.yaw; car.userData.drop = 1; }
      car.visible = true; st.driving = true; pos.set(car.position.x, car.position.y, car.position.z); st.yaw = car.rotation.y; st.camYaw = st.yaw; cv.vF = cv.vL = 0; figure.visible = false;
    } else if (st.driving) {
      st.driving = false; figure.visible = true; cv.vF = cv.vL = 0;
      pos.x += Math.cos(car.rotation.y) * -1.9; pos.z += -Math.sin(car.rotation.y) * -1.9;   // step out on the driver's side
    }
    return true;
  }
  // ---- other players (multiplayer): the same figure in their outfit, with a Lime, wings and the coupe to show their mode
  function avatar(look0) {
    const look = { ...DEFAULT_LOOK }; for (const [k, v] of Object.entries(look0 || {})) if (v) look[k] = v;
    const root = new THREE.Group(), fig = new THREE.Group(); root.add(fig);
    fig.add(new THREE.Mesh(studentMesh(mat, look).geometry, mat));
    const lg = [0, 1].map(i => { const l = new THREE.Mesh(paint(new THREE.BoxGeometry(0.15, 0.62, 0.17).translate(0, -0.31, 0), look.pants), mat); l.add(new THREE.Mesh(paint(new THREE.BoxGeometry(0.16, 0.1, 0.28).translate(0, -0.66, -0.05), look.shoes), mat)); l.position.set(i ? 0.11 : -0.11, 0.82, 0); fig.add(l); return l; });
    const am = [0, 1].map(i => { const a = new THREE.Mesh(paint(new THREE.BoxGeometry(0.12, 0.55, 0.13).translate(0, -0.275, 0), look.hoodie), mat); a.add(new THREE.Mesh(paint(new THREE.SphereGeometry(0.07, 8, 6).translate(0, -0.58, 0), look.skin), mat)); a.position.set(i ? 0.33 : -0.33, 1.42, 0); fig.add(a); return a; });
    const sc = scooterMesh(mat); sc.visible = false; root.add(sc);
    const wg = wingGear.clone(true); wg.visible = false; fig.add(wg);
    wg.traverse(o => { if (o.isPoints) o.visible = false; }); wg.children.forEach(c => { c.scale.setScalar(1); });
    const cc = car.clone(true); cc.position.set(0, 0, 0); cc.rotation.set(0, 0, 0); cc.visible = false; root.add(cc);
    let ph = 0, mode = 'walk';
    function set(m, speed, t, dt) {
      mode = m; sc.visible = m === 'lime'; wg.visible = m === 'fly'; cc.visible = m === 'car'; fig.visible = m !== 'car';
      fig.position.set(0, m === 'lime' ? 0.17 : m === 'sit' ? -0.3 : 0, 0); fig.rotation.x = m === 'fly' ? -Math.min(1.1, speed / 14) : 0;
      if (m === 'fly') fig.position.set(0, 0.9 - 0.9 * Math.cos(fig.rotation.x), -0.9 * Math.sin(fig.rotation.x));
      ph += dt * Math.min(9, speed * 2.2);
      const sw = m === 'walk' && speed > 0.3 ? Math.sin(ph) : 0;
      lg.forEach((l, i) => { l.rotation.x = m === 'sit' ? -1.32 : m === 'fly' ? 0.15 : (i ? sw : -sw) * 0.6; });
      am.forEach((a, i) => { a.rotation.x = m === 'lime' ? -1.05 : m === 'fly' ? (speed > 20 ? -2.9 : -0.25) : m === 'sit' ? -0.55 : (i ? -sw : sw) * 0.5; a.rotation.z = m === 'fly' && speed <= 20 ? (i ? 0.55 : -0.55) : m === 'lime' ? (i ? 0.25 : -0.25) : 0; });
      if (m === 'fly') wg.children.filter(c => c.isGroup && c.children.length > 5).forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(t * 6) * 0.35; });
    }
    return { root, set, fig, arms: am, legs: lg, get mode() { return mode; } };
  }
  function setWings(on) {
    if (st.riding || st.sit || st.driving) return false;
    if (on === undefined) on = !(st.gearDir > 0 || st.flying);
    if (on && !st.flying && !(st.gearDir > 0)) { st.gearDir = 1; st.gear = 0; wingGear.visible = true; burst(); vel.set(0, 0, 0); }
    else if (!on && (st.flying || st.gearDir > 0)) { st.gearDir = -1; burst(); }
    return true;
  }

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

  function stand() { if (!st.sit) return; const s2 = st.sit; st.sit = null; pos.x = s2.x - Math.sin(s2.yaw) * 0.55; pos.z = s2.z - Math.cos(s2.yaw) * 0.55; }
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();
  function update(dt) {
    dt = Math.min(dt, 0.05);
    const looked = Math.abs(input.lookX) + Math.abs(input.lookY) > 0;
    st.camYaw -= input.lookX * 0.0025; st.camPitch = Math.min(0.9, Math.max(-1.2, st.camPitch - input.lookY * 0.0025));
    input.lookX = input.lookY = 0;
    fwd.set(-Math.sin(st.camYaw), 0, -Math.cos(st.camYaw)); right.set(-fwd.z, 0, fwd.x);
    let mx = input.x, my = input.y;
    if (keys.has('KeyW') || keys.has('ArrowUp')) my += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) my -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (st.sit && !input.frozen && (Math.abs(mx) + Math.abs(my) > 0.3 || input.jump)) { stand(); input.jump = false; }
    if (input.frozen || st.rub > 0 || st.sit || st.frozenRace) mx = my = 0;
    st.bonk = Math.max(0, (st.bonk || 0) - dt);
    move.set(0, 0, 0).addScaledVector(fwd, my).addScaledVector(right, mx);
    const boost = (input.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight')) && !st.tired;   // out of energy: no boost
    st.sprint = !st.riding && boost;
    st.turbo = st.riding && boost && !input.frozen;
    if (input.jump && st.ground && !input.frozen && !st.sit && !st.flying) { st.vy = st.riding ? 4 : 5; st.ground = false; }
    const jumped = input.jump; input.jump = false;
    const x0 = pos.x, z0 = pos.z;
    const mag = Math.min(1, move.length());
    // equipping / taking off the wings
    if (st.gearDir) {
      st.gear = Math.min(1, Math.max(0, (st.gear || 0) + st.gearDir * dt / (st.gearDir > 0 ? 1.5 : 0.8)));
      if (st.gearDir > 0 && st.gear >= 0.82 && !st.flying) { st.flying = true; vel.set(0, 7, 0); st.ground = false; }   // the hop into the air
      if (st.gearDir > 0 && st.gear >= 1) st.gearDir = 0;
      if (st.gearDir < 0) { st.flying = false; if (st.gear <= 0) { st.gearDir = 0; wingGear.visible = false; } }
      if (st.gearDir === 0) { sparks.visible = false; fxRing.visible = false; }   // the effects end with the animation
    }
    st.soar = st.flying && boost && !input.frozen;
    if (st.driving) {
      // W/S throttle and brake (then reverse), A/D steer, Space handbrake (drift), Shift nitro
      const thr = Math.max(0, my), brk = Math.max(0, -my), hb = keys.has('Space') || (cv.hbPulse || 0) > 0, nitro = boost && thr > 0.1;
      if (jumped) cv.hbPulse = 0.6; cv.hbPulse = Math.max(0, (cv.hbPulse || 0) - dt);
      const vmax = nitro ? 46 : 30;
      if (thr) cv.vF += (nitro ? 24 : 13) * thr * dt * Math.max(0, 1 - cv.vF / vmax);
      if (brk) cv.vF -= (cv.vF > 0.5 ? 20 : 7) * brk * dt;
      cv.vF = Math.max(cv.vF, -9); cv.vF -= cv.vF * (hb ? 0.55 : 0.12) * dt;
      if (!thr && !brk && Math.abs(cv.vF) < 0.3) cv.vF = 0;
      cv.steer += ((-mx) - cv.steer) * Math.min(1, dt * 6);
      const grip = hb ? 1.1 : Math.max(2.2, 7.5 - Math.abs(cv.steer) * Math.max(0, cv.vF - 22) * 0.35);   // let go of the back at speed, more with the handbrake
      const yawRate = cv.steer * Math.min(2.3, Math.abs(cv.vF) / 5.5) * Math.sign(cv.vF || 1) * (hb ? 1.6 : 1);
      // turning rotates the car; the velocity it had stays put sideways (that's the drift) and bleeds off by grip
      const fx0 = -Math.sin(st.yaw), fz0 = -Math.cos(st.yaw), vx = fx0 * cv.vF + (-fz0) * cv.vL, vz = fz0 * cv.vF + fx0 * cv.vL;
      st.yaw += yawRate * dt;
      const fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw);
      cv.vF = vx * fx + vz * fz; cv.vL = vx * -fz + vz * fx; cv.vL *= Math.exp(-grip * dt);
      pos.x += (fx * cv.vF + (-fz) * cv.vL) * dt; pos.z += (fz * cv.vF + fx * cv.vL) * dt;
      cv.drift = Math.min(1, Math.abs(cv.vL) / Math.max(4, Math.hypot(cv.vF, cv.vL)) * 2.2 + (hb && Math.abs(cv.vF) > 4 ? 0.3 : 0) + (thr > 0.8 && hb && Math.abs(cv.vF) < 6 ? 0.8 : 0));
      cv.throttle = thr; cv.nitro = nitro; st.speed = Math.hypot(cv.vF, cv.vL);
    } else if (st.flying) {
      // fly where the camera looks (level when the camera is at its usual tilt); Space climbs, Q dives
      const p2 = st.camPitch + 0.18, cp = Math.cos(p2);
      fwd3.set(-Math.sin(st.camYaw) * cp, Math.sin(p2), -Math.cos(st.camYaw) * cp);   // look up to climb, down to dive
      const spd = (st.soar ? SOAR : FLY) * (st.flyMult || 1), climb = (keys.has('Space') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0) + (input.up || 0);
      const tx = (fwd3.x * my + right.x * mx) * spd, tz = (fwd3.z * my + right.z * mx) * spd, ty = fwd3.y * my * spd + climb * (st.soar ? 14 : 8);
      const k = Math.min(1, dt * (st.soar ? 1.8 : 2.4));
      vel.x += (tx - vel.x) * k; vel.z += (tz - vel.z) * k; vel.y += (ty - vel.y) * k;
      if (jumped) vel.y += 6;                                                       // touch: the jump button flaps you up
      pos.addScaledVector(vel, dt);
      const hs = Math.hypot(vel.x, vel.z);
      if (hs > 0.5) { const want = Math.atan2(-vel.x, -vel.z); st.yaw += Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw)) * Math.min(1, dt * 5); }
      st.speed = hs;
    } else if (st.riding) { // the scooter keeps momentum and steers smoothly
      const target = mag > 0.05 ? (st.turbo ? TURBO : SCOOT) * mag : 0;
      st.speed += (target - st.speed) * Math.min(1, dt * (target > st.speed ? (st.turbo ? 2.6 : 1.6) : 2.5));
      if (mag > 0.05) { const want = Math.atan2(-move.x, -move.z); st.yaw += Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw)) * Math.min(1, dt * 4); }
      pos.x += -Math.sin(st.yaw) * st.speed * dt; pos.z += -Math.cos(st.yaw) * st.speed * dt;
    } else if (mag > 0.05) {
      move.normalize().multiplyScalar((st.sprint ? SPRINT : WALK) * (st.caffeinated ? 1.2 : 1) * (st.walkMult || 1) * mag * dt);
      pos.add(move);
      const want = Math.atan2(-move.x, -move.z);
      st.yaw += Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw)) * Math.min(1, dt * 12);
    }
    collide(); collideProps();
    const g = heightAt(pos.x, pos.z);
    if (st.flying) {   // skim the ground rather than land; never above the ceiling
      if (pos.y < g + 0.05) { pos.y = g + 0.05; if (vel.y < 0) vel.y = 0; }
      if (pos.y > g + CEIL) { pos.y = g + CEIL; if (vel.y > 0) vel.y = 0; }
      st.vy = 0; st.ground = false;
    } else { st.vy -= 14 * dt; pos.y += st.vy * dt; }
    if (!st.flying && pos.y <= g) { pos.y = g; st.vy = 0; st.ground = true; }
    else if (st.ground && pos.y - g < 0.4 && st.vy <= 0) pos.y = g;

    const moved = Math.hypot(pos.x - x0, pos.z - z0);
    st.moved = moved;
    if (st.riding && moved < st.speed * dt * 0.5) st.speed *= 0.5; // bumped into something
    if (st.driving && st.speed > 2 && moved < st.speed * dt * 0.35) { cv.vF *= -0.25; cv.vL *= 0.3; st.bonk = 0.4; }   // hit a wall
    if (st.driving) { pos.y = g; st.vy = 0; st.ground = true; }
    st.phase = (st.phase + moved / (STRIDE * (st.sprint ? 1.6 : 1) * 2)) % 1;
    const sp = moved / Math.max(dt, 1e-4), swing = st.riding ? 0 : Math.sin(st.phase * Math.PI * 2) * Math.min(1, sp / WALK);
    rig.position.copy(pos);
    rig.rotation.y = st.yaw;
    scooter.visible = st.riding;
    if (car.visible) {
      if (st.driving) { car.position.set(pos.x, pos.y, pos.z); car.rotation.y = st.yaw; }
      if (car.userData.drop > 0) { car.userData.drop = Math.max(0, car.userData.drop - dt * 2.2); car.position.y += car.userData.drop * car.userData.drop * 4; }   // drops in on its springs
      cbody.rotation.z = st.driving ? THREE.MathUtils.clamp(cv.vL * 0.012 + cv.steer * Math.min(1, cv.vF / 25) * 0.05, -0.09, 0.09) : 0;   // lean in the turns
      cbody.rotation.x = st.driving ? THREE.MathUtils.clamp((cv.throttle - (my < 0 ? 1 : 0)) * 0.025, -0.04, 0.03) : 0;              // squat and dive
      const spin = (st.driving ? cv.vF : 0) * dt / 0.36; wheels.forEach((w, i) => { w.rotation.x -= spin; if (i < 2) w.rotation.y = cv.steer * 0.45; });
      nitro.visible = st.driving && cv.nitro && cv.vF > 5; if (nitro.visible) nitro.scale.setScalar(0.8 + Math.random() * 0.5);
      // smoke and skids from the rear tyres while drifting or doing a burnout
      const sp2 = smokeGeo.attributes.position;
      for (const [i, w] of [[2, wheels[2]], [3, wheels[3]]]) {
        const wp = w.getWorldPosition(new THREE.Vector3());
        if (st.driving && cv.drift > 0.32) {
          const sm = smoke.find(o => o.life <= 0); if (sm && Math.random() < cv.drift) Object.assign(sm, { x: wp.x + (Math.random() - 0.5) * 0.4, y: wp.y, z: wp.z + (Math.random() - 0.5) * 0.4, vy: 0.6 + Math.random() * 0.8, life: 1.6 });
          const last = cv.lastSkid[i - 2];
          if (!last || Math.hypot(wp.x - last[0], wp.z - last[1]) > 0.45) { skids.setMatrixAt(skidN, new THREE.Matrix4().makeRotationY(st.yaw).setPosition(wp.x, pos.y + 0.03, wp.z)); skidN = (skidN + 1) % SKID; skids.instanceMatrix.needsUpdate = true; cv.lastSkid[i - 2] = [wp.x, wp.z]; }
        } else cv.lastSkid[i - 2] = null;
      }
      smoke.forEach((o, k) => { if (o.life > 0) { o.life -= dt; o.y += o.vy * dt; } sp2.setXYZ(k, o.x, o.life > 0 ? o.y : -999, o.z); }); sp2.needsUpdate = true;
    }
    flames.visible = st.riding && st.turbo && st.speed > 3; flameMat.uniforms.uT.value = performance.now() / 1000;
    if (flames.visible) flames.scale.setScalar(0.85 + Math.random() * 0.35);
    if (st.sit) { pos.set(st.sit.x, st.sit.y, st.sit.z); st.yaw = st.sit.yaw; st.vy = 0; rig.position.copy(pos); rig.rotation.y = st.yaw; }
    figure.position.y = st.sit ? -0.3 : st.riding ? 0.17 : (st.ground ? Math.abs(swing) * 0.05 : 0);
    figure.rotation.z = st.riding ? Math.sin(performance.now() / 600) * 0.02 : 0;
    legs.forEach((l, i) => { l.rotation.x = st.sit ? -1.32 + (i ? 0.08 : 0) : st.riding ? (i ? 0.15 : -0.1) : (i ? swing : -swing) * 0.6; });
    const t = performance.now() / 1000;
    arms.forEach((a, i) => {
      a.rotation.y = 0; a.scale.y = 1;
      if (st.rub > 0) { a.rotation.x = -1.3 + (i ? Math.sin(t * 18) * 0.25 : 0); a.rotation.z = 0; }
      else if (st.riding) { a.rotation.x = -1.05; a.rotation.z = i ? 0.25 : -0.25; }
      else if (st.sit) { a.rotation.x = -0.55; a.rotation.z = i ? 0.12 : -0.12; }
      else { a.rotation.x = (i ? -swing : swing) * 0.55; a.rotation.z = i ? 0.08 : -0.08; }
    });

    // ---- life: blinking, breathing, the head turning to people, the backpack bouncing, idles, the wave, the rub
    const L = life, calm = !st.riding && !st.flying && !st.driving && !st.sit && st.ground;
    L.blink -= dt; if (L.blink < -0.12) L.blink = 2 + Math.random() * 3.5;
    eyes.scale.y = L.blink < 0 ? 0.12 : 1;
    const breathe = Math.sin(t * 1.7) * 0.012;
    body.scale.set(1, 1 + breathe, 1 + breathe * 0.6);
    // where to look: the Testudo nose while rubbing, else the nearest person in front within 7 m, else ahead
    let hy = 0, hp = 0;
    if (st.rub > 0 && st.rubTarget) { const lt = figure.worldToLocal(st.rubTarget.clone()); hy = Math.atan2(-lt.x, -lt.z); hp = Math.atan2(lt.y - 1.66, Math.hypot(lt.x, lt.z)) ; }
    else if (calm && lookProvider) {
      let best = null, bd = 7; for (const q of lookProvider()) { const dx = q[0] - pos.x, dz = q[2] - pos.z, d = Math.hypot(dx, dz); if (d < bd && d > 0.6) { const ang = Math.atan2(Math.sin(Math.atan2(-dx, -dz) - st.yaw), Math.cos(Math.atan2(-dx, -dz) - st.yaw)); if (Math.abs(ang) < 1.4) { bd = d; best = [ang, Math.atan2((q[1] ?? pos.y + 1.6) - (pos.y + 1.66), d)]; } } }
      if (best) { hy = best[0]; hp = best[1]; }
    }
    // idles: after a few seconds standing still, check the phone, look around or stretch
    if (calm && st.speed < 0.2 && st.rub <= 0 && L.wave <= 0) { L.still += dt; } else { L.still = 0; L.idle = null; }
    if (!L.idle && L.still > 5 && Math.random() < dt * 0.6) { L.idle = ['phone', 'look', 'stretch', 'phone'][Math.floor(Math.random() * 4)]; L.idleT = 0; }
    if (L.idle) { L.idleT += dt; const dur = { phone: 7, look: 4.5, stretch: 2.6 }[L.idle]; if (L.idleT > dur) { L.idle = null; L.still = 1; } }
    const ik = L.idle ? Math.min(1, L.idleT * 3, ({ phone: 7, look: 4.5, stretch: 2.6 }[L.idle] - L.idleT) * 3) : 0;   // ease in and out
    phone.visible = L.idle === 'phone' && ik > 0.3;
    if (L.idle === 'phone') { arms[1].rotation.x += (-1.25 - arms[1].rotation.x) * ik; arms[1].rotation.z = 0.25 * ik; arms[0].rotation.x += (-0.5 - arms[0].rotation.x) * ik; arms[0].rotation.z = -0.3 * ik; hp = -0.42 * ik; hy = 0.12 * ik; }
    if (L.idle === 'look') { hy = Math.sin(L.idleT * 1.5) * 0.85 * ik; hp = 0.05; }
    if (L.idle === 'stretch') { arms.forEach((a, i) => { a.rotation.x += (-2.95 - a.rotation.x) * ik; a.rotation.z = (i ? 0.25 : -0.25) * ik; }); hp = 0.3 * ik; body.scale.y += 0.03 * ik; }
    // the wave
    if (L.wave > 0) { L.wave -= dt; const k = Math.min(1, L.wave * 3, (1.8 - L.wave) * 4); arms[1].rotation.x = -0.2 * k; arms[1].rotation.z = (2.55 + Math.sin(t * 11) * 0.35) * k; hy *= 0.3; }
    // the rub: walk up to the nose and put the hand ON it, rubbing in small circles
    if (st.rub > 0 && st.rubTarget) {
      const k = Math.min(1, (1.6 - st.rub) * 5, st.rub * 6);
      const side = new THREE.Vector3(Math.cos(st.yaw), 0, -Math.sin(st.yaw));
      const tgt = st.rubTarget.clone().addScaledVector(side, Math.cos(t * 14) * 0.045).add(new THREE.Vector3(0, Math.sin(t * 14) * 0.035, 0));
      const lt = figure.worldToLocal(tgt), sh = arms[1].position, d = lt.sub(sh);
      const d0 = d.length(); d.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d), q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(arms[1].rotation.x, 0, arms[1].rotation.z));
      arms[1].quaternion.copy(q0.slerp(q, k)); arms[1].scale.y = 1 + Math.max(0, Math.min(0.25, (d0 - 0.6) / 0.6)) * k;   // a little stretch if the nose is just out of reach
      arms[0].rotation.x = -0.15 * k; arms[0].rotation.z = -0.12;
      figure.rotation.x = -0.1 * k;
    } else if (!st.flying) figure.rotation.x = 0;
    // head (smoothed, limited), backpack bounce
    L.hy += (THREE.MathUtils.clamp(hy, -1.0, 1.0) - L.hy) * Math.min(1, dt * 6); L.hp += (THREE.MathUtils.clamp(hp, -0.6, 0.5) - L.hp) * Math.min(1, dt * 6);
    head.rotation.set(-L.hp, L.hy, L.idle === 'look' ? Math.sin(L.idleT) * 0.06 : 0);
    const bounce = calm ? Math.abs(Math.sin(st.phase * Math.PI * 2)) * Math.min(1, st.speed / 2) : 0;
    pack.position.y = 1.42 + bounce * 0.035; pack.rotation.x = calm ? Math.sin(st.phase * Math.PI * 4) * 0.07 * Math.min(1, st.speed / 2) + bounce * 0.04 : 0;
    // landing: a quick squash when you come down hard
    if (!st.ground) L.airVy = Math.min(L.airVy, st.vy); else if (L.airVy < -3.5) { L.land = Math.min(1, -L.airVy / 9); L.airVy = 0; shakeCam(L.land * 0.25); } else L.airVy = 0;
    L.land = Math.max(0, L.land - dt * 4);
    figure.scale.set(1 + L.land * 0.07, 1 - L.land * 0.12, 1 + L.land * 0.07);

    // ---- wings: equip animation, flight pose, flapping, thrusters
    if (wingGear.visible) {
      const g2 = st.gear || 0, ease = x => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
      const sh = g2 < 0.35 ? ease(g2 / 0.35) : 1, open = Math.min(1, Math.max(0, (g2 - 0.3) / 0.45));
      shellG.scale.setScalar(Math.max(0.001, sh)); wingGear.rotation.set(0, 0, 0);
      const hs = st.flying ? Math.min(1, st.speed / FLY) : 0, flap = st.soar ? 0.12 * Math.sin(t * 9) : Math.sin(t * (st.flying ? (5 + 4 * (1 - hs)) : 3)) * (0.35 + 0.25 * (1 - hs));
      wings.forEach((w, i) => { const sd = i ? 1 : -1;
        w.scale.setScalar(0.15 + 0.85 * open);
        w.rotation.set(0.15 + (st.soar ? 0.55 : 0.1) , sd * (1.25 * (1 - open) + (st.soar ? 0.75 : 0.15)), sd * (-0.35 * (1 - open) + (open > 0.99 ? flap : Math.sin(open * Math.PI) * 0.5)));
      });
      thrust.visible = st.soar && st.speed > 4; if (thrust.visible) thrust.scale.setScalar(0.8 + Math.random() * 0.5);
      // gold ring sweeps up during the first half of equipping, sparkles drift and fade
      const ringOn = st.gearDir !== 0 && g2 < 0.7; fxRing.visible = ringOn;
      if (ringOn) { const k2 = g2 / 0.7; fxRing.position.y = 0.1 + k2 * 2.0; fxRing.scale.setScalar(1.4 - k2 * 0.6); fxRing.material.opacity = Math.sin(k2 * Math.PI); }
      sparks.visible = st.gearDir !== 0;
      if (sparks.visible) { const a = sparkGeo.attributes.position; sparkV.forEach((v, i) => { v[0] += v[3] * dt; v[1] += v[4] * dt; v[2] += v[5] * dt; v[4] -= 3 * dt; a.setXYZ(i, v[0], v[1], v[2]); }); a.needsUpdate = true; sparks.material.opacity = 1 - Math.abs(g2 - 0.5); }
    }
    if (st.flying) {   // lean into the flight (rotating about the hips), arms forward when soaring
      const lean = -Math.min(1.25, (st.speed / FLY) * 0.9 + (st.soar ? 0.35 : 0)), bob = Math.sin(t * 2.2) * 0.06;
      figure.rotation.x = lean; figure.position.set(0, 0.9 - 0.9 * Math.cos(lean) + bob, -0.9 * Math.sin(lean));
      legs.forEach((l, i) => { l.rotation.x = 0.15 + (i ? 0.1 : -0.05) + Math.sin(t * 3 + i) * 0.08; });
      arms.forEach((a, i) => { if (st.soar) { a.rotation.x = -2.9; a.rotation.z = i ? 0.15 : -0.15; } else { a.rotation.x = -0.25 + Math.sin(t * 4 + i) * 0.12; a.rotation.z = i ? 0.55 : -0.55; } });
    } else if (!st.sit) { figure.rotation.x = 0; figure.position.z = 0; }
    // crouch as the wings open, just before the hop
    if (st.gearDir > 0 && !st.flying) { const c = Math.sin(Math.min(1, (st.gear || 0) / 0.82) * Math.PI) * 0.18; figure.position.y -= c; legs.forEach(l => { l.rotation.x = -c * 2.5; }); }

    // camera: orbit the pivot, pull in when blocked
    const pivotRaw = new THREE.Vector3(pos.x, pos.y + EYE + (st.riding ? 0.17 : 0) - life.land * 0.18, pos.z);
    if (!camInit || pivotRaw.distanceTo(camPivot) > 8) { camPivot.copy(pivotRaw); camInit = true; }
    const fast = st.driving || st.flying || st.riding;   // smooth follow: a touch of lag, more on stairs and bumps (y)
    camPivot.x += (pivotRaw.x - camPivot.x) * Math.min(1, dt * (fast ? 22 : 14)); camPivot.z += (pivotRaw.z - camPivot.z) * Math.min(1, dt * (fast ? 22 : 14));
    camPivot.y += (pivotRaw.y - camPivot.y) * Math.min(1, dt * (fast ? 14 : 8));
    const pivot = camPivot.clone();
    const dir = new THREE.Vector3(Math.sin(st.camYaw) * Math.cos(st.camPitch), -Math.sin(st.camPitch), Math.cos(st.camYaw) * Math.cos(st.camPitch));
    if (st.driving) { if (looked) cv.camHold = 1.5; cv.camHold = Math.max(0, cv.camHold - dt); if (cv.camHold <= 0 && st.speed > 3) st.camYaw += Math.atan2(Math.sin(st.yaw - st.camYaw), Math.cos(st.yaw - st.camYaw)) * Math.min(1, dt * 2.5); }
    const want = DIST * (st.driving ? (cv.nitro ? 2.1 : 1.75) : st.flying ? (st.soar ? 2.0 : 1.5) : st.riding ? (st.turbo ? 1.5 : 1.3) : st.sprint ? 1.12 : 1);
    let free = want;
    for (let k = 0.3; k <= want; k += 0.25) { const p = pivot.clone().addScaledVector(dir, k); if (solid(p.x, p.y, p.z)) { free = Math.max(0.3, k - 0.3); break; } }
    st.camDist = free < st.camDist ? free : st.camDist + (free - st.camDist) * Math.min(1, dt * 3);
    camera.position.copy(pivot).addScaledVector(dir, st.camDist);
    rig.visible = st.camDist > 1.2 || st.driving;
    camera.lookAt(pivot);
    if (st.bonk > 0.3) shakeCam(0.08);
    if (life.shake > 0.002) { const a = life.shake * life.shake * 0.22; camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; camera.rotation.z += (Math.random() - 0.5) * a * 0.15; life.shake = Math.max(0, life.shake - dt * 1.8); }
    const fov = (camera.aspect < 1 ? 75 : 55) + (st.driving ? 6 * Math.min(1, st.speed / 30) + (cv.nitro ? 10 : 0) : 0) + (st.flying ? 4 * Math.min(1, st.speed / FLY) + (st.soar ? 12 * Math.min(1, st.speed / SOAR) : 0) : 0) + ((st.sprint || st.riding) && moved > 0 ? 5 * Math.min(1, sp / SCOOT) + (st.turbo ? 8 * Math.min(1, sp / TURBO) : 0) : 0);
    if (!window.toolkit?.lockFov && Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
  }

  return {
    rig, pos, state: st, update, extraSolids,
    wave: () => { life.wave = 1.8; }, shake: a => shakeCam(a), setLookProvider: f => { lookProvider = f; }, head,
    go(x, z) { pos.set(x, heightAt(x, z), z); st.vy = 0; },
    look(yaw, pitch = st.camPitch) { st.camYaw = yaw; st.camPitch = pitch; },
    face(yaw) { st.yaw = yaw; },
    ride(on) { if (on && (st.flying || st.gearDir)) return; st.riding = on; st.speed = 0; },
    setWings, get flying() { return st.flying; }, avatar, setCar, carGroup, get driving() { return st.driving; }, car: cv,
    dress, sit(b) { st.sit = { x: b.x, y: b.y, z: b.z, yaw: b.yaw }; st.sitT = 0; st.camYaw = b.yaw + 0.5; }, stand,
  };
}
