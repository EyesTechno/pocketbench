import test from "node:test";
import assert from "node:assert/strict";
import { unicode } from "../tools/index.js";

const run = (text) =>
  Object.fromEntries(unicode.run({ text }).map(({ label, value }) => [label.en.split(" (")[0].split(":")[0], value]));

test("describes each character", () => {
  assert.equal(
    run("Añ €\n🎉\u0301\ud83c")
      ["Each character"].split("\n")
      .map((l) => l.replace(/\s+/g, " "))
      .join("|"),
    "U+0041 Lu 41 A|U+00F1 Ll C3 B1 ñ|U+0020 Zs 20 SPACE|U+20AC Sc E2 82 AC €|U+000A Cc 0A LF|U+1F389 So F0 " +
      "9F 8E 89 🎉|U+0301 Mn CC 81 ◌\u0301|U+D83C Cs ?",
  );
});

test("finds hidden characters and removes them", () => {
  const out = run("\ufeffa\u200bb\n\u202ec\u00a0d\u00ad");
  assert.equal(
    out["Hidden characters"],
    "1:1  U+FEFF  BOM\n1:3  U+200B  ZWSP\n2:1  U+202E  RLO\n2:3  U+00A0  NBSP\n2:5  U+00AD  SOFT HYPHEN",
  );
  assert.equal(out["Text without hidden characters"], "ab\nc d");
  assert.match(run("hi\u{e0068}\u{e0069}")["Hidden characters"], /1:3  U\+E0068  TAG h\n1:4  U\+E0069  TAG i/);
});

test("leaves emoji and joining scripts alone", () => {
  for (const text of ["👨‍👩‍👧 ❤️ 1️⃣ 👩🏽‍💻 🏳️‍🌈 🏴󠁧󠁢󠁳󠁣󠁴󠁿", "می‌خواهم", "क्‍ष", "a\tb\r\nc"]) {
    assert.equal(run(text)["Hidden characters"], undefined, text);
  }
  assert.match(run("a\u200db")["Hidden characters"], /ZWJ/);
  assert.match(run("🏴󠁧󠁢󠁿\u{e0061}")["Hidden characters"], /^1:5  U\+E0061  TAG a$/);
});

test("finds letters from another alphabet", () => {
  assert.equal(run("p\u0430ypal привет hello")["Words that mix alphabets"], "p\u0430ypal: Cyrillic \u0430 U+0430");
  assert.equal(run("привет ñandú")["Words that mix alphabets"], undefined);
});

test("composes accents and limits long lists", () => {
  assert.equal(run("e\u0301")["Composed form"], "é");
  const out = run("\u200b".repeat(5000));
  assert.match(out["Each character"], /\n… \+4000$/);
  assert.match(out["Hidden characters"], /\n… \+4000$/);
});
