const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const ISO = /^(\d{4}-\d\d-(\d\d))(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)? ?(?:Z|UTC|GMT|[+-]\d\d:?\d\d)?)?$/i;
const WORDS = new RegExp(`\\b(?:(\\d{1,2})[ -](${MONTH})|(${MONTH}) (\\d{1,2}),?)[ -](\\d{4})\\b`, "i");

// The moment a date stands for, in milliseconds, or NaN.
// Date.parse alone turns 30 February into March, and reads 1/2 or "version 1.5" as dates in 2001.
export function readDate(text) {
  const iso = ISO.exec(text);
  const words = iso ? null : WORDS.exec(text);
  if (!iso && !words) return NaN;
  const [day, start] = iso
    ? [iso[2], iso[1]]
    : [words[1] || words[4], `${words[1] || words[4]} ${(words[2] || words[3]).slice(0, 3)} ${words[5]} UTC`];
  return new Date(start).getUTCDate() === Number(day) ? Date.parse(text) : NaN;
}
