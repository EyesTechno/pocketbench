import test from "node:test";
import assert from "node:assert/strict";
import { week } from "../tools/index.js";

const run = (text, lang) => week.run({ text }, lang).map((r) => r.value);

test("finds the ISO week at the edges of the year", () => {
  const known = {
    "2005-01-01": "2004-W53",
    "2005-12-31": "2005-W52",
    "2007-01-01": "2007-W01",
    "2008-12-29": "2009-W01",
    "2009-12-31": "2009-W53",
    "2010-01-03": "2009-W53",
    "2010-01-04": "2010-W01",
    "2027-01-01": "2026-W53",
    "2024-02-29": "2024-W09",
  };
  for (const [date, expected] of Object.entries(known)) assert.equal(run(date)[0], expected, date);
});

test("gives the dates of a week", () => {
  assert.deepEqual(run("2026-W52").slice(0, 3), ["2026-W52", "2026-12-21 / 2026-12-27", "Monday, December 21, 2026"]);
  assert.equal(run("2026W525")[2], "Friday, December 25, 2026");
  assert.match(run("2026-w1", "es")[2], /^lunes, 29 de diciembre de 2025$/);
});

test("counts days and weeks", () => {
  assert.equal(run("2024-12-31")[3], "366 / 366");
  assert.equal(run("2026-01-01")[3], "1 / 365");
  assert.equal(run("2020-06-01")[4], "2020: 53");
  assert.equal(run("2025-06-01")[4], "2025: 52");
});

test("rejects bad dates and weeks", () => {
  for (const text of ["2026-02-30", "hello", "2026-13-01", "2026-W1-8"]) {
    assert.throws(() => run(text), /Type a date/, text);
  }
  assert.throws(() => run("2025-W53"), /weeks 1 to 52/);
  assert.throws(() => run("2026-W00"), /weeks 1 to 53/);
});

test("without a date it answers for today", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 26, 0, 30) });
  assert.equal(week.run({ text: " " })[0].value, "2026-W52");
  assert.match(week.run({ text: "" })[2].value, /December 26, 2026/);
});
