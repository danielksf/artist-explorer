// Artist screen: photo, top tracks, similar artists.

import { pickMix } from "../mix.js";
import { getArtist, getTopTracks, getRelated, getGenres, getDjSet } from "../api.js";
import { goBack } from "../nav.js";
import { toggle, stop, subscribe } from "../player.js";
import { esc, formatFans, stateBlock, statusTag } from "../ui.js";
import { getStatusMap, isSaved, saveArtist, removeArtist, getHideKnown, setHideKnown } from "../storage.js";
import { saveButtonHtml, cardPlayHtml, attachArtistList } from "../artistList.js";

const SIMILAR_COUNT = 10;          // how many similar artists to show
const BACK_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF5A2A" stroke-width="2.5" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`;
const PLAY_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>`;
const PAUSE_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>`;

const clock = (seconds) => `0:${String(Math.floor(seconds)).padStart(2, "0")}`;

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
    <div class="track" data-track-id="${track.id}" data-title="${esc(title)}">
      <button type="button" class="play" data-track="${track.id}"
        aria-label="${hasPreview ? "Play preview of" : "No preview available for"} ${esc(title)}"
        ${hasPreview ? "" : "disabled"}>${PLAY_ICON}</button>
      <div class="track-body">
        <div class="track-top">
          <span class="track-title">${esc(title)}</span>
          <span class="track-time">${hasPreview ? "0:30" : "No preview"}</span>
        </div>
        <div class="progress" role="progressbar" aria-label="Preview progress" aria-valuemin="0" aria-valuemax="30" aria-valuenow="0" hidden><div class="progress-fill"></div></div>
      </div>
    </div>`;
}

function similarCard(artist, status) {
  return `
    <div class="similar-card" data-artist="${artist.id}" data-name="${esc(artist.name)}">
      <a class="similar" href="#/artist/${artist.id}">
        <img src="${esc(artist.picture_big)}" alt="" loading="lazy">
        <span class="similar-name">${esc(artist.name)}</span>
        <span class="tag-slot">${statusTag(status)}</span>
      </a>
      ${cardPlayHtml(artist.name)}
      ${saveButtonHtml(artist, Boolean(status), "card-save")}
      <span class="result-now" role="status" hidden></span>
    </div>`;
}

// Spotify's own search for this artist (Deezer has no Spotify links, and Spotify's
// artist pages need a key we don't have), so this lands on search results.
const SPOTIFY_ICON = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M7 9.5c3.5-1 7-.7 10 1M7.8 12.8c3-.8 6-.5 8.4 1M8.6 15.8c2.4-.6 4.5-.4 6.4.7"/></svg>`;
const YOUTUBE_ICON = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="3.5"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/></svg>`;
const youtubeUrl = (name) => `https://www.youtube.com/results?search_query=${encodeURIComponent(name.replace(/\//g, " ") + " dj set")}`;
const spotifyUrl = (name) => `https://open.spotify.com/search/${encodeURIComponent(name.replace(/\//g, " "))}`;

function pageHtml(artist, tracks) {
  const albums = artist.nb_album;
  return `
    <img class="hero" src="${esc(artist.picture_xl)}" alt="Photo of ${esc(artist.name)}">
    <div class="artist-head">
      <h1 class="artist-name">${esc(artist.name)}</h1>
      <div class="artist-meta">${formatFans(artist.nb_fan)} fans · ${albums} ${albums === 1 ? "album" : "albums"}</div>
      <div class="artist-genres" id="genres" hidden></div>
    </div>
    <div class="action-row">
      <div id="save-slot"></div>
      <a class="ext-link" href="${spotifyUrl(artist.name)}" aria-label="Find ${esc(artist.name)} on Spotify" title="Find on Spotify">${SPOTIFY_ICON}</a>
      <a class="ext-link" id="youtube-link" href="${youtubeUrl(artist.name)}" aria-label="Find ${esc(artist.name)} DJ sets on YouTube" title="Find DJ sets on YouTube">${YOUTUBE_ICON}</a>
    </div>

    <h2 class="section-title">Top tracks</h2>
    ${tracks.length
      ? tracks.map(trackRow).join("")
      : `<p class="note">No previews yet. This artist hasn’t shared any tracks.</p>`}
    <p class="player-message" role="status"></p>

    <div class="similar-head">
      <h2 class="section-title">Similar artists</h2>
      <span id="known-toggle"></span>
    </div>
    <div id="similar-box"></div>`;
}

