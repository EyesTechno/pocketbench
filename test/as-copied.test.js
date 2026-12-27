// People paste more than the value: the line of a terminal, a file or a page where it was.
import test from "node:test";
import assert from "node:assert/strict";
import * as tools from "../tools/index.js";

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhbmEifQ.c2lnbg";

// Runs a tool with its own values and these ones.
async function run(id, values) {
  const { fields } = tools[id];
  const usual = fields.map((field) => [field.id, field.value ?? Object.keys(field.options ?? {})[0] ?? ""]);
  return tools[id].run({ ...Object.fromEntries(usual), ...values }, "en");
}

test("reads a value with what was around it", async () => {
  const same = [
    [
      "chmod",
      "755",
      ["chmod 755 deploy.sh", "$ sudo chmod -R 755 /srv", "-rwxr-xr-x  1 ana staff  512 Dec 26 10:00 run.sh"],
    ],
    ["httpStatus", "502", ["HTTP/1.1 502 Bad Gateway", "HTTP/2 502", "error 502", "502 Bad Gateway"]],
    ["cron", "0 9 * * 1", ["0 9 * * 1 /usr/bin/backup --all", '- cron: "0 9 * * 1"', "schedule: '0 9 * * 1'"]],
    ["cron", "@daily", ["@daily /usr/bin/backup"]],
    ["jwt", JWT, [`Authorization: Bearer ${JWT}`, `"${JWT}"`, `-H "Authorization: Bearer ${JWT}"`, `bearer ${JWT}`]],
    ["basicAuth", "Basic YW5hOjEyMw==", ['-H "Authorization: Basic YW5hOjEyMw=="', "YW5hOjEyMw=="]],
    ["color", "#0f766e", ["color: #0f766e;", "--brand: #0f766e;"]],
    ["color", "#ffffff", ["white", "White", "background: white;"]],
    ["bezier", "ease-in", ["transition: opacity 200ms ease-in;", "all .3s ease-in"]],
    ["bezier", "cubic-bezier(0.4, 0, 0.2, 1)", ["transition: all 1s cubic-bezier(0.4, 0, 0.2, 1);"]],
    ["css", "a{color:red}", ["<style>a{color:red}</style>"]],
    ["idDate", "1234567890123456789", ["https://x.com/ana/status/1234567890123456789?s=20", '"1234567890123456789",']],
    ["duration", "1.5h", ["1,5 h"]],
    ["byteUnits", "500 MB", ["500 megas", "500 megabytes"]],
    [
      "cacheControl",
      "max-age=60, public",
      ['add_header Cache-Control "max-age=60, public" always;', '"Cache-Control": "max-age=60, public",'],
    ],
  ];
  for (const [id, text, copies] of same) {
    const expected = JSON.stringify(await run(id, { text }));
    for (const copy of copies) assert.equal(JSON.stringify(await run(id, { text: copy })), expected, `${id}: ${copy}`);
  }
});

test("reads bytes from the dump of another program and from its own", async () => {
  const text = "Hola, año nuevo. ab cd";
  const [, , dump] = await run("hex", { text });
  assert.equal((await run("hex", { text: dump.value, mode: "decode" }))[0].value, text);
  const xxd = "00000000: 486f 6c61 2c20 6162 2063 64              Hola, ab cd";
  assert.equal((await run("hex", { text: xxd, mode: "decode" }))[0].value, "Hola, ab cd");
  const hexdump = "00000000  48 6f 6c 61 2c 20 61 62  20 63 64                 |Hola, ab cd|\n0000000b\n";
  assert.equal((await run("hex", { text: hexdump, mode: "decode" }))[0].value, "Hola, ab cd");
});

test("reads commands that passed through Word", async () => {
  const plain = `docker run -d --name web -e "A=b c" nginx`;
  const word = "docker run –d –name web —e “A=b c” nginx";
  assert.equal(
    JSON.stringify(await run("dockerRun", { text: word })),
    JSON.stringify(await run("dockerRun", { text: plain })),
  );
  const curl = "curl -H “Accept: text/html” https://example.com";
  assert.match(JSON.stringify(await run("curl", { text: curl })), /text\/html/);
  // Inside normal quotes they are part of the data.
  assert.match(
    JSON.stringify(await run("curl", { text: `curl -d 'it is “so” – yes' https://example.com` })),
    /“so” – yes/,
  );
});

test("reads the parts of an address that is not whole, and does not join two", async () => {
  const labels = (parts) => parts.map(({ label }) => label.en);
  assert.deepEqual(labels(await run("url", { text: "?a=1&b=2" })), ["Query parameters", "Query parameters as JSON"]);
  assert.match(JSON.stringify(await run("url", { text: "[::1]:8080/x" })), /"8080"/);
  await assert.rejects(run("url", { text: "https://a.com\nhttps://b.com" }), /more than one/);
  assert.equal((await run("url", { text: "https://a.com/long\n/path" }))[0].value, "https://a.com/long/path");
});

test("reads a JSON file with the byte order mark of Windows", async () => {
  const file = '[{"id": 1}]';
  for (const [id, values] of [
    ["json", { text: file }],
    ["jsonPath", { text: file, path: "$[0].id" }],
    ["jsonTypes", { text: file }],
    ["jsonLines", { text: file }],
    ["jsonDiff", { before: file, after: "[]" }],
    ["csv", { text: file }],
    ["env", { text: '{"PORT": 80}' }],
    ["yaml", { text: file }],
    ["jwt", { key: '{"kty":"oct","k":"AAAA"}', text: JWT }],
  ]) {
    const [first, text] = Object.entries(values)[0];
    const marked = { ...values, [first]: `\ufeff${text}` };
    assert.deepEqual(await run(id, marked), await run(id, values), id);
  }
  // The mark does not count in the place of a mistake.
  await assert.rejects(run("json", { text: "\ufeff[1,]" }), /column 3 /);
});

test("does not guess when the meaning is not clear", async () => {
  await assert.rejects(run("cron", { text: "0 0 12 * * MON" }), /five fields/);
  await assert.rejects(run("cron", { text: "0 0 12 * * ?" }), /five fields/);
  await assert.rejects(run("byteUnits", { text: "100 Mbps" }), /a speed/);
  await assert.rejects(
    run("regex", { pattern: "/\\d+/g", flags: "g", text: "a1" }),
    /without the slashes around: \\d\+/,
  );
});

test("knows the unit of a timestamp by its size", async () => {
  for (const text of ["1766700000", "1766700000000", "1766700000000000", "1766700000000000000"]) {
    assert.equal((await run("timestamp", { text }))[0].value, "2025-12-25T22:00:00.000Z", text);
  }
});
