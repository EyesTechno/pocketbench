import test from "node:test";
import assert from "node:assert/strict";
import { slug } from "../tools/index.js";

const run = (text, more) => slug.run({ text, separator: "-", max: "0", ascii: true, ...more });

test("writes plain names", () => {
  assert.equal(run("  ¿Cómo está el Café? -- What's new_2.0 "), "como-esta-el-cafe-whats-new-2-0");
  assert.equal(run("Straße Łódź Ærø İstanbul ﬁne x² ȷ"), "strasse-lodz-aero-istanbul-fine-x2");
  assert.equal(run("One two\n\nThree", { separator: "_" }), "one_two\n\nthree");
});

test("does not lose the letters of other languages with this alphabet", () => {
  assert.equal(run("Əliyev Ŧođđi Ƙasa Ɓera Ƴanci Ɗaki"), "eliyev-toddi-kasa-bera-yanci-daki");
  assert.equal(run("Ƒe Ɣe Ɖe Ɛ Ɔ Ʋu ĸ"), "fe-ge-de-e-o-vu-q");
  // The same as before, in capital letters.
  assert.equal(run("STRAẞE ŁÓDŹ ÆRØ ŒUVRE ÐORÐE ĦAL Ŋ ÞÓR"), "strasse-lodz-aero-oeuvre-dorde-hal-n-thor");
});

test("does not cut a word where it has a sign inside", () => {
  assert.equal(
    run("Donau\u00addampf\u00adschiff col·lecció COL·LEGI Hawaiʻi l’Oréal"),
    "donaudampfschiff-colleccio-collegi-hawaii-loreal",
  );
  assert.equal(run("می\u200cخواهم donau\u00addampf", { ascii: false }), "میخواهم-donaudampf");
  assert.equal(run("News · Sport A·B"), "news-sport-a-b");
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
