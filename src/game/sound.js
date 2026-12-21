// sound.js: tiny synthesized chimes (no audio files). Muted until the first user gesture, as browsers require.
let ctx = null, muted = false;
export const setMuted = m => { muted = m; if (buses) buses.master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.1); };
// Mixer: master <- sfx, music, ambience (each with its own volume; audio.js sets them from the sound menu)
let buses = null;
export function ac() { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); return ctx; }
export function bus(kind = 'sfx') {
  const c = ac();
  if (!buses) {
    const master = c.createGain(); master.connect(c.destination); master.gain.value = muted ? 0 : 1;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(master);
    buses = { master, comp };
    for (const k of ['sfx', 'music', 'amb']) { const g = c.createGain(); g.connect(comp); buses[k] = g; }
    buses.music.gain.value = 0.55; buses.amb.gain.value = 0.9;
  }
  return buses[kind];
}
export function chime(kind = 'xp') {
  if (muted) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const notes = { xp: [880, 1320], level: [523, 659, 784, 1047, 1319], rub: [392, 494], found: [784, 988, 1175, 1568, 1976] }[kind] || [880];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * (kind === 'level' ? 0.12 : kind === 'found' ? 0.09 : 0.07);
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(kind === 'level' || kind === 'found' ? 0.12 : 0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(bus('sfx')); o.start(t); o.stop(t + 0.55);
    });
  } catch { /* no audio */ }
}

// The coupe's engine: two detuned sawtooth oscillators through a lowpass, pitched by revs, with a rumble layer,
// tyre squeal (filtered noise) while drifting, and crackles off the throttle. Loud on purpose.
export function createEngine() {
  let on = false, n = {}, lastThrottle = 0;
  const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());
  function start() {
    if (on || muted) return; on = true;
    try {
      const c = ac(); c.resume?.();
      const out = c.createGain(); out.gain.value = 0; out.connect(bus('sfx'));
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 4; lp.connect(out);
      const o1 = c.createOscillator(), o2 = c.createOscillator(), rum = c.createOscillator(), rg = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'sawtooth'; rum.type = 'square'; o1.connect(lp); o2.connect(lp); rum.connect(rg).connect(lp); rg.gain.value = 0.5;
      // squeal: looped noise through a band-pass
      const buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const nz = c.createBufferSource(); nz.buffer = buf; nz.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 6; const sg = c.createGain(); sg.gain.value = 0;
      nz.connect(bp).connect(sg).connect(bus('sfx'));
      [o1, o2, rum, nz].forEach(o => o.start());
      out.gain.setTargetAtTime(0.32, c.currentTime, 0.1);
      n = { c, out, lp, o1, o2, rum, sg, buf };
      // the start-up rev
      o1.frequency.setValueAtTime(60, c.currentTime); o1.frequency.linearRampToValueAtTime(210, c.currentTime + 0.35); o1.frequency.linearRampToValueAtTime(80, c.currentTime + 0.9);
    } catch { on = false; }
  }
  function stop() { if (!on) return; on = false; try { const { c, out } = n; out.gain.setTargetAtTime(0, c.currentTime, 0.15); setTimeout(() => [n.o1, n.o2, n.rum].forEach(o => { try { o.stop(); } catch {} }), 600); n.sg.gain.value = 0; } catch {} }
  function crackle() { try { const { c, buf } = n; for (let k = 0; k < 4; k++) { const s = c.createBufferSource(); s.buffer = buf; const g = c.createGain(), t = c.currentTime + k * 0.06 + Math.random() * 0.04;
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200; s.connect(f).connect(g).connect(bus('sfx')); s.start(t, Math.random() * 0.5, 0.06); } } catch {} }
  // speed01: 0..1, throttle 0..1, drift 0..1, boost bool
  function set(speed01, throttle, drift, boost) {
    if (!on) return; const { c, lp, o1, o2, rum, sg } = n, t = c.currentTime;
    const gear = Math.min(5, Math.floor(speed01 * 6)), inGear = speed01 * 6 - gear, rpm = 0.25 + 0.75 * (gear === 0 ? speed01 * 6 : 0.35 + inGear * 0.65);
    const f = 45 + rpm * 190 * (boost ? 1.15 : 1) + throttle * 15;
    o1.frequency.setTargetAtTime(f, t, 0.05); o2.frequency.setTargetAtTime(f * 1.012, t, 0.05); rum.frequency.setTargetAtTime(f / 2, t, 0.05);
    lp.frequency.setTargetAtTime(500 + throttle * 1700 + (boost ? 900 : 0), t, 0.05);
    sg.gain.setTargetAtTime(Math.min(0.18, drift * 0.22), t, 0.05);
    if (lastThrottle > 0.6 && throttle < 0.2 && speed01 > 0.35) crackle();
    lastThrottle = throttle;
  }
  return { start, stop, set };
}

// Game day: a firework's boom (low noise thump, delayed and softened by distance) and the crowd's roar.
function noiseBuf(sec) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
export function boom(dist = 300) {
  if (muted) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime + Math.min(2.5, dist / 343), vol = Math.min(0.5, 60 / Math.max(60, dist)) * 0.6;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(1.6);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 - Math.min(700, dist);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    s.connect(f).connect(g).connect(bus('sfx')); s.start(t); s.stop(t + 1.6);
  } catch { /* no audio */ }
}
let roarNode = null;
export function roar(level) { // level 0..1, set every frame-ish; the crowd swells and fades
  if (muted && roarNode) level = 0;
  try {
    if (!ctx) { if (level <= 0) return; ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    if (!roarNode) {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf(4); s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.6;
      const g = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(bus('amb')); s.start(); roarNode = { g, f };
    }
    roarNode.g.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * 0.16, ctx.currentTime, 0.25);
    roarNode.f.frequency.setTargetAtTime(500 + level * 600, ctx.currentTime, 0.3);
  } catch { /* no audio */ }
}
