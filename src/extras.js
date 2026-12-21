// extras.js: the things layered over the core game.
//   time of day and weather (chip + popover), lamp glow after dusk
//   campus life you can join: sit on benches, pet dogs, feed squirrels, catch the frisbee, listen to the tour
//   daily challenges and achievements (in the journal), the wardrobe with unlocks by class standing
//   photo mode (orbit camera, filters, a Polaroid frame, download) and a share link to the spot you're standing in
import * as THREE from 'three';
import { input } from './player.js';
import { DEFAULT_LOOK } from './player.js';
import { U } from './look.js';

const $ = id => document.getElementById(id);
const SETTINGS = 'terpdays.settings.v1';

// ---------------------------------------------------------------- wardrobe
const WARDROBE = {
  hoodie: { label: 'Hoodie', items: [['#b23a2e', 0], ['#2b2b2f', 0], ['#f0ece2', 0], ['#3f6fa0', 0], ['#5a7a4a', 1], ['#e0b53a', 2], ['#6b3f73', 3], ['#c96f3b', 4]] },
  pants: { label: 'Pants', items: [['#3d5476', 0], ['#2b2b2f', 0], ['#c9b79a', 0], ['#5a5048', 1], ['#8a2a22', 3]] },
  shoes: { label: 'Shoes', items: [['#efe9df', 0], ['#2b2b2f', 0], ['#c8102e', 2], ['#ffd200', 5]] },
  skin: { label: 'Skin', items: [['#f1c9a5', 0], ['#e8b896', 0], ['#d9a47e', 0], ['#b67a52', 0], ['#8d5a3b', 0], ['#5e3b26', 0]] },
  hair: { label: 'Hair', items: [['#3a2a20', 0], ['#1a1a1a', 0], ['#7a5230', 0], ['#c9a060', 0], ['#a8432a', 0], ['#8a8a8a', 4]] },
  pack: { label: 'Backpack', items: [['#2b2b2f', 0], ['#b23a2e', 0], ['#3f6fa0', 0], ['#5d4a30', 1], ['shell', 4, '🐢 Testudo shell']] },
  hat: { label: 'Hat', items: [['none', 0, 'None'], ['headphones', 1, '🎧 Headphones'], ['beanie', 1, '🧶 Terps beanie'], ['cap', 2, '🧢 Cap (backwards)'], ['grad', 3, '🎓 Grad cap'], ['crown', 6, '👑 Crown']] },
};

// ---------------------------------------------------------------- challenges and achievements
const STATS = S => ({ rub: S.rubs || 0, ride: S.rideM || 0, feed: S.feeds || 0, catch: S.catches || 0, sit: S.sits || 0, photo: S.photos || 0, dip: S.dips || 0,
  pet: S.pets || 0, tour: S.tourStops || 0, collect: (S.collected || []).length, read: Object.keys(S.read || {}).length, offer: (S.offers || []).length });
