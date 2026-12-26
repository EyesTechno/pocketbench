import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { crc32 as realCrc } from "node:zlib";
import { fileHash } from "../tools/index.js";
import { crc32, md5 } from "../tools/rolling.js";

const run = (bytes, algorithm = "SHA-256", expected = "") =>
  fileHash.run({ file: new File([bytes], "a.bin"), algorithm, expected }).then((r) => r.map((x) => x.value));

test("hashes the raw bytes of a file", async () => {
  const bytes = randomBytes(5_000_001);
  for (const [algorithm, name] of [
    ["SHA-256", "sha256"],
    ["SHA-512", "sha512"],
    ["SHA-384", "sha384"],
    ["SHA-1", "sha1"],
    ["MD5", "md5"],
  ]) {
    assert.equal((await run(bytes, algorithm))[0], createHash(name).update(bytes).digest("hex"));
  }
  assert.equal((await run(bytes, "CRC-32"))[0], realCrc(bytes).toString(16).padStart(8, "0"));
  // Line breaks count as they are.
  assert.notEqual((await run("a\r\n"))[0], (await run("a\n"))[0]);
  assert.equal((await run("", "MD5"))[0], "d41d8cd98f00b204e9800998ecf8427e");
});

test("gives the same whatever the size of the pieces", () => {
  const bytes = randomBytes(1000);
  for (const size of [1, 7, 63, 64, 65, 128, 999]) {
    const a = md5();
    const b = crc32();
    for (let at = 0; at < bytes.length; at += size) {
      a.add(bytes.subarray(at, at + size));
      b.add(bytes.subarray(at, at + size));
    }
    assert.equal(a.end(), createHash("md5").update(bytes).digest("hex"));
    assert.equal(b.end(), realCrc(bytes).toString(16).padStart(8, "0"));
  }
});

test("compares with the expected hash", async () => {
  const good = createHash("sha256").update("abc").digest("hex");
  for (const text of [good, ` ${good.toUpperCase()} `, `${good}  a.bin`, `sha256:${good}`]) {
    assert.match((await run("abc", "SHA-256", text))[0], /^They match/, text);
  }
  assert.match((await run("abd", "SHA-256", good))[0], /do NOT match/);
  await assert.rejects(run("abc", "MD5", good), /looks like SHA-256/);
  await assert.rejects(run("abc", "SHA-256", "hello"), /not a hash/);
});

test("needs a file, and refuses SHA for one that does not fit in memory", async () => {
  await assert.rejects(fileHash.run({ file: null, algorithm: "SHA-256", expected: "" }), /Choose a file/);
  await assert.rejects(fileHash.run({ file: { size: 2 ** 31 }, algorithm: "SHA-256", expected: "" }), /up to 1 GB/);
});
