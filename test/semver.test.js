import test from "node:test";
import assert from "node:assert/strict";
import { semver } from "../tools/index.js";

const run = (text, range = "") =>
  Object.fromEntries(semver.run({ text, range }, "en").map((r) => [r.label.en, r.value]));
const accepts = (version, range) => run(version, range)["Accepted by the range"] === version;
const means = (range) => run("", range)["What the range means"];

test("sorts as semver.org explains", () => {
  const sorted = [
    "1.0.0-alpha",
    "1.0.0-alpha.1",
    "1.0.0-alpha.beta",
    "1.0.0-beta",
    "1.0.0-beta.2",
    "1.0.0-beta.11",
    "1.0.0-rc.1",
    "1.0.0",
    "1.2.0",
    "1.10.0",
    "2.0.0+build.5",
    "99999999999999999999.0.0",
  ];
  assert.equal(run([...sorted].reverse().join("\n"))["From oldest to newest"], sorted.join("\n"));
  assert.equal(run("v1.2.3\r\n\n 1.0.0 ")["From oldest to newest"], "1.0.0\nv1.2.3");
});

test("expands ranges as npm does", () => {
  for (const [range, meaning] of [
    ["^1.2.3", ">=1.2.3 <2.0.0-0"],
    ["^0.2.3", ">=0.2.3 <0.3.0-0"],
    ["^0.0.3", ">=0.0.3 <0.0.4-0"],
    ["^1.2.3-beta.2", ">=1.2.3-beta.2 <2.0.0-0"],
    ["^0.0", ">=0.0.0 <0.1.0-0"],
    ["^0.x", ">=0.0.0 <1.0.0-0"],
    ["~1.2.3", ">=1.2.3 <1.3.0-0"],
    ["~1.2", ">=1.2.0 <1.3.0-0"],
    ["~1", ">=1.0.0 <2.0.0-0"],
    ["~>1.2", ">=1.2.0 <1.3.0-0"],
    ["1.x", ">=1.0.0 <2.0.0-0"],
    ["1.2.*", ">=1.2.0 <1.3.0-0"],
    ["*", "*"],
    [">1.2", ">=1.3.0"],
    ["<=1", "<2.0.0-0"],
    ["< 1.2", "<1.2.0-0"],
    ["1.2.3", "1.2.3"],
    ["1.2.3 - 2.3.4", ">=1.2.3 <=2.3.4"],
    ["1.2 - 2.3", ">=1.2.0 <2.4.0-0"],
    [">= 1.0.0 <2.0.0 || 3", ">=1.0.0 <2.0.0 || >=3.0.0 <4.0.0-0"],
    ["1.0.0 ||", "*"],
  ]) {
    assert.equal(means(range), meaning, range);
  }
});

test("chooses versions", () => {
  assert.equal(run("1.10.0\n1.2.0\n2.0.0\n1.1.9", "^1.2.0")["Accepted by the range"], "1.2.0\n1.10.0");
  for (const [version, range, answer] of [
    ["1.2.3-beta.4", ">=1.2.3-beta.2", true],
    ["1.2.4-beta.4", ">=1.2.3-beta.2", false],
    ["2.0.0-rc.1", "^1.0.0", false],
    ["1.0.0-a", "*", false],
    ["1.2.3+x", "1.2.3", true],
    ["5.0.0", "1 || 5", true],
    ["0.0.0", "<*", false],
  ]) {
    assert.equal(accepts(version, range), answer, `${version} ${range}`);
  }
});

test("rejects anything else", () => {
  for (const text of ["1.2", "1.2.3.4", "01.2.3", "1.2.3-", "1.2.3-01", "1.2.3-a..b", "latest"]) {
    assert.throws(() => run(text), /is not a version/, text);
  }
  for (const range of ["latest", "1.2.3.4", "^", ">>1", "1 - 2 - 3", "1.2.3 - >2", "01", "x.2", "1.x.3"]) {
    assert.throws(() => run("", range), /is not a range/, range);
  }
  assert.throws(() => run(`1.0.0-${"a".repeat(100000)}!`), /is not a version/);
});
