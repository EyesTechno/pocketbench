import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, generateKeyPairSync, sign } from "node:crypto";
import { jwt } from "../tools/index.js";

const part = (data) => Buffer.from(typeof data === "string" ? data : JSON.stringify(data)).toString("base64url");
const token = (payload, header = { alg: "HS256" }, signature = "c2ln") =>
  `${part(header)}.${part(payload)}.${signature}`;
const read = async (text, key = "", base64 = false) =>
  Object.fromEntries((await jwt.run({ text, key, base64 }, "en")).map((r) => [r.label.en, r.value]));

test("reads the example of RFC 7519", async () => {
  const out = await read(
    "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
  );
  assert.deepEqual(JSON.parse(out.Header), { typ: "JWT", alg: "HS256" });
  assert.deepEqual(JSON.parse(out.Claims), { iss: "joe", exp: 1300819380, "http://example.com/is_root": true });
  assert.equal(out["Dates (UTC)"], "Expires: 2011-03-22T18:43:00.000Z (expired)");
  assert.match(out.Signature, /^Not verified/);
});

test("accepts a Bearer header, line breaks and Unicode", async () => {
  const text = token({ name: "Íñigo 🎉" });
  assert.equal(JSON.parse((await read(`Bearer ${text.slice(0, 20)}\n${text.slice(20)}\n`)).Claims).name, "Íñigo 🎉");
});

test("keeps long numbers exact", async () => {
  assert.equal((await read(token('{"id":12345678901234567891}'))).Claims, '{\n  "id": 12345678901234567891\n}');
  await assert.rejects(read(token("12345678901234567891")), /claims/);
  assert.match(
    Object.values(await read(token('{"exp":1700000000.12345678901}'))).join("\n"),
    /2023-11-14T22:13:20.123Z/,
  );
});

test("marks future dates and leaves out impossible ones", async () => {
  const later = Math.floor(Date.now() / 1000) + 3600;
  const dates = (await read(token({ exp: later, nbf: later, iat: 1e300 })))["Dates (UTC)"].split("\n");
  assert.equal(dates.length, 2);
  assert.match(dates[0], /^Valid from: .*\(in the future\)$/);
  assert.match(dates[1], /^Expires: .*Z$/);
  assert.equal((await read(token({ exp: "soon" })))["Dates (UTC)"], undefined);
});

test("warns about tokens without a signature", async () => {
  assert.match((await read(token({}, { alg: "none" }, ""))).Signature, /not signed/);
  assert.match((await read(token({}, { alg: "HS256" }, ""), "secret")).Signature, /not signed/);
});

test("explains what is wrong", async () => {
  await assert.rejects(read("a.b"), /three parts/);
  await assert.rejects(read("a.b.c.d.e"), /encrypted/);
  await assert.rejects(read(`${part("no")}.${part({})}.x`), /first part/);
  for (const bad of ["[1]", "null", "{"]) await assert.rejects(read(`${part({})}.${part(bad)}.x`), /second part/);
});

test("checks the signature of RFC 7515 with its key", async () => {
  const text =
    "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  const secret = "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow";
  assert.match((await read(text, JSON.stringify({ kty: "oct", k: secret }))).Signature, /^Correct/);
  assert.match((await read(text, `${secret}\n`, true)).Signature, /^Correct/);
  assert.match((await read(text, secret)).Signature, /^Not correct/);
});

