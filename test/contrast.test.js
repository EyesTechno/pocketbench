import test from "node:test";
import assert from "node:assert/strict";
import { contrast } from "../tools/index.js";

const run = (text, back) => contrast.run({ text, back }).map((r) => r.value);

test("measures the contrast", () => {
  assert.equal(run("#000", "#fff")[0], "21.00:1");
  assert.equal(run("#fff", "#000")[0], "21.00:1");
  assert.equal(run("#abc", "#abc")[0], "1.00:1");
  assert.equal(run("#777", "#fff")[0], "4.47:1");
  assert.equal(run("#767676", "#fff")[0], "4.54:1");
  // Half transparent black on white is #808080.
  assert.equal(run("rgb(0 0 0 / 0.5)", "#fff")[0], run("#808080", "#fff")[0]);
});

test("tells which levels pass", () => {
  assert.equal(run("#777", "#fff")[1].match(/^Pass/gm).length, 2);
  assert.equal(run("#767676", "#fff")[1].match(/^Pass/gm).length, 4);
  assert.equal(run("#000", "#fff")[1].match(/^Pass/gm).length, 5);
});

test("suggests a color that passes", () => {
  assert.equal(run("#777", "#fff")[2], "#767676");
  for (const back of ["#fff", "#000", "#777", "#f00", "#00f", "#0f0"]) {
    for (const text of ["#888", "#f80"]) {
      const fix = run(text, back)[2];
      if (fix) assert.ok(parseFloat(run(fix, back)[0]) >= 4.5, `${fix} on ${back}`);
    }
  }
  assert.equal(run("#000", "#fff").length, 2);
});

test("needs two solid colors", () => {
  assert.throws(() => run("#000", ""), /both colors/);
  assert.throws(() => run("#000", "#fff8"), /has to be solid/);
  assert.throws(() => run("#000", "whiteish"), /not a color/);
});
