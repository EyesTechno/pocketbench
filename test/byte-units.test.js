import test from "node:test";
import assert from "node:assert/strict";
import { byteUnits } from "../tools/index.js";

const run = (text) => byteUnits.run({ text }).map((r) => r.value);

test("converts between decimal and binary units", () => {
  assert.deepEqual(run("1.5 GB"), [
    "1500000000",
    "1500000 kB\n1500 MB\n1.5 GB\n0.0015 TB",
    "1464843.75 KiB\n1430.511475 MiB\n1.396984 GiB\n0.001364 TiB",
    "12000000000",
  ]);
  assert.equal(run("1 GiB")[0], "1073741824");
  assert.equal(run("1024")[2], "1 KiB\n0.000977 MiB");
  assert.equal(run("0")[1], "0 kB");
});

test("reads the usual ways to write a size", () => {
  for (const text of [
    "2000000",
    "2000000 B",
    "2MB",
    "2 mb",
    "2,0 MB",
    "2000 kB",
    "2000k",
    "2 m",
    "2M",
    "16 Mbit",
    "2000000 bytes",
  ]) {
    assert.equal(run(text)[0], "2000000", text);
  }
  assert.equal(run("1 KiB")[0], run("1 kib")[0]);
  assert.equal(run("12 bits")[0], "1.5");
});

test("keeps large sizes exact", () => {
  assert.equal(run("16 EiB")[0], "18446744073709551616");
  assert.equal(run("9007199254740993")[0], "9007199254740993");
});

test("rejects what is unclear", () => {
  for (const text of ["", "big", "-1 MB", "1 ZB", "1.2.3", "1 M B"]) {
    assert.throws(() => run(text), /size such as/, text);
  }
  assert.throws(() => run("10 Mb"), /MB for bytes or Mbit for bits/);
  assert.throws(() => run("1,500 MB"), /thousands/);
});
