// look.js: THE place to make the campus yours.
//
// Everything visual comes from the one `palette` object below and the two shader chunks after it (two-tone light,
// fog). The defaults are a deliberately neutral "clay model": warm white walls, pale grey roofs, soft green ground,
// light blue sky. They exist so the starter renders; they are not a style. Before you ship, replace them with the
// look your campus's own people describe (see README "Make it yours"): wall and roof colours researched from photos,
// a sky and light that match the mood, maybe a different shade model entirely.
//
// Colours are sRGB hex here; THREE.Color converts them to linear for the shaders, and every material ends with the
// same fog() call so nothing pops out at distance.
import * as THREE from 'three';

export const palette = {
  // UMD: Georgian red brick, cream trim, dark slate roofs (DESIGN.md)
  wall: '#9a4a36',        // red brick; each building jitters a little around this
  wallJitter: 0.035,
  roof: '#aeaba4',        // flat roofs: pale membrane (Google Earth)
  roofPitched: '#58616b', // blue-grey slate (Google Earth)
  trim: '#ede3cf',        // cream cornices, sills, window frames
  base: '#7d3b2c',        // darker brick water table
  glass: '#3c4a52',       // window glass, slightly teal
  mortar: '#c9b9a3',
  // ground paint: tired autumn lawns, brick walks, asphalt
  ground: '#87914f', grass: '#7e9447', park: '#7a9145', wood: '#6f7f3c', pitch: '#6f9a45',
  water: '#3d5a6b', path: '#cfc5b2', road: '#6d6863', steps: '#bfb4a2', paving: '#8f8a83', concrete: '#d4cab7', brick: '#a4563f', plaza: '#d2b49c',
  leaves: ['#b8432f', '#d9772b', '#e3b23c', '#c9562b', '#9e3324', '#e8a33a'],
  // trees: fall crowns (most turned, a few still green); hue/value jittered per tree
  crowns: ['#b8432f', '#d9772b', '#e3b23c', '#c9562b', '#e0952f', '#a8392a', '#6e8b3d', '#d6a33a'],
  conifer: '#3f5f3b', trunk: '#4f3b2e',
  clouds: ['#ffb26b', '#f28a5b', '#b9798a', '#6f6f93'], // lit edge -> core -> shadowed underside -> away from the sun
  // the player
  body: '#b23a2e', accent: '#2b2b2f', skin: '#d9a47e', jeans: '#3d5476', shoe: '#efe9df',
  // sky and light: late-October afternoon, low warm sun
  skyTop: '#4f78ad', skyMid: '#c9a9a4', horizon: '#f0c08e', horizonSun: '#ffb466', sun: '#ffc27a',
  sunElevation: 10, sunAzimuth: 248,      // degrees; golden hour, low sun in the WSW
  sunTint: [1.18, 0.86, 0.58],            // golden-hour light
  shadeMul: [0.42, 0.42, 0.60],           // cool violet-blue shade, hue kept
  bounce: [0.12, 0.07, 0.03],             // warm bounce off leaf-covered ground
  fog: [0.0005, 0.00012, 1 / 40, 0.85],   // soft golden haze
  fogDesat: 0.12,
  grade: [1.04, 0.98, 0.90],              // final warm grade
  lift: [0.035, 0.025, 0.03],             // lifted blacks (film look)
};

const v3 = a => new THREE.Vector3(...a);
const lin = hex => new THREE.Color(hex);
const sunDir = () => {
  const e = THREE.MathUtils.degToRad(palette.sunElevation), a = THREE.MathUtils.degToRad(palette.sunAzimuth);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); // -z is north
};

// Shared uniforms: every material spreads these in, so changing one value here changes the whole world.
export const U = {
  uSunDir: { value: sunDir() }, uSunTint: { value: v3(palette.sunTint) }, uShadeMul: { value: v3(palette.shadeMul) },
  uBounce: { value: v3(palette.bounce) }, uHorizon: { value: lin(palette.horizon) }, uHorizonSun: { value: lin(palette.horizonSun) },
  uFog: { value: new THREE.Vector4(...palette.fog) }, uFogDesat: { value: palette.fogDesat },
  uGrade: { value: v3(palette.grade) }, uLift: { value: v3(palette.lift) }, uTime: { value: 0 }, uWet: { value: 0 },
  uShadowMap: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowTexel: { value: 1 / 2048 },
  uNight: { value: 0 }, uSkyTop: { value: lin(palette.skyTop) }, uSkyMid: { value: lin(palette.skyMid) }, uSunColor: { value: lin(palette.sun) },
};

