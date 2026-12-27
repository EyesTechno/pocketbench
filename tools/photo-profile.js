// The profile of a JPEG, which says what its colors are: https://www.color.org/technotes/ICC-Technote-ProfileEmbedding.pdf
const NAME = "ICC_PROFILE\0";
const HEAD = 18; // The mark, the size, the name, the number of the piece and how many there are.
const COLORS = 16; // Where a profile says which colors it is for.

const readText = (bytes, start, size) => String.fromCharCode(...bytes.subarray(start, start + size));

// A piece of the profile, if the block from `at` to `end` has one: a long profile takes several blocks.
export function readPiece(bytes, at, end) {
  if (bytes[at + 1] !== 0xe2 || readText(bytes, at + 4, NAME.length) !== NAME) return undefined;
  return { number: bytes[at + 16], count: bytes[at + 17], bytes: bytes.subarray(at + HEAD, end) };
}

// The whole profile. Undefined without all its pieces, or if it is for other colors.
export function joinPieces(pieces, isGray) {
  const sorted = pieces.toSorted((a, b) => a.number - b.number);
  if (!sorted.length || sorted.some(({ number, count }, i) => number !== i + 1 || count !== sorted.length)) {
    return undefined;
  }
  const whole = Uint8Array.from(sorted.flatMap(({ bytes }) => [...bytes]));
  return readText(whole, COLORS, 4) === (isGray ? "GRAY" : "RGB ") ? whole : undefined;
}
