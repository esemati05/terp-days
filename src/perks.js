// perks.js: what each class standing unlocks. Freshman: the starting kit (textbook, Limes, the wings).
// Sophomore: the Huzz Radar tablet. Junior: Anki cards. Senior: the coupe (drifting, loud, crashes cost XP).
// Super Senior and up: placeholders for now.
import { createEngine } from './game/sound.js';

const $ = id => document.getElementById(id);
export const PERKS = [
  { lv: 0, icon: '🎒', name: 'The Freshman kit', text: 'Your textbook, Lime scooters and the Terrapin wings.' },
  { lv: 1, id: 'radar', key: 'KeyR', icon: '📡', name: 'Huzz Radar', text: 'A tablet radar that picks up the women walking around you. R to whip it out.' },
  { lv: 2, id: 'anki', key: 'KeyN', icon: '🗂️', name: 'Anki cards', text: 'Flashcard decks to flip through: UMD trivia and data skills. N to open.' },
  { lv: 3, id: 'car', key: 'KeyK', icon: '🏎️', name: 'The Coupe', text: 'A very loud sports coupe. Space to drift, Shift for nitro. Crashing into cars costs XP. K to drive.' },
  { lv: 4, icon: '🌀', name: 'Testudo Teleporter', text: 'Coming soon: fast travel to any landmark.', soon: true },
  { lv: 5, icon: '🌦️', name: 'Weather Wand', text: 'Coming soon: change the weather wherever you point.', soon: true },
  { lv: 6, icon: '👑', name: 'Golden Shell', text: 'Coming soon: golden wings and a victory lap over campus.', soon: true },
];
const LV = ['Freshman', 'Sophomore', 'Junior', 'Senior', 'Super Senior', 'Ultra Senior', 'Señor Senior'];

const DECKS = {
  'UMD': [
    ['What animal is Testudo?', 'A diamondback terrapin, Maryland\'s state reptile.'],
    ['When was UMD chartered, and under what name?', '1856, as the Maryland Agricultural College.'],
    ['Where do UMD\'s colours come from?', 'The Maryland state flag: red, white, black and gold.'],
    ['Which conference did Maryland join in 2014?', 'The Big Ten.'],
    ['The Terps\' rallying cry?', '"Fear the Turtle."'],
    ['Why do students rub Testudo\'s nose?', 'For good luck, especially before exams.'],
    ['Where does the Testudo statue stand?', 'In front of McKeldin Library, at the end of McKeldin Mall.'],
    ['Who is McKeldin Library named after?', 'Theodore McKeldin, a governor of Maryland.'],
    ['What is "Stamp"?', 'The Adele H. Stamp Student Union.'],
    ['In which county is College Park?', 'Prince George\'s County.'],
    ['What is Shuttle-UM?', 'UMD\'s own campus bus service.'],
    ['What is Maryland Day?', 'UMD\'s big spring open house.'],
    ['Which light rail line runs through campus?', 'The Purple Line.'],
    ['What stands at the centre of McKeldin Mall?', 'The sundial, with the fountain pools stepping down toward the Administration Building.'],
    ['Which college is the Information Science major in?', 'The College of Information (the iSchool).'],
  ],
  'Data skills': [
    ['What does SQL stand for?', 'Structured Query Language.'],
    ['ETL?', 'Extract, Transform, Load.'],
    ['A primary key is…', 'A column (or set of columns) that uniquely identifies each row.'],
    ['A foreign key is…', 'A column that references the primary key of another table.'],
    ['Which join keeps every row from the left table?', 'A LEFT (outer) JOIN.'],
    ['WHERE vs HAVING?', 'WHERE filters rows before grouping; HAVING filters groups after GROUP BY.'],
    ['What is a star schema?', 'A central fact table surrounded by dimension tables.'],
    ['Slowly changing dimension, Type 2?', 'Keep history: add a new row with effective dates when an attribute changes.'],
    ['Data lake vs data warehouse?', 'A lake stores raw data in any format; a warehouse stores cleaned, structured data for analysis.'],
    ['An idempotent pipeline…', 'gives the same result if you run it again.'],
    ['What is a DAG (as in Airflow)?', 'A directed acyclic graph of tasks and their dependencies.'],
    ['Parquet is…', 'a columnar file format.'],
    ['Normalisation aims to…', 'reduce redundancy and update anomalies.'],
    ['Binary search runs in…', 'O(log n) time.'],
    ['HTTP 404 means…', 'Not Found.'],
    ['JSON stands for…', 'JavaScript Object Notation.'],
  ],
};

