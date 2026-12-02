// Procedural sound: every effect is a small WebAudio oscillator or noise burst,
// so the game ships no sound files and loads nothing over the network.
// Audio starts on the first user gesture; M mutes, and the mute survives a reload.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  try { muted = window.localStorage.getItem('siaga-api.muted') === '1'; } catch { /* storage off */ }
  let lastShoot = 0;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted || !ensure()) return;
    const t = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, low) {
    if (muted || !ensure()) return;
    const t = context.currentTime;
    const len = Math.floor(context.sampleRate * dur);
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = context.createBufferSource();
    src.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low || 900;
    const gain = context.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
  }

  return {
    /** Call from any user gesture so the context is allowed to start. */
    unlock() { ensure(); },
    get isMuted() { return muted; },
    toggleMute() {
      muted = !muted;
      try { window.localStorage.setItem('siaga-api.muted', muted ? '1' : '0'); } catch { /* storage off */ }
      return muted;
    },
    /** The hose: a short water hiss, throttled like the shoot blip. */
    spray() {
      const now = performance.now();
      if (now - lastShoot < 120) return;
      lastShoot = now;
      noise(0.12, 0.1, 3000);
    },
    /** Throttled: at most one shoot blip per 70 ms, however fast the fire rate. */
    shoot() {
      const now = performance.now();
      if (now - lastShoot < 70) return;
      lastShoot = now;
      tone(880, 0.07, 'square', 0.08, 440);
    },
    hit() { tone(220, 0.09, 'triangle', 0.16, 110); },
    explode() { noise(0.28, 0.3, 700); tone(90, 0.25, 'sine', 0.22, 40); },
    graze() { tone(1320, 0.06, 'sine', 0.1, 1760); },
    pickup() { tone(660, 0.08, 'sine', 0.12, 990); tone(990, 0.1, 'sine', 0.1, 1320); },
    hurt() { tone(160, 0.3, 'sawtooth', 0.22, 55); noise(0.18, 0.2, 500); },
    dash() { noise(0.12, 0.12, 2400); },
    waveClear() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.14), i * 90)); },
    bossWarn() { tone(110, 0.4, 'sawtooth', 0.2, 55); tone(165, 0.4, 'sawtooth', 0.16, 82); },
    gameOver() { [392, 311, 233, 175].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.16), i * 160)); },
    upgrade() { [523, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'sine', 0.12), i * 60)); },
  };
}
