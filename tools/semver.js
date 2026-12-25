import { fail } from "./fail.js";

const NUMBER = "0|[1-9]\\d*", TAG = `(?:${NUMBER}|\\d*[a-zA-Z-][\\da-zA-Z-]*)`, TAGS = `(${TAG}(?:\\.${TAG})*)`, BUILD = "(?:\\+[\\da-zA-Z-]+(?:\\.[\\da-zA-Z-]+)*)?";
const VERSION = new RegExp(`^[v=\\s]*(${NUMBER})\\.(${NUMBER})\\.(${NUMBER})(?:-${TAGS})?${BUILD}$`);
const PART = `(${NUMBER}|[xX*])`;
const RANGE_PART = new RegExp(`^(>=|<=|>|<|=|\\^|~>?)?[v=]*${PART}(?:\\.${PART}(?:\\.${PART}(?:-${TAGS})?${BUILD})?)?$`);

const version = (major, minor, patch, tags = []) => ({ numbers: [major, minor, patch].map(BigInt), tags });
const write = ({ numbers, tags }) => numbers.join(".") + (tags.length ? `-${tags.join(".")}` : "");
function parse(text) {
  const match = text.length <= 256 && text.match(VERSION);
  return match && version(match[1], match[2], match[3], match[4] ? match[4].split(".") : []);
}

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function compare(a, b) {
  for (let i = 0; i < 3; i++) if (a.numbers[i] !== b.numbers[i]) return order(a.numbers[i], b.numbers[i]);
  // A version with a tag, such as 1.0.0-beta, comes before the one without it.
  if (!a.tags.length || !b.tags.length) return order(b.tags.length, a.tags.length);
  for (let i = 0; i < Math.min(a.tags.length, b.tags.length); i++) {
    const [x, y] = [a.tags[i], b.tags[i]], [nx, ny] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (x === y) continue;
    if (nx && ny) return order(BigInt(x), BigInt(y));
    return nx !== ny ? (nx ? -1 : 1) : order(x, y);
  }
  return order(a.tags.length, b.tags.length);
}

// One piece of a range, as npm reads it, turned into plain comparisons.
function expand(piece, side) {
  const match = piece.match(RANGE_PART), free = (v) => v === undefined || /[xX*]/.test(v);
  // Like npm, accept a number after a wildcard (1.x.3) only next to ^, ~ or in "a - b", where it is ignored.
  const strict = match && !side && !/[~^]/.test(match[1]);
  if (!match || (side && match[1]) || (strict && ((free(match[2]) && !free(match[3])) || (free(match[3]) && !free(match[4]))))) throw fail(`“${piece}” is not a range that npm understands.`, `«${piece}» no es un rango que npm entienda.`);
  const operator = match[1] || "";
  const known = [match[2], match[3], match[4]].findIndex(free), count = known < 0 ? 3 : known;
  const [major, minor, patch] = [0, 1, 2].map((i) => (i < count ? BigInt(match[i + 2]) : 0n));
  const tags = count === 3 && match[5] ? match[5].split(".") : [];
  const start = version(major, minor, patch, tags);
  // The first version after every 1.x, 1.2.x...; "-0" also leaves out its early versions.
  const next = (place, early = ["0"]) => (place === 0 ? version(major + 1n, 0, 0, early) : place === 1 ? version(major, minor + 1n, 0, early) : version(major, minor, patch + 1n, early));
  if (count === 0) return operator === "<" || operator === ">" ? [["<", version(0, 0, 0, ["0"])]] : [];
  if (side === "from") return [[">=", start]];
  if (side === "to") return count === 3 ? [["<=", start]] : [["<", next(count - 1)]];
  if (operator === "^") return [[">=", start], ["<", next(major > 0n || count === 1 ? 0 : minor > 0n || count === 2 ? 1 : 2)]];
  if (operator.startsWith("~")) return [[">=", start], ["<", next(count === 1 ? 0 : 1)]];
  if (count === 3) return [[operator || "=", start]];
  if (operator === ">") return [[">=", next(count - 1, [])]];
  if (operator === "<=") return [["<", next(count - 1)]];
  if (operator === "<") return [["<", version(major, minor, 0, ["0"])]];
  if (operator === ">=") return [[">=", start]];
  return [[">=", start], ["<", next(count - 1)]];
}
function parseRange(text) {
  const options = text.split("||").map((option) => {
    const hyphen = option.trim().split(/\s+-\s+/);
    if (hyphen.length === 2 && hyphen.every((side) => /^\S+$/.test(side))) return [...expand(hyphen[0], "from"), ...expand(hyphen[1], "to")];
    return option.trim().replace(/(>=|<=|>|<|=|\^|~>?)\s+/g, "$1").split(/\s+/).filter(Boolean).flatMap((piece) => expand(piece));
  });
  // npm drops the other options when one of them accepts everything.
  return options.some((option) => !option.length) ? [[]] : options;
}
const TESTS = { "=": (n) => n === 0, ">": (n) => n > 0, ">=": (n) => n >= 0, "<": (n) => n < 0, "<=": (n) => n <= 0 };
const satisfies = (v, range) => range.some((option) => option.every(([operator, limit]) => TESTS[operator](compare(v, limit)))
  // npm only offers an early version when the range names one of the same release.
  && (!v.tags.length || option.some(([, limit]) => limit.tags.length && limit.numbers.every((n, i) => n === v.numbers[i]))));

export default {
  name: { en: "Semantic versions", es: "Versiones semánticas" },
  about: { en: "Sort versions and see which ones an npm range such as ^1.2.0 accepts", es: "Ordena versiones y mira cuáles acepta un rango de npm como ^1.2.0" },
  category: "text",
  fields: [
    { id: "text", type: "textarea", label: { en: "Versions, one per line", es: "Versiones, una por línea" }, example: "1.10.0\n1.2.0\n1.2.0-beta.2\n1.2.0-beta.11\n2.0.0" },
    { id: "range", type: "text", label: { en: "Range (optional)", es: "Rango (opcional)" }, example: "^1.2.0" },
  ],
  run({ text, range }, lang) {
    const none = { en: "None", es: "Ninguna" }[lang];
    const list = text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
      const parsed = parse(line);
      if (!parsed) throw fail(`“${line.slice(0, 40)}” is not a version such as 1.2.3 or 1.2.3-beta.1.`, `«${line.slice(0, 40)}» no es una versión como 1.2.3 o 1.2.3-beta.1.`);
      return { line, parsed };
    }).sort((a, b) => compare(a.parsed, b.parsed));
    const show = (items) => items.map(({ line }) => line).join("\n") || none;
    const results = list.length ? [{ label: { en: "From oldest to newest", es: "De la más antigua a la más nueva" }, value: show(list) }] : [];
    if (!range.trim()) return results;
    const options = parseRange(range), matches = list.filter(({ parsed }) => satisfies(parsed, options));
    if (list.length) results.unshift(
      { label: { en: "Accepted by the range", es: "Aceptadas por el rango" }, value: show(matches) },
      { label: { en: "Not accepted", es: "No aceptadas" }, value: show(list.filter((item) => !matches.includes(item))) },
    );
    const meaning = options.map((option) => option.map(([operator, limit]) => `${operator === "=" ? "" : operator}${write(limit)}`).join(" ") || "*").join(" || ");
    return [...results, { label: { en: "What the range means", es: "Qué significa el rango" }, value: meaning }];
  },
};
