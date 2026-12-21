// Terp Days server: live players (a WebSocket relay per room), accounts (cloud saves and everything you've unlocked),
// college teams, and leaderboards.
//   GET  /ws?room=campus            -> WebSocket; up to 40 players a room, then campus-2 ... (friends: room=f-abcd)
//   POST /acct/new {name}           -> a new account: { aid, key, code }  (the code restores it on any device)
//   POST /acct/sync {aid, key, ...} -> send progress, get back what the server says you own (cosmetics, streak ...)
//   POST /acct/load {code}          -> the save for a restore code
//   POST /acct/prestige {aid, key}  -> at Testudo Legend: back to Freshman for a prestige star
//   POST /acct/team {aid, key, team}-> pick your college (changeable once a week)
//   GET  /teams                     -> this week's college standings and last week's winner
//   GET  /scores?board=lime-mall    -> top 10 this week and all time   POST /scores {board, name, value, aid}
//   GET  /xp?pid=...                -> the lifetime XP leaderboard     GET /online -> players online
// No free-text chat: players can only send preset emotes, and names are filtered. The server, not the game, decides
// what you own, from rules in shared.js, so cosmetics can't be handed out from the browser console.
import { DurableObject } from 'cloudflare:workers';
import { levelFor, PRESTIGE_AT, ownedFor, sanitizeFit, rarest, activeEvents, dayKey, weekKey, weeklyItem, TEAMS, BASIC_EMOTES, BY_ID, DEFAULT_FIT } from './shared.js';

const ORIGINS = ['https://esemati05.github.io', 'http://127.0.0.1:5391', 'http://localhost:5391'];
const cors = req => { const o = req.headers.get('Origin') || ''; return { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' }; };
const json = (req, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...cors(req) } });

