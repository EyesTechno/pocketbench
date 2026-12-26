import { deflate, utf8 } from "./bytes.js";
import { reduce } from "./palette.js";
import { crc32 } from "./rolling.js";

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const WITH_PALETTE = 3;
const OPAQUE = 255;

// The size, the name, the content and a checksum.
function chunk(name, bytes) {
  const whole = new Uint8Array(bytes.length + 12);
  const view = new DataView(whole.buffer);
  const crc = crc32();
  view.setUint32(0, bytes.length);
  whole.set(utf8(name), 4);
  whole.set(bytes, 8);
  crc.add(whole.subarray(4, -4));
  view.setUint32(bytes.length + 8, parseInt(crc.end(), 16));
  return whole;
}

function header(width, height, bits) {
  const bytes = new Uint8Array(13);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  bytes.set([bits, WITH_PALETTE], 8);
  return bytes;
}

// How many bits each point needs for this many colors.
const bitsFor = (colors) => [1, 2, 4, 8].find((bits) => colors <= 2 ** bits);

// The points in rows, several in each byte. Each row starts with a zero: it does not depend on the one above.
function packRows(points, width, height, bits) {
  const length = Math.ceil((width * bits) / 8) + 1;
  const rows = new Uint8Array(length * height);
  for (let y = 0; y < height; y++) {
    const start = y * length + 1;
    for (let x = 0; x < width; x++) {
      const bit = x * bits;
      rows[start + (bit >> 3)] |= points[y * width + x] << (8 - bits - (bit & 7));
    }
  }
  return rows;
}

// A PNG with 256 colors or fewer: a third of the size of the usual one, or less.
export async function smallPng(pixels, width, height) {
  const { palette, drawn } = reduce(pixels, width, height);
  // The colors with transparency go first, because their list can end early.
  const isOpaque = ([, , , alpha]) => alpha === OPAQUE;
  const order = palette.map((_, i) => i).sort((a, b) => isOpaque(palette[a]) - isOpaque(palette[b]));
  const colors = order.map((i) => palette[i]);
  const places = new Uint8Array(256);
  order.forEach((from, to) => {
    places[from] = to;
  });
  const bits = bitsFor(colors.length);
  const rows = packRows(
    drawn.map((point) => places[point]),
    width,
    height,
    bits,
  );
  const alphas = colors.map(([, , , alpha]) => alpha).filter((alpha) => alpha < OPAQUE);
  const chunks = [
    chunk("IHDR", header(width, height, bits)),
    chunk("PLTE", Uint8Array.from(colors.flatMap((color) => color.slice(0, 3)))),
    ...(alphas.length ? [chunk("tRNS", Uint8Array.from(alphas))] : []),
    chunk("IDAT", await deflate(rows)),
    chunk("IEND", new Uint8Array()),
  ];
  return new Blob([Uint8Array.from(SIGNATURE), ...chunks], { type: "image/png" });
}
