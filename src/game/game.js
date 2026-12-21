// game.js: XP, levels, the bag, the textbook, Testudo, Lime scooters, collectibles, tasks. Saved in localStorage.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LEVELS, NEXT_STEP, XP, ITEMS, RARITY_XP, TASKS, VISIT } from './config.js';
import { BOOK } from './book.js';
import { paint, solidMaterial } from '../look.js';
import { scooterMesh, input } from '../player.js';
import { inside, toPts, rng, hash } from '../geom.js';
import { centre } from '../landmarks/umd.js';
import { chime } from './sound.js';

const $ = id => document.getElementById(id);
const KEY = 'terpdays.save.v1';
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

function fresh() {
  return { xp: 0, inv: { textbook: 1 }, collected: [], read: {}, quiz: {}, rubs: 0, rubAt: 0, offers: [], rideM: 0, shortM: 0,
    ridePaid: 0, shortPaid: 0, visited: [], done: [], usedLime: false, eggs: 0, dips: 0, bumps: 0 };
}
function load() { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return fresh(); } }

export function levelFor(xp) {
  let i = 0; while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const last = LEVELS[LEVELS.length - 1];
  if (i === LEVELS.length - 1 && xp >= last.xp + NEXT_STEP) {
    const extra = Math.floor((xp - last.xp) / NEXT_STEP);
    const from = last.xp + extra * NEXT_STEP;
    return { idx: i + extra, name: `${last.name} ${ROMAN[extra + 1] || extra + 1}`, from, to: from + NEXT_STEP };
  }
  const to = i + 1 < LEVELS.length ? LEVELS[i + 1].xp : last.xp + NEXT_STEP;
  return { idx: i, name: LEVELS[i].name, from: LEVELS[i].xp, to };
}

