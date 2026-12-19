// Looping background music. One track is fetched the first time it is needed.
// Ogg Vorbis when the browser can decode it, otherwise MP3.
// Screen, zone, and boss changes crossfade. Loops are sample-accurate.

import { assetUrl } from "./asset-url.js";

export const TRACKS = ["login", "town", "graveyard", "boss"];
export const CROSSFADE_SEC = 2;
export const BOSS_ENGAGE_IN = 640;
export const BOSS_ENGAGE_OUT = 880;
// Full-scale music stays near the short combat blips (those peak around 0.06).
export const MUSIC_BUS_MAX = 0.07;
export const MUSIC_VOLUME_DEFAULT = 0.5;
export const MUSIC_VOLUME_KEY = "grimhaven-music-volume";

const TRACK_SET = new Set(TRACKS);
const CURVE_STEPS_LONG = 8;

export function clamp01(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.min(1, Math.max(0, x));
}

export function readMusicVolume(storage) {
  try {
    const raw = storage?.getItem(MUSIC_VOLUME_KEY);
    if (raw == null || raw === "") return MUSIC_VOLUME_DEFAULT;
    const n = Number(raw);
    if (!Number.isFinite(n)) return MUSIC_VOLUME_DEFAULT;
    return clamp01(n);
  } catch {
    return MUSIC_VOLUME_DEFAULT;
  }
}

export function writeMusicVolume(storage, value) {
  try {
    storage?.setItem(MUSIC_VOLUME_KEY, String(clamp01(value)));
  } catch {
    /* private browsing can refuse storage */
  }
}

export function musicBusGain(volume, muted) {
  if (muted) return 0;
  return clamp01(volume) * MUSIC_BUS_MAX;
}

export function preferredMusicExt(canPlay) {
  if (typeof canPlay !== "function") return "mp3";
  let ogg = "";
  try {
    ogg = String(canPlay('audio/ogg; codecs="vorbis"') || "");
  } catch {
    ogg = "";
  }
  if (ogg === "probably" || ogg === "maybe") return "ogg";
  return "mp3";
}

export function musicUrl(id, ext) {
  return assetUrl(`/assets/music/${id}.${ext}`);
}

// Equal-power curve: the outgoing cos and incoming sin keep loudness steady.
export function envelopeValue(from, to, t, mode) {
  const u = Math.min(1, Math.max(0, Number(t) || 0));
  if (u <= 0) return from;
  if (u >= 1) return to;
  if (mode === "out") return to + (from - to) * Math.cos((u * Math.PI) / 2);
  return from + (to - from) * Math.sin((u * Math.PI) / 2);
}

export function scheduleRamp(param, to, duration, now, mode, from) {
  const start = Number.isFinite(from) ? from : (Number.isFinite(param.value) ? param.value : 0);
  const dur = Math.max(0.02, Number(duration) || 0);
  const steps = dur >= 0.4 ? CURVE_STEPS_LONG : 2;
  param.cancelScheduledValues(now);
  param.setValueAtTime(start, now);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    param.linearRampToValueAtTime(envelopeValue(start, to, t, mode), now + dur * t);
  }
  return { from: start, to, startTime: now, dur, mode };
}

export function rampLevel(fade, now) {
  if (!fade) return 0;
  const t = fade.dur > 0 ? (now - fade.startTime) / fade.dur : 1;
  return envelopeValue(fade.from, fade.to, t, fade.mode);
}

function bossDistance(boss, x, y) {
  return Math.hypot((Number(boss?.x) || 0) - x, (Number(boss?.y) || 0) - y);
}

function bossHot(boss, focusId) {
  if (!boss || boss.dead) return false;
  if (Number(boss.hp) <= 0) return false;
  if (!(boss.boss || boss.miniBoss)) return false;
  if (boss.aggro) return true;
  if (Number(boss.windup) > 0.05) return true;
  return !!(focusId && boss.id === focusId);
}

