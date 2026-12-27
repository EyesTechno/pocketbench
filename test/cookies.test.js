import test from "node:test";
import assert from "node:assert/strict";
import { cookies } from "../tools/index.js";

const run = (text) => Object.fromEntries(cookies.run({ text }, "en").map((r) => [r.label.en, r.value]));
const advice = (cookie) => run(`Set-Cookie: ${cookie}`)[`Advice for ${cookie.split("=")[0]}`];

test("explains a cookie", () => {
  const out = run(
    "Set-Cookie: id=a%20b=c; Domain=.Example.com; Path=/app; Max-Age=5400; Secure; HttpOnly; SameSite=Strict",
  );
  assert.equal(
    out["Cookie id"],
    "a%20b=c\nDecoded: a b=c\n\nMax-Age: 1.5 hours\nDomain: Sent to example.com and its subdomains.\nPath: " +
      "Sent for addresses under /app\nSecure: Sent only over HTTPS.\nHttpOnly: JavaScript cannot read " +
      "it.\nSameSite=Strict: Never sent when coming from another site.",
  );
  assert.equal(out["Advice for id"], "Nothing to improve.");
});

test("reads dates", () => {
  assert.match(run("Set-Cookie: a=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT")["Cookie a"], /Expires: It is deleted now/);
  assert.match(
    run("Set-Cookie: a=1; Expires=Fri, 31 Dec 9999 23:59:59 GMT")["Cookie a"],
    /Until 9999-12-31T23:59:59.000Z\nBrowsers keep it for 400 days/,
  );
  assert.match(run("Set-Cookie: a=1; Max-Age=0")["Cookie a"], /deleted now/);
  assert.match(run("Set-Cookie: a=1")["Cookie a"], /Until the browser closes/);
  assert.match(advice("a=1; Expires=soon"), /ignore this Expires/);
  assert.match(advice("a=1; Max-Age=1h"), /whole number/);
});

test("finds cookies that browsers reject", () => {
  assert.match(advice("a=1; SameSite=None"), /needs Secure: browsers reject/);
  assert.match(advice("__Secure-a=1"), /__Secure-/);
  for (const attributes of ["Secure", "Path=/", "Secure; Path=/; Domain=a.com"]) {
    assert.match(advice(`__Host-a=1; ${attributes}`), /__Host-/, attributes);
  }
  assert.equal(advice("__Host-a=1; Secure; Path=/; HttpOnly"), "Nothing to improve.");
  assert.match(advice(`a=${"x".repeat(4096)}`), /larger than 4096/);
  assert.match(advice("a=1; Partitioned"), /Partitioned needs/);
  assert.match(advice("a=1; Expire=1; SameSite=Yes"), /“Expire” is not[\s\S]*only accepts/);
});

test("lists a Cookie header, with or without its name", () => {
  for (const text of ["Cookie: a=1; b=%C3%B1; c=", "a=1; b=%C3%B1; c="]) {
    assert.equal(run(text)["Cookies sent (3)"], "a: 1\nb: %C3%B1\n  Decoded: ñ\nc: (empty)");
  }
  assert.equal(run("a=100%; b=x=y")["Cookies sent (2)"], "a: 100%\nb: x=y");
});

test("reads several headers and rejects nothing at all", () => {
  assert.deepEqual(Object.keys(run("Set-Cookie: a=1\nset-cookie: b=2")), [
    "Cookie a",
    "Advice for a",
    "Cookie b",
    "Advice for b",
  ]);
  assert.throws(() => run(" \n "), /Type a cookie/);
  assert.throws(() => run("Cookie: ;;"), /no cookie/);
});

test("reads a date as browsers do", () => {
  for (const [date, moment] of [
    ["Wed, 21-Oct-99 07:28:00 GMT", null],
    ["Wed, 21-Oct-69 07:28:00 GMT", "2069-10-21T07:28:00.000Z"],
    ["21 Oct 2069 7:28:5", "2069-10-21T07:28:05.000Z"],
    ["Oct 21 07:28:00 2069", "2069-10-21T07:28:00.000Z"],
    ["Mon, 21 Oct 2069 07:28:00 +0200", "2069-10-21T07:28:00.000Z"],
  ]) {
    const expected = moment ? `Expires: Until ${moment}` : "Expires: It is deleted now.";
    assert.ok(run(`Set-Cookie: a=1; Expires=${date}`)["Cookie a"].includes(expected), date);
  }
});

test("knows the dates that browsers ignore", () => {
  for (const date of [
    "2069-01-01",
    "2069-01-01T00:00:00Z",
    "0",
    "-1",
    "31 Feb 2069 00:00:00 GMT",
    "1 Jan 2069",
    "1 Jan 2069 24:00:00",
    "1 Jan 1600 00:00:00",
  ]) {
    const cookie = `a=1; Expires=${date}`;
    assert.match(run(`Set-Cookie: ${cookie}`)["Cookie a"], /Until the browser closes/, date);
    assert.match(advice(cookie), /ignore this Expires/, date);
  }
});
