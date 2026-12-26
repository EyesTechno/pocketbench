import test from "node:test";
import assert from "node:assert/strict";
import { looseJson } from "../tools/index.js";

const run = (text) => JSON.parse(looseJson.run({ text }));

test("reads JSON5 and JavaScript", () => {
  assert.deepEqual(
    run(`// JSON5 example
    {unquoted: 'and you can quote me on that', singleQuotes: 'I can use "double quotes" here', lineBreaks: "Look, Mom! \\
No \\\\n's!", hexadecimal: 0xdecaf, leadingDecimalPoint: .8675309, andTrailing: 8675309., positiveSign: +1, trailingComma: 'in objects', andIn: ['arrays',], "backwardsCompatible": "with JSON", /* end */ }`),
    {
      unquoted: "and you can quote me on that",
      singleQuotes: 'I can use "double quotes" here',
      lineBreaks: "Look, Mom! No \\n's!",
      hexadecimal: 0xdecaf,
      leadingDecimalPoint: 0.8675309,
      andTrailing: 8675309,
      positiveSign: 1,
      trailingComma: "in objects",
      andIn: ["arrays"],
      backwardsCompatible: "with JSON",
    },
  );
  assert.deepEqual(run("{$a: `two\nlines $5`, ñ: undefined, 1: -0x10, b: 5n, c: -.5e3, d: 2.e1};"), {
    $a: "two\nlines $5",
    ñ: null,
    1: -16,
    b: 5,
    c: -500,
    d: 20,
  });
  assert.deepEqual(run("'\\x41\\u00f1\\u{1F389}\\'\\q\\0'"), "Añ🎉'q\0");
});

test("reads Python", () => {
  assert.deepEqual(run("{'a': True, 'b': None, 'c': (1, 'x'), 'd': False}  # done"), {
    a: true,
    b: null,
    c: [1, "x"],
    d: false,
  });
  assert.deepEqual(run("['\\U0001F389\\xf1', '\\X41']"), ["🎉ñ", "X41"]);
  assert.throws(() => run("'\\U00110000'"), /1:12/);
});

test("leaves strict JSON as it is", () => {
  const data = { a: [1, -2.5e-3, '\u2028"\\/\b\u0001', {}, [], null, true], "": "ñ🎉", __proto__x: 1 };
  assert.deepEqual(run(JSON.stringify(data, null, 1)), data);
  assert.match(
    looseJson.run({ text: '[12345678901234567891,1.50, {"__proto__":1}]' }),
    /12345678901234567891[^]*__proto__/,
  );
});

test("says where it stops", () => {
  for (const [text, error] of [
    ["{a: 1\n b: 2}", /at 2:2 .*b: 2/],
    ["[1,,2]", /at 1:4/],
    ["{a}", /at 1:3/],
    ["[1", /ends too soon/],
    ["'a", /never closes/],
    ["'a\nb'", /at 1:3/],
    ["foo()", /at 1:1/],
    ["NaN", /no way to write NaN/],
    ["012", /at 1:1/],
    ["1 2", /at 1:3/],
    ["`${a}`", /at 1:2/],
    ["/* a", /at 1:1/],
    ["", /ends too soon/],
    ["'\\u{110000}'", /1:12/],
    ["1.2.3", /1:1/],
  ]) {
    assert.throws(() => run(text), error, text);
  }
});
