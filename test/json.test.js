import test from "node:test";
import assert from "node:assert/strict";
import { json } from "../tools/index.js";

test("formats and compacts", () => {
  assert.equal(json.run({ text: '{"a":[1]}', indent: "2" }), '{\n  "a": [\n    1\n  ]\n}');
  assert.equal(json.run({ text: '{ "a" : [ 1 ] }', indent: "0" }), '{"a":[1]}');
});

test("explains invalid JSON", () => {
  assert.throws(() => json.run({ text: "{a}", indent: "2" }), /Not valid JSON/);
});

test("keeps long numbers exact", () => {
  const text = '{"id":12345678901234567891,"huge":1e999,"list":[-9007199254740993,1.5,9007199254740991]}';
  assert.equal(json.run({ text, indent: "0" }), text);
});

test("keeps every decimal", () => {
  const text =
    '{"amount":123456789012345.6789,"list":[0.1234567890123456789,-1.00000000000000000001e-7,1e-400,0.30000000000000004,1e+22,10000000000000000000000]}';
  assert.equal(json.run({ text, indent: "0" }), text);
  assert.equal(
    json.run({ text: "[1.50,1E3,-0.0,0.00001,1.0e-7,100e-2,5e-324]", indent: "0" }),
    "[1.5,1000,0,0.00001,1e-7,1,5e-324]",
  );
  const start = performance.now();
  json.run({ text: `[0.${"0".repeat(1e6)}1,${"1.5,".repeat(20000)}1]`, indent: "0" });
  assert.ok(performance.now() - start < 3000);
});

test("sorts keys at every level and leaves lists in order", () => {
  assert.equal(
    json.run({
      text: '{"b":[{"z":1,"a":12345678901234567891}],"a":null,"__proto__":{"d":1,"c":2}}',
      indent: "0",
      sort: true,
    }),
    '{"__proto__":{"c":2,"d":1},"a":null,"b":[{"a":12345678901234567891,"z":1}]}',
  );
});
