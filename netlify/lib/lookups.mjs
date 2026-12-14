// Two extra lookups that the Netlify function offers next to the Deezer relay:
//   genres  - music-style tags for an artist, from MusicBrainz (free, no key)
//   youtube - one long DJ-set video for an artist, from the YouTube Data API (needs a key)
//
// Both return plain objects like { genres: [...] } or { video: {...} | null }.
// They never throw for "nothing found": that is a normal answer (empty / null).

const MUSICBRAINZ = "https://musicbrainz.org/ws/2/artist/";
// MusicBrainz asks API clients to say who they are. This is deliberately generic.
const USER_AGENT = "FollowTheSound/1.0";

// Compare names ignoring case, spaces and punctuation: "Lane 8" = "Lane8". Accents DO count
// ("Âme" is not "Ame"), because a different artist with the plain spelling is a real risk.
export const simplify = (name) => name.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// Tags that say little about the sound (too broad, or about the person instead of the music).
const BORING_TAGS = new Set([
  "electronic", "electronica", "dance", "pop", "rock", "music", "seen live", "dj", "producer", "remixer",
  "male", "female", "american", "british", "english", "german", "swedish", "french", "dutch", "belgian",
  "italian", "spanish", "canadian", "australian", "russian", "ukrainian", "israeli", "argentine", "brazilian",
  "uk", "usa", "european", "pop and chart", "chart", "electro house music", "under 2000 listeners", "all", "favorites", "favourite", "cool", "awesome",
]);

// From MusicBrainz's list of tags, keep the 2 or 3 that describe the music best.
export function pickGenres(tags) {
  const names = (Array.isArray(tags) ? tags : [])
    .filter((t) => t && typeof t.name === "string" && Number(t.count) >= 1)
    .sort((a, b) => b.count - a.count)
    .map((t) => t.name.trim().toLowerCase())
    .filter((name) => name && name.length <= 30);
  const specific = names.filter((name) => !BORING_TAGS.has(name));
  const chosen = specific.length ? specific : names.filter((n) => n === "electronic" || n === "dance").slice(0, 1);
  return [...new Set(chosen)].slice(0, 3);
}

// From MusicBrainz's search answer, find the artist whose name matches exactly (so "Dixon"
// doesn't turn into "Willie Dixon"), and return their genres. No exact match = no genres.
export function genresFromSearch(data, name) {
  const wanted = simplify(name);
  const matches = (data && Array.isArray(data.artists) ? data.artists : [])
    .filter((a) => a && typeof a.name === "string" && simplify(a.name) === wanted && Number(a.score) >= 90);
  for (const artist of matches) {
    const genres = pickGenres(artist.tags);
    if (genres.length) return genres;
  }
  return [];
}

export async function lookupGenres(name) {
  const query = new URL(MUSICBRAINZ);
  query.searchParams.set("query", `artist:"${name.replace(/["\\]/g, " ")}"`);
  query.searchParams.set("fmt", "json");
  query.searchParams.set("limit", "5");
  // MusicBrainz answers "server busy" (503) about half the time when many apps share a server,
  // so try up to three times, a moment apart.
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = await fetch(query, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
    } catch {
      return { ok: false, genres: [] };
    }
    if (response.status !== 503) break;
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  if (!response.ok) return { ok: false, genres: [] };    // still busy: the app just shows no genres this time
  try {
    return { ok: true, genres: genresFromSearch(await response.json(), name) };
  } catch {
    return { ok: false, genres: [] };
  }
}

// ------------------------------------------------------------------ YouTube DJ set

const YOUTUBE = "https://www.googleapis.com/youtube/v3/search";

// From YouTube's search answer, choose one video that looks like a set BY this artist:
//   - the artist's name must be in the video title (or be the channel), so we don't show
//     some other artist's mix;
//   - among those, prefer titles that say set / live / mix / boiler room etc.
// Returns { id, title, channel } or null.
export function pickSet(data, name) {
  const wanted = simplify(name);
  const items = (data && Array.isArray(data.items) ? data.items : [])
    .map((item) => ({ id: item?.id?.videoId, title: item?.snippet?.title, channel: item?.snippet?.channelTitle || "" }))
    .filter((v) => typeof v.id === "string" && /^[\w-]{6,20}$/.test(v.id) && typeof v.title === "string");
  const byThisArtist = items.filter((v) => simplify(v.title).includes(wanted) || simplify(v.channel) === wanted);
  const looksLikeSet = (v) => /\b(dj set|live set|live|set|mix|boiler room|essential|b2b|radio|stage)\b/i.test(v.title);
  return byThisArtist.find(looksLikeSet) || byThisArtist[0] || null;
}

// ok: false means "couldn't ask" (no key, YouTube refused, daily limit used up): the page falls back to a search link.
export async function lookupSet(name, apiKey) {
  if (!apiKey) return { ok: false, video: null };
  const query = new URL(YOUTUBE);
  query.searchParams.set("part", "snippet");
  query.searchParams.set("type", "video");
  query.searchParams.set("videoDuration", "long");         // longer than 20 minutes: sets, not clips
  query.searchParams.set("maxResults", "10");
  query.searchParams.set("q", `${name} dj set`);
  let response;
  try {
    response = await fetch(query, { headers: { "x-goog-api-key": apiKey, Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
  } catch {
    return { ok: false, video: null };
  }
  if (!response.ok) return { ok: false, video: null };
  try {
    return { ok: true, video: pickSet(await response.json(), name) };
  } catch {
    return { ok: false, video: null };
  }
}
