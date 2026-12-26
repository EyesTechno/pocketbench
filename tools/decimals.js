// Numbers with decimals as exact fractions, { top, bottom }, read and written as people do.
import { fail } from "./fail.js";

const MOST_CHARACTERS = 40;
const FEWEST_DIGITS = 2; // That a small result keeps, such as 0.0012.

const SYMBOLS = /[%€$£]/g;
const PLAIN = /^(?<whole>\d*)(?:(?<mark>[.,])(?<decimals>\d*))?$/;
// "1,234,567.89", "1.234.567,89", "1 234 567,89" or "1'234'567.89".
const GROUPED = /^(?<whole>[1-9]\d{0,2}([.,' \u00a0\u202f’])\d{3}(?:\2\d{3})*)(?:(?<mark>[.,])(?<decimals>\d+))?$/;
// "1.234" has a decimal point in English and a thousands separator in Spanish.
const COULD_BE_BOTH = /^[1-9]\d{0,2}[.,]\d{3}$/;

const markOf = (lang) => (lang === "es" ? "," : ".");

function isGrouped(text, lang) {
  const [match, , groupMark, decimalMark] = GROUPED.exec(text) || [];
  if (!match || groupMark === decimalMark) return false;
  return !COULD_BE_BOTH.test(text) || groupMark !== markOf(lang);
}

// The parts of a number without its sign, or null if it is not one.
function splitNumber(text, lang) {
  if (text.length > MOST_CHARACTERS || !/\d/.test(text)) return null;
  const pattern = isGrouped(text, lang) ? GROUPED : PLAIN;
  return pattern.exec(text)?.groups || null;
}

// Returns the fraction and the mark of its decimals, or no mark if the text has none.
export function readDecimal(text, lang) {
  const signed = text.replace(SYMBOLS, "").trim();
  const parts = splitNumber(signed.replace(/^[-−+]\s*/, ""), lang);
  if (!parts) {
    throw fail(`"${text.trim()}" is not a number such as 1234.5.`, `«${text.trim()}» no es un número como 1234,5.`);
  }
  const { whole, mark, decimals = "" } = parts;
  const top = BigInt(whole.replace(/\D/g, "") + decimals);
  return { top: /^[-−]/.test(signed) ? -top : top, bottom: 10n ** BigInt(decimals.length), mark };
}

const absolute = (number) => (number < 0n ? -number : number);

// How many decimals to write: more than `places` if a small number would become 0 or almost.
function neededPlaces(top, bottom, places) {
  let needed = places;
  if (top === 0n || top >= bottom) return needed;
  while (top * 10n ** BigInt(needed) < bottom * 10n ** BigInt(FEWEST_DIGITS - 1)) needed++;
  return needed;
}

// Writes a fraction with `places` decimals at most. `isExact` says whether nothing was lost.
export function writeDecimal({ top, bottom }, places, mark) {
  const isNegative = top < 0n !== bottom < 0n && top !== 0n;
  const [size, share] = [absolute(top), absolute(bottom)];
  const needed = neededPlaces(size, share, places);
  const scale = 10n ** BigInt(needed);
  const rounded = (size * scale * 2n + share) / (share * 2n);
  const decimals = String(rounded % scale)
    .padStart(needed, "0")
    .replace(/0+$/, "");
  const sign = isNegative && rounded !== 0n ? "-" : "";
  const text = `${sign}${rounded / scale}${decimals && mark + decimals}`;
  return { text, isExact: rounded * share === size * scale };
}
