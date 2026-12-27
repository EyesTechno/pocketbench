import test from "node:test";
import assert from "node:assert/strict";
import { yaml } from "../tools/index.js";

const run = (data) => yaml.run({ text: typeof data === "string" ? data : JSON.stringify(data), mode: "yaml" })[0].value;
const read = (text) => JSON.parse(yaml.run({ text, mode: "json" })[0].value);

test("writes nested data", () => {
  assert.equal(
    run({ a: 1, list: [1, [2, [3]], { b: null, c: { d: true } }, []], empty: {} }),
    "a: 1\nlist:\n  - 1\n  - - 2\n    - - 3\n  - b: null\n    c:\n      d: true\n  - []\nempty: {}\n",
  );
  for (const [json, text] of [
    ["[]", "[]\n"],
    ["null", "null\n"],
    ['"a"', '"a"\n'],
    ["[12345678901234567891]", "- 12345678901234567891\n"],
    ["[1e30,-1e-9]", "- 1.0e+30\n- -1.0e-9\n"],
  ]) {
    assert.equal(run(json), text);
  }
});

test("quotes text that YAML would read as something else", () => {
  for (const text of [
    "no",
    "Yes",
    "NULL",
    "y",
    "",
    "1",
    "1e3",
    "0x1f",
    "2026-01-31",
    "12:30",
    "~",
    ".inf",
    "a: b",
    "a #b",
    "- a",
    "*a",
    "&a",
    "!a",
    "a ",
    " a",
    "{a",
    "%a",
    "@a",
    "`a",
    "?",
    "a\tb",
    "=",
    "<<",
  ]) {
    assert.equal(run([text]), `- ${JSON.stringify(text)}\n`, text);
  }
  for (const text of ["hello world", "año", "/usr/bin", "a-b_c.d", "user@example.com", "node"]) {
    assert.equal(run([text]), `- ${text}\n`);
  }
  assert.equal(run({ on: 1, "a b": 2, 3: 4, "": 5 }), '"3": 4\n"on": 1\na b: 2\n"": 5\n');
  assert.equal(run(["\u0085\u2028\x7f"]), '- "\\u0085\\u2028\\u007f"\n');
});

test("writes long text as a block only when it is exact", () => {
  assert.equal(run({ run: "a: 1\n\n  b\n", x: ["c\nd"] }), "run: |\n  a: 1\n\n    b\nx:\n  - |-\n    c\n    d\n");
  for (const text of [" a\nb", "\na", "a\n\n", "a \nb", "a\r\nb", "\n", "a\n\u0001"]) {
    assert.equal(run([text]), `- ${JSON.stringify(text)}\n`);
  }
});

test("reads maps, lists and comments", () => {
  assert.deepEqual(
    read(
      "# hi\na: 1 # one\n\nb:\n- x\n- y: 2\n  z: [1, {k: v, w}, 'it''s',]\n-\n  - - deep\nc:\n  d: e#f\n  " +
        "url: http://a.b/c?d=1\nempty:\n",
    ),
    {
      a: 1,
      b: ["x", { y: 2, z: [1, { k: "v", w: null }, "it's"] }, [["deep"]]],
      c: { d: "e#f", url: "http://a.b/c?d=1" },
      empty: null,
    },
  );
  assert.deepEqual(read("a: 1\r\n---\r\n- b\r\n...\r\n"), [{ a: 1 }, ["b"]]);
  assert.equal(read("# nothing"), null);
});

test("reads values as the core schema says", () => {
  assert.deepEqual(
    read("[no, yes, True, ~, null, 010, 0x1F, 0o17, +5, -1.5e3, .5, 1_000, 2026-01-31, 12:30, '1', !!str 1]"),
    ["no", "yes", true, null, null, 10, 31, 15, 5, -1500, 0.5, "1_000", "2026-01-31", "12:30", "1", "1"],
  );
  assert.match(yaml.run({ text: "id: 12345678901234567891", mode: "json" })[0].value, /12345678901234567891/);
  assert.equal(
    yaml
      .run({ text: "[12e4567, 1e1000, 0.1234567890123456789, +007.50, .5e1, -1., 1.e2, -.5]", mode: "json" })[0]
      .value.replace(/\s+/g, ""),
    "[12e4567,1e1000,0.1234567890123456789,7.5,5,-1,100,-0.5]",
  );
  assert.throws(() => read("a: .inf"), /no way to write/);
});

test("reads text over several lines", () => {
  assert.deepEqual(
    read(
      "a: |\n  x\n    y\n\n  z\n\nb: >-\n  one\n  two\n\n  three\n    more\n  end\nc: |+\n  k\n\nd: |2\n   " +
        's\ne: plain\n  goes on\n\n  here\nf: "tab\\t\\u00f1 \\\n  joined\n  line"',
    ),
    {
      a: "x\n  y\n\nz\n",
      b: "one two\nthree\n  more\nend",
      c: "k\n\n",
      d: " s\n",
      e: "plain goes on\nhere",
      f: "tab\tñ joined line",
    },
  );
});

