import test from "node:test";
import assert from "node:assert/strict";
import { lorem } from "../tools/index.js";

const run = (count, unit, start = true, html = false) => lorem.run({ count: String(count), unit, start, html });

test("writes the amount asked for", () => {
  assert.equal(run(1, "words"), "lorem");
  assert.equal(run(500, "words").split(" ").length, 500);
  assert.equal(run(40, "sentences").match(/\./g).length, 40);
  assert.equal(run(12, "paragraphs").split("\n\n").length, 12);
  assert.equal(run(3, "paragraphs", true, true).match(/^<p>.*<\/p>$/gm).length, 3);
});

test("starts as usual only when asked", () => {
  assert.match(run(2, "paragraphs"), /^Lorem ipsum dolor sit amet, consectetur adipiscing elit\. /);
  assert.ok(!run(1, "paragraphs", false).startsWith("Lorem ipsum dolor sit amet"));
});

test("never repeats a word at once and keeps sentences tidy", () => {
  const text = run(200, "paragraphs");
  assert.doesNotMatch(text, /\b(\w+),? \1\b/i);
  assert.doesNotMatch(text, /,,|,\.| {2}|undefined/);
});

test("rejects amounts out of range", () => {
  for (const n of ["", "0", "-1", "1.5", "201"]) assert.throws(() => run(n, "paragraphs"), /1 to 200/);
});
