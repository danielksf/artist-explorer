// Checks the duplicate-cleaning rules: node tests/dedupe-check.mjs
import assert from "node:assert/strict";
import { uniqueSongs, uniqueArtists, describeTitle, simplify } from "../js/dedupe.js";

const t = (title_short, title_version = "", extra = {}) => ({ title_short, title_version, preview: "x", ...extra });
const names = (list) => list.map((x) => x.title_short);

// The Sharam case: "Party All The Time" under several names
assert.deepEqual(
  names(uniqueSongs([
    t("She Came Along"),
    t("PATT (Party All The Time)", "(Adam Beyer Remix)"),
    t("Party All The Time"),
    t("Party All The Time", "(2021 Remastered Edit)"),
    t("PATT", "(Edit)"),
    t("The One", "(UK Edit)"),
    t("The One (feat. Daniel Bedingfield)", "(Guetta Remix)"),
    t("Party All The Time", "(Freedom Mix)"),
  ])),
  ["She Came Along", "Party All The Time", "The One"],
);

// Prefers the original over a remix, and a version that has a preview
assert.equal(uniqueSongs([t("Song", "(Remix)"), t("Song")])[0].title_version, "");
assert.equal(uniqueSongs([t("Song", "", { preview: "" }), t("Song", "(Remix)")])[0].title_version, "(Remix)");

// A song keeps its popularity spot even when the playable version is a less popular one
const ordered = uniqueSongs([
  t("Hit", "(Radio Mix)", { preview: "" }),     // most popular version, but no preview
  t("Second"),
  t("Third"),
  t("Hit", "(Remix)"),                          // playable version, ranked last
]);
assert.deepEqual(names(ordered), ["Hit", "Second", "Third"]);
assert.equal(ordered[0].title_version, "(Remix)");

// Different songs are NOT merged
assert.equal(uniqueSongs([t("Opus"), t("Generate"), t("Pjanoo"), t("Call on Me")]).length, 4);
assert.equal(uniqueSongs([t("Intro"), t("Outro")]).length, 2);
assert.deepEqual(describeTitle("Call on Me - Radio Edit"), { main: "call on me", aliases: [] });
assert.deepEqual(describeTitle("PATT (Party All The Time)"), { main: "patt", aliases: ["party all the time"] });
assert.equal(uniqueSongs(Array.from({ length: 15 }, (_, i) => t("Song " + i))).length, 10);   // caps at 10

// Artists: tiny same-name profile is dropped; two big same-name artists are both kept
const a = (name, nb_fan) => ({ name, nb_fan });
assert.deepEqual(uniqueArtists([a("Sharam", 376), a("Sharam", 49159), a("Roger Sanchez", 50250)]).map((x) => x.nb_fan), [49159, 50250]);
assert.equal(uniqueArtists([a("Lane 8", 87260), a("Lane8", 28)]).length, 1);
assert.equal(uniqueArtists([a("Kölsch", 81015), a("Kolsch", 70000)]).length, 2);
assert.equal(simplify("Hernán Cattáneo"), "hernan cattaneo");

console.log("All duplicate-cleaning checks passed.");
