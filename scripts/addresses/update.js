// Makes the towns of each country again, with their regions, postcodes and formats. In one folder, put:
// - From https://download.geonames.org/export/dump/: admin1CodesASCII.txt, admin2Codes.txt, cities5000.txt and
//   alternateNamesV2.txt, and countryInfo.txt as geocountries.txt.
// - From https://download.geonames.org/export/zip/: allCountries.txt, and GB_full.txt, CA_full.txt and NL_full.txt.
// - From https://github.com/google/libaddressinput: testdata/countryinfo.txt as addressinput.txt.
// - From https://query.wikidata.org, as wikidata.csv without its first line and with ; for the commas of the postcodes,
//   for the towns of each country (XX):
//     SELECT ?iso ?geo ?zip WHERE { VALUES ?iso { "XX" } ?c wdt:P297 ?iso .
//       ?i wdt:P17 ?c ; wdt:P1566 ?geo ; wdt:P281 ?zip . }
// - The same for the names in other scripts, as wikidata-names.csv, for the towns of each language (XX):
//     SELECT ?geo ("XX" AS ?language) ?name WHERE { VALUES ?geo { … } ?i wdt:P1566 ?geo ; rdfs:label ?name .
//       FILTER(lang(?name) = "XX") }
// And run: node scripts/addresses/update.js FOLDER && npm run format
import { writeFileSync } from "node:fs";
import { LANGUAGES, LEFT_OUT } from "./countries.js";
import { writeFormats } from "./formats.js";
import { readSources } from "./sources.js";
import { chooseTowns } from "./towns.js";
import { writeContinent, writeIndex, writeRules } from "./write.js";

const CONTINENTS = {
  AF: "africa",
  AN: "antarctica",
  AS: "asia",
  EU: "europe",
  NA: "north-america",
  OC: "oceania",
  SA: "south-america",
};
const TOWNS = new URL("../../tools/vendor/geonames/", import.meta.url);

const [folder] = process.argv.slice(2);
if (!folder) throw new Error("Give the folder of the sources");
const sources = await readSources(folder);

const continents = {};
for (const country of Object.keys(LANGUAGES).toSorted()) {
  sources.rules[country] ??= {};
  const towns = chooseTowns(country, sources);
  if (!towns.length) {
    console.log(`${country}: no towns`);
    continue;
  }
  const formats = writeFormats(country, sources.rules[country]);
  const continent = CONTINENTS[sources.continents.get(country)];
  (continents[continent] ??= {})[country] = { languages: LANGUAGES[country], formats, towns };
}

const unknown = [...sources.continents.keys()].filter((country) => !LANGUAGES[country] && !LEFT_OUT.includes(country));
if (unknown.length) console.log(`Not in countries.js: ${unknown.join(" ")}`);
for (const [name, countries] of Object.entries(continents)) {
  writeFileSync(new URL(`${name}.js`, TOWNS), writeContinent(countries));
}
writeFileSync(new URL("index.js", TOWNS), writeIndex(continents));
writeFileSync(new URL("rules.json", import.meta.url), writeRules(continents, sources.rules));
