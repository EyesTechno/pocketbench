import test from "node:test";
import assert from "node:assert/strict";
import { jwt } from "../tools/index.js";

const part = (data) => Buffer.from(typeof data === "string" ? data : JSON.stringify(data)).toString("base64url");
const token = (payload, header = { alg: "HS256" }, signature = "c2ln") => `${part(header)}.${part(payload)}.${signature}`;
const read = (text) => Object.fromEntries(jwt.run({ text }, "en").map((r) => [r.label.en, r.value]));

test("reads the example of RFC 7519", () => {
  const out = read("eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
  assert.deepEqual(JSON.parse(out.Header), { typ: "JWT", alg: "HS256" });
  assert.deepEqual(JSON.parse(out.Claims), { iss: "joe", exp: 1300819380, "http://example.com/is_root": true });
  assert.equal(out["Dates (UTC)"], "Expires: 2011-03-22T18:43:00.000Z (expired)");
  assert.match(out.Signature, /^Not verified/);
});

test("accepts a Bearer header, line breaks and Unicode", () => {
  const text = token({ name: "Íñigo 🎉" });
  assert.equal(JSON.parse(read(`Bearer ${text.slice(0, 20)}\n${text.slice(20)}\n`).Claims).name, "Íñigo 🎉");
});

test("marks future dates and leaves out impossible ones", () => {
  const later = Math.floor(Date.now() / 1000) + 3600;
  const dates = read(token({ exp: later, nbf: later, iat: 1e300 }))["Dates (UTC)"].split("\n");
  assert.equal(dates.length, 2);
  assert.match(dates[0], /^Valid from: .*\(in the future\)$/);
  assert.match(dates[1], /^Expires: .*Z$/);
  assert.equal(read(token({ exp: "soon" }))["Dates (UTC)"], undefined);
});

test("warns about tokens without a signature", () => {
  assert.match(read(token({}, { alg: "none" }, "")).Signature, /not signed/);
  assert.match(read(token({}, { alg: "HS256" }, "")).Signature, /not signed/);
});

test("explains what is wrong", () => {
  assert.throws(() => read("a.b"), /three parts/);
  assert.throws(() => read("a.b.c.d.e"), /encrypted/);
  assert.throws(() => read(`${part("no")}.${part({})}.x`), /first part/);
  for (const bad of ["[1]", "null", "{"]) assert.throws(() => read(`${part({})}.${part(bad)}.x`), /second part/);
});
