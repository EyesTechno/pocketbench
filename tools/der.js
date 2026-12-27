// Certificates and keys are nested pieces: a tag, a length and the content (DER).
import { joinBytes } from "./bytes.js";

// The tags of the pieces.
export const TRUE_OR_FALSE = 1;
export const INTEGER = 2;
export const BITS = 3;
export const BYTES = 4;
export const NOTHING = 5;
export const OBJECT_ID = 6;
export const UTF8 = 12;
export const SHORT_DATE = 23;
export const UTF16 = 30;
export const LIST = 0x30;

const broken = () => new Error("The piece is not whole.");

// The piece that starts at a place. It throws if it does not end before the limit.
export function read(bytes, at = 0, limit = bytes.length) {
  let start = at + 2;
  let length = bytes[at + 1];
  if (start > limit || (bytes[at] & 31) === 31) throw broken();
  // The length of a long piece takes several bytes, and the first one says how many.
  if (length > 127) {
    const count = length & 127;
    if (!count || count > 4 || start + count > limit) throw broken();
    length = 0;
    for (const byte of bytes.subarray(start, start + count)) length = length * 256 + byte;
    start += count;
  }
  if (start + length > limit) throw broken();
  return { tag: bytes[at], at, start, end: start + length, bytes };
}

export function children(node) {
  const list = [];
  let at = node.start;
  while (at < node.end) {
    const child = read(node.bytes, at, node.end);
    list.push(child);
    at = child.end;
  }
  return list;
}

export const content = (node) => node.bytes.subarray(node.start, node.end);
export const inside = (node) => read(node.bytes, node.start, node.end);
export const whole = (node) => node.bytes.subarray(node.at, node.end);

function writeLength(length) {
  if (length < 128) return [length];
  const bytes = [];
  for (let rest = length; rest; rest = Math.floor(rest / 256)) bytes.unshift(rest % 256);
  return [128 + bytes.length, ...bytes];
}

// A piece with all these bytes as its content.
export function write(tag, ...parts) {
  const bytes = joinBytes(parts);
  return joinBytes([[tag, ...writeLength(bytes.length)], bytes]);
}

const VERSION = 0xa0;

// The body of a certificate without its version, which old ones do not have.
export const withoutVersion = (parts) => (parts[0].tag === VERSION ? parts.slice(1) : parts);
