// The artist rows on Explore (suggestions and search results), plus the play and save buttons
// that are also used on the "Similar artists" cards.
//
// Each row has: a number, the photo (tap it to hear a preview), the name (tap it to open the
// artist) and a bookmark button (tap it to save for later).

import { getStatusMap, isSaved, saveArtist, removeArtist } from "./storage.js";
import { getTopTracks, getArtist } from "./api.js";
import { toggle, subscribe, getState } from "./player.js";
import { esc, formatFans, statusTag } from "./ui.js";

const PLAY = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>`;
const PAUSE = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>`;
const bookmark = (filled) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>`;

// ------------------------------------------------------------------ saving

// A photo that is also the play button (used on the Saved screen).
export const photoPlayHtml = (name, picture) => `
  <button type="button" class="thumb" data-act="play" aria-label="Play a preview of ${esc(name)}">
    <img src="${esc(picture)}" alt="" width="64" height="64" loading="lazy">
    <span class="thumb-glyph">${PLAY}</span>
  </button>`;

// The play button that sits on a photo (on the similar-artist cards).
export const cardPlayHtml = (name) =>
  `<button type="button" class="card-play" data-act="play" aria-label="Play a preview of ${esc(name)}"><span class="thumb-glyph">${PLAY}</span></button>`;

export function saveButtonHtml(artist, saved, className) {
  return `<button type="button" class="${className}${saved ? " on" : ""}" data-act="save" aria-pressed="${saved}" aria-label="${saved ? "Remove" : "Save"} ${esc(artist.name)} ${saved ? "from saved" : "for later"}">${bookmark(saved)}</button>`;
}

// Save the artist, or remove them if already saved. Returns true if now saved.
export function toggleSaved(artist) {
  if (isSaved(artist.id)) { removeArtist(artist.id); return false; }
  saveArtist({ id: artist.id, name: artist.name, picture: artist.picture_medium });
  return true;
}

// Handle a tap on a save button: toggle, then refresh the button and the little tag.
export function handleSaveClick(button, artist) {
  const saved = toggleSaved(artist);
  button.classList.toggle("on", saved);
  button.setAttribute("aria-pressed", String(saved));
  button.setAttribute("aria-label", `${saved ? "Remove" : "Save"} ${artist.name} ${saved ? "from saved" : "for later"}`);
  button.innerHTML = bookmark(saved);
  const slot = button.closest("[data-artist]")?.querySelector(".tag-slot");
  if (slot) slot.innerHTML = statusTag(getStatusMap().get(artist.id));
}

// ------------------------------------------------------------------ rows

export function artistRowHtml(artist, index, savedMap) {
  const status = savedMap.get(artist.id);
  const name = esc(artist.name);
  return `
    <div class="result-row" data-artist="${artist.id}" data-name="${name}">
      <span class="result-n" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
      <button type="button" class="thumb" data-act="play" aria-label="Play a preview of ${name}">
        <img src="${esc(artist.picture_medium)}" alt="" width="64" height="64" loading="lazy">
        <span class="thumb-glyph">${PLAY}</span>
      </button>
      <a class="result" href="#/artist/${artist.id}">
        <span class="result-text">
          <span class="result-name">${name}</span>
          <span class="result-meta"><span>${formatFans(artist.nb_fan)} fans</span><span class="tag-slot">${statusTag(status)}</span></span>
          <span class="result-now" role="status" hidden></span>
        </span>
      </a>
      ${saveButtonHtml(artist, Boolean(status), "save-mini")}
    </div>`;
}

// Make the rows inside `container` work. Call setArtists(list) every time the rows are
// redrawn, and detach() when leaving the screen.
export function attachArtistList(container) {
  let byId = new Map();
  let latestTap = 0;                 // so only the most recent play tap wins
  const loaded = new Map();          // artist id -> the track we started for them
  const timers = new Set();

  // Show each row as playing / paused / loading, based on what the player is doing.
  function paint(state) {
    container.querySelectorAll(".result-row, .similar-card, .saved-row").forEach((row) => {
      const mine = Boolean(state) && state.owner === `artist:${row.dataset.artist}`;
      const playing = mine && state.playing;
      const waiting = row.classList.contains("fetching") || (mine && state.loading);
      row.classList.toggle("active", mine);
      row.classList.toggle("playing", playing);
      row.classList.toggle("loading", waiting);
      row.querySelector(".thumb-glyph").innerHTML = playing ? PAUSE : PLAY;
      row.querySelector("[data-act=play]").setAttribute("aria-label", `${playing ? "Pause preview of" : "Play a preview of"} ${row.dataset.name}`);
      const line = row.querySelector(".result-now");
      const text = mine ? `♪ ${state.label}${waiting ? " · loading…" : ""}` : (row.dataset.note || "");
      line.textContent = text;
      line.hidden = !text;
    });
  }

  function note(row, message) {
    row.dataset.note = message;
    paint(getState());
    const timer = setTimeout(() => { timers.delete(timer); delete row.dataset.note; paint(getState()); }, 3500);
    timers.add(timer);
  }

  async function play(artist, row) {
    const key = `artist:${artist.id}`;
    const state = getState();
    const mine = loaded.get(artist.id);
    if (state && state.owner === key && mine) {           // already loaded: pause / resume
      try { await toggle(mine.id, mine.url, key, mine.label); } catch { /* shown by paint */ }
      return;
    }
    const tap = ++latestTap;
    row.classList.add("fetching");
    paint(getState());
    try {
      // The Saved list only remembers a name and picture; the song lookup also wants the fan count.
      if (artist.nb_fan === undefined) artist = await getArtist(artist.id);
      // The artist's most popular song that has a preview.
      const track = (await getTopTracks(artist)).find((t) => t.preview);
      if (tap !== latestTap) return;                      // you tapped another row meanwhile
      if (!track) { note(row, "No preview available"); return; }
      const label = track.title_short || track.title;
      loaded.set(artist.id, { id: track.id, url: track.preview, label });
      await toggle(track.id, track.preview, key, label);
    } catch {
      if (tap === latestTap) note(row, "Couldn’t play this preview");
    } finally {
      row.classList.remove("fetching");
      paint(getState());
    }
  }

  container.addEventListener("click", (event) => {
    const button = event.target.closest("[data-act]");
    const row = button?.closest(".result-row, .similar-card, .saved-row");
    const artist = row && byId.get(row.dataset.artist);
    if (!artist) return;
    if (button.dataset.act === "play") play(artist, row);
    if (button.dataset.act === "save") handleSaveClick(button, artist);
  });

  const unsubscribe = subscribe(paint);

  return {
    setArtists(list) {
      byId = new Map(list.map((a) => [String(a.id), a]));
      paint(getState());
    },
    detach() {
      unsubscribe();
      timers.forEach(clearTimeout);
    },
  };
}
