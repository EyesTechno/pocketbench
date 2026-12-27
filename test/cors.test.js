import test from "node:test";
import assert from "node:assert/strict";
import { cors } from "../tools/index.js";

const run = (values) =>
  Object.fromEntries(
    cors
      .run({ origin: "https://a.com", method: "GET", request: "", credentials: false, response: "", ...values }, "en")
      .map((r) => [r.label.en, r.value]),
  );

const result = (values) => run(values).Result;
const allow = (...lines) => lines.map((line) => `Access-Control-Allow-${line}`).join("\n");

test("reads a simple request", () => {
  for (const response of [
    allow("Origin: *"),
    "HTTP/2 200\r\naccess-control-allow-origin: https://a.com\r\nvary: Accept, Origin",
  ]) {
    const out = run({ response, method: "POST", request: "Content-Type: text/plain;charset=UTF-8\nAccept: */*" });
    assert.match(out.Result, /lets the page read/);
    assert.match(out["Does the browser ask first (preflight)?"], /^No/);
  }
  assert.match(run({ response: allow("Origin: https://a.com") })["Keep in mind"], /Vary: Origin/);
});

test("looks at the value of a simple header", () => {
  const asks = (request) => run({ request })["Does the browser ask first (preflight)?"].startsWith("Yes");
  for (const request of [
    'Accept: application/json; profile="x"',
    `Accept: ${"a".repeat(129)}`,
    "Accept-Language: es_ES",
    'Content-Type: multipart/form-data; boundary="x"',
    "Range: bytes=-5",
    "Range: bytes=0-1,3-4",
    "Range: bytes=9-3",
  ]) {
    assert.ok(asks(request), request);
  }
  for (const request of [
    `Accept: ${"a".repeat(128)}`,
    "Accept-Language: es-ES,es;q=0.9",
    "Content-Type: Text/Plain; charset=utf-8",
    "Range: bytes=0-10",
    "Range: bytes=5-",
  ]) {
    assert.ok(!asks(request), request);
  }
});

test("sets aside the headers that code cannot set", () => {
  const out = run({
    request: "Origin: https://a.com\nCookie: a=1\nSec-Fetch-Mode: cors",
    response: allow("Origin: *"),
  });
  assert.match(out.Result, /lets the page read/);
  assert.match(out["Does the browser ask first (preflight)?"], /^No/);
  assert.match(out["Keep in mind"], /ignores Origin[^]*ignores Cookie[^]*ignores Sec-Fetch-Mode/);
});

test("explains problems with the origin", () => {
  for (const [response, message] of [
    ["", /is missing/],
    [allow("Origin: https://b.com"), /says https:\/\/b.com/],
    [allow("Origin: http://a.com"), /says http:/],
    [allow("Origin: https://a.com/"), /slash/],
    [allow("Origin: https://a.com, https://b.com"), /more than once/],
    [allow("Origin: *", "Origin: *"), /more than once/],
  ]) {
    assert.match(result({ response }), message, response);
  }
  assert.match(
    result({ origin: "https://a.com:443/page?x", response: allow("Origin: https://a.com") }),
    /lets the page/,
  );
});

test("is stricter with credentials", () => {
  assert.match(result({ credentials: true, response: allow("Origin: *", "Credentials: true") }), /cannot be \*/);
  for (const line of ["Credentials: True", "Credentials: false", "Max-Age: 1"]) {
    assert.match(
      result({ credentials: true, response: allow("Origin: https://a.com", line) }),
      /Allow-Credentials: true is needed/,
    );
  }
  assert.match(
    result({ credentials: true, response: allow("Origin: https://a.com", "Credentials: true") }),
    /lets the page/,
  );
  const wild = result({
    credentials: true,
    method: "PUT",
    request: "X-A: 1",
    response: allow("Origin: https://a.com", "Credentials: true", "Methods: *", "Headers: *"),
  });
  assert.match(wild, /Add PUT[\s\S]*Methods is not a wildcard[\s\S]*Add X-A[\s\S]*Headers is not a wildcard/);
});

test("checks the preflight", () => {
  const json = { method: "PATCH", request: "Content-Type: application/json\nAuthorization: x\nX-Id" };
  assert.match(
    run(json)["Does the browser ask first (preflight)?"],
    /PATCH[\s\S]*application\/json[\s\S]*Authorization[\s\S]*X-Id/,
  );
  assert.match(
    result({
      ...json,
      response: allow("Origin: *", "Methods: GET, PATCH", "Headers: content-type, authorization, x-id"),
    }),
    /will send the request/,
  );
  assert.match(
    result({ ...json, response: allow("Origin: *", "Methods: patch", "Headers: *") }),
    /capital letters[\s\S]*\* does not include it/,
  );
  // Chromium and WebKit accept it.
  assert.match(
    result({ ...json, response: allow("Origin: *", "Methods: PATCH", "Headers: *") }),
    /^Some browsers may block it[^]*Add Authorization/,
  );
  assert.match(
    result({
      ...json,
      credentials: true,
      response: allow("Origin: https://a.com", "Credentials: true", "Methods: PATCH", "Headers: *"),
    }),
    /^The browser blocks it[^]*Add Authorization to Access-Control-Allow-Headers\.\n/,
  );
  assert.doesNotMatch(
    result({ ...json, response: allow("Origin: *", "Methods: *", "Headers: *, Authorization") }),
    /blocks/,
  );
  // POST needs no permission, even when its headers cause a preflight.
  assert.match(
    result({ method: "POST", request: "X-A: 1", response: allow("Origin: *", "Headers: X-A") }),
    /will send/,
  );
});

test("sees when the lists of the server do not have commas", () => {
  const request = "X-A: 1";
  for (const [method, list, name] of [
    ["GET", "Methods: GET POST", "Methods"],
    ["GET", "Methods: GET; POST", "Methods"],
    ["GET", "Headers: X-A X-B", "Headers"],
    ["PUT", "Methods: GET, PUT;", "Methods"],
  ]) {
    const text = result({ method, request, response: allow("Origin: *", list, "Headers: X-A") });
    assert.equal(
      text.split("\n")[1],
      `- The values of Access-Control-Allow-${name} need commas between them. ` +
        "With anything else, the browser rejects it all.",
      list,
    );
  }
  const loose = allow("Origin: *", "Methods: ,PUT,, GET ,", "Headers: , X-A");
  assert.match(result({ method: "PUT", request, response: loose }), /will send/);
});

test("rejects what is not an origin or a header", () => {
  for (const origin of ["", "a.com", "file:///x"]) assert.throws(() => run({ origin }), /Type the origin/);
  assert.throws(() => run({ request: "not a header" }), /is not a header/);
});
