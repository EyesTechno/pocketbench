import test from "node:test";
import assert from "node:assert/strict";
import { lines } from "../tools/index.js";

const run = (text, more) =>
  lines.run({ text, sort: "keep", repeated: "keep", ignoreCase: false, trim: false, blank: false, ...more })[0].value;

test("sorts in every order", () => {
  assert.equal(run("b10\na\nB2\nñ\nn\no", { sort: "az" }), "a\nB2\nb10\nn\nñ\no");
  assert.equal(run("1\n10\n2", { sort: "za" }), "10\n2\n1");
  assert.equal(run("a\nB\n🎉\n\uffee\nab\n", { sort: "code" }), "B\na\nab\n\uffee\n🎉");
  assert.equal(run("ccc\na\nbb\nd", { sort: "short" }), "a\nd\nbb\nccc");
  assert.equal(run("a\nb\r\nc\n", { sort: "reverse" }), "c\nb\na");
});

test("handles repeated lines", () => {
  const text = "b\na\nB\na\nc\na";
  assert.equal(run(text, { repeated: "once" }), "b\na\nB\nc");
  assert.equal(run(text, { repeated: "once", ignoreCase: true }), "b\na\nc");
  assert.equal(run(text, { repeated: "only" }), "a");
  assert.equal(
    run(text + "\nz".repeat(10), { repeated: "count", ignoreCase: true, sort: "az" }),
    "10  z\n 3  a\n 2  b\n 1  c",
  );
});

test("cleans up and says how many lines are left", () => {
  assert.equal(run(" a \n\n\t\nb"), " a \n\n\t\nb");
  assert.equal(run(" a \n \nb", { blank: true }), " a \nb");
  const [part] = lines.run({ text: "a \na\n\nb\n", sort: "az", repeated: "once", trim: true, blank: true });
  assert.deepEqual([part.label.en, part.value], ["2 of 4 lines", "a\nb"]);
});

test("copes with many lines", () => {
  const text = Array.from({ length: 200000 }, (_, i) => `line ${i % 150000}`).join("\n");
  assert.equal(run(text, { repeated: "count" }).split("\n").length, 150000);
});
