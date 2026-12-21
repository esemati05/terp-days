// shared.js: the rules of progression, read by both the game (src/) and the server (server/src/index.js), so the
// two always agree on levels, what every cosmetic is, how rare it is and how you unlock it.
// The server is the one that decides what you own (so nobody can hand themselves a legendary from the console);
// the game uses the same rules to show locks, progress and previews.

// ---------------------------------------------------------------- class standing
export const LEVELS = [
  { name: 'Freshman', xp: 0 }, { name: 'Sophomore', xp: 120 }, { name: 'Junior', xp: 300 }, { name: 'Senior', xp: 550 },
  { name: 'Super Senior', xp: 900 }, { name: 'Ultra Senior', xp: 1350 }, { name: 'Señor Senior', xp: 1900 }, { name: 'Grad Student', xp: 2600 },
  { name: 'Teaching Assistant', xp: 3400 }, { name: 'PhD Candidate', xp: 4300 }, { name: 'Professor', xp: 5300 }, { name: 'Dean', xp: 6500 },
  { name: 'University President', xp: 8000 }, { name: 'Testudo Legend', xp: 10000 },
];
export const NEXT_STEP = 2000;                 // past Testudo Legend: Legend II, III ... every 2000 XP
export const PRESTIGE_AT = LEVELS.length - 1;  // Testudo Legend: you may prestige from here
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
export const roman = n => ROMAN[n] || String(n);
export function levelFor(xp) {
  let i = 0; while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const last = LEVELS[LEVELS.length - 1];
  if (i === LEVELS.length - 1 && xp >= last.xp + NEXT_STEP) {
    const extra = Math.floor((xp - last.xp) / NEXT_STEP), from = last.xp + extra * NEXT_STEP;
    return { idx: i + extra, name: `${last.name} ${roman(extra + 1)}`, from, to: from + NEXT_STEP };
  }
  return { idx: i, name: LEVELS[i].name, from: LEVELS[i].xp, to: i + 1 < LEVELS.length ? LEVELS[i + 1].xp : last.xp + NEXT_STEP };
}
export const levelName = idx => idx < LEVELS.length ? LEVELS[idx].name : `${LEVELS[LEVELS.length - 1].name} ${roman(idx - LEVELS.length + 2)}`;

// ---------------------------------------------------------------- rarity
export const RARITY = {
  common:    { name: 'Common', color: '#a7b0ba', rank: 0 },
  rare:      { name: 'Rare', color: '#3d8bfd', rank: 1 },
  epic:      { name: 'Epic', color: '#a855f7', rank: 2 },
  legendary: { name: 'Legendary', color: '#f5a524', rank: 3 },
  mythic:    { name: 'Mythic', color: '#ff3d5a', rank: 4 },
};
export const SLOTS = {
  hat: 'Hats', top: 'Tops', pack: 'Backpacks', trail: 'Trails', aura: 'Auras', lime: 'Lime skins', wings: 'Wing skins', frame: 'Name frames', title: 'Titles', emote: 'Emotes',
};

// ---------------------------------------------------------------- the colleges (teams)
export const TEAMS = {
  agnr: { name: 'Agriculture & Natural Resources', short: 'AGNR', color: '#5a8f3c' },
  arch: { name: 'Architecture, Planning & Preservation', short: 'ARCH', color: '#8a6d4b' },
  arhu: { name: 'Arts & Humanities', short: 'ARHU', color: '#b8456b' },
  bsos: { name: 'Behavioral & Social Sciences', short: 'BSOS', color: '#d07a2c' },
  bmgt: { name: 'Business (Smith)', short: 'SMITH', color: '#2e6aa8' },
  cmns: { name: 'Computer, Math & Natural Sciences', short: 'CMNS', color: '#1f8a8a' },
  educ: { name: 'Education', short: 'EDUC', color: '#9a7a1c' },
  engr: { name: 'Engineering (Clark)', short: 'CLARK', color: '#c8102e' },
  info: { name: 'Information Studies (iSchool)', short: 'INFO', color: '#5b4bb7' },
  jour: { name: 'Journalism (Merrill)', short: 'MERRILL', color: '#3b3b3b' },
  sphl: { name: 'Public Health', short: 'SPHL', color: '#2f9e5b' },
  plcy: { name: 'Public Policy', short: 'PLCY', color: '#6f4a8e' },
  ltsc: { name: 'Letters & Sciences (Undeclared)', short: 'L&S', color: '#c9a227' },
};

