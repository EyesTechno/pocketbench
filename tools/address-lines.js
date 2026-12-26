// Makes addresses of real towns in streets that do not exist, and writes them as in their country.
import { below, pick } from "./random.js";
import { STREETS } from "./street-names.js";

const HIGHEST = { US: 9999, CA: 9999 };
const USUAL_HIGHEST = 150;

// How the flat is written, where nearly every address has one.
const FLATS = {
  ES: () => (below(2) ? `, ${1 + below(9)}.º ${pick("ABCD")}` : ""),
  US: () => (below(3) ? "" : `, Apt ${1 + below(40)}`),
};

// Addresses in Japan have the number of a district and not a street. No town has so many.
function japaneseBlock(isLatin) {
  const district = 90 + below(9);
  const block = `${1 + below(30)}-${1 + below(20)}`;
  return isLatin ? `${district}-${block}` : `${district}丁目${block}`;
}

export function makeStreet(country, language, isLatin) {
  if (country === "JP") return japaneseBlock(isLatin);
  const { write, names, writeLatin = write, latin = names } = STREETS[language];
  const street = pick(isLatin ? latin : names);
  const number = 1 + below(HIGHEST[country] ?? USUAL_HIGHEST);
  const line = (isLatin ? writeLatin : write).replace("{street}", street).replace("{n}", number);
  return line + (FLATS[country]?.() ?? "");
}

const plain = (text) =>
  text
    .normalize("NFD")
    .replace(/[^\p{L}]/gu, "")
    .toLowerCase();

// Nobody writes Madrid twice. "County Cork" is not necessary after Cork either.
const saysTheSame = (region, town) => plain(region).includes(plain(town));

// What is around a value goes with it, such as LT-, AZ, / and the brackets. A region also takes its comma: in
// "{town}, {region} {zip}" the postcode follows the town.
function withoutValue(format, key) {
  const before = key === "region" ? ", |[-/]" : "\\b[A-Z]{2}[- ]?| - |[-/]";
  return format
    .replace(new RegExp(`\\(\\{${key}\\}\\)|(?:${before})?\\{${key}\\}-?`), "")
    .replace(/\s+/g, " ")
    .replace(/ ,/g, ",")
    .replace(/^[, ]+|[, ]+$/g, "")
    .replace(/,(?: ?,)+/g, ",");
}

// The comma of other scripts.
const COMMAS = { ar: "،", fa: "،", my: "၊" };

export function writeLine(format, values, comma = ",") {
  const missing = Object.keys(values).filter((key) => !values[key]);
  const written = missing.reduce(withoutValue, format).replaceAll(",", comma);
  return written.replace(/\{(\w+)\}/g, (_, key) => values[key]);
}

export function makeAddress(country, place, isLatin) {
  const town = pick(place.towns);
  const script = isLatin ? "latin" : "local";
  // In some countries the language depends on the region.
  const language = town.language ?? place[isLatin ? "latin" : "language"];
  return {
    address: makeStreet(country, language, isLatin),
    city: town.name[script],
    region: town.region[script],
    postcode: town.postcodes.length ? pick(town.postcodes) : "",
    country,
  };
}

export function writeAddress({ address, city, region, postcode }, place, isLatin) {
  const values = { street: address, zip: postcode, town: city, region: saysTheSame(region, city) ? "" : region };
  return isLatin ? writeLine(place.latinFormat, values) : writeLine(place.format, values, COMMAS[place.language]);
}
