// A tiny relay between the browser and Deezer.
// Browsers can't call Deezer directly (CORS), so the browser calls THIS function,
// and this function calls Deezer from the server, then hands the JSON back.
//
// Usage:  /.netlify/functions/deezer?path=search/artist&q=eric%20prydz
//         /.netlify/functions/deezer?path=artist/30/top&limit=10
//         /.netlify/functions/deezer?lookup=genres&name=eric%20prydz     (music styles, from MusicBrainz)
//         /.netlify/functions/deezer?lookup=youtube&name=eric%20prydz    (one DJ-set video; needs YOUTUBE_API_KEY)
//
// (The file is still called "deezer" so the address doesn't change; it also does the
// small lookups above, so the app has just one server function.)

import { lookupGenres, lookupSet } from "../lib/lookups.mjs";

const DEEZER = "https://api.deezer.com/";

// The ONLY paths we will relay. Anything else is rejected.
const ALLOWED_PATHS = [
  /^search\/artist$/,
  /^artist\/\d+$/,
  /^artist\/\d+\/top$/,
  /^artist\/\d+\/related$/,
];

// The only extra query parameters we pass along, and what a valid value looks like.
const ALLOWED_PARAMS = {
  q: (v) => v.length > 0 && v.length <= 100,
  limit: (v) => /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 50,
  index: (v) => /^\d{1,4}$/.test(v),
};

function json(body, status, cache) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cache,
  };
  // Let Netlify's own cache keep good answers too, so repeat visitors don't use up the lookup limits.
  if (cache.startsWith("public")) headers["Netlify-CDN-Cache-Control"] = cache.replace("max-age", "s-maxage");
  return new Response(JSON.stringify(body), { status, headers });
}

const fail = (status, message) =>
  json({ error: { message } }, status, "no-store");

// The small extra lookups. `name` is the only input: 1 to 100 characters.
async function handleLookup(kind, params) {
  const name = (params.get("name") || "").trim();
  if (!name || name.length > 100) return fail(400, "Invalid parameter: name");

  if (kind === "genres") {
    const result = await lookupGenres(name);
    // A failed lookup is not cached (so it can be tried again). A real answer is kept for a day,
    // but "nothing found" only for 10 minutes, so one unlucky empty answer can't hide an artist's genres all day.
    if (!result.ok) return json({ genres: [], failed: true }, 200, "no-store");
    return json({ genres: result.genres }, 200, result.genres.length ? "public, max-age=86400" : "public, max-age=600");
  }
  if (kind === "youtube") {
    // The key is a secret: it lives in a Netlify setting called YOUTUBE_API_KEY, never in the code or the browser.
    const result = await lookupSet(name, process.env.YOUTUBE_API_KEY);
    return result.ok
      ? json({ video: result.video }, 200, `public, max-age=${result.video ? 86400 : 21600}`)
      : json({ video: null }, 200, "no-store");
  }
  return fail(400, `Unknown lookup: ${kind}`);
}

export default async (request) => {
  if (request.method !== "GET") {
    const res = fail(405, "Only GET requests are allowed.");
    res.headers.set("Allow", "GET");
    return res;
  }

  const url = new URL(request.url);

  const lookup = url.searchParams.get("lookup");
  if (lookup) return handleLookup(lookup, url.searchParams);

  const path = (url.searchParams.get("path") || "").replace(/^\/+|\/+$/g, "");

  if (!path) return fail(400, "Missing 'path' parameter.");
  if (!ALLOWED_PATHS.some((re) => re.test(path))) {
    return fail(403, `Path not allowed: ${path}`);
  }

  // Build the Deezer URL, copying only whitelisted, valid parameters.
  const target = new URL(path, DEEZER);
  for (const [key, value] of url.searchParams) {
    if (key === "path") continue;
    const isValid = ALLOWED_PARAMS[key];
    if (!isValid || !isValid(value)) return fail(400, `Invalid parameter: ${key}`);
    target.searchParams.set(key, value);
  }

  let upstream;
  try {
    upstream = await fetch(target, { signal: AbortSignal.timeout(8000) });
  } catch {
    return fail(502, "Could not reach Deezer.");
  }
  if (!upstream.ok) return fail(502, `Deezer answered with status ${upstream.status}.`);

  let data;
  try {
    data = await upstream.json();
  } catch {
    return fail(502, "Deezer sent a response we could not read.");
  }

  // Deezer reports errors inside a normal "200 OK" response. Turn those into real errors.
  if (data && data.error) {
    const notFound = data.error.code === 800;
    return fail(notFound ? 404 : 502, notFound ? "Artist not found." : "Deezer reported an error.");
  }

  // Top tracks carry preview links that expire after ~15 minutes, so cache those briefly.
  const seconds = path.endsWith("/top") ? 120 : 300;
  return json(data, 200, `public, max-age=${seconds}`);
};
