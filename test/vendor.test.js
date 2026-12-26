// The libraries are copied without changes, so that anyone can compare them and the page needs no build.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";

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

test("puml2mermaid is the one of the commit that is written down", () => {
  const { commit, files } = JSON.parse(read("../scripts/puml2mermaid/source.json"));
  const folder = "../tools/vendor/puml2mermaid/";
  const sumOf = (name) =>
    createHash("sha256")
      .update(read(folder + name))
      .digest("hex");
  assert.match(commit, /^[\da-f]{40}$/);
  assert.deepEqual(readdirSync(new URL(folder, import.meta.url)).sort(), Object.keys(files));
  for (const [name, sum] of Object.entries(files)) {
    assert.equal(
      sumOf(name),
      sum,
      `${name} was changed by hand. Change it in puml2mermaid, and run: npm run puml2mermaid`,
    );
  }
});
