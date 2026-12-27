import test from "node:test";
import assert from "node:assert/strict";
import { timestamp } from "../tools/index.js";

const values = (text) => timestamp.run({ text }).map((r) => r.value);

test("reads seconds, milliseconds and dates", () => {
  const same = ["2023-11-14T22:13:20.000Z", "1700000000", "1700000000000"];
  for (const text of ["1700000000", "1700000000000", "2023-11-14T22:13:20Z"]) assert.deepEqual(values(text), same);
  for (const text of [
    "2023-11-14 22:13:20 UTC",
    "2023-11-14T23:13:20+01:00",
    "Tue, 14 Nov 2023 22:13:20 GMT",
    "Tue Nov 14 2023 23:13:20 GMT+0100 (CET)",
    "Tue Nov 14 23:13:20 2023 +0100",
    "Tue Nov 14 22:13:20 UTC 2023",
    "20231114T221320Z",
  ]) {
    assert.deepEqual(values(text), same, text);
  }
  assert.equal(values("Fri Nov  3 00:00:00 2023 +0000")[0], "2023-11-03T00:00:00.000Z");
  assert.deepEqual(values("1700000000.1239"), ["2023-11-14T22:13:20.123Z", "1700000000", "1700000000123"]);
  assert.equal(values("2024-02-29")[0], "2024-02-29T00:00:00.000Z");
  assert.equal(values("0")[0], "1970-01-01T00:00:00.000Z");
});

test("rejects anything else", () => {
  for (const text of [
    "hello",
    "2026-02-30",
    "2026-04-31T10:00:00Z",
    "31 Feb 2026",
    "Tue Feb 31 10:00:00 2026 +0100",
    "20260231T100000Z",
    "20260131T250000Z",
    "1/2",
    "01/02/2026",
    "version 1.5",
    "12:30",
    "1.5.2",
    "99999999999999999999",
  ]) {
    assert.throws(() => values(text), /Type a timestamp/);
  }
});

test("without a date it answers for now, and keeps up with the clock", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1766700000123 });
  assert.deepEqual(values(""), ["2025-12-25T22:00:00.123Z", "1766700000", "1766700000123"]);
  assert.ok(timestamp.live({ text: "" }));
  assert.ok(!timestamp.live({ text: "0" }));
});

test("never goes on to the next second", () => {
  const last = ["2023-11-14T22:13:20.999Z", "1700000000", "1700000000999"];
  for (const text of ["1700000000.9999", "1700000000999.9", "1700000000999999", "1700000000999999999"]) {
    assert.deepEqual(values(text), last, text);
  }
  assert.deepEqual(values("-1.0005"), ["1969-12-31T23:59:58.999Z", "-2", "-1001"]);
  assert.deepEqual(values("-0"), ["1970-01-01T00:00:00.000Z", "0", "0"]);
  assert.equal(values("0000000000000000001.5")[2], "1500");
});