// names: letters, digits, spaces, a few marks; 16 characters; a small blocklist (a fan game, anyone can join)
const BLOCK = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fag', 'retard', 'whore', 'slut', 'rape', 'nazi', 'hitler', 'kkk', 'dick', 'pussy', 'cock'];
export function cleanName(n) {
  let s = String(n || '').normalize('NFKC').replace(/[^\p{L}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  const flat = s.toLowerCase().replace(/[^a-z]/g, '').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's');
  if (!s || BLOCK.some(w => flat.includes(w))) s = 'Terp ' + Math.floor(1000 + Math.random() * 9000);
  return s;
}
const hex = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) ? v : null;
const cleanLook = L => { L = L || {}; return { hoodie: hex(L.hoodie), pants: hex(L.pants), skin: hex(L.skin), hair: hex(L.hair), shoes: hex(L.shoes), pack: hex(L.pack) }; };
const rand = (n, abc = 'abcdefghjkmnpqrstuvwxyz23456789') => { const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map(x => abc[x % abc.length]).join(''); };
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('terpdays:' + s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const cleanAid = a => String(a || '').replace(/[^a-z0-9]/g, '').slice(0, 12);
async function body(req) { const t = await req.text(); if (t.length > 120000) throw new Error('too big'); return JSON.parse(t); }

export default {
  async fetch(req, env) {
    const url = new URL(req.url), P = url.pathname;
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    const boards = env.BOARDS.get(env.BOARDS.idFromName('main'));
    if (P === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      let room = (url.searchParams.get('room') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24);
      if (!room) room = await boards.pickRoom();
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(new Request(req.url.replace(/room=[^&]*&?/, '') + (req.url.includes('?') ? '&' : '?') + 'r=' + room, req));
    }
    try {
      if (P.startsWith('/acct/') && req.method === 'POST') {
        const b = await body(req), ip = req.headers.get('CF-Connecting-IP') || '?', now = Date.now();
        if (P === '/acct/new') {
          if (!(await boards.allow('new' + ip, 8000))) return json(req, { ok: false, error: 'slow down' }, 429);
          const aid = rand(8), key = rand(16);
          await env.ACCOUNTS.get(env.ACCOUNTS.idFromName(aid)).create(aid, await sha(key), cleanName(b.name), now);
          return json(req, { ok: true, aid, key, code: `${aid}-${key}` });
        }
        if (P === '/acct/load') {
          const m = String(b.code || '').trim().toLowerCase().replace(/\s/g, '').match(/^(?:td-)?([a-z0-9]{8})-([a-z0-9]{16})$/);
          if (!m) return json(req, { ok: false, error: 'That code does not look right.' });
          if (!(await boards.allow('load' + ip, 3000))) return json(req, { ok: false, error: 'slow down' }, 429);
          const r = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName(m[1])).load(await sha(m[2]));
          return json(req, r.ok ? { ...r, aid: m[1], key: m[2] } : r);
        }
        const aid = cleanAid(b.aid); if (aid.length !== 8) return json(req, { ok: false, error: 'no account' }, 400);
        const acct = env.ACCOUNTS.get(env.ACCOUNTS.idFromName(aid)), kh = await sha(String(b.key || ''));
        if (P === '/acct/sync') {
          const week = weekKey(now), prevWinner = await boards.teamWinner(week - 1);
          const r = await acct.sync(kh, b, now, { week, events: activeEvents(now), prevWinner, today: dayKey(now), yesterday: dayKey(now - 864e5) });
          if (r.ok) { if (r.team && r.delta > 0) await boards.teamAdd(r.team, week, r.delta); await boards.xpPut(aid, r.name, r.lifetime, now, String(b.oldPid || '').replace(/[^a-z0-9-]/gi, '').slice(0, 40)); }
          if (r.ok) delete r.delta;
          return json(req, r);
        }
        if (P === '/acct/prestige') return json(req, await acct.prestige(kh, Date.now()));
        if (P === '/acct/team') return json(req, await acct.setTeam(kh, String(b.team || ''), now));
        return json(req, { ok: false, error: 'unknown' }, 404);
      }
      if (P === '/teams') return json(req, await boards.teams(weekKey()));
      if (P === '/scores' && req.method === 'GET') return json(req, await boards.top(url.searchParams.get('board') || ''));
      if (P === '/scores' && req.method === 'POST') {
        const b = await body(req), r = await boards.submit(b, req.headers.get('CF-Connecting-IP') || '?', weekKey());
        if (r.ok && r.weekRank <= 3 && cleanAid(b.aid).length === 8) { await env.ACCOUNTS.get(env.ACCOUNTS.idFromName(cleanAid(b.aid))).grantPodium().catch(() => {}); r.podium = true; }
        return json(req, r);
      }
      if (P === '/xp' && req.method === 'GET') return json(req, await boards.xpTop(url.searchParams.get('pid') || ''));
      if (P === '/xp' && req.method === 'POST') return json(req, { ok: false, error: 'XP is reported through your account now' });
      if (P === '/online') return json(req, await boards.online());
    } catch (e) { return json(req, { ok: false, error: 'bad request' }, 400); }
    return json(req, { ok: true, game: 'Terp Days' });
  },
};

