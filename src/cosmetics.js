// cosmetics.js: how every item in the catalog (server/src/shared.js) looks on a character. Hats, tops and packs are
// geometry merged into the student mesh; trails and auras are particle and glow effects that follow a character;
// Lime and wing skins recolour the scooter and the Terrapin wings; frames style the name tag over other players.
import * as THREE from 'three';
import { paint } from './look.js';
import { RARITY, BY_ID, TEAMS, roman } from '../server/src/shared.js';

// ---------------------------------------------------------------- hats (head centre 0, 1.66, 0; the face looks along -z)
export function hatGeo(id) {
  const g = [], add = (geo, col) => g.push(paint(geo, col));
  const S = (r, a = 0.5) => new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI * a);
  switch (id) {
    case 'beanie': add(S(0.215).scale(1, 1.05, 1).translate(0, 1.7, 0.01), '#c8102e'); add(new THREE.CylinderGeometry(0.218, 0.218, 0.07, 16).translate(0, 1.72, 0.01), '#ffd200'); add(new THREE.SphereGeometry(0.06, 8, 6).translate(0, 1.93, 0.01), '#ffd200'); break;
    case 'cap': add(S(0.21, 0.45).translate(0, 1.71, 0.02), '#1e1e22'); add(new THREE.BoxGeometry(0.26, 0.025, 0.2).translate(0, 1.76, 0.24), '#1e1e22'); add(new THREE.BoxGeometry(0.08, 0.05, 0.02).translate(0, 1.84, -0.19), '#c8102e'); break;
    case 'grad': add(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14).translate(0, 1.79, 0.02), '#151518'); add(new THREE.BoxGeometry(0.5, 0.025, 0.5).rotateY(Math.PI / 4).translate(0, 1.86, 0.02), '#151518');
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4).translate(0.24, 1.76, 0.02), '#ffd200'); add(new THREE.SphereGeometry(0.03, 6, 4).translate(0.24, 1.64, 0.02), '#ffd200'); break;
    case 'crown': add(new THREE.CylinderGeometry(0.2, 0.19, 0.12, 12, 1, true).translate(0, 1.84, 0.01), '#f2c230');
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; add(new THREE.ConeGeometry(0.04, 0.1, 4).translate(Math.sin(a) * 0.19, 1.95, Math.cos(a) * 0.19 + 0.01), '#f2c230'); add(new THREE.SphereGeometry(0.022, 6, 4).translate(Math.sin(a) * 0.2, 1.84, Math.cos(a) * 0.2 + 0.01), k % 2 ? '#c8102e' : '#3d7bd9'); } break;
    case 'headphones': add(new THREE.TorusGeometry(0.21, 0.025, 6, 16, Math.PI).translate(0, 1.68, 0.02), '#e6e2da'); for (const x of [-0.21, 0.21]) add(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12).rotateZ(Math.PI / 2).translate(x, 1.66, 0.02), '#e6e2da'); break;
    case 'bucket': add(new THREE.CylinderGeometry(0.17, 0.21, 0.13, 16).translate(0, 1.82, 0.01), '#e9dcc0'); add(new THREE.CylinderGeometry(0.31, 0.31, 0.02, 20).translate(0, 1.76, 0.01), '#e9dcc0'); add(new THREE.CylinderGeometry(0.212, 0.212, 0.03, 16).translate(0, 1.78, 0.01), '#c8102e'); break;
    case 'shellhelm': add(S(0.24, 0.5).scale(1, 0.8, 1.05).translate(0, 1.7, 0.01), '#4f6b3a');
      for (const [x, z] of [[0, 0], [0.11, 0.08], [-0.11, 0.08], [0.11, -0.08], [-0.11, -0.08]]) add(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 6).translate(x, 1.88 - Math.hypot(x, z) * 0.6, z), '#7c9a55');
      add(new THREE.TorusGeometry(0.24, 0.02, 6, 20).rotateX(Math.PI / 2).translate(0, 1.7, 0.01), '#e8b931'); break;
    case 'chef': add(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 16).translate(0, 1.82, 0.01), '#fbfaf6'); for (const [x, z] of [[0, 0], [0.12, 0.05], [-0.12, 0.05], [0.05, -0.11], [-0.07, -0.1]]) add(new THREE.SphereGeometry(0.13, 10, 8).translate(x, 2.0, z), '#fbfaf6'); break;
    case 'halo': add(new THREE.TorusGeometry(0.2, 0.025, 8, 28).rotateX(Math.PI / 2).translate(0, 2.02, 0.01), '#ffe27a'); break;
    case 'santa': add(new THREE.ConeGeometry(0.2, 0.42, 14).rotateZ(-0.35).translate(0.06, 1.98, 0.02), '#c8102e'); add(new THREE.TorusGeometry(0.2, 0.05, 8, 18).rotateX(Math.PI / 2).translate(0, 1.79, 0.01), '#fbfaf6'); add(new THREE.SphereGeometry(0.06, 8, 6).translate(0.2, 2.13, 0.02), '#fbfaf6'); break;
    case 'witch': add(new THREE.ConeGeometry(0.17, 0.5, 14).rotateZ(0.2).translate(-0.04, 2.05, 0.02), '#2a1d3a'); add(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 22).translate(0, 1.79, 0.01), '#2a1d3a'); add(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 16).translate(0, 1.83, 0.01), '#8a4fd8'); break;
    case 'wk-shades': for (const x of [-0.075, 0.075]) add(new THREE.BoxGeometry(0.11, 0.055, 0.02).translate(x, 1.69, -0.195), '#141416'); add(new THREE.BoxGeometry(0.34, 0.015, 0.015).translate(0, 1.71, -0.19), '#e8b931'); for (const x of [-0.19, 0.19]) add(new THREE.BoxGeometry(0.012, 0.012, 0.2).translate(x, 1.7, -0.09), '#141416'); break;
    case 'tophat': add(new THREE.CylinderGeometry(0.17, 0.17, 0.32, 18).translate(0, 1.97, 0.01), '#141416'); add(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 22).translate(0, 1.81, 0.01), '#141416'); add(new THREE.CylinderGeometry(0.172, 0.172, 0.05, 18).translate(0, 1.85, 0.01), '#c8102e'); break;
    case 'flamecrown': add(new THREE.CylinderGeometry(0.2, 0.19, 0.08, 12, 1, true).translate(0, 1.82, 0.01), '#ff8a1a');
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, h = k % 2 ? 0.2 : 0.3; add(new THREE.ConeGeometry(0.045, h, 5).translate(Math.sin(a) * 0.18, 1.86 + h / 2, Math.cos(a) * 0.18 + 0.01), k % 2 ? '#ffd23a' : '#ff4a1a'); } break;
    case 'diamond': add(new THREE.CylinderGeometry(0.2, 0.19, 0.12, 12, 1, true).translate(0, 1.84, 0.01), '#dfe9f2');
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; add(new THREE.OctahedronGeometry(0.06).translate(Math.sin(a) * 0.19, 1.98, Math.cos(a) * 0.19 + 0.01), '#9be7ff'); } add(new THREE.OctahedronGeometry(0.1).translate(0, 2.06, -0.17), '#ff3d5a'); break;
  }
  return g;
}
// ---------------------------------------------------------------- tops: colours and extra pieces on the body
export function topStyle(id, look) {
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const T = { body: look.hoodie, sleeves: look.hoodie, print: '#f0e6d2', extra: [] }, E = (geo, col) => T.extra.push(paint(geo, col));
  switch (id) {
    case 'varsity': Object.assign(T, { body: '#c8102e', sleeves: '#f1e7cf', print: '#f2c230' }); E(box(0.06, 0.32, 0.02, 0, 1.18, -0.272), '#f1e7cf'); E(new THREE.TorusGeometry(0.2, 0.03, 6, 16).rotateX(Math.PI / 2).translate(0, 1.44, 0), '#f2c230'); break;
    case 'jersey': Object.assign(T, { body: '#f4f2ec', sleeves: '#f4f2ec', print: '#c8102e' });
      for (const z of [0.272, -0.272]) { E(box(0.05, 0.28, 0.02, 0.02, 1.2, z), '#c8102e'); E(box(0.06, 0.04, 0.02, -0.02, 1.32, z), '#c8102e'); }
      for (const x of [-0.27, 0.27]) E(box(0.06, 0.06, 0.3, x, 1.38, 0), '#c8102e'); break;
    case 'puffer': Object.assign(T, { body: '#2c3440', sleeves: '#2c3440', print: null }); for (const y of [0.98, 1.1, 1.22, 1.34]) E(new THREE.TorusGeometry(0.27, 0.045, 6, 18).rotateX(Math.PI / 2).translate(0, y, 0), '#38424f'); break;
    case 'flannel': Object.assign(T, { body: '#8a2a2a', sleeves: '#8a2a2a', print: null }); for (const z of [0.272, -0.272]) { for (const x of [-0.12, 0, 0.12]) E(box(0.025, 0.5, 0.01, x, 1.18, z), '#3a1414'); for (const y of [1.0, 1.15, 1.3]) E(box(0.5, 0.025, 0.01, 0, y, z), '#3a1414'); } break;
    case 'mdflag': Object.assign(T, { body: '#f2b81c', sleeves: '#1b1b1b', print: null });
      for (let i = 0; i < 3; i++) E(box(0.045, 0.22, 0.012, -0.2 + i * 0.09, 1.3, -0.272), '#1b1b1b');
      E(box(0.22, 0.22, 0.012, 0.11, 1.3, -0.273), '#fbfaf6'); E(box(0.05, 0.22, 0.014, 0.11, 1.3, -0.275), '#c8102e'); E(box(0.22, 0.05, 0.014, 0.11, 1.3, -0.275), '#c8102e');
      E(box(0.22, 0.22, 0.012, -0.11, 1.07, -0.273), '#fbfaf6'); E(box(0.05, 0.22, 0.014, -0.11, 1.07, -0.275), '#c8102e'); E(box(0.22, 0.05, 0.014, -0.11, 1.07, -0.275), '#c8102e'); break;
    case 'parka': Object.assign(T, { body: '#e9edf2', sleeves: '#e9edf2', print: '#7fa7c9' }); E(new THREE.TorusGeometry(0.2, 0.07, 8, 18).rotateX(-0.3).translate(0, 1.55, 0.06), '#f6efe0'); break;
    case 'wk-holo': Object.assign(T, { body: '#8fe3ff', sleeves: '#c9a2ff', print: '#ffffff' }); E(box(0.5, 0.05, 0.56, 0, 1.0, 0), '#ff9de0'); break;
    case 'goldjacket': Object.assign(T, { body: '#e3b43b', sleeves: '#e3b43b', print: '#fff4c2' }); E(new THREE.TorusGeometry(0.2, 0.035, 6, 16).rotateX(Math.PI / 2).translate(0, 1.44, 0), '#7a5a12'); break;
    case 'champjersey': Object.assign(T, { body: '#c8102e', sleeves: '#141416', print: '#f2c230' }); for (const z of [0.272, -0.272]) E(new THREE.OctahedronGeometry(0.08).scale(1, 1, 0.2).translate(0, 1.22, z), '#f2c230'); break;
    case 'founderjacket': Object.assign(T, { body: '#2b1d4a', sleeves: '#f2c230', print: '#f2c230' }); E(box(0.5, 0.04, 0.56, 0, 1.0, 0), '#f2c230'); break;
    case 'tux': Object.assign(T, { body: '#141416', sleeves: '#141416', print: '#ffffff' }); E(box(0.1, 0.05, 0.03, 0, 1.4, -0.27), '#c8102e'); break;
  }
  return T;
}
// ---------------------------------------------------------------- backpacks
export function packGeo(id, col) {
  const g = [], add = (geo, c) => g.push(paint(geo, c)), box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const straps = () => { for (const x of [-0.14, 0.14]) add(box(0.05, 0.4, 0.03, x, 1.27, 0.18), '#2b2b2b'); };
  const shell = (main, scute, rim) => { add(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1.1).rotateX(-Math.PI / 2).translate(0, 1.2, 0.26), main);
    for (const [x, y] of [[0, 1.2], [-0.13, 1.33], [0.13, 1.33], [-0.13, 1.07], [0.13, 1.07]]) add(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 6).rotateX(Math.PI / 2).translate(x, y, 0.42), scute);
    if (rim) add(new THREE.TorusGeometry(0.31, 0.025, 6, 20).scale(1, 1.1, 1).translate(0, 1.2, 0.27), rim); };
  switch (id) {
    case 'messenger': add(box(0.36, 0.28, 0.1, 0.12, 1.0, 0.22), '#6b5a44'); add(box(0.06, 0.75, 0.03, 0, 1.2, 0).rotateZ(0.6), '#3a3128'); break;
    case 'shell': shell('#4f6b3a', '#6f8a4e'); straps(); break;
    case 'goldshell': shell('#d9a62a', '#ffe08a', '#fff4c2'); straps(); break;
    case 'books': for (let i = 0; i < 5; i++) add(box(0.34 - (i % 2) * 0.04, 0.08, 0.24, (i % 3 - 1) * 0.02, 0.98 + i * 0.09, 0.3), ['#c8102e', '#2e6aa8', '#e8b931', '#2f9e5b', '#5b4bb7'][i]); straps(); break;
    case 'foamfinger': add(box(0.36, 0.36, 0.16, 0, 1.2, 0.29), '#c8102e'); add(box(0.1, 0.42, 0.1, 0.08, 1.55, 0.3), '#c8102e'); add(box(0.22, 0.08, 0.02, 0, 1.18, 0.375), '#f2c230'); straps(); break;
    case 'wk-boombox': add(box(0.46, 0.28, 0.16, 0, 1.18, 0.3), '#2a2a2e'); for (const x of [-0.13, 0.13]) add(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 14).rotateX(Math.PI / 2).translate(x, 1.18, 0.385), '#8a8f99'); add(box(0.3, 0.03, 0.03, 0, 1.35, 0.3), '#c8c8c8'); straps(); break;
    case 'acornpack': add(new THREE.SphereGeometry(0.22, 14, 10).scale(1, 1.2, 0.85).translate(0, 1.15, 0.3), '#e0a62e'); add(new THREE.SphereGeometry(0.235, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45).scale(1, 0.8, 0.9).translate(0, 1.27, 0.3), '#8a5a22'); add(new THREE.CylinderGeometry(0.02, 0.03, 0.12, 6).translate(0, 1.47, 0.3), '#5a3a14'); straps(); break;
    default: add(box(0.4, 0.46, 0.2, 0, 1.2, 0.3), col); add(box(0.3, 0.14, 0.06, 0, 1.06, 0.41), '#e0b53a'); straps();
  }
  return g;
}
// ---------------------------------------------------------------- Lime and wing skins
export const LIME = { 'lime-classic': ['#5fcf3a', '#2a2d2a'], midnight: ['#2a3148', '#121318'], terpred: ['#c8102e', '#2a2a2a'], flames: ['#1d1d1d', '#ff6a1a'], neon: ['#ff2bd6', '#16e5c2'], goldlime: ['#e8b931', '#6b5316'], chrome: ['#d9dfe5', '#8a939c'] };
export const WINGS = { 'wings-classic': ['#ffffff', '#e8b931', '#f2ead6'], crimson: ['#c8102e', '#1d1d1d', '#e0485e'], icewings: ['#bfe8ff', '#ffffff', '#e6f7ff'], nightwings: ['#1d1f2b', '#7a6bff', '#2c2f40'], phoenix: ['#ff7a1a', '#ffd23a', '#ff3d2a'], angel: ['#fff3c4', '#ffd24a', '#fffbe8'] };
export function paintWings(root, id) {   // recolour the feathers of a wing rig (works on clones: geometry is copied first)
  const [p, tip, cov] = WINGS[id] || WINGS['wings-classic'], c = new THREE.Color();
  root.traverse(o => { const role = o.userData?.feather; if (!role || !o.geometry) return;
    if (!o.userData.own) { o.geometry = o.geometry.clone(); o.userData.own = true; }
    c.set(role === 'tip' ? tip : role === 'cov' ? cov : p); const a = o.geometry.attributes.color; for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b); a.needsUpdate = true; });
}

