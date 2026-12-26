import test from "node:test";
import assert from "node:assert/strict";
import { STATUS_CODES } from "node:http";
import { httpStatus } from "../tools/index.js";

const find = (text, lang = "en") => httpStatus.run({ text }, lang).map((r) => r.label.en);

test("finds codes by number and group", () => {
  assert.deepEqual(find("404"), ["404 Not Found"]);
  assert.deepEqual(find(" 50 ").length, 9);
  assert.deepEqual(find("1xx"), ["100 Continue", "101 Switching Protocols", "102 Processing", "103 Early Hints"]);
  assert.deepEqual(find("20X").length, 9);
});

test("finds codes by words in both languages, with or without accents", () => {
  assert.deepEqual(find("not found"), ["404 Not Found"]);
  assert.deepEqual(find("TEAPOT"), ["418 I'm a Teapot"]);
  assert.ok(find("sesión", "es").includes("401 Unauthorized"));
  assert.deepEqual(find("sesion", "es"), find("sesión", "es"));
});

test("has every code that Node.js knows, with today's names", () => {
  const renamed = { 413: "Content Too Large", 422: "Unprocessable Content" };
  // 509 was never registered.
  for (const [code, name] of Object.entries(STATUS_CODES)) {
    if (code !== "509") {
      assert.deepEqual(
        find(code).map((s) => s.toLowerCase()),
        [`${code} ${renamed[code] || name}`.toLowerCase()],
      );
    }
  }
});

test("explains that a code is unknown", () => {
  for (const text of [" ", "499", "600", "xyz", "4xxx"]) assert.throws(() => find(text), /No standard code/, text);
});
