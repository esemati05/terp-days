// Terp Days server: live players (a WebSocket relay per room) and global leaderboards.
//   GET  /ws?room=campus          -> WebSocket; up to 40 players a room, then campus-2, campus-3 ...
//   GET  /scores?board=lime-mall  -> top 10 for a board
//   POST /scores {board, name, value, run}  -> submit a time / score (checked for sanity)
//   GET  /xp?pid=...              -> the XP leaderboard: top 10, plus this player's rank
//   POST /xp {pid, name, xp}      -> report a player's XP (one row per player; jumps that are too big are refused)
//   GET  /online                  -> players online in each room
// No free-text chat: players can only send preset emotes, and names are filtered.
import { DurableObject } from 'cloudflare:workers';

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
const EMOTES = new Set(['wave', 'heart', 'wow', 'laugh', 'turtle', 'dance', 'gg', 'fire']);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      // pick the first room with space (rooms report their counts to the Boards object)
      let room = (url.searchParams.get('room') || 'campus').replace(/[^a-z0-9-]/gi, '').slice(0, 24) || 'campus';
      if (!url.searchParams.get('room')) { const b = env.BOARDS.get(env.BOARDS.idFromName('main')); room = await b.pickRoom(); }
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(new Request(req.url.replace(/room=[^&]*/, '') + (req.url.includes('?') ? '&' : '?') + 'r=' + room, req));
    }
    const boards = env.BOARDS.get(env.BOARDS.idFromName('main'));
    if (url.pathname === '/scores' && req.method === 'GET') return json(req, await boards.top(url.searchParams.get('board') || ''));
    if (url.pathname === '/scores' && req.method === 'POST') {
      let body; try { body = await req.json(); } catch { return json(req, { error: 'bad json' }, 400); }
      const ip = req.headers.get('CF-Connecting-IP') || '?';
      return json(req, await boards.submit(body, ip));
    }
    if (url.pathname === '/xp' && req.method === 'GET') return json(req, await boards.xpTop(url.searchParams.get('pid') || ''));
    if (url.pathname === '/xp' && req.method === 'POST') {
      let body; try { body = await req.json(); } catch { return json(req, { error: 'bad json' }, 400); }
      return json(req, await boards.xpSubmit(body));
    }
    if (url.pathname === '/online') return json(req, await boards.online());
    return json(req, { ok: true, game: 'Terp Days' });
  },
};

// ---------------------------------------------------------------- a room: relays each player's state to the others
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.env = env; this.state = new Map(); }
  async fetch(req) {
    const url = new URL(req.url), room = url.searchParams.get('r') || 'campus';
    if (this.ctx.getWebSockets().length >= 40) return new Response('room full', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    const id = crypto.randomUUID().slice(0, 8);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, name: 'Terp', look: null, room, last: 0, n: 0, win: Date.now() });
    // tell the newcomer who is here
    const others = this.ctx.getWebSockets().filter(w => w !== server).map(w => { const a = w.deserializeAttachment(); return { id: a.id, name: a.name, look: a.look, s: this.state.get(a.id) || null }; });
    server.send(JSON.stringify({ t: 'welcome', id, room, players: others }));
    this.report(room);
    return new Response(null, { status: 101, webSocket: client });
  }
  broadcast(from, msg) { const s = JSON.stringify(msg); for (const w of this.ctx.getWebSockets()) if (w !== from) { try { w.send(s); } catch {} } }
  async webSocketMessage(ws, raw) {
    const a = ws.deserializeAttachment(); let m;
    if (typeof raw !== 'string' || raw.length > 600) return;
    try { m = JSON.parse(raw); } catch { return; }
    // rate limit: at most ~20 messages a second per player
    const now = Date.now(); if (now - a.win > 1000) { a.win = now; a.n = 0; } if (++a.n > 20) { ws.serializeAttachment(a); return; }
    if (m.t === 'hello') {
      a.name = cleanName(m.name);
      const L = m.look || {}, hex = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) ? v : null, word = v => (typeof v === 'string' && /^[a-z]{1,12}$/.test(v)) ? v : null;
      a.look = { hoodie: hex(L.hoodie), pants: hex(L.pants), skin: hex(L.skin), hair: hex(L.hair), shoes: hex(L.shoes), pack: hex(L.pack) || word(L.pack), hat: word(L.hat) };
      ws.serializeAttachment(a);
      this.broadcast(ws, { t: 'join', id: a.id, name: a.name, look: a.look });
      ws.send(JSON.stringify({ t: 'you', name: a.name }));
    } else if (m.t === 's' && Array.isArray(m.p) && m.p.length === 4 && m.p.every(Number.isFinite)) {
      const s = { p: m.p.map(v => Math.round(v * 100) / 100), m: ['walk', 'lime', 'fly', 'car', 'sit', 'swim'].includes(m.m) ? m.m : 'walk', v: Number.isFinite(m.v) ? Math.min(60, Math.max(0, m.v)) : 0, lv: Number.isInteger(m.lv) ? Math.min(30, Math.max(0, m.lv)) : 0 };
      this.state.set(a.id, s);
      this.broadcast(ws, { t: 's', id: a.id, ...s });
    } else if (m.t === 'e' && EMOTES.has(m.k)) {
      this.broadcast(ws, { t: 'e', id: a.id, k: m.k });
    }
    ws.serializeAttachment(a);
  }
  async webSocketClose(ws) { const a = ws.deserializeAttachment(); this.state.delete(a.id); this.broadcast(ws, { t: 'leave', id: a.id }); this.report(a.room, ws); }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  report(room, leaving) { const n = this.ctx.getWebSockets().filter(w => w !== leaving).length; this.env.BOARDS.get(this.env.BOARDS.idFromName('main')).setCount(room, n).catch(() => {}); }
}

