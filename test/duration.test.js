import test from "node:test";
import assert from "node:assert/strict";
import { duration } from "../tools/index.js";

const run = (text, lang) => duration.run({ text }, lang).map((r) => r.value);

test("reads ISO durations", () => {
  assert.deepEqual(run("PT36H15M"), ["1 day, 12 hours, 15 minutes", "P1DT12H15M", "130500", "36:15:00"]);
  assert.deepEqual(run("P3Y6M4DT12H30M5S"), [
    "3 years, 6 months, 4 days, 12 hours, 30 minutes, 5 seconds",
    "P3Y6M4DT12H30M5S",
  ]);
  assert.deepEqual(run("P1M"), ["1 month", "P1M"]);
  assert.equal(run("PT1M")[2], "60");
  assert.equal(run("P2W")[1], "P14D");
  assert.equal(run("P18M")[1], "P1Y6M");
  assert.equal(run("PT0,5H")[2], "1800");
  assert.equal(run("PT0.1S")[3], "00:00:00.1");
  assert.equal(run("-PT90M")[1], "-PT1H30M");
  assert.equal(run("PT0S")[1], "PT0S");
  assert.equal(run("P1D", "es")[0], "1 día");
});

test("writes them from other forms", () => {
  for (const text of ["5400", "90m", "1h 30m", "1 hour, 30 minutes", "1 hora 30 minutos", "1.5h", "1:30:00", "01:30"]) {
    assert.equal(run(text)[1], "PT1H30M", text);
  }
  for (const text of ["1500ms", "1500 milliseconds", "1s 500ms"]) assert.equal(run(text)[1], "PT1.5S", text);
  for (const text of ["1 year, 2 months", "1 año 2 meses", "14 months"]) assert.equal(run(text)[1], "P1Y2M", text);
});

test("rejects bad durations", () => {
  for (const text of ["P", "PT", "P1DT", "P1S", "PT1.5H30M", "1x", "hello", "1:75:00", "P1H"]) {
    assert.throws(() => run(text), /Type a duration/, text);
  }
  for (const text of ["P1.5Y", "1.5 months"]) assert.throws(() => run(text), /cannot have a fraction/, text);
  assert.throws(() => run("9".repeat(400)), /too long/);
});
