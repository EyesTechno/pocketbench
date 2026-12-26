import test from "node:test";
import assert from "node:assert/strict";
import { jsonSchema } from "../tools/index.js";

const run = (data, each = false) => {
  const { $schema, ...rest } = JSON.parse(
    jsonSchema.run({ text: typeof data === "string" ? data : JSON.stringify(data), each }),
  );
  assert.match($schema, /2020-12/);
  return rest;
};

test("describes a document", () => {
  assert.deepEqual(run({ id: 1, tags: [], user: { ok: true, n: null } }), {
    type: "object",
    properties: {
      id: { type: "integer" },
      tags: { type: "array" },
      user: { type: "object", properties: { ok: { type: "boolean" }, n: { type: "null" } }, required: ["ok", "n"] },
    },
    required: ["id", "tags", "user"],
  });
});

test("joins the items of a list", () => {
  assert.deepEqual(run([{ a: 1 }, { a: 1.5, b: "x" }, "y"]), {
    type: "array",
    items: {
      type: ["object", "string"],
      properties: { a: { type: "number" }, b: { type: "string" } },
      required: ["a"],
    },
  });
  assert.deepEqual(run([{ a: 1 }, { b: 2 }], true), {
    type: "object",
    properties: { a: { type: "integer" }, b: { type: "integer" } },
  });
  assert.deepEqual(run([[1], [null]]), {
    type: "array",
    items: { type: "array", items: { type: ["integer", "null"] } },
  });
});

test("reads plain values, long numbers and odd keys", () => {
  assert.deepEqual(run('"x"'), { type: "string" });
  assert.deepEqual(run("12345678901234567890"), { type: "integer" });
  assert.deepEqual(run("[]", true), {});
  assert.deepEqual(run('{"__proto__":1}').required, ["__proto__"]);
});