export function createGame({ scene, data, player, heightAt, buildings, umd, spawn, npcs, emotes, splashes, poolAt }) {
  const S = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: no saving */ } };
  const itemDef = id => id === 'textbook' ? { id, name: BOOK.title + ' textbook', icon: '📕', note: 'Your textbook. Open it with B.' } : ITEMS.find(i => i.id === id);
  const inBuilding = (x, z) => buildings.grid.at(x, z).some(b => inside(b.rings, x, z) || [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([a, c]) => inside(b.rings, x + a, z + c)));
  const P = umd.place, T = umd.testudo;

  // ---------------------------------------------------------------- toasts, level, XP
  function toast(text, kind = '') {
    const el = document.createElement('div'); el.className = `toast ${kind}`; el.textContent = text;
    $('toasts').appendChild(el); setTimeout(() => el.classList.add('out'), 2600); setTimeout(() => el.remove(), 3200);
  }
  function hud() {
    const L = levelFor(S.xp);
    $('lvl').textContent = L.name;
    $('xpfill').style.transform = `scaleX(${Math.min(1, (S.xp - L.from) / (L.to - L.from))})`;
    $('xptext').textContent = `${S.xp - L.from} / ${L.to - L.from} XP`;
  }
  function gain(n, why) {
    if (!n) return;
    const before = levelFor(S.xp).idx;
    if (n > 0 && api.xpMult > 1) n = Math.round(n * api.xpMult);   // Professor's tenure, the Legend's aura
    S.xp += n; save();
    toast(`+${n} XP · ${why}`, 'xp'); api.onGain?.(n, why);
    const L = levelFor(S.xp);
    if (L.idx > before) {
      if (api.onLevelUp) api.onLevelUp(L);
      else { $('levelup-name').textContent = L.name; $('levelup').classList.remove('show'); void $('levelup').offsetWidth; $('levelup').classList.add('show'); chime('level'); }
    } else chime('xp');
    hud(); checkTasks();
  }

  function lose(n, why) {
    const L = levelFor(S.xp), before = S.xp;
    S.xp = Math.max(L.from, S.xp - n); save(); hud();  // you can lose progress, but never drop a class standing
    toast(`−${before - S.xp} XP · ${why}`, 'lose'); chime('rub');
  }

  // ---------------------------------------------------------------- tasks
  const progress = t => ({ dip: S.dips, rub: S.rubs, offer: S.offers.length, ride: S.rideM, shortcut: S.shortM, collect: S.collected.length, egg: S.eggs, visit: S.visited.length,
    chapter: BOOK.chapters.filter((c, ci) => c.pages.every((_, pi) => S.read[`${ci}-${pi}`])).length }[t.kind] || 0);
  function checkTasks() {
    for (const t of TASKS) if (!S.done.includes(t.id) && progress(t) >= t.n) { S.done.push(t.id); save(); toast(`✔ ${t.text}`, 'task'); setTimeout(() => gain(t.xp, 'Task complete'), 400); }
  }

  // ---------------------------------------------------------------- placing things in the world
  const R = rng(2026);
  function spotNear(rec, seed) {
    const o = rec.rings[0], r = rng(Math.floor(hash(seed) * 1e6));
    for (let tries = 0; tries < 40; tries++) {
      const i = Math.floor(r() * o.length), a = o[i], b = o[(i + 1) % o.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 4) continue;
      const t = 0.2 + r() * 0.6, n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], d = 2.5 + r() * 5;
      const x = a[0] + (b[0] - a[0]) * t + n[0] * d, z = a[1] + (b[1] - a[1]) * t + n[1] * d;
      if (!inBuilding(x, z)) return [x, z];
    }
    return null;
  }
  function spotAround(cx, cz, rad, seed) {
    const r = rng(Math.floor(hash(seed) * 1e6));
    for (let tries = 0; tries < 60; tries++) { const a = r() * 6.283, d = rad * (0.3 + r() * 0.7), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (!inBuilding(x, z)) return [x, z]; }
    return [cx, cz];
  }
  const trees = buildings.treePoints || [];
  function where(it) {
    if (it.near === 'testudo') return spotAround(T.x, T.z, 4.5, it.id);
    if (it.near === 'mall') return spotAround(...(P.mallCenter || spawn), 45, it.id);
    if (it.near === 'any') {
      if (it.id === 'acorn' && trees.length) { const t = trees[Math.floor(hash(it.id) * trees.length)]; return [t[0] + 1.1, t[1] + 0.6]; }
      if (it.id === 'parking') { const roads = data.paths.filter(p => p.k === 'road'); if (roads.length) { const p = toPts(roads[Math.floor(hash('road') * roads.length)].p); const q = p[p.length >> 1]; return spotAround(q[0], q[1], 8, it.id); } }
      return spotAround(...spawn, 200, it.id);
    }
    const rec = P[it.near];
    return (rec && spotNear(rec, it.id + (it.hidden ? 'h' : ''))) || spotAround(...spawn, 140, it.id);
  }

  // collectibles: a floating gem (rarity colour) and, for the ones that are not hidden, a soft beam of light
  const gemMat = solidMaterial();
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uCol: { value: new THREE.Color('#ffd27a') } },
    vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uCol; varying float vY; void main(){ gl_FragColor = vec4(uCol * 0.35 * (1.0 - vY) * (1.0 - vY), 1.0); }',
  });
  const RCOL = { common: '#f0d27a', rare: '#7fc8f0', legendary: '#ff9b3d' };
  const items = [];
  for (const it of ITEMS) {
    if (S.collected.includes(it.id)) continue;
    const [x, z] = where(it), y = heightAt(x, z), g = new THREE.Group();
    const s = it.hidden ? 0.16 : 0.24;
    const gem = new THREE.Mesh(paint(new THREE.OctahedronGeometry(s, 0), RCOL[it.rarity]), gemMat);
    gem.position.y = 0.9; g.add(gem);
    if (!it.hidden) { const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 6, 10, 1, true).translate(0, 3, 0), beamMat); beam.layers.set(1); g.add(beam); }
    g.position.set(x, y, z); scene.add(g);
    items.push({ it, g, gem, x, z });
  }

  // Lime scooters parked in small docks near the big buildings
  const limeMat = solidMaterial(), limes = [];
  const docks = ['stamp', 'mckeldin', 'hornbake', 'esj', 'armory', 'hjp', 'admin'].map(k => P[k] && spotNear(P[k], 'lime' + k)).filter(Boolean);
  while (docks.length < 5) docks.push(spotAround(...spawn, 60 + docks.length * 30, 'dock' + docks.length));
  docks.forEach(([x, z], k) => {
    for (let j = 0; j < 2; j++) {
      const m = scooterMesh(limeMat), px = x + j * 0.7, pz = z;
      m.position.set(px, heightAt(px, pz), pz); m.rotation.y = hash('lr' + k) * 6.28; m.rotation.z = 0.12; // leaning on its kickstand
      scene.add(m); limes.push({ m, x: px, z: pz });
    }
  });

  // offerings round Testudo's pedestal
  const offerGroup = new THREE.Group(); scene.add(offerGroup);
  const OCOL = { common: '#e9d9b5', rare: '#8cc9e8', legendary: '#ffb14a' };
  function drawOfferings() {
    offerGroup.clear();
    S.offers.slice(-16).forEach((id, k) => {
      const def = itemDef(id) || { rarity: 'common' }, a = T.yaw + k * 0.73 + 0.3, r = 1.35 + (k % 2) * 0.2;
      const geo = k % 3 === 0 ? new THREE.BoxGeometry(0.22, 0.14, 0.16) : k % 3 === 1 ? new THREE.CylinderGeometry(0.07, 0.07, 0.24, 8) : new THREE.SphereGeometry(0.1, 8, 6);
      const m = new THREE.Mesh(paint(geo.toNonIndexed(), OCOL[def.rarity] || '#e9d9b5'), gemMat);
      const x = T.x + Math.sin(a) * r, z = T.z + Math.cos(a) * r; m.position.set(x, heightAt(x, z) + 0.42, z); m.rotation.y = a;
      offerGroup.add(m);
      if (k % 4 === 0) { // a little candle glow
        const c = new THREE.Mesh(paint(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 6).toNonIndexed(), '#fff3d6'), gemMat); c.position.set(x + 0.2, heightAt(x, z) + 0.44, z); offerGroup.add(c);
      }
    });
  }
  drawOfferings();

  // lawns for "cutting through campus"
  const lawns = data.areas.filter(a => ['grass', 'park'].includes(a.k)).map(a => {
    const rings = a.rings.map(toPts); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of rings[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { rings, box: [x0, z0, x1, z1] };
  });
  const onLawn = (x, z) => lawns.some(l => x >= l.box[0] && x <= l.box[2] && z >= l.box[1] && z <= l.box[3] && inside(l.rings, x, z));

  // ---------------------------------------------------------------- interactions
  let target = null, riding = null, slow = 0, offerMode = false;
  const now = () => Date.now() / 1000;
  function nearest() {
    if (player.flying) return null;   // nothing to interact with mid-air
    const p = player.pos;
    if (riding) return { kind: 'dismount', label: 'Step off the Lime' };
    const dT = Math.hypot(p.x - T.x, p.z - T.z);
    if (dT < 3.6) return { kind: 'testudo', label: "Rub Testudo's nose", alt: 'Leave an offering' };
    let best = null, bd = 2.4;
    for (const l of limes) { const d = Math.hypot(p.x - l.x, p.z - l.z); if (d < bd) { bd = d; best = l; } }
    if (best) return { kind: 'lime', label: 'Hop on a Lime', lime: best };
    let ex = null, ed = Infinity;
    for (const f of extra) { const c = f(p); if (c && c.d < ed) { ed = c.d; ex = c; } }
    return ex;
  }
  const extra = [];
  function act() {
    if (player.state.sit) { player.stand(); return; }
    if (!target || player.state.rub > 0) return;
    if (target.run) { target.run(); return; }
    if (target.kind === 'dismount') {
      player.ride(false); const p = player.pos;
      riding.x = p.x + Math.cos(player.state.yaw) * 0.8; riding.z = p.z - Math.sin(player.state.yaw) * 0.8;
      riding.m.position.set(riding.x, heightAt(riding.x, riding.z), riding.z); riding.m.rotation.y = player.state.yaw; riding.m.visible = true;
      riding = null; return;
    }
    if (target.kind === 'lime') {
      riding = target.lime; riding.m.visible = false; player.ride(true); chime('xp');
      if (!S.usedLime) { S.usedLime = true; gain(XP.firstLime, 'First Lime ride'); }
      return;
    }
    if (target.kind === 'testudo') {
      // step up to arm's length from the nose, face it, and rub it with the hand (player.js reaches for rubTarget)
      // stand square in front of him (outside the pedestal), the right shoulder in line with the nose
      const p = player.pos, nx = T.nose[0] - T.x, nz = T.nose[2] - T.z, nl = Math.hypot(nx, nz) || 1, ux = nx / nl, uz = nz / nl;
      const yaw = Math.atan2(ux, uz);                         // facing back toward the statue (-n)
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);          // the player's local +x (right arm side) in the world
      p.x = T.x + ux * 1.42 - rx * 0.33; p.z = T.z + uz * 1.42 - rz * 0.33;
      player.face(yaw);
      player.state.rubTarget = new THREE.Vector3(...T.nose);
      player.state.rub = 1.6; chime('rub');
      setTimeout(() => { S.rubs++; S.rubAt = now(); gain(XP.rubNose, "Rubbed Testudo's nose"); if (S.rubs % 10 === 0) toast(`🐢 ${S.rubs} nose rubs. Testudo is very lucky now.`); }, 1200);
    }
  }
  function alt() { if (target?.kind === 'testudo') openBag(true); }
  // summon a Lime right next to you (L, or the scooter button)
  function summonLime() {
    if (player.flying) { toast('🕊️ Land first (G) to ride a Lime.'); return; }
    if (riding || input.frozen) return;
    const p = player.pos, yaw = player.state.yaw, x = p.x + Math.cos(yaw) * 1.1, z = p.z - Math.sin(yaw) * 1.1;
    let l = limes.find(l => l.summoned);
    if (!l) { l = { m: scooterMesh(limeMat), summoned: true }; scene.add(l.m); limes.push(l); }
    l.x = x; l.z = z; l.m.position.set(x, heightAt(x, z), z); l.m.rotation.set(0, yaw, 0.12); l.m.visible = true;
    toast('🛴 A Lime rolls up. Walk to it and press E.'); chime('xp');
  }
  // races: put you straight on a Lime (summoned at your feet)
  function mountLime() {
    if (riding) return true; if (player.flying || player.driving) return false;
    let l = limes.find(l => l.summoned);
    if (!l) { l = { m: scooterMesh(limeMat), summoned: true }; scene.add(l.m); limes.push(l); }
    riding = l; l.m.visible = false; player.ride(true); return true;
  }
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'KeyE') { if (!document.querySelector('.modal.open')) act(); }
    if (e.code === 'KeyF') { if (!document.querySelector('.modal.open')) alt(); }
    if (e.code === 'KeyL') summonLime();
    if (e.code === 'KeyB') toggle('book');
    if (e.code === 'KeyI' || e.code === 'Tab') { e.preventDefault(); toggle('bag'); }
    if (e.code === 'KeyJ') toggle('journal');
    if (e.code === 'Escape') closeAll();
  });
  $('act').addEventListener('click', act);
  $('alt').addEventListener('click', alt);
  $('btn-lime').addEventListener('click', summonLime);
  $('btn-bag').addEventListener('click', () => toggle('bag'));
  $('btn-book').addEventListener('click', () => toggle('book'));
  $('btn-journal').addEventListener('click', () => toggle('journal'));
  document.querySelectorAll('.modal .close').forEach(b => b.addEventListener('click', closeAll));

  // ---------------------------------------------------------------- modals
  function closeAll() { document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open')); input.frozen = false; offerMode = false; }
  function open(id) { closeAll(); $(id).classList.add('open'); input.frozen = true; document.exitPointerLock?.(); }
  function toggle(id) { if ($(id).classList.contains('open')) closeAll(); else { if (id === 'bag') openBag(false); else if (id === 'book') openBook(); else openJournal(); } }

  function openBag(offering) {
    offerMode = offering;
    $('bag-title').textContent = offering ? 'Leave an offering at Testudo' : 'Your bag';
    $('bag-hint').textContent = offering ? 'Pick something to leave on the pedestal. Rarer things bring more luck (and XP).' : `${S.collected.length} of ${ITEMS.length} things found on campus.`;
    const list = $('bag-list'); list.innerHTML = '';
    const ids = Object.keys(S.inv).filter(id => S.inv[id] > 0);
    for (const id of ids) {
      const d = itemDef(id); if (!d) continue;
      const li = document.createElement('li'); li.className = 'item ' + (d.rarity || '');
      li.innerHTML = `<span class="icon">${d.icon}</span><span class="nm">${d.name}${S.inv[id] > 1 ? ` ×${S.inv[id]}` : ''}</span><span class="note">${d.note || ''}</span>`;
      if (id === 'textbook') { const b = document.createElement('button'); b.textContent = 'Read'; b.onclick = openBook; li.appendChild(b); }
      else if (offering) { const b = document.createElement('button'); b.textContent = `Offer (+${RARITY_XP[d.rarity] * XP.offeringMul} XP)`; b.onclick = () => offer(id); li.appendChild(b); }
      list.appendChild(li);
    }
    if (offering && ids.length <= 1) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Nothing to offer yet. Find things around campus first.'; list.appendChild(li); }
    open('bag');
  }
  function offer(id) {
    if (!S.inv[id]) return;
    S.inv[id]--; if (!S.inv[id]) delete S.inv[id];
    S.offers.push(id); save(); drawOfferings(); closeAll();
    gain(RARITY_XP[itemDef(id).rarity] * XP.offeringMul, `Offered ${itemDef(id).name}`);
  }

  let bookAt = { c: 0, p: 0 }, pageTimer = null;
  function openBook() {
    open('book'); renderBook();
  }
  function renderBook() {
    clearTimeout(pageTimer);
    const ch = BOOK.chapters[bookAt.c], last = bookAt.p >= ch.pages.length;
    $('book-chapter').textContent = `Chapter ${bookAt.c + 1} · ${ch.title}`;
    $('book-toc').innerHTML = BOOK.chapters.map((c, i) => `<button class="${i === bookAt.c ? 'on' : ''}" data-c="${i}">${i + 1}. ${c.title}${c.pages.every((_, pi) => S.read[`${i}-${pi}`]) ? ' ✔' : ''}</button>`).join('');
    $('book-toc').querySelectorAll('button').forEach(b => b.onclick = () => { bookAt = { c: +b.dataset.c, p: 0 }; renderBook(); });
    const body = $('book-page');
    if (!last) {
      body.innerHTML = ch.pages[bookAt.p].split('\n\n').map(t => `<p>${t}</p>`).join('');
      const key = `${bookAt.c}-${bookAt.p}`;
      if (!S.read[key]) pageTimer = setTimeout(() => { S.read[key] = 1; save(); gain(XP.readPage, 'Read a page'); renderBook(); }, 3500);
      $('book-pageno').textContent = `page ${bookAt.p + 1} of ${ch.pages.length}${S.read[key] ? '' : ' · keep reading…'}`;
    } else {
      const q = ch.quiz, doneQ = S.quiz[bookAt.c];
      body.innerHTML = `<p class="quizq">Quick quiz: ${q.q}</p>` + q.a.map((a, i) => `<button class="ans" data-i="${i}" ${doneQ ? 'disabled' : ''}>${a}</button>`).join('') + (doneQ ? `<p class="done">Answered: ${q.a[q.right]}</p>` : '');
      body.querySelectorAll('.ans').forEach(b => b.onclick = () => {
        if (+b.dataset.i === q.right) { S.quiz[bookAt.c] = true; save(); gain(XP.quizRight, 'Quiz right'); renderBook(); }
        else { b.classList.add('wrong'); b.disabled = true; toast('Not quite. Try again.'); }
      });
      $('book-pageno').textContent = 'end of chapter';
    }
    $('book-prev').disabled = bookAt.c === 0 && bookAt.p === 0;
    $('book-next').disabled = bookAt.c === BOOK.chapters.length - 1 && last;
  }
  $('book-prev').onclick = () => { if (bookAt.p > 0) bookAt.p--; else if (bookAt.c > 0) { bookAt.c--; bookAt.p = BOOK.chapters[bookAt.c].pages.length; } renderBook(); };
  $('book-next').onclick = () => { const ch = BOOK.chapters[bookAt.c]; if (bookAt.p < ch.pages.length) bookAt.p++; else if (bookAt.c < BOOK.chapters.length - 1) bookAt = { c: bookAt.c + 1, p: 0 }; renderBook(); };

  function openJournal() {
    const L = levelFor(S.xp);
    $('journal-level').textContent = `${L.name} · ${S.xp} XP total`;
    $('journal-tasks').innerHTML = TASKS.map(t => { const d = S.done.includes(t.id), p = Math.min(t.n, Math.floor(progress(t)));
      return `<li class="${d ? 'done' : ''}"><span>${d ? '✔' : '○'} ${t.text}</span><span class="prog">${d ? `+${t.xp}` : `${p}/${t.n}`}</span></li>`; }).join('');
    $('journal-levels').innerHTML = LEVELS.map(l => `<li class="${S.xp >= l.xp ? 'got' : ''}">${l.name}<span>${l.xp} XP</span></li>`).join('') + '<li>…and beyond<span></span></li>';
    open('journal');
  }
  $('reset').onclick = () => { if (confirm('Start over as a Freshman? This clears your XP and bag.')) { localStorage.removeItem(KEY); location.reload(); } };

  // ---------------------------------------------------------------- per frame
  let tick = 0, lastPos = null, wasInPool = false, wasGround = true, lastVy = 0, wadeD = 0, wadeAt = null;
  function update(dt, t) {
    for (const o of items) { o.gem.rotation.y = t * 1.6; o.gem.position.y = 0.9 + Math.sin(t * 2 + o.x) * 0.12; }
    const p = player.pos;
    // collect
    for (let i = items.length - 1; i >= 0; i--) {
      const o = items[i];
      if (Math.hypot(p.x - o.x, p.z - o.z) < 1.7 && Math.abs(p.y - heightAt(o.x, o.z)) < 2.5) {
        scene.remove(o.g); items.splice(i, 1);
        S.collected.push(o.it.id); S.inv[o.it.id] = (S.inv[o.it.id] || 0) + 1; if (o.it.hidden) S.eggs++;
        save(); toast(`${o.it.icon} ${o.it.name}${o.it.hidden ? ' · easter egg!' : ''}`, o.it.rarity);
        gain(RARITY_XP[o.it.rarity], 'Found something');
      }
    }
    if (player.state.rub > 0) player.state.rub = Math.max(0, player.state.rub - dt);
    // ---- people: Lime manners, and not walking through anybody
    const st = player.state, sp = st.riding ? st.speed : 0;
    if (npcs) for (const n of npcs.people) {
      const dx = p.x - n.x, dz = p.z - n.z; if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
      const d = Math.hypot(dx, dz); n.cool = (n.cool || 0) - dt;
      if (n.lie && d > 0.9) continue;
      if (d < 0.75) {
        if (st.riding && sp > 2.5 && n.cool <= 0) {
          n.cool = 3; n.stun = 1.3; emotes?.show(n, 'anger'); st.speed = 0; S.bumps++;
          S.rideM = S.ridePaid; S.shortM = S.shortPaid;
          lose(XP.bumpPenalty, 'You crashed into someone!');
        }
        if (d > 0.01) { p.x = n.x + dx / d * 0.75; p.z = n.z + dz / d * 0.75; }   // people are solid
      } else if (d < 2.0 && st.riding && sp > 6.5 && n.cool <= 0) {
        n.cool = 2.5; emotes?.show(n, 'wow');
        if (S.rideM - S.ridePaid > 1 || S.shortM - S.shortPaid > 1) toast('😬 Too close! No XP for that stretch.', 'lose');
        S.rideM = S.ridePaid; S.shortM = S.shortPaid;
      }
    }
    // ---- the fountain: jump in, splash about
    const pool = poolAt?.(p.x, p.z);
    if (pool && splashes) {
      if (!wasInPool || (st.ground && !wasGround)) { splashes.splash(p.x, pool.water, p.z, Math.min(1.4, 0.5 + Math.abs(lastVy) * 0.15));
        if (!wasInPool && !S.dips) { S.dips = 1; save(); gain(XP.dip, 'Took a dip in the fountain'); toast('💦 The water is freezing. Worth it.'); } }
      wadeD += Math.hypot(p.x - (wadeAt?.[0] ?? p.x), p.z - (wadeAt?.[1] ?? p.z));
      if (wadeD > 0.6) { wadeD = 0; splashes.splash(p.x, pool.water, p.z, 0.22); }
      wadeAt = [p.x, p.z];
    }
    wasInPool = !!pool; wasGround = st.ground; lastVy = st.vy;
    // scooter distance
    if (riding && lastPos) {
      const d = Math.hypot(p.x - lastPos[0], p.z - lastPos[1]);
      if (d < 3) { S.rideM += d; if ((tick & 7) === 0 && onLawn(p.x, p.z)) slow += d * 8; }
    }
    lastPos = [p.x, p.z];
    if (slow > 0) { S.shortM += slow / 8; slow = 0; }
    tick++;
    if (tick % 15 === 0) { // ~4 times a second
      while (S.rideM - S.ridePaid >= 100) { S.ridePaid += 100; gain(XP.scooterPer100m, 'Lime ride'); }
      while (S.shortM - S.shortPaid >= 25) { S.shortPaid += 25; gain(XP.shortcutPer25m, 'Cutting through campus!'); }
      for (const k of VISIT) {
        const r = P[k]; if (!r || S.visited.includes(k)) continue;
        const [x0, z0, x1, z1] = r.box;
        if (p.x > x0 - 10 && p.x < x1 + 10 && p.z > z0 - 10 && p.z < z1 + 10) { S.visited.push(k); save(); toast(`Visited ${r.name}`); checkTasks(); }
      }
      target = nearest();
      $('prompt').innerHTML = target ? `<span class="k">E</span>${target.label}${target.alt ? ` <span class="k">F</span>${target.alt}` : ''}` : '';
      $('alt').classList.toggle('show', !!target?.alt);
      $('act').classList.toggle('show', !!target);
      $('prompt').classList.toggle('show', !!target);
      if (tick % 120 === 0) save();
    }
  }

  hud(); checkTasks();
  const api = {
    update, state: S, toast, gain, lose, save, mountLime, act: () => act(), level: () => levelFor(S.xp), levelName: xp => levelFor(xp).name, xpMult: 1, extra, open, closeAll, chime,
    progressOf: progress, riding: () => riding,
    markers: () => ({ items: items.filter(o => !o.it.hidden).map(o => [o.x, o.z]), limes: limes.filter(l => l !== riding).map(l => [l.x, l.z]), testudo: [T.x, T.z] }),
    welcome() { if (!S.welcomed) { S.welcomed = true; save(); setTimeout(() => toast(document.body.classList.contains('touch') ? '📕 You have your textbook. Tap 📕 to read it.' : '📕 You have your textbook. Press B to read it.'), 1200); setTimeout(() => toast("🐢 Testudo is waiting in front of McKeldin."), 4000); } },
  };
  return api;
}
