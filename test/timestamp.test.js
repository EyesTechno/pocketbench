import test from "node:test";
import assert from "node:assert/strict";
import { timestamp } from "../tools/index.js";

const values = (text) => timestamp.run({ text }).map((r) => r.value);

test("reads seconds, milliseconds and dates", () => {
  const same = ["2023-11-14T22:13:20.000Z", "1700000000", "1700000000000"];
  for (const text of ["1700000000", "1700000000000", "2023-11-14T22:13:20Z"]) assert.deepEqual(values(text), same);
  assert.equal(values("0")[0], "1970-01-01T00:00:00.000Z");
});

test("rejects anything else", () => {
  for (const text of ["hello", "99999999999999999999"]) assert.throws(() => values(text), /Type a timestamp/);
});
