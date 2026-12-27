import test from "node:test";
import assert from "node:assert/strict";
import { env } from "../tools/index.js";

const json = (text) => JSON.parse(env.run({ text, to: "json" })[0].value);
const dotenv = (data) => env.run({ text: JSON.stringify(data), to: "env" })[0].value;

test("reads a .env file", () => {
  assert.deepEqual(
    json(
      "# note\n\nA=1\nexport B = two words # note\nC=\"x\\ny\"\nD='a\\nb # $c'\nE=\nF=a#b\nG=`it's " +
        '"ok"`\nH=#gone\r\nI=a=b',
    ),
    { A: "1", B: "two words", C: "x\ny", D: "a\\nb # $c", E: "", F: "a#b", G: 'it\'s "ok"', H: "", I: "a=b" },
  );
  assert.deepEqual(json('KEY="-----BEGIN-----\nabc\n-----END-----" # key\nNEXT=1'), {
    KEY: "-----BEGIN-----\nabc\n-----END-----",
    NEXT: "1",
  });
  assert.deepEqual(json("A=1\nA=2"), { A: "2" });
  assert.deepEqual(json("EMOJI=🎉 ñ"), { EMOJI: "🎉 ñ" });
  assert.ok(Object.hasOwn(json("__proto__=1"), "__proto__"));
});

test("writes a .env file that reads back the same", () => {
  assert.equal(env.run({ text: '{"ID":12345678901234567891}', to: "env" })[0].value, "ID=12345678901234567891");
  assert.equal(
    dotenv({ PORT: 3000, ON: true, NONE: null, NAME: "Ada L", URL: "https://a.b/c" }),
    "PORT=3000\nON=true\nNONE=\nNAME='Ada L'\nURL=https://a.b/c",
  );
  const data = {
    A: "a'b\"c\\d$e",
    B: "two\nlines",
    C: " space ",
    D: "#x",
    E: "\\n",
    F: "back\\",
    G: "it's \\n $x\n\r\t",
    H: "`",
  };
  assert.deepEqual(json(dotenv(data)), data);
  assert.deepEqual(json(dotenv({ LIST: [1, "a"] })), { LIST: '[1,"a"]' });
});

test("explains what is wrong", () => {
  assert.throws(() => json("A=1\nnonsense"), /Line 2/);
  assert.throws(() => json('A="open\nB=2'), /in A never close/);
  assert.throws(() => json('A="x" y'), /Line 1/);
  assert.throws(() => env.run({ text: "[1]", to: "env" }), /has to be an object/);
  assert.throws(() => env.run({ text: "{", to: "env" }), /Not valid JSON/);
  assert.throws(() => dotenv({ "a b": 1 }), /variable name/);
});

test("sees by itself which way to convert", () => {
  const run = (text) => env.run({ text, to: "auto" })[0];
  assert.equal(run('{\n  "PORT": 80\n}').value, "PORT=80");
  assert.deepEqual(JSON.parse(run("PORT=80").value), { PORT: "80" });
});

test("reads a file that Windows saved with a byte order mark", () => {
  assert.deepEqual(JSON.parse(env.run({ text: "\ufeffA=1\r\nB=2\r\n", to: "auto" })[0].value), { A: "1", B: "2" });
});
