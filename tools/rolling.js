// MD5 and CRC-32 in pieces, so that a file of any size fits in memory. Each one has add(bytes) and end(), which returns hexadecimal.
const SHIFTS = [[7, 12, 17, 22], [5, 9, 14, 20], [4, 11, 16, 23], [6, 10, 15, 21]];
const SINES = Int32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));
const ORDER = Array.from({ length: 64 }, (_, i) => [i, 5 * i + 1, 3 * i + 5, 7 * i][i >> 4] % 16);
const TURNS = Array.from({ length: 64 }, (_, i) => SHIFTS[i >> 4][i % 4]);

export function md5() {
  const state = Int32Array.of(0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476), rest = new Uint8Array(64), words = new Int32Array(16);
  let size = 0, held = 0;
  const block = (bytes, at) => {
    for (let i = 0; i < 16; i++, at += 4) words[i] = bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24);
    let a = state[0], b = state[1], c = state[2], d = state[3];
    for (let i = 0; i < 64; i++) {
      const mix = i < 16 ? (b & c) | (~b & d) : i < 32 ? (d & b) | (~d & c) : i < 48 ? b ^ c ^ d : c ^ (b | ~d);
      const sum = (a + mix + SINES[i] + words[ORDER[i]]) | 0, turn = TURNS[i];
      a = d; d = c; c = b; b = (b + ((sum << turn) | (sum >>> (32 - turn)))) | 0;
    }
    state[0] += a; state[1] += b; state[2] += c; state[3] += d;
  };
  const add = (bytes) => {
    let at = 0;
    size += bytes.length;
    if (held) {
      at = Math.min(64 - held, bytes.length);
      rest.set(bytes.subarray(0, at), held); held += at;
      if (held < 64) return;
      block(rest, 0); held = 0;
    }
    for (; at + 64 <= bytes.length; at += 64) block(bytes, at);
    rest.set(bytes.subarray(at)); held = bytes.length - at;
  };
  const end = () => {
    const bits = BigInt(size) * 8n, tail = new Uint8Array(((held + 8) >> 6 ? 128 : 64) - held);
    tail[0] = 128;
    new DataView(tail.buffer).setBigUint64(tail.length - 8, bits, true);
    add(tail);
    return Array.from(new Uint8Array(state.buffer), (b) => b.toString(16).padStart(2, "0")).join("");
  };
  return { add, end };
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n; });
export function crc32() {
  let crc = -1;
  return {
    add(bytes) { for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ TABLE[(crc ^ bytes[i]) & 255]; },
    end: () => (~crc >>> 0).toString(16).padStart(8, "0"),
  };
}

export async function hashInPieces(file, algorithm) {
  const hash = (algorithm === "MD5" ? md5 : crc32)(), PIECE = 2 ** 22;
  for (let at = 0; at < file.size; at += PIECE) hash.add(new Uint8Array(await file.slice(at, at + PIECE).arrayBuffer()));
  return hash.end();
}
