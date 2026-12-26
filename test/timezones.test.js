import test from "node:test";
import assert from "node:assert/strict";
import { timezones } from "../tools/index.js";

const run = (when, from, to, lang) => timezones.run({ when, from, to }, lang).map((r) => r.value);

test("converts between zones", () => {
  const [there, iso] = run("2026-07-01T09:00", "Europe/Madrid", "America/New_York");
  assert.match(there, /Wed, Jul 1, 2026, 03:00 \(UTC-04:00\)/);
  assert.equal(iso, "2026-07-01T07:00:00Z");
  assert.equal(run("2026-01-01T09:00", "Europe/Madrid", "UTC")[1], "2026-01-01T08:00:00Z");
  assert.match(run("2026-01-01T00:00", "UTC", "Asia/Kolkata")[0], /05:30 \(UTC\+05:30\)/);
  assert.match(run("2026-01-01T00:00", "UTC", "UTC")[0], /00:00 \(UTC\+00:00\)/);
  assert.equal(run("2026-01-01T00:00", "Pacific/Kiritimati", "UTC")[1], "2025-12-31T10:00:00Z");
  assert.match(run("2026-01-01T00:00", "UTC", "Asia/Tokyo", "es")[0], /ene/);
});

test("knows when the clocks change", () => {
  assert.throws(() => run("2026-03-29T02:30", "Europe/Madrid", "UTC"), /does not exist/);
  assert.equal(run("2026-03-29T03:00", "Europe/Madrid", "UTC")[1], "2026-03-29T01:00:00Z");
  const twice = run("2026-10-25T02:30", "Europe/Madrid", "UTC");
  assert.deepEqual([twice[1], twice[4]], ["2026-10-25T00:30:00Z", "2026-10-25T01:30:00Z"]);
  assert.equal(run("2026-10-25T03:00", "Europe/Madrid", "UTC").length, 3);
});

test("rejects a missing date", () => {
  for (const when of ["", "2026-13-01T00:00", "1950-01-01T00:00"]) {
    assert.throws(() => run(when, "UTC", "UTC"), /Choose a date/);
  }
});
