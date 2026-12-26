import test from "node:test";
import assert from "node:assert/strict";
import { gitignore } from "../tools/index.js";
import { decide, readRules } from "../tools/gitignore.js";

// The line of the rule that decides, as `git check-ignore -v` answers.
const line = (rules, path) => decide(readRules(rules), path)?.line;

test("agrees with git", () => {
  for (const [rules, path, want] of [
    ["*.log", "a/b/x.log", 1],
    ["/*.log", "a/x.log", undefined],
    ["a/*.log", "b/a/x.log", undefined],
    ["build/", "build", undefined],
    ["build/", "src/build/x", 1],
    ["**/a", "x/y/a", 1],
    ["**/a", "a", 1],
    ["a/**/b", "a/b", 1],
    ["a/**/b", "a/x/y/b", 1],
    ["a/**", "a/x/y", 1],
    ["a/**", "a", undefined],
    ["a/*", "a/x/y", 1],
    ["/a/*/c", "a/b/b/c", undefined],
    ["[a-c]?", "b1", 1],
    ["[!a-c]", "d", 1],
    ["[!a]", "a", undefined],
    ["[]x]", "]", 1],
    ["[[:digit:]]x", "7x", 1],
    ["[a", "[a", undefined],
    ["a/[^b]c", "a//c", undefined],
    ["#a\n\\#a\n\\!b", "#a", 2],
    ["#a\n\\#a\n\\!b", "!b", 3],
    ["a  ", "a", 1],
    ["a\\ ", "a ", 1],
    ["a\\", "a", undefined],
    ["a**/[!a]", "ab", 1],
    ["/a/***/b", "a/x/b", 1],
    ["*.log\n!x.log", "x.log", 2],
    ["d/\n!d/x", "d/x", 1],
    ["d/*\n!d/x", "d/x", 2],
    ["\r\nx\r\n", "x", 2],
  ]) {
    assert.equal(line(rules, path), want, `${rules} · ${path}`);
  }
});

test("shows the rule that decides", () => {
  const out = gitignore
    .run({ rules: "*.log\n!keep.log", paths: "a.log\nkeep.log\nb.txt\n" }, "es")
    .map(({ label, value }) => [label.en, value]);
  assert.deepEqual(out, [
    ["Ignored: 1", "a.log  ← línea 1: *.log"],
    ["Not ignored: 2", "keep.log  ← línea 2: !keep.log\nb.txt"],
  ]);
  assert.throws(() => gitignore.run({ rules: "a", paths: " \n" }), /at least one path/);
});

test("many stars do not slow it down", () => {
  assert.equal(line(`${"*a".repeat(40)}b`, "a".repeat(2000)), undefined);
});
