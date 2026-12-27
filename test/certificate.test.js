import test from "node:test";
import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import { certificate } from "../tools/index.js";

// Made with OpenSSL for these tests. Their private keys were thrown away.
const LEAF = certificate.fields[0].example;

const ROOT = `-----BEGIN CERTIFICATE-----
MIIB5DCCAYqgAwIBAgIUKFLo6+0V0Knvk0Y9CreRPmg9GPMwCgYIKoZIzj0EAwIw
PTELMAkGA1UEBhMCRVMxFzAVBgNVBAoMDlBydWViYSDDkWFuZMO6MRUwEwYDVQQD
DAxFeGFtcGxlIFJvb3QwIBcNMjYxMjI1MjA1NjI3WhgPMjA3NjEyMTIyMDU2Mjda
MD0xCzAJBgNVBAYTAkVTMRcwFQYDVQQKDA5QcnVlYmEgw5FhbmTDujEVMBMGA1UE
AwwMRXhhbXBsZSBSb290MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE968DmKh5
UzPCCjOQTKl8lHZsy1nYMMyfFx5AwNhC8zgQbHmI439sZduHlvHo4oclrWI77j+v
0txLXXoOsy90HqNmMGQwHQYDVR0OBBYEFCqKNrCPQAEpIi1Lxo4743AESn4sMB8G
A1UdIwQYMBaAFCqKNrCPQAEpIi1Lxo4743AESn4sMA4GA1UdDwEB/wQEAwIBBjAS
BgNVHRMBAf8ECDAGAQH/AgEBMAoGCCqGSM49BAMCA0gAMEUCIAcrym9+YUm6D3KO
Kn5P2x+lQ4YnYccGy9u//d8BedyxAiEArJY4joqihN59IkBaRfgKHvSZfDqpvCnE
pqQ0xSLTrk0=
-----END CERTIFICATE-----`;

const OLD = `-----BEGIN CERTIFICATE-----
MIIBmTCCAUugAwIBAgIUbXxssabGgTjZS6qV6MPNFEz8xOowBQYDK2VwMEIxDDAK
BgNVBAMMA29sZDEUMAgGA1UECwwBYTAIBgNVBAsMAWIxHDAaBgkqhkiG9w0BCQEW
DXhAZXhhbXBsZS5jb20wHhcNMjAwMTAxMDAwMDAwWhcNMjAwMjAxMDAwMDAwWjBC
MQwwCgYDVQQDDANvbGQxFDAIBgNVBAsMAWEwCAYDVQQLDAFiMRwwGgYJKoZIhvcN
AQkBFg14QGV4YW1wbGUuY29tMCowBQYDK2VwAyEAuwC/FI9GUDI6AhgUh7vcZLSf
d9hYYDnPxM535WIBtkSjUzBRMB0GA1UdDgQWBBSPD6HMIb84i4u1zb9++AZbZ+pp
VzAfBgNVHSMEGDAWgBSPD6HMIb84i4u1zb9++AZbZ+ppVzAPBgNVHRMBAf8EBTAD
AQH/MAUGAytlcANBAM89m8fjktKzSpDEkf7XYsBPPkJStpEbdb247K2Ou8pLJuXQ
nvalzl1hp4RmeeKRrQFanQzVs75OHSbndJEHfAk=
-----END CERTIFICATE-----`;

