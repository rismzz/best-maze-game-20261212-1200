// Every sound is synthesised with WebAudio — no audio files. Short oscillator blips
// and filtered sweeps: soft steps, a key chime, a gate rumble, a dash whoosh, a shade
// sting and a win arpeggio. Mute persists in localStorage.

const MUTE_KEY = 'lantern-maze.muted';

function readMuted() {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = readMuted();
  let stepFlip = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  /** Unlock audio on the first user gesture; browsers block sound before one. */
  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, freq, when = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock,
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      try {
        window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // Storage can be off: mute then lasts this visit only.
      }
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    step() {
      stepFlip = !stepFlip;
      tone(stepFlip ? 190 : 160, 0.07, 'triangle', 0.10);
    },
    start() {
      tone(392, 0.12, 'triangle', 0.16);
      tone(587, 0.18, 'triangle', 0.16, 0.1);
    },
    bump() {
      tone(90, 0.09, 'sine', 0.12, 0, 60);
    },
    key() {
      tone(880, 0.12, 'sine', 0.18);
      tone(1318, 0.18, 'sine', 0.18, 0.09);
    },
    ember() {
      tone(660, 0.1, 'sine', 0.14);
      tone(990, 0.14, 'sine', 0.12, 0.07);
    },
    gate() {
      tone(70, 0.5, 'sawtooth', 0.16, 0, 160);
      noise(0.35, 0.10, 500);
      tone(220, 0.2, 'triangle', 0.12, 0.3);
    },
    dash() {
      noise(0.18, 0.14, 2400);
      tone(320, 0.16, 'sine', 0.08, 0, 640);
    },
    shade() {
      tone(320, 0.5, 'sawtooth', 0.18, 0, 70);
      tone(160, 0.5, 'square', 0.08, 0.05, 50);
    },
    levelClear() {
      tone(523, 0.14, 'triangle', 0.18);
      tone(659, 0.14, 'triangle', 0.18, 0.12);
      tone(784, 0.22, 'triangle', 0.18, 0.24);
    },
    win() {
      const notes = [523, 659, 784, 1047, 784, 1047, 1319];
      notes.forEach((n, i) => tone(n, 0.22, 'triangle', 0.18, i * 0.11));
      tone(262, 0.9, 'sine', 0.12, 0);
    },
  };
}
