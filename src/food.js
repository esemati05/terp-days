// food.js: the dining halls. Eat at Yahentamitsi, South Campus Dining Hall, Footnotes or the Stamp food court and get a
// little XP (a bigger plate, a bit more). After a meal you're full for a minute and a half: you can keep eating, it just
// doesn't count. Coffee-type drinks make you run faster for two minutes.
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
  const S = game.state; delete S.energy;
  const xpOf = en => Math.max(2, Math.round(en / 5));
  let fullUntil = 0;
  const halls = records.filter(r => r.name && /Yahentamitsi Dining|South Campus Dining/i.test(r.name));
  const distToRec = (r, x, z) => { const q = r.rings[0]; let best = 1e9; for (let i = 0; i < q.length; i += 2) { const j = (i + 2) % q.length, ax = q[i], az = q[i + 1], bx = q[j], bz = q[j + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; };
  const nameOf = r => /Yahentamitsi/i.test(r.name) ? 'Yahentamitsi Dining Hall' : 'South Campus Dining Hall';
  // the dining halls are entered through their doors (interiors.js); their stations open these menus
  // ---------------------------------------------------------------- the menu
  function menu(where) {
    const M = MENUS[where]; game.open('food');
    $('food-title').textContent = `${M.icon} ${where}`;
    $('food-items').innerHTML = M.items.map(([e, n, en, d, fx], i) => `<button data-i="${i}"><span class="fe">${e}</span><b>${n}</b><span class="hint">${d}</span><span class="en">+${xpOf(en)} XP</span></button>`).join('');
    $('food-items').querySelectorAll('button').forEach(b => b.onclick = () => eat(where, M.items[+b.dataset.i]));
    $('food-energy').textContent = performance.now() < fullUntil ? "You're still full. Eat anyway, but it won't count for XP." : 'Every meal is worth a little XP.';
  }
  function eat(where, [e, n, en, , fx]) {
    S.meals = (S.meals || 0) + 1; game.onEat?.(where);
    if (fx === 'coffee') boostUntil = performance.now() + 120000 * (player.state.coffeeMult || 1);
    game.closeAll(); emotes.show({ get head() { return [player.pos.x, player.pos.y + 2.1, player.pos.z]; } }, 'emoji:😋');
    const now = performance.now();
    if (now < fullUntil) game.toast(`${e} ${n}. You're full, so no XP this time.`);
    else { fullUntil = now + 90000; game.gain(xpOf(en) + (S.ateAt !== where ? 5 : 0), `${n} at ${where.replace(' Dining Hall', '')}`); S.ateAt = where; game.toast(`${e} ${n}. Delicious.`); }
    game.save();
  }
  $('food').querySelector('.close').onclick = () => game.closeAll();
  let boostUntil = 0;
  function update() { player.state.caffeinated = performance.now() < boostUntil; }
  return { update, menu };
}
