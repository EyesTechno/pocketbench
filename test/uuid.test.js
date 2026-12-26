import test from "node:test";
import assert from "node:assert/strict";
import { uuid } from "../tools/index.js";

const make = (version, count = "1") => uuid.run({ version, count }).split("\n");

test("creates unique v4 UUIDs", () => {
  const list = make("4", "1000");
  assert.equal(new Set(list).size, 1000);
  for (const id of list) assert.match(id, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
});

test("creates v7 UUIDs that carry the time and are in order", () => {
  const before = Date.now();
  const list = make("7", "1000");
  const after = Date.now();
  assert.deepEqual(list, [...new Set(list)].sort());
  for (const id of list) {
    assert.match(id, /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    const time = parseInt(id.replace("-", "").slice(0, 12), 16);
    assert.ok(time >= before && time <= after);
  }
});

test("rejects an impossible count", () => {
  for (const count of ["", "0", "-1", "1.5", "1001"]) assert.throws(() => make("4", count), /1 to 1000/);
});
