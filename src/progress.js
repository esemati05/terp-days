// progress.js: the things that keep you coming back.
//   the wardrobe (every cosmetic, its rarity and how to get it), your trail and aura following you
//   player cards (tap another player, or the "online" chip) and a shareable card image for your story
//   the daily loop: three daily challenges (in the journal), a streak with rewards, three weekly challenges with a
//     featured weekly item, a chip under your XP bar that shows where you're at
//   the Campus Book: buildings visited, easter eggs, dining spots, things found, achievements
//   the College Cup: rep your college, every XP you earn counts for it, the week's winners get champion gear
//   prestige at Testudo Legend, limited-time drops, play-with-friends rooms, and the professor button (`)
import * as THREE from 'three';
import { COSMETICS, BY_ID, RARITY, SLOTS, DEFAULT_FIT, TEAMS, EVENTS, activeEvents, unlockText, weekKey, weeklyItem, levelName, PRESTIGE_AT, roman, rarest } from '../server/src/shared.js';
import { tagCanvas } from './cosmetics.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ITEM_ICON = { beanie: '🧶', headphones: '🎧', cap: '🧢', bucket: '👒', grad: '🎓', shellhelm: '🐢', chef: '🧑‍🍳', crown: '👑', halo: '😇', santa: '🎅', witch: '🧙', 'wk-shades': '🕶️', tophat: '🎩', flamecrown: '🔥', diamond: '💎', 'hat-none': '🙂',
  varsity: '🧥', jersey: '👕', puffer: '🧥', flannel: '🪵', mdflag: '🏴', parka: '❄️', 'wk-holo': '🌈', goldjacket: '🥇', champjersey: '🏆', founderjacket: '🌟', tux: '🤵', 'top-hoodie': '👕',
  'pack-plain': '🎒', messenger: '💼', shell: '🐢', books: '📚', foamfinger: '☝️', 'wk-boombox': '📻', goldshell: '🏅', acornpack: '🌰',
  'trail-none': '·', sparks: '✨', leaves: '🍂', bubbles: '🫧', confetti: '🎊', hearts: '💕', mdtrail: '🟨', snowtrail: '❄️', 'wk-comet': '☄️', fire: '🔥', stars: '🌠', rainbow: '🌈', goldtrail: '🪙',
  'aura-none': '·', glow: '🔆', valentine: '💘', orbit: '🪐', 'wk-sunset': '🌅', legend: '⚜️', champ: '🏆', founderaura: '🌟', lightning: '⚡', prestigeaura: '💫',
  'lime-classic': '🟢', midnight: '🌑', terpred: '🔴', flames: '🔥', neon: '💜', goldlime: '🟡', chrome: '⚪', 'wings-classic': '🕊️', crimson: '❤️', icewings: '🧊', nightwings: '🦇', phoenix: '🔥', angel: '😇' };
const SLOT_ICON = { hat: '🎩', top: '🧥', pack: '🎒', trail: '✨', aura: '🌟', lime: '🛴', wings: '🪽', frame: '🏷️', title: '📛', emote: '😎' };
const STREAK_TRACK = [[3, 'e-party'], [7, 'hearts'], [7, 'frame-streak'], [7, 't-fire'], [14, 'flames'], [30, 'rainbow'], [30, 't-unstop']];

// weekly challenges: bigger than the dailies; finish all three for the week's featured item
const WEEKLY = [
  { id: 'w-ride', k: 'ride', n: 3000, text: 'Ride Limes for 3 km', unit: 'm' },
  { id: 'w-rub', k: 'rub', n: 40, text: "Rub Testudo's nose 40 times" },
  { id: 'w-visit', k: 'visits', n: 12, text: 'Visit 12 buildings you haven’t been to' },
  { id: 'w-daily', k: 'dailyDone', n: 8, text: 'Finish 8 daily challenges' },
  { id: 'w-xp', k: 'xpEarned', n: 900, text: 'Earn 900 XP' },
  { id: 'w-race', k: 'races', n: 3, text: 'Finish 3 races or time trials' },
  { id: 'w-photo', k: 'photo', n: 5, text: 'Take 5 photos' },
  { id: 'w-feed', k: 'feed', n: 6, text: 'Feed the squirrels 6 times' },
  { id: 'w-meal', k: 'meals', n: 5, text: 'Eat 5 meals' },
];
const DINING = ['Yahentamitsi Dining Hall', 'South Campus Dining Hall', 'Stamp food court', 'Footnotes Café'];

