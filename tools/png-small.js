import { crc32 } from "./rolling.js";
import { reduce } from "./palette.js";

function chunk(name, bytes) {
  const all = new Uint8Array(bytes.length + 12), view = new DataView(all.buffer), crc = crc32();
  view.setUint32(0, bytes.length);
  all.set(Array.from(name, (c) => c.charCodeAt(0)), 4); all.set(bytes, 8);
  crc.add(all.subarray(4, -4));
  view.setUint32(bytes.length + 8, parseInt(crc.end(), 16));
  return all;
}

// A PNG with 256 colors or fewer: a third of the size of the usual one, or less.
export async function smallPng(pixels, width, height) {
  const { palette, drawn } = reduce(pixels, width, height);
  // The colors with transparency go first, because their list can end early.
  const order = palette.map((_, i) => i).sort((a, b) => (palette[a][3] === 255) - (palette[b][3] === 255)), place = new Uint8Array(256);
  order.forEach((from, to) => { place[from] = to; });
  const bits = palette.length <= 2 ? 1 : palette.length <= 4 ? 2 : palette.length <= 16 ? 4 : 8, line = Math.ceil(width * bits / 8) + 1, rows = new Uint8Array(line * height);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) rows[y * line + 1 + ((x * bits) >> 3)] |= place[drawn[i]] << (8 - bits - ((x * bits) & 7));
  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, width); view.setUint32(4, height); head.set([bits, 3], 8);
  const alpha = order.map((i) => palette[i][3]).filter((a) => a < 255);
  const packed = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  return new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk("IHDR", head), chunk("PLTE", Uint8Array.from(order.flatMap((i) => palette[i].slice(0, 3)))), ...(alpha.length ? [chunk("tRNS", Uint8Array.from(alpha))] : []), chunk("IDAT", packed), chunk("IEND", new Uint8Array())], { type: "image/png" });
}
