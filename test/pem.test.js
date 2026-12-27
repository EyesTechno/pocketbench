import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { certificate, jwk, jwt } from "../tools/index.js";

const CERTIFICATE = certificate.fields[0].example;
const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

const values = (parts) => parts.map(({ value }) => value);
const convert = async (text) => values(await jwk.run({ text }));
const read = async (text) => values(await certificate.run({ text }, "en"));
const inLines = (text) => btoa(text).replace(/.{76}/g, "$&\n");

function check(key) {
  const body = [{ alg: "RS256" }, { sub: "ana" }].map((part) => btoa(JSON.stringify(part)).replace(/=/g, "")).join(".");
  const signature = sign("sha256", Buffer.from(body), privateKey).toString("base64url");
  return jwt.run({ text: `${body}.${signature}`, key }, "en");
}

test("reads a PEM with its line breaks written, as in a JSON or a .env", async () => {
  const written = (pem) => pem.replaceAll("\n", "\\n");
  assert.deepEqual(await read(`"${written(CERTIFICATE)}"`), await read(CERTIFICATE));
  assert.deepEqual(await read(CERTIFICATE.replaceAll("\n", "\\r\\n")), await read(CERTIFICATE));
  assert.deepEqual(await convert(`PRIVATE_KEY="${written(privateKey)}"`), await convert(privateKey));
  assert.match((await check(written(publicKey))).at(-1).value, /^Correct/);
});

test("reads a PEM in Base64, as in the files of Kubernetes", async () => {
  assert.deepEqual(await read(btoa(CERTIFICATE)), await read(CERTIFICATE));
  assert.deepEqual(await read(inLines(CERTIFICATE)), await read(CERTIFICATE));
  assert.deepEqual(await convert(btoa(privateKey)), await convert(privateKey));
  assert.match((await check(btoa(publicKey))).at(-1).value, /^Correct/);
  const config = [
    "clusters:",
    "- cluster:",
    `    certificate-authority-data: ${btoa(CERTIFICATE)}`,
    "    server: https://example.com",
    "users:",
    "- user:",
    `    client-certificate-data: ${btoa(CERTIFICATE)}`,
    `    client-key-data: ${btoa(privateKey)}`,
  ].join("\n");
  const found = await certificate.run({ text: config }, "en");
  const subjects = found.filter(({ label }) => label.en.endsWith("Subject"));
  assert.deepEqual(values(subjects), ["CN=example.com", "CN=example.com"]);
});

test("does not change a shared secret that looks like a PEM", async () => {
  const [header, claims] = [{ alg: "HS256" }, {}].map((part) => btoa(JSON.stringify(part)).replace(/=/g, ""));
  const secret = btoa(publicKey);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${claims}`));
  const token = `${header}.${claims}.${Buffer.from(bytes).toString("base64url")}`;
  assert.match((await jwt.run({ text: token, key: secret }, "en")).at(-1).value, /^Correct/);
});
