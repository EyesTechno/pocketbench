const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const ISO = /^(\d{4}-\d\d-(\d\d))(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)? ?(?:Z|UTC|GMT|[+-]\d\d:?\d\d)?)?$/i;
const WORDS = new RegExp(`\\b(?:(\\d{1,2})[ -](${MONTH})|(${MONTH}) (\\d{1,2}),?)[ -](\\d{4})\\b`, "i");

// "20231114T221320Z", as in the headers of AWS and in calendars.
const WITHOUT_SIGNS = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/;
// "Tue Nov 14 22:13:20 2023 +0100" from git log, or "Tue Nov 14 22:13:20 UTC 2023" from the command date.
const YEAR_AFTER_TIME = new RegExp(
  `^[a-z]{3} (${MONTH}) +(\\d{1,2}) (\\d\\d:\\d\\d:\\d\\d)( UTC| GMT)? (\\d{4})( [+-]\\d{4})?$`,
  "i",
);

// Every browser reads the usual forms, but not these.
const toUsualForm = (text) =>
  text.replace(WITHOUT_SIGNS, "$1-$2-$3T$4:$5:$6$7").replace(YEAR_AFTER_TIME, "$2 $1 $5 $3$4$6");

// The moment a date stands for, in milliseconds, or NaN.
// Date.parse alone turns 30 February into March, and reads 1/2 or "version 1.5" as dates in 2001.
export function readDate(written) {
  const text = toUsualForm(written);
  const iso = ISO.exec(text);
  const words = iso ? null : WORDS.exec(text);
  if (!iso && !words) return NaN;
  const [day, start] = iso
    ? [iso[2], iso[1]]
    : [words[1] || words[4], `${words[1] || words[4]} ${(words[2] || words[3]).slice(0, 3)} ${words[5]} UTC`];
  return new Date(start).getUTCDate() === Number(day) ? Date.parse(text) : NaN;
}
