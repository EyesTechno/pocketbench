import test from "node:test";
import assert from "node:assert/strict";
import { pdf, readJpeg } from "../tools/images-pdf.js";

const JPEG = Buffer.from([
  255, 216, 255, 224, 0, 4, 1, 1, 255, 194, 0, 17, 8, 0, 20, 1, 44, 3, 1, 17, 0, 2, 17, 0, 3, 17, 0, 255, 217,
]);

const image = { width: 300, height: 20, turn: 1, filter: "DCTDecode", bytes: JPEG };
const read = async (...args) => Buffer.from(await pdf(...args).arrayBuffer()).toString("latin1");

test("reads the size of a JPEG, and leaves the ones with other colors to the browser", () => {
  assert.deepEqual(readJpeg(JPEG), { width: 300, height: 20, gray: false, turn: 1, profile: undefined });
  const cmyk = Buffer.from(JPEG);
  cmyk[17] = 4;
  assert.equal(readJpeg(cmyk), null);
  assert.equal(readJpeg(JPEG.subarray(0, 9)), null);
});

// A JPEG with a profile in two blocks, and the profile alone.
function withProfile(colors) {
  const profile = Buffer.from(`${"-".repeat(16)}${colors}${"-".repeat(20)}`);
  const pieces = [profile.subarray(0, 18), profile.subarray(18)].map((piece, i) =>
    Buffer.concat([
      Buffer.from([255, 226, 0, piece.length + 16]),
      Buffer.from("ICC_PROFILE\0"),
      Buffer.from([i + 1, 2]),
      piece,
    ]),
  );
  return { profile, bytes: Buffer.concat([JPEG.subarray(0, 2), ...pieces, JPEG.subarray(2)]) };
}

test("a photo keeps the profile of its colors", async () => {
  const { profile, bytes } = withProfile("RGB ");
  const photo = readJpeg(bytes);
  assert.deepEqual(Buffer.from(photo.profile), profile);
  const text = await read([image, { ...photo, filter: "DCTDecode", bytes }], {});
  assert.match(text, /\/ColorSpace \/DeviceRGB .*\/ColorSpace \[\/ICCBased 9 0 R\]/s);
  assert.ok(text.includes(`9 0 obj\n<< /N 3 /Length 40 >>\nstream\n${profile}\nendstream`));
  assert.equal(readJpeg(withProfile("CMYK").bytes).profile, undefined);
});

test("every object is where the index of the PDF says", async () => {
  const text = await read([image, { ...image, turn: 6 }], { paper: [595.28, 841.89], margin: 10 });
  const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)[1]);
  assert.equal(text.slice(start, start + 4), "xref");
  const places = [...text.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  assert.equal(places.length, 8);
  places.forEach((at, i) => assert.ok(text.startsWith(`${i + 1} 0 obj\n`, at), `${i + 1}`));
  for (const [, length, body] of text.matchAll(/\/Length (\d+) >>\nstream\n([^]*?)\nendstream/g)) {
    assert.equal(body.length, Number(length));
  }
  assert.ok(text.includes(JPEG.toString("latin1")));
});

test("the page follows the shape of each image", async () => {
  const boxes = async (...args) =>
    [...(await read(...args)).matchAll(/MediaBox \[0 0 (\S+) (\S+)\]/g)].map((m) => m.slice(1).join(" × "));
  assert.deepEqual(await boxes([image, { ...image, turn: 6 }], { paper: [612, 792] }), ["792 × 612", "612 × 792"]);
  assert.deepEqual(await boxes([image, { ...image, turn: 8 }], {}), ["225 × 15", "15 × 225"]);
  assert.deepEqual(await boxes([{ ...image, width: 100000 }], {}), ["14400 × 2.88"]);
});
