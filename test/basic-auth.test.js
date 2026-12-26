import test from "node:test";
import assert from "node:assert/strict";
import { basicAuth } from "../tools/index.js";

const run = (text) => basicAuth.run({ text }, "en").map((r) => r.value);

test("matches the examples of RFC 7617", () => {
  assert.equal(run("Aladdin:open sesame")[0], "Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==");
  assert.equal(run("test:123£")[0], "Authorization: Basic dGVzdDoxMjPCow==");
});

test("reads a header", () => {
  for (const text of [
    "Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==",
    " authorization: basic QWxhZGRpbjpvcGVuIHNlc2FtZQ== ",
    "Proxy-Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ",
  ]) {
    assert.deepEqual(run(text), ["Aladdin", "open sesame"], text);
  }
  assert.deepEqual(run(run("ñ:a:b:")[0]), ["ñ", "a:b:"]);
  assert.deepEqual(run(run("key:")[0]), ["key", "(empty)"]);
});

test("keeps spaces and explains mistakes", () => {
  assert.deepEqual(run(run("a: b ")[0]), ["a", " b "]);
  assert.throws(() => run("Aladdin"), /colon/);
  assert.throws(() => run("a:b\u0007"), /Control/);
  assert.throws(() => run("Basic %%%"), /not valid Base64/);
  assert.throws(() => run("Basic /w=="), /not valid Base64/);
  assert.throws(() => run("Basic QWxhZGRpbg=="), /no colon/);
});
