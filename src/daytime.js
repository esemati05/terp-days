// daytime.js: the clock. A keyframed table of sky, light and fog by hour, interpolated, plus the sun's path for
// College Park in late October. Night is deep blue carried by warm windows and lamps, never black.
// clock.mode: 'golden' holds 4:20 pm (the default look); 'running' advances one game hour every `minutesPerHour`.
import * as THREE from 'three';
import { U } from './look.js';

const K = [ // hour, skyTop, skyMid, horizon, horizonSun, sun, sunTint, shadeMul, bounce, fogDist, night, clouds[lit, core, under, away]
  [0.0, '#081429', '#14223f', '#22304e', '#2a3656', '#9fb4dc', [0.22, 0.27, 0.42], [0.20, 0.24, 0.38], [0.02, 0.02, 0.03], 0.0007, 1.0, ['#3a4566', '#2b3452', '#20283f', '#1a2136']],
  [5.6, '#0b1a33', '#1b2a4a', '#2b3552', '#3a3a5a', '#9fb4dc', [0.25, 0.30, 0.45], [0.22, 0.26, 0.40], [0.02, 0.02, 0.03], 0.0007, 1.0, ['#3a4566', '#2b3452', '#20283f', '#1a2136']],
  [6.9, '#3a4f7a', '#b08aa0', '#f0a880', '#ffb070', '#ffc58a', [1.10, 0.72, 0.52], [0.36, 0.36, 0.52], [0.10, 0.06, 0.04], 0.0006, 0.35, ['#ffb27a', '#e88a6a', '#9a7090', '#5f5f86']],
  [8.2, '#5f8fc4', '#b9cfe0', '#e8e0d0', '#f6dcb0', '#fff0d0', [1.06, 0.98, 0.88], [0.50, 0.53, 0.67], [0.10, 0.08, 0.05], 0.0004, 0.0, ['#ffffff', '#eef0f4', '#c9cfda', '#b4bccb']],
  [12.6, '#4f86c6', '#a8c6e2', '#e3e6e2', '#f2eadb', '#fff7e2', [1.05, 1.00, 0.94], [0.55, 0.58, 0.70], [0.09, 0.07, 0.05], 0.00035, 0.0, ['#ffffff', '#f2f4f7', '#d2d8e2', '#bcc4d2']],
  [15.2, '#5584bd', '#b8bfd0', '#eed6b4', '#fbcf98', '#ffe0b0', [1.10, 0.94, 0.74], [0.46, 0.47, 0.63], [0.11, 0.07, 0.04], 0.00045, 0.0, ['#fff0d8', '#f0d9c4', '#c4aeb6', '#9ea0b8']],
  [16.3, '#4f78ad', '#c9a9a4', '#f0c08e', '#ffb466', '#ffc27a', [1.18, 0.86, 0.58], [0.42, 0.42, 0.60], [0.12, 0.07, 0.03], 0.0005, 0.0, ['#ffb26b', '#f28a5b', '#b9798a', '#6f6f93']],
  [17.6, '#3c5585', '#d08a7a', '#f59a5a', '#ff8a3a', '#ff9a50', [1.20, 0.64, 0.38], [0.38, 0.34, 0.52], [0.12, 0.06, 0.03], 0.0006, 0.25, ['#ff9a5a', '#e0705a', '#9a5a7a', '#4f4f78']],
  [18.5, '#1c2c55', '#4e4f78', '#8a6a7a', '#c07060', '#d08a70', [0.55, 0.44, 0.55], [0.28, 0.30, 0.48], [0.05, 0.04, 0.04], 0.0007, 0.75, ['#8a6a86', '#6a5a7a', '#3f3f60', '#2a3050']],
  [20.0, '#0b1a33', '#1b2a4a', '#2b3552', '#3a3a5a', '#9fb4dc', [0.25, 0.30, 0.45], [0.22, 0.26, 0.40], [0.02, 0.02, 0.03], 0.0007, 1.0, ['#3a4566', '#2b3452', '#20283f', '#1a2136']],
  [24.0, '#081429', '#14223f', '#22304e', '#2a3656', '#9fb4dc', [0.22, 0.27, 0.42], [0.20, 0.24, 0.38], [0.02, 0.02, 0.03], 0.0007, 1.0, ['#3a4566', '#2b3452', '#20283f', '#1a2136']],
];
const C = hex => new THREE.Color(hex);
const keys = K.map(k => ({ h: k[0], top: C(k[1]), mid: C(k[2]), hor: C(k[3]), hsun: C(k[4]), sun: C(k[5]), tint: new THREE.Vector3(...k[6]), shade: new THREE.Vector3(...k[7]), bounce: new THREE.Vector3(...k[8]), fog: k[9], night: k[10], clouds: k[11].map(C) }));

// The sun over College Park in late October: up ~7:20, down ~18:10, ~40 deg at its highest. At night a moon
// stands in for it (low, cool light) so shadows and two-tone shading keep working.
export function sunAt(hour) {
  const rise = 7.3, set = 18.15;
  if (hour > rise - 0.4 && hour < set + 0.4) {
    const k = (hour - rise) / (set - rise);
    const el = Math.max(2, Math.sin(Math.PI * Math.min(1, Math.max(0, k))) * 40);
    const az = 108 + 144 * k; return { el, az, moon: false };
  }
  return { el: 34, az: 160, moon: true };
}

