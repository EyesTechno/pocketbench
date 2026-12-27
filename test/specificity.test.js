import test from "node:test";
import assert from "node:assert/strict";
import { specificity } from "../tools/index.js";

const run = (text) => specificity.run({ text })[0].value;

const of = (text) =>
  run(text)
    .match(/^\((.*?)\)/)[1]
    .replace(/, /g, "");

test("matches the examples in the Selectors 4 specification", () => {
  const known = {
    "*": "000",
    li: "001",
    "ul li": "002",
    "ul ol+li": "003",
    "h1 + *[rel=up]": "011",
    "ul ol li.red": "013",
    "li.red.level": "021",
    "#x34y": "100",
    "#s12:not(foo)": "101",
    ".foo :is(.bar, #baz)": "110",
    ":is(em, #foo)": "100",
    ".qux:where(em, #foo#bar#baz)": "010",
    ":nth-child(even of li, .item)": "020",
    ":not(em, strong#foo)": "101",
  };
  for (const [text, value] of Object.entries(known)) assert.equal(of(text), value, text);
});

test("reads every kind of selector", () => {
  const known = {
    "a:hover": "011",
    "a::before": "002",
    "a:before": "002",
    "p:nth-child(2n + 1)": "011",
    "p:lang(en)": "011",
    '[title="a, b)"]': "010",
    ".sm\\:flex": "010",
    "#\\31 23": "100",
    "svg|rect": "001",
    "::slotted(span.a)": "012",
    ":host(.dark)": "020",
    "a:has(> img)": "002",
    "a>b~c": "003",
    ñandú: "001",
    "A:HOVER": "011",
    "my-tag": "001",
    ":where(:is(#a))": "000",
  };
  for (const [text, value] of Object.entries(known)) assert.equal(of(text), value, text);
});

test("sorts by strength, and the last one first in a tie", () => {
  assert.equal(run("a, #b\n.c\n.d {"), "(1, 0, 0)   #b\n(0, 1, 0)   .d\n(0, 1, 0)   .c\n(0, 0, 1)   a");
});

test("rejects broken selectors", () => {
  for (const text of [
    "a >",
    "a,,b",
    ":is(a",
    "a)",
    ".",
    "#",
    "[a",
    "a > > b",
    "12px",
    "a::",
    "a, , b",
    "&.b",
    "/* a */",
    ":is()",
    ":lang(en",
  ]) {
    assert.throws(
      () => run(text),
      (e) => !!e.text,
      text,
    );
  }
  assert.throws(() => run(":is(".repeat(5000)), /nested too deeply/);
});

test("stays fast with long input", () => {
  const start = performance.now();
  run(".a ".repeat(50000));
  assert.throws(() => run('["'.repeat(20000)));
  assert.ok(performance.now() - start < 3000);
});

test("gives no weight to a view transition with any name", () => {
  assert.equal(of("::view-transition-group(*)"), "000");
  assert.equal(of("html::view-transition-old( * )"), "001");
  assert.equal(of("::view-transition-new(card)"), "001");
});
