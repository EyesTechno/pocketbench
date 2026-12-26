import test from "node:test";
import assert from "node:assert/strict";
import { diff } from "../tools/index.js";
import { diffLines } from "../tools/diff.js";
import { repeatableRandom } from "./helpers.js";

const run = (before, after, more) => diff.run({ before, after, context: "3", spaces: false, ...more })[0].value;

test("writes a unified diff", () => {
  assert.equal(run("a\nb\nc", "a\nx\nc"), "--- before\n+++ after\n@@ -1,3 +1,3 @@\n a\n-b\n+x\n c\n");
  assert.equal(run("", "a\nb\n"), "--- before\n+++ after\n@@ -0,0 +1,2 @@\n+a\n+b\n");
  assert.equal(run("a\n", "a"), "--- before\n+++ after\n@@ -1 +1 @@\n-a\n+a\n\\ No newline at end of file\n");
});

test("joins near changes and separates far ones", () => {
  const text = Array.from({ length: 30 }, (_, i) => `${i + 1}`);
  const change = (...at) => text.map((l) => (at.includes(Number(l)) ? `${l}!` : l)).join("\n");
  const blocks = (value) => value.match(/^@@.*@@$/gm);
  assert.deepEqual(blocks(run(text.join("\n"), change(5, 12))), ["@@ -2,14 +2,14 @@"]);
  assert.deepEqual(blocks(run(text.join("\n"), change(5, 13))), ["@@ -2,7 +2,7 @@", "@@ -10,7 +10,7 @@"]);
  assert.deepEqual(blocks(run(text.join("\n"), change(5, 6), { context: "0" })), ["@@ -5,2 +5,2 @@"]);
  assert.deepEqual(blocks(run(text.join("\n"), change(5, 25), { context: "all" })), ["@@ -1,30 +1,30 @@"]);
});

test("ignores line endings, and spaces when asked", () => {
  assert.throws(() => run("a\r\nb", "a\nb"), /are the same/);
  assert.match(run("a  b", " a b"), /1 @@/);
  assert.throws(() => run("a  b", " a b ", { spaces: true }), /are the same/);
});

test("finds the shortest change and always rebuilds both texts", () => {
  assert.equal(diffLines([..."ABCABBA"], [..."CBABAC"]).filter(([kind]) => kind !== " ").length, 5);
  const next = repeatableRandom(3);
  for (let i = 0; i < 2000; i++) {
    const [a, b] = [0, 1].map(() => Array.from({ length: next(12) }, () => "abc"[next(3)]));
    const steps = diffLines(a, b);
    assert.deepEqual(
      steps.filter(([kind]) => kind !== "+").map(([, line]) => line),
      a,
    );
    assert.deepEqual(
      steps.filter(([kind]) => kind !== "-").map(([, line]) => line),
      b,
    );
  }
});

test("copes with long texts that have nothing in common", () => {
  const [a, b] = ["a", "b"].map((mark) => Array.from({ length: 20000 }, (_, i) => `${mark}${i}`));
  assert.equal(diffLines(a, b).length, 40000);
});

test("counts the lines that change, in words that fit any number", () => {
  const [{ label }] = diff.run({ before: "a", after: "b", context: "3" });
  assert.deepEqual(label, { en: "Added: 1, removed: 1", es: "Añadidas: 1, quitadas: 1" });
});