// Make one track row look "playing", "paused" or idle, based on the player's state.
function paintRow(row, state) {
  const isThis = Boolean(state) && String(state.id) === row.dataset.trackId;
  const button = row.querySelector(".play");
  const bar = row.querySelector(".progress");
  const playing = isThis && state.playing;
  const title = row.dataset.title;

  row.classList.toggle("active", isThis);
  row.classList.toggle("playing", playing);
  button.innerHTML = playing ? PAUSE_ICON : PLAY_ICON;
  if (!button.disabled) button.setAttribute("aria-label", `${playing ? "Pause" : "Play preview of"} ${title}`);
  bar.hidden = !isThis;
  const waiting = isThis && state.loading;
  row.classList.toggle("loading", waiting);
  // Until sound really starts we show "Loading…" and keep the bar empty, so the clock
  // never runs ahead of what you can hear.
  row.querySelector(".track-time").textContent = waiting ? "Loading…"
    : isThis ? `${clock(state.position)} / ${clock(state.duration)}`
    : (button.disabled ? "No preview" : "0:30");
  if (isThis) {
    const position = waiting ? 0 : state.position;
    bar.setAttribute("aria-valuenow", String(Math.floor(position)));
    bar.firstElementChild.style.width = `${Math.min(100, (position / state.duration) * 100)}%`;
  }
}

