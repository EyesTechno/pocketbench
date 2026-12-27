import { fail } from "./fail.js";
import { twoDigits } from "./texts.js";

const UNITS = { Y: "year", M: "month", W: "week", D: "day", h: "hour", m: "minute", s: "second" };
const SECONDS = { W: 604800, D: 86400, h: 3600, m: 60, s: 1 };
const MOST = 1e12;

// P1Y2M3W4DT5H6M7S, with a group for each number, in the order of UNITS.
const numberWith = (letter) => `(?:(\\d+(?:[.,]\\d+)?)${letter})?`;
const DAYS = ["Y", "M", "W", "D"].map(numberWith).join("");
const TIME = ["H", "M", "S"].map(numberWith).join("");
const ISO = new RegExp(`^([+-])?P(?!$)${DAYS}(?:T(?=\\d)${TIME})?$`, "i");

// How people write each unit, and how many of the unit it is if it is not one.
const WORDS = [
  ["D", /^(d|days?|d[ií]as?)$/i],
  ["h", /^(h|hrs?|hours?|horas?)$/i],
  ["m", /^(m|mins?|minutes?|minutos?)$/i],
  ["s", /^(s|secs?|seconds?|seg|segundos?)$/i],
  ["s", /^(ms|msecs?|milliseconds?|milisegundos?)$/i, 1 / 1000],
  ["W", /^(w|weeks?|sem|semanas?)$/i],
  ["M", /^(months?|mes|meses)$/i],
  ["Y", /^(y|yrs?|years?|años?)$/i],
];

const round = (number) => Number(number.toFixed(6));

const wrong = () =>
  fail(
    "Type a duration such as PT1H30M, 1h 30m, 01:30:00 or 5400.",
    "Escribe una duración como PT1H30M, 1h 30m, 01:30:00 o 5400.",
  );

// `numbers` are the ones of ISO 8601, in the order of UNITS.
function readIso(numbers) {
  const found = Object.keys(UNITS)
    .map((unit, i) => [unit, numbers[i]?.replace(",", ".")])
    .filter(([, number]) => number);
  // ISO 8601 only allows a fraction in the last, smallest value.
  if (!found.length || found.slice(0, -1).some(([, number]) => number.includes("."))) throw wrong();
  return Object.fromEntries(found.map(([unit, number]) => [unit, Number(number)]));
}

// Reads "1h 30m" or "2 days, 3 hours".
function readWords(text) {
  if (!/^(\d+(\.\d+)?\s*\p{L}+[\s,]*)+$/u.test(text)) throw wrong();
  const parts = {};
  for (const [, number, word] of text.matchAll(/(\d+(?:\.\d+)?)\s*(\p{L}+)/gu)) {
    const [unit, , size = 1] = WORDS.find(([, pattern]) => pattern.test(word)) || [];
    if (!unit) throw wrong();
    parts[unit] = (parts[unit] || 0) + Number(number) * size;
  }
  return parts;
}

function refuseFractions({ Y = 0, M = 0 }) {
  if (Number.isInteger(Y) && Number.isInteger(M)) return;
  throw fail(
    "Years and months cannot have a fraction here: their length varies.",
    "Los años y los meses no pueden llevar decimales aquí: su longitud varía.",
  );
}

// Returns whether the duration is negative and its parts, by the keys of UNITS.
function read(text) {
  const iso = ISO.exec(text);
  if (iso) {
    const [, sign, ...numbers] = iso;
    return { isNegative: sign === "-", parts: readIso(numbers) };
  }
  const isNegative = text.startsWith("-");
  const rest = text.replace(/^[+-]\s*/, "");
  if (/^\d+(\.\d+)?$/.test(rest)) return { isNegative, parts: { s: Number(rest) } };
  const clock = /^(\d+):([0-5]\d)(?::([0-5]\d(?:\.\d+)?))?$/.exec(rest);
  if (!clock) return { isNegative, parts: readWords(rest) };
  const [h, m, s] = clock.slice(1).map((number) => Number(number || 0));
  return { isNegative, parts: { h, m, s } };
}

// The same duration with each part as small as it can be. Weeks become days.
function normalize(months, seconds) {
  return {
    Y: Math.floor(months / 12),
    M: months % 12,
    D: Math.floor(seconds / SECONDS.D),
    h: Math.floor(seconds / SECONDS.h) % 24,
    m: Math.floor(seconds / SECONDS.m) % 60,
    s: round(seconds % 60),
  };
}

function writeWords(parts, lang) {
  const words = Object.entries(parts)
    .filter(([, number]) => number)
    .map(([unit, number]) => {
      const options = { style: "unit", unit: UNITS[unit], unitDisplay: "long", maximumFractionDigits: 6 };
      return new Intl.NumberFormat(lang, options).format(number);
    });
  return words.join(", ") || "0";
}

function writeIso(parts) {
  const write = (units) => units.map((unit) => (parts[unit] ? parts[unit] + unit.toUpperCase() : "")).join("");
  const time = write(["h", "m", "s"]);
  return `P${write(["Y", "M", "D"])}${time && `T${time}`}`;
}

function writeClock(seconds, { m, s }) {
  const hours = Math.floor(seconds / SECONDS.h);
  return `${twoDigits(hours)}:${twoDigits(m)}:${s < 10 ? "0" : ""}${s}`;
}

export default {
  name: { en: "ISO 8601 duration", es: "Duración ISO 8601" },
  about: {
    en: "Read a duration such as PT1H30M, or write one from 90m or 5400 seconds",
    es: "Entiende una duración como PT1H30M, o escríbela a partir de 90m o 5400 segundos",
  },
  category: "time",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Duration", es: "Duración" },
      example: "PT36H15M",
    },
  ],

  run({ text }, lang = "en") {
    // 1,5 h as in Spanish. With three decimals the comma could be for thousands.
    const { isNegative, parts } = read(text.trim().replace(/(\d),(\d{1,2})(?!\d)/g, "$1.$2"));
    refuseFractions(parts);
    const months = (parts.Y || 0) * 12 + (parts.M || 0);
    const seconds = round(
      Object.entries(SECONDS).reduce((sum, [unit, length]) => sum + (parts[unit] || 0) * length, 0),
    );
    if (!(months + seconds <= MOST)) throw fail("That duration is too long.", "Esa duración es demasiado larga.");
    const isZero = !(months + seconds);
    const sign = isNegative && !isZero ? "-" : "";
    const normal = normalize(months, seconds);
    const results = [
      { label: { en: "Meaning", es: "Significado" }, value: sign + writeWords(normal, lang) },
      { label: { en: "ISO 8601", es: "ISO 8601" }, value: isZero ? "PT0S" : sign + writeIso(normal) },
    ];
    // A year or a month has no fixed number of seconds.
    if (!months) {
      results.push(
        { label: { en: "Seconds", es: "Segundos" }, value: sign + seconds },
        {
          label: { en: "Hours, minutes and seconds", es: "Horas, minutos y segundos" },
          value: sign + writeClock(seconds, normal),
        },
      );
    }
    return results;
  },
};
