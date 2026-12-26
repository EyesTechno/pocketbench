// Writes a PDF from its objects. Like the programs of today, it groups the small ones and compresses them.
import { deflate } from "./bytes.js";
import { Name, Ref, Stream, Text } from "./pdf-values.js";

const PACK = 100; // Objects that go together.
const OFFSET_BYTES = 4;

const toBytes = (text) => Uint8Array.from(text, (character) => character.charCodeAt(0));

// The signs that would end a name, and what is not ASCII.
const writeName = (text) =>
  `/${text.replace(/[^!-~]|[()<>[\]{}/%#]/g, (sign) => `#${sign.charCodeAt(0).toString(16).padStart(2, "0")}`)}`;

// Without exponents, which a PDF does not have.
function writeNumber(number) {
  const text = String(number);
  return text.includes("e") ? number.toFixed(10) : text;
}

function writeValue(value) {
  if (typeof value === "number") return writeNumber(value);
  if (value instanceof Name) return writeName(value.text);
  if (value instanceof Text) return `(${value.bytes.replace(/[\\()]/g, "\\$&").replace(/\r/g, "\\r")})`;
  if (value instanceof Ref) return `${value.id} 0 R`;
  if (Array.isArray(value)) return `[${value.map(writeValue).join(" ")}]`;
  if (value instanceof Map) {
    const pairs = [...value].filter(([, inside]) => inside !== null && inside !== undefined);
    return `<<${pairs.map(([name, inside]) => `${writeName(name)} ${writeValue(inside)}`).join("")}>>`;
  }
  return String(value ?? null);
}

// The objects of a new document. Their numbers start at 1.
export class Objects {
  constructor() {
    this.values = [];
  }

  // A place for an object that others need to point at before it is ready.
  reserve() {
    this.values.push(null);
    return new Ref(this.values.length);
  }

  set(ref, value) {
    this.values[ref.id - 1] = value;
  }

  add(value) {
    const ref = this.reserve();
    this.set(ref, value);
    return ref;
  }
}

async function compress(dict, bytes) {
  return new Stream(new Map([...dict, ["Filter", new Name("FlateDecode")]]), await deflate(bytes));
}

// Several objects in one: their numbers and where each one starts, and then all of them.
function pack(entries) {
  const texts = entries.map(({ value }) => writeValue(value));
  let at = 0;
  const starts = texts.map((text, i) => {
    const start = `${entries[i].id} ${at}`;
    at += text.length + 1;
    return start;
  });
  const heading = `${starts.join(" ")}\n`;
  const dict = [
    ["Type", new Name("ObjStm")],
    ["N", entries.length],
    ["First", heading.length],
  ];
  return compress(dict, toBytes(heading + texts.join("\n")));
}

// A row of bytes for each object: whether it is alone (1) or inside another (2), where, and its place inside.
function writeRows(places) {
  const rows = new Uint8Array(places.length * (OFFSET_BYTES + 3));
  const view = new DataView(rows.buffer);
  places.forEach(({ type, at, index = 0 }, i) => {
    const start = i * (OFFSET_BYTES + 3);
    view.setUint8(start, type);
    view.setUint32(start + 1, at);
    view.setUint16(start + 1 + OFFSET_BYTES, index);
  });
  return rows;
}

// Puts the objects one after another, and remembers where each one is.
class FileParts {
  constructor(version) {
    this.parts = [];
    this.size = 0;
    this.places = [{ type: 0, at: 0, index: 65535 }];
    this.add(toBytes(`%PDF-${version}\n%`), Uint8Array.of(226, 227, 207, 211), toBytes("\n"));
  }

  add(...pieces) {
    this.parts.push(...pieces);
    for (const { length } of pieces) this.size += length;
  }

  addStream(id, { dict, bytes }) {
    this.places[id] = { type: 1, at: this.size };
    const head = writeValue(new Map([...dict, ["Length", bytes.length]]));
    this.add(toBytes(`${id} 0 obj\n${head}\nstream\n`), bytes, toBytes("\nendstream\nendobj\n"));
  }

  async addPack(id, entries) {
    this.addStream(id, await pack(entries));
    for (const [index, entry] of entries.entries()) this.places[entry.id] = { type: 2, at: id, index };
  }

  // The index is one more object, and has its own place in it.
  async addIndex(id, start) {
    const at = this.size;
    this.places[id] = { type: 1, at };
    const fileId = new Text(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
    const dict = [
      ["Type", new Name("XRef")],
      ["Size", this.places.length],
      ["W", [1, OFFSET_BYTES, 2]],
      ["ID", [fileId, fileId]],
      ...start,
    ];
    this.addStream(id, await compress(dict, writeRows(this.places)));
    this.add(toBytes(`startxref\n${at}\n%%EOF\n`));
  }
}

// `start` has what goes at the end of the file: Root and Info.
export async function writePdf(objects, start, version) {
  const file = new FileParts(version);
  const small = [];
  objects.values.forEach((value, i) => {
    if (value instanceof Stream) file.addStream(i + 1, value);
    else small.push({ id: i + 1, value });
  });
  let nextId = objects.values.length + 1;
  for (let first = 0; first < small.length; first += PACK) {
    await file.addPack(nextId, small.slice(first, first + PACK));
    nextId++;
  }
  await file.addIndex(nextId, start);
  return new Blob(file.parts, { type: "application/pdf" });
}
