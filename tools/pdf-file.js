// The bytes of a PDF and where each of its objects is, to give them one by one.
import { readStream } from "./pdf-streams.js";
import { Damaged, Reader, Ref, Stream } from "./pdf-values.js";

export const isStream = (value) => value instanceof Stream;

export function typeOf(value) {
  const dict = isStream(value) ? value.dict : value;
  return dict instanceof Map ? dict.get("Type") : undefined;
}

export function find(bytes, text, from = 0, to = bytes.length) {
  const codes = Array.from(text, (character) => character.charCodeAt(0));
  for (let at = bytes.indexOf(codes[0], from); at >= 0 && at < to; at = bytes.indexOf(codes[0], at + 1)) {
    if (codes.every((code, i) => bytes[at + i] === code)) return at;
  }
  return -1;
}

export function findLast(bytes, text) {
  let last = -1;
  for (let at = find(bytes, text); at >= 0; at = find(bytes, text, at + 1)) last = at;
  return last;
}

// Checks "12 0 obj", and leaves the reader after it.
export function readHeading(reader, id) {
  const [number, version] = [reader.read(), reader.read()];
  return (id === undefined || number === id) && Number.isInteger(version) && reader.isWord("obj");
}

export class PdfFile {
  constructor(bytes) {
    this.bytes = bytes;
    this.places = new Map(); // Where each object is: { at } in the file, or { from } if it is inside another object.
    this.packs = new Map(); // The objects that have others inside, already open.
    this.trailer = new Map();
    this.values = new Map();
    this.changes = new Map();
    this.isStrict = true; // Whether an object that cannot be read is an error, or only something that is missing.
    this.isDamaged = false;
    this.isSearched = false; // Whether its index was wrong, so what is not there may have been lost.
  }

  get(value) {
    if (!(value instanceof Ref)) return value;
    const { id } = value;
    if (this.changes.has(id)) return this.changes.get(id);
    if (!this.values.has(id)) this.values.set(id, this.readObject(id));
    return this.values.get(id);
  }

  // Changes some values of a dictionary until forgetChanges(), and returns what to write in its place.
  change(value, changes) {
    const changed = new Map([...this.get(value), ...Object.entries(changes)]);
    if (!(value instanceof Ref)) return changed;
    this.changes.set(value.id, changed);
    return value;
  }

  forgetChanges() {
    this.changes.clear();
  }

  // A dictionary, a list or a number, or undefined if there is something else in its place.
  dict(value) {
    const found = this.get(value);
    return found instanceof Map ? found : undefined;
  }
  list(value) {
    const found = this.get(value);
    return Array.isArray(found) ? found : undefined;
  }

  readObject(id) {
    const place = this.places.get(id);
    if (!place) {
      if (this.isSearched) this.isDamaged = true;
      return null;
    }
    try {
      return this.readPlace(place, id);
    } catch (error) {
      if (this.isStrict || !(error instanceof Damaged)) throw error;
      this.isDamaged = true;
      return null;
    }
  }

  readPlace(place, id) {
    if (place.from === undefined) return this.readAt(place.at, id);
    const pack = this.packs.get(place.from);
    const at = pack?.starts.get(id);
    return at === undefined ? null : new Reader(pack.bytes, at).read();
  }

  readAt(at, id) {
    const reader = new Reader(this.bytes, at);
    if (!readHeading(reader, id)) throw new Damaged(`Object ${id} is not in its place`);
    const value = reader.read();
    return value instanceof Map && reader.isWord("stream") ? this.takeStream(value, reader.at) : value;
  }

  takeStream(dict, after) {
    const { bytes } = this;
    let start = after;
    if (bytes[start] === 13) start++;
    if (bytes[start] === 10) start++;
    const length = this.get(dict.get("Length"));
    if (Number.isInteger(length) && length >= 0) {
      const reader = new Reader(bytes, start + length);
      if (reader.isWord("endstream")) return new Stream(dict, bytes.subarray(start, start + length));
    }
    // The length is wrong, so it ends where it says so, before the line break.
    let end = find(bytes, "endstream", start);
    if (end < 0) throw new Damaged("A stream does not end");
    if (bytes[end - 1] === 10) end--;
    if (bytes[end - 1] === 13) end--;
    return new Stream(dict, bytes.subarray(start, Math.max(start, end)));
  }

  // The newest index comes first, so what is already known stays.
  addPlace(id, place) {
    if (!this.places.has(id)) this.places.set(id, place);
  }

  addTrailer(dict) {
    for (const [name, value] of dict) if (!this.trailer.has(name)) this.trailer.set(name, value);
  }

  // Opens an object that has others inside. It is compressed, so this is the only part that has to wait.
  async openPack(id) {
    const pack = this.get(new Ref(id));
    if (!isStream(pack)) throw new Damaged(`Object ${id} should have others inside`);
    const bytes = await readStream(pack, (value) => this.get(value));
    const reader = new Reader(bytes);
    const first = this.get(pack.dict.get("First"));
    const starts = new Map();
    for (let i = 0; i < this.get(pack.dict.get("N")); i++) {
      const [inside, at] = [reader.read(), reader.read()];
      starts.set(inside, first + at);
      this.addPlace(inside, { from: id });
    }
    this.packs.set(id, { bytes, starts });
  }
}
