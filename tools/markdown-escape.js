// Writes texts so that Markdown takes them as they are, with as few bars as possible.

// GitHub makes a link of an address in the middle of a text, and takes as part of it whatever is stuck to it.
const ADDRESS = /((?:https?:\/\/|www\.)[^\s<>|]+)/i;

const SIGNS = [
  /\\(?=[!-/:-@[-`{-~]|$)/, // A bar before a sign.
  /`/,
  /\[/,
  /\*(?!\s)|(?<!\s)\*/, // Not in "2 * 3".
  /(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/, // Not in "snake_case".
  /<(?=[a-z/!?])/, // Not in "a < b".
  /<(?=[^\s<>@]+@[^\s<>@]+>)/, // An address of email can start with a number.
  /&(?=#?\w+;)/, // Not in "R&D".
];

const join = (signs) => new RegExp(signs.map(({ source }) => source).join("|"), "giu");

const IN_TEXT = join(SIGNS);
const IN_TEXT_WITH_TILDES = join([...SIGNS, /~/]);
const IN_LINK = join([...SIGNS, /~/, /\]/]);

// An address with signs, or with something stuck to it, needs its limits marked.
function writeBareAddress(address, escaped, isAlone) {
  if (escaped === address && isAlone) return address;
  return /^www/i.test(address) ? escaped.replace(".", "\\.") : `<${address}>`;
}

// `hasTildes` says that the paragraph has several, `isInLink` that a ] would end the link, `isLast` that nothing comes
// after, and `isBeforeLink` that a final ! would turn the link into an image.
export function escapeText(text, { hasTildes, isInLink, isLast, isBeforeLink } = {}) {
  if (isInLink) return text.replace(IN_LINK, "\\$&");
  const pattern = hasTildes ? IN_TEXT_WITH_TILDES : IN_TEXT;
  const parts = text.split(ADDRESS);
  const written = parts.map((part, i) => {
    const escaped = part.replace(pattern, "\\$&");
    if (i % 2 === 0) return escaped;
    const after = parts[i + 1];
    const isAlone = after ? /^\s/.test(after) : isLast;
    return writeBareAddress(part, escaped, isAlone);
  });
  return isBeforeLink ? written.join("").replace(/!$/, "\\!") : written.join("");
}

// The longest run of backticks in a text.
const longestTicks = (text) => Math.max(0, ...(text.match(/`+/g) ?? []).map(({ length }) => length));

export function writeCode(text) {
  // The shortest run that the code does not have.
  const runs = new Set((text.match(/`+/g) ?? []).map(({ length }) => length));
  let count = 1;
  while (runs.has(count)) count++;
  const ticks = "`".repeat(count);
  const space = /^`|`$/.test(text) ? " " : "";
  return ticks + space + text + space + ticks;
}

export function writeCodeBlock(text, language) {
  const fence = "`".repeat(Math.max(3, longestTicks(text) + 1));
  return `${fence}${language}\n${text}\n${fence}`;
}

const escapeEntities = (text) => text.replace(/&(?=#?\w+;)/g, "&amp;");

const encode = (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`;

// The address of a link or an image. Pairs of parentheses are fine, as in /wiki/Mercury_(planet).
export function writeAddress(address) {
  const clean = address
    .trim()
    .replace(/[\t\n\r]/g, "")
    .replace(/[ <>\\]/g, encode);
  const hasPairs = !/[()]/.test(clean.replace(/\([^()]*\)/g, ""));
  return escapeEntities(hasPairs ? clean : clean.replace(/[()]/g, encode));
}

export function writeTitle(title) {
  const text = title?.replace(/\s+/g, " ").trim();
  return text ? ` "${escapeEntities(text.replace(/["\\]/g, "\\$&"))}"` : "";
}

// What would be a list, a heading, a quote or a line at the start of a line.
const LINE_STARTS = [
  /^#{1,6}(?=\s|$)/,
  /^[-+](?=\s|$)/,
  /^>/,
  /^(?=-+\s*$|=+\s*$)/, // The line under a heading.
  /^(?=[|:-][\s|:-]*-[\s|:-]*$)/, // The one under the titles of a table.
];
const LINE_START = new RegExp(LINE_STARTS.map(({ source }) => source).join("|"));

export const escapeLineStart = (line) => line.replace(LINE_START, "\\$&").replace(/^(\d{1,9})([.)])(?=\s|$)/, "$1\\$2");
