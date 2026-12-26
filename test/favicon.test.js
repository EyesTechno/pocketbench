import test from "node:test";
import assert from "node:assert/strict";
import { ico } from "../tools/favicon.js";

test("an .ico says where each image is", async () => {
  const file = Buffer.from(
    await ico([
      { size: 16, bytes: Buffer.from("sixteen") },
      { size: 256, bytes: Buffer.from("large") },
    ]).arrayBuffer(),
  );
  assert.deepEqual([...file.subarray(0, 6)], [0, 0, 1, 0, 2, 0]);
  for (const [i, size, text] of [
    [0, 16, "sixteen"],
    [1, 0, "large"],
  ]) {
    const at = 6 + i * 16;
    const start = file.readUInt32LE(at + 12);
    assert.deepEqual([file[at], file[at + 1]], [size, size]);
    assert.equal(file.toString("latin1", start, start + file.readUInt32LE(at + 8)), text);
  }
});
