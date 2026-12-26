import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, deflateSync, gunzipSync, gzipSync, inflateRawSync, inflateSync } from "node:zlib";
import { gzip } from "../tools/index.js";
import { repeatableRandom } from "./helpers.js";

const run = (values, lang) => gzip.run({ action: "compress", format: "gzip", file: null, text: "", ...values }, lang);
const open = (values) => run({ action: "open", ...values });
const bytesOf = async (blob) => Buffer.from(await blob.arrayBuffer());

const TEXT = "¡Hola, mundo! 😀\r\n".repeat(50);

test("other programs can read what it compresses", async () => {
  const readers = { gzip: gunzipSync, deflate: inflateSync, "deflate-raw": inflateRawSync };
  for (const [format, read] of Object.entries(readers)) {
    const [, { value, blob }] = await run({ text: TEXT, format });
    assert.equal(read(await bytesOf(blob)).toString(), TEXT);
    assert.equal(read(Buffer.from(value, "base64")).toString(), TEXT);
  }
});

test("opens what other programs compress, in any format and way of writing it", async () => {
  const formats = { gzip: gzipSync, "deflate (zlib)": deflateSync, "deflate, without zlib": deflateRawSync };
  for (const [name, write] of Object.entries(formats)) {
    const packed = write(TEXT);
    const hex = packed.toString("hex");
    const written = [
      packed.toString("base64"),
      packed.toString("base64url"),
      `data:application/gzip;base64,${packed.toString("base64")}`,
      hex.toUpperCase(),
      hex.replace(/../g, "$& "),
      hex.replace(/../g, "\\x$&"),
      `0x${hex}`,
    ];
    for (const text of written) {
      const [content, format] = await open({ text });
      assert.equal(content.value, TEXT);
      assert.equal(format.value, name);
    }
  }
});

test("says how much smaller it is", async () => {
  const [size] = await run({ text: "a".repeat(2000) });
  assert.match(size.value, /^2,000 → \d\d bytes \(9\d(\.\d)?% less\)$/);
  const [larger] = await run({ text: "a" }, "es");
  assert.match(larger.value, /^1 → 21 bytes \(2000\s% más\)$/);
});

test("names the files as they were", async () => {
  const pack = async (name) => (await run({ file: new File([TEXT], name) }))[1].file;
  assert.equal(await pack("a.txt"), "a.txt.gz");
  const unpack = async (name, content = TEXT) => (await open({ file: new File([gzipSync(content)], name) }))[0];
  assert.equal((await unpack("a.txt.gz")).file, "a.txt");
  assert.equal((await unpack("a.tgz")).file, "a.tar");
  assert.equal((await unpack("data")).file, "data.txt");
  const pdf = await unpack("data", "%PDF-\0");
  assert.equal(pdf.file, "data.pdf");
  assert.equal(pdf.value, "25 50 44 46 2d 00");
});

test("gives back every byte of a file", async () => {
  const random = repeatableRandom(3);
  const bytes = Uint8Array.from({ length: 300000 }, () => random(256));
  const [, { blob }] = await run({ file: new File([bytes], "a.bin") });
  const [{ blob: opened }] = await open({ file: new File([blob], "a.bin.gz") });
  assert.ok((await bytesOf(opened)).equals(Buffer.from(bytes)));
});

test("shows the start of a long text, and gives all of it", async () => {
  const text = "line\n".repeat(50000);
  const [{ show, value }] = await open({ file: new File([gzipSync(text)], "a.log.gz") });
  assert.ok(show.length < value.length);
  assert.equal(value, text);
  const [longer] = await open({ file: new File([gzipSync("line\n".repeat(500000))], "b.log.gz") });
  assert.equal(longer.value, "b.log: too long to show here");
  assert.equal(longer.blob.size, 2500000);
});

test("stops something small that grows without end", async () => {
  const bomb = gzipSync(Buffer.alloc(513 * 2 ** 20));
  await assert.rejects(open({ file: new File([bomb], "a.gz") }), /larger than 512 MB/);
});

test("explains what it cannot open", async () => {
  const packed = gzipSync(TEXT);
  const damaged = Buffer.from(packed);
  damaged[damaged.length - 6] ^= 1;
  const wrong = [
    [packed.subarray(0, 40), /gzip is damaged or cut/],
    [damaged, /gzip is damaged/],
    [Buffer.concat([packed, Buffer.from("more")]), /something else after its end/],
    [Buffer.from("PK\x03\x04..."), /This is ZIP/],
    [Buffer.from("hello"), /not gzip or deflate/],
  ];
  for (const [bytes, error] of wrong) await assert.rejects(open({ text: bytes.toString("base64") }), error);
  await assert.rejects(open({ text: "¿?" }), /neither Base64 nor hexadecimal/);
  await assert.rejects(run({}), /Choose a file or write a text/);
});

test("two texts at the same time do not stop each other", async () => {
  const results = await Promise.all(["a", "b", "c"].map((text) => run({ text })));
  assert.equal(new Set(results.map(([, { value }]) => value)).size, 3);
});