export function renderArtist(root, { id }) {
  let active = true;
  let tracks = [];                 // the current top tracks (with their preview links)
  let artistInfo = null;           // the artist being shown (needed by the Save button)
  let related = [];                // similar artists (the whole pool; only some are shown)
  let luck = new Map();            // a fixed random number per artist, so the picks stay put when the grid is redrawn

  root.innerHTML = `
    <div class="screen artist">
      <button type="button" class="back" data-action="back">${BACK_ICON}Back</button>
      <div id="content"></div>
    </div>`;
  const content = root.querySelector("#content");
  const similarList = attachArtistList(content);   // play / save buttons on the similar-artist cards

  // Similar artists. Ones you've already saved can be hidden, so the grid is mostly new names.
  function renderSimilar() {
    const saved = getStatusMap();
    const hide = getHideKnown();
    const known = pickMix(related, SIMILAR_COUNT, (a) => luck.get(a.id)).filter((a) => saved.has(a.id));   // the ones that would show up if not hidden
    const pool = hide ? related.filter((a) => !saved.has(a.id)) : related;
    const shown = pickMix(pool, SIMILAR_COUNT, (a) => luck.get(a.id));

    content.querySelector("#known-toggle").innerHTML = known.length
      ? `<button type="button" class="chip${hide ? " on" : ""}" data-action="toggle-known" aria-pressed="${hide}">Hide ones I know · ${known.length}</button>`
      : "";
    content.querySelector("#similar-box").innerHTML =
      related.length === 0 ? `<p class="note">No similar artists yet. Go back and try another path.</p>`
      : shown.length === 0 ? `<p class="note">You already know everyone here. Turn off “Hide ones I know” to see them.</p>`
      : `<div class="similar-grid">${shown.map((a) => similarCard(a, saved.get(a.id))).join("")}</div>`;
    similarList.setArtists(shown);
  }

  // Music styles arrive a moment later (from another service) and are simply left out if they don't.
  async function showGenres(artist) {
    const genres = await getGenres(artist.name);
    const box = content.querySelector("#genres");
    if (!active || !box || artistInfo !== artist || genres.length === 0) return;
    box.textContent = genres.join(" · ");
    box.hidden = false;
  }

  // If we can find a real DJ set, the YouTube button goes straight to it instead of to a search.
  async function showSet(artist) {
    const video = await getDjSet(artist.name);
    const link = content.querySelector("#youtube-link");
    if (!active || !link || artistInfo !== artist || !video) return;
    link.href = `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`;
    link.title = `Watch on YouTube: ${video.title}`;
    link.setAttribute("aria-label", `Watch a DJ set by ${artist.name} on YouTube: ${video.title}`);
  }

  async function load() {
    content.innerHTML = skeleton();
    try {
      // Always fetched fresh (preview links expire). Related artists load alongside the artist.
      const relatedRequest = getRelated(id);
      relatedRequest.catch(() => {});          // reported below; avoids a stray warning
      const artist = await getArtist(id);
      const topTracks = await getTopTracks(artist);
      const similar = await relatedRequest;
      if (!active) return;
      tracks = topTracks;
      artistInfo = artist;
      related = similar;
      luck = new Map(similar.map((a) => [a.id, Math.random()]));
      content.innerHTML = pageHtml(artist, tracks);
      paintSave();
      renderSimilar();
      showGenres(artist);
      showSet(artist);
    } catch (error) {
      if (!active) return;
      content.innerHTML = error.notFound
        ? stateBlock({ title: "Artist not found", message: "We couldn’t find that artist.", button: "Back to Explore", action: "home" })
        : stateBlock({ title: "Couldn’t load this artist", message: "Something went wrong on the way. Your saved list is safe.", button: "Try again", action: "retry" });
    }
  }

  // Play / pause. If the preview link has expired (they only last ~15 minutes),
  // ask for fresh links once and try again before giving up.
  async function playTrack(trackId) {
    const message = content.querySelector(".player-message");
    message.textContent = "";
    const track = tracks.find((t) => String(t.id) === trackId);
    if (!track || !track.preview) return;
    try {
      await toggle(track.id, track.preview);
    } catch {
      if (!active) return;
      try {
        tracks = await getTopTracks(artistInfo);
        const fresh = tracks.find((t) => String(t.id) === trackId);
        if (!fresh || !fresh.preview) throw new Error("no preview");
        await toggle(fresh.id, fresh.preview);
      } catch {
        if (active) message.textContent = "Couldn’t play this preview. Try again in a moment.";
      }
    }
  }

  // The "Save for later" button flips between saved and not saved.
  function paintSave() {
    const slot = content.querySelector("#save-slot");
    if (!slot || !artistInfo) return;
    const saved = isSaved(artistInfo.id);
    slot.innerHTML = `<button type="button" class="save-btn${saved ? " is-saved" : ""}" data-action="save" aria-pressed="${saved}">${saved ? "✓ Saved" : "Save for later"}</button>`;
  }

  const stopListening = subscribe((state) => {
    content.querySelectorAll(".track").forEach((row) => paintRow(row, state));
  });

  root.firstElementChild.addEventListener("click", (event) => {
    const play = event.target.closest(".play");
    if (play) { playTrack(play.dataset.track); return; }

    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "back") goBack();
    if (action === "toggle-known") { setHideKnown(!getHideKnown()); renderSimilar(); content.querySelector("#known-toggle .chip")?.focus(); }
    if (action === "save" && artistInfo) {
      if (isSaved(artistInfo.id)) removeArtist(artistInfo.id);
      else saveArtist({ id: artistInfo.id, name: artistInfo.name, picture: artistInfo.picture_medium });
      paintSave();
      content.querySelector(".save-btn").focus();   // keep keyboard focus on the button
    }
    if (action === "retry") load();
    if (action === "home") location.hash = "#/";
  });

  load();
  // Leaving the page stops the music.
  return () => { active = false; stopListening(); similarList.detach(); stop(); };
}