// ---------------------------------------------------------------- an account: one Durable Object per player
// Holds the save (so it follows you between devices) and the facts the server trusts: XP (rate-capped), prestige,
// daily streak (counted by the server's calendar), limited-time events you were around for, podiums, championships.
// Achievements, easter eggs and building visits are reported by the game (sanity-limited); everything you own is
// worked out here from those facts and kept: once owned, always owned.
export class Account extends DurableObject {
  async get() { return (await this.ctx.storage.get('a')) || null; }
  async put(A) { await this.ctx.storage.put('a', A); }
  async create(aid, kh, name, now) {
    if (await this.get()) throw new Error('exists');
    await this.put({ aid, kh, name, created: now, xp: 0, xpAt: now, synced: false, life: 0, prestige: 0, streak: 0, bestStreak: 0, lastQuestDay: '',
      ach: [], eggs: 0, visits: 0, dining: 0, events: [], champ: false, podium: false, weekly: [], owned: [], fit: { ...DEFAULT_FIT }, team: '', teamAt: 0, wk: {}, look: {}, save: '' });
  }
  facts(A) { return { lv: levelFor(A.xp).idx, prestige: A.prestige, bestStreak: A.bestStreak, ach: A.ach, eggs: A.eggs, visits: A.visits, dining: A.dining, events: A.events, champ: A.champ, podium: A.podium, weekly: A.weekly }; }
  view(A, fresh = []) {
    const today = dayKey(), y = dayKey(Date.now() - 864e5), streak = A.lastQuestDay === today || A.lastQuestDay === y ? A.streak : 0;
    return { ok: true, aid: A.aid, name: A.name, xp: A.xp, lv: levelFor(A.xp).idx, lifetime: A.life + A.xp, prestige: A.prestige, streak, bestStreak: A.bestStreak, questToday: A.lastQuestDay === today,
      owned: A.owned, fresh, fit: A.fit, team: A.team, teamAt: A.teamAt, events: A.events, champ: A.champ, podium: A.podium, weekly: A.weekly };
  }
  regrant(A) { const before = new Set(A.owned), now = ownedFor(this.facts(A)); A.owned = [...new Set([...A.owned, ...now])]; return A.owned.filter(id => !before.has(id)); }
  async sync(kh, b, now, ctx) {
    const A = await this.get(); if (!A || A.kh !== kh) return { ok: false, error: 'bad key' };
    A.name = cleanName(b.name || A.name);
    // XP: may rise only about as fast as the game hands it out. A first sync may bring up to 15,000 (older saves).
    const claim = Math.floor(Number(b.xp)); let delta = 0;
    if (Number.isFinite(claim) && claim >= 0) {
      const cap = A.synced ? A.xp + 400 + (now - A.xpAt) / 60000 * 250 : 15000, nx = Math.min(claim, Math.floor(cap));
      delta = Math.max(0, nx - A.xp); A.xp = nx; A.xpAt = now; A.synced = true;
    }
    const wk = A.wk || {}; wk[ctx.week] = (wk[ctx.week] || 0) + delta; for (const k of Object.keys(wk)) if (+k < ctx.week - 3) delete wk[k]; A.wk = wk;
    // what the game reports
    if (Array.isArray(b.ach)) A.ach = [...new Set([...A.ach, ...b.ach.filter(a => typeof a === 'string' && /^[a-z0-9]{1,16}$/.test(a)).slice(0, 60)])];
    const num = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));
    A.eggs = Math.max(A.eggs, num(b.eggs, 7)); A.visits = Math.max(A.visits, num(b.visits, 2000)); A.dining = Math.max(A.dining, num(b.dining, 4));
    // the daily streak: a day counts when you finished at least one daily challenge, by the server's calendar
    if (b.questToday && A.lastQuestDay !== ctx.today) { A.streak = A.lastQuestDay === ctx.yesterday ? A.streak + 1 : 1; A.lastQuestDay = ctx.today; A.bestStreak = Math.max(A.bestStreak, A.streak); }
    if (b.weeklyDone === ctx.week) { const it = weeklyItem(ctx.week); if (!A.weekly.includes(it)) A.weekly.push(it); }
    for (const e of ctx.events) if (!A.events.includes(e)) A.events.push(e);
    if (ctx.prevWinner && A.team === ctx.prevWinner && (A.wk[ctx.week - 1] || 0) >= 100) A.champ = true;
    const fresh = this.regrant(A);
    if (b.fit) A.fit = sanitizeFit(b.fit, A.owned);
    if (b.look) A.look = cleanLook(b.look);
    if (typeof b.save === 'string' && b.save.length < 100000) A.save = b.save;
    await this.put(A);
    return { ...this.view(A, fresh), delta, lifetime: A.life + A.xp };
  }
  async load(kh) { const A = await this.get(); if (!A || A.kh !== kh) return { ok: false, error: 'No save matches that code.' }; return { ...this.view(A), save: A.save }; }
  async prestige(kh, now) {
    const A = await this.get(); if (!A || A.kh !== kh) return { ok: false, error: 'bad key' };
    if (levelFor(A.xp).idx < PRESTIGE_AT) return { ok: false, error: 'Reach Testudo Legend first.' };
    A.life += A.xp; A.xp = 0; A.xpAt = now; A.prestige += 1;
    const fresh = this.regrant(A); await this.put(A); return this.view(A, fresh);
  }
  async setTeam(kh, team, now) {
    const A = await this.get(); if (!A || A.kh !== kh) return { ok: false, error: 'bad key' };
    if (!TEAMS[team]) return { ok: false, error: 'unknown college' };
    if (A.team && A.team !== team && now - A.teamAt < 7 * 864e5) return { ok: false, error: `You can switch colleges again in ${Math.ceil((7 * 864e5 - (now - A.teamAt)) / 864e5)} days.` };
    if (A.team !== team) { A.team = team; A.teamAt = now; } await this.put(A); return this.view(A);
  }
  async grantPodium() { const A = await this.get(); if (!A) return; A.podium = true; this.regrant(A); await this.put(A); }
  // what other players see (no key needed for this, but only the owner's key unlocks it in a room)
  async profile(kh) {
    const A = await this.get(); if (!A || (kh && A.kh !== kh)) return null;
    const r = rarest(A.owned), today = dayKey(), y = dayKey(Date.now() - 864e5);
    return { name: A.name, look: A.look, fit: sanitizeFit(A.fit, A.owned), lv: levelFor(A.xp).idx, prestige: A.prestige, team: A.team, streak: A.lastQuestDay === today || A.lastQuestDay === y ? A.streak : 0,
      owned: A.owned.filter(id => !BY_ID[id]?.unlock?.def).length, rarest: r ? r.id : null, emotes: A.owned.filter(id => BY_ID[id]?.slot === 'emote') };
  }
}

