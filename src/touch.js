// touch.js: phone controls. A virtual joystick on the left, drag anywhere else to look, buttons for jump and run.
// Writes into the same `input` object the keyboard uses.
import { input } from './player.js';

export function installTouch(canvas) {
  const coarse = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (!coarse) return;
  document.body.classList.add('touch');
  const stick = document.getElementById('stick'), knob = stick.querySelector('.knob');
  let stickId = null, lookId = null, sx = 0, sy = 0, lx = 0, ly = 0;
  const R = 52;
  stick.addEventListener('pointerdown', e => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; move(e); });
  const move = e => {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - sx, dy = e.clientY - sy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`; input.x = dx / R; input.y = -dy / R;
    input.sprint = d > R * 0.98 && document.body.classList.contains('run');
  };
  stick.addEventListener('pointermove', move);
  const end = e => { if (e.pointerId !== stickId) return; stickId = null; input.x = input.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);

  canvas.addEventListener('pointerdown', e => { if (lookId !== null) return; lookId = e.pointerId; lx = e.clientX; ly = e.clientY; });
  canvas.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; input.lookX += (e.clientX - lx) * 1.6; input.lookY += (e.clientY - ly) * 1.6; lx = e.clientX; ly = e.clientY; });
  const lend = e => { if (e.pointerId === lookId) lookId = null; };
  canvas.addEventListener('pointerup', lend); canvas.addEventListener('pointercancel', lend);

  document.getElementById('t-jump').addEventListener('pointerdown', e => { e.preventDefault(); input.jump = true; });
  document.getElementById('t-run').addEventListener('click', () => { document.body.classList.toggle('run'); });
}
