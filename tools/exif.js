// Reads the data that a camera writes in a photo (Exif, which has the structure of a TIFF file).

// The bytes of each type of value.
const SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

const NAMES = {
  0x010e: "description",
  0x010f: "make",
  0x0110: "model",
  0x0131: "software",
  0x0132: "changed",
  0x013b: "author",
  0x8298: "copyright",
  0x9003: "taken",
  0xa430: "owner",
  0xa431: "serial",
  0xa434: "lens",
  0xa435: "lensSerial",
};

const TEXT = 2; // The types of a value.
const SHORT = 3;
const LONG = 4;
const FRACTION = 5;
const SIGNED_FRACTION = 10; // Some phones write the place with these.

const TURN = 0x0112;
const THUMBNAIL = 0x0201;
const EXIF_DIRECTORY = 0x8769;
const GPS_DIRECTORY = 0x8825;
const MAKER = 0x927c;
const COMMENT = 0x9286;

const LATITUDE_SIDE = 1;
const LATITUDE = 2;
const LONGITUDE_SIDE = 3;
const LONGITUDE = 4;

const ENTRY = 12; // The bytes of an entry of a directory.
const MOST_TEXT = 2000;

// Reads values and directories. The damaged parts are left out: a photo can come from anywhere.
function createReader(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const isLittle = String.fromCharCode(bytes[0]) === "I";
  const seen = new Set();
  const isInside = (at, size) => at >= 0 && at + size <= bytes.length;
  const short = (at) => view.getUint16(at, isLittle);
  const long = (at) => view.getUint32(at, isLittle);
  const signed = (at) => view.getInt32(at, isLittle);

  function number(type, at) {
    if (type === SHORT) return short(at);
    if (type === LONG) return long(at);
    if (type === SIGNED_FRACTION) return signed(at) / signed(at + 4);
    return type === FRACTION ? long(at) / long(at + 4) : NaN;
  }

  function text(at, size) {
    const shown = bytes.subarray(at, at + Math.min(size, MOST_TEXT));
    return new TextDecoder()
      .decode(shown)
      .replace(/\0[^]*$/, "")
      .trim();
  }

  function entry(at) {
    const type = short(at + 2);
    const count = long(at + 4);
    const size = (SIZES[type] || 0) * count;
    // A value of up to 4 bytes is in the entry itself.
    return { tag: short(at), type, count, size, at: size > 4 ? long(at + 8) : at + 8 };
  }

  // The entries of a directory and where the next one is. The same directory is not read twice.
  function directory(start) {
    const entries = [];
    if (seen.has(start) || !isInside(start, 2)) return { entries, next: 0 };
    seen.add(start);
    const count = short(start);
    const end = start + 2 + count * ENTRY;
    for (let at = start + 2; at < end && isInside(at, ENTRY); at += ENTRY) {
      const found = entry(at);
      if (found.size && isInside(found.at, found.size)) entries.push(found);
    }
    return { entries, next: isInside(end, 4) ? long(end) : 0 };
  }

  return { long, number, text, directory };
}

// Adds what the entries of a main directory say to `found`.
function addEntries(entries, reader, found) {
  for (const { tag, type, at, size } of entries) {
    if (tag === TURN) {
      found.turn = reader.number(type, at);
    } else if (tag === MAKER) {
      found.maker = size;
    } else if (tag === COMMENT) {
      // Its first 8 bytes say how it is written.
      const comment = size > 8 && reader.text(at + 8, size - 8);
      if (comment) found.comment = comment;
    } else if (NAMES[tag] && type === TEXT) {
      const value = reader.text(at, size);
      if (value) found[NAMES[tag]] = value;
    }
  }
}

// The latitude and longitude, as "40.41680, -3.70380".
function readPlace(entries, reader) {
  const place = {};
  for (const { tag, type, count, at, size } of entries) {
    if (type === TEXT) place[tag] = reader.text(at, size);
    else if (type !== FRACTION && type !== SIGNED_FRACTION) place[tag] = reader.number(type, at);
    else place[tag] = Array.from({ length: Math.min(count, 3) }, (_, i) => reader.number(type, at + i * 8));
  }
  if (!Array.isArray(place[LATITUDE]) || !Array.isArray(place[LONGITUDE])) return;
  const toDegrees = ([degrees, minutes, seconds]) => degrees + (minutes || 0) / 60 + (seconds || 0) / 3600;
  const latitude = toDegrees(place[LATITUDE]) * (place[LATITUDE_SIDE] === "S" ? -1 : 1);
  const longitude = toDegrees(place[LONGITUDE]) * (place[LONGITUDE_SIDE] === "W" ? -1 : 1);
  if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) {
    return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  }
}

// The number of the last entry with this tag, which is where another directory starts.
function findDirectory(entries, tag, reader) {
  const entry = entries.findLast((other) => other.tag === tag);
  return entry ? reader.number(entry.type, entry.at) : 0;
}

export function readExif(bytes) {
  const found = {};
  const order = String.fromCharCode(bytes[0], bytes[1]);
  if (bytes.length < 8 || (order !== "II" && order !== "MM")) return found;
  const reader = createReader(bytes);

  const main = reader.directory(reader.long(4));
  addEntries(main.entries, reader, found);
  const exifStart = findDirectory(main.entries, EXIF_DIRECTORY, reader);
  const exif = exifStart ? reader.directory(exifStart).entries : [];
  addEntries(exif, reader, found);
  if (main.next && reader.directory(main.next).entries.some(({ tag }) => tag === THUMBNAIL)) found.thumbnail = true;

  const gpsStart = findDirectory([...main.entries, ...exif], GPS_DIRECTORY, reader);
  const place = gpsStart && readPlace(reader.directory(gpsStart).entries, reader);
  if (place) found.place = place;
  return found;
}

// Only which way up the photo goes, without which it would lie on its side.
export const onlyTurn = (turn) =>
  Uint8Array.of(77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0);
