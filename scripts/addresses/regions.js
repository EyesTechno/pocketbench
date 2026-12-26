// Finds how an address writes the region of a town, such as CA for California or 広島県 for Hiroshima.
import { GROUPS, LIKE_STATES, POSTCODES, RENAMED } from "./countries.js";
import { allNames, clean, nameIn, plain, simplify } from "./names.js";

// The addresses of these have the province or county, which GeoNames has one step below the region.
const WITH_DISTRICT = ["ES", "IE", "IT", "TW"];

const split = (text) => text?.split("~") ?? [];

// The regions of a country in libaddressinput: how to write each one, and all that it can be called. Where the postcodes
// have changed since then, so have their starts.
function readRules(country, rule) {
  const [names, latin] = [split(rule.sub_names), split(rule.sub_lnames)];
  const starts = POSTCODES[country] ? [] : split(rule.sub_zips);
  return split(rule.sub_keys).map((key, place) => ({
    local: key,
    latin: latin[place] ?? key,
    start: starts[place],
    names: [key, names[place], latin[place]].filter(Boolean).map(plain),
  }));
}

// Some have the kind of region after the name, as in "Anhui Sheng".
function findRule(rules, known) {
  const exact = rules.find(({ names }) => names.some((name) => known.has(name)));
  if (exact) return exact;
  const longer = rules.filter(({ names }) =>
    names.some((name) => [...known].some((text) => text.length > 3 && name.startsWith(text))),
  );
  return longer.length === 1 ? longer[0] : undefined;
}

// These have codes, such as CA. The others have names, some in capitals.
const WITH_CODES = ["AU", "BR", "CA", "IT", "MX", "SO", "US"];
const capitalize = (text) => text.toLowerCase().replace(/(?<=^|[ -])\p{L}/gu, (letter) => letter.toUpperCase());

export function createRegions(country, languages, { rules, regions, districts, names }) {
  const [local, latin] = languages;
  const isAsWritten = (name) =>
    WITH_CODES.includes(country) || name !== name.toUpperCase() || /^(\p{L}\.)+$/u.test(name);
  const write = (name) => clean(isAsWritten(name) ? name : capitalize(name));
  const isWritten = rules[country].fmt?.includes("%S");
  const isNeeded = rules[country].require?.includes("S");
  const known = isWritten ? readRules(country, rules[country]) : [];

  // Gets the row of the list of postcodes too, because it can have a better name for the region.
  return function regionOf(town, row) {
    const isDistrict = WITH_DISTRICT.includes(country);
    const region =
      (isDistrict && districts.get(`${country}.${town.region}.${town.district}`)) ||
      regions.get(`${country}.${town.region}`);
    const called = region && !GROUPS[country] ? allNames(region, names) : new Set();
    const given = isDistrict ? [row?.district, row?.districtCode] : [row?.region, row?.regionCode];
    const groups = Object.entries(GROUPS[country] ?? {});
    for (const [name, codes] of groups) if (codes.split(" ").includes(town.region)) called.add(plain(name));
    // The number of a region in one list is not its number in another.
    for (const name of given) if (name && !/^\d+$/.test(name)) called.add(plain(name));

    if (LIKE_STATES.includes(country)) return { local: country };
    const rule = findRule(known, called);
    if (known.length && !rule && isNeeded) return undefined;
    if (rule) {
      // The list and the rules have to agree.
      if (rule.start && row?.code && !new RegExp(`^(?:${rule.start})`).test(row.code)) return undefined;
      return { local: write(RENAMED[rule.local] ?? rule.local), latin: write(RENAMED[rule.latin] ?? rule.latin) };
    }
    if (!region || town.region === "00") return { local: "", latin: "" };
    return {
      local: nameIn(town.language ?? local, region, names) ?? "",
      latin: latin === local ? simplify(region.name) : nameIn(latin, region, names),
    };
  };
}
