// Conversions between bytes and text shared by several tools.
export const utf8 = (text) => new TextEncoder().encode(text);
export const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

// Whole groups of three bytes, so that a file of several megabytes does not take long.
const PIECE = 24576;

export function toBase64(bytes) {
  let text = "";
  for (let at = 0; at < bytes.length; at += PIECE) {
    text += btoa(String.fromCharCode(...bytes.subarray(at, at + PIECE)));
  }
  return text;
}

// The variant for addresses and tokens, without + / and =.
export const toBase64Url = (bytes) => toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// Also reads the URL variant and ignores white space. Throws if the text is not Base64.
export function fromBase64(text) {
  const raw = atob(text.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export function joinBytes(parts) {
  const bytes = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

// The bits of a number written in bytes, without the zeros in front.
export function countBits(number) {
  const first = number.findIndex((byte) => byte);
  return first < 0 ? 0 : (number.length - first) * 8 - Math.clz32(number[first]) + 24;
}

// The bytes of a file, a blob or an answer.
export const readBytes = async (source) => new Uint8Array(await source.arrayBuffer());

export function deflate(bytes) {
  return readBytes(new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))));
}

// The hash of some bytes, as bytes. `algorithm` is a name such as SHA-256.
export const digest = async (algorithm, bytes) => new Uint8Array(await crypto.subtle.digest(algorithm, bytes));
