// Chooses the towns of each country, each with its region and a postcode of it.
import {
  CORRECTED,
  FROM_EXAMPLES,
  KINDS,
  LANGUAGES,
  LIKE_STATES,
  ONLY_POSTCODE,
  PLAIN_NAMES,
  REGION_LANGUAGES,
} from "./countries.js";
import { nameIn, plain, simplify } from "./names.js";
import { findInWikidata, findOfIsland, findPostcode, indexPostcodes } from "./postcodes.js";
import { createRegions } from "./regions.js";

const MOST = 30; // Towns of each country.
const IMPORTANT = 10; // The largest ones stay without a postcode, if the country does not ask for it.

const hasPostcodes = (rule) => rule.fmt?.includes("%Z") ?? false;

const spread = (list, length) =>
  list.length <= length ? list : Array.from({ length }, (_, i) => list[Math.floor((i * list.length) / length)]);

// "ru/ru" transcribes the names. "ar/fr" uses the French ones.
const latinName = ([local, latin], town, names) =>
  local === latin ? (PLAIN_NAMES[town.name] ?? simplify(town.name)) : nameIn(latin, town, names);

// The names of towns in Chinese end with their kind. Those of Taiwan without districts are in KINDS.
function withKind(country, name) {
  if (!name || !["CN", "TW"].includes(country) || /[市县区镇州盟區鎮鄉]$/.test(name)) return name;
  return name + (country === "CN" ? "市" : (KINDS[name] ?? "區"));
}

function createNames(country, [local, latin], names) {
  return (town) => ({
    local: CORRECTED[country]?.[town.name] ?? withKind(country, nameIn(town.language ?? local, town, names)),
    latin: latin && latinName([local, latin], town, names),
  });
}

// The region of Andorra la Vella is written as the town, and not "Andorra La Vella".
function sameSpelling(region, name) {
  if (!region) return region;
  const spell = (script) =>
    region[script] && plain(region[script]) === plain(name[script] ?? "") ? name[script] : region[script];
  return { local: spell("local"), latin: spell("latin") };
}

// Every town, the largest first, with the postcode that `postcodeOf` finds.
function usualTowns(country, languages, sources, postcodeOf) {
  const nameOf = createNames(country, languages, sources.names);
  const regionOf = createRegions(country, languages, sources);
  const found = [];
  const seen = new Set();
  for (const [place, known] of (sources.towns.get(country) ?? []).entries()) {
    const town = { ...known, language: REGION_LANGUAGES[country]?.[known.region] };
    const row = postcodeOf(town, place);
    const name = nameOf(town);
    const region = row && name.local && sameSpelling(regionOf(town, row), name);
    if (!region || seen.has(name.local) || seen.has(name.latin ?? name.local)) continue;
    seen.add(name.local).add(name.latin);
    found.push({ name, region, codes: row.code ? [row.code] : [], language: town.language });
    if (found.length === MOST) break;
  }
  return found;
}

// How to find the postcode of a town. It gives {} if the town can go without one.
function createFinder(country, sources) {
  if (!hasPostcodes(sources.rules[country])) return () => ({});
  if (ONLY_POSTCODE[country]) return () => ({ code: ONLY_POSTCODE[country] });
  const { names, regions, rules } = sources;
  const index = indexPostcodes(country, sources);
  const all = new Set([...index.towns.values()].flat().map(({ code }) => code));
  // A small territory has the same postcode everywhere.
  if (all.size === 1 && !FROM_EXAMPLES.includes(country)) return () => ({ code: [...all][0] });
  const isNeeded = rules[country].require?.includes("Z");
  if (all.size) {
    return (town, place) => {
      const found = findPostcode(country, town, index, sources);
      if (found) return found;
      const island = LIKE_STATES.includes(country) && regions.get(`${country}.${town.region}`);
      if (island) return findOfIsland(island, index, names);
      return !isNeeded && place < IMPORTANT ? {} : undefined;
    };
  }
  // In Iran they are of one building.
  if (country === "IR") return () => ({});
  return (town) => findInWikidata(town, country, sources) ?? (isNeeded ? undefined : {});
}

const WARDS = 8; // Of Tokyo.
const cityName = (name) => name.replace(/ Shi$/, "");

// "Aichi Ken", "Tokyo To"…
const shortRegion = (row) => ({ ...row, region: row.region.replace(/ [A-Z][a-z]+$/, "") });

// In Japan each part of a town has its postcode, and those that end in 00 are for the rest of the town.
function japaneseTowns(sources) {
  const regionOf = createRegions("JP", LANGUAGES.JP, sources);
  const sizes = new Map(sources.towns.get("JP").map(({ name, people }) => [name, people]));
  const rows = sources.postcodes.get("JP").filter(({ code, name, district }) => /00$/.test(code) && name === district);
  const wards = rows.filter(({ name, region }) => region === "Tokyo To" && name.endsWith(" Ku"));
  const towns = [...spread(wards, WARDS), ...rows.filter(({ name }) => sizes.has(cityName(name)))].map((row) => {
    const latin = row.name.endsWith(" Ku") ? row.name.replace(" Ku", "-ku") : cityName(row.name);
    const local = nameIn("ja", { id: row.districtCode }, sources.names);
    return { row, people: sizes.get(latin) ?? Infinity, name: { local, latin } };
  });
  return towns
    .filter(({ name }) => /[市区]$/.test(name.local))
    .toSorted((a, b) => (a.people === b.people ? 0 : b.people - a.people))
    .map(({ row, name }) => ({ name, codes: [row.code], region: regionOf({}, shortRegion(row)) }))
    .filter(({ region }) => region)
    .slice(0, MOST);
}

// In South Korea the postcodes are of a town or, in the largest cities, of a district.
function koreanTowns(sources) {
  const regionOf = createRegions("KR", LANGUAGES.KR, sources);
  const latin = new Map();
  for (const [code, district] of sources.districts) {
    if (code.startsWith("KR.")) latin.set(nameIn("ko", district, sources.names), district.name);
  }
  const towns = new Map();
  for (const row of sources.postcodes.get("KR")) {
    const key = `${row.region} ${row.district}`;
    if (!latin.has(row.district) || !/^\d{5}$/.test(row.code) || towns.has(key)) continue;
    const name = { local: row.district, latin: latin.get(row.district) };
    towns.set(key, { name, codes: [row.code], region: regionOf({}, row) });
  }
  return spread(
    [...towns.values()].filter(({ region }) => region),
    MOST,
  );
}

// Singapore is one town, where each building has its postcode.
function singapore(sources) {
  const codes = [...new Set(sources.postcodes.get("SG").map(({ code }) => code))].toSorted();
  const name = { local: "Singapore" };
  return [{ name, codes: spread(codes, MOST), region: { local: "" } }];
}

const SPECIAL = { JP: japaneseTowns, KR: koreanTowns, SG: singapore };

export function chooseTowns(country, sources) {
  if (SPECIAL[country]) return SPECIAL[country](sources);
  return usualTowns(country, LANGUAGES[country], sources, createFinder(country, sources));
}
