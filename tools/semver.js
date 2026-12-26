import { fail } from "./fail.js";

const NUMBER = "0|[1-9]\\d*";
const TAG = `(?:${NUMBER}|\\d*[a-zA-Z-][\\da-zA-Z-]*)`;
const TAGS = `(${TAG}(?:\\.${TAG})*)`;
const BUILD = "(?:\\+[\\da-zA-Z-]+(?:\\.[\\da-zA-Z-]+)*)?";
const VERSION = new RegExp(`^[v=\\s]*(${NUMBER})\\.(${NUMBER})\\.(${NUMBER})(?:-${TAGS})?${BUILD}$`);
const PART = `(${NUMBER}|[xX*])`;

const RANGE_PART = new RegExp(
  `^(>=|<=|>|<|=|\\^|~>?)?[v=]*${PART}(?:\\.${PART}(?:\\.${PART}(?:-${TAGS})?${BUILD})?)?$`,
);

const MOST = 256; // npm does not read longer ones.

const version = (major, minor, patch, tags = []) => ({ numbers: [major, minor, patch].map(BigInt), tags });
const write = ({ numbers, tags }) => numbers.join(".") + (tags.length ? `-${tags.join(".")}` : "");

// Undefined if the text is not a version.
function parse(text) {
  if (text.length > MOST) return;
  const [match, major, minor, patch, tags] = text.match(VERSION) || [];
  if (match) return version(major, minor, patch, tags?.split("."));
}

