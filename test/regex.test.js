import test from "node:test";
import assert from "node:assert/strict";
import { regex } from "../tools/index.js";
import { gaveUp } from "../tools/regex.js";

const run = async (pattern, text, more) =>
  (await regex.run({ pattern, flags: "g", text, mode: "find", replacement: "", ...more })).map((r) => [
    r.label.en,
    r.value,
  ]);

test("lists matches with their position and groups", async () => {
  assert.deepEqual(await run("(?<a>b)|(c)", "xbc"), [
    [
      "Matches: 2",
      '1-2  "b"\n   $1: "b"\n   $2: undefined\n   a: "b"\n2-3  "c"\n   $1: undefined\n   $2: "c"\n   a: undefined',
    ],
  ]);
  assert.deepEqual(await run("a", "aa", { flags: "" }), [["Matches: 1", '0-1  "a"']]);
  assert.deepEqual(await run("\\b", "hi"), [["Matches: 2", '0-0  ""\n2-2  ""']]);
  assert.deepEqual(await run("(?:)", "🎉", { flags: "gu" }), [["Matches: 2", '0-0  ""\n2-2  ""']]);
});

test("replaces", async () => {
  assert.deepEqual((await run("(\\w)(\\d)", "a1 b2", { mode: "replace", replacement: "$2$1" }))[0], [
    "Replaced text",
    "1a 2b",
  ]);
  assert.equal((await run("a", "banana", { mode: "replace" }))[0][1], "bnn");
  // With y, it only looks at the start.
  for (const flags of ["y", "dy"]) {
    assert.equal((await run("a", "aab", { flags, mode: "replace", replacement: "X" }))[0][1], "Xab");
  }
});

test("limits long lists", async () => {
  const [[label, value]] = await run("a", "a".repeat(2000));
  assert.equal(label, "Matches: 2000");
  assert.match(value, /\n… \+1500$/);
});

test("explains problems", async () => {
  await assert.rejects(run("(", "a"), /never closes/);
  await assert.rejects(run("a", "a", { flags: "gg" }), /flags/i);
  await assert.rejects(run("z", "a"), /No matches/);
  await assert.rejects(run("", "a"), /Type an expression/);
});

test("does not trust a slow answer from an engine that gives up in silence", () => {
  assert.ok(gaveUp(420, 50, "Apple Computer, Inc."));
  assert.ok(!gaveUp(20, 50, "Apple Computer, Inc."));
  assert.ok(!gaveUp(420, 5_000_000, "Apple Computer, Inc."));
  for (const vendor of ["Google Inc.", "", undefined]) assert.ok(!gaveUp(420, 50, vendor));
});

test("explains a wrong expression in both languages", async () => {
  const known = {
    "(a": /no se cierra/,
    "[a": /no se cierra/,
    "a)": /sin su \(/,
    "*a": /nada que repetir/,
    "a\\": /escribe dos/,
  };
  for (const [pattern, es] of Object.entries(known)) {
    await assert.rejects(regex.run({ pattern, flags: "g", text: "a" }), ({ text }) => es.test(text.es));
  }
  await assert.rejects(regex.run({ pattern: "a", flags: "gx", text: "a" }), /The flags can be/);
});
