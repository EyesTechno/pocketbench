import test from "node:test";
import assert from "node:assert/strict";
import { sshKey } from "../tools/index.js";

const run = async (text) => Object.fromEntries((await sshKey.run({ text }, "en")).map((r) => [r.label.en, r.value]));

// Key, fingerprint and size as written by ssh-keygen.
const KEYS = [
  [
    "ssh-rsa " +
      "AAAAB3NzaC1yc2EAAAADAQABAAAAgQCyDQICWVN8TBnNqLP+SHaKLZn6lH7NTS71DeSEp62t3zS/VikZ03Dhi12yoS5RE2OSX+BRLfqVeACHYjM+fVlSQ0VsIAEvrWH3O/d1N/MiN6LEZRg12TFqX5FmfvnipEIe9BJDNBM2/BCuYLQMx4kZS2CRFbItadTcnnLvmQip/Q== " +
      "test rsa",
    "SHA256:8sIwbRy1Gn9JX8EWI79U9lzqls1buuf8lQwsXVNkjVo",
    "RSA, 1024 bits",
    /Too short/,
  ],
  [
    "ssh-rsa " +
      "AAAAB3NzaC1yc2EAAAADAQABAAABgQDFYk9i4DKtR6WVUrT55clqKBY3+DytDTEAXIVuTx80IIwmeBfsc0piFwh9WmWNmWSr40q4dbi31AEk/hfQ161bqW+FkDTxcL6N3hUJVmJqURT661BRy/FXqCdm0kAVbdqYjTIvGaCtIbpzNAYQrDP1PmgAGzB8W7Iw2IbvnXLIwYWAGBJj1Df+kaMcslW1VrcWbTABUH3lmddcCqtWgI7amtH6yKaXI7s6ou7dRbghHkLTiybWbA4fGrnFNjM+DnAv03BTwd1j/fYai9ZvcozrW/cU6CmTbA6I11ihTV72xrpVZn63dJHe3qqCfBejJl2siKIXMCTzTKEvkQG8imuXHzrG5p0WxH1witKFkydLg4gwNVGlpsAPRhvxiBkZq6pv0EGIUUNzbpuY5QEbpRdigQa3FyMZSQpPi+pWdJUnrSebMKOc5wcDkFsFFKuQaK1RRvsBvjaYO3iB5vQ4P5DzKqgJSzyu+SmPf1k4zb37D+KsAyjWfyoY3SDtqczygBs= " +
      "test rsa",
    "SHA256:CoDgFt7WnJm3Mmv/F0r9svUUVX75qxCOo+yJbYVAPX8",
    "RSA, 3072 bits",
    /Fine for now/,
  ],
  [
    "ecdsa-sha2-nistp384 " +
      "AAAAE2VjZHNhLXNoYTItbmlzdHAzODQAAAAIbmlzdHAzODQAAABhBKsTqwUEeiGAY6U0/fT1G543h0yH635BmKWPa2bPEzvyUh9l8Gzux5fEZcJIIp9aBG1RhbKr8zCyiLtosTXtYDGtmVE8LQ1ZILPhh3HeQaWyKgBzER5AEri3wUjx0gS9BA== " +
      "test ecdsa",
    "SHA256:wzlmdCuUmnqLvzQrSiO//kd9QwIFSNYp0t/x2AD2GhQ",
    "ECDSA, 384 bits",
    /Good/,
  ],
  [
    "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIEkOs0ldgZd4S/BKUKsllH0gnfC7ReWDr3fkJXX9jM5E test ed25519",
    "SHA256:cTaVejouz9dCwnRwfSe9LqADX5JlD9M+sUmemABBCdQ",
    "Ed25519, 256 bits",
    /Good/,
  ],
];

test("agrees with ssh-keygen", async () => {
  for (const [key, print, type, advice] of KEYS) {
    const out = await run(key);
    assert.deepEqual([out.Fingerprint, out.Type], [print, type]);
    assert.match(out["Is it safe?"], advice);
    assert.match(out.Comment, /^test /);
  }
});

test("knows the published key of GitHub", async () => {
  assert.equal((await run(sshKey.fields[0].example)).Fingerprint, "SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU");
});

test("reads authorized_keys and known_hosts", async () => {
  const [key, print] = KEYS[3];
  const bare = key.split(" ").slice(0, 2).join(" ");
  const out = await run(`# my keys\ncommand="echo ssh-rsa hi",no-pty ${key}\n\nexample.com,192.0.2.1 ${bare}\r\n`);
  assert.deepEqual([out["1. Fingerprint"], out["2. Fingerprint"], out["2. Comment"]], [print, print, undefined]);
});

test("explains mistakes", async () => {
  const [type, body] = KEYS[3][0].split(" ");
  for (const text of ["hello", `ssh-rsa ${body}`, `${type} ${body.slice(0, 40)}`, `${type} AAAA`, `${type} ////////`]) {
    await assert.rejects(run(text), /Line 1 is not/, text);
  }
  await assert.rejects(run("-----BEGIN OPENSSH PRIVATE KEY-----"), /private key/);
  await assert.rejects(run(" # nothing"), /Paste a public key/);
});

test("says the line of the mistake as it is in the text", async () => {
  await assert.rejects(run(`# my keys\n\n${KEYS[3][0]}\nhello`), /Line 4 is not/);
});
