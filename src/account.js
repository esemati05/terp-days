// account.js: your Terp Days account. Made for you the first time you play (no sign-up, no password): the server
// keeps your save and decides what you own. A "save code" restores everything on another device: your phone in
// lecture and your laptop at night are the same character.
// Without a server (offline, or ?net=off) the game works out what you own locally from the same rules.
import { ownedFor, activeEvents, weekKey, dayKey, BY_ID, RARITY, SLOTS, DEFAULT_FIT, sanitizeFit, rarest } from '../server/src/shared.js';

const ACCT = 'terpdays.acct.v1', SAVE = 'terpdays.save.v1';
const $ = id => document.getElementById(id);

export function createAccount({ game, url, getName, net }) {
  const S = game.state;
  const base = () => url.replace(/\/$/, '');
  let acct = null; try { acct = JSON.parse(localStorage.getItem(ACCT) || 'null'); } catch {}
  S.fit = { ...DEFAULT_FIT, ...(S.fit || {}) };
  // older saves: hats and the shell pack used to live in the outfit colours
  if (S.look?.hat && S.look.hat !== 'none' && S.fit.hat === 'hat-none') S.fit.hat = S.look.hat;
  if (S.look?.pack === 'shell') { S.fit.pack = 'shell'; S.look.pack = '#2b2b2f'; }
  if (S.look) delete S.look.hat;
  S.events = [...new Set([...(S.events || []), ...activeEvents()])];

  let lastFitKey = '';
  const api = { ready: false, online: false, server: null, onChange: [], afterSync: [], acct: () => acct, code: () => acct ? acct.code : null };
  const listeners = f => api.onChange.push(f);
  const changed = () => api.onChange.forEach(f => { try { f(); } catch (e) { console.warn(e); } });

  // what the game knows about you, for the unlock rules
  api.facts = () => ({ lv: game.level().idx, prestige: S.prestige || 0, bestStreak: S.bestStreak || 0, ach: S.ach || [], eggs: Object.keys(S.found || {}).length,
    visits: (S.bvisits || []).length, dining: (S.dinedAt || []).length, events: S.events || [], champ: !!S.champ, podium: !!S.podium, weekly: S.weeklyOwned || [] });
  // what you own: the server's word when there is a server, otherwise the same rules worked out here
  api.owned = () => new Set(url && api.server ? api.server.owned : [...new Set([...(S.ownedLocal || []), ...ownedFor(api.facts())])]);
  api.has = id => api.owned().has(id);

  // ---------------------------------------------------------------- unlock moments
  let shownOwned = null;
  function announce(ids) {
    const items = ids.map(id => BY_ID[id]).filter(c => c && !c.unlock.def).sort((a, b) => RARITY[b.rarity].rank - RARITY[a.rarity].rank);
    if (!items.length) return;
    items.slice(0, 3).forEach((c, i) => setTimeout(() => game.celebrate?.({ icon: '✨', kicker: `New ${RARITY[c.rarity].name} ${SLOTS[c.slot].replace(/s$/, '').toLowerCase()}`, title: c.name,
      text: items.length > 3 && i === 2 ? `…and ${items.length - 3} more. Open your wardrobe (C) to wear them.` : 'Open your wardrobe (C) to wear it.', kind: c.rarity === 'mythic' || c.rarity === 'legendary' ? 'gold' : 'found', sound: 'found', confettiN: [40, 70, 110, 170, 240][RARITY[c.rarity].rank], rarity: c.rarity }), 600 + i * 6800));
    net?.sendFx?.('unlock', items[0].rarity);
  }
  function checkLocalUnlocks() {   // offline: the same moments, from the local rules
    if (url && api.server) return;
    const now = ownedFor(api.facts()); S.ownedLocal = [...new Set([...(S.ownedLocal || []), ...now])];
    if (shownOwned) announce(now.filter(id => !shownOwned.has(id)));
    shownOwned = new Set(S.ownedLocal);
  }

  // ---------------------------------------------------------------- talking to the server
  async function post(path, body) { const r = await fetch(base() + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
  async function ensure() {
    if (acct || !url) return acct;
    try { const r = await post('/acct/new', { name: getName() }); if (r.ok && /^[a-z0-9]{8}$/.test(r.aid || '') && r.key) { acct = { aid: r.aid, key: r.key, code: r.code }; localStorage.setItem(ACCT, JSON.stringify(acct)); } } catch {}
    return acct;
  }
  const saveBlob = () => { try { return localStorage.getItem(SAVE) || JSON.stringify(S); } catch { return JSON.stringify(S); } };
  let syncing = false, pending = false, lastSync = 0;
  async function sync() {
    if (!url) { checkLocalUnlocks(); changed(); return; }
    if (syncing) { pending = true; return; }
    syncing = true;
    try {
      if (!(await ensure())) return;
      const D = S.daily, today = new Date(), localDay = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
      const W = S.weekly2;
      const r = await post('/acct/sync', { aid: acct.aid, key: acct.key, name: getName(), xp: S.xp, ach: S.ach || [], eggs: Object.keys(S.found || {}).length,
        visits: (S.bvisits || []).length, dining: (S.dinedAt || []).length, questToday: !!(D && D.day === localDay && D.done.length > 0),
        weeklyDone: W && W.week === weekKey() && W.done.length >= 3 ? W.week : null, fit: S.fit, look: S.look, save: saveBlob(), oldPid: S.pid || '' });
      if (!r.ok) { if (r.error === 'bad key') { localStorage.removeItem(ACCT); acct = null; } return; }
      const first = !api.server; api.server = r; api.online = true; api.ready = true; lastSync = Date.now();
      // remember what the server knows, for offline play
      Object.assign(S, { prestige: r.prestige, streak: r.streak, bestStreak: r.bestStreak, events: r.events, champ: r.champ, podium: r.podium, weeklyOwned: r.weekly, team: r.team, ownedLocal: r.owned });
      S.fit = sanitizeFit(S.fit, r.owned);
      if (!first || (r.fresh || []).length < 20) announce(r.fresh || []);   // (a first sync of an old save unlocks lots at once: no banner storm)
      else if (r.fresh.length) game.celebrate?.({ icon: '🎁', kicker: 'Your account is set up', title: `${r.fresh.length} items unlocked`, text: 'Everything you earned so far is in your wardrobe (C).', kind: 'gold', sound: 'found', confettiN: 160 });
      game.save(); changed();
      const fk = JSON.stringify([r.fit, r.team, r.lv, r.prestige, r.streak]); if (fk !== lastFitKey) { lastFitKey = fk; api.afterSync.forEach(f => f()); }   // tell the room what you look like now
    } catch { api.online = false; } finally { syncing = false; if (pending) { pending = false; setTimeout(sync, 400); } }
  }
  let soon = 0; api.syncSoon = () => { clearTimeout(soon); soon = setTimeout(sync, 1500); };
  api.sync = sync;
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 30000);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && url && acct) { try { navigator.sendBeacon?.(base() + '/acct/sync', new Blob([JSON.stringify({ aid: acct.aid, key: acct.key, name: getName(), xp: S.xp, fit: S.fit, look: S.look, save: saveBlob() })], { type: 'text/plain' })); } catch {} } });
  setTimeout(sync, 1200);

  // anything that can unlock something syncs soon after
  const prevGain = game.onGain; game.onGain = (n, why) => { prevGain?.(n, why); api.syncSoon(); checkLocalUnlocks(); };
  const prevLevel = game.onLevelUp; game.onLevelUp = (L) => { prevLevel?.(L); net?.sendFx?.('levelup', 'epic'); sync(); };

  api.equip = (slot, id) => { if (!api.has(id) || BY_ID[id]?.slot !== slot) return false; S.fit[slot] = id; game.save(); changed(); api.syncSoon(); return true; };
  api.prestige = async () => {
    if (!url || !acct) { S.prestige = (S.prestige || 0) + 1; S.xpLife = (S.xpLife || 0) + S.xp; S.xp = 0; game.save(); checkLocalUnlocks(); changed(); return { ok: true, prestige: S.prestige }; }
    await sync();
    const r = await post('/acct/prestige', { aid: acct.aid, key: acct.key }).catch(() => ({ ok: false, error: 'Could not reach the server.' }));
    if (r.ok) { S.xp = 0; S.prestige = r.prestige; api.server = r; S.ownedLocal = r.owned; game.save(); announce(r.fresh || []); net?.sendFx?.('prestige', 'mythic'); changed(); }
    return r;
  };
  api.setTeam = async team => {
    if (!url || !acct) { S.team = team; game.save(); changed(); return { ok: true }; }
    const r = await post('/acct/team', { aid: acct.aid, key: acct.key, team }).catch(() => ({ ok: false, error: 'Could not reach the server.' }));
    if (r.ok) { S.team = r.team; api.server = { ...api.server, ...r }; game.save(); changed(); }
    return r;
  };
  api.restore = async code => {
    const r = await post('/acct/load', { code }).catch(() => ({ ok: false, error: 'Could not reach the server.' }));
    if (!r.ok) return r;
    try { if (r.save) localStorage.setItem(SAVE, r.save); localStorage.setItem(ACCT, JSON.stringify({ aid: r.aid, key: r.key, code: `${r.aid}-${r.key}` })); } catch {}
    location.reload(); return r;
  };
  api.profile = () => {   // the card other players would see
    const o = [...api.owned()], r = rarest(o);
    return { name: getName(), lv: game.level().idx, prestige: S.prestige || 0, team: S.team || '', streak: api.server?.streak ?? S.streak ?? 0, owned: o.filter(id => !BY_ID[id]?.unlock?.def).length, rarest: r?.id || null, fit: S.fit, look: S.look };
  };

  // ---------------------------------------------------------------- the save-code panel
  function renderSave() {
    const c = acct?.code;
    $('save-body').innerHTML = url ? `
      <p class="hint">Your progress is saved to the Terp Days server. To play the same character on another device (your phone in lecture, your laptop at night), open the game there and restore with this code. Keep it private: it is the key to your save.</p>
      <div class="savecode"><code>${c ? c.toUpperCase() : 'Setting up…'}</code><button id="save-copy">Copy</button></div>
      <h3>Restore on this device</h3>
      <p class="hint">Got a code from another device? Paste it here. This replaces what's on this device.</p>
      <div class="savecode"><input id="save-input" placeholder="xxxxxxxx-xxxxxxxxxxxxxxxx" autocomplete="off" spellcheck="false"><button id="save-restore">Restore</button></div>
      <p id="save-msg" class="hint"></p>` : '<p class="hint">Cloud saves need the Terp Days server, which is off right now. Your progress is saved on this device.</p>';
    $('save-copy')?.addEventListener('click', () => { navigator.clipboard?.writeText(c || ''); game.toast('📋 Save code copied'); });
    $('save-restore')?.addEventListener('click', async () => { $('save-msg').textContent = 'Restoring…'; const r = await api.restore($('save-input').value); if (!r.ok) $('save-msg').textContent = r.error || 'That did not work.'; });
  }
  api.openSave = () => { game.open('savepanel'); renderSave(); };
  $('savepanel')?.querySelector('.close')?.addEventListener('click', () => game.closeAll());
  return api;
}
