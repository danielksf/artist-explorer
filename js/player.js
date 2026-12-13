// The one and only audio player. Because there is a single <audio> object for
// the whole app, two previews can never play at the same time:
// starting a new one simply replaces the old one.

const audio = new Audio();
audio.preload = "none";

let current = null;                // { id, url } of the track that is loaded, or null
const listeners = new Set();

export function getState() {
  if (!current) return null;
  return {
    id: current.id,
    playing: !audio.paused,
    position: audio.currentTime,
    duration: Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30,
  };
}

// Screens subscribe to hear about changes (to move the progress bar, swap icons...).
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const announce = () => listeners.forEach((fn) => fn(getState()));

audio.addEventListener("timeupdate", announce);
audio.addEventListener("play", announce);
audio.addEventListener("pause", announce);
audio.addEventListener("ended", () => { current = null; announce(); });
audio.addEventListener("error", () => { if (current) { current = null; announce(); } });

// Play a track; pause it if it's already the one playing; resume it if paused.
// Rejects if the browser can't play the file (for example an expired link).
export async function toggle(id, url) {
  if (current && current.id === id && current.url === url) {
    if (audio.paused) await audio.play(); else audio.pause();
    return;
  }
  audio.src = url;
  current = { id, url };
  announce();
  try {
    await audio.play();
  } catch (error) {
    current = null;
    announce();
    throw error;
  }
}

export function stop() {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  current = null;
  announce();
}
