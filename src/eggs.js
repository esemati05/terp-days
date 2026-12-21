// eggs.js: hidden things to find. Walk (or fly) close to one and a banner drops in: what you found, how many of the
// set you have, +50 XP. The journal's Discoveries tab keeps the list (unfound ones show a hint).
//  1. The Claude Shrine: a cave in the woods north-east of campus, torches, candles, a shining golden statue, and
//     students kneeling before it with their offerings (coffee, energy drinks, unfinished problem sets)
//  2. The CS Job Market: five computer science students sitting in a ring behind Iribe, crying over their laptops
//  3. Pogo Pete: someone bouncing the length of the Mall on a pogo stick, all day
//  4. Scrappy's Rooftop Dance Party: Scrappy, an (unofficial, made up) squirrel mascot, dancing alone on the Xfinity
//     Center roof. You'll need wings.
//  5. The Rossborough Ghost: a pale figure drifting by the Rossborough Inn, only at night
//  6. Finals Week: a student asleep face-down in McKeldin's study tables (inside)
//  7. The Squirrel Summit: a ring of squirrels in council round one acorn, behind H.J. Patterson
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, solidMaterial } from './look.js';

export const EGG_SPOTS = { cave: [541, -579], cs: [528, -303], summit: [-152, -8], ghost: [404, 187] };
const $ = id => document.getElementById(id);

