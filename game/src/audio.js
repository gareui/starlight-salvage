// Sound, synthesized live with WebAudio oscillators — no audio files, no network.
// The engine hum follows the thrust, and every game event has its own short voice.
// The context is created on the first user gesture; until then everything is a no-op.

export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when) {
    if (!ensure() || muted) return;
    try {
      const start = context.currentTime + (when ?? 0);
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    } catch {
      // Audio is decoration: a failure here never stops the game.
    }
  }

  function setEngine(on) {
    if (!ensure()) return;
    try {
      if (on && !muted) {
        if (engineOsc !== null) return;
        engineOsc = context.createOscillator();
        engineGain = context.createGain();
        engineOsc.type = 'sawtooth';
        engineOsc.frequency.value = 52;
        engineGain.gain.value = 0.05;
        engineOsc.connect(engineGain);
        engineGain.connect(master);
        engineOsc.start();
      } else if (engineOsc !== null) {
        const osc = engineOsc;
        const gain = engineGain;
        engineOsc = null;
        engineGain = null;
        gain.gain.linearRampToValueAtTime(0, context.currentTime + 0.08);
        osc.stop(context.currentTime + 0.1);
      }
    } catch {
      engineOsc = null;
      engineGain = null;
    }
  }

  return {
    /** Call on any user gesture so the context is allowed to start. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    setEngine,
    click() {
      tone(660, 0.07, 'sine', 0.18);
    },
    scanPing() {
      tone(880, 0.12, 'sine', 0.2);
      tone(1320, 0.18, 'sine', 0.16, 0.1);
    },
    scanDone() {
      tone(740, 0.1, 'triangle', 0.22);
      tone(1108, 0.16, 'triangle', 0.2, 0.09);
    },
    dockChime() {
      tone(523, 0.12, 'triangle', 0.22);
      tone(784, 0.2, 'triangle', 0.2, 0.1);
    },
    artifactFanfare() {
      [523, 659, 784, 1046].forEach((freq, index) => tone(freq, 0.22, 'triangle', 0.22, index * 0.09));
    },
    hitThud() {
      tone(110, 0.25, 'square', 0.22);
      tone(70, 0.3, 'sawtooth', 0.16, 0.02);
    },
    alarm() {
      tone(440, 0.14, 'square', 0.12);
    },
    winFanfare() {
      [523, 659, 784, 1046, 1318].forEach((freq, index) => tone(freq, 0.3, 'triangle', 0.22, index * 0.11));
    },
    loseTone() {
      [392, 330, 262, 196].forEach((freq, index) => tone(freq, 0.34, 'sine', 0.2, index * 0.16));
    },
    setMuted(next) {
      muted = next;
      if (master !== null) master.gain.value = muted ? 0 : 0.5;
      if (muted) setEngine(false);
    },
    isMuted() {
      return muted;
    },
  };
}
