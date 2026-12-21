// audio.js: the soundscape, all synthesized (no audio files).
//  - ambience that follows where you are: wind and birds on lawns and under trees, a crowd murmur near people,
//    traffic near roads, crickets after dark, rain when it rains, a soft room tone indoors
//  - footsteps that sound different on grass, paving and indoor floors
//  - the Memorial Chapel bells on the hour (every few minutes while the clock is held at golden hour)
//  - a soft generative music loop (lo-fi chords and a plucked melody), on by default, toggled in the 🔊 menu
// Starts on the first click or key (browsers keep audio locked until then).
import { ac, bus, setMuted } from './game/sound.js';

const $ = id => document.getElementById(id);
const CHAPEL = [163.5, 313.4];

export function createAudio({ player, game, day, ground, npcs, interiors, camera }) {
  const S = game.state; S.audio ||= { sfx: 1, music: 0.6, amb: 1, muted: matchMedia('(pointer: coarse)').matches };   // phones start muted: you're probably in a lecture
  let c = null, L = null, started = false;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function noise(sec = 2) { const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.6 + last * 3; } return b; }
  function loop(buf, filterType, freq, q = 0.7) {
    const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0; s.start(0, Math.random() * buf.duration);
    const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(bus('amb')); return { s, f, g };
  }
  function start() {
    if (started) return; started = true;
    try {
      c = ac(); c.resume?.(); applyVolumes();
      const nb = noise(4);
      L = {
        wind: loop(nb, 'lowpass', 380, 0.4),
        traffic: loop(nb, 'lowpass', 160, 0.8),
        crowd: loop(nb, 'bandpass', 520, 1.4),
        rain: loop(nb, 'highpass', 1800, 0.5),
        room: loop(nb, 'bandpass', 300, 0.8),
      };
      L.rainLP = c.createBiquadFilter(); L.rainLP.type = 'lowpass'; L.rainLP.frequency.value = 12000;
      L.rain.g.disconnect(); L.rain.g.connect(L.rainLP).connect(bus('amb'));
      // the crowd murmur wobbles (many voices): a slow random amplitude
      L.crowdLFO = c.createOscillator(); L.crowdLFO.frequency.value = 0.7; const lg = c.createGain(); lg.gain.value = 120; L.crowdLFO.connect(lg).connect(L.crowd.f.frequency); L.crowdLFO.start();
      music.start();
    } catch { started = false; }
  }
  addEventListener('pointerdown', start, { once: false, capture: true });
  addEventListener('keydown', start, { once: false, capture: true });

  // ------------------------------------------------------------------ one-shots
  function chirp(pan = 0, vol = 0.05) {   // a songbird: two or three quick downward-sweeping whistles
    const t0 = c.currentTime + rnd(0, 0.2), n = 1 + Math.floor(rnd(1, 4)), base = rnd(2600, 4200);
    const p = c.createStereoPanner(); p.pan.value = pan; p.connect(bus('amb'));
    for (let k = 0; k < n; k++) {
      const o = c.createOscillator(), g = c.createGain(), t = t0 + k * rnd(0.09, 0.16), d = rnd(0.05, 0.11);
      o.type = 'sine'; o.frequency.setValueAtTime(base * rnd(1, 1.15), t); o.frequency.exponentialRampToValueAtTime(base * rnd(0.6, 0.85), t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.03);
      o.connect(g).connect(p); o.start(t); o.stop(t + d + 0.05);
    }
  }
  function cricket(vol) {
    const t0 = c.currentTime, f = rnd(4200, 5200), o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); p.pan.value = rnd(-0.8, 0.8);
    o.type = 'sine'; o.frequency.value = f; g.gain.value = 0;
    for (let k = 0; k < 6; k++) { const t = t0 + k * 0.045; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.linearRampToValueAtTime(0, t + 0.03); }
    o.connect(g).connect(p).connect(bus('amb')); o.start(t0); o.stop(t0 + 0.32);
  }
  let footBuf = null;
  function step(kind, vol = 1) {   // kind: grass | pave | floor
    if (!started) return;
    footBuf ||= noise(0.25);
    const t = c.currentTime, s = c.createBufferSource(); s.buffer = footBuf;
    const f = c.createBiquadFilter(), g = c.createGain();
    if (kind === 'grass') { f.type = 'bandpass'; f.frequency.value = rnd(900, 1400); f.Q.value = 0.6; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18 * vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13); }
    else if (kind === 'pave') { f.type = 'bandpass'; f.frequency.value = rnd(1700, 2400); f.Q.value = 1.4; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3 * vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); }
    else { f.type = 'bandpass'; f.frequency.value = rnd(600, 900); f.Q.value = 2; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35 * vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); }
    s.connect(f).connect(g).connect(bus('sfx')); s.start(t, Math.random() * 0.15, 0.15);
  }
  function bell(dist, strike = 0, pitch = 1) {   // a church bell: inharmonic partials, long decay; quieter and duller with distance
    const t = c.currentTime + strike * 2.2 + Math.min(1.5, dist / 343), vol = Math.min(0.22, 40 / Math.max(40, dist)) * 0.9;
    const f0 = 196 * pitch, lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(900, 6000 - dist * 6); lp.connect(bus('sfx'));
    for (const [r, a, d] of [[0.5, 0.5, 5], [1, 1, 4], [1.19, 0.5, 3], [1.5, 0.45, 2.5], [2, 0.35, 2], [2.52, 0.2, 1.4], [3.01, 0.15, 1]]) {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f0 * r;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(lp); o.start(t); o.stop(t + d + 0.1);
    }
  }
  function chapelHour(h) {
    const d = Math.hypot(player.pos.x - CHAPEL[0], player.pos.z - CHAPEL[1]);
    if (d > 900) return;
    const n = ((Math.round(h) + 11) % 12) + 1;
    [1, 1.26, 1.12, 0.84].forEach((p, i) => setTimeout(() => bell(d, 0, p * 1.5), i * 650));   // a short tune first
    setTimeout(() => { for (let k = 0; k < Math.min(n, 12); k++) bell(d, k, 1); }, 3200);
    if (d < 250) game.toast(`🔔 The Memorial Chapel bells: ${n} o'clock`);
  }

  // ------------------------------------------------------------------ music: a soft lo-fi loop, scheduled ahead
  const music = (() => {
    const CH = [[0, 4, 7, 11, 14], [-3, 0, 4, 7, 11], [-7, -3, 0, 4, 9], [-5, -1, 2, 5, 9]];   // Imaj9, vi7, IVmaj9, V9 (in F)
    const ROOT = 174.61, BPM = 72, beat = 60 / BPM;
    let next = 0, bar = 0, timer = null, out = null;
    const hz = n => ROOT * Math.pow(2, n / 12);
    function pad(notes, t, dur) {
      for (const n of notes) for (const det of [-6, 6]) {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det;
        f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(900, t + dur * 0.5); f.frequency.linearRampToValueAtTime(500, t + dur);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.018, t + 1.2); g.gain.setValueAtTime(0.018, t + dur - 1.0); g.gain.linearRampToValueAtTime(0, t + dur + 0.4);
        o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + dur + 0.5);
      }
      const b = c.createOscillator(), bg = c.createGain(); b.type = 'sine'; b.frequency.value = hz(notes[0] - 12);   // the bass
      bg.gain.setValueAtTime(0, t); bg.gain.linearRampToValueAtTime(0.07, t + 0.05); bg.gain.exponentialRampToValueAtTime(0.02, t + dur); bg.gain.linearRampToValueAtTime(0, t + dur + 0.2);
      b.connect(bg).connect(out); b.start(t); b.stop(t + dur + 0.3);
    }
    function pluck(n, t, vol = 0.05) {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = hz(n + 12);
      f.type = 'lowpass'; f.frequency.value = 2400; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 1.2);
    }
    function hat(t, v) { const s = c.createBufferSource(); s.buffer = footBuf ||= noise(0.25); const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); s.connect(f).connect(g).connect(out); s.start(t, 0, 0.06); }
    function schedule() {
      while (next < c.currentTime + 2.5) {
        const ch = CH[bar % 4], dur = beat * 4;
        pad(ch, next, dur);
        const pattern = [0, 2, 3, 1, 4, 2, 3, 1];                 // a lazy arpeggio, swung, with gaps
        for (let k = 0; k < 8; k++) if (Math.random() < 0.72) pluck(ch[pattern[(k + bar) % 8] % ch.length], next + k * beat / 2 + (k % 2 ? beat * 0.08 : 0), 0.035 + Math.random() * 0.02);
        for (let k = 0; k < 8; k++) hat(next + k * beat / 2 + (k % 2 ? beat * 0.08 : 0), k % 2 ? 0.012 : 0.02);
        next += dur; bar++;
      }
    }
    return {
      start() { if (timer) return; out = c.createGain(); out.gain.value = 1; out.connect(bus('music')); next = c.currentTime + 0.3; schedule(); timer = setInterval(schedule, 500); },
      stop() { clearInterval(timer); timer = null; if (out) { out.gain.setTargetAtTime(0, c.currentTime, 0.4); out = null; } },
    };
  })();

  // ------------------------------------------------------------------ volumes and the 🔊 menu
  function applyVolumes() {
    if (!c) return; const A = S.audio;
    bus('sfx').gain.setTargetAtTime(A.sfx, c.currentTime, 0.1); bus('music').gain.setTargetAtTime(A.music * 0.6, c.currentTime, 0.3); bus('amb').gain.setTargetAtTime(A.amb, c.currentTime, 0.2);
    setMuted(A.muted);
  }
  function soundMenu() {
    game.open('soundmenu'); const A = S.audio;
    for (const k of ['music', 'amb', 'sfx']) { const r = $('vol-' + k); r.value = Math.round(A[k] * 100); r.oninput = () => { A[k] = r.value / 100; applyVolumes(); game.save(); }; }
    $('vol-mute').checked = !!A.muted; $('vol-mute').onchange = () => { A.muted = $('vol-mute').checked; applyVolumes(); game.save(); };
  }
  $('soundmenu')?.querySelector('.close')?.addEventListener('click', () => game.closeAll());

  // ------------------------------------------------------------------ per frame: the mix follows the place
  let birdT = 2, crickT = 0, lastPhase = 0, lastHour = null, heldBell = 240, lastStepAt = 0;
  const lerp = (g, v, tc = 0.6) => g.gain.setTargetAtTime(v, c.currentTime, tc);
  function update(dt) {
    if (!started || !L) return;
    const p = player.pos, st = player.state, inside = !!interiors.inside, night = day.clock.night ?? 0, raining = day.clock.weather === 'drizzle' || day.weather === 'drizzle';
    const flying = player.flying, high = Math.max(0, p.y - 30);
    // what's around: people within 30 m, a road within ~12 m, how green it is
    let people = 0; if (!inside) for (const q of npcs.people) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < 30) people += 1 - d / 30; }
    let road = 0; if (!inside) for (const [a, b] of [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10]]) if (ground.onRoad(p.x + a, p.z + b)) road += 0.2;
    const paved = ground.blocked(p.x, p.z);
    lerp(L.wind.g, inside ? 0 : 0.05 + (flying ? 0.22 + Math.min(0.2, high / 200) : 0) + (raining ? 0.04 : 0));
    L.wind.f.frequency.setTargetAtTime(flying ? 900 : 380, c.currentTime, 0.5);
    lerp(L.traffic.g, inside ? 0 : Math.min(0.12, road * 0.14) * (1 - night * 0.6));
    lerp(L.crowd.g, inside ? (interiors.inside.people?.length || 0) > 10 ? 0.1 : 0.04 : Math.min(0.13, people * 0.02));
    lerp(L.room.g, inside ? 0.05 : 0);
    lerp(L.rain.g, raining ? (inside ? 0.05 : 0.11) : 0, 1.2);
    L.rainLP.frequency.setTargetAtTime(inside ? 900 : 12000, c.currentTime, 0.3);
    // birds by day on lawns and under trees; crickets at night
    birdT -= dt; if (birdT < 0) { birdT = rnd(0.8, 3.5) * (paved ? 1.8 : 1); if (!inside && night < 0.5 && !raining && road < 0.4) chirp(rnd(-0.9, 0.9), 0.03 + Math.random() * 0.03); }
    crickT -= dt; if (crickT < 0) { crickT = rnd(0.15, 0.6); if (!inside && night > 0.55 && !raining) cricket(0.012 * night); }
    // footsteps on the stride (twice per cycle)
    if (!st.riding && !flying && !player.driving && st.ground && st.speed > 0.4 && !st.sit) {
      const ph = st.phase, crossed = (lastPhase < 0.5 && ph >= 0.5) || ph < lastPhase;
      if (crossed && performance.now() - lastStepAt > 160) { lastStepAt = performance.now(); step(inside ? 'floor' : paved ? 'pave' : 'grass', st.sprint ? 1.2 : 0.85); }
    }
    lastPhase = st.phase;
    // the chapel: on the hour when the clock runs, every four minutes when it's held at golden hour
    const h = day.clock.hour;
    if (day.clock.mode === 'running' && h != null) { const hr = Math.floor(h); if (lastHour !== null && hr !== lastHour) chapelHour(hr); lastHour = hr; }
    else { heldBell -= dt; if (heldBell < 0) { heldBell = 240; chapelHour(4); } }
  }
  return { update, start, step, bell, soundMenu, applyVolumes, apply: () => applyVolumes(), get started() { return started; } };
}