// ---------------------------------------------------------------- name tags with frames and titles
export function tagCanvas({ name, title, lv, prestige, team, frame }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 176;
  const F = BY_ID[frame], tc = TEAMS[team]?.color || '#c8102e';
  g.font = '600 44px Georgia, serif'; const w = Math.min(500, Math.max(220, g.measureText(name).width + 120)), x0 = (512 - w) / 2;
  const grad = (cols) => { const gr = g.createLinearGradient(x0, 0, x0 + w, 0); cols.forEach((col, i) => gr.addColorStop(i / (cols.length - 1), col)); return gr; };
  const border = { 'frame-red': ['#c8102e'], 'frame-team': [tc, '#ffffff', tc], 'frame-streak': ['#ff3d1a', '#ffb21a', '#ff3d1a'], 'frame-gold': ['#b8860b', '#ffe58a', '#b8860b'], 'frame-mdday': ['#f2b81c', '#111111', '#c8102e', '#ffffff'],
    'frame-podium': ['#cd7f32', '#e8e8e8', '#ffd700'], 'frame-champ': ['#c8102e', '#f2c230', '#c8102e'], 'frame-founder': ['#5b2bd6', '#f2c230', '#5b2bd6'], 'frame-prestige': ['#ff3d5a', '#ffb3c1', '#a855f7', '#ff3d5a'] }[frame];
  g.fillStyle = 'rgba(24,16,10,0.62)'; g.beginPath(); g.roundRect(x0, 14, w, 74, 37); g.fill();
  if (border) { g.lineWidth = frame === 'frame-red' ? 5 : 7; g.strokeStyle = grad(border.length > 1 ? border : [border[0], border[0]]); g.beginPath(); g.roundRect(x0 + 3, 17, w - 6, 68, 34); g.stroke(); }
  // level pill and prestige stars
  g.fillStyle = tc; g.beginPath(); g.arc(x0 + 40, 51, 25, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 24px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String((lv || 0) + 1), x0 + 40, 52);
  g.fillStyle = '#fbf6ea'; g.font = '600 40px Georgia, serif'; g.fillText(name, 256 + 18, 52);
  if (prestige) { g.fillStyle = '#ff3d5a'; g.font = 'bold 26px system-ui'; g.fillText('★'.repeat(Math.min(5, prestige)) + (prestige > 5 ? roman(prestige) : ''), 256, 112); }
  const T = BY_ID[title]; if (T && title !== 'title-none') { g.font = 'italic 600 30px Georgia, serif'; g.fillStyle = RARITY[T.rarity].color; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 5; const y = prestige ? 146 : 118; g.strokeText(T.name, 256, y); g.fillText(T.name, 256, y); }
  return c;
}

