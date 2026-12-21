// celebrate.js: the moments that should feel good.
//  - banner(): an animated card that drops in from the top with a shimmer (level ups, achievements, discoveries)
//  - confetti(): a burst of red, gold and white paper over the whole screen
//  - floating XP: "+15 XP" rises from your head every time you earn some
//  - titleCard(): the place name, big, while the screen fades (entering buildings, teleporting)
//  - a whoosh and a little camera punch when you hop on a Lime or the wings lift you off
import { chime, ac, bus } from './game/sound.js';

const $ = id => document.getElementById(id);

export function createCelebrate({ game, player, camera }) {
  // ------------------------------------------------------------------ the banner (queued, one at a time)
  const host = document.createElement('div'); host.id = 'banners'; document.body.appendChild(host);
  const queue = []; let showing = false;
  function banner({ icon = '✨', kicker = '', title = '', text = '', kind = 'gold', sound = 'found', confettiN = 0, ms = 4600 }) {
    queue.push({ icon, kicker, title, text, kind, sound, confettiN, ms }); if (!showing) next();
  }
  function next() {
    const b = queue.shift(); if (!b) { showing = false; return; } showing = true;
    const el = document.createElement('div'); el.className = `banner ${b.kind}`;
    el.innerHTML = `<div class="bicon">${b.icon}</div><div class="btext"><div class="bkick">${b.kicker}</div><div class="btitle">${b.title}</div>${b.text ? `<div class="bdesc">${b.text}</div>` : ''}</div><div class="shine"></div>`;
    host.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
    if (b.sound) chime(b.sound);
    if (b.confettiN) confetti(b.confettiN);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); next(); }, 600); }, b.ms);
  }
  // ------------------------------------------------------------------ confetti
  const cv = document.createElement('canvas'); cv.id = 'confetti'; document.body.appendChild(cv);
  const cx = cv.getContext('2d'); let bits = [], raf = 0;
  function confetti(n = 140) {
    cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
    const C = ['#e21833', '#ffd200', '#f4ead5', '#ffffff', '#c8102e', '#f2b705'];
    for (let i = 0; i < n; i++) bits.push({ x: cv.width * (0.2 + Math.random() * 0.6), y: cv.height * 0.18, vx: (Math.random() - 0.5) * 14 * devicePixelRatio, vy: (-Math.random() * 12 - 4) * devicePixelRatio, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.4, w: (6 + Math.random() * 6) * devicePixelRatio, h: (3 + Math.random() * 4) * devicePixelRatio, c: C[i % C.length], life: 1 });
    if (!raf) tick();
  }
  function tick() {
    cx.clearRect(0, 0, cv.width, cv.height);
    for (const b of bits) { b.vy += 0.32 * devicePixelRatio; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr; b.life -= 0.006;
      cx.save(); cx.translate(b.x, b.y); cx.rotate(b.r); cx.scale(1, Math.cos(b.r * 2.3)); cx.globalAlpha = Math.max(0, Math.min(1, b.life * 2)); cx.fillStyle = b.c; cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); cx.restore(); }
    bits = bits.filter(b => b.life > 0 && b.y < cv.height + 40);
    raf = bits.length ? requestAnimationFrame(tick) : 0; if (!raf) cx.clearRect(0, 0, cv.width, cv.height);
  }
  // ------------------------------------------------------------------ floating XP
  const fl = document.createElement('div'); fl.id = 'floaters'; document.body.appendChild(fl);
  const V = new (camera.position.constructor)();
  function floatXP(n) {
    V.set(player.pos.x, player.pos.y + 2.2, player.pos.z).project(camera);
    if (V.z > 1) return;
    const el = document.createElement('div'); el.className = 'floater' + (n >= 40 ? ' big' : ''); el.textContent = `+${n} XP`;
    el.style.left = ((V.x + 1) / 2 * innerWidth + (Math.random() - 0.5) * 40) + 'px'; el.style.top = ((1 - V.y) / 2 * innerHeight) + 'px';
    fl.appendChild(el); setTimeout(() => el.remove(), 1600);
  }
  // ------------------------------------------------------------------ the title card for places
  const card = document.createElement('div'); card.id = 'titlecard'; card.innerHTML = '<div class="tc-k"></div><div class="tc-t"></div>'; document.body.appendChild(card);
  let cardT = 0;
  function titleCard(title, kicker = '') {
    card.querySelector('.tc-k').textContent = kicker; card.querySelector('.tc-t').textContent = title;
    card.classList.remove('on'); void card.offsetWidth; card.classList.add('on'); clearTimeout(cardT); cardT = setTimeout(() => card.classList.remove('on'), 2400);
  }
  // ------------------------------------------------------------------ whoosh
  function whoosh(up = true) {
    try {
      const c = ac(), t = c.currentTime, s = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 0.7, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; s.buffer = b;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(up ? 400 : 1600, t); f.frequency.exponentialRampToValueAtTime(up ? 2400 : 300, t + 0.45);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      s.connect(f).connect(g).connect(bus('sfx')); s.start(t); s.stop(t + 0.7);
    } catch { /* no audio */ }
  }
  // ------------------------------------------------------------------ hooks into the game
  game.onGain = (n) => { if (n > 0) floatXP(n); };
  game.onLevelUp = (L) => { banner({ icon: '🎓', kicker: 'Level up! You are now a', title: L.name, text: 'New perks may be waiting: open ✨ in the menu.', kind: 'level', sound: 'level', confettiN: 180, ms: 5200 }); player.shake?.(0.25); };
  game.celebrate = banner; game.titleCard = titleCard;
  let wasRiding = false, wasFlying = false;
  function update() {
    const st = player.state;
    if (st.riding && !wasRiding) { whoosh(true); camera.fov += 7; camera.updateProjectionMatrix(); }
    if (player.flying && !wasFlying) { whoosh(true); player.shake?.(0.2); }
    wasRiding = !!st.riding; wasFlying = !!player.flying;
  }
  return { banner, confetti, floatXP, titleCard, whoosh, update };
}
