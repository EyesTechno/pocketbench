import test from "node:test";
import assert from "node:assert/strict";
import { scale } from "../tools/index.js";
import { luminance } from "../tools/css-color.js";
import { parseColor } from "../tools/parse-color.js";

const run = (text, format = "hex", name = "brand") => scale.run({ text, name, format })[0].value;
const colors = (css) => [...css.matchAll(/: ([^;]+);/g)].map((m) => m[1]);

test("keeps the color and goes from light to dark", () => {
  for (const color of ["#3b82f6", "#ff0000", "#ffff00", "#00ff00", "#0000ff", "#808080", "#12302f", "#ffc0cb"]) {
    const css = run(color);
    const list = colors(css);
    assert.equal(list.length, 11);
    assert.ok(css.includes(`${color}; /* the color you typed */`), color);
    const light = list.map((c) => luminance(parseColor(c).rgb));
    for (let i = 1; i < 11; i++) assert.ok(light[i] < light[i - 1], `${color}: step ${i} of ${list}`);
  }
});

test("keeps greys grey", () => {
  for (const c of colors(run("#808080"))) assert.match(c, /^#(..)\1\1$/);
});

test("writes OKLCH and the name", () => {
  assert.match(run("#3b82f6", "oklch", "sky-blue"), /^:root \{\n {2}--sky-blue-50: oklch\(0\.97 /);
});

test("rejects bad colors and names", () => {
  assert.throws(() => run(""), /Type a color/);
  assert.throws(() => run("nope"), /not a color/);
  assert.throws(() => run("#ff000080"), /solid/);
  for (const name of ["", "1a", "a b", "a;b"]) assert.throws(() => run("#f00", "hex", name), /The name can have/);
});
