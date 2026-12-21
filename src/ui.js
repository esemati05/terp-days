// ui.js: the game's chrome. A small dock (journal, bag, Lime, wings, menu) instead of a row of a dozen emoji; a
// quick menu with every other action, labelled, with its key; hand-drawn line icons; a tabbed journal; a controls
// page; the sound menu; a cleaner title card ("Continue as …"); hints that fade once you know your way around.
// The buttons keep their ids, so everything that already listens to them keeps working.
const $ = id => document.getElementById(id);

// 24 x 24 line icons, drawn for this game (stroke = currentColor)
const P = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  journal: P('<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18"/><path d="M9.5 8h6M9.5 11.5h6M9.5 15h4"/>'),
  bag: P('<path d="M7 8V6.5a5 5 0 0 1 10 0V8"/><rect x="4.5" y="8" width="15" height="12.5" rx="3"/><path d="M9 13h6"/>'),
  lime: P('<circle cx="6.5" cy="18" r="2.3"/><circle cx="17.5" cy="18" r="2.3"/><path d="M8.8 18h6.4M15.5 18 13 5h3.5"/><path d="M11.5 5h5"/>'),
  wings: P('<path d="M12 9c-2-4-6-5-9-4 1 4 4 7 9 7"/><path d="M12 9c2-4 6-5 9-4-1 4-4 7-9 7"/><ellipse cx="12" cy="14" rx="3.2" ry="4.2"/><path d="M12 10v8"/>'),
  menu: P('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>'),
  race: P('<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>'),
  photo: P('<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.6"/>'),
  wardrobe: P('<path d="M9 3.5 4 6.5l2 4 2-1V20h8V9.5l2 1 2-4-5-3c-.6 1.6-1.8 2.4-3 2.4S9.6 5.1 9 3.5z"/>'),
  perks: P('<path d="M12 3.5l2.2 5.3 5.6.5-4.3 3.7 1.3 5.5L12 15.6l-4.8 2.9 1.3-5.5-4.3-3.7 5.6-.5z"/>'),
  book: P('<path d="M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5z"/><path d="M12 6v13.5"/>'),
  emote: P('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c1.8 2 5.2 2 7 0"/><path d="M9 9.8h.01M15 9.8h.01"/>'),
  sound: P('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  keys: P('<rect x="3" y="7" width="18" height="11" rx="2"/><path d="M6.5 10.5h1M10 10.5h1M13.5 10.5h1M17 10.5h.5M7.5 14.5h9"/>'),
  radar: P('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l5.5-5.5"/>'),
  anki: P('<rect x="3.5" y="6" width="13" height="13" rx="2"/><path d="M7.5 6V4.5h13v13H17"/><path d="M7 12.5h6"/>'),
  car: P('<path d="M4 15.5 5.8 10A2 2 0 0 1 7.7 8.6h8.6a2 2 0 0 1 1.9 1.4l1.8 5.5"/><rect x="3" y="15" width="18" height="4" rx="1.5"/><circle cx="7.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>'),
  profile: P('<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="11" r="2.3"/><path d="M5.8 16.5c.7-1.7 1.9-2.5 3.2-2.5s2.5.8 3.2 2.5M14.5 10h3.5M14.5 13h2.5"/>'),
  cbook: P('<path d="M4 5.5c2.5-1 5-1 8 .8 3-1.8 5.5-1.8 8-.8V19c-2.5-1-5-1-8 .8-3-1.8-5.5-1.8-8-.8z"/><path d="M12 6.3V19.8"/>'),
  teams: P('<path d="M8 4h8v4a4 4 0 0 1-8 0z"/><path d="M8 5.5H5.5a2.5 2.5 0 0 0 2.6 3.6M16 5.5h2.5a2.5 2.5 0 0 1-2.6 3.6M12 12v4M8.5 20h7M10 16h4v4h-4z"/>'),
  friends: P('<circle cx="9" cy="9" r="3"/><circle cx="16.5" cy="10" r="2.3"/><path d="M3.5 19c.8-3 3-4.5 5.5-4.5S13.7 16 14.5 19M14 15c.8-.6 1.6-.9 2.5-.9 2 0 3.4 1.3 4 3.9"/>'),
  save: P('<path d="M5 4.5h11l3 3V19.5H5z"/><path d="M8 4.5v5h7v-5M8 19.5v-6h8v6"/>'),
  lecture: P('<path d="M6 3.5h9l3 3v14H6z"/><path d="M9 10h6M9 13h6M9 16h4"/>'),
  close: P('<path d="M6 6l12 12M18 6 6 18"/>'),
};

