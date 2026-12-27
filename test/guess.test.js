import test from "node:test";
import assert from "node:assert/strict";
import { firstValue } from "../tools/first-value.js";
import * as tools from "../tools/index.js";
import help from "../tools/help.js";
import { guess } from "../page/guess.js";
import { ENDLESS } from "./helpers.js";

test("the first guess is the right tool", () => {
  const known = {
    sql: [
      "select a from t where b = 1",
      "-- all\nSELECT *\nFROM t",
      "insert into t values (1)",
      "with a as (select 1) select * from a",
    ],
    jwt: ["eyJhbGciOiJIUzI1NiJ9.eyJhIjoxfQ.c2ln", "Bearer eyJhbGciOiJIUzI1NiJ9.eyJhIjoxfQ.c2ln"],
    json: ['{"a":1}', " [1]\n"],
    jsonLines: ['{"a":1}\n{"a":2}'],
    looseJson: ["{a: 1,}"],
    certificate: [
      "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----",
      btoa("-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----"),
    ],
    jwk: ["-----BEGIN PUBLIC KEY-----\nMIIB"],
    sshKey: ["ssh-ed25519 AAAAC3Nz me@host"],
    curl: ["curl -X POST https://example.com"],
    gzip: ["H4sIAAAAAAAAA8tIzcnJBwCGphA2BQAAAA==", "1f8b0800"],
    dockerRun: ["docker run -p 80:80 nginx", "$ sudo docker run nginx"],
    plantuml: ["@startuml\nA -> B : hi\n@enduml", "@startuml shop\n[*] --> New"],
    dataUrl: ["data:text/plain,hi", 'url("data:image/png;base64,AAAA")'],
    svg: ["<svg viewBox='0 0 1 1'/>"],
    xml: ["<a><b/></a>"],
    htmlToMarkdown: ["<!DOCTYPE html><html lang='en'>", "<p>One</p>", '<ul class="a"><li>b</li></ul>'],
    css: [
      "a{color:red}",
      "/* x */\n.card > a:hover {\n  color: red;\n}",
      "@media (min-width: 1px) {}",
      ":root { --a: 1px }",
    ],
    url: ["https://example.com/a?b=1"],
    uuidInspect: ["01890a5d-ac96-774b-bcce-b302099a8057"],
    idDate: ["01ARZ3NDEKTSV4RRFFQ69G5FAV", "507f1f77bcf86cd799439011"],
    timestamp: ["1700000000", "2024-02-29T12:00:00Z"],
    color: ["#ff9d73", "rgb(1 2 3)"],
    cidr: ["10.0.0.0/8"],
    ipv6: ["2001:db8::1/64"],
    cron: ["*/5 * * * *", "0 9 * * MON-FRI", "@daily"],
    semver: ["1.2.3-beta.1"],
    urlEncode: ["caf%C3%A9"],
    entities: ["Fish &amp; chips"],
    env: ["A=1\nDB_URL=postgres"],
    base64: ["SGVsbG8sIHdvcmxkIQ=="],
    yaml: ["name: x\non:\n  - push"],
  };
  for (const [id, texts] of Object.entries(known)) for (const text of texts) assert.equal(guess(text)[0][0], id, text);
  assert.deepEqual(guess(" \n"), []);
  assert.equal(guess("hello there")[0][0], "cases");
  for (const text of ["Select a gift from the list below", "update the readme and set it live"]) {
    assert.notEqual(guess(text)[0][0], "sql", text);
  }
  assert.equal(
    guess("internationalization").some(([id, values]) => id === "base64" && values.mode),
    false,
  );
  for (const text of [...Object.values(known).flat(), "a", "a\nb"]) {
    const found = guess(text);
    assert.equal(new Set(found.map(([id]) => id)).size, found.length);
    for (const [id, values] of found) {
      assert.ok(Object.hasOwn(tools, id), id);
      for (const field of Object.keys(values)) assert.ok(tools[id].fields.some((f) => f.id === field));
    }
  }
});

test("a long text does not make it wait", () => {
  for (const text of [
    "a".repeat(2e6),
    "ab ".repeat(5e5),
    `${"1 ".repeat(5e5)}x`,
    "A_".repeat(5e5),
    "a:".repeat(5e5),
    "&a".repeat(5e5),
  ]) {
    const start = Date.now();
    guess(text);
    assert.ok(Date.now() - start < ENDLESS, text.slice(0, 6));
  }
});

for (const [id, { text, examples = [] }] of Object.entries(help)) {
  test(`the help of ${id} is complete`, async () => {
    assert.ok(Object.hasOwn(tools, id), id);
    assert.ok(text || examples.length);
    if (text) assert.ok(text.en && text.es);
    const { fields, run } = tools[id];
    for (const { name, values } of examples) {
      assert.ok(name.en && name.es);
      const ids = fields.map(({ id }) => id);
      for (const key of Object.keys(values)) assert.ok(ids.includes(key), key);
      const start = Object.fromEntries(fields.map((field) => [field.id, firstValue(field)]));
      const result = await run({ ...start, ...values }, "en");
      assert.ok(result.length);
    }
  });
}
