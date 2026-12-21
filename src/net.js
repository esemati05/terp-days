// net.js: multiplayer. Connects to the Terp Days server (server/, a Cloudflare Worker), sends your position about
// eight times a second, and draws everyone else: their outfit, name tag, and what they're doing (walking, on a
// Lime, flying, driving the coupe, sitting). Other players are drawn ~150 ms in the past and interpolated, so
// they move smoothly. Preset emotes only (no free-text chat). Without a server the game plays as before.
import * as THREE from 'three';

export const EMOTES = { wave: '👋', heart: '❤️', wow: '😮', laugh: '😂', turtle: '🐢', dance: '💃', gg: '👏', fire: '🔥' };
const $ = id => document.getElementById(id);

function nameTag(text, colour = '#fbf6ea') {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 64;
  g.font = '600 30px Georgia, serif'; const w = Math.min(244, g.measureText(text).width + 28);
  g.fillStyle = 'rgba(30,20,12,0.55)'; g.beginPath(); g.roundRect((256 - w) / 2, 10, w, 44, 22); g.fill();
  g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); s.scale.set(2.4, 0.6, 1); s.layers.set(1); s.renderOrder = 5; return s;
}

export function createNet({ scene, player, game, emotes, url, getName }) {
  const S = game.state, remotes = new Map();
  const api = { online: 0, connected: false, remotes, sendEmote: () => {}, url };
  const chip = $('netchip');
  if (!url) { if (chip) chip.hidden = true; return { ...api, update() {} }; }
  let ws = null, me = null, retry = 1000, lastSend = 0, lastPacket = '';

  function setChip() { if (!chip) return; chip.hidden = false; chip.textContent = api.connected ? `🟢 ${remotes.size + 1} online` : '⚪ connecting…'; }
  function addRemote(p) {
    if (remotes.has(p.id)) return remotes.get(p.id);
    const av = player.avatar(p.look), tag = nameTag(p.name || 'Terp');
    scene.add(av.root); scene.add(tag);
    const r = { id: p.id, name: p.name, av, tag, buf: [], mode: 'walk', v: 0, lv: 0, x: 0, y: -999, z: 0, yaw: 0, head: [0, 0, 0] };
    remotes.set(p.id, r); if (p.s) push(r, p.s); setChip(); return r;
  }
  function removeRemote(id) { const r = remotes.get(id); if (!r) return; scene.remove(r.av.root); scene.remove(r.tag); remotes.delete(id); setChip(); }
  function push(r, s) { r.buf.push({ t: performance.now(), p: s.p, m: s.m, v: s.v }); if (r.buf.length > 20) r.buf.shift(); r.lv = s.lv ?? r.lv; }

  function connect() {
    try { ws = new WebSocket(url.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws'); } catch { return later(); }
    setChip();
    ws.onopen = () => { retry = 1000; ws.send(JSON.stringify({ t: 'hello', name: getName(), look: S.look })); };
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'welcome') { me = m.id; api.connected = true; for (const id of [...remotes.keys()]) removeRemote(id); for (const p of m.players) addRemote(p); setChip(); }
      else if (m.t === 'you') { api.myName = m.name; }
      else if (m.t === 'join') { const r = remotes.get(m.id); if (r) removeRemote(m.id); addRemote(m); game.toast(`👋 ${m.name} just got to campus`); }
      else if (m.t === 'leave') removeRemote(m.id);
      else if (m.t === 's') { const r = remotes.get(m.id) || addRemote({ id: m.id, name: 'Terp' }); push(r, m); }
      else if (m.t === 'e') { const r = remotes.get(m.id); if (r && EMOTES[m.k]) emotes.show(r, 'emoji:' + EMOTES[m.k]); }
    };
    ws.onclose = () => { api.connected = false; setChip(); later(); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }
  function later() { setTimeout(connect, retry); retry = Math.min(20000, retry * 1.8); }
  connect();

  api.sendEmote = k => { if (!EMOTES[k]) return; if (k === 'wave') player.wave?.(); emotes.show({ get head() { return [player.pos.x, player.pos.y + 2.1, player.pos.z]; } }, 'emoji:' + EMOTES[k]); if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'e', k })); };
  api.rename = () => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'hello', name: getName(), look: S.look })); };

  // the emote wheel: V or the 😀 button
  const wheel = $('emotewheel');
  if (wheel) {
    wheel.innerHTML = Object.entries(EMOTES).map(([k, e]) => `<button data-k="${k}" title="${k}">${e}</button>`).join('');
    wheel.querySelectorAll('button').forEach(b => b.onclick = () => { api.sendEmote(b.dataset.k); wheel.classList.remove('show'); });
    $('btn-emote').hidden = false; $('btn-emote').onclick = () => wheel.classList.toggle('show');
    addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat && !document.querySelector('.modal.open')) wheel.classList.toggle('show'); });
  }

  const mode = () => player.driving ? 'car' : player.flying ? 'fly' : game.riding?.() ? 'lime' : player.state.sit ? 'sit' : 'walk';
  function update(dt, t) {
    // send: ~8 times a second while anything changes, every 2 s otherwise
    const now = performance.now();
    if (ws && ws.readyState === 1 && now - lastSend > 120) {
      const p = player.pos, pk = JSON.stringify({ t: 's', p: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +player.state.yaw.toFixed(3)], m: mode(), v: +player.state.speed.toFixed(1), lv: game.level().idx });
      if (pk !== lastPacket || now - lastSend > 2000) { ws.send(pk); lastPacket = pk; lastSend = now; }
    }
    // draw everyone ~150 ms behind, interpolating between the two packets around that moment
    const rt = now - 150;
    for (const r of remotes.values()) {
      const b = r.buf; if (!b.length) continue;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > rt) i--;
      const A = b[Math.max(0, i - 1)], B = b[i], k = B.t === A.t ? 1 : Math.min(1, Math.max(0, (rt - A.t) / (B.t - A.t)));
      const lerp = (u, w) => u + (w - u) * k, dy = Math.atan2(Math.sin(B.p[3] - A.p[3]), Math.cos(B.p[3] - A.p[3]));
      r.x = lerp(A.p[0], B.p[0]); r.y = lerp(A.p[1], B.p[1]); r.z = lerp(A.p[2], B.p[2]); r.yaw = A.p[3] + dy * k; r.mode = B.m; r.v = B.v;
      r.av.root.position.set(r.x, r.y, r.z); r.av.root.rotation.y = r.yaw; r.av.set(r.mode, r.v, t, dt);
      const top = r.mode === 'car' ? 2.0 : r.mode === 'fly' ? 2.5 : 2.25;
      r.tag.position.set(r.x, r.y + top, r.z); r.head = [r.x, r.y + top + 0.5, r.z];
      if (now - B.t > 15000) removeRemote(r.id);   // silent for 15 s: gone
    }
  }
  return Object.assign(api, { update });
}
