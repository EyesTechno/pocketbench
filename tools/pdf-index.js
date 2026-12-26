// Finds where the objects of a PDF are: in its index or, when that is wrong, one by one.
import { find, findLast, isStream, readHeading, typeOf } from "./pdf-file.js";
import { readStream } from "./pdf-streams.js";
import { Damaged, isDigit, isName, isSpace, Reader, Ref } from "./pdf-values.js";

// Reads "0 6" and its six lines, "0000000017 00000 n", up to the trailer.
function readTable(file, reader) {
  while (!reader.isWord("trailer")) {
    const [first, count] = [reader.read(), reader.read()];
    if (!Number.isInteger(first) || !Number.isInteger(count)) throw new Damaged("The index is wrong");
    for (let id = first; id < first + count; id++) {
      const at = reader.read();
      reader.read();
      if (reader.isWord("n")) file.addPlace(id, { at });
      else if (reader.isWord("f")) file.addPlace(id, null);
      else throw new Damaged("The index is wrong");
    }
  }
  return reader.read();
}

const readNumber = (bytes) => bytes.reduce((sum, byte) => sum * 256 + byte, 0);

// Reads the index of the newer documents, which is a stream with a row of bytes for each object.
async function readIndex(file, at) {
  const stream = file.readAt(at);
  if (!isStream(stream) || !isName(stream.dict.get("Type"), "XRef")) throw new Damaged("There is no index");
  const { dict } = stream;
  const bytes = await readStream(stream, (value) => file.get(value));
  const widths = dict.get("W");
  const sections = dict.get("Index") ?? [0, dict.get("Size")];
  let next = 0;
  const readField = (width, usual) => {
    next += width;
    return width ? readNumber(bytes.subarray(next - width, next)) : usual;
  };
  for (let i = 0; i < sections.length; i += 2) {
    for (let id = sections[i]; id < sections[i] + sections[i + 1] && next < bytes.length; id++) {
      const [type, second] = [readField(widths[0], 1), readField(widths[1], 0)];
      readField(widths[2], 0);
      if (type === 1) file.addPlace(id, { at: second });
      else if (type === 2) file.addPlace(id, { from: second });
      else file.addPlace(id, null);
    }
  }
  return dict;
}

// Follows the indexes of the file, from the last one that was written to the first. Returns the numbers of the objects
// that have others inside.
export async function followIndexes(file) {
  const last = findLast(file.bytes, "startxref");
  if (last < 0) throw new Damaged("There is no index");
  const pending = [new Reader(file.bytes, last + "startxref".length).read()];
  const seen = new Set();
  while (pending.length) {
    const at = pending.shift();
    if (!Number.isInteger(at) || seen.has(at)) continue;
    seen.add(at);
    const reader = new Reader(file.bytes, at);
    const dict = reader.isWord("xref") ? readTable(file, reader) : await readIndex(file, at);
    file.addTrailer(dict);
    pending.push(dict.get("XRefStm"), dict.get("Prev"));
  }
  for (const [id, place] of file.places) {
    if (place?.at !== undefined && !readHeading(new Reader(file.bytes, place.at), id)) {
      throw new Damaged(`Object ${id} is not in its place`);
    }
  }
  const packs = Array.from(file.places.values(), (place) => place?.from);
  return new Set(packs.filter((id) => id !== undefined));
}

// Where "12 0 obj" starts, given the place of "obj", or -1.
function findHeading(bytes, end) {
  let at = end - 1;
  for (let part = 0; part < 2; part++) {
    if (!isSpace(bytes[at])) return -1;
    while (isSpace(bytes[at])) at--;
    if (!isDigit(bytes[at])) return -1;
    while (isDigit(bytes[at])) at--;
  }
  return at + 1;
}

// Without a good index, looks for the objects themselves, and returns the same. The last one with each number is the
// good one.
export async function searchObjects(file) {
  const { bytes } = file;
  for (let end = find(bytes, "obj"); end >= 0; end = find(bytes, "obj", end + 1)) {
    const at = findHeading(bytes, end);
    if (at >= 0) file.places.set(new Reader(bytes, at).read(), { at });
  }
  file.isStrict = false;
  const packs = [];
  for (const id of [...file.places.keys()].reverse()) {
    const value = file.get(new Ref(id));
    if (isName(typeOf(value), "XRef")) file.addTrailer(value.dict);
    if (isLock(value)) file.trailer.set("Encrypt", value);
    if (isName(typeOf(value), "ObjStm")) packs.push(id);
  }
  addTrailers(file);
  file.isSearched = true;
  file.isDamaged = false; // What nothing points at does not matter.
  file.values.clear();
  return packs;
}

// The last one that was written is the good one.
function addTrailers(file) {
  const readers = [];
  for (let at = find(file.bytes, "trailer"); at >= 0; at = find(file.bytes, "trailer", at + 1)) {
    readers.unshift(new Reader(file.bytes, at + "trailer".length));
  }
  for (const reader of readers) {
    try {
      file.addTrailer(reader.read());
    } catch {
      // Without it, the document starts at its Catalog.
    }
  }
}

// How a protected document says how to open it.
const isLock = (value) => value instanceof Map && value.has("O") && value.has("U") && value.has("P");