// Two-tone lighting. One sun; each fragment is lit or in shade with a tight terminator. Shade multiplies the
// surface's own colour (it keeps its hue: red stays red, grass stays green) and never gets brighter than ~60% of lit.
// There are no shadow maps in the starter; `shadow` is there so you can plug one in (0 = in cast shadow, 1 = lit).
export const LIGHT = /* glsl */`
uniform vec3 uSunDir, uSunTint, uShadeMul, uBounce;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
uniform sampler2D uShadowMap; uniform mat4 uShadowMatrix; uniform float uShadowOn, uShadowTexel;
// 1 = lit, 0 = in a cast shadow. Depth from the sun's orthographic shadow camera, 3x3 PCF, faded at the map's edge.
float shadowAt(vec3 wp, vec3 n) {
  if (uShadowOn < 0.5) return 1.0;
  float g = 1.0 - clamp(dot(n, uSunDir), 0.0, 1.0);          // grazing light needs more offset
  vec4 c = uShadowMatrix * vec4(wp + n * (0.15 + 0.9 * g), 1.0);
  vec3 p = c.xyz / c.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  float s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
    s += step(p.z - 0.0006 - 0.0012 * g, texture2D(uShadowMap, p.xy + vec2(i, j) * uShadowTexel).r);
  vec2 e = min(p.xy, 1.0 - p.xy);
  return mix(1.0, s / 9.0, smoothstep(0.0, 0.06, min(e.x, e.y)));
}
vec3 twoTone(vec3 albedo, vec3 n, float shadow) {
  float ndl = dot(n, uSunDir);
  float lit = smoothstep(-0.05, 0.12, ndl) * shadow;
  float wall = 1.0 - abs(n.y);
  vec3 sun = albedo * uSunTint;
  vec3 form = albedo * mix(uShadeMul, vec3(0.80, 0.80, 0.86), 0.6) + albedo * uBounce * wall; // turned away: sees sky
  vec3 castShade = albedo * uShadeMul + albedo * uBounce * wall * 0.5;                            // in a cast shadow
  vec3 shade = ndl < 0.0 ? form : castShade;
  shade *= min(1.0, 0.6 * luma(sun) / max(luma(shade), 1e-4));
  sun *= mix(1.0, mix(0.82, 1.0, clamp(ndl, 0.0, 1.0)), wall); // two sunlit faces of a box still differ
  return mix(shade, sun, lit);
}`;

// Fog to the horizon colour: exponential distance fog plus analytic height fog, capped so far silhouettes survive.
// The fog colour is the sky's horizon colour in the view direction, so terrain melts into the sky dome (sky.js).
export const FOG = /* glsl */`
uniform vec3 uHorizon, uHorizonSun, uGrade, uLift; uniform vec4 uFog; uniform float uFogDesat;
vec3 horizonColor(vec3 dir) {
  vec2 d = normalize(dir.xz + 1e-5), s = normalize(uSunDir.xz + 1e-5);
  return mix(uHorizon, uHorizonSun, pow(max(dot(d, s), 0.0), 4.0));
}
vec3 fog(vec3 col, vec3 wp) {
  vec3 v = wp - cameraPosition; float d = length(v), k = uFog.z;
  float fd = 1.0 - exp(-uFog.x * d);
  float hi = abs(v.y) > 0.01 ? (exp(-k * cameraPosition.y) - exp(-k * wp.y)) / (k * v.y) * d : exp(-k * cameraPosition.y) * d;
  float f = min(1.0 - (1.0 - fd) * exp(-uFog.y * max(hi, 0.0)), uFog.w);
  col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), uFogDesat * f);
  col = mix(col, horizonColor(v / max(d, 1e-3)), f);
  return uLift + col * uGrade * (vec3(1.0) - uLift); // warm, slightly faded film grade
}`;

// One shared material for anything coloured per vertex (trees, the player, hand-built landmarks). Instanced meshes
// with instance colours multiply them in where the vertex attribute aTint says so. Share it: a new ShaderMaterial
// per object costs a program switch.
export function solidMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...U },
    vertexColors: true,
    vertexShader: /* glsl */`
      varying vec3 vCol, vN, vWorld;
      #ifdef USE_INSTANCING_COLOR
      attribute float aTint; // how much the per-instance colour applies (trees: crown 1, trunk 0)
      #endif
      void main() {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
        m = m * instanceMatrix;
        #endif
        vCol = color;
        #ifdef USE_INSTANCING_COLOR
        vCol *= mix(vec3(1.0), instanceColor, aTint);
        #endif
        vec4 wp = m * vec4(position, 1.0); vWorld = wp.xyz;
        vN = normalize(mat3(m) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`${LIGHT}${FOG}
      varying vec3 vCol, vN, vWorld;
      void main() {
        vec3 nn = normalize(vN);
        gl_FragColor = vec4(fog(twoTone(vCol, nn, shadowAt(vWorld, nn)), vWorld), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// Paint a geometry with one colour as a vertex attribute (so differently coloured parts can be merged into one mesh).
export function paint(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