// True while a boss is actually fighting the player, with a little slack so the
// music does not flip back and forth on the edge of the fight.
export function bossFightLatched(bosses, x, y, focusId, latched) {
  let closest = Infinity;
  let hot = false;
  for (const boss of bosses || []) {
    if (!bossHot(boss, focusId)) continue;
    hot = true;
    const d = bossDistance(boss, x, y);
    if (d < closest) closest = d;
  }
  if (!hot) return false;
  return closest <= (latched ? BOSS_ENGAGE_OUT : BOSS_ENGAGE_IN);
}

export function resolveMusicTrack(input, memory = { boss: false }) {
  const menu = !!(input?.menu || !input?.welcomed);
  const zoneKind = input?.zoneKind || "";
  const zoneId = input?.zoneId || "";
  const town = zoneKind === "town" || zoneId === "grimhaven";
  memory.boss = bossFightLatched(input?.bosses, Number(input?.x) || 0, Number(input?.y) || 0, input?.focusId || null, !!memory.boss);
  if (menu) return "login";
  if (!town && memory.boss) return "boss";
  if (town) return "town";
  return "graveyard";
}

function detectExt() {
  try {
    if (typeof document === "undefined") return "mp3";
    const el = document.createElement("audio");
    return preferredMusicExt((type) => el.canPlayType(type));
  } catch {
    return "mp3";
  }
}

