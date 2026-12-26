import test from "node:test";
import assert from "node:assert/strict";
import * as tools from "../tools/index.js";
import catalog from "../page/catalog.js";
import { summary } from "../scripts/catalog.js";

const asData = (value) => JSON.parse(JSON.stringify(value));

test("the page lists the same tools as tools/index.js", () => {
  assert.deepEqual(Object.keys(catalog), Object.keys(tools), "Run: npm run catalog");
});

for (const [id, tool] of Object.entries(tools)) {
  test(`what the page knows about ${id} is what its file says`, async () => {
    const { load, ...known } = catalog[id];
    assert.deepEqual(known, asData(summary(tool)), "Run: npm run catalog");
    assert.equal((await load()).default, tool, "Run: npm run catalog");
  });
}
