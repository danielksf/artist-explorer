// The "router": looks at the URL after the # and shows the matching screen.
//   #/             -> Explore (search)
//   #/artist/30    -> Artist page
//   #/saved        -> Saved list
// Because the screen lives in the URL, Back/Forward and reload all just work.

import { renderSearch } from "./views/search.js";
import { renderArtist } from "./views/artist.js";
import { renderSaved } from "./views/saved.js";

const main = document.getElementById("main");
const tabs = {
  explore: document.getElementById("tab-explore"),
  saved: document.getElementById("tab-saved"),
};

// Each route: a pattern for the URL, the screen to draw, and which tab it belongs to.
// (tab: null = "same tab as the screen you came from", used by the artist page)
const routes = [
  { pattern: /^\/$/,             view: renderSearch, tab: "explore", title: "Artist Explorer" },
  { pattern: /^\/artist\/(\d+)$/, view: renderArtist, tab: null,      title: "Artist · Artist Explorer", params: (m) => ({ id: m[1] }) },
  { pattern: /^\/saved$/,         view: renderSaved,  tab: "saved",   title: "Saved · Artist Explorer" },
];

let activeTab = "explore";   // remembered so an artist page keeps the tab you came from
let cleanup = null;          // a screen can return a function to tidy up (e.g. stop audio)
let firstRender = true;

function currentPath() {
  const path = location.hash.slice(1);        // "#/saved" -> "/saved"
  return path === "" ? "/" : path;
}

function notFound(root) {
  root.innerHTML = `
    <div class="screen">
      <h1 class="screen-title">Lost the signal</h1>
      <p class="placeholder">That page doesn't exist. <a href="#/" style="color: var(--accent-text)">Back to Explore</a></p>
    </div>`;
}

function render() {
  if (cleanup) { cleanup(); cleanup = null; }

  const path = currentPath();
  let match = null;
  let route = routes.find((r) => (match = path.match(r.pattern)));

  if (route && route.tab) activeTab = route.tab;

  for (const [name, link] of Object.entries(tabs)) {
    if (name === activeTab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  document.title = route ? route.title : "Not found · Artist Explorer";

  if (route) {
    const params = route.params ? route.params(match) : {};
    cleanup = route.view(main, params) || null;
  } else {
    notFound(main);
  }

  window.scrollTo(0, 0);
  // Move keyboard/screen-reader focus to the new screen (but not on the very first load).
  if (!firstRender) main.focus({ preventScroll: true });
  firstRender = false;
}

window.addEventListener("hashchange", render);
render();
