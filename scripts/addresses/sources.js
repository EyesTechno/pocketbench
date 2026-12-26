// Reads the files of GeoNames, libaddressinput and Wikidata.
import { createReadStream, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";

// Those whose addresses need the step below the region: the province of Spain and Italy, the county of Ireland, and the
// county of Taiwan, and the town itself in Japan and South Korea.
const WITH_DISTRICTS = ["ES", "IE", "IT", "JP", "KR", "TW"];

// Some have hundreds of megabytes, so they go line by line.
export async function eachRow(path, use, separator = "\t") {
  for await (const line of createInterface({ input: createReadStream(path) })) {
    if (line && !line.startsWith("#")) use(line.split(separator));
  }
}

function push(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}

// A part of a town, a place that was left and a farm are not towns.
const NOT_TOWNS = new Set(["PPLX", "PPLQ", "PPLW", "PPLH", "PPLCH", "PPLF", "STLMT"]);

async function readTowns(folder) {
  const towns = new Map();
  await eachRow(join(folder, "cities5000.txt"), (row) => {
    const [id, name, , , latitude, longitude, , kind, country, , region, district] = row;
    if (NOT_TOWNS.has(kind)) return;
    push(towns, country, { id, name, region, district, place: [+latitude, +longitude], people: +row[14] });
  });
  for (const list of towns.values()) list.sort((a, b) => b.people - a.people || a.id - b.id);
  return towns;
}

// Maps "ES.51" to the name and the id of the region.
async function readRegions(path, countries) {
  const regions = new Map();
  await eachRow(path, ([code, name, , id]) => {
    if (!countries || countries.includes(code.slice(0, 2))) regions.set(code, { id, name });
  });
  return regions;
}

// The names that these ids have today in every language, in the order of the file.
async function readNames(folder, ids) {
  const names = new Map();
  await eachRow(join(folder, "alternateNamesV2.txt"), ([, id, language, name, isBest, isShort, isSlang, isOld]) => {
    if (!ids.has(id) || /^(link|wkdt|post|unlc|iata|icao|faac|tcid|phon|piny|abbr)$/.test(language)) return;
    if (!isSlang && !isOld) push(names, id, { language, name, isBest: !!isBest, isShort: !!isShort });
  });
  await eachRow(
    join(folder, "wikidata-names.csv"),
    ([id, language, name]) => {
      const [short] = name.split(" (");
      if (ids.has(id)) push(names, id, { language, name: short, isOfWikidata: true });
    },
    ",",
  );
  return names;
}

// These have millions of postcodes in files of their own. One is enough for each place and first half of a postcode.
const FULL = ["CA", "GB", "NL"];

async function readPostcodes(folder, rules) {
  const postcodes = new Map();
  const isUsed = (country) => rules[country]?.fmt?.includes("%Z") && !FULL.includes(country);
  function add(row) {
    const [country, code, name, region, regionCode, district, districtCode, area] = row;
    // Large companies have their own in France.
    if (/cedex/i.test(code + name)) return;
    const place = [Number(row[9]), Number(row[10])];
    push(postcodes, country, { code, name, region, regionCode, district, districtCode, area, place });
  }
  await eachRow(join(folder, "allCountries.txt"), (row) => isUsed(row[0]) && add(row));
  for (const country of FULL) {
    const seen = new Set();
    await eachRow(join(folder, `${country}_full.txt`), (row) => {
      const key = `${row[1].split(" ")[0]} ${row[2]}`;
      if (!seen.has(key)) add(row);
      seen.add(key);
    });
  }
  return postcodes;
}

// Maps the id of a town in GeoNames to its postcodes in Wikidata.
async function readWikidata(folder) {
  const postcodes = new Map();
  await eachRow(join(folder, "wikidata.csv"), ([, id, code]) => push(postcodes, id, code), ",");
  return postcodes;
}

// { ES: { fmt, zip… }, … } with the rules of libaddressinput. What a country does not have is that of ZZ.
function readRules(folder) {
  const lines = readFileSync(join(folder, "addressinput.txt"), "utf8").split("\n");
  const rules = lines.flatMap((line) => {
    const [, country, json] = /^data\/([A-Z]{2})=(.*)$/.exec(line) ?? [];
    return country ? [[country, JSON.parse(json)]] : [];
  });
  return Object.fromEntries(rules);
}

export async function readSources(folder) {
  const towns = await readTowns(folder);
  const regions = await readRegions(join(folder, "admin1CodesASCII.txt"));
  const districts = await readRegions(join(folder, "admin2Codes.txt"), WITH_DISTRICTS);
  const continents = new Map();
  await eachRow(join(folder, "geocountries.txt"), (row) => continents.set(row[0], row[8]));
  const rules = readRules(folder);
  const ids = new Set([...towns.values()].flat().map(({ id }) => id));
  for (const { id } of [...regions.values(), ...districts.values()]) ids.add(id);
  const names = await readNames(folder, ids);
  const postcodes = await readPostcodes(folder, rules);
  const wikidata = await readWikidata(folder);
  return { towns, regions, districts, continents, names, postcodes, wikidata, rules };
}