// ---------------------------------------------------------------- trails and auras
const tex = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const SHAPES = {
  dot: tex(g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }),
  leaf: tex(g => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 32, 26, 12, 0.7, 0, Math.PI * 2); g.fill(); }),
  heart: tex(g => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(4, 34, 10, 8, 32, 22); g.bezierCurveTo(54, 8, 60, 34, 32, 54); g.fill(); }),
  star: tex(g => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 11 : 28; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill(); }),
  square: tex(g => { g.fillStyle = '#fff'; g.fillRect(14, 20, 36, 24); }),
  ring: tex(g => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 22, 0, Math.PI * 2); g.stroke(); }),
};
// type: shape, size, additive, colours, spawn rate (per second while moving / while still), life, motion
const TRAILS = {
  sparks:    { shape: 'dot', size: 0.16, add: 1, cols: ['#ffe9a3', '#ffd060', '#fff6d8'], rate: [40, 6], life: 0.7, vy: [0.4, 1.4], spread: 0.6, g: -1.5 },
  leaves:    { shape: 'leaf', size: 0.22, add: 0, cols: ['#d9531f', '#e8902a', '#b8321a', '#e8b931'], rate: [18, 2], life: 1.6, vy: [0.2, 0.8], spread: 0.8, g: -0.9, spin: 1 },
  bubbles:   { shape: 'ring', size: 0.2, add: 1, cols: ['#bfe8ff', '#e6f7ff'], rate: [20, 4], life: 1.4, vy: [0.6, 1.2], spread: 0.4, g: 0.3 },
  confetti:  { shape: 'square', size: 0.14, add: 0, cols: ['#ff3d5a', '#ffd23a', '#3d8bfd', '#2fd07a', '#a855f7', '#ff8a1a'], rate: [36, 4], life: 1.4, vy: [1.2, 2.4], spread: 1.4, g: -3, spin: 1 },
  hearts:    { shape: 'heart', size: 0.22, add: 0, cols: ['#ff5a8a', '#ff8fb1', '#ff2d6a'], rate: [14, 3], life: 1.3, vy: [0.6, 1.2], spread: 0.5, g: 0.2 },
  mdtrail:   { shape: 'square', size: 0.16, add: 0, cols: ['#f2b81c', '#111111', '#c8102e', '#ffffff'], rate: [30, 3], life: 1.2, vy: [0.3, 1.0], spread: 0.8, g: -1.2, spin: 1 },
  snowtrail: { shape: 'dot', size: 0.14, add: 0, cols: ['#ffffff', '#e6f2ff'], rate: [26, 6], life: 1.8, vy: [0.6, 1.4], spread: 0.9, g: -0.5 },
  'wk-comet':{ shape: 'dot', size: 0.3, add: 1, cols: ['#8fd3ff', '#ffffff', '#5aa8ff'], rate: [60, 4], life: 0.5, vy: [0, 0.2], spread: 0.15, g: 0 },
  fire:      { shape: 'dot', size: 0.3, add: 1, cols: ['#ff4a1a', '#ff8a1a', '#ffd23a'], rate: [55, 10], life: 0.55, vy: [1.2, 2.4], spread: 0.35, g: 1 },
  stars:     { shape: 'star', size: 0.2, add: 1, cols: ['#fff6c8', '#ffe27a', '#ffffff'], rate: [24, 5], life: 1.2, vy: [0.3, 1.0], spread: 0.7, g: -0.3, twinkle: 1 },
  rainbow:   { shape: 'dot', size: 0.24, add: 1, cols: 'rainbow', rate: [60, 6], life: 0.9, vy: [0.1, 0.5], spread: 0.25, g: 0 },
  goldtrail: { shape: 'dot', size: 0.28, add: 1, cols: ['#ffd24a', '#ffb000', '#fff2b0'], rate: [60, 10], life: 1.0, vy: [0.6, 1.6], spread: 0.6, g: -2.5 },
};
const AURA_PARTICLES = {   // auras that are made of particles around the body
  valentine:   { ...TRAILS.hearts, rate: [10, 10], ring: 0.6, vy: [0.5, 1.0] },
  champ:       { shape: 'dot', size: 0.26, add: 1, cols: ['#c8102e', '#ff5a1a', '#f2c230'], rate: [40, 40], life: 0.7, vy: [1.2, 2.2], spread: 0.05, g: 1, ring: 0.65 },
  founderaura: { shape: 'star', size: 0.16, add: 1, cols: ['#a37bff', '#f2c230', '#ffffff'], rate: [16, 16], life: 1.6, vy: [0.4, 1.0], spread: 0.1, g: 0, ring: 0.7, twinkle: 1 },
  legend:      { shape: 'dot', size: 0.18, add: 1, cols: ['#ffe27a', '#fff6c8'], rate: [18, 18], life: 2.0, vy: [0.8, 1.6], spread: 0.05, g: 0, ring: 0.45 },
};
const RAINBOW = t => new THREE.Color().setHSL((t * 0.25) % 1, 0.9, 0.6);

