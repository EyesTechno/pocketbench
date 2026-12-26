// Which numbers this page can make up for each country, and whether somebody could have them.
import { countNumbers } from "./phone-masks.js";
import { RESERVED } from "./phone-reserved.js";
import NUMBERING from "./vendor/libphonenumber/numbering.js";

const NO_DIFFERENCE = "=";

const readMasks = (text) => (text ? text.split(";") : []);

// Only the kinds that a country has: mobile and landline, or any where a number does not say which one it is.
function readKinds(mobile, landline) {
  if (landline === NO_DIFFERENCE) return { any: readMasks(mobile) };
  const kinds = { mobile: readMasks(mobile), landline: readMasks(landline) };
  return Object.fromEntries(Object.entries(kinds).filter(([, masks]) => masks.length));
}

function readCountry(line) {
  const [country, code, trunk, mobile, landline] = line.split(":");
  const reserved = RESERVED[country];
  return [country, { code, trunk, isReserved: !!reserved, kinds: reserved ?? readKinds(mobile, landline) }];
}

const PLANS = Object.fromEntries(NUMBERING.trim().split("\n").map(readCountry));

export const PHONE_COUNTRIES = Object.keys(PLANS);

export const CALLING_CODES = Object.fromEntries(Object.entries(PLANS).map(([country, { code }]) => [country, code]));

export const hasBothKinds = (country) => Object.keys(PLANS[country].kinds).length > 1;

// A country with only one kind of number gives that one, whatever is asked.
export function planOf(country, kind) {
  const { kinds, ...plan } = PLANS[country];
  const masks = kinds[kind] ?? Object.values(kinds)[0];
  return { ...plan, masks, total: masks.reduce((sum, mask) => sum + countNumbers(mask), 0) };
}
