import test from "node:test";
import assert from "node:assert/strict";
import { csv, env, json, jsonLines, jsonPath, looseJson, toml, url, yaml } from "../tools/index.js";

const compact = (result) => {
  const text = typeof result === "string" ? result : result.at(-1).value;
  return text.replace(/\n\s*/g, "").replaceAll('": ', '":');
};

test("keys that are numbers stay where they are in a JSON", () => {
  const nested = '{"b":1,"10":{"9":"\\"7\\":","1":[]},"2":3,"a\\"4":5}';
  assert.equal(json.run({ text: nested, indent: "0" }), nested);
  const withHashes = '{"#":1,"#5":2,"##":3,"4":12345678901234567891}';
  assert.equal(json.run({ text: withHashes, indent: "0" }), withHashes);
  assert.throws(() => json.run({ text: '{"b":1,"10":2,}', indent: "0" }), /column 14/);
});

test("keys that are numbers are sorted as text", () => {
  assert.equal(json.run({ text: '{"b":1,"2":3,"10":2}', indent: "0", sort: true }), '{"10":2,"2":3,"b":1}');
});

test("the columns of a CSV keep their order when they are years", () => {
  const values = { mode: "auto", separator: "auto", header: true, types: true };
  const text = "name;2020;2019\nAda;1;2";
  assert.equal(compact(csv.run({ ...values, text })), '[{"name":"Ada","2020":1,"2019":2}]');
  const records = '[{"name":"Ada","2020":1,"2019":2}]';
  assert.equal(csv.run({ ...values, text: records }), "name,2020,2019\nAda,1,2");
});

test("keys that are numbers keep their order in every other converter", () => {
  const expected = '{"b":1,"10":2,"2":3}';
  assert.equal(compact(looseJson.run({ text: "{b: 1, 10: 2, 2: 3}" })), expected);
  assert.equal(compact(jsonLines.run({ text: expected, mode: "list" })), `[${expected}]`);
  assert.equal(compact(yaml.run({ text: "b: 1\n10: 2\n2: 3", mode: "auto" })), expected);
  assert.equal(compact(yaml.run({ text: expected, mode: "auto" })), 'b: 1"10": 2"2": 3'.replaceAll('": ', '":'));
  assert.equal(compact(toml.run({ text: "b = 1\n[10]\n5 = 1\n3 = 1" })), '{"b":1,"10":{"5":1,"3":1}}');
  assert.equal(compact(env.run({ text: "B=1\n10=2\n2=3", mode: "auto" })), '{"B":"1","10":"2","2":"3"}');
  assert.equal(compact(url.run({ text: "?b=1&10=2&2=3" })), '{"b":"1","10":"2","2":"3"}');
});

test("JSONPath goes through keys that are numbers in their order", () => {
  const values = jsonPath.run({ text: '{"b":1,"10":2,"2":3}', path: "$.*" });
  assert.match(JSON.stringify(values), /1,\D*2,\D*3/);
});
