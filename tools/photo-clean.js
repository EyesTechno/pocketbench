// Takes the hidden data out of a photo without touching the picture.
// Each function returns { parts, blocks, exif }: what stays, what goes away and what the camera wrote. Or throws
// "damaged".
import { onlyTurn, readExif } from "./exif.js";
import { crc32 } from "./rolling.js";

const startsWith = (bytes, at, text) => [...text].every((character, i) => bytes[at + i] === character.charCodeAt(0));
const readName = (bytes, at) => String.fromCharCode(...bytes.subarray(at, at + 4));
const damaged = () => new Error("damaged");
const isTurned = (exif) => exif.turn > 1 && exif.turn <= 8;

const JPEG_END = 0xd9;
const JPEG_PICTURE = 0xda;
const JPEG_COMMENT = 0xfe;
const JPEG_JFIF = 0xe0;
const JPEG_EXIF = 0xe1;
const JPEG_IPTC = 0xed;
const JPEG_LAST_APP = 0xef;
// The blocks for programs without which the photo would not look the same.
const JPEG_NEEDED = { [JPEG_JFIF]: "JFIF\0", 0xe2: "ICC_PROFILE\0", 0xee: "Adobe" };

const isRestart = (mark) => mark >= 0xd0 && mark <= 0xd7;

// The kind of a block that has nothing to do with the picture. Undefined for the others.
function hiddenKind(bytes, mark, body) {
  if (mark === JPEG_EXIF) return startsWith(bytes, body, "Exif\0\0") ? "exif" : "xmp";
  if (mark === JPEG_IPTC) return "iptc";
  if (mark === JPEG_COMMENT) return "comment";
  const isForPrograms = mark >= JPEG_JFIF && mark <= JPEG_LAST_APP;
  const isNeeded = JPEG_NEEDED[mark] && startsWith(bytes, body, JPEG_NEEDED[mark]);
  if (isForPrograms && !isNeeded) return "other";
}

// The picture itself goes on until a mark that is not part of it.
function pictureEnd(bytes, start) {
  let at = start;
  while (at < bytes.length) {
    const isMark = bytes[at] === 0xff && bytes[at + 1] !== 0 && !isRestart(bytes[at + 1]);
    if (isMark) break;
    at++;
  }
  return at;
}

function jpeg(bytes) {
  const end = Uint8Array.of(0xff, JPEG_END);
  const parts = [bytes.subarray(0, 2)];
  const blocks = [];
  let exif = {};
  let afterJfif = 1;
  let at = 2;
  for (;;) {
    const start = at;
    if (bytes[at] !== 0xff) throw damaged();
    while (bytes[at] === 0xff) at++;
    const mark = bytes[at++];
    if (!mark) throw damaged();
    if (mark === JPEG_END) break;
    if (mark === 1 || isRestart(mark)) {
      parts.push(bytes.subarray(start, at));
      continue;
    }
    const size = (bytes[at] << 8) | bytes[at + 1];
    const body = at + 2;
    if (!(size >= 2) || at + size > bytes.length) throw damaged();
    at += size;
    if (mark === JPEG_PICTURE) at = pictureEnd(bytes, at);
    const kind = hiddenKind(bytes, mark, body);
    if (kind) {
      blocks.push({ kind, size });
      if (kind === "exif") exif = { ...readExif(bytes.subarray(body + 6, at)), ...exif };
      continue;
    }
    parts.push(bytes.subarray(start, at));
    if (mark === JPEG_JFIF) afterJfif = parts.length;
    // Some programs cut the last two bytes.
    if (mark === JPEG_PICTURE && at >= bytes.length) break;
  }
  parts.push(end);
  if (at < bytes.length) blocks.push({ kind: "after", size: bytes.length - at });
  if (isTurned(exif)) {
    const head = Uint8Array.of(0xff, JPEG_EXIF, 0, 34, ...new TextEncoder().encode("Exif\0\0"));
    parts.splice(afterJfif, 0, head, onlyTurn(exif.turn));
  }
  return { parts, blocks, exif };
}

const PNG_NEEDED = new Set(
  "IHDR PLTE IDAT IEND tRNS gAMA cHRM sRGB iCCP sBIT bKGD pHYs cICP mDCV cLLI hIST sPLT acTL fcTL fdAT".split(" "),
);

