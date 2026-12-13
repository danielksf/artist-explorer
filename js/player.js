// The one and only audio player. Because there is a single <audio> object for
// the whole app, two previews can never play at the same time:
// starting a new one simply replaces the old one.

const audio = new Audio();
audio.preload = "none";

let current = null;                // { id, url } of the track that is loaded, or null
let loading = false;               // true while we are waiting for sound to actually start
const listeners = new Set();

export function getState() {
  if (!current) return null;
  return {
    id: current.id,
    playing: !audio.paused,
    loading: loading && !audio.paused,   // asked to play, but no sound yet (or buffering)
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
// "waiting" = playback stalled for lack of data; "playing" = sound is really coming out.
audio.addEventListener("waiting", () => { if (current) { loading = true; announce(); } });
audio.addEventListener("playing", () => { loading = false; announce(); });
audio.addEventListener("ended", () => { current = null; loading = false; announce(); });
audio.addEventListener("error", () => { if (current) { current = null; loading = false; announce(); } });

// Play a track; pause it if it's already the one playing; resume it if paused.
// Rejects if the browser can't play the file (for example an expired link).
export async function toggle(id, url) {
  if (current && current.id === id && current.url === url) {
    if (audio.paused) await audio.play(); else audio.pause();
    return;
  }
  audio.src = url;
  current = { id, url };
  loading = true;
  announce();
  try {
    await audio.play();
  } catch (error) {
    current = null;
    loading = false;
    announce();
    throw error;
  }
}

export function stop() {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  current = null;
  loading = false;
  announce();
}