export function createProgress({ scene, renderer, camera, player, game, account, net, fx, records, interiors, getName, audio, eggs }) {
  const S = game.state, touch = document.body.classList.contains('touch');
  S.seen ||= [];
  injectCSS();

  // ---------------------------------------------------------------- your own look, trail and aura
  const me = fx.attach();
  function wear() { player.dress({ ...S.look, fit: S.fit }); me.set(S.fit); }
  wear(); account.onChange.push(wear);
  function update(dt, t) {
    const p = player.pos, moving = (player.state.speed || 0) > 0.6;
    me.update(dt, t, p.x, p.y, p.z, moving, !player.driving);
    fx.update(dt, t);
    visits(dt); dailyChip(dt);
  }

  // ---------------------------------------------------------------- modals made here
  function modal(id, title) {
    let m = $(id); if (m) return m.querySelector('.mbody');
    m = document.createElement('div'); m.id = id; m.className = 'modal';
    m.innerHTML = `<div class="card wide"><button class="close" aria-label="Close">×</button><h2>${title}</h2><div class="mbody"></div></div>`;
    document.body.appendChild(m); m.querySelector('.close').onclick = () => game.closeAll(); m.addEventListener('pointerdown', e => { if (e.target === m) game.closeAll(); });
    return m.querySelector('.mbody');
  }

  // ---------------------------------------------------------------- wardrobe
  const wardrobe = $('wardrobe'), wbody = $('wardrobe-rows');
  let wslot = 'hat', camBefore = null;
  const COLORS = {
    hoodie: ['Hoodie colour', ['#b23a2e', '#2b2b2f', '#f0ece2', '#3f6fa0', '#5a7a4a', '#e0b53a', '#6b3f73', '#c96f3b']],
    pants: ['Pants', ['#3d5476', '#2b2b2f', '#c9b79a', '#5a5048', '#8a2a22']],
    shoes: ['Shoes', ['#efe9df', '#2b2b2f', '#c8102e', '#ffd200']],
    skin: ['Skin', ['#f1c9a5', '#e8b896', '#d9a47e', '#b67a52', '#8d5a3b', '#5e3b26']],
    hair: ['Hair', ['#3a2a20', '#1a1a1a', '#7a5230', '#c9a060', '#a8432a', '#8a8a8a']],
    pack: ['Backpack colour', ['#2b2b2f', '#b23a2e', '#3f6fa0', '#5d4a30']],
  };
  function renderWardrobe() {
    const owned = account.owned(), all = COSMETICS.filter(c => !c.unlock.def), have = all.filter(c => owned.has(c.id)).length, live = activeEvents();
    const tabs = Object.entries(SLOTS).map(([k, label]) => { const n = COSMETICS.filter(c => c.slot === k && owned.has(c.id) && !S.seen.includes(c.id) && !c.unlock.def).length; return `<button data-s="${k}" class="${k === wslot ? 'on' : ''}">${SLOT_ICON[k]} ${label}${n ? `<i>${n}</i>` : ''}</button>`; }).join('') + `<button data-s="colors" class="${wslot === 'colors' ? 'on' : ''}">🎨 Colours</button>`;
    let grid = '';
    if (wslot === 'colors') grid = Object.entries(COLORS).map(([k, [label, cols]]) => `<div class="row"><h3>${label}</h3><div class="swatches">${cols.map(c => `<button data-c="${k}" data-v="${c}" class="${S.look[k] === c ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div></div>`).join('');
    else grid = `<div class="wgrid">${COSMETICS.filter(c => c.slot === wslot).sort((a, b) => RARITY[a.rarity].rank - RARITY[b.rarity].rank).map(c => {
      const got = owned.has(c.id), on = wslot === 'emote' ? false : S.fit[wslot] === c.id, isNew = got && !c.unlock.def && !S.seen.includes(c.id), R = RARITY[c.rarity];
      const limited = c.unlock.event, open = limited && live.includes(c.unlock.event), weeklyNow = c.unlock.weekly && weeklyItem() === c.id;
      return `<button class="wtile ${got ? 'got' : 'locked'} ${on ? 'on' : ''} r-${c.rarity}" data-id="${c.id}" style="--rc:${R.color}">
        <span class="wr">${R.name}</span>${isNew ? '<span class="wnew">NEW</span>' : ''}${on ? '<span class="weq">✓ Wearing</span>' : ''}
        <span class="wi">${c.emoji || ITEM_ICON[c.id] || SLOT_ICON[c.slot]}</span><b>${esc(c.name.replace(/^Weekly: /, ''))}</b>
        <small>${got ? (c.slot === 'emote' ? 'In your emote wheel (V)' : on ? 'Equipped' : 'Tap to wear') : '🔒 ' + esc(unlockText(c.unlock))}</small>
        ${limited ? `<span class="wlim ${open ? 'open' : ''}">${open ? '⏳ Available now' : 'Limited'}</span>` : weeklyNow ? '<span class="wlim open">⭐ This week</span>' : ''}</button>`; }).join('')}</div>`;
    wbody.innerHTML = `<div class="wtop"><span>${have} of ${all.length} collected</span><span class="wbar"><i style="width:${have / all.length * 100}%"></i></span></div><div class="wtabs">${tabs}</div>${grid}`;
    wbody.querySelectorAll('.wtabs button').forEach(b => b.onclick = () => { wslot = b.dataset.s; renderWardrobe(); });
    wbody.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { S.look[b.dataset.c] = b.dataset.v; game.save(); wear(); account.syncSoon(); renderWardrobe(); });
    wbody.querySelectorAll('.wtile').forEach(b => b.onclick = () => {
      const c = BY_ID[b.dataset.id]; if (!owned.has(c.id)) { game.toast(`🔒 ${unlockText(c.unlock)}`); return; }
      if (c.slot === 'emote') { net.sendEmote?.(c.id); return; }
      account.equip(c.slot, c.id); net.rename?.(); renderWardrobe();
    });
    // everything in the open tab now counts as seen
    if (wslot !== 'colors') { const fresh = COSMETICS.filter(c => c.slot === wslot && owned.has(c.id) && !S.seen.includes(c.id)).map(c => c.id); if (fresh.length) { S.seen.push(...fresh); game.save(); } }
    newDot();
  }
  function openWardrobe() {
    if (wardrobe.classList.contains('open')) { game.closeAll(); return; }
    game.open('wardrobe'); if (!touch) wardrobe.classList.add('wardrobe2');
    camBefore = [player.state.camYaw, player.state.camPitch, player.state.camDist];
    player.look?.(player.state.yaw + Math.PI * 0.85, -0.08); player.state.camDist = Math.min(player.state.camDist, 3.6);   // turn the camera round to see your front
    renderWardrobe();
  }
  new MutationObserver(() => { if (!wardrobe.classList.contains('open') && camBefore) { player.look?.(camBefore[0], camBefore[1]); player.state.camDist = camBefore[2]; camBefore = null; } }).observe(wardrobe, { attributes: true, attributeFilter: ['class'] });
  const wbtn = $('btn-wardrobe'); const nb = wbtn.cloneNode(true); wbtn.replaceWith(nb); nb.onclick = openWardrobe;
  addEventListener('keydown', e => { if (e.code === 'KeyC' && !e.repeat && e.target?.tagName !== 'INPUT' && !document.querySelector('.modal.open:not(#wardrobe)')) { e.stopImmediatePropagation(); openWardrobe(); } }, true);
  function newDot() { const n = [...account.owned()].filter(id => !S.seen.includes(id) && !BY_ID[id]?.unlock.def).length; document.querySelectorAll('#btn-wardrobe, #btn-menu').forEach(b => b.classList.toggle('hasnew', n > 0)); }
  account.onChange.push(() => { newDot(); if (wardrobe.classList.contains('open')) renderWardrobe(); });
  // first run of the new wardrobe: everything already owned counts as seen (no wall of NEW badges)
  if (!S.seenInit) { S.seen = [...account.owned()]; S.seenInit = 1; game.save(); }

  // ---------------------------------------------------------------- player cards
  const card = modal('playercard', '');
  function cardHTML(p, mine) {
    const fit = { ...DEFAULT_FIT, ...(p.fit || {}) }, T = BY_ID[fit.title], team = TEAMS[p.team], R = p.rarest ? BY_ID[p.rarest] : null;
    const items = Object.entries(fit).filter(([, id]) => !BY_ID[id]?.unlock.def).map(([, id]) => BY_ID[id]).filter(Boolean);
    return `<div class="pc" style="--tc:${team?.color || '#c8102e'}">
      <div class="pchead"><div class="pclv">${(p.lv || 0) + 1}</div><div><div class="pcname">${esc(p.name)}</div>
        ${T && fit.title !== 'title-none' ? `<div class="pctitle" style="color:${RARITY[T.rarity].color}">${esc(T.name)}</div>` : ''}
        <div class="pcsub">${esc(levelName(p.lv || 0))}${p.prestige ? ` · <span class="pcstar">${'★'.repeat(Math.min(5, p.prestige))} Prestige ${roman(p.prestige)}</span>` : ''}</div></div></div>
      <div class="pcstats"><div><b>${team ? esc(team.short) : '—'}</b><span>College</span></div><div><b>🔥 ${p.streak || 0}</b><span>Day streak</span></div><div><b>${p.owned || 0}</b><span>Items</span></div></div>
      ${R ? `<div class="pcrare" style="--rc:${RARITY[R.rarity].color}"><span>Rarest item</span><b>${esc(R.name.replace(/^Weekly: /, ''))}</b><i>${RARITY[R.rarity].name}</i></div>` : ''}
      ${items.length ? `<div class="pcfit">${items.map(c => `<span style="--rc:${RARITY[c.rarity].color}">${c.emoji || SLOT_ICON[c.slot]} ${esc(c.name.replace(/^Weekly: /, ''))}</span>`).join('')}</div>` : '<p class="hint">Wearing the basics.</p>'}
      ${mine ? `<div class="pcbtns"><button id="pc-share">📸 Share my card</button><button id="pc-save">🔑 Save code</button>${(game.level().idx >= PRESTIGE_AT) ? '<button id="pc-prestige" class="gold">★ Prestige</button>' : ''}</div>
        <p class="hint">${game.level().idx >= PRESTIGE_AT ? 'Prestige: start again as a Freshman, keep every item and perk, and earn a prestige star plus mythic gear.' : `Prestige unlocks at ${levelName(PRESTIGE_AT)}.`}</p>` : ''}</div>`;
  }
  function showCard(p, mine = false) {
    game.open('playercard'); card.innerHTML = cardHTML(p, mine);
    if (mine) {
      $('pc-share').onclick = shareCard; $('pc-save').onclick = () => account.openSave();
      $('pc-prestige')?.addEventListener('click', async () => {
        if (!confirm('Prestige: go back to Freshman (0 XP), keep all your items and perks, and earn a prestige star. Ready?')) return;
        const r = await account.prestige(); if (!r.ok) { game.toast(r.error || 'Could not prestige right now.'); return; }
        game.closeAll(); game.celebrate?.({ icon: '★', kicker: `Prestige ${roman(r.prestige)}`, title: 'Back to Freshman. Legendary.', text: 'Your star shows on your name tag. New mythic gear may be waiting.', kind: 'gold', sound: 'level', confettiN: 300 });
      });
    }
  }
  const myCard = () => showCard(account.profile(), true);
  // tap a player in the world (when the mouse isn't captured), or pick from the online list
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  renderer.domElement.addEventListener('click', e => {
    if (document.pointerLockElement || !net.players) return;
    const r = renderer.domElement.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
    let best = null, bd = 1e9;
    for (const p of net.players()) { const hit = ray.intersectObject(p.av.root, true)[0] || ray.intersectObject(p.tag, false)[0]; if (hit && hit.distance < bd) { bd = hit.distance; best = p; } }
    if (best) showCard(profOf(best));
  });
  const profOf = r => ({ name: r.name, ...(r.prof || { lv: r.lv }), fit: r.prof?.fit, name2: r.name });
  const online = modal('onlinelist', 'On campus now');
  function openOnline() {
    game.open('onlinelist'); const list = net.players?.() || [];
    online.innerHTML = `<div class="ol"><button data-me="1"><b>${esc(getName())}</b><span>you · ${esc(levelName(game.level().idx))}</span></button>${list.map(r => `<button data-id="${r.id}"><b>${esc(r.name)}</b><span>${esc(levelName(r.prof?.lv ?? r.lv ?? 0))}${r.prof?.team ? ' · ' + TEAMS[r.prof.team]?.short : ''}</span></button>`).join('')}</div>
      ${list.length ? '' : '<p class="hint">Nobody else is here right now. Invite friends with "Play with friends" in the menu.</p>'}`;
    online.querySelectorAll('button').forEach(b => b.onclick = () => b.dataset.me ? myCard() : showCard(profOf(net.remotes.get(b.dataset.id))));
  }
  $('netchip')?.addEventListener('click', openOnline); if ($('netchip')) $('netchip').style.cursor = 'pointer';

  // ---------------------------------------------------------------- the share card (a story-sized image)
  async function shareCard() {
    const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const p = account.profile(), team = TEAMS[p.team], tc = team?.color || '#c8102e', fit = S.fit;
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1a1210'); bg.addColorStop(0.55, tc); bg.addColorStop(1, '#1a1210'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // a portrait of you, rendered on the spot
    const shot = portrait(900, 1100); g.drawImage(shot, 90, 330);
    g.textAlign = 'center'; g.fillStyle = '#fbf6ea'; g.font = 'italic 64px Georgia'; g.fillText('Terp Days', W / 2, 150); g.font = '30px Georgia'; g.fillStyle = 'rgba(251,246,234,.7)'; g.fillText('a UMD campus simulator', W / 2, 200);
    const tag = tagCanvas({ name: p.name, title: fit.title, frame: fit.frame, lv: p.lv, prestige: p.prestige, team: p.team }); g.drawImage(tag, W / 2 - 512, 1360, 1024, 352);
    const R = p.rarest ? BY_ID[p.rarest] : null;
    g.font = 'bold 38px system-ui'; g.fillStyle = '#fbf6ea'; g.fillText(`${levelName(p.lv)}  ·  🔥 ${p.streak}-day streak  ·  ${p.owned} items`, W / 2, 1760);
    if (R) { g.font = '36px Georgia'; g.fillStyle = RARITY[R.rarity].color; g.fillText(`Rarest: ${R.name.replace(/^Weekly: /, '')} (${RARITY[R.rarity].name})`, W / 2, 1820); }
    g.font = '30px system-ui'; g.fillStyle = 'rgba(251,246,234,.75)'; g.fillText('esemati05.github.io/terp-days', W / 2, 1885);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')), file = new File([blob], 'terp-days-card.png', { type: 'image/png' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Terp Days', text: 'Come play Terp Days' }); return; } } catch {}
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'terp-days-card.png'; a.click(); game.toast('📸 Card saved. Post it to your story!');
  }
  function portrait(w, h) {
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 50);
    sc.add(new THREE.HemisphereLight('#fff6e6', '#5a4030', 2.2)); const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(2, 4, -3); sc.add(sun);
    const av = player.avatar({ ...S.look, fit: S.fit }); av.set('walk', 0, 0, 0); av.root.rotation.y = 0.38; sc.add(av.root);
    cam.position.set(0, 1.3, -4.6); cam.lookAt(0, 1.05, 0);
    const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }); const prev = renderer.getRenderTarget(); const bgc = renderer.getClearColor(new THREE.Color()), ba = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
    const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); renderer.setRenderTarget(prev); renderer.setClearColor(bgc, ba); rt.dispose();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    g.putImageData(img, 0, 0); return c;
  }

  // ---------------------------------------------------------------- building visits, dining, the Campus Book
  const named = records.filter(r => r.name && r.box && !/^(Building|Shed|Garage|Storage)/i.test(r.name));
  const uniq = [...new Map(named.map(r => [r.name, r])).values()];
  S.bvisits ||= []; S.dinedAt ||= [];
  let vt = 0;
  function visits(dt) {
    vt -= dt; if (vt > 0) return; vt = 1;
    const p = player.pos;
    for (const r of uniq) { const [x0, z0, x1, z1] = r.box; if (p.x > x0 - 8 && p.x < x1 + 8 && p.z > z0 - 8 && p.z < z1 + 8 && !S.bvisits.includes(r.name)) {
      S.bvisits.push(r.name); S.wkVisits = (S.wkVisits || 0) + 1; game.save();
      const n = S.bvisits.length; if ([10, 25, 40, 60, 100].includes(n)) game.toast(`🗺️ ${n} buildings visited`, 'task'); else if (n % 5 === 0) game.toast(`🗺️ New building: ${r.name}`);
      if (n === 40) account.syncSoon(); } }
  }
  game.onEat = where => { if (!S.dinedAt.includes(where)) { S.dinedAt.push(where); game.save(); account.syncSoon(); } S.meals = (S.meals || 0); };
  const book = modal('campusbook', '📘 Campus Book');
  function openBook() {
    game.open('campusbook');
    const ACH_N = 16, items = (S.collected || []).length;
    const sec = (icon, title, n, of, rewards, extra = '') => `<div class="cbs"><div class="cbh"><b>${icon} ${title}</b><span>${n} / ${of}</span></div><div class="wbar"><i style="width:${Math.min(100, n / of * 100)}%"></i></div>
      ${rewards.length ? `<div class="cbr">${rewards.map(([need, id]) => { const c = BY_ID[id], got = account.has(id); return `<span class="${got ? 'got' : ''}" style="--rc:${RARITY[c.rarity].color}">${got ? '✓' : need} · ${esc(c.name)}</span>`; }).join('')}</div>` : ''}${extra}</div>`;
    const eggsFound = Object.keys(S.found || {}).length;
    book.innerHTML = `<p class="hint">Everything you've seen and done on campus. Fill it in for titles and gear.</p>` +
      sec('🏛️', 'Buildings visited', S.bvisits.length, uniq.length, [[40, 't-carto']]) +
      sec('🥚', 'Easter eggs', eggsFound, 7, [[3, 't-hunter'], [7, 'stars'], [7, 'acornpack'], [7, 't-legend']], '<p class="hint">Hints are in your journal, under Discoveries.</p>') +
      sec('🍽️', 'Dining spots', S.dinedAt.length, 4, [[4, 'chef']], `<p class="hint">${DINING.map(d => (S.dinedAt.some(x => x.startsWith(d.split(' ')[0])) ? '✓ ' : '○ ') + d).join(' · ')}</p>`) +
      sec('🎒', 'Things found', items, 18, []) +
      sec('🏅', 'Achievements', (S.ach || []).length, ACH_N, [[0, 't-owl'], [0, 't-library'], [0, 't-squirrel'], [0, 't-lime']].map(([, id]) => [ '★', id ])) +
      `<h3>Recently visited</h3><p class="hint">${S.bvisits.slice(-12).reverse().map(esc).join(' · ') || 'Walk up to a building to stamp it.'}</p>`;
  }

  // ---------------------------------------------------------------- daily streak, weekly challenges, the chip under the XP bar
  const STAT = () => ({ ride: S.rideM || 0, rub: S.rubs || 0, visits: S.wkVisits || 0, dailyDone: S.dailyDoneTotal || 0, xpEarned: S.xpEarned || 0, races: S.racesDone || 0, photo: S.photos || 0, feed: S.feeds || 0, meals: S.meals || 0 });
  const prevGain = game.onGain; game.onGain = (n, why) => { prevGain?.(n, why); if (n > 0) S.xpEarned = (S.xpEarned || 0) + n; if (/Daily challenge/.test(why)) { S.dailyDoneTotal = (S.dailyDoneTotal || 0) + 1; account.sync(); } if (/race|trial|run|Free throw|drift/i.test(why)) S.racesDone = (S.racesDone || 0) + 1; checkWeekly(); };
  function weekly() {
    const wk = weekKey();
    if (!S.weekly2 || S.weekly2.week !== wk) { const pool = [...WEEKLY]; let seed = wk * 9301 + 49297; const pick = []; while (pick.length < 3) { seed = (seed * 9301 + 49297) % 233280; pick.push(pool.splice(Math.floor(seed / 233280 * pool.length), 1)[0].id); }
      S.weekly2 = { week: wk, picks: pick, base: STAT(), done: [] }; game.save(); }
    return S.weekly2;
  }
  const wprog = (c, W) => Math.max(0, STAT()[c.k] - (W.base[c.k] || 0));
  function checkWeekly() {
    const W = weekly();
    for (const id of W.picks) { const c = WEEKLY.find(w => w.id === id); if (!W.done.includes(id) && wprog(c, W) >= c.n) { W.done.push(id); game.save(); game.toast(`📅 Weekly challenge done: ${c.text}`, 'task'); setTimeout(() => game.gain(120, 'Weekly challenge'), 500);
      if (W.done.length === 3) { const it = BY_ID[weeklyItem()]; setTimeout(() => game.celebrate?.({ icon: '⭐', kicker: 'All 3 weekly challenges', title: it.name.replace(/^Weekly: /, ''), text: 'This week\'s featured item is yours.', kind: 'gold', sound: 'found', confettiN: 180 }), 1500); account.sync(); } } }
  }
  // the Today tab: streak track and weeklies under the dailies
  function renderToday() {
    const host = $('journal-daily'); if (!host) return;
    let box = $('journal-weekly'); if (!box) { box = document.createElement('div'); box.id = 'journal-weekly'; host.parentElement.appendChild(box); }
    const W = weekly(), streak = account.server?.streak ?? S.streak ?? 0, best = account.server?.bestStreak ?? S.bestStreak ?? 0, it = BY_ID[weeklyItem()];
    box.innerHTML = `<h3>🔥 Daily streak: ${streak} day${streak === 1 ? '' : 's'}</h3><p class="hint">Finish at least one daily challenge every day to keep it going. Best: ${best}.</p>
      <div class="strack">${STREAK_TRACK.map(([n, id]) => { const c = BY_ID[id], got = account.has(id); return `<span class="${got ? 'got' : best >= n ? 'got' : ''}" style="--rc:${RARITY[c.rarity].color}"><b>${n}</b>${esc(c.name)}</span>`; }).join('')}</div>
      <h3>📅 This week's challenges</h3><ul>${W.picks.map(id => { const c = WEEKLY.find(w => w.id === id), d = W.done.includes(id), p = Math.min(c.n, Math.floor(wprog(c, W)));
        return `<li class="${d ? 'done' : ''}"><span>${d ? '✔' : '○'} ${c.text}</span><span class="prog">${d ? '+120' : `${p.toLocaleString()}/${c.n.toLocaleString()}`}</span></li>`; }).join('')}</ul>
      <p class="hint">Finish all three for this week's featured item: <b style="color:${RARITY[it.rarity].color}">${esc(it.name.replace(/^Weekly: /, ''))}</b> (${RARITY[it.rarity].name}). New challenges every Monday.</p>`;
  }
  new MutationObserver(() => { if ($('journal')?.classList.contains('open')) renderToday(); }).observe($('journal'), { attributes: true, attributeFilter: ['class'] });
  const chip = document.createElement('button'); chip.id = 'dailychip'; chip.className = 'hud'; $('hud-level').appendChild(chip);
  chip.onclick = e => { e.stopPropagation(); $('btn-journal').click(); };
  let ct = 0;
  function dailyChip(dt) {
    ct -= dt; if (ct > 0) return; ct = 1;
    const D = S.daily, n = D ? D.done.length : 0, of = D ? D.picks.length : 3, streak = account.server?.streak ?? S.streak ?? 0, W = weekly();
    chip.innerHTML = `<span>🔥 ${streak}</span><span>☑ ${n}/${of} today</span><span>📅 ${W.done.length}/3 week</span>${S.team ? `<span style="color:${TEAMS[S.team]?.color}">● ${TEAMS[S.team]?.short}</span>` : ''}`;
    checkWeekly();
  }

  // ---------------------------------------------------------------- the College Cup
  const cup = modal('collegecup', '🏆 College Cup');
  async function openCup() {
    game.open('collegecup'); cup.innerHTML = '<p class="hint">Loading the standings…</p>';
    let d = null; if (net.url) try { d = await (await fetch(net.url.replace(/\/$/, '') + '/teams')).json(); } catch {}
    const st = d?.standings || Object.keys(TEAMS).map(t => ({ team: t, xp: 0 })), max = Math.max(1, ...st.map(s => s.xp)), last = d?.last?.winner;
    cup.innerHTML = `<p class="hint">Rep your college. Every XP you earn this week counts for it. When the week ends (Monday, College Park time), everyone who earned at least 100 XP for the winning college gets the <b>Champion</b> jersey, flame aura, frame and title.</p>
      ${last ? `<p class="cupwin">Last week's champion: <b style="color:${TEAMS[last].color}">${esc(TEAMS[last].name)}</b></p>` : ''}
      <div class="cupst">${st.map((s, i) => `<div class="${s.team === S.team ? 'mine' : ''}"><span class="cn">${i + 1}. ${esc(TEAMS[s.team].short)}</span><span class="cb"><i style="width:${s.xp / max * 100}%;background:${TEAMS[s.team].color}"></i></span><span class="cx">${s.xp.toLocaleString()}</span></div>`).join('')}</div>
      <h3>${S.team ? 'Your college' : 'Pick your college'}</h3><div class="tgrid">${Object.entries(TEAMS).map(([k, t]) => `<button data-t="${k}" class="${S.team === k ? 'on' : ''}" style="--tc:${t.color}"><b>${esc(t.short)}</b><span>${esc(t.name)}</span></button>`).join('')}</div>
      <p class="hint">You can switch once a week.</p><p id="cupmsg" class="hint"></p>`;
    cup.querySelectorAll('.tgrid button').forEach(b => b.onclick = async () => { const r = await account.setTeam(b.dataset.t); if (!r.ok) { $('cupmsg').textContent = r.error; return; } game.toast(`🏆 You're repping ${TEAMS[b.dataset.t].name}`); net.rename?.(); openCup(); });
  }
  // a nudge to pick one, a minute into your first session after the update
  setTimeout(() => { if (!S.team && !S.cupAsked && !document.querySelector('.modal.open')) { S.cupAsked = 1; game.save(); openCup(); } }, 75000);

  // ---------------------------------------------------------------- limited-time drops on now
  setTimeout(() => {
    const live = activeEvents().filter(e => COSMETICS.some(c => c.unlock.event === e)); if (!live.length) return;
    const key = live.join(',') + ':' + new Date().toDateString(); if (S.eventNote === key) return; S.eventNote = key; game.save();
    const e = EVENTS[live[0]], its = COSMETICS.filter(c => live.includes(c.unlock.event)).map(c => c.name);
    game.celebrate?.({ icon: '⏳', kicker: 'Limited-time drop is live', title: live.map(x => EVENTS[x].name).join(' + '), text: `Play now to get: ${its.slice(0, 5).join(', ')}${its.length > 5 ? '…' : ''}. Once it's over, it's gone.`, kind: 'gold', sound: 'found', confettiN: 90, ms: 7000 });
  }, 9000);

  // ---------------------------------------------------------------- play with friends: a private room by code
  const fr = modal('friends', '👯 Play with friends');
  function openFriends() {
    game.open('friends');
    const link = c => `${location.origin}${location.pathname}?room=${c}`;
    fr.innerHTML = `<p class="hint">Make a private room, then send the code (or link) to friends sitting in the same lecture. Everyone with the code lands in the same campus.</p>
      ${net.room ? `<div class="savecode"><code>${net.room.toUpperCase()}</code><button id="fr-copy">Copy link</button><button id="fr-leave">Leave room</button></div>` : '<button id="fr-make" class="gold">Make a room</button>'}
      <h3>Join a friend</h3><div class="savecode"><input id="fr-code" maxlength="6" placeholder="CODE" autocomplete="off" spellcheck="false"><button id="fr-join">Join</button></div>`;
    $('fr-make')?.addEventListener('click', () => { const c = Math.random().toString(36).slice(2, 6); net.joinRoom(c); history.replaceState(null, '', '?room=' + c); openFriends(); });
    $('fr-copy')?.addEventListener('click', () => { navigator.clipboard?.writeText(link(net.room)); game.toast('📋 Link copied: send it to your friends'); });
    $('fr-leave')?.addEventListener('click', () => { net.joinRoom(null); history.replaceState(null, '', location.pathname); openFriends(); });
    $('fr-join')?.addEventListener('click', () => { const c = $('fr-code').value.trim(); if (!c) return; net.joinRoom(c); history.replaceState(null, '', '?room=' + net.room); game.closeAll(); game.toast(`👯 Joined room ${net.room.toUpperCase()}`); });
  }

  // ---------------------------------------------------------------- the professor button
  const lec = document.createElement('div'); lec.id = 'lecture'; lec.hidden = true;
  const course = ['INST 327: Database Design', 'CMSC 330: Organization of Programming Languages', 'BMGT 340: Business Finance', 'STAT 400: Applied Probability', 'ECON 200: Principles of Microeconomics'][new Date().getDate() % 5];
  lec.innerHTML = `<div class="doc"><div class="dbar"><span>📄 ${course} — Lecture notes</span><span class="dz">Saved to Drive</span></div><div class="dpage">
    <h1>${course}</h1><p class="dmeta">Lecture ${8 + new Date().getDate() % 14} · ${new Date().toLocaleDateString()}</p>
    <h2>Key concepts</h2><ul><li>Review last week's problem set before Thursday</li><li>Definitions to know for the midterm (see slides 12–19)</li><li>Worked example: walk through it step by step, then try the variant on your own</li><li>Common mistakes: units, edge cases, forgetting assumptions</li></ul>
    <h2>Example</h2><p>Given the setup on the slide, identify what is known, what is asked, and which approach applies. Write the general form first, then substitute.</p>
    <h2>Questions for office hours</h2><ul><li>Why does the second method converge faster?</li><li>Is the reading for next week chapter 7 or 8?</li></ul><p class="dcur">|</p></div></div>
    <p class="dhint">Press \` or tap the page title to go back to campus</p>`;
  document.body.appendChild(lec);
  let muted0 = null;
  function hide(on = lec.hidden) {
    lec.hidden = !on; document.title = on ? course + ' – Google Docs' : 'Terp Days';
    if (on) { document.exitPointerLock?.(); muted0 = S.audio?.muted; if (S.audio) { S.audio.muted = true; audio?.apply?.(); } }
    else if (muted0 != null && S.audio) { S.audio.muted = muted0; audio?.apply?.(); }
  }
  lec.querySelector('.dbar').onclick = () => hide(false);
  addEventListener('keydown', e => { if (e.code === 'Backquote' && e.target?.tagName !== 'INPUT') { e.preventDefault(); hide(); } });

  // ---------------------------------------------------------------- menu buttons
  const bind = (id, f) => $(id)?.addEventListener('click', f);
  bind('btn-profile', myCard); bind('btn-cbook', openBook); bind('btn-teams', openCup); bind('btn-friends', openFriends); bind('btn-save', () => account.openSave()); bind('btn-lecture', () => hide(true));
  // the title screen: a way back in with a save code from another device
  const tp = document.querySelector('.titlepanel'); if (tp && net.url) { const a = document.createElement('button'); a.className = 'restorelink'; a.textContent = '🔑 Played on another device? Restore with a save code'; a.onclick = e => { e.stopPropagation(); account.openSave(); }; tp.appendChild(a); }
  newDot();
  return { update, showCard, myCard, openBook, openCup, openFriends, hide, shareCard };
}

