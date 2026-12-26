// The ways to write a key that the browser holds.
import { toBase64 } from "./bytes.js";

// Between its two lines, in Base64.
export function writeArmor(type, bytes, width) {
  const lines = toBase64(bytes).match(new RegExp(`.{1,${width}}`, "g"));
  return `-----BEGIN ${type}-----\n${lines.join("\n")}\n-----END ${type}-----`;
}

// `format` is spki for a public key and pkcs8 for a private one.
export async function writePem(format, type, key) {
  return writeArmor(type, new Uint8Array(await crypto.subtle.exportKey(format, key)), 64);
}

export const writeJwk = (key) => crypto.subtle.exportKey("jwk", key);
