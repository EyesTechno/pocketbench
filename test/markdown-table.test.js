import test from "node:test";
import assert from "node:assert/strict";
import { markdownTable } from "../tools/index.js";

const run = (text, more) => markdownTable.run({ text, align: "auto", compact: false, ...more });

test("aligns numbers and pads cells", () => {
  assert.equal(
    run("Name,Price\nTea,2.50\nCoffee ñ,10"),
    "| Name     | Price |\n| -------- | ----: |\n| Tea      |  2.50 |\n| Coffee ñ |    10 |",
  );
  assert.equal(run("a,b\n1,x", { align: "center" }), "|  a  |  b  |\n| :-: | :-: |\n|  1  |  x  |");
  assert.equal(run("a,b\n1,x", { align: "none", compact: true }), "| a | b |\n| --- | --- |\n| 1 | x |");
});

test("reads copied cells and rows of any length", () => {
  assert.equal(run("a\tb\n1", { compact: true }), "| a | b |\n| --: | --- |\n| 1 |  |");
  assert.equal(run("a;b\nx,y;z", { compact: true }), "| a | b |\n| --- | --- |\n| x,y | z |");
});

test("escapes what would break the table", () => {
  assert.equal(
    run('"a|b","c\nd"\n"x\\|y",e\\', { compact: true, align: "none" }),
    "| a\\|b | c<br>d |\n| --- | --- |\n| x\\\\\\|y | e\\\\ |",
  );
  assert.throws(() => run(" \n"), /no rows/);
});
