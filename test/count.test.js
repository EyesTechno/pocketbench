import test from "node:test";
import assert from "node:assert/strict";
import { count } from "../tools/index.js";

const run = (text) => count.run({ text }).map((r) => Number(r.value));

test("counts each unit", () => {
  assert.deepEqual(run("abc"), [3, 1, 1, 3, 3, 3]);
  assert.deepEqual(run("👨‍👩‍👧"), [1, 0, 1, 18, 5, 8]);
  assert.deepEqual(run("e\u0301 ñ"), [3, 2, 1, 6, 4, 4]);
  assert.deepEqual(run("don't stop\r\n3.5 km\n"), [18, 4, 3, 19, 19, 19]);
  assert.deepEqual(run(""), [0, 0, 0, 0, 0, 0]);
});

test("counts words in languages without spaces", () => {
  assert.ok(run("今日は天気がいい")[1] > 2);
});
