import test from "node:test";
import assert from "node:assert/strict";
import { totp } from "../tools/index.js";

const run = async (values) =>
  (await totp.run({ digits: "6", period: "30", algorithm: "SHA-1", time: "", ...values })).map((r) => r.value);

// The secrets of RFC 6238 repeat 1234567890 up to the size of each hash.
const SECRETS = {
  "SHA-1": "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
  "SHA-256": "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZA",
  "SHA-512": "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNA",
};

test("matches RFC 6238", async () => {
  for (const [time, algorithm, code] of [
    ["59", "SHA-1", "94287082"],
    ["59", "SHA-256", "46119246"],
    ["59", "SHA-512", "90693936"],
    ["1111111109", "SHA-1", "07081804"],
    ["1111111111", "SHA-256", "67062674"],
    ["1234567890", "SHA-512", "93441116"],
    ["2000000000", "SHA-1", "69279037"],
    ["20000000000", "SHA-1", "65353130"],
    ["20000000000", "SHA-256", "77737706"],
    ["20000000000", "SHA-512", "47863826"],
  ]) {
    assert.equal(
      (await run({ text: SECRETS[algorithm], algorithm, time, digits: "8" }))[0],
      code,
      `${time} ${algorithm}`,
    );
  }
});

test("says how long the code lasts and which one is next", async () => {
  assert.deepEqual(await run({ text: SECRETS["SHA-1"], time: "59", digits: "8" }), ["94287082", "1", "37359152"]);
  assert.equal((await run({ text: SECRETS["SHA-1"], time: "60" }))[1], "30");
  const [code, left] = await run({ text: SECRETS["SHA-1"] });
  assert.match(code, /^\d{6}$/);
  assert.ok(left >= 1 && left <= 30);
});

test("reads otpauth addresses, spaces and dates", async () => {
  const time = "1970-01-01T00:00:59Z";
  assert.equal(
    (await run({ text: ` otpauth://totp/Shop:ana?secret=${SECRETS["SHA-256"]}&algorithm=SHA256&digits=8`, time }))[0],
    "46119246",
  );
  assert.equal((await run({ text: `otpauth://totp/a?secret=${SECRETS["SHA-1"]}`, time, digits: "8" }))[0], "287082");
  assert.equal((await run({ text: "gezd gnbv-gy3t qojq gezd gnbv gy3t qojq====", time }))[0], "287082");
});

test("explains mistakes", async () => {
  for (const [values, message] of [
    [{ text: "0189" }, /Base32/],
    [{ text: " " }, /secret/],
    [{ text: "otpauth://hotp/a?secret=AAAA" }, /time/],
    [{ text: "otpauth://totp/a" }, /secret/],
    [{ text: "otpauth://totp/a?secret=AAAA&digits=99" }, /digits/],
    [{ text: "otpauth://totp/a?secret=AAAA&algorithm=MD5" }, /hash/],
    [{ text: "AAAA", period: "0" }, /lasts/],
    [{ text: "AAAA", time: "soon" }, /moment/],
    [{ text: "AAAA", time: "2026-02-30" }, /moment/],
    [{ text: "AAAA", time: "1/2" }, /moment/],
  ]) {
    await assert.rejects(run(values), message);
  }
});
