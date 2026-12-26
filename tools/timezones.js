import { fail } from "./fail.js";
import { same, twoDigits } from "./texts.js";

const DAY = 86400000;
const ZONES = ["UTC", ...Intl.supportedValuesOf("timeZone").filter((zone) => zone !== "UTC")];
const options = Object.fromEntries(ZONES.map((zone) => [zone, same(zone.replace(/_/g, " "))]));
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const CITIES = [
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Sao_Paulo",
  "UTC",
  "Europe/London",
  "Europe/Madrid",
  "Africa/Johannesburg",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Pacific/Auckland",
];

// The clock in a zone at a moment, written as if it were UTC.
function clockIn(timeZone, moment) {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  const parts = format.formatToParts(moment).map(({ type, value }) => [type, Number(value)]);
  const { year, month, day, hour, minute, second } = Object.fromEntries(parts);
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

const offsetOf = (zone, moment) => clockIn(zone, moment) - Math.floor(moment / 1000) * 1000;

function writeOffset(offset) {
  const minutes = Math.round(Math.abs(offset) / 60000);
  return `${offset < 0 ? "-" : "+"}${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`;
}

function writeClock(zone, moment, lang) {
  const clock = new Date(clockIn(zone, moment)).toLocaleString(lang, {
    timeZone: "UTC",
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return `${clock} (UTC${writeOffset(offsetOf(zone, moment))})`;
}

// The moments when the clock of a zone shows a time: two if the clocks go back over it, and none if they skip it.
function findMoments(zone, clock) {
  // The two offsets around the date cover any change of time near it.
  const offsets = [offsetOf(zone, clock - DAY), offsetOf(zone, clock + DAY)];
  const moments = new Set(offsets.map((offset) => clock - offset));
  return [...moments].filter((moment) => clockIn(zone, moment) === clock).sort((a, b) => a - b);
}

function listCities(moment, lang) {
  const cities = CITIES.map((zone) => [zone.split("/").pop().replace(/_/g, " "), writeClock(zone, moment, lang)]);
  const width = Math.max(...cities.map(([name]) => name.length)) + 2;
  return cities.map(([name, clock]) => name.padEnd(width) + clock).join("\n");
}

// What to add to the names of the results when the same time happens twice.
const ONCE = { en: "", es: "" };

const TWICE = [
  { en: " (first time, before the clocks go back)", es: " (primera vez, antes de atrasar el reloj)" },
  { en: " (second time, after the clocks go back)", es: " (segunda vez, tras atrasar el reloj)" },
];

export default {
  name: { en: "Time zone converter", es: "Conversor de zonas horarias" },
  about: {
    en: "See what time it is elsewhere at a given date and time",
    es: "Mira qué hora será en otro lugar en una fecha y hora",
  },
  category: "time",
  fields: [
    {
      id: "when",
      type: "datetime-local",
      label: { en: "Date and time", es: "Fecha y hora" },
      example: "2026-07-01T09:00",
      min: "1970-01-02T00:00",
      max: "9998-12-31T00:00",
    },
    {
      id: "from",
      type: "select",
      label: { en: "In this time zone", es: "En esta zona horaria" },
      options,
      value: ZONES.includes(localZone) ? localZone : "UTC",
    },
    {
      id: "to",
      type: "select",
      label: { en: "Convert to", es: "Convertir a" },
      options,
      value: localZone === "America/New_York" ? "Europe/London" : "America/New_York",
    },
  ],

  run({ when, from, to }, lang = "en") {
    const isDate = /^(19[7-9]|[2-9]\d\d)\d-\d\d-\d\dT\d\d:\d\d/.test(when);
    const clock = isDate ? Date.parse(`${when.slice(0, 16)}:00Z`) : NaN;
    if (Number.isNaN(clock)) throw fail("Choose a date and time, from 1970.", "Elige una fecha y hora, desde 1970.");
    const moments = findMoments(from, clock);
    if (!moments.length) {
      throw fail(
        "That time does not exist there: the clocks go forward over it.",
        "Esa hora no existe allí: el reloj se adelanta y se la salta.",
      );
    }
    return moments.flatMap((moment, i) => {
      const note = moments.length > 1 ? TWICE[i] : ONCE;
      const label = (en, es) => ({ en: en + note.en, es: es + note.es });
      return [
        { label: label("Converted", "Convertida"), value: writeClock(to, moment, lang) },
        {
          label: label("ISO date (UTC)", "Fecha ISO (UTC)"),
          value: new Date(moment).toISOString().replace(".000", ""),
        },
        { label: label("Around the world", "En el mundo"), value: listCities(moment, lang) },
      ];
    });
  },
};
