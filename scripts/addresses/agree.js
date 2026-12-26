// Compares the postcodes of a list with those that Wikidata has for the town. A list can have another place with the same
// name close to the town, and Wikidata tells which is which.
const digitsOf = (text) => /\d+/.exec(text)?.[0] ?? "";

// "5003–5098", "B7600" and "72X XX" as [first, last]. In some countries there are letters before the number, and people
// write them or not.
function readRange(text) {
  const [first, last = first] = text
    .split(/\s*[–—−~]\s*|(?<=\d)-(?=[A-Z]*\d{3})/)
    .map((part) => digitsOf(part.replace(/(?<=\d) (?=\d)/g, "")));
  return [first, last];
}

const ENOUGH = 3; // Equal digits at the start. The others are of the neighbourhood.

function equalDigits(code, other) {
  const different = [...code].findIndex((digit, i) => digit !== other[i]);
  return Math.min(ENOUGH, different === -1 ? code.length : different);
}

function agreement(code, [first, last]) {
  const digits = digitsOf(code.replace(/[ -](?=\d)/g, ""));
  const isInside = first !== last && digits >= first && digits.slice(0, last.length) <= last;
  return isInside ? ENOUGH : equalDigits(digits, first);
}

// A postcode of another length is an old one, or the prefix of the telephones.
const isLike = (code, [first], text) =>
  first.length === digitsOf(code.replace(/[ -](?=\d)/g, "")).length || /\dX|#|-$/i.test(text);

// The rows that agree the most with Wikidata, all if it knows nothing of the town, or none if it says something else.
export function agreeing(rows, known) {
  const ranges = known
    .flatMap((text) => text.split(/[;/]/).map((part) => [part, readRange(part)]))
    .filter(([text, range]) => rows.some(({ code }) => isLike(code, range, text)))
    .map(([, range]) => range);
  if (!ranges.length) return rows;
  const scored = rows.map((row) => ({ row, score: Math.max(...ranges.map((range) => agreement(row.code, range))) }));
  const best = Math.max(...scored.map(({ score }) => score));
  return best < 2 ? [] : scored.filter(({ score }) => score === best).map(({ row }) => row);
}
