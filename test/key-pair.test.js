import test from "node:test";
import assert from "node:assert/strict";
import { createPrivateKey, createPublicKey, generateKeyPairSync } from "node:crypto";
import tool from "../tools/key-pair.js";
import sshKey from "../tools/ssh-key.js";
import { fingerprint, writePrivateKey, writePublicKey } from "../tools/ssh-write.js";

const run = async (values) => {
  const results = await tool.run({ comment: "", ...values }, "en");
  return results.map(({ value }) => value);
};

const KINDS = ["ed25519", "p256", "p384", "rsa2048"];

test("the private key in PEM is the one of the public key", async () => {
  for (const kind of KINDS) {
    const [publicKey, privateKey] = await run({ format: "pem", kind });
    const own = createPublicKey(createPrivateKey(privateKey)).export({ type: "spki", format: "pem" });
    assert.equal(own.trim(), publicKey, kind);
  }
});

test("the public key for SSH has the type, the comment and the fingerprint that its reader finds", async () => {
  for (const kind of KINDS) {
    const [publicKey, privateKey, hash] = await run({ format: "ssh", kind, comment: "ana@home" });
    const read = await sshKey.run({ text: publicKey }, "en");
    assert.equal(read[0].value, hash, kind);
    assert.ok(publicKey.endsWith(" ana@home"));
    assert.match(privateKey, /^-----BEGIN OPENSSH PRIVATE KEY-----\n[^]+\n-----END OPENSSH PRIVATE KEY-----\n$/);
  }
});

test("the private file starts as OpenSSH says, and has the public key and the comment", async () => {
  const jwk = generateKeyPairSync("ed25519").privateKey.export({ format: "jwk" });
  const body = writePrivateKey(jwk, "note").split("\n").slice(1, -2).join("");
  const bytes = Buffer.from(body, "base64");
  assert.ok(bytes.toString("latin1").startsWith("openssh-key-v1\0\0\0\0\x04none\0\0\0\x04none\0\0\0\0\0\0\0\x01"));
  const [, encoded] = writePublicKey(jwk, "").split(" ");
  assert.ok(bytes.includes(Buffer.from(encoded, "base64")));
  assert.ok(bytes.includes("\0\0\0\x04note"));
  assert.match(await fingerprint(jwk), /^SHA256:[\w+/]{43}$/);
});

test("the comment goes in one line", async () => {
  await assert.rejects(run({ format: "ssh", kind: "ed25519", comment: "a\nb" }), /in one line/);
});
