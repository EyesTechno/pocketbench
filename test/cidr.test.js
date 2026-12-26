import test from "node:test";
import assert from "node:assert/strict";
import { cidr } from "../tools/index.js";

const run = (text, inside = "", split = "") =>
  Object.fromEntries(cidr.run({ text, inside, split }, "en").map((r) => [r.label.en, r.value]));

test("computes a network", () => {
  assert.deepEqual(run("192.168.1.130/26"), {
    Network: "192.168.1.128/26",
    Mask: "255.255.255.192",
    Wildcard: "0.0.0.63",
    "Usable addresses (62)": "192.168.1.129 - 192.168.1.190",
    Broadcast: "192.168.1.191",
    "Total addresses": "64",
    Kind: "Private",
  });
  for (const text of ["10.1.2.3/255.255.252.0", "10.1.2.3 255.255.252.0", "10.1.2.3 / 22"]) {
    assert.equal(run(text).Network, "10.1.0.0/22", text);
  }
});

test("handles the largest and the smallest networks", () => {
  const all = run("200.1.2.3/0");
  assert.deepEqual(
    [all.Network, all.Mask, all.Wildcard, all.Broadcast, all["Total addresses"], all.Kind],
    ["0.0.0.0/0", "0.0.0.0", "255.255.255.255", "255.255.255.255", "4294967296", "More than one kind"],
  );
  assert.equal(run("255.255.255.255/1").Network, "128.0.0.0/1");
  assert.equal(run("10.0.0.5/31")["Usable addresses (2)"], "10.0.0.4 - 10.0.0.5");
  assert.equal(run("10.0.0.5/255.255.255.255")["Usable addresses (1)"], "10.0.0.5 - 10.0.0.5");
  assert.equal(run("10.0.0.5").Broadcast, undefined);
});

test("knows special networks", () => {
  for (const [text, kind] of [
    ["8.8.8.8", "Public"],
    ["172.31.255.255", "Private"],
    ["172.32.0.0", "Public"],
    ["100.127.0.1", "Shared by a provider (CGNAT)"],
    ["127.0.0.1", "This computer (loopback)"],
    ["239.1.1.1", "Multicast"],
    ["172.0.0.0/8", "More than one kind"],
    ["192.0.0.1", "Reserved for protocols"],
    ["192.0.0.0/24", "Reserved for protocols"],
    ["192.0.0.9", "Public"],
    ["192.0.0.0/16", "More than one kind"],
  ]) {
    assert.equal(run(text).Kind, kind, text);
  }
});

test("checks if an address is inside", () => {
  for (const [ip, answer] of [
    ["192.168.1.128", /^Yes/],
    ["192.168.1.191", /^Yes/],
    ["192.168.1.192", /^No/],
    ["192.168.1.127", /^No/],
  ]) {
    assert.match(run("192.168.1.130/26", ip)["Is it inside?"], answer);
  }
});

test("splits a network", () => {
  assert.equal(
    run("10.0.0.0/24", "", "/26")["Networks (4)"],
    "10.0.0.0/26\n10.0.0.64/26\n10.0.0.128/26\n10.0.0.192/26",
  );
  const list = run("0.0.0.0/0", "", "32")["Networks (4294967296)"].split("\n");
  assert.equal(list.length, 257);
  assert.equal(list[256], "… and 4294967040 more");
  assert.throws(() => run("10.0.0.0/24", "", "23"), /from \/24 to \/32/);
});

test("rejects anything else", () => {
  for (const text of ["", "10.0.0", "10.0.0.256/8", "10.0.0.010/8", "10.0.0.1.2", "a.b.c.d", "10.0.0.0/8/9"]) {
    assert.throws(() => run(text), /address such as/, text);
  }
  for (const text of ["10.0.0.0/33", "10.0.0.0/-1", "10.0.0.0/x"]) assert.throws(() => run(text), /\/0 to \/32/, text);
  assert.throws(() => run("10.0.0.0/255.0.255.0"), /valid mask/);
});

test("sends an IPv6 address to its tool", () => {
  for (const text of ["2001:db8::1", "::1/64"]) assert.throws(() => run(text), /Open it with IPv6/, text);
});
