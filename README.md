# Follow the Sound

A small, mobile-first web app for discovering music. Type an artist, see similar
artists, listen to 30-second previews, and save the ones worth checking out.
Built for finding new DJs and producers in melodic techno, progressive and minimal.

- **Explore:** search for an artist, or start from five suggested artists. The suggestions are
  picked at random each time the app opens and stay the same while you use it; the dice
  button shuffles them. A search has its own address, so Back returns you to the suggestions.
  In every list, tap an artist's photo to hear a preview of their most popular song, tap the
  name to open them, or tap the bookmark to save them without opening the page.
- **Artist page:** photo, top tracks with play/pause previews, a "Save for later"
  button, two small icon links (Spotify, YouTube), and a grid of similar artists. Tap the photo of a similar artist to hear a preview, or tap the name to go
  deeper; the Back button retraces your path. "Hide ones I know" removes artists you've already
  saved from the similar-artists grid, so it's mostly new names (on by default, remembered).
  The grid shows 10 of Deezer's 20 related artists, picked at random with a mix of well-known,
  middle and lesser-known names (by fan count), so it is different every visit.
- **Saved:** your list, filtered by All / To listen / Listened. Mark artists as
  listened or remove them (with a short Undo). Each row has a play button on the photo and
  Spotify / YouTube search icons. It's stored in your browser, so it survives a refresh. **Export list / Import list** at the
  bottom save it to a file and load it back (on a phone, Export opens the share sheet so you can
  "Save to Files"). Importing only adds artists; it never overwrites or removes anything.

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

## Add it to your phone's Home Screen

Once the app is deployed, open its address on your phone:

- **iPhone (Safari):** tap the Share button, then **Add to Home Screen**.
- **Android (Chrome):** open the menu (three dots), then **Add to Home screen** or **Install app**.

It then opens full-screen with its own icon, like an app. There is no offline mode: it still needs
a connection to load artists.

## Deploy (Netlify)

1. Push this repo to GitHub.
2. In Netlify: **Add new site → Import an existing project → GitHub**, then pick this repo
   and the branch to deploy (normally `main`).
3. Leave the build command empty. `netlify.toml` already tells Netlify to publish the
   repo root and to find the function in `netlify/functions`.
4. Click **Deploy**. Every later push to that branch redeploys automatically.

No environment variables or secrets are needed.

## Optional: YouTube sets that open directly

By default the YouTube button opens a YouTube *search* for "NAME dj set". To make it open one actual
set instead, give the function a free YouTube Data API key:

1. In the Google Cloud Console, create a project, enable **YouTube Data API v3**, and create an **API key**
   (restrict it to that API).
2. In Netlify: *Site configuration > Environment variables*, add `YOUTUBE_API_KEY` with the key, then redeploy.
   Locally, run `YOUTUBE_API_KEY=... npx netlify-cli dev`.

The key stays on the server (the browser never sees it). The function asks YouTube for videos longer than
20 minutes, keeps one whose title (or channel) contains the artist's name, and caches the answer for a day.
YouTube's free allowance is 10,000 units a day and each search costs 100, so about 100 new artists a day.
When the key is missing, the allowance is used up, or nothing fits, the button just keeps the search link.

## How it's structured

There is no framework and no build step: plain HTML, CSS and JavaScript, plus one function.

```
index.html                   the one page; screens are drawn into <main>
css/styles.css               all styling; the colors and fonts are named variables at the top
js/app.js                    the router: reads the URL after "#" and shows the right screen
js/nav.js                    knows whether Back stays inside the app
js/api.js                    asks our Netlify Function for data
js/artistList.js             the artist rows on Explore (play and save buttons) and the save button on cards
js/storage.js                the saved list in localStorage
js/player.js                 the single audio player (so only one preview plays at a time)
js/links.js                  Spotify / YouTube search links and their icons
js/mix.js                    picks the mix of well-known and lesser-known similar artists
js/dedupe.js                 tidies Deezer's duplicate artists and repeated songs
js/ui.js                     small shared helpers (escaping text, empty/error blocks, artist rows)
js/featured.js               the pool of artists the Explore screen suggests (add or remove ids)
js/views/search.js           Explore screen
js/views/artist.js           Artist screen
js/views/saved.js            Saved screen
manifest.webmanifest         lets phones add the app to the Home Screen
icons/                       the app icon (icon.svg is the source; the PNGs are made from it)
netlify/functions/deezer.mjs the relay to Deezer (and the small genre lookup)
netlify/lib/lookups.mjs      genre lookup (MusicBrainz) helpers
netlify.toml                 Netlify settings
tests/function-check.mjs     manual check of the function
tests/mix-check.mjs          checks of the similar-artists mix
tests/lookups-check.mjs      checks of the genre and YouTube lookups
tests/storage-check.mjs      checks of backup export/import
tests/dedupe-check.mjs       checks of the duplicate-cleaning rules (no network needed)
```

**Why a function?** Deezer doesn't let web pages call it directly (a browser rule called
CORS). So the page calls our function, and the function calls Deezer from the server.
It only accepts GET requests and only these four paths: `search/artist`, `artist/{id}`,
`artist/{id}/top` and `artist/{id}/related`. Everything else is rejected.

**Genres.** The artist page also shows 2 or 3 music styles (for example "house · progressive house").
Deezer has none, so the same function asks MusicBrainz (free, no key) with `?lookup=genres&name=...`.
It only accepts an exact name match (so "Dixon" doesn't become "Willie Dixon"), drops vague tags like
"electronic" or nationalities, and caches good answers for a day. MusicBrainz is community-run and
sometimes says "server busy"; then (or when it knows nothing) the line is simply left out. Genres
are tags added by listeners, so they're a hint, not gospel.
Responses are cached for a few minutes (2 for top tracks). The app asks for 50 top tracks
(the most the function allows) because many entries are repeats, then shows 10 different songs.

**Tidying Deezer's data** (`js/dedupe.js`). Deezer's data is messy, so the app cleans it:

- *Repeated songs.* A song's top-tracks list can include the radio edit, remixes and remasters
  as separate entries. The app keeps one entry per song. Version notes in brackets are ignored,
  and a name hidden in brackets counts too, so "PATT (Party All The Time)" and
  "Party All The Time" are the same song. It prefers a version that has a preview, then the
  original over a remix.
- *Duplicate artists.* Some artists have a second, tiny profile with the same name (for
  example two "Sharam"). Search and similar-artist lists hide the tiny one (under 10% of the
  fans of the bigger one), and the artist page combines both profiles' tracks, because the
  songs are often split between them. Two equally big artists with the same name are left alone.

To check these rules: `node tests/dedupe-check.mjs`.

**Routes** (the part after `#` in the address):

| Address        | Screen                |
| -------------- | --------------------- |
| `#/`           | Explore (suggestions) |
| `#/?q=sharam`  | Explore (search results for "sharam") |
| `#/artist/30`  | Artist (Deezer id 30) |
| `#/saved`      | Saved                 |

Because the screen is in the address, reload, Back and Forward all work, and an artist
page can be bookmarked.

**What's stored in your browser:** for each saved artist only its id, name, picture URL,
status (to listen / listened) and the date saved, under the key `artistExplorer.saved`.
One separate yes/no setting remembers "Hide ones I know" (`artistExplorer.hideKnown`).
Preview links are never stored: they expire after about 15 minutes, so top tracks are
fetched fresh each time an artist page opens.

## Differences from the design handoff

The look (colors, fonts, layout, copy) follows the design. These things differ on purpose,
because the data or the spec required it:

- Genre line on the artist page comes from MusicBrainz tags (Deezer has none); it's left out when unknown.
- No mini-player bar: music stops when you leave the artist page.
- Saved rows show the date saved instead of fan counts (only a few fields are stored).
- The YouTube icon opens a YouTube search for "NAME dj set" (or one specific set, if the optional key above is set up). The Spotify icon opens Spotify's search for the artist's name. Deezer has no Spotify links, and
  Spotify's own artist pages need an API key, so for common names you may need to pick the right
  result.
- A "Search" button next to the box (search runs on Enter or the button, not as you type).
- The Saved screen has no loading or error state: it reads the browser's own storage
  instantly. Corrupted data is ignored; if the browser blocks storage, a note says the
  list will be forgotten when the tab closes.
- Back/Forward use one browser history instead of a separate history per tab, and the
  back button says "Back".
