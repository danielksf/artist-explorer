// The "router": looks at the URL after the # and shows the matching screen.
//   #/             -> Explore (search)
//   #/artist/30    -> Artist page
//   #/saved        -> Saved list
// Because the screen lives in the URL, Back/Forward and reload all just work.

import { renderSearch } from "./views/search.js";
import { renderArtist } from "./views/artist.js";
import { renderSaved } from "./views/saved.js";
import { setPosition } from "./nav.js";

// By default the browser tries to put you back at your old scroll position on Back.
// It does that while our page is still a short "loading" placeholder, which leaves you
// stranded part-way down. We always start a screen at the top instead.
history.scrollRestoration = "manual";

const main = document.getElementById("main");
const tabs = {
  explore: document.getElementById("tab-explore"),
  saved: document.getElementById("tab-saved"),
};

// Each route: a pattern for the URL, the screen to draw, and which tab it belongs to.
// (tab: null = "same tab as the screen you came from", used by the artist page)
const routes = [
  { pattern: /^\/$/,             view: renderSearch, tab: "explore", title: "Follow the Sound", params: (m, query) => ({ q: query.get("q") || "" }) },
  { pattern: /^\/artist\/(\d+)$/, view: renderArtist, tab: null,      title: "Artist · Follow the Sound", params: (m) => ({ id: m[1] }) },
  { pattern: /^\/saved$/,         view: renderSaved,  tab: "saved",   title: "Saved · Follow the Sound" },
];

let activeTab = "explore";   // remembered so an artist page keeps the tab you came from
let cleanup = null;          // a screen can return a function to tidy up (e.g. stop audio)
let firstRender = true;
let lastPosition = null;     // our place in this visit's history (0 = where we started)

// Number each history entry so we can tell if "Back" would stay inside the app.
// New entries have no number yet; entries we return to (Back/Forward/reload) already do.
function trackPosition() {
  let position = history.state && history.state.position;
  if (position == null) {
    position = lastPosition == null ? 0 : lastPosition + 1;
    history.replaceState({ position }, "");
  }
  lastPosition = position;
  setPosition(position);
}

// "#/saved" -> path "/saved";   "#/?q=sharam" -> path "/" with the extra detail q=sharam
function currentLocation() {
  const [path, extra = ""] = location.hash.slice(1).split("?");
  return { path: path === "" ? "/" : path, query: new URLSearchParams(extra) };
}

function notFound(root) {
  root.innerHTML = `
    <div class="screen">
      <h1 class="screen-title">Lost the signal</h1>
      <p class="placeholder">That page doesn't exist. <a href="#/" style="color: var(--accent-text)">Back to Explore</a></p>
    </div>`;
}

function render() {
  trackPosition();
  if (cleanup) { cleanup(); cleanup = null; }

  const { path, query } = currentLocation();
  let match = null;
  let route = routes.find((r) => (match = path.match(r.pattern)));

  if (route && route.tab) activeTab = route.tab;

  for (const [name, link] of Object.entries(tabs)) {
    if (name === activeTab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  document.title = route ? route.title : "Not found · Follow the Sound";

  if (route) {
    const params = route.params ? route.params(match, query) : {};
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
