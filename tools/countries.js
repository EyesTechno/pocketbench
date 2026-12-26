// The names of the countries, which come from the browser or from Node, and how to find one.

const LANGUAGES = ["en", "es"];

// Other names that people write. The first one of Türkiye depends on how old the browser is.
const ALSO = {
  AE: "UAE EAU",
  CI: "Ivory Coast",
  CZ: "Czech Republic República Checa",
  GB: "UK Great Britain England Gran Bretaña Inglaterra",
  NL: "Holland Holanda",
  TR: "Turkey",
  US: "USA EEUU",
};

const names = Object.fromEntries(
  LANGUAGES.map((language) => [language, new Intl.DisplayNames(language, { type: "region" })]),
);

// Without a name in its data, the browser gives the code.
export const countryName = (country, language) => names[language].of(country);

// "Côte d’Ivoire" as "cote d ivoire".
const plain = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();

const wordsOf = (country) =>
  plain([...LANGUAGES.map((language) => countryName(country, language)), ALSO[country] ?? ""].join(" , "));

export function sortByName(countries, language) {
  const { compare } = new Intl.Collator(language);
  return countries.toSorted((a, b) => compare(countryName(a, language), countryName(b, language)));
}

// "+34", "0034" or "34" as "34".
const callingCodeIn = (query) => query.replace(/^\s*(\+|00)/, "").replace(/[\s()-]/g, "");

// How well a country answers what someone wrote: 0 is the best, and undefined is not at all.
function rank(country, { query, digits, language, callingCodes }) {
  const name = plain(countryName(country, language));
  const code = callingCodes[country] ?? "";
  if (country.toLowerCase() === query) return 0;
  if (name.startsWith(query)) return 1;
  if (` ${wordsOf(country)}`.includes(` ${query}`)) return 2;
  if (digits && code.startsWith(digits)) return 3;
  return wordsOf(country).includes(query) ? 4 : undefined;
}

// By name in either language, by ISO code or by calling code. `countries` has first the main one of each calling code.
export function searchCountries(countries, text, language, callingCodes = {}) {
  const digits = callingCodeIn(text);
  const query = plain(text);
  if (!query) return sortByName(countries, language);
  const asked = { query, digits: /^\d+$/.test(digits) ? digits : "", language, callingCodes };
  const ordered = asked.digits ? countries : sortByName(countries, language);
  const found = ordered.map((country) => ({ country, place: rank(country, asked) }));
  return found
    .filter(({ place }) => place !== undefined)
    .sort((a, b) => a.place - b.place)
    .map(({ country }) => country);
}