const DAILY = [
  { id: 'rub5', k: 'rub', n: 5, text: "Rub Testudo's nose 5 times" },
  { id: 'ride500', k: 'ride', n: 500, text: 'Ride Limes for 500 m', unit: 'm' },
  { id: 'feed2', k: 'feed', n: 2, text: 'Feed the squirrels twice' },
  { id: 'catch1', k: 'catch', n: 1, text: 'Catch the frisbee on the Mall' },
  { id: 'sit2', k: 'sit', n: 2, text: 'Sit on two benches' },
  { id: 'photo2', k: 'photo', n: 2, text: 'Take 2 photos' },
  { id: 'dip1', k: 'dip', n: 1, text: 'Splash into the fountain' },
  { id: 'pet3', k: 'pet', n: 3, text: 'Pet 3 dogs' },
  { id: 'tour2', k: 'tour', n: 2, text: 'Listen in at 2 campus tour stops' },
  { id: 'find2', k: 'collect', n: 2, text: 'Find 2 things on campus' },
  { id: 'read3', k: 'read', n: 3, text: 'Read 3 textbook pages' },
  { id: 'offer1', k: 'offer', n: 1, text: 'Leave Testudo an offering' },
];
const ACH = [
  { id: 'lucky', icon: '🐢', name: 'Lucky Terp', text: "Rub Testudo's nose 50 times", test: s => s.rub >= 50 },
  { id: 'whisper', icon: '🐿️', name: 'Squirrel Whisperer', text: 'Feed the squirrels 10 times', test: s => s.feed >= 10 },
  { id: 'ultimate', icon: '🥏', name: 'Ultimate', text: 'Catch the frisbee 5 times', test: s => s.catch >= 5 },
  { id: 'goodboy', icon: '🐕', name: 'Who’s a good boy', text: 'Pet 10 dogs', test: s => s.pet >= 10 },
  { id: 'bench', icon: '🪑', name: 'Bench Philosopher', text: 'Sit for 5 minutes in all', test: (s, S) => (S.sitTime || 0) >= 300 },
  { id: 'splash', icon: '💦', name: 'Splash Zone', text: 'Jump in the fountain 10 times', test: s => s.dip >= 10 },
  { id: 'shutter', icon: '📸', name: 'Shutterbug', text: 'Take 10 photos', test: s => s.photo >= 10 },
  { id: 'guided', icon: '🚩', name: 'Prospective Student', text: 'Hear every stop on the campus tour', test: (s, S) => (S.tourSeen || []).length >= 4 },
  { id: 'night', icon: '🌙', name: 'Night Owl', text: 'Be on campus after dark', test: (s, S) => !!S.sawNight },
  { id: 'rain', icon: '☔', name: 'Rain or Shine', text: 'Walk the Mall in the drizzle', test: (s, S) => !!S.sawRain },
  { id: 'miles', icon: '🛴', name: 'Lime Legend', text: 'Ride 5 km on Limes', test: s => s.ride >= 5000 },
  { id: 'scholar', icon: '📕', name: 'Actually Read It', text: 'Read 15 textbook pages', test: s => s.read >= 15 },
  { id: 'dailies', icon: '🗓️', name: 'Regular', text: 'Finish all three challenges in a day', test: (s, S) => (S.dailySweeps || 0) >= 1 },
  { id: 'flight', icon: '🕊️', name: 'Terp Takes Flight', text: 'Fly with the Terrapin wings', test: (s, S) => !!S.flew },
  { id: 'flyer', icon: '🛫', name: 'Frequent Flyer', text: 'Fly for 3 minutes in all', test: (s, S) => (S.flyTime || 0) >= 180 },
  { id: 'hoarder', icon: '🎒', name: 'Lost and Found', text: 'Find 10 things on campus', test: s => s.collect >= 10 },
];
// the tour guide's lines at each stop
const TOUR_TALK = [ // stop order along the route: Testudo, the sundial, the east plaza, the sundial again (a general one)
  "Testudo's nose is shiny because everyone rubs it for luck before exams. Students leave him offerings too.",
  'The sundial sits right in the middle of the Mall. On a sunny day it really does tell the time.',
  'At this end is the Main Administration Building. The fountain steps down the Mall toward it from the sundial.',
  'McKeldin Mall is one of the largest academic malls in the country. Those trees are older than most of you.',
];
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

