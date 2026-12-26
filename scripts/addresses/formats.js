// Turns the format of an address in libaddressinput into one line, such as "{street}, {zip} {town}".

import { LIKE_STATES } from "./countries.js";

const PARTS = { "%A": "{street}", "%C": "{town}", "%S": "{region}", "%Z": "{zip}" };
const USUAL = "%A%n%C"; // Of the countries that do not say.

// These write the names of the region and the town together, and nothing between the lines.
const JOINED = ["CN", "HK", "JP", "MO", "TW"];

// What is known of a country and libaddressinput does not have, or has only for the largest letters.
const OWN = {
  AD: "%A%n%Z %C", // Its regions are the towns.
  CC: "%A%n%C %Z",
  CI: "%A%n%C",
  CX: "%A%n%C %Z",
  ES: "%A%n%Z %C (%S)",
  GB: "%A%n%C%n%Z", // The county is not needed.
  GI: "%A%n%C",
  FI: "%A%n%Z %C",
  GN: "%A%n%C",
  GT: "%A%n%Z-%C",
  HK: "%S%C%n%A",
  KI: "%A%n%C%n%S",
  KP: "%S %C %A",
  KR: "%S %C %A%n%Z",
  KY: "%A%n%C%n%S",
  MN: "%A%n%S%n%C%n%Z",
  MO: "%C%n%A",
  NF: "%A%n%C %Z",
  NR: "%A%n%C",
  PF: "%A%n%Z %C",
  PG: "%A%n%C %Z%n%S",
  SG: "%A%n%C %Z",
  SI: "%A%n%Z %C",
  TR: "%A%n%Z %C/%S",
  US: "%A%n%C%n%S %Z",
  UY: "%A%n%Z %C%n%S",
};
const OWN_LATIN = { HK: "%A%n%C%n%S", KP: "%A%n%C%n%S", MO: "%A%n%C" };

const tidy = (format, separator) =>
  format
    .replace(/%D, /g, "")
    .replace(/%[NOXD]/g, "")
    .replace(/(?:\s*%n\s*)+/g, "\n")
    .trim()
    .replace(/ {2,}/g, " ")
    .replace(/%[ACSZ]/g, (part) => PARTS[part])
    .replace(/ ?, ?(?=\n)/g, "")
    .replaceAll("\n", separator);

export function writeFormats(country, rule) {
  const local = LIKE_STATES.includes(country) ? "%A%n%C%n%S %Z" : (OWN[country] ?? rule.fmt ?? USUAL);
  const latin = OWN_LATIN[country] ?? rule.lfmt ?? local;
  return { local: tidy(local, JOINED.includes(country) ? " " : ", "), latin: tidy(latin, ", ") };
}
