import test from "node:test";
import assert from "node:assert/strict";
import { urlEncode } from "../tools/index.js";

const run = (text, mode, kind) => urlEncode.run({ text, mode, kind });

test("encodes each kind of text", () => {
  assert.equal(run("a b&c=ñ/🎉+", "encode", "value"), "a%20b%26c%3D%C3%B1%2F%F0%9F%8E%89%2B");
  assert.equal(run("a b&c=ñ/+*~", "encode", "form"), "a+b%26c%3D%C3%B1%2F%2B*%7E");
  assert.equal(run("https://a.b/c d?q=ñ&r=%20#x", "encode", "address"), "https://a.b/c%20d?q=%C3%B1&r=%20#x");
  assert.equal(run("http://[2001:db8::1]:80/a[0]", "encode", "address"), "http://[2001:db8::1]:80/a%5B0%5D");
  assert.equal(run("50% off", "encode", "address"), "50%25%20off");
});

test("decodes what it encodes", () => {
  const text = "50% + a/b?c=d&e #ñ🎉\n~!'()*";
  for (const kind of ["value", "form", "address"]) assert.equal(run(run(text, "encode", kind), "decode", kind), text);
  assert.equal(run("a%2Fb%20c+d", "decode", "address"), "a%2Fb c+d");
  assert.equal(run("a+b", "decode", "value"), "a+b");
});

test("explains what it cannot convert", () => {
  for (const text of ["100%", "%zz", "%ff", "%C3"]) assert.throws(() => run(text, "decode", "value"), /valid code/);
  assert.throws(() => run("\ud83c", "encode", "form"), /half of a character/);
});