function order(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

// A number comes before a word.
function compareTags(a, b) {
  const [isNumberA, isNumberB] = [a, b].map((tag) => /^\d+$/.test(tag));
  if (isNumberA && isNumberB) return order(BigInt(a), BigInt(b));
  if (isNumberA !== isNumberB) return isNumberA ? -1 : 1;
  return order(a, b);
}

function compare(a, b) {
  const place = a.numbers.findIndex((number, i) => number !== b.numbers[i]);
  if (place >= 0) return order(a.numbers[place], b.numbers[place]);
  // A version with a tag, such as 1.0.0-beta, comes before the one without it.
  if (!a.tags.length || !b.tags.length) return order(b.tags.length, a.tags.length);
  const different = a.tags.findIndex((tag, i) => tag !== b.tags[i]);
  if (different < 0 || different >= b.tags.length) return order(a.tags.length, b.tags.length);
  return compareTags(a.tags[different], b.tags[different]);
}

const isWildcard = (part) => part === undefined || /[xX*]/.test(part);

// Reads a piece such as ^1.2 as { operator, count, start }, where `count` is how many of its three numbers it has.
// `side` is "from" or "to" in "a - b".
function readPiece(piece, side) {
  const [match, operator = "", major, minor, patch, tags] = piece.match(RANGE_PART) || [];
  const parts = [major, minor, patch];
  // Like npm, accept a number after a wildcard (1.x.3) only next to ^, ~ or in "a - b", where it is ignored.
  const isStrict = !side && !/[~^]/.test(operator);
  const hasGap = parts.some((part, i) => i > 0 && isWildcard(parts[i - 1]) && !isWildcard(part));
  if (!match || (side && operator) || (isStrict && hasGap)) {
    throw fail(`“${piece}” is not a range that npm understands.`, `«${piece}» no es un rango que npm entienda.`);
  }
  const wildcard = parts.findIndex(isWildcard);
  const count = wildcard < 0 ? 3 : wildcard;
  const numbers = parts.map((part, i) => (i < count ? part : 0));
  return { operator, count, start: version(...numbers, count === 3 ? tags?.split(".") : []) };
}

// The first version after every 1.x, 1.2.x...; "-0" also leaves out its early versions.
function nextVersion({ numbers }, place, tags = ["0"]) {
  const next = numbers.map((number, i) => {
    if (i > place) return 0n;
    return i === place ? number + 1n : number;
  });
  return version(...next, tags);
}

// ^ allows changes after the first number that is not zero.
function caretPlace({ numbers }, count) {
  const place = numbers.findIndex((number, i) => number > 0n || count === i + 1);
  return place < 0 ? 2 : place;
}

// One piece of a range, as npm reads it, turned into plain comparisons: [operator, version].
function expand(piece, side) {
  const { operator, count, start } = readPiece(piece, side);
  const from = [">=", start];
  const before = (place) => ["<", nextVersion(start, place)];
  if (count === 0) {
    const acceptsNothing = operator === "<" || operator === ">";
    return acceptsNothing ? [["<", version(0, 0, 0, ["0"])]] : [];
  }
  if (side === "from") return [from];
  if (side === "to") return count === 3 ? [["<=", start]] : [before(count - 1)];
  if (operator === "^") return [from, before(caretPlace(start, count))];
  if (operator.startsWith("~")) return [from, before(count === 1 ? 0 : 1)];
  if (count === 3) return [[operator || "=", start]];
  if (operator === ">") return [[">=", nextVersion(start, count - 1, [])]];
  if (operator === "<=") return [before(count - 1)];
  if (operator === "<") return [["<", version(...start.numbers, ["0"])]];
  if (operator === ">=") return [from];
  return [from, before(count - 1)];
}

function parseRange(text) {
  const options = text.split("||").map((option) => {
    const hyphen = option.trim().split(/\s+-\s+/);
    if (hyphen.length === 2 && hyphen.every((side) => /^\S+$/.test(side))) {
      return [...expand(hyphen[0], "from"), ...expand(hyphen[1], "to")];
    }
    return option
      .trim()
      .replace(/(>=|<=|>|<|=|\^|~>?)\s+/g, "$1")
      .split(/\s+/)
      .filter(Boolean)
      .flatMap((piece) => expand(piece));
  });
  // npm drops the other options when one of them accepts everything.
  return options.some((option) => !option.length) ? [[]] : options;
}

// What each operator accepts of the result of compare().
const TESTS = {
  "=": (result) => result === 0,
  ">": (result) => result > 0,
  ">=": (result) => result >= 0,
  "<": (result) => result < 0,
  "<=": (result) => result <= 0,
};

const isSameRelease = (a, b) => a.numbers.every((number, i) => number === b.numbers[i]);

function satisfies(tested, options) {
  return options.some((option) => {
    if (!option.every(([operator, limit]) => TESTS[operator](compare(tested, limit)))) return false;
    // npm only offers an early version when the range names one of the same release.
    return !tested.tags.length || option.some(([, limit]) => limit.tags.length && isSameRelease(limit, tested));
  });
}

function readVersions(text) {
  const lines = text.split("\n").map((line) => line.trim());
  return lines.filter(Boolean).map((line) => {
    const parsed = parse(line);
    if (parsed) return { line, parsed };
    const shown = line.slice(0, 40);
    throw fail(
      `“${shown}” is not a version such as 1.2.3 or 1.2.3-beta.1.`,
      `«${shown}» no es una versión como 1.2.3 o 1.2.3-beta.1.`,
    );
  });
}

function writeOption(option) {
  const limits = option.map(([operator, limit]) => (operator === "=" ? "" : operator) + write(limit));
  return limits.join(" ") || "*";
}

export default {
  name: { en: "Semantic versions", es: "Versiones semánticas" },
  about: {
    en: "Sort versions and see which ones an npm range such as ^1.2.0 accepts",
    es: "Ordena versiones y mira cuáles acepta un rango de npm como ^1.2.0",
  },
  category: "text",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Versions, one per line", es: "Versiones, una por línea" },
      example: "1.10.0\n1.2.0\n1.2.0-beta.2\n1.2.0-beta.11\n2.0.0",
    },
    {
      id: "range",
      type: "text",
      label: { en: "Range (optional)", es: "Rango (opcional)" },
      example: "^1.2.0",
    },
  ],

  run({ text, range }, lang) {
    const list = readVersions(text).sort((a, b) => compare(a.parsed, b.parsed));
    const none = { en: "None", es: "Ninguna" }[lang];
    const show = (items) => items.map(({ line }) => line).join("\n") || none;
    const sorted = {
      label: { en: "From oldest to newest", es: "De la más antigua a la más nueva" },
      value: show(list),
    };
    const results = list.length ? [sorted] : [];
    if (!range.trim()) return results;

    const options = parseRange(range);
    if (list.length) {
      const accepted = list.filter(({ parsed }) => satisfies(parsed, options));
      const others = list.filter((item) => !accepted.includes(item));
      results.unshift(
        { label: { en: "Accepted by the range", es: "Aceptadas por el rango" }, value: show(accepted) },
        { label: { en: "Not accepted", es: "No aceptadas" }, value: show(others) },
      );
    }
    results.push({
      label: { en: "What the range means", es: "Qué significa el rango" },
      value: options.map(writeOption).join(" || "),
    });
    return results;
  },
};
