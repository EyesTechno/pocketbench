import test from "node:test";
import assert from "node:assert/strict";
import * as tools from "../tools/index.js";
import categories from "../tools/categories.js";
import related from "../tools/related.js";

const both = (text, where) => { for (const lang of ["en", "es"]) assert.ok(text?.[lang], `${where} needs a text in "${lang}"`); };

// These need a browser to open images. test/ covers their other parts, and e2e/ runs them.
const BROWSER = new Set(["favicon", "imageColors", "imageConvert", "imagesPdf", "qrRead"]);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

for (const [id, tool] of Object.entries(tools)) test(`${id} is complete and its example works`, async () => {
  both(tool.name, "name"); both(tool.about, "about");
  // Without one it still works, under Other.
  if (tool.category) assert.ok(Object.hasOwn(categories, tool.category), `"${tool.category}" is not in tools/categories.js`);
  const values = {};
  for (const f of tool.fields) {
    assert.ok(["text", "textarea", "number", "select", "checkbox", "date", "datetime-local", "file"].includes(f.type), f.type);
    both(f.label, f.id);
    for (const [value, label] of Object.entries(f.options || {})) both(label, `${f.id}.${value}`);
    values[f.id] = f.example ?? f.value ?? (f.type === "file" ? f.multiple ? [new File([PNG], "a.png")] : new File([PNG], "a.png") : f.type === "checkbox" ? false : f.options ? Object.keys(f.options)[0] : "");
  }
  if (BROWSER.has(id)) return;
  for (const lang of ["en", "es"]) {
    const result = await tool.run(values, lang);
    if (typeof result === "string") { assert.ok(result); continue; }
    assert.ok(result.length);
    for (const { label, value } of result) { both(label, "result"); assert.equal(typeof value, "string"); }
  }
});

test("related tools exist and appear once in each group", () => {
  for (const group of related) {
    assert.ok(group.length > 1 && new Set(group).size === group.length, group.join());
    for (const id of group) assert.ok(Object.hasOwn(tools, id), `"${id}" in tools/related.js is not a tool`);
  }
});
