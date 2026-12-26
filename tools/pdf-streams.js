// Opens the compressed parts of a PDF that say where its objects are. The rest are copied without opening them.
import { readBytes } from "./bytes.js";
import { Damaged, Name } from "./pdf-values.js";

const PNG_FILTERS = 10; // From this number on, each row says how it was written.

// Some programs leave something after the end, which the browser does not like, but by then everything has come out.
async function inflate(bytes) {
  const pieces = [];
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pieces.push(value);
    }
  } catch {
    if (!pieces.length) throw new Damaged("A stream cannot be opened");
  }
  return readBytes(new Blob(pieces));
}

// https://www.w3.org/TR/png/#9Filter-type-4-Paeth
function paeth(left, above, corner) {
  const guess = left + above - corner;
  const [toLeft, toAbove, toCorner] = [left, above, corner].map((value) => Math.abs(guess - value));
  if (toLeft <= toAbove && toLeft <= toCorner) return left;
  return toAbove <= toCorner ? above : corner;
}

const PREDICTIONS = [() => 0, (left) => left, (left, above) => above, (left, above) => (left + above) >> 1, paeth];

// Undoes the filters of PNG, where each byte is what changes from the ones around it.
function undoFilters(bytes, columns, size) {
  const width = Math.ceil((columns * size) / 8);
  const step = Math.max(1, size >> 3);
  const count = Math.ceil(bytes.length / (width + 1));
  const rows = new Uint8Array(count * width);
  for (let y = 0; y < count; y++) {
    const predict = PREDICTIONS[bytes[y * (width + 1)]];
    if (!predict) throw new Damaged("A stream has an unknown filter");
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const left = x >= step ? rows[at - step] : 0;
      const above = y ? rows[at - width] : 0;
      const corner = y && x >= step ? rows[at - width - step] : 0;
      rows[at] = bytes[y * (width + 1) + 1 + x] + predict(left, above, corner);
    }
  }
  return rows;
}

// The content of a stream. `get` follows the values that point at others.
export async function readStream({ dict, bytes }, get) {
  const filters = [get(dict.get("Filter")) ?? []].flat().map(get);
  const settings = [get(dict.get("DecodeParms")) ?? []].flat().map(get);
  if (!filters.length) return bytes;
  if (filters.length > 1 || !(filters[0] instanceof Name) || !/^(FlateDecode|Fl)$/.test(filters[0].text)) {
    throw new Damaged("Its objects are compressed in an unknown way");
  }
  const open = await inflate(bytes);
  const number = (name, usual) => get(settings[0]?.get(name)) ?? usual;
  if (number("Predictor", 1) < PNG_FILTERS) return open;
  return undoFilters(open, number("Columns", 1), number("Colors", 1) * number("BitsPerComponent", 8));
}
