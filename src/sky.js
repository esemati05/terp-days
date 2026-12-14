// sky.js: a painted golden-hour sky dome. Horizon -> mid -> zenith gradient, a big warm glow round the low sun, and
// a layer of drifting clouds lit orange on the sun side and dusky violet away from it. The clouds are fbm noise read
// from one small tiling texture (4 reads), not computed with sin() hashes. The horizon uses the same horizonColor()
// as the fog (look.js), so terrain melts into the sky with no seam. The dome follows the camera.
import * as THREE from 'three';
import { U, LIGHT, FOG, palette } from './look.js';

function noiseTexture(size = 128) {
  // smooth value noise: random values, box-blurred twice with wrap-around, so each octave is soft, not grainy
  let s = 1234567;
  const r = () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
  let v = Float32Array.from({ length: size * size }, r);
  const blur = a => { const o = new Float32Array(a.length); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let t = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) t += a[((y + j + size) % size) * size + (x + i + size) % size]; o[y * size + x] = t / 25; } return o; };
  v = blur(blur(v));
  let lo = Infinity, hi = -Infinity; for (const x of v) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  const d = new Uint8Array(size * size * 4);
  for (let i = 0; i < v.length; i++) { const c = (v[i] - lo) / (hi - lo) * 255; d.set([c, c, c, 255], i * 4); }
  const t = new THREE.DataTexture(d, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function buildSky() {
  const C = palette.clouds.map(c => new THREE.Color(c));
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { ...U, uNoise: { value: noiseTexture() }, uC0: { value: C[0] }, uC1: { value: C[1] }, uC2: { value: C[2] }, uC3: { value: C[3] }, uCover: { value: 0 }, uMoon: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`${LIGHT}${FOG}
      uniform vec3 uSkyTop, uSkyMid, uSunColor, uC0, uC1, uC2, uC3; uniform sampler2D uNoise; uniform float uTime, uCover, uMoon, uNight;
      varying vec3 vDir;
      float fbm(vec2 p) {
        float a = 0.0, w = 0.5;
        for (int i = 0; i < 4; i++) { a += w * texture2D(uNoise, p).r; p = p * 2.03 + vec2(0.17, 0.31); w *= 0.5; }
        return a;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0), sd = max(dot(d, uSunDir), 0.0);
        vec3 hor = horizonColor(d);
        vec3 sky = h < 0.22 ? mix(hor, uSkyMid, smoothstep(0.0, 0.22, h)) : mix(uSkyMid, uSkyTop, smoothstep(0.22, 0.9, h));
        float toward = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5));
        sky *= mix(0.86, 1.0, toward);                                         // deeper away from the sun
        sky += uSunColor * (0.18 * pow(sd, 6.0) + 0.35 * pow(sd, 48.0));       // wide golden glow round the low sun
        sky += uSunColor * smoothstep(0.9995, 0.9998, sd) * 2.5 * (1.0 - uMoon * 0.55) * (1.0 - uCover * 0.9); // the disc (a paler moon at night)
        if (uNight > 0.0 && d.y > 0.0) {                                         // stars, twinkling a little
          vec3 sp = floor(d * 300.0); float st = fract(sin(dot(sp, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float star = step(0.9965, st) * smoothstep(0.02, 0.25, d.y) * (0.6 + 0.4 * sin(uTime * 3.0 + st * 90.0));
          sky += vec3(0.9, 0.93, 1.0) * star * uNight * (1.0 - uCover);
        }
        // clouds: a layer projected onto a plane above the camera, thinning toward the zenith and the horizon
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.15) * 0.05 + vec2(uTime * 0.0006, uTime * 0.0003);
          float n = fbm(uv);
          float cover = smoothstep(0.48 - 0.45 * uCover, 0.66 - 0.3 * uCover, n) * smoothstep(0.0, 0.08, d.y) * (1.0 - smoothstep(0.55 + 0.4 * uCover, 0.95 + 0.4 * uCover, d.y));
          float dens = smoothstep(0.52, 0.8, n);
          float lit = pow(toward, 2.2);
          vec3 cc = mix(mix(uC3, uC2, lit), mix(uC1, uC0, lit), 1.0 - dens * 0.7);  // bright fringes, darker cores
          cc += uSunColor * pow(sd, 12.0) * 0.6;                                  // silver lining near the sun
          sky = mix(sky, cc, cover * 0.92);
        }
        gl_FragColor = vec4(uLift + sky * uGrade * (vec3(1.0) - uLift), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  return { mesh, update: cam => mesh.position.copy(cam) };
}
