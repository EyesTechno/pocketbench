import test from "node:test";
import assert from "node:assert/strict";
import { json } from "../tools/index.js";

test("formats and compacts", () => {
  assert.equal(json.run({ text: '{"a":[1]}', indent: "2" }), '{\n  "a": [\n    1\n  ]\n}');
  assert.equal(json.run({ text: '{ "a" : [ 1 ] }', indent: "0" }), '{"a":[1]}');
});

test("explains invalid JSON", () => {
  assert.throws(() => json.run({ text: "{a}", indent: "2" }), /Not valid JSON/);
});
