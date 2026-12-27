import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { escapes } from "../tools/index.js";

const run = (text, language, mode = "escape") => escapes.run({ text, language, mode });

const ALL =
  Array.from({ length: 0x250 }, (_, i) => String.fromCharCode(i)).join("") +
  "\u2028\u2029'\\''🎉\\n </script> $HOME `id` \ud83c";

test("each language reads back what it writes", () => {
  for (const language of ["json", "js", "regex"]) assert.equal(run(run(ALL, language), language, "unescape"), ALL);
  const text = ALL.slice(1);
  assert.equal(run(run(text, "shell"), "shell", "unescape"), text);
});

test("the real readers agree", () => {
  assert.equal(JSON.parse(run(ALL, "json")), ALL);
  assert.equal(new Function(`return ${run(ALL, "js")}`)(), ALL);
  assert.ok(!run(ALL, "js").includes("</script"));
  for (const flags of ["", "u"]) {
    assert.equal(new RegExp(`^${run("a/b-c.*+?^${}()|[]\\\n", "regex")}$`, flags).test("a/b-c.*+?^${}()|[]\\\n"), true);
  }
  assert.equal(new RegExp(`^${run(ALL, "regex")}$`).test(ALL), true);
  const text = `it's "a" $HOME \`id\` \\ \n ñ 🎉 !`;
  assert.equal(execFileSync("sh", ["-c", `printf %s ${run(text, "shell")}`], { encoding: "utf8" }), text);
});

test("reads other ways to write the same", () => {
  assert.equal(run('a\\"b', "json", "unescape"), 'a"b');
  assert.equal(run('"\\x41\\u{1F389}\\u00f1\\q\\\n\\0"', "js", "unescape"), "A🎉ñq\0");
  assert.equal(run("\\U0041\\X41", "js", "unescape"), "U0041X41");
  assert.equal(run(`a\\ b"c \\" \\n \\$d"'e\\f'`, "shell", "unescape"), 'a bc " \\n $de\\f');
});

test("explains what it cannot read", () => {
  for (const [text, en, es] of [
    ['"a\nb"', /line break/, /salto de línea/],
    ['say \\"hi\\" or "bye"', /needs a \\ before: "bye"/, /necesita una \\ delante: "bye"/],
    ["C:\\dir", /not a valid escape: \\dir/, /este escape no es válido: \\dir/],
    ["\\u12", /not a valid escape: \\u12/, /este escape no es válido: \\u12/],
  ]) {
    assert.throws(
      () => run(text, "json", "unescape"),
      (error) => en.test(error.text.en) && es.test(error.text.es),
      text,
    );
  }
  for (const text of ["\\u12", "\\xg", "\\u{110000}", "a\\", "\\7"]) {
    assert.throws(() => run(text, "js", "unescape"), /not valid/);
  }
  for (const [text, error] of [
    ["'a", /never closes/],
    ['"a', /never closes/],
    ["a\\", /not valid/],
    ["$'a'", /not supported/],
  ]) {
    assert.throws(() => run(text, "shell", "unescape"), error);
  }
  assert.throws(() => run("\\d", "regex", "unescape"), /fixed character/);
  assert.throws(() => run("a\0", "shell"), /NUL/);
});
