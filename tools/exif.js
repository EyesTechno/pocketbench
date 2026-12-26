// Reads the data that a camera writes in a photo (Exif, which has the structure of a TIFF file).
const SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
const NAMES = { 0x010e: "description", 0x010f: "make", 0x0110: "model", 0x0112: "turn", 0x0131: "software", 0x0132: "changed", 0x013b: "author", 0x8298: "copyright", 0x9003: "taken", 0x9286: "comment", 0x927c: "maker", 0xa430: "owner", 0xa431: "serial", 0xa434: "lens", 0xa435: "lensSerial" };

// The damaged parts are left out: a photo can come from anywhere.
export function readExif(bytes) {
  const found = {}, order = String.fromCharCode(bytes[0], bytes[1]);
  if (bytes.length < 8 || (order !== "II" && order !== "MM")) return found;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), little = order === "II", seen = new Set();
  const inside = (at, size) => at >= 0 && at + size <= bytes.length;
  const directory = (at, take) => {
    if (seen.has(at) || !inside(at, 2)) return 0;
    seen.add(at);
    const count = view.getUint16(at, little);
    for (let i = 0, e = at + 2; i < count && inside(e, 12); i++, e += 12) {
      const tag = view.getUint16(e, little), type = view.getUint16(e + 2, little), many = view.getUint32(e + 4, little), size = (SIZES[type] || 0) * many, from = size > 4 ? view.getUint32(e + 8, little) : e + 8;
      if (size && inside(from, size)) take(tag, type, many, from, size);
    }
    const next = at + 2 + count * 12;
    return inside(next, 4) ? view.getUint32(next, little) : 0;
  };
  const number = (type, at) => (type === 3 ? view.getUint16(at, little) : type === 4 ? view.getUint32(at, little) : type === 5 ? view.getUint32(at, little) / view.getUint32(at + 4, little) : NaN);
  const text = (from, size) => new TextDecoder().decode(bytes.subarray(from, from + Math.min(size, 2000))).replace(/\0[^]*$/, "").trim();
  let exif = 0, gps = 0;
  const main = (tag, type, many, from, size) => {
    if (tag === 0x8769) exif = number(type, from);
    else if (tag === 0x8825) gps = number(type, from);
    else if (tag === 0x0112) found.turn = number(type, from);
    else if (tag === 0x927c) found.maker = size;
    // The first 8 bytes of a comment say how it is written.
    else if (tag === 0x9286) { const comment = size > 8 && text(from + 8, size - 8); if (comment) found.comment = comment; }
    else if (NAMES[tag] && type === 2) { const value = text(from, size); if (value) found[NAMES[tag]] = value; }
  };
  const second = directory(view.getUint32(4, little), main);
  if (exif) directory(exif, main);
  if (second) directory(second, (tag) => { if (tag === 0x0201) found.thumbnail = true; });
  const place = {};
  if (gps) directory(gps, (tag, type, many, from, size) => { place[tag] = type === 2 ? text(from, size) : type === 5 ? Array.from({ length: Math.min(many, 3) }, (_, i) => number(5, from + i * 8)) : number(type, from); });
  const degrees = ([d, m = 0, s = 0]) => d + (m || 0) / 60 + (s || 0) / 3600;
  if (Array.isArray(place[2]) && Array.isArray(place[4])) {
    const latitude = degrees(place[2]) * (place[1] === "S" ? -1 : 1), longitude = degrees(place[4]) * (place[3] === "W" ? -1 : 1);
    if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) found.place = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  }
  return found;
}

// Only which way up the photo goes, without which it would lie on its side.
export const onlyTurn = (turn) => Uint8Array.of(77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0);
