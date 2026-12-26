import test from "node:test";
import assert from "node:assert/strict";
import { jsonDiff } from "../tools/index.js";
import { repeatableRandom } from "./helpers.js";

const run = (a, b) => jsonDiff.run({ before: JSON.stringify(a), after: JSON.stringify(b) }).map((r) => r.value);

// A small RFC 6902 reader, to check that each patch really turns one document into the other.
function apply(doc, patch) {
  const root = { "": structuredClone(doc) };
  for (const { op, path, value } of patch) {
    const keys = path.split("/").map((k) => k.replaceAll("~1", "/").replaceAll("~0", "~"));
    const last = keys.pop();
    const parent = keys.reduce((node, key) => {
      assert.ok(Object.hasOwn(node, key), path);
      return node[key];
    }, root);
    if (Array.isArray(parent)) {
      parent.splice(Number(last), op === "add" ? 0 : 1, ...(op === "remove" ? [] : [value]));
    } else if (op === "remove") {
      assert.ok(Object.hasOwn(parent, last), path);
      delete parent[last];
    } else {
      parent[last] = value;
    }
  }
  return root[""];
}

test("lists changes with their path", () => {
  assert.equal(
    run({ a: 1, b: { "c/d": [1], e: null } }, { b: { "c/d": [2], f: "x" }, a: 1 })[0],
    '~ /b/c~1d/0: 1 → 2\n- /b/e: null\n+ /b/f: "x"',
  );
  assert.equal(run([1], { 0: 1 })[0], '~ (root): [1] → {"0":1}');
  assert.equal(run([1, 2, 3], [0, 1, 2, 3])[0], "+ /0: 0");
  assert.equal(run([1, 2, 3, 4], [1, 4])[0], "- /1: 2\n- /2: 3");
});

test("ignores key order and says when nothing changed", () => {
  assert.throws(() => run({ a: 1, b: [{ c: 1, d: 2 }] }, { b: [{ d: 2, c: 1 }], a: 1 }), /same data/);
  assert.throws(() => run([1, 2], [2, 1]) && run(1, 1), /same data/);
});

test("sees changes in long numbers", () => {
  const [list, patch] = jsonDiff
    .run({ before: "[12345678901234567890]", after: "[12345678901234567891]" })
    .map((r) => r.value);
  assert.equal(list, "~ /0: 12345678901234567890 → 12345678901234567891");
  assert.match(patch, /"value": 12345678901234567891\n/);
});

test("says which text is not JSON", () => {
  assert.throws(() => jsonDiff.run({ before: "{}", after: "{" }), /^Error: After: Not valid JSON/);
});

test("every patch turns one document into the other", () => {
  const next = repeatableRandom(7);
  const make = (depth) => {
    const kind = next(depth ? 6 : 3);
    if (kind < 3) return [next(3), null, ["x", ""][next(2)]][kind];
    if (kind < 5) return Array.from({ length: next(5) }, () => make(depth - 1));
    return Object.fromEntries(
      Array.from({ length: next(4) }, () => [["a", "b/c", "~d", "", "0"][next(5)], make(depth - 1)]),
    );
  };
  let changed = 0;
  for (let i = 0; i < 2000; i++) {
    const a = make(3);
    const b = make(3);
    let patch;
    try {
      patch = JSON.parse(run(a, b)[1]);
    } catch (e) {
      assert.match(e.message, /same data/);
      assert.deepEqual(a, b);
      continue;
    }
    changed++;
    assert.deepEqual(apply(a, patch), b);
  }
  assert.ok(changed > 1000);
});
