import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { crc32 } from "node:zlib";
import { checksum } from "../tools/index.js";

const run = (text) => checksum.run({ text }, "en").map((r) => r.value);

test("matches RFC 1321 and the usual CRC-32 example", () => {
  for (const [text, md5] of [
    ["", "d41d8cd98f00b204e9800998ecf8427e"],
    ["abc", "900150983cd24fb0d6963f7d28e17f72"],
    ["message digest", "f96b697d7cb7938d525a2f31aaf161d0"],
    [
      "12345678901234567890123456789012345678901234567890123456789012345678901234567890",
      "57edf4a22be3c955ac49da2e2107b67a",
    ],
  ]) {
    assert.equal(run(text)[0], md5);
  }
  assert.equal(run("123456789")[1], "cbf43926");
});

test("agrees with Node.js for every length around a block, and for long text", () => {
  for (const text of [
    ...Array.from({ length: 140 }, (_, n) => "ñ".repeat(n >> 1) + "x".repeat(n & 1)),
    "🎉 long\n".repeat(200000),
  ]) {
    const [md5, crc] = run(text);
    assert.equal(md5, createHash("md5").update(text).digest("hex"));
    assert.equal(crc, crc32(text).toString(16).padStart(8, "0"));
  }
});
