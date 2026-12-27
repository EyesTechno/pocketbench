import test from "node:test";
import assert from "node:assert/strict";
import { hex } from "../tools/index.js";

const run = (text, mode, style = "plain") =>
  Object.fromEntries(hex.run({ text, mode, style }, "en").map((r) => [r.label.en, r.value]));

test("writes the UTF-8 bytes in every style", () => {
  assert.equal(run("Olá 🎉", "encode").Bytes, "4f6cc3a120f09f8e89");
  assert.equal(run("Olá", "encode", "spaces").Bytes, "4f 6c c3 a1");
  assert.equal(run("Ol", "encode", "array").Bytes, "0x4f, 0x6c");
  assert.equal(run("Ol", "encode", "escape").Bytes, "\\x4f\\x6c");
});

test("reads bytes in every style", () => {
  for (const text of [
    "4f6cc3a1",
    "4F 6C C3 A1",
    "0x4f, 0x6c, 0xc3, 0xa1",
    "\\x4f\\x6c\\xc3\\xa1",
    "4f:6c:c3:a1",
    "0x4f6cc3a1",
    "4f6c\nc3a1",
  ]) {
    assert.equal(run(text, "decode").Text, "Olá", text);
  }
  assert.equal(run("0xA, 0x9", "decode").Bytes, "0a09");
});

test("keeps a byte order mark and explains bytes that are not text", () => {
  assert.equal(run("efbbbf41", "decode").Text, "\ufeffA");
  assert.match(run("ff fe", "decode").Text, /not UTF-8/);
  assert.equal(run("ff fe", "decode").Bytes, "fffe");
});

test("reads a text in UTF-16 without an invisible character after each letter", () => {
  assert.equal(run("48 00 6f 00 6c 00 e1 00", "decode")["Text, in UTF-16"], "Holá");
  assert.equal(run("48 00 6f 00 6c 00 e1 00", "decode").Bytes, "48006f006c00e100");
  assert.equal(run("fffe48006f00", "decode")["Text, in UTF-16"], "Ho");
  // Four numbers of a program, not a text.
  assert.equal(run("01 00 02 00", "decode")["Text, in UTF-16"], undefined);
});

test("dumps rows of 16 bytes and stops after 4096", () => {
  assert.equal(
    run("0123456789abcdef\n", "encode")["Hex dump"],
    "00000000  30 31 32 33 34 35 36 37 38 39 61 62 63 64 65 66  0123456789abcdef\n00000010  0a               " +
      "                                .",
  );
  const long = run("x".repeat(500000), "encode");
  assert.equal(long.Size, "500000 bytes");
  assert.equal(long["Hex dump"].split("\n").length, 257);
});

test("rejects anything else", () => {
  assert.throws(() => run("4f 6g", "decode"), /“6g” is not hexadecimal/);
  assert.throws(() => run("4f6", "decode"), /digit is missing/);
  assert.throws(() => run(" , ", "decode"), /some bytes/);
});
