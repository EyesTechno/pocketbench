import test from "node:test";
import assert from "node:assert/strict";
import { rem } from "../tools/index.js";

const run = (text, to = "rem", root = "16", keep = true) => rem.run({ text, to, root, keep });

test("converts values both ways", () => {
  assert.equal(run("24px"), "1.5rem");
  assert.equal(run("16 24"), "1rem 1.5rem");
  assert.equal(run("-8px .5px 0px"), "-0.5rem 0.0313rem 0");
  assert.equal(run("1.5rem -1rem", "px"), "24px -16px");
  assert.equal(run("20px", "rem", "10"), "2rem");
  assert.equal(run("1px 2px"), "1px 0.125rem");
  assert.equal(run("1px", "rem", "16", false), "0.0625rem");
});

test("changes only the sizes in a style sheet", () => {
  assert.equal(
    run("a{margin:16px 2em;flex:1;width:calc(100% - 32px)}@media(min-width:640px){}"),
    "a{margin:1rem 2em;flex:1;width:calc(100% - 2rem)}@media(min-width:40rem){}",
  );
  for (const text of ["/* 16px */", '"16px"', "url(a-16px.png)", ".mt-16px{}", "#16px", "16pxx", "'it\\'s 16px'"]) {
    assert.equal(run(text), text);
  }
});

test("keeps the unit of zero inside a function", () => {
  assert.equal(
    run("a{margin:0px;width:max(0px, 16px);inset:calc((1px + 0px) * 2) 0px}"),
    "a{margin:0;width:max(0rem, 1rem);inset:calc((1px + 0rem) * 2) 0}",
  );
  assert.equal(run("clamp(0rem, 1rem, 2rem)", "px"), "clamp(0px, 16px, 32px)");
});

test("uses 16px in media queries, whatever the root size", () => {
  assert.equal(
    run(
      "@media (min-width: 640px) { a { width: 640px } }\n@import 'x.css' (width > 320px); b { top: 10px }",
      "rem",
      "10",
    ),
    "@media (min-width: 40rem) { a { width: 64rem } }\n@import 'x.css' (width > 20rem); b { top: 1rem }",
  );
  assert.equal(
    run("@media (min-width: 40rem) { a { width: 1rem } }", "px", "10"),
    "@media (min-width: 640px) { a { width: 10px } }",
  );
});

test("stays fast with long input", () => {
  const start = performance.now();
  run("16px ".repeat(100000));
  run("'".repeat(20000));
  run("/*".repeat(20000));
  run("9".repeat(20000));
  run("url(".repeat(20000));
  assert.ok(performance.now() - start < 3000);
});

test("rejects a wrong root size", () => {
  for (const root of ["", "0", "-1"]) assert.throws(() => run("16px", "rem", root), /how many pixels/);
});
