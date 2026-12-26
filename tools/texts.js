// Small texts that several tools write the same way.

// A name that is the same in both languages.
export const same = (text) => ({ en: text, es: text });

// "teal" from a line of CSS such as "color: teal;".
export const cssValue = (text) =>
  text
    .trim()
    .replace(/^[\w-]+\s*:\s*/, "")
    .replace(/\s*;$/, "");

// 7 as "07", for dates and times.
export const twoDigits = (number) => String(number).padStart(2, "0");

// A number with four decimals at most: 0.3333, 2.5 or 7.
export const shortNumber = (number) => String(Number(number.toFixed(4)));

// Orders two texts by the codes of their characters. Plain < compares the halves of emoji.
export function compareCodes(a, b) {
  const left = [...a];
  const right = [...b];
  const different = left.findIndex((character, i) => character !== right[i]);
  if (different < 0) return left.length - right.length;
  if (different >= right.length) return 1;
  return left[different].codePointAt(0) - right[different].codePointAt(0);
}
