// Picks which "similar artists" to show: a random handful that mixes well-known and
// lesser-known names, so the grid isn't only the famous ones.
//
// The pool is sorted by fans and cut into three equal groups (popular, middle, obscure).
// We take about the same number from each group (any left-over goes to the popular group
// first), at random, and show them in random order.
//
// `key(artist)` gives each artist a fixed random number (0 to 1). Using the same numbers
// each time means redrawing the grid (e.g. toggling "Hide ones I know") doesn't reshuffle it.

export function pickMix(artists, count, key) {
  const byKey = (a, b) => key(a) - key(b);
  if (artists.length <= count) return [...artists].sort(byKey);

  const sorted = [...artists].sort((a, b) => (b.nb_fan || 0) - (a.nb_fan || 0));
  const size = Math.ceil(sorted.length / 3);
  const groups = [sorted.slice(0, size), sorted.slice(size, size * 2), sorted.slice(size * 2)]
    .map((group) => group.sort(byKey));

  const quota = [0, 0, 0];
  let left = count;
  for (let round = 0; left > 0; round++) {          // hand out places one at a time: popular, middle, obscure, popular...
    const i = round % 3;
    if (quota[i] < groups[i].length) { quota[i]++; left--; }
    if (round > count * 3) break;                   // safety: nothing left to give out
  }
  return groups.flatMap((group, i) => group.slice(0, quota[i])).sort(byKey);
}
