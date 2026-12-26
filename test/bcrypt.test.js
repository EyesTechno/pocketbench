import test from "node:test";
import assert from "node:assert/strict";
import tool from "../tools/bcrypt.js";
import { decode, encode } from "../tools/bcrypt-hash.js";
import { startingValues } from "./helpers.js";

const run = async (values) => {
  const results = await tool.run({ ...startingValues(tool.fields), user: "", cost: "4", ...values }, "en");
  return Object.fromEntries(results.map(({ label, value }) => [label.en, value]));
};
const check = async (password, hash) => (await run({ action: "check", password, hash }))["Does it match?"];
const saying = (part) => (error) => error.message.includes(part);

test("knows the password of hashes that other programs made", async () => {
  const hashes = {
    abc: "$2a$10$WvvTPHKwdBJ3uk0Z37EMR.hLA2W6N9AEBhEgrAOljy2Ae5MtaSIUi",
    "correct horse battery staple": "$2b$10$1hxmabQBYOyfuInyLmEDb.1qLE/bjwBOAjyAiOFKYRX34LBra42Ma",
  };
  for (const [password, hash] of Object.entries(hashes)) {
    assert.match(await check(password, hash), /^Yes/);
    assert.match(await check(`${password}!`, hash), /^No/);
  }
});

test("creates a hash that it recognizes, different each time", async () => {
  const { Hash: hash } = await run({ password: "ñ 🎉" });
  assert.match(hash, /^\$2b\$04\$[./\dA-Za-z]{53}$/);
  assert.match(await check("ñ 🎉", hash), /^Yes/);
  assert.notEqual((await run({ password: "ñ 🎉" })).Hash, hash);
});

test("writes the line of a user for .htpasswd, and reads it", async () => {
  const { "Line for .htpasswd": line } = await run({ password: "secret", user: "ana" });
  assert.match(line, /^ana:\$2y\$04\$/);
  assert.match(await check("secret", line), /^Yes/);
});

test("its Base64 gives back the same bytes", () => {
  const bytes = Uint8Array.from({ length: 16 }, (_, i) => i * 17);
  assert.deepEqual(decode(encode(bytes), 16), bytes);
});

test("says what is wrong", async () => {
  await assert.rejects(run({ password: "" }), saying("Write a password"));
  await assert.rejects(run({ password: "ñ".repeat(37) }), saying("has 74"));
  await assert.rejects(run({ password: "a", user: "a:b" }), saying("colon"));
  await assert.rejects(check("a", " "), saying("Paste the hash"));
  await assert.rejects(check("a", "$1$abc"), saying("not a bcrypt hash"));
  await assert.rejects(check("a", `$2b$31$${"a".repeat(53)}`), saying("cost is 31"));
});
