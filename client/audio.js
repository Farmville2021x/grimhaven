// Tiny synthesized sounds. No audio files to download.
// The browser only allows sound after a click, which "Enter the town" provides.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function context() {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slide) {
    if (muted) return;
    const ac = context();
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() {
      try { context(); } catch { /* ignore */ }
    },
    toggle() {
      muted = !muted;
      return muted;
    },
    get muted() { return muted; },
    swing() { tone(180, 0.07, "triangle", 0.04, 90); },
    hit() { tone(240, 0.05, "square", 0.03, 140); },
    hurt() { tone(110, 0.14, "sawtooth", 0.05, 60); },
    magic() { tone(420, 0.18, "sine", 0.05, 180); },
    pickup() { tone(620, 0.07, "sine", 0.04, 880); },
    level() {
      tone(523, 0.12, "triangle", 0.05);
      setTimeout(() => tone(659, 0.12, "triangle", 0.05), 90);
      setTimeout(() => tone(784, 0.18, "triangle", 0.05), 180);
    },
    rare() {
      tone(392, 0.14, "triangle", 0.06);
      setTimeout(() => tone(523, 0.14, "triangle", 0.06), 120);
      setTimeout(() => tone(659, 0.16, "triangle", 0.06), 240);
      setTimeout(() => tone(880, 0.28, "sine", 0.05), 360);
    },
  };
}
