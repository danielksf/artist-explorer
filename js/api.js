// Talks to OUR Netlify function (never to Deezer directly).

const ENDPOINT = "/.netlify/functions/deezer";

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;                 // 0 = could not connect at all
    this.notFound = status === 404;
  }
}

async function call(path, params = {}) {
  const query = new URLSearchParams({ path, ...params });
  let response;
  try {
    response = await fetch(`${ENDPOINT}?${query}`);
  } catch {
    throw new ApiError("Could not connect.", 0);
  }
  if (!response.ok) throw new ApiError(`Request failed (${response.status}).`, response.status);
  try {
    return await response.json();
  } catch {
    throw new ApiError("Unreadable response.", 502);
  }
}

import { uniqueArtists, uniqueSongs, isSameArtist, byPopularity } from "./dedupe.js";

const rawSearch = async (q) => (await call("search/artist", { q, limit: 20 })).data;
const rawTop = async (id) => (await call(`artist/${id}/top`, { limit: 50 })).data;

// Search results without the tiny duplicate profiles (e.g. a second "Sharam").
export const searchArtists = async (q) => uniqueArtists(await rawSearch(q));

export const getArtist = (id) => call(`artist/${id}`);

// Deezer gives at most 20 related artists (it ignores any limit). The artist page shows a mix of them.
export const getRelated = async (id) => uniqueArtists((await call(`artist/${id}/related`)).data);

// Top tracks for an artist: ONE entry per song, first 10.
// Some artists have a second, tiny profile on Deezer that holds half their songs
// (Sharam's hits live on a 376-fan profile; the 49,000-fan one has 3 tracks). So we also
// look up same-name profiles and combine everything before tidying it up.
export async function getTopTracks(artist) {
  const own = rawTop(artist.id);
  own.catch(() => {});                         // reported below; avoids a stray warning
  let extra = [];
  try {
    const twins = (await rawSearch(artist.name)).filter((a) => a.id !== artist.id && isSameArtist(a, artist));
    extra = (await Promise.all(twins.slice(0, 2).map((a) => rawTop(a.id)))).flat();
  } catch {
    // Not finding twins is fine; the artist's own tracks are what matter.
  }
  const all = [...(await own), ...extra].sort(byPopularity);
  return uniqueSongs(all, 10);
}

// Music styles for an artist (e.g. ["melodic techno", "progressive house"]), or [] if unknown.
// These come from MusicBrainz, which can be slow or busy, so callers should not wait on them.
const genreCache = new Map();
export async function getGenres(name) {
  if (genreCache.has(name)) return genreCache.get(name);
  const query = new URLSearchParams({ lookup: "genres", name });
  let genres = [];
  try {
    const response = await fetch(`${ENDPOINT}?${query}`);
    if (response.ok) {
      const data = await response.json();
      genres = Array.isArray(data.genres) ? data.genres.filter((g) => typeof g === "string") : [];
      if (genres.length) genreCache.set(name, genres);    // only remember real answers
    }
  } catch {
    // No genres this time; the page works fine without them.
  }
  return genres;
}

// One long DJ-set video for an artist ({ id, title, channel }), or null. Needs the YouTube key to
// be set up on the server; without it this is always null and the page keeps its search link.
const setCache = new Map();
export async function getDjSet(name) {
  if (setCache.has(name)) return setCache.get(name);
  const query = new URLSearchParams({ lookup: "youtube", name });
  let video = null;
  try {
    const response = await fetch(`${ENDPOINT}?${query}`);
    if (response.ok) {
      const data = await response.json();
      const v = data && data.video;
      if (v && typeof v.id === "string" && /^[\w-]{6,20}$/.test(v.id)) video = { id: v.id, title: String(v.title || ""), channel: String(v.channel || "") };
      if (video) setCache.set(name, video);
    }
  } catch {
    // Fall back to the search link.
  }
  return video;
}
