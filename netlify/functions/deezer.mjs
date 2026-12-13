// A tiny relay between the browser and Deezer.
// Browsers can't call Deezer directly (CORS), so the browser calls THIS function,
// and this function calls Deezer from the server, then hands the JSON back.
//
// Usage:  /.netlify/functions/deezer?path=search/artist&q=eric%20prydz
//         /.netlify/functions/deezer?path=artist/30/top&limit=10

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
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cache,
    },
  });
}

const fail = (status, message) =>
  json({ error: { message } }, status, "no-store");

export default async (request) => {
  if (request.method !== "GET") {
    const res = fail(405, "Only GET requests are allowed.");
    res.headers.set("Allow", "GET");
    return res;
  }

  const url = new URL(request.url);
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
