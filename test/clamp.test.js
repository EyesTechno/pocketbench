import test from "node:test";
import assert from "node:assert/strict";
import { clamp } from "../tools/index.js";

const run = (low, high, from = "320", to = "1280", root = "16") =>
  clamp.run({ low, high, from, to, root }).map((r) => r.value);

test("writes the clamp", () => {
  assert.equal(run("16", "32")[0], "clamp(1rem, 0.6667rem + 1.6667vw, 2rem)");
  assert.equal(run("16", "32", "400", "1200")[0], "clamp(1rem, 0.5rem + 2vw, 2rem)");
  assert.equal(run("10", "20", "400", "1200", "10")[0], "clamp(1rem, 0.5rem + 1.25vw, 2rem)");
});

test("handles sizes that shrink, stay or are negative", () => {
  assert.equal(run("32", "16", "400", "1200")[0], "clamp(1rem, 2.5rem - 2vw, 2rem)");
  assert.equal(run("16", "16")[0], "1rem");
  assert.equal(run("-16", "0", "400", "1200")[0], "clamp(-1rem, -1.5rem + 2vw, 0rem)");
});

test("shows the size at each width", () => {
  const table = run("16", "32", "400", "1200")[1];
  for (const line of [/^320px +16px$/m, /^400px +16px$/m, /^1200px +32px$/m, /^1920px +32px$/m]) {
    assert.match(table, line);
  }
});

test("rejects missing numbers and swapped screens", () => {
  assert.throws(() => run("", "32"), /every number/);
  assert.throws(() => run("16", "32", "1200", "400"), /wider/);
  assert.throws(() => run("16", "32", "400", "1200", "0"), /wider|every/);
});
