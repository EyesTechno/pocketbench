import { fail } from "./fail.js";

const UNITS = { Y: "year", M: "month", W: "week", D: "day", h: "hour", m: "minute", s: "second" };
const SECONDS = { W: 604800, D: 86400, h: 3600, m: 60, s: 1 };
const ISO = /^([+-])?P(?!$)(?:(\d+(?:[.,]\d+)?)Y)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)W)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?=\d)(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i;
const WORDS = [["D", /^(d|days?|d[ií]as?)$/i], ["h", /^(h|hrs?|hours?|horas?)$/i], ["m", /^(m|mins?|minutes?|minutos?)$/i], ["s", /^(s|secs?|seconds?|seg|segundos?)$/i], ["W", /^(w|weeks?|sem|semanas?)$/i]];
const round = (n) => Number(n.toFixed(6));

function read(text) {
  const bad = () => fail("Type a duration such as PT1H30M, 1h 30m, 01:30:00 or 5400.", "Escribe una duración como PT1H30M, 1h 30m, 01:30:00 o 5400.");
  const iso = ISO.exec(text), parts = {};
  if (iso) {
    const found = Object.keys(UNITS).map((k, i) => [k, iso[i + 2]?.replace(",", ".")]).filter(([, v]) => v);
    // ISO 8601 only allows a fraction in the last, smallest value.
    if (!found.length || found.slice(0, -1).some(([, v]) => v.includes("."))) throw bad();
    for (const [k, v] of found) parts[k] = Number(v);
    if (parts.Y % 1 || parts.M % 1) throw fail("Years and months cannot have a fraction here: their length varies.", "Los años y los meses no pueden llevar decimales aquí: su longitud varía.");
    return { negative: iso[1] === "-", parts };
  }
  const negative = text.startsWith("-"), rest = text.replace(/^[+-]\s*/, "");
  if (/^\d+(\.\d+)?$/.test(rest)) return { negative, parts: { s: Number(rest) } };
  const clock = /^(\d+):([0-5]\d)(?::([0-5]\d(?:\.\d+)?))?$/.exec(rest);
  if (clock) return { negative, parts: { h: Number(clock[1]), m: Number(clock[2]), s: Number(clock[3] || 0) } };
  if (!/^(\d+(\.\d+)?\s*\p{L}+[\s,]*)+$/u.test(rest)) throw bad();
  for (const [, n, word] of rest.matchAll(/(\d+(?:\.\d+)?)\s*(\p{L}+)/gu)) {
    const unit = WORDS.find(([, re]) => re.test(word))?.[0];
    if (!unit) throw bad();
    parts[unit] = (parts[unit] || 0) + Number(n);
  }
  return { negative, parts };
}

export default {
  name: { en: "ISO 8601 duration", es: "Duración ISO 8601" },
  about: { en: "Read a duration such as PT1H30M, or write one from 90m or 5400 seconds", es: "Entiende una duración como PT1H30M, o escríbela a partir de 90m o 5400 segundos" },
  category: "time",
  fields: [{ id: "text", type: "text", label: { en: "Duration", es: "Duración" }, example: "PT36H15M" }],
  run({ text }, lang = "en") {
    const { negative, parts } = read(text.trim());
    const months = (parts.Y || 0) * 12 + (parts.M || 0);
    const total = round(Object.entries(SECONDS).reduce((sum, [k, n]) => sum + (parts[k] || 0) * n, 0));
    if (!(months + total <= 1e12)) throw fail("That duration is too long.", "Esa duración es demasiado larga.");
    const v = { Y: Math.floor(months / 12), M: months % 12, D: Math.floor(total / 86400), h: Math.floor(total / 3600) % 24, m: Math.floor(total / 60) % 60, s: round(total % 60) };
    const put = (keys) => keys.map((k) => (v[k] ? v[k] + k.toUpperCase() : "")).join("");
    const sign = negative && months + total ? "-" : "", time = put(["h", "m", "s"]);
    const words = Object.entries(v).filter(([, n]) => n).map(([k, n]) => new Intl.NumberFormat(lang, { style: "unit", unit: UNITS[k], unitDisplay: "long", maximumFractionDigits: 6 }).format(n));
    const two = (n) => String(n).padStart(2, "0");
    const out = [
      { label: { en: "Meaning", es: "Significado" }, value: sign + (words.join(", ") || "0") },
      { label: { en: "ISO 8601", es: "ISO 8601" }, value: months + total ? `${sign}P${put(["Y", "M", "D"])}${time && `T${time}`}` : "PT0S" },
    ];
    // A year or a month has no fixed number of seconds.
    if (!months) out.push(
      { label: { en: "Seconds", es: "Segundos" }, value: sign + total },
      { label: { en: "Hours, minutes and seconds", es: "Horas, minutos y segundos" }, value: `${sign}${two(Math.floor(total / 3600))}:${two(v.m)}:${v.s < 10 ? "0" : ""}${v.s}` },
    );
    return out;
  },
};
