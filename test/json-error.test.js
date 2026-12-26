import test from "node:test";
import assert from "node:assert/strict";
import { json, jsonLines, looseJson } from "../tools/index.js";

const errorOf = (text) => {
  try {
    json.run({ text, indent: "2" });
  } catch (error) {
    return error.text;
  }
  return assert.fail(`${text} should not be valid`);
};

test("says where a JSON is wrong, why and what to do, in both languages", () => {
  const known = [
    ["", /Paste it first/, /Pégalo primero/],
    [
      "{'a': 1}",
      /column 2 \('a': 1}\)\. JSON uses double quotes.*Fix JSON/,
      /columna 2 .*comillas dobles.*Arreglar JSON/,
    ],
    ["{“a”: 1}", /column 2 .*curly quotes/, /tipográficas/],
    ['{\n  "a": 1,\n}', /line 2, column 9 .*comma after the last/, /línea 2, columna 9 .*Sobra la coma/],
    ["[1, 2,]", /column 6 .*comma after the last/, /Sobra la coma/],
    ["{a: 1}", /name needs double quotes/, /nombre necesita comillas/],
    ['{"a": 1 // one\n}', /no comments/, /no tiene comentarios/],
    ['{"a": True}', /only knows true, false and null/, /solo conoce true/],
    ['{"a": hello}', /A text needs double quotes/, /Un texto necesita/],
    ['{"a": 1 "b": 2}', /column 9 .*comma is missing/, /Falta una coma/],
    ['{"a" 1}', /colon is missing/, /Faltan los dos puntos/],
    ['{"a": 01}', /numbers like this/, /los números/],
    ['{"a": "x\ny"}', /quote never closes in its line/, /no se cierran en su línea/],
    ['{"path": "C:\\Users"}', /For a normal \\, write two/, /escribe dos/],
    ['{"a": [1, 2', /ends too soon/, /termina antes de tiempo/],
    ['{"a":1}\n{"a":2}', /line 2, column 1 .*use JSON Lines/, /usa JSON Lines/],
    ['{"a":\u00a01}', /space here that JSON does not accept/, /un espacio que JSON no acepta/],
    ["<html>", /cannot go here/, /no puede ir aquí/],
  ];
  for (const [text, en, es] of known) {
    const error = errorOf(text);
    assert.match(error.en, en);
    assert.match(error.es, es);
  }
});

test("Fix JSON repairs each mistake that sends people there", () => {
  const mistakes = ["{'a': 1}", "{“a”: 1}", '{"a": 1,}', "{a: 1}", '{"a": 1 // one\n}', '{"a":\u00a01}', "{„a“: 1}"];
  for (const text of mistakes) {
    assert.match(errorOf(text).en, /Fix JSON/);
    assert.deepEqual(JSON.parse(looseJson.run({ text })), { a: 1 }, text);
  }
});

test("finds a mistake wherever JSON.parse does", () => {
  const good = '{"a": [1, -2.5e3, "x\\n\\u00e1", true, null, {}, []], "b": {"c": false}}';
  for (let cut = 1; cut < good.length; cut++) assert.match(errorOf(good.slice(0, cut)).en, /^Not valid JSON, column/);
  assert.match(errorOf("[".repeat(100000)).en, /^Not valid JSON/);
});

test("a JSON line says its line only once", () => {
  assert.throws(
    () => jsonLines.run({ text: '{"a":1}\n{a}', mode: "list" }),
    /^Error: Line 2: Not valid JSON, column 2 /,
  );
});
