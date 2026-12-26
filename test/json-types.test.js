import test from "node:test";
import assert from "node:assert/strict";
import { jsonTypes } from "../tools/index.js";

const run = (data, root = "Root") =>
  jsonTypes.run({ text: typeof data === "string" ? data : JSON.stringify(data), root });

test("writes nested types", () => {
  assert.equal(
    run({ id: 1, tags: ["a"], user: { ok: true }, none: null, list: [] }),
    "export interface Root {\n  id: number;\n  tags: string[];\n  user: User;\n  none: null;\n  list: " +
      "unknown[];\n}\n\nexport interface User {\n  ok: boolean;\n}",
  );
});

test("joins the items of a list", () => {
  assert.equal(
    run([{ a: 1 }, { a: "x", b: null }, { a: 2, b: [1, null] }], "users"),
    "export type Users = User[];\n\nexport interface User {\n  a: number | string;\n  b?: (number | null)[] | null;\n}",
  );
  assert.equal(
    run({ categories: [{ x: 1 }], boxes: [{ y: 1 }], status: [{ z: 1 }], houses: [{ w: 1 }] })
      .match(/interface \w+/g)
      .join(),
    "interface Root,interface Category,interface Box,interface StatusItem,interface House",
  );
});

test("reuses equal types and numbers different ones", () => {
  const out = run({ from: { x: 1 }, to: { x: 2 }, a: { item: { p: 1 } }, b: { item: { q: 1 } }, root: { r: 1 } });
  assert.match(out, /from: From;\n {2}to: From;/);
  assert.match(out, /item: Item2;/);
  assert.match(out, /root: Root2;/);
  assert.equal(out.match(/interface/g).length, 7);
});

test("quotes odd keys and accepts any JSON", () => {
  assert.equal(
    run({ "a-b": 1, "2x": {}, ñ: 1, $a_1: 1, "": 1, __proto__x: 1 }),
    'export interface Root {\n  "a-b": number;\n  "2x": Type2x;\n  ñ: number;\n  $a_1: number;\n  "": ' +
      "number;\n  __proto__x: number;\n}\n\nexport interface Type2x {}",
  );
  assert.equal(run("null"), "export type Root = null;");
  assert.equal(run("12345678901234567890"), "export type Root = number;");
  assert.equal(run('[[1],["a"]]'), "export type Root = (number | string)[][];");
  assert.throws(() => run("{"), /Not valid JSON/);
  assert.throws(() => run("1", " - "), /Type a name/);
});
