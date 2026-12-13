// Explore screen. It has two modes, decided by the address:
//   #/            -> home: a few suggested artists (and a shuffle button)
//   #/?q=sharam   -> search results for "sharam"
// Because a search lives in the address, the browser's Back button goes from results back
// to home, and reloading a results page shows the same results.

import { searchArtists, getArtist } from "../api.js";
import { FEATURED_POOL, FEATURED_COUNT } from "../featured.js";
import { esc, skeletonRows, stateBlock } from "../ui.js";
import { artistRowHtml, attachArtistList } from "../artistList.js";
import { getStatusMap } from "../storage.js";
import { stop } from "../player.js";

const DICE = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF5A2A" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="#FF5A2A" stroke="none"/><circle cx="15.5" cy="8.5" r="1.2" fill="#FF5A2A" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="#FF5A2A" stroke="none"/><circle cx="8.5" cy="15.5" r="1.2" fill="#FF5A2A" stroke="none"/><circle cx="15.5" cy="15.5" r="1.2" fill="#FF5A2A" stroke="none"/></svg>`;

// ---- Remembered while the app stays open (reloading the page starts fresh) ----

// Search answers, so coming Back from an artist page shows results instantly.
const searchCache = new Map();          // "sharam" -> [artists]

// The suggestions on the home screen. Picked once when the app opens, so going away and
// coming back shows the same artists; only the shuffle button (or a reload) changes them.
const home = { ids: null, status: "idle", items: [], loadId: 0 };

function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Pick new suggestions, avoiding the ones currently shown when the pool is big enough.
function pickSuggestions(avoid = []) {
  const fresh = FEATURED_POOL.filter((id) => !avoid.includes(id));
  return shuffled(fresh.length >= FEATURED_COUNT ? fresh : FEATURED_POOL).slice(0, FEATURED_COUNT);
}

export function renderSearch(root, { q = "" }) {
  let active = true;      // becomes false when the user leaves this screen
  let requestId = 0;      // lets us ignore answers to out-of-date searches
  const query = q.trim();

  root.innerHTML = `
    <div class="screen">
      <div class="header">
        <div class="eyebrow">Find your next favorite artist</div>
        <h1 class="screen-title">Follow<br>the sound</h1>
      </div>
      <form class="search-form" role="search">
        <label class="field">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FF5A2A" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
          <input type="search" name="q" aria-label="Search an artist" placeholder="Search an artist" autocomplete="off" value="${esc(query)}">
        </label>
        <button type="submit" class="btn">Search</button>
      </form>
      <div id="results"></div>
    </div>`;

  const form = root.querySelector("form");
  const input = root.querySelector("input");
  const box = root.querySelector("#results");
  const list = attachArtistList(box);      // makes the play and save buttons in the rows work

  // ------------------------------------------------------------ search results

  function drawResults(results) {
    if (results.length === 0) {
      box.innerHTML = stateBlock({
        title: "Nothing on the line-up",
        message: `No artist matches “${query}”. Check the spelling or try a shorter name.`,
        button: "Clear search",
        action: "home",
      });
      return;
    }
    const n = results.length;
    const saved = getStatusMap();
    box.innerHTML = `
      <div class="results-head">
        <span class="results-label" role="status">${n} ${n === 1 ? "artist" : "artists"} for “${esc(query)}”</span>
        <button type="button" class="chip" data-action="home">Clear</button>
      </div>
      ${results.map((a, i) => artistRowHtml(a, i, saved)).join("")}`;
    list.setArtists(results);
  }

  async function runSearch() {
    if (searchCache.has(query)) { drawResults(searchCache.get(query)); return; }
    const id = ++requestId;
    box.innerHTML = skeletonRows(5);
    try {
      const results = await searchArtists(query);
      searchCache.set(query, results);
      if (active && id === requestId) drawResults(results);
    } catch {
      if (!active || id !== requestId) return;
      box.innerHTML = stateBlock({
        title: "The signal dropped",
        message: "We couldn’t load artists. Check your connection and give it another go.",
        button: "Try again",
        action: "retry",
      });
    }
  }

  // ------------------------------------------------------------ home suggestions

  function drawHome() {
    // The list is redrawn when new artists arrive; keep keyboard focus on Shuffle if it was there.
    const hadFocus = document.activeElement?.dataset?.action === "shuffle" && box.contains(document.activeElement);
    paintHome();
    if (hadFocus) box.querySelector('[data-action="shuffle"]')?.focus();
  }

  function paintHome() {
    if (home.status === "loading") {
      box.innerHTML = `${homeHead()}${skeletonRows(FEATURED_COUNT)}`;
    } else if (home.status === "error") {
      box.innerHTML = `${homeHead()}${stateBlock({
        title: "The signal dropped",
        message: "We couldn’t load artists. Check your connection and give it another go.",
        button: "Try again",
        action: "retry",
      })}`;
    } else {
      const saved = getStatusMap();
      box.innerHTML = `${homeHead()}${home.items.map((a, i) => artistRowHtml(a, i, saved)).join("")}`;
      list.setArtists(home.items);
    }
  }

  const homeHead = () => `
    <div class="results-head">
      <span class="results-label">Start with one of these</span>
      <button type="button" class="chip" data-action="shuffle" aria-label="Shuffle suggestions" title="Shuffle">${DICE}</button>
    </div>`;

  async function loadHome() {
    const id = ++home.loadId;
    home.status = "loading";
    if (active) drawHome();
    // Ask for all of them at once; keep whichever answer (one failing shouldn't hide the rest).
    const answers = await Promise.allSettled(home.ids.map(getArtist));
    if (id !== home.loadId) return;          // shuffled again meanwhile
    home.items = answers.filter((a) => a.status === "fulfilled").map((a) => a.value);
    home.status = home.items.length ? "done" : "error";
    if (active) drawHome();
  }

  function showHome() {
    if (!home.ids) home.ids = pickSuggestions();             // first time the app is open
    if (home.status === "done") drawHome(); else loadHome();  // unchanged when you come back
  }

  // ------------------------------------------------------------ events

  // Search only when the form is submitted (Enter key or the Search button).
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) {
      // An empty search takes you home (or just focuses the box if you're already there).
      if (query) location.hash = "#/"; else input.focus();
      return;
    }
    if (value === query) runSearch();                          // same search again: just redo it
    else location.hash = `#/?q=${encodeURIComponent(value)}`;  // new search: a new history step
  });

  box.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "home") location.hash = "#/";
    if (action === "retry") { if (query) { searchCache.delete(query); runSearch(); } else loadHome(); }
    if (action === "shuffle") {
      stop();                                   // the old suggestions are going away; so should their music
      home.ids = pickSuggestions(home.ids);
      loadHome();
    }
  });

  if (query) runSearch(); else showHome();

  // Leaving the screen stops any preview that is playing.
  return () => { active = false; list.detach(); stop(); };
}
