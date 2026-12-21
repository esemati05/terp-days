// net.js: multiplayer. Connects to the Terp Days server (server/, a Cloudflare Worker), sends your position about
// eight times a second, and draws everyone else: their outfit and cosmetics (as their account says they own them),
// name tag with frame and title, trails and auras, and what they're doing (walking, on a Lime, flying, driving the
// coupe, sitting). Other players are drawn ~150 ms in the past and interpolated, so they move smoothly.
// Preset emotes only (no free-text chat). Without a server the game plays as before.
import * as THREE from 'three';
import { BASIC_EMOTES, BY_ID, DEFAULT_FIT } from '../server/src/shared.js';
import { tagCanvas } from './cosmetics.js';

export const EMOTES = BASIC_EMOTES;
const $ = id => document.getElementById(id);
const emojiOf = k => BASIC_EMOTES[k] || BY_ID[k]?.emoji;

function nameTag(info) {
  const t = new THREE.CanvasTexture(tagCanvas(info)); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); s.scale.set(3.0, 1.03, 1); s.layers.set(1); s.renderOrder = 5; return s;
}

export function createNet({ scene, player, game, emotes, url, getName, fx, account, room }) {
  const S = game.state, remotes = new Map();
  const api = { online: 0, connected: false, remotes, sendEmote: () => {}, sendFx: () => {}, url, room: room || null };
  const chip = $('netchip');
  if (!url) { if (chip) chip.hidden = true; return { ...api, update() {}, rename() {} }; }
  let ws = null, me = null, retry = 1000, lastSend = 0, lastPacket = '';

  function setChip() { if (!chip) return; chip.hidden = false; chip.textContent = api.connected ? `🟢 ${remotes.size + 1} online${api.room ? ' · room ' + api.room.toUpperCase() : ''}` : '⚪ connecting…'; }
  const tagInfo = p => ({ name: p.name || 'Terp', title: p.prof?.fit?.title, frame: p.prof?.fit?.frame, lv: p.prof?.lv ?? p.lv ?? 0, prestige: p.prof?.prestige || 0, team: p.prof?.team });
  function addRemote(p) {
    if (remotes.has(p.id)) return remotes.get(p.id);
    const fit = { ...DEFAULT_FIT, ...(p.prof?.fit || {}) }, look = { ...(p.look || {}), fit };
    const av = player.avatar(look), tag = nameTag(tagInfo(p));
    scene.add(av.root); scene.add(tag);
    const h = fx?.attach(); h?.set(fit);
    const r = { id: p.id, name: p.name, prof: p.prof || null, look: p.look, av, tag, fx: h, buf: [], mode: 'walk', v: 0, lv: p.prof?.lv || 0, x: 0, y: -999, z: 0, yaw: 0, head: [0, 0, 0] };
    remotes.set(p.id, r); if (p.s) push(r, p.s); setChip(); return r;
  }
  function removeRemote(id) { const r = remotes.get(id); if (!r) return; scene.remove(r.av.root); scene.remove(r.tag); r.tag.material.map.dispose(); r.fx?.dispose(); remotes.delete(id); setChip(); }
  function push(r, s) { r.buf.push({ t: performance.now(), p: s.p, m: s.m, v: s.v }); if (r.buf.length > 20) r.buf.shift(); if (s.lv != null && s.lv !== r.lv && !r.prof) r.lv = s.lv; }

  const hello = () => { const a = account?.acct?.(); return JSON.stringify({ t: 'hello', name: getName(), look: S.look, aid: a?.aid, key: a?.key }); };
  function connect() {
    try { ws = new WebSocket(url.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws' + (api.room ? '?room=f-' + api.room : '')); } catch { return later(); }
    setChip();
    ws.onopen = () => { retry = 1000; ws.send(hello()); };
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'welcome') { me = m.id; api.connected = true; for (const id of [...remotes.keys()]) removeRemote(id); for (const p of m.players) addRemote(p); setChip(); }
      else if (m.t === 'you') { api.myName = m.name; api.myProf = m.prof; }
      else if (m.t === 'join') { const was = remotes.get(m.id); if (was) { m.s = null; const b = was.buf; removeRemote(m.id); const r = addRemote(m); r.buf = b; } else { addRemote(m); game.toast(`👋 ${m.name} just got to campus`); } }
      else if (m.t === 'leave') removeRemote(m.id);
      else if (m.t === 's') { const r = remotes.get(m.id) || addRemote({ id: m.id, name: 'Terp' }); push(r, m); }
      else if (m.t === 'e') { const r = remotes.get(m.id), em = emojiOf(m.k); if (r && em) emotes.show(r, 'emoji:' + em); }
      else if (m.t === 'fx') { const r = remotes.get(m.id); if (r) { fx?.burst(r.x, r.y, r.z, m.r); if (m.k === 'levelup') game.toast(`🎓 ${r.name} levelled up!`); if (m.k === 'prestige') game.toast(`★ ${r.name} just prestiged!`, 'rare'); } }
    };
    ws.onclose = () => { api.connected = false; setChip(); later(); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }
  function later() { setTimeout(connect, retry); retry = Math.min(20000, retry * 1.8); }
  connect();
  account?.afterSync?.push(() => api.rename());

  const myEmotes = () => ({ ...BASIC_EMOTES, ...Object.fromEntries([...(account?.owned?.() || [])].filter(id => BY_ID[id]?.slot === 'emote').map(id => [id, BY_ID[id].emoji])) });
  api.sendEmote = k => { const em = myEmotes()[k]; if (!em) return; if (k === 'wave') player.wave?.(); emotes.show({ get head() { return [player.pos.x, player.pos.y + 2.1, player.pos.z]; } }, 'emoji:' + em); if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'e', k })); };
  api.sendFx = (k, r) => { fx?.burst(player.pos.x, player.pos.y, player.pos.z, r); if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'fx', k, r })); };
  api.rename = () => { if (ws && ws.readyState === 1) ws.send(hello()); };
  api.joinRoom = code => { api.room = code ? String(code).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || null : null; try { ws?.close(); } catch {} for (const id of [...remotes.keys()]) removeRemote(id); retry = 300; setChip(); };

  // the emote wheel: V or the 😀 button (the basics plus any emotes you've unlocked)
  const wheel = $('emotewheel');
  function fillWheel() {
    if (!wheel) return;
    wheel.innerHTML = Object.entries(myEmotes()).map(([k, e]) => `<button data-k="${k}" title="${k.replace(/^e-/, '')}">${e}</button>`).join('');
    wheel.querySelectorAll('button').forEach(b => b.onclick = () => { api.sendEmote(b.dataset.k); wheel.classList.remove('show'); });
  }
  if (wheel) {
    fillWheel(); account?.onChange?.push(fillWheel);
    $('btn-emote').hidden = false; $('btn-emote').onclick = () => { fillWheel(); wheel.classList.toggle('show'); };
    addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat && !document.querySelector('.modal.open')) { fillWheel(); wheel.classList.toggle('show'); } });
  }

  const mode = () => player.driving ? 'car' : player.flying ? 'fly' : game.riding?.() ? 'lime' : player.state.sit ? 'sit' : 'walk';
  function update(dt, t) {
    const now = performance.now();
    if (ws && ws.readyState === 1 && now - lastSend > 120) {
      const p = player.pos, pk = JSON.stringify({ t: 's', p: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +player.state.yaw.toFixed(3)], m: mode(), v: +player.state.speed.toFixed(1), lv: game.level().idx });
      if (pk !== lastPacket || now - lastSend > 2000) { ws.send(pk); lastPacket = pk; lastSend = now; }
    }
    const rt = now - 150;
    for (const r of remotes.values()) {
      const b = r.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > rt) i--;
      const A = b[Math.max(0, i - 1)], B = b[i], k = B.t === A.t ? 1 : Math.min(1, Math.max(0, (rt - A.t) / (B.t - A.t)));
      const lerp = (u, w) => u + (w - u) * k, dy = Math.atan2(Math.sin(B.p[3] - A.p[3]), Math.cos(B.p[3] - A.p[3]));
      r.x = lerp(A.p[0], B.p[0]); r.y = lerp(A.p[1], B.p[1]); r.z = lerp(A.p[2], B.p[2]); r.yaw = A.p[3] + dy * k; r.mode = B.m; r.v = B.v;
      r.av.root.position.set(r.x, r.y, r.z); r.av.root.rotation.y = r.yaw; r.av.set(r.mode, r.v, t, dt);
      const top = r.mode === 'car' ? 2.1 : r.mode === 'fly' ? 2.6 : 2.4;
      r.tag.position.set(r.x, r.y + top, r.z); r.head = [r.x, r.y + top + 0.5, r.z];
      r.fx?.update(dt, t, r.x, r.y, r.z, r.v > 0.5, r.mode !== 'car');
      if (now - B.t > 15000) removeRemote(r.id);
    }
  }
  api.players = () => [...remotes.values()];
  return Object.assign(api, { update });
}
