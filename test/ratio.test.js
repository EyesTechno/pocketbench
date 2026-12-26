import test from "node:test";
import assert from "node:assert/strict";
import { ratio } from "../tools/index.js";

const run = (width, height, newWidth = "", newHeight = "") =>
  Object.fromEntries(ratio.run({ width, height, newWidth, newHeight }).map((r) => [r.label.en, r.value]));

test("simplifies", () => {
  assert.equal(run("1920", "1080").Ratio, "16:9");
  assert.equal(run("1080", "1920").CSS, "aspect-ratio: 9 / 16;");
  assert.equal(run("2.35", "1").Ratio, "47:20");
  assert.equal(run("0.1", "0.3").Ratio, "1:3");
  assert.equal(run("500", "500").Ratio, "1:1");
});

test("names the closest common ratio only when it is not exact", () => {
  assert.equal(run("1366", "768")["Closest common ratio"], "16:9");
  assert.equal(run("1920", "1080")["Closest common ratio"], undefined);
  assert.equal(run("1000", "100")["Closest common ratio"], undefined);
});

test("resizes", () => {
  assert.equal(run("1920", "1080", "1280")["New size"], "1280 × 720");
  assert.equal(run("1920", "1080", "", "360")["New size"], "640 × 360");
  const both = run("1920", "1080", "500", "500");
  assert.equal(both["Largest size that fits inside"], "500 × 281.25");
  assert.equal(both["Smallest size that covers it"], "888.8889 × 500");
});

test("rejects sizes that are not positive", () => {
  for (const [w, h] of [
    ["", "1"],
    ["0", "1"],
    ["-4", "3"],
    ["1e99", "1"],
  ]) {
    assert.throws(() => run(w, h), /greater than 0/);
  }
  assert.throws(() => run("1", "1", "-5"), /greater than 0/);
});
