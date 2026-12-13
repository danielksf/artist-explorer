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

export const searchArtists = async (q) => (await call("search/artist", { q, limit: 20 })).data;
export const getArtist = (id) => call(`artist/${id}`);
// Deezer's "top tracks" often lists the same song several times (radio edit, remixes,
// remasters...). We ask for 30, then keep ONE entry per song title (preferring a version
// that has a preview) and show the first 10.
export async function getTopTracks(id) {
  const tracks = (await call(`artist/${id}/top`, { limit: 30 })).data;
  const groups = new Map();
  for (const track of tracks) {
    const key = (track.title_short || track.title || "").trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(track);
  }
  return [...groups.values()]
    .map((versions) => versions.find((t) => t.preview) || versions[0])
    .slice(0, 10);
}
export const getRelated = async (id) => (await call(`artist/${id}/related`)).data;
