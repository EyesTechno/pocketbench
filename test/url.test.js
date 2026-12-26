import test from "node:test";
import assert from "node:assert/strict";
import { url } from "../tools/index.js";

const parts = (text) => Object.fromEntries(url.run({ text }).map(({ label, value }) => [label.en, value]));

test("splits a full address", () => {
  assert.deepEqual(parts(" https://ana:p%40ss@Example.com:8443/a%20b?x=1&x=2&y=a+b&z#t%C3%BA "), {
    Address: "https://ana:p%40ss@example.com:8443/a%20b?x=1&x=2&y=a+b&z#t%C3%BA",
    Protocol: "https",
    User: "ana",
    Password: "p@ss",
    Host: "example.com",
    Port: "8443",
    Path: "/a b",
    "Query parameters": "x = 1\nx = 2\ny = a b\nz = ",
    "Query parameters as JSON": JSON.stringify({ x: ["1", "2"], y: "a b", z: "" }, null, 2),
    Fragment: "tú",
  });
});

test("adds https and the usual port", () => {
  assert.equal(parts("example.com/a").Address, "https://example.com/a");
  assert.equal(parts("localhost:3000").Port, "3000");
  assert.equal(parts("http://[::1]/").Port, "80");
  assert.equal(parts("mañana.com").Host, "xn--maana-pta.com");
});

test("reads other kinds of address and odd parameters", () => {
  assert.deepEqual(parts("mailto:ana@example.com"), {
    Address: "mailto:ana@example.com",
    Protocol: "mailto",
    Path: "ana@example.com",
  });
  assert.equal(parts("https://a.b/%ff?q=%zz").Path, "/%ff");
  assert.equal(parts("https://a.b/?__proto__=1")["Query parameters as JSON"], '{\n  "__proto__": "1"\n}');
});

test("rejects what is not an address", () => {
  for (const text of ["hello", "/path?a=1", "https://", "https://a b/"]) {
    assert.throws(() => parts(text), /not a full web address/);
  }
});
