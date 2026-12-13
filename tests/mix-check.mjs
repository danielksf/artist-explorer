// Quick checks for the similar-artists mix. Run: node tests/mix-check.mjs
import assert from "node:assert/strict";
import { pickMix } from "../js/mix.js";

const pool = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, nb_fan: (50 - i) * 1000 }));   // id 1 = most popular
const rand = () => { const m = new Map(pool.map((a) => [a.id, Math.random()])); return (a) => m.get(a.id); };

for (let run = 0; run < 200; run++) {
  const picked = pickMix(pool, 10, rand());
  assert.equal(picked.length, 10);
  assert.equal(new Set(picked.map((a) => a.id)).size, 10, "no repeats");
  const top = picked.filter((a) => a.id <= 17).length, mid = picked.filter((a) => a.id > 17 && a.id <= 34).length, low = picked.filter((a) => a.id > 34).length;
  assert.ok(top >= 3 && mid >= 3 && low >= 3, `mix ${top}/${mid}/${low}`);
}
// stable with the same keys
const k = rand();
assert.deepEqual(pickMix(pool, 10, k).map((a) => a.id), pickMix(pool, 10, k).map((a) => a.id));
// different between runs
const a = pickMix(pool, 10, rand()).map((x) => x.id).join(), b = pickMix(pool, 10, rand()).map((x) => x.id).join();
assert.notEqual(a, b);
// small pools: everything, no crash
assert.equal(pickMix(pool.slice(0, 4), 10, rand()).length, 4);
assert.equal(pickMix([], 10, rand()).length, 0);
assert.equal(pickMix(pool.slice(0, 11), 10, rand()).length, 10);
console.log("All similar-artist mix checks passed.");
