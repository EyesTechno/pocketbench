// Reads which pages someone wants: "1-3, 8, 5-". Pages go from 1.
import { fail } from "./fail.js";

const RANGE = /^(\d+)?\s*([-–])?\s*(\d+)?$/;

function readRange(written, count) {
  const [, first, dash, last] = RANGE.exec(written) ?? [];
  if (!first && !last) {
    throw fail(
      `"${written}" is not a page. Write them like this: 1-3, 8, 5-`,
      `"${written}" no es una página. Escríbelas así: 1-3, 8, 5-`,
    );
  }
  const from = first ? Number(first) : 1;
  const single = dash ? count : from;
  const to = last ? Number(last) : single;
  const missing = [from, to].find((page) => page < 1 || page > count);
  if (missing !== undefined) {
    throw fail(
      `There is no page ${missing}: they go from 1 to ${count}.`,
      `No hay página ${missing}: van de la 1 a la ${count}.`,
    );
  }
  const step = to < from ? -1 : 1;
  return Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + i * step);
}

// Returns a list of pages for each range. Without a text, all of them go in one.
export function readRanges(text, count) {
  const written = text.split(/[,;\n]/).map((range) => range.trim());
  const ranges = written.filter(Boolean).map((range) => readRange(range, count));
  return ranges.length ? ranges : [readRange("1-", count)];
}