const QUICK = [   // [button id, icon, label, key]
  ['btn-race', 'race', 'Leaderboard & races', 'Y'], ['btn-photo', 'photo', 'Photo mode', 'P'], ['btn-wardrobe', 'wardrobe', 'Wardrobe', 'C'],
  ['btn-perks', 'perks', 'Perks', ''], ['btn-book', 'book', 'Textbook', 'B'], ['btn-emote', 'emote', 'Emotes', 'V'],
  ['btn-radar', 'radar', 'Huzz Radar', 'R'], ['btn-anki', 'anki', 'Anki cards', 'N'], ['btn-car', 'car', 'The Coupe', 'K'],
  ['btn-profile', 'profile', 'My player card', ''], ['btn-cbook', 'cbook', 'Campus Book', ''], ['btn-teams', 'teams', 'College Cup', ''],
  ['btn-friends', 'friends', 'Play with friends', ''], ['btn-save', 'save', 'Save code', ''], ['btn-lecture', 'lecture', 'Professor! (hide)', '`'],
  ['btn-sound', 'sound', 'Sound & music', ''], ['btn-keys', 'keys', 'Controls', ''],
];
const DOCK = [['btn-journal', 'journal', 'Journal', 'J'], ['btn-bag', 'bag', 'Bag', 'I'], ['btn-lime', 'lime', 'Summon a Lime', 'L'], ['btn-wings', 'wings', 'Wings', 'G']];

