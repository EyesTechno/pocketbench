import test from "node:test";
import assert from "node:assert/strict";
import { ipRanges } from "../tools/index.js";

const run = (text) => ipRanges.run({ text }).map((r) => r.value.split("\n"));

test("splits a range into the fewest networks", () => {
  assert.deepEqual(run("192.0.2.10 - 192.0.2.40")[0], [
    "192.0.2.10/31",
    "192.0.2.12/30",
    "192.0.2.16/28",
    "192.0.2.32/29",
    "192.0.2.40/32",
  ]);
  assert.deepEqual(run("0.0.0.0-255.255.255.255")[0], ["0.0.0.0/0"]);
  assert.equal(run("0.0.0.1-255.255.255.254")[0].length, 62);
  assert.deepEqual(run("::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff")[0], ["::/0"]);
  assert.deepEqual(run("2001:db8::1 - 2001:db8::4")[0], ["2001:db8::1/128", "2001:db8::2/127", "2001:db8::4/128"]);
});

test("joins what touches or overlaps", () => {
  assert.deepEqual(run("10.0.0.128/25\n10.0.0.0/25"), [["10.0.0.0/24"], ["10.0.0.0 - 10.0.0.255"]]);
  assert.deepEqual(run("10.0.0.0/8, 10.1.2.3; 10.1.0.0/16 # office")[0], ["10.0.0.0/8"]);
  assert.deepEqual(run("10.0.0.1\n10.0.0.3")[0], ["10.0.0.1/32", "10.0.0.3/32"]);
  assert.deepEqual(run("10.0.0.77/24")[0], ["10.0.0.0/24"]);
  assert.deepEqual(run("2001:db8:8000::/33\n10.0.0.1\n2001:db8::/33")[0], ["10.0.0.1/32", "2001:db8::/32"]);
});

test("covers exactly the addresses asked for", () => {
  for (let i = 0; i < 300; i++) {
    const wanted = new Set();
    const lines = [];
    for (let j = 0; j < 4; j++) {
      const a = Math.floor(Math.random() * 256);
      const b = Math.min(255, a + Math.floor(Math.random() * 60));
      lines.push(`10.0.0.${a}-10.0.0.${b}`);
      for (let n = a; n <= b; n++) wanted.add(n);
    }
    const got = run(lines.join("\n"))[0].flatMap((network) => {
      const [, first, size] = network.match(/\.(\d+)\/(\d+)$/);
      return Array.from({ length: 2 ** (32 - size) }, (_, n) => Number(first) + n);
    });
    assert.deepEqual(
      got,
      [...wanted].sort((x, y) => x - y),
      lines.join(" "),
    );
  }
});

test("handles a long list and explains mistakes", () => {
  assert.equal(
    run(Array.from({ length: 50000 }, (_, i) => `10.${i >> 15}.${(i >> 7) & 255}.${(i & 127) * 2}`).join("\n"))[0]
      .length,
    50000,
  );
  for (const text of ["hello", "10.0.0.0/33", "10.0.0.1-::1", "1.1.1.1-2.2.2.2-3.3.3.3", "::/129", "10.0.0.0/8/9"]) {
    assert.throws(() => run(text), /is not an address/, text);
  }
  assert.throws(() => run("10.0.0.9-10.0.0.1"), /higher than the last/);
  assert.throws(() => run(" # nothing"), /Type an address/);
});
