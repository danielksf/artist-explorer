// Explore screen: search box, results, and the loading / empty / error states.

import { searchArtists, getArtist } from "../api.js";
import { FEATURED_IDS } from "../featured.js";
import { esc, artistRow, skeletonRows, stateBlock, statusTag } from "../ui.js";
import { getStatusMap } from "../storage.js";

// Remembered between visits so that pressing Back from an artist page
// brings your results back instead of an empty search box.
let last = { query: "", status: "idle", results: [] };

// The starter artists shown before any search. Kept so Back doesn't reload them.
let featured = { status: "idle", items: [] };

export function renderSearch(root) {
  let active = true;      // becomes false when the user leaves this screen
  let requestId = 0;      // lets us ignore answers to out-of-date searches

  root.innerHTML = `
    <div class="screen">
      <div class="header">
        <div class="eyebrow">Artist Explorer</div>
        <h1 class="screen-title">Follow<br>the sound</h1>
      </div>
      <form class="search-form" role="search">
        <label class="field">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FF5A2A" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
          <input type="search" name="q" aria-label="Search an artist" placeholder="Search an artist" autocomplete="off" value="${esc(last.query)}">
        </label>
        <button type="submit" class="btn">Search</button>
      </form>
      <div id="results"></div>
    </div>`;

  const form = root.querySelector("form");
  const input = root.querySelector("input");
  const box = root.querySelector("#results");

  function drawFeatured() {
    if (featured.status === "idle") { loadFeatured(); return; }
    if (featured.status === "loading") {
      box.innerHTML = skeletonRows(5);
    } else if (featured.status === "error") {
      box.innerHTML = stateBlock({
        title: "The signal dropped",
        message: "We couldn’t load artists. Check your connection and give it another go.",
        button: "Try again",
        action: "retry-featured",
      });
    } else {
      const saved = getStatusMap();
      box.innerHTML = `
        <div class="results-label">Start with one of these</div>
        ${featured.items.map((a, i) => artistRow(a, i, statusTag(saved.get(a.id)))).join("")}`;
    }
  }

  async function loadFeatured() {
    featured = { status: "loading", items: [] };
    drawFeatured();
    // Ask for all of them at once; keep whichever answer (one failing shouldn't hide the rest).
    const answers = await Promise.allSettled(FEATURED_IDS.map(getArtist));
    const items = answers.filter((a) => a.status === "fulfilled").map((a) => a.value);
    featured = { status: items.length ? "done" : "error", items };
    if (active && last.status === "idle") drawFeatured();
  }

  function draw() {
    if (last.status === "idle") {
      drawFeatured();
    } else if (last.status === "loading") {
      box.innerHTML = skeletonRows(5);
    } else if (last.status === "error") {
      box.innerHTML = stateBlock({
        title: "The signal dropped",
        message: "We couldn’t load artists. Check your connection and give it another go.",
        button: "Try again",
        action: "retry",
      });
    } else if (last.results.length === 0) {
      box.innerHTML = stateBlock({
        title: "Nothing on the line-up",
        message: `No artist matches “${last.query}”. Check the spelling or try a shorter name.`,
        button: "Clear search",
        action: "clear",
      });
    } else {
      const n = last.results.length;
      const saved = getStatusMap();
      box.innerHTML = `
        <div class="results-label" role="status">${n} ${n === 1 ? "artist" : "artists"} for “${esc(last.query)}”</div>
        ${last.results.map((a, i) => artistRow(a, i, statusTag(saved.get(a.id)))).join("")}`;
    }
  }

  async function run(query) {
    const id = ++requestId;
    last = { query, status: "loading", results: [] };
    draw();
    try {
      const results = await searchArtists(query);
      if (!active || id !== requestId) return;   // user left, or searched again
      last = { query, status: "done", results };
    } catch {
      if (!active || id !== requestId) return;
      last = { query, status: "error", results: [] };
    }
    draw();
  }

  // Search only when the form is submitted (Enter key or the Search button).
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (!query) { input.focus(); return; }
    run(query);
  });

  box.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "retry") run(last.query);
    if (action === "retry-featured") loadFeatured();
    if (action === "clear") {
      last = { query: "", status: "idle", results: [] };
      input.value = "";
      draw();
      input.focus();
    }
  });

  // If we were mid-search when the user left, run it again; otherwise just redraw.
  if (last.status === "loading") run(last.query); else draw();

  return () => { active = false; };
}
