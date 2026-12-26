// The libraries are copied without changes, so that anyone can compare them and the page needs no build.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const FILES = {
  "qr/index.js": "qr/index.js",
  "qr/decode.js": "qr/decode.js",
  "marked/index.js": "marked/lib/marked.esm.js",
};

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");

for (const [copy, original] of Object.entries(FILES)) {
  test(`${copy} is the published one`, () => {
    assert.ok(read(`../tools/vendor/${copy}`) === read(`../node_modules/${original}`));
    assert.ok(existsSync(new URL(`../tools/vendor/${copy.split("/")[0]}/LICENSE`, import.meta.url)));
  });
}
