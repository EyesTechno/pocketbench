import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { hash } from "../tools/index.js";

const read = async (text, format = "hex") =>
  Object.fromEntries((await hash.run({ text, format })).map((r) => [r.label.en, r.value]));

test("matches the examples of FIPS 180", async () => {
  const out = await read("abc");
  assert.equal(out["SHA-1"], "a9993e364706816aba3e25717850c26c9cd0d89d");
  assert.equal(out["SHA-256"], "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(
    out["SHA-384"],
    "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7",
  );
  assert.equal(
    out["SHA-512"],
    "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
  );
});

test("hashes the UTF-8 bytes of a long text", async () => {
  const text = "ñ 🎉\n".repeat(50000);
  assert.equal((await read(text, "base64"))["SHA-512"], createHash("sha512").update(text).digest("base64"));
});

test("writes integrity attributes, without SHA-1", async () => {
  const out = await read("alert('Hello, world.');", "sri");
  assert.equal(out["SHA-384"], "sha384-H8BRh8j48O9oYatfu5AZzq6A9RINhZO5H16dQZngK7T62em8MUt1FLm52t+eX6xO");
  assert.equal(out["SHA-1"], undefined);
});
