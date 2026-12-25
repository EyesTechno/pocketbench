import test from "node:test";
import assert from "node:assert/strict";
import { slug } from "../tools/index.js";

const run = (text, more) => slug.run({ text, separator: "-", max: "0", ascii: true, ...more });

test("writes plain names", () => {
  assert.equal(run("  ¿Cómo está el Café? -- What's new_2.0 "), "como-esta-el-cafe-whats-new-2-0");
  assert.equal(run("Straße Łódź Ærø İstanbul ﬁne x² ȷ"), "strasse-lodz-aero-istanbul-fine-x2");
  assert.equal(run("One two\n\nThree", { separator: "_" }), "one_two\n\nthree");
});

test("keeps other alphabets when asked", () => {
  assert.equal(run("Привет, мир! Ñandú हिन्दी", { ascii: false }), "привет-мир-ñandú-हिन्दी");
  assert.throws(() => run("Привет"), /no letters a to z/);
  assert.throws(() => run("!!"), /at least one letter/);
});

test("cuts between words", () => {
  assert.equal(run("one two three", { max: "8" }), "one-two");
  assert.equal(run("one two three", { max: "7" }), "one-two");
  assert.equal(run("extraordinary", { max: "5" }), "extra");
  assert.equal(run("𝒳𝒴𝒵", { max: "3", ascii: false }), "𝒳");
  assert.throws(() => run("a", { max: "-1" }), /whole number/);
});
