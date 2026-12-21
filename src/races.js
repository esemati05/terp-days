// races.js: time trials and score runs, with global leaderboards on the Terp Days server (local bests otherwise).
//   Lime: McKeldin Mall loop        gates round the Mall's walks and the east plaza
//   Lime: Campus Drive sprint        gates along a real Shuttle-UM route (UMD GIS)
//   Wings: Ring run                  golden rings over the landmarks, through the air
//   Coupe: Drift score               60 seconds, points for speed x angle, combos for chaining drifts
//   Xfinity free throws              (scored by the game-day module, submitted here)
import * as THREE from 'three';

const $ = id => document.getElementById(id);
export const BOARDS = {
  'lime-mall': { title: 'Lime: McKeldin Mall loop', icon: '🛴', unit: 's', better: 'low', needs: 'lime' },
  'lime-campus': { title: 'Lime: Campus Drive sprint', icon: '🛣️', unit: 's', better: 'low', needs: 'lime' },
  'fly-rings': { title: 'Wings: Ring run', icon: '🕊️', unit: 's', better: 'low', needs: 'fly' },
  'drift': { title: 'Coupe: Drift score (60 s)', icon: '🏎️', unit: 'pts', better: 'high', needs: 'car' },
  'freethrow': { title: 'Xfinity free throws', icon: '🏀', unit: '/10', better: 'high', needs: 'gameday' },
};
const fmt = (v, unit) => unit === 's' ? `${Math.floor(v / 60)}:${(v % 60).toFixed(2).padStart(5, '0')}` : unit === 'pts' ? Math.round(v).toLocaleString() : `${v}${unit}`;

