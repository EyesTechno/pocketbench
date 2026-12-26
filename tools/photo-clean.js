// Takes the hidden data out of a photo without touching the picture. Each function returns { parts, blocks, exif } or throws "damaged".
import { readExif, onlyTurn } from "./exif.js";
import { crc32 } from "./rolling.js";

const starts = (bytes, at, text) => [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));
const damaged = () => new Error("damaged");
const turned = (exif) => exif.turn > 1 && exif.turn <= 8;

function jpeg(bytes) {
  const parts = [bytes.subarray(0, 2)], blocks = [], add = (kind, size) => blocks.push({ kind, size });
  let at = 2, exif = {}, place = 1;
  for (;;) {
    const start = at;
    if (bytes[at] !== 0xff) throw damaged();
    while (bytes[at] === 0xff) at++;
    const mark = bytes[at++];
    if (mark === undefined || mark === 0) throw damaged();
    if (mark === 0xd9) { parts.push(Uint8Array.of(0xff, 0xd9)); break; }
    if (mark === 1 || (mark >= 0xd0 && mark <= 0xd7)) { parts.push(bytes.subarray(start, at)); continue; }
    const size = (bytes[at] << 8) | bytes[at + 1], body = at + 2;
    if (!(size >= 2) || at + size > bytes.length) throw damaged();
    at += size;
    if (mark === 0xda) {
      // The picture itself goes on until a mark that is not part of it.
      while (at < bytes.length && !(bytes[at] === 0xff && bytes[at + 1] !== 0 && !(bytes[at + 1] >= 0xd0 && bytes[at + 1] <= 0xd7))) at++;
      parts.push(bytes.subarray(start, at));
      // Some programs cut the last two bytes.
      if (at >= bytes.length) { parts.push(Uint8Array.of(0xff, 0xd9)); break; }
      continue;
    }
    if (mark === 0xe1 && starts(bytes, body, "Exif\0\0")) { exif = { ...readExif(bytes.subarray(body + 6, at)), ...exif }; add("exif", size); }
    else if (mark === 0xe1) add("xmp", size);
    else if (mark === 0xed) add("iptc", size);
    else if (mark === 0xfe) add("comment", size);
    else if (mark >= 0xe0 && mark <= 0xef && !(mark === 0xe0 && starts(bytes, body, "JFIF\0")) && !(mark === 0xe2 && starts(bytes, body, "ICC_PROFILE\0")) && !(mark === 0xee && starts(bytes, body, "Adobe"))) add("other", size);
    else { parts.push(bytes.subarray(start, at)); if (mark === 0xe0) place = parts.length; }
  }
  if (at < bytes.length) add("after", bytes.length - at);
  if (turned(exif)) parts.splice(place, 0, Uint8Array.of(0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0), onlyTurn(exif.turn));
  return { parts, blocks, exif };
}

const SHOWN = new Set("IHDR PLTE IDAT IEND tRNS gAMA cHRM sRGB iCCP sBIT bKGD pHYs cICP mDCV cLLI hIST sPLT acTL fcTL fdAT".split(" "));
function png(bytes) {
  const parts = [bytes.subarray(0, 8)], blocks = [], view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let at = 8, exif = {}, name;
  while (name !== "IEND") {
    if (at + 12 > bytes.length) throw damaged();
    const size = view.getUint32(at), end = at + 12 + size;
    name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (end > bytes.length) throw damaged();
    if (SHOWN.has(name)) parts.push(bytes.subarray(at, end));
    else {
      if (name === "eXIf") exif = readExif(bytes.subarray(at + 8, end - 4));
      const title = /^(tEXt|zTXt|iTXt)$/.test(name) && new TextDecoder("latin1").decode(bytes.subarray(at + 8, Math.min(end - 4, at + 87))).split("\0")[0];
      blocks.push({ kind: name === "eXIf" ? "exif" : title === "XML:com.adobe.xmp" ? "xmp" : title ? "text" : name === "tIME" ? "time" : "other", size: size + 12, title });
    }
    at = end;
  }
  if (at < bytes.length) blocks.push({ kind: "after", size: bytes.length - at });
  if (turned(exif)) {
    const chunk = new Uint8Array(38), crc = crc32();
    chunk.set([0, 0, 0, 26, 101, 88, 73, 102]); chunk.set(onlyTurn(exif.turn), 8);
    crc.add(chunk.subarray(4, 34));
    new DataView(chunk.buffer).setUint32(34, parseInt(crc.end(), 16));
    parts.splice(2, 0, chunk); // After IHDR.
  }
  return { parts, blocks, exif };
}

function webp(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), kept = [], blocks = [], end = Math.min(bytes.length, view.getUint32(4, true) + 8);
  let exif = {}, head;
  for (let at = 12; at + 8 <= end;) {
    const name = String.fromCharCode(...bytes.subarray(at, at + 4)), size = view.getUint32(at + 4, true), next = at + 8 + size + (size & 1);
    if (at + 8 + size > bytes.length) throw damaged();
    if (["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF", "ICCP"].includes(name)) {
      const part = bytes.slice(at, at + 8 + size + (size & 1));
      if (name === "VP8X") { head = part; head[8] &= ~12; }
      kept.push(part);
    } else {
      if (name === "EXIF") exif = readExif(bytes.subarray(at + 8 + (starts(bytes, at + 8, "Exif\0\0") ? 6 : 0), at + 8 + size));
      blocks.push({ kind: name === "EXIF" ? "exif" : name === "XMP " ? "xmp" : "other", size: size + 8 });
    }
    at = next;
  }
  if (end < bytes.length) blocks.push({ kind: "after", size: bytes.length - end });
  if (head && turned(exif)) { head[8] |= 8; kept.push(Uint8Array.of(69, 88, 73, 70, 26, 0, 0, 0), onlyTurn(exif.turn)); }
  const start = bytes.slice(0, 12);
  new DataView(start.buffer).setUint32(4, 4 + kept.reduce((n, part) => n + part.length, 0), true);
  return { parts: [start, ...kept], blocks, exif };
}

export const cleaners = { "image/jpeg": jpeg, "image/png": png, "image/webp": webp };