export function createExtras({ scene, camera, canvas, renderNow, player, game, npcs, umd, emotes, day, leaves, mobile }) {
  const S = game.state;
  const settings = (() => { try { return JSON.parse(localStorage.getItem(SETTINGS) || '{}'); } catch { return {}; } })();
  const saveSettings = () => { try { localStorage.setItem(SETTINGS, JSON.stringify(settings)); } catch { /* private mode */ } };

  // ---------------------------------------------------------------- time of day and weather
  const HOURS = { golden: 16.3, morning: 8.6, noon: 12.6, dusk: 17.9, night: 21.5 };
  function setTime(v) {
    if (v === 'running') day.set('running', day.clock.hour); else day.set('fixed', HOURS[v]);
    settings.time = v; saveSettings(); chip();
  }
  function setWeather(v) { day.setWeather(v); leaves.wind = v === 'breezy' ? 1 : v === 'drizzle' ? 0.35 : 0; settings.weather = v; saveSettings(); chip(); }
  function chip() {
    const w = { clear: '', breezy: ' · 🍂 Breezy', drizzle: ' · 🌧 Drizzle', fog: ' · 🌫 Fog' }[day.clock.weather];
    const t = settings.time === 'golden' || !settings.time ? 'Golden hour' : day.label();
    $('skychip').textContent = `${day.clock.night > 0.5 ? '🌙' : '🕓'} ${t}${w}`;
    document.querySelectorAll('#seg-time button').forEach(b => b.classList.toggle('on', b.dataset.v === (settings.time || 'golden')));
    document.querySelectorAll('#seg-weather button').forEach(b => b.classList.toggle('on', b.dataset.v === day.clock.weather));
  }
  $('skychip').onclick = e => { e.stopPropagation(); $('skypop').classList.toggle('show'); };
  document.querySelectorAll('#seg-time button').forEach(b => b.onclick = () => setTime(b.dataset.v));
  document.querySelectorAll('#seg-weather button').forEach(b => b.onclick = () => setWeather(b.dataset.v));
  addEventListener('pointerdown', e => { if (!e.target.closest('#skypop, #skychip')) $('skypop').classList.remove('show'); });
  if (settings.time && settings.time !== 'golden') setTime(settings.time);
  if (settings.weather) setWeather(settings.weather);
  chip();

  // lamp glow: a soft halo at each lantern and a warm pool on the ground below, both faded in with the night
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.25, 'rgba(255,200,120,0.55)'); gr.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const lamps = umd.lamps || [];
  const haloGeo = new THREE.BufferGeometry(); haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flat(), 3));
  const halo = new THREE.Points(haloGeo, new THREE.PointsMaterial({ map: glowTex, size: 2.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  halo.layers.set(1); halo.frustumCulled = false; scene.add(halo);
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 }), Math.max(1, lamps.length));
  lamps.forEach(([x, y, z], i) => pool.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y - 3.75, z))); pool.count = lamps.length; pool.layers.set(1); pool.frustumCulled = false; scene.add(pool);

  // ---------------------------------------------------------------- interactions
  const ago = {};
  const ready = (k, sec) => { const t = performance.now() / 1000; if (ago[k] && t - ago[k] < sec) return false; ago[k] = t; return true; };
  const benches = umd.benches || [];
  game.extra.push(p => {
    if (player.state.sit) return { d: 0, kind: 'stand', label: 'Stand up', run: () => player.stand() };
    if (player.flying) return null;
    let best = null, bd = 1.7;
    for (const b of benches) { const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < bd) { bd = d; best = b; } }
    return best && { d: bd, kind: 'bench', label: 'Sit on the bench', run: () => sit(best) };
  });
  let sitAt = 0, sitPaid = 0;
  function sit(b) {
    player.sit(b); S.sits = (S.sits || 0) + 1; sitAt = 0; sitPaid = 0; game.save();
    if (ready('sitXP', 30)) game.gain(5, 'Took a seat');
  }
  const dogs = npcs.people.filter(p => p.dog);
  game.extra.push(p => {
    let best = null, bd = 2.2;
    for (const o of dogs) { const d = Math.hypot(p.x - o.dog.x, p.z - o.dog.z); if (d < bd) { bd = d; best = o; } }
    return best && { d: bd, kind: 'dog', label: 'Pet the dog', run: () => {
      const D = best.dog; best.hold = 2.5; player.face(Math.atan2(-(D.x - p.x), -(D.z - p.z)));
      emotes.show({ get head() { return [D.x, walkY(D) + 0.2, D.z]; } }, 'heart');
      if (ready('pet' + dogs.indexOf(best), 20)) { S.pets = (S.pets || 0) + 1; game.save(); game.gain(5, 'Pet a very good dog'); } else game.toast('🐕 Still a good dog.');
    } };
  });
  const walkY = D => player.pos.y;  // dogs stand on the same ground as you when you're petting them
  game.extra.push(p => {
    let n = 0; for (const s of npcs.squirrels) if (Math.hypot(s.x - p.x, s.z - p.z) < 8) n++;
    return n && { d: 3.5, kind: 'squirrels', label: 'Feed the squirrels', run: () => {
      if (!ready('feed', 12)) { game.toast('🐿️ They are still eating.'); return; }
      const k = npcs.feed(p.x, p.z); emotes.show({ get head() { return [player.pos.x, player.pos.y + 1.85, player.pos.z]; } }, 'acorn');
      S.feeds = (S.feeds || 0) + 1; game.save(); game.gain(6, k > 1 ? `Fed ${k} squirrels` : 'Fed a squirrel');
    } };
  });
  game.extra.push(p => {
    const g = npcs.tour?.guide; if (!g || !g.talking) return null;
    const d = Math.hypot(p.x - g.x, p.z - g.z); if (d > 7) return null;
    return { d: d + 1, kind: 'tour', label: 'Listen to the tour guide', run: () => {
      const stop = [...npcs.tour.stops].indexOf((npcs.tour.i + npcs.tour.route.length - 1) % npcs.tour.route.length);
      const k = stop >= 0 ? stop % TOUR_TALK.length : 0;
      game.toast(`🚩 “${TOUR_TALK[k]}”`); emotes.show(g, 'note');
      S.tourSeen = S.tourSeen || []; if (!S.tourSeen.includes(k)) S.tourSeen.push(k);
      if (ready('tour' + k, 120)) { S.tourStops = (S.tourStops || 0) + 1; game.save(); game.gain(8, 'Learned something on the tour'); }
    } };
  });

  // ---------------------------------------------------------------- daily challenges
  function daily() {
    const d = today();
    if (!S.daily || S.daily.day !== d) {
      const h = hash(d), picks = []; let k = h;
      while (picks.length < 3) { const c = DAILY[k % DAILY.length]; if (!picks.includes(c.id)) picks.push(c.id); k = Math.imul(k, 48271) + 11 >>> 0; }
      S.daily = { day: d, picks, base: STATS(S), done: [] }; game.save();
    }
    return S.daily;
  }
  const dprog = (c, D) => Math.max(0, STATS(S)[c.k] - (D.base[c.k] || 0));
  function checkDaily() {
    const D = daily();
    for (const id of D.picks) {
      const c = DAILY.find(c => c.id === id); if (!c || D.done.includes(id)) continue;
      if (dprog(c, D) >= c.n) {
        D.done.push(id); game.save(); game.toast(`🗓️ Challenge done: ${c.text}`, 'task'); setTimeout(() => game.gain(40, 'Daily challenge'), 300);
        if (D.done.length === D.picks.length) { S.dailySweeps = (S.dailySweeps || 0) + 1; setTimeout(() => game.gain(60, 'All of today’s challenges'), 1400); }
      }
    }
  }
  function checkAch() {
    const s = STATS(S); S.ach = S.ach || [];
    for (const a of ACH) if (!S.ach.includes(a.id) && a.test(s, S)) { S.ach.push(a.id); game.save(); if (game.celebrate) game.celebrate({ icon: a.icon, kicker: 'Achievement unlocked', title: a.name, text: a.text, kind: 'ach', sound: 'found' }); else game.toast(`${a.icon} Achievement: ${a.name}`, 'legendary'); setTimeout(() => game.gain(50, 'Achievement'), 600); }
  }
  function renderJournal() {
    const D = daily();
    $('journal-daily').innerHTML = D.picks.map(id => { const c = DAILY.find(c => c.id === id), done = D.done.includes(id), p = Math.min(c.n, Math.floor(dprog(c, D)));
      return `<li class="${done ? 'done' : ''}"><span>${done ? '✔' : '○'} ${c.text}</span><span class="prog">${done ? '+40' : `${p}/${c.n}${c.unit ? ' ' + c.unit : ''}`}</span></li>`; }).join('') + '<li><span style="opacity:.6;font-size:12px">New ones every day. All three: +60 bonus.</span><span></span></li>';
    S.ach = S.ach || [];
    $('journal-achn').textContent = `${S.ach.length} of ${ACH.length} unlocked`;
    $('journal-ach').innerHTML = ACH.map(a => `<div class="${S.ach.includes(a.id) ? 'got' : ''}"><b>${a.icon} ${a.name}</b>${a.text}</div>`).join('');
  }
  new MutationObserver(() => { if ($('journal').classList.contains('open')) renderJournal(); }).observe($('journal'), { attributes: true, attributeFilter: ['class'] });

  // ---------------------------------------------------------------- wardrobe
  S.look = { ...DEFAULT_LOOK, ...(S.look || {}) };
  player.dress(S.look);
  const levelIdx = () => game.level().idx, LV = game.LEVEL_NAMES || ['Freshman', 'Sophomore', 'Junior', 'Senior', 'Super Senior', 'Ultra Senior', 'Señor Senior', 'Grad Student', 'Teaching Assistant', 'PhD Candidate', 'Professor', 'Dean', 'University President', 'Testudo Legend'];
  function renderWardrobe() {
    const L = levelIdx();
    $('wardrobe-rows').innerHTML = Object.entries(WARDROBE).map(([k, w]) => `<div class="row"><h3>${w.label}</h3><div class="swatches">${w.items.map(([v, need, label]) => {
      const locked = L < need, on = S.look[k] === v, color = v.startsWith('#') ? v : '';
      return `<button data-k="${k}" data-v="${v}" class="${label ? 'wide' : ''} ${on ? 'on' : ''} ${locked ? 'locked' : ''}" title="${locked ? 'Unlocks at ' + LV[need] : label || ''}" style="${color ? 'background:' + color : ''}">${label || ''}</button>`; }).join('')}</div></div>`).join('');
    $('wardrobe-rows').querySelectorAll('button').forEach(b => b.onclick = () => {
      const w = WARDROBE[b.dataset.k], it = w.items.find(i => i[0] === b.dataset.v);
      if (levelIdx() < it[1]) { game.toast(`🔒 Unlocks when you're a ${LV[it[1]]}.`); return; }
      S.look[b.dataset.k] = b.dataset.v; player.dress(S.look); game.save(); renderWardrobe();
    });
  }
  const openWardrobe = () => { if ($('wardrobe').classList.contains('open')) { game.closeAll(); return; } game.open('wardrobe'); renderWardrobe(); };
  $('btn-wardrobe').onclick = openWardrobe;
  $('wardrobe').querySelector('.close').onclick = () => game.closeAll();
  let lastLevel = levelIdx();
  function unlockToasts() {
    const L = levelIdx(); if (L === lastLevel) return;
    const fresh = Object.values(WARDROBE).flatMap(w => w.items.filter(i => i[1] > lastLevel && i[1] <= L).map(i => i[2] || w.label.toLowerCase()));
    if (fresh.length) setTimeout(() => game.toast(`👕 New in your wardrobe: ${fresh.join(', ')}`, 'rare'), 2500);
    lastLevel = L;
  }

  // ---------------------------------------------------------------- photo mode
  const FILTERS = [['warm', 'Warm'], ['', 'Original'], ['faded', 'Faded'], ['bw', 'Black & white']], FRAMES = ['Polaroid', 'None'];
  let photo = null, fi = 0, fr = 0;
  function enterPhoto() {
    if (photo || game.riding?.()) { if (photo) leavePhoto(); return; }
    game.closeAll(); document.exitPointerLock?.();
    const p = player.pos;
    photo = { yaw: player.state.camYaw, pitch: 0.18, dist: 5, at: new THREE.Vector3(p.x, p.y + 1.2, p.z) };
    document.body.classList.add('photo'); input.frozen = true; applyFilter();
  }
  function leavePhoto() { photo = null; document.body.classList.remove('photo'); canvas.className = ''; input.frozen = false; }
  function applyFilter() { canvas.className = FILTERS[fi][0] ? 'f-' + FILTERS[fi][0] : ''; $('ph-filter').textContent = `Filter: ${FILTERS[fi][1]}`; $('ph-frame').textContent = `Frame: ${FRAMES[fr]}`; }
  $('ph-filter').onclick = () => { fi = (fi + 1) % FILTERS.length; applyFilter(); };
  $('ph-frame').onclick = () => { fr = (fr + 1) % FRAMES.length; applyFilter(); };
  $('ph-done').onclick = leavePhoto;
  $('btn-photo').onclick = enterPhoto;
  let drag = null;
  canvas.addEventListener('pointerdown', e => { if (photo) { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture?.(e.pointerId); } });
  addEventListener('pointermove', e => { if (photo && drag && e.pointerId === drag.id) { photo.yaw -= (e.clientX - drag.x) * 0.006; photo.pitch = Math.min(1.3, Math.max(-0.35, photo.pitch + (e.clientY - drag.y) * 0.005)); drag.x = e.clientX; drag.y = e.clientY; } });
  addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('wheel', e => { if (photo) { photo.dist = Math.min(30, Math.max(1.5, photo.dist * (e.deltaY > 0 ? 1.1 : 0.9))); e.preventDefault(); } }, { passive: false });
  let pinch = null;
  canvas.addEventListener('touchmove', e => { if (photo && e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) photo.dist = Math.min(30, Math.max(1.5, photo.dist * pinch / d)); pinch = d; } }, { passive: true });
  canvas.addEventListener('touchend', () => { pinch = null; });
  const photoCam = () => {
    if (!photo) return null;
    const c = Math.cos(photo.pitch), at = photo.at;
    return { pos: [at.x + Math.sin(photo.yaw) * c * photo.dist, at.y + Math.sin(photo.pitch) * photo.dist, at.z + Math.cos(photo.yaw) * c * photo.dist], at: [at.x, at.y, at.z] };
  };
  function snap() {
    renderNow();
    const src = canvas, W = src.width, H = src.height, out = document.createElement('canvas'), pol = FRAMES[fr] === 'Polaroid';
    const pad = pol ? Math.round(W * 0.035) : 0, bottom = pol ? Math.round(W * 0.11) : 0;
    out.width = W + pad * 2; out.height = H + pad + bottom + pad * (pol ? 0 : 0);
    const g = out.getContext('2d');
    if (pol) { g.fillStyle = '#f6f1e6'; g.fillRect(0, 0, out.width, out.height); }
    g.filter = { warm: 'sepia(.35) saturate(1.15) contrast(1.05)', faded: 'contrast(.85) brightness(1.08) saturate(.8) sepia(.15)', bw: 'grayscale(1) contrast(1.08)' }[FILTERS[fi][0]] || 'none';
    g.drawImage(src, pad, pad); g.filter = 'none';
    if (pol) {
      g.fillStyle = '#3b2a20'; g.font = `italic ${Math.round(bottom * 0.3)}px Georgia, serif`; g.textBaseline = 'middle';
      g.fillText(`${$('place').textContent || 'College Park'} · ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`, pad * 1.4, H + pad + bottom * 0.5);
      g.textAlign = 'right'; g.font = `${Math.round(bottom * 0.22)}px Georgia, serif`; g.fillStyle = '#b23a2e'; g.fillText('Terp Days', out.width - pad * 1.4, H + pad + bottom * 0.5);
    }
    $('flash').classList.add('on'); setTimeout(() => $('flash').classList.remove('on'), 60);
    out.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `terp-days-${Date.now()}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
    S.photos = (S.photos || 0) + 1; game.save(); if (ready('photoXP', 15)) game.gain(5, 'Took a photo');
  }
  $('ph-snap').onclick = snap;

  // ---------------------------------------------------------------- share link to this spot
  function spotLink() {
    const p = player.pos, u = new URL(location.href);
    u.search = ''; u.hash = ''; u.searchParams.set('spot', `${p.x.toFixed(1)},${p.z.toFixed(1)},${(photo ? photo.yaw : player.state.camYaw).toFixed(2)}`);
    return u.toString();
  }
  $('ph-link').onclick = async () => {
    const link = spotLink();
    try { await navigator.clipboard.writeText(link); game.toast('🔗 Link copied. Anyone who opens it starts right here.'); }
    catch { game.toast(`🔗 ${link}`); }
  };

  // the Terrapin wings (G or the 🪽 button)
  const wings = () => { if (document.querySelector('.modal.open') || photo) return; if (player.state.sit) player.stand(); const was = player.flying;
    if (player.setWings() && !was && !S.flew) { S.flew = true; game.save(); setTimeout(() => game.gain(20, 'First flight'), 1600); }
    if (!was) game.toast('🕊️ Wings on! Look to steer · Space climbs · Q dives · Shift soars · G to land'); };
  $('btn-wings').onclick = wings;
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'KeyG' && !document.querySelector('.modal.open')) wings();
    if (e.code === 'KeyP' && !document.querySelector('.modal.open')) enterPhoto();
    if (e.code === 'KeyC' && !photo) openWardrobe();
    if (e.code === 'Escape' && photo) leavePhoto();
    if (e.code === 'KeyT' && !photo && !document.querySelector('.modal.open')) $('skypop').classList.toggle('show');
  });

  // ---------------------------------------------------------------- per frame
  let acc = 0, chatT = 2;
  function update(dt) {
    day.update(dt); day.rainUpdate(dt, camera.position);
    const n = day.clock.night; halo.material.opacity = n; pool.material.opacity = n * 0.55; halo.visible = pool.visible = n > 0.02;
    if (photo) { const p = player.pos; photo.at.lerp(new THREE.Vector3(p.x, p.y + 1.2, p.z), 0.2); }
    // sitting: a little XP for watching campus go by
    if (player.flying) S.flyTime = (S.flyTime || 0) + dt;
    if (player.state.sit) { sitAt += dt; S.sitTime = (S.sitTime || 0) + dt; if (sitAt > 20 * (sitPaid + 1) && sitPaid < 3) { sitPaid++; game.gain(3, 'Watching campus go by'); } }
    // the frisbee: step into its path to catch it
    if (!game.riding?.() && !player.state.sit && npcs.tryCatch(player.pos)) {
      S.catches = (S.catches || 0) + 1; game.save(); game.toast('🥏 Nice catch! You throw it back.'); game.gain(12, 'Caught the frisbee');
      const f = npcs.frisbee; if (f) emotes.show(f.caught?.to?.partner || f.a, 'wow');
    }
    // speech bubbles over the conversations near you, now and then
    chatT -= dt;
    if (chatT < 0 && npcs.chats) { chatT = 1.2 + Math.random() * 1.5; const p0 = player.pos, near = npcs.chats.filter(c => Math.hypot(c.x - p0.x, c.z - p0.z) < 45);
      if (near.length) { const c = near[Math.floor(Math.random() * near.length)]; emotes.show(c.members[c.talker], c.laugh > 0 ? 'note' : 'talk'); } }
    acc += dt;
    if (acc > 1) {
      acc = 0;
      if (n > 0.7 && !S.sawNight) { S.sawNight = true; game.save(); }
      if (day.clock.weather === 'drizzle' && !S.sawRain) { S.sawRain = true; game.save(); }
      if (settings.time === 'running') chip();
      checkDaily(); checkAch(); unlockToasts();
    }
  }
  daily();
  return { update, photoCam, leavePhoto, get photo() { return !!photo; } };
}
