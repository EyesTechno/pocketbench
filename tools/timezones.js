import { fail } from "./fail.js";

const zones = ["UTC", ...Intl.supportedValuesOf("timeZone").filter((z) => z !== "UTC")];
const mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
const options = Object.fromEntries(zones.map((z) => { const text = z.replace(/_/g, " "); return [z, { en: text, es: text }]; }));
const CITIES = ["America/Los_Angeles", "America/Denver", "America/Chicago", "America/New_York", "America/Sao_Paulo", "UTC", "Europe/London", "Europe/Madrid", "Africa/Johannesburg", "Asia/Dubai", "Asia/Kolkata", "Asia/Shanghai", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland"];

// The clock in a zone at a moment, written as if it were UTC.
const wall = (t, timeZone) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(t).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
};
const offset = (t, zone) => wall(t, zone) - Math.floor(t / 1000) * 1000;
const sign = (ms) => { const m = Math.round(Math.abs(ms) / 6e4), two = (n) => String(n).padStart(2, "0"); return `${ms < 0 ? "-" : "+"}${two(Math.floor(m / 60))}:${two(m % 60)}`; };

export default {
  name: { en: "Time zone converter", es: "Conversor de zonas horarias" },
  about: { en: "See what time it is elsewhere at a given date and time", es: "Mira qué hora será en otro lugar en una fecha y hora" },
  category: "time",
  fields: [
    { id: "when", type: "datetime-local", label: { en: "Date and time", es: "Fecha y hora" }, example: "2026-07-01T09:00", min: "1970-01-02T00:00", max: "9998-12-31T00:00" },
    { id: "from", type: "select", label: { en: "In this time zone", es: "En esta zona horaria" }, options, value: zones.includes(mine) ? mine : "UTC" },
    { id: "to", type: "select", label: { en: "Convert to", es: "Convertir a" }, options, value: mine === "America/New_York" ? "Europe/London" : "America/New_York" },
  ],
  run({ when, from, to }, lang = "en") {
    const target = /^(19[7-9]|[2-9]\d\d)\d-\d\d-\d\dT\d\d:\d\d/.test(when) ? Date.parse(`${when.slice(0, 16)}:00Z`) : NaN;
    if (Number.isNaN(target)) throw fail("Choose a date and time, from 1970.", "Elige una fecha y hora, desde 1970.");
    // The two offsets around the date cover any change of time near it.
    const found = [...new Set([target - offset(target - 864e5, from), target - offset(target + 864e5, from)])].filter((t) => wall(t, from) === target).sort((a, b) => a - b);
    if (!found.length) throw fail("That time does not exist there: the clocks go forward over it.", "Esa hora no existe allí: el reloj se adelanta y se la salta.");
    const show = (t, zone) => `${new Date(wall(t, zone)).toLocaleString(lang, { timeZone: "UTC", weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })} (UTC${sign(offset(t, zone))})`;
    return found.flatMap((t, i) => {
      const n = found.length > 1 ? { en: i ? " (second time, after the clocks go back)" : " (first time, before the clocks go back)", es: i ? " (segunda vez, tras atrasar el reloj)" : " (primera vez, antes de atrasar el reloj)" } : { en: "", es: "" };
      const label = (en, es) => ({ en: en + n.en, es: es + n.es });
      const cities = CITIES.map((z) => [z.split("/").pop().replace(/_/g, " "), show(t, z)]), width = Math.max(...cities.map(([name]) => name.length)) + 2;
      return [
        { label: label("Converted", "Convertida"), value: show(t, to) },
        { label: label("ISO date (UTC)", "Fecha ISO (UTC)"), value: new Date(t).toISOString().replace(".000", "") },
        { label: label("Around the world", "En el mundo"), value: cities.map(([name, time]) => name.padEnd(width) + time).join("\n") },
      ];
    });
  },
};
