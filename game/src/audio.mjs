// audio.mjs — procedural WebAudio sound effects. No audio files, no network.
// Every sound is synthesized: noise bursts for impacts, oscillators for
// thunder / ultimate stingers, a quiet ambient drone loop for menu and fight.
let actx = null, master = null, muted = false, musicTimer = null, musicOn = false;

function ensure() {
  if (actx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    actx = new AC();
    master = actx.createGain();
    master.gain.value = 0.5;
    master.connect(actx.destination);
  } catch (e) { return false; }
  return true;
}

export function unlockAudio() {
  // m7: resume() rejects when the context is not allowed to start —
  // swallow it instead of surfacing an unhandled rejection.
  if (ensure() && actx.state === 'suspended') {
    const p = actx.resume();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }
}
window.addEventListener('keydown', unlockAudio);
window.addEventListener('mousedown', unlockAudio);

function noiseBuf(dur) {
  const b = actx.createBuffer(1, Math.floor(actx.sampleRate * dur), actx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function burstNoise(dur, filterFreq, gain, type) {
  if (!ensure() || muted) return;
  const src = actx.createBufferSource();
  src.buffer = noiseBuf(dur);
  const f = actx.createBiquadFilter();
  f.type = type || 'lowpass'; f.frequency.value = filterFreq;
  const g = actx.createGain();
  g.gain.setValueAtTime(gain, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(); src.stop(actx.currentTime + dur);
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ensure() || muted) return;
  const o = actx.createOscillator();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, actx.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, actx.currentTime + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(gain, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g); g.connect(master);
  o.start(); o.stop(actx.currentTime + dur);
}

export const SFX = {
  light() { burstNoise(0.08, 1800, 0.5); tone(220, 0.07, 'square', 0.18, 120); },
  heavy() { burstNoise(0.18, 900, 0.8); tone(110, 0.2, 'sine', 0.5, 45); },
  block() { tone(520, 0.08, 'square', 0.15); burstNoise(0.06, 3200, 0.25, 'highpass'); },
  special() { tone(440, 0.25, 'sawtooth', 0.25, 880); burstNoise(0.22, 2400, 0.4, 'bandpass'); },
  thunder() { burstNoise(0.7, 400, 0.9); tone(70, 0.6, 'sine', 0.6, 30); },
  explosion() { burstNoise(0.9, 300, 1.0); tone(55, 0.8, 'sine', 0.7, 28); },
  ultimate() {
    tone(180, 0.5, 'sawtooth', 0.3, 720); tone(90, 0.6, 'square', 0.25, 360);
    setTimeout(() => SFX.explosion(), 420);
  },
  countdown() { tone(660, 0.15, 'square', 0.25); },
  fight() { tone(880, 0.3, 'square', 0.3); tone(1320, 0.4, 'square', 0.2); },
  victory() {
    [523, 659, 784, 1046].forEach((n, i) => setTimeout(() => tone(n, 0.35, 'triangle', 0.3), i * 140));
  },
  defeat() {
    [392, 330, 262, 196].forEach((n, i) => setTimeout(() => tone(n, 0.4, 'triangle', 0.25), i * 160));
  },
  select() { tone(740, 0.08, 'square', 0.2); tone(988, 0.1, 'square', 0.2); },
  jump() { tone(300, 0.12, 'sine', 0.12, 520); },
  dash() { burstNoise(0.12, 2000, 0.3, 'bandpass'); },
};

// Minimal ambient music: slow drone + deep drum pulse, scheduled in a loop.
export function startMusic() {
  if (musicOn || !ensure()) return;
  musicOn = true;
  let step = 0;
  musicTimer = setInterval(() => {
    if (muted || !musicOn) return;
    step++;
    if (step % 2 === 0) tone(55, 1.6, 'sine', 0.10);
    if (step % 4 === 1) tone(110, 0.8, 'triangle', 0.06);
    if (step % 8 === 5) tone(165, 1.2, 'sine', 0.05);
    if (step % 4 === 3) burstNoise(0.15, 500, 0.12);
  }, 500);
}
export function stopMusic() {
  musicOn = false;
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }
