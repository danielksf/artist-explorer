// Deezer's data is messy: the same artist can have two profiles, and the same song can be
// listed many times (radio edit, remix, remaster...). These helpers tidy that up.

// "Kölsch" and "kolsch" and "Lane 8" and "Lane8" should all count as the same text.
export function simplify(text) {
  return String(text ?? "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")   // drop accents
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// ---------------------------------------------------------------- songs

// Words that describe a VERSION of a song rather than its name.
const VERSION_WORDS = /\b(remix|mix|edit|version|remaster|remastered|radio|extended|original|dub|instrumental|club|acoustic|live|feat|ft|featuring|with|vip|bootleg|rework|reprise|mono|stereo|single|album|short|long|clean|explicit|deluxe|anniversary|\d{4})\b/i;

// Split a title into its main name and any extra names hidden in brackets:
//   "PATT (Party All The Time)"   -> main "patt",  aliases ["party all the time"]
//   "The One (feat. Daniel B.)"   -> main "the one", aliases []   (feat. is a version note)
//   "Call on Me - Radio Edit"     -> main "call on me"
export function describeTitle(title) {
  let rest = String(title ?? "");
  rest = rest.replace(/\s+-\s+[^-]*$/, (suffix) => (VERSION_WORDS.test(suffix) ? "" : suffix));
  const aliases = [];
  rest = rest.replace(/[(\[]([^)\]]*)[)\]]/g, (_, inner) => {
    if (!VERSION_WORDS.test(inner) && simplify(inner)) aliases.push(simplify(inner));
    return " ";
  });
  return { main: simplify(rest) || simplify(title), aliases };
}

// Are these two tracks the same song?
// Yes if the main names match, or if one's main name is an alias of the other.
function sameSong(a, b) {
  return a.main === b.main || a.aliases.includes(b.main) || b.aliases.includes(a.main);
}

// Keep ONE entry per song, in the original (popularity) order, and return the first `max`.
// For each song we prefer: a version with a preview, then the plain original (no version
// note), then whichever Deezer ranked higher.
export function uniqueSongs(tracks, max = 10) {
  const info = tracks.map((t) => describeTitle(t.title_short || t.title));

  // Group connected tracks (a "union-find": every track points to the group it belongs to).
  const parent = tracks.map((_, i) => i);
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < tracks.length; i++) {
    for (let j = i + 1; j < tracks.length; j++) {
      if (sameSong(info[i], info[j])) parent[root(j)] = root(i);
    }
  }

  const groups = new Map();
  tracks.forEach((_, i) => {
    const r = root(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(i);
  });

  const picked = [];
  for (const members of groups.values()) {
    const place = Math.min(...members);    // a song keeps the spot of its MOST popular version
    // The song's real name is the main title most of its versions share.
    const votes = new Map();
    members.forEach((i) => votes.set(info[i].main, (votes.get(info[i].main) || 0) + 1));
    const name = [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];

    const score = (i) => [
      tracks[i].preview ? 0 : 1,
      info[i].main === name ? 0 : 1,
      tracks[i].title_version ? 1 : 0,
      i,
    ];
    members.sort((x, y) => {
      const a = score(x), b = score(y);
      for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] - b[k];
      return 0;
    });
    picked.push({ place, index: members[0] });
  }
  return picked.sort((a, b) => a.place - b.place).slice(0, max).map((p) => tracks[p.index]);
}

export const byPopularity = (a, b) => (b.rank || 0) - (a.rank || 0);

// ---------------------------------------------------------------- artists

// Two profiles are "the same artist" if their names match once simplified AND one is tiny
// next to the other (under 10% of the fans). That's the usual sign of a stray duplicate
// profile. Two equally big artists who share a name are left alone.
export function isSameArtist(a, b) {
  const key = (artist) => simplify(artist.name).replace(/ /g, "");   // "Lane 8" = "Lane8"
  if (key(a) !== key(b)) return false;
  const big = Math.max(a.nb_fan || 0, b.nb_fan || 0);
  const small = Math.min(a.nb_fan || 0, b.nb_fan || 0);
  return small < big * 0.1;
}

// Drop the tiny duplicate profiles from a list of artists.
export function uniqueArtists(artists) {
  return artists.filter((artist, index) =>
    !artists.some((other, j) => j !== index && isSameArtist(artist, other) && (other.nb_fan || 0) > (artist.nb_fan || 0)));
}