class Emitter {
  constructor(scene, cfg, n = 90) {
    this.cfg = cfg; this.n = n; this.scene = scene; this.acc = 0; this.i = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.age = new Float32Array(n).fill(99); this.base = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); this.col = new Float32Array(n * 3); geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: SHAPES[cfg.shape], size: cfg.size, vertexColors: true, transparent: true, depthWrite: false, alphaTest: cfg.add ? 0 : 0.2, blending: cfg.add ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true }));
    this.pts.frustumCulled = false; this.pts.layers.enable(1); scene.add(this.pts);
    for (let i = 0; i < n; i++) this.p[i * 3 + 1] = -9999;
  }
  update(dt, t, x, y, z, moving) {
    const c = this.cfg, rate = moving ? c.rate[0] : c.rate[1]; this.acc += rate * dt;
    const tmp = new THREE.Color();
    while (this.acc >= 1) { this.acc -= 1; const i = this.i = (this.i + 1) % this.n, k = i * 3;
      let ox = (Math.random() - 0.5) * c.spread, oz = (Math.random() - 0.5) * c.spread, oy = 0.15 + Math.random() * 0.4;
      if (c.ring) { const a = Math.random() * Math.PI * 2; ox = Math.cos(a) * c.ring; oz = Math.sin(a) * c.ring; oy = 0.05 + Math.random() * 0.3; }
      this.p[k] = x + ox; this.p[k + 1] = y + oy; this.p[k + 2] = z + oz;
      this.v[k] = (Math.random() - 0.5) * 0.4; this.v[k + 1] = c.vy[0] + Math.random() * (c.vy[1] - c.vy[0]); this.v[k + 2] = (Math.random() - 0.5) * 0.4;
      this.age[i] = 0; if (c.cols === 'rainbow') tmp.copy(RAINBOW(t)); else tmp.set(c.cols[Math.floor(Math.random() * c.cols.length)]);
      this.base[k] = tmp.r; this.base[k + 1] = tmp.g; this.base[k + 2] = tmp.b;
    }
    for (let i = 0; i < this.n; i++) { const k = i * 3; if (this.age[i] > c.life) { this.p[k + 1] = -9999; continue; }
      this.age[i] += dt; this.v[k + 1] += c.g * dt; this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt;
      if (c.spin) this.p[k] += Math.sin(t * 5 + i) * dt * 0.3;
      const f = 1 - this.age[i] / c.life, tw = c.twinkle ? 0.5 + 0.5 * Math.sin(t * 20 + i * 3) : 1, a = c.add ? f * tw : 1;
      this.col[k] = this.base[k] * a; this.col[k + 1] = this.base[k + 1] * a; this.col[k + 2] = this.base[k + 2] * a; }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.color.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.pts); this.pts.geometry.dispose(); this.pts.material.dispose(); }
}
const glowTex = tex(g => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.55, 'rgba(255,255,255,.75)'); r.addColorStop(0.7, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const discTex = tex(g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const add = col => new THREE.MeshBasicMaterial({ color: col, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

// an aura: a group of glows around the character, animated
function buildAura(id) {
  const g = new THREE.Group(), parts = {};
  const ground = (col, r = 1.4) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), add(col)); m.position.y = 0.05; g.add(m); return m; };
  if (id === 'glow' || id === 'wk-sunset') { parts.ring = ground(id === 'glow' ? '#ffd68a' : '#ff7a4a'); if (id === 'wk-sunset') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 2.3, 20, 1, true).translate(0, 1.15, 0), new THREE.MeshBasicMaterial({ color: '#ff6a8a', transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); g.add(c); parts.col = c; } }
  if (id === 'orbit') { parts.orbs = [0, 1, 2].map(i => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex, color: ['#7ad7ff', '#ff7ae0', '#ffe27a'][i], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(0.35); g.add(s); return s; }); }
  if (id === 'legend') { parts.ring = ground('#ffd24a', 1.2); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 3.2, 20, 1, true).translate(0, 1.6, 0), new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); g.add(c); parts.col = c; }
  if (id === 'champ') parts.ring = ground('#ff4a2a', 1.3);
  if (id === 'founderaura') parts.ring = ground('#8a5bff', 1.3);
  if (id === 'valentine') parts.ring = ground('#ff5a8a', 1.2);
  if (id === 'lightning') { parts.ring = ground('#7ab8ff', 1.3); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 3 * 2 * 3), 3)); parts.bolt = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#cfe6ff', transparent: true, blending: THREE.AdditiveBlending })); parts.bolt.frustumCulled = false; g.add(parts.bolt); }
  if (id === 'prestigeaura') { parts.ring = ground('#ff3d5a', 1.3); parts.stars = []; for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: SHAPES.star, color: i % 2 ? '#ff8fa3' : '#ffd24a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(0.22); g.add(s); parts.stars.push(s); } }
  g.traverse(o => { o.layers?.enable(1); });
  const update = (t) => {
    if (parts.ring) { const s = 1 + Math.sin(t * 2.2) * 0.06; parts.ring.scale.set(s, 1, s); parts.ring.material.opacity = 0.75 + Math.sin(t * 3) * 0.2; }
    if (parts.col) parts.col.material.opacity = 0.09 + Math.sin(t * 1.7) * 0.04;
    if (parts.orbs) parts.orbs.forEach((s, i) => { const a = t * 2.1 + i * 2.094; s.position.set(Math.cos(a) * 0.7, 1.15 + Math.sin(t * 3 + i) * 0.25, Math.sin(a) * 0.7); });
    if (parts.stars) parts.stars.forEach((s, i) => { const a = -t * 1.4 + i * 0.785; s.position.set(Math.cos(a) * 0.75, 1.0 + Math.sin(a * 2) * 0.08, Math.sin(a) * 0.75); });
    if (parts.bolt && Math.random() < 0.25) { const p = parts.bolt.geometry.attributes.position; let k = 0;
      for (let b = 0; b < 3; b++) { let a = Math.random() * Math.PI * 2, x = Math.cos(a) * 0.6, y = 2.2, z = Math.sin(a) * 0.6;
        for (let s = 0; s < 6; s++) { const nx = x + (Math.random() - 0.5) * 0.35, ny = y - 0.36, nz = z + (Math.random() - 0.5) * 0.35; p.setXYZ(k++, x, y, z); p.setXYZ(k++, nx, ny, nz); x = nx; y = ny; z = nz; } }
      p.needsUpdate = true; parts.bolt.material.opacity = 0.5 + Math.random() * 0.5; }
  };
  return { g, update };
}

