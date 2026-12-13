// Saved screen: your list, with filter, "Mark listened" and "Remove" (with Undo).

import { getSaved, setStatus, removeArtist, restoreArtist, canPersist, exportSaved, importSaved } from "../storage.js";
import { esc, stateBlock } from "../ui.js";
import { attachArtistList, photoPlayHtml } from "../artistList.js";
import { getState, stop } from "../player.js";
import { spotifyUrl, youtubeUrl, SPOTIFY_ICON, YOUTUBE_ICON } from "../links.js";

let filter = "all";   // remembered while the app stays open

const FILTERS = [["all", "All"], ["to-listen", "To listen"], ["listened", "Listened"]];

export function renderSaved(root) {
  let undoItem = null;     // the artist you just removed, so Undo can bring it back
  let undoTimer = null;

  root.innerHTML = `
    <div class="screen">
      <h1 class="screen-title">Saved</h1>
      <div id="memory-note"></div>
      <div class="filters" role="group" aria-label="Filter saved artists" id="filters"></div>
      <div id="list"></div>
      <section class="backup" aria-labelledby="backup-title">
        <h2 class="section-title" id="backup-title">Backup</h2>
        <p class="note">Your list lives only in this browser. Save a copy to a file to keep it safe or move it to another phone.</p>
        <div class="backup-buttons">
          <button type="button" class="pill" data-action="export">Export list</button>
          <button type="button" class="pill" data-action="import">Import list</button>
        </div>
        <input type="file" id="import-file" accept="application/json,.json" hidden>
        <p class="note backup-message" id="backup-message" role="status"></p>
      </section>
    </div>
    <div id="toast"></div>`;

  const filtersBox = root.querySelector("#filters");
  const list = root.querySelector("#list");
  const toast = root.querySelector("#toast");
  const players = attachArtistList(list);   // the play buttons on the rows

  function draw() {
    const all = getSaved();
    const count = (key) => all.filter((e) => key === "all" || e.status === key).length;

    root.querySelector("#memory-note").innerHTML = canPersist() ? "" :
      `<p class="note">Your browser isn’t letting us keep a saved list, so it will be forgotten when you close this tab.</p>`;

    filtersBox.innerHTML = FILTERS.map(([key, label]) => `
      <button type="button" class="filter${filter === key ? " on" : ""}" data-filter="${key}" aria-pressed="${filter === key}">${label} ${count(key)}</button>`).join("");

    const shown = all.filter((e) => filter === "all" || e.status === filter);

    // If the artist who is playing is no longer on screen (removed, or filtered out), stop the music:
    // otherwise it would keep playing with nothing to pause it.
    const playing = getState();
    if (playing && playing.owner.startsWith("artist:") && !shown.some((e) => `artist:${e.id}` === playing.owner)) stop();

    if (shown.length === 0) {
      let block = { title: "Nothing saved yet", message: "Tap “Save for later” on an artist and they’ll wait for you here.", button: "Explore artists", action: "explore" };
      if (all.length) {
        block = filter === "listened"
          ? { title: "Nothing listened yet", message: "Mark an artist as listened and they’ll move here.", button: "Show all", action: "show-all" }
          : { title: "All caught up", message: "You’ve listened to everyone you saved.", button: "Show all", action: "show-all" };
      }
      list.innerHTML = stateBlock(block);
      players.setArtists([]);
      return;
    }

    list.innerHTML = shown.map((e) => {
      const done = e.status === "listened";
      const date = new Date(e.savedAt);
      const when = date.getTime() > 0 ? `Saved ${date.toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : "Saved";
      return `
        <div class="saved-row" data-artist="${e.id}" data-name="${esc(e.name)}">
          <div class="saved-top">
            ${photoPlayHtml(e.name, e.picture)}
            <a class="saved-link" href="#/artist/${e.id}">
              <span class="result-text">
                <span class="result-name">${esc(e.name)}</span>
                <span class="result-meta">${esc(when)}</span>
                <span class="result-now" role="status" hidden></span>
              </span>
            </a>
            <a class="ext-link small" href="${spotifyUrl(e.name)}" aria-label="Find ${esc(e.name)} on Spotify" title="Find on Spotify">${SPOTIFY_ICON}</a>
            <a class="ext-link small" href="${youtubeUrl(e.name)}" aria-label="Find ${esc(e.name)} DJ sets on YouTube" title="Find DJ sets on YouTube">${YOUTUBE_ICON}</a>
          </div>
          <div class="saved-actions">
            <button type="button" class="pill${done ? " on" : ""}" data-action="mark" data-id="${e.id}" aria-pressed="${done}">${done ? "✓ Listened" : "Mark listened"}</button>
            <button type="button" class="pill" data-action="remove" data-id="${e.id}" aria-label="Remove ${esc(e.name)}">Remove</button>
          </div>
        </div>`;
    }).join("");
    players.setArtists(shown.map((e) => ({ id: e.id, name: e.name })));
  }

  function hideToast() {
    clearTimeout(undoTimer);
    undoItem = null;
    toast.innerHTML = "";
  }

  function showToast(name) {
    clearTimeout(undoTimer);
    toast.innerHTML = `
      <div class="toast" role="status">
        <span>Removed ${esc(name)}</span>
        <button type="button" class="toast-btn" data-action="undo">Undo</button>
      </div>`;
    undoTimer = setTimeout(hideToast, 6000);
  }

  // ---- backup: export / import
  const message = root.querySelector("#backup-message");
  const fileInput = root.querySelector("#import-file");

  async function exportList() {
    const text = exportSaved();
    const name = `follow-the-sound-saved-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([text], name, { type: "application/json" });
    try {
      // On phones this opens the share sheet ("Save to Files", AirDrop, email...). Elsewhere, a normal download.
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Follow the Sound: saved artists" });
        message.textContent = "Backup ready.";
        return;
      }
    } catch (error) {
      if (error && error.name === "AbortError") return;      // you closed the share sheet: nothing to report
      // anything else: fall through to a normal download
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    message.textContent = `Saved ${getSaved().length} ${getSaved().length === 1 ? "artist" : "artists"} to a file.`;
  }

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = "";                                       // so choosing the same file again still works
    if (!file) return;
    let text = "";
    try { text = await file.text(); } catch { message.textContent = "Couldn’t read that file."; return; }
    const result = importSaved(text);
    if (result.error) { message.textContent = result.error; return; }
    message.textContent = result.added
      ? `Added ${result.added} ${result.added === 1 ? "artist" : "artists"}${result.skipped ? ` (${result.skipped} already here or unreadable)` : ""}.`
      : "Nothing new to add. Everything in that file is already on your list.";
    draw();
  });

  filtersBox.addEventListener("click", (event) => {
    const key = event.target.closest("[data-filter]")?.dataset.filter;
    if (!key) return;
    filter = key;
    draw();
    filtersBox.querySelector(`[data-filter="${key}"]`).focus();
  });

  root.firstElementChild.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;

    if (action === "export") exportList();
    if (action === "import") fileInput.click();
    if (action === "explore") location.hash = "#/";
    if (action === "show-all") { filter = "all"; draw(); }
    if (action === "mark") {
      const entry = getSaved().find((e) => String(e.id) === id);
      setStatus(id, entry && entry.status === "listened" ? "to-listen" : "listened");
      draw();
      list.querySelector(`[data-action="mark"][data-id="${id}"]`)?.focus();
    }
    if (action === "remove") {
      const removed = removeArtist(id);
      if (!removed) return;
      undoItem = removed;
      draw();
      showToast(removed.entry.name);
      toast.querySelector(".toast-btn").focus();
    }
  });

  toast.addEventListener("click", (event) => {
    if (!event.target.closest('[data-action="undo"]') || !undoItem) return;
    restoreArtist(undoItem.entry, undoItem.index);
    hideToast();
    draw();
  });

  draw();
  return () => { clearTimeout(undoTimer); players.detach(); stop(); };
}
