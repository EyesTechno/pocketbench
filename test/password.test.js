import test from "node:test";
import assert from "node:assert/strict";
import { password } from "../tools/index.js";

const make = (values) =>
  password
    .run(
      { length: "20", count: "1", lower: true, upper: true, digits: true, symbols: true, clear: false, ...values },
      "en",
    )
    .map((r) => r.value);

const only = (kind) => ({ lower: false, upper: false, digits: false, symbols: false, [kind]: true });

test("contains every kind that was chosen, and nothing else", () => {
  for (const one of make({ length: "4", count: "100" })[0].split("\n")) {
    assert.equal(one.length, 4);
    for (const kind of [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/]) assert.match(one, kind);
  }
  assert.match(make({ ...only("digits"), length: "256" })[0], /^\d{256}$/);
  assert.doesNotMatch(make({ length: "256", count: "100", clear: true })[0], /[Il1|O0o]/);
});

test("draws every character equally often", () => {
  const counts = {};
  const text = make({ ...only("digits"), length: "256", count: "100" })[0].replace(/\n/g, "");
  for (const c of text) counts[c] = (counts[c] || 0) + 1;
  // 2560 expected of each. A fair draw stays within 10 standard deviations (480).
  for (let d = 0; d < 10; d++) assert.ok(Math.abs(counts[d] - 2560) < 480, `${d}: ${counts[d]}`);
});

test("measures the strength", () => {
  assert.equal(make({ ...only("digits"), length: "10" })[1], "33 bits: weak");
  assert.equal(make({ ...only("lower"), length: "16" })[1], "75 bits: strong");
  // 10 digits and 26 letters in 4 places: 36^4 - 10^4 - 26^4 = 1,212,640, or 20.2 bits.
  assert.equal(make({ ...only("digits"), lower: true, length: "4" })[1], "20 bits: weak");
  assert.match(make({ length: "256" })[1], /^16\d\d bits: strong$/);
});

test("rejects impossible options", () => {
  for (const length of ["", "3", "257", "8.5"]) assert.throws(() => make({ length }), /length/);
  for (const count of ["", "0", "101"]) assert.throws(() => make({ count }), /1 to 100/);
  assert.throws(() => make({ ...only("lower"), lower: false }), /at least one/);
});
