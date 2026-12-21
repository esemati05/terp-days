// perksplus.js: the perks from Super Senior up: Teleporter, Weather Wand, Golden Shell, Bottomless Coffee,
// TA Megaphone, Research Drone, Tenure, Dean's Fireworks, Snow Day, Legend Aura. Plus the ✨ panel that lists
// every perk with the level that unlocks it (phones use it to fire the active ones).
import * as THREE from 'three';
import { PERKS } from './perks.js';
import { LEVELS } from './game/config.js';

const $ = id => document.getElementById(id);

export function createPerksPlus({ scene, camera, player, game, perks, day, gameday, interiors, npcs, emotes, mobile }) {
  const S = game.state, has = id => perks.has(id), modalOpen = () => !!document.querySelector('.modal.open');
  // ------------------------------------------------------------------ the ✨ panel
  function panel() {
    game.open('perkspanel');
    const lv = Math.max(game.level().idx, (game.state.prestige || 0) > 0 ? 13 : 0);
    $('perks-list').innerHTML = PERKS.map(p => {
      const got = has(p.id ?? '_') || lv >= p.lv, act = p.key && got, key = p.key ? p.key.replace('Key', '') : '';
      return `<div class="perkrow ${got ? 'got' : 'locked'}"><span class="pi">${got ? p.icon : '🔒'}</span><div><b>${p.name}</b><span class="hint">${LEVELS[p.lv]?.name || ''}${p.passive && got ? ' · always on' : ''}</span><p>${p.text}</p></div>${act ? `<button data-use="${p.id}" class="primary">Use${mobile ? '' : ` <small>${key}</small>`}</button>` : ''}</div>`;
    }).join('');
    $('perks-list').querySelectorAll('[data-use]').forEach(b => b.onclick = () => { game.closeAll(); use(b.dataset.use); });
  }
  $('btn-perks').onclick = () => $('perkspanel').classList.contains('open') ? game.closeAll() : panel();
  $('perkspanel').querySelector('.close').onclick = () => game.closeAll();
  const USE = { tele: () => teleMenu(), wand: () => wand(), mega: () => mega(), drone: () => drone(), fire: () => fire(), snow: () => snowDay(), radar: () => perks.radar(), anki: () => perks.anki(), car: () => perks.car() };
  function use(id) { if (!has(id)) return; USE[id]?.(); }
  addEventListener('keydown', e => {
    if (e.repeat || modalOpen() || e.target?.tagName === 'INPUT') return;
    const p = PERKS.find(q => q.key === e.code && USE[q.id] && !['radar', 'anki', 'car'].includes(q.id));
    if (p) { if (has(p.id)) use(p.id); else game.toast(`🔒 ${p.name} unlocks at ${LEVELS[p.lv]?.name}.`); }
  });
  // ------------------------------------------------------------------ Testudo Teleporter
  function spots() {
    const list = [['🐢 Testudo, McKeldin Mall', ...game.markers().testudo, 6]];
    for (const d of interiors.doors) list.push([`🚪 ${interiors.rooms[d.id].name}`, d.x + d.nx * 3, d.z + d.nz * 3]);
    const [cx, cz] = gameday.center; list.push(['🏈 Maryland Stadium (field)', cx, cz]);
    list.push(['🏀 Xfinity Center', gameday.ftDoor[0], gameday.ftDoor[1] + 4]);
    list.push(['⛪ Memorial Chapel', 184, 313], ['⚽ La Plata fields', -250, -600], ['💻 Iribe Center', 545, -205], ['⛲ The Mall fountain', 0, 100]);
    return list;
  }
  function teleMenu() {
    game.open('perkspanel');
    $('perks-list').innerHTML = `<h3>🌀 Testudo Teleporter</h3><div class="telelist">${spots().map(([n], i) => `<button data-t="${i}">${n}</button>`).join('')}</div>`;
    $('perks-list').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const s = spots()[+b.dataset.t]; game.closeAll(); teleport(s); });
  }
  function teleport([name, x, z, back = 0]) {
    if (interiors.inside) interiors.leave();
    if (player.driving) perks.car(false);
    const f = $('fade'); f.classList.add('on'); game.titleCard?.(name.replace(/^\S+ /, ''), 'Teleporting to');
    setTimeout(() => { player.stand?.(); player.go(x, z + back); f.classList.remove('on'); game.toast(`🌀 Teleported: ${name.replace(/^\S+ /, '')}`); S.teleports = (S.teleports || 0) + 1; game.save(); }, 400);
  }
  // ------------------------------------------------------------------ Weather Wand
  const SKIES = [['golden', null, 'clear', '🌅 Golden hour'], ['golden', null, 'drizzle', '🌧️ Rain'], ['fixed', 12.5, 'clear', '☀️ Noon'], ['fixed', 21.5, 'clear', '🌙 Night'], ['fixed', 6.8, 'clear', '🌄 Sunrise']];
  let sky = 0;
  function wand() {
    sky = (sky + 1) % SKIES.length; const [m, h, w, label] = SKIES[sky];
    day.set(m, h ?? undefined); day.setWeather(w); game.toast(`🌦️ ${label}`);
    emotes.show({ get head() { return [player.pos.x, player.pos.y + 1.9, player.pos.z]; } }, 'emoji:✨');
  }
  // ------------------------------------------------------------------ TA Megaphone
  let megaAt = -1e9;
  function mega() {
    const now = performance.now(), p = player.pos;
    const near = npcs.people.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < 30).slice(0, 9);
    for (const [i, q] of near.entries()) setTimeout(() => emotes.show(q, ['emoji:👏', 'emoji:🙌', 'heart', 'emoji:📣', 'wow'][i % 5]), i * 120);
    emotes.show({ get head() { return [player.pos.x, player.pos.y + 1.9, player.pos.z]; } }, 'emoji:📣');
    if (!near.length) { game.toast('📣 Nobody around to hear you.'); return; }
    if (now - megaAt > 120000) { megaAt = now; game.gain(5, `${near.length} students cheered`); } else game.toast(`📣 ${near.length} students cheer for you!`);
  }
  // ------------------------------------------------------------------ Research Drone (a high chase camera)
  let droneOn = false, droneYaw = 0; const dpos = new THREE.Vector3();
  function drone(on = !droneOn) { droneOn = on; game.toast(on ? '🛸 Drone up. U to land it.' : '🛸 Drone landed.'); if (on) { droneYaw = player.state.camYaw; dpos.copy(camera.position); } }
  // ------------------------------------------------------------------ Dean's Fireworks
  let fireAt = -1e9;
  function fire() {
    const now = performance.now(); if (now - fireAt < 6000) return; fireAt = now;
    const p = player.pos; for (let i = 0; i < 7; i++) setTimeout(() => gameday.launchAt(p.x + (Math.random() - 0.5) * 50, p.z + (Math.random() - 0.5) * 50, p.y), i * 420);
    game.toast("🎆 The Dean's fireworks!");
  }
  // ------------------------------------------------------------------ Snow Day
  const SN = mobile ? 1200 : 3000, snowGeo = new THREE.BufferGeometry(), snowPos = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) snowPos.set([(Math.random() - 0.5) * 120, Math.random() * 60, (Math.random() - 0.5) * 120], i * 3);
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const flake = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.35, map: flake, transparent: true, depthWrite: false, fog: false })); snow.visible = false; snow.frustumCulled = false; snow.layers.set(1); scene.add(snow);
  function snowDay(on = !snow.visible) { snow.visible = on; game.toast(on ? '❄️ SNOW DAY! Classes are cancelled.' : '❄️ Snow day called off.'); if (on) day.setWeather('clear'); }
  // ------------------------------------------------------------------ Golden Shell trail and the Legend aura
  const GN = 260, gGeo = new THREE.BufferGeometry(), gPos = new Float32Array(GN * 3), gLife = new Float32Array(GN), gVel = new Float32Array(GN * 3);
  for (let i = 0; i < GN; i++) gPos[i * 3 + 1] = -9999;
  gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
  const gold = new THREE.Points(gGeo, new THREE.PointsMaterial({ size: 0.12, map: flake, color: '#ffd54a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); gold.frustumCulled = false; gold.layers.set(1); scene.add(gold);
  let gNext = 0, emitAcc = 0;
  const emit = (x, y, z, vx, vy, vz, life) => { const i = gNext; gNext = (gNext + 1) % GN; gPos.set([x, y, z], i * 3); gVel.set([vx, vy, vz], i * 3); gLife[i] = life; };
  // ------------------------------------------------------------------ per frame
  function update(dt, t) {
    const st = player.state, p = player.pos;
    // passives
    st.flyMult = has('gold') ? 1.4 : 1;
    st.walkMult = has('coffee') ? 1.1 : 1;
    st.coffeeMult = has('coffee') ? 2 : 1;
    game.xpMult = has('legend') ? 1.5 : has('tenure') ? 1.25 : 1;
    // golden trail while flying; the Legend's aura always
    emitAcc += dt;
    if (emitAcc > 0.03) {
      emitAcc = 0;
      if (has('gold') && player.flying) for (let k = 0; k < 3; k++) emit(p.x + (Math.random() - 0.5) * 1.6, p.y + 0.9 + (Math.random() - 0.5) * 0.6, p.z + (Math.random() - 0.5) * 1.6, 0, -0.4, 0, 1.4);
      if (has('legend') && !player.flying && !interiors.inside) { const a = Math.random() * 6.283; emit(p.x + Math.cos(a) * 0.7, p.y + 0.1, p.z + Math.sin(a) * 0.7, 0, 0.9 + Math.random() * 0.6, 0, 1.6); }
    }
    for (let i = 0; i < GN; i++) { if (gLife[i] <= 0) continue; gLife[i] -= dt; const j = i * 3; if (gLife[i] <= 0) { gPos[j + 1] = -9999; continue; } gPos[j] += gVel[j] * dt; gPos[j + 1] += gVel[j + 1] * dt; gPos[j + 2] += gVel[j + 2] * dt; }
    gGeo.attributes.position.needsUpdate = true;
    // snow falls round the camera, wrapping in a 120 m box
    if (snow.visible) {
      const c = camera.position;
      for (let i = 0; i < SN; i++) { const j = i * 3; snowPos[j + 1] -= dt * (1.4 + (i % 7) * 0.12); snowPos[j] += Math.sin(t * 0.7 + i) * dt * 0.4;
        if (snowPos[j + 1] < c.y - 25) snowPos[j + 1] += 60;
        if (snowPos[j] - c.x > 60) snowPos[j] -= 120; if (snowPos[j] - c.x < -60) snowPos[j] += 120;
        if (snowPos[j + 2] - c.z > 60) snowPos[j + 2] -= 120; if (snowPos[j + 2] - c.z < -60) snowPos[j + 2] += 120; }
      snowGeo.attributes.position.needsUpdate = true;
      if (interiors.inside) snow.visible = false;
    }
    // the drone: hovers high behind you, drifting to follow, looking down at you
    if (droneOn) {
      if (interiors.inside) { droneOn = false; return; }
      droneYaw += (st.camYaw - droneYaw) * Math.min(1, dt * 1.2);
      const want = new THREE.Vector3(p.x + Math.sin(droneYaw) * 26, p.y + 30 + Math.sin(t * 0.8) * 1.2, p.z + Math.cos(droneYaw) * 26);
      dpos.lerp(want, Math.min(1, dt * 2)); camera.position.copy(dpos); camera.lookAt(p.x, p.y + 1, p.z);
    }
  }
  return { update, panel, use, teleport, spots, get droneOn() { return droneOn; }, get snowing() { return snow.visible; } };
}
