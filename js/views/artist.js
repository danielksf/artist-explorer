// Artist screen: photo, top tracks, similar artists.

import { getArtist, getTopTracks, getRelated } from "../api.js";
import { goBack } from "../nav.js";
import { esc, formatFans, stateBlock } from "../ui.js";

const BACK_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF5A2A" stroke-width="2.5" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`;
const PLAY_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>`;

const skeleton = () => `
  <div role="status" aria-label="Loading artist" class="artist-skeleton">
    <div class="sk" style="width:100%;height:280px"></div>
    <div class="sk" style="width:220px;height:40px"></div>
    <div class="sk" style="width:100%;height:52px"></div>
    <div class="sk" style="width:100%;height:56px"></div>
    <div class="sk" style="width:100%;height:56px"></div>
    <div class="sk" style="width:100%;height:56px"></div>
    <div class="similar-grid"><div class="sk" style="height:150px"></div><div class="sk" style="height:150px"></div></div>
  </div>`;

function trackRow(track) {
  const hasPreview = Boolean(track.preview);
  const title = track.title_short || track.title;
  return `
    <div class="track" data-track-id="${track.id}">
      <button type="button" class="play" data-track="${track.id}"
        aria-label="${hasPreview ? "Play preview of" : "No preview available for"} ${esc(title)}"
        ${hasPreview ? "" : "disabled"}>${PLAY_ICON}</button>
      <div class="track-body">
        <div class="track-top">
          <span class="track-title">${esc(title)}</span>
          <span class="track-time">${hasPreview ? "0:30" : "No preview"}</span>
        </div>
      </div>
    </div>`;
}

function similarCard(artist) {
  return `
    <a class="similar" href="#/artist/${artist.id}">
      <img src="${esc(artist.picture_big)}" alt="" loading="lazy">
      <span class="similar-name">${esc(artist.name)}</span>
    </a>`;
}

function pageHtml(artist, tracks, related) {
  const albums = artist.nb_album;
  return `
    <img class="hero" src="${esc(artist.picture_xl)}" alt="Photo of ${esc(artist.name)}">
    <div class="artist-head">
      <h1 class="artist-name">${esc(artist.name)}</h1>
      <div class="artist-meta">${formatFans(artist.nb_fan)} fans · ${albums} ${albums === 1 ? "album" : "albums"}</div>
    </div>
    <div id="save-slot"></div>

    <h2 class="section-title">Top tracks</h2>
    ${tracks.length
      ? tracks.map(trackRow).join("")
      : `<p class="note">No previews yet. This artist hasn’t shared any tracks.</p>`}

    <h2 class="section-title">Similar artists</h2>
    ${related.length
      ? `<div class="similar-grid">${related.map(similarCard).join("")}</div>`
      : `<p class="note">No similar artists yet. Go back and try another path.</p>`}`;
}

export function renderArtist(root, { id }) {
  let active = true;

  root.innerHTML = `
    <div class="screen artist">
      <button type="button" class="back" data-action="back">${BACK_ICON}Back</button>
      <div id="content"></div>
    </div>`;
  const content = root.querySelector("#content");

  async function load() {
    content.innerHTML = skeleton();
    try {
      // Fetch all three at once (fresh every time: preview links expire).
      const [artist, tracks, related] = await Promise.all([getArtist(id), getTopTracks(id), getRelated(id)]);
      if (!active) return;
      content.innerHTML = pageHtml(artist, tracks, related);
    } catch (error) {
      if (!active) return;
      content.innerHTML = error.notFound
        ? stateBlock({ title: "Artist not found", message: "We couldn’t find that artist.", button: "Back to Explore", action: "home" })
        : stateBlock({ title: "Couldn’t load this artist", message: "Something went wrong on the way. Your saved list is safe.", button: "Try again", action: "retry" });
    }
  }

  root.firstElementChild.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "back") goBack();
    if (action === "retry") load();
    if (action === "home") location.hash = "#/";
  });

  load();
  return () => { active = false; };
}
