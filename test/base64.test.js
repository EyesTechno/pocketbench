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

test("reads the UTF-16 text of PowerShell and says so", () => {
  const decode = (bytes) => base64.run({ text: Buffer.from(bytes).toString("base64"), mode: "decode" });
  // powershell -EncodedCommand VwByAGkAdABlAC0ASABvAHMAdAAgACcAYQDxAG8AJwA=
  const command = "Write-Host 'año'";
  const [{ label, value }] = base64.run({ text: "VwByAGkAdABlAC0ASABvAHMAdAAgACcAYQDxAG8AJwA=", mode: "decode" });
  assert.equal(value, command);
  assert.match(label.en, /UTF-16/);
  const little = Buffer.from("\ufeffпривет 🎉", "utf16le");
  assert.equal(decode(little)[0].value, "привет 🎉");
  assert.equal(decode(Buffer.from(little).swap16())[0].value, "привет 🎉");
  // Here a zero is a separator, as in the output of find -print0.
  assert.equal(decode(Buffer.from("one\0two\0")), "one\0two\0");
});

test("rejects text that is not Base64", () => {
  assert.throws(() => base64.run({ text: "%%%", mode: "decode" }), /not Base64/);
  for (const text of ["data:image/png;base64,iVBORw0KGgo=", "iVBORw0KGgo="]) {
    assert.throws(() => base64.run({ text, mode: "decode" }), /Open it with Base64 to image or file/);
  }
});
