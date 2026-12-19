// Short synthesized hits, plus the looping score in music.js.
// The browser only plays after a click or a key. The first gesture fades the music in.

import { createMusic, musicBusGain, readMusicVolume, writeMusicVolume, clamp01 } from "./music.js";

const MUTE_FADE_SEC = 0.12;
const VOLUME_FADE_SEC = 0.08;

export function createAudio() {
  let ctx = null;
  let muted = false;
  let musicVolume = readMusicVolume(globalThis.localStorage);
  let sfxBus = null;
  let sfxLevel = 1;
  let sfxFade = null;
  const music = createMusic();

  function ramp(param, to, duration, mode, from) {
    if (!ctx || !param) return null;
    const now = ctx.currentTime;
    const start = Number.isFinite(from) ? from : 0;
    const dur = Math.max(0.02, duration);
    try {
      param.cancelScheduledValues(now);
      param.setValueAtTime(start, now);
      param.linearRampToValueAtTime(to, now + dur);
      return { from: start, to, startTime: now, dur, mode };
    } catch {
      return null;
    }
  }

  function applySfx(seconds) {
    if (!sfxBus) {
      sfxLevel = muted ? 0 : 1;
      return;
    }
    const next = muted ? 0 : 1;
    const from = sfxFade && ctx ? levelOf(sfxFade) : sfxLevel;
    sfxLevel = next;
    if (Math.abs(from - next) < 0.0004) {
      sfxFade = null;
      return;
    }
    sfxFade = ramp(sfxBus.gain, next, seconds, next > from ? "in" : "out", from);
  }

  function levelOf(fade) {
    if (!fade || !ctx) return fade?.to || 0;
    const t = fade.dur > 0 ? (ctx.currentTime - fade.startTime) / fade.dur : 1;
    const u = Math.min(1, Math.max(0, t));
    return fade.from + (fade.to - fade.from) * u;
  }

  function applyMusic(seconds) {
    music.setBus(musicBusGain(musicVolume, muted), seconds);
  }

  function context() {
    if (!ctx) {
      applyMusic(0);
      sfxLevel = muted ? 0 : 1;
      ctx = new AudioContext();
      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxLevel;
      sfxBus.connect(ctx.destination);
      music.attach(ctx);
    }
    if (ctx.state === "suspended") {
      ctx.resume().then(() => music.kick()).catch(() => {});
    } else {
      music.kick();
    }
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
    amp.connect(sfxBus || ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function unlock() {
    try {
      const ac = context();
      if (ac.state === "suspended") {
        return Promise.resolve(ac.resume()).then(() => {
          music.kick();
        }).catch(() => {});
      }
      music.kick();
    } catch {
      /* autoplay can reject the first attempt */
    }
    return Promise.resolve();
  }

  function armUnlock() {
    if (typeof window === "undefined") return;
    const opts = { capture: true, passive: true };
    const go = () => {
      unlock();
      if (ctx && ctx.state === "running") {
        window.removeEventListener("pointerdown", go, opts);
        window.removeEventListener("keydown", go, opts);
        window.removeEventListener("touchstart", go, opts);
      }
    };
    window.addEventListener("pointerdown", go, opts);
    window.addEventListener("keydown", go, opts);
    window.addEventListener("touchstart", go, opts);
  }
  armUnlock();

  return {
    unlock,
    cue(id) {
      music.cue(id);
    },
    toggle() {
      muted = !muted;
      applySfx(MUTE_FADE_SEC);
      applyMusic(MUTE_FADE_SEC);
      return muted;
    },
    get muted() { return muted; },
    get musicVolume() { return musicVolume; },
    setMusicVolume(value) {
      musicVolume = clamp01(value);
      writeMusicVolume(globalThis.localStorage, musicVolume);
      applyMusic(VOLUME_FADE_SEC);
    },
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
