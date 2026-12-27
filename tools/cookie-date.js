// Reads the date of a cookie as browsers do (RFC 6265, 5.1.1). It is not Date.parse: "2027-01-01" is no date here,
// "Wed, 21-Oct-26 07:28:00" is, and what goes after the time, such as +0200, does not count.
const DELIMITERS = /[\t -/;-@[-`{-~]+/;
const TIME = /^(\d\d?):(\d\d?):(\d\d?)(?!\d)/;
const DAY = /^(\d\d?)(?!\d)/;
const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;
const YEAR = /^(\d{2,4})(?!\d)/;
const MONTHS = "janfebmaraprmayjunjulaugsepoctnovdec";
const FIRST_YEAR = 1601;

// Years of two digits go from 1970 to 2069.
function completeYear(year) {
  if (year >= 100) return year;
  return year + (year >= 70 ? 1900 : 2000);
}

// The moment in milliseconds, or NaN if browsers ignore the date.
export function readCookieDate(text) {
  const pending = { time: TIME, day: DAY, month: MONTH, year: YEAR };
  const found = {};
  for (const token of text.split(DELIMITERS)) {
    const name = Object.keys(pending).find((part) => pending[part].test(token));
    if (!name) continue;
    found[name] = pending[name].exec(token).slice(1);
    delete pending[name];
  }
  if (Object.keys(pending).length) return NaN;

  const [hours, minutes, seconds] = found.time.map(Number);
  const day = Number(found.day[0]);
  const month = MONTHS.indexOf(found.month[0].toLowerCase()) / 3;
  const year = completeYear(Number(found.year[0]));
  const date = new Date(Date.UTC(year, month, day, hours, minutes, seconds));
  // Date.UTC turns 31 February into March.
  const isReal = date.getUTCDate() === day && hours < 24 && minutes < 60 && seconds < 60;
  return isReal && year >= FIRST_YEAR ? date.getTime() : NaN;
}
