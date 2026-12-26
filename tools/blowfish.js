// The cipher inside bcrypt. https://www.schneier.com/academic/archives/1994/09/description_of_a_new.html
const ROUNDS = 16;
const KEYS = ROUNDS + 2;
const BOX = 256; // There are four boxes of this size.
const WORDS = KEYS + 4 * BOX;

// arctan(1 / x) in whole numbers, with `one` as 1.
function arctan(x, one) {
  const square = x * x;
  let power = one / x;
  let sum = power;
  for (let i = 3n, sign = -1n; power; i += 2n, sign = -sign) {
    power /= square;
    sum += (sign * power) / i;
  }
  return sum;
}

let start;

// Blowfish starts with the first digits of pi after the point, so they are worked out instead of written here.
function readStart() {
  if (start) return start;
  const spare = 64n;
  const one = 1n << (BigInt(WORDS * 32) + spare);
  const pi = 4n * (4n * arctan(5n, one) - arctan(239n, one));
  const digits = ((pi - 3n * one) >> spare).toString(16).padStart(WORDS * 8, "0");
  start = Int32Array.from({ length: WORDS }, (_, i) => parseInt(digits.slice(i * 8, i * 8 + 8), 16));
  return start;
}

// The bytes over and over, as words of 32 bits.
export function repeatWords(bytes, count) {
  let at = 0;
  const next = () => bytes[at++ % bytes.length];
  return Int32Array.from({ length: count }, () => (next() << 24) | (next() << 16) | (next() << 8) | next());
}

export class Blowfish {
  constructor() {
    const words = readStart().slice();
    this.keys = words.subarray(0, KEYS);
    this.boxes = words.subarray(KEYS);
    this.words = words;
  }

  // Encrypts in place the two words of `block` from `at`.
  encrypt(block, at) {
    const { keys, boxes } = this;
    let left = block[at] ^ keys[0];
    let right = block[at + 1];
    for (let i = 1; i <= ROUNDS; i += 2) {
      right ^= mix(boxes, left) ^ keys[i];
      left ^= mix(boxes, right) ^ keys[i + 1];
    }
    block[at] = right ^ keys[ROUNDS + 1];
    block[at + 1] = left;
  }

  // Changes everything with a key of 18 words, and with a salt of 4 words if there is one.
  expand(key, salt) {
    const { keys, words } = this;
    for (let i = 0; i < KEYS; i++) keys[i] ^= key[i];
    const block = new Int32Array(2);
    for (let i = 0; i < WORDS; i += 2) {
      if (salt) {
        block[0] ^= salt[i % 4];
        block[1] ^= salt[(i + 1) % 4];
      }
      this.encrypt(block, 0);
      words[i] = block[0];
      words[i + 1] = block[1];
    }
  }
}

function mix(boxes, word) {
  const sum = (boxes[word >>> 24] + boxes[BOX + ((word >>> 16) & 255)]) ^ boxes[2 * BOX + ((word >>> 8) & 255)];
  return (sum + boxes[3 * BOX + (word & 255)]) | 0;
}
