// Reads the bytes of a dump, as xxd, hexdump, od, tcpdump and Wireshark write them. The number at the start of each row
// says where its first byte is, so it is not part of the content.
import { fail } from "./fail.js";

// "0x0010:  4865 6c6c 6f  Hello": the place, whether a colon follows it, the spaces, and the bytes with their characters.
const ROW = /^\s*(?:0x)?([\da-f]{4,16})(?:(:?)(\s+)(\S.*))?$/i;
const PAIRS = /^(?:[\da-f]{2} {0,2})+/i;
const REPEATED = "*"; // In place of the rows that are the same as the one before.

// "6548 6c6c": hexdump and od -x read two bytes as one number, so the second byte goes first. They write no characters.
const SWAPPED = /^[\da-f]{4}(?: +[\da-f]{4})*\s*$/i;

const HEXADECIMAL = { base: 16, digits: /^[\da-f]+$/i };
const OCTAL = { base: 8, digits: /^[0-7]+$/ };
const DECIMAL = { base: 10, digits: /^\d+$/ };
const OD_DIGITS = 7; // od writes its places with seven digits, in base 8 unless someone asks for another one.

const USUAL_WIDTH = 16;
const MOST_BYTES = 1e6;

function readContent(text, hasColon) {
  if (!hasColon && SWAPPED.test(text)) {
    const pairs = text.match(/[\da-f]{4}/gi).flatMap((two) => [two.slice(2), two.slice(0, 2)]);
    return { pairs, isSwapped: true };
  }
  return { pairs: PAIRS.exec(text)?.[0].match(/[\da-f]{2}/gi) ?? [], isSwapped: false };
}

// Returns null if the line is not part of a dump.
function readRow(line) {
  if (line.trim() === REPEATED) return { isRepeated: true };
  const [match, place, colon, spaces = "", content = ""] = ROW.exec(line) || [];
  if (!match) return null;
  // Four digits and a space can also be two bytes.
  const isClear = !!colon || spaces.length > 1 || place.length >= OD_DIGITS;
  return { place, isClear, ...readContent(content, !!colon) };
}

// Puts the bytes of the rows together.
class Joiner {
  #pairs = [];
  #width = USUAL_WIDTH;

  // `canHaveMore` is for rows with more pairs than bytes, because their characters look like bytes too.
  constructor(rows, { base, digits }, canHaveMore) {
    this.rows = rows;
    this.canHaveMore = canHaveMore;
    this.toNumber = (place) => (digits.test(place) ? parseInt(place, base) : NaN);
    this.start = this.toNumber(rows[0].place);
  }

  // Returns null if the places do not agree with the bytes.
  join() {
    const isRight = this.rows.every((row, i) => (row.isRepeated ? this.#repeat(i) : this.#add(row, i)));
    return isRight ? this.#pairs : null;
  }

  // How many bytes there are before a row.
  #placeOf(row) {
    return row && !row.isRepeated ? this.toNumber(row.place) - this.start : NaN;
  }

  #add(row, i) {
    if (this.#placeOf(row) !== this.#pairs.length) return false;
    const next = this.rows[i + 1];
    const isLast = !next || next.isRepeated;
    const size = isLast ? Math.min(row.pairs.length, this.#width) : this.#placeOf(next) - this.#pairs.length;
    if (i === 0) this.#width = size;
    if (!isLast && !this.#fits(row, size, next)) return false;
    this.#pairs.push(...row.pairs.slice(0, size));
    return true;
  }

  // Whether a row can have that many bytes, which is what the place of the next one says.
  #fits(row, size, next) {
    const more = row.pairs.length - size;
    if (!(size >= 0 && more >= 0)) return false;
    if (next.pairs.length && size !== this.#width) return false;
    // A zero completes the last number when the bytes are not even.
    return more === 0 || this.canHaveMore || (row.isSwapped && more === 1);
  }

  #repeat(i) {
    const end = this.#placeOf(this.rows[i + 1]);
    if (!(end > this.#pairs.length && end <= MOST_BYTES && end % this.#width === 0)) return false;
    const row = this.#pairs.slice(-this.#width);
    while (this.#pairs.length < end) this.#pairs.push(...row);
    return true;
  }
}

// Without some of its rows, the places of a dump can be right in two bases.
function chooseOnly(found) {
  if (found.some(({ length }) => length !== found[0].length)) {
    throw fail(
      "This dump leaves out rows, with *, and it is not clear how many. Make it again with the option -v.",
      "Este volcado omite filas, con *, y no está claro cuántas. Hazlo otra vez con la opción -v.",
    );
  }
  return found[0];
}

// The bytes in pairs of digits, or null if the text is not a dump.
export function readDump(text) {
  const rows = text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map(readRow);
  if (!rows.length || rows.includes(null) || !rows[0].pairs?.length) return null;
  if (rows.length === 1 && !rows[0].isClear) return null;
  const places = rows[0].place.length === OD_DIGITS ? [OCTAL, DECIMAL, HEXADECIMAL] : [HEXADECIMAL];
  for (const canHaveMore of [false, true]) {
    const found = places.map((place) => new Joiner(rows, place, canHaveMore).join()).filter(Boolean);
    if (found.length) return chooseOnly(found);
  }
  return null;
}
