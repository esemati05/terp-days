// main.js: load the baked campus (data/umd.json; ?data=<name> for another), build the world in stages while the
// HTML loading bar moves, then show the title over a slow flyover and run the game.
import * as THREE from 'three';
import { makeHeightField, buildTerrain } from './terrain.js';
import { paintGround } from './ground.js';
import { applyUMDGIS } from './umdgis.js';
import { buildBuildings } from './buildings.js';
import { buildTrees } from './trees.js';
import { buildSky } from './sky.js';
import { createPlayer, input } from './player.js';
import { installDebug } from './debug.js';
import { LANDMARKS, buildLandmarks } from './landmarks/index.js';
import { buildUMD } from './landmarks/umd.js';
import { knoxData, buildKnox } from './landmarks/knox.js';
import { planMall, planTerrace, groundAreas, terraceAreas, surface, mallTrees, poolAt, straightenMallWalks, forecourts } from './landmarks/mallplan.js';
import { createGame } from './game/game.js';
import { createLeaves } from './leaves.js';
import { createMinimap } from './minimap.js';
import { installTouch } from './touch.js';
import { createShadows } from './shadows.js';
import { createNPCs } from './npcs.js';
import { createSplashes, createEmotes, createDebris } from './fx.js';
import { U } from './look.js';
import { createClock } from './daytime.js';
import { createExtras } from './extras.js';
import { createPerks } from './perks.js';
import { createNet } from './net.js';
import { createAccount } from './account.js';
import { createProgress } from './progress.js';
import { createFX } from './cosmetics.js';
import { createRaces } from './races.js';
import { createFood } from './food.js';
import { createInteriors } from './interiors.js';
import { createGameDay } from './gameday.js';
import { createPerksPlus } from './perksplus.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { buildRoads } from './roads.js';
import { createCelebrate } from './celebrate.js';
import { createEggs, EGG_SPOTS } from './eggs.js';
import { NET_URL } from './netconfig.js';
import { toPts, inside, area } from './geom.js';

const $ = id => document.getElementById(id);
const bar = (p, text) => { $('bar').style.transform = `scaleX(${p})`; if (text) $('status').textContent = text; };
const tick = () => new Promise(r => setTimeout(r, 0));
const fail = msg => { $('status').textContent = msg; $('loading').classList.add('error'); throw new Error(msg); };

async function load(name) {
  const res = await fetch(`data/${encodeURIComponent(name)}.json`).catch(() => null);
  if (!res || !res.ok) fail(`Could not load the campus map (data/${name}.json).`);
  const total = +res.headers.get('Content-Length') || 0, reader = res.body.getReader(), parts = [];
  for (let got = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    if (total) bar(0.4 * got / total);
  }
  return JSON.parse(await new Blob(parts).text());
}