function injectCSS() {
  const s = document.createElement('style'); s.textContent = `
  .modal .card.wide { width: min(760px, 94vw); }
  #wardrobe .card { width: min(820px, 94vw); }
  #wardrobe.wardrobe2 .card { margin-left: auto; margin-right: 3vw; }
  body.touch #wardrobe.wardrobe2 .card { margin: auto; }
  .wtop { display: flex; align-items: center; gap: 12px; font-size: 14px; opacity: .85; margin-bottom: 8px; }
  .wbar { flex: 1; height: 8px; border-radius: 4px; background: rgb(59 42 32 / .12); overflow: hidden; display: block; }
  .wbar i { display: block; height: 100%; background: linear-gradient(90deg, #c8102e, #f2c230); border-radius: 4px; }
  .wtabs { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 10px; }
  .wtabs button { border: 1px solid rgb(59 42 32 / .15); background: rgb(255 255 255 / .5); border-radius: 999px; padding: 5px 10px; font-size: 13px; position: relative; }
  .wtabs button.on { background: #c8102e; color: #fff; border-color: #c8102e; }
  .wtabs i { position: absolute; top: -6px; right: -4px; background: #f5a524; color: #1a1210; font-style: normal; font-size: 10px; font-weight: 700; border-radius: 999px; padding: 1px 5px; }
  .wgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; max-height: 56vh; overflow: auto; padding: 4px; }
  .wtile { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; padding: 22px 10px 10px; border-radius: 12px; border: 2px solid var(--rc); background: linear-gradient(160deg, color-mix(in srgb, var(--rc) 18%, #fffdf7), #fffdf7 60%); min-height: 118px; }
  .wtile.locked { filter: grayscale(.85); opacity: .62; border-style: dashed; }
  .wtile.on { box-shadow: 0 0 0 3px #1a1210, 0 0 18px color-mix(in srgb, var(--rc) 70%, transparent); }
  .wtile.r-legendary.got, .wtile.r-mythic.got { box-shadow: 0 0 16px color-mix(in srgb, var(--rc) 55%, transparent); }
  .wtile.r-mythic.got { animation: mythic 2.4s linear infinite; }
  @keyframes mythic { 50% { box-shadow: 0 0 26px #ff3d5a, 0 0 6px #a855f7 inset; } }
  .wtile .wi { font-size: 26px; } .wtile b { font-size: 14px; } .wtile small { font-size: 11px; opacity: .75; line-height: 1.25; }
  .wtile .wr { position: absolute; top: 6px; left: 10px; font-size: 10px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--rc); }
  .wtile .wnew { position: absolute; top: 5px; right: 8px; font-size: 10px; font-weight: 800; background: #f5a524; color: #1a1210; border-radius: 6px; padding: 1px 5px; }
  .wtile .weq { position: absolute; top: 5px; right: 8px; font-size: 10px; font-weight: 700; color: #1a1210; }
  .wtile .wlim { font-size: 10px; font-weight: 700; margin-top: 4px; color: #8a6d20; } .wtile .wlim.open { color: #c8102e; }
  .hasnew { position: relative; } .hasnew::after { content: ''; position: absolute; top: 4px; right: 4px; width: 9px; height: 9px; border-radius: 50%; background: #f5a524; box-shadow: 0 0 0 2px #fffdf7; }
  .pc { --tc: #c8102e; } .pchead { display: flex; gap: 14px; align-items: center; }
  .pclv { width: 58px; height: 58px; border-radius: 50%; background: var(--tc); color: #fff; font: 700 24px system-ui; display: grid; place-items: center; flex: none; }
  .pcname { font: 600 30px Georgia, serif; } .pctitle { font: italic 600 18px Georgia, serif; } .pcsub { opacity: .75; font-size: 14px; } .pcstar { color: #ff3d5a; font-weight: 700; }
  .pcstats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 14px 0; } .pcstats div { background: rgb(59 42 32 / .06); border-radius: 10px; padding: 10px; text-align: center; } .pcstats b { display: block; font-size: 20px; } .pcstats span { font-size: 12px; opacity: .7; }
  .pcrare { border: 2px solid var(--rc); border-radius: 12px; padding: 10px 12px; display: flex; gap: 10px; align-items: baseline; box-shadow: 0 0 14px color-mix(in srgb, var(--rc) 40%, transparent); } .pcrare span { font-size: 12px; opacity: .7; } .pcrare i { margin-left: auto; color: var(--rc); font-style: normal; font-weight: 700; font-size: 12px; text-transform: uppercase; }
  .pcfit { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; } .pcfit span { border: 1px solid var(--rc); border-radius: 999px; padding: 3px 9px; font-size: 12px; }
  .pcbtns { display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap; } .pcbtns button, #fr-make { padding: 9px 14px; border-radius: 10px; border: 1px solid rgb(59 42 32 / .2); background: #fffdf7; font-size: 14px; }
  button.gold { background: linear-gradient(135deg, #f2c230, #e08a1a) !important; color: #1a1210; font-weight: 700; border: 0 !important; }
  .ol { display: grid; gap: 6px; } .ol button { display: flex; justify-content: space-between; padding: 10px 12px; border-radius: 10px; border: 1px solid rgb(59 42 32 / .15); background: #fffdf7; text-align: left; } .ol span { opacity: .7; font-size: 13px; }
  .cbs { margin: 10px 0 14px; } .cbh { display: flex; justify-content: space-between; margin-bottom: 4px; } .cbr { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; } .cbr span { font-size: 12px; border: 1px dashed var(--rc); border-radius: 999px; padding: 2px 8px; opacity: .7; } .cbr span.got { border-style: solid; opacity: 1; }
  .strack { display: flex; gap: 6px; flex-wrap: wrap; margin: 6px 0 12px; } .strack span { border: 1px dashed var(--rc); border-radius: 10px; padding: 4px 8px; font-size: 12px; opacity: .65; } .strack span.got { border-style: solid; opacity: 1; } .strack b { margin-right: 4px; }
  #journal-weekly ul { list-style: none; padding: 0; margin: 6px 0; } #journal-weekly li { display: flex; justify-content: space-between; padding: 4px 0; } #journal-weekly li.done { opacity: .55; text-decoration: line-through; }
  #dailychip { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; border: 0; background: none; padding: 0; font-size: 12px; cursor: pointer; color: inherit; pointer-events: auto; }
  #dailychip span { background: rgb(59 42 32 / .08); border-radius: 999px; padding: 2px 8px; }
  .cupwin { font-size: 16px; } .cupst { display: grid; gap: 4px; margin: 8px 0 14px; } .cupst div { display: grid; grid-template-columns: 110px 1fr 70px; gap: 8px; align-items: center; font-size: 13px; } .cupst div.mine { font-weight: 700; }
  .cb { height: 10px; background: rgb(59 42 32 / .08); border-radius: 5px; overflow: hidden; } .cb i { display: block; height: 100%; border-radius: 5px; min-width: 2px; } .cx { text-align: right; opacity: .75; }
  .tgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; } .tgrid button { text-align: left; padding: 8px 10px; border-radius: 10px; border: 2px solid var(--tc); background: #fffdf7; display: flex; flex-direction: column; } .tgrid button.on { background: var(--tc); color: #fff; } .tgrid span { font-size: 11px; opacity: .8; }
  .restorelink { margin-top: 10px; background: none; border: 0; color: inherit; opacity: .75; text-decoration: underline; font-size: 13px; cursor: pointer; }
  #savepanel { z-index: 60; }
  .savecode { display: flex; gap: 8px; align-items: center; margin: 8px 0; flex-wrap: wrap; } .savecode code, .savecode input { font: 600 16px ui-monospace, monospace; padding: 9px 12px; border-radius: 10px; border: 1px solid rgb(59 42 32 / .2); background: #fffdf7; letter-spacing: .04em; } .savecode input { flex: 1; min-width: 160px; text-transform: lowercase; } .savecode button { padding: 9px 14px; border-radius: 10px; border: 1px solid rgb(59 42 32 / .2); background: #fffdf7; }
  #lecture { position: fixed; inset: 0; z-index: 9999; background: #f1f3f4; font-family: Arial, sans-serif; color: #202124; }
  #lecture .dbar { display: flex; justify-content: space-between; padding: 12px 18px; background: #fff; border-bottom: 1px solid #dadce0; font-size: 15px; cursor: pointer; } #lecture .dz { color: #5f6368; font-size: 13px; }
  #lecture .dpage { background: #fff; width: min(816px, 92vw); margin: 24px auto; padding: 56px 72px; box-shadow: 0 1px 3px rgba(0,0,0,.2); min-height: 70vh; box-sizing: border-box; }
  #lecture h1 { font-size: 26px; font-weight: 400; } #lecture h2 { font-size: 18px; font-weight: 700; margin-top: 22px; } #lecture .dmeta { color: #5f6368; } #lecture li, #lecture p { line-height: 1.6; font-size: 15px; }
  #lecture .dcur { animation: blink 1s steps(1) infinite; } @keyframes blink { 50% { opacity: 0; } } #lecture .dhint { position: fixed; bottom: 6px; right: 10px; font-size: 11px; color: #bbb; }
  body:has(#quickmenu.open) #tbtns, body:has(#quickmenu.open) #stick { visibility: hidden; }
  #wardrobe .card, .modal .card.wide { box-sizing: border-box; max-width: 94vw; }
  body.touch #wardrobe .card, body.touch .modal .card.wide { width: 94vw; margin: auto; padding: 18px 14px; max-height: 88vh; overflow: auto; }
  .wtile { min-width: 0; }
  body.touch .wgrid { grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); max-height: 52vh; }
  `; document.head.appendChild(s);
}
