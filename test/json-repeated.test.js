// The converters that keep only the last value of a repeated key, and say so.
import test from "node:test";
import assert from "node:assert/strict";
import * as tools from "../tools/index.js";
import { startingValues } from "./helpers.js";

const OBJECT = '{"id": 1,\n"name": "Ada",\n"id": 2}';
const LIST = `[${OBJECT}]`;

// [tool, values, line where the key comes back]
const REPEATED = [
  ["json", { text: OBJECT }, 3],
  ["yaml", { text: OBJECT }, 3],
  ["csv", { text: LIST }, 3],
  ["env", { text: OBJECT }, 3],
  ["env", { text: "id=1\nname=Ada\n\nexport id=2" }, 4],
  ["jsonLines", { text: LIST }, 3],
  ["jsonLines", { text: '{"id": 1}\n\n{"id": 1, "id": 2}' }, 3],
  ["jsonTypes", { text: OBJECT }, 3],
  ["jsonSchema", { text: OBJECT }, 3],
  ["looseJson", { text: "{id: 1, // one\n  other: {id: 5},\n  'id': 2}" }, 3],
];

const run = (id, values, lang) => tools[id].run({ ...startingValues(tools[id].fields), ...values }, lang);

test("say which key is repeated and in which line", () => {
  for (const [id, values, line] of REPEATED) {
    const [result, note] = run(id, values, "en");
    assert.ok(result.file, id);
    assert.equal(note.value, `Line ${line}: "id" is repeated, and only its last value is here.`, id);
    assert.match(run(id, values, "es")[1].value, /^Línea \d: "id" está repetida/, id);
  }
});

test("say nothing when each key is there once", () => {
  for (const [id, values] of REPEATED) {
    const once = values.text.replace(/\bid(?=["']?\s*[:=] ?2)/, "last");
    const result = run(id, { ...values, text: once }, "en");
    assert.ok(typeof result === "string" || result.length === 1, id);
  }
});