export function createEggs({ scene, player, game, heightAt, records, interiors, day, emotes, camera }) {
  const S = game.state; S.found ||= {};
  const mat = solidMaterial(), root = new THREE.Group(); scene.add(root);
  const rec = re => records.find(b => b.name && re.test(b.name));
  const looks = ['#e21833', '#ffd200', '#2f5d8a', '#3a3a3a', '#6a8f5a', '#8a5a9a', '#f4f4f4', '#d96a2b'];
  const skins = ['#f1c9a5', '#d9a77c', '#a8754e', '#6e4a30', '#ffdfc4'];
  const pick = (a, i) => a[i % a.length];
  const person = (i, extra = {}) => player.avatar({ hoodie: pick(looks, i * 3 + 1), skin: pick(skins, i * 2), hair: pick(['#1d140e', '#3a2618', '#6b4a2a', '#c9a15a'], i), pants: pick(['#2b3446', '#3e3e3e', '#6d6152'], i), ...extra });
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,230,170,1)'); r.addColorStop(0.3, 'rgba(255,170,70,.55)'); r.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const glow = (x, y, z, s = 2.5, op = 0.85) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: op, fog: false })); m.position.set(x, y, z); m.scale.setScalar(s); m.layers.set(1); root.add(m); return m; };
  const label = (text, { w = 512, h = 128, bg = '#2a1d16', fg = '#f2d48a', font = 'bold 60px Georgia', sub } = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, sub ? h * 0.38 : h / 2); if (sub) { g.font = `italic ${Math.round(h * 0.18)}px Georgia`; g.fillText(sub, w / 2, h * 0.74); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const animated = [];    // per-frame functions
  const EGGS = [];
  const add = (e) => { EGGS.push(e); return e; };

  // a shiny gold: view-dependent highlights that slide over it, a slow sparkle
  const goldMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec3 vN, vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; varying vec3 vN, vW;
      void main(){ vec3 V = normalize(cameraPosition - vW), N = normalize(vN); float f = pow(1.0 - max(dot(V, N), 0.0), 2.0);
        vec3 R = reflect(-V, N); float band = 0.5 + 0.5 * sin(R.y * 9.0 + R.x * 3.0 + uT * 0.8), spark = pow(max(0.0, sin(dot(vW, vec3(13.1, 17.7, 11.3)) + uT * 3.0)), 40.0);
        vec3 base = vec3(0.86, 0.62, 0.18), hi = vec3(1.0, 0.93, 0.62);
        vec3 c = mix(base * (0.55 + 0.45 * max(N.y, 0.0)), hi, clamp(band * 0.55 + f * 0.6, 0.0, 1.0)) + vec3(1.0, 0.95, 0.7) * spark * 0.8;
        gl_FragColor = vec4(c, 1.0); }` });

  // ================================================================== 1. the Claude Shrine
  {
    const [cx, cz] = EGG_SPOTS.cave, g0 = heightAt(cx, cz), R = 8.5, ent = Math.PI * 0.5;   // the entrance faces south (+z)
    const rockCol = '#6f665b', mossCol = '#5d6b43', dark = '#2b2520';
    // the dome: a lumpy half-sphere with a wedge cut out for the entrance; outer skin and a darker inner skin
    const dome = (r, col, side) => {
      const gg = new THREE.SphereGeometry(r, 36, 14, ent + 0.42, Math.PI * 2 - 0.84, 0, Math.PI / 2);
      const p = gg.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.5 + Math.sin(x * 2.3 + z * 1.7) * 0.25; const k = 1 + n * 0.09; p.setXYZ(i, x * k, y * 0.62 * k, z * k); }
      gg.computeVertexNormals(); const m = new THREE.Mesh(paint(gg, col), side === 'in' ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }) : mat);
      m.position.set(cx, g0 - 0.4, cz); root.add(m); return m;
    };
    const outer = dome(R, rockCol), inner = dome(R - 0.35, dark, 'in');
    outer.castShadow = true;
    // moss and boulders round the outside and flanking the entrance
    const P = [];
    for (let k = 0; k < 26; k++) { const a = ent + 0.55 + k / 26 * (Math.PI * 2 - 1.1), r = R + 0.4 + (k % 3) * 0.5, s = 0.8 + (k * 0.37 % 1) * 1.3;
      P.push(paint(new THREE.IcosahedronGeometry(s, 0).scale(1, 0.7, 1).rotateY(k).translate(cx + Math.cos(a) * r, g0 + s * 0.35, cz + Math.sin(a) * r), k % 4 ? rockCol : mossCol)); }
    for (const sd of [-1, 1]) { const a = ent + sd * 0.5; P.push(paint(new THREE.IcosahedronGeometry(1.6, 0).scale(1, 1.4, 1).translate(cx + Math.cos(a) * R, g0 + 1.4, cz + Math.sin(a) * R), rockCol)); }
    // inside: a raised dais, the golden statue, candles, offerings
    P.push(paint(new THREE.CylinderGeometry(2.2, 2.6, 0.6, 18).translate(cx, g0 + 0.3, cz - 3.6), '#d9d2c4'));
    P.push(paint(new THREE.CylinderGeometry(0.9, 1.05, 1.3, 12).translate(cx, g0 + 1.25, cz - 3.6), '#ece6da'));
    // the plaque
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.6), new THREE.MeshBasicMaterial({ map: label('CLAUDE', { w: 512, h: 180, sub: 'patron of all-nighters' }) }));
    plaque.position.set(cx, g0 + 1.25, cz - 2.52); plaque.layers.set(1); root.add(plaque);
    // offerings: coffee cups, cans, a stack of problem sets, a laptop, flowers
    for (let k = 0; k < 14; k++) { const a = -Math.PI / 2 + (k / 13 - 0.5) * 2.6, r = 2.9 + (k % 2) * 0.35, x = cx + Math.cos(a + Math.PI) * r * 0.9, z = cz - 3.6 - Math.sin(a + Math.PI) * r * 0.5 + 1.2;
      if (k % 3 === 0) { P.push(paint(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 8).translate(x, g0 + 0.68, z), '#f4f1ea')); P.push(paint(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 8).translate(x, g0 + 0.77, z), '#5a3a26')); }
      else if (k % 3 === 1) P.push(paint(new THREE.CylinderGeometry(0.04, 0.04, 0.15, 8).translate(x, g0 + 0.68, z), ['#2a6dd0', '#7bd13a', '#e21833'][k % 3]));
      else P.push(paint(new THREE.BoxGeometry(0.32, 0.06 + (k % 4) * 0.04, 0.24).rotateY(k).translate(x, g0 + 0.64, z), '#f6f3ea')); }
    P.push(paint(new THREE.BoxGeometry(0.5, 0.03, 0.35).translate(cx + 1.4, g0 + 0.62, cz - 2.2), '#3a3d42'), paint(new THREE.BoxGeometry(0.5, 0.32, 0.03).rotateX(-0.3).translate(cx + 1.4, g0 + 0.78, cz - 2.37), '#3a3d42'));
    const rocks = new THREE.Mesh(mergeGeometries(P.map(g => g.index ? g.toNonIndexed() : g)), mat); rocks.castShadow = true; root.add(rocks);
    // the statue: a robed sage holding an open book, the other hand raised with a light above the palm, a halo
    const G = [];
    G.push(new THREE.CylinderGeometry(0.42, 0.75, 2.2, 16).translate(0, 1.1, 0));              // robe
    G.push(new THREE.SphereGeometry(0.34, 18, 14).translate(0, 2.55, 0));                       // head
    G.push(new THREE.CylinderGeometry(0.42, 0.4, 0.3, 16).translate(0, 2.2, 0));                // shoulders
    G.push(new THREE.CylinderGeometry(0.1, 0.12, 0.9, 10).rotateZ(0.5).translate(-0.6, 1.95, 0.15), new THREE.BoxGeometry(0.75, 0.06, 0.5).rotateX(-0.6).translate(-0.62, 1.55, 0.3));   // the book arm and the open book
    G.push(new THREE.CylinderGeometry(0.1, 0.12, 1.0, 10).rotateZ(-2.6).translate(0.55, 2.55, 0.05), new THREE.SphereGeometry(0.11, 10, 8).translate(0.78, 3.0, 0.05));                   // raised arm and hand
    G.push(new THREE.TorusGeometry(0.55, 0.04, 8, 32).translate(0, 2.7, -0.25));               // halo
    const statue = new THREE.Mesh(mergeGeometries(G), goldMat); statue.position.set(cx, g0 + 1.9, cz - 3.6); statue.rotation.y = 0; root.add(statue);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 2), new THREE.MeshBasicMaterial({ color: '#fff3c4' })); orb.position.set(cx + 0.78, g0 + 1.9 + 3.35, cz - 3.6 + 0.05); root.add(orb);
    const orbGlow = glow(orb.position.x, orb.position.y, orb.position.z, 2.4, 1);
    // torches round the wall and candles on the dais
    const flames = [];
    for (let k = 0; k < 7; k++) { const a = ent + 0.9 + k / 6 * (Math.PI * 2 - 1.8), x = cx + Math.cos(a) * (R - 0.9), z = cz + Math.sin(a) * (R - 0.9), y = g0 + 2.2;
      const st = new THREE.Mesh(paint(new THREE.CylinderGeometry(0.05, 0.06, 0.9, 6).translate(x, y - 0.45, z), '#4a3322'), mat); root.add(st);
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.38, 8), new THREE.MeshBasicMaterial({ color: '#ffb347' })); f.position.set(x, y + 0.15, z); root.add(f);
      flames.push([f, glow(x, y + 0.2, z, 3.2, 0.9), k]); }
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, x = cx + Math.cos(a) * 1.9, z = cz - 3.6 + Math.sin(a) * 1.9;
      root.add(new THREE.Mesh(paint(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6).translate(x, g0 + 0.71, z), '#f2ead8'), mat));
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 6), new THREE.MeshBasicMaterial({ color: '#ffd27a' })); f.position.set(x, g0 + 0.87, z); root.add(f); flames.push([f, glow(x, g0 + 0.9, z, 0.9, 0.8), k + 7]); }
    // worshippers, kneeling (sitting low) and bowing toward the statue
    const fans = [];
    for (let k = 0; k < 6; k++) { const row = k < 3 ? 0 : 1, x = cx + (k % 3 - 1) * 1.5 + row * 0.7, z = cz + 0.2 + row * 1.6, a = person(k + 2);
      a.root.position.set(x, g0 - 0.15, z); a.root.rotation.y = Math.atan2(x - cx, z - (cz - 3.6)); a.set('sit', 0, 0, 0); root.add(a.root); fans.push([a, k]); }
    // walls you can't walk through (all but the entrance)
    for (let k = 0; k < 34; k++) { const a = ent + 0.5 + k / 33 * (Math.PI * 2 - 1.0); player.extraSolids.push({ x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R, r: 0.9 }); }
    player.extraSolids.push({ x: cx, z: cz - 3.6, r: 2.3 });
    animated.push((t, dt, near) => {
      if (!near) return;
      goldMat.uniforms.uT.value = t;
      for (const [f, gl, k] of flames) { const s = 0.85 + Math.sin(t * 13 + k * 1.7) * 0.12 + Math.sin(t * 7.3 + k) * 0.08; f.scale.set(s, s * (1 + Math.sin(t * 9 + k) * 0.15), s); gl.material.opacity = 0.65 + Math.sin(t * 11 + k * 2) * 0.15; }
      orb.position.y = g0 + 1.9 + 3.35 + Math.sin(t * 1.6) * 0.08; orbGlow.position.y = orb.position.y; orbGlow.scale.setScalar(2.2 + Math.sin(t * 2.3) * 0.3);
      for (const [a, k] of fans) { const bow = Math.max(0, Math.sin(t * 1.3 + k * 0.9)); a.fig.rotation.x = -bow * 0.6; a.arms.forEach((m, i) => { m.rotation.x = -1.2 - bow * 1.4; m.rotation.z = (i ? 0.25 : -0.25); }); }
      // from inside, drop the outer skin so the camera always sees in
      outer.visible = Math.hypot(player.pos.x - cx, player.pos.z - cz) > R - 0.5;
    });
    add({ id: 'shrine', icon: '🕯️', name: 'The Claude Shrine', text: 'A hidden cave where tired students bring their offerings to the patron of all-nighters.', hint: 'Somewhere in the woods north-east of campus, a cave glows.', at: [cx, cz - 1], r: 6.5 });
  }

  // ================================================================== 2. the CS Job Market
  {
    const [x0, z0] = EGG_SPOTS.cs, g0 = heightAt(x0, z0), crew = [], tears = [];
    const lines = ['0 offers 😭', '1,247 applications…', 'LeetCode lied to me', 'they said learn to code', '"we went with another candidate"'];
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2, x = x0 + Math.cos(a) * 1.7, z = z0 + Math.sin(a) * 1.7, p = person(k + 10, { hoodie: k % 2 ? '#3a3a3a' : '#e21833' });
      p.root.position.set(x, heightAt(x, z), z); p.root.rotation.y = Math.atan2(x - x0, z - z0); p.set('sit', 0, 0, 0); root.add(p.root);
      const lap = new THREE.Mesh(paint(mergeGeometries([new THREE.BoxGeometry(0.42, 0.02, 0.3).translate(0, 0, -0.1), new THREE.BoxGeometry(0.42, 0.28, 0.02).rotateX(0.35).translate(0, 0.13, -0.27)]), '#c9ccd1'), mat);
      lap.position.set(0, 0.42, -0.45); p.root.add(lap);
      crew.push([p, k]);
      for (let j = 0; j < 4; j++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4).scale(0.8, 1.3, 0.8), new THREE.MeshBasicMaterial({ color: '#8fd3ff', transparent: true, opacity: 0.85 })); root.add(d); tears.push({ d, p, k, j, t: Math.random() }); }
    }
    let bubbleT = 0, bi = 0;
    animated.push((t, dt, near) => {
      if (!near) return;
      for (const [p, k] of crew) { const sob = Math.sin(t * 14 + k * 2) * 0.04 * (0.6 + 0.4 * Math.sin(t * 0.9 + k)); p.fig.position.y = -0.3 + Math.abs(sob); p.fig.rotation.x = -0.25 + sob; p.arms.forEach((m, i) => { m.rotation.x = -2.0 - Math.sin(t * 10 + k + i) * 0.12; m.rotation.z = i ? -0.55 : 0.55; }); }
      for (const e of tears) { e.t += dt * 0.9; if (e.t > 1) e.t = 0; const hp = e.p.root.position, ya = e.p.root.rotation.y, side = e.j % 2 ? 0.07 : -0.07;
        const fx = -Math.sin(ya) * 0.2, fz = -Math.cos(ya) * 0.2, sx = Math.cos(ya) * side, sz = -Math.sin(ya) * side;
        e.d.position.set(hp.x + fx + sx, hp.y + 1.3 - e.t * 0.9, hp.z + fz + sz); e.d.material.opacity = 0.9 * (1 - e.t); }
      bubbleT -= dt; if (bubbleT < 0 && Math.hypot(player.pos.x - x0, player.pos.z - z0) < 18) { bubbleT = 2.2; const [p] = crew[bi % 5]; emotes.show({ get head() { return [p.root.position.x, p.root.position.y + 1.6, p.root.position.z]; } }, 'emoji:' + ['😭', '💔', '📉', '😢', '🫠'][bi % 5]); game.toast?.(`💬 "${lines[bi % 5]}"`); bi++; }
    });
    add({ id: 'cs', icon: '💔', name: 'The CS Job Market', text: 'Five computer science majors behind Iribe, 1,247 applications deep. Give them a minute.', hint: 'Listen for sobbing near the computer science building.', at: [x0, z0], r: 9 });
  }

  // ================================================================== 3. Pogo Pete
  {
    const pete = person(21, { hoodie: '#ffd200', hat: 'cap' });
    const stick = new THREE.Mesh(paint(mergeGeometries([new THREE.CylinderGeometry(0.025, 0.025, 1.25, 6).translate(0, 0.62, -0.1), new THREE.BoxGeometry(0.5, 0.03, 0.08).translate(0, 0.38, -0.1), new THREE.BoxGeometry(0.45, 0.04, 0.05).translate(0, 1.2, -0.1), new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8).translate(0, 0.15, -0.1)]), '#c8102e'), mat);
    const spring = new THREE.Mesh(paint(new THREE.TorusGeometry(0.05, 0.012, 4, 10).rotateX(Math.PI / 2), '#cfd3d6'), mat); spring.position.set(0, 0.25, -0.1);
    const g = new THREE.Group(); g.add(pete.root, stick, spring); root.add(g);
    let a = 0;
    animated.push((t, dt) => {
      a += dt * 0.12; const x = Math.cos(a) * 108, z = 100 + Math.sin(a) * 15, bounce = Math.abs(Math.sin(t * 5.2)), y = heightAt(x, z);
      g.position.set(x, y + bounce * 0.85, z); g.rotation.y = Math.atan2(-Math.sin(a) * 108, Math.cos(a) * 15) + Math.PI;
      pete.root.position.y = 0.32; pete.set('walk', 0, t, dt); pete.legs.forEach(l => { l.rotation.x = -0.25; }); pete.arms.forEach((m, i) => { m.rotation.x = -0.95; m.rotation.z = i ? 0.3 : -0.3; });
      spring.scale.y = 0.6 + (1 - bounce) * 1.4; pete.fig.rotation.x = Math.sin(t * 5.2) * 0.06;
      egg('pogo').at = [x, z];
    });
    add({ id: 'pogo', icon: '🦘', name: 'Pogo Pete', text: 'He has been bouncing the length of McKeldin Mall since 2019. Nobody knows his major.', hint: 'Boing. Boing. Somewhere on the Mall.', at: [0, 100], r: 7 });
  }

  // ================================================================== 4. Scrappy's Rooftop Dance Party (an original mascot)
  {
    const X = rec(/Xfinity Center/i), sx = X ? (X.box[0] + X.box[2]) / 2 : 109, sz = X ? (X.box[1] + X.box[3]) / 2 : -945;
    const top = X ? (X.top ?? X.base + (X.h || 24)) : heightAt(sx, sz) + 24;
    const sc = new THREE.Group(); root.add(sc); sc.position.set(sx, top + 0.05, sz);
    // Scrappy: a big-headed squirrel suit: grey-brown fur, cream belly, a huge curled tail, a red jersey with gold trim
    const fur = '#8a6a55', cream = '#efe2c8';
    const body = new THREE.Mesh(paint(mergeGeometries([new THREE.CapsuleGeometry(0.42, 0.7, 4, 12).translate(0, 1.15, 0)]), '#c8102e'), mat);
    const trim = new THREE.Mesh(paint(new THREE.TorusGeometry(0.43, 0.04, 6, 20).rotateX(Math.PI / 2).translate(0, 1.55, 0), '#ffd200'), mat);
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: label('1', { w: 128, h: 128, bg: '#c8102e', fg: '#ffd200', font: 'bold 100px system-ui' }) })); num.position.set(0, 1.25, -0.43); num.rotation.y = Math.PI;
    const head = new THREE.Group(); head.position.set(0, 1.95, 0);
    head.add(new THREE.Mesh(paint(mergeGeometries([new THREE.SphereGeometry(0.5, 18, 14).scale(1, 0.92, 1), new THREE.SphereGeometry(0.22, 12, 8).scale(1.1, 0.8, 1).translate(0, -0.12, -0.38)]), fur), mat));
    head.add(new THREE.Mesh(paint(mergeGeometries([0, 1].map(i => new THREE.ConeGeometry(0.14, 0.32, 8).translate(i ? 0.28 : -0.28, 0.5, 0))), fur), mat));
    head.add(new THREE.Mesh(paint(mergeGeometries([-0.17, 0.17].map(x => new THREE.SphereGeometry(0.11, 10, 8).translate(x, 0.08, -0.42))), '#ffffff'), mat));
    head.add(new THREE.Mesh(paint(mergeGeometries([-0.17, 0.17].map(x => new THREE.SphereGeometry(0.06, 8, 6).translate(x, 0.08, -0.51))), '#1d1410'), mat));
    head.add(new THREE.Mesh(paint(mergeGeometries([new THREE.SphereGeometry(0.06, 8, 6).translate(0, -0.08, -0.6), new THREE.BoxGeometry(0.12, 0.1, 0.04).translate(0, -0.27, -0.52)]), '#3b2a20'), mat));
    head.add(new THREE.Mesh(paint(new THREE.BoxGeometry(0.1, 0.1, 0.03).translate(0, -0.27, -0.55), '#ffffff'), mat));   // buck teeth
    const tailG = []; for (let k = 0; k < 9; k++) { const a = k / 8 * Math.PI * 1.25; tailG.push(new THREE.SphereGeometry(0.28 + Math.sin(k / 8 * Math.PI) * 0.12, 10, 8).translate(0, 0.9 + Math.sin(a) * 0.9, 0.55 + (1 - Math.cos(a)) * 0.45)); }
    const tail = new THREE.Mesh(paint(mergeGeometries(tailG), fur), mat);
    const limb = (w, h, col) => new THREE.Mesh(paint(new THREE.CapsuleGeometry(w, h, 4, 8).translate(0, -h / 2 - w, 0), col), mat);
    const arms = [0, 1].map(i => { const m = limb(0.11, 0.55, fur); m.position.set(i ? 0.5 : -0.5, 1.55, 0); return m; });
    const legs = [0, 1].map(i => { const m = limb(0.13, 0.5, fur); m.position.set(i ? 0.2 : -0.2, 0.78, 0); return m; });
    const belly = new THREE.Mesh(paint(new THREE.SphereGeometry(0.28, 10, 8).scale(1, 1.2, 0.5).translate(0, 0.95, -0.36), cream), mat);
    const scrappy = new THREE.Group(); scrappy.add(body, trim, num, head, tail, belly, ...arms, ...legs); sc.add(scrappy);
    scrappy.scale.setScalar(1.25);
    // a boombox
    sc.add(new THREE.Mesh(paint(mergeGeometries([new THREE.BoxGeometry(0.8, 0.45, 0.3).translate(2, 0.23, 0), new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12).rotateX(Math.PI / 2).translate(1.8, 0.23, -0.16), new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12).rotateX(Math.PI / 2).translate(2.2, 0.23, -0.16)]), '#2a2a2e'), mat));
    const notes = []; for (let k = 0; k < 4; k++) { const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(['♪', '♫', '♪', '♬'][k], { w: 64, h: 64, bg: 'rgba(0,0,0,0)', fg: '#ffd200', font: 'bold 54px system-ui' }), transparent: true })); n.scale.setScalar(0.45); sc.add(n); notes.push(n); }
    const DANCES = ['floss', 'spin', 'jumps', 'robot'];
    animated.push((t, dt, near) => {
      if (!near) return;
      const d = DANCES[Math.floor(t / 6) % 4], b = t * 6;
      scrappy.rotation.set(0, 0, 0); scrappy.position.set(0, 0, 0); head.rotation.set(0, 0, 0);
      if (d === 'floss') { const s = Math.sin(b); arms[0].rotation.set(0, 0, 0.6 + s * 0.6); arms[1].rotation.set(0, 0, -0.6 + s * 0.6); scrappy.rotation.z = -s * 0.12; legs.forEach((l, i) => l.rotation.set(0, 0, i ? 0.08 : -0.08)); }
      if (d === 'spin') { scrappy.rotation.y = t * 7; arms.forEach((a, i) => a.rotation.set(0, 0, i ? -1.4 : 1.4)); legs.forEach(l => l.rotation.set(0, 0, 0)); head.rotation.z = Math.sin(b) * 0.15; }
      if (d === 'jumps') { scrappy.position.y = Math.abs(Math.sin(b * 0.8)) * 0.7; arms.forEach((a, i) => a.rotation.set(-2.8 + Math.sin(b * 1.6) * 0.3, 0, i ? -0.3 : 0.3)); legs.forEach((l, i) => l.rotation.set(Math.sin(b * 0.8) * 0.3 * (i ? 1 : -1), 0, 0)); }
      if (d === 'robot') { const st = Math.floor(b * 0.5) % 4; arms[0].rotation.set([-1.57, 0, -1.57, 0][st], 0, [0, 1.4, 0, 0.3][st]); arms[1].rotation.set([0, -1.57, 0, -1.57][st], 0, [-0.3, 0, -1.4, 0][st]); head.rotation.y = [0.5, -0.5, 0.5, -0.5][st]; scrappy.rotation.y = [0, 0.3, 0, -0.3][st]; }
      tail.rotation.z = Math.sin(t * 4) * 0.15;
      notes.forEach((n, k) => { const ph = (t * 0.5 + k / 4) % 1; n.position.set(2 + Math.sin(ph * 6 + k) * 0.4, 0.6 + ph * 2.2, 0); n.material.opacity = 1 - ph; });
    });
    add({ id: 'scrappy', icon: '🐿️', name: "Scrappy's Rooftop Dance Party", text: 'Scrappy the squirrel dances alone on the Xfinity Center roof, every day, for nobody. Until now.', hint: 'Something is dancing on top of a very big roof. You will need wings.', at: [sx, sz], r: 16, y: top });
  }

  // ================================================================== 5. the Rossborough Ghost (night only)
  {
    const [gx, gz] = EGG_SPOTS.ghost, g0 = heightAt(gx, gz);
    const ghost = new THREE.Group();
    const sheet = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.0, 6, 14), new THREE.MeshBasicMaterial({ color: '#e9f2ff', transparent: true, opacity: 0.55, depthWrite: false }));
    const hem = []; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; const c = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 6).rotateX(Math.PI), sheet.material); c.position.set(Math.cos(a) * 0.36, -0.75, Math.sin(a) * 0.36); ghost.add(c); hem.push(c); }
    const eyes = new THREE.Mesh(mergeGeometries([-0.13, 0.13].map(x => new THREE.SphereGeometry(0.07, 8, 6).scale(0.8, 1.3, 0.4).translate(x, 0.35, -0.4))), new THREE.MeshBasicMaterial({ color: '#1a1a2a' }));
    ghost.add(sheet, eyes); const halo = glow(0, 0, 0, 3.5, 0.5); root.remove(halo); ghost.add(halo); ghost.position.set(gx, g0 + 1.4, gz); root.add(ghost);
    animated.push((t) => {
      const night = (day.clock.night ?? 0) > 0.5; ghost.visible = night; egg('ghost').active = night; if (!night) return;
      ghost.position.set(gx + Math.sin(t * 0.3) * 6, g0 + 1.5 + Math.sin(t * 1.4) * 0.25, gz + Math.cos(t * 0.23) * 4); ghost.rotation.y = t * 0.3;
      sheet.material.opacity = 0.4 + Math.sin(t * 2.1) * 0.15; hem.forEach((c, k) => { c.rotation.z = Math.sin(t * 3 + k) * 0.25; });
      egg('ghost').at = [ghost.position.x, ghost.position.z];
    });
    add({ id: 'ghost', icon: '👻', name: 'The Rossborough Ghost', text: 'Campus legend says a lady in white walks the Rossborough Inn after dark. Turns out it is true.', hint: 'Only after dark, near the oldest building on campus.', at: [gx, gz], r: 9, night: true });
  }

  // ================================================================== 6. Finals Week (inside McKeldin)
  {
    const R = interiors.rooms.mck;
    if (R) {
      const x = R.O[0] - 7, z = R.O[1] + 4, p = person(30, { hoodie: '#6a8f5a' });
      p.root.position.set(x, 0, z - 1.05); p.root.rotation.y = Math.PI; p.set('sit', 0, 0, 0); R.group.add(p.root);
      const zz = new THREE.Sprite(new THREE.SpriteMaterial({ map: label('z Z z', { w: 256, h: 96, bg: 'rgba(0,0,0,0)', fg: '#3b2a20', font: 'italic bold 64px Georgia' }), transparent: true })); zz.scale.set(0.9, 0.34, 1); R.group.add(zz);
      animated.push((t) => { p.fig.rotation.x = -0.95 + Math.sin(t * 1.2) * 0.03; p.arms.forEach((m, i) => { m.rotation.x = -1.4; m.rotation.z = i ? 0.6 : -0.6; }); zz.position.set(x + Math.sin(t) * 0.1, 1.55 + ((t * 0.3) % 1) * 0.6, z - 0.6); zz.material.opacity = 1 - ((t * 0.3) % 1); });
      add({ id: 'finals', icon: '😴', name: 'Finals Week', text: 'Day four in McKeldin. They said they would "just rest their eyes for a second" at 3 a.m.', hint: 'Somebody in the library has stopped studying.', at: [x, z], r: 4, room: 'mck' });
    }
  }

  // ================================================================== 7. the Squirrel Summit
  {
    const [x0, z0] = EGG_SPOTS.summit, g0 = heightAt(x0, z0), sq = [];
    const squirrel = () => { const g = []; g.push(paint(new THREE.SphereGeometry(0.12, 10, 8).scale(1, 1.25, 1).translate(0, 0.14, 0), '#7a5d48'), paint(new THREE.SphereGeometry(0.08, 10, 8).translate(0, 0.32, -0.04), '#7a5d48'), paint(new THREE.SphereGeometry(0.05, 6, 5).scale(1, 1, 0.6).translate(0, 0.14, -0.1), '#e6d6b8'));
      for (const x of [-0.045, 0.045]) g.push(paint(new THREE.ConeGeometry(0.02, 0.06, 5).translate(x, 0.41, -0.03), '#7a5d48'), paint(new THREE.SphereGeometry(0.012, 5, 4).translate(x, 0.34, -0.11), '#111'));
      for (let k = 0; k < 6; k++) { const a = k / 5 * Math.PI * 1.1; g.push(paint(new THREE.SphereGeometry(0.06 + Math.sin(k / 5 * Math.PI) * 0.03, 8, 6).translate(0, 0.1 + Math.sin(a) * 0.3, 0.12 + (1 - Math.cos(a)) * 0.13), '#8a6a52')); }
      return new THREE.Mesh(mergeGeometries(g), mat); };
    const stump = new THREE.Mesh(paint(mergeGeometries([new THREE.CylinderGeometry(0.32, 0.38, 0.4, 12).translate(0, 0.2, 0), new THREE.CylinderGeometry(0.3, 0.3, 0.02, 12).translate(0, 0.41, 0)]), '#6b4f36'), mat); stump.position.set(x0, g0, z0); root.add(stump);
    const acorn = new THREE.Mesh(paint(mergeGeometries([new THREE.SphereGeometry(0.06, 8, 6).scale(1, 1.25, 1).translate(0, 0.48, 0), new THREE.SphereGeometry(0.065, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.52, 0)]), '#a8741a'), mat); acorn.position.set(x0, g0, z0); root.add(acorn);
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, m = squirrel(), x = x0 + Math.cos(a) * 1.2, z = z0 + Math.sin(a) * 1.2; m.position.set(x, heightAt(x, z), z); m.rotation.y = Math.atan2(x - x0, z - z0); root.add(m); sq.push([m, k]); }
    const gavel = new THREE.Mesh(paint(new THREE.BoxGeometry(0.03, 0.12, 0.03), '#5a3a26'), mat); root.add(gavel);
    animated.push((t, dt, near) => { if (!near) return; for (const [m, k] of sq) { m.position.y = heightAt(m.position.x, m.position.z) + Math.max(0, Math.sin(t * 6 + k * 1.3)) * 0.06 * (k % 3 === Math.floor(t) % 3 ? 2 : 0.3); m.rotation.x = Math.sin(t * 2 + k) * 0.08; } acorn.rotation.y = t * 0.5; });
    add({ id: 'summit', icon: '🐿️', name: 'The Squirrel Summit', text: 'Twelve campus squirrels in council around one acorn. The motion on the floor: more acorns. It passes unanimously.', hint: 'The squirrels are meeting somewhere behind a columned building on the Mall.', at: [x0, z0], r: 6 });
  }

  // ------------------------------------------------------------------ discovery, the journal page
  function egg(id) { return EGGS.find(e => e.id === id); }
  function found(e) {
    S.found[e.id] = Date.now(); S.eggs = (S.eggs || 0) + 1; game.save();
    const n = Object.keys(S.found).length;
    game.celebrate?.({ icon: e.icon, kicker: `Easter egg found · ${n} of ${EGGS.length}`, title: e.name, text: e.text, kind: 'found', sound: 'found', confettiN: 110, ms: 6200 });
    setTimeout(() => game.gain(50, `Easter egg: ${e.name}`), 900);
    if (n === EGGS.length) setTimeout(() => { game.celebrate?.({ icon: '🏆', kicker: 'Every easter egg', title: 'Campus Legend', text: 'You found them all. Nothing on this campus is hidden from you now.', kind: 'level', sound: 'level', confettiN: 260, ms: 7000 }); game.gain(250, 'Found every easter egg'); }, 7200);
    render();
  }
  function render() {
    const list = $('found-list'); if (!list) return;
    $('found-count').textContent = `${Object.keys(S.found).length} of ${EGGS.length} found`;
    list.innerHTML = EGGS.map(e => S.found[e.id] ? `<div class="got"><b>${e.icon} ${e.name}</b>${e.text}</div>` : `<div><b>❓ ???</b>${e.hint}</div>`).join('');
  }
  new MutationObserver(() => { if ($('journal')?.classList.contains('open')) render(); }).observe($('journal'), { attributes: true, attributeFilter: ['class'] });
  // ------------------------------------------------------------------ per frame
  let checkT = 0;
  function update(dt, t) {
    const p = player.pos;
    for (const f of animated) { f(t, dt, true); }
    checkT -= dt; if (checkT > 0) return; checkT = 0.25;
    for (const e of EGGS) {
      if (S.found[e.id]) continue;
      if (e.night && !e.active) continue;
      if (e.room && interiors.inside?.id !== e.room) continue;
      if (!e.room && interiors.inside) continue;
      const d = Math.hypot(p.x - e.at[0], p.z - e.at[1]); if (d > e.r) continue;
      if (e.y != null && p.y < e.y - 4) continue;     // the roof party: be up there
      found(e);
    }
  }
  render();
  return { update, eggs: EGGS, found: () => S.found, egg };
}
