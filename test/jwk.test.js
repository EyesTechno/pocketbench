import test from "node:test";
import assert from "node:assert/strict";
import { createPublicKey, generateKeyPairSync } from "node:crypto";
import { jwk } from "../tools/index.js";

const run = async (text) => (await jwk.run({ text })).map((r) => r.value);

test("matches the thumbprints of RFC 7638 and RFC 8037", async () => {
  const rsa = {
    kty: "RSA",
    n: "0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw",
    e: "AQAB",
    alg: "RS256",
    kid: "2011-04-29",
  };
  assert.equal((await run(JSON.stringify(rsa))).at(-1), "NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs");
  const okp = { kty: "OKP", crv: "Ed25519", x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo" };
  const [key, print] = await run(jwk.fields[0].example);
  assert.deepEqual(JSON.parse(key), okp);
  assert.equal(print, "kPrK_qmxVWaYVA9wwBF6Iuo3vVzz7TxHCTwXBygrS4k");
});

test("converts every kind both ways, as Node.js does", async () => {
  for (const [type, options] of [
    ["rsa", { modulusLength: 2048 }],
    ["ec", { namedCurve: "P-256" }],
    ["ec", { namedCurve: "P-384" }],
    ["ec", { namedCurve: "P-521" }],
    ["ed25519"],
    ["x25519"],
  ]) {
    const { publicKey, privateKey } = generateKeyPairSync(type, options);
    const pem = privateKey.export({ type: "pkcs8", format: "pem" });
    const [open, secret, print] = await run(pem);
    assert.deepEqual(JSON.parse(open), publicKey.export({ format: "jwk" }));
    assert.deepEqual(JSON.parse(secret), privateKey.export({ format: "jwk" }));
    const [openPem, secretPem, samePrint] = await run(
      JSON.stringify({ ...JSON.parse(secret), use: "sig", key_ops: ["verify"], ext: false }),
    );
    assert.equal(`${openPem}\n`, publicKey.export({ type: "spki", format: "pem" }));
    assert.ok(createPublicKey(secretPem).equals(publicKey));
    assert.equal(samePrint, print);
    // A public key must never show the private part.
    assert.doesNotMatch((await run(publicKey.export({ type: "spki", format: "pem" }))).join(), /"d"/);
  }
});

test("explains what it cannot convert", async () => {
  const curve = generateKeyPairSync("ec", { namedCurve: "secp256k1" }).publicKey;
  for (const [text, message] of [
    ["hello", /starts with/],
    ["{", /JSON/],
    ['{"keys":[]}', /JWKS/],
    ['{"kty":"oct","k":"AA"}', /shared secret/],
    ["{}", /cannot read/],
    ['{"kty":"RSA","n":"AA"}', /cannot read/],
    ["-----BEGIN RSA PRIVATE KEY-----\nAA==\n-----END RSA PRIVATE KEY-----", /openssl pkey/],
    ["-----BEGIN ENCRYPTED PRIVATE KEY-----\nAA==\n-----END ENCRYPTED PRIVATE KEY-----", /password/],
    ["-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----", /cannot read/],
    [curve.export({ type: "spki", format: "pem" }), /cannot read/],
  ]) {
    await assert.rejects(run(text), message, text);
  }
});
