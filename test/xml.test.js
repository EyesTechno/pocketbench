import test from "node:test";
import assert from "node:assert/strict";
import { xml } from "../tools/index.js";

const run = (text, indent = "2") => xml.run({ text, indent });

test("indents and compacts", () => {
  const text = `<?xml version="1.0"?>\n<!DOCTYPE a [<!ENTITY x "]>">]><a  k = "1>2"\n b='"'><!-- hi --><b><c/><d></d></b>  <e>x</e></a>`;
  assert.equal(run(text), `<?xml version="1.0"?>\n<!DOCTYPE a [<!ENTITY x "]>">]>\n<a k="1>2" b='"'>\n  <!-- hi -->\n  <b>\n    <c/>\n    <d/>\n  </b>\n  <e>x</e>\n</a>`);
  assert.equal(run(run(text), "0"), `<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x "]>">]><a k="1>2" b='"'><!-- hi --><b><c/><d/></b><e>x</e></a>`);
  assert.equal(run(run(text, "4")), run(text));
});

test("does not touch text or its spaces", () => {
  for (const text of ["<p>Hello <b>big</b> <i>world</i>\n</p>", "<p><![CDATA[ <x> ]]> <b/></p>", "<p> </p>", '<p xml:space="preserve"> <b/> </p>', "<ñ:día>&amp; ü</ñ:día>"]) for (const indent of ["2", "0"]) assert.equal(run(text, indent), text);
  assert.equal(run("<a><p>x <b>y</b></p></a>"), "<a>\n  <p>x <b>y</b></p>\n</a>");
});

test("explains what is wrong and where", () => {
  for (const [text, error] of [["<a>\n<b></a>", /Line 2: <\/a> closes <b>, opened on line 2/], ["<a>", /<a>, opened on line 1, never closes/], ["<a></a></b>", /<\/b> was never opened/], ["<a>\n<b x=1/></a>", /Line 2: this tag is not valid: <b x=1/], ["<a/><b/>", /one main element/], ["hello", /one main element/], ["<a>1 < 2</a>", /not valid/], ["<a><!-- x</a>", /not valid/]]) assert.throws(() => run(text), error, text);
});

test("copes with long and broken documents", () => {
  const items = '<i a="1">x</i>'.repeat(50000);
  assert.equal(run(`<a>${items}</a>`).split("\n").length, 50002);
  assert.throws(() => run(`<a${' b="1"'.repeat(20000)}`), /not valid/);
});
