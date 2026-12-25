import test from "node:test";
import assert from "node:assert/strict";
import { cron } from "../tools/index.js";

const now = Date.UTC(2026, 0, 30, 9, 30, 20); // A Friday.
const run = (text, lang = "en") => cron.run({ text, zone: "utc" }, lang, now);
const meaning = (text, lang) => run(text, lang)[0].value, runs = (text) => run(text)[1].value.split("\n");

test("explains a schedule", () => {
  assert.equal(meaning("*/5 * * * *"), "Every 5 minutes.");
  assert.equal(meaning("* * * * *"), "Every minute.");
  assert.equal(meaning("0 * * * *"), "At minute 0 of every hour.");
  assert.equal(meaning("30 9 * * mon-wed"), "At 09:30, on Monday, Tuesday, and Wednesday.");
  assert.equal(meaning("@monthly"), "At 00:00, on day 1 of the month.");
  assert.equal(meaning("0 0 13 * 5"), "At 00:00, on day 13 of the month or on Friday.");
  assert.equal(meaning("30 9 * 8 1", "es"), "A las 09:30, los días: lunes, en agosto.");
  // Every 45 minutes does not exist in cron: it runs at 0 and 45.
  assert.equal(meaning("*/45 * * * *"), "At minute 0 and 45 of every hour.");
});

test("lists the next runs", () => {
  assert.deepEqual(runs("30 9 * * mon-fri").slice(0, 2), ["2026-02-02 09:30", "2026-02-03 09:30"]);
  assert.equal(runs("31 9 * * *")[0], "2026-01-30 09:31");
  assert.equal(runs("0 0 29 2 *")[0], "2028-02-29 00:00");
  assert.deepEqual(runs("0 0 31 * *").slice(0, 3), ["2026-01-31 00:00", "2026-03-31 00:00", "2026-05-31 00:00"]);
  assert.deepEqual(runs("0 0 * * fri-sun").slice(0, 3), ["2026-01-31 00:00", "2026-02-01 00:00", "2026-02-06 00:00"]);
  assert.deepEqual(runs("0 0 * * 7").slice(0, 1), ["2026-02-01 00:00"]);
  assert.match(runs("0 0 31 2 *")[0], /Never/);
});

test("joins both days with or, and with and when one starts with a star", () => {
  assert.deepEqual(runs("0 0 13 * 5").slice(0, 3), ["2026-02-06 00:00", "2026-02-13 00:00", "2026-02-20 00:00"]);
  assert.deepEqual(runs("0 0 */2 * 1").slice(0, 2), ["2026-02-09 00:00", "2026-02-23 00:00"]);
});

test("rejects what is not a schedule", () => {
  for (const text of ["* * * *", "* * * * * *", "nonsense"]) assert.throws(() => run(text), /five fields/);
  for (const text of ["60 * * * *", "* 24 * * *", "* * 0 * *", "* * * 13 *", "* * * * 8", "5-1 * * * *", "*/0 * * * *", "1,,2 * * * *", "* * * mon *", "-1 * * * *"]) assert.throws(() => run(text), /not valid for the/);
});
