// Finds a postcode of a town, which has to be in one of the lists with that name and close to it.
import { agreeing } from "./agree.js";
import { FIRST_POSTCODE, FROM_EXAMPLES, NOT_FOR_STREETS, NOT_IN_WIKIDATA, POSTCODES } from "./countries.js";
import { allNames, plain } from "./names.js";

// What a place of the list of postcodes can have in common with a town, the best first, and how many kilometres can be
// between both. Those in its district or its region are its neighbourhoods if they are close.
const FARTHEST = { towns: 25, parts: 10, districts: 6, regions: 5 };

function kilometres([latitude, longitude], [otherLatitude, otherLongitude]) {
  const degrees = Math.cos((latitude * Math.PI) / 180) * (longitude - otherLongitude);
  return 111 * Math.hypot(latitude - otherLatitude, degrees);
}

// "Айтос / Ajtos" has two names. "Reykjavík - 1", "København K", "Paris 01" and "Dhaka GPO" have the town and one of its
// parts or offices.
const namesOf = ({ name }) =>
  name
    .split(" / ")
    .map((part) => plain(part.replace(/ - .*$| G\.?P\.?O\.?$| H\.?O\.?$| \(.*\)$| \d+$| [A-ZØ]{1,2}$/, "")));

const postcodePattern = (country, rule) => new RegExp(`^(?:${POSTCODES[country] ?? rule.zip})$`);

// A few places have no coordinates.
const distance = (town, { place }) => (place[0] ? kilometres(town.place, place) : 0);

// Those of the town and not of a village with the same name, which is farther.
const AROUND = 8;
function nearest(town, rows, farthest) {
  const measured = rows.map((row) => ({ row, far: distance(town, row) })).filter(({ far }) => far < farthest);
  const closest = Math.min(...measured.map(({ far }) => far));
  return measured.filter(({ far }) => far <= closest + AROUND).map(({ row }) => row);
}

// Some lists write the letters that the format of the country already has, as in L-4968.
function cleanPostcode(code, pattern) {
  const short = code.replace(/^[A-Z]{1,2}[- ]?/, "");
  return [code, short].find((text) => text && pattern.test(text));
}

const districtName = (name) => plain(name.replace(/ Shi$|^Kota /, ""));

function add(map, name, row) {
  if (!map.has(name)) map.set(name, []);
  map.get(name).push(row);
}

// The places of a country by name, so that each town finds its own without reading them all.
export function indexPostcodes(country, { postcodes, rules }) {
  const pattern = postcodePattern(country, rules[country]);
  const index = { towns: new Map(), parts: new Map(), districts: new Map(), regions: new Map() };
  for (const row of postcodes.get(country) ?? []) {
    const code = FROM_EXAMPLES.includes(country)
      ? rules[country].zipex.split(",").find((example) => example.startsWith(`${row.code} `))
      : cleanPostcode(row.code, pattern);
    if (!code) continue;
    for (const name of namesOf(row)) add(index.towns, name, { ...row, code });
    if (row.name.includes(" ")) add(index.parts, plain(row.name.split(" ")[0]), { ...row, code });
    for (const name of [row.district, row.area]) if (name) add(index.districts, districtName(name), { ...row, code });
    if (row.region) add(index.regions, plain(row.region), { ...row, code });
  }
  return index;
}

function findNear(town, index, called, known) {
  for (const [kind, farthest] of Object.entries(FARTHEST)) {
    const rows = [...called].flatMap((name) => index[kind].get(name) ?? []);
    const near = agreeing(nearest(town, rows, farthest), known);
    if (near.length) return near;
  }
  return [];
}

// Those of EH1, because EH21 can be of the town next to Edinburgh.
function centralCodes(codes) {
  const numberOf = (code) => Number(/\d+/.exec(code)[0]);
  const lowest = Math.min(...codes.map(numberOf));
  return codes.filter((code) => numberOf(code) === lowest);
}

// The first ones are often of large companies and post boxes, and so are the last ones. The one in the middle is of a
// neighbourhood.
export function findPostcode(country, town, index, { names, wikidata }) {
  const known = NOT_IN_WIKIDATA.includes(country) ? [] : (wikidata.get(town.id) ?? []);
  const near = findNear(town, index, allNames(town, names), known);
  const all = [...new Set(near.map(({ code }) => code))].toSorted();
  const ofStreets = all.filter((code) => !NOT_FOR_STREETS[country]?.test(code));
  const codes = country === "GB" ? centralCodes(all) : ofStreets.length ? ofStreets : all;
  const chosen = FIRST_POSTCODE.includes(country) ? 0 : Math.floor((codes.length - 1) / 2);
  return near.find(({ code }) => code === codes[chosen]);
}

// Some islands have one postcode for all their towns, with the name of the island.
export function findOfIsland(island, index, names) {
  const called = [...allNames(island, names)].map((name) =>
    name.replace(/^saint/, "st").replace(/(state|atoll|island)$/, ""),
  );
  return called.flatMap((name) => index.towns.get(name) ?? [])[0];
}

// A town with a list of postcodes there has parts, and any of them is of that town.
export function findInWikidata(town, country, { wikidata, rules }) {
  const pattern = postcodePattern(country, rules[country]);
  const code = (wikidata.get(town.id) ?? []).filter((text) => pattern.test(text)).toSorted()[0];
  return code && { code };
}
