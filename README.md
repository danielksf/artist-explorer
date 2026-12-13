# Artist Explorer

A small, mobile-first web app for discovering music. Type an artist, see similar
artists, listen to 30-second previews, and save the ones worth checking out.
Built for finding new DJs and producers in melodic techno, progressive and minimal.

- **Explore:** search for an artist, or start from five suggestions.
- **Artist page:** photo, top tracks with play/pause previews, a "Save for later"
  button, and a grid of similar artists. Tap a similar artist to go deeper; the
  Back button retraces your path.
- **Saved:** your list, filtered by All / To listen / Listened. Mark artists as
  listened or remove them (with a short Undo). It's stored in your browser, so it
  survives a refresh.

Music data comes from the free [Deezer public API](https://developers.deezer.com/api)
(no key and no login needed). Previews are 30-second clips; there is no full-song playback.

## Run it locally

You need [Node.js](https://nodejs.org) (version 18 or newer). From this folder:

```bash
npx netlify-cli dev
```

Then open <http://localhost:8888>.

`netlify dev` serves the website **and** runs the Netlify Function that talks to Deezer,
so the whole app works on your computer. (Opening `index.html` by double-clicking will
not work: browsers block the JavaScript modules on `file://` addresses, and there would be
no function to call Deezer.)

To check the function on its own, without a server:

```bash
node tests/function-check.mjs
```

It sends 13 requests, good and bad, straight to the function and prints what comes back.

## Deploy (Netlify)

1. Push this repo to GitHub.
2. In Netlify: **Add new site → Import an existing project → GitHub**, then pick this repo
   and the branch to deploy (normally `main`).
3. Leave the build command empty. `netlify.toml` already tells Netlify to publish the
   repo root and to find the function in `netlify/functions`.
4. Click **Deploy**. Every later push to that branch redeploys automatically.

No environment variables or secrets are needed.

## How it's structured

There is no framework and no build step: plain HTML, CSS and JavaScript, plus one function.

```
index.html                   the one page; screens are drawn into <main>
css/styles.css               all styling; the colors and fonts are named variables at the top
js/app.js                    the router: reads the URL after "#" and shows the right screen
js/nav.js                    knows whether Back stays inside the app
js/api.js                    asks our Netlify Function for data
js/storage.js                the saved list in localStorage
js/player.js                 the single audio player (so only one preview plays at a time)
js/ui.js                     small shared helpers (escaping text, empty/error blocks, artist rows)
js/featured.js               the five starter artists on Explore (edit the ids to change them)
js/views/search.js           Explore screen
js/views/artist.js           Artist screen
js/views/saved.js            Saved screen
netlify/functions/deezer.mjs the relay to Deezer
netlify.toml                 Netlify settings
tests/function-check.mjs     manual check of the function
```

**Why a function?** Deezer doesn't let web pages call it directly (a browser rule called
CORS). So the page calls our function, and the function calls Deezer from the server.
It only accepts GET requests and only these four paths: `search/artist`, `artist/{id}`,
`artist/{id}/top` and `artist/{id}/related`. Everything else is rejected.
Responses are cached for a few minutes (2 for top tracks).

**Routes** (the part after `#` in the address):

| Address        | Screen                |
| -------------- | --------------------- |
| `#/`           | Explore               |
| `#/artist/30`  | Artist (Deezer id 30) |
| `#/saved`      | Saved                 |

Because the screen is in the address, reload, Back and Forward all work, and an artist
page can be bookmarked.

**What's stored in your browser:** only, for each saved artist, its id, name, picture URL,
status (to listen / listened) and the date saved, under the key `artistExplorer.saved`.
Preview links are never stored: they expire after about 15 minutes, so top tracks are
fetched fresh each time an artist page opens.

## Differences from the design handoff

The look (colors, fonts, layout, copy) follows the design. These things differ on purpose,
because the data or the spec required it:

- No genre label (Deezer has no genre data); the artist page shows fans and album count.
- No mini-player bar: music stops when you leave the artist page.
- Saved rows show the date saved instead of fan counts (only a few fields are stored).
- A "Search" button next to the box (search runs on Enter or the button, not as you type).
- The Saved screen has no loading or error state: it reads the browser's own storage
  instantly. Corrupted data is ignored; if the browser blocks storage, a note says the
  list will be forgotten when the tab closes.
- Back/Forward use one browser history instead of a separate history per tab, and the
  back button says "Back".
