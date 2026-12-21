// config.js: the numbers and names that make the game. Edit freely.

// Levels: name and total XP needed to reach it. Add more names here when you think of them.
export const LEVELS = [
  { name: 'Freshman', xp: 0 },
  { name: 'Sophomore', xp: 120 },
  { name: 'Junior', xp: 300 },
  { name: 'Senior', xp: 550 },
  { name: 'Super Senior', xp: 900 },
  { name: 'Ultra Senior', xp: 1350 },
  { name: 'Señor Senior', xp: 1900 },
  { name: 'Grad Student', xp: 2600 },
  { name: 'Teaching Assistant', xp: 3400 },
  { name: 'PhD Candidate', xp: 4300 },
  { name: 'Professor', xp: 5300 },
  { name: 'Dean', xp: 6500 },
  { name: 'University President', xp: 8000 },
  { name: 'Testudo Legend', xp: 10000 },
];
// Past the last named level, every `NEXT_STEP` XP adds a numbered level: "Testudo Legend II", "III", ...
export const NEXT_STEP = 2000;

export const XP = {
  rubNose: 15,          // every rub of Testudo's nose (rub as much as you like)
  offeringMul: 2,       // an offering is worth this times the item's XP
  scooterPer100m: 6,    // riding a Lime
  shortcutPer25m: 3,    // riding a Lime across a lawn: cutting through campus
  readPage: 8,          // first time you read a textbook page
  quizRight: 25,        // chapter quiz
  firstLime: 20,        // first time you hop on a Lime
  bumpPenalty: 15,      // crash your Lime into somebody
  dip: 15,              // first jump into the Mall fountain
};

// Collectibles. `near` names a place from landmarks/umd.js NAMES (or 'testudo' / 'mall' / 'any').
// rarity: common 10 XP, rare 30, legendary 75. hidden ones are easter eggs: smaller, no sparkle beacon.
export const ITEMS = [
  { id: 'uid', name: 'Lost UID card', icon: '🪪', near: 'mckeldin', rarity: 'common', note: 'Somebody is locked out of the dining hall right now.' },
  { id: 'penny', name: 'Lucky penny', icon: '🪙', near: 'testudo', rarity: 'common', note: 'Shiny side up. Good offering material.' },
  { id: 'diamondback', name: 'The Diamondback', icon: '📰', near: 'stamp', rarity: 'common', note: 'The student paper. Crossword half done.' },
  { id: 'oldbay', name: 'Old Bay packet', icon: '🧂', near: 'stamp', rarity: 'common', note: 'Goes on fries. Goes on everything.' },
  { id: 'cookie', name: 'Dining hall cookie', icon: '🍪', near: 'stamp', rarity: 'common', note: 'Still warm. Somehow.' },
  { id: 'slip', name: 'Overdue book slip', icon: '📄', near: 'hornbake', rarity: 'common', note: 'Due: three semesters ago.' },
  { id: 'goggles', name: 'Lab goggles', icon: '🥽', near: 'biopsych', rarity: 'common', note: 'Fogged up from a long lab.' },
  { id: 'petri', name: 'Sealed petri dish', icon: '🧫', near: 'micro', rarity: 'rare', note: 'Do NOT open. Label says "probably fine".' },
  { id: 'marker', name: 'Whiteboard marker', icon: '🖊️', near: 'esj', rarity: 'common', note: 'The one marker in ESJ that still works.' },
  { id: 'bluebook', name: 'Blank blue book', icon: '📘', near: 'hjp', rarity: 'common', note: 'For the exam you forgot to study for.' },
  { id: 'tshirt', name: 'Free event T-shirt', icon: '👕', near: 'armory', rarity: 'common', note: 'Size XXL. They only had XXL.' },
  { id: 'flagpin', name: 'Maryland flag pin', icon: '📍', near: 'admin', rarity: 'rare', note: 'Red, white, black and gold. The best flag. Not up for debate.' },
  { id: 'keychain', name: 'Turtle shell keychain', icon: '🐢', near: 'mall', rarity: 'rare', note: 'Fear the Turtle.' },
  { id: 'acorn', name: 'Golden acorn', icon: '🌰', near: 'any', rarity: 'legendary', hidden: true, note: 'A campus squirrel was guarding this. You won.' },
  { id: 'parking', name: 'Parking ticket', icon: '🎫', near: 'any', rarity: 'rare', hidden: true, note: 'Not yours. Thankfully.' },
  { id: 'limekey', name: 'Golden Lime', icon: '🛴', near: 'armory', rarity: 'legendary', hidden: true, note: 'A tiny golden scooter. Rides feel faster now (they do not).' },
  { id: 'syllabus', name: 'Crumpled syllabus', icon: '📃', near: 'hornbake', rarity: 'common', note: 'Week 1 says "no exams". Week 9 disagrees.' },
  { id: 'leaf', name: 'Perfect red leaf', icon: '🍁', near: 'mall', rarity: 'rare', hidden: true, note: 'The reddest leaf on campus. Pressed it in your textbook.' },
];
export const RARITY_XP = { common: 10, rare: 30, legendary: 75 };

// Tasks shown in the journal. `kind` is checked in game.js.
export const TASKS = [
  { id: 'rub1', text: "Rub Testudo's nose for luck", kind: 'rub', n: 1, xp: 20 },
  { id: 'offer1', text: 'Leave an offering at Testudo', kind: 'offer', n: 1, xp: 30 },
  { id: 'offer3', text: 'Leave 3 offerings (finals are coming)', kind: 'offer', n: 3, xp: 60 },
  { id: 'lime1', text: 'Ride a Lime 300 m', kind: 'ride', n: 300, xp: 30 },
  { id: 'cut1', text: 'Cut through campus: 100 m of lawn on a Lime', kind: 'shortcut', n: 100, xp: 40 },
  { id: 'read1', text: 'Read chapter 1 of your textbook', kind: 'chapter', n: 1, xp: 20 },
  { id: 'readall', text: 'Read the whole textbook', kind: 'chapter', n: 6, xp: 100 },
  { id: 'find5', text: 'Collect 5 items', kind: 'collect', n: 5, xp: 40 },
  { id: 'find12', text: 'Collect 12 items', kind: 'collect', n: 12, xp: 120 },
  { id: 'egg', text: 'Find a hidden easter egg', kind: 'egg', n: 1, xp: 50 },
  { id: 'dip', text: 'Jump into the Mall fountain', kind: 'dip', n: 1, xp: 25 },
  { id: 'visit', text: 'Visit McKeldin, Hornbake, Stamp, ESJ and the Armory', kind: 'visit', n: 5, xp: 60 },
];
export const VISIT = ['mckeldin', 'hornbake', 'stamp', 'esj', 'armory'];
