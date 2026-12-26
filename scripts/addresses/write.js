// Writes the files that the tool loads, one for each continent, and the rules that the tests check them with.
import { POSTCODES } from "./countries.js";

const HEADER = `// Made by scripts/addresses/update.js. Do not edit it. The license and the sources are in LICENSE.
`;

const both = ({ local, latin }) => (latin && latin !== local ? `${local}/${latin}` : local);

const withoutLatin = ({ name, region, ...town }) => ({
  ...town,
  name: { local: name.local },
  region: { local: region.local },
});

// One line for each region: "fr:Québec=Montréal|H3B 1A1;Laval|H7N 1A1"
function writeTowns(towns) {
  const lines = new Map();
  for (const { language, region, name, codes } of towns) {
    const start = `${language ? `${language}:` : ""}${both(region)}`;
    const town = [both(name), ...codes].join("|");
    if (/[=;`\\]/.test(town + start)) throw new Error(`A sign that is not a part of a name: ${start} ${town}`);
    lines.set(start, [...(lines.get(start) ?? []), town]);
  }
  return Array.from(lines, ([start, list]) => `${start}=${list.join(";")}`).join("\n");
}

function writeCountry([country, { languages, formats, towns }]) {
  const [language, latin] = languages;
  const entry = { language, format: formats.local };
  if (latin) Object.assign(entry, { latin, latinFormat: formats.latin });
  const known = JSON.stringify(entry).slice(1, -1);
  const list = latin ? towns : towns.map(withoutLatin);
  return `  ${country}: { ${known}, towns: \`${writeTowns(list)}\` },`;
}

export const writeContinent = (countries) =>
  `${HEADER}export default {\n${Object.entries(countries).map(writeCountry).join("\n")}\n};\n`;

export function writeIndex(continents) {
  const lists = Object.entries(continents).map(
    ([name, countries]) => `  "${name}": "${Object.keys(countries).join(" ")}",`,
  );
  const all = Object.values(continents).flatMap(Object.entries);
  const withLatin = all.filter(([, { languages }]) => languages[1]).map(([country]) => country);
  return (
    `${HEADER}export const CONTINENTS = {\n${lists.join("\n")}\n};\n` +
    `\n// Those with addresses in Latin letters too.\nexport const WITH_LATIN = "${withLatin.join(" ")}".split(" ");\n`
  );
}

// What libaddressinput says of the postcodes: how they are, and how they start in each region.
export function writeRules(continents, rules) {
  const lines = Object.values(continents)
    .flatMap(Object.keys)
    .toSorted()
    .map((country) => {
      const { fmt, lfmt, require, zip, sub_keys, sub_zips } = rules[country];
      const known = {
        fmt,
        lfmt,
        require,
        zip: POSTCODES[country] ?? zip,
        sub_keys,
        sub_zips: POSTCODES[country] ? undefined : sub_zips,
      };
      return `  "${country}": ${JSON.stringify(known)}`;
    });
  return `{\n${lines.join(",\n")}\n}\n`;
}
