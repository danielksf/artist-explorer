// Checks for the genre tidy-up (no internet needed). Run: node tests/lookups-check.mjs
import assert from "node:assert/strict";
import { pickGenres, genresFromSearch, simplify } from "../netlify/lib/lookups.mjs";

const tag = (name, count) => ({ name, count });

// Specific styles win over broad ones, most-voted first, at most 3.
assert.deepEqual(pickGenres([tag("electronic", 9), tag("melodic techno", 5), tag("progressive house", 4), tag("german", 3), tag("techno", 2), tag("house", 1)]),
  ["melodic techno", "progressive house", "techno"]);
// Only broad tags: show "electronic" rather than nothing.
assert.deepEqual(pickGenres([tag("electronic", 3), tag("dj", 2), tag("male", 1)]), ["electronic"]);
// Nothing useful.
assert.deepEqual(pickGenres([tag("seen live", 4)]), []);
assert.deepEqual(pickGenres([]), []);
assert.deepEqual(pickGenres(undefined), []);
assert.deepEqual(pickGenres([tag("x".repeat(40), 5), { nope: true }, null]), []);
// Duplicates / case.
assert.deepEqual(pickGenres([tag("Techno", 3), tag("techno", 2)]), ["techno"]);

// Exact-name matching: "Dixon" must not become "Willie Dixon".
const answer = { artists: [{ name: "Willie Dixon", score: 100, tags: [tag("blues", 9)] }, { name: "Dixon", score: 100, tags: [tag("deep house", 4)] }] };
assert.deepEqual(genresFromSearch(answer, "Dixon"), ["deep house"]);
assert.deepEqual(genresFromSearch({ artists: [{ name: "Willie Dixon", score: 100, tags: [tag("blues", 9)] }] }, "Dixon"), []);
// Low score, accents and spacing.
assert.deepEqual(genresFromSearch({ artists: [{ name: "Dixon", score: 50, tags: [tag("house", 4)] }] }, "Dixon"), []);
assert.deepEqual(genresFromSearch({ artists: [{ name: "Âme", score: 100, tags: [tag("minimal", 2)] }] }, "âme"), ["minimal"]);
assert.deepEqual(genresFromSearch({ artists: [{ name: "Ame", score: 100, tags: [tag("hip hop", 2)] }] }, "Âme"), []);
assert.equal(simplify("Lane 8"), simplify("Lane8"));
// First exact match without tags is skipped in favour of a later one that has tags.
assert.deepEqual(genresFromSearch({ artists: [{ name: "Sasha", score: 100 }, { name: "Sasha", score: 95, tags: [tag("progressive house", 7)] }] }, "Sasha"), ["progressive house"]);
assert.deepEqual(genresFromSearch(null, "x"), []);
console.log("All genre lookup checks passed.");