// ---------------------------------------------------------------- limited-time events (America/New_York dates)
// A drop is yours if you play at least once while its window is open. Once it closes, it's gone.
export const EVENTS = {
  founder:   { name: 'Season 1 Founder', text: 'Played Terp Days in its first season.', until: '2027-01-31' },
  winter:    { name: 'Winter on the Mall', text: 'December through February.', months: [[12, 1, 2, 28]] },
  finals:    { name: 'Finals Week', text: 'Survive finals week (December and May).', months: [[12, 8, 12, 21], [5, 8, 5, 21]] },
  halloween: { name: 'Halloween', text: 'The last week of October.', months: [[10, 24, 11, 1]] },
  valentine: { name: "Valentine's", text: 'Mid February.', months: [[2, 10, 2, 15]] },
  mdday:     { name: 'Maryland Day', text: 'Late April.', months: [[4, 18, 5, 3]] },
  gameday:   { name: 'Game Day', text: 'Fall Saturdays (September to November).', months: [[9, 1, 11, 30]], saturday: true },
};
export function nyParts(now = Date.now()) {   // the date in College Park
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' }).formatToParts(new Date(now));
  const g = t => f.find(p => p.type === t).value;
  return { y: +g('year'), m: +g('month'), d: +g('day'), wd: g('weekday') };
}
export const dayKey = (now = Date.now()) => { const p = nyParts(now); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
// weeks run Monday to Sunday, College Park time; week 0 began Monday 5 Jan 1970
export const weekKey = (now = Date.now()) => { const p = nyParts(now), days = Math.floor(Date.UTC(p.y, p.m - 1, p.d) / 864e5); return Math.floor((days - 4) / 7); };
export function activeEvents(now = Date.now()) {
  const p = nyParts(now), md = p.m * 100 + p.d, out = [];
  for (const [id, e] of Object.entries(EVENTS)) {
    if (e.until && dayKey(now) <= e.until) { out.push(id); continue; }
    if (!e.months) continue;
    const on = e.months.some(([m0, d0, m1, d1]) => { const a = m0 * 100 + d0, b = m1 * 100 + d1; return a <= b ? md >= a && md <= b : md >= a || md <= b; });
    if (on && (!e.saturday || p.wd === 'Sat')) out.push(id);
  }
  return out;
}

// ---------------------------------------------------------------- weekly featured reward (finish all 3 weekly challenges)
export const WEEKLY_ITEMS = ['wk-scarf', 'wk-shades', 'wk-comet', 'wk-boombox', 'wk-holo', 'wk-sunset'];
export const weeklyItem = (week = weekKey()) => WEEKLY_ITEMS[((week % WEEKLY_ITEMS.length) + WEEKLY_ITEMS.length) % WEEKLY_ITEMS.length];

// ---------------------------------------------------------------- the cosmetics
// [id, slot, name, rarity, unlock]. unlock: { lv } class standing index · { ach } an achievement · { eggs } easter eggs
// found · { streak } best daily streak · { prestige } · { event } played during it · { champ } on the winning college
// that week · { podium } top 3 on a weekly time trial · { visits } buildings visited · { dining } dining halls eaten
// at · { weekly } this week's featured item · { def } everyone has it.
const C = (id, slot, name, rarity, unlock, extra = {}) => ({ id, slot, name, rarity, unlock, ...extra });
export const COSMETICS = [
  // hats
  C('hat-none', 'hat', 'No hat', 'common', { def: 1 }),
  C('beanie', 'hat', 'Terps beanie', 'common', { lv: 1 }),
  C('headphones', 'hat', 'Headphones', 'common', { lv: 1 }),
  C('cap', 'hat', 'Backwards cap', 'common', { lv: 2 }),
  C('bucket', 'hat', 'Bucket hat', 'rare', { lv: 3 }),
  C('grad', 'hat', 'Grad cap', 'rare', { lv: 4 }),
  C('shellhelm', 'hat', 'Shell helmet', 'rare', { lv: 5 }),
  C('chef', 'hat', 'Dining hall chef', 'rare', { dining: 4 }),
  C('crown', 'hat', 'Gold crown', 'epic', { lv: 8 }),
  C('halo', 'hat', 'Halo', 'epic', { lv: 10 }),
  C('santa', 'hat', 'Winter hat', 'epic', { event: 'winter' }),
  C('witch', 'hat', 'Witch hat', 'epic', { event: 'halloween' }),
  C('wk-shades', 'hat', 'Weekly: Shades', 'epic', { weekly: 'wk-shades' }),
  C('tophat', 'hat', 'Top hat', 'legendary', { prestige: 1 }),
  C('flamecrown', 'hat', 'Flame crown', 'legendary', { lv: 20 }),
  C('diamond', 'hat', 'Diamond crown', 'mythic', { prestige: 3 }),
  // tops
  C('top-hoodie', 'top', 'Hoodie', 'common', { def: 1 }),
  C('varsity', 'top', 'Varsity jacket', 'common', { lv: 2 }),
  C('jersey', 'top', 'Terps jersey', 'rare', { lv: 3 }),
  C('puffer', 'top', 'Puffer jacket', 'rare', { lv: 6 }),
  C('flannel', 'top', 'Night-owl flannel', 'rare', { ach: 'night' }),
  C('mdflag', 'top', 'Maryland flag hoodie', 'epic', { lv: 9 }),
  C('parka', 'top', 'Snow parka', 'epic', { event: 'winter' }),
  C('wk-holo', 'top', 'Weekly: Holo jacket', 'epic', { weekly: 'wk-holo' }),
  C('goldjacket', 'top', 'Gold jacket', 'legendary', { lv: 15 }),
  C('champjersey', 'top', 'Champion jersey', 'legendary', { champ: 1 }),
  C('founderjacket', 'top', 'Founder jacket', 'legendary', { event: 'founder' }),
  C('tux', 'top', 'Tuxedo', 'legendary', { prestige: 1 }),
  // backpacks
  C('pack-plain', 'pack', 'Backpack', 'common', { def: 1 }),
  C('messenger', 'pack', 'Messenger bag', 'common', { lv: 1 }),
  C('shell', 'pack', 'Turtle shell pack', 'rare', { lv: 4 }),
  C('books', 'pack', 'Stack of books', 'rare', { ach: 'scholar' }),
  C('foamfinger', 'pack', 'Foam finger', 'epic', { event: 'gameday' }),
  C('wk-boombox', 'pack', 'Weekly: Boombox', 'epic', { weekly: 'wk-boombox' }),
  C('goldshell', 'pack', 'Golden shell', 'epic', { lv: 11 }),
  C('acornpack', 'pack', 'Golden acorn pack', 'legendary', { eggs: 7 }),
  // trails
  C('trail-none', 'trail', 'No trail', 'common', { def: 1 }),
  C('sparks', 'trail', 'Sparks', 'rare', { lv: 5 }),
  C('leaves', 'trail', 'Autumn leaves', 'rare', { lv: 7 }),
  C('bubbles', 'trail', 'Fountain bubbles', 'rare', { ach: 'splash' }),
  C('confetti', 'trail', 'Confetti', 'epic', { lv: 9 }),
  C('hearts', 'trail', 'Hearts', 'epic', { streak: 7 }),
  C('mdtrail', 'trail', 'Maryland colors', 'epic', { lv: 12 }),
  C('snowtrail', 'trail', 'Snowfall', 'epic', { event: 'winter' }),
  C('wk-comet', 'trail', 'Weekly: Comet', 'epic', { weekly: 'wk-comet' }),
  C('fire', 'trail', 'Fire', 'legendary', { lv: 14 }),
  C('stars', 'trail', 'Stardust', 'legendary', { eggs: 7 }),
  C('rainbow', 'trail', 'Rainbow', 'legendary', { streak: 30 }),
  C('goldtrail', 'trail', 'Molten gold', 'mythic', { prestige: 2 }),
  // auras
  C('aura-none', 'aura', 'No aura', 'common', { def: 1 }),
  C('glow', 'aura', 'Soft glow', 'rare', { lv: 6 }),
  C('valentine', 'aura', 'Lovestruck', 'epic', { event: 'valentine' }),
  C('orbit', 'aura', 'Orbiting orbs', 'epic', { lv: 10 }),
  C('wk-sunset', 'aura', 'Weekly: Sunset', 'epic', { weekly: 'wk-sunset' }),
  C('legend', 'aura', 'Legend pillar', 'legendary', { lv: 13 }),
  C('champ', 'aura', 'Champion flame', 'legendary', { champ: 1 }),
  C('founderaura', 'aura', 'Founder sparks', 'legendary', { event: 'founder' }),
  C('lightning', 'aura', 'Storm', 'legendary', { lv: 18 }),
  C('prestigeaura', 'aura', 'Prestige ring', 'mythic', { prestige: 1 }),
  // Lime skins
  C('lime-classic', 'lime', 'Classic green', 'common', { def: 1 }),
  C('midnight', 'lime', 'Midnight', 'common', { lv: 3 }),
  C('terpred', 'lime', 'Terp red', 'rare', { lv: 5 }),
  C('flames', 'lime', 'Hot rod', 'epic', { streak: 14 }),
  C('neon', 'lime', 'Neon', 'epic', { lv: 16 }),
  C('goldlime', 'lime', 'Solid gold', 'legendary', { lv: 13 }),
  C('chrome', 'lime', 'Chrome', 'legendary', { podium: 1 }),
  // wing skins
  C('wings-classic', 'wings', 'Classic feathers', 'common', { def: 1 }),
  C('crimson', 'wings', 'Crimson', 'rare', { lv: 7 }),
  C('icewings', 'wings', 'Ice', 'epic', { event: 'winter' }),
  C('nightwings', 'wings', 'Night', 'epic', { lv: 11 }),
  C('phoenix', 'wings', 'Phoenix', 'legendary', { lv: 17 }),
  C('angel', 'wings', 'Golden seraph', 'mythic', { prestige: 2 }),
  // name frames
  C('frame-none', 'frame', 'Plain', 'common', { def: 1 }),
  C('frame-red', 'frame', 'Terp red', 'common', { lv: 2 }),
  C('frame-team', 'frame', 'College colors', 'rare', { lv: 4 }),
  C('frame-streak', 'frame', 'Streak flame', 'rare', { streak: 7 }),
  C('frame-gold', 'frame', 'Gold', 'epic', { lv: 8 }),
  C('frame-mdday', 'frame', 'Maryland Day', 'epic', { event: 'mdday' }),
  C('frame-podium', 'frame', 'Podium', 'legendary', { podium: 1 }),
  C('frame-champ', 'frame', 'Champion', 'legendary', { champ: 1 }),
  C('frame-founder', 'frame', 'Founder', 'legendary', { event: 'founder' }),
  C('frame-prestige', 'frame', 'Prestige', 'mythic', { prestige: 1 }),
  // titles
  C('title-none', 'title', 'No title', 'common', { def: 1 }),
  C('t-fresh', 'title', 'Freshman Energy', 'common', { def: 1 }),
  C('t-mall', 'title', 'Mall Walker', 'common', { lv: 1 }),
  C('t-lime', 'title', 'Lime Legend', 'rare', { ach: 'miles' }),
  C('t-library', 'title', 'Library Ghost', 'rare', { ach: 'scholar' }),
  C('t-squirrel', 'title', 'Squirrel Whisperer', 'rare', { ach: 'whisper' }),
  C('t-owl', 'title', 'Night Owl', 'rare', { ach: 'night' }),
  C('t-hunter', 'title', 'Egg Hunter', 'rare', { eggs: 3 }),
  C('t-carto', 'title', 'Cartographer', 'epic', { visits: 40 }),
  C('t-tenured', 'title', 'Tenured', 'epic', { lv: 10 }),
  C('t-deans', 'title', "Dean's List", 'epic', { lv: 11 }),
  C('t-fire', 'title', 'On Fire', 'epic', { streak: 7 }),
  C('t-finals', 'title', 'Finals Survivor', 'epic', { event: 'finals' }),
  C('t-mdday', 'title', 'Maryland Day', 'epic', { event: 'mdday' }),
  C('t-speed', 'title', 'Speed Demon', 'legendary', { podium: 1 }),
  C('t-champ', 'title', 'Champion', 'legendary', { champ: 1 }),
  C('t-legend', 'title', 'Campus Legend', 'legendary', { eggs: 7 }),
  C('t-unstop', 'title', 'Unstoppable', 'legendary', { streak: 30 }),
  C('t-founder', 'title', 'Founding Terp', 'legendary', { event: 'founder' }),
  C('t-prestige', 'title', 'Prestiged', 'mythic', { prestige: 1 }),
  // emotes (the eight basics are for everyone)
  C('e-flex', 'emote', '💪 Flex', 'rare', { lv: 4 }, { emoji: '💪' }),
  C('e-cool', 'emote', '😎 Cool', 'rare', { lv: 6 }, { emoji: '😎' }),
  C('e-party', 'emote', '🎉 Party', 'epic', { streak: 3 }, { emoji: '🎉' }),
  C('e-crown', 'emote', '👑 Royalty', 'epic', { lv: 12 }, { emoji: '👑' }),
  C('e-goat', 'emote', '🐐 GOAT', 'legendary', { lv: 15 }, { emoji: '🐐' }),
  C('e-scarf', 'emote', '🧣 Cozy', 'epic', { weekly: 'wk-scarf' }, { emoji: '🧣' }),
];
export const BY_ID = Object.fromEntries(COSMETICS.map(c => [c.id, c]));
export const BASIC_EMOTES = { wave: '👋', heart: '❤️', wow: '😮', laugh: '😂', turtle: '🐢', dance: '💃', gg: '👏', fire: '🔥' };
export const DEFAULT_FIT = { hat: 'hat-none', top: 'top-hoodie', pack: 'pack-plain', trail: 'trail-none', aura: 'aura-none', lime: 'lime-classic', wings: 'wings-classic', frame: 'frame-none', title: 'title-none' };

// facts: { lv, prestige, bestStreak, ach: [], eggs, visits, dining, events: [], champ, podium, weekly: [] }
export function meets(u, f) {
  if (u.def) return true;
  if (u.lv != null) return (f.lv || 0) >= u.lv || (f.prestige || 0) > 0 && u.lv <= PRESTIGE_AT;
  if (u.ach) return (f.ach || []).includes(u.ach);
  if (u.eggs) return (f.eggs || 0) >= u.eggs;
  if (u.streak) return (f.bestStreak || 0) >= u.streak;
  if (u.prestige) return (f.prestige || 0) >= u.prestige;
  if (u.event) return (f.events || []).includes(u.event);
  if (u.champ) return !!f.champ;
  if (u.podium) return !!f.podium;
  if (u.visits) return (f.visits || 0) >= u.visits;
  if (u.dining) return (f.dining || 0) >= u.dining;
  if (u.weekly) return (f.weekly || []).includes(u.weekly);
  return false;
}
export const ownedFor = f => COSMETICS.filter(c => meets(c.unlock, f)).map(c => c.id);
export function unlockText(u) {
  if (u.def) return 'Everyone has this';
  if (u.lv != null) return `Reach ${levelName(u.lv)}`;
  if (u.ach) return `Achievement: ${{ night: 'Night Owl', scholar: 'Actually Read It', splash: 'Splash Zone', miles: 'Lime Legend', whisper: 'Squirrel Whisperer' }[u.ach] || u.ach}`;
  if (u.eggs) return u.eggs >= 7 ? 'Find all 7 easter eggs' : `Find ${u.eggs} easter eggs`;
  if (u.streak) return `${u.streak}-day streak`;
  if (u.prestige) return `Prestige ${roman(u.prestige)}`;
  if (u.event) return `Limited: ${EVENTS[u.event].name} (${EVENTS[u.event].text})`;
  if (u.champ) return 'Be on the winning college for a week';
  if (u.podium) return 'Top 3 on a weekly time trial';
  if (u.visits) return `Visit ${u.visits} buildings`;
  if (u.dining) return 'Eat at all 4 dining spots';
  if (u.weekly) return 'Weekly reward: finish all 3 weekly challenges in the week it is featured';
  return '';
}
// the item that best shows off a collection: highest rarity, then the most recent slot order
export const rarest = ids => ids.map(id => BY_ID[id]).filter(c => c && !c.unlock.def).sort((a, b) => RARITY[b.rarity].rank - RARITY[a.rarity].rank)[0] || null;
export function sanitizeFit(fit, owned) {
  const o = new Set(owned), out = { ...DEFAULT_FIT };
  for (const [slot, id] of Object.entries(fit || {})) { const c = BY_ID[id]; if (c && c.slot === slot && o.has(id)) out[slot] = id; }
  return out;
}
