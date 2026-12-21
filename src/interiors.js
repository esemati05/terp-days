// interiors.js: walk inside McKeldin Library, Stamp Student Union and an Edward St. John lecture hall.
// Each interior is its own room, built far east of campus (x 4000+), so the exterior models stay untouched. You walk up
// to the building's front door (a glowing mat marks it), press E, and the screen fades into the room.
// The room shells face inward, so when the camera swings outside a wall you see through it (a dollhouse cutaway).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, solidMaterial } from './look.js';

const $ = id => document.getElementById(id);
const rnd = (() => { let s = 1234567; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const pick = a => a[Math.floor(rnd() * a.length)];

// an inward-facing box: floor, ceiling and four walls (each wall its own colour)
function shell(w, h, d, { floor, ceil, wall, wall2 = wall }) {
  const P = [];
  const plane = (pw, ph, col, rx, ry, x, y, z) => P.push(paint(new THREE.PlaneGeometry(pw, ph).rotateX(rx).rotateY(ry).translate(x, y, z), col));
  plane(w, d, floor, -Math.PI / 2, 0, 0, 0, 0);
  plane(w, d, ceil, Math.PI / 2, 0, 0, h, 0);
  plane(w, h, wall, 0, 0, 0, h / 2, -d / 2);              // north wall, facing south (into the room)
  plane(w, h, wall, 0, Math.PI, 0, h / 2, d / 2);
  plane(d, h, wall2, 0, Math.PI / 2, -w / 2, h / 2, 0);
  plane(d, h, wall2, 0, -Math.PI / 2, w / 2, h / 2, 0);
  return P;
}
function label(text, { w = 512, h = 128, bg = '#e21833', fg = '#fff', font = 'bold 64px system-ui', sub } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, sub ? h * 0.4 : h / 2);
  if (sub) { g.font = `${Math.round(h * 0.2)}px system-ui`; g.globalAlpha = 0.85; g.fillText(sub, w / 2, h * 0.75); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const sign = (tex, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); m.layers.set(1); return m; };

export function createInteriors({ scene, player, game, records, heightAt, food, avatar, mobile }) {
  const mat = solidMaterial(), root = new THREE.Group(); root.visible = false; scene.add(root);
  const rooms = {};
  const boxes = [];                    // solid furniture rectangles [x0, z0, x1, z1] (world coords)
  const seats = [];                    // {x, y, z, yaw, room, kind}
  // ------------------------------------------------------------------ helpers shared by all rooms
  function room(id, name, O, w, d, h, colors, floorFn) {
    const r = { id, name, O, w, d, h, floorFn, P: [], S: [], group: new THREE.Group(), people: [], counters: [] };
    r.P.push(...shell(w, h, d, colors).map(g => g.translate(O[0], 0, O[1])));
    r.S.push(...r.P.splice(0)); // shell parts drawn but casting no shadow
    root.add(r.group); rooms[id] = r; return r;
  }
  const B = (r, w, h, d, x, y, z, col, solid = false, ry = 0) => {
    r.P.push(paint(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(r.O[0] + x, y + h / 2, r.O[1] + z), col));
    if (solid) { const hw = ry ? d / 2 : w / 2, hd = ry ? w / 2 : d / 2; boxes.push([r.O[0] + x - hw, r.O[1] + z - hd, r.O[0] + x + hw, r.O[1] + z + hd, r.id]); }
  };
  const chair = (r, x, z, yaw, y = 0, col = '#3b4a5c') => {
    const g = []; g.push(paint(new THREE.BoxGeometry(0.46, 0.06, 0.46).translate(0, 0.45, 0), col), paint(new THREE.BoxGeometry(0.46, 0.5, 0.06).translate(0, 0.72, 0.22), col));
    for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) g.push(paint(new THREE.BoxGeometry(0.04, 0.45, 0.04).translate(a, 0.225, b), '#2a2a2a'));
    const m = mergeGeometries(g).rotateY(yaw + Math.PI).translate(r.O[0] + x, y, r.O[1] + z); r.P.push(m);
    seats.push({ x: r.O[0] + x, y: y + 0.45, z: r.O[1] + z, yaw: yaw + Math.PI, room: r.id });
  };
  const person = (r, x, z, yaw, mode = 'sit', y = 0) => {
    if (!avatar) return;
    const look = { hoodie: pick(['#e21833', '#ffd200', '#222', '#f4f4f4', '#2f5d8a', '#6a8f5a', '#8a5a9a']), skin: pick(['#f1c9a5', '#d9a77c', '#a8754e', '#6e4a30', '#ffdfc4']), hair: pick(['#1d140e', '#3a2618', '#6b4a2a', '#c9a15a', '#111']), pants: pick(['#2b3446', '#3e3e3e', '#6d6152', '#1b1b1b']) };
    const a = avatar(look); a.root.position.set(r.O[0] + x, y, r.O[1] + z); a.root.rotation.y = yaw; a.set(mode, 0, 0, 0);
    r.group.add(a.root); r.people.push({ a, mode, x, z, yaw, t: rnd() * 10, base: y });
  };
  // ================================================================== McKeldin Library, first floor
  {
    const r = room('mck', 'McKeldin Library', [4000, 0], 44, 30, 6.5, { floor: '#5b6f86', ceil: '#efece4', wall: '#e9e2d2', wall2: '#ddd4c0' });
    const L = -22, Rr = 22, N = -15, S = 15;
    // carpet runner from the door, wood floor band, columns
    B(r, 4, 0.02, 30, 0, 0, 0, '#8a2f2a');
    for (const x of [-11, 11]) for (const z of [-7, 7]) B(r, 0.9, 6.5, 0.9, x, 0, z, '#f0ebe0', true);
    // Footnotes Café along the east wall (near the door)
    B(r, 7, 1.05, 1.0, 16, 0, 10.5, '#6b4a33', true); B(r, 7.2, 0.06, 1.2, 16, 1.05, 10.5, '#2b2b2b');
    B(r, 7, 2.2, 0.4, 16, 0, 14.6, '#3a2a20'); for (let i = 0; i < 6; i++) B(r, 0.5, 0.35, 0.35, 13.4 + i, 1.3, 14.3, pick(['#c8b28a', '#9a6b45', '#e8e0d0']));
    B(r, 0.5, 0.5, 0.4, 13.6, 1.1, 10.5, '#bdbdbd'); B(r, 0.35, 0.6, 0.35, 18.4, 1.1, 10.5, '#222');            // register, espresso machine
    const cafe = sign(label('Footnotes Café', { bg: '#3a2a20', fg: '#f3d9a4', font: 'italic bold 60px Georgia' }), 4.4, 1.1); cafe.position.set(r.O[0] + 16, 3.6, r.O[1] + 14.9); cafe.rotation.y = Math.PI; r.group.add(cafe);
    for (const [x, z] of [[12, 5], [16, 5], [20, 5]]) { B(r, 1.0, 0.75, 1.0, x, 0, z, '#d8cbb3', true); chair(r, x, z - 0.9, 0); chair(r, x, z + 0.9, Math.PI); }
    // bookstacks: the classic McKeldin rows, north half
    const spine = ['#7a1f1f', '#1f3d6b', '#2f5a37', '#6b4a1f', '#3d2b55', '#8a6a2a', '#202020', '#a33a2a', '#2c4f5a', '#c8b89a'];
    for (let row = 0; row < 7; row++) {
      const x = -18 + row * 3.6; B(r, 0.7, 2.3, 9, x, 0, -9, '#7c6a55', true);
      for (const side of [-1, 1]) for (let lvl = 0; lvl < 5; lvl++) {
        let z = -13.3; while (z < -4.7) { const t = 0.05 + rnd() * 0.06, hh = 0.26 + rnd() * 0.12; B(r, 0.22, hh, t, x + side * 0.24, 0.08 + lvl * 0.44, z, pick(spine)); z += t + 0.005; }
      }
      const tag = sign(label(['A–D', 'E–H', 'J–K', 'L–N', 'P–PN', 'Q–QA', 'R–Z'][row], { w: 256, h: 96, bg: '#203040', font: 'bold 52px system-ui' }), 0.8, 0.3);
      tag.position.set(r.O[0] + x, 2.55, r.O[1] - 4.45); r.group.add(tag);
    }
    // study tables with green lamps, south-west, with students
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const x = -17 + i * 5, z = 4 + j * 6;
      B(r, 3.2, 0.76, 1.4, x, 0, z, '#9b7a52', true);
      for (const lx of [-0.9, 0.9]) { B(r, 0.06, 0.4, 0.06, x + lx, 0.76, z, '#b08a3a'); B(r, 0.4, 0.14, 0.22, x + lx, 1.12, z, '#2f6a45'); }
      for (const cx of [-0.8, 0.8]) { chair(r, x + cx, z - 1.05, 0); chair(r, x + cx, z + 1.05, Math.PI); }
      if (rnd() < 0.75) person(r, x - 0.8, z - 1.05, Math.PI); if (rnd() < 0.5) person(r, x + 0.8, z + 1.05, 0);
      B(r, 0.3, 0.03, 0.22, x - 0.6, 0.76, z - 0.3, '#fff'); B(r, 0.36, 0.02, 0.25, x + 0.5, 0.76, z + 0.25, '#333'); // notes, a laptop
    }
    // circulation desk by the door and a staircase to nowhere-yet
    B(r, 5, 1.1, 1.2, -6, 0, 12, '#6b4a33', true); B(r, 5.2, 0.05, 1.4, -6, 1.1, 12, '#efe9dc');
    const desk = sign(label('Circulation', { w: 384, h: 96, bg: '#1d2a38', font: 'bold 50px system-ui' }), 1.8, 0.45); desk.position.set(r.O[0] - 6, 1.6, r.O[1] + 12.62); r.group.add(desk);
    for (let k = 0; k < 10; k++) B(r, 3, 0.3 * (k + 1), 0.45, -19, 0, 12.6 - k * 0.45, '#c9c1b2');
    const big = sign(label('McKELDIN LIBRARY', { w: 1024, h: 160, bg: '#e21833', font: 'bold 90px Georgia', sub: 'University of Maryland Libraries' }), 7, 1.1);
    big.position.set(r.O[0], 4.6, r.O[1] - 14.9); r.group.add(big);
    r.spawn = [0, 12.5, Math.PI]; r.exit = [0, 14.3];
    r.cafe = [16, 9.6];
  }
  // ================================================================== Stamp Student Union, food court
  {
    const r = room('stamp', 'Stamp Student Union', [4200, 0], 52, 36, 8, { floor: '#cbbfa8', ceil: '#f4f1ea', wall: '#e8dcc6', wall2: '#d9ccb4' });
    for (let i = -24; i <= 24; i += 4) B(r, 0.05, 0.005, 36, i, 0, 0, '#b8ab92');                         // tile lines
    // food court counters along the north wall: each with a sign and a coloured front
    const stalls = [['CHICKEN', '#c8102e', '#fff'], ['WOK', '#b3261e', '#ffd200'], ['TACOS', '#5b2a86', '#fff'], ['SUSHI', '#1f3d2b', '#f4f4f4'], ['COFFEE', '#00704a', '#fff'], ['SUBS', '#0b6b3a', '#ffd200']];
    stalls.forEach(([n, bg, fg], i) => {
      const x = -21.5 + i * 8.6; B(r, 7, 1.1, 1.2, x, 0, -14.6, bg, true); B(r, 7.2, 0.06, 1.4, x, 1.1, -14.6, '#dedede');
      B(r, 7.6, 3.2, 0.3, x, 0, -17.8, '#3b3b3b'); B(r, 5, 1.0, 0.5, x, 1.5, -17.4, '#f4c06a');          // back wall, a heat lamp row
      const s = sign(label(n, { w: 512, h: 128, bg, fg, font: 'bold 72px system-ui' }), 5, 1.25); s.position.set(r.O[0] + x, 4.4, r.O[1] - 17.6); r.group.add(s);
      person(r, x + 1.5, -16.2, 0, 'walk'); // staff behind the counter
    });
    // a big banner and hanging Maryland flags
    const ban = sign(label('ADELE H. STAMP STUDENT UNION', { w: 1024, h: 140, bg: '#222', fg: '#ffd200', font: 'bold 64px system-ui', sub: 'Center for Campus Life' }), 12, 1.6);
    ban.position.set(r.O[0], 6.4, r.O[1] + 17.9); ban.rotation.y = Math.PI; r.group.add(ban);
    for (let i = 0; i < 8; i++) { const x = -21 + i * 6; B(r, 1.4, 2.2, 0.04, x, 5.3, 0, i % 2 ? '#e21833' : '#ffd200'); B(r, 0.02, 0.6, 0.02, x, 7.4, 0, '#555'); }
    // seating: round tables with four chairs, and plenty of people
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      const x = -20 + i * 8, z = -7 + j * 5.5;
      B(r, 1.3, 0.74, 1.3, x, 0, z, '#f4f1ea', true);
      chair(r, x, z - 1.0, 0, 0, '#c8102e'); chair(r, x, z + 1.0, Math.PI, 0, '#c8102e'); chair(r, x - 1.0, z, Math.PI / 2, 0, '#c8102e'); chair(r, x + 1.0, z, -Math.PI / 2, 0, '#c8102e');
      if (rnd() < 0.7) person(r, x, z - 1.0, Math.PI); if (rnd() < 0.55) person(r, x + 1.0, z, Math.PI / 2); if (rnd() < 0.4) person(r, x - 1.0, z, -Math.PI / 2);
      if (rnd() < 0.6) { B(r, 0.3, 0.05, 0.3, x - 0.25, 0.74, z - 0.2, '#e8e8e8'); B(r, 0.08, 0.16, 0.08, x + 0.3, 0.74, z + 0.1, pick(['#c8102e', '#ffd200', '#3a7bd5'])); }
    }
    // a line of people queueing at the chicken counter, the information desk, and a TerpZone arcade corner
    for (let k = 0; k < 6; k++) person(r, -21.5 + (k % 2) * 0.4, -12.4 + k * 0.9, Math.PI, 'walk');
    B(r, 4, 1.1, 1.6, 18, 0, 13, '#203040', true); const info = sign(label('Information', { w: 384, h: 96, bg: '#203040', font: 'bold 50px system-ui' }), 1.8, 0.45); info.position.set(r.O[0] + 18, 1.65, r.O[1] + 12.18); info.rotation.y = Math.PI; r.group.add(info);
    for (let k = 0; k < 4; k++) { B(r, 0.9, 1.8, 0.8, -23 + k * 1.2, 0, 15.8, '#151515', true); B(r, 0.7, 0.5, 0.05, -23 + k * 1.2, 1.1, 15.38, pick(['#2ad4ff', '#ff3ad4', '#ffd23a', '#3aff7a'])); }
    const tz = sign(label('TerpZone', { w: 384, h: 96, bg: '#151515', fg: '#2ad4ff', font: 'bold 56px system-ui' }), 2.2, 0.55); tz.position.set(r.O[0] - 21.2, 2.4, r.O[1] + 17.9); tz.rotation.y = Math.PI; r.group.add(tz);
    r.spawn = [0, 15.5, Math.PI]; r.exit = [0, 17.3];
    r.counters = stalls.map((_, i) => [-21.5 + i * 8.6, -13.5]);
  }
  // ================================================================== ESJ lecture hall (tiered)
  {
    const tierAt = z => (z < -6 ? 0 : Math.min(9, Math.floor((z + 6) / 1.3) + 1) * 0.38);   // the stage at the north end, rows climbing south
    const r = room('esj', 'ESJ 0202 Lecture Hall', [4400, 0], 30, 26, 8, { floor: '#4a4f58', ceil: '#e8e8e6', wall: '#d8d4cc', wall2: '#bfb7a8' }, (x, z) => tierAt(z));
    for (let k = 1; k <= 9; k++) { const z0 = -6 + (k - 1) * 1.3; B(r, 28, tierAt(z0 + 0.1), 1.3, 0, 0, z0 + 0.65, k % 2 ? '#6a2f2f' : '#5e2a2a'); }
    B(r, 28, 3.42, 1.6, 0, 0, 12.2, '#5e2a2a'); for (const x of [-14.6, 14.6]) B(r, 0.1, 1.0, 26, x, 0, 0, '#3a3a3a');                     // the top landing where you come in
    // rows of seats with fold-down desks
    for (let k = 1; k <= 9; k++) {
      const z = -6 + (k - 1) * 1.3 + 0.75, y = tierAt(z);
      for (let i = 0; i < 18; i++) {
        const x = -11.9 + i * 1.4; if (Math.abs(x) < 1.0) continue;                                     // the centre aisle
        chair(r, x, z, Math.PI, y, '#2a3340'); B(r, 0.5, 0.04, 0.3, x, y + 0.72, z - 0.45, '#c7b28c');
        if (rnd() < 0.45) person(r, x, z, 0, 'sit', y);
      }
    }
    // the stage: lectern, whiteboards and a huge projector screen
    B(r, 30, 0.5, 6, 0, 0, -10, '#7a6a55');
    B(r, 0.8, 1.15, 0.6, 3, 0.5, -9, '#5a4632', true);
    B(r, 18, 3.2, 0.1, 0, 1.4, -12.9, '#f2f2f2');
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const screenTex = new THREE.CanvasTexture(cv); screenTex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: screenTex })); screen.layers.set(1);
    screen.position.set(r.O[0], 4.6, r.O[1] - 12.8); r.group.add(screen);
    person(r, 3, -9.6, 0, 'walk', 0.5);                            // the professor
    r.screen = { cv, tex: screenTex };
    r.spawn = [0, 12.2, Math.PI]; r.exit = [0, 12.6];
  }
  // ================================================================== the dining halls (one shared layout, two looks)
  function diningHall(id, name, O, menu, look) {
    const r = room(id, name, O, 50, 34, look.h, { floor: look.floor, ceil: '#ecebe6', wall: look.wall, wall2: look.wall2 });
    // a long glass wall on the north side (a window band showing a bright outside)
    B(r, 48, look.h - 2.2, 0.05, 0, 1.0, -16.9, '#bcd3dc'); for (let x = -24; x <= 24; x += 2.4) B(r, 0.12, look.h - 2.2, 0.12, x, 1.0, -16.85, '#2b3035');
    // stations round the walls: counter, back wall, a coloured sign each
    const st = look.stations;
    st.forEach(([lab, bg], i) => {
      const left = i < st.length / 2, k = left ? i : i - Math.ceil(st.length / 2), n = Math.ceil(st.length / 2);
      const z = -11 + k * (26 / Math.max(1, n - 1)), x = left ? -22 : 22, ry = left ? Math.PI / 2 : -Math.PI / 2;
      B(r, 5.4, 1.05, 1.1, x + (left ? 1.4 : -1.4), 0, z, bg, true, Math.PI / 2); B(r, 5.6, 0.06, 1.3, x + (left ? 1.4 : -1.4), 1.05, z, '#e6e6e6', false, Math.PI / 2);
      B(r, 6, 3.0, 0.3, x - (left ? 2.6 : -2.6), 0, z, '#3a3a3a', false, Math.PI / 2);
      const sg = sign(label(lab, { w: 512, h: 128, bg, fg: '#fff', font: 'bold 64px system-ui' }), 3.8, 0.95); sg.position.set(r.O[0] + x - (left ? 2.4 : -2.4), 3.6, r.O[1] + z); sg.rotation.y = ry; r.group.add(sg);
      person(r, x - (left ? 1.4 : -1.4), z, left ? Math.PI / 2 : -Math.PI / 2, 'walk');
      r.counters.push([x + (left ? 2.4 : -2.4), z]);
    });
    // seating: long tables and round ones, students eating
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
      const x = -12 + i * 6, z = -10 + j * 6.5;
      if (j % 2 === 0) { B(r, 3.6, 0.74, 1.1, x, 0, z, look.table, true); for (const cx of [-1.1, 0, 1.1]) { chair(r, x + cx, z - 0.85, 0, 0, look.chair); chair(r, x + cx, z + 0.85, Math.PI, 0, look.chair); if (rnd() < 0.45) person(r, x + cx, z - 0.85, Math.PI); if (rnd() < 0.35) person(r, x + cx, z + 0.85, 0); } }
      else { B(r, 1.3, 0.74, 1.3, x, 0, z, look.table, true); chair(r, x, z - 1.0, 0, 0, look.chair); chair(r, x, z + 1.0, Math.PI, 0, look.chair); if (rnd() < 0.5) person(r, x, z - 1.0, Math.PI); }
      if (rnd() < 0.6) B(r, 0.32, 0.05, 0.32, x - 0.3, 0.74, z, '#f4f4f4');
    }
    // pendant lights, the dish return, a big name over the door
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { B(r, 0.02, look.h - 4.2, 0.02, -15 + i * 6, 4.2, -8 + j * 8, '#333'); B(r, 0.7, 0.45, 0.7, -15 + i * 6, 3.8, -8 + j * 8, look.lamp); }
    B(r, 6, 1.2, 0.8, 16, 0, 15.4, '#9aa0a6', true);
    const nm = sign(label(name.toUpperCase(), { w: 1024, h: 150, bg: look.bannerBg, fg: look.bannerFg, font: 'bold 70px system-ui', sub: 'Maryland Dining' }), 10, 1.5); nm.position.set(r.O[0], 5.2, r.O[1] + 16.9); nm.rotation.y = Math.PI; r.group.add(nm);
    r.spawn = [0, 14.8, Math.PI]; r.exit = [0, 16.6]; r.menu = menu;
    return r;
  }
  diningHall('yahen', 'Yahentamitsi Dining Hall', [4600, 0], 'Yahentamitsi Dining Hall', { h: 8, floor: '#b9b2a6', wall: '#d9d6cf', wall2: '#8f4634', table: '#c9a77a', chair: '#2f3a44', lamp: '#f2c79b', bannerBg: '#26313a', bannerFg: '#ffffff',
    stations: [['GRILL', '#c8102e'], ['PIZZA', '#d9601a'], ['HALAL', '#2e7d4f'], ['DELI', '#7a5230'], ['SALAD', '#5f9a35'], ['PASTA', '#b8860b'], ['WOK', '#a3241e'], ['VEGAN', '#3d8b6e'], ['BAKERY', '#8d5a3b'], ['DESSERT', '#c04f8e'], ['BREAKFAST', '#d4a017']] });
  diningHall('scd', 'South Campus Dining Hall', [4800, 0], 'South Campus Dining Hall', { h: 6.5, floor: '#a99a86', wall: '#efe7d6', wall2: '#e4d9c3', table: '#8f6a45', chair: '#7a2a2a', lamp: '#ffe2a8', bannerBg: '#e21833', bannerFg: '#ffd200',
    stations: [['GRILL', '#c8102e'], ['PIZZA', '#d9601a'], ['DELI', '#7a5230'], ['SALAD', '#5f9a35'], ['SOUP', '#9a6b2e'], ['DESSERT', '#c04f8e']] });
  // ------------------------------------------------------------------ build meshes
  for (const r of Object.values(rooms)) {
    const solid = new THREE.Mesh(mergeGeometries(r.P), mat); solid.castShadow = solid.receiveShadow = true; r.group.add(solid);
    const sh = new THREE.Mesh(mergeGeometries(r.S), mat); sh.layers.set(1); sh.receiveShadow = true; r.group.add(sh);
    r.P = r.S = null; r.group.visible = false;
  }
  // ------------------------------------------------------------------ slides for the lecture screen
  const SLIDES = [
    ['INST 327: Database Design', ['Today: normal forms', '1NF → 2NF → 3NF', 'Why your spreadsheet is not a database']],
    ['Primary keys', ['Unique and never null', 'Natural vs surrogate keys', 'UID: the number on your Terrapin card']],
    ['Joins', ['INNER: only matches', 'LEFT: keep everything on the left', 'Join students → enrollments → courses']],
    ['Pop quiz 🐢', ['What does ETL stand for?', 'Extract · Transform · Load', 'Bonus XP if you knew it']],
    ['Star schema', ['One fact table in the middle', 'Dimension tables around it', 'Great for analytics queries']],
    ['Reminder', ['Project milestone due Friday', 'Office hours: Tue 2–4, Hornbake', 'Go Terps! 🐢']],
  ];
  function drawSlide(i) {
    const s = rooms.esj.screen, g = s.cv.getContext('2d'), [title, lines] = SLIDES[i % SLIDES.length];
    g.fillStyle = '#fdfcf8'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#e21833'; g.fillRect(0, 0, 1024, 18); g.fillStyle = '#ffd200'; g.fillRect(0, 18, 1024, 6);
    g.fillStyle = '#1a1a1a'; g.font = 'bold 58px system-ui'; g.fillText(title, 56, 110);
    g.font = '40px system-ui'; lines.forEach((l, k) => { g.fillStyle = '#e21833'; g.fillText('•', 60, 210 + k * 80); g.fillStyle = '#333'; g.fillText(l, 100, 210 + k * 80); });
    g.fillStyle = '#999'; g.font = '24px system-ui'; g.fillText('UNIVERSITY OF MARYLAND · COLLEGE OF INFORMATION', 56, 480); g.fillText(`${(i % SLIDES.length) + 1} / ${SLIDES.length}`, 920, 480);
    s.tex.needsUpdate = true;
  }
  drawSlide(0);
  // ------------------------------------------------------------------ doors on the real buildings
  const byName = re => records.find(b => b.name && re.test(b.name));
  const nearestEdge = (rec, rx, rz) => {
    let best = null; for (const q of rec.rings) for (let i = 0; i < q.length; i++) { const [ax, az] = q[i], [bx, bz] = q[(i + 1) % q.length], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((rx - ax) * dx + (rz - az) * dz) / L2)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(rx - px, rz - pz); if (!best || d < best.d) best = { d, x: px, z: pz, nx: -dz, nz: dx }; }
    if (!best) return null; const L = Math.hypot(best.nx, best.nz) || 1; let nx = best.nx / L, nz = best.nz / L;
    if ((rx - best.x) * nx + (rz - best.z) * nz < 0) { nx = -nx; nz = -nz; } return { x: best.x + nx * 1.6, z: best.z + nz * 1.6, nx, nz };
  };
  const DOORS = [['mck', /McKeldin/i, [-150, 115]], ['stamp', /Stamp Student Union/i, [-150, -60]], ['esj', /Edward St\.? ?John/i, [25, -4]], ['yahen', /Yahentamitsi/i, [-135, -464]], ['scd', /South Campus Dining/i, [-103, 392]]];
  const doors = [];
  const matTex = label('ENTER', { w: 256, h: 96, bg: '#e21833', fg: '#ffd200', font: 'bold 60px system-ui' });
  for (const [id, re, ref] of DOORS) {
    const rec = byName(re); if (!rec) continue; const d = nearestEdge(rec, ...ref); if (!d) continue;
    d.y = heightAt(d.x, d.z); d.id = id; doors.push(d);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.9), new THREE.MeshBasicMaterial({ map: matTex, transparent: true, opacity: 0.92 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(d.nx, d.nz); m.position.set(d.x, d.y + 0.06, d.z); m.layers.set(1); scene.add(m); d.mat = m;
  }
  // ------------------------------------------------------------------ entering and leaving
  let inside = null, back = null, fade = $('fade');
  function fadeTo(fn, title, kicker) { fade.classList.add('on'); if (title) game.titleCard?.(title, kicker); setTimeout(() => { fn(); setTimeout(() => fade.classList.remove('on'), 60); }, 380); }
  function enter(id, door) {
    const r = rooms[id]; if (!r) return;
    fadeTo(() => {
      back = door; inside = r; root.visible = true; for (const x of Object.values(rooms)) x.group.visible = x === r;
      player.stand(); const [sx, sz, yaw] = r.spawn; player.go(r.O[0] + sx, r.O[1] + sz); player.state.camYaw = yaw + Math.PI;
      document.body.classList.add('indoors'); $('placechip').textContent = `📍 ${r.name}`; $('placechip').hidden = false;
      game.toast(`🚪 ${r.name}. ${id === 'mck' ? 'Footnotes Café is by the door; sit at a study table to study.' : id === 'stamp' || r.menu ? 'Walk up to any station to order, then grab a seat.' : 'Grab a seat: class is in session.'}`);
      const S = game.state; S.visited = S.visited || {}; if (!S.visited[id]) { S.visited[id] = 1; game.gain(10, `Explored ${r.name}`); game.save(); }
    }, r.name, 'Entering');
  }
  function leave() {
    const d = back; if (!inside || !d) return;
    fadeTo(() => {
      inside = null; root.visible = false; player.stand(); player.go(d.x + d.nx * 1.5, d.z + d.nz * 1.5); player.state.camYaw = Math.atan2(-d.nx, -d.nz) + Math.PI;
      document.body.classList.remove('indoors'); $('placechip').hidden = true; studying = 0;
    });
  }
  game.extra.push(p => {
    if (player.flying || player.driving || game.riding?.()) return null;
    if (!inside) {
      for (const d of doors) { const dd = Math.hypot(p.x - d.x, p.z - d.z); if (dd < 2.6) return { d: dd, kind: 'door', label: `Go inside ${rooms[d.id].name}`, run: () => enter(d.id, d) }; }
      return null;
    }
    const r = inside, lx = p.x - r.O[0], lz = p.z - r.O[1];
    const ex = Math.hypot(lx - r.exit[0], lz - r.exit[1]); if (ex < 2.2) return { d: ex, kind: 'door', label: 'Leave the building', run: leave };
    if (r.id === 'mck') { const dc = Math.hypot(lx - r.cafe[0], lz - r.cafe[1]); if (dc < 2.2) return { d: dc, kind: 'eat', label: 'Order at Footnotes Café', run: () => food.menu('Footnotes Café') }; }
    if (r.id === 'stamp') for (const [cx, cz] of r.counters) { const dc = Math.hypot(lx - cx, lz - cz); if (dc < 2.6) return { d: dc, kind: 'eat', label: 'Order at the Stamp food court', run: () => food.menu('Stamp food court') }; }
    if (r.menu) for (const [cx, cz] of r.counters) { const dc = Math.hypot(lx - cx, lz - cz); if (dc < 2.6) return { d: dc, kind: 'eat', label: `Order at ${r.name}`, run: () => food.menu(r.menu) }; }
    let best = null, bd = 1.3; for (const s of seats) { if (s.room !== r.id || s.taken) continue; const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < bd) { bd = d; best = s; } }
    if (best) return { d: bd, kind: 'bench', label: r.id === 'mck' ? 'Sit down and study' : r.id === 'esj' ? 'Take a seat for lecture' : 'Sit down', run: () => { player.sit(best); studying = 0; } };
    return null;
  });
  // seats already occupied by students are taken
  for (const r of Object.values(rooms)) for (const pp of r.people) if (pp.mode === 'sit') { let best = null, bd = 0.3; for (const s of seats) { const d = Math.hypot(s.x - (r.O[0] + pp.x), s.z - (r.O[1] + pp.z)); if (d < bd) { bd = d; best = s; } } if (best) best.taken = true; }
  // ------------------------------------------------------------------ per-frame: walls, the floor, studying, lectures
  let studying = 0, slideT = 0, slide = 0;
  const floorAt = (x, z) => {
    if (!inside) return null; const r = inside, lx = x - r.O[0], lz = z - r.O[1];
    if (Math.abs(lx) > r.w / 2 + 3 || Math.abs(lz) > r.d / 2 + 3) return null;
    if (r.id === 'esj' && lz > 11.4) return 3.4;
    return r.floorFn ? r.floorFn(lx, lz) : 0;
  };
  function update(dt, t) {
    if (!inside) return;
    const r = inside, p = player.pos, R = 0.35;
    // walls
    p.x = Math.min(r.O[0] + r.w / 2 - R, Math.max(r.O[0] - r.w / 2 + R, p.x));
    p.z = Math.min(r.O[1] + r.d / 2 - R, Math.max(r.O[1] - r.d / 2 + R, p.z));
    if (!player.state.sit) for (const b of boxes) {
      if (b[4] !== r.id || p.x < b[0] - R || p.x > b[2] + R || p.z < b[1] - R || p.z > b[3] + R) continue;
      const dl = p.x - (b[0] - R), dr = b[2] + R - p.x, dn = p.z - (b[1] - R), ds = b[3] + R - p.z, m = Math.min(dl, dr, dn, ds);
      if (m === dl) p.x = b[0] - R; else if (m === dr) p.x = b[2] + R; else if (m === dn) p.z = b[1] - R; else p.z = b[3] + R;
    }
    // the students fidget, the queue shuffles
    for (const pp of r.people) { pp.t += dt; pp.a.set(pp.mode === 'walk' ? 'walk' : 'sit', pp.mode === 'walk' ? (Math.sin(pp.t * 0.7) > 0.6 ? 1 : 0) : 0, t, dt); if (pp.mode === 'sit') pp.a.root.rotation.y = pp.yaw + Math.sin(pp.t * 0.4) * 0.12; }
    // studying and lectures pay out XP while seated
    if (player.state.sit && (r.id === 'mck' || r.id === 'esj')) {
      studying += dt; const S = game.state, day = new Date().toDateString();
      if (studying > 20 && S.studyDay !== day + r.id) { S.studyDay = day + r.id; game.gain(r.id === 'mck' ? 15 : 20, r.id === 'mck' ? 'Study session in McKeldin' : 'Attended lecture'); S.studies = (S.studies || 0) + 1; game.save(); }
    } else studying = 0;
    if (r.id === 'esj') { slideT += dt; if (slideT > (player.state.sit ? 6 : 9)) { slideT = 0; drawSlide(++slide); } }
  }
  return { update, floorAt, enter, leave, doors, rooms, get inside() { return inside; } };
}