test("checks every algorithm", async () => {
  const secret = "contraseña";
  const KINDS = {
    HS: null,
    RS: ["rsa", { modulusLength: 2048 }],
    PS: ["rsa", { modulusLength: 2048 }],
    ES256: ["ec", { namedCurve: "P-256" }],
    ES384: ["ec", { namedCurve: "P-384" }],
    ES512: ["ec", { namedCurve: "P-521" }],
    EdDSA: ["ed25519"],
  };
  for (const alg of [
    "HS256",
    "HS384",
    "HS512",
    "RS256",
    "RS384",
    "RS512",
    "PS256",
    "PS512",
    "ES256",
    "ES384",
    "ES512",
    "EdDSA",
  ]) {
    const body = token({ sub: "ana" }, { alg, kid: "b" }, "").slice(0, -1);
    const hash = `sha${alg.slice(2)}`;
    const kind = KINDS[alg] || KINDS[alg.slice(0, 2)];
    let signature;
    let keys = [secret];
    if (alg.startsWith("HS")) {
      signature = createHmac(hash, secret).update(body).digest("base64url");
    } else {
      const { publicKey, privateKey } = generateKeyPairSync(...kind);
      const own = publicKey.export({ format: "jwk" });
      signature = sign(alg === "EdDSA" ? null : hash, Buffer.from(body), {
        key: privateKey,
        dsaEncoding: "ieee-p1363",
        ...(alg.startsWith("PS") && { padding: 6, saltLength: -1 }),
      }).toString("base64url");
      const other = generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey.export({ format: "jwk" });
      keys = [
        publicKey.export({ type: "spki", format: "pem" }),
        JSON.stringify({ ...own, use: "sig" }),
        JSON.stringify({
          keys: [
            { ...other, kid: "a" },
            { ...own, kid: "b" },
          ],
        }),
      ];
      if (kind[0] === "rsa") keys.push(publicKey.export({ type: "pkcs1", format: "pem" }));
    }
    for (const key of keys) {
      assert.match((await read(`${body}.${signature}`, key)).Signature, /^Correct/, alg);
      assert.match(
        (await read(`${body.replace(/\..*/, `.${part({ sub: "eva" })}`)}.${signature}`, key)).Signature,
        /^Not correct/,
        alg,
      );
    }
  }
});

test("checks the signature with the certificate of who signed", async () => {
  // Made with OpenSSL for this test. Its private key was thrown away.
  const text =
    "eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiJhbmEifQ.OrUfsv4SnBsHwY3CkFVbrSl6hukLEbzuk9QgcRDi9OBBHj27-nXBxfrBBWDnq3Rr9vRyk0RMK8UROCqjQWD-og";
  const certificate = `-----BEGIN CERTIFICATE-----
MIIBgzCCASmgAwIBAgIUWtLyp89yTP3cw2PL5LFNNf8fZ2IwCgYIKoZIzj0EAwIw
FjEUMBIGA1UEAwwLZXhhbXBsZS5jb20wIBcNMjYxMjI3MTM0NzE4WhgPMjA3NjA0
MDgxMzQ3MThaMBYxFDASBgNVBAMMC2V4YW1wbGUuY29tMFkwEwYHKoZIzj0CAQYI
KoZIzj0DAQcDQgAEgv79AOYyHmcg3dKNlKrRQwYT51gKP7cNZYAI8bwWGcdJs7AO
yrlbfWjirt7auo0ynDg5y/h2SWTrSKSaNlYAmKNTMFEwHQYDVR0OBBYEFAr26txa
KP2UDNO2Ssf3AZ4smxEfMB8GA1UdIwQYMBaAFAr26txaKP2UDNO2Ssf3AZ4smxEf
MA8GA1UdEwEB/wQFMAMBAf8wCgYIKoZIzj0EAwIDSAAwRQIhAPv4NdKONHv4g76D
eIMWShkMzGq68L1ys+/snDQGrUDOAiBmSPumghqFOkGY7VN7Erexx5tn1Ydxc2pA
6wiag+FXAg==
-----END CERTIFICATE-----`;
  assert.match((await read(text, certificate)).Signature, /^Correct/);
  const other = text.replace(/\..*\./, `.${part({ sub: "eva" })}.`);
  assert.match((await read(other, certificate)).Signature, /^Not correct/);
});

test("explains a key that does not fit and still shows the token", async () => {
  const pem = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey.export({ type: "spki", format: "pem" });
  for (const [alg, key, message, base64] of [
    ["HS256", pem, /do not trust this token/],
    ["RS256", "secret", /needs a public key/],
    ["ES256", pem, /does not work with ES256/],
    ["RS256", "{", /not valid JSON/],
    ["RS256", '{"keys":[{},{}]}', /kid/],
    ["XX1", "a", /cannot be checked/],
    ["HS256", "%", /not Base64/, true],
  ]) {
    const out = await read(token({ sub: "ana" }, { alg }), key, base64);
    assert.match(out.Signature, message);
    assert.match(out.Claims, /ana/);
  }
});
