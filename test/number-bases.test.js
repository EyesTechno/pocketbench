import test from "node:test";
import assert from "node:assert/strict";
import { numberBases } from "../tools/index.js";

const run = (text, base = "auto", bits = "any") => numberBases.run({ text, base, bits }).map((r) => r.value);

test("reads every base", () => {
  const same = ["255", "0xff", "0b11111111", "0o377"];
  for (const [text, base] of [
    ["255"],
    ["0xFF"],
    ["0b1111_1111"],
    ["0o377"],
    ["ff", "16"],
    ["0xff", "16"],
    ["11111111", "2"],
    ["377", "8"],
    [" +2 55 "],
    ["000255"],
  ]) {
    assert.deepEqual(run(text, base), same, text);
  }
  assert.deepEqual(run("0"), ["0", "0x0", "0b0", "0o0"]);
  assert.deepEqual(run("-255"), ["-255", "-0xff", "-0b11111111", "-0o377"]);
  // With base 16 chosen, 0b1 is a number and not a prefix.
  assert.equal(run("0b1", "16")[0], "177");
});

test("keeps every digit of large numbers", () => {
  assert.equal(run("18446744073709551617")[1], "0x10000000000000001");
  assert.equal(run("9".repeat(4096))[0], "9".repeat(4096));
});

test("shows two's complement for a fixed size", () => {
  assert.deepEqual(run("-1", "auto", "8"), ["-1", "255", "0xff", "11111111", "0o377"]);
  assert.deepEqual(run("0x8000", "auto", "16"), ["-32768", "32768", "0x8000", "10000000 00000000", "0o100000"]);
  assert.equal(run("-9223372036854775808", "auto", "64")[2], "0x8000000000000000");
  assert.equal(run("5", "auto", "32")[3], "00000000 00000000 00000000 00000101");
  for (const text of ["256", "-129"]) assert.throws(() => run(text, "auto", "8"), /does not fit in 8 bits/);
});

test("rejects anything else", () => {
  for (const [text, base] of [
    ["1.5"],
    ["1,000"],
    ["0x"],
    [" "],
    ["--1"],
    ["1e3"],
    ["12", "2"],
    ["9", "8"],
    ["0xfg", "16"],
  ]) {
    assert.throws(() => run(text, base), /not a whole number/, text);
  }
  assert.throws(() => run("1".repeat(4097)), /at most/);
});

test("says how to write a hexadecimal number without its prefix", () => {
  assert.throws(() => run("FF"), /write 0xff or choose its base/);
});