// The title of a text, such as "Software".
function pngTitle(bytes, name, at, end) {
  if (!/^(tEXt|zTXt|iTXt)$/.test(name)) return;
  const start = bytes.subarray(at, Math.min(end, at + 79));
  return new TextDecoder("latin1").decode(start).split("\0")[0];
}

function pngKind(name, title) {
  if (name === "eXIf") return "exif";
  if (title === "XML:com.adobe.xmp") return "xmp";
  if (title) return "text";
  return name === "tIME" ? "time" : "other";
}

// A piece of PNG that only says which way up the photo goes.
function pngTurn(turn) {
  const data = onlyTurn(turn);
  const chunk = new Uint8Array(data.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(new TextEncoder().encode("eXIf"), 4);
  chunk.set(data, 8);
  const crc = crc32();
  crc.add(chunk.subarray(4, data.length + 8));
  view.setUint32(data.length + 8, parseInt(crc.end(), 16));
  return chunk;
}

function png(bytes) {
  const parts = [bytes.subarray(0, 8)];
  const blocks = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let exif = {};
  let name;
  let at = 8;
  // Each piece has its size, its name, its data and a checksum of 4 bytes.
  while (name !== "IEND") {
    if (at + 12 > bytes.length) throw damaged();
    const size = view.getUint32(at) + 12;
    const end = at + size;
    if (end > bytes.length) throw damaged();
    name = readName(bytes, at + 4);
    if (PNG_NEEDED.has(name)) {
      parts.push(bytes.subarray(at, end));
    } else {
      if (name === "eXIf") exif = readExif(bytes.subarray(at + 8, end - 4));
      const title = pngTitle(bytes, name, at + 8, end - 4);
      blocks.push({ kind: pngKind(name, title), size, title });
    }
    at = end;
  }
  if (at < bytes.length) blocks.push({ kind: "after", size: bytes.length - at });
  if (isTurned(exif)) parts.splice(2, 0, pngTurn(exif.turn)); // After IHDR.
  return { parts, blocks, exif };
}

const WEBP_HEAD = "VP8X";
const WEBP_NEEDED = new Set([WEBP_HEAD, "VP8 ", "VP8L", "ALPH", "ANIM", "ANMF", "ICCP"]);
const WEBP_KINDS = { EXIF: "exif", "XMP ": "xmp" };
// The bits of the head that say that there is Exif or XMP.
const WEBP_HAS_EXIF = 8;
const WEBP_HAS_XMP = 4;

function webp(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const kept = [];
  const blocks = [];
  const end = Math.min(bytes.length, view.getUint32(4, true) + 8);
  let exif = {};
  let head;
  let at = 12;
  while (at + 8 <= end) {
    const name = readName(bytes, at);
    const body = at + 8;
    const size = view.getUint32(at + 4, true);
    const next = body + size + (size & 1);
    if (body + size > bytes.length) throw damaged();
    if (WEBP_NEEDED.has(name)) {
      const part = bytes.slice(at, next);
      if (name === WEBP_HEAD) {
        head = part;
        head[8] &= ~(WEBP_HAS_EXIF | WEBP_HAS_XMP);
      }
      kept.push(part);
    } else {
      const extra = startsWith(bytes, body, "Exif\0\0") ? 6 : 0;
      if (name === "EXIF") exif = readExif(bytes.subarray(body + extra, body + size));
      blocks.push({ kind: WEBP_KINDS[name] || "other", size: size + 8 });
    }
    at = next;
  }
  if (end < bytes.length) blocks.push({ kind: "after", size: bytes.length - end });
  if (head && isTurned(exif)) {
    head[8] |= WEBP_HAS_EXIF;
    const data = onlyTurn(exif.turn);
    kept.push(Uint8Array.of(...new TextEncoder().encode("EXIF"), data.length, 0, 0, 0), data);
  }
  const start = bytes.slice(0, 12);
  const size = kept.reduce((total, part) => total + part.length, 4);
  new DataView(start.buffer).setUint32(4, size, true);
  return { parts: [start, ...kept], blocks, exif };
}

export const cleaners = { "image/jpeg": jpeg, "image/png": png, "image/webp": webp };
