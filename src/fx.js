// fx.js: little effects. Water splashes (droplets thrown up and falling back) and ripple rings spreading on the
// water, both pooled instanced meshes, plus pop-up emotes over people's heads (anger, surprise).
import * as THREE from 'three';

export function createSplashes(scene, max = 240, rings = 24) {
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: '#dfeef5', transparent: true, opacity: 0.9 }), max);
  drops.frustumCulled = false; drops.layers.set(1); drops.count = 0; scene.add(drops);
  const ringMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float aLife; varying float vL; varying vec2 vUv; void main(){ vL = aLife; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vL; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float ring = smoothstep(0.75, 0.9, d) * smoothstep(1.0, 0.92, d); gl_FragColor = vec4(vec3(0.5, 0.6, 0.65) * ring * vL, 1.0); }',
  });
  const ringGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const life = new THREE.InstancedBufferAttribute(new Float32Array(rings), 1); ringGeo.setAttribute('aLife', life);
  const ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, rings); ringMesh.frustumCulled = false; ringMesh.layers.set(1); ringMesh.count = 0; scene.add(ringMesh);
  const P = [], R = [], m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  function splash(x, y, z, power = 1) {
    const n = Math.round(14 + 26 * power);
    for (let i = 0; i < n && P.length < max; i++) {
      const a = Math.random() * 6.283, sp = (0.8 + Math.random() * 2.2) * power;
      P.push({ x, y, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 2 + Math.random() * 3.5 * power, t: 0, floor: y });
    }
    ripple(x, y, z, power);
  }
  function ripple(x, y, z, power = 0.5) { if (R.length >= rings) R.shift(); R.push({ x, y: y + 0.02, z, t: 0, max: 1.2 + power * 2.2 }); }
  function update(dt) {
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.t += dt; p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor && p.vy < 0) { P.splice(i, 1); continue; }
    }
    P.forEach((p, i) => { m4.compose(v.set(p.x, p.y, p.z), q, s.setScalar(1 - p.t * 0.4)); drops.setMatrixAt(i, m4); });
    drops.count = P.length; drops.instanceMatrix.needsUpdate = true;
    for (let i = R.length - 1; i >= 0; i--) { R[i].t += dt; if (R[i].t > 1.4) R.splice(i, 1); }
    R.forEach((r, i) => { const k = r.t / 1.4, sc = 0.3 + r.max * k; m4.compose(v.set(r.x, r.y, r.z), q, s.set(sc, 1, sc)); ringMesh.setMatrixAt(i, m4); life.array[i] = 1 - k; });
    ringMesh.count = R.length; ringMesh.instanceMatrix.needsUpdate = true; life.needsUpdate = true;
  }
  return { splash, ripple, update };
}

