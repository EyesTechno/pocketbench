import test from "node:test";
import assert from "node:assert/strict";
import { hmac } from "../tools/index.js";

const run = async (values) =>
  Object.fromEntries(
    (await hmac.run({ format: "text", algorithm: "SHA-256", expected: "", ...values }, "en")).map((r) => [
      r.label.en,
      r.value,
    ]),
  );

const jefe = { text: "what do ya want for nothing?", key: "Jefe" };
const signature = "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843";

test("matches RFC 4231 and RFC 2202", async () => {
  assert.equal((await run(jefe)).Hexadecimal, signature);
  assert.equal((await run({ ...jefe, algorithm: "SHA-1" })).Hexadecimal, "effcdf6ae5eb2fa2d27416d5f184df9c259a7c79");
  assert.equal(
    (await run({ text: "Hi There", key: "0b".repeat(20), format: "hex", algorithm: "SHA-512" })).Hexadecimal,
    "87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854",
  );
  // A key longer than the block of the hash.
  assert.equal(
    (
      await run({
        text: "Test Using Larger Than Block-Size Key - Hash Key First",
        key: Buffer.alloc(131, 0xaa).toString("base64"),
        format: "base64",
      })
    ).Hexadecimal,
    "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54",
  );
});

test("checks a signature in any usual form", async () => {
  const base64 = Buffer.from(signature, "hex");
  for (const expected of [
    signature,
    ` ${signature.toUpperCase()} `,
    `sha256=${signature}`,
    base64.toString("base64"),
    base64.toString("base64url"),
  ]) {
    assert.match((await run({ ...jefe, expected }))["Does it match?"], /^Yes/, expected);
  }
  for (const expected of [signature.slice(1), signature.replace("5", "6"), "sha256=x"]) {
    assert.match((await run({ ...jefe, expected }))["Does it match?"], /^No/, expected);
  }
  assert.equal((await run(jefe))["Does it match?"], undefined);
});

test("rejects an empty or invalid key", async () => {
  await assert.rejects(run({ ...jefe, key: "" }), /Type a key/);
  for (const key of ["abc", "zz"]) await assert.rejects(run({ ...jefe, key, format: "hex" }), /not hexadecimal/);
  await assert.rejects(run({ ...jefe, key: "%", format: "base64" }), /not Base64/);
});
