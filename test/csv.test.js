import test from "node:test";
import assert from "node:assert/strict";
import { csv } from "../tools/index.js";

const toJson = (text, more) =>
  JSON.parse(csv.run({ text, mode: "json", separator: "auto", header: true, types: true, ...more }));

const toCsv = (data, more) =>
  csv.run({
    text: typeof data === "string" ? data : JSON.stringify(data),
    mode: "csv",
    separator: "auto",
    header: true,
    ...more,
  });

test("reads quotes, line breaks, CRLF and a byte order mark", () => {
  assert.deepEqual(toJson('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n\r\nñ,\r\n'), [
    { a: 'x, "y"', b: "1\n2" },
    { a: "ñ", b: "" },
  ]);
  assert.deepEqual(toJson("a,b\n1,2", { header: false }), [
    ["a", "b"],
    [1, 2],
  ]);
  assert.deepEqual(toJson('""\na', { header: false }), [[""], ["a"]]);
});

test("finds the separator outside quotes", () => {
  for (const mark of [",", ";", "\t", "|"]) {
    assert.deepEqual(toJson(`"a,,;;";b`.replaceAll('";', `"${mark}`) + `\n1${mark}2`), [{ "a,,;;": 1, b: 2 }]);
  }
  assert.deepEqual(toJson("a;b\n1,5;2", { separator: ";" }), [{ a: "1,5", b: 2 }]);
});

test("only reads numbers that keep every digit", () => {
  const cells = ["1", "-2.5", "007", "1.50", "12345678901234567890", "1e5", "Infinity", "true", ""];
  assert.deepEqual(toJson(cells.join(","), { header: false }), [
    [1, -2.5, "007", "1.50", "12345678901234567890", "1e5", "Infinity", true, ""],
  ]);
  assert.deepEqual(toJson("1,true", { header: false, types: false }), [["1", "true"]]);
});

test("explains broken CSV with its line", () => {
  assert.throws(() => toJson('a\nb\n"c'), /Line 3.*never closes/);
  assert.throws(() => toJson('a\n"b"c'), /Line 2.*after the closing quote/);
  assert.throws(() => toJson('a,b\n"1\n1",2\n1,2,3'), /Line 4 has 3 values for 2/);
  assert.throws(() => toJson("a,a\n1,2"), /"a" appears twice/);
});

test("writes every column and quotes what needs it", () => {
  assert.equal(
    toCsv([
      { a: 1, b: 'say "hi"' },
      { b: "x,y", c: [1], d: null, e: " z" },
    ]),
    'a,b,c,d,e\n1,"say ""hi""",,,\n,"x,y",[1],," z"',
  );
  assert.equal(toCsv({ a: "1;2" }, { separator: ";" }), 'a\n"1;2"');
  assert.equal(toCsv([["a"], [""], [false]]), 'a\n""\nfalse');
  assert.equal(toCsv('[{"id":12345678901234567891}]'), "id\n12345678901234567891");
  for (const text of ["1", "[1]", "[[1],{}]", "null"]) assert.throws(() => toCsv(text), /list of objects/);
});

test("both directions agree", () => {
  const data = [
    { a: 'q"q', b: "l1\nl2", c: 3 },
    { a: ",", b: "", c: true },
  ];
  assert.deepEqual(toJson(toCsv(data)), data);
});

test("sees by itself which way to convert", () => {
  const values = { mode: "auto", separator: "auto", header: true, types: true };
  assert.equal(csv.run({ ...values, text: ' [{"a":1,"b":"x"}]' }), "a,b\n1,x");
  assert.equal(csv.file({ ...values, text: '[{"a":1}]' }), "data.csv");
  assert.deepEqual(JSON.parse(csv.run({ ...values, text: "a,b\n1,x" })), [{ a: 1, b: "x" }]);
  assert.equal(csv.file({ ...values, text: "a,b\n1,x" }), "data.json");
  assert.throws(() => csv.run({ ...values, text: '[{"a":1},]' }), /Not valid JSON/);
});

test("takes the separator that Excel writes in the first line", () => {
  const values = { mode: "auto", separator: "auto", header: true, types: true };
  const read = (text) => JSON.parse(csv.run({ ...values, text }));
  assert.deepEqual(read("sep=;\r\nname;price\r\nTea;1,50"), [{ name: "Tea", price: "1,50" }]);
  assert.deepEqual(read("\ufeffSEP=|\na,b|c\n1|2"), [{ "a,b": 1, c: 2 }]);
  assert.throws(() => read("sep=;\na;b\n1;2;3"), /Line 3 has 3 values/);
});