export function createUI({ game, audio, touch }) {
  const bar = $('buttons');
  const dockEls = Object.fromEntries(DOCK.map(([id]) => [id, $(id)]));   // grab them before the bar is rebuilt (their listeners stay)
  // ---- the quick menu: a card that rises above the dock
  const qm = document.createElement('div'); qm.id = 'quickmenu'; qm.className = 'hud'; qm.innerHTML = '<div class="qgrid"></div>'; document.body.appendChild(qm);
  const grid = qm.querySelector('.qgrid');
  const mk = (id) => { let b = $(id); if (!b) { b = document.createElement('button'); b.id = id; } return b; };
  for (const [id, icon, label, key] of QUICK) {
    const b = mk(id), wasHidden = b.hidden; b.className = (b.className || '').replace('perk', '').trim() + ' qitem' + (/radar|anki|car/.test(id) ? ' perk' : '');
    b.innerHTML = `<span class="ic">${ICONS[icon]}</span><span class="lb">${label}</span>${key ? `<kbd>${key}</kbd>` : ''}`; b.title = label + (key ? ` (${key})` : '');
    b.hidden = wasHidden; grid.appendChild(b);
    b.addEventListener('click', () => toggleQM(false));
  }
  // ---- the dock
  bar.innerHTML = '';
  for (const [id, icon, label, key] of DOCK) { const b = dockEls[id] || mk(id); b.innerHTML = `${ICONS[icon]}${key ? `<small>${key}</small>` : ''}`; b.title = `${label} (${key})`; b.classList.add('dk'); bar.appendChild(b); }
  const more = document.createElement('button'); more.id = 'btn-menu'; more.className = 'dk menu'; more.title = 'Menu (Tab)'; more.innerHTML = `${ICONS.menu}<small>Tab</small>`; bar.appendChild(more);
  function toggleQM(on = !qm.classList.contains('open')) { qm.classList.toggle('open', on); more.classList.toggle('on', on); }
  more.onclick = e => { e.stopPropagation(); toggleQM(); };
  addEventListener('pointerdown', e => { if (qm.classList.contains('open') && !qm.contains(e.target) && e.target !== more && !more.contains(e.target)) toggleQM(false); });
  addEventListener('keydown', e => {
    if (e.target?.tagName === 'INPUT') return;
    if (e.code === 'Tab') { e.preventDefault(); if (!document.querySelector('.modal.open')) toggleQM(); }
    else if (e.code === 'Escape') toggleQM(false);
  });
  $('btn-sound').onclick = () => audio.soundMenu();
  $('btn-keys').onclick = () => controls();
  // ---- the controls page
  function controls() {
    game.open('controls');
    const T = touch ? [['Left stick', 'walk'], ['Drag the right side', 'look around'], ['✋', 'interact'], ['⤒', 'jump'], ['🏃', 'run (turbo on a Lime)'], ['Dock & menu', 'everything else']] :
      [['W A S D', 'walk'], ['Mouse', 'look (click the game first)'], ['Shift', 'run · turbo on a Lime · soar while flying'], ['Space', 'jump · climb while flying'], ['Q', 'dive while flying'], ['E', 'interact'], ['F', 'leave an offering'],
       ['L', 'summon a Lime'], ['G', 'wings'], ['J', 'journal'], ['I', 'bag'], ['B', 'textbook'], ['C', 'wardrobe'], ['P', 'photo mode'], ['Y', 'leaderboard & races'], ['V', 'emotes'], ['Tab', 'menu'], ['Esc', 'close']];
    $('controls-list').innerHTML = T.map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('');
  }
  $('controls').querySelector('.close').onclick = () => game.closeAll();
  // ---- hints fade once you've been playing a while
  setTimeout(() => $('hint')?.classList.add('faded'), 25000);
  // ---- the journal, tabbed
  const card = $('journal').querySelector('.card');
  if (card && !card.querySelector('.tabs')) {
    const tabs = document.createElement('div'); tabs.className = 'tabs';
    const TABS = [['today', 'Today'], ['ach', 'Achievements'], ['standing', 'Class standing'], ['found', 'Discoveries']];
    tabs.innerHTML = TABS.map(([k, n], i) => `<button data-t="${k}" class="${i ? '' : 'on'}">${n}</button>`).join('');
    card.insertBefore(tabs, $('journal-level').nextSibling);
    const pane = k => { const d = document.createElement('div'); d.className = 'pane'; d.dataset.p = k; if (k !== 'today') d.hidden = true; return d; };
    const pToday = pane('today'), pAch = pane('ach'), pStand = pane('standing'), pFound = pane('found');
    const cols = card.querySelectorAll('.cols');
    // today: things to do + today's challenges
    const tCols = document.createElement('div'); tCols.className = 'cols';
    tCols.append(cols[0].children[0], cols[1].children[0]); pToday.append(tCols);
    // achievements
    pAch.append($('journal-achn'), $('journal-ach'));
    // standing: levels + perks
    const sCols = document.createElement('div'); sCols.className = 'cols one';
    sCols.append(cols[0].children[0] || document.createElement('div')); pStand.append(sCols);
    const perksH = card.querySelector('h3[style]'); if (perksH) pStand.append(perksH); pStand.append($('journal-perks'));
    pFound.innerHTML = '<p class="hint" id="found-count"></p><div class="ach" id="found-list"></div>';
    card.querySelector('.keys')?.remove(); cols.forEach(c => c.remove());
    const reset = $('reset'); card.append(pToday, pAch, pStand, pFound, reset);
    tabs.onclick = e => { const b = e.target.closest('button'); if (!b) return; tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); card.querySelectorAll('.pane').forEach(p => p.hidden = p.dataset.p !== b.dataset.t); };
  }
  // ---- the title card: name and Play together, and "Continue as …" for returning players
  const S = game.state, L = game.level();
  const title = $('title');
  if (title && !title.querySelector('.titlepanel')) {
    const panel = document.createElement('div'); panel.className = 'titlepanel';
    const nb = title.querySelector('.namebox'), menu = title.querySelector('.menu');
    if (S.xp > 0) { const cont = document.createElement('div'); cont.className = 'cont'; cont.innerHTML = `Welcome back. <b>${L.name}</b> · ${S.xp.toLocaleString()} XP`; panel.append(cont); }
    panel.append(nb, menu); title.insertBefore(panel, title.querySelector('.how'));
    $('play').textContent = S.xp > 0 ? 'Continue' : 'Play';
  }
  return { toggleQM, controls };
}