export function createMusic({ fetchImpl, urlFor } = {}) {
  const fetchFn = fetchImpl || ((url) => fetch(url));
  const urlFn = urlFor || musicUrl;
  let ctx = null;
  let bus = null;
  let busLevel = 0;
  let busFade = null;
  let wanted = null;
  let active = null;
  let loading = null;
  let blocked = null;
  const retiring = new Set();
  const decoded = new Map();
  const ext = detectExt();

  function prefetch(id, which) {
    const key = `${id}.${which}`;
    if (decoded.has(key)) return decoded.get(key);
    const pending = (async () => {
      const res = await fetchFn(urlFn(id, which));
      if (!res?.ok) throw new Error("music");
      const bytes = await res.arrayBuffer();
      if (!ctx) return { bytes, buffer: null };
      const buffer = await ctx.decodeAudioData(bytes.slice(0));
      return { bytes: null, buffer };
    })();
    pending.catch(() => {
      if (decoded.get(key) === pending) decoded.delete(key);
    });
    decoded.set(key, pending);
    return pending;
  }

  async function load(id) {
    const order = ext === "ogg" ? ["ogg", "mp3"] : ["mp3"];
    let last = null;
    for (const which of order) {
      try {
        const got = await prefetch(id, which);
        if (got.buffer) return got.buffer;
        if (!ctx || !got.bytes) throw new Error("music");
        const buffer = await ctx.decodeAudioData(got.bytes.slice(0));
        decoded.set(`${id}.${which}`, Promise.resolve({ bytes: null, buffer }));
        return buffer;
      } catch (err) {
        last = err;
      }
    }
    throw last || new Error("music");
  }

  function applyRamp(param, to, duration, mode, from) {
    const now = ctx.currentTime;
    try {
      return scheduleRamp(param, to, duration, now, mode, from);
    } catch {
      try {
        param.cancelScheduledValues(now);
        param.setValueAtTime(to, now);
      } catch {
        /* a closed context has nothing to play */
      }
      return { from: to, to, startTime: now, dur: 0, mode };
    }
  }

  function retire(voice) {
    if (!voice || voice.leaving) return;
    voice.leaving = true;
    retiring.add(voice);
    if (active === voice) active = null;
    const from = rampLevel(voice.fade, ctx.currentTime);
    voice.fade = applyRamp(voice.gain.gain, 0, CROSSFADE_SEC, "out", from);
    clearTimeout(voice.timer);
    voice.timer = setTimeout(() => finish(voice), CROSSFADE_SEC * 1000 + 80);
    if (typeof voice.timer.unref === "function") voice.timer.unref();
  }

  function finish(voice) {
    if (!voice.leaving) return;
    retiring.delete(voice);
    try { voice.source.stop(); } catch { /* already stopped */ }
    try { voice.source.disconnect(); } catch { /* already disconnected */ }
    try { voice.gain.disconnect(); } catch { /* already disconnected */ }
  }

  function reclaim(voice) {
    clearTimeout(voice.timer);
    voice.leaving = false;
    retiring.delete(voice);
    const from = rampLevel(voice.fade, ctx.currentTime);
    voice.fade = applyRamp(voice.gain.gain, 1, CROSSFADE_SEC, "in", from);
    active = voice;
  }

  function begin(id, buffer) {
    const prev = active && !active.leaving ? active : null;
    const again = [...retiring].find((voice) => voice.id === id);
    if (again) {
      reclaim(again);
    } else {
      const gain = ctx.createGain();
      try { gain.gain.value = 0; } catch { /* ignore */ }
      gain.connect(bus);
      const fade = applyRamp(gain.gain, 1, CROSSFADE_SEC, "in", 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      try { source.start(ctx.currentTime); } catch { /* context is not running */ }
      active = { id, source, gain, fade, leaving: false, timer: 0 };
    }
    if (prev && prev !== active) retire(prev);
  }

  async function follow() {
    if (!ctx || ctx.state !== "running" || !wanted) return;
    if (loading) return;
    if (active && active.id === wanted && !active.leaving) return;
    const id = wanted;
    loading = id;
    try {
      const buffer = await load(id);
      if (!ctx || ctx.state !== "running" || wanted !== id) return;
      if (active && active.id === id && !active.leaving) return;
      begin(id, buffer);
      if (blocked === id) blocked = null;
    } catch {
      // One failure is enough. The next screen can try again.
      if (wanted === id) blocked = id;
    } finally {
      const again = loading === id && wanted && wanted !== id;
      if (loading === id) loading = null;
      if (again) void follow();
    }
  }

  return {
    attach(context) {
      if (ctx || !context) return;
      ctx = context;
      bus = ctx.createGain();
      bus.connect(ctx.destination);
      try {
        bus.gain.value = busLevel;
        bus.gain.setValueAtTime(busLevel, ctx.currentTime);
      } catch { /* ignore */ }
      for (const id of TRACKS) {
        for (const which of ["ogg", "mp3"]) {
          const key = `${id}.${which}`;
          const pending = decoded.get(key);
          if (!pending) continue;
          const next = pending.then(async (got) => {
            if (got.buffer || !got.bytes) return got;
            const buffer = await ctx.decodeAudioData(got.bytes.slice(0));
            return { bytes: null, buffer };
          });
          next.catch(() => {
            if (decoded.get(key) === next) decoded.delete(key);
          });
          decoded.set(key, next);
        }
      }
    },
    cue(id) {
      if (!TRACK_SET.has(id)) return;
      if (blocked && blocked !== id) blocked = null;
      if (blocked === id) return;
      const changed = id !== wanted;
      wanted = id;
      prefetch(id, ext);
      if (!changed && active && active.id === id && !active.leaving) return;
      if (!ctx || ctx.state !== "running") return;
      void follow();
    },
    kick() {
      void follow();
    },
    setBus(target, seconds = 0.08) {
      const next = Number.isFinite(target) ? Math.max(0, target) : 0;
      if (!bus || !ctx) {
        busLevel = next;
        busFade = null;
        return;
      }
      const from = busFade ? rampLevel(busFade, ctx.currentTime) : busLevel;
      busLevel = next;
      if (Math.abs(from - next) < 0.0004) {
        if (busFade) {
          try {
            bus.gain.cancelScheduledValues(ctx.currentTime);
            bus.gain.setValueAtTime(next, ctx.currentTime);
          } catch { /* ignore */ }
        }
        busFade = null;
        return;
      }
      busFade = applyRamp(bus.gain, next, seconds, next > from ? "in" : "out", from);
    },
    playing() {
      return {
        wanted,
        active: active && !active.leaving ? active.id : null,
        fading: [...retiring].map((voice) => voice.id),
      };
    },
  };
}
