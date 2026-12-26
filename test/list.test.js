import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { list } from "../tools/index.js";

const run = (text, format, more) => list.run({ text, format, numbers: false, wrap: false, ...more });

test("writes each format", () => {
  const text = " Ada \n\nO'Brien\r\n42\n007";
  assert.equal(run(text, "json"), '["Ada", "O\'Brien", "42", "007"]');
  assert.equal(run(text, "json", { numbers: true, wrap: true }), '[\n  "Ada",\n  "O\'Brien",\n  42,\n  "007"\n]');
  assert.equal(run(text, "sql", { numbers: true }), "('Ada', 'O''Brien', 42, '007')");
  assert.equal(run(text, "plain"), "Ada, O'Brien, 42, 007");
  assert.equal(run("a.b\nc|d", "regex", { wrap: true }), "(?:a\\.b|c\\|d)");
  assert.throws(() => run(" \n", "json"), /at least one value/);
});

test("warns when MySQL would read the list differently", () => {
  const [result, note] = run("C:\\new\n\\' OR 1=1", "sql");
  assert.equal(result.value, "('C:\\new', '\\'' OR 1=1')");
  assert.match(note.value, /MySQL/);
  assert.equal(typeof run("C:\\new", "json"), "string");
});

test("quotes what zsh would replace", () => {
  assert.equal(run("=ls\na=b", "shell"), "'=ls' a=b");
});

test("a shell reads back the same arguments", () => {
  const items = ["plain", "two words", "it's", "$HOME", "`id`", "a\\b", "-n", "*", "ñ", "~"];
  for (const wrap of [false, true]) {
    assert.equal(
      execFileSync("sh", ["-c", `printf '%s\\n' ${run(items.join("\n"), "shell", { wrap })}`], { encoding: "utf8" }),
      `${items.join("\n")}\n`,
    );
  }
});
