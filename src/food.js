// food.js: energy and the dining halls. Energy (0-100) drains slowly as you walk and faster when you sprint, fly,
// swim or boost; when it runs out you can't sprint, soar or use nitro until you eat. Eat at Yahentamitsi or South
// Campus Dining Hall (walk up to the building and press E), or at the Stamp food court (inside Stamp).
const $ = id => document.getElementById(id);

export const MENUS = {
  'Yahentamitsi Dining Hall': { icon: '🍽️', items: [
    ['🥗', 'Salad bar bowl', 25, 'Light and leafy.'], ['🍕', 'Two slices of pizza', 40, 'From the brick oven.'], ['🍛', 'Halal grill plate', 55, 'Rice, chicken, white sauce.'],
    ['🍜', 'Stir-fry', 45, 'Made in front of you.'], ['🍦', 'Soft-serve cone', 15, 'Brain freeze included.', 'sugar'], ['☕', 'Coffee', 10, 'Run faster for 2 minutes.', 'coffee']] },
  'South Campus Dining Hall': { icon: '🍽️', items: [
    ['🍔', 'Burger and fries', 55, 'A classic.'], ['🌯', 'Burrito bowl', 50, 'Pick your toppings.'], ['🥞', 'Pancakes (all day)', 40, 'Syrup everywhere.'],
    ['🥪', 'Deli sandwich', 35, 'Toasted.'], ['🍪', 'Fresh cookies', 15, 'Still warm.', 'sugar'], ['🧃', 'Juice', 10, 'Run faster for 2 minutes.', 'coffee']] },
  'Footnotes Café': { icon: '☕', items: [
    ['☕', 'Latte', 10, 'Run faster for 2 minutes.', 'coffee'], ['🥐', 'Croissant', 20, 'Flaky.'], ['🥯', 'Bagel and cream cheese', 30, 'Toasted.'],
    ['🥪', 'Panini', 40, 'Pressed and hot.'], ['🍪', 'Giant cookie', 15, 'Finals fuel.', 'sugar'], ['🍵', 'Chai', 10, 'Run faster for 2 minutes.', 'coffee']] },
  'Stamp food court': { icon: '🥡', items: [
    ['🍗', 'Chicken sandwich', 45, 'Crispy, with pickles.'], ['🥡', 'Orange chicken and rice', 50, 'Sticky and sweet.'], ['🌮', 'Two tacos', 35, 'Extra hot sauce.'],
    ['🍣', 'Sushi roll', 35, 'From the grab-and-go case.'], ['🧋', 'Bubble tea', 15, 'Run faster for 2 minutes.', 'coffee'], ['🍩', 'Doughnut', 15, 'Glazed.', 'sugar']] },
};

export function createFood({ player, game, records, emotes }) {
  const S = game.state; if (S.energy == null) S.energy = 100;
  const halls = records.filter(r => r.name && /Yahentamitsi Dining|South Campus Dining/i.test(r.name));
  const distToRec = (r, x, z) => { const q = r.rings[0]; let best = 1e9; for (let i = 0; i < q.length; i += 2) { const j = (i + 2) % q.length, ax = q[i], az = q[i + 1], bx = q[j], bz = q[j + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; };
  const nameOf = r => /Yahentamitsi/i.test(r.name) ? 'Yahentamitsi Dining Hall' : 'South Campus Dining Hall';
  game.extra.push(p => {
    if (player.flying || player.driving) return null;
    for (const r of halls) { const d = distToRec(r, p.x, p.z); if (d < 4) return { d, kind: 'eat', label: `Eat at ${nameOf(r)}`, run: () => menu(nameOf(r)) }; }
    return null;
  });
  // ---------------------------------------------------------------- the menu
  function menu(where) {
    const M = MENUS[where]; game.open('food');
    $('food-title').textContent = `${M.icon} ${where}`;
    $('food-items').innerHTML = M.items.map(([e, n, en, d, fx], i) => `<button data-i="${i}"><span class="fe">${e}</span><b>${n}</b><span class="hint">${d}</span><span class="en">+${en} ⚡</span></button>`).join('');
    $('food-items').querySelectorAll('button').forEach(b => b.onclick = () => eat(where, M.items[+b.dataset.i]));
    $('food-energy').textContent = `Energy ${Math.round(S.energy)} / 100`;
  }
  function eat(where, [e, n, en, , fx]) {
    S.energy = Math.min(100, S.energy + en); S.meals = (S.meals || 0) + 1;
    if (fx === 'coffee') boostUntil = performance.now() + 120000;
    if (fx === 'sugar') { S.energy = Math.min(100, S.energy + 5); }
    game.closeAll(); game.toast(`${e} ${n}. +${en} energy`); game.save();
    emotes.show({ get head() { return [player.pos.x, player.pos.y + 2.1, player.pos.z]; } }, 'emoji:😋');
    if (!S.ateAt || S.ateAt !== where) { S.ateAt = where; game.gain(5, `Ate at ${where.replace(' Dining Hall', '')}`); }
    update(0);
  }
  $('food').querySelector('.close').onclick = () => game.closeAll();
  // ---------------------------------------------------------------- drain and its effects
  let boostUntil = 0, warned = 0;
  function update(dt) {
    const st = player.state, moving = st.speed > 0.5;
    let drain = 0.010;                                              // per second: about 0.6 a minute just being around
    if (moving) drain += 0.012;
    if (st.sprint && moving && !st.riding) drain += 0.05;
    if (player.flying) drain += st.soar ? 0.09 : 0.035;
    if (game.riding?.() && st.turbo) drain += 0.05;
    if (player.driving && player.car.nitro) drain += 0.06;
    S.energy = Math.max(0, S.energy - drain * dt);
    st.tired = S.energy <= 0;                                       // the player can't sprint, soar or use nitro
    st.caffeinated = performance.now() < boostUntil;
    const fill = $('energyfill'); if (fill) { fill.style.width = `${S.energy}%`; fill.className = S.energy < 20 ? 'low' : ''; }
    const now = performance.now();
    if (S.energy < 20 && now - warned > 90000) { warned = now; game.toast(S.energy <= 0 ? '😵 Out of energy: no sprinting, soaring or nitro until you eat.' : '🍽️ Getting hungry. Yahentamitsi, South Campus Dining or Stamp.'); }
  }
  return { update, menu };
}
