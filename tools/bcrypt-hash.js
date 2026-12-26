// https://www.usenix.org/legacy/events/usenix99/provos/provos.pdf
import { Blowfish, repeatWords } from "./blowfish.js";

export const SALT_BYTES = 16;
export const MOST_BYTES = 72; // Of a password. The rest does not count.

const KEY_WORDS = 18;
const HASH_BYTES = 23; // The last byte is left out, as the first program did.
const TIMES = 64;
const REST_EVERY = 32; // Milliseconds of work before the page can move.
const MESSAGE = new TextEncoder().encode("OrpheanBeholderScryDoubt");

// It has its own Base64, with the same groups of six bits and another alphabet.
const DIGITS = "./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function encode(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [first, second = 0, third = 0] = bytes.subarray(i, i + 3);
    const group = (first << 16) | (second << 8) | third;
    for (const shift of [18, 12, 6, 0]) text += DIGITS[(group >> shift) & 63];
  }
  return text.slice(0, Math.ceil((bytes.length * 8) / 6));
}

export function decode(text, size) {
  const bytes = new Uint8Array(size);
  let bits = 0;
  let count = 0;
  let at = 0;
  for (const digit of text) {
    bits = ((bits << 6) | DIGITS.indexOf(digit)) & 0xffff;
    count += 6;
    if (count < 8) continue;
    count -= 8;
    bytes[at++] = bits >> count;
  }
  return bytes;
}

const rest = () => new Promise((done) => setTimeout(done));

// Returns the 31 characters of the hash. `password` and `salt` are bytes. `isStale` says whether to stop.
export async function bcrypt(password, salt, cost, isStale = () => false) {
  const key = repeatWords(Uint8Array.of(...password.subarray(0, MOST_BYTES), 0), KEY_WORDS);
  const saltKey = repeatWords(salt, KEY_WORDS);
  const cipher = new Blowfish();
  cipher.expand(key, repeatWords(salt, 4));
  let restedAt = performance.now();
  for (let i = 0; i < 2 ** cost; i++) {
    cipher.expand(key);
    cipher.expand(saltKey);
    if (performance.now() - restedAt < REST_EVERY) continue;
    await rest();
    if (isStale()) throw new Error("Replaced by a newer run");
    restedAt = performance.now();
  }
  const words = repeatWords(MESSAGE, MESSAGE.length / 4);
  for (let i = 0; i < TIMES; i++) {
    for (let at = 0; at < words.length; at += 2) cipher.encrypt(words, at);
  }
  const hash = Uint8Array.from({ length: HASH_BYTES }, (_, i) => words[i >> 2] >>> (24 - 8 * (i % 4)));
  return encode(hash);
}
