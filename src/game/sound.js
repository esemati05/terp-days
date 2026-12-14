// sound.js: tiny synthesized chimes (no audio files). Muted until the first user gesture, as browsers require.
let ctx = null, muted = false;
export const setMuted = m => { muted = m; };
export function chime(kind = 'xp') {
  if (muted) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const notes = { xp: [880, 1320], level: [523, 659, 784, 1047], rub: [392, 494] }[kind] || [880];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * (kind === 'level' ? 0.12 : 0.07);
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(kind === 'level' ? 0.12 : 0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.55);
    });
  } catch { /* no audio */ }
}
