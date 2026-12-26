import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "../tools/index.js";

const run = (size) => randomBytes.run({ size }).map((r) => r.value);

test("writes the same bytes in three ways", () => {
  for (const size of ["1", "2", "3", "32", "1024"]) {
    const [hex, base64, url] = run(size);
    assert.equal(hex.length, size * 2);
    assert.equal(Buffer.from(base64, "base64").toString("hex"), hex);
    assert.equal(Buffer.from(url, "base64url").toString("hex"), hex);
    assert.match(url, /^[\w-]+$/);
  }
  assert.notEqual(run("32")[0], run("32")[0]);
});

test("puts the chosen format first", () => {
  const [first, ...rest] = randomBytes.run({ size: "32", format: "url" });
  assert.equal(first.label.en, "Base64, safe for URLs");
  assert.match(first.value, /^[\w-]{43}$/);
  assert.deepEqual(
    rest.map((r) => r.label.en),
    ["The same in Hexadecimal", "The same in Base64"],
  );
  assert.equal(Buffer.from(first.value, "base64url").toString("hex"), rest[0].value);
});

test("rejects an impossible size", () => {
  for (const size of ["", "0", "1025", "1.5"]) assert.throws(() => run(size), /1 to 1024/, size);
});