// ---------------------------------------------------------------- a room: relays each player's state to the others
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.env = env; this.state = new Map(); }
  async fetch(req) {
    const url = new URL(req.url), room = url.searchParams.get('r') || 'campus';
    if (this.ctx.getWebSockets().length >= 40) return new Response('room full', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    const id = crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, name: 'Terp', look: null, prof: null, room, n: 0, win: Date.now(), fx: 0 });
    const others = this.ctx.getWebSockets().filter(w => w !== server).map(w => { const a = w.deserializeAttachment(); return { id: a.id, name: a.name, look: a.look, prof: a.prof, s: this.state.get(a.id) || null }; });
    server.send(JSON.stringify({ t: 'welcome', id, room, players: others }));
    this.report(room);
    return new Response(null, { status: 101, webSocket: client });
  }
  broadcast(from, msg) { const s = JSON.stringify(msg); for (const w of this.ctx.getWebSockets()) if (w !== from) { try { w.send(s); } catch {} } }
  async webSocketMessage(ws, raw) {
    const a = ws.deserializeAttachment(); let m;
    if (typeof raw !== 'string' || raw.length > 800) return;
    try { m = JSON.parse(raw); } catch { return; }
    const now = Date.now(); if (now - a.win > 1000) { a.win = now; a.n = 0; } if (++a.n > 20) { ws.serializeAttachment(a); return; }
    if (m.t === 'hello') {
      a.name = cleanName(m.name); a.look = cleanLook(m.look); a.prof = null;
      const aid = cleanAid(m.aid);
      if (aid.length === 8 && m.key) {   // a signed-in player: what they wear and their level come from their account
        try { const p = await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName(aid)).profile(await sha(String(m.key))); if (p) { a.prof = p; a.name = cleanName(m.name || p.name); a.look = { ...a.look, ...Object.fromEntries(Object.entries(p.look || {}).filter(([, v]) => v)) }; } } catch {}
      }
      ws.serializeAttachment(a);
      this.broadcast(ws, { t: 'join', id: a.id, name: a.name, look: a.look, prof: a.prof });
      ws.send(JSON.stringify({ t: 'you', name: a.name, prof: a.prof }));
    } else if (m.t === 's' && Array.isArray(m.p) && m.p.length === 4 && m.p.every(Number.isFinite)) {
      const s = { p: m.p.map(v => Math.round(v * 100) / 100), m: ['walk', 'lime', 'fly', 'car', 'sit', 'swim'].includes(m.m) ? m.m : 'walk', v: Number.isFinite(m.v) ? Math.min(60, Math.max(0, m.v)) : 0, lv: a.prof ? a.prof.lv : Number.isInteger(m.lv) ? Math.min(40, Math.max(0, m.lv)) : 0 };
      this.state.set(a.id, s);
      this.broadcast(ws, { t: 's', id: a.id, ...s });
    } else if (m.t === 'e' && typeof m.k === 'string') {
      const ok = BASIC_EMOTES[m.k] || (a.prof?.emotes || []).includes(m.k);
      if (ok) this.broadcast(ws, { t: 'e', id: a.id, k: m.k });
    } else if (m.t === 'fx' && ['levelup', 'prestige', 'unlock'].includes(m.k) && now - a.fx > 4000) {
      a.fx = now; this.broadcast(ws, { t: 'fx', id: a.id, k: m.k, r: ['common', 'rare', 'epic', 'legendary', 'mythic'].includes(m.r) ? m.r : 'rare' });
    }
    ws.serializeAttachment(a);
  }
  async webSocketClose(ws) { const a = ws.deserializeAttachment(); this.state.delete(a.id); this.broadcast(ws, { t: 'leave', id: a.id }); this.report(a.room, ws); }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  report(room, leaving) { const n = this.ctx.getWebSockets().filter(w => w !== leaving).length; this.env.BOARDS.get(this.env.BOARDS.idFromName('main')).setCount(room, n).catch(() => {}); }
}

