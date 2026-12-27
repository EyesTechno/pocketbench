// Finds where each part of a gzip ends, because a browser only opens one at a time. Some logs have several parts, and
// so do the files of bgzip: https://www.rfc-editor.org/rfc/rfc1952
//
// Only the end of its compressed data says it, so this follows them (https://www.rfc-editor.org/rfc/rfc1951) without
// writing what they mean.

const HEADER_BYTES = 10;
const TRAILER_BYTES = 8; // Its CRC-32 and its size.
const DEFLATE = 8;
const HAS = { checksum: 2, extra: 4, name: 8, comment: 16 };

const STORED = 0;
const FIXED = 1;
const DYNAMIC = 2;

const END_OF_BLOCK = 256;
// How many bits follow each symbol for a length, from 257, and each one for a distance.
const LENGTH_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCE_BITS = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];

// The lengths of the codes come in this order.
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const REPEAT_LAST = 16;
// After these symbols, how many bits say the times and what to add to them.
const REPEATS = { 16: [2, 3], 17: [3, 3], 18: [7, 11] };

const damaged = () => new Error("damaged gzip");

class BitReader {
  constructor(bytes, start) {
    this.bytes = bytes;
    this.byte = start;
    this.bit = 0;
  }

  // Up to 16 bits, without moving. After the end there are zeros, and skip() complains.
  peek(count) {
    const { bytes, byte } = this;
    const next = bytes[byte] | (bytes[byte + 1] << 8) | (bytes[byte + 2] << 16);
    return (next >> this.bit) & ((1 << count) - 1);
  }

  skip(count) {
    const bits = this.bit + count;
    this.byte += bits >> 3;
    this.bit = bits & 7;
    if (this.byte + (this.bit ? 1 : 0) > this.bytes.length) throw damaged();
  }

  take(count) {
    const value = this.peek(count);
    this.skip(count);
    return value;
  }

  skipToNextByte() {
    if (this.bit) this.skip(8 - this.bit);
  }
}

function reverseBits(code, length) {
  let reversed = 0;
  for (let i = 0; i < length; i++) reversed |= ((code >> i) & 1) << (length - 1 - i);
  return reversed;
}

// Which symbol each group of bits starts with, from the length of the code of each symbol. An entry has the symbol and
// then four bits for the length, or 0 if no code starts like that.
function createTable(lengths) {
  const longest = Math.max(...lengths);
  const table = new Uint16Array(1 << longest);
  let code = 0;
  for (let length = 1; length <= longest; length++) {
    code <<= 1;
    for (let symbol = 0; symbol < lengths.length; symbol++) {
      if (lengths[symbol] !== length) continue;
      const entry = (symbol << 4) | length;
      for (let i = reverseBits(code, length); i < table.length; i += 1 << length) table[i] = entry;
      code++;
    }
  }
  return { table, longest };
}

function readSymbol(reader, { table, longest }) {
  const entry = table[reader.peek(longest)];
  if (!entry) throw damaged();
  reader.skip(entry & 15);
  return entry >> 4;
}

const FIXED_LENGTHS = Array.from({ length: 288 }, (_, symbol) => {
  if (symbol < 144) return 8;
  if (symbol < 256) return 9;
  return symbol < 280 ? 7 : 8;
});

const createFixedTables = () => ({
  symbols: createTable(FIXED_LENGTHS),
  distances: createTable(Array(30).fill(5)),
});

function readTables(reader) {
  const symbolCount = reader.take(5) + 257;
  const distanceCount = reader.take(5) + 1;
  const orderCount = reader.take(4) + 4;
  const ofLengths = Array(ORDER.length).fill(0);
  for (const place of ORDER.slice(0, orderCount)) ofLengths[place] = reader.take(3);
  const table = createTable(ofLengths);
  const lengths = [];
  while (lengths.length < symbolCount + distanceCount) {
    const symbol = readSymbol(reader, table);
    if (symbol < REPEAT_LAST) {
      lengths.push(symbol);
      continue;
    }
    const [bits, least] = REPEATS[symbol];
    const length = symbol === REPEAT_LAST ? lengths.at(-1) : 0;
    lengths.push(...Array(reader.take(bits) + least).fill(length));
  }
  return {
    symbols: createTable(lengths.slice(0, symbolCount)),
    distances: createTable(lengths.slice(symbolCount)),
  };
}

function skipCompressedBlock(reader, { symbols, distances }) {
  for (;;) {
    const symbol = readSymbol(reader, symbols);
    if (symbol === END_OF_BLOCK) return;
    if (symbol < END_OF_BLOCK) continue;
    reader.skip(LENGTH_BITS[symbol - END_OF_BLOCK - 1]);
    reader.skip(DISTANCE_BITS[readSymbol(reader, distances)]);
  }
}

function skipStoredBlock(reader) {
  reader.skipToNextByte();
  const size = reader.take(16);
  reader.skip(16); // The size again, with its bits the other way round.
  reader.skip(size * 8);
}

function skipBlocks(reader) {
  let isLast = false;
  while (!isLast) {
    isLast = reader.take(1) === 1;
    const kind = reader.take(2);
    if (kind === STORED) skipStoredBlock(reader);
    else if (kind === FIXED) skipCompressedBlock(reader, createFixedTables());
    else if (kind === DYNAMIC) skipCompressedBlock(reader, readTables(reader));
    else throw damaged();
  }
}

function skipHeader(bytes, start) {
  const [first, second, method, flags] = bytes.subarray(start, start + HEADER_BYTES);
  const isCut = bytes.length - start < HEADER_BYTES + TRAILER_BYTES;
  if (isCut || first !== 0x1f || second !== 0x8b || method !== DEFLATE) throw damaged();
  let at = start + HEADER_BYTES;
  if (flags & HAS.extra) at += 2 + bytes[at] + bytes[at + 1] * 256;
  for (const text of [HAS.name, HAS.comment]) {
    if (!(flags & text)) continue;
    const end = bytes.indexOf(0, at);
    if (end < 0) throw damaged();
    at = end + 1;
  }
  return flags & HAS.checksum ? at + 2 : at;
}

function findEnd(bytes, start) {
  const reader = new BitReader(bytes, skipHeader(bytes, start));
  skipBlocks(reader);
  reader.skipToNextByte();
  reader.skip(TRAILER_BYTES * 8);
  return reader.byte;
}

// Gives the bytes of each part, one after another. Throws if what comes next is not one.
export function* splitGzip(bytes) {
  let start = 0;
  while (start < bytes.length) {
    const end = findEnd(bytes, start);
    yield bytes.subarray(start, end);
    start = end;
  }
}
