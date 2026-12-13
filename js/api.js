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
export const getTopTracks = async (id) => (await call(`artist/${id}/top`, { limit: 10 })).data;
export const getRelated = async (id) => (await call(`artist/${id}/related`)).data;
