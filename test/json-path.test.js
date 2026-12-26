import test from "node:test";
import assert from "node:assert/strict";
import { jsonPath } from "../tools/index.js";
import { parsePath } from "../tools/json-path-parse.js";
import { queryPath } from "../tools/json-path-query.js";

const STORE = {
  store: {
    book: [
      { category: "reference", author: "Nigel Rees", title: "Sayings of the Century", price: 8.95 },
      { category: "fiction", author: "Evelyn Waugh", title: "Sword of Honour", price: 12.99 },
      { category: "fiction", author: "Herman Melville", title: "Moby Dick", isbn: "0-553-21311-3", price: 8.99 },
      {
        category: "fiction",
        author: "J. R. R. Tolkien",
        title: "The Lord of the Rings",
        isbn: "0-395-19395-8",
        price: 22.99,
      },
    ],
    bicycle: { color: "red", price: 399 },
  },
};

const query = (data, path) => queryPath(data, parsePath(path)).map(({ value }) => value);
const run = (data, path) =>
  jsonPath.run({ text: typeof data === "string" ? data : JSON.stringify(data), path }).map((r) => r.value);

test("answers the examples of RFC 9535", () => {
  const { book, bicycle } = STORE.store;
  assert.deepEqual(
    query(STORE, "$.store.book[*].author"),
    book.map((b) => b.author),
  );
  assert.deepEqual(
    query(STORE, "$..author"),
    book.map((b) => b.author),
  );
  assert.deepEqual(query(STORE, "$.store.*"), [book, bicycle]);
  assert.deepEqual(query(STORE, "$.store..price"), [8.95, 12.99, 8.99, 22.99, 399]);
  assert.deepEqual(query(STORE, "$..book[-1]"), [book[3]]);
  for (const path of ["$..book[0,1]", "$..book[:2]"]) assert.deepEqual(query(STORE, path), [book[0], book[1]]);
  assert.deepEqual(query(STORE, "$..book[?@.isbn]"), [book[2], book[3]]);
  assert.deepEqual(query(STORE, "$..book[?@.price<10]"), [book[0], book[2]]);
  assert.equal(query(STORE, "$..*").length, 27);
});

test("filters and slices", () => {
  const list = [..."abcdefg"];
  assert.deepEqual(query(list, "$[5:1:-2]"), ["f", "d"]);
  assert.deepEqual(query(list, "$[::-1]"), [...list].reverse());
  assert.deepEqual(query(list, "$[1:2:0]"), []);
  assert.deepEqual(query([{ a: 1 }, { a: null }, {}, { a: [1, 2] }], "$[?@.a == null || length(@.a) >= 2]"), [
    { a: null },
    { a: [1, 2] },
  ]);
  assert.deepEqual(query([{ a: 1, b: 1 }, { a: 1 }, { b: 2 }], "$[?!(@.a == @.b) && count(@.*) == 1]"), [
    { a: 1 },
    { b: 2 },
  ]);
  assert.deepEqual(query(["\uffee", "🎉"], '$[?@ > "\uffee"]'), ["🎉"]);
});

test("compares long numbers digit by digit", () => {
  const data = '[{"id":12345678901234567891,"n":1},{"id":12345678901234567892,"n":2},{"id":5,"n":3}]';
  assert.equal(run(data, "$[?@.id == 12345678901234567891].n")[0], "1");
  assert.deepEqual(JSON.parse(run(data, "$[?@.id != 12345678901234567891].n")[0]), [2, 3]);
  assert.deepEqual(JSON.parse(run(data, "$[?@.id > 5].n")[0]), [1, 2]);
});

test("rejects paths that are not valid", () => {
  for (const path of [
    "$.",
    "$[01]",
    "$[-0]",
    "$['a",
    "$[?@.a",
    "$[?1]",
    "$[?@.* == 1]",
    "$[?length(@.*) == 1]",
    "$ x",
    "$[]",
    "$..",
    '$["\\q"]',
    "$[9007199254740992]",
  ]) {
    assert.throws(() => parsePath(path), /not valid at|ends too soon/, path);
  }
  assert.throws(() => parsePath("$[?match(@.a, 'x')]"), /match\(\) is not supported/);
});

test("stops when a path visits too much", () => {
  assert.throws(() => query(Array(4000).fill(0), "$[?count($..*) > 0]"), /too many values/);
});

test("reads JSON Pointers with the examples of RFC 6901", () => {
  const data = {
    foo: ["bar", "baz"],
    "": 0,
    "a/b": 1,
    "c%d": 2,
    "e^f": 3,
    "g|h": 4,
    "i\\j": 5,
    'k"l': 6,
    " ": 7,
    "m~n": 8,
  };
  for (const [path, value] of [
    ["", data],
    ["/foo", data.foo],
    ["/foo/0", "bar"],
    ["/", 0],
    ["/a~1b", 1],
    ["/c%d", 2],
    ["/m~0n", 8],
    ["#/c%25d", 2],
    ["#/m~0n", 8],
    ["#", data],
  ]) {
    assert.deepEqual(JSON.parse(run(data, path)[0]), value, path);
  }
  for (const path of ["/foo/2", "/foo/-", "/foo/00", "/toString", "/foo/0/0"]) {
    assert.throws(() => run(data, path), /Nothing matches/, path);
  }
  assert.throws(() => run(data, "/m~n"), /written ~0/);
});

test("shows the exact path, and accepts short ones", () => {
  assert.deepEqual(run({ "it's": [{ "a/b": 5 }] }, '["it\'s"][0].*'), ["5", "$['it\\'s'][0]['a/b']", "/it's/0/a~1b"]);
  assert.equal(run({ a: { b: [1, 2] } }, "a.b[1]")[0], "2");
  assert.equal(run('{"id":12345678901234567891}', "id")[0], "12345678901234567891");
  assert.equal(run({ a: 1 }, "$")[2], '""');
});