// ---------------------------------------------------------------- leaderboards and room counts
// Boards: each has a direction (lower time is better, or higher score) and a sanity floor/ceiling so impossible
// results are refused. Top 50 kept, top 10 served. One submission per board per IP every 15 seconds.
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
      this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS scores (board TEXT, name TEXT, value REAL, at INTEGER)');
      this.ctx.storage.sql.exec('CREATE INDEX IF NOT EXISTS sb ON scores(board, value)');
      this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS xp (pid TEXT PRIMARY KEY, name TEXT, xp INTEGER, at INTEGER)');
      this.ctx.storage.sql.exec('CREATE INDEX IF NOT EXISTS xpv ON xp(xp)');
    });
    this.counts = {}; this.recent = new Map();
  }
  async top(board) {
    const B = BOARDS[board]; if (!B) return { boards: Object.fromEntries(Object.entries(BOARDS).map(([k, v]) => [k, v.title])) };
    const rows = this.ctx.storage.sql.exec(`SELECT name, value, at FROM scores WHERE board = ? ORDER BY value ${B.better === 'low' ? 'ASC' : 'DESC'} LIMIT 10`, board).toArray();
    return { board, title: B.title, unit: B.unit, better: B.better, top: rows };
  }
  async submit(body, ip) {
    const B = BOARDS[body?.board]; const v = Number(body?.value);
    if (!B || !Number.isFinite(v)) return { ok: false, error: 'unknown board' };
    if (v < B.min || v > B.max) return { ok: false, error: 'that result does not look possible' };
    const key = ip + body.board, now = Date.now(); if (now - (this.recent.get(key) || 0) < 15000) return { ok: false, error: 'slow down' }; this.recent.set(key, now);
    const name = cleanName(body.name), value = Math.round(v * 100) / 100;
    this.ctx.storage.sql.exec('INSERT INTO scores VALUES (?, ?, ?, ?)', body.board, name, value, now);
    // keep the best 50
    this.ctx.storage.sql.exec(`DELETE FROM scores WHERE board = ? AND rowid NOT IN (SELECT rowid FROM scores WHERE board = ? ORDER BY value ${B.better === 'low' ? 'ASC' : 'DESC'} LIMIT 50)`, body.board, body.board);
    const rank = this.ctx.storage.sql.exec(`SELECT COUNT(*) AS n FROM scores WHERE board = ? AND value ${B.better === 'low' ? '<' : '>'} ?`, body.board, value).one().n + 1;
    return { ok: true, rank, ...(await this.top(body.board)) };
  }
  // XP: one row per player id. A new player may start with up to 6000 XP (progress from before the board existed);
  // after that XP can only rise about as fast as the game hands it out. Not cheat-proof, just sanity.
  async xpTop(pid) {
    const top = this.ctx.storage.sql.exec('SELECT name, xp, at FROM xp ORDER BY xp DESC LIMIT 10').toArray();
    const total = this.ctx.storage.sql.exec('SELECT COUNT(*) AS n FROM xp').one().n;
    let me = null;
    if (pid) { const r = this.ctx.storage.sql.exec('SELECT name, xp FROM xp WHERE pid = ?', String(pid).slice(0, 40)).toArray()[0]; if (r) me = { ...r, rank: this.ctx.storage.sql.exec('SELECT COUNT(*) AS n FROM xp WHERE xp > ?', r.xp).one().n + 1 }; }
    return { top, total, me };
  }
  async xpSubmit(body) {
    const pid = String(body?.pid || '').replace(/[^a-z0-9-]/gi, '').slice(0, 40), xp = Math.floor(Number(body?.xp));
    if (pid.length < 8 || !Number.isFinite(xp) || xp < 0 || xp > 5e6) return { ok: false, error: 'bad report' };
    const now = Date.now(), last = this.recent.get('xp' + pid) || 0; if (now - last < 8000) return { ok: false, error: 'slow down' }; this.recent.set('xp' + pid, now);
    const prev = this.ctx.storage.sql.exec('SELECT xp, at FROM xp WHERE pid = ?', pid).toArray()[0];
    const cap = prev ? prev.xp + 400 + (now - prev.at) / 60000 * 250 : 6000;
    if (xp > cap) return { ok: false, error: 'that is more XP than the game hands out' };
    const name = cleanName(body.name);
    this.ctx.storage.sql.exec('INSERT INTO xp VALUES (?, ?, ?, ?) ON CONFLICT(pid) DO UPDATE SET name = excluded.name, xp = MAX(xp.xp, excluded.xp), at = excluded.at', pid, name, xp, now);
    return { ok: true, ...(await this.xpTop(pid)) };
  }
  async setCount(room, n) { this.counts[room] = n; if (!n && room !== 'campus') delete this.counts[room]; }
  async pickRoom() { for (let i = 1; i < 50; i++) { const r = i === 1 ? 'campus' : 'campus-' + i; if ((this.counts[r] || 0) < 36) return r; } return 'campus'; }
  async online() { return { rooms: this.counts, total: Object.values(this.counts).reduce((a, b) => a + b, 0) }; }
}
