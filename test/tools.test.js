import test from "node:test";
import assert from "node:assert/strict";
import * as tools from "../tools/index.js";
import categories from "../tools/categories.js";
import related from "../tools/related.js";
import { startingValues } from "./helpers.js";

const both = (text, where) => {
  for (const lang of ["en", "es"]) assert.ok(text?.[lang], `${where} needs a text in "${lang}"`);
};

// These need a browser to open images or read HTML, or another kind of file. test/ covers their other parts, and e2e/ runs them.
const BROWSER = new Set([
  "crop",
  "favicon",
  "htmlToMarkdown",
  "imageColors",
  "imageConvert",
  "imagesPdf",
  "pdfPages",
  "qrRead",
  "shareTags",
]);

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

for (const [id, tool] of Object.entries(tools)) {
  test(`${id} is complete and its example works`, async () => {
    both(tool.name, "name");
    both(tool.about, "about");
    // Without one it still works, under Other.
    if (tool.category) {
      assert.ok(Object.hasOwn(categories, tool.category), `"${tool.category}" is not in tools/categories.js`);
    }
    const values = startingValues(tool.fields);
    for (const field of tool.fields) {
      assert.ok(
        ["text", "textarea", "number", "select", "country", "checkbox", "date", "datetime-local", "file"].includes(
          field.type,
        ),
        field.type,
      );
      both(field.label, field.id);
      for (const [value, label] of Object.entries(field.options || {})) both(label, `${field.id}.${value}`);
      if (field.type === "file") {
        const image = new File([PNG], "a.png");
        values[field.id] = field.multiple ? [image] : image;
      }
    }
    if (BROWSER.has(id)) return;
    for (const lang of ["en", "es"]) {
      const result = await tool.run(values, lang);
      if (typeof result === "string") {
        assert.ok(result);
        continue;
      }
      assert.ok(result.length);
      for (const { label, value } of result) {
        both(label, "result");
        assert.equal(typeof value, "string");
      }
    }
  });
}

test("related tools exist and appear once in each group", () => {
  for (const group of related) {
    assert.ok(group.length > 1 && new Set(group).size === group.length, group.join());
    for (const id of group) assert.ok(Object.hasOwn(tools, id), `"${id}" in tools/related.js is not a tool`);
  }
});

// A closed list cuts what does not fit without a sign. This is what fits on a computer with a wide font.
test("the options of a list are short enough to read whole", () => {
  const MOST_LETTERS = 30;
  const isOfPlaces = ({ options }) => "Europe/Madrid" in options;
  for (const [id, { fields = [] }] of Object.entries(tools)) {
    const lists = fields.filter((field) => field.type === "select" && !isOfPlaces(field));
    const texts = lists.flatMap(({ options }) => Object.values(options).flatMap(({ en, es }) => [en, es]));
    const long = texts.filter((text) => text.length > MOST_LETTERS);
    assert.deepEqual(long, [], id);
  }
});