async function main() {
  const canvas = $('view');
  if (!canvas.getContext('webgl2')) fail('This needs WebGL 2. Try a recent Chrome, Firefox or Safari.');
  const qs = new URLSearchParams(location.search), name = qs.get('data') || 'umd';
  bar(0.02, 'Raking the leaves…');
  const data = await load(name);
  const credits = data.credits || [];
  $('credit').textContent = [...(credits.some(c => c.includes('OpenStreetMap')) ? [] : ['© OpenStreetMap contributors']), ...credits, 'Campus paving, buildings, trees: UMD Facilities Management'].join(' · ');
  const slow = setTimeout(() => bar(0.6, 'Still building: a big campus takes a moment'), 12000);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: qs.has('debug') });
  const mobile = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.3, 9000);
  camera.layers.enable(1); // layer 1: drawn, but casts no shadow (sky, leaves, beams, fountain jets)
  const shadows = createShadows(renderer, mobile ? 1024 : 2048, mobile ? 100 : 140);
  renderer.getContext().canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('loading').classList.remove('done'); fail('The graphics card took a break. Reload the page to continue.'); });

  bar(0.45, 'Building McKeldin, brick by brick…'); await tick();
  const field = makeHeightField(data.terrain), { heightAt } = field;
  const plan = planMall(data, heightAt);
  data.mallPlan = plan;
  // UMD Facilities Management's campus GIS: exact paving, building outlines and the tree inventory (where it maps)
  const gis = name === 'umd' ? await fetch('data/umdgis.json').then(r => r.ok ? r.json() : null).catch(() => null) : null;
  const G = applyUMDGIS(data, gis);
  // LiDAR heights and roof wings for buildings the first bake missed (tools/extra_bake.py)
  const extra = name === 'umd' ? await fetch('data/umdextra.json').then(r => r.ok ? r.json() : null).catch(() => null) : null;
  if (extra) for (const b of data.buildings) {
    const e = extra[b.id]; if (!e) continue;
    if (String(b.id).startsWith('umd') || !b.h) { b.h = e.h; b.lv = Math.max(1, Math.round((e.h - 1.5) / 3.7)); }
    if (e.wings && !(b.wings && b.wings.length)) b.wings = e.wings;
  }
  data.gis = gis;
  if (G) { data.treesUMD = G.trees; const t = []; for (let i = 0; i < G.trees.length; i += 6) if (G.trees[i + 2] < 4) t.push(G.trees[i], G.trees[i + 1]); data.trees = t; window.__gis = G; }
  if (name === 'umd') knoxData(data);   // Knox Road as it is now (newer than the LiDAR and the OSM outlines)
  const buildings = buildBuildings(data, heightAt, new Set(Object.keys(LANDMARKS)));
  field.grade(buildings.records.filter(r => !r.style?.hidden && r.id !== plan?.mckId && !/McKeldin|Stadium|Tyser/i.test(r.name || '')));   // level each building's pad
  planTerrace(plan, buildings.records.find(r => r.id === plan?.mckId), heightAt);
  straightenMallWalks(data, plan);
  groundAreas(data, plan); terraceAreas(data, plan); forecourts(data, buildings.records);
  const walkOut = surface(plan, heightAt); // the walkable surface: terrain plus raised walks and terraces
  let indoorFloor = null; // set once the interiors exist: inside a building the room's floor replaces the terrain
  let knoxStair = null;
  const walkAt = (x, z) => indoorFloor?.(x, z) ?? knoxStair?.(x, z) ?? walkOut(x, z);

  bar(0.6, 'Laying the brick paths…'); await tick();
  const ground = paintGround(data, field, renderer);
  const terrainMesh = buildTerrain(field, ground.texture); scene.add(terrainMesh);
  const roads = buildRoads({ data, heightAt, mobile }); scene.add(roads.mesh);   // crisp roads, markings, crosswalks and concrete walks
  const landmarks = buildLandmarks(buildings.records, heightAt);
  const umd = buildUMD({ data, records: buildings.records, heightAt });
  if (umd.holes) umd.holes.forEach((h, i) => terrainMesh.children[0].material.uniforms.uHoles.value[i].set(...h));
  scene.add(buildings.group, landmarks.group, umd.mesh);
  if (name === 'umd') { const knox = buildKnox({ records: buildings.records, heightAt }); scene.add(knox.group); knoxStair = knox.stairAt; }
  if (umd.jetMesh) scene.add(umd.jetMesh);
  if (umd.waterMesh) scene.add(umd.waterMesh);
  for (const t of umd.texts || []) { t.layers.set(1); scene.add(t); }

  bar(0.8, 'Turning the leaves orange…'); await tick();
  const eggClear = [[EGG_SPOTS.cave[0] - 13, EGG_SPOTS.cave[1] - 13, EGG_SPOTS.cave[0] + 13, EGG_SPOTS.cave[1] + 13], [EGG_SPOTS.summit[0] - 3, EGG_SPOTS.summit[1] - 3, EGG_SPOTS.summit[0] + 3, EGG_SPOTS.summit[1] + 3], [EGG_SPOTS.cs[0] - 4, EGG_SPOTS.cs[1] - 4, EGG_SPOTS.cs[0] + 4, EGG_SPOTS.cs[1] + 4]];
  const trees = buildTrees(data, heightAt, buildings, ground, mallTrees(data, plan), umd.trees || [], (umd.clear || []).concat(eggClear));
  buildings.treePoints = trees.points;
  const sky = buildSky();
  const leaves = createLeaves(mobile ? 140 : 260);
  leaves.mesh.layers.set(1);
  scene.add(trees.group, sky.mesh, leaves.mesh);
  const day = createClock(sky.mesh); scene.add(day.rain);

  const player = createPlayer({ camera, dom: canvas, heightAt: walkAt, buildings });
  player.extraSolids.push(...umd.solids);
  scene.add(player.rig);
  // spawn on the Mall facing Testudo, or the nearest free point
  const T = umd.testudo, M = umd.place.mallCenter;
  const want = M ? [M[0] + (T.x - M[0]) * 0.55, M[1] + (T.z - M[1]) * 0.55] : [T.x + 10, T.z + 10];
  let spawn = want;
  for (let k = 0, a = 0; k < 400; k++, a += 0.7) {
    const r = k * 0.8, x = want[0] + Math.cos(a) * r, z = want[1] + Math.sin(a) * r;
    if (!buildings.grid.at(x, z).some(b => inside(b.rings, x, z)) && Math.hypot(x - T.x, z - T.z) > 6) { spawn = [x, z]; break; }
  }
  // a shared link (?spot=x,z,yaw) starts you where the sender was standing
  const spot = (qs.get('spot') || '').split(',').map(Number);
  if (spot.length === 3 && spot.every(Number.isFinite) && Math.abs(spot[0]) < 3000 && Math.abs(spot[1]) < 3000) spawn = [spot[0], spot[1]];
  player.go(...spawn);
  const toT = spot.length === 3 && Number.isFinite(spot[2]) ? spot[2] : Math.atan2(-(T.x - spawn[0]), -(T.z - spawn[1]));
  player.look(toT, -0.12); player.face(toT);

  const npcs = createNPCs({ scene, data, plan, walkAt, ground, buildings, mobile, testudo: T });
  const splashes = createSplashes(scene), emotes = createEmotes(scene), debris = createDebris(scene);
  const game = createGame({ scene, data, player, heightAt: walkAt, buildings, umd, spawn, npcs, emotes, splashes, poolAt: (x, z) => poolAt(plan, x, z) });
  const minimap = createMinimap(data, field, $('minimap'));
  scene.add(player.carGroup);
  const extras = createExtras({ scene, camera, canvas, renderNow: () => renderer.render(scene, camera), player, game, npcs, umd, emotes, day, leaves, mobile });
  const perks = createPerks({ player, game, npcs, emotes, camera, debug: { allPerks: qs.has('allperks') } });
  // your name on campus (title screen), remembered; multiplayer if a server is configured
  const nameEl = $('pname'); try { nameEl.value = localStorage.getItem('terpdays.name') || ''; } catch {}
  const getName = () => (nameEl.value || '').trim() || 'Terp';
  nameEl.addEventListener('change', () => { try { localStorage.setItem('terpdays.name', nameEl.value.trim()); } catch {} net.rename?.(); });
  nameEl.addEventListener('keydown', e => e.stopPropagation());
  const netUrl = qs.get('net') === 'off' ? '' : (qs.get('net') || NET_URL);   // ?net=off: play offline (tests)
  let net = null;
  const races = createRaces({ scene, camera, player, game, npcs, umd, plan, records: buildings.records, heightAt, url: netUrl, getName, perks });
  const food = createFood({ player, game, records: buildings.records, emotes });
  const interiors = createInteriors({ scene, player, game, records: buildings.records, heightAt: walkOut, food, avatar: player.avatar, mobile });
  indoorFloor = interiors.floorAt;
  const gameday = createGameDay({ scene, data, player, game, records: buildings.records, heightAt: walkOut, day, races, mobile, food });
  const perksPlus = createPerksPlus({ scene, camera, player, game, perks, day, gameday, interiors, npcs, emotes, mobile });
  player.setLookProvider(() => { const p = player.pos, out = []; for (const q of npcs.people) if (Math.abs(q.x - p.x) < 8 && Math.abs(q.z - p.z) < 8) out.push([q.x, (q.y ?? p.y) + 1.6, q.z]); return out; });
  const audio = createAudio({ player, game, day, ground, npcs, interiors, camera });
  const ui = createUI({ game, audio, touch: document.body.classList.contains('touch') });
  const celebrate = createCelebrate({ game, player, camera });
  // accounts, cosmetics, multiplayer, and the progression loop (after celebrate: they chain its hooks)
  const fx = createFX(scene);
  const account = createAccount({ game, url: netUrl, getName, net: { sendFx: (k, r) => net?.sendFx(k, r) } }); game.account = account;
  net = createNet({ scene, player, game, emotes, url: netUrl, getName, fx, account, room: (qs.get('room') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || null });
  const eggs = createEggs({ scene, player, game, heightAt: walkAt, records: buildings.records, interiors, day, emotes, camera });
  const progress = createProgress({ scene, renderer, camera, player, game, account, net, fx, records: buildings.records, interiors, getName, audio, eggs });
  installTouch(canvas);

  const named = data.areas.filter(a => a.name).map(a => ({ name: a.name, rings: a.rings.map(toPts) })).map(a => ({ ...a, size: Math.abs(area(a.rings[0])) })).sort((a, b) => a.size - b.size);
  let placeAt = 0, lastPlace = '';
  const place = t => {
    if (t - placeAt < 250) return; placeAt = t;
    const p = player.pos, b = buildings.grid.at(p.x, p.z).find(b => b.name && [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, c]) => inside(b.rings, p.x + a, p.z + c)));
    const n = b?.name || named.find(a => inside(a.rings, p.x, p.z))?.name || '';
    if (n !== lastPlace) { lastPlace = n; $('place').textContent = n; }
  };

  const resize = () => {
    const w = innerWidth || 1280, h = innerHeight || 800;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  // title flyover: the camera slowly circles Testudo and McKeldin
  let titleOn = !qs.has('play'), clock = 0;
  const orbit = new THREE.Vector3(T.x, T.y + 4, T.z), shadowCenter = new THREE.Vector3(), sunFlat = new THREE.Vector3(U.uSunDir.value.x, 0, U.uSunDir.value.z).normalize();
  const frame = dt => {
    clock += dt; U.uTime.value = clock;
    input.frozen = titleOn || !!document.querySelector('.modal.open');
    player.update(dt);
    if (titleOn) {
      const a = clock * 0.06 + 0.6, r = 38;
      camera.position.set(orbit.x + Math.sin(a) * r, orbit.y + 12 + Math.sin(clock * 0.1) * 3, orbit.z + Math.cos(a) * r);
      camera.lookAt(orbit);
    }
    extras.update(dt); perks.update(dt); net.update(dt, clock); races.update(dt, clock); if (!titleOn) food.update(dt); interiors.update(dt, clock); gameday.update(dt, clock); perksPlus.update(dt, clock); audio.update(dt); celebrate.update(); eggs.update(dt, clock); progress.update(dt, clock);
    U.uWet.value = day.clock.weather === 'drizzle' ? Math.min(1, U.uWet.value + dt / 25) : Math.max(0, U.uWet.value - dt / 90);   // streets get wet, then dry if (interiors.inside) day.rain.visible = false;
    const fc = extras.photoCam() || window.toolkit?.freeCam;
    if (fc) { camera.position.set(...fc.pos); camera.lookAt(...fc.at); }
    sky.update(camera.position); trees.update(camera.position);
    leaves.update(dt, clock, camera.position, walkAt);
    npcs.update(dt, player.pos); splashes.update(dt); emotes.update(dt, w => w.head);
    const ps = player.state;
    if (ps.turbo && ps.speed > 4 && ps.ground) { const bx = Math.sin(ps.yaw), bz = Math.cos(ps.yaw); debris.kick(player.pos.x + bx * 0.5, player.pos.y + 0.1, player.pos.z + bz * 0.5, bx, bz, 3); }
    debris.update(dt);
    if (!titleOn) { game.update(dt, clock); place(performance.now()); minimap.draw(player.pos.x, player.pos.z, player.state.camYaw, player.state.yaw, game.markers()); }
    sunFlat.set(U.uSunDir.value.x, 0, U.uSunDir.value.z).normalize();
    shadowCenter.copy(titleOn ? orbit : player.pos).addScaledVector(sunFlat, 35); // reach toward the sun for long casters
    if (U.uShadowOn.value > 0.5) shadows.update(scene, shadowCenter);
    renderer.render(scene, camera);
  };
  const info = { name, buildings: buildings.stats, landmarks: { ...landmarks.stats, umdTriangles: umd.triangles, found: Object.fromEntries(Object.entries(umd.place).map(([k, v]) => [k, v?.name || (Array.isArray(v) ? v.map(Math.round) : null)])) }, trees: trees.stats, testudo: [T.x, T.z].map(Math.round), spawn: spawn.map(Math.round) };
  installDebug({ renderer, frame, player, heightAt, info });
  window.toolkit.game = game; window.toolkit.day = day; window.toolkit.extras = extras; window.toolkit.perks = perks; window.toolkit.net = net; window.toolkit.races = races; window.toolkit.food = food; window.toolkit.interiors = interiors; window.toolkit.gameday = gameday; window.toolkit.perksPlus = perksPlus; window.toolkit.audio = audio; window.toolkit.ui = ui; window.toolkit.celebrate = celebrate; window.toolkit.eggs = eggs; Object.assign(window.toolkit, { account, progress, fx, net }); window.toolkit.U = U; window.toolkit.roads = roads.stats; window.toolkit.buildings = buildings; window.toolkit.field = field; window.toolkit.umd = umd; window.toolkit.npcs = npcs; window.toolkit.plan = plan; window.toolkit.splashes = splashes; window.toolkit.emotes = emotes;
  window.toolkit.start = () => startPlay();
  // Match a Google Earth web camera (…/@lat,lon,alt a,dist d,fov y,heading h,tilt t) for side-by-side comparisons.
  window.toolkit.earth = (lat, lon, dist, heading, tilt, fovY = 35, lift = 0) => {
    const kx = 111320 * Math.cos(data.center[0] * Math.PI / 180), kz = 110574;
    const tx = (lon - data.center[1]) * kx, tz = -(lat - data.center[0]) * kz, ty = heightAt(tx, tz) + lift;
    const h = heading * Math.PI / 180, t = tilt * Math.PI / 180, r = dist * Math.sin(t);
    window.toolkit.freeCam = { pos: [tx - Math.sin(h) * r, ty + dist * Math.cos(t), tz + Math.cos(h) * r], at: [tx, ty, tz] };
    camera.fov = fovY; camera.updateProjectionMatrix(); window.toolkit.lockFov = true;
  };
  console.info('built', info);

  function startPlay() {
    titleOn = false; $('title').classList.add('hide');
    document.querySelectorAll('.hud').forEach(h => h.style.visibility = '');
    game.welcome();
    if (!mobile) canvas.requestPointerLock?.();
  }
  document.querySelectorAll('.hud').forEach(h => { if (titleOn) h.style.visibility = 'hidden'; });
  $('credit').style.visibility = '';
  $('play').onclick = startPlay;
  $('howbtn').onclick = () => $('how').classList.toggle('show');
  if (!titleOn) startPlay();

  let last = performance.now();
  renderer.setAnimationLoop(t => { frame(Math.max(0, Math.min(0.1, (t - last) / 1000))); last = t; });
  clearTimeout(slow);
  bar(1, '');
  $('loading').classList.add('done');
}

main().catch(e => { console.error(e); if (!$('loading').classList.contains('error')) fail(`Something went wrong: ${e.message}`); });
