import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { fit } from "../tools/image-convert.js";
import { makePalette, reduce } from "../tools/palette.js";
import { smallPng } from "../tools/png-small.js";
import { zip } from "../tools/zip.js";

const bytes = async (blob) => Buffer.from(await blob.arrayBuffer());

test("fits an image in a box and never blurs a photo by growing it", () => {
  assert.deepEqual(fit(4000, 3000, 800, 0), [800, 600]);
  assert.deepEqual(fit(4000, 3000, 800, 300), [400, 300]);
  assert.deepEqual(fit(400, 300, 800, 0), [400, 300]);
  assert.deepEqual(fit(24, 24, 512, 0, true), [512, 512]);
  assert.deepEqual(fit(24, 24, 0, 0, true), [24, 24]);
  assert.deepEqual(fit(10000, 1, 10, 0), [10, 1]);
});

// Reads the PNG as the standard says, and returns the colors of its points.
async function decode(blob) {
  const file = await bytes(blob);
  const chunks = {};
  for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) {
    chunks[file.toString("latin1", at + 4, at + 8)] = file.subarray(at + 8, at + 8 + file.readUInt32BE(at));
  }
  const { IHDR, PLTE, tRNS = [], IDAT } = chunks;
  const width = IHDR.readUInt32BE(0);
  const height = IHDR.readUInt32BE(4);
  const bits = IHDR[8];
  const rows = inflateSync(IDAT);
  const line = rows.length / height;
  return {
    bits,
    points: Array.from({ length: width * height }, (_, i) => {
      const x = i % width;
      const y = Math.floor(i / width);
      const color = (rows[y * line + 1 + ((x * bits) >> 3)] >> (8 - bits - ((x * bits) % 8))) & (2 ** bits - 1);
      return [...PLTE.subarray(color * 3, color * 3 + 3), tRNS[color] ?? 255];
    }),
  };
}

test("keeps every color of an image with 256 or fewer, also the transparent ones", async () => {
  for (const [colors, bits] of [
    [1, 1],
    [2, 1],
    [3, 2],
    [5, 4],
    [16, 4],
    [17, 8],
    [256, 8],
  ]) {
    const [width, height] = [23, 31];
    const pixels = Uint8ClampedArray.from(
      { length: width * height * 4 },
      (_, i) => [(i >> 2) % colors, 200, 7, ((i >> 2) % colors) % 3 ? 255 : 100][i % 4],
    );
    const image = await decode(await smallPng(pixels, width, height));
    assert.equal(image.bits, bits, `${colors}`);
    assert.deepEqual(image.points.flat(), [...pixels], `${colors}`);
  }
});

test("a photo with many colors stays close to the original", () => {
  const [width, height] = [200, 200];
  const pixels = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => {
    const x = (i >> 2) % width;
    const y = Math.floor((i >> 2) / width);
    return [x, y, (x + y) / 2, 255][i % 4];
  });
  const { palette, drawn } = reduce(pixels, width, height);
  assert.ok(palette.length <= 256 && palette.length > 200);
  let error = 0;
  drawn.forEach((color, i) => {
    for (let part = 0; part < 3; part++) error += (palette[color][part] - pixels[i * 4 + part]) ** 2;
  });
  assert.ok(Math.sqrt(error / width / height / 3) < 8, `${Math.sqrt(error / width / height / 3)}`);
});

test("finds the main colors, the most used first", () => {
  const points = [...Array(70).fill([255, 0, 0, 255]), ...Array(30).fill([0, 0, 255, 255])].flat();
  assert.deepEqual(makePalette(Uint8ClampedArray.from(points), 5), [
    [255, 0, 0, 255, 70],
    [0, 0, 255, 255, 30],
  ]);
});

test("a ZIP gives each file its own name", async () => {
  const file = await bytes(
    zip(
      [
        { name: "a.png", bytes: Buffer.from("123456789") },
        { name: "A.png", bytes: Buffer.from("x") },
        { name: "../ñ", bytes: Buffer.from("") },
      ],
      new Date(2026, 11, 26, 13, 5, 8),
    ),
  );
  assert.equal(file.readUInt32LE(0), 0x04034b50);
  assert.equal(file.readUInt32LE(14), 0xcbf43926); // The CRC-32 of "123456789" in every description of it.
  assert.equal(file.readUInt16LE(12), (46 << 9) | (12 << 5) | 26);
  const names = [];
  for (
    let at = file.readUInt32LE(file.length - 6);
    file.readUInt32LE(at) === 0x02014b50;
    at += 46 + file.readUInt16LE(at + 28)
  ) {
    names.push(file.toString("utf8", at + 46, at + 46 + file.readUInt16LE(at + 28)));
  }
  assert.deepEqual(names, ["a.png", "A (2).png", ".._ñ"]);
});
