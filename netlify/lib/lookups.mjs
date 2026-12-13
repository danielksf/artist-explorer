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
  // MusicBrainz often answers "server busy" (503) when many apps share a server, so try twice.
  let response;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await fetch(query, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
    } catch {
      return { ok: false, genres: [] };
    }
    if (response.status !== 503) break;
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  if (!response.ok) return { ok: false, genres: [] };    // still busy: the app just shows no genres this time
  try {
    return { ok: true, genres: genresFromSearch(await response.json(), name) };
  } catch {
    return { ok: false, genres: [] };
  }
}
