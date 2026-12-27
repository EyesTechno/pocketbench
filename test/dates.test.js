import test from "node:test";
import assert from "node:assert/strict";
import { dates } from "../tools/index.js";

const run = (from, to, last = false, lang = "en") => dates.run({ from, to, last }, lang).map((r) => r.value);

test("counts between two dates", () => {
  assert.deepEqual(run("2026-01-31", "2026-12-25"), ["328", "10 months, 25 days", "46 weeks, 6 days", "234"]);
  assert.deepEqual(run("2024-02-28", "2024-03-01"), ["2", "2 days", "2 days", "2"]);
  assert.deepEqual(run("2026-01-31", "2026-02-28").slice(0, 2), ["28", "28 days"]);
  assert.equal(run("2026-01-31", "2026-03-01")[1], "1 month, 1 day");
  assert.equal(run("2000-02-29", "2001-03-01")[1], "1 year, 1 day");
  assert.equal(run("2000-01-01", "2026-01-01", false, "es")[1], "26 años");
  assert.equal(run("0001-01-01", "9999-12-31")[0], "3652058");
});

test("counts weekdays and the last day", () => {
  assert.equal(run("2026-01-02", "2026-01-05")[3], "1");
  assert.equal(run("2026-01-02", "2026-01-05", true)[3], "2");
  assert.equal(run("2026-01-03", "2026-01-04", true)[3], "0");
  assert.equal(run("2026-01-01", "2026-12-31", true)[1], "1 year");
  let slow = 0;
  for (let t = Date.UTC(2026, 0, 7); t < Date.UTC(2026, 8, 13); t += 864e5) if (new Date(t).getUTCDay() % 6) slow++;
  assert.equal(run("2026-01-07", "2026-09-13")[3], String(slow));
});

test("handles equal and reversed dates", () => {
  assert.deepEqual(run("2026-05-05", "2026-05-05"), ["0", "0", "0", "0"]);
  assert.equal(run("2026-01-10", "2026-01-01")[0], "-9");
  assert.deepEqual(run("2026-12-27", "2026-12-26"), ["-1", "-1 day", "-1 day", "0"]);
});

test("rejects missing and impossible dates", () => {
  for (const from of ["", "2026-02-30", "hello"]) assert.throws(() => run(from, "2026-01-01"), /two dates/);
});
