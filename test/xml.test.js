import test from "node:test";
import assert from "node:assert/strict";
import { xml } from "../tools/index.js";

const run = (text, indent = "2") => xml.run({ text, indent });

test("indents and compacts", () => {
  const text = [
    '<?xml version="1.0"?>',
    '<!DOCTYPE a [<!ENTITY x "]>">]><a  k = "1>2"',
    ` b='"'><!-- hi --><b><c/><d></d></b>  <e>x</e></a>`,
  ].join("\n");
  assert.equal(
    run(text),
    [
      '<?xml version="1.0"?>',
      '<!DOCTYPE a [<!ENTITY x "]>">]>',
      `<a k="1>2" b='"'>`,
      "  <!-- hi -->",
      "  <b>",
      "    <c/>",
      "    <d/>",
      "  </b>",
      "  <e>x</e>",
      "</a>",
    ].join("\n"),
  );
  assert.equal(
    run(run(text), "0"),
    `<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x "]>">]><a k="1>2" b='"'><!-- hi --><b><c/><d/></b><e>x</e></a>`,
  );
  assert.equal(run(run(text, "4")), run(text));
});

test("does not touch text or its spaces", () => {
  for (const text of [
    "<p>Hello <b>big</b> <i>world</i>\n</p>",
    "<p><![CDATA[ <x> ]]> <b/></p>",
    "<p> </p>",
    '<p xml:space="preserve"> <b/> </p>',
    "<ñ:día>&amp; ü</ñ:día>",
  ]) {
    for (const indent of ["2", "0"]) assert.equal(run(text, indent), text);
  }
  assert.equal(run("<a><p>x <b>y</b></p></a>"), "<a>\n  <p>x <b>y</b></p>\n</a>");
});

test("explains what is wrong and where", () => {
  for (const [text, error] of [
    ["<a>\n<b></a>", /Line 2: <\/a> closes <b>, opened on line 2/],
    ["<a>", /<a>, opened on line 1, never closes/],
    ["<a></a></b>", /<\/b> was never opened/],
    ["<a>\n<b x=1/></a>", /Line 2: this tag is not valid: <b x=1/],
    ["<a/><b/>", /one main element/],
    ["hello", /one main element/],
    ["<a>1 < 2</a>", /not valid/],
    ["<a><!-- x</a>", /not valid/],
  ]) {
    assert.throws(() => run(text), error, text);
  }
});

test("finds what an XML reader rejects", () => {
  for (const [text, error] of [
    ["<a>\nR&D</a>", /Line 2: write & as &amp;/],
    ["<a>&copy 1</a>", /write & as/],
    ['<a b="x&y"/>', /write & as/],
    ["<a>&nbsp;</a>", /does not know &nbsp;/],
    ["<a>&#0;</a>", /does not know &#0;/],
    ["<a>&#xD800;</a>", /does not know/],
    ['<a b="1" c="2" b="3"/>', /attribute b twice/],
    ["<a>]]></a>", /\]\]&gt;/],
    ["<a><!-- a -- b --></a>", /cannot contain --/],
    ["<a>\n\x01</a>", /Line 2: .*U\+0001/],
  ]) {
    assert.throws(() => run(text), error, text);
  }
  for (const text of [
    "<a>&amp;&lt;&#233;&#x1F389;</a>",
    "<a><![CDATA[R&D ]]></a>",
    "<a><!-- R&D - --></a>",
    '<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>',
    "<a>🎉\u0085</a>",
  ]) {
    assert.ok(run(text), text);
  }
  assert.throws(() => run(`<a>${"&".repeat(200000)}</a>`), /write & as/);
});

test("copes with long and broken documents", () => {
  const items = '<i a="1">x</i>'.repeat(50000);
  assert.equal(run(`<a>${items}</a>`).split("\n").length, 50002);
  assert.throws(() => run(`<a${' b="1"'.repeat(20000)}`), /not valid/);
});

test("reads a DOCTYPE that has comments with an apostrophe", () => {
  for (const inside of ["<!-- don't ]> --><!ELEMENT a ANY>", "<?php it's ?>"]) {
    const text = `<!DOCTYPE a [${inside}]><a/>`;
    assert.equal(run(text, "0"), text);
  }
  assert.throws(() => run(`<!DOCTYPE a [${"<!-- b --><?c?>".repeat(2000)}`), /not valid/);
});

test("wants the declaration and the DOCTYPE in their place", () => {
  for (const [text, error] of [
    ["<!-- a -->\n<?xml version='1.0'?><a/>", /Line 2: <\?xml ... \?> can only be at the very start/],
    ["<a><?xml version='1.0'?></a>", /can only be at the very start/],
    ["<?xml encoding='utf-8'?><a/>", /this declaration is not valid/],
    ["<?xml version='1.0' standalone='true'?><a/>", /this declaration is not valid/],
    ["<a/>\n<!DOCTYPE a>", /Line 2: the DOCTYPE goes before/],
    ["<a><!DOCTYPE a></a>", /the DOCTYPE goes before/],
  ]) {
    assert.throws(() => run(text), error, text);
  }
  for (const text of [
    `<?xml version="1.0" encoding='UTF-8' standalone="yes" ?><a/>`,
    "<?xml-stylesheet href='a.xsl'?><a/>",
    "<?xml version='1.0'?><!DOCTYPE a><a/>",
  ]) {
    assert.equal(run(text, "0"), text);
  }
});

test("counts the empty lines at the start", () => {
  assert.throws(() => run("\n \n<a>\n<b></a>"), /Line 4: <\/a> closes <b>, opened on line 4/);
});
