// How long a client keeps trying after the link drops.
// A free host can take about 20 seconds to wake. These waits add up to
// more than 30 seconds, then stop so the player can press Retry.
// This is reconnect after a drop, not a timer that keeps the host awake.

export const RECONNECT_DELAYS_MS = [400, 800, 1600, 2500, 3500, 4500, 5500, 6500, 7500];

export const WAKE_TITLE = "The server is waking up.";
export const WAKE_COPY = "Reconnecting… A cold start can take about 20 seconds. Stay on this page.";
export const RETRY_TITLE = "The server did not answer.";
export const RETRY_COPY = "Wait a moment, then press Retry. Your account is still signed in on this page.";
export const RETRY_LABEL = "Retry";

export function reconnectDelayMs(attempt) {
  const index = Math.max(0, attempt | 0);
  if (index >= RECONNECT_DELAYS_MS.length) return null;
  return RECONNECT_DELAYS_MS[index];
}

export function reconnectWindowMs() {
  return RECONNECT_DELAYS_MS.reduce((sum, delay) => sum + delay, 0);
}

export function canResumeCharacter({ welcomed, characterId, guest }) {
  return !!welcomed && !guest && characterId != null && characterId !== "";
}

export function resumeAuthPayload(session) {
  if (!session || typeof session !== "object") return null;
  if (session.type === "join") {
    return { type: "join", name: session.name || "Wanderer" };
  }
  const username = String(session.username || "").trim();
  const password = String(session.password || "");
  if (!username || password.length < 4) return null;
  // A finished register must sign in. Sending register again would fail
  // because the account name is already taken.
  return { type: "login", username, password };
}
