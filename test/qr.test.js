import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { qr } from "../tools/index.js";
import { explain } from "../tools/qr-read.js";
import { decodeQR } from "../tools/vendor/qr/decode.js";

const EMPTY = { type: "text", text: "", network: "", security: "WPA", key: "", hidden: false, name: "", phone: "", email: "", company: "", url: "", level: "medium" };
const run = (values) => qr.run({ ...EMPTY, ...values }, "en");
// Draws the SVG by its rectangles, six pixels for each square, and reads it.
function read(svg) {
  const size = Number(/viewBox="0 0 (\d+)/.exec(svg)[1]), side = size * 6, data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (const [, x, y, w] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1/g)) for (let i = 0; i < w * 6; i++) for (let j = 0; j < 6; j++) data.fill(0, ((y * 6 + j) * side + x * 6 + i) * 4, ((y * 6 + j) * side + x * 6 + i) * 4 + 3);
  return decodeQR({ width: side, height: side, data });
}

test("a code says what was typed", async () => {
  for (const text of ["https://example.com/?a=1&b=ñ", "Hola 🎉", "0123456789", " spaces ", "line\nline", "x".repeat(1500)]) assert.equal(read((await run({ text, level: "low" }))[1].value), text);
});

test("writes networks and contacts as phones expect them", async () => {
  const wifi = await run({ type: "wifi", network: 'Casa; "Ada"', key: "a\\b:c,d", hidden: true });
  assert.equal(wifi[2].value, 'WIFI:T:WPA;S:Casa\\; \\"Ada\\";P:a\\\\b\\:c\\,d;H:true;;');
  assert.equal(read(wifi[1].value), wifi[2].value);
  assert.deepEqual(explain(wifi[2].value, "en").map((p) => p.value), ['Casa; "Ada"', "a\\b:c,d", "WPA"]);
  assert.equal((await run({ type: "wifi", network: "Bar", security: "nopass", key: "old" }))[2].value, "WIFI:T:nopass;S:Bar;;");
  assert.equal((await run({ type: "contact", name: "Ada Lovelace Byron", phone: "+34 600", company: "A; B" }))[2].value, "BEGIN:VCARD\nVERSION:3.0\nN:Lovelace Byron;Ada;;;\nFN:Ada Lovelace Byron\nORG:A\\; B\nTEL:+34 600\nEND:VCARD");
});

test("explains what is missing or too long", async () => {
  await assert.rejects(run({}), /Type a text/);
  await assert.rejects(run({ type: "wifi", network: "a" }), /password/);
  await assert.rejects(run({ type: "contact" }), /name of the person/);
  await assert.rejects(run({ text: "ñ".repeat(2000) }), /too long/);
});

test("shows the site where a link really goes", () => {
  assert.equal(explain("https://bank.com@evil.example/login", "en")[0].value, "evil.example");
  assert.equal(explain("https://bаnk.com/", "en")[0].value, "xn--bnk-6cd.com"); // With a Cyrillic letter.
  assert.deepEqual(explain("hello", "en"), []);
  assert.deepEqual(explain("https://", "en"), []);
});

test("the library is the published one", () => {
  for (const file of ["index.js", "decode.js"]) assert.equal(readFileSync(new URL(`../tools/vendor/qr/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n"), readFileSync(new URL(`../node_modules/qr/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n"));
});
