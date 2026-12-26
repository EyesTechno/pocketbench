import test from "node:test";
import assert from "node:assert/strict";
import { jsonLines } from "../tools/index.js";

const run = (text, mode) => jsonLines.run({ text, mode })[0].value;

test("converts both ways", () => {
  assert.equal(run('\uFEFF{"a":1}\r\n\n[2]\n"x"\n', "list"), JSON.stringify([{ a: 1 }, [2], "x"], null, 2));
  assert.equal(
    run('[{"a": 1}, "line\\nbreak", 12345678901234567891]', "lines"),
    '{"a":1}\n"line\\nbreak"\n12345678901234567891',
  );
});

test("names the broken line", () => {
  assert.throws(() => run('{"a":1}\n\n{"a":', "list"), /^Error: Line 3: Not valid JSON/);
  assert.throws(() => run('{"a":1}', "lines"), /must be a list/);
  assert.throws(() => run("[]", "lines"), /empty/);
});