// ---------------------------------------------------------------- leaderboards, college standings, room counts
// Time trials: each board has a direction and a sanity floor/ceiling. All-time top 50 kept; weekly boards reset
// every Monday (College Park time) and the top 3 of the week earn the podium cosmetics.
const BOARDS = {
  'lime-mall':   { better: 'low', min: 18, max: 900, unit: 's', title: 'Lime: McKeldin Mall loop' },
  'lime-campus': { better: 'low', min: 45, max: 1800, unit: 's', title: 'Lime: Campus Drive sprint' },
  'fly-rings':   { better: 'low', min: 20, max: 1200, unit: 's', title: 'Wings: Ring run' },
  'drift':       { better: 'high', min: 1, max: 250000, unit: 'pts', title: 'Coupe: Drift score (60 s)' },
  'freethrow':   { better: 'high', min: 0, max: 10, unit: '/10', title: 'Xfinity free throws' },
};
export class Boards extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const q = s => { try { this.ctx.storage.sql.exec(s); } catch {} };
      q('CREATE TABLE IF NOT EXISTS scores (board TEXT, name TEXT, value REAL, at INTEGER)');
      q('ALTER TABLE scores ADD COLUMN aid TEXT'); q('ALTER TABLE scores ADD COLUMN week INTEGER');
      q('CREATE INDEX IF NOT EXISTS sb ON scores(board, value)');
      q('CREATE TABLE IF NOT EXISTS xp (pid TEXT PRIMARY KEY, name TEXT, xp INTEGER, at INTEGER)');
      q('CREATE INDEX IF NOT EXISTS xpv ON xp(xp)');
      q('CREATE TABLE IF NOT EXISTS teamweek (week INTEGER, team TEXT, xp INTEGER, PRIMARY KEY (week, team))');
    });
    this.counts = {}; this.recent = new Map();
  }
  async allow(key, ms) { const now = Date.now(); if (now - (this.recent.get(key) || 0) < ms) return false; this.recent.set(key, now); if (this.recent.size > 5000) this.recent.clear(); return true; }
  rows(board, order, week) { return this.ctx.storage.sql.exec(`SELECT name, value, at FROM scores WHERE board = ? ${week != null ? 'AND week = ?' : ''} ORDER BY value ${order} LIMIT 10`, ...(week != null ? [board, week] : [board])).toArray(); }
  async top(board) {
    const B = BOARDS[board]; if (!B) return { boards: Object.fromEntries(Object.entries(BOARDS).map(([k, v]) => [k, v.title])) };
    const o = B.better === 'low' ? 'ASC' : 'DESC';
    return { board, title: B.title, unit: B.unit, better: B.better, top: this.rows(board, o), week: this.rows(board, o, weekKey()) };
  }
  async submit(body, ip, week) {
    const B = BOARDS[body?.board]; const v = Number(body?.value);
    if (!B || !Number.isFinite(v)) return { ok: false, error: 'unknown board' };
    if (v < B.min || v > B.max) return { ok: false, error: 'that result does not look possible' };
    if (!(await this.allow(ip + body.board, 15000))) return { ok: false, error: 'slow down' };
    const name = cleanName(body.name), value = Math.round(v * 100) / 100, now = Date.now(), aid = cleanAid(body.aid) || null, cmp = B.better === 'low' ? '<' : '>', o = B.better === 'low' ? 'ASC' : 'DESC';
    this.ctx.storage.sql.exec('INSERT INTO scores (board, name, value, at, aid, week) VALUES (?, ?, ?, ?, ?, ?)', body.board, name, value, now, aid, week);
    // keep the best 50 of all time, plus the best 50 of the last two weeks
    this.ctx.storage.sql.exec(`DELETE FROM scores WHERE board = ? AND rowid NOT IN (SELECT rowid FROM scores WHERE board = ? ORDER BY value ${o} LIMIT 50) AND rowid NOT IN (SELECT rowid FROM scores WHERE board = ? AND week >= ? ORDER BY value ${o} LIMIT 50)`, body.board, body.board, body.board, week - 1);
    const rank = this.ctx.storage.sql.exec(`SELECT COUNT(*) AS n FROM scores WHERE board = ? AND value ${cmp} ?`, body.board, value).one().n + 1;
    const weekRank = this.ctx.storage.sql.exec(`SELECT COUNT(*) AS n FROM scores WHERE board = ? AND week = ? AND value ${cmp} ?`, body.board, week, value).one().n + 1;
    return { ok: true, rank, weekRank, ...(await this.top(body.board)) };
  }
  async xpPut(pid, name, xp, now, oldPid) { if (oldPid && oldPid !== pid) this.ctx.storage.sql.exec('DELETE FROM xp WHERE pid = ?', oldPid); this.ctx.storage.sql.exec('INSERT INTO xp VALUES (?, ?, ?, ?) ON CONFLICT(pid) DO UPDATE SET name = excluded.name, xp = excluded.xp, at = excluded.at', pid, name, xp, now); }
  async xpTop(pid) {
    const top = this.ctx.storage.sql.exec('SELECT name, xp, at FROM xp ORDER BY xp DESC LIMIT 10').toArray();
    const total = this.ctx.storage.sql.exec('SELECT COUNT(*) AS n FROM xp').one().n;
    let me = null;
    if (pid) { const r = this.ctx.storage.sql.exec('SELECT name, xp FROM xp WHERE pid = ?', String(pid).slice(0, 40)).toArray()[0]; if (r) me = { ...r, rank: this.ctx.storage.sql.exec('SELECT COUNT(*) AS n FROM xp WHERE xp > ?', r.xp).one().n + 1 }; }
    return { top, total, me };
  }
  async teamAdd(team, week, delta) { if (!TEAMS[team] || !(delta > 0)) return; this.ctx.storage.sql.exec('INSERT INTO teamweek VALUES (?, ?, ?) ON CONFLICT(week, team) DO UPDATE SET xp = xp + excluded.xp', week, team, Math.floor(delta)); }
  standings(week) { const r = this.ctx.storage.sql.exec('SELECT team, xp FROM teamweek WHERE week = ? ORDER BY xp DESC', week).toArray(); return Object.keys(TEAMS).map(t => ({ team: t, xp: r.find(x => x.team === t)?.xp || 0 })).sort((a, b) => b.xp - a.xp); }
  async teamWinner(week) { const s = this.standings(week); return s[0]?.xp > 0 ? s[0].team : null; }
  async teams(week) { this.ctx.storage.sql.exec('DELETE FROM teamweek WHERE week < ?', week - 8); return { week, standings: this.standings(week), last: { week: week - 1, winner: await this.teamWinner(week - 1), standings: this.standings(week - 1) } }; }
  async setCount(room, n) { this.counts[room] = n; if (!n && room !== 'campus') delete this.counts[room]; }
  async pickRoom() { for (let i = 1; i < 50; i++) { const r = i === 1 ? 'campus' : 'campus-' + i; if ((this.counts[r] || 0) < 36) return r; } return 'campus'; }
  async online() { const pub = Object.entries(this.counts).filter(([r]) => r.startsWith('campus')); return { rooms: Object.fromEntries(pub), total: pub.reduce((a, [, b]) => a + b, 0) }; }
}