// Emotes: small sprites that pop up over a head and fade. 'anger' draws the classic red anger vein; 'wow' a "!".
function emoteTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,250,240,0.92)'; g.beginPath(); g.arc(64, 64, 54, 0, 6.283); g.fill();
  if (kind === 'anger') {
    // the classic anger vein: four curved strokes, one per corner, each bowing in toward the centre
    g.strokeStyle = '#d0242a'; g.lineWidth = 12; g.lineCap = 'round';
    for (const [cx, cy, a0] of [[24, 24, 0], [104, 24, Math.PI / 2], [104, 104, Math.PI], [24, 104, Math.PI * 1.5]]) {
      g.beginPath(); g.arc(cx, cy, 34, a0 + 0.12, a0 + Math.PI / 2 - 0.12); g.stroke();
    }
  } else if (kind.startsWith('emoji:')) {   // any emoji, drawn large on a soft disc
    g.fillStyle = 'rgba(255,253,246,0.9)'; g.beginPath(); g.arc(64, 64, 54, 0, 6.283); g.fill();
    g.font = '72px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(kind.slice(6), 64, 70);
  } else if (kind === 'talk') {   // a speech bubble with three dots
    g.fillStyle = '#fbf8f0'; g.strokeStyle = '#5a4a3a'; g.lineWidth = 5; g.beginPath(); g.ellipse(64, 56, 50, 34, 0, 0, 6.283); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(44, 84); g.lineTo(34, 108); g.lineTo(62, 88); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fbf8f0'; g.fillRect(40, 80, 26, 8);
    g.fillStyle = '#5a4a3a'; for (const x of [44, 64, 84]) { g.beginPath(); g.arc(x, 57, 6, 0, 6.283); g.fill(); }
  } else if (kind === 'heart') {
    g.fillStyle = '#e0354a'; g.beginPath(); g.moveTo(64, 100);
    g.bezierCurveTo(14, 66, 26, 22, 64, 46); g.bezierCurveTo(102, 22, 114, 66, 64, 100); g.fill();
  } else if (kind === 'acorn') {
    g.fillStyle = '#a8682c'; g.beginPath(); g.ellipse(64, 74, 26, 30, 0, 0, 6.283); g.fill();
    g.fillStyle = '#6b4320'; g.beginPath(); g.ellipse(64, 50, 32, 16, 0, Math.PI, 0); g.fill(); g.fillRect(32, 48, 64, 8); g.fillRect(61, 24, 6, 14);
  } else if (kind === 'note') {
    g.fillStyle = '#5a4a8a'; g.font = 'bold 86px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', 64, 70);
  } else {
    g.fillStyle = '#d98a1f'; g.font = 'bold 90px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 64, 70);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function createEmotes(scene, n = 10) {
  const tex = Object.fromEntries(['anger', 'wow', 'heart', 'acorn', 'note', 'talk'].map(k => [k, emoteTexture(k)])), pool = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.anger, transparent: true, depthTest: false }));
    s.visible = false; s.renderOrder = 10; s.layers.set(1); scene.add(s); pool.push({ s, t: 0, who: null });
  }
  function show(who, kind) {
    let e = pool.find(e => e.who === who) || pool.find(e => !e.s.visible) || pool[0];
    if (!tex[kind]) tex[kind] = emoteTexture(kind);   // emoji emotes are drawn the first time they are used
    e.who = who; e.t = 0; e.s.material.map = tex[kind]; e.s.material.needsUpdate = true; e.s.visible = true;
  }
  function update(dt, headOf) {
    for (const e of pool) {
      if (!e.s.visible) continue;
      e.t += dt; const h = headOf(e.who); if (!h || e.t > 2.2) { e.s.visible = false; e.who = null; continue; }
      const pop = Math.min(1, e.t * 6) * (1 + 0.15 * Math.sin(e.t * 14) * Math.max(0, 1 - e.t * 2)), fade = 1 - Math.max(0, e.t - 1.7) / 0.5;
      e.s.position.set(h[0], h[1] + 0.55 + e.t * 0.12, h[2]); e.s.scale.setScalar(0.55 * pop); e.s.material.opacity = fade;
    }
  }
  return { show, update };
}

// Turbo debris: clods of dirt and grass kicked up behind the back wheel, tumbling and falling.
export function createDebris(scene, max = 220) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.05, 0.06), new THREE.MeshBasicMaterial({ color: '#ffffff' }), max);
  mesh.frustumCulled = false; mesh.layers.set(1); mesh.count = 0; scene.add(mesh);
  const P = [], m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), c = new THREE.Color();
  const COLS = ['#5b4532', '#6e5440', '#4a3a2a', '#6f7f3c', '#8a6a48', '#3f3226'];
  function kick(x, y, z, bx, bz, n = 4) { // bx, bz: backward direction
    for (let i = 0; i < n && P.length < max; i++) {
      const sp = 3 + Math.random() * 4, side = (Math.random() - 0.5) * 2.2;
      P.push({ x, y, z, vx: bx * sp - bz * side, vz: bz * sp + bx * side, vy: 1.5 + Math.random() * 3.5, t: 0, floor: y - 0.05, r: Math.random() * 6, col: COLS[Math.floor(Math.random() * COLS.length)] });
    }
  }
  function update(dt) {
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += dt * 9;
      if ((p.y < p.floor && p.vy < 0) || p.t > 1.6) P.splice(i, 1); }
    P.forEach((p, i) => { m4.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.r, p.r * 0.7, 0)), s.setScalar(1 + p.t * 0.3)); mesh.setMatrixAt(i, m4); mesh.setColorAt(i, c.set(p.col)); });
    mesh.count = P.length; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return { kick, update };
}
