import test from "node:test";
import assert from "node:assert/strict";
import { transfer } from "../tools/index.js";

const run = (size, unit, speed, rate, loss = "0", lang = "en") =>
  transfer.run({ size, unit, speed, rate, loss }, lang).map((r) => r.value);

test("tells bits from bytes and 1000 from 1024", () => {
  assert.deepEqual(run("1", "GB", "8", "Mbit/s").slice(0, 2), ["16 minutes, 40 seconds", "8 Mbit/s = 1 MB/s"]);
  assert.equal(run("1", "GB", "1", "MB/s")[0], "16 minutes, 40 seconds");
  assert.equal(run("1", "GiB", "1", "MiB/s")[0], "17 minutes, 4 seconds");
  assert.equal(run("1", "GB", "1", "Gbit/s")[0], "8 seconds");
});

test("shows short and long times", () => {
  assert.equal(run("1", "kB", "8", "Mbit/s")[0], "1 millisecond");
  assert.equal(run("1", "TB", "1", "MB/s")[0], "11 days, 13 hours, 46 minutes");
  assert.equal(run("60", "MB", "1", "MB/s", "50", "es")[0], "2 minutos");
});

test("rejects zero, negative and missing values", () => {
  for (const [size, speed] of [
    ["", "1"],
    ["0", "1"],
    ["1", "0"],
    ["-1", "-1"],
    ["1", ""],
  ]) {
    assert.throws(() => run(size, "MB", speed, "MB/s"), /greater than 0/);
  }
  assert.throws(() => run("1", "MB", "1", "MB/s", "100"), /loss|greater/);
});
