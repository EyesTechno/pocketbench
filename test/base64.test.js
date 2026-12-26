import test from "node:test";
import assert from "node:assert/strict";
import { base64 } from "../tools/index.js";

test("encodes and decodes any text", () => {
  assert.equal(base64.run({ text: "Hello, world", mode: "encode" }), "SGVsbG8sIHdvcmxk");
  for (const url of [true, false]) {
    assert.equal(
      base64.run({ text: base64.run({ text: "ñ 🎉 ??>>", mode: "encode", url }), mode: "decode" }),
      "ñ 🎉 ??>>",
    );
  }
});

test("rejects text that is not Base64", () => {
  assert.throws(() => base64.run({ text: "%%%", mode: "decode" }), /not Base64/);
});
