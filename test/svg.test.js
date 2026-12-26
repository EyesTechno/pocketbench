import test from "node:test";
import assert from "node:assert/strict";
import { svg } from "../tools/index.js";

const uri = (text) => svg.run({ text })[1].value;
const back = (text) => decodeURIComponent(uri(text).slice("data:image/svg+xml,".length));

test("writes an address that decodes to the same image", () => {
  assert.equal(
    uri('<svg xmlns="http://www.w3.org/2000/svg"><path fill="#f00"/></svg>'),
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cpath fill='%23f00'/%3E%3C/svg%3E",
  );
  assert.equal(
    back('<svg xmlns="x"><text a="1>2">Say "hi"</text></svg>'),
    `<svg xmlns='x'><text a='1>2'>Say "hi"</text></svg>`,
  );
  for (const inner of ["<text>100% ñ 🎉 (a) {b}</text>", "<text font-family=\"'A'\">it's</text>"]) {
    const text = `<svg xmlns='http://www.w3.org/2000/svg'>${inner}</svg>`;
    assert.equal(back(text), text);
  }
});

test("is safe inside a quoted url()", () => {
  const css = svg.run({ text: `<svg xmlns="x" a="it's"><text>\\ ) "</text></svg>` })[0].value;
  assert.equal(css.match(/"/g).length, 2);
  assert.doesNotMatch(css, /[\\#<>\n]/);
});

test("removes what comes before and adds the namespace", () => {
  assert.equal(
    back('<?xml version="1.0"?>\n<!-- made by hand -->\n<!DOCTYPE svg>\n<svg\n  width="1">\n  <g/>\n</svg>\n'),
    "<svg xmlns='http://www.w3.org/2000/svg' width='1'> <g/> </svg>",
  );
  assert.equal(back("<svg/>"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
});

test("rejects what is not an SVG", () => {
  for (const text of ["hello", "<p></p>", "<svg><g/>x", "<svgs></svgs>"]) assert.throws(() => uri(text), /whole image/);
});
