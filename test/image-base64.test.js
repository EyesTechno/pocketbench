import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { dataUrl, imageBase64 } from "../tools/index.js";
import { toBase64 } from "../tools/bytes.js";
import { sniff } from "../tools/file-type.js";

const run = async (bytes, name = "a.bin", type = "") =>
  Object.fromEntries(
    (await imageBase64.run({ file: new File([bytes], name, { type }) }, "en")).map((r) => [r.label.en, r]),
  );

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("writes the same Base64 as Node, at any length", () => {
  for (const n of [0, 1, 2, 3, 24575, 24576, 24577, 100000]) {
    const bytes = randomBytes(n);
    assert.equal(toBase64(bytes), bytes.toString("base64"));
  }
});

test("goes by the content, not by the name", async () => {
  const image = await run(PNG, "a.jpg", "image/jpeg");
  const url = `data:image/png;base64,${PNG.toString("base64")}`;
  assert.equal(image["Data URL"].value, url);
  assert.equal(image.CSS.value, `background-image: url("${url}");`);
  assert.equal(image.HTML.value, `<img src="${url}" alt="">`);
  assert.equal(image["Base64 alone"].value, PNG.toString("base64"));
  assert.match(
    (await run("wOF2\0\x01\0\0", "a.woff2")).CSS.value,
    /^src: url\("data:font\/woff2;base64,.*"\) format\("woff2"\);$/,
  );
  assert.match(
    (await run("x", 'a"<b>&.zip')).HTML.value,
    /^<a download="a&quot;&lt;b>&amp;.zip" href="data:application\/octet-stream;base64,eA==">/,
  );
});

test("shows a long result short, and the way back gives the same file", async () => {
  const bytes = Buffer.concat([PNG, randomBytes(100000)]);
  const result = await run(bytes);
  assert.ok(result.HTML.show.length < 400);
  for (const part of ["Data URL", "CSS", "HTML", "Base64 alone"]) {
    const [{ blob }] = dataUrl.run({ text: result[part].value }, "en");
    assert.ok(Buffer.from(await blob.arrayBuffer()).equals(bytes), part);
  }
});

test("knows common files by their first bytes", () => {
  const known = {
    GIF89a: "image/gif",
    "RIFF\x01\x02\x03\x04WEBPVP8 ": "image/webp",
    "\0\0\0\x20ftypheic": "image/heic",
    "\0\0\0\x20ftypisom": "video/mp4",
    "%PDF-1.7": "application/pdf",
    '\ufeff<?xml version="1.0"?>\n<!-- a -->\n<svg>': "image/svg+xml",
    "<html><svg>": undefined,
    "BM is not an image": undefined,
    "BMI,height,weight\n21.5,1.80,70\n": undefined,
    "GIF8 is how a GIF starts": undefined,
    "ID3 tags go in an MP3 file": undefined,
    "OTTO and Ana": undefined,
    "BM\x46\0\0\0\0\0\0\0\x36\0\0\0\x28\0\0\0\x02\0\0\0\x02\0\0\0": "image/bmp",
    "ID3\x03\0": "audio/mpeg",
    "OTTO\0\x09": "font/otf",
    "\0\0\0\x18ftypmif1": "image/heif",
    "\0\0\0\x20ftypM4A ": "audio/mp4",
    "\0\0\0\x14ftypqt  ": "video/quicktime",
    "\x1aE\xdf\xa3\x01\0\0\0\0\0\0\x1fB\x82\x84webm": "video/webm",
    "\x1aE\xdf\xa3\x01\0\0\0\0\0\0\x1fB\x82\x88matroska": "video/x-matroska",
    "": undefined,
  };
  for (const [start, type] of Object.entries(known)) {
    assert.equal(
      sniff(start.includes("svg") ? new TextEncoder().encode(start) : Buffer.from(start, "latin1")),
      type,
      start,
    );
  }
});

test("explains its limits", async () => {
  await assert.rejects(imageBase64.run({ file: null }, "en"), /Choose/);
  await assert.rejects(run(""), /empty/);
  await assert.rejects(run(Buffer.alloc(10_000_001)), /10 MB/);
});
