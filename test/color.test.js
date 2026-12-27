import test from "node:test";
import assert from "node:assert/strict";
import { color } from "../tools/index.js";

const run = (text) => color.run({ text }).map((r) => r.value);

test("converts known colors", () => {
  assert.deepEqual(run("#f00"), ["#ff0000", "rgb(255 0 0)", "hsl(0 100% 50%)", "oklch(0.62796 0.25768 29.234)"]);
  assert.deepEqual(run("#663399").slice(0, 3), ["#663399", "rgb(102 51 153)", "hsl(270 50% 40%)"]);
  assert.deepEqual(run("#fff"), ["#ffffff", "rgb(255 255 255)", "hsl(0 0% 100%)", "oklch(1 0 0)"]);
  assert.deepEqual(run("000"), ["#000000", "rgb(0 0 0)", "hsl(0 0% 0%)", "oklch(0 0 0)"]);
});

test("reads every form", () => {
  for (const text of [
    "#663399",
    "#639",
    "639",
    "rgb(102, 51, 153)",
    "RGB(102 51 153)",
    "rgb(40% 20% 60%)",
    "hsl(270 50% 40%)",
    "hsl(270deg, 50%, 40%)",
    "hsl(-90 50 40)",
    "hsl(.75turn 50% 40%)",
    "hsla(270, 50%, 40%, 1)",
  ]) {
    assert.equal(run(text)[0], "#663399", text);
  }
  assert.equal(run("oklch(62.8% 0.2577 29.23)")[0], "#ff0000");
  assert.equal(run("rgb(300 -5 0)")[0], "#ff0000");
  assert.equal(run("rgb(none 0 0)")[0], "#000000");
});

test("reads the other functions of CSS", () => {
  // Most are examples of CSS Color 4 or of its tests.
  const known = {
    "hwb(120 30% 50%)": "#4d804d",
    "hwb(0 60% 60%)": "#808080",
    "lab(46.2775% -47.5621 48.5837)": "#008000",
    "lab(100 0 0)": "#ffffff",
    "lch(29.2345% 44.2 27)": "#7d2329",
    "oklab(51.975% -0.1403 0.10768)": "#008000",
    "oklab(0.62796 0.22486 0.12585)": "#ff0000",
    "color(srgb 0 0.5 0)": "#008000",
    "color(srgb-linear 0 0.21586 0)": "#008000",
    "color(display-p3 0.21604 0.49418 0.13151)": "#008000",
    "color(srgb 100% none 0% / 50%)": "#ff000080",
  };
  for (const [text, hex] of Object.entries(known)) assert.equal(run(text)[0], hex, text);
  assert.match(color.run({ text: "color(display-p3 0 1 0)" })[0].label.en, /cannot show/);
});

test("keeps the transparency", () => {
  assert.deepEqual(run("#ff000080").slice(0, 3), ["#ff000080", "rgb(255 0 0 / 0.502)", "hsl(0 100% 50% / 0.502)"]);
  assert.equal(run("rgba(255, 0, 0, 50%)")[1], "rgb(255 0 0 / 0.5)");
  assert.equal(run("rgb(255 0 0 / 0)")[0], "#ff000000");
});

test("every hex color survives the round trip", () => {
  for (let n = 0; n < 0xffffff; n += 7919) {
    const hex = `#${n.toString(16).padStart(6, "0")}`;
    const [, rgb, hsl, oklch] = run(hex);
    for (const text of [rgb, oklch]) assert.equal(run(text)[0], hex, text);
    assert.match(hsl, /^hsl\(/);
  }
});

test("says when sRGB cannot show the color", () => {
  assert.match(color.run({ text: "oklch(0.7 0.4 150)" })[0].label.en, /cannot show/);
  assert.equal(run("oklch(0.7 0.35 150)")[3], "oklch(0.7 0.35 150)");
});

test("rejects what is not a color", () => {
  for (const text of [
    "#12",
    "#12345",
    "red-ish",
    "rgb(1 2)",
    "rgb(1,2,3,4,5)",
    "rgb(1 2 3 / 4 / 5)",
    "rgb(a b c)",
    "hsl(50% 50% 50%)",
    "rgb(1 2 3",
    "lab(50, 20, 30)",
    "color(1 0 0)",
    "color(display-p3, 1, 0, 0)",
    "constructor(1 2 3)",
  ]) {
    assert.throws(() => run(text), /is not a color/, text);
  }
});