export function createPerks({ player, game, npcs, emotes, camera, debug }) {
  const S = game.state, level = () => game.level().idx;
  const has = id => debug?.allPerks || level() >= PERKS.find(p => p.id === id).lv;
  const modalOpen = () => !!document.querySelector('.modal.open');
  function refresh() { for (const p of PERKS) if (p.id) $('btn-' + p.id).hidden = !has(p.id); }
  let lastLv = level();
  function levelCheck() {
    const L = level(); if (L === lastLv) return;
    const fresh = PERKS.filter(p => p.lv > lastLv && p.lv <= L);
    for (const p of fresh) setTimeout(() => game.toast(`${p.icon} ${p.soon ? 'Coming soon' : 'Unlocked'}: ${p.name}${p.soon ? '' : ' — ' + p.text}`, 'legendary'), 3200);
    lastLv = L; refresh();
  }
  refresh();

  // ---------------------------------------------------------------- the radar tablet
  const cv = $('radar'), g = cv.getContext('2d'); let radarOn = false, sweep = 0;
  function radar(on = !radarOn) { if (on && !has('radar')) return; radarOn = on; $('tablet').classList.toggle('on', on); if (on) { S.radarUses = (S.radarUses || 0) + 1; game.save(); } }
  function drawRadar(dt) {
    const W = cv.width, c = W / 2, R = c - 8, range = 70, k = R / range;
    sweep = (sweep + dt * 2.2) % (Math.PI * 2);
    g.fillStyle = '#04140b'; g.fillRect(0, 0, W, W);
    g.strokeStyle = 'rgba(80,255,150,0.22)'; g.lineWidth = 1.5;
    for (const rr of [20, 40, 60]) { g.beginPath(); g.arc(c, c, rr * k, 0, 6.283); g.stroke(); }
    g.beginPath(); g.moveTo(c, c - R); g.lineTo(c, c + R); g.moveTo(c - R, c); g.lineTo(c + R, c); g.stroke();
    const grd = g.createConicGradient ? g.createConicGradient(sweep - Math.PI / 2 - 0.6, c, c) : null;
    if (grd) { grd.addColorStop(0, 'rgba(80,255,150,0)'); grd.addColorStop(0.095, 'rgba(80,255,150,0.28)'); grd.addColorStop(0.1, 'rgba(80,255,150,0)'); g.fillStyle = grd; g.beginPath(); g.arc(c, c, R, 0, 6.283); g.fill(); }
    const yaw = player.state.camYaw, sn = Math.sin(yaw), cs = Math.cos(yaw), p0 = player.pos; let n = 0;
    for (const p of npcs.people) {
      if (!p.fem || p.lie) continue;
      const dx = p.x - p0.x, dz = p.z - p0.z, d = Math.hypot(dx, dz); if (d > range) continue;
      const f = -dx * sn - dz * cs, r = dx * cs - dz * sn, x = c + r * k, y = c - f * k;
      const ang = (Math.atan2(r, f) + Math.PI * 2) % (Math.PI * 2), since = (sweep - ang + Math.PI * 2) % (Math.PI * 2), glow = Math.max(0.35, 1 - since / 3);
      g.fillStyle = `rgba(255,120,190,${glow})`; g.shadowColor = '#ff6fb5'; g.shadowBlur = 10 * glow;
      g.beginPath(); g.arc(x, y, 4 + 3 * glow, 0, 6.283); g.fill(); g.shadowBlur = 0; n++;
    }
    g.fillStyle = '#8dffb0'; g.beginPath(); g.moveTo(c, c - 9); g.lineTo(c - 6, c + 6); g.lineTo(c + 6, c + 6); g.closePath(); g.fill();   // you, facing up
    $('rcount').textContent = `♀ ${n} within ${range} m`;
  }

  // ---------------------------------------------------------------- Anki
  S.anki = S.anki || { day: '', xp: 0, seen: 0 };
  let deck = Object.keys(DECKS)[0], queue = [], cur = null;
  const today = () => new Date().toDateString();
  function loadDeck(name) { deck = name; queue = DECKS[name].map((c, i) => i).sort(() => Math.random() - 0.5); next(); renderDecks(); }
  function renderDecks() { $('anki-decks').innerHTML = Object.keys(DECKS).map(d => `<button data-d="${d}" class="${d === deck ? 'on' : ''}">${d}</button>`).join(''); $('anki-decks').querySelectorAll('button').forEach(b => b.onclick = () => loadDeck(b.dataset.d)); }
  function next() {
    cur = queue.shift(); $('flash-card').classList.remove('flipped'); $('anki-show').hidden = false; $('anki-rate').hidden = true;
    if (cur == null) { $('anki-front').textContent = 'Deck done for now. 🎉'; $('anki-back').textContent = ''; $('anki-show').hidden = true; }
    else { const [q, a] = DECKS[deck][cur]; setTimeout(() => { $('anki-front').textContent = q; $('anki-back').textContent = a; }, 150); }
    if (S.anki.day !== today()) S.anki = { day: today(), xp: 0, seen: 0 };
    $('anki-stats').textContent = `${queue.length + (cur != null ? 1 : 0)} left in this deck · ${S.anki.seen} reviewed today`;
  }
  function flip() { if (cur == null) return; $('flash-card').classList.add('flipped'); $('anki-show').hidden = true; $('anki-rate').hidden = false; }
  function rate(r) {   // again: soon, hard: a little later, good: later, easy: done for the session
    if (cur == null || !$('flash-card').classList.contains('flipped')) return;
    if (r < 3) queue.splice(Math.min(queue.length, [2, 5, 10][r]), 0, cur);
    S.anki.seen++; S.ankiTotal = (S.ankiTotal || 0) + 1;
    if (r >= 2 && S.anki.xp < 30) { S.anki.xp += 2; game.gain(2, 'Flashcard'); }
    game.save(); next();
  }
  function anki() { if (!has('anki')) return; if ($('anki').classList.contains('open')) { game.closeAll(); return; } game.open('anki'); loadDeck(deck); }
  $('flash-card').onclick = flip; $('anki-flip').onclick = flip;
  $('anki-rate').querySelectorAll('button').forEach(b => b.onclick = () => rate(+b.dataset.r));
  $('anki').querySelector('.close').onclick = () => game.closeAll();

  // ---------------------------------------------------------------- the coupe
  const engine = createEngine();
  function car() {
    if (!has('car')) return;
    if (player.flying) { game.toast('🕊️ Land first (G), then K for the coupe.'); return; }
    if (game.riding?.()) { game.toast('🛴 Hop off the Lime first.'); return; }
    const was = player.driving;
    if (player.setCar()) { if (!was) { engine.start(); game.toast('🏎️ W/S drive · A/D steer · Space drift · Shift nitro · K to get out'); S.drove = true; game.save(); } else engine.stop(); }
  }
  npcs.onCrash = obj => {
    if (!player.driving || player.state.speed < 4) return;
    player.car.vF *= -0.2; player.car.vL *= 0.3;
    game.lose(20, 'Crashed into a car');
    emotes.show({ head: [obj.x, (obj.y || player.pos.y) + 2.4, obj.z] }, 'anger');
    S.crashes = (S.crashes || 0) + 1; game.save();
  };

  $('btn-radar').onclick = () => radar(); $('btn-anki').onclick = anki; $('btn-car').onclick = car;
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if ($('anki').classList.contains('open')) {
      if (e.code === 'Space') { e.preventDefault(); flip(); }
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) rate(+e.code.slice(5) - 1);
      return;
    }
    if (modalOpen() || document.body.classList.contains('photo')) return;
    if (e.code === 'KeyR') radar();
    if (e.code === 'KeyN') anki();
    if (e.code === 'KeyK') car();
  });

  // the journal lists what each class standing unlocks
  new MutationObserver(() => { if ($('journal').classList.contains('open')) $('journal-perks').innerHTML = PERKS.map(p => `<div class="${level() >= p.lv ? 'got' : 'locked'}"><b>${p.icon} ${LV[p.lv]}: ${p.name}</b>${p.text}</div>`).join(''); })
    .observe($('journal'), { attributes: true, attributeFilter: ['class'] });

  function update(dt) {
    npcs.driving = player.driving;
    if (radarOn) drawRadar(dt);
    if (player.driving) { const c = player.car; engine.set(Math.min(1, Math.abs(c.vF) / 46), c.throttle, c.drift, c.nitro); }
    levelCheck();
  }
  return { update, refresh, radar, anki, car, has };
}