// one per character: trails and auras follow its feet
export function createFX(scene) {
  const all = new Set();
  function attach() {
    let trail = null, trailId = 'trail-none', auraId = 'aura-none', aura = null, ap = null;
    const h = {
      set(fit) {
        if (fit.trail !== trailId) { trail?.dispose(); trail = TRAILS[fit.trail] ? new Emitter(scene, TRAILS[fit.trail]) : null; trailId = fit.trail; }
        if (fit.aura !== auraId) { if (aura) scene.remove(aura.g); ap?.dispose(); aura = null; ap = null; auraId = fit.aura;
          if (auraId && auraId !== 'aura-none') { aura = buildAura(auraId); scene.add(aura.g); if (AURA_PARTICLES[auraId]) ap = new Emitter(scene, AURA_PARTICLES[auraId], 70); } }
      },
      update(dt, t, x, y, z, moving, visible = true) {
        if (trail) trail.update(dt, t, x, y, z, moving && visible);
        if (aura) { aura.g.visible = visible; aura.g.position.set(x, y, z); aura.update(t); }
        if (ap) ap.update(dt, t, x, y, z, visible);
      },
      dispose() { trail?.dispose(); if (aura) scene.remove(aura.g); ap?.dispose(); all.delete(h); },
    };
    all.add(h); return h;
  }
  // a burst of rarity-coloured light (level ups and unlocks, yours and other players')
  const bursts = [];
  function burst(x, y, z, rarity = 'epic') {
    const col = RARITY[rarity]?.color || '#ffd24a';
    const e = new Emitter(scene, { shape: 'star', size: 0.3, add: 1, cols: [col, '#ffffff'], rate: [0, 0], life: 1.4, vy: [2, 5], spread: 0, g: -3, twinkle: 1 }, 80);
    for (let i = 0; i < 80; i++) { const k = i * 3, a = Math.random() * Math.PI * 2, r = Math.random() * 2; e.p[k] = x; e.p[k + 1] = y + 1; e.p[k + 2] = z; e.v[k] = Math.cos(a) * r * 2; e.v[k + 1] = 2 + Math.random() * 4; e.v[k + 2] = Math.sin(a) * r * 2; e.age[i] = 0; const c = new THREE.Color(Math.random() < 0.3 ? '#ffffff' : col); e.base[k] = c.r; e.base[k + 1] = c.g; e.base[k + 2] = c.b; }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.06, 6, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.position.set(x, y + 0.1, z); ring.layers.enable(1); scene.add(ring);
    bursts.push({ e, ring, t: 0 });
  }
  function update(dt, t) { for (let i = bursts.length - 1; i >= 0; i--) { const b = bursts[i]; b.t += dt; b.e.update(dt, t, 0, -9999, 0, false); const s = 1 + b.t * 6; b.ring.scale.set(s, 1, s); b.ring.position.y += dt * 1.2; b.ring.material.opacity = Math.max(0, 1 - b.t / 1.2);
    if (b.t > 1.6) { b.e.dispose(); scene.remove(b.ring); bursts.splice(i, 1); } } }
  return { attach, burst, update };
}
