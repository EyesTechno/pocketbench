import test from "node:test";
import assert from "node:assert/strict";
import { bezier } from "../tools/index.js";

const run = (text) => bezier.run({ text }).map((r) => r.value);

test("reads numbers and keywords", () => {
  assert.equal(run("ease")[0], "cubic-bezier(0.25, 0.1, 0.25, 1)");
  for (const text of [
    "cubic-bezier(.34, 1.56, .64, 1)",
    ".34,1.56,.64,1",
    "0.34 1.56 0.64 1",
    "CUBIC-BEZIER(0.34,1.56,0.64,1);",
  ]) {
    assert.equal(run(text)[0], "cubic-bezier(0.34, 1.56, 0.64, 1)");
  }
});

test("follows the curve", () => {
  const at = (text, percent) => Number(run(text)[1].match(new RegExp(`^ *${percent}%  (.*)%`, "m"))[1]);
  for (const p of [0, 30, 70, 100]) assert.equal(at("linear", p), p);
  assert.equal(at("ease-in-out", 50), 50);
  assert.equal(at("ease", 50), 80.2); // The value browsers use.
  assert.ok(at("0.34, 1.56, 0.64, 1", 70) > 100);
});

test("rejects anything else", () => {
  for (const text of ["bounce", "1, 2, 3", "0,0,1,1,1", "0,,1,1", "cubic-bezier(0,0,1", "constructor"]) {
    assert.throws(() => run(text), /four numbers/, text);
  }
  assert.throws(() => run("-0.1, 0, 1, 1"), /between 0 and 1/);
});