export function createRaces({ scene, camera, player, game, npcs, umd, plan, records, heightAt, url, getName, perks }) {
  const S = game.state; S.pb = S.pb || {};
  const api = { active: null };
  // ---------------------------------------------------------------- courses
  const byName = re => records.find(r => r.name && re.test(r.name));
  const centre = r => { const q = r.rings[0]; let x = 0, z = 0; for (let i = 0; i < q.length; i += 2) { x += q[i]; z += q[i + 1]; } return [x / (q.length / 2), z / (q.length / 2)]; };
  function course(id) {
    if (id === 'lime-mall' && plan && umd.testudo) {
      const T = umd.testudo, sx = plan.sundial[0], fz = plan.fz, wN = plan.walkN, wS = plan.walkS, x1 = plan.plazaX1;
      const pts = [[T.x + 36, fz - 8], [T.x + 60, wN], [sx - 40, wN], [sx + 50, wN], [x1 + 6, fz - 6], [x1 + 6, fz + 6], [sx + 50, wS], [sx - 40, wS], [T.x + 60, wS], [T.x + 36, fz + 8]];
      return pts.map(([x, z]) => ({ x, z, y: heightAt(x, z) + 2.4, r: 6 }));
    }
    if (id === 'lime-campus') {
      const b = (npcs.buses || []).slice().sort((a, b2) => b2.len - a.len)[0]; if (!b) return null;
      const out = []; for (let s = 0; s <= Math.min(1100, b.len); s += 90) { let j = 1; while (j < b.cum.length - 1 && b.cum[j] < s) j++; const a = b.pts[j - 1], c = b.pts[j], t = (s - b.cum[j - 1]) / ((b.cum[j] - b.cum[j - 1]) || 1); const x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t; out.push({ x, z, y: heightAt(x, z) + 2.4, r: 7 }); }
      return out;
    }
    if (id === 'fly-rings') {
      const names = [/McKeldin/i, /Jimenez/i, /Patterson/i, /Edward St/i, /Main Administration|Administration Building/i, /Memorial Chapel/i, /Stamp/i, /Hornbake Library/i];
      const pts = names.map(byName).filter(Boolean).map(r => { const [x, z] = centre(r), base = Number.isFinite(r.base) ? r.base : heightAt(x, z), top = Math.max(Number.isFinite(r.h) ? r.h : 14, Number.isFinite(r.eave) ? r.eave : 0); return { x, z, y: base + top + 14, r: 8 }; }).filter(p => [p.x, p.y, p.z].every(Number.isFinite));
      if (umd.testudo) pts.unshift({ x: umd.testudo.x + 30, z: umd.testudo.z, y: heightAt(umd.testudo.x, umd.testudo.z) + 12, r: 8 });
      // order into a loop by nearest neighbour
      const loop = [pts.shift()]; while (pts.length) { const l = loop[loop.length - 1]; pts.sort((a, b) => Math.hypot(a.x - l.x, a.z - l.z) - Math.hypot(b.x - l.x, b.z - l.z)); loop.push(pts.shift()); }
      loop.push({ ...loop[0] }); return loop;
    }
    return null;
  }
  // ---------------------------------------------------------------- gate visuals: rings; the next one glows gold
  const ringGeo = new THREE.TorusGeometry(1, 0.09, 8, 40);
  const glow = new THREE.MeshBasicMaterial({ color: '#ffd447', transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
  const faint = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false });
  const finishMat = new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
  const gates = new THREE.Group(); scene.add(gates);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 120, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd447', transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.layers.set(1); gates.add(beam);
  function buildGates(cp) {
    gates.children.filter(c => c !== beam).forEach(c => gates.remove(c));
    cp.forEach((c, i) => { const n = cp[Math.min(cp.length - 1, i + 1)], p = cp[Math.max(0, i - 1)], dx = (n.x - p.x) || 1, dz = n.z - p.z;
      const m = new THREE.Mesh(ringGeo, faint); m.position.set(c.x, c.y, c.z); m.scale.setScalar(c.r * 0.8); m.rotation.y = Math.atan2(dx, dz); m.layers.set(1); c.mesh = m; gates.add(m); });
  }
  // ---------------------------------------------------------------- HUD
  const hud = $('racehud'), arrow = $('racearrow');
  function hudShow(on) { hud.hidden = !on; arrow.hidden = !on || !api.active?.cp; }
  function countdown(cb) { let n = 3; const tick = () => { $('racebig').textContent = n ? n : 'GO!'; $('racebig').className = 'pop'; void $('racebig').offsetWidth; $('racebig').className = 'pop go'; if (n-- > 0) setTimeout(tick, 800); else { setTimeout(() => $('racebig').textContent = '', 700); cb(); } }; tick(); }
  // ---------------------------------------------------------------- start, run, finish
  function start(id) {
    const B = BOARDS[id]; game.closeAll(); if (api.active) stop(false);
    if (B.needs === 'lime' && !game.mountLime()) { game.toast('Land or get out of the car first.'); return; }
    if (B.needs === 'fly' && !player.flying) player.setWings(true);
    if (B.needs === 'car') { if (!perks.has?.('car')) { game.toast('🔒 The coupe unlocks at Senior.'); return; } if (!player.driving) perks.car(); }
    if (B.needs === 'gameday') { game.toast('🏀 Walk into Xfinity Center and step up to the line.'); return; }
    const cp = course(id);
    const R = api.active = { id, B, cp, i: 0, t: 0, running: false, score: 0, combo: 1, chain: 0 };
    if (cp) { buildGates(cp); const s = cp[0]; const back = cp[1] ? Math.atan2(-(cp[1].x - s.x), -(cp[1].z - s.z)) : 0;
      // place you a little before the first gate, facing along the course
      const px = s.x + Math.sin(back) * 14, pz = s.z + Math.cos(back) * 14; player.go(px, pz); if (B.needs === 'fly') player.pos.y = s.y; player.face(back); player.look(back, -0.08); R.i = 0; }
    $('racename').textContent = `${B.icon} ${B.title}`; $('racebest').textContent = S.pb[id] != null ? `Best ${fmt(S.pb[id], B.unit)}` : '';
    hudShow(true); input(true); countdown(() => { input(false); R.running = true; });
  }
  const input = frozen => { /* hold still during the countdown */ player.state.frozenRace = frozen; };
  function stop(showToast = true) { api.active = null; gates.children.filter(c => c !== beam).forEach(c => gates.remove(c)); hudShow(false); if (showToast) game.toast('Race cancelled.'); }
  async function finish() {
    const R = api.active; const v = R.B.unit === 's' ? +R.t.toFixed(2) : Math.round(R.score); stop(false);
    const pb = S.pb[R.id], better = pb == null || (R.B.better === 'low' ? v < pb : v > pb);
    if (better) S.pb[R.id] = v; game.save();
    S.racesDone = (S.racesDone || 0) + 1;
    game.gain(better ? 40 : 15, better ? 'New personal best' : 'Race finished');
    let srv = null;
    if (url && R.B.unit) try { srv = await (await fetch(base() + '/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ board: R.id, name: getName(), value: v, aid: game.account?.acct?.()?.aid }) })).json(); } catch {}
    if (srv?.podium) { game.celebrate?.({ icon: '🏆', kicker: `#${srv.weekRank} this week`, title: 'Podium finish!', text: 'Top 3 on a weekly time trial: the Chrome Lime, Podium frame and Speed Demon title are yours.', kind: 'gold', sound: 'level', confettiN: 220 }); game.account?.sync(); }
    showBoard(R.id, { v, better, srv });
  }
  // ---------------------------------------------------------------- the races menu and boards
  // ---------------------------------------------------------------- the global XP leaderboard (one row per player)
  if (!S.pid) { S.pid = (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 20); game.save(); }
  const base = () => url.replace(/\/$/, '');
  let lastSent = -1, sentAt = 0, sending = false;
  async function report() { return null; }   // XP reaches the leaderboard through your account now (account.js)
  async function fetchXP() { if (!url) return null; try { return await (await fetch(base() + '/xp?pid=' + (game.account?.acct?.()?.aid || S.pid))).json(); } catch { return null; } }
  const esc = t => String(t).replace(/[<>&]/g, '');
  function boardHTML(d) {
    if (!url) return '<p class="hint">The leaderboard is offline.</p>';
    if (!d?.top) return '<p class="hint">Leaderboard unreachable right now. Your XP is saved and will be sent later.</p>';
    if (!d.top.length) return '<p class="hint">Nobody on the board yet. Earn some XP to take #1.</p>';
    const meIn = d.top.some(r => r.name === getName() && d.me && r.xp === d.me.xp);
    return `<ol class="board">${d.top.map((r, i) => `<li${d.me && r.name === d.me.name && r.xp === d.me.xp ? ' class="me"' : ''}><span>${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1 + '.'} ${esc(r.name)} <i class="hint">${game.levelName ? game.levelName(r.xp) : ''}</i></span><b>${r.xp.toLocaleString()} XP</b></li>`).join('')}</ol>` +
      (d.me && !meIn ? `<p class="hint">You: #${d.me.rank} of ${d.total} · ${d.me.xp.toLocaleString()} XP</p>` : d.me ? `<p class="hint">${d.total} players on the board</p>` : '');
  }
  async function showBoard(id, result) {
    game.open('races'); const B = BOARDS[id];
    $('races-body').innerHTML = `<h3>${B.icon} ${B.title}</h3>` + (result ? `<p class="bigres">${fmt(result.v, B.unit)} ${result.better ? '<span class="pbtag">New best! +40 XP</span>' : '<span class="hint">+15 XP</span>'}</p>` : '') +
      `<div class="cols"><div><h3>📅 This week</h3><div id="weekboard" class="hint">Loading…</div></div><div><h3>🏆 All time</h3><div id="allboard" class="hint">Loading…</div></div></div>` +
      `<p class="hint">Weekly boards reset every Monday. Finish in the top 3 of the week for podium gear.</p>` +
      `<div class="anki-row" style="margin-top:12px"><button class="primary" id="race-again">Again</button><button id="race-back">Back</button></div>`;
    $('race-again').onclick = () => start(id); $('race-back').onclick = menu;
    let sb = result?.srv?.ok ? result.srv : null; if (!sb && url) try { sb = await (await fetch(base() + '/scores?board=' + id)).json(); } catch {}
    const list = rows => !url ? '<p class="hint">Offline.</p>' : !rows?.length ? '<p class="hint">Nobody yet. Be first.</p>' : `<ol class="board">${rows.map((r, i) => `<li${r.name === getName() ? ' class="me"' : ''}><span>${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1 + '.'} ${esc(r.name)}</span><b>${fmt(r.value, B.unit)}</b></li>`).join('')}</ol>`;
    if ($('weekboard')) { $('weekboard').outerHTML = `<div id="weekboard">${list(sb?.week)}</div>`; $('allboard').outerHTML = `<div id="allboard">${list(sb?.top)}</div>`; }
    return;
    const d = (await report(true)) || (await fetchXP()); if ($('boardtable')) $('boardtable').outerHTML = `<div id="boardtable">${boardHTML(d)}</div>`;
  }
  async function menu() {
    game.open('races');
    $('races-body').innerHTML = `<h3>🏆 XP leaderboard</h3><p class="hint">Everyone ranked by total XP. You appear as <b>${esc(getName())}</b> (the name on the title screen).</p><div id="boardtable" class="hint">Loading…</div>` +
      `<h3 style="margin-top:16px">🏁 Races</h3><p class="hint">A finished run pays 15 XP, a personal best 40.</p><div class="racelist">` + Object.entries(BOARDS).map(([id, B]) =>
      `<div><b>${B.icon} ${B.title}</b><span class="hint">${S.pb[id] != null ? 'Your best ' + fmt(S.pb[id], B.unit) : 'Not run yet'}</span><button data-go="${id}" class="primary">${B.needs === 'gameday' ? 'How' : 'Race'}</button></div>`).join('') + '</div>';
    $('races-body').querySelectorAll('[data-go]').forEach(b => b.onclick = () => start(b.dataset.go));
    const d = (await report(true)) || (await fetchXP()); if ($('boardtable')) $('boardtable').outerHTML = `<div id="boardtable">${boardHTML(d)}</div>`;
  }
  setTimeout(() => report(true), 4000);
  $('btn-race').onclick = () => $('races').classList.contains('open') ? game.closeAll() : menu();
  $('races').querySelector('.close').onclick = () => game.closeAll();
  addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'KeyY' && !(document.querySelector('.modal.open') && !$('races').classList.contains('open'))) { $('races').classList.contains('open') ? game.closeAll() : menu(); } if (e.code === 'Escape' && api.active) stop(); });

  // ---------------------------------------------------------------- per frame
  let repT = 0;
  function update(dt, t) {
    repT += dt; if (repT > 20) { repT = 0; report(); }
    const R = api.active; if (!R) return;
    if (player.state.frozenRace) { player.state.speed = 0; }
    if (!R.running) return;
    R.t += dt;
    if (R.cp) {
      const c = R.cp[R.i], p = player.pos, last = R.i === R.cp.length - 1;
      R.cp.forEach((g, k) => { g.mesh.visible = k >= R.i && k < R.i + 3; g.mesh.material = k === R.i ? (last ? finishMat : glow) : faint; if (k === R.i) g.mesh.scale.setScalar(g.r * (0.8 + Math.sin(t * 5) * 0.04)); });
      beam.position.set(c.x, c.y + 50, c.z);
      if (Math.hypot(p.x - c.x, p.z - c.z, R.B.needs === 'fly' ? (p.y + 1 - c.y) : 0) < c.r) { R.i++; game.toast(last ? '🏁 Finish!' : `✓ ${R.i} / ${R.cp.length}`); if (R.i >= R.cp.length) return finish(); }
      // must keep to the vehicle: hopping off ends the run
      if ((R.B.needs === 'lime' && !game.riding()) || (R.B.needs === 'fly' && !player.flying && !(player.state.gearDir > 0))) { stop(false); game.toast('Run ended: you left your ride.'); return; }
      // arrow toward the next gate, relative to where the camera faces
      const ang = Math.atan2(c.x - p.x, c.z - p.z), cam = player.state.camYaw + Math.PI;
      arrow.style.transform = `translateX(-50%) rotate(${(-(ang - cam)) * 180 / Math.PI}deg)`;
      $('racetime').textContent = fmt(R.t, 's'); $('racecp').textContent = `${R.i} / ${R.cp.length}`;
    } else if (R.id === 'drift') {
      if (!player.driving) { stop(false); game.toast('Run ended: you got out.'); return; }
      const c = player.car, d = c.drift, v = player.state.speed;
      if (d > 0.35 && v > 8) { R.chain += dt; R.combo = Math.min(8, 1 + Math.floor(R.chain / 1.5)); R.score += d * v * 12 * R.combo * dt; }
      else if (R.chain > 0) { R.chain = Math.max(0, R.chain - dt * 3); if (R.chain === 0) R.combo = 1; }
      if (player.state.bonk > 0) { R.chain = 0; R.combo = 1; }
      const left = Math.max(0, 60 - R.t);
      $('racetime').textContent = `${Math.ceil(left)} s`; $('racecp').textContent = `${Math.round(R.score).toLocaleString()} pts ×${R.combo}`;
      if (left <= 0) finish();
    }
  }
  api.update = update; api.start = start; api.menu = menu; api.submit = async (id, v) => { S.pb[id] = BOARDS[id].better === 'low' ? Math.min(S.pb[id] ?? 1e9, v) : Math.max(S.pb[id] ?? -1, v); game.save(); return report(true); };
  api.report = report;
  api.showBoard = showBoard;
  return api;
}
