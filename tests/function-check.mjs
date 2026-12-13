// Quick manual check of the Netlify function: node tests/function-check.mjs
// Calls the function directly (no server needed) and prints what each request returns.
import handler from "../netlify/functions/deezer.mjs";

const BASE = "http://localhost/.netlify/functions/deezer";
const cases = [
  ["GET  search artist",        "GET",  "?path=search/artist&q=eric%20prydz&limit=2"],
  ["GET  artist",               "GET",  "?path=artist/30"],
  ["GET  top tracks",           "GET",  "?path=artist/30/top&limit=3"],
  ["GET  related",              "GET",  "?path=artist/30/related"],
  ["GET  search, no results",   "GET",  "?path=search/artist&q=zzxqvbnm123"],
  ["GET  unknown artist id",    "GET",  "?path=artist/999999999999"],
  ["POST not allowed",          "POST", "?path=search/artist&q=x"],
  ["GET  missing path",         "GET",  ""],
  ["GET  forbidden path",       "GET",  "?path=user/me"],
  ["GET  path trick (..)",      "GET",  "?path=artist/30/../../user/me"],
  ["GET  other artist route",   "GET",  "?path=artist/30/albums"],
  ["GET  bad param",            "GET",  "?path=artist/30/top&limit=9999"],
  ["GET  unknown param",        "GET",  "?path=artist/30&access_token=x"],
];

for (const [label, method, qs] of cases) {
  const res = await handler(new Request(BASE + qs, { method }));
  const body = await res.json();
  const summary = body.error ? JSON.stringify(body.error)
    : `keys=[${Object.keys(body)}]` + (body.data ? ` items=${body.data.length}` : ` name=${body.name}`);
  console.log(`${String(res.status).padEnd(4)} ${label.padEnd(26)} cache="${res.headers.get("cache-control")}"  ${summary}`);
}