const REQUEST = `-----BEGIN CERTIFICATE REQUEST-----
MIIC0TCCAbkCAQAwFjEUMBIGA1UEAwwLZXhhbXBsZS5jb20wggEiMA0GCSqGSIb3
DQEBAQUAA4IBDwAwggEKAoIBAQC877C6UYExYwUYwoWK97rZUW4ltxD39bahpAjR
tls9SplA5zWPSy95sVdNBkYwG8BZiV+CXY13Rkegn6ekOTJKYMhNgLYU1o4TKZRV
V3j4N5dL2e/MYyHYViHQbwM9uhR6ywHA0b0IUplwcPDHauzeb5Wq8vcTmnsYDaFK
rEhgEwdMNgzMIX2awp1j5iRv2ZdPaN6OOtnYXb7PqTdeJkZeghjwfIy1IcuDZlSO
WjxF49Hy84EftgDPzz1l3QS0BSjcvCROH2Us2OEZmpLjxEs1Fs2lFEZ03vIbrpSK
WaU+UTQF8kt1/g1DusxyNN0Nzt3kFaWwHNXHjVXRPC+VKU0dAgMBAAGgdjB0Bgkq
hkiG9w0BCQ4xZzBlMGMGA1UdEQRcMFqCC2V4YW1wbGUuY29tgg0qLmV4YW1wbGUu
Y29thwTAAAIBhxAgAQ24AAAAAAAAAAAAAAABgQ1hQGV4YW1wbGUuY29thhVodHRw
czovL2V4YW1wbGUuY29tL3gwDQYJKoZIhvcNAQELBQADggEBAFw9ym3nDetJzK6W
48h0XQIY9opVQAxXu1mKQhfaf5ImVZbNUERYEchJa1Ec1C3b1v1BDFtRnFhuQ9w4
UiRtkLnuSwAfSm7JQ5k6t2ROP6yRRKPHTOJ0+S8wsF/bvXMi/cri3KWR57/CRKfJ
uQHsBltsJqKDysWbzcoJJYUrDXFgiTWoYDL8ID5C5qIjf/nPiw+DZNZGeVx0y3t4
ijvuYs9dEqdJCnutHRGrzbybQG3pIwxe9IjfcwWIpFpaJkAVj5pZ+IEY4THwn+Qn
R/kZ5RdQZmY07gw/dyySAJYVKcoAqI8RfcTuY47HAoiEIbJ4idNY0bQ10aGD1cvf
W/Sc/Kg=
-----END CERTIFICATE REQUEST-----`;

const run = async (text) =>
  Object.fromEntries((await certificate.run({ text }, "en")).map((r) => [r.label.en, r.value]));

test("agrees with Node.js", async () => {
  for (const pem of [LEAF, ROOT, OLD]) {
    const out = await run(pem);
    const real = new X509Certificate(pem);
    assert.equal(out["SHA-256 fingerprint"], real.fingerprint256);
    assert.equal(out["SHA-1 fingerprint"], real.fingerprint);
    assert.equal(BigInt(`0x${out["Serial number"].replaceAll(":", "")}`), BigInt(`0x${real.serialNumber}`));
    const [, from, to] = out["Validity (UTC)"].split("\n").map((line) => line.replace(/^\w+: /, ""));
    assert.deepEqual([Date.parse(from), Date.parse(to)], [Date.parse(real.validFrom), Date.parse(real.validTo)]);
  }
});

test("reads a server certificate", async () => {
  const out = await run(LEAF);
  assert.equal(out.Subject, "CN=example.com");
  assert.equal(out.Issuer, "C=ES\nO=Prueba Ñandú\nCN=Example Root");
  assert.equal(
    out["Valid for these names"],
    "example.com\n*.example.com\n192.0.2.1\n2001:db8::1\na@example.com\nhttps://example.com/x",
  );
  assert.equal(out["Public key"], "RSA, 2048 bits");
  assert.equal(out.Signature, "ECDSA, SHA-384");
  assert.equal(out.Uses, "sign data\nencrypt keys\nweb servers\nclients");
  assert.equal(out["Can issue certificates"], undefined);
  assert.match(out["Validity (UTC)"], /^Valid: \d+ days left/);
});

test("says when it leaves out a name", async () => {
  const bytes = Buffer.from(LEAF.split("\n").slice(1, -1).join(""), "base64");
  const REGISTERED_ID = 0x88;
  bytes[bytes.indexOf("a@example.com") - 2] = REGISTERED_ID; // Before the text go its kind and its length.
  assert.equal(
    (await run(bytes.toString("base64")))["Valid for these names"],
    `example.com
*.example.com
192.0.2.1
2001:db8::1
https://example.com/x
(1 of another kind, such as a Windows user, not shown here)`,
  );
});

