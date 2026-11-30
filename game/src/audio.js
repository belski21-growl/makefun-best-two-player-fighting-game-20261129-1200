// audio.js — procedural WebAudio sound effects. No audio files, no network.
// Every sound is synthesized: noise bursts for impacts, oscillators for
// thunder/ultimate stingers, a quiet ambient drone loop for the menu/fight.
(function () {
  'use strict';

  var ctx = null, master = null, muted = false, musicTimer = null, musicOn = false;

  function ensure() {
    if (ctx) return true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch (e) { return false; }
    return true;
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume();
  }
  window.addEventListener('keydown', unlock, { once: false });
  window.addEventListener('mousedown', unlock, { once: false });

  function noiseBuf(dur) {
    var b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    var d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function burstNoise(dur, filterFreq, gain, type) {
    if (!ensure() || muted) return;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf(dur);
    var f = ctx.createBiquadFilter();
    f.type = type || 'lowpass'; f.frequency.value = filterFreq;
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(); src.stop(ctx.currentTime + dur);
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!ensure() || muted) return;
    var o = ctx.createOscillator();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(ctx.currentTime + dur);
  }

  var SFX = {
    light: function () { burstNoise(0.08, 1800, 0.5); tone(220, 0.07, 'square', 0.18, 120); },
    heavy: function () { burstNoise(0.18, 900, 0.8); tone(110, 0.2, 'sine', 0.5, 45); addShakeNoise(); },
    block: function () { tone(520, 0.08, 'square', 0.15); burstNoise(0.06, 3200, 0.25, 'highpass'); },
    special: function () { tone(440, 0.25, 'sawtooth', 0.25, 880); burstNoise(0.22, 2400, 0.4, 'bandpass'); },
    thunder: function () { burstNoise(0.7, 400, 0.9); tone(70, 0.6, 'sine', 0.6, 30); },
    explosion: function () { burstNoise(0.9, 300, 1.0); tone(55, 0.8, 'sine', 0.7, 28); },
    ultimate: function () {
      tone(180, 0.5, 'sawtooth', 0.3, 720); tone(90, 0.6, 'square', 0.25, 360);
      setTimeout(function () { SFX.explosion(); }, 420);
    },
    countdown: function () { tone(660, 0.15, 'square', 0.25); },
    fight: function () { tone(880, 0.3, 'square', 0.3); tone(1320, 0.4, 'square', 0.2); },
    victory: function () {
      var notes = [523, 659, 784, 1046];
      notes.forEach(function (n, i) { setTimeout(function () { tone(n, 0.35, 'triangle', 0.3); }, i * 140); });
    },
    defeat: function () {
      var notes = [392, 330, 262, 196];
      notes.forEach(function (n, i) { setTimeout(function () { tone(n, 0.4, 'triangle', 0.25); }, i * 160); });
    },
    select: function () { tone(740, 0.08, 'square', 0.2); tone(988, 0.1, 'square', 0.2); },
    jump: function () { tone(300, 0.12, 'sine', 0.12, 520); },
    dash: function () { burstNoise(0.12, 2000, 0.3, 'bandpass'); }
  };

  function addShakeNoise() { /* impact felt through effects shake, not audio */ }

  // Minimal ambient music: slow drone + deep drum pulse, scheduled in a loop.
  function startMusic() {
    if (musicOn || !ensure()) return;
    musicOn = true;
    var step = 0;
    musicTimer = setInterval(function () {
      if (muted || !musicOn) return;
      step++;
      if (step % 2 === 0) tone(55, 1.6, 'sine', 0.10);
      if (step % 4 === 1) tone(110, 0.8, 'triangle', 0.06);
      if (step % 8 === 5) tone(165, 1.2, 'sine', 0.05);
      if (step % 4 === 3) burstNoise(0.15, 500, 0.12);
    }, 500);
  }
  function stopMusic() { musicOn = false; if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }

  function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; }

  window.MWAudio = {
    SFX: SFX, unlock: unlock, startMusic: startMusic, stopMusic: stopMusic,
    toggleMute: toggleMute, isMuted: function () { return muted; }
  };
})();
