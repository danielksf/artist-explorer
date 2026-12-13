// Checks for backup export/import. Run: node tests/storage-check.mjs  (no browser needed)
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { getSaved, saveArtist, setStatus, exportSaved, importSaved } = await import("../js/storage.js");

saveArtist({ id: 1, name: "One", picture: "p1" });
saveArtist({ id: 2, name: "Two", picture: "p2" });
setStatus(2, "listened");
const backup = exportSaved();
assert.equal(JSON.parse(backup).app, "follow-the-sound");
assert.equal(JSON.parse(backup).saved.length, 2);

// Restore into an empty browser.
store.clear();
assert.deepEqual(importSaved(backup), { added: 2, skipped: 0 });
assert.equal(getSaved().length, 2);
assert.equal(getSaved().find((e) => e.id === 2).status, "listened");

// Importing again changes nothing.
assert.deepEqual(importSaved(backup), { added: 0, skipped: 2 });
assert.equal(getSaved().length, 2);

// Existing entries win; new ones are added; junk entries are skipped.
setStatus(1, "listened");
const mixed = JSON.stringify({ saved: [{ id: 1, name: "One", picture: "", status: "to-listen" }, { id: 3, name: "Three" }, { id: "x" }, null, { id: 4, name: "" }] });
assert.deepEqual(importSaved(mixed), { added: 1, skipped: 4 });
assert.equal(getSaved().find((e) => e.id === 1).status, "listened");
assert.equal(getSaved().length, 3);

// A bare list also works; garbage is refused without touching the list.
assert.deepEqual(importSaved(JSON.stringify([{ id: 9, name: "Nine" }])), { added: 1, skipped: 0 });
const before = JSON.stringify(getSaved());
for (const bad of ["not json", "{}", '{"saved": 5}', "", "[1,2", "x".repeat(2_100_000)]) assert.ok(importSaved(bad).error, `should refuse: ${bad.slice(0, 15)}`);
assert.ok(importSaved(JSON.stringify({ saved: Array.from({ length: 5001 }, (_, i) => ({ id: i + 1, name: "a" })) })).error);
assert.equal(JSON.stringify(getSaved()), before);
// Script-ish names are just text (the screen escapes them).
assert.equal(importSaved(JSON.stringify([{ id: 77, name: "<img src=x onerror=alert(1)>" }])).added, 1);
console.log("All backup checks passed.");
