// The numbers, dates and times of TOML.
import { parseJson } from "./parse-json.js";

const DAY = /(?<year>\d{4})-(?<month>\d\d)-(?<day>\d\d)/.source;
const TIME = /(\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?/.source;
const ZONE = /(?<zone>[Zz]|[-+]\d\d:\d\d)/.source;
// "2026-01-31", "07:32" or "2026-01-31T07:32:00Z"
export const MOMENT = new RegExp(`${DAY}(?:[Tt ]${TIME}${ZONE}?)?|${TIME}`, "y");
const CLOCK = new RegExp(TIME);

const INTEGER = /^[-+]?(?:0|[1-9](?:_?\d)*)$/;
const OTHER_BASE = /^0(?:x[\da-fA-F](?:_?[\da-fA-F])*|o[0-7](?:_?[0-7])*|b[01](?:_?[01])*)$/;
const DECIMAL = /^[-+]?(?:0|[1-9](?:_?\d)*)(?:\.\d(?:_?\d)*)?(?:[eE][-+]?\d(?:_?\d)*)?$/;

// The number that a word means, or undefined.
export function readNumber(word) {
  if (INTEGER.test(word)) return parseJson(word.replace(/[+_]/g, "").replace(/^-0$/, "0"));
  if (OTHER_BASE.test(word)) return parseJson(String(BigInt(word.replaceAll("_", ""))));
  if (DECIMAL.test(word)) return parseJson(word.replace(/_|^\+/g, ""));
  return undefined;
}

function isRealDay({ year, month, day }) {
  // The calendar repeats every 400 years, and Date.UTC takes the first ones for those of the twentieth century.
  const days = new Date(Date.UTC(2000 + (year % 400), month, 0)).getUTCDate();
  return month >= 1 && month <= 12 && day >= 1 && day <= days;
}

function isRealTime(written) {
  const [hours, minutes, seconds = 0] = CLOCK.exec(written).slice(1);
  return hours <= 23 && minutes <= 59 && seconds <= 60;
}

function isRealZone(zone) {
  if (/^z$/i.test(zone)) return true;
  const [hours, minutes] = zone.slice(1).split(":");
  return hours <= 23 && minutes <= 59;
}

// Whether what MOMENT found is in the calendar and in the clock.
export function isRealMoment({ 0: written, groups }) {
  if (groups.year && !isRealDay(groups)) return false;
  if (CLOCK.test(written) && !isRealTime(written)) return false;
  return !groups.zone || isRealZone(groups.zone);
}
