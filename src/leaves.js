// leaves.js: falling autumn leaves drifting around the camera. One InstancedMesh, ~260 leaves, updated on the CPU.
import * as THREE from 'three';
import { palette, U, LIGHT, FOG } from './look.js';

export function createLeaves(count = 260, R = 28) {
  const geo = new THREE.PlaneGeometry(0.16, 0.1);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...U },
    vertexShader: `varying vec3 vW, vC; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz; vC = instanceColor; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${LIGHT}${FOG} varying vec3 vW, vC; void main(){ gl_FragColor = vec4(fog(vC * uSunTint * 0.95, vW), 1.0);
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const L = palette.leaves.map(c => new THREE.Color(c)), c = new THREE.Color();
  const st = [];
  for (let i = 0; i < count; i++) {
    st.push({ x: (Math.random() - 0.5) * 2 * R, y: Math.random() * 14, z: (Math.random() - 0.5) * 2 * R, ph: Math.random() * 6.28, sp: 0.5 + Math.random() * 0.6, spin: 1 + Math.random() * 3 });
    mesh.setColorAt(i, c.copy(L[i % L.length]).offsetHSL(0, 0, (Math.random() - 0.5) * 0.1));
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  const api = { mesh, update, wind: 0 };
  function update(dt, t, cam, groundAt) {
    const W = api.wind, gust = W * (0.6 + 0.4 * Math.sin(t * 0.8) * Math.sin(t * 0.31));
    for (let i = 0; i < count; i++) {
      const l = st[i];
      if (!l.w) { l.w = true; l.x += cam.x; l.z += cam.z; l.y += cam.y - 4; }
      l.y -= l.sp * dt * (1 - gust * 0.5); l.x += (Math.sin(t * 0.7 + l.ph) * 0.6 + 0.35 + gust * 5) * dt; l.z += (Math.cos(t * 0.5 + l.ph) * 0.4 + gust * 1.5) * dt;
      // wrap around the camera so leaves always surround the player (world-space, so they do not follow you)
      if (l.x - cam.x > R) l.x -= 2 * R; if (l.x - cam.x < -R) l.x += 2 * R;
      if (l.z - cam.z > R) l.z -= 2 * R; if (l.z - cam.z < -R) l.z += 2 * R;
      const g = groundAt(l.x, l.z);
      if (l.y < g || l.y > cam.y + 16) l.y = Math.max(g, cam.y) + 6 + Math.random() * 8;
      e.set(t * l.spin * (1 + gust * 2) + l.ph, t * l.spin * 0.7, Math.sin(t + l.ph));
      m4.compose(v.set(l.x, l.y, l.z), q.setFromEuler(e), s);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  mesh.instanceColor.needsUpdate = true;
  return api;
}
