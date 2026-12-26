import { toHex } from "./bytes.js";

// MD5 and CRC-32 in pieces, so that a file of any size fits in memory. Each one has add(bytes) and end(), which returns
// hexadecimal.

// MD5 works with blocks of 64 bytes, in four rounds of 16 steps.
const BLOCK = 64;
const START = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];

const SHIFTS = [
  [7, 12, 17, 22],
  [5, 9, 14, 20],
  [4, 11, 16, 23],
  [6, 10, 15, 21],
];

const SINES = Int32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));
const ORDER = Array.from({ length: 64 }, (_, i) => [i, 5 * i + 1, 3 * i + 5, 7 * i][i >> 4] % 16);
const TURNS = Array.from({ length: 64 }, (_, i) => SHIFTS[i >> 4][i % 4]);

function mix(step, b, c, d) {
  if (step < 16) return (b & c) | (~b & d);
  if (step < 32) return (d & b) | (~d & c);
  return step < 48 ? b ^ c ^ d : c ^ (b | ~d);
}

// Adds a block to the state.
function addBlock(state, words) {
  let a = state[0];
  let b = state[1];
  let c = state[2];
  let d = state[3];
  for (let i = 0; i < 64; i++) {
    const sum = (a + mix(i, b, c, d) + SINES[i] + words[ORDER[i]]) | 0;
    const turned = (sum << TURNS[i]) | (sum >>> (32 - TURNS[i]));
    a = d;
    d = c;
    c = b;
    b = (b + turned) | 0;
  }
  state[0] += a;
  state[1] += b;
  state[2] += c;
  state[3] += d;
}

export function md5() {
  const state = Int32Array.from(START);
  const words = new Int32Array(16);
  // The bytes that wait for the rest of their block.
  const waiting = new Uint8Array(BLOCK);
  let held = 0;
  let size = 0;

  const block = (bytes, start) => {
    for (let i = 0; i < 16; i++) {
      const at = start + i * 4;
      words[i] = bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24);
    }
    addBlock(state, words);
  };
  const add = (bytes) => {
    let at = 0;
    size += bytes.length;
    if (held) {
      at = Math.min(BLOCK - held, bytes.length);
      waiting.set(bytes.subarray(0, at), held);
      held += at;
      if (held < BLOCK) return;
      block(waiting, 0);
    }
    for (; at + BLOCK <= bytes.length; at += BLOCK) block(bytes, at);
    waiting.set(bytes.subarray(at));
    held = bytes.length - at;
  };
  // A one, zeros up to the end of a block, and the size in its last 8 bytes.
  const end = () => {
    const bits = BigInt(size) * 8n;
    const length = held + 8 < BLOCK ? BLOCK : 2 * BLOCK;
    const tail = new Uint8Array(length - held);
    tail[0] = 128;
    new DataView(tail.buffer).setBigUint64(tail.length - 8, bits, true);
    add(tail);
    return toHex(new Uint8Array(state.buffer));
  };
  return { add, end };
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

export function crc32() {
  let crc = -1;
  return {
    add(bytes) {
      for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 255];
    },
    end: () => (~crc >>> 0).toString(16).padStart(8, "0"),
  };
}

const PIECE = 2 ** 22;

export async function hashInPieces(file, algorithm) {
  const hash = algorithm === "MD5" ? md5() : crc32();
  for (let at = 0; at < file.size; at += PIECE) {
    hash.add(new Uint8Array(await file.slice(at, at + PIECE).arrayBuffer()));
  }
  return hash.end();
}