export function createClock(skyMesh) {
  const clock = { hour: 16.3, mode: 'golden', minutesPerHour: 2, night: 0, weather: 'clear' };
  const cu = skyMesh.material.uniforms, tmp = new THREE.Vector3();
  const lerpKey = h => {
    let i = 0; while (i + 1 < keys.length - 1 && keys[i + 1].h <= h) i++;
    const a = keys[i], b = keys[i + 1], t = (h - a.h) / Math.max(1e-3, b.h - a.h);
    return { a, b, t: Math.min(1, Math.max(0, t)) };
  };
  function apply() {
    const { a, b, t } = lerpKey(clock.hour), mixC = (x, y) => x.clone().lerp(y, t), mixV = (x, y) => x.clone().lerp(y, t);
    U.uSkyTop.value.copy(mixC(a.top, b.top)); U.uSkyMid.value.copy(mixC(a.mid, b.mid));
    U.uHorizon.value.copy(mixC(a.hor, b.hor)); U.uHorizonSun.value.copy(mixC(a.hsun, b.hsun)); U.uSunColor.value.copy(mixC(a.sun, b.sun));
    U.uSunTint.value.copy(mixV(a.tint, b.tint)); U.uShadeMul.value.copy(mixV(a.shade, b.shade)); U.uBounce.value.copy(mixV(a.bounce, b.bounce));
    U.uFog.value.x = a.fog + (b.fog - a.fog) * t;
    clock.night = a.night + (b.night - a.night) * t; U.uNight.value = clock.night;
    ['uC0', 'uC1', 'uC2', 'uC3'].forEach((k, i) => cu[k] && cu[k].value.copy(mixC(a.clouds[i], b.clouds[i])));
    const s = sunAt(clock.hour), e = THREE.MathUtils.degToRad(s.el), az = THREE.MathUtils.degToRad(s.az);
    tmp.set(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e));
    U.uSunDir.value.copy(tmp);
    cu.uMoon.value = s.moon ? 1 : 0;
    // weather over the top of the hour's look
    const w = clock.weather; let cover = 0;
    if (w === 'drizzle' || w === 'fog') {
      const grey = v => { const l = (v.x + v.y + v.z) / 3; v.set(v.x * 0.35 + l * 0.65, v.y * 0.35 + l * 0.65, v.z * 0.35 + l * 0.65); };
      grey(U.uSunTint.value); U.uSunTint.value.multiplyScalar(w === 'fog' ? 0.78 : 0.72);
      grey(U.uShadeMul.value); U.uShadeMul.value.multiplyScalar(1.15); U.uShadeMul.value.min(U.uSunTint.value.clone().multiplyScalar(0.85));
      for (const u of [U.uSkyTop.value, U.uSkyMid.value, U.uHorizon.value, U.uHorizonSun.value]) { const l = (u.r + u.g + u.b) / 3; u.lerp(new THREE.Color(l * 0.95, l * 0.97, l * 1.02), 0.75); }
      U.uSunColor.value.multiplyScalar(0.3);
      cover = 1; U.uFog.value.x *= w === 'fog' ? 9 : 2.6;
      ['uC0', 'uC1', 'uC2', 'uC3'].forEach((k, i) => { const c = cu[k].value, l = (c.r + c.g + c.b) / 3; c.lerp(new THREE.Color(l, l, l * 1.03), 0.85).multiplyScalar([1, 0.92, 0.78, 0.7][i]); });
    } else if (w === 'breezy') cover = 0.35;
    cu.uCover.value = cover;
    U.uShadowOn.value = clock.shadowsWanted !== false && w !== 'fog' && w !== 'drizzle' ? 1 : 0;
  }
  function update(dt) {
    if (clock.mode === 'running') { clock.hour = (clock.hour + dt / (clock.minutesPerHour * 60)) % 24; apply(); }
  }
  // rain: short streaks in a box round the camera, wrapped as you move
  const N = 1400, rainGeo = new THREE.BufferGeometry(), rp = new Float32Array(N * 6), seeds = [];
  for (let i = 0; i < N; i++) seeds.push([Math.random() * 40 - 20, Math.random() * 18, Math.random() * 40 - 20]);
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#c9d2dc', transparent: true, opacity: 0.45 }));
  rain.frustumCulled = false; rain.layers.set(1); rain.visible = false;
  function rainUpdate(dt, cam) {
    rain.visible = clock.weather === 'drizzle'; if (!rain.visible) return;
    for (let i = 0; i < N; i++) {
      const s2 = seeds[i]; s2[1] -= dt * 9; if (s2[1] < -4) s2[1] += 22;
      let x = s2[0] - ((cam.x % 40) + 40) % 40, z = s2[2] - ((cam.z % 40) + 40) % 40; x = ((x + 20) % 40 + 40) % 40 - 20; z = ((z + 20) % 40 + 40) % 40 - 20;
      const X = cam.x + x, Y = cam.y + s2[1] - 6, Z = cam.z + z;
      rp[i * 6] = X; rp[i * 6 + 1] = Y; rp[i * 6 + 2] = Z; rp[i * 6 + 3] = X + 0.05; rp[i * 6 + 4] = Y + 0.45; rp[i * 6 + 5] = Z + 0.02;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  function setWeather(w) { clock.weather = w; apply(); }
  function set(mode, hour) { clock.mode = mode; if (hour != null) clock.hour = hour; else if (mode === 'golden') clock.hour = 16.3; apply(); }
  apply();
  return { clock, update, set, apply, setWeather, rain, rainUpdate, label: () => { const h = Math.floor(clock.hour), m = Math.floor((clock.hour - h) * 60); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; } };
}
