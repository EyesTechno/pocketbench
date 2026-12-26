import test from "node:test";
import assert from "node:assert/strict";
import { ipv6 } from "../tools/index.js";

const run = (text) => Object.fromEntries(ipv6.run({ text }, "en").map((r) => [r.label.en, r.value]));

test("writes the short form of RFC 5952", () => {
  for (const [text, short] of [
    ["2001:0db8:0000:0000:0000:ff00:0042:8329", "2001:db8::ff00:42:8329"],
    ["2001:db8:0:1:1:1:1:1", "2001:db8:0:1:1:1:1:1"],
    ["2001:0:0:1:0:0:0:1", "2001:0:0:1::1"],
    ["2001:db8:0:0:1:0:0:1", "2001:db8::1:0:0:1"],
    ["2001:DB8::ABCD", "2001:db8::abcd"],
    ["0:0:0:0:0:0:0:0", "::"],
    ["0:0:0:0:0:0:0:1", "::1"],
    ["1:0:0:0:0:0:0:0", "1::"],
    ["::2:3:4:5:6:7:8", "0:2:3:4:5:6:7:8"],
    ["::ffff:c000:0280", "::ffff:192.0.2.128"],
    ["::192.0.2.128", "::c000:280"],
    ["64:ff9b::192.0.2.33", "64:ff9b::c000:221"],
    ["[2001:db8::1]", "2001:db8::1"],
    ["fe80::1%eth0", "fe80::1"],
  ]) {
    assert.equal(run(text)["Short form"], short, text);
  }
  assert.equal(run("::1")["Full form"], "0000:0000:0000:0000:0000:0000:0000:0001");
});

test("computes the network", () => {
  const out = run("2001:db8:abcd:12ff::1/57");
  assert.equal(out.Network, "2001:db8:abcd:1280::/57");
  assert.equal(out.Range, "2001:db8:abcd:1280:: - 2001:db8:abcd:12ff:ffff:ffff:ffff:ffff");
  assert.equal(out["Total addresses"], "2361183241434822606848 (2^71)");
  assert.equal(run("::1/128")["Total addresses"], "1");
  assert.equal(run("abcd::/0").Range, ":: - ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff");
  assert.equal(run("::1").Network, undefined);
});

test("knows special addresses and the reverse name", () => {
  for (const [text, kind] of [
    ["::1", /loopback/],
    ["::", /Unspecified/],
    ["::/0", /more than one/],
    ["fe80::1", /Link-local/],
    ["fd12::1", /Private/],
    ["2606:4700::1111", /^Public/],
    ["ff02::1", /Multicast/],
    ["2001:db8::", /Documentation/],
    ["2001::1", /Teredo/],
    ["2001:2::1", /Network tests/],
    ["2001:10::1", /protocols/],
    ["2001:20::1", /^Public/],
    ["2001::/16", /^More than one/],
    ["2000::/3", /^More than one/],
    ["2600::/12", /^Public/],
  ]) {
    assert.match(run(text).Kind, kind, text);
  }
  assert.equal(
    run("2001:db8::567:89ab")["Name for reverse DNS"],
    "b.a.9.8.7.6.5.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa",
  );
});

test("rejects anything else", () => {
  for (const text of [
    "",
    "1",
    "1:2:3:4:5:6:7",
    "1:2:3:4:5:6:7:8:9",
    "1::2::3",
    ":::",
    ":1:2:3:4:5:6:7",
    "1:2:3:4:5:6:7:8::",
    "12345::",
    "g::",
    "::1.2.3.256",
    "::1.2.3",
    "1.2.3.4::",
    "::1/64/2",
    "::01.2.3.4",
  ]) {
    assert.throws(() => run(text), /IPv6 address such as/, text);
  }
  for (const text of ["::/129", "::/", "::/x"]) assert.throws(() => run(text), /\/0 to \/128/, text);
});

test("sends an IPv4 address to its tool", () => {
  for (const text of ["10.0.0.1", " 10.0.0.0/8"]) assert.throws(() => run(text), /Open it with IPv4/, text);
});