test("reads an authority and an expired certificate", async () => {
  const root = await run(ROOT);
  const old = await run(OLD);
  assert.equal(root["Can issue certificates"], "Yes, with at most 1 below it");
  assert.equal(root["Public key"], "ECDSA, P-256");
  assert.match(root.Issuer, /also the issuer/);
  assert.equal(old.Subject, "CN=old\nOU=a\nOU=b\nemailAddress=x@example.com");
  assert.equal(old["Public key"], "Ed25519");
  assert.equal(old["Validity (UTC)"], "Expired\nFrom: 2020-01-01T00:00:00.000Z\nUntil: 2020-02-01T00:00:00.000Z");
});

test("reads a request", async () => {
  const out = await run(REQUEST);
  assert.equal(out.Subject, "CN=example.com");
  assert.match(out["Valid for these names"], /^example.com\n\*.example.com/);
  assert.equal(out.Signature, "RSA, SHA-256");
  assert.equal(out.Issuer, undefined);
});

test("checks the order of a chain", async () => {
  assert.match((await run(`${LEAF}\n${ROOT}`)).Chain, /^Each certificate/);
  assert.match((await run(`${ROOT}\n${LEAF}`)).Chain, /^Certificate 1 is not issued/);
  assert.equal((await run(`${LEAF}\n${ROOT}`))["2. Public key"], "ECDSA, P-256");
});

test("always says that signatures are not checked", async () => {
  for (const text of [LEAF, REQUEST, `${LEAF}\n${ROOT}`]) {
    assert.match((await run(text))["Keep in mind"], /does not check its signature/);
  }
});

test("accepts Base64 alone, other line breaks and text around it", async () => {
  const body = LEAF.split("\n").slice(1, -1).join("");
  for (const text of [body, LEAF.replaceAll("\n", "\r\n"), `subject: x\n${LEAF}\nmore`]) {
    assert.equal((await run(text)).Subject, "CN=example.com");
  }
});

test("reads a trusted certificate of OpenSSL", async () => {
  // What openssl x509 -trustout -addtrust serverAuth adds after the certificate.
  const extra = Buffer.from("300c300a06082b06010505070301", "hex");
  const bytes = Buffer.concat([Buffer.from(LEAF.split("\n").slice(1, -1).join(""), "base64"), extra]).toString(
    "base64",
  );
  const text = (type) => `-----BEGIN ${type}-----\n${bytes}\n-----END ${type}-----`;
  assert.deepEqual(await run(text("TRUSTED CERTIFICATE")), await run(LEAF));
  await assert.rejects(run(text("CERTIFICATE")), /damaged/);
});

test("explains what is wrong", async () => {
  await assert.rejects(run("hello"), /BEGIN CERTIFICATE/);
  await assert.rejects(run("-----BEGIN PRIVATE KEY-----\nMC4=\n-----END PRIVATE KEY-----"), /private key/);
  const bytes = Buffer.from(LEAF.split("\n").slice(1, -1).join(""), "base64");
  const pem = (b) => `-----BEGIN CERTIFICATE-----\n${b.toString("base64")}\n-----END CERTIFICATE-----`;
  for (const cut of [1, 3, 5, 50, bytes.length - 1]) {
    await assert.rejects(run(pem(bytes.subarray(0, cut))), /damaged/, String(cut));
  }
  // Whatever byte is changed, it answers or explains, and never crashes.
  for (let i = 0; i < bytes.length; i += 3) {
    const changed = Buffer.from(bytes);
    changed[i] ^= 0xff;
    await run(pem(changed)).catch((e) => assert.ok(e.text, `${i}: ${e.stack}`));
  }
});
