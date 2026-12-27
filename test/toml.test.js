import test from "node:test";
import assert from "node:assert/strict";
import { toml } from "../tools/index.js";

const read = (text) => JSON.parse(toml.run({ text }));

test("reads tables and lists of tables", () => {
  assert.deepEqual(
    read(
      'a.b = 1\n[x.y] # c\n"k k" = [1, [2],\n # c\n 3,]\n[x]\nz = { p = 1, q.r = "s" }\n[[l]]\nn = ' +
        "1\n[l.sub]\nm = 2\n[[l]]\n",
    ),
    { a: { b: 1 }, x: { y: { "k k": [1, [2], 3] }, z: { p: 1, q: { r: "s" } } }, l: [{ n: 1, sub: { m: 2 } }, {}] },
  );
  assert.deepEqual(read(""), {});
  assert.deepEqual(read('__proto__ = 1\r\n"" = 2').__proto__, 1);
});

test("reads values", () => {
  assert.deepEqual(
    read(
      "a = [1_000, +5, -0, 0xDEAD_beef, 0o17, 0b101, 6.02e2_3, -0.5, true, 1979-05-27T07:32:00Z, 1979-05-27, 07:32:00]",
    ).a,
    [1000, 5, 0, 0xdeadbeef, 15, 5, 6.02e23, -0.5, true, "1979-05-27T07:32:00Z", "1979-05-27", "07:32:00"],
  );
  assert.deepEqual(
    read(`a = ["\\u00f1\\U0001F389\\t", 'C:\\new', """\nx\\\n   y "q" """, '''\n'l'\nm''', """"a""""]`).a,
    ["ñ🎉\t", "C:\\new", "x" + 'y "q" ', "'l'\nm", '"a"'],
  );
  assert.match(toml.run({ text: "id = 9007199254740993" }), /9007199254740993/);
  assert.match(toml.run({ text: "a = [+1_0e1_000, 0.1234567890123456789]" }), /10e1000,\s+0.1234567890123456789/);
});

test("reads what TOML 1.1 adds", () => {
  const lines = ["server = {", '  host = "a", # c', "  ports = {", "    http = 80,", "  },", "}"];
  assert.deepEqual(read(lines.join("\r\n")), { server: { host: "a", ports: { http: 80 } } });
  assert.deepEqual(read("a = [07:32, 1979-05-27T07:32Z, 1979-05-27 07:32-07:00]").a, [
    "07:32",
    "1979-05-27T07:32Z",
    "1979-05-27 07:32-07:00",
  ]);
  assert.equal(read('a = "\\x41\\xf1\\e[0m"').a, "Añ\x1b[0m");
  assert.throws(() => read("a = {,}"), /unexpected text: ,/);
  assert.throws(() => read("a = 07:60"), /not a valid date/);
});

test("explains what is wrong, with its line", () => {
  for (const [text, error] of [
    ["a = 1\na = 2", /Line 2: a is defined twice/],
    ["[a]\n[a]", /Line 2: a is defined twice/],
    ["a = {b = 1}\n[a.c]", /Line 2: a.c is defined twice/],
    ["a.b = 1\n[a]", /defined twice/],
    ["[[a]]\n[a]", /defined twice/],
    ["a = [1]\n[[a]]", /defined twice/],
    ["a = hello", /hello is not a value. Text needs quotes/],
    ["a = 01", /not a value/],
    ["a = 1__0", /not a value/],
    ["a = 1.", /not a value/],
    ["a = 'x", /never closes/],
    ['a = "C:\\new\\q"', /\\q is not a valid escape/],
    ["a = 2026-02-29", /not a valid date/],
    ["a = 25:00:00", /not a valid date/],
    ["a = 1 b = 2", /unexpected text: b = 2/],
    ["a =", /missing at the end/],
    ["a = [1 2]", /unexpected text/],
    ["a = inf", /no way to write/],
    ["a = {b = 1", /missing at the end/],
  ]) {
    assert.throws(() => read(text), error, text);
  }
});