test("reads every kind of escape", () => {
  assert.equal(read('"\\x41\\u00F1\\U0001f389\\_\\/\\e"'), "Añ🎉\u00a0/\u001b");
  assert.throws(() => read('"\\X41"'), /not a valid escape/);
});

test("reads anchors, aliases and merged keys", () => {
  assert.deepEqual(
    read(
      "base: &b {x: 1, y: 2}\nuse:\n  <<: *b\n  y: 3\nlist: &l\n  - 1\nagain: *l\nmany:\n  <<: [*b, {x: 9, w: 0}]\n",
    ),
    { base: { x: 1, y: 2 }, use: { x: 1, y: 3 }, list: [1], again: [1], many: { x: 1, y: 2, w: 0 } },
  );
  // Each line repeats the one before three times.
  const levels = Array.from({ length: 40 }, (_, i) => `a${i + 1}: &a${i + 1} [*a${i}, *a${i}, *a${i}]`);
  const bomb = ["a0: &a0 [x, x]", ...levels].join("\n");
  assert.throws(() => read(bomb), /too many values/);
});

test("merges only a plain << key", () => {
  for (const key of ['"<<"', "'<<'", "!!str <<"]) {
    for (const text of [`a: 1\n${key}: {b: 2}`, `{a: 1, ${key}: {b: 2}}`]) {
      assert.deepEqual(read(text), { a: 1, "<<": { b: 2 } }, text);
    }
  }
  assert.deepEqual(read('[{<<: {b: 2}}, "<<": {b: 2}]'), [{ b: 2 }, { "<<": { b: 2 } }]);
  assert.deepEqual(read('<<: {"<<": 1, c: {"x": 1}}\nd: 2'), { "<<": 1, c: { x: 1 }, d: 2 });
  const data = { "<<": { a: 1 }, b: 2 };
  assert.deepEqual(read(run(data)), data);
});

test("takes a key from an alias", () => {
  assert.deepEqual(read("a: &x name\n*x : 1"), { a: "name", name: 1 });
  assert.deepEqual(read("a: &x 12345678901234567891\nb: {*x : 1}").b, { "12345678901234567891": 1 });
});

test("explains what is wrong, with its line", () => {
  for (const [text, error] of [
    ["a: &x [1]\n*x : 2", /Line 2: a key cannot be a list or a map/],
    ["{[a, b]: 1}", /a key cannot be a list or a map/],
    ["a: 1\nb: {[a, b], c}", /Line 2: a key cannot be a list or a map/],
    ["a: 1\n  b: 2", /Line 2: .*not aligned/],
    ["a:\n    b: 1\n  c: 2", /Line 3: .*indentation/],
    ["a: b: c", /Line 1: .*second ": "/],
    ["a: 1\na: 2", /Line 2: .*"a" appears twice/],
    ["a:\n\tb: 1", /Line 2: tabs/],
    ["a: @x", /cannot start with @/],
    ["a: [1, 2", /\[ never closes/],
    ["a: 'x", /quote never closes/],
    ["a: *x", /\*x is not defined/],
    ["? a\n: b", /not supported/],
    ["a: !Ref b", /tag !Ref/],
    ['a: "\\q"', /not a valid escape/],
    ["a: 'x' y", /unexpected text: y/],
    ["a: 1\nhello", /Line 2: a key/],
    ["- a\nb: 1", /Line 2/],
    ["a: 1\n- b", /Line 2: a list item/],
    ["{a: 1 b: 2}", /comma/],
    ["a: - b", /its own line/],
  ]) {
    assert.throws(() => read(text), error, text);
  }
});

test("reads back what it writes", () => {
  const data = {
    "a b": [
      "no",
      "",
      " x ",
      "l1\nl2\n",
      "l1\n\n",
      "- a",
      "a: b #c",
      "\t",
      "ñ🎉",
      1,
      -0.5,
      1e30,
      true,
      null,
      [],
      {},
      [[1], { x: [{}] }],
    ],
    1: { "": 0, "<<": "x", "k: v": "\u0085" },
  };
  assert.deepEqual(read(run(data)), data);
});

test("sees by itself which way to convert", () => {
  const run = (text) => yaml.run({ text, mode: "auto" })[0];
  assert.equal(run('{"a":[1]}').value, "a:\n  - 1\n");
  assert.equal(run('{"a":[1]}').file, "data.yaml");
  assert.deepEqual(JSON.parse(run("a:\n  - 1").value), { a: [1] });
  assert.deepEqual(JSON.parse(run('{"a": yes, b: 1}').value), { a: "yes", b: 1 });
});
