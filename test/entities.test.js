import test from "node:test";
import assert from "node:assert/strict";
import { entities } from "../tools/index.js";

const encode = (text, all = false) => entities.run({ text, mode: "encode", all });
const decode = (text) => entities.run({ text, mode: "decode" });

test("escapes what HTML needs, or everything", () => {
  assert.equal(encode(`<a b="c">'é' & co</a>`), "&lt;a b=&quot;c&quot;&gt;&#39;é&#39; &amp; co&lt;/a&gt;");
  assert.equal(encode("é € 🎉 ž\u00a0", true), "&eacute; &euro; &#x1F389; &#x17E;&nbsp;");
  assert.throws(() => encode("\ud83c", true), /half of a character/);
});

test("reads names and codes", () => {
  assert.equal(
    decode("&lt;&eacute;&Eacute;&euro;&hellip;&apos;&#39;&#x1F389;&#X41;&thetasym;&yuml;&diams;&spades;&rarr;"),
    "<éÉ€…''🎉Aϑÿ♦♠→",
  );
  assert.equal(decode("&amp;lt;"), "&lt;");
  assert.equal(decode("&#150;&#x80;&#0;&#xD800;&#99999999999;"), "–€\ufffd\ufffd\ufffd");
  assert.equal(decode("a & b &nope; &constructor; &amp"), "a & b &nope; &constructor; &amp");
});

test("decodes what it escapes", () => {
  const text = Array.from({ length: 0x2700 }, (_, i) => String.fromCharCode(i)).join("") + "🎉";
  for (const all of [true, false]) assert.equal(decode(encode(text, all)), text);
});
