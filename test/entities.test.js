import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { LATER_NAMES } from "../tools/entity-names.js";
import { entities, shareTags } from "../tools/index.js";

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
  assert.equal(decode("a & b &nope; &constructor; &"), "a & b &nope; &constructor; &");
});

test("decodes what it escapes", () => {
  const text = Array.from({ length: 0x2700 }, (_, i) => String.fromCharCode(i)).join("") + "🎉";
  for (const all of [true, false]) assert.equal(decode(encode(text, all)), text);
});

test("reads every name that HTML 5 added", () => {
  assert.equal(decode("&check;&colon;&lbrace;&period;&NewLine;&Hscr;&nvlt;&fjlig;"), "✓:{.\nℋ<⃒fj");
  const names = LATER_NAMES.trim()
    .split(/\s+/)
    .flatMap((run) => run.split(":")[1].split(","));
  assert.equal(names.length, 1872);
  const list = names.map((name) => `${name}=${decode(`&${name};`)}`).sort();
  // Of the same list, made from entities.json of the HTML standard.
  const expected = "531444fa6b2c078a86f78fa607d6cdffa024840f27bd03385e919720beb7e135";
  assert.equal(createHash("sha256").update(list.join("\n")).digest("hex"), expected);
});

test("reads the oldest names and the codes without their semicolon", () => {
  assert.equal(decode("&copy 2026, R&ampD, &AMP, &notit; &frac12x &#233 &#xe9g"), "© 2026, R&D, &, ¬it; ½x é ég");
  assert.equal(decode("&check &alpha &hellip"), "&check &alpha &hellip");
});

test("does not break the address in an attribute", async () => {
  const html = '<title>R&ampD</title><meta property="og:url" content="https://a.com/?a=1&copy=2&section=3&amp;b=4&lt">';
  const parts = await shareTags.run({ mode: "check", html }, "en");
  const values = parts.map(({ value }) => value);
  assert.ok(values.join("\n").includes('"https://a.com/?a=1&amp;copy=2&amp;section=3&amp;b=4&lt;"'));
});
